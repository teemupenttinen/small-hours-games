// Sculpts the body of the dark (js/office/fears/dark.js) and writes assets/office/dark-body.bin: node tools/office/dark-body.mjs
// Somebody from an office, as an evening shadow draws one: all length, hardly any width. The suit has been wet for a long time and is too short for it by now. Built from distance functions, meshed with surface nets, weighted to bones by distance.
// Metres, y up, facing +z, +x is its left. The hands are meshed finer than the rest and sit over the ends of the arms.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/office/dark-body.bin');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, mir = a => [-a[0], a[1], a[2]];
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);

// ---------- bones ----------
const J = { hips: [0, 1.30, 0], spine: [0, 1.46, -0.012], chest: [0, 1.70, -0.022], neck: [0, 1.985, -0.03], head: [0, 2.12, -0.008] }, PAR = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck' }, END = { head: [0, 2.38, 0.02] };
const S0 = [0.158, 1.925, -0.025], E0 = add(S0, nrm([0.375, -0.927, -0.02]), 0.50), W0 = add(E0, nrm([0.27, -0.96, 0.07]), 0.54), HD = nrm([0.22, -0.97, 0.08]);
const PALM = nrm(sub([-1, 0, -0.12], mul(HD, dot([-1, 0, -0.12], HD)))), THUMB = nrm(cross(PALM, HD));     // palm to the thigh, thumb to the front (left hand)
const hp = (a, s, n) => add(add(add(W0, HD, a), THUMB, s), PALM, n);                                      // a point of the left hand: along, to the thumb side, out of the palm
// each finger: root on the hand, length of its three bones, where it points (sideways)
const FING = { i: [0.118, 0.031, [0.098, 0.066, 0.045], 0.10], m: [0.124, 0.008, [0.110, 0.076, 0.049], 0.015], r: [0.118, -0.014, [0.102, 0.071, 0.047], -0.07], p: [0.107, -0.034, [0.078, 0.053, 0.040], -0.17], t: [0.034, 0.030, [0.058, 0.060, 0.046], 0.62] };
const L = { hips: [0.082, 1.265, 0], knee: [0.098, 0.685, 0.022], ankle: [0.104, 0.085, -0.03], toe: [0.118, 0.022, 0.15] };
for (const s of ['L', 'R']) {
  const f = s === 'L' ? a => a : mir, B = (n, at, par, end) => { J[n + s] = f(at); PAR[n + s] = par; if (end) END[n + s] = f(end); };
  B('uarm', S0, 'chest'); B('farm', E0, 'uarm' + s); B('hand', W0, 'farm' + s, hp(0.12, 0, 0));
  for (const k in FING) { const [a, si, l, sp] = FING[k], d = nrm(add(HD, THUMB, sp)); let p = hp(a, si, k === 't' ? 0.012 : 0); l.forEach((q, i) => { const e = add(p, d, q); B(k + (i + 1), p, i ? k + i + s : 'hand' + s, i === 2 ? e : null); p = e; }); }
  B('thigh', L.hips, 'hips'); B('shin', L.knee, 'thigh' + s); B('foot', L.ankle, 'shin' + s, L.toe);
}
const NAMES = Object.keys(J), childOf = n => { const c = NAMES.filter(m => PAR[m] === n); return END[n] || (c.length ? J[{ hips: 'spine', chest: 'neck' }[n] || c[0]] : add(J[n], [0, 0.1, 0])); };

// ---------- shapes ----------
const cone = (p, a, b, ra, rb) => { const ba = sub(b, a), pa = sub(p, a), h = clamp(dot(pa, ba) / dot(ba, ba)); return len(add(pa, ba, -h)) - lerp(ra, rb, h); };       // a capsule that thins out
const muscle = (p, a, b, ra, rm, rb, at = 0.4) => { const ba = sub(b, a), pa = sub(p, a), h = clamp(dot(pa, ba) / dot(ba, ba)), r = h < at ? lerp(ra, rm, Math.sin(h / at * Math.PI / 2)) : lerp(rb, rm, Math.cos((h - at) / (1 - at) * Math.PI / 2)); return len(add(pa, ba, -h)) - r; };
const ell = (p, c, r) => { const q = sub(p, c), k0 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]), k1 = Math.hypot(q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2); return k0 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
const ball = (p, c, r) => len(sub(p, c)) - r;

function limbs(P) { // both sides at once: |x|
  const p = [Math.abs(P[0]), P[1], P[2]]; let d = 9;
  // arm: a cord of muscle on the bone, the elbow wider than what it joins
  d = muscle(p, S0, E0, 0.034, 0.034, 0.0215, 0.3); d = smin(d, muscle(p, E0, W0, 0.0235, 0.0275, 0.0165, 0.22), 0.012); d = smin(d, ball(p, add(E0, [0.004, 0, -0.016]), 0.0215), 0.018); d = smin(d, ball(p, add(W0, [0.012, 0.012, -0.004]), 0.0155), 0.014);
  // leg
  let l = muscle(p, L.hips, L.knee, 0.062, 0.064, 0.036, 0.25); l = smin(l, muscle(p, add(L.knee, [0, 0, -0.012]), L.ankle, 0.033, 0.041, 0.021, 0.24), 0.02); l = smin(l, ell(p, add(L.knee, [0, 0.004, 0.018]), [0.034, 0.042, 0.028]), 0.02); l = smin(l, ball(p, add(L.ankle, [0.021, 0, 0]), 0.017), 0.02); l = smin(l, ball(p, add(L.ankle, [-0.018, 0.012, 0.003]), 0.016), 0.02);
  l = smin(l, cone(p, add(L.ankle, [0, -0.035, -0.035]), add(L.ankle, [0.002, -0.02, 0.05]), 0.028, 0.026), 0.03); for (let i = 0; i < 5; i++) { const x = 0.078 + i * 0.0185, z = 0.17 - Math.abs(i - 1) * 0.012; l = smin(l, cone(p, [0.1 + (i - 2) * 0.009, 0.045, 0.03], [x, 0.018, z - 0.05], 0.016, 0.0115), 0.016); l = smin(l, cone(p, [x, 0.018, z - 0.05], [x + (i - 2) * 0.003, 0.0105, z], 0.0105, 0.0075), 0.007); }
  return [d, l, p];
}
function trunk(P) {
  const p = [Math.abs(P[0]), P[1], P[2]], y = P[1];
  // ribs: a long narrow cage, open at the bottom; the belly has fallen in under it
  let d = ell(P, [0, 1.735, -0.012], [0.128, 0.265, 0.093]); { const q = Math.atan2(p[2] + 0.012, p[0]), w = y - 0.055 * Math.sin(q) + 0.10 * Math.max(0, p[2]) * 1.0; const on = clamp((y - 1.50) / 0.08) * clamp((1.89 - y) / 0.09) * (0.35 + 0.65 * clamp(p[0] / 0.05)); d -= 0.0042 * on * Math.pow(0.5 + 0.5 * Math.cos(w * Math.PI * 2 / 0.038), 1.4) - 0.002 * on; }
  let b = cone(P, [0, 1.52, -0.028], [0, 1.30, -0.018], 0.058, 0.062); b = smin(b, ell(P, [0, 1.285, -0.008], [0.098, 0.082, 0.072]), 0.05); b = smin(b, cone(p, [0.045, 1.335, 0.035], [0.098, 1.355, 0.004], 0.013, 0.015), 0.022); d = smin(d, b, 0.055);
  d = smax(d, -ell(P, [0, 1.455, 0.112], [0.085, 0.105, 0.068]), 0.05); d = smax(d, -ell(P, [0, 1.80, 0.105], [0.013, 0.13, 0.024]), 0.02);
  // shoulders: collar bones, blades, the yoke between
  d = smin(d, cone(p, [0.012, 1.905, 0.045], [0.146, 1.942, -0.012], 0.0095, 0.0115), 0.018); d = smin(d, cone(p, [0.02, 1.955, -0.035], S0, 0.034, 0.036), 0.04); d = smin(d, ball(p, S0, 0.039), 0.03); { const q = sub(p, [0.082, 1.80, -0.098]); d = smin(d, ell([q[0] * 0.94 + q[1] * 0.34, q[1] * 0.94 - q[0] * 0.34, q[2]], [0, 0, 0], [0.036, 0.085, 0.014]), 0.02); }
  for (let i = 0; i < 19; i++) { const t = i / 18, yy = lerp(1.24, 2.02, t); d = smin(d, ball(P, [0, yy, -0.066 - 0.036 * Math.sin(t * Math.PI * 0.93) + 0.034 * t * t], 0.0105), 0.017); }
  // neck, its cords
  d = smin(d, cone(P, [0, 1.95, -0.03], [0, 2.15, -0.018], 0.040, 0.034), 0.03); d = smin(d, cone(p, [0.012, 1.925, 0.034], [0.05, 2.15, -0.012], 0.0085, 0.010), 0.012);
  // head: long, small. The face is there, under something drawn tight over it: hollows for the eyes, and a mouth that is open below the skin
  let h = ell(P, [0, 2.282, -0.008], [0.071, 0.103, 0.092]); h = smin(h, ell(P, [0, 2.20, 0.026], [0.050, 0.085, 0.060]), 0.05); h = smin(h, ell(P, [0, 2.138, 0.050], [0.026, 0.024, 0.026]), 0.04); h = smin(h, cone(p, [0.047, 2.228, 0.050], [0.062, 2.236, 0.008], 0.010, 0.009), 0.025); h = smin(h, cone(p, [0.012, 2.288, 0.082], [0.046, 2.286, 0.062], 0.008, 0.008), 0.02); h = smin(h, cone(P, [0, 2.272, 0.080], [0, 2.226, 0.092], 0.006, 0.010), 0.018);
  h = smax(h, -ell(p, [0.029, 2.259, 0.096], [0.0195, 0.0175, 0.027]), 0.014); h = smax(h, -ell(P, [0, 2.176, 0.098], [0.0165, 0.030, 0.026]), 0.016); h = smax(h, -ell(p, [0.058, 2.195, 0.052], [0.018, 0.035, 0.03]), 0.03);
  return smin(d, h, 0.02);
}
// ---------- the suit ----------
const hsh = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }, sm = t => t * t * (3 - 2 * t);
const vn = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = sm(x - i), g = sm(y - j), h = sm(z - k), L2 = (a, b, c, d) => lerp(lerp(a, b, f), lerp(c, d, f), g); return lerp(L2(hsh(i, j, k), hsh(i + 1, j, k), hsh(i, j + 1, k), hsh(i + 1, j + 1, k)), L2(hsh(i, j, k + 1), hsh(i + 1, j, k + 1), hsh(i, j + 1, k + 1), hsh(i + 1, j + 1, k + 1)), h); };
const crease = (x, y, z) => { const n = 1 - Math.abs(2 * vn(x, y, z) - 1); return n * n; };                                // sharp ridges with soft valleys, as wet cloth lies
const HEM = add(E0, sub(W0, E0), 0.60);                                                                                 // where the sleeves end
function suit(P) {
  const s = P[0] < 0 ? 7.3 : 0, p = [Math.abs(P[0]), P[1], P[2]], y = P[1]; let d = 9;
  // trousers: they cling to the shin in front and hang free behind
  if (y < 1.40) { const lean = 0.012 * Math.sin(y * 9 + s); let l = muscle(p, add(L.hips, [0.004, 0.03, -0.004]), add(L.knee, [0.004 + lean, 0, 0.004]), 0.082, 0.083, 0.057, 0.2); l = smin(l, muscle(p, add(L.knee, [0.004 + lean, 0, 0.004]), [0.112, 0.235, -0.028], 0.057, 0.060, 0.054, 0.4), 0.02); l -= 0.013 * crease(p[0] * 11 + s, y * 7 - p[2] * 9 + s, p[2] * 11) - 0.006 + 0.007 * crease(p[0] * 26, y * 21 + p[2] * 20 + s, p[2] * 24 + s) * clamp(1 - Math.abs(y - 0.66) / 0.14) + 0.006 * crease(p[0] * 20 + s, y * 30, p[2] * 20) * clamp((0.42 - y) / 0.15); l = smax(l, 0.212 + 0.010 * Math.sin(P[2] * 40 + s) - y, 0.008); d = l; }
  // jacket: narrow shoulders, open at the neck, the hem hanging in the wet
  if (y > 1.02) { const t = clamp((y - 1.10) / 0.86), rx = lerp(0.150, 0.158, t) - 0.022 * Math.exp(-(((y - 1.50) / 0.14) ** 2)), rz = lerp(0.112, 0.108, t) - 0.012 * Math.exp(-(((y - 1.48) / 0.12) ** 2)), q = [P[0], P[2] + 0.014 + 0.028 * t * t]; let j = (Math.hypot(q[0] / rx, q[1] / rz) - 1) * Math.min(rx, rz) * 0.93;
    j = smax(j, y - (1.985 - 0.30 * Math.max(0, p[0] - 0.05)), 0.05); j = smin(j, cone(p, [0.06, 1.945, -0.035], add(S0, [0.004, 0.004, 0]), 0.050, 0.047), 0.04);
    j -= 0.016 * crease(P[0] * 9 + 3, y * 4.2 + p[0] * 7, P[2] * 9) * clamp((1.80 - y) / 0.25) - 0.006 + 0.007 * crease(P[0] * 22, y * 13 - p[0] * 22, P[2] * 20) * clamp(1 - Math.abs(y - 1.50) / 0.20);
    // the front: one side over the other below the button, a long narrow opening above it, lapels folded back
    const w = clamp((y - 1.50) / 0.47) * 0.052 + 0.004, f = P[2] > 0 ? Math.abs(P[0] - (y < 1.50 ? 0.018 + 0.10 * Math.max(0, 1.36 - y) : 0)) - w * (y < 1.36 ? 1 + 9 * (1.36 - y) : 1) : 9; j = smax(j, -(Math.max(f, -P[2])), 0.007); if (y > 1.50 && P[2] > 0) { const e = Math.abs(p[0] - w - 0.021 - 0.012 * clamp((y - 1.66) / 0.12) * clamp((1.80 - y) / 0.05)); j -= 0.0065 * clamp(1 - Math.max(0, e - 0.016) / 0.005); }
    j = smax(j, 1.085 + 0.014 * Math.sin(P[0] * 31 + P[2] * 17) - y, 0.008); j = smin(j, Math.max(cone(p, [0, 2.005, -0.075], [0.050, 1.955, 0.030], 0.017, 0.012), -9), 0.012); d = smin(d, j, 0.006); }
  // sleeves, half way down the forearm
  { let a = muscle(p, S0, E0, 0.049, 0.049, 0.040, 0.2); a = smin(a, muscle(p, E0, HEM, 0.041, 0.042, 0.037, 0.3), 0.012); const k = clamp(1 - len(sub(p, E0)) / 0.16); a -= 0.010 * crease(p[0] * 13 + s, y * 9 + s, p[2] * 15) - 0.004 + 0.007 * k * crease(p[0] * 24 + s, y * 34 + p[2] * 24, p[2] * 18); a = smax(a, dot(sub(p, HEM), nrm(sub(W0, E0))) - 0.004 * Math.sin(p[2] * 90 + s), 0.006); d = y > 1.86 ? smin(d, a, 0.03) : smin(d, a, 0.006); }
  return d;
}
function body(P) { const y = P[1], [a, l, p] = limbs(P); let t = y > 1.12 ? trunk(P) : 9; t = smin(t, l, 0.03); t = smin(t, a, p[1] > 1.80 ? 0.035 : 0.004); return Math.min(t, suit(P)); }
function hand(p, only) { // the left one
  let d = smin(cone(p, hp(-0.10, 0, 0), hp(-0.02, 0, 0), 0.0205, 0.0172), cone(p, hp(-0.02, 0, 0), hp(0.03, 0, 0), 0.0172, 0.019), 0.02);
  if (!only) { d = smin(d, ball(p, add(W0, [0.012, 0.012, -0.004]), 0.0150), 0.014); d = smin(d, cone(p, hp(0.018, 0.016, 0), hp(0.108, 0.026, 0), 0.0135, 0.0125), 0.02); d = smin(d, cone(p, hp(0.018, 0, 0), hp(0.112, 0.006, 0), 0.0145, 0.0125), 0.02); d = smin(d, cone(p, hp(0.016, -0.012, 0), hp(0.10, -0.022, 0), 0.0135, 0.0115), 0.02); d = smin(d, cone(p, hp(0.02, 0.02, 0.006), hp(0.052, 0.036, 0.012), 0.013, 0.0125), 0.022); d = smax(d, -ell(p, hp(0.07, 0, 0.034), [0.026, 0.03, 0.022]), 0.02); }
  let best = 'hand', bd = d;
  for (const k in FING) { const [a, si, l, sp] = FING[k], dir = nrm(add(HD, THUMB, sp)); let q = hp(a, si, k === 't' ? 0.012 : 0), f = 9; const r0 = k === 't' ? 0.0100 : k === 'p' ? 0.0078 : 0.0090; const n1 = PALM;
    if (k !== 't') f = cone(p, hp(0.02, si * 0.55, -0.0125), add(q, n1, -0.0085), 0.0030, 0.0042);          // the tendon on the back of the hand
    l.forEach((w, i) => { const e = add(q, dir, w), r = r0 * [1, 0.86, 0.72][i]; f = smin(f, muscle(p, q, e, r, r * 0.86, r * (i === 2 ? 0.42 : 0.8), 0.1), 0.006); f = smin(f, ball(p, add(q, n1, -0.0014), r * 1.17), 0.006); q = e; });
    const tip = q, nail = cone(p, add(add(tip, dir, -0.013), n1, -0.0034), add(add(tip, dir, 0.0075), n1, -0.0012), 0.0033, 0.0014); f = smin(f, nail, 0.002);
    d = smin(d, f, 0.009); if (f < bd) { bd = f; best = k; } }
  return only ? best : d;
}

// ---------- surface nets ----------
function mesh(f, lo, hi, h, keep) {
  const N = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), id = (i, j, k) => i + N[0] * (j + N[1] * k), F = new Float32Array(N[0] * N[1] * N[2]);
  // coarse first: a block far from the surface is not looked at closely
  const Q = 6; for (let k = 0; k < N[2]; k += Q) for (let j = 0; j < N[1]; j += Q) for (let i = 0; i < N[0]; i += Q) { const c = f([lo[0] + (i + Q / 2) * h, lo[1] + (j + Q / 2) * h, lo[2] + (k + Q / 2) * h]), near = Math.abs(c) < Q * h * 1.7; for (let z = k; z < Math.min(N[2], k + Q); z++) for (let y = j; y < Math.min(N[1], j + Q); y++) for (let x = i; x < Math.min(N[0], i + Q); x++) F[id(x, y, z)] = near ? f([lo[0] + x * h, lo[1] + y * h, lo[2] + z * h]) : c; }
  const at = new Int32Array(F.length).fill(-1), pos = [], idx = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) { const v = C.map(c => F[id(i + c[0], j + c[1], k + c[2])]), m = v.filter(x => x < 0).length; if (!m || m === 8) continue; let s = [0, 0, 0], n = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); for (let c = 0; c < 3; c++) s[c] += lerp(C[a][c], C[b][c], t); n++; } at[id(i, j, k)] = pos.length; pos.push([lo[0] + (i + s[0] / n) * h, lo[1] + (j + s[1] / n) * h, lo[2] + (k + s[2] / n) * h]); }
  for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) { const a = F[id(i, j, k)] < 0; for (let c = 0; c < 3; c++) { const o = [[1, 0, 0], [0, 1, 0], [0, 0, 1]][c]; if (a === F[id(i + o[0], j + o[1], k + o[2])] < 0) continue; const u = [[0, 1, 0], [0, 0, 1], [1, 0, 0]][c], w = [[0, 0, 1], [1, 0, 0], [0, 1, 0]][c], q = (x, y) => at[id(i - u[0] * x - w[0] * y, j - u[1] * x - w[1] * y, k - u[2] * x - w[2] * y)], A = q(0, 0), B = q(1, 0), D = q(1, 1), G = q(0, 1); if (Math.min(A, B, D, G) < 0) continue; a ? idx.push(A, B, D, A, D, G) : idx.push(A, D, B, A, G, D); } }
  const grad = p => { const e = h * 0.35; return nrm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]); };
  for (const p of pos) for (let n = 0; n < 2; n++) { const g = grad(p), d = f(p); for (let c = 0; c < 3; c++) p[c] -= g[c] * d; }
  const nor = pos.map(grad), ao = pos.map((p, i) => { let o = 0, w = 1; for (const s of [0.006, 0.014, 0.03, 0.06]) { o += w * Math.max(0, s - f(add(p, nor[i], s))) / s; w *= 0.8; } return clamp(1 - o * 0.42); });
  if (!keep) return { pos, nor, ao, idx };
  const map = new Int32Array(pos.length).fill(-1), out = { pos: [], nor: [], ao: [], idx: [] }; for (let t = 0; t < idx.length; t += 3) { const q = [idx[t], idx[t + 1], idx[t + 2]]; if (!q.every(i => keep(pos[i]))) continue; for (const i of q) { if (map[i] < 0) { map[i] = out.pos.length; out.pos.push(pos[i]); out.nor.push(nor[i]); out.ao.push(ao[i]); } out.idx.push(map[i]); } } return out;
}

// ---------- weights ----------
const seg = (p, a, b) => { const ba = sub(b, a), h = clamp(dot(sub(p, a), ba) / dot(ba, ba)); return len(sub(sub(p, a), mul(ba, h))); }, R0 = { hips: 0.07, spine: 0.055, chest: 0.09, neck: 0.03, head: 0.07, uarm: 0.03, farm: 0.022, thigh: 0.05, shin: 0.032, foot: 0.02, hand: 0.018 };
function weigh(p) { const W = []; for (const n of NAMES) { const m = n.match(/^(uarm|farm|thigh|shin|foot|hand)([LR])$/); if (n.length < 4 && !m) continue; if (m && (m[2] === 'L') !== (p[0] > 0)) continue; if (m && /arm|hand/.test(n) && p[1] > 1.2 && p[1] < 1.86 && Math.abs(p[0]) < lerp(0.27, 0.15, (p[1] - 1.2) / 0.66)) continue; W.push([n, 1 / (0.006 + Math.max(0, seg(p, J[n], childOf(n)) - R0[m ? m[1] : n] * 0.75)) ** 3]); } return top(W); }
function weighHand(p) { // p on the left hand
  const k = hand(p, true), along = dot(sub(p, W0), HD); if (k === 'hand' || (k !== 't' && along < 0.085) || (k === 't' && along < 0.03)) { const t = clamp((along + 0.022) / 0.04); return top([['farmL', 1 - t], ['handL', t]]); }
  const l = FING[k][2], b0 = J[k + '1L'], d = nrm(sub(J[k + '2L'], b0)), u = dot(sub(p, b0), d), r = 0.008, w = [1 - clamp((u + r) / (2 * r))]; let at = 0; const edge = [clamp((u + r) / (2 * r)), clamp((u - l[0] + r) / (2 * r)), clamp((u - l[0] - l[1] + r) / (2 * r))]; void at;
  return top([['handL', w[0]], [k + '1L', edge[0] * (1 - edge[1])], [k + '2L', edge[1] * (1 - edge[2])], [k + '3L', edge[2]]]);
}
const top = W => { W = W.filter(w => w[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = W.reduce((a, w) => a + w[1], 0); return W.map(([n, w]) => [n, w / s]); };

function build(hb, hh) {
  const all = { pos: [], nor: [], ao: [], idx: [], w: [] }, put = (m, wf, flip) => { const o = all.pos.length; m.pos.forEach((p, i) => { const q = flip ? mir(p) : p; all.pos.push(q); all.nor.push(flip ? mir(m.nor[i]) : m.nor[i]); all.ao.push(m.ao[i]); all.w.push(wf(p).map(([n, w]) => [flip ? n.replace(/L$/, 'R') : n, w])); }); for (let t = 0; t < m.idx.length; t += 3) all.idx.push(m.idx[t] + o, m.idx[t + (flip ? 2 : 1)] + o, m.idx[t + (flip ? 1 : 2)] + o); };
  put(mesh(body, [-0.62, -0.02, -0.2], [0.62, 2.44, 0.24], hb, p => p[1] > 0.955 || Math.abs(p[0]) < 0.4), weigh);
  const pts = [hp(-0.03, 0, 0), ...Object.keys(FING).flatMap(k => [J[k + '1L'], END[k + '3L']])], lo = [0, 1, 2].map(i => Math.min(...pts.map(p => p[i])) - 0.03), hi = [0, 1, 2].map(i => Math.max(...pts.map(p => p[i])) + 0.03), h = mesh(hand, lo, hi, hh); put(h, weighHand); put(h, weighHand, true); return all;
}
// ---------- the file: [u32 length of the json] json, then the arrays, each at a multiple of 4 ----------
const bufs = [], meta = { bones: NAMES.map(n => [n, PAR[n], J[n].map(x => +x.toFixed(5)), childOf(n).map(x => +x.toFixed(5))]), lo: [-0.7, -0.05, -0.3], R: 2.6, parts: {}, palm: PALM, thumb: THUMB, along: HD }; let size = 0; const push = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; bufs.push(b, Buffer.alloc(pad)); const at = size; size += b.length + pad; return [at, a.length]; };
for (const [name, hb, hh] of [['near', +process.argv[2] || 0.012, +process.argv[3] || 0.0037], ['far', 0.023, 0.0072]]) {
  const m = build(hb, hh), n = m.pos.length, P = new Uint16Array(n * 3), Q = new Int8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4); if (n > 65535) throw new Error('too many corners ' + n);
  m.pos.forEach((p, i) => { for (let c = 0; c < 3; c++) { P[i * 3 + c] = Math.round((p[c] - meta.lo[c]) / meta.R * 65535); Q[i * 4 + c] = Math.round(m.nor[i][c] * 127); } Q[i * 4 + 3] = Math.round(m.ao[i] * 127); let r = 255; m.w[i].forEach(([b, w], k) => { const v = k === m.w[i].length - 1 ? r : Math.min(r, Math.round(w * 255)); r -= v; si[i * 4 + k] = NAMES.indexOf(b); sw[i * 4 + k] = v; }); });
  meta.parts[name] = { pos: push(P), nor: push(Q), si: push(si), sw: push(sw), idx: push(new Uint16Array(m.idx)) }; console.log(name, n, 'corners', m.idx.length / 3, 'triangles');
}
const js = Buffer.from(JSON.stringify(meta)), pad = (4 - js.length % 4) % 4, head = Buffer.alloc(4); head.writeUInt32LE(js.length + pad); fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, Buffer.concat([head, js, Buffer.alloc(pad, 32), ...bufs])); console.log((fs.statSync(OUT).size / 1024).toFixed(0), 'KB');
