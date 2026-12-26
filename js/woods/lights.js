// Two movable shadow-casting lamps that belong to nobody: headlights at the start (and the yard lamp at the fence), and `other`: a second torch, in a hand that is not yours. Same calls as Beams in ../beams.js.
import * as THREE from 'three';
class Beam {
  constructor(scene, i) {
    Object.assign(this, { i, on: false, level: 0, goal: 0, rate: 3, power: 60, dawn: false, dir: new THREE.Vector3(0, -1, 0), flicker: 0 });
    const l = this.light = new THREE.SpotLight(i ? 0xcfe4ff : 0xfff0d8, 0, 60, 0.4, 0.6, 1.2); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = 0.3; l.shadow.bias = -0.0002; l.shadow.normalBias = 0.02; l.shadow.autoUpdate = false; scene.add(l, l.target);
  }
  // from, to: Vector3 or [x,y,z]. Call it once, or every frame to sweep.
  aim(from, to, { angle, color, power, distance, decay, penumbra } = {}) { const l = this.light, s = (v, a) => (Array.isArray(a) ? v.set(...a) : v.copy(a)); s(l.position, from); s(l.target.position, to); if (angle) l.angle = angle; if (color !== undefined) l.color.set(color); if (power !== undefined) this.power = power; if (distance) l.distance = distance; if (decay !== undefined) l.decay = decay; if (penumbra !== undefined) l.penumbra = penumbra; this.dir.copy(l.target.position).sub(l.position).normalize(); l.updateMatrixWorld(); l.target.updateMatrixWorld(); return this; }
  set(level, rate = 3) { this.goal = level; this.rate = rate; return this; }
}
export class WoodsBeams {
  constructor(scene) { this.list = [new Beam(scene, 0), new Beam(scene, 1)]; this.head = this.list[0]; this.other = this.sky = this.list[1]; this.mode = 'off'; this.intensity = 1; this.strength = 0; }
  spot() {} chooseFacade() {}
  // how much of the other torch falls on point p, 0..1.
  test(p, world) { const b = this.sky, l = b.light; if (b.level < 0.05) return 0; const v = this._v ||= new THREE.Vector3(); v.copy(p).sub(l.position); const d = v.length(), c = v.dot(b.dir) / d, k = Math.cos(l.angle * 0.72); if (c < k || world.blocked(l.position.x, l.position.y, l.position.z, p.x, p.y, p.z, 'light')) return 0; return Math.min(1, (c - k) / (1 - k) * 3) * b.level; }
  update(dt, t) { for (const b of this.list) { b.level += (b.goal - b.level) * (1 - Math.exp(-b.rate * dt)); const f = b.flicker ? 1 - b.flicker * Math.max(0, Math.sin(t * 37 + b.i) * Math.sin(t * 13.7)) : 1; b.on = b.level > 0.004; b.light.intensity = b.on ? b.power * b.level * f : 0; b.light.shadow.autoUpdate = b.on; } this.strength = this.sky.level; }
  dispose() { for (const b of this.list) b.light.shadow?.map?.dispose(); }
}
