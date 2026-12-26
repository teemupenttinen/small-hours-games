// Static construction of the house, the cellar and the land around it. Everything here is merged by material.
import * as THREE from 'three';
import { age, bakeFlags } from './world-age.js';
import { STRIPS, LONG, WIDE } from './world-wood.js';
import { H, CELLAR_Y, SLAB, CELLAR, STAIR, WALLS, ROOMS, ENTRIES, HIDES } from './layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const rnd = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

// ---------- materials ----------
export function makeMaterials(tex) {
  const M = {};
  const std = (name, t, tile, o = {}) => {
    const { d = t, n = t, r = t, ns = 1, ...rest } = o;
    const m = new THREE.MeshStandardMaterial({
      map: tex[d + '_d'], normalMap: tex[n + '_n'], roughnessMap: tex[r + '_r'], aoMap: tex[r + '_r'], metalness: 0, ...rest,
    });
    m.normalScale.setScalar(ns); m.name = name; m.userData.tile = tile; M[name] = m; return m;
  };
  std('tile', 'worn_tile_floor', 1.5, { roughness: 0.95, color: 0xd6d2c8 });
  std('tileWall', 'interior_tiles', 0.62, { roughness: 0.75, color: 0xc9d2cc });
  std('wallA', 'decrepit_wallpaper', 1.5, { d: 'wall_a', ns: 0.7 });
  std('plaster', 'painted_plaster_wall', 2, { color: 0xb8bdb2 });
  std('log', 'rough_wood', 1.15, { color: 0xb9aa98, roughness: 1, ns: 1.1 }); // bare, a hundred and twenty years of smoke and hands
  std('logLime', 'rough_wood', 1.15, { color: 0xffffff, roughness: 1, ns: 0.8 });
  std('logRed', 'rough_wood', 1.15, { color: 0xd8d2ca, roughness: 1, ns: 1.1 }); // punamulta over grey wood
  std('logGrey', 'rough_wood', 1.15, { color: 0x9a958c, roughness: 1, ns: 1.1 });
  M.beam = M.log; M.logStair = M.log; // same logs, kept apart because the cellar can see them up the stairs
  std('planks', 'fine_grained_wood', 1.3, { roughness: 0.95, ns: 1.5 }).color.setRGB(3.3, 3.0, 2.75);
  std('ceilWood', 'fine_grained_wood', 1.3, { roughness: 1, ns: 1.2 }).color.setRGB(2.7, 2.35, 2.0);
  std('stone', 'broken_wall', 2.1, { color: 0x9b968e, roughness: 1, ns: 1.2 });
  std('earth', 'dirt_floor', 1.7, { color: 0x6c6c66, roughness: 1, ns: 1.6 });
  std('lime', 'painted_plaster_wall', 1.8, { roughness: 1, ns: 0.9 }).color.setRGB(1.35, 1.3, 1.17);
  std('boards', 'white_planks_clean', 1.5, { color: 0xa9b3a6, roughness: 0.85, ns: 1.6 }); // bathroom: painted match-boarding
  std('trim', 'painted_plaster_wall', 1.4, { vertexColors: true, color: 0xc6bfae, roughness: 0.7, ns: 0.5 });
  std('wood', 'fine_grained_wood', 1.0, { roughness: 0.85, color: 0xe0d0c4 }).color.setRGB(1.35, 1.5, 1.5); // the scan is nearly black
  std('woodRed', 'fine_grained_wood', 1.1, { roughness: 0.9 }).color.setRGB(1.43, 1.36, 0.96); // stained red-brown
  std('peel', 'wood_peeling_paint_weathered', 1.2, { roughness: 1, color: 0xb9c2bd });
  std('whiteOut', 'wood_peeling_paint_weathered', 1.1, { vertexColors: true, d: 'painted_plaster_wall', color: 0xcfcabb, roughness: 0.85, ns: 0.9 }); // white trim outdoors, due for paint
  std('plank', 'rough_wood', 1.6, { color: 0xb5a48f, roughness: 1 });
  std('siding', 'weathered_plank_siding', 2.4, { color: 0xc4c4c0 });
  std('brick', 'brick_wall_10', 1.7, { color: 0xb9b2aa, ns: 1.2 });
  std('ceilPlank', 'roof_planks', 1.6, { color: 0x6d6258 });
  std('linen', 'rough_linen', 0.8, { color: 0xd0a878, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  std('curtain', 'rough_linen', 0.7, { color: 0xe6b98a, side: THREE.DoubleSide });
  std('rug', 'dirty_carpet', 1.4, { color: 0xffffff });
  std('rag', 'rag_rug', 1, { vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide, roughness: 1, ns: 1.25 });
  std('rugEdge', 'dirty_carpet', 1.4, { color: 0x9a4a3a });
  std('grass', 'aerial_grass_rock', 5, { color: 0x6f7560, roughness: 1 });
  const flat = (name, o) => { const m = new THREE.MeshStandardMaterial(o); m.name = name; m.userData.tile = 1; M[name] = m; return m; };
  flat('enamel', { color: 0xaaa798, roughness: 0.4 });
  flat('chrome', { color: 0x9a9a98, roughness: 0.25, metalness: 1 });
  flat('brass', { color: 0x9a7a44, roughness: 0.38, metalness: 1 });
  flat('iron', { color: 0x2c2b29, roughness: 0.55, metalness: 0.7 });
  flat('white', { color: 0xb9b8b0, roughness: 0.42 });
  flat('plastic', { color: 0xbdb7a4, roughness: 0.5 });
  flat('dark', { color: 0x0b0b0b, roughness: 0.9 });
  flat('shade', { color: 0xb6a88a, roughness: 0.8, side: THREE.DoubleSide });
  flat('shower', { color: 0xb8bdb4, roughness: 0.5, side: THREE.DoubleSide });
  flat('counter', { color: 0x6a6d68, roughness: 0.32 });
  flat('bulb', { color: 0x99907c, roughness: 0.2, emissive: 0xffc98a, emissiveIntensity: 0 });
  flat('core', { color: 0x050505, roughness: 1, shadowSide: THREE.DoubleSide });
  flat('hardware', { color: 0xffffff, roughness: 0.45, metalness: 0.35, vertexColors: true, side: THREE.DoubleSide });
  std('soot', 'brick_wall_10', 1.7, { color: 0x1c1a18, side: THREE.DoubleSide }); std('fresh', 'fine_grained_wood', 0.6, { roughness: 1 }).color.setRGB(2.6, 1.95, 1.3); // split birch
  flat('tow', { color: 0x2c2318, roughness: 1 });
  flat('roof', { color: 0x1a1b1c, roughness: 0.95 });
  std('cab', 'painted_plaster_wall', 1.3, { color: 0x9da38a, roughness: 0.62, ns: 0.35 }); // kitchen gloss paint, many coats
  std('cloth', 'rough_linen', 0.55, { vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide, roughness: 1 }).color.setRGB(3.3, 2.3, 1.5); // the scan is blue: this makes the tint the true colour
  { const c = document.createElement('canvas'), n = c.width = c.height = 512, x = c.getContext('2d'); let q = 4711; const r = () => ((q = (q * 16807) % 2147483647) / 2147483647); x.fillStyle = '#a98a62'; x.fillRect(0, 0, n, n); // brown board, 64 cm of it: the flutes show through, damp has been at it
    for (let i = 0; i < 60; i++) { const R = 20 + r() * 110, g = x.createRadialGradient(0, 0, 0, 0, 0, R), a = 0.03 + r() * 0.07; g.addColorStop(0, r() < 0.6 ? `rgba(70,48,26,${a})` : `rgba(215,188,146,${a})`); g.addColorStop(1, 'rgba(120,95,60,0)'); const px = r() * n, py = r() * n; for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { x.setTransform(1, 0, 0, 0.7, px + ox, py + oy); x.fillStyle = g; x.fillRect(-R, -R, 2 * R, 2 * R); } } x.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < n; i += 5) { x.fillStyle = `rgba(60,40,20,${0.05 + r() * 0.07})`; x.fillRect(i, 0, 2, n); } for (let i = 0; i < 5200; i++) { x.fillStyle = r() < 0.5 ? `rgba(60,42,24,${r() * 0.3})` : `rgba(225,200,160,${r() * 0.25})`; x.fillRect(r() * n, r() * n, 1 + r() * 5, 1); }
    for (let i = 0; i < 26; i++) { x.strokeStyle = r() < 0.5 ? `rgba(226,204,168,${0.15 + r() * 0.3})` : `rgba(58,38,20,${0.15 + r() * 0.3})`; x.lineWidth = 0.6 + r() * 1.4; x.beginPath(); let a = r() * n, b = r() * n; x.moveTo(a, b); for (let k = 0; k < 3; k++) x.lineTo(a += (r() - 0.5) * 70, b += (r() - 0.5) * 50); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; const m = M.card = new THREE.MeshStandardMaterial({ map: t, roughness: 0.93, vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide }); m.name = 'card'; m.color.setRGB(0.6, 0.55, 0.5); m.userData.tile = 1; }
  flat('paint', { color: 0xffffff, roughness: 0.36, vertexColors: true, side: THREE.DoubleSide });
  flat('fridge', { color: 0xb9b196, roughness: 0.27 });
  M.paper = new THREE.MeshStandardMaterial({ roughness: 0.78, side: THREE.DoubleSide }); M.paper.name = 'paper'; M.paper.userData.tile = 1; // map set by the clutter builder
  { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); let q = 77; const r = () => ((q = (q * 16807) % 2147483647) / 2147483647); // a quarter of an old web, hung from the corner at 0,0, torn and dusty
    for (let i = 0; i < 9; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 90 + r() * 120); g.addColorStop(0, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); const a = r() * 1.3; x.lineTo(Math.cos(a) * 250, Math.sin(a) * 250); x.lineTo(Math.cos(a + 0.3) * 200, Math.sin(a + 0.3) * 200); x.fill(); }
    const sp = Array.from({ length: 9 }, (_, i) => ({ a: 0.03 + i * 0.188 + (r() - 0.5) * 0.06, l: 130 + r() * 115 })); for (const s of sp) { x.strokeStyle = `rgba(255,255,255,${0.3 + r() * 0.35})`; x.lineWidth = 0.7 + r() * 0.8; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(Math.cos(s.a) * s.l * 0.5 + 4, Math.sin(s.a) * s.l * 0.5 + 9, Math.cos(s.a) * s.l, Math.sin(s.a) * s.l); x.stroke(); }
    for (let k = 1; k < 13; k++) for (let i = 0; i < 8; i++) { if (r() < 0.32) continue; const a = sp[i], b = sp[i + 1], d = k / 13; if (d * 250 > Math.min(a.l, b.l)) continue; const m = (a.a + b.a) / 2, R = d * 245; x.strokeStyle = `rgba(255,255,255,${0.15 + r() * 0.35})`; x.lineWidth = 0.5 + r() * 1.1; x.beginPath(); x.moveTo(Math.cos(a.a) * R, Math.sin(a.a) * R); x.quadraticCurveTo(Math.cos(m) * R * 0.86, Math.sin(m) * R * 0.86 + r() * 7, Math.cos(b.a) * R, Math.sin(b.a) * R); x.stroke(); }
    for (let i = 0; i < 70; i++) { const a = r() * 1.55, R = r() * 190; x.fillStyle = `rgba(255,255,255,${r() * 0.6})`; x.fillRect(Math.cos(a) * R, Math.sin(a) * R, 1 + r() * 2, 1 + r() * 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; M.web = new THREE.MeshStandardMaterial({ map: t, color: 0x8f8a80, roughness: 1, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }); M.web.name = 'web'; M.web.userData.tile = 1; }
  M.glass = new THREE.MeshStandardMaterial({ color: 0x8c8a80, roughness: 0.9, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  M.glass.name = 'glass'; M.glass.userData.tile = 1;
  for (const [a, b] of [['peelDoor', 'peel'], ['woodDoor', 'wood'], ['paintDoor', 'trim']]) { const m = M[b].clone(); m.name = a; m.vertexColors = true; m.userData.tile = M[b].userData.tile; M[a] = age(m, a === 'paintDoor' ? 'WOOD DOOR PAINT' : a === 'woodDoor' ? 'WOOD DOOR WD' : 'WOOD DOOR'); }
  const KIND = { whiteOut: 'WOOD PAINT', log: 'WALL LOG WD', logLime: 'WALL LOG LIME WD', logRed: 'LOG RED', logGrey: 'LOG', planks: 'PLK FLOOR', ceilWood: 'PLK CEIL', stone: 'CELLAR NTV', earth: 'CELLAR NT', lime: 'OVEN NT', siding: 'RED', tile: 'FLOOR TILE', tileWall: 'WALL WET', wallA: 'WALL PAPER', boards: 'WALL WET BEAD', plaster: 'WALL PLASTER', trim: 'WOOD PAINT', cab: 'WOOD PAINT', wood: 'WOOD WD', woodRed: 'WOOD WD', peel: 'WOOD', plank: 'WOOD WD', brick: 'CELLAR', ceilPlank: 'CELLAR', linen: 'CLOTH TABLE', cloth: 'CLOTH', curtain: 'CLOTH THIN', fresh: 'WOOD', shower: 'CLOTH MOULD', rug: 'CLOTH', rag: 'CLOTH RAG', rugEdge: 'CLOTH', paper: 'CLOTH', glass: 'GLASS', fridge: 'FLAT RUST', card: 'PROP CARD' };
  for (const k of ['enamel', 'chrome', 'brass', 'iron', 'white', 'plastic', 'dark', 'shade', 'counter', 'hardware', 'paint']) KIND[k] = 'FLAT';
  for (const k in KIND) age(M[k], KIND[k]); M.fringe = M.cloth;
  for (const k of ['cloth', 'rag', 'paint', 'iron', 'chrome', 'brass', 'dark', 'paper', 'linen', 'bulb', 'shade', 'enamel', 'white', 'plastic', 'woodRed', 'hardware', 'fresh']) if (M[k]) M[k].userData.sways = true; // small things hide nothing: the depth pass leaves them out, as it does what moves
  { const im = tex.broken_wall_h?.image; if (im) { const c = document.createElement('canvas'), n = c.width = c.height = 256, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, n, n); const d = x.getImageData(0, 0, n, n).data, o = new Float32Array(n * n); let a = 1, b = 0; for (let i = 0; i < n * n; i++) { o[i] = d[i * 4] / 255; a = Math.min(a, o[i]); b = Math.max(b, o[i]); } stoneH = { n, d: o.map(v => (v - a) / (b - a || 1)) }; } }
  return M;
}

// ---------- merging builder ----------
const FACES = [ // axis, sign, corner order
  ['x', 1], ['X', -1], ['y', 1], ['Y', -1], ['z', 1], ['Z', -1]];
const ALONG = { wood: 1, plank: 1, woodDoor: 1, woodRed: 1, peel: 0, peelDoor: 0 }; // scans whose grain runs along v (1) or u (0): boxes turn them to their longest side
const NOCAST = new Set(['glass', 'web', 'log', 'logStair', 'logLime', 'logRed', 'planks', 'ceilWood', 'stone', 'earth', 'wallA', 'plaster', 'boards', 'tileWall', 'siding', 'rug', 'rag', 'fringe', 'rugEdge', 'grass', 'paper']);
const TINTED = new Set(['paint', 'card', 'cloth', 'fringe', 'rag', 'log', 'beam', 'logStair', 'logLime', 'logRed', 'logGrey', 'planks', 'ceilWood', 'trim', 'whiteOut', 'peelDoor', 'woodDoor', 'paintDoor', 'stone']), WASHED = new Set(['trim', 'whiteOut', 'peelDoor', 'woodDoor', 'paintDoor']); // the washed ones take Batch.wash. Otherwise vertex colour comes from Batch.tint; for logs and boards it is data for the ageing shader
const NIL = [0, 0, 0];
const ROUND = { trim: 0.004, peel: 0.004, peelDoor: 0.004, woodDoor: 0.004, wood: 0.006, woodRed: 0.004, plank: 0.005, cab: 0.004, counter: 0.006, tileWall: 0.003, plastic: 0.002, linen: 0, chrome: 0.002, paint: 0.003, enamel: 0.006 };
// What moves when somebody hides: closet doors, the shower curtain, the loose boards under the stairs. Built in place, hung by world.js.
export const HIDE_PARTS = [];
let paneN = 0; // whole part of a pane's u: its number, for the dirt on it
export class Batch {
  constructor(mats) { this.M = mats; this.b = new Map(); this.tint = [1, 1, 1]; this.wash = [1, 1, 1]; }
  shade(mat) { return WASHED.has(mat) ? this.wash : mat === 'stone' ? NIL : this.tint; }
  // take over another batch, moving every vertex by fn(p)
  absorb(T, fn) { for (const [k, q] of T.b) { const g = this.buf(k), o = g.p.length / 3; for (let i = 0; i < q.p.length; i += 3) { const p = [q.p[i], q.p[i + 1], q.p[i + 2]]; fn?.(p, k); g.p.push(...p); } for (const v of q.n) g.n.push(v); for (const v of q.u) g.u.push(v); for (const v of q.i) g.i.push(v + o); if (g.c) for (const v of q.c) g.c.push(v); } }
  buf(mat) { let g = this.b.get(mat); if (!g) this.b.set(mat, g = { p: [], n: [], u: [], i: [], ...(TINTED.has(mat) && { c: [] }) }); return g; }
  quad(mat, a, b, c, d, n, uv) {
    const g = this.buf(mat), k = g.p.length / 3;
    for (const v of [a, b, c, d]) g.p.push(v[0], v[1], v[2]);
    for (let j = 0; j < 4; j++) g.n.push(n[0], n[1], n[2]);
    g.u.push(...uv); g.i.push(k, k + 1, k + 2, k, k + 2, k + 3); if (g.c) for (let j = 0; j < 4; j++) g.c.push(...this.shade(mat));
  }
  // skip: letters of faces to leave out (x X y Y z Z = +x -x +y -y +z -z). grain: 1 swaps u and v. mats: per face override
  // Edges between two visible faces are eased by a few millimetres and shaded round, as wood that has been handled is.
  box(mat, x0, x1, y0, y1, z0, z1, { skip = '', grain = 0, mats = {}, jit = 0, round } = {}) {
    const ju = jit ? rnd() * 7 : 0, jv = jit ? rnd() * 7 : 0, lo = [x0, y0, z0], hi = [x1, y1, z1], min = Math.min(x1 - x0, y1 - y0, z1 - z0);
    let b = Math.min(round ?? ROUND[mat] ?? 0, min * 0.22); if (b < 0.0012) b = 0;
    const has = (a, s) => !skip.includes(s > 0 ? 'xyz'[a] : 'XYZ'[a]);
    const way = ALONG[mat], ext = [x1 - x0, y1 - y0, z1 - z0], long = ext.indexOf(Math.max(...ext)); // the grain runs along the piece
    const uvOf = (a, s, p, T) => { let u = a === 0 ? -p[2] * s : a === 1 ? p[0] : p[0] * s, v = a === 1 ? -p[2] * s : p[1]; if (way === undefined ? grain : long === (a === 0 ? 2 : 0) ? way : long === (a === 1 ? 2 : 1) ? !way : 0) [u, v] = [v, u]; return [u / T + ju, v / T + jv]; };
    const inset = (a, s, o) => { const q = [0, 0, 0]; q[a] = s > 0 ? hi[a] : lo[a]; for (let i = 0; i < 3; i++) if (i !== a) q[i] = o[i] > 0 ? hi[i] - (has(i, 1) ? b : 0) : lo[i] + (has(i, -1) ? b : 0); return q; };
    for (const [f, s] of FACES) {
      if (skip.includes(f)) continue;
      const a = 'xyz'.indexOf(f.toLowerCase()), m = mats[f] || mat, T = this.M[m].userData.tile, n = [0, 0, 0]; n[a] = s;
      const O = a === 0 ? (s > 0 ? [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] : [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]) : a === 1 ? (s > 0 ? [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] : [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]) : (s > 0 ? [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] : [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]);
      const q = O.map(o => inset(a, s, o)); this.quad(m, ...q, n, m === 'glass' ? (paneN = (paneN + 1) % 97, O.flatMap(o => [paneN + 0.502 + o[0] * 0.498, (o[1] + 1) / 2])) : q.flatMap(p => uvOf(a, s, p, T)));
    }
    if (!b) return;
    const g = this.buf(mat), T = this.M[mat].userData.tile, put = (pts, ns, a, s) => { // wind towards the mean normal
      const k = g.p.length / 3, e = (i, j) => pts[i][j] - pts[0][j], cx = e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1), cy = e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2), cz = e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0), d = ns.reduce((t, n) => t + cx * n[0] + cy * n[1] + cz * n[2], 0);
      pts.forEach((p, i) => { g.p.push(...p); g.n.push(...ns[i]); g.u.push(...uvOf(a, s, p, T)); if (g.c) g.c.push(...this.shade(mat)); });
      for (let i = 1; i < pts.length - 1; i++) d > 0 ? g.i.push(k, k + i, k + i + 1) : g.i.push(k, k + i + 1, k + i);
    }, N = (a, s) => { const n = [0, 0, 0]; n[a] = s; return n; };
    for (let a = 0; a < 3; a++) for (let c = a + 1; c < 3; c++) for (const s of [-1, 1]) for (const t of [-1, 1]) {
      if (!has(a, s) || !has(c, t)) continue; const k = 3 - a - c, o = w => { const q = [0, 0, 0]; q[a] = s; q[c] = t; q[k] = w; return q; };
      put([inset(a, s, o(-1)), inset(a, s, o(1)), inset(c, t, o(1)), inset(c, t, o(-1))], [N(a, s), N(a, s), N(c, t), N(c, t)], a, s);
    }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) if (has(0, i) && has(1, j) && has(2, k)) { const o = [i, j, k]; put([inset(0, i, o), inset(1, j, o), inset(2, k, o)], [N(0, i), N(1, j), N(2, k)], 0, i); }
  }
  geo(mat, geo, mtx, uvScale) {
    const g = this.buf(mat), k = g.p.length / 3, G = geo.index ? geo : geo;
    const P = G.attributes.position, N = G.attributes.normal, U = G.attributes.uv, nm = new THREE.Matrix3().getNormalMatrix(mtx), v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(mtx); g.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); g.n.push(v.x, v.y, v.z);
      g.u.push((U ? U.getX(i) : 0) * (uvScale || 1), (U ? U.getY(i) : 0) * (uvScale || 1)); if (g.c) { const c = G.attributes.color; c ? g.c.push(c.getX(i), c.getY(i), c.getZ(i)) : g.c.push(...this.shade(mat)); }
    }
    if (G.index) for (let i = 0; i < G.index.count; i++) g.i.push(k + G.index.getX(i)); else for (let i = 0; i < P.count; i++) g.i.push(k + i);
  }
  // free box: centre, size, euler
  slab(mat, c, s, rot = [0, 0, 0], grain = 0) {
    const t = new Batch(this.M); t.tint = this.tint; t.wash = this.wash; t.box(mat, -s[0] / 2, s[0] / 2, -s[1] / 2, s[1] / 2, -s[2] / 2, s[2] / 2, { grain, jit: 1 });
    this.geo(mat, t.geometry(mat), new THREE.Matrix4().compose(V(...c), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(1, 1, 1)));
  }
  cyl(mat, a, b, r0, r1 = r0, seg = 10) {
    const A = V(...a), B = V(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r1, r0, d.length(), seg);
    this.geo(mat, g, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)));
  }
  lathe(mat, pts, at, seg = 24, sx = 1, sz = 1) {
    const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
    this.geo(mat, g, new THREE.Matrix4().compose(V(...at), new THREE.Quaternion(), V(sx, 1, sz)));
  }
  geometry(mat) {
    const g = this.b.get(mat), G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3));
    G.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); G.setIndex(g.i); if (g.c) G.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3)); return G;
  }
  // fold plain-coloured parts into one vertex-coloured material: small things then cost a single draw
  fold(keys = ['brass', 'iron', 'chrome', 'white', 'dark', 'shade', 'plastic']) {
    const out = { p: [], n: [], u: [], i: [], c: [] };
    for (const k of keys) { const g = this.b.get(k); if (!g) continue; const o = out.p.length / 3, c = this.M[k].color; for (const a of ['p', 'n', 'u']) for (const v of g[a]) out[a].push(v); for (const v of g.i) out.i.push(v + o); if (g.c) for (const v of g.c) out.c.push(v); else for (let j = g.p.length / 3; j--;) out.c.push(c.r, c.g, c.b); this.b.delete(k); }
    if (out.i.length) this.b.set('hardware', out); return this;
  }
  meshes({ cast = true, receive = true } = {}) {
    return [...this.b.keys()].map(k => { const m = new THREE.Mesh(this.geometry(k), this.M[k]); m.castShadow = cast && !NOCAST.has(k); m.receiveShadow = receive; m.name = 'static:' + k; return m; });
  }
}

// box in wall coordinates: u along the wall, w across it (+w = +z or +x)
export const wbox = (B, mat, W, u0, u1, y0, y1, w0, w1, o) => W.axis === 'x'
  ? B.box(mat, u0, u1, y0, y1, W.at + w0, W.at + w1, o) : B.box(mat, W.at + w0, W.at + w1, y0, y1, u0, u1, o);

const roomBeside = (W, u, side) => { const x = W.axis === 'x' ? u : W.at + side * 0.3, z = W.axis === 'x' ? W.at + side * 0.3 : u; return ROOMS.find(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1); };

// ---------- log walls ----------
// Every wall is a stack of hand-hewn logs. A log's highest point lies in the wall plane; everything else falls inwards, down to the
// tow in the joint, so colliders, casings and boards still fit. Logs run through: both faces and both sides of an opening share them.
const lcg = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const stacks = new Map();
export function courses(key, from = -0.34, to = H + 0.16) {
  const id = key + '|' + from + '|' + to; if (stacks.has(id)) return stacks.get(id); let h = 7; for (const c of key) h = (h * 131 + c.charCodeAt(0)) % 2147483647;
  const r = lcg(h || 1), L = []; for (let i = 0; i < 9; i++) r(); let y = from - r() * 0.1; let up = r() < 0.5 ? 1 : -1; while (y < to) { const s = 0.185 + r() ** 1.25 * 0.165; up = -up; L.push({ y, h: s, gap: 0.0016 + r() * 0.0034 + (r() < 0.16 ? 0.004 + r() * 0.005 : 0), tap: up * (0.001 + r() * 0.0048), // butt and top ends turn about
     ph: r() * 6.28, id: r(), back: r() * r() * 0.011, a: r() * 6.28, b: r() * 6.28, sw: 0.006 + r() * 0.013, ex: 4 + r() * 7, sg: r() < 0.5 ? -1 : 1, sc: 0.75 + r() * 0.6, ou: r() * 9, ov: r() * 9 }); y += s; } L.push({ y, h: 0.2, gap: 0.003, tap: 0, ph: 0, id: 0, back: 0, a: 0, b: 0, sw: 0.006, ex: 7, sg: 1, sc: 1, ou: 0, ov: 0 });
  stacks.set(id, L); return L;
}
// Which wood a log is cut from: the two long walls of the hall share no strip, other walls start further along or run the other way
const faces = new Map([['x4.2+', 0], ['x5.6-', 1]]);
const cut = (W, s, k) => { const q = W.axis + W.at + (s > 0 ? '+' : '-'); if (!faces.has(q)) faces.set(q, faces.size); const i = faces.get(q); return { v: (16 * i + k) % STRIPS + 0.5, u: (i >> 1) * 2.7 + (k % 3) * 0.4, a: (i >> 1) & 1 ? -1 : 1, b: (i >> 2) & 1 ? -1 : 1, id: i * 0.618 }; };
const seam = (c, u) => c.y + (u - 6) * c.tap + c.sw * Math.sin(u * 0.95 + c.ph) + c.sw * 0.4 * Math.sin(u * 2.3 + c.ph * 2) + 0.003 * Math.sin(u * 5.1 + c.ph * 3);
const LT = [0, 0.055, 0.17, 0.36, 0.64, 0.83, 0.945, 1], ROUNDLOG = new Set(['logGrey', 'logStair']);
// W: { axis, at } plane at W.at + s * h, facing s, from u0 to u1 and y0 to y1. Indoors and on the street side the logs are hewn almost
// flat, with broad facets and tight wandering seams; towards a corner (ends: 1 where one is) they keep their round shape and interlock.
export function hewn(B, mat, W, s, h, u0, u1, y0, y1, step = 0.42, ends = [0, 0]) {
  const L = courses(W.axis + W.at), g = B.buf(mat), T = B.M[mat].userData.tile, x = W.axis === 'x', flip = x ? s < 0 : s > 0, round = ROUNDLOG.has(mat), US = [], n0 = Math.max(1, Math.ceil((u1 - u0) / (round ? step : Math.min(step, 0.3)))); for (let i = 0; i <= n0; i++) US.push(u0 + (u1 - u0) * i / n0);
  if (!round) for (const [e, d, on] of [[u0, 1, ends[0]], [u1, -1, ends[1]]]) if (on) for (const q of [0.035, 0.075, 0.125, 0.19]) if (q < u1 - u0) US.push(e + d * q); US.sort((a, b) => a - b); const n = US.length - 1;
  for (let k = 0; k < L.length - 1; k++) {
    const c = L[k], d = L[k + 1]; if (Math.max(seam(d, u0), seam(d, u1)) < y0 - 0.02 || Math.min(seam(c, u0), seam(c, u1)) > y1 + 0.03) continue;
    const o = g.p.length / 3, R = round ? LT.length : 10, P = [], Q = B.M[mat].defines?.AGE_WD === '' ? cut(W, s, k) : null, id = Q ? (c.id + Q.id) % 1 : c.id;
    for (let i = 0; i <= n; i++) {
      const u = US[i], a = seam(c, u), b = seam(d, u), H = b - a, put = (y, dep, t) => { const w = W.at + s * (h - dep); P.push(x ? [u, y, w] : [w, y, u]); Q ? g.u.push((Q.u + Q.a * u) / LONG, (Q.v + Q.b * Math.max(-0.48, Math.min(0.48, (y - (a + b) / 2) / WIDE))) / STRIPS) : g.u.push((y - a) / T * c.sc + c.ou, c.sg * u / T * c.sc + c.ov); g.c.push(t, id, -H); };
      if (round) { const face = c.back + 0.0022 * (1 + Math.sin(u * 2.1 + c.a)) + 0.0014 * (1 + Math.sin(u * 5.3 + c.b)); for (const t0 of LT) { const y = Math.min(y1, Math.max(y0, a + H * t0)), t = Math.min(1, Math.max(0, (y - a) / H)), e = Math.abs(2 * t - 1); put(y, Math.min(0.034, face * (1 - e ** 6) + 0.007 * e * e + 0.027 * e ** c.ex + 0.0016 * (1 + Math.sin(u * 3.3 + t * 4 + c.b))), t); } continue; }
      const near = Math.max(ends[0] ? Math.max(0, 1 - (u - u0) / 0.17) : 0, ends[1] ? Math.max(0, 1 - (u1 - u) / 0.17) : 0), rk = near * near * (3 - 2 * near), wav = (q, v) => 0.55 + 0.45 * Math.sin(u * 3.7 + q) * Math.sin(u * 1.3 + q * 2) + 0.35 * Math.sin(u * 9.1 + v), ga = c.gap * Math.max(0.35, wav(c.a, c.b)) + 0.02 * rk, gb = d.gap * Math.max(0.35, wav(d.a, d.b)) + 0.02 * rk, bev = 0.006 + 0.004 * Math.abs(Math.sin(u * 2.3 + c.b)) + 0.035 * rk;
      for (const [q, side] of [[0, 0], [ga, 0], [ga + bev, 0], [H * 0.24, 1], [H * 0.42, 1], [H * 0.6, 1], [H * 0.78, 1], [H - gb - bev, 0], [H - gb, 0], [H, 0]]) {
        const j = P.length - i * R, y = Math.min(y1, Math.max(y0, a + q)), t = Math.min(1, Math.max(0, (y - a) / H)), e = Math.abs(2 * t - 1), fac = 0.0013 * (1 + Math.sin(u * 4.3 + t * 5 + c.a)) + 0.0011 * (1 + Math.sin(u * 7.9 - t * 9 + c.b)) + 0.001 * (1 + Math.sin(t * 11 + c.a + u)), lay = c.back * 0.55 + 0.0012 * (1 + Math.sin(u * 0.9 + c.b));
        put(y, Math.min(0.036, lay + (1 - rk) * fac + 0.0022 * e * e + rk * 0.014 * e ** 2.4 + (j === 0 || j === 9 ? 0.021 + 0.01 * rk : j === 1 || j === 8 ? 0.0085 + 0.012 * rk : 0)), t);
      }
    }
    // smooth normals across the face, computed from the neighbours
    for (let i = 0; i <= n; i++) for (let j = 0; j < R; j++) {
      const q = (a, b) => P[Math.min(n, Math.max(0, a)) * R + Math.min(R - 1, Math.max(0, b))], A = q(i - 1, j), C = q(i + 1, j), D = q(i, j - 1), E = q(i, j + 1), e1 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], e2 = [E[0] - D[0], E[1] - D[1], E[2] - D[2]];
      let N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...N); if (l < 1e-9) N = x ? [0, 0, s] : [s, 0, 0]; else { const m = (flip ? -1 : 1) / l; N = N.map(v => v * m); } g.p.push(...P[i * R + j]); g.n.push(...N);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < R - 1; j++) { if (Math.abs(P[i * R + j][1] - P[i * R + j + 1][1]) + Math.abs(P[(i + 1) * R + j][1] - P[(i + 1) * R + j + 1][1]) < 1e-6) continue; const a = o + i * R + j, b = a + R; flip ? g.i.push(a, b + 1, b, a, a + 1, b + 1) : g.i.push(a, b, b + 1, a, b + 1, a + 1); }
  }
}
// The logs' own ends, past a corner: axis and direction they stick out in, rows from the wall they belong to
export function logEnds(B, mat, W, dir, from, len, y0, y1, w = 0.115) {
  const L = courses(W.axis + W.at), x = W.axis === 'x'; const keep = B.tint;
  for (let k = 0; k < L.length - 1; k++) {
    const c = L[k], a = seam(c, from) + 0.008, b = seam(L[k + 1], from) - 0.008; if (a < y0 || b > y1) continue; const l = len * (0.82 + 0.3 * c.b / 6.28), e = from + dir * l, v = 0.55 + 0.3 * c.id, ww = w * (0.88 + 0.12 * Math.sin(c.a)); B.tint = [v, c.id, 0];
    const u0 = Math.min(from, e), u1 = Math.max(from, e), end = x ? (dir > 0 ? 'x' : 'X') : (dir > 0 ? 'z' : 'Z'), inn = x ? (dir > 0 ? 'X' : 'x') : (dir > 0 ? 'Z' : 'z');
    x ? B.box(mat, u0, u1, a, b, W.at - ww, W.at + ww, { skip: end + inn, round: 0.026, jit: 1 }) : B.box(mat, W.at - ww, W.at + ww, a, b, u0, u1, { skip: end + inn, round: 0.026, jit: 1 });
    // end grain, with the corners taken off
    const g = B.buf(mat), o = g.p.length / 3, r = 0.026, H2 = (b - a) / 2, ym = (a + b) / 2, pts = [[-ww + r, -H2], [ww - r, -H2], [ww, -H2 + r], [ww, H2 - r], [ww - r, H2], [-ww + r, H2], [-ww, H2 - r], [-ww, -H2 + r]], put = (p, q) => { x ? g.p.push(e, ym + q, W.at + p) : g.p.push(W.at + p, ym + q, e); g.n.push(...(x ? [dir, 0, 0] : [0, 0, dir])); g.u.push(p, q); g.c.push(0.5 + p / ww / 2, 0.5 + q / H2 / 2, 1); };
    put(0, 0); for (const [p, q] of pts) put(p, q); const f = x ? dir < 0 : dir > 0; for (let i = 0; i < 8; i++) { const p = o + 1 + i, q = o + 1 + (i + 1) % 8; f ? g.i.push(o, p, q) : g.i.push(o, q, p); }
  }
  B.tint = keep;
}
// Boards of uneven width laid side by side. y: the face you see (facing up, or down with dn). dir 'x' or 'z': the way they run
// A roof beam: a barely squared trunk that has sagged and bowed
export function beam(B, mat, x, z0, z1, y, r, skew = 0, sq = 1.13) {
  const n = 14, m = 16, g = B.buf(mat), o = g.p.length / 3, T = B.M[mat].userData.tile, sag = 0.014 + rnd() * 0.03, bow = (rnd() - 0.5) * 0.09, id = rnd(), a0 = rnd() * 6, q = rnd() * 0.034 - 0.017, tap = (rnd() - 0.5) * 0.6, P = [];
  for (let i = 0; i <= n; i++) { const t = i / n, z = z0 + (z1 - z0) * t, cy = y - sag * Math.sin(t * Math.PI) + 0.008 * Math.sin(t * 7 + a0), cx = x + skew * (t - 0.5) + bow * (Math.sin(t * Math.PI) - 0.5) + 0.01 * Math.sin(t * 9 + a0), R = r * (1 + (0.5 - t) * tap) + q * Math.sin(t * 5 + a0) * 0.4; for (let j = 0; j <= m; j++) { const a = j / m * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = Math.min(sq, 1 / Math.max(Math.abs(c), Math.abs(s))), e = R * k * (1 + 0.035 * Math.sin(a * 3 + t * 6 + a0)); P.push([cx + c * e, cy + s * e, z]); B.M[mat].defines?.AGE_WD === '' ? g.u.push(z / LONG + a0, (Math.floor(id * 97) + j / m * r * 7 / WIDE) / STRIPS) : g.u.push(j / m * r * 7 / T + a0, z / T + a0); g.c.push(0.5, id, 0); } }
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const h = (a, b) => P[Math.min(n, Math.max(0, a)) * (m + 1) + (b + m) % m], A = h(i - 1, j), C = h(i + 1, j), D = h(i, j - 1), E = h(i, j + 1), e1 = V(C[0] - A[0], C[1] - A[1], C[2] - A[2]), e2 = V(E[0] - D[0], E[1] - D[1], E[2] - D[2]), N = e2.cross(e1).normalize(); g.p.push(...P[i * (m + 1) + j]); g.n.push(N.x, N.y, N.z); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = o + i * (m + 1) + j, b = a + m + 1; g.i.push(a, a + 1, b + 1, a, b + 1, b); }
}
export function boards(B, mat, x0, x1, z0, z1, y, dir, { dn = 0, w = 0.185, len = 4.2, t = 0.03 } = {}) {
  const X = dir === 'x', a0 = X ? z0 : x0, a1 = X ? z1 : x1, l0 = X ? x0 : z0, l1 = X ? x1 : z1, keep = B.tint; let a = a0;
  while (a < a1 - 0.001) {
    let b = a + w * (0.68 + rnd() * 0.72); if (a1 - b < 0.07) b = a1; let l = l0, first = 1;
    while (l < l1 - 0.001) {
      let e = first && l1 - l0 > len ? l + len * (0.3 + rnd() * 0.8) : l + len * (0.8 + rnd() * 0.5); if (l1 - e < 0.7) e = l1; first = 0; const g = 0.0016 + rnd() * rnd() * 0.005, j = rnd() * (dn ? 0.006 : 0.0018), yy = dn ? [y + j, y + t] : [y - t, y - j]; B.tint = [(a + b) / 26, rnd(), X ? 1 : 0];
      const o = { skip: (dn ? 'y' : 'Y'), jit: 1, round: 0.0028, grain: X ? 1 : 0 }; X ? B.box(mat, l + 0.0008, e - 0.0008, ...yy, a + g, b - g, o) : B.box(mat, a + g, b - g, ...yy, l + 0.0008, e - 0.0008, o); l = e;
    }
    a = b;
  }
  B.tint = keep;
}
// A field of split stone: the scan's own height map pushes the grid back from the plane
let stoneH = null;
const heightAt = (u, v) => { if (!stoneH) return 0.7; const n = stoneH.n, x = ((u % 1 + 1) % 1) * n, y = ((1 - v % 1) % 1) * n, i = x | 0, j = y | 0, f = x - i, k = y - j, p = (a, b) => stoneH.d[((b % n) * n + a % n)]; return (p(i, j) * (1 - f) + p(i + 1, j) * f) * (1 - k) + (p(i, j + 1) * (1 - f) + p(i + 1, j + 1) * f) * k; };
export function stoneField(B, axis, at, s, u0, u1, y0, y1, { amp = 0.055, step = 0.074, off = 0, mat = 'stone' } = {}) {
  const T = B.M[mat].userData.tile, nx = Math.ceil((u1 - u0) / step), ny = Math.ceil((y1 - y0) / step), g = B.buf(mat), o = g.p.length / 3, X = axis === 'x', ks = off * 37, kf = (u, y) => 4 + 1.9 * Math.sin(u * 1.13 + ks) + 1.1 * Math.sin(u * 0.47 - y * 1.4 + ks * 2) + 0.8 * Math.sin(y * 2.3 + u * 0.9 + ks * 3), hv = (u, y) => { const l = kf(u, y), i = Math.floor(l), f = Math.min(1, Math.max(0, (l - i - 0.36) / 0.28)), w = f * f * (3 - 2 * f), U = u / T + off, Y = y / T, h = n => heightAt(U + Math.sin(3 * n), Y + Math.sin(7 * n)); return w < 0.001 ? h(i) : w > 0.999 ? h(i + 1) : h(i) * (1 - w) + h(i + 1) * w; }, dep = (u, y) => amp * (1 - hv(u, y)) ** 1.2 + (amp > 0.056 ? 0 : 0.012 * (1 + Math.sin(u * 1.7 + ks) * Math.sin(y * 1.9 + ks))), q = 0.03;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = u0 + (u1 - u0) * i / nx, y = y0 + (y1 - y0) * j / ny, w = at - s * dep(u, y), du = (dep(u + q, y) - dep(u - q, y)) / (2 * q) * 0.6, dy = (dep(u, y + q) - dep(u, y - q)) / (2 * q) * 0.6, l = Math.hypot(1, du, dy); X ? (g.p.push(u, y, w), g.n.push(du / l, dy / l, s / l)) : (g.p.push(w, y, u), g.n.push(s / l, dy / l, du / l)); g.u.push(u / T + off, y / T); g.c?.push(kf(u, y), 0, 0); }
  const f = X ? s < 0 : s > 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; f ? g.i.push(a, d, b, a, c, d) : g.i.push(a, b, d, a, d, c); }
}
// Plastered masonry: a block with soft edges and a hand-trowelled face
export function masonry(B, mat, x0, x1, y0, y1, z0, z1, { r = 0.03, seg = 0.09, amp = 0.0045, skip = '' } = {}) {
  const T = B.M[mat].userData.tile, lo = [x0, y0, z0], hi = [x1, y1, z1], g = B.buf(mat);
  for (const [f, s] of FACES) {
    if (skip.includes(f)) continue; const a = 'xyz'.indexOf(f.toLowerCase()), b = (a + 1) % 3, c = (a + 2) % 3, ticks = k => { const L = hi[k] - lo[k], n = Math.max(1, Math.round((L - 2 * r) / seg)), t = [lo[k], lo[k] + r * 0.4]; for (let i = 0; i <= n; i++) t.push(lo[k] + r + (L - 2 * r) * i / n); t.push(hi[k] - r * 0.4, hi[k]); return t; }, tb = ticks(b), tc = ticks(c), o = g.p.length / 3;
    for (const v of tc) for (const u of tb) {
      const p = [0, 0, 0]; p[a] = s > 0 ? hi[a] : lo[a]; p[b] = u; p[c] = v; const q = p.map((w, k) => Math.min(hi[k] - r, Math.max(lo[k] + r, w))), n = p.map((w, k) => w - q[k]), l = Math.hypot(...n); for (let k = 0; k < 3; k++) n[k] /= l;
      const e = r - amp * (1 + 0.6 * Math.sin(p[0] * 6.1 + p[1] * 2.3) + 0.5 * Math.sin(p[1] * 7.7 + p[2] * 3.1 + 1) + 0.5 * Math.sin(p[2] * 6.9 + p[0] * 4.4 + 2)); g.p.push(q[0] + n[0] * e, q[1] + n[1] * e, q[2] + n[2] * e); g.n.push(...n);
      const uu = a === 0 ? p[2] : p[0], vv = a === 1 ? p[2] : p[1]; g.u.push(uu / T, vv / T); if (g.c) g.c.push(...B.shade(mat));
    }
    const w = tb.length; for (let j = 0; j < tc.length - 1; j++) for (let i = 0; i < w - 1; i++) { const p = o + j * w + i, q = p + 1, m = p + w, d = m + 1; s > 0 ? g.i.push(p, q, d, p, d, m) : g.i.push(p, d, q, p, m, d); }
  }
}

// ---------- walls with trim ----------
export function buildWalls(B, col) {
  for (const W of WALLS) if (W.out) {
    const h = W.t / 2, a = -h, b = (W.axis === 'x' ? 13 : 10) + h, top = H + 0.1;
    for (const [e, d] of [[a, -1], [b, 1]]) logEnds(B, 'logRed', W, d, e, 0.17, -0.1, top);
    for (const X of WALLS) if (X.axis !== W.axis && !X.out && X.a - 0.01 <= W.at && X.b + 0.01 >= W.at) wbox(B, 'whiteOut', W, X.at - 0.085, X.at + 0.085, -0.02, H, W.out > 0 ? h : -h - 0.026, W.out > 0 ? h + 0.026 : -h, { grain: W.axis === 'x' ? 0 : 1 });
    stoneField(B, W.axis, W.at + W.out * (h + 0.075), W.out, a - 0.075, b + 0.075, -0.5, -0.035, { amp: 0.06, step: 0.09, off: W.at * 0.13 }); wbox(B, 'stone', W, a - 0.03, b + 0.03, -0.12, -0.03, W.out > 0 ? h - 0.05 : -h - 0.05, W.out > 0 ? h + 0.05 : -h + 0.05);
  }
  // the two corners on the yard side are boxed in with white boards, as was the fashion; the others show their notches
  for (const [x, z] of [[13, 0], [13, 10]]) { const e = z ? 1 : -1, y0 = -0.03, y1 = H + 0.02; B.box('whiteOut', 13.1, 13.335, y0, y1, z - 0.15, z + 0.15, { grain: 1 }); const q = [z + e * 0.1, z + e * 0.335]; B.box('whiteOut', 12.85, 13.15, y0, y1, Math.min(...q), Math.max(...q), { grain: 1 }); }
  for (const W of WALLS) {
    const h = W.t / 2, lo = W.out ? (W.axis === 'x' ? W.a - h : W.a + h) : W.a, hi = W.out ? (W.axis === 'x' ? W.b + h : W.b - h) : W.b;
    const ys = W.out ? -0.35 : -SLAB;
    const cuts = new Set([lo, hi]);
    for (const o of W.open) { cuts.add(o.c - o.w / 2); cuts.add(o.c + o.w / 2); }
    for (const X of WALLS) if (X.axis !== W.axis && !X.out && X.at > lo && X.at < hi && X.a - 0.01 <= W.at && X.b + 0.01 >= W.at) cuts.add(X.at);
    const U = [...cuts].sort((a, b) => a - b);
    for (let i = 0; i < U.length - 1; i++) {
      const u0 = U[i], u1 = U[i + 1], mid = (u0 + u1) / 2, o = W.open.find(o => mid > o.c - o.w / 2 && mid < o.c + o.w / 2);
      const parts = o ? [[ys, o.y0], [o.y1, H + 0.12]] : [[ys, H + 0.12]];
      for (const [y0, y1] of parts) {
        if (y1 - y0 < 0.01) continue;
        const c = W.axis === 'x' ? { x0: u0, x1: u1, z0: W.at - h, z1: W.at + h } : { x0: W.at - h, x1: W.at + h, z0: u0, z1: u1 };
        col.push({ ...c, y0, y1, solid: true, light: true, sight: true, on: true, tag: 'wall' });
        // shadow caster hidden inside the wall: the finishes themselves do not cast, so no light bleeds along their surface
        wbox(B, 'core', W, u0, u1, y0, y1, -h + 0.041, h - 0.041, { skip: W.axis === 'x' ? 'xXyY' : 'zZyY' }); // no end faces: they would fight with the reveals
        // edge faces (reveals)
        { const at = e => W.open.some(q => Math.abs(q.c - q.w / 2 - e) < 1e-6 || Math.abs(q.c + q.w / 2 - e) < 1e-6), k = W.axis === 'x' ? ['x', 'X', 'zZ'] : ['z', 'Z', 'xX']; wbox(B, 'trim', W, u0, u1, y0, y1, -h, h, { skip: k[2] + (o ? k[0] + k[1] : 'yY' + (at(u1) ? '' : k[0]) + (at(u0) ? '' : k[1])) }); }
        for (const s of [-1, 1]) {
          const f = W.axis === 'x' ? (s > 0 ? 'z' : 'Z') : (s > 0 ? 'x' : 'X'), only = { skip: 'xXyYzZ'.replace(f, '') };
          const R = roomBeside(W, mid, s);
          const cn = [u0, u1].map(e => W.open.some(q => Math.abs(q.c - q.w / 2 - e) < 1e-6 || Math.abs(q.c + q.w / 2 - e) < 1e-6) ? 0 : 1); if (!R) { hewn(B, 'logRed', W, s, h, u0, u1, y0, y1, 0.5, [u0 === lo ? 1 : 0, u1 === hi ? 1 : 0]); continue; }
          const paper = R.paper && R.paper[0] === W.axis && R.paper[1] === W.at, mat = R.id === 'stairs' ? 'logStair' : R.wall;
          if (paper) wbox(B, 'wallA', W, u0, u1, y0, y1, -h, h, only); else if (mat === 'boards') wbox(B, mat, W, u0, u1, y0, y1, -h, h, only); else hewn(B, mat, W, s, h, u0, u1, y0, y1, 0.42, cn);
          if (R.id === 'stairs') continue;
          const strip = (m, a, b, d) => wbox(B, m, W, u0, u1, a, b, s > 0 ? h : -h - d, s > 0 ? h + d : -h), wood = mat === 'boards' || paper ? 'trim' : 'wood';
          if (y0 <= 0 && (!o || o.y0 > 0)) strip(wood, 0, 0.095, 0.02);
          if (y1 >= H) strip(wood, H - 0.035, H, 0.03);
        }
      }
    }
    // casings
    const B0 = B; for (const o of W.open) {
      const B = new Batch(B0.M), win = o.kind === 'window', WASH = [[1, 0.98, 0.93], [0.74, 0.74, 0.68], [0.56, 0.62, 0.55], [0.5, 0.41, 0.31], [0.92, 0.84, 0.68], [0.66, 0.68, 0.7]], own = { dBed: 4, dBath: 0, dCellar: 3, dStudy: 2 }[o.id], lean = [0, 1].map(() => (rnd() - 0.5) * (win ? 0.005 : 0.02)), roll = (rnd() - 0.5) * (win ? 0.006 : 0.016), ph = rnd() * 6;
      const u0 = o.c - o.w / 2, u1 = o.c + o.w / 2, cw = 0.072 + rnd() * 0.036, lip = o.kind === 'arch' ? -0.006 : 0.004; // on an open arch the casing is set back from the jamb, as a carpenter does
      for (const s of [-1, 1]) {
        const th = 0.016 + rnd() * 0.013, hd = 0.068 + rnd() * 0.05, eL = 0.002 + rnd() * 0.034, eR = 0.002 + rnd() * 0.034, w0 = s > 0 ? h : -h - th, w1 = s > 0 ? h + th : -h, j1 = (rnd() - 0.3) * 0.016, j2 = (rnd() - 0.3) * 0.016, bot = o.y0 > 0 ? o.y0 : 0;
        const outside = W.out === s, mat = outside ? 'whiteOut' : 'trim'; { const c = outside ? [1, 1, 1] : WASH[own ?? Math.floor(rnd() * 6)], k = 0.88 + rnd() * 0.2; B.wash = c.map(v => v * k); }
        wbox(B, mat, W, u0 - cw - j1, u0 + lip, bot, o.y1, w0, w1, { jit: 1, grain: 1 }); wbox(B, mat, W, u1 - lip, u1 + cw + j2, bot, o.y1, w0, w1, { jit: 1, grain: 1 });
        wbox(B, mat, W, u0 - cw - eL, u1 + cw + eR, o.y1 - lip, o.y1 + hd, s > 0 ? h : -h - th - 0.007, s > 0 ? h + th + 0.007 : -h, { jit: 1 });
        if (!win && !outside && rnd() < 0.4) for (const [a, b] of [[u0 - cw - j1 - 0.008, u0 + lip - 0.003], [u1 - lip + 0.003, u1 + cw + j2 + 0.008]]) wbox(B, mat, W, a, b, 0, 0.15 + rnd() * 0.05, s > 0 ? h : -h - th - 0.008, s > 0 ? h + th + 0.008 : -h, { jit: 1 }); // plinth blocks, on some
        { const p = s > 0 ? [h - 0.04, h - 0.0012] : [-h + 0.0012, -h + 0.04], e = 0.012, low = o.y0 > 0 ? o.y0 - 0.12 : 0; wbox(B, 'tow', W, u0 - cw - j1 - e, u0 - 0.004, low, o.y1 + hd + 0.012, ...p); wbox(B, 'tow', W, u1 + 0.004, u1 + cw + j2 + e, low, o.y1 + hd + 0.012, ...p); wbox(B, 'tow', W, u0 - 0.01, u1 + 0.01, o.y1 + 0.004, o.y1 + hd + 0.012, ...p); if (o.y0 > 0) wbox(B, 'tow', W, u0 - 0.01, u1 + 0.01, low, o.y0 - 0.004, ...p); } // tow packed behind the casing, so no light shows in the joints
        if (o.kind === 'window') {
          const d = outside ? 0.06 : 0.075;
          wbox(B, mat, W, u0 - cw - 0.03, u1 + cw + 0.03, o.y0 - 0.035, o.y0 + 0.004, s > 0 ? 0 : -h - d, s > 0 ? h + d : 0);
          wbox(B, mat, W, u0 - cw + 0.01, u1 + cw - 0.01, o.y0 - 0.11, o.y0 - 0.035, s > 0 ? h : -h - 0.018, s > 0 ? h + 0.018 : -h);
        }
      }
      if (o.kind === 'extdoor') wbox(B, 'wood', W, u0, u1, -0.3, 0.018, -h - 0.02, h + 0.02);
      else if (o.kind !== 'window') wbox(B, 'wood', W, u0, u1, -0.01, 0.008, -h, h);
      if (o.kind === 'door' || o.kind === 'extdoor') { // door stops
        const q = o.kind === 'door' ? 0.012 : 0.02;
        wbox(B, 'trim', W, u0, u0 + q, 0, o.y1, -h, h); wbox(B, 'trim', W, u1 - q, u1, 0, o.y1, -h, h); wbox(B, 'trim', W, u0, u1, o.y1 - q, o.y1, -h, h);
      }
      const iu = W.axis === 'x' ? 0 : 2; B0.absorb(B, p => { const u = p[iu] - o.c, t = (p[1] - (win ? o.y0 : 0)) / (win ? 1.3 : 2.1); if (Math.abs(u) > o.w / 2 - 0.021) p[iu] += lean[u > 0 ? 1 : 0] * t * t + 0.0015 * Math.sin(p[1] * 3 + ph); if (p[1] > 0.3) p[1] += roll * u; }); // nothing stayed square
    }
  }
}

// ---------- floors, ceilings, cellar, stairs ----------
export function buildShell(B, col) {
  const S = STAIR, push = (x0, x1, y0, y1, z0, z1, solid = false) => col.push({ x0, x1, y0, y1, z0, z1, solid, light: true, sight: true, on: true, tag: 'shell' });
  // floor slabs, leaving the stairwell open
  for (const R of ROOMS) {
    const rects = R.id === 'stairs' ? [[7, 8.3, S.zTop, 4.2], [7, 7.03, 0, S.zTop], [8.27, 8.3, 0, S.zTop], [7, 8.3, 0, 0.12]] : [[R.x0 || -0.12, R.x1 === 13 ? 13.12 : R.x1, R.z0 || -0.12, R.z1 === 10 ? 10.12 : R.z1]];
    for (const [a, b, c, d] of rects) { if (R.floor === 'planks' && b - a > 0.1 && d - c > 0.2) { boards(B, 'planks', a, b, c, d, 0, b - a > d - c || R.id === 'hall' ? 'x' : 'z', { w: R.id === 'bedroom' ? 0.2 : 0.185 }); B.box('core', a, b, -0.06, -0.022, c, d); } else B.box(R.floor === 'planks' ? 'wood' : R.floor, a, b, -0.06, 0, c, d, { skip: 'Y' }); push(a, b, -SLAB, 0, c, d); }
  }
  B.box('wood', S.x0 - 0.06, S.x1 + 0.06, -SLAB, 0.004, S.zTop - 0.02, S.zTop + 0.03);
  for (const x of [7.0, 8.24]) B.box('wood', x, x + 0.06, -SLAB, 0, 0.12, S.zTop, { jit: 1 });
  // ceiling
  // ceiling: boards laid over hewn beams
  const BEAMS = { bedroom: [1.25, 3.05], bath: [5.2, 6.35], study: [9.45, 11.75], hall: [1.1, 2.15, 4.4, 5.6, 6.8, 8.1, 10.5, 11.75], living: [1.05, 2.4, 4.75, 5.8], kitchen: [7.75, 9.0, 11.18] };
  for (const R of ROOMS) {
    boards(B, 'ceilWood', R.x0, R.x1, R.z0, R.z1, H, 'x', { dn: 1, w: 0.17, len: 4.6 });
    for (const x of BEAMS[R.id] || []) { const r = 0.056 + rnd() ** 1.3 * 0.062; beam(B, 'beam', x + (rnd() - 0.5) * 0.2, R.z0 + 0.03, R.z1 - 0.03, H - r * (0.5 + rnd() * 0.42), r, (rnd() - 0.5) * 0.16, 1 + rnd() ** 2 * 0.36); }
  }
  B.box('core', -0.12, 13.12, H + 0.03, H + 0.16, -0.12, 10.12);
  push(-0.12, 13.12, H, H + 0.2, -0.12, 10.12);
  // gable roof
  const e = 0.55, y0 = H + 0.05, yr = H + 2.5, xm0 = -0.45, xm1 = 13.45;
  for (const s of [-1, 1]) {
    const zE = s < 0 ? -e : 10 + e, n = V(0, 5 + e, s * (yr - y0)).normalize(), a = [xm0, y0, zE], b = [xm1, y0, zE], c = [xm1, yr, 5], d = [xm0, yr, 5];
    if (s > 0) B.quad('roof', a, b, c, d, n.toArray(), [0, 0, 5, 0, 5, 3, 0, 3]); else B.quad('roof', b, a, d, c, n.toArray(), [0, 0, 5, 0, 5, 3, 0, 3]);
    if (s > 0) B.quad('roof', d, c, b, a, [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1]); else B.quad('roof', c, d, a, b, [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1]);
    B.box('whiteOut', xm0, xm1, y0 - 0.16, y0 + 0.02, s < 0 ? -e - 0.03 : 10 + e, s < 0 ? -e : 10 + e + 0.03);
  }
  for (const [x, nx] of [[-0.12, -1], [13.12, 1]]) {
    const g = new THREE.BufferGeometry(), T = 2.4, zs = nx < 0 ? [0, 10, 5] : [10, 0, 5];
    g.setAttribute('position', new THREE.Float32BufferAttribute([x, H, zs[0], x, H, zs[1], x, yr, 5], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([nx, 0, 0, nx, 0, 0, nx, 0, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([zs[0] / T, H / T, zs[1] / T, H / T, 5 / T, yr / T], 2)); B.geo('siding', g, new THREE.Matrix4());
  }
  for (const [a, b] of [[-0.175, -0.1], [13.1, 13.175]]) B.box('siding', a, b, H - 0.05, H + 0.17, -0.42, 10.42, { jit: 1 }); // the board that covers the top log at each gable
  B.box('brick', 3.2, 3.9, H + 0.6, H + 3.3, 4.6, 5.2); B.box('brick', 12.1, 12.8, H + 0.3, H + 3.1, 8.7, 9.3); // chimneys
  // foundations
  // cellar box
  const C = CELLAR, y = CELLAR_Y, t = 0.25, top = -SLAB;
  push(C.x0 - t, C.x1 + t, y - 0.2, y, C.z0 - t, C.z1 + t); push(C.x0 - t, C.x0, y, top, C.z0 - t, C.z1 + t, true); push(C.x1, C.x1 + t, y, top, C.z0 - t, C.z1 + t, true); push(C.x0, C.x1, y, top, C.z0 - t, C.z0, true); push(C.x0, C.x1, y, top, C.z1, C.z1 + t, true);
  // split field stone, laid dry and pointed later; behind it a plain box for shadows
  stoneField(B, 'z', C.x0, 1, C.z0 - 0.05, C.z1 + 0.05, y - 0.06, top, { off: 0.1 }); stoneField(B, 'z', C.x1, -1, C.z0 - 0.05, C.z1 + 0.05, y - 0.06, top, { off: 0.37 }); stoneField(B, 'x', C.z0, 1, C.x0 - 0.05, C.x1 + 0.05, y - 0.06, top, { off: 0.63 }); stoneField(B, 'x', C.z1, -1, C.x0 - 0.05, C.x1 + 0.05, y - 0.06, top, { off: 0.81 });
  for (const q of [[C.x0 - t, C.x0 - 0.075, C.z0 - t, C.z1 + t], [C.x1 + 0.075, C.x1 + t, C.z0 - t, C.z1 + t], [C.x0 - t, C.x1 + t, C.z0 - t, C.z0 - 0.075], [C.x0 - t, C.x1 + t, C.z1 + 0.075, C.z1 + t]]) B.box('core', q[0], q[1], y - 0.1, top, q[2], q[3]);
  // trodden earth, with flat stones where people walk
  { const T = B.M.earth.userData.tile, g = new THREE.PlaneGeometry(C.x1 - C.x0 + 0.1, C.z1 - C.z0 + 0.1, 72, 50), P = g.attributes.position, U = g.attributes.uv, mx = (C.x0 + C.x1) / 2, mz = (C.z0 + C.z1) / 2; g.rotateX(-Math.PI / 2);
    for (let i = 0; i < P.count; i++) { const px = P.getX(i) + mx, pz = P.getZ(i) + mz, e = Math.min(px - C.x0, C.x1 - px, pz - C.z0, C.z1 - pz); P.setXYZ(i, px, y - 0.011 + 0.006 * Math.sin(px * 2.1 + pz) + 0.004 * Math.sin(pz * 5.3 + px * 1.7) + 0.02 * Math.exp(-Math.max(0, e) * 14) * (0.6 + 0.4 * Math.sin(px * 9 + pz * 7)), pz); U.setXY(i, px / T, pz / T); } g.computeVertexNormals(); B.geo('earth', g, new THREE.Matrix4());
    const flags = [], flag = (cx, cz, r) => flags.push([cx, cz, r]); // drawn into the earth by the shader, see bakeFlags
    for (const [px, pz] of [[7.65, 0.5], [7.1, 0.85], [6.5, 1.15], [6.15, 1.75], [6.3, 2.4], [6.2, 3.1], [6.6, 3.8], [7.2, 4.35], [7.9, 4.5], [8.6, 4.2], [8.9, 3.5], [9.3, 2.9], [10.0, 2.6], [10.55, 2.45], [10.6, 3.1], [9.0, 4.55], [9.7, 4.35], [8.6, 0.9 + 0.35], [9.2, 1.5], [9.7, 2.0], [5.4, 2.1], [5.1, 2.7], [5.5, 3.6], [5.0, 4.3]]) { flag(px + (rnd() - 0.5) * 0.14, pz + (rnd() - 0.5) * 0.14, 0.2 + rnd() * 0.1); if (rnd() < 0.6) flag(px + (rnd() - 0.5) * 0.8, pz + (rnd() < 0.5 ? -1 : 1) * 0.42, 0.17 + rnd() * 0.07); } bakeFlags(flags); }
  // underside of the floor and joists
  const hole = [S.x0 - 0.06, S.x1 + 0.06, C.z0, S.zTop];
  for (const [a, b, c, d] of [[C.x0, hole[0], C.z0, C.z1], [hole[1], C.x1, C.z0, C.z1], [hole[0], hole[1], hole[3], C.z1]]) B.box('ceilPlank', a, b, top, top + 0.02, c, d, { skip: 'xXyzZ', grain: 1 });
  for (let x = C.x0 + 0.3; x < C.x1; x += 0.6) {
    const inHole = x > hole[0] - 0.05 && x < hole[1] + 0.05;
    B.box('wood', x - 0.028, x + 0.028, top - 0.19, top, inHole ? hole[3] + 0.06 : C.z0, C.z1, { grain: 1, jit: 1 });
  }
  B.box('wood', hole[0], hole[1], top - 0.19, top, hole[3], hole[3] + 0.06, { jit: 1 });
  for (const x of [hole[0] - 0.05, hole[1]]) B.box('wood', x, x + 0.05, top - 0.19, top, C.z0, C.z1, { jit: 1 });
  // main beam and posts
  B.box('wood', C.x0, hole[0] - 0.05, top - 0.36, top - 0.19, 2.6, 2.75, { jit: 1 }); B.box('wood', hole[1] + 0.05, C.x1, top - 0.36, top - 0.19, 2.6, 2.75, { jit: 1 });
  for (const [x, z] of [[5.9, 2.675], [9.6, 2.675]]) {
    B.box('wood', x - 0.07, x + 0.07, y, top - 0.36, z - 0.07, z + 0.07, { grain: 1, jit: 1 }); masonry(B, 'stone', x - 0.16, x + 0.16, y - 0.04, y + 0.1, z - 0.15, z + 0.15, { r: 0.04, seg: 0.08, amp: 0.012 });
    col.push({ x0: x - 0.1, x1: x + 0.1, y0: y, y1: top, z0: z - 0.1, z1: z + 0.1, solid: true, light: true, sight: false, on: true });
  }
  // pipes
  B.cyl('iron', [C.x0, top - 0.3, 5.3], [C.x1, top - 0.34, 5.3], 0.045); B.cyl('brass', [C.x0, top - 0.25, 5.2], [C.x1, top - 0.25, 5.2], 0.013);
  B.cyl('iron', [9.0, top, 5.35], [9.0, y, 5.35], 0.05);
  // stairs
  const n = S.steps, rise = -CELLAR_Y / n, run = (S.zTop - S.zBot) / n, ang = Math.atan2(rise, run), len = Math.hypot(-CELLAR_Y, S.zTop - S.zBot);
  for (let i = 0; i < n - 1; i++) {
    const ty = -(i + 1) * rise, z1 = S.zTop - i * run;
    B.box('plank', S.x0, S.x1, ty - 0.035, ty, z1 - run - 0.025, z1, { jit: 1 , grain: 1});
    push(S.x0, S.x1, ty - 0.035, ty, z1 - run - 0.02, z1);
  }
  for (const x of [S.x0 - 0.02, S.x1 + 0.02]) B.slab('wood', [x, CELLAR_Y / 2 - 0.1, (S.zTop + S.zBot) / 2], [0.045, 0.26, len + 0.1], [-ang, 0, 0], 1);
  // slatted cheeks under the stairs: you can see out between the boards
  // four of the boards on the near side are nailed to two ledges and nothing else: a hatch
  const hatch = new Batch(B.M), house = B; HIDE_PARTS.push({ hide: 'stairs', batch: hatch, hinge: [S.x0 - 0.04, 2.87], turn: -1, rest: 0.02, open: 1.72 });
  for (const v of [0.42, 1.3]) hatch.box('plank', S.x0 - 0.024, S.x0 - 0.002, y + v, y + v + 0.095, 2.9, 3.5, { grain: 1 });
  for (const [x, gap] of [[S.x0 - 0.05, 0.035], [S.x1 + 0.03, 0.008]]) for (let z = S.zBot + 0.28; z < S.zTop - 0.02; z += 0.135 + gap) {
    const B = x < S.x0 && z > 2.8 && z < 3.45 ? hatch : house;
    const w = 0.135;
    const z1 = Math.min(z + w, S.zTop), saw = (rnd() - 0.5) * 0.016, up = v => Math.min(top - 0.19, CELLAR_Y + (v - S.zBot) / (S.zTop - S.zBot) * -CELLAR_Y - 0.085 + saw), a = up(z), b = up(z1), X1 = x + 0.022, T = B.M.plank.userData.tile, ju = rnd() * 7, jv = rnd() * 7, lean = (rnd() - 0.5) * 0.006; if (a < y + 0.1) continue;
    for (const [X, s] of [[x + lean, -1], [X1 + lean, 1]]) { const q = [[X, y, z, 0], [X, y, z1, 0], [X, b, z1, b - y], [X, a, z, a - y]], u = q.map(p => [(p[2] - z) / T + ju, p[3] / T + jv]); const o = s < 0 ? [0, 1, 2, 3] : [1, 0, 3, 2]; B.quad('plank', ...o.map(k => q[k].slice(0, 3)), [s, 0, 0], o.flatMap(k => u[k])); }
    for (const [v, t, s] of [[z, a, -1], [z1, b, 1]]) { const q = [[x + lean, y, v], [X1 + lean, y, v], [X1 + lean, t, v], [x + lean, t, v]], u = [[0, 0], [0.022, 0], [0.022, t - y], [0, t - y]].map(p => [p[0] / T + ju, p[1] / T + jv]), o = s > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2]; B.quad('plank', ...o.map(k => q[k]), [0, 0, s], o.flatMap(k => u[k])); }
  }
  B.box('plank', S.x0, S.x1, y, top - 0.19, S.zTop, S.zTop + 0.03);
  col.push({ x0: S.x0 - 0.08, x1: S.x0, y0: y, y1: -0.3, z0: S.zBot + 0.05, z1: S.zTop, solid: true, light: true, sight: false, on: true, tag: 'cheek' });
  col.push({ x0: S.x1, x1: S.x1 + 0.08, y0: y, y1: -0.3, z0: S.zBot + 0.05, z1: S.zTop, solid: true, light: true, sight: false, on: true, tag: 'cheek' });
  push(S.x0, S.x1, y, top, S.zTop, S.zTop + 0.05, true);
  // hand rail
  // (the pole itself, with its brackets, is in world-hirsi.js)
  B.slab('woodRed', [S.x1 - 0.052, y + 0.51, S.zBot + 0.02], [0.062, 1.06, 0.06], [0.02, 0.1, 0.025], 1);
}

// ---------- soft folds ----------
export function drape(w, h, folds, depth, seg = 48, rows = 10, pinch = 0.6) {
  const g = new THREE.PlaneGeometry(1, 1, seg, rows), P = g.attributes.position, U = g.attributes.uv, ph = rnd() * 6;
  for (let i = 0; i < P.count; i++) {
    const u = U.getX(i), v = U.getY(i), a = (u + 0.022 * Math.sin(u * 9 + ph) + 0.012 * Math.sin(u * 23 + ph * 2) + (1 - v) * 0.012 * Math.sin(u * 6 + ph)) * folds * Math.PI * 2 + ph, k = 1 - v * (1 - pinch);
    P.setXYZ(i, (u - 0.5) * w * (0.92 + 0.08 * (1 - v)) + Math.sin(a * 2) * 0.006, (v - 1) * h - (1 - v) * Math.sin(u * 9 + ph) * 0.012, (Math.sin(a) * 0.8 + Math.sin(a * 0.5 + 1.7) * 0.45) * depth * k);
    U.setXY(i, u * w * 2.2, v * h * 1.4);
  }
  g.computeVertexNormals(); return g;
}

// A curtain as it really hangs: gathered on the rod, folds that run straight down and deepen, some merging, a hem heavy enough to pull them straight.
// side: which edge is at the wall. pocket: threaded on the rod, no rings. tie: height of a tie-back. loose: from here on (0 wall, 1 middle of the window) the hooks have come off.
export function hanging(w, h, { folds = 4, depth = 0.04, seg = 46, rows = 26, side = 1, tie = 0, slip = 0, pocket = 0, loose = 0 } = {}) {
  const g = new THREE.PlaneGeometry(1, 1, seg + 2, rows + 2), P = g.attributes.position, U = g.attributes.uv, a1 = rnd() * 6, a2 = rnd() * 6, a3 = rnd() * 6, a4 = rnd() * 6, nF = Math.max(3, Math.round(folds * 1.9)), F = [], hem = 0.045;
  let c0 = 0; for (let i = 0; i < nF; i++) { const st = 0.4 + rnd() * 1.2; F.push({ c: c0 + st / 2, w: st * (0.26 + rnd() * 0.12), d: 0.45 + rnd() ** 1.3 * 1.5, dr: (rnd() - 0.5) * 0.07, t: rnd(), p: rnd() * 6 }); c0 += st; } for (const f of F) { f.c /= c0; f.w /= c0; }
  const cr = Array.from({ length: 12 }, () => ({ u: rnd(), v: rnd(), a: (rnd() - 0.5) * 2.4, l: 0.08 + rnd() * 0.2, d: (0.3 + rnd() * 0.7) * 0.006 })), ph = pocket ? 0.026 : 0, xT = side * (w * 0.5 - 0.03), sT = h - tie, wall = u => (side > 0 ? 1 - u : u);
  const pos = (u, v) => {
    const s = v * h, n = wall(u); let z = 0, dx = 0;
    for (const f of F) { const q = (u - f.c - f.dr * v - 0.008 * Math.sin(v * 3 + f.p)) / f.w, grow = f.t < 0.3 ? 1.1 - v * 0.75 : f.t > 0.7 ? 0.25 + v * 0.95 : 0.8 + 0.3 * v, b = Math.exp(-(Math.abs(q) ** 1.7)) * f.d * grow; z += b; dx -= b * Math.sin(Math.max(-1.6, Math.min(1.6, q))) * 0.45; }
    const ga = Math.exp(-s / 0.13), pl = Math.sin(u * nF * 12.6 + a1 + 0.9 * Math.sin(u * 9 + a2)) + 0.5 * Math.sin(u * nF * 21 + a3); // small gathers under the rod, gone a hand further down
    z = (z - 0.6) * depth * (0.55 + 0.75 * Math.min(1, s / 0.5) + 0.25 * v) + ga * depth * 0.36 * pl;
    for (const c of cr) { const x = (u - c.u) * w, y = (v - c.v) * h, q = x * Math.sin(c.a) + y * Math.cos(c.a), r = x * Math.cos(c.a) - y * Math.sin(c.a); z += c.d * Math.exp(-((q / 0.012) ** 2)) * Math.exp(-((r / c.l) ** 2)); }
    let x = (u - 0.5) * w * (0.95 + 0.08 * v) + dx * depth * 1.3, y = ph - s - v * v * (0.02 * Math.sin(u * 5 + a2) + 0.013 * Math.sin(u * 13 + a1) + 0.024 * (u - 0.5) * Math.sin(a4) + 0.3 * Math.max(0, z)) - (pocket ? 0.004 * pl * Math.exp(-s / 0.03) : 0.013 * Math.max(0, Math.sin(u * folds * 6.28 + a1)) * Math.exp(-s / 0.07));
    if (pocket) z = z * (1 - 0.75 * Math.exp(-(((s - ph) / 0.02) ** 2))) + 0.0145 * Math.exp(-(((s - ph) / 0.017) ** 2)); // the pocket goes round the rod
    if (slip) { const q = Math.exp(-(((u - slip) * 8) ** 2)); y -= 0.05 * q * Math.exp(-s / 0.45); z += 0.012 * q * Math.exp(-s / 0.2); }
    if (tie) { // drawn aside: swept in towards the band, creases running to it, then straight down again
      const p = Math.min(1, s / sT), e = p ** 1.9, below = Math.max(0, s - sT), nar = 0.085 + 0.19 * Math.min(1, below / 0.55) ** 0.8, x2 = xT - side * (nar - 0.085) * 0.45 + (u - 0.5) * nar, far = (n - 0.1) * w, near = Math.exp(-(((s - sT) / 0.09) ** 2));
      x = x * (1 - e) + x2 * e; z = z * (1 - 0.6 * near) * (p < 1 ? 1 : 1.25) + 0.03 * Math.sin(p * 3.14) * (0.3 + n) + 0.012 * p * p * (p < 1 ? 1 : 0) * Math.sin(n * 17 + a1) + 0.014 * near; y += far * far / (2 * sT) * p * p;
    }
    if (loose) { const t = Math.max(0, (n - loose) / (1 - loose)), d = t * (1 - loose) * w, xl = (side > 0 ? 0.5 - loose : loose - 0.5) * w, q = Math.min(1, s / 0.9); if (t > 0) { x = xl + (x - xl) * (0.3 + 0.3 * q) + 0.012 * Math.sin(s * 5 + a3) * t; y -= d * (0.94 - 0.1 * Math.sin(t * 3.1)); z = z * 1.25 + 0.03 * t * (1 - q) + 0.02 * Math.sin(t * 9 + s * 3 + a1) * t; } y = Math.max(y, -h - 0.22); }
    return [x, y, z];
  };
  // the outer columns and the last rows turn back behind the cloth: an edge with thickness, and a doubled hem
  const W1 = seg + 3; for (let j = 0; j < rows + 3; j++) for (let i = 0; i < W1; i++) {
    let u = (i - 1) / seg, v = (j / rows) ** (h > 0.8 ? 1.35 : 1), back = 0; if (i === 0) { u = 0.012 / w; back = 1; } else if (i === W1 - 1) { u = 1 - 0.012 / w; back = 1; } if (j === rows + 1) { v = 1 - 0.002; back = 0.6; } else if (j === rows + 2) { v = 1 - hem / h; back = 1; }
    const [x, y, z] = pos(u, v), k = j * W1 + i; P.setXYZ(k, x, y, z - back * 0.0055); U.setXY(k, u * w * 2.2 + a1, (1 - v) * h * 2.2);
  }
  g.computeVertexNormals(); return g;
}

// ---------- fixed fittings ----------
export function buildFittings(B, C, col) { // B static, C curtains (sway shader, kept apart)
  const solid = (x0, x1, y0, y1, z0, z1, o = {}) => col.push({ x0, x1, y0, y1, z0, z1, solid: true, light: true, sight: true, on: true, ...o });
  const at = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  // curtains
  for (const E of ENTRIES) {
    if (E.kind !== 'window' || E.id === 'bathN') continue;
    const cafe = E.id === 'kitS', ry = Math.atan2(E.nx, E.nz), off = 0.12 + (cafe ? 0.06 : 0.125), tx = E.nz, tz = -E.nx;
    const px = s => [E.x + E.nx * off + tx * s, E.z + E.nz * off + tz * s], yR = E.y1 + 0.16, half = E.w / 2 + 0.2;
    const [ax, az] = px(-half - 0.06), [bx, bz] = px(half + 0.06);
    B.cyl(cafe ? 'brass' : 'iron', [ax, yR, az], [bx, yR, bz], 0.011);
    for (const s of [-1, 1]) { const [x, z] = px(s * (half + 0.075)); B.geo('brass', new THREE.SphereGeometry(0.022, 10, 8), at(x, yR, z)); const [hx, hz] = px(s * (half - 0.02)); B.cyl('iron', [hx, yR, hz], [hx - E.nx * (off - 0.12), yR, hz - E.nz * (off - 0.12)], 0.007); }
    // no two windows are dressed alike: s -1 / 1 are the two panels, w their width
    const dress = { bedN: [{ s: -1, w: 0.4, pocket: 1 }, { s: 1, w: 0.36, pocket: 1 }], bedW: [{ s: -1, w: 0.36 }, { s: 1, w: 0.46, loose: 0.42 }], studyN: [{ s: -1, w: 0.62 }, { s: 1, w: 0.33 }], livS1: [{ s: -1, w: 0.56, tie: 0.98, pocket: 1 }], livS2: [{ s: -1, w: 0.44, slip: 0.4 }, { s: 1, w: 0.4 }], livW: [], kitS: [{ s: -1, w: 0.3 }, { s: 1, w: 0.34 }] }[E.id] || [], h = cafe ? 1.0 : yR - (E.id === 'studyN' ? 0.5 : E.id === 'livS2' ? 0.2 : 0.3), val = E.id === 'livW' ? 0.36 : E.id === 'livS1' ? 0.24 : 0;
    if (val) { const [x, z] = px(0); C.geo('curtain', hanging(E.w + 0.44, val, { folds: 9, depth: 0.024, seg: 84, rows: 7, pocket: 1, slip: E.id === 'livW' ? 0.7 : 0 }), at(x + E.nx * 0.012, yR + 0.002, z + E.nz * 0.012, ry)); }
    for (const { s, w, pocket = 0, tie = 0, loose = 0, slip = 0 } of dress) {
      const [x, z] = px(s * (half - w / 2 + 0.03));
      C.geo('curtain', hanging(w, h * (0.985 + rnd() * 0.02), { folds: w * 10, depth: cafe ? 0.026 : 0.036 + 0.012 * rnd(), seg: Math.round(26 + w * 40), side: s, tie, slip, pocket, loose }), at(x, yR + 0.002, z, ry));
      const n = Math.round(w / 0.062); if (!pocket) for (let i = 0; i < n; i++) { if (loose && (i + 0.5) / n > loose + 0.04) continue; const [rx, rz] = px(s * (half + 0.03) - s * (i + 0.5 + (rnd() - 0.5) * 0.5) * w / n); B.geo(cafe ? 'brass' : 'iron', new THREE.TorusGeometry(0.0165, 0.0018, 4, 10), new THREE.Matrix4().makeRotationY(ry + Math.PI / 2 + (rnd() - 0.5) * 0.5).setPosition(rx, yR - 0.004, rz)); }
      if (loose) for (const q of [0.75, 0.86]) { const [rx, rz] = px(s * (half + 0.03 - q * w)); B.geo('iron', new THREE.TorusGeometry(0.0165, 0.0018, 4, 10), new THREE.Matrix4().makeRotationY(ry + Math.PI / 2 + 0.3).setPosition(rx, yR - 0.006, rz)); } // rings left empty
      if (tie) { const [tx2, tz2] = px(s * half), [kx, kz] = px(s * (half + 0.075)), W0 = -E.nx * (off - 0.12), W2 = -E.nz * (off - 0.12); B.tint = [0.2, 0.05, 0.036]; for (const [dy, q] of [[0, 1], [0.017, 0.96], [-0.016, 0.95]]) B.geo('cloth', new THREE.TorusGeometry(0.05 * q, 0.0105, 6, 20), new THREE.Matrix4().compose(V(tx2 + E.nx * 0.012, tie + dy, tz2 + E.nz * 0.012), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.1, ry, 0.12 * s, 'YXZ')), V(1.05, 0.72, 1.3))); B.geo('cloth', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(tx2, tie + 0.01, tz2), V((tx2 + kx) / 2, tie + 0.018, (tz2 + kz) / 2), V(kx + W0, tie + 0.045, kz + W2)]), 10, 0.007, 6), new THREE.Matrix4()); for (const q of [-0.012, 0.014]) B.geo('cloth', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(tx2 + E.nx * 0.05, tie, tz2 + E.nz * 0.05), V(tx2 + E.nx * 0.06 + tx * q, tie - 0.05, tz2 + E.nz * 0.06 + tz * q), V(tx2 + E.nx * 0.05 + tx * q * 2.2, tie - 0.13, tz2 + E.nz * 0.05 + tz * q * 2.2)]), 8, 0.006, 5), new THREE.Matrix4()); B.cyl('iron', [kx + W0, tie + 0.045, kz + W2], [kx, tie + 0.05, kz], 0.004); }
    }
    if (cafe) { const [x, z] = px(0); C.geo('curtain', hanging(E.w + 0.4, 0.25, { folds: 8.4, depth: 0.02, seg: 80, rows: 5, slip: 0.62 }), at(x, yR + 0.004, z, ry)); }
  }
  // bath tub
  {
    const cx = 4.98, cz = 1.15, prof = [[0.27, 0.72, 0.0], [0.31, 0.77, 0.1], [0.345, 0.80, 0.5], [0.375, 0.825, 0.545], [0.38, 0.83, 0.565], [0.37, 0.82, 0.58], [0.335, 0.785, 0.578], [0.315, 0.765, 0.54], [0.27, 0.70, 0.2], [0.21, 0.6, 0.12], [0.02, 0.1, 0.1]], seg = 48, p = [], u = [], idx = [];
    for (const [a, b, yy] of prof) for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), k = Math.pow(Math.abs(c) ** 4 + Math.abs(s) ** 4, -0.25), q = Math.min(k, 1.25); p.push(cx + c * a * q, yy, cz + s * b * q); u.push(0, 0); }
    for (let r = 0; r < prof.length - 1; r++) for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); B.geo('enamel', g, new THREE.Matrix4());
    B.cyl('chrome', [4.98, 0.72, 0.13], [4.98, 0.72, 0.4], 0.016); B.cyl('chrome', [4.98, 0.725, 0.39], [4.98, 0.66, 0.4], 0.014);
    for (const s of [-1, 1]) { B.cyl('chrome', [4.98 + s * 0.09, 0.78, 0.13], [4.98 + s * 0.09, 0.78, 0.2], 0.012); B.geo('chrome', new THREE.TorusGeometry(0.024, 0.007, 8, 14), at(4.98 + s * 0.09, 0.78, 0.205)); }
    B.cyl('chrome', [4.98, 0.8, 0.14], [4.98, 1.98, 0.14], 0.01); B.cyl('chrome', [4.98, 1.98, 0.14], [4.98, 1.96, 0.32], 0.01); B.lathe('chrome', [[0.012, 0.04], [0.02, 0.03], [0.055, 0], [0, 0]], [4.98, 1.91, 0.33]);
    solid(4.56, 5.38, 0, 0.58, 0.3, 2.0);
    B.cyl('chrome', [5.4, 2.0, 0.12], [5.4, 2.0, 2.12], 0.012); B.cyl('chrome', [5.4, 2.0, 2.12], [4.56, 2.0, 2.12], 0.012);
    // shower curtain, with the gap you look out through
    C.geo('shower', hanging(0.9, 1.66, { folds: 5.6, depth: 0.03, seg: 58, slip: 0.7 }), at(5.4, 1.985, 0.57, Math.PI / 2)); const drawn = new Batch(B.M); HIDE_PARTS.push({ hide: 'tub', batch: drawn, slide: [5.4, 2.12], rest: 1, open: 0.36 }); drawn.geo('shower', hanging(0.82, 1.64, { folds: 6.3, depth: 0.028, seg: 58 }), at(5.4, 1.985, 1.71, Math.PI / 2));
    C.geo('shower', hanging(0.82, 1.65, { folds: 5.2, depth: 0.028, seg: 54, slip: 0.3 }), at(4.97, 1.985, 2.12, 0));
    for (let i = 0; i < 26; i++) (i > 10 && i < 18 ? drawn : B).geo('chrome', new THREE.TorusGeometry(0.0165, 0.0016, 4, 10), i < 18 ? at(5.4, 1.992, 0.16 + i * 0.112 + (rnd() - 0.5) * 0.03, 0.2) : at(4.62 + (i - 18) * 0.1, 1.992, 2.12, Math.PI / 2));
    col.push({ x0: 5.37, x1: 5.43, y0: 0.35, y1: 2, z0: 0.15, z1: 2.12, solid: false, light: true, sight: true, on: true }, { x0: 4.56, x1: 5.4, y0: 0.35, y1: 2, z0: 2.1, z1: 2.14, solid: false, light: true, sight: true, on: true });
  }
  // wash basin
  {
    const x = 5.95, z = 0.36;
    B.lathe('enamel', [[0.11, 0], [0.1, 0.03], [0.07, 0.1], [0.06, 0.5], [0.08, 0.66], [0.1, 0.7]], [x, 0, z - 0.02], 20);
    B.lathe('enamel', [[0.02, 0.68], [0.12, 0.7], [0.23, 0.8], [0.255, 0.845], [0.25, 0.86], [0.225, 0.855], [0.19, 0.8], [0.1, 0.755], [0.015, 0.75]], [x, 0, z], 32, 1.1, 0.88);
    B.box('enamel', x - 0.26, x + 0.26, 0.8, 0.89, 0.12, 0.2); B.cyl('chrome', [x, 0.88, 0.18], [x, 0.96, 0.2], 0.012); B.cyl('chrome', [x, 0.96, 0.19], [x, 0.93, 0.31], 0.01);
    for (const s of [-1, 1]) B.lathe('chrome', [[0.012, 0], [0.012, 0.03], [0.026, 0.035], [0.022, 0.05], [0, 0.052]], [x + s * 0.13, 0.89, 0.165], 12);
    B.cyl('chrome', [x, 0.7, z - 0.05], [x, 0.4, 0.14], 0.016);
    solid(x - 0.27, x + 0.27, 0, 0.86, 0.12, 0.6, { sight: false });
  }
  // toilet on the east wall
  {
    const x = 6.45, z = 1.25;
    B.lathe('enamel', [[0.13, 0], [0.12, 0.05], [0.1, 0.18], [0.13, 0.3], [0.19, 0.38], [0.195, 0.4], [0.15, 0.4], [0.11, 0.3], [0.02, 0.24]], [x, 0, z], 28, 1.18, 0.95);
    B.lathe('white', [[0.205, 0.405], [0.2, 0.425], [0.115, 0.42], [0.115, 0.405]], [x, 0, z], 28, 1.18, 0.95);
    { // the lid: pressed wood under white paint, rolled at the rim, cut straight where it is hinged
      const g = new THREE.LatheGeometry([[0, 0.012], [0.09, 0.0115], [0.16, 0.0085], [0.188, 0.004], [0.2, -0.003], [0.2025, -0.009], [0.199, -0.0135], [0.19, -0.0145], [0.18, -0.0105], [0.12, -0.0065], [0, -0.005]].reverse().map(p => new THREE.Vector2(...p)), 44), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const a = P.getX(i), b = P.getZ(i); P.setXYZ(i, Math.max(-0.176, a * 1.15 + 0.01 * (b / 0.2) ** 2), P.getY(i) + 0.0016 * Math.sin(b * 14 + 1), b * 0.93); } g.computeVertexNormals();
      B.geo('white', g, new THREE.Matrix4().compose(V(6.669, 0.624, z + 0.003), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.012, 0, Math.PI / 2 - 0.15)), V(1, 1, 1)));
      for (const q of [-0.075, 0.075]) { B.cyl('chrome', [6.655, 0.436, z + q - 0.022], [6.655, 0.436, z + q + 0.022], 0.0085, 0.0085, 10); B.cyl('chrome', [6.655, 0.404, z + q], [6.655, 0.436, z + q], 0.006, 0.006, 8); B.lathe('chrome', [[0.015, 0], [0.014, 0.004], [0.006, 0.007]], [6.655, 0.402, z + q], 12); }
      for (const [q, h] of [[-0.12, 0.8], [0.115, 0.79]]) B.lathe('dark', [[0.011, 0], [0.01, 0.006], [0, 0.007]], [6.62 + 0.0, 0.4255, z + q], 10);
    }
    B.box('enamel', 6.74, 6.93, 0.4, 0.76, z - 0.21, z + 0.21); B.box('enamel', 6.73, 6.94, 0.76, 0.785, z - 0.22, z + 0.22); B.cyl('chrome', [6.735, 0.69, z - 0.14], [6.72, 0.69, z - 0.08], 0.008);
    solid(6.2, 6.94, 0, 0.42, z - 0.22, z + 0.22, { sight: false }); solid(6.7, 6.94, 0.4, 0.78, z - 0.22, z + 0.22, { sight: false });
  }
  // mirror over the towel hooks, bath mat

  // kitchen run
  {
    const z0 = 9.3, z1 = 9.88, x0 = 7.6, x1 = 11.25, sx0 = 9.2, sx1 = 10.0, sz0 = 9.4, sz1 = 9.78;
    B.box('dark', x0, x1, 0, 0.1, z0 + 0.06, z1); B.box('cab', x0, x1, 0.1, 0.88, z0 + 0.02, z1, { skip: 'zyY' });
    const n = 6, w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const a = x0 + i * w + 0.008, b = a + w - 0.016, f = z0 + 0.02;
      const pull = i === 4 ? 0.17 : i === 1 ? 0.03 : 0, panel = (y0, y1, o = 0) => { const f = z0 + 0.02 - o; if (o) { for (const x of [a + 0.02, b - 0.032]) B.box('fresh', x, x + 0.012, y0 + 0.03, y1 - 0.03, f, z0 + 0.03); B.box('fresh', a + 0.02, b - 0.02, y0 + 0.03, y0 + 0.04, f, z0 + 0.03); B.box('dark', a + 0.01, b - 0.01, y0, y1, z0 + 0.012, z0 + 0.019); } B.box('cab', a, b, y0, y1, f - 0.014, f, { skip: 'z', jit: 1 }); const r = 0.055; for (const q of [[a, b, y0, y0 + r], [a, b, y1 - r, y1], [a, a + r, y0 + r, y1 - r], [b - r, b, y0 + r, y1 - r]]) B.box('cab', ...q, f - 0.024, f - 0.014, { skip: 'z', jit: 1 }); };
      panel(0.115, 0.68); panel(0.695, 0.865, pull);
      for (const [kx, ky, p = 0] of [[i % 2 ? a + 0.04 : b - 0.04, 0.6], [(a + b) / 2, 0.78, pull]]) { const q = f - p; B.geo('brass', new THREE.SphereGeometry(0.015, 10, 8), at(kx, ky, q - 0.04)); B.cyl('brass', [kx, ky, q - 0.015], [kx, ky, q - 0.04], 0.006); }
    }
    const top = (a, b, c, d) => B.box('counter', a, b, 0.88, 0.92, c, d);
    top(x0 - 0.015, sx0, z0 - 0.015, z1); top(sx1, x1, z0 - 0.015, z1); top(sx0, sx1, z0 - 0.015, sz0); top(sx0, sx1, sz1, z1);
    // basin
    B.box('enamel', sx0 - 0.005, sx1 + 0.005, 0.72, 0.725, sz0 - 0.005, sz1 + 0.005); for (const q of [[sx0 - 0.01, sx0, sz0, sz1], [sx1, sx1 + 0.01, sz0, sz1], [sx0, sx1, sz0 - 0.01, sz0], [sx0, sx1, sz1, sz1 + 0.01]]) B.box('enamel', q[0], q[1], 0.72, 0.926, q[2], q[3]);
    B.lathe('chrome', [[0, 0.002], [0.03, 0.002], [0.034, 0]], [9.6, 0.726, 9.59], 16);
    B.cyl('chrome', [9.6, 0.92, 9.82], [9.6, 1.13, 9.82], 0.012); B.geo('chrome', new THREE.TorusGeometry(0.075, 0.01, 8, 18, Math.PI), at(9.6, 1.13, 9.745, Math.PI / 2)); B.cyl('chrome', [9.6, 1.13, 9.67], [9.6, 1.08, 9.67], 0.01);
    for (const s of [-1, 1]) B.lathe('chrome', [[0.012, 0], [0.01, 0.035], [0.028, 0.04], [0.024, 0.055], [0, 0.058]], [9.6 + s * 0.12, 0.92, 9.82], 12);
    for (const q of [[x0, 11.28, 0.92, 1.0], [x0, 8.86, 1.0, 1.42], [10.34, 11.28, 1.0, 1.42]]) B.box('boards', q[0], q[1], q[2], q[3], z1 - 0.016, z1, { jit: 1 }); B.box('trim', x0, 8.86, 1.42, 1.45, z1 - 0.022, z1); B.box('trim', 10.34, 11.28, 1.42, 1.45, z1 - 0.022, z1);
    solid(x0, x1, 0, 0.92, z0, z1);
    // wall cupboards
    for (const [a, b] of [[7.6, 8.62], [10.46, 11.24]]) {
      B.box('cab', a, b, 1.46, 2.2, 9.56, 9.88, { jit: 1 }); B.box('trim', a - 0.02, b + 0.02, 2.2, 2.235, 9.53, 9.88); const m = (a + b) / 2;
      for (const [p, q, k] of [[a + 0.01, m - 0.005, m - 0.05], [m + 0.005, b - 0.01, m + 0.05]]) { for (const r of [[p, q, 1.47, 1.53], [p, q, 2.13, 2.19], [p, p + 0.055, 1.53, 2.13], [q - 0.055, q, 1.53, 2.13]]) B.box('cab', ...r, 9.538, 9.56, { skip: 'z', jit: 1 }); B.geo('brass', new THREE.SphereGeometry(0.014, 10, 8), at(k, 1.56, 9.522)); }
      solid(a, b, 1.46, 2.2, 9.56, 9.88);
    }
  }
  // refrigerator: an old round-shouldered one, two doors on a worn gasket
  {
    const X = 9.93, slab = (w, h, d, r, rt, x, y, z) => { const S = new THREE.Shape(), e = 0.018, W = w / 2 - e, H2 = h - 2 * e; S.moveTo(-W + r, 0); S.lineTo(W - r, 0); S.quadraticCurveTo(W, 0, W, r); S.lineTo(W, H2 - rt); S.quadraticCurveTo(W, H2, W - rt, H2); S.lineTo(-W + rt, H2); S.quadraticCurveTo(-W, H2, -W, H2 - rt); S.lineTo(-W, r); S.quadraticCurveTo(-W, 0, -W + r, 0); B.geo('fridge', new THREE.ExtrudeGeometry(S, { depth: d - 2 * e, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelSegments: 5, curveSegments: 10 }), at(x, y + e, z + e)); };
    slab(0.7, 1.6, 0.5, 0.02, 0.08, X, 0.07, 5.68); slab(0.69, 1.02, 0.075, 0.025, 0.02, X, 0.1, 6.185); slab(0.69, 0.5, 0.075, 0.02, 0.075, X, 1.135, 6.185);
    B.box('dark', X - 0.325, X + 0.325, 0.1, 1.62, 6.165, 6.2); B.box('dark', 9.6, 10.26, 0.0, 0.07, 5.72, 6.12); for (const x of [9.63, 10.23]) B.cyl('iron', [x, 0, 6.13], [x, 0.075, 6.13], 0.016);
    const handle = (y0, y1) => { const c = new THREE.CatmullRomCurve3([V(9.645, y0, 6.255), V(9.645, y0 + 0.012, 6.288), V(9.645, (y0 + y1) / 2, 6.298), V(9.645, y1 - 0.012, 6.288), V(9.645, y1, 6.255)]); B.geo('chrome', new THREE.TubeGeometry(c, 18, 0.0095, 8), new THREE.Matrix4()); for (const y of [y0, y1]) B.box('chrome', 9.631, 9.659, y - 0.02, y + 0.02, 6.255, 6.263); };
    handle(1.2, 1.4); handle(0.8, 1.04); B.box('chrome', 10.05, 10.2, 1.535, 1.556, 6.258, 6.264); for (const y of [1.16, 1.1]) B.box('chrome', 10.24, 10.282, y - 0.018, y + 0.018, 6.18, 6.262);
    solid(9.58, 10.28, 0, 1.7, 5.66, 6.26);
  }
  // table cloth
  {
    const x = 10.3, z = 7.45, W = 2.44, D = 0.93, y = 0.735, B2 = 0.33;
    { const g = new THREE.PlaneGeometry(W, D, 110, 42), P = g.attributes.position, U = g.attributes.uv; g.rotateX(-Math.PI / 2); const cr = Array.from({ length: 16 }, () => [(rnd() - 0.5) * W, (rnd() - 0.5) * D, rnd() * 3.14, 0.12 + rnd() * 0.4, 0.002 + rnd() * 0.0035]); for (let i = 0; i < P.count; i++) { const px = P.getX(i), pz = P.getZ(i), e = Math.min(1, (D / 2 - Math.abs(pz)) * 14, (W / 2 - Math.abs(px)) * 14); let h = 0; for (const [a, b, t, l, d] of cr) { const s = (px - a) * Math.sin(t) + (pz - b) * Math.cos(t), r = (px - a) * Math.cos(t) - (pz - b) * Math.sin(t); h += d * Math.exp(-((s / 0.013) ** 2) - (r / l) ** 2); } for (const q of [-0.61, 0, 0.61]) h += 0.0022 * Math.exp(-(((px - q) / 0.006) ** 2)); h += 0.0022 * Math.exp(-((pz / 0.006) ** 2)); P.setXYZ(i, px, 0.004 + Math.min(0.0062, h) * e, pz); U.setXY(i, px / 0.8, pz / 0.8); } g.computeVertexNormals(); B.geo('linen', g, at(x, y, z)); } B.box('linen', x - W / 2, x + W / 2, y - 0.004, y, z - D / 2, z + D / 2, { skip: 'xXyzZ' });
    for (const [w, px, pz, ry] of [[W, x, z + D / 2, 0], [W, x, z - D / 2, Math.PI], [D, x + W / 2, z, Math.PI / 2], [D, x - W / 2, z, -Math.PI / 2]]) {
      const g = drape(w / 0.99, B2, w * 3.3, 0.022, Math.round(w * 40), 8, 0.05), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, (U.getX(i) / 2.2 - w / 1.98) / 0.8, (D / 2 + B2 - U.getY(i) / 1.4) / 0.8); for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) + 0.004 + 0.035 * (-P.getY(i) / B2)); g.computeVertexNormals(); B.geo('linen', g, at(px, y + 0.006, pz, ry));
    }
    col.push({ x0: x - W / 2, x1: x + W / 2, y0: 0.42, y1: 0.75, z0: z - D / 2, z1: z + D / 2, solid: false, light: true, sight: true, on: true });
  }
  // the bed stands on blocks, leaving room to crawl under it
  for (const x of [2.47, 4.35]) for (const z of [0.84, 2.17]) { B.box('wood', x - 0.075, x + 0.075, 0, 0.17, z - 0.075, z + 0.075, { jit: 1 }); col.push({ x0: x - 0.075, x1: x + 0.075, y0: 0, y1: 0.17, z0: z - 0.075, z1: z + 0.075, solid: false, light: true, sight: false, on: true }); }
  // wardrobe and closet with louvred doors
  for (const h of HIDES) if (h.box) {
    const [x0, x1, z0, z1] = h.box, ax = h.face[0] ? 'x' : 'z', f = h.face[0] || h.face[1], T = 2.02, t = 0.025, m = 'woodRed';
    const bx = (a, b, y0, y1, c, d, o) => B.box(m, a, b, y0, y1, c, d, { jit: 1, ...o });
    bx(x0, x1, T - t, T, z0, z1); bx(x0, x1, 0.06, 0.06 + t, z0, z1); bx(x0 - 0.03, x1 + 0.03, T, T + 0.05, z0 - 0.03, z1 + 0.03 > 4.13 && ax === 'z' ? z1 : z1 + 0.03);
    bx(x0, x1, 0, 0.06, z0 + 0.02, z1);
    for (const e of [-1, 1]) { // stiles, rails and a raised panel outside, not in one plane any more
      const S = (p, q, lo, hi, d, o = {}) => { const j = (rnd() - 0.5) * 0.004, e0 = ax === 'z' ? (e < 0 ? x0 : x1) : (e < 0 ? z0 : z1), c = e < 0 ? e0 - d - j : e0, k = e < 0 ? e0 : e0 + d + j; ax === 'z' ? bx(c, k, lo, hi, p, q, o) : bx(p, q, lo, hi, c, k, o); }, A = (ax === 'z' ? z0 : x0) + 0.002, Z = (ax === 'z' ? z1 : x1) - 0.002, V1 = { grain: 1, round: 0.005 }, V0 = { round: 0.005 };
      S(A, A + 0.07, 0.01, T - 0.002, 0.014, V1); S(Z - 0.07, Z, 0.01, T - 0.002, 0.014, V1); S(A + 0.0715, Z - 0.0715, T - 0.1, T - 0.004, 0.0135, V0); S(A + 0.0715, Z - 0.0715, 0.01, 0.15, 0.0135, V0); S(A + 0.0715, Z - 0.0715, 0.92, 1.01, 0.0135, V0);
      for (const [lo, hi] of [[0.175, 0.895], [1.035, T - 0.125]]) { const m = (A + Z) / 2 + 0.012; S(A + 0.095, m - 0.0012, lo, hi, 0.007, V1); S(m + 0.0012, Z - 0.095, lo + 0.002, hi - 0.003, 0.0055, V1); }
    }
    if (ax === 'z') { bx(x0, x0 + t, 0, T, z0, z1, { grain: 1 }); bx(x1 - t, x1, 0, T, z0, z1, { grain: 1 }); bx(x0, x1, 0, T, z1 - 0.012, z1, { grain: 1 }); }
    else { bx(x0, x1, 0, T, z0, z0 + t, { grain: 1 }); bx(x0, x1, 0, T, z1 - t, z1, { grain: 1 }); bx(x0, x0 + 0.012, 0, T, z0, z1, { grain: 1 }); }
    const u0 = ax === 'z' ? x0 + t : z0 + t, u1 = ax === 'z' ? x1 - t : z1 - t, um = (u0 + u1) / 2, fr = ax === 'z' ? (f < 0 ? z0 : z1) : (f < 0 ? x0 : x1);
    const db = (a, b, y0, y1, d = 0.024) => { const w0 = f < 0 ? fr : fr - d, w1 = f < 0 ? fr + d : fr; ax === 'z' ? bx(a, b, y0, y1, w0, w1) : bx(w0, w1, y0, y1, a, b); };
    const B0 = B; for (const [a, b, k] of [[u0 + 0.002, um - 0.002, 1], [um + 0.002, u1 - 0.002, -1]]) {
      const leaf = new Batch(B0.M); B = leaf; // built on its own, then hung a few degrees open
      const s = 0.055; db(a, a + s, 0.09, T - 0.03); db(b - s, b, 0.09, T - 0.03); db(a + s, b - s, T - 0.03 - 0.07, T - 0.03); db(a + s, b - s, 0.09, 0.19); db(a + s, b - s, 0.88, 0.95); db(a + s, b - s, 0.19, 0.88, 0.012);
      // forty years of fingers: no slat sits like the next, one is gone, one has snapped and hangs by its end
      const n = Math.floor((T - 0.12 - 0.985) / 0.042) + 1, gone = 3 + Math.floor(rnd() * (n - 8)), snap = (gone + 5 + Math.floor(rnd() * 5)) % n, lazy = Math.floor(rnd() * (n - 4)); let sag = 0;
      for (let i = 0; i < n; i++) {
        if (i === gone) continue; sag = sag * 0.6 + (rnd() - 0.5) * 0.004; const near = i > lazy && i < lazy + 4 ? 0.3 : 0, y = 0.985 + i * 0.042 + sag - near * 0.012, broke = i === snap, L = (b - a - 2 * s) * (broke ? 0.56 : 1), c = (a + b) / 2 - (broke ? (b - a - 2 * s) * 0.21 : 0) + (rnd() - 0.5) * 0.003, w = fr - f * (0.014 + (rnd() - 0.5) * 0.005), tilt = 0.52 + near + (rnd() - 0.5) * 0.3, roll = broke ? 0.2 : (rnd() - 0.5) * 0.026 + (rnd() < 0.12 ? 0.035 : 0), th = 0.0045 + rnd() * 0.002, dp = 0.028 + rnd() * 0.004, y1 = y - (broke ? 0.012 : 0);
        ax === 'z' ? B.slab(m, [c, y1, w], [L, th, dp], [-f * -tilt, 0, -roll]) : B.slab(m, [w, y1, c], [dp, th, L], [roll, 0, -f * tilt], 1);
      }
      const kx = k > 0 ? b - 0.028 : a + 0.028, kp = fr + f * 0.018; B.geo('brass', new THREE.SphereGeometry(0.014, 10, 8), ax === 'z' ? at(kx, 0.915, kp) : at(kp, 0.915, kx));
      B = B0; const th = k > 0 ? 0.085 : 0.012, hu = k > 0 ? a : b, rot = (ax === 'z' ? -f : f) * k * th, H0 = ax === 'z' ? V(hu, 0, fr) : V(fr, 0, hu); HIDE_PARTS.push({ hide: h.id, side: k, batch: leaf, hinge: [H0.x, H0.z], turn: Math.sign(rot), rest: th, open: 1.62 });
    }
    // hanging clothes pushed to the far side
    for (let i = 0; i < 4; i++) { const u = (h.id === 'wardrobe' ? x0 : z0) + 0.09 + i * 0.075, c = ax === 'z' ? (z0 + z1) / 2 + 0.05 : (x0 + x1) / 2 - 0.04; B.geo(i % 2 ? 'rugEdge' : 'curtain', drape(0.42, 1.0 + rnd() * 0.25, 3, 0.02, 24, 8), ax === 'z' ? at(u, 1.78, c, Math.PI / 2) : at(c, 1.78, u, 0)); }
    B.cyl('iron', ax === 'z' ? [x0, 1.82, (z0 + z1) / 2 + 0.05] : [(x0 + x1) / 2 - 0.04, 1.82, z0], ax === 'z' ? [x1, 1.82, (z0 + z1) / 2 + 0.05] : [(x0 + x1) / 2 - 0.04, 1.82, z1], 0.011);
    solid(x0, x1, 0, T, z0, z1, { tag: 'closet' });
  }
  // light switches and sockets
  // round bakelite, with cloth-covered wire stapled to the logs
  const plate = (x, y, z, nx, nz, sw) => {
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(nx, 0, nz)), at2 = (d, e = 0) => new THREE.Matrix4().compose(V(x + nx * d, y + e, z + nz * d), q, V(1, 1, 1)), L = (m, p, d) => B.geo(m, new THREE.LatheGeometry(p.map(v => new THREE.Vector2(...v)), 24), at2(d));
    L('woodRed', [[0.05, -0.03], [0.05, 0.008], [0.046, 0.013], [0, 0.013]], 0); L('dark', [[0.034, 0.012], [0.034, 0.026], [0.029, 0.034], [0.012, 0.037], [0, 0.037]], 0); if (sw) { L('dark', [[0.011, 0.036], [0.01, 0.05], [0, 0.051]], 0); B.slab('dark', [x + nx * 0.052, y, z + nz * 0.052], [nx ? 0.012 : 0.034, 0.009, nx ? 0.034 : 0.012], nz ? [0, 0, 0.7] : [0.7, 0, 0]); } else for (const e of [-0.0095, 0.0095]) B.cyl('white', [x + nx * 0.037 + nz * e, y, z + nz * 0.037 + nx * e], [x + nx * 0.0376 + nz * e, y, z + nz * 0.0376 + nx * e], 0.0026, 0.0026, 8);
    const pts = [], up = sw ? H : y; for (let v = sw ? y + 0.04 : 0.1; v <= up - 0.04; v += 0.09) { const w = 0.006 * Math.sin(v * 7 + x) + 0.003 * Math.sin(v * 19); pts.push(V(x + nx * 0.006 + nz * w, v, z + nz * 0.006 + nx * w)); if (Math.round(v / 0.09) % 5 === 0) B.slab('iron', [x + nx * 0.008, v, z + nz * 0.008], [nx ? 0.004 : 0.02, 0.004, nx ? 0.02 : 0.004]); } if (pts.length > 2) B.geo('dark', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 3, 0.0038, 5), new THREE.Matrix4());
  };
  plate(2.95, 1.2, 4.14, 0, -1, 1); plate(6.35, 1.42, 4.14, 0, -1, 1); plate(9.95, 1.2, 4.14, 0, -1, 1); plate(4.15, 1.2, 5.66, 0, 1, 1); plate(9.42, 1.2, 5.66, 0, 1, 1); plate(8.25, 1.2, 4.26, 0, 1, 1); plate(0.12, 1.2, 5.52, 1, 0, 1);
  plate(4.44, 0.3, 3.5, -1, 0); plate(6.74, 0.3, 6.6, -1, 0); plate(0.12, 0.3, 6.9, 1, 0); plate(12.88, 0.3, 3.1, -1, 0); plate(10.6, 1.15, 9.866, 0, -1);
  // key rack by the back door
  B.box('woodRed', 12.866, 12.88, 1.46, 1.53, 5.76, 6.08); for (const z of [5.82, 5.92, 6.02]) { B.cyl('brass', [12.866, 1.485, z], [12.838, 1.485, z], 0.0035); B.cyl('brass', [12.839, 1.483, z], [12.836, 1.502, z], 0.0035); }
  // porch steps
  B.box('plank', -1.35, -0.12, -0.2, -0.06, 4.2, 5.6, { grain: 1 }); B.box('plank', 13.12, 14.3, -0.2, -0.06, 6.0, 7.4, { grain: 1 });
  for (const [x, z] of [[-1.3, 4.25], [-1.3, 5.55]]) B.box('whiteOut', x - 0.05, x + 0.05, -0.3, 2.35, z - 0.05, z + 0.05, { grain: 1 }); B.box('roof', -1.55, -0.1, 2.35, 2.45, 4.05, 5.75);
}

// ---------- outside ----------
export { buildLand } from './forest.js';
