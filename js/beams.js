// The craft and their searchlights. Each beam is one shadow-casting SpotLight that hovers about 25 m out
// and 11 m up, so light enters every window at a shallow downward angle and leaves a safe strip below the sill.
import * as THREE from 'three';
import { ENTRIES, ROOMS, roomAt } from './layout.js';

const DIST = 25, HEIGHT = 11, WINDOW_Y = 1.35;
const FACADES = {
  N: { axis: 'x', len: 13, place: (u, d) => [u, -d], line: 0 },
  S: { axis: 'x', len: 13, place: (u, d) => [u, 10 + d], line: 10 },
  W: { axis: 'z', len: 10, place: (u, d) => [-d, u], line: 0 },
  E: { axis: 'z', len: 10, place: (u, d) => [13 + d, u], line: 13 },
};
const along = e => (e.axis === 'x' ? e.x : e.z);
const FACADE_ENTRIES = Object.fromEntries(Object.keys(FACADES).map(f => [f, ENTRIES.filter(e => e.facade === f).sort((a, b) => along(a) - along(b))]));
const ROOM_FACADES = Object.fromEntries(ROOMS.map(r => [r.id, [...new Set(ENTRIES.filter(e => roomAt(e.x + e.nx * 0.5, e.z + e.nz * 0.5)?.id === r.id).map(e => e.facade))]]));

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

// Whatever makes the light is never shown: only its light, its sound and what it does to the house.
class Beam {
  constructor(scene, i) {
    this.i = i; this.on = false; this.facade = 'N'; this.level = 0; this.goal = 0; this.wait = i ? 14 : 3; this.t = 0; this.keys = null; this.held = null;
    const l = this.light = new THREE.SpotLight(i ? 0xc4e4ff : 0xd2e6ff, 0, 0, 0.09, 0.35, 0);
    l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.camera.near = 14; l.shadow.camera.far = 58; l.shadow.bias = -0.00006; l.shadow.normalBias = 0.01; l.shadow.radius = 1.6;
    this.craft = new THREE.Object3D(); // kept as an empty marker
    this.pos = V(6, HEIGHT, -DIST); this.aim = V(6, WINDOW_Y, 0); this.dir = V(0, 0, 1);
    this.angle = 0.09; this.gain = 1;
    scene.add(l, l.target, this.craft); /* gi.js does the bounce */
  }

  // Build one pass along a facade: enter from past the corner, settle on each opening, drift off the far end.
  plan(facade, slow, focus) {
    const F = FACADES[facade], list = FACADE_ENTRIES[facade], rev = Math.random() < 0.5;
    let stops = list.map(along); if (rev) stops.reverse();
    const s = rev ? -1 : 1, start = rev ? F.len + 1.5 : -1.5, keys = [[0, start]];
    let t = 0, u = start;
    for (const x of stops) {
      t += Math.abs(x - u) / (1.55 / slow) + 0.25; keys.push([t, x - s * 0.18]);
      const near = focus && Math.abs(x - focus[F.axis]) < 2.6;
      t += (near ? rnd(3, 4.4) : rnd(1.2, 2)) * slow; keys.push([t, x + s * 0.22]); u = x;
    }
    const end = rev ? -1.5 : F.len + 1.5; t += Math.abs(end - u) / (1.7 / slow); keys.push([t, end]);
    this.facade = facade; this.keys = keys; this.dur = t; this.t = 0; this.swing = rnd(3, 6.5) * (Math.random() < 0.5 ? 1 : -1); this.dist = rnd(24, 26); this.alt = rnd(10.4, 11.6);
  }

  trackAt(t) {
    const k = this.keys; let i = 1; while (i < k.length - 1 && t > k[i][0]) i++;
    const [t0, a] = k[i - 1], [t1, b] = k[i]; return a + (b - a) * sstep(0, 1, (t - t0) / Math.max(0.01, t1 - t0));
  }

  apply(dt, t, intensity) {
    this.level = damp(this.level, this.goal, this.goal > this.level ? 3.2 : 5.5, dt); if (this.level < 0.004 && !this.goal) this.level = 0;
    this.on = this.level > 0.02;
    const l = this.light, k = this.level * intensity * this.gain, flick = 1 - 0.05 * Math.max(0, Math.sin(t * 31 + this.i * 2) * Math.sin(t * 7.3));
    const hx = Math.sin(t * 0.7 + this.i * 3) * 0.35, hy = Math.sin(t * 1.1 + this.i) * 0.2;
    l.position.set(this.pos.x + hx, this.pos.y + hy, this.pos.z + Math.cos(t * 0.6) * 0.35);
    l.target.position.copy(this.aim); l.angle = this.angle; l.intensity = this.dawn ? k : k * flick; l.shadow.autoUpdate = this.on;
    l.updateMatrixWorld(); l.target.updateMatrixWorld();
    this.dir.copy(this.aim).sub(l.position).normalize();
  }
}

export class Beams {
  constructor(scene) {
    this.list = [new Beam(scene, 0), new Beam(scene, 1)];
    this.mode = 'off'; this.intensity = 1; this.power = 26; this.strength = 0; this.listener = V(6, 1.4, 5); this.order = 0;
  }

  // Park a beam behind an entry so that whatever stands there is a silhouette.
  spot(entry, seconds, gain = 0.9) {
    const e = entry?.def || entry; if (!e) return;
    const busy = this.list.find(b => b.held && b.held.id === e.id) || this.list.find(b => b.facade === e.facade && b.on && !b.held) || this.list.find(b => !b.held && !b.on) || this.list.find(b => !b.held) || this.list[1];
    const jump = busy.facade !== e.facade; busy.held = e; busy.heldT = seconds; busy.heldGain = gain; busy.keys = null; busy.facade = e.facade;
    busy.swing = rnd(-4, 4); busy.dist = 25; busy.alt = 9.5; if (jump || !busy.on) { busy.level = 0; busy.snap = true; }
  }

  // 0..1: how much beam light reaches this point. The soft outer rim of the cone does not count.
  test(p, world) {
    let best = 0;
    for (const b of this.list) {
      if (!b.on || b.dawn || b.level < 0.25) continue;
      const o = b.light.position, dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, d = Math.hypot(dx, dy, dz);
      const ang = Math.acos(Math.min(1, (dx * b.dir.x + dy * b.dir.y + dz * b.dir.z) / d)), w = 1 - sstep(b.angle * 0.72, b.angle * 0.95, ang);
      if (w <= best || this.shut(b, o, dx, dy, dz, world)) continue;
      // stop a hair short so a body point inside its own cover does not self-shadow
      const f = 1 - 0.02 / d; if (!world?.blocked?.(o.x, o.y, o.z, o.x + dx * f, o.y + dy * f, o.z + dz * f, 'light')) best = w;
    }
    return best;
  }

  // Slits between the planks of a sealed opening look alive but cannot take anyone.
  shut(b, o, dx, dy, dz, world) {
    const all = world?.entries; if (!all) return false;
    for (const d of FACADE_ENTRIES[b.facade]) {
      if (!all[d.id]?.sealed) continue; const k = d.axis === 'x' ? (d.z - o.z) / dz : (d.x - o.x) / dx; if (!(k > 0 && k < 1)) continue;
      if (Math.abs((d.axis === 'x' ? o.x + dx * k : o.z + dz * k) - d.c) < d.w / 2 + 0.15 && o.y + dy * k > d.y0 - 0.15 && o.y + dy * k < d.y1 + 0.15) return true;
    } return false;
  }

  chooseFacade(G, not) {
    const p = G?.player?.pos, room = p && p.level === 0 ? roomAt(p.x, p.z)?.id : null, own = (ROOM_FACADES[room] || []).filter(f => f !== not);
    if (own.length && Math.random() < 0.8) return pick(own);
    return pick(['N', 'S', 'S', 'W', 'N', 'E'].filter(f => f !== not));
  }

  update(dt, t, G = {}) {
    const mode = this.mode, focus = G.player?.pos;
    for (const b of this.list) {
      const F = FACADES[b.facade];
      b.dawn = mode === 'dawn'; let dist = b.dist || DIST, alt = b.alt || HEIGHT;
      if (mode === 'dawn') {
        b.held = b.keys = null; b.goal = 0;   // no sun: both craft lights fade where they are, the rest is cold sky light
      } else if (b.held) {
        b.heldT -= dt; b.goal = b.heldT > 0 ? 1 : 0; b.gain = b.heldGain; b.angle = damp(b.angle, 0.085, 4, dt);
        const u = along(b.held), sway = Math.sin(t * 0.5 + b.i) * 1.2, [px, pz] = F.place(u + b.swing + sway, dist);
        const aim = V(b.held.x, 1.25, b.held.z);
        if (b.snap) { b.pos.set(px, alt, pz); b.aim.copy(aim); b.snap = false; } else { b.pos.lerp(V(px, alt, pz), 1 - Math.exp(-1.6 * dt)); b.aim.lerp(aim, 1 - Math.exp(-2.5 * dt)); }
        if (b.heldT <= 0 && b.level < 0.03) { b.held = null; b.wait = rnd(2, 4); }
      } else if (mode === 'off') { b.goal = 0; if (b.level < 0.03) b.keys = null; b.wait = b.i ? 7 : 2; }
      else if (b.keys) {
        const fin = mode === 'final'; b.t += dt;
        // it noticed you moved on: cut this pass short and come round to the side you are on now
        if (mode === 'sweep' && !b.i && b.t > 2.5 && b.t < b.dur - 0.7 && focus?.level === 0) { const f = ROOM_FACADES[roomAt(focus.x, focus.z)?.id]; if (f?.length && !f.includes(b.facade)) { b.t = b.dur - 0.7; b.hurry = true; } } b.gain = fin ? 1.7 : 1; b.angle = damp(b.angle, fin ? 0.15 : 0.09, 3, dt);
        const u = b.trackAt(b.t), k = b.t / b.dur, [px, pz] = F.place(u + b.swing * (0.5 - k) * 2, dist), [ax, az] = F.place(u, -0.15);
        b.pos.set(px, alt, pz); b.aim.set(ax, WINDOW_Y + Math.sin(t * 0.9 + b.i) * 0.12, az);
        b.goal = b.t > b.dur - 0.7 ? 0 : 1;
        if (b.t > b.dur && b.level < 0.03) { b.keys = null; b.wait = fin ? rnd(0.1, 0.4) : mode === 'siege' ? rnd(4, 8) : b.i ? rnd(6, 10) : b.hurry ? 0.8 : rnd(2.4, 4.4); b.hurry = false; }
      } else {
        b.goal = 0; b.wait -= dt;
        if (b.wait <= 0 && b.level < 0.03) {
          const other = this.list[1 - b.i], taken = other.keys || other.held ? other.facade : null;
          if (mode === 'final') { b.plan(taken === 'S' ? 'N' : pick(['S', 'N', 'W'].filter(f => f !== taken)), 0.42, focus); }
          else b.plan(this.chooseFacade(G, taken), mode === 'siege' ? 1.15 : 1, focus);
          b.level = 0;
        }
      }
      if (mode !== 'dawn') { b.light.color.setHex(b.i ? 0xc4e4ff : 0xd2e6ff); b.light.penumbra = 0.35; b.light.shadow.camera.near = 14; b.light.shadow.camera.far = 58; b.light.shadow.bias = -0.00006; b.light.shadow.normalBias = 0.01; b.light.shadow.radius = 2.6; }
      b.apply(dt, t, this.intensity * this.power);
    }
    // closeness of the cone axis to the player drives hum, dread and interference
    const e = G.player?.eye || (focus && V(focus.x, 1, focus.z)); let s = 0;
    if (e) for (const b of this.list) if (b.on && !b.dawn) { const v = V().copy(e).sub(b.light.position), a = v.dot(b.dir), lat = v.addScaledVector(b.dir, -a).length(); s = Math.max(s, b.level * (0.25 + 0.75 * Math.exp(-((lat / 3.6) ** 2)))); }
    this.strength = damp(this.strength, s, 3, dt);
  }
}
