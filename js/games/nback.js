// N-Back (audio): 20 digits are read at a fixed pace. While each digit plays,
// type the digit you heard N steps earlier. Score 80%+ to unlock N + 1.
import { h, keypad, bindKeyboard, wait, randomDigits } from '../ui.js';
import { speak, unlock, stop } from '../speech.js';

export const TOTAL = 20;
export const INTERVAL_MS = 2500; // fixed pace: one digit every 2.5 s
export const PASS_PERCENT = 80;
export const MAX_N = 9;

export function mount(root, ctx) {
  const prog = ctx.state.nback;
  let n = Math.min(prog.n, prog.unlocked);
  let phase = 'ready'; // ready | running | result
  let seq = [];
  let answers = []; // answers[i] = digit typed while digit i was playing (i >= n)
  let current = -1;
  let runN = n; // N used for the round in progress / just finished
  let timer = null;
  let alive = true;

  const nSelect = h('select', { class: 'level-select', 'aria-label': 'N', onchange: (e) => setN(+e.target.value) });
  const info = h('div', { class: 'info' });
  const big = h('div', { class: 'nback-prompt' });
  const progress = h('div', { class: 'progress' });
  const message = h('div', { class: 'message', 'aria-live': 'polite' });
  const review = h('div', { class: 'review' });
  const action = h('button', { class: 'btn primary big', type: 'button', onclick: start });
  const pad = keypad(onKey, { showBack: false, showOk: false });

  root.append(
    h('header', { class: 'bar' },
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { abort(); ctx.goHome(); } }, '← Home'),
      h('h1', {}, 'N-Back'),
      nSelect),
    h('section', { class: 'game' }, info, big, progress, message, review, action, pad),
  );

  const unbind = bindKeyboard((k) => {
    if (k === 'ok' && phase !== 'running') return start();
    onKey(k);
  });
  const onHide = () => { if (document.hidden && phase === 'running') { abort(); toReady('Paused — the round stopped because the app went to the background.'); } };
  document.addEventListener('visibilitychange', onHide);

  function setN(v) {
    n = Math.max(1, Math.min(v, prog.unlocked));
    prog.n = n;
    ctx.persist();
    toReady();
  }

  function renderSelect() {
    nSelect.replaceChildren(...Array.from({ length: prog.unlocked }, (_, i) =>
      h('option', { value: i + 1, selected: i + 1 === n }, `${i + 1}-back`)));
    nSelect.disabled = phase === 'running';
  }

  function renderProgress() {
    progress.replaceChildren(...Array.from({ length: TOTAL }, (_, i) => {
      let cls = 'tick';
      if (i < runN) cls += ' warmup';
      if (i === current && phase === 'running') cls += ' now';
      if (i >= runN && (i < current || phase === 'result')) {
        cls += answers[i] == null ? ' miss' : answers[i] === seq[i - runN] ? ' good' : ' bad';
      }
      return h('span', { class: cls });
    }));
  }

  function render() {
    const best = prog.best[n];  // shown for the N selected next
    info.textContent = `${TOTAL} digits · one every ${INTERVAL_MS / 1000}s` + (best != null ? ` · best ${best}%` : '');
    if (phase === 'running') {
      if (current < runN) big.textContent = `Listen… type from digit ${runN + 1}`;
      else big.textContent = answers[current] != null ? '✓' : `Type the digit from ${runN} back`;
    } else big.textContent = '';
    pad.setDisabled(phase !== 'running');
    action.hidden = phase === 'running';
    action.textContent = phase === 'result' ? 'Play again ▶' : '▶ Start';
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
    message.textContent = msg || `You'll hear ${TOTAL} digits. Starting with digit ${n + 1}, type the digit you heard ${n} step${n > 1 ? 's' : ''} earlier.`;
    render();
  }

  async function start() {
    if (phase === 'running') return;
    unlock();
    seq = randomDigits(TOTAL);
    answers = Array(TOTAL).fill(null);
    current = -1;
    runN = n;
    phase = 'running';
    review.replaceChildren();
    message.textContent = '';
    message.className = 'message';
    render();
    await wait(600);
    if (!alive || phase !== 'running') return;
    const t0 = performance.now();
    const tick = (k) => {
      if (!alive || phase !== 'running') return;
      if (k >= TOTAL) return finish();
      current = k;
      speak(seq[k], ctx.state.lang, { maxMs: INTERVAL_MS });
      render();
      // schedule against the start time so the pace doesn't drift
      timer = setTimeout(() => tick(k + 1), Math.max(0, t0 + (k + 1) * INTERVAL_MS - performance.now()));
    };
    tick(0);
  }

  function onKey(k) {
    if (phase !== 'running' || !/^[0-9]$/.test(k)) return;
    pad.flash(k);
    if (current < runN || answers[current] != null) return; // one answer per digit
    answers[current] = k;
    render();
  }

  function finish() {
    phase = 'result';
    current = -1;
    const scored = TOTAL - runN;
    let correct = 0;
    for (let i = runN; i < TOTAL; i++) if (answers[i] === seq[i - runN]) correct++;
    const pct = Math.round((correct / scored) * 100);
    prog.best[runN] = Math.max(prog.best[runN] ?? 0, pct);
    if (pct >= PASS_PERCENT && runN >= prog.unlocked && runN < MAX_N) {
      prog.unlocked = n + 1;
      n = n + 1;
      prog.n = n;
      message.textContent = `${correct}/${scored} (${pct}%) — level up! ${n}-back unlocked.`;
      message.className = 'message levelup';
    } else {
      message.textContent = `${correct}/${scored} correct (${pct}%).` + (pct >= PASS_PERCENT ? ' Nice!' : ` ${PASS_PERCENT}% to pass.`);
      message.className = pct >= PASS_PERCENT ? 'message good' : 'message';
    }
    ctx.persist();
    renderReview();
    render();
  }

  // Show what was played and what was typed, aligned.
  function renderReview() {
    const nPlayed = runN;
    const row = (label, cells) => h('div', { class: 'review-row' }, h('span', { class: 'review-label' }, label), ...cells);
    review.replaceChildren(
      row('Heard', seq.map((d) => h('span', { class: 'cell' }, d))),
      row('You', seq.map((_, i) => {
        if (i < nPlayed) return h('span', { class: 'cell muted' }, '·');
        const a = answers[i];
        const cls = a == null ? 'cell miss' : a === seq[i - nPlayed] ? 'cell good' : 'cell bad';
        return h('span', { class: cls }, a ?? '–');
      })),
    );
  }

  function abort() { clearTimeout(timer); stop(); }

  toReady();

  return () => { alive = false; abort(); unbind(); document.removeEventListener('visibilitychange', onHide); };
}
