// What the nightmares have in common. The story (director.js) talks to a fear only through what is written here, and a fear changes nothing outside itself for good.
//
// A night has one main fear. In order: omen() now and then, stage(1), stage(2), stage(3) (one for each thing that is given back), hunt()/calm() in between, then the last corridor: face().
// There is one rule that keeps you alive all night (INFO.rule), and in the last corridor you have to break it: that is how the fear is faced (INFO.face).
import * as THREE from 'three';
export class Fear {
  constructor(scene, assets, world, info) {
    Object.assign(this, { scene, assets, world, info, name: info.id, active: false, state: 'gone', level: 0, pressure: 0, grabbing: false, pos: { x: 0, y: 0, z: 0, level: 0 }, yaw: 0, head: new THREE.Vector3(), age: 0, faced: 0, facing: false, onCatch: null, onHurt: null, guest: 0, pose: '' });
    this.group = new THREE.Group(); this.group.name = 'fear ' + info.id; this.group.visible = false; scene.add(this.group);
  }
  get G() { return this.world.G; }
  // ---- called by the story
  start() { this.active = true; this.level = 0; this.state = 'quiet'; this.group.visible = true; }                   // tonight it is this one. From now on update() runs every frame
  omen(k = 0) { return false; }                             // one small sign, never a danger: true if there was one to give here and now. k 0..1: how strong it may be
  stage(n, now = false) { this.level = n; }                 // the floor becomes the nightmare, step by step: 1 something is wrong, 2 everybody would see it, 3 it is no office any more. now: at once (a retry), else over some seconds or while nobody looks
  hunt(pressure = 0.4) { this.pressure = pressure; if (this.state !== 'grab') this.state = 'hunt'; }                  // let it loose; also changes the pressure (0..1) of a hunt that goes on
  calm() { if (this.state === 'hunt') this.state = 'quiet'; }                                                          // it withdraws by itself, in a way that makes sense, and stays harmless
  face() { this.facing = true; this.faced = 0; this.state = 'face'; }                                                  // the last corridor (plan.js: room 'exit') becomes its place. `faced` goes 0..1 while the player does INFO.face, and 1 lets them out
  cameo(k = 0.5) { return false; }                          // a night that belongs to another fear: this one shows itself for a few seconds and is gone (start() has not been called; it must clean up after itself). true if it did
  // A night that belongs to another fear, but this one lives in it too, from stage 2 on. k 0..1: how much. It brings a light version of its floor (nothing that shuts a way, takes the lamps or fights the main fear for the picture)
  // and its creature may come, by its own rule. It never kills: whoever breaks its rule is given away (onHurt), and the main fear hears it. second(0) ends it; reset() too. See blend.js for what the main creature takes over from it
  second(k = 0.5) { if (k > 0) { this.active = true; this.guest = k; this.group.visible = true; } else this.reset(); }
  hurt() { this.onHurt?.(this); }
  hear(pos, loud) {}                                        // a noise the player made, 0..1
  reset() { this.active = this.facing = this.grabbing = false; this.state = 'gone'; this.level = this.pressure = this.faced = this.guest = 0; this.group.visible = false; }      // everything as if it had never been here: lamps, doors, colliders, water, G.fx
  // ---- help for the fears
  distance() { const p = this.G.player.pos; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  toPlayer() { const p = this.G?.player?.pos; return p ? Math.atan2(p.x - this.pos.x, p.z - this.pos.z) : 0; }        // yaw here: 0 looks to +z, forward = (sin yaw, cos yaw)
  // is a point in the picture and not behind something? 0 no .. 1 in the middle
  seen(x, y, z, r = 45) { const G = this.G, e = G.player.eye, dx = x - e.x, dy = y - e.y, dz = z - e.z, d = Math.hypot(dx, dy, dz) || 1, f = this._f ||= new THREE.Vector3(); G.camera.getWorldDirection(f); const c = (dx * f.x + dy * f.y + dz * f.z) / d; if (c < 0.6 || d > r || this.world.blocked(e.x, e.y, e.z, x, y, z, 'sight')) return 0; return Math.min(1, (c - 0.6) / 0.3); }
  place() { const p = this.pos; this.group.position.set(p.x, p.y, p.z); this.group.rotation.y = this.yaw; this.head.set(p.x, p.y + 1.7, p.z); }
  catch() { if (this.state === 'grab' || this.facing && this.faced >= 1) return; this.state = 'grab'; this.grabbing = true; this.onCatch?.(this); }     // it has you. What it does to the camera until the picture goes black (1.6 s) is its own business, in update()
  update(dt, t, G) { this.age += dt; }
  dispose() {}
}
