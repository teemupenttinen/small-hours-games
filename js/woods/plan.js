// The Way Home: the lie of the land. Pure numbers, no three.js. x east, z south, metres. The cabin stands at the origin on purpose:
// its rooms fill the box that gi.js keeps for bounced light (x 0..13, z 0..10, y -2.8..2.6), as the house does in the other game.
import { STAIR, CELLAR_Y } from '../layout.js';
export { STAIR, CELLAR_Y };                 // the cabin's cellar stair is the house's: down from (7.65, z 3.9) to (7.65, z 0.9)
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = seed => { let s = seed % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

// ---------- the way ----------
// s = metres walked from the car. The trail is a smooth curve through these points.
const PTS = [[-96, 236], [-94, 226], [-88, 212], [-78, 200], [-71, 188], [-67, 176], [-60, 163], [-53, 150], [-45, 138], [-39, 126], [-34, 112], [-27, 98], [-17, 84], [-7, 71], [0, 57], [4, 43], [5.4, 29], [5.8, 16], [8, 11.6],
  [14.5, 11.4], [21, 7], [29, -2], [38, -13], [46, -25], [52, -37], [57, -50], [62, -64], [67, -79], [69, -92], [65, -105], [58, -118], [51, -131], [46, -145], [43, -159], [38, -173], [30, -187], [19, -201], [7, -214], [-4, -226], [-13, -238], [-16, -246]];
const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
export const TRAIL = (() => { const out = []; let s = 0; for (let i = 0; i < PTS.length - 1; i++) { const [a, b, c, d] = [PTS[Math.max(0, i - 1)], PTS[i], PTS[i + 1], PTS[Math.min(PTS.length - 1, i + 2)]]; for (let k = 0; k < 14; k++) { const x = cat(a[0], b[0], c[0], d[0], k / 14), z = cat(a[1], b[1], c[1], d[1], k / 14); if (out.length) s += Math.hypot(x - out.at(-1).x, z - out.at(-1).z); out.push({ x, z, s }); } } const [x, z] = PTS.at(-1); s += Math.hypot(x - out.at(-1).x, z - out.at(-1).z); out.push({ x, z, s }); return out; })();
export const LENGTH = TRAIL.at(-1).s;
// where on the trail is s metres from the car: { x, z, dx, dz } with (dx, dz) pointing towards home
export const at = s => { s = clamp(s, 0, LENGTH - 1e-3); let a = 0, b = TRAIL.length - 1; while (b - a > 1) { const m = (a + b) >> 1; TRAIL[m].s <= s ? a = m : b = m; } const p = TRAIL[a], q = TRAIL[b], L = q.s - p.s || 1, t = (s - p.s) / L; return { x: lerp(p.x, q.x, t), z: lerp(p.z, q.z, t), dx: (q.x - p.x) / L, dz: (q.z - p.z) / L, s }; };
export const beside = (s, off) => { const p = at(s); return { x: p.x - p.dz * off, z: p.z + p.dx * off, dx: p.dx, dz: p.dz, s }; };   // off > 0: to the right of somebody walking home
// nearest point of the trail: { d, s, side }. Bucketed, so it is cheap enough to ask for every blade of grass.
const CELL = 8, buckets = new Map(), near = (x, z) => { const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let l = buckets.get(k); if (!l) { const cx = (Math.floor(x / CELL) + 0.5) * CELL, cz = (Math.floor(z / CELL) + 0.5) * CELL, ds = TRAIL.map(p => Math.hypot(p.x - cx, p.z - cz)), m = Math.min(...ds) + CELL * 1.5 + 1; l = []; for (let i = 0; i < TRAIL.length - 1; i++) if (ds[i] < m || ds[i + 1] < m) l.push(i); buckets.set(k, l); } return l; };
export const trail = (x, z) => { let d = 1e9, s = 0, side = 1; for (const i of near(x, z)) { const a = TRAIL[i], b = TRAIL[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)), ex = x - a.x - dx * t, ez = z - a.z - dz * t, q = Math.hypot(ex, ez); if (q < d) { d = q; s = lerp(a.s, b.s, t); side = ex * -dz + ez * dx > 0 ? 1 : -1; } } return { d, s, side }; };
export const sOf = (x, z) => trail(x, z).s;

// ---------- places ----------
export const CABIN = { x0: 3.2, x1: 10, z0: 0.2, z1: 7.4, H: 2.3, wall: 0.15, door: { x: 5.7, z: 7.4, w: 0.92, h: 1.88 } };      // inner faces of the outer walls; the door is in the south wall
export const CELLAR = { x0: 3.4, x1: 9, z0: 0.12, z1: 5.6 };                                                                     // under the cabin, floor CELLAR_Y
export const CONTROL = { x0: 9.3, x1: 13.2, z0: 0.12, z1: 5.6 }, HALL = { x0: 3.4, x1: 13.2, z0: 6, z1: 7.7 };                   // the rooms below: control room, corridor. Same floor
export const MIRROR = { x: 9.15, z0: 2.1, z1: 3.7, y0: -1.75, y1: -0.85 };                                                       // a mirror from the cellar, a window from the control room
export const PENS = [{ x0: 4.6, x1: 7 }, { x0: 7.2, x1: 9.6 }, { x0: 9.8, x1: 12.2 }].map(p => ({ ...p, z0: 7.8, z1: 10.1 }));   // glass fronts on the corridor's south side
export const LADDER_IN = { x: 3.95, z: 6.85 }, LADDER_OUT = { x: 12.75, z: 6.85 };
const spot = (s, off = 0) => beside(s, off);
export const S = { car: 2, first: 52, second: 98, third: 142, glimpse: 209, cabin: trail(8, 11.6).s, bog0: trail(52, -37).s, bog1: trail(68, -86).s, stones: trail(65, -105).s, hatch: trail(51, -131).s, hatch2: trail(43, -159).s, fence: trail(38, -173).s, home: LENGTH };
export const SITES = {
  car: { x: -98.5, z: 239, yaw: 0.35 },
  marks: [S.first, S.second, S.third].map(s => spot(s, -2.6)),        // three times the same split pine, the same boulder, the same branch
  hatch: { x: 54.4, z: -133 }, hatch2: { x: 45.8, z: -158.5 },
  home: { x: -17, z: -255, yaw: 0 },                                   // its door looks south, at whoever comes up the path
};
// the ground must be bare here: [x, z, radius]
export const CLEAR = [[SITES.car.x, SITES.car.z, 6], [6.5, 4, 9.5], [SITES.hatch.x, SITES.hatch.z, 3], [SITES.hatch2.x, SITES.hatch2.z, 3], [SITES.home.x, SITES.home.z, 13], ...SITES.marks.map(m => [m.x, m.z, 1.6])];
export const bog = (x, z) => { const q = trail(x, z); return ss(S.bog0 - 6, S.bog0 + 6, q.s) * ss(S.bog1 + 6, S.bog1 - 6, q.s) * ss(30, 20, q.d + Math.sin(x * 0.21) * 3 + Math.sin(z * 0.17) * 3); };      // 0 dry forest, 1 open bog
export const road = (x, z) => ss(3.4, 2.4, Math.abs(z - 240.5 - Math.sin(x * 0.05) * 1.5));                                                                                                     // the gravel road at the start

// ---------- height ----------
const roll = (x, z) => Math.sin(x * 0.043 + 0.7) * 1.1 + Math.sin(z * 0.037 + x * 0.011) * 1.3 + Math.sin(x * 0.11 + z * 0.06) * 0.5 + Math.sin(z * 0.13 - x * 0.04 + 2) * 0.4;
const rough = (x, z) => Math.sin(x * 0.9 + z * 0.35) * Math.sin(z * 0.77 - x * 0.2) * 0.14 + Math.sin(x * 2.3 + 1) * Math.sin(z * 2.1) * 0.045;
const house = (x, z, b, g) => Math.hypot(Math.max(b.x0 - g - x, 0, x - b.x1 - g), Math.max(b.z0 - g - z, 0, z - b.z1 - g));
const level = (x, z, x0, z0, r, f, y) => y + (f - y) * ss(r * 2.4, r, Math.hypot(x - x0, z - z0));
export const hgt = (x, z) => {
  const q = trail(x, z), b = bog(x, z); let y = roll(x, z) + rough(x, z) * ss(0.7, 2.2, q.d) - 0.09 * ss(1, 0.2, q.d);
  y = lerp(y, -0.35, ss(16, 3, house(x, z, CABIN, 0.3)));                                                         // the cabin's floor is y 0
  if (b > 0) y = lerp(y, -1.9 + Math.sin(x * 0.7) * Math.sin(z * 0.6) * 0.09 + Math.sin(x * 2.1 + z) * Math.sin(z * 1.9) * 0.05, b);
  if (z > 214) y = lerp(y, 0.6, ss(9, 4, Math.abs(z - 240.5))); y = level(x, z, SITES.home.x, SITES.home.z, 8, HOME_Y, y); y = level(x, z, SITES.hatch.x, SITES.hatch.z, 1.6, HATCH_Y, y); y = level(x, z, SITES.hatch2.x, SITES.hatch2.z, 1.6, HATCH2_Y, y); return y;
};
export const HOME_Y = 0.9, HATCH_Y = -0.2, HATCH2_Y = 0.1;
export const inCabin = (x, z, g = 0) => x > CABIN.x0 - g && x < CABIN.x1 + g && z > CABIN.z0 - g && z < CABIN.z1 + g;
// room for a trunk of radius r here?
export const free = (x, z, r = 0.2) => { const q = trail(x, z); if (q.d < 1.15 + r || road(x, z) > 0) return false; if (house(x, z, CABIN, 0.3) < 3.2 + r) return false; for (const [a, b, c] of CLEAR) if (Math.hypot(x - a, z - b) < c + r) return false; return true; };

// ---------- rooms, for sound, steps and bounced light ----------
export const ROOMS = [
  { id: 'cabin', name: 'cabin', y: 0, ...CABIN, floor: 'planks', wall: 'log', ceil: 'ceilWood' }, { id: 'cellar', name: 'cellar', y: CELLAR_Y, ...CELLAR, floor: 'earth', wall: 'stone', ceil: 'ceilPlank' },
  { id: 'control', name: 'control room', y: CELLAR_Y, ...CONTROL, floor: 'concrete', wall: 'concrete', ceil: 'concrete' }, { id: 'hall', name: 'corridor', y: CELLAR_Y, ...HALL, z1: 10.2, floor: 'concrete', wall: 'concrete', ceil: 'concrete' }];
export const roomAt = (x, z, y = 0) => { const low = y < -1.2 && x > 3 && x < 13.6 && z > -0.2 && z < 10.4; return ROOMS.find(r => (r.y < -1) === low && x >= r.x0 - 0.02 && x < r.x1 + 0.02 && z >= r.z0 - 0.02 && z < r.z1 + 0.02) || (low ? ROOMS[1] : null); };
