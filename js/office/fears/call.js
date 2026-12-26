import * as THREE from 'three';
import { Fear } from './base.js';
export const INFO = { id: 'call', label: 'being all alone', rule: 'When it calls you, do not go.', face: 'Answer.', caught: { head: 'Caught', text: '' }, faced: '' };
export class Call extends Fear {
  constructor(scene, assets, world) { super(scene, assets, world, INFO); }
  update(dt, t, G) { super.update(dt, t, G); if (this.facing && G.player.pos.x > 40) this.faced = 1; }
}
