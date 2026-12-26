// The story of the walk: from the car to the bolted door. What frightens in between is dealt by fear.js.
// G.phase: menu, intro, walk, cabin, hunt, below, home, door. Checkpoints: { id, choice }, or the same names as text, a name in plan.S, or metres along the path.
// For tests: ?cp=bog&hunter=cow chooses who hunts (guest, mourner, cow, double). G.fear.off = true: no dealt moments. D.paused = true: the story stands still too.
import * as THREE from 'three';
import * as P from './plan.js';
import { Fear, tell } from './fear.js';
const { clamp, lerp, ss, S } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), key = k => `<kbd>${k}</kbd> `, rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length; i-- > 1;) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, v = V(), fwd = V();
const HM = (h, m, s = 0) => h * 3600 + m * 60 + s;
const TORCH_ON = 1.4, STAGE = [0, 1, 2];                             // the split pine: nothing; one mitten and your car key; two mittens and no key. The fourth time (3) the branch is whole again

// what you take, who it brings, the rule as you once heard it, and what the end card says
const THINGS = {
  mask: { who: 'guest', take: 'Take the mask', told: 'Your grandmother never turned her back on a mask like this.', rule: 'It waits while you look. Not for ever.' },
  scarf: { who: 'mourner', take: 'Take the scarf', told: 'When there was crying in the woods, your grandmother put out the lamp and went to sit in the other room.', rule: 'She goes to where the light was. Put it out, step aside, and be still.' },
  bell: { who: 'cow', take: 'Take the bell', told: 'When the bell stopped, your grandmother stood still.', rule: 'It cannot see you. When the bell goes quiet it is listening, so stand still.' },
  photo: { who: 'double', take: 'Take the photograph', told: 'If you ever meet yourself out here, your grandmother said, get a tree between you.', rule: 'It looks for you with its light. When the light goes out, it is running. Get a tree between you.' },
};
const ID = Object.keys(THINGS), BY = { ...Object.fromEntries(ID.map(k => [THINGS[k].who, k])), visitor: 'photo' };      // visitor: an old name of the double
const LINE = "I'm walking home. Leave the light on.";
const AT = { start: 3, cabin: 212, hunt: S.cabin + 1.5, bog: S.bog0 - 5, hatch: S.stones + 7, home: S.hatch2 + 1 };       // where each checkpoint puts you
// used when a room's part is not there yet
// where the things in the cabin that change can be seen from above
const WRONG = { chair: [[5.02, 4.75], [6.32, 2.86]], place: [[4.2, 3.5]], coats: [[7, 7.35]], bed: [[7.5, 1]], stove: [[4.95, 1.4]], footprints: [[5.9, 7], [6.7, 5.6], [7.5, 4.3]], relics: [[4.3, 4.3]], keys: [[5, 3.4]], hanging: [[8.3, 7.6]] };
const SPOT = { mask: [5, -1.85, 1.2], scarf: [5.7, -1.85, 1.2], bell: [6.4, -1.85, 1.2], photo: [4.2, -1.85, 3], phone: [10.6, -1.8, .5], lever: [12.9, -1.4, 4.6], out: [P.LADDER_OUT.x, -1.4, P.LADDER_OUT.z] };
const MEM = { choice: null, deaths: 0 };                                      // lives as long as the page
// Nights begun and ended on this computer. The first is always the same; later ones say less, and things are not where they were
const NIGHTS = 'wayhome.nights', nights = () => { try { return +localStorage.getItem(NIGHTS) || 0; } catch { return 0; } }, nightOver = () => { try { localStorage.setItem(NIGHTS, nights() + 1); } catch { /* private mode */ } };
const FIRST = { marks: STAGE, loop: 160, knock: 'door', dark: 0, corridor: false, out: [], date: '2026-08-28', shift: 0 };
// Whoever remembers waits for it: each later night leaves out two of the big moments, never one that was missing the night before
const EARLY = ['lamps', 'weep', 'keys', 'ahead'], BIG = ['window', 'trap', 'voice', 'shadow'], LEFT = 'wayhome.left', leaveOut = () => { let was = []; try { was = JSON.parse(localStorage.getItem(LEFT)) || []; } catch { /* private mode */ } const one = L => pick(L.filter(n => !was.includes(n))), out = [one(EARLY), one(BIG)]; try { localStorage.setItem(LEFT, JSON.stringify(out)); } catch { /* private mode */ } return out; };        // one of them always before the cabin
const nextDay = d => new Date(Date.parse(d + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10), hhmm = c => { const m = Math.floor(c / 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const plan = () => MEM.plan ||= nights() ? { marks: pick([[0, 1, 2], [2, 0, 1], [0, 0, 2], [3, 1, 0]]), loop: pick([110, 150, 0]), knock: pick(['door', 'trap', 'none']), dark: pick([0, 1, 2]), corridor: true, later: true, out: leaveOut(), ...pick([{ date: '2026-09-12', shift: -38 }, { date: '2027-08-28', shift: 14 }, { date: '2028-08-13', shift: -61 }, { date: '2027-09-04', shift: -23 }]) } : FIRST;

const PENS_X = [5.7, 7.2, 9.8];                                             // passing these lights the dark cell

// Your own body. Nothing sees it but the car's lamps, and they throw its shadow up the path
class Shade {
  constructor(scene) {
    const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), g = this.g = new THREE.Group(), add = (r, l, x, y, z, to = g) => { const q = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 3, 10), m); q.castShadow = true; q.position.set(x, y, z); to.add(q); return q; }; g.name = 'own shadow'; m.name = 'own shadow';
    const t = add(.155, .36, 0, 1.17, 0); t.scale.set(1.16, 1, .8); add(.1, .07, 0, 1.6, -.03); const h = add(.05, .5, -.23, 1.12, .02); h.rotation.z = -.1; const u = add(.05, .24, .24, 1.2, -.03), f = add(.043, .2, .23, 1.03, -.2); u.rotation.z = .12; f.rotation.x = 1.2;
    this.legs = [-1, 1].map(k => { const l = new THREE.Group(); l.position.set(k * .095, .92, 0); add(.082, .72, 0, -.44, 0, l); add(.045, .13, 0, -.87, -.06, l).rotation.x = Math.PI / 2; g.add(l); return l; }); g.position.y = -60; scene.add(g); g.updateMatrixWorld(true);
  }
  update(p, on) { const g = this.g; if (!on) { if (g.position.y > -50) { g.position.y = -60; g.updateMatrixWorld(true); } return; } const k = Math.min(1, p.moving) * (p.running ? .62 : .4), s = Math.sin(p.phase); g.position.set(p.pos.x + Math.sin(p.yaw) * .16, p.pos.y, p.pos.z + Math.cos(p.yaw) * .16); g.rotation.y = p.yaw; this.legs[0].rotation.x = s * k; this.legs[1].rotation.x = -s * k; g.updateMatrixWorld(true); }
}

export class WoodsDirector {
  constructor(G) {
    Object.assign(this, { G, date: '2026-08-28', clock: HM(22, 47), checkpoint: 'start', dead: null, won: false, queue: [], s: 0, off: 0, maxS: 0, inside: null, choice: null, hunter: null, aim: null, nature: .5, mist: .2, rum: 0, clockHold: 0, script: [], loops: 0, goalT: 0, cut: 0, breakT: 0, noiseT: 0, idleT: 0, idleS: 0, back: 0, mercy: 1, phaseT: 0, dreadBase: 0, lampsBusy: false, carDead: false, fadeTo: 0, H: null, B: null, O: null, C: null, night: FIRST });
    G.phase = 'menu'; G.beams.mode = 'off'; this.shade = new Shade(G.scene); this.shadeT = 0; this.fear = new Fear(G, this); for (const a of G.aliens) a.onCatch = h => this.die(h?.name || a.name); this.last = { x: 0, z: 0, level: 0 }; this.pace();
  }
  // Nobody strides through a forest at night: slower than in the house, slower still off the path. Running is as fast as ever.
  pace() { const { G } = this, W = G.world, go = W.move; if (W.paced) return; W.paced = true; W.move = function (p, dx, dz, ...o) { const pl = G.player; if (p === pl.pos && !pl.running) { const k = p.level !== 0 ? .9 : G.director.off < .9 ? .82 : .7; dx *= k; dz *= k; } return go.call(W, p, dx, dz, ...o); }; }
  at(secs, fn) { this.queue.push([this.G.t + secs, fn]); }
  sound(name, o) { return this.G.audio.play(name, o); }
  say(...a) { this.G.ui.say(...a); }
  gone(n) { return !!this.night.out?.includes(n); }                                                     // a big moment this night does without
  // the new sound, or the old one until there is one
  snd(name, old, o) { return this.sound(this.G.audio.bank?.[name] ? name : old, o); }
  setClock(s) { this.date = this.night.date; this.clock = clockAt(s) + this.night.shift * 60; }
  // said once it is in the middle of the picture; never, if nobody looks
  // hold: and it goes when the thing is no longer in the picture
  caption(text, secs, at, within = 9, hold = false) { if (this.night.later) return; const f = this.fear; f.act(12, () => { const q = at(); if (!q || f.dist(q) > within || !f.inView(q.x, q.y ?? 1.5, q.z, .93)) return false; this.say(text, secs); if (hold) f.act(secs, () => { if (f.inView(q.x, q.y ?? 1.5, q.z, .8)) return false; this.say('', 0); return true; }); return true; }); }
  // the last words stand high, clear of the light under the door
  high(on) { const c = document.getElementById('cap'); if (c) Object.assign(c.style, on ? { top: '20%', bottom: 'auto' } : { top: '', bottom: '' }); }
  goal(text, hint = '', secs = 10) { this.G.ui.goal(text, hint); this.goalT = secs; }
  get W() { return this.G.world; }
  alien(name) { return this.G.aliens.find(a => a.name === name) || (name === 'double' || name === 'visitor' ? this.G.aliens[3] : undefined); }

  // ---------- behind the title ----------
  // The car's lamps shine up the path. Now and then they falter, and when they come back something has been moved, or is standing there.
  attract(dt, t) {
    const { G } = this, { camera, world, player: p, beams, fx, aliens } = G, M = this.menu ||= { t: 0, next: 6, off: 0, n: 0, figure: null }, c = P.beside(9.5, -1.1), y = P.hgt(c.x, c.z) + 1.35, a = P.at(17), car = SITE();
    this.run(); M.t += dt; Object.assign(p.pos, { x: c.x, z: c.z, y: y - 1.35, level: 0 }); p.eye?.set(c.x, y, c.z);
    camera.position.set(c.x, y + Math.sin(t * .5) * .012, c.z); camera.rotation.set(-.03 + Math.sin(t * .31) * .008, Math.atan2(c.x - a.x, c.z - a.z) + .14 + Math.sin(t * .11) * .06, Math.sin(t * .4) * .005, 'YXZ'); camera.updateMatrixWorld();
    const b = beams.head, far = P.at(30); b.aim([car.x, car.y, car.z], [far.x, P.hgt(far.x, far.z) + .8, far.z], { angle: .32, power: 27, distance: 50, decay: 1.5, color: 0xffdfb0 }); 
    if ((M.next -= dt) <= 0 && !M.off) { M.off = 1.1 + Math.random() * .8; M.n++; b.flicker = 0; }
    if (M.off > 0) {
      const was = M.off; M.off -= dt; b.set(0, 30); if (was > .5 && M.off <= .5) {
        if (M.figure) { M.figure.despawn(); M.figure = null; } else if (M.n % 2) { const h = aliens[((M.n - 1) / 2 + Math.floor(M.seed ??= Math.random() * 4)) % aliens.length]; let q = null; for (let i = 0; i < 20 && !q; i++) { const o = P.beside(9.5 + 11 + Math.random() * 7, -.6 + Math.random() * 2.6); if (P.free(o.x, o.z, .5)) q = o; } if (h && q) M.figure = h.appear(q.x, q.z, { pose: this.fear.far(h) }); }
      } if (M.off <= 0) { M.off = 0; M.next = M.figure ? 5 : 10 + Math.random() * 7; }
    } else { b.set(1, 9); b.flicker = M.next < 1 && !G.settings.calm ? .8 : 0; }
    for (const h of aliens) if (h.active) h.update(dt, t, G); beams.update(dt, t, G); tell(world.landscape, 'mist', .45); world.update(dt, t, G); fx.fade = Math.max(0, fx.fade - dt); for (const q of G.pipe.volumes) q.on = q.beam ? q.beam.on : false;
  }
  endMenu() { if (!this.menu) return; for (const a of this.G.aliens) a.despawn(); this.G.beams.head.set(0, 60); this.G.beams.head.flicker = 0; this.menu = null; this.queue = []; }

  // ---------- where to start ----------
  begin(cp) {
    if (cp === 'start' || !MEM.plan) MEM.plan = null; this.night = plan(); this.high(false); this.seat = null; const { G } = this, { player: p, ui } = G, q = new URLSearchParams(location.search).get('hunter'), saved = cp && typeof cp === 'object' ? cp : null; this.endMenu(); ui.goal(''); ui.prompt(''); ui.kit(''); ui.say('', 0);
    let id = saved ? saved.id : cp; if (MEM.at === id && saved) MEM.deaths++; else MEM.deaths = 0; MEM.at = id; this.mercy = Math.max(.6, 1 - MEM.deaths * .1);     // falls a little each time you die in the same place
    p.hasTorch = p.torchOn = true; G.fx.fade = 1; this.fear.begin(); this.fear.backlit = false; this.lampsBusy = false; G.audio.follow?.(false); for (const n of ['neon', 'vent', 'fence', 'gate_motor']) G.audio.set(n, 0); this.nearer = 0; this.choice = saved?.choice || null; this.wish = BY[q]; this.cabinAsLeft();
    if (typeof id === 'number' || !(id in AT) && id !== 'below') { this.drop(typeof id === 'number' ? id : S[id] ?? 4); this.fear.gap = 25; return; }
    if (id === 'start') return this.intro(); if (id === 'below') { this.pickOne(); this.setPhase('below'); return this.enterBelow(true); }
    this.drop(AT[id], id);
  }
  // Put the player on the path, s metres from the car, with everything as it would be by then.
  drop(s, id = null) {
    if (s >= S.hatch - 1 && s < S.hatch2) s = S.hatch - 2; const p = P.at(s); this.G.player.teleport({ x: p.x, z: p.z, yaw: Math.atan2(-p.dx, -p.dz) }); this.G.player.hasTorch = this.G.player.torchOn = true; this.settle(s, id); this.fear.adren = .1;
  }
  settle(s, id = null, test = false) {
    this.s = this.maxS = this.idleS = s; this.last = { ...this.G.player.pos }; this.carDead = s > 20; this.script = this.story().filter(q => q[0] > s); const m = this.W.places?.marks; m?.forEach?.((k, i) => k?.stage?.(this.night.marks[i])); this.looped = s > 162; this.setClock(s); this.H = this.O = this.B = this.C = null; if (!test) for (const a of this.G.aliens) a.despawn(); this.inside = null; this.inCar = null; this.key = 0;
    if (s < S.glimpse) this.setPhase('walk'); else if (s < S.cabin + .5 && !(this.choice && id === 'hunt')) { this.setPhase('cabin'); this.lamp(this.gone('window') ? 0 : 1); } else if (s < S.hatch2) { this.pickOne(); this.setPhase('hunt'); } else { this.pickOne(); this.setPhase('home'); }
    if (this.G.phase === 'hunt') { this.snap('door', 1); this.H = { stage: s < 285 ? 'quiet' : 'next', T: 0, wait: s < 285 ? 0 : 6, glimpses: s < 285 ? 0 : 2, met: 0 }; } this.checkpoint = id ? { id, choice: this.choice } : this.save(s);
  }
  // the checkpoint that belongs to a place, for a player put down there
  save(s) { const id = s < S.glimpse ? 'start' : s < S.cabin ? 'cabin' : s < AT.bog ? 'hunt' : s < AT.hatch ? 'bog' : s < S.hatch2 ? 'hatch' : 'home'; return id === 'start' ? 'start' : { id, choice: this.choice }; }
  keep(id) { this.checkpoint = { id, choice: this.choice }; MEM.deaths = 0; }
  setPhase(n) { this.G.phase = n; this.phaseT = 0; this.nature = { walk: .7, cabin: 0, hunt: 0, below: 0, home: 0 }[n] ?? .5; this.mist = { walk: .18, cabin: .35, hunt: .3, home: .25 }[n] ?? .2; this.aim = null; if (n === 'cabin') this.C = { wrong: new Set(), open: .16, t: 0, in: 0, cellar: 0, wrongs: 0, steps: 0 }; if (n === 'home') this.O = { stage: 'up', T: 0, n: 0 }; }
  pickOne() { this.choice ||= this.wish || MEM.choice || 'mask'; MEM.choice = this.choice; this.hunter = this.alien(THINGS[this.choice].who); this.others = this.G.aliens.filter(a => a !== this.hunter); const w = this.W.below?.assign?.(this.others.map(a => a.name)); if (Array.isArray(w) && w.every(n => this.alien(n))) this.others = w.map(n => this.alien(n)); this.W.below?.board?.ring?.(this.choice); const r = this.W.cabin?.relics?.[this.choice]; this.took(r); }
  took(r) { if (!r) return; if (r.take) r.take(); r.taken = true; if (r.mesh) r.mesh.visible = false; }

  // ---------- 22:47 ----------
  intro() {
    const { G } = this, { player: p, beams, ui } = G, car = this.W.places?.car, G2 = car?.group, eye = G2?.localToWorld(V(-.1, 1.12, -.37)), seat = eye && { x: eye.x, y: eye.y, z: eye.z, yaw: Math.atan2(-car.dir.x, -car.dir.z) }, side = G2?.localToWorld(V(.35, 0, -1.75)), yaw = P.SITES.car.yaw, c = SITE(); this.settle(AT.start, 'start'); this.checkpoint = 'start'; this.script = this.story(); this.setPhase('intro'); this.carDead = false; this.lampsBusy = true; this.fear.life = 0; this.nature = .7;
    const q = P.at(AT.start), at = side || { x: q.x, z: q.z }, home = P.at(16), look = Math.atan2(at.x - home.x, at.z - home.z);
    p.teleport({ x: seat?.x ?? at.x, z: seat?.z ?? at.z, yaw: seat?.yaw ?? look }); p.frozen = true; p.torchOn = false; this.seat = seat || null; this.last = { ...p.pos };
    const far = P.at(34); beams.head.aim([c.x, c.y, c.z], [far.x, P.hgt(far.x, far.z) + .5, far.z], { angle: .52, power: 42, distance: 75, decay: 1.15, color: 0xffe3b8 }).set(1, 40); this.lampK = 1; car?.radio?.on?.(1); car?.dome?.(.6);
    // on later nights the car has hardly time to die: six seconds
    if (this.night.later) { this.at(.2, () => this.sound('radio_voice', { gain: .55 })); this.at(1.3, () => { this.sound('engine_die', { gain: 1 }); this.lampK = .4; car?.dome?.(.2); car?.radio?.on?.(0); }); this.at(2.6, () => { this.lampK = .2; this.say('Message not sent.', 1.8); }); }
    else { this.at(.3, () => this.sound('radio_scan', { gain: .5 })); this.at(2.4, () => this.sound('radio_voice', { gain: .55 }));
    this.at(5.2, () => { this.sound('engine_die', { gain: 1 }); this.lampK = .45; car?.dome?.(.2); beams.head.flicker = G.settings.calm ? 0 : .7; this.sound('static', { gain: .3 }); });
    this.at(7.4, () => { beams.head.flicker = 0; this.lampK = .2; }); this.at(8.2, () => this.say(`“${LINE}”`, 4.2)); this.at(12.8, () => { this.say('Message not sent.', 3); car?.radio?.on?.(0); }); }
    const T = this.night.later ? 4.2 : 15.4;
    this.at(T, () => { this.sound('car_door', { gain: 1 }); this.fadeTo = 1; car?.dome?.(0); car?.hazard?.(1); });
    this.at(T + 1.2, () => { this.seat = null; p.teleport({ x: at.x, z: at.z, yaw: look }); this.last = { ...p.pos }; this.fadeTo = 0; });
    this.at(T + 2, () => { p.frozen = false; p.torchOn = true; this.sound('torch_click', { gain: .5 }); this.setPhase('walk'); this.fear.t0 = this.fear.last = G.t; this.goal('Walk home.', `${key('F')}torch`, 4.5); this.dim = 26; });
  }
  // ---------- certain moments, by metres walked ----------
  story() {
    const f = this.fear, pl = () => this.W.places, mark = i => () => pl()?.marks?.[i]?.pos, N = this.night, stage = (n, k = N.marks[n - 1]) => () => pl()?.marks?.[n - 1]?.stage?.(k);
    return this.sorted([
      [17, () => { this.dim = Math.min(this.dim ?? 0, 2.5); }],                                                 // the car's lamps give up behind you
      // somebody is in your car. Half a second after the door its lamps come on behind you, and your own shadow lies up the path. Whoever turns round sees the light on inside it
      [21, () => { if (!f.force('carDoor')) return; const c = pl()?.car; this.carDead = true; this.lampK = 0; if (this.gone('lamps')) { c?.door?.set?.(true, 3); f.silence(16); return; } this.inCar = { t: 0, at: this.G.t }; c?.door?.set?.(true, 3); c?.dome?.(2); this.at(.5, () => this.lampsBehind()); }],
      [38, () => this.caption('You used to swing on that branch.', 4.5, mark(0), 9, true)], [40, stage(1)],
      [47, () => { f.tail(true); f.told('one step too many', .5, 14); }],
      // time goes missing between the marks, and twenty metres of the path with it
      [62, stage(2)], [64, () => { this.sound('static', { gain: .25 }); this.at(.14, () => { this.warp(84); this.clock += HM(0, 21); }); }],
      [86, () => this.caption('That branch again.', 3.4, mark(1), 9, true)], [90, () => { this.key = N.marks[1] === 1 ? 1 : 0; }],
      [97, () => { f.told('one mitten and your key', .5, 25); f.busy = 25; f.silence(25); }],
      [116, () => { if (this.gone('weep')) return; f.busy = 12; this.sound('mourner_weep', { pos: f.near(34, -26, 1), gain: 2 }); f.told('weeping', .45, 16); }],
      // nearer, on the other side, and it breaks off in the middle
      [127, () => { stage(3)(); this.nature = 0; }], [128, () => { const h = this.snd('mourner_weep_cut', 'mourner_weep', { pos: this.gone('weep') ? f.near(-11, 5, 1) : f.near(19, 15, 1), gain: 2 }), own = this.G.audio.bank?.mourner_weep_cut; f.busy = 12; f.told('weeping, nearer', .55, 14); this.at(2.8, () => { if (!own) h?.stop?.(); f.silence(20); }); }],
      [139, () => { f.told('two mittens, no key', .55, 14); this.clock += HM(0, 12); }],
      // somebody has your key, and is before you on the path
      [N.loop === 150 ? 134 : 150, () => { if (this.gone('keys')) return; this.snd('keys_jingle', 'key', { pos: f.near(12, 0, .9), gain: 1.1 }); f.busy = 10; f.told('your keys, ahead', .55, 10); }],
      ...(N.loop ? [[N.loop, () => this.loop()]] : []),
      // Somebody on the path before you, dark against the light of a torch like yours. Walks when you walk, stops one step after you, goes in behind the trees
      [184, () => { if (this.gone('ahead')) this.W.places?.prints?.(false); else this.other(); }], [190, () => { if (!this.gone('window')) this.lamp(1); }],
    ]);
  }
  // The lamps of your dead car, from behind, for a second and a half. No sound and no word, and then nothing at all
  lampsBehind() {
    const { G } = this, b = G.beams.head, c = SITE(), q = P.at(this.s + 12), calm = G.settings.calm, car = this.W.places?.car, f = this.fear; this.lampsBusy = true; f.busy = 9; f.silence(9); b.flicker = 0;
    // from the car's own lamps, low and far, a shadow would never come down to the ground. So this light hangs on the way between, a little over your head
    const p = this.G.player.pos, l = Math.hypot(c.x - p.x, c.z - p.z) || 1, k = 12.5 / l; b.aim([p.x + (c.x - p.x) * k, p.y + 2.75, p.z + (c.z - p.z) * k], [q.x, P.hgt(q.x, q.z) + .9, q.z], { angle: .42, power: 48, distance: 110, decay: 1.05, color: 0xffe3b8 }).set(1, calm ? 4 : 45); car?.lamps?.(1, 30); this.shadeT = 2.6; f.note('the lamps of your car, from behind', 'story');
    this.at(calm ? 1.9 : 1.5, () => { b.set(0, calm ? 4 : 26); car?.lamps?.(0, 20); }); this.at(3.4, () => { this.lampsBusy = false; });
  }
  other() {
    const f = this.fear, h = this.alien('double'), D = 17; if (!h || f.ghost || h.active) return; f.busy = 16; f.last = this.G.t; f.silence(18); const own = this.safe(() => h.ahead?.(17, 21)) && h.escort?.close;       // it comes out from between the trunks, goes as you go, and leaves by itself
    if (!own) { const q = P.at(this.s + D); h.appear(q.x, q.z, { pose: 'far', yaw: Math.atan2(q.dx, q.dz) }); h.escort = { off: .1, d: D, way: 1, beside: true }; } this.W.places?.prints?.(false); f.note('yourself, ahead', 'story');
    // its light stays on the path before its feet, so that it stands dark against it. Behind the trunk it is gone, light and all: no click
    let seen = 0, told = 0; f.act(34, (k, dt, T) => { if (!h.active) return true; const e = h.head; if (h.state !== 'leave' && f.inView(e.x, e.y, e.z, .88)) seen += dt; if (seen > 1.2 && !told) { told = 1; f.note('seen', 'yourself'); f.felt(.75, 14); } if (own) { if (h.escort?.come && T < 6) h.shownT = 0; return false; }
      h.gaze = { y: .06 * Math.sin(T * 1.3), p: -.17 }; h.gazeT = 1; h.stopT = 0; if (h.state === 'leave') { const o = h.hidden; if (h.leaving > 6.4 || o && Math.hypot(o.x - h.pos.x, o.z - h.pos.z) < .62) { h.despawn(); return true; } } else if (seen > 4.6 || T > 14) h.leave(); return false; }, () => { if (h.active && h.state !== 'hunt') h.despawn(); });
  }
  // on the walk, every frame: the light in the car, and the key when you look at it
  thread(dt) {
    const f = this.fear, c = this.W.places?.car, K = this.inCar; if (K && c) {
      const q = c.pos, see = f.inView(q.x, (q.y || 0) + .6, q.z, .8); if (see) { if (!K.t) f.told('a light inside your car', .6, 12); K.t += dt; }
      if (K.t > 1.5 || !see && this.G.t - K.at > 6) { c.dome?.(0); if (!see) c.door?.set?.(false); this.inCar = null; }        // it goes out while you look; whoever does not turn has only heard a door
    }
    if (this.key) { const m = this.W.places?.marks?.[1], q = m?.keyPos || m?.pos; if (this.s > 106 || !q) this.key = 0; else if (f.lit && f.dist(q) < 6 && f.inView(q.x, q.y ?? 1.6, q.z, .93) && (this.key += dt) > 1.8) { this.key = 0; if (!this.night.later) this.say('Your car key was in your pocket.', 2.5); } }
  }
  sorted(l) { return l.sort((a, b) => a[0] - b[0]); }
  // The path runs back into itself. Your torch gives out for a moment while you walk, and after that you have the last metres before you once more. The only tracks on them are your own, and they come towards you.
  loop() {
    if (this.looped) return; this.looped = true; const f = this.fear; f.fail(this.G.settings.calm ? 1.6 : 2.1, 1); f.told('the path runs back into itself', .4, 12); f.busy = 9; this.at(.9, () => { const s = this.night.loop - 14; this.warp(s); this.clock += HM(0, 7); this.W.places?.prints?.(true, s); f.silence(14); this.at(1.4, () => f.told('somebody has walked here', .5, 10)); }); }
  // elsewhere on the path, and nothing else changed: the same side of it, the same step, looking the same way
  warp(s) {
    const p = this.G.player, q = P.trail(p.pos.x, p.pos.z), a = P.at(q.s), b = P.beside(s, clamp(q.d * q.side, -1, 1)), turn = Math.atan2(-b.dx, -b.dz) - Math.atan2(-a.dx, -a.dz), pitch = p.pitch, v = { ...p.vel }; p.teleport({ x: b.x, z: b.z, yaw: p.yaw + turn }); p.pitch = p.look.pitch = pitch; Object.assign(p.vel, v); this.last = { ...p.pos }; this.s = this.maxS = this.idleS = s; this.off = 0; this.G.pipe.cut?.();
  }
  // a checkpoint: the cabin at once and in silence as it was at that hour
  snap(part, k) { const d = this.W.cabin?.[part]; if (d) d.snap ? d.snap(k) : d.set?.(k, 9); }
  // It moves by itself only until the player has had his hand on it. After that nobody shuts it in his face.
  moveDoor(k, speed) { const d = this.W.cabin?.door, C = this.C, p = this.G.player.pos; if (C && d?.open && d.k > .6 && !this.loops) C.opened = true; if (!d || !C || C.opened || (d.k ?? 0) > k && Math.hypot(p.x - d.pos.x, p.z - d.pos.z) < 3) return; speed ? d.set(k, speed) : this.snap('door', k); }
  cabinAsLeft() {
    const c = this.W.cabin, had = !!this.choice; if (!c) return; c.wrong?.('none'); this.snap('door', had ? 1 : .12); this.snap('trap', had ? 1 : 0);
    for (const r of Object.values(c.relics || {})) if (r.taken) { r.back?.(); r.taken = false; if (r.mesh) r.mesh.visible = true; }
  }
  // One thing in the cabin is no longer as it was. Only when nobody can see it happen, and nothing says so.
  wrong(n) {
    const c = this.W.cabin, f = this.fear, C = this.C; if (!c?.wrong || C.wrong.has(n)) return true; const low = n === 'keys', here = this.inside === 'cellar';
    if (low === here && (n === 'photos' || WRONG[n]?.some(([x, z]) => f.inView(x, low ? -1.9 : .6, z, .3)))) return false;
    C.wrong.add(n); try { c.wrong(n); } catch (e) { console.warn('cabin', n, e); } f.note('changed', n); return true;
  }
  lamp(k) { this.lampOn = k; tell(this.W.cabin, 'lamp', k); }

  // ---------- the path that leads back ----------
  // One black cut of a fifth of a second, and you stand somewhere else on the path, facing home.
  shift(s, why) {
    if (this.breakT > 0) return; const { G } = this, f = this.fear; this.breakT = .2; f.told(why, .55, 9); if (f.ghost) { f.ghost.h.despawn(); f.ghost = null; } if (G.phase === 'hunt' || G.phase === 'home') { this.hunter?.despawn(); if (this.H) Object.assign(this.H, { stage: 'next', T: 0, wait: 9 }); }
    this.at(.08, () => { const p = P.at(clamp(s, 1, P.LENGTH - 8)), pl = G.player; pl.teleport({ x: p.x, z: p.z, yaw: Math.atan2(-p.dx, -p.dz) }); this.last = { ...pl.pos }; this.s = p.s; this.maxS = Math.min(this.maxS, Math.max(p.s, s)); this.off = 0; this.idleS = this.s; f.mistUp = 0; f.mist = .7; this.clock += HM(0, 3, 20); G.pipe.cut?.(); });
  }
  runPath(dt) {
    const { G } = this, p = G.player.pos, f = this.fear, ph = G.phase; if (p.level !== 0 || this.inside || this.breakT > 0) return; const q = P.trail(p.x, p.z), far = Math.min(q.d, 60); this.s = q.d < 60 ? q.s : this.s; this.off = far;
    if (far > 14 && !this.warned) { this.warned = true; f.silence(8); }
    if (far > 31) { this.warned = false; return this.shift(this.s - 12, 'hidden by the forest'); } if (far < 6) this.warned = false;
    this.maxS = Math.max(this.maxS, this.s); if (this.maxS - this.s > (ph === 'hunt' ? 46 : 36)) return this.shift(this.maxS - 16, 'the path turns back'); if (ph !== 'walk' && this.maxS - this.s > 24 && this.s < S.glimpse - 14) return this.shift(this.maxS - 6, 'the path turns back');
    // Whoever stands still for long is moved
    if (Math.abs(this.s - this.idleS) > 2.5 || far > 6) { this.idleS = this.s; this.idleT = 0; } else this.idleT += dt;
    if (ph === 'walk' || ph === 'cabin' || ph === 'hunt' && !this.hunter?.active || ph === 'home' && this.O.stage !== 'run') { for (const [t, d] of [[34, 11], [44, 7.5], [53, 4.6], [60, 2.6]]) if (this.idleT > t && this.idleT - dt <= t) { f.play('step_other', f.back(d, .4), 1); f.later(.6, () => f.play('step_other', f.back(d - .7, .4), .9)); f.note('nearer', d + ' m behind'); f.adren = Math.min(1, f.adren + .25); if (d < 3) f.later(2.6, () => f.close('breath_near', 1.1)); }
      if (this.idleT > 64) { this.carried = (this.carried || 0) + 1; this.idleT = Math.min(30, this.carried * 12); if (ph === 'cabin') return this.carryIn(); if (ph === 'hunt' && this.s > S.hatch - 6) return this.down(); this.shift(Math.min(this.s + 8 + this.carried * 9, this.s < S.hatch ? S.hatch - 1 : 999), 'moved along'); } }
  }

  // ---------- the cabin ----------
  carryIn() {
    if (this.breakT > 0) return; this.breakT = .2; this.fear.told('carried in', .6, 9); this.at(.08, () => { const g = this.G.player; if (this.choice) { const q = P.at(S.cabin + 1.5); g.teleport({ x: q.x, z: q.z, yaw: Math.atan2(-q.dx, -q.dz) }); this.inside = null; } else if (this.inside === 'cabin') { this.openTrap(); g.teleport({ x: P.STAIR.x0 - .9, z: 2.6, level: -1, yaw: 1.2 }); } else { g.teleport({ x: P.CABIN.door.x, z: P.CABIN.door.z - 1.4, yaw: 0 }); if (!this.C?.opened) this.snap('door', 0); } this.last = { ...g.pos }; this.idleT = 0; this.G.pipe.cut?.(); });
  }
  openTrap() { if (this.W.hatchOpen && this.C?.trap) return; if (this.C) this.C.trap = true; const t = this.W.cabin?.trap; if (t) { t.locked = false; t.set(1, .55); } if (!t) { this.W.hatchOpen = true; this.sound('trap_creak', { pos: V(7.6, .1, 2.6), gain: 1.2 }); } this.fear.told('trapdoor', .7, 8); }
  runCabin(dt) {
    const { G } = this, p = G.player, C = this.C, f = this.fear, W = this.W, w = CWIN(), d = Math.hypot(p.pos.x - w.x, p.pos.z - w.z), was = this.inside; C.t += dt;
    this.inside = p.pos.level === -1 && p.pos.x > 3 ? 'cellar' : p.pos.level === 's' || P.inCabin(p.pos.x, p.pos.z, .1) ? 'cabin' : null; if (this.inside) { this.s = S.cabin - 1.5; this.off = 0; }
    if (this.loops && !C.wrong.has('place')) this.wrong('place'); if (C.trap && C.in > 7) this.wrong('chair'); if (!this.choice && C.cellar > 9) this.wrong('keys');
    if (C.todo?.length && this.inside === 'cabin' && (C.next += dt) > 4.5) { const i = C.todo.findIndex(n => this.wrong(n)); if (i >= 0) { C.todo.splice(i, 1); C.next = 0; } }
    if (!C.said && this.s > 212) { C.said = 1; if (!this.choice) this.caption('There has never been a cabin here.', 4.5, () => ({ x: w.x, y: 1.4, z: w.z }), 34); }
    if (this.gone('window') && !C.lit && !this.inside && !this.choice && d < 5) { C.lit = 1; this.lamp(1); f.told('a light, once', .6, 8); this.at(1.3, () => { this.lamp(0); f.silence(14); }); this.at(2.4, () => this.moveDoor(C.open + .1, .25)); this.at(4.4, () => { C.lit = 2; }); }      // dark from the start; once, as you stand before it, somebody lights the lamp
    if (!this.gone('window') && this.breakT <= 0 && this.lampOn && !this.inside && !this.choice && (d < 15 || d < 24 && this.loops > 0)) { this.lamp(0); f.told('the light goes out', .55, 7); f.silence(16); C.open = Math.min(1, C.open + .1); this.at(1.6, () => this.moveDoor(C.open + .1, .25)); }
    // Somebody knocks from the inside as you come to the door. In the room a chair gives behind you. Below, the lamp upstairs is lit again.
    const D = W.cabin?.door?.pos; if (D && this.night.knock === 'door' && !C.knocked && (!this.gone('window') || C.lit === 2) && !this.choice && !this.inside && !this.lampOn && !C.opened && Math.hypot(p.pos.x - D.x, p.pos.z - D.z) < 3.6) { C.knocked = 1; f.told('knocking from inside', .7, 9); for (let i = 0; i < 3; i++) this.at(.5 + i * .62, () => this.sound('knock', { pos: { x: D.x, y: 1.2, z: D.z - .5 }, gain: 1.1 })); f.silence(9); }
    if (this.night.knock === 'trap' && C.trap && !C.knocked && !this.choice && this.inside === 'cabin' && C.in > 6) { C.knocked = 1; f.told('knocking from below', .7, 9); for (let i = 0; i < 3; i++) this.at(i * .62, () => this.sound('knock', { pos: { x: 7.4, y: -1.6, z: 2.6 }, gain: 1.1 })); }
    if (!this.choice && this.inside === 'cabin' && C.in > 1.7 && !C.creaked) { C.creaked = 1; this.sound('creak', { pos: f.back(2.2, .4, .5), gain: 1.1 }); f.told('a chair behind you', .55, 6); }
    if (!this.choice && C.cellar > 4.5 && !C.relit) { C.relit = 1; this.lamp(1); this.sound('floor_step', { pos: { x: 6.2, y: .02, z: 5.4 }, gain: .8 }); f.told('the lamp upstairs is lit', .6, 7); }
    this.aim = this.choice ? (this.inside === 'cellar' ? .85 : .8) : this.inside === 'cellar' ? .6 : this.inside ? .68 : null;
    // past the cabin with empty hands: the path leads back to it
    if (!this.choice && !this.inside && this.s > S.cabin + 17 && this.breakT <= 0) { this.loops++; C.open = Math.min(1, C.open + .3); this.at(.3, () => { C.opened = false; this.moveDoor(C.open); if (!this.gone('window')) this.lamp(1); }); this.shift(S.cabin - 22, 'back to the cabin'); if (this.loops > 1) this.at(3, () => this.goal('Go in.')); return; }
    if (this.inside === 'cabin') {
      C.in += dt; if (!C.trap && !this.choice && C.in > 3 && !this.gone('trap')) { const T = { x: 7.65, y: .1, z: 2.6 }; if (C.in > 5 || !f.inView(T.x, T.y, T.z, .75)) this.openTrap(); } if ((C.trap || this.gone('trap')) && C.in > 26 && !this.choice && !C.hint) { C.hint = 1; this.goal('Look in the cellar.'); }
      this.idle(dt, this.choice ? 40 : 75, () => this.carryIn());
    } else if (this.inside === 'cellar') {
      if (!C.cellar) { this.goal('', '', 0); f.silence(12); } C.cellar += dt; if (!this.choice) { if (C.cellar > 40 && !C.hint2) { C.hint2 = 1; this.goal('Take one.'); } if (C.cellar > 112 && !C.slide) { C.slide = 1; const r = this.relic('scarf'); this.sound('cloth_wet', { pos: r.pos, gain: 1.3 }); f.told('the scarf slides', .6, 5); if (r.mesh) f.act(.7, k => { r.mesh.position.y -= k * .05; }); this.at(3.2, () => { if (!this.choice) this.take('scarf', true); }); } }
      if (this.choice) { this.idle(dt, 48, () => this.carryIn()); this.overhead(dt); if (!C.changed && (C.after = (C.after || 0) + dt) > 4) this.change(); }
    }
    if (this.choice && !this.inside && !P.inCabin(p.pos.x, p.pos.z, .7)) { this.setPhase('hunt'); this.keep('hunt'); this.H = { stage: 'quiet', T: 0, wait: 15, glimpses: 0, met: 0 }; this.clock += HM(0, 19); f.silence(18); this.maxS = this.s = P.sOf(p.pos.x, p.pos.z); }
    if (this.choice && was !== this.inside && this.inside === 'cabin') this.seen2 = true;
  }
  idle(dt, secs, fn) { const p = this.G.player; if (p.moving > .2) this.stillT = 0; else if ((this.stillT = (this.stillT || 0) + dt) > secs) { this.stillT = 0; fn(); } }
  relic(id) { const r = this.W.cabin?.relics?.[id]; return { id, mesh: r?.mesh, raw: r, pos: r?.pos || V(...SPOT[id]) }; }
  take(id, given) {
    if (this.choice) return; const T = THINGS[id], r = this.relic(id); this.choice = id; this.took(r.raw); this.sound({ mask: 'mask_rattle', scarf: 'cloth_wet', bell: 'bell', photo: 'pickup' }[id], { gain: .9 }); MEM.choice = id; this.pickOne(); this.fear.told('takes the ' + id, .5, 6);
    this.at(.15, () => this.say(T.told, 4.6)); this.C.steps = 0; this.C.walk = { t: -6.8, x: 4.2, z: 6.6, n: 0, near: 0 }; this.fear.silence(30); this.W.markShadowsDirty();
  }
  // Somebody crosses the floor above, slowly, and stops over your head. When you go up there is nobody.
  overhead(dt) {
    const Q = this.C.walk, p = this.G.player.pos; if (!Q || Q.done) return; if ((Q.t += dt) < 0) return; const dx = p.x - Q.x, dz = p.z - Q.z, d = Math.hypot(dx, dz);
    if (d > .5 && Q.t < 16) { Q.x += dx / d * 1.05 * dt; Q.z += dz / d * 1.05 * dt; if ((Q.step = (Q.step || 0) - dt) <= 0) { Q.step = .78 + Math.random() * .16; if (!Q.n++) this.fear.told('steps overhead', .8, 14); this.sound('floor_step', { pos: { x: Q.x, y: .02, z: Q.z }, gain: 1.5 }); this.W.shake(.35); this.W.dust?.(Q.x, Q.z); } }
    else if ((Q.near += dt) > .8) { Q.done = true; this.sound('floor_step', { pos: { x: p.x, y: .02, z: p.z }, gain: 1.6, rate: .82 }); this.W.shake(.35); this.W.dust?.(p.x, p.z); this.fear.silence(9); }
  }
  // The cabin is not as you left it
  // Two things while you are below; then one more now and then, always behind your back.
  change() { const C = this.C; C.changed = true; C.todo = ['footprints', pick(['photos', 'coats', 'relics']), ...shuffle(['stove', 'bed', 'hanging', 'relics', 'coats'])]; C.next = 0; for (let i = 0; i < 2; i++) this.wrong(C.todo.shift()); this.lamp(1); this.snap('door', 1); this.W.markShadowsDirty(); }

  // ---------- hunted ----------
  // Quiet, two glimpses, then it comes. Between s 372 and the hatch it lets go once, and you may think that was it.
  runHunt(dt) {
    const { G } = this, p = G.player, H = this.H, h = this.hunter, f = this.fear, s = this.s; if (!h || !H) return; H.T += dt; H.all = (H.all || 0) + dt; this.nature = 0; const tired = clamp((H.all - 170) / 150);        // a long hunt lets go sooner and rests longer
    const cow = h.name === 'cow', her = h.name === 'mourner', twin = BY[h.name] === 'photo'; if (!p.torchOn && p.moving < .12) this.darkT = (this.darkT || 0) + dt; else this.darkT = Math.max(0, (this.darkT || 0) - dt * 2);
    const bog = s > S.bog0 - 8 && s < S.bog1 + 2, valley = s >= S.bog1 + 5 && s < S.stones + 6 && !H.let && !(H.R?.run > 4);
    if (s > AT.bog && this.checkpoint.id === 'hunt' && !p.exposed && (!h.active || h.seen < .5)) this.keep('bog'); if (s > AT.hatch && this.checkpoint.id !== 'hatch' && (!h.active || f.dist(h.pos) > 9)) this.keep('hatch');
    if (twin) this.enough(dt, h);
    this.lid(); if (h.name === 'guest') this.stepNearer(h); if (this.runner(dt)) return;
    if (valley) { H.let = true; H.stage = 'let'; H.T = 0; H.wait = 10; h.leave(); f.relief = 16; }
    if (bog && s > S.bog0 + 3 && H.stage !== 'hunt') this.runBog(dt); else if (H.stage === 'quiet') this.firstSight(dt);
    else if (H.stage === 'next' || H.stage === 'let') {
      if (h.active && !f.ghost) { if (H.T > 7 && !f.inView(h.head.x, h.head.y, h.head.z, .5) || H.T > 22) h.despawn(); }
      else if (H.T > H.wait && !f.ghost && !(s > S.bog0 - 16 && s < S.bog1 + (cow ? 2 : 5.2)) && (H.stage === 'next' || s > S.stones - 6 || H.T > 26)) { if (cow && (H.met || s > S.bog1)) this.cowRest(H, s); else if (!(her && h.waits >= 2)) this.loose(H.hid ? 11 : s > S.bog1 ? 13 : 17); }
    } else if (H.stage === 'hunt' && this.G.t < (H.enter || 0) && h.active) { H.T = 0; if (h.mode === 'show' && f.noticed(h, .8)) H.saw = (H.saw || 0) + dt; if (h.name === 'cow' && !this.G.player.running) { h.seen = Math.min(h.seen || 0, .1); if (h.mode === 'show' && this.G.t - H.t0 < 13) H.enter = Math.max(H.enter, this.G.t + .5); } }                        // it is making its entrance
    else if (H.stage === 'hunt') {
      if (H.passed === 1) { H.passed = 2; H.T = 0; H.wait = 30; H.stage = 'next'; if (h.active) h.leave(); f.note('it has run past'); }
      else if (!h.active) { H.stage = 'next'; H.T = 0; H.wait = twin ? 30 : rnd(9, 15); }                                       // it went by itself: it will be back
      else if (her && ['cross', 'off'].includes(h.mode)) { f.busy = Math.max(f.busy, 2.5); H.T = Math.min(H.T, 40); }                                       // her wait beside you in the dark has its own shape and its own end
      else if (her && ['turn', 'come', 'search'].includes(h.mode) && H.T < 140) { /* she is looking for you: let her finish */ }
      else if (bog && s > S.bog0 + 3 && h.seen < .7) { h.leave(); H.stage = 'next'; H.T = 0; H.wait = 12; }                    // on the boards nobody hunts you. Worse than that
      else if (cow && H.met === 1 && H.ahead && !(H.ran ||= this.G.player.running) && h.mode !== 'show' && H.T > 1.5) { h.leave(); if ((H.saw || 0) < .7 && !H.again && s < 306) { H.again = 1; h.despawn(); Object.assign(H, { stage: 'quiet', met: 0, ahead: 0, b2: G.t }); f.note('unseen', h.name); return; } H.stage = 'next'; H.T = 0; H.wait = rnd(14, 18); f.note('leaves'); }     // it has shown itself; who did not run is left alone this once
      else if (her && H.T > lerp(34, 22, tired) && !(this.darkT > .3) && ['wander', 'pass'].includes(h.mode) && h.seen < .3) { this.darkT = 0; h.leave(); H.stage = 'next'; H.T = 0; H.wait = rnd(12, 18) + 10 * tired; f.note('leaves'); }
      else if (H.T > lerp(62, 30, tired) && h.seen < .5 && f.dist(h.pos) > 6 || H.T > 105 && h.seen < .8) { h.leave(); H.stage = 'next'; H.T = 0; H.wait = (twin ? 30 : rnd(12, 18)) + 14 * tired; f.note('leaves'); }
      // The first time, it shows what it does: the light goes out, it runs at you, and past
      else if (twin && H.met === 1 && !H.passed && H.T > 3 && (h.spotted > .8 || h.mind === 'dark' || (H.T > 26 || s > S.bog0 - 16) && f.dist(h.pos) < 30)) { const n = this.safe(() => h.pass?.()); if (n) { H.passed = 1; H.enter = G.t + n; f.busy = n + 8; f.told('it runs past you', .95, 16); } else if (h.mind === 'dark') { H.passed = 2; h.leave(); H.stage = 'next'; H.T = 0; H.wait = 30; } }
      else if (f.dist(h.pos) > (BY[h.name] === 'photo' ? 70 : 48)) { h.despawn(); H.stage = 'next'; H.T = 0; H.wait = 3; }
    }
  }
  // Nobody stands in the dark behind a tree for more than twenty seconds because of him: he has come by then, or he goes
  enough(dt, h) {
    const p = this.G.player, X = this.H || this.O; if (p.torchOn) { if ((X.lit = (X.lit || 0) + dt) > 1.5) X.off = 0; return; } X.lit = 0; if (!h.active || h.state !== 'hunt') { X.off = 0; return; }
    if (this.H && X.met === 1 && !X.passed && (X.off || 0) > 12 && h.mind !== 'dark' && !h.runner && (X.tryT = (X.tryT || 0) - dt) <= 0) { X.tryT = 1; const n = this.safe(() => h.pass?.()); if (n) { X.passed = 1; X.enter = this.G.t + n; X.off = 0; this.fear.busy = n + 8; this.fear.told('it runs past you', .95, 16); return; } }
    if ((X.off = (X.off || 0) + dt) > 20 && !['dark', 'past', 'show'].includes(h.mind) && !h.runner) { X.off = 0; h.leave(); this.fear.note('leaves', 'twenty seconds'); if (this.H) Object.assign(X, { stage: 'next', T: 0, wait: 30 }); }
  }
  // The last stretch to the hatch: each time you look round it is a step nearer than it was the time before. It moves only while you look away, and never past six metres
  stepNearer(h) {
    const H = this.H, f = this.fear, p = this.G.player, q = h.pos; if (H.stage !== 'hunt' || h.state !== 'hunt' || h.act || h.runner || this.s < S.stones || p.running) { H.gap = 0; return; }
    const d = f.dist(q); if (h.watching) { H.look = 1; H.gap = Math.min(H.gap || d, d); return; } if (!H.look || !(h.unseen > .4)) return; H.look = 0; const to = Math.max(6, H.gap - 1.5); if (d - to < .4 || d > 16) return;
    const k = to / d, x = p.pos.x + (q.x - p.pos.x) * k, z = p.pos.z + (q.z - p.pos.z) * k; if (!P.free(x, z, .35) || f.inView(x, f.y(x, z) + 1.4, z, .5)) return; q.x = x; q.z = z; delete q.way; H.gap = to; f.note('nearer', to.toFixed(1) + ' m');
  }
  // Her wet prints are the end of the second wait: nothing else is heard until five seconds after you have seen them, or nine after she has gone
  prints(s) {
    const H = this.H, h = this.hunter, t = this.G.t; if (h.name !== 'mourner' || s > S.hatch - 4) return false; if (h.C?.n === 2) { H.wet = t; return true; } if (!H.wet) return false;
    return h.printsAt > 0 ? t < h.printsAt + 5 : t < H.wet + (h.printsAt === undefined ? 5 : 9);
  }
  // the way down: ajar as you come, never open
  lid() {
    const H = this.H, s = this.s, q = P.SITES.hatch, p = this.G.player.pos, k = this.W.places?.hatch; if (s > S.hatch - 16 && !H.told && !this.prints(s)) { H.told = 1; k?.set?.(.45, .8); k?.glow?.(1); this.fear.told('the hatch', .5, 6); this.sound('steel_lid', { pos: { x: q.x, y: 0, z: q.z }, gain: 1.2 }); }
    if (Math.hypot(p.x - q.x, p.z - q.z) < 5) H.goal = 1; if (s > S.hatch + 11) this.shift(S.hatch - 9, 'back to the hatch');
  }
  // The first minute after the cabin. Everybody gets something to see within fifteen seconds; what it is depends on who hunts
  firstSight(dt) {
    const { G } = this, H = this.H, h = this.hunter, f = this.fear, s = this.s, next = w => { H.stage = 'next'; H.T = 0; H.wait = w; }; H.ask = (H.ask || 0) - dt;
    if (h.name === 'mourner') { // she kneels by the path, crying, with her back to you. You have to pass her
      f.busy = Math.max(f.busy, 2); const K = H.knelt; if (!K) { if (H.T > 1.5 && H.ask <= 0) { H.ask = .5; const q = h.kneelBy?.(s); if (q) { h.appear(q.x, q.z, { pose: 'kneel', exact: true }); H.knelt = { s: P.trail(q.x, q.z).s, t: G.t }; f.note('kneels by the path', h.name); } } if (s > 292 || H.T > 60) next(4); return; }
      const see = h.active && f.noticed(h, .85); if (see && (K.n = (K.n || 0) + dt) > 1 && !K.told) { K.told = 1; f.note('seen', 'the mourner, kneeling'); f.felt(.65, 14); } if (G.t - K.t > 60 && h.active && h.state !== 'leave') h.leave(); if (!h.active || s > K.s + 8 && !f.inView(h.head.x, h.head.y, h.head.z, .5) || G.t - K.t > (K.told ? 40 : 26) && !see) { h.despawn(); H.glimpses = 1; next(7); } return;
    }
    if (h.name === 'cow') { // a bell, a bell nearer, nothing; then the skull, low, over the path
      if (H.T > 6 && !H.shook) { H.shook = 1; f.force('treeShakes'); } if (s > 274 && !H.b1) { H.b1 = 1; f.busy = 16; for (const t of [0, 1.4]) this.at(t, () => this.sound('bell', { pos: f.near(25, -11, 1.3), gain: 1.3 })); f.told('a bell', .5, 14); }
      if (s > 281 && !H.b2) { H.b2 = G.t; f.busy = 16; this.sound('bell', { pos: f.near(14, -8, 1.3), gain: 1.5 }); f.told('the bell, nearer', .6, 14); f.silence(14); } if (s > (H.again ? 314 : 303)) return next(1);
      if (H.b2 && G.t - H.b2 > 3 && H.ask <= 0) { H.ask = .4; const q = f.spot(15, 20, false) || P.beside(s - 16, 3); h.appear(q.x, q.z, { pose: 'stand' }); h.hunt(f.pressure); if (this.safe(() => h.ahead(undefined, true))) { Object.assign(H, { stage: 'hunt', T: 0, met: 1, ahead: 1, hid: 0, t0: G.t, enter: G.t + 8 }); f.last = G.t; f.note('steps out ahead', h.name); } else h.despawn(); } return;
    }
    if (BY[h.name] === 'photo') { // a light between the trunks, thirty metres off
      const L = H.light; if (!L) { if (H.T > 2.5 && H.ask <= 0) { H.ask = .5; const n = h.lesson && s > 256 && this.safe(() => h.lesson()); if (n) { H.light = { t: 0, n: 0, end: n }; f.busy = n + 5; f.last = G.t; f.note('his light, a click, and steps across the path', h.name); return; } const q = !h.lesson && h.sight?.(); if (q) { h.appear(q.x, q.z, { pose: q.pose || 'far' }); H.light = { t: 0, n: 0 }; f.note('a light between the trunks', h.name); } } if (s > 290 || H.T > 40) next(1); return; }
      f.busy = Math.max(f.busy, 3); L.t += dt; if (L.end) { if (h.lessonOn && L.t > 1 && !L.told) { L.told = 1; f.felt(.7, 12); } if (!h.active && !h.lessonOn || L.t > L.end + 8) { if (h.active) h.leave(); H.glimpses = 1; next(9); } return; } const e = h.lens || h.head; if (h.active && f.inView(e.x, e.y, e.z, .75) && (L.n += dt) > 1 && !L.told) { L.told = 1; f.note('seen', 'a light between the trunks'); f.felt(.6, 10); } if (h.active && h.state !== 'leave' && (L.n > 2.2 || L.t > 16 || f.dist(h.pos) < 13)) h.leave(); if (!h.active || L.t > 22) { H.glimpses = 1; next(7); } return;
    }
    // far off, dark, upright, where the path makes you look. The second time half behind a trunk
    if (H.glimpses < 2 && !f.ghost && !h.active && H.ask <= 0 && (H.glimpses ? H.T > 8 && s > 274 : H.T > 4)) { H.ask = .6; const q = !H.glimpses && h.sight?.() || f.spot(12, 14.5, true); if (q && f.show(h, q, { life: 11, watch: 1.6, hard: true, dark: true, wide: .9, pose: H.glimpses ? 'tree' : q.pose || 'far' })) { f.last = G.t; f.ghost.on = ok => { H.T = 0; if (ok) { H.glimpses++; f.felt(.62, 6); if (H.glimpses === 1) this.voice(h); } else H.missed = (H.missed || 0) + 1; }; } }
    if (!f.ghost && (H.glimpses > 1 && H.T > 8 || s > 294 || H.T > 45 || H.missed > 4)) next(1);
  }
  // Running is heard, and it is no way out: after five seconds of it in one hunt it stands where you are going. The sign, the wait and the hand are its own (intercept). A sprint costs nothing
  runner(dt) {
    const p = this.G.player, H = this.H, h = this.hunter, f = this.fear, s = this.s, R = H.R ||= { run: 0, ask: 0, n: 0 }, was = R.on; R.run = p.running && p.moving > .4 ? R.run + dt : Math.max(0, R.run - dt * .14); R.ask -= dt;
    if (h.runner || was && (R.T += dt) < .5) { if (!was) { R.on = 1; R.T = 0; } f.busy = Math.max(f.busy, 3); H.T = 0; return true; } if (was) { R.on = 0; R.run = Math.min(R.run, 1.5); H.stage = h.active ? 'hunt' : 'next'; H.T = 0; H.wait = 4; H.enter = 0; f.note('runner', 'it is over'); return false; }
    if (R.run < (R.n ? 5 : 6) || R.ask > 0 || h.lessonOn || !h.intercept || s > S.hatch - 5 || s > S.bog0 - 6 && s < S.bog1 + 1 || H.knelt && H.stage === 'quiet' && h.active || H.passed === 1 || this.G.t < (H.enter || 0) || ['dark', 'past'].includes(h.mind) || ['come', 'charge', 'show', 'cross'].includes(h.mode) && h.active) return false; R.ask = 1;
    if (f.ghost) { if (f.ghost.h.active && f.noticed(f.ghost.h)) return false; f.ghost.h.despawn(); f.ghost = null; } if (h.active && h.state !== 'hunt') { if (f.noticed(h)) return false; h.despawn(); }
    if (!h.active) { const q = f.spot(16, 24, false) || P.beside(s - 18, 3); h.appear(q.x, q.z, { pose: 'stand', lamp: false }); } h.hunt(f.pressure);
    // the double's first is the harmless one, for runners too
    if (BY[h.name] === 'photo' && !H.passed && !H.met) { const n = this.safe(() => h.pass?.()); if (n) { Object.assign(H, { stage: 'hunt', T: 0, met: 1, passed: 1, enter: this.G.t + n }); R.run = 2; f.busy = n + 6; f.note('it runs past the runner', h.name); f.felt(.95, 14); return true; } }
    if (!this.safe(() => h.intercept())) { H.stage = h.active ? 'hunt' : 'next'; return false; }
    R.on = 1; R.T = 0; R.n++; H.stage = 'hunt'; H.T = 0; H.hid = 0; H.met = (H.met || 0) + 1; f.busy = 6; f.note('it stands where you run', h.name); f.felt(.75, 10); return true;
  }
  // between two hunts of the cow: once the bell on either side of you; once its breath, close behind, and after that it comes
  cowRest(H, s) {
    const f = this.fear, t = this.G.t; if (!H.bells) { H.rung = t; return this.bells(H); } if (t - H.rung < 9 || s < 388 || H.last) return;
    if (!H.close) { H.close = t; this.sound('cow_breath', { pos: f.back(3, .5, 1.9), gain: 1.3 }); f.told('breath, close behind', .8, 12); f.silence(9); } else if (t - H.close > 5) { H.last = 1; this.loose(13); }
  }
  // It has gone by, and you did not see it: the bell on one side, nothing, the bell on the other. Whoever runs in between has called it
  bells(H) {
    const f = this.fear, a = f.trailSide(), n = f.near(5 * f.way, a * 13, 1.2), m = f.near(7 * f.way, -a * 12, 1.2); H.bells = 1; f.busy = 14; f.silence(16); for (const t of [0, 1.3, 2.3]) this.at(t, () => this.sound('bell', { pos: n, gain: 1.5 - t * .2 })); f.told('the bell, on one side', .6, 10);
    let ran = 0; f.act(7, (k, dt, T) => { if (T > 2.5 && this.G.player.running && (ran += dt) > .5) { this.loose(16); return true; } }, () => { if (ran <= .5) { this.sound('bell', { pos: m, gain: 1.5 }); f.note('and on the other'); } });
  }
  // The boards. Steps behind you; you turn: nobody. You turn back: a face, low, to the left of the boards, for a second. Later, once, somebody far on along them.
  runBog(dt) {
    const f = this.fear, H = this.H, h = this.hunter, Q = H.bog ||= { n: 0, t: 0 }, s = this.s; Q.t += dt;
    if (h.active && !f.ghost) { if (!f.noticed(h) && Q.t > 2 || Q.t > 12) h.despawn(); return; }
    if (Q.n === 0 && s > S.bog0 + 9) { Q.n = 1; Q.t = 0; f.silence(14); for (let i = 0; i < 5; i++) this.at(i * .62, () => f.play('step_board', f.back(10 - i * 1.15, 0, .2), .95)); f.told('steps on the boards', .7, 9); f.busy = 24; }
    else if (Q.n === 1) { if (f.looksBack) Q.back = 1; if (Q.t > 3.2 && (Q.back && !f.looksBack || Q.t > 11)) { const at = P.beside(clamp(s + 6, 0, S.bog1 - 2), -4.6), pose = { guest: 'low', mourner: 'kneel', cow: 'graze', double: 'back', visitor: 'back' }[h.name]; if (f.show(h, at, { life: 7, watch: 3.2, hard: true, pose, wide: .7 })) { Q.n = 2; Q.t = 0; const w = h.pos; f.ghost.on = ok => ok && f.felt(.8, 12); f.ghost.off = () => { const pos = { x: w.x, y: 0, z: w.z }; this.at(.4, () => f.play('splash', pos, 1)); }; } } }
    else if (Q.n === 2 && BY[h.name] === 'photo') Q.n = 3; else if (Q.n === 2 && h.name === 'cow') { if (s > 354) { Q.n = 3; Q.t = 0; f.fail(.45, 1); this.at(.17, () => { if (f.show(h, P.at(this.s + 7), { life: 14, watch: 3.6, hard: true, blink: true, pose: 'over' })) { f.ghost.under = 1; f.ghost.on = ok => ok && f.felt(.8, 12); } }); } } else if (Q.n === 2 && s > S.bog0 + 27 && Q.t > 13) { const d = 11.6 + Math.random() * 1.8; if (s + d < S.bog1 + 6 && f.show(h, P.at(s + d), { life: 14, watch: h.name === 'guest' ? 1.5 : 3.6, hard: true, blink: true, pose: { mourner: 'back', guest: 'boards' }[h.name] || 'far' })) { Q.n = 3; Q.t = 0; f.ghost.on = ok => ok && f.felt(.8, 12); if (h.crowd) h.crowd([[-2.5, 2.3], [2.6, -1.9], [5.2, 1.7], [-1, 4.4], [.5, -3.8], [1.8, 7], [2.4, -6.4], [3.6, 3.2], [4.6, -4.4], [5.8, 5.6], [6.6, -8], [7.4, 2.8], [8.4, -3.4]].map(([a, o]) => P.beside(s + d + a, o)).filter(q => P.free(q.x, q.z, .4)).map(q => ({ x: q.x, z: q.z }))); } else if (s + d >= S.bog1 + 6) Q.n = 3; }
  }
  // Let it loose: never where you are looking
  loose(d) {
    const f = this.fear, h = this.hunter, H = this.H || this.O, twin = BY[h.name] === 'photo'; if (h.name === 'mourner') d = Math.max(d, 20); if (twin) d = Math.max(d, 28); let q = null; for (let i = 0; i < 4 && !q; i++) q = f.spot(d * .85, d * 1.2, false) || f.spot(d * .7, d, false); if (!q) { const b = P.beside(clamp(this.s - d, 2, P.LENGTH - 2), 2.5); q = { x: b.x, z: b.z }; } if (h.name === 'mourner') { const a = P.beside(clamp(this.s + d * 1.05, 2, P.LENGTH - 6), rnd(-1.5, 1.5)); if (!f.inView(a.x, f.y(a.x, a.z) + 1.4, a.z) || !this.G.player.torchOn) q = { x: a.x, z: a.z }; }
    h.appear(q.x, q.z, { pose: h.name === 'mourner' ? 'back' : 'stand' }); if (twin && (H.ahead || this.G.phase !== 'hunt')) this.safe(() => h.along?.(undefined, 30)); h.hunt(f.pressure); if (h.name === 'cow' && (H.ahead || this.G.phase !== 'hunt')) h.shown = true; H.hid = 0; if (twin && this.G.phase === 'hunt' && !H.ahead && this.safe(() => h.ahead?.(28, 40))) { H.ahead = 1; f.note('a torch ahead', h.name); } if (this.G.phase === 'hunt') { const cow = h.name === 'cow'; if (cow ? h.ahead && !H.ahead : f.style === 'run' && h.ahead) { const ok = this.safe(() => (cow ? h.ahead() : h.ahead(9, 20))); if (cow && ok) { H.ahead = 1; H.t0 = this.G.t; H.enter = this.G.t + 8; f.note('steps out ahead', h.name); } } }      // whoever runs, runs into it
    H.stage = this.H ? 'hunt' : 'run'; H.T = 0; H.met = (H.met || 0) + 1; f.note('hunt ' + H.met, h.name); f.last = this.G.t;
  }
  // Whoever is only standing there does not stand to be looked at: some seconds, and it goes in behind the trees. The guest and the double see to that themselves
  stare(dt) {
    const f = this.fear, G = this.G; if (!['walk', 'hunt', 'home'].includes(G.phase) || f.backlit) return;
    for (const h of G.aliens) {
      if (!h.active || h.grabbing || h.state !== 'stand' || h.pose === 'kneel' || f.ghost?.h === h || h.name === 'guest' || BY[h.name] === 'photo' || !f.noticed(h, .85)) { h.starT = Math.max(0, (h.starT || 0) - dt * .4); continue; }
      if ((h.starT += dt) > 4.8) { h.starT = 0; h.leave(); f.note('hides', h.name); }
    }
  }
  voice(h) { const n = { guest: 'guest_bells', mourner: 'mourner_weep', cow: 'bell' }[h.name] || 'step_other'; this.sound(n, { pos: h.head.clone(), gain: 1.6 }); }

  // ---------- below ----------
  down() {
    const { G } = this, p = G.player, H = this.H, h = this.hunter, f = this.fear, k = this.W.places?.hatch, near = h?.active && h.state === 'hunt' ? f.dist(h.pos) : 99; if (this.busy) return;
    // it is no refuge while somebody is at your heels: once, for two seconds, the lid does not give
    if (H && near < 10 && near > 5 && !H.stuck) { H.stuck = G.t; f.told('the lid does not give', .85, 8); this.snd('lid_stuck', 'door_locked', { gain: 1 }); for (const t of [0, 1.2]) this.at(t, () => { G.fx.shake = Math.max(G.fx.shake, .2); k?.set?.(.5, 6); this.at(.18, () => k?.set?.(.45, 6)); }); } if (H?.stuck && G.t - H.stuck < 2.2) return;
    this.heels = near < 22; k?.set?.(1, 2.4); this.busy = true; p.frozen = true; this.fadeTo = 1; for (let i = 0; i < 4; i++) this.at(.5 + i * .55, () => this.sound('ladder', { gain: .9 })); this.at(.55, () => { if (!this.dead) this.hunter?.despawn(); }); this.at(2.9, () => { this.sound('steel_lid', { gain: 1.3 }); G.fx.shake = .3; this.W.places?.hatch?.set?.(0); }); this.at(4.6, () => this.enterBelow());
  }
  enterBelow(fresh) {
    const { G } = this, p = G.player, b = this.W.below; this.setPhase('below'); this.H = null; this.s = this.maxS = S.hatch; this.off = 0; this.busy = false; this.fadeTo = 0; if (fresh) this.setClock(S.hatch); else this.clock += HM(0, 26); this.inside = 'below'; p.frozen = false; const d = b?.down?.pos || { x: P.LADDER_IN.x + .5, z: P.LADDER_IN.z };
    p.teleport({ x: d.x, z: d.z, level: -1, yaw: -Math.PI / 2 }); this.last = { ...p.pos }; p.torchOn = false; b?.light?.(1); b?.enter?.(); this.B = { T: 0, stage: 'look', ring: 0, rung: 0, out: false, n: 0, n2: 0, idle: 0 }; this.keep('below'); { const n = this.night.dark; if (n) { b?.pens?.[0]?.lamp?.(.5); b?.pens?.[n]?.lamp?.(0); } b?.out?.shadow?.(0); } this.fear.told('below', .3, 6); G.pipe.cut?.();
    this.others.forEach((h, i) => { const q = b?.pens?.[i], n = P.PENS[i], x = q?.x ?? (n.x0 + n.x1) / 2, z = q?.z ?? 9; h.appear(x, z, { level: -1, pose: 'pen', yaw: Math.PI }); });
    if (!fresh && this.heels && G.audio.bank?.lid_above) this.at(2.2, () => this.sound('lid_above', { pos: { x: P.LADDER_IN.x, y: 0, z: P.LADDER_IN.z }, gain: 1 })); else if (!fresh) this.at(3.5, () => { for (let i = 0; i < 3; i++) this.at(i * .8, () => this.sound('pound', { pos: { x: P.LADDER_IN.x, y: .1, z: P.LADDER_IN.z }, gain: 1.2 })); });
  }
  runBelow(dt) {
    const { G } = this, p = G.player, B = this.B, b = this.W.below, f = this.fear; B.T += dt; const room = P.roomAt(p.pos.x, p.pos.z, p.pos.y)?.id, phone = b?.phone?.pos || V(...SPOT.phone); this.s = S.hatch + 4; this.off = 0;
    this.aim = B.stage === 'look' ? (room === 'control' ? .62 : .5) : B.stage === 'open' ? .95 : .7; G.audio.set('neon', B.dark ? 0 : .5); G.audio.set('vent', B.dark ? .1 : .4);
    if (B.stage === 'look' && B.T > 40 && !B.goal) { B.goal = 1; this.goal(B.tried ? 'Find what opens it.' : 'Find the way out.'); } if (room === 'control') B.in = (B.in || 0) + dt;
    if (B.stage === 'look' && !B.answered && (B.in > 4 || B.T > 50)) { if ((B.ring -= dt) <= 0) { B.ring = 4.2; B.rung++; b?.phone?.ring?.(true); this.sound('phone', { pos: phone, gain: 1.4 }); if (B.rung === 1) f.told('phone', .55, 10); } }
    if (B.stage === 'look' && B.T > 170) this.pull(true);                                                     // nobody touches it: it goes down by itself
    { const k = b?.out?.k || 0; G.audio.set('gate_motor', k > 0 && k < 1 ? 1 : 0); }
    if (!B.lit && p.pos.x > PENS_X[this.night.dark] && p.pos.z > 5.8) { B.lit = 1; const n = this.night.dark, q = b?.pens?.[n]; if (n === 1 && !q?.opened) { q?.lamp?.(.36); this.sound('relay', { pos: q?.pos, gain: .9 }); } if (n < 2) this.at(.6, () => { if (!q || q.level === undefined || q.level > .05) f.told('a light comes on', .5, 6); }); }        // the first of them (below.js lights it) or, on another night, the second, is dark until you are beside it
    if (B.stage === 'pulled') this.waitBelow(dt); if (B.stage === 'open') this.runLoose(dt);
    const v = this.alien('double'); if (v && B.stage === 'look') v.turned = room === 'control' || !!v.turned;                 // it faces you when you come back out
  }
  answer() {
    const B = this.B, f = this.fear, b = this.W.below, still = () => this.G.phase === 'below' && this.B?.stage === 'look'; B.answered = true; b?.phone?.ring?.(false); this.sound('relay', { gain: .5 });
    if (this.gone('voice')) { // nobody speaks tonight: only somebody walking, in a corridor like the one behind you, and he stops
      this.at(.4, () => { if (this.G.audio.bank?.phone_steps) this.sound('phone_steps', { gain: .5 }); else [0, .72, 1.4, 2.15, 2.8, 3.1].forEach((t, i) => this.at(.6 + t, () => this.sound('step_concrete', { gain: .32 + i * .03, rate: .94 }))); }); this.at(1.6, () => f.told('steps in the telephone', .7, 14));
    } else { this.at(.4, () => { this.sound('tannoy', { gain: .5 }); this.sound('_in', { gain: 1 }); }); this.at(1.5, () => this.sound('_out', { gain: 1 })); this.at(2.4, () => { this.say(`“${LINE}”`, 2.8); f.told('your own voice', .75, 14); }); this.at(5, () => this.sound('relay', { gain: .6 })); }
    // then the light inside your car, on the screen before you, and after it the corridor goes dark towards you, one lamp after another
    this.at(6.4, () => { if (still()) { b?.screenCar?.(2); f.note('a light in your car, on the screen', 'story'); } }); this.at(9.2, () => { if (still() && b?.darken) { b.darken(); f.told('the corridor goes dark', .6, 10); } });
  }
  // AVAA KAIKKI
  pull(alone) {
    const { G } = this, p = G.player, B = this.B, b = this.W.below, f = this.fear; if (B.stage !== 'look') return; B.stage = 'pulled'; B.T = 0; b?.phone?.ring?.(false); if (b?.lever?.pull) b.lever.pull(); this.sound('lever', { pos: b?.lever?.pos, gain: 1.3 }); f.told(alone ? 'the lever goes down by itself' : 'lever', .6, 8); this.goal('', '', 0);
    this.at(.4, () => this.sound('relay', { gain: 1 })); this.at(.6, () => this.sound('buzzer', { gain: 1 }));
    [1.4, 3.4, 5.4].forEach((t, i) => this.at(t, () => { b?.pens?.[i]?.open?.(); this.sound('pen_open', { pos: b?.pens?.[i]?.pos || { x: 5.8 + i * 2.6, y: -1.3, z: 7.8 }, gain: 1.4 }); }));
    // dark at once after the buzzer. When the light is back one of them stands at the far end of the corridor, and its pen is empty
    B.walk = this.others.slice().sort((a, b) => (a.name === 'cow') - (b.name === 'cow') || (this.night.corridor ? Math.random() - .5 : 0)); B.x = null; B.q = 0; const h = B.walk[0], pen = this.others.indexOf(h);
    this.at(1, () => { B.dark = true; b?.light?.(0); this.sound('relay', { gain: .9 }); }); this.at(1.3, () => { b?.pens?.[pen]?.empty?.(); h.appear(Math.min(4.6, p.pos.x - 4), 6.8, { level: -1, pose: 'stand', yaw: Math.PI / 2 }); }); this.at(1.8, () => { B.dark = false; b?.light?.(1); f.note('stands in the corridor', h.name); });
    // then the light goes from that end towards you, and only the red lamp by the ladder is left
    this.at(3, () => { f.silence(9); b?.red?.(1); if (b?.dieFrom) b.dieFrom('far', 2.6); else b?.light?.(0); this.sound('relay', { gain: .9 }); f.told('the lights die towards you', .5, 6); });
    // the way out opens by a slow motor
    const slow = b?.out?.open?.length > 0; this.at(4.6, () => { B.out = true; if (slow) { b.out.open(9); this.sound('relay', { pos: b.out.pos, gain: .8, rate: .55 }); } else b?.out?.open?.(); }); this.at(8.2, () => { if (this.G.phase === 'below' && this.G.player.stance === 'stand') this.goal('', `${key('C')}crouch`, 5); }); this.at(13.6, () => { if (this.G.phase === 'below') this.sound('steel_lid', { pos: b?.out?.pos, gain: .8 }); });
  }
  // The gate is still shut. Silence, then bare steps in the dark, which stop when you turn round. On a night without the second shadow they stop close behind you
  waitBelow(dt) {
    const B = this.B, f = this.fear, p = this.G.player, h = B.walk?.[0], back = -Math.sin(p.yaw) < -.25; if (!h) return;
    if (B.T > 5 && !B.gone) { B.gone = true; B.dark = true; h.despawn(); }
    const near = this.gone('shadow'); if (B.T > (near ? 5.7 : 6.2) && !back) { B.x ??= Math.max(3.8, p.pos.x - (near ? 5.2 : 9)); if ((B.q -= dt) <= 0 && B.x < p.pos.x - (near ? 1.5 : 4)) { if (!B.n2++) f.told('bare steps', .75, 7); B.q = near ? .5 : .62; B.x += .8; this.sound('step_concrete', { pos: { x: B.x, y: -2.6, z: 6.85 }, gain: 1.15, rate: 1.12 }); } }
    if (B.T > 6.5 && !B.sh) { B.sh = 1; this.beside(.3); }
    if (B.T > 8) { B.stage = 'open'; B.dark = true; B.next = .2; B.step = 0; }
  }
  // A second shadow by yours on the red wall. It only ever moves while the light is out
  beside(k) { if (this.gone('shadow')) return; this.W.below?.out?.shadow?.(k); if (k && this.W.below?.out?.shadow) this.fear.note('a shadow beside yours', k); }
  flick(k) { this.W.below?.flicker?.(this.G.settings.calm ? k * .3 : k); }
  // They only move while the light is out. Each time it comes back they are nearer.
  runLoose(dt) {
    const { G } = this, B = this.B, b = this.W.below, p = G.player; if (this.busy) return; B.next -= dt; if (B.next > 0) { if (B.next < .35) this.flick(1); return; }
    if (!B.dark) { B.dark = true; B.next = G.settings.calm ? .9 : 1.15 - B.step * .08; b?.light?.(0); this.sound('relay', { gain: .9 }); G.audio.hush?.(B.next, .05, .1); this.fear.note('dark'); return; }
    B.dark = false; B.step++; this.beside(B.step > 1 ? 1 : .6); B.next = Math.max(2.1, 3.7 - B.step * .28); b?.light?.(1); this.flick(0); const reach = [7.5, 5.4, 3.8, 2.6, 1.7, 0][Math.min(5, B.step - 1)], tx = clamp(p.pos.x, 3.8, 12.8), room = P.roomAt(p.pos.x, p.pos.z, p.pos.y)?.id;
    if (B.step > 5) { const h = B.walk[0]; h.appear(p.pos.x - Math.sin(p.yaw) * .9, p.pos.z - Math.cos(p.yaw) * .9, { level: -1 }); return h.catch(); }
    // first one stands in the open, then two, then three. Along the corridor, or in the doorway of the room you are in
    B.walk.slice(0, B.step > 3 ? 3 : B.step > 1 ? 2 : 1).forEach((h, i) => { let x = Math.max(3.8, tx - reach - i * .9), z = 6.45 + (i % 2) * .7; if (room === 'control' && reach < 4) { x = clamp(10.4 + i * .8, 9.7, 12.8); z = clamp(p.pos.z + reach * .8 + i * .5, 1, 5.3); } h.appear(x, z, { level: -1, pose: 'stand' }); }); this.sound('step_concrete', { pos: B.walk[0].head.clone(), gain: 1.2 }); this.fear.told('nearer ' + B.step, .8, 6); if (B.step === 3) this.fear.sting('stinger_small', .7);
  }
  up() {
    const { G } = this, p = G.player; if (this.busy) return; this.busy = true; p.frozen = true; this.fadeTo = 1; for (let i = 0; i < 4; i++) this.at(.4 + i * .5, () => this.sound('ladder', { gain: 1 })); this.at(1.6, () => this.sound('step_concrete', { pos: { x: 12, y: -2.6, z: 7 }, gain: 1.3 })); this.at(2.8, () => { this.sound('steel_lid', { gain: 1.2 }); for (const h of G.aliens) h.despawn(); this.W.places?.hatch2?.set?.(1); this.W.places?.hatch2?.glow?.(1); });
    this.at(3.6, () => { const q = P.at(AT.home); this.busy = false; this.fadeTo = 0; this.inside = null; p.frozen = false; p.teleport({ x: q.x, z: q.z, yaw: Math.atan2(-q.dx, -q.dz) }); p.torchOn = true; this.B = null; this.s = this.maxS = AT.home; this.last = { ...p.pos }; this.clock += HM(0, 14); G.audio.set('neon', 0); G.audio.set('vent', 0); G.audio.set('gate_motor', 0); this.W.below?.out?.shadow?.(0); this.setPhase('home'); this.keep('home'); this.fear.told('out', .25, 8); G.pipe.cut?.(); });
  }

  // ---------- home ----------
  // A quiet stretch to the fence. It lets you through and hums again behind you, and they stand along it. Then the humming stops.
  runHome(dt) {
    const { G } = this, p = G.player, O = this.O, f = this.fear, W = this.W, fence = W.places?.fence, F = P.at(S.fence), s = this.s; O.T += dt; const d = Math.abs(S.fence - s), hm = W.places?.home;
    if (O.stage === 'up') { this.nature = .55; hm?.window?.(1); fence?.hum?.(1); G.audio.set('fence', clamp(1 - d / 20)); if (s > S.fence - 9) { O.stage = 'gate'; O.T = 0; fence?.gate?.set?.(1); this.sound('relay', { pos: { x: F.x, y: 1, z: F.z }, gain: 1.3 }); f.told('the gate opens', .3, 6); } }
    // As you go through, the humming ends. Four seconds later the gate falls shut behind you, and nobody has touched it
    else if (O.stage === 'gate') { G.audio.set('fence', clamp(1.1 - d / 20)); if (s > S.fence + .7) { O.stage = 'shut'; O.T = 0; this.nature = 0; fence?.hum?.(0); G.audio.set('fence', 0); this.sound('relay', { pos: { x: F.x, y: 1, z: F.z }, gain: 1.6 }); f.silence(60); f.told('the humming stops', .75, 7); } }
    else if (O.stage === 'shut') { if (O.T > 4 && s > S.fence + 2 && !O.fell) { O.fell = G.t; const q = fence?.gate?.pos || { x: F.x, y: 1, z: F.z }; fence?.gate?.set?.(0, true); if (G.audio.bank?.gate_swing) this.sound('gate_swing', { pos: q, gain: 1 }); this.at(.8, () => this.snd('gate_fall', 'steel_lid', { pos: q, gain: 1.2 })); f.told('the gate falls shut', .7, 7); } if (O.fell && G.t - O.fell > 1) { O.stage = 'off'; O.T = 0; }
    } else if (O.stage === 'off') { if (O.T > 2.5) { O.stage = 'run'; if (BY[this.hunter.name] === 'photo') { G.audio.follow?.(.5); f.told('steps that are not yours', .6, 9); this.loose(24); } else this.overtaken(); } }
    else if (O.stage === 'run') {
      if (BY[this.hunter.name] === 'photo') this.enough(dt, this.hunter);
      if (['cross', 'off'].includes(this.hunter.mode)) { f.busy = Math.max(f.busy, 2.5); O.calm = 0; }
      // nobody gets to stand and stare on the last stretch: the torch goes out by itself, again and again
      if (this.hunter.state === 'hunt' && (['wander', 'pass'].includes(this.hunter.mode) && this.hunter.seen < .3 || this.hunter.mind === 'walk')) { if ((O.calm = (O.calm || 0) + dt) > (this.hunter.mind ? 20 : 12.5)) { O.calm = 0; this.hunter.leave(); f.note('leaves'); } }
      if (this.hunter.mind && this.hunter.state === 'hunt' && this.hunter.mind !== 'dark') { if ((O.kept = (O.kept || 0) + dt) > 30) { O.kept = 0; this.hunter.leave(); f.note('leaves'); } }      // it does not keep anybody behind a tree for ever
      if (this.maxS > (O.best || 0) + 1.5) { O.best = this.maxS; O.stall = 0; } else if (this.hunter.name !== 'guest' && !O.passed) { /* standing still, or behind a tree, is what the others ask of you */ } else if ((O.stall = (O.stall || 0) + dt) > 14) { O.stall = 14 - Math.max(3.5, 7 - (O.outs = (O.outs || 0) + 1) * .6); if (p.torchOn) { p.torchOn = false; this.sound('torch_click', { gain: .7 }); f.told('the torch goes out', .7, 4); } if (O.outs > 2) O.passed = 0; if (O.outs > 8 && this.hunter.active) this.hunter.catch(); }
      const h = this.hunter; if (O.win) this.window(dt); else if (s > P.LENGTH - 28) { h.despawn(); this.window(dt); }       // it has stood empty for twenty metres
      else if (O.passed && !h.active) { /* it has gone by, and is before you */ }
      else if (!h.active || h.state === 'leave' || f.dist(h.pos) > (BY[h.name] === 'photo' ? 54 : 38)) { O.away = (O.away || 0) + dt; if (O.away > (BY[h.name] === 'photo' ? 30 : h.name === 'mourner' ? 9 : 4) && !(h.active && f.inView(h.head.x, h.head.y, h.head.z, .5))) { O.away = 0; h.despawn(); this.loose(17); O.stage = 'run'; } }
    }
    this.aim = null;
    // two seconds with the key in the lock
    if (this.opening !== undefined) { const D = this.door(), near = Math.hypot(p.pos.x - D.x, p.pos.z - D.z) < 2.5; if (!near) this.opening = undefined; else if ((this.opening -= dt) <= 0) { this.opening = undefined; this.indoors(); } }
  }
  // You hear it once behind you and once beside you, further on than you are. Then nothing, until the window
  overtaken() {
    const f = this.fear, n = this.hunter.name, a = f.trailSide(), A = this.G.audio, name = { guest: 'guest_bells', mourner: 'mourner_weep', cow: 'bell' }[n], ring = q => { const h = this.sound(name, { pos: q, gain: 1.8 }); if (n === 'mourner') this.at(1.9, () => h?.stop?.()); }; this.O.passed = 1; f.busy = 12; ring(f.near(-20, a * 2, 1.4)); f.told('behind you', .6, 8);
    this.at(3.2, () => { if (n === 'guest' && A.pass && A.bank?.guest_bells_pass) A.pass('guest_bells_pass', f.near(-2, a * 14, 1.4), f.near(9, a * 12, 1.4), 2.8, { gain: 1.6 }); else ring(f.near(3, a * 14, 1.4)); f.told('beside you', .7, 9); f.silence(40); });
  }
  // It stands before your lit window, and your front door is ajar. As you come near the window goes black, whoever stood there is gone in that dark, and your torch is never strong again.
  // At seven metres the door closes, from inside, without haste. The lock clicks. Then steps.
  window(dt) {
    const { G } = this, p = G.player, O = this.O, f = this.fear, h = this.hunter, hm = this.W.places?.home, D = this.door(), e = P.at(P.LENGTH - .5); if (!O.win) {
      const w = hm?.windowPos || hm?.lampAt || { x: D.x - e.dz * 3.3, z: D.z + e.dx * 3.3 }; O.win = { T: 0, seen: 0 }; f.backlit = true; G.audio.follow?.(false); f.silence(40); this.ajar(.18, 9);
      if (h.name === 'cow') h.appear(0, 0, { pose: 'window' }); else h.appear(w.x, w.z, { pose: h.name === 'guest' ? 'window' : 'back', ...(h.name === 'guest' ? {} : { yaw: Math.atan2(w.x - p.pos.x, w.z - p.pos.z) }) }); f.note('stands at your window', h.name); }
    const W = O.win; W.T += dt; const near = Math.hypot(p.pos.x - D.x, p.pos.z - D.z);
    if (!W.dark) { if (f.noticed(h, .86)) { if ((W.seen += dt) > 1.2 && !W.told) { W.told = 1; f.told('seen at your window', .85, 9); } } if (h.name === 'cow' && h.out ? h.out.t > .8 : near < 12.5 || W.seen > 5 && h.name !== 'cow') { W.dark = 1; W.T = 0; f.weak = 1; hm?.window?.(0, true); G.audio.hush?.(2, .05, .4); f.note('your window goes dark'); } return; }
    if (!W.gone && W.T > .3 && (hm?.lit === undefined || hm.lit < .1 || W.T > 1)) { W.gone = 1; f.backlit = false; if (h.active && !h.grabbing) h.despawn(); } if (W.gone) f.weak = lerp(f.weak, .73, 1 - Math.exp(-dt * 3));
    if (!W.shut && near < 7.2) { W.shut = W.T; this.ajar(0, .085); this.sound('door_creak', { pos: D, gain: .5, rate: .8 }); f.told('your door closes', .85, 8); } if (W.shut && !W.locked && W.T - W.shut > 2.4) { W.locked = 1; this.sound('door_locked', { pos: D, gain: .9 }); }
    if (W.T > 2.1 && !W.steps) { W.steps = 1; G.audio.follow?.(1); f.told('steps behind you', .8, 8); } if (W.T > 5 && !h.active && !W.loose) { W.loose = 1; this.loose(19); this.O.stage = 'run'; }
  }
  // a hand's width of the front door
  ajar(k, speed) { const d = this.W.places?.home?.door; if (!d) return; if (d.ajar) d.ajar(k, speed); else { d.goal = k ? .5 : 0; d.speed = k ? speed : .2; } }
  door() { const d = this.W.places?.home?.door?.pos; return d || { x: P.SITES.home.x, y: P.HOME_Y + 1.1, z: P.SITES.home.z + 4.2 }; }
  unlock() { if (this.opening !== undefined) return; if (!this.O?.bell) { if (this.O) this.O.bell = 1; if (this.hunter) this.sound({ guest: 'guest_bells', mourner: 'mourner_weep', cow: 'bell' }[this.hunter.name] || 'step_other', { pos: this.fear.back(7, .8, 1.6), gain: 1.2 }); } this.opening = 2; this.sound('key', { gain: 1 }); this.at(.7, () => this.opening !== undefined && this.sound('door_locked', { pos: this.door(), gain: .7 })); this.at(1.4, () => this.opening !== undefined && this.sound('key', { gain: 1, rate: 1.15 })); }
  // In the dark, with your back to the door and your hand on the bolt
  indoors() {
    const { G } = this, p = G.player; G.audio.follow?.(false); this.fear.backlit = false; this.fear.weak = 0; for (const h of G.aliens) h.despawn(); G.phase = 'door'; p.frozen = true; p.torchOn = false; this.fadeTo = 1; this.fadeFast = true; this.fear.off = true; this.fear.silence(99); this.sound('door_slam', { gain: 1.1 }); G.fx.fade = 1; this.D2 = { t: 0, n: 0 };
    const hm = this.W.places?.home, I = hm?.inside; if (I) { hm.strip?.(0); this.at(1, () => hm.strip?.(1)); p.hasTorch = false; I.show?.(true); hm.feet?.(0); hm.bolt?.set?.(0, 99); this.seat = { x: I.x, y: I.y + 1.5, z: I.z, yaw: I.yaw, pitch: I.pitch - .14 }; p.yaw = p.look.yaw = I.yaw; this.fadeTo = 0; this.fadeFast = false; G.pipe.cut?.(); }
  }
  runDoor(dt) {
    const { G } = this, D = this.D2; D.t += dt; this.aim = 1; if (D.done) return; if (D.t > 1.2 && D.t < 6.8) { G.ui.prompt(`${key('E')}Bolt the door`); if (G.input.pressed.has('KeyE')) { D.done = true; G.ui.prompt(''); return this.bolted(); } }
    this.W.places?.home?.feet?.(clamp((D.t - 4.8) / .4));                                                       // somebody stands in the strip of light under the door
    if (D.t > 1 + D.n * .72 && D.t < 5) { D.n++; this.sound('step_wood', { gain: .5 + D.n * .1, rate: this.choice === 'photo' ? 1 : .85 }); } if (D.t > 6.8) { G.ui.prompt(''); D.done = true; this.die('door'); }
  }
  bolted() {
    this.won = true; nightOver(); MEM.plan = null; const hm = this.W.places?.home; hm?.bolt?.set?.(1, 7); hm?.feet?.(1); this.at(8.2, () => hm?.feet?.(0)); this.sound('lever', { gain: .8, rate: 1.5 }); this.at(.5, () => { this.G.audio.hush?.(4.2); }); this.at(5.4, () => { for (let i = 0; i < 3; i++) this.at(i * .8, () => this.sound('knock', { gain: .8 })); }); this.at(9, () => { this.high(true); this.say(`“${LINE}”`, 4.6); }); this.clock = HM(1, 39, 48) + this.night.shift * 60; this.date = nextDay(this.night.date);
    this.at(13.8, () => { this.G.audio.suspend?.(); const el = document.getElementById('etext'); if (el) el.style.whiteSpace = 'pre-line'; this.G.ui.end({ win: true, next: 'house', time: `Recording ends ${this.stamp()}`, head: 'You are home', text: 'Nobody had left the light on.\nAt 03:12 something wakes you.' }); });
  }

  // ---------- things you can use ----------
  usable() {
    const { G } = this, p = G.player, W = this.W, out = [], add = (pos, text, use, reach = 2, free = false) => out.push({ pos, text, use, reach, free }), ph = G.phase;
    if (ph === 'cabin' || ph === 'hunt') { const d = W.cabin?.door; if (d?.pos && !this.doorBusy) add(d.pos, (d.k ?? 0) > .03 || d.moving ? '' : 'Open', () => { if (this.C) this.C.opened = true; d.set(1, 1.2); }, 1.9); }
    if (ph === 'cabin' && this.inside === 'cabin' && !this.choice && !this.C.trap && this.gone('trap')) add(V(7.65, .15, 2.6), 'Open', () => this.openTrap(), 3, true);
    if (ph === 'cabin' && this.inside === 'cellar' && !this.choice) for (const id of ID) { const r = this.relic(id); add(r.pos, THINGS[id].take, () => this.take(id), 1.8, true); }
    if (ph === 'hunt') { const q = P.SITES.hatch; const st = this.H?.stuck && G.t - this.H.stuck < 2.2; add(V(q.x, P.HATCH_Y + .2, q.z), st ? 'It does not give' : 'Climb down', () => this.down(), 2.6, true); if (st) out[out.length - 1].bare = true; }
    if (ph === 'below') { const b = W.below, B = this.B, ph1 = b?.phone?.pos || V(...SPOT.phone), lv = b?.lever?.pos || V(...SPOT.lever), o = b?.out?.pos || V(...SPOT.out); if (B.rung && !B.answered && B.stage === 'look') add(ph1, 'Answer', () => this.answer(), 1.9, true); if (B.stage === 'look') add(lv, 'Pull', () => this.pull(), 1.9, true); if (B.out) { const u = b?.up?.pos; if (G.player.pos.x > o.x + .02 || (b?.out?.k ?? 1) > .9) add(u ? V(u.x, u.y + 1.1, u.z) : o, 'Climb', () => this.up(), 2.1, true); } else if (B.stage === 'look') { add(o, 'Locked', () => { this.sound('door_locked', { pos: o }); B.tried = true; }, 2.1, true); out[out.length - 1].bare = true; } }
    if (ph === 'home' && (!this.O?.win || this.O.win.locked)) { const D = this.door(); add(V(D.x, D.y ?? P.HOME_Y + 1.1, D.z), this.opening !== undefined ? '' : 'Unlock the door', () => this.unlock(), 2.3, true); }
    return out;
  }
  use() {
    const { G } = this, p = G.player; let best = null, top = 0; if (p.alive && !p.frozen && this.breakT <= 0) { G.camera.getWorldDirection(fwd); for (const u of this.usable()) { if (!u.text) continue; v.copy(u.pos).sub(p.eye); const d = v.length(); if (d > u.reach) continue; const c = v.dot(fwd) / Math.max(d, .01), k = u.free ? c - d * .004 : c - d * .04; if (c > (d < .9 ? .55 : u.reach > 2.2 ? .72 : .82) && k > top && (u.free || !this.W.blocked(p.eye.x, p.eye.y, p.eye.z, lerp(p.eye.x, u.pos.x, .6), lerp(p.eye.y, u.pos.y, .6), lerp(p.eye.z, u.pos.z, .6), 'sight'))) { top = k; best = u; } } }
    if (G.phase !== 'door') G.ui.prompt(best ? (best.bare ? '' : key('E')) + best.text : ''); if (best && G.input.pressed.has('KeyE')) best.use();
  }

  // ---------- caught ----------
  die(how) {
    if (this.dead || this.won) return; const { G } = this, p = G.player, h = G.aliens.find(a => a.grabbing) || (how === 'door' ? null : this.alien(how)); this.dead = 'grab'; this.by = how; this.ranInto = !!this.H?.R?.on; p.alive = false; p.frozen = true; p.interference = 0; this.fear.failT = 0; this.fear.dark = 0; G.ui.prompt(''); G.ui.say('', 0); this.goal('', '', 0); if (p.hasTorch && how !== 'door') p.torchOn = true; this.killer = h; this.queue = []; const long = h?.grabTime ?? { cow: 1.2, double: 1.1, visitor: .9 }[how] ?? 1.6, black = t => { this.at(t - .2, () => { this.cut = 1; this.sound('static', { gain: .6 }); }); this.at(t, () => { this.black = true; }); this.at(t + .8, () => this.over()); }; if (h && !h.grabbing) { if (h.catch) h.catch(); h.grabbing = true; }
    this.sound(how === 'cow' || how === 'guest' ? 'stinger_wood' : how === 'mourner' ? 'stinger_voice' : how === 'double' ? 'stinger_self' : 'stinger_big', { gain: 1 }); if (this.G.audio.set) { this.G.audio.set('hum', 0); this.G.audio.set('gate_motor', 0); } this.fear.note('caught by ' + how); black(how === 'door' ? .5 : long);
  }
  // Your head is wrenched round to it and the torch is knocked up between you
  held(dt) {
    const { player: p, camera: c } = this.G, a = this.killer; if (!a?.active) return; this.heldT = (this.heldT || 0) + dt; const T = this.heldT, H = a.head, k = 1 - Math.pow(1 - clamp(T / .38), 3), q = c.quaternion.clone(); c.up.set(Math.sin(T * 1.7) * .12, 1, 0); c.lookAt(H.x, H.y - .02, H.z); const to = c.quaternion.clone(); c.quaternion.copy(q).slerp(to, k); c.up.set(0, 1, 0); c.updateMatrixWorld(true);
    const L = p.torch, r = V(1, 0, 0).applyQuaternion(c.quaternion), u = V(0, 1, 0).applyQuaternion(c.quaternion), calm = this.G.settings.calm, f = !calm && (T < .12 || Math.sin(T * 43) * Math.sin(T * 17) > .72) ? .35 : 1, on = p.hasTorch && !a.ownLight && T < TORCH_ON + .2 ? 1 : 0, D = c.position.distanceTo(H);
    L.position.copy(c.position).addScaledVector(r, .2).addScaledVector(u, -.3); L.position.y = Math.max(L.position.y, p.pos.y + .1); L.target.position.copy(H).addScaledVector(u, -.02); L.updateMatrixWorld(); L.target.updateMatrixWorld(); L.shadow.autoUpdate = on > 0; L.intensity = on * f * 4.2 * clamp(T / .2) * Math.max(1, (D / .8) ** 1.5);
  }
  stamp() { const s = Math.floor(this.clock), p = n => String(n).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}`; }
  over() { nightOver(); const el = document.getElementById('etext'); if (el) el.style.whiteSpace = 'pre-line'; this.G.audio.suspend?.(); this.G.ui.end({ time: `Recording ends ${this.stamp()}`, head: 'Subject not recovered', text: this.by === 'door' ? 'You were inside. The bolt was under your hand.' : this.G.phase === 'below' ? 'They move when the lights are out. Be at the ladder before that.' : (this.ranInto ? 'You ran, and it heard you. It was already ahead of you.\n' : BY[this.by] === 'photo' ? `Somebody came home at ${hhmm(HM(1, 40) + this.night.shift * 60)} and turned off the light.\n` : '') + THINGS[BY[this.by] || this.choice || 'mask'].rule }); }

  // ---------- every frame ----------
  run() { for (let i = 0; i < this.queue.length; i++) if (this.queue[i][0] <= this.G.t) { const [, fn] = this.queue.splice(i--, 1)[0]; this.safe(fn); } }
  // a fault in one moment must not stop the night
  safe(fn) { try { return fn(); } catch (e) { const k = String(e.message); if (!(this.faulty ||= new Set()).has(k)) { this.faulty.add(k); console.error('story', e); } } }
  // something of the story is about to happen: no dealt moment now
  soon() { const s = this.s; return G_near(this.script[0]?.[0], s, 7) || this.G.phase === 'cabin' && (this.lampOn && !this.inside && s > S.cabin - 26 || this.inside === 'cabin' && !this.C.trap || this.C.walk && !this.C.walk.done) || this.G.phase === 'hunt' && (s > S.hatch - 22 || G_near(S.bog1 + 5, s, 6)) || this.G.phase === 'home' && this.O.stage !== 'up' || this.G.phase === 'below' && (this.B.stage !== 'look' || this.B.rung && !this.B.answered); }
  // Somebody (a test) has put the player somewhere else: take it from there
  moved() {
    const p = this.G.player.pos, l = this.last, d = Math.hypot(p.x - l.x, p.z - l.z), far = d > 2.5 || (p.level === -1) !== (l.level === -1) && l.level !== 's' && p.level !== 's'; l.x = p.x; l.z = p.z; l.level = p.level; if (!far || !p || this.busy || this.breakT > 0) return;
    if (p.level === -1) { if (p.x > P.CELLAR.x1 + .1 || p.z > P.CELLAR.z1 + .2) { if (this.G.phase !== 'below') { const at = { ...p, yaw: this.G.player.yaw }; this.pickOne(); this.enterBelow(true); this.G.player.teleport(at); this.last = { ...p }; } } else if (this.G.phase !== 'cabin') { this.setPhase('cabin'); this.C.trap = true; this.W.hatchOpen = true; this.snap('trap', 1); this.C.cellar = .1; } return; }
    const q = P.trail(p.x, p.z), s = P.inCabin(p.x, p.z, 1) ? S.cabin - 2 : q.s; if (P.inCabin(p.x, p.z, .1) && this.G.phase === 'cabin') return; this.settle(s, null, true);
  }
  update(dt, t) {
    const { G } = this, { player: p, fx, ui, beams } = G, live = p.alive && !p.frozen; if (this.clockHold > 0) this.clockHold -= dt; else this.clock += dt; if (this.clock >= 86400) { this.clock -= 86400; this.date = nextDay(this.date); }
    this.run(); this.phaseT += dt; if (live && !this.paused) this.moved(); if (this.goalT > 0 && (this.goalT -= dt) <= 0) ui.goal('');
    if (live && !this.paused) {
      if (G.phase === 'walk') this.safe(() => this.thread(dt)); if (this.breakT <= 0) { this.runPath(dt); while (G.phase === 'walk' && this.script.length && this.s >= this.script[0][0]) this.safe(this.script.shift()[1]); if (G.phase === 'walk' && this.s >= S.glimpse) { this.setPhase('cabin'); this.keep('cabin'); if (!this.lampOn && !this.gone('window')) this.lamp(1); this.clock += HM(0, 9); } }
      const run = { cabin: 'runCabin', hunt: 'runHunt', below: 'runBelow', home: 'runHome' }[G.phase]; if (run) this.safe(() => this[run](dt));
    } else if (G.phase === 'door' && !this.dead) this.runDoor(dt); if (G.phase === 'door' && !this.W.places?.home?.inside) fx.fade = 1;
    if (G.phase !== 'door') this.use();
    // the car's lamps, until they are gone
    if (this.lampK !== undefined && !this.carDead) { const b = beams.head; if (this.dim !== undefined && G.phase === 'walk') { this.dim -= dt; this.lampK = clamp(this.dim / 22) * .2; if (this.dim <= 0 || this.s > 60) { this.lampK = 0; this.carDead = true; this.lampsBusy = false; this.W.places?.car?.hazard?.(0); } } this.W.places?.car?.lamps?.(this.lampK, 5); b.set(this.lampK, 5); }
    if (this.shadeT > 0 || this.shade.g.position.y > -50) { this.shadeT -= dt; this.shade.update(p, this.shadeT > 0 && beams.head.level > .003); }
    // noise you make
    if ((this.noiseT -= dt) <= 0 && p.noise > .12) { this.noiseT = .4; for (const a of G.aliens) if (a.active && a.state !== 'stand') a.hear(p.pos, p.noise); }
    if (!this.alien('double')?.active) p.exposed = 0;
    if (live && !this.paused) this.safe(() => this.stare(dt)); this.fear.update(dt);
    // picture
    if (this.seat) { const c = G.camera; c.position.set(this.seat.x, this.seat.y + Math.sin(t * .9) * .004, this.seat.z); c.rotation.set((this.seat.pitch ?? -.04) + Math.sin(t * .5) * .006, p.look.yaw + Math.sin(t * .37) * .02, 0, 'YXZ'); c.updateMatrixWorld(true); }
    if (this.dead && this.killer) this.held(dt); if (this.breakT > 0) { this.breakT -= dt; fx.fade = this.breakT > 0 ? 1 : 0; }
    if (this.dead) { const tear = this.cut && this.by !== 'double' ? (G.settings.calm ? .2 : 1) : 0; fx.static = tear; fx.glitch = tear; }      // your own face goes straight to black
    fx.shake = Math.max(0, fx.shake - dt * 1.6); fx.white = Math.max(0, fx.white - dt * .6); if (this.fear.dark <= 0 && !(this.breakT > 0)) fx.fade = this.fadeTo ? Math.min(1, fx.fade + dt * (this.fadeFast ? 6 : 1.7)) : Math.max(0, fx.fade - dt * (G.phase === 'intro' ? .45 : 1.1)); if (this.black) fx.fade = 1; this.rum = Math.max(0, this.rum - dt * .4);
  }
}
// the lamps of the car, on the ground; the window the lamp stands in; the time the camera shows at s metres
const SITE = () => { const c = P.SITES.car, f = P.at(12), a = Math.atan2(f.x - c.x, f.z - c.z); return { x: c.x + Math.sin(a) * 2.3, y: P.hgt(c.x, c.z) + .72, z: c.z + Math.cos(a) * 2.3 }; };
const G_near = (x, s, d) => x !== undefined && x - s < d && x - s > -1;
const CWIN = () => ({ x: 6, z: 7.4 });
const clockAt = s => { const K = [[0, HM(22, 47)], [64, HM(22, 49)], [84, HM(23, 11)], [150, HM(23, 24)], [212, HM(23, 35)], [254, HM(23, 58)], [320, HM(24, 14)], [421, HM(24, 41)], [451, HM(25, 22)], [557, HM(25, 37)]]; let i = 1; while (i < K.length - 1 && s > K[i][0]) i++; const [a, x] = K[i - 1], [b, y] = K[i]; return lerp(x, y, clamp((s - a) / (b - a))); };
