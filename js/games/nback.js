// N-Back (audio): 20 digits are read at a fixed pace. From turn N + 1 on, each turn
// you get exactly one answer: the digit you heard N steps earlier. After the 20th digit,
// N beeps give turns for the last answers, so all 20 digits are scored.
// The keypad only unlocks while an answer is due, and locks again after one press.
// 0-back (type the digit you just heard) is there for learning numbers in a new language.
// Score 80%+ to unlock N + 1.
import { h, keypad, bindKeyboard, wait, randomDigits } from '../ui.js';
import { speak, unlock, stop, beep, LANGS } from '../speech.js';

export const TOTAL = 20;
export const INTERVAL_MS = 2500; // fixed pace: one digit every 2.5 s
export const PASS_PERCENT = 80;
export const MAX_N = 9;
const OKAY_CHANCE = 0.25; // how often a wrong answer gets "You okay?" instead of WTF
const COUNTDOWN = 3;

const plural = (n) => `${n} step${n > 1 ? 's' : ''}`;

export function mount(root, ctx) {
  const prog = ctx.progress.nback;
  let n = Math.max(0, Math.min(prog.n, prog.unlocked));
  let runN = n; // N of the round in progress / just finished
  let phase = 'ready'; // ready | countdown | running | result
  let count = 0; // countdown value
  let seq = [];
  let answers = []; // answers[i] = what you typed for heard digit i (typed during turn i + runN)
  let reactions = []; // reactions[i] = 'good' | 'wtf' | 'okay', picked once when you answer
  let current = -1; // turn index: 0 .. TOTAL + runN - 1
  let timer = null;
  let alive = true;

  const nSelect = h('select', { class: 'level-select', 'aria-label': 'N', onchange: (e) => setN(+e.target.value) });
  const info = h('div', { class: 'info' });
  const prompt = h('div', { class: 'nback-prompt', dir: 'auto' });
  const sub = h('div', { class: 'nback-sub' });
  const progress = h('div', { class: 'progress' });
  const message = h('div', { class: 'message', 'aria-live': 'polite' });
  const review = h('div', { class: 'review' });
  const action = h('button', { class: 'btn primary big', type: 'button', onclick: start });
  // After a round: repeat the same N, or go up a level if it's unlocked.
  const repeatBtn = h('button', { class: 'btn big secondary', type: 'button', onclick: () => playLevel(runN) });
  const nextBtn = h('button', { class: 'btn primary big', type: 'button', onclick: () => playLevel(runN + 1) });
  const actions = h('div', { class: 'actions' }, action, repeatBtn, nextBtn);
  const pad = keypad(onKey, { showBack: false, showOk: false });

  root.append(
    h('header', { class: 'bar' },
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { abort(); ctx.goHome(); } }, '← Home'),
      h('h1', {}, 'N-Back'),
      nSelect),
    h('section', { class: 'game' }, info, progress, prompt, sub, message, review, actions, pad),
  );

  const unbind = bindKeyboard((k) => {
    if (k === 'ok' && phase === 'ready') return start();
    if (k === 'ok' && phase === 'result') return playLevel(canGoNext() ? runN + 1 : runN);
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

  const canGoNext = () => runN + 1 <= prog.unlocked && runN + 1 <= MAX_N;

  function playLevel(v) {
    n = Math.max(0, Math.min(v, prog.unlocked));
    prog.n = n;
    ctx.persist();
    phase = 'ready';
    start();
  }

  function setN(v) {
    n = Math.max(0, Math.min(v, prog.unlocked));
    prog.n = n;
    ctx.persist();
    toReady();
  }

  function renderSelect() {
    nSelect.replaceChildren(...Array.from({ length: prog.unlocked + 1 }, (_, i) =>
      h('option', { value: i, selected: i === n }, `${i}-back`)));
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

  function render() {
    const best = prog.best[n];
    info.textContent = `${ctx.langLabel} · ${TOTAL} digits · one every ${INTERVAL_MS / 1000}s` + (best != null ? ` · best ${best}%` : '');
    const open = answerOpen();
    pad.setDisabled(!open);
    pad.classList.toggle('live', open);
    pad.hidden = phase === 'ready' || phase === 'result';
    action.hidden = phase !== 'ready';
    action.textContent = '▶ Start';
    repeatBtn.hidden = phase !== 'result';
    repeatBtn.textContent = `↻ Repeat ${runN}-back`;
    nextBtn.hidden = phase !== 'result' || !canGoNext();
    nextBtn.textContent = `Next level: ${runN + 1}-back ▶`;
    repeatBtn.classList.toggle('primary', !canGoNext());
    repeatBtn.classList.toggle('secondary', canGoNext());
    renderPrompt();
    renderProgress();
    renderSelect();
  }

  function toReady(msg) {
    phase = 'ready';
    runN = n;
    current = -1;
    answers = [];
    review.replaceChildren();
    message.className = 'message';
    message.textContent = msg || (runN === 0
      ? `You'll hear ${TOTAL} digits. Type each one as soon as you hear it. Good for learning the numbers in a new language.`
      : runN === 1
      ? `You'll hear ${TOTAL} digits. From the 2nd digit on, each time a new digit plays, type the one just before it. After the last digit, a beep is your turn to type it.`
      : `You'll hear ${TOTAL} digits. From digit ${runN + 1} on, each time a new digit plays, type the one from ${plural(runN)} back. After the last digit, ${runN} beeps give you turns for the final ${runN}.`);
    render();
  }

  async function start() {
    if (phase !== 'ready' && phase !== 'result') return;
    unlock();
    seq = randomDigits(TOTAL);
    answers = Array(TOTAL).fill(null);
    reactions = [];
    current = -1;
    runN = n;
    review.replaceChildren();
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
    const scored = TOTAL;
    let correct = 0;
    for (let i = 0; i < TOTAL; i++) if (answers[i] === seq[i]) correct++;
    const pct = Math.round((correct / scored) * 100);
    prog.best[runN] = Math.max(prog.best[runN] ?? 0, pct);
    if (pct >= PASS_PERCENT && runN >= prog.unlocked && runN < MAX_N) {
      prog.unlocked = runN + 1;
      prog.n = runN + 1; // next visit starts at the new level
      message.textContent = `${correct}/${scored} (${pct}%). Level up! ${runN + 1}-back unlocked.`;
      message.className = 'message levelup';
    } else {
      message.textContent = `${correct}/${scored} correct (${pct}%).` + (pct >= PASS_PERCENT ? ' Nice!' : ` ${PASS_PERCENT}% to pass.`);
      message.className = pct >= PASS_PERCENT ? 'message good' : 'message';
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

  function abort() { clearTimeout(timer); stop(); if (phase === 'countdown' || phase === 'running') phase = 'ready'; }

  toReady();

  return () => { alive = false; abort(); unbind(); document.removeEventListener('visibilitychange', onHide); };
}
