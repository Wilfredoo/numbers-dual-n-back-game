// Digit Memorization: hear a number, then type it back.
// Level L plays L digits. You start at 5 (3 and 4 are open for warming up).
// Three correct in a row unlocks the next level.
import { h, keypad, bindKeyboard, wait, randomDigits } from '../ui.js';
import { speak, unlock, stop } from '../speech.js';
import { stopListening } from '../listen.js';

export const MAX_LEVEL = 30;
export const STREAK_TO_PASS = 3;
const GAP_MS = 350; // pause between spoken digits (fixed)

export const MIN_LEVEL = 3;
export const digitsForLevel = (level) => level;

export function mount(root, ctx) {
  const prog = ctx.progress.digits;
  let level = Math.max(MIN_LEVEL, Math.min(prog.level, prog.unlocked));
  let streak = 0;
  let phase = 'ready'; // ready | listening | input | result
  let number = [];
  let typed = [];
  let alive = true;
  let playRun = 0; // only the newest Listen may speak

  const levelSelect = h('select', { class: 'level-select', 'aria-label': 'Level', onchange: (e) => setLevel(+e.target.value) });
  const info = h('div', { class: 'info' });
  const dots = h('div', { class: 'streak', 'aria-label': 'Correct in a row' });
  const slots = h('div', { class: 'slots' });
  const message = h('div', { class: 'message', 'aria-live': 'polite' });
  const action = h('button', { class: 'btn primary big', type: 'button', onclick: onAction });
  const pad = keypad(onKey);

  root.append(
    h('header', { class: 'bar' },
      h('button', { class: 'btn ghost', type: 'button', onclick: ctx.goHome }, '← Home'),
      h('h1', {}, 'Digit Memory'),
      levelSelect),
    h('section', { class: 'game' }, info, dots, slots, message, action, pad),
  );

  const unbind = bindKeyboard((k) => {
    if (k === 'ok' && (phase === 'ready' || phase === 'result')) return onAction();
    onKey(k);
  });

  function setLevel(l) {
    level = Math.max(MIN_LEVEL, Math.min(l, prog.unlocked));
    prog.level = level;
    ctx.persist();
    streak = 0;
    toReady();
  }

  function renderLevelSelect() {
    levelSelect.replaceChildren(
      ...Array.from({ length: prog.unlocked - MIN_LEVEL + 1 }, (_, i) => i + MIN_LEVEL).map((l) =>
        h('option', { value: l, selected: l === level }, `Level ${l}`)),
    );
  }

  function render() {
    // During the result, keep the length of the number just played (a level-up adds a slot only after Next).
    const n = phase === 'result' ? number.length : digitsForLevel(level);
    info.textContent = `${ctx.langLabel} · ${n} digits`;
    dots.replaceChildren(...Array.from({ length: STREAK_TO_PASS }, (_, i) =>
      h('span', { class: i < streak ? 'dot on' : 'dot' })));
    slots.replaceChildren(...Array.from({ length: n }, (_, i) => {
      let cls = 'slot';
      let text = typed[i] ?? '';
      if (phase === 'result') {
        cls += typed[i] === number[i] ? ' good' : ' bad';
      } else if (i === typed.length && phase === 'input') cls += ' cursor';
      return h('span', { class: cls }, text);
    }));
    slots.classList.toggle('compact', n > 12);
    pad.setDisabled(phase !== 'input');
    pad.setOkEnabled(phase === 'input' && typed.length === n);
    action.hidden = phase === 'input';
    action.disabled = phase === 'listening';
    action.textContent = { ready: '▶ Listen', listening: 'Listening…', result: 'Next ▶' }[phase] || '';
    renderLevelSelect();
  }

  function toReady() {
    phase = 'ready';
    typed = [];
    message.textContent = 'Tap Listen, remember the number, then type it.';
    message.className = 'message';
    render();
  }

  async function onAction() {
    if (phase !== 'ready' && phase !== 'result') return;
    stopListening(); // nothing else may talk over the number (e.g. the home screen's Play all)
    unlock();
    const run = ++playRun;
    number = randomDigits(digitsForLevel(level));
    typed = [];
    phase = 'listening';
    message.textContent = 'Listen…';
    message.className = 'message';
    render();
    await wait(500);
    for (const d of number) {
      if (!alive || phase !== 'listening' || run !== playRun) return;
      await speak(d, ctx.lang);
      await wait(GAP_MS);
    }
    if (!alive) return;
    phase = 'input';
    message.textContent = 'Now type it.';
    render();
  }

  function onKey(k) {
    if (phase !== 'input' || !/^([0-9]|back|ok)$/.test(k)) return;
    pad.flash(k);
    const n = digitsForLevel(level);
    if (k === 'back') typed.pop();
    else if (k === 'ok') { if (typed.length === n) return check(); }
    else if (typed.length < n) typed.push(k);
    render();
  }

  function check() {
    const ok = typed.join('') === number.join('');
    prog.played++;
    phase = 'result';
    if (ok) {
      prog.correct++;
      streak++;
      if (streak >= STREAK_TO_PASS && level < MAX_LEVEL) {
        level++;
        prog.unlocked = Math.max(prog.unlocked, level);
        prog.level = level;
        streak = 0;
        message.textContent = `Level up! Now ${digitsForLevel(level)} digits.`;
        message.className = 'message levelup';
      } else {
        message.textContent = 'Correct!';
        message.className = 'message good';
      }
    } else {
      streak = 0;
      message.replaceChildren('It was ', h('strong', { class: 'reveal' }, number.join(' ')));
      message.className = 'message bad';
    }
    ctx.persist();
    render();
  }

  toReady();

  return () => { alive = false; playRun++; stop(); unbind(); };
}
