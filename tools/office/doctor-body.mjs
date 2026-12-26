// Tailors and sculpts the company doctor (js/office/fears/doctor.js) and writes assets/office/doctor-body.bin: node tools/office/doctor-body.mjs
// Three metres of a person folded in under a ceiling of 2.6. Coat, sleeves, trousers and mask are lofted cloth with their folds worked in; head, neck, gloves and clogs are distance functions meshed with surface nets.
// Metres, y up, facing +z, +x is its left. It is built in the pose it has most of the time: bent, both hands out in front on the bar of the trolley.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/office/doctor-body.bin');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mir = a => [-a[0], a[1], a[2]], PI = Math.PI;
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const hash = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }, noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = [x - i, y - j, z - k].map(t => t * t * (3 - 2 * t)); let r = 0; for (let c = 0; c < 8; c++) r += hash(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2)) * (c & 1 ? f[0] : 1 - f[0]) * (c & 2 ? f[1] : 1 - f[1]) * (c & 4 ? f[2] : 1 - f[2]); return r * 2 - 1; };
// a smooth curve through points of any dimension, t 0..1 over the whole
const curve = (P, t) => { const n = P.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)]; return b.map((v, k) => { const m0 = (c[k] - a[k]) / 2, m1 = (d[k] - b[k]) / 2, f2 = f * f, f3 = f2 * f; return (2 * f3 - 3 * f2 + 1) * v + (f3 - 2 * f2 + f) * m0 + (-2 * f3 + 3 * f2) * c[k] + (f3 - f2) * m1; }); };

// ---------- bones ----------
const HC = [0, 2.345, 0.545];                                         // the middle of the skull
const J = { hips: [0, 1.42, -0.10], spine: [0, 1.62, -0.12], chest: [0, 1.88, -0.11], upper: [0, 2.12, -0.02], neck: [0, 2.31, 0.15], neck2: [0, 2.335, 0.29], head: [0, 2.335, 0.43], mask: add(HC, [0, -0.085, 0.09]), mirror: add(HC, [0.033, 0.054, 0.103]) }, PAR = { hips: null, spine: 'hips', chest: 'spine', upper: 'chest', neck: 'upper', neck2: 'neck', head: 'neck2', mask: 'head', mirror: 'head' }, END = { head: add(HC, [0, 0, 0.1]), mask: add(HC, [0, -0.085, 0.12]), mirror: add(HC, [0.033, 0.1, 0.108]) };
const S0 = [0.192, 2.19, 0.045], E0 = add(S0, nrm([0.14, -0.96, 0.22]), 0.56), W0 = add(E0, nrm([0.03, -0.86, 0.52]), 0.58), HD = nrm([0.0, -0.80, 0.60]);
const PALM = nrm(sub([-0.9, -0.1, -0.35], mul(HD, dot([-0.9, -0.1, -0.35], HD)))), THUMB = nrm(cross(PALM, HD));
const hp = (a, s, n) => add(add(add(W0, HD, a), THUMB, s), PALM, n);
const FING = { i: [0.112, 0.030, [0.082, 0.056, 0.046], 0.09], m: [0.118, 0.009, [0.092, 0.064, 0.050], 0.015], r: [0.112, -0.012, [0.086, 0.060, 0.048], -0.06], p: [0.100, -0.031, [0.066, 0.044, 0.040], -0.15], t: [0.034, 0.032, [0.056, 0.056, 0.048], 0.60] };
const L = { hips: [0.10, 1.40, -0.10], knee: [0.118, 0.80, 0.10], ankle: [0.125, 0.105, -0.06], toe: [0.145, 0.03, 0.17] };
for (const s of ['L', 'R']) {
  const f = s === 'L' ? a => a : mir, B = (n, at, par, end) => { J[n + s] = f(at); PAR[n + s] = par; if (end) END[n + s] = f(end); };
  B('uarm', S0, 'upper'); B('farm', E0, 'uarm' + s); B('hand', W0, 'farm' + s, hp(0.12, 0, 0));
  for (const k in FING) { const [a, si, l, sp] = FING[k], d = nrm(add(HD, THUMB, sp)); let p = hp(a, si, k === 't' ? 0.012 : 0); l.forEach((q, i) => { const e = add(p, d, q); B(k + (i + 1), p, i ? k + i + s : 'hand' + s, i === 2 ? e : null); p = e; }); }
  B('thigh', L.hips, 'hips'); B('shin', L.knee, 'thigh' + s); B('foot', L.ankle, 'shin' + s, L.toe);
}
// the skirt of the coat: eight chains of three
const SK = 8, SKY = [1.36, 1.08, 0.79, 0.46];

// ---------- the coat ----------
// stations from hem to collar: y, z of the middle, half width, depth in front, depth behind
const COAT = [[0.46, 0.0, 0.335, 0.275, 0.285], [0.72, -0.01, 0.305, 0.245, 0.255], [1.00, -0.035, 0.272, 0.205, 0.225], [1.26, -0.075, 0.236, 0.165, 0.180], [1.48, -0.108, 0.200, 0.132, 0.138], [1.68, -0.122, 0.186, 0.118, 0.118], [1.86, -0.112, 0.196, 0.122, 0.120], [2.02, -0.066, 0.207, 0.130, 0.122], [2.155, 0.012, 0.203, 0.128, 0.112], [2.255, 0.085, 0.160, 0.110, 0.088], [2.315, 0.148, 0.106, 0.086, 0.066], [2.338, 0.196, 0.076, 0.068, 0.054], [2.345, 0.232, 0.070, 0.062, 0.050]];
const TS = COAT.length - 1, BUTTONS = [0.955, 0.875, 0.795, 0.715, 0.635, 0.555, 0.475, 0.395, 0.315];    // where down the back, as t
const mid = t => { const c = curve(COAT, t); return [0, c[0], c[1]]; }, frame = t => { const a = mid(clamp(t - 0.01)), b = mid(clamp(t + 0.01)), T = nrm(sub(b, a)); return [T, cross([1, 0, 0], T)]; };
function coatPoint(t, th, inset = 0) {
  const c = curve(COAT, t), [, F] = frame(t), s = Math.sin(th), k = Math.cos(th), y = c[0], back = k < 0, skirt = ss(1.45, 0.5, y);
  const e = 2 / lerp(2.0, 2.5, ss(1.3, 2.0, y)), sg = (v) => Math.sign(v) * Math.pow(Math.abs(v), e); let a = c[2], d = back ? c[4] : c[3];
  // folds of the skirt fall from the hips and deepen on their way down
  let q = 0; const drift = (1.4 - y) * 0.35; q += skirt * 0.030 * (Math.pow(0.5 + 0.5 * Math.cos(9 * th + 0.7 + drift * 2 + 0.5 * noise(1, y * 1.3, 4)), 1.6) - 0.35); q += skirt * 0.013 * Math.cos(17 * th + 2.1 - drift * 3 + 1.1 * noise(th * 0.8, y * 1.6, 8)); q += skirt * 0.012 * noise(s * 2.6, y * 2.2, k * 2.6 + 9);
  // cloth over a bent back is tight; in front it hangs loose and slack, in swags from the shoulders
  const front = ss(0.1, 0.8, k) * ss(1.25, 1.6, y) * ss(2.3, 2.0, y); q += front * (0.012 * noise(s * 5 + 1, y * 3.2, 2) + 0.007 * Math.cos(26 * (y - 0.35 * Math.abs(s)) + 2 * noise(s * 3, y * 4, 5)) * ss(1.5, 1.8, y)); q -= front * 0.02 * ss(0.5, 1, k);
  const side = ss(0.55, 0.95, Math.abs(s)) * ss(1.3, 1.5, y) * ss(2.15, 1.9, y); q += side * 0.008 * Math.cos(38 * (y + 0.18 * k) + 3 * noise(s, y * 5, k * 3));      // squeezed at the waist, where it bends
  if (back) { // buttoned behind: the two halves pull at each button and part a little in between
    const x = Math.abs(s) * a, w = ss(0.16, 0.0, x) * ss(-0.75, -0.95, k); let near = 9, ot = 0; for (const b of BUTTONS) { const o = (t - b) / 0.08; if (Math.abs(o) < Math.abs(near)) { near = o; ot = b; } } void ot; const pull = Math.abs(near) < 0.6 ? Math.cos(near * PI / 1.2) : 0; q += w * (-0.0055 * pull + 0.0035); q += w * 0.005 * pull * Math.cos(6 * Math.atan2(near * 0.12, x + 0.004)) * ss(0.0, 0.03, x); if (s > 0 && x < 0.022) q += 0.0035 * ss(0.022, 0.018, x);
    for (let i = 0; i < 7; i++) { const vy = 1.92 + i * 0.062; q += 0.0045 * Math.exp(-((x / 0.016) ** 2) - (((y - vy) / 0.018) ** 2)); } }
  q += 0.0022 * noise(s * 14, y * 16, k * 14); a += q - inset; d += q - inset;
  if (t > 0.985) { a += 0.002; d += 0.002; } const p = mid(t); return [sg(s) * a, p[1] + F[1] * sg(k) * d, p[2] + F[2] * sg(k) * d];
}
// ---------- the mesh that everything goes into ----------
// id: 0 coat, 1 skin, 2 glove, 3 leather, 4 mirror, 5 eye, 6 mask, 7 trousers, 8 clog, 9 button, 10 inside of the coat
const M = { pos: [], nor: [], uv: [], id: [], ex: [], w: [], idx: [], fix: [] };
const vert = (p, id, w, uv = [0, 0], ex = 0, n = null) => { M.pos.push(p); M.nor.push(n || [0, 0, 0]); M.fix.push(!!n); M.uv.push(uv); M.id.push(id); M.ex.push(ex); M.w.push(top(w)); return M.pos.length - 1; };
const top = W => { const m = {}; for (const [n, w] of W) if (w > 1e-4) m[n] = (m[n] || 0) + w; W = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = W.reduce((a, w) => a + w[1], 0) || 1; return W.map(([n, w]) => [n, w / s]); };
// a grid of corners; close: the last column joins the first (the corner is there twice, for the picture on it)
function sheet(nu, nv, f, { flip = false, close = false } = {}) {
  const o = M.pos.length; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) f(i / nu, j / nv); const from = M.idx.length; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + i + j * (nu + 1), b = a + 1, c = a + nu + 1, d = c + 1; flip ? M.idx.push(a, c, b, b, c, d) : M.idx.push(a, b, c, b, d, c); }
  smooth(o, from); if (close) for (let j = 0; j <= nv; j++) { const a = o + j * (nu + 1), b = a + nu; const n = nrm(add(M.nor[a], M.nor[b])); M.nor[a] = n; M.nor[b] = [...n]; }
}
function smooth(o, from) { for (let t = from; t < M.idx.length; t += 3) { const [a, b, c] = [M.idx[t], M.idx[t + 1], M.idx[t + 2]], n = cross(sub(M.pos[b], M.pos[a]), sub(M.pos[c], M.pos[a])); for (const i of [a, b, c]) if (!M.fix[i]) M.nor[i] = add(M.nor[i], n); } for (let i = o; i < M.pos.length; i++) M.nor[i] = nrm(M.nor[i]); }

// which bones carry a point of the coat: the trunk by height along the back, the skirt by its chains
const TRUNK = [['hips', 1.42], ['spine', 1.68], ['chest', 1.94], ['upper', 2.17]];
function trunkW(y, z) { const h = y < 2.2 ? y : 2.2 + (z - 0.05) * 0.5; if (h > 2.2) { const k = ss(0.10, 0.24, z); return [['upper', 1 - k * 0.8], ['neck', k * 0.8]]; } for (let i = 0; i < 3; i++) if (h < TRUNK[i + 1][1]) { const k = ss(TRUNK[i][1], TRUNK[i + 1][1], h); return [[TRUNK[i][0], 1 - k], [TRUNK[i + 1][0], k]]; } return [['upper', 1]]; }
function skirtW(p, th) { const y = p[1], k = ss(1.44, 1.30, y); const a = ((th / (2 * PI)) * SK % SK + SK) % SK, i = Math.floor(a), f = ss(0, 1, a - i), v = []; const lv = y > SKY[1] ? [[0, 1]] : y > SKY[2] ? [[0, 1 - ss(SKY[1], SKY[1] - 0.14, y)], [1, ss(SKY[1], SKY[1] - 0.14, y)]] : [[1, 1 - ss(SKY[2], SKY[2] - 0.14, y)], [2, ss(SKY[2], SKY[2] - 0.14, y)]]; for (const [l, w] of lv) { v.push([`sk${i}_${l}`, w * (1 - f) * k], [`sk${(i + 1) % SK}_${l}`, w * f * k]); } if (k < 1) for (const [n, w] of trunkW(y, p[2])) v.push([n, w * (1 - k)]); return v; }
function armPull(p, W) { const x = Math.abs(p[0]), s = p[0] > 0 ? 'L' : 'R', k = 0.55 * ss(0.12, 0.215, x) * ss(1.95, 2.12, p[1]) * ss(2.34, 2.24, p[1]); return k > 0.01 ? [...W.map(([n, w]) => [n, w * (1 - k)]), ['uarm' + s, k]] : W; }
const NU = 112, NV = 84, coatLen = []; { let l = 0, p = null; for (let j = 0; j <= NV; j++) { const q = coatPoint(j / NV, PI); if (p) l += len(sub(p, q)); p = q; coatLen.push(l); } }
// how far from the nearest button, 0..1: there the two halves of the back part
const between = t => Math.min(1, Math.min(...BUTTONS.map(b => Math.abs(t - b))) / 0.04);
const tv = v => (v < 0.34 ? v * 0.42 / 0.34 : 0.42 + (v - 0.34) * 0.58 / 0.66);
sheet(NU, NV, (u, v) => { const th = u * 2 * PI + PI, t = tv(v), p = coatPoint(t, th), W = p[1] < 1.46 ? skirtW(p, th) : trunkW(p[1], p[2]), c = curve(COAT, t); vert(p, 0, armPull(p, W), [(u < 0.5 ? u : u - 1) * 2 * PI * (c[2] + c[3]) / 2, coatLen[Math.round(v * NV)]], between(t)); }, { close: true });
// inside of it, up to where nobody looks, and the hem
sheet(NU, 12, (u, v) => { const th = u * 2 * PI + PI, t = 0.30 * v, p = coatPoint(t, th, 0.006 + 0.012 * v); if (!v) p[1] += 0.002; vert(p, 10, skirtW(p, th), [u * 2, p[1]], 0); }, { close: true, flip: true });
{ const E = 0.0; sheet(NU, 1, (u, v) => { const th = u * 2 * PI + PI, p = coatPoint(0, th, v ? E : 0.006); if (!v) p[1] += 0.002; vert(p, 0, skirtW(p, th), [u * 2, 0], 0); }, { close: true }); }
// the collar turns in
sheet(48, 3, (u, v) => { const th = u * 2 * PI + PI, p = coatPoint(lerp(1, 0.94, v), th, 0.004 + 0.004 * v); vert(p, v ? 10 : 0, trunkW(p[1], p[2]), [u, v * 0.05], 0); }, { close: true });
// buttons
for (const b of BUTTONS) { const p = coatPoint(b, PI + 0.001), [T, F] = frame(b), n = mul(F, -1), X = [1, 0, 0], c = add(add(p, n, 0.0045), X, 0.0), o = M.pos.length, from = M.idx.length, W = p[1] < 1.46 ? skirtW(p, PI) : trunkW(p[1], p[2]), R = [[0, 0.0012], [0.0052, 0.0012], [0.0072, 0.0026], [0.0092, 0.0022], [0.0100, 0.0004], [0.0098, -0.003]], N = 14; for (let i = 0; i < R.length; i++) for (let k = 0; k <= N; k++) { const a = k / N * 2 * PI, r = R[i][0]; vert(add(add(add(c, X, Math.cos(a) * r), T, Math.sin(a) * r), n, R[i][1]), 9, W, [Math.cos(a) * r, Math.sin(a) * r], 0); } for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < N; k++) { const a = o + i * (N + 1) + k, q = a + N + 1; M.idx.push(a, q + 1, q, a, a + 1, q + 1); } smooth(o, from); const mm = M.nor[o]; if (dot(mm, n) < 0) { for (let t = from; t < M.idx.length; t += 3) [M.idx[t + 1], M.idx[t + 2]] = [M.idx[t + 2], M.idx[t + 1]]; for (let i = o; i < M.pos.length; i++) M.nor[i] = mul(M.nor[i], -1); } }

// a tube of cloth along a curve; rad(t, angle) its radius
function tube(P, rad, nu, nv, id, wf, { up = [0, 0, 1], uv = 1, mirror = false } = {}) {
  let l = 0, last = null; const C = []; for (let j = 0; j <= nv; j++) { const t = j / nv, c = curve(P, t), T = nrm(sub(curve(P, clamp(t + 0.01)), curve(P, clamp(t - 0.01)))), A = nrm(sub(up, mul(T, dot(up, T)))), B = cross(T, A); if (last) l += len(sub(c, last)); last = c; C.push([c, A, B, l]); }
  sheet(nu, nv, (u, v) => { const [c, A, B, s] = C[Math.round(v * nv)], a = u * 2 * PI, r = rad(v, a, s), q = add(add(c, A, Math.cos(a) * r), B, Math.sin(a) * r), p = mirror ? mir(q) : q; vert(p, id, wf(v, p, s), [u * uv, s], 0); }, { close: true, flip: mirror });
}
const side = (n, m) => n + (m ? 'R' : 'L');
for (const m of [false, true]) {
  // sleeve
  const P = [[0.120, 2.215, 0.035], [0.178, 2.196, 0.040], [0.214, 2.118, 0.058], add(S0, nrm(sub(E0, S0)), 0.22), add(S0, nrm(sub(E0, S0)), 0.42), E0, add(E0, nrm(sub(W0, E0)), 0.16), add(E0, nrm(sub(W0, E0)), 0.32), add(E0, nrm(sub(W0, E0)), 0.46), add(E0, nrm(sub(W0, E0)), 0.545)], ce = 5 / 9;
  tube(P, (t, a, s) => { let r = curve([[0.074], [0.079], [0.075], [0.066], [0.060], [0.059], [0.055], [0.057], [0.062], [0.040]], t)[0]; const inner = 0.5 + 0.5 * Math.cos(a), el = Math.exp(-(((t - ce) / 0.085) ** 2)), wr = ss(0.78, 0.93, t) * ss(1.0, 0.96, t);
    r += el * inner * 0.0085 * Math.cos((t - ce) * 210 + 1.6 * Math.sin(a * 1.0) + noise(a, t * 9, 3)) + el * (1 - inner) * 0.004; r += wr * 0.0075 * Math.cos(t * 300 + 2.2 * noise(Math.cos(a) * 1.5, t * 14, Math.sin(a) * 1.5)); r += 0.0050 * Math.pow(Math.abs(noise(Math.cos(a) * 1.3 + 2 + t * 5, t * 13, Math.sin(a) * 1.3 + (m ? 9 : 0))), 0.7) * 1.6 * ss(0.1, 0.25, t); r += 0.0075 * noise(Math.cos(a) * 1.6 + 5, t * 9, Math.sin(a) * 1.6 + (m ? 4 : 0)) * ss(0.12, 0.3, t); r += 0.0055 * Math.cos(3 * a + t * 16) * ss(0.15, 0.4, t); void s; return r; }, 40, 74, 0, (t, p) => { if (t < 0.3) { const k = ss(0.04, 0.26, t); return [...trunkW(p[1], p[2]).map(([n, w]) => [n, w * (1 - k)]), [side('uarm', m), k]]; } const k = ss(ce - 0.075, ce + 0.075, t); return [[side('uarm', m), 1 - k], [side('farm', m), k]]; }, { uv: 0.4, mirror: m });
  // trouser leg: only the lowest third is ever seen
  const Q = [L.hips, mix(L.hips, L.knee, 0.5), L.knee, mix(L.knee, L.ankle, 0.35), mix(L.knee, L.ankle, 0.7), add(L.ankle, [0, 0.035, 0.0]), add(L.ankle, [0.002, -0.035, 0.02])];
  tube(Q, (t, a) => { const r = curve([[0.092], [0.078], [0.066], [0.060], [0.054], [0.052], [0.060]], t)[0], k = Math.exp(-(((t - 0.333) / 0.05) ** 2)), b = ss(0.72, 0.95, t); return r + 0.005 * k * Math.cos(t * 150 + Math.sin(a)) + b * 0.0065 * Math.cos(t * 95 + 1.8 * noise(Math.cos(a), t * 10, Math.sin(a) + (m ? 3 : 0))) + 0.004 * noise(Math.cos(a) * 1.4, t * 8, Math.sin(a) * 1.4) + 0.004 * Math.pow(0.5 + 0.5 * Math.cos(a), 6); }, 30, 44, 7, (t, p) => { const k = ss(0.27, 0.40, t), f = ss(0.86, 0.97, t); void p; return [[side('thigh', m), 1 - k], [side('shin', m), k * (1 - f)], [side('foot', m), k * f]]; }, { uv: 0.36, mirror: m });
}

// ---------- shapes ----------
const cone = (p, a, b, ra, rb) => { const ba = sub(b, a), pa = sub(p, a), h = clamp(dot(pa, ba) / dot(ba, ba)); return len(add(pa, ba, -h)) - lerp(ra, rb, h); };
const muscle = (p, a, b, ra, rm, rb, at = 0.4) => { const ba = sub(b, a), pa = sub(p, a), h = clamp(dot(pa, ba) / dot(ba, ba)), r = h < at ? lerp(ra, rm, Math.sin(h / at * PI / 2)) : lerp(rb, rm, Math.cos((h - at) / (1 - at) * PI / 2)); return len(add(pa, ba, -h)) - r; };
const ell = (p, c, r) => { const q = sub(p, c), k0 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]), k1 = Math.hypot(q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2); return k0 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
const ball = (p, c, r) => len(sub(p, c)) - r;
const EYE = [0.031, 0.006, 0.070];
let hollow = true;
// the head, from its middle. Narrow and long; the ears have gone on growing. One eye has been shut for so long that it has forgotten how to open
function skull(p) {
  const x = Math.abs(p[0]), q = [x, p[1], p[2]]; let d = ell(p, [0, 0.050, -0.014], [0.0735, 0.090, 0.101]); d = smin(d, ell(p, [0, 0.020, 0.046], [0.056, 0.074, 0.050]), 0.05); d = smin(d, ell(p, [0, -0.062, 0.034], [0.050, 0.086, 0.056]), 0.05); d = smin(d, ell(p, [0, -0.140, 0.056], [0.024, 0.022, 0.026]), 0.045);
  d = smin(d, cone(q, [0.018, -0.128, 0.060], [0.058, -0.060, -0.004], 0.012, 0.012), 0.03); d = smin(d, cone(q, [0.036, -0.026, 0.070], [0.064, -0.012, 0.018], 0.012, 0.010), 0.028); d = smin(d, cone(q, [0.010, 0.034, 0.088], [0.050, 0.032, 0.064], 0.010, 0.010), 0.022); d = smin(d, cone(p, [0, 0.022, 0.090], [0, -0.034, 0.104], 0.0075, 0.011), 0.022);
  d = smax(d, -ell(q, [0.031, 0.004, 0.100], [0.021, 0.017, 0.021]), 0.018); d = smax(d, -ell(q, [0.060, -0.052, 0.052], [0.014, 0.034, 0.03]), 0.035); d = smax(d, -ell(q, [0.076, 0.045, 0.035], [0.012, 0.04, 0.04]), 0.04);
  if (hollow) d = smax(d, -ell(p, [0, -0.090, 0.112], [0.030, 0.034, 0.052]), 0.022);      // no mouth: a hollow
  // lids: the left ones wide open round the eye, the right ones grown over it
  if (p[0] > 0) { const e = EYE; d = smin(d, smax(ball(p, e, 0.0168), -ell(p, add(e, [0.001, 0, 0.017]), [0.0132, 0.0098, 0.013]), 0.003), 0.005); d = smin(d, cone(p, add(e, [-0.013, -0.014, 0.008]), add(e, [0.013, -0.015, 0.004]), 0.004, 0.0035), 0.01); }
  else { const e = [-EYE[0], EYE[1], EYE[2]]; d = smin(d, ell(p, add(e, [0, -0.001, 0.0005]), [0.0168, 0.0155, 0.0150]), 0.007); const r = sub(p, e), arc = Math.abs(r[1] + 0.0055 - 9 * r[0] * r[0]); d += 0.0016 * Math.exp(-((arc / 0.0013) ** 2)) * ss(0.017, 0.010, Math.abs(r[0])) * (r[2] > 0 ? 1 : 0); }
  // ears
  { const c = [0.0735, -0.012, -0.012], r = sub(q, c), tl = [r[0] * 0.86 - r[2] * 0.50, r[1] * 0.97 + r[2] * 0.2, r[2] * 0.86 + r[0] * 0.50]; let e = ell(tl, [0.004, 0.004, -0.006], [0.0068, 0.047, 0.021]); e = smin(e, ell(tl, [0.005, -0.043, 0.001], [0.0062, 0.016, 0.010]), 0.012); const rim = Math.abs(Math.hypot((tl[1] - 0.006) / 0.040, (tl[2] + 0.006) / 0.0165) - 1); e = smax(e, -ell(tl, [0.0125, 0.004, -0.004], [0.0085, 0.031, 0.0118]), 0.004); e -= 0.0014 * Math.exp(-((rim / 0.16) ** 2)); d = smin(d, e, 0.009); }
  // what is under thin skin: a vein at the temple, folds between the brows
  { const vy = p[1] - 0.055, vz = p[2] - 0.045 - 0.010 * Math.sin(vy * 95); if (vy > -0.03 && vy < 0.05 && x > 0.04) d -= 0.0013 * Math.exp(-((vz / 0.0022) ** 2)); } for (const o of [-0.005, 0.005]) d += 0.0012 * Math.exp(-(((p[0] - o) / 0.0016) ** 2)) * ss(0.018, 0.03, p[1]) * ss(0.055, 0.04, p[1]) * (p[2] > 0.05 ? 1 : 0);
  return d;
}
function headSdf(P) {
  const p = sub(P, HC), x = Math.abs(P[0]), q = [x, P[1], P[2]]; let d = Math.abs(p[2]) < 0.2 ? skull(p) : 9;
  let n = cone(P, [0, 2.295, 0.13], [0, 2.318, 0.44], 0.050, 0.043); n = smin(n, cone(q, [0.032, 2.262, 0.20], [0.052, 2.318, 0.46], 0.009, 0.013), 0.018); n = smin(n, cone(P, [0, 2.262, 0.24], [0, 2.272, 0.42], 0.014, 0.017), 0.02); n = smin(n, ell(P, [0, 2.250, 0.345], [0.012, 0.012, 0.018]), 0.016);
  n = smax(n, -cone(q, [0.017, 2.245, 0.22], [0.024, 2.252, 0.40], 0.007, 0.006), 0.012); for (let i = 0; i < 6; i++) { const t = i / 5; n = smin(n, ball(P, [0, lerp(2.348, 2.366, t), lerp(0.17, 0.41, t)], 0.0125), 0.014); }
  return smin(d, n, 0.045);
}
function handSdf(p, only) {
  let d = smin(cone(p, hp(-0.135, 0, 0), hp(-0.02, 0, 0), 0.0400, 0.0225), cone(p, hp(-0.02, 0, 0), hp(0.03, 0, 0), 0.0225, 0.0225), 0.03);
  if (!only) { d = smin(d, cone(p, hp(0.018, 0.016, 0), hp(0.106, 0.027, 0), 0.0160, 0.0142), 0.02); d = smin(d, cone(p, hp(0.018, 0, 0), hp(0.110, 0.006, 0), 0.0165, 0.0142), 0.02); d = smin(d, cone(p, hp(0.016, -0.012, 0), hp(0.098, -0.022, 0), 0.0158, 0.0130), 0.02); d = smin(d, cone(p, hp(0.02, 0.020, 0.006), hp(0.052, 0.037, 0.012), 0.0152, 0.0142), 0.022); d = smax(d, -ell(p, hp(0.07, 0, 0.036), [0.026, 0.03, 0.021]), 0.02);
    const al = dot(sub(p, W0), HD), wr = ss(-0.10, -0.03, al) * ss(0.03, -0.005, al); d -= 0.0022 * wr * Math.cos(al * 520 + 3 * noise(p[0] * 40, p[1] * 20, p[2] * 40)); d -= 0.0055 * Math.exp(-(((al + 0.128) / 0.0052) ** 2)); d = Math.max(d, -(al + 0.136)); }      // rubber: rucked at the wrist, rolled at the top
  let best = 'hand', bd = d;
  for (const k in FING) { const [a, si, l, sp] = FING[k], dir = nrm(add(HD, THUMB, sp)); let q = hp(a, si, k === 't' ? 0.012 : 0), f = 9; const r0 = k === 't' ? 0.0112 : k === 'p' ? 0.0088 : 0.0099;
    if (k !== 't') f = cone(p, hp(0.02, si * 0.55, -0.0135), add(q, PALM, -0.0085), 0.0026, 0.0038);
    l.forEach((w, i) => { const e = add(q, dir, w), r = r0 * [1, 0.90, 0.80][i]; f = smin(f, muscle(p, q, e, r, r * 0.88, r * (i === 2 ? 0.70 : 0.86), 0.1), 0.006); f = smin(f, ball(p, add(q, PALM, -0.0014), r * 1.05), 0.009); const u = dot(sub(p, q), dir); if (i) f -= 0.0008 * Math.exp(-((u / 0.011) ** 2)) * Math.cos(u * 1500); q = e; });
    { const u = dot(sub(p, q), dir); f = smin(f, ell(add([0, 0, 0], sub(p, add(q, dir, 0.004))), [0, 0, 0], [0.0068, 0.0068, 0.0068]), 0.004); void u; }
    d = smin(d, f, 0.009); if (f < bd) { bd = f; best = k; } }
  return only ? best : d;
}
function clogSdf(P) { // the left one, white rubber
  const a = L.ankle, r = sub(P, [a[0], 0, a[2]]), c = Math.cos(0.10), s = Math.sin(0.10), p = [r[0] * c - r[2] * s, r[1], r[2] * c + r[0] * s]; const w = lerp(0.036, 0.052, ss(-0.06, 0.13, p[2]));
  const sole = (() => { const z = clamp(p[2], -0.052, 0.178), hw = w * Math.sqrt(1 - 0.35 * Math.max(0, (p[2] - 0.10) / 0.12) ** 2 || 1), dx = Math.max(0, Math.hypot(Math.max(0, Math.abs(p[0] - 0.004 * p[2] * 10) - hw * 0.55), Math.max(0, Math.abs(p[2] - 0.063) - 0.095)) - 0.030); void z; return Math.hypot(dx, Math.max(0, Math.abs(p[1] - 0.016) - 0.010)) - 0.006; })();
  let u = ell(p, [0.002, 0.034, 0.108], [0.052, 0.052, 0.100]); u = smin(u, ell(p, [0, 0.050, 0.035], [0.042, 0.052, 0.080]), 0.05); u = smax(u, -(p[1] - 0.012), 0.008); u = smax(u, -cone(p, [0, 0.075, -0.055], [0, 0.16, 0.0], 0.044, 0.05), 0.012); let heel = cone(p, [0, 0.040, -0.030], [0, 0.066, -0.038], 0.037, 0.034); heel = smax(heel, -cone(p, [0, 0.050, -0.022], [0, 0.14, -0.02], 0.030, 0.034), 0.006); u = smin(u, heel, 0.018);
  for (let i = 0; i < 4; i++) for (const m of [-1, 1]) u = smax(u, -ball(p, [m * (0.018 + 0.012 * (i % 2)), 0.086 - 0.012 * i, 0.075 + 0.026 * i], 0.0052), 0.003); return smin(sole, u, 0.012);
}
// ---------- surface nets ----------
function net(f, lo, hi, h, keep) {
  const N = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), id = (i, j, k) => i + N[0] * (j + N[1] * k), F = new Float32Array(N[0] * N[1] * N[2]), Q = 6;
  for (let k = 0; k < N[2]; k += Q) for (let j = 0; j < N[1]; j += Q) for (let i = 0; i < N[0]; i += Q) { const c = f([lo[0] + (i + Q / 2) * h, lo[1] + (j + Q / 2) * h, lo[2] + (k + Q / 2) * h]), near = Math.abs(c) < Q * h * 1.5; for (let z = k; z < Math.min(N[2], k + Q); z++) for (let y = j; y < Math.min(N[1], j + Q); y++) for (let x = i; x < Math.min(N[0], i + Q); x++) F[id(x, y, z)] = near ? f([lo[0] + x * h, lo[1] + y * h, lo[2] + z * h]) : c; }
  const at = new Int32Array(F.length).fill(-1), pos = [], idx = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) { const v = C.map(c => F[id(i + c[0], j + c[1], k + c[2])]), m = v.filter(x => x < 0).length; if (!m || m === 8) continue; const s = [0, 0, 0]; let n = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); for (let c = 0; c < 3; c++) s[c] += lerp(C[a][c], C[b][c], t); n++; } at[id(i, j, k)] = pos.length; pos.push([lo[0] + (i + s[0] / n) * h, lo[1] + (j + s[1] / n) * h, lo[2] + (k + s[2] / n) * h]); }
  for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) { const a = F[id(i, j, k)] < 0; for (let c = 0; c < 3; c++) { const o = [[1, 0, 0], [0, 1, 0], [0, 0, 1]][c]; if (a === F[id(i + o[0], j + o[1], k + o[2])] < 0) continue; const u = [[0, 1, 0], [0, 0, 1], [1, 0, 0]][c], w = [[0, 0, 1], [1, 0, 0], [0, 1, 0]][c], q = (x, y) => at[id(i - u[0] * x - w[0] * y, j - u[1] * x - w[1] * y, k - u[2] * x - w[2] * y)], A = q(0, 0), B = q(1, 0), D = q(1, 1), G = q(0, 1); if (Math.min(A, B, D, G) < 0) continue; a ? idx.push(A, B, D, A, D, G) : idx.push(A, D, B, A, G, D); } }
  const grad = p => { const e = h * 0.35; return nrm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]); };
  for (const p of pos) for (let n = 0; n < 2; n++) { const g = grad(p), d = f(p); for (let c = 0; c < 3; c++) p[c] -= g[c] * d; }
  const nor = pos.map(grad); if (!keep) return { pos, nor, idx }; const map = new Int32Array(pos.length).fill(-1), out = { pos: [], nor: [], idx: [] }; for (let t = 0; t < idx.length; t += 3) { const q = [idx[t], idx[t + 1], idx[t + 2]]; if (!q.every(i => keep(pos[i]))) continue; for (const i of q) { if (map[i] < 0) { map[i] = out.pos.length; out.pos.push(pos[i]); out.nor.push(nor[i]); } out.idx.push(map[i]); } } return out;
}
const put = (m, id, wf, flip, uvf = p => [p[0], p[1]]) => { const o = M.pos.length; m.pos.forEach((p, i) => { const q = flip ? mir(p) : p; vert(q, id, wf(p).map(([n, w]) => [flip ? n.replace(/L$/, 'R') : n, w]), uvf(p), 0, flip ? mir(m.nor[i]) : m.nor[i]); }); for (let t = 0; t < m.idx.length; t += 3) M.idx.push(m.idx[t] + o, m.idx[t + (flip ? 2 : 1)] + o, m.idx[t + (flip ? 1 : 2)] + o); };
const q = +process.argv[2] || 1;
const headW = p => { const z = p[2] + (p[1] < 2.24 ? 0.1 : 0); if (z > 0.48) return [['head', 1]]; if (z < 0.22) { const k = ss(0.12, 0.22, z); return [['upper', 1 - k], ['neck', k]]; } if (z < 0.36) { const k = ss(0.23, 0.35, z); return [['neck', 1 - k], ['neck2', k]]; } const k = ss(0.37, 0.47, z); return [['neck2', 1 - k], ['head', k]]; };
put(net(headSdf, [-0.115, 2.14, 0.12], [0.115, 2.52, 0.69], 0.0055 * q, p => p[2] > 0.175), 1, headW);
function weighHand(p) { const k = handSdf(p, true), along = dot(sub(p, W0), HD); if (k === 'hand' || (k !== 't' && along < 0.085) || (k === 't' && along < 0.03)) { const t = clamp((along + 0.030) / 0.05); return [['farmL', 1 - t], ['handL', t]]; } const l = FING[k][2], b0 = J[k + '1L'], d = nrm(sub(J[k + '2L'], b0)), u = dot(sub(p, b0), d), r = 0.010, e = [clamp((u + r) / (2 * r)), clamp((u - l[0] + r) / (2 * r)), clamp((u - l[0] - l[1] + r) / (2 * r))]; return [['handL', 1 - e[0]], [k + '1L', e[0] * (1 - e[1])], [k + '2L', e[1] * (1 - e[2])], [k + '3L', e[2]]]; }
{ const pts = [hp(-0.15, 0, 0), ...Object.keys(FING).flatMap(k => [J[k + '1L'], END[k + '3L']])], lo = [0, 1, 2].map(i => Math.min(...pts.map(p => p[i])) - 0.055), hi = [0, 1, 2].map(i => Math.max(...pts.map(p => p[i])) + 0.055), h = net(handSdf, lo, hi, 0.0052 * q), uvf = p => [dot(sub(p, W0), THUMB), dot(sub(p, W0), HD)]; put(h, 2, weighHand, false, uvf); put(h, 2, weighHand, true, uvf); }
{ const h = net(clogSdf, [0.03, -0.02, -0.16], [0.23, 0.13, 0.19], 0.0088 * q); put(h, 8, () => [['footL', 1]]); put(h, 8, () => [['footL', 1]], true); }

// ---------- what it wears on its head ----------
// from the axis of the head outwards at a height: where the skin is
const skin = (y, a, off = 0) => { const d = [Math.sin(a), 0, Math.cos(a)], o = [0, y, -0.01]; let r = 0.2; for (let i = 0; i < 60; i++) { const p = add(o, d, r), s = skull(p) - off; if (Math.abs(s) < 1e-5) break; r -= s * 0.8; if (r < 0.01) break; } return add(add(o, d, r), HC); };
const HEAD = [['head', 1]];
// mask: folded cotton, tied behind. There is nothing under it that would push it out where a nose is; it goes in instead
hollow = false; sheet(44, 30, (u, v) => { const a = (u - 0.5) * 2 * 1.42, m = Math.abs(u - 0.5) * 2, y = lerp(-0.176 + 0.045 * m * m, -0.020 + 0.006 * m, v), pl = Math.abs(((v * 3.2 + 0.1) % 1) - 0.5) * 2, p = skin(Math.max(y, -0.150), a * (0.72 + 0.28 * ss(-0.16, -0.1, y)), 0.0055 + 0.0032 * pl * (1 - 0.5 * m)); if (y < -0.150) { p[1] += y + 0.150; p[2] -= 6 * (y + 0.150) ** 2 + 0.25 * (-0.150 - y); } const c = Math.exp(-((a / 0.55) ** 2) - (((y + 0.088) / 0.035) ** 2)); p[2] -= 0.004 * c; p[2] += 0.002 * noise(u * 9, v * 7, 1); const w = 0.95 * Math.exp(-((a / 0.75) ** 2) - (((y + 0.086) / 0.050) ** 2)); vert(p, 6, [['head', 1 - w], ['mask', w]], [a * 0.075, y], 0.8 * pl); });
hollow = true; const band = (yf, half, off, a0, a1, n, id, thick = 0.0016) => { const pr = [[-1, 0], [-1, 1], [-0.6, 1.25], [0.6, 1.25], [1, 1], [1, 0]]; sheet(n, pr.length - 1, (u, v) => { const [k, t] = pr[Math.round(v * (pr.length - 1))], a = lerp(a0, a1, u), y = yf(a), p = skin(y + k * half, a, off + t * thick); vert(p, id, HEAD, [a * 0.09, k * half], v); }, { flip: true, close: Math.abs(a1 - a0) > 6.28 }); };
band(a => 0.062 + 0.030 * (0.5 - 0.5 * Math.cos(a)), 0.0125, 0.0006, -PI, PI, 72, 3, 0.0026);                              // leather, for the mirror
for (const m of [-1, 1]) { band(a => { const t = (Math.abs(a) - 1.40) / (PI - 1.40); return -0.016 + 0.050 * ss(0, 0.45, t) + 0.012 * t; }, 0.0030, 0.0006, m * 1.40, m * PI, 26, 6, 0.0018); band(a => { const t = (Math.abs(a) - 1.34) / (PI - 1.34); return -0.120 + 0.052 * t; }, 0.0030, 0.0006, m * 1.34, m * 2.55, 18, 6, 0.0018); }
// the bow behind
{ const k = skin(0.046, PI, 0.004), w = [['head', 1]]; for (const [dx, dy, l] of [[-0.030, -0.055, 1], [0.024, -0.070, 1], [0.034, 0.010, 0.5], [-0.034, 0.012, 0.5]]) { const P = [k, add(k, [dx * 0.6, dy * 0.25 + 0.006, -0.010 * l]), add(k, [dx, dy, -0.004]), ...(l < 1 ? [add(k, [dx * 0.5, -0.004, -0.003]), k] : [])]; const o = M.pos.length, fr = M.idx.length, n = 14, N = 6; for (let j = 0; j <= n; j++) for (let i = 0; i <= N; i++) { const c = curve(P, j / n), a = i / N * 2 * PI; vert(add(add(c, [1, 0, 0], Math.cos(a) * 0.0024), [0, 0.7, 0.7], Math.sin(a) * 0.0014), 6, w, [0, j * 0.004], 0.5); } for (let j = 0; j < n; j++) for (let i = 0; i < N; i++) { const a = o + j * (N + 1) + i, b = a + N + 1; M.idx.push(a, a + 1, b, a + 1, b + 1, b); } smooth(o, fr); } }
// the mirror, on its joint: swung up it shines from the forehead, swung down it looks at you through the hole
{ const C = add(J.mirror, [0, 0.046, 0.010]), tilt = 0.10, ring = (p, id, exf) => { const N = 48, o = M.pos.length, fr = M.idx.length; p.forEach(([r, z], i) => { for (let k = 0; k <= N; k++) { const a = k / N * 2 * PI, x = Math.cos(a) * r, y = Math.sin(a) * r; vert(add(C, [x, y * Math.cos(tilt) + z * Math.sin(tilt) * 0, z - y * Math.sin(tilt)]), id, [['mirror', 1]], [x, y], exf(i, r)); } }); for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < N; k++) { const a = o + i * (N + 1) + k, b = a + N + 1; M.idx.push(a, b, a + 1, a + 1, b, b + 1); } smooth(o, fr); };
  ring([[0.0072, 0.0004], [0.012, 0.0008], [0.02, 0.0018], [0.028, 0.0035], [0.036, 0.0060], [0.0425, 0.0085]], 4, () => 1); ring([[0.0425, 0.0085], [0.0440, 0.0108], [0.0460, 0.0108], [0.0466, 0.0088], [0.0455, 0.0060], [0.036, 0.0028], [0.022, -0.0012], [0.0072, -0.0024], [0.0072, 0.0004]], 4, () => 0);
  const P = [add(J.mirror, [0.004, -0.004, -0.030]), add(J.mirror, [0.002, 0, -0.010]), add(J.mirror, [0, 0, 0.004]), add(J.mirror, [0, 0.010, 0.013])]; const rr = [0.004, 0.0065, 0.0065, 0.0035], N = 12, o = M.pos.length, fr = M.idx.length; for (let j = 0; j <= 9; j++) { const t = j / 9, c = curve(P, t), r = curve(rr.map(v => [v]), t)[0]; for (let i = 0; i <= N; i++) { const a = i / N * 2 * PI; vert(add(c, [Math.cos(a) * r, Math.sin(a) * r, 0]), 4, [['head', 1 - ss(0.3, 0.7, t)], ['mirror', ss(0.3, 0.7, t)]], [0, 0], 0); } } for (let j = 0; j < 9; j++) for (let i = 0; i < N; i++) { const a = o + j * (N + 1) + i, b = a + N + 1; M.idx.push(a, a + 1, b, a + 1, b + 1, b); } smooth(o, fr); }
// the eye
{ const c = add(HC, EYE), r = 0.0142, nu = 28, nv = 18, o = M.pos.length; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const b = j / nv * PI * 0.62, a = i / nu * 2 * PI, n = [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)], bulge = 1 + 0.07 * Math.exp(-((b / 0.42) ** 2)); vert(add(c, n, r * bulge), 5, HEAD, [n[0], n[1]], b / PI, n); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + nu + 1; M.idx.push(a, b, a + 1, a + 1, b, b + 1); } }

{ const by = {}; M.id.forEach(i => { by[i] = (by[i] || 0) + 1; }); console.log(M.pos.length, 'corners', M.idx.length / 3, 'triangles', JSON.stringify(by)); }
// ---------- how much of the sky each corner sees ----------
{ const cell = 0.04, G = new Map(), key = (i, j, k) => (i + 40) + 200 * ((j + 5) + 200 * (k + 40)), T = M.idx.length / 3; for (let t = 0; t < T; t++) { const v = [0, 1, 2].map(i => M.pos[M.idx[t * 3 + i]]), lo = [0, 1, 2].map(c => Math.floor(Math.min(v[0][c], v[1][c], v[2][c]) / cell)), hi = [0, 1, 2].map(c => Math.floor(Math.max(v[0][c], v[1][c], v[2][c]) / cell)); for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const q = key(i, j, k); let l = G.get(q); if (!l) G.set(q, l = []); l.push(t); } }
  const hit = (o, d, max) => { for (let s = 0; s < max; s += cell * 0.5) { const p = add(o, d, s), l = G.get(key(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell))); if (l) for (const t of l) { const a = M.pos[M.idx[t * 3]], e1 = sub(M.pos[M.idx[t * 3 + 1]], a), e2 = sub(M.pos[M.idx[t * 3 + 2]], a), h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-12) continue; const f = 1 / det, r = sub(o, a), u = f * dot(r, h); if (u < 0 || u > 1) continue; const q = cross(r, e1), v = f * dot(d, q); if (v < 0 || u + v > 1) continue; const x = f * dot(e2, q); if (x > 0.0015 && x < max) return x; } } return 0; };
  const R = []; for (let i = 0; i < 28; i++) { const z = 1 - (i + 0.5) / 28, r = Math.sqrt(1 - z * z), a = i * 2.39996; R.push([Math.cos(a) * r, Math.sin(a) * r, z]); } M.ao = M.pos.map((p, i) => { const n = M.nor[i], t = nrm(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), b = cross(n, t), o = add(p, n, 0.0015); let s = 0, w = 0; for (const r of R) { const d = add(add(mul(t, r[0]), b, r[1]), n, r[2]), x = hit(o, d, 0.32); w += r[2]; if (!x) s += r[2]; else s += r[2] * 0.75 * (x / 0.32) ** 1.5; } return s / w; }); }

// ---------- the file, gzipped: [u32 length of the json] json, then the arrays, each at a multiple of 4 ----------
for (let k = 0; k < SK; k++) { const a = k / SK * 2 * PI; for (let l = 0; l < 3; l++) { const at = y => { const t = (() => { let lo = 0, hi = 0.6; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; curve(COAT, m)[0] < y ? lo = m : hi = m; } return lo; })(), c = curve(COAT, t); return [Math.sin(a) * c[2], y, c[1] + Math.cos(a) * (Math.cos(a) < 0 ? c[4] : c[3])]; }; J[`sk${k}_${l}`] = at(SKY[l]); PAR[`sk${k}_${l}`] = l ? `sk${k}_${l - 1}` : 'hips'; END[`sk${k}_${l}`] = at(SKY[l + 1]); } }
const NAMES = Object.keys(J), childOf = n => { const c = NAMES.filter(m => PAR[m] === n); return END[n] || (c.length ? J[{ hips: 'spine', upper: 'neck' }[n] || c[0]] : add(J[n], [0, 0.1, 0])); };
const n = M.pos.length; if (n > 65535) throw new Error('too many corners ' + n); const lo = [-0.65, -0.05, -0.6], R = 2.7, bufs = [], round = a => a.map(x => +x.toFixed(5)), meta = { bones: NAMES.map(b => [b, PAR[b], round(J[b]), round(childOf(b))]), lo, R, palm: round(PALM), thumb: round(THUMB), along: round(HD), eye: round(add(HC, EYE)), centre: HC }; let size = 0; const push = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; bufs.push(b, Buffer.alloc(pad)); const at = size; size += b.length + pad; return [at, a.length]; };
const P = new Uint16Array(n * 3), Q = new Int8Array(n * 4), I = new Uint8Array(n * 4), U = new Int16Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { const v = Math.round((M.pos[i][c] - lo[c]) / R * 65535); if (v < 0 || v > 65535) throw new Error('out of the box ' + M.pos[i]); P[i * 3 + c] = v; Q[i * 4 + c] = Math.round(M.nor[i][c] * 127); } I[i * 4] = M.id[i]; I[i * 4 + 1] = Math.round(clamp(M.ao[i]) * 255); I[i * 4 + 2] = Math.round(clamp(M.ex[i]) * 255); for (let c = 0; c < 2; c++) U[i * 2 + c] = Math.round(clamp(M.uv[i][c], -6, 6) * 5000); let r = 255; M.w[i].forEach(([b, w], k) => { const v = k === M.w[i].length - 1 ? r : Math.min(r, Math.round(w * 255)); r -= v; si[i * 4 + k] = NAMES.indexOf(b); sw[i * 4 + k] = v; }); }
meta.pos = push(P); meta.nor = push(Q); meta.info = push(I); meta.uv = push(U); meta.si = push(si); meta.sw = push(sw); meta.idx = push(new Uint16Array(M.idx));
const js = Buffer.from(JSON.stringify(meta)), pad = (4 - js.length % 4) % 4, head = Buffer.alloc(4); head.writeUInt32LE(js.length + pad); fs.writeFileSync(OUT, zlib.gzipSync(Buffer.concat([head, js, Buffer.alloc(pad, 32), ...bufs]), { level: 9 }));
console.log(NAMES.length, 'bones', (fs.statSync(OUT).size / 1024).toFixed(0), 'KB');
