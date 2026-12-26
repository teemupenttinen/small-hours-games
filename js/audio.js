// All sound is synthesised here. RECIPES build one-shots inside an OfflineAudioContext (several
// variations each), BEDS build seamless loops the same way, and Audio3 places them in the house.
import * as THREE from 'three';
import { roomAt, PROPS } from './layout.js';

const SR = 44100;
const db = v => Math.pow(10, v / 20);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function rngFrom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- noise and curves (plain arrays, shared)
let NOISE = null;
function noiseArrays() {
  if (NOISE) return NOISE;
  const n = SR * 5, f = 2048, rnd = rngFrom('noise');
  const raw = { white: new Float32Array(n + f), pink: new Float32Array(n + f), brown: new Float32Array(n + f) };
  let b0 = 0, b1 = 0, b2 = 0, br = 0;
  for (let i = 0; i < n + f; i++) {
    const w = rnd() * 2 - 1;
    raw.white[i] = w;
    b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
    raw.pink[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
    br = br * 0.997 + w * 0.06; raw.brown[i] = br * 1.1;
  }
  NOISE = {};
  for (const k in raw) {                       // fold the overrun back over the start so each loops without a seam
    const a = raw[k].slice(0, n);
    for (let i = 0; i < f; i++) a[i] = raw[k][i] * Math.sqrt(i / f) + raw[k][n + i] * Math.sqrt(1 - i / f);
    NOISE[k] = a;
  }
  return NOISE;
}
function shapeCurve(drive) {
  const c = new Float32Array(1025);
  for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * drive) / Math.tanh(drive);
  return c;
}

// ---------------------------------------------------------------- Kit: small vocabulary for the recipes
export class Kit {
  constructor(ctx, seed) {
    this.c = ctx;
    this.rnd = rngFrom(seed);
    this.out = this.hp(22, 0.6);               // removes DC and inaudible sub
    this.out.connect(ctx.destination);
    this.nb = {};
  }
  r(a, b) { return a + (b - a) * this.rnd(); }
  ri(a, b) { return Math.floor(this.r(a, b + 1)); }
  v(x, k = 0.08) { return x * this.r(1 - k, 1 + k); }
  chance(p) { return this.rnd() < p; }
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  gain(v = 1) { const g = this.c.createGain(); g.gain.value = v; return g; }
  filt(type, f, q = 0.7, g = 0) { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = Math.min(f, SR * 0.45); b.Q.value = q; b.gain.value = g; return b; }
  bp(f, q) { return this.filt('bandpass', f, q); }
  lp(f, q) { return this.filt('lowpass', f, q); }
  hp(f, q) { return this.filt('highpass', f, q); }
  drive(k) { const w = this.c.createWaveShaper(); w.curve = shapeCurve(k); w.oversample = '2x'; return w; }
  chain(...n) { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; }
  noise(t, dur, type = 'white') {
    if (!this.nb[type]) { const a = noiseArrays()[type], b = this.c.createBuffer(1, a.length, SR); b.copyToChannel(a, 0); this.nb[type] = b; }
    const s = this.c.createBufferSource(); s.buffer = this.nb[type]; s.loop = true;
    s.start(t, this.r(0, 4)); s.stop(t + dur); return s;
  }
  osc(t, dur, f, type = 'sine') { const o = this.c.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); o.stop(t + dur); return o; }
  // percussive envelope: linear attack, exponential decay reaching -60 dB after `d`
  perc(t, a, d, peak) {
    const g = this.gain(0), p = g.gain;
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + a); p.exponentialRampToValueAtTime(peak * 0.001, t + a + d); p.linearRampToValueAtTime(0, t + a + d + 0.004);
    return g;
  }
  // breakpoint envelope [[time, value], ...]
  pts(t, list) { const g = this.gain(0), p = g.gain; p.setValueAtTime(list[0][1], t); for (const [dt, v] of list) p.linearRampToValueAtTime(v, t + dt); return g; }
  // struck resonant body: modes = [freq, t60, amp]
  modal(t, modes, amp, dest = this.out, bend = 0) {
    for (const [f, d, a] of modes) {
      if (f > SR * 0.45) continue;
      const o = this.osc(t, d + 0.01, f), g = this.perc(t, 0.0006, d, a * amp);
      if (bend) { o.frequency.setValueAtTime(f * (1 + bend), t); o.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.06, d * 0.5)); }
      this.chain(o, g, dest);
    }
  }
  burst(t, a, d, amp, filters, type = 'white', dest = this.out) { return this.chain(this.noise(t, a + d + 0.01, type), ...filters, this.perc(t, a, d, amp), dest); }
  // low body impact with a falling pitch
  thump(t, f, d, amp, dest = this.out, drop = 0.9) {
    const o = this.osc(t, d + 0.02, f); o.frequency.setValueAtTime(f * (1 + drop), t); o.frequency.exponentialRampToValueAtTime(f, t + 0.035);
    this.chain(o, this.perc(t, 0.0025, d, amp), dest);
    // upper harmonics, so the weight still reads on speakers with no bass
    for (const [m, a, k] of [[2.04, 0.34, 0.6], [3.1, 0.2, 0.4], [4.9, 0.1, 0.28]]) this.chain(this.osc(t, d * k + 0.02, this.v(f * m, 0.04)), this.perc(t, 0.002, d * k, amp * a), dest);
  }
  // slow random control signal added to an AudioParam
  wander(param, t, dur, depth, step) {
    const o = this.c.createConstantSource(); o.offset.setValueAtTime(this.r(-depth, depth), t);
    for (let x = step; x < dur; x += step * this.r(0.6, 1.4)) o.offset.linearRampToValueAtTime(this.r(-depth, depth), t + x);
    o.connect(param); o.start(t); o.stop(t + dur);
  }
  // stick-slip friction (creaks, squeals): jittered pulse train ringing through wood or metal resonances
  friction(t, dur, f, res, amp, { jitter = 0.18, step = 0.05, q = 16, env = null } = {}, dest = this.out) {
    const o = this.osc(t, dur, f[0], 'sawtooth');
    f.forEach((x, i) => i && o.frequency.linearRampToValueAtTime(x, t + dur * i / (f.length - 1)));
    this.wander(o.frequency, t, dur, f[0] * jitter, step);
    const pre = this.gain(1), e = this.pts(t, env || [[0, 0], [dur * 0.18, 0.7], [dur * 0.45, 1], [dur * 0.75, 0.6], [dur, 0]]);
    const grain = this.gain(0.65); this.wander(grain.gain, t, dur, 0.35, step * 0.8);
    this.chain(o, this.hp(140), pre);
    for (const [rf, ra] of res) { const b = this.bp(this.v(rf, 0.06), q); this.wander(b.frequency, t, dur, rf * 0.03, 0.09); this.chain(pre, b, this.gain(ra), grain); }
    this.chain(grain, e, this.gain(amp), dest);
  }
  // a wooden board being struck; f0 is its lowest free-bar mode
  board(t, f0, amp, decay = 0.14, dest = this.out) {
    const k = [1, 2.76, 5.4, 8.9], a = [1, 0.62, 0.34, 0.16];
    this.modal(t, k.map((m, i) => [this.v(f0 * m, 0.05), this.v(decay / (1 + i * 0.45), 0.2), a[i] * this.r(0.7, 1.2)]), amp, dest, 0.03);
    this.burst(t, 0.0005, 0.018, amp * 0.8, [this.bp(this.v(1900, 0.2), 0.7)], 'white', dest);
  }
}

const WOOD_RES = [[205, 0.9], [390, 1], [680, 0.75], [1130, 0.4], [1950, 0.16]];      // wide old floor planks
const LOG_RES = [[120, 1], [215, 0.9], [370, 0.6], [690, 0.3], [1250, 0.12]];          // a wall of solid pine

// Finnish, slowly, by a man who does not seem to be asking anything. Steady formants per sound; · ends a syllable, and the first one carries the stress.
const PHONE = { i: [275, 2200, 2850], y: [290, 1850, 2250], u: [320, 680, 2300], e: [440, 1950, 2600], o: [490, 880, 2400], ä: [680, 1550, 2450], a: [650, 1080, 2500], l: [360, 1250, 2600, 0.6], m: [270, 1050, 2200, 0.42], n: [280, 1500, 2500, 0.42], j: [290, 2100, 2850, 0.65], v: [310, 950, 2250, 0.5], d: [300, 1700, 2600, 0.35] };
const COUNT = ['y90 k95 · s100 i120', 'k30 a95 k95 · s100 i120', 'k30 o100 l80 · m80 e125', 'n75 e105 l80 · j60 ä130', 'v65 i210 · s105 i110', 'k30 u215 · s105 i110', 's110 e80 i75 t70 · s85 e75 · m70 ä85 n95', 'k30 a90 h75 · d45 e75 k80 · s90 a85 n95', 'y90 h75 · d45 e75 k80 · s90 ä85 n95'];

// ---------------------------------------------------------------- one-shots
// d: seconds, n: variations, L: loudness (loudest 50 ms, dBFS RMS), wet: reverb send
export const RECIPES = {
  step_wood: { d: 0.6, n: 8, L: -29, f(k) {
    const w = k.r(0.75, 1);
    k.thump(0.004, k.v(74, 0.1), 0.13, 0.9 * w); k.modal(0.004, [[k.v(168), 0.12, 0.42], [k.v(255), 0.09, 0.3], [k.v(410), 0.06, 0.16]], w);
    k.burst(0.004, 0.001, 0.04, 1.3, [k.lp(k.v(950, 0.25))]);
    const t = k.r(0.07, 0.11);
    k.thump(t, k.v(96, 0.1), 0.09, 0.4); k.modal(t, [[k.v(215), 0.08, 0.2], [k.v(480), 0.05, 0.1]], 1); k.burst(t, 0.004, 0.06, 0.5, [k.bp(k.v(1500, 0.3), 0.6)]);
    if (k.chance(0.45)) k.friction(k.r(0.05, 0.12), k.r(0.2, 0.34), [k.r(45, 70), k.r(60, 110)], WOOD_RES, 0.16);
  } },
  step_tile: { d: 0.35, n: 6, L: -30, f(k) {
    for (const [t, a] of [[0.004, 1], [k.r(0.06, 0.09), 0.5]]) {
      k.thump(t, k.v(105), 0.06, 0.5 * a); k.burst(t, 0.0008, 0.022, 2.0 * a, [k.bp(k.v(1700, 0.2), 0.8)]);
      k.modal(t, [[k.v(690), 0.035, 0.2], [k.v(1320), 0.03, 0.15], [k.v(2650), 0.02, 0.08]], a); k.burst(t + 0.01, 0.01, 0.06, 0.1 * a, [k.hp(3200)]);
    }
  } },
  step_concrete: { d: 0.4, n: 6, L: -30, f(k) {
    for (const [t, a] of [[0.004, 1], [k.r(0.07, 0.1), 0.55]]) { k.thump(t, k.v(88), 0.07, 0.7 * a); k.burst(t, 0.001, 0.045, 1.7 * a, [k.lp(k.v(900, 0.2))]); }
    for (let i = 0; i < 14; i++) k.burst(k.r(0.01, 0.19), 0.0005, k.r(0.004, 0.014), k.r(0.2, 0.7), [k.bp(k.r(2200, 6000), 1.5)]);
  } },
  step_alien: { d: 0.6, n: 7, L: -22, wet: 1.3, f(k) {
    k.thump(0.004, k.v(56, 0.12), k.r(0.13, 0.2), 0.8); k.thump(0.004, k.v(128), 0.09, 0.4);
    k.burst(0.004, 0.002, 0.06, 1.8, [k.bp(k.v(430, 0.2), 0.8)]);                       // bare, damp sole
    k.burst(0.03, 0.012, 0.09, 0.7, [k.bp(k.v(1250, 0.2), 1.4)], 'pink');
    let t = k.r(0.018, 0.035); const n = k.ri(3, 4);                                    // toes, one after another
    for (let i = 0; i < n; i++) { k.modal(t, [[k.v(1850, 0.15), 0.025, 0.3], [k.v(3300, 0.15), 0.018, 0.22], [k.v(5200, 0.15), 0.012, 0.12]], k.r(0.6, 1)); t += k.r(0.012, 0.034); }
    if (k.chance(0.5)) k.friction(0.08, 0.35, [k.r(34, 50), k.r(48, 80)], WOOD_RES, 0.13);
  } },
  crawl: { d: 0.9, n: 6, L: -33, f(k) {
    const d = k.r(0.4, 0.6), e = k.pts(0.01, [[0, 0], [0.08, 0.5], [d * 0.45, 1], [d * 0.7, 0.4], [d, 0]]);
    const g = k.gain(0.6); k.wander(g.gain, 0.01, d, 0.4, 0.025);
    k.chain(k.noise(0.01, d + 0.02, 'pink'), k.bp(k.v(900, 0.25), 0.7), g, e, k.gain(1.1), k.out);
    k.chain(k.noise(0.01, d + 0.02), k.bp(k.v(3400, 0.2), 0.8), k.gain(0.3), g);
    k.thump(d * k.r(0.75, 0.95), k.v(82), 0.09, 0.35); k.burst(d * 0.85, 0.002, 0.04, 0.12, [k.lp(600)]);
  } },
  // a jacket dragging over the microphone: dull, uneven, no edge to it
  rustle: { d: 0.7, n: 6, L: -43, wet: 0, f(k) {
    const d = k.r(0.32, 0.6), e = k.pts(0.01, [[0, 0], [d * 0.22, 1], [d * 0.5, k.r(0.35, 0.7)], [d * 0.7, k.r(0.5, 0.9)], [d, 0]]), g = k.gain(0.55); k.wander(g.gain, 0.01, d, 0.45, 0.018);
    k.chain(k.noise(0.01, d + 0.02, 'pink'), k.bp(k.v(420, 0.25), 0.6), g, e, k.out); k.chain(k.noise(0.01, d + 0.02), k.bp(k.v(1500, 0.25), 0.7), k.gain(0.28), g);
  } },
  creak: { d: 2.0, n: 6, L: -29, f(k) {
    const d = k.r(0.9, 1.7), a = k.r(28, 55), up = k.chance(0.5);
    k.friction(0.02, d, up ? [a, a * 1.9, a * 1.5, a * 2.6] : [a * 2.3, a * 1.6, a * 1.9, a], WOOD_RES, 1, { jitter: 0.3, step: 0.06 });
    if (k.chance(0.7)) { const t = 0.02 + d * k.r(0.2, 0.8); k.thump(t, k.v(68), 0.1, 0.25); k.board(t, k.v(122), 0.24, 0.09); }
  } },
  door_open: { d: 1.7, n: 4, L: -25, f(k) {
    k.modal(0.004, [[k.v(1450), 0.04, 0.4], [k.v(2700), 0.05, 0.32], [k.v(4300), 0.035, 0.18]], 0.8); k.burst(0.004, 0.0005, 0.012, 0.6, [k.bp(2600, 0.8)]);
    k.modal(0.06, [[k.v(310), 0.07, 0.4], [k.v(1900), 0.03, 0.2]], 0.8);
    const a = k.r(60, 95); k.friction(0.14, k.r(1.0, 1.4), [a, a * 1.5, a * 1.25, a * 2.1], [[420, 0.7], [760, 1], [1180, 0.8], [1900, 0.5], [3100, 0.22]], 0.75, { jitter: 0.16, q: 22 });
  } },
  door_close: { d: 1.1, n: 4, L: -21, f(k) {
    const a = k.r(80, 120); k.friction(0.01, 0.24, [a * 1.6, a], [[420, 0.7], [760, 1], [1180, 0.8], [1900, 0.4]], 0.25);
    const t = 0.25; k.thump(t, k.v(66), 0.2, 1); k.modal(t, [[k.v(118), 0.2, 0.6], [k.v(205), 0.14, 0.4], [k.v(360), 0.09, 0.22]], 1); k.burst(t, 0.001, 0.06, 1.7, [k.lp(1300)]);
    const c = t + k.r(0.02, 0.035); k.modal(c, [[k.v(1500), 0.04, 0.3], [k.v(2850), 0.045, 0.24], [k.v(4500), 0.03, 0.12]], 1.3); k.burst(c, 0.0005, 0.01, 0.4, [k.bp(2800, 0.8)]);
  } },
  door_locked: { d: 0.9, n: 4, L: -23, f(k) {
    let t = 0.005; for (let i = 0, n = k.ri(3, 5); i < n; i++) {
      const a = k.r(0.55, 1); k.modal(t, [[k.v(690), 0.05, 0.35], [k.v(1650), 0.05, 0.4], [k.v(2900), 0.04, 0.26], [k.v(4700), 0.03, 0.12]], a); k.burst(t, 0.0005, 0.014, 0.5 * a, [k.bp(2300, 0.7)]);
      k.modal(t + 0.004, [[k.v(135), 0.11, 0.5], [k.v(240), 0.08, 0.3]], a); t += k.r(0.085, 0.17);
    }
  } },
  key: { d: 0.9, n: 3, L: -27, f(k) {
    for (let i = 0; i < 15; i++) { const t = 0.004 + Math.pow(k.rnd(), 1.7) * 0.5, f = k.r(2700, 5200); k.modal(t, [[f, k.r(0.08, 0.2), 0.4], [f * k.r(1.45, 1.6), 0.1, 0.3], [f * k.r(2.1, 2.4), 0.06, 0.2]], k.r(0.25, 1)); k.burst(t, 0.0004, 0.005, 0.2, [k.hp(4000)]); }
  } },
  pickup: { d: 0.5, n: 4, L: -28, f(k) {
    k.board(0.05, k.v(330), 0.4, 0.06); k.modal(0.09, [[k.v(1750), 0.05, 0.2], [k.v(3100), 0.04, 0.14]], 0.7);
    const g = k.gain(0.6); k.wander(g.gain, 0.003, 0.35, 0.4, 0.02); k.chain(k.noise(0.003, 0.35, 'pink'), k.bp(1900, 0.6), g, k.pts(0.003, [[0, 0], [0.06, 0.6], [0.16, 0.25], [0.34, 0]]), k.out);
  } },
  plank_place: { d: 0.8, n: 5, L: -22, f(k) {
    const f = k.v(185, 0.1); k.board(0.004, f, 1, 0.17); k.thump(0.004, 82, 0.12, 0.6); k.board(k.r(0.07, 0.12), f * 1.08, 0.55, 0.13);
    k.burst(0.12, 0.05, 0.25, 0.09, [k.bp(1100, 0.8)], 'pink'); k.board(k.r(0.28, 0.36), f * 1.03, 0.22, 0.1);
  } },
  hammer: { d: 0.7, n: 8, L: -14, wet: 1.2, f(k) {
    const p = k.r(0.94, 1.07), t = 0.003;
    k.burst(t, 0.0003, 0.012, 3.4, [k.hp(1200)]);                                                   // steel contact
    k.modal(t, [[2650 * p, k.v(0.13, 0.2), 0.42], [4120 * p, k.v(0.1, 0.2), 0.36], [6480 * p, 0.08, 0.26], [9300 * p, 0.05, 0.14]], 2.3); // nail and head
    k.modal(t + 0.0008, [[k.v(142), 0.19, 0.95], [k.v(236), 0.15, 0.7], [k.v(395), 0.11, 0.5], [k.v(720), 0.075, 0.32], [k.v(1180), 0.05, 0.2]], 1, k.out, 0.05); // plank on frame
    k.thump(t, k.v(78), 0.13, 0.4); k.burst(t, 0.001, 0.045, 1.6, [k.bp(1100, 0.6)]);
    if (k.chance(0.7)) for (let i = 0; i < 3; i++) k.modal(t + k.r(0.03, 0.12), [[k.v(1500, 0.3), 0.02, 0.08], [k.v(3200, 0.3), 0.015, 0.05]], 1);  // glass and frame chatter
  } },
  nail_done: { d: 0.7, n: 5, L: -13, wet: 1.2, f(k) {
    const t = 0.003; k.burst(t, 0.0004, 0.014, 3.6, [k.bp(2300, 0.6)]); k.thump(t, k.v(68), 0.18, 0.7);
    k.modal(t, [[k.v(128), 0.22, 1], [k.v(214), 0.17, 0.75], [k.v(352), 0.12, 0.45], [k.v(640), 0.07, 0.25], [k.v(2350), 0.04, 0.16]], 1, k.out, 0.05); k.burst(t, 0.001, 0.06, 1.8, [k.bp(800, 0.6)]);
  } },
  wood_crack: { d: 1.2, n: 6, L: -16, wet: 1.2, f(k) {
    const crack = (t, a) => { k.burst(t, 0.0003, k.r(0.006, 0.022), 4.2 * a, [k.bp(k.r(1100, 4200), 0.7)]); k.board(t, k.r(170, 420), 0.6 * a, k.r(0.06, 0.13)); };
    crack(0.004, 1); let t = 0.004; const n = k.ri(8, 15);
    for (let i = 0; i < n; i++) { t += k.r(0.004, 0.022) * (1 + i * 0.35); crack(t, k.r(0.25, 0.8) * Math.pow(0.9, i)); }
    k.thump(0.004, 82, 0.14, 0.4); k.friction(0.02, 0.35, [140, 90, 210], WOOD_RES, 0.25);
  } },
  plank_tear: { d: 2.2, n: 4, L: -15, wet: 1.1, f(k) {
    const a = k.r(260, 360); k.friction(0.01, 0.42, [a, a * 1.35, a * 1.9], [[1150, 0.9], [1900, 1], [2800, 0.7], [4100, 0.4], [620, 0.5]], 0.6, { jitter: 0.12, q: 20, env: [[0, 0], [0.05, 0.5], [0.36, 1], [0.42, 0]] });
    const t = 0.4; k.thump(t, 72, 0.2, 0.9); for (let i = 0; i < 6; i++) { const x = t + i * k.r(0.006, 0.02); k.burst(x, 0.0003, 0.016, k.r(1.2, 3.4), [k.bp(k.r(1200, 4000), 0.7)]); k.board(x, k.r(190, 380), k.r(0.25, 0.7), 0.1); }
    let x = t + k.r(0.36, 0.46), g = 0.75; const f = k.v(150, 0.12);                      // plank clatters to a rest
    for (let i = 0; i < 6; i++) { k.board(x, f * k.r(0.95, 1.12), g, 0.15); k.thump(x, 88, 0.1, g * 0.6); x += 0.2 * Math.pow(0.68, i) * k.r(0.9, 1.15); g *= 0.62; }
  } },
  glass_break: { d: 2.4, n: 4, L: -13, wet: 1.2, f(k) {
    k.thump(0.004, 92, 0.12, 0.7); k.burst(0.004, 0.0005, 0.07, 1.3, [k.hp(2300)]); k.burst(0.004, 0.001, 0.3, 0.35, [k.hp(4600)]);
    k.modal(0.004, [[k.v(840), 0.07, 0.4], [k.v(1630), 0.08, 0.36], [k.v(2790), 0.1, 0.32]], 1);
    const shard = (t, a, lo, hi) => { const f = k.r(lo, hi), d = k.r(0.03, 0.2) * (4500 / (f + 1500)); k.modal(t, [[f, d, 0.5], [f * k.r(1.5, 1.75), d * 0.7, 0.32], [f * k.r(2.3, 2.7), d * 0.5, 0.16]], a); };
    for (let i = 0; i < 46; i++) shard(0.006 + Math.pow(k.rnd(), 2.2) * 0.35, k.r(0.12, 0.5), 2100, 7600);
    for (let i = 0; i < 46; i++) { const t = 0.32 + Math.pow(k.rnd(), 1.5) * 1.5; shard(t, k.r(0.08, 0.42) * (1.95 - t), 2600, 8500); if (i % 4 === 0) k.burst(t, 0.0004, 0.01, 0.12, [k.hp(3500)]); }
  } },
  pound: { d: 1.2, n: 6, L: -13, wet: 1.1, f(k) {
    const t = 0.004; k.thump(t, k.v(47, 0.1), 0.24, 1); k.modal(t, [[k.v(71), 0.2, 0.9], [k.v(118), 0.15, 0.75], [k.v(196), 0.1, 0.5], [k.v(330), 0.06, 0.24], [k.v(560), 0.035, 0.1]], 1, k.out, 0.1);
    k.burst(t, 0.002, 0.07, 2.4, [k.lp(420)]); k.burst(t, 0.001, 0.02, 0.7, [k.bp(1100, 0.7)]);
    for (let i = 0; i < 6; i++) k.burst(t + 0.02 + Math.pow(k.rnd(), 1.6) * 0.3, 0.0004, k.r(0.004, 0.014), k.r(0.12, 0.6), [k.bp(k.r(1300, 3600), 1.2)]);                    // splinters
    for (let i = 0; i < 4; i++) k.modal(t + 0.04 + k.rnd() * 0.3, [[k.v(1250, 0.25), 0.025, 0.05], [k.v(2500, 0.25), 0.02, 0.03]], k.r(0.3, 1));                               // latch
  } },
  scratch: { d: 2.1, n: 5, L: -26, f(k) {
    let t = 0.02; for (let i = 0, n = k.ri(2, 4); i < n && t < 1.5; i++) {
      const d = k.r(0.3, 0.55), e = k.pts(t, [[0, 0], [d * 0.12, 0.7], [d * 0.6, 1], [d, 0]]), g = k.gain(0.5); k.wander(g.gain, t, d, 0.5, 0.014);
      for (const [f, a] of [[640, 1], [1150, 0.8], [2100, 0.4]]) { const b = k.bp(k.v(f, 0.12), 5), f0 = b.frequency.value; b.frequency.setValueAtTime(f0, t); b.frequency.linearRampToValueAtTime(f0 * k.r(0.7, 0.88), t + d); k.chain(k.noise(t, d + 0.01), b, k.gain(a), g); }
      k.chain(g, e, k.gain(1.6), k.out); k.friction(t, d, [k.r(90, 130), k.r(60, 90)], LOG_RES, 0.5, { jitter: 0.3, step: 0.03, q: 9 });
      for (let j = 0; j < 5; j++) k.burst(t + d * k.rnd(), 0.0004, k.r(0.004, 0.012), k.r(0.2, 0.8), [k.bp(k.r(1400, 3800), 1.3)]); t += d + k.r(0.05, 0.25);                 // fibres lifting and tearing
    }
  } },
  tap: { d: 1.2, n: 6, L: -30, f(k) {
    let t = 0.004; const n = k.ri(3, 4), gap = k.r(0.12, 0.19);                           // long nails drummed on a pane
    for (let i = 0; i < n; i++) { const a = k.r(0.6, 1); k.burst(t, 0.0004, 0.005, 0.7 * a, [k.bp(3800, 0.8)]); k.modal(t, [[k.v(870, 0.03), 0.09, 0.4], [k.v(1640, 0.03), 0.08, 0.42], [k.v(2830, 0.03), 0.055, 0.3], [k.v(4600, 0.04), 0.03, 0.16]], a); t += gap * k.r(0.85, 1.2); }
  } },
  alien_click: { d: 1.7, n: 7, L: -23, wet: 1.4, f(k) {
    const n = k.ri(9, 24), fast = k.r(0.018, 0.032), slow = k.r(0.09, 0.16), dir = k.chance(0.6), f = k.r(0.88, 1.15); let t = 0.005;
    for (let i = 0; i < n && t < 1.45; i++) {
      const u = i / (n - 1), a = (0.45 + 0.55 * Math.sin(Math.PI * (0.15 + u * 0.8))) * k.r(0.7, 1), m = f * (1 + 0.18 * Math.sin(u * 3));
      k.burst(t, 0.0004, 0.006, 0.9 * a, [k.bp(1900 * m, 0.9)]); k.modal(t, [[610 * m, 0.035, 0.5], [1720 * m, 0.024, 0.55], [2980 * m, 0.016, 0.34], [185 * m, 0.045, 0.35]], a, k.out, 0.25);
      t += (dir ? slow + (fast - slow) * Math.sqrt(u) : fast + (slow - fast) * u * u) * k.r(0.82, 1.2);
    }
  } },
  alien_croak: { d: 2.3, n: 5, L: -20, wet: 1.4, f(k) {
    const d = k.r(1.2, 1.9), a = k.r(24, 36), o = k.osc(0.01, d, a, 'sawtooth'), o2 = k.osc(0.01, d, a * 2.02, 'square'), up = k.r(1.4, 1.9);
    for (const [x, m] of [[o, 1], [o2, 2.02]]) { x.frequency.setValueAtTime(a * m, 0.01); x.frequency.linearRampToValueAtTime(a * m * up, d * 0.4); x.frequency.linearRampToValueAtTime(a * m * 0.75, d); k.wander(x.frequency, 0.01, d, a * m * 0.22, 0.035); }
    const mix = k.gain(1), e = k.pts(0.01, [[0, 0], [0.09, 0.8], [d * 0.4, 1], [d * 0.75, 0.55], [d, 0]]);
    o.connect(mix); k.chain(o2, k.gain(0.3), mix); k.chain(k.noise(0.01, d, 'pink'), k.gain(0.5), mix);
    for (const [f, to, q, g] of [[310, 420, 7, 1], [860, 640, 8, 0.8], [1900, 2300, 9, 0.45], [3300, 2900, 8, 0.22]]) { const b = k.bp(k.v(f), q); b.frequency.setValueAtTime(b.frequency.value, 0.01); b.frequency.linearRampToValueAtTime(to, d); k.chain(mix, b, k.gain(g), e); }
    k.chain(e, k.gain(2.2), k.drive(1.8), k.out);
    for (let t = 0.05; t < d; t += 1 / k.r(11, 26)) k.modal(t, [[k.v(118), 0.06, 0.5], [k.v(236), 0.04, 0.3]], 0.5 * Math.sin(Math.PI * t / d));        // the chest under the throat
    for (let i = 0; i < 12; i++) k.burst(k.r(0.05, d), 0.0005, k.r(0.004, 0.011), k.r(0.15, 0.5), [k.bp(k.r(1300, 3600), 4)]);                              // spit
  } },
  alien_screech: { d: 2.0, n: 4, L: -12, wet: 1.5, f(k) {
    const d = k.r(1.1, 1.5), f = k.r(620, 820), mix = k.gain(1), e = k.pts(0.004, [[0, 0], [0.03, 0.9], [d * 0.3, 1], [d * 0.7, 0.7], [d, 0]]);
    for (const [r, g] of [[1, 0.55], [1.483, 0.4], [2.17, 0.24]]) {                          // several voices tearing against each other
      const c = k.osc(0.004, d, f * r, 'sawtooth'), p = c.frequency; p.setValueAtTime(f * r * 0.6, 0.004); p.exponentialRampToValueAtTime(f * r * k.r(1.9, 2.3), d * 0.22); p.linearRampToValueAtTime(f * r * 1.6, d * 0.6); p.exponentialRampToValueAtTime(f * r * 0.7, d);
      const m = k.osc(0.004, d, k.r(70, 150)); k.chain(m, k.gain(f * r * k.r(0.35, 0.6)), p); k.wander(p, 0.004, d, f * r * 0.1, 0.03); k.chain(c, k.gain(g), mix);
    }
    k.chain(k.noise(0.004, d), k.bp(3600, 0.9), k.gain(0.7), mix); k.chain(k.osc(0.004, d, k.r(58, 74), 'sawtooth'), k.lp(400), k.gain(0.5), mix);
    const fry = k.gain(0); for (let t = 0.01; t < d; t += 1 / k.r(24, 46)) { fry.gain.setValueAtTime(k.r(0.5, 1), t); fry.gain.linearRampToValueAtTime(0, t + 0.018); } k.chain(k.noise(0.004, d), k.bp(980, 1.6), fry, k.gain(1.1), mix);   // it tears as it comes
    k.chain(mix, k.filt('peaking', 1500, 1.4, 7), k.filt('peaking', 3200, 1.8, 6), k.drive(2.6), k.lp(8200), e, k.out);
  } },
  alien_breath: { d: 2.9, n: 4, L: -26, wet: 0.9, f(k) {
    const part = (t, d, f, amp) => {
      const g = k.gain(0.75), e = k.pts(t, [[0, 0], [d * 0.35, 0.8], [d * 0.6, 1], [d, 0]]); k.wander(g.gain, t, d, 0.25, 0.028);
      for (const [m, q, a] of [[1, 5, 1], [2.45, 7, 0.75], [4.3, 8, 0.4]]) { const b = k.bp(f * m, q); b.frequency.setValueAtTime(f * m, t); b.frequency.linearRampToValueAtTime(f * m * k.r(0.82, 1.2), t + d); k.chain(k.noise(t, d + 0.01, 'pink'), b, k.gain(a), g); }
      k.chain(g, e, k.gain(amp), k.out);
      const o = k.osc(t, d, k.r(26, 34), 'sawtooth'); k.wander(o.frequency, t, d, 8, 0.05); k.chain(o, k.bp(f, 4), k.gain(0.32 * amp), e);   // wet rattle under it
    };
    const a = k.r(0.9, 1.15); part(0.01, a, k.r(520, 640), 1.3); part(a + k.r(0.12, 0.25), k.r(1.1, 1.4), k.r(360, 450), 1.6);
    for (let i = 0; i < 14; i++) k.burst(k.r(0.2, a + 1.2), 0.0005, k.r(0.004, 0.012), k.r(0.1, 0.4), [k.bp(k.r(700, 2600), 5)]);
  } },
  stinger_small: { d: 3.6, n: 3, L: -19, wet: 0.5, f(k) {
    const b = k.pick([55, 58.27, 51.91]), lp = k.lp(300, 1.2), e = k.pts(0.004, [[0, 0], [0.05, 0.9], [0.9, 0.7], [2.2, 0.25], [3.5, 0]]); lp.frequency.setValueAtTime(300, 0); lp.frequency.linearRampToValueAtTime(1700, 0.35); lp.frequency.exponentialRampToValueAtTime(200, 3.4);
    for (const m of [1, 1.0045, 1.059, 2.003, 2.12, 2.997]) { const o = k.osc(0.004, 3.55, b * m, 'sawtooth'); k.wander(o.frequency, 0.004, 3.5, b * m * 0.006, 0.12); k.chain(o, k.gain(0.2), lp); }
    k.chain(lp, e, k.out); k.thump(0.004, 41, 0.9, 0.7);
    for (const m of [12.02, 12.71, 17.9]) { const o = k.osc(0.05, 3, b * m), g = k.pts(0.05, [[0, 0], [0.5, 0.055], [1.6, 0.03], [2.95, 0]]); k.wander(o.frequency, 0.05, 2.9, b * m * 0.008, 0.07); k.chain(o, g, k.out); }
    k.modal(0.004, [[b * 5.1, 1.4, 0.14], [b * 7.43, 1.1, 0.1], [b * 11.2, 0.7, 0.07]], 1);
  } },
  stinger_big: { d: 4.6, n: 3, L: -9, wet: 0.5, f(k) {
    const mix = k.gain(1), e = k.pts(0.004, [[0, 0], [0.012, 1], [0.5, 0.85], [1.6, 0.5], [3.2, 0.14], [4.5, 0]]), base = k.r(400, 460);
    for (let i = 0; i < 10; i++) { const f = base * Math.pow(2, i * 0.0833 * 1.35) * k.r(0.99, 1.01), o = k.osc(0.004, 4.55, f, 'sawtooth'), v = k.osc(0.004, 4.55, k.r(5.5, 8)); o.frequency.setValueAtTime(f * 0.94, 0.004); o.frequency.linearRampToValueAtTime(f * k.r(1.0, 1.05), 0.3); o.frequency.linearRampToValueAtTime(f * k.r(0.85, 1.18), 4.5); k.chain(v, k.gain(f * 0.012), o.frequency); k.chain(o, k.gain(0.13), mix); }
    k.chain(mix, k.hp(300), k.filt('peaking', 2700, 1.1, 5), k.lp(7200), e, k.gain(0.75), k.drive(1.5), k.out);
    k.burst(0.004, 0.001, 0.5, 0.6, [k.hp(1500)]); const s = k.osc(0.004, 2.6, 80); s.frequency.setValueAtTime(110, 0.004); s.frequency.exponentialRampToValueAtTime(30, 1.1); k.chain(s, k.perc(0.004, 0.006, 2.4, 1.2), k.drive(1.6), k.gain(0.8), k.out);
    k.modal(0.004, [[73.4, 1.6, 0.4], [77.8, 1.6, 0.4], [146, 1, 0.24], [221, 0.8, 0.2]], 1);
  } },
  torch_click: { d: 0.16, n: 3, L: -33, wet: 0.4, f(k) { for (const [t, a] of [[0.003, 0.6], [k.r(0.028, 0.045), 1]]) { k.burst(t, 0.0003, 0.004, a, [k.bp(3300, 0.8)]); k.modal(t, [[k.v(1250), 0.014, 0.35], [k.v(2900), 0.012, 0.35], [k.v(5400), 0.008, 0.18]], a); } } },
  gasp: { d: 1.0, n: 3, L: -21, f(k) {
    const d = k.r(0.42, 0.55), e = k.pts(0.005, [[0, 0], [0.05, 0.6], [d * 0.7, 1], [d, 0]]);
    for (const [f, q, g] of [[720, 5, 0.8], [1350, 6, 1], [2700, 5, 0.75], [4300, 3, 0.4]]) { const b = k.bp(f, q); b.frequency.setValueAtTime(f * 0.85, 0.005); b.frequency.linearRampToValueAtTime(f * 1.15, d); k.chain(k.noise(0.005, d + 0.01), b, k.gain(g), e); }
    const o = k.osc(0.005, d, 210, 'sawtooth'); o.frequency.linearRampToValueAtTime(330, d); k.wander(o.frequency, 0.005, d, 25, 0.03); k.chain(o, k.bp(1200, 2), k.gain(0.1), e); e.connect(k.out);
    k.burst(d + 0.1, 0.05, 0.3, 0.3, [k.bp(900, 1)], 'pink');
  } },
  static: { d: 0.9, n: 4, L: -24, wet: 0, f(k) {
    const g = k.gain(0), p = g.gain, d = k.r(0.35, 0.75); let t = 0.003, on = true; p.setValueAtTime(0, 0); p.setValueAtTime(0, t);
    while (t < d) { const v = on ? k.r(0.5, 1) : k.r(0, 0.12); p.linearRampToValueAtTime(v, t + 0.001); t += k.r(0.012, 0.09); p.setValueAtTime(v, t); on = !on; }
    p.linearRampToValueAtTime(0, t + 0.004);
    k.chain(k.noise(0.003, 0.88), k.hp(900), k.filt('peaking', 3400, 0.8, 6), g, k.out); const o = k.osc(0.003, 0.88, k.r(900, 1500), 'square'); k.wander(o.frequency, 0.003, 0.85, 700, 0.02); k.chain(o, k.bp(2200, 1), k.gain(0.18), g);
  } },
  thud: { d: 0.9, n: 4, L: -16, f(k) { k.thump(0.004, k.v(58, 0.14), k.r(0.2, 0.3), 1); k.modal(0.004, [[k.v(110, 0.12), 0.2, 0.5], [k.v(192, 0.12), 0.16, 0.45], [k.v(330, 0.12), 0.1, 0.25]], 1); k.burst(0.004, 0.002, 0.1, 2.2, [k.lp(620)]); if (k.chance(0.6)) k.thump(k.r(0.09, 0.17), k.v(74), 0.14, 0.45); k.friction(0.12, 0.4, [40, 62], WOOD_RES, 0.12); for (let i = 0; i < 4; i++) k.modal(k.r(0.05, 0.35), [[k.r(1100, 2600), 0.03, 0.06]], 1); } },
  land: { d: 4.8, n: 2, L: -10, wet: 0.7, f(k) {
    const s = k.osc(0.004, 3.6, 60); s.frequency.setValueAtTime(74, 0.004); s.frequency.exponentialRampToValueAtTime(27, 0.8); k.chain(s, k.perc(0.004, 0.02, 3.4, 1.4), k.drive(1.8), k.out);
    k.chain(k.noise(0.004, 3.2, 'brown'), k.lp(170), k.pts(0.004, [[0, 0], [0.03, 1.6], [0.5, 1], [3, 0]]), k.out); k.burst(0.004, 0.004, 0.25, 0.4, [k.lp(900)]);
    for (let i = 0; i < 40; i++) k.modal(0.06 + Math.pow(k.rnd(), 1.6) * 1.7, [[k.r(900, 3800), k.r(0.02, 0.08), 0.32]], k.r(0.2, 0.8));                         // crockery and panes answering
    for (const f of [87, 131.7, 208]) { const o = k.osc(0.5, 4, f, 'sawtooth'); o.frequency.setValueAtTime(f * 1.12, 0.5); o.frequency.linearRampToValueAtTime(f * 0.86, 4.2); k.wander(o.frequency, 0.5, 3.8, f * 0.02, 0.15); k.chain(o, k.bp(f * 3, 5), k.pts(0.5, [[0, 0], [1, 0.3], [2.4, 0.2], [3.9, 0]]), k.out); }   // hull settling
  } },
  rumble_hit: { d: 3.0, n: 3, L: -13, wet: 0.6, f(k) { k.thump(0.004, 34, 1.4, 1.2); const g = k.gain(0.7); k.wander(g.gain, 0, 2.7, 0.3, 0.05); k.chain(k.noise(0.004, 2.8, 'brown'), k.lp(130), g, k.pts(0.004, [[0, 0], [0.1, 1.8], [1, 0.9], [2.7, 0]]), k.out); for (let i = 0; i < 22; i++) k.modal(0.03 + k.rnd() * 1.5, [[k.r(800, 3400), k.r(0.02, 0.07), 0.3]], k.r(0.2, 0.9)); k.friction(0.1, 1.4, [38, 70, 44], WOOD_RES, 0.3); } },
  clock_chime: { d: 5.5, n: 2, L: -20, wet: 1.2, f(k) { const f = k.v(233, 0.004); k.modal(0.004, [[f, 5, 0.5], [f * 1.004, 4.6, 0.3], [f * 2.76, 2.8, 0.42], [f * 5.4, 1.5, 0.26], [f * 8.93, 0.8, 0.15], [f * 13.3, 0.4, 0.08]], 1); k.burst(0.004, 0.001, 0.025, 0.2, [k.bp(1600, 0.8)]); k.modal(0.004, [[118, 0.16, 0.25]], 1); } },
  win_birds: { d: 9, n: 1, L: -29, wet: 0.2, f(k) {
    const note = (t, d, a, b, amp) => { const o = k.osc(t, d + 0.01, a); o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + d); k.chain(o, k.pts(t, [[0, 0], [d * 0.25, amp], [d * 0.7, amp * 0.8], [d, 0]]), k.out); };
    for (let b = 0; b < 6; b++) {
      const f = k.r(2300, 5200), amp = k.r(0.12, 0.5), kind = b % 3; let t = k.r(0.05, 1.4);
      while (t < 8.2) {
        const n = k.ri(3, 7);
        for (let i = 0; i < n && t < 8.6; i++) {
          if (kind === 0) note(t, 0.07, f * 1.25, f * 0.9, amp);
          else if (kind === 1) note(t, 0.13, f * (i % 2 ? 1 : 1.19), f * (i % 2 ? 1.03 : 1.12), amp);
          else for (let j = 0; j < 3; j++) note(t + j * 0.028, 0.022, f * 1.1, f * 1.35, amp * 0.8);
          t += k.r(0.1, 0.2);
        }
        t += k.r(0.5, 1.9);
      }
    }
  } },
  // ---- the house going wrong
  palm_glass: { d: 2.6, n: 4, L: -28, wet: 1.1, f(k) {
    k.thump(0.004, k.v(118), 0.09, 0.5); k.burst(0.004, 0.003, 0.06, 1.3, [k.lp(k.v(900, 0.2))]); k.burst(0.012, 0.008, 0.08, 0.5, [k.bp(1500, 1.2)], 'pink'); k.modal(0.004, [[k.v(196), 0.16, 0.35], [k.v(342), 0.12, 0.25], [k.v(870), 0.06, 0.12]], 0.8);
    const t = k.r(0.5, 0.8), d = k.r(1.1, 1.6), a = k.r(170, 230);                         // then it slides down, sticking and slipping
    k.friction(t, d, [a, a * 1.5, a * 1.2, a * 1.9, a * 1.4], [[790, 0.6], [1240, 1], [1930, 0.7], [2900, 0.25]], 0.5, { jitter: 0.22, step: 0.07, q: 26, env: [[0, 0], [d * 0.1, 0.5], [d * 0.3, 0.15], [d * 0.45, 0.9], [d * 0.7, 0.3], [d * 0.85, 0.7], [d, 0]] });
    k.chain(k.noise(t, d, 'pink'), k.bp(700, 0.9), k.pts(t, [[0, 0], [d * 0.3, 0.16], [d, 0]]), k.out);
  } },
  // A voice on a bad receiver, saying one number: yksi, kaksi, kolme... Variation i is the number i + 1.
  radio_count: { d: 1.2, n: 9, L: -25, wet: 0.7, f(k, i) {
    const st = 1.12, seg = []; let t = 0.1, syl = 0; for (const w of COUNT[i % 9].split(' ')) { if (w === '·') { syl++; continue; } const d = parseInt(w.slice(1), 10) / 1000 * st; seg.push({ c: w[0], t, d, a: syl ? 0.66 : 1 }); t += d; }
    const end = t, mix = k.gain(1), sum = k.gain(1), o = k.osc(0.05, end, 100, 'sawtooth'), voice = k.gain(0), air = k.gain(0), P = [0, 1, 2].map(j => k.bp(500, [6, 10, 12][j])), at = q => PHONE[q.c];
    o.frequency.setValueAtTime(k.v(106, 0.03), 0.05); o.frequency.linearRampToValueAtTime(94, 0.1 + (end - 0.1) * 0.4); o.frequency.linearRampToValueAtTime(76, end); k.wander(o.frequency, 0.05, end, 2, 0.03);
    k.chain(o, voice); k.chain(k.noise(0.05, end, 'pink'), air); P.forEach((b, j) => { voice.connect(b); air.connect(b); k.chain(b, k.gain([1, -1.15, 0.8][j]), sum); }); k.chain(k.noise(0.05, end, 'pink'), k.gain(0.1), voice); sum.connect(mix);
    const V = voice.gain, A = air.gain, r = 0.018; let F = at(seg.find(q => at(q))); P.forEach((b, j) => b.frequency.setValueAtTime(F[j], 0)); V.setValueAtTime(0, 0); A.setValueAtTime(0, 0);
    seg.forEach((q, n) => {
      const f = at(q), z = q.t + q.d, nx = seg[n + 1], last = !nx;
      if (f) { P.forEach((b, j) => { b.frequency.setValueAtTime(F[j], Math.max(0, q.t - 0.012)); b.frequency.linearRampToValueAtTime(f[j], q.t + Math.min(0.04, q.d * 0.4)); }); F = f; const a = q.a * (f[3] || 1); V.setTargetAtTime(a, q.t, r * 0.5); if (last || !at(nx)) V.setTargetAtTime(0, z - 0.012, last ? 0.03 : 0.008); }
      else if (q.c === 'h') { A.setTargetAtTime(1.5 * q.a, q.t, 0.01); A.setTargetAtTime(0, z - 0.01, 0.008); }
      else if (q.c === 's') { const e = k.pts(q.t, [[0, 0], [0.025, 0.42], [q.d * 0.75, 0.4], [q.d, 0]]); k.chain(k.noise(q.t, q.d + 0.01), k.hp(2100), k.bp(3300, 0.9), e, mix); }
      else { const v = nx && at(nx) ? at(nx)[1] : 1700, b = q.c === 't' ? 3000 : clamp(v * 1.08, 850, 2300); k.burst(z - 0.024, 0.001, 0.026, 0.75 * q.a, [k.bp(b, 1.6)], 'white', mix); }
    });
    const band = k.gain(1); k.chain(mix, k.hp(230), k.lp(3500), k.gain(2), k.drive(1.7), band); const fade = k.gain(0.8); k.wander(fade.gain, 0, 1.15, 0.18, 0.09); k.chain(band, fade, k.out);
    k.chain(k.noise(0, 1.19), k.bp(2100, 0.7), k.pts(0, [[0, 0], [0.03, 0.03], [1.1, 0.03], [1.19, 0]]), k.out);
  } },
  knock: { d: 1.9, n: 3, L: -23, wet: 1.4, f(k) { let t = 0.004; const gap = k.r(0.46, 0.55); for (let i = 0; i < 3; i++) { const a = [0.8, 0.9, 1][i]; k.modal(t, [[k.v(104, 0.04), 0.11, 0.9], [k.v(187, 0.04), 0.08, 0.6], [k.v(318, 0.05), 0.05, 0.3]], a, k.out, 0.06); k.thump(t, k.v(62), 0.11, 0.8 * a); k.burst(t, 0.001, 0.026, 1.1 * a, [k.lp(760)]); t += gap * k.r(0.97, 1.05); } } },
  step_bare: { d: 0.5, n: 6, L: -32, wet: 1.2, f(k) { k.thump(0.004, k.v(66), 0.11, 0.7); k.burst(0.004, 0.004, 0.05, 1.1, [k.lp(k.v(520, 0.2))]); k.burst(0.03, 0.012, 0.09, 0.45, [k.bp(k.v(1300, 0.2), 1.3)], 'pink'); if (k.chance(0.6)) k.friction(0.06, 0.3, [k.r(34, 48), k.r(50, 78)], WOOD_RES, 0.12); } },
  roof_step: { d: 1.5, n: 6, L: -20, wet: 1.1, f(k) {
    k.thump(0.004, k.v(43, 0.1), 0.34, 1); k.modal(0.004, [[k.v(86), 0.28, 0.6], [k.v(141), 0.2, 0.45], [k.v(232), 0.13, 0.25]], 1, k.out, 0.06); k.burst(0.004, 0.004, 0.09, 1.7, [k.lp(430)]);
    k.friction(0.09, k.r(0.35, 0.6), [k.r(30, 44), k.r(44, 70)], WOOD_RES, 0.22); for (let i = 0; i < 22; i++) k.burst(0.2 + Math.pow(k.rnd(), 1.4) * 1.1, 0.0005, k.r(0.004, 0.012), k.r(0.03, 0.12), [k.bp(k.r(1800, 5200), 1.4)]);   // grit running down inside the wall
  } },
  wall_drag: { d: 5.2, n: 2, L: -29, wet: 0.8, f(k) {
    const d = 5, g = k.gain(0.5); k.wander(g.gain, 0.01, d, 0.42, 0.07); const e = k.pts(0.01, [[0, 0], [0.5, 0.7], [2.4, 1], [4.2, 0.7], [d, 0]]);
    for (const [f, q, a] of [[230, 1.4, 1], [560, 2, 0.6], [1500, 2, 0.16]]) { const b = k.bp(f, q); k.wander(b.frequency, 0.01, d, f * 0.22, 0.13); k.chain(k.noise(0.01, d, 'pink'), b, k.gain(a), g); } k.chain(g, e, k.gain(1.2), k.out);
    for (let t = 0.3; t < 4.7; t += k.r(0.3, 0.75)) { k.modal(t, [[k.v(96, 0.15), 0.08, 0.5], [k.v(172, 0.15), 0.05, 0.3]], k.r(0.15, 0.5)); if (k.chance(0.6)) k.burst(t + 0.01, 0.0005, k.r(0.006, 0.016), k.r(0.1, 0.4), [k.bp(k.r(1300, 3200), 1.2)]); }  // over knots and checks in the log
  } },
  plank_test: { d: 2.8, n: 4, L: -26, wet: 1.1, f(k) {
    for (let i = 0, t = 0.01; i < 3; i++) { k.board(t, k.v(260, 0.1), k.r(0.2, 0.4), 0.07); k.burst(t, 0.001, 0.012, 0.35, [k.bp(3000, 1)]); t += k.r(0.09, 0.16); }
    const t = k.r(0.6, 0.8), d = k.r(1.2, 1.6), a = k.r(26, 40); k.friction(t, d, [a, a * 1.7, a * 1.3, a * 2.7], WOOD_RES, 0.9, { jitter: 0.3, step: 0.07 });
    k.friction(t + d * 0.6, 0.3, [k.r(500, 640), k.r(700, 860)], [[1700, 0.7], [2600, 1], [3900, 0.6]], 0.12, { jitter: 0.1, q: 24 }); k.board(t + d + 0.04, k.v(180), 0.4, 0.12);  // the nail gives a little, then the board springs back
  } },
  breath_near: { d: 3.6, n: 4, L: -34, wet: 0.35, f(k) {
    const part = (t, d, up, amp) => { const e = k.pts(t, up ? [[0, 0], [d * 0.5, 0.6], [d * 0.85, 1], [d, 0]] : [[0, 0], [d * 0.14, 1], [d * 0.5, 0.55], [d, 0]]), g = k.gain(0.8); k.wander(g.gain, t, d, 0.2, 0.05);
      for (const [f, q, a] of up ? [[700, 3, 0.5], [1500, 4, 1], [3100, 3, 0.7]] : [[480, 2.5, 1], [1020, 3.5, 0.8], [2300, 3, 0.35]]) { const b = k.bp(k.v(f), q); b.frequency.setValueAtTime(f * (up ? 0.85 : 1.12), t); b.frequency.linearRampToValueAtTime(f * (up ? 1.12 : 0.82), t + d); k.chain(k.noise(t, d + 0.01, 'pink'), b, k.gain(a), g); } k.chain(g, e, k.gain(amp), k.out); };
    const a = k.r(1.1, 1.35); part(0.01, a, true, 1); const t = a + k.r(0.25, 0.4), d = k.r(1.4, 1.7); part(t, d, false, 1.2);
    for (let i = 0; i < 9; i++) k.burst(t + d * k.r(0.35, 0.95), 0.0006, 0.007, k.r(0.05, 0.16), [k.bp(k.r(500, 1300), 5)]);                                                      // fluid, at the bottom of it
  } },
  // ---- more of its voice
  alien_sniff: { d: 1.5, n: 4, L: -27, wet: 0.8, f(k) { let t = 0.01; for (let i = 0, n = k.ri(3, 5); i < n; i++) { const d = i === n - 1 ? k.r(0.3, 0.42) : k.r(0.06, 0.11), e = k.pts(t, [[0, 0], [d * 0.6, 1], [d * 0.9, 0.8], [d, 0]]); for (const [f, q, a] of [[920, 5, 0.7], [1900, 6, 1], [3500, 5, 0.6]]) { const b = k.bp(k.v(f), q); b.frequency.setValueAtTime(f * 0.8, t); b.frequency.linearRampToValueAtTime(f * 1.25, t + d); k.chain(k.noise(t, d + 0.01, 'pink'), b, k.gain(a), e); } k.chain(e, k.gain(1.2), k.out); k.burst(t + d, 0.0005, 0.008, 0.2, [k.bp(k.v(1400), 4)]); t += d + k.r(0.05, 0.13); } } },
  alien_purr: { d: 3.6, n: 4, L: -26, wet: 0.8, f(k) {
    const d = k.r(2.6, 3.4), f = k.r(0.88, 1.12); let t = 0.01, r = k.r(13, 17);                                                                                                       // separate beats of a wet membrane, not a tone
    while (t < d) { const u = t / d, a = Math.sin(Math.PI * Math.pow(u, 0.8)) * k.r(0.55, 1); k.modal(t, [[96 * f, 0.07, 0.8], [188 * f, 0.055, 0.6], [410 * f * (1 + 0.25 * u), 0.03, 0.4], [1130 * f, 0.012, 0.18]], a, k.out, 0.3); k.burst(t, 0.0008, 0.012, 0.45 * a, [k.bp(k.v(760 * f), 3)]); r += k.r(-1.6, 1.8); r = clamp(r, 10, 25); t += 1 / r * k.r(0.85, 1.2); }
    const e = k.pts(0.01, [[0, 0], [d * 0.5, 0.18], [d, 0]]); k.chain(k.noise(0.01, d, 'pink'), k.bp(620 * f, 3), e, k.out);
  } },
  alien_call: { d: 4.6, n: 3, L: -22, wet: 1.8, f(k) {
    const d = k.r(3.1, 3.9), f = k.r(150, 185), mix = k.gain(1), e = k.pts(0.01, [[0, 0], [0.5, 0.35], [d * 0.45, 1], [d * 0.62, 0.55], [d * 0.72, 0.85], [d, 0]]);                      // hollow, two throats a hair apart, breaking in the middle
    for (const [m, g] of [[1, 0.6], [1.058, 0.4], [1.51, 0.18]]) { const o = k.osc(0.01, d, f * m, 'triangle'), p = o.frequency; p.setValueAtTime(f * m * 0.8, 0.01); p.linearRampToValueAtTime(f * m * 1.75, d * 0.45); p.linearRampToValueAtTime(f * m * 1.55, d * 0.6); p.exponentialRampToValueAtTime(f * m * 2.3, d * 0.68); p.exponentialRampToValueAtTime(f * m * 0.7, d); k.wander(p, 0.01, d, f * m * 0.05, 0.07); k.chain(o, k.gain(g), mix); }
    k.chain(k.noise(0.01, d, 'pink'), k.bp(520, 2), k.gain(0.55), mix); const am = k.gain(0.75); k.wander(am.gain, 0.01, d, 0.25, 0.04); k.chain(mix, k.filt('peaking', 560, 2.5, 9), k.filt('peaking', 1250, 3, 7), k.lp(1900), am, e, k.drive(1.5), k.out);
  } },
  // ---- the forest and the timber
  log_crack: { d: 0.9, n: 7, L: -27, wet: 1.2, f(k) {                                       // a log checking as it cools: a snap, and the whole wall answers
    const t = 0.004, a = k.r(0.7, 1); k.burst(t, 0.0003, k.r(0.004, 0.01), 1.9 * a, [k.bp(k.r(900, 2100), 0.8)]); k.modal(t, [[k.v(92, 0.15), 0.16, 0.6], [k.v(171, 0.12), 0.11, 0.5], [k.v(305, 0.12), 0.07, 0.35], [k.v(740, 0.15), 0.025, 0.2]], a, k.out, 0.05);
    let u = t; for (let i = 0, n = k.ri(0, 4); i < n; i++) { u += k.r(0.02, 0.13); k.burst(u, 0.0003, 0.006, k.r(0.2, 0.7), [k.bp(k.r(1100, 2900), 1)]); } if (k.chance(0.35)) k.friction(0.05, k.r(0.2, 0.5), [k.r(24, 36), k.r(34, 60)], LOG_RES, 0.3);
  } },
  stove_tick: { d: 1.8, n: 4, L: -33, wet: 0.9, f(k) { let t = 0.004; const f = k.v(1, 0.12); for (let i = 0, n = k.ri(2, 5); i < n && t < 1.6; i++) { k.modal(t, [[1320 * f, 0.05, 0.5], [2190 * f, 0.07, 0.42], [3870 * f, 0.045, 0.22], [410 * f, 0.03, 0.3]], k.r(0.5, 1)); k.burst(t, 0.0003, 0.004, 0.35, [k.bp(2600, 0.9)]); t += k.r(0.16, 0.5); } } },
  cone_drop: { d: 1.5, n: 5, L: -27, wet: 0.9, f(k) { let t = 0.004, g = 1, dt = k.r(0.13, 0.2); const f = k.v(1, 0.12); for (let i = 0, n = k.ri(3, 6); i < n && t < 1.35; i++) { k.board(t, 214 * f * k.r(0.94, 1.08), 0.6 * g, 0.06); k.thump(t, 104, 0.05, 0.25 * g); k.burst(t, 0.0006, 0.014, 0.5 * g, [k.bp(k.v(1250), 0.9)]); t += dt; dt *= k.r(0.68, 0.95); g *= k.r(0.5, 0.75); } } },
  branch: { d: 3.4, n: 4, L: -30, wet: 1.5, f(k) {                                           // one trunk leaning on another
    const d = k.r(1.6, 2.7), a = k.r(17, 28); k.friction(0.02, d, [a, a * 1.8, a * 1.3, a * 2.3, a], [[260, 0.7], [470, 1], [820, 0.6], [1300, 0.2]], 1, { jitter: 0.28, step: 0.09, q: 13, env: [[0, 0], [d * 0.3, 0.6], [d * 0.5, 0.2], [d * 0.75, 1], [d, 0]] }); if (k.chance(0.4)) k.burst(d * k.r(0.5, 0.9), 0.0005, 0.014, 0.6, [k.bp(1300, 0.8)]);
  } },
  // tawny owl, a long way off. 0, 1: hoo ... hu, hu-hoo-oo-oo. 2: the sharp answer
  owl: { d: 6, n: 3, L: -26, wet: 2, f(k, i) {
    const lp = k.lp(i === 2 ? 2300 : 1500, 0.6), f = k.v(790, 0.04); lp.connect(k.out);
    const hoo = (t, d, a, b, amp, shake = 0) => { const e = k.pts(t, [[0, 0], [d * 0.2, amp], [d * 0.7, amp * 0.85], [d, 0]]), w = k.gain(1 - shake * 0.42); if (shake) k.chain(k.osc(t, d, k.v(12.5)), k.gain(shake * 0.42), w.gain); for (const [m, g] of [[1, 1], [2, 0.09], [3, 0.03]]) { const o = k.osc(t, d + 0.01, a * m); o.frequency.setValueAtTime(a * m, t); o.frequency.linearRampToValueAtTime(b * m * 1.02, t + d * 0.35); o.frequency.linearRampToValueAtTime(b * m * 0.94, t + d); k.wander(o.frequency, t, d, f * m * 0.006, 0.05); k.chain(o, k.gain(g), w); } k.chain(k.noise(t, d, 'pink'), k.bp(f, 5), k.gain(0.12), w); k.chain(w, e, lp); };
    if (i === 2) for (let j = 0, t = 0.02; j < 2; j++) { hoo(t, 0.12, 1050, 1500, 0.5); hoo(t + 0.15, 0.26, 1900, 2050, 0.8); t += k.r(1.3, 2); }
    else { hoo(0.02, k.r(0.75, 0.95), f * 0.93, f * 1.03, 1); const t = k.r(2.3, 3); hoo(t, 0.13, f * 0.95, f * 0.97, 0.5); hoo(t + 0.48, k.r(1.4, 1.8), f, f * 1.02, 0.95, 1); }
  } },
  // from the lake. 0, 1: black-throated diver, rising wails. 2: cranes
  lake_call: { d: 5.6, n: 3, L: -28, wet: 2.2, f(k, i) {
    const lp = k.lp(1700, 0.6); lp.connect(k.out);
    if (i < 2) for (let j = 0, t = 0.02; j < 2 + i; j++) { const d = k.r(1.05, 1.3), f = k.v(690, 0.03), e = k.pts(t, [[0, 0], [d * 0.12, 0.6], [d * 0.55, 1], [d * 0.8, 0.8], [d, 0]]); for (const [m, g] of [[1, 1], [2, 0.13], [3, 0.04]]) { const o = k.osc(t, d + 0.01, f * m), q = o.frequency; q.setValueAtTime(f * m, t); q.linearRampToValueAtTime(f * m * 1.04, t + d * 0.3); q.exponentialRampToValueAtTime(f * m * 1.72, t + d * 0.52); q.linearRampToValueAtTime(f * m * 1.66, t + d * 0.72); q.exponentialRampToValueAtTime(f * m * 1.12, t + d); k.wander(q, t, d, f * m * 0.006, 0.05); k.chain(o, k.gain(g), e); } e.connect(lp); t += d + k.r(0.35, 0.6); }
    else for (let j = 0, t = 0.02; j < 5; j++) { const d = k.r(0.35, 0.6), f = (j % 2 ? 960 : 810) * k.r(0.98, 1.02), e = k.pts(t, [[0, 0], [0.03, 1], [d * 0.7, 0.7], [d, 0]]), am = k.gain(0.6); k.chain(k.osc(t, d, 27), k.gain(0.4), am.gain); const o = k.osc(t, d + 0.01, f, 'sawtooth'); o.frequency.setValueAtTime(f * 0.86, t); o.frequency.linearRampToValueAtTime(f, t + 0.06); k.chain(o, k.bp(f * 1.25, 1.6), am, e, k.gain(j % 2 ? 0.7 : 1), lp); t += d * k.r(0.7, 1.4) + 0.08; }
  } },
  // used by the loops below
  _beat: { d: 0.55, n: 3, L: -19, wet: 0, f(k) { k.thump(0.004, k.v(48, 0.05), k.r(0.14, 0.18), 1, k.out, 0.5); k.modal(0.004, [[k.v(74), 0.09, 0.4], [k.v(118), 0.05, 0.2]], 1); const t = k.r(0.18, 0.205); k.thump(t, 58, 0.12, 0.62, k.out, 0.4); k.modal(t, [[94, 0.06, 0.25]], 1); k.burst(0.004, 0.012, 0.05, 0.12, [k.lp(210)], 'brown'); } },
  _in: { d: 1.1, n: 4, L: -31, wet: 0, f(k) { const d = 0.95, e = k.pts(0.01, [[0, 0], [0.3, 0.6], [0.7, 1], [d, 0]]); for (const [f, q, g] of [[780, 3, 0.6], [1650, 4, 1], [3300, 3, 0.7]]) { const b = k.bp(k.v(f), q); b.frequency.setValueAtTime(f * 0.9, 0); b.frequency.linearRampToValueAtTime(f * 1.12, d); k.chain(k.noise(0.01, d + 0.02), b, k.gain(g), e); } const s = k.gain(0.85); k.wander(s.gain, 0.01, d, 0.15, 0.06); k.chain(e, s, k.out); } },
  _out: { d: 1.25, n: 4, L: -30, wet: 0, f(k) { const d = 1.1, e = k.pts(0.01, [[0, 0], [0.12, 1], [0.45, 0.6], [d, 0]]); for (const [f, q, g] of [[520, 2.5, 1], [1150, 3.5, 0.8], [2500, 3, 0.35]]) { const b = k.bp(k.v(f), q); b.frequency.setValueAtTime(f * 1.1, 0); b.frequency.linearRampToValueAtTime(f * 0.82, d); k.chain(k.noise(0.01, d + 0.02), b, k.gain(g), e); } const s = k.gain(0.85); k.wander(s.gain, 0.01, d, 0.15, 0.05); k.chain(e, s, k.out); } },
  _tick: { d: 0.2, n: 4, L: -33, wet: 1.2, f(k) { k.burst(0.003, 0.0004, 0.006, 0.6, [k.bp(2400, 0.9)]); k.modal(0.003, [[k.v(410), 0.05, 0.5], [k.v(980), 0.035, 0.4], [k.v(2200), 0.02, 0.25]], 1); k.modal(k.r(0.018, 0.022), [[k.v(520), 0.04, 0.2]], 1); } },
};

// ---------------------------------------------------------------- seamless loops. x: overlap seconds folded back over the start
export const BEDS = {
  crickets: { d: 9, x: 0.4, L: -34, add: true, f(k, T) {
    for (let c = 0; c < 5; c++) {
      const f = k.r(4050, 4900), amp = [1, 0.6, 0.4, 0.28, 0.2][c], n = Math.round(T / k.r(0.52, 0.95)), per = T / n, ph = k.r(0, per * 0.5);
      for (let i = 0; i < n; i++) {
        if (k.chance(0.06)) continue;
        for (let p = 0; p < 4; p++) { const t = ph + i * per + p * 0.031, o = k.osc(t, 0.026, f * k.r(0.998, 1.002)); k.chain(o, k.pts(t, [[0, 0], [0.007, amp * (0.6 + p * 0.13)], [0.016, amp * 0.8], [0.024, 0]]), k.out); }
      }
    }
  } },
  static: { d: 4, x: 0.3, L: -24, f(k, T) { const D = T + 0.3, g = k.gain(0.6); k.wander(g.gain, 0, D, 0.4, 0.05); k.chain(k.noise(0, D), k.hp(1100), k.filt('peaking', 3600, 0.8, 5), g, k.out); for (let i = 0; i < 60; i++) k.burst(k.r(0, T), 0.0004, k.r(0.003, 0.02), k.r(0.3, 1.4), [k.bp(k.r(1200, 6000), 1)]); } },
  tension: { d: 18, x: 3, L: -22, f(k, T) {
    const D = T + 3, lp = k.lp(620, 0.8); k.wander(lp.frequency, 0, D, 260, 1.6); lp.connect(k.out);
    for (const [f, g] of [[36.7, 0.5], [38.9, 0.34], [55.2, 0.3], [73.6, 0.22], [77.9, 0.2], [110.4, 0.1], [116.7, 0.1]]) { const o = k.osc(0, D, f, 'sawtooth'), a = k.gain(g * 0.6); k.wander(o.frequency, 0, D, f * 0.006, 0.8); k.wander(a.gain, 0, D, g * 0.4, 2.2); k.chain(o, a, lp); }
    for (const f of [659, 698.5, 987.8, 1046]) { const o = k.osc(0, D, f), a = k.gain(0.014); k.wander(o.frequency, 0, D, f * 0.007, 0.3); k.wander(a.gain, 0, D, 0.014, 1.7); k.chain(o, a, k.out); }     // bowed glass
    k.chain(k.noise(0, D, 'pink'), k.bp(420, 1.2), k.gain(0.12), k.out);
  } },
  chase: { d: 240 / 138 * 2, x: 1.2, L: -15, add: true, f(k, T) {
    const beat = 60 / 138, n = Math.round(T / beat * 2);
    for (let i = 0; i < n; i++) {
      const t = 0.002 + i * beat / 2, a = [1, 0.35, 0.6, 0.45, 0.85, 0.35, 0.7, 0.6][i % 8];
      k.thump(t, i % 4 ? 58 : 46, 0.24, 1.1 * a); k.burst(t, 0.001, 0.05, 0.3 * a, [k.lp(700)]);
      const o = k.osc(t, 0.19, i % 8 < 6 ? 73.4 : 77.8, 'sawtooth'); k.chain(o, k.lp(900 * a + 200, 2), k.pts(t, [[0, 0], [0.008, 0.5 * a], [0.12, 0.2 * a], [0.18, 0]]), k.out);
    }
    const D = T + 1.2;                                                                   // tremolo strings, fading across the loop point
    for (const f of [587, 622, 659, 932]) { const w = k.pts(0, [[0, 0], [1.2, 0.05], [T, 0.05], [D, 0]]), o = k.osc(0, D, f, 'sawtooth'), tr = k.gain(0.6); k.wander(o.frequency, 0, D, f * 0.015, 0.06); k.wander(tr.gain, 0, D, 0.4, 0.05); k.chain(o, k.bp(f * 2.4, 1), tr, w, k.gain(2), k.out); }
  } },
  rumble: { d: 7, x: 1, L: -16, f(k, T) { const D = T + 1, g = k.gain(0.65); k.wander(g.gain, 0, D, 0.35, 0.09); k.chain(k.noise(0, D, 'brown'), k.lp(95), g, k.gain(2), k.out); k.chain(k.noise(0, D, 'pink'), k.bp(230, 1.2), k.gain(0.42), g); for (let i = 0; i < 55; i++) k.modal(k.r(0, T), [[k.r(900, 3400), k.r(0.02, 0.06), 0.09]], k.r(0.2, 1)); } },
};

// ---------------------------------------------------------------- offline rendering
function levelGain(data, L) {
  const win = Math.round(SR * 0.05), n = data.length; let acc = 0, best = 0, peak = 0;
  for (let i = 0; i < n; i++) { const v = data[i]; acc += v * v; if (i >= win) acc -= data[i - win] * data[i - win]; if (acc > best) best = acc; const a = v < 0 ? -v : v; if (a > peak) peak = a; }
  const rms = Math.sqrt(best / Math.min(win, n)); if (!(rms > 0)) return 0;
  return Math.min(db(L) / rms, 0.97 / peak);
}
export async function renderShot(name, i = 0) {
  const R = RECIPES[name], n = Math.ceil(R.d * SR), c = new OfflineAudioContext(1, n, SR), k = new Kit(c, name + '#' + i);
  R.f(k, i); const b = await c.startRendering(), a = b.getChannelData(0);
  const g = levelGain(a, R.L), f = Math.min(n >> 2, Math.round(SR * 0.025));
  for (let j = 0; j < n; j++) a[j] *= g * (j > n - f ? (n - 1 - j) / f : 1) * (j < 24 ? j / 24 : 1);
  return b;
}
export async function renderBed(name) {
  const B = BEDS[name], n = Math.round(B.d * SR), x = Math.round(B.x * SR), c = new OfflineAudioContext(1, n + x, SR), k = new Kit(c, name);
  B.f(k, B.d); const src = (await c.startRendering()).getChannelData(0), out = new AudioBuffer({ length: n, sampleRate: SR, numberOfChannels: 1 }), a = out.getChannelData(0);
  a.set(src.subarray(0, n));
  for (let i = 0; i < x; i++) { const u = i / x; a[i] = src[i] * (B.add ? 1 : Math.sqrt(u)) + src[n + i] * (B.add ? 1 : Math.sqrt(1 - u)); }
  const g = levelGain(a, B.L); for (let i = 0; i < n; i++) a[i] *= g;
  return out;
}
// early reflections then a diffuse tail that darkens as it decays
export function makeIR(ctx, { t60, dark, pre, early, seed }) {
  const sr = ctx.sampleRate, n = Math.ceil(sr * (t60 + pre + 0.03)), b = ctx.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const a = b.getChannelData(ch), rnd = rngFrom(seed + ch), p = Math.round(pre * sr); let y = 0, s = 0;
    for (let i = p; i < n; i++) { const t = (i - p) / sr, k = Math.exp(-6.9 * t / t60), c = clamp(dark * (0.25 + 0.75 * Math.exp(-3 * t / t60)), 0.02, 1); y += ((rnd() * 2 - 1) - y) * c; a[i] = y * k * Math.min(1, t / 0.006) / Math.sqrt(c); }
    for (let i = 0; i < early; i++) { const t = Math.floor(sr * (0.002 + rnd() * pre * 2.2)); if (t < n) a[t] += (rnd() < 0.5 ? -1 : 1) * (1.8 - t / sr / (pre * 2.3)); }
    for (let i = 0; i < n; i++) s += a[i] * a[i];
    s = 1 / Math.sqrt(s); for (let i = 0; i < n; i++) a[i] *= s * Math.min(1, (n - i) / (sr * 0.02));
  }
  return b;
}
// Log walls swallow the top and give back a short, warm room. The cellar is stone and packed earth.
const SPACES = {
  soft: { t60: 0.3, dark: 0.24, pre: 0.006, early: 10, seed: 'soft', send: 0.32 },
  hall: { t60: 0.5, dark: 0.3, pre: 0.008, early: 12, seed: 'hall', send: 0.42 },
  tile: { t60: 0.6, dark: 0.5, pre: 0.005, early: 12, seed: 'tile', send: 0.42 },
  cellar: { t60: 1.15, dark: 0.3, pre: 0.01, early: 14, seed: 'cellar', send: 0.6 },
};
const ROOM_SPACE = { hall: 'hall', stairs: 'cellar', cellar: 'cellar' };
const spaceOf = r => (r ? ROOM_SPACE[r.id] || (r.floor === 'tile' ? 'tile' : 'soft') : 'soft');
// Things that make a noise of their own, wherever the plan has put them this time. A missing one is null, and then it is simply silent.
const find = (...res) => { for (const re of res) { const p = PROPS.find(q => re.test(q.m) && q.at[1] > -0.5); if (p) return p; } return null; };
const spotOf = (p, up) => (p ? new THREE.Vector3(p.at[0], p.at[1] + up, p.at[2]) : null);
const clockP = find(/grandfather|longcase/i, /wall_?clock/i, /mantel_?clock/i), setP = find(/radio/i, /tele|\btv/i), stoveP = find(/stove|oven|uuni|hella|fireplace/i);
export const PLACES = { clock: spotOf(clockP, /grandfather|longcase/i.test(clockP?.m) ? 1.6 : 0.12), voice: spotOf(setP, 0.22), stove: spotOf(stoveP, 0.6), radio: /radio/i.test(setP?.m || '') };
const LOOPS = ['hum', 'wind', 'crickets', 'heart', 'breath', 'tension', 'exposure', 'static', 'rumble', 'chase', 'clock_tick', 'sub'];
const MAX_VOICES = 30, MAX_SAME = 5;
// what the player needs first is rendered first
const ORDER = ['torch_click', '_beat', '_in', '_out', '_tick', 'step_wood', 'stinger_small', 'crawl', 'rustle', 'creak', 'rumble_hit', 'static', 'pickup', 'door_open', 'door_close', 'door_locked', 'key', 'step_tile', 'clock_chime', 'stinger_big', 'step_concrete', 'land', 'thud', 'tap', 'scratch', 'plank_place', 'hammer', 'nail_done', 'alien_click', 'step_alien', 'gasp', 'glass_break', 'pound', 'wood_crack', 'plank_tear', 'alien_croak', 'alien_breath', 'alien_screech', 'palm_glass', 'knock', 'step_bare', 'radio_count', 'breath_near', 'wall_drag', 'roof_step', 'alien_purr', 'alien_sniff', 'plank_test', 'alien_call', 'log_crack', 'stove_tick', 'cone_drop', 'branch', 'owl', 'lake_call', 'win_birds'];
const SELF = new Set(['_beat', '_in', '_out', 'gasp', 'rustle']);          // your own body: still there when everything else goes quiet
const WORN = new Set(['step_wood', 'step_tile', 'step_concrete', 'crawl']);   // also yours, when played without a position

export class Audio3 {
  constructor() {
    this.ctx = null; this.ready = false; this.progress = 0; this.humPos = new THREE.Vector3(6, 14, -24);
    this.loops = Object.fromEntries(LOOPS.map(n => [n, 0])); this.bank = {}; this.last = {}; this.voices = []; this.volume = 1;
    this._f = new THREE.Vector3(); this._u = new THREE.Vector3(); this._e = new THREE.Vector3();
    this._occ = 0; this._beat = 0; this._br = 0; this._brIn = true; this._tick = 0; this._tock = false; this._wind = 0;
    this.placed = [];                          // loops with a place in the world (woods/sound.js)
  }

  start() { this.prepare(); this.resume(); return Promise.resolve(); }
  // The slow part (room echoes, sound bank), done behind the menu so that pressing Play costs nothing. The context sleeps until start().
  prepare() {
    if (this.ctx) return;
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    c.suspend();
    const g = v => { const n = c.createGain(); n.gain.value = v; return n; };
    const filt = (t, f, q = 0.7) => { const n = c.createBiquadFilter(); n.type = t; n.frequency.value = f; n.Q.value = q; return n; };
    // The microphone: a small capsule clipped to the chest. Little deep bass, a soft top, a slight boxiness from the body behind it,
    // an automatic level that ducks after something loud (_agc), and its own faint hiss. All of it sits before the volume control.
    const peak = (f, q, d) => { const n = filt('peaking', f, q); n.gain.value = d; return n; }, link = (...n) => n.reduce((a, b) => (a.connect(b), b));
    this.mic = g(0.98); this.agc = g(1); this.duck = 0; this.tap = c.createAnalyser(); this.tap.fftSize = 2048; this._tap = new Float32Array(2048);
    this.master = g(0); const cap = link(this.mic, filt('highpass', 92, 0.6), peak(190, 0.8, 2.5), filt('lowpass', 5600, 0.55)); cap.connect(this.tap); link(cap, this.agc, this.master);
    const hiss = c.createBufferSource(), hb = c.createBuffer(1, SR * 5, SR); hb.copyToChannel(noiseArrays().pink, 0); hiss.buffer = hb; hiss.loop = true; hiss.start(); link(hiss, filt('highpass', 300, 0.5), filt('lowpass', 6000, 0.5), g(0.0034), this.master);
    // volume, limiter, soft ceiling
    const lim = c.createDynamicsCompressor(), trim = g(0.82), ceil = c.createWaveShaper();
    lim.threshold.value = -3; lim.knee.value = 3; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.16;
    const curve = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.26 * Math.tanh((a - 0.7) / 0.26)); }
    ceil.curve = curve; this.output = ceil;
    link(this.master, lim, trim, ceil, c.destination);
    this.master.gain.setTargetAtTime(this.volume, c.currentTime, 0.25);
    this.house = g(1); this.house.connect(this.mic);
    // what the wearer does is nearest to it: a little louder, and dulled by the clothes. `self` survives a hush, `worn` does not
    const near = out => { const n = g(1.06); link(n, peak(260, 0.7, 2), filt('lowpass', 3600, 0.5), out); return n; };
    this.self = near(this.mic); this.worn = near(this.house); this.dry = g(1); this.dry.connect(this.house); this.wet = g(1);
    this.spaces = {};
    for (const [n, s] of Object.entries(SPACES)) { const inp = g(0), cv = c.createConvolver(); cv.normalize = false; cv.buffer = makeIR(c, s); this.wet.connect(inp); inp.connect(cv); cv.connect(this.house); this.spaces[n] = { inp, send: s.send }; }
    this.setSpace('soft', true);
    this._buildLoops(g, filt);
    this.grow?.();
    this._renderAll();
  }
  // Another game's sounds and habits: added to these, never instead of them. grow() makes them, as soon as there is a context to make them in.
  extend(shots, loops, own) { for (const n in shots) RECIPES[n] ??= shots[n]; for (const n of loops) this.loops[n] ??= 0; Object.assign(this, own); if (this.ctx) this.grow(); }
  // The player goes over to the other game: every voice and loop ends, and the next night starts from nothing.
  quiet() {
    for (const n in this.loops) this.loops[n] = 0; this._call = null; this._next = this._lake = this._ease = undefined; this._brIn = true; this._br = 0; this._beat = this._tick = 0; this.still?.(); if (!this.ctx) return;
    for (const v of [...this.voices]) this._kill(v); const t = this.ctx.currentTime, off = (p, x) => { p.cancelScheduledValues(t); p.setTargetAtTime(x, t, 0.015); }; for (const n in this.L) off(this.L[n].out.gain, 0); off(this.house.gain, 1); this.duck = 0;
  }
  suspend() { const c = this.ctx; if (!c || c.state !== 'running') return; this.master.gain.setTargetAtTime(0, c.currentTime, 0.02); clearTimeout(this._sus); this._sus = setTimeout(() => c.suspend(), 110); }
  resume() { const c = this.ctx; if (!c) return; clearTimeout(this._sus); c.resume(); this.master.gain.setTargetAtTime(this.volume, c.currentTime, 0.06); }
  // master volume 0..1. Safe before start(): the value is kept and used when the context opens.
  setVolume(v) { this.volume = clamp(+v || 0); if (this.ctx?.state === 'running') this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05); }

  async _renderAll() {
    const jobs = []; for (const n of ORDER) for (let i = 0; i < RECIPES[n].n; i++) jobs.push([n, i]);
    jobs.sort((a, b) => (a[1] ? 1 : 0) - (b[1] ? 1 : 0));        // one of everything first, then the variations
    const beds = Object.keys(BEDS), total = jobs.length + beds.length; let done = 0; const tick = () => { this.progress = ++done / total; };
    const worker = async () => { while (jobs.length) { const [n, i] = jobs.shift(); try { const b = await renderShot(n, i); b.no = i; (this.bank[n] ||= []).push(b); } catch (e) { console.error('audio', n, e); } tick(); await new Promise(r => setTimeout(r, 0)); } };
    const bedW = async () => { for (const n of beds) { try { this._bed(n, await renderBed(n)); } catch (e) { console.error('audio', n, e); } tick(); } };
    await Promise.all([worker(), worker(), worker(), bedW()]);
    this.ready = true;
  }
  _bed(name, buf) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(this.L[name].inp); s.start(0, Math.random() * buf.duration); this.L[name].src = s; }

  _buildLoops(g, filt) {
    const c = this.ctx, L = this.L = {}, link = (...n) => n.reduce((a, b) => (a.connect(b), b));
    const osc = (f, type = 'sine') => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
    const lfo = (f, d, p) => { const a = g(d); osc(f).connect(a); a.connect(p); };
    const A = noiseArrays(), nb = {}; for (const k in A) { const b = c.createBuffer(1, A[k].length, SR); b.copyToChannel(A[k], 0); nb[k] = b; }
    const noise = (k, off) => { const s = c.createBufferSource(); s.buffer = nb[k]; s.loop = true; s.start(0, off); return s; };
    const flat = (n, ...extra) => { const inp = g(1), out = g(0); link(inp, ...extra, out, this.house); L[n] = { inp, out }; };
    { // craft: a beating low cluster felt everywhere, and a directional upper part that says where it is
      const out = g(0), lp = filt('lowpass', 190, 1.3), hi = g(1), pan = c.createPanner(), air = filt('lowpass', 1500);
      pan.panningModel = 'HRTF'; pan.rolloffFactor = 0;
      for (const [f, a] of [[36.9, 0.2], [37.35, 0.2], [55.4, 0.13], [55.9, 0.1], [73.9, 0.09]]) link(osc(f, 'sawtooth'), g(a), lp);
      lfo(0.17, 55, lp.frequency); lfo(0.061, 30, lp.frequency); link(lp, out);
      const trem = g(0.6); lfo(6.3, 0.3, trem.gain); lfo(0.23, 0.2, trem.gain); link(trem, hi);
      for (const [f, a] of [[110.7, 0.13], [166.2, 0.09], [277.4, 0.05]]) link(osc(f, 'triangle'), g(a), trem);
      for (const [f, a, r] of [[587.9, 0.013, 0.31], [881.3, 0.01, 0.19], [1247, 0.008, 0.43], [1251.5, 0.008, 0.27]]) { const s = g(a); lfo(r, a * 0.9, s.gain); link(osc(f), s, hi); }
      link(noise('pink', 1), filt('bandpass', 620, 2.2), g(0.1), hi);
      link(hi, air, pan, out, this.house); L.hum = { out, pan, air };
    }
    { // wind in spruce tops: a low wide hush from no direction, two halves that swell apart from each other. No leaves, no whistle
      const out = g(0), lp = filt('lowpass', 900, 0.4), sw = []; link(lp, out, this.house);
      for (const [x, off, f] of [[-0.85, 0.3, 0.052], [0.85, 2.6, 0.071]]) { const s = g(0.62), pn = c.createStereoPanner(); pn.pan.value = x; lfo(f, 0.3, s.gain); lfo(f * 2.7, 0.12, s.gain); link(noise('pink', off), filt('highpass', 110, 0.5), filt('bandpass', 360, 0.32), s, pn, lp); sw.push(s); }
      L.wind = { out, lp };
    }
    this._tensionLP = filt('lowpass', 700);
    flat('crickets', filt('lowpass', 5200)); flat('static'); flat('rumble'); flat('chase'); flat('tension', this._tensionLP);
    { // being lit: a whine that climbs and flutters as the light takes hold
      const out = g(0), tr = g(0.7), o = []; lfo(13, 0.3, tr.gain);
      for (const [f, a] of [[1864, 0.34], [1975, 0.26], [2960, 0.14], [466, 0.24]]) { const x = osc(f, f < 500 ? 'sawtooth' : 'sine'); link(x, g(a), tr); o.push([x, f]); }
      link(noise('white', 3), filt('bandpass', 5200, 1.5), g(0.12), tr); link(tr, filt('lowpass', 6500), g(0.34), out, this.house); L.exposure = { out, o };
    }
    { // dread: three slow tones close enough to beat against each other, felt more than heard, with a trace of overtone for small speakers
      const out = g(0), lp = filt('lowpass', 120, 0.8), am = g(0.7); lfo(0.083, 0.28, am.gain); for (const [f, a, w] of [[31, 0.5, 'sine'], [31.7, 0.45, 'sine'], [46.6, 0.22, 'triangle'], [62.3, 0.06, 'sawtooth']]) link(osc(f, w), g(a), lp);
      link(noise('brown', 1.3), filt('lowpass', 70), g(0.5), lp); link(lp, am, out, this.house); for (const [f, a] of [[124, 0.03], [125.6, 0.027], [186.4, 0.02], [249.2, 0.01]]) link(osc(f, 'triangle'), g(a), am); L.sub = { out };
    }
  }

  // Automatic level, as in any small recorder: down within a third of a second after something loud, back over several. It never lifts above unity,
  // so quiet play is untouched and a hush stays a hush.
  _agc(dt, t) {
    this.tap.getFloatTimeDomainData(this._tap); let s = 0; for (const x of this._tap) s += x * x;
    const want = clamp((10 * Math.log10(s / 2048 + 1e-9) + 24) * 0.38, 0, 5); this.duck += (want - this.duck) * (1 - Math.exp(-dt / (want > this.duck ? 0.32 : 1.9))); this.agc.gain.setTargetAtTime(db(-this.duck), t, 0.04);
  }
  // Turning fast drags the jacket across the microphone.
  _cloth(dt, p) {
    const w = p?.turn || 0, a = Math.abs(w), s = Math.sign(w); this._rub = (this._rub ?? 0) - dt; if (a < 1.9 || (this._rub > 0 && (s === this._way || this._rub > 0.3))) return;
    this._rub = 0.45 + Math.random() * 0.35; this._way = s; this.play('rustle', { gain: 0.45 + 0.55 * clamp((a - 1.9) / 3), rate: 0.9 + Math.random() * 0.25 });
  }

  set(name, v) { if (name in this.loops) this.loops[name] = clamp(+v || 0); }

  // The living night. It goes on only while the crickets do: when they stop, whatever was calling stops too, in the middle of the call.
  _forest(dt, v, low) {
    if (v.crickets < 0.05) { this._call?.stop(); this._call = null; this._next = 5 + Math.random() * 6; return; } this._lake = (this._lake ?? 60) - dt; if ((this._next = (this._next ?? 6) - dt) > 0 || low) return;
    this._next = 8 + Math.random() * 13; const a = Math.random() * 6.283, far = (r, y) => new THREE.Vector3(6.5 + Math.cos(a) * r, y, 5 + Math.sin(a) * r), q = Math.random(), send = (n, o) => { this._call = this.play(n, o); };
    if (this._lake < 0 && q < 0.3) { this._lake = 170; return send('lake_call', { pos: new THREE.Vector3(2, 1, 30), gain: 5.5 }); }
    if (q < 0.45) send('owl', { pos: far(20, 9), gain: 4.6 }); else if (q < 0.75) send('branch', { pos: far(11, 5), gain: 2.6 }); else this.play('cone_drop', { pos: new THREE.Vector3(1 + Math.random() * 11, 3, 1 + Math.random() * 8), gain: 1 });
  }
  // Dry logs easing as the night cools, and the stove giving up its heat. It never means anything. You cannot be sure of that.
  _timber(dt, v) {
    if ((this._ease = (this._ease ?? 8) - dt) > 0) return; this._ease = 7 + Math.random() * 15; const e = this._e, q = Math.random(); if (e.y < -0.8 && q < 0.5 || v.chase) return;
    if (q < 0.28 && PLACES.stove) return void this.play('stove_tick', { pos: PLACES.stove, gain: 1 }); if (q < 0.45) return void this.play('creak', { pos: new THREE.Vector3(1 + Math.random() * 11, 0.05, 1 + Math.random() * 8), gain: 0.45, rate: 0.85 });
    const s = Math.random() < 0.65, x = s ? 0.5 + Math.random() * 12 : Math.random() < 0.5 ? 0 : 13, z = s ? (Math.random() < 0.5 ? 0 : 10) : 0.5 + Math.random() * 9; this.play('log_crack', { pos: new THREE.Vector3(x, 0.4 + Math.random() * 2, z), gain: 0.55 + Math.random() * 0.5, rate: 0.85 + Math.random() * 0.3 });
  }

  // Everything outside your own head drops away for `secs`, then comes back at once.
  hush(secs, floor = 0.012, fall = 0.5) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const t = c.currentTime, p = this.house.gain; p.cancelScheduledValues(t); p.setTargetAtTime(floor, t, fall / 3); p.setTargetAtTime(1, t + secs, 0.012);
    if (this.world?.wild) return;              // out there silence is silence: no ringing tone
    const o = c.createOscillator(), a = c.createGain(); o.frequency.value = 3150; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.0035, t + fall + 0.4); a.gain.setTargetAtTime(0, t + secs, 0.02); o.connect(a); a.connect(this.self); o.start(t); o.stop(t + secs + 0.2); o.onended = () => a.disconnect();
  }

  setSpace(name, now) {
    if (this.world?.wild) name = this.rooms?.[name] || name;
    if (!this.spaces[name]) name = 'soft';
    if (this.space === name) return; this.space = name; const t = this.ctx.currentTime;
    for (const [n, s] of Object.entries(this.spaces)) { const v = n === name ? s.send : 0; if (now) s.inp.gain.value = v; else s.inp.gain.setTargetAtTime(v, t, 0.12); }
  }

  // returns { stop(), move(pos) } or null when the sound is not rendered yet
  play(name, { pos = null, gain = 1, rate = 1, no = null } = {}) {
    if (name === 'step_tile' && !this.world?.wild && roomAt(this._e.x, this._e.z, this._e.y)?.floor !== 'tile') name = 'step_wood';
    if (this.world?.wild) name = this.alias?.[name] || name; const twin = name === 'step_other' && !!this.world?.wild && !!this.ground; if (twin) { pos ||= this.behind(3); name = this.ground(pos); no ??= this.sameStep(name); } const gait = twin ? this.gait?.(pos) : null;   // your own boots, on whatever they stand on
    if (RECIPES[name]?.loop) return this.voice(name, pos, { gain, rate });
    const c = this.ctx, bank = this.bank[name]; if (!c || !bank || c.state !== 'running') return null;
    const R = RECIPES[name], same = this.voices.filter(v => v.name === name);
    if (same.length >= MAX_SAME) this._kill(same[0]);
    if (this.voices.length >= MAX_VOICES - this.placed.length) this._kill(this.voices.reduce((a, b) => (b.g < a.g ? b : a)));
    let i = Math.floor(Math.random() * bank.length); if (bank.length > 1 && i === this.last[name]) i = (i + 1) % bank.length; if (no != null) { i = bank.findIndex(b => b.no === no); if (i < 0) { if (!twin) return null; i = 0; } } this.last[name] = i;
    const s = c.createBufferSource(), a = c.createGain(), lp = c.createBiquadFilter(), send = c.createGain();
    s.buffer = bank[i]; s.playbackRate.value = clamp(rate * (1 + (Math.random() - 0.5) * (name === 'clock_chime' || name === 'radio_count' ? 0 : 0.07)), 0.3, 3);
    const g = gain * (twin ? this.twin.gain : 1) * (gait?.gain ?? 1) * (pos ? 2.1 : 1) * db((Math.random() - 0.5) * 2.5);   // the panner halves what it is given
    a.gain.value = g; lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = 18000; send.gain.value = R.wet ?? 1;
    const v = { name, s, a, lp, send, g, pos: null, pan: null, dull: twin ? this.twin.dull : 1 }; s.connect(a); a.connect(lp);
    if (pos) {
      const p = v.pan = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.6; p.rolloffFactor = (this.world?.wild && this.carry?.[name]) || (R.carry ?? 0.9); p.maxDistance = 60;
      v.pos = new THREE.Vector3().copy(pos); this._place(v); lp.connect(p); p.connect(this.dry); this._occlude(v, true);
    } else { const own = WORN.has(name) || R.worn; if (own) this.stepped?.(name, gain, bank[i].no); lp.connect(SELF.has(name) ? this.self : own ? this.worn : this.dry); if (own) send.gain.value *= 0.75; if (name === 'crawl') this.play('rustle', { gain: gain * 1.3 }); }
    lp.connect(send); if (!SELF.has(name)) send.connect(this.wet); s.start(gait ? c.currentTime + gait.late : 0); this.voices.push(v);
    s.onended = () => { this.voices = this.voices.filter(x => x !== v); for (const n of [s, a, lp, send, v.pan]) n?.disconnect(); };
    return { stop: () => this._kill(v), move: p => { if (v.pos) { v.pos.copy(p); this._place(v); } } };
  }
  _place(v) { const p = v.pan; if (p.positionX) { p.positionX.value = v.pos.x; p.positionY.value = v.pos.y; p.positionZ.value = v.pos.z; } else p.setPosition(v.pos.x, v.pos.y, v.pos.z); }
  _kill(v) { if (v.dead) return; v.dead = true; const t = this.ctx.currentTime; v.a.gain.cancelScheduledValues(t); v.a.gain.setTargetAtTime(0, t, 0.006); try { v.s.stop(t + 0.045); } catch { /* already ended */ } this.voices = this.voices.filter(x => x !== v); }
  deep(p) { return this.world?.under ? this.world.under(p.x, p.y, p.z) : p.y < -0.8; }
  // walls and floors between ear and source: duller and quieter, and more of what remains is reverb
  _occlude(v, now) {
    if (!v.pos) return;
    const w = this.world, e = this._e, d = e.distanceTo(v.pos), k = d > 0.8 ? (d - 0.4) / d : 0.5;
    const x = e.x + (v.pos.x - e.x) * k, y = e.y + (v.pos.y - e.y) * k, z = e.z + (v.pos.z - e.z) * k;
    let o; if (w?.wild && this.shade) o = this.shade(w, e, v.pos, x, y, z); else {
      o = w?.blocked?.(e.x, e.y, e.z, x, y, z, 'sight') ? 1 : 0; if (o && !w.blocked(e.x, e.y, e.z, x, y + 0.5, z, 'sight')) o = 0.5;
      if (this.deep(e) !== this.deep(v.pos)) o = Math.max(o, 1.35); }
    const f = 18000 * Math.pow(0.052, o) / (w?.wild ? 1 + d * d / 900 : 1) * (v.dull ?? 1), a = v.g * (1 - 0.4 * Math.min(1.35, o)), wet = (RECIPES[v.name].wet ?? 1) * clamp(1.3 / (1 + d * 0.45), 0.12, 0.9), t = this.ctx.currentTime;
    if (now) { v.lp.frequency.value = f; v.a.gain.value = a; v.send.gain.value = wet; } else if (!v.dead) { v.lp.frequency.setTargetAtTime(f, t, 0.06); v.a.gain.setTargetAtTime(a, t, 0.06); v.send.gain.setTargetAtTime(wet, t, 0.06); }
  }

  update(dt, G) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = c.currentTime, cam = G.camera, l = c.listener, L = this.L, v = this.loops; this.world = G.world;
    if (cam) {
      cam.updateMatrixWorld(); const e = this._e.setFromMatrixPosition(cam.matrixWorld), f = cam.getWorldDirection(this._f), u = this._u.set(0, 1, 0).transformDirection(cam.matrixWorld);
      if (l.positionX) { const s = (p, x) => p.setTargetAtTime(x, t, 0.015); s(l.positionX, e.x); s(l.positionY, e.y); s(l.positionZ, e.z); s(l.forwardX, f.x); s(l.forwardY, f.y); s(l.forwardZ, f.z); s(l.upX, u.x); s(l.upY, u.y); s(l.upZ, u.z); }
      else { l.setPosition(e.x, e.y, e.z); l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
      const r = roomAt(e.x, e.z, e.y); this.setSpace(this.world?.spaceAt?.(e) ?? spaceOf(r));
    }
    if ((this._occ += dt) > 0.09) { this._occ = 0; for (const x of this.voices) this._occlude(x); }
    const to = (n, x, tau = 0.2) => L[n].out.gain.setTargetAtTime(x, t, tau);
    const low = this.deep(this._e) ? 1 : 0;                       // the cellar shuts the outside out
    to('hum', v.hum * 0.3 * (1 - 0.35 * low)); L.hum.air.frequency.setTargetAtTime((low ? 320 : 900) + v.hum * v.hum * 2600 * (1 - low), t, 0.25);
    const p = L.hum.pan, h = this.humPos; if (p.positionX) { p.positionX.setTargetAtTime(h.x, t, 0.05); p.positionY.setTargetAtTime(h.y, t, 0.05); p.positionZ.setTargetAtTime(h.z, t, 0.05); } else p.setPosition(h.x, h.y, h.z);
    const gust = 0.55 + 0.3 * Math.sin((this._wind += dt) * 0.37) + 0.25 * Math.sin(this._wind * 0.91 + 1.7) * Math.sin(this._wind * 0.13);
    to('wind', v.wind * 0.42 * (0.7 + 0.3 * gust) * (1 - 0.65 * low), 0.7); L.wind.lp.frequency.setTargetAtTime(520 + 520 * gust, t, 0.8);
    to('crickets', v.crickets * (1 - 0.8 * low), v.crickets > 0.01 ? 1.6 : 0.05); to('sub', v.sub * 0.62, 0.9); to('static', v.static * v.static, 0.04); to('rumble', v.rumble * 0.75, 0.25); to('chase', v.chase, v.chase ? 0.12 : 0.5);
    to('tension', v.tension, 0.6); this._tensionLP.frequency.setTargetAtTime(220 + 1500 * v.tension * v.tension, t, 0.5);
    to('exposure', 0.12 * v.exposure + 0.2 * v.exposure * v.exposure, 0.05); for (const [o, f] of L.exposure.o) o.frequency.setTargetAtTime(f * (1 + 0.55 * v.exposure * v.exposure), t, 0.08);
    if (this.world?.wild) this.outdoors?.(dt, v, low, G); else { this._forest(dt, v, low); this._timber(dt, v); } this._agc(dt, t); this._cloth(dt, G.player);
    if (v.heart > 0.02) { this._beat -= dt; if (this._beat <= 0) { this._beat = 60 / (58 + 88 * v.heart) * (0.97 + Math.random() * 0.06); this.play('_beat', { gain: 0.25 + 0.85 * v.heart, rate: 0.95 + 0.25 * v.heart }); } } else this._beat = 0.3;
    if (v.breath > 0.02) { this._br -= dt; if (this._br <= 0) { const per = 2.1 - 1.5 * v.breath; this.play(this._brIn ? '_in' : '_out', { gain: (0.3 + 1.1 * v.breath) * (this.world?.wild ? clamp(0.35 + 1.3 * v.breath) : 1), rate: clamp(1.05 / (per * 0.95), 0.62, 1.75) }); this._br = this._brIn ? per * 0.95 : per * 1.2; this._brIn = !this._brIn; } } else { this._br = 0; this._brIn = true; }
    if (v.clock_tick > 0.02) { this._tick -= dt; if (this._tick <= 0) { this._tick = Math.max(0.2, this._tick + 1); this._tock = !this._tock; if (PLACES.clock) this.play('_tick', { pos: PLACES.clock, gain: v.clock_tick * 1.6, rate: this._tock ? 0.86 : 1 }); } } else this._tick = 0;
  }
}
