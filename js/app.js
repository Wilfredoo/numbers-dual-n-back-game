import { h } from './ui.js';
import * as store from './storage.js';
import { LANGS, speak, unlock, supported, voiceStatus } from './speech.js';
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
  const ua = navigator.userAgent;
  const share = h('span', { class: 'share-glyph', 'aria-label': 'Share icon' }, '⇧');
  if (isIOS && /FxiOS/.test(ua)) return [['Tap ', share, ' Share, the first icon at the ', h('b', {}, 'left end of the address bar'), '.'],
    ['Choose ', h('b', {}, 'Add to Home Screen'), '. (Not there? Try the ', h('b', {}, '⋯'), ' menu.)'], ['Tap ', h('b', {}, 'Add'), '.']];
  if (isIOS && /CriOS|EdgiOS/.test(ua)) return [['Tap ', share, ' Share in the ', h('b', {}, 'address bar'), '.'],
    ['Choose ', h('b', {}, 'Add to Home Screen'), '.'], ['Tap ', h('b', {}, 'Add'), '.']];
  if (isIOS) return [['Tap ', share, ' Share (', h('b', {}, 'top right'), ' on iPad, bottom on iPhone; it may be inside the ', h('b', {}, '⋯'), ' menu).'],
    ['Scroll down and choose ', h('b', {}, 'Add to Home Screen'), '.'], ['Tap ', h('b', {}, 'Add'), '.']];
  return [['Open the browser menu (', h('b', {}, '⋮'), ' or ', h('b', {}, '⋯'), ').'],
    ['Choose ', h('b', {}, 'Install app'), ' or ', h('b', {}, 'Add to Home screen'), '.']];
}

function showInstallSheet() {
  const close = () => overlay.remove();
  const overlay = h('div', { class: 'overlay', onclick: (e) => { if (e.target === overlay) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-label': 'Install Numbers' },
      h('img', { class: 'sheet-icon', src: 'icons/icon-192.png', alt: '' }),
      h('h2', {}, 'Put Numbers on your Home Screen'),
      h('p', { class: 'note' }, 'It opens full-screen like an app and works without internet.'),
      h('ol', { class: 'steps' }, installSteps().map((parts) => h('li', {}, parts))),
      navigator.share && isIOS ? h('button', { class: 'btn', type: 'button', onclick: () => {
        navigator.share({ title: 'Numbers', url: location.origin + location.pathname }).catch(() => {});
      } }, 'Open the share menu') : null,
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
        langButtons.querySelectorAll('.chip').forEach((b) => {
          const on = b.dataset.lang === code; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on));
        });
        updateLangNote();
        unlock();
        (async () => { for (const d of ['1', '2', '3']) { await speak(d, code); await wait(150); } })();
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
        h('img', { class: 'logo', src: 'icons/icon-192.png', alt: '' }),
        h('h1', {}, 'Numbers'), h('p', {}, 'Listen. Remember. Type.'),
        isStandalone() ? null : h('button', { class: 'btn primary install-btn', type: 'button', onclick: onInstallClick }, '＋ Add to Home Screen')),
      h('div', { class: 'cards' },
        Object.entries(GAMES).map(([id, g]) => h('a', { class: 'card', href: `#/${id}` },
          h('h2', {}, g.title), h('p', {}, g.blurb), h('span', { class: 'status' }, g.status())))),
      h('section', { class: 'settings' },
        h('h3', {}, 'Voice'), langButtons, langNote,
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
