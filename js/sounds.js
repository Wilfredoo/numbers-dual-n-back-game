// Animal sounds for N-Back, synthesized on the device (no files, works offline).
// They're cartoon versions, not recordings: woof-woof, meow, and a whale call.
import { audio } from './speech.js';

export const ANIMALS = {
  dog: { emoji: '🐶', label: 'Dog', key: 'd' },
  cat: { emoji: '🐱', label: 'Cat', key: 'c' },
  whale: { emoji: '🐳', label: 'Whale', key: 'w' },
};

function env(ctx, node, t, attack, peak, hold, release) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  node.connect(g);
  return g;
}

function noise(ctx, seconds) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  return src;
}

function bark(ctx, out, t) {
  // A rough, falling "wuf": buzzy tone + a puff of noise, both through a low filter.
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(320, t);
  osc.frequency.exponentialRampToValueAtTime(140, t + 0.16);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1400, t);
  lp.frequency.exponentialRampToValueAtTime(500, t + 0.16);
  osc.connect(lp);
  env(ctx, lp, t, 0.012, 0.6, 0.04, 0.14).connect(out);
  const n = noise(ctx, 0.2);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 700;
  bp.Q.value = 1.2;
  n.connect(bp);
  env(ctx, bp, t, 0.005, 0.35, 0.02, 0.1).connect(out);
  osc.start(t); osc.stop(t + 0.25);
  n.start(t); n.stop(t + 0.2);
}

const SYNTH = {
  dog(ctx, out, t) {
    bark(ctx, out, t);
    bark(ctx, out, t + 0.28);
    return 0.55;
  },
  cat(ctx, out, t) {
    // "mee-ow": pitch rises then falls, and a moving vowel filter goes ee -> ow.
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.linearRampToValueAtTime(820, t + 0.22);
    osc.frequency.linearRampToValueAtTime(560, t + 0.62);
    const vib = ctx.createOscillator();
    const vibAmt = ctx.createGain();
    vib.frequency.value = 6;
    vibAmt.gain.value = 12;
    vib.connect(vibAmt).connect(osc.frequency);
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 4;
    f1.frequency.setValueAtTime(2200, t);
    f1.frequency.linearRampToValueAtTime(1500, t + 0.25);
    f1.frequency.linearRampToValueAtTime(800, t + 0.62);
    osc.connect(f1);
    env(ctx, f1, t, 0.06, 0.9, 0.36, 0.22).connect(out);
    osc.start(t); vib.start(t);
    osc.stop(t + 0.7); vib.stop(t + 0.7);
    return 0.7;
  },
  whale(ctx, out, t) {
    // A slow, low, gliding call with a wobble and an underwater-ish echo.
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, t);
    osc.frequency.exponentialRampToValueAtTime(430, t + 0.55);
    osc.frequency.exponentialRampToValueAtTime(210, t + 1.25);
    const over = ctx.createOscillator(); // a soft overtone gives it body
    over.type = 'triangle';
    over.frequency.setValueAtTime(340, t);
    over.frequency.exponentialRampToValueAtTime(860, t + 0.55);
    over.frequency.exponentialRampToValueAtTime(420, t + 1.25);
    const overGain = ctx.createGain();
    overGain.gain.value = 0.25;
    over.connect(overGain);
    const vib = ctx.createOscillator();
    const vibAmt = ctx.createGain();
    vib.frequency.value = 5;
    vibAmt.gain.value = 9;
    vib.connect(vibAmt);
    vibAmt.connect(osc.frequency);
    const mix = ctx.createGain();
    osc.connect(mix);
    overGain.connect(mix);
    const voice = env(ctx, mix, t, 0.2, 0.7, 0.75, 0.35);
    const echo = ctx.createDelay();
    echo.delayTime.value = 0.18;
    const fb = ctx.createGain();
    fb.gain.value = 0.35;
    voice.connect(out);
    voice.connect(echo);
    echo.connect(fb).connect(echo);
    echo.connect(out);
    for (const o of [osc, over, vib]) { o.start(t); o.stop(t + 1.4); }
    return 1.4;
  },
};

// Play an animal sound now. Returns its length in seconds (0 if audio isn't available).
export function playAnimal(name) {
  const ctx = audio();
  if (!ctx || !SYNTH[name]) return 0;
  try {
    if (ctx.state === 'suspended') ctx.resume();
    const out = ctx.createGain();
    out.gain.value = 0.8;
    out.connect(ctx.destination);
    return SYNTH[name](ctx, out, ctx.currentTime + 0.02);
  } catch { return 0; }
}
