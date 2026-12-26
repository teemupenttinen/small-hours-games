import * as THREE from 'three';
import { Fear } from './base.js';
export const INFO = { id: 'double', label: 'being replaced', rule: 'Do not meet yourself.', face: 'Stand still, and let it catch up with you.', caught: { head: 'Caught', text: '' }, faced: '' };
export class Double extends Fear {
  constructor(scene, assets, world) { super(scene, assets, world, INFO); }
  update(dt, t, G) { super.update(dt, t, G); if (this.facing && G.player.pos.x > 40) this.faced = 1; }
}
