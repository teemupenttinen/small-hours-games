// Runs the night: phases, objectives, what can be used, attacks on the house, endings.
import * as THREE from 'three';
import { START, roomAt } from './layout.js';
import { PLACES } from './audio.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const pick = a => a[Math.floor(Math.random() * a.length)];
const key = k => `<kbd>${k}</kbd> `;
const v = new THREE.Vector3(), fwd = new THREE.Vector3();

export const SIEGE_SECS = 400;      // from the first attack to the last assault
const CARRY = 6;
const shuffle = a => { a = [...a]; for (let i = a.length; i-- > 1;) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Small wrong things, and the larger moments. Each night deals its own order, and never opens the way the last one did.
const WRONG = ['ajar', 'palm', 'clockStops', 'count', 'follower', 'breath', 'knock', 'drag'], PIECES = ['shape', 'feel', 'roof', 'torchFails'];
const LAST = { lights: [], siege: [], menu: [] };
const deal = (id, make) => { let d = make(); for (let i = 0; i < 12 && d.slice(0, 2).some(x => LAST[id].includes(x)); i++) d = make(); LAST[id] = d.slice(0, 2); return d; };
const RADIO = PLACES.radio;
const cap1 = t => t[0].toUpperCase() + t.slice(1);

export class Director {
  constructor(G) {
    this.G = G; this.clock = 3 * 3600 + 12 * 60; this.rate = 2; this.checkpoint = 'start'; this.attacks = []; this.queue = []; this.won = false;
    this.T = 0; this.next = 30; this.lastEntry = null; this.noiseT = 0; this.swingT = 0; this.dead = null; this.powerT = 0;
    this.hideUse = {}; this.loudLeft = 2; this.loudAt = -99; this.dreadT = 12; this.deck = null; this.stares = 0; this.visits = 0; this.pairs = -1; this.failT = 0; this.hushes = 0; this.waves = 0; this.quiet = 0; this.trail = []; this.clockDead = false;
    G.phase = 'menu'; G.beams.mode = 'sweep';
    G.world.setAmbient({ moon: 0.5, hemi: 0.5, env: 0.5, dawn: 0 });
    for (const a of G.aliens) a.onCatch = () => this.die('grab');
  }
  at(secs, fn) { this.queue.push([this.G.t + secs, fn]); }
  nailed(e) { return e.boards.filter(b => b.done).length; }
  sealed(e) { return e.sealed; }
  loose(e) { return e.boards.find(b => !b.done); }
  sound(name, o) { this.G.audio.play(name, o); }

  // The bedroom behind the title. The camera drifts from side to side, and each time it comes back something is not as it was.
  attract(dt, t) {
    const { camera, beams, world, player, fx, aliens } = this.G, M = this.menu ||= { t: 0, n: 0, side: 0, undo: [], small: deal('menu', () => shuffle(['boots', 'chair', 'clock', 'torch', 'lamp', 'stand'])), big: shuffle(['figure', 'passes']), since: 0, skip: 0 };
    player.pos.x = 3.4; player.pos.z = 3.5; player.pos.y = 0; player.pos.level = 0; player.eye?.set(3.4, 1.4, 3.5);
    beams.update(dt, t, this.G); world.update(dt, t, this.G); M.t += dt; for (let i = this.queue.length; i--;) if (this.queue[i][0] <= this.G.t) this.queue.splice(i, 1)[0][1]();
    const w = Math.sin(M.t * 0.235), yaw = 0.64 + 0.5 * w, side = w > 0.93 ? 1 : w < -0.93 ? -1 : 0;
    camera.position.set(3.55, 1.38 + Math.sin(t * 0.5) * 0.015, 3.75); camera.rotation.set(-0.1 + Math.sin(t * 0.31) * 0.01, yaw + Math.sin(t * 0.13) * 0.03, Math.sin(t * 0.4) * 0.006, 'YXZ');
    if (side && side !== M.side) { M.side = side; this.wrong(M, side); }
    for (const a of aliens) if (a.state === 'prowl') a.update(dt, t, this.G); else if (M.figure === a) { a.body.want.twitch = 0; a.body.want.look = camera.position; a.body.update(dt); }
    M.skip = Math.max(0, M.skip - dt); fx.static = M.skip > 0 ? 0.55 : 0; fx.glitch = M.skip > 0 ? 0.7 * (this.G.settings.calm ? 0.3 : 1) : 0;
    for (const b of this.G.pipe.volumes) b.on = b.beam ? b.beam.on : false;
  }
  // side 1: looking at the far wall, the bed is out of the picture. side -1: looking at the bed, the far corner is behind the title.
  wrong(M, side) {
    const { world: w, aliens, beams, scene } = this.G, prop = m => w.props.find(q => q.def.m === m && q.def.at[0] < 4.5 && q.def.at[2] < 4.2)?.obj;
    const move = (o, fn) => { if (!o) return; const p = o.position.clone(), r = o.rotation.clone(); fn(o); o.updateMatrixWorld(true); w.markShadowsDirty?.(); M.undo.push(() => { o.position.copy(p); o.rotation.copy(r); o.updateMatrixWorld(true); }); };
    const bring = (m, x, z, ry, k = 1) => { const src = w.props.find(q => q.def.m === m)?.obj; if (!src) return null; const o = src.clone(); o.visible = true; o.traverse(q => { q.visible = true; }); o.position.set(x, 0, z); o.rotation.set(0, ry, 0); o.scale.setScalar(k); scene.add(o); w.markShadowsDirty?.(); M.undo.push(() => o.removeFromParent()); return o; };
    if (M.figure) { if (side < 0) { M.figure.despawn(); M.figure = null; } return; }                        // it was only there the once
    M.n++; M.since++;
    if (side < 0 && M.n > 2 && M.big.length && Math.random() < (M.since > 5 ? 0.8 : 0.4)) {
      const id = M.big.shift(), a = aliens[0]; M.since = 0; if (!M.big.length) M.big = shuffle(['figure', 'passes']);
      if (id === 'figure') { M.skip = 0.12; a.place(0.8, 0.85, 0, Math.atan2(-(3.55 - 0.8), -(3.75 - 0.85))); a.body.relax(); a.body.setPose('stare'); M.figure = a; M.stood = M.t; } else { beams.spot(w.entries.bedN, 11, 0.3); this.at(3, () => { if (this.G.phase === 'menu') a.prowl(w.entries.bedN, 1, true); }); } return;
    }
    const id = M.small.shift(); if (!id) return void (M.small = shuffle(['lamp', 'turn', 'near']));
    if (id === 'boots') { M.skip = 0.1; M.boots = bring('rubber_boots', 1.72, 1.75, -Math.PI / 2 + Math.PI); }                 // toes to the bed
    else if (id === 'chair') { M.skip = 0.1; M.chair = bring('painted_wooden_chair_02', 1.15, 1.15, Math.PI / 2 - 0.5, 0.82); }
    else if (id === 'clock') move(prop('alarm_clock_01'), o => { o.rotation.y += 2.7; o.position.x -= 0.1; }); else if (id === 'torch') move(w.items.torch.mesh, o => { o.position.y -= 3; });
    else if (id === 'stand') move(prop('painted_wooden_nightstand'), o => { o.position.x -= 0.22; o.rotation.y += 0.3; }); else if (id === 'lamp') w.lampSwing = 1.3;
    else if (id === 'turn' && M.boots) { M.skip = 0.1; M.boots.rotation.y = Math.atan2(3.55 - 1.72, 3.75 - 1.75); } else if (id === 'near' && M.chair) { M.skip = 0.1; M.chair.position.set(1.7, 0, 2.3); M.chair.rotation.y = Math.atan2(3.55 - 1.7, 3.75 - 2.3); }
  }
  endMenu() { const M = this.menu; if (!M) return; for (const f of M.undo.reverse()) f(); for (const a of this.G.aliens) a.despawn(); this.G.world.lampSwing = 0; this.G.fx.static = this.G.fx.glitch = 0; this.G.world.markShadowsDirty?.(); this.menu = null; this.queue = []; }

  // cp: 'start' | 'siege' | 'final', or a mid-siege save { T, clock, boards: {entry: count}, open: [entry] }
  begin(cp) {
    const { G } = this, { player, world, beams, ui, fx } = G, saved = typeof cp === 'object' ? cp : null; this.endMenu(); this.checkpoint = cp; if (saved) cp = 'siege';
    ui.goal(''); ui.prompt(''); ui.kit(''); ui.say('', 0);
    if (cp === 'start') {
      G.phase = 'intro'; beams.mode = 'off'; player.teleport({ x: START.x, z: START.z, level: 0, yaw: START.yaw }); player.bodyAnim('wake'); player.frozen = true;
      G.audio.set('crickets', 0.8); G.audio.set('wind', 0.35); fx.fade = 1;
      this.at(1.2, () => ui.say('03:12. Something woke you.', 4));
      this.at(6, () => { this.sound('static', { gain: 0.35 }); world.flick?.(true); fx.glitch = 0.5; });
      this.at(7, () => { world.flick?.(false); G.audio.set('crickets', 0); G.audio.set('wind', 0.08); });
      this.at(9, () => { ui.say('The crickets just stopped.', 3.5); this.sound('creak', { gain: 0.5 }); });
      this.at(10.5, () => { player.frozen = false; player.bodyAnim(null); G.phase = 'lights'; beams.mode = 'sweep'; beams.intensity = 1; this.rumble(0.5); });
      this.at(14.5, () => { ui.say("Don't let that light touch you.", 4.5); ui.goal('Stay out of the light. Get to the cellar.', `${key('X')}crawl below the windowsills. Tools and planks are down there.`); });
      return;
    }
    world.items.torch.mesh.visible = world.items.key.mesh.visible = world.items.tools.mesh.visible = false;
    player.hasTorch = player.hasTools = player.hasKey = true; player.torchOn = true; player.planks = CARRY; player.carry(CARRY);
    world.doors.dCellar.locked = false; world.doors.dCellar.set(true, 9);
    player.teleport({ x: 9.6, z: 3.8, level: -1, yaw: 0.9 });
    if (cp === 'siege') {
      this.startSiege();
      if (saved) { this.T = saved.T; this.savedAt = saved.T; this.clock = saved.clock; this.next = 22; this.checkpoint = saved; for (const id of saved.open) world.entries[id].breakOpen(); for (const [id, n] of Object.entries(saved.boards)) this.presetBoards(world.entries[id], n); }
    }
    else { this.T = SIEGE_SECS; for (const e of Object.values(world.entries)) this.presetBoards(e, Math.random() < 0.8 ? e.def.need : 1); player.teleport({ x: 7.65, z: 5, level: 0, yaw: 0 }); this.startFinal(); }
  }
  presetBoards(e, n) { for (let i = 0; i < n; i++) { const b = e.nextBoard(); if (!b) return; for (let j = 0; j < 12 && e.hit(b) !== 'done'; j++); } }

  // ---------- things you can use ----------
  usable() {
    const { player: p, world: w } = this.G, out = [], add = (pos, text, use, reach = 1.9, bias = 0, free = false) => out.push({ pos, text, use, reach, bias, free });
    if (w.items.torch.mesh.visible) add(w.items.torch.pos, 'Take torch', () => { w.items.torch.mesh.visible = false; p.hasTorch = true; this.sound('pickup'); this.G.ui.say(`${key('F')}torch. They can see it too.`, 4); }, 2, 0.05);
    if (w.items.key.mesh.visible) add(w.items.key.pos, 'Take cellar key', () => { w.items.key.mesh.visible = false; p.hasKey = true; this.sound('key'); this.at(0.5, () => this.G.beams.spot(w.entries.back, 6)); this.G.ui.goal('Unlock the cellar.', 'The door is halfway along the hallway.'); }, 2, 0.05);
    if (w.items.tools.mesh.visible) add(w.items.tools.pos, 'Take hammer and nails', () => { w.items.tools.mesh.visible = false; p.hasTools = true; this.sound('pickup'); this.gotKit(); }, 2.1, 0.05);
    const over = this.G.phase === 'dawn'; // nothing left to board up
    if (p.planks < CARRY && !over) add(w.items.planks.pos, p.hasTools || this.G.phase === 'lights' ? 'Take planks' : '', () => { p.planks = CARRY; p.carry(CARRY); this.sound('plank_place'); this.gotKit(); }, 2.3);
    for (const d of Object.values(w.doors)) add(d.pos, d.locked ? (p.hasKey ? 'Unlock' : 'Open') : d.open ? 'Close' : 'Open', () => this.useDoor(d), 1.7);
    for (const h of w.hides) if ((h.level || 0) === p.pos.level) add(v.set(h.at[0], h.at[1], h.at[2]).clone(), `Hide ${h.label}`, () => { p.enterHide(h); if (this.G.aliens.some(a => a.inside)) this.hideUse[h.id] = (this.hideUse[h.id] || 0) + 1; this.sound('creak', { gain: 0.25 }); }, 1.9, 0, roomAt(p.pos.x, p.pos.z, p.pos.y)?.id === h.room);
    if (p.hasTools && !over && p.pos.level === 0) for (const e of Object.values(w.entries)) {
      if (this.loose(e) || e.boards.length >= e.def.need) continue;
      const need = e.def.need - this.nailed(e);
      add(e.center, p.planks ? `Board up ${e.def.name} (${need} more)` : 'No planks left. More in the cellar', p.planks ? () => { e.nextBoard(); p.planks--; p.carry(p.planks); this.sound('plank_place', { pos: e.center }); } : null, 1.9, 0.02);
    }
    return out;
  }
  useDoor(d) {
    const { player: p, ui } = this.G;
    if (!d.locked) { d.toggle(); this.sound(d.open ? 'door_open' : 'door_close', { pos: d.pos, gain: 0.6 }); this.noise(d.pos, 0.35); return; }
    if (p.hasKey) { d.locked = false; this.sound('key', { pos: d.pos }); d.set(true); this.sound('door_open', { pos: d.pos, gain: 0.6 }); ui.goal('Find the hammer, nails and planks.', 'It is pitch dark down there.'); return; }
    this.sound('door_locked', { pos: d.pos }); ui.say("Locked. The key's on the hook by the back door.", 4); ui.goal('Get the cellar key from the kitchen.', 'It hangs by the back door.');
  }
  // Act one: a few certain moments on top of the random passes, so walking upright through the house never works.
  runLights() {
    const { beams, player: p, world: w } = this.G, r = roomAt(p.pos.x, p.pos.z, p.pos.y)?.id; if (r === this.room) return; this.room = r;
    if (r === 'kitchen' && !this.sawKitchen) { this.sawKitchen = true; this.at(0.7, () => beams.spot(w.entries.kitS, 6)); }
    if (r === 'hall' && p.hasKey && !this.sawHall) { this.sawHall = true; this.at(0.2, () => beams.spot(w.entries.front, 5)); }
  }
  gotKit() {
    const { player: p, ui } = this.G; if (this.G.phase !== 'lights') return;
    if (!p.hasTools) return ui.goal('Find the hammer and nails.', 'On the workbench.');
    if (!p.planks) return ui.goal('Take as many planks as you can carry.');
    this.startSiege(true);
  }
  noise(pos, loud) { for (const a of this.G.aliens) if (a.active) a.hear(pos, loud); }
  rumble(k) { const { audio, fx, world } = this.G; this.sound('rumble_hit', { gain: k }); audio.set('rumble', k); this.rum = k; fx.shake = Math.max(fx.shake, k); world.shake(k); }

  // ---------- dread ----------
  // Full-volume frights are rationed: two in the night besides the last assault, never close together, none with the calm setting.
  loud() { if (this.G.settings.calm || this.loudLeft < 1 || this.G.t - this.loudAt < 70) return false; this.loudLeft--; this.loudAt = this.G.t; return true; }
  remembered() { if (!this.toldHide) { this.toldHide = true; this.at(1.2, () => this.G.ui.say("It's checking where you hid before.", 4)); } }
  inView(q) { const p = this.G.player, e = p.eye, dx = q.x - e.x, dz = q.z - e.z, d = Math.hypot(dx, dz) || 1; return (dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw)) / d > 0.45 && !this.G.world.blocked(e.x, e.y, e.z, e.x + dx * 0.9, e.y + ((q.y ?? 1.2) - e.y) * 0.9, e.z + dz * 0.9, 'sight'); }
  behind(d, y = 0) { const p = this.G.player; return new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * d, p.pos.y + y, p.pos.z + Math.cos(p.yaw) * d); }
  failTorch(secs) { this.failT = this.failL = secs; this.sound('static', { gain: 0.16 }); this.sound('torch_click', { gain: 0.4 }); }
  // Your light has found it standing there. The light gives out; when it comes back there is nothing in the doorway.
  stare() { if (this.stares > 1 || this.failT > 0) return false; this.stares++; this.failTorch(this.G.settings.calm ? 1.6 : 2.6); return true; }
  runDread(dt) {
    const { G } = this, p = G.player, siege = G.phase === 'siege'; this.runTail(dt); this.runOther(dt); this.runRoof(dt); this.runFeel(dt); this.runDrag(dt);
    if (this.failT > 0) this.failT -= dt; const e = this.failL - this.failT; p.interference = this.failT <= 0 ? 0 : this.failT < 0.6 ? (Math.sin(this.failT * 61) > 0.1 ? 0.9 : 0.35) : e < 0.45 ? (Math.sin(e * 47) > -0.2 ? 0.75 : 0.1) : 1;
    if ((this.dreadT -= dt) > 0) return; this.dreadT = 2;
    if (p.exposed > 0.05 || p.lit > 0 || this.busy || (siege ? this.attacks.length || this.next < 9 : false)) return;
    if (!this.deck?.length) this.deck = siege ? deal('siege', () => { const a = shuffle(PIECES), b = shuffle(WRONG.filter(x => x !== 'knock' && x !== 'clockStops')); return b.flatMap((x, i) => (a[i] ? [a[i], x] : [x])); }) : this.dealt ? [] : deal('lights', () => { const d = shuffle(WRONG); d.splice(3 + Math.floor(Math.random() * 3), 0, 'shape'); return d; }); this.dealt = true;
    for (const id of this.deck) if (this[id]()) { this.deck.splice(this.deck.indexOf(id), 1); this.dreadT = siege ? 15 + Math.random() * 12 : 13 + Math.random() * 9; (this.seenIt ||= []).push(id); return; }
  }
  ajar() {
    const p = this.G.player, d = Object.values(this.G.world.doors).filter(q => !q.open && !q.locked && !q.moving && q.k === 0 && !this.inView(q.pos)).map(q => [q, Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z)]).filter(q => q[1] > 2.2 && q[1] < 8).sort((a, b) => a[1] - b[1])[0]?.[0]; if (!d || p.pos.level !== 0) return false;
    d.goal = 0.17; d.speed = 0.09; d.moving = true; if (Math.random() < 0.6) this.sound('creak', { pos: d.pos, gain: 0.35, rate: 0.75 }); return true;
  }
  near(lo, hi, ok = () => true) { const p = this.G.player.pos; if (p.level !== 0) return null; return pick(Object.values(this.G.world.entries).filter(e => { const d = Math.hypot(e.center.x - p.x, e.center.z - p.z); return d > lo && d < hi && ok(e); })) || null; }
  palm() { const e = this.near(1.4, 5.5, q => q.def.kind === 'window' && !q.open && !q.boards.length && !this.inView(q.center)); if (!e) return false; this.sound('palm_glass', { pos: e.center, gain: 1 }); this.at(0.6, () => this.G.ui.say('A wet hand on the glass', 3, true)); return true; }
  clockStops() { if (this.clockDead || !PLACES.clock || this.G.player.pos.level !== 0) return false; const pos = PLACES.clock; this.sound('clock_chime', { pos, gain: 0.8 }); this.clockDead = true; this.at(4.5, () => this.G.ui.say('The clock has stopped.', 3.5)); return true; }
  // The set finds a voice. While you are boarding up, it counts the ways in that are still open.
  count() {
    if (!PLACES.voice) return false; const { player: p, world: w, ui } = this.G, pos = PLACES.voice, far = () => Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z); if (p.pos.level !== 0 || far() < 2.6 || far() > 10) return false;
    const n = this.G.phase === 'siege' ? clamp(Object.values(w.entries).filter(e => !e.sealed).length, 1, 9) : 3 + Math.floor(Math.random() * 4); this.busy = true; let on = true;
    if (!RADIO) w.flick?.(true); this.sound('static', { pos, gain: 0.7 }); const end = () => { if (!on) return; on = false; this.busy = false; this.sound('static', { pos, gain: 0.8 }); if (!RADIO) w.flick?.(false); };
    for (let i = 0; i < n; i++) this.at(1.4 + i * 1.3, () => { if (!on) return; if (far() < 2 || this.attacks.length) return end(); this.sound('radio_count', { pos, gain: 1.2, no: i }); if (i === 1) ui.say(`A voice on the ${RADIO ? 'radio' : 'television'}, counting`, 3.5, true); });
    this.at(1.9 + n * 1.3, end); return true;
  }
  // Footsteps that keep time with yours, and are one late when you stop.
  follower() { const p = this.G.player; if (p.pos.level !== 0 || p.hidden) return false; this.tail = { t: 26, step: 0, go: 0, late: 0 }; return true; }
  runTail(dt) {
    const F = this.tail, p = this.G.player; this.trail.unshift([p.pos.x, p.pos.y, p.pos.z, p.pos.level]); this.trail.length = Math.min(this.trail.length, 110); if (!F) return;
    F.t -= dt; const at = this.trail[this.trail.length - 1], put = g => { const d = Math.hypot(at[0] - p.pos.x, at[2] - p.pos.z), q = d > 1 ? v.set(at[0], at[1] + 0.05, at[2]).clone() : this.behind(1.8, 0.05); this.sound('step_bare', { pos: q, gain: g, rate: 0.92 }); };
    if (p.moving > 0.2 && p.stance !== 'prone') { F.go += dt; F.step -= dt; if (F.step <= 0 && F.go > 0.7) { F.step = p.running ? 0.36 : 0.56; put(0.75); } F.late = F.go > 1.8 ? 1 : 0; } else { if (F.late) { F.late = 0; F.n = (F.n || 0) + 1; this.at(0.4, () => put(1)); if (F.n === 1) this.at(1.6, () => this.G.ui.say('Footsteps. They stopped when you did.', 3.5, true)); } F.go = 0; F.step = 0.2; }
    if (F.t < 0 || F.n > 2 || this.attacks.length || p.hidden) this.tail = null;
  }
  breath() { if (this.other) return false; this.other = { t: 30, still: 0, n: 0, next: 0 }; return true; }
  runOther(dt) {
    const O = this.other, p = this.G.player; if (!O) return; O.t -= dt; if (O.t < 0 || this.attacks.length || this.threat > 0.2) return void (this.other = null);
    O.still = p.moving > 0.1 ? 0 : O.still + dt; O.next -= dt; const quiet = p.breathHeld || O.still > 2.2; if (O.n && O.next < 1 && this.turned(O)) return void (this.other = null);
    if (quiet && O.next <= 0) { O.yaw = p.yaw; O.next = 3.9; O.n++; O.h?.stop?.(); O.h = this.G.audio.play('breath_near', { pos: this.behind(p.hidden ? 0.7 : 1.1, p.hidden ? 0.4 : 1.5), gain: 1 }); if (O.n === 2) this.G.ui.say('Breathing. Not yours.', 3.5, true); if (O.n > 3) this.other = null; }
  }
  turned(O) { const a = this.G.player.yaw - O.yaw; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1.3) return false; O.h?.stop?.(); return true; }
  knock() { const d = this.G.world.doors.dCellar, p = this.G.player.pos, r = Math.hypot(d.pos.x - p.x, d.pos.z - p.z); if (!d.locked || p.level !== 0 || r < 1.3 || r > 6.5) return false; this.sound('knock', { pos: v.set(d.pos.x, 1.1, d.pos.z - 0.2).clone(), gain: 1 }); this.at(1.9, () => this.G.ui.say('Three knocks, from inside the cellar', 3.5, true)); return true; }
  drag() {
    const e = this.near(1.2, 6); if (!e) return false; const d = e.def, dir = Math.random() < 0.5 ? 1 : -1, h = { t: 0, x: e.center.x - d.nx * 0.2, z: e.center.z - d.nz * 0.2, tx: d.nz * dir, tz: -d.nx * dir }; h.h = this.G.audio.play('wall_drag', { pos: v.set(h.x - h.tx * 2.5, 1.3, h.z - h.tz * 2.5).clone(), gain: 1.1 }); this.dragging = h; this.at(1.5, () => this.G.ui.say('Something is dragging along the outside wall', 3.5, true)); return true;
  }
  runDrag(dt) { const h = this.dragging; if (!h) return; h.t += dt; const s = -2.5 + h.t; h.h?.move?.(v.set(h.x + h.tx * s, 1.3, h.z + h.tz * s)); if (h.t > 5.2) this.dragging = null; }
  // Someone crosses a lit window, outside.
  shape() {
    const a = this.freeAlien(), p = this.G.player; if (!a || p.hidden) return false; const e = this.near(2, 7.5, q => q.def.kind === 'window' && q.def.id !== 'bathN' && !q.boards.length && this.inView(q.center)); if (!e) return false; const stops = Math.random() < 0.45;
    a.despawn(); this.G.beams.spot(e, stops ? 12 : 9, 0.22); this.busy = true; this.at(1.7, () => { if (!a.active && !this.attacks.some(k => k.a === a)) a.prowl(e, Math.random() < 0.5 ? 1 : -1, stops); }); this.at(stops ? 11.5 : 8.5, () => { this.busy = false; }); return true;
  }
  // A hand working along the planks you nailed up. It cannot come through: it is finding out.
  feel() {
    const a = this.freeAlien(), p = this.G.player; if (!a) return false; const e = this.near(1.5, 7, q => q.sealed && q.def.id !== 'bathN' && !this.attacks.some(k => k.e === q)); if (!e) return false;
    a.lurk(e); a.probe = { t: 0, s: 0, b: Math.min(e.boards.length - 1, e.def.kind === 'window' ? 1 : 1), hand: Math.random() < 0.5 ? 'L' : 'R' }; this.feeling = { a, e, t: 0 }; this.G.beams.spot(e, 10, 0.22); this.at(3, () => this.G.ui.say('Something is feeling along the planks', 4, true)); return true;
  }
  runFeel(dt) { const f = this.feeling; if (!f) return; f.t += dt; if (f.t > 11 || !f.e.sealed) { if (f.a.probe) f.a.despawn(); this.feeling = null; } }
  // Weight on the roof that goes where you go, and waits when you wait.
  roof() { const p = this.G.player.pos; if (p.level !== 0) return false; const s = Math.random() < 0.5 ? 1 : -1; this.above = { x: clamp(p.x + s * 5.5, 0.5, 12.5), z: clamp(p.z + (Math.random() - 0.5) * 3, 0.5, 9.5), t: 17, step: 0.3, near: 0, n: 0 }; this.at(2.6, () => this.G.ui.say('Footsteps on the roof', 3, true)); return true; }
  runRoof(dt) {
    const R = this.above, p = this.G.player; if (!R) return; R.t -= dt; const dx = p.pos.x - R.x, dz = p.pos.z - R.z, d = Math.hypot(dx, dz); R.near = d < 0.7 ? R.near + dt : 0;
    if (d > 0.7) { R.x += dx / d * 1.25 * dt; R.z += dz / d * 1.25 * dt; if ((R.step -= dt) <= 0) { R.step = 0.58 + Math.random() * 0.14; R.n++; this.sound('roof_step', { pos: v.set(R.x, 2.9, R.z).clone(), gain: 1.1 }); } } else R.step = 0.25;
    if (R.near > 2.4 && !R.told) { R.told = true; this.G.ui.say('It stopped above you.', 3); this.sound('creak', { pos: v.set(R.x, 2.8, R.z).clone(), gain: 0.7, rate: 0.7 }); } if (R.t < 0 || this.attacks.length && R.near > 1) this.above = null;
  }
  torchFails() { const p = this.G.player; if (!p.torchOn || p.hidden || this.failT > 0) return false; this.failTorch(this.G.settings.calm ? 1.8 : 3.4); this.at(1.3, () => this.sound('step_bare', { pos: this.behind(2.6, 0.05), gain: 0.9 })); this.at(2.3, () => this.sound('step_bare', { pos: this.behind(1.7, 0.05), gain: 0.9 })); return true; }

  // ---------- act two ----------
  startSiege(live) {
    const { G } = this, { ui, beams } = G; G.phase = 'siege'; this.checkpoint = 'siege'; this.deck = null; this.dreadT = live ? 20 : 12; this.clockDead = false; this.T = 0; this.next = 38; this.clock = Math.max(this.clock, 3 * 3600 + 40 * 60); this.rate = (5 * 3600 + 48 * 60 - this.clock) / SIEGE_SECS;
    beams.mode = 'siege'; beams.intensity = 1;
    if (live) { this.at(0.8, () => { this.rumble(1); this.sound('land', { pos: v.set(6, 3, 6).clone() }); }); this.at(3.4, () => ui.say('Something just landed on the roof.', 4)); this.at(6, () => { for (let i = 0; i < 5; i++) this.at(i * 0.62, () => this.sound('step_alien', { pos: new THREE.Vector3(5 + i * 0.7, 2.8, 5), gain: 1 })); }); }
    this.at(live ? 8 : 1, () => ui.goal('Board up the windows and doors. Last until dawn.', `Two planks a window, three a door. Hammering is loud, so hide when they get in.`));
  }
  freeAlien() { return this.G.aliens.find(a => !a.active && !this.attacks.some(k => k.a === a)); }
  attack(entry) {
    const a = this.freeAlien(); if (!a) return; const T = this.T, k = clamp(T / SIEGE_SECS);
    const at = { a, e: entry, t: 0, stage: 'lurk', lurk: lerp(10.5, 6, k), beat: 0, tear: lerp(8, 5.5, k), tears: k > 0.65 ? 2 : 1 };
    this.attacks.push(at); this.lastEntry = entry; a.aggr = k; a.searchTime = lerp(46, 66, k); a.canUseCellar = k > 0.55; a.lurk(entry); this.G.beams.spot(entry, at.lurk + 2, 0.22);
    this.G.ui.say(`Scratching at the ${entry.def.name}`, 4, true);
  }
  choose() {
    const all = Object.values(this.G.world.entries).filter(e => e !== this.lastEntry && !this.attacks.some(k => k.e === e) && this.feeling?.e !== e), p = this.G.player.pos;
    let best = null, top = -1;
    for (const e of all) { const d = Math.hypot(e.center.x - p.x, e.center.z - p.z); const w = Math.random() * (this.sealed(e) ? 1 : 2.4) * (this.T < 60 && d < 4 ? 0.2 : 1) * (e.def.id === 'bathN' ? 0.5 : 1); if (w > top) { top = w; best = e; } }
    return best;
  }
  save() {
    if (this.T - (this.savedAt || 0) < 100 || this.attacks.some(k => k.stage === 'inside' || k.stage === 'hush')) return;
    this.savedAt = this.T; const all = Object.values(this.G.world.entries);
    this.checkpoint = { T: this.T, clock: this.clock, boards: Object.fromEntries(all.map(e => [e.def.id, this.nailed(e)])), open: all.filter(e => e.open).map(e => e.def.id) };
  }
  runAttacks(dt) {
    const { ui, player: p } = this.G;
    for (const k of this.attacks) {
      k.t += dt; const { a, e } = k;
      if (k.stage === 'lurk' && k.t > k.lurk) {
        if (this.sealed(e)) { k.stage = 'pound'; k.t = 0; k.beat = 0; ui.say(`It is trying to break the ${e.def.name}`, 4, true); } else if (!this.hushes || Math.random() < 0.35) { this.hushes++; k.stage = 'hush'; k.t = 0; this.G.audio.hush?.(2.5); } else this.enter(k);
      } else if (k.stage === 'hush') { if (k.t > 2.5) this.enter(k); // everything stops, and then it comes
      } else if (k.stage === 'pound') {
        k.beat -= dt; if (k.beat <= 0) { k.beat = 0.75 + Math.random() * 0.7; this.sound('pound', { pos: e.center }); e.rattle(1); if (Math.hypot(e.center.x - p.pos.x, e.center.z - p.pos.z) < 4) this.G.fx.shake = Math.max(this.G.fx.shake, 0.4); }
        if (k.t > k.tear) {
          k.t = 0; k.tears--; e.tearBoard(); this.sound('plank_tear', { pos: e.center }); this.sound('wood_crack', { pos: e.center });
          if (!this.sealed(e) && k.tears <= 0) k.stage = 'last'; else if (k.tears <= 0) { a.despawn(); k.stage = 'done'; }
        }
      } else if (k.stage === 'last') {                       // one chance to nail a plank back on before it comes through
        k.beat -= dt; if (k.beat <= 0) { k.beat = 0.6; this.sound('pound', { pos: e.center }); e.rattle(1); }
        if (k.t > 9) { if (this.sealed(e)) { a.despawn(); k.stage = 'done'; } else this.enter(k); }
      } else if (k.stage === 'inside' && !a.active) { k.stage = 'done'; ui.say('It left. For now.', 3); if (!this.attacks.some(q => q !== k && q.stage === 'inside')) { this.visits = (this.visits || 0) + 1; this.next = Math.max(this.next, lerp(14, 8, clamp(this.T / SIEGE_SECS))); } }   // a real breath between visits
    }
    this.attacks = this.attacks.filter(k => k.stage !== 'done');
  }
  enter(k) {
    const { a, e } = k; k.stage = 'inside'; while (e.boards.length) { e.tearBoard(); this.sound('plank_tear', { pos: e.center }); }
    if (!e.open) { e.breakOpen(); this.sound(e.def.kind === 'window' ? 'glass_break' : 'wood_crack', { pos: e.center, gain: 1 }); }
    a.breach(e); this.G.ui.say(`It's inside. ${cap1(e.def.name)}. Hide.`, 4); this.sound('stinger_small', { gain: 0.4 });
  }

  // ---------- last assault ----------
  startFinal() {
    const { G } = this; G.phase = 'final'; this.checkpoint = 'final'; this.F = 0; this.sent = false; this.clock = Math.max(this.clock, 5 * 3600 + 48 * 60); this.rate = 6;
    for (const a of G.aliens) if (a.active) a.leave(); this.attacks = [];
    this.rumble(1); this.sound('stinger_big'); G.beams.mode = 'final'; G.beams.intensity = 1.6;
    G.ui.goal('Get to the cellar. Now.', 'Hide under the stairs.'); G.ui.say("They're done looking.", 4);
  }
  runFinal(dt) {
    const { G } = this, { player: p, world: w, ui } = G; this.F += dt; const F = this.F;
    this.rumT = (this.rumT || 0) - dt;
    if (this.rumT <= 0 && F < 62) { this.rumT = 2.2 + Math.random() * 2.5; this.rumble(0.45 + Math.random() * 0.4); const e = pick(Object.values(w.entries)); e.rattle(1); this.sound('pound', { pos: e.center }); if (e.boards.length && Math.random() < 0.7) { e.tearBoard(); this.sound('plank_tear', { pos: e.center }); } }
    if (p.pos.level === 0 && F > 22) p.exposed = Math.min(1, p.exposed + dt * 0.4);
    if (F > 24 && !this.sent) {
      this.sent = true; const a = G.aliens.find(x => !x.active) || G.aliens[0]; if (a.active) a.despawn(); a.canUseCellar = true; a.aggr = 1; a.searchTime = 34;
      const e = w.entries.back; while (e.boards.length) e.tearBoard(); if (!e.open) { e.breakOpen(); this.sound('wood_crack', { pos: e.center }); }
      a.breach(e); this.hunter = a; a.feinted = a.noWatch = true; ui.say('Footsteps above you', 4, true); this.at(5, () => a.active && a.hear(v.set(7.65, -2.7, 2).clone(), 1)); this.at(14, () => a.active && a.hear(v.set(6.4, -2.7, 3.2).clone(), 0.8));
    }
    if (F > 66) this.startDawn();
  }
  startDawn() {
    const { G } = this; G.phase = 'dawn'; this.D = 0; this.home = 0; for (const a of G.aliens) if (a.active) a.despawn(); this.sound('rumble_hit', { gain: 0.8 }); G.fx.white = 0.5; this.rum = 0; G.beams.mode = 'dawn'; G.player.torchOn = false; G.player.planks = 0; G.player.carry(0); this.clock = 6 * 3600 + 21 * 60; this.rate = 1;
    this.at(3, () => G.ui.say("It's quiet.", 4)); this.at(7, () => { G.ui.goal('Go upstairs.'); this.sound('win_birds', { gain: 0.6 }); });
  }
  runDawn(dt) {
    const { G } = this, p = G.player; this.D += dt; const k = clamp(this.D / 9); G.world.setAmbient({ moon: 0.5 * (1 - k), hemi: 0.5 + k * 1.5, env: 0.5 + k * 1.5, dawn: k }); G.fx.dawn = k;
    if (p.pos.level === 0 && p.pos.z > 4.2) this.home += dt;
    if (this.home > 9 && !this.won) { this.won = true; p.frozen = true; this.fadeTo = 1; this.at(3, () => G.ui.end({ win: true, time: `Recording ends ${this.stamp()}`, head: 'You made it to morning', text: 'Every camera within ten kilometres lost the same three hours. Yours is the only one that kept recording.' })); }
  }

  stamp() { const s = Math.floor(this.clock), p = n => String(n).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; }
  die(how) {
    if (this.dead || this.won) return; const { G } = this, p = G.player; this.dead = how; p.alive = false; p.frozen = true; p.interference = 0; this.failT = 0; G.ui.prompt(''); if (how === 'grab' && p.hasTorch) p.torchOn = true; this.sound('stinger_big');
    if (p.hidden) p.exitHide?.(how === 'grab' ? (G.aliens.find(a => a.state === 'grab') || G.aliens.find(a => a.active))?.pos : null);
    if (how === 'lift') { p.bodyAnim('lift'); this.at(4.6, () => this.over()); } else { this.sound('alien_screech', { gain: 0.9 }); this.at(1.7, () => { this.sound('static'); this.cut = 1; }); this.at(2.6, () => this.over()); }
  }
  // It has come to your hiding place. The camera's gain climbs until it finds the face, and the interference holds off: you should see this.
  leanIn(dt) {
    const { player: p, camera: c, fx } = this.G, a = p.hidden && p.alive ? this.G.aliens.find(x => x.state === 'check' && x.arrived && x.hide.id === p.hidden.id) : null; this.lean = clamp((this.lean || 0) + (a ? dt / 1.4 : -dt / 0.5)); if (a) this.leanAt = a; if (this.lean <= 0 || !this.leanAt?.active || !p.hidden) return;
    const H = this.leanAt.head, S = p.spill, d = v.copy(H).sub(c.position), D = d.length() || 1; S.color.setHex(0xb4c8d8); S.position.copy(c.position).addScaledVector(d, Math.max(0.3, D - 0.42) / D); S.position.y += p.hidden.kind === 'under' ? -0.05 : 0.2; S.distance = 1.7; S.intensity = 0.34 * this.lean * this.lean * (0.93 + Math.random() * 0.07);
    fx.static = Math.min(fx.static, lerp(1, 0.05, this.lean)); fx.glitch = Math.min(fx.glitch, lerp(1, 0.06, this.lean));
  }
  // Is one of them on screen, near enough to matter?
  facing() {
    const { player: p, aliens, camera, world: w } = this.G, e = p.eye; camera.getWorldDirection(fwd);
    return aliens.some(a => { if (!a.active) return false; const h = a.head, dx = h.x - e.x, dy = h.y - 0.3 - e.y, dz = h.z - e.z, d = Math.hypot(dx, dy, dz); if (d > 8 || (dx * fwd.x + dy * fwd.y + dz * fwd.z) / d < 0.6) return false; return !w.blocked(e.x, e.y, e.z, h.x, h.y, h.z, 'sight') || !w.blocked(e.x, e.y, e.z, a.pos.x, a.pos.y + 1.1, a.pos.z, 'sight'); });
  }
  // Your head is wrenched round to it and the torch is knocked up between you. Runs after the player and the alien have moved.
  held(dt) {
    const { player: p, camera: c } = this.G, a = this.G.aliens.find(x => x.grabbing); if (!a) return; this.heldT = (this.heldT || 0) + dt; const T = this.heldT, H = a.head, k = 1 - Math.pow(1 - clamp(T / 0.38), 3);
    if (p.leaving && c.position.distanceTo(H) < 0.56) p.stay = true;                   // dragged only as far as its face
    const q = c.quaternion.clone(); c.up.set(Math.sin(T * 1.7) * 0.12, 1, 0); c.lookAt(H.x, H.y - 0.02, H.z); const to = c.quaternion.clone(); c.quaternion.copy(q).slerp(to, k); c.up.set(0, 1, 0); c.updateMatrixWorld(true);
    const L = p.torch, r = new THREE.Vector3(1, 0, 0).applyQuaternion(c.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion), f = T < 0.12 || Math.sin(T * 43) * Math.sin(T * 17) > 0.72 ? 0.35 : 1, on = p.hasTorch && T < 1.6 ? 1 : 0;
    L.position.copy(c.position).addScaledVector(r, 0.2).addScaledVector(u, -0.3); L.position.y = Math.max(L.position.y, p.pos.y + 0.1); L.target.position.copy(H).addScaledVector(u, -0.02); L.updateMatrixWorld(); L.target.updateMatrixWorld(); L.shadow.autoUpdate = on > 0; L.intensity = on * f * 4.2 * clamp(T / 0.2);
  }
  over() {
    const lift = this.dead === 'lift'; this.G.audio.suspend?.();
    this.G.ui.end({ time: `Recording ends ${this.stamp()}`, head: 'Subject not recovered', text: lift ? 'The light found you. Below a windowsill it passes overhead, so get flat and stay close to the wall.' : 'It found you. Break its line of sight before you hide, and hold your breath when it leans in.' });
  }

  // ---------- every frame ----------
  update(dt) {
    const { G } = this, { player: p, fx, audio, beams, world: w, ui, input } = G;
    this.clock += dt * this.rate;
    for (let i = this.queue.length; i--;) if (this.queue[i][0] <= G.t) { const [, fn] = this.queue.splice(i, 1)[0]; fn(); }
    const live = p.alive && !p.frozen;
    // use / hide / hammer
    let text = '';
    if (live && p.hidden) { text = `${key('E')}Leave &nbsp; ${key('Space')}Hold breath`; if (input.pressed.has('KeyE')) p.exitHide(); }
    else if (live) {
      G.camera.getWorldDirection(fwd); let best = null, top = 0;
      for (const u of this.usable()) { v.copy(u.pos).sub(p.eye); const d = v.length(); if (d > u.reach + (p.stance === 'prone' ? 0.5 : 0)) continue; const c = v.dot(fwd) / Math.max(d, 0.01), s = c - d * 0.04 + u.bias; if (c > (d < 0.9 ? 0.6 : 0.82) && s > top && u.text) { if (!u.free && w.blocked(p.eye.x, p.eye.y, p.eye.z, lerp(p.eye.x, u.pos.x, 0.6), lerp(p.eye.y, u.pos.y, 0.6), lerp(p.eye.z, u.pos.z, 0.6), 'sight')) continue; top = s; best = u; } }
      const near = p.hasTools && p.pos.level === 0 && Object.values(w.entries).find(e => this.loose(e) && Math.hypot(e.center.x - p.pos.x, e.center.z - p.pos.z) < 1.9);
      // Hiding comes before hammering: E always hides you. While one is in the house, or on its way in, there is no hammering from there at all.
      const hide = best?.text.startsWith('Hide ') ? best : null, coming = G.aliens.some(a => a.inside || a.active && a.state === 'breach');
      if (hide && near && input.pressed.has('KeyE')) { text = `${key('E')}${hide.text}`; hide.use(); }
      else if (near && !(hide && coming)) {
        text = `${hide ? `${key('E')}${hide.text} &nbsp; ` : ''}${key('Hold mouse')}Hammer`; this.swingT -= dt;
        if (input.mouse && this.swingT <= 0) { this.swingT = 0.5; const b = this.loose(near); p.swing(() => { const n = b.nails.find(q => q.depth < 1); if (!n) return; const r = near.hit(b); this.sound('hammer', { pos: n.pos }); if (r !== 'hit') this.sound('nail_done', { pos: n.pos }); fx.shake = Math.max(fx.shake, 0.22); this.noise(n.pos, 1); if (r === 'done' && this.sealed(near)) ui.say(`${near.def.name[0].toUpperCase() + near.def.name.slice(1)} is shut.`, 2.5); }); }
      } else if (best) { text = best.use ? `${key('E')}${best.text}` : best.text; if (best.use && input.pressed.has('KeyE')) best.use(); }
    }
    if (this.facing()) this.faceT = 0.5; else this.faceT = (this.faceT || 0) - dt;
    ui.prompt(this.faceT > 0 && !p.hidden && !text.includes('Hide ') || p.hidden && p.breathHeld && this.lean > 0.2 ? '' : text);              // the key still works; the words would sit on top of it
    const shut = Object.values(w.entries).filter(e => this.sealed(e)).length;
    ui.kit(p.hasTools && (G.phase === 'siege' || G.phase === 'final') ? `Planks <b>${p.planks}</b><br>Shut <b>${shut}</b> of ${Object.keys(w.entries).length}` : '');
    // noise you make
    this.noiseT -= dt; if (p.noise > 0.12 && this.noiseT <= 0) { this.noiseT = 0.45; this.noise(new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z), p.noise); }
    // phases
    if (live) {
      if (G.phase === 'lights' || G.phase === 'siege') this.runDread(dt); else p.interference = 0;
      if (G.phase === 'lights') this.runLights();
      else if (G.phase === 'siege') {
        this.T += dt; this.next -= dt; const k = this.T / SIEGE_SECS;
        if (this.next <= 0) { const max = k > 0.34 && this.attacks.every(q => q.stage !== 'inside' || q.a.age < 32) && this.pairs !== this.visits ? 2 : 1; if (this.attacks.length < max) { if (this.attacks.length) this.pairs = this.visits; const e = this.choose(); if (e) this.attack(e); this.next = lerp(36, 17, k) * (++this.waves % 3 ? 0.86 : 1.4) * (0.88 + Math.random() * 0.24); } else this.next = 4; }
        this.runAttacks(dt); this.save(); if (this.T >= SIEGE_SECS) this.startFinal();
      } else if (G.phase === 'final') this.runFinal(dt);
      else if (G.phase === 'dawn') this.runDawn(dt);
      if (p.exposed >= 1 && G.phase !== 'dawn') this.die('lift');
    }
    // sound beds and picture
    let threat = 0, seen = 0, chase = 0;
    for (const a of G.aliens) if (a.active) { const d = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) + (a.pos.level === p.pos.level ? 0 : 4); threat = Math.max(threat, clamp(1 - d / 7)); seen = Math.max(seen, a.seen); if (a.state === 'hunt') chase = 1; }
    this.threat = lerp(this.threat || 0, threat, 1 - Math.exp(-dt * 2)); this.rum = Math.max(G.phase === 'final' ? 0.35 : 0, (this.rum || 0) - dt * 0.4);
    const off = G.phase === 'dawn' || G.phase === 'intro', str = off ? 0 : beams.strength || 0, calm = G.settings.calm ? 0.3 : 1;
    const lull = G.phase === 'siege' && !this.attacks.length && !this.above && !this.feeling && this.next > 7 && this.T > 14, press = off ? 0 : clamp((G.phase === 'final' ? 0.8 : 0.12 + 0.38 * this.T / SIEGE_SECS) + (this.attacks.length ? 0.25 : 0) + this.threat * 0.4);
    // The crickets come back when nothing is near, and stop a few seconds before something is.
    if (G.phase !== 'intro') { if (this.lull && !lull && G.phase === 'siege' && !this.toldCrickets) { this.toldCrickets = true; ui.say('The crickets have stopped again.', 3.5); } this.lull = lull; audio.set('crickets', lull ? 0.4 : 0); }
    audio.set('sub', press); audio.set('hum', off ? 0 : clamp((lull ? 0.07 : 0.15) + str * 0.62 + (G.phase === 'final' ? 0.4 : 0))); if (G.phase !== 'intro') audio.set('wind', p.pos.level ? 0.08 : lull ? 0.36 : G.phase === 'final' ? 0.3 : 0.1); audio.set('exposure', p.exposed); audio.set('static', clamp(p.exposed * 0.7 + this.threat * 0.25));
    audio.set('heart', clamp(Math.max(0, this.threat - 0.12) * 0.9 + p.exposed * 0.6 + chase * 0.5)); audio.set('breath', clamp(0.08 + (1 - p.stamina) * 0.77 + this.threat * 0.5) * (p.breathHeld ? 0 : 1)); audio.set('tension', clamp(this.threat * 0.7 + seen * 0.6 + (G.phase === 'siege' ? 0.05 : 0))); audio.set('chase', chase); audio.set('rumble', this.rum); audio.set('clock_tick', off || p.pos.level || this.clockDead ? 0 : 0.5);
    if (this.dead === 'grab') this.held(dt);
    fx.exposure = p.exposed; fx.glitch = Math.min(calm, clamp(Math.max(fx.glitch - dt * 1.2, p.exposed * 0.8, this.threat ** 2 * 0.45, chase * 0.3)));
    fx.static = this.cut ? 1 : clamp(p.exposed ** 2 * 0.5 + this.threat ** 3 * 0.25) * calm; if (this.dead === 'grab' && !this.cut) { fx.glitch = Math.min(fx.glitch, 0.12); fx.static = Math.min(fx.static, 0.06); }
    this.leanIn(dt); fx.dread = this.threat; fx.breath = p.breathHeld ? 1 - p.lung : 0;
    fx.shake = Math.max(0, fx.shake - dt * 1.6); fx.white = this.dead === 'lift' ? Math.min(1, fx.white + dt * 0.26) : Math.max(0, fx.white - dt * 0.6);
    if (G.phase !== 'intro') fx.fade = this.fadeTo ? Math.min(1, fx.fade + dt * 0.4) : Math.max(0, fx.fade - dt * 0.7); else fx.fade = clamp(1 - (this.introT = (this.introT || 0) + dt) / 4.5 + 0.35);
  }
}
