// The house as a playable place: assets, colliders, rays, walking, alien paths, doors, windows and planks.
import { bakeWood } from './world-wood.js';
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/addons/GLTFLoader.js';
import { H, CELLAR_Y, SLAB, CELLAR, STAIR, ROOMS, WALLS, ENTRIES, PROPS, HIDES, KEY_AT, TOOLS_AT, PLANKS_AT, roomAt } from './layout.js';
import { makeMaterials, HIDE_PARTS, Batch, buildWalls, buildShell, buildFittings, buildLand, rnd } from './world-geo.js';
import { age, ageShared, bakePlan } from './world-age.js';
import { torchBody } from './player.js';
import { buildHirsi } from './world-hirsi.js';
import { forestJobs } from './forest.js';
import { buildClutter, paperTexture, scratches } from './world-clutter.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const BASE = { moon: 1.5, hemi: 0.42, env: 0.3 }; // night light levels at setAmbient 1, balanced against beams of intensity ~34
const TEX = ['rough_wood', 'broken_wall', 'dirt_floor', 'decrepit_wallpaper', 'painted_plaster_wall', 'brick_wall_10', 'weathered_plank_siding', 'white_planks_clean', 'worn_tile_floor', 'interior_tiles', 'rough_linen', 'roof_planks', 'aerial_grass_rock', 'wood_peeling_paint_weathered', 'dirty_carpet', 'fine_grained_wood', 'rag_rug'];

export async function loadAssets(onProgress = () => {}) {
  const out = { models: {}, tex: {} }, jobs = [], gl = new GLTFLoader(), tl = new THREE.TextureLoader();
  gl.register(({ json }) => { // a few exported models point at textures that were never written
    for (const m of json.materials || []) { const p = m.pbrMetallicRoughness, i = p?.metallicRoughnessTexture?.index, t = i !== undefined && json.textures[i]; if (t && t.source === undefined && !t.extensions?.EXT_texture_webp) { delete p.metallicRoughnessTexture; p.roughnessFactor = 0.6; } }
    return { name: 'drop_empty_textures' };
  });
  const names = [...new Set([...PROPS.map(p => p.m), 'cross_pein_hammer'])];
  for (const n of names) jobs.push(async () => { out.models[n] = (await gl.loadAsync(`assets/models/${n}.glb`)).scene; });
  const tex = (key, srgb, repeat = true) => jobs.push(async () => {
    const t = await tl.loadAsync(`assets/tex/${key}.webp`); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; out.tex[key] = t;
  });
  for (const t of TEX) { tex(t + '_d', true); tex(t + '_n', false); tex(t + '_r', false); }
  tex('wall_a_d', true); tex('broken_wall_h', false);
  for (const n of ['alien', 'hand']) jobs.push(async () => { const [meta, buf] = await Promise.all([fetch(`assets/${n}.json`).then(r => r.json()), fetch(`assets/${n}.bin`).then(r => r.arrayBuffer())]); out[n] = { meta, buf }; });
  jobs.push(...forestJobs(gl, tl));
  let done = 0, next = 0; const total = jobs.length;
  await Promise.all(Array.from({ length: 10 }, async () => { while (next < total) { await jobs[next++](); onProgress(++done / total); } }));
  return out;
}

export function readGeo(meta, buf) {
  const T = { float32: Float32Array, uint32: Uint32Array, uint16: Uint16Array, int32: Int32Array }, get = k => new T[meta[k][2]](buf, meta[k][0], meta[k][1]);
  const g = new THREE.BufferGeometry(), set = (n, k, s) => g.setAttribute(n, new THREE.BufferAttribute(get(k), s));
  set('position', 'pos', 3); set('normal', 'nor', 3); set('ao', 'ao', 1); if (meta.si) { set('skinIndex', 'si', 4); set('skinWeight', 'sw', 4); }
  g.setIndex(new THREE.BufferAttribute(get('idx'), 1)); return g;
}

// Thin or see-through props stop walking only, not light or sight.
const THIN = new Set(['painted_wooden_chair_02', 'Rockingchair_01', 'worn_metal_rack', 'steel_frame_shelves_01', 'WoodenTable_01', 'painted_wooden_table', 'spinning_wheel_01', 'wooden_stool_01', 'old_bed_frame', 'painted_wooden_nightstand', 'metal_jerrycan_green']);
const smooth = k => k * k * (3 - 2 * k);

// a smith's latch: plate, lever, keyhole
function latch(B, x, y, s, z, dir) {
  B.slab('iron', [x, y - 0.03, s * (z + 0.0015)], [0.036, 0.2, 0.003]); B.cyl('iron', [x, y, s * z], [x, y, s * (z + 0.042)], 0.0075); const c = new THREE.CatmullRomCurve3([[0, 0, 0.04], [dir * 0.03, 0.003, 0.046], [dir * 0.075, 0, 0.046], [dir * 0.108, -0.008, 0.044], [dir * 0.118, -0.018, 0.04]].map(p => V(x + p[0], y + p[1], s * (z + p[2])))); B.geo('iron', new THREE.TubeGeometry(c, 14, 0.0068, 7), new THREE.Matrix4());
  B.geo('dark', new THREE.CircleGeometry(0.0055, 10), new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).setPosition(x, y - 0.085, s * (z + 0.0034)));
}

class Door {
  constructor(world, W, o) {
    const cellar = o.id === 'dCellar', w = o.w - 0.034, x0 = o.c - w / 2, x1 = o.c + w / 2;
    Object.assign(this, { id: o.id, world, open: false, locked: cellar, k: 0, goal: 0, speed: 1.6, moving: false, hinge: { dBed: 1, dBath: 1, dCellar: -1, dStudy: -1 }[o.id], side: cellar ? 1 : -1, max: cellar ? 3.02 : 1.5 }); // the cellar door folds back flat against the hallway wall
    this.pos = V(o.c, 1.02, W.at); this.pivot = new THREE.Group(); const face = cellar ? 0.105 : 0.03; this.pivot.position.set(this.hinge > 0 ? x1 : x0, 0, W.at + this.side * face);
    const B = new Batch(world.M), d = -this.hinge, h = o.y1 - 0.022, y0 = 0.012, mat = cellar ? 'woodDoor' : o.id === 'dStudy' ? 'peelDoor' : 'paintDoor';
    const b = (a, c, p, q, z, grain) => { const [e, f] = d > 0 ? [a, c] : [-c, -a]; B.box(mat, e, f, p, q, -z, z, { grain, jit: 1 }); };
    // four doors from four decades: the rails sit where that carpenter put them, and each has its own paint
    const V0 = { dBed: { bot: 0.2, mid: 0.86, mh: 0.12, top: 0.12, st: 0.11, wash: [0.42, 0.5, 0.47], gap: 0 }, dBath: { plank: 5, wash: [0.86, 0.84, 0.74], gap: 0.006 }, dCellar: { bot: 0.2, mid: 0.86, mh: 0.12, top: 0.12, st: 0.11, wash: [1, 1, 1], gap: 0 }, dStudy: { bot: 0.26, mid: 0.72, mh: 0.17, top: 0.1, st: 0.095, solo: 1, wash: [1, 0.72, 0.5], gap: 0.004 } }[o.id]; B.wash = V0.wash; const h1 = h - V0.gap;
    if (V0.plank) { let a = 0; const n = V0.plank; for (let i = 0; i < n; i++) { const c = i === n - 1 ? w : a + w / n * (0.82 + rnd() * 0.36), k = 0.88 + rnd() * 0.24; B.wash = V0.wash.map(v => v * k); b(a + 0.0012, c - 0.0012, y0 + rnd() * 0.006, h1 - rnd() * 0.005, 0.014 + rnd() * 0.0016, 1); a = c; } for (const [y, q] of [[0.24, 0.115], [1.0, 0.1], [1.66, 0.12]]) { const [e, f] = d > 0 ? [0.03, w - 0.05] : [0.05 - w, -0.03]; B.box(mat, e, f, y, y + q, 0.014, 0.034, { jit: 1 }); } }
    else { const st = V0.st, m0 = V0.mid, m1 = m0 + V0.mh, b1 = y0 + V0.bot, t0 = h1 - V0.top; b(0, st, y0, h1, 0.019, 1); b(w - st - 0.006, w, y0, h1, 0.019, 1); for (const [a, c] of [[y0, b1], [m0, m1], [t0, h1]]) b(st, w - st, a, c, 0.0186, 0);
      if (!V0.solo) b(w / 2 - 0.045, w / 2 + 0.045, b1, t0, 0.0183, 1);
      for (const [a, c] of [[b1, m0], [m1, t0]]) { b(st, w - st, a, c, 0.008, 1); for (const [e, f] of V0.solo ? [[st + 0.035, w - st - 0.035]] : [[st + 0.03, w / 2 - 0.075], [w / 2 + 0.075, w - st - 0.03]]) b(e, f, a + 0.03, c - 0.03, 0.014, 1); } }
    if (cellar) for (const y of [0.3, 1.72]) { const [e, f] = d > 0 ? [0.04, w - 0.04] : [0.04 - w, -0.04]; B.box(mat, e, f, y, y + 0.1, -0.045, -0.019, { jit: 1 }); } // ledges
    for (const s of [-1, 1]) latch(B, d * (w - 0.055), 0.98, s, 0.019, -d);
    for (const y of [0.25, 1.75]) { B.cyl('iron', [0, y - 0.045, this.side * 0.02], [0, y + 0.045, this.side * 0.02], 0.008); if (cellar) B.slab('iron', [d * 0.2, y + 0.08, this.side * 0.021], [0.4, 0.032, 0.004]); }
    if (o.id === 'dBed' || cellar) scratches(B, d, w, cellar ? -1 : 1); // something has wanted out
    for (const m of B.fold(['brass', 'iron', 'paint']).meshes()) this.pivot.add(m); world.scene.add(this.pivot);
    const hz = W.at + this.side * face, hx = this.pivot.position.x, z1 = hz + this.side * w;
    this.shut = { x0, x1, z0: hz - 0.03, z1: hz + 0.03 }; this.wide = { x0: hx - 0.035, x1: hx + 0.035, z0: Math.min(hz, z1) + 0.02, z1: Math.max(hz, z1) - 0.02 }; if (cellar) this.wide = { x0: hx - w, x1: hx - 0.03, z0: hz - 0.02, z1: hz + 0.1 };
    this.c = { ...this.shut, y0: 0, y1: 2.04, solid: true, light: true, sight: true, on: true, tag: 'door' }; world.colliders.push(this.c);
  }
  toggle() { if (this.locked) return false; this.set(!this.open); return true; }
  set(open, speed = 1.6) { if (open) this.locked = false; if (open === this.open && !this.moving) return; this.open = open; this.goal = open ? 1 : 0; this.speed = speed; this.moving = true; this.c.solid = false; }
  update(dt) {
    if (!this.moving) return;
    const s = Math.sign(this.goal - this.k); this.k = Math.min(1, Math.max(0, this.k + s * dt * this.speed));
    this.pivot.rotation.y = -this.hinge * this.side * smooth(this.k) * this.max * -1;
    Object.assign(this.c, this.k > 0.4 ? this.wide : this.shut); this.world.markShadowsDirty();
    if (this.k === this.goal) { this.moving = false; this.c.solid = true; }
  }
}

// A door of a closet, the shower curtain, the loose boards under the stairs. k: 0 as it usually is, 1 out of the way.
class HidePart {
  constructor(world, d) { Object.assign(this, { world, d, k: 0, v: 0, goal: 0, w: 9 }); this.g = new THREE.Group(); this.g.matrixAutoUpdate = false; this.g.name = 'hide:' + d.hide; for (const m of d.batch.fold(['brass', 'iron', 'chrome']).meshes()) this.g.add(m); world.scene.add(this.g); this.place(); }
  place() {
    const { hinge: h, slide: s, turn, rest, open } = this.d, a = rest + (open - rest) * this.k, M = this.g.matrix;
    if (h) M.makeTranslation(h[0], 0, h[1]).multiply(tmpM.makeRotationY(turn * a)).multiply(tmpM.makeTranslation(-h[0], 0, -h[1])); else M.makeTranslation(s[0], 0, s[1]).multiply(tmpM.makeScale(1 + this.k * 0.9, 1, a)).multiply(tmpM.makeTranslation(-s[0], 0, -s[1])); this.g.matrixWorldNeedsUpdate = true;
  }
  update(dt) {
    if (this.goal === this.k && !this.v) return; const n = Math.ceil(dt / 0.012), q = dt / n; for (let i = 0; i < n; i++) { this.v += ((this.goal - this.k) * this.w * this.w - 1.75 * this.w * this.v) * q; this.k += this.v * q; }
    if (this.k < 0) { this.k = 0; this.v *= -0.2; } if (Math.abs(this.goal - this.k) < 0.002 && Math.abs(this.v) < 0.02) { this.k = this.goal; this.v = 0; } this.place(); this.world.markShadowsDirty();
  }
}
const tmpM = new THREE.Matrix4();

class Entry {
  constructor(world, d) {
    this.world = world; this.def = d; this.id = d.id; this.need = d.need; this.boards = []; this.open = false; this.rk = 0; this.swing = 0;
    this.normal = V(d.nx, 0, d.nz); const f = (n, y) => V(d.x + d.nx * n, y, d.z + d.nz * n);
    this.inside = f(0.9, 0); this.outside = f(-1.0, -0.2); this.center = f(0, (d.y0 + d.y1) / 2);
    this.g = new THREE.Group(); this.g.position.set(d.x, 0, d.z); this.g.rotation.y = Math.atan2(d.nx, d.nz); world.scene.add(this.g); // local +z points into the house
    this.kids = new THREE.Group(); this.g.add(this.kids);
    const B = new Batch(world.M), w = d.w / 2, y0 = d.y0, y1 = d.y1, col = (...a) => world.localBox(d, ...a), P = d.kind === 'window' ? 'whiteOut' : 'peelDoor', all = { light: true, sight: true };
    if (d.kind === 'window') {
      // two white casements of three panes each
      const s = 0.044, m = d.w < 0.9 ? 0 : 1, rows = y1 - y0 > 1 ? 3 : 2, x = w - 0.028, lo = y0 + 0.004, hi = y1 - 0.026; this.frame(B); if (m) B.box(P, -0.026, 0.026, y0, y1, -0.045, 0.03, { grain: 1 });
      for (const [a, b, k] of m ? [[-x, -0.012, -1], [0.012, x, 1]] : [[-x, x, 1]]) {
        const z0 = -0.012, z1 = 0.016 + (k < 0 ? 0.002 : 0); B.box(P, a, a + s, lo, hi, z0, z1, { grain: 1, jit: 1 }); B.box(P, b - s, b, lo, hi, z0, z1, { grain: 1, jit: 1 }); B.box(P, a + s, b - s, lo, lo + s + 0.012, z0, z1, { jit: 1 }); B.box(P, a + s, b - s, hi - s, hi, z0, z1, { jit: 1 });
        for (let i = 1; i < rows; i++) { const c = lo + s + (hi - lo - 2 * s) * i / rows; B.box(P, a + s, b - s, c - 0.011, c + 0.011, z0 + 0.004, z1 - 0.003); }
        for (let i = 0; i < rows; i++) { const q = (hi - lo - 2 * s) / rows; B.box('glass', a + s, b - s, lo + s + q * i, lo + s + q * (i + 1), 0.001, 0.003, { skip: 'xXyYZ' }); }
        for (const y of [lo + 0.16, hi - 0.16]) B.cyl('iron', [k < 0 ? a : b, y - 0.03, 0.02], [k < 0 ? a : b, y + 0.03, 0.02], 0.006);
        if (k > 0) { const lx = a + s / 2, ly = (lo + hi) / 2; B.cyl('iron', [lx, ly, 0.018], [lx, ly, 0.034], 0.006); B.slab('iron', [lx - 0.028, ly + 0.004, 0.033], [0.08, 0.011, 0.005], [0, 0, 0.12]); }
      }
      this.c = [col(-w, w, y0, y1, -0.1, 0.1, { solid: true })];
    } else {
      const h = y1 - 0.024, hw = w - 0.024, st = 0.12, b = (a, c, p, q, z = 0.021, grain = 0) => B.box(P, a + hw, c + hw, p, q, -z, z, { grain, jit: 1 });
      b(-hw, -hw + st, 0.02, h, 0.021, 1); b(hw - st, hw, 0.02, h, 0.021, 1); b(-hw + st, hw - st, 0.02, 0.24); b(-hw + st, hw - st, 0.95, 1.1); b(-hw + st, hw - st, h - 0.12, h); b(-hw + st, hw - st, 0.24, 0.95, 0.008, 1);
      b(-hw + st + 0.04, -0.03, 0.28, 0.91, 0.015, 1); b(0.03, hw - st - 0.04, 0.28, 0.91, 0.015, 1); b(-0.03, 0.03, 0.24, 0.95, 0.021, 1);
      b(-0.01, 0.01, 1.1, h - 0.12, 0.014, 1); for (const y of [1.37, 1.65]) b(-hw + st, hw - st, y - 0.01, y + 0.01, 0.014);
      for (const [y, q] of [[1.1, 1.37], [1.37, 1.65], [1.65, h - 0.12]]) for (const [a, c] of [[st, hw], [hw, 2 * hw - st]]) B.box('glass', a, c, y, q, -0.001, 0.001, { skip: 'xXyYZ' });
      for (const s of [-1, 1]) latch(B, 2 * hw - 0.06, 1.02, s, 0.021, -1);
      B.box('iron', 2 * hw - 0.1, 2 * hw - 0.02, 1.2, 1.25, 0.021, 0.04); this.kids.position.set(-hw, 0, 0.05);
      this.c = [col(-w, w, 0, 1.1, 0.02, 0.08, { solid: true, ...all }), col(-w, -w + 0.14, 1.1, y1, 0.02, 0.08, all), col(w - 0.14, w, 1.1, y1, 0.02, 0.08, all), col(-w, w, h - 0.12, y1, 0.02, 0.08, all), col(-w, w, 0, y1, -0.1, 0.1, { solid: true })];
    }
    for (const m of B.fold().meshes()) this.kids.add(m);
  }
  frame(B) { const d = this.def, w = d.w / 2; B.box('whiteOut', -w, -w + 0.028, d.y0, d.y1, -0.05, 0.05, { grain: 1 }); B.box('whiteOut', w - 0.028, w, d.y0, d.y1, -0.05, 0.05, { grain: 1 }); B.box('whiteOut', -w, w, d.y1 - 0.028, d.y1, -0.05, 0.05); }
  get sealed() { return this.boards.filter(b => b.done).length >= this.need; }
  // One "board" is a section of planks held by battens, so `need` sections cover the whole opening with slits between planks.
  nextBoard() {
    const last = this.boards[this.boards.length - 1]; if (last && !last.done) return last; if (this.boards.length >= this.need) return null;
    const d = this.def, W = this.world, i = this.boards.length, y0 = d.y0 + (d.y0 ? 0.012 : 0.1), y1 = d.y1 + 0.02, bh = (y1 - y0) / this.need, n = Math.max(1, Math.round(bh / 0.205)), ph = bh / n, L = d.w + 0.3;
    const b = { group: new THREE.Group(), nails: [], done: false, normal: this.normal.clone(), planks: [], colliders: [], index: i };
    b.group.position.set(0, y0 + i * bh + bh / 2, 0.154);
    for (let k = 0; k < n; k++) {
      const gap = 0.012 + rnd() * 0.022, len = L + (rnd() - 0.5) * 0.14, B = new Batch(W.M); B.box('plank', -len / 2, len / 2, -(ph - gap) / 2, (ph - gap) / 2, 0, 0.024, { grain: 1, jit: 1 });
      const m = B.meshes()[0]; m.position.set((rnd() - 0.5) * 0.05, -bh / 2 + (k + 0.5) * ph, rnd() * 0.004); m.rotation.z = (rnd() - 0.5) * 0.022; m.material = W.plankMats[Math.floor(rnd() * 4)]; b.group.add(m); b.planks.push(m);
      const y = b.group.position.y + m.position.y; b.colliders.push(W.localBox(d, -d.w / 2, d.w / 2, y - (ph - gap) / 2, y + (ph - gap) / 2, 0.15, 0.19, { light: true, sight: true }));
    }
    const e = d.w / 2 + 0.055; { const B = new Batch(W.M); for (const s of [-1, 1]) B.box('plank', s * e - 0.04, s * e + 0.04, -bh / 2 + 0.02, bh / 2 - 0.02, 0.026, 0.046, { jit: 1 }); const m = B.meshes()[0]; b.group.add(m); b.planks.push(m); }
    this.g.add(b.group); this.g.updateMatrixWorld(true);
    for (const s of [-1, 1]) {
      const nail = new THREE.Mesh(W.nailGeo, W.M.iron); nail.position.set(s * e, (rnd() - 0.5) * 0.06, 0.046); nail.rotation.set((rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.12, 0); b.group.add(nail);
      b.nails.push({ mesh: nail, depth: 0, pos: nail.getWorldPosition(V()).addScaledVector(this.normal, 0.055) });
    }
    b.group.rotation.z = 0.03 * (i % 2 ? 1 : -1); this.boards.push(b); W.markShadowsDirty(); return b;
  }
  hit(b) {
    const n = b.nails.find(n => n.depth < 1); if (!n) return 'done';
    n.depth += 1 / 3; if (n.depth > 0.99) n.depth = 1; n.mesh.position.z = 0.046 - n.depth * 0.0545; n.pos.copy(n.mesh.getWorldPosition(V())).addScaledVector(this.normal, 0.055); this.rk = Math.max(this.rk, 0.35);
    if (n.depth < 1) return 'hit'; b.group.rotation.z *= 0.25; if (b.nails.some(n => n.depth < 1)) return 'nail'; b.done = true; return 'done';
  }
  tearBoard() {
    const b = this.boards.pop(); if (!b) return null; const W = this.world; W.dropColliders(b.colliders); this.g.updateMatrixWorld(true);
    for (const m of b.planks) { W.scene.attach(m); W.fly(m, this.normal.clone().multiplyScalar(2.2 + rnd() * 1.8).add(V((rnd() - 0.5) * 1.4, 0.8 + rnd() * 1.4, (rnd() - 0.5) * 1.4)), 5); }
    b.group.removeFromParent(); this.rk = 1; W.markShadowsDirty(); return b;
  }
  breakOpen() {
    while (this.boards.length) this.tearBoard(); if (this.open) return; this.open = true; const d = this.def, W = this.world; this.rk = 1;
    if (d.kind === 'window') {
      this.kids.visible = false; const B = new Batch(W.M), w = d.w / 2; this.frame(B); // the frame stays, with teeth of glass in it
      const tri = (x, y, a, b, c) => { const q = [x + b, y + c, 0]; B.quad('glass', [x, y, 0], [x + a, y, 0], q, q, [0, 0, 1], [0, 0, 0, 0, 0, 0, 0, 0]); };
      for (let i = 0; i < 9; i++) { tri(-w + 0.03 + rnd() * (d.w - 0.15), d.y0 + 0.004, 0.05 + rnd() * 0.08, rnd() * 0.08, 0.04 + rnd() * 0.16); tri(-w + 0.03 + rnd() * (d.w - 0.15), d.y1 - 0.03, 0.05 + rnd() * 0.08, rnd() * 0.08, -0.04 - rnd() * 0.12); }
      for (const m of B.meshes()) this.g.add(m);
      const bits = new THREE.Group(); W.scene.add(bits);
      for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(W.shardGeo[i % 5], i % 6 ? W.shardMat : W.M.peel), s = 0.4 + rnd() * 1.1, u = (rnd() - 0.5) * d.w; m.scale.set(s, s, 1); m.position.copy(this.center).add(V(d.nz * u, (rnd() - 0.5) * (d.y1 - d.y0) * 0.9, -d.nx * u)); m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); bits.add(m); W.fly(m, this.normal.clone().multiplyScalar(0.6 + rnd() * 2.8).add(V((rnd() - 0.5) * 1.6, rnd() * 1.2, (rnd() - 0.5) * 1.6)), 9, 0.004, bits); }
    } else { this.swing = 0.001; for (const c of this.c.slice(0, 4)) c.on = false; }
    W.markShadowsDirty();
  }
  rattle(k = 1) { this.rk = Math.max(this.rk, k); }
  update(dt, t) {
    if (this.swing && this.swing < 1) { this.swing = Math.min(1, this.swing + dt * 3.2); this.kids.rotation.y = -smooth(this.swing) * 1.75; this.world.markShadowsDirty(); }
    if (this.rk > 0) {
      this.rk = Math.max(0, this.rk - dt * 2.2); const a = this.rk * this.rk, j = f => Math.sin(t * f) * a, d = this.def; this.g.position.set(d.x + d.nx * j(71) * 0.007, j(83) * 0.004, d.z + d.nz * j(71) * 0.007);
      if (!this.open && d.kind === 'extdoor') this.kids.rotation.y = -Math.abs(j(47)) * 0.025; for (const b of this.boards) b.group.rotation.x = j(61 + b.index * 9) * 0.02;
    }
  }
}

// The house is merged by material, so without help all of it would be drawn from everywhere. Cut the heavy meshes into rooms and the cellar: what is
// out of view, behind a shut door or round a corner is then skipped (see cull). The pieces share their vertex buffers.
const INNER = WALLS.filter(w => !w.out), GAPS = INNER.flatMap(w => w.open.map(o => ({ ...o, axis: w.axis, at: w.at }))), CELLS = [...ROOMS.map(r => r.id), 'under', ''];
function zones(m, cellar) {
  const g = m.geometry, I = g.index.array, P = g.attributes.position.array, n = I.length; if (n < 7500) return [m];
  const Z = CELLS.map(() => []), any = CELLS.length - 1; for (let i = 0; i < n; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, x = (P[a] + P[b] + P[c]) / 3, y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3; let k = any;
    if (y < -0.2 && x > 3.85 && x < 12.15 && z > 0 && z < 5.72) k = any - 1;
    else { const R = ROOMS.findIndex(r => x >= r.x0 - 0.01 && x < r.x1 + 0.01 && z >= r.z0 - 0.01 && z < r.z1 + 0.01), r = ROOMS[R]; // what reaches into the next room, or lines a doorway, belongs to neither
      if (r && Math.min(P[a], P[b], P[c]) > r.x0 - 0.3 && Math.max(P[a], P[b], P[c]) < r.x1 + 0.3 && Math.min(P[a + 2], P[b + 2], P[c + 2]) > r.z0 - 0.3 && Math.max(P[a + 2], P[b + 2], P[c + 2]) < r.z1 + 0.3 && !GAPS.some(o => { const u = o.axis === 'x' ? x : z, w = o.axis === 'x' ? z : x; return Math.abs(w - o.at) < 0.09 && Math.abs(u - o.c) < o.w / 2 + 0.2; })) k = R; }
    Z[k].push(I[i], I[i + 1], I[i + 2]); }
  return Z.flatMap((ix, k) => {
    if (!ix.length) return []; const G = new THREE.BufferGeometry(); for (const a in g.attributes) G.setAttribute(a, g.attributes[a]); G.setIndex(ix); const b = G.boundingBox = new THREE.Box3(), v = V(); for (const i of ix) b.expandByPoint(v.fromArray(P, i * 3)); b.expandByScalar(0.04); b.getBoundingSphere(G.boundingSphere = new THREE.Sphere());
    const o = new THREE.Mesh(G, m.material); o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; o.name = m.name; if (k === any - 1) cellar.push(o); else o.userData.room = CELLS[k]; return [o];
  });
}

export class World {
  // steps: leave the work to the caller, who runs this.steps bit by bit so the loading screen can redraw in between
  constructor(scene, assets, renderer, steps = false) { const s = this.make(scene, assets, renderer); if (steps) this.steps = s; else for (const _ of s); }
  *make(scene, assets, renderer) {
    Object.assign(this, { scene, assets, colliders: [], dirty: 3, flying: [], hides: HIDES, dustK: 0, lampSwing: 0, flickOn: false }); ageShared().wd.value = bakeWood(renderer, assets.tex); const M = this.M = makeMaterials(assets.tex); yield;
    this.plankMats = [0xe8dccb, 0xc4b49f, 0xfbeedb, 0xb09f8b].map(c => { const m = M.plank.clone(); m.color.setHex(c).multiply(new THREE.Color(0.72, 0.7, 0.68)); return age(m, 'WOOD WD'); });
    this.nailGeo = (() => { const B = new Batch(M); B.cyl('iron', [0, 0, -0.03], [0, 0, 0.055], 0.0028, 0.0028, 6); B.cyl('iron', [0, 0, 0.053], [0, 0, 0.057], 0.0075, 0.0075, 10); return B.geometry('iron'); })();
    this.shardGeo = Array.from({ length: 5 }, () => { const g = new THREE.BufferGeometry(), a = 0.05 + rnd() * 0.06; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, a, rnd() * 0.03, 0, rnd() * a, 0.04 + rnd() * 0.07, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, .1, 0, 0, .1], 2)); g.computeVertexNormals(); return g; });
    this.shardMat = new THREE.MeshStandardMaterial({ color: 0x9fb0b2, roughness: 0.3, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });

    const B = new Batch(M), C = new Batch(M); buildWalls(B, this.colliders); buildShell(B, this.colliders); yield; buildFittings(B, C, this.colliders); M.paper.map = paperTexture(); yield; const Low = new Batch(M); buildClutter(B, Low); buildHirsi(B, Low, this.colliders); yield;
    this.house = new THREE.Group(); this.house.name = 'house'; this.low = Low.fold(['brass', 'iron', 'chrome']).meshes(); const under = []; for (const m of [...B.meshes().flatMap(m => zones(m, under)), ...this.low]) this.house.add(m); this.low.push(...under);
    this.upper = this.house.children.filter(m => !this.low.includes(m) && ['paint', 'card', 'cloth', 'fringe', 'rag', 'paper', 'fridge', 'cab', 'counter', 'enamel', 'linen', 'glass', 'rug', 'rugEdge', 'wallA', 'log', 'logLime', 'boards', 'planks', 'ceilWood', 'beam', 'lime', 'soot', 'fresh', 'web'].includes(m.name.slice(7)));
    this.skin = this.house.children.filter(m => m.name === 'static:logRed'); // the outside of the house: nobody indoors can see it
    this.sway = { value: 0 }; this.swayK = { value: 1 };
    const swayed = s => { s.uniforms.uT = this.sway; s.uniforms.uK = this.swayK; s.vertexShader = 'uniform float uT,uK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float fall=clamp(1.-uv.y/2.9,0.,1.); transformed+=normal*uK*fall*fall*(sin(uT*.9+position.x*2.1+position.z*1.7)*.02+sin(uT*2.3+uv.x*5.)*.006);'); };
    for (const k of ['curtain', 'shower']) { const m = M[k], aged = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = function (s, r) { swayed(s); aged.call(this, s, r); }; m.customProgramCacheKey = () => key + '|sway'; m.userData.sways = true; }
    for (const m of C.meshes().flatMap(m => zones(m, this.low))) { this.house.add(m); if (!this.low.includes(m)) this.upper.push(m); } scene.add(this.house); yield;
    Object.assign(this, buildLand(scene, M, assets.tex)); yield; { // sectors of the forest that throw no shadow are drawn only through an opening that can be seen from here. forest.js decides by view; this adds the inner walls
      const T = this.land.children.filter(m => m.isMesh && !m.castShadow && m.name !== 'sky' && !m.isInstancedMesh && /^trees/.test(m.name)).map(m => { m.updateMatrixWorld(true); m.geometry.boundingSphere || m.geometry.computeBoundingSphere(); const s = m.geometry.boundingSphere.clone().applyMatrix4(m.matrixWorld); return { m, x: s.center.x, z: s.center.z, r: s.radius }; }), E = ENTRIES.map(e => ({ id: e.id, x: e.x, z: e.z, dx: e.axis === 'x' ? e.w / 2 + 0.12 : 0, dz: e.axis === 'x' ? 0 : e.w / 2 + 0.12, nx: e.nx, nz: e.nz }));
      this.woods = out => { const c = this.eye; for (const t of T) { let on = !out || !c; if (!on) for (const e of E) { if (!out.has(e.id)) continue; const ax = e.x - e.dx - c.x, az = e.z - e.dz - c.z, bx = e.x + e.dx - c.x, bz = e.z + e.dz - c.z, s = Math.sign(ax * bz - az * bx) || 1, la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), px = t.x - c.x, pz = t.z - c.z; // inside the wedge from the eye through the opening?
        if (Math.min(la, lb) < 0.9 || ((ax * pz - az * px) * s / la > -t.r - 0.3 && (px * bz - pz * bx) * s / lb > -t.r - 0.3 && (px - (e.x - c.x)) * -e.nx + (pz - (e.z - c.z)) * -e.nz > -t.r)) { on = true; break; } } on ? t.m.layers.enable(0) : t.m.layers.disable(0); } }; }
    this.buildLamps(); yield; this.buildProps(); yield; bakePlan(ageShared().plan.value, this.colliders, this.props.filter(p => !p.cellar && !p.def.solid && p.box.min.y < 0.06 && p.box.max.y > 0.04).map(p => p.box));
    // what stands on the kitchen table and the desk keeps the light off the cloth round its foot
    [[9.62, 7.7, 0.075], [10.25, 7.66, 0.075], [10.98, 7.2, 0.072], [10.02, 7.33, 0.034], [11.05, 7.62, 0.034], [9.42, 7.42, 0.034], [9.72, 7.28, 0.036], [10.12, 7.48, 0.018], [10.17, 7.5, 0.018], [11.2, 7.38, 0.05], [10.42, 7.36, 0.06], [10.55, 7.3, 0.07], [9.98, 0.9, 0.034], [9.82, 0.42, 0.018], [10.16, 0.4, 0.045], [10.95, 0.52, 0.12]].forEach((v, i) => ageShared().ct.value[i].set(...v)); this.buildLights(renderer);
    yield; this.hideParts = HIDE_PARTS.map(d => new HidePart(this, d)); this.cellarY = CELLAR_Y;
    this.doors = {}; for (const W of WALLS) for (const o of W.open) if (o.kind === 'door') this.doors[o.id] = new Door(this, W, o);
    this.entries = {}; for (const d of ENTRIES) this.entries[d.id] = new Entry(this, d);
    yield; this.buildItems(); this.buildDust(); this.buildGrids(); this.setAmbient({});
  }
  localBox(d, x0, x1, y0, y1, z0, z1, o) { // entry space (z inward) to a world collider
    const p = [[x0, z0], [x1, z1]].map(([x, z]) => [d.x + d.nz * x + d.nx * z, d.z - d.nx * x + d.nz * z]);
    const c = { x0: Math.min(p[0][0], p[1][0]), x1: Math.max(p[0][0], p[1][0]), y0, y1, z0: Math.min(p[0][1], p[1][1]), z1: Math.max(p[0][1], p[1][1]), solid: false, light: false, sight: false, on: true, tag: 'entry', ...o }; this.colliders.push(c); return c;
  }
  dropColliders(list) { for (const c of list) { const i = this.colliders.indexOf(c); if (i >= 0) this.colliders.splice(i, 1); } }
  fly(mesh, vel, spin, rest = 0.016) { this.flying.push({ mesh, vel, rot: V((rnd() - 0.5) * spin, (rnd() - 0.5) * spin, (rnd() - 0.5) * spin), rest, n: 0 }); }

  buildProps() {
    const box = new THREE.Box3(), v = V(); let photos = 0; this.props = [];
    for (const p of PROPS) {
      const o = this.assets.models[p.m].clone(); o.position.set(...p.at); o.rotation.y = p.ry; o.scale.setScalar(p.s || 1); o.name = p.m; if (p.rot) o.rotation.set(...p.rot);
      this.wear(o, p); o.updateMatrixWorld(true); box.setFromObject(o, true); box.getSize(v); const big = Math.max(v.x, v.y, v.z) > 0.3;
      o.traverse(m => { if (!m.isMesh) return; if (/artwork/.test(m.material.name)) m.material = new THREE.MeshStandardMaterial({ map: this.photo(photos++ % 4), roughness: 0.55, name: 'photo' }); const tr = m.material.transparent && !/bristle/.test(m.material.name); if (!tr && m.material.transparent) { m.material.transparent = false; m.material.alphaTest = 0.4; m.material.roughness = 0.9; } m.castShadow = big && !tr; m.receiveShadow = true; if (tr) { m.material.depthWrite = false; m.material.opacity = Math.min(m.material.opacity, 0.07); m.material.roughness = 0.12; } else { m.material.shadowSide = THREE.BackSide; if (!m.material.userData.aged) { m.material.userData.aged = 1; if (p.c) m.material.color.multiplyScalar(p.c); if (p.hue) m.material.color.setRGB(...p.hue); age(m.material, p.m === 'painted_wooden_table' ? 'PROP DESK' : p.m === 'rubber_boots' ? 'PROP MUD' : p.dull ? 'PROP DULL' : p.chip ? 'PROP CHIP' : 'PROP'); } } });
      const home = roomAt(p.at[0], p.at[2], p.at[1])?.id;
      this.house.add(o); this.props.push({ def: p, room: { bedroom: 'dBed', bath: 'dBath', study: 'dStudy' }[home], home, obj: o, box: box.clone(), cellar: p.at[1] < -0.5, far: Math.max(v.x, v.y, v.z) < 0.24 ? 4.5 : Math.max(v.x, v.y, v.z) < 0.5 ? 7 : 99 });
      if (p.solid) {
        const a = Math.abs(Math.sin(p.ry * 2)) > 0.12 ? 0.9 : 1, [cx, cz, hx, hz] = p.col || [(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2, v.x / 2 * a, v.z / 2 * a], thin = THIN.has(p.m);
        this.colliders.push({ x0: cx - hx, x1: cx + hx, y0: box.min.y, y1: p.top ? p.top + p.at[1] : box.max.y, z0: cz - hz, z1: cz + hz, solid: true, light: !thin, sight: !thin, on: true, tag: p.m });
      }
    }
  }
  // A scanned model is one perfect copy of itself. What stands in the house has been leant on, dropped and rained on: bend it, each piece differently.
  wear(o, p) {
    const k = p.at[0] * 7.3 + p.at[2] * 3.1, inv = new THREE.Matrix4(), v = V(), e1 = V(), e2 = V(), n = V(), q = V(), f = {
      cardboard_box_01: (v, b) => { const x = v.x / b.x, y = v.y / b.y, z = v.z / b.z, side = Math.sin(Math.max(0, Math.min(1, y)) * Math.PI); v.x += Math.sign(x) * side * 0.022 * (1 - z * z) * (Math.abs(x) > 0.8 ? 1 : 0.4) * (1 + 0.6 * Math.sin(k)); v.z += Math.sign(z) * side * 0.018 * (1 - x * x) * (Math.abs(z) > 0.8 ? 1 : 0.4); v.y -= y * (0.005 * (1 - x * x) * (1 - z * z) + 0.045 * Math.exp(-((x - Math.cos(k * 3)) ** 2 + (z - Math.sin(k * 5)) ** 2) * 5)); v.x += v.y * 0.05 * Math.sin(k * 2); v.z += v.y * 0.04 * Math.cos(k); v.x += 0.004 * Math.sin(y * 9 + k + z * 4); },
      vintage_wooden_drawer_01: v => { // six drawers that no longer agree: one hangs out askew, one stands open a finger, a pull has come off one screw, another is gone
        const X = v.x, Y = v.y, mid = Math.abs(X) < 0.2545 && Math.abs(Math.abs(X) - 0.23) > 0.0045, right = X > 0.2955 && X < 0.8145, left = X < -0.2955 && X > -0.8145, lo = Y > 0.126 && Y < 0.5645, hi = Y > 0.5555 && Y < 0.994;
        if (v.z > 0.366 && left && hi && X < -0.43 && X > -0.67 && Y > 0.73 && Y < 0.85) { const dx = X + 0.645, dy = Y - 0.75; v.x = -0.645 + dx * 0.86 + dy * 0.5; v.y = 0.75 - dx * 0.5 + dy * 0.86; v.z += 0.006; }
        else if (v.z > 0.405 && right && lo && X > 0.43 && X < 0.67 && Y > 0.29 && Y < 0.42) v.z -= 0.2;
        else if (mid && lo) { const d = 0.075 + 0.07 * (X + 0.25); v.y -= 0.03 * Math.max(0, v.z + 0.1); v.x += (v.z - 0.3) * 0.05; v.z += d; }
        else if (left && lo && Math.abs(X + 0.8) > 0.006 && Math.abs(X + 0.31) > 0.006) { v.z += 0.02 - 0.03 * (X + 0.55); v.y += 0.012 * (X + 0.55); }
        else if (right && hi && Math.abs(X - 0.31) > 0.006 && Math.abs(X - 0.795) > 0.006) v.z -= 0.03 - 0.02 * (X - 0.55);
      },
      Television_01: (v, b) => { const x = v.x / b.x, y = v.y / b.y; v.x += v.y * 0.022 + 0.0025 * Math.sin(y * 7); v.y += -0.004 * (1 - x * x) * y + v.x * 0.012; },
      rubber_boots: (v, b) => { const c = v.x < -0.3 ? -0.4 : -0.2, h = Math.max(0, v.y - 0.12); const cr = 0.0045 * Math.sin(v.y * 230 + v.x * 20) * Math.exp(-(((v.y - 0.125) / 0.03) ** 2)); v.z += cr; if (c < -0.3) { v.z = v.z * (1 - Math.min(0.3, h * 1.3)); v.z -= h * h * 1.6; v.x = v.x + 0.06 + h * h * 0.9; v.y -= h * h * 0.6; v.z += 0.012 * Math.exp(-(((v.y - 0.2) / 0.02) ** 2)); } else { const x = v.x - c, z = v.z; v.x = c + x * 0.96 + z * 0.24 + 0.012; v.z = z * 0.96 - x * 0.24 + 0.05; v.x += h * h * 1.3 - 0.01; v.y -= h * h * 0.8; v.z += h * h * 0.9; v.x += 0.006 * Math.sin(v.y * 42) * Math.min(1, h * 12); } v.x += 0.3; },
    }[p.m]; const smooth = p.m === 'spinning_wheel_01'; if (!f && !smooth) return;
    if (p.m === 'rubber_boots') { const m = []; o.traverse(q => q.isMesh && m.push(q)); for (const q of m.slice(1)) q.removeFromParent(); } // the file holds two pairs: one is enough
    o.updateMatrixWorld(true); inv.copy(o.matrixWorld).invert(); const b = new THREE.Box3(), meshes = []; o.traverse(m => { if (m.isMesh) meshes.push(m); }); for (const m of meshes) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); } const half = V(Math.max(b.max.x, -b.min.x), b.max.y, Math.max(b.max.z, -b.min.z));
    for (const m of meshes) {
      const g = m.geometry.clone(), P = g.attributes.position, N = g.attributes.normal, to = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), back = to.clone().invert(), nt = new THREE.Matrix3().getNormalMatrix(to), nb = new THREE.Matrix3().getNormalMatrix(back), A = new Float32Array(P.count * 3), B = new Float32Array(P.count * 3);
      if (smooth) { const M = new Map(), key = i => `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`; for (let i = 0; i < P.count; i++) { const s = key(i); (M.get(s) || M.set(s, []).get(s)).push(i); } for (const l of M.values()) for (const i of l) { n.set(0, 0, 0); q.fromBufferAttribute(N, i); for (const j of l) { v.fromBufferAttribute(N, j); if (v.dot(q) > 0.25) n.add(v); } n.normalize(); B.set([n.x, n.y, n.z], i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(B, 3)); m.geometry = g; continue; }
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(to); n.fromBufferAttribute(N, i).applyMatrix3(nt).normalize(); e1.set(n.y, n.z, -n.x).cross(n).normalize(); e2.crossVectors(n, e1); const h = 0.003; e1.multiplyScalar(h).add(v); e2.multiplyScalar(h).add(v); f(v, half); f(e1, half); f(e2, half); e1.sub(v); e2.sub(v); n.crossVectors(e1, e2).normalize();
        v.applyMatrix4(back); n.applyMatrix3(nb).normalize(); A.set([v.x, v.y, v.z], i * 3); B.set([n.x, n.y, n.z], i * 3);
      }
      g.setAttribute('position', new THREE.BufferAttribute(A, 3)); g.setAttribute('normal', new THREE.BufferAttribute(B, 3)); g.computeBoundingBox(); g.computeBoundingSphere(); m.geometry = g;
    }
  }
  // Old family photographs for the hanging frames: studio portraits, sepia, gone soft and spotted. The last one has somebody extra in it.
  photo(n) {
    const W = 384, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), L = (v, a = 1) => `rgba(${Math.round(v * 1.0)},${Math.round(v * 0.86)},${Math.round(v * 0.64)},${a})`, blob = (cx, cy, rx, ry, v, a = 1, rot = 0, soft = 0.0) => { x.save(); x.translate(cx, cy); x.rotate(rot); x.scale(rx, ry); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, L(v, a)); g.addColorStop(Math.max(0.01, 1 - soft), L(v, a)); g.addColorStop(1, L(v, 0)); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); };
    // painted studio backdrop: clouds, a darker foot, a carpet
    x.fillStyle = L(96); x.fillRect(0, 0, W, H); for (let i = 0; i < 46; i++) blob(rnd() * W, rnd() * 400, 50 + rnd() * 90, 30 + rnd() * 60, 60 + rnd() * 90, 0.16, rnd() * 3, 1); { const g = x.createLinearGradient(0, 380, 0, H); g.addColorStop(0, L(50, 0)); g.addColorStop(0.3, L(46, 0.75)); g.addColorStop(1, L(24, 0.95)); x.fillStyle = g; x.fillRect(0, 380, W, 132); }
    const poly = (pts, v, a = 1) => { x.fillStyle = typeof v === 'number' ? L(v, a) : v; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); };
    const head = (cx, cy, r, { old = 0, hair = 40, woman = 0, beard = 0, wrong = 0, skin = 172 } = {}) => { // lit from the upper left
      x.save(); x.beginPath(); x.ellipse(cx, cy, r * 0.76, r * (wrong ? 1.22 : 1), 0, 0, 7); x.save(); const g = x.createRadialGradient(cx - r * 0.3, cy - r * 0.2, r * 0.1, cx, cy, r * 1.15); g.addColorStop(0, L(skin)); g.addColorStop(0.6, L(skin * 0.8)); g.addColorStop(1, L(skin * 0.4)); if (!wrong) { blob(cx - r * 0.77, cy + r * 0.05, r * 0.13, r * 0.24, skin * 0.68); blob(cx + r * 0.77, cy + r * 0.05, r * 0.13, r * 0.24, skin * 0.42); } x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, r * 0.76, r * (wrong ? 1.22 : 1), 0, 0, 7); x.fill(); x.clip();
      blob(cx + r * 0.62, cy + r * 0.2, r * 0.5, r * 0.95, skin * 0.28, 0.6, 0, 0.9);
      for (const s of [-1, 1]) { const ex = cx + s * r * 0.31, ey = cy - r * 0.03; if (wrong) { blob(ex + s * r * 0.04, ey + r * 0.06, r * 0.27, r * 0.17, 8, 1, s * 0.5, 0.25); continue; } blob(ex, ey - r * 0.03, r * 0.25, r * 0.17, skin * 0.3, 0.62, 0, 0.8); blob(ex, ey, r * 0.12, r * 0.05, skin * 0.95, 0.9); blob(ex + r * 0.01, ey, r * 0.06, r * 0.06, 14); x.strokeStyle = L(hair * 0.8, 0.9); x.lineWidth = r * (woman ? 0.05 : 0.085); x.beginPath(); x.moveTo(ex - r * 0.17, ey - r * 0.16); x.quadraticCurveTo(ex, ey - r * 0.25, ex + r * 0.17, ey - r * 0.16); x.stroke(); x.strokeStyle = L(24, 0.9); x.lineWidth = r * 0.03; x.beginPath(); x.arc(ex, ey + r * 0.05, r * 0.13, 3.7, 5.7); x.stroke(); if (old) { x.strokeStyle = L(skin * 0.5, 0.5); x.beginPath(); x.arc(ex, ey + r * 0.02, r * 0.17, 0.5, 2.6); x.stroke(); } }
      if (!wrong) { blob(cx + r * 0.12, cy + r * 0.2, r * 0.1, r * 0.26, skin * 0.4, 0.5, -0.12, 0.7); blob(cx - r * 0.02, cy + r * 0.22, r * 0.07, r * 0.2, skin * 1.12, 0.6, 0, 0.8); blob(cx + r * 0.02, cy + r * 0.38, r * 0.15, r * 0.05, skin * 0.3, 0.75, 0, 0.7); x.strokeStyle = L(skin * 0.26, 0.95); x.lineWidth = r * 0.045; x.beginPath(); x.moveTo(cx - r * 0.24, cy + r * 0.59); x.quadraticCurveTo(cx, cy + r * 0.575, cx + r * 0.24, cy + r * 0.6); x.stroke(); blob(cx, cy + r * 0.67, r * 0.2, r * 0.05, skin * 0.5, 0.5, 0, 0.7); if (old) for (const s of [-1, 1]) { x.strokeStyle = L(skin * 0.4, 0.5); x.lineWidth = r * 0.03; x.beginPath(); x.moveTo(cx + s * r * 0.17, cy + r * 0.32); x.quadraticCurveTo(cx + s * r * 0.36, cy + r * 0.45, cx + s * r * 0.33, cy + r * 0.68); x.stroke(); } if (beard) { blob(cx, cy + r * 0.47, r * 0.33, r * 0.09, beard, 0.95, 0, 0.5); for (let i = 0; i < 70; i++) blob(cx + (rnd() - 0.5) * r * 1.2, cy + r * (0.66 + rnd() * 0.4), r * 0.1, r * 0.14, beard * (0.6 + rnd() * 0.8), 0.35, 0, 0.6); } }
      else { x.strokeStyle = L(60, 0.6); x.lineWidth = r * 0.03; x.beginPath(); x.moveTo(cx - r * 0.1, cy + r * 0.78); x.lineTo(cx + r * 0.1, cy + r * 0.78); x.stroke(); }
      x.restore(); if (!wrong) { x.beginPath(); x.moveTo(cx - r * 0.8, cy - r * 0.02); x.bezierCurveTo(cx - r * 0.98, cy - r * 1.05, cx - r * 0.3, cy - r * 1.24, cx + r * 0.05, cy - r * 1.18); x.bezierCurveTo(cx + r * 0.75, cy - r * 1.14, cx + r * 0.95, cy - r * 0.6, cx + r * 0.79, cy - r * 0.02); if (woman) x.bezierCurveTo(cx + r * 0.72, cy - r * 0.42, cx + r * 0.35, cy - r * 0.62, cx, cy - r * 0.78); else x.bezierCurveTo(cx + r * 0.7, cy - r * 0.45, cx + r * 0.55, cy - r * 0.6, cx + r * 0.3, cy - r * 0.62); x.bezierCurveTo(cx - r * 0.35, cy - r * 0.62, cx - r * 0.7, cy - r * 0.42, cx - r * 0.8, cy - r * 0.02); x.fillStyle = L(hair); x.fill(); x.strokeStyle = L(hair * 1.9, 0.35); x.lineWidth = 1; for (let i = 0; i < 12; i++) { x.beginPath(); x.arc(cx - r * 0.05, cy - r * 0.1, r * (0.82 + i * 0.022), 3.5 + rnd() * 0.5, 4.6 + rnd() * 0.9); x.stroke(); } if (woman) blob(cx + r * 0.1, cy - r * 1.22, r * 0.36, r * 0.24, hair, 1, 0, 0.15); } x.restore(); };
    const suit = (cx, top, s, v, { sit = 0, h = 300, shirt = 176 } = {}) => { // shoulders, sleeves, lapels, waistcoat, tie
      const g = x.createLinearGradient(cx - 80 * s, 0, cx + 80 * s, 0); g.addColorStop(0, L(v * 1.5)); g.addColorStop(0.35, L(v * 1.15)); g.addColorStop(1, L(v * 0.45)); poly([[cx - 16 * s, top - 6 * s], [cx - 60 * s, top + 16 * s], [cx - 74 * s, top + 40 * s], [cx - 82 * s, top + 150 * s], [cx - 62 * s, top + h * 0.6 * s], [cx - 50 * s, top + h * s], [cx + 50 * s, top + h * s], [cx + 62 * s, top + h * 0.6 * s], [cx + 82 * s, top + 150 * s], [cx + 74 * s, top + 40 * s], [cx + 60 * s, top + 16 * s], [cx + 16 * s, top - 6 * s]], g);
      poly([[cx - 15 * s, top - 14 * s], [cx + 15 * s, top - 14 * s], [cx + 19 * s, top + 8 * s], [cx, top + 74 * s], [cx - 19 * s, top + 8 * s]], shirt); poly([[cx - 5 * s, top + 8 * s], [cx + 5 * s, top + 8 * s], [cx + 8 * s, top + 60 * s], [cx, top + 74 * s], [cx - 7 * s, top + 60 * s]], v * 0.7); poly([[cx - 19 * s, top - 4 * s], [cx - 34 * s, top + 26 * s], [cx - 25 * s, top + 32 * s], [cx - 2 * s, top + 82 * s], [cx - 12 * s, top + 30 * s]], v * 1.7); poly([[cx + 19 * s, top - 4 * s], [cx + 34 * s, top + 26 * s], [cx + 25 * s, top + 32 * s], [cx + 2 * s, top + 82 * s], [cx + 12 * s, top + 30 * s]], v * 0.95); x.strokeStyle = L(v * 0.3, 0.8); x.lineWidth = 1.6 * s; for (const q of [-1, 1]) { x.beginPath(); x.moveTo(cx + q * 50 * s, top + 52 * s); x.quadraticCurveTo(cx + q * 47 * s, top + 110 * s, cx + q * 53 * s, top + 170 * s); x.stroke(); } x.beginPath(); x.moveTo(cx, top + 80 * s); x.lineTo(cx + 3 * s, top + h * 0.62 * s); x.stroke(); for (let i = 0; i < 3; i++) blob(cx + 6 * s, top + (96 + i * 26) * s, 2.6 * s, 2.6 * s, v * 2.4); for (let i = 0; i < 9; i++) blob(cx + (rnd() - 0.5) * 110 * s, top + (60 + rnd() * 160) * s, 16 * s, 5 * s, rnd() < 0.5 ? v * 1.9 : v * 0.4, 0.3, rnd() * 3, 1); };
    const dress = (cx, top, s, v, h) => { const g = x.createLinearGradient(cx - 70 * s, 0, cx + 70 * s, 0); g.addColorStop(0, L(v * 1.3)); g.addColorStop(0.5, L(v)); g.addColorStop(1, L(v * 0.5)); poly([[cx - 13 * s, top - 6 * s], [cx - 50 * s, top + 16 * s], [cx - 64 * s, top + 66 * s], [cx - 50 * s, top + 118 * s], [cx - 40 * s, top + 130 * s], [cx - 82 * s, top + h * s], [cx + 82 * s, top + h * s], [cx + 40 * s, top + 130 * s], [cx + 50 * s, top + 118 * s], [cx + 64 * s, top + 66 * s], [cx + 50 * s, top + 16 * s], [cx + 13 * s, top - 6 * s]], g); poly([[cx - 17 * s, top - 8 * s], [cx + 17 * s, top - 8 * s], [cx + 22 * s, top + 8 * s], [cx, top + 20 * s], [cx - 22 * s, top + 8 * s]], 176); blob(cx, top + 14 * s, 4 * s, 5 * s, 40); for (let i = 0; i < 9; i++) { x.strokeStyle = L(i % 2 ? v * 0.45 : v * 1.5, 0.45); x.lineWidth = 2.5 * s; x.beginPath(); x.moveTo(cx + (i - 4) * 8 * s, top + 132 * s); x.lineTo(cx + (i - 4) * 19 * s, top + h * s); x.stroke(); } };
    const hand = (cx, cy, s, a = 0) => { blob(cx, cy, 13 * s, 8 * s, 150, 1, a, 0.15); x.strokeStyle = L(70, 0.7); x.lineWidth = 1.1; for (let i = -1; i < 2; i++) { x.beginPath(); x.moveTo(cx + 2 * s, cy + i * 3.4 * s); x.lineTo(cx + 12 * s, cy + i * 3.2 * s + 1); x.stroke(); } };
    x.filter = 'blur(0.7px)'; const neck = (cx, y, r) => blob(cx, y, r * 0.42, r * 0.7, 112, 1, 0, 0.1);
    if (n === 1) { neck(192, 262, 62); suit(192, 292, 1.72, 34, { h: 160 }); head(192, 190, 76, { old: 1, hair: 112, beard: 120 }); }
    else if (n === 3) { neck(186, 262, 58); dress(186, 298, 1.7, 40, 220); head(186, 196, 70, { old: 1, woman: 1, hair: 92 }); }
    else {
      if (n === 2) { x.filter = 'blur(4px)'; x.globalAlpha = 0.62; blob(300, 236, 24, 150, 44, 0.9, 0, 0.5); blob(300, 150, 9, 34, 60, 0.9, 0, 0.3); head(301, 104, 29, { wrong: 1, skin: 100 }); x.globalAlpha = 1; x.filter = 'blur(0.7px)'; }
      suit(128, 176, 1.02, 36, { h: 320 }); neck(128, 160, 32); suit(128, 176, 1.02, 36, { h: 320 }); head(128, 124, 37, { hair: 34, beard: n ? 0 : 38 }); dress(232, 226, 0.98, n ? 92 : 62, 300); neck(232, 212, 30); dress(232, 226, 0.98, n ? 92 : 62, 300); if (n) head(232, 178, 33, { woman: 1, hair: 50 }); else for (const [a, b, k] of [[0, 0, 1], [6, 1.5, 0.5], [11, 2, 0.4], [-4, 0, 0.35]]) { x.globalAlpha = k; head(232 + a, 178 + b, 33, { woman: 1, hair: 50 }); x.globalAlpha = 1; } /* she moved while the plate was exposed */ hand(206, 372, 0.9, 0.3); hand(226, 366, 0.9, -0.3); hand(70, 352, 0.85, 1.2);
      if (n === 2) { dress(176, 372, 0.62, 170, 220); neck(176, 362, 18); dress(176, 372, 0.62, 170, 220); head(176, 340, 22, { woman: 1, hair: 74, skin: 186 }); }
    }
    x.filter = 'none'; { // a slow lens and a soft print: small detail melts, the lights bleed
      const s = document.createElement('canvas'); s.width = W; s.height = H; const y = s.getContext('2d'); y.filter = 'blur(1.7px)'; y.drawImage(c, 0, 0); y.filter = 'blur(9px)'; y.globalAlpha = 0.3; y.drawImage(c, 0, 0); y.filter = 'none'; y.globalAlpha = 1; x.drawImage(s, 0, 0); }
    // a long life behind glass: fading from the edges, foxing, creases, silver
    { const g = x.createRadialGradient(185, 230, 90, 192, 256, 330); g.addColorStop(0, L(140, 0)); g.addColorStop(0.7, L(120, 0.2)); g.addColorStop(1, L(150, 0.55)); x.fillStyle = g; x.fillRect(0, 0, W, H); } for (let i = 0; i < 60; i++) blob(rnd() * W, rnd() * H, 1 + rnd() * 5, 1 + rnd() * 5, 50 + rnd() * 40, 0.2, 0, 0.8); x.strokeStyle = L(215, 0.4); x.lineWidth = 0.8; for (let i = 0; i < 7; i++) { x.beginPath(); const a = rnd() * W, b = rnd() * H; x.moveTo(a, b); x.quadraticCurveTo(a + rnd() * 60 - 30, b + 30, a + rnd() * 90 - 45, b + 30 + rnd() * 90); x.stroke(); }
    const I = x.getImageData(0, 0, W, H); for (let i = 0; i < I.data.length; i += 4) { const v = (rnd() - 0.5) * 20; for (let k = 0; k < 3; k++) I.data[i + k] = (I.data[i + k] - 100) * 1.12 + 112 + v * 0.7; } x.putImageData(I, 0, 0); x.strokeStyle = '#a89c82'; x.lineWidth = 34; x.strokeRect(0, 0, W, H);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.repeat.set(1 / 0.671, 1); t.offset.set(-0.1645 / 0.671, 0); return t;
  }
  buildLamps() {
    const M = this.M; this.lamps = [];
    for (const [x, z, y, L] of [[2.2, 2.1, H, 0.5], [5.75, 2.6, H, 0.12], [10.7, 2.2, H, 0.5], [3.0, 4.9, H, 0.22], [9.4, 4.9, H, 0.22], [3.6, 7.8, H, 0.55], [10.3, 7.45, H, 0.75], [9.9, 3.9, -SLAB - 0.02, 0.45]]) {
      const g = new THREE.Group(); g.position.set(x, y, z); const B = new Batch(M);
      B.lathe('white', [[0, -0.03], [0.012, -0.03], [0.05, -0.02], [0.055, 0]], [0, 0, 0], 16); B.cyl('dark', [0, 0, 0], [0, -L, 0], 0.004, 0.004, 6); B.cyl('brass', [0, -L - 0.05, 0], [0, -L, 0], 0.016, 0.016, 10);
      if (y > 0) B.lathe(L > 0.3 ? 'enamel' : 'shade', L > 0.3 ? [[0.176, -L - 0.128], [0.181, -L - 0.13], [0.182, -L - 0.124], [0.172, -L - 0.112], [0.12, -L - 0.082], [0.062, -L - 0.05], [0.044, -L - 0.022], [0.04, -L + 0.012], [0.02, -L + 0.022]] : [[0.05, -L - 0.17], [0.092, -L - 0.15], [0.108, -L - 0.105], [0.094, -L - 0.06], [0.05, -L - 0.035], [0.046, -L]], [0, 0, 0], 28);
      if (y > 0) B.lathe(L > 0.3 ? 'enamel' : 'shade', L > 0.3 ? [[0.017, -L + 0.0195], [0.0375, -L + 0.0105], [0.0415, -L - 0.023], [0.0595, -L - 0.0522], [0.118, -L - 0.0842], [0.17, -L - 0.114], [0.1775, -L - 0.1245], [0.176, -L - 0.128]] : [[0.0445, -L - 0.002], [0.0485, -L - 0.036], [0.0922, -L - 0.061], [0.1062, -L - 0.105], [0.0905, -L - 0.149], [0.05, -L - 0.17]], [0, 0, 0], 28); // the inside: enamel is one-sided
      B.lathe('bulb', [...Array.from({ length: 15 }, (_, i) => { const a = i / 14 * 2.35; return [0.03 * Math.sin(a), -L - 0.105 - 0.03 * Math.cos(a)]; }), [0.0185, -L - 0.076], [0.0155, -L - 0.066], [0.014, -L - 0.05]], [0, 0, 0], 32); { const q = rnd() * 6, el = 0.05 + rnd() * 0.07, tx = (rnd() - 0.5) * 0.26, tz = (rnd() - 0.5) * 0.26, dent = rnd() * 6; for (const k of ['enamel', 'shade']) { const p = B.b.get(k)?.p; if (p) for (let i = 0; i < p.length; i += 3) { const X = p[i], Z = p[i + 2], r = Math.hypot(X, Z), a = Math.atan2(Z, X), e = Math.max(0, (r - 0.05) / 0.13), w = ((a - dent + 9.42) % 6.28) - 3.14, m = 1 + e * (el * Math.cos(2 * a + q) + 0.02 * Math.sin(3 * a + q * 2) - 0.1 * Math.exp(-((w / 0.28) ** 2))); p[i] = X * m; p[i + 2] = Z * m; p[i + 1] += e * (0.007 * Math.sin(2 * a + dent) + 0.009 * Math.exp(-((w / 0.3) ** 2))) + X * tx + Z * tz; } } } // shades get knocked: a bent rim, a dent, never quite level
      for (const m of B.fold().meshes()) g.add(m); this.scene.add(g); this.lamps.push({ g, ph: x * 3 + z, y: y - L - 0.15 });
    }
    this.lampLight = new THREE.PointLight(0xffb878, 0, 7, 1.6); this.lampLight.position.set(3, 2, 4.9); this.scene.add(this.lampLight);
    const c = document.createElement('canvas'); c.width = 128; c.height = 96; const x = c.getContext('2d'), I = x.createImageData(128, 96); for (let i = 0; i < I.data.length; i += 4) { const v = rnd() * 255; I.data[i] = v * 0.85; I.data[i + 1] = v * 0.95; I.data[i + 2] = v; I.data[i + 3] = 255; } x.putImageData(I, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
    this.tv = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.27), new THREE.MeshBasicMaterial({ map: t, color: 0x9fb4d0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.tv.position.set(6.105, 0.97, 7.25); this.tv.rotation.y = -Math.PI / 2; this.tv.visible = false; this.scene.add(this.tv);
    this.tvLight = new THREE.PointLight(0x9fb8e0, 0, 5, 1.8); this.tvLight.position.set(5.6, 1.0, 7.3); this.scene.add(this.tvLight);
  }
  buildLights(renderer) {
    const m = this.moon = new THREE.DirectionalLight(0x9db8e6, 1), aim = V(-0.55, 0.42, 0.72).normalize(); m.position.set(6.5, 1, 5).addScaledVector(aim, 30); m.target.position.set(6.5, 1, 5); m.castShadow = true;
    const s = m.shadow; s.mapSize.set(2048, 2048); Object.assign(s.camera, { left: -9.5, right: 9.5, top: 7, bottom: -7, near: 12, far: 48 }); s.bias = -0.0006; s.normalBias = 0.02; s.autoUpdate = false; s.needsUpdate = true;
    this.scene.add(m, m.target); this.hemi = new THREE.HemisphereLight(0x8fa6c8, 0x4a423a, 1); this.scene.add(this.hemi);
    if (renderer) { // reflections: a dim box with a few window-shaped lights
      const S = new THREE.Scene(); S.add(new THREE.Mesh(new THREE.BoxGeometry(10, 5, 10), new THREE.MeshBasicMaterial({ color: 0x14161a, side: THREE.BackSide })));
      for (const [x, z, r] of [[0, -4.9, 0], [4.9, 1, -Math.PI / 2], [-4.9, -1, Math.PI / 2], [1.5, 4.9, Math.PI]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.8, 4.6) })); q.position.set(x, 0.5, z); q.rotation.y = r; S.add(q); }
      const g = new THREE.PMREMGenerator(renderer); this.scene.environment = g.fromScene(S, 0.03).texture; g.dispose();
    }
    this.amb = { moon: 1, hemi: 1, env: 1, dawn: 0 }; this.warm = new THREE.Color(0xb3c3d6);
  }
  setAmbient(o) {
    Object.assign(this.amb, o); const a = this.amb, d = a.dawn; this.moon.intensity = BASE.moon * a.moon * (1 - d); this.hemi.intensity = BASE.hemi * a.hemi + d * 0.7; this.hemi.color.setHex(0x8fa6c8).lerp(this.warm, d);
    this.scene.environmentIntensity = BASE.env * a.env * (1 - 0.75 * d); this.sky.material.uniforms.dawn.value = d;
  }
  buildItems() {
    const M = this.M, mk = (at, B) => { const g = new THREE.Group(); g.position.set(...at); if (B) for (const m of B.fold().meshes()) g.add(m); this.scene.add(g); return g; }; this.items = {};
    { const B = new Batch(M), ry = y => new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, y, 0); B.geo('brass', new THREE.TorusGeometry(0.018, 0.0016, 8, 20), ry(-0.012)); B.geo('brass', new THREE.TorusGeometry(0.011, 0.003, 8, 16), ry(-0.041)); B.cyl('brass', [0, -0.052, 0], [0, -0.103, 0], 0.003); B.box('brass', -0.0015, 0.0015, -0.101, -0.084, 0, 0.012); B.box('rugEdge', -0.002, 0.002, -0.1, -0.03, -0.028, -0.006);
      this.items.key = { mesh: mk([KEY_AT[0], KEY_AT[1] + 0.045, KEY_AT[2]], B), pos: V(...KEY_AT) }; }
    { const g = mk([4.02, 0.62, 2.5]), o = torchBody(); o.rotation.set(0.42, 0, Math.PI / 2 - 0.035, 'YXZ'); o.rotation.y = 0.5; o.position.y = 0.026; g.add(o); o.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); this.items.torch = { mesh: g, pos: V(4.02, 0.65, 2.5) }; }
    { const g = mk([TOOLS_AT[0], CELLAR_Y + 0.826, TOOLS_AT[2]]), h = this.assets.models.cross_pein_hammer.clone(); h.rotation.set(Math.PI / 2, 0, 2.2); h.position.set(-0.1, 0.012, 0.12); g.add(h); h.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
      const B = new Batch(M); B.lathe('iron', [[0, 0.002], [0.05, 0.002], [0.05, 0.085], [0.048, 0.085], [0.047, 0.01], [0, 0.01]], [0.06, 0, -0.16], 24);
      for (let i = 0; i < 46; i++) { const a = rnd() * 6.28, r = rnd() * 0.034, x = 0.06 + Math.cos(a) * r, z = -0.16 + Math.sin(a) * r; B.cyl('chrome', [x, 0.03, z], [x + (rnd() - 0.5) * 0.05, 0.07 + rnd() * 0.03, z + (rnd() - 0.5) * 0.05], 0.0016, 0.0016, 5); }
      for (let i = 0; i < 9; i++) { const x = -0.06 + rnd() * 0.12, z = -0.05 + rnd() * 0.1, a = rnd() * 6.28; B.cyl('chrome', [x, 0.004, z], [x + Math.cos(a) * 0.06, 0.004, z + Math.sin(a) * 0.06], 0.0018, 0.0018, 5); }
      for (const m of B.fold().meshes()) g.add(m); this.items.tools = { mesh: g, pos: V(...TOOLS_AT) }; }
    { const B = new Batch(M), [px, , pz] = PLANKS_AT; let y = CELLAR_Y; for (const z of [0.45, -0.45]) B.box('wood', px + z - 0.04, px + z + 0.04, y, y + 0.05, pz - 0.3, pz + 0.28, { grain: 1 }); y += 0.05;
      for (let l = 0; l < 6; l++) { for (let i = 0; i < 3; i++) B.slab('plank', [px + (rnd() - 0.5) * 0.09, y + 0.013, pz - 0.19 + i * 0.185], [1.5 + rnd() * 0.08, 0.024, 0.175], [0, (rnd() - 0.5) * 0.02, 0], 1); y += 0.027; }
      B.slab('plank', [px + 0.95, -1.95, 5.42], [0.18, 1.5, 0.024], [0.16, 0, 0.03]); B.slab('plank', [px + 1.17, -1.98, 5.43], [0.17, 1.44, 0.024], [0.15, 0, -0.05]);
      this.items.planks = { mesh: mk([0, 0, 0], B), pos: V(...PLANKS_AT) }; const o = { solid: true, light: false, sight: false, on: true, tag: 'planks' };
      this.colliders.push({ x0: px - 0.75, x1: px + 0.75, y0: CELLAR_Y, y1: -2.48, z0: pz - 0.29, z1: pz + 0.35, ...o }, { x0: px + 0.8, x1: px + 1.3, y0: CELLAR_Y, y1: -1.2, z0: 5.25, z1: 5.6, ...o }); }
  }
  buildDust() { // motes: soft, a few pixels, black unless a beam or the torch really reaches them
    const N = 220, g = new THREE.BufferGeometry(), at = (n, k, v = 0) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(N * k).fill(v), k)); at('position', 3, -50); at('glow', 1);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float glow;varying float g;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;float s=7./max(.3,-p.z);gl_PointSize=clamp(s,1.5,4.);g=glow*min(1.,s/1.5)*smoothstep(.25,.7,-p.z);}',
      fragmentShader: 'varying float g;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(vec3(1.,.95,.86)*g*a*a,1.);}' });
    const m = new THREE.Points(g, mat); m.frustumCulled = false; m.visible = false; m.name = 'dust'; this.dust = { N, v: new Float32Array(N), age: new Float32Array(N).fill(9), lit: new Float32Array(N), i: 0, m, tick: 0 }; this.scene.add(m);
  }
  litAt(x, y, z, G) { // how much beam or torch light falls on a mote
    let s = 0; const a = this._a ??= V(), b = this._b ??= V(), c = this._c ??= V(), one = (L, k) => {
      if (!L || !L.visible || !(L.intensity > 0)) return; L.getWorldPosition(a); L.target.getWorldPosition(b); b.sub(a).normalize(); c.set(x, y, z).sub(a); const d = c.length(), q = c.dot(b) / d, co = Math.cos(L.angle); if (q < co) return;
      if (this.blocked(a.x, a.y, a.z, x, y, z, 'light')) return; s += k(d) * Math.min(1, (q - co) / (1 - co) * 3);
    };
    for (const B of G?.beams?.list || []) if (B.on !== false) one(B.light, () => Math.min(1.6, B.light.intensity * 0.045));
    const T = G?.player?.torch; if (T && G.player.torchOn) one(T, d => Math.min(0.5, 0.35 / (0.4 + d * d * 0.35))); return s;
  }
  // ---------- rays ----------
  ray(ox, oy, oz, dx, dy, dz, max = 100, kind = 'light') {
    let best = max, hit = null, ax = 0; const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    for (const c of this.colliders) {
      if (!c.on || !c[kind]) continue; let a = (c.x0 - ox) * ix, b = (c.x1 - ox) * ix, n = Math.min(a, b), f = Math.max(a, b), k = 0, q;
      a = (c.y0 - oy) * iy; b = (c.y1 - oy) * iy; q = Math.min(a, b); if (q > n) { n = q; k = 1; } f = Math.min(f, Math.max(a, b)); a = (c.z0 - oz) * iz; b = (c.z1 - oz) * iz; q = Math.min(a, b); if (q > n) { n = q; k = 2; } f = Math.min(f, Math.max(a, b));
      if (n <= f && n > 1e-4 && n < best) { best = n; hit = c; ax = k; }
    }
    const g = -Math.sign(ax === 0 ? dx : ax === 1 ? dy : dz); return hit && { t: best, nx: ax === 0 ? g : 0, ny: ax === 1 ? g : 0, nz: ax === 2 ? g : 0, c: hit };
  }
  blocked(ax, ay, az, bx, by, bz, kind = 'light') {
    const dx = bx - ax || 1e-9, dy = by - ay || 1e-9, dz = bz - az || 1e-9;
    for (const c of this.colliders) {
      if (!c.on || !c[kind]) continue; let a = (c.x0 - ax) / dx, b = (c.x1 - ax) / dx, n = Math.min(a, b), f = Math.max(a, b); a = (c.y0 - ay) / dy; b = (c.y1 - ay) / dy; n = Math.max(n, Math.min(a, b)); f = Math.min(f, Math.max(a, b)); if (n > f) continue; a = (c.z0 - az) / dz; b = (c.z1 - az) / dz; n = Math.max(n, Math.min(a, b)); f = Math.min(f, Math.max(a, b));
      if (n <= f && f > 0.001 && n < 0.999) return true;
    }
    return false;
  }

  // ---------- walking ----------
  inStair(x) { return x > STAIR.x0 - 0.05 && x < STAIR.x1 + 0.05; }
  stairY(z) { return Math.max(CELLAR_Y, Math.min(0, (STAIR.zTop - z) / (STAIR.zTop - STAIR.zBot) * CELLAR_Y)); }
  move(p, dx, dz, r = 0.25, h = 1.7) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
    for (let i = 0; i < n; i++) {
      p.x += dx / n; p.z += dz / n;
      if (p.level === 0 && this.inStair(p.x) && p.z < STAIR.zTop) p.level = 's';
      else if (p.level === -1 && this.inStair(p.x) && p.z > STAIR.zBot && p.z < STAIR.zBot + 0.4) p.level = 's';
      else if (p.level === 's') { if (p.z >= STAIR.zTop) p.level = 0; else if (p.z <= STAIR.zBot) p.level = -1; }
      p.y = p.level === 0 ? 0 : p.level === -1 ? CELLAR_Y : this.stairY(p.z);
      const lo = p.y + (p.level === 's' ? 0.45 : 0.12), hi = p.y + h;
      for (let k = 0; k < 3; k++) {
        let any = false;
        for (const c of this.colliders) {
          if (!c.on || !c.solid || c.y0 >= hi || c.y1 <= lo || (p.level === 's' && (c.tag === 'cheek' || c.y1 < -0.2))) continue;
          const qx = Math.max(c.x0, Math.min(p.x, c.x1)), qz = Math.max(c.z0, Math.min(p.z, c.z1)), ex = p.x - qx, ez = p.z - qz; let d = ex * ex + ez * ez; if (d >= r * r) continue; any = true;
          if (d > 1e-8) { d = Math.sqrt(d); p.x = qx + ex / d * (r + 1e-4); p.z = qz + ez / d * (r + 1e-4); }
          else { const a = [p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z], j = a.indexOf(Math.min(...a)); if (j === 0) p.x = c.x0 - r; else if (j === 1) p.x = c.x1 + r; else if (j === 2) p.z = c.z0 - r; else p.z = c.z1 + r; }
        }
        if (!any) break;
      }
      if (p.level === 's') p.x = Math.max(STAIR.x0 + r, Math.min(STAIR.x1 - r, p.x));
    }
    return p;
  }

  // ---------- alien paths ----------
  buildGrids() {
    const S = 0.2, R = 0.24, mk = (x0, z0, x1, z1, y, skip) => {
      const nx = Math.round((x1 - x0) / S), nz = Math.round((z1 - z0) / S), a = new Uint8Array(nx * nz), cs = this.colliders.filter(c => c.solid && c.tag !== 'door' && c.y0 < y + 1.7 && c.y1 > y + 0.1);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5) * S, z = z0 + (j + 0.5) * S; if (skip(x, z)) continue; a[j * nx + i] = cs.some(c => { const ex = x - Math.max(c.x0, Math.min(x, c.x1)), ez = z - Math.max(c.z0, Math.min(z, c.z1)); return ex * ex + ez * ez < R * R; }) ? 0 : 1; }
      return { S, x0, z0, nx, nz, a, y };
    };
    this.grids = { 0: mk(0, 0, 13, 10, 0, (x, z) => x > 7 && x < 8.3 && z < STAIR.zTop), '-1': mk(CELLAR.x0, 0, CELLAR.x1, 5.6, CELLAR_Y, (x, z) => x > STAIR.x0 - 0.1 && x < STAIR.x1 + 0.1 && z > STAIR.zBot && z < STAIR.zTop + 0.25) };
  }
  walkable(x, z, level = 0) { const g = this.grids[level]; if (!g) return false; const i = Math.floor((x - g.x0) / g.S), j = Math.floor((z - g.z0) / g.S); return i >= 0 && j >= 0 && i < g.nx && j < g.nz && !!g.a[j * g.nx + i]; }
  cell(g, x, z) {
    const i = Math.max(0, Math.min(g.nx - 1, Math.floor((x - g.x0) / g.S))), j = Math.max(0, Math.min(g.nz - 1, Math.floor((z - g.z0) / g.S))); if (g.a[j * g.nx + i]) return j * g.nx + i;
    let best = -1, bd = 1e9; for (let r = 1; r < 14 && best < 0; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= g.nx || v >= g.nz || !g.a[v * g.nx + u]) continue; const d = (g.x0 + (u + 0.5) * g.S - x) ** 2 + (g.z0 + (v + 0.5) * g.S - z) ** 2; if (d < bd) { bd = d; best = v * g.nx + u; } } return best;
  }
  route(level, x0, z0, x1, z1) {
    const g = this.grids[level], s = this.cell(g, x0, z0), e = this.cell(g, x1, z1); if (s < 0 || e < 0) return null; const n = g.nx, cost = new Float32Array(g.a.length).fill(1e9), from = new Int32Array(g.a.length).fill(-1), closed = new Uint8Array(g.a.length), heap = [[0, s]]; cost[s] = 0;
    const ei = e % n, ej = (e / n) | 0, hf = c => { const a = Math.abs(c % n - ei), b = Math.abs(((c / n) | 0) - ej); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    const push = v => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
    while (heap.length) {
      const c = pop()[1]; if (c === e) break; if (closed[c]) continue; closed[c] = 1; const i = c % n, j = (c / n) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= n || v >= g.nz) continue; const q = v * n + u; if (!g.a[q] || (a && b && (!g.a[j * n + u] || !g.a[v * n + i]))) continue; const w = cost[c] + (a && b ? 1.414 : 1); if (w < cost[q]) { cost[q] = w; from[q] = c; push([w + hf(q), q]); } }
    }
    if (from[e] < 0 && s !== e) return null; const pt = c => ({ x: g.x0 + (c % n + 0.5) * g.S, y: g.y, z: g.z0 + (((c / n) | 0) + 0.5) * g.S, level }), raw = []; for (let c = e; c >= 0; c = from[c]) raw.unshift(pt(c));
    const clear = (a, b) => { const k = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.07); for (let i = 1; i < k; i++) if (!this.walkable(a.x + (b.x - a.x) * i / k, a.z + (b.z - a.z) * i / k, level)) return false; return true; };
    const out = [raw[0]]; let i = 0; while (i < raw.length - 1) { let j = Math.min(raw.length - 1, i + 30); while (j > i + 1 && !clear(raw[i], raw[j])) j--; out.push(raw[j]); i = j; }
    if (this.walkable(x1, z1, level)) out.push({ x: x1, y: g.y, z: z1, level }); return out;
  }
  path(from, to) {
    const X = (STAIR.x0 + STAIR.x1) / 2, top = { x: X, y: 0, z: STAIR.zTop + 0.12, level: 0 }, s0 = { x: X, y: 0, z: STAIR.zTop, level: 's' }, s1 = { x: X, y: CELLAR_Y, z: STAIR.zBot, level: 's' }, bot = { x: X, y: CELLAR_Y, z: 0.55, level: -1 };
    if (from.level === to.level && from.level !== 's') return this.route(from.level, from.x, from.z, to.x, to.z); let out = []; const tl = to.level === 's' ? (this.stairY(to.z) < -1.35 ? -1 : 0) : to.level;
    if (from.level === 's') out = tl === 0 ? [s0, top] : [s1, bot];
    else if (from.level !== tl) { const down = from.level === 0, a = down ? this.route(0, from.x, from.z, top.x, top.z) : this.route(-1, from.x, from.z, bot.x, bot.z); if (!a) return null; out = down ? [...a, top, s0, s1, bot] : [...a, bot, s1, s0, top]; }
    const s = out.length ? out[out.length - 1] : from, g = to.level === 's' ? { x: X, z: tl === 0 ? top.z : bot.z } : to, b = this.route(tl, s.x, s.z, g.x, g.z); if (!b) return null; out.push(...b.slice(out.length ? 1 : 0));
    if (to.level === 's') out.push({ x: X, y: this.stairY(to.z), z: to.z, level: 's' }); return out;
  }
  roomAt(x, z, y) { return roomAt(x, z, y); }

  // Can (x, z) be seen from (cx, cz) past the inner walls, through whatever stands open?
  sees(cx, cz, x, z) {
    for (const w of INNER) { const a = w.axis === 'x' ? cz : cx, b = w.axis === 'x' ? z : x; if ((a - w.at) * (b - w.at) >= 0) continue; const t = (w.at - a) / (b - a), u = w.axis === 'x' ? cx + (x - cx) * t : cz + (z - cz) * t; if (u < w.a || u > w.b) continue; if (!w.open.some(o => Math.abs(u - o.c) < o.w / 2 + 0.02 && !(o.kind === 'door' && this.doors[o.id].k < 0.02))) return false; } return true;
  }
  look(c, x, z) { return this.sees(c.x, c.z, x, z) || this.sees(c.x + 0.22, c.z, x, z) || this.sees(c.x - 0.22, c.z, x, z) || this.sees(c.x, c.z + 0.22, x, z) || this.sees(c.x, c.z - 0.22, x, z); }
  // Rooms joined to this one by open doors (their things may still throw shadows into view), rooms in sight, and openings to the outside in sight
  survey(c, here) {
    const joined = new Set([here]), seen = new Set([here]), out = new Set(), beside = (o, s) => roomAt(o.axis === 'x' ? o.c : o.at + s * 0.3, o.axis === 'x' ? o.at + s * 0.3 : o.c)?.id, pts = (o, d) => [-0.98, -0.6, -0.2, 0.2, 0.6, 0.98].map(k => { const u = o.c + k * o.w / 2; return o.axis === 'x' ? [u, o.at + d] : [o.at + d, u]; });
    for (let n = 0; n < 4; n++) for (const o of GAPS) { if (o.kind === 'door' && this.doors[o.id].k < 0.02) continue; const a = beside(o, 1), b = beside(o, -1); if (joined.has(a)) joined.add(b); else if (joined.has(b)) joined.add(a); }
    for (const o of GAPS) for (const s of [1, -1]) { const r = beside(o, s); if (joined.has(r) && !seen.has(r) && pts(o, s * 0.12).some(p => this.look(c, ...p))) seen.add(r); }
    for (const e of ENTRIES) { const o = { axis: e.axis, c: e.c, w: e.w, at: e.axis === 'x' ? e.z : e.x }; if (pts(o, (e.axis === 'x' ? e.nz : e.nx) * 0.05).some(p => this.look(c, ...p))) out.add(e.id); }
    return { joined, seen, out };
  }
  // Leave out what cannot be seen: the other storey, rooms behind a shut door or round a corner, the forest where no window shows it, and tiny things across the house.
  // Anything that throws a shadow stays as long as its room is joined to this one: a lamp may see it even when you do not.
  cull(c) {
    this.eye = c;
    const down = c.y < -0.9, stairs = !down && c.x > 6.2 && c.x < 9.2 && c.z < 5.6 && (c.y < -0.1 || roomAt(c.x, c.z)?.id === 'stairs' || this.doors.dCellar.k > 0.02), here = down ? null : roomAt(c.x, c.z)?.id;
    const inside = c.x > 0 && c.x < 13 && c.z > 0 && c.z < 10, V2 = here && inside ? this.survey(c, here) : null, joined = r => !V2 || !r || V2.joined.has(r), seen = r => !V2 || !r || V2.seen.has(r); this.view = V2; const low = down || stairs || !!V2?.seen.has('stairs') && [7.15, 7.65, 8.15].some(x => this.look(c, x, 3.7)); { const k = (down ? 'd' : low ? 'l' : 'u') + (V2 ? [...V2.joined].sort().join() : ''); if (k !== this.drawn) { this.drawn = k; this.dirty = 2; } } // other things are drawn now: the moon's shadows too
    for (const p of this.props) p.obj.visible = p.cellar ? low : !down && joined(p.home) && p.obj.position.distanceToSquared(c) < p.far * p.far;
    for (const m of this.low) m.visible = low; for (const m of this.zoned ??= this.house.children.filter(m => m.userData.room !== undefined)) m.visible = m.castShadow ? joined(m.userData.room) : seen(m.userData.room); for (const m of this.upper) if (down) m.visible = false; else if (m.userData.room === undefined) m.visible = true;
    for (const m of this.skin) m.visible = !inside;
    this.items.planks.mesh.visible = this.lamps[7].g.visible = low; for (let i = 0; i < 7; i++) this.lamps[i].g.visible = !down;
    this.woods?.(V2 && V2.out);
  }
  // ---------- life ----------
  openHide(id, open, w = 8) { for (const p of this.hideParts) if (p.d.hide === id) { p.goal = open; p.w = w * (p.d.side < 0 ? 0.93 : 1); } }
  markShadowsDirty() { this.dirty = 2; }
  shake(k = 1) { this.dustK = Math.max(this.dustK, k); this.lampSwing = Math.max(this.lampSwing, k); for (const id in this.entries) this.entries[id].rattle(k * 0.7); }
  flick(on) { this.flickOn = on; }
  update(dt, t, G) {
    this.sway.value = t; this.swayK.value = 1 + this.dustK * 2; this.sky.material.uniforms.t.value = t;
    for (const p of this.hideParts) p.update(dt); for (const k in this.doors) this.doors[k].update(dt); for (const k in this.entries) this.entries[k].update(dt, t);
    this.lampSwing = Math.max(0, this.lampSwing - dt * 0.35); for (const l of this.lamps) { const a = 0.006 + this.lampSwing * 0.14; l.g.rotation.set(Math.sin(t * 2.6 + l.ph) * a, 0, Math.cos(t * 2.2 + l.ph) * a); }
    const cam = G?.camera?.position; if (cam) this.cull(cam);
    // power weirdness
    const f = this.flickOn ? (Math.sin(t * 31) * Math.sin(t * 17.3) * Math.sin(t * 5.1) > 0.08 ? 0.35 + Math.random() * 0.65 : Math.random() < 0.05 ? 1 : 0) : 0; this.M.bulb.emissiveIntensity = f * 40;
    if (f && cam) { let b = this.lamps[0]; for (const l of this.lamps) if (l.g.position.distanceToSquared(cam) < b.g.position.distanceToSquared(cam)) b = l; this.lampLight.position.set(b.g.position.x, b.y - 0.05, b.g.position.z); } this.lampLight.intensity = f * 9;
    this.tv.visible = this.flickOn; if (this.flickOn) this.tv.material.map.offset.set(Math.random(), Math.random()); this.tvLight.intensity = this.flickOn ? 2 + Math.random() * 1.4 : 0;
    // things thrown into the room
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const o = this.flying[i], m = o.mesh, sp = Math.hypot(o.vel.x, o.vel.z); o.vel.y -= 9.8 * dt;
      const s = sp > 0.05 && this.ray(m.position.x, Math.max(0.3, m.position.y), m.position.z, o.vel.x / sp, 0, o.vel.z / sp, sp * dt + 0.06, 'solid'); if (s) { if (s.nx) o.vel.x *= -0.3; else o.vel.z *= -0.3; }
      m.position.addScaledVector(o.vel, dt); m.rotation.x += o.rot.x * dt; m.rotation.y += o.rot.y * dt; m.rotation.z += o.rot.z * dt;
      if (m.position.y < o.rest + 0.02 && o.vel.y < 0) { m.position.y = o.rest + rnd() * 0.012; o.vel.multiplyScalar(0.35); o.vel.y = -o.vel.y * 0.5; o.rot.multiplyScalar(0.4); if (++o.n > 2) { m.rotation.set(-Math.PI / 2 + (rnd() - 0.5) * 0.06, 0, m.rotation.z); this.flying.splice(i, 1); } this.dirty = 1; }
    }
    // dust shaken from the ceiling
    const D = this.dust, P = D.m.geometry.attributes.position, W = D.m.geometry.attributes.glow, LIFE = 3.2;
    if (this.dustK > 0.02 && cam) for (let n = Math.ceil(this.dustK * 4); n--;) { const i = D.i = (D.i + 1) % D.N; P.setXYZ(i, cam.x + (Math.random() - 0.5) * 5, cam.y < -0.6 ? -SLAB - 0.05 - Math.random() * 0.5 : H - 0.05 - Math.random() * 0.8, cam.z + (Math.random() - 0.5) * 5); D.v[i] = 0.1 + Math.random() * 0.2; D.age[i] = Math.random() * 0.5; D.lit[i] = 0; }
    this.dustK = Math.max(0, this.dustK - dt * 0.7); let live = false; D.tick++;
    if (this.dustK || D.m.visible) for (let i = 0; i < D.N; i++) {
      if (D.age[i] >= LIFE) { W.setX(i, 0); continue; } live = true; const k = (D.age[i] += dt) / LIFE; D.v[i] = Math.min(0.55, D.v[i] + dt * 0.4); const x = P.getX(i) + Math.sin(t * 1.7 + i) * dt * 0.05, y = P.getY(i) - D.v[i] * dt, z = P.getZ(i) + Math.cos(t * 1.3 + i * 2) * dt * 0.05; P.setXYZ(i, x, y, z);
      if ((i + D.tick) % 4 === 0) D.lit[i] = this.litAt(x, y, z, G); W.setX(i, k < 1 ? (0.003 + D.lit[i]) * Math.min(1, k * 6) * (1 - k) * (0.4 + (i % 7) * 0.1) : 0);
    }
    if (live || D.m.visible) P.needsUpdate = W.needsUpdate = true; D.m.visible = live;
    if (this.dirty > 0) { this.moon.shadow.needsUpdate = true; this.dirty--; }
  }
}
