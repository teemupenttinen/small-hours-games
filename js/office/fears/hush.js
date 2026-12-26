import * as THREE from 'three';
import { Fear } from './base.js';
export const INFO = { id: 'hush', label: 'being heard', rule: 'Make no noise. It cannot see you.', face: 'Call it.', caught: { head: 'Caught', text: '' }, faced: '' };
export class Hush extends Fear {
  constructor(scene, assets, world) { super(scene, assets, world, INFO); }
  update(dt, t, G) { super.update(dt, t, G); if (this.facing && G.player.pos.x > 40) this.faced = 1; }
}
