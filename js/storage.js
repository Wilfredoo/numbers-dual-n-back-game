// Progress lives on this device only (no accounts). Bump KEY's version if the shape changes.
const KEY = 'numbers.v1';

const DEFAULTS = {
  lang: 'en',
  digits: { level: 1, unlocked: 1, played: 0, correct: 0 },
  nback: { n: 2, unlocked: 2, best: {} }, // best: { [n]: bestPercent }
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
    return merge(DEFAULTS, JSON.parse(localStorage.getItem(KEY)));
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
