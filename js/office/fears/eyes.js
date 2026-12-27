// Being looked at. Colleagues sit and stand about where nobody was, dressed for work, turned away. Their faces are almost right.
// Rule: do not look them in the face. A face in the middle of the picture (seen, lit, turned towards you) for a second: the typing on the whole floor stops, the head comes round, the chair, they rise, and the tall one in the grey suit comes. He walks only
// while a face is being looked at. Look at the carpet and he stops where he is. In a hunt he also makes his round by himself: steps, a grey shape at the edge of the picture, he bends down to see your face, and goes on if he does not get to see it.
// The last corridor: they stand in the way with their backs to you, turn round one row after another, and whoever is not looked at comes nearer. Look each of them in the eyes until they blink and turn to the wall. He is the last.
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
const STANDS = [[4.9, 13.1, 0], [15.6, 11.85, PI], [20.6, 13.08, 0], [9.4, 11.86, PI], [16.7, 0.5, PI / 2], [0.5, 5.5, -PI / 2], [16.6, 10.9, 0.6], [25.5, 14.1, PI / 2], [19.95, 18.4, -2.2], [5.5, 18.5, 0.8], [9.98, 18.5, -0.7], [15.95, 18.5, -0.6], [25.5, 0.55, 2.4], [17.6, 10.95, -0.7], [9.2, 18.5, 0.6]];
// what they work on: a table, nearly all of it empty
let page = null; const sheet = () => { if (page) return page; const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#c9d3d6'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#5f7f8c'; g.fillRect(0, 0, 256, 11); g.fillStyle = '#9fadb1'; for (let x = 0; x < 256; x += 32) g.fillRect(x, 11, 1, 149); for (let y = 11; y < 160; y += 9) g.fillRect(0, y, 256, 1); g.fillStyle = '#3c4a50'; for (let i = 0; i < 26; i++) g.fillRect(5 + (i % 3) * 32, 15 + Math.floor(i / 3) * 9, 8 + i * 7 % 15, 3); page = new THREE.CanvasTexture(c); page.colorSpace = THREE.SRGBColorSpace; return page; };
const ROWS = [[[31.0, 0]], [[33.4, -1], [33.6, 1]], [[35.9, 1], [36.0, -1]], [[38.3, -1], [38.2, 1]], [[40.2, 0]]], MIDZ = 16.1;

export class Eyes extends Fear {
  static load(out) { return load(out); }
  constructor(scene, assets, world) {
    super(scene, assets, world, INFO); this.kit = new Kit(assets.office.eyes); this.people = Array.from({ length: COUNT }, (_, i) => new Person(this.kit, i)); this.tall = this.people[0]; for (const p of this.people) { this.group.add(p.group); p.box = world.solid({ x0: 0, x1: 0.1, z0: 0, z1: 0.1, y0: 0, y1: 1.3, sight: false, light: true, on: false, tag: 'colleague', m: 'fabric' }); p.stepped = (x, z) => this.stepped(p, x, z); }
    this.slots = null; this.lent = new Map(); this.lit = new Map(); this.init();
  }
  init() { Object.assign(this, { mode: 'home', T: 0, wait: 0, gazeOn: null, gazeT: 9, rouse: 0, rouses: 0, silent: 0, settleT: 0, way: null, wayT: 0, tick: 0, lone: null, row: -1, rows: null, killer: null, gt: 0, cam: null, act: null, many: false, sel: null, selT: 0, met: 0, typeK: 0, unseen: true, ownFx: false, hurtT: 0, filled: false, followed: 0, stall: 0, omens: 0, told: false, lent14: undefined }); }
  sound(n, o) { return this.world.G?.audio?.play(n, o); }

  // ---------- where they may be ----------
  makeSlots() {
    const W = this.world, S = this.slots = [], C = W.chairs || [], seat = (c, o) => S.push({ seat: true, x: c.x, z: c.z, yaw: c.yaw, c, h: c.seat || 0.49, ...o });
    for (const d of P.DESKS) { const c = C[d.n]; seat(c || { x: d.seat.x, z: d.seat.z, yaw: 0 }, { x: d.seat.x, z: d.seat.z, yaw: d.face ? 0 : PI, desk: d.n, island: d.island, room: 'office', c }); }
    const at = C.at || {}; for (const [k, l] of Object.entries(at)) for (const i of [l].flat()) { const c = typeof i === 'number' ? C[i] : i; if (c && k !== 'visit') seat(c, { room: k === 'hr' ? 'hr' : P.roomAt(c.x, c.z)?.id, tag: k }); }
    for (const [x, z, yaw] of STANDS) if (W.canStand(x, z) || W.standNear(x, z, 0.5)) S.push({ x, z, yaw, room: P.roomAt(x, z)?.id }); for (const s of S) s.by = null; return S;
  }
  // could any of it be seen from here, lit or not?
  vis(x, z, h = 1.2) {
    const G = this.G, C = G.camera, e = C.position, m = C.matrixWorld.elements, dx = x - e.x, dz = z - e.z, l = hyp(dx, dz); if (l < 1.5) return true; const f = -(dx * m[8] + dz * m[10] + (0.9 - e.y) * m[9]); if (f < 0.05) return false; const t = Math.tan(C.fov * PI / 360) * C.aspect; if (Math.abs(dx * m[0] + dz * m[2]) > f * t * 1.12 + 0.5) return false;
    const n = [-dz / l * 0.25, dx / l * 0.25]; for (const [k, y] of [[0, h], [1, h - 0.2], [-1, h - 0.2], [0, 0.5]]) if (!this.world.blocked(e.x, e.y, e.z, x + n[0] * k, y, z + n[1] * k, 'sight')) return true; return false;
  }
  box(p, on = true) { const b = p.box; if (on) { const r = p.slot?.seat ? 0.25 : 0.21; this.world.shift(b, { x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r, y1: p.sit ? 1.25 : 1.6 }); } if (b.on !== on) { b.on = on; this.world.navOld = true; } }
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
  // Nobody is ever seen to arrive.
  settle(now) {
    const L = this.wanted(), G = this.G, p = G.player.pos, busy = this.state === 'hunt' || this.facing, tallFree = !busy && this.mode === 'home', far = s => hyp(s.x - p.x, s.z - p.z), ok = s => now ? far(s) > 2.6 : far(s) > (s.room === 'office' ? 2.4 : 1.8) && !this.vis(s.x, s.z); if (this.facing) return;
    if (this.level === 1 && !this.guest) { if (tallFree && this.lone && !this.lone.by && ok(this.lone) && (!this.tall.on || !this.vis(this.tall.x, this.tall.z))) this.seat(this.tall, this.lone, rnd(-0.1, 0.1)); return; }
    if (this.guest) for (const q of this.people) if (q.slot && !q.up && !L.includes(q.slot) && !this.vis(q.x, q.z)) this.gone(q);
    let free = this.people.filter(q => q !== this.tall && !q.slot), n = now ? 99 : 2; for (const s of L) { if (s.by || !ok(s) || n <= 0) continue; let q = free.shift(); if (!q) { const l = this.people.filter(a => a !== this.tall && a.slot && !L.includes(a.slot) && !this.vis(a.x, a.z)); q = l.sort((a, b) => far(b.slot) - far(a.slot))[0]; if (!q || far(q.slot) < far(s) + 1.5) continue; } if (!s.seat && Math.random() < 0.5 && s.room === 'corridor') { /* stands and looks at the wall */ } this.seat(q, s, s.seat ? rnd(-0.12, 0.12) : 0); n--; }
    if (tallFree && !this.guest && this.level >= 2 && (!this.tall.slot || far(this.tall.slot) < 4)) { const s = this.slots.filter(a => !a.by && a.desk !== P.MINE && far(a) > 6 && far(a) < 15 && !this.vis(a.x, a.z)).sort((a, b) => far(a) - far(b))[0]; if (s && (!this.tall.on || !this.vis(this.tall.x, this.tall.z))) this.seat(this.tall, s); }
  }

  // ---------- called by the story ----------
  start() { this.clean(); this.init(); super.start(); this.guest = 0; }
  stage(n, now = false) { super.stage(n, now); this.settleT = now ? 0 : 1.5; this.nowT = now; if (n >= 2) for (const p of this.people) if (p.slot) this.screen(p.slot, true); if (now && this.G?.camera) { this.settle(true); this.nowT = false; } if (n === 3) this.many = false; }
  hunt(p = 0.4) { if (this.state === 'grab' || this.facing) return; const was = this.state; super.hunt(p); if (was !== 'hunt') { this.mode = 'wait'; this.wait = lerp(4.5, 1.5, p); this.rouses = 0; this.up = false; } }
  calm() { if (this.state !== 'hunt') return; this.state = 'quiet'; if (this.tall.on && this.mode !== 'home') { this.mode = 'off'; this.T = 0; this.way = null; this.goal = null; } else this.mode = 'home'; }
  hear(pos, loud) { if (this.state === 'hunt' && this.mode === 'wait' && loud > 0.35) this.wait -= loud * 0.25; }
  // A few who sit about and look at their work. Look one in the face, and the typing stops, a chair turns, somebody stands up: and the other one has heard it
  second(k) { if (!(k > 0)) return this.reset(); if (this.active && !this.guest) return; if (!this.guest) { this.clean(); this.init(); this.settleT = 1; } super.second(k); this.state = 'guest'; }
  reset() { this.clean(); this.init(); super.reset(); }
  clean() {
    const G = this.G; if (this.act?.fx && G) G.fx.glitch = 0; for (const p of this.people) { this.leave(p); p.clear(); p.g = p.up = 0; p.gazeAt = p.shift = null; p.hold = null; } for (const [m, l] of this.lit) { m.on(l.was); m.show?.(null); l.s.lamp = 0; } this.lit.clear(); for (const [c, a] of this.lent) c.move(...a); this.lent.clear(); if (this.ownFx) this.noFx(); if (G) { for (const l of ['eyes_type', 'eyes_murmur', 'o_fear']) G.audio?.set?.(l, 0); G.beams?.free?.('eyes'); } if (this.exitLamps) { this.exitLamps = false; this.world.light('exit', 0, { rate: 99 }); }
  }
  noFx() { const f = this.G.fx; f.dread = f.breath = f.shake = 0; this.ownFx = false; }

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
      if (!p.on || p === this.tall && this.mode !== 'home') continue; const d = hyp(p.x - pl.x, p.z - pl.z), s = p.slot, x = Math.sin(p.yaw) * (pl.x - p.x) + Math.cos(p.yaw) * (pl.z - p.z), aware = p.g > 0.2 || p.aware > G.t; if (p.sit) near += clamp(1.4 - d / 9); if (p.sit && s?.c?.move && (Math.abs(s.c.yaw - s.yaw) > 0.01 || s.c.x !== s.x || s.c.z !== s.z)) s.c.move(s.x, s.z, s.yaw);      // the story turns empty chairs. This one is taken
      if (p.g > 0.2 && !(p.aware > G.t)) this.sound('eyes_turn', { pos: p.head, gain: 1.1 }); if (p.g > 0.2) p.aware = G.t + 2.6;
      // from the third thing on they all look up as you go by
      const pass = (L >= 3 || this.guest && d < 2.4) && d < (p.up ? 9 : 4.4) && !aware; if (pass && !p.passed) { p.passed = true; p.lag = G.t + rnd(0.15, 0.9); if (!this.many && L >= 3) { this.many = true; this.sound('eyes_many', { gain: 0.9 }); } else if (Math.random() < 0.45) this.sound('eyes_turn', { pos: p.head, gain: 0.6, rate: rnd(0.9, 1.1) }); } if (!pass && d > 6) p.passed = false;
      const turn = aware || pass && G.t > p.lag; p.look = turn ? eye : null; p.follow = aware ? 4.5 : 2.0; p.turn = aware ? 2.15 : 1.9; p.stare = aware ? 0.35 + p.g * 0.5 : pass ? 0.3 : 0.15; p.glow = p.sit && s?.lamp || 0; p.typing = p.sit && !turn && this.silent <= 0 && s?.desk !== undefined ? 1 : 0;
      if ((hunt || this.guest) && p.g >= 0.62 && !p.creak && p.sit) { p.creak = true; this.sound('eyes_chair', { pos: p.head, gain: 1.1 }); } if (p.g < 0.2) p.creak = false;
      if ((hunt || this.guest) && p.g >= 1) { if (!p.up) { p.up = 1; p.upT = 0; } if (this.guest && this.hurtT < G.t) { this.hurtT = G.t + 8; p.g = 0.4; this.hurt(); } }
      if (p.up) { p.upT += dt; if (p.slot?.seat) { if (p.sit) { p.sit = 0; this.sound('eyes_stand', { pos: p.head, gain: 1.2 }); this.box(p, true); } if (s.c?.move && p.cur.sit > 0.02) { const q = 0.42 * (1 - p.cur.sit); s.c.move(s.x - Math.sin(s.yaw) * q, s.z - Math.cos(s.yaw) * q, s.yaw); } } else if (p.cur.hy && Math.abs(p.cur.hy) > 0.3 && d < 9) p.yaw += clamp(diff(this.yawTo(p, pl), p.yaw), -dt * 1.2, dt * 1.2); if (p.upT > 7 && p.g < 0.1 && !this.vis(p.x, p.z)) { p.up = 0; if (this.guest) { this.sel = this.sel?.filter(q => q !== s); this.gone(p); continue; } if (s) this.seat(p, s); } }
      p.catch = this.shine(p, d); p.update(dt, d);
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
    const p = this.tall, s = p.slot; if (!p.on || !s) return; const q = this.world.standNear(s.x, s.z, 1.3); this.sound('eyes_stand', { pos: V(s.x, 0.9, s.z), gain: 1.6 }); const seen = this.vis(p.x, p.z), yaw = p.yaw; if (s.c?.move) { const bx = s.x - Math.sin(s.yaw) * 0.5, bz = s.z - Math.cos(s.yaw) * 0.5; const l = this.lent.get(s.c); s.by = null; this.screen(s, false); p.slot = null; s.c.move(bx, bz, s.yaw + 0.7); if (l) this.lent.set(s.c, l); this.box(p, false); } else this.leave(p); p.sit = 0; p.on = true; p.away = 0; p.headDown = 0; p.yaw = yaw; this.out = q; if (!seen) { p.cur.sit = 0; if (q) { p.x = q.x; p.z = q.z; } }
  }
  doTall(dt, t, G) {
    const p = this.tall, pl = G.player.pos, eye = G.player.eye, k = this.pressure, hunt = this.state === 'hunt', d = p.on ? hyp(p.x - pl.x, p.z - pl.z) : 99; this.T += dt; if (this.mode === 'home') { if (this.filled) this.fill(null); if (p.on && p.g >= 1 && hunt) this.mode = 'come'; return; }
    const to = m => { this.mode = m; this.T = 0; this.way = null; this.goal = null; }, looked = this.gazeT < 0.22 && this.rouse > 0.9; p.look = eye; p.gazeAt = null; p.turn = 1.5; p.follow = 3; p.bow = 0; p.reach = 0; p.stare = 0.25 + this.rouse * 0.5; let v = 0;
    if (hunt && this.rouse >= 1 && !['come'].includes(this.mode)) { // somebody has been looked in the face for too long
      if (!p.on || d > 13 && !this.vis(p.x, p.z)) { const q = this.hidden(5.5, 9); if (q) { this.leave(p); p.clear(); p.put(q.x, q.z, this.yawTo(q, pl)); p.snap(); } else if (!p.on) return; } if (p.slot) this.rise(); this.rouses++; to('come'); this.stall = 0; this.sound('eyes_stand', { pos: p.head, gain: 1.3 }); }
    if (!p.on && this.mode !== 'wait') { to(hunt ? 'wait' : 'home'); return; }
    if (this.mode === 'come') {
      if (p.sit === 0 && p.cur.sit > 0.05) { v = 0; if (this.out) { p.x = damp(p.x, this.out.x, 3, dt); p.z = damp(p.z, this.out.z, 3, dt); } p.stride(dt, 0); } else if (looked) { this.stall = 0; this.wayT = Math.min(this.wayT, 0.35); this.go(p, pl.x, pl.z, lerp(1.55, 2.5, k) * (1 + 0.12 * Math.min(4, this.rouses)), dt, 0.7); if (this.noWay) this.atDoor(p, pl, dt); p.reach = d < 1.9 ? clamp((1.9 - d) / 0.8) * 0.75 : 0; p.hold = eye; p.stare = 0.9; if (d < 0.98 && !this.world.blocked(p.x, 1.4, p.z, pl.x, 1.4, pl.z, 'solid')) { this.killer = p; return this.catch(); } }
      else { p.stride(dt, 0); this.stall += dt; p.yaw += clamp(diff(this.yawTo(p, pl), p.yaw), -1.2 * dt, 1.2 * dt); if (this.stall > lerp(3.6, 2.2, k)) to(d < 3 ? 'loom' : 'walk'); }
    } else if (this.mode === 'wait') { p.stride(dt, 0); if (p.on && p.slot && !this.up && this.wait < 1.2) { this.up = true; this.rise(); } if ((this.wait -= dt) <= 0) { // his round begins somewhere you do not see
        if (!hunt) return to(p.on ? 'off' : 'home'); if (p.slot) this.rise(); if (!p.on || d > 11 && !this.vis(p.x, p.z)) { const q = this.hidden(7, 11); if (!q) { this.wait = 1.5; return this.behindDoor(pl); } if (!p.on || !this.up) this.sound('eyes_stand', { pos: V(q.x, 1, q.z), gain: 1.4 }); this.leave(p); p.clear(); p.put(q.x, q.z, this.yawTo(q, pl)); p.snap(); } to('walk'); this.followed = 0; } }
    else if (this.mode === 'walk') {
      if (!this.goal || this.T - this.goalT > 0.8) { this.goalT = this.T; const f = G.player.look?.yaw ?? G.player.yaw; this.side ||= Math.random() < 0.5 ? 1 : -1; let g = null; for (const [s, a, r] of [[this.side, 0.85, 1.05], [-this.side, 0.85, 1.05], [this.side, 1.5, 1.0], [-this.side, 1.5, 1.0], [1, 0.3, 1.2], [1, PI, 1.0]]) { const y = f + s * a, x = pl.x - Math.sin(y) * r, z = pl.z - Math.cos(y) * r; if (this.world.canStand(x, z) && !this.world.blocked(pl.x, 1.2, pl.z, x, 1.2, z, 'solid')) { g = { x, z }; break; } } this.goal = g || { x: pl.x, z: pl.z }; this.wayT = 0; }
      const there = this.go(p, this.goal.x, this.goal.z, lerp(0.95, 1.45, k) * (d > 7 ? 1.25 : 1), dt, 0.25); if (this.noWay) return this.atDoor(p, pl, dt); if (there && d < 1.9 || d < 0.85) { to('loom'); this.sound('eyes_turn', { pos: p.head, gain: 0.8, rate: 0.85 }); } if (this.T > 26) to('off');
    } else if (this.mode === 'loom') { // he only wants to see who it is
      p.stride(dt, 0); p.yaw += clamp(diff(this.yawTo(p, pl), p.yaw), -2.2 * dt, 2.2 * dt); p.bow = ss(0.2, 1.8, this.T) * clamp(1.25 - d * 0.18); p.stare = 0.6; p.follow = 5; p.gazeAt = eye; this.met = Math.max(this.met, 1);
      if (d > 2.3 && this.T > 0.8) { if (this.followed++ < lerp(1, 3, k)) to('walk'); else to('off'); } else if (this.T > lerp(3.6, 5.6, k)) { to('off'); this.sound('eyes_turn', { pos: p.head, gain: 0.5 }); }
      if (p.g > (hunt ? 0.55 : 9) && d < 1.7) { this.killer = p; return this.catch(); }
    } else if (this.mode === 'off') { // he goes on
      if (!this.goal) { let b = null, bk = -99; for (const s of this.slots) { const l = hyp(s.x - pl.x, s.z - pl.z), a = hyp(s.x - p.x, s.z - p.z), kk = Math.min(l, 9) - a * 0.35 + rnd(0, 2) - (l < 4 ? 9 : 0); if (kk > bk) { const q = this.world.standNear(s.x, s.z, 1); if (q) { bk = kk; b = q; } } } this.goal = b || { x: p.x, z: p.z }; } p.look = this.T < 1.2 ? eye : null; const there = this.go(p, this.goal.x, this.goal.z, 1.15, dt, 0.3); if (there || this.T > 14 || this.T > 3 && !this.vis(p.x, p.z, 1.7) && d > 5) { if (!this.vis(p.x, p.z, 1.7) && d > 3) { this.gone(p); to(hunt ? 'wait' : 'home'); this.wait = lerp(9, 3.5, k); } else if (there) { p.stride(dt, 0); if (hunt && this.T > 9) to('walk'); } } }
    if (p.on && !p.slot && this.mode !== 'come') { const dx = p.x - pl.x, dz = p.z - pl.z, l = hyp(dx, dz) || 0.01, near = 0.66; if (l < near) { const q = this._p ||= { x: 0, y: 0, z: 0 }; q.x = p.x; q.z = p.z; this.world.move(q, dx / l * (near - l), dz / l * (near - l), 0.2); p.x = q.x; p.z = q.z; p.dirty = true; } }      // walk at him and he makes room, politely
    p.catch = this.shine(p, d); p.update(dt, d); this.unseen = !p.on; this.fill(p, p.on && !p.slot && G.player.torchOn ? clamp((2.6 - d) / 1.2) * 0.8 : 0, dt);
  }
  // a shut door between you: he tries the handle, stands on the sill, looks in, and goes
  doorOf(pl) { const W = this.world, r = P.roomAt(pl.x, pl.z); let b = null, bd = 99; for (const d of Object.values(W.doors)) { if (d.kind !== 'door' || d.hidden || d.locked || d.k > 0.4 || ['last', 'out'].includes(d.id)) continue; const near = r && d.x > r.x0 - 0.2 && d.x < r.x1 + 0.2 && d.z > r.z0 - 0.2 && d.z < r.z1 + 0.2, l = hyp(d.x - pl.x, d.z - pl.z); if (near && l < bd) { bd = l; b = d; } } return b; }
  behindDoor(pl) { const d = this.doorOf(pl); if (!d) return; const s = d.axis === 'x' ? Math.sign(d.z - pl.z) : Math.sign(d.x - pl.x), x = d.x + (d.axis === 'x' ? 0 : s * 0.75), z = d.z + (d.axis === 'x' ? s * 0.75 : 0); if (!this.world.standNear(x, z, 0.5)) return; const p = this.tall; this.leave(p); p.clear(); p.put(x, z, this.yawTo({ x, z }, d)); p.snap(); this.mode = 'walk'; this.T = 0; this.way = null; this.goal = null; this.sound('step_lino', { pos: { x, y: 0, z }, gain: 1.4 }); }
  atDoor(p, pl, dt) { const d = this.doorOf(pl); p.stride(dt, 0); if (!d) { if (this.T > 3) { this.mode = 'off'; this.T = 0; this.goal = null; } return p.update(dt, 5); } if (hyp(d.x - p.x, d.z - p.z) > 1.4) { const s = d.axis === 'x' ? Math.sign(p.z - d.z) || 1 : Math.sign(p.x - d.x) || 1, x = d.x + (d.axis === 'x' ? 0 : s * 0.7), z = d.z + (d.axis === 'x' ? s * 0.7 : 0); this.way = null; this.go(p, x, z, 1.1, dt); if (this.noWay && this.T > 2) this.behindDoor(pl); } else if (!this.handle || this.handle < this.G.t - 6) { this.handle = this.G.t; this.sound('door_handle', { pos: V(d.x, 1, d.z), gain: 1.5 }); } else if (this.G.t - this.handle > 1.9) { d.set(1, 0.7); this.sound('door_office_open', { pos: V(d.x, 1, d.z), gain: 1.2, rate: 0.85 }); this.handle = this.G.t - 7; this.way = null; } p.update(dt, 3); }

  // A face that is near is half seen: a weak light from beside and behind it draws one edge, and your torch, which is too low for it, is only in the eyes
  fill(p, k, dt) {
    const G = this.G, B = G.beams; if (!p || !(k > 0.01)) { if (this.filled) { this.filled = false; B?.free?.('eyes'); } return; } const b = B?.claim?.('eyes'); if (!b) return; if (this.filled !== p) { this.filled = p; this.from = this.world.blocked(p.head.x, 1.6, p.head.z, p.head.x + (p.head.z - G.camera.position.z), 1.6, p.head.z - (p.head.x - G.camera.position.x), 'sight') ? -1 : 1; } const c = G.camera.position, h = p.head, l = hyp(h.x - c.x, h.z - c.z) || 1, dx = (h.x - c.x) / l, dz = (h.z - c.z) / l, s = this.from; b.flicker = 0;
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
    // a guest in somebody else's night
    p.look = a.t > 1.5 ? G.player.eye : null; p.follow = 1.6; p.turn = 2; if (a.t > 1.5 && !a.s) { a.s = true; this.sound('eyes_turn', { pos: p.head, gain: 1 }); } p.update(dt, d); const end = a.t > a.len; if (a.t < 0.16 || end) { G.fx.glitch = Math.max(G.fx.glitch, G.settings.calm ? 0.25 : 0.7); a.fx = true; } else if (a.fx) { a.fx = false; G.fx.glitch = 0; } if (a.t > a.len + 0.14) { G.fx.glitch = 0; this.gone(p); this.act = null; this.group.visible = this.active; }
  }
  cameo(k = 0.5) {
    if (this.active || this.act) return false; const G = this.G, S = this.slots || this.makeSlots(), pl = G.player.pos, f = this._f ||= V(); G.camera.getWorldDirection(f); let best = null, top = -9; for (const s of S) { if (s.desk === P.MINE) continue; const dx = s.x - pl.x, dz = s.z - pl.z, d = hyp(dx, dz); if (d < 3.8 || d > 12 || !this.vis(s.x, s.z)) continue; const c = (dx * f.x + dz * f.z) / d, b = (Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz) / d, q = c * 2 + b - Math.abs(d - 6) * 0.15; if (c > 0.75 && q > top) { top = q; best = s; } } if (!best) return false;
    const p = this.people[1 + Math.floor(Math.random() * 6)]; this.group.visible = true; this.seat(p, best); this.act = { k: 'cameo', p, t: 0, len: lerp(3.6, 5.6, k) }; return true;
  }

  // ---------- the last corridor ----------
  face() {
    const G = this.G; if (this.act?.p) this.gone(this.act.p); this.act = null; for (const p of this.people) this.gone(p); super.face(); this.mode = 'home'; this.exitLamps = true; let i = 1; const order = [7, 2, 5, 4, 9, 6, 3];
    this.rows = ROWS.map((r, n) => r.map(([x, s]) => { const p = r.length === 1 && n ? this.tall : this.people[order[(i++ - 1) % order.length]]; p.put(x, MIDZ + s * 0.37, PI / 2 + s * 0.04); p.q = p.held = p.up = 0; p.side = s || (n ? 0 : 1); p.done = 0; p.turned = false; p.headDown = 0.12; p.home = x; p.snap(); this.box(p, true); return p; })); this.row = -1; this.rowT = 0; this.behindT = 0; this.world.light('exit', 0, { rate: 5 }); this.panel(0, 0.7); this.sound('eyes_many', { pos: V(33, 1.5, MIDZ), gain: 0.5 });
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
        if (!p.turned) { if (this.rowT > p.lag) { p.turned = true; this.sound('eyes_turn', { pos: p.head, gain: 1.5 }); } } else {
          const a = diff(this.yawTo(p, pl), p.yaw); p.yaw += clamp(a, -2.6 * dt, 2.6 * dt); p.look = eye; p.headDown = 0; const ready = this.rowT > p.lag + 1.5, me = p === held;
          if (me) { p.q = Math.min(1, p.q + dt / G1 * (Math.abs(a) < 0.5 ? 1 : 0)); p.held = 0; } else { p.q = Math.max(0, p.q - dt * 0.05); p.held = (p.held || 0) + dt; }
          const big = p === this.tall, free = this.rowT > p.lag + (big ? 1 : 2.4); p.stare = 0.25 + p.q * (big ? 1.05 : 0.8); p.tremble = me ? ss(0.45, 1, p.q) * 1.0 : 0; p.tear = ss(0.35, 0.95, p.q); p.pupil = lerp(0.12, 0.20, p.q); if (p.q > 0.8 && me) p.shift = [Math.sin(t * 9) * 0.10 * (p.q - 0.8) * 5, 0]; else p.shift = null; tense = Math.max(tense, p.q, me ? 0.2 : clamp(1.6 - d * 0.5));
          if (ready) { if (big) { const near = 0.66; v = d > near ? me ? 0.55 : 1.5 : 0; p.bow = clamp((1.5 - d) * 0.9) * 0.55; } else if (!me) v = free ? held ? 0.32 : 1.25 : 0; }
          const stop = big ? 0.64 : 0.60; if (v > 0 && d > stop) { p.stride(dt, v); const l = Math.min(d - stop, p.pace * dt); p.x += (pl.x - p.x) / d * l; p.z = clamp(p.z + (pl.z - p.z) / d * l * 0.6, 15.5, 16.7); } else p.stride(dt, 0);
          p.reach = !me && d < 1.3 && ready ? 0.8 : 0; p.hold = eye; if (!me && ready && d < 0.92 && p.held > (big ? 0.75 : this.row ? 0.45 : 3.2) && (big || this.gazeT > 0.35)) { this.killer = p; for (const q of this.people) if (q !== p) q.reach = 0; return this.catch(); }
          if (p.q >= 1) { p.done = 1; p.dT = 0; p.shift = null; p.reach = 0; this.sound('eyes_turn', { pos: p.head, gain: 0.9, rate: 0.8 }); if (big) G.audio?.hush?.(2.5); }
          this.box(p, true);
        }
      } else if (p.done >= 1) { // the first blink. Then the wall
        p.dT += dt; const T = p.dT, s = p.side || (p.z < MIDZ ? -1 : 1), wz = MIDZ + s * 0.62; p.stare = 0; p.reach = 0; p.tear = Math.max(0, p.tear - dt * 0.1); p.blink = T < 0.45 ? 1 : T > 0.9 && T < 1.15 ? 1 : 0; p.bow = 0; p.headDown = T > 0.4 ? 0.25 : 0; p.away = 0; if (T < 1.3) { p.shift = T > 0.4 ? [s * 0.5, -0.2] : null; if (T < 0.4) p.look = eye; p.away = T > 0.5 ? clamp(diff(s > 0 ? 0 : PI, p.yaw), -1.1, 1.1) : 0; p.stride(dt, 0); } else { p.shift = null; const a = diff(s > 0 ? 0 : PI, p.yaw); p.yaw += clamp(a, -1.6 * dt, 1.6 * dt); p.away = clamp(a, -1, 1); const dz = wz - p.z; if (Math.abs(dz) > 0.01) { p.z += clamp(dz, -0.55 * dt, 0.55 * dt); p.stride(dt, 0.35); } else p.stride(dt, 0); if (this.look2 > 0 && this.faced < 1) { p.look = eye; p.turn = 2.3; p.away = 0; p.follow = 2.2; p.stare = 0.4; } }
        this.box(p, true); p.dirty = true;
      } else if (ri > this.row) { p.stride(dt, 0); p.away = 0; }
      sum += p.done >= 1 ? 1 : p.q * 0.9; p.catch = Math.max(0.35, this.shine(p, d)); p.update(dt, d);
    }));
    if (this.state === 'grab') return; if (this.look2 > 0) this.look2 -= dt; this.faced = R.every(r => r.every(p => p.done >= 1)) ? 1 : Math.min(0.99, sum / n); if (this.faced >= 1 && !this.over) { this.over = true; this.look2 = 0; this.G.audio?.hush?.(3); for (let i = 0; i < 5; i++) this.panel(i, 0.75); } this.tense = damp(this.tense || 0, this.faced >= 1 ? 0 : tense, 3, dt);
    { const q = held || left[0], d = q ? hyp(q.x - pl.x, q.z - pl.z) : 9; this.fill(q, q ? clamp((3 - d) / 1.4) * (q === this.tall ? 0.75 : 0.6) : 0, dt); }
  }
  next(i) { this.row = i; this.rowT = 0; const r = this.rows[i]; r.forEach((p, k) => { p.lag = 0.5 + k * 0.7; }); this.panel(i, i === 2 ? 0 : 0.35, { flicker: i === 1 ? 0.35 : 0 }); this.panel(Math.min(4, i + 1), i === 2 ? 0.35 : 0.8, { flicker: i === 2 ? 0.5 : 0 }); if (i > 1) this.panel(i - 1, 0); if (i === this.rows.length - 1) { this.look2 = 3.6; this.sound('eyes_many', { gain: 1.2 }); this.panel(3, 0); } }

  // ---------- it has you ----------
  catch() { if (this.state === 'grab' || this.facing && this.faced >= 1) return; this.killer ||= this.tall; this.gt = 0; super.catch(); }
  doGrab(dt, t, G) {
    const p = this.killer, C = G.camera, pl = G.player.pos, T = this.gt += dt, calm = G.settings.calm; if (!this.cam) { // he is before you, wherever he was
      const f = V(); C.getWorldDirection(f); let dx = p.x - pl.x, dz = p.z - pl.z, l = hyp(dx, dz); if (!p.on || l < 0.05 || l > 2.2) { dx = f.x; dz = f.z; l = hyp(dx, dz) || 1; } dx /= l; dz /= l; this.cam = { p: C.position.clone(), q: C.quaternion.clone(), dx, dz }; this.sound('o_gone', { gain: 1 }); G.audio?.hush?.(0.9); p.g = 0; this.leave(p); const x = pl.x + dx * 0.72, z = pl.z + dz * 0.72; if (!p.on) p.put(x, z, 0); p.sit = 0; p.cur.sit = 0; p.on = true; this.box(p, false);
      // the others have come to see
      const O = this.people.filter(q => q !== p).sort((a, b) => (b.on ? 1 : 0) - (a.on ? 1 : 0)); let k = 0; for (const [a, r] of [[0.42, 1.75], [-0.5, 1.6], [0.12, 2.3], [-0.2, 2.75], [0.62, 2.6]]) { const X = pl.x + (dx * Math.cos(a) - dz * Math.sin(a)) * r, Z = pl.z + (dz * Math.cos(a) + dx * Math.sin(a)) * r; if (!this.world.canStand(X, Z) || this.world.blocked(pl.x, 1.4, pl.z, X, 1.4, Z, 'solid')) continue; const q = O[k++]; this.leave(q); q.clear(); q.put(X, Z, Math.atan2(pl.x - X, pl.z - Z)); q.crowd = true; q.look = C.position.clone(); q.stare = 0.8; q.snap(); } }
    const c = this.cam, s = a => clamp(a) ** 2 * (3 - 2 * clamp(a)), x = pl.x + c.dx * 0.74, z = pl.z + c.dz * 0.74; p.x = damp(p.x, x, 14, dt); p.z = damp(p.z, z, 14, dt); p.yaw = Math.atan2(-c.dx, -c.dz); p.pace = 0; const eye = this._e ||= V(); eye.copy(c.p); p.look = p.gazeAt = p.hold = eye; p.away = 0; p.follow = 14; p.turn = 1; p.reach = ss(0.05, 0.5, T); const hgt = (c.p.y - 1.52) ; p.bow = clamp(0.42 - hgt * 0.9, 0.1, 1); p.stare = 0.4 + 1.25 * ss(0.45, 1.45, T); p.pupil = lerp(0.12, 0.40, ss(0.75, 1.5, T)); p.blink = 0; p.tremble = calm ? 0 : 0.35 * ss(0.9, 1.5, T); p.catch = 0.9; p.update(dt, 0.5); p.lod = 0; for (const q of this.people) if (q.crowd) { q.look = eye; q.stare = 1; q.update(dt, 2); }
    // your head is turned, and held, and pulled up to his
    const h = p.head, k = s(T / 0.34), to = V().copy(h).addScaledVector(p.front, lerp(0.50, 0.215, s((T - 0.25) / 1.25))); C.position.lerpVectors(c.p, to, s((T - 0.08) / 0.5)); const m = this._m ||= new THREE.Matrix4(), q = this._q ||= new THREE.Quaternion(); m.lookAt(C.position, _h.copy(h).setY(h.y - lerp(0.028, 0, s((T - 0.6) / 0.8))), UP); q.setFromRotationMatrix(m); const roll = calm ? 0.02 : 0.07; q.multiply(_r.setFromAxisAngle(AZ, Math.sin(T * 3.1) * roll * (1 - s((T - 0.5) / 0.6)))); C.quaternion.copy(c.q).slerp(q, k); C.updateMatrixWorld(true); for (const v of G.player.smear || []) v.set(0, 0);
    const b = G.beams?.claim?.('eyes'); if (b) { b.flicker = 0; b.aim([C.position.x + c.dz * 0.34, C.position.y - 0.20, C.position.z - c.dx * 0.34], [h.x, h.y - 0.02, h.z], { angle: 0.5, color: 0xfff0dc, power: 2.6, distance: 6, decay: 1.4, penumbra: 0.9 }); b.set(1, 9); } if (T > 0.8 && !this.breath) { this.breath = true; this.sound('eyes_many', { gain: 1.6 }); }
    this.ownFx = true; G.fx.shake = calm ? 0 : T < 0.3 ? 0.35 : 0.1; G.fx.dread = 0.9 * s(T / 0.8);
  }

  // ---------- every frame ----------
  update(dt, t, G) {
    super.update(dt, t, G); if (!this.active) { if (this.act) this.doAct(dt, G); return; } if (!this.slots) this.makeSlots(); this.breath = this.state === 'grab' ? this.breath : false; if (this.state === 'grab') return this.doGrab(dt, t, G); const A = G.audio, set = (n, v) => A?.set?.(n, v);
    if (this.facing) { this.doFace(dt, t, G); const k = this.tense || 0; this.ownFx = true; G.fx.dread = 0.55 * k; G.fx.breath = 0.5 * k; set('o_fear', k * 0.9); set('eyes_type', 0); const q = this.killer || this.tall; Object.assign(this.pos, { x: q.x, z: q.z }); this.head.copy(q.head); return; }
    if ((this.settleT -= dt) <= 0) { this.settleT = 0.4; this.settle(this.nowT); this.nowT = false; } if (this.act) this.doAct(dt, G); this.watch(dt, G); this.crowd(dt, G); if (!this.guest) this.doTall(dt, t, G); if (this.state === 'grab') return;
    const p = this.tall, d = p.on && this.mode !== 'home' ? hyp(p.x - G.player.pos.x, p.z - G.player.pos.z) : 99; Object.assign(this.pos, { x: p.x, z: p.z }); this.yaw = p.yaw; this.head.copy(p.head); this.unseen = !p.on || !!p.slot;
    this.typeK = damp(this.typeK, this.silent > 0 ? 0 : clamp(this.near * (this.level >= 3 ? 0.45 : 0.8)), this.silent > 0 ? 30 : 0.9, dt); set('eyes_type', this.typeK); const pl = G.player.pos; set('eyes_murmur', !this.guest && this.level >= 2 && this.silent <= 0 && pl.x > 14 && pl.z < 8 && this.slots.some(s => s.tag === 'meeting' && s.by) ? clamp(1.3 - hyp(pl.x - 23.8, pl.z - 3.5) / 9) : 0);
    if (this.guest) return; const fear = clamp(Math.max(this.mode === 'come' && this.gazeT < 0.4 ? 1.15 - d / 11 : 0, this.mode === 'loom' ? 0.75 : 0, this.mode === 'walk' ? 0.55 - d / 14 : 0, this.gazeOn && this.state === 'hunt' ? this.gazeOn.g * 0.45 : 0)); this.fearK = damp(this.fearK || 0, fear, fear > (this.fearK || 0) ? 4 : 1.2, dt); set('o_fear', this.fearK); if (this.fearK > 0.01 || this.ownFx) { this.ownFx = this.fearK > 0.01; G.fx.dread = this.ownFx ? this.fearK * 0.6 : 0; G.fx.breath = this.ownFx && this.mode === 'loom' ? 0.45 : 0; }
  }
}
const UP = V(0, 1, 0), AZ = V(0, 0, 1), _h = V(), _r = new THREE.Quaternion();
