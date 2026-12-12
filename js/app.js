import { h } from './ui.js';
import * as store from './storage.js';
import { LANGS, stop, supported, voiceStatus } from './speech.js';
import { numberPanel, stopListening } from './listen.js';
import { VERSION } from './version.js';
import * as digits from './games/digits.js';
import * as nback from './games/nback.js';
import * as learn from './games/learn.js';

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
    ['Tap ', h('b', {}, 'Add'), '. Then open Orca Smart from its icon. It works without internet.'],
  ];
  return [['Open the browser menu (', h('b', {}, '⋮'), ' or ', h('b', {}, '⋯'), ').'],
    ['Choose ', h('b', {}, 'Install app'), ' or ', h('b', {}, 'Add to Home screen'), '.']];
}

function showInstallSheet() {
  const close = () => overlay.remove();
  const overlay = h('div', { class: 'overlay', onclick: (e) => { if (e.target === overlay) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-label': 'Play Orca Smart offline' },
      h('img', { class: 'sheet-icon', src: 'icons/orca-192.png', alt: '' }),
      h('h2', {}, 'Play it offline'),
      h('p', { class: 'note' }, 'Put Orca Smart on your Home Screen. It opens full-screen like an app and works without internet.'),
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

const isKnown = (lang) => state.known.includes(lang);
// In a language you're learning, the other games open once Learn the Numbers is passed.
const locked = (id) => id !== 'learn' && !isKnown(state.lang) && !progress().learn.passed;

// Each game's `research`: what well-run studies found, stated as they found it (no hype).
const GAMES = {
  learn: { mod: learn, title: 'Learn the Numbers',
    blurb: 'Learn 0 to 100 in small steps: hear a number, type it. Tap any number to hear it first.',
    status: () => {
      const p = learn.learnLevels(progress().learn);
      if (p.ui === 0 && p.best[0] == null) return isKnown(state.lang) ? 'Warm-up' : 'Start here';
      return `${learn.levelTitle(p.ui)}` + (p.passed ? ' · games open ✓' : '');
    },
    research: {
      text: 'Testing yourself beats re-studying. Students learning Swahili words remembered about 80% a week later when they kept recalling them, versus about 35% when they only studied them again.',
      source: 'Karpicke & Roediger, Science, 2008' } },
  digits: { mod: digits, title: 'Digit Memory', blurb: 'Hear a number, then type it back. It gets longer as you level up.',
    status: () => `Level ${progress().digits.unlocked} · ${digits.digitsForLevel(progress().digits.unlocked)} digits`,
    research: {
      text: 'A review of 23 studies found that memory training like this reliably improves the trained skill and similar memory tasks, but showed no convincing gains in general abilities such as reading or reasoning.',
      source: 'Melby-Lervåg & Hulme, Developmental Psychology, 2013' } },
  nback: { mod: nback, title: 'N-Back', blurb: 'Hear 20 sounds. While each one plays, type the one from N steps earlier. Animal sounds join from 4b on.',
    status: () => `${nback.levelLabel(nback.LEVELS[nback.nbackLevels(progress().nback).ui])} unlocked`,
    research: {
      text: 'A review of 33 n-back training studies found clear gains on n-back tasks, small gains on other working-memory tasks, and little to no effect on intelligence.',
      source: 'Soveri et al., Psychonomic Bulletin & Review, 2017' } },
};

// Learning a language: Learn the Numbers first. Knowing it: the memory games first.
const gameOrder = () => (isKnown(state.lang) ? ['digits', 'nback', 'learn'] : ['learn', 'digits', 'nback']);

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
  stopListening(); stop();
  app.replaceChildren();
  const id = location.hash.replace(/^#\/?/, '');
  const game = GAMES[id];
  if (game) {
    const view = h('div', { class: 'view' });
    app.append(view);
    cleanup = game.mod.mount(view, {
      mode: game.mode, lang: state.lang, langLabel: LANGS[state.lang].label, progress: progress(), persist,
      goHome: () => { location.hash = ''; },
      goTo: (gameId) => { location.hash = `#/${gameId}`; },
    });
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

  const chip = ([code, l]) => h('button', {
    class: code === state.lang ? 'chip on' : 'chip', type: 'button', role: 'radio', 'aria-checked': String(code === state.lang),
    onclick: () => {
      state.lang = code; persist();
      route(); // redraw: each language has its own levels
    },
    'data-lang': code,
  }, l.label);
  const all = Object.entries(LANGS);
  const knownList = all.filter(([c]) => isKnown(c));
  const learningList = all.filter(([c]) => !isKnown(c));
  const group = (title, list) => h('div', { class: 'lang-group' },
    h('div', { class: 'lang-group-title' }, title),
    list.length ? h('div', { class: 'chips', role: 'radiogroup', 'aria-label': title }, list.map(chip))
      : h('div', { class: 'note' }, 'None yet'));
  const cur = LANGS[state.lang].label;
  const moveBtn = h('button', { class: 'btn ghost small move-lang', type: 'button', onclick: () => {
    state.known = isKnown(state.lang) ? state.known.filter((c) => c !== state.lang) : [...state.known, state.lang];
    persist();
    route();
  } }, isKnown(state.lang) ? `I’m still learning ${cur} numbers →` : `✓ I already know ${cur} numbers`);
  const langButtons = h('div', { class: 'langs' },
    group('I know', knownList), group('I’m learning', learningList), moveBtn);
  updateLangNote();
  setTimeout(updateLangNote, 800); // voices load asynchronously on some browsers

  const offlineNote = h('p', { class: 'note offline-ok' });
  offlineReady().then((ok) => { if (ok) offlineNote.textContent = '✓ Saved on this device: works without internet.'; });

  app.append(
    h('div', { class: 'view home' },
      h('header', { class: 'hero' },
        h('img', { class: 'logo', src: 'icons/orca-192.png', alt: '' }),
        h('h1', {}, 'Orca Smart'),
        isStandalone() ? null : h('button', { class: 'btn primary install-btn', type: 'button', onclick: onInstallClick }, '⬇ Play it offline')),
      h('section', { class: 'settings top' },
        h('h3', {}, 'Language'), langButtons, langNote),
      h('div', { class: 'cards' },
        gameOrder().map((id) => {
          const g = GAMES[id];
          if (locked(id)) {
            return h('a', { class: 'card locked', href: '#/learn' },
              h('h2', {}, g.title), h('p', {}, g.blurb),
              h('span', { class: 'status' }, `🔒 Pass Learn the Numbers first`));
          }
          return h('a', { class: 'card' + (id === 'learn' && !isKnown(state.lang) ? ' featured' : ''), href: `#/${id}` },
            h('h2', {}, g.title), h('p', {}, g.blurb), h('span', { class: 'status' }, g.status()),
            g.research ? h('p', { class: 'research' }, h('span', { class: 'research-tag' }, 'Research'), ' ', g.research.text, ' ',
              h('span', { class: 'research-src' }, `(${g.research.source})`)) : null);
        })),
      h('section', { class: 'settings' },
        numberPanel(state.lang),
        h('p', { class: 'note' }, 'Progress is saved on this device.'),
        h('p', { class: 'note version' }, `Version ${VERSION}`),
        offlineNote,
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => {
          if (confirm('Reset all progress on this device?')) { Object.assign(state, store.reset()); route(); }
        } }, 'Reset progress')),
    ),
  );
}

// New version check: version.json always comes from the network (the service worker skips it),
// while the app itself runs from the offline copy. If they differ, offer the update.
const newer = (a, b) => {
  const [a1, a2] = a.split('.').map(Number), [b1, b2] = b.split('.').map(Number);
  return a1 > b1 || (a1 === b1 && a2 > b2);
};
async function checkForUpdate() {
  if (!navigator.onLine || location.protocol === 'file:') return;
  try {
    const res = await fetch('version.json', { cache: 'no-store' });
    const latest = (await res.json()).version;
    if (latest && newer(latest, VERSION)) showUpdateBanner(latest);
  } catch { /* offline or no file: nothing to do */ }
}
function showUpdateBanner(latest) {
  if (document.querySelector('.update-banner')) return;
  const btn = h('button', { class: 'btn primary', type: 'button', onclick: async () => {
    btn.disabled = true; btn.textContent = 'Updating…';
    const reload = () => location.reload();
    navigator.serviceWorker?.addEventListener('controllerchange', reload);
    try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch {}
    setTimeout(reload, 4000); // in case no new worker takes over (e.g. it already did)
  } }, 'Update now');
  document.body.prepend(h('div', { class: 'update-banner', role: 'status' },
    h('span', {}, `Orca Smart ${latest} is out (you have ${VERSION}).`), btn));
}

window.addEventListener('hashchange', route);
route();
store.requestPersistence();
checkForUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// Tidy the URL after the boot safety net's one automatic retry.
if (location.search.includes('retry=1')) history.replaceState(null, '', location.pathname + location.hash);
