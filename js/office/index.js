// The third game. main.js loads this file only when somebody chooses it.
export { OfficeWorld as World } from './world.js';
export { OfficeBeams as Beams } from './lights.js';
export { OfficeDirector as Director } from './director.js';
import { loadRooms } from './rooms.js';
import { loadProps } from './props.js';
import { loadSounds, useSounds } from './sound.js';
import { Dark } from './fears/dark.js';
import { Eyes } from './fears/eyes.js';
import { Small } from './fears/small.js';
import { Deep } from './fears/deep.js';
import { Tight } from './fears/tight.js';
import { Hound } from './fears/hound.js';
import { Party } from './fears/party.js';
import { Doctor } from './fears/doctor.js';
import { Fake } from './fears/fake.js';
import { Call } from './fears/call.js';
import { Fall } from './fears/fall.js';
import { Double } from './fears/double.js';
import { Hush } from './fears/hush.js';
const FEARS = [Dark, Eyes, Small, Deep, Tight, Hound, Party, Doctor, Fake, Call, Fall, Double, Hush];
export const hunters = (scene, assets, world) => FEARS.map(F => new F(scene, assets, world));
// files only this game needs, kept in assets.office once loaded. A job is a function that returns a promise
export async function load(assets, audio, onProgress = () => {}) {
  if (assets.office) return; const out = {}, jobs = [...loadRooms(out), ...loadProps(out), ...FEARS.flatMap(F => F.load?.(out) || [])]; let n = 0;
  await Promise.all(jobs.map(j => j().then(() => onProgress(++n / jobs.length)))); assets.office = out; loadSounds(audio);
}
// every time this game is opened: its sounds take the place of the other game's
export const use = audio => useSounds(audio);
