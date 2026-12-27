// The exit interview: five questions (and one more) on your own screen, and the floor behind you while you answer them.
// Four of the ten in the pool are drawn for a night, always so that each of the thirteen fears can be the answer to one of them, and not those of the night before.
// From the third question on it frightens, quietly: three things a night, the last of them always in the black glass (SCARES, below).
// What you say decides what the night is made of (weights for thirteen fears), and so does how you say it: the answer you nearly gave,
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
export const FEARS = ['dark', 'eyes', 'small', 'deep', 'tight', 'hound', 'party', 'doctor', 'fake', 'call', 'fall', 'double', 'hush'];

// ---------- the form ----------
// w: what an answer says about you. again: what the form makes of it afterwards. short: how the end card quotes the question
// The questions are dry at first, then they come home with you, then they know where you are sitting. Every fear is in three or four of them, and never twice in one. Which of them are asked: form(), below.
// slip: the same question once more, as it is put when it forgets that this is an office. The answers fit both
export const QUESTIONS = [
  { id: 'light', ask: 'When do you turn on the light in a room?', short: 'The light', say: [['Before I go in', { dark: 3 }], ['When I have listened', { hush: 3 }], ['I count the furniture', { fake: 3 }], ['I leave it off', { eyes: 2, hound: 1 }]] },
  { id: 'seat', ask: 'Where do you sit in a meeting?', short: 'Your seat', say: [['Next to the door', { tight: 3 }], ['Where nobody sees me', { eyes: 3 }], ['Not by the window', { fall: 3 }], ['With my back to a wall', { hound: 3 }]] },
  { id: 'hair', ask: 'There is a hair on your sleeve.\nIt is not yours.', short: 'The hair', say: [['I check the other sleeve', { small: 3 }], ['I have it looked at', { doctor: 3 }], ['Somebody hugged me', { party: 3 }], ['But it is my colour', { double: 3 }]] },
  { id: 'swim', ask: 'You are out swimming.\nWhen do you turn back?', short: 'Swimming', say: [['When I lose the bottom', { deep: 3 }], ['When the sun goes', { dark: 2, deep: 1 }], ['When nobody is with me', { call: 3 }], ['When something keeps up', { hound: 3 }]] },
  { id: 'lift', ask: 'The lift stops between floors.\nWhat is worst?', short: 'The lift', say: [['Sharing the air', { tight: 3 }], ['What is under the carpet', { fall: 3 }], ['If the lamp stops too', { dark: 3 }], ['If the music goes on', { party: 3 }]] },
  { id: 'tiles', ask: 'What is above the ceiling tiles?', slip: 'What is above your bed?', short: 'The ceiling', say: [['Pipes', { deep: 3 }], ['A nest', { small: 3 }], ['Room to crawl', { tight: 2 }], ['A camera', { eyes: 3 }]] },
  { id: 'three', ask: 'You wake at three.\nWhat do you check?', slip: 'You woke at three last night.\nWhat did you check?', short: 'Three in the morning', say: [['My pulse', { doctor: 3 }], ['The sheets', { small: 3 }], ['The coat on the chair', { fake: 3 }], ['The telephone', { call: 3, eyes: 1 }]] },
  { id: 'home', ask: 'You come home late.\nWhat is wrong?', short: 'Coming home', say: [['I am in bed already', { double: 3 }], ['My key is so loud', { hush: 3 }], ['Somebody baked a cake', { party: 3 }], ['One stair is missing', { fall: 3 }]] },
  { id: 'name', ask: 'Somebody says your name.\nWhat then?', short: 'Your name', say: [['I make no sound', { hush: 3 }], ['I answer', { call: 3 }], ['It is my own voice', { double: 3 }], ['I walk faster', { hound: 3 }]] },
  { id: 'refuse', ask: 'You may refuse one of these.', short: 'What you refused', refuse: true },
  { id: 'desk', ask: 'Who is sitting at desk 14?', short: 'Desk 14', say: [['I am', { double: 3 }, 'Not any more'], ['It is too dark to see', { dark: 3 }, 'You were seen'], ['I would rather not look', { eyes: 3 }, 'That was right'], ['That is only a coat', { fake: 3 }, 'It was a coat']] },
  { id: 'hear', ask: 'What do you hear now?', slip: 'What do you hear\nwhen I stop typing?', short: 'What you heard', say: [['Water', { deep: 3 }], ['Something small', { small: 3 }], ['Breathing', { tight: 2, hound: 1, hush: 1 }], ['Wheels', { doctor: 3 }]] },
];
const REFUSE = { dark: 'A switch that does nothing', eyes: 'A room that goes quiet', small: 'A bed that moves', deep: 'A bath with no bottom', tight: 'A desk in a cupboard', hound: 'Steps that keep pace', party: 'A surprise party', doctor: 'An appointment', fake: 'A chair you do not know', call: 'A call from your own number', fall: 'A glass floor', double: 'Somebody in your coat', hush: 'A cough you must hold in' };
const FIXED = QUESTIONS.filter(q => q.say);
// the form of one night: four from the pool, then the refusal, then desk 14, which was never announced. ids, in the order they are put
export const ASKED = 5, POOL = ['light', 'seat', 'hair', 'swim', 'lift', 'tiles', 'three', 'home', 'name', 'hear'];
const covers = ids => FEARS.every(f => ids.some(id => FIXED.find(q => q.id === id).say.some(a => (a[1][f] || 0) > 1)));
const FORMS = []; for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) for (let c = b + 1; c < 10; c++) for (let d = c + 1; d < 10; d++) { const l = [a, b, c, d].map(i => POOL[i]); if (covers([...l, 'desk'])) FORMS.push(l); }
export function form(last = [], rnd = Math.random) { const same = l => l.filter(id => last.includes(id)).length, least = Math.max(1, Math.min(...FORMS.map(same))), l = FORMS.filter(x => same(x) <= least); return [...l[Math.floor(rnd() * l.length)], 'refuse', 'desk']; }
// how somebody who answers by throwing dice would score on the same form: each fear is judged against that, so none has a head start
const bases = new Map(), judged = picks => {
  const k = picks.form ? picks.form.join() : 'all'; if (bases.has(k)) return bases.get(k); const qs = picks.form ? FIXED.filter(q => picks.form.includes(q.id)) : FIXED;
  const B = Object.fromEntries(FEARS.map(f => { let m = 0, v = 0; for (const q of qs) { const w = q.say.map(a => a[1][f] || 0), a = w.reduce((s, x) => s + x, 0) / w.length; m += a; v += w.reduce((s, x) => s + (x - a) ** 2, 0) / w.length; } return [f, { m, sd: Math.sqrt(v) || 1 }]; })), r = { qs, B }; bases.set(k, r); return r;
};
// with so few questions many fears end level: a coin of tonight decides between them, kept with the answers, so that they mean the same the next time
const coin = (toss, i) => { const x = Math.sin((toss + 1) * 127.1 + i * 311.7) * 43758.5453; return x - Math.floor(x); }, REFUSED = 1.6;
// picks: { form: [...], toss, light: 0, seat: 2, ..., refuse: 'deep' }. extra: what behaviour adds, in the same measure. A question not reached yet counts as an average answer
export function scores(picks, extra = {}) {
  const s = {}, { qs, B } = judged(picks); for (const [n, f] of FEARS.entries()) { let r = 0; for (const q of qs) { const i = picks[q.id]; r += i === undefined ? q.say.reduce((k, a) => k + (a[1][f] || 0), 0) / q.say.length : q.say[i][1][f] || 0; } s[f] = (r - B[f].m) / B[f].sd + 0.12 * coin(picks.toss || 0, n) + (picks.refuse === f ? REFUSED : 0) + clamp(extra[f] || 0, 0, 0.9); } return s;
}
// The rows stand in another order every night, so that whoever always takes the first one does not get the same night for ever. What is kept is the answer, never its row
export const shuffled = (list, rnd = Math.random) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const order = s => [...FEARS].sort((a, b) => s[b] - s[a]);
export const offered = (picks, extra) => { const o = order(scores(picks, extra)).slice(0, 4); return FEARS.filter(f => o.includes(f)); };
export function decide(picks, extra) { const s = scores(picks, extra), o = order(s); return { main: o[0], second: o[1], scores: s }; }
// the answers of somebody who is afraid of just this: for the checkpoints that begin after the interview, and for the tests
export function honest(f, ids = form()) { const picks = { form: ids, toss: Math.random() }; for (const [n, q] of FIXED.entries()) { if (!ids.includes(q.id)) continue; let b = (n + FEARS.indexOf(f) * 3) % q.say.length; q.say.forEach((a, i) => { if ((a[1][f] || 0) > (q.say[b][1][f] || 0)) b = i; }); picks[q.id] = b; } picks.refuse = f; return picks; }
export const written = (picks, how = {}) => (picks.form ? picks.form.map(id => QUESTIONS.find(q => q.id === id)) : QUESTIONS).map(q => ({ id: q.id, short: q.short, ask: q.ask.replace('\n', ' '), say: q.refuse ? REFUSE[picks.refuse] : q.say[picks[q.id] ?? 0][0], secs: 5, first: null, ...how[q.id] }));

// what it says it has found, and never the word for it
const FOUND = { dark: ['You leave a lamp on.', 'We have made a note of the switch.'], eyes: ['You felt that, on the back of your neck.', 'So did they.'], small: ['You are scratching your arm.', 'You have been for a while.'], deep: ['You like to see the bottom.', 'There will not be one.'], tight: ['You are breathing faster.', 'We counted.'],
  hound: ['You look round on the stairs.', 'It has learnt when.'], party: ['You left before the cake.', 'They kept you a piece.'], doctor: ['You let appointments pass.', 'This one will come to you.'], fake: ['You count things in a room.', 'Count them again.'], call: ['You leave the radio on at home.', 'It has learnt your name.'], fall: ['You do not stand near the window.', 'It is not the window.'],
  double: ['People say they saw you somewhere.', 'They did.'], hush: ['You close doors with both hands.', 'It heard you anyway.'] };

// ---------- what frightens in here ----------
// Three things a night at most, none before the third question, none of them loud, and none that was there the night before. Two of these, and then the black glass (GLASS).
// at: the questions it can belong to, or any of them. The floor behind you gets dark by itself the whole time, too slowly and quietly to be one of them
export const SCARES = {
  rows: POOL,                                           // the lamps behind you go out, row by row, nearer each time, and stop at yours
  steps: POOL,                                          // the lift comes. Somebody gets out, walks, and stands still
  above: POOL,                                          // a tile is lifted, and another one, nearer
  slip: ['tiles', 'three', 'hear'],                     // the question is taken back and put again, about your home
  hands: POOL,                                          // the question is being typed at desk 14
  self: POOL,                                           // you think too long, and the answer is given for you
  two: POOL,                                            // Present: 1. Present: 2
  chair: POOL,                                          // desk 14 has turned round
  whisper: ['name'],                                    // first your name, then the question about it
  lamp: ['home', 'name', 'refuse'],                     // the lamp over you no longer believes that anybody is here
};
export const NOTICES = ['see', 'wait', 'quick', 'nearly', 'times', 'never', 'other'];        // what it has seen you do. One a night, in the place of one of the others
export const GLASS = ['rise', 'nearer', 'beside', 'leaves'];
export const FIRST = 2; const kept = key => ({ get() { try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; } }, set(v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } } }), had = kept('vh.office.asked'), formWas = kept('vh.office.form');
// ids: the form of tonight. last: what there was the last time. Two that do not meet in one question. The rare ones, which fit only a few questions, choose first half of the time
export function evening(ids, last = [], rnd = Math.random) {
  const late = ids.slice(FIRST, ASKED), few = rnd() < 0.5 ? 1 : 0, left = shuffled(Object.keys(SCARES).filter(k => !last.includes(k)), rnd).sort((a, b) => few * ((SCARES[a] === POOL) - (SCARES[b] === POOL))), plan = {}; for (const k of left) { if (Object.keys(plan).length > 1) break; const q = shuffled(SCARES[k], rnd).find(id => late.includes(id) && !plan[id]); if (q) plan[q] = k; }
  return { plan, glass: shuffled(GLASS.filter(k => !last.includes(k)), rnd)[0] };
}
// the answer it gives for you: the one you gave the last time, or else what it already thinks of you
export function foretold(q, picks, extra, kept) { if (kept?.[q.id] !== undefined && q.say[kept[q.id]]) return kept[q.id]; const s = scores(picks, extra); let b = 0, bs = -1e9; q.say.forEach((a, i) => { let v = 0; for (const f in a[1]) v = Math.max(v, a[1][f] * 0.1 + s[f]); if (v > bs) { bs = v; b = i; } }); return b; }

// ---------- the glass ----------
const CW = 1024, CH = 650, ROW = 86, TOP = 278, FONT = '"Helvetica Neue",Helvetica,Arial,sans-serif', PAPER = '#c3cbc6', INK = '#10181a';
const START = P.START, SC = P.SCREEN, LEAN = 0.37;

const HOW = 'Look at an answer.<small><kbd>W</kbd> <kbd>S</kbd> will do too</small>';

export class Interview {
  constructor(G, director) {
    Object.assign(this, { G, director, done: false, result: null, on: false, picks: {}, answers: {}, notes: [], extra: {}, n: -1, sel: -1, mode: 'idle', T: 0, typed: 0, lines: null, lean: 1, seatK: 0, glow: 0, glowTo: 0, byKey: 0, acts: [], back: { n: 0, was: false, secs: 0, quick: 0 }, seen: { window: 0, ceiling: 0 }, air: 0, busy: 0, skipT: 0, nap: null, dirty: true, power: 1, things: [], present: 1, title: '', form: [], eve: { plan: {}, glass: 'rise' }, off: new Set(), before: [], fast: 0 });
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
  zone(z, on, gain = 0.8) { if (on) this.off.delete(z); else { if (this.off.has(z)) return; this.off.add(z); } const L = this.G.world.light(z, on ? 1 : 0, { rate: on ? 14 : 20 }); if (L.length) this.sound(on ? 'panel_on' : 'panel_off', { pos: this.spot(z), gain }); }

  // the floor goes to sleep. Nobody could say when
  fade(...zones) { for (const z of zones) if (!this.off.has(z)) { this.off.add(z); this.G.world.light(z, 0, { rate: 0.5 }); } }
  // one of the three. False if there have been enough
  thing(k, notice) { const planned = Object.keys(this.eve.plan); if (notice && (this.n < FIRST || this.before.includes(k) || this.things.some(t => NOTICES.includes(t[0])) || this.things.length > 1)) return false; if (this.things.length > 1) return false; if (notice && this.things.length + planned.length > 1 && planned.length) delete this.eve.plan[planned.pop()]; this.things.push([k, this.q?.id, +(this.G.t - this.t0).toFixed(1)]); return true; }

  // ---------- begin ----------
  begin({ skip = null } = {}) {
    const { G } = this, p = G.player, W = G.world; this.skip = skip; this.kept = skip?.picks || null; this.before = had.get(); this.form = form(formWas.get()); formWas.set(this.form.slice(0, 4)); this.picks = { form: this.form, toss: Math.random() }; this.eve = evening(this.form, this.before); this.off = new Set(['exit', 'boss', 'meeting', 'archive', 'server', 'toilets', 'kitchen', 'lobby']); p.teleport({ ...START, yaw: 0 }); p.frozen = true; p.hasTorch = p.torchOn = false; p.pitch = p.look.pitch = -0.13; this.seatK = 1; this.on = true; this.t0 = G.t;
    W.light('all', 1, { rate: 99 }); for (const z of ['exit', 'boss', 'meeting', 'archive', 'server', 'toilets', 'kitchen', 'lobby']) W.light(z, 0, { rate: 99 });
    this.power = 1; this.say(['Exit interview'], { small: 'Form 7-B. Five questions.', secs: skip ? 4.2 : 3.4, then: () => this.next() }); this.glowTo = 1; this.at(0.4, () => this.sound('beep_soft', { pos: this.eyeAt(), gain: 0.5 }));
  }
  eyeAt() { return V(SC.x, SC.y, SC.z + 0.05); }
  // ---------- words ----------
  say(lines, { small = '', secs = 2.6, then = null, plain = false } = {}) { this.mode = 'say'; this.lines = lines; this.small = small; this.T = 0; this.secs = secs; this.then = then; this.typed = 0; this.full = lines.join('\n').length; this.plain = plain; this.sel = -1; this.dirty = true; }
  show(lines, o = {}) { this.say(lines, { secs: 1e9, ...o }); this.glowTo = 1; }
  next() {
    this.n++; const q = this.q = QUESTIONS.find(x => x.id === this.form[this.n]); if (!q) return this.finish(); this.text = q.ask; this.re = this.auto = null; this.title = this.hurry || ''; this.hurry = ''; this.typist = null;
    this.options = shuffled(q.refuse ? offered(this.picks, this.behaviour()).map(f => [REFUSE[f], f]) : q.say); this.mode = 'ask'; this.open = false; this.T = 0; this.typed = 0; this.full = q.ask.length; this.sel = -1; this.first = null; this.hover = {}; this.moved = 0; this.tap = false; this.waited = 0; this.dirty = true; this.behind(q.id);
  }
  // ---------- what goes on behind you ----------
  behind(id) {
    const E = this.eve, k = E.plan[id], z = [[], ['corrW', 'corrE', 'corrL'], ['sw', 'passage'], ['nw'], ['se']][this.n]; if (z?.length && !Object.values(E.plan).includes('rows')) this.at(2, () => this.fade(...z));
    if (id === 'hear') this.at(0.2, () => this.G.audio.hush?.(5)); if (k) { delete E.plan[id]; this.scare(k); }
  }
  scare(k) {
    const n = this.n, here = () => this.n === n && this.mode === 'ask', go = () => this.thing(k); if (k === 'slip') { this.at(this.full / 30 + 1.3, () => { if (here() && !this.re && go()) this.rewrite(this.q.slip); }); return; }
    if (k === 'self') { this.auto = { wait: 5.5, on: false }; return; }
    if (k === 'two') { this.at(3, () => { if (this.mode === 'say' || !go()) return; this.present = 2; this.dirty = true; this.sound('type', { pos: this.eyeAt(), gain: 0.3 }); }); return; }
    if (k === 'whisper') { this.T = -2.6; this.G.audio.near?.('dark_whisper', { gain: 0.5, side: 1 }); go(); return; }
    go();
    if (k === 'rows') ['corrW', 'corrL', 'corrE', 'passage', 'sw', 'nw', 'se'].forEach((z, i) => this.at(1.6 + i * 1.05, () => this.zone(z, false, 0.3 + i * 0.09))), this.at(9.4, () => this.G.audio.hush?.(4));
    if (k === 'steps') { const from = this.spot('lobby'), to = P.DESKS[14].seat; this.at(1.2, () => this.sound('lift_ding', { pos: from, gain: 0.7 })); this.at(2.6, () => this.sound('lift_doors', { pos: from, gain: 0.6 })); let n = 0; const step = () => { if (Math.abs(wrap(this.G.player.yaw)) > 1.9 || n > 8 || this.mode === 'mirror') return this.G.audio.hush?.(3); const u = 0.35 + n++ * 0.05; this.sound('step_other', { pos: V(from.x + (to.x - from.x) * u, 0.05, from.z + (to.z - from.z) * u), gain: 0.55 }); this.at(0.66 + (n > 6 ? 0.3 : 0), step); }; this.at(6, step); }
    if (k === 'above') { this.at(3.6, () => { if (here()) { this.title = 'Please do not look up.'; this.dirty = true; } }); this.at(2, () => this.sound('tile_shift', { pos: this.spot('sw'), gain: 0.5 })); this.at(5.2, () => { const l = this.spot('se'); this.sound('tile_shift', { pos: l, gain: 0.6 }); }); }
    if (k === 'hands') { this.typist = this.d14().setY(0.8); for (const [i, t] of [1.7, 1.95, 2.3, 3.4].entries()) this.at(this.full / 30 + t, () => this.sound('type', { pos: this.d14().setY(0.8), gain: 0.55 - i * 0.05 })); }
    if (k === 'chair') { const turn = () => { if (Math.abs(wrap(this.G.player.yaw)) > 1.2) return this.at(0.5, turn); this.turn14(1); this.sound('chair_creak', { pos: this.d14(), gain: 0.4 }); }; this.at(1.8, turn); }
    if (k === 'lamp') this.at(2.5, () => this.sleep());
  }
  // the words are taken away and others put in their place. The answers stay, and can be given meanwhile
  rewrite(to, now) { this.re = { to, w: now ? 0 : 0.25, back: !now }; if (now) { this.text = to; this.typed = this.full = to.length; } this.dirty = true; }
  rewriting(dt) {
    const E = this.re; if ((E.w -= dt) > 0) return; if (E.hold) { E.hold = false; E.back = true; }
    if (E.back) { this.typed = Math.max(0, this.typed - 3); E.w = 0.03; if (!this.typed) { E.back = false; this.text = E.to; this.full = E.to.length; E.w = 0.5; } } else if (this.typed < this.full) { this.typed++; E.w = 0.045; if (this.typed % 2) this.sound('type', { pos: this.eyeAt(), gain: 0.32 }); } else this.re = null; this.dirty = true;
  }
  // You have thought about it for long enough. The bar goes to an answer by itself, and it is taken. Whoever moves before that keeps the word
  answering(dt) {
    const A = this.auto; if (!A.on) { const I = this.G.input; A.wait -= dt; if (I.pressed.size) A.wait = Math.max(A.wait, 4); else if (Math.abs(I.dx) + Math.abs(I.dy) > 2) A.wait = Math.max(A.wait, 2); if (A.wait > 0) return false; if (!this.thing('self')) { this.auto = null; return false; } const q = this.q; A.on = true; A.row = this.options.indexOf(q.say[foretold(q, this.picks, this.behaviour(), this.kept)]); A.w = 0; A.at = this.sel < 0 ? -1 : this.sel; this.first = null; }
    if ((A.w -= dt) > 0) return true; if (A.at === A.row) { this.extra.double = (this.extra.double || 0) + 0.3; this.note({ k: 'self', q: this.q.id, short: this.q.short }); this.told = true; this.answer(A.row); this.auto = null; return true; }
    A.at += A.row > A.at ? 1 : -1; this.pick(A.at); A.w = A.at === A.row ? 1.1 : 0.5; return true;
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
    if (this.T > 14 && !this.title && !this.re && this.thing('wait', true)) { this.title = 'We can wait.'; this.dirty = true; this.sound('type', { pos: this.eyeAt(), gain: 0.3 }); }
    if (this.auto && this.answering(dt)) return;
    let d = 0; if (hit('KeyW', 'ArrowUp')) d = -1; if (hit('KeyS', 'ArrowDown')) d = 1; if (st !== (this.stick || 0)) { this.stick = st; if (st) { d = -st; this.stickT = 0.4; } } else if (st && (this.stickT -= dt) < 0) { d = -st; this.stickT = 0.22; }
    if (Math.abs(I.dx) + Math.abs(I.dy) > 1.5) this.byKey = Math.max(0, this.byKey - dt * 5); const g = this.gaze();
    if (d) { this.byKey = 1; this.pick(this.sel < 0 ? (d > 0 ? 0 : n - 1) : clamp(this.sel + d, 0, n - 1)); } else if (this.byKey <= 0 && g !== null && g >= 0) this.pick(g);
    // an answer that was all but given: chosen by moving to it (not the row the eyes happened to be on), and rested on for long once everything has been read
    if (d) this.moved = 99; else this.moved += Math.abs(I.dx) + Math.abs(I.dy); if (this.sel >= 0 && this.moved > 25 && this.T > 1.4 + n * 0.4) { this.hover[this.sel] = (this.hover[this.sel] || 0) + dt; if (this.hover[this.sel] > 1.5 && this.first === null) this.first = this.sel; }
    for (let i = 0; i < n; i++) if (hit('Digit' + (i + 1), 'Numpad' + (i + 1))) { this.pick(i); return this.answer(i); }
    if (this.sel < 0 && hit('KeyE', 'Enter')) { this.byKey = 1; return this.pick(0); }      // chosen nothing yet: the first press takes hold of the first answer
    if (this.T > 0.3 && this.sel >= 0 && (g !== null || this.byKey > 0) && (hit('Enter', 'Mouse') || this.tapped(hit('KeyE')))) this.answer(this.sel);
    // nobody answers: somebody behind you grows impatient, and the way to answer is said again
    if (this.T > 30 + this.waited * 45) { this.waited++; this.sound('chair_creak', { pos: this.d14(), gain: 0.3 }); if (this.n < 4) this.help(HOW); }
  }
  // while the old answers are on offer E is also held down for them: then it answers when it is let go
  tapped(hit) { if (!this.skip) return hit; if (hit) this.tap = true; if (!this.tap || this.G.input.keys.has('KeyE')) return false; this.tap = false; return true; }
  note(o) { this.notes.push(o); }
  answer(i) {
    const q = this.q, o = this.options[i], secs = this.askT; this.sel = i; this.picks[q.id] = q.refuse ? o[1] : q.say.indexOf(o); const first = this.first !== null && this.first !== i ? this.options[this.first] : null;
    this.answers[q.id] = { secs, first: first?.[0] || null }; if (first && !q.refuse) { for (const f in first[1]) this.extra[f] = (this.extra[f] || 0) + first[1][f] * 0.1; this.extra.double = Math.min(0.45, (this.extra.double || 0) + 0.12); } if (first) this.note({ k: 'changed', q: q.id, short: q.short, from: first[0], to: o[0] }); if (secs > 12) this.extra.doctor = Math.min(0.36, (this.extra.doctor || 0) + 0.12), this.note({ k: 'slow', q: q.id, short: q.short, secs });
    this.fast = secs < 1.3 && !this.told ? this.fast + 1 : 0; if (this.fast > 2 && this.thing('quick', true)) this.hurry = 'You did not read that.';
    this.mode = 'taken'; this.T = 0; this.dirty = true; this.sound('beep_soft', { pos: this.eyeAt(), gain: 0.55 });
  }
  // the form has something to say now and then, and only what is true. It is one of the three things of the night
  remark() {
    const a = this.answers[this.q.id], id = this.q.id, b = this.back.n, say = (k, l) => (this.thing(k, true) ? l : null); if (a.secs < 1.3) return null;      // whoever is in a hurry is not held up
    if (a.first) return id === 'refuse' ? say('other', ['It was the other one', 'you looked at first.']) : say('nearly', ['You nearly said:', `${a.first}.`]);
    if (this.n === 3) return b > 1 ? say('times', ['You have looked behind you', b === 2 ? 'twice.' : `${b} times.`]) : b ? null : say('never', ['You have not looked', 'behind you.']); return null;
  }
  taken() {
    const q = this.q; if (this.told) { this.told = false; return this.say([this.kept?.[q.id] !== undefined ? 'As you said last time.' : 'You need not say it.'], { secs: 1.7, then: () => this.next() }); } if (q.id === 'desk') return this.mirror(); const r = this.remark(); if (r) this.say(r, { secs: 2.9, then: () => this.next() }); else this.next();
  }
  // ---------- the good moment ----------
  // The screen goes black, and black glass is a mirror: the floor behind you, one lamp on, you with the little red light on your chest. And then, another night another one:
  //   rise    somebody at desk 14 gets up             nearer  the lamp fails twice, and each time whoever sat there is somewhere else, the last time behind your shoulder
  //   beside  there is one of you too many             leaves  nobody at desk 14, and you in the glass get up and go, while you sit here
  mirror() {
    this.mode = 'mirror'; this.T = 0; this.M = { up: 0, gone: 0, wait: 5, how: this.eve.glass }; this.things.push([this.eve.glass, 'desk', +(this.G.t - this.t0).toFixed(1)]); const M = this.M, quiet = M.how === 'beside' || M.how === 'leaves'; this.nap = null; this.G.world.light('ne', 0, { rate: 40 }); this.sound('panel_off', { pos: this.spot('ne'), gain: 1 }); this.black(); this.pale = 0.05;
    this.steps = [[0.7, () => this.zone('se', true, 0.9)], [3.1, () => { if (!quiet) this.sound('chair_creak', { pos: this.d14(), gain: 0.55 }); else this.G.audio.hush?.(3); }], [3.7, () => { if (M.how === 'leaves') this.sound('chair_creak', { gain: 0.5 }); if (M.how === 'nearer') this.zone('se', false, 0.8); }], [4.05, () => { if (M.how === 'nearer') this.zone('se', true, 0.8); }], [4.75, () => { if (M.how === 'nearer') this.zone('se', false, 0.8); }], [5.05, () => { if (M.how === 'nearer') this.zone('se', true, 0.8); }], [5.9, () => { this.M.gone = 1; this.zone('se', false, 1); }],
      [6.7, () => { this.pale = 1; const o = this.options[this.sel]; this.zone('ne', true, 1); this.sound('beep_soft', { pos: this.eyeAt(), gain: 0.5 }); this.turn14(2); this.mode = 'edit'; this.T = 0; this.edit = { from: o[0], to: o[2], n: o[0].length, back: true, w: 0.7 }; this.dirty = true; }]];
  }
  // it waits until you look at the glass, but not for ever
  mirrored(dt) { const M = this.M; if (this.T < 2.9 && this.gaze() === null && (M.wait -= dt) > 0) this.T = Math.min(this.T, 0.6); while (this.steps[0] && this.T >= this.steps[0][0]) this.steps.shift()[1](); if (this.mode !== 'mirror') return; M.up = ss(3.2, 4.9, this.T); this.reflect(); }
  editing(dt) { const E = this.edit; if (E.end && ['KeyE', 'Enter', 'Mouse'].some(k => this.G.input.pressed.has(k))) return this.next(); if ((E.w -= dt) > 0) return; if (E.back) { E.n--; E.w = 0.045; if (E.n <= 0) { E.back = false; E.w = 0.7; } } else if (E.n < E.to.length) { E.n++; E.w = 0.07 + Math.random() * 0.09; this.sound('type', { pos: this.eyeAt(), gain: 0.4 }); } else if (!E.end) { E.end = true; E.w = 1.9; } else this.next(); this.dirty = true; }

  finish() {
    had.set([...this.things.map(t => t[0])]); const x = this.extra = this.behaviour(), r = decide(this.picks, x); this.result = { ...r, answers: written(this.picks, this.answers), notes: this.notes, looks: this.back.n, picks: { ...this.picks } }; const b = this.back.n; if (b) this.note({ k: 'back', n: b }); else this.note({ k: 'never' }); if (this.seen.window > 6) this.note({ k: 'window' }); if (this.air > 4) this.note({ k: 'air', secs: this.air });
    const w = this.director.want; if (w && w !== r.main) { r.second = r.main; this.result.second = r.main; this.result.main = w; } this.close(FOUND[this.result.main]);
  }
  close(found) {
    this.last = 0; const L = [[['Thank you.', 'That was the last question.'], 2.8], [[found[0]], 3], [[found[1]], 2.8], [['The floor is being', 'prepared for you.'], 3], [['You may go home.'], 2.2]]; const go = () => { const l = L.shift(); if (!l) return this.over(); if (l[0][0].startsWith('The floor')) { this.zone('ne', true, 0); this.at(1.2, () => this.sound('tile_shift', { pos: this.spot('nw'), gain: 0.4 })); } this.say(l[0], { secs: l[1], then: go }); }; go();
  }
  // up from the chair. The director takes it from here
  over() { this.mode = 'idle'; this.done = true; this.director.answered?.(this.result); }
  // the answers of the last time. The form is never surprised
  jump() { const s = this.skip; formWas.set((s.picks.form || []).slice(0, 4)); this.skip = null; this.skipT = 0; this.acts = []; this.result = s; this.help(''); this.say(['We still have', 'your answers.'], { secs: 2.2, then: () => { for (const z of ['corrW', 'corrE', 'corrL', 'passage', 'sw', 'se', 'nw']) this.G.world.light(z, 0, { rate: 6 }); this.sound('panel_off', { pos: this.spot('se'), gain: 1 }); this.close(FOUND[s.main]); } }); }

  // the chair at desk 14: first turned half round, then out from the desk and looking at you
  turn14(k) { const c = this.G.world.chairs?.[14]; if (!c) return; const [x, z] = c.home, to = Math.atan2(START.x - x, START.z - z); if (k === 1) c.move(x, z, to + 0.9); else c.move(x + (START.x - x) * 0.09, z + (START.z - z) * 0.09, to); }
  help(text) { if (text !== this.helped) { this.helped = text; this.G.ui.goal(text); } }      // up in the corner, off the screen's words

  // ---------- how you behave ----------
  behaviour() { const x = { ...this.extra }, add = (f, v) => { x[f] = (x[f] || 0) + Math.min(0.6, v); }; add('eyes', this.back.n * 0.1); add('hound', this.back.quick * 0.2); add('hush', (this.back.n - this.back.quick) * 0.14 + this.air * 0.04); add('small', this.seen.ceiling * 0.09); add('tight', this.seen.window * 0.03); add('fall', this.seen.window * 0.04); add('deep', this.air * 0.1); add('fake', this.back.secs * 0.04); return x; }
  watch(dt) {
    const { player: p, input: I } = this.G, y = Math.abs(wrap(p.yaw)), B = this.back; if (y > 1.9) { B.secs += dt; if (!B.was) { B.was = true; B.n++; if ((p.turn || 0) ** 2 > 9) B.quick++; } } else if (y < 1.2) { if (B.was && this.mode === 'ask' && this.open && !this.re && !this.auto?.on && this.text === this.q.ask && this.thing('see', true)) { this.rewrite('What did you see?', true); this.re = { to: this.q.ask, w: 1.9, hold: true }; } B.was = false; }
    if (this.present > 1 && B.was) { this.present = 1; this.dirty = true; this.at(4, () => { this.present = 2; this.dirty = true; this.sound('type', { pos: this.eyeAt(), gain: 0.3 }); }); }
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
    const type = rate => { if (this.typed < this.full) { const was = Math.floor(this.typed); this.typed = Math.min(this.full, this.typed + dt * rate); if (Math.floor(this.typed) !== was) { this.dirty = true; if (Math.floor(this.typed) % 3 === 0) this.sound('type', { pos: this.mode === 'ask' && this.typist || this.eyeAt(), gain: 0.16 + 0.04 * Math.max(0, this.n) }); } return false; } return true; };
    if (this.mode === 'say') { const I = G.input.pressed, on = this.then && !this.skip && this.T > 0.4 && ['KeyE', 'Enter', 'Mouse'].some(k => I.has(k)); if (on) this.typed = this.full; if (type(26) || this.plain) if (on || this.T > this.secs + this.full / 26 - 0.6) { const f = this.then; this.then = null; if (f) f(); } }
    else if (this.mode === 'ask') { if (this.T < 0) { /* it waits until the whisper is over */ } else if (this.re) { this.rewriting(dt); this.askT = this.T; this.choosing(dt); } else if (type(this.q.id === 'desk' ? 11 : 30)) { this.askT = this.T - this.full / 30; if (!this.open) { this.open = true; this.dirty = true; this.T = 0; } this.askT = this.T; this.choosing(dt); } else this.open = false; }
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
    g.fillStyle = '#3c4a4c'; g.fillRect(0, 0, CW, 58); g.fillStyle = '#dbe2de'; g.font = `600 30px ${FONT}`; g.fillText(this.mode !== 'say' && this.title || 'Exit interview', 36, 40); if (this.n >= 0 && this.q && this.mode !== 'say') { const s = `${this.n + 1} of ${ASKED}`; g.fillText(s, CW - 36 - g.measureText(s).width, 40); if (this.present > 1) { g.fillRect(546, 7, 176, 44); g.fillStyle = '#26312f'; } g.fillText(`Present: ${this.present}`, 560, 40); }
    g.fillStyle = INK; if (this.mode === 'say') {
      g.font = `600 76px ${FONT}`; const all = this.lines.join('\n').slice(0, Math.floor(this.typed)).split('\n'); all.forEach((l, i) => { let f = 76; g.font = `600 ${f}px ${FONT}`; while (g.measureText(this.lines[i]).width > CW - 90 && f > 44) g.font = `600 ${--f}px ${FONT}`; g.fillText(l, 48, 250 + i * 98 - (this.lines.length > 2 ? 60 : 0)); });
      if (this.small && this.typed >= this.full) { g.font = `400 44px ${FONT}`; g.fillStyle = '#3a4648'; g.fillText(this.small, 50, 250 + this.lines.length * 98); }
    } else if (this.q) {
      g.font = `600 62px ${FONT}`; const L = this.text.split('\n').flatMap(s => this.wrapText(s, CW - 84)); let left = Math.floor(this.typed); L.forEach((l, i) => { g.fillText(l.slice(0, Math.max(0, left)), 42, 138 + i * 72); left -= l.length + 1; });
      if (this.open || this.mode !== 'ask') this.options.forEach((o, i) => {
        const y = TOP + i * ROW, on = i === this.sel, gone = (this.mode === 'taken' || this.mode === 'edit') && !on; g.fillStyle = on ? '#152124' : '#b2bcb6'; if (!gone) { g.beginPath(); g.roundRect ? g.roundRect(34, y + 4, CW - 68, ROW - 10, 8) : g.rect(34, y + 4, CW - 68, ROW - 10); g.fill(); }
        g.fillStyle = on ? '#eef3ef' : gone ? '#98a39d' : INK; g.font = `500 48px ${FONT}`; const E = this.edit, txt = this.mode === 'edit' && on ? (E.back ? E.from : E.to).slice(0, E.n) + '|' : o[0]; g.fillText(txt, 62, y + 57);
      });
    }
    this.tex.needsUpdate = true;
  }
  // Painted small and stretched, so it is as soft as a reflection in a dark screen. Everything the wrong way round, as in a mirror
  reflect() {
    const s = this.S ||= (() => { const c = document.createElement('canvas'); c.width = 192; c.height = 122; return c.getContext('2d'); })(), T = this.T, M = this.M, out = M.how === 'nearer' && (T > 3.7 && T < 4.05 || T > 4.75 && T < 5.05), lamp = M.gone ? Math.max(0, 1 - (T - 5.9) * 6) : out ? 0.04 : ss(0.75, 1, T) * (T < 1.3 && !this.G.settings.calm ? 0.55 + 0.45 * Math.sin(T * 60) : 1), sway = Math.sin(T * 1.1) * 0.8, g = s; g.globalAlpha = 1; g.fillStyle = '#040607'; g.fillRect(0, 0, 192, 122);
    // the room: a ceiling, four panels going away from you, the desks as dark bars, the corridor's gap at the back
    const a = 0.55 * lamp; let q = g.createRadialGradient(112, 40, 2, 112, 44, 86); q.addColorStop(0, `rgba(120,132,126,${a})`); q.addColorStop(0.5, `rgba(58,66,64,${a})`); q.addColorStop(1, 'rgba(8,10,11,0)'); g.fillStyle = q; g.fillRect(0, 0, 192, 122);
    g.fillStyle = `rgba(214,226,214,${0.95 * lamp})`; for (const [x, y, w, h] of [[92, 14, 30, 5], [136, 14, 30, 5], [98, 27, 18, 3], [128, 27, 18, 3]]) { g.beginPath(); g.moveTo(x + w * 0.18, y); g.lineTo(x + w * 0.82, y); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.fill(); }
    g.fillStyle = `rgba(6,8,9,${0.9})`; g.fillRect(84, 68, 74, 5); g.fillRect(70, 77, 100, 9); g.fillRect(96, 60, 15, 10); g.fillRect(128, 60, 15, 10);
    // somebody: a head and shoulders. k: how large, foot: where the legs are hidden
    const body = (x, y, k, foot, tone = 'rgba(3,4,5,.97)') => { g.fillStyle = tone; g.beginPath(); g.ellipse(x, y - 5 * k, 3.7 * k, 5.1 * k, 0.05, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 1.8 * k, y - 1.5 * k); g.quadraticCurveTo(x - 9.5 * k, y + k, x - 9.5 * k, y + 9 * k); g.lineTo(x - 8 * k, foot); g.lineTo(x + 8 * k, foot); g.lineTo(x + 9.5 * k, y + 9 * k); g.quadraticCurveTo(x + 9.5 * k, y + k, x + 1.8 * k, y - 1.5 * k); g.fill(); };
    // you, near and large, darker than the rest. dx, dy: how far from where you are
    const you = (dx, dy, red) => { g.save(); g.translate(sway + dx, dy); g.fillStyle = 'rgba(2,3,3,.98)'; g.beginPath(); g.ellipse(62, 47, 16, 21, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(54, 62); g.quadraticCurveTo(16, 74, 10, 122); g.lineTo(12, 190); g.lineTo(112, 190); g.lineTo(114, 122); g.quadraticCurveTo(108, 74, 70, 62); g.fill(); if (red) { const r = g.createRadialGradient(70, 98, 0, 70, 98, 5); r.addColorStop(0, 'rgba(255,70,50,.95)'); r.addColorStop(0.3, 'rgba(200,30,20,.5)'); r.addColorStop(1, 'rgba(120,0,0,0)'); g.fillStyle = r; g.fillRect(60, 88, 22, 20); } g.restore(); }, blink = T % 1.6 < 1;
    if (M.how === 'beside') { const u = ss(2.6, 5.2, T); you(58 * u, 3 * u - Math.sin(T * 1.7) * u, false); you(0, 0, blink); }
    else if (M.how === 'leaves') { const u = ss(3.6, 5.6, T); you(-34 * u * u, -74 * u, blink); }
    else { if (!M.gone && lamp > 0.1) { if (M.how === 'rise') body(121 + M.up * 3, 63 - M.up * 25, 1, 74); else if (T < 3.9) body(121, 63, 1, 74); else if (T < 4.9) body(94, 42, 1.35, 100); else body(112, 32, 3, 122); } you(0, 0, blink); }
    const c = this.g; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(s.canvas, 0, 0, CW, CH); this.tex.needsUpdate = true;
  }
  reset() { this.re = this.auto = null; this.light(0); this.black(); this.on = false; this.acts = []; this.nap = null; }
}
