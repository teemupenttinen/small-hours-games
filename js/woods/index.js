// The second game. main.js loads this file only when somebody chooses it.
export { WoodsWorld as World } from './world.js';
export { WoodsBeams as Beams } from './lights.js';
export { WoodsDirector as Director } from './director.js';
import { Guest } from './hunters/guest.js';
import { Mourner } from './hunters/mourner.js';
import { Cow } from './hunters/cow.js';
import { Double } from './hunters/double.js';
import { loadLand } from './land.js';
import { loadSounds, useSounds } from './sound.js';
export const hunters = (scene, assets, world) => [new Guest(scene, assets, world), new Mourner(scene, assets, world), new Cow(scene, assets, world), new Double(scene, assets, world)];
// files only this game needs, kept in `assets` once loaded
export async function load(assets, audio, onProgress = () => {}) {
  if (assets.woods) return; const out = {}, jobs = [...loadLand(out), ...[Guest, Mourner, Cow, Double].flatMap(H => H.load?.(out) || [])]; let n = 0;
  await Promise.all(jobs.map(j => j().then(() => onProgress(++n / jobs.length)))); assets.woods = out; loadSounds(audio);
}
// every time this game is opened: its sounds take the place of the other game's
export const use = audio => useSounds(audio);
