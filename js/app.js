import { h } from './ui.js';
import * as store from './storage.js';
import { LANGS, speak, unlock, supported, hasVoice } from './speech.js';
import * as digits from './games/digits.js';
import * as nback from './games/nback.js';

const app = document.getElementById('app');
const state = store.load();
const persist = () => store.save(state);
let cleanup = null;

const GAMES = {
  digits: { mod: digits, title: 'Digit Memory', blurb: 'Hear a number, then type it back. It gets longer as you level up.',
    status: () => `Level ${state.digits.unlocked} · ${digits.digitsForLevel(state.digits.unlocked)} digits` },
  nback: { mod: nback, title: 'N-Back', blurb: 'Hear 20 digits. While each one plays, type the digit from N steps earlier.',
    status: () => `${state.nback.unlocked}-back unlocked` },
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
  app.replaceChildren();
  const id = location.hash.replace(/^#\/?/, '');
  const game = GAMES[id];
  if (game) {
    const view = h('div', { class: 'view' });
    app.append(view);
    cleanup = game.mod.mount(view, { state, persist, goHome: () => { location.hash = ''; } });
  } else {
    renderHome();
  }
  window.scrollTo(0, 0);
}

function renderHome() {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  const langNote = h('p', { class: 'note' });
  const updateLangNote = () => {
    langNote.textContent = !supported ? 'This browser can’t speak. Try Safari or Chrome.'
      : hasVoice(state.lang) ? '' : `No ${LANGS[state.lang].label} voice found on this device. Add one in your device's speech/accessibility settings.`;
  };

  const langButtons = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Voice language' },
    Object.entries(LANGS).map(([code, l]) => h('button', {
      class: code === state.lang ? 'chip on' : 'chip', type: 'button', role: 'radio', 'aria-checked': String(code === state.lang),
      onclick: () => {
        state.lang = code; persist();
        langButtons.querySelectorAll('.chip').forEach((b) => {
          const on = b.dataset.lang === code; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on));
        });
        updateLangNote();
        unlock(); speak(l.test, code);
      },
      'data-lang': code,
    }, l.label)));
  updateLangNote();
  setTimeout(updateLangNote, 800); // voices load asynchronously on some browsers

  const offlineNote = h('p', { class: 'note offline-ok' });
  offlineReady().then((ok) => { if (ok) offlineNote.textContent = '✓ Saved on this device: works without internet.'; });

  app.append(
    h('div', { class: 'view home' },
      h('header', { class: 'hero' }, h('h1', {}, 'Numbers'), h('p', {}, 'Listen. Remember. Type.')),
      h('div', { class: 'cards' },
        Object.entries(GAMES).map(([id, g]) => h('a', { class: 'card', href: `#/${id}` },
          h('h2', {}, g.title), h('p', {}, g.blurb), h('span', { class: 'status' }, g.status())))),
      h('section', { class: 'settings' },
        h('h3', {}, 'Voice'), langButtons, langNote,
        h('p', { class: 'note' }, 'Progress is saved on this device.'),
        offlineNote,
        !standalone ? h('p', { class: 'note install' }, isIOS
          ? 'To use it offline: tap Share, then “Add to Home Screen”, and open it from the new icon.'
          : 'To use it offline: open the browser menu and choose “Install app” or “Add to Home screen”.') : null,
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
