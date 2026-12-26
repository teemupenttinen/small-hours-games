import * as THREE from 'three';
import { Fear } from './base.js';
export const INFO = { id: 'doctor', label: 'the examination', rule: 'Stay out of its sight. It looks where it rolls.', face: 'Sit down, and hold still for it.', caught: { head: 'Caught', text: '' }, faced: '' };
export class Doctor extends Fear {
  constructor(scene, assets, world) { super(scene, assets, world, INFO); }
  update(dt, t, G) { super.update(dt, t, G); if (this.facing && G.player.pos.x > 40) this.faced = 1; }
}
