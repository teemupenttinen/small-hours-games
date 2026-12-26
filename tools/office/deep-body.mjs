// Makes assets/office/deep-body.bin: the long pale thing under the water (js/office/fears/deep.js). Run: node tools/office/deep-body.mjs
// It is described as a distance field, turned into triangles (surface nets), and every corner gets a fine normal and how much light reaches it.
// Metres. +z is ahead (the crown of the head), the back is up (+y), so the face looks down. The spine lies on x = 0, y = 0 from z = 0.1 to z = -5.1.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const { hypot, abs, min, max, sin, cos, sqrt, exp, floor, PI } = Math, cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, a, b, c) => { const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / a / a, y / b / b, z / c / c); return k1 < 1e-9 ? -min(a, b, c) : k0 * (k0 - 1) / k1; };
const cap = (x, y, z, A, B, r0, r1 = r0) => { const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], h = cl((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)); return hypot(px - dx * h, py - dy * h, pz - dz * h) - mix(r0, r1, h); };
const hs = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); }, sm = t => t * t * (3 - 2 * t);
const noise = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k), f = (a, b, c) => hs(i + a, j + b, k + c); return mix(mix(mix(f(0, 0, 0), f(1, 0, 0), u), mix(f(0, 1, 0), f(1, 1, 0), u), v), mix(mix(f(0, 0, 1), f(1, 0, 1), u), mix(f(0, 1, 1), f(1, 1, 1), u), v), w) * 2 - 1; };
const keys = (K, z) => { let i = 1; while (i < K.length - 1 && z < K[i][0]) i++; const a = K[i - 1], b = K[i]; return mix(a[1], b[1], sm(cl((a[0] - z) / (a[0] - b[0])))); };

// the head, upright: y up, z where the face looks. A drowned face: a person, swollen a little, eyes shut, the mouth not quite
const MOUTH = [0, -.0725, .066];
function head(X, y, z) {
  const x = abs(X), s = 1.06; let px = x / s, py = y / s, pz = z / s; const j = X * 6;          // nothing about a face is quite even
  let d = smin(ell(px, py - .028, pz + .016, .0735, .083, .092), ell(px, py + .045, pz - .026, .0585, .079, .0585), .045);
  d = smin(d, ell(px - .036, py + .075, pz - .022, .021, .024, .036), .035);                                          // corner of the jaw
  d = smin(d, ell(px, py + .112, pz - .066, .0215, .0145, .0165), .03); d = smin(d, ell(px - .043, py + .02, pz - .056, .022, .0165, .021), .03);
  d = smin(d, ell(px - .026, py + .047, pz - .066, .019, .026, .017), .03);                                          // soft cheeks
  d = smin(d, cap(px, py, pz, [0, .027, .0775], [.043, .031, .0585], .0085, .008), .026);
  d = smax(d, -ell(px - .0315, py - .0035, pz - .0905, .0175, .0115, .0165), .016);
  d = smin(d, ell(px - .0315, py - .0025 - j * .008, pz - .0615, .0148, .0118, .0142), .0065);
  { const lid = abs(py + .0045 - 13 * (px - .0315) ** 2 - j * .008), w = abs(px - .0315) - .0135; d = smax(d, -max(lid - .0005, w, .064 - pz) - .0012, .002); }      // the line where the lids meet
  d = smin(d, cap(px, py, pz, [0, .014, .0815], [0, -.024, .098], .0068, .0092), .017); d = smin(d, ell(px, py + .0285, pz - .0995, .0112, .009, .0092), .008); d = smin(d, ell(px - .0125, py + .031, pz - .0885, .0068, .0072, .0095), .007);
  d = smax(d, -ell(px - .0064, py + .0385, pz - .094, .0036, .0052, .0048), .003);
  d = smin(d, ell(px, py + .049, pz - .0855, .008, .014, .008), .014); d = smin(d, ell(px, py + .0625, pz - .083, .0245, .0066, .0098), .008); d = smin(d, ell(px, py + .083, pz - .0805, .0205, .0078, .0098), .009);
  d = smax(d, -ell(px, py + .0725 - px * px * 5, pz - .09, .0195, .0056, .03), .004); d = smax(d, -ell(px, py + .0735, pz - .056, .0185, .0125, .029), .004);
  d = smin(d, ell(px - .0725, py + .006, pz + .012, .006, .027, .016), .008); d = smax(d, -ell(px - .0795, py + .004, pz + .008, .005, .017, .009), .005);
  return d * s;
}
const inMouth = (x, z0, y0) => { const f = -y0, u = z0, hy = (u * .985 + f * .17) / 1.06, hz = (f * .985 - u * .17) / 1.06, a = abs(x) / 1.06; return hypot(a / .021, (hy + .0735) / .0135) < 1 && hz < .0815 && hz > .02 ? 1 - ss(.0755, .0815, hz) : 0; };
const A = [[-.30, .05], [-.40, .135], [-.47, .15], [-.62, .136], [-.85, .122], [-1.02, .094], [-1.16, .078], [-1.36, .092], [-1.6, .082], [-2.4, .068], [-3.4, .05], [-4.4, .03], [-5.1, .006]];
const B = [[-.30, .046], [-.40, .062], [-.47, .078], [-.62, .092], [-.85, .092], [-1.02, .062], [-1.16, .054], [-1.36, .062], [-1.6, .062], [-2.4, .06], [-3.4, .05], [-4.4, .033], [-5.1, .008]];
function trunk(x, y, z) {
  const a = keys(A, z), b = keys(B, z), ax = abs(x); let d = (hypot(x / a, y / b) - 1) * min(a, b) * .92; if (z > -.3) d = max(d, z + .3); if (z < -5.1) d = hypot(x, y, z + 5.1) - .006;
  const rib = ss(-.5, -.56, z) * ss(-.98, -.9, z) * ss(.02, .06, ax); if (rib) d -= rib * .0046 * sin((z + ax * .42 - abs(y) * .1) * 2 * PI / .047);
  d = smin(d, ell(ax - .078, y - .058, z + .545 + ax * .2, .034, .024, .085), .03);                                     // shoulder blades
  const P = mix(.05, .062, cl(-z / 3)), q = (z / P - floor(z / P) - .5) * P, on = ss(-.12, -.2, z) * ss(-5, -4.2, z); if (on && y > -.01) d = smin(d, ell(x, y - (z > -.33 ? .045 : b) - .001, q, .0095 * on + .003, .0125 * on, .0175), .022);   // vertebrae
  const gut = ss(-.018, -.05, y) * ss(-1, -1.2, z) * ss(-4, -2, z); d += gut * .006 * (.5 + .5 * sin(z * 2 * PI / .11 + noise(x * 9, 0, z * 5) * 2)) + noise(x * 13, y * 13, z * 6) * .0022; return d;       // slack skin
}
const neck = (x, y, z) => { let d = cap(x, y, z, [0, .012, -.06], [0, 0, -.42], .05, .043); d = smin(d, cap(abs(x), y, z, [.05, .0, -.05], [.016, -.045, -.4], .011, .009), .02); d = smin(d, cap(abs(x), y, z, [.03, .03, -.1], [.12, .03, -.43], .018, .02), .05); return d; };
const S1 = [.158, .004, -.425], E = [.205, -.026, -.9], WR = [.178, -.048, -1.385];
const arm = (x, y, z) => { const a = abs(x); let d = cap(a, y, z, [.1, .012, -.43], S1, .045, .04); d = smin(d, cap(a, y, z, S1, E, .034, .0225), .035); d = smin(d, ell(a - E[0] - .004, y - E[1] - .008, z - E[2], .0255, .0235, .034), .02); d = smin(d, cap(a, y, z, E, WR, .0255, .0165), .02); d = smin(d, ell(a - WR[0] - .012, y - WR[1] - .008, z - WR[2] - .004, .009, .009, .012), .01); return d; };
const FING = [[.024, 0, -.098, .1], [.008, .004, -.105, .118], [-.009, .003, -.102, .11], [-.025, -.002, -.092, .088]].map(([dx, dy, dz, L], i) => { const o = [WR[0] + dx, WR[1] + dy - .004, WR[2] + dz], fan = dx * .35, a = [o[0] + fan * L * .45 / .05 * .1, o[1] - .006, o[2] - L * .46], b = [a[0] + fan * .1, a[1] - .013 - i * .002, a[2] - L * .3], c = [b[0], b[1] - .015, b[2] - L * .2]; return [[WR[0] + dx * .35, WR[1], WR[2] - .02], o, a, b, c]; });
const hand = (x, y, z) => { const a = abs(x); let d = ell(a - WR[0], y - WR[1] + .003, z - WR[2] + .062, .032, .0125, .052); d = smin(d, cap(a, y, z, WR, [WR[0], WR[1], WR[2] - .04], .0165, .014), .02);
  for (const f of FING) { let q = cap(a, y, z, f[0], f[1], .006, .0088); q = smin(q, cap(a, y, z, f[1], f[2], .0082, .0068), .004); q = smin(q, ell(a - f[2][0], y - f[2][1], z - f[2][2], .0083, .0083, .0095), .004); q = smin(q, cap(a, y, z, f[2], f[3], .0066, .0058), .004); q = smin(q, cap(a, y, z, f[3], f[4], .0062, .0044), .004); d = smin(d, q, .009); }
  let t = cap(a, y, z, [WR[0] - .015, WR[1] - .004, WR[2] - .015], [WR[0] - .044, WR[1] - .016, WR[2] - .062], .012, .0095); t = smin(t, cap(a, y, z, [WR[0] - .044, WR[1] - .016, WR[2] - .062], [WR[0] - .05, WR[1] - .024, WR[2] - .108], .0082, .0055), .005); return smin(d, t, .012); };
function sdf(x, y, z) {
  let d = 9; if (z > -.5) { const u = z - .0, f = -y; d = head(x, u * .985 + f * .17, f * .985 - u * .17); d = smin(d, neck(x, y, z), .035); }
  if (z < .0) d = smin(d, trunk(x, y, z), .05);
  if (z < -.3 && z > -1.8) { let q = arm(x, y, z); if (z < -1.25) q = smin(q, hand(x, y, z), .012); d = smin(d, q, z > -.62 ? .03 : .006); }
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
const blocks = [net([-.112, .112], [-.17, .15], [-.262, .165], .0046), net([-.27, .27], [-.12, .13], [-1.36, -.25], .0105), net([-.13, .13], [-.12, .1], [-5.13, -1.348], .0135), net([.1, .26], [-.13, .01], [-1.65, -1.345], .0048), net([-.26, -.1], [-.13, .01], [-1.65, -1.345], .0048)];
const pos = [], nor = [], ao = [], idx = []; for (const b of blocks) { const o = pos.length / 3; for (let i = 0; i < b.V.length; i += 3) { let [x, y, z] = b.V.slice(i, i + 3); for (let q = 0; q < 2; q++) { const g = grad(x, y, z, .001), d = sdf(x, y, z); x -= g[0] * d * .9; y -= g[1] * d * .9; z -= g[2] * d * .9; } const n = grad(x, y, z, .0016); let s = 0; for (const [h, w] of [[.004, .34], [.01, .3], [.022, .22], [.045, .14]]) s += w * cl((h - sdf(x + n[0] * h, y + n[1] * h, z + n[2] * h)) / h); pos.push(x, y, z); nor.push(...n); ao.push(cl(1 - s * 1.15) * (z > -.2 ? 1 - inMouth(x, z, y) : 1)); } for (const t of b.T) idx.push(t + o); }
const n = ao.length, m = idx.length, big = n > 65535; if (big) throw new Error('too many corners ' + n);
const buf = Buffer.alloc(8 + n * 10 + m * 2); buf.writeUInt32LE(n, 0); buf.writeUInt32LE(m, 4); let o = 8; for (let i = 0; i < n * 3; i++, o += 2) buf.writeInt16LE(Math.round(pos[i] / 5.4 * 32767), o); for (let i = 0; i < n * 3; i++) buf.writeInt8(Math.round(cl(nor[i], -1, 1) * 127), o++); for (let i = 0; i < n; i++) buf.writeUInt8(Math.round(ao[i] * 255), o++); for (let i = 0; i < m; i++, o += 2) buf.writeUInt16LE(idx[i], o);
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/office/deep-body.bin'); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, buf); console.log(n, 'corners', m / 3, 'triangles', (buf.length / 1024).toFixed(0) + ' kB', blocks.map(b => b.T.length / 3));
