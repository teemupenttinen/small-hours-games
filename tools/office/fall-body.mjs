// Sculpts what lives on the underside of the floor (js/office/fears/fall.js) and writes assets/office/fall-body.bin: node tools/office/fall-body.mjs
// Somebody who has never stood on anything. A long narrow chest with three yokes of shoulders on it, one behind the other, six arms that do all the work, and two legs that have never had any: they hang.
// Built from distance functions, meshed with surface nets, weighted to bones by distance. Two pieces: the trunk with head and legs, and one left arm that fall.js uses six times.
// Metres. The trunk stands: y up, facing +z, +x is its left, the pelvis at 0. The arm lies along +x from its shoulder at 0, palm to +z, thumb to +y.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/office/fall-body.bin');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const cone = (p, a, b, ra, rb) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h); };
const muscle = (p, a, b, ra, rm, rb, at = 0.4) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)), r = h < at ? lerp(ra, rm, Math.sin(h / at * Math.PI / 2)) : lerp(rb, rm, Math.cos((h - at) / (1 - at) * Math.PI / 2)); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - r; };
const ell = (p, c, r) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], k0 = Math.hypot(x / r[0], y / r[1], z / r[2]), k1 = Math.hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return k0 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
const ball = (p, c, r) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;

// ---------- trunk: bones ----------
const YOKES = [[0.168, 0.965, -0.022], [0.166, 0.690, -0.026], [0.150, 0.430, -0.024]];      // where the arms hang, head end first
const J = { hips: [0, 0, 0], sp1: [0, 0.16, -0.03], sp2: [0, 0.38, -0.045], sp3: [0, 0.62, -0.05], sp4: [0, 0.86, -0.045], neck: [0, 1.045, -0.03], head: [0, 1.20, -0.012], jaw: [0, 1.246, 0.006] }, PAR = { hips: null, sp1: 'hips', sp2: 'sp1', sp3: 'sp2', sp4: 'sp3', neck: 'sp4', head: 'neck', jaw: 'head' };
const HIP = [0.074, -0.035, 0.004], KNEE = [0.084, -0.515, 0.012], ANK = [0.086, -0.985, -0.006], TOE = [0.090, -1.150, 0.050];      // toes pointed: nothing has ever pushed them up
for (const s of ['L', 'R']) { const f = v => (s === 'L' ? v : [-v[0], v[1], v[2]]); J['thigh' + s] = f(HIP); J['shin' + s] = f(KNEE); J['foot' + s] = f(ANK); PAR['thigh' + s] = 'hips'; PAR['shin' + s] = 'thigh' + s; PAR['foot' + s] = 'shin' + s; }
const TB = Object.keys(J), HD = J.head;

function trunk(P) {
  const x = Math.abs(P[0]), y = P[1], z = P[2], p = [x, y, z]; let d;
  // the cage: ribs right down to the last yoke, a chest that was made longer and not wider
  const t = clamp((y - 0.28) / 0.75), rx = 0.098 + 0.034 * Math.sin(t * Math.PI * 0.82) + 0.012 * t, rz = 0.066 + 0.024 * Math.sin(t * Math.PI * 0.86), cz = -0.008 - 0.004 * Math.sin(t * 3); { const q = Math.hypot(x / rx, (z - cz) / rz); d = (q - 1) * Math.min(rx, rz) * 0.96; d = smax(d, y - 1.03, 0.07); d = smax(d, 0.285 - y + 0.10 * clamp(1 - x / 0.07) * clamp(z * 14), 0.05); }
  { const a = Math.atan2(z + 0.008, x), w = y - 0.05 * Math.sin(a) + 0.05 * x, on = clamp((y - 0.30) / 0.05) * clamp((1.0 - y) / 0.07) * (0.25 + 0.75 * clamp((x - 0.018) / 0.04)), c = 0.5 + 0.5 * Math.cos(w * Math.PI * 2 / 0.0385); d -= 0.0044 * on * Math.pow(c, 1.1) - 0.0022 * on; }
  // breastbone, a furrow either side of it
  d = smin(d, cone(P, [0, 0.36, 0.070], [0, 0.985, 0.058], 0.011, 0.013), 0.022);
  // belly fallen in, hip bones standing out of it
  let b = cone(P, [0, 0.33, -0.026], [0, 0.03, -0.014], 0.064, 0.066); b = smin(b, cone(p, [0.045, 0.30, -0.030], [0.045, 0.05, -0.022], 0.040, 0.044), 0.05); b = smin(b, ell(P, [0, 0.004, -0.006], [0.104, 0.088, 0.066]), 0.05); b = smin(b, cone(p, [0.044, 0.018, 0.040], [0.092, 0.066, 0.008], 0.0100, 0.0130), 0.034); b = smin(b, cone(p, [0.092, 0.066, 0.008], [0.050, 0.055, -0.050], 0.0130, 0.012), 0.034); d = smin(d, b, 0.045);
  d = smax(d, -ell(P, [0, 0.185, 0.098], [0.078, 0.12, 0.062]), 0.05); d = smin(d, cone(p, [0.020, 0.08, 0.014], [0.026, 0.33, 0.036], 0.014, 0.014), 0.03); d = smax(d, -ell(P, [0, 0.130, 0.033], [0.0045, 0.007, 0.012]), 0.010);
  // each yoke: collar bones, breast muscle drawn thin towards the arm, blade behind, a hollow over the collar bone
  YOKES.forEach(([sx, sy, sz], i) => { const S = [sx, sy, sz], up = i ? 0.012 : 0.016; d = smin(d, cone(p, [0.014, sy - 0.012, 0.064 - i * 0.001], [sx * 0.55, sy + up, 0.056], 0.0088, 0.0080), 0.012); d = smin(d, cone(p, [sx * 0.55, sy + up, 0.056], [sx - 0.012, sy + 0.022, 0.008], 0.0080, 0.0105), 0.012);
    d = smin(d, muscle(p, [0.030, sy - 0.080, 0.066], [sx - 0.004, sy - 0.012, 0.018], 0.012, 0.022, 0.015, 0.45), 0.030); d = smin(d, muscle(p, [0.024, sy - 0.040, 0.066], [sx - 0.004, sy + 0.000, 0.022], 0.010, 0.017, 0.014, 0.5), 0.02);
    d = smin(d, muscle(p, [rx * 0.80, sy - 0.16, -0.030], [sx - 0.006, sy - 0.018, -0.024], 0.012, 0.026, 0.020, 0.5), 0.03);        // the muscle under the arm, all of its strength
    { const q = sub(p, [sx * 0.54, sy - 0.060, -0.070]); d = smin(d, ell([q[0] * 0.92 + q[1] * 0.39, q[1] * 0.92 - q[0] * 0.39, q[2] + q[0] * 0.25], [0, 0, 0], [0.042, 0.076, 0.016]), 0.032); d = smin(d, cone(p, [sx * 0.30, sy - 0.008, -0.080], [sx - 0.004, sy + 0.014, -0.040], 0.009, 0.012), 0.022); }
    d = smin(d, cone(p, [sx * 0.45, sy + 0.010, -0.030], S, 0.030, 0.036), 0.035); d = smin(d, ball(p, S, 0.036), 0.034); });
  for (let i = 0; i < 27; i++) { const u = i / 26, yy = lerp(-0.02, 1.13, u); d = smin(d, ball(P, [0, yy, -0.066 - 0.028 * Math.sin(u * Math.PI * 0.95) + 0.018 * u], 0.0098), 0.016); }
  // neck
  d = smin(d, cone(P, [0, 1.00, -0.030], [0, 1.225, -0.018], 0.050, 0.043), 0.035); d = smin(d, muscle(p, [0.013, 0.985, 0.052], [0.053, 1.232, -0.020], 0.0075, 0.0125, 0.010, 0.5), 0.012); d = smin(d, cone(P, [0, 1.03, 0.022], [0, 1.165, 0.028], 0.0135, 0.0155), 0.016); d = smin(d, muscle(p, [0.10, 0.992, -0.040], [0.026, 1.20, -0.046], 0.014, 0.022, 0.016, 0.5), 0.03);
  if (y > 1.08) d = smin(d, face(P), 0.018);
  if (y < 0.10) { const l = leg(p); d = smin(d, l, 0.035); }
  return d;
}
function leg(p) { // skin over bone: no calf to speak of, big knees
  let l = muscle(p, HIP, KNEE, 0.046, 0.043, 0.027, 0.22); l = smin(l, muscle(p, add(KNEE, [0, 0, -0.012]), ANK, 0.026, 0.029, 0.0175, 0.22), 0.02); l = smin(l, ell(p, add(KNEE, [0, 0.004, 0.017]), [0.029, 0.036, 0.021]), 0.016); l = smin(l, cone(p, add(KNEE, [0.004, -0.035, 0.018]), add(ANK, [0, 0.05, 0.013]), 0.010, 0.009), 0.014); l = smin(l, ball(p, add(KNEE, [0.022, -0.022, -0.004]), 0.017), 0.016); l = smin(l, ball(p, add(KNEE, [-0.021, -0.018, -0.004]), 0.018), 0.016);
  l = smin(l, ball(p, add(ANK, [0.019, 0.004, 0]), 0.0145), 0.016); l = smin(l, ball(p, add(ANK, [-0.017, 0.012, 0.002]), 0.0145), 0.016); const heel = add(ANK, [0, -0.022, -0.028]); l = smin(l, cone(p, heel, add(ANK, [0, -0.02, 0]), 0.021, 0.020), 0.022); const ball0 = [0.088, -1.092, 0.030]; l = smin(l, cone(p, ANK, ball0, 0.021, 0.017), 0.022);
  for (let i = 0; i < 5; i++) { const o = (i - 1.6) * 0.0135, a = [0.088 + o * 0.95, -1.090 + Math.abs(i - 1) * 0.004, 0.032], b2 = [0.086 + o * 1.10, -1.090 - [0.050, 0.055, 0.048, 0.040, 0.030][i], 0.044 + 0.004 * (i % 2)]; l = smin(l, cone(p, a, b2, i ? 0.0095 : 0.0125, i ? 0.0062 : 0.0092), 0.007); } return l;
}
// The head, in its own space: 0 is the joint under the skull. Eyes nobody ever needed: the lids have grown together over them. A nose worn flat, a wide mouth that breathes, large ears
function face(P) {
  const h = [P[0] - HD[0], P[1] - HD[1], P[2] - HD[2]], q = [Math.abs(h[0]), h[1], h[2]]; let d = ell(h, [0, 0.128, 0.000], [0.0735, 0.088, 0.096]); d = smin(d, ell(h, [0, 0.150, -0.026], [0.071, 0.070, 0.074]), 0.03);
  d = smin(d, ell(h, [0, 0.062, 0.044], [0.0525, 0.070, 0.0525]), 0.03); d = smin(d, cone(q, [0.055, 0.046, 0.004], [0.022, -0.010, 0.074], 0.0125, 0.0125), 0.026); d = smin(d, ell(h, [0, -0.008, 0.083], [0.021, 0.016, 0.015]), 0.02); d = smin(d, ell(h, [0, 0.020, 0.074], [0.036, 0.032, 0.026]), 0.02);
  d = smax(d, -ell(q, [0.082, 0.130, 0.040], [0.017, 0.032, 0.034]), 0.026); d = smax(d, -ell(q, [0.062, 0.034, 0.058], [0.014, 0.026, 0.026]), 0.034);                           // temples and cheeks fallen in
  d = smin(d, cone(q, [0.031, 0.073, 0.0800], [0.060, 0.083, 0.028], 0.0098, 0.0080), 0.028);
  d = smax(d, -ell(q, [0.0315, 0.0965, 0.1010], [0.0205, 0.0150, 0.0175]), 0.012); d = smin(d, ell(q, [0.0312, 0.0945, 0.0735], [0.0152, 0.0138, 0.0142]), 0.0045); d = smin(d, cone(q, [0.010, 0.1155, 0.0925], [0.047, 0.1145, 0.0735], 0.0078, 0.0078), 0.014);
  d = smin(d, cone(h, [0, 0.110, 0.0905], [0, 0.066, 0.1035], 0.0060, 0.0090), 0.012); d = smin(d, ell(h, [0, 0.0600, 0.1030], [0.0135, 0.0092, 0.0100]), 0.010); d = smin(d, ell(q, [0.0135, 0.0570, 0.0960], [0.0074, 0.0076, 0.0092]), 0.006); d = smax(d, -ell(q, [0.0070, 0.0505, 0.1035], [0.0038, 0.0050, 0.0058]), 0.003);
  // the mouth: lips round a slit that goes back into the dark
  const lz = 0.0985 - q[0] * q[0] * 17; d = smin(d, cone(h, [0, 0.0300, 0.0905], [0, 0.0040, 0.0890], 0.021, 0.019), 0.018); d = smin(d, Math.hypot(h[1] - (0.0272 + 0.0014 * Math.cos(q[0] * 260) - q[0] * 0.09), h[2] - lz, Math.max(0, q[0] - 0.026)) - 0.0050, 0.005); d = smin(d, Math.hypot(h[1] - (0.0122 + q[0] * 0.20), h[2] - lz + 0.0012, Math.max(0, q[0] - 0.026)) - 0.0056, 0.005);
  d = smax(d, -ell(h, [0, 0.0198, 0.1000], [0.0275, 0.0046 + 0.001 * Math.cos(q[0] * 120), 0.024]), 0.0025); d = smax(d, -ell(h, [0, 0.0190, 0.0700], [0.0225, 0.0140, 0.0240]), 0.004); d = smax(d, -cone(q, [0.0205, 0.0520, 0.1000], [0.0365, 0.0220, 0.0880], 0.0022, 0.0030), 0.014);
  for (let i = -4; i <= 4; i++) { const a = i * 0.0054; d = Math.min(d, ell(h, [a, 0.0262, 0.0905 - a * a * 14], [0.0026, 0.0058, 0.0022])); d = Math.min(d, ell(h, [a * 0.94, 0.0118, 0.0885 - a * a * 14], [0.0024, 0.0050, 0.0021])); }        // teeth
  // ears, standing off the head as if they had been pressed against floors
  { const c = [0.0665, 0.080, -0.004], e = sub(q, c), u = e[0] * 0.80 - e[2] * 0.60, w = e[0] * 0.60 + e[2] * 0.80, v = e[1] + w * 0.18; let r = Math.hypot(w / 0.0215, v / 0.0365); let a = Math.max(Math.abs(u - 0.0075 - 0.006 * r * r) - 0.0031, (r - 1) * 0.021); a = smin(a, Math.hypot((r - 0.94) * 0.022, u - 0.0155) - 0.0034, 0.003); a = smin(a, Math.hypot((r - 0.52) * 0.022, u - 0.0125) - 0.0022 + (w > 0.004 ? 0.01 : 0), 0.004); a = smin(a, ell([w, v, u], [0.0165, -0.004, 0.012], [0.0042, 0.0072, 0.0050]), 0.004); a = smin(a, ell([w, v, u], [0.0095, -0.034, 0.0125], [0.0082, 0.0085, 0.0038]), 0.006); a = smin(a, ell([w, v, u], [0.004, 0.0, 0.000], [0.0125, 0.020, 0.0095]), 0.008); a = smax(a, -ell([w, v, u], [0.006, -0.003, 0.0165], [0.0075, 0.0120, 0.0085]), 0.003); d = smin(d, a, 0.006); }
  return d;
}
// ---------- one arm ----------
const UA = 0.50, FA = 0.55, W0 = UA + FA, AJ = { uarm: [0, 0, 0], farm: [UA, 0, 0], hand: [W0, 0, 0] }, APAR = { uarm: null, farm: 'uarm', hand: 'farm' };
// each finger: root (along, to the thumb, to the palm), its three bones, which way it points (to the thumb)
const FING = { i: [0.112, 0.0315, 0, [0.066, 0.045, 0.033], 0.10], m: [0.118, 0.0085, 0, [0.075, 0.052, 0.036], 0.012], r: [0.112, -0.0140, 0, [0.070, 0.048, 0.035], -0.075], p: [0.100, -0.0345, 0, [0.054, 0.036, 0.030], -0.19], t: [0.030, 0.0300, 0.010, [0.056, 0.050, 0.038], 0.66] }, FD = {}, FJ = {}, FEND = {};
for (const k in FING) { const [a, s, n, l, sp] = FING[k], d = FD[k] = nrm(k === 't' ? [1, sp, 0.22] : [1, sp, 0]); let p = [W0 + a, s, n]; l.forEach((q, i) => { AJ[k + (i + 1)] = p; APAR[k + (i + 1)] = i ? k + i : 'hand'; p = add(p, d, q); }); FEND[k] = p; FJ[k] = [...l]; }
const AB = Object.keys(AJ);
function arm(p) {
  const x = p[0], y = p[1], z = p[2]; let d;
  // upper arm: the deltoid, two heads in front, three behind
  d = muscle(p, [-0.004, 0, 0], [0.17, 0, -0.002], 0.041, 0.046, 0.028, 0.35); d = smin(d, muscle(p, [0.08, 0.004, 0.016], [UA - 0.012, 0, 0.010], 0.016, 0.0275, 0.013, 0.52), 0.014); d = smin(d, muscle(p, [0.06, -0.002, -0.017], [UA - 0.03, 0, -0.016], 0.018, 0.0275, 0.0145, 0.36), 0.014); d = smin(d, cone(p, [0.05, 0, 0], [UA, 0, 0], 0.022, 0.021), 0.02);
  // elbow
  d = smin(d, ball(p, [UA + 0.004, 0, -0.020], 0.0165), 0.014); d = smin(d, ball(p, [UA - 0.006, -0.024, -0.004], 0.0145), 0.016); d = smin(d, ball(p, [UA - 0.002, 0.022, -0.002], 0.0150), 0.016);
  // forearm: thick near the elbow, then only cords
  d = smin(d, muscle(p, [UA - 0.045, 0.020, 0.004], [UA + 0.40, 0.018, -0.003], 0.012, 0.0285, 0.0105, 0.30), 0.012); d = smin(d, muscle(p, [UA + 0.004, -0.016, 0.008], [UA + 0.42, -0.010, 0.008], 0.014, 0.0295, 0.0105, 0.27), 0.014); d = smin(d, muscle(p, [UA + 0.01, -0.012, -0.012], [UA + 0.40, -0.006, -0.010], 0.012, 0.0215, 0.0095, 0.28), 0.010); d = smin(d, cone(p, [UA, 0, 0], [W0, 0, 0], 0.020, 0.0165), 0.016);
  if (x > UA + 0.2) { for (const [s, n] of [[0.007, 0.0145], [-0.006, 0.0150]]) d = smin(d, cone(p, [UA + 0.26, s, n - 0.002], [W0 - 0.008, s * 0.8, n], 0.0042, 0.0035), 0.007); d = smin(d, ball(p, [W0 - 0.016, -0.0165, -0.0085], 0.0105), 0.010); d = smin(d, ball(p, [W0 - 0.010, 0.017, 0.001], 0.0100), 0.010); }
  return x > W0 - 0.10 ? smin(d, hand(p), 0.016) : d;
}
function hand(p, only) {
  let d = 9, best = 'hand', bd = 9;
  if (!only) { const q = [p[0] - W0, p[1], p[2]]; d = cone(q, [-0.03, 0, 0], [0.022, 0, 0], 0.0165, 0.0185);
    for (const [k, r0, r1] of [['i', 0.0110, 0.0122], ['m', 0.0118, 0.0126], ['r', 0.0112, 0.0118], ['p', 0.0100, 0.0108]]) { const [a, s] = FING[k]; d = smin(d, cone(q, [0.018, s * 0.42, -0.001], [a - 0.004, s, -0.001], r0, r1), 0.013); d = smin(d, ball(q, [a - 0.001, s, -0.0062], r1 * 0.80), 0.006); d = smin(d, cone(q, [0.004, s * 0.32, -0.0132], [a - 0.008, s * 0.96, -0.0118], 0.0025, 0.0036), 0.0045); }
    d = smin(d, muscle(q, [0.014, 0.012, 0.010], [0.082, 0.045, 0.014], 0.011, 0.0165, 0.0095, 0.45), 0.014); d = smin(d, muscle(q, [0.012, -0.018, 0.009], [0.088, -0.036, 0.007], 0.010, 0.0135, 0.0085, 0.4), 0.014); d = smin(d, cone(q, [0.094, 0.032, 0.0085], [0.088, -0.034, 0.0085], 0.0080, 0.0075), 0.012); d = smax(d, -ell(q, [0.058, 0.000, 0.026], [0.030, 0.0165, 0.0145]), 0.012); }
  for (const k in FING) { const dir = FD[k], T = k === 't', r0 = T ? 0.0112 : k === 'p' ? 0.0086 : 0.0099; let q = AJ[k + 1], f = 9; const back = T ? nrm([-0.12, -0.25, -1]) : [0, 0, -1];
    FING[k][3].forEach((w, i) => { const e = add(q, dir, w), r = r0 * [1, 0.90, 0.78][i], a = add(q, back, -r * 0.10); f = smin(f, muscle(p, a, e, r * 0.98, r * 1.02, r * (i === 2 ? 0.60 : 0.86), 0.42), 0.004); if (i || !T) f = smin(f, ball(p, add(q, back, r * 0.10), r * 1.10), 0.004); if (i < 2) f = smin(f, muscle(p, add(add(q, dir, w * 0.2), back, -r * 0.42), add(add(q, dir, w * 0.82), back, -r * 0.42), r * 0.5, r * 0.72, r * 0.5, 0.5), 0.004); q = e; });
    const r = r0 * 0.72; f = smin(f, ell2(p, add(add(q, dir, -0.010), back, -r * 0.35), dir, 0.0125, r * 1.02), 0.004);                                      // the pad of the fingertip
    { const c = add(add(q, dir, -0.0085), back, r * 0.80), v = sub(p, c), al = dot(v, dir), up = dot(v, back), sd = Math.sqrt(Math.max(0, dot(v, v) - al * al - up * up)); f = Math.min(f, Math.max(Math.abs(up + sd * sd * 52 - 0.0002) - 0.0010, sd - r * 0.86, Math.abs(al - 0.0012) - 0.0112)); }          // a nail, a little too long
    if (f < bd) { bd = f; best = k; } d = smin(d, f, 0.0065); }
  return only ? best : d;
}
const ell2 = (p, c, dir, a, r) => { const v = sub(p, c), al = dot(v, dir), s = Math.sqrt(Math.max(0, dot(v, v) - al * al)), k0 = Math.hypot(al / a, s / r), k1 = Math.hypot(al / a / a, s / r / r); return k0 < 1e-6 ? -r : k0 * (k0 - 1) / k1; };

// ---------- surface nets ----------
function mesh(f, lo, hi, h, keep) {
  const N = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), id = (i, j, k) => i + N[0] * (j + N[1] * k), F = new Float32Array(N[0] * N[1] * N[2]), Q = 6;       // coarse first: a block far from the surface is not looked at closely
  for (let k = 0; k < N[2]; k += Q) for (let j = 0; j < N[1]; j += Q) for (let i = 0; i < N[0]; i += Q) { const c = f([lo[0] + (i + Q / 2) * h, lo[1] + (j + Q / 2) * h, lo[2] + (k + Q / 2) * h]), near = Math.abs(c) < Q * h * 1.8; for (let z = k; z < Math.min(N[2], k + Q); z++) for (let y = j; y < Math.min(N[1], j + Q); y++) for (let x = i; x < Math.min(N[0], i + Q); x++) F[id(x, y, z)] = near ? f([lo[0] + x * h, lo[1] + y * h, lo[2] + z * h]) : c; }
  const at = new Int32Array(F.length).fill(-1), pos = [], idx = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) { const v = C.map(c => F[id(i + c[0], j + c[1], k + c[2])]), m = v.filter(x => x < 0).length; if (!m || m === 8) continue; let s = [0, 0, 0], n = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); for (let c = 0; c < 3; c++) s[c] += lerp(C[a][c], C[b][c], t); n++; } at[id(i, j, k)] = pos.length; pos.push([lo[0] + (i + s[0] / n) * h, lo[1] + (j + s[1] / n) * h, lo[2] + (k + s[2] / n) * h]); }
  for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) { const a = F[id(i, j, k)] < 0; for (let c = 0; c < 3; c++) { const o = [[1, 0, 0], [0, 1, 0], [0, 0, 1]][c]; if (a === F[id(i + o[0], j + o[1], k + o[2])] < 0) continue; const u = [[0, 1, 0], [0, 0, 1], [1, 0, 0]][c], w = [[0, 0, 1], [1, 0, 0], [0, 1, 0]][c], q = (x, y) => at[id(i - u[0] * x - w[0] * y, j - u[1] * x - w[1] * y, k - u[2] * x - w[2] * y)], A = q(0, 0), B = q(1, 0), D = q(1, 1), G = q(0, 1); if (Math.min(A, B, D, G) < 0) continue; a ? idx.push(A, B, D, A, D, G) : idx.push(A, D, B, A, G, D); } }
  const grad = p => { const e = h * 0.32; return nrm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]); };
  for (const p of pos) for (let n = 0; n < 2; n++) { const g = grad(p), d = clamp(f(p), -h, h) * 0.9; for (let c = 0; c < 3; c++) p[c] -= g[c] * d; }
  const nor = pos.map(grad), ao = pos.map((p, i) => { let o = 0, w = 1; for (const s of [0.005, 0.012, 0.028, 0.06]) { o += w * Math.max(0, s - f(add(p, nor[i], s))) / s; w *= 0.8; } return clamp(1 - o * 0.40); });
  const map = new Int32Array(pos.length).fill(-1), out = { pos: [], nor: [], ao: [], idx: [] }; for (let t = 0; t < idx.length; t += 3) { const q = [idx[t], idx[t + 1], idx[t + 2]]; if (keep && !q.every(i => keep(pos[i]))) continue; for (const i of q) { if (map[i] < 0) { map[i] = out.pos.length; out.pos.push(pos[i]); out.nor.push(nor[i]); out.ao.push(ao[i]); } out.idx.push(map[i]); } } return out;
}

// ---------- weights, and what a place on the skin is like ----------
const top = W => { W = W.filter(w => w[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = W.reduce((a, w) => a + w[1], 0); return W.map(([n, w]) => [n, w / s]); };
const SPINE = ['hips', 'sp1', 'sp2', 'sp3', 'sp4', 'neck', 'head'];
function weighTrunk(p) {
  const s = p[0] > 0 ? 'L' : 'R', y = p[1], q = [Math.abs(p[0]), y, p[2]], h = sub(p, HD);
  if (y < -0.02) { const l = ss(0.02, -0.12, y - (q[0] < 0.03 ? 0.05 : 0)), k = ss(KNEE[1] + 0.05, KNEE[1] - 0.05, y), a = ss(ANK[1] + 0.035, ANK[1] - 0.035, y); return top([['hips', 1 - l], ['thigh' + s, l * (1 - k)], ['shin' + s, k * (1 - a)], ['foot' + s, a]]); }
  if (y > HD[1] - 0.035 && (h[2] > 0.028 || h[1] > 0.045)) { const j = ss(0.024, 0.014, h[1] - 0.0 + (Math.abs(h[0]) > 0.03 ? (Math.abs(h[0]) - 0.03) * -1.1 : 0)) * ss(0.0, 0.05, h[2]) * ss(-0.05, -0.02, h[1]), n = 1 - ss(-0.035, 0.01, h[1]) * 1; return top([['jaw', j], ['head', (1 - j) * (1 - n * 0.6)], ['neck', (1 - j) * n * 0.6]]); }
  const W = []; for (let i = 0; i < SPINE.length; i++) { const a = J[SPINE[i]][1], b = i < SPINE.length - 1 ? J[SPINE[i + 1]][1] : 9, r = i > 4 ? 0.035 : 0.075, up = i ? ss(a - r, a + r, y) : 1, dn = b < 9 ? 1 - ss(b - r, b + r, y) : 1; W.push([SPINE[i], up * dn]); } return top(W);
}
function weighArm(p) {
  const x = p[0]; if (x < UA + 0.12) { const e = ss(UA - 0.045, UA + 0.045, x - p[2] * 0.4); return top([['uarm', 1 - e], ['farm', e]]); }
  const a = x - W0; if (a < 0.02) { const t = ss(-0.03, 0.02, a); return top([['farm', 1 - t], ['hand', t]]); } const k = hand(p, true);
  const b0 = AJ[k + 1], d = FD[k], l = FJ[k], u = dot(sub(p, b0), d), r = 0.0085, e = [ss(-r * 1.3, r * 1.0, u), ss(l[0] - r, l[0] + r, u), ss(l[0] + l[1] - r, l[0] + l[1] + r, u)], near = k === 't' ? ss(0.030, 0.018, Math.abs(p[1] - b0[1] - d[1] * u)) : 1; e[0] *= near;
  return top([['hand', 1 - e[0]], [k + 1, e[0] * (1 - e[1])], [k + 2, e[1] * (1 - e[2]) * near], [k + 3, e[2] * near]]);
}
// four numbers a corner: nail or tooth, dirt, blood near the skin, folds (over a joint)
function paintTrunk(p) {
  const h = sub(p, HD), x = Math.abs(h[0]), out = [0, 0, 0, 0]; if (p[1] > 1.12) { const lip = ss(0.0045, 0.0015, Math.min(Math.abs(h[1] - 0.0272), Math.abs(h[1] - 0.0122)) - 0.0035) * ss(0.029, 0.024, x) * ss(0.080, 0.090, h[2]); const inside = h[2] < 0.0935 - x * x * 14 && h[2] > 0.045 && x < 0.026 && h[1] > 0.004 && h[1] < 0.034; let tooth = 0; if (inside) for (let i = -4; i <= 4; i++) { const a = i * 0.0054; tooth = Math.max(tooth, ss(0.0036, 0.0022, Math.hypot(h[0] - a, h[2] - 0.0905 + a * a * 14)) * ss(0.0215, 0.0240, h[1]), ss(0.0036, 0.0022, Math.hypot(h[0] - a * 0.94, h[2] - 0.0885 + a * a * 14)) * ss(0.0165, 0.0140, h[1])); }
    out[0] = tooth; out[2] = inside ? 1 - tooth : Math.max(lip * 0.8, ss(0.020, 0.010, Math.hypot(h[0] ? x - 0.031 : 0, h[1] - 0.0945)) * ss(0.07, 0.08, h[2]) * 0.55, ss(0.070, 0.080, x) * ss(0.12, 0.10, h[1]) * 0.6, ss(0.018, 0.008, Math.hypot(h[0], h[1] - 0.058)) * ss(0.09, 0.1, h[2]) * 0.6); out[1] = ss(0.095, 0.112, h[2]) * 0.5 + ss(0.10, 0.17, h[1]) * 0.25; out[3] = inside && !tooth ? 1 : 0; }
  else if (p[1] < -0.40) { out[1] = ss(-0.95, -1.08, p[1]) * 0.6; out[2] = Math.max(ss(0.05, 0.02, Math.abs(p[1] - KNEE[1])) * 0.5, ss(-1.04, -1.10, p[1]) * 0.7); }
  return out;
}
function paintArm(p) {
  const a = p[0] - W0, out = [0, 0, 0, 0]; if (a < -0.04) { out[2] = ss(0.05, 0.02, Math.abs(p[0] - UA)) * ss(0.0, -0.014, p[2]) * 0.6; out[1] = ss(0.35, 0.0, -a) * 0.35; return out; }
  const palm = ss(0.002, 0.010, p[2]); out[1] = 0.35 + 0.6 * palm; const k = hand(p, true), b0 = AJ[k + 1], d = FD[k], l = FJ[k], u = dot(sub(p, b0), d), L = l[0] + l[1] + l[2];
  if (u > -0.012) { let f = 0; for (const j of [0, l[0], l[0] + l[1]]) { f = Math.max(f, ss(0.0095, 0.002, Math.abs(u - j))); out[2] = Math.max(out[2], ss(0.012, 0.004, Math.abs(u - j)) * 0.55 * (1 - palm)); } out[3] = f; const tip = ss(L - 0.024, L - 0.006, u); out[2] = Math.max(out[2], tip * 0.9); out[1] = Math.max(out[1], 0.45 + 0.55 * tip);
    const T = k === 't', r = (T ? 0.0112 : k === 'p' ? 0.0086 : 0.0099) * 0.72, back = T ? nrm([-0.12, -0.25, -1]) : [0, 0, -1], v = sub(p, add(add(FEND[k], d, -0.0085), back, r * 0.80)), al = dot(v, d), up = dot(v, back), sd = Math.sqrt(Math.max(0, dot(v, v) - al * al - up * up)); if (Math.abs(al - 0.0012) < 0.0118 && sd < r * 0.95 && up + sd * sd * 52 > -0.0009) out[0] = 1; }
  return out;
}

// ---------- the file: [u32 length of the json] json, then the arrays, each at a multiple of 4 ----------
const fine = +process.argv[2] || 1, bufs = [], meta = { bones: TB.map(n => [n, PAR[n], J[n]]), arm: AB.map(n => [n, APAR[n], AJ[n]]), yokes: YOKES, toe: TOE, tips: FEND, dirs: FD, parts: {} }; let size = 0;
const push = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; bufs.push(b, Buffer.alloc(pad)); const at = size; size += b.length + pad; return [at, a.length]; };
const join = (...M) => { const o = { pos: [], nor: [], ao: [], idx: [] }; for (const m of M) { const n = o.pos.length; for (const k of ['pos', 'nor', 'ao']) for (const v of m[k]) o[k].push(v); for (const i of m.idx) o.idx.push(i + n); } return o; };
function put(name, m, names, weigh, paint) {
  const n = m.pos.length, P = new Uint16Array(n * 3), Q = new Int8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), pt = new Uint8Array(n * 4), lo = [0, 1, 2].map(c => Math.min(...m.pos.map(p => p[c])) - 1e-4), R = Math.max(...[0, 1, 2].map(c => Math.max(...m.pos.map(p => p[c])) - lo[c])) + 1e-4; if (n > 65535) throw new Error('too many corners ' + n);
  m.pos.forEach((p, i) => { for (let c = 0; c < 3; c++) { P[i * 3 + c] = Math.round((p[c] - lo[c]) / R * 65535); Q[i * 4 + c] = Math.round(m.nor[i][c] * 127); } Q[i * 4 + 3] = Math.round(m.ao[i] * 127); paint(p).forEach((v, c) => { pt[i * 4 + c] = Math.round(clamp(v) * 255); }); const w = weigh(p); let r = 255; w.forEach(([b, v], k) => { const q = k === w.length - 1 ? r : Math.min(r, Math.round(v * 255)); r -= q; si[i * 4 + k] = names.indexOf(b); sw[i * 4 + k] = q; }); });
  meta.parts[name] = { lo, R, pos: push(P), nor: push(Q), si: push(si), sw: push(sw), pt: push(pt), idx: push(new Uint16Array(m.idx)) }; console.log(name, n, 'corners', m.idx.length / 3, 'triangles');
}
const CUT = 1.150;      // the head is meshed finer; the two halves overlap a little under the jaw
put('trunk', join(mesh(trunk, [-0.24, -1.18, -0.16], [0.24, 1.24, 0.16], 0.0118 * fine, p => p[1] < CUT + 0.014), mesh(trunk, [-0.12, 1.11, -0.14], [0.12, 1.45, 0.13], 0.0047 * fine, p => p[1] > CUT)), TB, weighTrunk, paintTrunk);
put('arm', join(mesh(arm, [-0.06, -0.08, -0.08], [W0 - 0.03, 0.08, 0.08], 0.0118 * fine, p => p[0] < W0 - 0.052), mesh(arm, [W0 - 0.09, -0.10, -0.05], [W0 + 0.31, 0.19, 0.07], 0.0045 * fine, p => p[0] > W0 - 0.060)), AB, weighArm, paintArm);
const js = Buffer.from(JSON.stringify(meta)), pad = (4 - js.length % 4) % 4, head = Buffer.alloc(4); head.writeUInt32LE(js.length + pad); fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, Buffer.concat([head, js, Buffer.alloc(pad, 32), ...bufs])); console.log((fs.statSync(OUT).size / 1024).toFixed(0), 'KB');
