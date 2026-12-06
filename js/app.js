import { h } from './ui.js';
import * as store from './storage.js';
import { LANGS, speak, unlock, stop, supported, voiceStatus, numberNames } from './speech.js';
import { wait } from './ui.js';
import * as digits from './games/digits.js';
import * as nback from './games/nback.js';

const app = document.getElementById('app');

// Install support. Chrome/Edge/Android hand us a real install prompt; iOS doesn't, so we guide instead.
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
window.addEventListener('appinstalled', () => { installPrompt = null; document.querySelector('.install-btn')?.remove(); });
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function installSteps() {
  // Browsers on iPad often pretend to be Safari, so cover them all instead of guessing.
  const share = h('span', { class: 'share-glyph', 'aria-label': 'Share icon' }, '⇧');
  if (isIOS) return [
    ['Tap your browser’s ', share, ' ', h('b', {}, 'Share'), ' button:',
      h('ul', {},
        h('li', {}, h('b', {}, 'Firefox:'), ' left end of the address bar'),
        h('li', {}, h('b', {}, 'Safari:'), ' top right (or inside the ⋯ menu)'),
        h('li', {}, h('b', {}, 'Chrome:'), ' right end of the address bar'))],
    ['Scroll down and choose ', h('b', {}, 'Add to Home Screen'), '.'],
    ['Tap ', h('b', {}, 'Add'), '. Then open Orca Memory from its icon. It works without internet.'],
  ];
  return [['Open the browser menu (', h('b', {}, '⋮'), ' or ', h('b', {}, '⋯'), ').'],
    ['Choose ', h('b', {}, 'Install app'), ' or ', h('b', {}, 'Add to Home screen'), '.']];
}

function showInstallSheet() {
  const close = () => overlay.remove();
  const overlay = h('div', { class: 'overlay', onclick: (e) => { if (e.target === overlay) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-label': 'Play Orca Memory offline' },
      h('img', { class: 'sheet-icon', src: 'icons/orca-192.png', alt: '' }),
      h('h2', {}, 'Play it offline'),
      h('p', { class: 'note' }, 'Put Orca Memory on your Home Screen. It opens full-screen like an app and works without internet.'),
      h('ol', { class: 'steps' }, installSteps().map((parts) => h('li', {}, parts))),
      h('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Close')));
  document.body.append(overlay);
}

async function onInstallClick() {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null;
    return;
  }
  showInstallSheet();
}
const state = store.load();
const persist = () => store.save(state);
let cleanup = null;

const progress = () => store.progressFor(state, state.lang); // levels for the current language

const GAMES = {
  digits: { mod: digits, title: 'Digit Memory', blurb: 'Hear a number, then type it back. It gets longer as you level up.',
    status: () => `Level ${progress().digits.unlocked} · ${digits.digitsForLevel(progress().digits.unlocked)} digits` },
  nback: { mod: nback, title: 'N-Back', blurb: 'Hear 20 digits. While each one plays, type the digit from N steps earlier.',
    status: () => `${progress().nback.unlocked}-back unlocked` },
};

// True once the service worker has cached the app.
async function offlineReady() {
  try {
    if (!('serviceWorker' in navigator) || !window.caches) return false;
    await navigator.serviceWorker.ready;
    return (await caches.keys()).some((k) => k.startsWith('numbers-'));
  } catch { return false; }
}

// Shown on any screen if the browser silently refuses to speak.
window.addEventListener('speech-blocked', () => {
  if (document.querySelector('.banner')) return;
  const view = app.querySelector('.view');
  if (!view) return;
  view.prepend(h('div', { class: 'banner' },
    h('strong', {}, 'No sound? '),
    'This browser seems to be blocking the voice (Brave does this with Shields on). ',
    'Turn Shields off for this site, use Safari, or add the app to your Home Screen and open it from there.'));
});

function route() {
  if (cleanup) { cleanup(); cleanup = null; }
  listenRun++; stop();
  app.replaceChildren();
  const id = location.hash.replace(/^#\/?/, '');
  const game = GAMES[id];
  if (game) {
    const view = h('div', { class: 'view' });
    app.append(view);
    cleanup = game.mod.mount(view, {
      lang: state.lang, langLabel: LANGS[state.lang].label, progress: progress(), persist,
      goHome: () => { location.hash = ''; },
    });
  } else {
    renderHome();
  }
  window.scrollTo(0, 0);
}

// "Hear the numbers": tap a digit to hear it, or play 0-9 in order.
let listenRun = 0; // bumped to cancel a playing sequence
function numberPanel() {
  const lang = state.lang;
  const label = LANGS[lang].label;
  const names = numberNames(lang);
  const tiles = Array.from({ length: 10 }, (_, d) => h('button', {
    class: 'num-tile', type: 'button', 'aria-label': `Hear ${d}`,
    onclick: () => { listenRun++; setPlaying(false); unlock(); sayOne(d); },
  }, h('span', { class: 'num-digit' }, d), h('span', { class: 'num-word', lang: LANGS[lang].tag }, names[d])));

  async function sayOne(d) {
    tiles[d].classList.add('speaking');
    await speak(String(d), lang);
    tiles[d].classList.remove('speaking');
  }

  const playBtn = h('button', { class: 'btn play-all', type: 'button', onclick: async () => {
    if (playBtn.dataset.playing) { listenRun++; stop(); setPlaying(false); return; }
    const run = ++listenRun;
    unlock();
    setPlaying(true);
    for (let d = 0; d < 10; d++) {
      if (run !== listenRun) return;
      await sayOne(d);
      await wait(350);
    }
    if (run === listenRun) setPlaying(false);
  } });
  function setPlaying(on) {
    if (on) playBtn.dataset.playing = '1'; else delete playBtn.dataset.playing;
    playBtn.textContent = on ? '■ Stop' : '▶ Play 0–9';
  }
  setPlaying(false);

  return h('div', { class: 'listen-panel' },
    h('div', { class: 'listen-head' },
      h('div', {}, h('strong', {}, `Hear the numbers in ${label}`), h('div', { class: 'note' }, 'Tap a number, or play them all.')),
      playBtn),
    h('div', { class: 'num-grid' }, tiles));
}

function renderHome() {

  const langNote = h('p', { class: 'note' });
  const updateLangNote = () => {
    const name = LANGS[state.lang].label;
    const st = voiceStatus(state.lang);
    let langName = (tag) => tag;
    try { const dn = new Intl.DisplayNames(['en'], { type: 'language' }); langName = (tag) => dn.of(tag.split('-')[0]); } catch {}
    langNote.textContent = !supported ? 'This browser can’t speak. Try Safari or Chrome.'
      : st.kind === 'approx' ? `This device has no ${name} voice, so a ${langName(st.via)} voice reads the ${name} number words. Pronunciation is approximate.`
      : st.kind === 'none' ? `No ${name} voice on this device. You can add one in your device's Settings → Accessibility → Spoken Content → Voices.`
      : '';
  };

  const langButtons = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Voice language' },
    Object.entries(LANGS).map(([code, l]) => h('button', {
      class: code === state.lang ? 'chip on' : 'chip', type: 'button', role: 'radio', 'aria-checked': String(code === state.lang),
      onclick: () => {
        state.lang = code; persist();
        route(); // redraw: each language has its own levels
      },
      'data-lang': code,
    }, l.label)));
  updateLangNote();
  setTimeout(updateLangNote, 800); // voices load asynchronously on some browsers

  const offlineNote = h('p', { class: 'note offline-ok' });
  offlineReady().then((ok) => { if (ok) offlineNote.textContent = '✓ Saved on this device: works without internet.'; });

  app.append(
    h('div', { class: 'view home' },
      h('header', { class: 'hero' },
        h('img', { class: 'logo', src: 'icons/orca-192.png', alt: '' }),
        h('h1', {}, 'Orca Memory'),
        isStandalone() ? null : h('button', { class: 'btn primary install-btn', type: 'button', onclick: onInstallClick }, '⬇ Play it offline')),
      h('div', { class: 'cards' },
        Object.entries(GAMES).map(([id, g]) => h('a', { class: 'card', href: `#/${id}` },
          h('h2', {}, g.title), h('p', {}, g.blurb), h('span', { class: 'status' }, g.status())))),
      h('section', { class: 'settings' },
        h('h3', {}, 'Voice'), langButtons, langNote, numberPanel(),
        h('p', { class: 'note' }, 'Progress is saved on this device.'),
        offlineNote,
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => {
          if (confirm('Reset all progress on this device?')) { Object.assign(state, store.reset()); route(); }
        } }, 'Reset progress')),
    ),
  );
}

window.addEventListener('hashchange', route);
route();
store.requestPersistence();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// Tidy the URL after the boot safety net's one automatic retry.
if (location.search.includes('retry=1')) history.replaceState(null, '', location.pathname + location.hash);
