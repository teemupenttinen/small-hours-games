// All sound of the walk home. The same file is two things: the page imports it for loadSounds(audio), and a Worker runs it to work the
// sounds out sample by sample (no imports here for that reason: a Worker knows nothing of three.js). Nothing is recorded, nothing is downloaded.
//
// For the story, on G.audio (all safe to call at any time):
//   play(name, { pos, gain, rate })  one-shots, names in SHOTS. mourner_weep neon vent fence_hum bell_walk are loops: play() returns their handle
//   voice(name, pos, { gain })       a loop placed in the world: weep, bell, neon, fence, vent. Handle: move(pos), gain(v), stop(secs)
//   set(loop, 0..1)                  night, whisper, drone_low, weep, neon, vent, fence (+ wind, crickets, heart ... of the house)
//                                    (weep and bell end by themselves 15 s after the last move() or gain(), so one play() cannot haunt the whole night)
//   near(name, { gain, side })       close behind the left or right shoulder, and it comes with you
//   pass(name, a, b, secs, { gain }) one-shot that travels from a to b (guest_bells_pass)
//   follow(k)                        somebody walks when you walk: true/false, or 0..1 = how close (12 m .. 2.5 m)
//   dead(secs), alive(secs)          insects, wind and night fall silent within secs (0.5) and stay so / come back over secs (10)
//   play('step_other', { pos })      your own boots, a little slower and duller, on whatever ground pos is. run_other: them running at you. step_soft: feet that are not yours
//   (hum, exposure, sub, tension, chase are tones made for the other game: silent in the woods. sub and tension move drone_low, chase moves blood)
//   gust                             0..1, the wind that can be heard in the tops right now (for whoever moves the trees)
export const SR = 32000;                                                    // the camera's microphone hears nothing above 6 kHz worth keeping, and this is a third less memory
const TAU = Math.PI * 2, db = v => Math.pow(10, v / 20), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
function rngFrom(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- sound as arrays
// A control value over time: a number, [[time, value], ...] or a ready array
function curve(x, n) {
  if (x instanceof Float32Array) return x; const a = new Float32Array(n); if (typeof x === 'number') return a.fill(x);
  let j = 0; for (let i = 0; i < n; i++) { const t = i / SR; while (j < x.length - 1 && x[j + 1][0] <= t) j++; const p = x[j], q = x[j + 1]; a[i] = !q || t < p[0] ? p[1] : p[1] + (q[1] - p[1]) * (t - p[0]) / (q[0] - p[0]); } return a;
}
const shape = (a, list, g = 1) => { const e = curve(list, a.length); for (let i = 0; i < a.length; i++) a[i] *= e[i] * g; return a; };
const mul = (a, b, base = 0, g = 1) => { for (let i = 0; i < a.length; i++) a[i] *= base + b[i] * g; return a; };
const sum = (a, b, g = 1) => { for (let i = 0; i < a.length; i++) a[i] += b[i] * g; return a; };
const drive = (a, k) => { const m = 1 / Math.tanh(k); for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * k) * m; return a; };
// one state-variable filter, in place. f: number or control list, so everything may move
function filt(a, type, f, q = 0.7) {
  const move = typeof f !== 'number', F = move ? curve(f, a.length) : null, k = 1 / q; let g = 0, a1 = 0, a2 = 0, a3 = 0, s1 = 0, s2 = 0; const set = f => { g = Math.tan(Math.PI * Math.min(Math.max(f, 5), SR * 0.45) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }; if (!move) set(f);
  for (let i = 0; i < a.length; i++) { if (move && (i & 15) === 0) set(F[i]); const x = a[i], v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; a[i] = type === 'lp' ? v2 : type === 'bp' ? v1 * k : x - k * v1 - v2; } return a;
}
const lp = (a, f, q) => filt(a, 'lp', f, q), hp = (a, f, q) => filt(a, 'hp', f, q), bp = (a, f, q) => filt(a, 'bp', f, q), peak = (a, f, q, g) => sum(a, bp(a.slice(), f, q), db(g) - 1);

const V = { a: [760, 1250, 2700], ä: [860, 1680, 2780], e: [520, 2100, 2850], i: [340, 2550, 3200], o: [540, 980, 2700], u: [390, 800, 2650], y: [350, 1950, 2650], ö: [520, 1640, 2600], x: [600, 1560, 2720], m: [290, 1100, 2300] };   // a woman's; x: slack mouth
class Tape {
  constructor(seed, secs) { this.n = Math.ceil(secs * SR); this.o = new Float32Array(this.n); this.rnd = rngFrom(seed); this.w = (this.rnd() * 4294967296) | 0; }
  r(a, b) { return a + (b - a) * this.rnd(); }
  lr(a, b) { return a * Math.pow(b / a, this.rnd()); }
  ri(a, b) { return Math.floor(this.r(a, b + 1)); }
  v(x, k = 0.08) { return x * this.r(1 - k, 1 + k); }
  chance(p) { return this.rnd() < p; }
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  white() { return (this.w = (Math.imul(this.w, 1664525) + 1013904223) | 0) * 4.6566e-10; }
  bell() { return (this.white() + this.white() + this.white()) * 0.6; }                       // roughly gaussian
  noise(d, type = 'white') {
    const n = Math.ceil(d * SR), a = new Float32Array(n); let b0 = 0, b1 = 0, b2 = 0, br = 0;
    if (type === 'pink') for (let i = -4000; i < n; i++) { const w = this.white(); b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; if (i >= 0) a[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22; }
    else if (type === 'brown') for (let i = -9000; i < n; i++) { br = br * 0.996 + this.white() * 0.07; if (i >= 0) a[i] = br; }
    else for (let i = 0; i < n; i++) a[i] = this.white(); return a;
  }
  // a slow random line through points about `step` seconds apart, -1..1
  wander(d, step) { const n = Math.ceil(d * SR), a = new Float32Array(n); let i = 0, p = this.r(-1, 1); while (i < n) { const m = Math.max(2, Math.round(step * this.r(0.55, 1.5) * SR)), q = this.r(-1, 1); for (let j = 0; j < m && i < n; j++, i++) { const u = j / m; a[i] = p + (q - p) * u * u * (3 - 2 * u); } p = q; } return a; }
  add(t, a, g = 1, to = this.o) { let i = Math.round(t * SR), j = 0; if (i < 0) { j = -i; i = 0; } for (; j < a.length && i < to.length; i++, j++) to[i] += a[j] * g; return a; }
  // noise with a fast rise and an exponential fall (-60 dB after d)
  burst(t, rise, d, amp, f = [], type = 'white', to) { const a = this.noise(rise + d, type); for (const [k, ...x] of f) filt(a, k, ...x); const m = Math.max(1, rise * SR), c = Math.exp(-6.9 / (d * SR)); let e = 1; for (let i = 0; i < a.length; i++) { if (i < m) a[i] *= i / m; else a[i] *= e *= c; } return this.add(t, a, amp, to); }
  // a struck body: [frequency, seconds to -60 dB, loudness]. hit: contact in ms; soft things stay in touch longer and wake only the low modes
  ring(t, modes, amp, hit = 0.4, to = this.o) {
    const s = Math.round(t * SR), h = Math.max(1, Math.round(hit * SR / 1000)), P = []; let q = 0; for (let i = 0; i < h; i++) { const x = Math.sin(Math.PI * (i + 0.5) / h) * (1 + 0.35 * this.white()); P.push(x); q += x; }
    for (const [f, d, g] of modes) { if (f > SR * 0.46) continue; const w = TAU * f / SR, r = Math.exp(-6.9 / (d * SR)), c = 2 * r * Math.cos(w), r2 = r * r, b = Math.sin(w) * g * amp / q, n = Math.min(to.length - s, Math.ceil(d * 1.15 * SR) + h); let y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const y = (i < h ? b * P[i] : 0) + c * y1 - r2 * y2; y2 = y1; y1 = y; to[s + i] += y; } }
  }
  // weight: a low push whose pitch sinks as the ground gives, with a few overtones so that small speakers have it too
  thump(t, f, d, amp, drop = 0.7, to = this.o) { const s = Math.round(t * SR), k0 = 2; for (const [m, a, l] of [[1, 1, 1], [2.07, 0.36, 0.65], [3.2, 0.18, 0.42], [4.8, 0.08, 0.3]]) { const n = Math.min(to.length - s, Math.ceil(d * l * 1.1 * SR)), c = Math.exp(-6.9 / (d * l * SR)), M = m * this.r(0.97, 1.03); let p = 0, e = a * amp; for (let i = 0; i < n; i++) { const u = i / SR; p += TAU * f * M * (1 + drop * Math.exp(-u * 55)) / SR; to[s + i] += Math.sin(p) * e * Math.min(1, u * 1000 / (k0 + 2)); e *= c; } } }
  // one crumb: a very short dry ring, half tone half noise
  grain(t, f, d, a, to = this.o) { const s = Math.round(t * SR), n = Math.min(to.length - s, Math.ceil(d * SR)), w = TAU * Math.min(f, SR * 0.46) / SR, c = Math.exp(-6.9 / (d * SR)); if (s < 0) return; let p = this.r(0, 0.6), e = a, l = 0; for (let i = 0; i < n; i++) { l += (this.white() - l) * 0.6; to[s + i] += e * (Math.sin(p) + l * 0.9) * (i < 4 ? (i + 1) / 5 : 1); p += w; e *= c; } }
  // many of them. when(): time of each. Sizes follow what is measured underfoot: a great many small, very few large
  crumbs(n, when, lo, hi, dl, dh, amp, to) { for (let i = 0; i < n; i++) { const z = Math.min(9, Math.pow(this.rnd() + 0.004, -0.62)), f = this.lr(lo, hi) / Math.pow(z, 0.28); this.grain(when(), f, this.lr(dl, dh) * Math.pow(z, 0.3), amp * z * 0.16, to); } }
  // wood giving way. size 0.3 a dry twig, 1 a branch, 3 a trunk
  snap(t, size, amp, to = this.o) {
    const s = Math.sqrt(size), f = this.lr(1500, 2600) / s; this.burst(t, 0.0002, 0.004 * s, 2.6 * amp, [['hp', 500 / s]], 'white', to); this.burst(t, 0.0004, 0.014 * s, 1.5 * amp, [['bp', f * 0.8, 0.8]], 'white', to);
    this.ring(t, [[f, 0.016 * s, 0.6], [f * 1.63, 0.011 * s, 0.42], [f * 2.41, 0.007 * s, 0.25], [f * 0.43, 0.034 * s, 0.4 * Math.min(1, size)], [f * 0.21, 0.05 * s, 0.35 * Math.min(1.4, size)]], amp * 1.6, 0.12 * s, to);
  }
  bubble(t, f, d, a, rise = 0.5, to = this.o) { const s = Math.round(t * SR), n = Math.min(to.length - s, Math.ceil(d * SR)); let p = 0; for (let i = 0; i < n; i++) { const u = i / n; p += TAU * f * (1 + rise * u) / SR; to[s + i] += Math.sin(p) * a * Math.exp(-5.5 * u) * Math.min(1, i / (SR * 0.0012)); } }
  // Stick and slip: separate little slips, uneven in time and size, each ringing through the body it is in. rate: slips a second over time
  creak(t, d, rate, body, amp, { jit = 0.22, env = [[0, 0], [d * 0.12, 0.8], [d * 0.5, 1], [d * 0.8, 0.6], [d, 0]], q = 14, hiss = 0.1, soft = 0.25 } = {}, to) {
    const n = Math.ceil((d + 0.12) * SR), R = curve(rate, n), a = new Float32Array(n), w = this.wander(d + 0.12, 0.07); let x = 0; const m = Math.max(2, Math.round(soft * SR / 1000));
    while (x < d * SR) { const i = Math.floor(x), per = SR / (R[i] * (1 + jit * 0.8 * w[i])), g = this.r(0.35, 1) * (this.chance(0.08) ? 1.7 : 1); for (let j = 0; j < m && i + j < n; j++) a[i + j] += g * Math.sin(Math.PI * (j + 0.5) / m) * (1 + 0.5 * this.white()); x += per * Math.max(0.3, 1 + jit * this.bell()); }
    const out = new Float32Array(n); for (const [f, g] of body) { const F = this.wander(d + 0.12, 0.2), c = this.v(f, 0.05); for (let i = 0; i < n; i++) F[i] = c * (1 + 0.025 * F[i]); sum(out, bp(a.slice(), F, q), g * 3); }
    if (hiss) { const h = bp(this.noise(d + 0.12), body.at(-1)[0] * 1.3, 0.8); let e = 0; for (let i = 0; i < n; i++) { e = Math.max(Math.abs(a[i]), e * 0.994); h[i] *= e; } sum(out, h, hiss); }
    return this.add(t, shape(out, [...env, [d + 0.1, 0]]), amp, to);
  }
  // Things brushing past each other: noise that is really a crowd of touches
  swish(t, d, f, q, amp, env, { grain = 0.014, type = 'pink', deep = 0.8 } = {}, to) { const a = bp(this.noise(d, type), f, q), w = this.wander(d, grain); for (let i = 0; i < a.length; i++) a[i] *= Math.exp(deep * 1.25 * w[i]); return this.add(t, shape(a, env), amp, to); }
  tone(d, f, type = 'sin') { const n = Math.ceil(d * SR), F = curve(f, n), a = new Float32Array(n); let p = this.rnd(); for (let i = 0; i < n; i++) { p += F[i] / SR; if (p >= 1) p -= 1; a[i] = type === 'saw' ? 2 * p - 1 : type === 'tri' ? 4 * Math.abs(p - 0.5) - 1 : Math.sin(TAU * p); } return a; }

  // A throat. The folds open and close (no two cycles the same length or strength), air rushes through while they are open, and five resonances of a
  // mouth that moves shape both. f0, amp, voiced, breath, tense, nasal: control lists. vow: [[time, vowel], ...]
  // rough: every other cycle weaker, as in crying and in anything too large for its own voice. scale: size of the head (child 1.3, woman 1, man 0.85, cow 0.4)
  voice({ d, f0 = 200, amp = 1, voiced = 1, breath = 0.12, tense = 0.5, nasal = 0, vow = [[0, 'x']], scale = 1, jit = 0.009, shim = 0.05, vib = [5.4, 0.01], drift = 0.012, rough = 0 }) {
    const n = Math.ceil(d * SR), out = new Float32Array(n), F = curve(f0, n), A = curve(amp, n), O = curve(voiced, n), B = curve(breath, n), T = curve(tense, n), N = curve(nasal, n), R = curve(rough, n), D = this.wander(d, 0.11), D2 = this.wander(d, 0.45), VR = this.wander(d, 0.6), VD = curve(vib[1], n);
    const forms = vow.map(([t, x]) => [t, typeof x === 'string' ? V[x] : x]), K = [0, 1, 2, 3, 4].map(j => curve(forms.map(([t, f]) => [t, (f[j] ?? [0, 0, 0, 3950, 4950][j]) * scale]), n)), BW = [75, 100, 150, 240, 330];
    const y1 = new Float64Array(8), y2 = new Float64Array(8), a = new Float64Array(8), b = new Float64Array(8), c = new Float64Array(8), res = (j, f, bw) => { const r = Math.exp(-Math.PI * bw / SR); f = Math.min(f, SR * 0.45); b[j] = 2 * r * Math.cos(TAU * f / SR); c[j] = -r * r; a[j] = 1 - b[j] - c[j]; };
    res(5, 270 * scale, 85); res(6, 1010 * scale, 260); res(7, 2150 * scale, 380);
    let ph = 0, jf = 1, sf = 1, alt = 1, oq = 0.6, u1 = 0, ti = 0, vp = 0, nz = 0;
    for (let i = 0; i < n; i++) {
      vp += (vib[0] * (1 + 0.22 * VR[i])) / SR; const f = F[i] * (1 + VD[i] * Math.sin(TAU * vp) * (1 + 0.4 * D2[i]) + drift * (D[i] * 0.55 + D2[i])), te = T[i];
      if ((i & 31) === 0) for (let j = 0; j < 5; j++) res(j, j ? K[j][i] + 0 : Math.max(K[0][i], O[i] > 0.1 ? Math.min(f * 1.03, 1500 * scale) : 0), BW[j] * (0.55 + 0.45 * scale) * (1 + 0.9 * B[i] * (j < 2 ? 1 : 0.5)));
      let u = 0; for (let s = 0; s < 2; s++) { ph += f * jf / (2 * SR); if (ph >= 1) { ph -= 1; alt = -alt; jf = 1 + this.bell() * jit * (1 + 3 * R[i]) + alt * R[i] * 0.03; sf = Math.max(0.1, 1 + this.bell() * shim * (1 + 2 * R[i]) - (alt > 0 ? R[i] * 0.6 : 0)); oq = clamp(0.88 - 0.42 * te + this.white() * 0.015, 0.35, 0.95); } const tp = oq * 0.68; u += ph < tp ? 0.5 - 0.5 * Math.cos(Math.PI * ph / tp) : ph < oq ? Math.cos(Math.PI * 0.5 * (ph - tp) / (oq - tp)) : 0; }
      u *= 0.5; const du = (u - u1) * SR / Math.max(60, f) * 0.16; u1 = u; ti += (du - ti) * (0.13 + 0.62 * te * te); const w = this.white(); nz = w - 0.35 * nz;
      const x = (ti * sf * O[i] + nz * B[i] * 0.55 * (O[i] > 0.05 ? 0.3 + 0.9 * u * O[i] : 1)) * A[i]; let y = x;
      for (let j = 0; j < 5; j++) { const z = a[j] * y + b[j] * y1[j] + c[j] * y2[j]; y2[j] = y1[j]; y1[j] = z; y = z; }
      let m = 0; const nn = N[i]; if (nn > 0.001) for (let j = 5; j < 8; j++) { const z = a[j] * x + b[j] * y1[j] + c[j] * y2[j]; y2[j] = y1[j]; y1[j] = z; m += z * [1, 0.16, 0.05][j - 5]; }
      out[i] = y * (1 - nn) + m * nn;
    }
    return hp(out, 70 * Math.min(1, scale), 0.7);
  }
  // air alone through a mouth. inn: drawn in (brighter, swelling) or let out
  air(t, d, amp, inn, { vow = 'x', shake = 0, scale = 1, flow } = {}, to) { const e = flow || (inn ? [[0, 0], [d * 0.45, 0.6], [d * 0.82, 1], [d, 0]] : [[0, 0], [d * 0.13, 1], [d * 0.5, 0.5], [d, 0]]), f = (typeof vow === 'string' ? V[vow] : vow), k = inn ? 1.12 : 0.9, a = this.voice({ d, amp: e, voiced: 0, breath: 1, vow: [[0, f.map(x => x * (inn ? 0.92 : 1.08))], [d, f.map(x => x * k)]], scale }); const w = this.wander(d, 0.05), s = this.wander(d, 0.09); for (let i = 0; i < a.length; i++) a[i] *= (1 + 0.22 * w[i]) * (1 - shake * 0.5 + shake * 0.5 * Math.sin(TAU * 8.5 * i / SR + 2 * s[i])); return this.add(t, a, amp, to); }
  // soft answers from trunks and the far edge of the trees, for sounds that are always a long way off
  far(cut, wet = 0.5) { const d = this.o.slice(); lp(d, cut * 0.75, 0.5); for (let i = 0; i < 9; i++) { const t = this.r(0.04, 0.5), g = wet * this.r(0.12, 0.4) * Math.exp(-t * 2.6); this.add(t, lp(d.slice(), cut * this.r(0.35, 0.8), 0.5), g * (this.chance(0.5) ? 1 : -1)); } lp(this.o, cut, 0.5); }
}

// ---------------------------------------------------------------- what is underfoot
// One tread: the heel comes down, the weight rolls over the foot, the toe leaves. grit: crumbs as [count, low, high, shortest, longest, loudness]
function tread(k, { thud, pat, press, grit = [], toe = 0.5, roll = k.r(0.15, 0.22), t = 0.006, hard = 0.002 }) {
  if (thud) { k.thump(t, k.v(thud[0], 0.1), k.v(thud[1], 0.15), thud[2]); k.thump(t + roll, k.v(thud[0] * 1.25, 0.1), thud[1] * 0.7, thud[2] * toe * 0.55); }
  if (pat) { k.burst(t, hard, pat[2], pat[3], [['bp', k.v(pat[0], 0.15), pat[1]]]); k.burst(t + roll * k.r(0.85, 1), hard * 3, pat[2] * 1.4, pat[3] * toe * 0.6, [['bp', k.v(pat[0] * 1.3, 0.2), pat[1]]]); }
  if (press) for (const [f, q, a] of press) k.swish(t, roll + 0.16, k.v(f, 0.15), q, a * k.r(0.8, 1.2), [[0, 0], [k.r(0.012, 0.03), 1], [roll * 0.55, k.r(0.25, 0.5)], [roll * 0.95, k.r(0.4, 0.75)], [roll + 0.05, 0.3], [roll + 0.155, 0]], { grain: 0.008, deep: 1 });
  for (const [n, lo, hi, dl, dh, a] of grit) { const m = Math.round(k.v(n, 0.25)); k.crumbs(m, () => k.chance(0.56) ? t - 0.002 - Math.log(1 - k.rnd() * 0.985) * 0.034 : Math.max(t, t + roll + (k.rnd() + k.rnd() - 1) * 0.085), lo, hi, dl, dh, a); }
  return roll;
}
const twigs = (k, n, a, lo = 0.05, hi = 0.22) => { for (let i = 0; i < n; i++) k.snap(k.r(0.008, 0.2), k.lr(lo, hi), a * k.r(0.3, 1)); };
const water = (k, t, d, a, lo, hi, n) => { for (let i = 0; i < n; i++) { const f = k.lr(lo, hi); k.bubble(t + d * Math.pow(k.rnd(), 1.4), f, clamp(14 / f * k.r(0.6, 1.4), 0.006, 0.07), a * k.r(0.2, 1), k.r(0.1, 0.9)); } };
const plank = (k, t, f, a, dec = 0.13) => k.ring(t, [[f, dec, 1], [f * k.v(2.7, 0.03), dec * 0.6, 0.5], [f * k.v(5.2, 0.04), dec * 0.4, 0.26], [f * k.v(8.4, 0.05), dec * 0.24, 0.12]], a, k.r(1, 1.8));
const LOG = [[132, 0.8], [236, 1], [405, 0.8], [690, 0.45], [1180, 0.2]], TREE = [[178, 0.7], [310, 1], [545, 0.75], [880, 0.35], [1450, 0.12]], IRON = [[640, 0.7], [1130, 1], [1790, 0.8], [2650, 0.5], [3900, 0.2]];
const bellAt = (k, t, a, f = 1, dull = 1) => { const m = [[238, 0.09, 0.35], [596, 0.5, 0.9], [641, 0.42, 0.55], [1034, 0.36, 0.8], [1422, 0.27, 0.6], [1893, 0.2, 0.42], [2510, 0.13, 0.3], [3390, 0.08, 0.2], [4470, 0.05, 0.1]].map(([x, d, g], i) => [x * f, d * k.v(1, 0.15) * dull, g * k.r(i ? 0.55 : 0.9, 1.15)]); k.ring(t, m, a, 0.35); k.burst(t, 0.0004, 0.006, a * 0.35, [['bp', 2600 * f, 0.8]]); };
// the clapper is loose: it falls against the iron, bounces, and rattles to rest
const stroke = (k, t, a, f = 1, dull = 1) => { bellAt(k, t, a, f, dull); let x = t + k.r(0.045, 0.11), g = a * k.r(0.2, 0.5); for (let i = 0, n = k.ri(1, 4); i < n; i++) { bellAt(k, x, g, f, dull * 0.8); x += k.r(0.02, 0.06); g *= k.r(0.3, 0.65); } };
// speech with the words worn off: syllables with the rhythm and the falling tune of sentences, mouth always moving, closures between. Returns what voice() needs
function babble(k, d, { f = 110, fall = 0.8, rate = 5.2, range = 0.16, pause = 0.12 } = {}) {
  const f0 = [], amp = [[0, 0]], vow = [], nasal = [[0, 0]], hush = []; let t = 0.03, u = 0, len = k.r(1.1, 2.2);
  while (t < d - 0.2) {
    if (u > len) { const p = k.r(pause, pause * 5); amp.push([t + 0.04, 0], [t + p, 0]); t += p; u = 0; len = k.r(0.8, 2.4); continue; }
    const s = 1 / rate * k.r(0.65, 1.5), c = k.r(0.035, 0.07), hit = k.chance(0.36), a = (hit ? 1 : k.r(0.45, 0.7)) * (1 - 0.35 * u / len), p = f * (1 + range * (0.7 - 1.3 * u / len) + (hit ? range * 0.8 : 0) + k.r(-0.03, 0.03)), kind = k.rnd();
    amp.push([t, amp.at(-1)[1]], [t + c * 0.4, kind < 0.35 ? 0.02 : kind < 0.7 ? 0.35 * a : 0.15 * a]); if (kind >= 0.35 && kind < 0.7) nasal.push([t, 0], [t + c * 0.3, 1], [t + c * 0.8, 1], [t + c * 1.2, 0]); else if (kind > 0.78) hush.push([t, c * 1.4, a, k.pick([2600, 3400, 4600])]); else if (kind < 0.2) hush.push([t + c * 0.7, 0.018, a * 1.4, k.pick([1300, 2100, 3300])]);
    amp.push([t + c * 1.2, a], [t + s * 0.8, a * 0.75]); f0.push([t, p * 0.98], [t + s * 0.4, p * (hit ? 1.05 : 1)], [t + s * 0.9, p * 0.97]); vow.push([t + c * 0.2, k.pick(['x', 'y', 'e'])], [t + s * 0.45, k.pick(['a', 'ä', 'e', 'i', 'o', 'u', 'e', 'a'])]); t += s; u += s;
  }
  amp.push([t + 0.06, 0]); return { d, f0, amp, vow, nasal, hush, fall };
}
// crying lines. A lament goes down: high at the start of a breath, sinking by small uneven steps, breaking up into the head and falling back
function lament(k, d, top, { sob = 0.35, loud = 1 } = {}) {
  const f0 = [[0, top * 0.8], [0.13, top * 1.02]], amp = [[0, 0], [0.07, 0.5], [0.22, 1]], nasal = [[0, 0]], vow = [[0, 'u']], vib = [[0, 0.004], [0.4, 0.02]], rough = [[0, 0.05]], br = [[0, 0.35], [0.25, 0.1]]; let t = 0.22, p = 1; const steps = [1, 1.045, 0.975, 0.93, 0.95, 0.875, 0.85, 0.8, 0.82, 0.745, 0.7, 0.68]; let j = 0;
  while (t < d - 0.55) {
    const s = k.r(0.2, 0.46) * (j ? 1 : 1.7), q = (steps[Math.min(j, steps.length - 1)]) * k.r(0.985, 1.015), a = loud * (1 - 0.35 * t / d) * k.r(0.75, 1.05), z = Math.min(t + s, d - 0.5);
    if (j && k.chance(sob)) { const h = k.r(1.38, 1.62); f0.push([t, top * p], [t + 0.018, top * p * h], [t + 0.06, top * p * h * 0.97], [t + 0.08, top * q * 1.03]); amp.push([t, a * 0.6], [t + 0.02, a * 0.16], [t + 0.06, a * 0.3], [t + 0.1, a]); br.push([t, 0.12], [t + 0.03, 0.55], [t + 0.1, 0.12]); }          // the voice cracks over into the head
    else { f0.push([t, top * p], [t + 0.05, top * q * k.r(1.02, 1.07)], [t + 0.12, top * q]); if (j && k.chance(0.45)) { nasal.push([t - 0.03, 0], [t, 0.95], [t + 0.05, 0.95], [t + 0.085, 0]); amp.push([t, a * 0.4], [t + 0.05, a * 0.4], [t + 0.1, a]); } else amp.push([t, a * k.r(0.55, 0.9)], [t + 0.07, a]); }
    f0.push([z, top * q * 0.99]); amp.push([z, a * 0.86]); vow.push([t + 0.1, k.pick(['o', 'ö', 'u', 'a', 'e', 'y', 'o', 'a'])], [z, k.pick(['o', 'u', 'x', 'e'])]); vib.push([z, k.r(0.014, 0.034)]); rough.push([t, k.chance(0.35) ? k.r(0.25, 0.5) : 0.05], [z, 0.08]); p = q; t = z; j++;
  }
  f0.push([d - 0.3, top * p * 0.86], [d - 0.05, top * p * 0.6]); amp.push([d - 0.32, loud * 0.5], [d - 0.12, loud * 0.16], [d - 0.02, 0]); br.push([d - 0.55, 0.12], [d - 0.2, 0.8], [d, 1]); rough.push([d - 0.3, 0.5]); vow.push([d, 'x']);
  const a = k.voice({ d, f0, amp, vow, nasal, breath: br, tense: [[0, 0.45], [0.3, 0.78], [d * 0.6, 0.68], [d, 0.25]], vib: [k.r(5.2, 6.1), vib], rough, jit: 0.013, shim: 0.09, drift: 0.016 });
  const tr = k.wander(d, 0.05); for (let i = 0; i < a.length; i++) a[i] *= 1 + 0.13 * tr[i]; peak(a, 3000, 1, 7); return peak(a, 1450, 1.2, 3);
}
// one round of weeping, quiet: a run of sobs, a breath that shakes going in, and something between a moan and nothing. Returns its length
function weep(k, t, top, to) {
  const t0 = t; for (let i = 0, n = k.ri(3, 6); i < n; i++) { const d = k.lr(0.1, 0.3), a = (1 - i / n * 0.6) * k.r(0.45, 1), f = top * (1 - i * 0.035) * k.r(0.9, 1.12); k.add(t, k.voice({ d, f0: [[0, f * 0.9], [0.03, f * 1.16], [d, f * 0.8]], amp: [[0, 0], [0.018, a], [d * 0.5, a * 0.55], [d, 0]], breath: [[0, 0.9], [0.04, 0.35], [d, 0.9]], tense: 0.32, vow: [[0, 'x'], [d, k.pick(['o', 'u', 'x'])]], nasal: 0.3, rough: k.r(0, 0.4), jit: 0.02, shim: 0.12 }), 1, to); t += d + k.lr(0.035, 0.24); }
  t += k.r(0.08, 0.25); const d = k.r(0.55, 0.95); k.air(t, d, 0.42, true, { shake: 0.85 }, to); if (k.chance(0.6)) k.add(t + d * 0.55, k.voice({ d: 0.16, f0: [[0, top * 1.5], [0.16, top * 1.9]], amp: [[0, 0], [0.06, 0.22], [0.16, 0]], breath: 0.9, tense: 0.2, rough: 0.3 }), 1, to); t += d + k.r(0.05, 0.3);
  if (k.chance(0.75)) { const d = k.r(1.1, 2.3), f = top * k.r(0.82, 1), g = k.r(0.35, 0.6), m = k.voice({ d, f0: [[0, f * 0.86], [0.15, f * 1.06], [d * 0.5, f * k.r(0.94, 1)], [d * 0.8, f * 0.85], [d, f * 0.66]], amp: [[0, 0], [0.12, g], [d * 0.45, g * 0.8], [d * 0.85, g * 0.35], [d, 0]], breath: [[0, 0.5], [0.2, 0.22], [d * 0.7, 0.35], [d, 1]], tense: 0.3, nasal: [[0, 0.9], [d * 0.3, k.chance(0.5) ? 0.9 : 0.15], [d, 0.6]], vow: [[0, 'u'], [d * 0.5, 'o'], [d, 'x']], vib: [k.r(6.5, 8), 0.028], jit: 0.015, shim: 0.1 }); k.add(t, m, 1, to); t += d + k.r(0.1, 0.4); }
  if (k.chance(0.6)) { const d = k.r(0.09, 0.2); k.swish(t, d, [[0, 1700], [d, 3100]], 1.6, 0.5, [[0, 0], [d * 0.6, 1], [d, 0]], { type: 'white', deep: 0.5 }, to); t += d; } return t - t0;
}

// air snatched in with the mouth wide open; a hand's width from the microphone
const gulp = (k, t, d, L) => { const s = new Float32Array(Math.ceil((d + 0.1) * SR)); k.air(0, d, 1, true, { scale: 0.92, vow: 'a', flow: [[0, 0], [0.03, 0.8], [d * 0.7, 1], [d, 0]] }, s); k.add(0.02, k.voice({ d: d - 0.03, f0: [[0, 180], [d, 320]], amp: [[0, 0], [d * 0.4, 0.25], [d - 0.03, 0]], breath: 0.8, tense: 0.4, rough: 0.5, scale: 0.92 }), 1, s); k.add(t, s, level(s, L)); };
// something hits the camera: the plastic shell, the clip, the chest behind it
const struck = (k, t, a) => { k.thump(t, k.v(68), 0.13, 1.1 * a); k.ring(t, [[k.v(172), 0.07, 0.7], [k.v(405), 0.05, 0.6], [k.v(960), 0.03, 0.45], [k.v(2250), 0.015, 0.25]], 1.1 * a, 0.7); k.burst(t, 0.0004, 0.045, 1.6 * a, [['lp', 2600, 0.6]]); k.ring(t + k.r(0.012, 0.03), [[k.v(1420), 0.02, 0.4], [k.v(3100), 0.012, 0.25]], 0.6 * a, 0.2); };
// The recorder takes too much: flat tops, then its automatic level slams shut, and opens again over a second or two on hiss and a breath that shakes
const overload = (k, hot, shut, open) => { const o = k.o, n = o.length, D = n / SR; let top = 0; for (const v of o) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) { const x = o[i] / top * hot + 0.06; o[i] = clamp(x * 0.8, -0.86, 0.8) * 0.75 + Math.tanh(x) * 0.25; } const rest = new Float32Array(n); k.air(shut + 0.25, 0.8, 0.35, false, { shake: 0.8, scale: 0.92 }, rest); if (D - shut > 2.3) k.air(shut + 1.35, 0.7, 0.22, true, { shake: 0.8, scale: 0.92 }, rest); sum(rest, bp(k.noise(D, 'pink'), 1300, 0.4), 0.05);
  const e = curve([[0, 1], [shut - 0.12, 1], [shut, 0.05], [shut + 0.15, 0.05], [open, 0.32], [D - 0.6, 0.28], [D - 0.05, 0]], n), q = curve([[0, 0], [shut, 0.05], [open, 1], [D - 0.6, 0.8], [D - 0.05, 0]], n); for (let i = 0; i < n; i++) o[i] = o[i] * e[i] + rest[i] * q[i] * 0.45; };
const links = (k, t, a) => { const f = k.lr(1500, 2700); k.ring(t, [[f, 0.05, 0.6], [f * 1.47, 0.04, 0.45], [f * 2.3, 0.02, 0.2], [f * 0.36, 0.03, 0.35]], a, 0.2); k.burst(t, 0.0002, 0.004, a * 0.3, [['hp', 1800]]); };        // steel links
// heard down a painted concrete corridor: the top goes, the walls give it back a dozen times
const tunnel = (k, cut = 2600) => { const d = lp(k.o.slice(), cut * 0.7, 0.6); lp(k.o, cut, 0.6); for (let i = 0; i < 13; i++) { const t = 0.011 + 0.021 * i + k.r(0, 0.016); k.add(t, d, 0.42 * Math.exp(-t * 9) * (i % 2 ? -1 : 1)); } };

// ---------------------------------------------------------------- one-shots. d: seconds, n: variations, L: loudest 50 ms in dB, wet: how much echo
export const SHOTS = {
  // ---- your own feet (heard through the jacket)
  step_path: { d: 0.62, n: 8, L: -31, worn: true, f(k) {                                 // packed earth under a skin of spruce needles; now and then a root
    tread(k, { thud: [78, 0.075, 0.62], pat: [250, 0.7, 0.035, 0.75], hard: 0.0025, toe: 0.5, press: [[1150, 0.7, 0.16], [3000, 0.8, 0.1]], grit: [[130, 1700, 6500, 0.0008, 0.004, 0.2], [14, 900, 2600, 0.002, 0.007, 0.32]] });
    if (k.chance(0.22)) { const t = k.r(0.01, 0.05), f = k.r(170, 260); k.ring(t, [[f, 0.06, 0.5], [f * 2.3, 0.035, 0.3], [f * 4.1, 0.02, 0.14]], 0.8, 1.6); } if (k.chance(0.2)) twigs(k, 1, 0.3);
  } },
  step_forest: { d: 0.75, n: 9, L: -32, worn: true, f(k) {                               // moss gives without a sound, lingonberry stalks and old needles do not
    const roll = k.r(0.19, 0.27); tread(k, { roll, thud: [62, 0.1, 0.4], pat: [190, 0.6, 0.06, 0.5], hard: 0.007, toe: 0.4, press: [[480, 0.6, 0.55], [1500, 0.6, 0.42], [3600, 0.7, 0.24]], grit: [[240, 1500, 7000, 0.0007, 0.0035, 0.24], [30, 1000, 3200, 0.002, 0.008, 0.4]] });
    twigs(k, k.pick([0, 1, 1, 2, 3]), 0.55); k.swish(roll + 0.12, 0.22, k.v(2700), 0.7, 0.16, [[0, 0], [0.05, 1], [0.21, 0]]);        // the stalks close behind the boot
  } },
  step_gravel: { d: 0.6, n: 8, L: -31, worn: true, f(k) {
    const roll = tread(k, { thud: [84, 0.06, 0.5], pat: [420, 0.7, 0.03, 0.5], press: [[900, 0.6, 0.4], [2300, 0.6, 0.35]], grit: [[190, 1200, 5600, 0.0015, 0.007, 0.42], [34, 700, 2300, 0.004, 0.014, 0.55]], toe: 0.8 }); if (k.chance(0.4)) k.ring(roll + k.r(0.1, 0.2), [[k.lr(1300, 2600), 0.018, 0.5], [k.lr(3000, 5200), 0.012, 0.3]], 0.6, 0.2);   // one stone turns over
  } },
  step_bog: { d: 1.0, n: 8, L: -31, worn: true, f(k) {                                   // sphagnum: it takes the boot, and gives it back when it wants
    const up = k.r(0.34, 0.48); k.thump(0.008, k.v(58), 0.12, 0.42); k.swish(0.004, 0.36, [[0, 700], [0.12, 420], [0.36, 260]], 0.7, 1, [[0, 0], [0.03, 1], [0.14, 0.4], [0.35, 0]], { grain: 0.01 }); k.swish(0.01, 0.3, 1700, 0.7, 0.24, [[0, 0], [0.05, 1], [0.3, 0]], { grain: 0.007, deep: 1 });
    water(k, 0.02, 0.3, 0.3, 280, 1500, 26); water(k, up, 0.22, 0.34, 380, 2300, 20);
    const d = k.r(0.1, 0.17); k.swish(up - d * 0.6, d, [[0, 260], [d * 0.7, 760], [d, 1300]], 2.4, k.r(0.8, 1.6), [[0, 0], [d * 0.7, 0.8], [d * 0.9, 1], [d, 0]], { grain: 0.006 }); k.bubble(up + d * 0.4, k.r(230, 420), 0.05, 0.7, 1.4);                       // suction lets go
  } },
  step_board: { d: 0.85, n: 8, L: -27, worn: true, f(k) {                                // wet planks on sleepers, water under them
    const f = k.r(96, 128), roll = k.r(0.13, 0.19); k.thump(0.006, k.v(70), 0.1, 0.5); plank(k, 0.006, f, 0.9, 0.12); plank(k, 0.006 + k.r(0.012, 0.03), f * 1.31, 0.35, 0.08); plank(k, roll, f * 1.04, 0.42, 0.1); k.burst(0.005, 0.0015, 0.03, 0.7, [['bp', 900, 0.7]]);
    k.swish(0.01, roll + 0.12, 2100, 0.6, 0.16, [[0, 0], [0.03, 1], [roll, 0.5], [roll + 0.12, 0]]); k.swish(k.r(0.05, 0.1), 0.4, [[0, 420], [0.4, 240]], 0.9, 0.42, [[0, 0], [0.06, 1], [0.39, 0]], { grain: 0.03 }); water(k, 0.07, 0.42, 0.13, 300, 1300, 16);
    if (k.chance(0.3)) k.creak(0.08, k.r(0.2, 0.36), [[0, k.r(50, 80)], [0.3, k.r(70, 120)]], LOG, 0.28, { hiss: 0.05 });
  } },
  step_earth: { d: 0.5, n: 6, L: -32, worn: true, f(k) { tread(k, { thud: [86, 0.07, 0.7], pat: [300, 0.7, 0.03, 0.8], press: [[700, 0.6, 0.12]], grit: [[60, 1500, 5200, 0.0008, 0.004, 0.2]] }); } },
  // ---- the forest
  twig: { d: 0.4, n: 7, L: -30, wet: 1.6, f(k) { const s = k.lr(0.12, 0.45); k.snap(0.004, s, 1); if (k.chance(0.5)) k.snap(0.004 + k.r(0.006, 0.05), s * 0.6, k.r(0.2, 0.6)); k.crumbs(16, () => 0.01 + k.rnd() ** 2 * 0.16, 1500, 6000, 0.001, 0.004, 0.16); k.thump(0.004, 88, 0.06, 0.18); } },
  w_branch: { d: 1.0, n: 6, L: -22, carry: 0.5, hot: 3, wet: 1.5, f(k) { k.snap(0.012, k.r(0.8, 1.4), 1); let t = 0.012; for (let i = 0, n = k.ri(3, 8); i < n; i++) { t += k.r(0.008, 0.05); k.snap(t, k.lr(0.1, 0.7), k.r(0.15, 0.6)); } if (k.chance(0.6)) k.creak(0.004, 0.05, 260, TREE, 0.3); k.thump(0.014, 74, 0.1, 0.4); k.swish(0.1, 0.6, 1900, 0.5, 0.22, [[0, 0], [0.06, 1], [0.3, 0.3], [0.58, 0]]); k.crumbs(40, () => 0.05 + k.rnd() * 0.5, 1200, 5000, 0.001, 0.005, 0.14); } },
  bough: { d: 3.4, n: 4, L: -15, carry: 0.5, hot: 4, wet: 1.6, f(k) {                            // it groans, goes, comes down through the others and lands
    const g = k.r(0.3, 0.6); k.creak(0.01, g, [[0, 24], [g * 0.6, 60], [g, 190]], TREE, 0.45, { env: [[0, 0], [g * 0.5, 0.4], [g, 1]] }); let t = g; for (let i = 0, n = k.ri(9, 15); i < n; i++) { k.snap(t, k.lr(0.4, 2.6) * (i === 1 ? 1.6 : 1), i === 1 ? 1.5 : k.r(0.2, 0.9)); t += k.r(0.005, 0.03) * (1 + i * 0.3); } k.thump(g + 0.01, 58, 0.18, 0.9);
    k.swish(g + 0.15, 1.1, [[0, 2200], [1.1, 1200]], 0.45, 0.65, [[0, 0], [0.25, 0.6], [0.8, 1], [1.08, 0]], { grain: 0.03 }); for (let i = 0; i < 12; i++) k.snap(g + 0.25 + k.rnd() * 0.85, k.lr(0.1, 0.8), k.r(0.1, 0.45)); const h = g + k.r(1.15, 1.35); k.thump(h, 47, 0.26, 1.1); k.ring(h, [[92, 0.16, 0.6], [171, 0.1, 0.45], [330, 0.06, 0.2]], 1, 3); k.swish(h, 0.6, 1500, 0.5, 0.8, [[0, 1], [0.12, 0.5], [0.6, 0]], { grain: 0.02 }); k.crumbs(90, () => h + k.rnd() ** 1.7 * 0.9, 900, 5000, 0.001, 0.007, 0.22);
  } },
  trunk_knock: { d: 1.9, n: 5, L: -23, carry: 0.5, wet: 1.8, f(k) {                      // wood on wood, far in. A few of them sound counted
    let t = 0.005; const f = k.r(300, 410), n = k.pick([1, 2, 2, 3]), gap = k.r(0.36, 0.5); for (let i = 0; i < n; i++) { const p = f * k.r(0.985, 1.015), a = k.r(0.7, 1); k.ring(t, [[p * 0.5, 0.09, 0.55], [p, 0.12, 1], [p * 1.62, 0.07, 0.5], [p * 2.55, 0.045, 0.3], [p * 4.2, 0.02, 0.12]], a, 0.9); k.burst(t, 0.0006, 0.012, 0.35 * a, [['bp', 1400, 0.7]]); t += gap * k.r(0.95, 1.06); } k.far(2300, 0.5);
  } },
  tree_creak: { d: 4.2, n: 5, L: -28, carry: 0.5, wet: 1.5, f(k) {                       // a leaning spruce rubbing on its neighbour as the top moves
    let t = 0.02; const f = k.r(0.85, 1.2), body = TREE.map(([x, g]) => [x * f, g]); for (let i = 0, n = k.ri(1, 2); i < n; i++) { const d = k.r(0.9, 1.7), a = k.r(13, 30); k.creak(t, d, [[0, a], [d * 0.35, a * k.r(1.8, 3.2)], [d * 0.6, a * 1.4], [d, a * k.r(0.7, 2.2)]], body, i ? 0.6 : 1, { q: 17, jit: 0.2, soft: 0.5 }); if (k.chance(0.5)) { const s = k.r(210, 330), e = d * 0.5; k.creak(t + d * 0.2, e, [[0, s], [e, s * k.r(1.15, 1.5)]], [[s * 2, 0.6], [s * 3.1, 0.3]], 0.22, { jit: 0.05, q: 9, hiss: 0.02 }); } t += d + k.r(0.15, 0.6); }
  } },
  raven: { d: 1.9, n: 4, L: -21, carry: 0.5, wet: 1.7, f(k) {                            // two or three throaty croaks, woken
    let t = 0.01; const f = k.r(225, 290); for (let i = 0, n = k.ri(2, 3); i < n; i++) { const d = k.r(0.24, 0.36); k.add(t, drive(k.voice({ d, f0: [[0, f * 0.9], [d * 0.3, f * 1.1], [d, f * 0.84]], amp: [[0, 0], [0.02, 0.9], [d * 0.7, 1], [d, 0]], tense: 0.95, breath: 0.45, rough: 0.7, jit: 0.035, shim: 0.2, vow: [[0, [850, 1500, 2500, 3600]], [d * 0.4, [1050, 1750, 2700, 3700]], [d, [800, 1400, 2450, 3600]]], vib: [28, 0.05] }), 2.2), k.r(0.8, 1)); t += d + k.r(0.14, 0.24); }
  } },
  wings: { d: 2.8, n: 3, L: -19, wet: 1.1, f(k) {                            // a big bird that was sitting there all along
    let t = 0.03, dt = 0.062, a = 1; for (let i = 0; t < 2.3; i++) { const d = dt * 0.95; k.swish(t, d + 0.03, k.v(520, 0.2), 0.6, 2 * a, [[0, 0], [d * 0.3, 1], [d + 0.025, 0]], { grain: 0.006 }); k.swish(t + 0.008, d * 0.7, k.v(2500, 0.2), 0.7, 0.9 * a, [[0, 0], [d * 0.15, 1], [d * 0.7, 0]], { type: 'white', grain: 0.004 }); k.thump(t, k.v(82), 0.05, 0.75 * a, 0.3); if (i < 9) k.snap(t + k.rnd() * dt, k.lr(0.08, 0.5), k.r(0.1, 0.5)); t += dt * k.r(0.92, 1.1); dt = Math.min(0.098, dt * 1.02); a *= 0.935; } k.swish(0.01, 0.7, 1800, 0.5, 0.8, [[0, 0], [0.04, 1], [0.7, 0]], { grain: 0.02 });
  } },
  w_cone: { d: 1.3, n: 5, L: -30, wet: 1.2, f(k) { let t = 0.01; for (let i = 0, n = k.ri(1, 4); i < n; i++) { k.ring(t, [[k.r(500, 900), 0.02, 0.5], [k.r(1300, 2200), 0.012, 0.35]], k.r(0.3, 0.8), 0.7); k.swish(t, 0.1, 2600, 0.6, 0.12, [[0, 1], [0.1, 0]]); t += k.r(0.08, 0.24); } k.thump(t + 0.1, 118, 0.05, 0.7); k.burst(t + 0.1, 0.003, 0.04, 0.6, [['bp', 420, 0.7]]); k.crumbs(18, () => t + 0.1 + k.rnd() * 0.12, 1500, 5000, 0.001, 0.004, 0.2); } },
  brush: { d: 2.0, n: 6, L: -29, wet: 1.2, f(k) {                            // something goes through the bilberry: a few pushes, never quite a step
    let t = 0.02; for (let i = 0, n = k.ri(2, 4); i < n && t < 1.5; i++) { const d = k.r(0.22, 0.5), a = k.r(0.45, 1); k.swish(t, d, [[0, k.r(1400, 2200)], [d, k.r(2200, 3200)]], 0.55, a, [[0, 0], [d * 0.3, 1], [d * 0.55, 0.45], [d * 0.7, 0.7], [d, 0]], { grain: 0.016, deep: 1 }); k.crumbs(60, () => t + d * k.rnd(), 1200, 6000, 0.001, 0.004, 0.2 * a); if (k.chance(0.4)) k.snap(t + d * k.rnd(), k.lr(0.05, 0.25), 0.5 * a); t += d * k.r(0.7, 1.5); }
  } },
  brush_big: { d: 2.8, n: 5, L: -20, wet: 1.2, f(k) {                        // the same, by something that does not need to go round
    let t = 0.02; for (let i = 0, n = k.ri(3, 5); i < n && t < 2.1; i++) { const d = k.r(0.35, 0.7), a = k.r(0.6, 1); k.swish(t, d, [[0, 900], [d * 0.5, 1700], [d, 1200]], 0.4, 1.3 * a, [[0, 0], [d * 0.25, 1], [d * 0.6, 0.5], [d, 0]], { grain: 0.022, deep: 0.9 }); k.thump(t + d * 0.3, k.v(52), 0.15, 0.55 * a); k.crumbs(110, () => t + d * k.rnd(), 900, 5000, 0.001, 0.006, 0.26 * a); for (let j = 0, m = k.ri(1, 4); j < m; j++) k.snap(t + d * k.rnd(), k.lr(0.2, 1.3), k.r(0.25, 0.9) * a); t += d * k.r(0.55, 0.95); }
  } },
  step_soft: { d: 0.75, n: 8, L: -28, wet: 0.9, f(k) {                      // feet that are not in boots, for whoever is not you
    const roll = k.r(0.19, 0.26); tread(k, { roll, t: 0.012, thud: [66, 0.1, 0.85], pat: [230, 0.6, 0.05, 0.95], hard: 0.005, toe: 0.55, press: [[430, 0.6, 0.38], [1500, 0.6, 0.26], [3300, 0.7, 0.12]], grit: [[190, 1500, 6200, 0.0008, 0.004, 0.22], [22, 900, 2800, 0.002, 0.009, 0.4]] });
    k.swish(roll + 0.05, 0.24, [[0, 1300], [0.24, 2100]], 0.6, 0.2, [[0, 0], [0.06, 1], [0.13, 0.5], [0.235, 0]], { grain: 0.02 }); twigs(k, k.pick([0, 0, 1, 2]), 0.5);
  } },
  // You, running at you. The same treads as step_forest and step_path, the mouth open; after the last one nothing, not even a breath
  run_other: { d: 3.1, n: 4, L: -29, wet: 0.8, f(k, i) {
    const n = k.ri(8, 9), hits = []; let t = 0.05, gap = 0.345; for (let j = 0; j < n; j++) { hits.push(t); t += gap * k.r(0.94, 1.06); gap *= 0.985; } const end = hits.at(-1), up = x => 0.34 + 0.66 * (x / end) ** 1.5;
    hits.forEach((h, j) => { const root = k.chance(0.25), s = new Tape(`run${i}/${j}`, 0.75); SHOTS[root ? 'step_path' : 'step_forest'].f(s); if (root) s.ring(0.02, [[k.v(190), 0.07, 0.5], [k.v(430), 0.04, 0.3]], 0.9, 1.6); s.thump(0.006, k.v(68), 0.11, 0.75); shape(s.o, [[0, 1], [0.24, 0.85], [0.36, 0.2], [0.5, 0]]); k.add(h, s.o, level(s.o, -20) * up(h) * k.r(0.85, 1.05) * (j === n - 1 ? 1.25 : 1)); });
    let b = 0.1, inn = true; while (b < end - 0.12) { const d = Math.min(inn ? k.r(0.26, 0.31) : k.r(0.3, 0.36), end - b), s = new Float32Array(Math.ceil((d + 0.05) * SR)); k.air(0, d, 1, inn, { vow: inn ? 'x' : 'a', scale: 0.92, shake: 0.1 }, s); if (!inn && k.chance(0.6)) k.add(0, k.voice({ d: d * 0.7, f0: [[0, k.v(132)], [d * 0.7, 108]], amp: [[0, 0], [0.03, 0.3], [d * 0.7, 0]], breath: 0.7, tense: 0.25, rough: 0.35, scale: 0.9, vow: [[0, 'a']] }), 1, s); k.add(b, s, level(s, inn ? -27 : -25) * up(b)); b += d + 0.02; inn = !inn; }
    lp(k.o, 3000, 0.5);
  } },
  whistle: { d: 1.9, n: 3, L: -25, carry: 0.5, wet: 1.9, f(k, i) {                       // two notes between the teeth, the way you call a dog, or a person
    const [a, b] = i === 1 ? [1180, 1570] : [1490, 1180], z = k.v(1, 0.015), d = 1.5, da = k.r(0.34, 0.44), w = k.wander(d, 0.04), g = da + k.r(0.06, 0.1), F = curve([[0, a * z * 0.9], [0.06, a * z], [da, a * z * 0.995], [g, b * z * 1.02], [g + 0.06, b * z], [1.1, b * z * 0.99], [1.3, b * z * 0.93]], Math.ceil(d * SR)), vr = k.tone(d, 5.3); for (let j = 0; j < F.length; j++) F[j] *= 1 + 0.004 * w[j] + 0.006 * vr[j] * clamp((j / SR - 0.75) * 4);
    const E = [[0, 0], [0.05, 0.7], [da * 0.7, 1], [da, 0.6], [g, 0.25], [g + 0.09, 1], [0.95, 0.75], [1.25, 0.2], [1.42, 0]], s = k.tone(d, F), s2 = k.tone(d, F.map(x => x * 2.004)), n = bp(k.noise(d), F, 7); sum(s, s2, 0.025); mul(s, w, 1, 0.09); sum(s, n, 0.42); k.add(0.01, shape(s, E)); k.add(0.01, shape(bp(k.noise(d), 3100, 0.8), E), 0.035); k.far(3600, 0.35);
  } },
  hum_voice: { d: 9.6, n: 3, L: -29, carry: 0.5, wet: 1.7, f(k, i) {                     // a woman with her mouth closed, minding something small. The tune never comes home
    const R = [1, 1.122, 1.189, 1.335, 1.498, 1.587], M = [[[2, 0.95], [1, 0.5], [2, 0.5], [3, 1], [2, 0.5], [0, 1.5]], [[3, 0.95], [4, 0.5], [3, 0.5], [2, 1], [1, 0.5], [0, 1.1], [1, 0.9]], [[4, 0.95], [5, 0.5], [4, 0.5], [2, 1], [3, 0.5], [1, 1.9]]][i % 3], base = k.v(218, 0.004), f0 = [], amp = [], vib = [[0, 0.002]]; let t = 0.85; k.air(0.1, 0.6, 0.05, true);
    let p = R[M[0][0]]; for (const [m, l] of M) { const d = l * 1.18 * k.r(0.95, 1.07), q = R[m] * k.r(0.994, 1.004); f0.push([t, base * p], [t + 0.1, base * q * k.r(1, 1.012)], [t + d - 0.02, base * q * 0.997]); amp.push([t, 0.55], [t + 0.12, k.r(0.85, 1)], [t + d * 0.7, 0.85], [t + d - 0.03, 0.6]); vib.push([t + 0.1, 0.002], [t + d * 0.55, 0.004], [t + d - 0.03, 0.014]); p = q; t += d; }
    amp[0][1] = 0; amp.push([t + 0.28, 0]); f0.push([t + 0.3, base * p * 0.96]); const v = k.voice({ d: t + 0.35, f0, amp, vib: [5.1, vib], nasal: 1, tense: 0.36, breath: 0.3, vow: [[0, 'm']], jit: 0.012, shim: 0.08, drift: 0.008 }); k.add(0, v); k.add(0, bp(v.slice(), 1050, 1.2), 0.5);
  } },
  child_call: { d: 3.4, n: 4, L: -26, carry: 0.5, wet: 2, f(k, i) {                      // two syllables, the second lower, held: any child calling anybody in
    const f = k.r(425, 490), a = k.r(0.24, 0.32), b = k.r(0.75, 1.1), d = a + b + 0.2, q = i === 3 ? 1.12 : k.r(0.82, 0.86); const v = k.voice({ d, scale: 1.3, f0: [[0, f * 0.9], [0.07, f * 1.04], [a, f], [a + 0.09, f * q * 1.02], [a + b * 0.7, f * q], [d, f * q * 0.9]], amp: [[0, 0], [0.05, 0.9], [a * 0.8, 0.8], [a + 0.02, 0.3], [a + 0.1, 1], [a + b * 0.6, 0.8], [a + b, 0.12], [d, 0]], vow: [[0, k.pick(['ä', 'e', 'a'])], [a * 0.7, 'e'], [a + 0.1, k.pick(['i', 'o', 'u'])], [d, 'x']], nasal: [[a - 0.03, 0], [a + 0.01, 0.7], [a + 0.05, 0.7], [a + 0.1, 0]], tense: 0.62, breath: 0.16, vib: [5.8, [[0, 0.004], [a + 0.3, 0.006], [d, 0.016]]], jit: 0.012, shim: 0.07 });
    k.add(0.02, v); k.far(1900, 0.8);
  } },
  w_breath: { d: 3.4, n: 5, L: -33, wet: 0.3, f(k) {                         // somebody's, warm, at the back of the neck. Lips part first
    k.grain(0.03, 1900, 0.006, 0.1); k.grain(0.05, 1300, 0.008, 0.08); const a = k.r(0.75, 1.05); k.air(0.06, a, 0.75, true, { shake: 0.12 }); const t = a + k.r(0.3, 0.5), d = k.r(1.25, 1.6); k.air(t, d, 1.15, false, { vow: 'a', shake: 0.15 }); const b = lp(k.noise(d, 'brown'), 180, 0.7); k.add(t, shape(b, [[0, 0], [0.08, 0.5], [d * 0.5, 0.2], [d, 0]]));           // the push of air on the microphone itself
    if (k.chance(0.45)) k.add(t + 0.05, k.voice({ d: d * 0.6, f0: [[0, 165], [d * 0.6, 118]], amp: [[0, 0], [0.1, 0.12], [d * 0.6, 0]], breath: 0.8, tense: 0.1, vow: [[0, 'a']], rough: 0.4 })); for (let i = 0; i < 4; i++) k.bubble(t + d * k.r(0.5, 1), k.r(500, 1100), 0.012, 0.05);
  } },
  stone_drop: { d: 1.6, n: 4, L: -24, wet: 1.4, f(k) { let t = 0.004, a = 1, g = k.r(0.16, 0.26); const f = k.r(900, 1500); for (let i = 0, n = k.ri(3, 6); i < n && t < 1.4; i++) { k.ring(t, [[f * k.r(0.95, 1.1), 0.03, 0.8], [f * 2.32, 0.02, 0.5], [f * 3.9, 0.012, 0.3], [f * 0.31, 0.03, 0.4]], a, 0.25); k.burst(t, 0.0003, 0.008, 0.6 * a, [['bp', 3000, 0.7]]); t += g; g *= k.r(0.55, 0.8); a *= k.r(0.45, 0.7); } } },
  water_drip: { d: 0.7, n: 6, L: -30, wet: 1.9, f(k) { const t = 0.004, f = k.r(650, 1500); k.burst(t, 0.0002, 0.004, 0.35, [['hp', 2500]]); k.bubble(t + k.r(0.006, 0.02), f, k.r(0.025, 0.05), 1, k.r(0.25, 0.9)); if (k.chance(0.5)) k.bubble(t + k.r(0.05, 0.11), f * k.r(1.2, 1.7), 0.025, 0.4, 0.6); } },
  bog_bubble: { d: 1.5, n: 5, L: -30, wet: 0.9, f(k) { let t = 0.01; for (let i = 0, n = k.ri(2, 6); i < n; i++) { const f = k.lr(110, 330); k.bubble(t, f, k.r(0.05, 0.12), k.r(0.5, 1), k.r(0.6, 1.8)); k.bubble(t + 0.02, f * 2.4, 0.03, 0.2, 1); k.burst(t + 0.05, 0.002, 0.03, 0.12, [['bp', 1200, 0.8]]); t += k.r(0.05, 0.32); } } },
  splash: { d: 1.9, n: 4, L: -19, wet: 1.3, f(k) { k.thump(0.01, 72, 0.14, 0.9); k.swish(0.004, 0.5, [[0, 2600], [0.1, 1500], [0.5, 700]], 0.45, 1.9, [[0, 0], [0.012, 1], [0.1, 0.5], [0.5, 0]], { grain: 0.01 }); water(k, 0.03, 0.55, 0.45, 220, 1500, 50); k.crumbs(110, () => 0.2 + k.rnd() ** 1.5 * 1.1, 1400, 5500, 0.001, 0.005, 0.16); k.swish(0.3, 1.4, 480, 0.6, 0.5, [[0, 0], [0.2, 1], [0.6, 0.35], [0.8, 0.6], [1.4, 0]], { grain: 0.09 }); } },
  // ---- the car
  engine_die: { d: 6.2, n: 1, L: -19, wet: 0.8, f(k) {                       // it pulls, misses, pulls, and then there is nothing in it. After that the metal ticks
    const e = new Float32Array(Math.ceil(6.2 * SR)); let t = 0.03, i = 0; while (t < 3.3) { const u = clamp((t - 1) / 2.2), f = lerp(27, 7.5, u * u) * (t > 1.35 && t < 1.6 ? 1.25 : 1), miss = k.chance(0.06 + 0.45 * u), a = (miss ? 0.12 : k.r(0.75, 1)) * (1 - 0.35 * u) * [1, 0.86, 0.95, 0.82][i++ % 4]; k.thump(t, k.v(62, 0.05), 0.07, 0.5 * a, 0.5, e); k.burst(t, 0.002, 0.045, 1.3 * a, [['bp', 520, 0.45]], 'white', e); k.ring(t, [[118, 0.05, 0.5], [205, 0.045, 0.6], [398, 0.03, 0.5], [780, 0.02, 0.25]], 0.8 * a, 1, e); k.crumbs(5, () => t + k.rnd() * 0.03, 900, 3600, 0.002, 0.006, 0.2 * a, e); if (u > 0.4) k.ring(t + 0.01, [[k.v(840), 0.03, 0.12], [k.v(1560), 0.03, 0.09]], a, 0.5, e); t += 1 / f * k.r(0.95, 1.06); }
    k.add(0, e); const belt = k.tone(3.2, [[0, 610], [1, 600], [2.4, 330], [3.2, 90]], 'saw'); bp(belt, [[0, 1300], [3.2, 400]], 1.4); k.add(0.02, shape(belt, [[0, 0], [0.2, 0.09], [1.2, 0.07], [2, 0.16], [3.1, 0]])); k.thump(t + 0.03, 52, 0.26, 0.7); k.ring(t + 0.03, [[92, 0.2, 0.5], [160, 0.14, 0.4], [310, 0.08, 0.2], [720, 0.06, 0.1]], 1, 3);
    k.swish(t + 0.1, 1.3, [[0, 3800], [1.3, 2600]], 1, 0.12, [[0, 0], [0.1, 1], [1.3, 0]], { type: 'white', deep: 0.3 }); let x = t + 0.55, g = 0.22; while (x < 6) { k.ring(x, [[k.v(2350, 0.05), 0.03, 0.5], [k.v(4050, 0.05), 0.02, 0.4], [820, 0.02, 0.2]], k.r(0.12, 0.3), 0.15); x += g * k.r(0.7, 1.4); g *= 1.22; }
  } },
  car_door: { d: 1.0, n: 3, L: -17, wet: 1.4, f(k) { const t = 0.02; k.ring(t - 0.012, [[1700, 0.02, 0.3], [2900, 0.02, 0.2]], 0.5, 0.2); k.thump(t, k.v(61), 0.16, 1.1); k.ring(t, [[k.v(104), 0.15, 0.8], [k.v(187), 0.1, 0.5], [k.v(342), 0.07, 0.3], [k.v(910), 0.045, 0.12]], 1, 2); k.burst(t, 0.001, 0.06, 1.3, [['lp', 1500, 0.7]]); for (const q of [0.016, 0.034]) { k.ring(t + q, [[k.v(1230), 0.03, 0.3], [k.v(2420), 0.03, 0.26], [k.v(3700), 0.02, 0.14]], 0.8, 0.2); } for (let i = 0; i < 6; i++) k.ring(t + k.r(0.05, 0.28), [[k.r(700, 1900), 0.03, 0.1]], k.r(0.1, 0.5)); } },
  hazard_tick: { d: 0.2, n: 4, L: -31, wet: 0.4, f(k, i) { const f = i % 2 ? 0.84 : 1; k.ring(0.003, [[1180 * f, 0.014, 0.7], [2300 * f, 0.012, 0.6], [3900 * f, 0.008, 0.3], [330 * f, 0.025, 0.5]], k.v(1, 0.08), 0.2); k.burst(0.003, 0.0002, 0.003, 0.5, [['hp', 1500]]); k.ring(0.003 + k.r(0.004, 0.007), [[1500 * f, 0.01, 0.2]], 1, 0.2); } },
  radio_scan: { d: 5.2, n: 3, L: -28, wet: 0.4, f(k) {                       // turning the dial: hiss, a whistle that slides through nothing, half a word, half a tune
    const n = this.d - 0.1, h = bp(k.noise(n), 1900, 0.5), w = k.wander(n, 0.05), g = new Float32Array(h.length).fill(1), prog = []; let t = k.r(0.4, 0.7); while (t < n - 0.7) { const d = k.r(0.35, 0.9); prog.push([t, d, k.rnd()]); for (let i = Math.floor(t * SR); i < (t + d) * SR && i < g.length; i++) g[i] = 0.3; t += d + k.r(0.35, 0.8); }
    lp(g, 12, 0.7); mul(h, w, 0.75, 0.3); mul(h, g, 0, 0.42); k.add(0, h); for (const [a, d, q] of prog) { let s; if (q < 0.6) { const b = babble(k, d, { f: k.r(105, 190), rate: 5.8 }); s = k.voice({ ...b, scale: k.r(0.85, 1), tense: 0.7 }); } else { s = new Float32Array(Math.ceil(d * SR)); const r = k.r(190, 240); for (const m of k.pick([[1, 1.26, 1.5], [1, 1.19, 1.5], [1, 1.335, 1.68]])) sum(s, bp(k.tone(d, r * m, 'saw'), 900, 0.8), 0.16); } bp(s, 1300, 0.6); k.add(a, shape(s, [[0, 0], [0.05, 1], [d - 0.06, 0.9], [d, 0]]), 1.5); const f = k.r(1800, 3000); k.add(a - 0.16, shape(k.tone(0.3, [[0, f], [0.16, 260], [0.3, k.r(900, 1700)]]), [[0, 0], [0.05, 0.16], [0.2, 0.1], [0.3, 0]])); }
    for (let i = 0; i < 30; i++) k.burst(k.r(0, n), 0.0003, k.r(0.002, 0.012), k.r(0.1, 0.5), [['bp', k.r(900, 3500), 1]]); drive(lp(hp(k.o, 260), 3400), 1.4);
  } },
  radio_voice: { d: 5, n: 4, L: -28, wet: 0.4, f(k) {                        // a man reading something out, too far down to make out. It nearly comes clear
    const d = 4.7, b = babble(k, d, { f: k.r(98, 118), rate: k.r(4.4, 5.2), range: 0.13 }), v = k.voice({ ...b, scale: 0.86, tense: 0.6, breath: 0.12, jit: 0.007 }); for (const [t, l, a, f] of b.hush) k.burst(t, 0.006, l * 2, 0.35 * a, [['bp', f, 1]], 'white', v); drive(lp(hp(v, 300), 2700), 1.6); const w = k.wander(d, 0.5), z = k.wander(d, 0.06); for (let i = 0; i < v.length; i++) v[i] *= clamp(0.42 + 0.5 * w[i] + 0.12 * z[i], 0.05, 1); k.add(0.1, v, 1.3);
    const h = bp(k.noise(d + 0.2), 1700, 0.45); mul(h, k.wander(d + 0.2, 0.4), 0.7, 0.25); k.add(0, h, 0.46); const q = k.r(900, 1500); k.add(0, k.tone(d + 0.2, [[0, q], [1.6, q * 1.3], [3, q * 0.8], [d, q * 1.05]]), 0.028); for (let i = 0; i < 22; i++) k.burst(k.r(0, d), 0.0003, 0.006, k.r(0.1, 0.5), [['bp', k.r(900, 3000), 1]]); shape(k.o, [[0, 0], [0.12, 1], [d - 0.1, 1], [d + 0.2, 0]]);
  } },
  // ---- the cabin
  door_creak: { d: 3.4, n: 4, L: -26, wet: 1.2, f(k) { const d = k.r(1.7, 2.8), a = k.r(34, 60); k.creak(0.01, d, [[0, a], [d * 0.2, a * 2.1], [d * 0.45, a * 1.3], [d * 0.7, a * 3], [d * 0.9, a * 1.8], [d, a * 0.7]], [...LOG.slice(1).map(([f, g]) => [f, g * 0.7]), [980, 0.8], [1640, 0.5], [2550, 0.18]], 1, { q: 19, jit: 0.16, env: [[0, 0], [d * 0.1, 0.7], [d * 0.35, 0.3], [d * 0.6, 1], [d * 0.85, 0.5], [d, 0]] }); if (k.chance(0.6)) { const f = k.r(520, 700), e = d * 0.35; k.creak(d * 0.45, e, [[0, f], [e, f * 1.3]], [[f * 2, 1], [f * 3, 0.5]], 0.2, { jit: 0.04, q: 9, hiss: 0 }); } } },
  door_slam: { d: 1.7, n: 3, L: -12, wet: 1.5, f(k) { k.swish(0.003, 0.09, 500, 0.7, 0.5, [[0, 0], [0.085, 1], [0.09, 0]]); const t = 0.09; k.thump(t, k.v(50), 0.26, 1.3); k.ring(t, [[k.v(88), 0.22, 0.9], [k.v(151), 0.17, 0.7], [k.v(263), 0.11, 0.45], [k.v(520), 0.06, 0.2]], 1, 2); k.burst(t, 0.0008, 0.07, 2.4, [['lp', 1800, 0.6]]); k.ring(t + 0.012, [[1310, 0.09, 0.3], [2240, 0.07, 0.24], [3500, 0.05, 0.12]], 1, 0.2); let x = t + 0.05; for (let i = 0; i < 5; i++) { k.ring(x, [[k.v(1250), 0.04, 0.2], [k.v(2300), 0.03, 0.15]], 0.8 * 0.6 ** i, 0.2); x += k.r(0.03, 0.09); } k.crumbs(40, () => t + 0.05 + k.rnd() ** 1.5 * 1.1, 1400, 5000, 0.001, 0.005, 0.14); } },
  trap_creak: { d: 4.4, n: 3, L: -22, wet: 1.4, f(k) {                       // a heavy lid, lifted from under it
    const d = k.r(2.5, 3.1), a = k.r(17, 26); k.ring(0.01, [[88, 0.12, 0.3], [140, 0.09, 0.4], [330, 0.05, 0.25]], 0.5, 2); k.creak(0.12, d, [[0, a], [d * 0.3, a * 2.4], [d * 0.5, a * 1.5], [d * 0.8, a * 3.6], [d, a * 2]], [...LOG, [1650, 0.3]], 1, { q: 16, jit: 0.24, soft: 0.6, env: [[0, 0], [d * 0.12, 0.5], [d * 0.4, 0.8], [d * 0.55, 0.35], [d * 0.85, 1], [d, 0]] }); for (let i = 0; i < 5; i++) k.ring(0.2 + d * k.rnd(), [[k.v(1150), 0.1, 0.22], [k.v(1910), 0.08, 0.16], [k.v(3120), 0.05, 0.08]], k.r(0.2, 0.7), 0.2);
    k.crumbs(60, () => 0.2 + k.rnd() * d, 1300, 4600, 0.001, 0.005, 0.12); const t = d + 0.35; k.thump(t, 62, 0.16, 0.4); k.ring(t, [[96, 0.16, 0.4], [178, 0.12, 0.5], [340, 0.08, 0.4], [610, 0.05, 0.2]], 0.7, 1.4); k.ring(t + 0.03, [[1150, 0.1, 0.25], [1910, 0.08, 0.2]], 0.8, 0.2);
  } },
  chair_drag: { d: 1.7, n: 4, L: -21, wet: 1.2, f(k) { const d = k.r(0.6, 1.2), f = k.r(74, 118); k.creak(0.01, d, [[0, f * 0.7], [d * 0.2, f], [d * 0.7, f * 1.15], [d, f * 0.8]], [[190, 0.8], [330, 1], [560, 0.8], [940, 0.55], [1650, 0.28], [2700, 0.1]], 1, { jit: 0.07, q: 7, soft: 0.8, hiss: 0.25, env: [[0, 0], [d * 0.1, 0.8], [d * 0.5, 1], [d * 0.6, 0.35], [d * 0.7, 0.9], [d * 0.96, 0.7], [d, 0]] }); plank(k, d + 0.05, k.v(170), 0.5, 0.09); if (k.chance(0.6)) plank(k, d + 0.13, k.v(195), 0.25, 0.07); } },
  floor_step: { d: 1.5, n: 6, L: -22, wet: 1.3, f(k) {                       // the floor is your ceiling: weight, a board taking it, dust
    k.thump(0.008, k.v(58), 0.15, 0.6); k.ring(0.008, [[k.v(97), 0.12, 0.6], [k.v(172), 0.1, 0.7], [k.v(296), 0.08, 0.6], [k.v(470), 0.05, 0.35]], 1, 2.4); k.burst(0.008, 0.002, 0.03, 0.5, [['bp', 520, 0.7]]); const r = k.r(0.16, 0.26); k.thump(r, k.v(68), 0.1, 0.45); k.ring(r, [[k.v(150), 0.09, 0.4], [k.v(330), 0.05, 0.25]], 1, 3); if (k.chance(0.65)) k.creak(k.r(0.04, 0.2), k.r(0.3, 0.7), [[0, k.r(22, 40)], [0.4, k.r(36, 90)]], LOG, 0.42, { q: 15 }); lp(k.o, 1100, 0.6); k.crumbs(26, () => 0.05 + k.rnd() ** 1.3 * 0.9, 1800, 5200, 0.001, 0.004, 0.09);
  } },
  bell: { d: 1.3, n: 6, L: -20, carry: 0.5, wet: 1.5, f(k) { stroke(k, 0.004, 1, k.v(1, 0.012)); } },
  bell_far: { d: 3.6, n: 5, L: -27, carry: 0.5, wet: 2, f(k) { let t = 0.01; const f = k.v(1, 0.01); for (let i = 0, n = k.pick([1, 2, 2, 3]); i < n; i++) { stroke(k, t, k.r(0.5, 1), f, 1.1); t += k.r(0.5, 1.15); } k.far(1700, 0.6); } },
  mask_rattle: { d: 0.9, n: 4, L: -28, f(k) { for (let i = 0, n = k.ri(4, 8), t = 0.005; i < n; i++) { const a = k.r(0.3, 1), f = k.r(420, 760); k.ring(t, [[f, 0.03, 0.8], [f * 2.2, 0.022, 0.6], [f * 3.9, 0.014, 0.35]], a, 0.6); k.crumbs(10, () => t + k.rnd() * 0.03, 1500, 5000, 0.001, 0.004, 0.2 * a); t += k.r(0.03, 0.11); } k.swish(0.01, 0.5, 1700, 0.7, 0.14, [[0, 0], [0.1, 1], [0.5, 0]]); } },           // bark on bark, dry
  cloth_wet: { d: 1.2, n: 4, L: -30, wet: 0.9, f(k) { const d = k.r(0.4, 0.8); k.swish(0.01, d, [[0, 700], [d, 460]], 0.7, 1, [[0, 0], [d * 0.2, 1], [d * 0.5, 0.4], [d * 0.7, 0.8], [d, 0]], { grain: 0.03 }); k.burst(0.05 + d * 0.3, 0.006, 0.07, 1.1, [['bp', 380, 0.8]]); water(k, 0.05, d, 0.2, 350, 1700, 14); for (let i = 0; i < 3; i++) k.bubble(d + k.r(0.05, 0.4), k.r(700, 1500), 0.03, 0.3, 0.5); } },
  clock_tick_slow: { d: 0.5, n: 4, L: -32, wet: 1.4, f(k, i) { const f = i % 2 ? 0.85 : 1; k.burst(0.003, 0.0004, 0.007, 0.7, [['bp', 2100 * f, 0.8]]); k.ring(0.003, [[290 * f, 0.09, 0.6], [560 * f, 0.07, 0.5], [1240 * f, 0.04, 0.3], [2700 * f, 0.02, 0.15]], 1, 0.4); k.ring(0.034, [[610 * f, 0.05, 0.2], [1500 * f, 0.02, 0.1]], 1, 0.4); } },
  // ---- below
  relay: { d: 0.45, n: 4, L: -23, wet: 1.4, f(k) { const f = k.v(1); k.ring(0.004, [[210 * f, 0.05, 0.6], [830 * f, 0.03, 0.6], [1950 * f, 0.022, 0.5], [3600 * f, 0.014, 0.3]], 1, 0.25); k.burst(0.004, 0.0003, 0.006, 1, [['hp', 900]]); k.ring(0.004 + k.r(0.007, 0.013), [[1700 * f, 0.02, 0.4], [3100 * f, 0.012, 0.2]], 0.7, 0.2); k.ring(0.004, [[430 * f, 0.18, 0.12], [712 * f, 0.15, 0.08]], 1, 0.4); } },                       // a big contactor in a steel cabinet
  gate_stop: { d: 3.4, n: 3, L: -17, carry: 0.6, wet: 1.4, f(k) {            // the winch lets go of its breath, the grille drops on its stop, the slack chain swings out
    const t = 0.24; const m = k.tone(0.5, [[0, 118], [0.24, 92], [0.5, 24]], 'saw'); bp(m, [[0, 640], [0.5, 220]], 1.1); k.add(0, shape(m, [[0, 0.5], [0.22, 0.4], [0.5, 0]])); k.thump(t, 58, 0.24, 1.1); k.ring(t, [[k.v(131), 0.3, 0.7], [k.v(263), 0.42, 0.6], [k.v(547), 0.34, 0.45], [k.v(1060), 0.22, 0.3], [k.v(1910), 0.12, 0.16]], 1, 0.8); k.burst(t, 0.0006, 0.04, 1.4, [['lp', 3200, 0.6]]);
    for (let i = 0; i < 9; i++) k.ring(t + k.r(0.03, 0.4), [[k.v(780, 0.2), 0.08, 0.25], [k.v(1740, 0.2), 0.05, 0.2]], 0.5 * (1 - i / 10), 0.3); let x = t + 0.3, a = 0.55; while (x < 2.9) { for (let j = 0, n = k.ri(2, 5); j < n; j++) links(k, x + j * k.r(0.012, 0.035), a * k.r(0.4, 1)); x += k.r(0.36, 0.42); a *= 0.62; } tunnel(k);
  } },
  buzzer: { d: 1.9, n: 1, L: -17, wet: 1.2, f(k) { const d = 1.5, a = k.tone(d, [[0, 92], [0.05, 100], [d, 100]], 'saw'), s = new Float32Array(a.length); for (const [f, q, g] of [[310, 5, 1], [820, 6, 1], [1540, 6, 0.7], [2600, 5, 0.35]]) sum(s, bp(a.slice(), f, q), g); mul(s, k.wander(d, 0.012), 0.85, 0.15); k.add(0.004, shape(drive(s, 2), [[0, 0], [0.008, 1], [d - 0.02, 0.95], [d, 0]])); k.ring(d + 0.005, [[310, 0.12, 0.3], [820, 0.08, 0.2]], 1, 0.4); } },
  pen_open: { d: 4.2, n: 3, L: -19, wet: 1.4, f(k) {                         // bolt, seal letting go, two hundred kilos of glass on a rail
    k.thump(0.01, 66, 0.14, 1); k.ring(0.01, [[182, 0.14, 0.6], [433, 0.16, 0.5], [907, 0.12, 0.35], [1720, 0.08, 0.2]], 1, 0.8); k.burst(0.01, 0.0008, 0.03, 1.2, [['bp', 1300, 0.6]]); k.swish(0.13, 0.75, [[0, 3400], [0.7, 1900]], 0.8, 0.6, [[0, 0], [0.03, 1], [0.25, 0.4], [0.75, 0]], { type: 'white', deep: 0.3, grain: 0.05 });
    const d = 2.4, t = 0.55; k.swish(t, d, 170, 0.8, 1.1, [[0, 0], [0.3, 0.8], [d * 0.8, 1], [d, 0]], { grain: 0.06, type: 'brown' }); k.add(t, shape(bp(k.tone(d, [[0, 38], [0.4, 88], [d * 0.8, 96], [d, 50]], 'saw'), 260, 1.2), [[0, 0], [0.3, 0.32], [d * 0.8, 0.3], [d, 0]])); for (let x = t + 0.15; x < t + d - 0.1; x += k.r(0.09, 0.2)) k.ring(x, [[k.v(640), 0.05, 0.2], [k.v(1480), 0.04, 0.12]], k.r(0.1, 0.5), 0.3); if (k.chance(0.7)) k.creak(t + 0.6, 0.5, [[0, 680], [0.5, 790]], [[1370, 1], [2050, 0.5]], 0.1, { jit: 0.03, q: 10, hiss: 0 });
    const e = t + d + 0.02; k.thump(e, 57, 0.2, 1); k.ring(e, [[121, 0.2, 0.7], [342, 0.25, 0.4], [760, 0.2, 0.25], [1240, 0.12, 0.12]], 1, 1.2);
  } },
  lever: { d: 1.7, n: 1, L: -17, wet: 1.5, f(k) { k.creak(0.01, 0.42, [[0, 60], [0.42, 170]], IRON, 0.5, { jit: 0.15, env: [[0, 0], [0.1, 0.5], [0.4, 1], [0.42, 0]] }); const t = 0.45; k.thump(t, 56, 0.24, 1.2); k.ring(t, [[134, 0.22, 0.8], [287, 0.3, 0.55], [518, 0.34, 0.45], [1105, 0.22, 0.3], [2130, 0.12, 0.16]], 1, 0.7); k.burst(t, 0.0005, 0.03, 1.9, [['lp', 3500, 0.6]]); k.ring(t + 0.06, [[287, 0.2, 0.3], [930, 0.12, 0.2]], 0.8, 0.5); k.thump(t + 0.26, 48, 0.3, 0.5); } },
  phone: { d: 2.7, n: 2, L: -18, wet: 1.4, f(k) {                            // an old desk telephone: one clapper between two small steel gongs
    let s = 0; for (let t = 0.004; t < 1.15; t += 1 / 24.6 * k.r(0.985, 1.015)) { const f = s++ % 2 ? 1215 : 1022, a = k.r(0.85, 1); k.ring(t, [[f, 0.75, 0.6], [f * 1.006, 0.6, 0.3], [f * 2.71, 0.4, 0.4], [f * 4.05, 0.16, 0.22], [240, 0.03, 0.2]], 0.35 * a, 0.18); k.burst(t, 0.0003, 0.005, 0.18, [['bp', 2600, 0.8]]); }
  } },
  tannoy: { d: 4.4, n: 4, L: -25, wet: 1.5, f(k, i) {                        // the line opens. Somebody is there. The line closes
    const d = k.r(2.6, 3.6), t = 0.05, on = [[0, 0], [0.004, 1], [d, 1], [d + 0.004, 0]], S = new Float32Array(Math.ceil((d + 0.01) * SR)); sum(S, lp(k.noise(d + 0.01, 'pink'), 2600, 0.5), 0.16); for (const [f, g] of [[100, 0.05], [200, 0.045], [300, 0.05], [500, 0.02], [700, 0.013]]) sum(S, k.tone(d + 0.01, f), g);
    if (i % 4 !== 1) { k.air(k.r(0.4, 0.7), 0.7, 0.2, true, { scale: 0.88 }, S); if (i % 4 === 0) k.air(1.5, 0.9, 0.22, false, { scale: 0.88 }, S); } if (i % 4 === 2) { const b = babble(k, 0.9, { f: 105, rate: 4 }); k.add(d - 1.05, k.voice({ ...b, scale: 0.86, tense: 0.45 }), 0.55, S); } if (i % 4 === 3) k.add(0.9, shape(k.tone(d - 1.2, [[0, 1160], [d - 1.2, 1175]]), [[0, 0], [d * 0.4, 0.12], [d - 1.25, 0.2], [d - 1.2, 0]]), 1, S);
    k.add(t, shape(S, on)); for (const [x, a] of [[t, 1], [t + d, 0.8]]) { k.burst(x, 0.0002, 0.006, 0.55 * a, [['bp', 1500, 0.6]]); k.thump(x, 170, 0.05, 0.5 * a); } const m = k.o.slice(); hp(m, 330, 0.8); peak(m, 1150, 1.4, 9); peak(m, 2300, 2, 5); lp(m, 3600, 0.7); drive(m, 1.7); k.o.set(m);      // a re-entrant horn behind bark
  } },
  steel_lid: { d: 3.6, n: 2, L: -14, wet: 1.8, f(k) { k.creak(0.01, 0.7, [[0, 40], [0.7, 130]], IRON, 0.3, { env: [[0, 0], [0.3, 0.6], [0.68, 1], [0.7, 0]] }); const t = 0.72; k.thump(t, 44, 0.35, 1.3); k.ring(t, [[k.v(83), 0.6, 0.7], [k.v(147), 1.1, 0.6], [k.v(231), 1.3, 0.5], [k.v(388), 1, 0.4], [k.v(612), 0.8, 0.3], [k.v(1040), 0.5, 0.2], [k.v(1830), 0.25, 0.12]], 1, 0.9); k.burst(t, 0.0006, 0.05, 2.2, [['lp', 2600, 0.6]]); for (const [q, a] of [[0.11, 0.35], [0.18, 0.18], [0.23, 0.1]]) k.ring(t + q, [[147, 0.6, 0.5], [388, 0.6, 0.5], [1040, 0.3, 0.3]], a, 0.6); } },
  ladder: { d: 0.8, n: 5, L: -25, wet: 1.5, f(k) { const f = k.v(1, 0.06); k.thump(0.006, 92, 0.06, 0.6); k.ring(0.006, [[312 * f, 0.22, 0.5], [874 * f, 0.26, 0.5], [1690 * f, 0.18, 0.3], [2790 * f, 0.1, 0.15]], 0.8, 0.9); k.burst(0.006, 0.002, 0.03, 0.8, [['bp', 700, 0.7]]); k.swish(0.05, 0.25, 1500, 0.7, 0.2, [[0, 0], [0.05, 1], [0.25, 0]]); } },
  zap: { d: 1.3, n: 4, L: -16, hot: 4, wet: 1.5, f(k) { let t = 0.003; for (let i = 0, n = k.ri(6, 14); i < n; i++) { const a = i ? k.r(0.2, 0.8) : 1.3; k.burst(t, 0.0001, k.r(0.002, 0.01), 3 * a, [['hp', k.r(700, 1800)]]); k.ring(t, [[k.v(210), 0.03, 0.4]], a, 0.2); t += k.pick([0.01, 0.01, 0.02]) * k.r(0.97, 1.03); } const b = k.tone(t + 0.1, 100, 'saw'); hp(b, 900); k.add(0.003, shape(b, [[0, 0.7], [t, 0.4], [t + 0.09, 0]]), 1.2); for (const f of [523, 871]) k.ring(0.003, [[f * k.v(1), 0.5, 0.09]], 1, 0.3); } },
  // ---- guest
  guest_bells: { d: 1.5, n: 6, L: -28, wet: 1.4, f(k) {                      // four small brass bells on a rope, half buried in fleece
    const B = [2140, 2470, 2890, 3310]; let t = 0.01; for (let i = 0, n = k.ri(4, 9); i < n && t < 1; i++) { const f = k.pick(B) * k.r(0.997, 1.003), a = k.r(0.2, 1) * (1 - t * 0.6), m = k.r(0.35, 1); k.ring(t, [[f, 0.32 * m, 0.7], [f * 1.013, 0.26 * m, 0.4], [f * 1.68, 0.17 * m, 0.4], [f * 2.32, 0.09 * m, 0.2]], a, 0.18); for (let j = 0, x = t; j < 3; j++) { x += k.r(0.008, 0.03); k.ring(x, [[f, 0.12 * m, 0.4], [f * 1.68, 0.06, 0.2]], a * 0.25, 0.15); } t += k.lr(0.03, 0.26); } k.swish(0.005, 0.5, 620, 0.6, 0.3, [[0, 0], [0.12, 1], [0.5, 0]], { grain: 0.03 });
  } },
  guest_breath: { d: 3.2, n: 4, L: -29, wet: 0.8, f(k) {                     // drawn and let out behind birch bark: a small hard room round the mouth
    const a = k.r(0.9, 1.2), t = a + k.r(0.12, 0.3), d = k.r(1.2, 1.5); k.air(0.02, a, 0.8, true, { scale: 0.8 }); k.air(t, d, 1.2, false, { scale: 0.8, vow: 'o' }); const s = k.o.slice(); k.o.fill(0); for (const [f, q, g] of [[330, 5, 1], [790, 6, 0.9], [1480, 7, 0.5]]) sum(k.o, bp(s.slice(), f, q), g); sum(k.o, lp(s, 1500, 0.6), 0.35); const w = k.voice({ d, f0: [[0, 74], [d, 58]], amp: [[0, 0], [0.2, 0.28], [d, 0]], breath: 0.5, tense: 0.3, scale: 0.75, rough: 0.6, vow: [[0, 'o']] }); k.add(t, w); for (let i = 0; i < 5; i++) k.grain(t + d * k.rnd() * 0.5, k.r(800, 1700), 0.01, 0.06);        // the bark ticks where it touches
  } },
  guest_step: { d: 0.95, n: 6, L: -25, wet: 1.1, f(k) { const r = tread(k, { roll: k.r(0.2, 0.28), t: 0.01, thud: [54, 0.14, 0.95], pat: [170, 0.6, 0.06, 0.7], hard: 0.007, press: [[420, 0.6, 0.6], [1600, 0.6, 0.35]], grit: [[170, 1300, 5000, 0.001, 0.005, 0.26]], toe: 0.6 }); twigs(k, k.ri(0, 3), 0.6, 0.1, 0.6); k.swish(r, 0.4, 560, 0.6, 0.4, [[0, 0], [0.12, 1], [0.4, 0]], { grain: 0.035 }); } },
  // ---- the night answers (all of these a little dulled: they are never close)
  stone_kick: { d: 1.9, n: 3, L: -25, carry: 0.6, wet: 1.3, f(k) {           // a toe finds a stone. It skips along the hard path, rolls out into the needles and lies still
    const f = k.r(980, 1420), hit = (t, a) => { const q = k.r(0.94, 1.1); k.ring(t, [[f * q, 0.024, 0.8], [f * q * 2.32, 0.015, 0.45], [f * q * 0.33, 0.035, 0.5]], a, 0.35); k.burst(t, 0.0005, 0.012, 0.5 * a, [['bp', 2100, 0.7]]); k.thump(t, 120, 0.03, 0.25 * a); };
    k.thump(0.006, 96, 0.07, 0.9); k.burst(0.004, 0.002, 0.05, 0.8, [['lp', 700, 0.6]]); k.swish(0.004, 0.16, 1300, 0.6, 0.5, [[0, 0], [0.02, 1], [0.16, 0]]); hit(0.012, 1); let t = k.r(0.15, 0.24), a = 0.62, g = k.r(0.17, 0.25); while (g > 0.03 && t < 1.1) { hit(t, a * k.r(0.6, 1.15)); t += g; g *= k.r(0.6, 0.86); a *= k.r(0.62, 0.88); }
    k.swish(t - 0.03, 0.42, 1500, 0.6, 0.3, [[0, 0], [0.05, 1], [0.2, 0.4], [0.42, 0]], { grain: 0.02 }); k.crumbs(26, () => t + k.rnd() ** 1.6 * 0.4, 1200, 4200, 0.001, 0.005, 0.24); lp(k.o, 4200, 0.5);
  } },
  keys_jingle: { d: 1.0, n: 3, L: -25, carry: 0.6, wet: 0.45, f(k) {         // three flat keys and a car key on a ring, lifted once in a closing hand
    const K = [2540, 3080, 3620, 4390].map(f => k.v(f, 0.03)); let t = 0.008; for (let i = 0, n = k.ri(7, 10); i < n && t < 0.52; i++) { const f = K[i % 4], a = (i ? k.r(0.3, 0.9) : 1) * (1 - t); k.ring(t, [[f, k.r(0.05, 0.12), 0.6], [f * 1.51, 0.07, 0.35], [f * 0.43, 0.03, 0.3], [f * 2.17, 0.03, 0.14]], a, 0.2); k.burst(t, 0.0003, 0.004, 0.25 * a, [['bp', 3200, 0.7]]); t += k.lr(0.016, 0.13); }
    k.swish(t - 0.03, 0.16, 760, 0.7, 0.28, [[0, 0], [0.03, 1], [0.16, 0]]); k.burst(t, 0.003, 0.03, 0.35, [['lp', 1100, 0.6]]); lp(k.o, 4800, 0.5);      // and the hand is shut
  } },
  gate_swing: { d: 1.0, n: 2, L: -29, carry: 0.6, wet: 1.3, f(k) {          // before it: the hinge complains, faster and faster. 0.8 s
    k.creak(0.01, 0.76, [[0, 38], [0.35, 70], [0.75, 210]], IRON, 1, { env: [[0, 0], [0.2, 0.5], [0.68, 1], [0.76, 0]] }); k.swish(0.25, 0.53, 420, 0.6, 0.7, [[0, 0], [0.48, 1], [0.53, 0]]); lp(k.o, 3900, 0.5);
  } },
  gate_fall: { d: 2.9, n: 2, L: -17, carry: 0.5, wet: 1.5, f(k) {            // a frame of steel tube with wires in it falls on its post, jumps, and the latch drops. The blow is at the very start
    const t = 0.006, shut = (x, a) => { k.thump(x, k.v(70), 0.16, 1.1 * a); k.ring(x, [[k.v(104), 0.5, 0.6], [k.v(187), 0.9, 0.6], [k.v(312), 1, 0.5], [k.v(498), 0.8, 0.42], [k.v(806), 0.5, 0.3], [k.v(1290), 0.3, 0.2], [k.v(2240), 0.12, 0.12]], a, 0.7); k.burst(x, 0.0005, 0.03, 1.5 * a, [['lp', 2600, 0.6]]); for (let i = 0; i < 8; i++) { const f = k.lr(150, 420); k.ring(x + k.r(0, 0.03), [[f, 1.5, 0.05], [f * 2.01, 1, 0.035], [f * 3.03, 0.6, 0.02]], a, 0.6); } };
    shut(t, 1); shut(t + k.r(0.21, 0.27), 0.3); shut(t + k.r(0.36, 0.42), 0.11); const e = t + k.r(0.62, 0.72); k.ring(e, [[730, 0.05, 0.6], [1610, 0.04, 0.5], [2870, 0.02, 0.25]], 0.45, 0.3); k.thump(e, 140, 0.04, 0.3); lp(k.o, 3900, 0.5);
  } },
  lid_stuck: { d: 3.0, n: 2, L: -18, wet: 1.1, f(k) {                        // both hands under a steel lid. It gives a finger's width, and no more. Again. Something holds it
    let t = 0.01; for (const [d, a] of [[0.75, 0.8], [1, 1]]) { k.burst(t, 0.003, 0.05, 0.7, [['lp', 900, 0.6]]); k.swish(t, d, 640, 0.6, 0.22, [[0, 0], [0.05, 1], [d * 0.8, 0.7], [d, 0]], { grain: 0.03 }); k.creak(t + 0.06, d - 0.1, [[0, 30], [d * 0.5, 74], [d - 0.1, 44]], [[196, 1], [418, 0.9], [835, 0.6], [1490, 0.3]], 0.3 * a, { env: [[0, 0], [0.12, 0.5], [d * 0.6, 1], [d - 0.12, 0.3], [d - 0.1, 0]] });
      const e = t + d; k.thump(e, 57, 0.18, 0.9 * a); k.ring(e, [[k.v(83), 0.22, 0.6], [k.v(147), 0.26, 0.5], [k.v(231), 0.2, 0.4], [k.v(388), 0.14, 0.3], [k.v(1040), 0.05, 0.14]], 0.9 * a, 1.4); k.burst(e, 0.001, 0.03, 0.8 * a, [['lp', 1500, 0.6]]); t = e + k.r(0.24, 0.34); }
    k.crumbs(30, () => t - 0.3 + k.rnd() ** 1.5 * 0.7, 1400, 4600, 0.001, 0.005, 0.12); lp(k.o, 4200, 0.5);                                            // rust comes down
  } },
  lid_above: { d: 5.2, n: 2, L: -16, carry: 0.5, wet: 1.8, f(k) {            // from beneath: a weight is set down on the plate, and another. It shifts. One long scrape. Then it is lifted off
    const on = (t, a) => { k.thump(t, k.v(49), 0.28, 0.75 * a); k.ring(t, [[k.v(83), 0.35, 0.45], [k.v(147), 0.55, 0.7], [k.v(231), 0.55, 0.75], [k.v(388), 0.4, 0.55], [k.v(612), 0.25, 0.35], [k.v(1040), 0.12, 0.16]], a, 2.2); k.creak(t + 0.1, 0.4, [[0, 26], [0.4, 14]], [[131, 1], [262, 0.8], [505, 0.4]], 0.16 * a, { soft: 1.4 }); };
    on(0.02, 0.8); on(k.r(0.72, 0.9), 1); const s = k.r(2, 2.25), d = k.r(0.9, 1.15); k.swish(s, d, [[0, 520], [d, 830]], 1.1, 0.55, [[0, 0], [0.08, 0.7], [d * 0.7, 1], [d, 0]], { grain: 0.012, deep: 1.2 }); k.creak(s, d, [[0, 52], [d, 88]], [[388, 1], [612, 0.9], [1040, 0.7]], 0.12, { jit: 0.35 }); const e = s + d + k.r(0.5, 0.7);
    k.thump(e, 50, 0.2, 0.6); k.ring(e, [[83, 0.4, 0.6], [147, 0.5, 0.5], [231, 0.4, 0.3]], 0.55, 4); lp(k.o, 1700, 0.5); tunnel(k, 2100);
  } },
  phone_steps: { d: 5.6, n: 1, L: -24, wet: 0.9, f(k) {                      // the line is open, and at the other end somebody in your boots comes down a concrete corridor. They stop at the receiver
    const D = 5.1, S = new Float32Array(k.o.length), R = new Float32Array(k.o.length); let t = 0.45; for (let i = 0; i < 7; i++) { const a = 0.24 + 0.76 * (i / 6) ** 1.5; for (const [x, b] of [[0, 1], [k.r(0.07, 0.1), 0.55]]) { k.thump(t + x, k.v(88), 0.07, 0.7 * a * b, 0.7, S); k.burst(t + x, 0.001, 0.045, 1.9 * a * b * k.r(0.75, 1.2), [['lp', k.v(1100, 0.2), 0.7]], 'white', S); } for (let j = 0; j < 12; j++) k.burst(t + k.r(0.01, 0.19), 0.0005, k.r(0.004, 0.014), k.r(0.2, 0.7) * a, [['bp', k.r(1700, 3800), 1.5]], 'white', S); if (i < 6) t += i === 5 ? 0.72 : 0.56 * k.r(0.95, 1.06); }
    const far = lp(S.slice(), 1500, 0.5); for (let i = 0; i < 16; i++) { const x = 0.017 + 0.031 * i + k.r(0, 0.02); k.add(x, far, 0.5 * Math.exp(-x * 5) * (i % 2 ? -1 : 1), R); } sum(S, R, 0.8); k.burst(t + 0.62, 0.05, 0.16, 0.05, [['bp', 900, 0.6]], 'pink', S);
    sum(S, bp(k.noise(k.o.length / SR, 'pink'), 1500, 0.4), 0.045); sum(S, k.tone(k.o.length / SR, 100), 0.012); sum(S, k.tone(k.o.length / SR, 300), 0.014); hp(S, 340, 0.8); hp(S, 300, 0.7); peak(S, 1250, 1.3, 6); lp(S, 2900, 0.8); lp(S, 3100, 0.7); drive(S, 1.6); shape(S, [[0, 0], [0.05, 0], [0.056, 1], [D, 1], [D + 0.006, 0]]); sum(k.o, S);
    for (const [x, a] of [[0.05, 0.35], [D, 0.5]]) { k.burst(x, 0.0002, 0.006, 0.6 * a, [['bp', 1500, 0.6]]); k.ring(x + 0.004, [[620, 0.03, 0.3], [1480, 0.02, 0.3]], a, 0.3); }
  } },
  mourner_weep_cut: { d: 4.2, n: 2, L: -26, carry: 0.55, wet: 1.2, f(k) {    // the same weeping as before, until it hears you: sobs, a breath that shakes going in, the voice rises, and is stopped in the middle. No breath after it
    const T = k.r(285, 335); let t = 0.02; for (let i = 0; i < 4; i++) { const d = k.lr(0.12, 0.26), a = (1 - i * 0.12) * k.r(0.6, 1), f = T * (1 - i * 0.035) * k.r(0.92, 1.12); k.add(t, k.voice({ d, f0: [[0, f * 0.9], [0.03, f * 1.16], [d, f * 0.8]], amp: [[0, 0], [0.018, a], [d * 0.5, a * 0.55], [d, 0]], breath: [[0, 0.9], [0.04, 0.35], [d, 0.9]], tense: 0.32, vow: [[0, 'x'], [d, k.pick(['o', 'u', 'x'])]], nasal: 0.3, rough: k.r(0, 0.4), jit: 0.02, shim: 0.12 })); t += d + k.lr(0.05, 0.2); }
    t += 0.1; const b = k.r(0.6, 0.75); k.air(t, b, 0.42, true, { shake: 0.85 }); t += b + 0.06; const d = k.r(0.72, 0.86), f = T * 1.02, g = 0.95; k.add(t, k.voice({ d, f0: [[0, f * 0.86], [0.15, f * 1.08], [d * 0.6, f * 1.03], [d, f * 1.2]], amp: [[0, 0], [0.12, g * 0.7], [d - 0.014, g], [d - 0.002, 0]], breath: [[0, 0.5], [0.2, 0.22], [d, 0.25]], tense: [[0, 0.3], [d, 0.42]], nasal: [[0, 0.9], [d * 0.3, 0.2], [d, 0.15]], vow: [[0, 'u'], [d, 'o']], vib: [7, 0.028], jit: 0.015, shim: 0.1 }));
    lp(k.o, 4600, 0.5);
  } },
  guest_bells_pass: { d: 3.4, n: 3, L: -27, carry: 0.6, wet: 1.4, f(k) {           // the four bells going by between the trunks: they swing with a walk that has no feet, spruce drags over the fleece
    const B = [2140, 2470, 2890, 3310]; let t = 0.06, q = 0; while (t < 2.6) { const u = t / 2.6, w = 0.35 + 0.65 * Math.sin(Math.PI * clamp(u * 0.9 + 0.08)); let x = t; for (let i = 0, n = k.ri(2, 5); i < n; i++) { const f = k.pick(B) * k.r(0.997, 1.003), a = k.r(0.3, 1) * w * (q % 2 ? 0.7 : 1), m = k.r(0.35, 0.9); k.ring(x, [[f, 0.3 * m, 0.7], [f * 1.013, 0.25 * m, 0.4], [f * 1.68, 0.15 * m, 0.35], [f * 0.5, 0.05, 0.12]], a, 0.22); x += k.lr(0.018, 0.11); } t += k.r(0.5, 0.74); q++; }
    for (let i = 0; i < 3; i++) k.swish(0.1 + i * k.r(0.75, 0.95), k.r(0.6, 0.9), k.v(1050, 0.2), 0.5, k.r(0.1, 0.2), [[0, 0], [0.25, 1], [0.6, 0]], { grain: 0.03 }); lp(k.o, 3700, 0.5);
  } },
  // ---- mourner
  mourner_wail: { d: 6.8, n: 4, L: -17, carry: 0.5, wet: 1.8, f(k, i) { const d = [5.6, 4.6, 6.1, 5.1][i % 4], top = k.r(388, 432); k.air(0.02, 0.42, 0.28, true, { shake: 0.5 }); k.add(0.46, lament(k, d, top)); const t = d + 0.4; k.add(t, k.voice({ d: 0.3, f0: [[0, top * 1.1], [0.2, top * 1.75], [0.3, top * 1.8]], amp: [[0, 0], [0.12, 0.3], [0.24, 0.24], [0.3, 0]], voiced: [[0, 0.5], [0.3, 0.7]], breath: 1.1, tense: 0.25, rough: 0.4, vow: [[0, 'x']] })); } },            // the breath after it catches
  mourner_breath: { d: 3.4, n: 5, L: -31, wet: 0.8, f(k) { let t = 0.02; for (let i = 0, n = k.ri(1, 3); i < n; i++) { const d = k.r(0.12, 0.22); k.air(t, d, k.r(0.4, 0.8), true, { shake: 0.2 }); t += d + k.r(0.04, 0.1); } const a = k.r(0.5, 0.8); k.air(t, a, 0.8, true, { shake: 0.8 }); t += a + k.r(0.15, 0.4); const d = k.r(0.9, 1.3); k.air(t, d, 0.8, false, { vow: 'o', shake: 0.6 }); k.add(t, k.voice({ d, f0: [[0, 275], [d, 205]], amp: [[0, 0], [0.12, 0.3], [d * 0.6, 0.12], [d, 0]], breath: 0.7, tense: 0.22, nasal: 0.5, rough: 0.35, jit: 0.02, shim: 0.12, vow: [[0, 'u']] })); } },
  // ---- cow
  cow_breath: { d: 4.4, n: 4, L: -23, wet: 1, f(k) {                         // a chest the size of a boat, and nostrils that flap at the end of it
    const a = k.r(1.1, 1.4), t = a + k.r(0.15, 0.4), d = k.r(1.7, 2.3); k.swish(0.02, a, [[0, 210], [a, 420]], 0.8, 0.9, [[0, 0], [a * 0.6, 0.8], [a * 0.9, 1], [a, 0]], { grain: 0.04, deep: 0.5 }); k.swish(0.02, a, [[0, 900], [a, 1400]], 0.9, 0.26, [[0, 0], [a * 0.8, 1], [a, 0]], { grain: 0.03, deep: 0.5 });
    k.swish(t, d, [[0, 480], [0.3, 330], [d, 190]], 0.6, 1.9, [[0, 0], [0.05, 1], [d * 0.4, 0.5], [d, 0]], { grain: 0.05, deep: 0.5 }); k.swish(t, d, [[0, 1700], [d, 800]], 0.8, 0.4, [[0, 0], [0.04, 1], [d * 0.3, 0.35], [d, 0]], { grain: 0.02, deep: 0.6 }); const g = lp(k.noise(d, 'brown'), 130, 0.7); k.add(t, shape(g, [[0, 0], [0.06, 1.2], [d * 0.6, 0.3], [d, 0]]));
    for (let x = t + d * k.r(0.25, 0.4), r = 0.034; x < t + d * 0.85; x += r * k.r(0.85, 1.2)) { r *= 1.035; const e = Math.sin(Math.PI * clamp((x - t) / d)); k.burst(x, 0.002, 0.03, 1.1 * e, [['bp', k.v(430, 0.15), 1]]); k.thump(x, 96, 0.03, 0.4 * e, 0.2); }
  } },
  cow_step: { d: 1.4, n: 6, L: -12, wet: 1.3, f(k) {                         // so much weight that the ground answers before the twigs do. Then the joint clicks, as an elk's does
    k.thump(0.012, k.v(39, 0.08), 0.32, 1.35, 0.5); k.ring(0.012, [[k.v(66), 0.16, 0.7], [k.v(112), 0.11, 0.5], [k.v(197), 0.06, 0.24]], 1, 6); k.burst(0.01, 0.008, 0.1, 1.3, [['lp', 420, 0.6]]); k.swish(0.01, 0.5, [[0, 900], [0.5, 500]], 0.5, 0.9, [[0, 0], [0.04, 1], [0.2, 0.5], [0.5, 0]], { grain: 0.012 }); k.crumbs(120, () => 0.01 - Math.log(1 - k.rnd() * 0.99) * 0.08, 800, 4500, 0.001, 0.007, 0.3); for (let i = 0, n = k.ri(1, 4); i < n; i++) k.snap(k.r(0.01, 0.25), k.lr(0.4, 1.8), k.r(0.2, 0.7));
    const c = k.r(0.42, 0.6); k.ring(c, [[940, 0.03, 0.7], [1580, 0.02, 0.5], [390, 0.04, 0.4]], 0.55, 0.3); k.ring(c + 0.012, [[1010, 0.025, 0.4], [2300, 0.012, 0.2]], 0.4, 0.3);
  } },
  cow_low: { d: 6.4, n: 3, L: -15, carry: 0.5, wet: 1.8, f(k) {                          // a cow calling to be let in, from something that is not one
    const d = k.r(4, 5.2), f = k.r(62, 74), v = k.voice({ d, scale: 0.46, f0: [[0, f * 0.8], [d * 0.2, f], [d * 0.55, f * 1.5], [d * 0.72, f * 1.66], [d * 0.78, f * 2.5], [d * 0.84, f * 1.5], [d, f * 0.62]], amp: [[0, 0], [d * 0.1, 0.45], [d * 0.45, 0.8], [d * 0.7, 1], [d * 0.79, 0.7], [d * 0.9, 0.6], [d, 0]], nasal: [[0, 0.9], [d * 0.18, 0.7], [d * 0.32, 0.05], [d * 0.85, 0.1], [d, 0.7]], vow: [[0, 'm'], [d * 0.25, 'u'], [d * 0.6, 'a'], [d, 'o']], tense: [[0, 0.5], [d * 0.6, 0.85], [d, 0.4]], breath: [[0, 0.2], [d * 0.7, 0.35], [d, 0.9]], rough: [[0, 0.1], [d * 0.5, 0.35], [d * 0.8, 0.8], [d, 0.6]], jit: 0.02, shim: 0.12, vib: [3.1, 0.02], drift: 0.03 });
    drive(v, 1.6); k.add(0.01, v); k.add(0.01, bp(v.slice(), 520, 1), 0.6); k.swish(d * 0.8, 1.2, [[0, 420], [1.2, 220]], 0.6, 0.5, [[0, 0], [0.3, 1], [1.2, 0]], { deep: 0.4 });
  } },
  // ---- shocks
  stinger_wood: { d: 5, n: 3, L: -9, hot: 6, wet: 0.9, f(k) {                        // the tree next to you goes. No warning but one tick
    k.snap(0.004, 0.3, 0.12); const t = 0.09; let x = t; k.burst(t, 0.0002, 0.09, 3.6, [['lp', 5200, 0.6]]); for (let i = 0; i < 26; i++) { k.snap(x, k.lr(0.5, 4), i < 3 ? 1.6 : k.r(0.25, 1.1) * 0.95 ** i); x += k.r(0.002, 0.016) * (1 + i * 0.16); } k.thump(t, 52, 0.4, 1.8); k.ring(t, [[118, 0.24, 0.9], [214, 0.17, 0.8], [371, 0.11, 0.55], [640, 0.07, 0.35]], 1.4, 0.5);
    k.creak(t + 0.12, 0.75, [[0, 330], [0.3, 170], [0.75, 60]], [...TREE, [2300, 0.3]], 0.9, { jit: 0.35, q: 8, hiss: 0.5 }); k.swish(t + 0.35, 1.3, [[0, 1000], [0.9, 2100], [1.3, 900]], 0.4, 0.6, [[0, 0], [0.7, 0.8], [1.15, 1], [1.3, 0]], { grain: 0.03 }); for (let i = 0; i < 16; i++) k.snap(t + 0.4 + k.rnd(), k.lr(0.15, 1.4), k.r(0.1, 0.5));
    const h = t + 1.55; k.thump(h, 36, 0.6, 1.9); k.ring(h, [[71, 0.3, 0.8], [128, 0.2, 0.5], [240, 0.1, 0.3]], 1.2, 5); k.burst(h, 0.004, 0.3, 1.4, [['lp', 900, 0.6]], 'pink'); k.swish(h, 1.4, 1700, 0.45, 0.8, [[0, 1], [0.25, 0.4], [1.4, 0]], { grain: 0.02 }); k.crumbs(160, () => h + k.rnd() ** 1.8 * 2.2, 800, 5000, 0.001, 0.007, 0.26);
  } },
  // Fright as the body does it: wood goes close by, the air is caught, the heart hits once, and everything is held
  w_sting_small: { d: 3.2, n: 4, top: -13, wet: 0.8, f(k) {
    k.snap(0.012, k.r(0.6, 1.2), 0.24); for (let i = 0, t = 0.02; i < 4; i++) { t += k.r(0.008, 0.045); k.snap(t, k.lr(0.12, 0.6), k.r(0.05, 0.18)); } k.crumbs(26, () => 0.03 + k.rnd() ** 1.5 * 0.4, 1200, 5000, 0.001, 0.004, 0.08);
    const t = k.r(0.13, 0.17), d = k.r(0.26, 0.34), s = new Float32Array(this.d * SR); k.air(0, d, 1, true, { scale: 0.92, flow: [[0, 0], [0.04, 0.6], [d * 0.8, 1], [d - 0.012, 0.9], [d, 0]] }, s); k.add(d * 0.3, k.voice({ d: d * 0.7, f0: [[0, 190], [d * 0.7, 290]], amp: [[0, 0], [d * 0.5, 0.2], [d * 0.7, 0]], breath: 0.8, tense: 0.3, rough: 0.4, scale: 0.92 }), 1, s); k.grain(d + 0.006, 900, 0.012, 0.12, s); k.add(t, s, level(s, -19));
    const h = t + d * 0.75; k.thump(h, k.v(54, 0.04), 0.2, 0.62, 0.5); k.ring(h, [[86, 0.1, 0.4], [138, 0.08, 0.35], [205, 0.05, 0.2]], 0.7, 5); k.thump(h + 0.2, 62, 0.13, 0.32, 0.4); k.air(k.r(1.55, 1.8), 1.1, 0.055, false, { shake: 0.8, scale: 0.92 });              // much later it is let out again, in pieces
  } },
  // At arm's length: a gasp straight into the microphone, cloth over it, a blow on the housing. It overloads, shuts, and opens slowly on what is left
  w_sting_big: { d: 3.8, n: 3, top: -1.1, wet: 0.25, f(k) {
    const t = k.r(0.05, 0.08); gulp(k, 0.004, k.r(0.3, 0.38), -20); k.swish(0.02, 0.8, [[0, 380], [0.2, 1100], [0.8, 320]], 0.5, 0.55, [[0, 0], [0.04, 1], [0.25, 0.45], [0.42, 0.95], [0.8, 0]], { grain: 0.018, deep: 1 }); struck(k, t, 1); struck(k, t + k.r(0.24, 0.34), 0.6); struck(k, t + k.r(0.42, 0.52), 0.25);
    overload(k, 3, 0.62, 2.1);
  } },
  // Your own breath, drawn twice, not quite together. Then the camera is struck
  stinger_self: { d: 3.6, n: 3, top: -1.1, wet: 0.25, f(k) {
    const d = k.r(0.5, 0.58), late = k.r(0.11, 0.16), s = new Float32Array(Math.ceil((d + 0.1) * SR)), one = level(k.air(0, d, 1, true, { scale: 0.92, shake: 0.15 }, s), -19); k.add(0.01, s, one); k.add(0.01 + late, lp(s.slice(), 2300, 0.6), one * 0.8); const t = 0.01 + late + d + k.r(0.05, 0.08);
    struck(k, t, 1); k.swish(t, 0.6, [[0, 900], [0.6, 300]], 0.5, 0.5, [[0, 0], [0.02, 1], [0.6, 0]], { grain: 0.02, deep: 1 }); struck(k, t + k.r(0.19, 0.27), 0.45);
    overload(k, 3, t + 0.42, t + 1.7);
  } },
  stinger_voice: { d: 2.0, n: 3, L: -14, wet: 2.2, f(k, i) {                  // a scream, and then a hand over it. What the forest gives back is all that is left
    const d = [0.62, 0.46, 0.8][i % 3], f = k.r(930, 1080), n = Math.ceil(d * SR); const v = k.voice({ d, f0: [[0, f * 0.55], [0.05, f], [d * 0.4, f * 1.24], [d, f * 1.12]], amp: [[0, 0], [0.018, 0.9], [d * 0.5, 1], [d, 1]], tense: 0.92, breath: 0.4, rough: [[0, 0.2], [d * 0.3, 0.55], [d, 0.75]], vow: [[0, [900, 1500, 2850]], [d * 0.4, [1150, 1750, 3000]], [d, [1080, 1700, 2950]]], jit: 0.028, shim: 0.2, vib: [7, 0.02], drift: 0.03 });
    const q = k.tone(d, [[0, 61], [d, 84]]); for (let j = 0; j < n; j++) v[j] *= 0.72 + 0.28 * q[j]; peak(v, 2900, 1.2, 7); drive(v, 2.6); k.add(0.004, shape(v, [[0, 1], [d - 0.009, 1], [d, 0]])); k.burst(d, 0.0008, 0.05, 0.5, [['bp', 420, 0.8]]); k.thump(d, 105, 0.07, 0.35);
  } },
};
// ---------------------------------------------------------------- loops. x: seconds folded back over the start. k.o noise-like, k.p steady tones (whole periods in d)
export const LOOPS = {
  // The forest breathing: not wind, but the size of the air between the trunks. Two slow swells to a loop, and needles coming down
  night: { d: 23, x: 3, L: -38, f(k, T) { const D = T + 3, a = k.noise(D, 'pink'), b = k.noise(D, 'brown'), n = a.length; lp(hp(a, 150, 0.5), [[0, 620], [6, 400], [12, 760], [17, 430], [23, 620], [26, 400]], 0.5); bp(b, 210, 0.5); const w = k.wander(D, 1.3); for (let i = 0; i < n; i++) { const u = i / SR / T * TAU * 2, s = 0.5 - 0.5 * Math.cos(u + 0.5 * Math.sin(u)); a[i] *= 0.45 + 0.75 * s + 0.12 * w[i]; b[i] *= 0.5 + 0.5 * s; } k.add(0, a, 1); k.add(0, b, 0.5); for (let i = 0; i < 70; i++) k.grain(k.r(0, T), k.lr(1500, 5200), k.r(0.001, 0.005), k.lr(0.02, 0.2)); for (let i = 0; i < 5; i++) k.swish(k.r(0, T - 1), k.r(0.3, 0.8), k.lr(1400, 2600), 0.7, 0.07, [[0, 0], [0.15, 1], [0.3, 0]]); } },
  // wind in the spruce tops: needles make a wide soft roar, no whistle. outdoors() lets it pass over
  tops: { d: 17, x: 2, L: -30, f(k, T) { const D = T + 2, w = k.wander(D, 0.7), z = k.wander(D, 0.13); for (const [f, q, g, s] of [[260, 0.5, 0.7, 0], [620, 0.5, 1, 0.3], [1500, 0.5, 0.6, 0.55], [3200, 0.6, 0.22, 0.7]]) { const a = bp(k.noise(D, 'pink'), f, q); for (let i = 0; i < a.length; i++) a[i] *= 0.75 + (0.2 + s * 0.3) * w[i] + 0.1 * s * z[i]; k.add(0, a, g); } } },
  // three singers of late August. bush_a: long dry buzz, bush_b: short scrapes, bush_c: a slow cold cricket
  bush_a: { d: 11, x: 0.05, L: -34, add: true, f(k, T) { const n = Math.round(T * 27), p = T / n; for (let i = 0; i < n; i++) { const g = Math.min(1, Math.abs(((i / n * 2.0) % 1) - 0.5) * 9); if (g < 0.12) continue; const t = i * p + k.r(0, 0.0035); for (const [o, l, a] of [[0, 0.011, 0.6], [0.015, 0.017, 1]]) k.swish(t + o, l, k.v(6700, 0.035), 2, a * g * k.r(0.8, 1), [[0, 0], [l * 0.6, 1], [l, 0]], { type: 'white', deep: 0.5, grain: 0.0014 }); } } },
  bush_b: { d: 13, x: 0.05, L: -34, add: true, f(k, T) { let t = 0.3; while (t < T - 0.4) { for (let j = 0; j < 3; j++) { const l = k.r(0.024, 0.032); k.swish(t + j * 0.044, l, 5600, 2.6, k.r(0.75, 1) * (0.7 + j * 0.15), [[0, 0], [l * 0.7, 1], [l, 0]], { type: 'white', deep: 0.6, grain: 0.0016 }); } t += k.r(0.8, 2.3); } } },
  bush_c: { d: 12, x: 0.05, L: -36, add: true, f(k, T) { let t = 0.2; const f = 4180; while (t < T - 0.5) { const z = k.r(0.988, 1.01); for (let j = 0; j < 3; j++) k.add(t + j * 0.05 + k.r(0, 0.003), shape(k.tone(0.034, [[0, f * 1.012 * z], [0.034, f * 0.986 * z]]), [[0, 0], [0.008, 0.7], [0.022, 1], [0.034, 0]]), 0.8 + j * 0.1); t += k.r(0.62, 0.78) * (k.chance(0.08) ? 2.4 : 1); } } },
  weep: { d: 24, x: 0.6, L: -26, add: true, f(k, T) { let t = 0.15; while (t < T - 5) t += weep(k, t, k.r(285, 335), k.o) + k.r(0.4, 1.5); while (t < T - 1.6) { k.air(t, 0.7, 0.3, true, { shake: 0.8 }); t += 0.9; } } },
  bell_walk: { d: 19, x: 1.2, L: -20, add: true, f(k, T) { let t = 0.2; while (t < T - 0.4) { if (k.chance(0.22)) { t += k.r(1.2, 2.8); continue; } stroke(k, t, k.r(0.3, 1), k.r(0.995, 1.005)); t += k.r(0.55, 1.05); } } },            // a cow on the move: every step a stroke, now and then none
  neon: { d: 8, x: 0.4, L: -33, f(k, T) { const D = T + 0.4; const s = new Float32Array(k.o.length); for (const [m, g] of [[1, 0.5], [2, 1], [3, 0.42], [4, 0.6], [6, 0.34], [8, 0.2], [11, 0.13], [16, 0.09], [23, 0.06], [31, 0.04]]) sum(s, k.tone(D, 50 * m * 2), g * 0.3); const w = curve([[0, 1], [T * 0.31, 0.9], [T * 0.5, 1.06], [T * 0.77, 0.94], [T, 1], [D, 1]], s.length); mul(s, w); k.p = s; const h = bp(k.noise(D), 3300, 0.6); for (let i = 0; i < h.length; i++) h[i] *= Math.abs(Math.sin(Math.PI * 100 * i / SR)); k.add(0, h, 0.13); for (let i = 0; i < 5; i++) k.ring(k.r(0.3, T), [[k.r(2300, 3900), 0.03, 0.3], [k.r(900, 1600), 0.04, 0.2]], k.r(0.2, 0.6), 0.15); } },
  vent: { d: 13, x: 1.5, L: -31, f(k, T) { const D = T + 1.5, a = k.noise(D, 'brown'), b = k.noise(D, 'pink'); bp(a, 150, 0.6); bp(b, 640, 0.5); mul(b, k.wander(D, 0.5), 0.8, 0.2); k.add(0, a, 0.9); k.add(0, b, 0.7); const p = new Float32Array(k.o.length); for (const [f, g] of [[97, 0.5], [194, 0.32], [291, 0.12], [388, 0.07]]) sum(p, k.tone(D, f), g * 0.35); mul(p, k.tone(D, 2), 0.85, 0.15); k.p = p; for (let i = 0; i < 26; i++) k.ring(i * 0.5 + 0.11, [[410, 0.05, 0.2], [930, 0.03, 0.1]], k.r(0, 0.25), 0.6); } },            // a bearing that wants oil
  // The winch that lifts the grille: too old for it. The mains hum never changes; the motor sinks under each pull, twice almost to a stop, and tears itself loose.
  // It nearly stalls over the loop point, where the motor makes no sound of its own
  gate_motor: { d: 17, x: 0.7, L: -24, add: true, f(k, T) {
    const pull = [[0, 0.06]], jerks = []; let t = 0.5; while (t < T - 1.6) { const stall = Math.abs(t - T * 0.45) < 0.8, d = stall ? k.r(1.7, 2.1) : k.r(0.75, 1.25); pull.push([t, pull.at(-1)[1]], [t + 0.12, k.r(0.95, 1.08)], [t + d * 0.45, k.r(0.62, 0.8)], [t + d * 0.8, stall ? 0.13 : k.r(0.36, 0.5)], [t + d, stall ? 0.1 : k.r(0.2, 0.3)]); jerks.push([t + 0.05, stall ? 1.2 : k.r(0.6, 1)]); t += d; } pull.push([T - 0.5, 0.07], [T, 0.06], [T + 1, 0.06]);
    const n = k.o.length, N = Math.round(T * SR), s = lp(curve(pull, n), 9, 0.6), on = new Float32Array(n), w = k.wander(n / SR, 0.05); for (let i = 0; i < n; i++) on[i] = i < N ? clamp((s[i] - 0.1) * 1.9) : 0;
    for (const [f, g, q] of [[118, 0.55, 420], [236, 0.4, 880], [611, 0.16, 1250]]) { const a = k.tone(n / SR, s.map((x, i) => f * (x + 0.012 * w[i])), 'saw'); bp(a, s.map(x => q * (0.55 + 0.55 * x)), 1.1); mul(a, on, 0, g); k.add(0, a); }          // armature and gears
    const r = bp(k.noise(n / SR, 'pink'), 700, 0.6); let ph = 0; for (let i = 0; i < N; i++) { ph += s[i] * 23 / SR; r[i] *= on[i] * (0.5 + 0.5 * Math.sin(TAU * ph)) * (1.5 - s[i]); } r.fill(0, N); k.add(0, r, 1.1);
    let c = 0; for (let i = 0; i < N - SR * 0.2; i++) { c += s[i] * on[i] * 6.5 / SR; if (c >= 1) { c -= 1; const x = i / SR; links(k, x, k.r(0.16, 0.42)); k.ring(x + 0.004, [[k.v(420), 0.05, 0.35], [k.v(910), 0.04, 0.2]], 0.35, 0.6); } }                                          // links over the wheel, slower as it labours
    for (const [x, a] of jerks) { k.thump(x, k.v(78), 0.13, 0.9 * a); k.ring(x, [[k.v(268), 0.22, 0.4], [k.v(545), 0.2, 0.35], [k.v(1080), 0.12, 0.2]], 1.1 * a, 0.7); for (let j = 0; j < 4; j++) k.ring(x + k.r(0.02, 0.2), [[k.v(900, 0.2), 0.05, 0.2]], 0.5 * a * k.rnd(), 0.4); if (k.chance(0.5)) k.creak(x + 0.1, 0.4, [[0, 210], [0.4, 150]], IRON, 0.18 * a, { hiss: 0.03 }); }
    tunnel(k, 2400); const h = new Float32Array(n), at = n / SR; for (const [f, g] of [[50, 0.3], [100, 0.6], [200, 0.22], [300, 0.26], [400, 0.08], [500, 0.07]]) sum(h, k.tone(at, f), g * 0.22); for (let i = 0; i < n; i++) h[i] *= 1.75 - 0.95 * clamp(s[i % N]); k.p = h;
  } },
  // Blood in your own ears, for the worst of a chase: no drum, no strings
  blood: { d: 60 / 138 * 16, x: 0.3, L: -21, add: true, f(k, T) { const b = 60 / 138; for (let i = 0; i < 16; i++) { const t = 0.003 + i * b * 1, a = k.r(0.8, 1); k.thump(t, k.v(61, 0.03), 0.17, 0.8 * a, 0.3); k.ring(t, [[118, 0.07, 0.3], [176, 0.05, 0.2]], a, 5); k.thump(t + 0.155, k.v(70, 0.03), 0.11, 0.45 * a, 0.3); k.swish(t + 0.02, 0.33, [[0, 260], [0.1, 420], [0.33, 210]], 0.7, 0.55 * a, [[0, 0], [0.07, 1], [0.32, 0]], { grain: 0.03, deep: 0.4 }); } } },
  fence: { d: 7.5, x: 0.4, L: -32, f(k, T) { const D = T + 0.4, p = new Float32Array(k.o.length); for (const [f, g] of [[100, 0.8], [200, 0.5], [300, 0.35], [400, 0.12], [500, 0.1]]) sum(p, k.tone(D, f), g * 0.3); for (const [f, g] of [[322, 0.09], [484, 0.06], [646, 0.035]]) { const a = k.tone(D, f); mul(a, curve([[0, 0.3], [T * 0.25, 1], [T * 0.5, 0.2], [T * 0.8, 0.8], [T, 0.3], [D, 0.3]], a.length)); sum(p, a, g); } k.p = p; for (let i = 0; i < 6; i++) { const t = 0.4 + i * 1.25; k.burst(t, 0.0001, 0.006, 1.5, [['hp', 1200]]); k.ring(t, [[322, 0.3, 0.2], [1270, 0.05, 0.3], [2480, 0.03, 0.2]], 0.7, 0.2); } } },       // wire that sings, and the pulse going round once a second or so
  drone_low: { d: 21, x: 3, L: -25, f(k, T) {                                 // wind that never reaches the ground, and the weight of the trunks: noise and wood, not one steady tone
    const D = T + 3; for (const [f, q, g, s] of [[72, 0.9, 1, 2.6], [118, 1.1, 0.9, 1.9], [190, 1.3, 0.5, 1.3], [330, 1.2, 0.22, 0.9]]) { const F = k.wander(D, s), a = k.noise(D, 'brown'); bp(a, F.map(x => f * (1 + 0.22 * x)), q); mul(a, k.wander(D, s * 0.8), 0.62, 0.38); k.add(0, a, g); }
    for (let t = 1; t < T - 2.5; t += k.r(2.2, 5)) { const d = k.r(1, 2.2), a = k.r(9, 16); k.creak(t, d, [[0, a], [d * 0.6, a * 1.5], [d, a]], [[96, 1], [168, 0.7], [270, 0.3]], k.r(0.05, 0.13), { q: 9, soft: 2.5, hiss: 0 }); } } },
  whisper: { d: 19, x: 0.8, L: -34, add: true, f(k, T) {                     // two people who do not want to be heard, with nothing between them but air. No words in it
    for (const [f, a, w0] of [[1, 1, 0.3], [0.88, 0.75, 2.1]]) { let t = w0; while (t < T - 1.2) { const d = Math.min(k.r(0.9, 2.6), T - t - 0.3), b = babble(k, d, { rate: 5.6 }); const v = k.voice({ d, amp: b.amp, vow: b.vow, voiced: 0, breath: 1, scale: f }); hp(v, 420, 0.6); k.add(t, v, a); for (const [x, l, g, q] of b.hush) k.burst(t + x, 0.012, l * 2.4, 0.5 * a * g, [['bp', q * 1.15, 1.1]]); t += d + k.r(0.35, 1.7); } }
  } },
};
// The open air: trunks give back a faint slap within a few steps, and long after it something soft arrives from the far side.
// bunker: a painted concrete corridor. booth: a small hard room with a carpet and too many screens
export const AIR = {
  forest: { send: 0.36, secs: 2.9, f(r, sr, a, ch) { const n = a.length; for (let i = 0; i < 90; i++) { const u = r(), t = 0.011 + 0.2 * u * u * 1.15, g = Math.exp(-t * 13) * (0.4 + 0.6 * r()) * (r() < 0.5 ? -1 : 1), s = Math.floor(t * sr), w = Math.floor(sr * (0.0004 + t * 0.006)); for (let j = 0; j < w && s + j < n; j++) a[s + j] += g * Math.sin(Math.PI * (j + 0.5) / w) / w * 9; } let y = 0, z = 0; for (let i = Math.floor(sr * 0.045); i < n; i++) { const t = i / sr, e = 0.05 * Math.exp(-t * 2.5) * Math.min(1, (t - 0.045) / 0.12) + 0.024 * Math.exp(-((t - 0.62 - ch * 0.05) ** 2) / 0.05), c = 0.05 + 0.3 * Math.exp(-t * 4); y += ((r() * 2 - 1) - y) * c; z += (y - z) * 0.5; a[i] += z * e / Math.sqrt(c) * 1.7; } } },
  bunker: { send: 0.5, secs: 1.9, f(r, sr, a) { const n = a.length; for (let i = 0; i < 26; i++) { const t = 0.004 + r() * 0.05; a[Math.floor(t * sr)] += (r() < 0.5 ? -1 : 1) * (1 - t * 14) * 0.9; } let y = 0; for (let i = Math.floor(sr * 0.006); i < n; i++) { const t = i / sr, c = 0.16 + 0.42 * Math.exp(-t * 3.2); y += ((r() * 2 - 1) - y) * c; a[i] += y * 0.13 * Math.exp(-t * 4.6) / Math.sqrt(c); } } },
  booth: { send: 0.34, secs: 0.6, f(r, sr, a) { const n = a.length; for (let i = 0; i < 16; i++) { const t = 0.002 + r() * 0.016; a[Math.floor(t * sr)] += (r() < 0.5 ? -1 : 1) * (1 - t * 40); } let y = 0; for (let i = Math.floor(sr * 0.004); i < n; i++) { const t = i / sr, c = 0.12 + 0.3 * Math.exp(-t * 9); y += ((r() * 2 - 1) - y) * c; a[i] += y * 0.16 * Math.exp(-t * 17) / Math.sqrt(c); } } },
};

// ---------------------------------------------------------------- working one out (Worker, page or node)
// loudness by the same measure as the house: the loudest 50 ms, and never a peak over 0.97
export function level(a, L) { const w = Math.round(SR * 0.05), n = a.length; let acc = 0, best = 0, top = 0; for (let i = 0; i < n; i++) { const v = a[i]; acc += v * v; if (i >= w) acc -= a[i - w] * a[i - w]; if (acc > best) best = acc; const q = v < 0 ? -v : v; if (q > top) top = q; } const r = Math.sqrt(best / Math.min(w, n)); return r > 0 ? Math.min(db(L) / r, 0.97 / top) : 0; }
export const BOOK = { SHOTS, LOOPS, AIR };                                  // another game has a book of its own and the same workshop
export function render(kind, name, i = 0, sr = SR, book = BOOK) {
  const { SHOTS, LOOPS, AIR } = book; if (kind === 'air') { const S = AIR[name], out = [0, 1].map(ch => { const a = new Float32Array(Math.ceil(S.secs * sr)), r = rngFrom(name + ch); S.f(r, sr, a, ch); let s = 0; for (const v of a) s += v * v; s = 1 / Math.sqrt(s); const e = Math.floor(sr * 0.05); for (let j = 0; j < a.length; j++) a[j] *= s * Math.min(1, (a.length - j) / e); return a; }); return out; }
  if (kind === 'loop') {
    const S = LOOPS[name], n = Math.round(S.d * SR), x = Math.round(S.x * SR), k = new Tape(name, S.d + S.x); S.f(k, S.d); const o = k.o, a = o.slice(0, n); for (let j = 0; j < x; j++) { const u = j / x; a[j] = S.add ? o[j] + o[n + j] : o[j] * Math.sqrt(u) + o[n + j] * Math.sqrt(1 - u); }
    if (k.p) for (let j = 0; j < n; j++) a[j] += j < x ? k.p[j] * j / x + k.p[n + j] * (1 - j / x) : k.p[j]; const g = level(a, S.L); for (let j = 0; j < n; j++) a[j] *= g; return [a];
  }
  const S = SHOTS[name], k = new Tape(name + '#' + i, S.d); S.f(k, i); const a = hp(k.o, 24, 0.6); if (S.hot) { let t = 0; for (const v of a) t = Math.max(t, Math.abs(v)); for (let j = 0; j < a.length; j++) a[j] = Math.tanh(a[j] / t * S.hot); } const g = S.top ? db(S.top) / a.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9) : level(a, S.L); let n = a.length; while (n > 2000 && Math.abs(a[n - 1] * g) < 4e-5) n--; const f = Math.min(n >> 2, Math.round(SR * 0.025)); n = Math.min(a.length, n + 64);
  const b = a.slice(0, n); for (let j = 0; j < n; j++) b[j] *= g * (j > n - f ? (n - 1 - j) / f : 1) * (j < 16 ? j / 16 : 1); return [b];
}

// ---------------------------------------------------------------- in the page
const PLAIN = ['night', 'whisper', 'drone_low', 'weep', 'neon', 'vent', 'fence', 'gate_motor'];                                         // the loops audio.set() knows
const SPREAD = { night: 0.75, tops: 0.85, whisper: 0.6, vent: 0.45, drone_low: 0.3 };                                     // heard from two sides at once: the same loop twice, half a turn apart
const GAIN = { night: 0.62, tops: 0.8, whisper: 0.5, drone_low: 1.1, weep: 0.8, neon: 0.75, vent: 0.85, fence: 0.9, gate_motor: 0.9, blood: 0.9 };
const PLACED = { weep: 'weep', mourner_weep: 'weep', bell: 'bell_walk', bell_walk: 'bell_walk', neon: 'neon', vent: 'vent', fence: 'fence', fence_hum: 'fence', gate_motor: 'gate_motor', whisper: 'whisper', bush_a: 'bush_a', bush_b: 'bush_b', bush_c: 'bush_c' };
// what the first minutes need is made first
const FIRST = ['step_gravel', 'step_path', 'step_forest', 'engine_die', 'hazard_tick', 'car_door', 'radio_scan', 'twig', 'tree_creak', 'trunk_knock', 'w_cone', 'step_soft', 'brush', 'w_branch', 'whistle', 'radio_voice'];
const jobs = () => { const A = [['air', 'forest', 0], ['loop', 'night', 0], ['loop', 'tops', 0]], B = [], C = [], D = [], L = Object.keys(LOOPS); for (const n in SHOTS) for (let i = 0; i < SHOTS[n].n; i++) (FIRST.includes(n) ? (i ? B : A) : i ? D : C).push(['shot', n, i]);
  A.sort((a, b) => FIRST.indexOf(a[1]) - FIRST.indexOf(b[1])); for (const n of L) if (n.startsWith('bush')) A.push(['loop', n, 0]); else if (n !== 'night' && n !== 'tops') C.push(['loop', n, 0]); C.push(['air', 'bunker', 0], ['air', 'booth', 0]); return [...A, ...B, ...C, ...D]; };
// Two Workers, so that not a frame waits. Where a Worker is not allowed: the same here, one sound at a time between frames.
function workshop(list, sr, done, end, url = import.meta.url, make = render) {
  let left = list.length, slow = false; const got = (j, a) => { try { done(j, a); } catch (e) { console.error('sound', j, e); } if (!--left) end(); };
  const here = async () => { if (slow) return; slow = true; while (list.length) { const j = list.shift(); await new Promise(r => setTimeout(r, 30)); try { got(j, make(...j, j[0] === 'air' ? sr : SR)); } catch (e) { console.error('sound', j, e); if (!--left) end(); } } };
  for (let i = 0; i < 2; i++) { let w, j; const next = () => { j = list.shift(); if (j) w.postMessage([...j, j[0] === 'air' ? sr : SR]); else w.terminate(); };
    try { w = new Worker(new URL(url), { type: 'module' }); w.onmessage = e => { const k = j; next(); if (e.data) got(k, e.data); else if (!--left) end(); }; w.onerror = e => { e.preventDefault?.(); w.terminate(); if (j) list.unshift(j); j = null; here(); }; next(); } catch { if (j) list.unshift(j); here(); } }
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = e => { let a = null; try { a = render(...e.data); } catch (x) { console.error('sound', e.data, x); } self.postMessage(a, a ? a.map(x => x.buffer) : []); };

export { Tape, curve, shape, mul, sum, drive, filt, lp, hp, bp, peak, tread, water, babble, gulp, struck, overload, tunnel };
const flat = p => { const l = Math.hypot(p.x, p.z) || 1; return [p.x / l, p.z / l]; };
const TABLES = { spread: SPREAD, gain: GAIN, placed: PLACED, most: 12 };
// Makes a game's sounds, once, as soon as there is a context to make them in. at(kind, name): the sample rate a sound was made at
export function raise(A, id, list, { air = AIR, at = () => SR, url, make } = {}) {
  if (A.grown?.[id] || !A.ctx) return; (A.grown ||= {})[id] = 1; const c = A.ctx, t0 = performance.now(); A.bufs ||= {}; A.flats ||= {};
  const buf = (a, sr) => { const b = c.createBuffer(a.length, a[0].length, sr); a.forEach((x, i) => b.copyToChannel(x, i)); return b; };
  workshop(list, c.sampleRate, ([kind, n, i], a) => {
    if (kind === 'loop') A.bufs[n] = buf(a, at(kind, n)); else if (kind === 'shot') { const b = buf(a, at(kind, n)); b.no = i; (A.bank[n] ||= []).push(b); }
    else { const inp = c.createGain(), cv = c.createConvolver(); inp.gain.value = 0; cv.normalize = false; cv.buffer = buf(a, c.sampleRate); A.wet.connect(inp); inp.connect(cv); cv.connect(A.house); A.spaces[n] = { inp, send: air[n].send }; }
  }, () => { A.grown[id] = 2; if (A.game === id) A.wildReady = true; A.madeIn = performance.now() - t0; }, url, make);
}
export const OWN = {                                                        // these become part of G.audio, so `this` is the Audio3 of ../audio.js
  alias: { branch: 'w_branch', cone_drop: 'w_cone', breath_near: 'w_breath', stinger_small: 'w_sting_small', stinger_big: 'w_sting_big' }, rooms: { hall: 'bunker', tile: 'booth' }, carry: { torch_click: 0.5 }, twin: { gain: 0.38, dull: 0.15 }, tables: TABLES, gust: 0, life: 1,
  // ---------- making them
  grow() { raise(this, 'woods', jobs()); },
  // ---------- loops from no direction
  _level(n, x, tau = 0.3, cut = 9000, bal = 0) {
    const c = this.ctx, t = c.currentTime, b = this.bufs?.[n]; let F = this.flats?.[n]; if (!b) return;
    if (!F) { F = this.flats[n] = { out: c.createGain(), lp: c.createBiquadFilter(), src: null, idle: 0 }; F.out.gain.value = 0; F.lp.type = 'lowpass'; F.lp.Q.value = 0.4; F.lp.frequency.value = cut; F.lp.connect(F.out); F.out.connect(this.house); }
    if (x > 0.0008 && !F.src) { const w = this.tables.spread[n], at = Math.random() * b.duration; F.side = []; F.src = (w ? [-w, w] : [0]).map((p, i) => { const s = c.createBufferSource(), g = c.createGain(), q = c.createStereoPanner(); s.buffer = b; s.loop = true; g.gain.value = w ? 0.72 : 1; q.pan.value = p; s.connect(g); g.connect(q); q.connect(F.lp); s.start(0, (at + i * b.duration * 0.47) % b.duration); F.side.push(g); return s; }); }
    if (!F.src) return; F.out.gain.setTargetAtTime(x * this.tables.gain[n], t, tau); F.lp.frequency.setTargetAtTime(cut, t, 0.4); if (F.side.length > 1) F.side.forEach((g, i) => g.gain.setTargetAtTime(0.72 * (1 + (i ? 1 : -1) * bal), t, 0.4));
    if (x > 0.0008) F.idle = t; else if (t - F.idle > 1 + tau * 9) this._cut(F);
  },
  _cut(F) { for (const s of F.src || []) { try { s.stop(this.ctx.currentTime + 0.12); } catch { /* not started */ } const g = F.side.shift(); s.onended = () => { s.disconnect(); g.disconnect(); }; } F.src = null; },
  // ---------- loops with a place
  voice(name, pos = null, { gain = 1, rate = 1 } = {}) {
    if (name && typeof name === 'object') [name, pos] = [typeof pos === 'string' ? pos : 'weep', name]; const n = this.tables.placed[name] || name, P = this.placed;
    const v = { name: n, g: gain * (pos ? 2.1 : 1), pos: pos && { x: pos.x, y: pos.y, z: pos.z }, rate, born: performance.now(), touch: performance.now(), brief: n === 'weep' || n === 'bell_walk', s: null, ended: false }; const same = P.filter(x => x.name === n); if (same.length > 2) this._end(same[0]); if (P.length >= this.tables.most) this._end(P[0]); P.push(v); this._wake(v);
    return { move: p => { v.touch = performance.now(); if (v.lapsed) { v.lapsed = v.ended = v.dead = false; v.s = null; this.placed.push(v); this._wake(v); } if (v.pos) { v.pos.x = p.x; v.pos.y = p.y; v.pos.z = p.z; if (v.pan) this._place(v); } }, gain: x => { v.touch = performance.now(); v.g = x * (v.pos ? 2.1 : 1); if (v.s && !v.pos) v.a.gain.setTargetAtTime(v.g, this.ctx.currentTime, 0.1); }, stop: (secs = 0.15) => this._end(v, secs), get playing() { return !!v.s && !v.ended; }, v };
  },
  _wake(v) {
    const c = this.ctx, b = this.bufs?.[v.name]; if (v.s || v.ended || !c || !b || c.state !== 'running') return; const s = v.s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = v.rate; const a = v.a = c.createGain(), lp = v.lp = c.createBiquadFilter(), send = v.send = c.createGain(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = 18000; a.gain.value = v.g; send.gain.value = 0.6; s.connect(a); a.connect(lp);
    if (v.pos) { const p = v.pan = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.6; p.rolloffFactor = this.tables.roll?.[v.name] ?? (v.name.startsWith('bush') ? 0.35 : v.name === 'neon' || v.name === 'vent' ? 0.9 : 0.55); this._place(v); lp.connect(p); p.connect(this.dry); this._occlude(v, true); } else lp.connect(this.dry);
    lp.connect(send); send.connect(this.wet); s.start(0, Math.random() * b.duration);
  },
  _end(v, secs = 0.15) { if (v.ended) return; v.ended = v.dead = true; this.placed = this.placed.filter(x => x !== v); if (!v.s) return; const t = this.ctx.currentTime; v.a.gain.cancelScheduledValues(t); v.a.gain.setTargetAtTime(0, t, Math.max(0.006, secs / 4)); v.s.stop(t + Math.max(0.05, secs * 1.3)); v.s.onended = () => { for (const n of [v.s, v.a, v.lp, v.send, v.pan]) n?.disconnect(); }; },
  // What stands between. A trunk hides a face, not a voice; walls and earth are another matter.
  shade(w, e, p, x, y, z) {
    const at = q => w.roomAt(q.x, q.z, q.y < -0.5 && w.under(q.x, -2, q.z) ? -2 : q.y)?.id, a = at(e), b = at(p);        // a loudspeaker under the ceiling down there is still down there if (a !== b) { const low = r => r && r !== 'cabin'; if (!low(a) && !low(b)) return w.cabin?.door?.open || w.cabin?.door?.k > 0.3 ? 0.55 : 0.95; if (low(a) && low(b)) return a === 'cellar' || b === 'cellar' ? 1.1 : 0.7; return (a === 'cellar' && b === 'cabin') || (a === 'cabin' && b === 'cellar') ? (w.hatchOpen ? 0.6 : 1) : 1.4; }
    const dx = x - e.x, dy = y - e.y, dz = z - e.z, l = Math.hypot(dx, dy, dz) || 1, h = w.ray(e.x, e.y, e.z, dx / l, dy / l, dz / l, l, 'sight'); return !h ? 0 : h.c.tag === 'trunk' ? 0.12 : a ? 0.6 : 0.4;
  },
  // ---------- for the story
  near(name, { gain = 1, side = Math.random() < 0.5 ? -1 : 1, rate = 1 } = {}) { const [x, z] = flat(this._f), s = Math.sign(side) || 1, o = { x: -x * 0.42 - z * 0.34 * s, y: -0.06, z: -z * 0.42 + x * 0.34 * s }, e = this._e, h = this.play(name, { pos: { x: e.x + o.x, y: e.y + o.y, z: e.z + o.z }, gain: gain * 0.7, rate }); if (h) (this.close ||= []).push({ h, o, t: 7 }); return h; },
  follow(k = true) { if (!k && k !== 0) { this.tail = null; return; } k = k === true ? 0.45 : clamp(+k); if (this.tail) this.tail.k = k; else this.tail = { k, last: -9, gap: 0.6, due: [], way: [] }; },
  dead(secs = 0.5) { this.gone = true; this.fall = Math.max(0.08, secs || 0.5); this._call?.stop(); this._call = null; },
  alive(secs = 10) { this.gone = false; this.rise = Math.max(0.1, secs || 10); },
  // one of your own steps was heard: half a beat later comes the other. If yours do not go on, there is one more all the same
  stepped(name, gain, no) { const t = this.ctx.currentTime; this.boot = { name, no, t }; const F = this.tail; if (!F) return; const d = t - F.last; if (d < 1.3) F.gap = clamp(d, 0.28, 0.95); F.last = t; const n = 'step_other', g = Math.max(0.25, gain); F.due = F.due.filter(x => !x.late); F.due.push({ t: t + F.gap * (0.5 + Math.random() * 0.09), n, g }, { t: t + F.gap * (1.62 + Math.random() * 0.12), n, g: g * 0.85, late: true }); },
  // the ground under somebody else, and, if you have just stepped on the same, the very step you took
  ground(p) { const w = this.world, low = p.y < -0.5 && w.under?.(p.x, -2, p.z); return 'step_' + (w.stepOn?.({ x: p.x, z: p.z, y: low ? -2.8 : p.y, level: low ? -1 : 0 }) || 'forest'); },
  behind(d) { const [x, z] = flat(this._f), e = this._e; return { x: e.x - x * d, y: e.y - 1.35, z: e.z - z * d }; },
  sameStep(name) { const b = this.boot; return b && b.name === name && this.ctx.currentTime - b.t < 1.4 ? b.no : null; },
  // Somebody else walking a good way off is no clock: one foot is heavier and comes late, some steps are hardly there, a toe drags. The sound
  // needs its time to get here. Once a night, some way into such a walk, he kicks a stone. Returns what play() needs: gain and seconds late
  gait(p) {
    const e = this._e, d = Math.hypot(p.x - e.x, p.z - e.z); if (d < 14) return null; const t = this.ctx.currentTime; let W = this.walk; if (!W || t - W.t > 3) W = this.walk = { n: 0, lame: Math.random() < 0.5 ? 0 : 1, by: 0.035 + Math.random() * 0.035, at: 6 + Math.floor(Math.random() * 7) }; W.t = t; W.n++; const lame = W.n % 2 === W.lame, q = Math.random();
    if (!this.kicked && W.n >= W.at && (p.x - e.x) * this._f.x + (p.z - e.z) * this._f.z > d * 0.3) { this.kicked = true; this.play('stone_kick', { pos: { x: p.x, y: p.y, z: p.z } }); }
    return { late: d / 340 + (lame ? W.by : 0) + Math.random() * 0.06, gain: (lame ? 0.72 : 1.16) * (q < 0.12 ? 0.35 : q > 0.9 ? 1.5 : 0.75 + Math.random() * 0.5) };
  },
  // something that goes by: the sound travels from a to b in secs
  pass(name, a, b, secs = 3, { gain = 1, rate = 1 } = {}) { const h = this.play(name, { pos: a, gain, rate }); if (h) (this.going ||= []).push({ h, a: { x: a.x, y: a.y, z: a.z }, b: { x: b.x, y: b.y, z: b.z }, t: 0, secs }); return h; },
  _tail(t, e) {
    const F = this.tail, W = F.way, p = W.at(-1); if (!p || Math.hypot(p.x - e.x, p.z - e.z) > 0.4) { W.push({ x: e.x, y: e.y - 1.35, z: e.z }); if (W.length > 40) W.shift(); }
    while (F.due.length && F.due[0].t <= t) { const q = F.due.shift(), d = lerp(11.5, 2.6, F.k), i = W.length - 1 - Math.round(d / 0.42); let P = W[i]; if (!P) { const [x, z] = flat(this._f); P = { x: e.x - x * d, y: e.y - 1.35, z: e.z - z * d }; } this.play(q.n, { pos: { x: P.x + Math.random() * 0.4 - 0.2, y: P.y, z: P.z + Math.random() * 0.4 - 0.2 }, gain: q.g * (0.97 + 0.09 * (d - 2.6)), rate: 0.95 }); }
  },
  still() { for (const v of [...this.placed]) this._end(v); for (const n in this.flats || {}) { const F = this.flats[n]; if (F.src) { F.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015); this._cut(F); } } this._fresh(); this._wild = null; this.asked.clear(); },
  _fresh() { this.tail = null; this.close = []; this.going = []; this.walk = null; this.kicked = false; this.gone = false; this.life = 1; this.gust = 0; this.sing = null; this._gu = null; this._nextW = 7; this._call = null; },

  // ---------- the living forest, every frame
  outdoors(dt, v, low, G) {
    const c = this.ctx, w = G.world, e = this._e, t = c.currentTime, now = performance.now(); if (!this.grown) return;
    if (w !== this._wild) { for (const x of [...this.placed]) if (x.born < (this._seen || 0)) this._end(x); this._fresh(); this._wild = w; } this._seen = now;                     // a new night: what belonged to the last one is over; what the new one has already placed stays
    this.life = clamp(this.life + (this.gone ? -dt / (this.fall || 0.5) : dt / (this.rise || 10))); const life = this.life * this.life, room = w.roomAt(e.x, e.z, e.y)?.id, open = room ? { cabin: 0.32, cellar: 0.08 }[room] ?? 0 : 1, cut = room ? 520 : 9000, ask = (n, d) => (this.asked.has(n) ? v[n] : d);
    let near = 99; for (const a of G.aliens || []) if (a.active && a.pose !== 'pen') near = Math.min(near, Math.hypot(a.pos.x - e.x, a.pos.z - e.z)); const shy = clamp((near - 9) / 22);
    // a gust every half minute or so: it is heard coming, passes over, and leaves
    const g = this._gu ||= { t: 0, len: 9, wait: 5, side: 1 }; if (g.wait > 0) g.wait -= dt; else if ((g.t += dt / g.len) >= 1) Object.assign(g, { t: 0, len: 7 + Math.random() * 8, wait: 9 + Math.random() * 24, side: Math.random() < 0.5 ? -1 : 1, top: 0.5 + Math.random() * 0.5 });
    const u = g.wait > 0 ? 0 : g.t; this.gust = u ? (u < 0.4 ? Math.sin(u / 0.4 * Math.PI / 2) ** 2 : Math.cos((u - 0.4) / 0.6 * Math.PI / 2) ** 2) * (g.top ?? 0.8) : 0; const lw = w.landscape?.wind; if (lw > 0.3) this.gust = Math.max(this.gust, clamp((lw - 0.25) / 0.75)); const wind = ask('wind', 0.32) * life * open;
    this.L.wind.out.gain.setTargetAtTime(wind * 0.2, t, this.gone ? 0.12 : 0.7); this._level('tops', wind * (0.14 + 1.05 * this.gust), this.gone ? 0.12 : 0.5, cut, u ? g.side * 0.55 * Math.cos(u * Math.PI) : 0);
    const cr = ask('crickets', 0.6) * life * open; this.L.crickets.out.gain.setTargetAtTime(cr * shy * 0.11, t, this.gone || shy < 0.3 || cr < 0.02 ? 0.05 : 1.2);
    this._level('night', ask('night', 0.7) * life * Math.max(open, 0.12), this.gone ? 0.12 : 0.8, cut); for (const n of ['whisper', 'weep', 'fence', 'gate_motor']) this._level(n, v[n], 0.4);
    for (const n of ['hum', 'exposure', 'sub', 'tension', 'chase']) this.L[n].out.gain.setTargetAtTime(0, t, 0.05); const strain = v.tension; this._level('drone_low', Math.max(v.drone_low, v.sub * 0.8, strain * 0.95), 1, 260 + 1500 * strain * strain); this._level('blood', v.chase, v.chase ? 0.15 : 0.6); const under = room === 'hall' || room === 'control' ? 0.55 : 0; this._level('neon', ask('neon', under), 0.03); this._level('vent', ask('vent', under), 0.5);
    this._insects(dt, G, cr, near); this._forestCalls(dt, G, w, e, room, life, ask('night', 0.7), near); if (this.tail) this._tail(t, e);
    if (this.close?.length) this.close = this.close.filter(q => { q.h.move({ x: e.x + q.o.x, y: e.y + q.o.y, z: e.z + q.o.z }); return (q.t -= dt) > 0 || q.h.playing; });
    if (this.going?.length) this.going = this.going.filter(q => { const u = Math.min(1, (q.t += dt) / q.secs); q.h.move({ x: lerp(q.a.x, q.b.x, u), y: lerp(q.a.y, q.b.y, u), z: lerp(q.a.z, q.b.z, u) }); return u < 1; });
    if ((this._occW = (this._occW || 0) + dt) > 0.09) { this._occW = 0; for (const x of [...this.placed]) { if (x.brief && now - x.touch > 15000) { this._end(x, 4); x.lapsed = true; } else if (!x.s) this._wake(x); else if (x.pos) this._occlude(x); } }
  },
  // Four singers in the undergrowth, each where it sits. One stops when you come too near, all stop where something else is, and they are slow to trust again
  _insects(dt, G, level, near) {
    const e = this._e, w = G.world, S = this.sing ||= Array.from({ length: 4 }, (_, i) => ({ kind: ['bush_a', 'bush_c', 'bush_b', 'bush_c'][i], h: null, wait: 1.5 * i, on: false, x: 0, z: 0 })); if ((this._inT = (this._inT || 0) - dt) > 0) return; this._inT = 0.15;
    for (const s of S) {
      let d = s.h ? Math.hypot(s.x - e.x, s.z - e.z) : 99; if (d > 40) { s.h?.stop(1); s.h = null; if (level < 0.02 || !this.bufs?.[s.kind]) continue; const [x, z] = flat(this._f), a = Math.atan2(z, x) + (Math.random() - 0.5) * 4.4, r = 13 + Math.random() * 17; s.x = e.x + Math.cos(a) * r; s.z = e.z + Math.sin(a) * r; if (w.roomAt(s.x, s.z, 1)) continue; s.h = this.voice(s.kind, { x: s.x, y: w.groundAt(s.x, s.z, 0) + (s.kind === 'bush_a' ? 2.6 : 0.4), z: s.z }, { gain: 0, rate: 0.93 + Math.random() * 0.1 }); s.on = false; s.wait = 2 + Math.random() * 5; s.g = 0.5 + Math.random() * 0.5; d = r; }
      let other = 99; for (const a of G.aliens || []) if (a.active && a.pose !== 'pen') other = Math.min(other, Math.hypot(a.pos.x - s.x, a.pos.z - s.z)); const p = G.player, scared = d < (p.moving ? p.running ? 9 : 5.5 : 2) || other < 17 || near < 11 || level < 0.02;
      if (scared) { if (s.on || s.wait < 6) s.wait = 7 + Math.random() * 13; s.on = false; } else if (!s.on && (s.wait -= 0.15) < 0) s.on = true;
      s.h.gain(s.on ? s.g * level * 1.5 : 0); const v = s.h.v; if (!s.on && v.s && s.was) { v.a.gain.cancelScheduledValues(0); v.a.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02); } s.was = s.on;
    }
  },
  // Things that are only the forest. Seldom, never close, never in the first minute anything to be afraid of
  _forestCalls(dt, G, w, e, room, life, level, near) {
    if (life < 0.6 || room || level < 0.05 || (this.asked.has('crickets') && this.loops.crickets < 0.03)) { this._call?.stop(); this._call = null; this._nextW = Math.max(this._nextW, 5); return; } if ((this._nextW -= dt * (0.5 + level * 0.7) * (near < 25 ? 0.35 : 1)) > 0) return; this._nextW = 9 + Math.random() * 17;
    const a = Math.random() * TAU, at = (r, y) => { const x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r; return { x, y: w.groundAt(x, z, 0) + y, z }; }, wet = w.plan?.bog?.(e.x, e.z) > 0.4, q = Math.random() - this.gust * 0.35, say = (n, r, y, gain) => { this._call = this.play(n, { pos: at(r, y), gain }); };
    this._lakeW = (this._lakeW ?? 90) - 17; if (wet) { if (q < 0.12 && this._lakeW < 0) { this._lakeW = 240; return say('lake_call', 34, 2, 3); } if (q < 0.55) return say('bog_bubble', 4 + Math.random() * 8, 0, 1.3); if (q < 0.62) return say('splash', 24, 0, 0.8); return say('owl', 38, 8, 2.4); }
    if (q < 0.34) say('tree_creak', 9 + Math.random() * 12, 5, 1.2); else if (q < 0.56) say('cone_drop', 6 + Math.random() * 9, 0.2, 1.3); else if (q < 0.7) say('owl', 26 + Math.random() * 14, 9, 2.1); else if (q < 0.82) say('trunk_knock', 32 + Math.random() * 16, 3, 1.7); else if (q < 0.93) say('twig', 13 + Math.random() * 9, 0.2, 1); else say('brush', 14 + Math.random() * 8, 0.3, 0.8);
  },
};
// The same Audio3 serves every game, and each of the wild ones hangs habits of its own on it. enter() adds a game's sounds, once; take() is called every time a game is
// opened: the habits of the last one are taken down and these put up. What has been made stays, under its own names. The house needs neither: it never asks for them.
export function enter(audio, id, shots, loops, own) {
  if ((audio.games ||= {})[id]) return; audio.games[id] = own;
  if (!audio.asked) { audio.asked = new Set(); const set = audio.set; audio.set = function (n, v) { this.asked.add(n); set.call(this, n, v); }; }          // what nobody has asked for keeps a level of its own (night, wind, insects; neon and vent below)
  take(audio, id, own); audio.extend(shots, loops, own);
}
export function take(audio, id, own = audio.games?.[id]) {
  if (!own || audio.game === id) return; for (const k in audio.games?.[audio.game] || {}) if (!(k in own)) delete audio[k];
  Object.assign(audio, own); audio.game = id; audio.wildReady = audio.grown?.[id] === 2; audio._fresh();
}
export function loadSounds(audio) {
  const shots = {}; for (const n in SHOTS) { const { d, n: k, L, wet, carry, worn } = SHOTS[n]; shots[n] = { d, n: k, L, wet, carry, worn }; } for (const n in LOOPS) shots[n] = { d: LOOPS[n].d, wet: n.startsWith('bush') ? 0.8 : 1.2, loop: true }; for (const n in PLACED) shots[n] ??= { wet: 1.2, loop: true };
  enter(audio, 'woods', shots, PLAIN, OWN);
}
export const useSounds = audio => take(audio, 'woods');
