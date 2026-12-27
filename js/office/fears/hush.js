// Being heard. A thing with no eyes and no head: one long fold of the grey felt that lines the partitions of an office. On both ends it stops in a ruff of stiff pleats with a dry skin drawn over a hoop, like a drum, and beside each is a hand.
// It goes end over end, lays a skin on the floor, on a wall, on the glass, and is still for as long as it listens. The skin is blank. When it hears something the skin trembles. When it hears you breathe, it is drawn in and let out where a mouth would be, in time with you.
// The rule: it comes to where a sound was, not to you. So: be quiet, or let something else make a noise, somewhere else. When it stands beside you, hold your breath, and the skin lies flat again.
// How loud you are can be seen: small drums grow on the walls, and every noise runs over them from where it was made. Where it is itself, they lie flat. And it eats sound: when you no longer hear your own steps, it is next to you.
// By and by the building goes quiet, one machine after another, until you are the only thing in it that makes a noise. It comes where no lamp burns. The bodies are in hush-body.js.
import * as THREE from 'three';
import { Fear } from './base.js';
import * as P from '../plan.js';
import { Listener, Shells, Litter, KINDS, SHELLS } from './hush-body.js';
const { clamp, lerp, ss } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt)), R = Math.random, pick = a => a[Math.floor(R() * a.length)], hyp = Math.hypot;
export const INFO = { id: 'hush', label: 'being heard', rule: 'Be quiet. It comes to where the sound was.', face: 'Make a noise. Let it listen to you.', caught: { head: 'Heard', text: ['It folded itself round the sound you made, until there was no sound.', 'Your last breath was not wasted. Somebody was waiting for it.', 'The recording goes on for eleven minutes. There is nothing on it.'] }, faced: 'It listened to you for as long as it wanted. Nobody here had done that.' };
// what else in the building makes a noise it goes to
const LURE = { phone_ring: 1.15, print_line: 1.1, vending_drop: 0.85, lift_ding: 0.7, lift_doors: 0.6, door_office_open: 0.42, door_office_close: 0.6, door_handle: 0.4, chair_roll: 0.5, o_sting_big: 0, take_item: 0.3, tile_shift: 0.4 };
const HUSHED = [['aircon', 1], ['fridge', 1], ['server_fan', 2], ['printer_idle', 2], ['hum_panel', 2], ['drip', 3]], REACH = 22;     // loud 1 is heard this many metres away
const NAV = 0.25, NX = Math.ceil(43 / NAV), NZ = Math.ceil(20 / NAV);                 // the grid of world.js
const UP = V(0, 1, 0), DOWN = V(0, -1, 0), EXIT = 52;                    // how many of the small drums belong to the last corridor
// the breaths of the catch: [from, to, how deep], and how near it is before the first and after each
const GASPS = [{ air: [[0.30, 0.78, 0.75], [0.78, 1.16, 0.95], [1.16, 1.62, 1.25]], at: [0.56, 0.45, 0.35, 0.21] }, { air: [[0.62, 1.10, 0.9], [1.10, 1.62, 1.25]], at: [0.52, 0.40, 0.21] }, { air: [[0.86, 1.62, 1.35]], at: [0.40, 0.19] }];

export class Hush extends Fear {
  static load(out) { return [async () => { const r = await fetch('assets/office/hush-body.bin'); if (!r.ok) throw new Error('hush-body.bin ' + r.status); out.hush = await r.arrayBuffer(); }]; }
  constructor(scene, assets, world) {
    super(scene, assets, world, INFO); this.body = new Listener(this.group, assets.office.hush); this.shells = new Shells(this.group); this.litter = new Litter(this.group);
    this.m = 'away'; this.T = 0; this.root = V(); this.foot = 0; this.queue = []; this.mute = {}; this.opened = []; this.omens = 0; this.at = []; this.deaths = 0; this.clean();
  }
  get P() { return this.G.player; }
  // ---------- the lamps ----------
  // The story puts out the lamps where it hunts (director.js, dim). This is for those that burn on: never does it stand whole under one of them. It takes no order away from anybody: a lamp keeps the goal it has, and only shines less than that, so when it has gone they come back by themselves, one by one
  lamps(dt) {
    const W = this.world, D = this.dim ||= new Map(), r = this.root, p = this.P.pos, on = this.body.on && !this.guest && !this.facing && !this.G.director?.owned?.() && this.m !== 'up' && this.m !== 'fold', low = 0; this.dimT = (this.dimT || 0) - dt; let next = null, back = null;
    for (const l of W.lamps) { const d = hyp(l.x - r.x, l.z - r.z), q = D.get(l), wide = this.state === 'hunt' ? 3.4 : 5.6; if (on && d < wide) { if (!q?.out) { if (l.k < 0.05 || l.goal < 0.02) D.set(l, { k: q?.k ?? 1, out: true }); else if (!next || d < next.d) next = { l, d }; } } else if (q?.out && (!on || d > wide + 1.6) && (!back || d > back.d)) back = { l, d, q }; }
    if (this.dimT <= 0 && (next || back)) { this.dimT = next ? 0.34 : 0.6; if (next) { const l = next.l, q = D.get(l); D.set(l, { k: q?.k ?? 1, out: true }); if (hyp(l.x - p.x, l.z - p.z) < 14) this.snd('panel_off', 'panel_off', { pos: V(l.x, 2.6, l.z), gain: 0.5, rate: 0.85 }); } else back.q.out = false; }
    for (const [l, q] of D) { q.k = damp(q.k, q.out ? low : 1, q.out ? 13 : 2.2, dt); if (!q.out && q.k > 0.99) { D.delete(l); continue; } const k = Math.min(l.k, l.goal * q.k); if (k !== l.k) { l.k = k < 0.004 ? 0 : k; l.glow?.(l.k); } }
  }
  // The last corridor: one lamp burns, over the door out, and your torch is failing. So it comes as an outline against that door, and only within two metres of you is there light on the skin
  way(dt) {
    const W = this.world, p = this.P, calm = this.G.settings.calm; if (!this.facing) { this.tk = 1; this.lit0 = false; return; }
    if (!this.lit0) { this.lit0 = true; const L = W.pickLamps('exit'), z = L.reduce((a, b) => b.x > a.x ? b : a); this.exitWere = L.map(l => [l, l.goal, l.k, l.rate, l.flicker]); W.light('exit', calm ? 0.25 : 0, { rate: 6 }); W.light(z.n, 0.95, { rate: 1.6 }); this.snd('panel_die', 'panel_off', { pos: V(L[0].x, L[0].y, L[0].z), gain: 0.6 }); }
    if (!calm && this.state === 'face') for (const [l] of this.exitWere) if (l.x < 40) { const g = this.body.on && l.x > this.root.x + 2.1 && this.faced < 1 ? 0.42 : 0; if (l.goal !== g) W.light(l.n, g, { rate: g ? 1.6 : 6 }); }      // those that it has left behind it come on again, weakly: never one over it, or before it
    const E = this.end(1 - this.foot), d = this.body.on ? E.p.distanceTo(p.eye) : 9, low = calm ? 0.45 : 0.07, to = this.faced >= 1 || this.state === 'grab' ? 1 : lerp(low, calm ? 0.8 : 0.6, ss(2.1, 1.1, d)); this.tk = damp(this.tk ?? 1, to, to > this.tk ? 3 : 1.5, dt); if (this.tk < 0.995) { p.torch.intensity *= this.tk; if (p.fill) p.fill.intensity *= this.tk; }
  }
  // ---------- your breath ----------
  // near it you hear yourself, and it moves the skin: 1 drawn in, a little below 0 let out. Held: nothing
  breath(dt, rate, much, own = false) {
    const p = this.P, was = this.bp || 0; if (p.breathHeld && !own) { this.bp = 0; return 0; } this.bp = was + dt * rate; if (!was) this.snd('_in', '_in', { gain: 0.35 + 0.5 * much, rate: clamp(0.6 + rate * 0.6, 0.62, 1.75) }); else if (was < 0.46 && this.bp >= 0.46) this.snd('_out', '_out', { gain: 0.3 + 0.4 * much, rate: clamp(0.6 + rate * 0.6, 0.62, 1.75) }); if (this.bp >= 1) this.bp = 0; const u = this.bp;
    return u < 0.46 ? ss(0, 0.42, u) : lerp(1, -0.3, ss(0.46, 0.78, u)) + 0.3 * ss(0.82, 1, u);
  }
  clean() { this.tileBack(); Object.assign(this, { goal: null, want: 0, sus: 0, visits: 0, next: 9, heardN: 0, near: 0, om: null, step: null, tile: null, busy: 0, seed: [], fold: 0, passes: 0, called: false, sated: 0, waitT: 0, cam0: null, throwing: null, phoneT: 0, sinceMe: 99, dread: 0 }); this.queue.length = 0; }
  snd(name, or, o = {}) { const A = this.G?.audio; if (!A) return; const f = A.play._base || A.play; try { const own = A.bank?.[name]; return f.call(A, own ? name : or, own ? { ...o, rate: 1 } : o); } catch { /* a sound that is not made yet */ } }

  // ---------- what it hears ----------
  // Everything that is played at a place can be heard by it, and what you hear of yourself gets dull when it is near. The wrap goes away with reset(), and is dead as soon as there is another world
  wrap(on) {
    const A = this.G?.audio; if (!A) return; if (!on) { if (A.play._own === this) A.play = A.play._base; return; } if (A.play._own === this) return; const base = A.play._base || A.play, me = this;
    const f = function (n, o) { if (me.G?.world === me.world && me.active) { const k = LURE[n]; if (k && o?.pos) me.event(o.pos.x, o.pos.z, k * Math.min(1.1, o.gain ?? 1), 'thing'); if (me.near > 0.02 && (n.startsWith?.('step_') || n === 'crawl' || n === 'rustle')) o = { ...o, gain: (o?.gain ?? 1) * (1 - 0.9 * me.near) }; } return base.call(this, n, o); }; f._base = base; f._own = this; A.play = f;
  }
  // the machines it has silenced (k 0..1 of what they were), and gives back
  machines(dt) {
    const A = this.G.audio; for (let i = 0; i < HUSHED.length; i++) { const [n, l] = HUSHED[i], to = (this.level >= l && !this.guest || this.om?.k === 'quiet' || this.fold && this.T < 1 + i * 0.9 ? 0 : 1) * (1 - 0.92 * this.near), q = this.mute[n]; if (!q && to > 0.98) continue; const m = q || (this.mute[n] = { k: 1, was: A.asked?.has(n) ? A.loops[n] : null }); m.k = damp(m.k, to, to < m.k ? 1.3 : 0.7, dt); if (m.k > 0.985 && to > 0.98) this.free(n); else A.set(n, (m.was ?? 1) * m.k); }
    const all = this.level >= 3 && !this.guest; if (all !== !!this.dead) { this.dead = all; all ? A.dead?.(5) : A.alive?.(6); }
  }
  free(n) { const A = this.G.audio, m = this.mute[n]; if (!m) return; delete this.mute[n]; A.set(n, m.was ?? 0); if (m.was === null) A.asked?.delete(n); }
  // a noise: 0..1. The drums turn from there outwards, and if it is near enough it hears it too
  event(x, z, loud, who = 'you') {
    const t = this.G.t; if (loud < 0.05) return; this.shells.hear(x, z, t, Math.min(1.1, loud)); if (who === 'you') { this.sinceMe = 0; this.last = { x, z }; } if (this.facing) { if (who === 'you' && loud > 0.45) this.call(x, z); return; }
    if (this.m === 'away' || this.m === 'grab' || this.m === 'up') return; const b = this.root, d = hyp(x - b.x, z - b.z); if (this.sated > 0 && (who === 'you' ? loud < 0.34 : hyp(x - this.P.pos.x, z - this.P.pos.z) < 2.5)) return; const wall = d > 1.5 && this.world.blocked(b.x, 1.4, b.z, x, 1.4, z, 'sight') ? 0.62 : 1; if (d > loud * REACH * wall * (this.guest ? 0.7 : 1)) return;
    this.queue.push({ at: t + 0.12 + d / 9, x, z, k: loud * wall / (1 + d * 0.07), loud, who, d });
  }
  hear(pos, loud) { if (loud >= 0.99 && this.active && this.G.t > (this.given || 0)) { this.given = this.G.t + 2; this.event(pos.x, pos.z, 1); } }        // the other fear has given you away
  // what you do: a step, a door, a gasp. p.noise jumps up and dies away
  listen(dt) {
    const p = this.P, n = p.noise; if (n > this.heardN + 0.03 && n > 0.05) this.event(p.pos.x, p.pos.z, n); this.heardN = p.noise; this.sinceMe += dt; const S = this.litter.list; if (p.moving > 0.05 || p.running) for (const o of S) { if (o.flat < 1 || o.y > 0.05) continue; const K = KINDS[o.k], d = hyp(p.pos.x - o.x, p.pos.z - o.z); if (d > K.r + 0.07) continue;
      const k = p.running ? 1.15 : p.stance === 'stand' ? 1 : p.stance === 'crouch' ? 0.55 : 0.3, l = Math.min(1, K.loud * k); o.flat = o.k === 'paper' ? 0.45 : o.k === 'cup' ? 0.3 : 0.55; o.x += (o.x - p.pos.x) * 0.2; o.z += (o.z - p.pos.z) * 0.2; this.litter.draw(o); p.noise = Math.max(p.noise, l); this.heardN = p.noise; this.snd(K.say, K.or, { pos: V(o.x, 0.03, o.z), gain: 0.5 + 0.7 * k, rate: 0.93 + R() * 0.14 }); this.event(o.x, o.z, l); p.kick?.(0.012, 0, 0); }
    for (let i = this.queue.length - 1; i >= 0; i--) if (this.G.t >= this.queue[i].at) this.heard(this.queue.splice(i, 1)[0]);
  }
  // the sound has reached it
  heard(q) {
    if (!this.body.on || ['away', 'grab', 'up', 'wind'].includes(this.m)) return; this.flare = Math.max(this.flare || 0, clamp(q.k * 1.5)); if (this.m === 'feel') { if (q.who === 'you' && q.d < 3.4) { this.sus += q.loud * 1.5; return; } if (q.k < this.want + 0.12 || q.d <= 3) return; }
    if (this.m === 'door' && q.who === 'you') { this.dr.heard = (this.dr.heard || 0) + (this.dr.on ? 0.25 + q.loud * 0.6 : 0); return; }
    if (q.k < this.want * 0.75) return; this.want = q.k; const was = this.m; this.goal = { x: q.x, z: q.z, who: q.who, k: q.k, loud: q.loud }; if (was !== 'go') { this.set('turn'); this.turnT = lerp(1, 0.55, clamp(q.k)); }
  }
  set(m) { this.m = m; this.T = 0; }

  // ---------- the way there ----------
  // How far every free cell is from one place, found by flooding: about a millisecond for the whole floor, kept while the place stays the same. From anywhere one only has to go downhill
  flood(x, z, key = 'to') {
    const W = this.world, a = W.standNear(x, z), K = this.fl ||= {}, q = K[key] ||= { d: new Uint16Array(NX * NZ), t: -9, c: -1 }; if (!a) return null; const c = Math.floor(a.x / NAV) + Math.floor(a.z / NAV) * NX; if (q.c === c && !W.navOld && this.age - q.t < 1.2) return q; q.c = c; q.t = this.age; const F = W.nav(), D = q.d, Q = this.fq ||= new Int32Array(NX * NZ); D.fill(0); D[c] = 1; Q[0] = c; let h = 0, n = 1;
    while (h < n) { const u = Q[h++], v = D[u] + 1, i = u % NX; for (const s of [-1, 1, -NX, NX]) { const w = u + s; if (w < 0 || w >= D.length || D[w] || !F[w] || s === 1 && i === NX - 1 || s === -1 && !i) continue; D[w] = v; Q[n++] = w; } } return q;
  }
  reach(q, x, z) { const a = q && this.world.standNear(x, z, 0.8); return a ? q.d[Math.floor(a.x / NAV) + Math.floor(a.z / NAV) * NX] : 0; }
  // from (x, z) at most `len` downhill, as far as one can go in a straight line
  down(q, x, z, len) {
    const W = this.world, a = W.standNear(x, z, 1); if (!a) return null; let c = Math.floor(a.x / NAV) + Math.floor(a.z / NAV) * NX, best = null; const D = q.d; if (!D[c]) return null; const from = W.canStand(x, z) ? { x, z } : a;
    for (let i = 0; i < 9 && D[c] > 1; i++) { let b = c; for (const s of [-1, 1, -NX, NX, NX + 1, NX - 1, 1 - NX, -1 - NX]) if (D[c + s] && D[c + s] < D[b]) b = c + s; if (b === c) break; c = b; const p = { x: (c % NX + 0.5) * NAV, z: (Math.floor(c / NX) + 0.5) * NAV }; if (hyp(p.x - x, p.z - z) > len) break; if (!best || W.clear(from, p)) best = p; } return best || from;
  }

  // ---------- how it moves: end over end ----------
  end(i) { return this.body.ends[i]; }
  put(x, z, yaw = R() * 6.28) { const B = this.body, dx = Math.sin(yaw), dz = Math.cos(yaw); B.side = 1; this.foot = 0; this.step = null; [0, 1].forEach(i => { const s = i ? 0.5 : -0.5, E = B.ends[i]; E.p.set(x + dx * s, 0.01, z + dz * s); E.m.copy(DOWN); E.up.set(dx * (i ? 1 : -1), 0, dz * (i ? 1 : -1)); E.open = E.openTo = 0.9; E.press = 1; E.trem = E.face = E.maw = E.reach = E.tuck = 0; }); this.root.copy(B.ends[0].p); B.show(true); B.lift = 0; this.d0 = V(dx, 0, dz); }
  // the end that is not standing goes over the other one and is laid down on (x, z)
  over(x, z, secs) { const f = 1 - this.foot, E = this.end(f), S = this.end(this.foot), d = V(x - S.p.x, 0, z - S.p.z); if (d.lengthSq() < 1e-4) d.copy(this.d0); d.normalize(); this.step = { k: 'over', e: f, t: 0, T: secs, p0: E.p.clone(), p1: V(x, 0.01, z), d, side: this.body.side, m0: E.m.clone(), u0: E.up.clone(), flat: E.m.y < -0.9 }; }
  // an end is moved to a place, its mouth to m (up: its top). lift: how far it bows out on the way
  to(e, p, m, up, secs, lift = 0.2) { const E = this.end(e); this.step = { k: 'to', e, t: 0, T: secs, p0: E.p.clone(), p1: p.clone(), m0: E.m.clone(), m1: m.clone(), u0: E.up.clone(), u1: up.clone(), lift }; }
  // While you look at it, it does not turn over. It stands behind its skin, and the skin comes nearer: a short, dragging step, and it is still again
  slide(x, z, secs) { const S = this.end(this.foot); this.step = { k: 'slide', e: this.foot, t: 0, T: secs, p0: S.p.clone(), p1: V(x, 0.01, z) }; }
  moveStep(dt) {
    const s = this.step; if (!s) return false; s.t += dt / s.T; const u = clamp(s.t), B = this.body, E = this.end(s.e), q = ss(0, 1, u);
    if (s.k === 'slide') { E.p.lerpVectors(s.p0, s.p1, q); E.p.y = 0.01 + 0.05 * Math.sin(Math.PI * q); E.press = damp(E.press, 0.5, 10, dt); this.root.copy(E.p); this.upright(dt, s.p1); if (u >= 1) { this.step = null; E.p.y = 0.01; this.root.copy(E.p); this.pat(E.p, 0.5); return false; } return true; }
    if (s.k === 'over') { const a = q * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), h = 1.72 * Math.sin(Math.PI * q) ** 0.9; E.p.lerpVectors(s.p0, s.p1, q); E.p.y = 0.01 + h + s.p0.y * (1 - q) * (s.flat ? 0 : 1); E.m.set(-n * s.d.x, -c, -n * s.d.z); E.up.set(-c * s.d.x, n, -c * s.d.z).multiplyScalar(s.side); if (!s.flat) { const k = ss(0, 0.3, u); E.m.lerpVectors(s.m0, E.m, k).normalize(); E.up.lerpVectors(s.u0, E.up, k).normalize(); } B.side = s.side * Math.cos(Math.PI * q); E.press = damp(E.press, u > 0.93 ? 1 : 0, 22, dt); E.openTo = lerp(0.32, 0.95, Math.abs(q - 0.5) * 2); }
    else { E.p.lerpVectors(s.p0, s.p1, q); E.m.lerpVectors(s.m0, s.m1, q).normalize(); E.up.lerpVectors(s.u0, s.u1, q); E.p.addScaledVector(E.m, -s.lift * Math.sin(Math.PI * q)); if (E.p.y < 0.01) E.p.y = 0.01; E.press = damp(E.press, 0, 14, dt); }
    if (u >= 1) { this.step = null; if (s.k === 'over') { B.side = -s.side; this.foot = s.e; this.root.copy(E.p); this.pat(E.p, 1); } else this.pat(E.p, 0.6); return false; } return true;
  }
  // the free end before it at the height of a face, turned to whoever it comes to
  upright(dt, g) { const E = this.end(1 - this.foot), r = this.root, p = this.P.pos, T = this._ut ||= V(), M = this._um ||= V(); M.set(p.x - r.x, 0, p.z - r.z); if (M.lengthSq() < 0.01) M.set(g.x - r.x, 0, g.z - r.z); M.y = 0.02; M.normalize(); T.set(r.x + M.x * 0.34, 1.5, r.z + M.z * 0.34); this.ease(E, T, M, dt, 4); E.openTo = 1.02; }
  watched() { const E = this.end(1 - this.foot), r = this.root; return this.distance() < 15 && (this.seen(r.x, 1.1, r.z, 15) > 0 || this.seen(r.x, 0.3, r.z, 15) > 0 || this.seen(E.p.x, Math.max(0.2, E.p.y), E.p.z, 15) > 0); }
  pat(p, k) { const d = hyp(p.x - this.P.pos.x, p.z - this.P.pos.z); if (d < 14) this.snd('hush_lay', 'crawl', { pos: p.clone(), gain: 0.42 * k * (this.guest ? 0.7 : 1), rate: 0.72 + R() * 0.1 }); this.world.shake?.(0.02); }
  // along the floor to (x, z) at so many metres a second. true when it stands at most `stop` from it, null when there is no way
  walk(dt, x, z, speed, stop = 0.5) {
    if (this.moveStep(dt)) return false; const r = this.root; if (hyp(x - r.x, z - r.z) <= stop) return true; const w = this.flood(x, z); if (!this.reach(w, r.x, r.z)) return null;
    let q = this.down(w, r.x, r.z, speed > 2 ? 1.25 : 1.02); if (!q) return null;
    { const p = this.P.pos, d = hyp(q.x - p.x, q.z - p.z); if (d < 0.7 && this.m !== 'roam') { const k = hyp(p.x - r.x, p.z - r.z); if (k < 1.3) return true; q = { x: p.x + (r.x - p.x) * 0.85 / k, z: p.z + (r.z - p.z) * 0.85 / k }; } }      // it never stands on you
    const l = hyp(q.x - r.x, q.z - r.z); if (l < 0.12) return true;
    // in your sight it waits until the lamps round it are out, but not for ever
    if (this.watched()) { if (!this.guest && (this.lit = (this.lit || 0) + dt) < 1.5 && this.world.lightAt(r.x, 1.2, r.z) > 0.1) { this.upright(dt, q); return false; } this.lit = 0; const k = Math.min(1, 0.62 / l); this.slide(r.x + (q.x - r.x) * k, r.z + (q.z - r.z) * k, Math.max(0.3, l * k / speed)); return false; }
    this.lit = 0; this.over(q.x, q.z, Math.max(0.3, hyp(q.x - r.x, q.z - r.z) / speed)); return false;
  }
  // its free end on the nearest wall or pane, or on the floor beside it
  lie() {
    const r = this.root, f = 1 - this.foot, W = this.world; this.wall = false; let b = null; for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = W.ray(r.x, 1.25, r.z, x, 0, z, 1.5, 'solid'); if (h && h.t > 0.35 && (!b || h.t < b.t)) b = { ...h, x, z }; }
    if (b && R() < 0.75) { const y = 1 + R() * 0.55, n = V(-b.x, 0, -b.z); this.to(f, V(r.x + b.x * (b.t - 0.012), y, r.z + b.z * (b.t - 0.012)), n.clone().negate(), UP, 1.3, 0.25); this.wall = true; } else { if (this.watched()) return; const a = R() * 6.28, q = W.standNear(r.x + Math.sin(a) * 0.95, r.z + Math.cos(a) * 0.95, 1) || r, l = hyp(q.x - r.x, q.z - r.z); if (l > 0.55) this.over(q.x, q.z, 1.2); else return; }
  }

  // ---------- where it comes from, and how it goes ----------
  seenAt(x, y, z) { return this.seen(x, y, z, 30); }
  // a place out of your sight, not too near, from which there is a way to you
  spot(lo, hi, tries = 7) { const W = this.world, p = this.P.pos, D = this.flood(p.x, p.z, 'you'); let far = null; for (let i = 0; i < tries; i++) { const a = R() * 6.28, r = lerp(lo, hi, R()), q = W.standNear(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 1.2); if (!q || q.x > 25.6 || hyp(q.x - p.x, q.z - p.z) < lo * 0.8 || this.seenAt(q.x, 0.7, q.z) || this.seenAt(q.x, 1.7, q.z)) continue; if (this.reach(D, q.x, q.z)) return q; far ||= q; } this.shutIn = far ? (this.shutIn || 0) + 1 : this.shutIn; return this.shutIn > 15 ? far : null; }      // behind a shut door only when there is nothing else, which is when you are shut in yourself
  appear() { const q = this.spot(8, 17); if (!q) return false; this.shutIn = 0; this.put(q.x, q.z); this.set('roam'); this.goal = null; this.want = 0; this.pickRoam(); return true; }
  pickRoam(away = 0) { const W = this.world, p = this.P.pos, r = away || lerp(8, 4.2, this.pressure), D = this.flood(this.root.x, this.root.z, 'me'); for (let i = 0; i < 8; i++) { const a = R() * 6.28, q = W.standNear(p.x + Math.sin(a) * r * (0.8 + R() * 0.5), p.z + Math.cos(a) * r * (0.8 + R() * 0.5), 1); if (!q || q.x > 25.6 || hyp(q.x - p.x, q.z - p.z) < (away ? away * 0.7 : 3) || !this.reach(D, q.x, q.z)) continue; this.goal = { ...q, who: 'roam', k: 0 }; return; } this.goal = null; }
  // drawn up through the ceiling like a cloth through a ring
  goUp() { if (this.m === 'away' || this.m === 'up') return; const r = this.root, W = this.world, t = W.tiles?.at(r.x, r.z); this.set('up'); this.step = null; if (t && !this.tile) { this.tile = { t, was: { on: t.on, dy: t.dy, dx: t.dx, dz: t.dz }, fresh: !t.was }; W.tiles.set(t, { dx: 0.5, dy: [0.07, 0.03, 0.05, 0.09] }); this.snd('tile_shift', 'tile_shift', { pos: V(r.x, 2.55, r.z), gain: 0.7 }); } this.from = this.body.ends.map(e => ({ p: e.p.clone(), m: e.m.clone(), up: e.up.clone() })); this.ux = t ? (t.x0 + t.x1) / 2 : r.x; this.uz = t ? (t.z0 + t.z1) / 2 : r.z; }
  // The first you see of it: a tile is pushed aside, not far before you, and a skin is let down through the hole to the height of your face, and turned to you. It listens. Then it is drawn up again
  drop() {
    if (this.m !== 'away') return false; const p = this.P, W = this.world, b = p.yaw; for (let i = 0; i < 18; i++) { const a = b + (R() - 0.5) * (i < 9 ? 0.35 : 0.8), l = 3.4 + R() * (p.moving > 0.2 ? 3 : 1.4), q = W.standNear(p.pos.x - Math.sin(a) * l, p.pos.z - Math.cos(a) * l, 0.3), t = q && W.tiles?.at(q.x, q.z); if (!t || !t.on || this.tile) continue; const x = (t.x0 + t.x1) / 2, z = (t.z0 + t.z1) / 2, d = hyp(x - p.pos.x, z - p.pos.z); if (d < 3 || d > 6.6 || this.seen(x, 1.6, z, 8) < 0.5) continue;
      this.put(x, z); this.tile = { t, was: { on: t.on, dy: t.dy, dx: t.dx, dz: t.dz }, fresh: !t.was }; W.tiles.set(t, { dx: 0.5, dy: [0.07, 0.03, 0.05, 0.09] }); this.snd('tile_shift', 'tile_shift', { pos: V(x, 2.55, z), gain: 0.8 }); this.ux = x; this.uz = z; this.body.lift = 2.6; const [A, B] = this.body.ends; A.p.set(x, 3.9, z); A.m.set(0, 1, 0); B.p.set(x, 3.2, z); B.m.copy(DOWN); A.press = B.press = 0; A.openTo = A.open = 0.1; B.openTo = B.open = 0.2; this.set('drop'); return true; } return false;
  }
  dropping(dt, o) {
    this.T += dt; const p = this.P, e = p.eye, [A, B] = this.body.ends, t = this.T - 0.45, back = ss(0, 0.9, this.T - (o.up || 99)), k = ss(0, 0.9, t) * (1 - back), T = this._ut ||= V(), M = this._um ||= V(), dx = e.x - this.ux, dz = e.z - this.uz, l = hyp(dx, dz) || 1; T.set(this.ux + dx / l * 0.22 * k, lerp(3.2, e.y - 0.04, k), this.uz + dz / l * 0.22 * k); M.set(dx / l * k, -1 + 1.02 * k, dz / l * k).normalize(); this.ease(B, T, M, dt, 9); A.p.y = lerp(3.45, 3.9, 1 - k); B.openTo = 0.15 + 0.85 * k * k; B.trem = damp(B.trem, k > 0.9 ? clamp(p.noise * 1.6) : 0, 8, dt);
    if (t > 0.8 && !o.up) { o.s += this.seenAt(B.p.x, B.p.y, B.p.z) > 0.2 ? dt : 0; if (!o.said) { o.said = true; this.snd('hush_drum', 'o_tick', { pos: B.p.clone(), gain: 0.5 }); } if (o.s > 2 || t > 4.6 || l < 1.7) { o.up = this.T; this.snd('hush_close', 'rustle', { pos: B.p.clone(), gain: 0.6, rate: 0.8 }); } }
    if (o.up && back >= 1) { if (this.body.on) this.body.show(false); if (!this.seenAt(this.ux, 2.5, this.uz) || this.T > o.up + 2.6) this.gone(); } return this.m === 'away';
  }
  tileBack() { const q = this.tile; if (!q) return; this.tile = null; this.world.tiles.set(q.t, q.was); if (q.fresh) q.t.was = null; }
  gone() { this.body.show(false); this.set('away'); this.step = null; this.goal = null; this.want = 0; this.queue.length = 0; this.sus = 0; }
  rise(dt) {
    const B = this.body, f = this.foot; B.lift = damp(B.lift, 2.6, 3, dt); for (let i = 0; i < 2; i++) { const E = this.end(i), q = this.from[i], t = this.T - (i === f ? 0.75 : 0), u = ss(0, 1.35, t), y = lerp(q.p.y, i === f ? 3.1 : 3.9, u * u); E.p.set(lerp(q.p.x, this.ux + (i ? 0.1 : -0.1), ss(0, 0.8, t)), y, lerp(q.p.z, this.uz, ss(0, 0.8, t))); E.m.lerpVectors(q.m, i === f ? DOWN : UP, ss(0, 0.7, t)).normalize(); E.up.copy(q.up); E.openTo = 0.05; E.press = 0; E.trem = 0; } if (this.T > 2.3) { this.gone(); }
  }

  // ---------- the hunt ----------
  hunt(p = 0.4) { const was = this.state; super.hunt(p); this.active = true; this.group.visible = true; if (this.state !== 'hunt') return; this.wrap(true); if (was !== 'hunt') { this.next = this.visits ? 3 + R() * 2 : 4; this.phoneT = this.level >= 2 && R() < 0.7 ? 14 + R() * 14 : 0; if (this.om?.k === 'lie') { this.om = null; if (this.m === 'pose') this.set('roam'); } if (this.m === 'away' || this.m === 'up') { this.gone(); this.waitT = 0; } } }
  calm() { super.calm(); this.phoneT = 0; if (this.state !== 'grab' && !this.facing) this.leaveNow(); }
  leaveNow() { if (this.m === 'away' || this.m === 'up') return; const r = this.root; if (this.seenAt(r.x, 0.6, r.z) || this.seenAt(r.x, 1.5, r.z) || this.distance() < 5) this.goUp(); else this.gone(); }
  think(dt, G) {
    const p = this.P, W = this.world, r = this.root; this.T += dt; this.want = Math.max(0, this.want - dt * 0.1); this.sated -= dt; this.next -= dt; const d = hyp(p.pos.x - r.x, p.pos.z - r.z);
    if (this.m === 'away') { if (this.guest && this.hold) { this.waitT = Math.max(this.waitT, 4); return; } if ((this.waitT -= dt) <= 0 && !this.appear()) this.waitT = 0.12; return; }
    if (this.m === 'up') { this.rise(dt); return; }
    if (this.guest && this.hold) { this.leaveNow(); this.waitT = 4; return; }           // the first fear is about to come: it is not here
    if (this.phoneT > 0 && (this.phoneT -= dt) <= 0) this.phoneSoon();
    if (this.m === 'roam') {
      // now and then it comes to where you are without having heard you: hold your breath
      if (this.next <= 0 && d < 16) { this.goal = { x: p.pos.x, z: p.pos.z, who: 'visit', k: 0.35 }; this.want = 0.2; this.next = lerp(26, 15, this.pressure) + R() * 6; this.set('go'); return; }
      const g = this.goal; if (!g) { this.pickRoam(); if (!this.goal) this.set('lie'); return; } const k = this.walk(dt, g.x, g.z, this.sated > 0 ? 1.9 : lerp(0.8, 1.25, this.pressure), 0.5); if (k === null) this.goal = null; else if (k) { this.set('lie'); this.lie(); this.stay = 2.4 + R() * 2.6; } }
    else if (this.m === 'lie') { if (!this.moveStep(dt) && !this.wall && this.end(1 - this.foot).p.y > 0.5) this.upright(dt, this.root); if (this.T > (this.stay || 3) && !this.step) { this.set('roam'); this.pickRoam(); } }
    else if (this.m === 'turn') { this.still = true; this.point(dt, this.goal); if (this.T > this.turnT) { this.set('go'); this.snd('hush_open', 'rustle', { pos: V(r.x, 1.2, r.z), gain: 0.7, rate: 0.8 }); } }
    else if (this.m === 'go') this.go(dt, d);
    else if (this.m === 'door') this.atDoor(dt);
    else if (this.m === 'feel') this.feel(dt, G);
    else if (this.m === 'wind') this.wind(dt);
  }
  // the free end leaves what it lay on and turns to where the sound was
  point(dt, g) { const f = 1 - this.foot, E = this.end(f), r = this.root, a = Math.atan2(g.x - r.x, g.z - r.z); this.step = null; const T = this._pt ||= V(), M = this._pm ||= V(); T.set(r.x + Math.sin(a) * 0.34, 1.62, r.z + Math.cos(a) * 0.34); M.set(Math.sin(a), 0.02, Math.cos(a)); this.ease(E, T, M, dt, 5.5); E.openTo = 1.15; this.body.side = damp(this.body.side, Math.sign(this.body.side) || 1, 6, dt); }
  ease(E, p, m, dt, k) { E.p.x = damp(E.p.x, p.x, k, dt); E.p.y = damp(E.p.y, p.y, k, dt); E.p.z = damp(E.p.z, p.z, k, dt); const u = 1 - Math.exp(-k * dt); E.m.lerp(m, u); if (E.m.lengthSq() < 0.02) E.m.set(0.2, 0.2, 0.1); E.m.normalize(); E.up.lerp(UP, u); E.press = damp(E.press, 0, 12, dt); }
  go(dt, d) {
    const g = this.goal, p = this.P; if (!g) { this.set('roam'); return; } const v = g.who === 'visit' ? 1.35 : lerp(1.3, 3.7, clamp((g.loud ?? g.k) * 1.3)) * (this.guest ? 0.8 : 1), k = this.walk(dt, g.x, g.z, v, 0.95); if (g.who === 'you' && d < 1.25 && this.sinceMe < 0.35 && !this.guest) { this.sus = Math.max(this.sus, 0.7); this.startFeel(); return; }
    if (k === null) { if (!this.findDoor(g)) { this.goal = null; this.want = 0; this.set('lie'); this.stay = 2; } } else if (k) this.startFeel(); else if (this.T > 25) { this.goal = null; this.set('roam'); }
  }
  startFeel() { const q = this.goal || this.root; this.set('feel'); this.step = null; this.sus = Math.min(this.sus, 0.7); this.want = Math.min(this.want, 0.3); this.F = { s: R() < 0.5 ? 1 : -1, x: q.x, z: q.z, met: false, n: 0, a: Math.atan2(q.x - this.root.x, q.z - this.root.z) }; }
  // It stands where the sound was. First the skin on the floor, then up, and past your face at arm's length. It stops there
  feel(dt, G) {
    const F = this.F, p = this.P, r = this.root, e = p.eye, f = 1 - this.foot, E = this.end(f), T = this._ft ||= V(), M = this._fm ||= V(), dx = e.x - r.x, dz = e.z - r.z, l = hyp(dx, dz) || 1, by = l < 2.6 && !this.world.blocked(r.x, 1.2, r.z, e.x, Math.max(0.4, e.y), e.z, 'sight'), t = this.T; let k = 4.5;
    if (by && !F.met) { F.met = true; F.n = ++this.visits; F.t0 = Math.max(t, 0.9); F.hold = F.n < 2 ? 1.4 : 2 + 0.5 * Math.min(2, F.n - 2); this.next = Math.max(this.next, 12); }
    if (t < 0.9) { T.set(lerp(r.x, F.x, 0.85), 0.012, lerp(r.z, F.z, 0.85)); M.copy(DOWN); if (hyp(T.x - r.x, T.z - r.z) < 0.5) { T.x = r.x + Math.sin(F.a) * 0.6; T.z = r.z + Math.cos(F.a) * 0.6; } E.openTo = 1; k = 6; }
    else if (F.met && by) {
      const u = t - F.t0, nx = dx / l, nz = dz / l, a = ss(0, 1.5, u), b = ss(1.5 + F.hold, 2.6 + F.hold, u), lat = F.s * (lerp(-1, 0.03, a) + b * 1.05), far = lerp(0.80, F.n > 2 ? 0.44 : 0.50, a) + b * 0.25; T.set(e.x - nx * far - nz * lat, e.y - 0.03 + 0.03 * Math.sin(t * 1.7), e.z - nz * far + nx * lat); const q = hyp(T.x - r.x, T.y, T.z - r.z); if (q > 1.95) { const c = 1.95 / q; T.x = r.x + (T.x - r.x) * c; T.z = r.z + (T.z - r.z) * c; T.y *= lerp(c, 1, 0.5); } T.y = Math.max(0.3, T.y); M.set(e.x - T.x, e.y - T.y, e.z - T.z); if (b > 0.4) M.set(nx + nz * F.s, 0, nz - nx * F.s); M.normalize(); k = u < 1.5 ? 4 : 7;
      // it stops before your face, blank. The second time a hand comes round from below and feels for you
      const held = u > 1.4 && b < 0.2; if (held) { E.reach = damp(E.reach, F.n === 2 || F.n > 4 ? 1 : 0, 1.7, dt); const s = Math.sin(t * 1.1) * 0.05; E.at.set(lerp(T.x, e.x, 0.42) + nz * (0.05 + s), e.y - 0.035 + s, lerp(T.z, e.z, 0.42) - nx * (0.05 + s)); } else E.reach = damp(E.reach, 0, 4, dt);
      F.guess = held && F.n > 2 ? 0.8 : 0;                 // later somebody leans against it from behind, however quiet you are
      if (held && !F.said) { F.said = true; if (F.n === 1) this.snd('hush_drum', 'o_tick', { pos: E.p.clone(), gain: 0.5 }); else if (F.n >= 2) this.snd('step_lino', 'crawl', { pos: E.p.clone(), gain: 0.22, rate: 0.9 }); }          // it has kept one of your steps, and tries it out
      if (b >= 1) { this.done(); return; }
    } else { const s = t - 0.9, a = F.a + F.s * Math.sin(s * 1.15) * 1.5; T.set(r.x + Math.sin(a) * 0.72, 0.95 + 0.6 * Math.sin(s * 0.9 + 0.6), r.z + Math.cos(a) * 0.72); M.set(Math.sin(a), -0.25, Math.cos(a)).normalize(); E.reach = damp(E.reach, 0, 4, dt); F.guess = 0; if (t > (F.met ? 3 : 4.6)) { this.done(); return; } }
    this.ease(E, T, M, dt, k); const gap = E.p.distanceTo(e), air = p.breathHeld ? 0 : clamp(1.5 - gap / 2) * (0.8 + 0.5 * (1 - p.stamina)); this.heardAir = air;
    if (t > 1.3 && by) this.sus += dt * (air > 0 ? air / 1.45 : p.moving > 0.2 ? 0.25 : -0.55); if (by && p.moving > 0.2 && gap < 1.3) this.sus += dt * 0.3; this.sus = clamp(this.sus, 0, 1.2); E.face = damp(E.face, t > 1.1 ? Math.max(F.guess || 0, 0.7 * this.sus) : 0, 2.5, dt); this.suck(E, dt, t > 1.1 && by && gap < 1.3 ? clamp(0.35 + 0.65 * this.sus) : 0, 0.42 + 0.35 * this.sus); E.trem = damp(E.trem, clamp(air * 0.9 + this.sus * 0.5), 9, dt); if (t > 0.9) E.openTo = 0.96 + 0.3 * this.sus;
    if (this.sus >= 1 && this.facing && this.passes < 2) { this.sus = 0.9; if (t > F.t0 + 3.6) { this.done(); return; } }      // the first time in the last corridor it only shows you that it has heard
    if (this.sus >= 1) { this.set('wind'); this.snd('hush_open', 'glass_squeak', { pos: E.p.clone(), gain: 0.9, rate: 0.7 }); this.G.audio.hush?.(0.7, 0.05, 0.15); }
  }
  // how much of your breath the skin takes
  suck(E, dt, much, rate, own) { E.maw = damp(E.maw, much > 0 ? this.breath(dt, rate, much, own) * much : 0, much > 0 ? 16 : 6, dt); if (!(much > 0)) this.bp = 0; }
  done() { const F = this.F, E = this.end(1 - this.foot), p = this.P; E.reach = E.trem = 0; this.sus = 0; this.want = 0; if (F.met) this.sated = 5.5; const back = F.met && F.n % 4 === 3 && !this.guest && hyp(p.pos.x - this.root.x, p.pos.z - this.root.z) < 3.2; this.snd('hush_close', 'rustle', { pos: E.p.clone(), gain: 0.6, rate: 0.7 });
    if (back) { F.back = true; this.goal = null; this.pickRoam(5); const g = this.goal || { ...this.root }; this.goal = g; this.set('roam'); this.next = 3.4; } else { this.pickRoam(F.met ? 9 : 0); this.set('roam'); if (this.guest && F.met) { this.leaveNow(); this.waitT = 25 + R() * 15; } } }
  // it is sure. Half a second, wide open, and it is over you if you are still there
  wind(dt) { const p = this.P, e = p.eye, r = this.root, E = this.end(1 - this.foot), T = this._ft ||= V(), M = this._fm ||= V(); const d = E.p.distanceTo(e); M.set(e.x - E.p.x, e.y - E.p.y, e.z - E.p.z).normalize(); T.copy(E.p).addScaledVector(M, -0.12); this.ease(E, T, M, dt, 7); E.openTo = 1.3; E.trem = damp(E.trem, 0, 9, dt); this.suck(E, dt, 1, 0.95, true); E.reach = damp(E.reach, 0, 8, dt); if (this.T < 0.55) return; if (d < 1.7 || hyp(e.x - r.x, e.z - r.z) < 1.9) { if (this.guest) { this.sus = 0; this.hurt(); this.F ||= { met: true, n: 1 }; this.snd('hush_close', 'rustle', { pos: E.p.clone(), gain: 1, rate: 0.6 }); this.leaveNow(); this.waitT = 30; } else this.catch(); } else { this.sus = 0.3; this.goal = { x: p.pos.x, z: p.pos.z, who: 'you', k: 0.8 }; this.want = 0.6; this.set('go'); } }
  // ---------- a door that is shut: it lays a skin on it. If it hears you again it opens it
  findDoor(g) { if (this.guest) return false; let b = null; const D = this.flood(this.root.x, this.root.z, 'me'); for (const d of Object.values(this.world.doors)) { if (d.hidden || d.locked || d.goal > 0.3 || d.kind === 'lift') continue; const s = hyp(d.x - g.x, d.z - g.z) + 0.3 * hyp(d.x - this.root.x, d.z - this.root.z); if (b && s >= b.s) continue; for (const k of [-1, 1]) { const x = d.x + (d.axis === 'z' ? k * 0.75 : 0), z = d.z + (d.axis === 'x' ? k * 0.75 : 0); if (this.reach(D, x, z)) b = { d, s, x, z, k }; } } this.dr = b; if (b) { this.set('door'); b.on = false; } return !!b; }
  atDoor(dt) {
    const q = this.dr, d = q.d; if (!q.on) { const k = this.walk(dt, q.x, q.z, 1.6, 0.35); if (k === null || this.T > 20) { this.goal = null; this.set('roam'); } else if (k) { q.on = true; q.t = 0; q.want = this.want; const nx = d.axis === 'z' ? -q.k : 0, nz = d.axis === 'x' ? -q.k : 0; this.to(1 - this.foot, V(d.x - nx * 0.05, 1.25, d.z - nz * 0.05), V(nx, 0, nz), UP, 0.9, 0.2); } return; }
    if (this.moveStep(dt)) return; q.t += dt; const E = this.end(1 - this.foot), p = this.P, n = hyp(p.pos.x - d.x, p.pos.z - d.z), loud = this.sinceMe < 0.3 || n < 1.6 && !p.breathHeld; E.trem = damp(E.trem, loud ? 0.8 : 0, 6, dt); q.heard = (q.heard || 0) + (loud ? dt * (n < 1.6 ? 0.5 : 1.6) : 0);
    if (d.goal > 0.5) { this.set('go'); } else if (q.heard > 1) { if (!this.opened.includes(d)) this.opened.push(d); d.set(1, 0.7); this.snd('door_office_open', 'door_office_open', { pos: V(d.x, 1, d.z), gain: 0.6, rate: 0.7 }); this.goal = { x: p.pos.x, z: p.pos.z, who: 'you', k: 0.4 }; this.set('go'); } else if (q.t > 4.5) { this.goal = null; this.want = 0; this.set('roam'); this.pickRoam(7); }
  }

  // ---------- things that make a noise somewhere else ----------
  phoneSoon() { const L = (this.world.phones || []).filter(q => { const d = hyp(q.pos.x - this.P.pos.x, q.pos.z - this.P.pos.z); return !q.ringing && d > 1.2 && d < 7; }); if (!L.length) return; const q = pick(L); this.ringer = { q, t: 2.6 }; this.snd('hush_click', 'o_tick', { pos: q.pos, gain: 0.8 }); }
  aim(x, y, z) { const e = this.P.eye, f = this._af ||= V(); this.G.camera.getWorldDirection(f); const dx = x - e.x, dy = y - e.y, dz = z - e.z, d = hyp(dx, dy, dz) || 1; return [(dx * f.x + dy * f.y + dz * f.z) / d, d]; }
  offer() {
    if (!this.active || !this.G || this.state === 'grab') return null; const t = this.G.t; if (this.facing) return !this.called && this.faced < 1 && this.P.pos.x > 27.2 ? [0.9, 'Knock on the wall', () => { const p = this.P; p.noise = 1; this.heardN = 1; this.snd('hush_knock', 'glass_tap', { pos: V(p.pos.x + 0.3, 1.2, p.pos.z), gain: 1.2, rate: 0.6 }); this.event(p.pos.x, p.pos.z, 1); }] : null;
    if (!this.level && !this.guest || t < this.busy) return null; let best = null; const see = (x, y, z, r, say, fn, k = 0.8) => { const [c, d] = this.aim(x, y, z); if (d < r && c > 0.86) { const s = (c - d * 0.12) * k; if (!best || s > best[0]) best = [s, say, fn]; } };
    if (!this.throwing) for (const o of this.litter.list) if (o.k === 'cup' && o.flat === 1 && Math.abs(o.x - this.P.pos.x) < 1.9) see(o.x, 0.03, o.z, 2.1, 'Throw the cup', () => this.throwCup(o), 0.86);
    const c = this.world.copier; if (c && !c.busy) see(c.pos.x, 1, c.pos.z, 1.6, 'Start the copier', () => { this.busy = t + 1; this.snd('beep_soft', 'beep_soft', { pos: c.pos, gain: 0.5 }); this.later = { t: 2.6, f: () => c.print?.(null, 7) }; }); see(5.14, 1.1, 14.6, 1.5, 'Press a button', () => { if (t < (this.vendT || 0)) return; this.vendT = t + 14; this.snd('beep_soft', 'beep_soft', { pos: V(5.1, 1.1, 14.6), gain: 0.5 }); this.later = { t: 3.2, f: () => this.G.audio.play('vending_drop', { pos: V(5.4, 0.6, 15), gain: 1 }) }; });
    if (!this.later) for (const q of this.world.phones || []) if (!q.ringing) see(q.pos.x, q.pos.y, q.pos.z, 1.35, 'Ring another desk', () => { const L = this.world.phones.filter(w => { const d = hyp(w.pos.x - q.pos.x, w.pos.z - q.pos.z); return w !== q && d > 5 && d < 13; }); if (!L.length) return; const w = pick(L); this.busy = t + 12; this.snd('phone_pick', 'phone_pick', { pos: q.pos, gain: 0.35 }); this.later = { t: 1.8, f: () => { w.ring?.(6.5); this.rang = w; } }; }, 0.72); return best;
  }
  throwCup(o) { const G = this.G, e = this.P.eye, f = G.camera.getWorldDirection(V()), l = hyp(f.x, f.z) || 1; let r = clamp(7.5 + f.y * 6, 4, 10); const h = this.world.ray(e.x, 1.4, e.z, f.x / l, 0, f.z / l, r + 0.3, 'solid'); if (h) r = Math.max(0.6, h.t - 0.25); this.throwing = { o, t: 0, T: 0.35 + r * 0.075, x0: e.x, z0: e.z, y0: e.y - 0.25, x1: e.x + f.x / l * r, z1: e.z + f.z / l * r }; this.busy = G.t + 1; this.snd('rustle', 'rustle', { gain: 0.3 }); }
  things(dt) {
    const L = this.later; if (L && (L.t -= dt) <= 0) { this.later = null; L.f(); } const q = this.ringer; if (q && (q.t -= dt) <= 0) { this.ringer = null; q.q.ring?.(6.5); this.rang = q.q; }
    const h = this.throwing; if (h) { h.t += dt; const u = clamp(h.t / h.T), o = h.o; o.x = lerp(h.x0, h.x1, u); o.z = lerp(h.z0, h.z1, u); o.y = h.y0 * (1 - u) + 1.5 * u * (1 - u); o.tip = u * 11; if (u >= 1) { o.y = 0; o.tip = 0; this.throwing = null; this.snd('hush_cup', 'type', { pos: V(o.x, 0.05, o.z), gain: 1.3 }); this.event(o.x, o.z, 0.95, 'thing'); } this.litter.draw(o); }
  }

  // ---------- what grows ----------
  // places on the walls, in the order in which they are taken: scattered at first, then beside the ones that are there
  walls() {
    if (this.places) return this.places; const r = P.rng(8123), L = [], X = []; for (const w of P.WALLS) for (const s of [-1, 1]) { const n = Math.floor((w.u1 - w.u0) / 0.24); for (let i = 0; i < n; i++) { const u = w.u0 + (i + 0.2 + r() * 0.6) * 0.24; if (w.open.some(o => u > o.u0 - 0.28 && u < o.u1 + 0.28)) continue; const x = w.axis === 'x' ? u : w.at + s * 0.066, z = w.axis === 'x' ? w.at + s * 0.066 : u, nx = w.axis === 'x' ? 0 : s, nz = w.axis === 'x' ? s : 0; if (!P.roomAt(x + nx * 0.3, z + nz * 0.3)) continue; const c = Math.sin(u * 1.3 + w.at) + Math.sin(u * 0.47 + s) + r() * 1.3, q = { x, z, nx, nz, y: 0.55 + r() * 1.8, c, s: 0.016 + 0.105 * r() ** 2.2, off: 0, turn: (r() - 0.5) * 0.8, seed: r() }; (w.id.startsWith('exit') ? X : L).push(q); } }
    L.sort((a, b) => b.c - a.c); const first = L.filter((_, i) => i % 9 === 0).slice(0, 26); return this.places = { L: [...first, ...L.filter(q => !first.includes(q))], X: X.sort((a, b) => b.c - a.c) };
  }
  // is the wall bare there? It may have moved: then q.off is how far it stands out now
  free0(q) { const h = this.world.ray(q.x + q.nx * 0.6, q.y, q.z + q.nz * 0.6, -q.nx, 0, -q.nz, 0.8, 'solid'); if (!h || h.t < 0.1 || h.t < 0.54 && h.c.tag !== 'wall') return false; q.off = Math.max(0, 0.6 - h.t); if (q.off < 0.02) q.off = 0; return true; }
  hang(i, q, born, big) { this.shells.put(i, q.x + q.nx * q.off, q.y, q.z + q.nz * q.off, q.nx, q.nz, q.s * big, q.turn, q.seed, born); q.big = big; q.was = q.off; q.born = born; }
  grow(n, now) {
    const { L } = this.walls(), t = this.G.t % 3600; let i = this.grown || 0; n = Math.min(n, SHELLS - EXIT); this.li ??= 0; while (i < n && this.li < L.length) { const q = L[this.li++]; if (!this.free0(q)) continue; const big = this.level >= 3 && i % 5 === 0 ? 1.4 : 1; this.hang(i, q, now ? t - 60 : t + 0.5 + R() * 9, big); q.has = i; this.at[i] = q; i++; } this.grown = i;
  }
  // They come after you: one that is far away and out of sight withers, and comes up again on a wall near you, behind your back. So a few hundred are enough for walls full of them
  follow() {
    const L = this.walls().L, p = this.P.pos, n = this.grown; if (!n || this.facing) return; const i = this.fi = ((this.fi || 0) + 1) % n, o = this.at[i]; if (!o) return; if (!this.free0(o)) { this.shells.iA.setZ(i, 1); this.shells.iA.needsUpdate = true; o.was = -1; } else if (Math.abs(o.off - o.was) > 0.012) this.hang(i, o, o.born, o.big); if (o.was >= 0 && (hyp(o.x - p.x, o.z - p.z) < 9 || this.seen(o.x + o.nx * 0.1, o.y, o.z + o.nz * 0.1, 30))) return;
    for (let k = 0; k < 14; k++) { const q = pick(L), d = hyp(q.x - p.x, q.z - p.z); if (q.has !== undefined || d > 7.5 || d < 0.9 || this.seen(q.x + q.nx * 0.1, q.y, q.z + q.nz * 0.1, 12) || !this.free0(q)) continue; o.has = undefined; q.has = i; this.at[i] = q; this.hang(i, q, this.G.t % 3600, this.level >= 3 && i % 5 === 0 ? 1.4 : 1); return; }
  }
  growExit() { const { X } = this.walls(), t = this.G.t % 3600; let i = SHELLS - EXIT; for (const q of X) { if (i >= SHELLS) break; if (!this.free0(q)) continue; this.hang(i++, q, t - 60, i % 4 ? 1 : 1.4); } for (let j = this.grown || 0; j < SHELLS - EXIT; j++) this.shells.iA.setZ(j, 1); this.shells.iA.needsUpdate = true; }
  // things for the floor, put down where you are not looking. Never in a doorway, never so close together that there is no way between them
  strew(n, now) { this.seed = Array.from({ length: n }, (_, i) => (i % 9 === 4 ? 'tile' : i % 3 === 1 ? 'cup' : 'paper')); if (now) for (let i = 0; i < n * 3 && this.seed.length; i++) this.sow(true); }
  sow(now) {
    const k = this.seed[0], W = this.world, r = pick(P.ROOMS.filter(q => q.id !== 'exit').concat(Array(4).fill(P.room('office')), Array(3).fill(P.room('corridor')))), x = lerp(r.x0 + 0.3, r.x1 - 0.3, R()), z = lerp(r.z0 + 0.3, r.z1 - 0.3, R()); if (!W.canStand(x, z) || hyp(x - this.P.pos.x, z - this.P.pos.z) < 1.6 || !now && this.seenAt(x, 0.05, z)) return; for (const d of Object.values(W.doors)) if (hyp(d.x - x, d.z - z) < 1.1) return; for (const w of P.WALLS) for (const o of w.open) if (o.kind === 'gap' && hyp((w.axis === 'x' ? (o.u0 + o.u1) / 2 : w.at) - x, (w.axis === 'x' ? w.at : (o.u0 + o.u1) / 2) - z) < 1.1) return;
    for (const o of this.litter.list) if (hyp(o.x - x, o.z - z) < 0.85) return; this.seed.shift(); if (!this.litter.add(k, x, z, R() * 6.28)) return; if (k === 'tile' && !now) this.snd('hush_tile', 'tile_shift', { pos: V(x, 0.1, z), gain: 0.35 });
  }
  start() { super.start(); this.clean(); this.wrap(true); }
  stage(n, now = false) { super.stage(n, now); if (!this.active) return; this.wrap(true); if (n > 0) { this.grow([0, 18, 100, SHELLS - EXIT][n], now); this.strew([0, 16, 30, 34][n], now); } }

  // ---------- signs ----------
  omen(k = 0) {
    if (!this.active || this.om || this.state === 'hunt' || this.facing || this.state === 'grab') return false; const G = this.G, p = this.P, L = ['drum', 'quiet', 'cup', 'click', 'lie', 'drum', 'step'], w = L[this.omens % L.length];
    if (w === 'drum') { const c = this.walls().L.filter(q => { const d = hyp(q.x - p.eye.x, q.z - p.eye.z); return q.y > 0.9 && d > 1.8 && d < 6.5 && this.seen(q.x + q.nx * 0.06, q.y, q.z + q.nz * 0.06, 7) > 0.05; }); if (!c.length) return false; const q = pick(c); this.shells.put(SHELLS - 1, q.x, q.y, q.z, q.nx, q.nz, 0.085, q.turn, 0.4, this.G.t % 3600 - 60, 1); this.om = { k: 'drum', t: 0, q, s: 0, o: 1 }; }
    else if (w === 'quiet') { this.om = { k: 'quiet', t: 0 }; } else if (w === 'cup') { const f = V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), q = this.world.standNear(p.pos.x - f.x * 3.4 + f.z * 1.2, p.pos.z - f.z * 3.4 - f.x * 1.2, 1.2); if (!q) return false; const o = this.litter.add('cup', q.x, q.z, R() * 6); if (!o) return false; this.snd('hush_cup', 'type', { pos: V(q.x, 0.03, q.z), gain: 0.9 }); this.om = { k: 'cup', t: 0, o, a: R() * 6.28 }; }
    else if (w === 'click') { const q = (this.world.phones || []).filter(q => hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 7); if (!q.length) return false; this.snd('hush_click', 'o_tick', { pos: pick(q).pos, gain: 0.9 }); this.om = { k: 'click', t: 0 }; this.shells.hear(p.pos.x, p.pos.z, G.t, 0.5); }
    else if (w === 'lie') { if (!this.lieAt(7, 16)) return false; this.om = { k: 'lie', t: 0, s: 0 }; } else { this.snd('step_' + this.world.stepOn(p.pos), 'crawl', { pos: V(p.pos.x + Math.sin(p.yaw) * 2.6, 0.05, p.pos.z + Math.cos(p.yaw) * 2.6), gain: 0.55 }); this.om = { k: 'step', t: 0 }; }              // one step more than you made, behind you
    this.omens++; return true;
  }
  // it lies on a wall you can see, not near you, and listens to what is behind it
  lieAt(lo, hi) {
    if (this.m !== 'away') return false; const p = this.P, W = this.world, c = this.walls().L.filter(q => { const d = hyp(q.x - p.eye.x, q.z - p.eye.z); return d > lo && d < hi && this.seen(q.x + q.nx * 0.2, 1.5, q.z + q.nz * 0.2, hi) > 0.02; }); for (let i = 0; i < 10 && c.length; i++) { const q = pick(c), r = W.standNear(q.x + q.nx * 0.55, q.z + q.nz * 0.55, 0.45); if (!r || hyp(r.x - p.pos.x, r.z - p.pos.z) < lo * 0.9) continue; this.put(r.x, r.z, Math.atan2(-q.nx, -q.nz)); const E = this.end(1); E.p.set(q.x - q.nx * 0.05, 1.6, q.z - q.nz * 0.05); E.m.set(-q.nx, 0, -q.nz); E.up.set(0, 1, 0); this.end(0).p.set(r.x, 0.01, r.z); this.root.copy(this.end(0).p); this.set('pose'); return true; } return false;
  }
  posing(dt, o) { this.T += dt; const E = this.end(1), s = Math.max(this.seenAt(E.p.x - E.m.x * 0.3, 1.5, E.p.z - E.m.z * 0.3), this.seenAt(this.root.x, 0.8, this.root.z)); if (this.m === 'pose') { o.s += s > 0.2 ? dt : 0; const d = this.distance(); if (o.s > 1.6 || this.T > 11 || d < 4) { if (s > 0 && !o.up) { o.up = this.T; E.openTo = 1.2; this.snd('hush_open', 'rustle', { pos: E.p.clone(), gain: 0.7, rate: 0.75 }); E.press = 0; } if (!o.up || this.T > o.up + 0.9) s > 0 || o.up ? this.goUp() : this.gone(); } } else if (this.m === 'up') this.rise(dt); return this.m === 'away'; }
  omening(dt) {
    const o = this.om; if (!o) return; o.t += dt; let end = false; if (o.k === 'drum') { const s = this.seen(o.q.x + o.q.nx * 0.06, o.q.y, o.q.z + o.q.nz * 0.06, 8); if (s > 0.55) o.s += dt; if (o.s > 0.7 || o.t > 9) o.o = damp(o.o, 0, 7, dt); this.shells.iA.setW(SHELLS - 1, o.o); this.shells.iA.needsUpdate = true; if (o.o < 0.01 && (o.t > 16 || !s && o.t > 3)) { this.shells.iA.setZ(SHELLS - 1, 1); end = true; } } else if (o.k === 'cup') { const q = o.o, v = 0.5 * Math.exp(-o.t * 1.4) * dt, x = q.x + Math.sin(o.a) * v, z = q.z + Math.cos(o.a) * v; if (this.world.canStand(x, z)) { q.x = x; q.z = z; q.yaw += v * 4; this.litter.draw(q); } end = o.t > 5; } else if (o.k === 'lie') end = this.posing(dt, o); else end = o.t > (o.k === 'quiet' ? 7 : 3);
    if (end) this.om = null;
  }
  cameo(k = 0.5) { if (this.active || !this.G || this.group.visible) return false; if (!this.drop() && !this.lieAt(5, 13)) return false; this.group.visible = true; this.cam = { s: 0 }; return true; }
  second(k = 0.5) { if (!(k > 0)) { this.reset(); return; } const was = this.guest; super.second(k); this.state = 'guest'; this.wrap(true); if (this.cam) { this.cam = null; this.gone(); this.tileBack(); } if (!was) { this.clean(); this.next = 5; this.waitT = 14 + R() * 10; } this.pressure = 0.3; this.grow(Math.round(20 + 70 * k), false); this.strew(Math.round(10 + 14 * k), false); }

  // ---------- the last corridor ----------
  face() { super.face(); this.active = true; this.group.visible = true; this.wrap(true); this.clean(); this.tileBack(); this.growExit(); this.passes = 0; this.fT = 0; this.put(39.2, 16.1, Math.PI / 2); this.set('sleep'); for (const E of this.body.ends) { E.open = E.openTo = 0.12; } }
  call(x, z) { if (this.called || this.state !== 'face' || this.P.pos.x < 26.4) return; this.called = true; this.goal = { x, z }; this.set('turn'); this.turnT = 1.1; for (const E of this.body.ends) E.openTo = 1; }
  lastWay(dt, G) {
    const p = this.P, r = this.root, e = p.eye, W = this.world, f = 1 - this.foot, E = this.end(f), T = this._ft ||= V(), M = this._fm ||= V(); this.T += dt; if (p.pos.x > 26.4 && !this.called) this.fT += dt; const d = hyp(p.pos.x - r.x, p.pos.z - r.z);
    if (this.m === 'sleep') { if (d < 2.6) { this.fT = 99; } if (this.fT > (this.passes ? 11 : 15)) { this.fT = 0; this.passes++; this.goal = { x: p.pos.x, z: p.pos.z, who: 'visit', k: 0.4 }; this.set('go'); } return; }
    if (this.m === 'turn') { this.point(dt, this.goal); if (this.T > this.turnT) this.set('come'); return; }
    // nobody has called: it comes by itself, by the old rule, and lies down again, nearer
    if (this.m === 'go') { const k = this.walk(dt, this.goal.x, this.goal.z, 1.5, 0.95); if (this.called) this.set('come'); else if (k || k === null) this.startFeel(); return; }
    if (this.m === 'feel') { if (this.called && this.T > 0.6) { this.set('come'); return; } if (this.passes > 2 && this.T > 2.6) this.sus += dt * 1.1; this.feel(dt, G); return; }
    if (this.m === 'wind') { this.wind(dt); return; }
    if (this.m === 'roam') { const x = clamp(p.pos.x + 7 - this.passes * 1.6, 28, 39); if (this.walk(dt, x, 16.1, 1.1, 0.7) !== false) { this.set('sleep'); this.fT = 0; } if (this.called) this.set('come'); return; }
    if (this.m === 'come') { this.goal = { x: p.pos.x, z: p.pos.z }; const k = this.walk(dt, p.pos.x, p.pos.z, 1.45, 1.08); if (k) { this.set('chest'); this.step = null; this.pr = 0; this.gave = 0; this.snd('hush_open', 'rustle', { pos: E.p.clone(), gain: 0.9, rate: 0.75 }); } else if (d < 1.9 && p.running) this.lost = 0; return; }
    if (this.m === 'chest') {
      const nx = (e.x - r.x) / (d || 1), nz = (e.z - r.z) / (d || 1), t = this.T, a = ss(0.2, 2.3, t), low = 0.13 * (1 - ss(0.45, 0.62, this.faced)), far = lerp(0.85, 0.48, a) - 0.14 * this.faced; T.set(e.x - nx * far, e.y - 0.03 - low, e.z - nz * far); M.set(nx, low, nz).normalize(); this.ease(E, T, M, dt, 3.6);
      const near = E.p.distanceTo(e) < 0.95, hold = p.breathHeld; if (d > 2.5 || p.running && d > 1.5) { this.gave += dt; if (this.gave > 0.25) { this.sus = 1; this.set('wind'); return; } } else this.gave = 0;
      const br = 0.5 + 0.5 * Math.sin(G.t * 1.5); if (near && t > 1.6 && !hold) { this.pr += dt; this.faced = Math.min(1, this.pr / 5.6); } E.trem = damp(E.trem, hold ? 0 : 0.35 + 0.5 * br, 7, dt); E.openTo = hold ? 0.9 : 1.04 + 0.1 * br; E.face = damp(E.face, hold ? 0 : 1.1 * ss(1.2, 2.4, t), 2.4, dt); this.suck(E, dt, near ? ss(1.4, 2.4, t) * (0.4 + 0.35 * this.faced) : 0, 0.40); this.dread = 0.4 * (1 - this.faced); G.audio.set?.('heart', 0.55 * a * (1 - ss(0.85, 1, this.faced))); this.hearted = true; const s = Math.floor(this.pr / 1.9); if (s !== this.beat) { this.beat = s; this.shells.hear(e.x, e.z, G.t, 0.5); }
      if (this.faced >= 1) { this.set('fold'); this.fold = 1; G.audio.set?.('heart', 0); this.snd('hush_close', 'rustle', { pos: E.p.clone(), gain: 1, rate: 0.7 }); this.from = this.body.ends.map(q => ({ p: q.p.clone(), m: q.m.clone(), up: q.up.clone() })); } return;
    }
    // it has what it wanted. It lays itself down by the wall, folded once, like something that somebody will fetch
    if (this.m === 'fold') { const u = ss(0.3, 2.4, this.T), z = r.z > 16.1 ? 16.56 : 15.64; for (let i = 0; i < 2; i++) { const q = this.end(i), a = this.from[i]; T.set(r.x + (i ? 0.29 : -0.29), 0.27, z); q.p.lerpVectors(a.p, T, u); M.set(i === this.foot ? 0.2 : -0.2, 0.1, z > 16 ? -1 : 1).normalize(); q.m.lerpVectors(a.m, M, u).normalize(); q.up.lerpVectors(a.up, UP, u); q.openTo = 0; q.press = 0; q.trem = q.face = q.maw = 0; q.tuck = ss(0.6, 2, this.T); } this.level = 0; return; }
  }

  // ---------- caught ----------
  catch() { if (this.guest) { this.hurt(); return; } if (this.state === 'grab' || this.facing && this.faced >= 1) return; const c = this.G.camera; this.cam0 = { t: 0, n: 0, o: 0, p: c.position.clone(), q: c.quaternion.clone(), v: this.deaths++ % 3, e: this.end(1 - this.foot).p.clone() }; super.catch(); this.m = 'grab'; this.step = null; if (!this.body.on) { const f = this.P; this.put(f.pos.x + 1, f.pos.z); this.cam0.e.copy(this.end(1).p); } this.clearSide(); this.snd('hush_take', 'rustle', { gain: 1.2, rate: 0.6 }); this.G.audio.hush?.(1.8, 0.02, 0.35); }
  // the nearest direction in which there is room for it before your face: not through a door that stands open
  clearSide() {
    const g = this.cam0, x = g.e.x - g.p.x, z = g.e.z - g.p.z, l = hyp(x, z) || 1, W = this.world, free = b => { const s = Math.sin(b), k = Math.cos(b), dx = (x * k - z * s) / l, dz = (x * s + z * k) / l; for (const o of [-0.34, 0, 0.34]) { const h = W.ray(g.p.x - dz * o * 0.6, g.p.y, g.p.z + dx * o * 0.6, dx, 0, dz, 0.85, 'solid'); if (h) return false; } g.e.set(g.p.x + dx * l, g.e.y, g.p.z + dz * l); return true; }; for (const b of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 3]) if (free(b)) break;
  }
  grab(dt, G) {
    const g = this.cam0, t = g.t += dt, C = G.camera, calm = G.settings.calm, i = 1 - this.foot, E = this.end(i), f = this._gf ||= V(), to = this._gt ||= V(), M4 = this._gm ||= new THREE.Matrix4(), Q = this._gq ||= new THREE.Quaternion(), u = this._gu ||= V(); f.copy(g.e).sub(g.p); if (f.lengthSq() < 0.01) f.set(0, 0, -1); f.normalize(); if (Math.abs(f.y) > 0.75) { f.y *= 0.5; f.normalize(); }
    // Your head is turned to it, and there is the skin, blank and tight. Then it is drawn in, where a mouth would be, by the breath you are drawing; and let out; and with each breath it is nearer, until there is no more air.
    // 0: three breaths. 1: its hand has you from below first, then two. 2: you do not dare to breathe, it is a hand's breadth away and nothing moves, and then one, that does not end
    M4.lookAt(g.p, to.copy(g.p).add(f), UP); Q.setFromRotationMatrix(M4); const k = ss(0, calm ? 0.45 : 0.28, t), roll = g.v === 1 ? 0.20 : g.v === 2 ? -0.12 : 0.05; C.quaternion.copy(g.q).slerp(Q, k); if (!calm) C.rotateZ(roll * ss(0.5, 1.4, t)); C.position.copy(g.p); C.updateMatrixWorld(true); C.matrixWorld.extractBasis(to, u, this._gz ||= V());
    const d0 = clamp(g.e.distanceTo(g.p), 0.5, 1.4), B3 = GASPS[g.v]; let maw = 0, near = lerp(d0, B3.at[0], ss(0, 0.32, t)), n = 0; for (const [a, b, c] of B3.air) { if (t < a) break; n++; const x = (t - a) / (b - a); maw = c * (n === B3.air.length ? ss(0, 0.8, x) : x < 0.5 ? ss(0, 0.45, x) : lerp(1, -0.35, ss(0.5, 1, x))); near = lerp(B3.at[n - 1], B3.at[n], ss(0, n === B3.air.length ? 1 : 0.55, x)); if (g.n < n) { g.n = n; this.snd('_in', '_in', { gain: 0.8 + 0.25 * n, rate: 0.95 + 0.2 * n }); if (n === B3.air.length) this.snd('gasp', 'gasp', { gain: 0.55, rate: 0.9 }); } else if (g.o < n && x > 0.5 && n < B3.air.length) { g.o = n; this.snd('_out', '_out', { gain: 0.8, rate: 1.25 }); } }
    // what is drawn in lies a little below the middle of the skin: the last breath brings it before your eyes
    E.p.copy(g.p).addScaledVector(f, near).addScaledVector(u, lerp(-0.01, 0.040, ss(0.42, 0.24, near))); E.m.copy(f).negate(); E.up.copy(u); E.open = E.openTo = 1.1; E.trem = 0; E.press = 0; E.face = damp(E.face, 0.5, 3, dt); E.maw = maw; E.reach = g.v === 1 ? ss(0.06, 0.4, t) * (1 - ss(1.0, 1.3, t)) : 0; E.at.copy(g.p).addScaledVector(f, 0.23).addScaledVector(u, -0.05);
    this.body.U.uSelf.value = 0.12 * ss(0.05, 0.4, t) * (1 - ss(1.40, 1.6, t)); if (G.fx) { G.fx.shake = calm ? 0 : 0.35 * ss(0.15, 0.35, t) * (1 - ss(0.5, 0.8, t)); this.fx = true; }
  }

  // ---------- every frame ----------
  reset() {
    const G = this.G; this.wrap(false); if (G?.audio) { for (const n of Object.keys(this.mute)) this.free(n); if (this.dead) G.audio.alive?.(4); if (this.hearted) G.audio.set?.('heart', 0); } this.dead = this.hearted = false; this.mute = {}; for (const d of this.opened) d.set(0, 99); this.opened.length = 0; this.tileBack(); this.rang?.stop?.(); this.rang = this.ringer = this.later = null; if (this.fx && G?.fx) G.fx.shake = 0; this.fx = false; this.shells.clear(); this.litter.clear(); this.grown = 0; this.li = 0; for (const q of this.at) if (q) q.has = undefined; this.at.length = 0; this.cam = null; this.gone(); this.clean(); this.called = false; this.flare = 0; for (const E of this.body.ends) E.trem = E.face = E.maw = E.reach = 0; this.dim?.clear(); for (const [l, g, k, q, f] of this.exitWere || []) { l.goal = g; l.k = k; l.rate = q; l.flicker = f; l.glow?.(k); } this.exitWere = null; this.tk = 1; this.lit0 = false; this.bp = 0; this.body.U.uSelf.value = 0; super.reset();
  }
  update(dt, t, G) {
    super.update(dt, t, G); const B = this.body, S = this.shells.U, p = this.P; S.uT.value = t % 3600;
    if (this.cam) { this.cam.t = (this.cam.t || 0) + dt; if (this.m === 'drop' ? this.dropping(dt, this.cam) : this.posing(dt, this.cam)) { this.cam = null; this.tileBack(); this.group.visible = false; } }
    else if (this.active) {
      this.follow(); if (this.seed.length && Math.floor(t * 8) !== this.sown) { this.sown = Math.floor(t * 8); this.sow(false); }
      if (this.state === 'grab') this.grab(dt, G); else { this.listen(dt); this.things(dt); if (this.facing) this.lastWay(dt, G); else if (this.state === 'hunt' || this.guest) this.think(dt, G); else if (this.om?.k === 'lie') this.omening(dt); else if (this.m === 'up') { this.T += dt; this.rise(dt); } else if (this.m !== 'away') this.leaveNow(); if (this.om && this.om.k !== 'lie') this.omening(dt); }
      if (this.tile && this.m !== 'up') { const q = this.tile; q.wait = (q.wait || 0) + dt; if (q.wait > 1.5 && !this.seenAt((q.t.x0 + q.t.x1) / 2, 2.5, (q.t.z0 + q.t.z1) / 2)) this.tileBack(); }
    }
    if (this.dim?.size || B.on) this.lamps(dt); this.way(dt); B.U.uVeil.value = this.m === 'fold' ? 0.4 : 1; if (this.active && !this.guest && !this.fx && G.fx.shake > 0) G.fx.shake = Math.max(0, G.fx.shake - dt * 1.6);
    // how it stands there: open to what it has just heard, quite still while it listens
    this.flare = damp(this.flare || 0, 0, 1.1, dt); if (B.on) { const f = 1 - this.foot; for (let i = 0; i < 2; i++) { const E = this.end(i); if (['roam', 'go', 'lie', 'door', 'come'].includes(this.m) && !this.step) { E.openTo = 0.9 + 0.3 * this.flare; if (E.p.y < 0.1 || this.m === 'lie') E.press = damp(E.press, 1, 8, dt); E.trem = damp(E.trem, i === f ? this.flare : 0, 6, dt); } if (this.m !== 'feel' && this.m !== 'chest' && this.state !== 'grab') { const k = i === f && this.m !== 'fold' && this.m !== 'up' ? clamp(this.flare * 0.7) : 0; E.face = damp(E.face, k, k > E.face ? 5 : 1.6, dt); if (this.m !== 'wind') E.maw = damp(E.maw, 0, 5, dt); if (this.m === 'turn') E.trem = damp(E.trem, this.flare, 9, dt); } E.open = damp(E.open, E.openTo, this.m === 'turn' || this.m === 'wind' ? 14 : 6, dt); } const E = this.end(f), b = B.ends[0].p, c = B.ends[1].p; this.pos.x = (b.x + c.x) / 2; this.pos.z = (b.z + c.z) / 2; this.head.copy(E.p); this.yaw = Math.atan2(E.m.x, E.m.z); B.lay(dt, t); }
    const d = B.on ? Math.min(B.ends[0].p.distanceTo(p.eye), B.ends[1].p.distanceTo(p.eye), hyp(this.pos.x - p.eye.x, this.pos.z - p.eye.z)) : 99, to = this.m === 'fold' ? 0 : ss(5.5, 1.3, d); this.near = damp(this.near, to, to > this.near ? 1.6 : 0.9, dt); this.quiets = this.active && !this.guest ? this.near : 0; if (this.state !== 'grab') B.U.uSelf.value = this.facing ? 0.40 * ss(2.3, 1, d) : Math.max(0.12 * this.near, 0.07 * ss(13, 4, d), 0.19 * ss(4.2, 2.4, d));      // dry skin holds what light there is
    B.U.uEdge.value = B.on && this.m !== 'fold' ? this.state === 'grab' ? 0.35 : ss(4.5, 2.6, d) + (this.facing ? 0 : ss(1.5, 0.9, d)) : 0;      // above 1: so near that the felt itself needs an outline
    S.uEdge.value = damp(S.uEdge.value, this.facing ? 1 : 0, 1.2, dt);
    S.uIt.value.set(this.pos.x, this.pos.z, B.on && !this.facing ? 1 : 0, 0); S.uMe.value.set(p.pos.x, p.pos.z, damp(S.uMe.value.z, p.breathHeld ? 0 : 0.16 + 0.10 * Math.sin(t * 1.6), 5, dt), 0); if (this.active) this.machines(dt);
  }
}
