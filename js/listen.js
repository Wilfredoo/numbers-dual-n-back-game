// "Hear the numbers" panel: ten tiles (1-9, then 0, like the keypad). Tap one to hear it,
// or play them all. Used on the home screen and inside Learn the Numbers.
import { h, wait } from './ui.js';
import { LANGS, speak, unlock, stop, numberNames } from './speech.js';

export const ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

let run = 0; // bumped to cancel whatever is playing

export function stopListening() { run++; stop(); }

// opts: { title, subtitle, marked: Set of digits to highlight (e.g. ones you got wrong) }
export function numberPanel(lang, { title, subtitle, marked } = {}) {
  const label = LANGS[lang].label;
  const names = numberNames(lang);
  const tiles = new Map();
  for (const d of ORDER) {
    tiles.set(d, h('button', {
      class: 'num-tile' + (marked?.has(String(d)) ? ' marked' : ''), type: 'button', 'aria-label': `Hear ${d}`,
      onclick: () => { run++; setPlaying(false); unlock(); sayOne(d); },
    }, h('span', { class: 'num-digit' }, d), h('span', { class: 'num-word', lang: LANGS[lang].tag }, names[d])));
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
    const list = marked?.size ? ORDER.filter((d) => marked.has(String(d))) : ORDER;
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
    h('div', { class: 'num-grid' }, [...tiles.values()]));
}
