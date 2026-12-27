// Your own shadow. You have no body that the lamps of the game can see, and somebody behind you with a torch has to throw you ahead of yourself: onto the floor, the wall, the last door.
// It is never drawn, and only one light knows it: from your own torch and from the moon it is folded away to nothing
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// parts: [x0, y0, z0, x1, y1, z1, r0, r1, flat]: a round bar from one point to the other, thinner in front than it is wide
function bars(L) { const P = [], I = [], S = 9, R = 6; for (const [x0, y0, z0, x1, y1, z1, r0, r1, flat = 1] of L) { const a = V(x0, y0, z0), b = V(x1, y1, z1), d = b.clone().sub(a).normalize(), u = V(1, 0, 0).addScaledVector(d, -d.x).normalize(), w = V().crossVectors(d, u), o = P.length / 3; for (let j = 0; j <= R; j++) { const t = j / R, e = j === 0 || j === R ? 0.02 : j === 1 || j === R - 1 ? 0.82 : 1, r = (r0 + (r1 - r0) * t) * e, c = a.clone().lerp(b, t).addScaledVector(d, j === 0 ? -r0 * 0.6 : j === R ? r1 * 0.6 : 0); for (let i = 0; i < S; i++) { const q = i / S * Math.PI * 2, x = Math.cos(q) * r, z = Math.sin(q) * r * flat; P.push(c.x + u.x * x + w.x * z, c.y + u.y * x + w.y * z, c.z + u.z * x + w.z * z); if (j) { const n = o + j * S + i, m = o + j * S + (i + 1) % S; I.push(n - S, m - S, n, n, m - S, m); } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; }
// How wide the glass of a lamp is, in metres, for the edge of its shadows. The picture (gi.js) takes every beam for a searchlight a metre and a half wide, and in the light of that a man has no shadow at all.
// It writes that into the shadow in every frame, so what is kept here is only the share of it
export function lampSize(l, m) { const s = l.shadow, k = m / 1.5; if (s.share === undefined) { if (k === 1) return; let raw = s.radius; Object.defineProperty(s, 'radius', { configurable: true, enumerable: true, get: () => raw * s.share, set: v => { raw = v; } }); } s.share = k; }
export class Shade {
  // with `one` it is the second shadow: of the same stuff, and with an arm that it can lift
  constructor(group, one) {
    const m = this.mat = one?.mat || new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), G = this.group = new THREE.Group(), add = (L, x = 0, y = 0) => { const o = new THREE.Mesh(bars(L), m); o.position.set(x, y, 0); o.castShadow = true; o.frustumCulled = false; o.name = 'your shadow'; o.onBeforeShadow = (r, ob, cam, sc) => { if (sc !== this.eye) ob.modelViewMatrix.makeScale(0, 0, 0); }; G.add(o); return o; };
    add([[0, 1.50, 0, 0, 1.68, 0.01, 0.082, 0.088, 1.15], [0, 1.36, 0, 0, 1.5, 0, 0.062, 0.058], [0, 0.92, 0, 0, 1.36, 0, 0.165, 0.185, 0.62], [-0.15, 1.37, 0, 0.15, 1.37, 0, 0.075, 0.075], [-0.20, 1.36, 0, -0.27, 1.06, 0.01, 0.052, 0.044], [-0.27, 1.06, 0.01, -0.27, 0.80, 0.06, 0.043, 0.036], ...(one ? [] : [[0.20, 1.36, 0, 0.27, 1.10, 0.06, 0.052, 0.044], [0.27, 1.10, 0.06, 0.18, 1.15, 0.33, 0.043, 0.036]])]);
    // straight, with the fingers a little apart; it turns in the shoulder
    if (one) this.arm = add([[0, 0, 0, 0, -0.31, 0, 0.052, 0.043], [0, -0.31, 0, 0, -0.60, 0, 0.042, 0.030], [0, -0.60, 0, 0, -0.68, 0, 0.034, 0.036], ...[-0.9, -0.3, 0.3, 0.9].map(k => [0, -0.68, k * 0.026, 0, -0.80, k * 0.075, 0.010, 0.007])], 0.21, 1.37);
    this.leg = [-1, 1].map(s => add([[0, 0, 0, s * 0.01, -0.45, 0.01, 0.088, 0.062], [s * 0.01, -0.45, 0.01, s * 0.015, -0.88, 0, 0.058, 0.042], [s * 0.015, -0.89, -0.05, s * 0.025, -0.9, 0.17, 0.045, 0.04]], s * 0.095, 0.93)); G.visible = false; this.eye = null; this.gait = 0; group.add(G);
  }
  // where you are, with whatever light throws you
  put(p, light, dt, on, off = 0, lift = 0) { const G = this.group; G.visible = on && p.stance !== 'prone'; if (!G.visible) return; this.eye = light.shadow.camera; const q = p.pos, v = p.moving || 0; this.gait += dt * v * 5.2; const s = Math.sin(this.gait) * Math.min(1, v) * 0.42; this.leg[0].rotation.x = s; this.leg[1].rotation.x = -s; G.position.set(q.x + off, 0, q.z + off * 0.12); if (this.arm) this.arm.rotation.x = -lift * 1.95; G.rotation.y = p.yaw + Math.PI; G.scale.y = p.stance === 'crouch' ? 0.66 : 1; }
  off() { this.group.visible = false; }
  dispose() { for (const o of this.group.children) o.geometry.dispose(); this.mat.dispose(); }
}
