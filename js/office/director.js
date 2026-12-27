// The story of the last evening at work: the interview, the lift that brings you back, three things to give back, a door that was never there, and the way out.
// G.phase: menu, interview, floor (first towards the lift, then the first thing), s1, s2, s3 (one, two, three things given back), exit (the last corridor), out.
// Checkpoints are { id, ... } or the bare name. For tests: ?mode=office&cp=floor | s1 | s2 | s3 | exit &fear=dark | eyes | small | deep | tight | hound | party | doctor | fake | call | fall &second=the same. fear without cp: the interview, whatever you answer.
// The fears are only talked to through fears/base.js. How danger and quiet take turns is the `pace` part; small wrong things that belong to no fear are the DECK.
// For whoever judges it: G.director.log = [[seconds, what], ...]
import * as THREE from 'three';
import * as P from './plan.js';
import { Blend, TRAITS, pairOf } from './fears/blend.js';
import { Haunt } from './haunt.js';
import { Interview, honest, decide, written, order, FEARS, QUESTIONS } from './interview.js';
const { clamp, ss, lerp } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), key = k => `<kbd>${k}</kbd> `, rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], HM = (h, m, s = 0) => h * 3600 + m * 60 + s, esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('vh.office.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('vh.office.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const MEM = { at: null, deaths: 0, used: new Set(), slip: false, said: new Set(), told: new Map(), caught: 0, lamp: 0.13, hunted: 0, end: '', hunts: 0, tubes: 0, tubeT: -99, dims: 0, gaps: [], lastT: -99 };                      // lives as long as the page. What is worth more than that is in the store as `night`: the last checkpoint, for whoever closes the window and comes back

const TOP = [99, 0.5, 0.25, 0.05, -0.1];                      // how far the camera may open after the blackout, by power (log2 of its gain)
const THINGS = ['plate', 'file', 'card'], NAME = { plate: 'Your name plate', file: 'Your file', card: 'The key card' }, FIND = { plate: 'Find your name plate.', file: 'Find your file.', card: 'Take the key card.' }, PLACE = { plate: "The manager's office, across the corridor from the lifts.", file: 'The archive, on the other side of the corridor.', card: 'The server room. The way in is through the archive.' };
// who has your file tonight: the desk, where on it, and how to find it. One lamp stays on over it
const LENT = { 14: [7.3, 8.62, 'It stands behind yours.'], 2: [2.5, 3.42, 'The far corner, by the windows.'], 22: [12.1, 8.62, 'By the way out to the corridor.'] };
const SHARE = [32, 50, 50, 50], MOST = 135, NEED = [18, 50, 78, 105];      // how many seconds may be a hunt by what has been given back, and in all: more than that and it is only work. NEED: who has had less than this by then is not left alone for long
const TUBES = 7;                                                // so many lamps die in a night where you can hear it, and none shortly before a hunt: one that fails is to mean something
const ENDS = ['static', 'cut', 'still'];                        // how the tape ends when it has you
const OURS = /^(take_item|paper|give_tray|door_|type$|torch|lift_doors|step_)/;      // what is still heard in the silence: what you do yourself
const HOOK = { x: 4.7, y: 1.42, z: 13.55 };               // the key to the server room hangs in the kitchen
// what each fear sounds like in the mouth of an office. rule: the notice by the lifts. face: the sign beside the last door. know: what the form thinks of you. head, end: the card when you got out
const WORDS = {
  dark: { rule: ['The lamps are on for you.', 'Keep to the light.', 'Unlit areas are occupied.'], face: ['Last one out:', 'switch off your light.'], hint: key('F') + 'torch', know: 'Sleeps with a lamp on. Has never said so.', head: 'The lamps are off', end: 'Recommended: a lamp by the bed, all the same.' },
  eyes: { rule: ['Some colleagues work late.', 'Do not look them', 'in the face.'], face: ['Say goodbye properly.', 'Look at them until they look away.'], hint: '', know: 'Knows when it is being looked at. Is usually right.', head: 'They have looked away', end: 'Recommended: a seat by the wall.' },
  small: { rule: ['Do not stand still', 'under the tiles.', 'Maintenance is aware.'], face: ['Stand still.', 'Let them finish.'], hint: '', know: 'Checks the other sleeve. Checks it again.', head: 'Nothing was found on you', end: 'Recommended: wash the clothes. Twice.' },
  deep: { rule: ['Floor may be wet.', 'Walk slowly.', 'It feels you hurry.'], face: ['Way out:', 'under.'], hint: key('X') + 'get down', know: 'Does not swim where the bottom cannot be seen.', head: 'You came up again', end: 'Recommended: dry shoes.' },
  tight: { rule: ['The walls are being moved.', 'When they breathe in,', 'hold your breath.'], face: ['Go in where it is narrow.', 'Then breathe.'], hint: key('X') + 'crawl', know: 'Sits next to the door. Counts the steps to it.', head: 'There was room for you', end: 'Recommended: the stairs.' },
  hound: { rule: ['Do not run', 'in the corridors.', 'It is being trained.'], face: ['Leave calmly.', 'Turn your back on it, and walk.'], hint: '', know: 'Locks the door twice. Looks round anyway.', head: 'It has stopped following', end: 'Recommended: a slower walk home.' },
  party: { rule: ['The party is still on.', 'Move while the music plays.', 'Stop when it stops.'], face: ['The music has stopped.', 'Go on.'], hint: '', know: 'Left every office party before the cake.', head: 'The party is over', end: 'Recommended: send your regrets next year.' },
  doctor: { rule: ['Health checks tonight.', 'It looks where it rolls.', 'Keep out of its sight.'], face: ['Your appointment.', 'Sit down. Hold still.'], hint: key('C') + 'sit down', know: 'Has not seen a doctor for years. Has reasons.', head: 'No findings', end: 'Recommended: a check-up. Somewhere else.' },
  fake: { rule: ['New furniture has come.', 'Touch nothing that', 'was not here before.'], face: ['It has waited for you.', 'Put your hand on it.'], hint: '', know: 'Counts the chairs. Never gets the same number.', head: 'It is only a chair', end: 'Recommended: count the chairs at home.' },
  call: { rule: ['You may hear your name.', 'When it calls you,', 'do not go.'], face: ['It is for you.', 'Answer.'], hint: '', know: 'Leaves the radio on for the voices.', head: 'You answered', end: 'Recommended: call somebody you know. Tonight.' },
  fall: { rule: ['Floors 1 to 6 are closed.', 'Step only where', 'the floor is sound.'], face: ['Nothing to hold.', 'Let go.'], hint: '', know: 'Does not stand near the window. Knows how high it is.', head: 'You have landed', end: 'Recommended: a flat on the ground floor.' },
  double: { rule: ['Somebody has your badge.', 'Do not meet yourself.', 'Take another way.'], face: ['Stand still.', 'Let it catch up with you.'], hint: '', know: 'Has been seen in places it never went.', head: 'Only one of you left', end: 'Recommended: change the photograph.' },
  hush: { rule: ['Quiet, please.', 'It cannot see you.', 'It can hear you.'], face: ['It is listening.', 'Call it.'], hint: '', know: 'Closes doors with both hands.', head: 'Somebody listened', end: 'Recommended: leave a tap running.' },
};

// ---------- paper ----------
class Paper {
  constructor(scene, x, y, z, yaw, w = 0.42, h = 0.594) {
    const c = this.c = document.createElement('canvas'); c.width = 420; c.height = Math.round(420 * h / w); this.g = c.getContext('2d'); const t = this.t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = this.m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 6, 8), new THREE.MeshStandardMaterial({ map: t, roughness: 0.94, side: THREE.DoubleSide })), p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / w + 0.5, b = 0.5 - p.getY(i) / h; p.setZ(i, 0.018 * b ** 3 * (0.4 + a) + 0.004 * Math.sin(a * 5)); } m.geometry.computeVertexNormals();   // taped at the top, so the bottom stands off the wall
    m.position.set(x, y, z); m.rotation.y = yaw; m.castShadow = false; m.receiveShadow = true; m.visible = false; m.name = 'paper'; scene.add(m); this.at = V(x, y, z); this.out = V(Math.sin(yaw), 0, Math.cos(yaw)); this.look = 0; this.next = 0; this.write('', []);
  }
  write(head, body, { size = 46, foot = '', small = [] } = {}) {
    const g = this.g, W = this.c.width, H = this.c.height, f = '"Helvetica Neue",Helvetica,Arial,sans-serif', fit = (s, n, k) => { g.font = `${k} ${n}px ${f}`; while (g.measureText(s).width > W - 56 && n > 12) g.font = `${k} ${--n}px ${f}`; return n; };
    g.fillStyle = '#dcdad0'; g.fillRect(0, 0, W, H); const s = g.createLinearGradient(0, 0, W, H); s.addColorStop(0, 'rgba(255,255,250,.25)'); s.addColorStop(0.5, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(60,50,30,.18)'); g.fillStyle = s; g.fillRect(0, 0, W, H);
    g.fillStyle = '#23272a'; if (head) { fit(head, 25, 600); g.fillText(head, 28, 62); g.fillRect(28, 78, W - 56, 3); } let y = 78; for (const l of body) { const n = fit(l, size, 700); y += n * 1.24; g.fillText(l, 28, y); } y += 26; for (const l of small) { const n = fit(l, 24, 400); y += n * 1.42; g.fillText(l, 28, y); }
    if (foot) { fit(foot, 17, 400); g.fillText(foot, 28, H - 26); }
    g.globalAlpha = 0.07; for (let i = 0; i < 90; i++) { g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(((i * 97) % W), (i * 53) % H, 1 + i % 3, 30 + (i * 31) % 90); } g.globalAlpha = 1; g.fillStyle = 'rgba(196,190,160,.75)'; for (const x of [6, W - 66]) g.fillRect(x, 0, 60, 20); this.t.needsUpdate = true; return this;
  }
  show(on = true, say = '', secs = 5, key = '') { this.m.visible = on; this.say = say; this.key = key; this.secs = secs; this.next = 0; this.look = 0; return this; }
}
// ---------- somebody ----------
// A person with their back to you, far off, in the light of one lamp. Never near, never in the torch: it is gone before that
function somebody(scene) {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.95 }), hair = new THREE.MeshStandardMaterial({ color: 0x0d0b0a, roughness: 0.8 }), add = (geo, x, y, z, k = m, r = 0, sx = 1, sz = 1) => { const q = new THREE.Mesh(geo, k); q.position.set(x, y, z); q.rotation.z = r; q.scale.set(sx, 1, sz); q.castShadow = true; g.add(q); return q; };
  add(new THREE.LatheGeometry([[0.001, 0], [0.13, 0.01], [0.155, 0.2], [0.15, 0.42], [0.185, 0.62], [0.2, 0.74], [0.17, 0.82], [0.07, 0.88], [0.055, 0.96]].map(([r, y]) => new THREE.Vector2(r, y)), 18), 0, 0.72, 0, m, 0, 1.12, 0.68); for (const s of [-1, 1]) { add(new THREE.CapsuleGeometry(0.068, 0.68, 4, 10), s * 0.085, 0.42, 0); add(new THREE.CapsuleGeometry(0.047, 0.62, 4, 10), s * 0.245, 1.13, 0.01, m, s * 0.07); add(new THREE.CapsuleGeometry(0.04, 0.12, 3, 8), s * 0.085, 0.045, 0.06).rotation.x = Math.PI / 2; add(new THREE.SphereGeometry(0.036, 8, 8), s * 0.275, 0.76, 0.01, hair); }
  add(new THREE.SphereGeometry(0.105, 16, 14), 0, 1.7, 0, hair, 0, 0.86, 1).scale.y = 1.16; g.visible = false; g.name = 'somebody'; scene.add(g); return g;
}

// The board between the lifts, as it reads after the second thing is given back: nobody else has a floor any more. It lies on the real one
function floors(scene) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 508; const g = c.getContext('2d'), F = '"Helvetica Neue",Helvetica,Arial,sans-serif'; g.fillStyle = '#1b1d1e'; g.fillRect(0, 0, 384, 508); g.fillStyle = '#9a9a92'; g.font = `500 19px ${F}`; g.fillText('F L O O R S', 44, 62); g.fillStyle = '#c9a63a'; g.fillRect(28, 92, 6, 40);
  ['You', 'To let', 'To let', 'To let', 'To let', 'To let', 'No way out'].forEach((t, i) => { const y = 124 + i * 56, on = i === 0 || i === 6; g.fillStyle = on ? '#dcdcd4' : '#4c4e4d'; g.font = `600 38px ${F}`; g.fillText(String(7 - i), 44, y); g.font = `400 25px ${F}`; g.fillText(t, 100, y - 4); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.82), new THREE.MeshStandardMaterial({ map: t, roughness: 0.3 })); m.position.set(22.35, 1.5, 18.9685); m.rotation.y = Math.PI; m.receiveShadow = true; m.visible = false; m.name = 'list of floors'; scene.add(m); return m;
}
// a board with one hook left in use
function hook(scene) {
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x9a978c, metalness: 0.8, roughness: 0.35 }), wood = new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: 0.8 }), tag = new THREE.MeshStandardMaterial({ color: 0xa8321f, roughness: 0.6 }), add = (geo, m, x, y, z, to = g) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; to.add(q); return q; };
  add(new THREE.BoxGeometry(0.36, 0.09, 0.016), wood, 0, 0.06, 0.008); for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.003, 0.003, 0.035, 6), steel, -0.12 + i * 0.08, 0.055, 0.03).rotation.x = Math.PI / 2 - 0.3; const k = g.key = new THREE.Group(); g.add(k); k.position.set(0.04, 0.05, 0.034);
  add(new THREE.TorusGeometry(0.013, 0.0016, 6, 20), steel, 0, -0.012, 0, k); add(new THREE.TorusGeometry(0.0095, 0.0032, 6, 16), steel, 0.003, -0.034, 0.002, k); add(new THREE.BoxGeometry(0.0065, 0.038, 0.0022), steel, 0.003, -0.062, 0.002, k); add(new THREE.BoxGeometry(0.0075, 0.009, 0.002), steel, 0.009, -0.074, 0.002, k); add(new THREE.BoxGeometry(0.024, 0.05, 0.004), tag, -0.012, -0.05, -0.003, k).rotation.z = 0.14;
  g.position.set(HOOK.x, HOOK.y, HOOK.z - 0.022); g.name = 'key board'; scene.add(g); return g;
}

// ---------- small wrong things ----------
// None of them is a danger, none comes twice in a night, and what one night has shown the next one leaves for later. in: phases; when: could it be noticed now; go: false = not possible after all
const FL = 'floor', S1 = 's1', S2 = 's2', S3 = 's3';
const DECK = [
  // your own telephone. Whoever picks it up hears an answer they gave
  { id: 'phone', in: [FL, S1, S2], when: D => !D.pair('call') && D.here('office', 'corridor', 'passage') && D.far(D.desk) > 3 && D.far(D.desk) < 22, go: D => D.ring() },
  // the form is not finished with you
  { id: 'question', in: [S1, S2], when: D => D.here('office') && !D.sees(D.desk.x, 1.1, D.desk.z, 0.5), go: D => D.ask() },
  { id: 'printer', in: [S1, S2], when: D => D.here('office', 'corridor', 'passage', 'hr'), go: D => D.print() },
  // the lift comes, opens, waits for somebody, and closes again
  { id: 'lift', in: [S1, S2], when: D => D.here('corridor', 'lobby', 'archive', 'server', 'boss'), go: D => D.liftComes() },
  // the lamps wake one after the other, towards you, as they do for somebody who walks. Then they wait
  { id: 'walks', in: [FL, S1], when: D => !D.owned() && D.here('office', 'corridor', 'passage'), go: D => D.walker() },
  { id: 'handle', in: [FL, S1, S2], when: D => !!D.shut(2, 8), go: D => { const d = D.shut(2, 8), q = V(d.x, 1, d.z); D.sound('door_handle', { pos: q, gain: 0.9 }); D.at(1.5, () => D.sound('door_handle', { pos: q, gain: 1.1 })); if (d.twist) for (const t0 of [0, 1.5]) for (let i = 0; i <= 14; i++) D.at(t0 + i / 30, () => d.twist(Math.sin(i / 14 * Math.PI) * 0.9)); } },
  // somebody goes when you go, a long way back, and stops one step after you
  { id: 'steps', in: [FL, S1, S2], when: D => !!D.G.audio.follow && D.p.moving > 0.4 && D.here('corridor', 'office'), go: D => { D.G.audio.follow(0.3); D.at(6, () => D.G.audio.follow(0.55)); D.at(13, () => D.G.audio.follow(false)); } },
  { id: 'flush', in: [FL, S1], when: D => D.here('corridor', 'kitchen', 'archive', 'office'), go: D => { D.sound('flush_far', { pos: V(7.8, 1, 17.5), gain: 1 }); } },
  { id: 'vending', in: [FL, S1, S2], when: D => D.here('corridor', 'archive', 'office', 'toilets'), go: D => { D.sound('vending_drop', { pos: V(5.4, 0.6, 15), gain: 1 }); } },
  { id: 'chair', in: [FL, S1, S2], when: D => D.here('office', 'passage', 'corridor'), go: D => { const c = D.chairBehind(2.4, 9), q = c ? V(c.x, 0.4, c.z) : D.back(5); if (c) { const r = D.far(c), k = 0.4 / r, to = D.W.standNear(c.x + (D.p.pos.x - c.x) * k, c.z + (D.p.pos.z - c.z) * k, 0.3) || c; c.move(to.x, to.z, D.faceMe(c)); } D.sound('chair_roll', { pos: q, gain: 0.8 }); D.at(1.6, () => D.sound('chair_creak', { pos: q, gain: 0.6 })); } },
  // every screen on the floor has your answer on it, desk after desk, until the last one is yours
  { id: 'screens', in: [S1, S2, S3], when: D => D.here('office') && !!D.W.monitors && D.fear.name !== 'dark', go: D => D.screens() },
  { id: 'clock', in: [FL, S1, S2, S3], when: () => true, go: D => { D.fault = 1; D.clock -= 61; D.at(2.4, () => { D.fault = 0.7; D.clock += 61; }); } },
  { id: 'far lamp', in: [S1, S2], when: D => !D.owned() && D.fear.name !== 'eyes' && D.here('corridor') && Math.abs(D.p.pos.x - 13) > 5, go: D => D.standing() },
  { id: 'typing', in: [FL, S1], when: D => D.here('corridor', 'passage', 'boss', 'archive', 'kitchen'), go: D => { const q = V(6, 0.8, 8.6); for (let i = 0, t = 0; i < 26; i++) { t += Math.random() < 0.15 ? 0.5 : rnd(0.09, 0.2); D.at(t, () => { if (!D.here('office')) D.sound('type', { pos: q, gain: 1.4 }); }); } } },
];

// how far a sign over a door reaches, and where the lamps only live by failing: what is seen of a lit doorway from the dark is these
const SIGN = 0.85, POOL = 0.97, SPILL = 0.1, WEAK = 14, HALL = ['corrW', 'corrE', 'corrL', 'lobby', 'passage'];
// These show themselves as shapes against the wall, so it is not as dark for them
const PALE = ['eyes', 'party', 'dark'];
// the lamps of the last corridor: how bright, how badly they fail
const TUBE = [[0.3, 0.8], [0, 0], [0.3, 0.86], [0, 0], [0.32, 0.25]];

export class OfficeDirector {
  constructor(G) {
    Object.assign(this, { G, date: '2026-08-31', clock: HM(21, 40), checkpoint: 'start', dead: null, won: false, queue: [], returned: 0, fear: null, second: null, result: null, fadeTo: 0, fadeRate: 3, fault: 0, log: [], carrying: null, step: '', zones: {}, power: 0, used: new Set(), beatT: 0, H: null, papers: [], prompt: '', talk: null, rise: 0, mercy: 1, stats: { t0: 0, runs: 0, dark: 0 } });
    G.phase = 'menu'; const W = G.world, S = G.scene; for (const a of G.aliens) a.onCatch = f => this.die(f); this.desk = V(P.SCREEN.x, 1, P.START.z - 0.5);
    this.talk = new Interview(G, this); this.castPic = Object.assign(document.createElement('canvas'), { width: 400, height: 250 }); this.castTex = new THREE.CanvasTexture(this.castPic); this.castTex.colorSpace = THREE.SRGBColorSpace;
    const N = (n, ...a) => { this.papers.push(this[n] = new Paper(S, ...a)); }; N('notice', 21.15, 1.52, 5.135, 0); N('tally', 21.39, 1.5, 2.3, -Math.PI / 2); N('sign', 25.985, 1.55, 15.05, -Math.PI / 2, 0.5, 0.354); N('sheet', 18.2, 1.5, 11.53, 0, 0.3, 0.424); N('slip', P.ITEMS.file.at[0], P.ITEMS.file.at[1] + 0.09, P.ITEMS.file.at[2] - 0.02, Math.PI, 0.21, 0.148); this.key = hook(S); this.list = floors(S);
    // nobody strides through an empty office at night. Running is as fast as ever
    const go = W.move; W.move = function (p, dx, dz, ...o) { const pl = G.player; if (p === pl.pos && !pl.running) { dx *= 0.86; dz *= 0.86; } return go.call(W, p, dx, dz, ...o); };
    this.man = somebody(S); this.store = store; this.deck = DECK.map(b => b.id); this.haunt = new Haunt(this); for (const z of P.ZONES) this.zones[z] = { on: false, t: -99 };
    for (const id of ['archive', 'server', 'back']) W.doors[id].locked = true;
  }
  get W() { return this.G.world; } get p() { return this.G.player; }
  at(secs, fn) { const e = [this.G.t + secs, fn]; this.queue.push(e); return e; }
  sound(n, o) { return this.mute && !OURS.test(n) ? null : this.G.audio.play(n, o); }
  // the long silence is on (haunt.js: hushing). Nothing hunts, nothing speaks, nothing is heard but you
  get mute() { return !!this.haunt?.Q?.on; }
  say(...a) { this.G.ui.say(...a); }
  goal(text, hint = '') { this.G.ui.goal(text, hint); }
  mark(what) { this.eventT = this.G.t; this.log.push([+(this.G.t - this.stats.t0).toFixed(1), what]); }
  phase(n) { this.G.phase = n; this.phaseT = 0; this.mark('phase ' + n); }
  // ---------- where things are ----------
  pair(n) { return this.fear?.name === n || this.second?.name === n; }
  // a sentence of the story is said once in a night, whatever happens
  tell(text, secs) { if (this.mute || MEM.said.has(text)) return; MEM.said.add(text); this.say(text, secs); }
  // A rule is said when it is found, and once more after a catch, if it was not understood: on the card or by the paper, whichever comes first. Anything else on paper is said once. It can always be read where it hangs
  teach(k) { const m = MEM.told.get(k); if (m && (!/^(rule|face):/.test(k) || m.n > 1 || MEM.caught <= m.at)) return false; MEM.told.set(k, { n: (m?.n || 0) + 1, at: MEM.caught }); return true; }
  here(...r) { return r.includes(P.roomAt(this.p.pos.x, this.p.pos.z)?.id); }
  far(q) { return Math.hypot(q.x - this.p.pos.x, q.z - this.p.pos.z); }
  back(d) { const p = this.p, x = p.pos.x + Math.sin(p.yaw) * d, z = p.pos.z + Math.cos(p.yaw) * d, q = this.W.standNear(x, z, 3) || { x, z }; return V(q.x, 0.6, q.z); }
  dot(x, y, z) { const e = this.p.eye, f = this.G.camera.getWorldDirection(this._f ||= V()), dx = x - e.x, dy = y - e.y, dz = z - e.z; return (dx * f.x + dy * f.y + dz * f.z) / (Math.hypot(dx, dy, dz) || 1); }
  sees(x, y, z, cos = 0.62) { const e = this.p.eye; return this.dot(x, y, z) > cos && !this.W.blocked(e.x, e.y, e.z, x, y, z, 'sight'); }
  shut(a, b) { return Object.values(this.W.doors).filter(d => d.kind === 'door' && !d.hidden && d.k < 0.05 && !['last', 'out'].includes(d.id) && this.far(d) > a && this.far(d) < b).sort((q, r) => this.far(q) - this.far(r))[0]; }

  // ---------- behind the title ----------
  // The dark floor from the corridor's end. A lamp a long way off believes that somebody moved. Every third time it is right.
  attract(dt, t) {
    const { G } = this, W = G.world, c = G.camera, M = this.menu ||= { t: 0, next: 2.5, n: 0, on: null }; M.t += dt; if (!M.set) { M.set = 1; W.light('all', 0, { rate: 99 }); if (this.left()) { const [a, b] = ['play', 'restart'].map(i => document.getElementById(i)); if (a && b) { a.textContent = 'Continue'; b.hidden = false; } } }
    c.position.set(3.1, 1.46 + Math.sin(t * 0.7) * 0.006, 10.7); c.rotation.set(-0.045 + Math.sin(t * 0.31) * 0.006, -0.7 + Math.sin(t * 0.09) * 0.045, Math.sin(t * 0.4) * 0.004, 'YXZ'); c.updateMatrixWorld(); Object.assign(G.player.pos, { x: 3.1, z: 10.7, y: 0, level: 0 }); G.player.eye.copy(c.position);
    if ((M.next -= dt) < 0) { if (M.on) { W.light(M.on, 0, { rate: 16 }); M.last = M.on; M.on = null; M.next = M.n % 3 === 0 ? 2.2 : rnd(4, 8); this.at(0.5, () => { this.man.visible = false; }); } else { const z = M.n % 3 === 0 && M.n ? 'se' : ['ne', 'se', 'ne'][M.n % 3]; if (M.n % 3 === 2) { this.man.position.set(12.2, 0, 5.6); this.man.rotation.y = 2.5; this.man.visible = true; } M.n++; M.on = z; W.light(z, 1, { rate: 14, flicker: 0 }); M.next = rnd(4.5, 6); } }
    this.run(); G.beams.update(dt, t, G); W.update(dt, t, G); G.fx.fade = 0;
  }
  run() { for (const q of [...this.queue]) if (this.G.t >= q[0]) { const i = this.queue.indexOf(q); if (i < 0) continue; this.queue.splice(i, 1); q[1](); } }

  // ---------- where to start ----------
  // a night that was left in the middle, unless the address asks for one of its own
  left() { const q = new URLSearchParams(location.search), n = store.get('night', null); return ['cp', 'fear', 'second'].some(k => q.has(k)) || !n?.cp?.result || n0(n.cp.id) === undefined ? null : n; }
  begin(cp) {
    const old = cp === 'start' && this.menu ? this.left() : null; if (old) { cp = old.cp; Object.assign(MEM, { at: null, slip: !!old.slip, used: new Set(old.used) }); }      // the button under the title, not `Start over`
    const { G } = this, W = G.world, p = G.player, q = new URLSearchParams(location.search).get('fear'), saved = cp && typeof cp === 'object' ? cp : null, id = saved ? saved.id : ['floor', 's1', 's2', 's3', 'exit'].includes(cp) ? cp : 'start'; const q2 = new URLSearchParams(location.search).get('second'); const all = G.aliens.map(a => a.name); this.want = all.includes(q) ? q : null; this.want2 = all.includes(q2) ? q2 : null; this.menu = null; this.gone = null; this.queue = []; this.man.visible = false; if (Object.hasOwn(G.pipe, 'render')) delete G.pipe.render; W.light('all', 0, { rate: 99 });
    MEM.tubeT = MEM.lastT = -99; this.sly = 0; if (id !== 'start' && MEM.at === id && saved) MEM.deaths++; else MEM.deaths = 0; MEM.at = id; if (old) { MEM.deaths = old.deaths || 0; MEM.lamp = old.lamp ?? MEM.lamp; } if (id === 'start') { MEM.used.clear(); MEM.said.clear(); MEM.told.clear(); MEM.caught = 0; Object.assign(MEM, { hunted: 0, hunts: 0, tubes: 0, dims: 0, gaps: [] }); MEM.slip = false; MEM.lamp = Math.random(); store.set('night', null); } else if (saved) this.save(); this.haunt.begin(id, old); this.used = new Set(MEM.used); this.mercy = Math.max(0.5, 1 - MEM.deaths * 0.13); G.ui.goal(''); G.ui.prompt(''); G.ui.kit(''); G.ui.say('', 0); G.fx.fade = 1; this.fadeTo = 0; this.stats.t0 = G.t - (saved?.length || 0); this.checkpoint = saved || (id === 'start' ? 'start' : { id });
    for (const n in G.audio.loops) G.audio.set(n, 0);                                    // the sound outlives the building: whatever hummed in the last night stops here
    G.audio.follow?.(false); G.audio.power?.(id === 'start' ? 1 : 0); G.audio.set('o_room', 0.6); G.audio.set('o_city', 0.4); G.audio.set('o_dread', 0);
    this.tone(true); if (id === 'start') { this.phase('interview'); this.fadeRate = 0.7; const last = store.get('last', null); return this.talk.begin({ skip: last?.picks ? this.again(last) : null }); }
    this.result = saved?.result || this.made(this.want || 'dark'); if (saved) this.clock = saved.clock; else this.clock = { floor: HM(21, 46), s1: HM(21, 49), s2: HM(21, 53), s3: HM(21, 58), exit: HM(22, 0) }[id];
    this.cast(); this.putFile(); p.frozen = false; this.slipRead = MEM.slip && n0(id) === 1; p.hasTorch = p.torchOn = true; this.fear.start(); const n = n0(id); this.returned = n; for (let i = 1; i <= n; i++) this.fear.stage(i, true); this.mix(n); this.setPower(n + 1, true); this.post(); for (let i = 0; i < n; i++) { this.took(THINGS[i]); W.tray?.give?.(THINGS[i]); }
    if (n > 0) W.doors.archive.locked = false; if (n > 1) this.haveKey = n > 2; const signed = n > 2 && (id === 'exit' || saved?.signed); if (signed) this.openLast(true);
    if (id === 'floor') p.teleport({ x: 21.15, z: 18.3, yaw: 0 }); else if (id === 'exit') p.teleport({ x: 26.7, z: 16.1, yaw: -Math.PI / 2 }); else p.teleport([{ x: 19.9, z: 3.4, yaw: Math.PI }, { x: 24.6, z: 5.8, yaw: Math.PI / 2 }, { x: 20.6, z: 12.5, yaw: Math.PI / 2 }, { x: 15.4, z: 5.8, yaw: -Math.PI / 2 }][MEM.deaths % 4]);      // it does not go on quite where it began the last time
    this.anyHunt = false; this.liftT = null; this.phase(id === 'exit' ? 's3' : id); this.step = n < 3 ? 'fetch' : 'leave'; this.H = null; if (id === 'exit') this.enterExit(true); else if (n > 2 && !signed) this.at(2, () => this.haunt.sign()); else { this.errand(); this.liftT = G.t; if (n || MEM.deaths) this.plan(MEM.deaths ? 6 : 0); else this.meet(); if (this.slipRead) this.lampOver(); }
  }
  // the answers of the last time. The same fear until it has been faced; then the next one on the list
  again(last) { const won = store.get('faced', []); let left = FEARS.filter(f => !won.includes(f)); if (!left.length) left = FEARS; const s = decide(last.picks, last.extra).scores, o = order(s).filter(f => left.includes(f)), main = this.want || o[0]; return { main, second: order(s).find(f => f !== main), scores: s, picks: last.picks, answers: last.answers || written(last.picks), notes: last.notes || [], looks: last.looks || 0, kept: true }; }
  made(f) { const picks = honest(f), r = decide(picks); return { main: f, second: r.second === f ? r.main : r.second, scores: r.scores, picks, answers: written(picks), notes: [{ k: 'back', n: 2 }], looks: 2 }; }
  cast() { const L = this.G.aliens, by = n => L.find(a => a.name === n); this.fear = by(this.result.main) || L[0]; this.second = by(this.want2 || this.result.second); if (!this.second || this.second === this.fear) this.second = L.find(a => a !== this.fear); this.words = WORDS[this.fear.name]; this.words2 = WORDS[this.second.name]; this.knew = false; this.blend = new Blend(this.G, this.fear, this.second); for (const a of L) a.onHurt = f => this.givenAway(f); this.quieten(); this.mark(`fear ${this.fear.name}, then ${this.second?.name}`); }
  // Only one rule speaks at a time. second.hold: from ten seconds before the first one hunts until it is over. Then nothing the second does counts and nothing of it is heard; it should go when nobody looks. Where nobody looks it does not even move: its update() waits.
  // Now and then, late in the night, both are let loose together; never two whose rules cannot be kept at once (second.clash)
  // Where silence is the rule, whatever the second one does to pass the time is not heard near the listener either
  // Calm mode: what comes suddenly is half as loud, and never louder than that. This is the one place for it
  // may a lamp be heard to die now? Then it counts
  fails() {
    if (this.G.phase === 'exit' || this.end || this.dead) return true; const H = this.H, t = this.G.t; if (this.mute || MEM.tubes >= TUBES || t - MEM.tubeT < (this.hunted ? 12 : 25)) return false;
    if (H && !this.hunted) { let left = H.now?.[0] === 'quiet' ? H.now[1] * (2 - this.mercy) - H.t : 0, hunt = false; for (let i = H.i + 1; i < H.list.length && !hunt; i++) if (H.list[i][0] === 'hunt') hunt = true; else left += H.list[i][1]; if (hunt && left < 24 || this.lax || this.sly) return false; }
    MEM.tubes++; MEM.tubeT = t; this.log.push([+(t - this.stats.t0).toFixed(1), 'a tube dies']); return true;
  }
  quieten() {
    const { G } = this, A = G.audio, two = this.second, own = Object.getPrototypeOf(two).update; two.hold = two.clash = false; two.heldT = 0; A.low = 1; for (const k of ['play', 'near']) if (!A[k]?.low) { const was = A[k]; if (!was) continue; A[k] = function (n, o) { if (n === 'panel_die') { const D = G.director; if (D?.fails && !D.fails()) { if (!D.fear?.active || D.mute || G.t - (D.offT ?? -9) < 6 && G.t >= (D.offT ?? -9)) return null; D.offT = G.t; n = 'panel_off'; o = { ...o, gain: (o?.gain ?? 1) * 0.5 }; } } const k = this.low * (G.settings.calm && !/^step_|^type$/.test(n) ? Math.min(0.55, 0.55 / (o?.gain || 1)) : 1); return was.call(this, n, k < 1 ? { ...o, gain: (o?.gain ?? 1) * k } : o); }; A[k].low = true; }
    if (!A.set.low) { const was = A.set; A.set = function (n, v) { return was.call(this, n, this.low < 1 ? v * this.low : v); }; A.set.low = true; } // in the silence nothing of it that you do not see goes on, so nothing new can begin. Water and small feet are always in sight, and stay alive
    { const one = this.fear, up = Object.getPrototypeOf(one).update; one.update = (...a) => { if (this.mute && !one.facing) { one.oddT = Math.max(one.oddT || 0, 9); if (!['deep', 'small'].includes(one.name) && one.state === 'quiet' && !this.shows(one)) return this.away(one); } const k = this.haunt.level; A.low = k < 1 && !one.facing ? Math.max(0.001, k) : 1; try { return up.apply(one, a); } finally { A.low = 1; } }; }
    two.update = (...a) => { if (this.mute && !two.facing && !['deep', 'small'].includes(two.name) && !this.shows(two)) return this.away(two); const q = two.pos; two.heldT = two.hold ? (two.heldT || 0) + a[0] : 0; if (two.heldT > 0.7 && !two.facing && !two.seen(q.x, clamp(two.head?.y || 1.2, 0.3, 2.4), q.z)) return; A.low = two.hold || this.fear.name === 'hush' && this.fear.active && !two.facing && this.far(this.fear.pos) < 8 ? 0.001 : 1; try { return own.apply(two, a); } finally { A.low = 1; } };
  }
  // Two fears in one night. From the second thing on the other one lives here too, and what hunts you takes after both
  mix(n) { const k = [0, 0, 0.5, 0.8][n]; this.blend.set([0, 0.25, 0.6, 1][n]); if (k) { this.second.second(k); this.mark(`second ${this.second.name} ${k}`); } this.mixed = k; }
  // It has to be felt, and understood: the lamp jolts, the body too, something a long way off answers. The first time the rule is said again
  heard(f) { const q = this.fear.pos, p = this.p, d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z), k = Math.min(d, 7) / (d || 1); p.kick(0.022, rnd(-0.012, 0.012), rnd(-0.01, 0.01)); this.sound('o_sting_small', { gain: 0.8 }); this.at(0.7, () => this.sound('duct_thump', { pos: V(p.pos.x + (q.x - p.pos.x) * k, 1.4, p.pos.z + (q.z - p.pos.z) * k), gain: 1.2 })); this.fault = Math.max(this.fault, 0.8); const n = this.hurts = (this.hurts || 0) + 1; if (n === 1) this.at(0.9, () => this.tell(`${WORDS[f.name].rule.join(' ')}${f.name === 'tight' ? ` ${key('Space')}` : ''} You were heard.`, 5)); }
  // whoever breaks the rule of the second is not killed for it: the first one hears where you are
  givenAway(f) { if (this.dead || this.won || !this.mixed || f.hold || this.G.t < (this.hurtT || 0)) return; this.hurtT = this.G.t + 6; this.mark('given away by ' + f.name); this.heard(f); this.fear.hear(this.p.pos, 1); const H = this.H; if (!H || this.fear.facing) return; if (H.now[0] === 'hunt') { if (H.long) return; H.long = true; H.p = Math.min(1, H.p + 0.12 * this.mercy); H.t = Math.min(H.t, H.now[2] - 12); this.fear.hunt(H.p); } else if (!this.here('hr') && this.step !== 'wait') { H.list = [...H.list.slice(0, H.i + 1), ['hunt', 0.45 + 0.1 * this.returned, 20, 1], ['quiet', 16], ...H.list.slice(H.i + 1)]; this.stepPace(); } }
  save() { store.set('night', { cp: this.checkpoint, used: [...MEM.used], slip: MEM.slip, deaths: MEM.deaths, lamp: MEM.lamp, draw: this.haunt.draw }); }
  keep(id, more) { const { result, clock } = this; this.checkpoint = { id, result, clock, ...more, length: this.G.t - this.stats.t0 }; MEM.used = new Set(this.used); if (MEM.at !== id) { MEM.at = null; MEM.deaths = 0; } this.save(); this.mark('checkpoint ' + id); }

  // ---------- after the interview ----------
  answered(r) {
    this.result = r; if (!r.kept) store.set('last', { picks: r.picks, extra: this.talk.extra, notes: r.notes, looks: r.looks, answers: r.answers }); this.cast(); this.putFile(); this.rise = 1; this.p.hasTorch = true; this.setPower(0, true); this.sound('chair_roll', { gain: 0.7 }); this.G.ui.prompt('');
    this.at(1.7, () => { this.phase('floor'); this.step = 'home'; if (this.haunt.draw.lift === 'open') { this.W.doors.lift1.set(1, 99); this.liftDoor(1); this.ride = { s: 'open', t: 0 }; } this.goal('Go home.', 'Take the lift: out to the corridor, then left.'); }); this.at(2.4, () => { this.sound('lift_ding', { pos: V(21.2, 2, 18.8), gain: 1 }); this.wake('corrL'); });
  }

  // ---------- power and motion sensors ----------
  // 0 everything works .. 4 hardly a lamp left. Which lamps fail is the same all night, so that a retry looks the same, and another night it is others.
  // After the blackout the torch is the light of this game: two lamps in three are dead, the rest burn low, and the camera may not turn its gain up to make a grey day of what is left (tone). In calm mode it all stays as bright as it was
  get calm() { return !!this.G.settings.calm; }
  get bright() { return this.calm ? 1 : [1, 0.6, 0.5, 0.42, 0.36][this.power]; }
  setPower(n, now) { this.power = n; const lost = (this.calm ? [0, 0.3, 0.5, 0.7, 0.88] : [0, 0.62, 0.7, 0.8, 0.9])[n]; for (const l of this.W.lamps) { const o = (l.n * 0.618 + MEM.lamp) % 1; l.lost = o < lost; l.weak = !l.lost && n > 0 && (o < lost + 0.16 || !this.calm && HALL.includes(l.zone)); l.out = false; } this.tone(true); this.idle(); if (this.owned()) return; for (const z in this.zones) if (this.zones[z].on) this.burn(z, true, now); this.lead(); }
  // what comes in from outside, and how far the camera opens. A fear that has its hands on either keeps it. top: see METER in render.js, log2 of the gain
  tone(now) {
    const p = this.won ? 0 : this.power, k = this.calm ? 1 : this.end ? 0.08 : [1, 0.42, 0.34, 0.28, 0.24][p], f = this.fear, W = this.W; this.G.pipe.top = this.calm || !p ? 99 : TOP[p] + (this.p.torchOn ? 0 : 1.6);
    if (f?.active && (f.amb || f.fogged || f.facing || f.state === 'hunt' || f.state === 'grab') && !now || this.owned()) return; if (Math.abs(W.amb.hemi - k) > 0.004) W.setAmbient({ hemi: k, env: k, moon: Math.sqrt(k) });
  }
  // The last corridor is the darkest place of all, unless the fear that waits there says that it brings its own light (f.ownLight = true: then lamps, torch and what comes in are as in the rest of the night)
  get end() { return this.G.phase === 'exit' && !this.calm && !this.won && !this.fear?.ownLight; }
  // Two lamps that fail, one over the door, nothing between. What a fear sets itself is its own from then on (l.goal is no longer what was put there); only none may be brighter than the rest of this night
  tube() { for (const l of this.W.lamps) if (l.zone === 'exit' && !l.dead) { const k = TUBE[l.n - this.tube0()]; this.W.light(l.n, k[0], { rate: 3, flicker: k[1] }); l.mine = l.goal; } if (!this.owned()) this.W.setAmbient({ hemi: 0.08, env: 0.08, moon: 0.3 }); }
  tube0() { return P.LAMPS.find(l => l.zone === 'exit').n; }
  // it goes out behind you, piece by piece. There is no way back to walk
  behind() {
    if (!this.end) return; const x = this.p.pos.x; for (const l of this.W.lamps) { if (l.zone !== 'exit' || l.dead) continue; const most = this.fear.name === 'deep' && !TUBE[l.n - this.tube0()][0] ? 0.03 : 0.45; if (l.k > most) l.k = most; if (l.mine && l.goal === l.mine && x > l.x + 1.3 && l.x < 40) { l.mine = 0; this.W.light(l.n, 0, { rate: 30 }); this.sound('panel_die', { pos: V(l.x, l.y, l.z), gain: 0.9 }); } }
  }
  // The one point light there is hangs in the nearest sign, and seven or five metres of it made every corridor as light as day. The sign keeps half a metre of ceiling: the walls (0.9 m off) are the torch's.
  // Whoever has taken the light for itself (lampOwner; deep only remembers what it was) says its own distance. Every frame, after props.js has moved it
  // And the torch draws in: a pool that you aim, not a room that is lit. Most of the weak light round the pool is taken out of its lens (drawn), and half of what a wall gives back
  shade() {
    { const t = this.p.torch, dark = !this.calm && !this.won && this.power > 0 && !['interview', 'out', 'menu'].includes(this.G.phase), a = dark ? POOL : 1.05; if (Math.abs(t.angle - a) > 1e-3) { t.angle = a; const L = t.userData.lens ||= [t.map, drawn(t.map)]; t.map = L[+dark]; } if (dark) this.p.fill.intensity *= 0.5;
      const end = dark && this.end, c = end ? 0xffb765 : 0xfff5ec; if (this.tint !== c) { this.tint = c; t.color.setHex(c); } if (end) { t.intensity = Math.min(t.intensity, WEAK); this.p.fill.intensity *= 0.4; } this.W.lastWall?.(this.calm || this.fear?.ownLight ? 0 : PALE.includes(this.fear?.name) ? 0.4 : 1); }
    const l = this.W.lampLight, taken = this.W.lampOwner || [this.fear, this.second].some(f => f?.name === 'deep' && f.lampWas); if (taken) { this.short = false; return; } const p = l.position, green = p.y > 2 && l.color.g > 0.9, on = green && !this.calm && !this.won && this.power > 0 && !['interview', 'out', 'menu'].includes(this.G.phase);
    if (on) { l.distance = SIGN; if (p.y < 2.28) p.y = 2.3; this.short = true; } else if (this.short) { this.short = false; if (green) { l.distance = 5; p.y = 2.23; } }
  }
  // some screens have not noticed. They show the way through the office better than its lamps do
  idle() {
    if (this.calm || !this.power || !this.W.monitors) return; if (!this.idleT) { const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#16303c'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#a9c4c8'; g.font = '600 20px "Helvetica Neue",Arial'; g.fillText('Locked', 22, 74); g.font = '400 13px "Helvetica Neue",Arial'; g.fillText('Signed in: 1', 22, 96); this.idleT = new THREE.CanvasTexture(c); this.idleT.colorSpace = THREE.SRGBColorSpace; }
    const L = [[6, 17], [6, 17, 21], [3, 17], [17], []][this.power]; for (const m of this.W.monitors) if (m && m.n !== P.MINE) { if (L.includes(m.n)) { m.show(this.idleT).on(0.4); m.idle = true; } else if (m.idle) { m.show(null).on(0); m.idle = false; } }
  }
  // one lamp a long way ahead is not dead yet, and it is where you have to go
  lead() {
    const was = this.guide; let to = null; if (!this.calm && this.power && !this.owned() && !this.won && !this.dead) { const d = this.step, n = this.returned; to = d === 'return' ? P.TRAY.at : d === 'fetch' ? n === 0 ? [20.5, 0, 9] : n === 1 ? (this.slipRead ? null : [12.5, 0, 17]) : this.haveKey ? [17.5, 0, 16.2] : [3, 0, 15.5] : d === 'leave' ? [22.7, 0, 16.4] : d === 'sign' ? this.haunt.goalAt() : null; }
    const l = to && this.W.lamps.filter(q => q.zone !== 'exit').reduce((a, b) => (Math.hypot(b.x - to[0], b.z - to[2]) < Math.hypot(a.x - to[0], a.z - to[2]) ? b : a)); if (was === l) return; this.guide = l || null; if (was && !this.owned()) this.burn(was.zone, this.zones[was.zone].on); if (l) { l.out = false; this.W.light(l.n, 0.55, { rate: 3, flicker: HALL.includes(l.zone) ? 0.3 : 0.14 }); }
  }
  // before it is let loose the lamps round you go, the far ones first. And where it walks they go as well
  dim(q, r, gap = 0.55) {
    if (this.calm || this.owned()) return; const L = this.W.lamps.filter(l => l.zone !== 'exit' && !l.dead && !l.out && l.goal > 0 && l.n !== this.keepOn && this.zones[l.zone]?.hold !== true && this.keepLit !== l.zone && Math.hypot(l.x - q.x, l.z - q.z) < r).sort((a, b) => Math.hypot(b.x - q.x, b.z - q.z) - Math.hypot(a.x - q.x, a.z - q.z)); L.forEach((l, i) => { l.out = true; this.at(i * gap, () => { if (this.owned()) return; this.W.light(l.n, 0, { rate: 34 }); this.sound('panel_off', { pos: V(l.x, l.y, l.z), gain: 0.8 }); }); }); return L.length;
  }
  undim() { let n = 0; for (const l of this.W.lamps) if (l.out) { l.out = false; n++; } if (!n || this.owned()) return; for (const z in this.zones) if (this.zones[z].on) this.burn(z, true); if (this.guide) this.W.light(this.guide.n, 0.55, { rate: 3, flicker: HALL.includes(this.guide.zone) ? 0.3 : 0.14 }); }
  owned() { return !!this.fear?.active && (this.fear.name === 'dark' && this.fear.level > 0 || !!this.fear.ownsLamps); }
  burn(z, on, now) { this.zones[z].on = on; const r = now ? 99 : on ? 14 : 20, k = on ? this.bright : 0, ok = l => l.zone === z && l !== this.guide, off = l => l.lost || l.out || l.shy; this.W.light(l => ok(l) && !off(l) && !l.weak, k, { rate: r }); this.W.light(l => ok(l) && !off(l) && l.weak, !this.calm && this.power && HALL.includes(z) ? k * 0.45 : k * 0.8, { rate: r, flicker: !on ? 0 : 0.3 }); this.W.light(l => ok(l) && off(l), 0, { rate: r }); }
  // In the narrow places no lamp burns over you. It goes when you come within six metres and tries again behind you: what is lit is always somewhere else
  shy() {
    if (this.calm || !this.power || this.won || this.owned()) { for (const l of this.W.lamps) l.shy = false; return; }
    for (const l of this.W.lamps) { if (!HALL.includes(l.zone) || l === this.guide || l === this.haunt.lampOn) { l.shy = false; continue; } const d = this.far(l), was = l.shy; l.shy = d < (was ? 8 : 6); if (l.shy && l.goal) this.W.light(l.n, 0, { rate: 5 }); else if (was && !l.shy && !l.lost && !l.out && this.zones[l.zone].on) this.W.light(l.n, this.bright * 0.45, { rate: 2, flicker: 0.3 }); }
  }
  works(z) { return this.W.lamps.some(l => l.zone === z && !l.lost); }
  wake(z, quiet) { const Z = this.zones[z]; if (!Z || z === 'exit' || this.haunt.shade?.includes(z)) return; Z.t = this.G.t; if (Z.on || this.owned()) return; const w = this.works(z), l = this.W.lamps.find(q => q.zone === z && (!w || !q.lost)); this.burn(z, true); if (quiet) return; if (w) this.sound('panel_on', { pos: V(l.x, l.y, l.z), gain: 0.6 }); else if (!(Z.dud > this.G.t)) { Z.dud = this.G.t + 40; this.sound('panel_die', { pos: V(l.x, l.y, l.z), gain: 0.5 }); } }
  sleepZone(z) { if (this.keepOn !== undefined && z === this.W.lamps[this.keepOn].zone) { this.burn(z, false); this.W.light(this.keepOn, 0.9, { rate: 14 }); return; } const l = this.W.lamps.find(q => q.zone === z && !q.lost); this.burn(z, false); if (l) this.sound('panel_off', { pos: V(l.x, l.y, l.z), gain: 0.45 }); }
  sensors(dt) {
    if (this.owned() || ['interview', 'out'].includes(this.G.phase)) return; const t = this.G.t, p = this.p, hold = [34, 24, 18, 13, 9][this.power];
    if ((this.toneT = (this.toneT || 0) - dt) < 0) { this.toneT = 0.5; this.tone(); this.lead(); if (this.fear?.active && this.fear.state === 'hunt' && !this.fear.unseen && !this.fear.facing) this.dim(this.fear.pos, 3.8, 0.1); } this.shade();
    if (p.moving > 0.12) this.wake(P.zoneAt(p.pos.x, p.pos.z)); const f = this.fear, q = f?.pos; if (f?.active && f.state === 'hunt' && !f.unseen) { const o = this._o ||= { x: q.x, z: q.z }, v = Math.hypot(q.x - o.x, q.z - o.z) / Math.max(dt, 1e-3); o.x = q.x; o.z = q.z; if (this.calm && v > 0.3 && v < 12) { const z = P.zoneAt(q.x, q.z); if (z) this.wake(z); } }      // calm mode: it moves too, and the lamps do not ask who
    for (const z in this.zones) if (this.zones[z].on && t - this.zones[z].t > hold && z !== 'exit' && !this.zones[z].hold) this.sleepZone(z);
  }

  // ---------- doors, things, the tray ----------
  // things are taken in the room they are in, not through its wall
  usable() {
    const { W, p } = this, L = [], me = P.roomAt(p.pos.x, p.pos.z)?.id, add = (x, y, z, r, text, fn, cos = 0.72, thing = true) => { const d = Math.hypot(x - p.pos.x, z - p.pos.z); if (d < r && (!thing || P.roomAt(x, z)?.id === me)) { const k = d < 0.5 ? 1 : this.dot(x, y, z); if (k > cos) L.push([k - d * 0.12, text, fn]); } };
    for (const d of Object.values(W.doors)) {
      if (d.hidden || d.leave > this.G.t || d.kind === 'lift' || d.id === 'last' || d.id === 'out') continue; const inside = d.id === 'server' && p.pos.z > d.z, shut = d.locked && !(inside && this.returned >= 2);
      add(d.x, Math.min(1.15, p.eye.y), d.z, 1.45, d.goal ? 'Close' : 'Open', () => { if (shut) { this.sound('door_handle', { pos: V(d.x, 1, d.z), gain: 0.9 }); if (d.twist) for (let i = 0; i <= 10; i++) this.at(i / 30, () => d.twist(Math.sin(i / 10 * Math.PI) * 0.6)); const two = this.returned === 2; this.say(two && d.id === 'back' ? 'Locked. The key hangs in the kitchen.' : two && d.id === 'server' ? 'Locked. It opens from the other side.' : 'Locked.', 2); return; } d.locked = false; d.set(d.goal ? 0 : 1); p.noise = Math.max(p.noise, 0.3); this.sound(d.goal ? 'door_office_open' : 'door_office_close', { pos: V(d.x, 1, d.z), gain: 0.8 }); }, 0.72, false);
    }
    const next = THINGS[this.returned], it = W.items[next]; if (this.returned === 1 && this.step === 'fetch' && !it?.taken && this.slip.m.visible) add(this.slip.at.x, this.slip.at.y, this.slip.at.z, 1.8, 'Read the slip', () => this.readSlip(), 0.85);
    if (this.returned === 2 && !this.haveKey && this.step === 'fetch') add(HOOK.x, HOOK.y, HOOK.z, 1.8, 'Take the key', () => this.takeKey(), 0.8);
    if (it && !it.taken && this.step === 'fetch') add(it.pos.x, it.pos.y, it.pos.z, 1.9, it.take, () => this.take(it), 0.8);
    if (this.carrying && W.tray) add(W.tray.pos.x, W.tray.pos.y, W.tray.pos.z, 1.8, 'Give it back', () => this.give(), 0.7);
    if (this.step === 'home' && !this.ride) add(22.35, 1.2, 18.95, 2.2, 'Call the lift', () => this.callLift(), 0.5);
    if (this.phone > 0) add(this.desk.x + 0.3, 0.8, this.desk.z - 0.5, 1.7, 'Answer it', () => this.pickUp(), 0.6);
    for (const f of [this.fear, this.second]) { const o = f?.active && f.offer?.(); if (o) L.push(o); }                       // a fear may have something to put a hand on
    this.haunt.offer(add); return L.sort((a, b) => b[0] - a[0])[0];
  }
  use() { const u = !this.p.frozen && !this.dead && this.usable(), I = this.G.input.pressed; this.prompt = u ? u[1] : ''; this.G.ui.prompt(u ? key('E') + u[1] : ''); if (u && I.has('KeyE')) { I.delete('KeyE'); u[2](); } }
  // your file is lent out. Whoever has it sits at desk 14
  get lent() { const n = this.fear?.name === 'eyes' ? 14 : this.haunt.draw?.desk || 14, [x, z, where] = LENT[n]; return { n, x, y: 0.775, z, where }; }
  putFile() { const it = this.W.items.file, f = this.lent; if (!it) return; it.pos.set(f.x, f.y, f.z); if (it.mesh) { it.mesh.position.copy(it.pos); it.mesh.updateMatrix(); it.mesh.updateMatrixWorld(true); } }
  readSlip() { this.sound('paper', { gain: 0.8 }); this.say(`Out. Lent to desk ${this.lent.n}.`, 4); this.mark('read the slip'); if (this.slipRead) return; this.slipRead = MEM.slip = true; if (typeof this.checkpoint === 'object') this.save(); this.lampOver(); this.at(1.5, () => this.errand()); this.at(3, () => this.sound('chair_roll', { pos: V(this.lent.x, 0.5, this.lent.z + 0.6), gain: 1.3 })); this.turn([['quiet', 5], ['omen', 0.7], ['quiet', 6], ['hunt', 0.38, 38], ['quiet', 18]], true); }
  // one lamp stays on over it, whatever the others do
  lampOver() { if (this.owned()) return; const f = this.lent, l = this.W.lamps.filter(q => q.zone === P.zoneAt(f.x, f.z)).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0]; this.keepOn = l.n; l.lost = l.weak = false; this.W.light(l.n, 0.9, { rate: 14 }); }
  takeKey() { this.haveKey = true; this.key.key.visible = false; this.W.doors.back.locked = false; this.sound('take_item', { gain: 0.8, rate: 1.4 }); this.mark('took the key'); this.errand(); if (this.haunt.R?.s === 0) return; if (!this.mute) this.at(0.5, () => this.G.audio.hush(2.6)); this.turn([['quiet', 9], ['omen', 0.8], ['quiet', 4], ['hunt', 0.48, 45], ['quiet', 17], ['omen', 0.8]], true); }
  took(id) { const i = this.W.items[id]; if (!i) return; i.taken = true; if (i.take_) i.take_(); else if (i.mesh) i.mesh.visible = false; }
  take(it) {
    this.took(it.id); this.carrying = it.id; this.step = 'return'; this.sound('take_item', { gain: 0.9 }); this.mark('took ' + it.id); this.errand(); if (!this.returned) this.post(); const n = this.returned;
    this.lead(); if (this.keepOn !== undefined) { const l = this.keepOn; this.keepOn = undefined; this.at(1.1, () => { if (this.owned()) return; this.W.light(l, 0, { rate: 40 }); this.sound('panel_off', { pos: V(this.lent.x, 2.5, this.lent.z), gain: 0.8 }); }); }
    if (n === 0) this.turn([['quiet', 6], ['hunt', 0.28, 32], ['quiet', 16], ['omen', 0.8], ['quiet', 14]], true);
    else if (n === 1) { this.at(0.8, () => this.G.audio.hush(3)); this.guest(3.5); this.turn([['quiet', 9], ['hunt', 0.42, 45], ['quiet', 17], ['omen', 0.7], ['quiet', 6], ['hunt', 0.5, 40]], true); }
    else { if (!this.mute) this.at(0.6, () => this.G.audio.hush(2.5)); this.W.doors.server.locked = false; if (this.haunt.draw.still !== 'card' || this.haunt.draw.done) this.occ = { t: 0, s: 'set' }; this.turn([['quiet', 4], ['hunt', 0.62, 55], ['quiet', 13], ['omen', 0.9], ['quiet', 5], ['hunt', 0.7, 50]], true); }
  }
  give() {
    const W = this.W, id = this.carrying, n = this.returned + 1; this.carrying = null; W.tray.give?.(id); this.sound('give_tray', { pos: W.tray.pos, gain: 1 }); this.mark('gave ' + id); this.step = 'wait'; this.goal(`${['One', 'Two', 'Three'][n - 1]} of three given back.`, n < 3 ? 'The next one will stand here soon.' : ''); this.G.ui.kit(''); if (this.hunted && (!this.H.met || this.H.t < Math.min(18, this.H.want * 0.7))) { this.owe = () => this.thanks(n); this.H.owed = this.H.t; return; } this.thanks(n);
  }
  // it is done, and the building answers
  thanks(n) {
    const W = this.W; this.owe = null; this.returned = n; this.fear.calm(); this.post(); this.phase('s' + n); this.turn([['quiet', 30]]); this.haunt.given(n); if (n > 2) this.haunt.due('after');
    // the lamp dips, the building thinks about it, and somewhere a lock gives
    this.at(1.3, () => this.sound('breaker', { pos: V(17.5, 1.5, 16), gain: 0.7 + n * 0.15 })); this.at(1.5, () => { this.setPower(n + 1); for (const z in this.zones) if (this.zones[z].on && !this.owned()) this.sleepZone(z); this.fear.stage(n); this.mix(n); this.p.kick(0.004, 0, 0); });
    this.at(4.5, () => { if (n === 1) { const d = W.doors.archive; d.locked = false; this.sound('door_handle', { pos: V(d.x, 1, d.z), gain: 1.6 }); } else if (n === 2) this.sound('door_office_close', { pos: V(3, 1, 14), gain: 1.4 }); if (n > 2) this.haunt.sign(); else { this.step = 'fetch'; this.errand(); this.plan(); } this.keep('s' + n); });
  }
  // that was all, and you may go. But by the lifts there is still only a wall, until something has been past there (due: see stepPace)
  free() { this.step = 'leave'; this.G.ui.kit(''); this.errand(); this.keep('s3', { signed: true }); if (!this.past || this.hunted || this.mute || this.lax) { this.due = 0.01; this.turn([['quiet', 4], ['hunt', 0.62, 45], ['quiet', 20]], true); return; } this.due = 0; this.openLast(); this.plan(); }
  errand() {
    const n = this.returned, id = THINGS[n]; if (this.carrying) { this.goal('Give it back.', 'Put it in the tray in the interview room.'); this.G.ui.kit(`<b>${NAME[this.carrying]}</b>`); return; } this.G.ui.kit('');
    if (id === 'card' && !this.haveKey) this.goal('Get the server room key.', 'It hangs in the kitchen, at the end of the corridor.'); else if (id === 'file' && this.slipRead) this.goal(`Find desk ${this.lent.n}.`, `Your file is on it. ${this.lent.where}`); else if (id) this.goal(FIND[id], PLACE[id]); else if (this.W.lastDoor.goal) this.goal('Get out.', 'The open door, by the lifts.'); else this.goal('Go to the lifts.', 'A way out will open there. Stay alive until it does.'); this.lead();
  }
  // the paper by the lifts, the paper over the tray, the sign beside the last door
  post() {
    const w = this.words, n = this.returned, R = this.result; this.notice.write('NOTICE TO STAFF', w.rule, { small: ['', 'Return before you leave:', '1  name plate', '2  file', '3  key card'], foot: 'Tray: interview room. Form 7-C' }).show(n > 0 || !!this.carrying, w.rule.join(' ') + (this.fear.name === 'tight' ? ` ${key('Space')}` : ''), 5.5, 'rule:' + this.fear.name);
    const A = this.about().slice(0, 5); const two = n > 1, w2 = this.words2;
    if (two) this.tally.write(`RETURNED: ${n} OF 3. PLEASE ALSO NOTE`, w2.rule, { size: 46, small: ['', ...fold(w.know, 34), ...A.slice(0, 2).flatMap(l => fold(l, 34))], foot: 'Kept for seven years' }).show(true, w2.rule.join(' ') + (this.second.name === 'tight' ? ` ${key('Space')}` : ''), 5.5, 'rule:' + this.second.name);
    else this.tally.write('YOUR INTERVIEW', [`Returned: ${n} of 3`], { size: 40, small: [...A.flatMap(l => fold(l, 34)), '', ...(n ? fold(w.know, 34) : [])], foot: 'Kept for seven years' }).show(true, n && !this.knew ? (this.knew = true, w.know) : A[0] || '', 4.5);
    this.slip.write('OUT', [`Desk ${this.lent.n}`], { size: 62, small: ['Lent this evening'] }).show(!this.W.items.file?.taken && n < 2, ''); this.list.visible = n > 1;
    if (this.fear.name === 'tight') this.sign.m.position.y = this.sign.at.y = 1.12;          // the ceiling comes down as far as the door, and would hang in front of it
    this.sign.write('', w.face, { size: 58 }).show(n > 2, w.face.join(' ') + (w.hint ? ` ${w.hint}` : ''), 5, 'face:' + this.fear.name);
  }
  // what there is to say about you, all of it true
  about() {
    const R = this.result, L = [], a = R.answers || [], N = R.notes || [], q = k => N.find(n => n.k === k); const own = a.filter(x => x.say).sort((x, y) => weight(y, this.fear.name) - weight(x, this.fear.name))[0]; if (own) L.push(`${own.short}: “${own.say}.”`); const c = q('changed'), s = N.filter(n => n.k === 'slow').sort((x, y) => y.secs - x.secs)[0], b = q('back');
    if (c) L.push(`${c.short}: nearly said “${c.from}.”`); if (s) L.push(`${s.short}: ${Math.round(s.secs)} seconds to answer.`); if (b) L.push(`Looked behind you ${b.n === 1 ? 'once' : b.n === 2 ? 'twice' : b.n + ' times'}.`); else if (q('never')) L.push('Never looked behind you.'); if (q('still')) L.push('The lamp went out. You sat still.'); if (q('window')) L.push('Looked out of the window.'); if (q('air')) L.push(`Held your breath for ${Math.round(q('air').secs)} seconds.`); return L;
  }

  // ---------- the lift ----------
  // You go home. The doors close, it goes down for as long as it should, and opens on the seventh floor
  callLift() {
    const how = this.haunt.draw.lift, L = this.W.doors.lift1; this.ride = { s: 'called', t: 0 }; ['3', '4', '5', '6', '7'].forEach((f, i) => this.at(0.6 + i * 0.95, () => L.show?.(f))); this.sound('beep_soft', { gain: 0.6 }); this.at(1.4, () => this.sound('lift_groan', { pos: V(21.15, 1.5, 19.6), gain: 1 })); let t = 4.6;
    if (how === 'inside') { this.at(4.4, () => { this.mark('home: a knock from inside'); for (let i = 0; i < 3; i++) this.at(i * 0.6, () => this.sound('doctor_knock', { pos: V(21.15, 1.2, 19.2), gain: 1.2, rate: 0.8 })); }); t = 8; }
    this.at(t, () => this.sound('lift_ding', { pos: V(21.15, 2, 19), gain: 1 })); this.at(t + 0.6, () => { this.liftDoor(1); this.ride.s = 'open'; this.goal('Go home.', 'The lift is open. Step in.'); }); }
  liftDoor(k, id = 'lift1') { const d = this.W.doors[id]; this.sound('lift_doors', { pos: V(d.x, 1.2, d.z), gain: 1 }); d.set(k, 0.75); d.light?.(1); if (!k) this.at(2.6, () => { if (!this.ride) d.light?.(0); }); const b = k ? this.G.beams.claim('lift') : null; if (b) b.aim([d.x, 2.35, 20.05], [d.x, 0, 19.75], { angle: 1.15, power: 11, distance: 6, decay: 1.6, color: 0xf2f4e6, penumbra: 0.9 }).set(1, 7); else if (!k && !(this.ride?.s === 'down')) this.at(1.3, () => this.G.beams.free('lift')); }
  riding(dt) {
    const R = this.ride, p = this.p, { G } = this; if (!R) return; R.t += dt; if (p.pos.z > 19.1) { p.pos.x = clamp(p.pos.x, 20.88, 21.42); p.pos.z = Math.min(p.pos.z, 20.2); }
    if (R.s === 'open' && p.pos.z > 19.42) { R.s = 'down'; R.t = 0; this.goal(''); const J = this.haunt.draw.late, at = (s, fn) => this.at(s + J, fn); this.haunt.down(J); this.at(0.9, () => this.liftDoor(0)); this.at(3, () => { this.sound('lift_groan', { gain: 0.9 }); this.p.kick(0.012, 0, 0.004); }); this.at(6.2, () => { const b = G.beams.claim('lift'); if (b) b.flicker = 0.9; });
      // all the lamps of the building, and the one in here
      at(8.2, () => { this.sound('breaker', { gain: 1.2 }); this.W.doors.lift1.light?.(0); const b = G.beams.claim('lift'); if (b) { b.flicker = 0; b.set(0, 40); } G.beams.free('lift'); p.kick(0.05, 0.01, 0.02); G.fx.shake = 0.5; G.audio.hush(4); for (const z in this.zones) this.burn(z, false, true); this.setPower(1, true); this.post(); this.clock += HM(0, 3, 12); });
      at(10.2, () => { this.goal('', ''); if (!p.torchOn) G.ui.goal(key('F') + 'torch'); }); at(12.6, () => { this.sound('lift_groan', { gain: 0.7, rate: 0.85 }); p.kick(0.01, 0, 0); }); at(14.6, () => this.sound('lift_ding', { gain: 0.9 })); at(15.4, () => { this.W.doors.lift1.set(1, 0.6); this.sound('lift_doors', { gain: 1 }); this.haunt.opens(); this.phaseT = 0; }); at(16.5, () => { if (!p.torchOn) { p.torchOn = true; this.sound('torch_click', { gain: 0.5 }); } this.step = 'fetch'; R.s = 'back'; this.mark('lift again'); this.anyHunt = false; this.liftT = G.t; this.goal('The same floor.'); this.meet(); this.at(5, () => { this.errand(); this.keep('floor'); }); }); }
    if (R.s === 'back' && p.pos.z < 18.4) { this.ride = null; this.at(1.5, () => { this.sound('lift_doors', { pos: V(21.15, 1.2, 19), gain: 1 }); this.W.doors.lift1.set(0, 0.6); }); }
  }
  // You come back with the last thing, and the interview room is taken. A light, a low voice, a locked door. You wait your turn in the passage. Then it opens, and there is nobody in there
  occupied(dt) {
    const O = this.occ, d = this.W.doors.hr, q = V(19.3, 1.2, 2.2); if (!O || this.mute && O.s === 'set') return; O.t += dt; const near = this.far(d) < 2.6 && this.p.pos.z > 5.1;
    if (O.s === 'set') { if (this.far(d) > 5 && !this.sees(d.x, 1.2, d.z, 0.4)) { d.set(0, 99); d.locked = true; O.s = 'taken'; if (!this.owned()) this.keepLit = 'hr'; this.wake('hr', true); O.voice = this.sound('eyes_murmur', { pos: q, gain: 0.9 }); O.again = 0; } }
    else if (O.s === 'taken') { if ((O.again += dt) > 9 && !near) { O.again = 0; O.voice = this.sound('eyes_murmur', { pos: q, gain: 0.9 }); } this.zones.hr.t = this.G.t; if (near && (O.near = (O.near || 0) + dt) > 0.6) { O.s = 'wait'; O.t = 0; this.goal('Wait your turn.', 'The interview room is taken. The door will open.'); O.voice?.stop?.(); this.mark('the room is taken'); this.haunt.door(); } }
    else if (O.s === 'wait') { this.zones.hr.t = this.G.t; if (O.t > 8 && !O.c) { O.c = 1; this.sound('chair_roll', { pos: q, gain: 1 }); } if (O.t > (MEM.deaths || this.fear.name === 'dark' ? 9.5 : 13)) { O.s = 'open'; this.occ = null; this.keepLit = null; this.errand(); d.locked = false; d.leave = this.G.t + 2.4; d.set(1, 0.45); this.sound('door_office_open', { pos: V(d.x, 1, d.z), gain: 1.2, rate: 0.85 }); this.mark('called in'); if (this.hunted && this.H.met && this.H.t > 9) this.stepPace(); } }
  }
  liftComes() { if (this.ride) return false; const q = V(23.55, 2, 19); this.W.doors.lift2.show?.('7'); this.sound('lift_ding', { pos: q, gain: 1.3 }); this.at(0.8, () => this.liftDoor(1, 'lift2')); this.at(9, () => { this.liftDoor(0, 'lift2'); }); this.at(11.5, () => this.sound('lift_groan', { pos: q, gain: 0.9 })); }

  // ---------- quiet and danger ----------
  // on: a hunt that has only just begun does not end because something was picked up. And none ends before it has been met: seen, or near once (H.met).
  // A turn is a list: ['quiet', secs], ['omen', how strong], ['hunt', pressure, secs at most]. When it is through, the phase's own turn begins again, a little worse
  plan(rest = 0) {
    const n = this.returned, B = { 0: [['quiet', 5], ['omen', 0.5], ['quiet', 8], ['hunt', 0.26, 32], ['quiet', 17], ['omen', 0.6]], 1: [['quiet', 7], ['omen', 0.6], ['quiet', 9], ['hunt', 0.32, 34], ['quiet', 19], ['omen', 0.6]], 2: [['quiet', 6], ['omen', 0.8], ['quiet', 7], ['hunt', 0.5, 42], ['quiet', 17], ['omen', 0.8]], 3: [['quiet', 12], ['hunt', 0.75, 70], ['quiet', 14], ['omen', 0.9]] }[n];
    if (n === 2 && this.lax && !rest) B.splice(0, 2);      // it has hardly been about yet, and the long silence is still to come
    this.turn([['quiet', B[0][1] + rest], ...B.slice(1)]);
  }
  turn(list, on) {
    // the night's own dice: no pause is as long as last time, and what comes sometimes keeps you waiting
    if (list.length > 1) { list = list.map(([k, x, ...m]) => (k === 'quiet' ? [k, x * rnd(0.75, 1.35)] : [k, x, ...m])); const i = list.findIndex(q => q[0] === 'hunt'); if (i > 0 && list[i - 1][0] === 'quiet' && this.returned && Math.random() < 0.3) list.splice(i, 0, ['omen', 0.7], ['quiet', rnd(6, 12)]); }
    const h = this.H; const go = this.hunted && (!h.met || on && h.t < 16); if (go) list = [['hunt', h.now[1], h.met ? 18 : 30], ['quiet', 9], ...list.slice(1)]; this.H = { list, i: -1, t: 0, now: null, round: 0 }; this.stepPace(); if (go) this.H.met = h.met; }
  // somebody of whom something is to be seen. And who is not to be seen when the silence comes is not there at all until it is over
  shows(f) { const q = f?.pos; return !!q && f.group.visible && !f.unseen && this.far(q) < 13 && f.seen(q.x, clamp(f.head?.y || 1.2, 0.3, 2.4), q.z) > 0; }
  away(f) { if (f.group.visible && ['call', 'dark', 'doctor', 'double', 'hound', 'hush'].includes(f.name)) { f.group.visible = false; (this.gone ||= new Set()).add(f); } }
  // how long it has hunted since the last thing was given back, and whether that is enough. Then what was to be a hunt is only a sign
  get spent() { const n = this.returned; return this.sp?.n === n ? this.sp : (this.sp = { n, t: 0, more: 0 }); }
  get tired() { return this.spent.t >= SHARE[this.returned] - 6 || MEM.hunted >= MOST; }
  // the one who does everything right gets away from it soon, every time. Then it comes again sooner
  get lax() { return !this.first && this.returned < 4 && MEM.hunted < NEED[this.returned] && MEM.hunts <= Math.min(4, this.returned + 2); }
  // Not yet: a lamp has died just now, the first sign after the long silence has not been given its time, or it would be the same pause as before
  ready(H) {
    const t = this.G.t, g = t - MEM.lastT; if (t - MEM.tubeT < 20 && t >= MEM.tubeT) return false;
    if (this.sly) { if (this.sly === 1) { this.sly = t; if (!this.fear.omen(0.3)) this.sound('step_other', { pos: this.back(9), gain: 0.4 }); this.log.push([+(t - this.stats.t0).toFixed(1), 'quietest sign']); return false; } if (t - this.sly < 5.5) return false; }
    return !(MEM.lastT > 0 && MEM.gaps.some(q => Math.abs(q - g) < 2.5) && H.t < 60);
  }
  get hunted() { return this.H?.now?.[0] === 'hunt' && this.fear.state === 'hunt'; }
  stepPace() { const H = this.H; H.i++; H.t = 0; H.gone = 0; H.warned = H.dimmed = H.long = false; H.ht = 0; if (H.now?.[0] === 'hunt') { this.sly = 0; } H.both = this.returned > 2 && Math.random() < 0.3; H.met = 0; if (H.i >= H.list.length) { H.i = 0; H.round++; } H.now = H.list[H.i]; if (H.now[0] === 'hunt' && this.tired) { if (H.now[3] && !this.spent.more) this.spent.more = 1; else H.now = ['omen', 0.9]; } else if (H.now[0] === 'quiet' && H.list[H.i - 1]?.[0] === 'hunt') H.now = [H.now[0], H.now[1] * (1 + 0.6 * Math.min(1, MEM.hunted / 150))];      // and the longer it has been at it tonight, the longer it rests
    const [k, x] = H.now, f = this.fear; if (k === 'hunt') { this.anyHunt = true; H.again = 0; const g = this.G.t - MEM.lastT; if (MEM.lastT > 0 && g > 3.6) MEM.gaps.push(g); const L = this.haunt.draw.lens || [], left = MOST + 8 - MEM.hunted; if (!(MEM.lastT > 0 && g < 3.6)) MEM.hunts++; H.want = Math.max(12, Math.min(L[(MEM.hunts - 1) % L.length] || 20, left)); H.p = clamp(x * this.mercy + H.round * 0.08, 0.1, 1); f.hunt(H.p); this.mark(`hunt ${H.p.toFixed(2)}`); } else { if (f.state === 'hunt') { f.calm(); this.mark('calm'); } this.undim(); if (this.returned > 2 && H.i > 0 && H.list[H.i - 1][0] === 'hunt') { this.past = true; if (this.due) { this.due = 0; this.at(1.5, () => this.free()); } } } }
  // Nobody stands before a wall for long. Once it has been met, or after twenty seconds, the door is there, and then the thing is still about: you have to get to it
  // Last thing before a picture: one light that is nowhere (not a number) makes all of it white, so such a one goes out for that frame
  sane() {
    const W = this.W, ok = v => Number.isFinite(v.x + v.y + v.z); for (const l of this.bulbs ||= [W.lampLight, W.tvLight, ...this.G.beams.list.map(b => b.light)]) { if (!Number.isFinite(l.intensity)) l.intensity = 0; if (!ok(l.position)) { l.position.set(0, -9, 0); l.intensity = 0; } if (l.target && !ok(l.target.position)) { l.target.position.set(0, -10, 0); l.intensity = 0; } }
  }
  // nobody waits before it for longer than a quarter of a minute, not even in the long silence
  wall(dt) {
    if (!this.due || this.dead) { this.stood = 0; return; } const L = this.W.lastDoor; if (Math.hypot(L.x - this.p.pos.x, L.z - this.p.pos.z) < 5) this.stood = (this.stood || 0) + dt; if (this.stood > 15 && !this.hunted) { this.stood = this.due = 0; this.past = true; this.openLast(); this.mark('the door by the lifts'); return; } if (this.mute) return;
    this.due += dt; const H = this.H; if (this.due > 19 || this.hunted && H.met && H.t > H.met + 3 && this.due > 8) { this.due = 0; this.past = true; this.openLast(); this.mark('the door by the lifts'); }
  }
  pace(dt) {
    if (!this.mute && this.gone) { for (const f of this.gone) f.group.visible = true; this.gone = null; }
    if (this.mute) { this.second.hold = true; if (this.fear.state === 'hunt') this.fear.calm(); return; }
    const H = this.H, f = this.fear; { const two = this.second, n = H?.list[H.i + 1], soon = H?.now?.[0] === 'quiet' && n?.[0] === 'hunt' && H.now[1] * (2 - this.mercy) - H.t < 10; two.clash = clash(f?.name, two.name); two.hold = !!f && !f.facing && !!two.guest && (f.state === 'hunt' || soon) && (two.clash || !H?.both); } if (!H || !f?.active || f.facing || this.dead) return; const safe = this.here('hr') && this.returned < 3 && f.name !== 'none', [k, x] = H.now, max = H.want; H.t += dt * (k !== 'hunt' && !this.sly && this.lax ? 1.5 : 1); if (f.state === 'hunt') MEM.lastT = this.G.t;
    // the first hunt of the night does not wait for errands: half a minute after the lift, whatever has been carried where, it is on its way
    if (!this.anyHunt && k !== 'hunt' && !H.pushed && this.step !== 'wait' && this.liftT !== null && this.G.t - this.liftT > 30) { const h = H.list.slice(H.i).find(q => q[0] === 'hunt') || ['hunt', 0.32, 34]; this.H = { list: [['quiet', 4.5 / (2 - this.mercy)], h, ['quiet', 17], ['omen', 0.6]], i: -1, t: 0, now: null, round: 0, pushed: true }; this.stepPace(); return; }
    if (k === 'quiet') { const ends = x * (2 - this.mercy), next = H.list[H.i + 1]; if (next?.[0] === 'hunt' && !this.haunt.busy && !this.tired) { if (this.returned > 1 && H.t > ends - 7 && !H.warned && !this.sly && this.ready(H)) { H.warned = true; if (this.haunt.warn(7)) H.t = ends - 7; } if (H.t > ends - 3.5 && !H.dimmed && !safe && !this.haunt.back && !this.sly && MEM.dims < 3 && MEM.hunts % 2 === 0 && this.ready(H)) { H.dimmed = true; MEM.dims++; if (this.dim(this.p.pos, 9.5)) this.mark('the lamps go'); } } const f0 = next?.[0] === 'hunt' && f.group.visible && this.far(f.pos) < 4.2 && H.t < ends + 15; if (H.t > ends && !f0 && (H.pushed || !(safe && H.t < x + 14) && !(this.haunt.busy && H.t < ends + 30)) && (next?.[0] !== 'hunt' || this.tired || this.ready(H))) this.stepPace(); }
    else if (k === 'omen') { if ((H.ask = (H.ask || 0) - dt) <= 0) { H.ask = 1.2; if (f.omen(x)) { this.mark('omen'); this.beatT = Math.max(this.beatT, 9); this.stepPace(); } } if (H.t > (this.lax ? 6 : 14)) this.stepPace(); }
    // it is not over because it let go too soon: it comes back until it has had its time
    else { if (f.state === 'hunt') { H.ht += dt; this.spent.t += dt; MEM.hunted += dt; } if (f.act?.kind === 'called' && f.name === 'doctor' && H.met) { if ((H.call = (H.call || 0) + dt) < 7) return; } else H.call = 0; /* it has rung for you: no clock takes that back */ if (H.met && this.tired && !this.owe && H.t > Math.max(12, H.met + 6)) return this.stepPace(); if (f.state !== 'hunt') H.gone += dt; else H.gone = 0; if (!H.met && f.state === 'hunt' && this.met(f)) { this.mark('met'); H.met = H.t; } if (this.owe && (H.met && H.t > Math.max(H.met + 3, H.owed + 2.5, Math.min(18, max * 0.7)) || H.t > H.owed + 22 || H.gone > 6)) { const go = this.owe; this.stepPace(); go(); return; } if (this.owe) { if (!H.met && H.t > H.owed + 7) this.tries(H); return; } if (H.gone > 2.2 && H.ht < max * 0.9 && H.t < max * 2 && H.again < 4) { H.again++; H.gone = 0; H.now = [...H.now]; f.hunt(H.p); return; } if (H.gone > 3 || H.t > max * 2 + 18 || H.met && (safe && H.t > Math.max(max * 0.8, H.met + 2) || H.ht > max)) { this.stepPace(); } else if (H.t > 14 && !H.met && (H.near = (H.near || 0) + dt) > 5) { H.near = 0; H.p = Math.min(0.9, H.p + 0.12); f.hunt(H.p); } else if (H.t > 14 && (H.more = (H.more || 0) + dt) > 6) { H.more = 0; H.p = Math.min(1, H.p + 0.04 * this.mercy); f.hunt(H.p); } }
  }
  // seen, or near. Of the one that calls it is enough to have been called
  met(f) { if (f.name === 'call' && f.call && this.H.t > 4) return true; const q = f.pos, d = this.far(q); return f.group.visible && Number.isFinite(d) && (d < 4.2 || d < 13 && f.seen(q.x, clamp(f.head?.y || 1.2, 0.3, 2.4), q.z) > 0.2); }
  // you stand at the tray and it has not found you: it has found the door. That is a meeting as well, and then it goes
  tries(H) { const d = this.W.doors.hr, q = V(d.x, 1, d.z); H.met = H.t; if (!this.here('hr')) return; this.mark('met at the door'); this.sound('door_handle', { pos: q, gain: 1.2 }); this.at(1.4, () => this.sound('door_handle', { pos: q, gain: 1.4, rate: 0.9 })); if (d.twist && d.k < 0.05) for (const t0 of [0, 1.4]) for (let i = 0; i <= 16; i++) this.at(t0 + i / 30, () => d.twist(Math.sin(i / 16 * Math.PI))); this.dim(q, 5, 0.2); }
  // The first meeting of the night comes before any rule can be read, and it is harmless: it shows itself for some seconds and is gone. It has not been started yet, so somebody has to keep it moving
  meet() { this.first = { t: 0, on: 0, try: 0 }; this.fear.reset(); }
  meeting(dt, t) {
    const F = this.first, f = this.fear; F.t += dt; if (!F.on && F.t > (f.meetAt ?? 1.2) && this.p.pos.z < 18.2 && (F.try -= dt) < 0) { F.try = 0.4; let ok = false; try { ok = f.cameo(0.8); } catch (e) { console.warn('cameo', f.name, e); } if (ok) { F.on = F.t; this.mark('first meeting'); this.dim(this.p.pos, 7, 0.35); } }
    if (F.on && !f.active && f.group.visible) f.update(dt, t, this.G); const age = F.on ? F.t - F.on : 0; if (F.on ? age < 10 && (age < 4 || f.group.visible || f.active) : F.t < 15) return;
    this.first = null; this.haunt.opened(); f.reset(); f.start(); this.undim(); if (!F.on) { f.omen(1); this.mark('no place to meet'); } if (!this.H) this.plan(); else if (this.H.now[0] === 'quiet') this.H.t += 6;
  }
  get calmNow() { const H = this.H; return !!H && !this.mute && H.now[0] === 'quiet' && H.t > 2.5 && H.now[1] - H.t > 2.5 && this.fear.state !== 'hunt'; }
  // the second fear looks in for a few seconds. It has never been started, so somebody has to keep it moving until it has gone
  guest(wait) { if (this.hadGuest || !this.second) return; this.hadGuest = true; let n = 0; const go = () => { if (this.dead) return; let ok = false; try { ok = this.second.cameo(0.6); } catch (e) { console.warn('cameo', this.second.name, e); } if (ok) { this.mark('cameo ' + this.second.name); this.guestT = 14; this.beatT = 18; } else if (n++ < 12) this.at(1, go); }; this.at(wait, go); }

  // ---------- small wrong things ----------
  beats(dt) {
    if (this.dead || this.haunt.busy || !['floor', 's1', 's2', 's3'].includes(this.G.phase) || this.step === 'home' || this.ride) return; this.beatT -= dt; if (this.beatT > 0 || !this.calmNow) return; this.beatT = 2; const seen = store.get('seen', []), L = DECK.filter(b => !this.used.has(b.id) && this.haunt.hand.beats.includes(b.id) && b.in.includes(this.G.phase) && b.when(this)); if (!L.length) return; const fresh = L.filter(b => !seen.includes(b.id)), b = pick(fresh.length ? fresh : L);
    if (b.go(this) === false) return; this.used.add(b.id); this.haunt.shown(b.id); this.mark('beat ' + b.id); this.beatT = rnd(15, 24); store.set('seen', [...(fresh.length ? seen : []), b.id].slice(-DECK.length));
  }
  // Twenty seconds without anything, and one small thing says that the floor is not empty: from somewhere you are not looking, never the same twice until all have been. While it hunts, only the lamp nearest to it speaks, and that is true
  signs() {
    if (this.dead || this.mute || this.first || this.ride || this.step === 'home' || !['floor', 's1', 's2', 's3'].includes(this.G.phase) || this.fear?.facing || this.fear?.state === 'grab' || this.G.t - this.eventT < (this.signT ||= rnd(16, 21))) return;
    if (this.hunted && this.fear.group.visible && !this.owned()) { const f = this.fear.pos, l = this.W.lamps.filter(q => q.zone !== 'exit').reduce((a, b) => (Math.hypot(b.x - f.x, b.z - f.z) < Math.hypot(a.x - f.x, a.z - f.z) ? b : a)); this.signT = 0; const n = MEM.tubes; this.sound('panel_die', { pos: V(l.x, l.y, l.z), gain: 0.7 }); this.mark('small lamp'); if (MEM.tubes > n && !this.calm && l.n !== this.keepOn) { const g = l.goal, fl = l.flicker; this.W.light(l.n, Math.max(g, 0.35), { rate: 12, flicker: 0.86 }); this.at(2.6, () => { if (!this.owned()) this.W.light(l.n, l.out || l.lost ? 0 : g, { rate: 20, flicker: l.out ? 0 : fl }); }); } return; }
    const S = this.small ||= new Set(), L = SMALL.filter(q => !S.has(q[0]) && q[1](this)); if (!L.length) { if (S.size) S.clear(); return; } const q = pick(L); S.add(q[0]); this.signT = 0; q[2](this); this.mark('small ' + q[0]);
  }
  ring() { this.phone = 24; const own = this.W.phones?.find(p => p.n === P.MINE); if (own) { own.ring(24); this.ringing = own; return; } const q = V(this.desk.x + 0.3, 0.8, this.desk.z - 0.5); const go = () => { if (this.phone > 0 && !this.dead) { this.ringing = this.sound('phone_ring', { pos: q, gain: 1.3 }); this.at(3.4, go); } }; go(); }
  pickUp() { this.phone = 0; this.ringing?.stop?.(); this.sound('phone_pick', { gain: 0.9 }); const a = this.result.answers.filter(x => x.say), one = pick(a); this.G.audio.hush(7); this.at(1.8, () => this.say(`“${esc(one.say)}.”`, 3)); this.at(1.8, () => this.G.audio.near('o_line', { gain: 0.8, side: 1 })); this.at(5, () => this.say('It is your own voice.', 2.6)); this.mark('answered the phone'); }
  // your screen, in the dark, with one more question
  ask() { const q = { s1: ['Question 11.', 'Where are you going?'], s2: ['Question 12.', 'Who is behind you?'], s3: ['We are nearly done.'] }[this.G.phase] || ['Are you still here?'], I = this.talk; if (this.W.tvLight.intensity > 0.01) return false; I.show(q); I.wall = 26; this.sound('beep_soft', { pos: V(P.SCREEN.x, 1, P.SCREEN.z), gain: 1.6 }); }
  glass(dt) { const I = this.talk; if (!(I.wall > 0) || I.on) return; I.wall -= dt; I.T += dt; if (I.typed < I.full) { I.typed = Math.min(I.full, I.typed + dt * 9); I.dirty = true; } if (I.dirty) I.paint(); I.light(I.wall > 0.1 ? 0.9 : 0); if (I.wall <= 0) { I.wall = 0; I.black(); this.sound('beep_soft', { pos: V(P.SCREEN.x, 1, P.SCREEN.z), gain: 0.8, rate: 0.7 }); } }
  chairBehind(a, b) { const l = (this.W.chairs || []).filter(c => c.kind === 'task' && !c.hidden && c.n !== P.MINE && this.far(c) > a && this.far(c) < b && !this.sees(c.x, 0.8, c.z, 0.35)); return l.length ? pick(l) : null; }
  faceMe(c) { return Math.atan2(this.p.pos.x - c.x, this.p.pos.z - c.z); }
  // from the second thing on the chairs you are not looking at turn to you, one at a time. Nobody says a word about it
  chairs(dt) { if (this.returned < 2 || this.mute || !this.here('office', 'passage') || (this.chairT = (this.chairT || 0) - dt) > 0) return; this.chairT = 1.3; const c = this.chairBehind(2.6, 14); if (c) c.move(c.x, c.z, this.faceMe(c)); }
  screens() {
    const a = this.result.answers.filter(q => q.say), q = pick(a.length ? a : [{ short: 'Your seat', say: 'No answer' }]), c = this.castPic, g = c.getContext('2d'), w = c.width, h = c.height; g.fillStyle = '#cdd6d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b3438'; g.fillRect(0, 0, w, 30); g.font = '600 17px "Helvetica Neue",Arial'; g.fillStyle = '#dfe6e6'; g.fillText(q.short, 14, 21); g.fillStyle = '#15191b'; let n = 44; do g.font = `600 ${n}px "Helvetica Neue",Arial`; while (g.measureText(q.say).width > w - 32 && --n > 16); g.fillText(q.say, 16, h / 2 + 24); this.castTex.needsUpdate = true;
    const l = this.W.monitors.filter(m => m && m.n < 24 && m.n !== P.MINE).sort((x, y) => Math.hypot(y.x - this.desk.x, y.z - this.desk.z) - Math.hypot(x.x - this.desk.x, x.z - this.desk.z)), end = l.length * 0.3 + 4.5; this.lit = l;
    l.forEach((m, i) => { this.at(i * 0.3, () => { m.show(this.castTex); m.on(0.85); this.sound('beep_soft', { pos: V(m.x, m.y, m.z), gain: 0.22, rate: 0.8 + i * 0.012 }); }); this.at(end + i * 0.05, () => { m.show(null); m.on(0); }); });
    if (this.W.tvLight.intensity < 0.01) this.at(l.length * 0.3 + 0.5, () => { this.talk.show([q.say + '.']); this.talk.wall = end - l.length * 0.3 + 5; });
  }
  // the printer has your answers. Somebody has put the page up in the corridor by the time you come
  print() { const c = this.W.copier; this.sheet.write('ANSWERS, PAGE 2', [], { small: this.result.answers.slice(0, 9).map(a => `${a.short}: ${a.say}`), foot: 'Copies: all staff' }); if (c?.print) c.print(this.sheet.t, 2.6); else for (let i = 0; i < 9; i++) this.at(i * 0.62, () => this.sound('print_line', { pos: V(16.2, 0.9, 7.3), gain: 1.1 })); const A = this.about(), l = pick(A.slice(1).length ? A.slice(1) : A); this.at(11, () => { if (this.sees(18.2, 1.5, 11.6, 0.4)) return; this.sheet.show(true, esc(l), 4); this.sound('paper', { pos: this.sheet.at, gain: 0.8 }); }); }
  walker() {
    const z0 = P.zoneAt(this.p.pos.x, this.p.pos.z), W = { nw: ['lobby', 'corrL', 'corrE', 'se'], ne: ['kitchen', 'corrW', 'sw', 'nw'], sw: ['lobby', 'corrL', 'corrE', 'se'], se: ['kitchen', 'corrW', 'sw'], corrW: ['lobby', 'corrL', 'corrE'], corrE: ['kitchen', 'corrW'], corrL: ['kitchen', 'corrW', 'corrE'], passage: ['corrW', 'sw', 'nw', 'ne'] }[z0], ok = W?.filter(z => this.works(z) && !this.zones[z].on); if (!ok || ok.length < 2) return false;
    ok.forEach((z, i) => this.at(i * 2.3, () => { this.wake(z); if (i) this.at(1.6, () => { if (this.zones[ok[i - 1]].on) this.sleepZone(ok[i - 1]); }); })); }
  // at the far end of the corridor, under the one lamp, somebody with their back to you. The lamp goes out; when it comes on again there is only the lamp
  standing() {
    const x = this.p.pos.x > 13 ? 2.6 : 22.4, z = x < 13 ? 'corrW' : 'corrL', l = this.W.lamps.filter(q => q.zone === z).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]; if (this.sees(x, 1.6, 12.5, 0.3)) return false; const m = this.man; m.position.set(l.x + (x < 13 ? -0.3 : 0.3), 0, 12.3); m.rotation.y = x < 13 ? -Math.PI / 2 : Math.PI / 2; m.visible = true; let seen = 0, T = 0; const on = k => this.W.light(l.n, k, { rate: k ? 14 : 40 }); on(1); this.sound('panel_on', { pos: V(l.x, l.y, l.z), gain: 1 });
    const tick = () => { T += 0.1; const s = this.sees(m.position.x, 1.6, 12.3, 0.8); if (s) seen += 0.1; if (seen > 1.6 || this.far(m.position) < 7.5 || T > 14) { on(0); this.sound('panel_off', { pos: V(l.x, l.y, l.z), gain: 1 }); this.at(0.35, () => { m.visible = false; }); if (seen > 0.5) { this.mark('somebody was seen'); this.at(1.7, () => { on(1); this.sound('panel_on', { pos: V(l.x, l.y, l.z), gain: 0.8 }); this.zones[z].on = true; this.zones[z].t = this.G.t; }); } } else this.at(0.1, tick); }; tick();
  }

  // ---------- the door that was never there ----------
  openLast(now) { const d = this.W.lastDoor; if (!d.goal || now) { d.hide(false); d.locked = false; if (now) d.set(1, 99); else { this.at(2.1, () => { if (this.step === 'leave') this.errand(); }); this.at(0.4, () => this.sound('lift_ding', { pos: V(22, 2, 18.5), gain: 1.2 })); this.at(2, () => { d.set(1, 0.35); this.sound('door_office_open', { pos: V(d.x, 1, d.z), gain: 1.6, rate: 0.8 }); }); } } this.W.light('exit', 0, { rate: 99 }); this.W.light(P.LAMPS.find(l => l.zone === 'exit').n, 0.7, { rate: 3, flicker: 0.2 }); }
  enterExit(now) {
    const d = this.W.lastDoor; this.phase('exit'); this.keep('exit'); this.step = 'face'; this.fear.calm(); this.H = null; this.goal(''); d.set(0, now ? 99 : 1.1); d.locked = true; if (!now) this.sound('door_office_close', { pos: V(d.x, 1, d.z), gain: 1.4 }); this.exitT = 0; for (const l of this.W.lamps) l.mine = 0; if (this.end) this.tube(); this.at(now ? 0.3 : 1.6, () => { this.mixed = 0; this.second.second(0); this.blend.set(0.5); this.fear.face(); this.mark('face'); if (!this.told) this.goal('Get to the far door.', 'Something is in the way.'); }); }
  lastCorridor(dt) {
    const f = this.fear, o = this.W.doors.out, p = this.p; this.exitT += dt; this.behind(); if (this.step === 'face' && f.facing && f.faced >= 1) { this.step = 'go'; this.mark('faced'); o.locked = false; this.G.audio.hush(2.4); this.at(2.4, () => { o.set(1, 0.5); this.sound('door_office_open', { pos: V(o.x, 1, o.z), gain: 1.4 }); this.goal('Go home.', 'The door is open.'); }); }
    if (this.step === 'face' && this.exitT > (MEM.deaths ? 6 : 16) && !this.told) { this.told = true; this.goal(f.info.face, this.words.hint); }
    if (this.step === 'go' && o.k > 0.5 && p.pos.x > 41.3) this.leave();
  }
  // Out. And then it is 21:41, the lamps are on, and you are sitting at your desk
  leave() {
    const { G } = this, W = this.W, p = this.p; if (this.won) return; this.won = true; this.phase('out'); this.goal(''); G.ui.prompt(''); this.length = G.t - this.stats.t0; p.frozen = true; G.fx.fade = 1; this.fadeTo = 1; G.audio.hush(3.2); store.set('night', null); store.set('faced', [...new Set([...store.get('faced', []), this.fear.name])]); this.sound('door_office_close', { gain: 0.8 });
    this.at(1.6, () => { this.fear.reset(); this.second.reset(); this.blend.reset(); G.beams.free('lift'); for (const d of Object.values(W.doors)) d.set(0, 99); W.lastDoor.hide(true); W.resetProps?.(); this.talk.turn14(2); for (const l of W.lamps) l.lost = l.weak = l.out = false; this.guide = null; this.tone(true); W.light('all', 1, { rate: 99 }); for (const z of ['exit', 'boss', 'archive', 'server', 'toilets', 'kitchen', 'lobby']) W.light(z, 0, { rate: 99 }); p.hasTorch = p.torchOn = false; p.stance = 'stand'; p.teleport({ ...P.START, yaw: 0 }); p.pitch = p.look.pitch = -0.13; this.clock = HM(21, 41, 7); this.epilogue = 1; const I = this.talk; I.wall = 0; I.lean = 1; I.show(['Thank you.', 'That took one minute.']); G.pipe.cut?.(); for (const n of ['o_dread', 'o_fear']) G.audio.set(n, 0); G.audio.set('o_room', 0.7); G.audio.follow?.(false); G.audio.power?.(1); G.audio.alive?.(1.5); });
    this.at(3.4, () => { this.fadeTo = 0; this.fadeRate = 0.9; }); this.at(9.5, () => this.talk.show(['Somebody else will', 'sit here on Monday.'])); this.at(14.6, () => { W.light('all', 0, { rate: 24 }); this.sound('panel_off', { gain: 1 }); this.sound('panel_off', { pos: V(4, 2.5, 8), gain: 1 }); }); this.at(16.6, () => { this.fadeTo = 1; this.fadeRate = 30; this.talk.light(0); this.sound('panel_off', { gain: 0.8 }); }); this.at(18, () => this.card(true));
  }
  // ---------- the end ----------
  die(f) {
    if (this.dead || this.won || this.step === 'go') return; const { G } = this; this.dead = 'grab'; MEM.caught++; this.mark('caught by ' + f?.name); this.queue = []; this.p.frozen = true; this.phone = 0; this.ringing?.stop?.(); G.ui.prompt(''); G.ui.say('', 0); this.goal(''); G.ui.kit('');
    // The tape does not end the same way twice running: it tears, or it is cut while the sound goes on without a picture, or the picture stands still and there is no sound at all. Calm mode always has the first, as weak as it was
    const end = MEM.end = G.settings.calm ? 'static' : pick(ENDS.filter(e => e !== MEM.end)), black = () => { G.fx.fade = this.fadeTo = 1; this.fadeRate = 99; }; this.log.push([+(G.t - this.stats.t0).toFixed(1), 'ends: ' + end]);
    if (end === 'static') { this.at(1.72, () => { this.torn = G.settings.calm ? 0.2 : 1; this.sound('static', { gain: 0.6 }); }); this.at(2, black); this.at(2.8, () => this.card(false)); }
    if (end === 'cut') { this.at(1.66, black); this.at(3, () => this.card(false)); }
    if (end === 'still') { this.at(1.6, () => { G.audio.suspend?.(); G.pipe.render = () => {}; }); this.at(2.75, () => { delete G.pipe.render; black(); }); this.at(2.8, () => this.card(false)); }
  }
  stamp() { const s = Math.floor(this.clock) % 86400, p = n => String(n).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; }
  card(win) {
    const { G } = this, w = this.words, i = this.fear.info, el = document.getElementById('etext'); if (el) el.style.whiteSpace = 'pre-line'; G.audio.suspend?.();
    if (win) { const two = pairOf(this.fear.name, this.second.name), m = Math.max(1, Math.round(this.length / 60)); return G.ui.end({ win: true, time: `Recording ends ${this.stamp()}. Length ${m} minute${m > 1 ? 's' : ''}.`, head: w.head, text: [...this.about().slice(0, 2), w.know, '', ...(i.faced ? [i.faced] : []), ...(two ? [`Summary: ${two.title}. ${two.line}`] : []), TRAITS[this.second.name]?.line || '', w.end].join('\n') }); }
    // a fear may have several things to say about it (caught.text as a list). None is said twice in a night
    const fresh = L => { const l = [L].flat().filter(x => x && !MEM.said.has(x)), x = l.length ? pick(l) : ''; if (x) MEM.said.add(x); return x; };
    const last = G.phase === 'exit';                            // in there the rule is the other way round, so what the fear says about being caught does not fit: `You stood still`, to somebody who walked
    G.ui.end({ win: false, time: `Recording ends ${this.stamp()}`, head: last ? 'Almost out' : i.caught.head && i.caught.head !== 'Caught' ? i.caught.head : 'Not returned', text: [fresh(last ? EXIT : i.caught.text) || fresh(AGAIN), !this.teach((last ? 'face:' : 'rule:') + this.fear.name) ? '' : last ? i.face : i.rule].filter(Boolean).join('\n') });
  }

  // ---------- every frame ----------
  read(dt) { if (this.mute) return; const e = this.p.eye; for (const q of this.papers) { if (!q.m.visible || !q.say) continue; const d = q.at.distanceTo(e), ok = d < 2.9 && this.dot(q.at.x, q.at.y, q.at.z) > 0.9 && q.out.dot(V(e.x - q.at.x, 0, e.z - q.at.z)) > 0; q.look = ok ? q.look + dt : 0; if (q.look > 0.35 && this.G.t > q.next && this.step !== 'go') { q.next = this.G.t + 25; if (this.teach(q.key || q.say)) { this.say(q.say, q.secs); this.mark('read'); } } } }
  update(dt, t) {
    // render.js smears whatever is nearer than 0.7 m along with the wearer's own hands. While something has hold of you that is its face, so the hands count as still
    if (this.fear?.state === 'grab' || this.dead) for (const q of this.G.player.smear || []) q.set(0, 0);
    const { G } = this, { player: p, fx, audio } = G, I = this.talk; this.clock += dt; this.phaseT = (this.phaseT || 0) + dt; this.run(); if (G.phase === 'out' && this.epilogue && this.won) { I.look(dt); I.sit(1); if (I.dirty || I.typed < I.full) { I.typed = Math.min(I.full, I.typed + dt * 22); I.dirty = true; I.paint(); } if (this.fadeRate < 20) I.light(1); }
    if (I.on) I.update(dt, t); if (this.rise > 0) { this.rise -= dt / 1.7; I.look(dt); I.sit(Math.max(0, this.rise)); if (this.rise <= 0) { p.frozen = false; I.on = false; I.wall = 7; I.mode = 'say'; } }
    if (this.fear?.active && !this.dead && !this.won) { if (p.noise > 0.3 && !this.mute) this.fear.hear(p.pos, p.noise); this.pace(dt); this.beats(dt); this.signs(); this.wall(dt); this.chairs(dt); } if (this.first && !this.dead) this.meeting(dt, t); if (G.phase !== 'interview') this.haunt.update(dt, t); if (this.guestT > 0) { this.guestT -= dt; const s = this.second; if (!s.active && s.group.visible) s.update(dt, t, G); if (this.guestT <= 0 && !this.mixed) s.reset(); } if (this.fear && !this.won) this.blend.update(dt, t);
    if (this.phone > 0) this.phone -= dt; this.glass(dt); this.sensors(dt); this.riding(dt); this.occupied(dt); this.shy(); this.shade(); if (G.phase !== 'interview' && G.phase !== 'out') { this.use(); this.read(dt); }
    if (G.phase === 's3' && !this.dead && p.pos.x > 27 && p.pos.z > 15) this.enterExit(); if (G.phase === 'exit' && !this.dead) this.lastCorridor(dt);
    // the picture. The fears may ask for more of it than this: only what is ours is set here
    if (fx.fade !== this.fadeTo) fx.fade = this.fadeTo > fx.fade ? Math.min(this.fadeTo, fx.fade + dt * this.fadeRate) : Math.max(this.fadeTo, fx.fade - dt * this.fadeRate); if (this.fault > 0) { this.fault = Math.max(0, this.fault - dt * 3); fx.glitch = this.fault * (G.settings.calm ? 0.12 : 0.4); } if (this.torn) { fx.static = this.torn; fx.glitch = this.torn; } if (fx.shake > 0 && fx.shake === this.shook) fx.shake = Math.max(0, fx.shake - dt * 1.6); this.shook = fx.shake;      // a jolt dies away. Whoever sets it anew in every frame keeps it
    const deep = G.phase === 'out' || G.phase === 'interview' ? 0 : [0.15, 0.3, 0.5, 0.7, 0.8][this.power]; this.hum = (this.hum || 0) + (deep - (this.hum || 0)) * dt * 0.3; audio.set('o_dread', this.hum * this.haunt.level); audio.set('o_room', this.won ? 0.7 : lerp(0.65, 0.25, this.power / 4));
  }
}
// what fills a pause: [name, could it be now, do it]. All of it soft, and all of it has a place
const SMALL = [
  ['chair', D => !!D.chairBehind(2.8, 11), D => { const c = D.chairBehind(2.8, 11); c.move(c.x, c.z, D.faceMe(c)); D.sound('chair_creak', { pos: V(c.x, 0.5, c.z), gain: 0.7 }); }],
  ['handle', D => !!D.shut(4, 14), D => { const d = D.shut(4, 14); D.sound('door_handle', { pos: V(d.x, 1, d.z), gain: 0.7, rate: 0.85 }); if (d.twist) for (let i = 0; i <= 24; i++) D.at(i / 30, () => d.twist(Math.sin(i / 24 * Math.PI) * 0.7)); }],
  // four steps, somewhere behind, and the last one is nearer than it should be
  ['steps', D => !D.here('hr'), D => { [9, 8.2, 7.4, 5.2].forEach((r, i) => D.at(i * 0.62 + (i > 2 ? 0.9 : 0), () => D.sound('step_carpet', { pos: D.back(r), gain: 0.55 + i * 0.12 }))); }],
  ['duct', () => true, D => { const q = D.back(4); D.sound('duct_thump', { pos: q.setY(2.7), gain: 0.6 }); }],
  ['tile', () => true, D => { const q = D.back(3); D.sound('tile_shift', { pos: q.setY(2.5), gain: 0.6 }); }],
  ['lift', D => D.here('corridor', 'lobby', 'archive', 'server', 'kitchen', 'passage'), D => D.sound('o_lift_far', { pos: V(21.2, 1, 19), gain: 0.9 })],
  ['drawer', D => D.here('office', 'passage', 'corridor'), D => D.sound('drawer', { pos: D.back(7), gain: 0.55, rate: 0.8 })],
  ['glass', D => D.here('office', 'kitchen', 'boss', 'archive'), D => { for (const t of [0, 0.5, 1.7]) D.at(t, () => D.sound('glass_tap', { pos: D.back(6).setY(1.5), gain: 0.5 })); }],
  ['paper', D => D.here('office', 'archive', 'passage', 'boss', 'hr'), D => D.sound('paper', { pos: D.back(3.5), gain: 0.55, rate: 0.8 })],
  ['lamp', D => !D.owned() && MEM.tubes < TUBES - 3 && D.G.t - MEM.tubeT > 45 && D.W.lamps.some(l => l.k > 0.1 && l.n !== D.keepOn), D => { const l = D.W.lamps.filter(q => q.k > 0.1 && q.n !== D.keepOn).sort((a, b) => D.far(a) - D.far(b))[0], g = l.goal; D.W.light(l.n, 0, { rate: 34 }); D.sound('panel_die', { pos: V(l.x, l.y, l.z), gain: 0.7 }); D.at(2.6, () => { if (!l.out && D.zones[l.zone]?.on && !D.owned()) D.W.light(l.n, g, { rate: 4, flicker: 0.5 }); }); }],
];
// the torch's own lens (cookie() in player.js) without its spill: in a corridor two metres wide that lit both walls from floor to ceiling, however you held it
function drawn(map) {
  const s = map.image, n = s.width, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(s, 0, 0); const d = g.getImageData(0, 0, n, n), D = d.data, T = Math.tan(1.05);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { const th = Math.atan(Math.hypot((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1) * T), q = clamp((th - 0.27) / 0.3, 0, 1), k = Math.pow(1 - (1 - SPILL) * q * q * (3 - 2 * q), 1 / 2.2); D[i] *= k; D[i + 1] *= k; D[i + 2] *= k; }
  g.putImageData(d, 0, 0); const t = map.clone(); t.source = new THREE.Source(c); t.needsUpdate = true; return t;
}
// two rules that cannot be kept at once. While the first of them hunts, the second holds its tongue: see hush()
const CLASH = 'small deep|small party|small hush|small doctor|small tight|party deep|party hush|party doctor|party tight|hound eyes|dark doctor'.split('|').map(p => p.split(' ')), clash = (a, b) => CLASH.some(p => p.includes(a) && p.includes(b));
const AGAIN = ['Your things were not collected.', 'It is noted as a second attempt, whichever it is.', 'Somebody has pushed your chair in.', 'It had not gone far. It knew you would be back.', 'Your name is still on the list. It is underlined now.', 'The lamp over your desk has been put out again.', 'Nobody has rung to ask.', 'You are getting better at this. So is it.'];
const EXIT = ['You did as you had done all night. Here it does not help.', 'The door at the end was not locked. It is only patient.', 'It was the same corridor as before. It has more of them.', 'You were nearly out. So was it.'];
const n0 = id => ({ floor: 0, s1: 1, s2: 2, s3: 3, exit: 3 })[id];
const fold = (s, n) => { const o = []; let l = ''; for (const w of s.split(' ')) { if ((l + ' ' + w).length > n && l) { o.push(l); l = w; } else l = l ? l + ' ' + w : w; } o.push(l); return o; };
// how much an answer has to do with this fear
const weight = (a, f) => { const q = QUESTIONS.find(x => x.id === a.id), o = q?.say?.find(x => x[0] === a.say); return o ? o[1][f] || 0 : q?.refuse ? 0.5 : 0; };
