// Two games share this engine:
//
// N-Back (mode 'nback'): 20 digits are read at a fixed pace. From turn N + 1 on, each turn
// you get exactly one answer: the digit you heard N steps earlier. After the 20th digit,
// N beeps give turns for the last answers, so all 20 digits are scored. Starts at 1-back;
// 80%+ unlocks N + 1.
//
// Learn the Numbers (mode 'learn'): the same, at N = 0: type each digit as you hear it.
// For languages you're learning. The number tiles are on screen so you can listen first,
// and after a round the digits you missed are marked. 80%+ passes it, which opens the
// other games for that language.
//
// In both, the keypad only unlocks while an answer is due, and locks again after one press.
import { h, keypad, bindKeyboard, wait, randomDigits } from '../ui.js';
import { speak, unlock, stop, beep, LANGS } from '../speech.js';
import { numberPanel, stopListening } from '../listen.js';

export const TOTAL = 20;
export const INTERVAL_MS = 2500; // fixed pace: one digit every 2.5 s
export const PASS_PERCENT = 80;
export const MIN_N = 1;
export const MAX_N = 9;
const OKAY_CHANCE = 0.25; // how often a wrong answer gets "You okay?" instead of WTF
const COUNTDOWN = 3;

const plural = (n) => `${n} step${n > 1 ? 's' : ''}`;

export function mount(root, ctx) {
  const learn = ctx.mode === 'learn';
  const prog = learn ? ctx.progress.learn : ctx.progress.nback;
  const clampN = (v) => (learn ? 0 : Math.max(MIN_N, Math.min(v, prog.unlocked)));
  let n = clampN(prog.n ?? 0);
  let runN = n; // N of the round in progress / just finished
  let phase = 'ready'; // ready | countdown | running | result
  let count = 0; // countdown value
  let seq = [];
  let answers = []; // answers[i] = what you typed for heard digit i (typed during turn i + runN)
  let reactions = []; // reactions[i] = 'good' | 'wtf' | 'okay', picked once when you answer
  let current = -1; // turn index: 0 .. TOTAL + runN - 1
  let timer = null;
  let alive = true;
  let passedNow = false;

  const nSelect = h('select', { class: 'level-select', 'aria-label': 'N', onchange: (e) => setN(+e.target.value) });
  const info = h('div', { class: 'info' });
  const prompt = h('div', { class: 'nback-prompt', dir: 'auto' });
  const sub = h('div', { class: 'nback-sub' });
  const progress = h('div', { class: 'progress' });
  const message = h('div', { class: 'message', 'aria-live': 'polite' });
  const review = h('div', { class: 'review' });
  const listen = h('div', { class: 'listen-slot' });
  const action = h('button', { class: 'btn primary big', type: 'button', onclick: start });
  // After a round: repeat, or move on (next N, or from Learn to N-Back).
  const repeatBtn = h('button', { class: 'btn big secondary', type: 'button', onclick: () => playLevel(runN) });
  const nextBtn = h('button', { class: 'btn primary big', type: 'button', onclick: goNext });
  const actions = h('div', { class: 'actions' }, action, repeatBtn, nextBtn);
  const pad = keypad(onKey, { showBack: false, showOk: false });

  root.append(
    h('header', { class: 'bar' },
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { abort(); ctx.goHome(); } }, '← Home'),
      h('h1', {}, learn ? 'Learn the Numbers' : 'N-Back'),
      learn ? h('span') : nSelect),
    h('section', { class: 'game' }, info, progress, prompt, sub, message, review, actions, listen, pad),
  );

  const unbind = bindKeyboard((k) => {
    if (k === 'ok' && phase === 'ready') return start();
    if (k === 'ok' && phase === 'result') return canGoNext() ? goNext() : playLevel(runN);
    onKey(k);
  });
  const onHide = () => {
    if (document.hidden && (phase === 'running' || phase === 'countdown')) {
      abort();
      toReady('Stopped because the app went to the background. Tap Start to play again.');
    }
  };
  document.addEventListener('visibilitychange', onHide);

  // Is an answer due right now?
  const turns = () => TOTAL + runN;
  const answerOpen = () => phase === 'running' && current >= runN && answers[current - runN] == null;

  const canGoNext = () => (learn ? !!prog.passed : runN + 1 <= prog.unlocked && runN + 1 <= MAX_N);

  function goNext() {
    if (learn) { abort(); ctx.goTo('nback'); return; }
    playLevel(runN + 1);
  }

  function playLevel(v) {
    n = clampN(v);
    if (!learn) prog.n = n;
    ctx.persist();
    phase = 'ready';
    start();
  }

  function setN(v) {
    n = clampN(v);
    prog.n = n;
    ctx.persist();
    toReady();
  }

  function renderSelect() {
    if (learn) return;
    nSelect.replaceChildren(...Array.from({ length: prog.unlocked - MIN_N + 1 }, (_, i) => i + MIN_N).map((v) =>
      h('option', { value: v, selected: v === n }, `${v}-back`)));
    nSelect.disabled = phase === 'running' || phase === 'countdown';
  }

  function renderProgress() {
    progress.style.gridTemplateColumns = `repeat(${turns()}, 1fr)`;
    progress.replaceChildren(...Array.from({ length: turns() }, (_, i) => {
      let cls = 'tick';
      if (i < runN) cls += ' warmup';
      if (i >= TOTAL) cls += ' extra';
      if (i === current && phase === 'running') cls += ' now';
      else if (i >= runN && (i < current || phase === 'result')) {
        const a = answers[i - runN];
        cls += a == null ? ' miss' : a === seq[i - runN] ? ' good' : ' bad';
      }
      return h('span', { class: cls });
    }));
  }

  function renderPrompt() {
    prompt.className = 'nback-prompt';
    sub.textContent = '';
    if (phase === 'countdown') {
      prompt.textContent = String(count);
      prompt.classList.add('count');
      sub.textContent = runN === 0 ? 'Get ready…' : runN === 1 ? 'Remember the first digit…' : `Remember the first ${runN} digits…`;
    } else if (phase === 'running') {
      const pos = current < TOTAL ? `Digit ${current + 1} of ${TOTAL}` : `Beep ${current - TOTAL + 1} of ${runN}`;
      if (current < runN) {
        prompt.textContent = 'Listen';
        prompt.classList.add('listen');
        sub.textContent = `${pos} · just remember it`;
      } else if (answerOpen()) {
        prompt.textContent = 'Type now';
        prompt.classList.add('go');
        sub.textContent = runN === 0 ? `${pos} · the digit you just heard` : `${pos} · the digit from ${plural(runN)} back`;
      } else {
        const r = reactions[current - runN];
        prompt.textContent = r === 'good' ? '✓ Got it' : r === 'okay' ? (LANGS[ctx.lang]?.okay || 'You okay?') : 'WTF';
        prompt.classList.add(r === 'good' ? 'done' : 'wrong');
        sub.textContent = current + 1 < turns() ? `${pos} · wait for the next ${current + 1 < TOTAL ? 'digit' : 'beep'}` : pos;
      }
    } else {
      prompt.textContent = '';
    }
  }

  // Number tiles: in Learn the Numbers, before a round and after it (with misses marked).
  function renderListen() {
    if (!learn || (phase !== 'ready' && phase !== 'result')) { listen.replaceChildren(); return; }
    if (listen.dataset.phase === phase) return; // don't rebuild (and interrupt) on every render
    listen.dataset.phase = phase;
    let marked;
    if (phase === 'result') {
      marked = new Set(seq.filter((d, i) => answers[i] !== d));
    }
    listen.replaceChildren(numberPanel(ctx.lang, phase === 'result' && marked.size
      ? { marked, title: 'The numbers you missed', subtitle: 'They’re marked below. Tap to hear them, then try again.' }
      : { title: `Listen first`, subtitle: 'Tap a number to hear it, or play them all. Then press Start.' }));
  }

  function render() {
    const best = learn ? prog.best : prog.best[n];
    info.textContent = `${ctx.langLabel} · ${TOTAL} digits · one every ${INTERVAL_MS / 1000}s` + (best != null ? ` · best ${best}%` : '');
    const open = answerOpen();
    pad.setDisabled(!open);
    pad.classList.toggle('live', open);
    pad.hidden = phase === 'ready' || phase === 'result';
    action.hidden = phase !== 'ready';
    action.textContent = '▶ Start';
    repeatBtn.hidden = phase !== 'result';
    repeatBtn.textContent = learn ? '↻ Try again' : `↻ Repeat ${runN}-back`;
    nextBtn.hidden = phase !== 'result' || !canGoNext();
    nextBtn.textContent = learn ? 'Go to N-Back ▶' : `Next level: ${runN + 1}-back ▶`;
    repeatBtn.classList.toggle('primary', !canGoNext());
    repeatBtn.classList.toggle('secondary', canGoNext());
    renderPrompt();
    renderProgress();
    renderSelect();
    renderListen();
  }

  function toReady(msg) {
    phase = 'ready';
    runN = n;
    current = -1;
    answers = [];
    review.replaceChildren();
    delete listen.dataset.phase;
    message.className = 'message';
    message.textContent = msg || (learn
      ? `You'll hear ${TOTAL} digits in ${ctx.langLabel}. Type each one as soon as you hear it.`
      : runN === 1
      ? `You'll hear ${TOTAL} digits. From the 2nd digit on, each time a new digit plays, type the one just before it. After the last digit, a beep is your turn to type it.`
      : `You'll hear ${TOTAL} digits. From digit ${runN + 1} on, each time a new digit plays, type the one from ${plural(runN)} back. After the last digit, ${runN} beeps give you turns for the final ${runN}.`);
    render();
  }

  async function start() {
    if (phase !== 'ready' && phase !== 'result') return;
    stopListening();
    unlock();
    seq = randomDigits(TOTAL);
    answers = Array(TOTAL).fill(null);
    reactions = [];
    current = -1;
    runN = n;
    passedNow = false;
    review.replaceChildren();
    delete listen.dataset.phase;
    message.textContent = '';
    message.className = 'message';
    phase = 'countdown';
    for (count = COUNTDOWN; count > 0; count--) {
      render();
      await wait(800);
      if (!alive || phase !== 'countdown') return;
    }
    phase = 'running';
    const t0 = performance.now();
    const tick = (k) => {
      if (!alive || phase !== 'running') return;
      if (k >= turns()) return finish();
      current = k;
      if (k < TOTAL) speak(seq[k], ctx.lang, { maxMs: INTERVAL_MS, interrupt: true });
      else beep();
      render();
      // schedule against the start time so the pace doesn't drift
      timer = setTimeout(() => tick(k + 1), Math.max(0, t0 + (k + 1) * INTERVAL_MS - performance.now()));
    };
    tick(0);
  }

  function onKey(k) {
    if (!/^[0-9]$/.test(k) || !answerOpen()) return;
    pad.flash(k);
    const i = current - runN;
    answers[i] = k;
    reactions[i] = k === seq[i] ? 'good' : Math.random() < OKAY_CHANCE ? 'okay' : 'wtf';
    render();
  }

  function finish() {
    phase = 'result';
    current = -1;
    let correct = 0;
    for (let i = 0; i < TOTAL; i++) if (answers[i] === seq[i]) correct++;
    const pct = Math.round((correct / TOTAL) * 100);
    const score = `${correct}/${TOTAL} (${pct}%)`;
    if (learn) {
      prog.best = Math.max(prog.best ?? 0, pct);
      if (pct >= PASS_PERCENT) {
        passedNow = !prog.passed;
        prog.passed = true;
        message.textContent = passedNow
          ? `${score}. Passed! N-Back and Digit Memory are now open in ${ctx.langLabel}.`
          : `${score}. Nice!`;
        message.className = passedNow ? 'message levelup' : 'message good';
      } else {
        message.textContent = `${score}. ${PASS_PERCENT}% to pass.`;
        message.className = 'message';
      }
    } else {
      prog.best[runN] = Math.max(prog.best[runN] ?? 0, pct);
      if (pct >= PASS_PERCENT && runN >= prog.unlocked && runN < MAX_N) {
        prog.unlocked = runN + 1;
        prog.n = runN + 1; // next visit starts at the new level
        message.textContent = `${score}. Level up! ${runN + 1}-back unlocked.`;
        message.className = 'message levelup';
      } else {
        message.textContent = `${score}.` + (pct >= PASS_PERCENT ? ' Nice!' : ` ${PASS_PERCENT}% to pass.`);
        message.className = pct >= PASS_PERCENT ? 'message good' : 'message';
      }
    }
    ctx.persist();
    renderReview();
    render();
  }

  // What was played vs. what you typed for each digit.
  function renderReview() {
    const row = (label, cells) => h('div', { class: 'review-row' }, h('span', { class: 'review-label' }, label), ...cells);
    review.replaceChildren(
      row('Heard', seq.map((d) => h('span', { class: 'cell' }, d))),
      row('You', seq.map((d, i) => {
        const a = answers[i];
        const cls = a == null ? 'cell miss' : a === d ? 'cell good' : 'cell bad';
        return h('span', { class: cls }, a ?? '–');
      })),
    );
  }

  function abort() { clearTimeout(timer); stop(); stopListening(); if (phase === 'countdown' || phase === 'running') phase = 'ready'; }

  toReady();

  return () => { alive = false; abort(); unbind(); document.removeEventListener('visibilitychange', onHide); };
}
