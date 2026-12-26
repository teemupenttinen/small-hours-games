// The visitor's mind: patrols, listens, watches from doorways, investigates, remembers hiding places, hunts, pretends to leave, and leaves.
// It is never moved while it is in the house: when it is gone, it walked.
import * as THREE from 'three';
import { AlienBody, M, floorY } from './alien-body.js';
import { ROOMS, HIDES, CELLAR, WALLS, roomAt } from './layout.js';
const { V, clamp, lerp, smooth, damp } = M;
const UP = V(0, 1, 0), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const yawTo = (dx, dz) => Math.atan2(-dx, -dz), angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const lv = l => l === 's' ? 0 : l;

const EYE_RANGE = 8.5, LOSE_SIGHT = 3.5, HUNT_SPEED = 3.4, GRAB_DIST = 1.0, GRAB_TIME = 1.6;
// openings between ground floor rooms, for looking round before stepping through
const GAPS = WALLS.filter(w => !w.out).flatMap(w => w.open.filter(o => o.id !== 'dCellar').map(o => ({ ax: w.axis, at: w.at, c: o.c, w: o.w })));

export class Alien {
  constructor(scene, assets, id = 0) {
    this.id = id; this.body = new AlienBody(assets.alien, id + 1); scene.add(this.body.group);
    this.pos = { x: 0, y: 0, z: 0, level: 0 }; this.yaw = 0; this.seen = 0; this.head = this.body.head;
    this.searchTime = 55; this.canUseCellar = false; this.aggr = 0.3; this.onCatch = null;
    this.body.onStep = (p, k) => { if (this.active) this.G?.audio?.play('step_alien', { pos: p, gain: ['lurk', 'prowl'].includes(this.state) ? 0.25 : this.state === 'slip' ? 0.07 : 0.35 + k * 0.6 }); };
    this.despawn();
  }
  get active() { return this.state !== 'off'; }
  get grabbing() { return this.state === 'grab'; }
  get inside() { return this.active && !['lurk', 'prowl', 'breach', 'exit'].includes(this.state); }

  // ---------- commands ----------
  despawn() {
    this.body.setPose(null); this.body.pw.ceiling = 0; this.body.hang = 0;
    this.state = 'off'; this.body.group.visible = false; this.seen = 0; this.path = []; this.entry = null; this.t0 = 0; this.age = 0; this.queue = []; this.visited = {};
    this.lastSeen = null; this.sinceSeen = 99; this.sawHide = null; this.checked = {}; this.wasHidden = null; this.stuck = 0; this.wait = 0; this.hideFound = 0; this.body.hipY = null; this.body.relax(); this.body.want.twitch = 1; this.doorHold = null; this.leaving = false; this.yielded = 0;
    this.watchCd = rnd(3, 8); this.watches = 0; this.peekCd = rnd(2, 6); this.peekT = 0; this.feinted = false; this.patient = 0; this.probe = null; this.told = false;
  }
  setState(s) { this.state = s; this.t0 = 0; this.path = []; this.stuck = 0; this.goal = null; this.doorHold = null; this.body.relax(); if (this.body.pose) { if (this.body.pose.name === 'ceiling') this.snd('thud', 0.9, 0.9, V(this.pos.x, this.pos.y, this.pos.z)); this.body.setPose(null); } this.body.want.tense = s === 'hunt' ? 1 : 0; }
  place(x, z, level, yaw, y = floorY(x, z, level)) { Object.assign(this.pos, { x, y, z, level }); this.yaw = yaw; this.body.place(x, y, z, yaw, level); this.body.group.visible = true; }

  lurk(entry) {
    this.despawn(); this.entry = entry; const d = entry.def, c = entry.center, o = entry.outside; this.setState('lurk');
    this.inX = d.nx; this.inZ = d.nz; this.lurkSide = Math.random() < 0.5 ? 1 : -1; this.lurkIn = 0; this.lurkSound = rnd(1, 2);
    this.place(o.x - d.nx * 1.3 + this.lurkSide * d.nz * 0.8, o.z - d.nz * 1.3 + this.lurkSide * d.nx * 0.8, 0, yawTo(d.nx, d.nz), o.y ?? 0);
  }
  // Walks past a window outside, against the light. dir: which way. stops: it pauses in the middle and turns its head to the glass.
  prowl(entry, dir = 1, stops = false) {
    this.despawn(); this.entry = entry; const d = entry.def, half = d.w / 2 + 2.3; this.setState('prowl'); this.run = { s: -half, half, dir, stops, wait: stops ? rnd(2.2, 3.6) : 0 };
    const x = entry.center.x - d.nx * 0.95 - d.nz * dir * half, z = entry.center.z - d.nz * 0.95 + d.nx * dir * half; this.place(x, z, 0, yawTo(d.nz * dir, -d.nx * dir), entry.outside.y ?? 0);
  }
  doProwl(dt, p) {
    const R = this.run, B = this.body, W = B.want, P = this.pos, d = this.entry.def, c = this.entry.center, tx = d.nz * R.dir, tz = -d.nx * R.dir; let sp = 0.8;
    W.height = 0.97; W.lean = 0.36; W.twitch = 0.3; W.roll = 0; W.look = V(P.x + tx * 3, P.y + 1.5, P.z + tz * 3);
    if (R.wait > 0 && R.s > -0.12) { R.wait -= dt; sp = 0; W.lean = 0.16; W.twitch = 0; W.look = p?.eye || V(c.x + d.nx * 2, 1.4, c.z + d.nz * 2); this.turn(yawTo(tx * 0.45 + d.nx, tz * 0.45 + d.nz), dt, 1.1); } else this.turn(yawTo(tx, tz), dt, 2.4);
    R.s += sp * dt; P.x = c.x - d.nx * 0.95 + tx * R.s; P.z = c.z - d.nz * 0.95 + tz * R.s; B.vel.set(tx * sp, 0, tz * sp);
    if (R.s > R.half && (R.s > R.half + 3 || !p || this.G.world.blocked(p.eye.x, p.eye.y, p.eye.z, this.head.x, this.head.y, this.head.z, 'sight'))) this.despawn();
  }
  breach(entry) {
    const wasLurking = this.state === 'lurk' && this.entry === entry; if (!wasLurking) { this.despawn(); }
    this.entry = entry; const d = entry.def, o = entry.outside; this.inX = d.nx; this.inZ = d.nz; this.via = entry;
    const from = wasLurking ? { x: this.pos.x, z: this.pos.z } : { x: o.x, z: o.z }; this.setState('breach');
    if (!wasLurking) this.place(from.x, from.z, 0, yawTo(d.nx, d.nz), o.y ?? 0);
    this.cross = null; this.age = 0;
    this.crossFrom = from;
  }
  leave() {
    if (!this.active || this.state === 'grab' || this.leaving || this.state === 'exit') return;
    if (this.state === 'lurk' || this.state === 'prowl' || this.state === 'breach' && (!this.cross || this.cross.t < this.cross.dur * 0.3)) return this.despawn();
    this.leaving = true; if (this.state !== 'breach') this.goLeave();
  }
  hear(pos, loud) {
    if (!this.inside || this.state === 'hunt' || this.state === 'grab' || (this.state === 'watch' || this.state === 'slip') && loud < 0.7) return;
    const dx = pos.x - this.pos.x, dz = pos.z - this.pos.z, dy = (pos.y ?? 0) - this.pos.y, d = Math.hypot(dx, dz, Math.abs(dy) * 2.2), R = loud * 15; if (d > R) return;
    const sure = 1 - d / R; if (this.state === 'investigate' && this.sure > sure + 0.15 && this.t0 < 4) return;
    if (Math.abs(dy) > 1.3 && !this.canUseCellar && !this.leaving) { this.lookAt(V(pos.x, 0.4, pos.z), 2.5); return; }
    this.leaving = false; this.sure = sure; const j = (1 - sure) * 1.6; const level = (pos.y ?? 0) < -1.3 ? -1 : 0;
    this.toInvestigate({ x: pos.x + rnd(-j, j), z: pos.z + rnd(-j, j), level }, 0.35 + (1 - sure) * 0.5);
  }
  hunt() { if (!this.inside || this.state === 'grab') return; const p = this.G?.player; if (p) { this.lastSeen = this.spot(p); this.sinceSeen = 0; } this.beginHunt(); }

  // ---------- helpers ----------
  snd(n, gain = 1, rate = 1, pos = this.head) { this.G?.audio?.play(n, { pos: pos.clone ? pos.clone() : pos, gain, rate }); }
  spot(p) { return { x: p.pos.x, z: p.pos.z, level: lv(p.pos.level) }; }
  lookAt(v, sec) { this.gaze = v; this.gazeT = sec; }
  walkNear(x, z, level, r = 1.6) {
    const W = this.G.world; if (W.walkable(x, z, level)) return { x, z, level };
    for (let k = 0.2; k <= r; k += 0.2) for (let a = 0; a < 12; a++) { const X = x + Math.cos(a * 0.5236) * k, Z = z + Math.sin(a * 0.5236) * k; if (W.walkable(X, Z, level) && (level || roomAt(X, Z)?.id === roomAt(x, z)?.id || r > 1.6)) return { x: X, z: Z, level }; }
    return null;
  }
  goTo(target, speed) {
    if (!target) return false; if (target.level === -1 && !this.canUseCellar && lv(this.pos.level) !== -1) return false;
    const n = this.walkNear(target.x, target.z, target.level ?? 0); if (!n) return false;
    if (Math.hypot(n.x - this.pos.x, n.z - this.pos.z) < 0.22 && n.level === lv(this.pos.level)) { this.path = []; this.goal = n; return true; }
    const p = this.G.world.path({ x: this.pos.x, z: this.pos.z, level: this.pos.level }, n); if (!p || !p.length) return false;
    this.path = p.map(q => ({ ...q })); this.goal = n; this.speed = speed; this.stuck = 0;
    if (Math.hypot(p[0].x - this.pos.x, p[0].z - this.pos.z) < 0.15) this.path.shift(); return true;
  }
  // walks the path; returns true on arrival
  follow(dt, face = null) {
    const B = this.body, P = this.pos; let sp = this.speed; const mate = this.G.aliens?.find?.(a => a !== this && a.inside);
    if (mate && mate.id < this.id && this.state !== 'hunt' && this.path.length) {
      const dx = mate.pos.x - P.x, dz = mate.pos.z - P.z; if (Math.hypot(dx, dz) < 0.95 && dx * -Math.sin(this.yaw) + dz * -Math.cos(this.yaw) > 0 && this.yielded < 2.5) { this.yielded += dt; sp = 0; } else this.yielded = Math.max(0, this.yielded - dt * 0.5);
    }
    if (this.path.length && !this.passDoor(dt)) sp = 0;
    sp = this.pace = sp && this.path.length ? Math.min(sp, (this.pace || 0) + (this.state === 'hunt' ? 11 : 3.2) * dt) : 0;  // it has weight: it gathers speed
    let left = sp * dt, mvx = 0, mvz = 0; const n = this.path[0];
    if (n) {
      const want = yawTo(n.x - P.x, n.z - P.z), off = Math.abs(angDiff(want, this.yaw)), near = Math.hypot(n.x - P.x, n.z - P.z);
      if (near > 0.05) this.turn(want, dt, this.state === 'hunt' ? 9 : 4.2); if (off > 0.9 && near > 0.25) left *= this.state === 'hunt' ? 0.45 : 0.12;
      if (!this.path[1] && near < 0.5) left *= clamp(near / 0.5, 0.3, 1);
    } else if (face != null) this.turn(face, dt, 3.2);
    while (left > 1e-5 && this.path.length) {
      const q = this.path[0], dx = q.x - P.x, dz = q.z - P.z, d = Math.hypot(dx, dz), s = Math.min(left, d);
      if (d > 1e-5) { P.x += dx / d * s; P.z += dz / d * s; mvx += dx / d * s; mvz += dz / d * s; }
      left -= s; if (d - s < 1e-3) { P.level = q.level; this.path.shift(); } else if (q.level === 's' || P.level === 's') P.level = 's';
    }
    if (mate) { // never share the same space
      const dx = P.x - mate.pos.x, dz = P.z - mate.pos.z, d = Math.hypot(dx, dz) || 0.01; if (d < 0.7 && Math.abs(P.y - mate.pos.y) < 1 && P.level === 0) { const k = (0.7 - d) * 5 * dt, ax = dx / d, az = dz / d; for (const [x, z] of [[P.x + ax * k, P.z + az * k], [P.x + (ax - az) * k * 0.7, P.z + (az + ax) * k * 0.7], [P.x + (ax + az) * k * 0.7, P.z + (az - ax) * k * 0.7]]) if (this.G.world.walkable(x, z, 0)) { P.x = x; P.z = z; break; } }
    }
    P.y = damp(P.y, floorY(P.x, P.z, P.level), 16, dt);
    const mv = Math.hypot(mvx, mvz); if (sp > 0 && this.path.length && mv < sp * dt * 0.08) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2);
    B.vel.set(damp(B.vel.x, mvx / dt, 10, dt), 0, damp(B.vel.z, mvz / dt, 10, dt)); if (!this.path.length && mv === 0) B.vel.multiplyScalar(Math.exp(-14 * dt));
    return !this.path.length;
  }
  turn(want, dt, k = 4) { const d = angDiff(want, this.yaw), m = k * dt; this.yaw += clamp(d * Math.min(1, 6 * dt), -m, m); }
  // opens a closed interior door in the way; false while waiting for it
  passDoor(dt) {
    const doors = this.G.world.doors || {}, P = this.pos;
    if (this.doorHold) {
      const h = this.doorHold; h.t -= dt; if (h.t < h.wait * 0.55 && !h.done) { h.done = 1; h.d.locked = false; h.d.set(true, this.state === 'hunt' ? 4 : 0.75); this.snd('door_open', this.state === 'hunt' ? 1 : 0.7, this.state === 'hunt' ? 1.3 : 0.8, h.d.pos); }
      this.turn(yawTo(h.d.pos.x - P.x, h.d.pos.z - P.z), dt, 4); if (h.t <= 0) { this.doorHold = null; this.body.relax('R'); return true; } return false;
    }
    if (P.level !== 0) return true;
    for (const id in doors) {
      const d = doors[id]; if (d.open) continue; const dist = Math.hypot(d.pos.x - P.x, d.pos.z - P.z); if (dist > 1.0) continue;
      let a = P, hit = false; for (const q of this.path.slice(0, 3)) { if ((a.z - d.pos.z) * (q.z - d.pos.z) <= 0 && Math.abs(lerp(a.x, q.x, (d.pos.z - a.z) / ((q.z - a.z) || 1e-6)) - d.pos.x) < 0.55) { hit = true; break; } a = q; }
      if (!hit) continue; const w = this.state === 'hunt' ? 0.3 : 1.3; this.doorHold = { d, t: w, wait: w };
      this.body.reach('R', V(d.pos.x, (d.pos.y > 0.3 ? 0 : 0) + 1.02, d.pos.z + Math.sign(P.z - d.pos.z) * 0.12), V(0, 0.2, d.pos.z - P.z), V(0, -1, 0), 1, 0.5); return false;
    }
    return true;
  }

  // ---------- senses ----------
  sense(dt) {
    const p = this.G.player, W = this.G.world; if (!p) return 0; this.sinceSeen += dt; let rate = 0; this.see = 0;
    const hid = p.hidden || null; if (hid && !this.wasHidden && this.sinceSeen < 0.7 && (this.state === 'hunt' || this.seen > 0.7)) this.sawHide = hid; if (!hid) this.sawHide = null; this.wasHidden = hid;
    if (p.alive !== false && !hid) {
      const E = this.head, pts = p.samples ? p.samples() : [p.eye]; let vis = 0; for (const q of pts) if (!W.blocked(E.x, E.y, E.z, q.x, q.y, q.z, 'sight')) vis++; vis /= pts.length || 1;
      if (vis > 0) {
        const m = pts[pts.length - 1], dx = p.pos.x - E.x, dz = p.pos.z - E.z, d = Math.hypot(dx, dz, m.y - E.y), f = this.body.headDir, fl = Math.hypot(f.x, f.z) || 1, cos = (dx * f.x + dz * f.z) / (Math.hypot(dx, dz) * fl || 1);
        const cone = cos > 0.57 ? 1 : cos > 0.17 ? 0.4 : 0; // about 55 degrees either side clearly, 80 at the edge
        let R = EYE_RANGE * ({ crouch: 0.8, prone: 0.62 }[p.stance] || 1) * (0.9 + this.aggr * 0.25); if (p.torchOn) R *= 1.6; if (p.lit > 0.2) R *= 1.4;
        if (d < R && cone) { const k = (1 - d / R); rate = vis * cone * (0.12 + 1.75 * k * k) * ({ crouch: 0.72, prone: 0.42 }[p.stance] || 1) * (p.torchOn ? 1.5 : 1) * (p.lit > 0.2 ? 1.6 : 1); }
        if (d < 1.25 && vis > 0.3) rate = Math.max(rate, cone ? 3 : 0.9);
        if (rate > 0) { this.see = vis; this.lastSeen = this.spot(p); if (this.state === 'hunt' || this.seen > 0.3) this.sinceSeen = 0; }
      }
      // body contact in the dark
      if (Math.abs(p.pos.y - this.pos.y) < 1 && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 0.55) rate = Math.max(rate, 4);
    }
    this.seen = clamp(this.seen + (rate > 0 ? rate : -0.22) * dt); return rate;
  }

  // ---------- decisions ----------
  beginHunt() { if (this.state === 'hunt') return; this.leaving = false; this.setState('hunt'); this.seen = 1; this.repath = 0; if (this.G.director?.loud?.()) { this.snd('alien_screech', 1); this.G.audio?.play('stinger_big', { gain: 0.9 }); } else { this.snd('alien_screech', 0.42, 0.82); this.snd('alien_croak', 1, 0.8); } this.roar = 0.45; this.unreach = 0; }
  toInvestigate(target, react = 0.5) { this.setState('investigate'); this.patient = Math.random() < 0.3 + 0.25 * this.aggr ? rnd(4, 7) : 2.4; this.arr = 0; this.target = target; this.react = react; this.lookAt(V(target.x, (target.level === -1 ? -2.7 : 0) + 1.1, target.z), 3); this.snd('alien_click', 0.8); }
  // What it has learnt: places you have used while it was here weigh more, up to a point.
  pickHide(hs) { const m = this.G.director?.hideUse || {}, w = hs.map(h => 1 + 1.3 * Math.min(3, m[h.id] || 0)); let q = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while (i < w.length - 1 && (q -= w[i]) > 0) i++; return hs[i]; }
  nextPatrol() {
    const W = this.G.world, here = roomAt(this.pos.x, this.pos.z, this.pos.y)?.id, pr = this.G.player, prm = pr && roomAt(pr.pos.x, pr.pos.z, pr.pos.y)?.id;
    if (this.leaving) return this.goLeave();
    // finish this room (a hiding place, perhaps) before moving on
    const hs = HIDES.filter(h => h.room === here && !(this.checked[h.id] > this.age - 40)); if (hs.length && this.roomFresh && Math.random() < 0.44 + 0.4 * this.aggr + (hs.some(h => (this.G.director?.hideUse?.[h.id] || 0) > 1) ? 0.12 : 0)) { this.roomFresh = false; return this.toCheck(this.pickHide(hs)); }
    const rooms = ROOMS.filter(r => r.id !== 'stairs' && r.id !== here).map(r => r.id); if (this.canUseCellar && here !== 'cellar') rooms.push('cellar');
    const w = rooms.map(id => { const r = id === 'cellar' ? CELLAR : ROOMS.find(q => q.id === id), d = Math.hypot((r.x0 + r.x1) / 2 - this.pos.x, (r.z0 + r.z1) / 2 - this.pos.z); return (1 / (1 + (this.visited[id] || 0) * 2.5)) * (1 / (2 + d)) * (id === prm ? 1.5 + 3.5 * this.aggr : 1) * (id === 'hall' ? 0.4 : 1) * (id === 'cellar' ? 2 : 1) * (1 + 0.3 * Math.min(3, Math.max(0, ...HIDES.filter(h => h.room === id).map(h => this.G.director?.hideUse?.[h.id] || 0)))); });
    for (let tries = 0; tries < 10; tries++) {
      let s = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while (i < w.length - 1 && (s -= w[i]) > 0) i++; const id = rooms[i], r = id === 'cellar' ? CELLAR : ROOMS.find(q => q.id === id);
      const t = { x: rnd(r.x0 + 0.7, r.x1 - 0.7), z: rnd(r.z0 + 0.5, r.z1 - 0.5), level: id === 'cellar' ? -1 : 0 }; if (!W.walkable(t.x, t.z, t.level)) continue;
      this.setState('patrol'); if (this.goTo(t, 0.95 + 0.4 * this.aggr)) { this.visited[id] = (this.visited[id] || 0) + 1; this.roomFresh = true; this.stop = rnd(1.8, 4.2); return; }
    }
    this.setState('listen'); this.stop = 1.5;
  }
  toCheck(h) { this.setState('check'); this.hide = h; this.checked[h.id] = this.age; this.arrived = false; this.lean = rnd(3.5, 5.4); this.again = this.lean < 4.6 && Math.random() < 0.35; this.sniffed = this.purred = this.jolted = false; if ((this.G.director?.hideUse?.[h.id] || 0) > 1) this.G.director?.remembered?.(); this.hideFound = 0; this.speed = 0.95; if (!this.goTo({ x: h.stand[0], z: h.stand[1], level: h.level ?? 0 }, 0.95)) { this.setState('listen'); this.stop = 1; } }
  goLeave() {
    this.leaving = true; const es = Object.values(this.G.world.entries || {}); let c = es.filter(e => e.open && !e.sealed); if (!c.length) c = es.filter(e => e.def.kind === 'extdoor'); if (!c.length && this.via) c = [this.via];
    c.sort((a, b) => this.d2(a.inside) - this.d2(b.inside)); this.setState('leave');
    for (const e of c) if (this.goTo({ x: e.inside.x, z: e.inside.z, level: 0 }, 1.15)) { this.entry = e; return; } this.leaveTry = (this.leaveTry || 0) + 1; if (this.leaveTry > 6) this.despawn();
  }
  d2(p) { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) + Math.abs(this.pos.y) * 3; }
  grab() {
    const p = this.G.player; this.setState('grab'); this.seen = 1; this.snd('alien_screech', 1, 0.8); this.grabFrom = { x: this.pos.x, z: this.pos.z }; this.pull = p.hidden || null; const e = p.eye || V(p.pos.x, p.pos.y + 1.4, p.pos.z);
    let dx = this.pos.x - e.x, dz = this.pos.z - e.z, d = Math.hypot(dx, dz); if (d < 0.05) { dx = -Math.sin(p.yaw || 0); dz = -Math.cos(p.yaw || 0); d = 1; } this.grabDir = { x: dx / d, z: dz / d }; this.onCatch?.(this);
  }

  // ---------- per-state update ----------
  update(dt, t, G) {
    this.G = G; if (this.state === 'off') return; this.body.probe ||= (...a) => this.G.world.ray(...a, 'sight'); dt = Math.min(dt, 0.05); this.t0 += dt; const B = this.body, W = B.want; this.gazeT = (this.gazeT || 0) - dt; if (this.gazeT <= 0) this.gaze = null;
    this.think(dt, t, G); if (this.state === 'off') return;
    B.x = this.pos.x; B.y = this.pos.y; B.z = this.pos.z; B.yaw = this.yaw; B.level = this.pos.level; B.update(dt);
  }
  think(dt, t, G) {
    const B = this.body, W = B.want, P = this.pos, p = G.player;
    if (this.state === 'lurk') return this.doLurk(dt, p); if (this.state === 'prowl') return this.doProwl(dt, p); if (this.state === 'breach' || this.state === 'exit') return this.doCross(dt); if (this.state === 'grab') return this.doGrab(dt, p);
    this.age += dt; const rate = this.sense(dt); this.watchCd -= dt; this.peekCd -= dt;
    if (this.age > this.searchTime && !this.leaving && this.state !== 'hunt' && !(this.state === 'check' && this.arrived)) { if (!this.feinted) { this.feinted = true; if (Math.random() < 0.25 + 0.3 * this.aggr && this.toFeint()) return; } if (this.state !== 'feint' || this.t0 > this.stop) { this.leaving = true; this.goLeave(); } }
    if (this.state === 'watch') return this.doWatch(dt, p, rate);
    // hears nothing, sees everything: the default posture
    W.height = 0.965; W.lean = 0.42; W.twitch = 1; W.roll = 0; W.look = this.gaze || this.sweep(t); this.vox = (this.vox ?? rnd(2, 5)) - dt; if (this.vox <= 0 && this.state !== 'hunt') { this.vox = rnd(3.5, 9); this.speak(p); }
    if (this.state !== 'hunt') {
      if (this.seen >= 1) return this.beginHunt();
      if (rate > 0 && this.seen > 0.12 && this.mayWatch(p)) return;
      if (rate > 0 && this.seen > 0.25) { // it noticed something: stop, stare, then come and look
        this.gaze = V(this.lastSeen.x, p.eye ? p.eye.y : 1, this.lastSeen.z); this.gazeT = 1.2; if (this.state !== 'investigate' && this.seen > 0.42) this.toInvestigate({ ...this.lastSeen }, 0.9); if (this.state === 'investigate') { this.target = { ...this.lastSeen }; if (this.t0 < this.react) { this.turn(yawTo(this.lastSeen.x - P.x, this.lastSeen.z - P.z), dt, 3); } }
      }
      if (this.stuck > 1.2) { this.stuck = 0; return this.leaving ? this.goLeave() : this.nextPatrol(); }
    }
    switch (this.state) {
      case 'patrol': if (this.peek(dt, p)) break; if (this.follow(dt)) { const s = this.stop; this.setState('listen'); this.stop = s; if (Math.random() < 0.4) this.snd('alien_croak', 0.6); } break;
      case 'listen': this.follow(dt); W.lean = 0.3; W.twitch = 1.4; if (this.t0 > this.stop) this.nextPatrol(); break;
      case 'investigate':
        if (this.t0 < this.react) { this.follow(dt, yawTo(this.target.x - P.x, this.target.z - P.z)); W.lean = 0.25; break; }
        if (!this.goal || (this.goal.tx !== this.target.x)) { if (!this.goTo(this.target, 1.35 + 0.5 * this.aggr)) { this.setState('listen'); this.stop = 2; break; } this.goal.tx = this.target.x; }
        if (this.path.length && this.peek(dt, p)) break;
        if (this.follow(dt)) { W.lean = 0.55; if (this.patient > 3) { W.lean = 0.2; W.twitch = 0.1; this.vox = 3; } this.arr = (this.arr || 0) + dt; if (this.arr > this.patient) { this.arr = 0; const near = HIDES.filter(h => (h.level ?? 0) === lv(P.level) && Math.hypot(h.stand[0] - P.x, h.stand[1] - P.z) < 3.2 && !W0(this, h)); if (near.length && Math.random() < 0.45 + 0.35 * this.aggr) this.toCheck(this.pickHide(near)); else this.nextPatrol(); } } else this.arr = 0; break;
      case 'check': this.doCheck(dt, p); break;
      case 'search': { // last known place, then the nearest hiding places
        if (!this.goal && !this.goTo(this.target, 1.9)) { this.nextPatrol(); break; } W.lean = 0.6; W.twitch = 1.8;
        if (this.follow(dt)) { this.arr = (this.arr || 0) + dt; if (this.arr > 1.6) { this.arr = 0; const n = HIDES.filter(h => (h.level ?? 0) === lv(P.level) && roomAt(h.stand[0], h.stand[1], h.level === -1 ? -2.7 : 0)?.id === roomAt(P.x, P.z, P.y)?.id); if (n.length && Math.random() < 0.55 + 0.35 * this.aggr) this.toCheck(this.pickHide(n)); else this.nextPatrol(); } } else this.arr = 0; break;
      }
      case 'hunt': this.doHunt(dt, p); break;
      case 'slip': this.vox = 4; W.lean = 0.5; W.twitch = 0; if (this.follow(dt)) { this.setState('listen'); this.stop = rnd(2.5, 5); } break;
      case 'feint': // walks to the way out, makes the sounds of going, and stands there
        if (!this.follow(dt)) { this.t0 = 0; break; } this.vox = 9; W.lean = 0.14; W.twitch = 0; if (this.over && !B.pose && this.left && this.t0 > 0.5) { const e = p.eye; if (G.world.blocked(e.x, e.y, e.z, this.head.x, this.head.y, this.head.z, 'sight') && G.world.blocked(e.x, e.y, e.z, P.x, 2.3, P.z, 'sight')) { B.setPose('ceiling', { y: 2.58 }); this.snd('creak', 0.6, 0.7, V(P.x, 2.5, P.z)); this.stop += 3; } this.over = false; } else if (!B.pose && !this.over) B.setPose('stare'); W.look = V(this.pos.x + this.inX * 3, 1.3, this.pos.z + this.inZ * 3); this.turn(yawTo(this.inX, this.inZ), dt, 0.9);
        if (!this.left) { this.left = true; this.snd('creak', 0.8, 0.8, this.entry.center); this.snd('step_bare', 0.9, 0.9, this.entry.outside); } break;
      case 'leave': if (!this.goal) { if (this.t0 > 1) this.goLeave(); break; } if (this.follow(dt)) { const e = this.entry; if (e.sealed || !e.open) { this.setState('leave'); this.pry(e); break; } this.setState('exit'); this.entry = e; const d = e.def; this.cross = this.makeCross(e, { x: P.x, z: P.z }, { x: e.outside.x - d.nx * 0.4, z: e.outside.z - d.nz * 0.4 }, false); } break;
    }
    function W0(a, h) { return a.checked[h.id] > a.age - 12; }
  }
  // ---------- stalking ----------
  speak(p) {
    const mate = this.G.aliens?.find?.(a => a !== this && a.inside), near = p && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 3.4, q = Math.random();
    if (this.answer) { this.answer = false; return this.snd('alien_call', 0.6, 1.12); } if (mate && q < 0.3) { this.snd('alien_call', 0.7); mate.answer = true; mate.vox = rnd(4.5, 6.5); return; }
    if (near) return this.snd(q < 0.6 ? 'alien_purr' : 'alien_click', rnd(0.6, 0.9), rnd(0.9, 1.1)); this.snd(q < 0.6 ? 'alien_click' : q < 0.8 ? 'alien_croak' : 'alien_purr', rnd(0.5, 0.9), rnd(0.85, 1.15));
  }
  // It has noticed something far off. Sometimes it does not come: it stops where it is and looks.
  mayWatch(p) {
    if (this.noWatch || this.watchCd > 0 || this.watches > 1 || this.leaving || !['patrol', 'listen'].includes(this.state) || this.pos.level !== 0 || p.pos.level !== 0) return false;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); if (d < 4) return false; this.watchCd = rnd(12, 22); if (Math.random() > 0.42) return false;
    this.watches++; this.setState('watch'); this.body.setPose('stare'); this.stop = rnd(5, 9); this.lit = 0; this.caught = false; this.lost = 0; this.vox = 6; return true;
  }
  doWatch(dt, p, rate) {
    const W = this.body.want, P = this.pos, E = p.eye, d = Math.hypot(p.pos.x - P.x, p.pos.z - P.z); this.follow(dt, yawTo(p.pos.x - P.x, p.pos.z - P.z)); this.vox = 6;
    W.height = 1; W.lean = 0.1; W.twitch = 0; W.tense = 0; W.look = p.hidden ? W.look : E; W.roll = 0;
    this.seen = Math.min(this.seen, 0.6); if (rate > 0) this.sinceSeen = 0; this.lost = this.see > 0 ? 0 : this.lost + dt;
    if (d < 2.7 && this.see > 0 || p.noise > 0.75 && this.see > 0) { this.seen = 1; return this.beginHunt(); }                              // too close, or you ran
    const H = this.head, dx = H.x - E.x, dy = H.y - E.y, dz = H.z - E.z, D = Math.hypot(dx, dy, dz), cp = Math.cos(p.pitch || 0), dot = (dx * -Math.sin(p.yaw) * cp + dy * Math.sin(p.pitch || 0) + dz * -Math.cos(p.yaw) * cp) / D;
    if (p.torchOn && dot > 0.965 && D < 10 && !this.G.world.blocked(E.x, E.y, E.z, H.x, H.y, H.z, 'sight')) this.lit += dt;
    if (this.lit > 0.7 && !this.caught) { this.caught = true; this.body.jolt('head'); this.snd('alien_click', 0.35, 0.8); if (this.G.director?.stare?.(this)) { this.stop = this.t0 + 0.55; this.gone = true; } else this.stop = this.t0 + rnd(1, 1.8); }
    if (this.lost > 1.4) return this.toInvestigate({ ...(this.lastSeen || this.spot(p)) }, 0.8);
    if (this.t0 > this.stop) { if (!this.gone && Math.random() < 0.4 + 0.35 * this.aggr) return this.toInvestigate({ ...(this.lastSeen || this.spot(p)) }, 0.6); this.gone = false; if (!this.slip(p)) this.toInvestigate({ ...(this.lastSeen || this.spot(p)) }, 0.6); }
  }
  // Steps out of sight, quickly and almost without sound, by the shortest way that hides it from you.
  slip(p) {
    const W = this.G.world, E = p.eye, c = []; for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, r = rnd(1.2, 5), x = this.pos.x + Math.cos(a) * r, z = this.pos.z + Math.sin(a) * r; if (W.walkable(x, z, 0) && Math.hypot(x - p.pos.x, z - p.pos.z) > 3 && W.blocked(E.x, E.y, E.z, x, 1.5, z, 'sight')) c.push({ x, z, level: 0, r }); }
    c.sort((a, b) => a.r - b.r); for (const q of c.slice(0, 6)) { this.setState('slip'); if (this.goTo(q, 2.5)) { let l = 0, o = this.pos; for (const n of this.path) { l += Math.hypot(n.x - o.x, n.z - o.z); o = n; } if (l < 6.5) { this.seen = 0.2; return true; } } } return false;
  }
  toFeint() {
    const es = Object.values(this.G.world.entries || {}).filter(e => e.open && !e.sealed).sort((a, b) => this.d2(a.inside) - this.d2(b.inside)), e = es[0]; if (!e || this.pos.level !== 0) return false; const pe = this.entry;
    this.setState('feint'); this.entry = e; if (!this.goTo({ x: e.inside.x, z: e.inside.z, level: 0 }, 1.15)) { this.entry = pe; this.setState('listen'); this.stop = 1; return false; }
    this.inX = e.def.nx; this.inZ = e.def.nz; this.left = false; this.over = Math.random() < 0.55; this.stop = rnd(7, 11); this.snd('alien_croak', 0.7); return true;
  }
  // Looks round the edge of a doorway before going through: fingers on the frame, then the head.
  peek(dt, p) {
    const P = this.pos, B = this.body, W = B.want;
    if (this.peekT > 0) {
      this.peekT -= dt; const g = this.gap, k = smooth(Math.min((this.peekL - this.peekT) / 0.8, this.peekT / 0.5)), X = g.ax === 'x', sd = this.peekS, jamb = g.c + sd * g.w / 2, sg = Math.sign((X ? P.z : P.x) - g.at) || 1; const n = X ? V(0, 0, -sg) : V(-sg, 0, 0), l = X ? V(sd, 0, 0) : V(0, 0, sd);
      const want = jamb + sd * 0.12, q = { x: X ? damp(P.x, want, 2.2, dt) : g.at + sg * 0.5, z: X ? g.at + sg * 0.5 : damp(P.z, want, 2.2, dt) }; if (X) q.z = damp(P.z, q.z, 3, dt); else q.x = damp(P.x, q.x, 3, dt); if (this.G.world.walkable(q.x, q.z, 0)) { B.vel.set((q.x - P.x) / dt, 0, (q.z - P.z) / dt); P.x = q.x; P.z = q.z; } else B.vel.set(0, 0, 0);
      this.turn(yawTo(n.x - l.x * 0.35, n.z - l.z * 0.35), dt, 2.5); const right = V(-n.z, 0, n.x).dot(l) > 0 ? 1 : -1; W.lean = 0.25; W.roll = 0; W.twitch = 0.1; this.vox = Math.max(this.vox, 1.5);
      W.look = this.see > 0 ? p.eye : V(P.x, 1.35, P.z).addScaledVector(n, 3).addScaledVector(l, -0.8 + Math.sin(this.peekT * 1.7) * 1.3);
      const jp = X ? V(jamb - sd * 0.02, 1.42, g.at + sg * 0.07) : V(g.at + sg * 0.07, 1.42, jamb - sd * 0.02); if (this.peekT > 0.45) B.setPose('peek', { side: right > 0 ? 'L' : 'R', edge: jp }); else B.setPose(null); if (this.peekT <= 0) { B.relax(); B.setPose(null); const t = this.goal; if (t) { const tx = t.tx; this.goTo(t, this.speed); if (this.goal) this.goal.tx = tx; } } return true;
    }
    if (this.peekCd > 0 || P.level !== 0 || this.path.length < 2 || this.doorHold) return false;
    for (const g of GAPS) { const X = g.ax === 'x', a = X ? P.z : P.x, b = X ? P.x : P.z; if (Math.abs(a - g.at) > 0.75 || Math.abs(a - g.at) < 0.3 || Math.abs(b - g.c) > g.w / 2 + 0.3) continue; const t = this.path.slice(0, 5).some(q => ((X ? q.z : q.x) - g.at) * (a - g.at) < 0); if (!t) continue; const dr = Object.values(this.G.world.doors || {}).find(q => Math.abs(q.pos.x - g.c) < 0.1 && Math.abs(q.pos.z - g.at) < 0.1); if (dr && !dr.open) continue;
      this.peekCd = rnd(9, 17); if (Math.random() > 0.6) return false; this.gap = g; this.peekS = b > g.c ? 1 : -1; this.peekT = this.peekL = rnd(2, 3.4); return true; }
    return false;
  }
  sweep(t) { // slow scan of the room with pauses
    if (!this.sw || t > this.sw.until) this.sw = { a: rnd(-1.1, 1.1), y: rnd(-0.7, 0.25), until: t + rnd(0.7, 2.1) }; const a = this.yaw + this.sw.a * (this.path.length ? 0.6 : 1.1); return V(this.head.x - Math.sin(a) * 3, this.head.y + this.sw.y * (this.path.length ? 0.7 : 1.2), this.head.z - Math.cos(a) * 3);
  }
  pry(e) { // everything is shut: tear a way out
    if (e.boards?.length) { e.tearBoard?.(); this.snd('plank_tear', 1, 1, e.center); } else if (!e.open) { e.breakOpen?.(); this.snd(e.def.kind === 'window' ? 'glass_break' : 'thud', 1, 1, e.center); } this.leaving = true;
  }
  doHunt(dt, p) {
    const B = this.body, W = B.want, P = this.pos; W.twitch = 0.3; W.lean = 0.5; const T = this.lastSeen; if (T) W.look = V(T.x, this.see && p.eye ? p.eye.y : P.y + 1, T.z);
    if (this.roar > 0) { this.roar -= dt; W.lean = 0.05; W.height = 1; this.follow(dt, T && yawTo(T.x - P.x, T.z - P.z)); this.path = []; return; }
    // reaching for you as it closes in
    const d = Math.hypot(p.pos.x - P.x, p.pos.z - P.z, p.pos.y - P.y); if (this.see && d < 2.2) { const e = p.eye, u = V(e.x - P.x, 0, e.z - P.z).normalize(), r = V(-u.z, 0, u.x); for (const s of ['L', 'R']) B.reach(s, V(P.x, 0, P.z).addScaledVector(u, 0.68).addScaledVector(r, s === 'L' ? -0.2 : 0.2).setY(clamp(e.y - 0.05, P.y + 0.4, P.y + 1.6)), V(u.x, 0.15, u.z), V(0, -1, 0), 1, 0.1); } else B.relax();
    if (this.see && d < 1.6 && p.stance !== 'stand') B.faceAt(clamp(p.eye.y - P.y + 0.5, 0.7, 1.8));
    if (p.hidden && this.sawHide === p.hidden) { const h = p.hidden, sx = h.stand[0], sz = h.stand[1]; if (Math.hypot(sx - P.x, sz - P.z) < 0.4) return this.grab(); this.repath -= dt; if (this.repath <= 0) { this.repath = 0.5; if (!this.goTo({ x: sx, z: sz, level: h.level ?? 0 }, HUNT_SPEED)) { this.unreach += 0.5; if (this.unreach > 2) return this.lose(); } } this.follow(dt); return; }
    if (this.see && p.alive !== false && Math.abs(p.pos.y - P.y) < 1 && d < GRAB_DIST) return this.grab();
    if (this.sinceSeen > LOSE_SIGHT) return this.lose();
    // for a moment after you break line of sight it still knows where you went
    if (this.sinceSeen < 0.9 && !p.hidden) this.lastSeen = this.spot(p);
    this.repath -= dt; if (this.repath <= 0) { this.repath = 0.3; const old = this.path; if (!this.doorHold && !this.goTo(this.lastSeen, HUNT_SPEED)) { this.path = old; this.unreach += 0.3; if (this.unreach > 2.5) return this.lose(); } else this.unreach = 0; }
    this.follow(dt, T && yawTo(T.x - P.x, T.z - P.z));
  }
  lose() { const t = this.lastSeen; this.seen = 0.4; this.snd('alien_croak', 0.9); this.age = Math.min(this.age, this.searchTime - 14); this.setState('search'); this.target = t ? { ...t } : { ...this.spot(this.G.player) }; if (this.target.level === -1 && !this.canUseCellar) this.target = { x: 7.65, z: 4.9, level: 0 }; this.arr = 0; }
  doCheck(dt, p) {
    const h = this.hide, B = this.body, W = B.want, P = this.pos, ly = h.level === -1 ? -2.7 : 0; const at = V(...h.at), cam = V(...h.cam);
    if (!this.arrived) { if (this.follow(dt)) { this.arrived = true; this.t0 = 0; } return; }
    this.follow(dt, yawTo(cam.x - P.x, cam.z - P.z)); const k = smooth(this.t0 / 1.1) * smooth((this.lean + 0.9 - this.t0) / 0.9);
    const u = V(at.x - P.x, 0, at.z - P.z).normalize(), r = V(-u.z, 0, u.x), low = cam.y - ly < 0.9, fy = low ? cam.y - ly + 0.24 : cam.y - ly + 0.02; if (k > 0.05) B.faceAt(lerp(1.85, fy, k)); W.look = cam; W.twitch = 0.6; W.roll = Math.sin(this.t0 * 1.1 + this.id) * 0.42 * k;
    { const q = this.crowd(h, dt); if (q) { const m = h.mouths[0], l = Math.hypot(m.p[0] - m.in[0], m.p[1] - m.in[1]), x = P.x + (m.p[0] - m.in[0]) / l * q, z = P.z + (m.p[1] - m.in[1]) / l * q; if (this.G.world.walkable(x, z, lv(P.level))) { P.x = x; P.z = z; } } }
    if (low) B.setPose(k > 0.35 ? 'crouch' : null, { dip: h.kind === 'under' ? smooth((this.t0 - 1.7) / 1.2) * k : 0 });            // hands first, then the face comes down
    else if (h.kind === 'closet') { const q = 0.3 * (this.id % 2 ? 1 : -1) * k, x = h.stand[0] + r.x * q - u.x * 0.16 * k, z = h.stand[1] + r.z * q - u.z * 0.16 * k; if (this.G.world.walkable(x, z, lv(P.level))) { P.x = damp(P.x, x, 3, dt); P.z = damp(P.z, z, 3, dt); } }  // beside the middle post, where the slats show it
    if (!this.jolted && this.t0 > 2.9) { this.jolted = true; B.jolt('head'); this.snd('alien_click', 0.4); }
    if (k > 0.3 && !low) { // one hand on the furniture, the other hanging
      const s = this.id % 2 ? 'L' : 'R', sg = s === 'L' ? -1 : 1; const hp = low ? V(P.x, ly + 0.06, P.z).addScaledVector(u, 0.5).addScaledVector(r, sg * 0.34) : V(P.x, ly + 1.35, P.z).addScaledVector(u, Math.min(0.62, Math.hypot(at.x - P.x, at.z - P.z) - 0.14)).addScaledVector(r, sg * 0.3);
      low ? B.reach(s, hp, u.clone().add(r.clone().multiplyScalar(sg * 0.3)), V(0, -1, 0), 1, 0.05) : B.feel(s, hp, V(0, 1, 0).add(r.clone().multiplyScalar(sg * 0.25)), u); B.arm[s].tap = this.t0 > 1.6 && this.t0 < 2.6 ? 1 : 0;
    } else B.relax();
    W.lean += 0.14 * smooth((this.t0 - 1.6) / 1.8) * k; this.vox = 3;
    if (!this.sniffed && this.t0 > 0.7) { this.sniffed = true; this.snd('alien_sniff', 1); } if (!this.purred && this.t0 > 2.1) { this.purred = true; this.snd(Math.random() < 0.5 ? 'alien_purr' : 'alien_breath', 1); }   // then nothing: it listens
    if (this.again && this.t0 > this.lean + 0.35) { this.again = false; this.t0 = this.lean - 1.1; this.snd('alien_breath', 1); }                                                                                         // begins to turn away, and comes back
    if (p?.hidden && p.hidden.id === h.id) { if (this.t0 > 1.1 && !p.breathHeld) { this.hideFound += dt; if (this.hideFound > 0.55) return this.grab(); } else this.hideFound = Math.max(0, this.hideFound - dt * 0.5); }
    if (this.t0 > this.lean + 0.9) this.nextPatrol();
  }
  // Its head stays out of the furniture: until the crown is under the hem, the face keeps to the outside of the edge and the feet shuffle back for it. Returns how far to give way.
  crowd(h, dt) {
    if (h?.hem === undefined) return 0; const [px, pz] = h.mouths[0].p, [ix, iz] = h.mouths[0].in, l = Math.hypot(ix - px, iz - pz), H = this.head, s = ((H.x - ix) * (ix - px) + (H.z - iz) * (iz - pz)) / l, need = H.y + 0.13 > h.hem ? s + 0.17 : 0;
    return need > 0 ? Math.min(need, Math.max(0.02, need * 14 * dt) + 1.5 * dt) : 0;
  }
  doGrab(dt, p) {
    const B = this.body, W = B.want, P = this.pos, e = p.eye || V(p.pos.x, p.pos.y + 1.4, p.pos.z), k = smooth(this.t0 / 0.32), g = this.grabDir, hid = !!this.pull;
    const R = lerp(0.92, 0.72, smooth(this.t0 / GRAB_TIME)), tx = e.x + g.x * R, tz = e.z + g.z * R; if (!hid) { P.x = lerp(this.grabFrom.x, tx, k); P.z = lerp(this.grabFrom.z, tz, k); } else { const q = smooth(this.t0 / 0.6) * (this.pull.kind === 'under' ? 0.5 : 0.55), x = this.grabFrom.x + g.x * q, z = this.grabFrom.z + g.z * q; const m = this.pull.mouths[0], l = Math.hypot(m.p[0] - m.in[0], m.p[1] - m.in[1]); this.back = (this.t0 <= dt ? 0 : this.back || 0) + this.crowd(this.pull, dt); const bx = (m.p[0] - m.in[0]) / l * this.back, bz = (m.p[1] - m.in[1]) / l * this.back; if (this.G.world.walkable(x + bx, z + bz, lv(P.level))) { P.x = x + bx; P.z = z + bz; } }   // backing away, bringing you out with it
    this.turn(yawTo(-g.x, -g.z), dt, 12); B.vel.set(0, 0, 0);
    if (!hid && p.yaw != null) p.yaw += angDiff(yawTo(g.x, g.z), p.yaw) * Math.min(1, dt * 12); // the head is wrenched round to face it
    B.faceAt(clamp(e.y - P.y + 0.1, 0.35, 1.9)); W.lean += 0.12; W.look = e; W.twitch = 0.25; W.tense = 1; W.roll = Math.sin(this.t0 * 2.2) * 0.18; const u = V(-g.x, 0, -g.z), r = V(-u.z, 0, u.x), c = smooth((this.t0 - 0.55) / 0.8);
    const under = this.pull?.kind === 'under' ? 1 : 0; B.reach('L', V(e.x + g.x * 0.2, e.y - 0.13 - under * 0.14, e.z + g.z * 0.2).addScaledVector(r, -0.17 - under * 0.12), V(0, 0.75, 0).add(r.clone().multiplyScalar(0.25)).add(u.clone().multiplyScalar(0.6)), u, 1, 0.35);
    B.reach('R', V(e.x + g.x * lerp(0.3, 0.13, c), e.y - lerp(0.2, 0.09, c), e.z + g.z * lerp(0.3, 0.13, c)).addScaledVector(r, lerp(0.24, 0.05, c)), V(0, 1, 0).add(r.clone().multiplyScalar(-0.35 * c)), u, 1, lerp(0.1, 0.3, c));
    if (this.t0 > 6) this.setState('listen'), this.stop = 2;
  }
  doLurk(dt, p) {
    const B = this.body, W = B.want, P = this.pos, e = this.entry, d = e.def, c = e.center, n = V(this.inX, 0, this.inZ), r = V(-n.z, 0, n.x), T = this.t0, side = this.lurkSide;
    if (this.probe) return this.doProbe(dt, p);
    // rise out of the dark, drift to the glass, press a hand to it
    const gx = c.x - n.x * 0.62 + r.x * side * 0.12, gz = c.z - n.z * 0.62 + r.z * side * 0.12, sp = 0.55, dx = gx - P.x, dz = gz - P.z, D = Math.hypot(dx, dz), gy = P.y;
    if (D > 0.02) { const s = Math.min(D, sp * dt * clamp(D * 2.5, 0.2, 1)); P.x += dx / D * s; P.z += dz / D * s; B.vel.set(dx / D * s / dt, 0, dz / D * s / dt); } else B.vel.set(0, 0, 0);
    this.turn(yawTo(n.x, n.z), dt, 2); const near = smooth((0.9 - D) / 0.7), glassTop = d.y1, fy = clamp(d.kind === 'extdoor' ? 1.72 : Math.min(glassTop - 0.22, 1.74), 0.9, 1.85); if (near > 0) { B.faceAt(lerp(1.85, fy, near)); W.lean += 0.06 * near; }
    const see = p && !p.hidden && !this.G.world.blocked(this.head.x, this.head.y, this.head.z, p.eye.x, p.eye.y, p.eye.z, 'sight') && (p.torchOn || p.lit > 0.2 || Math.hypot(p.pos.x - P.x, p.pos.z - P.z) < 3);
    W.look = see ? p.eye : V(c.x, 1.1 + Math.sin(T * 0.45) * 0.5, c.z).addScaledVector(n, 2.5).addScaledVector(r, Math.sin(T * 0.62) * 2.4); W.twitch = see ? 0.15 : 1.1; W.roll = Math.sin(T * 0.5) * 0.35 * near;
    if (near > 0.5) {
      const g = -0.135, hy = clamp(fy - 0.2, d.y0 + 0.1, d.y1 - 0.2), wide = Math.min(d.w / 2 - 0.12, 0.42); const L = side > 0 ? 'L' : 'R', sg = L === 'L' ? -1 : 1;
      B.reach(L, V(c.x, gy * 0 + hy, c.z).addScaledVector(n, g).addScaledVector(r, sg * wide * 0.8), V(0, 1, 0).add(r.clone().multiplyScalar(sg * 0.22)), n, 1, 0.02);
      const o = L === 'L' ? 'R' : 'L', drag = (T * 0.23) % 1; if (T > 4) { B.reach(o, V(c.x, hy - 0.05 - drag * 0.3, c.z).addScaledVector(n, g).addScaledVector(r, -sg * wide * (0.65 + 0.15 * Math.sin(T * 0.7))), V(0, 1, 0).add(r.clone().multiplyScalar(-sg * 0.3)), n, 1, 0.18); }
      this.lurkSound -= dt; if (this.lurkSound <= 0) { this.lurkSound = rnd(1.3, 3.4); const sc = Math.random() < 0.45; this.snd(sc ? 'scratch' : 'tap', rnd(0.6, 1), rnd(0.9, 1.1), c); this.tapT = sc ? 0 : 0.7; if (Math.random() < 0.25) this.snd('alien_click', 0.5); }
      this.tapT = (this.tapT || 0) - dt; B.arm[L].tap = this.tapT > 0 ? 1 : 0;
    }
  }

  // Stands at a boarded opening and works its fingers along the slits. It cannot get in this way, and does not try.
  doProbe(dt, p) {
    const B = this.body, W = B.want, P = this.pos, e = this.entry, d = e.def, c = e.center, n = V(d.nx, 0, d.nz), r = V(-n.z, 0, n.x), Q = this.probe, b = e.boards[Q.b] || e.boards[0]; const gx = c.x - n.x * 0.5, gz = c.z - n.z * 0.5, D = Math.hypot(gx - P.x, gz - P.z);
    if (D > 0.02) { const s = Math.min(D, 0.7 * dt * clamp(D * 2.5, 0.2, 1)); B.vel.set((gx - P.x) / D * s / dt, 0, (gz - P.z) / D * s / dt); P.x += (gx - P.x) / D * s; P.z += (gz - P.z) / D * s; } else B.vel.set(0, 0, 0);
    this.turn(yawTo(n.x, n.z), dt, 2); W.twitch = 0.1; W.roll = 0.3; const y = b ? b.group.position.y + (b.planks[1]?.position.y ?? 0) - 0.1 : 1.3; B.faceAt(clamp(y + 0.28, 0.9, 1.8)); W.look = p?.eye || V(c.x + n.x * 2, 1.2, c.z + n.z * 2);
    if (D < 0.35) { Q.t += dt; const u = Math.sin(Q.t * 0.55) * Math.min(0.4, d.w / 2 - 0.16), out = e.open ? 0.115 : -0.05; for (const s of ['L', 'R']) { const g = s === 'L' ? -1 : 1; B.reach(s, V(c.x, y + (g > 0 ? 0.02 : -0.02), c.z).addScaledVector(n, s === Q.hand ? out : -0.1).addScaledVector(r, s === Q.hand ? u : g * 0.36), s === Q.hand ? n.clone().addScaledVector(r, 0.25 * Math.cos(Q.t * 0.55)) : V(0, 1, 0), s === Q.hand ? V(0, -1, 0) : n, 1, s === Q.hand ? 0.16 : 0.04); } B.arm[Q.hand].tap = Math.sin(Q.t * 1.3) > 0.4 ? 1 : 0; }
    Q.s -= dt; if (Q.s <= 0 && D < 0.35) { Q.s = rnd(2.6, 4); this.snd('plank_test', 1, 1, c); e.rattle?.(0.3); if (Math.random() < 0.4) this.snd('alien_sniff', 0.7); }
  }

  // ---------- crossing a window or a doorway ----------
  makeCross(e, from, to, inward) { const d = e.def, win = d.kind === 'window'; return { e, t: 0, from: { ...from }, to: { x: to.x, z: to.z }, inward, win, dur: win ? 3.6 : 2.4, sill: d.y0, top: d.y1, dx: d.nx * (inward ? 1 : -1), dz: d.nz * (inward ? 1 : -1), y0: this.pos.y, y1: inward ? (e.inside.y ?? 0) : (e.outside.y ?? 0), c: e.center, opened: e.open }; }
  doCross(dt) {
    if (!this.cross) { const i = this.entry.inside; this.cross = this.makeCross(this.entry, this.crossFrom, this.walkNear(i.x, i.z, 0, 1.2) || i, true); } // furniture may stand under the window
    const X = this.cross, B = this.body, W = B.want, P = this.pos; const u = V(X.dx, 0, X.dz), r = V(-u.z, 0, u.x), c = V(X.c.x, 0, X.c.z);
    if (X.inward && !X.opened) { X.wind = (X.wind || 0) + dt; W.lean = 0.2; W.look = X.c; B.vel.set(0, 0, 0); this.turn(yawTo(u.x, u.z), dt, 5); const k = smooth(X.wind / 0.45); for (const s of ['L', 'R']) B.reach(s, V(c.x, clamp(1.45, X.sill + 0.2, 1.6), c.z).addScaledVector(u, X.wind > 0.42 ? -0.05 : -0.42 + 0.1 * k).addScaledVector(r, s === 'L' ? -0.22 : 0.22), V(0, 1, 0), u, 1, X.wind > 0.42 ? 0.1 : 0.7);
      if (X.wind > 0.5) { X.opened = true; if (!X.e.open) X.e.breakOpen?.(); this.snd(X.win ? 'glass_break' : 'thud', 1, 1, X.c); this.snd('alien_croak', 0.8); } return; }
    X.t += dt; const k = clamp(X.t / X.dur); this.turn(yawTo(u.x, u.z), dt, 6); W.look = V(P.x, 0.9, P.z).addScaledVector(u, 2.5); W.twitch = 0.5;
    if (!X.win) { const s = smooth(k), ox = P.x, oz = P.z; P.x = lerp(X.from.x, X.to.x, k); P.z = lerp(X.from.z, X.to.z, k); P.y = lerp(X.y0, X.y1, s); B.vel.set((P.x - ox) / dt, 0, (P.z - oz) / dt); W.lean = 0.75 * Math.sin(Math.PI * clamp(k)) + 0.3; W.height = 0.93; k < 0.55 ? B.reach('R', V(c.x, 1.3, c.z).addScaledVector(r, 0.4), V(0, 1, 0).addScaledVector(u, 0.4), r, 1, 0.4) : B.relax(); }
    else {
      // signed distance along the crossing, measured from the wall line
      const a0 = (X.from.x - c.x) * u.x + (X.from.z - c.z) * u.z, a1 = (X.to.x - c.x) * u.x + (X.to.z - c.z) * u.z, l0 = (X.from.x - c.x) * r.x + (X.from.z - c.z) * r.z, l1 = (X.to.x - c.x) * r.x + (X.to.z - c.z) * r.z;
      const key = (ks, q) => { let i = 0; while (i < ks.length - 2 && q > ks[i + 1][0]) i++; return lerp(ks[i][1], ks[i + 1][1], smooth((q - ks[i][0]) / (ks[i + 1][0] - ks[i][0]))); };
      const hip = key([[0, a0], [0.2, -0.5], [0.52, 0.02], [0.8, 0.52], [1, a1]], k), lat = key([[0, l0], [0.2, 0], [0.8, 0], [1, l1]], k), gy = lerp(X.y0, X.y1, smooth((k - 0.3) / 0.4));
      const H = X.sill + 0.24, hy = key([[0, 0.98], [0.2, 0.9], [0.45, H], [0.6, H], [0.8, 0.55], [1, 0.98]], k), hz = -0.09 * Math.min(B.cur.lean, 1.4);
      P.x = c.x + u.x * hip + r.x * lat; P.z = c.z + u.z * hip + r.z * lat; P.y = gy; B.vel.set(0, 0, 0); B.hipY = hy; W.height = 1; W.lean = key([[0, 0.4], [0.22, 0.9], [0.48, 1.62], [0.7, 1.5], [0.86, 0.9], [1, 0.4]], k); W.look = V(P.x, P.y + 0.5 + 0.9 * k * k, P.z).addScaledVector(u, 2.2);
      // hands: sill first, then the floor on the far side
      const near = X.inward ? 1 : -1; for (const s of ['L', 'R']) { const g = s === 'L' ? -1 : 1, kk = k - (s === 'L' ? 0 : 0.06); if (kk < 0.1) B.relax(s); else if (kk < 0.44) B.reach(s, V(c.x, X.sill + 0.05, c.z).addScaledVector(u, 0.02).addScaledVector(r, g * 0.24), u.clone().addScaledVector(r, g * 0.2), V(0, -1, 0), 1, 0.45); else if (kk < 0.86) B.reach(s, V(c.x, X.y1 + 0.1, c.z).addScaledVector(u, 0.72).addScaledVector(r, g * 0.26), u.clone().addScaledVector(r, g * 0.35), V(0, -1, 0), 1, 0.06); else B.relax(s); }
      // feet: one leg over the sill, then the other
      B.footTilt = { L: 0, R: 0 }; for (const s of ['L', 'R']) { const g = s === 'L' ? -1 : 1, st = s === 'L' ? 0.3 : 0.46, q = clamp((k - st) / 0.34), out = -0.42, inn = s === 'L' ? 0.42 : 0.3, m = smooth(q), a = k < 0.2 ? lerp(a0, out, smooth(k / 0.2)) : k > 0.86 ? lerp(inn, a1, smooth((k - 0.86) / 0.14)) : lerp(out, inn, m), arc = Math.sin(Math.PI * m); const lift = k < 0.2 ? Math.abs(Math.sin(k * 31.4 + (g > 0 ? 1.57 : 0))) * 0.07 : 0;
        const y = lerp(X.y0, X.y1, m) + Math.max(arc * (X.sill + 0.06), 0) + lift, lt = (k > 0.86 ? lerp(0, l1, smooth((k - 0.86) / 0.14)) : k < 0.2 ? lerp(l0, 0, smooth(k / 0.2)) : 0); (B.footLock[s] ||= V()).set(c.x + u.x * a + r.x * (g * 0.115 + lt), y, c.z + u.z * a + r.z * (g * 0.115 + lt)); B.footTilt[s] = arc * 0.5; if (q >= 1 && !X['f' + s]) { X['f' + s] = 1; this.snd('step_alien', 0.9, 0.9, B.footLock[s]); } }
      if (k > 0.3 && !X.crunch) { X.crunch = 1; this.snd('creak', 0.7, 0.8, X.c); }
    }
    if (k >= 1) { B.hipY = null; for (const s of ['L', 'R']) if (B.footLock[s]) { B.foot[s].p.copy(B.footLock[s]); B.footLock[s] = null; } B.footTilt = null; B.relax(); P.level = 0; if (this.state === 'exit') return this.despawn(); this.age = 0; if (this.leaving) return this.goLeave(); this.setState('listen'); this.stop = rnd(1.6, 2.6); this.roomFresh = true; this.visited[roomAt(P.x, P.z)?.id] = 1; }
  }
}
