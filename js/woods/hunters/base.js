// What every hunter has in common. The story and the fear director talk to hunters only through what is written here.
import * as THREE from 'three';
export class Hunter {
  constructor(scene, assets, world, name) {
    Object.assign(this, { scene, assets, world, name, active: false, state: 'gone', seen: 0, grabbing: false, inside: false, age: 0, pressure: 0, pos: { x: 0, y: 0, z: 0, level: 0 }, yaw: 0, head: new THREE.Vector3(), onCatch: null });
    this.group = new THREE.Group(); this.group.name = 'hunter ' + name; this.group.visible = false; scene.add(this.group);
  }
  dummy() { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.4, 4, 10), new THREE.MeshLambertMaterial({ color: 0x222222 })); m.position.y = 0.95; return m; }
  // ---- called from outside
  // Put it somewhere, doing nothing but being there. pose: 'stand' | 'back' (turned away) | 'pen' (behind glass) | names a hunter adds itself
  appear(x, z, { yaw, level = 0, pose = 'stand' } = {}) { Object.assign(this.pos, { x, z, level, y: this.world.groundAt(x, z, level) }); this.yaw = yaw ?? this.toPlayer(); this.pose = pose; this.state = 'stand'; this.active = true; this.age = 0; this.group.visible = true; this.place(); return this; }
  // Let it loose. pressure 0..1: how hard it may push right now; the fear director changes it all the time.
  hunt(pressure = 0.3) { this.pressure = pressure; if (!this.active) return this; this.state = 'hunt'; return this; }
  leave() { if (this.active) this.state = 'leave'; }       // goes away by itself, out of sight
  despawn() { this.active = false; this.state = 'gone'; this.group.visible = false; this.seen = 0; this.grabbing = false; }
  hear(pos, loud) {}                                        // a noise at pos, 0..1
  // ---- help for the hunters themselves
  toPlayer() { const p = this.world.G?.player?.pos; return p ? Math.atan2(p.x - this.pos.x, p.z - this.pos.z) : 0; }   // yaw here: 0 looks to +z, forward = (sin yaw, cos yaw)
  distance() { const p = this.world.G.player.pos; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  // Is it in the picture, near enough and not behind something? 0 no .. 1 in the middle of a lit picture
  watched(G) { const e = G.player.eye, h = this.head, dx = h.x - e.x, dy = h.y - 0.3 - e.y, dz = h.z - e.z, d = Math.hypot(dx, dy, dz) || 1, f = this._f ||= new THREE.Vector3(); G.camera.getWorldDirection(f); const c = (dx * f.x + dy * f.y + dz * f.z) / d; if (c < 0.62 || d > 45 || this.world.blocked(e.x, e.y, e.z, h.x, h.y, h.z, 'sight')) return 0; return Math.min(1, (c - 0.62) / 0.25); }
  lit(G) { const p = G.player; if (!p.torchOn) return 0; const w = this.watched(G), d = this.distance(); return w * Math.max(0, 1 - d / 17); }        // how much of the torch falls on it
  place() { const p = this.pos; this.group.position.set(p.x, p.y, p.z); this.group.rotation.y = this.yaw; this.head.set(p.x, p.y + 1.7, p.z); }
  catch() { if (this.state === 'grab') return; this.state = 'grab'; this.grabbing = true; this.onCatch?.(this); }
  update(dt, t, G) { this.age += dt; this.place(); }
}
