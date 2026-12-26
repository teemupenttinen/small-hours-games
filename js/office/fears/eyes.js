import * as THREE from 'three';
import { Fear } from './base.js';
export const INFO = { id: 'eyes', label: 'being looked at', rule: 'Do not look them in the face.', face: 'Look at them until they look away.', caught: { head: 'Caught', text: '' }, faced: '' };
export class Eyes extends Fear {
  constructor(scene, assets, world) { super(scene, assets, world, INFO); }
  update(dt, t, G) { super.update(dt, t, G); if (this.facing && G.player.pos.x > 40) this.faced = 1; }
}
