// Progress lives on this device only (no accounts). Each language has its own levels.
const KEY = 'numbers.v1';
const SCHEMA = 3; // 2: Digit Memory level = number of digits. 3: progress per language.

const GAME_DEFAULTS = {
  digits: { level: 5, unlocked: 5, played: 0, correct: 0 }, // levels 3 and 4 are always open too
  nback: { n: 1, unlocked: 1, best: {} }, // best: { [n]: bestPercent }; starts at 1-back
  learn: { li: 0, ui: 0, best: {}, passed: false }, // Learn the Numbers levels; passing 0–10 opens the other games
};

// `known`: languages whose numbers you already know (all games open right away).
// The rest are "learning": start with Learn the Numbers.
const DEFAULTS = { schema: SCHEMA, lang: 'en', known: ['en', 'de', 'es'], progress: {} };

function merge(base, saved) {
  const out = { ...base };
  for (const k of Object.keys(saved || {})) {
    const b = base[k], s = saved[k];
    out[k] = b && typeof b === 'object' && !Array.isArray(b) && s && typeof s === 'object' ? merge(b, s) : s;
  }
  return out;
}

function migrate(saved) {
  if (!saved || saved.schema >= SCHEMA) return saved;
  if (!saved.schema && saved.digits) {
    // Schema 1 counted Digit Memory levels from 1 (= 3 digits).
    saved.digits.level = Math.max(3, (saved.digits.level || 1) + 2);
    saved.digits.unlocked = Math.max(5, (saved.digits.unlocked || 1) + 2);
  }
  // Before schema 3 there was one shared progress; it was earned in English.
  const progress = {};
  if (saved.digits || saved.nback) progress.en = { digits: saved.digits || {}, nback: saved.nback || {} };
  return { schema: SCHEMA, lang: saved.lang || 'en', progress };
}

export function load() {
  try {
    return merge(DEFAULTS, migrate(JSON.parse(localStorage.getItem(KEY))));
  } catch {
    return structuredClone(DEFAULTS);
  }
}

// This language's progress, created on first use.
export function progressFor(state, lang) {
  state.progress[lang] = merge(GAME_DEFAULTS, state.progress[lang] || {});
  return state.progress[lang];
}

export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or disabled */ }
}

export function reset() {
  localStorage.removeItem(KEY);
  return load();
}

// Ask the browser not to evict our data (helps on iOS when installed to the home screen).
export function requestPersistence() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
