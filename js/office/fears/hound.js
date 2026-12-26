import * as THREE from 'three';
import { Fear } from './base.js';
export const INFO = { id: 'hound', label: 'being hunted', rule: 'Never run. It chases what runs.', face: 'Turn your back on it, and walk.', caught: { head: 'Caught', text: '' }, faced: '' };
export class Hound extends Fear {
  constructor(scene, assets, world) { super(scene, assets, world, INFO); }
  update(dt, t, G) { super.update(dt, t, G); if (this.facing && G.player.pos.x > 40) this.faced = 1; }
}
