import * as THREE from 'three';
import { Fear } from './base.js';
export const INFO = { id: 'fall', label: 'heights', rule: 'Step only where the floor is sound.', face: 'Let go.', caught: { head: 'Caught', text: '' }, faced: '' };
export class Fall extends Fear {
  constructor(scene, assets, world) { super(scene, assets, world, INFO); }
  update(dt, t, G) { super.update(dt, t, G); if (this.facing && G.player.pos.x > 40) this.faced = 1; }
}
