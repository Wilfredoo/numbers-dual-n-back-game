// "Hear the numbers" panel: a tile per number. Tap one to hear it, or play them all.
// Used on the home screen (1-9, then 0, like the keypad) and inside Learn the Numbers
// (that level's numbers; from level 2 on in mixed-up positions so you learn the sound,
// not where the tile sits).
import { h, wait } from './ui.js';
import { LANGS, speak, unlock, stop, numberWord } from './speech.js';

export const ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

let run = 0; // bumped to cancel whatever is playing

export function stopListening() { run++; stop(); }

export function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// opts: { numbers (default 1-9, 0), shuffle, title, subtitle,
//         marked: Set of numbers as strings to highlight (e.g. ones you got wrong) }
export function numberPanel(lang, { numbers = ORDER, shuffle = false, title, subtitle, marked } = {}) {
  const label = LANGS[lang].label;
  const order = shuffle ? shuffled(numbers) : numbers;
  const tiles = new Map();
  for (const d of order) {
    const word = numberWord(lang, d);
    tiles.set(d, h('button', {
      class: 'num-tile' + (marked?.has(String(d)) ? ' marked' : ''), type: 'button', 'aria-label': `Hear ${d}`,
      onclick: () => { run++; setPlaying(false); unlock(); sayOne(d); },
    }, h('span', { class: 'num-digit' }, d), word ? h('span', { class: 'num-word', lang: LANGS[lang].tag }, word) : null));
  }

  async function sayOne(d) {
    const tile = tiles.get(d);
    tile.classList.add('speaking');
    await speak(String(d), lang);
    tile.classList.remove('speaking');
  }

  const playBtn = h('button', { class: 'btn play-all', type: 'button', onclick: async () => {
    if (playBtn.dataset.playing) { stopListening(); setPlaying(false); return; }
    const mine = ++run;
    unlock();
    setPlaying(true);
    // Play the marked ones only, if any are marked; otherwise all of them.
    const base = marked?.size ? order.filter((d) => marked.has(String(d))) : order;
    const list = shuffle ? shuffled(base) : base;
    for (const d of list) {
      if (mine !== run) return;
      await sayOne(d);
      await wait(350);
    }
    if (mine === run) setPlaying(false);
  } });
  const playLabel = marked?.size ? '▶ Play marked' : '▶ Play all';
  function setPlaying(on) {
    if (on) playBtn.dataset.playing = '1'; else delete playBtn.dataset.playing;
    playBtn.textContent = on ? '■ Stop' : playLabel;
  }
  setPlaying(false);

  return h('div', { class: 'listen-panel' },
    h('div', { class: 'listen-head' },
      h('div', {},
        h('strong', {}, title || `Hear the numbers in ${label}`),
        h('div', { class: 'note' }, subtitle || 'Tap a number, or play them all.')),
      playBtn),
    h('div', { class: 'num-grid' + (numbers.length > 10 ? ' many' : '') }, [...tiles.values()]));
}
