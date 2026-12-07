"use client";

/** Tiny synthesized sound effects (Web Audio): no audio files to load. */

let ctx: AudioContext | null = null;
let muted = false;
const listeners = new Set<(m: boolean) => void>();

if (typeof window !== "undefined") muted = localStorage.getItem("hopple:muted") === "1";

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem("hopple:muted", m ? "1" : "0");
  listeners.forEach((f) => f(m));
}
export function onMuteChange(f: (m: boolean) => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}

function ac(): AudioContext | null {
  if (typeof window === "undefined" || muted) return null;
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Browsers only allow audio after a user gesture; call this from any click/keypress. */
export function unlockAudio() {
  ac();
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; at?: number; to?: number } = {}) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + (opts.at ?? 0);
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.2, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur: number, { gain = 0.25, at = 0, lowpass = 800 } = {}) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + at;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = lowpass;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t0);
}

export const sfx = {
  /** clock tick; `urgency` 0..1 raises the pitch */
  tick(urgency = 0) {
    tone(900 + urgency * 700, 0.035, { type: "square", gain: 0.05 + urgency * 0.05 });
  },
  /** bomb clock: a wooden tick/tock, sharper as `urgency` (0..1) rises */
  fuseTick(tock = false, urgency = 0) {
    const f = (tock ? 1250 : 1650) + urgency * 500;
    tone(f, 0.025, { type: "square", gain: 0.06 + urgency * 0.06 });
    noise(0.03, { gain: 0.12 + urgency * 0.1, lowpass: tock ? 2500 : 3500 });
  },
  /** a Hopple guess: higher and brighter the closer it is (`closeness` 0..1) */
  guess(closeness = 0) {
    const f = 240 + closeness * 720;
    tone(f, 0.1, { type: "triangle", gain: 0.16, to: f * 1.12 });
    if (closeness > 0.6) tone(f * 1.5, 0.12, { at: 0.08, type: "triangle", gain: 0.12 });
    if (closeness > 0.85) tone(f * 2, 0.16, { at: 0.17, type: "triangle", gain: 0.1 });
  },
  /** rising to the next prompt */
  ascend() {
    tone(180, 0.45, { to: 520, type: "sine", gain: 0.12 });
    tone(700, 0.12, { at: 0.3, to: 1100, gain: 0.05 });
  },
  /** sinking to the next prompt */
  descend() {
    tone(520, 0.45, { to: 180, type: "sine", gain: 0.12 });
    tone(780, 0.12, { at: 0.05, to: 1100, gain: 0.05 });
  },
  /** bird chirp for a correct answer, brighter for rarer finds */
  correct(rarity = 1) {
    const base = 1000 + rarity * 120;
    tone(base, 0.09, { to: base * 1.5, gain: 0.18 });
    tone(base * 1.25, 0.12, { at: 0.09, to: base * 1.9, gain: 0.18 });
    if (rarity >= 4) tone(base * 2, 0.16, { at: 0.2, to: base * 2.6, gain: 0.14, type: "triangle" });
  },
  wrong() {
    tone(150, 0.16, { type: "sawtooth", gain: 0.12, to: 110 });
  },
  used() {
    tone(420, 0.08, { type: "square", gain: 0.08 });
    tone(320, 0.1, { at: 0.08, type: "square", gain: 0.08 });
  },
  /** out of time on a dive prompt */
  timeUp() {
    tone(330, 0.14, { type: "triangle", gain: 0.18 });
    tone(220, 0.3, { at: 0.14, type: "triangle", gain: 0.18, to: 180 });
  },
  /** the worm escapes underground */
  burrow() {
    tone(520, 0.55, { to: 55, type: "triangle", gain: 0.25 });
    noise(0.35, { at: 0.35, gain: 0.35, lowpass: 400 });
  },
  eliminated() {
    tone(392, 0.18, { type: "triangle", gain: 0.2 });
    tone(330, 0.18, { at: 0.18, type: "triangle", gain: 0.2 });
    tone(262, 0.4, { at: 0.36, type: "triangle", gain: 0.2, to: 200 });
  },
  yourTurn() {
    tone(660, 0.1, { type: "triangle", gain: 0.2 });
    tone(990, 0.16, { at: 0.1, type: "triangle", gain: 0.2 });
  },
  bonus() {
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.12, { at: i * 0.07, type: "triangle", gain: 0.15 }));
  },
  win() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.2, { at: i * 0.13, type: "triangle", gain: 0.18 }));
  },
  pop() {
    tone(600, 0.07, { to: 900, gain: 0.12 });
  },
  reveal() {
    tone(440, 0.12, { type: "triangle", gain: 0.15 });
    tone(660, 0.18, { at: 0.12, type: "triangle", gain: 0.15 });
  },
};
