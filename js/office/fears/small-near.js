// What crawls, close to you. Few things, each of them once or twice in a night, and every one of them has noticed you:
// Choir  a place behind you where very many small feet run over a wall. Turn the light on it, and there is not a sound and nothing moves. The second time you turn round, they are standing there in the shape of somebody.
// Shape  hundreds of them run together on a wall, on top of each other, and what they stand as is a person: first anybody, then you with your torch, then the wall is black with them and only somebody who stood there is left free. It never quite keeps still, and some fall off.
//        The outline is that of a real body (assets/office/small-people.bin, made by tools/office/small-people.mjs). Under the thick of it lies a blot of shadow, for nothing there lets any light through.
// Looking for a wall and putting several hundred of them on it takes too long for one frame: both are done a little at a time (seek, job).
// Hand   one comes along the torch in your hand and out on to the glass. What it throws on the wall is as large as the wall.
// Hang   after she has gone and there is quiet at last, one lets itself down on a thread before your face.
// Press  the ceiling tiles bend under a weight that goes from one to the next.
import * as THREE from 'three';
import * as P from '../plan.js';
const { H, clamp, lerp, ss } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), _a = V(), _b = V(), _c = V(), _d = V();

// ---------- the outline of a person, flat on a wall: u aside, v up. How far outside, in metres; below 0 is inside. 0 stands, 1 has lifted the torch
let MAP = null; const PW = 160, PH = 200, person = (i, u, v) => { const x = Math.round((u + 0.8) * 100), y = Math.round(v * 100); return x < 0 || y < 0 || x >= PW || y >= PH ? 0.127 : (MAP[i * PW * PH + y * PW + x] - 128) / 1000; };
export const outlines = bytes => { MAP = bytes; };
const BLOT = [`varying vec2 vP; void main(){ vP = vec2(position.x*2.5, (position.y+.5)*2.56); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`, `varying vec2 vP; uniform sampler2D uMap; uniform vec4 uA; uniform vec3 uC; uniform float uT;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){ vec2 g = texture2D(uMap, vec2((vP.x*uC.z+.8)/1.6, vP.y/2.)).rg; bool off = abs(vP.x) > .79 || vP.y > 1.98; float d = off ? .127 : (mix(g.r, g.g, uA.x)*255.-128.)/1000., w = n(vP*24.+vec2(uT*.5, uT*-.3))*.6+n(vP*61.-uT*.7)*.4, a;
  if(uA.y < .5) a = smoothstep(.004, .036, -d+(w-.5)*.034); else a = smoothstep(.008, .034, d+(w-.5)*.03)*smoothstep(1.02, .5, length(vec2(vP.x/1.05, (vP.y-1.)/1.4))+(w-.5)*.6);
  a *= smoothstep(w*.7, w*.7+.3, uA.z)*step(uC.x, vP.x)*step(vP.x, uC.y)*(.8+.2*w); if(a < .01) discard; gl_FragColor = vec4(.006, .005, .004, a*.96); }`];

// ---------- tiles that bend under somebody's weight
class Press {
  constructor(f) { this.f = f; this.l = []; }
  at(x, z, k = 1, slow = 1) { const t = this.f.holes.tile(x, z); if (!t || !t.on || t.was || this.l.length > 5) return; const a = Math.atan2(z - t.z, x - t.x), c = Math.cos(a), s = Math.sin(a); this.l.push({ t, T: 0, slow, d: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => -k * (0.016 + 0.007 * (p * c + q * s))) }); }
  drop(t) { const i = this.l.findIndex(q => q.t === t); if (i >= 0) { this.back(this.l[i].t); this.l.splice(i, 1); } }
  back(t) { if (t.was) { this.f.world.tiles.set(t, { ...t.was }); t.was = null; } }
  update(dt) { for (let i = this.l.length - 1; i >= 0; i--) { const q = this.l[i]; q.T += dt / q.slow; if (q.T > 1.5) { this.back(q.t); this.l.splice(i, 1); continue; } const k = ss(0, 0.16, q.T) * (1 - ss(0.5, 1.5, q.T)); this.f.world.tiles.set(q.t, { dy: q.d.map(d => 0.001 + d * k) }); } }
  clear() { for (const q of this.l) this.back(q.t); this.l.length = 0; }
}

export class Near {
  // geo, depth: the fine small one and how it is drawn into a shadow; thread: the material of a thread
  constructor(f, geo, depth, thread) {
    this.f = f; this.press = new Press(f); this.more = [];
    // it is not seen itself, only what it keeps from the light
    const g = new THREE.BufferGeometry(); for (const k in geo.attributes) if (k !== 'iA') g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.boundingSphere = geo.boundingSphere; g.setAttribute('iA', this.iA = new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    const m = this.shade = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 1); m.customDepthMaterial = depth; m.castShadow = true; m.frustumCulled = false; m.visible = false; m.name = 'on the glass'; f.group.add(m);
    const q = this.line = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 1, 1, 24), thread.clone()); this.lineU = q.material.uniforms; q.material.depthTest = true; q.frustumCulled = false; q.visible = false; q.renderOrder = 8; f.group.add(q);
    let map = null; if (MAP) { const d = new Uint8Array(PW * PH * 4); for (let i = 0; i < PW * PH; i++) { d[i * 4] = MAP[i]; d[i * 4 + 1] = MAP[PW * PH + i]; } map = new THREE.DataTexture(d, PW, PH); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true; }
    const b = this.blot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { uMap: { value: map }, uA: { value: new THREE.Vector4() }, uC: { value: new THREE.Vector3(-2, 2, 1) }, uT: { value: 0 } }, vertexShader: BLOT[0], fragmentShader: BLOT[1], transparent: true, depthWrite: false, side: THREE.DoubleSide })); b.scale.set(2.5, 2.56, 1); b.frustumCulled = false; b.visible = false; b.renderOrder = 1; b.name = 'blot'; f.group.add(b); this.clear();
  }
  // stop(): whatever is going on breaks off. clear(): and the night has seen none of it
  stop() { if (this.sh) for (const i of this.sh.idx) this.let(i); this.job = null; this.eyes = {}; if (this.blot) this.blot.visible = false; this.choir?.v?.stop?.(0.05); this.f.swarm?.pin.fill(0); this.press.clear(); this.more.length = 0; this.sh = this.hd = this.hg = this.choir = null; this.shade.visible = this.line.visible = false; if (this.f.swarm) this.f.swarm.hold = 0; }
  clear() { this.stop(); Object.assign(this, { turns: 0, shapes: 0, hands: 0, hangs: 0, nextC: rnd(18, 30), nextS: rnd(3, 8), rest: 0 }); }
  get busy() { return !!(this.job || this.sh || this.hd || this.hg); }
  snd(...a) { return this.f.snd(...a); }

  // ---------- a piece of bare wall, near..far metres away between two angles from where the player looks. Asked for in every frame, it tries twice and answers after a second or less, or with null
  seek(key, a0, a1, near, far) {
    const p = this.f.G.player, q = this.eyes[key] ||= { n: 0, best: null, s: 0 }; if (P.roomAt(p.pos.x, p.pos.z)?.wall === 'panel') return null;      // dark wood, and it stands off the wall: they would not be seen on it
    for (let i = 0; i < 2; i++) { const w = this.wall(rnd(a0, a1) * (Math.random() < 0.5 ? 1 : -1), near, far, q.s); if (w) { q.best = w; q.s = w.s; } } if (++q.n < (q.s > 0.75 ? 6 : 24)) return null; const w = q.best; this.eyes[key] = null; return w && this.free(w) ? w : null;
  }
  wall(turn, near, far, least) {
    const W = this.f.world, S = this.f.swarm, p = this.f.G.player, a = p.yaw + turn, x = -Math.sin(a), z = -Math.cos(a), r = W.ray(p.pos.x, 1.2, p.pos.z, x, 0, z, far + 0.5, 'solid'); if (!r || r.c.tag !== 'wall' || r.t < near || r.t > far || r.ny) return null; const face = -(x * r.nx + z * r.nz), s = face * (1 - Math.abs(r.t - 4) * 0.1); if (face < 0.45 || s <= least) return null;
    const w = { x: p.pos.x + x * r.t, z: p.pos.z + z * r.t, nx: r.nx, nz: r.nz, ax: r.nz, az: -r.nx, c: r.c, t: r.t, s }; for (const u of [-0.4, 0, 0.4]) for (const v of [0.18, 0.9, 1.75]) if (!this.bare(w, u, v)) return null; return this.free(w) ? w : null;
  }
  bare(w, u, v) { const S = this.f.swarm; return S.probe(w.x + w.ax * u + w.nx * 0.45, v, w.z + w.az * u + w.nz * 0.45, -w.nx, 0, -w.nz, 0.6) === w.c && Math.abs(S.hit.t - 0.45) < 0.02; }
  free(w) { const e = this.f.G.player.eye; return [-0.3, 0, 0.3].every(u => !this.f.world.blocked(e.x, e.y, e.z, w.x + w.ax * u + w.nx * 0.05, u ? 1.4 : 0.9, w.z + w.az * u + w.nz * 0.05, 'sight')); }
  // kind 0 anybody, 1 you, 2 where you are not. there: they stand already (nobody is looking), else they come running from the floor and the ceiling
  shape(kind, { there = false, w = null } = {}) { if (this.sh || this.job || !w || !MAP) return false; this.job = this.gather(kind, there, w); return true; }
  *gather(kind, there, w) {
    const S = this.f.swarm, A = S.A, hole = kind === 2, list = [], more = [], side = s => [0.45, 0.62].every(u => this.bare(w, u * s, 1.35)), flip = side(1) ? side(-1) && Math.random() < 0.5 ? -1 : 1 : -1; let lo = 0, hi = 0, k = 0;      // the arm goes up on the side where there is wall
    while (lo > -1.2 && [0.4, 1.3, 2.2].every(v => this.bare(w, lo - 0.1, v))) lo -= 0.1; yield; while (hi < 1.2 && [0.4, 1.3, 2.2].every(v => this.bare(w, hi + 0.1, v))) hi += 0.1; yield;
    const st = hole ? 0.04 : 0.0245, U = hole ? 1.2 : 0.62, T = hole ? 2.5 : 1.85; let row = 0; for (let v = 0.012; v < T; v += st * 0.87, row++) { for (let u = -U + (row % 2) * st / 2; u < U; u += st) { const x = u + rnd(-0.5, 0.5) * st, y = Math.max(0.01, v + rnd(-0.5, 0.5) * st); if (x < lo || x > hi) continue; const d = person(0, x * flip, y);
      if (hole) { if (d < 0.014 || d > 0.06 && Math.random() > ss(1.1, 0.5, Math.hypot(x / 1.05, (y - 1) / 1.4))) continue; list.push([x, y, d < 0.035 ? 1 : 0]); if (d < 0.05) list.push([x + rnd(-0.01, 0.01), y + rnd(-0.01, 0.01), 0]); } else if (d < -0.014) list.push([x, y, 0]); else if (Math.random() < Math.exp(-(d + 0.014) / 0.02) * 0.8) list.push([x, y, 1]);
      if (kind === 1 && person(1, x * flip, y) < -0.004 && d > 0) more.push([x, y]); } if (!(row & 3)) yield; }
    if (list.length < 250) { this.nextS = this.f.gT = 1; return; } for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } yield;
    const p = this.f.G.player.pos, idx = [], edge = []; for (let tries = 0; k < list.length && k < 1300 && tries < S.S.length; tries++) { const i = S.cur = ((S.cur || 0) + 1) % S.S.length; if (S.pin[i] || S.on[i] && Math.hypot(A.px[i] - p.x, A.pz[i] - p.z) < 2.6) continue;
      const [x, y, e] = list[k++], up = Math.random() < 0.4, x0 = there ? x : clamp(x + rnd(-0.6, 0.6), lo, hi), y0 = there ? y : up ? H - 0.01 : 0.01; S.put(i, w.x + w.ax * x0, y0, w.z + w.az * x0, w.nx, 0, w.nz, w.c, there ? 1 : 0.05); S.pin[i] = 1; A.sz[i] = A.size[i]; A.tn[i] = A.tone[i]; A.age[i] = 0.01; A.ox[i] = A.tx[i] = x; A.oy[i] = A.ty[i] = y; A.qx[i] = x0; A.qy[i] = y0; A.go[i] = 1.6; A.pt[i] = there ? 9 : -rnd(0, 0.8) - 0.4 * Math.abs(y - y0) * Math.random();
      A.size[i] = e ? rnd(0.012, 0.021) : rnd(0.02, 0.031); A.lift[i] = e ? 0 : rnd(0, 0.022); A.tone[i] = -0.4; this.head(i, w, rnd(-1, 1), rnd(-1, 1)); idx.push(i); edge.push(e); if (!(k % 50)) yield; }
    const b = this.blot, B = b.material.uniforms; b.position.set(w.x + w.nx * 0.004, 1.28, w.z + w.nz * 0.004); b.rotation.set(0, Math.atan2(w.nx, w.nz), 0); B.uA.value.set(0, hole ? 1 : 0, there ? 1 : 0, 0); B.uC.value.set(lo, hi, flip); b.visible = true;
    this.sh = { kind, w, idx, edge, more, flip, t: 0, look: 0, arm: 0, s: there ? 'stand' : 'come' }; this.shapes++; if (!there) { this.snd('small_many', { x: w.x, y: 0.4, z: w.z }, 0.8); this.snd('small_skitter', { x: w.x, y: 2.3, z: w.z }, 0.7); }
  }
  let(i) { const S = this.f.swarm, A = S.A; if (!S.pin[i]) return false; S.pin[i] = 0; A.size[i] = A.sz[i]; A.tone[i] = A.tn[i]; return true; }
  head(i, w, u, v) { const A = this.f.swarm.A, l = Math.hypot(u, v) || 1; A.hx[i] = w.ax * u / l; A.hy[i] = v / l; A.hz[i] = w.az * u / l; }
  doShape(dt, G) {
    for (let i = 0; i < 2 && this.job; i++) if (this.job.next().done) this.job = null;
    const h = this.sh, B = this.blot.material.uniforms, K = B.uA.value; B.uT.value += dt; if (!h) { if (this.blot.visible && (K.z -= dt * 3) <= 0) this.blot.visible = false; return; }
    const f = this.f, S = f.swarm, A = S.A, w = h.w, p = G.player, d = Math.hypot(p.pos.x - w.x, p.pos.z - w.z), see = f.seen(w.x + w.nx * 0.1, 1.35, w.z + w.nz * 0.1, 9), lit = p.torchOn || f.world.lightAt(w.x + w.nx * 0.4, 1.4, w.z + w.nz * 0.4) > 0.12; h.t += dt; let run = 0;
    for (let j = 0; j < h.idx.length; j++) { const i = h.idx[j]; if (!S.pin[i]) continue; const e = h.edge[j]; if (A.pt[i] >= 9) { A.sp[i] = 0; if (Math.random() < dt * (e ? 1.7 : 0.6)) { const r = e ? 0.032 : 0.016; A.qx[i] = A.tx[i]; A.qy[i] = A.ty[i]; A.tx[i] = A.ox[i] + rnd(-r, r); A.ty[i] = Math.max(0.01, A.oy[i] + rnd(-r, r)); A.pt[i] = 0; A.go[i] = rnd(0.05, 0.14); } else continue; }      // it is never quite still
      const q = A.pt[i] += dt; if (q < 0) { A.grow[i] = 0; run++; continue; } const v = A.go[i], dx = A.tx[i] - A.qx[i], dy = A.ty[i] - A.qy[i], l = Math.hypot(dx, dy) || 1e-3, k = clamp(q * v / l), s = v > 0.5 ? Math.sin(k * 9 + A.seed[i] * 9) * 0.05 * (1 - k) : 0, X = A.qx[i] + dx * k - dy / l * s, Y = A.qy[i] + dy * k + dx / l * s; A.px[i] = w.x + w.ax * X + w.nx * A.lift[i]; A.py[i] = Y; A.pz[i] = w.z + w.az * X + w.nz * A.lift[i]; A.sp[i] = v > 0.5 ? 1.1 : v; this.head(i, w, dx, dy); if (v > 0.5) run++; if (k >= 1) { A.pt[i] = 9; A.sp[i] = 0; A.go[i] = 0.1; } }
    K.z = Math.min(1, Math.max(K.z, 1.15 * (1 - run / h.idx.length) - 0.15)); if (h.arm) { K.x = Math.min(1, K.x + dt * 1.3); }
    if (h.s === 'come' && run < h.idx.length * 0.06) { h.s = 'stand'; h.t = 0; S.hold = 0.6; } if (h.s === 'stand') {      // the rest of them hold still, and it is quiet. Only that one seethes a little, and loses some
      if (Math.random() < dt * 1.6) { const j = Math.floor(Math.random() * h.idx.length), i = h.idx[j]; if ((h.edge[j] || Math.random() < 0.2) && A.py[i] > 0.4 && this.let(i)) { A.px[i] += w.nx * 0.03; A.pz[i] += w.nz * 0.03; A.fall[i] = 0.1; A.age[i] = 0.01; } }
      if (see > 0.3 && lit && d < 9) { h.look += dt; S.hold = Math.max(S.hold, 0.25); if (!h.told) { h.told = 1; f.told?.('shape ' + h.kind); } }
      if (!h.arm && h.kind === 1 && h.look > 1) { h.arm = 1; const M = h.more; let k = 0; for (const near of [1, 0]) for (let j = 0; j < h.idx.length && k < M.length * 1.3; j++) { const i = h.idx[j]; if (!S.pin[i] || A.ox[i] === undefined) continue; const x = A.ox[i] * h.flip, y = A.oy[i], out = person(1, x, y) > 0 && person(0, x, y) < 0.02 && x > 0.08 && y > 0.6; if (near ? !out : out || h.edge[j] || Math.random() > 0.12) continue; const [a, b] = M[k++ % M.length]; A.qx[i] = A.tx[i]; A.qy[i] = A.ty[i]; A.ox[i] = A.tx[i] = a; A.oy[i] = A.ty[i] = b; A.go[i] = 0.8; A.pt[i] = -rnd(0, 0.4); A.size[i] = Math.min(A.size[i], 0.022); } this.snd('small_skitter', { x: w.x, y: 1.4, z: w.z }, 0.9, 0.8); }      // it lifts its arm, as you do
      if (h.look > (h.kind === 1 ? 5 : 3.6) || d < 1.5 && h.look > 0.15 || h.t > (h.look > 0.1 ? 20 : this.choir ? 26 : 4) && see < 0.1 || h.t > 30 || d > 13 || f.h.mode === 'open' || f.h.mode === 'floor') this.burst(d); }
  }
  burst(d = 3) { const h = this.sh; if (!h) return; const S = this.f.swarm, A = S.A, w = h.w; const unseen = h.look < 0.4 && !this.f.gr; this.sh = null; this.rest = unseen ? 0 : 9; if (unseen) { this.shapes--; this.nextS = this.f.gT = 1; if (this.f.guest && this.f.gN) this.f.gN--; if (h.look < 0.05 && d > 1.8) d = 10; } /* nobody saw it: it does not count, goes without a sound, and stands up again where somebody looks */ this.nextC = Math.max(this.nextC, 14); for (const i of h.idx) if (this.let(i)) { if (d > 9) { S.on[i] = 0; continue; } A.px[i] -= w.nx * A.lift[i]; A.pz[i] -= w.nz * A.lift[i]; S.stand(i, w.nx, 0, w.nz, w.c, w.ax * (A.tx[i] * 2 + rnd(-0.6, 0.6)), -rnd(0.3, 1.4), w.az * (A.tx[i] * 2 + rnd(-0.6, 0.6))); A.wait[i] = rnd(0.7, 1.6); A.go[i] = rnd(0.7, 1.5); A.age[i] = 0.01; A.grow[i] = Math.max(0.2, A.grow[i]); } S.hold = 0; if (d < 9) { this.snd('small_many', { x: w.x, y: 0.9, z: w.z }, 1.2, 1.1); this.snd('small_skitter', { x: w.x, y: 0.3, z: w.z }, 0.9); } }

  // of itself, now and then, while nothing hunts: whatever the story does, it is to be met, and more than once
  tick(dt, quiet) { if (!quiet || this.shapes > 2 || (this.nextS -= dt) > 0 || this.busy || this.choir || this.rest > 0) return; const w = this.seek('front', 0, 0.6, 2.4, 7.6); if (w && this.shape(this.shapes, { w })) this.nextS = rnd(20, 32); }

  // ---------- many feet, behind you
  sing(dt, G, loud = 1) {
    const f = this.f, p = G.player, c = this.choir; if (!c) { if (this.busy || f.loose || (this.nextC -= dt) > 0) return; const w = this.seek('back', 1.9, 3.1, 1.6, 5.2); if (!w) return; const n = this.turns, shape = n > 0 && this.shapes < 3 && this.shape(this.shapes, { there: true, w }); this.choir = { w, t: 0, shape, v: G.audio.voice?.('small_swarm', V(w.x + w.nx * 0.1, 1.1, w.z + w.nz * 0.1), { gain: 0 }) }; return; }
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
