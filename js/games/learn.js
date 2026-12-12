// Learn the Numbers: hear a number in the language you're learning, type it.
// 20 numbers per round at a fixed pace; 80%+ passes a level and opens the next.
//
// Levels go in small steps, each new block followed by a mixed review:
//   0–5, 6–10, 0–10 (passing this opens the other games), 11–15, 16–20, 11–20, 0–20,
//   tens, 21–39, 40–59, 60–79, 80–100, 21–100, 0–100.
// The number tiles (to listen before and after a round) are in order on level 1 only; from
// level 2 on their positions are mixed, so you learn the sound and not where the tile sits.
import { h, keypad, bindKeyboard, wait } from '../ui.js';
import { speak, unlock, stop, LANGS } from '../speech.js';
import { numberPanel, stopListening, shuffled } from '../listen.js';

export const TOTAL = 20;
export const PASS_PERCENT = 80;
const OKAY_CHANCE = 0.25;
const COUNTDOWN = 3;
export const UNLOCK_LEVEL = 2; // index of 0–10: passing it opens Digit Memory and N-Back

const range = (a, b, step = 1) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);
export const LEVELS = [
  { name: '0–5', nums: range(0, 5) },
  { name: '6–10', nums: range(6, 10) },
  { name: '0–10', nums: range(0, 10) },
  { name: '11–15', nums: range(11, 15) },
  { name: '16–20', nums: range(16, 20) },
  { name: '11–20', nums: range(11, 20) },
  { name: '0–20', nums: range(0, 20) },
  { name: 'Tens (10–100)', nums: range(10, 100, 10) },
  { name: '21–39', nums: range(21, 39) },
  { name: '40–59', nums: range(40, 59) },
  { name: '60–79', nums: range(60, 79) },
  { name: '80–100', nums: range(80, 100) },
  { name: '21–100', nums: range(21, 100) },
  { name: '0–100', nums: range(0, 100) },
];
export const levelTitle = (i) => `Level ${i + 1}: ${LEVELS[i].name}`;

// More time per number when answers can have 2 or 3 digits.
const intervalFor = (L) => {
  const longest = String(Math.max(...L.nums)).length;
  return longest === 1 ? 2500 : longest === 2 ? 3500 : 4000;
};

// Saves from the first version (one level, digits 0–9) become the new ladder.
export function learnLevels(prog) {
  // (old saves had best = a single number, or null)
  if (prog.ui == null || prog.best === null || typeof prog.best !== 'object') {
    prog.ui = prog.passed ? UNLOCK_LEVEL : 0;
    prog.li = prog.ui;
    prog.best = {};
  }
  return prog;
}

// 20 numbers: every number of a small level at least once, no number twice in a row.
function makeRound(nums) {
  const out = [];
  let pool = [];
  while (out.length < TOTAL) {
    if (!pool.length) pool = shuffled(nums);
    const next = pool.shift();
    if (out.length && next === out[out.length - 1] && nums.length > 1) { pool.push(next); continue; }
    out.push(next);
  }
  return out.map(String);
}

export function mount(root, ctx) {
  const prog = learnLevels(ctx.progress.learn);
  let li = Math.min(prog.li, prog.ui);
  let L = LEVELS[li];
  let phase = 'ready'; // ready | countdown | running | result
  let count = 0;
  let seq = [];
  let answers = [];
  let reactions = [];
  let buffer = ''; // what's typed for the current number
  let current = -1;
  let timer = null;
  let alive = true;

  const select = h('select', { class: 'level-select', 'aria-label': 'Level', onchange: (e) => setLevel(+e.target.value) });
  const info = h('div', { class: 'info' });
  const progress = h('div', { class: 'progress' });
  const prompt = h('div', { class: 'nback-prompt', dir: 'auto' });
  const sub = h('div', { class: 'nback-sub' });
  const entry = h('div', { class: 'entry' });
  const message = h('div', { class: 'message', 'aria-live': 'polite' });
  const mistakes = h('div', { class: 'mistakes' });
  const action = h('button', { class: 'btn primary big', type: 'button', onclick: start });
  const repeatBtn = h('button', { class: 'btn big secondary', type: 'button', onclick: () => playLevel(LEVELS.indexOf(L)) });
  const nextBtn = h('button', { class: 'btn primary big', type: 'button', onclick: goNext });
  const actions = h('div', { class: 'actions' }, action, repeatBtn, nextBtn);
  const listen = h('div', { class: 'listen-slot' });
  const pad = keypad(onKey, { showBack: true, showOk: true });

  root.append(
    h('header', { class: 'bar' },
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { abort(); ctx.goHome(); } }, '← Home'),
      h('h1', {}, 'Learn the Numbers'),
      select),
    h('section', { class: 'game' }, info, progress, prompt, sub, entry, message, mistakes, actions, listen, pad),
  );

  const unbind = bindKeyboard((k) => {
    if (k === 'ok' && phase === 'ready') return start();
    if (k === 'ok' && phase === 'result') return canGoNext() ? goNext() : playLevel(LEVELS.indexOf(L));
    onKey(k);
  });
  const onHide = () => {
    if (document.hidden && (phase === 'running' || phase === 'countdown')) {
      abort();
      toReady('Stopped because the app went to the background. Tap Start to play again.');
    }
  };
  document.addEventListener('visibilitychange', onHide);

  const answerOpen = () => phase === 'running' && current >= 0 && answers[current] == null;
  const canGoNext = () => LEVELS.indexOf(L) + 1 <= prog.ui && LEVELS.indexOf(L) + 1 < LEVELS.length;
  // Could more digits still make a number of this level? If not, the answer is complete.
  const fits = (s) => L.nums.some((x) => String(x).startsWith(s)); // s can still become a number of this level
  const canExtend = (s) => L.nums.some((x) => String(x).length > s.length && String(x).startsWith(s));

  function goNext() {
    // new numbers: show them first (Listen first), don't start right away
    setLevel(LEVELS.indexOf(L) + 1);
  }

  function playLevel(i) {
    li = Math.max(0, Math.min(i, prog.ui));
    prog.li = li;
    ctx.persist();
    phase = 'ready';
    start();
  }

  function setLevel(i) {
    li = Math.max(0, Math.min(i, prog.ui));
    prog.li = li;
    ctx.persist();
    toReady();
  }

  function renderSelect() {
    select.replaceChildren(...LEVELS.slice(0, prog.ui + 1).map((_, i) =>
      h('option', { value: i, selected: i === li }, levelTitle(i))));
    select.disabled = phase === 'running' || phase === 'countdown';
  }

  function renderProgress() {
    progress.style.gridTemplateColumns = `repeat(${TOTAL}, 1fr)`;
    progress.replaceChildren(...Array.from({ length: TOTAL }, (_, i) => {
      let cls = 'tick';
      if (i === current && phase === 'running') cls += ' now';
      else if (i < current || phase === 'result') {
        const a = answers[i];
        cls += a == null ? ' miss' : a === seq[i] ? ' good' : ' bad';
      }
      return h('span', { class: cls });
    }));
  }

  function renderPrompt() {
    prompt.className = 'nback-prompt';
    sub.textContent = '';
    entry.hidden = true;
    if (phase === 'countdown') {
      prompt.textContent = String(count);
      prompt.classList.add('count');
      sub.textContent = 'Get ready…';
    } else if (phase === 'running') {
      const pos = `${current + 1} of ${TOTAL}`;
      if (answerOpen()) {
        prompt.textContent = 'Type now';
        prompt.classList.add('go');
        // ✓ is only needed when one answer starts another (1 and 10–19); otherwise a full number goes in by itself
        const needsOk = L.nums.some((x) => L.nums.some((y) => y !== x && String(y).startsWith(String(x))));
        sub.textContent = needsOk ? `${pos} · press ✓ when done` : pos;
        entry.hidden = false;
        entry.textContent = buffer || ' ';
      } else {
        const r = reactions[current];
        prompt.textContent = r === 'good' ? '✓ Got it' : r === 'okay' ? (LANGS[ctx.lang]?.okay || 'You okay?') : 'WTF';
        prompt.classList.add(r === 'good' ? 'done' : 'wrong');
        sub.textContent = current + 1 < TOTAL ? `${pos} · wait for the next number` : pos;
      }
    } else {
      prompt.textContent = '';
    }
  }

  // Number tiles, before a round (listen first) and after it (missed ones marked).
  function renderListen() {
    if (phase !== 'ready' && phase !== 'result') { listen.replaceChildren(); delete listen.dataset.phase; return; }
    const key = `${phase}:${L.name}`;
    if (listen.dataset.phase === key) return; // don't rebuild (and stop the audio) on every render
    listen.dataset.phase = key;
    const mix = LEVELS.indexOf(L) > 0;
    const missed = phase === 'result' ? new Set(seq.filter((d, i) => answers[i] !== d)) : null;
    listen.replaceChildren(numberPanel(ctx.lang, missed?.size
      ? { numbers: L.nums, shuffle: mix, marked: missed, title: 'The numbers you missed', subtitle: 'They’re marked. Tap to hear them, then try again.' }
      : { numbers: L.nums, shuffle: mix, title: 'Listen first', subtitle: mix ? 'Mixed up on purpose: learn the sound, not the spot. Tap to hear, then Start.' : 'Tap a number to hear it, or play them all. Then press Start.' }));
  }

  function render() {
    const best = prog.best[li];
    info.textContent = `${ctx.langLabel} · ${levelTitle(LEVELS.indexOf(L))}` + (best != null ? ` · best ${best}%` : '');
    const open = answerOpen();
    pad.setDisabled(!open);
    pad.setOkEnabled(open && buffer.length > 0);
    // only the digits that can lead to a number of this level (0–5: 6–9 are off)
    pad.querySelectorAll('.key').forEach((b) => {
      const d = b.dataset.key;
      if (!/^[0-9]$/.test(d)) return;
      const ok = fits(buffer + d);
      b.classList.toggle('off', !ok);
      if (open && !ok) b.disabled = true;
    });
    pad.classList.toggle('live', open);
    pad.hidden = phase === 'ready' || phase === 'result';
    action.hidden = phase !== 'ready';
    action.textContent = '▶ Start';
    repeatBtn.hidden = phase !== 'result';
    repeatBtn.textContent = '↻ Try again';
    nextBtn.hidden = phase !== 'result' || !canGoNext();
    if (canGoNext()) nextBtn.textContent = `Next: ${LEVELS[LEVELS.indexOf(L) + 1].name} ▶`;
    repeatBtn.classList.toggle('primary', !canGoNext());
    repeatBtn.classList.toggle('secondary', canGoNext());
    renderPrompt();
    renderProgress();
    renderSelect();
    renderListen();
  }

  function toReady(msg) {
    phase = 'ready';
    L = LEVELS[li];
    current = -1;
    answers = [];
    mistakes.replaceChildren();
    message.className = 'message';
    message.textContent = msg || `You'll hear ${TOTAL} numbers from ${L.name} in ${ctx.langLabel}, one every ${intervalFor(L) / 1000}s. Type each one as you hear it.`;
    render();
  }

  async function start() {
    if (phase !== 'ready' && phase !== 'result') return;
    stopListening();
    unlock();
    L = LEVELS[li];
    seq = makeRound(L.nums);
    answers = Array(TOTAL).fill(null);
    reactions = [];
    current = -1;
    buffer = '';
    mistakes.replaceChildren();
    message.textContent = '';
    message.className = 'message';
    phase = 'countdown';
    for (count = COUNTDOWN; count > 0; count--) {
      render();
      await wait(800);
      if (!alive || phase !== 'countdown') return;
    }
    phase = 'running';
    const interval = intervalFor(L);
    const t0 = performance.now();
    const tick = (k) => {
      if (!alive || phase !== 'running') return;
      if (current >= 0 && answers[current] == null && buffer) submit(); // time's up: take what's typed
      if (k >= TOTAL) return finish();
      current = k;
      buffer = '';
      speak(seq[k], ctx.lang, { maxMs: interval, interrupt: true });
      render();
      timer = setTimeout(() => tick(k + 1), Math.max(0, t0 + (k + 1) * interval - performance.now()));
    };
    tick(0);
  }

  function submit() {
    answers[current] = buffer;
    reactions[current] = buffer === seq[current] ? 'good' : Math.random() < OKAY_CHANCE ? 'okay' : 'wtf';
    buffer = '';
    render();
  }

  function onKey(k) {
    if (!answerOpen()) return;
    if (k === 'back') { buffer = buffer.slice(0, -1); pad.flash(k); render(); return; }
    if (k === 'ok') { if (buffer) { pad.flash(k); submit(); } return; }
    if (!/^[0-9]$/.test(k) || buffer.length >= 3 || !fits(buffer + k)) return;
    pad.flash(k);
    buffer += k;
    if (!canExtend(buffer)) submit(); // nothing longer fits this level: that's the answer
    else render();
  }

  function finish() {
    phase = 'result';
    current = -1;
    let correct = 0;
    for (let i = 0; i < TOTAL; i++) if (answers[i] === seq[i]) correct++;
    const pct = Math.round((correct / TOTAL) * 100);
    const score = `${correct}/${TOTAL} (${pct}%)`;
    const idx = LEVELS.indexOf(L);
    prog.best[idx] = Math.max(prog.best[idx] ?? 0, pct);
    if (pct >= PASS_PERCENT) {
      const opensGames = idx >= UNLOCK_LEVEL && !prog.passed;
      if (idx >= UNLOCK_LEVEL) prog.passed = true;
      if (idx >= prog.ui && idx + 1 < LEVELS.length) { prog.ui = idx + 1; prog.li = idx + 1; }
      const parts = [`${score}. Passed!`];
      if (opensGames) parts.push(`Digit Memory and N-Back are now open in ${ctx.langLabel}.`);
      if (idx + 1 < LEVELS.length && prog.ui === idx + 1) parts.push(`Next: ${LEVELS[idx + 1].name}.`);
      if (idx + 1 === LEVELS.length) parts.push(`You know the numbers 0–100 in ${ctx.langLabel}!`);
      message.textContent = parts.join(' ');
      message.className = 'message levelup';
    } else {
      message.textContent = `${score}. ${PASS_PERCENT}% to pass.`;
      message.className = 'message';
    }
    ctx.persist();
    renderMistakes();
    render();
  }

  // The numbers you got wrong: heard -> typed.
  function renderMistakes() {
    const wrong = seq.map((d, i) => [d, answers[i]]).filter(([d, a]) => a !== d);
    if (!wrong.length) { mistakes.replaceChildren(); return; }
    mistakes.replaceChildren(h('div', { class: 'note' }, 'Heard → you typed:'),
      h('div', { class: 'mistake-list' }, wrong.map(([d, a]) => h('span', { class: 'mistake' },
        h('b', {}, d), ' → ', a == null ? '–' : a))));
  }

  function abort() { clearTimeout(timer); stop(); stopListening(); if (phase === 'countdown' || phase === 'running') phase = 'ready'; }

  toReady();

  return () => { alive = false; abort(); unbind(); document.removeEventListener('visibilitychange', onHide); };
}
