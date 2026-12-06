// Text-to-speech using the device's built-in voices (works offline on iPad/iPhone/Android).
export const LANGS = {
  en: { tag: 'en-US', label: 'English', test: 'One, two, three' },
  de: { tag: 'de-DE', label: 'Deutsch', test: 'Eins, zwei, drei' },
  es: { tag: 'es-ES', label: 'Español', test: 'Uno, dos, tres' },
};

const synth = window.speechSynthesis;
let voices = [];

function refreshVoices() { voices = synth ? synth.getVoices() : []; }
if (synth) {
  refreshVoices();
  synth.addEventListener?.('voiceschanged', refreshVoices);
}

export const supported = !!synth;

export function voiceFor(lang) {
  const tag = LANGS[lang].tag.toLowerCase();
  const prefix = tag.slice(0, 2);
  const norm = (v) => v.lang.replace('_', '-').toLowerCase();
  const matches = voices.filter((v) => norm(v).startsWith(prefix));
  return (
    matches.find((v) => norm(v) === tag && v.localService && v.default) ||
    matches.find((v) => norm(v) === tag && v.localService) ||
    matches.find((v) => v.localService) ||
    matches[0] ||
    null
  );
}

export function hasVoice(lang) { return voices.length === 0 || !!voiceFor(lang); }

// Speak text; resolves when finished (or after a safety timeout, since some browsers skip `end`).
let everStarted = false;
let blockedReported = false;

export function speak(text, lang, { maxMs = 3000, interrupt = false } = {}) {
  return new Promise((resolve) => {
    if (!synth) return resolve();
    if (interrupt) synth.cancel();
    const u = new SpeechSynthesisUtterance(String(text));
    u.lang = LANGS[lang].tag;
    const v = voiceFor(lang);
    if (v) u.voice = v;
    u.rate = 1;
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    u.onstart = () => { everStarted = true; };
    u.onend = finish;
    u.onerror = finish;
    setTimeout(finish, maxMs);
    // Some browsers (e.g. Brave with strict shields) accept speech but never play it.
    setTimeout(() => {
      if (!everStarted && !blockedReported) {
        blockedReported = true;
        window.dispatchEvent(new Event('speech-blocked'));
      }
    }, 2000);
    synth.speak(u);
  });
}

// iOS only allows speech that starts inside a tap. Call this from the tap handler
// that starts a game so later, timer-driven speech is allowed too.
let audioCtx = null;

// Short soft tone, used as the "your turn" cue when no digit is spoken.
export function beep() {
  try {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  } catch { /* no audio available */ }
}

export function unlock() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC && !audioCtx) audioCtx = new AC();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* ignore */ }
  if (!synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  synth.speak(u);
}

export function stop() { if (synth) synth.cancel(); }
