// Keeps the night frightening. It guesses how afraid the player is (level), knows how afraid they should be here (target), and deals small
// moments from a deck so that the two meet: never the same one twice in a night, never two of a kind in a row, shocks few and paid for with quiet.
// The story (director.js) can force a moment with fear.force(id), claim silence with fear.silence(secs), and take the stage with fear.busy.
// For whoever judges it: G.fear.log = [{t, s, level, target, beat, note}], G.fear.now = the same for this moment (beat: the last one), G.fear.used, G.fear.off = true (no beats at all).
import * as THREE from 'three';
import * as P from './plan.js';
const { clamp, lerp, ss } = P, V = (x, y, z) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// set a dial that another file offers as a function or as a plain value
export const tell = (o, k, ...v) => { if (!o) return; if (typeof o[k] === 'function') return o[k](...v); o[k] = v[0]; };
// what earlier nights on this computer have shown already
const KEY = 'vh.woods.beats', SEEN = new Set((() => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } })());
const remember = id => { SEEN.add(id); try { localStorage.setItem(KEY, JSON.stringify([...SEEN])); } catch { /* private mode */ } };

// How afraid the player should be, along the path [metres, target]. The dips are meant: quiet, but not safe.
const CURVE = [[0, .22], [21, .32], [25, .55], [46, .46], [64, .5], [84, .46], [92, .5], [104, .55], [118, .4], [134, .6], [146, .7], [160, .52], [176, .64], [196, .42], [212, .5], [232, .62], [250, .66], [262, .46], [278, .58], [296, .78], [322, .86], [350, .95], [372, .8], [384, .48], [396, .56], [408, .88], [421, .95], [451, .5], [466, .42], [482, .55], [492, .9], [530, 1], [557, 1]];
const curve = s => { let i = 1; while (i < CURVE.length - 1 && s > CURVE[i][0]) i++; const [a, x] = CURVE[i - 1], [b, y] = CURVE[i]; return lerp(x, y, clamp((s - a) / (b - a))); };
export const MAX_SHOCKS = 5;
// the fourth hunter, whatever stands in for him
export const isDouble = h => h?.name === 'double' || h?.name === 'visitor';
// what may be dealt on the walk to the cabin, and the voices of which a night has one at most after it
const QUIET = new Set(['windStops', 'creakOver', 'coneRain', 'oddReflectors', 'mistCloses', 'oneStep', 'breathNear', 'freshMarks', 'silence']), VOICES = new Set(['whistle', 'whistleBack', 'humming', 'child', 'ownSteps', 'openLine', 'openLineRadio']);

// ---------- the deck ----------
// id, fam (kind), i (how strong), cost (seconds of peace it asks for afterwards), in (phases), s (from, to), quiet (seconds of nothing needed before),
// shock, for (which player it suits: run | still | back), when(f), go(f): false = could not be done after all
const W = 'walk', H = 'hunt', C = 'cabin', B = 'below', O = 'home';
const DECK = [
  // behind you
  { id: 'twig', fam: 'behind', i: .3, cost: 2, in: [W, H], go: f => { f.play('twig', f.back(rnd(8, 13), rnd(-3, 3), .1), .9); } },
  { id: 'oneStep', fam: 'behind', i: .45, cost: 6, in: [W, H], for: 'still', when: f => f.still > 1.5, go: f => { f.play('step_other', f.back(rnd(5, 7), rnd(-1, 1)), .9); f.later(1.7, () => f.play('step_other', f.back(4.4, 0), .75)); } },
  { id: 'lateSteps', fam: 'steps', i: .55, cost: 8, in: [W, H], when: f => f.p.moving > .5 && !f.p.running, go: f => f.tail() },
  { id: 'runUp', fam: 'steps', i: .72, cost: 14, in: [W, H], quiet: 16, s: [60, 420], go: f => { for (let i = 0; i < 9; i++) f.later(i * .27, () => f.play('step_other', f.back(17 - i * 1.7, .6), .5 + i * .07)); f.later(2.9, () => f.silence(5)); } },
  { id: 'passInBrush', fam: 'behind', i: .5, cost: 6, in: [W, H], go: f => { const q = pick([-1, 1]), n = f.trailSide(q); f.sweep('brush', 3.6, k => f.near(lerp(-9, 9, k) * f.way, n * 6), 1, .6); } },
  { id: 'stone', fam: 'behind', i: .35, cost: 3, in: [W, H], go: f => { f.play('stone_drop', f.back(9, 0), 1); f.later(.7, () => f.play('stone_drop', f.back(7, .3), .5)); } },
  { id: 'breathNear', fam: 'close', i: .78, cost: 16, in: [W, H, C], quiet: 14, s: [90, 420], for: 'still', when: f => f.still > 3, go: f => { f.close('breath_near', .9); f.later(3.6, () => f.still > 2 && f.close('breath_near', 1.1)); } },
  { id: 'coneRain', fam: 'above', i: .35, cost: 4, in: [W, H], for: 'still', go: f => { for (const [t, d] of [[0, 6], [1.4, 3.6], [2.6, 1.5]]) f.later(t, () => f.play('cone_drop', f.front(d, rnd(-.8, .8), .1), .9)); } },
  { id: 'carDoor', fam: 'car', i: .5, cost: 8, in: [W], s: [26, 74], quiet: 7, go: f => { f.play('car_door', f.car(), 3.2); } },
  { id: 'hazard', fam: 'car', i: .5, cost: 8, in: [W], s: [84, 200], go: f => { for (let i = 0; i < 9; i++) f.later(i * .72, () => f.play('hazard_tick', f.front(15, 7), 1.5)); } },
  // ahead
  { id: 'knocks', fam: 'wood', i: .45, cost: 6, in: [W, H], go: f => { f.play('trunk_knock', f.front(26, -9, 1.5), 2.4); f.later(1.1, () => f.play('trunk_knock', f.front(26, -9, 1.5), 2.4)); f.later(5.2, () => f.play('trunk_knock', f.back(20, 8, 1.5), 2.4)); f.later(6.3, () => f.play('trunk_knock', f.back(20, 8, 1.5), 2.4)); } },
  { id: 'knockClose', fam: 'wood', i: .68, cost: 12, in: [W, H], quiet: 15, s: [100, 420], go: f => { const q = f.trailSide(1); for (let i = 0; i < 3; i++) f.later(i * .8, () => f.play('trunk_knock', f.near(3 * f.way, q * (12 - i * 4), 1.4), 1 + i * .15)); } },
  { id: 'whistle', fam: 'person', i: .5, cost: 9, in: [W, H], s: [34, 420], go: f => { f.play('whistle', f.front(30, 6, 1.6), 2.6); } },
  { id: 'whistleBack', fam: 'person', i: .62, cost: 12, in: [W, H], s: [70, 420], when: f => f.used.has('whistle'), go: f => { f.play('whistle', f.back(11, 2, 1.6), 1.2); } },
  { id: 'humming', fam: 'person', i: .52, cost: 10, in: [W], s: [60, 200], go: f => { const q = f.front(28, -10, 1.5), h = f.play('hum_voice', q, 2.2); f.act(9, () => { if (f.still > .8) { h?.stop?.(); return true; } }); } },
  { id: 'child', fam: 'person', i: .6, cost: 14, in: [W, H], s: [80, 400], quiet: 12, go: f => { f.play('child_call', f.front(38, 14, 1.2), 2.6); } },
  { id: 'bough', fam: 'fall', i: .6, cost: 8, in: [W, H], quiet: 10, go: f => { const q = f.front(14, 7, 5); f.play('bough', q, 1.6); f.rustle(q, 1); f.later(1.1, () => f.play('brush_big', { ...q, y: q.y - 4.5 }, .8)); } },
  { id: 'wings', fam: 'fall', i: .85, cost: 24, in: [W, H], shock: 1, s: [40, 420], when: f => f.p.moving > .5, go: f => { const q = f.front(3.6, f.trailSide(1) * 2, .8); f.play('wings', q, 1.5); f.rustle(q, 1); f.p.kick?.(.03, .02, 0); f.later(.35, () => f.play('brush', q, .9)); } },
  { id: 'raven', fam: 'bird', i: .3, cost: 4, in: [W, H], go: f => { f.play('raven', f.front(16, -6, 9), 2); } },
  { id: 'owlCut', fam: 'bird', i: .4, cost: 6, in: [W], go: f => { const h = f.play('owl', f.front(24, 9, 9), 2); f.later(.9, () => { h?.stop?.(); f.silence(9); }); } },
  { id: 'creakOver', fam: 'above', i: .35, cost: 4, in: [W, H], go: f => { f.play('tree_creak', f.front(2, .5, 6), 1.3); } },
  { id: 'ownSteps', fam: 'person', i: .62, cost: 12, in: [W, H], s: [90, 420], when: f => f.p.moving > .5, go: f => f.echo() },
  // what stops
  { id: 'silence', fam: 'silence', i: .5, cost: 10, in: [W, H], for: 'run', go: f => { f.silence(rnd(16, 24)); } },
  { id: 'soundDrops', fam: 'silence', i: .6, cost: 9, in: [W, H, B], quiet: 8, for: 'run', go: f => { f.G.audio.hush?.(4.5); f.silence(12); f.later(4.6, () => f.play('twig', f.back(5, 1), 1)); } },
  { id: 'windStops', fam: 'silence', i: .5, cost: 8, in: [W, H], go: f => { f.act(8, k => { f.gust = ss(0, .8, k); }, () => { f.gust = 0; f.silence(10); }); } },
  // the light in your hand
  { id: 'torchDip', fam: 'torch', i: .4, cost: 6, in: [W, H, C], when: f => f.lit && f.hunted(25), go: f => f.fail(1.3, .7) },
  { id: 'torchDies', fam: 'torch', i: .75, cost: 16, in: [W, H], quiet: 15, s: [64, 420], when: f => f.lit, go: f => { f.fail(f.calm ? 2 : 3.6, 1); f.later(1.3, () => f.play('step_other', f.back(3.4, .4), .9)); f.later(2.3, () => f.play('step_other', f.back(2.2, .3), .9)); } },
  { id: 'torchLow', fam: 'torch', i: .5, cost: 10, in: [W, H], s: [96, 420], when: f => f.lit && f.hunted(25), go: f => f.fail(17, .72, true) },
  { id: 'torchShows', fam: 'torch', i: .95, cost: 34, in: [W, H], shock: 1, s: [104, 420], when: f => f.lit && !f.ghost && !f.blinked, go: f => { const q = f.spot(8.5, 12, true); if (!q || !f.blink()) return false; f.fail(f.calm ? 1.4 : 2.4, 1); f.later(1, () => f.show(f.someone(), q, { life: 9, watch: 1.3, hard: true })); f.later(f.calm ? 1.5 : 2.45, () => f.sting('stinger_small', .8)); } },
  // seen
  { id: 'crossing', fam: 'seen', i: .74, cost: 16, in: [W, H], s: [110, 300], quiet: 10, for: 'back', when: f => !f.ghost, go: f => f.cross(rnd(13.5, 15)) },
  { id: 'whenYouTurn', fam: 'seen', i: .95, cost: 34, in: [W, H], shock: 1, s: [110, 420], when: f => !f.ghost && f.lit && !f.looksBack, go: f => { const q = f.spot(6.5, 10, false); if (!q) return false; f.play('step_other', V(q.x, f.y(q.x, q.z), q.z), 1); return f.show(f.someone(), q, { life: 11, watch: 1.3, hard: true, sting: 'stinger_small' }); } },
  { id: 'otherTorch', fam: 'light', i: .66, cost: 18, in: [H], s: [100, 400], quiet: 12, when: f => !f.D.lampsBusy && f.D.carDead && !isDouble(f.D.hunter) && f.p.moving > .3, go: f => f.otherTorch() },
  // not as it was
  { id: 'treeShakes', fam: 'changed', i: .5, cost: 7, in: [W, H], go: f => { const q = f.front(12, f.trailSide(1) * 5, 1); f.act(2.6, k => { f.rustle(q, Math.sin(k * Math.PI)); }); f.play('brush_big', q, 1.1); } },
  { id: 'pacer', fam: 'changed', i: .64, cost: 12, in: [W, H], for: 'run', when: f => f.p.moving > .5, go: f => f.pacer() },
  // the paint marks further on are red, and still running
  { id: 'freshMarks', fam: 'path', i: .55, cost: 9, in: [W, H], s: [60, 400], when: f => !!f.places?.fresh && !f.looksBack, go: f => { const L = f.places.blazes || []; let n = 0; L.forEach((b, i) => { if (b.s > f.D.s + 11 && b.s < f.D.s + 60 && n < 2) { n++; f.places.fresh(i, true); f.when(() => Math.abs(b.s - f.D.s) < 7, () => f.note('seen', 'red mark')); } }); return n > 0; } },
  // two reflectors where there is no post
  { id: 'oddReflectors', fam: 'seen', i: .5, cost: 9, in: [W], s: [126, 152], when: f => !!f.places?.reflectors?.odd && f.way > 0, go: f => { const o = f.places.reflectors; o.odd(true); f.later(26, () => o.odd(false)); } },
  { id: 'blazes', fam: 'path', i: .4, cost: 6, in: [W, H], when: f => !!f.places?.blaze && !f.looksBack, go: f => { for (let i = 0; i < 40; i++) try { f.places.blaze(i, false); } catch { break; } } },
  { id: 'mistCloses', fam: 'path', i: .45, cost: 9, in: [W, H], go: f => { f.act(26, k => { f.mistUp = Math.sin(k * Math.PI) * .75; }, () => { f.mistUp = 0; }); } },
  { id: 'mistBehind', fam: 'path', i: .4, cost: 8, in: [W, H], when: f => f.looksBack, go: f => { f.mistUp = .8; f.act(9, k => { f.mistUp = .8 * (1 - k); }); } },
  // the recording
  { id: 'clockSlips', fam: 'camera', i: .3, cost: 5, in: [W, H, O], go: f => { f.D.clock -= 61; f.fault(.3); f.later(2.2, () => { f.D.clock += 61; f.fault(.2); }); } },
  // theirs
  { id: 'lens', fam: 'watchers', i: .5, cost: 9, in: [W, H], when: f => !!f.lens(7, 24), go: f => { const c = f.lens(7, 24); c.led?.(true); f.play('relay', c.pos, .9); f.act(8, () => { c.turn?.(f.p.eye); }, () => c.led?.(false)); } },
  { id: 'lensOff', fam: 'watchers', i: .45, cost: 9, in: [W, H], when: f => f.used.has('lens') && !!f.lens(5, 18), go: f => { const c = f.lens(5, 18); c.led?.(true); f.act(14, () => { c.turn?.(f.p.eye); return f.dist(c.pos) < 6; }, () => { c.led?.(false); f.play('relay', c.pos, .7); }); } },
  { id: 'openLine', fam: 'watchers', i: .55, cost: 11, in: [W, H, B], s: [70, 460], go: f => { const q = f.front(9, f.trailSide(1) * 3.4, 1.7); f.play('tannoy', q, 1.2); f.later(2.6, () => f.play('breath_near', q, .8)); } },
  { id: 'openLineRadio', fam: 'watchers', i: .55, cost: 11, in: [W, H], s: [120, 420], when: f => f.used.has('openLine'), go: f => { const q = f.front(12, f.trailSide(1) * 5, 1.7); f.play('tannoy', q, 1.2); f.later(1.2, () => f.play('radio_voice', q, 1.2)); } },
  // the bog
  { id: 'bubble', fam: 'bog', i: .35, cost: 3, in: [H], s: [322, 372], go: f => { f.play('bog_bubble', f.front(5, 2, 0), 1.2); } },
  { id: 'bogWade', fam: 'bog', i: .7, cost: 9, in: [H], s: [326, 366], go: f => { for (let i = 0; i < 6; i++) f.later(i * .85, () => f.play('splash', f.near(3 + i * .7, 13 - i * 1.4, 0), .8 + i * .06)); } },
  { id: 'boardBehind', fam: 'bog', i: .75, cost: 10, in: [H], s: [330, 372], go: f => { for (let i = 0; i < 4; i++) f.later(i * .62, () => f.play('step_board', f.back(9 - i * 1.1, 0, .2), .9)); } },
  // the cabin
  { id: 'wallKnock', fam: 'house', i: .55, cost: 9, in: [C], when: f => f.D.inside === 'cabin', go: f => { for (let i = 0; i < 3; i++) f.later(i * .7, () => f.play('knock', V(3.1, 1.3, 3), .9)); } },
  { id: 'chair', fam: 'house', i: .55, cost: 9, in: [C], when: f => f.D.inside === 'cellar', go: f => { f.play('chair_drag', V(5, .1, 3), 1.1); } },
  { id: 'behindMirror', fam: 'house', i: .7, cost: 12, in: [C], quiet: 9, when: f => f.D.inside === 'cellar', go: f => { f.play('knock', V(P.MIRROR.x + .1, -1.3, 2.9), .5); } },
  { id: 'lampBack', fam: 'house', i: .5, cost: 10, in: [H], s: [262, 296], when: f => !f.looksBack && !!f.G.world.cabin?.lamp, go: f => { f.G.world.cabin.lamp(1); f.play('door_slam', V(5.7, 1, 7.4), 1.6); } },
  { id: 'cabinRustle', fam: 'house', i: .4, cost: 6, in: [C], when: f => f.D.inside === 'cabin', go: f => { f.sweep('brush', 4, k => V(lerp(2, 11, k), .3, -1.2), .8, 0); } },
  // below
  { id: 'glassTap', fam: 'under', i: .6, cost: 9, in: [B], quiet: 6, go: f => { const q = f.G.world.below?.pens?.[Math.floor(rnd(0, 3))]?.pos || V(8.4, -1.3, 7.8); f.play('knock', q, .6); } },
  { id: 'tubes', fam: 'under', i: .5, cost: 7, in: [B], go: f => { const b = f.G.world.below; if (!b?.flicker) return false; f.act(2.2, k => { b.flicker(f.calm ? .3 : 1 - k); }, () => b.flicker(0)); f.play('relay', null, .4); } },
  { id: 'lidAbove', fam: 'under', i: .6, cost: 9, in: [B], go: f => { f.play('steel_lid', V(P.LADDER_IN.x, 0, P.LADDER_IN.z), .8); } },
];
// whatever wrong things js/woods/places.js has made become beats of their own: how far on they are put, and how strong they are
// (metres ahead, metres to the side, turn), and what they do: gone = not there when you look again, turns = faces you once you have passed, rises = grows while you look
const SIGHT = {
  shoes: { off: .55, d: [15, 21], i: .4 }, chair: { off: 1.1, d: [17, 24], i: .55, turns: 1 }, figure: { off: 4.6, d: [16, 22], i: .66, cost: 14, turns: 1 }, straw: { off: 2.8, d: [13, 19], i: .45 }, door: { off: 4.4, d: [15, 21], i: .55, gone: 1 },
  sledge: { off: 2.4, d: [14, 20], i: .45 }, jacket: { off: 2.1, d: [13, 18], i: .55 }, window: { off: 8.5, d: [22, 30], i: .6, gone: 1 }, eyes: { off: 5.4, d: [12, 17], i: .7, cost: 14, rises: 1 }, skull: { off: 1.7, d: [13, 18], i: .45 }, bed: { off: 3.8, d: [16, 23], i: .62, gone: 1 },
};

export class Fear {
  constructor(G, D) {
    Object.assign(this, { G, D, level: .15, target: .2, pressure: .3, adren: 0, last: 0, gap: 14, lastCost: 0, mean: .3, shocks: 0, shockT: -999, used: new Set(), tries: {}, inWalk: 0, voices: 0, known: 0, stings: {}, stingN: 0, torn: new Set(), fams: {}, log: [], now: { t: 0, s: 0, level: 0, target: 0, beat: '', note: '' }, off: false, busy: 0, still: 0, runs: 0, stills: 0, backs: 0, turns: 0, flicks: 0, way: 1, looksBack: false,
      acts: [], failT: 0, failL: 0, failK: 1, dark: 0, faults: 0, faultS: 0, gust: 0, mistUp: 0, mist: .2, quietT: 0, life: .6, ghost: null, tick: 0, threat: 0, style: '', t0: 0, relief: 0 });
    this.deck = DECK.slice(); this.sights(); G.fear = this;
  }
  get p() { return this.G.player; } get places() { return this.G.world.places; } get calm() { return this.G.settings.calm; } get lit() { return this.p.torchOn && this.p.hasTorch && this.failT <= 0; }
  sights() {
    for (const [name, o] of Object.entries(this.places?.sights || {})) if (typeof o?.show === 'function' && name !== 'clothes') { const S = { i: .5, cost: 10, d: [14, 20], off: 2.5, ...SIGHT[name] }; this.deck.push({ id: 'sight:' + name, fam: 'things', i: S.i, cost: S.cost, in: [W, H], s: [22, 412], for: 'back', wait: 1, go: f => f.place(name, o, S) }); }
  }
  // Something that has no business here, set down where you are about to look but cannot see yet
  place(name, o, S) {
    for (let k = 0; k < 8; k++) {
      const s = this.D.s + rnd(...S.d) * this.way, off = S.off * this.trailSide() * rnd(.85, 1.15); let q = P.beside(clamp(s, 3, P.LENGTH - 6), off); if (s < 18 || s > 194 && s < 266 || s > P.S.bog0 - 5 && s < P.S.bog1 + 5 || s > P.S.hatch - 10 || P.SITES.marks.some(m => Math.hypot(m.x - q.x, m.z - q.z) < 9) || P.CLEAR.some(([x, z, r]) => Math.hypot(x - q.x, z - q.z) < r + .6)) continue;
      if (S.off > 1.6 && !P.free(q.x, q.z, .5) || this.lit && this.dist(q) < 17 && this.inView(q.x, this.y(q.x, q.z) + .8, q.z, .7)) continue; o.show(s, off, this.way < 0 ? Math.PI : 0); if (o.at) q = P.beside(o.at.s, o.at.off); const h = S.i > .52 ? 1.5 : .6; let done = null; this.placed = null; this.later(.01, () => { done = this.placed; }); const on = ok => { const w = done; done = null; w?.(ok); }; let was = false, seen = 0, away = 0, up = false;
      this.act(150, (n, dt) => { const d = this.dist(q), v = d < 16 && this.inView(q.x, this.y(q.x, q.z) + h, q.z, .883); if (v && this.lit) { seen += dt; if (!was && seen > 1.2) { was = true; on(true); this.note('seen', `${name} at ${d.toFixed(0)} m`); } } away = v ? 0 : away + dt;
        if (S.rises && seen > .5 && !up) { up = true; o.raise?.(1); } if (S.rises && (seen > 4.2 || up && d < 7)) { o.hide(); return true; } if (S.gone && was && away > .9) return true; if (S.turns && was && !up && away > .8 && d > 3 && Math.abs(this.D.s - s) > 2 && (this.D.s - s) * this.way > 0) { up = true; o.show(s, off, (this.way < 0 ? 0 : Math.PI)); } return d > 60; }, () => { if (!was) on(false); if (!S.rises || !up) o.hide(); }); return true;
    } return false;
  }
  begin() { this.weak = 0; this.blinked = false; this.t0 = this.last = this.G.t; this.gap = 12; this.shown = []; for (const o of Object.values(this.places?.sights || {})) try { o.hide?.(); } catch { /* not ready */ } }

  // ---------- where things are ----------
  y(x, z) { return this.G.world.groundAt(x, z, this.p.pos.level === -1 ? -1 : 0); }
  // along the path from the player: d metres on (d < 0 back), off to the side
  near(d, off = 0, h = .4) { const q = P.beside(clamp(this.D.s + d, 0, P.LENGTH - 1), off); return V(q.x, this.y(q.x, q.z) + h, q.z); }
  // straight ahead of the way they are going / behind their back
  front(d, off = 0, h = .4) { if (this.p.pos.level) return this.rel(d, off, h); return this.near(d * this.way, off, h); }
  back(d, off = 0, h = .1) { return this.rel(-d, off, h); }
  rel(d, off, h) { const p = this.p, s = Math.sin(p.yaw), c = Math.cos(p.yaw), x = p.pos.x - s * d + c * off, z = p.pos.z - c * d - s * off; return V(x, p.pos.y + h, z); }
  car() { const c = P.SITES.car; return V(c.x, P.hgt(c.x, c.z) + .9, c.z); }
  trailSide() { return Math.random() < .5 ? -1 : 1; }
  dist(q) { return Math.hypot(q.x - this.p.pos.x, q.z - this.p.pos.z); }
  inView(x, y, z, cos = .62) { const e = this.p.eye, f = this.G.camera.getWorldDirection(this._f ||= V(0, 0, 0)), dx = x - e.x, dy = y - e.y, dz = z - e.z, d = Math.hypot(dx, dy, dz) || 1; return (dx * f.x + dy * f.y + dz * f.z) / d > cos && !this.G.world.blocked(e.x, e.y, e.z, x, y, z, 'sight'); }
  // Could a person notice it? Near the middle of the picture, head and chest free, tall enough, and lit or dark against something lighter.
  noticed(h, cos = .883) {
    const e = this.p.eye, q = h.head, y0 = h.pos.y, tall = Math.max(.45, q.y - y0), d = Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z) || 1; if (tall / (2 * d * Math.tan(this.G.camera.fov * Math.PI / 360)) < .04) return false;
    return this.standsOut(q, d, h) && this.inView(q.x, q.y, q.z, cos) && this.inView(h.pos.x, y0 + tall * .62, h.pos.z, cos - .03);
  }
  standsOut(q, d, h) { const e = this.p.eye, b = this.G.beams; if (this.p.pos.level === -1) return !this.D.B?.dark; if (this.lit && d < 14.5 && this.beam(q, h) || b.head.level > .3 || this.backlit || isDouble(h) && b.other?.level > .3) return true; return d < 24 && ((q.x - e.x) * -.607 + (q.z - e.z) * .795) / d > .5 && (this.mist > .4 || P.bog(q.x, q.z) > .4); }
  // is it in the torch's light, not only in the picture? The dark ones need the middle of it
  beam(q, h) { const T = this.p.torch, e = this.p.eye; if (!T) return true; const f = this._b ||= V(0, 0, 0); f.copy(T.target.position).sub(T.position).normalize(); const x = q.x - e.x, y = q.y - e.y, z = q.z - e.z, d = Math.hypot(x, y, z) || 1; return d < 3 || (x * f.x + y * f.y + z * f.z) / d > (h && (h.name === 'mourner' || h.name === 'cow') ? .95 : .92); }
  // Room for somebody between the trees, d metres off: ahead in the picture (view), or behind the player's back. Best is half behind a trunk.
  spot(d0, d1, view) {
    const p = this.p, e = p.eye, w = this.G.world, a0 = view ? p.yaw : p.yaw + Math.PI; let best = null, top = -9;
    for (let i = 0; i < 36; i++) {
      const a = a0 + rnd(-1, 1) * (view ? .32 : .6), d = rnd(d0, d1), x = p.pos.x - Math.sin(a) * d, z = p.pos.z - Math.cos(a) * d; if (!P.free(x, z, .25) || P.inCabin(x, z, 1.2)) continue;
      const y = this.y(x, z) + 1.55, ex = e.x, ey = e.y, ez = e.z; if (w.blocked(ex, ey, ez, x, y, z, 'sight')) continue;
      const cx = Math.cos(a) * .3, cz = -Math.sin(a) * .3, half = (w.blocked(ex, ey, ez, x + cx, y - .3, z + cz, 'sight') ? 1 : 0) + (w.blocked(ex, ey, ez, x - cx, y - .3, z - cz, 'sight') ? 1 : 0);
      const k = (half === 1 ? 1 : half === 2 ? -.4 : 0) + Math.random() * .5 - Math.abs(wrap(a - a0)) * .3; if (k > top) { top = k; best = { x, z }; }
    }
    return best;
  }
  lens(a, b) { return this.places?.cameras?.find(c => c?.pos && (this._d = this.dist(c.pos)) > a && this._d < b); }

  // ---------- doing things ----------
  play(name, pos, gain = 1, rate = 1) { return this.G.audio.play(name, pos ? { pos, gain, rate } : { gain, rate }); }
  // at your shoulder, and it turns with you
  close(name, gain = 1) { const a = this.G.audio; return a.near ? a.near(name, { gain }) : this.play(name, this.back(.8, .3, 1.5), gain); }
  when(test, fn) { this.act(90, () => test() && (fn(), true)); }
  later(s, fn) { this.D.at(s, () => { if (this.p.alive && !this.D.won) fn(); }); }
  act(dur, run, end) { this.acts.push({ T: 0, dur, run, end }); }                // run(k 0..1, dt, T) every frame; true ends it early
  step(a, dt) { try { return a.run(clamp(a.T / a.dur), dt, a.T) === true; } catch (e) { console.error('beat', e); return true; } }
  rustle(q, k) { this.G.world.landscape?.rustle?.(q.x, q.z, k); }
  sweep(name, dur, at, gain, rustle) { const h = this.play(name, at(0), gain); let n = 0; this.act(dur, (k, dt, T) => { const q = at(k); h?.move?.(q); if (rustle) this.rustle(q, rustle); if (T > n) { n += 1.3; if (n > 1.4) this.play(name, q, gain); } }); }
  silence(secs) { if (this.quietT <= 0) this.G.audio.dead?.(.35); this.quietT = Math.max(this.quietT, secs); }
  // The picture is damaged three times in a night, each in its own place, never with anybody near: it is not a warning
  fault(k, secs = .25, where) { if (!where || this.torn.has(where) || this.G.aliens.some(a => a.active && this.dist(a.pos) < 30 && a.pose !== 'pen')) return; this.torn.add(where); this.note('picture fault', where); this.faults = Math.max(this.faults, k); this.faultS = Math.max(this.faultS, secs); }
  sting(name, gain = 1) { if (this.calm || this.stingN >= 3 || this.G.t - (this.stings[name] ?? -99) < 60) return; this.stings[name] = this.G.t; this.stingN++; this.play(name, null, gain); this.G.fx.shake = Math.max(this.G.fx.shake, .35); }
  fail(secs, k = 1, slow = false) { this.failT = this.failL = secs; this.failK = k; this.failSlow = slow; if (!slow) { this.play('static', null, .14); if (!isDouble(this.D.hunter)) this.play('torch_click', null, .4); } }
  // how each looks best from a distance
  far(h) { return pick({ guest: ['far', 'peek', 'tree', 'stoop'], mourner: ['back', 'far', 'kneel', 'washing'], cow: ['far', 'peek', 'graze'], double: ['back', 'far', 'peek'], visitor: ['far', 'peek'] }[h.name] || ['stand']); }
  // One of the four, lent to the forest. Before the choice any of them; afterwards only yours.
  someone() { const l = this.G.aliens, own = this.D.hunter; if (own) return own; const o = l.filter(h => !isDouble(h) && h.name !== this.lastWho), h = pick(o.length ? o : l); this.lastWho = h.name; return h; }
  // Stand somebody at q. After `watch` seconds in the picture, when the player comes near, or when `life` runs out they go: on their own feet, behind a trunk. Whoever has looked away finds nobody.
  // dark: it is meant to be a shape far off, outside the torch.
  // blink: this one may go in a dip of the torch, if none has yet tonight. stay: does not move while you look.
  show(h, q, { life = 9, watch = 1.4, hard = false, sting = null, pose, wide, blink = false, stay = false, dark = false } = {}) { if (!h || this.ghost || h.active) return false; h.appear(q.x, q.z, { pose: pose || (hard ? 'stand' : this.far(h)) }); this.ghost = { h, life, watch, hard, sting, wide, blink, stay, dark, seen: 0, T: 0 }; return true; }
  blink() { if (this.blinked) return false; this.blinked = true; return true; }
  // somebody hunts, and is within d metres
  hunted(d) { return this.G.aliens.some(a => a.active && a.state === 'hunt' && this.dist(a.pos) < d); }
  runGhost(dt) {
    const g = this.ghost; if (!g) return; const h = g.h; g.T += dt; if (!h.active || h.state === 'hunt') return void (this.ghost = null);
    const see = this.inView(h.head.x, h.head.y, h.head.z, .66), d = this.dist(h.pos), n = g.dark ? d < 27 && this.inView(h.head.x, h.head.y, h.head.z, g.wide || .9) : this.noticed(h, g.wide || .883); if (n) { if (!g.seen && g.sting && d < 13) this.sting(g.sting, .8); g.seen += dt; if (g.seen >= 1.2 && !g.told) { g.told = g.was = true; this.known = 15; this.note('seen', `${h.name} at ${d.toFixed(0)} m`); this.adren = Math.min(1, this.adren + .3); g.on?.(true); } }
    const go = walks => { if (walks) h.leave(); else h.despawn(); this.ghost = null; g.off?.(!!g.told); if (!g.told) { this.note('unseen', h.name); g.on?.(false); } };
    if (g.end !== undefined) { if ((g.end -= dt) <= 0) go(); return; }
    if (g.move) g.move(dt); if (!this.ghost) return;
    if (g.under) { const q = P.trail(h.pos.x, h.pos.z).s; if (this.D.s > q + 3.5 && !see || this.D.s > q + 7 || g.T > 16) { if (see && this.blink()) { this.fail(.42, 1); g.end = .16; } else go(); } return; }      // you walk under it; it goes when it is behind you
    g.un = see ? 0 : (g.un || 0) + dt; if (g.un > (g.hard ? 1.3 : .25) && (g.was || g.T > g.life)) return go();      // a trunk in between is not looking away
    if (see && (g.stay ? g.seen > 14 || d < 2.5 : g.seen > Math.max(g.watch, 1.25) || d < (g.hard ? 4.5 : 9) || g.T > g.life + 6)) { if (g.blink && this.blink()) { this.fail(.42, 1); g.end = .16; } else go(true); }
  }
  // Somebody walks over the path ahead, at the edge of the light
  cross(d) {
    let h = this.someone(); if (!this.D.hunter) h = pick(this.G.aliens.filter(x => x.name === 'cow' || x.name === 'mourner')); if (!h || h.name !== 'cow' && h.name !== 'mourner') return false; // a stretch where the whole crossing can be seen
    let a, b, ok = false; for (const [e, m] of [[0, 1], [-1.5, 1], [0, -1], [-2.5, -1], [1.2, 1], [-3.2, 1]]) { const q = this.trailSide() * m; a = P.beside(clamp(this.D.s + (d + e) * this.way, 1, P.LENGTH - 2), q * 3.6); b = P.beside(a.s, -q * 4.2); if (P.free(a.x, a.z, .3) && P.free(b.x, b.z, .3) && this.clearLine(a, b) >= 5) { ok = true; break; } } if (!ok) return false;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z), cow = h.name === 'cow'; if (!this.show(h, a, { life: cow ? 14 : 5, watch: 12, hard: true, pose: cow ? 'cross' : 'stand' })) return false; h.yaw = yaw;
    const L = Math.hypot(b.x - a.x, b.z - a.z), g = this.ghost; let k = 0, n = 0; if (cow) { h.appear(a.x, a.z, { yaw, pose: 'cross' }); return true; }
    g.move = dt => { k += dt * 1.5 / L; h.pos.x = lerp(a.x, b.x, k); h.pos.z = lerp(a.z, b.z, k); h.pos.y = this.G.world.groundAt(h.pos.x, h.pos.z, 0); h.yaw = yaw; h.place(); if (k * L > n) { n += .8; this.play('step_other', V(h.pos.x, h.pos.y, h.pos.z), .7); } if (k >= 1) { h.despawn(); this.ghost = null; } }; return true;
  }
  // how many of six points between a and b the player can see from here, in front of him and in the light
  clearLine(a, b) { const e = this.p.eye; let n = 0; for (let i = 0; i < 6; i++) { const x = lerp(a.x, b.x, i / 5), z = lerp(a.z, b.z, i / 5), y = this.y(x, z) + 1.3; if (this.inView(x, y, z, .8) && !this.G.world.blocked(e.x, e.y, e.z, x, y, z, 'sight')) n++; } return n; }
  // Steps that keep time with yours and are one late when you stop
  tail(once) {
    const a = this.G.audio; if (a.follow) { let n = 0, was = false; a.follow(.5); this.act(30, () => { const m = this.p.moving > .25; if (was && !m) n++; was = m; return n > (once ? 0 : 3) && !m && this.still > .8; }, () => a.follow(false)); return; }
    let go = 0, step = .3, late = 0, n = 0; const put = g => this.play('step_other', this.back(rnd(4.4, 5.4), rnd(-.4, .4)), g);
    this.act(28, (k, dt) => { const p = this.p; if (p.moving > .25) { go += dt; if ((step -= dt) <= 0 && go > .7) { step = p.running ? .36 : .57; put(.62); } late = go > 1.8; } else { if (late) { late = 0; n++; this.later(.42, () => put(.95)); } go = 0; step = .2; } return n > 2; });
  }
  // Your own steps from a loudspeaker in the trees ahead, a little after you made them
  echo() { let ph = Math.floor(this.p.phase / Math.PI); const side = this.trailSide() * 4; this.act(9, () => { const q = Math.floor(this.p.phase / Math.PI); if (q !== ph) { ph = q; this.later(.8, () => this.play('step_path', this.front(9, side, 1.6), .9, .97)); } }); }
  // Bushes that keep up with you on one side, and stop when you do
  pacer() { const side = this.trailSide(); let n = 0; this.act(8, (k, dt, T) => { if (this.p.moving < .3) return T > 1.5; if (T > n) { n = T + .55; const q = this.near(1.5 * this.way, side * lerp(8, 5, k), .6); this.rustle(q, .8); this.play('brush', q, .7); } }); }
  // Another torch, far on along the path, coming this way. It stops, looks at you, and goes out.
  otherTorch() {
    const side = this.trailSide(1) * rnd(24, 30); return this.walker({ s: this.D.s + 5, off: side, secs: 7.5, note: 'a light beside you' });
  }
  // A torch like yours, carried by somebody who walks when you walk and stops one step after you. s: where on the path, off: metres beside it; leave: at the end it goes in behind the trunks
  walker({ s, off = 0, secs = 8, metres = 99, leave = false, note }) {
    const D = this.D, b = this.G.beams.other || this.G.beams.head, own = b === this.G.beams.head, p = this.p, w = this.way; if (b.goal > 0 || own && D.lampsBusy) return false; if (own) D.lampsBusy = true;
    let go = 0, ph = 0, out = 0, x = 0, seen = 0; const from = D.s, last = { s: D.s, v: 0 };
    this.act(40, (k, dt, T) => {
      last.v = lerp(last.v, Math.max(0, (D.s - last.s) * w) / Math.max(dt, .001), 1 - Math.exp(-dt * 5)); last.s = D.s; go = lerp(go, p.moving > .12 ? clamp(last.v, .9, 3.2) : 0, 1 - Math.exp(-dt / .45)); if (T > secs || Math.abs(D.s - from) > metres) out += dt;
      if (out && leave) { x += dt * 1.5; go = 1.2; } s += w * go * dt; ph += go * dt * 4.4; const a = P.beside(clamp(s, 1, P.LENGTH - 2), off + Math.sign(off || 1) * x), t = P.beside(clamp(s + w * 7, 1, P.LENGTH - 1), off + Math.sign(off || 1) * x * 2.4), y = P.hgt(a.x, a.z) + 1.2 + Math.sin(ph * 2) * .035 * clamp(go), sway = Math.sin(ph) * .45 * clamp(go) + Math.sin(T * .8) * .25;
      const slow = 1 - clamp(go), turn = leave ? slow * Math.sin(T * .7) * 5 : 0; b.aim([a.x, y, a.z], [t.x - t.dz * (sway + turn), P.hgt(t.x, t.z) + .75 + Math.sin(ph * 2) * .12, t.z + t.dx * (sway + turn)], { angle: leave ? .36 : .3, power: leave ? 170 : 60, distance: 55, decay: 1.3, color: 0xfff0dc }); b.set(out > (leave ? 2.6 : 0) ? 0 : 1, 22); if (this.inView(a.x, y, a.z, .8) && (seen += dt) > .5 && seen < 9) { seen = 9; this.note('seen', note); this.adren = clamp(this.adren + .3); } return out > (leave ? 3 : .3);
    }, () => { b.set(0, 24); if (own) D.lampsBusy = false; this.silence(12); }); return true;
  }

  // ---------- choosing ----------
  note(beat, note = '') { this.now.beat = beat; this.now.note = note; this.log.push({ t: +(this.G.t - this.t0).toFixed(1), s: +this.D.s.toFixed(0), level: +this.level.toFixed(2), target: +this.target.toFixed(2), beat, note }); }
  felt(i, cost = 6) { this.adren = clamp(this.adren + i * .75); this.last = this.G.t; this.lastCost = cost; this.mean = lerp(this.mean, i, .4); this.gap = this.G.phase === 'walk' ? rnd(16, 46) : lerp(20, 8, this.target) * rnd(.6, 1.7) + cost; }
  force(id) { const b = this.deck.find(x => x.id === id); return !!b && !this.used.has(id) && this.deal(b); }
  deal(b) { const g0 = this.ghost; const walk = this.G.phase === 'walk'; try { if (b.go(this) === false) return false; } catch (e) { console.error('beat', b.id, e); this.used.add(b.id); return false; } this.used.add(b.id); if (walk) this.inWalk++; if (VOICES.has(b.id)) this.voices++; this.fams[b.fam] = this.G.t; this.lastFam = b.fam;
    // a sighting counts only once it has been seen. If nobody saw it, it may be tried again elsewhere
    const seen = () => { remember(b.id); this.felt(b.i, b.cost); }; if (this.ghost && this.ghost !== g0 || b.wait) { const on = ok => { if (ok) return seen(); if ((this.tries[b.id] = (this.tries[b.id] || 0) + 1) < 3) this.used.delete(b.id); }; if (b.wait) this.placed = on; else this.ghost.on = on; this.last = this.G.t; this.gap = rnd(12, 20); this.note(b.id, b.fam + (b.shock ? ' shock' : '')); if (b.shock) { this.shocks++; this.shockT = this.G.t; } return true; }
    remember(b.id); if (b.shock) { this.shocks++; this.shockT = this.G.t; } this.note(b.id, b.fam + (b.shock ? ' shock' : '')); this.felt(b.i, b.cost); return true; }
  // The story has just done something frightening of its own
  told(id, i, cost = 8, shock = false) { if (shock) { this.shocks++; this.shockT = this.G.t; } this.note(id, 'story' + (shock ? ' shock' : '')); this.felt(i, cost); }
  can(b, since) {
    const D = this.D, t = this.G.t; if (this.G.phase === 'walk' && (!QUIET.has(b.id) || this.inWalk >= 3)) return false; if (this.G.phase === 'hunt' && VOICES.has(b.id) && this.voices >= 1) return false; if (this.used.has(b.id) || !b.in.includes(this.G.phase) || b.s && (D.s < b.s[0] || D.s > b.s[1]) || b.quiet && since < b.quiet || b.fam === this.lastFam) return false;
    if (b.shock && (this.calm || this.shocks >= MAX_SHOCKS - 1 || t - this.shockT < 80 || t - this.t0 < 70 || since < 11 || this.target < .5)) return false; return !b.when || b.when(this);
  }
  choose(since) {
    const want = clamp(this.target * .75 + (this.target - this.level) * .7, .25, .95); let l = [];
    for (const b of this.deck) if (this.can(b, since)) l.push([(SEEN.has(b.id) ? 0 : .7) + .7 * clamp((this.G.t - (this.fams[b.fam] ?? -999)) / 100) + (b.for && b.for === this.style ? .9 : 0) - Math.abs(b.i - want) * 1.7 + (b.shock ? .9 + .9 * clamp((this.G.t - Math.max(this.shockT, this.t0) - 80) / 80) : 0) + Math.random() * .8, b]);      // the longer nothing has jumped out, the likelier
   
    l.sort((a, b) => b[0] - a[0]); for (const [, b] of l.slice(0, 5)) if (this.deal(b)) return true; return false;
  }

  // ---------- every frame ----------
  update(dt) {
    const { G, D, p } = this, t = G.t, since = t - this.last, h = P.at(D.s), face = -Math.sin(p.yaw) * h.dx - Math.cos(p.yaw) * h.dz, out = p.pos.level === 0 && D.inside !== 'cabin';
    // what the player gives away
    this.still = p.moving > .12 ? 0 : this.still + dt; const back = out && face < -.25; if (back && !this.looksBack) this.turns++; this.looksBack = back; if (p.moving > .3) this.way = face >= 0 ? 1 : -1;
    const e = 1 - Math.exp(-dt / 24); this.runs = lerp(this.runs, p.running ? 1 : 0, e); this.stills = lerp(this.stills, this.still > .6 ? 1 : 0, e); this.backs = lerp(this.backs, back ? 1 : 0, e); this.turns *= Math.exp(-dt / 30); if (p.torchOn !== this.torchWas) { this.torchWas = p.torchOn; this.flicks++; } this.flicks *= Math.exp(-dt / 30);
    this.style = this.runs > .22 ? 'run' : this.backs > .3 ? 'back' : this.stills > .5 ? 'still' : '';
    // how near the danger is
    let near = 0, seen = 0, chase = 0; for (const a of G.aliens) if (a.active && a !== this.ghost?.h && (a.pos.level || 0) === (p.pos.level === 's' ? -1 : p.pos.level)) { const d = this.dist(a.pos), hunting = a.state === 'hunt'; near = Math.max(near, clamp(1 - d / (hunting ? 26 : 14)) * (a.pose === 'pen' && !hunting ? .35 : 1)); if (hunting) { seen = Math.max(seen, a.seen || 0); if (a.seen > .55 && d < 15) chase = 1; } }
    for (const a of G.aliens) if (a.active && a !== this.ghost?.h && a.pose !== 'pen' && this.noticed(a)) { a.sawT = (a.sawT || 0) + dt; if (a.sawT > 1.2) this.known = 15; } else a.sawT = 0; this.known = Math.max(0, this.known - dt);          // near counts for little until you know about it
    this.threat = lerp(this.threat, near, 1 - Math.exp(-dt * 2)); const sign = clamp(this.turns * .22 + this.flicks * .1 + this.runs * .5 + this.stills * .35), dark = this.lit || p.pos.level === -1 && G.phase === 'below' ? 0 : 1, hush = this.quietT > 0 ? 1 : 0;
    this.adren *= Math.exp(-dt / 20); const wait = ss(3, 22, since) * (1 - ss(55, 110, since)) * this.mean;     // waiting for the next one is most of it, until it wears off
    const now = clamp(.1 + .46 * this.adren + .62 * wait + .42 * this.threat * (this.known > 0 ? 1 : .3) + .2 * seen * (this.known > 0 ? 1 : .4) + .12 * dark + .1 * hush + .16 * sign + .12 * clamp(D.off / 25) + (D.dreadBase || 0)); this.level = lerp(this.level, now, 1 - Math.exp(-dt / (now > this.level ? 1.1 : 7)));
    this.target = lerp(this.target, clamp(D.aim ?? curve(D.s)), 1 - Math.exp(-dt / 2.5));
    Object.assign(this.now, { t: t - this.t0, s: D.s, level: this.level, target: this.target });
    // deal
    this.busy = Math.max(0, this.busy - dt); const live = p.alive && !p.frozen && !D.dead && !D.won;
    if (live && !this.off && this.busy <= 0 && !D.soon() && !chase && !this.ghost && G.phase !== 'intro') { const short = this.target - this.level, due = since > this.gap * (short > .15 ? .8 : short > 0 ? 1 : 1.5); if (due && (this.try = (this.try || 0) - dt) <= 0) { this.try = .7; if (this.threat < .5 || this.target > .8 && since > 16) this.choose(since); } }
    for (let i = this.acts.length; i--;) { const a = this.acts[i]; a.T += dt; if (!live && !a.end || this.step(a, dt) || a.T >= a.dur) { this.acts.splice(i, 1); a.end?.(); } } this.runGhost(dt);
    // the hunter may push harder when the player is too comfortable, and backs off when they have had enough
    this.pressure = clamp(.25 + .55 * this.target + (this.target - this.level) * .7, .15, 1) * (D.mercy ?? 1); if (G.phase === 'hunt' && D.s > P.S.bog1) this.pressure = Math.max(this.pressure, .78 * (D.mercy ?? 1)); if (G.phase === 'home') this.pressure = Math.min(this.pressure, .55); for (const a of G.aliens) if (a.active && a.state === 'hunt') a.pressure = this.pressure * (a === D.hunter ? 1 : .7);
    this.torch(dt); this.beds(dt, chase, seen, near); if ((this.tick -= dt) <= 0) { this.tick = 1; this.log.push({ t: +(t - this.t0).toFixed(1), s: +D.s.toFixed(0), level: +this.level.toFixed(2), target: +this.target.toFixed(2), beat: '', note: G.phase + (this.threat > .1 ? ' threat ' + this.threat.toFixed(2) : '') }); if (this.log.length > 4000) this.log.splice(0, 1000); }
  }
  torch(dt) {
    const p = this.p, weak = Math.max(this.weak || 0, ...this.G.aliens.map(a => a.active && a.snuff || 0));                // snuff: how much of your light its coming takes
    if (this.failT <= 0) { p.interference = weak; return; } this.failT -= dt; const r = this.failT, a = this.failL - r, k = this.failK, soft = this.calm;
    if (this.failSlow) p.interference = k * ss(0, 4, a) * ss(0, 1.2, r) + (r < 1 && !soft ? .3 * Math.random() : 0);
    else p.interference = r <= 0 ? 0 : this.failL < 1 ? k : r < .5 ? (soft ? r / .5 : Math.sin(r * 61) > .1 ? .9 : .35) * k : a < .4 ? (soft ? a / .4 : Math.sin(a * 47) > -.2 ? .75 : .1) * k : k; p.interference = Math.max(weak, p.interference);
  }
  // The forest's own voice, the body's, and the small faults of the camera
  beds(dt, chase, seen, near) {
    const { G, D, p } = this, a = G.audio, L = this.level, low = p.pos.level === -1, under = low && G.phase === 'below', off = D.off || 0, calm = this.calm ? .3 : 1; if (this.quietT > 0 && (this.quietT -= dt) <= 0) { this.quietT = 0; a.alive?.(9); }
    const alive = this.quietT > 0 || low ? 0 : D.nature ?? .5; this.life = this.quietT > 0 ? 0 : lerp(this.life, alive, 1 - Math.exp(-dt / 5));     // it goes quiet at once, and comes back slowly
    a.set('crickets', this.life * .75 * (1 - clamp(off / 22))); a.set('night', low ? 0 : .25 + this.life * .45); a.set('wind', low ? .04 : this.quietT > 0 ? .05 : clamp(.2 + this.gust * .8 + (P.bog(p.pos.x, p.pos.z) > .5 ? .2 : 0))); tell(G.world.landscape, 'wind', this.quietT > 0 ? .02 : clamp(.22 + this.gust * .78));
    this.mist = lerp(this.mist, clamp((D.mist ?? .2) + this.mistUp + ss(12, 30, off) * .9), 1 - Math.exp(-dt * (off > 12 ? 1.5 : .35))); tell(G.world.landscape, 'mist', this.mist); { const m = this.mist, v = G.pipe.volumes; for (const q of v) { q.base ??= q.density; q.density = q.base * (q.torch ? .3 + 1.6 * m : .35 + 1.1 * m); } }     // how much of a beam hangs in the air
    a.set('drone_low', clamp((L - .25) * .9)); a.set('sub', clamp(.08 + L * .42 + this.threat * .3)); a.set('whisper', clamp(ss(.5, .9, L) * .5 + ss(10, 28, off) * .8 - (under ? .4 : 0))); a.set('tension', clamp(this.threat * .55 + seen * .5)); a.set('chase', chase);
    const m = D.hunter, by = m?.name === 'mourner' && m.active && m.mode === 'search' ? ss(3, 1.6, this.dist(m.pos)) : 0;       // she stands beside you and listens
    a.set('heart', Math.max(.62 * by, clamp(ss(.5, 1, L) * .5 + this.threat * .55 + chase * .3 - .1))); a.set('breath', Math.max(.2 * by, clamp(.06 + (1 - p.stamina) * .75 + ss(.45, 1, L) * .4)) * (p.breathHeld ? 0 : 1)); a.set('exposure', p.exposed); a.set('rumble', D.rum || 0);
    this.faultS -= dt; if (this.faultS <= 0) this.faults = 0; this.dark = Math.max(0, this.dark - dt); const fx = G.fx;
    fx.exposure = p.exposed; fx.glitch = Math.min(calm, clamp(this.faults)); fx.static = clamp(Math.max(this.faults ** 2 * .5, ss(24, 31, off) * .5)) * calm; a.set('static', clamp(this.faults * .5)); fx.dread = clamp(this.threat * .8 + ss(.6, 1, L) * .3); fx.breath = p.breathHeld ? 1 - p.lung : 0; if (this.dark > 0) fx.fade = 1;
  }
}
