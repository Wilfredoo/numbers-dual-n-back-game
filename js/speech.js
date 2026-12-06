// Text-to-speech using the device's built-in voices (works offline on iPad/iPhone/Android).
//
// If the device has a voice for the language, it reads the numeral ("7") itself.
// If not, we read the language's own number word with a related voice (`fallback`),
// which is understandable but only an approximation of the real pronunciation.
export const LANGS = {
  en: { tag: 'en-US', label: 'English' },
  de: { tag: 'de-DE', label: 'Deutsch' },
  es: { tag: 'es-ES', label: 'Español' },
  is: { tag: 'is-IS', label: 'Íslenska', fallback: ['nb-NO', 'da-DK', 'de-DE'],
    words: ['núll', 'einn', 'tveir', 'thrír', 'fjórir', 'fimm', 'sex', 'sjö', 'átta', 'níu'] },
  ru: { tag: 'ru-RU', label: 'Русский' },
  mn: { tag: 'mn-MN', label: 'Монгол', fallback: ['ru-RU'],
    words: ['тэг', 'нэг', 'хоёр', 'гурав', 'дөрөв', 'тав', 'зургаа', 'долоо', 'найм', 'ес'] },
  ar: { tag: 'ar-SA', label: 'العربية' },
  sw: { tag: 'sw-KE', label: 'Kiswahili', fallback: ['es-ES'],
    words: ['sifuri', 'moja', 'mbili', 'tatu', 'nne', 'tano', 'sita', 'saba', 'nane', 'tisa'] },
  zh: { tag: 'zh-CN', label: '中文' },
  ja: { tag: 'ja-JP', label: '日本語' },
  ko: { tag: 'ko-KR', label: '한국어' },
  qu: { tag: 'qu-PE', label: 'Runa Simi', fallback: ['es-ES'],
    words: ["ch'usaq", 'huk', 'iskay', 'kimsa', 'tawa', 'pichqa', 'suqta', 'qanchis', 'pusaq', 'isqun'] },
  ay: { tag: 'ay-BO', label: 'Aymar aru', fallback: ['es-ES'],
    words: ["ch'usa", 'maya', 'paya', 'kimsa', 'pusi', 'phisqa', 'suxta', 'paqallqu', 'kimsaqallqu', 'llatunka'] },
  kl: { tag: 'kl-GL', label: 'Kalaallisut', fallback: ['da-DK', 'es-ES'],
    words: ['nuulu', 'ataaseq', 'marluk', 'pingasut', 'sisamat', 'tallimat', 'arfinillit', 'arfineq-marluk', 'arfineq-pingasut', 'qulingiluat'] },
};

const synth = window.speechSynthesis;
let voices = [];

function refreshVoices() { voices = synth ? synth.getVoices() : []; }
if (synth) {
  refreshVoices();
  synth.addEventListener?.('voiceschanged', refreshVoices);
}

export const supported = !!synth;

const norm = (v) => v.lang.replace('_', '-').toLowerCase();

// Best voice for a BCP-47 tag like 'de-DE' (exact region first, then any region).
function voiceForTag(tag) {
  tag = tag.toLowerCase();
  const prefix = tag.split('-')[0];
  const matches = voices.filter((v) => norm(v).split('-')[0] === prefix);
  return (
    matches.find((v) => norm(v) === tag && v.localService && v.default) ||
    matches.find((v) => norm(v) === tag && v.localService) ||
    matches.find((v) => v.localService) ||
    matches[0] ||
    null
  );
}

// How a digit in `lang` will be spoken: { text, voice, tag, approx }.
function plan(text, lang) {
  const L = LANGS[lang] || LANGS.en;
  const native = voiceForTag(L.tag);
  if (native || !L.words) return { text, voice: native, tag: L.tag, approx: false };
  for (const fb of L.fallback || []) {
    const v = voiceForTag(fb);
    if (v) return { text: /^[0-9]$/.test(text) ? L.words[+text] : text, voice: v, tag: fb, approx: true };
  }
  return { text: /^[0-9]$/.test(text) ? L.words[+text] : text, voice: null, tag: L.tag, approx: true };
}

// 'loading' | 'native' | 'approx' (with the fallback voice's language) | 'none'
export function voiceStatus(lang) {
  if (!synth) return { kind: 'none' };
  if (voices.length === 0) return { kind: 'loading' };
  const p = plan('1', lang);
  if (!p.approx) return p.voice ? { kind: 'native' } : { kind: 'none' };
  return p.voice ? { kind: 'approx', via: p.tag } : { kind: 'none' };
}

// Speak text; resolves when finished (or after a safety timeout, since some browsers skip `end`).
let everStarted = false;
let blockedReported = false;

export function speak(text, lang, { maxMs = 3000, interrupt = false } = {}) {
  return new Promise((resolve) => {
    if (!synth) return resolve();
    if (interrupt) synth.cancel();
    const p = plan(String(text), lang);
    const u = new SpeechSynthesisUtterance(p.text);
    u.lang = p.tag;
    if (p.voice) u.voice = p.voice;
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
