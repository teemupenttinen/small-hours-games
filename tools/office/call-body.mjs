// Sculpts the caller (js/office/fears/call.js) and the telephones it goes to, and writes assets/office/call-body.bin: node tools/office/call-body.mjs
// Somebody from the switchboard, in the dust coat of the house, whose neck has grown towards the voices. An old handset has grown in at the left ear, the plate of a loudspeaker over the breastbone, and cords run where a neck has cords anyhow.
// Built from distance functions, meshed with surface nets, weighted to bones by distance. Metres, y up, facing +z, +x is its left. The neck stands straight here; the game bends it.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/office/call-body.bin');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mir = a => [-a[0], a[1], a[2]], TAU = Math.PI * 2;
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const hash = (i, j, k = 0) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }, noise = (x, y, z = 0) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, q = t => t * t * (3 - 2 * t), a = q(f), b = q(g), c = q(h), l = o => lerp(lerp(hash(i, j, k + o), hash(i + 1, j, k + o), a), lerp(hash(i, j + 1, k + o), hash(i + 1, j + 1, k + o), a), b); return lerp(l(0), l(1), c); };

// ---------- bones ----------
const N0 = 1.60, NS = 0.11, NN = 6, J = { hips: [0, 1.06, 0], spine: [0, 1.20, -0.01], chest: [0, 1.38, -0.022] }, PAR = { hips: null, spine: 'hips', chest: 'spine' }, END = {};
for (let i = 1; i <= NN; i++) { J['n' + i] = [0, N0 + (i - 1) * NS, -0.018]; PAR['n' + i] = i > 1 ? 'n' + (i - 1) : 'chest'; } J.head = [0, N0 + NN * NS, -0.018]; PAR.head = 'n' + NN; END.head = [0, 2.47, 0.02];
const S0 = [0.158, 1.505, -0.024], E0 = add(S0, nrm([0.30, -0.95, -0.02]), 0.365), W0 = add(E0, nrm([0.20, -0.97, 0.09]), 0.385), HD = nrm([0.16, -0.98, 0.09]);
const PALM = nrm(sub([-1, 0, -0.12], mul(HD, dot([-1, 0, -0.12], HD)))), THUMB = nrm(cross(PALM, HD)), hp = (a, s, n) => add(add(add(W0, HD, a), THUMB, s), PALM, n);
const FING = { i: [0.098, 0.027, [0.058, 0.040, 0.030], 0.09], m: [0.102, 0.008, [0.064, 0.045, 0.032], 0.01], r: [0.098, -0.011, [0.060, 0.041, 0.031], -0.07], p: [0.089, -0.028, [0.046, 0.031, 0.026], -0.16], t: [0.030, 0.027, [0.044, 0.044, 0.034], 0.62] };
const L = { hips: [0.085, 1.03, 0], knee: [0.092, 0.565, 0.018], ankle: [0.096, 0.095, -0.035], toe: [0.108, 0.03, 0.14] };
for (const s of ['L', 'R']) { const f = s === 'L' ? a => a : mir, B = (n, at, par, end) => { J[n + s] = f(at); PAR[n + s] = par; if (end) END[n + s] = f(end); };
  B('uarm', S0, 'chest'); B('farm', E0, 'uarm' + s); B('hand', W0, 'farm' + s, hp(0.1, 0, 0)); for (const k in FING) { const [a, si, l, sp] = FING[k], d = nrm(add(HD, THUMB, sp)); let p = hp(a, si, k === 't' ? 0.011 : 0); l.forEach((q, i) => { const e = add(p, d, q); B(k + (i + 1), p, i ? k + i + s : 'hand' + s, i === 2 ? e : null); p = e; }); }
  B('thigh', L.hips, 'hips'); B('shin', L.knee, 'thigh' + s); B('foot', L.ankle, 'shin' + s, L.toe); }
const SK = 8, SKY = [1.0, 0.67, 0.34]; for (let i = 0; i < SK; i++) { const a = i * TAU / SK, d = [Math.sin(a) * 0.17, 0, Math.cos(a) * 0.14]; J[`sk${i}a`] = [d[0], SKY[0], d[2]]; PAR[`sk${i}a`] = 'hips'; J[`sk${i}b`] = [d[0] * 1.12, SKY[1], d[2] * 1.12]; PAR[`sk${i}b`] = `sk${i}a`; END[`sk${i}b`] = [d[0] * 1.3, SKY[2], d[2] * 1.3]; }
// three handsets hang at the hips
const HANG = { pA: { at: [0.148, 1.105, -0.105], l: 0.26, tw: 0.4 }, pB: { at: [-0.178, 1.09, 0.03], l: 0.40, tw: 2.0 }, pC: { at: [0.02, 1.12, -0.15], l: 0.17, tw: 3.3 } }; for (const n in HANG) { J[n] = HANG[n].at; PAR[n] = 'hips'; END[n] = add(HANG[n].at, [0, -0.4, 0]); }
const NAMES = Object.keys(J), childOf = n => { const c = NAMES.filter(m => PAR[m] === n); return END[n] || (c.length ? J[{ hips: 'spine', chest: 'n1' }[n] || c[0]] : add(J[n], [0, 0.1, 0])); };

// ---------- shapes ----------
const cone = (p, a, b, ra, rb) => { const ba = sub(b, a), pa = sub(p, a), h = clamp(dot(pa, ba) / dot(ba, ba)); return len(add(pa, ba, -h)) - lerp(ra, rb, h); };
const muscle = (p, a, b, ra, rm, rb, at = 0.4) => { const ba = sub(b, a), pa = sub(p, a), h = clamp(dot(pa, ba) / dot(ba, ba)), r = h < at ? lerp(ra, rm, Math.sin(h / at * Math.PI / 2)) : lerp(rb, rm, Math.cos((h - at) / (1 - at) * Math.PI / 2)); return len(add(pa, ba, -h)) - r; };
const ell = (p, c, r) => { const q = sub(p, c), k0 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]), k1 = Math.hypot(q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2); return k0 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
const ball = (p, c, r) => len(sub(p, c)) - r, ring = (p, c, R, r) => { const q = sub(p, c); return Math.hypot(Math.hypot(q[0], q[1]) - R, q[2]) - r; };       // ring: lies in the xy plane
const curve = (T, y) => { let i = 0; while (i < T.length - 2 && y < T[i + 1][0]) i++; const [a, b] = [T[i], T[i + 1]], t = ss(0, 1, clamp((y - a[0]) / (b[0] - a[0]))); return a.slice(1).map((v, k) => lerp(v, b[k + 1], t)); };

// ----- the coat: shoulders that slope, a back that has bent over a desk for years, cloth that hangs in folds from the belt -----
const COAT = [[1.60, 0.066, 0.058, -0.03], [1.545, 0.092, 0.075, -0.026], [1.50, 0.158, 0.098, -0.026], [1.42, 0.182, 0.122, -0.028], [1.28, 0.170, 0.122, -0.014], [1.13, 0.152, 0.106, -0.004], [1.02, 0.174, 0.128, -0.004], [0.80, 0.205, 0.158, -0.002], [0.55, 0.236, 0.190, 0.002], [0.30, 0.262, 0.215, 0.004]];
const pleat = (a, y) => { const w = 0.35 * noise(a * 1.2 + 9, y * 1.6), q = a + 0.10 * Math.sin(y * 5 + a * 2) + w; return 0.55 * Math.sin(q * 6 + 0.6) + 0.45 * Math.sin(q * 11 + 2.1) + 0.3 * Math.sin(q * 17 + 4); };
function coat(P) {
  const y = P[1], [rx, rz, cz] = curve(COAT, clamp(y, 0.30, 1.60)), x = P[0], z = P[2] - cz, q = Math.hypot(x / rx, z / rz) || 1e-6, a = Math.atan2(x / rx, z / rz), below = ss(1.12, 0.55, y);
  let r = Math.min(rx, rz) * 1.0; let d = (q - 1) * r / Math.max(0.75, Math.hypot(x / (rx * rx), z / (rz * rz)) * r / q);
  d -= below * (0.006 + 0.022 * ss(1.0, 0.34, y)) * pleat(a, y); d -= 0.0035 * (1 - below) * ss(1.5, 1.35, y) * Math.sin(y * 60 + 6 * Math.sin(a * 2 + y * 9)) * (0.4 + noise(a * 2, y * 9));                             // drag lines over the belt
  d = smax(d, y - 1.585, 0.02);
  const p = [Math.abs(x), y, P[2]], crease = (t, k) => 0.0045 * k * Math.sin(t) ;
  // the sleeves: too wide for what is in them
  const e = sub(p, E0), le = len(e); let s = muscle(p, add(S0, [-0.012, -0.004, 0]), E0, 0.060, 0.062, 0.047, 0.2); s = smin(s, muscle(p, E0, W0, 0.047, 0.053, 0.046, 0.35), 0.025); s -= Math.exp(-le * le / 0.007) * crease(dot(e, nrm([0.3, -0.9, 0.5])) * 130 + 5 * noise(p[0] * 26, p[2] * 26), 0.8) + 0.006 * (noise(p[1] * 13 + p[2] * 9, p[2] * 16 - p[1] * 5, 3) - 0.5); { const u = dot(sub(p, W0), HD); s = smax(s, u - 0.006, 0.006); }
  d = smin(d, s, y > 1.32 ? 0.045 : 0.006);
  // belt
  { const b = Math.abs(y - 1.13) - 0.021, o = (q - 1) * r - 0.0095; d = smin(d, smax(b, o, 0.012), 0.004); }
  // collar: stands up at the back, falls open in front
  { const t = Math.atan2(P[0], P[2] + 0.028), f = Math.cos(t), cy = 1.592 - 0.055 * ss(0, 1, f) + 0.012 * ss(0, 1, -f), R = [0.078 + 0.012 * ss(0.2, 1, f), 0.070 + 0.018 * ss(0.2, 1, f)], c = (Math.hypot(P[0] / R[0], (P[2] + 0.028) / R[1]) - 1) * 0.074 - (y - cy) * 0.12, band = smax(Math.abs(c) - 0.0095, Math.abs(y - cy) - 0.036, 0.012); d = smin(d, band, 0.012); }
  for (const s of [1, -1]) d = smin(d, cone([P[0] * s, y, P[2]], [0.072, 1.535, 0.052], [0.018, 1.33, 0.105], 0.017, 0.012), 0.014);       // lapels
  // open at the neck
  { const w = lerp(-0.012, 0.064, ss(1.32, 1.54, y)); d = smax(d, -smax(Math.abs(P[0]) - w, -(P[2] - 0.0), 0.004), 0.010); d = smax(d, -smax(ell(P, [0, 1.62, -0.022], [0.066, 0.2, 0.064]), 1.44 - y, 0.01), 0.008); }
  return d;
}
const HEM = a => 0.335 + 0.016 * Math.sin(a * 3 + 1) + 0.014 * (noise(a * 5 + 7, 2) - 0.5);

// ----- throat, breast, head -----
const MOUTH = [0, 2.292, 0.098], GRILLE = [0, 1.452, 0.083], EAR = [0.078, 2.372, -0.002];
function flesh(P) {
  const p = [Math.abs(P[0]), P[1], P[2]], y = P[1], t = clamp((y - 1.56) / 0.70);
  let d = ell(P, [0, 1.43, -0.012], [0.128, 0.150, 0.092]); d = smin(d, cone(p, [0.012, 1.553, 0.058], [0.135, 1.548, -0.012], 0.0085, 0.010), 0.016); d = smax(d, -ell(P, [0, 1.578, 0.062], [0.013, 0.028, 0.026]), 0.02); for (let i = 0; i < 4; i++) d = smin(d, cone(p, [0.022, 1.50 - i * 0.034, 0.080 - i * 0.002], [0.105, 1.475 - i * 0.036, 0.040], 0.004, 0.0045), 0.016);
  // the neck: a windpipe with rings one can count, cords on both sides, knuckles of bone behind
  const r = lerp(0.050, 0.030, ss(0, 0.45, t)) + 0.007 * ss(0.7, 1, t); d = smin(d, cone(P, [0, 1.54, -0.022], [0, 2.29, -0.014], r, r), 0.05);
  { const q = [P[0], P[1], P[2] - lerp(0.040, 0.020, ss(0, 0.5, t)) - 0.006 * Math.sin(t * 9)], rr = 0.0165 + 0.0016 * Math.cos(y * TAU / 0.027); d = smin(d, smax(Math.hypot(q[0], q[2]) - rr, Math.max(1.565 - y, y - 2.25), 0.02), 0.012); }
  d = smin(d, ell(P, [0, 2.075, 0.040], [0.0165, 0.026, 0.0165]), 0.014);                       // larynx
  d = smin(d, cone(p, [0.010, 1.565, 0.054], [0.046, 2.33, -0.020], 0.0078, 0.0105), 0.010); d = smin(d, cone(p, [0.072, 1.555, -0.020], [0.030, 1.92, -0.030], 0.012, 0.009), 0.05); for (let i = 0; i < 16; i++) d = smin(d, ball(P, [0, 1.56 + i * 0.044, -0.046 + 0.006 * Math.sin(i * 0.4)], 0.0080), 0.026);
  // head: small on it, long in the face
  let h = ell(P, [0, 2.408, -0.004], [0.071, 0.086, 0.090]); h = smin(h, ell(P, [0, 2.340, 0.036], [0.053, 0.088, 0.058]), 0.05); h = smin(h, cone(p, [0.040, 2.292, 0.018], [0.012, 2.262, 0.078], 0.014, 0.013), 0.035); h = smin(h, cone(p, [0.044, 2.345, 0.070], [0.066, 2.352, 0.014], 0.010, 0.009), 0.026); h = smin(h, cone(p, [0.008, 2.402, 0.086], [0.044, 2.400, 0.066], 0.0085, 0.008), 0.022);
  h = smin(h, cone(P, [0, 2.385, 0.088], [0, 2.338, 0.106], 0.0065, 0.0105), 0.016); h = smin(h, ball(p, [0.009, 2.334, 0.099], 0.0065), 0.008); h = smax(h, -ball(p, [0.0065, 2.327, 0.106], 0.0036), 0.004); h = smax(h, -ell(p, [0.029, 2.374, 0.098], [0.020, 0.0165, 0.018]), 0.014); h = smin(h, ell(p, [0.029, 2.373, 0.0735], [0.0150, 0.0120, 0.0135]), 0.006); h = smax(h, -ell(p, [0.056, 2.318, 0.058], [0.018, 0.034, 0.026]), 0.034);
  // where the mouth was: drawn round a hard rim
  h = smin(h, ell(P, [0, 2.292, 0.074], [0.036, 0.036, 0.030]), 0.03); h = smin(h, ring(P, MOUTH, 0.0245, 0.0062), 0.012); h = smax(h, -smax(Math.hypot(P[0], P[1] - MOUTH[1]) - 0.0205, MOUTH[2] - 0.012 - P[2], 0.002), 0.003); { const a = Math.atan2(P[0], P[1] - MOUTH[1]), R = Math.hypot(P[0], P[1] - MOUTH[1]); h -= 0.0010 * Math.sin(a * 11 + 1.6 * Math.sin(a * 3)) * ss(0.026, 0.034, R) * ss(0.060, 0.036, R) * ss(0.04, 0.07, P[2]); }
  // one ear. On the other side the shell of a handset has gone in, and the skin has closed round it
  { const q = [P[0] + 0.074, P[1] - 2.372, P[2] + 0.004], e = smax(ell(q, [0, 0, 0], [0.0085, 0.031, 0.019]), -ell(q, [-0.009, 0.004, 0.002], [0.007, 0.020, 0.011]), 0.005); h = smin(h, e, 0.008); }
  { const q = [P[0] - 0.080, P[1] - EAR[1], P[2] - EAR[2]], R = Math.hypot(q[1], q[2]); h = smin(h, Math.hypot(R - 0.030, q[0]) - 0.0085 - 0.0010 * Math.sin(Math.atan2(q[1], q[2]) * 7), 0.022); }
  d = smin(d, smin(h, ell(P, [0, 2.262, 0.036], [0.028, 0.030, 0.030]), 0.02), 0.022);
  // the plate in the breast, and the skin that has grown over its edge
  { const q = sub(P, GRILLE), a = Math.atan2(q[0], q[1]), R = Math.hypot(q[0], q[1]); d = smin(d, ring(P, GRILLE, 0.050, 0.0085 + 0.0012 * Math.sin(a * 13 + 2 * Math.sin(a * 4))), 0.016); d = smax(d, -smax(R - 0.0455, -q[2] - 0.004, 0.002), 0.004); }
  return d;
}
const hairline = P => P[2] - (0.052 + 0.30 * (P[1] - 2.41)) + 0.10 * Math.max(0, 2.395 - P[1]) * 3 - 0.012 * noise(P[0] * 45, P[1] * 45);
function hair(P) { let d = ell(P, [0, 2.410, -0.006], [0.0745, 0.0890, 0.0935]); d = smin(d, cone(P, [0, 2.36, -0.06], [0, 2.315, -0.045], 0.036, 0.022), 0.03); d = smax(d, hairline(P), 0.006); d = smax(d, 2.312 - P[1], 0.01); const b = ell(P, [0, 2.345, -0.116], [0.040, 0.037, 0.030]), a = Math.atan2(P[0], P[1] - 2.345); d = smin(d, b - 0.0022 * Math.sin(a * 5 + Math.hypot(P[0], P[1] - 2.345) * 210), 0.010); return d; }
function legs(P) { const p = [Math.abs(P[0]), P[1], P[2]]; let l = muscle(p, add(L.knee, [0, 0.1, 0]), L.ankle, 0.052, 0.050, 0.027, 0.4); l = smin(l, ell(p, add(L.knee, [0, 0, 0.02]), [0.043, 0.05, 0.035]), 0.03); return smax(l, 0.075 - P[1], 0.01); }
// flat laced shoes, resoled more than once
function shoe(P) { const p = [Math.abs(P[0]) - 0.098, P[1], P[2]], x = p[0] - 0.012 * ss(-0.02, 0.14, p[2]), z = p[2], w = 0.034 + 0.012 * ss(-0.06, 0.07, z) - 0.030 * ss(0.10, 0.185, z), top = 0.082 - 0.040 * ss(-0.01, 0.13, z), o = Math.hypot(x / w, Math.max(0, z - 0.07) / 0.118, Math.max(0, -0.045 - z) / 0.042); let u = smax((o - 1) * w, p[1] - top, 0.03); u = smax(u, 0.018 - p[1], 0.004); u = smin(u, cone(p, [0, 0.07, -0.045], [0, 0.108, -0.04], 0.036, 0.034), 0.02); u = smax(u, p[1] - 0.112, 0.006); let s = smax((o - 1.09) * w, Math.max(p[1] - 0.020, -p[1]), 0.004); s = smax(s, -smax(Math.abs(z + 0.012) - 0.032, p[1] - 0.012, 0.004), 0.004); return smin(u, s, 0.003); }
function hand(p, only) { // the left one: an office hand, long, thin skin
  let d = smin(cone(p, hp(-0.10, 0, 0), hp(-0.02, 0, 0), 0.0235, 0.0195), cone(p, hp(-0.02, 0, 0), hp(0.03, 0, 0), 0.0195, 0.0200), 0.02);
  if (!only) { d = smin(d, ball(p, add(W0, [0.013, 0.010, -0.006]), 0.0140), 0.014); d = smin(d, cone(p, hp(0.018, 0.015, 0), hp(0.092, 0.024, 0), 0.0140, 0.0120), 0.02); d = smin(d, cone(p, hp(0.018, 0, 0), hp(0.095, 0.006, 0), 0.0150, 0.0122), 0.02); d = smin(d, cone(p, hp(0.016, -0.011, 0), hp(0.086, -0.020, 0), 0.0140, 0.0112), 0.02); d = smin(d, cone(p, hp(0.018, 0.018, 0.006), hp(0.046, 0.033, 0.011), 0.0140, 0.0130), 0.022); d = smax(d, -ell(p, hp(0.06, 0, 0.034), [0.024, 0.028, 0.021]), 0.02); }
  let best = 'hand', bd = d;
  for (const k in FING) { const [a, si, l, sp] = FING[k], dir = nrm(add(HD, THUMB, sp)); let q = hp(a, si, k === 't' ? 0.011 : 0), f = 9; const r0 = k === 't' ? 0.0098 : k === 'p' ? 0.0072 : 0.0084, n1 = PALM; if (k !== 't') f = cone(p, hp(0.02, si * 0.55, -0.0125), add(q, n1, -0.0080), 0.0026, 0.0038);
    l.forEach((w, i) => { const e = add(q, dir, w), r = r0 * [1, 0.88, 0.76][i]; f = smin(f, muscle(p, q, e, r, r * 0.88, r * (i === 2 ? 0.5 : 0.84), 0.1), 0.006); f = smin(f, ball(p, add(q, n1, -0.0014), r * 1.14), 0.006); q = e; });
    f = smin(f, cone(p, add(add(q, dir, -0.012), n1, -0.0040), add(add(q, dir, 0.0045), n1, -0.0026), 0.0038, 0.0026), 0.0015); d = smin(d, f, 0.009); if (f < bd) { bd = f; best = k; } }
  return only ? best : d;
}

// ---------- surface nets ----------
function mesh(f, lo, hi, h, keep) {
  const N = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), id = (i, j, k) => i + N[0] * (j + N[1] * k), F = new Float32Array(N[0] * N[1] * N[2]);
  const Q = 5; for (let k = 0; k < N[2]; k += Q) for (let j = 0; j < N[1]; j += Q) for (let i = 0; i < N[0]; i += Q) { const c = f([lo[0] + (i + Q / 2) * h, lo[1] + (j + Q / 2) * h, lo[2] + (k + Q / 2) * h]), near = Math.abs(c) < Q * h * 1.9; for (let z = k; z < Math.min(N[2], k + Q); z++) for (let y = j; y < Math.min(N[1], j + Q); y++) for (let x = i; x < Math.min(N[0], i + Q); x++) F[id(x, y, z)] = near ? f([lo[0] + x * h, lo[1] + y * h, lo[2] + z * h]) : c; }
  const at = new Int32Array(F.length).fill(-1), pos = [], idx = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) { const v = C.map(c => F[id(i + c[0], j + c[1], k + c[2])]), m = v.filter(x => x < 0).length; if (!m || m === 8) continue; let s = [0, 0, 0], n = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); for (let c = 0; c < 3; c++) s[c] += lerp(C[a][c], C[b][c], t); n++; } at[id(i, j, k)] = pos.length; pos.push([lo[0] + (i + s[0] / n) * h, lo[1] + (j + s[1] / n) * h, lo[2] + (k + s[2] / n) * h]); }
  for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) { const a = F[id(i, j, k)] < 0; for (let c = 0; c < 3; c++) { const o = [[1, 0, 0], [0, 1, 0], [0, 0, 1]][c]; if (a === F[id(i + o[0], j + o[1], k + o[2])] < 0) continue; const u = [[0, 1, 0], [0, 0, 1], [1, 0, 0]][c], w = [[0, 0, 1], [1, 0, 0], [0, 1, 0]][c], q = (x, y) => at[id(i - u[0] * x - w[0] * y, j - u[1] * x - w[1] * y, k - u[2] * x - w[2] * y)], A = q(0, 0), B = q(1, 0), D = q(1, 1), G = q(0, 1); if (Math.min(A, B, D, G) < 0) continue; a ? idx.push(A, B, D, A, D, G) : idx.push(A, D, B, A, G, D); } }
  const grad = p => { const e = h * 0.35; return nrm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]); };
  for (const p of pos) for (let n = 0; n < 2; n++) { const g = grad(p), d = clamp(f(p), -h, h); for (let c = 0; c < 3; c++) p[c] -= g[c] * d * 0.9; }
  const nor = pos.map(grad), ao = pos.map((p, i) => { let o = 0, w = 1; for (const s of [0.006, 0.014, 0.03, 0.06]) { o += w * Math.max(0, s - f(add(p, nor[i], s))) / s; w *= 0.8; } return clamp(1 - o * 0.42); });
  const map = new Int32Array(pos.length).fill(-1), out = { pos: [], nor: [], ao: [], idx: [] }; for (let t = 0; t < idx.length; t += 3) { const q = [idx[t], idx[t + 1], idx[t + 2]]; if (keep && !q.every(i => keep(pos[i]))) continue; for (const i of q) { if (map[i] < 0) { map[i] = out.pos.length; out.pos.push(pos[i]); out.nor.push(nor[i]); out.ao.push(ao[i]); } out.idx.push(map[i]); } } return out;
}
// ---------- hard things: swept and turned ----------
const M0 = () => ({ pos: [], nor: [], ao: [], idx: [] });
function sweep(m, pts, prof, { ao = 1, up = [0, 1, 0], close = true, cap = false } = {}) { // prof(t, a) -> [across, out], a circle of n points; up: which way "out" looks
  const n = prof.n, o = m.pos.length, S = pts.length; let t0 = null, U = up;
  for (let i = 0; i < S; i++) { const t = nrm(sub(pts[Math.min(S - 1, i + 1)], pts[Math.max(0, i - 1)])); U = nrm(sub(U, mul(t, dot(U, t)))); const X = cross(U, t); for (let k = 0; k < n; k++) { const a = k * TAU / n, [x, y] = prof(i / (S - 1), a), e = 0.01, [x1, y1] = prof(i / (S - 1), a + e), nn = nrm([y1 - y, -(x1 - x), 0]); m.pos.push(add(add(pts[i], X, x), U, y)); m.nor.push(nrm(add(mul(X, nn[0]), U, nn[1]))); m.ao.push(typeof ao === 'function' ? ao(i / (S - 1)) : ao); } }
  for (let i = 0; i < S - 1; i++) for (let k = 0; k < n; k++) { const a = o + i * n + k, b = o + i * n + (k + 1) % n, c = a + n, d = b + n; m.idx.push(a, b, c, b, d, c); }
  if (cap) for (const [i, s] of [[0, -1], [S - 1, 1]]) { const c = m.pos.length, t = nrm(sub(pts[Math.min(S - 1, i + 1)], pts[Math.max(0, i - 1)])); m.pos.push(pts[i]); m.nor.push(mul(t, s)); m.ao.push(1); for (let k = 0; k < n; k++) { m.pos.push(m.pos[o + i * n + k]); m.nor.push(mul(t, s)); m.ao.push(1); } for (let k = 0; k < n; k++) s > 0 ? m.idx.push(c, c + 1 + k, c + 1 + (k + 1) % n) : m.idx.push(c, c + 1 + (k + 1) % n, c + 1 + k); }
  return m; }
const round = (n, r) => { const f = (t, a) => { const q = typeof r === 'function' ? r(t) : r; return [Math.cos(a) * q, Math.sin(a) * q]; }; f.n = n; return f; }, sq = (n, w, h, e = 4) => { const f = (t, a) => { const c = Math.cos(a), s = Math.sin(a), W = w(t), H = h(t); return [Math.sign(c) * Math.abs(c) ** (2 / e) * W, Math.sign(s) * Math.abs(s) ** (2 / e) * H]; }; f.n = n; return f; };
const spline = (P, n) => { const o = []; for (let i = 0; i < n; i++) { const u = i / (n - 1) * (P.length - 1), k = Math.min(P.length - 2, Math.floor(u)), t = u - k, a = P[Math.max(0, k - 1)], b = P[k], c = P[k + 1], d = P[Math.min(P.length - 1, k + 2)]; o.push([0, 1, 2].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); } return o; };
const coil = (P, turns, R, r, per = 9, n = 5) => { const C = spline(P, turns * per), out = []; let U = [0.3, 0.2, 1]; C.forEach((c, i) => { const t = nrm(sub(C[Math.min(C.length - 1, i + 1)], C[Math.max(0, i - 1)])); U = nrm(sub(U, mul(t, dot(U, t)))); const X = cross(t, U), a = i / per * TAU; out.push(add(add(c, U, Math.cos(a) * R), X, Math.sin(a) * R)); }); return sweep(M0(), out, round(n, r), { ao: 0.8 }); };
const turnZ = (m, prof, n, c, ao = 1) => { const o = m.pos.length, S = prof.length; for (let i = 0; i < S; i++) { const [r0, z0] = prof[Math.max(0, i - 1)], [r1, z1] = prof[Math.min(S - 1, i + 1)], N = nrm([z1 - z0, -(r1 - r0), 0]); for (let k = 0; k < n; k++) { const a = k * TAU / n; m.pos.push(add(c, [Math.cos(a) * prof[i][0], Math.sin(a) * prof[i][0], prof[i][1]])); m.nor.push(nrm([Math.cos(a) * -N[0], Math.sin(a) * -N[0], -N[1]])); m.ao.push(ao); } } for (let i = 0; i < S - 1; i++) for (let k = 0; k < n; k++) { const a = o + i * n + k, b = o + i * n + (k + 1) % n, d = a + n, e = b + n; m.idx.push(a, d, b, b, d, e); } return m; };      // profile from the rim to the middle, seen from +z
const move = (m, f, g = f) => ({ ...m, pos: m.pos.map(f), nor: m.nor.map(n => nrm(sub(g(n), g([0, 0, 0])))) }), join = (...a) => { const o = M0(); for (const m of a) { const b = o.pos.length; o.pos.push(...m.pos); o.nor.push(...m.nor); o.ao.push(...m.ao); o.idx.push(...m.idx.map(i => i + b)); } return o; };
const frame = (x, y, z, at) => p => add(add(add(at, x, p[0]), y, p[1]), z, p[2]);

// An old handset. Its own space: along x (ear at +x), the cups open towards -y. 0.21 m long
function handset(n = 18) {
  const m = M0(), P = spline([[-0.092, -0.012, 0], [-0.080, 0.010, 0], [-0.045, 0.024, 0], [0, 0.028, 0], [0.045, 0.024, 0], [0.080, 0.010, 0], [0.092, -0.012, 0]], 21); sweep(m, P, sq(12, t => 0.0125 + 0.007 * Math.abs(2 * t - 1) ** 2, t => 0.0105 - 0.003 * Math.abs(2 * t - 1) ** 3, 3), { up: [0, 1, 0], cap: true });
  for (const s of [1, -1]) { const c = turnZ(M0(), [[0.0140, -0.030], [0.0215, -0.024], [0.0265, -0.012], [0.0275, 0.0], [0.0275, 0.010], [0.0262, 0.0125], [0.0225, 0.0132], [0.0215, 0.0112], [0.0001, 0.0098]], n, [0, 0, 0]); const a = s * 0.20, X = [Math.cos(a), Math.sin(a) , 0], Z = [Math.sin(a), -Math.cos(a), 0]; m.pos.length; const q = move(c, frame(X, cross(Z, X), Z, [s * 0.080, -0.014, 0])); Object.assign(m, join(m, q)); }
  return m;
}
// A desk set of the sixties, kept in use till the end. Its own space: standing at the origin on y 0, front to +z, 0.19 wide. kind goes with each corner
function phone() {
  const parts = [], put = (m, k) => parts.push([m, k]); const lv = [[0, 0.094, 0.108, 0], [0.006, 0.098, 0.112, 0], [0.022, 0.097, 0.110, 0], [0.045, 0.088, 0.094, -0.012], [0.066, 0.074, 0.070, -0.032], [0.078, 0.064, 0.046, -0.050], [0.082, 0.056, 0.036, -0.054]]; const b = M0(), n = 28;
  lv.forEach(([y, w, d, cz], i) => { for (let k = 0; k < n; k++) { const a = k * TAU / n, c = Math.cos(a), s = Math.sin(a), e = 0.42, x = Math.sign(c) * Math.abs(c) ** e * w, z = Math.sign(s) * Math.abs(s) ** e * d + cz; b.pos.push([x, y, z]); const L0 = lv[Math.max(0, i - 1)], L1 = lv[Math.min(lv.length - 1, i + 1)], dy = L1[0] - L0[0], dw = L1[1] - L0[1]; const f = [Math.sign(c) * Math.abs(c) ** (2 - e) / w, 0, Math.sign(s) * Math.abs(s) ** (2 - e) / d], l = Math.hypot(f[0], f[2]); const u = f[0] / l, v = f[2] / l, dr = dw * u * u + (L1[2] - L0[2]) * v * v + (L1[3] - L0[3]) * v; b.nor.push(nrm([u * dy, -dr, v * dy])); b.ao.push(i < 1 ? 0.4 : 1); } });
  for (let i = 0; i < lv.length - 1; i++) for (let k = 0; k < n; k++) { const a = i * n + k, c = i * n + (k + 1) % n; b.idx.push(a, a + n, c, c, a + n, c + n); } { const o = b.pos.length; b.pos.push([0, 0.083, -0.054]); b.nor.push([0, 1, 0]); b.ao.push(1); for (let k = 0; k < n; k++) { b.pos.push([...b.pos[(lv.length - 1) * n + k]]); b.nor.push([0, 1, 0]); b.ao.push(1); } for (let k = 0; k < n; k++) b.idx.push(o, o + 1 + (k + 1) % n, o + 1 + k); } put(b, 'shell');
  for (const s of [1, -1]) for (const z of [-0.082, -0.026]) { const c = move(turnZ(M0(), [[0.0085, 0], [0.0085, 0.020], [0.006, 0.024], [0.0001, 0.0245]], 10, [0, 0, 0]), frame([1, 0, 0], [0, 0, -1], [0, 1, 0], [s * 0.050, 0.078, z])); put(c, 'shell'); }      // the four horns of the cradle
  // the dial, on the slope: a plate with ten holes over a white ring
  { const nz = nrm([0, 0.853, 0.521]), y = nrm([0, 0.521, -0.853]), f = frame([1, 0, 0], y, nz, [0, 0.0465, 0.078]); put(move(turnZ(M0(), [[0.041, -0.006], [0.041, 0.004], [0.039, 0.0055], [0.0001, 0.0055]], 26, [0, 0, 0]), f), 'dialback'); const d = turnZ(M0(), [[0.0365, 0.0055], [0.0365, 0.0085], [0.035, 0.0095], [0.0115, 0.0095]], 40, [0, 0, 0]); put(move(d, f), 'dial'); put(move(turnZ(M0(), [[0.0115, 0.0095], [0.0112, 0.0115], [0.0001, 0.0120]], 16, [0, 0, 0]), f), 'dialback'); }
  { const f = frame([1, 0, 0], [0, 0.521, -0.853], [0, 0.853, 0.521], [0.056, 0.0655, 0.044]); put(move(turnZ(M0(), [[0.0075, -0.004], [0.0075, 0.003], [0.0062, 0.0062], [0.0035, 0.0082], [0.0001, 0.0088]], 14, [0, 0, 0]), f), 'lamp'); }
  // its own cord, in a heap, up to the handset, and a flat wire that leaves behind
  put(coil([[-0.096, 0.012, -0.05], [-0.128, 0.012, 0.0], [-0.150, 0.012, 0.055], [-0.118, 0.013, 0.095], [-0.105, 0.022, 0.06], [-0.112, 0.055, 0.0], [-0.092, 0.085, -0.052]], 34, 0.0062, 0.0018, 7, 4), 'coil');
  return parts;
}

// ---------- weights ----------
const seg = (p, a, b) => { const ba = sub(b, a), h = clamp(dot(sub(p, a), ba) / dot(ba, ba)); return len(sub(sub(p, a), mul(ba, h))); }, top = W => { const m = {}; for (const [n, w] of W) m[n] = (m[n] || 0) + w; W = Object.entries(m).filter(w => w[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = W.reduce((a, w) => a + w[1], 0); return W.map(([n, w]) => [n, w / s]); };
const chain = (y, L, r) => { const o = []; let left = 1; for (let i = L.length - 1; i > 0; i--) { const k = ss(L[i][1] - r, L[i][1] + r, y); o.push([L[i][0], left * k]); left *= 1 - k; } o.push([L[0][0], left]); return o; };     // along y: each bone from its joint up
const TRUNK = [['hips', 0], ['spine', 1.20], ['chest', 1.36]], NECK = [...Array.from({ length: NN }, (_, i) => ['n' + (i + 1), J['n' + (i + 1)][1]]), ['head', J.head[1] + 0.012]];
const wNeck = p => { const c = chain(p[1], [['chest', 0], ...NECK], 0.045), out = clamp((Math.abs(p[0]) - 0.055) / 0.05) * ss(1.72, 1.58, p[1]); return top(c.map(([n, w]) => [n, n === 'chest' ? w + (1 - w) * out : w * (1 - out)])); }, wHead = () => [['head', 1]];
function wCoat(p) {
  const y = p[1], side = p[0] > 0 ? 'L' : 'R', q = [Math.abs(p[0]), y, p[2]], du = seg(q, S0, E0), df = seg(q, E0, W0), inArm = Math.min(du, df), [rx, rz, cz] = curve(COAT, clamp(y, 0.30, 1.60)), body = (Math.hypot(q[0] / rx, (q[2] - cz) / rz) - 1) * 0.12;
  let arm = clamp((body - (inArm - 0.055) + 0.012) / 0.024); if (y > 1.36) arm = Math.max(arm * ss(0.10, 0.17, q[0]), ss(0.13, 0.185, q[0] + (1.5 - y) * 0.12)); if (q[0] < 0.1) arm = 0; const u = dot(sub(q, E0), nrm(sub(W0, E0))), fk = ss(-0.035, 0.035, u);
  const T = []; if (y >= 1.0) T.push(...chain(y, TRUNK, 0.06)); else { const a = (Math.atan2(p[0] / 0.17, p[2] / 0.14) / TAU * SK + SK) % SK, i = Math.floor(a), f = ss(0, 1, a - i), kb = ss(0.75, 0.59, y), kh = ss(0.93, 1.0, y); T.push(['hips', kh]); for (const [j, w] of [[i % SK, 1 - f], [(i + 1) % SK, f]]) { T.push([`sk${j}a`, w * (1 - kb) * (1 - kh)], [`sk${j}b`, w * kb * (1 - kh)]); } }
  return top([...T.map(([n, w]) => [n, w * (1 - arm)]), ['uarm' + side, arm * (1 - fk)], ['farm' + side, arm * fk]]);
}
const wLeg = p => { const s = p[0] > 0 ? 'L' : 'R', k = ss(0.10, 0.06, p[1]), t = ss(0.53, 0.60, p[1]); return top([['foot' + s, k], ['shin' + s, (1 - k) * (1 - t)], ['thigh' + s, t]]); }, wFoot = p => [['foot' + (p[0] > 0 ? 'L' : 'R'), 1]];
function wHand(p) { const k = hand(p, true), al = dot(sub(p, W0), HD); if (k === 'hand' || (k !== 't' && al < 0.072) || (k === 't' && al < 0.026)) { const t = clamp((al + 0.022) / 0.04); return top([['farmL', 1 - t], ['handL', t]]); }
  const l = FING[k][2], b0 = J[k + '1L'], d = nrm(sub(J[k + '2L'], b0)), u = dot(sub(p, b0), d), r = 0.008, e = x => clamp((u - x + r) / (2 * r)); return top([['handL', 1 - e(0)], [k + '1L', e(0) * (1 - e(l[0]))], [k + '2L', e(l[0]) * (1 - e(l[0] + l[1]))], [k + '3L', e(l[0] + l[1])]]); }

// ---------- all of it. kind: what a corner is made of (call.js knows the numbers) ----------
const KIND = { skin: 0, cloth: 1, hair: 2, shoe: 3, stocking: 4, plastic: 5, metal: 6, grille: 7, mouth: 8, cord: 9, coil: 10, shell: 11, dialback: 12, dial: 13, lamp: 14 };
const files = {}, all = (list) => { const o = { pos: [], nor: [], ao: [], idx: [], w: [], kind: [], ex: [] }; for (const [m, wf, kind, ex, flip] of list) { const b = o.pos.length; m.pos.forEach((p, i) => { o.pos.push(flip ? mir(p) : p); o.nor.push(flip ? mir(m.nor[i]) : m.nor[i]); o.ao.push(m.ao[i]); o.kind.push(KIND[kind]); o.ex.push(ex ? ex(p) : 0); o.w.push(wf ? wf(p, i).map(([n, w]) => [flip ? n.replace(/L$/, 'R') : n, w]) : null); }); for (let t = 0; t < m.idx.length; t += 3) o.idx.push(m.idx[t] + b, m.idx[t + (flip ? 2 : 1)] + b, m.idx[t + (flip ? 1 : 2)] + b); } return o; };
const Q = +process.argv[2] || 1, hs = handset(), hs2 = handset(14);
const parts = [];
{ const c = mesh(coat, [-0.62, 0.29, -0.36], [0.62, 1.67, 0.36], 0.0150 * Q, p => p[1] > HEM(Math.atan2(p[0], p[2])) && !(dot(sub([Math.abs(p[0]), p[1], p[2]], W0), HD) > 0.003 && len(sub([Math.abs(p[0]), p[1], p[2]], W0)) < 0.10)); c.pos = c.pos.map(p => p); parts.push([c, wCoat, 'cloth']); }
{ const w = p => wNeck(p); const throat = p => { const y = p[1], f = clamp(p[2] * 18 + 0.1); return clamp(ss(1.62, 1.80, y) * ss(2.29, 2.20, y)) * f; }; const f = p => flesh(p);
  parts.push([mesh(f, [-0.16, 1.33, -0.13], [0.16, 1.60, 0.13], 0.0100 * Q, p => p[1] < 1.5945 && Math.abs(p[0]) < 0.12 && p[2] > -0.03), w, 'skin', throat]); parts.push([mesh(f, [-0.16, 1.585, -0.10], [0.16, 2.255, 0.10], 0.0076 * Q, p => p[1] > 1.585 && p[1] < 2.254), w, 'skin', throat]); parts.push([mesh(f, [-0.12, 2.235, -0.12], [0.13, 2.52, 0.14], 0.0052 * Q, p => p[1] > 2.243 && !(hairline(p) < -0.02 && p[1] > 2.36)), w, 'skin', throat]); }
parts.push([mesh(hair, [-0.10, 2.29, -0.17], [0.10, 2.53, 0.10], 0.0074 * Q), wHead, 'hair']);
parts.push([mesh(legs, [-0.16, 0.05, -0.12], [0.16, 0.56, 0.12], 0.0160 * Q, p => p[1] < 0.55 && p[1] > 0.078), wLeg, 'stocking'], [mesh(shoe, [-0.17, -0.015, -0.12], [0.17, 0.13, 0.21], 0.0098 * Q), wFoot, 'shoe']);
{ const pts = [hp(-0.03, 0, 0), ...Object.keys(FING).flatMap(k => [J[k + '1L'], END[k + '3L']])], lo = [0, 1, 2].map(i => Math.min(...pts.map(p => p[i])) - 0.03), hi = [0, 1, 2].map(i => Math.max(...pts.map(p => p[i])) + 0.03), h = mesh(hand, lo, hi, 0.0047 * Q); parts.push([h, wHand, 'skin'], [h, wHand, 'skin', null, true]); }
// the plates
parts.push([turnZ(M0(), [[0.0465, -0.004], [0.0455, 0.0015], [0.030, 0.0045], [0.0001, 0.006]], 28, GRILLE, 0.9), () => [['chest', 1]], 'grille'], [turnZ(M0(), [[0.0215, -0.008], [0.0210, -0.0045], [0.012, -0.003], [0.0001, -0.0022]], 24, MOUTH, 0.75), wHead, 'mouth']);
// the handset at its ear: cup on the ear, the other end by the jaw; and the steel band that held it once
const up = nrm([0.995, 0.02, 0.10]), AX = nrm(sub([0, 0.80, -0.60], mul(up, dot([0, 0.80, -0.60], up)))), H0 = add(add(EAR, AX, -0.080), up, 0.0245);
parts.push([move(hs, frame(AX, up, cross(AX, up), H0)), wHead, 'plastic']);
{ const P = []; for (let i = 0; i <= 26; i++) { const a = lerp(-0.18, Math.PI * 0.90, i / 26); P.push([Math.cos(a) * 0.0835, 2.398 + Math.sin(a) * 0.1085, -0.004 - 0.010 * Math.sin(a)]); } parts.push([sweep(M0(), P, sq(8, () => 0.0062, () => 0.0016, 4), { up: [1, 0, 0], cap: true }), wHead, 'metal']); }
// cords on the neck: in at the breast, once or twice round, out behind the jaw
{ let k = 0; for (const [a0, turns, y0, y1, r] of [[0.75, 0.55, 1.500, 2.285, 0.0036], [-0.9, -0.35, 1.490, 2.270, 0.0044], [2.2, 0.8, 1.555, 2.262, 0.0030], [-2.4, 1.15, 1.550, 2.250, 0.0034], [0.2, 1.9, 1.530, 2.225, 0.0024]]) { const P = [], n = 64; k++; for (let i = 0; i < n; i++) { const t = i / (n - 1), y = lerp(y0, y1, t), a = a0 + turns * TAU * t + 0.16 * Math.sin(t * 13 + k); let R = 0.02; const c = y > 2.20 ? 0.006 : 0; for (let q = 0; q < 90 && flesh([Math.sin(a) * R, y, Math.cos(a) * R - 0.012 + c]) < 0; q++) R += 0.0012; R += r * lerp(-1.6, 0.35, ss(0, 0.06, t) * ss(1, 0.94, t)); P.push([Math.sin(a) * R, y, Math.cos(a) * R - 0.012 + c]); }
  for (let s = 0; s < 3; s++) for (let i = 1; i < n - 1; i++) for (const c of [0, 2]) P[i][c] = (P[i - 1][c] + P[i + 1][c] + 2 * P[i][c]) / 4; parts.push([sweep(M0(), P, round(5, r), { ao: 0.85 }), wNeck, 'cord', p => (p[1] > 1.6 ? 0.35 * clamp(p[2] * 20) : 0)]); } }
// the coiled one from the handset down into the breast: hung between head and chest
{ const A = add(add(H0, AX, -0.098), up, -0.004), P = [A, [0.105, 2.10, 0.150], [0.120, 1.86, 0.175], [0.105, 1.66, 0.150], [0.058, 1.50, 0.112], [0.040, 1.462, 0.094]], T = 62, per = 7, m = coil(P, T, 0.0078, 0.0021, per, 4), n = T * per; parts.push([m, (p, i) => { const t = Math.floor(i / 4) / (n - 1); return top([['head', ss(0.95, 0.0, t)], ['chest', ss(0.05, 1.0, t)]]); }, 'coil']); }
// three that hang at the hips, out from under the belt
for (const n in HANG) { const { at, l, tw } = HANG[n], d = nrm([at[0], 0, at[2]]), sl = 0.17, P = [0, 0.25, 0.5, 0.75, 1].map((t, i) => add([at[0], at[1] - t * l, at[2]], d, t * l * sl + (i === 0 ? -0.012 : 0.006))), e = P[4], ax = nrm([-d[0] * sl, 1, -d[2] * sl]), side = nrm(cross(ax, d)), uu = nrm(add(mul(d, Math.cos(tw)), side, Math.sin(tw))), U = nrm(sub(uu, mul(ax, dot(uu, ax)))); const w = () => [[n, 1]]; parts.push([coil(P, Math.round(l / 0.0105), 0.0078, 0.0021, 7, 4), w, 'coil'], [move(hs2, frame(ax, U, cross(ax, U), add(e, ax, -0.098))), w, 'plastic']); }
// buttons
for (const [y, z] of [[1.30, 0.118], [1.17, 0.109], [0.985, 0.136], [0.84, 0.16]]) { let q = z - 0.03; while (coat([0.006, y, q]) < 0 && q < 0.3) q += 0.001; const w = p => wCoat([0.006, y, q]); parts.push([turnZ(M0(), [[0.0105, -0.004], [0.0105, 0.001], [0.0085, 0.0028], [0.0001, 0.0016]], 12, [0.006, y, q + 0.0015]), w, 'plastic']); }
files.body = all(parts); files.phone = all(phone().map(([m, k]) => [m, null, k])); files.handset = all([[hs2, null, 'shell']]);

// ---------- the file: [u32 length of the json] json, then the arrays, each at a multiple of 4 ----------
const bufs = [], meta = { bones: NAMES.map(n => [n, PAR[n], J[n].map(x => +x.toFixed(5)), childOf(n).map(x => +x.toFixed(5))]), lo: [-0.7, -0.05, -0.4], R: 2.6, parts: {}, palm: PALM, thumb: THUMB, along: HD, ear: { at: H0, ax: AX, up } }; let size = 0; const push = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; bufs.push(b, Buffer.alloc(pad)); const at = size; size += b.length + pad; return [at, a.length]; };
for (const name in files) { const m = files[name], n = m.pos.length, sk = !!m.w[0], P = new Uint16Array(n * 3), Nn = new Int8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), K = new Uint8Array(n * 2); if (n > 65535) throw new Error('too many corners ' + n);
  m.pos.forEach((p, i) => { for (let c = 0; c < 3; c++) { P[i * 3 + c] = Math.round((p[c] - meta.lo[c]) / meta.R * 65535); Nn[i * 4 + c] = Math.round(m.nor[i][c] * 127); } Nn[i * 4 + 3] = Math.round(m.ao[i] * 127); K[i * 2] = m.kind[i]; K[i * 2 + 1] = Math.round(clamp(m.ex[i]) * 255); if (sk) { let r = 255; m.w[i].forEach(([b, w], k) => { const v = k === m.w[i].length - 1 ? r : Math.min(r, Math.round(w * 255)); r -= v; si[i * 4 + k] = NAMES.indexOf(b); sw[i * 4 + k] = v; }); } });
  meta.parts[name] = { pos: push(P), nor: push(Nn), kind: push(K), idx: push(new Uint16Array(m.idx)), ...(sk ? { si: push(si), sw: push(sw) } : {}) }; console.log(name, n, 'corners', m.idx.length / 3, 'triangles'); }
for (const [m, , k] of parts) console.log(' ', k, m.pos.length, m.idx.length / 3);
const js = Buffer.from(JSON.stringify(meta)), pad = (4 - js.length % 4) % 4, head = Buffer.alloc(4); head.writeUInt32LE(js.length + pad); fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, Buffer.concat([head, js, Buffer.alloc(pad, 32), ...bufs])); console.log((fs.statSync(OUT).size / 1024).toFixed(0), 'KB', NAMES.length, 'bones');
