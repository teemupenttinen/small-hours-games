// The seventh floor as a playable place: colliders, rays, walking, path-finding, doors, lamps, and the parts other files build.
// Answers to the same calls as World in ../world.js, so the player, the picture, the bounced light and the sound work in every game.
import * as THREE from 'three';
import * as P from './plan.js';
import { makeMaterials, buildRooms } from './rooms.js';
import { buildProps } from './props.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = 2, ck = (i, j) => (i + 64) * 256 + j + 64, { H, T, DOOR_H, clamp } = P;
const BASE = { moon: 1.1, hemi: 0.3, env: 0.25 }, NAV = 0.25, NX = Math.ceil(43 / NAV), NZ = Math.ceil(20 / NAV);
export const MOON = V(-0.42, 0.5, -0.76).normalize();            // it stands low over the city, north-west

export class OfficeWorld {
  constructor(scene, assets, renderer, steps = false) { const s = this.make(scene, assets, renderer); if (steps) this.steps = s; else for (const _ of s); }
  *make(scene, assets, renderer) {
    // wild: the sound and the player ask this world, not the house plan. office: it is indoors all the same (main.js)
    Object.assign(this, { wild: true, office: true, plan: P, scene, assets, renderer, colliders: [], grid: new Map(), stamp: 0, parts: [], hides: [], doors: {}, entries: {}, items: {}, props: [], lamps: [], dirty: 3, dustK: 0, water: -1, amb: { moon: 1, hemi: 1, env: 1, dawn: 0 }, navOld: true });
    // the slabs above and below, and everything beyond the walls (gi.js closes its cells with these)
    this.shell = [[-9, 50, -4, 0, -9, 28], [-9, 50, H, H + 3, -9, 28]];
    this.M = makeMaterials(assets, renderer); yield;
    this.buildLights(renderer); this.buildWalls(); yield;
    yield* buildRooms(this); yield* buildProps(this);
    this.setAmbient({ moon: 1, hemi: 1, env: 1 });
  }
  // ---------- colliders ----------
  // { x0,x1,y0,y1,z0,z1, solid, light, sight, tag, m } in world metres. solid stops walking, light stops lamps, sight stops eyes and ears. m: a name in world.M, the colour of the light it throws back
  // A top at y0 >= 0.6 can be crawled under. Keep the object: c.on = false takes it away, shift(c, { x0 .. }) moves it.
  solid(c) { c = { solid: true, light: true, sight: true, on: true, y0: 0, y1: H, ...c }; this.colliders.push(c); this._put(c); this.navOld = true; return c; }
  _put(c) { for (let i = Math.floor(c.x0 / C); i <= Math.floor(c.x1 / C); i++) for (let j = Math.floor(c.z0 / C); j <= Math.floor(c.z1 / C); j++) { const k = ck(i, j); let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(c); } }
  _pull(c) { for (let i = Math.floor(c.x0 / C); i <= Math.floor(c.x1 / C); i++) for (let j = Math.floor(c.z0 / C); j <= Math.floor(c.z1 / C); j++) { const l = this.grid.get(ck(i, j)), q = l ? l.indexOf(c) : -1; if (q >= 0) l.splice(q, 1); } }
  shift(c, to) { this._pull(c); Object.assign(c, to); this._put(c); this.navOld = true; return c; }
  unsolid(c) { const i = this.colliders.indexOf(c); if (i >= 0) this.colliders.splice(i, 1); this._pull(c); this.navOld = true; }
  *around(x0, z0, x1, z1) { const n = ++this.stamp; for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) for (const c of this.grid.get(ck(i, j)) || []) if (c.on && c.seen !== n) { c.seen = n; yield c; } }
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

  // ---------- walls and doors, as the plan has them ----------
  buildWalls() {
    for (const w of P.WALLS) {
      const h = w.out ? 0.2 : T / 2, box = (u0, u1, y0, y1, o) => (u1 - u0 > 0.001 && y1 - y0 > 0.001 ? this.solid({ ...(w.axis === 'x' ? { x0: u0, x1: u1, z0: w.at - (w.out && w.at < 1 ? h : T / 2), z1: w.at + (w.out && w.at > 1 ? h : T / 2) } : { z0: u0, z1: u1, x0: w.at - (w.out && w.at < 1 ? h : T / 2), x1: w.at + (w.out && w.at > 1 ? h : T / 2) }), y0, y1, tag: 'wall', ...o }) : null);
      let u = w.u0; for (const o of [...w.open].sort((a, b) => a.u0 - b.u0)) {
        box(u, o.u0, 0, H); u = o.u1; if (o.kind === 'window') { box(o.u0, o.u1, 0, o.y0); box(o.u0, o.u1, o.y1, H); box(o.u0, o.u1, o.y0, o.y1, { light: false, sight: false, tag: 'pane' }); }
        else if (o.kind === 'glass') box(o.u0, o.u1, 0, H, { light: false, sight: false, tag: 'pane' });
        else { box(o.u0, o.u1, DOOR_H, H); if (o.id) this.door(o, w, box(o.u0, o.u1, 0, DOOR_H, { tag: 'door' })); }
      } box(u, w.u1, 0, H);
    }
  }
  // A door: { id, kind: 'door'|'lift', axis, x, z (middle), u0, u1, k (0 shut .. 1 open), goal, rate, locked, hidden, leaf }.
  // set(goal, rate) moves it (rate: how much per second; 99 = at once). rooms.js hangs a mesh on it and gets paint(k) called when k changes. hidden: looks like plain wall (rooms.js: veil(on)).
  door(o, w, c) {
    const m = (o.u0 + o.u1) / 2, W = this, d = { id: o.id, kind: o.kind, axis: w.axis, x: w.axis === 'x' ? m : w.at, z: w.axis === 'x' ? w.at : m, u0: o.u0, u1: o.u1, k: 0, goal: 0, rate: 2, locked: o.kind === 'lift' || o.id === 'last' || o.id === 'out', hidden: o.id === 'last', c, leaf: null, paint: null, veil: null,
      set(goal, rate = 2.2) { this.goal = clamp(goal); this.rate = rate; if (rate >= 99) { this.k = this.goal; W._doorAt(this); } return this; }, hide(on) { this.hidden = on; this.veil?.(on); W.dirty = 2; return this; } };
    this.doors[o.id] = d; return d;
  }
  _doorAt(d) { const on = d.k < 0.4; if (d.c.on !== on) { d.c.on = on; this.navOld = true; } d.paint?.(d.k); this.dirty = 2; }
  get lastDoor() { return this.doors.last; }

  // ---------- ground ----------
  under() { return false; }
  groundAt() { return 0; }
  stepOn(p) { return this.water > 0.03 ? 'water' : P.roomAt(p.x, p.z)?.step || 'carpet'; }
  loud(mat) { return { carpet: 0.7, lino: 1, stone: 1.15, tile: 1.15, water: 1.3 }[mat] ?? 1; }
  spaceAt(e) { return P.roomAt(e.x, e.z)?.space || 'office'; }
  roomAt(x, z) { return P.roomAt(x, z); }
  move(p, dx, dz, r = 0.25, h = 1.7) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.06));
    for (let i = 0; i < n; i++) { p.x += dx / n; p.z += dz / n;
      for (let k = 0; k < 4; k++) { let any = false;
        for (const c of this.around(p.x - r, p.z - r, p.x + r, p.z + r)) {
          if (!c.solid || c.y0 >= h || c.y1 <= 0.12) continue; const qx = Math.max(c.x0, Math.min(p.x, c.x1)), qz = Math.max(c.z0, Math.min(p.z, c.z1)), ex = p.x - qx, ez = p.z - qz; let d = ex * ex + ez * ez; if (d >= r * r) continue; any = true;
          if (d > 1e-8) { d = Math.sqrt(d); p.x = qx + ex / d * (r + 1e-4); p.z = qz + ez / d * (r + 1e-4); } else { const a = [p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z], j = a.indexOf(Math.min(...a)); if (j === 0) p.x = c.x0 - r; else if (j === 1) p.x = c.x1 + r; else if (j === 2) p.z = c.z0 - r; else p.z = c.z1 + r; }
        } if (!any) break; } }
    p.y = 0; p.level = 0; return p;
  }
  // ---------- finding a way (for whoever walks here) ----------
  // cells of 25 cm where somebody 0.28 m wide can stand upright. Made again when a door or a box has moved
  nav() { if (!this.navOld) return this.free; this.navOld = false; const F = this.free ||= new Uint8Array(NX * NZ), r = 0.28; F.fill(0); for (const q of P.ROOMS) this._fill(F, q.x0 + r, q.x1 - r, q.z0 + r, q.z1 - r, 1); for (const w of P.WALLS) for (const o of w.open) if (o.kind === 'gap' || o.id && this.doors[o.id].k > 0.4 && !this.doors[o.id].hidden) w.axis === 'x' ? this._fill(F, o.u0 + r, o.u1 - r, w.at - 0.5, w.at + 0.5, 1) : this._fill(F, w.at - 0.5, w.at + 0.5, o.u0 + r, o.u1 - r, 1);
    for (const c of this.colliders) if (c.on && c.solid && c.tag !== 'wall' && c.y0 < 1.5 && c.y1 > 0.15) this._fill(F, c.x0 - r, c.x1 + r, c.z0 - r, c.z1 + r, 0); return F; }
  _fill(F, x0, x1, z0, z1, v) { for (let j = Math.max(0, Math.ceil(z0 / NAV - 0.5)); (j + 0.5) * NAV <= z1 && j < NZ; j++) for (let i = Math.max(0, Math.ceil(x0 / NAV - 0.5)); (i + 0.5) * NAV <= x1 && i < NX; i++) F[i + j * NX] = v; }
  canStand(x, z) { return !!this.nav()[Math.floor(x / NAV) + Math.floor(z / NAV) * NX]; }
  // would a box put here be in somebody's way? true in front of any opening, and wherever free floor around it would fall into two parts
  closes(x0, x1, z0, z1) {
    for (const w of P.WALLS) for (const o of w.open) { if (o.kind !== 'gap' && o.kind !== 'door') continue; const X = w.axis === 'x', [a, b, c, d] = X ? [x0, x1, z0, z1] : [z0, z1, x0, x1]; if (b > o.u0 - 0.1 && a < o.u1 + 0.1 && d > w.at - 1 && c < w.at + 1) return true; }
    const F = this.nav(), r = 0.28, m = 6, i0 = Math.max(0, Math.floor(x0 / NAV) - m), i1 = Math.min(NX - 1, Math.floor(x1 / NAV) + m), j0 = Math.max(0, Math.floor(z0 / NAV) - m), j1 = Math.min(NZ - 1, Math.floor(z1 / NAV) + m), w = i1 - i0 + 1, n = w * (j1 - j0 + 1);
    const parts = free => { const L = new Int16Array(n); let k = 0; for (let s = 0; s < n; s++) { if (L[s] || !free(s)) continue; L[s] = ++k; const st = [s]; while (st.length) { const q = st.pop(), i = q % w; for (const t of [i > 0 ? q - 1 : -1, i < w - 1 ? q + 1 : -1, q - w, q + w]) if (t >= 0 && t < n && !L[t] && free(t)) { L[t] = k; st.push(t); } } } return L; };
    const was = s => !!F[i0 + s % w + (j0 + Math.floor(s / w)) * NX], now = s => { const x = (i0 + s % w + 0.5) * NAV, z = (j0 + Math.floor(s / w) + 0.5) * NAV; return was(s) && !(x >= x0 - r && x <= x1 + r && z >= z0 - r && z <= z1 + r); };
    const A = parts(was), B = parts(now), to = new Map(); for (let s = 0; s < n; s++) if (B[s]) { const o = to.get(A[s]); if (o === undefined) to.set(A[s], B[s]); else if (o !== B[s]) return true; } return false;
  }
  // the nearest free cell's middle
  standNear(x, z, max = 2) { const F = this.nav(); let best = null, bd = max * max; const n = Math.ceil(max / NAV), ci = Math.floor(x / NAV), cj = Math.floor(z / NAV); for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) { if (i < 0 || j < 0 || i >= NX || j >= NZ || !F[i + j * NX]) continue; const X = (i + 0.5) * NAV, Z = (j + 0.5) * NAV, d = (X - x) ** 2 + (Z - z) ** 2; if (d < bd) { bd = d; best = { x: X, z: Z }; } } return best; }
  // way from a to b as [{x, z}, ...], pulled straight where nothing stands between; null when there is none
  path(ax, az, bx, bz) {
    const F = this.nav(), a = this.standNear(ax, az), b = this.standNear(bx, bz); if (!a || !b) return null; const id = p => Math.floor(p.x / NAV) + Math.floor(p.z / NAV) * NX, s = id(a), g = id(b), G = new Float32Array(NX * NZ).fill(1e9), from = new Int32Array(NX * NZ).fill(-1), open = [[0, s]], gi = g % NX, gj = Math.floor(g / NX); G[s] = 0;
    const push = (f, n) => { let i = open.push([f, n]) - 1; while (i) { const p = (i - 1) >> 1; if (open[p][0] <= open[i][0]) break; [open[p], open[i]] = [open[i], open[p]]; i = p; } }, pop = () => { const t = open[0], l = open.pop(); if (open.length) { open[0] = l; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < open.length && open[c][0] < open[m][0]) m = c; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return t[1]; };
    while (open.length) { const n = pop(); if (n === g) break; const ni = n % NX, nj = Math.floor(n / NX); for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const i = ni + di, j = nj + dj, m = i + j * NX; if (i < 0 || j < 0 || i >= NX || j >= NZ || !F[m] || di && dj && (!F[ni + di + nj * NX] || !F[ni + (nj + dj) * NX])) continue; const c = G[n] + (di && dj ? 1.414 : 1); if (c < G[m] - 1e-4) { G[m] = c; from[m] = n; push(c + Math.hypot(i - gi, j - gj), m); } } }
    if (s !== g && from[g] < 0) return null; const cells = [g]; while (cells[0] !== s) cells.unshift(from[cells[0]]); const pts = cells.map(n => ({ x: (n % NX + 0.5) * NAV, z: (Math.floor(n / NX) + 0.5) * NAV })), out = [pts[0]]; let i = 0;
    while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !this.clear(pts[i], pts[j])) j--; out.push(pts[j]); i = j; } return out;
  }
  clear(a, b) { const F = this.nav(), l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / 0.1); for (let i = 0; i <= n; i++) if (!F[Math.floor((a.x + (b.x - a.x) * i / n) / NAV) + Math.floor((a.z + (b.z - a.z) * i / n) / NAV) * NX]) return false; return true; }

  // ---------- light ----------
  // Ceiling panels are not three.js lights. gi.js reads world.panels() and lights every surface from them, walls in the way included, so there may be any number of them at no cost.
  // The only real lights: torch, moon, two spots with shadows (G.beams.list, see lights.js), and two bare points without: lampLight, tvLight. Never add a light, never switch .visible
  buildLights(renderer) {
    const m = this.moon = new THREE.DirectionalLight(0x9fb4d8, 1); m.castShadow = true; const s = m.shadow; s.mapSize.set(2048, 2048); s.autoUpdate = false; s.needsUpdate = true; s.bias = -0.0006; s.normalBias = 0.02; this.scene.add(m, m.target);
    this.hemi = new THREE.HemisphereLight(0x7f90a8, 0x30302c, 1); this.scene.add(this.hemi); this.moonTo(8, 6);
    this.lampLight = new THREE.PointLight(0x7dffb0, 0, 7, 1.6); this.lampLight.position.set(8, 2.2, 11); this.tvLight = new THREE.PointLight(0xbfd8ff, 0, 6, 1.6); this.tvLight.position.set(P.SCREEN.x, P.SCREEN.y, P.SCREEN.z + 0.35); this.scene.add(this.lampLight, this.tvLight);
    const S = new THREE.Scene(); S.add(new THREE.Mesh(new THREE.BoxGeometry(10, 5, 10), new THREE.MeshBasicMaterial({ color: 0x090a0c, side: THREE.BackSide }))); const q = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.7, 2) })); q.position.set(0, 2.4, 0); q.rotation.x = Math.PI / 2; S.add(q);
    const g = new THREE.PMREMGenerator(renderer); this.scene.environment = g.fromScene(S, 0.03).texture; g.dispose();
    // each lamp: k is how bright it is now (0..1), goal where it is going, rate how fast. flicker 0..1 makes a tube fail. dead: it takes no orders. mesh: rooms.js paints its face with glow(k)
    this.lamps = P.LAMPS.map(l => ({ ...l, k: 0, goal: 0, rate: 9, flicker: 0, dead: false, seed: (l.n * 0.618) % 1, power: 1, color: [1, 0.97, 0.9], glow: null }));
  }
  // switch lamps: which = a zone name, a lamp number, a function(lamp) or 'all'. rate 99: at once
  light(which, goal = 1, { rate = 9, flicker = 0 } = {}) { const L = this.pickLamps(which); for (const l of L) if (!l.dead) { l.goal = goal; l.rate = rate; l.flicker = flicker; if (rate >= 99) l.k = goal; } return L; }
  pickLamps(which) { return this.lamps.filter(l => which === 'all' || (typeof which === 'function' ? which(l) : typeof which === 'number' ? l.n === which : l.zone === which)); }
  // how light it is at a point from the panels, about 0..1 (whoever hides in the dark, or fears it, asks this). Walls count
  lightAt(x, y, z) { let s = 0; for (const l of this.lamps) if (l.k > 0.02) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < 60 && !this.blocked(x, y, z, l.x, l.y - 0.05, l.z)) s += l.k * l.power * Math.max(0.15, dy / Math.sqrt(d2)) * 3 / (1 + d2); } return Math.min(1, s); }
  // for gi.js: the lamps that shine now, nearest to e first
  panels(e) { const L = this._on ||= []; L.length = 0; for (const l of this.lamps) if (l.k > 0.004) { l.d = (l.x - e.x) ** 2 + (l.z - e.z) ** 2; l.room ||= P.roomAt(l.x, l.z); L.push(l); } return L.sort((a, b) => a.d - b.d); }
  moonTo(x, z, half = 12) { const m = this.moon, c = m.shadow.camera; m.target.position.set(x, 1, z); m.position.copy(m.target.position).addScaledVector(MOON, 30); if (c.right !== half) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half, near: 4, far: 56 }); c.updateProjectionMatrix(); } m.updateMatrixWorld(); m.target.updateMatrixWorld(); m.shadow.needsUpdate = true; this.moonAt = { x, z }; }
  setAmbient(o) { Object.assign(this.amb, o); const a = this.amb; this.moon.intensity = BASE.moon * a.moon; this.hemi.intensity = BASE.hemi * a.hemi; this.scene.environmentIntensity = BASE.env * a.env; }
  // ---------- life ----------
  markShadowsDirty() { this.dirty = 2; }
  shake(k = 1) { this.dustK = Math.max(this.dustK, k); }
  flick() {} openHide() {} walkable(x, z) { return this.canStand(x, z); }
  update(dt, t, G) {
    this.G = G; const e = G.camera.position, m = this.moonAt; if (Math.hypot(m.x - e.x, m.z - e.z) > 3) this.moonTo(Math.round(e.x), Math.round(e.z));
    for (const d of Object.values(this.doors)) if (d.k !== d.goal) { const s = d.rate * dt; d.k = d.k < d.goal ? Math.min(d.goal, d.k + s) : Math.max(d.goal, d.k - s); this._doorAt(d); }
    const calm = G.settings.calm; for (const l of this.lamps) { let g = l.goal; if (l.flicker && g > 0) { const q = Math.sin(t * (17 + l.seed * 9) + l.seed * 40) * Math.sin(t * (5.3 + l.seed * 3)) + Math.sin(t * 41 + l.seed * 90) * 0.3; if (q > 1.1 - l.flicker * 1.1) g *= calm ? 0.7 : 0.12; } const was = l.k; l.k += (g - l.k) * (1 - Math.exp(-l.rate * (l.flicker ? 3 : 1) * dt)); if (Math.abs(g - l.k) < 0.003) l.k = g; if (l.k !== was) l.glow?.(l.k); }
    for (const p of this.parts) p.update?.(dt, t, G); this.dustK = Math.max(0, this.dustK - dt * 0.7);
    if (this.dirty > 0) { this.moon.shadow.needsUpdate = true; this.dirty--; }
  }
  dispose() { for (const p of this.parts) p.dispose?.(); }
}
