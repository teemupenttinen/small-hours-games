// Sculpts the mascot of the leaving party (js/office/fears/party.js) and writes assets/office/party-body.bin: node tools/office/party-body.mjs
// A plush costume of an animal that never existed: ears of a hare, muzzle of a calf, two felt knobs, a ringed tail. Whoever is inside does not fit: the arms come out of the sleeves a hand too long, and the fingers through the ends of the paws.
// Built from distance functions, meshed with surface nets, weighted to bones by distance. Metres, y up, facing +z, +x is its left. Each part says what it is made of (kind): 0 plush, 1 plush of the head, 2 skin, 3 white of the eye, 4 pupil, 5 felt, 6 black cloth.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/office/party-body.bin');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mir = a => [-a[0], a[1], a[2]];
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const LAT = Float32Array.from({ length: 32768 }, (_, n) => { const s = Math.sin((n & 31) * 127.1 + (n >> 5 & 31) * 311.7 + (n >> 10) * 74.7) * 43758.5453; return s - Math.floor(s) - 0.5; }), noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = x - i, b = y - j, c = z - k; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); c *= c * (3 - 2 * c); const h = (u, v, w) => LAT[(i + u & 31) + ((j + v & 31) << 5) + ((k + w & 31) << 10)], m = w => { const p = h(0, 0, w), q = h(0, 1, w), P = p + (h(1, 0, w) - p) * a, Q = q + (h(1, 1, w) - q) * a; return P + (Q - P) * b; }, M = m(0); return M + (m(1) - M) * c; };

// ---------- bones ----------
const J = { hips: [0, 0.88, 0], spine: [0, 1.04, -0.02], belly: [0, 1.04, 0.16], chest: [0, 1.28, -0.02], head: [0, 1.585, -0.01], tail1: [0, 0.86, -0.20], tail2: [0, 0.80, -0.38], earL1: [0.150, 2.000, -0.03], earL2: [0.275, 2.030, -0.04], earR1: [-0.150, 2.000, -0.03], earR2: [-0.215, 2.165, -0.045], eyeL: [0.108, 1.858, 0.222], eyeR: [-0.108, 1.858, 0.222] };
const PAR = { hips: null, spine: 'hips', belly: 'spine', chest: 'spine', head: 'chest', tail1: 'hips', tail2: 'tail1', earL1: 'head', earL2: 'earL1', earR1: 'head', earR2: 'earR1', eyeL: 'head', eyeR: 'head' }, END = { head: [0, 1.95, 0], belly: [0, 1.04, 0.3], tail2: [0, 0.93, -0.56], earL2: [0.360, 1.660, -0.01], earR2: [-0.330, 2.120, -0.02], eyeL: [0.108, 1.858, 0.25], eyeR: [-0.108, 1.858, 0.25] };
const S0 = [0.235, 1.445, -0.02], E0 = add(S0, nrm([0.40, -0.91, -0.03]), 0.42), W0 = add(E0, nrm([0.17, -0.97, 0.12]), 0.53), HD = nrm([0.12, -0.98, 0.12]);
const PALM = nrm(sub([-1, 0, -0.12], mul(HD, dot([-1, 0, -0.12], HD)))), THUMB = nrm(cross(PALM, HD));     // palm to the thigh, thumb to the front (left hand)
const hp = (a, s, n = 0) => add(add(add(W0, HD, a), THUMB, s), PALM, n);
const FING = { a: [0.036, 0.075, 0.055, 0.08], b: [0.013, 0.086, 0.064, 0.02], c: [-0.011, 0.080, 0.060, -0.05], d: [-0.034, 0.064, 0.046, -0.13] };      // to the side, two lengths, where it points
const L = { hips: [0.125, 0.845, 0], knee: [0.145, 0.475, 0.018], ankle: [0.150, 0.110, -0.02], toe: [0.170, 0.04, 0.20] };
for (const s of ['L', 'R']) {
  const f = s === 'L' ? a => a : mir, B = (n, at, par, end) => { J[n + s] = f(at); PAR[n + s] = par; if (end) END[n + s] = f(end); };
  B('uarm', S0, 'chest'); B('farm', E0, 'uarm' + s); B('hand', W0, 'farm' + s, hp(0.12, 0));
  for (const k in FING) { const [si, l1, l2, sp] = FING[k], d = nrm(add(HD, THUMB, sp)), p = hp(0.112, si, -0.004), q = add(p, d, l1); B(k + 1, p, 'hand' + s); B(k + 2, q, k + 1 + s, add(q, d, l2)); }
  B('thigh', L.hips, 'hips'); B('shin', L.knee, 'thigh' + s); B('foot', L.ankle, 'shin' + s, L.toe);
}
const NAMES = Object.keys(J), childOf = n => { const c = NAMES.filter(m => PAR[m] === n); return END[n] || (c.length ? J[{ hips: 'spine', spine: 'chest', chest: 'head' }[n] || c[0]] : add(J[n], [0, 0.1, 0])); };

// ---------- shapes ----------
const cone = (p, a, b, ra, rb) => { const ba = sub(b, a), pa = sub(p, a), h = clamp(dot(pa, ba) / dot(ba, ba)); return len(add(pa, ba, -h)) - lerp(ra, rb, h); };
const ell = (p, c, r) => { const q = sub(p, c), k0 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]), k1 = Math.hypot(q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2); return k0 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
const ball = (p, c, r) => len(sub(p, c)) - r;
const alongOf = (p, a, b) => { const ba = sub(b, a); return dot(sub(p, a), ba) / dot(ba, ba); };
const lumps = (p, k = 1) => k * (0.016 * noise(p[0] * 5 + 3, p[1] * 5, p[2] * 5) + 0.008 * noise(p[0] * 13, p[1] * 13 + 7, p[2] * 13));        // old stuffing has gone where it liked

const CUFF = 0.60, cuffAt = add(E0, sub(W0, E0), CUFF);
function sleeve(P) { const p = [Math.abs(P[0]), P[1], P[2]], ax = nrm(sub(W0, E0)), a = alongOf(p, E0, W0), up = alongOf(p, S0, E0); let d = cone(p, S0, E0, 0.105, 0.074); d = smin(d, cone(p, E0, add(cuffAt, ax, 0.03), 0.074, 0.071), 0.05);
  d -= 0.0075 * Math.sin(up * 19 + p[2] * 22) * ss(0.45, 0.95, up) * ss(0.35, 0, a) + 0.0065 * Math.sin(a * 46 + p[2] * 24 + P[0] * 9) * ss(0.18, 0.52, a); d += lumps(P, 0.7);      // cloth bunched at the elbow and at the cuff
  d = smax(d, dot(sub(p, cuffAt), ax) + 0.006 * Math.sin(p[2] * 90 + P[0] * 40), 0.012); return smax(d, -cone(p, add(cuffAt, ax, -0.09), add(cuffAt, ax, 0.1), 0.044, 0.056), 0.01); }
function trunk(P) { const p = [Math.abs(P[0]), P[1], P[2]], y = P[1]; let d = ell(P, [0, 1.06, 0.048], [0.325, 0.345, 0.285]); d = smin(d, ell(P, [0, 0.90, 0.02], [0.285, 0.21, 0.24]), 0.10); d = smin(d, ell(P, [0, 1.35, -0.015], [0.245, 0.24, 0.185]), 0.12); d = smin(d, cone(p, [0, 1.45, -0.02], S0, 0.125, 0.105), 0.08); d = smin(d, cone(P, [0, 1.42, -0.01], [0, 1.545, -0.01], 0.17, 0.125), 0.06);
  // a crease where the belly hangs over the legs, one under the breast, and long pulls from the shoulders to the middle seam
  d += 0.016 * Math.exp(-(((y - 0.80 - 0.35 * p[0]) / 0.028) ** 2)) * ss(0.0, 0.15, P[2]); d += 0.010 * Math.exp(-(((y - 1.265 + 0.25 * p[0] * p[0]) / 0.022) ** 2)) * ss(-0.05, 0.12, P[2]); d -= 0.007 * Math.sin((p[0] * 0.8 + (y - 1.2) * 0.62) * 62) * ss(1.24, 1.36, y) * ss(1.56, 1.46, y) * ss(0.24, 0.1, p[0]) * ss(0.02, 0.10, P[2]);
  d += 0.012 * Math.exp(-((P[0] / 0.014) ** 2)) * ss(0.03, 0.1, P[2]);      // the seam down the front draws the plush in
  return d + lumps(P); }
function leg(P) { const p = [Math.abs(P[0]), P[1], P[2]], y = P[1]; let d = cone(p, L.hips, L.knee, 0.145, 0.122); d = smin(d, cone(p, L.knee, add(L.ankle, [0, 0.03, 0]), 0.120, 0.112), 0.04); d -= 0.010 * Math.sin(y * 62 + P[2] * 11 + P[0] * 8) * ss(0.42, 0.22, y) + 0.007 * Math.sin(y * 50 + P[2] * 16) * Math.exp(-(((y - 0.49) / 0.09) ** 2)); d += lumps(P, 0.9);
  let f = ell(p, [0.162, 0.070, 0.062], [0.098, 0.088, 0.185]); f = smin(f, ell(p, [0.170, 0.060, 0.170], [0.108, 0.070, 0.090]), 0.05); for (const x of [0.135, 0.205]) f += 0.014 * Math.exp(-(((p[0] - x) / 0.011) ** 2)) * ss(0.17, 0.22, P[2]) * ss(0.0, 0.04, y); f = smax(f, 0.006 - y, 0.02);
  return smin(d, f, 0.035); }
function tail(P) { let d = cone(P, J.tail1, J.tail2, 0.052, 0.060); d = smin(d, cone(P, J.tail2, END.tail2, 0.060, 0.050), 0.03); return d + lumps(P, 0.6); }
const body = P => { let d = trunk(P); d = smin(d, leg(P), 0.045); d = smin(d, sleeve(P), P[1] > 1.30 ? 0.05 : 0.004); return smin(d, tail(P), 0.03); };

// the smile: a line, and how far the lips stand from it. The same numbers are in party.js, which draws the stitches
const smileY = x => 1.652 + 2.35 * x * x + 0.10 * x, smileH = x => 0.036 * Math.sqrt(Math.max(0, 1 - ((x - 0.004) / 0.205) ** 2));
function headFur(P) { const p = [Math.abs(P[0]), P[1], P[2]]; let d = ell(P, [0, 1.815, 0.0], [0.272, 0.255, 0.240]); d = smin(d, ell(p, [0.115, 1.715, 0.085], [0.165, 0.135, 0.150]), 0.07); d = smin(d, ell(P, [0, 1.712, 0.200], [0.172, 0.112, 0.135]), 0.07); d = smin(d, ell(p, [0.10, 1.935, 0.165], [0.085, 0.030, 0.060]), 0.05);
  d = smax(d, -ell(p, [0.108, 1.858, 0.268], [0.066, 0.076, 0.045]), 0.025); d = smin(d, ell(P, [-0.03, 2.045, 0.03], [0.09, 0.03, 0.08]), 0.05); d = smax(d, -ell(P, [-0.335, 1.93, 0.02], [0.13, 0.12, 0.16]), 0.09);        // it was stood on its right side in a cupboard for years
  // lips
  { const x = P[0], h = smileH(x), e = (P[1] - smileY(x)), on = ss(0.10, 0.17, P[2]); if (h > 0) { d += on * 0.022 * ss(h + 0.004, h - 0.010, Math.abs(e)); d -= on * 0.007 * Math.exp(-(((Math.abs(e) - h - 0.006) / 0.009) ** 2)); } }
  // ears
  let e = ear(P, J.earL1, J.earL2, END.earL2, 0.040, 0.070, 0.045); e = Math.min(e, ear(P, J.earR1, J.earR2, END.earR2, 0.040, 0.066, 0.035)); d = smin(d, e, 0.03); d += lumps(P, 0.55);
  d = smax(d, 1.545 - P[1] - 0.004 * Math.sin(P[0] * 40), 0.025); return smax(d, -ell(P, [0, 1.60, -0.005], [0.150, 0.13, 0.150]), 0.02); }        // open at the bottom, as costume heads are
function ear(P, a, b, c, ra, rb, rc) { const s1 = cone(P, a, b, ra, rb), s2 = cone(P, b, c, rb, rc), d = smin(s1, s2, 0.03); return smax(d, Math.abs(P[2] - lerp(a[2], c[2], clamp((a[1] - P[1]) * 2)) + 0.0 - 0.012 * Math.sin(P[1] * 21)) - 0.017, 0.02); }
function skin(P) { // what comes out of the left sleeve
  let d = cone(P, E0, add(E0, sub(W0, E0), 0.45), 0.030, 0.034); d = smin(d, cone(P, add(E0, sub(W0, E0), 0.45), W0, 0.031, 0.0205), 0.02); d = smin(d, ball(P, add(W0, [0.013, 0.014, -0.006]), 0.0145), 0.012); for (const [s, r] of [[0.009, 0.0042], [-0.006, 0.0048]]) d = smin(d, cone(P, add(add(W0, THUMB, s), PALM, 0.0185), add(add(add(E0, sub(W0, E0), 0.5), THUMB, s * 1.4), PALM, 0.026), r, r), 0.008); d = smin(d, cone(P, W0, hp(0.10, 0), 0.021, 0.024), 0.02);
  for (const k in FING) { const p = J[k + '1L'], q = J[k + '2L'], e = END[k + '2L'], r = k === 'd' ? 0.0088 : 0.0102; let f = cone(P, p, q, r, r * 0.86); f = smin(f, cone(P, q, e, r * 0.86, r * 0.62), 0.005); f = smin(f, ball(P, add(q, PALM, -0.0022), r * 1.08), 0.007); const t = nrm(sub(e, q)); f = smin(f, cone(P, add(add(e, t, -0.012), PALM, -0.0045), add(add(e, t, 0.013), PALM, -0.0012), 0.0040, 0.0014), 0.002); d = Math.min(d, f); } return d; }
function paw(P) { // the mitten on the left hand, burst at the end
  let d = ell(P, hp(0.066, 0.002, 0.002), [0.056, 0.094, 0.068]); d = smin(d, cone(P, hp(-0.012, 0), hp(0.03, 0), 0.036, 0.046), 0.03); d = smin(d, cone(P, hp(0.040, 0.040, 0.012), hp(0.088, 0.084, 0.018), 0.026, 0.021), 0.025); for (const k in FING) { const s = FING[k][0]; d = smin(d, cone(P, hp(0.10, s * 1.05), hp(0.137, s * 1.12), 0.021, 0.0165), 0.012); d = smax(d, -cone(P, hp(0.128, s * 1.05), hp(0.19, s * 1.2), 0.0115, 0.0125), 0.004); }
  d = smax(d, -cone(P, hp(-0.06, 0), hp(-0.005, 0), 0.036, 0.029), 0.006); d += lumps(P, 0.4); const q = sub(P, W0); return smax(d, -(dot(q, HD) + 0.030), 0.008); }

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
const seg = (p, a, b) => { const ba = sub(b, a), h = clamp(dot(sub(p, a), ba) / dot(ba, ba)); return len(sub(sub(p, a), mul(ba, h))); };
const top = W => { W = W.filter(w => w[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = W.reduce((a, w) => a + w[1], 0); return W.map(([n, w]) => [n, w / s]); };
const R0 = { hips: 0.20, spine: 0.24, chest: 0.17, uarm: 0.075, farm: 0.06, thigh: 0.11, shin: 0.10, foot: 0.06, tail1: 0.045, tail2: 0.05 };
function weighBody(p) { const s = p[0] > 0 ? 'L' : 'R', W = [], P = [Math.abs(p[0]), p[1], p[2]]; const arm = P[1] < 1.30 && sleeve(p) < Math.min(trunk(p), leg(p)) || P[0] > 0.30 && P[1] > 1.0;
  for (const n of ['hips', 'spine', 'chest', 'uarm' + s, 'farm' + s, 'thigh' + s, 'shin' + s, 'foot' + s, 'tail1', 'tail2']) { const k = n.replace(/[LR]$/, ''); if (k.endsWith('arm') && !arm && P[1] < 1.33) continue; if (arm && /thigh|shin|foot|hips|tail|spine/.test(k)) continue; if (/tail/.test(k) && (p[2] > -0.17 || P[0] > 0.09)) continue; if (/thigh|shin|foot/.test(k) && P[1] > 1.02) continue; W.push([n, 1 / (0.02 + Math.max(0, seg(p, J[n], childOf(n)) - R0[k])) ** 3 * (k === 'thigh' ? 0.8 : 1)]); }
  let w = top(W); const b = 0.8 * Math.exp(-(((p[0]) / 0.24) ** 2 + ((p[1] - 1.02) / 0.22) ** 2)) * ss(0.05, 0.26, p[2]) * (arm ? 0 : 1); if (b > 0.01) w = top([...w.map(([n, k]) => [n, k * (1 - b)]), ['belly', b]]); return w; }
function weighHead(p) { const f = (a, b, r0) => { const k = ss(r0 - 0.03, r0 + 0.05, dot(sub(p, a), nrm(sub(b, a)))); return k; }; for (const s of ['L', 'R']) { const a = J['ear' + s + 1], b = J['ear' + s + 2], c = END['ear' + s + 2], d = Math.min(seg(p, a, b), seg(p, b, c)); if (d > 0.085 || Math.sign(p[0]) !== Math.sign(a[0])) continue; if (s === 'L' ? p[0] < 0.15 : p[1] < 1.98) continue; const base = s === 'L' ? ss(0.15, 0.22, p[0]) * (seg(p, b, c) < 0.09 || p[1] > 1.96 ? 1 : 0) : ss(1.99, 2.07, p[1]); const t = f(b, c, 0); void t; const k2 = ss(-0.04, 0.05, dot(sub(p, b), nrm(sub(c, b)))); return top([['head', 1 - base], ['ear' + s + 1, base * (1 - k2)], ['ear' + s + 2, base * k2]]); } return [['head', 1]]; }
function weighHand(p) { const along = dot(sub(p, W0), HD), t = ss(-0.03, 0.03, along); return top([['farmL', 1 - t], ['handL', t]]); }
function weighSkin(p) { const along = dot(sub(p, W0), HD); if (along > 0.106) { let best = 'a', bd = 9; for (const k in FING) { const d = Math.min(seg(p, J[k + '1L'], J[k + '2L']), seg(p, J[k + '2L'], END[k + '2L'])); if (d < bd) { bd = d; best = k; } } const q = J[best + '2L'], d = nrm(sub(q, J[best + '1L'])), k = ss(-0.012, 0.012, dot(sub(p, q), d)), r = ss(0.106, 0.122, along); return top([['handL', 1 - r], [best + '1L', r * (1 - k)], [best + '2L', r * k]]); } return weighHand(p); }

function build(q) {
  const all = { pos: [], nor: [], ao: [], idx: [], w: [], kind: [] }, put = (m, wf, kind, flip) => { const o = all.pos.length; m.pos.forEach((p, i) => { all.pos.push(flip ? mir(p) : p); all.nor.push(flip ? mir(m.nor[i]) : m.nor[i]); all.ao.push(m.ao[i]); all.kind.push(kind); all.w.push(wf(p).map(([n, w]) => [flip ? n.replace(/L$/, 'R') : n, w])); }); for (let t = 0; t < m.idx.length; t += 3) all.idx.push(m.idx[t] + o, m.idx[t + (flip ? 2 : 1)] + o, m.idx[t + (flip ? 1 : 2)] + o); };
  const box = (pts, r) => [[0, 1, 2].map(i => Math.min(...pts.map(p => p[i])) - r), [0, 1, 2].map(i => Math.max(...pts.map(p => p[i])) + r)];
  put(mesh(body, [-0.66, -0.03, -0.68], [0.66, 1.66, 0.40], 0.026 * q), weighBody, 0); put(mesh(headFur, [-0.46, 1.50, -0.30], [0.46, 2.30, 0.40], 0.0165 * q), weighHead, 1);
  const pw = mesh(paw, ...box([hp(-0.04, 0), hp(0.17, 0.05), hp(0.17, -0.05), hp(0.09, 0.09)], 0.075), 0.0112 * q); put(pw, weighHand, 0); put(pw, weighHand, 0, true); all.fur = all.idx.length;       // up to here: what carries pile
  const pts = ['a', 'b', 'c', 'd'].flatMap(k => [J[k + '1L'], END[k + '2L']]), sk = mesh(skin, ...box([add(E0, sub(W0, E0), 0.42), ...pts], 0.045), 0.0066 * q); put(sk, weighSkin, 2); put(sk, weighSkin, 2, true);
  const rigid = n => () => [[n, 1]], hb = [[-0.2, 1.5, -0.1], [0.2, 2.2, 0.42]];
  for (const s of [1, -1]) { const e = s > 0 ? 'eyeL' : 'eyeR', c = J[e], b = (r, o) => box([add(c, [0, 0, o])], r); put(mesh(P => ell(P, add(c, [0, 0, -0.010]), [0.060, 0.071, 0.030]), ...b(0.085, 0), 0.012 * q), rigid('head'), 3); put(mesh(P => ell(P, add(c, [0, 0, 0.012]), [0.031, 0.034, 0.0125]), ...b(0.045, 0.01), 0.009 * q), rigid(e), 4); }
  put(mesh(P => smax(ell(P, [0.004, 1.790, 0.318], [0.060, 0.038, 0.036]), -Math.min(ball(P, [0.024, 1.783, 0.357], 0.012), ball(P, [-0.017, 1.783, 0.357], 0.012)), 0.006), [-0.08, 1.73, 0.26], [0.09, 1.85, 0.38], 0.010 * q), rigid('head'), 5);        // nose
  for (const [x, r] of [[0.075, 0], [-0.088, 0.25]]) put(mesh(P => { const a = [x, 2.02, 0.03], b = [x * 1.45 + (r ? -0.03 : 0), 2.125 - r * 0.08, 0.035]; return smin(cone(P, a, b, 0.024, 0.021), ball(P, b, 0.031), 0.02) + lumps(P, 0.3); }, [x - 0.12, 1.98, -0.05], [x + 0.12, 2.18, 0.10], 0.013 * q), rigid('head'), 5);
  put(mesh(P => cone(P, [0, 1.46, -0.01], [0, 1.68, -0.005], 0.115, 0.100), [-0.15, 1.36, -0.15], [0.15, 1.80, 0.15], 0.035 * q), p => { const t = ss(1.52, 1.62, p[1]); return top([['chest', 1 - t], ['head', t]]); }, 6); void hb;       // black cloth between head and body
  return all;
}
// ---------- the file: [u32 length of the json] json, then the arrays, each at a multiple of 4 ----------
const bufs = [], meta = { bones: NAMES.map(n => [n, PAR[n], J[n].map(x => +x.toFixed(5)), childOf(n).map(x => +x.toFixed(5))]), lo: [-0.7, -0.05, -0.7], R: 2.4, palm: PALM, thumb: THUMB, along: HD }; let size = 0; const push = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; bufs.push(b, Buffer.alloc(pad)); const at = size; size += b.length + pad; return [at, a.length]; };
{ const m = build(+process.argv[2] || 1), n = m.pos.length, P = new Uint16Array(n * 3), Q = new Int8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4); if (n > 65535) throw new Error('too many corners ' + n);
  m.pos.forEach((p, i) => { for (let c = 0; c < 3; c++) { P[i * 3 + c] = Math.round((p[c] - meta.lo[c]) / meta.R * 65535); Q[i * 4 + c] = Math.round(m.nor[i][c] * 127); } Q[i * 4 + 3] = Math.round(m.ao[i] * 127); let r = 255; m.w[i].forEach(([b, w], k) => { const v = k === m.w[i].length - 1 ? r : Math.min(r, Math.round(w * 255)); r -= v; si[i * 4 + k] = NAMES.indexOf(b); sw[i * 4 + k] = v; }); });
  meta.part = { pos: push(P), nor: push(Q), si: push(si), sw: push(sw), kind: push(new Uint8Array(m.kind)), idx: push(new Uint16Array(m.idx)), fur: m.fur }; const count = {}; m.kind.forEach(k => { count[k] = (count[k] || 0) + 1; }); console.log(n, 'corners', m.idx.length / 3, 'triangles,', m.fur / 3, 'with pile', count); if (m.w.some(w => !w.length)) throw new Error('a corner without a bone'); }
const js = Buffer.from(JSON.stringify(meta)), pad = (4 - js.length % 4) % 4, head = Buffer.alloc(4); head.writeUInt32LE(js.length + pad); fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, Buffer.concat([head, js, Buffer.alloc(pad, 32), ...bufs])); console.log((fs.statSync(OUT).size / 1024).toFixed(0), 'KB');
