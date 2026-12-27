// Scenes of the story that belong to no fear. director.js runs the night; what is in here is what the building does with what you did and said tonight.
//   const H = new Haunt(D)          in the director's constructor: makes its few things (a box, four photographs, a plan of the floor), so their shaders are ready
//   H.begin(id, saved)              a night or a retry starts at this checkpoint      H.update(dt, t)  every frame
//   H.offer(add)                    what E can do now (see usable() of the director)    H.busy  true while a scene needs the quiet to last: pace() waits for it
//   H.given(n), H.door(n)           the thing number n has just been laid in the tray; the room is taken
//   H.sign()                        after the third thing: one reason to cross the changed floor once more. It ends with D.free()
//   H.due('after')                  the third thing has just been given: if tonight's silence is to begin there, it does
//   H.Q, H.level                    the long silence while it is on, and how much of what the fears are heard by is left, 1..0. The director is `mute` then
//   H.opens(), H.opened()           how the floor looks when the lift opens again; and the first meeting is over, so it may be a floor like any other
//   H.draw                          what this night has: { two, lift, last, late, still, open, desk, change, hand }
// SCENES are seldom: two in a phase at most, never twice in a night, and what one night has shown the next one leaves for later. None of them is a danger, and none begins while something hunts.
// What a night is built on is drawn when it begins, and never the same twice running (draw): one or two of FIXED, one LIFT, one LAST (the reason to cross the changed floor once more), one place for the silence, and a hand of the small things. The same after a retry.
// For tests: G.director.haunt.now('plan') starts one, true if it could; G.director.log has each as `haunt <id>`.
import * as THREE from 'three';
import * as P from './plan.js';
const { clamp, ss } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), F = '"Helvetica Neue",Helvetica,Arial,sans-serif', W2 = 23.55;
const PRINT = 14;                                                                                       // seconds until the page is out. A few strokes, then it is silent, and that lasts longer
// rest: a warm kitchen, for half a minute. door: your interview goes on without you. clock: the time runs backwards on your picture before something is let loose. row: chairs at the glass
const FIXED = ['rest', 'door', 'clock', 'row'], LIFT = ['knock', 'inside', 'open', 'silent'], LAST = ['sign', 'copy', 'light'], SWITCH = V(0.016, 1.22, 10.75);
// Once a night, for a minute and more, nothing: STILL says from when. key: on the way to the kitchen. card: with the third thing in your hand. after: you give it, and nothing answers
const STILL = ['key', 'card', 'after'], OPEN = ['doorway', 'desk', 'chair', 'dies'], DESK = [14, 2, 22];
// a fear whose first meeting needs what this would take from it: the chair, the lamp, the screen
const NOT = { desk: ['fake', 'dark'], chair: ['fake', 'eyes'], dies: ['dark'] };
const CALLS = [['You have a visitor.', 'Your visitor knows the way.'], ['Your taxi has been sent away.', 'You will be staying, then.'], ['Please stay where you are.', 'Thank you. You have been found.']];
const WARM = [['It is warm in here. The coffee is fresh.', 'There are two cups now.'], ['Somebody has washed up. One plate is still wet.', 'There are two plates now.']];
const NIGHT = { draw: null };
const ALBUM = [];                                                                                        // tonight's photographs. They outlive a retry, as film does

// ---------- things ----------
const paper = (w, h, cw, ch, scene, rough = 0.6) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: rough, side: THREE.DoubleSide })); m.receiveShadow = true; m.visible = false; m.name = 'haunt'; scene.add(m); return { m, c, g: c.getContext('2d'), t }; };
// the box from your desk. Somebody has been quicker than you
function box(scene) {
  const g = new THREE.Group(), card = new THREE.MeshStandardMaterial({ color: 0x8a6c48, roughness: 0.95, side: THREE.DoubleSide }), dark = new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.9 }), add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); q.castShadow = q.receiveShadow = true; g.add(q); return q; }, w = 0.42, d = 0.32, h = 0.28;
  for (const s of [-1, 1]) { add(new THREE.PlaneGeometry(w, h), card, 0, h / 2, s * d / 2); add(new THREE.PlaneGeometry(d, h), card, s * w / 2, h / 2, 0, 0, Math.PI / 2); add(new THREE.PlaneGeometry(w, 0.14), card, 0, h - 0.045, s * (d / 2 + 0.05), s * 1.05); } add(new THREE.BoxGeometry(w - 0.02, 0.12, d - 0.02), dark, 0, 0.13, 0);
  add(new THREE.CylinderGeometry(0.041, 0.037, 0.095, 20), new THREE.MeshStandardMaterial({ color: 0xa8452e, roughness: 0.35 }), 0.11, 0.24, 0.05); add(new THREE.BoxGeometry(0.17, 0.12, 0.012), dark, -0.09, 0.25, -0.05, -0.2, 0.3); add(new THREE.BoxGeometry(0.2, 0.15, 0.03), new THREE.MeshStandardMaterial({ color: 0x2d4a3c, roughness: 0.6 }), 0.06, 0.25, -0.08, 0, -0.2, 0.1);
  g.visible = false; g.name = 'your box'; scene.add(g); return g;
}

// ---------- the seldom ones ----------
// in: phases. when: could it be noticed now. go: starts it; false = not possible after all, a number = seconds of quiet it needs
const SCENES = [
  // for a second and a half the picture is not from your camera. It is from one that stands behind you, and the text in the corner says whose it is
  { id: 'feed', in: ['s2', 's3'], when: H => H.p.moving > 0.4 && H.p.stance === 'stand' && H.D.here('office', 'corridor'), go: H => H.feed() },
  // the loudspeakers. The number of your desk
  { id: 'visitor', in: ['floor', 's1', 's2'], when: H => H.D.here('office', 'corridor', 'passage', 'boss'), go: H => H.visitor() },
  { id: 'packed', in: ['floor', 's1', 's2'], when: H => !H.D.ride && H.D.here('lobby', 'corridor') && H.p.pos.x > 15, go: H => H.packed() },
  // the plan of the floor on somebody's screen, and a dot that moves when you move
  { id: 'plan', in: ['floor', 's1', 's2'], when: H => H.D.here('office') && !!H.screen(), go: H => H.plan() },
  // somebody sits at your desk, and types
  { id: 'seat', in: ['s1', 's2'], when: H => !H.D.pair('double') && !H.D.owned() && H.D.here('office', 'corridor') && H.D.far(P.START) > 6.5 && !H.D.sees(P.START.x, 1.1, P.START.z, 0.3), go: H => H.seat() },
  // the last corridor, through the wall, before there is one
  { id: 'wall', in: ['floor', 's1', 's2'], when: H => H.p.pos.x > 21 && H.D.here('lobby', 'corridor'), go: H => H.wall() },
  // four photographs on the notice board
  { id: 'photos', in: ['s2', 's3'], when: H => ALBUM.length > 1 && H.D.far(H.board) > 5 && !H.D.sees(H.board.x, 1.4, H.board.z, 0.3), go: H => H.photos() },
  // every door on the floor, while you were in another room
  { id: 'doors', in: ['floor', 's1', 's2'], when: H => H.D.here('archive', 'kitchen', 'server', 'boss'), go: H => H.doors() },
  // the camera asks you to do something. It is the only thing on the floor that is on your side, or was
  { id: 'camera', in: ['floor', 's1', 's2'], when: H => H.p.moving < 0.3 && H.D.here('office', 'corridor', 'archive', 'passage'), go: H => H.camera() },
];

export class Haunt {
  constructor(D) {
    Object.assign(this, { D, album: ALBUM, draw: null, wait: 14, n: 0, phase: '', hold: 0, plays: [], turns: 0, facing: 0, S: null, R: null, home: null, back: null, shot: null, Q: null, level: 1, been: new Set(), shade: null, lampOn: null }); const S = D.G.scene, G = D.G; this.board = V(8.15, 1.48, 11.56); this.box = box(S);
    this.pics = [0, 1, 2, 3].map(i => { const q = paper(0.3, 0.2, 384, 256, S); q.m.position.set(this.board.x - 0.51 + i * 0.34, 1.52 + (i % 2) * 0.05, 11.573 + i * 0.001); q.m.rotation.z = [0.03, -0.05, 0.02, -0.02][i]; return q; });
    this.map = paper(0.01, 0.01, 640, 384, S); this.copy = paper(0.01, 0.01, 420, 594, S);                    // only their pictures are used: on the screens, and in the copier
    this.plate = new THREE.Group(); { const w = new THREE.MeshStandardMaterial({ color: 0xcfcabb, roughness: 0.5 }), a = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.13, 0.085), w), b = this.rocker = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.075, 0.045), w), c = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.008, 0.008), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.25, 0.12) })); b.position.x = 0.007; b.rotation.z = 0.1; c.position.set(0.008, 0.052, 0); a.receiveShadow = true; this.plate.add(a, b, c); this.plate.position.copy(SWITCH); this.plate.name = 'switch'; S.add(this.plate); }
    // the camera writes what the director says, unless this file has something better
    const pipe = G.pipe, was = pipe?.stamp?.bind(pipe); if (was) pipe.stamp = (a, b, lamp, calm) => { const L = this.lie; if (L?.line !== undefined) a = L.line; else if (this.back) { const s = Math.max(0, Math.floor(D.clock - this.back.t * 4)) % 86400, n = q => String(q).padStart(2, '0'); a = `${D.date} ${n(Math.floor(s / 3600))}:${n(Math.floor(s / 60) % 60)}:${n(s % 60)}`; } was(a, L?.unit || b, L?.lamp ?? lamp, calm); };
  }
  get p() { return this.D.p; } get W() { return this.D.W; } get G() { return this.D.G; }
  get busy() { return this.hold > 0 || !!this.S?.on || !!this.Q?.on; }
  get hand() { return this.draw?.hand || { scenes: SCENES.map(s => s.id), beats: this.D.deck }; }
  shown(id) { const S = this.D.store; S.set('tonight', [...S.get('tonight', []), id]); }
  at(s, fn) { this.D.at(s, fn); } snd(n, o) { return this.D.sound(n, o); }
  mark(id) { this.D.mark('haunt ' + id); }
  own() { return (this.D.result?.answers || []).filter(a => a.say); }

  // what this night has. Whatever last night had comes last
  shuffle() { const was = this.D.store.get('draw', null) || {}, mix = L => L.slice().sort(() => Math.random() - 0.5), late = (L, w) => [...mix(L.filter(x => !w.includes(x))), ...mix(L.filter(x => w.includes(x)))], one = (L, w) => late(L, [w])[0], S = this.D.store, before = S.get('tonight', []), fresh = L => mix(L.filter(x => !before.includes(x))); S.set('tonight', []);
    // the silence needs a last errand that is done standing still, when it reaches that far; and that one not two nights running
    const still = was.last === 'sign' ? 'key' : one(STILL, was.still), last = still === 'key' ? one(['copy', 'light'], was.last) : 'sign';
    return { two: mix(FIXED.filter(x => !(was.two || []).includes(x))).slice(0, Math.random() < 0.6 ? 2 : 1), lift: one(LIFT, was.lift), last, late: rnd(-1.6, 2.2), still, wait: rnd(0, 5), lens: mix([17, 21, 25, 30, 35]).map(x => x + rnd(-1.5, 1.5)), open: late(OPEN, [was.open?.[0]]), desk: one(DESK, was.desk), change: late(CHANGE.map(c => c.id), [was.change?.[0]]), say: [one([0, 1, 2], was.say?.[0]), one([0, 1], was.say?.[1])], hand: { scenes: fresh(SCENES.map(s => s.id)).slice(0, 5), beats: fresh(this.D.deck).slice(0, 8) } }; }
  has(x) { return this.draw.two.includes(x); }
  begin(id, old) {
    if (id === 'start') { NIGHT.draw = this.shuffle(); this.D.store.set('draw', NIGHT.draw); } else if (old?.draw) NIGHT.draw = old.draw; this.draw = NIGHT.draw ||= this.shuffle();
    // caught before you found it: it is still to be found
    this.phase = ''; this.wait = rnd(9, 16); this.D.man.visible = false; this.Q = null; if (this.draw.done && !this.draw.found && ['s2', 's3'].includes(id)) this.Q = { on: false, t: 60, try: 0, c: null, br: 0 }; this.level = 1; this.shade = this.lampOn = null; if (id === 'start') { ALBUM.length = 0; ALBUM.night = (ALBUM.night || 0) + 1; return; } if (this.D.used.has('photos')) this.pin();
  }
  update(dt, t) {
    const { D, p } = this; if (D.won || !D.fear) return; if (this.hold > 0) this.hold -= dt; if (D.dead) { this.speakUp(); this.uncut(); this.lie = this.back = null; return; }
    if (this.back) { this.back.t += dt; if ((this.back.left -= dt) <= 0) this.back = null; }
    // how often you have looked behind you since you got up. The form asks, and later it says it
    const y = Math.abs(Math.atan2(Math.sin(p.yaw - this.facing), Math.cos(p.yaw - this.facing))); if (y > 2.3) { this.turns++; this.facing = p.yaw; } else if (y < 0.9 || p.moving > 0.5) this.facing += Math.atan2(Math.sin(p.yaw - this.facing), Math.cos(p.yaw - this.facing)) * Math.min(1, dt * 1.2);
    for (const f of [...this.plays]) if (f(dt, t) === false) this.plays.splice(this.plays.indexOf(f), 1);
    if (D.G.phase !== 'interview' && D.power) { const r = P.roomAt(p.pos.x, p.pos.z)?.id; if (r) this.been.add(r); } this.hushing(dt);
    if (this.cut) this.cutting(dt); this.homing(dt); this.resting(dt); this.signing(dt); this.photo(dt);
    // the seldom ones. Never on top of a small wrong thing (beatT), and those not on top of these
    if (D.G.phase !== this.phase) { this.phase = D.G.phase; this.n = 0; this.wait = Math.max(this.wait, 7); } this.wait -= dt; if (this.wait > 0 || this.n > 1 || this.busy || !D.calmNow || D.step === 'home' || D.ride || D.beatT > 13) return; this.wait = 1.5;
    const seen = D.store.get('haunted', []), L = SCENES.filter(s => !D.used.has(s.id) && this.hand.scenes.includes(s.id) && s.in.includes(this.phase) && s.when(this)), fresh = L.filter(s => !seen.includes(s.id)); if (!L.length) return; const s = pick(fresh.length ? fresh : L); if (!this.start(s)) return;
    D.store.set('haunted', [...seen.filter(i => i !== s.id), s.id].slice(-6)); this.n++; this.wait = rnd(26, 40);
  }
  start(s) { const r = s.go(this); if (r === false || r === undefined) return false; this.D.used.add(s.id); this.shown(s.id); this.mark(s.id); this.hold = r; this.D.beatT = Math.max(this.D.beatT, r + 8); return true; }
  now(id) { const s = SCENES.find(q => q.id === id); return !!s && this.start(s); }
  man(x, z, yaw, y = 0) { const m = this.D.man; if (m.visible) return null; m.position.set(x, y, z); m.rotation.y = yaw; m.visible = true; return m; }

  // ---------- another camera ----------
  // a place `d` metres behind the player that has a clear view of them
  behind(d, min) { const p = this.p, dx = Math.sin(p.yaw), dz = Math.cos(p.yaw); for (; d >= min; d -= 0.4) { const x = p.pos.x + dx * d, z = p.pos.z + dz * d; if (P.roomAt(x, z) && !this.W.blocked(x, 1.75, z, p.pos.x, 1.4, p.pos.z, 'light') && !this.W.blocked(x, 1.75, z, p.pos.x, 0.9, p.pos.z, 'sight')) return { x, z, d }; } return null; }
  feed() {
    const c = this.behind(5.4, 3), { G, p } = this; if (!c || this.D.man.visible) return false; this.cut = { ...c, t: 0 }; this.lie = { unit: 'BODY 5  X6039A12F' }; this.vm = p.vm.visible; p.vm.visible = false; G.pipe.cut?.(); if (!G.settings.calm) this.D.fault = 0.7; this.snd('party_click', { gain: 0.8 }); this.man(p.pos.x, p.pos.z, p.yaw + Math.PI);
    this.at(2.6, () => this.snd('step_other', { pos: V(c.x, 0, c.z), gain: 0.9 })); return 9;
  }
  // it breathes, and it comes one step nearer while you look
  cutting(dt) { const c = this.cut, p = this.p, cam = this.G.camera, m = this.D.man; c.t += dt; if (c.t > 1.35) return this.uncut(); m.position.set(p.pos.x, 0, p.pos.z); m.rotation.y = p.yaw + Math.PI; const k = ss(0.35, 1.1, c.t) * 0.7, dx = p.pos.x - c.x, dz = p.pos.z - c.z, l = Math.hypot(dx, dz) || 1; cam.position.set(c.x + dx / l * k, 1.74 + Math.sin(c.t * 5) * 0.012, c.z + dz / l * k); cam.rotation.set(-0.09, Math.atan2(-dx, -dz), 0.02 * Math.sin(c.t * 4), 'YXZ'); cam.updateMatrixWorld(true); }
  uncut() { if (!this.cut) return; this.cut = null; this.lie = null; this.p.vm.visible = this.vm; this.D.man.visible = false; this.G.pipe.cut?.(); if (!this.G.settings.calm) this.D.fault = 0.6; }

  // ---------- photographs ----------
  // Three times tonight a picture is taken of you, from behind, each from nearer. One frame drawn small, off the screen, and developed on a canvas
  photo(dt) {
    const { D, p, G } = this; if (ALBUM.length > 2 || ALBUM.busy || !['floor', 's1', 's2'].includes(G.phase) || !D.calmNow || p.moving < 0.5 || p.stance !== 'stand' || D.man.visible || this.busy || (this.shotT = (this.shotT ?? 6) - dt) > 0) return; const i = ALBUM.length, c = this.behind([7, 4.2, 1.9][i], [4.5, 2.8, 1.5][i]); if (!c) { this.shotT = 1; return; } this.shotT = 45;
    const R = G.renderer, w = 384, h = 232, rt = this.rt ||= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true }), cam = this.eye ||= new THREE.PerspectiveCamera(58, w / h, 0.05, 60), was = R.getRenderTarget(), au = R.shadowMap.autoUpdate, vm = p.vm.visible; cam.position.set(c.x, 1.78, c.z); cam.lookAt(p.pos.x, 1.25, p.pos.z); cam.updateMatrixWorld(true);
    const stamp = `${D.stamp()}`, buf = new Uint16Array(w * h * 4), night = ALBUM.night, done = ok => { ALBUM.busy = false; if (ok && night === ALBUM.night && ALBUM.length < 3) ALBUM.push({ c: develop(buf, w, h, stamp), stamp }); }; this.man(p.pos.x, p.pos.z, p.yaw + Math.PI); p.vm.visible = false; R.shadowMap.autoUpdate = false; R.setRenderTarget(rt); R.render(G.scene, cam); R.setRenderTarget(was); R.shadowMap.autoUpdate = au; p.vm.visible = vm; D.man.visible = false; D.mark('photograph ' + (i + 1)); ALBUM.busy = true;
    try { R.readRenderTargetPixelsAsync(rt, 0, 0, w, h, buf).then(() => done(true), () => done(false)); } catch { done(false); }
  }
  // up on the board, with the hour. The fourth is of later
  pin() {
    const { D } = this, L = ALBUM.slice(0, 3); if (!L.length) return; const s = Math.floor(D.clock) + 420, n = q => String(q).padStart(2, '0'), late = `${n(Math.floor(s / 3600) % 24)}:${n(Math.floor(s / 60) % 60)}:${n(s % 60)}`;
    this.pics.forEach((q, i) => { const a = L[i], g = q.g; g.fillStyle = '#e4e1d8'; g.fillRect(0, 0, 384, 256); g.fillStyle = '#08090a'; g.fillRect(12, 12, 360, 204); if (a) g.drawImage(a.c, 0, 14, 384, 204, 12, 12, 360, 204); g.fillStyle = '#2a2c2e'; g.font = `500 22px ${F}`; g.fillText(a ? a.stamp : i === 3 ? late : '', 14, 244); q.t.needsUpdate = true; q.m.visible = !!a || i === 3; });
    if (!this.said4) { this.said4 = { m: this.pics[1].m, at: this.board, out: V(0, 0, 1), look: 0, next: 0, secs: 6, say: `The last one is dated ${late}.` }; D.papers.push(this.said4); }
  }
  photos() { this.pin(); this.snd('paper', { pos: this.board, gain: 0.8 }); return 0; }

  // ---------- a visitor, a wall, a box, doors ----------
  speak(text, secs = 3.5) { for (const q of [V(13, 2.5, 12.4), V(8, 2.5, 5.8)]) this.snd('beep_soft', { pos: q, gain: 0.9, rate: 0.7 }); this.at(0.8, () => { this.snd('eyes_turn', { gain: 0.25 }); this.D.tell(text, secs); }); }
  visitor() { const c = CALLS[this.draw.say?.[0] || 0]; this.speak(`Desk ${P.MINE}. ${c[0]}`); this.at(6.2, () => this.snd('lift_groan', { pos: V(W2, 1.5, 19.6), gain: 1 })); this.at(8.4, () => this.speak(c[1])); this.at(12.5, () => this.snd('lift_ding', { pos: V(W2, 2, 19), gain: 0.8 })); return 13; }
  wall() {
    const z = 16.1, S = (x, o = {}) => this.snd('step_other', { pos: V(x, 0, z), gain: 1.2, ...o }); for (let i = 0; i < 9; i++) this.at(i * 0.62, () => S(40 - i * 1.55)); this.at(6.4, () => { if (this.D.here('lobby', 'corridor')) this.D.tell('On the drawings the house ends here.', 5); });
    this.at(9.6, () => { for (let i = 0; i < 3; i++) this.at(i * 0.55, () => this.snd('doctor_knock', { pos: V(26.3, 1.4, z), gain: 1.1, rate: 0.8 })); }); return 13;
  }
  packed() {
    const { D, W } = this, q = V(W2, 2, 19), b = this.box; if (W.doors.lift2.k > 0.01) return false; b.position.set(W2, 0, 19.75); b.rotation.y = Math.PI + 0.3; b.visible = true; W.doors.lift2.show?.('7'); this.snd('lift_ding', { pos: q, gain: 1.4 }); this.at(0.8, () => D.liftDoor(1, 'lift2')); let look = 0, T = 0, shut = false;
    this.plays.push(dt => { T += dt; const s = D.far(b.position) < 7 && D.sees(W2, 0.3, 19.7, 0.8); if (s) look += dt; if (look > 0.9 && !this.saidBox) { this.saidBox = true; D.tell('Your box, with your mug in it. The one on your desk is still there.', 5); } if (!shut && (look > 5 || T > 26 || D.far(b.position) < 1.6)) { shut = true; D.liftDoor(0, 'lift2'); this.at(2.2, () => { b.visible = false; this.snd('lift_groan', { pos: q, gain: 0.9 }); }); } return !shut; }); return 12;
  }
  doors() {
    const D = this.D, L = Object.values(this.W.doors).filter(d => d.kind === 'door' && !d.hidden && !d.locked && d.k < 0.05 && !['last', 'out', 'hr'].includes(d.id) && D.far(d) > 3 && !D.sees(d.x, 1.2, d.z, 0.2)); if (L.length < 2) return false; for (const d of L) d.set(1, 99); let t = 0;
    this.plays.push(dt => { const d = L.find(d => D.far(d) < 9 && D.sees(d.x, 1.2, d.z, 0.7)); if ((t += dt) > 90) return false; if (!d) return true; this.at(1.6, () => { d.set(0, 0.35); this.snd('door_office_close', { pos: V(d.x, 1, d.z), gain: 0.9, rate: 0.8 }); }); return false; }); return 0;
  }
  // The text in the corner of your picture, for some seconds. What it knows is true
  camera() { const n = this.turns, L = [n > 3 ? `LOOKED BACK ${n} TIMES` : 'YOU DO NOT LOOK BACK', 'LOOK BACK NOW']; this.snd('beep_soft', { gain: 0.5, rate: 1.3 }); this.lie = { line: L[0] }; const y = this.p.yaw; this.at(3, () => { if (this.lie) { this.lie = { line: L[1], lamp: true }; this.snd('beep_soft', { gain: 0.5, rate: 1.3 }); } });
    let t = 0; this.plays.push(dt => { t += dt; const back = t > 3 && Math.cos(this.p.yaw - y) < -0.3; if (back || t > 8) { this.lie = { line: back ? 'NOT THERE. THE OTHER WAY' : 'TOO LATE' }; if (back) this.at(0.5, () => { const q = this.D.back(1.6); this.snd('dark_breath', { pos: V(q.x, 1.5, q.z), gain: 0.9 }); }); else this.snd('step_other', { pos: this.D.back(2.5), gain: 0.9 }); this.at(2.2, () => { this.lie = null; }); return false; } return true; }); return 11; }

  // ---------- your chair ----------
  seat() {
    const { D, W } = this, l = W.lamps.reduce((a, b) => (Math.hypot(b.x - P.START.x, b.z - P.START.z) < Math.hypot(a.x - P.START.x, a.z - P.START.z) ? b : a)), m = this.man(P.START.x, P.START.z - 0.05, Math.PI, -0.44); if (!m) return false; let T = 0, seen = 0; W.chairs?.[P.MINE]?.move(P.START.x, P.START.z + 0.1, Math.PI); W.light(l.n, 0.55, { rate: 10 }); this.snd('panel_on', { pos: V(l.x, l.y, l.z), gain: 0.9 }); this.snd('type', { pos: V(P.START.x, 0.8, P.START.z), gain: 1.2 }); D.zones[l.zone].hold = true;
    this.plays.push(dt => { T += dt; if (Math.random() < dt * 4 && T < 30) this.snd('type', { pos: V(P.START.x, 0.8, P.START.z), gain: 0.9 }); if (D.sees(P.START.x, 1.05, P.START.z, 0.75)) seen += dt; const d = D.far(P.START); if (d > 4.4 && T < 40 && D.fear.state !== 'hunt' && !(seen > 6)) return true;
      // it stops typing. Then the lamp
      this.at(0.9, () => { W.light(l.n, 0, { rate: 40 }); D.zones[l.zone].hold = false; this.snd('panel_off', { pos: V(l.x, l.y, l.z), gain: 1 }); }); this.at(1.2, () => { m.visible = false; const c = W.chairs?.[P.MINE]; if (c) c.move(c.x, c.z, D.faceMe(c)); this.snd('chair_creak', { pos: V(P.START.x, 0.6, P.START.z), gain: 0.9 }); }); if (seen > 0.5) this.at(3.4, () => D.tell('Your chair is warm.', 3)); return false; }); return 8;
  }

  // ---------- the plan of the floor ----------
  screen() { const D = this.D, p = this.p.pos; return (this.W.monitors || []).filter(m => m && m.n < 24 && m.n !== P.MINE && !(m.k > 0.01) && D.far(m) > 1.2 && D.far(m) < 5 && Math.sin(m.yaw) * (p.x - m.x) + Math.cos(m.yaw) * (p.z - m.z) > 0.8 && D.sees(m.x, m.y, m.z, 0.75)).sort((a, b) => D.far(a) - D.far(b))[0]; }
  plan() {
    const { D, W, p } = this, m = this.screen(), far = p.pos.x < 13 ? { x: 24, z: 15 } : { x: 2.6, z: 12.4 }, way = W.path(far.x, far.z, p.pos.x, p.pos.z); if (!m || !way) return false; const M = this.map; let T = 0, i = 1, look = 0, q = null, next = 0; m.show(M.t).on(0.95); this.snd('beep_soft', { pos: V(m.x, m.y, m.z), gain: 0.6 });
    this.plays.push(dt => {
      T += dt; const lost = D.far(m) > 7 || D.fear.state === 'hunt'; if (D.sees(m.x, m.y, m.z, 0.8)) look += dt; if (look > 2.6 && !q) { q = { ...way[0] }; this.snd('beep_soft', { pos: V(m.x, m.y, m.z), gain: 0.7, rate: 0.7 }); }
      if (q) { let s = 3.4 * dt; while (s > 0 && way[i]) { const dx = way[i].x - q.x, dz = way[i].z - q.z, l = Math.hypot(dx, dz); if (l < s) { q.x = way[i].x; q.z = way[i].z; i++; s -= l; } else { q.x += dx / l * s; q.z += dz / l * s; s = 0; } } }
      const here = q && (Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 1.1 || !way[i]); if ((next -= dt) < 0) { next = 0.2; draw(M, p.pos, p.yaw, q, T); } if (!lost && !here && T < 26) return true;
      if (here && !lost) { this.mark('it is beside you'); this.at(0.7, () => { m.show(null).on(0); this.snd('panel_off', { pos: V(m.x, m.y, m.z), gain: 0.5 }); }); this.at(1.7, () => { const b = D.back(1.4); this.snd('step_other', { pos: b, gain: 1 }); }); } else m.show(null).on(0); return false; }); return 16;
  }

  // ---------- going home ----------
  // From the chair to the lift nothing hunts, and nothing has happened yet. The floor lets you know that it has seen you get up, a little closer each time
  homing(dt) {
    const { D, p, W } = this, H = this.home; if (D.G.phase !== 'floor' || D.step !== 'home') return; if (!H) { this.home = { t: 0, cor: 0, lob: 0, no: pick(['keys', 'lamp', 'rise']), far: rnd(2.6, 6), wait: rnd(0.6, 5), late: rnd(0, 3) }; return; }      // two of the three, and not at the same step
    if (H.no !== 'keys' && !H.keys && D.far(P.START) > H.far) { H.keys = 1; this.mark('home: your keys'); [0, 0.21, 0.5, 1.5].forEach(t => this.at(t, () => this.snd('type', { pos: V(P.SCREEN.x, 0.8, P.SCREEN.z), gain: 1.3 }))); this.at(0.3, () => { D.talk.show(['Did you forget', 'something?']); D.talk.wall = 14; }); }
    if (D.here('corridor')) { H.cor += dt; if (H.no !== 'lamp' && !H.lamp && H.cor > H.wait) { H.lamp = 1; this.mark('home: a lamp ahead of you'); D.wake(p.pos.x < 14 ? 'corrL' : 'corrW'); this.at(2.2, () => this.snd('step_other', { pos: V(p.pos.x < 14 ? 23 : 3, 0, 12.4), gain: 1.1 })); this.at(2.9, () => this.snd('step_other', { pos: V(p.pos.x < 14 ? 23.4 : 2.6, 0, 13.6), gain: 0.8 })); this.at(5.4, () => this.snd('door_office_close', { pos: V(24, 1, 11.5), gain: 0.7 })); } }
    // Somebody gets up from your chair, and comes the way you came, step for step. It stands still while you look at where it is, and there is nobody there
    const w = H.way ||= [], l = w.at(-1); if (!H.rise && (!l || D.far(l) > 0.62)) w.push({ x: p.pos.x, z: p.pos.z }); if (D.here('lobby')) H.lob += dt; if (H.no !== 'rise' && !H.rise && H.lob > H.late) { H.rise = 1; this.mark('home: somebody gets up'); this.snd('chair_roll', { pos: V(P.START.x, 0.5, P.START.z), gain: 1.6 }); let i = 0, T = -1.6; const more = [{ x: 22.7, z: 14.6 }, { x: 21.9, z: 16.4 }, { x: 21.2, z: 18 }];
      this.plays.push(dt => { T += dt; if (T < 0.44) return true; const q = w[i] || more[i - w.length]; if (!q || D.step !== 'home') return false; if (D.sees(q.x, 1.2, q.z, 0.6)) return true; if (D.far(q) < 1.6) return true; T = 0; i++; this.snd('step_other', { pos: V(q.x, 0, q.z), gain: 1.25 }); return true; }); }
  }
  // on the way down the floors go by as they should. On some nights somebody knocks, between two of them
  down(J) { const L = this.W.doors.lift1, how = this.draw.lift; ['6', '5', '4', '3', '2'].forEach((f, i) => this.at(3.2 + i * 1.05, () => { L.show?.(f); this.snd('party_click', { gain: 0.25 }); })); if (how === 'knock') this.at(10.9 + J, () => { this.mark('home: a knock'); for (let i = 0; i < 3; i++) this.at(i * 0.62, () => this.snd('doctor_knock', { pos: V(21.15, 1.5, 19), gain: 1.2, rate: 0.75 })); });
    if (how === 'open') this.at(11.2 + J, () => { this.mark('home: you are not alone in here'); this.snd('dark_breath', { pos: V(20.8, 1.5, 20.1), gain: 0.7 }); }); this.at(13.4 + J, () => L.show?.('7')); }

  // ---------- the silence ----------
  // Once a night, in the second half, for a minute or more: no sign, no sting, no word, no hunt. The building runs down until the loudest thing in it is you. The errand goes on as if nothing were wrong, and nothing is.
  // Before it is over one thing is not as it was, in a room you have been in. Nobody says so
  due(at) { if (this.draw?.still && !this.draw.done && (at === 'after' || at === this.draw.still) && !this.Q) this.quietly(); }
  waits() { const { D } = this, w = this.draw.still, O = D.occ; if (D.returned > 2 && D.haunt.S && D.haunt.S.s !== 'write' && !D.hunted) return true; if (D.lax && D.phaseT < 45) return false; if (D.returned !== 2 || D.owe || D.hunted || D.H?.now?.[0] === 'hunt' || D.phone > 0 || D.guestT > 0 || D.ride || O && O.s !== 'set' || this.busy || this.back || this.lie || this.cut || this.R?.s === 0 || D.shows(D.fear) || D.shows(D.second)) return false; return w === 'key' ? D.G.phase === 's2' && D.phaseT > 6 + (this.draw.wait || 0) : w === 'card' && !!D.carrying; }
  quietly() { const { D, G } = this, A = G.audio; this.Q = { on: true, t: 0, len: rnd(64, 74), try: 0, c: null, base: { ...A.loops }, wrote: { ...A.loops } }; if (D.fear.state === 'hunt') D.fear.calm(); D.undim(); A.dead?.(22); D.log.push([+(G.t - D.stats.t0).toFixed(1), 'silence']); }
  hushing(dt) {
    const { D, G } = this, A = G.audio; let Q = this.Q; if (!Q) { if (this.draw?.still && !this.draw.done && ['s2', 's3'].includes(G.phase) && !D.fear.facing && this.waits()) this.quietly(); return; }
    Q.t += dt; if (!Q.on) { this.level = Math.min(1, this.level + dt / 8); if (Q.br > 0) A.set('breath', Q.br = Math.max(0, Q.br - dt * 0.08)); this.alter(dt); return; }
    this.level = Math.max(0, 1 - Q.t / 18); for (const n in Q.wrote) if (!/^(o_room|o_city|o_dread|breath)$/.test(n) && A.loops[n] === Q.wrote[n]) A.loops[n] = Q.wrote[n] = Q.base[n] * this.level; else Q.wrote[n] = NaN;      // a loop that somebody set once and left on sinks as well
    A.set('breath', Q.br = this.p.breathHeld ? 0 : 0.03 + 0.3 * ss(12, 44, Q.t)); this.alter(dt); if (Q.t > 30) this.draw.done = 1;
    if (Q.t > Q.len || Q.t > 61 && Q.c?.found > 1 || G.phase === 'exit') this.speakUp();
  }
  // and on it goes, from where it was. Not at once
  speakUp() {
    const Q = this.Q, { D, G } = this, A = G.audio; if (!Q?.on) return; Q.on = false; for (const n in Q.wrote) if (A.loops[n] === Q.wrote[n]) A.loops[n] = Q.base[n]; A.alive?.(9); D.log.push([+(G.t - D.stats.t0).toFixed(1), `silence over, ${Q.t.toFixed(0)} s`]); if (D.dead || G.phase === 'exit') { this.level = 1; Q.br = 0; A.set('breath', 0); return; }
    D.eventT = G.t; D.beatT = 20; this.wait = Math.max(this.wait, 22); if (D.due) D.due = 0.01; D.sly = 1; const n = D.returned; if (n > 2) D.turn([['quiet', 9], ['hunt', 0.5], ['quiet', 18], ['omen', 0.8]]); else D.turn([['quiet', 11], ['hunt', D.carrying ? 0.5 : 0.42], ['quiet', 16], ['omen', 0.9]]);      // and the first time it comes again it says so as softly as it can
  }
  // The one change. Whoever has not had it before them after forty seconds is given another, or your box again, where the errand goes next. It is never moved while you could see it
  alter(dt) {
    const Q = this.Q, D = this.D, c = Q.c, B = this.box.position, end = D.step === 'leave', log = t => D.log.push([+(D.G.t - D.stats.t0).toFixed(1), t]); if (c?.found > 1) return;
    const set = (id, at, all = [at]) => { (Q.had ||= new Set()).add(id); Q.c = { id, at, all: all.slice(0, 4), found: 0, t: 0, last: D.step === 'leave' }; log('change: ' + id); };
    const box = (x, z, yaw = 0.25) => { B.set(x, 0, z); this.box.rotation.y = yaw; this.box.visible = true; D.used.add('packed'); set('box', [x, 0.4, z]); };
    if (c) { c.t += dt; if (c.all.some(a => D.far({ x: a[0], z: a[2] }) < 6.5 && D.sees(...a, 0.79)) && (c.found += dt * 2.5) > 1) { this.draw.found = 1; return log('change found: ' + c.id); } } if (D.G.phase === 'exit') return;
    // whoever has walked past it all: then it has gone ahead, and stands behind the last door as that opens
    { const d = this.W.lastDoor; if (end && !Q.door && !d.hidden && d.k < 0.02 && !(this.box.visible && D.sees(B.x, 0.25, B.z, 0.5))) { Q.door = true; return box(d.x + 2.6, d.z + 0.64, 1.57); } }
    if (Q.door) return;
    if (c && (c.t < (end && !c.last || end && D.here('lobby') && !c.by ? 10 : c.by ? 14 : 40) || c.all.some(a => D.sees(...a, 0.3) && D.far({ x: a[0], z: a[2] }) < 12))) return;
    if (Q.t < 40 || (Q.try -= dt) > 0) return; Q.try = 0.4; const way = D.carrying ? 'tray' : D.step === 'leave' ? 'lift' : null, bad = D.fear.name, free = ([x, y, z], id) => D.far({ x, z }) > 4.5 && !D.sees(x, y, z, 0.25) && !(bad === 'fall' && !this.W.canStand(x, z) && id !== 'gone');
    const sure = D.step === 'leave' && (c || !Q.on || D.here('lobby')), near = D.step === 'leave' ? 4.6 : 6;      // on the way out there is no second time: it stands where you walk
    if (way && !sure && !(D.hunted && !c)) for (const id of this.draw.change || []) { const q = CHANGE.find(k => k.id === id); if (!q || Q.had?.has(id) || q.not.some(n => D.pair(n)) || !q.been.every(r => this.been.has(r))) continue; const at = q.at(this, way); if (!at || at.some(a => !free(a, id))) continue; q.go(this, way, at); return set(id, at[0], at); }
    if (!c && !sure && Q.t < 48) return; if (this.box.visible && c?.id !== 'box' && D.sees(this.box.position.x, 0.25, this.box.position.z, 0.3)) return;
    // you stand before the wall where the door should be. Then it is beside you, just past where you can see
    if (sure && D.here('lobby')) { const p = this.p.pos, y0 = this.p.yaw; for (const e of Math.random() < 0.5 ? [1, -1] : [-1, 1]) for (const a of [1.5, 1.75, 2.0, 2.3]) for (const d of [3.4, 2.7, 2.1]) { const x = p.x - Math.sin(y0 + a * e) * d, z = p.z - Math.cos(y0 + a * e) * d; if (P.roomAt(x, z)?.id !== 'lobby' || !this.W.canStand(x, z) || D.sees(x, 0.25, z, 0.25) || this.W.blocked(p.x, 1.6, p.z, x, 0.4, z, 'sight')) continue; box(x, z); Q.c.by = true; return; } return; }
    const to = this.next(); if (!to) return; const p = this.p.pos, L = this.W.path(p.x, p.z, to[0], to[2]); if (!L) return; let s = 0; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], l = Math.hypot(b.x - a.x, b.z - a.z); for (let u = 0.4; u < l; u += 0.5) if (s + u > near) { const x0 = a.x + (b.x - a.x) * u / l, z0 = a.z + (b.z - a.z) * u / l; for (const e of [-1, 1]) { const x = x0 - (b.z - a.z) / l * e * 0.55, z = z0 + (b.x - a.x) / l * e * 0.55; if (!this.W.canStand(x, z) || !free([x, 0.25, z], 'box')) continue; return box(x, z); } } s += l; }
  }
  // where the errand goes from here
  next() { const D = this.D, d = D.step; return D.carrying ? P.TRAY.at : d === 'fetch' ? (D.returned === 2 ? (D.haveKey ? [17.5, 0, 16.2] : [4.7, 0, 14.6]) : null) : d === 'sign' || d === 'copy' ? this.goalAt() : d === 'leave' ? [24.6, 0, 16.1] : null; }

  // ---------- the lift opens again ----------
  // It is never the same first picture: a lit doorway across the lobby; no lamp at all, and a screen on behind the counter; a chair under the one lamp; or a lamp that sees you, and goes
  opens() {
    const { D, W, G } = this, how = (this.draw.open || OPEN).find(o => !NOT[o]?.includes(D.fear.name)) || 'doorway', L = W.lamps.filter(l => l.zone === 'lobby').sort((a, b) => a.z - b.z); this.how = how; D.log.push([+(G.t - D.stats.t0).toFixed(1), 'opens on: ' + how]); if (how === 'doorway') return D.wake('lobby'); for (const z of this.shade = ['lobby', 'corrL', 'corrE']) D.burn(z, false, true);
    if (how === 'desk') { W.monitors?.at?.reception?.on(0.5); const b = G.beams.claim('desk'); if (b) b.aim([25, 1.02, 14.5], [25.98, 1.75, 14.6], { angle: 1.0, power: 5, distance: 4, decay: 1.5, color: 0xa8cbdc, penumbra: 1 }).set(1, 9); }
    if (how === 'chair') { const c = W.chairs?.[W.chairs.at.reception?.[0]], l = this.lampOn = L[0]; c?.move(21.75, 15.3, Math.atan2(21.15 - 21.75, 19.5 - 15.3)); W.light(l.n, 0.75, { rate: 99, flicker: 0.35 }); }
    if (how === 'dies') { const l = this.lampOn = L[1]; W.light(l.n, 1, { rate: 99 }); this.at(2.1, () => { W.light(l.n, 0, { rate: 40 }); this.snd('panel_die', { pos: V(l.x, l.y, l.z), gain: 1 }); this.lampOn = null; }); }
  }
  opened() { if (!this.shade) return; const { D, W, G } = this; this.shade = null; if (this.lampOn) { W.light(this.lampOn.n, 0, { rate: 5 }); this.lampOn = null; } if (this.how === 'desk') { W.monitors?.at?.reception?.on(0); G.beams.free('desk'); } void D; }

  // ---------- the warm kitchen ----------
  // Once a night there is a place where nothing comes. It is true: while you are in there the night waits, for half a minute. And then it is taken from you
  resting(dt) {
    const { D, W, G } = this, R = this.R; if (G.phase !== 's2' || D.returned !== 2 || this.Q?.on) return;
    if (!R) { if (!this.has('rest') || !D.here('kitchen') || D.used.has('rest') || D.hunted && !D.H.met) return; this.R = { t: 0, s: 0, lamp: !D.owned() }; if (D.fear.state === 'hunt') D.fear.calm(); D.used.add('rest'); this.mark('rest'); this.hold = 24; D.beatT = 30; const l = W.lamps.find(q => q.zone === 'kitchen'); this.R.l = l; D.turn([['quiet', 26], ['omen', 0.8], ['quiet', 5], ['hunt', 0.48, 45], ['quiet', 17], ['omen', 0.8]]);
      if (this.R.lamp) { l.lost = l.weak = false; W.light(l.n, D.calm ? 0.95 : 0.8, { rate: 5 }); D.zones.kitchen.on = true; D.zones.kitchen.hold = true; this.snd('panel_on', { pos: V(l.x, l.y, l.z), gain: 0.5 }); } this.snd('fridge', { pos: V(5, 1, 18.6), gain: 0.01 }); G.audio.alive?.(4); this.at(2.2, () => { if (D.here('kitchen')) D.tell(WARM[this.draw.say?.[1] || 0][0], 3.5); }); return; }
    if (R.s > 1) return; R.t += dt; const inside = D.here('kitchen'); if (R.s === 0) D.fear.pressure = Math.min(D.fear.pressure, 0.3);
    if (R.s === 0 && (R.t > 21 || !inside && R.t > 5)) { R.s = 2; this.mark('rest is over'); D.zones.kitchen.hold = false; this.hold = 7; const q = inside ? D.back(1.8) : V(3, 1, 15);
      // a cup is put down, behind you. Then the hum you had stopped hearing stops
      this.snd('give_tray', { pos: V(q.x, 0.9, q.z), gain: 0.8, rate: 1.5 }); this.at(1.5, () => { G.audio.hush(5); }); this.at(2.6, () => { if (inside) D.tell(WARM[this.draw.say?.[1] || 0][1], 3); }); this.at(4.6, () => { if (R.lamp && !D.owned()) { W.light(R.l.n, 0, { rate: 40 }); R.l.lost = true; } this.snd('panel_die', { pos: V(R.l.x, R.l.y, R.l.z), gain: 0.9 }); }); }
  }

  // ---------- the tray ----------
  // The second time the lamp dips the chairs of the open office have come to the glass. They stand in a row and look in
  given(n) {
    if (n !== 2 || !this.has('row') || this.D.used.has('row')) return; const D = this.D, L = (this.W.chairs || []).filter(c => c.kind === 'task' && !c.hidden && c.n !== P.MINE && D.far(c) > 3).sort((a, b) => Math.hypot(a.x - 16, a.z - 2) - Math.hypot(b.x - 16, b.z - 2)).slice(0, 4); if (L.length < 4) return;
    this.at(1.5, () => { D.used.add('row'); L.forEach((c, i) => c.move(16.35, 1.15 + i * 0.78, Math.PI / 2)); this.mark('row'); this.snd('eyes_chair', { pos: V(16.2, 0.5, 2.3), gain: 1 }); });
  }
  // Your interview goes on without you. What is said through the door is what you said, until they come to a question that you were not asked
  door() { if (!this.has('door')) return; const D = this.D, a = this.own().slice().sort(() => Math.random() - 0.5).slice(0, 2), q = V(19.3, 1.3, 2.3), say = (t, x) => this.at(t, () => { if (D.occ?.s === 'wait' || D.dead) { this.snd('o_talk', { pos: q, gain: 1 }); D.tell(x, 2.7); } }); a.forEach((x, i) => say(0.4 + i * 2.9, `“${esc(x.short)}?” “${esc(x.say)}.”`)); say(6.3, '“And who is outside the door?”'); }

  // ---------- the signature ----------
  // Three things are back, and the door by the lifts is still a wall. One thing is left to do, on the floor as it is now, and it is another one each night:
  // sign: at your own desk, with your back to all of it. copy: the copier has something for you. light: the last one out turns off the lights, and the switch is at the far end
  sign() {
    const D = this.D, k = this.draw.last; this.S = { s: k === 'sign' ? 'go' : k, t: 0, k: 0, lines: 0, on: false, lost: 0, try: 3 }; D.step = 'sign'; this.mark('last: ' + k); const I = D.talk; I.wall = 900;
    if (k === 'sign') { D.goal('Sign out.', 'Go back to your own desk. The form is still open.'); I.show(['One thing is', 'left to sign.']); this.snd('beep_soft', { pos: V(P.SCREEN.x, 1, P.SCREEN.z), gain: 1.6 }); }
    if (k === 'copy') { I.wall = 0; D.step = 'copy'; D.goal('Take your copy.', 'The copier in the open office, by the passage.'); this.sheet(); this.W.copier?.print(this.copy.t, 2.6); }
    if (k === 'light') { D.goal('Turn off the lights.', 'The switch is at the far end of the open office.'); I.show(['Last one out', 'turns off the lights.']); }
    D.lead(); D.turn([...(D.lax && k !== 'sign' ? [['quiet', 5]] : [['quiet', 10], ['omen', 0.8], ['quiet', 8]]), ['hunt', 0.55, 45], ['quiet', 15], ['omen', 0.9], ['quiet', 9]]);
  }
  goalAt() { const k = this.S?.s; return !k ? null : k === 'copy' ? [16.6, 0, 7.65] : k === 'light' ? [0, 0, 10.7] : [P.START.x, 0, P.START.z]; }
  offer(add) {
    const S = this.S, D = this.D; if (!S) return; if (S.s === 'go' && D.step === 'sign') add(P.SCREEN.x, 1.06, P.SCREEN.z, 2.1, 'Sign out', () => this.write(), 0.6);
    if (S.s === 'copy' && S.t > PRINT + 0.5) { const c = this.W.copier?.pos || V(16.6, 0.9, 7.65); add(c.x, 0.85, c.z, 1.9, 'Take your copy', () => this.takeCopy(), 0.6); }
if (S.s === 'light' && D.step === 'sign') add(SWITCH.x, SWITCH.y, SWITCH.z, 1.7, 'Turn off the lights', () => this.dark(), 0.6);
  }
  write() { const S = this.S, D = this.D, a = this.own(); S.s = 'write'; S.t = 0; this.mark('signing'); this.snd('type', { gain: 1 }); D.goal('Stay until it is signed.'); const pickd = a.slice().sort(() => Math.random() - 0.5).slice(0, 2);
    S.text = [['Your answers stand.', 'Please confirm.'], ...pickd.map(x => [`${x.short}:`, `${x.say}.`]), ['You looked behind you', this.turns > 1 ? `${this.turns} times.` : 'too seldom.'], ...(D.mute ? [] : [['Please do not', 'look now.']]), ['Signed.', 'Thank you.']]; S.shown = -1; }
  signing(dt) {
    const S = this.S, { D, W } = this; if (!S || D.G.phase !== 's3') return; S.t += dt; const I = D.talk, hunted = D.fear.state === 'hunt';
    if (S.s === 'go' || S.s === 'write' && D.far(P.START) > 2.3) { if (S.s === 'go' && (S.try -= dt) < 0) { S.try = 4; S.lost = W.path(this.p.pos.x, this.p.pos.z, P.START.x, P.START.z + 0.4) || D.far(P.START) < 2.5 ? 0 : S.lost + 4; if (S.lost > 24 || S.t > 420) { this.mark('it signed itself'); this.write(); S.k = 1; D.tell('The form has signed itself.', 3.5); } } }
    if (S.s !== 'write') return; const near = D.far(P.START) < 1.9 || S.k >= 1; S.on = near && !hunted && S.k < 1;
    if (near) { S.k = Math.min(1, S.k + dt / 22); if (S.away) { S.away = 0; S.shown = -1; } const i = Math.min(S.text.length - 1, Math.floor(S.k * (S.text.length - 1) + 1e-6)); if (i !== S.shown) { S.shown = i; I.show(S.text[i]); I.wall = 900; this.snd('beep_soft', { pos: V(P.SCREEN.x, 1, P.SCREEN.z), gain: 0.5 }); this.cue(i); } } else if (!S.away && D.far(P.START) > 2.3) { S.away = 1; I.show(['Please', 'come back.']); I.wall = 900; this.snd('beep_bad', { pos: V(P.SCREEN.x, 1, P.SCREEN.z), gain: 1 }); }
if (S.k >= 1 && S.s === 'write') { this.S = null; D.step = 'wait'; this.at(2.5, () => { I.wall = 3; }); this.mark('signed'); this.at(2, () => D.free()); }
  }
  // what happens on the floor behind you while you stand there. It is heard, never shown, until you do what you were asked not to
  cue(i) {
    if (this.D.mute) return;
    const { D, W } = this, back = V(P.START.x, 0.6, P.START.z + 4); if (i === 1) this.snd('eyes_chair', { pos: V(3.4, 0.5, 8), gain: 0.9 }); if (i === 2) this.snd('chair_roll', { pos: V(13, 0.5, 6), gain: 0.9 }); if (i === 3) { this.snd('step_other', { pos: back, gain: 0.9 }); this.at(0.8, () => this.snd('step_other', { pos: V(P.START.x, 0, P.START.z + 3), gain: 0.9 })); }
    if (i === 2) this.at(2, () => D.G.audio.near('o_pen', { gain: 0.6, side: -1 }));
    if (i === 4) { D.G.audio.hush(4); const L = (W.chairs || []).filter(c => c.kind === 'task' && !c.hidden && c.n !== P.MINE); this.plays.push(() => { for (const c of L) if (!c.turned && !D.sees(c.x, 0.8, c.z, 0.35)) { c.turned = true; c.move(c.x, c.z, D.faceMe(c)); } return this.S?.s === 'write'; }); this.at(1.4, () => D.G.audio.near('o_ear', { gain: 0.8, side: 1 })); const y = this.p.yaw; this.plays.push(() => { if (Math.cos(this.p.yaw - y) < 0) { this.mark('looked anyway'); return false; } return this.S?.s === 'write'; }); }
  }
  sheet() { const D = this.D, q = this.copy, g = q.g; g.fillStyle = '#dcdad0'; g.fillRect(0, 0, 420, 594); g.fillStyle = '#23272a'; g.font = `600 25px ${F}`; g.fillText('EXIT INTERVIEW, COPY', 28, 62); g.fillRect(28, 78, 364, 3); g.font = `400 20px ${F}`; this.own().slice(0, 9).forEach((a, i) => g.fillText(`${a.short}: ${a.say}`.slice(0, 36), 28, 124 + i * 32)); g.font = `italic 34px "Snell Roundhand",Georgia,serif`; g.fillText('X', 40, 480); g.fillRect(28, 496, 300, 2); g.font = `400 17px ${F}`; g.fillText(`Signed ${D.stamp()}`, 28, 526); q.t.needsUpdate = true; }
  takeCopy() { const D = this.D; this.S = null; if (this.W.copier?.sheet) this.W.copier.sheet.visible = false; this.snd('paper', { gain: 1 }); this.mark('took the copy'); D.tell(`Signed ${D.stamp()}. It is your signature. You did not write it.`, 5); D.free(); }
  // One lamp after the other, from the lifts to you. And then somebody is grateful
  dark() {
    const { D, W } = this; this.S = null; D.step = 'wait'; D.goal(''); this.mark('turned off the lights'); this.rocker.rotation.z = -0.1; this.snd('breaker', { pos: SWITCH, gain: 0.6 }); if (!D.hunted) D.turn([['quiet', 30]]); const L = W.lamps.filter(l => l.zone !== 'exit' && !l.dead).sort((a, b) => b.x - a.x), Z = ['lobby', 'corrL', 'passage', 'corrE', 'se', 'ne', 'corrW', 'nw', 'sw'];
    if (!D.owned()) { for (const z of Z) { const l = L.find(q => q.zone === z); D.zones[z].on = false; W.light(q => q.zone === z && q.goal > 0, D.calm ? 0.8 : 0.5, { rate: 30 }); this.at(0.5 + Z.indexOf(z) * 0.42, () => { W.light(z, 0, { rate: 36 }); this.snd('panel_off', { pos: V(l.x, l.y, l.z), gain: 1 }); }); } }
    this.at(4.4, () => D.G.audio.hush(3)); this.at(6, () => { const q = D.back(1.3); this.snd('dark_whisper', { pos: V(q.x, 1.5, q.z), gain: 1 }); D.tell('“Thank you.”', 2.2); }); this.at(8.5, () => D.free());
  }
  // The clock runs backwards for the last seconds before something is let loose. Once a night: twice, and it is a timer
  warn(secs) { if (!this.has('clock') || this.back || this.lie || this.draw.warned) return false; this.draw.warned = 1; this.back = { t: 0, left: secs }; this.mark('the clock runs backwards'); this.snd('o_tick', { gain: 1 }); for (let i = 1; i < secs; i++) this.at(i, () => { if (this.back) this.snd('o_tick', { gain: 0.8 }); }); return true; }
}

// ---------- what is not as it was ----------
// been: rooms you must have been in, or it is no change to you. not: whose own business this is. at: every place that must be out of sight, the one to find first; null = not from here
export const CHANGE = [
  // the chairs of the open office. All of them but yours
  { id: 'gone', been: ['office'], not: ['eyes', 'fake', 'party', 'double'], at: H => { const L = (H.W.chairs || []).filter(c => c.n < 24 && c.n !== P.MINE && !c.hidden); if (H.D.here('office', 'passage') || L.length < 12) return null; L.sort((a, b) => Math.hypot(a.x - 14, a.z - 9) - Math.hypot(b.x - 14, b.z - 9)); return L.map(c => [c.x, 0.7, c.z]); }, go: H => { for (const c of H.W.chairs) if (c.n < 24 && c.n !== P.MINE) c.hide(true); } },
  // the four from the kitchen have been carried out. They stand along the corridor wall, as where one waits to be called
  { id: 'queue', been: ['kitchen', 'corridor'], not: ['fake'], at: () => [16.55, 15.98, 15.41, 14.84].map(x => [x, 1.0, 13.1]), go: (H, w, at) => H.W.chairs.at.kitchen.forEach((n, i) => at[i] && H.W.chairs[n].move(at[i][0], at[i][2], Math.PI)) },
  // your box, packed, where you are going
  { id: 'box', been: ['passage', 'corridor'], not: [], at: (H, w) => (H.box.visible || H.D.used.has('packed') ? null : [w === 'tray' ? [18.5, 0.25, 6.24] : [21.55, 0.25, 13.05]]), go: (H, w, [[x, , z]]) => { H.box.position.set(x, 0, z); H.box.rotation.y = 0.25; H.box.visible = true; H.D.used.add('packed'); } },
  // the manager's door is open, and the chair has been put in it
  { id: 'chair', been: ['boss'], not: ['fake'], at: (H, w) => { const d = H.W.doors[w === 'tray' ? 'boss' : 'boss2']; return H.D.here('boss') || !d || d.hidden ? null : [[d.x, 1.15, d.z + (w === 'tray' ? -0.3 : 0.3)]]; }, go: (H, w) => { const d = H.W.doors[w === 'tray' ? 'boss' : 'boss2'], s = w === 'tray' ? -1 : 1; d.set(1, 99); H.W.chairs[H.W.chairs.at.boss[0]].move(d.x, d.z + s * 0.12, s > 0 ? 0 : Math.PI); } },
];

// the floor from above: walls, you, and whoever else
function draw({ g, t }, me, yaw, q, T) {
  const K = 21, ox = 46, oy = 58, X = x => ox + x * K, Z = z => oy + z * K * 0.72 + 0; g.fillStyle = '#0d1a1c'; g.fillRect(0, 0, 640, 384); g.fillStyle = '#9fc3bd'; g.font = `600 22px ${F}`; g.fillText('Floor 7', 46, 36);
  g.strokeStyle = '#4d7370'; g.lineWidth = 2.5; for (const w of P.WALLS) { if (w.id.startsWith('exit')) continue; let u = w.u0; const line = (a, b) => { g.beginPath(); if (w.axis === 'x') { g.moveTo(X(a), Z(w.at)); g.lineTo(X(b), Z(w.at)); } else { g.moveTo(X(w.at), Z(a)); g.lineTo(X(w.at), Z(b)); } g.stroke(); }; for (const o of w.open.filter(o => o.kind === 'gap' || o.kind === 'door').sort((a, b) => a.u0 - b.u0)) { if (o.id === 'last') continue; line(u, o.u0); u = o.u1; } line(u, w.u1); }
  g.fillStyle = '#1d3435'; for (const d of P.DESKS) g.fillRect(X(d.x) - 15, Z(d.z) - 5, 30, 10); const x = X(me.x), y = Z(me.z); g.fillStyle = '#d9f4ea'; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); g.strokeStyle = '#d9f4ea'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.sin(yaw) * 17, y - Math.cos(yaw) * 17); g.stroke(); g.font = `500 17px ${F}`; g.fillText('You', x + 12, y - 9);
  if (q) { g.fillStyle = '#ff6a48'; g.beginPath(); g.arc(X(q.x), Z(q.z), 10, 0, 7); g.fill(); } void T; t.needsUpdate = true;
}
// a small picture out of what the renderer gave: as bright as a cheap camera would make it, grey, with grain
function develop(buf, w, h, stamp) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), d = g.createImageData(w, h), f = THREE.DataUtils.fromHalfFloat, L = new Float32Array(w * h); let sum = 0; for (let i = 0; i < w * h; i++) { const v = Math.min(4, f(buf[i * 4]) * 0.3 + f(buf[i * 4 + 1]) * 0.6 + f(buf[i * 4 + 2]) * 0.1) || 0; L[i] = v; sum += Math.log(1e-4 + v); }
  const k = clamp(0.13 / Math.exp(sum / (w * h)), 0.5, 60); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = L[(h - 1 - y) * w + x] * k, q = Math.pow(v / (1 + v * 0.8), 0.46) * 255 + rnd(-11, 11), i = (y * w + x) * 4; d.data[i] = q * 1.02; d.data[i + 1] = q; d.data[i + 2] = q * 0.92; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); void stamp; return c;
}
