// N-Back (audio): 20 items are played at a fixed pace. From turn N + 1 on, each turn you get
// exactly one answer: the item you heard N steps earlier. After the 20th item, N beeps give
// turns for the last answers, so all 20 are scored. The keypad only unlocks while an answer
// is due, and locks again after one press. 80%+ unlocks the next level.
//
// Items are digits, and from level 4b on also animal sounds, added one at a time so the step
// from 4-back to 5-back isn't a cliff:
//   1, 2, 3, 4, 4b (+ dog), 4c (+ cat), 4d (+ whale), 5, 6, 7, 8, 9 (all three animals)
import { h, keypad, bindKeyboard, wait } from '../ui.js';
import { speak, unlock, stop, beep, LANGS } from '../speech.js';
import { ANIMALS, playAnimal } from '../sounds.js';

export const TOTAL = 20;
export const INTERVAL_MS = 2500; // fixed pace: one item every 2.5 s
export const PASS_PERCENT = 80;
const OKAY_CHANCE = 0.25; // how often a wrong answer gets "You okay?" instead of WTF
const ANIMAL_SHARE = 0.25; // share of items that are animal sounds, on levels that have them
const COUNTDOWN = 3;
const ALL = ['dog', 'cat', 'whale'];

export const LEVELS = [
  { id: '1', n: 1, animals: [] },
  { id: '2', n: 2, animals: [] },
  { id: '3', n: 3, animals: [] },
  { id: '4', n: 4, animals: [] },
  { id: '4b', n: 4, animals: ['dog'], adds: 'dog' },
  { id: '4c', n: 4, animals: ['dog', 'cat'], adds: 'cat' },
  { id: '4d', n: 4, animals: ALL, adds: 'whale' },
  ...[5, 6, 7, 8, 9].map((n) => ({ id: String(n), n, animals: ALL })),
];
export const levelLabel = (L) => `${L.id}-back` + (L.adds ? ` ${ANIMALS[L.adds].emoji}` : '');

// Saves from before the animal levels stored a plain N; map it onto the new ladder.
const indexForN = (n) => (n <= 4 ? Math.max(0, n - 1) : n + 2);
export function nbackLevels(prog) {
  if (prog.ui == null) {
    prog.ui = Math.min(LEVELS.length - 1, indexForN(prog.unlocked ?? 1));
    prog.li = Math.min(prog.ui, indexForN(prog.n ?? 1));
  }
  return prog;
}

const plural = (n) => `${n} step${n > 1 ? 's' : ''}`;
const show = (item) => (ANIMALS[item] ? ANIMALS[item].emoji : item);

// One item: a digit, or (sometimes) an animal from this level. The newest animal shows up more.
function randomItem(L) {
  if (L.animals.length && Math.random() < ANIMAL_SHARE) {
    const pool = L.adds ? [...L.animals, L.adds] : L.animals;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  return String(Math.floor(Math.random() * 10));
}

export function mount(root, ctx) {
  const prog = nbackLevels(ctx.progress.nback);
  let li = Math.min(prog.li, prog.ui); // selected level index
  let run = LEVELS[li]; // level of the round in progress / just finished
  let phase = 'ready'; // ready | countdown | running | result
  let count = 0;
  let seq = [];
  let answers = []; // answers[i] = what you entered for item i (during turn i + N)
  let reactions = []; // 'good' | 'wtf' | 'okay', picked once when you answer
  let current = -1; // turn index: 0 .. TOTAL + N - 1
  let timer = null;
  let alive = true;

  const select = h('select', { class: 'level-select', 'aria-label': 'Level', onchange: (e) => setLevel(+e.target.value) });
  const info = h('div', { class: 'info' });
  const prompt = h('div', { class: 'nback-prompt', dir: 'auto' });
  const sub = h('div', { class: 'nback-sub' });
  const progress = h('div', { class: 'progress' });
  const message = h('div', { class: 'message', 'aria-live': 'polite' });
  const intro = h('div', { class: 'animal-intro' });
  const review = h('div', { class: 'review' });
  const action = h('button', { class: 'btn primary big', type: 'button', onclick: start });
  const repeatBtn = h('button', { class: 'btn big secondary', type: 'button', onclick: () => playLevel(LEVELS.indexOf(run)) });
  const nextBtn = h('button', { class: 'btn primary big', type: 'button', onclick: () => playLevel(LEVELS.indexOf(run) + 1) });
  const actions = h('div', { class: 'actions' }, action, repeatBtn, nextBtn);
  const padSlot = h('div', { class: 'pad-slot' });
  let pad = null;

  root.append(
    h('header', { class: 'bar' },
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { abort(); ctx.goHome(); } }, '← Home'),
      h('h1', {}, 'N-Back'),
      select),
    h('section', { class: 'game' }, info, progress, prompt, sub, message, intro, review, actions, padSlot),
  );

  const letterToAnimal = Object.fromEntries(Object.entries(ANIMALS).map(([k, a]) => [`letter:${a.key}`, k]));
  const unbind = bindKeyboard((k) => {
    if (k === 'ok' && phase === 'ready') return start();
    if (k === 'ok' && phase === 'result') return canGoNext() ? playLevel(LEVELS.indexOf(run) + 1) : playLevel(LEVELS.indexOf(run));
    onKey(letterToAnimal[k] || k);
  });
  const onHide = () => {
    if (document.hidden && (phase === 'running' || phase === 'countdown')) {
      abort();
      toReady('Stopped because the app went to the background. Tap Start to play again.');
    }
  };
  document.addEventListener('visibilitychange', onHide);

  const N = () => run.n;
  const turns = () => TOTAL + N();
  const answerOpen = () => phase === 'running' && current >= N() && answers[current - N()] == null;
  const canGoNext = () => LEVELS.indexOf(run) + 1 <= prog.ui && LEVELS.indexOf(run) + 1 < LEVELS.length;

  function buildPad() {
    pad = keypad(onKey, { showBack: false, showOk: false,
      extra: run.animals.map((a) => ({ key: a, label: ANIMALS[a].emoji })) });
    padSlot.replaceChildren(pad);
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
    select.replaceChildren(...LEVELS.slice(0, prog.ui + 1).map((L, i) =>
      h('option', { value: i, selected: i === li }, levelLabel(L))));
    select.disabled = phase === 'running' || phase === 'countdown';
  }

  function renderProgress() {
    progress.style.gridTemplateColumns = `repeat(${turns()}, 1fr)`;
    progress.replaceChildren(...Array.from({ length: turns() }, (_, i) => {
      let cls = 'tick';
      if (i < N()) cls += ' warmup';
      if (i >= TOTAL) cls += ' extra';
      if (i === current && phase === 'running') cls += ' now';
      else if (i >= N() && (i < current || phase === 'result')) {
        const a = answers[i - N()];
        cls += a == null ? ' miss' : a === seq[i - N()] ? ' good' : ' bad';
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
      sub.textContent = N() === 1 ? 'Remember the first one…' : `Remember the first ${N()}…`;
    } else if (phase === 'running') {
      const pos = current < TOTAL ? `${current + 1} of ${TOTAL}` : `Beep ${current - TOTAL + 1} of ${N()}`;
      if (current < N()) {
        prompt.textContent = 'Listen';
        prompt.classList.add('listen');
        sub.textContent = `${pos} · just remember it`;
      } else if (answerOpen()) {
        prompt.textContent = 'Type now';
        prompt.classList.add('go');
        sub.textContent = `${pos} · the one from ${plural(N())} back`;
      } else {
        const r = reactions[current - N()];
        prompt.textContent = r === 'good' ? '✓ Got it' : r === 'okay' ? (LANGS[ctx.lang]?.okay || 'You okay?') : 'WTF';
        prompt.classList.add(r === 'good' ? 'done' : 'wrong');
        sub.textContent = current + 1 < turns() ? `${pos} · wait for the next ${current + 1 < TOTAL ? 'one' : 'beep'}` : pos;
      }
    } else {
      prompt.textContent = '';
    }
  }

  // Before a round on a level with animals: tap to hear each one, and which key it is.
  function renderIntro() {
    if (phase !== 'ready' || !run.animals.length) { intro.replaceChildren(); return; }
    if (intro.dataset.level === run.id) return;
    intro.dataset.level = run.id;
    intro.replaceChildren(
      h('div', { class: 'note' }, run.adds ? `New: the ${ANIMALS[run.adds].label.toLowerCase()}. Tap to hear the sounds.` : 'Tap to hear the sounds.'),
      h('div', { class: 'animal-row' }, run.animals.map((a) => h('button', {
        class: 'animal-btn' + (a === run.adds ? ' new' : ''), type: 'button',
        onclick: () => { unlock(); playAnimal(a); },
      }, h('span', { class: 'animal-emoji' }, ANIMALS[a].emoji), h('span', {}, `${ANIMALS[a].label} · key ${ANIMALS[a].key.toUpperCase()}`)))));
  }

  function render() {
    const best = prog.best[run.id];
    info.textContent = `${ctx.langLabel} · ${TOTAL} sounds · one every ${INTERVAL_MS / 1000}s` + (best != null ? ` · best ${best}%` : '');
    const open = answerOpen();
    pad.setDisabled(!open);
    pad.classList.toggle('live', open);
    padSlot.hidden = phase === 'ready' || phase === 'result';
    action.hidden = phase !== 'ready';
    action.textContent = '▶ Start';
    repeatBtn.hidden = phase !== 'result';
    repeatBtn.textContent = `↻ Repeat ${run.id}-back`;
    nextBtn.hidden = phase !== 'result' || !canGoNext();
    if (canGoNext()) nextBtn.textContent = `Next level: ${levelLabel(LEVELS[LEVELS.indexOf(run) + 1])} ▶`;
    repeatBtn.classList.toggle('primary', !canGoNext());
    repeatBtn.classList.toggle('secondary', canGoNext());
    renderPrompt();
    renderProgress();
    renderSelect();
    renderIntro();
  }

  function toReady(msg) {
    phase = 'ready';
    run = LEVELS[li];
    current = -1;
    answers = [];
    review.replaceChildren();
    buildPad();
    message.className = 'message';
    const n = run.n;
    const animals = run.animals.length
      ? ` Some are animal sounds: answer those with the animal keys (${run.animals.map((a) => ANIMALS[a].emoji).join(' ')}).` : '';
    message.textContent = msg || (n === 1
      ? `You'll hear ${TOTAL} sounds. From the 2nd one on, each time a new one plays, type the one just before it. After the last one, a beep is your turn to type it.${animals}`
      : `You'll hear ${TOTAL} sounds. From number ${n + 1} on, each time a new one plays, type the one from ${plural(n)} back. After the last one, ${n} beeps give you turns for the final ${n}.${animals}`);
    render();
  }

  async function start() {
    if (phase !== 'ready' && phase !== 'result') return;
    unlock();
    run = LEVELS[li];
    seq = Array.from({ length: TOTAL }, () => randomItem(run));
    answers = Array(TOTAL).fill(null);
    reactions = [];
    current = -1;
    review.replaceChildren();
    buildPad();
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
      if (k < TOTAL) {
        if (ANIMALS[seq[k]]) { stop(); playAnimal(seq[k]); }
        else speak(seq[k], ctx.lang, { maxMs: INTERVAL_MS, interrupt: true });
      } else beep();
      render();
      // schedule against the start time so the pace doesn't drift
      timer = setTimeout(() => tick(k + 1), Math.max(0, t0 + (k + 1) * INTERVAL_MS - performance.now()));
    };
    tick(0);
  }

  function onKey(k) {
    const valid = /^[0-9]$/.test(k) || run.animals.includes(k);
    if (!valid || !answerOpen()) return;
    pad.flash(k);
    const i = current - N();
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
    const idx = LEVELS.indexOf(run);
    prog.best[run.id] = Math.max(prog.best[run.id] ?? 0, pct);
    if (pct >= PASS_PERCENT && idx >= prog.ui && idx + 1 < LEVELS.length) {
      prog.ui = idx + 1;
      prog.li = idx + 1; // next visit starts at the new level
      message.textContent = `${score}. Level up! ${levelLabel(LEVELS[idx + 1])} unlocked.`;
      message.className = 'message levelup';
    } else {
      message.textContent = `${score}.` + (pct >= PASS_PERCENT ? ' Nice!' : ` ${PASS_PERCENT}% to pass.`);
      message.className = pct >= PASS_PERCENT ? 'message good' : 'message';
    }
    ctx.persist();
    renderReview();
    render();
  }

  // What was played vs. what you entered for each one.
  function renderReview() {
    const row = (label, cells) => h('div', { class: 'review-row' }, h('span', { class: 'review-label' }, label), ...cells);
    review.replaceChildren(
      row('Heard', seq.map((d) => h('span', { class: 'cell' }, show(d)))),
      row('You', seq.map((d, i) => {
        const a = answers[i];
        const cls = a == null ? 'cell miss' : a === d ? 'cell good' : 'cell bad';
        return h('span', { class: cls }, a == null ? '–' : show(a));
      })),
    );
  }

  function abort() { clearTimeout(timer); stop(); if (phase === 'countdown' || phase === 'running') phase = 'ready'; }

  toReady();

  return () => { alive = false; abort(); unbind(); document.removeEventListener('visibilitychange', onHide); };
}
