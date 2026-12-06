// Progress lives on this device only (no accounts). Bump KEY's version if the shape changes.
const KEY = 'numbers.v1';

const SCHEMA = 2; // 2: Digit Memory level = number of digits (was digits - 2)

const DEFAULTS = {
  schema: SCHEMA,
  lang: 'en',
  digits: { level: 5, unlocked: 5, played: 0, correct: 0 }, // levels 3 and 4 are always open too
  nback: { n: 1, unlocked: 1, best: {} }, // best: { [n]: bestPercent }
};

function merge(base, saved) {
  const out = { ...base };
  for (const k of Object.keys(saved || {})) {
    const b = base[k], s = saved[k];
    out[k] = b && typeof b === 'object' && !Array.isArray(b) && s && typeof s === 'object' ? merge(b, s) : s;
  }
  return out;
}

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && !saved.schema && saved.digits) {
      // Old saves counted Digit Memory levels from 1 (= 3 digits).
      saved.digits.level = Math.max(3, (saved.digits.level || 1) + 2);
      saved.digits.unlocked = Math.max(5, (saved.digits.unlocked || 1) + 2);
      saved.schema = SCHEMA;
    }
    return merge(DEFAULTS, saved);
  } catch {
    return structuredClone(DEFAULTS);
  }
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
