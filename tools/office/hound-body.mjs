// Sculpts the hound (js/office/fears/hound.js) and writes assets/office/hound-body.bin: node tools/office/hound-body.mjs
// Something between a sighthound and a starved deer: withers at 1.2 m, a deep narrow chest, legs that fold once too often, the head of a dog that has been hungry for years, but the eyes sit in front of it like a person's.
// Distance functions, meshed with surface nets (head and feet finer), weighted to bones by distance; claws, teeth, eyes and ears are laid on as small separate shells.
// Metres, y up, facing +z, +x is its left.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/office/hound-body.bin');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], mir = a => [-a[0], a[1], a[2]];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
let seed = 20260831; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, rr = (a, b) => a + (b - a) * R();

// ---------- bones ----------
const O = [0, 1.21, 0.79], D = nrm([0, -0.253, 0.967]), U = [0, D[2], -D[1]], SHORT = 0.80, hd = (x, v, w0, w = w0 < 0.12 ? w0 : 0.12 + (w0 - 0.12) * SHORT) => [x, O[1] + U[1] * v + D[1] * w, O[2] + U[2] * v + D[2] * w];                          // the head's own measure: across, up, along (0 at the back of the skull, 0.30 the nose; beyond the eyes, at 0.12, it is drawn together by SHORT)
const BONES = [['pelvis', null, [0, 1.04, -0.40]], ['spine', 'pelvis', [0, 1.12, -0.18]], ['chest', 'spine', [0, 1.10, 0.10]], ['neck1', 'chest', [0, 1.08, 0.40]], ['neck2', 'neck1', [0, 1.15, 0.60]], ['head', 'neck2', O], ['jaw', 'head', hd(0, -0.026, 0.062)],
  ['tail1', 'pelvis', [0, 1.06, -0.55]], ['tail2', 'tail1', [0, 0.92, -0.64]], ['tail3', 'tail2', [0, 0.75, -0.675]], ['tail4', 'tail3', [0, 0.57, -0.665]]];
const LEG = { F: { scap: [0.055, 1.17, 0.24], uarm: [0.105, 0.90, 0.40], farm: [0.112, 0.76, 0.20], cann: [0.115, 0.46, 0.315], past: [0.115, 0.20, 0.20], toes: [0.12, 0.046, 0.275] }, H: { thigh: [0.08, 1.00, -0.40], shin: [0.122, 0.745, -0.20], met: [0.112, 0.52, -0.505], hpast: [0.11, 0.235, -0.33], htoes: [0.112, 0.046, -0.415] } };
const TIP = { F: [0.122, 0.02, 0.375], H: [0.114, 0.02, -0.315] }, EAR = [hd(0.036, 0.044, 0.042), hd(0.060, 0.058, 0.000), hd(0.078, 0.046, -0.050)];
for (const s of ['L', 'R']) { const f = s === 'L' ? a => a : mir; for (const k of ['F', 'H']) { let par = k === 'F' ? 'chest' : 'pelvis'; for (const n in LEG[k]) { BONES.push([n + s, par, f(LEG[k][n])]); par = n + s; } } BONES.push(['ear' + s, 'head', f(EAR[0])], ['tip' + s, 'ear' + s, f(EAR[1])]); }
const NAMES = BONES.map(b => b[0]), J = Object.fromEntries(BONES.map(b => [b[0], b[2]]));
const NEXT = { pelvis: [0, 1.04, -0.5], spine: J.chest, chest: J.neck1, neck1: J.neck2, neck2: J.head, head: hd(0, 0.0, 0.30), jaw: hd(0, -0.050, 0.265), tail1: J.tail2, tail2: J.tail3, tail3: J.tail4, tail4: [0, 0.40, -0.62] };
for (const s of ['L', 'R']) { const f = s === 'L' ? a => a : mir; for (const k of ['F', 'H']) { const n = Object.keys(LEG[k]); n.forEach((q, i) => { NEXT[q + s] = f(i < n.length - 1 ? LEG[k][n[i + 1]] : TIP[k]); }); } NEXT['ear' + s] = f(EAR[1]); NEXT['tip' + s] = f(EAR[2]); }

// ---------- shapes ----------
const cone = (p, a, b, ra, rb) => { const ba = sub(b, a), pa = sub(p, a), h = clamp(dot(pa, ba) / dot(ba, ba)); return len(add(pa, ba, -h)) - lerp(ra, rb, h); };
const muscle = (p, a, b, ra, rm, rb, at = 0.4) => { const ba = sub(b, a), pa = sub(p, a), h = clamp(dot(pa, ba) / dot(ba, ba)), r = h < at ? lerp(ra, rm, Math.sin(h / at * Math.PI / 2)) : lerp(rb, rm, Math.cos((h - at) / (1 - at) * Math.PI / 2)); return len(add(pa, ba, -h)) - r; };
const ell = (p, c, r) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], k0 = Math.hypot(x / r[0], y / r[1], z / r[2]), k1 = Math.hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return k0 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
const ball = (p, c, r) => len(sub(p, c)) - r;
// flat: the same shape squeezed across (x), so that it is a blade and not a sausage
const flat = (p, x0, k) => [x0 + (p[0] - x0) / k, p[1], p[2]];
const lineY = z => z < -0.18 ? lerp(1.04, 1.125, ss(-0.62, -0.18, z)) : lerp(1.125, 1.105, ss(-0.18, 0.40, z));       // the back seen from the side

function trunk(P) {
  const p = [Math.abs(P[0]), P[1], P[2]], z = P[2], y = P[1];
  // the cage: deep, narrow, keeled; hide sunk between the ribs
  let d = ell(P, [0, 0.975, 0.10], [0.122, 0.205, 0.355]); d = smin(d, ell(P, [0, 0.865, 0.21], [0.062, 0.115, 0.215]), 0.07);
  { const on = ss(-0.23, -0.10, z) * ss(0.34, 0.22, z) * ss(0.80, 0.88, y) * ss(1.12, 1.04, y) * ss(0.03, 0.075, p[0]), w = z + 0.42 * (y - 1.0) + 0.9 * (y - 1.0) ** 2; d -= on * (0.0085 * Math.pow(0.5 + 0.5 * Math.cos(w * Math.PI * 2 / 0.052), 1.5) - 0.0045); }
  // the loin: a rope of muscle either side of the spine, and nothing under it
  let b = cone([p[0] * 0.92, y, z], [0.022, 1.075, 0.02], [0.03, 1.035, -0.38], 0.056, 0.050); b = smin(b, cone(P, [0, 0.98, -0.05], [0, 0.99, -0.34], 0.066, 0.050), 0.05); d = smin(d, b, 0.055);
  d = smin(d, cone(p, [0.0, 0.93, -0.12], [0.045, 0.93, -0.37], 0.022, 0.018), 0.05);                                   // the fold of skin from the last rib to the thigh
  // hips
  d = smin(d, ell(P, [0, 1.02, -0.44], [0.072, 0.068, 0.12]), 0.05); d = smin(d, cone(p, [0.052, 1.098, -0.335], [0.072, 1.075, -0.37], 0.016, 0.018), 0.026); d = smin(d, ball(p, [0.046, 1.015, -0.565], 0.024), 0.035);
  // the spine stands up out of it, knob by knob
  { const zz = clamp(z, -0.56, 0.34), k = Math.round((zz + 0.56) / 0.047), c = k * 0.047 - 0.56; d = smin(d, ell(P, [0, lineY(c) + 0.026, c], [0.0105, 0.023, 0.015]), 0.022); d = smin(d, cone(P, [0, lineY(zz) + 0.004, zz - 0.001], [0, lineY(zz) + 0.004, zz + 0.001], 0.022, 0.022), 0.035); }
  // neck: laid flat from side to side, a windpipe under it, cords down to the breastbone
  let n = cone(flat(P, 0, 0.72), [0, 1.055, 0.30], [0, 1.135, 0.58], 0.108, 0.070); n = smin(n, cone(flat(P, 0, 0.78), [0, 1.135, 0.58], [0, 1.195, 0.80], 0.070, 0.054), 0.03); n = smin(n, cone(P, [0, 0.95, 0.42], [0, 1.125, 0.78], 0.030, 0.020), 0.03); n = smin(n, cone(p, [0.028, 0.93, 0.43], [0.040, 1.185, 0.79], 0.017, 0.014), 0.022); d = smin(d, n, 0.05);
  // tail: skin on bone
  const T = [J.tail1, J.tail2, J.tail3, J.tail4, NEXT.tail4], tr = [0.027, 0.0165, 0.0125, 0.0100, 0.0050]; let t = cone(P, [0, 1.055, -0.49], T[0], 0.036, tr[0]); for (let i = 0; i < 4; i++) t = smin(t, cone(P, T[i], T[i + 1], tr[i], tr[i + 1]), 0.012); d = smin(d, t, 0.03);
  return d;
}
function foreleg(p) { // p: |x|
  const L = LEG.F, q = flat(p, 0.085, 0.62); let d = 9;
  // shoulder blade with its spine showing, the arm, and the flat muscle behind them down to the elbow
  d = cone(flat(p, 0.075, 0.5), [0.072, 1.135, 0.215], add(L.uarm, [-0.012, 0.02, -0.02]), 0.058, 0.040); d = smin(d, cone(p, [0.074, 1.165, 0.235], add(L.uarm, [0.004, 0.02, -0.01]), 0.0085, 0.013), 0.018); d = smin(d, ball(p, add(L.uarm, [0.0, 0, 0.002]), 0.033), 0.03);
  d = smin(d, muscle(q, add(L.uarm, [-0.004, 0, 0]), L.farm, 0.040, 0.043, 0.026, 0.4), 0.03); d = smin(d, muscle(q, [0.088, 1.06, 0.17], add(L.farm, [0, 0.01, -0.012]), 0.044, 0.050, 0.022, 0.4), 0.04); d = smin(d, ball(p, add(L.farm, [0.002, 0.008, -0.022]), 0.0195), 0.016);
  // forearm: meat only at the top, then bone and a cord behind it
  d = smin(d, muscle(p, L.farm, L.cann, 0.026, 0.0315, 0.0165, 0.24), 0.018); d = smin(d, cone(p, add(L.farm, [0, -0.06, -0.012]), add(L.cann, [0, 0.02, -0.022]), 0.012, 0.0062), 0.012);
  d = smin(d, ell(p, add(L.cann, [0, 0, 0.004]), [0.0215, 0.029, 0.0235]), 0.014); d = smin(d, ball(p, add(L.cann, [0, 0.004, -0.023]), 0.0105), 0.012);
  d = smin(d, muscle(p, L.cann, L.past, 0.0165, 0.0145, 0.0135, 0.2), 0.012); d = smin(d, cone(p, add(L.cann, [0, -0.02, 0.0225]), add(L.past, [0, 0.03, 0.0195]), 0.0052, 0.0046), 0.007);
  d = smin(d, ell(p, L.past, [0.0195, 0.0225, 0.020]), 0.012); d = smin(d, ball(p, add(L.past, [0, 0.010, -0.018]), 0.0095), 0.012); d = smin(d, muscle(p, L.past, L.toes, 0.0155, 0.0150, 0.0205, 0.3), 0.012);
  return smin(d, paw(p, L.toes, 1), 0.016);
}
function hindleg(p) {
  const L = LEG.H, q = flat(p, 0.078, 0.56); let d = 9;
  d = muscle(q, [0.074, 1.02, -0.40], add(L.shin, [-0.012, 0.012, -0.006]), 0.070, 0.082, 0.034, 0.36); d = smin(d, muscle(q, [0.062, 1.00, -0.53], add(L.shin, [-0.014, -0.070, -0.060]), 0.044, 0.062, 0.026, 0.36), 0.05); d = smin(d, ball(p, [0.090, 1.015, -0.425], 0.026), 0.03);
  d = smin(d, ell(p, add(L.shin, [0, 0.004, 0.008]), [0.026, 0.036, 0.029]), 0.022);
  // the shin and, well clear of it, the cord to the heel
  d = smin(d, muscle(p, L.shin, L.met, 0.027, 0.0315, 0.0150, 0.22), 0.03); { const heel = add(L.met, [0, 0.030, -0.027]), up = add(L.shin, [-0.014, -0.055, -0.085]); d = smin(d, cone(p, up, heel, 0.0185, 0.0072), 0.010); d = smin(d, cone(p, heel, add(L.met, [0, 0.0, -0.008]), 0.0115, 0.0165), 0.012); }
  d = smin(d, ell(p, L.met, [0.0215, 0.027, 0.0225]), 0.012); d = smin(d, muscle(p, L.met, L.hpast, 0.0175, 0.0160, 0.0140, 0.2), 0.012); d = smin(d, cone(p, add(L.met, [0, -0.02, -0.024]), add(L.hpast, [0, 0.03, -0.0205]), 0.0056, 0.0050), 0.007);
  d = smin(d, ell(p, L.hpast, [0.0205, 0.0245, 0.0215]), 0.012); d = smin(d, ball(p, add(L.hpast, [0, 0.004, 0.0195]), 0.0095), 0.010); d = smin(d, muscle(p, L.hpast, L.htoes, 0.0160, 0.0152, 0.0205, 0.3), 0.012);
  return smin(d, paw(p, L.htoes, 0.96), 0.016);
}
const TOES = [[-0.030, 0.076, -0.20], [-0.0105, 0.099, -0.05], [0.0115, 0.101, 0.05], [0.0315, 0.078, 0.20]];       // across, along, spread: long as fingers
function toe(i, c, k) { const [x, l, sp] = TOES[i], y = c[1], a = [c[0] + x * 0.62 * k, y - 0.004, c[2] + 0.012], b = [c[0] + x * k + sp * 0.012, y - 0.004, c[2] + l * 0.52 * k], e = [c[0] + x * k + sp * 0.030, 0.0145, c[2] + l * k]; return [a, b, e]; }
function paw(p, c, k) { let d = ell(p, add(c, [0, -0.008, 0.012]), [0.029, 0.024, 0.030]); d = smin(d, ell(p, [c[0], 0.0135, c[2] + 0.010], [0.022, 0.0125, 0.020]), 0.010); for (let i = 0; i < 4; i++) { const [a, b, e] = toe(i, c, k); d = smin(d, cone(p, a, b, 0.0120, 0.0118), 0.008); d = smin(d, cone(p, b, e, 0.0118, 0.0092), 0.005); d = smin(d, ell(p, [e[0], 0.0085, e[2] - 0.006], [0.0085, 0.0078, 0.0115]), 0.004); } return smax(d, -p[1] + 0.0012, 0.004); }

const inHead = P => { const q = sub(P, O); const w = dot(q, D); return [P[0], dot(q, U), w < 0.12 ? w : 0.12 + (w - 0.12) / SHORT]; };
const mouth = w => -0.0290 - 0.0030 * ss(0.10, 0.18, w) + 0.0070 * ss(0.225, 0.285, w);                    // the edge of the upper jaw, from the corner under the eye to the nose
const half = w => lerp(0.0355, 0.0235, ss(0.105, 0.225, w)) + 0.0020 * ss(0.225, 0.26, w) - 0.006 * ss(0.268, 0.292, w);               // half the width of the muzzle
const ridge = w => 0.0320 - 0.0050 * ss(0.115, 0.142, w) + 0.0040 * ss(0.146, 0.168, w) - 0.0125 * ss(0.172, 0.205, w) + 0.0010 * ss(0.20, 0.24, w);                       // the line of the nose. It has been broken once, and grew together as it lay
// how far the lip hangs below that edge; q0: signed, for one side is torn
const hang = (w, q0) => (0.0045 + 0.0150 * ss(0.255, 0.205, w) * lerp(1, 0.62, ss(0.15, 0.10, w)) + 0.0018 * Math.sin(w * 150) + 0.0005 * Math.sin(w * 430 + 1)) * (1 - (q0 > 0 ? 0.95 * ss(0.021, 0.007, Math.abs(w - 0.196)) : 0.55 * ss(0.014, 0.005, Math.abs(w - 0.228))));
function skull(P) {
  const q = inHead(P), p = [Math.abs(q[0]), q[1], q[2]], [x, v, w] = p;
  let d = ell(p, [0, 0.013, 0.052], [0.0465, 0.052, 0.082]); d = smin(d, cone(p, [0, 0.062, -0.010], [0, 0.058, 0.060], 0.0070, 0.0050), 0.014);                     // the crest on top of it
  // the muzzle: deep and narrow, narrower above than below
  { const u = clamp(w, 0.095, 0.272), tp = ridge(u), bt = mouth(u), c = (tp + bt) / 2, hh = (tp - bt) / 2, up = clamp((v - bt) / (tp - bt)), hx = half(u) * lerp(0.98, 0.52, up * up), rr2 = 0.0105, a = Math.max(x - hx + rr2, 0), b = Math.max(Math.abs(v - c) - hh + rr2, 0), m = Math.hypot(a, b, w - u) + Math.min(0, Math.max(x - hx + rr2, Math.abs(v - c) - hh + rr2)) - rr2; d = smin(d, m, 0.022); }
  // skin drawn over bone: the arch of the cheek stands free, sunk above it (temple) and below it (cheek)
  d = smax(d, -ell(p, [0.055, 0.030, 0.074], [0.0190, 0.0190, 0.032]), 0.016); d = smax(d, -ell(p, [0.056, -0.024, 0.076], [0.0170, 0.0110, 0.030]), 0.014); d = smin(d, cone(p, [0.0470, -0.002, 0.028], [0.0480, 0.0005, 0.082], 0.0068, 0.0074), 0.016); d = smin(d, cone(p, [0.0480, 0.0005, 0.082], [0.0370, -0.0030, 0.128], 0.0074, 0.0050), 0.016);
  d = smin(d, ell(p, [0.0250, -0.022, 0.040], [0.0190, 0.040, 0.044]), 0.022); d = smin(d, cone(p, [0.012, -0.046, 0.030], [0.016, -0.045, 0.085], 0.0170, 0.0110), 0.022);                  // the muscle that shuts the jaw, and the throat
  // the brow, heavy and drawn together. Both eyes sit under it, deep, looking ahead
  d = smin(d, cone(p, [0.0090, 0.0365, 0.119], [0.0420, 0.0365, 0.101], 0.0080, 0.0072), 0.013); d = smin(d, cone(p, [0.0425, 0.0350, 0.100], [0.0455, 0.0060, 0.098], 0.0050, 0.0056), 0.013); d = smax(d, -ell(p, [0.0285, 0.0205, 0.126], [0.0125, 0.0098, 0.024]), 0.005);
  { const lid = (y0, bow, rad) => { const t = clamp((x - 0.0165) / 0.0245), cx = 0.0165 + 0.0245 * t, cv = 0.0205 + y0 + bow * Math.sin(t * Math.PI) - 0.0020 * t, cw = 0.1195 - 0.0075 * t * t; return Math.hypot(x - cx, v - cv, w - cw) - rad; }; d = smin(d, lid(0.0010, 0.0044, 0.0030), 0.0035); d = smin(d, lid(-0.0020, -0.0054, 0.0023), 0.0035); d = smin(d, cone(p, [0.018, 0.0085, 0.124], [0.038, 0.0060, 0.114], 0.0026, 0.0022), 0.005); }       // lids, and the bag under them
  d = smax(d, -ell(p, [0.0340, 0.0010, 0.172], [0.0085, 0.0075, 0.036]), 0.012);                                                              // hollow along the muzzle
  // creases where the lip is drawn up beside the nose
  { const on = ss(0.200, 0.225, w) * ss(0.268, 0.252, w) * ss(0.007, 0.014, x) * ss(-0.016, -0.004, v); d += on * 0.0009 * Math.sin((w - v * 0.9 - 14 * v * v + 0.004 * Math.sin(x * 300)) * 2 * Math.PI / 0.0125); }
  // the lips hang down on both sides, loose, with a wet edge
  let lips; { const u = clamp(w, 0.090, 0.272), h = hang(u, q[0]), y0 = mouth(u) + 0.008, y1 = mouth(u) - h, y = clamp(v, y1, y0), k = (y0 - y) / 0.03, sx = half(u) * 0.94 + 0.0022 * Math.sin(k * 3) + 0.0008 * Math.sin(u * 210) * k; lips = Math.hypot(x - sx, v - y, w - u) - lerp(0.0058, 0.0030, clamp(k * 1.3)); }
  d = smin(d, ell(p, [0, 0.0075, 0.282], [0.0200, 0.0150, 0.0165]), 0.0065); d = smax(d, -cone(p, [0, -0.008, 0.302], [0, 0.012, 0.302], 0.0022, 0.0012), 0.003); d = smax(d, -ell(p, [0.0088, 0.0070, 0.298], [0.0050, 0.0052, 0.012]), 0.003);
  { const u = clamp(w, 0.276, 0.296), t = (u - 0.276) / 0.020; d = smax(d, -(Math.hypot(x - lerp(0.0205, 0.0145, t), v - lerp(0.0005, 0.0045, t), w - u) - lerp(0.0018, 0.0036, t)), 0.003); }      // nostrils, slit to the side
  // the roof of the mouth: nothing below the edge but the lips, and hollow
  d = smax(d, smin(mouth(w) - v, w - 0.082, 0.006), 0.003); d = smax(d, -ell(p, [0, -0.034, 0.180], [0.0225, 0.0170, 0.100]), 0.003); d = smin(d, lips, 0.005); return d;
}
function jaw(P) {
  const q = inHead(P), p = [Math.abs(q[0]), q[1], q[2]], [x, v, w] = p, u = clamp(w, 0.055, 0.258), h = (u - 0.055) / 0.203;
  let d = Math.hypot((x - half(Math.max(0.11, u)) * lerp(0.80, 0.50, h * h)) / 1, (v - mouth(u) + lerp(0.0130, 0.0085, h)) / 1.15, w - u) - lerp(0.0095, 0.0070, h); d = smin(d, Math.hypot(x / 1.5, v + lerp(0.050, 0.043, h), w - u) - lerp(0.0105, 0.0070, h), 0.016);
  d = smin(d, cone(p, [0.0290, -0.014, 0.045], [0.0275, -0.038, 0.080], 0.010, 0.010), 0.016); return smax(d, v - mouth(w) + 0.0015, 0.003);
}
function body(P) { const p = [Math.abs(P[0]), P[1], P[2]]; let d = trunk(P); if (P[2] > -0.05) d = smin(d, foreleg(p), 0.03); else d = smin(d, hindleg(p), 0.035); if (P[2] > 0.66) d = smin(d, skull(P), 0.03); return d; }

// ---------- surface nets ----------
function mesh(f, lo, hi, h, keep) {
  const N = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), id = (i, j, k) => i + N[0] * (j + N[1] * k), F = new Float32Array(N[0] * N[1] * N[2]);
  const Q = 5; for (let k = 0; k < N[2]; k += Q) for (let j = 0; j < N[1]; j += Q) for (let i = 0; i < N[0]; i += Q) { const c = f([lo[0] + (i + Q / 2) * h, lo[1] + (j + Q / 2) * h, lo[2] + (k + Q / 2) * h]), near = Math.abs(c) < Q * h * 1.7; for (let z = k; z < Math.min(N[2], k + Q); z++) for (let y = j; y < Math.min(N[1], j + Q); y++) for (let x = i; x < Math.min(N[0], i + Q); x++) F[id(x, y, z)] = near ? f([lo[0] + x * h, lo[1] + y * h, lo[2] + z * h]) : c; }
  const at = new Int32Array(F.length).fill(-1), pos = [], idx = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) { const v = C.map(c => F[id(i + c[0], j + c[1], k + c[2])]), m = v.filter(x => x < 0).length; if (!m || m === 8) continue; const s = [0, 0, 0]; let n = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); for (let c = 0; c < 3; c++) s[c] += lerp(C[a][c], C[b][c], t); n++; } at[id(i, j, k)] = pos.length; pos.push([lo[0] + (i + s[0] / n) * h, lo[1] + (j + s[1] / n) * h, lo[2] + (k + s[2] / n) * h]); }
  for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) { const a = F[id(i, j, k)] < 0; for (let c = 0; c < 3; c++) { const o = [[1, 0, 0], [0, 1, 0], [0, 0, 1]][c]; if (a === F[id(i + o[0], j + o[1], k + o[2])] < 0) continue; const u = [[0, 1, 0], [0, 0, 1], [1, 0, 0]][c], w = [[0, 0, 1], [1, 0, 0], [0, 1, 0]][c], q = (x, y) => at[id(i - u[0] * x - w[0] * y, j - u[1] * x - w[1] * y, k - u[2] * x - w[2] * y)], A = q(0, 0), B = q(1, 0), DD = q(1, 1), G = q(0, 1); if (A < 0 || B < 0 || DD < 0 || G < 0) continue; if (a) idx.push(A, B, DD, A, DD, G); else idx.push(A, DD, B, A, G, DD); } }
  const grad = p => { const e = h * 0.35; return nrm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]); };
  for (const p of pos) for (let n = 0; n < 2; n++) { const g = grad(p), d = clamp(f(p), -h, h); for (let c = 0; c < 3; c++) p[c] -= g[c] * d; }
  const map = new Int32Array(pos.length).fill(-1), out = { pos: [], nor: [], ao: [], idx: [] }; for (let t = 0; t < idx.length; t += 3) { const q = [idx[t], idx[t + 1], idx[t + 2]]; if (keep && !q.some(i => keep(pos[i]))) continue; for (const i of q) { if (map[i] < 0) { map[i] = out.pos.length; out.pos.push(pos[i]); const n = grad(pos[i]); out.nor.push(n); let o = 0, w = 1; for (const s of [0.004, 0.010, 0.025, 0.06, 0.12]) { o += w * Math.max(0, s - f(add(pos[i], n, s))) / s; w *= 0.8; } out.ao.push(clamp(1 - o * 0.36)); } out.idx.push(map[i]); } } return out;
}

// ---------- weights, coat ----------
const seg = (p, a, b) => { const ba = sub(b, a), h = clamp(dot(sub(p, a), ba) / dot(ba, ba)); return len(sub(sub(p, a), mul(ba, h))); };
const R0 = { pelvis: 0.07, spine: 0.08, chest: 0.12, neck1: 0.07, neck2: 0.05, head: 0.05, scap: 0.055, uarm: 0.04, farm: 0.026, cann: 0.017, past: 0.016, toes: 0.03, thigh: 0.07, shin: 0.032, met: 0.018, hpast: 0.017, htoes: 0.03, tail1: 0.028, tail2: 0.015, tail3: 0.012, tail4: 0.010 };
const top = W => { W = W.filter(w => w[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = W.reduce((a, w) => a + w[1], 0); return W.map(([n, w]) => [n, w / s]).filter(w => w[1] > 0.012); };
function weigh(p) {
  const W = []; for (const n of NAMES) { const m = n.match(/^(.+)([LR])$/), k = m ? m[1] : n; if (/^(ear|tip|jaw)/.test(n) || m && (m[2] === 'L') !== (p[0] > 0)) continue; const fore = /scap|uarm|farm|cann|^past|^toes/.test(k), hind = /thigh|shin|met|hpast|htoes/.test(k); if (fore && p[2] < -0.05 || hind && p[2] > -0.05) continue; if (/tail/.test(k) && Math.abs(p[0]) > 0.032) continue;
    let g = 1; if (k === 'scap') g = ss(0.045, 0.085, Math.abs(p[0])) * ss(1.24, 1.12, p[1]); if (k === 'uarm') g = ss(0.045, 0.080, Math.abs(p[0])); if (k === 'thigh' ) g = ss(0.030, 0.060, Math.abs(p[0])) * ss(1.11, 1.02, p[1]); const ax = Math.abs(p[0]); if (k === 'thigh') g *= Math.max(ss(-0.19, -0.29, p[2]), ss(0.095, 0.115, ax)); if (k === 'shin') g = p[1] > 0.86 ? 0 : p[1] > 0.77 ? ss(0.085, 0.105, ax) : 1; if (/farm|cann/.test(k)) g = p[1] > 0.86 ? 0 : p[1] > 0.735 ? ss(0.075, 0.095, ax) : 1; if (k === 'uarm') g *= Math.max(ss(0.075, 0.095, ax), ss(0.36, 0.42, p[2]));       // the belly and the keel hang from the trunk, not from the legs
    if (/chest|spine|pelvis/.test(k)) g *= p[1] < 0.735 ? 0 : p[1] < 0.90 ? Math.max(ss(0.80, 0.90, p[1]), ss(0.100, 0.082, ax)) : 1;
    if (g > 0) W.push([n, g / (0.010 + Math.max(0, seg(p, J[n], NEXT[n]) - R0[k] * 0.9)) ** 3]); }
  const hv = inHead(p); if (hv[2] > 0.06) return [['head', 1]]; return top(W);
}
const DOWN = /scap|uarm|farm|cann|past|toes|thigh|shin|met/, boneDir = n => { const d = nrm(sub(NEXT[n], J[n])); return /head|jaw|neck|chest|spine/.test(n) ? mul(d, -1) : /pelvis/.test(n) ? [0, -0.35, -0.94] : /scap|uarm|thigh/.test(n) ? nrm(add(mul(d, 0.7), [0, -0.5, -0.75])) : DOWN.test(n) ? nrm(add(d, [0, -0.5, -0.25])) : d; };
const FLOW = Object.fromEntries(NAMES.map(n => [n, boneDir(n)]));
const flow = (n, w) => { let f = [0, 0, 0]; for (const [b, k] of w) f = add(f, FLOW[b], k); f = add(f, n, -dot(f, n)); return nrm(len(f) > 0.05 ? f : [0, -1, 0]); };
// how long the hair is (0..1 of 5 cm) and how bare the skin
const furAt = (p, n) => { const [x, v, w] = inHead(p); if (w > -0.03 && p[2] > 0.7) { const ax = Math.abs(x), cheek = ss(0.018, 0.008, Math.hypot((ax - 0.050) * 0.8, v - 0.001, Math.max(0, Math.abs(w - 0.085) - 0.03))), eye = ss(0.017, 0.026, Math.hypot(ax - 0.0290, v - 0.0205, (w - 0.118) * 0.8)); return lerp(lerp(0.62, 0.20, ss(0.055, 0.105, w + 0.35 * Math.max(0, -v))), 0.055, ss(0.105, 0.17, w)) * ss(0.272, 0.255, w) * (v < mouth(w) + 0.004 && w > 0.08 ? 0.35 : 1) * eye * (1 - 0.9 * cheek); }
  const y = p[1], legs = y < 0.78 ? ss(0.0, 0.12, y) * lerp(0.17, 0.36, ss(0.4, 0.78, y)) : 0, back = ss(0.05, 0.012, Math.abs(p[0])) * ss(0.7, 0.95, n[1]) * ss(-0.62, -0.5, p[2]); if (y < 0.78 && p[2] > -0.58) return legs; if (p[2] < -0.57) return lerp(0.30, 0.12, ss(1.05, 0.5, y));
  return clamp(0.36 + 0.42 * back + 0.16 * ss(0.38, 0.6, p[2]) + 0.10 * ss(0.92, 0.80, y)); };

const all = { pos: [], nor: [], ao: [], idx: [], w: [], flow: [], fur: [], bare: [], kind: [], flare: [] };
// kind: 0 hide, 1 claw, 2 tooth, 3 eye, 4 inside of the mouth, 5 ear
function put(m, o = {}) { const base = all.pos.length; m.pos.forEach((p, i) => { const n = m.nor[i], w = o.w ? o.w(p, i) : weigh(p); all.pos.push(p); all.nor.push(n); all.ao.push(m.ao?.[i] ?? 1); all.w.push(w); all.flow.push(m.flow?.[i] || flow(n, w)); const f = o.fur ? o.fur(p, n) : o.kind ? 0 : furAt(p, n); all.fur.push(f); all.bare.push(o.bare ? o.bare(p, n) : o.kind ? 0 : ss(0.05, 0.015, f)); all.kind.push(o.kindAt ? o.kindAt(p, n) : o.kind || 0); all.flare.push(o.flare ? o.flare(p, n, i) : 0); }); for (const i of m.idx) all.idx.push(i + base); }
const H1 = +process.argv[2] || 0.0132, H2 = +process.argv[3] || 0.0037, H3 = 0.0054, cut = p => inHead(p)[2];
const half2 = (f, lo, hi, h, keep, o) => { const m = mesh(f, lo, hi, h, keep); put(m, o); console.log('  piece', m.pos.length, m.idx.length / 3); return m; };
half2(body, [-0.2, -0.02, -0.76], [0.2, 1.26, 0.92], H1, p => p[1] > 0.105 && (p[2] < 0.76 || cut(p) < 0.014));
{ const near = 0.115; for (const [c, k] of [[LEG.F.toes, 1], [LEG.H.htoes, 0.96]]) for (const s of [1, -1]) half2(p => body(p), [s * c[0] - 0.058, -0.012, c[2] - 0.09], [s * c[0] + 0.058, 0.135, c[2] + 0.13], H3, p => p[1] < near); }
const inside = (p, n) => { const [x, v, w] = inHead(p), dn = dot(n, U); return w > 0.086 && w < 0.272 && v < mouth(w) + 0.014 && Math.abs(x) < half(Math.max(0.10, w)) * 0.90 && (dn < 0.2 || v < mouth(w)) && dot(n, [Math.sign(x), 0, 0]) < 0.35 ? 4 : 0; };
const nose = (p, n) => { const [x, v, w] = inHead(p), ax = Math.abs(x); return Math.max(ss(0.264, 0.274, w), v < mouth(w) + 0.006 && w > 0.08 ? 0.85 * ss(0.007, 0.001, v - mouth(w) + hang(w, x)) : 0, ss(0.0165, 0.0115, Math.hypot(ax - 0.0290, v - 0.0205, (w - 0.120) * 0.7)), 0.55 * ss(0.016, 0.007, Math.hypot((ax - 0.050) * 0.8, v - 0.001, Math.max(0, Math.abs(w - 0.085) - 0.03))), 0.5 * ss(0.007, 0.002, Math.hypot(ax * 0.7, (w - 0.176) * 0.9)) * ss(0.01, 0.02, v)); };
const flare = p => { const [x, v, w] = inHead(p); return ss(0.262, 0.280, w) * ss(0.306, 0.294, w) * ss(0.007, 0.014, Math.abs(x)) * ss(-0.012, -0.002, v) * ss(0.024, 0.012, v); };
half2(p => p[2] > 0.66 ? smin(skull(p), trunk(p), 0.03) : trunk(p), [-0.075, 1.00, 0.70], [0.075, 1.31, 1.13], H2, p => cut(p) > 0.004, { kindAt: inside, bare: nose, flare });
half2(jaw, [-0.06, 1.02, 0.80], [0.06, 1.25, 1.10], H2, null, { w: p => { const w = cut(p), t = ss(0.040, 0.090, w); return [['jaw', t], ['head', 1 - t]].filter(q => q[1] > 0.01); }, kindAt: (p, n) => { const [x, v, w] = inHead(p); return dot(n, U) > 0.35 && w > 0.08 && Math.abs(x) < half(Math.max(0.11, w)) * 0.62 ? 4 : 0; }, fur: (p, n) => lerp(0.26, 0.09, ss(0.08, 0.16, cut(p))) * ss(0.262, 0.23, cut(p)), bare: (p, n) => Math.max(ss(0.235, 0.265, cut(p)) * 0.9, 0.8 * ss(0.10, 0.35, dot(n, U))) });

// ---------- small shells ----------
// a horn: a cone that bends as it goes. at: root, d: direction, b: the way it bends
function horn(at, d, b, l, r, n = 6, k = 5, fl = 1) { const m = { pos: [], nor: [], idx: [] }; d = nrm(d); const s = nrm(cross(b, d)); for (let j = 0; j <= k; j++) { const t = j / k, c = add(add(at, d, l * t), b, l * 0.45 * t * t), rad = r * Math.pow(1 - t, 0.75) + 0.0003, dd = nrm(add(d, b, 0.9 * t)), e = nrm(cross(dd, s)); for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, q = add(mul(s, Math.cos(a) * fl), e, Math.sin(a)); m.pos.push(add(c, q, rad)); m.nor.push(nrm(q)); if (j < k) { const A = j * n + i, B = j * n + (i + 1) % n; m.idx.push(A, B, A + n, B, B + n, A + n); } } } return m; }
const fixed = b => () => [[b, 1]];
for (const [c, k, b] of [[LEG.F.toes, 1, 'toes'], [LEG.H.htoes, 0.96, 'htoes']]) for (const s of [1, -1]) { for (let i = 0; i < 4; i++) { const e = toe(i, c, k)[2], l = rr(0.030, 0.040); put(horn([s * (e[0]), 0.0165, e[2] + 0.002], [s * TOES[i][2] * 0.5, 0.05, 1], [0, -1, 0], l, 0.0054, 7, 5, 0.72), { kind: 1, w: fixed(b + (s > 0 ? 'L' : 'R')) }); } if (b === 'toes') put(horn([s * (c[0] - 0.022), c[1] + 0.052, c[2] - 0.022], [-s * 0.35, -0.6, 0.6], [0, -0.6, -0.5], 0.026, 0.0045, 6, 4, 0.8), { kind: 1, w: fixed('past' + (s > 0 ? 'L' : 'R')) }); }
// Teeth: worn down, brown at the root, crooked, and not all of them there. [w, length, thickness, lean along, lean out]
for (const s of [1, -1]) { const up = s > 0 ? [[0.254, 0.0205, 0.0043, -0.10, 0.16], [0.236, 0.0050, 0.0026, 0.2, 0.1], [0.214, 0.0080, 0.0034, -0.15, 0.2], [0.198, 0.0100, 0.0040, 0.25, 0.05], [0.183, 0.0125, 0.0052, -0.1, 0.12], [0.166, 0.0060, 0.0046, 0, 0]] : [[0.253, 0.0100, 0.0046, 0.05, 0.05], [0.230, 0.0065, 0.0028, -0.3, 0.25], [0.205, 0.0095, 0.0038, 0.1, 0.1], [0.181, 0.0110, 0.0050, -0.1, 0.05], [0.160, 0.0055, 0.0044, 0, 0]];
  for (const [w, l, r, a, o] of up) put(horn(hd(s * (half(w) * 0.80), mouth(w) + 0.0030, w), add(add(mul(U, -1), D, a), [s * o, 0, 0]), mul(D, -0.35), l + 0.003, r, 7, 4), { kind: 2, w: fixed('head') });
  const lo = s > 0 ? [[0.243, 0.0145, 0.0038, 0.15, 0.15], [0.222, 0.0050, 0.0028, 0, 0.1], [0.192, 0.0085, 0.0040, -0.2, 0], [0.172, 0.0065, 0.0046, 0, 0]] : [[0.244, 0.0175, 0.0040, 0.05, 0.22], [0.214, 0.0070, 0.0034, 0.2, 0.1], [0.186, 0.0095, 0.0046, 0, 0]];
  for (const [w, l, r, a, o] of lo) { const h = (w - 0.055) / 0.203; put(horn(hd(s * half(w) * lerp(0.80, 0.50, h * h), mouth(w) - 0.0060, w), add(add(U, D, a), [s * o, 0, 0]), mul(D, -0.25), l + 0.004, r, 7, 4), { kind: 2, w: fixed('jaw') }); } }
for (const [x, l, a] of [[-0.0105, 0.0065, 0.1], [-0.0045, 0.0085, -0.05], [0.0020, 0.0045, 0.1], [0.0100, 0.0078, -0.2]]) put(horn(hd(x, mouth(0.27) + 0.003, 0.272 - Math.abs(x) * 0.4), add(mul(U, -1), [a, 0, 0]), mul(D, -0.3), l + 0.002, 0.0027, 6, 3), { kind: 2, w: fixed('head') });
// eyes: x of `flare` is not needed there, so the eye keeps in it how far a point is from the middle of the pupil
for (const s of [1, -1]) { const c = hd(s * 0.0288, 0.0205, 0.1085), r = 0.0118, look = nrm(add(D, [s * 0.05, 0, 0])), a = nrm(cross([0, 1, 0], look)), b = cross(look, a), m = { pos: [], nor: [], idx: [], ao: [] }, n = 20, k = 11, th = []; for (let j = 0; j <= k; j++) for (let i = 0; i < n; i++) { const t = j / k * 1.75, f = i / n * 2 * Math.PI, q = add(add(mul(look, Math.cos(t)), a, Math.sin(t) * Math.cos(f)), b, Math.sin(t) * Math.sin(f)); m.pos.push(add(c, q, r * (1 + 0.10 * Math.exp(-t * t * 5)))); m.nor.push(nrm(q)); m.ao.push(1); th.push(t); if (j < k) { const A = j * n + i, B = j * n + (i + 1) % n; m.idx.push(A, A + n, B, B, A + n, B + n); } } put(m, { kind: 3, w: fixed('head'), flare: (p, q, i) => th[i] / 1.75 }); }
// ears: thin sheets torn from the edge inwards, in strips of different length
for (const s of [1, -1]) { const f = s > 0 ? a => a : mir, A = EAR.map(f), ax = nrm(sub(A[2], A[0])), out = nrm(add(f([1, 0.1, 0.35]), ax, -dot(f([1, 0.1, 0.35]), ax))), wide = nrm(cross(ax, out));
  const strips = s > 0 ? [[-0.92, 0.22, 1.0], [0.10, 0.90, 0.72]] : [[-0.90, -0.18, 0.62], [-0.30, 0.86, 0.40]]; for (const [u0, u1, l] of strips) { const m = { pos: [], nor: [], idx: [], ao: [], flow: [] }, n = 6, k = 16, a0 = rr(0, 9), a1 = rr(0, 9), len2 = 0.128 * l; const tear = (t, a) => 0.16 * Math.sin(t * 23 + a) + 0.13 * Math.sin(t * 41 + a * 3) + 0.08 * Math.sin(t * 77 + a * 5);
    for (let j = 0; j <= k; j++) { const t = j / k, g = t * l, W = 0.034 * Math.pow(Math.sin(Math.PI * clamp(0.20 + 0.72 * g)), 0.8), nar = 1 - Math.pow(t, 3) * 0.9; for (let i = 0; i <= n; i++) { const c = (u0 + u1) / 2, h = (u1 - u0) / 2, e = i / n * 2 - 1, u = c + h * e * nar * (1 + (Math.abs(e) > 0.9 ? tear(t, e < 0 ? a0 : a1) * ss(0.12, 0.3, t) : 0)), cup = (0.55 * u * u - 0.25) * (1 - 0.55 * g), p = add(add(add(A[0], ax, len2 * t - 0.012), wide, u * W), out, cup * 0.030 - 0.028 * g * g + 0.0016 * (u0 > 0 ? 1 : u0 < -0.5 ? -1 : 0) + 0.004 * Math.sin(t * 9 + a0) * t); m.pos.push(p); m.nor.push(nrm(add(out, wide, -1.0 * u * (1 - 0.55 * g)))); m.ao.push(lerp(0.45, 1, ss(0, 0.35, t))); m.flow.push(ax); if (j < k && i < n) { const q = j * (n + 1) + i; m.idx.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1); } } }
    const E = 'ear' + (s > 0 ? 'L' : 'R'), T = 'tip' + (s > 0 ? 'L' : 'R'); put(m, { kind: 5, w: p => { const t = ss(0.030, 0.065, dot(sub(p, A[0]), ax)), h = ss(0.012, -0.008, dot(sub(p, A[0]), ax)); return [['head', h], [E, (1 - h) * (1 - t)], [T, (1 - h) * t]].filter(q => q[1] > 0.01); } }); } }

// ---------- the file: [u32 length of the json] json, then the arrays, each at a multiple of 4 ----------
const n = all.pos.length; if (n > 65535) throw new Error('too many corners ' + n);
const meta = { bones: NAMES.map(q => [q, BONES.find(b => b[0] === q)[1], J[q].map(x => +x.toFixed(5)), NEXT[q].map(x => +x.toFixed(5)), FLOW[q].map(x => +x.toFixed(3))]), lo: [-0.8, -0.1, -0.9], R: 2.3, head: { O, D, U }, n, tris: all.idx.length / 3 }; const bufs = []; let size = 0;
const push = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; bufs.push(b, Buffer.alloc(pad)); const at = size; size += b.length + pad; return [at, a.length]; };
const P = new Uint16Array(n * 3), Q = new Int8Array(n * 4), I = new Uint8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { P[i * 3 + c] = Math.round((all.pos[i][c] - meta.lo[c]) / meta.R * 65535); Q[i * 4 + c] = Math.round(all.nor[i][c] * 127); } Q[i * 4 + 3] = Math.round(clamp(all.ao[i]) * 127); I[i * 4] = Math.round(clamp(all.fur[i]) * 255); I[i * 4 + 1] = Math.round(clamp(all.bare[i]) * 255); I[i * 4 + 2] = all.kind[i] * 40; I[i * 4 + 3] = Math.round(clamp(all.flare[i]) * 255); let r = 255; const W = all.w[i]; W.forEach(([b, w], k) => { const v = k === W.length - 1 ? r : Math.min(r, Math.round(w * 255)); r -= v; si[i * 4 + k] = NAMES.indexOf(b); sw[i * 4 + k] = v; }); }
meta.pos = push(P); meta.nor = push(Q); meta.info = push(I); meta.si = push(si); meta.sw = push(sw); meta.idx = push(new Uint16Array(all.idx));
const js = Buffer.from(JSON.stringify(meta)), pad = (4 - js.length % 4) % 4, head = Buffer.alloc(4); head.writeUInt32LE(js.length + pad); fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, Buffer.concat([head, js, Buffer.alloc(pad, 32), ...bufs])); console.log(n, 'corners', all.idx.length / 3, 'triangles', (fs.statSync(OUT).size / 1024).toFixed(0), 'KB');
