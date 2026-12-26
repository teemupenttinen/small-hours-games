// Two movable spots with shadows. They belong to whoever claims them: a desk lamp, the light in the lift, a torch in somebody else's hand.
import * as THREE from 'three';
class Beam {
  constructor(scene, i) {
    Object.assign(this, { i, on: false, level: 0, goal: 0, rate: 3, power: 20, dawn: false, dir: new THREE.Vector3(0, -1, 0), flicker: 0, owner: null });
    const l = this.light = new THREE.SpotLight(0xfff0d8, 0, 30, 0.6, 0.6, 1.4); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = 0.1; l.shadow.bias = -0.0002; l.shadow.normalBias = 0.02; l.shadow.autoUpdate = false; scene.add(l, l.target);
  }
  // from, to: Vector3 or [x,y,z]. Call it once, or every frame to sweep. angle: half of the cone, in radians, up to 1.3
  aim(from, to, { angle, color, power, distance, decay, penumbra } = {}) { const l = this.light, s = (v, a) => (Array.isArray(a) ? v.set(...a) : v.copy(a)); s(l.position, from); s(l.target.position, to); if (angle) l.angle = angle; if (color !== undefined) l.color.set(color); if (power !== undefined) this.power = power; if (distance) l.distance = distance; if (decay !== undefined) l.decay = decay; if (penumbra !== undefined) l.penumbra = penumbra; this.dir.copy(l.target.position).sub(l.position).normalize(); l.updateMatrixWorld(); l.target.updateMatrixWorld(); return this; }
  set(level, rate = 3) { this.goal = level; this.rate = rate; return this; }
}
export class OfficeBeams {
  constructor(scene) { this.list = [new Beam(scene, 0), new Beam(scene, 1)]; this.other = this.list[1]; this.mode = 'off'; this.intensity = 1; this.strength = 0; }
  // a spot for `who`, or null when both are taken. The same `who` gets the same one again. Give it back with free(who): it goes dark by itself
  claim(who) { let b = this.list.find(q => q.owner === who) || this.list.find(q => !q.owner && q.level < 0.02) || this.list.find(q => !q.owner); if (!b) return null; if (b.owner !== who) { b.owner = who; b.flicker = 0; b.level = 0; } return b; }
  free(who) { for (const b of this.list) if (b.owner === who) { b.owner = null; b.set(0, 6); } }
  spot() {} chooseFacade() {} test() { return 0; }
  update(dt, t, G) { for (const b of this.list) { b.level += (b.goal - b.level) * (1 - Math.exp(-b.rate * dt)); if (b.goal === 0 && b.level < 0.004) b.level = 0; const f = b.flicker ? 1 - b.flicker * (G?.settings.calm ? 0.3 : 1) * Math.max(0, Math.sin(t * 37 + b.i) * Math.sin(t * 13.7)) : 1; b.on = b.level > 0.004; b.light.intensity = b.on ? b.power * b.level * f : 0; b.light.shadow.autoUpdate = b.on; } }
  dispose() { for (const b of this.list) b.light.shadow?.map?.dispose(); }
}
