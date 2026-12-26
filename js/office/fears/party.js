import * as THREE from 'three';
import { Fear } from './base.js';
export const INFO = { id: 'party', label: 'smiling faces', rule: 'Move while the music plays. Stop when it stops.', face: 'Go on when the music has stopped.', caught: { head: 'Caught', text: '' }, faced: '' };
export class Party extends Fear {
  constructor(scene, assets, world) { super(scene, assets, world, INFO); }
  update(dt, t, G) { super.update(dt, t, G); if (this.facing && G.player.pos.x > 40) this.faced = 1; }
}
