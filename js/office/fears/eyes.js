// Being looked at. Colleagues sit and stand about where nobody was, dressed for work, turned away. Their faces are almost right.
// Rule: do not look them in the face. A face in the middle of the picture (seen, lit, turned towards you) for a second: the typing on the whole floor stops, the head comes round, the chair, they rise, and the tall one in the grey suit comes. He walks only
// while a face is being looked at. Look at the carpet and he stops where he is. And whoever looks at the carpet gets the carpet: in a hunt he comes by himself, and all of it happens on the two square metres before your feet (MEET, below), another way each time.
// They take the light: nobody is ever seen whole. Shoes, a hand, a mouth, eyes, and the rest is dark (Person: dim, knee, hand, band, rim). The lamps go out where he comes.
// The last corridor: they stand along the walls, black. One at a time gets light, on the eyes, and that is the one to be held with yours until it blinks and turns to the wall; then the light goes to the next. Whoever is not looked at comes nearer. He is the last.
// For tests: tall (Person), mode, people, gazeOn (whose face you look at), rouse 0..1, rows
import * as THREE from 'three';
import * as P from '../plan.js';
import { Fear } from './base.js';
import { Kit, Person, COUNT, load } from './eyes-people.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, lerp, ss } = P, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), diff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), rnd = (a, b) => a + Math.random() * (b - a), hyp = Math.hypot, PI = Math.PI;
export const INFO = {
  id: 'eyes', label: 'being looked at', rule: 'Do not look them in the face.', face: 'Look at them until they look away.',
  hint: { stage1: 'Somebody is still at work.', stage2: 'They stop typing when you look at them.', stage3: 'Eyes on the carpet.' },
  caught: { head: 'You were seen', text: 'He only wanted to know who you are. Now he does.\n\nKeep your eyes on the carpet. He goes by.' },
  faced: 'They have all turned to the wall. You took your coat and said good night, and nobody answered, as on any other day.',
};
// places to stand, beside the chairs: [x, z, yaw]. Most of them look at a wall
const TEXTS = [INFO.caught.text, 'They had all read what you said. Nobody had known the face that goes with it.\n\nWhen he bends down to you, look further away.', 'You looked up. In the end everybody does.\n\nShoes have never hurt anybody. Look at the shoes.'];
// what has happened tonight. It outlives being caught, so that nothing of it comes twice
const AROUND = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.1, -1.1, 1.45, -1.45, 1.8, -1.8, 2.2, -2.2];
const NIGHT = { met: new Set(), said: 0, caught: 0 };
// a meeting waits at this point of its own time until it has been in the picture for a second
const HOLD = { shoes: 2.4, pass: 1.2, hand: 2.8, chin: 6.2, shadow: 4.6, ring: 1.9 }, AT = { shoes: [0.05, 0, 0.05, 0.9, 3.3, 1.35], pass: [0.05, 0, 0.1, 1.0, 3.3, 1.5], ring: [0.05, 0, 0.1, 0.9, 3.3, 1.4], chin: [1.1, 0, 0.42, 0.68, 1.1, 0.78], hand: [0.74, 0.28, 0.02, 0.62, 1.05, 0.72, 0.22] }, RING = [[0.42, 0.1], [-0.45, 0.1], [0.24, 0.42], [-0.26, 0.42], [0.66, -0.15], [-0.66, -0.15]];
// the meetings on the carpet, by how far the night has gone. Seconds
const MEET = { shoes: 6.5, pass: 4.6, shadow: 9.5, hand: 8.5, chin: 10, ring: 11.5 }, ORDER = [['shoes', 'hand', 'pass'], ['shoes', 'hand', 'pass', 'shadow'], ['shadow', 'hand', 'pass', 'shoes', 'chin'], ['ring', 'chin', 'shadow', 'pass', 'hand', 'shoes']], BLINK = [2.2, 4.3, 6.0, 7.4, 9.6];
const STANDS = [[4.9, 13.1, 0], [15.6, 11.85, PI], [20.6, 13.08, 0], [9.4, 11.86, PI], [16.7, 0.5, PI / 2], [0.5, 5.5, -PI / 2], [16.6, 10.9, 0.6], [25.5, 14.1, PI / 2], [19.95, 18.4, -2.2], [5.5, 18.5, 0.8], [9.98, 18.5, -0.7], [15.95, 18.5, -0.6], [25.5, 0.55, 2.4], [17.6, 10.95, -0.7], [9.2, 18.5, 0.6]];
// what they work on: a table, nearly all of it empty
let page = null; const sheet = () => { if (page) return page; const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#c9d3d6'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#5f7f8c'; g.fillRect(0, 0, 256, 11); g.fillStyle = '#9fadb1'; for (let x = 0; x < 256; x += 32) g.fillRect(x, 11, 1, 149); for (let y = 11; y < 160; y += 9) g.fillRect(0, y, 256, 1); g.fillStyle = '#3c4a50'; for (let i = 0; i < 26; i++) g.fillRect(5 + (i % 3) * 32, 15 + Math.floor(i / 3) * 9, 8 + i * 7 % 15, 3); page = new THREE.CanvasTexture(c); page.colorSpace = THREE.SRGBColorSpace; return page; };
const ROWS = [[[31.0, 0.6]], [[33.5, -1], [33.5, 1]], [[35.9, 1], [36.0, -1]], [[38.3, -1], [38.2, 1]], [[40.2, 0]]], MIDZ = 16.1;

const EYES = [0.001, 0.011, 1], MOUTH = [-0.078, 0.036, 1], GRAB = [0.001, 0.014, 0.35], EYES2 = [0.001, 0.010, 0.6];

export class Eyes extends Fear {
  static load(out) { return load(out); }
  constructor(scene, assets, world) {
    super(scene, assets, world, { ...INFO, caught: { ...INFO.caught } }); this.ownLight = true; this.kit = new Kit(assets.office.eyes); this.people = Array.from({ length: COUNT }, (_, i) => new Person(this.kit, i)); this.tall = this.people[0]; for (const p of this.people) { this.group.add(p.group); p.box = world.solid({ x0: 0, x1: 0.1, z0: 0, z1: 0.1, y0: 0, y1: 1.3, sight: false, light: true, on: false, tag: 'colleague', m: 'fabric' }); p.stepped = (x, z) => this.stepped(p, x, z); }
    this.slots = null; this.lent = new Map(); this.lit = new Map(); this.outs = new Map(); this.night = NIGHT; this.init();
  }
  init() { Object.assign(this, { mode: 'home', T: 0, wait: 0, gazeOn: null, gazeT: 9, rouse: 0, rouses: 0, silent: 0, settleT: 0, way: null, wayT: 0, tick: 0, lone: null, row: -1, rows: null, killer: null, gt: 0, cam: null, act: null, many: false, sel: null, selT: 0, met: 0, typeK: 0, unseen: true, ownFx: false, hurtT: 0, filled: false, followed: 0, stall: 0, omens: 0, told: false, lent14: undefined, kind: '', bent: 9, tk: 1, tkTo: 1, blackT: 0, ring: null, finish: false, shadeT: 0, focus: null, at: null, huntT: 0, one: 0, sinceT: 99, seenT: 0, M: 0 }); }
  sound(n, o) { return this.world.G?.audio?.play(n, o); }

  // ---------- where they may be ----------
  makeSlots() {
    const W = this.world, S = this.slots = [], C = W.chairs || [], seat = (c, o) => S.push({ seat: true, x: c.x, z: c.z, yaw: c.yaw, c, h: c.seat || 0.49, ...o });
    for (const d of P.DESKS) { const c = C[d.n]; seat(c || { x: d.seat.x, z: d.seat.z, yaw: 0 }, { x: d.seat.x, z: d.seat.z, yaw: d.face ? 0 : PI, desk: d.n, island: d.island, room: 'office', c }); }
    const at = C.at || {}; for (const [k, l] of Object.entries(at)) for (const i of [l].flat()) { const c = typeof i === 'number' ? C[i] : i; if (c && k !== 'visit') seat(c, { room: k === 'hr' ? 'hr' : P.roomAt(c.x, c.z)?.id, tag: k }); }
    for (const [x, z, yaw] of STANDS) if (W.canStand(x, z) || W.standNear(x, z, 0.5)) S.push({ x, z, yaw, room: P.roomAt(x, z)?.id }); for (const s of S) { s.by = null; s.shut = false; } return S;
  }
  // could any of it be seen from here, lit or not?
  vis(x, z, h = 1.2) {
    const G = this.G, C = G.camera, e = C.position, m = C.matrixWorld.elements, dx = x - e.x, dz = z - e.z, l = hyp(dx, dz); if (l < 1.5) return true; const f = -(dx * m[8] + dz * m[10] + (0.9 - e.y) * m[9]); if (f < 0.05) return false; const t = Math.tan(C.fov * PI / 360) * C.aspect; if (Math.abs(dx * m[0] + dz * m[2]) > f * t * 1.12 + 0.5) return false;
    const n = [-dz / l * 0.25, dx / l * 0.25]; for (const [k, y] of [[0, h], [1, h - 0.2], [-1, h - 0.2], [0, 0.5]]) if (!this.world.blocked(e.x, e.y, e.z, x + n[0] * k, y, z + n[1] * k, 'sight')) return true; return false;
  }
  box(p, on = true) { const b = p.box; if (on) { const r = p.slot?.seat ? 0.25 : this.facing && p.gate && p.done >= 1 ? 0.17 : 0.21; this.world.shift(b, { x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r, y1: p.sit ? 1.25 : 1.6 }); } if (b.on !== on) { b.on = on; this.world.navOld = true; } }
  seat(p, s, head = 0) { this.leave(p); p.slot = s; s.by = p; if (s.c?.move) { if (!this.lent.has(s.c)) this.lent.set(s.c, [s.c.x, s.c.z, s.c.yaw]); s.c.move(s.x, s.z, s.yaw); } p.clear(); p.seatY = s.h - 0.475; p.put(s.x, s.z, s.yaw, s.seat ? 1 : 0); p.look = null; p.away = head; p.headDown = s.seat ? 0.10 : 0.16; p.g = 0; p.up = 0; p.aware = 0; p.snap(); this.box(p, true); this.screen(s, true); return p; }
  leave(p) { const s = p.slot; if (s) { s.by = null; this.screen(s, false); if (s.c && this.lent.has(s.c)) { s.c.move(...this.lent.get(s.c)); this.lent.delete(s.c); } } p.slot = null; this.box(p, false); }
  gone(p) { this.leave(p); p.clear(); p.g = p.up = 0; }
  screen(s, on) { const m = s.desk !== undefined && this.world.monitors?.[s.desk]; if (!m?.on || s.desk === P.MINE && this.level < 3) return; if (on) { if (this.level >= 2 || this.guest) { if (!this.lit.has(m)) { this.lit.set(m, { was: m.k || 0, k: 0, s }); m.show?.(sheet()); } } } else if (this.lit.has(m)) { m.on(this.lit.get(m).was).show?.(null); this.lit.delete(m); s.lamp = 0; } }
  // who is wanted where, in this stage
  wanted() {
    const S = this.slots || this.makeSlots(), p = this.G.player.pos, L = this.guest ? 0 : this.level, d = s => hyp(s.x - p.x, s.z - p.z); if (this.facing) return [];
    if (this.guest) return this.guests(S, d);
    if (!L) return []; const s14 = S.find(s => s.desk === 14), f = this.world.items?.file; if (L === 1 && this.lent14 === undefined && s14 && f && !f.taken && this.G.director?.slipRead && this.mode === 'home') { this.lent14 = true; this.lone = s14; s14.t = 1e9; }      // your file is lent to desk 14, and he is reading it
    if (!this.lone || L === 1 && !this.lone.by && this.lone.t < this.G.t) { // far off, and the back of the head towards you
      const back = s => { const l = d(s) || 1; return (Math.sin(s.yaw) * (s.x - p.x) + Math.cos(s.yaw) * (s.z - p.z)) / l; }; this.lone = S.filter(s => s.seat && s.desk !== undefined && s.desk !== P.MINE && s.island !== 4).sort((a, b) => (back(b) * 3 - Math.abs(d(b) - 10) * 0.35) - (back(a) * 3 - Math.abs(d(a) - 10) * 0.35))[0]; this.lone.t = this.G.t + 8; }
    if (L === 1) return [this.lone]; const near = S.filter(s => s.island === 4), one = id => S.filter(s => s.room === id); if (L === 2) return [...near, this.lone, ...one('corridor').slice(0, 2), ...S.filter(s => s.tag === 'meeting').slice(0, 4), ...one('kitchen').slice(0, 1), ...one('lobby').slice(-1)];
    const here = P.roomAt(p.x, p.z)?.id; return [...S].sort((a, b) => a.w - b.w || 0).map(s => { s.w = d(s) + (s.seat ? 0 : 1.5) + (s.room === here ? 0 : 4) + (['meeting', 'kitchen'].includes(s.tag) ? 2 : 0); return s; }).sort((a, b) => a.w - b.w).slice(0, 13);
  }
  // In somebody else's night: a few, and always the same few for a while. One of them moves house, unseen, when you have left them all behind
  guests(S, d) {
    const n = this.guest > 0.65 ? 7 : 4, t = this.G.t, hid = s => !s.by && !this.vis(s.x, s.z), ok = s => s.desk !== P.MINE && s.desk !== 14 && s.room !== 'hr' && s.room !== 'boss', free = (a, b) => S.filter(s => ok(s) && !L.includes(s) && d(s) > a && d(s) < b && hid(s) && L.every(q => hyp(q.x - s.x, q.z - s.z) > 1.9)), L = this.sel ||= [];
    while (L.length < n) { const l = free(3.2, L.length % 2 ? 24 : 9), m = l.length ? l : free(3.2, 40); if (!m.length) break; L.push(m[Math.floor(Math.random() * m.length)]); this.selT = t + 9; }
    if (t > this.selT) { this.selT = t + 6; if (L.filter(s => d(s) < 9).length < 2) { const far = L.filter(s => d(s) > 11 && !(s.by && this.vis(s.x, s.z))).sort((a, b) => d(b) - d(a))[0], l = free(4, 9); if (far && l.length) L[L.indexOf(far)] = l[Math.floor(Math.random() * l.length)]; } } return L;
  }
  // Whoever stands about must not shut a way, whatever else the night has put there since
  free() {
    const W = this.world, pl = this.G.player.pos, S = this.people.filter(q => q.on && q.slot && !q.slot.seat && q.box.on); if (!S.length) return; const ways = () => [{ x: 24.5, z: 16.1 }, { x: 21, z: 12.4 }, { x: 8, z: 9.6 }].filter(q => W.path(pl.x, pl.z, q.x, q.z)).length, n = ways(); if (n === 3) return;
    for (const q of S) q.box.on = false; W.navOld = true; const open = ways() > n; for (const q of S) q.box.on = true; W.navOld = true; if (!open) return; for (const q of S) { q.box.on = false; W.navOld = true; if (ways() > n) { q.slot.shut = true; if (!this.vis(q.x, q.z)) this.gone(q); return; } q.box.on = true; W.navOld = true; } for (const q of S) { q.slot.shut = true; this.vis(q.x, q.z) ? q.box.on = false : this.gone(q); } W.navOld = true;
  }
  // Nobody is ever seen to arrive.
  settle(now) {
    const L = this.wanted(), G = this.G, p = G.player.pos, busy = this.state === 'hunt' || this.facing, tallFree = !busy && this.mode === 'home', far = s => hyp(s.x - p.x, s.z - p.z), ok = s => now ? far(s) > 2.6 : far(s) > (s.room === 'office' ? 2.4 : 1.8) && !this.vis(s.x, s.z); if (this.facing) return;
    if (this.level === 1 && !this.guest) { if (tallFree && this.lone && !this.lone.by && ok(this.lone) && (!this.tall.on || !this.vis(this.tall.x, this.tall.z))) this.seat(this.tall, this.lone, rnd(-0.1, 0.1)); return; }
    if (this.guest) for (const q of this.people) if (q.slot && !q.up && !L.includes(q.slot) && !this.vis(q.x, q.z)) this.gone(q);
    let free = this.people.filter(q => q !== this.tall && !q.slot && !q.ring && !q.ghost), n = now ? 99 : 2; for (const s of L) { if (s.by || s.shut || !ok(s) || n <= 0) continue; let q = free.shift(); if (!q) { const l = this.people.filter(a => a !== this.tall && a.slot && !L.includes(a.slot) && !this.vis(a.x, a.z)); q = l.sort((a, b) => far(b.slot) - far(a.slot))[0]; if (!q || far(q.slot) < far(s) + 1.5) continue; } if (!s.seat && Math.random() < 0.5 && s.room === 'corridor') { /* stands and looks at the wall */ } this.seat(q, s, s.seat ? rnd(-0.12, 0.12) : 0); n--; }
    if (tallFree && !this.guest && this.level >= 2 && (!this.tall.slot || far(this.tall.slot) < 4)) { const s = this.slots.filter(a => !a.by && a.desk !== P.MINE && far(a) > 6 && far(a) < 15 && !this.vis(a.x, a.z)).sort((a, b) => far(a) - far(b))[0]; if (s && (!this.tall.on || !this.vis(this.tall.x, this.tall.z))) this.seat(this.tall, s); }
  }

  // ---------- called by the story ----------
  start() { const D = this.G?.director; if (!D || !D.returned && !D.stats?.deaths && D.checkpoint === 'start') { NIGHT.met.clear(); NIGHT.said = NIGHT.caught = 0; } this.clean(); this.init(); super.start(); this.guest = 0; }
  stage(n, now = false) { super.stage(n, now); this.settleT = now ? 0 : 1.5; this.nowT = now; if (n >= 2) for (const p of this.people) if (p.slot) this.screen(p.slot, true); if (now && this.G?.camera) { this.settle(true); this.nowT = false; } if (n === 3) this.many = false; }
  hunt(p = 0.4) { if (this.state === 'grab' || this.facing) return; const was = this.state; super.hunt(p); if (was !== 'hunt') { this.mode = 'wait'; this.wait = lerp(2.2, 1.0, p); this.rouses = 0; this.up = false; this.huntT = 0; this.one = 0; this.sinceT = 99; } }
  calm() { if (this.state !== 'hunt') return; this.state = 'quiet'; if (this.mode === 'loom') { this.finish = true; return; } if (this.tall.on && this.mode !== 'home') { this.mode = 'off'; this.T = 0; this.way = null; this.goal = null; } else this.mode = 'home'; }
  hear(pos, loud) { if (this.state === 'hunt' && this.mode === 'wait' && loud > 0.35) this.wait -= loud * 0.25; }
  // A few who sit about and look at their work. Look one in the face, and the typing stops, a chair turns, somebody stands up: and the other one has heard it
  second(k) { if (!(k > 0)) return this.reset(); if (this.active && !this.guest) return; if (!this.guest) { this.clean(); this.init(); this.settleT = 1; } super.second(k); this.state = 'guest'; }
  reset() { this.clean(); this.init(); super.reset(); }
  clean() {
    const G = this.G; if (this.act?.fx && G) G.fx.glitch = 0; for (const p of this.people) { this.leave(p); p.clear(); p.g = p.up = 0; p.gazeAt = p.shift = null; p.hold = null; } for (const [m, l] of this.lit) { m.on(l.was); m.show?.(null); l.s.lamp = 0; } this.lit.clear(); for (const [c, a] of this.lent) c.move(...a); this.lent.clear(); if (this.ownFx) this.noFx(); this.ring = null; for (const p of this.people) p.ring = false; this.shade(null); if (G) { for (const l of ['eyes_type', 'eyes_murmur', 'o_fear']) G.audio?.set?.(l, 0); G.beams?.free?.('eyes'); } if (this.exitLamps) { this.exitLamps = false; this.world.light('exit', 0, { rate: 99 }); }
  }
  noFx() { const f = this.G.fx; f.dread = f.breath = f.shake = f.glitch = f.static = 0; this.ownFx = false; }

  // ---------- your eyes ----------
  // Is this face in the middle of your picture: 0..1
  faceSeen(p, wide = 1) {
    const G = this.G, e = G.camera.position, h = p.head, dx = h.x - e.x, dy = h.y - e.y, dz = h.z - e.z, d = hyp(dx, dy, dz) || 1; if (d > 15) return 0; const f = this._f ||= V(); G.camera.getWorldDirection(f); const c = (dx * f.x + dy * f.y + dz * f.z) / d, a = Math.acos(clamp(c, -1, 1)), lim = (0.15 + 0.12 * clamp(1.5 / d)) * wide; if (a > lim) return 0;
    if (-(p.front.x * dx + p.front.y * dy + p.front.z * dz) / d < 0.12) return 0; if (this.world.blocked(e.x, e.y, e.z, h.x, h.y, h.z, 'sight')) return 0;
    const torch = G.player.torchOn ? clamp(1.5 - d / 11) : 0, lamp = this.facing ? 1 : (p.lampT || 0) > G.t ? p.lampK : (p.lampT = G.t + 0.3, p.lampK = this.world.lightAt(h.x, h.y, h.z)); return clamp(1.25 - a / lim) * clamp(Math.max(torch, lamp * 3.5, p.cur.glow * 0.8, d < 2 ? 0.7 : 0) * 1.6);
  }
  watch(dt, G) {
    const hunt = this.state === 'hunt', k = this.pressure; let best = null, top = 0; for (const p of this.people) { if (!p.on) continue; const s = this.faceSeen(p); if (s > top) { top = s; best = p; } p.g = s > 0.08 ? Math.min(1.2, p.g + dt * s * (hunt ? lerp(0.75, 1.35, k) : 0.7) * (hyp(p.x - G.player.pos.x, p.z - G.player.pos.z) < 2 ? 1.5 : 1)) : Math.max(0, p.g - dt * 0.45); }
    this.gazeOn = top > 0.08 ? best : null; if (this.gazeOn) { this.gazeT = 0; if (best.g > 0.12) this.silent = 1.8; } else this.gazeT += dt; this.silent -= dt; const G0 = this.gazeOn ? this.gazeOn.g : 0; this.rouse = this.gazeOn ? Math.max(this.rouse, G0) : Math.max(0, this.rouse - dt * 0.5); return best;
  }

  // ---------- the others ----------
  crowd(dt, G) {
    const pl = G.player.pos, eye = G.player.eye, hunt = this.state === 'hunt', L = this.level; let near = 0;
    for (const p of this.people) {
      if (!p.on || p.ring || p.ghost || p === this.tall && this.mode !== 'home') continue; const d = hyp(p.x - pl.x, p.z - pl.z), s = p.slot, x = Math.sin(p.yaw) * (pl.x - p.x) + Math.cos(p.yaw) * (pl.z - p.z), aware = p.g > 0.2 || p.aware > G.t; if (p.sit) near += clamp(1.4 - d / 9); if (p.sit && s?.c?.move && (Math.abs(s.c.yaw - s.yaw) > 0.01 || s.c.x !== s.x || s.c.z !== s.z)) s.c.move(s.x, s.z, s.yaw);      // the story turns empty chairs. This one is taken
      if (p.g > 0.2 && !(p.aware > G.t)) this.sound('eyes_turn', { pos: p.head, gain: 1.1 }); if (p.g > 0.2) p.aware = G.t + 2.6;
      // from the third thing on they all look up as you go by
      const pass = (L >= 3 || this.guest && d < 2.4) && d < (p.up ? 9 : 4.4) && !aware; if (pass && !p.passed) { p.passed = true; p.lag = G.t + rnd(0.15, 0.9); if (!this.many && L >= 3) { this.many = true; this.sound('eyes_many', { gain: 0.9 }); } else if (Math.random() < 0.45) this.sound('eyes_turn', { pos: p.head, gain: 0.6, rate: rnd(0.9, 1.1) }); } if (!pass && d > 6) p.passed = false;
      const turn = aware || pass && G.t > p.lag; p.look = turn ? eye : null; p.follow = aware ? 4.5 : 2.0; p.turn = aware ? 2.15 : 1.9; p.stare = aware ? 0.35 + p.g * 0.5 : pass ? 0.3 : 0.15; p.glow = p.sit && s?.lamp || 0; p.typing = p.sit && !turn && this.silent <= 0 && s?.desk !== undefined ? 1 : 0;
      if ((hunt || this.guest) && p.g >= 0.62 && !p.creak && p.sit) { p.creak = true; this.sound('eyes_chair', { pos: p.head, gain: 1.1 }); } if (p.g < 0.2) p.creak = false;
      if ((hunt || this.guest) && p.g >= 1) { if (!p.up) { p.up = 1; p.upT = 0; } if (this.guest && this.hurtT < G.t) { this.hurtT = G.t + 8; p.g = 0.4; this.hurt(); } }
      if (p.up) { p.upT += dt; if (p.slot?.seat) { if (p.sit) { p.sit = 0; this.sound('eyes_stand', { pos: p.head, gain: 1.2 }); this.box(p, true); } if (s.c?.move && p.cur.sit > 0.02) { const q = 0.42 * (1 - p.cur.sit); s.c.move(s.x - Math.sin(s.yaw) * q, s.z - Math.cos(s.yaw) * q, s.yaw); } } else if (p.cur.hy && Math.abs(p.cur.hy) > 0.3 && d < 9) p.yaw += clamp(diff(this.yawTo(p, pl), p.yaw), -dt * 1.2, dt * 1.2); if (p.upT > 7 && p.g < 0.1 && !this.vis(p.x, p.z)) { p.up = 0; if (this.guest) { this.sel = this.sel?.filter(q => q !== s); this.gone(p); continue; } if (s) this.seat(p, s); } }
      p.dim = p.sit ? 0.45 + 0.4 * clamp(d / 6 - 0.5) : 0.94; p.band = turn ? EYES : null; p.catch = this.shine(p, d); p.update(dt, d);
    }
    this.near = near;
    // their screens are the only light they need. Look at one of them and all of it stops
    for (const [m, l] of this.lit) { const dark = this.silent > 0; l.k = damp(l.k, dark ? 0 : 0.62 + 0.05 * Math.sin(G.t * 0.7 + l.s.x), dark ? 9 : 1.4, dt); m.on(l.k * 1.6); l.s.lamp = l.k; }
  }
  // how much of a light there is to be seen in the eyes
  shine(p, d) { return this.G.player.torchOn ? clamp(1.5 - d / 7) : clamp(0.25 + p.cur.glow * 0.5) * clamp(1.4 - d / 7); }
  yawTo(p, q) { return Math.atan2(q.x - p.x, q.z - p.z); }
  stepped(p, x, z) { const pl = this.G.player.pos, d = hyp(x - pl.x, z - pl.z); if (d > 24) return; const m = P.roomAt(x, z)?.step || 'carpet'; this.sound('step_' + m, { pos: { x, y: 0.05, z }, gain: (p.tall ? 1.5 : 1.0) * (m === 'carpet' ? 1.5 : 1), rate: p.tall ? 0.8 : 0.95 }); }

  // ---------- the tall one ----------
  // walks along a way; true when there
  go(p, x, z, v, dt, stop = 0.2) {
    const W = this.world; if (!this.way || (this.wayT -= dt) <= 0) { this.wayT = 0.7; this.way = W.canStand(p.x, p.z) && W.canStand(x, z) && W.clear(p, { x, z }) ? [{ x, z }] : W.path(p.x, p.z, x, z); if (this.way?.length > 1) this.way.shift(); this.noWay = !this.way; } if (hyp(p.x - x, p.z - z) < stop) { p.stride(dt, 0); return true; } if (!this.way?.length) { p.stride(dt, 0); return true; }
    const q = this.way[0], dx = q.x - p.x, dz = q.z - p.z, l = hyp(dx, dz); if (l < 0.12) { this.way.shift(); if (!this.way.length) { p.stride(dt, 0); return true; } return false; } const y = Math.atan2(dx, dz), a = diff(y, p.yaw); p.yaw += clamp(a, -3.4 * dt, 3.4 * dt); const s = v * clamp(1.25 - Math.abs(a) * 0.8, 0.12, 1); p.stride(dt, s); const m = Math.min(l, p.pace * dt); p.x += dx / l * m; p.z += dz / l * m; p.dirty = true; return false;
  }
  // somewhere he can be without having been seen to come: r0..r1 metres of walking from you
  hidden(r0, r1) {
    const W = this.world, pl = this.G.player.pos; let best = null, top = -99, n = 0; for (let i = 0; i < 40; i++) { const a = rnd(0, 2 * PI), r = rnd(r0, r1), q = W.standNear(pl.x + Math.sin(a) * r, pl.z + Math.cos(a) * r, 0.7); if (!q || this.vis(q.x, q.z, 1.7) || hyp(q.x - pl.x, q.z - pl.z) < r0 * 0.7) continue; if (n++ > 6) break; const w = W.path(q.x, q.z, pl.x, pl.z); if (!w) continue; let l = 0; for (let j = 1; j < w.length; j++) l += hyp(w[j].x - w[j - 1].x, w[j].z - w[j - 1].z); const k = -Math.abs(l - (r0 + r1) / 2) - (l > r1 * 1.8 ? 9 : 0); if (k > top) { top = k; best = q; } if (top > -1.5) break; } return best;
  }
  rise() { // out of his chair, with nobody looking, or in front of everybody
    const p = this.tall, s = p.slot; if (!p.on || !s) return; const q = this.world.standNear(s.x, s.z, 1.3); this.sound('eyes_stand', { pos: V(s.x, 0.9, s.z), gain: 1.6 }); const seen = this.vis(p.x, p.z), yaw = p.yaw; if (s.c?.move) { const bx = s.x - Math.sin(s.yaw) * 0.5, bz = s.z - Math.cos(s.yaw) * 0.5; const l = this.lent.get(s.c); s.by = null; this.screen(s, false); p.slot = null; s.c.move(bx, bz, s.yaw + 0.7); if (l) this.lent.set(s.c, l); this.box(p, false); } else this.leave(p); p.sit = 0; p.on = true; p.away = 0; p.headDown = 0; p.yaw = yaw; this.aside = q; if (!seen) { p.cur.sit = 0; if (q) { p.x = q.x; p.z = q.z; } }
  }
  doTall(dt, t, G) {
    const p = this.tall, pl = G.player.pos, eye = G.player.eye, k = this.pressure, hunt = this.state === 'hunt', d = p.on ? hyp(p.x - pl.x, p.z - pl.z) : 99; this.T += dt; if (this.mode === 'home') { if (this.filled) this.fill(null); if (p.on && p.g >= 1 && hunt) this.mode = 'come'; return; }
    this.sinceT += dt; if (hunt) this.huntT += dt; const to = m => { this.mode = m; this.T = 0; this.way = null; this.goal = null; }, looked = this.gazeT < 0.22 && this.rouse > 0.9; p.look = eye; p.gazeAt = null; p.turn = 1.5; p.follow = 3; p.bow = 0; p.reach = 0; p.stare = 0.25 + this.rouse * 0.5; p.dim = p.slot ? 0.6 : 0.97; p.knee = d < 3.2 ? 1 : 0; p.hand = 0; p.open = 0; p.squat = 0; p.band = null; let v = 0; this.shade(p.on && !p.slot && this.mode !== 'off' ? p : this.mode === 'off' && d < 5 ? p : null, this.mode === 'loom' && this.kind === 'shadow' ? 9 : 3.7, dt);
    if (hunt && this.rouse >= 1 && !['come'].includes(this.mode)) { // somebody has been looked in the face for too long
      if (!p.on || d > 13 && !this.vis(p.x, p.z)) { const q = this.hidden(5.5, 9); if (q) { this.leave(p); p.clear(); p.put(q.x, q.z, this.yawTo(q, pl)); p.snap(); } else if (!p.on) return; } if (this.mode === 'loom') this.end(p); if (p.slot) this.rise(); this.rouses++; to('come'); this.stall = 0; this.sound('eyes_stand', { pos: p.head, gain: 1.3 }); }
    if (!p.on && this.mode !== 'wait') { to(hunt ? 'wait' : 'home'); return; }
    if (this.mode === 'come') {
      if (p.sit === 0 && p.cur.sit > 0.05) { v = 0; if (this.aside) { p.x = damp(p.x, this.aside.x, 3, dt); p.z = damp(p.z, this.aside.z, 3, dt); } p.stride(dt, 0); } else if (looked) { this.stall = 0; this.wayT = Math.min(this.wayT, 0.35); this.go(p, pl.x, pl.z, lerp(1.55, 2.5, k) * (1 + 0.12 * Math.min(4, this.rouses)), dt, 0.7); if (this.noWay) this.atDoor(p, pl, dt); p.band = EYES; p.knee = 0; if (d < 0.98 && !this.world.blocked(p.x, 1.4, p.z, pl.x, 1.4, pl.z, 'solid')) { this.killer = p; return this.catch(); } }
      else { p.stride(dt, 0); this.stall += dt; p.yaw += clamp(diff(this.yawTo(p, pl), p.yaw), -1.2 * dt, 1.2 * dt); if (this.stall > lerp(3.6, 2.2, k)) to(d < 3 ? 'loom' : 'walk'); }
    } else if (this.mode === 'wait') { p.stride(dt, 0); if (p.on && p.slot && !this.up && this.wait < 1.2) { this.up = true; this.rise(); } if ((this.wait -= dt) <= 0) { // his round begins somewhere you do not see
        if (!hunt) return to(p.on ? 'off' : 'home'); if (p.slot) this.rise(); if (!p.on || d > 11 && !this.vis(p.x, p.z)) { const q = this.hidden(4.5, 9); if (!q) { if (this.huntT > 4 && this.sinceT > 15 && (this.kind = this.fits())) { to('loom'); return this.begin(p, G); } this.wait = 1; return this.behindDoor(pl); } if (!p.on || !this.up) this.sound('eyes_stand', { pos: V(q.x, 1, q.z), gain: 1.4 }); this.leave(p); p.clear(); p.put(q.x, q.z, this.yawTo(q, pl)); p.snap(); } to('walk'); this.followed = 0; } }
    else if (this.mode === 'walk') {
      if (!this.goal || this.T - this.goalT > 0.5) { this.goalT = this.T; const back = this.choose() !== 'shoes'; this.goal = this.spot(back ? 1.25 : 2.0, back ? PI : 0) || this.spot(1.1, PI / 2) || { x: pl.x, z: pl.z }; this.wayT = Math.min(this.wayT, 0.2); }
      const there = this.go(p, this.goal.x, this.goal.z, lerp(1.05, 1.5, k) * (d > 5 ? 1.3 : 1) + Math.min(1.2, G.player.moving || 0) * 0.6, dt, 0.3); if (this.noWay && this.huntT < 5 && this.level < 3) return this.atDoor(p, pl, dt);
      // it does not matter where he is: it matters where you look. As soon as you stand, or go slowly, or after some seconds anyway, it begins at the edge of your picture
      if (hunt && this.sinceT > 15 && (this.askT = (this.askT || 0) - dt) <= 0 && this.huntT > 2.4 && ((G.player.moving || 0) < 0.35 || this.huntT > 5.5) && (d < 2.4 || !this.body(p))) { this.askT = 0.25; this.kind = this.fits(); if (this.kind) { to('loom'); this.begin(p, G); return p.update(dt, d); } } if (this.T > 26 || !this.choose()) to('off');
    } else if (this.mode === 'loom') { // on the carpet before you
      if (this.meet(p, d, dt, t, G)) return; if (this.T > MEET[this.kind] || this.M > 21 || this.M > 12 && this.seenT < 1 || this.M > 7 && this.seenT < 0.3 || d > 3.6 && this.seenT >= 1) { this.end(p); to('off'); }
    } else if (this.mode === 'off') { // he goes on
      if (!this.goal) { let b = null, bk = -99; for (const s of this.slots) { const l = hyp(s.x - pl.x, s.z - pl.z), a = hyp(s.x - p.x, s.z - p.z), kk = Math.min(l, 9) - a * 0.35 + rnd(0, 2) - (l < 4 ? 9 : 0); if (kk > bk) { const q = this.world.standNear(s.x, s.z, 1); if (q) { bk = kk; b = q; } } } this.goal = b || { x: p.x, z: p.z }; } p.look = null; const there = this.go(p, this.goal.x, this.goal.z, 1.15, dt, 0.3); p.knee = d < 2.6 ? 1 : 0; if (there || this.T > 14 || this.T > 3 && !this.vis(p.x, p.z, 1.7) && d > 5) { if (!this.vis(p.x, p.z, 1.7) && d > 3) { this.gone(p); to(hunt ? 'wait' : 'home'); this.wait = lerp(12, 8, k); } else if (there) { p.stride(dt, 0); if (hunt && this.T > 9) to('walk'); } } }
    if (p.on && !p.slot && this.mode !== 'come' && !(this.mode === 'loom' && this.kind !== 'shoes')) { const dx = p.x - pl.x, dz = p.z - pl.z, l = hyp(dx, dz) || 0.01, near = 0.66; if (l < near) { const q = this._p ||= { x: 0, y: 0, z: 0 }; q.x = p.x; q.z = p.z; this.world.move(q, dx / l * (near - l), dz / l * (near - l), 0.2); p.x = q.x; p.z = q.z; p.dirty = true; } }      // walk at him and he makes room, politely
    p.catch = this.shine(p, d); p.update(dt, d); this.unseen = !p.on; if (this.mode !== 'loom') this.fill(p, this.mode === 'come' ? clamp((2.6 - d) / 1.2) * 0.4 : 0, dt);
  }
  // ---------- two square metres of carpet ----------
  choose() { return ORDER[clamp(this.level, 1, 3)].find(k => !NIGHT.met.has(k)) || ''; }
  // is it in your picture, k of the way to its edge, with nothing before it
  inn(x, y, z, k = 0.8) { const C = this.G.camera, e = C.position, n = (this._n ||= V()).set(x, y, z).project(C); if (n.z > 1 || Math.abs(n.x) > k || Math.abs(n.y) > k) return false; const l = hyp(x - e.x, y - e.y, z - e.z) || 1, u = Math.max(0, l - 0.12) / l; return !this.world.blocked(e.x, e.y, e.z, e.x + (x - e.x) * u, e.y + (y - e.y) * u, e.z + (z - e.z) * u, 'sight'); }
  body(p) { return p.on && [0.05, 0.6, 1.1, 1.6].some(y => this.inn(p.x, y, p.z, 1.12)); }
  // the place to stand from which a thing at height h is seen where it is wanted in your picture, whichever way you look, and however far down
  place(h, wx, wy, r0, r1, best, off = 0, not = null) {
    const W = this.world, pl = this.G.player.pos, C = this.G.camera, f = this.G.player.look?.yaw ?? this.G.player.yaw, n = this._n ||= V(); const tight = this.M > 3 && this.seenT < 1 && this.mode === 'loom' || this.huntT > 8 && this.seenT < 1 || this.huntT > 8 && this.mode !== 'loom', lim = tight ? 0.8 : 0.7; let b = null, bk = 9; if (tight) r0 = Math.max(0.5, r0 - 0.2); for (const a of tight ? AROUND : AROUND.slice(0, 11)) for (let R = r0; R <= r1; R += R < 1.2 ? 0.1 : 0.25) {
      const sx = -Math.sin(f + a), sz = -Math.cos(f + a); n.set(pl.x + sx * (R - off), h, pl.z + sz * (R - off)).project(C); if (off && Math.abs(a) < 0.75 || n.z > 1 || Math.abs(n.x) > lim || Math.abs(n.y) > lim) continue; const k = hyp(off ? Math.abs(n.x) - wx : n.x - wx, n.y - wy) + Math.abs(R - best) * 0.35; if (k >= bk) continue; const x = pl.x + sx * R, z = pl.z + sz * R;
      if (!W.canStand(x, z) || W.blocked(pl.x, 1.2, pl.z, x, 1.2, z, 'solid') || W.blocked(pl.x, 0.3, pl.z, x, 0.3, z, 'solid') || not && not.some(q => hyp(q.x - x, q.z - z) < 0.36)) continue; bk = k; b = { x, z }; } return b;
  }
  berth(k) { if (k !== 'shadow') return this.place(...AT[k]); const pl = this.G.player.pos, y = this.G.player.look?.yaw ?? this.G.player.yaw, x = pl.x - Math.sin(y), z = pl.z - Math.cos(y); return this.G.beams?.claim?.('eyes') && !this.world.blocked(pl.x, 0.9, pl.z, x, 0.9, z, 'solid') && !this.world.blocked(pl.x, 2.4, pl.z, ...this.behind(0.5), 'sight') ? { x: pl.x, z: pl.z } : null; }
  // what there is room for in this picture. The one whose turn it is may wait some seconds for its room
  fits() { const L = ORDER[clamp(this.level, 1, 3)].filter(k => !NIGHT.met.has(k)), n = this.level > 2 ? this.huntT < 12 ? 2 : 9 : this.huntT < 5 ? 1 : 9; return L.slice(0, n).find(k => { const a = this.berth(k); if (k !== 'ring' || !a) return a; const b = this.place(0.05, ...RING[0], 0.85, 3, 1.4, 0, [a]); return b && this.place(0.05, ...RING[1], 0.85, 3, 1.4, 0, [a, b]); }) || ''; }
  // comes in at the side of the picture. Where there is no side, your torch fails for a moment, and he stands there
  enter(p, q, G) {
    const W = this.world, y = G.player.look?.yaw ?? G.player.yaw, rx = Math.cos(y), rz = -Math.sin(y), s0 = Math.sign((p.x - G.player.pos.x) * rx + (p.z - G.player.pos.z) * rz) || 1; let b = null; for (const l of [1.3, 1.7, 2.2, 2.8]) for (const s of [s0, -s0]) { if (b) break; const x = q.x + rx * s * l, z = q.z + rz * s * l; if (W.canStand(x, z) && !W.blocked(q.x, 0.4, q.z, x, 0.4, z, 'solid') && ![0.05, 0.8, 1.6].some(h => this.inn(x, h, z, 1.05))) b = { x, z, s }; }
    if (!b) { b = q; this.blackT = G.settings.calm ? 0.5 : 0.3; this.sound('torch_click', { pos: G.player.eye, gain: 0.35, rate: 0.7 }); } this.side = b.s || 1; this.leave(p); const g = p.g; if (!p.on) p.clear(); p.put(b.x, b.z, this.yawTo(b, G.player.pos)); p.g = g; p.sit = p.cur.sit = 0; p.dim = 0.97; p.knee = 1; p.snap(); this.outT = 0;
  }
  // stays in your picture: on his feet while you can see him, and otherwise he is there again
  follow(p, k, G, dt, v) {
    const h = AT[k][0], ok = this.inn(p.x, Math.min(h, 0.9), p.z, h < 0.1 ? 0.42 : 0.78), walk = (G.player.moving || 0) > 0.3; if ((this.findT = (this.findT || 0) - dt) <= 0 && (!ok || !this.at || walk || hyp(this.at.x - p.x, this.at.z - p.z) < 0.03 && !this.inn(p.x, h, p.z, 0.8))) { this.findT = 0.2; this.at = this.berth(k) || this.at; } this.outT = this.body(p) ? 0 : (this.outT || 0) + dt;
    if (this.at && this.outT > 0.5 && this.T > 0.4 && this.inn(this.at.x, h, this.at.z, 0.9)) this.enter(p, this.at, G); this.slide(p, this.at, dt, walk || !ok && this.T > 2 ? 2.8 : v);
  }
  // the light in your hand goes to them by itself
  drawn(p, G, wide = 0.3, on = 1) {
    const b = G.beams?.claim?.('eyes'); this.tkTo = 0.45; if (!b) return; const e = G.player.eye, y = G.player.look?.yaw ?? G.player.yaw, f = this.foot ||= V(p.x, 0.04, p.z); f.x = damp(f.x, p.x + Math.sin(p.yaw) * 0.06, 9, 1 / 30); f.z = damp(f.z, p.z + Math.cos(p.yaw) * 0.06, 9, 1 / 30); if (hyp(f.x - p.x, f.z - p.z) > 0.8) f.set(p.x, 0.04, p.z);
    this.filled = p; b.lamp = 0.05; b.flicker = 0.06; const l = hyp(e.x - f.x, e.y, e.z - f.z) || 1; b.aim([e.x - Math.cos(y) * 0.2, e.y - 0.35, e.z + Math.sin(y) * 0.2], [f.x, 0.04, f.z], { angle: Math.atan(wide / l), color: 0xfff1e2, power: 5, distance: 7, decay: 1, penumbra: 0.7 }); b.set(this.blackT > 0 ? 0 : on, this.blackT > 0 ? 40 : 5);
  }
  // how long it has been in the picture. What nobody has seen has not happened
  shown(p, k, G, dt) {
    let ok = false; if (this.blackT <= 0) { if (k === 'chin') ok = this.inn(p.head.x, p.head.y - 0.07, p.head.z); else if (k === 'hand') ok = this.T > 1.6 && ['handL', 'handR'].some(n => { const w = p.out(_h.copy(p.at[n])); return this.inn(w.x, w.y - 0.05, w.z); }); else if (k === 'shadow') { const y = G.player.look?.yaw ?? G.player.yaw; ok = this.T > 3.2 && [1.6, 1.2, 0.9].some(r => this.inn(p.x - Math.sin(y) * r, 0.05, p.z - Math.cos(y) * r)); } else if (k === 'ring') ok = this.blinks > 0 && [p, ...this.ring || []].filter(q => this.inn(q.x, 0.05, q.z)).length > 1; else ok = this.inn(p.x, 0.05, p.z, 0.45); }
    if (ok) this.seenT += dt; this.M += dt; if (!ok && this.seenT < 1 && this.T > HOLD[k] && this.T < HOLD[k] + 1.5) this.T -= dt; return ok;
  }
  behind(r) { const pl = this.G.player.pos, y = this.G.player.look?.yaw ?? this.G.player.yaw; return [pl.x + Math.sin(y) * r, 2.4, pl.z + Math.cos(y) * r]; }
  // a free place at an angle from where you look, on the floor between you and the next wall
  spot(r, a = 0, near = 0.8) { const W = this.world, pl = this.G.player.pos, f = this.G.player.look?.yaw ?? this.G.player.yaw; for (const o of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]) for (let R = r; R >= near; R -= 0.2) { const y = f + a + o, x = pl.x - Math.sin(y) * R, z = pl.z - Math.cos(y) * R; if (W.canStand(x, z) && !W.blocked(pl.x, 1.2, pl.z, x, 1.2, z, 'solid') && !W.blocked(pl.x, 0.3, pl.z, x, 0.3, z, 'solid')) return { x, z, r: R }; } return null; }
  // slides on his feet to a place, toes where they were: forwards, sideways, or backwards before you as you walk
  slide(p, q, dt, v) { if (!q) return p.stride(dt, 0); const dx = q.x - p.x, dz = q.z - p.z, l = hyp(dx, dz); if (l < 0.03) return p.stride(dt, 0); const m = Math.min(l, v * dt * clamp(l * 4, 0.25, 1)), s = m / Math.max(dt, 1e-3); p.rev = (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / l < -0.2; p.stride(dt, s > 0.12 ? s : 0); p.x += dx / l * m; p.z += dz / l * m; p.dirty = true; }
  face2(p, yaw, dt, v = 3) { p.yaw += clamp(diff(yaw, p.yaw), -v * dt, v * dt); }
  // he says it to somebody beside him. Your name is not known, only what you said
  words() {
    const R = this.G.director?.result, A = (R?.answers || []).filter(a => a.say), N = R?.notes || [], n = NIGHT.said, own = [...A].sort((a, b) => (/not look|sees me|camera|leave it off/.test(b.say) ? 1 : 0) - (/not look|sees me|camera|leave it off/.test(a.say) ? 1 : 0)), a = own[n % Math.max(1, own.length)], c = N.find(q => q.k === 'changed' && q.from), b = N.find(q => q.k === 'back'); if (!a) return ''; NIGHT.said++;
    if (n === 0) return `“I do not know the name. This is the one who said: ${a.say}.”`; if (n === 1) return c ? `“It nearly said: ${c.from}. I would have liked that better.”` : `“${a.short}? ${a.say}. That is what it wrote.”`; if (n === 2) return b && b.n > 1 ? `“It looked behind it ${b.n} times. We were in front.”` : `“We have all read it. ${a.short}: ${a.say}.”`; if (n === 3) return `“It will not look at us. Ask it about this: ${a.short.toLowerCase()}.”`; return '';
  }
  speak(p, side = 0) { const w = this.words(), G = this.G; if (!w) return; if (side && G.audio?.near) G.audio.near('o_talk', { gain: 1, side }); else this.sound('o_talk', { pos: p.head, gain: 1.5, rate: 0.84 }); G.ui?.say?.(w, 3.6); }
  begin(p, G) {
    const k = this.kind, pl = G.player.pos; NIGHT.met.add(k); this.told = false; this.seenT = this.M = this.outT = this.findT = 0; this.one++; this.hSide = 0; this.turned = 0; this.wasYaw = undefined; this.anchor = { x: pl.x, z: pl.z }; this.at = null; this.blinks = 0; this.bent = 9; this.hs = 0; G.director?.mark?.('eyes ' + k); G.audio?.hush?.(k === 'ring' ? 9 : 3.5); if (k === 'shadow') { // your own shadow, which somebody has to throw
      const q = this.people.filter(a => a !== p && (!a.slot || !this.vis(a.x, a.z))).sort((a, b) => (a.slot ? 1 : 0) - (b.slot ? 1 : 0)).find(a => a.i > 0); if (q) { this.leave(q); q.clear(); q.put(pl.x, pl.z, 0); q.ghost = G.beams?.claim?.('eyes')?.light.shadow.camera || null; if (!q.ghost) this.gone(q); else { q.dim = 1; q.snap(); this.you = q; } } this.lampAt = null; }
    if (k === 'ring') this.ring = []; if (k !== 'shadow' && !this.body(p)) { this.at = this.berth(k); if (this.at) this.enter(p, this.at, G); } else if (k === 'shadow' && !this.body(p)) { const y = G.player.look?.yaw ?? G.player.yaw, q = [1, 0.75, 0.5].map(r => ({ x: pl.x + Math.sin(y) * r, z: pl.z + Math.cos(y) * r })).find(q => this.world.canStand(q.x, q.z)) || pl; this.leave(p); if (!p.on) p.clear(); p.put(q.x, q.z, y + PI); p.sit = p.cur.sit = 0; p.dim = 0.97; p.snap(); }
  }
  end(p) { this.finish = false; if (this.kind && this.seenT < 1) { NIGHT.met.delete(this.kind); this.sinceT = 11; } else this.sinceT = 0; this.tkTo = 1; if (this.you) { this.gone(this.you); this.you.ghost = null; this.you = null; } if (this.ring) { for (const q of this.ring) { q.ring = false; this.gone(q); } this.ring = null; } this.fill(null); for (const b of this.G.beams?.list || []) if (b.owner === 'eyes') b.lamp = 0; this.G.beams?.free?.('eyes'); this.filled = false; p.rev = false; p.bow = 0; }
  // true when it has gone wrong for you
  meet(p, d, dt, t, G) {
    const T = this.T, k = this.kind, P0 = G.player, pl = P0.pos, eye = P0.eye, yaw = P0.look?.yaw ?? P0.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), calm = G.settings.calm, moved = hyp(pl.x - this.anchor.x, pl.z - this.anchor.z), walk = (P0.moving || 0) > 0.3, once = (n, at) => this.hs === n && T > at && (this.hs++, true); p.stare = 0; p.tremble = 0; p.pupil = 0.12; p.follow = 3; p.gazeAt = eye; this.met = 1;
    if (moved > 0.12) this.anchor = { x: pl.x, z: pl.z }; const again = moved > 0.12 || !this.at, V0 = walk ? 2.7 : 1.0; this.bent = 9;
    this.shown(p, k, G, dt);
    if (k === 'pass') { // from one side of the light to the other, and they do not stop
      if (T < 0.1 || !this.via) { const r = yaw, s = this.side || 1; this.via = { x: -Math.cos(r) * s, z: Math.sin(r) * s }; } if (T < HOLD.pass + 0.4) this.follow(p, k, G, dt, 1.15); else { const q = { x: p.x + this.via.x * 0.6, z: p.z + this.via.z * 0.6 }; if (this.world.canStand(q.x, q.z)) this.slide(p, q, dt, 0.8); else p.stride(dt, 0); } this.face2(p, T < HOLD.pass + 0.3 || T > 4 ? this.yawTo(p, pl) : Math.atan2(this.via.x, this.via.z), dt, 2.4); p.look = null; if (once(0, 2.2)) this.speak(p); if (T > MEET.pass - 0.1) this.via = null; this.drawn(p, G, 0.36, T > MEET.pass - 0.5 ? 0 : 1);
    } else if (k === 'shoes') { // they come into the light, and stop
      this.follow(p, k, G, dt, V0); this.face2(p, this.yawTo(p, pl), dt); p.look = eye; if (once(0, 2.8)) this.sound('eyes_turn', { pos: p.head, gain: 0.9, rate: 0.85 }); if (once(1, 3.5)) this.speak(p); this.drawn(p, G, 0.36, T > MEET.shoes - 0.6 ? 0 : 1);
    } else if (k === 'chin') { // he comes down to be looked at. The light on the carpet is what he is seen by
      if (this.state !== 'hunt' && (P0.look?.pitch ?? P0.pitch) > -0.4 && this.body(p)) { this.blackT = calm ? 0.6 : 0.45; this.sound('torch_click', { pos: eye, gain: 0.35, rate: 0.7 }); this.end(p); this.gone(p); this.mode = 'home'; this.T = 0; this.goal = null; return true; }      // it is over, and you look up: nobody
      this.follow(p, k, G, dt, V0); this.face2(p, this.yawTo(p, pl), dt); p.look = eye; p.band = MOUTH; p.catch = 0;
      const a = this.angle(p), goal = T < 1.6 ? 1.4 : lerp(0.95, 0.46, ss(1.6, 5, T)) - 0.14 * ss(6.6, 8.6, T); this.bent = a; this.bk = clamp((this.bk || 0) + (T > MEET.chin - 1.2 ? -1 : a > goal ? 0.30 : -0.12) * dt); if (T < 0.2) this.bk = this.bs = 0; this.bs = clamp((this.bs || 0) + (T > MEET.chin - 1.2 ? -0.6 : this.bk > 0.95 && a > goal ? 0.16 : a < goal - 0.05 ? -0.2 : 0) * dt, 0, 0.5); p.squat = this.bk * 0.3 + this.bs; p.bow = this.bk; if (once(0, 2.2)) this.sound('eyes_chair', { pos: p.head, gain: 0.5, rate: 0.7 }); if (once(1, 4.6)) this.speak(p); if (once(2, 7.2)) this.sound('o_neck', { gain: 0.9 });
      this.tkTo = 0.6; const b = G.beams?.claim?.('eyes'); if (b) { this.filled = p; b.flicker = 0; const h = p.head, f = p.front; b.aim([h.x + f.x * 0.5 + f.z * 0.18, Math.max(0.12, h.y - 0.75), h.z + f.z * 0.5 - f.x * 0.18], [h.x, h.y - 0.07, h.z], { angle: 0.5, color: 0xffe9d2, power: 2.6, distance: 3, decay: 1.2, penumbra: 1 }); b.set(clamp((1.02 - a) / 0.25), 4); }
    } else if (k === 'shadow') { // a lamp behind you, and yours is not the only shadow
      const back = [0.95, 0.6, 0.3].find(r => !this.world.blocked(pl.x, 2.3, pl.z, pl.x - fx * r, 2.3, pl.z - fz * r, 'sight')) || 0.05; this.tkTo = 0.05; const g = ss(2.6, 5.6, T), q = this.at; if (again || !q || T < 6) { const r = lerp(0.95, clamp(back - (back + clamp(1.6 / Math.tan(clamp(-(P0.look?.pitch ?? P0.pitch), 0.6, 1.2)), 0.8, 1.7) + 0.15) / 3.3, 0.2, 0.6), g); this.at = { x: pl.x - fx * r, z: pl.z - fz * r }; } if (this.world.canStand(this.at.x, this.at.z)) this.slide(p, this.at, dt, walk ? 2.9 : 0.6); else p.stride(dt, 0); this.face2(p, Math.atan2(fx, fz), dt, 2.2); p.headDown = 0.5; p.knee = 0; p.bow = 0.42 * ss(4.6, 7.5, T); p.lean = 0.05;
      if (this.you) { const u = this.you; u.yaw = Math.atan2(fx, fz); u.x = pl.x; u.z = pl.z; u.stride(dt, Math.min(2.4, P0.moving || 0)); u.headDown = 0.4; u.dirty = true; u.update(dt, 5); u.dim = 1; }
      const b = G.beams?.claim?.('eyes'); if (b) { this.filled = p; b.lamp = 0.02; b.aim([pl.x - fx * back, 2.5, pl.z - fz * back], [pl.x + fx * 1.25, 0, pl.z + fz * 1.25], { angle: 0.44, color: 0xf2f4e6, power: 11, distance: 9, decay: 1.2, penumbra: 0.5 }); b.flicker = 0.12; b.set(T < MEET.shadow - 0.5 ? 1 : 0, T < 0.6 ? 7 : 18); } if (once(0, 0.02)) this.sound('panel_on', { pos: V(pl.x - fx * 1.5, 2.5, pl.z - fz * 1.5), gain: 0.7 }); if (once(1, 5.4)) this.sound('o_neck', { gain: 1.1 }); if (once(2, 6.4)) this.speak(p, 1); if (once(3, MEET.shadow - 0.5)) this.sound('panel_off', { pos: V(pl.x - fx * 1.5, 2.5, pl.z - fz * 1.5), gain: 0.6 });
    } else if (k === 'hand') { // he stands beside you, as one does in a lift. The hand is there to be taken
if (T < 6.6) this.follow(p, k, G, dt, 1.2); else { const q = { x: p.x + fx * 0.5, z: p.z + fz * 0.5 }; if (this.world.canStand(q.x, q.z)) this.slide(p, q, dt, 1.1); else p.stride(dt, 0); } const s = (p.x - pl.x) * -fz + (p.z - pl.z) * fx > 0 ? 1 : -1; this.face2(p, Math.atan2(fx, fz), dt, 2.6); p.headDown = 0.2; p.hand = 1; p.knee = 1; p.open = ss(3, 4.5, T) - ss(6, 6.6, T); this.tkTo = 0.75; if (once(0, 1.6)) this.sound('o_neck', { gain: 0.8 }); if (once(1, 3.4)) this.speak(p, s);
      const b = G.beams?.claim?.('eyes'), h = p.at['hand' + (s > 0 ? 'L' : 'R')]; if (b && h) { this.filled = p; const w = p.out(_h.copy(h)); b.flicker = 0; b.aim([w.x + fx * 0.55, 0.35, w.z + fz * 0.55], [w.x, w.y - 0.05, w.z], { angle: 0.5, color: 0xffead6, power: 4, distance: 2.5, decay: 1.2, penumbra: 1 }); b.set(1, 3); }
    } else if (k === 'ring') { // your torch goes, comes back, and there are more of them
      this.follow(p, k, G, dt, V0); this.face2(p, this.yawTo(p, pl), dt); p.look = eye; const at = BLINK[this.blinks], off = at !== undefined && T > at - 0.04 || this.blackT <= 0 && this.turned > 0.8 && this.blinks < 4 && T < 8.6; this.turned = (this.turned || 0) + Math.abs(diff(yaw, this.wasYaw ?? yaw)); this.wasYaw = yaw;
      if (off) { this.turned = 0; this.blackT = calm ? 0.55 : 0.34; const last = this.blinks >= 4; this.blinks++; this.sound('torch_click', { pos: eye, gain: 0.35, rate: 0.7 }); if (last) { this.sound('o_gone', { gain: 1 }); this.blackT = 0.9; this.end(p); this.gone(p); G.audio?.hush?.(3); this.mode = 'wait'; this.T = 0; this.goal = null; this.wait = 6; if (this.state !== 'hunt') this.mode = 'home'; return true; } if (this.blinks === 3) this.sound('eyes_many', { gain: 0.8 }); if (this.blinks === 2) this.speak(p); this.more(p, pl, yaw); }
      for (const q of this.ring) { const l = hyp(q.x - pl.x, q.z - pl.z) || 0.01; if (l < 0.8) { q.x += (q.x - pl.x) / l * (0.8 - l); q.z += (q.z - pl.z) / l * (0.8 - l); q.dirty = true; } this.face2(q, this.yawTo(q, pl), dt, 1.6); q.look = q.gazeAt = eye; q.dim = 0.97; q.knee = 1; q.stare = 0; q.catch = 0.3; q.band = null; q.update(dt, 5); if (q.g > 0.95 && l < 2.1 && this.state === 'hunt') { this.killer = q; this.catch(); return true; } } this.drawn(p, G, 0.75);
    }
    if (p.g > (this.state === 'hunt' ? 0.95 : 99) && d < 1.8) { this.killer = p; this.catch(); return true; } return false;
  }
  angle(p) { const C = this.G.camera, e = C.position, h = p.head, f = this._f ||= V(); C.getWorldDirection(f); const dx = h.x - e.x, dy = h.y - e.y, dz = h.z - e.z, l = hyp(dx, dy, dz) || 1; return Math.acos(clamp((dx * f.x + dy * f.y + dz * f.z) / l, -1, 1)); }
  // one pair more each time, all of them round you, all of them turned to you
  more(p, pl, yaw) {
    const W = this.world, R = this.ring, put = q => { const w = RING[Math.max(0, R.includes(q) ? R.indexOf(q) : R.length) % 6], g = this.place(0.05, w[0], w[1], 0.85, 3, 1.4, 0, [p, ...R].filter(b => b !== q)); if (g) { q.x = g.x; q.z = g.z; return true; } for (const a of A) for (const l of [1.4, 1.15, 1.75, 2.1]) { const o = 0; const x = pl.x - Math.sin(yaw + a + o) * l, z = pl.z - Math.cos(yaw + a + o) * l; if (W.canStand(x, z) && !W.blocked(pl.x, 0.4, pl.z, x, 0.4, z, 'solid') && [p, ...R].every(b => b === q || hyp(b.x - x, b.z - z) > 0.36)) { q.x = x; q.z = z; return true; } } return false; }, A = [0.42, -0.45, 0.8, -0.85, 0.15, -0.2, 1.2, -1.25, 1.8, -1.8, 2.6, PI], want = [1, 2, 4, 6][this.blinks - 1] || 6;
    for (const q of R) if (hyp(q.x - pl.x, q.z - pl.z) > 2.6 || !this.inn(q.x, 0.05, q.z, 0.85)) { if (put(q)) { q.yaw = this.yawTo(q, pl); q.dirty = true; } } for (const q of this.people) { if (R.length >= want) break; if (q === this.tall || q.ring || q.slot && this.vis(q.x, q.z)) continue; this.leave(q); q.clear(); q.put(pl.x, pl.z, 0); if (!put(q)) { this.gone(q); break; } q.ring = true; q.g = 0; q.yaw = this.yawTo(q, pl); q.look = this.G.player.eye; q.dim = 0.97; q.knee = 1; q.snap(); R.push(q); }
  }
  // the lamps go out where he comes, and come back when he has gone
  shade(p, r = 3.7, dt = 0, rate = 7) {
    const W = this.world, M = this.outs, Z = this.G?.director?.zones; if (p && (this.shadeT -= dt) > 0) return; this.shadeT = 0.2; if (p) for (const l of W.lamps || []) if (l.goal > 0 && !l.dead && l.zone !== 'exit' && hyp(l.x - p.x, l.z - p.z) < r) { if (!M.has(l)) M.set(l, [l.goal, l.flicker || 0, !!Z?.[l.zone]?.on]); if (rate < 20 && !(this.clickT > this.G.t)) { this.clickT = this.G.t + 7; this.sound('panel_off', { pos: V(l.x, l.y, l.z), gain: 0.5 }); } W.light(l.n, 0, { rate }); }
    if (M.size) for (const [l, [g, f, on]] of M) if (!p || hyp(l.x - p.x, l.z - p.z) > r + 3) { M.delete(l); if (l.goal === 0 && (!on || Z?.[l.zone]?.on)) W.light(l.n, g, { rate: 3, flicker: f }); }
  }
  // your torch, as far as it still belongs to you
  torch(dt) { const P0 = this.G.player; if (this.blackT > 0) this.blackT -= dt; this.tk = damp(this.tk, this.blackT > 0 ? this.G.settings.calm ? 0.12 : 0 : this.tkTo, this.blackT > 0 || this.tk < 0.05 ? 40 : 3, dt); if (this.tk < 0.995 && P0.torch) { P0.torch.intensity *= this.tk; if (P0.fill) P0.fill.intensity *= this.tk; } }
  // a shut door between you: he tries the handle, stands on the sill, looks in, and goes
  doorOf(pl) { const W = this.world, r = P.roomAt(pl.x, pl.z); let b = null, bd = 99; for (const d of Object.values(W.doors)) { if (d.kind !== 'door' || d.hidden || d.locked || d.k > 0.4 || ['last', 'out'].includes(d.id)) continue; const near = r && d.x > r.x0 - 0.2 && d.x < r.x1 + 0.2 && d.z > r.z0 - 0.2 && d.z < r.z1 + 0.2, l = hyp(d.x - pl.x, d.z - pl.z); if (near && l < bd) { bd = l; b = d; } } return b; }
  behindDoor(pl) { const d = this.doorOf(pl); if (!d) return; const s = d.axis === 'x' ? Math.sign(d.z - pl.z) : Math.sign(d.x - pl.x), x = d.x + (d.axis === 'x' ? 0 : s * 0.75), z = d.z + (d.axis === 'x' ? s * 0.75 : 0); if (!this.world.standNear(x, z, 0.5)) return; const p = this.tall; this.leave(p); p.clear(); p.put(x, z, this.yawTo({ x, z }, d)); p.snap(); this.mode = 'walk'; this.T = 0; this.way = null; this.goal = null; this.sound('step_lino', { pos: { x, y: 0, z }, gain: 1.4 }); }
  atDoor(p, pl, dt) { const d = this.doorOf(pl); p.stride(dt, 0); if (!d) { if (this.T > 3) { this.mode = 'off'; this.T = 0; this.goal = null; } return p.update(dt, 5); } if (hyp(d.x - p.x, d.z - p.z) > 1.4) { const s = d.axis === 'x' ? Math.sign(p.z - d.z) || 1 : Math.sign(p.x - d.x) || 1, x = d.x + (d.axis === 'x' ? 0 : s * 0.7), z = d.z + (d.axis === 'x' ? s * 0.7 : 0); this.way = null; this.go(p, x, z, 1.1, dt); if (this.noWay && this.T > 2) this.behindDoor(pl); } else if (!this.handle || this.handle < this.G.t - 6) { this.handle = this.G.t; this.sound('door_handle', { pos: V(d.x, 1, d.z), gain: 1.5 }); } else if (this.G.t - this.handle > 1.9) { d.set(1, 0.7); this.sound('door_office_open', { pos: V(d.x, 1, d.z), gain: 1.2, rate: 0.85 }); this.handle = this.G.t - 7; this.way = null; } p.update(dt, 3); }

  // A face that is near is half seen: a weak light from beside and behind it draws one edge, and your torch, which is too low for it, is only in the eyes
  fill(p, k, dt) {
    const G = this.G, B = G.beams; if (!p || !(k > 0.01)) { if (this.filled) { this.filled = false; B?.free?.('eyes'); } return; } const b = B?.claim?.('eyes'); if (!b) return; this.filled = p; if (this.fromP !== p || !this.from) { this.fromP = p; this.from = this.world.blocked(p.head.x, 1.6, p.head.z, p.head.x + (p.head.z - G.camera.position.z), 1.6, p.head.z - (p.head.x - G.camera.position.x), 'sight') ? -1 : 1; } const c = G.camera.position, h = p.head, l = hyp(h.x - c.x, h.z - c.z) || 1, dx = (h.x - c.x) / l, dz = (h.z - c.z) / l, s = this.from; b.flicker = 0;
    b.aim([h.x + dz * s * 0.40 + dx * 0.13, h.y + 0.20, h.z - dx * s * 0.40 + dz * 0.13], [h.x, h.y - 0.04, h.z], { angle: 0.6, color: 0xdfe8ea, power: 1.3, distance: 3, decay: 1.4, penumbra: 1 }); b.set(k, 5);
  }

  // ---------- small signs ----------
  omen(k = 0) {
    const G = this.G, pl = G.player.pos; if (!this.active || this.facing || this.state === 'grab' || this.act) return false; const S = this.slots || this.makeSlots(), far = s => hyp(s.x - pl.x, s.z - pl.z);
    if (this.level >= 1 && k > 0.4) { // one of them has turned the head since you last looked
      const p = this.people.filter(q => q.on && q.slot && !q.look && Math.abs(q.away) < 0.5 && !this.vis(q.x, q.z)).sort((a, b) => far(a.slot) - far(b.slot))[0]; if (p && Math.random() < 0.7) { const a = diff(this.yawTo(p, pl), p.yaw); p.away = clamp(a, -1.5, 1.5); p.snap(); this.sound('eyes_turn', { pos: p.head, gain: 0.9 }); return true; } }
    if (k > 0.35 && !this.level && Math.random() < 0.6) { const s = S.filter(q => !q.by && q.room === 'office' && q.desk !== P.MINE && far(q) > 5 && far(q) < 14 && !this.vis(q.x, q.z))[0]; if (s) { this.seat(this.people[1 + this.omens % 7], s); this.act = { k: 'sit', p: s.by, t: 0, seen: 0 }; this.sound('chair_creak', { pos: V(s.x, 0.6, s.z), gain: 0.9 }); this.omens++; return true; } }
    const s = S.filter(q => q.desk !== undefined && !q.by && far(q) > 3.5 && far(q) < 13); if (!s.length) return false; const q = s[Math.floor(Math.random() * s.length)]; this.act = { k: 'type', at: V(q.x, 0.8, q.z), t: 0, n: 0, seen: 0 }; this.omens++; return true;
  }
  doAct(dt, G) {
    const a = this.act; a.t += dt; if (a.k === 'type') { // somebody types, two desks away. It stops when you look there
      if (a.t > a.n && !a.stop) { a.n = a.t + rnd(0.07, 0.22) + (Math.random() < 0.12 ? 0.5 : 0); this.sound('type', { pos: a.at, gain: 1.1, rate: rnd(0.9, 1.1) }); } if (this.seen(a.at.x, a.at.y, a.at.z) > 0.55 && a.t > 0.8 || a.t > 7) a.stop = a.stop || a.t; if (a.stop && a.t > a.stop + 0.9) { if (a.t < 7.8) this.sound('chair_creak', { pos: a.at, gain: 0.6 }); this.act = null; } return; }
    const p = a.p, d = hyp(p.x - G.player.pos.x, p.z - G.player.pos.z), v = this.vis(p.x, p.z); if (a.k === 'sit') { if (v) a.seen += dt; if (this.level || a.seen > 0.8 && !v || a.t > 40 && !v) { this.gone(p); this.act = null; } else if (d < 3.6 && v) { p.look = G.player.eye; } p.update(dt, d); return; }
    if (a.k === 'edge') { // seen, and then doubted
      if (!a.gone) { const on = this.inn(p.x, 1.5, p.z, 0.85), was = this.inn(p.x, 1.5, p.z, 1.15); if (on && a.t > 0.25) a.seen += dt; a.away = was ? 0 : a.away + dt; p.update(dt, d); this.wallLight(1, 8); if (a.seen > 1.2 && a.away > 0.2) { a.gone = a.t; a.quiet = true; } else if (a.seen > 3.2 || d < 2.7 && a.seen > 0.3) a.gone = a.t; if (a.gone && a.quiet) this.gone(p); return; }
      const u = a.t - a.gone; if (!a.quiet) { this.wallLight(u < 0.35 ? 0 : 1, u < 0.35 ? 40 : 9); if (u > 0.2 && p.on) this.gone(p); } else this.wallLight(1, 8); if (u > 2.6) { this.act = null; this.G.beams?.free?.('eyes'); this.group.visible = this.active; } return;
    }
    // a guest in somebody else's night
    p.dim = 0.8; p.band = a.t > 1.5 ? EYES : null;    p.look = a.t > 1.5 ? G.player.eye : null; p.follow = 1.6; p.turn = 2; if (a.t > 1.5 && !a.s) { a.s = true; this.sound('eyes_turn', { pos: p.head, gain: 1 }); } p.update(dt, d); const end = a.t > a.len; if (a.t < 0.16 || end) { G.fx.glitch = Math.max(G.fx.glitch, G.settings.calm ? 0.25 : 0.7); a.fx = true; } else if (a.fx) { a.fx = false; G.fx.glitch = 0; } if (a.t > a.len + 0.14) { G.fx.glitch = 0; this.gone(p); this.act = null; this.group.visible = this.active; }
  }
  // the first sight of the night, out of the lift: somebody stands quite still where an opening ends, half behind the frame, black against a lit wall. Look away, or look for too long, and the wall is there and nobody
  edge() {
    const G = this.G, W = this.world, pl = G.player.pos, e = G.camera.position, open = (x, y, z) => !W.blocked(e.x, e.y, e.z, x, y, z, 'sight'); let best = null, top = -9; for (let x = Math.max(0.5, pl.x - 7); x < Math.min(25.8, pl.x + 7); x += 0.2) for (let z = Math.max(0.5, pl.z - 8.5); z < pl.z + 3; z += 0.2) {
      const dx = x - pl.x, dz = z - pl.z, d = hyp(dx, dz); if (d < 4 || d > 8.5 || !W.canStand(x, z) || !this.inn(x, 1.55, z, 0.62) || !this.inn(x, 1.0, z, 0.8)) continue; const nx = -dz / d, nz = dx / d, side = [1, -1].map(s => open(x + nx * 0.34 * s, 1.1, z + nz * 0.34 * s)); if (!side[0] && !side[1]) continue;
      let r = 0.25; for (; r < 5; r += 0.15) if (W.blocked(x, 1.3, z, x + dx / d * r, 1.3, z + dz / d * r, 'sight')) break; if (r >= 3.2 || r < 0.4) continue; const X = x + dx / d * (r - 0.2), Z = z + dz / d * (r - 0.2), q = (side[0] !== side[1] ? 1.6 : 0) + Math.min(0.5, W.lightAt(X, 1.4, Z)) * 1.2 - Math.abs(d - 5.5) * 0.12 - Math.abs(r - 1) * 0.2; if (q > top) { top = q; best = { x, z, X, Z, r, nx, nz, s: side[0] ? 1 : -1 }; }
    }
    if (!best) return false; const b = G.beams?.claim?.('eyes'), p = this.tall; if (!b) return false; this.group.visible = true; p.clear(); p.put(best.x, best.z, this.yawTo(best, pl)); p.look = G.player.eye; p.dim = 0.98; p.rim = 0.5; p.rimS = best.s; p.headDown = 0.05; p.snap(); this.act = { k: 'edge', p, at: best, t: 0, seen: 0, away: 0, gone: 0 }; this.wallLight(1, 8); return true;
  }
  wallLight(k, rate) { const b = this.G.beams?.claim?.('eyes'), q = this.act?.at; if (!b || !q) return; b.flicker = 0.12; b.aim([lerp(q.x, q.X, 0.55) + q.nx * q.s * 0.35, 2.4, lerp(q.z, q.Z, 0.55) + q.nz * q.s * 0.35], [q.X, 1.15, q.Z], { angle: 1.0, color: 0xe6ecdc, power: 5, distance: 6, decay: 1.2, penumbra: 1 }); b.set(k, rate); }
  cameo(k = 0.5) {
    if (this.active || this.act) return false; { const F = this.G.director?.first; if (F && this.G.director.fear === this) { if (this.edge()) return true; if (F.t < 8) return false; } } const G = this.G, S = this.slots || this.makeSlots(), pl = G.player.pos, f = this._f ||= V(); G.camera.getWorldDirection(f); let best = null, top = -9; for (const s of S) { if (s.desk === P.MINE) continue; const dx = s.x - pl.x, dz = s.z - pl.z, d = hyp(dx, dz); if (d < 3.8 || d > 12 || !this.vis(s.x, s.z)) continue; const c = (dx * f.x + dz * f.z) / d, b = (Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz) / d, q = c * 2 + b - Math.abs(d - 6) * 0.15; if (c > 0.75 && q > top) { top = q; best = s; } } if (!best) return false;
    const p = this.people[1 + Math.floor(Math.random() * 6)]; this.group.visible = true; this.seat(p, best); this.act = { k: 'cameo', p, t: 0, len: lerp(3.6, 5.6, k) }; return true;
  }

  // ---------- the last corridor ----------
  face() {
    const G = this.G; if (this.act?.p) this.gone(this.act.p); this.act = null; for (const p of this.people) this.gone(p); super.face(); this.mode = 'home'; this.exitLamps = true; let i = 1; const order = [7, 2, 5, 4, 9, 6, 3];
    this.rows = ROWS.map((r, n) => r.map(([x, s]) => { const p = r.length === 1 && n ? this.tall : this.people[order[(i++ - 1) % order.length]]; p.put(x, MIDZ + clamp(s, -1, 1) * (r.length > 1 || !n ? 0.55 : 0), PI / 2 + s * 0.1); p.q = p.held = p.up = 0; p.side = Math.sign(s) || (n ? 0 : 1); p.dim = 0.96; p.knee = 0; p.done = 0; p.turned = false; p.headDown = 0.12; p.home = x; p.gate = n === 1; p.snap(); this.box(p, true); return p; })); this.row = -1; this.rowT = 0; this.behindT = 0; this.world.light('exit', 0, { rate: 5 }); this.focus = null; this.beamTo = null; this.gated = false; this.tkTo = 0.14; this.panel(4, 0.14, { flicker: 0.2 }); this.sound('eyes_many', { pos: V(33, 1.5, MIDZ), gain: 0.5 });
  }
  panel(i, k, o) { const l = this.world.lamps.filter(q => q.zone === 'exit')[i]; if (!l) return; const on = k && !l.goal; this.world.light(l.n, k, { rate: 16, ...o }); if (on) this.sound('panel_on', { pos: V(l.x, l.y, l.z), gain: 0.8 }); }
  doFace(dt, t, G) {
    const pl = G.player.pos, eye = G.player.eye, R = this.rows; let sum = 0, n = 0, tense = 0; this.gazeOn = null; if (!R) return; this.rowT += dt; const last = R.length - 1;
    if (this.row < 0 && (pl.x > R[0][0].x - 3.6 || this.rowT > 7)) this.next(0); const A = R[this.row], left = A ? A.filter(p => p.done < 1) : []; if (A && !left.length && this.row < last && (pl.x > R[this.row + 1][0].x - 3.4 || this.rowT > 6 && this.rested === undefined)) this.next(this.row + 1);
    let held = null, hk = 0; for (const p of left) if (p.turned && p.cur.hy !== undefined && this.rowT > p.lag) { const s = this.faceSeen(p, 1.15); if (s > hk) { hk = s; held = p; } }
    this.gazeOn = held; this.gazeT = held ? 0 : this.gazeT + dt; const G1 = this.row === last ? 7 : [3.6, 2.7, 2.6, 2.4][this.row] || 3;
    R.forEach((r, ri) => r.forEach(p => {
      n++; const d = hyp(p.x - pl.x, p.z - pl.z), act = ri === this.row && p.done < 1; p.look = null; p.gazeAt = null; p.tremble = 0; p.follow = 3.5; p.typing = 0; let v = 0;
      if (act) { // turned round, and looking
        if (!p.turned) { if (d < 4 && p.lag > 99 && d > 1.2) { p.stride(dt, 0); const l = 0.28 * dt; p.x += (pl.x - p.x) / d * l; this.face2(p, this.yawTo(p, pl), dt, 0.5); this.box(p, true); } else p.stride(dt, 0); if (this.rowT > p.lag) { p.turned = true; this.focus = p; this.sound('eyes_turn', { pos: p.head, gain: 1.5 }); } } else {
          const a = diff(this.yawTo(p, pl), p.yaw); p.yaw += clamp(a, -2.6 * dt, 2.6 * dt); p.look = eye; p.headDown = 0; p.band = EYES; const ready = this.rowT > p.lag + 1.5, me = p === held;
          if (me) { p.q = Math.min(1, p.q + dt / G1 * (Math.abs(a) < 0.5 ? 1 : 0)); p.held = 0; } else { p.q = Math.max(0, p.q - dt * 0.05); p.held = (p.held || 0) + dt; }
          const big = p === this.tall, free = this.rowT > p.lag + (big ? 1 : 2.4); p.stare = 0.1 + p.q * (big ? 0.5 : 0.35); p.tremble = me ? ss(0.45, 1, p.q) * 1.0 : 0; p.tear = ss(0.35, 0.95, p.q); p.pupil = lerp(0.12, 0.20, p.q); if (p.q > 0.8 && me) p.shift = [Math.sin(t * 9) * 0.10 * (p.q - 0.8) * 5, 0]; else p.shift = null; tense = Math.max(tense, p.q, me ? 0.2 : clamp(1.6 - d * 0.5));
          if (ready) { if (big) { const near = 0.66; v = d > near ? me ? 0.55 : 1.5 : 0; p.bow = clamp((1.5 - d) * 0.9) * 0.55; } else if (!me) v = free ? held ? 0.32 : 1.25 : 0; }
          const stop = big ? 0.64 : 0.60; if (v > 0 && d > stop) { p.stride(dt, v); const l = Math.min(d - stop, p.pace * dt); p.x += (pl.x - p.x) / d * l; p.z = clamp(p.z + (pl.z - p.z) / d * l * 0.6, 15.5, 16.7); } else p.stride(dt, 0);
          if (!me && ready && d < 0.92 && p.held > (big ? 0.9 : this.row ? 0.9 : 3.2) && (big || this.gazeT > 0.35)) { this.killer = p; for (const q of this.people) if (q !== p) q.reach = 0; return this.catch(); }
          if (p.q >= 1) { p.done = 1; p.dT = 0; const nx = this.rows[ri].find(q => q !== p && !q.turned); if (nx) nx.lag = this.rowT + 0.5; p.shift = null; p.reach = 0; this.sound('eyes_turn', { pos: p.head, gain: 0.9, rate: 0.8 }); if (big) G.audio?.hush?.(2.5); }
          this.box(p, true);
        }
      } else if (p.done >= 1) { // the first blink. Then the wall
        p.dT += dt; const T = p.dT, s = p.side || (p.z < MIDZ ? -1 : 1), wz = MIDZ + s * (p.gate ? 0.53 : 0.62), wall = p.gate ? s > 0 ? PI : 0 : s > 0 ? 0 : PI; p.stare = 0; p.reach = 0; p.tear = Math.max(0, p.tear - dt * 0.1); p.blink = T < 0.45 ? 1 : T > 0.9 && T < 1.15 ? 1 : 0; p.bow = 0; p.headDown = T > 0.4 ? 0.25 : 0; p.away = 0; if (T < 1.3) { p.shift = T > 0.4 ? [s * 0.5, -0.2] : null; if (T < 0.4) p.look = eye; p.away = T > 0.5 ? clamp(diff(wall, p.yaw), -1.1, 1.1) : 0; p.stride(dt, 0); } else { p.shift = null; const a = diff(wall, p.yaw); p.yaw += clamp(a, -1.6 * dt, 1.6 * dt); p.away = clamp(a, -1, 1); const dz = wz - p.z; if (Math.abs(dz) > 0.01) { p.z += clamp(dz, -0.55 * dt, 0.55 * dt); p.stride(dt, 0.35); } else p.stride(dt, 0); if (this.look2 > 0 && this.faced < 1) { p.look = eye; p.turn = 2.3; p.away = 0; p.follow = 2.2; p.stare = 0.4; } }
        if (p.gate && T > 2) { // these two do not go to the wall. There is just room between them, and they look down at you as you go through
          p.headDown = 0.2; p.away = 0; p.look = d < 2.4 ? eye : null; p.follow = 2; p.turn = 1.5; p.band = d < 1.9 ? EYES2 : null; if (d < 0.95 && !this.gated) { this.gated = true; this.sound('eyes_turn', { pos: p.head, gain: 1.2, rate: 0.7 }); G.audio?.hush?.(2.5); } }
        this.box(p, true); p.dirty = true;
      } else if (ri > this.row) { p.stride(dt, 0); p.away = 0; }
      sum += p.done >= 1 ? 1 : p.q * 0.9; p.dim = 0.985; p.rim = d < 7 ? 1.0 : 0.5; p.rimS = Math.sign(p.z - MIDZ) || 1; if (p.done >= 1 && p.dT > 0.5 && !(p.gate && p.dT > 2) && !(this.look2 > 0)) p.band = null; p.catch = p.band ? 2.2 : 0; p.update(dt, d);
    }));
    if (this.state === 'grab') return; if (this.look2 > 0) this.look2 -= dt; this.faced = R.every(r => r.every(p => p.done >= 1)) ? 1 : Math.min(0.99, sum / n); if (this.faced >= 1 && !this.over) { this.over = true; this.look2 = 0; this.G.audio?.hush?.(3); this.panel(4, 0.85); this.tkTo = 0.6; } this.tense = damp(this.tense || 0, this.faced >= 1 ? 0 : tense, 3, dt);
    { const q = left.find(a => a.turned) || held, b = G.beams?.claim?.('eyes'); if (b) { if (q) { const h = q.head, L = this.beamTo ||= h.clone(); L.lerp(h, 1 - Math.exp(-5 * dt)); const c = G.camera.position, l = hyp(h.x - c.x, h.z - c.z) || 1, dx = (h.x - c.x) / l, dz = (h.z - c.z) / l, r = Math.min(1.5, l * 0.7), y = L.y + 0.05; this.filled = q; b.flicker = 0; b.aim([L.x - dx * r - dz * 0.16, y, L.z - dz * r + dx * 0.16], [L.x, L.y, L.z], { angle: Math.max(0.035, Math.atan(0.065 / r)), color: 0xf3f0e4, power: 120 * r, distance: 4, decay: 1, penumbra: 0.8 }); } b.set(q ? 1 : 0, 4); } }
  }
  next(i) { this.row = i; this.rowT = 0; const r = this.rows[i]; r.forEach((p, k) => { p.lag = k ? 1e9 : 0.5; }); if (i === this.rows.length - 1) { this.look2 = 3.6; this.sound('eyes_many', { gain: 1.2 }); } }

  // ---------- it has you ----------
  catch() { if (this.state === 'grab' || this.facing && this.faced >= 1) return; this.killer ||= this.tall; this.gt = 0; this.info.caught.text = TEXTS[NIGHT.caught++ % 3]; if (this.you) { this.gone(this.you); this.you.ghost = null; this.you = null; } for (const q of this.ring || []) q.ring = false; this.ring = null; super.catch(); }
  doGrab(dt, t, G) {
    const p = this.killer, C = G.camera, pl = G.player.pos, T = this.gt += dt, calm = G.settings.calm; if (!this.cam) { // he is before you, wherever he was
      const f = V(); C.getWorldDirection(f); let dx = p.x - pl.x, dz = p.z - pl.z, l = hyp(dx, dz); if (!p.on || l < 0.05 || l > 2.2) { dx = f.x; dz = f.z; l = hyp(dx, dz) || 1; } dx /= l; dz /= l; this.cam = { p: C.position.clone(), q: C.quaternion.clone(), dx, dz }; this.sound('o_gone', { gain: 1 }); G.audio?.hush?.(0.9); p.g = 0; this.leave(p); const x = pl.x + dx * 0.72, z = pl.z + dz * 0.72; if (!p.on) p.put(x, z, 0); p.sit = 0; p.cur.sit = 0; p.on = true; this.box(p, false);
      // the others have come to see
      const O = this.people.filter(q => q !== p).sort((a, b) => (b.on ? 1 : 0) - (a.on ? 1 : 0)); let k = 0; for (const [a, r] of [[0.40, 1.35], [-0.44, 1.5], [0.17, 1.95], [-0.20, 2.1], [0.55, 2.2], [-0.62, 2.3], [0.03, 2.7], [0.33, 2.9], [-0.36, 2.9]]) { const X = pl.x + (dx * Math.cos(a) - dz * Math.sin(a)) * r, Z = pl.z + (dz * Math.cos(a) + dx * Math.sin(a)) * r; if (k >= O.length || !this.world.canStand(X, Z) || this.world.blocked(pl.x, 1.4, pl.z, X, 1.4, Z, 'solid')) continue; const q = O[k++]; this.leave(q); q.clear(); q.put(X, Z, Math.atan2(pl.x - X, pl.z - Z)); q.crowd = true; q.dim = 0.99; q.band = EYES2; q.look = C.position.clone(); q.snap(); } for (const q of this.people) if (q !== p && !q.crowd && q.on && hyp(q.x - pl.x, q.z - pl.z) < 4) this.gone(q); this.how = (NIGHT.caught - 1) % 3; this.shadeT = 0; this.shade(p, 9, 1, 30); if (this.facing) for (let i = 0; i < 5; i++) this.panel(i, 0); this.tk = 0.08; this.tkTo = 0; }
    const c = this.cam, s = a => clamp(a) ** 2 * (3 - 2 * clamp(a)), x = pl.x + c.dx * 0.74, z = pl.z + c.dz * 0.74; p.x = damp(p.x, x, 14, dt); p.z = damp(p.z, z, 14, dt); p.yaw = Math.atan2(-c.dx, -c.dz); p.pace = 0; const eye = this._e ||= V(); eye.copy(c.p); p.look = p.gazeAt = p.hold = eye; p.away = 0; p.follow = 14; p.turn = 1; p.reach = p.open = p.knee = p.hand = 0; p.dim = 0.985; p.band = GRAB; const hgt = (c.p.y - 1.52); p.bow = clamp(0.42 - hgt * 0.9, 0.1, 1); p.stare = 0; p.pupil = 0.13; p.blink = 0; p.tremble = 0; p.catch = 1.5; p.roll = this.how === 1 ? 0.32 : 0; p.rimS = this.how === 1 ? -1 : 1; p.rim = 5 * ss(0.05, 0.4, T); p.update(dt, 0.5); p.lod = 0; for (const q of this.people) if (q.crowd) { q.look = eye; q.catch = clamp((T - 0.35 - (q.i % 5) * 0.12) * 6) * 1.5; q.update(dt, 5); }      // no expression at all. He looks
    // your head is turned, and held, and brought up to his
    const h = p.head, k = s(T / 0.34), to = V().copy(h).addScaledVector(p.front, lerp(0.36, 0.18, s((T - 0.25) / 1.25))); C.position.lerpVectors(c.p, to, s((T - 0.08) / 0.5)); const m = this._m ||= new THREE.Matrix4(), q = this._q ||= new THREE.Quaternion(); m.lookAt(C.position, _h.copy(h).setY(h.y - lerp(0.02, -0.004, s((T - 0.6) / 0.8))), UP); q.setFromRotationMatrix(m); C.quaternion.copy(c.q).slerp(q, k); C.updateMatrixWorld(true); for (const v of G.player.smear || []) v.set(0, 0);
    // what light there is stands behind him
    const b = G.beams?.claim?.('eyes'), sd = p.rimS; if (b) { b.flicker = 0; b.aim([h.x + c.dx * 0.62 + c.dz * sd * -0.75, Math.min(2.45, h.y + 0.55), h.z + c.dz * 0.62 - c.dx * sd * -0.75], [h.x, h.y - 0.06, h.z], { angle: 0.8, color: 0xd8e6ee, power: 9, distance: 7, decay: 1.3, penumbra: 0.8 }); b.set(this.how === 2 && T > 0.85 ? 0 : 1, this.how === 2 && T > 0.85 ? 30 : 12); if (this.how === 2 && T > 0.85) p.rim = 0; } if (T > 0.8 && !this.breath) { this.breath = true; this.sound('eyes_many', { gain: 1.6 }); }
    { const g = T > 0.42 && T < 0.60 ? 1 : T > 0.60 && T < 1.25 ? 0.22 : T >= 1.25 ? 0.9 : 0; G.fx.glitch = g * (calm ? 0.3 : 1); G.fx.static = T > 0.42 && T < 0.56 ? (calm ? 0.15 : 0.5) : 0; }
    this.ownFx = true; G.fx.shake = calm ? 0 : T < 0.3 ? 0.35 : 0; G.fx.dread = 0.6 * s(T / 0.8);
  }

  // ---------- every frame ----------
  update(dt, t, G) {
    super.update(dt, t, G); if (!this.active) { if (this.act) this.doAct(dt, G); return; } if (!this.slots) this.makeSlots(); this.breath = this.state === 'grab' ? this.breath : false; this.torch(dt); if (this.state === 'grab') return this.doGrab(dt, t, G); const A = G.audio, set = (n, v) => A?.set?.(n, v);
    if (this.facing) { this.doFace(dt, t, G); const k = this.tense || 0; this.ownFx = true; G.fx.dread = 0.55 * k; G.fx.breath = 0.5 * k; set('o_fear', k * 0.9); set('eyes_type', 0); const q = this.killer || this.tall; Object.assign(this.pos, { x: q.x, z: q.z }); this.head.copy(q.head); return; }
    if ((this.settleT -= dt) <= 0) { this.settleT = 0.4; this.settle(this.nowT); this.nowT = false; if ((this.freeT = (this.freeT || 0) - 1) <= 0) { this.freeT = 6; this.free(); } } if (this.act) this.doAct(dt, G); this.watch(dt, G); this.crowd(dt, G); if (!this.guest) this.doTall(dt, t, G); if (this.state === 'grab') return;
    const p = this.tall, d = p.on && this.mode !== 'home' ? hyp(p.x - G.player.pos.x, p.z - G.player.pos.z) : 99; Object.assign(this.pos, { x: p.x, z: p.z }); this.yaw = p.yaw; this.head.copy(p.head); this.unseen = !p.on || !!p.slot;
    this.typeK = damp(this.typeK, this.silent > 0 ? 0 : clamp(this.near * (this.level >= 3 ? 0.45 : 0.8)), this.silent > 0 ? 30 : 0.9, dt); set('eyes_type', this.typeK); const pl = G.player.pos; set('eyes_murmur', !this.guest && this.level >= 2 && this.silent <= 0 && pl.x > 14 && pl.z < 8 && this.slots.some(s => s.tag === 'meeting' && s.by) ? clamp(1.3 - hyp(pl.x - 23.8, pl.z - 3.5) / 9) : 0);
    if (this.guest) return; const fear = clamp(Math.max(this.mode === 'come' && this.gazeT < 0.4 ? 1.15 - d / 11 : 0, this.mode === 'loom' ? 0.75 : 0, this.mode === 'walk' ? 0.55 - d / 14 : 0, this.gazeOn && this.state === 'hunt' ? this.gazeOn.g * 0.45 : 0)); this.fearK = damp(this.fearK || 0, fear, fear > (this.fearK || 0) ? 4 : 1.2, dt); set('o_fear', this.fearK); if (this.fearK > 0.01 || this.ownFx) { this.ownFx = this.fearK > 0.01; G.fx.dread = this.ownFx ? this.fearK * 0.6 : 0; G.fx.breath = this.ownFx && this.mode === 'loom' ? 0.45 : 0; }
  }
}
const UP = V(0, 1, 0), AZ = V(0, 0, 1), _h = V(), _r = new THREE.Quaternion();
