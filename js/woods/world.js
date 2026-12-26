// The forest as a playable place: ground, colliders, rays, walking, lights, and the parts other files build.
// Answers to the same calls as World in ../world.js, so the player, the picture, the bounced light and the sound work in both games.
import * as THREE from 'three';
import { bakeWood } from '../world-wood.js';
import { makeMaterials } from '../world-geo.js';
import { ageShared } from '../world-age.js';
import * as P from './plan.js';
import { buildLand } from './land.js';
import { buildCabin } from './cabin.js';
import { buildBelow } from './below.js';
import { buildPlaces } from './places.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = 4, ck = (i, j) => (i + 512) * 1024 + j + 512;
const BASE = { moon: 1.5, hemi: 0.42, env: 0.3 };
export const MOON = V(-0.55, 0.42, 0.72).normalize();

export class WoodsWorld {
  constructor(scene, assets, renderer, steps = false) { const s = this.make(scene, assets, renderer); if (steps) this.steps = s; else for (const _ of s); }
  *make(scene, assets, renderer) {
    // colliders: the cabin and the rooms below only (gi.js turns them into closed cells). Everything, trunks too, is in the grid of 4 m cells.
    Object.assign(this, { wild: true, plan: P, scene, assets, renderer, colliders: [], grid: new Map(), stamp: 0, parts: [], hides: [], doors: {}, entries: {}, items: {}, props: [], lamps: [], dirty: 3, dustK: 0, hatchOpen: false, amb: { moon: 1, hemi: 1, env: 1, dawn: 0 } });
    ageShared().wd.value = bakeWood(renderer, assets.tex); this.M = makeMaterials(assets.tex); yield;
    this.buildLights(renderer); yield;
    yield* buildLand(this); yield* buildCabin(this); yield* buildBelow(this); yield* buildPlaces(this);
    this.setAmbient({ moon: 0.55, hemi: 0.5, env: 0.4 });
  }
  // ---------- colliders ----------
  // { x0,x1,y0,y1,z0,z1, solid, light, sight, tag, m } in world metres. solid stops walking, light stops lamps, sight stops eyes and ears.
  // where: 'in' = part of the cabin or the rooms below, 'out' = anything in the forest.
  solid(c, where = 'out') { c = { solid: true, light: true, sight: true, on: true, ...c }; if (where === 'in') this.colliders.push(c); for (let i = Math.floor(c.x0 / C); i <= Math.floor(c.x1 / C); i++) for (let j = Math.floor(c.z0 / C); j <= Math.floor(c.z1 / C); j++) { const k = ck(i, j); let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(c); } return c; }
  trunk(x, z, r, y0 = -5, y1 = 20) { const q = r * 0.86; return this.solid({ x0: x - q, x1: x + q, z0: z - q, z1: z + q, y0, y1, tag: 'trunk' }); }
  unsolid(c) { let i = this.colliders.indexOf(c); if (i >= 0) this.colliders.splice(i, 1); for (const l of this.grid.values()) if ((i = l.indexOf(c)) >= 0) l.splice(i, 1); }
  *around(x0, z0, x1, z1) { const n = ++this.stamp; for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) for (const c of this.grid.get(ck(i, j)) || []) if (c.on && c.seen !== n) { c.seen = n; yield c; } }
  // the cells a line passes through, in order
  *along(ox, oz, dx, dz, max) { let i = Math.floor(ox / C), j = Math.floor(oz / C); const si = Math.sign(dx) || 1, sj = Math.sign(dz) || 1, ix = 1 / Math.max(1e-9, Math.abs(dx)), iz = 1 / Math.max(1e-9, Math.abs(dz)); let tx = (si > 0 ? (i + 1) * C - ox : ox - i * C) * ix, tz = (sj > 0 ? (j + 1) * C - oz : oz - j * C) * iz, t = 0; while (t <= max) { yield [this.grid.get(ck(i, j)), t]; if (tx < tz) { t = tx; tx += C * ix; i += si; } else { t = tz; tz += C * iz; j += sj; } } }
  ray(ox, oy, oz, dx, dy, dz, max = 60, kind = 'light') {
    let best = max, hit = null, ax = 0; const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    for (const [l, t0] of this.along(ox, oz, dx, dz, max)) { if (t0 > best) break; if (l) for (const c of l) {
      if (!c.on || !c[kind]) continue; let a = (c.x0 - ox) * ix, b = (c.x1 - ox) * ix, n = Math.min(a, b), f = Math.max(a, b), k = 0, q;
      a = (c.y0 - oy) * iy; b = (c.y1 - oy) * iy; q = Math.min(a, b); if (q > n) { n = q; k = 1; } f = Math.min(f, Math.max(a, b)); a = (c.z0 - oz) * iz; b = (c.z1 - oz) * iz; q = Math.min(a, b); if (q > n) { n = q; k = 2; } f = Math.min(f, Math.max(a, b));
      if (n <= f && n > 1e-4 && n < best) { best = n; hit = c; ax = k; } } }
    const g = -Math.sign(ax === 0 ? dx : ax === 1 ? dy : dz); return hit && { t: best, nx: ax === 0 ? g : 0, ny: ax === 1 ? g : 0, nz: ax === 2 ? g : 0, c: hit };
  }
  blocked(ax, ay, az, bx, by, bz, kind = 'light') { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1e-9; return !!this.ray(ax, ay, az, dx / l, dy / l, dz / l, l - 0.01, kind); }

  // ---------- ground ----------
  under(x, y, z) { return y < -1.2 && x > 3.2 && x < 13.4 && z > 0 && z < 10.3; }         // in the cellar or the rooms below (the bog lies as low, but elsewhere)
  floors = [];                                                                            // things to stand on in the open: f(x, z) returns a height, or null when it is not under you (porch, duckboards)
  groundAt(x, z, level = 0) { if (level === -1) return P.CELLAR_Y; if (level === 's') return this.stairY(z); if (P.inCabin(x, z, 0.14)) return 0; let y = P.hgt(x, z); for (const f of this.floors) { const q = f(x, z); if (q !== null && q > y) y = q; } return y; }
  stairY(z) { const T = P.STAIR; return Math.max(P.CELLAR_Y, Math.min(0, (T.zTop - z) / (T.zTop - T.zBot) * P.CELLAR_Y)); }
  inStair(x, z) { const T = P.STAIR; return x > T.x0 - 0.05 && x < T.x1 + 0.05 && z > P.CABIN.z0 && z < T.zTop + 0.6; }
  // what is underfoot: names a step_* sound
  stepOn(p) { if (p.level === -1) { const r = P.roomAt(p.x, p.z, p.y)?.id; return r === 'cellar' ? 'earth' : 'concrete'; } if (p.level === 's' || P.inCabin(p.x, p.z, 0.3)) return 'wood'; for (const f of this.floors) { const q = f(p.x, p.z); if (q !== null && q > P.hgt(p.x, p.z)) return 'board'; } if (P.road(p.x, p.z) > 0.5) return 'gravel'; if (P.bog(p.x, p.z) > 0.5) return 'bog'; return P.trail(p.x, p.z).d < 0.75 ? 'path' : 'forest'; }
  loud(mat) { return { forest: 1.35, bog: 1.3, gravel: 1.2, board: 1.1, path: 0.8 }[mat] ?? 1; }   // off the path every step breaks something
  spaceAt(e) { const r = P.roomAt(e.x, e.z, e.y); return r ? { cabin: 'soft', cellar: 'cellar', control: 'tile', hall: 'hall' }[r.id] : 'forest'; }
  roomAt(x, z, y) { return P.roomAt(x, z, y); }
  move(p, dx, dz, r = 0.25, h = 1.7) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08)), T = P.STAIR;
    for (let i = 0; i < n; i++) {
      p.x += dx / n; p.z += dz / n; const st = this.inStair(p.x, p.z);
      if (p.level === 0 && st && this.hatchOpen && p.z < T.zTop) p.level = 's'; else if (p.level === -1 && st && p.z > T.zBot && p.z < T.zBot + 0.4) p.level = 's'; else if (p.level === 's') { if (p.z >= T.zTop) p.level = 0; else if (p.z <= T.zBot) p.level = -1; }
      p.y = this.groundAt(p.x, p.z, p.level); const lo = p.y + (p.level === 0 ? 0.3 : p.level === 's' ? 0.45 : 0.12), hi = p.y + h;
      for (let k = 0; k < 3; k++) { let any = false;
        for (const c of this.around(p.x - r, p.z - r, p.x + r, p.z + r)) {
          if (!c.solid || c.y0 >= hi || c.y1 <= lo || (p.level === 's' && (c.tag === 'cheek' || c.y1 < -0.2))) continue;
          const qx = Math.max(c.x0, Math.min(p.x, c.x1)), qz = Math.max(c.z0, Math.min(p.z, c.z1)), ex = p.x - qx, ez = p.z - qz; let d = ex * ex + ez * ez; if (d >= r * r) continue; any = true;
          if (d > 1e-8) { d = Math.sqrt(d); p.x = qx + ex / d * (r + 1e-4); p.z = qz + ez / d * (r + 1e-4); } else { const a = [p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z], j = a.indexOf(Math.min(...a)); if (j === 0) p.x = c.x0 - r; else if (j === 1) p.x = c.x1 + r; else if (j === 2) p.z = c.z0 - r; else p.z = c.z1 + r; }
        } if (!any) break; }
      if (p.level === 's') p.x = Math.max(T.x0 + r, Math.min(T.x1 - r, p.x));
    }
    p.y = this.groundAt(p.x, p.z, p.level); return p;
  }
  // For whatever walks out here: one stride of `dist` from p towards (tx, tz), round trunks and stones. p gets a `way` (heading it kept to). Returns metres made.
  stride(p, tx, tz, dist, r = 0.3, h = 1.9) {
    const want = Math.atan2(tx - p.x, tz - p.z), y = this.groundAt(p.x, p.z, p.level || 0) + 0.7, L = Math.min(1.6, Math.hypot(tx - p.x, tz - p.z)); let best = want, top = -9;
    for (const o of [0, 0.35, -0.35, 0.75, -0.75, 1.2, -1.2, 1.7, -1.7]) { const a = want + o, X = Math.sin(a), Z = Math.cos(a); let c = L; for (const s of [-r, r]) c = Math.min(c, this.ray(p.x + Z * s, y, p.z - X * s, X, 0, Z, L, 'solid')?.t ?? L); const k = c / L - Math.abs(o) * 0.22 - (p.way === undefined ? 0 : Math.abs(Math.atan2(Math.sin(a - p.way), Math.cos(a - p.way))) * 0.05); if (k > top) { top = k; best = a; } }
    p.way = best; const x = p.x, z = p.z; this.move(p, Math.sin(best) * dist, Math.cos(best) * dist, r, h); return Math.hypot(p.x - x, p.z - z);
  }

  // ---------- light ----------
  buildLights(renderer) {
    const m = this.moon = new THREE.DirectionalLight(0x9db8e6, 1); m.castShadow = true; const s = m.shadow; s.mapSize.set(2048, 2048); s.autoUpdate = false; s.needsUpdate = true; s.bias = -0.0006; s.normalBias = 0.02; this.scene.add(m, m.target);
    this.hemi = new THREE.HemisphereLight(0x8fa6c8, 0x4a423a, 1); this.scene.add(this.hemi); this.moonTo(6.5, 1, 4, 11);
    // the only two lamps there are besides the torch and the two beams. Cabin and below use them: never add a light, never switch .visible
    this.lampLight = new THREE.PointLight(0xffa860, 0, 8, 1.6); this.lampLight.position.set(6, 1.5, 4); this.tvLight = new THREE.PointLight(0xdfe9e4, 0, 9, 1.5); this.tvLight.position.set(11, -0.7, 3); this.scene.add(this.lampLight, this.tvLight);
    const S = new THREE.Scene(); S.add(new THREE.Mesh(new THREE.BoxGeometry(10, 5, 10), new THREE.MeshBasicMaterial({ color: 0x0b0d10, side: THREE.BackSide }))); const q = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2, 2.6) })); q.position.set(0, 2.4, 0); q.rotation.x = Math.PI / 2; S.add(q);
    const g = new THREE.PMREMGenerator(renderer); this.scene.environment = g.fromScene(S, 0.03).texture; g.dispose();
  }
  moonTo(x, y, z, half) { const m = this.moon, c = m.shadow.camera; m.target.position.set(x, y, z); m.position.copy(m.target.position).addScaledVector(MOON, 40); if (c.right !== half) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half, near: 8, far: 72 }); c.updateProjectionMatrix(); } m.updateMatrixWorld(); m.target.updateMatrixWorld(); m.shadow.needsUpdate = true; this.moonAt = { x, z, half }; }
  setAmbient(o) { Object.assign(this.amb, o); const a = this.amb; this.moon.intensity = BASE.moon * a.moon; this.hemi.intensity = BASE.hemi * a.hemi; this.scene.environmentIntensity = BASE.env * a.env; }
  // ---------- life ----------
  markShadowsDirty() { this.dirty = 2; }
  shake(k = 1) { this.dustK = Math.max(this.dustK, k); }
  flick() {} openHide() {} walkable() { return false; }
  update(dt, t, G) {
    this.G = G; const e = G.camera.position, low = this.under(e.x, e.y, e.z), home = low || P.inCabin(e.x, e.z, 1.5), at = this.moonAt; this.low = low;
    if (home ? at.half !== 11 : at.half === 11 || Math.hypot(at.x - e.x, at.z - e.z) > 4) home ? this.moonTo(6.5, 1, 4, 11) : this.moonTo(Math.round(e.x), e.y - 1, Math.round(e.z), 20);
    for (const p of this.parts) p.update?.(dt, t, G); this.dustK = Math.max(0, this.dustK - dt * 0.7);
    if (this.dirty > 0) { this.moon.shadow.needsUpdate = true; this.dirty--; }
  }
  dispose() { for (const p of this.parts) p.dispose?.(); }
}
