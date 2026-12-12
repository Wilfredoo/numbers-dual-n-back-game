// Tiny DOM helper: h('div', { class: 'x', onclick }, child, 'text', ...)
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// Big on-screen number pad. onKey receives '0'-'9', 'back' or 'ok'.
// Physical keyboards work too while the pad is on screen.
// extra: more keys in a row below, e.g. [{ key: 'dog', label: '🐶' }].
export function keypad(onKey, { showBack = true, showOk = true, extra = [] } = {}) {
  const press = (k) => (e) => { e.preventDefault(); onKey(k); };
  const key = (k, label = k, cls = '') =>
    h('button', { class: `key ${cls}`, type: 'button', 'data-key': k, onpointerdown: press(k) }, label);
  const pad = h('div', { class: 'keypad' },
    ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => key(d)),
    showBack ? key('back', '⌫', 'key-fn') : h('span'),
    key('0'),
    showOk ? key('ok', '✓', 'key-ok') : h('span'),
    extra.length ? h('div', { class: 'keypad-extra' }, extra.map((x) => key(x.key, x.label, 'key-extra'))) : null,
  );
  pad.setDisabled = (disabled) => pad.querySelectorAll('button').forEach((b) => { b.disabled = disabled; });
  pad.setOkEnabled = (enabled) => { const ok = pad.querySelector('[data-key="ok"]'); if (ok) ok.disabled = !enabled; };
  pad.flash = (k) => {
    const b = pad.querySelector(`[data-key="${k}"]`);
    if (!b) return;
    b.classList.add('pressed');
    setTimeout(() => b.classList.remove('pressed'), 120);
  };
  return pad;
}

export function bindKeyboard(onKey) {
  const handler = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key)) onKey(e.key);
    else if (e.key === 'Backspace') onKey('back');
    else if (e.key === 'Enter') onKey('ok');
    else if (/^[a-z]$/i.test(e.key)) onKey(`letter:${e.key.toLowerCase()}`);
    else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', handler);
  return () => document.removeEventListener('keydown', handler);
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function randomDigits(count) {
  return Array.from({ length: count }, () => String(Math.floor(Math.random() * 10)));
}
