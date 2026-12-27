// What crawls, close to you. Few things, each of them once or twice in a night, and every one of them has noticed you:
// Choir  a place behind you where very many small feet run over a wall. Turn the light on it, and there is not a sound and nothing moves. The second time you turn round, they are standing there in the shape of somebody.
// Shape  hundreds of them run together on a wall and stand still, and what they stand as is a person: first anybody, then you with your torch, then the wall is black with them and only the place where you would lean is clean.
// Hand   one comes along the torch in your hand and out on to the glass. What it throws on the wall is as large as the wall.
// Hang   after she has gone and there is quiet at last, one lets itself down on a thread before your face.
// Press  the ceiling tiles bend under a weight that goes from one to the next.
import * as THREE from 'three';
import * as P from '../plan.js';
const { H, clamp, lerp, ss } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), _a = V(), _b = V(), _c = V(), _d = V();

// ---------- the outline of a person, flat on a wall: u aside, v up. Below 0 is inside, in metres
const cap = (u, v, a, b, r0, r1) => { const x = b[0] - a[0], y = b[1] - a[1], k = clamp(((u - a[0]) * x + (v - a[1]) * y) / (x * x + y * y)); return Math.hypot(u - a[0] - x * k, v - a[1] - y * k) - lerp(r0, r1, k); };
const BODY = [[[0, 1.63], [0, 1.68], 0.1, 0.105], [[0, 1.42], [0, 1.56], 0.06, 0.055], [[-0.13, 1.38], [0.13, 1.38], 0.075, 0.075], [[0, 1.34], [0, 0.98], 0.17, 0.15], [[-0.09, 0.95], [-0.115, 0.5], 0.085, 0.062], [[-0.115, 0.5], [-0.125, 0.03], 0.06, 0.042], [[0.09, 0.95], [0.1, 0.5], 0.085, 0.062], [[0.1, 0.5], [0.13, 0.03], 0.06, 0.042]];
const HANG = [[[-0.2, 1.38], [-0.265, 1.1], 0.055, 0.045], [[-0.265, 1.1], [-0.275, 0.8], 0.043, 0.036]], HANG2 = HANG.map(([a, b, r, s]) => [[-a[0], a[1]], [-b[0], b[1]], r, s]), HOLD = [[[0.2, 1.38], [0.36, 1.17], 0.055, 0.046], [[0.36, 1.17], [0.42, 1.43], 0.044, 0.038], [[0.36, 1.45], [0.6, 1.5], 0.026, 0.034]];
const SHAPES = [[...BODY, ...HANG, ...HANG2], [...BODY, ...HANG, ...HOLD]], person = (i, u, v, low) => { let d = 9; const k = low ? 1.5 : 1; for (const c of SHAPES[i]) d = Math.min(d, cap(u, v * k, ...c)); return d; };

// ---------- tiles that bend under somebody's weight
class Press {
  constructor(f) { this.f = f; this.l = []; }
  at(x, z, k = 1) { const t = this.f.holes.tile(x, z); if (!t || !t.on || t.was || this.l.length > 5) return; const a = Math.atan2(z - t.z, x - t.x), c = Math.cos(a), s = Math.sin(a); this.l.push({ t, T: 0, d: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => -k * (0.016 + 0.007 * (p * c + q * s))) }); }
  drop(t) { const i = this.l.findIndex(q => q.t === t); if (i >= 0) { this.back(this.l[i].t); this.l.splice(i, 1); } }
  back(t) { if (t.was) { this.f.world.tiles.set(t, { ...t.was }); t.was = null; } }
  update(dt) { for (let i = this.l.length - 1; i >= 0; i--) { const q = this.l[i]; q.T += dt; if (q.T > 1.5) { this.back(q.t); this.l.splice(i, 1); continue; } const k = ss(0, 0.16, q.T) * (1 - ss(0.5, 1.5, q.T)); this.f.world.tiles.set(q.t, { dy: q.d.map(d => 0.001 + d * k) }); } }
  clear() { for (const q of this.l) this.back(q.t); this.l.length = 0; }
}

export class Near {
  // geo, depth: the fine small one and how it is drawn into a shadow; thread: the material of a thread
  constructor(f, geo, depth, thread) {
    this.f = f; this.press = new Press(f); this.more = [];
    // it is not seen itself, only what it keeps from the light
    const g = new THREE.BufferGeometry(); for (const k in geo.attributes) if (k !== 'iA') g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.boundingSphere = geo.boundingSphere; g.setAttribute('iA', this.iA = new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    const m = this.shade = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 1); m.customDepthMaterial = depth; m.castShadow = true; m.frustumCulled = false; m.visible = false; m.name = 'on the glass'; f.group.add(m);
    const q = this.line = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 1, 1, 24), thread.clone()); this.lineU = q.material.uniforms; q.material.depthTest = true; q.frustumCulled = false; q.visible = false; q.renderOrder = 8; f.group.add(q); this.clear();
  }
  // stop(): whatever is going on breaks off. clear(): and the night has seen none of it
  stop() { this.choir?.v?.stop?.(0.05); this.f.swarm?.pin.fill(0); this.press.clear(); this.more.length = 0; this.sh = this.hd = this.hg = this.choir = null; this.shade.visible = this.line.visible = false; if (this.f.swarm) this.f.swarm.hold = 0; }
  clear() { this.stop(); Object.assign(this, { turns: 0, shapes: 0, hands: 0, hangs: 0, nextC: rnd(18, 30), nextS: rnd(10, 22), rest: 0 }); }
  get busy() { return !!(this.sh || this.hd || this.hg); }
  snd(...a) { return this.f.snd(...a); }

  // ---------- a piece of bare wall, d metres away between two angles from where the player looks
  wall(a0, a1, near, far) {
    const W = this.f.world, S = this.f.swarm, p = this.f.G.player, e = p.eye; let best = null, bs = 0; if (P.roomAt(p.pos.x, p.pos.z)?.wall === 'panel') return null;      // dark wood, and it stands off the wall: they would not be seen on it
    for (let i = 0; i < 70; i++) { const a = p.yaw + rnd(a0, a1) * (Math.random() < 0.5 ? 1 : -1), x = -Math.sin(a), z = -Math.cos(a), r = W.ray(p.pos.x, 1.2, p.pos.z, x, 0, z, far + 0.5, 'solid'); if (!r || r.c.tag !== 'wall' || r.t < near || r.t > far || r.ny) continue; const face = -(x * r.nx + z * r.nz), s = face * (1 - Math.abs(r.t - 4.2) * 0.1) * rnd(0.85, 1); if (face < 0.45 || s < bs) continue;
      const wx = p.pos.x + x * r.t, wz = p.pos.z + z * r.t, ax = r.nz, az = -r.nx; let ok = [-0.36, 0, 0.36].every(u => [0.9, 1.6].every(y => !W.blocked(e.x, e.y, e.z, wx + ax * u + r.nx * 0.05, y, wz + az * u + r.nz * 0.05, 'sight'))); for (const u of [-0.45, 0, 0.45]) for (const v of [0.18, 0.9, 1.75]) { if (!ok) break; const ox = wx + ax * u + r.nx * 0.45, oz = wz + az * u + r.nz * 0.45, c = S.probe(ox, v, oz, -r.nx, 0, -r.nz, 0.6); ok = c === r.c && Math.abs(S.hit.t - 0.45) < 0.02; } if (ok) { bs = s; best = { x: wx, z: wz, nx: r.nx, nz: r.nz, ax, az, c: r.c, t: r.t }; } }
    return best;
  }
  // kind 0 anybody, 1 you, 2 where you are not. there: they stand already (nobody is looking), else they come running from the floor and the ceiling
  shape(kind, { there = false, w = null } = {}) {
    if (this.sh) return false; w ||= this.wall(0, 0.6, 2.4, 7.6); if (!w) return false; const S = this.f.swarm, A = S.A, low = this.f.G.player.stance === 'crouch', list = [], hole = kind === 2, st = hole ? 0.038 : 0.0335, U = hole ? 1.15 : 0.66, T = hole ? 2.35 : 1.85, free = s => [0.45, 0.62].every(u => S.probe(w.x + w.ax * u * s + w.nx * 0.45, 1.4, w.z + w.az * u * s + w.nz * 0.45, -w.nx, 0, -w.nz, 0.6) === w.c && Math.abs(S.hit.t - 0.45) < 0.02), flip = free(1) ? free(-1) && Math.random() < 0.5 ? -1 : 1 : -1; /* the arm goes up on the side where there is wall */ let row = 0;
    for (let v = 0.02; v < T; v += st * 0.87, row++) for (let u = -U + (row % 2) * st / 2; u < U; u += st) { const x = u + rnd(-0.3, 0.3) * st, y = v + rnd(-0.3, 0.3) * st, d = person(0, x * flip, y, low); if (hole ? d < 0.02 || Math.abs(x) < 0.22 && y < 1.1 || Math.random() > Math.exp(-d * 8.5) * 1.5 : d > -0.004) continue; const q = S.probe(w.x + w.ax * x + w.nx * 0.3, y, w.z + w.az * x + w.nz * 0.3, -w.nx, 0, -w.nz, 0.4); if (q !== w.c) continue; list.push([x, y]); }
    if (list.length < 250) return false; const e = this.f.G.player.pos; let k = 0, tries = 0; const idx = []; while (k < list.length && tries++ < S.S.length) { const i = S.cur = ((S.cur || 0) + 1) % S.S.length; if (S.pin[i] || S.on[i] && Math.hypot(A.px[i] - e.x, A.pz[i] - e.z) < 2.6) continue; idx.push(i); k++; }
    for (let j = 0; j < idx.length; j++) { const i = idx[j], [x, y] = list[j], up = Math.random() < 0.5, x0 = there ? x : x + rnd(-0.7, 0.7), y0 = there ? y : up ? H - 0.01 : 0.01; S.put(i, w.x + w.ax * x0, y0, w.z + w.az * x0, w.nx, 0, w.nz, w.c, there ? 1 : 0.05); S.pin[i] = 1; A.age[i] = 0.01; A.tx[i] = x; A.ty[i] = y; A.qx[i] = x0; A.qy[i] = y0; A.pt[i] = there ? 9 : -rnd(0, 0.8) - 0.4 * Math.abs(y - y0) * Math.random(); A.size[i] = rnd(0.015, 0.022); A.tone[i] = rnd(-0.35, -0.1); this.head(i, w, rnd(-1, 1), rnd(-1, 1)); }
    this.sh = { kind, w, idx, low, flip, t: 0, look: 0, s: there ? 'stand' : 'come', hole, seenT: 0 }; this.shapes++; if (!there) { this.snd('small_many', { x: w.x, y: 0.4, z: w.z }, 0.8); this.snd('small_skitter', { x: w.x, y: 2.3, z: w.z }, 0.7); } return true;
  }
  head(i, w, u, v) { const A = this.f.swarm.A, l = Math.hypot(u, v) || 1; A.hx[i] = w.ax * u / l; A.hy[i] = v / l; A.hz[i] = w.az * u / l; }
  doShape(dt, G) {
    const h = this.sh; if (!h) return; const f = this.f, S = f.swarm, A = S.A, w = h.w, p = G.player, d = Math.hypot(p.pos.x - w.x, p.pos.z - w.z), see = f.seen(w.x + w.nx * 0.1, 1.35, w.z + w.nz * 0.1, 9), lit = p.torchOn || f.world.lightAt(w.x + w.nx * 0.4, 1.4, w.z + w.nz * 0.4) > 0.12; h.t += dt; let run = 0; const wide = h.idx;
    for (const i of wide) { if (!S.pin[i]) continue; const q = A.pt[i]; if (q >= 9) { A.sp[i] = 0; if (Math.random() < dt * 0.05) A.ph[i] = (A.ph[i] + 0.12) % 1; continue; } A.pt[i] += dt; if (q < 0) { A.grow[i] = 0; run++; continue; } const dx = A.tx[i] - A.qx[i], dy = A.ty[i] - A.qy[i], l = Math.hypot(dx, dy) || 1e-3, k = clamp(q * 1.5 / l), s = Math.sin(k * 9 + A.seed[i] * 9) * 0.05 * (1 - k), X = A.qx[i] + dx * k - dy / l * s, Y = A.qy[i] + dy * k + dx / l * s; A.px[i] = w.x + w.ax * X; A.py[i] = Y; A.pz[i] = w.z + w.az * X; A.sp[i] = 1.1; this.head(i, w, dx, dy); run++; if (k >= 1) { A.pt[i] = 9; A.sp[i] = 0; this.head(i, w, rnd(-1, 1), rnd(-1, 1)); } }
    if (h.s === 'come' && !run) { h.s = 'stand'; h.t = 0; S.hold = 0.6; } if (h.s === 'stand') {      // not a leg moves. The rest of them hold still as well, and it is quiet
      if (see > 0.3 && lit && d < 9) { h.look += dt; S.hold = Math.max(S.hold, 0.25); if (!h.told) { h.told = 1; f.told?.('shape ' + h.kind); } }
      if (!h.arm && h.kind === 1 && h.look > 1.1) { h.arm = 1; for (const i of h.idx) if (A.tx[i] * h.flip > 0.19 && A.ty[i] * (h.low ? 1.5 : 1) > 0.76) { A.qx[i] = A.tx[i]; A.qy[i] = A.ty[i]; let u = 0, v = 0, n = 0; do { u = rnd(0.16, 0.66); v = rnd(1.05, 1.6); } while (++n < 60 && Math.min(...HOLD.map(c => cap(u, v, ...c))) > -0.004); A.tx[i] = u * h.flip; A.ty[i] = v / (h.low ? 1.5 : 1); A.pt[i] = rnd(-0.5, 0); } this.snd('small_skitter', { x: w.x, y: 1.4, z: w.z }, 0.9, 0.8); }      // it lifts its arm, as you do
      if (h.look > (h.kind === 1 ? 4.2 : 3) || d < 1.5 && h.look > 0.15 || h.t > 26 || d > 13 || f.h.mode === 'open' || f.h.mode === 'floor') this.burst(d); }
  }
  burst(d = 3) { const h = this.sh; if (!h) return; const S = this.f.swarm, A = S.A, w = h.w; this.sh = null; this.rest = 12; if (h.look < 0.4) { this.shapes--; this.nextS = this.f.gT = 5; } /* nobody saw it: it does not count */ this.nextC = Math.max(this.nextC, 14); for (const i of h.idx) if (S.pin[i]) { S.pin[i] = 0; A.tone[i] = Math.random(); if (d > 9) { S.on[i] = 0; continue; } S.stand(i, w.nx, 0, w.nz, w.c, w.ax * (A.tx[i] * 2 + rnd(-0.6, 0.6)), -rnd(0.3, 1.4), w.az * (A.tx[i] * 2 + rnd(-0.6, 0.6))); A.wait[i] = rnd(0.7, 1.6); A.go[i] = rnd(0.7, 1.5); A.age[i] = 0.01; A.grow[i] = Math.max(0.2, A.grow[i]); } S.hold = 0; if (d < 9) { this.snd('small_many', { x: w.x, y: 0.9, z: w.z }, 1.2, 1.1); this.snd('small_skitter', { x: w.x, y: 0.3, z: w.z }, 0.9); } }

  // of itself, now and then, while nothing hunts: whatever the story does, it is to be met. Tries once in a second until there is a wall
  tick(dt, quiet) { if (!quiet || this.shapes > 2 || (this.nextS -= dt) > 0) return; this.nextS = 1; if (!this.busy && !this.choir && this.rest <= 0 && this.shape(this.shapes)) this.nextS = rnd(55, 80); }

  // ---------- many feet, behind you
  sing(dt, G, loud = 1) {
    const f = this.f, p = G.player, c = this.choir; if (!c) { if (this.busy || f.loose || (this.nextC -= dt) > 0) return; this.nextC = 2; const w = this.wall(1.9, 3.1, 1.6, 5.2); if (!w) return; const n = this.turns, shape = n > 0 && this.shapes < 3 && this.shape(this.shapes, { there: true, w }); this.choir = { w, t: 0, shape, v: G.audio.voice?.('small_swarm', V(w.x + w.nx * 0.1, 1.1, w.z + w.nz * 0.1), { gain: 0 }) }; return; }
    c.t += dt; const w = c.w, cam = G.camera.getWorldDirection(_c), dx = w.x - p.pos.x, dz = w.z - p.pos.z, d = Math.hypot(dx, dz) || 1, on = (dx * cam.x + dz * cam.z) / d / (Math.hypot(cam.x, cam.z) || 1); c.v?.gain?.(loud * 1.5 * ss(0, 4, c.t)); if (c.t > 1 && (c.tap = (c.tap || 0) - dt) < 0) { c.tap = rnd(0.5, 1.4); this.snd('small_skitter', { x: w.x + w.ax * rnd(-0.6, 0.6), y: rnd(0.2, 2), z: w.z + w.az * rnd(-0.6, 0.6) }, 0.5 * loud * ss(0, 4, c.t)); }
    if (c.t > 1.2 && on > 0.72) { // turned round: not a sound, and wherever they were they stop
      c.v?.stop?.(0.02); this.choir = null; this.turns++; f.swarm.hold = rnd(1.5, 2.4); this.nextC = rnd(30, 48); f.told?.('turned to the feet'); return; }
    if (d > 9 || c.t > 17 || f.loose) { c.v?.stop?.(0.8); this.choir = null; this.nextC = rnd(14, 26); if (this.sh && d > 9) this.burst(d); }
  }

  // ---------- one on your torch
  hand() { const p = this.f.G.player; if (this.hd || !p.torchOn || p.stance !== 'stand' || !p.torchHold || (this.f.world.ray(p.eye.x, p.eye.y, p.eye.z, -Math.sin(p.yaw), 0, -Math.cos(p.yaw), 9)?.t ?? 9) > 5) return false; /* it needs a wall to be large on */ this.hd = { t: 0, ph: 0, side: Math.random() < 0.5 ? 1 : -1, id: Math.random(), a: rnd(-0.6, 0.6) }; this.hands++; this.snd('small_skitter', null, 0.3, 1.3); this.f.told?.('one on the torch'); return true; }
  doHand(dt, G) {
    const h = this.hd; this.shade.visible = false; if (!h) return; const p = G.player; if (!p.torchOn || p.hidden) { this.hd = null; return; } h.t += dt; const t = h.t, L = p.torch, T = _a.setFromMatrixPosition(L.matrixWorld), D = _b.setFromMatrixPosition(L.target.matrixWorld).sub(T).normalize(), cam = G.camera;
    if (t < 2.3) { // along the tube, on the side that you see
      const k = t / 2.3, y = lerp(0.1, -0.126, k), q = p.torchHold.localToWorld(_c.set(0, y, -0.007)), ax = _d.set(0, -1, 0).transformDirection(p.torchHold.matrixWorld), n = V().copy(cam.position).sub(q); n.addScaledVector(ax, -n.dot(ax)).normalize(); const r = lerp(0.023, 0.029, ss(0.55, 0.8, k)); q.addScaledVector(n, r); h.ph = (h.ph + dt * 0.098 / 0.0085 * 0.57) % 1; this.more.push({ u: n, f: V().copy(ax), p: V().copy(q), s: 0.0085, ph: h.ph, amp: 1, id: h.id, tone: 0.3 }); return; }
    // on the glass. It goes to the middle, stops, turns to and fro, and goes on
    const u = t - 2.3, go = u < 1.5 ? u : u < 4.2 ? 1.5 : u - 2.7, off = -0.062 + go * 0.04, still = u > 1.5 && u < 4.2, R = _c.set(0, 1, 0).cross(D).normalize(), U = V().crossVectors(D, R), a = h.a + (still ? 0.9 * Math.sin((u - 1.5) * 1.9) : 0), c = Math.cos(a), s = Math.sin(a); if (still && !h.s) { h.s = 1; this.snd('small_silk', null, 0.35, 1.3); } if (off > 0.075) { this.hd = null; this.f.swarm.cross({ sp: 0.05 }); return; }
    if (!still) h.ph = (h.ph + dt * 0.04 / 0.0165 * 0.57) % 1; // The lamp is wide: what is right before it only makes the light a little weaker. So the thing that throws the shadow hangs half way to the wall, and is as much larger
    const W = this.f.world.ray(T.x, T.y, T.z, D.x, D.y, D.z, 9)?.t ?? 9, far = h.far = h.far ? lerp(h.far, W * 0.78, 1 - Math.exp(-dt * 8)) : W * 0.78, K = far / 0.12, x = off * h.side * K, at = V().copy(T).addScaledVector(D, far).addScaledVector(R, x).addScaledVector(U, (0.006 * Math.sin(u * 0.9) - 0.004) * K), fw = V().copy(R).multiplyScalar(c * h.side).addScaledVector(U, s), up = V().copy(D); this.f.swarm.mat(this.shade.instanceMatrix.array, 0, up.x, up.y, up.z, fw.x, fw.y, fw.z, at.x, at.y, at.z, 0.036 * K); this.shade.instanceMatrix.needsUpdate = true; this.iA.setXYZW(0, h.ph, still ? 0.15 : 1, h.id, 0); this.iA.needsUpdate = true; this.shade.visible = true;
  }

  // ---------- one on a thread, when you thought it was over
  hang() { const f = this.f, a = this.hg || this.rest > 0 ? null : f.ahead(0.82, rnd(-0.08, 0.08), 1.6); if (!a || !f.world.canStand(a.x, a.z)) return false; this.hg = { x: a.x, z: a.z, t: 0, id: Math.random(), y: H, up: 0, side: rnd(0, 6) }; this.hangs++; f.told?.('one on a thread'); return true; }
  doHang(dt, t, G) {
    const h = this.hg; this.line.visible = false; if (!h) return; const e = G.player.eye, d = Math.hypot(h.x - e.x, h.z - e.z); h.t += dt; const goal = h.up ? H + 0.1 : Math.min(H - 0.3, e.y + 0.03); h.y += clamp(goal - h.y, -dt * 0.42, dt * (h.up ? 2.2 : 0.3)); if (!h.up && d < 0.42 && Math.abs(h.y - e.y) < 0.35) { h.up = 1; this.f.touch(1.8); this.f.swarm.cross({ size: 0.013, sp: 0.05 }); this.snd('small_silk', null, 0.9); this.snd('small_skitter', null, 0.7); this.hg = null; return; } if (!h.up && (h.t > 13 || d > 4)) h.up = 1; if (h.y >= H) { this.hg = null; return; }
    const w = 0.014 * Math.sin(t * 1.1), x = h.x + w, z = h.z + 0.01 * Math.sin(t * 0.8 + 2), a = Math.atan2(e.x - x, e.z - z) + 1.25 * Math.sin(t * 0.37 + h.side); this.more.push({ u: V(Math.sin(a), 0.12, Math.cos(a)).normalize(), f: V(0, -1, 0), p: V(x, h.y, z), s: 0.056, ph: (t * (h.up ? 3 : 0.35)) % 1, amp: h.up ? 0.8 : 0.45, id: h.id, tone: -0.35 });
    const m = this.line, L = H - h.y; m.visible = true; m.position.set((x + h.x) / 2, h.y + L / 2, (z + h.z) / 2); m.scale.set(0.8, L, 1); m.rotation.set(0, Math.atan2(e.x - x, e.z - z), 0); this.lineU.uK.value = 1; this.lineU.uL.value = 0.05 + (G.player.torchOn ? 0.45 : 0) + 0.2 * G.world.lightAt(x, h.y, z);
  }
  update(dt, t, G) { this.more.length = 0; this.rest -= dt; this.press.update(dt); this.doShape(dt, G); this.doHand(dt, G); this.doHang(dt, t, G); }
}
