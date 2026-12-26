// The exit interview: ten questions (and one more) on your own screen, and the floor behind you while you answer them.
// What you say decides what the night is made of (weights for eleven fears), and so does how you say it: the answer you nearly gave,
// looking over your shoulder, at the window or at the ceiling, holding your breath, how soon you wake the lamp when it goes out.
//   const I = new Interview(G, director)   in the director's constructor: the glass of the screen is painted from here on, so its shader is ready
//   I.begin({ skip })                      sits you down. skip: the answers of the last time, offered for holding E
//   I.update(dt, t)                        every frame until I.done; I.result = { main, second, scores, answers, notes }
//   I.sit(k)                               puts the camera into the chair (k 1) or on the way up from it (towards 0). Also used after the night
//   I.show(lines, o)                       any words on the screen, for the story
// decide(picks, extra) is the whole judgement without a screen; the tests use it (window.G.interview.constructor and the exports below).
import * as THREE from 'three';
import * as P from './plan.js';
const { clamp, ss } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const FEARS = ['dark', 'eyes', 'small', 'deep', 'tight', 'hound', 'party', 'doctor', 'fake', 'call', 'fall'];

// ---------- the form ----------
// w: what an answer says about you. again: what the form makes of it afterwards. short: how the end card quotes the question
// The questions are dry at first. The later ones know where you are sitting. Every fear is in three or four of them, and never twice in one
export const QUESTIONS = [
  { id: 'light', ask: 'When do you turn on the light in a room?', short: 'The light', say: [['Before I go in', { dark: 3 }], ['I say hello first', { call: 3 }], ['I count the furniture', { fake: 3 }], ['I leave it off', { eyes: 2, hound: 1 }]] },
  { id: 'seat', ask: 'Where do you sit in a meeting?', short: 'Your seat', say: [['Next to the door', { tight: 3 }], ['Where nobody sees me', { eyes: 3 }], ['Not by the window', { fall: 3 }], ['With my back to a wall', { hound: 3 }]] },
  { id: 'hair', ask: 'There is a hair on your sleeve.\nIt is not yours.', short: 'The hair', say: [['I check the other sleeve', { small: 3 }], ['I have it looked at', { doctor: 3 }], ['Somebody hugged me', { party: 3 }], ['I brush it off', { tight: 1, fall: 1, deep: 1 }]] },
  { id: 'swim', ask: 'You are out swimming.\nWhen do you turn back?', short: 'Swimming', say: [['When I lose the bottom', { deep: 3 }], ['When the sun goes', { dark: 2, deep: 1 }], ['When nobody is with me', { call: 3 }], ['When something keeps up', { hound: 3 }]] },
  { id: 'lift', ask: 'The lift stops between floors.\nWhat is worst?', short: 'The lift', say: [['Sharing the air', { tight: 3 }], ['What is under the carpet', { fall: 3 }], ['If the lamp stops too', { dark: 3 }], ['If the music goes on', { party: 3 }]] },
  { id: 'tiles', ask: 'What is above the ceiling tiles?', short: 'The ceiling', say: [['Pipes', { deep: 3 }], ['A nest', { small: 3 }], ['Room to crawl', { tight: 2 }], ['A camera', { eyes: 3 }]] },
  { id: 'party', ask: 'What do you avoid at the summer party?', short: 'The party', say: [['Whoever smiles longest', { party: 3 }], ['The running games', { hound: 3 }], ['The nice view', { fall: 3 }], ['Being asked how I feel', { doctor: 3 }]] },
  { id: 'three', ask: 'You wake at three.\nWhat do you check?', short: 'Three in the morning', say: [['My pulse', { doctor: 3 }], ['The sheets', { small: 3 }], ['The coat on the chair', { fake: 3 }], ['The telephone', { call: 3, eyes: 1 }]] },
  { id: 'refuse', ask: 'You may refuse one of these.', short: 'What you refused', refuse: true },
  { id: 'desk', ask: 'Who is sitting at desk 14?', short: 'Desk 14', say: [['Nobody', { call: 2, fall: 1 }, 'Nobody now'], ['It is too dark to see', { dark: 3 }, 'You were seen'], ['I would rather not look', { eyes: 3 }, 'That was right'], ['That is only a coat', { fake: 3 }, 'It was a coat']] },
  { id: 'hear', ask: 'What do you hear now?', short: 'What you heard', say: [['Water', { deep: 3 }], ['Something small', { small: 3 }], ['Breathing', { tight: 2, hound: 1 }], ['Wheels', { doctor: 3 }]] },
];
const REFUSE = { dark: 'A switch that does nothing', eyes: 'A room that goes quiet', small: 'A bed that moves', deep: 'A bath with no bottom', tight: 'A desk in a cupboard', hound: 'Steps that keep pace', party: 'A surprise party', doctor: 'An appointment', fake: 'A chair you do not know', call: 'A call from your own number', fall: 'A glass floor' };
const FIXED = QUESTIONS.filter(q => q.say);
// how somebody who answers by throwing dice would score: each fear is judged against that, so none has a head start
const BASE = Object.fromEntries(FEARS.map(f => { let m = 0, v = 0; for (const q of FIXED) { const w = q.say.map(a => a[1][f] || 0), a = w.reduce((s, x) => s + x, 0) / w.length; m += a; v += w.reduce((s, x) => s + (x - a) ** 2, 0) / w.length; } return [f, { m, sd: Math.sqrt(v) }]; }));
const TILT = { doctor: 0.09, small: 0.05, party: 0.04, hound: -0.05, tight: 0.03 };        // the last few per cent, measured
// picks: { light: 0, seat: 2, ..., refuse: 'deep' }. extra: what behaviour adds, in the same measure. A question not reached yet counts as an average answer
export function scores(picks, extra = {}) {
  const s = {}; for (const f of FEARS) { let r = 0; for (const q of FIXED) { const i = picks[q.id]; r += i === undefined ? q.say.reduce((n, a) => n + (a[1][f] || 0), 0) / q.say.length : q.say[i][1][f] || 0; } s[f] = (r - BASE[f].m) / BASE[f].sd + (TILT[f] || 0) + (picks.refuse === f ? 1 : 0) + clamp(extra[f] || 0, 0, 0.9); } return s;
}
// The rows stand in another order every night, so that whoever always takes the first one does not get the same night for ever. What is kept is the answer, never its row
export const shuffled = (list, rnd = Math.random) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const order = s => [...FEARS].sort((a, b) => s[b] - s[a]);
export const offered = (picks, extra) => { const o = order(scores(picks, extra)).slice(0, 4); return FEARS.filter(f => o.includes(f)); };
export function decide(picks, extra) { const s = scores(picks, extra), o = order(s); return { main: o[0], second: o[1], scores: s }; }
// the answers of somebody who is afraid of just this: for the checkpoints that begin after the interview, and for the tests
export function honest(f) { const picks = {}; for (const [n, q] of FIXED.entries()) { let b = (n + FEARS.indexOf(f) * 3) % q.say.length; q.say.forEach((a, i) => { if ((a[1][f] || 0) > (q.say[b][1][f] || 0)) b = i; }); picks[q.id] = b; } picks.refuse = f; return picks; }
export const written = (picks, how = {}) => QUESTIONS.map(q => ({ id: q.id, short: q.short, ask: q.ask.replace('\n', ' '), say: q.refuse ? REFUSE[picks.refuse] : q.say[picks[q.id] ?? 0][0], secs: 5, first: null, ...how[q.id] }));

// what it says it has found, and never the word for it
const FOUND = { dark: ['You leave a lamp on.', 'We have made a note of the switch.'], eyes: ['You felt that, on the back of your neck.', 'So did they.'], small: ['You are scratching your arm.', 'You have been for a while.'], deep: ['You like to see the bottom.', 'There will not be one.'], tight: ['You are breathing faster.', 'We counted.'],
  hound: ['You look round on the stairs.', 'It has learnt when.'], party: ['You left before the cake.', 'They kept you a piece.'], doctor: ['You let appointments pass.', 'This one will come to you.'], fake: ['You count things in a room.', 'Count them again.'], call: ['You leave the radio on at home.', 'It has learnt your name.'], fall: ['You do not stand near the window.', 'It is not the window.'] };

// ---------- the glass ----------
const CW = 1024, CH = 650, ROW = 86, TOP = 278, FONT = '"Helvetica Neue",Helvetica,Arial,sans-serif', PAPER = '#c3cbc6', INK = '#10181a';
const START = P.START, SC = P.SCREEN, LEAN = 0.37;

const HOW = 'Look at an answer.<small><kbd>W</kbd> <kbd>S</kbd> will do too</small>';

export class Interview {
  constructor(G, director) {
    Object.assign(this, { G, director, done: false, result: null, on: false, picks: {}, answers: {}, notes: [], extra: {}, n: -1, sel: -1, mode: 'idle', T: 0, typed: 0, lines: null, lean: 1, seatK: 0, glow: 0, glowTo: 0, byKey: 0, acts: [], back: { n: 0, was: false, secs: 0, quick: 0 }, seen: { window: 0, ceiling: 0 }, air: 0, busy: 0, skipT: 0, nap: null, dirty: true, power: 1 });
    G.interview = this; const c = this.canvas = document.createElement('canvas'); c.width = CW; c.height = CH; this.g = c.getContext('2d'); const x = this.tex = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.generateMipmaps = false; x.minFilter = x.magFilter = THREE.LinearFilter; x.anisotropy = 4;
    this.black(); this.hang();
  }
  // onto the glass that props.js has made
  hang() { const s = this.G.world.screen; if (!s) return; if (typeof s.show === 'function') s.show(this.tex, 0); else { s.material.map = this.tex; s.material.needsUpdate = true; } this.light(0); }
  light(k) { this.glow = k; const { world: W } = this.G, s = W.screen, l = W.tvLight; if (s) { if (typeof s.show === 'function') s.show(this.tex, k); else s.material.color.setScalar(0.8 * k); } if (l) { l.position.set(SC.x, SC.y + 0.36, SC.z + 0.3); l.color.setHex(0xd2e2e6); l.intensity = 0.85 * k * (this.pale ?? 1); } }
  at(secs, fn) { this.acts.push([this.G.t + secs, fn]); }
  sound(n, o) { return this.G.audio.play(n, o); }
  // a point on the floor, for the ears
  spot(zone) { const l = this.G.world.lamps.find(q => q.zone === zone); return V(l.x, l.y, l.z); }
  zone(z, on, gain = 0.8) { const L = this.G.world.light(z, on ? 1 : 0, { rate: on ? 14 : 20 }); if (L.length) this.sound(on ? 'panel_on' : 'panel_off', { pos: this.spot(z), gain }); }

  // ---------- begin ----------
  begin({ skip = null } = {}) {
    const { G } = this, p = G.player, W = G.world; this.skip = skip; p.teleport({ ...START, yaw: 0 }); p.frozen = true; p.hasTorch = p.torchOn = false; p.pitch = p.look.pitch = -0.13; this.seatK = 1; this.on = true; this.t0 = G.t;
    W.light('all', 1, { rate: 99 }); for (const z of ['exit', 'boss', 'meeting', 'archive', 'server', 'toilets', 'kitchen', 'lobby']) W.light(z, 0, { rate: 99 });
    this.power = 1; this.say(['Exit interview'], { small: 'Form 7-B. Ten questions.', secs: skip ? 4.2 : 3.4, then: () => this.next() }); this.glowTo = 1; this.at(0.4, () => this.sound('beep_soft', { pos: this.eyeAt(), gain: 0.5 }));
  }
  eyeAt() { return V(SC.x, SC.y, SC.z + 0.05); }
  // ---------- words ----------
  say(lines, { small = '', secs = 2.6, then = null, plain = false } = {}) { this.mode = 'say'; this.lines = lines; this.small = small; this.T = 0; this.secs = secs; this.then = then; this.typed = 0; this.full = lines.join('\n').length; this.plain = plain; this.sel = -1; this.dirty = true; }
  show(lines, o = {}) { this.say(lines, { secs: 1e9, ...o }); this.glowTo = 1; }
  next() {
    this.n++; const q = this.q = QUESTIONS[this.n]; if (!q) return this.finish();
    this.options = shuffled(q.refuse ? offered(this.picks, this.behaviour()).map(f => [REFUSE[f], f]) : q.say); this.mode = 'ask'; this.open = false; this.T = 0; this.typed = 0; this.full = q.ask.length; this.sel = -1; this.first = null; this.hover = {}; this.moved = 0; this.tap = false; this.waited = 0; this.dirty = true; this.behind(q.id);
  }
  // ---------- what goes on behind you ----------
  behind(id) {
    const W = this.G.world, S = (n, z, gain) => this.sound(n, { pos: this.spot(z), gain });
    if (id === 'seat') this.at(3, () => { for (const z of ['corrW', 'corrE', 'corrL']) this.zone(z, false, 0.5); });
    if (id === 'hair') this.at(2.5, () => { this.zone('sw', false); this.at(1.6, () => this.zone('passage', false, 0.5)); });
    if (id === 'swim') this.at(3.5, () => this.zone('se', false, 1));
    if (id === 'lift') { this.at(1.5, () => this.zone('nw', false, 1)); this.at(5.5, () => S('lift_ding', 'lobby', 0.8)); }
    if (id === 'tiles') { this.at(3, () => S('tile_shift', 'sw', 0.5)); this.at(7, () => { this.zone('corrW', true, 0.6); this.at(7, () => this.zone('corrW', false, 0.6)); }); }
    if (id === 'three') { this.turn14(1); this.at(2.4, () => this.sound('chair_creak', { pos: this.d14(), gain: 0.35 })); }
    if (id === 'party') this.at(3, () => S('door_office_close', 'kitchen', 0.6));
    if (id === 'refuse') this.at(4, () => this.sleep());
    if (id === 'hear') { this.at(0.2, () => this.G.audio.hush?.(5)); }
  }
  d14() { const d = P.DESKS[14].seat; return V(d.x, 0.6, d.z); }
  // The lamp over you has stopped believing that anybody is here. Move, and it believes you. Sit still, and somebody else will wake one for you, behind your back
  sleep() { if (this.nap || this.mode === 'mirror') return; this.nap = { t: 0, turn: 0, yaw: this.G.player.yaw }; this.zone('ne', false, 1.1); }
  napping(dt) {
    const N = this.nap, p = this.G.player; if (!N) return; N.t += dt; N.turn += Math.abs(wrap(p.yaw - N.yaw)); N.yaw = p.yaw;
    if (N.turn > 0.5 && N.t > 0.5) { this.zone('ne', true, 1.1); if (N.t < 3) this.extra.dark = (this.extra.dark || 0) + 0.35; this.note({ k: 'lamp', secs: N.t }); this.nap = null; if (N.other) this.zone('se', false, 0.8); }
    else if (N.t > 8 && !N.other) { N.other = true; this.zone('se', true, 1); this.sound('chair_creak', { pos: this.d14(), gain: 0.45 }); this.extra.call = (this.extra.call || 0) + 0.35; this.note({ k: 'still' }); }
    else if (N.t > 15) { this.zone('se', false, 0.8); this.at(1, () => this.zone('ne', true, 1.1)); this.nap = null; }
  }

  // ---------- answering ----------
  // which row the middle of the picture is on: -1 none, null not on the screen at all
  gaze() { const { G } = this, o = G.camera.position, f = G.camera.getWorldDirection(this._f ||= V()); if (f.z > -0.05) return null; const k = (SC.z - o.z) / f.z, u = (o.x + f.x * k - SC.x) / SC.w + 0.5, v = 0.5 - (o.y + f.y * k - SC.y) / SC.h; if (u < -0.12 || u > 1.12 || v < -0.2 || v > 1.25) return null; const r = Math.floor((v * CH - TOP) / ROW); return r >= 0 && r < (this.options?.length || 0) ? r : -1; }
  pick(i) { if (i === this.sel) return; this.sel = i; this.dirty = true; if (i >= 0) this.sound('type', { pos: this.eyeAt(), gain: 0.25, rate: 1.15 }); }
  choosing(dt) {
    const { input: I, pad } = this.G, n = this.options.length, hit = (...k) => k.some(c => I.pressed.has(c)), D = i => pad?.active && pad.was[i] > 0.5, push = I.move ? (I.move.y > 0.55 ? 1 : I.move.y < -0.55 ? -1 : 0) : 0, st = D(12) ? 1 : D(13) ? -1 : push;
    let d = 0; if (hit('KeyW', 'ArrowUp')) d = -1; if (hit('KeyS', 'ArrowDown')) d = 1; if (st !== (this.stick || 0)) { this.stick = st; if (st) { d = -st; this.stickT = 0.4; } } else if (st && (this.stickT -= dt) < 0) { d = -st; this.stickT = 0.22; }
    if (Math.abs(I.dx) + Math.abs(I.dy) > 1.5) this.byKey = Math.max(0, this.byKey - dt * 5); const g = this.gaze();
    if (d) { this.byKey = 1; this.pick(this.sel < 0 ? (d > 0 ? 0 : n - 1) : clamp(this.sel + d, 0, n - 1)); } else if (this.byKey <= 0 && g !== null && g >= 0) this.pick(g);
    // an answer that was all but given: chosen by moving to it (not the row the eyes happened to be on), and rested on for long once everything has been read
    if (d) this.moved = 99; else this.moved += Math.abs(I.dx) + Math.abs(I.dy); if (this.sel >= 0 && this.moved > 25 && this.T > 1.4 + n * 0.4) { this.hover[this.sel] = (this.hover[this.sel] || 0) + dt; if (this.hover[this.sel] > 1.5 && this.first === null) this.first = this.sel; }
    for (let i = 0; i < n; i++) if (hit('Digit' + (i + 1), 'Numpad' + (i + 1))) { this.pick(i); return this.answer(i); }
    if (this.sel < 0 && hit('KeyE', 'Enter')) { this.byKey = 1; return this.pick(0); }      // chosen nothing yet: the first press takes hold of the first answer
    if (this.T > 0.3 && this.sel >= 0 && (g !== null || this.byKey > 0) && (hit('Enter', 'Mouse') || this.tapped(hit('KeyE')))) this.answer(this.sel);
    // nobody answers: somebody behind you grows impatient, and the way to answer is said again
    if (this.T > 30 + this.waited * 45) { this.waited++; this.sound('chair_creak', { pos: this.d14(), gain: 0.3 }); if (this.n < 9) this.help(HOW); }
  }
  // while the old answers are on offer E is also held down for them: then it answers when it is let go
  tapped(hit) { if (!this.skip) return hit; if (hit) this.tap = true; if (!this.tap || this.G.input.keys.has('KeyE')) return false; this.tap = false; return true; }
  note(o) { this.notes.push(o); }
  answer(i) {
    const q = this.q, o = this.options[i], secs = this.askT; this.sel = i; this.picks[q.id] = q.refuse ? o[1] : q.say.indexOf(o); const first = this.first !== null && this.first !== i ? this.options[this.first] : null;
    this.answers[q.id] = { secs, first: first?.[0] || null }; if (first && !q.refuse) { for (const f in first[1]) this.extra[f] = (this.extra[f] || 0) + first[1][f] * 0.1; } if (first) this.note({ k: 'changed', q: q.id, short: q.short, from: first[0], to: o[0] }); if (secs > 12) this.extra.doctor = Math.min(0.36, (this.extra.doctor || 0) + 0.12), this.note({ k: 'slow', q: q.id, short: q.short, secs });
    this.mode = 'taken'; this.T = 0; this.dirty = true; this.sound('beep_soft', { pos: this.eyeAt(), gain: 0.55 });
  }
  // the form has something to say now and then. Three times at most, and only what is true
  remark() {
    const a = this.answers[this.q.id], id = this.q.id, b = this.back.n; if ((this.said || 0) > 2) return null; const say = l => { this.said = (this.said || 0) + 1; return l; };
    if (id === 'three') return say(b ? ['You have looked behind you', b === 1 ? 'once.' : b === 2 ? 'twice.' : `${b} times.`] : ['You have not looked', 'behind you.']);
    if (this.said || ['light', 'seat', 'party', 'refuse', 'desk', 'hear'].includes(id)) return id === 'refuse' && a.first ? say(['It was the other one', 'you looked at first.']) : null;
    if (a.first) return say(['You nearly said:', `${a.first}.`]); if (a.secs > 13) return say([`${Math.round(a.secs)} seconds.`, 'Thank you for your time.']); return id === 'tiles' ? say(['Please do not look up.']) : null;
  }
  taken() {
    const q = this.q; if (q.id === 'desk') return this.mirror(); const r = this.remark(); if (r) this.say(r, { secs: 2.9, then: () => this.next() }); else this.next();
  }
  // ---------- the good moment ----------
  // The screen goes black, and black glass is a mirror: the floor behind you, one lamp on, you with the little red light on your chest, and somebody at desk 14 who gets up.
  mirror() {
    this.mode = 'mirror'; this.T = 0; this.M = { up: 0, gone: 0, wait: 5 }; this.nap = null; this.G.world.light('ne', 0, { rate: 40 }); this.sound('panel_off', { pos: this.spot('ne'), gain: 1 }); this.black(); this.pale = 0.05;
    this.steps = [[0.7, () => this.zone('se', true, 0.9)], [3.1, () => this.sound('chair_creak', { pos: this.d14(), gain: 0.55 })], [5.9, () => { this.M.gone = 1; this.zone('se', false, 1); }],
      [6.7, () => { this.pale = 1; const o = this.options[this.sel]; this.zone('ne', true, 1); this.sound('beep_soft', { pos: this.eyeAt(), gain: 0.5 }); this.turn14(2); this.mode = 'edit'; this.T = 0; this.edit = { from: o[0], to: o[2], n: o[0].length, back: true, w: 0.7 }; this.dirty = true; }]];
  }
  // it waits until you look at the glass, but not for ever
  mirrored(dt) { const M = this.M; if (this.T < 2.9 && this.gaze() === null && (M.wait -= dt) > 0) this.T = Math.min(this.T, 0.6); while (this.steps[0] && this.T >= this.steps[0][0]) this.steps.shift()[1](); if (this.mode !== 'mirror') return; M.up = ss(3.2, 4.9, this.T); this.reflect(); }
  editing(dt) { const E = this.edit; if ((E.w -= dt) > 0) return; if (E.back) { E.n--; E.w = 0.045; if (E.n <= 0) { E.back = false; E.w = 0.7; } } else if (E.n < E.to.length) { E.n++; E.w = 0.07 + Math.random() * 0.09; this.sound('type', { pos: this.eyeAt(), gain: 0.4 }); } else if (!E.end) { E.end = true; E.w = 1.9; } else this.next(); this.dirty = true; }

  finish() {
    const x = this.extra = this.behaviour(), r = decide(this.picks, x); this.result = { ...r, answers: written(this.picks, this.answers), notes: this.notes, looks: this.back.n, picks: { ...this.picks } }; const b = this.back.n; if (b) this.note({ k: 'back', n: b }); else this.note({ k: 'never' }); if (this.seen.window > 6) this.note({ k: 'window' }); if (this.air > 4) this.note({ k: 'air', secs: this.air });
    const w = this.director.want; if (w && w !== r.main) { r.second = r.main; this.result.second = r.main; this.result.main = w; } this.close(FOUND[this.result.main]);
  }
  close(found) {
    this.last = 0; const L = [[['Thank you.', 'That was the last question.'], 2.8], [[found[0]], 3], [[found[1]], 2.8], [['The floor is being', 'prepared for you.'], 3], [['You may go home.'], 2.2]]; const go = () => { const l = L.shift(); if (!l) return this.over(); if (l[0][0].startsWith('The floor')) { this.zone('ne', true, 0); this.at(1.2, () => this.sound('tile_shift', { pos: this.spot('nw'), gain: 0.4 })); } this.say(l[0], { secs: l[1], then: go }); }; go();
  }
  // up from the chair. The director takes it from here
  over() { this.mode = 'idle'; this.done = true; this.director.answered?.(this.result); }
  // the answers of the last time. The form is never surprised
  jump() { const s = this.skip; this.skip = null; this.skipT = 0; this.acts = []; this.result = s; this.help(''); this.say(['We still have', 'your answers.'], { secs: 2.2, then: () => { for (const z of ['corrW', 'corrE', 'corrL', 'passage', 'sw', 'se', 'nw']) this.G.world.light(z, 0, { rate: 6 }); this.sound('panel_off', { pos: this.spot('se'), gain: 1 }); this.close(FOUND[s.main]); } }); }

  // the chair at desk 14: first turned half round, then out from the desk and looking at you
  turn14(k) { const c = this.G.world.chairs?.[14]; if (!c) return; const [x, z] = c.home, to = Math.atan2(START.x - x, START.z - z); if (k === 1) c.move(x, z, to + 0.9); else c.move(x + (START.x - x) * 0.09, z + (START.z - z) * 0.09, to); }
  help(text) { if (text !== this.helped) { this.helped = text; this.G.ui.goal(text); } }      // up in the corner, off the screen's words

  // ---------- how you behave ----------
  behaviour() { const x = { ...this.extra }, add = (f, v) => { x[f] = (x[f] || 0) + Math.min(0.6, v); }; add('eyes', this.back.n * 0.14); add('hound', this.back.quick * 0.2); add('small', this.seen.ceiling * 0.09); add('tight', this.seen.window * 0.03); add('fall', this.seen.window * 0.04); add('deep', this.air * 0.1); add('fake', this.back.secs * 0.04); return x; }
  watch(dt) {
    const { player: p, input: I } = this.G, y = Math.abs(wrap(p.yaw)), B = this.back; if (y > 1.9) { B.secs += dt; if (!B.was) { B.was = true; B.n++; if ((p.turn || 0) ** 2 > 9) B.quick++; } } else if (y < 1.2) B.was = false;
    if (p.pitch > 0.55) this.seen.ceiling += dt; else if (y < 1.9 && p.pitch > 0.08 && p.pitch < 0.55) this.seen.window += dt;
    const hold = I.keys.has('Space') && p.lung > 0 && !this.spent; if (hold) { this.air += dt; p.breathHeld = true; p.lung = Math.max(0, p.lung - dt / 9 - dt / 6.5); if (!p.lung) { this.spent = true; this.sound('gasp', { gain: 0.7 }); } } else if (!I.keys.has('Space')) this.spent = false;
  }
  look(dt) {
    const { player: p, input: I } = this.G, was = p.yaw; p.yaw -= I.dx * 0.0021 * (1 - 0.35 * this.lean); p.pitch = clamp(p.pitch - I.dy * 0.0019 * (1 - 0.35 * this.lean), -1, 1.1); const w = Math.abs(wrap(p.yaw - was)) / Math.max(dt, 1e-3);
    if (w > 2.2 && (this.creak = (this.creak || 0) - dt) < 0) { this.creak = 1.6; this.sound('chair_creak', { gain: 0.35 }); }
  }
  // the camera on its chest strap, in a chair: nearer to the glass while you read, and up when you get up
  sit(k = this.seatK) {
    const { player: p, camera: c } = this.G, y = wrap(p.look.yaw), near = Math.max(0, 1 - Math.abs(y) / 0.75) * clamp(1 - (p.look.pitch - 0.1) / 0.35); this.lean = damp(this.lean, ss(0, 1, near), 3.2, this.G.dt || 0.016); if (k <= 0) return;
    const T = this.G.t, l = this.lean, x = START.x - Math.sin(y) * 0.07, z = START.z - LEAN * l - Math.cos(y) * 0.07 * (1 - l), h = 1.2 - 0.05 * l + Math.sin(T * 1.4) * 0.0035, q = this._q ||= V(); q.set(x, h, z).lerp(p.eye, 1 - ss(0, 1, k)); c.position.copy(q); c.rotation.set(p.look.pitch + Math.sin(T * 1.4) * 0.003, p.look.yaw + Math.sin(T * 0.43) * 0.003, Math.sin(T * 0.6) * 0.004, 'YXZ'); c.updateMatrixWorld(true); p.eye.copy(c.position);
  }

  update(dt, t) {
    const { G } = this; if (!this.on) return; this.look(dt); this.watch(dt); this.sit(1); this.T += dt; for (const a of [...this.acts]) if (G.t >= a[0]) { this.acts.splice(this.acts.indexOf(a), 1); a[1](); } this.napping(dt);
    if (this.glow !== this.glowTo || this.mode === 'mirror') { const g = this.mode === 'mirror' ? 1 : this.glowTo; this.light(Math.abs(g - this.glow) < 0.01 ? g : damp(this.glow, g, 5, dt)); }
    const type = rate => { if (this.typed < this.full) { const was = Math.floor(this.typed); this.typed = Math.min(this.full, this.typed + dt * rate); if (Math.floor(this.typed) !== was) { this.dirty = true; if (Math.floor(this.typed) % 3 === 0) this.sound('type', { pos: this.eyeAt(), gain: 0.16 + 0.02 * Math.max(0, this.n) }); } return false; } return true; };
    if (this.mode === 'say') { if (type(26) || this.plain) if (this.T > this.secs + this.full / 26 - 0.6) { const f = this.then; this.then = null; if (f) f(); } }
    else if (this.mode === 'ask') { if (type(this.q.id === 'desk' ? 11 : 30)) { this.askT = this.T - this.full / 30; if (!this.open) { this.open = true; this.dirty = true; this.T = 0; } this.askT = this.T; this.choosing(dt); } else this.open = false; }
    else if (this.mode === 'taken') { if (this.T > 0.55) this.taken(); }
    else if (this.mode === 'mirror') this.mirrored(dt);
    else if (this.mode === 'edit') this.editing(dt);
    // the first time nobody can leave
    if (this.skip && this.mode !== 'idle') { if (this.n < 1) { const e = G.input.keys.has('KeyE'); this.help('<kbd>E</kbd> hold to keep your old answers'); this.skipT = e || G.pad?.active && G.pad.was[0] > 0.5 ? this.skipT + dt : 0; if (this.skipT > 0.9) this.jump(); } else { this.skip = null; this.help(''); } }
    else if (this.n === 0 && this.mode === 'ask' && this.open) this.help(this.sel < 0 ? HOW : '<kbd>E</kbd> answer'); else if (this.n === 0 || !this.waited) this.help('');
    if (this.dirty && this.mode !== 'mirror') this.paint();
  }

  // ---------- painting ----------
  black() { const g = this.g; g.fillStyle = '#030405'; g.fillRect(0, 0, CW, CH); this.tex.needsUpdate = true; }
  wrapText(s, w) { const g = this.g, out = []; let l = ''; for (const x of s.split(' ')) { const n = l ? l + ' ' + x : x; if (g.measureText(n).width > w && l) { out.push(l); l = x; } else l = n; } out.push(l); return out; }
  paint() {
    this.dirty = false; const g = this.g; g.textBaseline = 'alphabetic'; g.fillStyle = PAPER; g.fillRect(0, 0, CW, CH);
    g.fillStyle = '#3c4a4c'; g.fillRect(0, 0, CW, 58); g.fillStyle = '#dbe2de'; g.font = `600 30px ${FONT}`; g.fillText('Exit interview', 36, 40); if (this.n >= 0 && this.q && this.mode !== 'say') { const s = `${this.n + 1} of 10`; g.fillText(s, CW - 36 - g.measureText(s).width, 40); }
    g.fillStyle = INK; if (this.mode === 'say') {
      g.font = `600 76px ${FONT}`; const all = this.lines.join('\n').slice(0, Math.floor(this.typed)).split('\n'); all.forEach((l, i) => { let f = 76; g.font = `600 ${f}px ${FONT}`; while (g.measureText(this.lines[i]).width > CW - 90 && f > 44) g.font = `600 ${--f}px ${FONT}`; g.fillText(l, 48, 250 + i * 98 - (this.lines.length > 2 ? 60 : 0)); });
      if (this.small && this.typed >= this.full) { g.font = `400 44px ${FONT}`; g.fillStyle = '#3a4648'; g.fillText(this.small, 50, 250 + this.lines.length * 98); }
    } else if (this.q) {
      g.font = `600 62px ${FONT}`; const L = this.q.ask.split('\n').flatMap(s => this.wrapText(s, CW - 84)); let left = Math.floor(this.typed); L.forEach((l, i) => { g.fillText(l.slice(0, Math.max(0, left)), 42, 138 + i * 72); left -= l.length + 1; });
      if (this.typed >= this.full) this.options.forEach((o, i) => {
        const y = TOP + i * ROW, on = i === this.sel, gone = (this.mode === 'taken' || this.mode === 'edit') && !on; g.fillStyle = on ? '#152124' : '#b2bcb6'; if (!gone) { g.beginPath(); g.roundRect ? g.roundRect(34, y + 4, CW - 68, ROW - 10, 8) : g.rect(34, y + 4, CW - 68, ROW - 10); g.fill(); }
        g.fillStyle = on ? '#eef3ef' : gone ? '#98a39d' : INK; g.font = `500 48px ${FONT}`; const E = this.edit, txt = this.mode === 'edit' && on ? (E.back ? E.from : E.to).slice(0, E.n) + '|' : o[0]; g.fillText(txt, 62, y + 57);
      });
    }
    this.tex.needsUpdate = true;
  }
  // Painted small and stretched, so it is as soft as a reflection in a dark screen. Everything the wrong way round, as in a mirror
  reflect() {
    const s = this.S ||= (() => { const c = document.createElement('canvas'); c.width = 192; c.height = 122; return c.getContext('2d'); })(), T = this.T, M = this.M, lamp = M.gone ? Math.max(0, 1 - (T - 5.9) * 6) : ss(0.75, 1, T) * (T < 1.3 && !this.G.settings.calm ? 0.55 + 0.45 * Math.sin(T * 60) : 1), sway = Math.sin(T * 1.1) * 0.8, g = s; g.globalAlpha = 1; g.fillStyle = '#040607'; g.fillRect(0, 0, 192, 122);
    // the room: a ceiling, four panels going away from you, the desks as dark bars, the corridor's gap at the back
    const a = 0.55 * lamp; let q = g.createRadialGradient(112, 40, 2, 112, 44, 86); q.addColorStop(0, `rgba(120,132,126,${a})`); q.addColorStop(0.5, `rgba(58,66,64,${a})`); q.addColorStop(1, 'rgba(8,10,11,0)'); g.fillStyle = q; g.fillRect(0, 0, 192, 122);
    g.fillStyle = `rgba(214,226,214,${0.95 * lamp})`; for (const [x, y, w, h] of [[92, 14, 30, 5], [136, 14, 30, 5], [98, 27, 18, 3], [128, 27, 18, 3]]) { g.beginPath(); g.moveTo(x + w * 0.18, y); g.lineTo(x + w * 0.82, y); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.fill(); }
    g.fillStyle = `rgba(6,8,9,${0.9})`; g.fillRect(84, 68, 74, 5); g.fillRect(70, 77, 100, 9); g.fillRect(96, 60, 15, 10); g.fillRect(128, 60, 15, 10);
    // desk 14: a head and shoulders over the screen; then more of it, and more than there should be
    if (!M.gone && lamp > 0) { const u = M.up, x = 121 + u * 3, y = 63 - u * 25; g.fillStyle = 'rgba(3,4,5,.97)'; g.beginPath(); g.ellipse(x, y - 5, 3.7, 5.1, 0.06 * u, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 1.8, y - 1.5); g.quadraticCurveTo(x - 9.5, y + 1, x - 9.5, y + 9); g.lineTo(x - 8, 74); g.lineTo(x + 8, 74); g.lineTo(x + 9.5, y + 9); g.quadraticCurveTo(x + 9.5, y + 1, x + 1.8, y - 1.5); g.fill(); }
    // you, near and large, darker than the rest
    g.fillStyle = 'rgba(2,3,3,.98)'; g.beginPath(); g.ellipse(62 + sway, 47, 16, 21, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(54 + sway, 62); g.quadraticCurveTo(16 + sway, 74, 10 + sway, 122); g.lineTo(114 + sway, 122); g.quadraticCurveTo(108 + sway, 74, 70 + sway, 62); g.fill();
    if (T % 1.6 < 1) { q = g.createRadialGradient(70 + sway, 98, 0, 70 + sway, 98, 5); q.addColorStop(0, 'rgba(255,70,50,.95)'); q.addColorStop(0.3, 'rgba(200,30,20,.5)'); q.addColorStop(1, 'rgba(120,0,0,0)'); g.fillStyle = q; g.fillRect(60, 88, 22, 20); }
    const c = this.g; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(s.canvas, 0, 0, CW, CH); this.tex.needsUpdate = true;
  }
  reset() { this.light(0); this.black(); this.on = false; this.acts = []; this.nap = null; }
}
