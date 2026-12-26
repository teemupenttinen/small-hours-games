// The forest round the house: every tree within 60 m is its own geometry, merged by direction so that views past a window cost little.
// Moon in the south-west over a strip of lake; the yard is cut out of old spruce. Returns { land, sky, hgt }.
import * as THREE from 'three';
import { Batch, hewn, logEnds } from './world-geo.js';
import { ENTRIES } from './layout.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, T = {};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
let seed = 20260829; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), rr = (a, b) => a + rnd() * (b - a), pick = a => a[Math.floor(rnd() * a.length)];
const MOON = V(-0.55, 0.42, 0.72).normalize(); // same direction as the moon light in world.js

// asset downloads, run by loadAssets
export const forestJobs = (gl, tl) => [
  ...[['foliage_d', 1], ['foliage_n'], ['spruce_d', 1], ['spruce_n'], ['pine_d', 1], ['pine_n'], ['birch_d', 1], ['birch_n'], ['floor_d', 1], ['floor_n'], ['turf_d', 1], ['turf_n']].map(([k, s]) => async () => { const t = await tl.loadAsync(`assets/forest/${k}.webp`); if (s) t.colorSpace = THREE.SRGBColorSpace; if (!k.startsWith('foliage')) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; T[k] = t; }),
  ...['rocks', 'stump', 'log'].map(k => async () => { T[k] = (await gl.loadAsync(`assets/forest/${k}.glb`)).scene; }),
];

// ---------- the lie of the land ----------
const od = (x, z) => Math.hypot(Math.max(-x, 0, x - 13), Math.max(-z, 0, z - 10)); // distance to the house wall
const LAKE = { x: 0, z: 9, dx: MOON.x / Math.hypot(MOON.x, MOON.z), dz: MOON.z / Math.hypot(MOON.x, MOON.z), y: -3.1 }; // runs away from the south-west corner towards the moon
const lakeUV = (x, z) => { const a = x - LAKE.x, b = z - LAKE.z; return [a * LAKE.dx + b * LAKE.dz, a * -LAKE.dz + b * LAKE.dx]; }; // along, across
const lakeIn = (x, z) => { const [a, c] = lakeUV(x, z); return ss(19, 31, a + Math.sin(c * 0.21) * 2.4 + Math.sin(c * 0.63 + 1) * 0.8) * ss(4, -3, Math.abs(c) - (6 + a * 0.42 + Math.sin(a * 0.3) * 2)); };
const hgt = (x, z) => {
  const o = od(x, z), d = Math.max(0, o - 1.5), k = Math.min(1, d / 14);
  let y = -0.22 + k * (Math.sin(x * 0.11) * 0.5 + Math.sin(z * 0.083 + 1) * 0.6 + Math.sin(x * 0.31 + z * 0.27) * 0.14) + Math.min(1, d / 3) * Math.sin(x * 1.3) * Math.sin(z * 1.1) * 0.035;
  const f = ss(5.5, 10, o); y += f * (Math.sin(x * 0.9 + z * 0.35) * Math.sin(z * 0.77 - x * 0.2) * 0.16 + Math.sin(x * 2.3 + 1) * Math.sin(z * 2.1) * 0.05 + ss(10, 40, o) * 0.9);
  const [a, c] = lakeUV(x, z), open = ss(3, -6, Math.abs(c) - (7 + Math.max(0, a) * 0.42)); y -= open * ss(6, 27, a) * 2.5; const w = lakeIn(x, z); return w > 0 ? lerp(y, LAKE.y - 1.2, w) : y;
};
const SAUNA = { x: -13.2, z: 1.2, ry: -0.22 }, GAP = { x: 15.5, z: -7.5, dx: 0.62, dz: -0.785 }; // the way something came
const segD = (x, z, x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - x0 - dx * t, z - z0 - dz * t); };
const pathD = (x, z) => Math.min(segD(x, z, -1, 4.9, -5.5, 4.2) - 0.1, segD(x, z, -5.5, 4.2, -11, 2.4), segD(x, z, 14, 6.7, 19, 7.4), segD(x, z, 19, 7.4, 34, 3), segD(x, z, -3.5, 6, -9, 14) + 0.2, segD(x, z, -9, 14, -15.5, 27) + 0.2);
const gapD = (x, z) => { const a = (x - GAP.x) * GAP.dx + (z - GAP.z) * GAP.dz, c = (x - GAP.x) * -GAP.dz + (z - GAP.z) * GAP.dx; return a < -6 ? 99 : Math.abs(c) - 1.5 - Math.max(0, a) * 0.02; };
const edge = (x, z) => 6.9 + Math.sin(x * 0.42 + 1) * 0.8 + Math.sin(z * 0.5) * 0.7 + Math.sin(x * 0.17 - z * 0.23) * 0.6; // where the forest begins
const free = (x, z, m = 0) => { // room for a trunk here?
  if (od(x, z) < 5.6 + m) return false; if (pathD(x, z) < 1 + m || gapD(x, z) < m) return false; if (Math.hypot(x - SAUNA.x, z - SAUNA.z) < 3.6 + m) return false; if (lakeIn(x, z) > 0.02) return false;
  const [a, c] = lakeUV(x, z); if (a > 2 && Math.abs(c + 0.5) < 3 + a * 0.2 + m) return false;
  for (const e of ENTRIES) if (e.kind === 'extdoor') { const u = (x - e.x) * -e.nx + (z - e.z) * -e.nz, w = Math.abs((x - e.x) * e.nz - (z - e.z) * e.nx); if (u > 0 && u < 8 && w < 2) return false; } return true;
};

// ---------- geometry ----------
class Geo { // colour holds tint x openness, its fourth number how much the wind moves the point
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get at() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, u, v, r, g, b, s) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(r, g, b, s); }
  build() {
    const g = new THREE.BufferGeometry(), N = this.at, n = new Int8Array(N * 4), c = new Uint8Array(N * 4); for (let i = 0; i < N; i++) { const l = Math.hypot(this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) n[i * 4 + k] = this.n[i * 3 + k] / l * 127; for (let k = 0; k < 4; k++) c[i * 4 + k] = clamp(this.c[i * 4 + k] / (k < 3 ? 2 : 1)) * 255; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('tint', new THREE.BufferAttribute(c, 4, true));
    g.setIndex(N > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); g.computeBoundingSphere(); this.p = this.n = this.u = this.c = this.i = null; return g;
  }
}
// atlas cells in pixels of 2048: x, y, w, h
const cell = (x, y, w, h) => [x / 2048, 1 - (y + h) / 2048, (x + w) / 2048, 1 - y / 2048];
const AT = { limb: [cell(40, 0, 984, 512), cell(1032, 0, 1016, 512)], comb: cell(8, 512, 1016, 384), dead: cell(1026, 512, 1020, 384), pine: [cell(2, 896, 572, 576), cell(578, 896, 572, 576)], birch: [cell(1154, 896, 444, 896), cell(1602, 896, 444, 896)], blue: cell(2, 1474, 572, 285), ling: cell(578, 1474, 572, 285), fern: cell(4, 1762, 1144, 196), grass: cell(1154, 1794, 892, 253) };
const A = V(), B = V(), D = V();
// bark tube along points; ring radius may vary with angle (roots)
function tube(G, pts, rad, sides, { vs = 1, col = [1, 1, 1], sway = 0, flare = 0, us = 1, colf } = {}) {
  const k = G.at, P = pts.length; let L = 0; const ph = rnd() * 6; A.set(1, 0, 0.13).normalize();
  for (let j = 0; j < P; j++) {
    const p = pts[j]; D.copy(pts[Math.min(P - 1, j + 1)]).sub(pts[Math.max(0, j - 1)]).normalize(); if (j) L += p.distanceTo(pts[j - 1]); if (Math.abs(A.dot(D)) > 0.97) A.set(0, 0.3, 1); A.addScaledVector(D, -A.dot(D)).normalize(); B.crossVectors(D, A); const r = rad(j / (P - 1), j), c = colf ? colf(p, j) : col, sw = typeof sway === 'function' ? sway(j / (P - 1)) : sway;
    for (let s = 0; s <= sides; s++) { const a = s / sides * PI * 2, ca = Math.cos(a), sa = Math.sin(a), w = flare ? r * (1 + flare * Math.exp(-L / 0.22) * (0.35 + 0.9 * Math.max(0, Math.sin(a * 2 + ph) * 0.6 + Math.sin(a * 3 + ph * 2) * 0.5)) + 0.05 * Math.sin(a * 3 + L * 2 + ph)) : r; G.v(p.x + (A.x * ca + B.x * sa) * w, p.y + (A.y * ca + B.y * sa) * w, p.z + (A.z * ca + B.z * sa) * w, A.x * ca + B.x * sa, A.y * ca + B.y * sa, A.z * ca + B.z * sa, s / sides * us, L / vs, c[0], c[1], c[2], sw); }
    if (j) for (let s = 0; s < sides; s++) { const e = k + (j - 1) * (sides + 1) + s, f = e + sides + 1; G.i.push(e, e + 1, f, e + 1, f + 1, f); }
  }
}
// a bent card: spine points, edge offsets, texture cell running along u (or v when tall)
function ribbon(G, pts, wide, uv, o) {
  const k = G.at, P = pts.length, [a, b] = wide, S = o.side, q = o.fold ? 3 : 2;
  for (let j = 0; j < P; j++) { const t = j / (P - 1), n = o.nrm, c = o.col(t), s = o.sway(t); for (let i = 0; i < q; i++) { const w = q === 3 ? (i === 1 ? null : i ? b : a) : i ? b : a, h = q === 3 ? [0, 0.5, 1][i] : i, e = w && S ? (i ? 1 : -1) * o.splay : 0; G.v(pts[j].x + (w ? w.x : 0), pts[j].y + (w ? w.y : 0), pts[j].z + (w ? w.z : 0), n.x + (S ? S.x * e : 0), n.y, n.z + (S ? S.z * e : 0), o.tall ? lerp(uv[0], uv[2], h) : lerp(uv[0], uv[2], t), o.tall ? lerp(uv[3], uv[1], t) : lerp(uv[1], uv[3], h), c[0], c[1], c[2], s); } if (j) for (let i = 0; i < q - 1; i++) { const e = k + (j - 1) * q + i; G.i.push(e, e + q, e + 1, e + 1, e + q, e + q + 1); } }
}
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// one spruce limb: a roof-shaped spray with the comb of side shoots hanging under it
function limb(G, o, az, L, pitch, sag, lod, tone, openIn, hang) {
  const n = lod ? (lod > 1 ? 2 : 3) : 5, ca = Math.cos(az), sa = Math.sin(az), pts = []; let x = 0, y = 0; for (let j = 0; j < n; j++) { const t = j / (n - 1), s = L / (n - 1), a = pitch - sag * Math.sin(Math.min(1, t * 1.35) * PI * 0.62) + sag * 0.75 * ss(0.55, 1, t); pts.push(V(o.x + ca * x, o.y + y, o.z + sa * x)); x += Math.cos(a) * s; y += Math.sin(a) * s; }
  const w = L * (lod > 1 ? 0.27 : lod ? 0.18 : 0.095) * rr(0.7, 1.3), dr = lod > 1 ? rr(0.7, 1.4) : rr(0.4, 1), side = V(-sa, 0, ca), uv = pick(AT.limb), flip = rnd() < 0.5 ? [uv[0], uv[3], uv[2], uv[1]] : uv, col = t => mul(tone, lerp(openIn, 1, ss(0, 0.75, t)) * lerp(0.8, 1.1, t)), sway = t => 0.12 + t * t * 0.24 * L;
  ribbon(G, pts, [V(-side.x * w, -w * dr, -side.z * w), V(side.x * w, -w * dr, side.z * w)], flip, { fold: lod < 2, nrm: V(ca * 0.55, 0.75, sa * 0.55), side, splay: 0.55, col, sway });
  if (lod < 2 && L > 0.7) for (let k = lod ? 3 : L > 1.3 ? 11 : 6; k--;) { // smaller sprays off the limb, so its outline is never a clean leaf
    const t = rr(0.15, 0.97), q = t * (n - 1), i = Math.min(n - 2, Math.floor(q)), b = pts[i].clone().lerp(pts[i + 1], q - i), g = az + (k % 2 ? 1 : -1) * rr(0.35, 1.25), l = L * rr(0.18, lod ? 0.5 : 0.42) * (1.1 - t * 0.5), d = dirOf(g, lod || rnd() < 0.5 ? rr(-1.1, 0.12) : rr(-1.5, -0.7)), e = V(-Math.sin(g), rr(-0.7, 0.7), Math.cos(g)).multiplyScalar(l * 0.27), c = lerp(openIn, 1, t) * rr(0.6, 1.1);
    ribbon(G, [b, b.clone().addScaledVector(d, l)], [e.clone().negate(), e], pick(AT.limb), { nrm: V(Math.cos(g) * 0.6, 0.7, Math.sin(g) * 0.6), col: v => mul(tone, c * (0.8 + 0.3 * v)), sway: v => 0.15 + t * t * 0.24 * L + v * 0.15 });
  }
  if (!lod && L > 0.8) for (let j = 0; j < n - 1; j++) { // the curtain under it hangs in tatters
    for (let m = 0; m < 2; m++) { if (rnd() < 0.25) continue; const b = pts[j].clone().lerp(pts[j + 1], rnd()), h = L * rr(0.12, 0.42) * hang * (1.15 - j / n * 0.5), g = rnd() * 6.28, e = V(Math.cos(g), 0, Math.sin(g)).multiplyScalar(h * 0.26), c = lerp(openIn, 0.9, j / n) * rr(0.55, 1);
      ribbon(G, [b, b.clone().add(V(rr(-0.25, 0.25) * h, -h, rr(-0.25, 0.25) * h))], [e.clone().negate(), e], pick(AT.limb), { nrm: V(side.x * 0.8, 0.25, side.z * 0.8), col: () => mul(tone, c), sway: t => 0.15 + (j / n + t * 0.3) * 0.7 }); }
  } else if (L > (lod > 1 ? 0.5 : 0.8) && rnd() < 0.8) { const h = L * (lod ? 0.36 : 0.3) * rr(0.7, 1.6) * hang; ribbon(G, pts.map(p => p.clone().setY(p.y - 0.008)), [V(rr(-0.12, 0.12) * h, -h, rr(-0.12, 0.12) * h), V(0, h * 0.08, 0)], AT.comb, { nrm: V(side.x * 0.8, 0.25, side.z * 0.8), col: t => mul(tone, lerp(openIn, 0.9, t) * 0.85), sway: t => 0.15 + t * 0.7 }); }
}
const curve = (h, lean, laz, n, wob) => { const p = [], a = rnd() * 6, b = rnd() * 6; for (let j = 0; j <= n; j++) { const t = (j / n) ** 1.5, y = t * h; p.push(V(Math.cos(laz) * lean * y * (0.6 + 0.4 * t) + Math.sin(y * 0.7 + a) * wob * Math.min(1, y), y - 0.25 * (j === 0), Math.sin(laz) * lean * y * (0.6 + 0.4 * t) + Math.sin(y * 0.6 + b) * wob * Math.min(1, y))); } return p; };
const along = (pts, y) => { let j = 1; while (j < pts.length - 1 && pts[j].y < y) j++; const a = pts[j - 1], b = pts[j]; return a.clone().lerp(b, clamp((y - a.y) / (b.y - a.y))); };
const shift = (G, k, x, y, z) => { for (let i = k * 3; i < G.p.length; i += 3) { G.p[i] += x; G.p[i + 1] += y; G.p[i + 2] += z; } };
const roots = (W, r, n, col) => { for (let i = 0; i < n; i++) { const a = i / n * 6.28 + rr(-0.4, 0.4), L = rr(0.5, 1.3) * (r / 0.2), p = []; let b = a; for (let j = 0; j < 5; j++) { const t = j / 4; b += rr(-0.35, 0.35); p.push(V(Math.cos(a) * r * 0.5 + Math.cos(b) * L * t, 0.16 * (1 - t) ** 2 * (r / 0.2) - 0.02 - t * 0.07, Math.sin(a) * r * 0.5 + Math.sin(b) * L * t)); } tube(W, p, t => r * lerp(0.42, 0.1, t), 5, { col, vs: 0.8, us: 1 }); } };
const dirOf = (az, pitch) => V(Math.cos(az) * Math.cos(pitch), Math.sin(pitch), Math.sin(az) * Math.cos(pitch));
const twig = (W, o, az, L, pitch, r, col, forks = 0, sides = 3) => { W = W.fine || W; const p = [o.clone()], d = dirOf(az, pitch), q = o.clone(); for (let j = 0; j < 4; j++) { q.addScaledVector(d, L / 4); d.x += rr(-0.14, 0.14); d.z += rr(-0.14, 0.14); d.y += rr(-0.16, 0.08); d.normalize(); p.push(q.clone()); if (forks && j > 0) twig(W, q, az + (j % 2 ? 1 : -1) * rr(0.5, 1.1), L * rr(0.25, 0.45), pitch + rr(-0.3, 0.3), r * 0.5, col, forks - 1, 3); } tube(W, p, t => r * (1 - t * 0.75), sides, { col, vs: 1, us: 0.3, sway: t => t * 0.12 }); };
const deadCard = (F, o, az, L, pitch, k) => { const d = dirOf(az, pitch), p = [0, 0.5, 1].map(t => o.clone().addScaledVector(d, L * t).add(V(0, t === 0.5 ? -0.02 * L : 0, 0))), h = L * 0.37; ribbon(F, p, [V(0, -h, 0), V(0, h, 0)], AT.dead, { nrm: V(-Math.sin(az), 0.3, Math.cos(az)), col: () => [k * 0.36, k * 0.34, k * 0.33], sway: t => 0.05 + t * 0.3 }); };

// face: direction the light comes from (towards the yard); there the skirt is green almost to the ground, behind it is dead sticks
function spruce(W, F, { h, r, face, lod = 0, skirt = 0.7, bare = 6, lean = 0, laz = 0, wide = 2.4, top = 1, gaps = 0.1, dry = 0.8 }) {
  const k0 = rr(0.6, 1), tone = [k0 * rr(0.8, 0.98), k0, k0 * rr(0.85, 1.1)], H = h * top, pts = curve(H, lean, laz, lod ? (lod > 1 ? 4 : 7) : 13, lod ? 0.02 : 0.045), grey = rr(0.75, 1.15), moss = rr(0.3, 1);
  const rAt = y => Math.max(0.012, r * (1 - (y / h) ** 0.9 * 0.97)); tube(W, pts, (t, j) => rAt(Math.max(0, pts[j].y)), lod ? (lod > 1 ? 5 : 7) : 11, { flare: lod > 1 ? 0 : 0.9, us: Math.max(1, Math.round(r * 5.5)), vs: 1.1, colf: p => { const m = moss * ss(1.3, 0, p.y), k = grey * lerp(0.8, 1, ss(0, 2, p.y)); return [k * lerp(1, 0.75, m), k * lerp(1, 1.12, m), k * lerp(1, 0.5, m)]; }, sway: t => t * t * 0.06 }); if (!lod && r > 0.08) roots(W, r, 5, [0.7, 0.8, 0.5]);
  const step = lod ? (lod > 1 ? 0.62 : 0.44) : 0.36, w1 = rnd() * 6.28, w2 = rnd() * 6.28, w3 = rr(0.5, 1.4), thin = rr(0, 0.35), lop = rr(0.15, 0.55), dro = rr(-0.22, 0.16); let y = lod > 1 ? 1.5 : 0.7;
  const reach = (a, y) => (1 - lop * (0.5 + 0.5 * Math.cos(a - w1))) * (0.72 + 0.4 * Math.sin(y * w3 + w2 + a) * Math.sin(y * w3 * 2.3 + a * 2 + w1)) * (rnd() < thin ? rr(0.2, 0.55) : rr(0.6, 1.3)); // how far it gets on that side, at that height
  while (y < H - 0.15) {
    const t = y / h, L0 = wide * Math.min(1, (1 - t) * 1.45) ** 0.85 * (t < 0.1 ? 0.85 : 1), n = lod ? (lod > 1 ? 5 : 5) : y > 9 ? 4 : 5 + (rnd() < 0.4), a0 = rnd() * 6.28;
    for (let i = 0; i < n; i++) {
      if (rnd() < gaps) continue; const az = a0 + i / n * 6.28 + rr(-0.35, 0.35), live = y > lerp(bare, skirt, ss(-0.25, 0.75, Math.cos(az - face))) + rr(-0.5, 0.6), o = along(pts, clamp(y + rr(-0.6, 0.6) * step, 0.3, H - 0.1)), L = Math.max(0.22, L0 * reach(az, y)), q = rAt(y) * 0.6; o.x += Math.cos(az) * q; o.z += Math.sin(az) * q;
      if (live) limb(F, o, az, L, lerp(-0.42, 0.55, t ** 0.8) + dro * (1 - t) + rr(-0.32, 0.26), lerp(0.55, 0.15, t) * rr(0.5, 1.6), lod, mul(tone, rr(0.5, 1.3)), lerp(0.22, 0.6, t), 1.1 - t * 0.6);
      else if (lod < 2 && rnd() < dry) { const g = rr(0.75, 1.25); if (!lod || rnd() < 0.5) twig(W, o, az, L * rr(0.2, 0.95), rr(-0.6, 0.12), 0.008 + rAt(y) * 0.03, [g, g, g * 0.95], lod ? 0 : y < 6.5 && rnd() < 0.55 ? 2 : 1); if (rnd() < (lod ? 0.3 : 0.45)) deadCard(F, o, az, L * rr(0.45, 0.8), rr(-0.25, 0.05), rr(0.5, 0.95)); }
    }
    y += step * rr(0.75, 1.25) * (y > 9 && !lod ? 1.7 : 1);
  }
}
function pine(W, F, { h, r, lod = 0, lean = 0, laz = 0 }) {
  const pts = curve(h, lean, laz, lod ? 7 : 14, 0.09), g = rr(0.8, 1.1), y0 = h * rr(0.5, 0.62), k = rr(0.6, 0.85), tone = [k, k, k * 1.1];
  tube(W, pts, (t, j) => Math.max(0.03, r * (1 - Math.max(0, pts[j].y) / h * 0.82)), lod ? 7 : 12, { flare: 0.45, us: Math.max(1, Math.round(r * 5)), vs: 1.25, colf: p => { const o = ss(2.6, h * 0.45, p.y); return [g * lerp(0.75, 1.75, o), g * lerp(0.75, 1.12, o), g * lerp(0.78, 0.72, o)]; }, sway: t => t * t * 0.06 }); if (!lod) roots(W, r, 4, [0.7, 0.75, 0.55]);
  for (let i = 0; i < (lod ? 3 : 8); i++) { const y = rr(2.2, y0); twig(W, along(pts, y), rnd() * 6.28, rr(0.3, 1.5), rr(-0.4, 0.3), 0.02, [0.8, 0.75, 0.7], lod ? 0 : 1, 4); }
  const N = lod ? (lod > 1 ? 10 : 15) : 24; for (let i = 0; i < N; i++) {
    const t = (i + rnd()) / N, y = lerp(y0, h, t), o = along(pts, y), az = rnd() * 6.28, L = rr(1.1, 2.7) * (1 - t * 0.6), e = V(o.x + Math.cos(az) * L, y + L * rr(0.05, 0.55), o.z + Math.sin(az) * L); tube(W, [o, o.clone().lerp(e, 0.5).setY(lerp(o.y, e.y, 0.35)), e], q => 0.05 * (1 - q * 0.7), lod ? 3 : 4, { col: [1.5, 0.95, 0.65], vs: 1, sway: q => 0.1 + q * 0.2 });
    for (let c = 0; c < (lod ? 3 : 4); c++) { const p = o.clone().lerp(e, rr(0.45, 1)), s = rr(0.8, 1.5) * (lod ? 1.1 : 1), b = az + rr(-1.2, 1.2), u = V(Math.cos(b), rr(0, 0.5), Math.sin(b)).normalize(), q = rr(0.6, 1); ribbon(F, [p.clone().addScaledVector(u, -s * 0.35), p.clone().addScaledVector(u, s * 0.65)], [V(0, -s / 2, 0), V(0, s / 2, 0)], pick(AT.pine), { nrm: V(Math.cos(b) * 0.5, 0.8, Math.sin(b) * 0.5), col: () => mul(tone, q), sway: v => 0.2 + v * 0.3 }); }
  }
}
function birch(W, F, { h, r, lod = 0, lean = 0, laz = 0 }) {
  const pts = curve(h, lean, laz, lod ? 7 : 13, 0.13), g = rr(0.85, 1.1), y0 = h * rr(0.25, 0.42), k = rr(0.55, 0.85), tone = [k * 0.95, k, k * 0.85];
  tube(W, pts, (t, j) => Math.max(0.008, r * (1 - Math.max(0, pts[j].y) / h * 0.95)), lod ? 7 : 11, { flare: 0.5, us: Math.max(1, Math.round(r * 5)), vs: 1.2, colf: p => { const q = g * lerp(1, 0.32, Math.max(ss(1.1, 0.1, p.y), ss(h * 0.55, h, p.y) * 0.8)); return [q, q, q * 0.97]; }, sway: t => t * t * 0.12 }); if (!lod) roots(W, r, 4, [0.3, 0.32, 0.25]);
  const N = lod ? 9 : 24; for (let i = 0; i < N; i++) {
    const t = (i + rnd()) / N, y = lerp(y0, h * 0.97, t), o = along(pts, y), az = rnd() * 6.28, L = rr(0.9, 2.4) * (1 - t * 0.55), e = V(o.x + Math.cos(az) * L * 0.8, y + L * rr(0.3, 0.8), o.z + Math.sin(az) * L * 0.8); if (lod < 2) tube(W, [o, o.clone().lerp(e, 0.5).setY(lerp(o.y, e.y, 0.62)), e], q => 0.022 * (1 - q * 0.75), 3, { col: [0.3, 0.25, 0.22], vs: 1, sway: q => 0.1 + q * 0.3 });
    if (!lod) for (let c = 0; c < 4; c++) twig(W, o.clone().lerp(e, rr(0.3, 1)), az + rr(-1.3, 1.3), rr(0.5, 1.5), rr(-1.35, -0.3), 0.0055, [0.28, 0.23, 0.21], y < 8 ? 1 : 0, 3);
    for (let c = 0; c < (lod ? 2 : 3); c++) { const p = o.clone().lerp(e, rr(0.4, 1.05)), s = lod ? rr(1.3, 2.6) : rr(0.6, 1.5), b = rnd() * 6.28, w = V(Math.cos(b), 0, Math.sin(b)).multiplyScalar(s * 0.25), q = rr(0.65, 1.1); ribbon(F, [p, p.clone().add(V(rr(-0.1, 0.1), -s * 0.5, rr(-0.1, 0.1))), p.clone().add(V(rr(-0.2, 0.2), -s, rr(-0.2, 0.2)))], [w.clone().negate(), w], pick(AT.birch), { tall: 1, nrm: V(Math.cos(az) * 0.7, 0.55, Math.sin(az) * 0.7), col: () => mul(tone, q), sway: v => 0.2 + v * 0.8 }); }
  }
}
// a grey standing dead tree, or one whose top something took off
function snag(W, F, { h, r, lean = 0, laz = 0, fresh = 0 }) {
  const pts = curve(h, lean, laz, 12, 0.05), g = rr(0.9, 1.25), c = [g * 1.05, g, g * 0.95]; tube(W, pts, (t, j) => r * (1 - t * 0.42) * (t > 0.99 ? 0.7 : 1), 11, { flare: 0.7, us: 1, vs: 1.6, col: c }); roots(W, r, 5, mul(c, 0.7));
  const tp = pts.at(-1), ring = (a, k, y) => V(tp.x + Math.cos(a) * r * 0.4 * k, tp.y + y, tp.z + Math.sin(a) * r * 0.4 * k); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, L = rr(0.12, 0.75) * (i % 4 ? 0.7 : 1.3) * Math.min(1, h / 3), k = rr(0.7, 1.5); tube(W, [ring(a, 1, -0.1), ring(a, 1.15, L * 0.5), ring(a, k, L)], t => r * 0.26 * (1 - t * 0.92), 4, { col: fresh ? [2, 1.65, 1.1] : c, vs: 2.5, us: 0.3 }); }
  for (let i = 0; i < 11 * Math.min(1, h / 4); i++) { const y = rr(Math.min(1.4, h * 0.6), h * 0.95); twig(W, along(pts, y), rnd() * 6.28, rr(0.25, 1.5) * Math.min(1, h / 4), rr(-0.5, 0.2), 0.018, c, 1, 4); if (rnd() < 0.3 && h > 3) deadCard(F, along(pts, y), rnd() * 6.28, rr(0.6, 1.2), rr(-0.4, 0), 0.8); }
}
function bush(W, F, { h, r, n = 9 }) { for (let i = 0; i < n; i++) { const a = rnd() * 6.28, g = rr(0.5, 0.9); twig(W, V(Math.cos(a) * r, -0.05, Math.sin(a) * r), a + rr(-0.5, 0.5), h * rr(0.6, 1.1), rr(0.85, 1.45), 0.008 + h * 0.002, [g, g * 0.9, g * 0.8], 2, 3); } }
function fern(F, n, L, k) { const a0 = rnd() * 6; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.28 + rr(-0.3, 0.3), l = L * rr(0.7, 1.15), e = rr(0.7, 1.15), p = []; let x = 0, y = 0; for (let j = 0; j < 5; j++) { p.push(V(Math.cos(a) * x, y, Math.sin(a) * x)); x += Math.cos(e - j * 0.42) * l / 4; y += Math.sin(e - j * 0.42) * l / 4; } const s = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(l * 0.1); ribbon(F, p, [s.clone().negate(), s], AT.fern, { nrm: V(Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4), col: t => mul([k * 0.8, k, k * 0.7], 0.55 + t * 0.5), sway: t => t * 0.35 }); } }

// ---------- light, mist and wind for everything out here ----------
const v4 = () => new THREE.Vector4(), air = { dawn: { value: 0 }, t: { value: 0 }, bp: { value: [v4(), v4()] }, bd: { value: [V(0, 0, 1), V(0, 0, 1)] }, bc: { value: [V(), V()] } };
const AIR = /* glsl */`
uniform float uDawn,uTime; uniform vec4 uBP[2]; uniform vec3 uBD[2],uBC[2]; const vec3 MOON=vec3(${MOON.toArray().map(x => x.toFixed(4))});
float aH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float aN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(aH(i),aH(i+vec2(1,0)),f.x),mix(aH(i+vec2(0,1)),aH(i+vec2(1,1)),f.x),f.y);}
const float DAY=2.6,NIGHT=.24;
float aOut(vec2 p){return length(max(max(-p,p-vec2(13.,10.)),vec2(0.)));}
vec3 aMist(vec3 d){ // colour of thick air in direction d
  float m=max(dot(normalize(d*vec3(1.,.6,1.)),MOON),0.),e=max(dot(normalize(d),normalize(vec3(1.,.04,.25))),0.);
  vec3 n=vec3(.0043,.0055,.0073)*(.5+1.*m*m+2.4*pow(m,7.))*mix(1.12,.5,smoothstep(.02,.5,d.y))*NIGHT,q=(vec3(.375,.415,.465)*(.84+.24*e)+vec3(.085,.04,.045)*pow(e,4.)*exp(-pow(max(normalize(d).y-.1,0.)*9.,2.)))*DAY;
  return mix(n,q,uDawn);
}
vec3 aGlow(vec3 q,vec3 d,float s){ // white light spread in the mist: a wide soft swell, no edge of a cone, gone before it could be followed back
  if(uBC[0].b+uBC[1].b<1e-3) return vec3(0.); vec3 o=vec3(0.); s=min(s,19.);
  const float B[7]=float[7](0.,2.,4.5,7.5,11.,15.5,21.);
  for(int k=0;k<6;k++){ float w=min(s,B[k+1])-B[k]; if(w<=0.) break; vec3 p=q+d*(B[k]+B[k+1])*.5; float o1=aOut(p.xz),lo=aN(p.xz*.21+3.),n=aN(p.xz*.42+vec2(uTime*.07,p.y*.22))*.55+aN(p.xz*1.25+vec2(p.y*.3,uTime*.11))*.33+aN(p.xz*.15-uTime*.03)*.32;
    float f=w*.315*smoothstep(19.5,12.,o1)*(.015+.985*smoothstep(4.6,11.,o1))*(.4+1.3*exp(-max(p.y+.1,0.)/(.5+1.9*lo))+.45*smoothstep(2.,7.,p.y))*(.12+3.6*pow(n,2.9));
    for(int i=0;i<2;i++){ vec3 v=p-uBP[i].xyz; float a=dot(v,uBD[i]),r=length(v-a*uBD[i])/(uBP[i].w*max(a,0.)+1.5); o+=uBC[i]*f*(exp(-r*r)+.12*exp(-r*r*.13)); } }
  o*=.2*(1.-uDawn); return o/(1.+.1*o.b); // levels off, so no spot stands out as the source
}
vec3 aFog(vec3 c0,vec3 p,vec3 c,float thick){ // seen from c, what the air does to colour c0 at p; the room itself is left alone
  vec3 r=p-c;float l=length(r);vec3 d=r/l,iv=1./(d+vec3(1e-5)),a=(vec3(0.,-3.,0.)-c)*iv,b=(vec3(13.,5.,10.)-c)*iv,h=max(a,b);float x=min(h.x,min(h.y,h.z)),s=max(l-max(x,0.),0.);vec3 q=c+d*(l-s);
  float dy=p.y-q.y,H=1.35,g=exp(-(q.y+.6)/H),k=abs(dy)<.02?g:g*(1.-exp(-dy/H))*H/dy;k=min(k,3.);
  float w=.55+1.5*aN(p.xz*.13+vec2(uTime*.018,0.))*aN(p.xz*.05-vec2(0.,uTime*.01)+7.);
  float f=1.-exp(-s*mix(1.,s/(s+10.),uDawn)*(.0135+.03*k*w)*thick*mix(1.,.95,uDawn));if(thick<1.1)f=max(f,smoothstep(16.,mix(80.,58.,uDawn),l)*.97);return mix(c0,aMist(d)*(.8+.4*w*exp(-max(p.y,0.)*.4)),f)+aGlow(q,d,s);
}
float aMoon(vec3 p){ // moonlight that comes past the house, down the lake and through holes in the canopy
  vec3 iv=1./MOON,a=(vec3(-.6,-1.,-.6)-p)*iv,b=(vec3(13.6,4.2,10.6)-p)*iv,lo=min(a,b),hi=max(a,b);float t0=max(lo.x,max(lo.y,lo.z)),t1=min(hi.x,min(hi.y,hi.z)),h=t1>max(t0,.05)?0.:1.;
  vec2 q=p.xz-MOON.xz/MOON.y*(p.y-9.);float c=dot(p.xz-vec2(0.,9.),vec2(-.795,-.607)),lane=1.-smoothstep(3.,9.,abs(c+2.)-3.);
  float n=aN(q*.33)*.62+aN(q*1.15+3.)*.38;return h*mix(.03+.8*smoothstep(.52,.72,n),1.,max(lane*step(0.,p.z-p.x*.2),smoothstep(9.,16.,p.y)*.8));
}
`;
const share = u => Object.assign(u, { uDawn: air.dawn, uTime: air.t, uBP: air.bp, uBD: air.bd, uBC: air.bc });
// LEAF cards, WOOD, GROUND, PLAIN (scans). Lambert on purpose: matte, and far cheaper than the indoor materials.
function wild(m, kind, tag = '', extra) {
  m.defines = { ...m.defines, [kind]: '' }; m.userData.sways = kind === 'LEAF' || kind === 'WOOD'; m.customProgramCacheKey = () => 'wild' + kind + tag; const C = THREE.ShaderChunk;
  m.onBeforeCompile = s => {
    share(s.uniforms); if (kind === 'GROUND') { s.uniforms.tTurf = { value: T.turf_d }; s.uniforms.tTurfN = { value: T.turf_n }; }
    s.vertexShader = `varying vec3 vW;uniform float uTime;\n#ifndef PLAIN\nattribute vec4 tint;varying vec3 vTint;\n#endif\n#ifdef STAR\nattribute vec4 rect;attribute vec3 hue;\n#endif\n` + s.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef STAR\n vMapUv=rect.xy+uv*(rect.zw-rect.xy);vNormalMapUv=vMapUv;\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifndef PLAIN
 vTint=tint.rgb*2.;
 #ifdef STAR
 vTint*=hue; vec3 o0=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
 #else
 vec3 o0=position;
 #endif
 float g=.55+.45*sin(uTime*.23+o0.x*.11+o0.z*.07); transformed.x+=tint.a*g*(sin(uTime*.8+o0.x*.35+o0.y*.2)*.05+sin(uTime*2.1+o0.z*1.7+o0.x*2.3)*.014); transformed.z+=tint.a*g*(cos(uTime*.67+o0.z*.35)*.04+sin(uTime*1.9+o0.x*1.9)*.012); transformed.y+=tint.a*g*sin(uTime*1.1+o0.x*.8+o0.z*.6)*.02;
#endif
#ifdef USE_INSTANCING
 vW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
#else
 vW=(modelMatrix*vec4(transformed,1.)).xyz;
#endif`);
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
 if(all(greaterThan(cameraPosition,vec3(0.,-1.,0.)))&&all(lessThan(cameraPosition,vec3(13.,4.,10.)))){ vec3 e=normalize(vW-cameraPosition),i=1./(e+vec3(1e-5)),h=max((vec3(0.,-3.,0.)-cameraPosition)*i,(vec3(13.,5.,10.)-cameraPosition)*i); vec3 g=cameraPosition+e*min(h.x,min(h.y,h.z)); float u=g.x+g.z;
  gl_Position.xy+=gl_Position.w*.0022*vec2(sin(u*17.+sin(g.y*9.)*1.6)+.6*sin(g.y*27.+u*5.),sin(g.y*15.+u*8.)+.5*sin(u*31.)); }`);
    const LF = C.lights_fragment_begin.replaceAll('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=aMoon(vW)' + (kind === 'WOOD' ? '*.4;' : ';'))
      .replaceAll('getSpotLightInfo( spotLight, geometryPosition, directLight );', `getSpotLightInfo( spotLight, geometryPosition, directLight );
 if(spotLight.decay>0.) directLight.color*=.6; else { vec3 aL=geometryPosition-spotLight.position; float ax=dot(aL,-spotLight.direction),rr=length(aL+ax*spotLight.direction)/(max(ax,.1)*tan(acos(spotLight.coneCos))+.4); directLight.color=spotLight.color*exp(-rr*rr*1.5)*aBeam*(1.-uDawn)+dot(spotLight.color,vec3(.33))*vec3(.12,.105,.11)*uDawn; directLight.visible=true; }`);
    s.fragmentShader = 'varying vec3 vW;\n#ifndef PLAIN\nvarying vec3 vTint;\n#endif\n' + AIR + 'float aBeam,aOpen=1.,aSoft=0.;\n' + (kind === 'GROUND' ? 'uniform sampler2D tTurf,tTurfN;float gTurf,gPud=0.;\n' : '') + s.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>', kind === 'LEAF' ? C.lights_lambert_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'float back=saturate(-dot(geometryNormal,directLight.direction)),into=saturate(dot(-geometryViewDir,directLight.direction)); vec3 irradiance=(dotNL*.9+.04+back*.07+.12*pow(into,5.))*directLight.color*mix(aOpen,1.,.25);') : '#include <lights_lambert_pars_fragment>')
      .replace('#include <map_fragment>', kind === 'GROUND' ? `
 { float o=aOut(vW.xz),n=aN(vW.xz*.9)*.6+aN(vW.xz*2.7)*.4; gTurf=1.-smoothstep(4.6,7.6,o+(n-.5)*3.2); float pth=vTint.r*.5; vec2 u=vW.xz;
   vec3 f=mix(texture2D(map,u/3.1).rgb,texture2D(map,vec2(u.y,-u.x)/4.3+.37).rgb,smoothstep(.35,.65,aN(u*.45+9.))),g=mix(texture2D(tTurf,u/2.3).rgb,texture2D(tTurf,vec2(-u.y,u.x)/3.3+.2).rgb,smoothstep(.35,.65,aN(u*.6+4.)));
   f*=mix(vec3(.55,.5,.38),vec3(.42,.62,.26),smoothstep(.35,.7,aN(u*.5+2.)*.7+aN(u*1.9)*.3)); g*=vec3(.82,1.02,.86); vec3 c=mix(f,g,gTurf); c=mix(c,vec3(.085,.068,.048)*(.6+.9*n),pth*.8); c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,.6)*vec3(.88,.92,.9);
   float w1=aN(u*.62+21.)*.7+aN(u*2.9)*.3,w2=aN(u*.41+57.)*.62+aN(u*1.7+3.)*.38,fine=aN(u*23.)*.6+aN(u*61.)*.4;
   c=mix(c,vec3(.034,.05,.017)*(.45+1.1*fine),smoothstep(.56,.66,w1)*.85);                                   // moss
   float tr=smoothstep(.55,.7,w2)*(1.-smoothstep(5.,8.,o)); c=mix(c,vec3(.062,.052,.034)*(.4+1.2*fine),tr*.75); // trodden down to wet earth and flat straw
   gPud=smoothstep(.715,.75,w2+.05*aN(u*4.+9.)+pth*.05)*(1.-smoothstep(5.,7.5,o))*smoothstep(.5,1.2,o); c=mix(c,vec3(.012,.011,.009),gPud*.9);
   for(int k=0;k<2;k++){ vec2 g=u*(k==0?9.5:14.)+float(k)*17.3,id=floor(g),q=fract(g)-.5; float h=aH(id+3.7),an=h*40.; q-=(vec2(aH(id+1.3),aH(id+8.1))-.5)*.5; q=mat2(cos(an),-sin(an),sin(an),cos(an))*q; float lf=step(.8,h)*smoothstep(.02,-.01,length(q*vec2(1.,1.9))-.19)*(.4+.6*step(.4,aN(u*.7+40.)));
     c=mix(c,mix(vec3(.15,.1,.03),vec3(.07,.04,.02),aH(id+5.5)),lf*.9*(1.-gPud*.5)); }
   diffuseColor.rgb*=c*(.45+.8*aN(u*.27+11.)); }` : kind === 'LEAF' ? `
 { vec2 e=vMapUv*2048.; float fw=length(fwidth(e)); aSoft=smoothstep(1.,5.,fw); vec4 c=texture2D(map,vMapUv,.6+.5*aSoft); c.a*=1.+.12*log2(max(1.,fw)); if(vMapUv.y>.12) c.a*=mix(1.,smoothstep(.2,.62,aN(vMapUv*vec2(70.,64.)+vW.y*.9)*.6+aN(vMapUv*vec2(170.,150.)+vW.x)*.4)*1.25,aSoft); c.rgb=mix(vec3(dot(c.rgb,vec3(.3,.6,.1))),c.rgb,.62)*vec3(.84,.88,.92); diffuseColor*=c; }` : '#include <map_fragment>')
      .replace('#include <alphatest_fragment>', kind === 'LEAF' ? 'if(diffuseColor.a<mix(mix(.3,.07,aSoft),mix(.8,.96,aSoft),fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(floor(uTime*61.),64.),vec2(.06711056,.00583715)))))) discard; diffuseColor.a=1.;' : kind === 'WOOD' ? '{ float e=abs(dot(normalize(vNormal),normalize(vViewPosition))),w=.5*smoothstep(5.,26.,length(vViewPosition)); if(e<w*fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(floor(uTime*61.),64.),vec2(.06711056,.00583715))))) discard; }\n#include <alphatest_fragment>' : '#include <alphatest_fragment>') // needle edges are dithered, the frame history turns that into softness
      .replace('#include <color_fragment>', kind === 'GROUND' || kind === 'PLAIN' ? '' : 'diffuseColor.rgb*=vTint;')
      .replace('#include <normal_fragment_begin>', C.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', kind === 'LEAF' ? '1.0' : 'gl_FrontFacing ? 1.0 : - 1.0'))
      .replace('#include <normal_fragment_maps>', kind === 'LEAF' ? 'vec3 mapN=texture2D(normalMap,vNormalMapUv,.6).xyz; aOpen=mapN.b; mapN.xy=(mapN.xy*2.-1.)*.9; mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy))); normal=normalize(tbn*mapN);' : kind === 'GROUND' ? 'vec3 mapN=mix(texture2D(normalMap,vW.xz/3.1).xyz,texture2D(tTurfN,vW.xz/2.3).xyz,gTurf)*2.-1.; normal=normalize(tbn*vec3(mapN.xy*1.3*(1.-gPud),mapN.z));' : '#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_begin>', 'aBeam=(1.-smoothstep(7.,13.5,aOut(vW.xz)))*'+(kind==='LEAF'?'.035':kind==='WOOD'?'.008':'.3')+';\n' + (extra || '') + LF)
      .replace('#include <opaque_fragment>', `{ float o=aOut(vW.xz),k=mix(1.,.14,smoothstep(5.,12.,o)*(1.-.5*smoothstep(3.,14.,vW.y)))*aOpen; reflectedLight.indirectDiffuse*=mix(k*.8,.12+.6*k,uDawn); vec3 lit=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse; float lu=dot(lit,vec3(.25,.65,.1)); lit=mix(lu*vec3(.92,1.,1.1)*.42,lit,max(uDawn,smoothstep(.012,.09,lu))); lit*=mix(1.,3.4,uDawn);` + (kind === 'GROUND' || tag === 'STAR' ? DEW : '') + ` outgoingLight=aFog(lit,vW,cameraPosition,1.); }
#include <opaque_fragment>`);
  };
  return m;
}
const DEW = `{ vec3 dv=normalize(cameraPosition-vW); float gr=1.-max(dv.y,0.); vec3 am=aMist(vec3(-dv.x,.25,-dv.z));
#ifdef GROUND
 lit+=am*gr*gr*(.012+.05*aN(vW.xz*7.)*aN(vW.xz*1.3))*uDawn*(1.-gPud); float fr=.03+.97*pow(gr,5.); lit=mix(lit,am*(fr*.45+.015)*(.35+1.1*aN(vec2(atan(dv.x,dv.z)*9.,vW.y))),gPud);
#else
 lit+=am*gr*(.02+.05*smoothstep(.2,.9,vTint.g))*uDawn;
#endif
}`;
const lam = (d, n, kind, o = {}, tag) => { const m = new THREE.MeshLambertMaterial({ map: d, normalMap: n, ...o }); m.name = 'wild ' + kind; return wild(m, kind, tag); };

export function buildLand(scene, M) {
  seed = 20260829; const land = new THREE.Group(); land.name = 'land'; const chunks = [];
  const MAT = { leaf: lam(T.foliage_d, T.foliage_n, 'LEAF', { alphaTest: 0.42, side: THREE.DoubleSide }), spruce: lam(T.spruce_d, T.spruce_n, 'WOOD', { color: 0xd8d0c8 }), pine: lam(T.pine_d, T.pine_n, 'WOOD'), birch: lam(T.birch_d, T.birch_n, 'WOOD', { color: 0xd4d6d2 }) };
  const add = (g, m, o = {}) => { const q = new THREE.Mesh(g, m); Object.assign(q, { renderOrder: 5, receiveShadow: true, ...o }); land.add(q); if (!q.castShadow) chunks.push(q); return q; };

  // ground: rings round the house, close together where it is near
  {
    const G = new Geo(), N = 138, ring = [0, 0.7, 1.4, 2.1, 2.8, 3.5, 4.3, 5.1, 5.9, 6.7, 7.5, 8.4, 9.3, 10.3, 11.4, 12.6, 14, 15.6, 17.4, 19.5, 22, 25, 28.5, 33, 39, 47, 58, 72, 92], per = 46;
    for (const o of ring) for (let i = 0; i <= N; i++) {
      const s = (i % N) / N * per; let x, z, nx = 0, nz = 0; if (s < 13) { x = s; z = 0; nz = -1; } else if (s < 23) { x = 13; z = s - 13; nx = 1; } else if (s < 36) { x = 36 - s; z = 10; nz = 1; } else { x = 0; z = 46 - s; nx = -1; }
      const cx = x < 6.5 ? 0 : 13, cz = z < 5 ? 0 : 10, dc = nx ? Math.abs(z - cz) : Math.abs(x - cx), a = clamp(1 - dc / 3) * PI / 4, ux = cx ? 1 : -1, uz = cz ? 1 : -1; if (a) [nx, nz] = nx ? [nx * Math.cos(a), uz * Math.sin(a)] : [ux * Math.sin(a), nz * Math.cos(a)];
      x += nx * o; z += nz * o; const e = 0.25; G.v(x, hgt(x, z), z, hgt(x - e, z) - hgt(x + e, z), 2 * e, hgt(x, z - e) - hgt(x, z + e), x, z, ss(0.7, 0.1, pathD(x, z)) * 0.9 + ss(0.4, -1, gapD(x, z)) * 0.5, 0, 0, 0);
    }
    for (let a = 0; a < ring.length - 1; a++) for (let i = 0; i < N; i++) { const k = a * (N + 1) + i, q = k + N + 1; G.i.push(k, k + 1, q, k + 1, q + 1, q); }
    add(G.build(), lam(T.floor_d, T.floor_n, 'GROUND', { side: THREE.DoubleSide }), { name: 'ground' });
  }

  // ---------- trees ----------
  const SEC = 12, sect = (x, z) => Math.floor(((Math.atan2(z - 5, x - 6.5) / (2 * PI) + 1) % 1) * SEC), bins = new Map();
  const bin = (kind, x, z, ring) => { const k = kind + sect(x, z) + '_' + ring; let g = bins.get(k); if (!g) { g = new Geo(); g.kind = kind; g.ring = ring; bins.set(k, g); } return g; };
  const taken = [], clear = (x, z, r) => taken.every(t => Math.hypot(t[0] - x, t[1] - z) > r + t[2]);
  const plant = (type, x, z, o) => { const d = od(x, z), ring = d < 10.5 ? 0 : d < 25 ? 1 : 2, W = bin(type === 'pine' || type === 'birch' ? type : 'spruce', x, z, ring), F = bin('leaf', x, z, ring), Z = bin('spruce', x, z, 3), kz = Z.at, kw = W.at, kf = F.at, face = Math.atan2(clamp(z, 0, 10) - z, clamp(x, 0, 13) - x); ({ spruce, pine, birch, snag, bush })[type]((W.fine = Z, W), F, { face, laz: rnd() * 6.28, ...o }); W.fine = null; const y = hgt(x, z); shift(Z, kz, x, y, z); // twigs lie apart: too thin to be worth a shadow
    shift(W, kw, x, y, z); shift(F, kf, x, y, z); taken.push([x, z, o.r]); };
  // the ones that matter, placed by hand
  plant('snag', 17.8, -8.6, { h: 4.6, r: 0.19, lean: 0.12, laz: 2.4, fresh: 1 });   // broken off, pale wood: beside the way it came
  plant('spruce', 14.4, -8.2, { h: 19, r: 0.21, lean: 0.2, laz: 3.9, bare: 5, skirt: 2 }); // pushed aside
  // No two windows look out on the same trees: [kind, x, z, height, radius, lean, towards, more]
  const old = { skirt: 7, bare: 9, dry: 1, wide: 2.2 }, green = { skirt: 1.6, bare: 4.5, gaps: 0.3 }, near = [
    // bedroom north: the tree without a top, a leaning birch pair, a pine behind
    ['spruce', 1.1, -7.7, 15, 0.23, 0.02, 1, { top: 0.46, skirt: 3.4, bare: 5, dry: 1, wide: 2.1, gaps: 0.25 }], ['birch', 3.2, -7.2, 13, 0.085, 0.13, 0.6], ['birch', 3.45, -7.5, 11, 0.06, 0.05, 5.6], ['pine', 0, -9.9, 20, 0.24, 0.02, 2], ['spruce', -0.9, -6.9, 2.7, 0.045, 0.03, 0, { skirt: 0.3, bare: 0.8, wide: 0.9, gaps: 0.3 }],
    // bathroom: dead grey spruce, thin birch
    ['spruce', 5.3, -8.3, 13, 0.12, 0.05, 3.6, { skirt: 99, bare: 99, dry: 1, wide: 1.7 }], ['birch', 7.4, -7.6, 9, 0.05, 0.16, 3.4], ['spruce', 6.3, -10.2, 20, 0.2, 0.01, 0, old],
    // spare room: a thick pine to one side, a green spruce well back, bushes
    ['pine', 9.5, -7.1, 21, 0.27, 0.04, 0.4], ['spruce', 11.9, -9.3, 17, 0.17, 0.03, 2, green], ['bush', 11.5, -6.3, 2.3, 0.12], ['bush', 10.4, -8.4, 1.7, 0.1], ['birch', 12.7, -7.4, 7, 0.035, 0.2, 2.2],
    // living room south, west one: an old spruce with nothing but dead limbs low down, rowan stems
    ['spruce', 0.9, 16.6, 21, 0.23, 0.03, 5, old], ['bush', 2.9, 16.1, 3.1, 0.1], ['birch', 2.4, 18.4, 14, 0.09, 0.05, 1], ['spruce', -0.7, 17.7, 5.5, 0.08, 0.05, 3, { skirt: 0.4, bare: 1.4, wide: 1.4, gaps: 0.35 }],
    // the east one: birches in a clump, a pine
    ['birch', 5.6, 16.3, 14, 0.11, 0.09, 0.3], ['birch', 5.85, 16.6, 12, 0.08, 0.04, 2.4], ['birch', 5.4, 16.7, 10, 0.05, 0.17, 3.6], ['pine', 4.1, 18.9, 22, 0.25, 0.02, 1],
    // kitchen: a leaning dead one, a green one to the right, a pine far left
    ['spruce', 11.6, 17.1, 18, 0.18, 0.02, 4, green], ['spruce', 9.3, 17.9, 12, 0.1, 0.24, 3.3, { skirt: 99, bare: 99, dry: 1, wide: 1.4, gaps: 0.35 }], ['bush', 10.3, 16.5, 2.1, 0.12], ['pine', 7.1, 19.2, 20, 0.22, 0.03, 0],
    // bedroom west, towards the sauna: one pine, a thin birch
    ['pine', -7.3, 0.2, 20, 0.22, 0.05, 1.7], ['birch', -6.7, -0.9, 10, 0.055, 0.12, 2], ['bush', -7.1, 2.1, 1.6, 0.1],
    // living room west
    ['birch', -6.6, 6.9, 13, 0.1, 0.07, 4.4], ['spruce', -8.9, 5.9, 16, 0.15, 0.04, 2.6, { skirt: 99, bare: 99, dry: 1, wide: 1.9 }],
    // back door
    ['pine', 19.8, 9.2, 21, 0.24, 0.03, 0], ['spruce', 19.4, 4.4, 17, 0.17, 0.05, 1.2, old], ['bush', 18.7, 10, 2, 0.1], ['spruce', 21.1, 10.6, 6, 0.09, 0.03, 2, { skirt: 0.3, bare: 1.6, wide: 1.5, gaps: 0.3 }]];
  for (const [t, x, z, h, r, lean = 0, laz = 0, more] of near) if (free(x, z, -0.35)) plant(t, x, z, { h, r, lean, laz, ...more }); else console.warn('no room for', t, x, z);
  plant('snag', -8.6, 12.7, { h: 1.72, r: 0.15 });                                  // about as tall as somebody
  plant('snag', 22.6, 9.4, { h: 2.05, r: 0.17, lean: 0.03 });
  for (const [t, x, z, h, r, lean, laz] of [['birch', -4.4, 16.6, 15, 0.13, 0.07, 2.2], ['birch', -3.9, 17.1, 13, 0.1, 0.1, 5.4], ['birch', 8.2, 17.4, 16, 0.14, 0.04, 1], ['birch', -8.4, -1.9, 14, 0.12, 0.05, 3], ['birch', 20.4, 3.8, 15, 0.13, 0.06, 0], ['pine', 3.6, 17.6, 19, 0.2, 0.03, 4], ['pine', -9.8, 7.4, 20, 0.23, 0.03, 2]]) plant(t, x, z, { h, r, lean, laz });
  const tree = (x, z, d, lod) => {
    const u = rnd(), lean = rnd() < 0.12 ? rr(0.08, 0.22) : rr(0, 0.045);
    const nr = d < 10.5 ? 0.1 : 0; if (u < 0.1 + nr) plant('birch', x, z, { h: rr(10, 18), r: rr(0.06, 0.14), lod, lean: lean * 1.4 });
    else if (u < 0.19 + nr * 2.2) plant('pine', x, z, { h: rr(15, 23), r: rr(0.13, 0.26), lod, lean });
    else if (u < 0.24 + nr * 2.4 && lod < 2) plant('snag', x, z, { h: rr(2.5, 11), r: rr(0.08, 0.16), lean: lean * 2 });
    else if (u < 0.56 + nr) { const h = rr(1.4, 7); plant('spruce', x, z, { h, r: 0.02 + h * 0.013, lod: Math.max(lod, h < 3 ? 1 : 0), skirt: 0.2, bare: rr(0.3, 1.8), wide: 0.35 + h * 0.21, lean, gaps: rr(0.05, 0.4) }); }
    else { const h = rr(11, 24); plant('spruce', x, z, { h, r: h * rr(0.0085, 0.0125), lod, skirt: d < 10.5 ? pick([0.9, 3.5, 5, 7, 99]) : rr(3, 8), bare: rr(6, 11), dry: rr(0.6, 1), wide: rr(1.7, 2.9), lean, gaps: rr(0.05, 0.3) }); }
  };
  for (let i = 0, n = 0; i < 4000 && n < 92; i++) { const x = rr(-14, 27), z = rr(-14, 24), d = od(x, z); if (d < edge(x, z) || d > 13 || !free(x, z, 0.2) || !clear(x, z, rnd() < 0.25 ? 0.35 : rr(0.8, 1.7))) continue; n++; tree(x, z, d, d > 10.5 ? 1 : 0); }
  for (let i = 0, n = 0; i < 5000 && n < 250; i++) { const x = rr(-27, 40), z = rr(-27, 37), d = od(x, z); if (d < 12.5 || d > 26 || !free(x, z, 0.4) || !clear(x, z, rnd() < 0.2 ? 0.4 : rr(0.9, 1.9))) continue; n++; tree(x, z, d, d > 20 ? 2 : 1); }
  for (let i = 0, n = 0; i < 6000 && n < 330; i++) { const a = rnd() * 6.283, r = 30 + rnd() ** 0.8 * 42, x = 6.5 + Math.cos(a) * r, z = 5 + Math.sin(a) * r; if (od(x, z) < 26 || !free(x, z, 0.3) || !clear(x, z, 1.1)) continue; n++; tree(x, z, 50, 2); }
  for (let i = 0; i < 90; i++) { const c = rr(-60, 60), a = 118 + Math.cos(c * 0.05) * 16 + rr(-7, 7), x = LAKE.x + LAKE.dx * a - LAKE.dz * c, z = LAKE.z + LAKE.dz * a + LAKE.dx * c, F = bin('leaf', x, z, 2), W = bin('spruce', x, z, 2), k = F.at, w = W.at; spruce(W, F, { h: rr(9, 19), r: 0.2, face: 0, lod: 2, skirt: 0.4, bare: 1, wide: 3 }); shift(F, k, x, LAKE.y + 0.4, z); shift(W, w, x, LAKE.y + 0.4, z); } // the far shore

  // ---------- floor of the forest ----------
  const wood = (x, z) => bin('spruce', x, z, 0), leaf = (x, z) => bin('leaf', x, z, od(x, z) < 11 ? 0 : 1), on = (G, x, z, f, dy = 0) => { const k = G.at; f(G); shift(G, k, x, hgt(x, z) + dy, z); };
  const scatter = (N, lo, m, f) => { for (let i = 0, n = 0; i < N * 12 && n < N; i++) { const x = rr(-14, 27), z = rr(-14, 24), d = od(x, z); if (d < lo || d > 14 || !free(x, z, m)) continue; n++; f(x, z); } };
  scatter(74, 5.8, -0.7, (x, z) => on(leaf(x, z), x, z, G => fern(G, 6 + Math.floor(rnd() * 5), rr(0.32, 0.6), rr(0.35, 0.75))));
  scatter(95, 5.4, -0.6, (x, z) => { const g = rr(0.6, 1.2); on(wood(x, z), x, z, G => twig(G, V(0, rr(0.03, 0.12), 0), rnd() * 6.28, rr(0.6, 2.6), rr(-0.02, 0.22), rr(0.012, 0.035), [g, g, g], 1, 4)); });
  for (let i = 0, n = 0; i < 600 && n < 46; i++) { const x = rr(-6, 19), z = rr(-6, 16), d = od(x, z); if (d < 1.3 || d > 6 || pathD(x, z) < 0.3) continue; n++; const g = rr(0.45, 1); on(wood(x, z), x, z, G => twig(G, V(0, rr(0.015, 0.04), 0), rnd() * 6.28, rr(0.35, 1.5), rr(-0.02, 0.1), rr(0.005, 0.015), [g, g, g], 1, 3)); if (n % 5 === 0) on(leaf(x, z), x, z, G => limb(G, V(0, 0.06, 0), rnd() * 6.28, rr(0.4, 0.8), 0.03, 0.05, 1, [0.6, 0.66, 0.6], 0.8, 0.1)); } // blown down
  scatter(130, 6.4, -0.5, (x, z) => on(leaf(x, z), x, z, G => deadCard(G, V(), rnd() * 6.28, rr(0.8, 2.2), rr(-0.05, 0.9), rr(0.4, 0.9)), 0.1)); // brash and dead undergrowth
  for (let i = 0; i < 9; i++) { const s = (i - 1) * 1.1, x = GAP.x + GAP.dx * s - GAP.dz * rr(-1.6, 1.6), z = GAP.z + GAP.dz * s + GAP.dx * rr(-1.6, 1.6); if (od(x, z) < 5) continue; on(leaf(x, z), x, z, G => limb(G, V(0, 0.12, 0), rnd() * 6.28, rr(1, 2.2), 0.02, 0.05, 0, [0.6, 0.72, 0.6], 0.7, 0.2)); on(wood(x, z), x, z, G => twig(G, V(0, 0.1, 0), rnd() * 6.28, rr(1, 2.4), 0.05, 0.03, [1.7, 1.45, 1.05], 1, 5)); } // torn branches in the gap
  for (const g of bins.values()) { const { kind, ring } = g; if (g.at) add(g.build(), MAT[kind], { name: 'trees ' + kind + ring, castShadow: ring === 0 && kind !== 'leaf', receiveShadow: ring === 0 }); }

  // low growth: three crossed cards each, one draw per direction
  {
    const S = new Geo(); for (let k = 0; k < 3; k++) { const a = k / 3 * PI, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, b = 0.12 * (k - 1), o = S.at; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) S.v(c * (u * 2 - 1) - s * b, v, s * (u * 2 - 1) + c * b, c * (u * 2 - 1) * 0.5, 1, s * (u * 2 - 1) * 0.5, u, v, 0.45 + 0.55 * v, 0.45 + 0.55 * v, 0.45 + 0.55 * v, v * v * 0.5); S.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const base = S.build(), mat = lam(T.foliage_d, T.foliage_n, 'LEAF', { alphaTest: 0.36, side: THREE.DoubleSide }, 'STAR'); mat.defines.STAR = ''; const L = Array.from({ length: SEC }, () => []), Q = new THREE.Quaternion(), up = V(0, 1, 0);
    const grow = (x, z, uv, w, h, c) => { L[sect(x, z)].push({ m: new THREE.Matrix4().compose(V(x, hgt(x, z) - 0.025, z), Q.setFromAxisAngle(up, rnd() * 6.28), V(w, h, w)), uv, c }); };
    for (let i = 0; i < 7800; i++) { const x = rr(-9, 22), z = rr(-9, 19), d = od(x, z), p = pathD(x, z); if (d < 0.35 || rnd() < ss(4.8, 8, d) || p < 0.35 || (d < 2.4 && rnd() < 0.5) || (x < 0 && z > 4 && z < 5.8 && d < 1.7) || (x > 13 && z > 5.8 && z < 7.6 && d < 1.6)) continue; const h = rr(0.1, 0.33) * (0.75 + 0.6 * Math.sin(x * 0.9 + z * 0.4) ** 2) * (d < 0.8 ? 1.3 : 1), k = rr(0.6, 1.35); grow(x, z, AT.grass, h * rr(2.2, 3.4), h, [k, k, k * 0.9]); }
    for (let i = 0; i < 5200; i++) { const x = rr(-5, 18), z = rr(-5, 15), d = od(x, z), p = pathD(x, z), q = Math.sin(x * 1.7 + 1) * Math.sin(z * 1.9 + x * 0.4) + Math.sin(x * 4.1) * Math.sin(z * 3.7) * 0.5; if (d < 0.3 || d > 4.6 || p < 0.7 || q + rnd() * 0.7 < 0.62 || (x < 0 && z > 3.6 && z < 6.2) || (x > 13 && z > 5.4 && z < 8)) continue; const h = rr(0.3, 0.62), k = rr(0.4, 1.1); grow(x, z, AT.grass, h * rr(1, 1.9), h, [k, k * 0.95, k * 0.78]); }
    for (let i = 0; i < 6000; i++) { const x = rr(-19, 32), z = rr(-19, 29), d = od(x, z); if (d < 4.9 + rnd() * 3 || d > 19 || !free(x, z, -0.75) || Math.sin(x * 0.8 + 2) * Math.sin(z * 0.7) + rnd() * 1.3 < 0.25) continue; const q = Math.sin(x * 0.31 + z * 0.5) + rr(-0.6, 0.6) > 0.1, h = q ? rr(0.2, 0.42) : rr(0.12, 0.24), k = rr(0.35, 0.85); grow(x, z, q ? AT.blue : AT.ling, h * rr(1.7, 2.5), h, q ? [k * 0.75, k * 0.85, k * 0.8] : [k * 0.85, k, k * 0.9]); }
    for (const l of L) { if (!l.length) continue; const g = base.clone(), I = new THREE.InstancedMesh(g, mat, l.length), rc = new Float32Array(l.length * 4), hu = new Float32Array(l.length * 3); l.forEach((o, i) => { I.setMatrixAt(i, o.m); rc.set(o.uv, i * 4); hu.set(o.c, i * 3); }); g.setAttribute('rect', new THREE.InstancedBufferAttribute(rc, 4)); g.setAttribute('hue', new THREE.InstancedBufferAttribute(hu, 3)); I.computeBoundingSphere(); I.receiveShadow = true; I.renderOrder = 5; I.name = 'low growth'; land.add(I); chunks.push(I); }
  }

  // granite, a stump, a rotting trunk
  {
    const plain = (src, tint, mossy) => { const s = src.material, m = new THREE.MeshLambertMaterial({ map: s.map, normalMap: s.normalMap, color: tint }); m.name = 'wild ' + src.name; return wild(m, 'PLAIN', mossy, `{ vec3 wn=inverseTransformDirection(normal,viewMatrix); float q=smoothstep(${mossy.toFixed(2)},${(mossy + 0.35).toFixed(2)},wn.y+(aN(vW.xz*3.)+aN(vW.xz*11.)*.5-.75)*.7); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.075,.018)*(.5+aN(vW.xz*37.+vW.y*31.)),q); material.diffuseColor=diffuseColor.rgb; }\n`); };
    const get = k => { const a = []; T[k].traverse(o => o.isMesh && a.push(o)); return a; }, place = (src, mat, x, z, s, ry, dy = 0, tilt = 0) => { const q = add(src.geometry, mat, { name: 'forest ' + src.name }); q.position.set(x, hgt(x, z) + dy, z); q.rotation.set(tilt, ry, tilt * 0.6); q.scale.setScalar(s); };
    const R = get('rocks'), rm = plain(R[0], 0x8f9296, 0.42), st = get('stump')[0], lo = get('log')[0], sm = plain(st, 0xb0a79a, 0.55), lm = plain(lo, 0x8d8a80, 0.5);
    for (const [x, z, s, r] of [[-7.6, 14.6, 0.5, 1], [4.8, -6.6, 0.42, 2.2], [20.2, 11.6, 0.6, 0.4], [-7.4, 7.6, 0.3, 4], [11.8, 16.9, 0.36, 3], [19.4, 1.2, 0.55, 5], [-9.6, 21, 0.7, 2], [-13.4, 24.5, 0.5, 3.4], [8, -9.4, 0.75, 1.1], [-3, -8.8, 0.5, 0.2], [20, -3.4, 0.7, 2]]) place(pick(R), rm, x, z, s * rr(0.85, 1.2), r, -0.3 * s, rr(-0.15, 0.15));
    place(st, sm, 6.9, -6.9, 0.95, 0.7, -0.14); place(st, sm, -6.6, 10.9, 0.7, 3, -0.1); place(lo, lm, 9.6, -7.9, 1.1, 0.35, 0.02); place(lo, lm, 21, 6.2, 1, 1.9, 0.02);
  }

  // ---------- things people left ----------
  {
    const Y = new Batch(M), lg = 'logGrey', bd = 'plank', S = new Batch(M), HX = 1.9, HZ = 1.5, top = 2.05, mt = new THREE.Matrix4().makeRotationY(SAUNA.ry).setPosition(SAUNA.x, hgt(SAUNA.x, SAUNA.z) + 0.3, SAUNA.z); // front looks east, to the house
    const N = { axis: 'x', at: -HZ }, So = { axis: 'x', at: HZ }, Wt = { axis: 'z', at: -HX }, Ea = { axis: 'z', at: HX }, h = 0.09;
    hewn(S, lg, N, -1, h, -HX, HX, -0.3, top); hewn(S, lg, So, 1, h, -HX, HX, -0.3, top); hewn(S, lg, Wt, -1, h, -HZ, HZ, -0.3, top); hewn(S, lg, Ea, 1, h, -HZ, -0.1, -0.3, top); hewn(S, lg, Ea, 1, h, 0.7, HZ, -0.3, 0.85); hewn(S, lg, Ea, 1, h, 0.7, 0.9, 0.85, 1.35); hewn(S, lg, Ea, 1, h, 1.3, HZ, 0.85, 1.35); hewn(S, lg, Ea, 1, h, 0.7, HZ, 1.35, top); hewn(S, lg, Ea, 1, h, -0.1, 0.7, 1.72, top);
    for (const W of [N, So]) for (const d of [-1, 1]) logEnds(S, lg, W, d, d * HX, 0.2, -0.3, top, 0.09); for (const W of [Wt, Ea]) for (const d of [-1, 1]) logEnds(S, lg, W, d, d * HZ, 0.2, -0.3, top, 0.09);
    S.box('core', -HX + 0.03, HX - 0.06, -0.3, top, -HZ + 0.03, HZ - 0.03); S.slab(bd, [HX + 0.33, 0.86, -0.32], [0.75, 1.66, 0.035], [0, 0.42, 0], 1); // the door stands ajar on black
    for (const z of [-0.14, 0.68]) S.box(bd, HX + 0.02, HX + 0.13, -0.05, 1.76, z, z + 0.08, { grain: 1 }); S.box(bd, HX + 0.02, HX + 0.14, 1.72, 1.84, -0.2, 0.82);
    for (const s of [-1, 1]) for (let k = 0; k < 13; k++) S.slab(bd, [lerp(-HX - 0.5, HX + 0.9, (k + 0.5) / 13), top + 0.48, s * 0.98], [5.2 / 13 * 0.97, 0.035, 2.25], [s * 0.5, 0, 0], 0);
    for (const s of [-1, 1]) { const x = s * (HX + 0.02), k = S.buf('siding'), o = k.p.length / 3; for (const [y, z] of [[top - 0.02, -HZ - 0.05], [top - 0.02, HZ + 0.05], [top + 0.85, 0]]) { k.p.push(x, y, z); k.n.push(s, 0, 0); k.u.push(z / 2.4, y / 2.4); if (k.c) k.c.push(...S.tint); } s > 0 ? k.i.push(o, o + 2, o + 1) : k.i.push(o, o + 1, o + 2); }
    S.box('brick', -0.75, -0.3, 2.3, 3.55, -0.24, 0.24); S.box(bd, HX + 0.1, HX + 1.3, -0.2, -0.13, -1, 1.2, { grain: 1 }); S.box(bd, HX + 0.4, HX + 0.8, 0.3, 0.35, 0.85, 1.75, { grain: 1 }); for (const z of [0.95, 1.65]) S.box(bd, HX + 0.45, HX + 0.75, -0.25, 0.3, z - 0.03, z + 0.03);
    for (const k of S.b.keys()) Y.geo(k, S.geometry(k), mt);
    // woodpile under its own little roof
    { const x0 = -7.3, z0 = 8.6, g = hgt(x0, z0) - 0.02, W = 2.6; for (const x of [0, 0.95]) for (const z of [0, W]) Y.cyl(bd, [x0 + x, g - 0.2, z0 + z], [x0 + x, g + (x ? 1.75 : 1.5), z0 + z], 0.05, 0.045, 7); for (let k = 0; k < 7; k++) Y.slab(bd, [x0 + 0.5, g + 1.68, z0 - 0.3 + (k + 0.5) * (W + 0.6) / 7], [1.6, 0.03, (W + 0.6) / 7 * 0.97], [rr(-0.02, 0.02), 0, 0.25], 0); }
    // well: a log box, a lid with one board gone, and the long sweep over it
    { const x = 4.1, z = -5.1, g = hgt(x, z) - 0.05; for (let k = 0; k < 5; k++) { const y = g + 0.08 + k * 0.155; for (const s of [-0.5, 0.5]) { Y.cyl(bd, [x - 0.66, y, z + s], [x + 0.66, y, z + s], 0.085, 0.085, 8); Y.cyl(bd, [x + s, y + 0.075, z - 0.66], [x + s, y + 0.075, z + 0.66], 0.085, 0.085, 8); } } for (let k = 0; k < 5; k++) if (k !== 3) Y.slab(bd, [x - 0.48 + k * 0.24, g + 0.94, z], [0.22, 0.035, 1.25], [0, rr(-0.03, 0.03), 0], 1); Y.box('core', x - 0.45, x + 0.45, g + 0.7, g + 0.72, z - 0.45, z + 0.45); Y.cyl(bd, [x + 1.9, g - 0.2, z - 0.9], [x + 1.95, g + 3.1, z - 0.95], 0.09, 0.07, 8); Y.cyl(bd, [x + 3.9, g + 1.7, z - 1.8], [x - 0.05, g + 4.4, z], 0.06, 0.03, 7); Y.cyl('iron', [x - 0.02, g + 4.38, z], [x + 0.04, g + 1.6, z + 0.02], 0.016, 0.016, 5); }
    // clothes line
    const lz = 15.2, ly = hgt(9, lz); { for (const x of [7.6, 13.4]) { Y.cyl(bd, [x, ly - 0.4, lz], [x + 0.03, ly + 1.95, lz], 0.045, 0.04, 7); Y.box(bd, x - 0.04, x + 0.04, ly + 1.86, ly + 1.93, lz - 0.4, lz + 0.4); } const P = Array.from({ length: 9 }, (_, i) => [7.6 + i * 0.725, ly + 1.88 - 0.13 * (1 - ((i - 4) / 4) ** 2), lz]); for (let i = 0; i < 8; i++) Y.cyl('iron', P[i], P[i + 1], 0.006, 0.006, 4); }
    for (const k of Y.b.keys()) { const o = M[k], m = lam(o.map, o.normalMap, 'PLAIN', { color: o.color, side: THREE.DoubleSide }, o.map ? 'YARD' : 'FLAT'); m.normalScale.copy(o.normalScale); if (k === lg) m.color.multiplyScalar(0.7); add(Y.geometry(k), m, { name: 'yard ' + k }); }
    // split logs: bark, pale ends
    { const x0 = -7.18, z0 = 8.68, g = hgt(-7.3, 8.6), W = new Geo(); for (let row = 0; row < 11; row++) for (let k = 0; k < 21; k++) { if (row > 8 && rnd() < 0.25) continue; const y = g + 0.09 + row * 0.112 + Math.sin(k * 0.55 + row) * 0.018 + rr(-0.025, 0.025), z = z0 + 0.03 + k * 0.119 + (row * 0.37 % 1) * 0.1 + rr(-0.03, 0.03), r = rr(0.05, 0.085), a = rnd() * 6, c = rr(0.3, 0.75), n = 3 + Math.floor(rnd() * 3), q = rr(-0.04, 0.04); for (const s of [0, 1]) { const o = W.at, x = x0 + q + s * 0.78; for (let i = 0; i < n; i++) { const b = a + i / n * 6.28; W.v(x, y + Math.sin(b) * r, z + Math.cos(b) * r, s ? 1 : -1, 0, 0, 0.3 + Math.cos(b) * 0.05, 0.3 + Math.sin(b) * 0.05, 0.4 * c, 0.36 * c, 0.31 * c, 0); } for (let i = 1; i < n - 1; i++) s ? W.i.push(o, o + i + 1, o + i) : W.i.push(o, o + i, o + i + 1); } const o = W.at; for (let i = 0; i <= n; i++) { const b = a + i / n * 6.28; for (const s of [0, 1]) W.v(x0 + q + s * 0.78, y + Math.sin(b) * r, z + Math.cos(b) * r, 0, Math.sin(b), Math.cos(b), i / n * 0.4, s * 0.8, c, c, c, 0); if (i) W.i.push(o + i * 2 - 2, o + i * 2, o + i * 2 - 1, o + i * 2, o + i * 2 + 1, o + i * 2 - 1); } } add(W.build(), MAT.birch, { name: 'woodpile' }); }
    // something left out all night
    { const G = new Geo(); for (const [x, w, h] of [[9.4, 1.35, 1.5], [11.9, 0.5, 0.75]]) { const k = G.at, N = 14, R = 8; for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) { const u = i / N, v = j / R, f = Math.sin(u * 17 + x) * 0.03 * v + Math.sin(u * 7 + v * 2) * 0.05 * v; G.v(x + (u - 0.5) * w * (1 - v * 0.05), ly + 1.79 - v * h, lz + f, Math.cos(u * 17 + x) * -0.4, 0.15, -1, u * 0.2 + 0.4, v * 0.2 + 0.4, 1.0, 1.02, 1.05, v * 0.8); } for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = k + j * (N + 1) + i; G.i.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } } add(G.build(), lam(null, null, 'WOOD', { side: THREE.DoubleSide, color: 0x3c3b38 }, 'CLOTH'), { name: 'washing' }); }
  }

  // ---------- lake ----------
  {
    const m = new THREE.ShaderMaterial({ uniforms: share({}), vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: 'varying vec3 vW;' + AIR + `void main(){ vec3 d=normalize(vW-cameraPosition); float l=length(vW-cameraPosition); vec2 p=vW.xz; float t=uTime,a=.055*smoothstep(10.,60.,l)+.012;
 vec2 w=vec2(aN(p*vec2(.8,2.1)+t*.25)-.5,aN(p*vec2(1.7,.9)-t*.21+5.)-.5)+.5*vec2(aN(p*4.1+t*.5)-.5,aN(p*4.7-t*.45)-.5); vec3 n=normalize(vec3(w.x*a,1.,w.y*a)),r=reflect(d,n); r.y=abs(r.y);
 float f=.03+.97*pow(1.-max(dot(-d,n),0.),5.),m=max(dot(normalize(r*vec3(1.,.42,1.)),normalize(MOON*vec3(1.,.42,1.))),0.); vec3 c=mix(aMist(r)*mix(.55,.9,uDawn),mix(vec3(.0016,.0026,.0046),vec3(.13,.15,.19),uDawn),smoothstep(.05,.5,r.y))*f;
 c+=vec3(.6,.68,.8)*f*(pow(m,900.)*1.1+pow(m,90.)*.13)*(1.-uDawn); gl_FragColor=vec4(aFog(c,vW,cameraPosition,1.15),1.); }` });
    m.name = 'lake'; const q = add(new THREE.PlaneGeometry(150, 190).rotateX(-PI / 2), m, { name: 'lake', receiveShadow: false }); q.position.set(LAKE.x + LAKE.dx * 98, LAKE.y, LAKE.z + LAKE.dz * 98); q.rotation.y = Math.atan2(LAKE.dx, LAKE.dz);
  }

  // ---------- sky ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: share({ dawn: air.dawn, t: air.t, moonDir: { value: MOON.clone() } }),
    vertexShader: 'varying vec3 d,far;void main(){d=normalize(position);far=(modelMatrix*vec4(position*.3,1.)).xyz-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position*.3,1.);gl_Position.z=gl_Position.w*.99999;}',
    fragmentShader: 'varying vec3 d,far;uniform vec3 moonDir;' + AIR + /* glsl */`
      float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){vec3 n=normalize(d);float up=max(n.y,0.),night=1.-uDawn;
      vec3 c=mix(vec3(.0042,.0056,.0082),vec3(.0014,.0022,.0044),pow(up,.45))*.4;
      vec3 q=n/(up+.22);float w=uTime*.006,cl=ns(q*vec3(1.1,1.,2.2)+vec3(w,0.,0.))*.5+ns(q*vec3(2.6,2.,4.7)+vec3(w*1.6,4.,0.))*.3+ns(q*vec3(6.3,4.,9.7)+vec3(w*2.,0.,9.))*.2;cl=smoothstep(.42,.86,cl);
      vec3 g=n*210.,i=floor(g);float s=h3(i);vec3 o=fract(g)-.5;float st=step(.9945,s)*smoothstep(.3,0.,length(o))*pow(fract(s*913.7),3.);
      c+=vec3(.78,.86,1.)*st*.16*smoothstep(.05,.4,n.y)*(1.-cl)*night;
      float m=max(dot(n,moonDir),0.),r=acos(min(m,1.))/.0105;vec3 mx=normalize(cross(moonDir,vec3(0.,1.,0.))),my=cross(mx,moonDir);vec2 mp=vec2(dot(n,mx),dot(n,my))/.0105;
      float sea=.62+.5*ns(vec3(mp*1.6+4.,1.))*(.6+.8*ns(vec3(mp*3.7,7.))),disc=smoothstep(1.35,.7,r)*step(.5,m);
      c+=cl*(vec3(.0012,.0015,.002)+vec3(.05,.058,.068)*(pow(m,60.)*.75+pow(m,500.)*1.5))*night;
      c+=vec3(.66,.74,.86)*(pow(m,1800.)*.06+pow(m,160.)*.014)*(1.-uDawn*.8);
      c=mix(c,vec3(.82,.83,.8)*mix(.3,.35,uDawn)*sea,disc*(.75-cl*.4));
      float e=max(dot(n,normalize(vec3(1.,.05,.25))),0.);vec3 dn=(mix(vec3(.42,.455,.505),vec3(.27,.32,.395),pow(up,.5))*(.88+.2*e)+vec3(.075,.036,.04)*pow(e,4.)*exp(-pow((up-.1)*9.,2.)))*DAY;dn*=.9+.2*cl;
      c=mix(c,dn,uDawn);c=mix(c,aMist(n),n.y<0.?1.:exp(-up*5.5)*.85);
      n=normalize(far);vec3 iv=1./(n+vec3(1e-5)),a=(vec3(0.,-3.,0.)-cameraPosition)*iv,b=(vec3(13.,5.,10.)-cameraPosition)*iv,h=max(a,b);c+=aGlow(cameraPosition+n*max(min(h.x,min(h.y,h.z)),0.),n,99.);gl_FragColor=vec4(c,1.);}`,
  }));
  sky.name = 'sky'; sky.frustumCulled = false; sky.renderOrder = 6; land.add(sky); // drawn last: most of it is hidden

  // Only what can be seen through some opening is drawn. Trunks that throw shadows stay on: the lights need them.
  const gates = ENTRIES.map(e => { const w = e.w / 2 + 0.12; return { c: V(e.x, (e.y0 + e.y1) / 2, e.z), r: Math.hypot(w, (e.y1 - e.y0) / 2 + 0.12) + 0.5, p: [[-w, e.y0 - 0.12], [w, e.y0 - 0.12], [w, e.y1 + 0.12], [-w, e.y1 + 0.12]].map(([u, y]) => V(e.x + (e.nx ? 0 : u), y, e.z + (e.nx ? u : 0))) }; });
  for (const q of chunks) { q.updateMatrixWorld(true); if (!q.isInstancedMesh && !q.geometry.boundingSphere) q.geometry.computeBoundingSphere(); q.userData.ball = (q.isInstancedMesh ? q.boundingSphere : q.geometry.boundingSphere).clone().applyMatrix4(q.matrixWorld); }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(), pl = [0, 1, 2, 3].map(() => new THREE.Plane()), cp = V(), was = V(1e9), wd = V(), wasD = V(); let beams = null;
  const see = cam => {
    cp.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(wd); if (cp.distanceToSquared(was) < 1e-6 && wd.distanceToSquared(wasD) < 1e-6) return; was.copy(cp); wasD.copy(wd);
    if (cp.x < 0 || cp.x > 13 || cp.z < 0 || cp.z > 10) { for (const q of chunks) q.visible = true; return; }
    for (const q of chunks) q.visible = false; if (cp.y < -0.9) return; fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const g of gates) { ball.center.copy(g.c); ball.radius = g.r; if (!fr.intersectsSphere(ball)) continue; const near = cp.distanceTo(g.c) < 0.8; for (let i = 0; i < 4; i++) { pl[i].setFromCoplanarPoints(cp, g.p[i], g.p[(i + 1) % 4]); if (pl[i].distanceToPoint(g.c) < 0) pl[i].negate(); } for (const q of chunks) if (!q.visible) { const b = q.userData.ball; q.visible = near || pl.every(p => p.distanceToPoint(b.center) > -b.radius); } }
  };
  sky.onBeforeRender = (r, s, cam) => {
    if (!cam.isPerspectiveCamera) return; see(cam);
    if (!beams || beams.length < 2) { beams = []; s.traverse(o => { if (o.isSpotLight && o.decay === 0) beams.push(o); }); }
    beams.slice(0, 2).forEach((l, i) => { air.bp.value[i].set(l.position.x, l.position.y, l.position.z, Math.tan(l.angle)); air.bd.value[i].copy(l.target.position).sub(l.position).normalize(); air.bc.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); });
  };
  land.userData.stats = { chunks: chunks.length, tris: land.children.reduce((a, m) => a + (m.geometry?.index ? m.geometry.index.count : 0) / 3 * (m.count || 1), 0) };
  scene.add(land); return { land, sky, hgt };
}
