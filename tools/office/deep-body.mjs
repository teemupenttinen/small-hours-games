// Makes assets/office/deep-body.bin: the long pale thing under the water (js/office/fears/deep.js). Run: node tools/office/deep-body.mjs
// It is described as a distance field, turned into triangles (surface nets), and every corner gets a fine normal and how much light reaches it.
// Metres. +z is ahead (the crown of the head), the back is up (+y), so the face looks down. The spine lies on x = 0, y = 0 from z = 0.1 to z = -5.1.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const { hypot, abs, min, max, sin, cos, sqrt, exp, floor, PI } = Math, cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, a, b, c) => { const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / a / a, y / b / b, z / c / c); return k1 < 1e-9 ? -min(a, b, c) : k0 * (k0 - 1) / k1; };
const cap = (x, y, z, A, B, r0, r1 = r0) => { const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], h = cl((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)); return hypot(px - dx * h, py - dy * h, pz - dz * h) - mix(r0, r1, h); };
const bell = q => exp(-q * q);
const hs = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); }, sm = t => t * t * (3 - 2 * t);
const noise = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k), f = (a, b, c) => hs(i + a, j + b, k + c); return mix(mix(mix(f(0, 0, 0), f(1, 0, 0), u), mix(f(0, 1, 0), f(1, 1, 0), u), v), mix(mix(f(0, 0, 1), f(1, 0, 1), u), mix(f(0, 1, 1), f(1, 1, 1), u), v), w) * 2 - 1; };
const keys = (K, z) => { let i = 1; while (i < K.length - 1 && z < K[i][0]) i++; const a = K[i - 1], b = K[i]; return mix(a[1], b[1], sm(cl((a[0] - z) / (a[0] - b[0])))); };

// the mass under the chin belongs to the face: jaw and mouth line hang on it
const chin = (x, y, z) => { let d = cap(x, y, z, [0, -.012, -.05], [0, -.011, -.080], .047, .046); return smin(d, cap(abs(x), y, z, [.05, .0, -.05], [.046, -.006, -.082], .011, .0105), .02); };
// Thin, and longer than a neck should be. It starts far back under the jaw; two cords run from behind the ears to the pit of the throat
const neck = (x, y, z) => { const a = abs(x); let d = cap(x, y, z, [0, -.020, -.04], [0, -.004, -.44], .029, .032); d = smin(d, ell(x, y - .006, z + .205, .011, .0135, .019), .012); d = smin(d, cap(a, y, z, [.040, -.010, -.07], [.013, .031, -.388], .0085, .0070), .006); return smin(d, cap(a, y, z, [.018, -.032, -.33], [.088, -.008, -.470], .009, .025), .03); };
// the pit of the throat, the collar bones, and the hollows behind them
const breast = (x, y, z, d) => { const a = abs(x); d = smin(d, cap(a, y, z, [.017, .040, -.404], [.062, .046, -.418], .0066, .006), .007); d = smin(d, cap(a, y, z, [.062, .046, -.418], [.108, .020, -.450], .006, .0075), .007); d = smax(d, -ell(x, y - .046, z + .390, .011, .013, .015), .012); return smax(d, -ell(a - .062, y - .046, z + .388, .030, .017, .0125), .009); };
// The head. It has lain on the bottom for so long that it went the way of a flatfish: broad and flat, and the whole face has wandered round to the side that looks up (+y).
// Seen from there, x to the right and z up (the crown): the right eye is large and high, the left one small, low and nearly in the middle, the nose has slid off to the right, the mouth hangs, open, down the left side.
// The numbers of the eyes and of the mouth line are known to js/office/fears/deep.js as well.
export const EYES = [{ c: [.037, .043, .036], r: .0225, tilt: -.14, w: .0225, h: .0135 }, { c: [-.024, .047, -.004], r: .0165, tilt: .62, w: .0165, h: .0088 }];
const BOW = x => (x < 0 ? -9 : -13), mouthAt = x => -.066 + BOW(x) * x * x, skull = (x, y, z) => { let d = ell(x, y + .004, z - .012, .099, .058, .106); d = smin(d, ell(x + .016, y + .004, z + .068, .074, .046, .064), .05); return smin(d, ell(x - .05, y - .008, z + .035, .042, .034, .05), .03); };
const top = (x, z) => { let a = 0, b = .09; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; smin(skull(x, m, z), chin(x, m, z), .035) < 0 ? a = m : b = m; } return a; };
const LINE = Array.from({ length: 17 }, (_, i) => { const x = mix(-.066, .040, i / 16), z = mouthAt(x); return [x, top(x, z), z]; }), TEETH = Array.from({ length: 12 }, (_, i) => { const x = mix(-.054, .030, i / 11) + (hs(i, 3, 1) - .5) * .003, z = mouthAt(x) + .0085 + (hs(i, 7, 2) - .5) * .003; return [x, top(x, z) - .0095, z, .0036 + hs(i, 1, 9) * .0012]; }).filter((_, i) => i !== 4 && i !== 9);
const tube = (x, y, z, L, r) => { let d = 9; for (let i = 1; i < L.length; i++) d = min(d, cap(x, y, z, L[i - 1], L[i], r)); return d; };
const gape = (x, y, z, k) => { let d = 9; for (let i = 1; i < LINE.length; i++) { const w = q => .0022 + .0062 * sin(q / 16 * PI) ** .7 * k; d = min(d, cap(x, y, z, LINE[i - 1], LINE[i], w(i - 1), w(i))); } return d; };      // widest in the middle
const LIP = [.0085, -.0095].map(o => LINE.map(([x, y, z], i) => { const e = sin(i / 16 * PI) ** .4, m = 2 * BOW(x) * x, l = hypot(1, m); return [x - m / l * o * e, y - .0035, z + o * e / l]; }));
function head(x, y, z) {
  let d = skull(x, y, z) + noise(x * 24, y * 24, z * 24) * .0022;
  d = smin(d, ell(x + .096, y - .004, z - .002, .007, .016, .026), .012); d = smax(d, -ell(x + .101, y - .008, z - .002, .006, .009, .016), .005);                // one ear is where an ear should be
  { const u = z - .012 - .35 * x, w = z + .034 + .5 * x; d += .0030 * bell((u - .056) / .010) * ss(.015, .05, y) * ss(-.09, -.03, x) + .0026 * bell((w - .012) / .008) * ss(-.03, -.05, x) * ss(.02, .04, y); }           // the skin has slack where the eyes went through
  const n1 = top(.008, .014), n2 = top(.036, -.030); d = smin(d, cap(x, y, z, [.006, n1 + .001, .020], [.034, n2 + .009, -.024], .0062, .0105), .014); d = smin(d, ell(x - .048, y - n2 - .003, z + .021, .0085, .0085, .0095), .008); d = smin(d, ell(x - .022, y - n2 - .003, z + .033, .0085, .008, .0085), .008);
  d = smax(d, -ell(x - .043, y - n2 - .008, z + .034, .0042, .012, .0062), .003); d = smax(d, -ell(x - .027, y - n2 - .007, z + .041, .0045, .012, .005), .003);
  for (const e of EYES) { const ex = x - e.c[0], ey = y - e.c[1], ez = z - e.c[2], r = hypot(ex, ey, ez); if (r > .06) continue; d = smin(d, r - e.r - .0058, .012); const c = cos(e.tilt), q = sin(e.tilt), u = ex * c + ez * q, v = ez * c - ex * q, o = abs(v) - e.h * (1 - (u / e.w) ** 2) , rim = max(o * .8, -.001 - ey); d = smax(d, -rim, .0022); d = max(d, -max(r - e.r - .0002, -.004 - ey)); d -= .0016 * bell((r - e.r - .011) / .0024) * ss(-.002, .008, ey); }
  if (z < -.0 && y > 0) { d = smin(d, min(tube(x, y, z, LIP[0], .0024), tube(x, y, z, LIP[1], .003)), .006); let g = 9; for (const o of [.0, -.007, -.014, -.022]) g = min(g, gape(x, y - o, z, 1 - o * -14)); d = smax(d, -g, .0025); for (const t of TEETH) if (abs(x - t[0]) < .012) d = min(d, ell(x - t[0], y - t[1], z - t[2], t[3], .0036, .0078)); }
  return d;
}
const inMouth = (x, z, y) => { if (y < .01 || x < -.07 || x > .045) return 0; const s = top(x, z) - y, m = abs(z - mouthAt(x)) / hypot(1, 2 * BOW(x) * x); return m < .009 ? ss(.004, .012, s) * .8 : 0; };
const A = [[-.36, .030], [-.40, .040], [-.44, .066], [-.49, .096], [-.55, .114], [-.62, .122], [-.85, .122], [-1.02, .094], [-1.16, .078], [-1.36, .092], [-1.6, .082], [-2.4, .068], [-3.4, .05], [-4.4, .03], [-5.1, .006]];
const B = [[-.36, .030], [-.40, .036], [-.44, .050], [-.50, .072], [-.62, .092], [-.85, .092], [-1.02, .062], [-1.16, .054], [-1.36, .062], [-1.6, .062], [-2.4, .06], [-3.4, .05], [-4.4, .033], [-5.1, .008]];
function trunk(x, y, z) {
  const a = keys(A, z), b = keys(B, z), ax = abs(x); let d = (hypot(x / a, y / b) - 1) * min(a, b) * .92; if (z > -.38) d = max(d, z + .38); if (z < -5.1) d = hypot(x, y, z + 5.1) - .006;
  const rib = ss(-.5, -.56, z) * ss(-.98, -.9, z) * ss(.02, .06, ax); if (rib) d -= rib * .0046 * sin((z + ax * .42 - abs(y) * .1) * 2 * PI / .047);
  d = smin(d, ell(ax - .070, y - .052, z + .60 + ax * .2, .034, .024, .085), .03);                                     // shoulder blades
  const P = mix(.05, .062, cl(-z / 3)), q = (z / P - floor(z / P) - .5) * P, on = ss(-.62, -.78, z) * ss(-5, -4.2, z); if (on && y > -.01) d = smin(d, ell(x, y - (z > -.33 ? .045 : b) - .001, q, .0095 * on + .003, .0125 * on + .002, .0175), .022);   // vertebrae
  const gut = ss(-.018, -.05, y) * ss(-1, -1.2, z) * ss(-4, -2, z); d += gut * .006 * (.5 + .5 * sin(z * 2 * PI / .11 + noise(x * 9, 0, z * 5) * 2)) + noise(x * 13, y * 13, z * 6) * .0022; return d;       // slack skin
}
const S1 = [.112, .002, -.488], E = [.205, -.026, -.9], WR = [.178, -.048, -1.385];
const arm = (x, y, z) => { const a = abs(x); let d = cap(a, y, z, [.070, .004, -.480], S1, .032, .033); d = smin(d, cap(a, y, z, S1, E, .034, .0225), .035); d = smin(d, ell(a - E[0] - .004, y - E[1] - .008, z - E[2], .0255, .0235, .034), .02); d = smin(d, cap(a, y, z, E, WR, .0255, .0165), .02); d = smin(d, ell(a - WR[0] - .012, y - WR[1] - .008, z - WR[2] - .004, .009, .009, .012), .01); return d; };
const FING = [[.024, 0, -.098, .1], [.008, .004, -.105, .118], [-.009, .003, -.102, .11], [-.025, -.002, -.092, .088]].map(([dx, dy, dz, L], i) => { const o = [WR[0] + dx, WR[1] + dy - .004, WR[2] + dz], fan = dx * .35, a = [o[0] + fan * L * .45 / .05 * .1, o[1] - .006, o[2] - L * .46], b = [a[0] + fan * .1, a[1] - .013 - i * .002, a[2] - L * .3], c = [b[0], b[1] - .015, b[2] - L * .2]; return [[WR[0] + dx * .35, WR[1], WR[2] - .02], o, a, b, c]; });
const hand = (x, y, z) => { const a = abs(x); let d = ell(a - WR[0], y - WR[1] + .003, z - WR[2] + .062, .032, .0125, .052); d = smin(d, cap(a, y, z, WR, [WR[0], WR[1], WR[2] - .04], .0165, .014), .02);
  for (const f of FING) { let q = cap(a, y, z, f[0], f[1], .006, .0088); q = smin(q, cap(a, y, z, f[1], f[2], .0082, .0068), .004); q = smin(q, ell(a - f[2][0], y - f[2][1], z - f[2][2], .0083, .0083, .0095), .004); q = smin(q, cap(a, y, z, f[2], f[3], .0066, .0058), .004); q = smin(q, cap(a, y, z, f[3], f[4], .0062, .0044), .004); d = smin(d, q, .009); }
  let t = cap(a, y, z, [WR[0] - .015, WR[1] - .004, WR[2] - .015], [WR[0] - .044, WR[1] - .016, WR[2] - .062], .012, .0095); t = smin(t, cap(a, y, z, [WR[0] - .044, WR[1] - .016, WR[2] - .062], [WR[0] - .05, WR[1] - .024, WR[2] - .108], .0082, .0055), .005); return smin(d, t, .012); };
function sdf(x, y, z) {
  let d = 9; if (z > -.5) d = z > -.2 ? smin(smin(head(x, y, z), chin(x, y, z), .035), neck(x, y, z), .010) : neck(x, y, z);
  if (z < .0) d = smin(d, trunk(x, y, z), .03);
  if (z < -.3 && z > -1.8) { let q = arm(x, y, z); if (z < -1.25) q = smin(q, hand(x, y, z), .012); d = smin(d, q, z > -.62 ? .03 : .006); }
  if (z < -.32 && z > -.5) d = breast(x, y, z, d);
  // what it still wears clings to it, in folds
  if (z < -.42 && z > -1.42) { const k = ss(-.43, -.49, z) * ss(-1.42, -1.3, z); d -= k * (.004 + .0042 * sin(x * 105 + noise(x * 8, y * 8, z * 5) * 5 + z * 9)); }
  return d + noise(x * 60, y * 60, z * 40) * .0004;
}
// surface nets over a box
function net([x0, x1], [y0, y1], [z0, z1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, F = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[at(i, j, k)] = sdf(x0 + i * h, y0 + j * h, z0 + k * h);
  const id = new Int32Array(F.length).fill(-1), V = [], T = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0; for (let e = 0; e < 12; e++) { const a = e >> 2, u = e & 1, v = e >> 1 & 1, o = [0, 0, 0]; o[(a + 1) % 3] = u; o[(a + 2) % 3] = v; const f0 = F[at(i + o[0], j + o[1], k + o[2])]; o[a] = 1; const f1 = F[at(i + o[0], j + o[1], k + o[2])]; if (f0 < 0 === f1 < 0) continue; o[a] = f0 / (f0 - f1); sx += o[0]; sy += o[1]; sz += o[2]; n++; }
    if (!n) continue; id[at(i, j, k)] = V.length / 3; V.push(x0 + (i + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const f = F[at(i, j, k)] < 0; for (let a = 0; a < 3; a++) { const p = [i, j, k]; p[a]++; if (p[a] >= [nx, ny, nz][a] - 1 || F[at(...p)] < 0 === f) continue; const b = (a + 1) % 3, c = (a + 2) % 3, q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const o = [i, j, k]; o[b] -= u; o[c] -= v; return id[at(...o)]; }); if (q.some(v => v < 0)) continue; f ? T.push(q[0], q[1], q[2], q[0], q[2], q[3]) : T.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  return { V, T };
}
const grad = (x, y, z, e) => { const g = [sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)], l = hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
const blocks = [net([-.118, .108], [-.085, .092], [-.172, .14], .0031), net([-.21, .21], [-.10, .11], [-.52, -.16], .0056), net([-.27, .27], [-.12, .13], [-1.36, -.507], .0105), net([-.13, .13], [-.12, .1], [-5.13, -1.348], .0135), net([.1, .26], [-.13, .01], [-1.65, -1.345], .0048), net([-.26, -.1], [-.13, .01], [-1.65, -1.345], .0048)];
const pos = [], nor = [], ao = [], idx = []; for (const b of blocks) { const o = pos.length / 3; for (let i = 0; i < b.V.length; i += 3) { let [x, y, z] = b.V.slice(i, i + 3); for (let q = 0; q < 2; q++) { const g = grad(x, y, z, .001), d = sdf(x, y, z); x -= g[0] * d * .9; y -= g[1] * d * .9; z -= g[2] * d * .9; } const n = grad(x, y, z, .0016); let s = 0; for (const [h, w] of [[.004, .34], [.01, .3], [.022, .22], [.045, .14]]) s += w * cl((h - sdf(x + n[0] * h, y + n[1] * h, z + n[2] * h)) / h); pos.push(x, y, z); nor.push(...n); ao.push(cl(1 - s * 1.15) * (z > -.2 ? 1 - inMouth(x, z, y) : 1)); } for (const t of b.T) idx.push(t + o); }
// the shoulders come up under the jaw, the chest makes good for it; from the elbows on everything lies where it lay (deep.js counts on that)
{ const K = [[-5.4, -5.4], [-.86, -.86], [-.40, -.285], [-.13, -.13], [1, 1]]; for (let i = 0; i < ao.length; i++) { const z = pos[i * 3 + 2], j = K.findIndex((k, n) => n < 4 && z < K[n + 1][0]), [a, A] = K[j], [b, B] = K[j + 1], f = (B - A) / (b - a); pos[i * 3 + 2] = A + (z - a) * f; const nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2] / f, l = hypot(nx, ny, nz) || 1; nor[i * 3] = nx / l; nor[i * 3 + 1] = ny / l; nor[i * 3 + 2] = nz / l; } }
// the eyes are balls of their own, so that they are round, and can be moved by paint
for (const e of EYES) { const o = pos.length / 3, N = 22, K = 13; for (let j = 0; j <= K; j++) for (let i = 0; i < N; i++) { const a = j / K * 1.75, b = i / N * 2 * PI, q = [sin(a) * cos(b), cos(a), sin(a) * sin(b)]; pos.push(...q.map((v, k) => e.c[k] + v * e.r)); nor.push(...q); ao.push(mix(1, .35, ss(.5, 1.2, a))); } for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const a = o + j * N + i, b = o + j * N + (i + 1) % N, c = a + N, d = b + N; idx.push(a, b, c, b, d, c); } }
const n = ao.length, m = idx.length, big = n > 65535; if (big) throw new Error('too many corners ' + n);
const buf = Buffer.alloc(8 + n * 10 + m * 2); buf.writeUInt32LE(n, 0); buf.writeUInt32LE(m, 4); let o = 8; for (let i = 0; i < n * 3; i++, o += 2) buf.writeInt16LE(Math.round(pos[i] / 5.4 * 32767), o); for (let i = 0; i < n * 3; i++) buf.writeInt8(Math.round(cl(nor[i], -1, 1) * 127), o++); for (let i = 0; i < n; i++) buf.writeUInt8(Math.round(ao[i] * 255), o++); for (let i = 0; i < m; i++, o += 2) buf.writeUInt16LE(idx[i], o);
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/office/deep-body.bin'); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, buf); console.log(n, 'corners', m / 3, 'triangles', (buf.length / 1024).toFixed(0) + ' kB', blocks.map(b => b.T.length / 3));
