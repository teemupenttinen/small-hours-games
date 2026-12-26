// A whole night, played by somebody who is not there: LOGIC=1 node night.mjs <fear> [second] [cp] [style]
// From the start (cp - or left out) or from a checkpoint (floor, s1, s2, s3, exit) to the end card, through G.input only: keys, looking about, E. It finds its way with world.path and through the doors.
// style  keeps: keeps the rule of whatever is there (RULE and FACE below say how). breaks: does the opposite, until it has been caught BREAK times (3), then keeps it so that the night can end.
// More, from the environment: SEED=<n> the same dice again. HASTE=1 never stops to look about. SECS=<n> game time at most (2400). REAL=<n> seconds of real time at most (100). TWICE=1 a second night after the first one is won. LOG=0 without the director's log. PRE, POST: js for the page, before and after.
// The last line of what it prints is RESULT and one line of JSON, for whoever runs many of these.
import { open } from './lib.mjs';
const [fear = 'dark', second = '', cp = '', style = 'keeps'] = process.argv.slice(2).map(a => (a === '-' ? '' : a)), E = process.env, t0 = Date.now(), real = (+E.REAL || 100) * 1000;
const o = await open(`mode=office&fear=${fear}${second ? '&second=' + second : ''}${cp && cp !== 'start' ? '&cp=' + cp : ''}`, { secs: 190 });

function player({ style, seed, haste, breaks, twice }) {
  if (seed) { let s = seed >>> 0; Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const DT = 1 / 30, P = G.world.plan, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + Math.random() * (b - a), lerp = (a, b, k) => a + (b - a) * k, D = () => G.director, p = () => G.player, W = () => G.world, far = q => Math.hypot(q.x - p().pos.x, q.z - p().pos.z), $ = id => document.getElementById(id);
  const B = { style, over: false, why: '', t: 0, phases: {}, hunted: 0, hunts: 0, deaths: [], log: [], gap: 0, gapAt: 0, stuck: [], cards: [], nights: 0, asked: 0, hurts: 0, bad: [] };
  // ---------- hands and eyes ----------
  const press = c => { G.input.pressed.add(c); }, hold = (c, on) => (on ? G.input.keys.add(c) : G.input.keys.delete(c));
  const turnTo = (yaw, pitch, rate = 4) => { const a = clamp(wrap(yaw - p().yaw), -rate * DT, rate * DT), b = clamp(pitch - p().pitch, -rate * DT, rate * DT); G.input.dx = -a / 0.0021; G.input.dy = -b / 0.0019; return Math.abs(wrap(yaw - p().yaw)) + Math.abs(pitch - p().pitch); };
  const lookAt = (q, rate) => { const e = p().eye, dx = q.x - e.x, dz = q.z - e.z; return turnTo(Math.atan2(-dx, -dz), clamp(Math.atan2((q.y ?? 1.35) - e.y, Math.hypot(dx, dz)), -1.2, 1.2), rate); };
  const stance = s => { if (p().stance === s || (B.poseT || 0) > B.t) return; B.poseT = B.t + 0.35; press(s === 'prone' || p().stance === 'prone' ? 'KeyX' : 'KeyC'); };
  // one step towards a world direction, whichever way the eyes are
  const walk = (dx, dz, { run = false } = {}) => { const a = wrap(Math.atan2(-dx, -dz) - p().yaw), k = Math.round(a / (Math.PI / 4)); hold('KeyW', Math.abs(k) < 2); hold('KeyS', Math.abs(k) > 2); hold('KeyA', k > 0 && k < 4); hold('KeyD', k < 0 && k > -4); hold('ShiftLeft', run && Math.abs(k) < 2); };
  const halt = () => { for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft']) hold(c, false); };

  // ---------- finding the way: the free floor by world.path, shut doors by the plan ----------
  const gates = P.WALLS.flatMap(w => w.open.filter(g => g.kind === 'gap' || g.kind === 'door').map(g => { const m = (g.u0 + g.u1) / 2, X = w.axis === 'x', side = s => (X ? { x: m, z: w.at + s * 0.75 } : { x: w.at + s * 0.75, z: m }), a = side(-1), b = side(1); return { id: g.id, x: X ? m : w.at, z: X ? w.at : m, a, b, ra: P.roomAt(a.x, a.z)?.id, rb: P.roomAt(b.x, b.z)?.id }; })).filter(g => g.ra && g.rb);
  const long = r => { let s = 0; for (let i = 1; i < r.length; i++) s += Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z); return s; };
  const canPass = (g, from) => { const d = g.id && W().doors[g.id]; return !d || !d.hidden && (!d.locked || d.k > 0.5 || g.id === 'server' && from === 'server' && D().returned >= 2); };
  // the first shut door on the way there, by rooms
  const doorTo = to => { const s = P.roomAt(p().pos.x, p().pos.z)?.id, e = P.roomAt(to.x, to.z)?.id, best = {}, open = [{ d: 0, r: s, x: p().pos.x, z: p().pos.z, first: null }]; while (open.length) { open.sort((a, b) => a.d - b.d); const n = open.shift(); if (n.r === e) return n.first; if (best[n.r]) continue; best[n.r] = 1; for (const g of gates) { const other = g.ra === n.r ? g.rb : g.rb === n.r ? g.ra : null; if (!other || best[other] || !canPass(g, n.r)) continue; const shut = g.id && W().doors[g.id].k < 0.5; open.push({ d: n.d + Math.hypot(g.x - n.x, g.z - n.z), r: other, x: g.x, z: g.z, first: n.first || (shut ? { g, near: g.ra === n.r ? g.a : g.b } : null) }); } } return null; };
  const N = { way: null, i: 0, t: 0, to: null };
  // walks to a place. true when there. o: { near, run, look }
  const goTo = (to, o = {}) => {
    const me = p().pos, near = o.near ?? 0.3; if (Math.hypot(to.x - me.x, to.z - me.z) < near) { halt(); return true; }
    if (!N.to || Math.hypot(N.to.x - to.x, N.to.z - to.z) > 0.3 || B.t > N.t) { N.to = { x: to.x, z: to.z }; N.t = B.t + 0.6; N.i = 1; N.door = null; N.way = W().path(me.x, me.z, to.x, to.z); if (!N.way) { N.door = doorTo(to); if (N.door) N.way = W().path(me.x, me.z, N.door.near.x, N.door.near.z); } }
    if (N.door) { const d = W().doors[N.door.g.id]; if (Math.hypot(N.door.near.x - me.x, N.door.near.z - me.z) < 0.55) { halt(); if (lookAt({ x: d.x, y: 1.1, z: d.z }) < 0.3 && d.k < 0.01 && !d.goal && D().prompt === 'Open') press('KeyE'); if (d.goal) N.t = Math.min(N.t, B.t + 0.1); return false; } }
    const L = N.way; if (!L) { halt(); B.lost = (B.lost || 0) + DT; return false; } B.lost = 0; while (N.i < L.length - 1 && Math.hypot(L[N.i].x - me.x, L[N.i].z - me.z) < 0.28) N.i++; let q = L[Math.min(N.i, L.length - 1)]; if (N.i >= L.length - 1 && !N.door && Math.hypot(q.x - me.x, q.z - me.z) < 0.25) { q = to; if (Math.hypot(to.x - me.x, to.z - me.z) < near + 0.35) { halt(); return true; } }
    if (o.look) lookAt(o.look, 4); else { lookAt({ x: q.x, y: p().eye.y - 0.12, z: q.z }, o.run ? 6 : 4); if (Math.abs(wrap(Math.atan2(-(q.x - me.x), -(q.z - me.z)) - p().yaw)) > 0.9) { halt(); return false; } } walk(q.x - me.x, q.z - me.z, o); return false;
  };
  // a place to stand from which a thing can be reached and seen
  const reach = (q, r = 1.45) => { const k = [q.x, q.z].join(); if (B.rk === k && B.rt > B.t) return B.r; B.rk = k; B.rt = B.t + 3; let best = null, bs = 1e9; const room = P.roomAt(q.room ? q.room.x : q.x, q.room ? q.room.z : q.z)?.id; for (let R = 0.55; R <= r; R += 0.2) for (let i = 0; i < 24; i++) { const x = q.x + Math.sin(i / 24 * 6.283) * R, z = q.z + Math.cos(i / 24 * 6.283) * R; if (P.roomAt(x, z)?.id !== room || !W().canStand(x, z) || R > 0.6 && W().blocked(x, 1.4, z, lerp(x, q.x, 1 - 0.5 / R), 1.4, lerp(z, q.z, 1 - 0.5 / R), 'sight')) continue; const s = Math.hypot(x - p().pos.x, z - p().pos.z) + Math.abs(R - 0.9) * 2; if (s < bs) { bs = s; best = { x, z }; } } return B.r = best; };
  const use = (q, words) => { const s = reach(q); if (!s) { B.lost = (B.lost || 0) + DT; return halt(); } if (words.includes(D().prompt) && far(q) < 1.8) { halt(); press('KeyE'); return; } if (far(s) < 0.45 || goTo(s, { near: 0.35 })) { halt(); H.o.floor = false; lookAt(q); } };

  // ---------- the rules. What somebody does who keeps (or breaks) the rule of this fear, while it is about ----------
  // Each gets (G, fear, H). It returns true when it has said what to do in this frame, and nothing to go on with the errand; H.o then says how: { run, floor (eyes down) }.
  // H: goTo(place, { near, run, look }), lookAt(place), walk(dx, dz), halt(), hold(key, on), press(key), stance(name), far(place), wander(r) (up and down here), back(place, stop) (steps back from it, eyes on it), cover(place) (a spot it cannot see), waiting (nothing to do but wait), B.t (time)
  const near = (f, d) => f.distance() < d, shown = f => f.group.visible && f.pos && Number.isFinite(f.pos.x);
  const RULE = {
    dark: { keeps: (G, f, H) => { if (!f.hunting && !(f.m > 0.6)) { H.B.flee = null; return; } if (f.lit && f.m > 0.08 && (f.here?.left ?? 9) > 3) { H.halt(); H.lookAt({ x: p().pos.x + Math.sin(H.B.t * 0.7) * 3, y: 1.3, z: p().pos.z + Math.cos(H.B.t * 0.7) * 3 }, 2); H.B.flee = null; return true; }
      if (f.m > 0.42 || H.B.flee) { if (!H.B.flee?.on || H.B.flee.dying) { let b = null, bd = 1e9; for (const i of f.isles || []) if (i.on && !i.dying && i.left > 2) { const r = W().path(p().pos.x, p().pos.z, i.x, i.z), d = r ? long(r) : 99; if (d < bd) { bd = d; b = i; } } H.B.flee = b; } if (!H.B.flee) return; H.goTo(H.B.flee, { near: 0.5, run: f.m > 0.6 }); return true; } },
      breaks: (G, f, H) => { if (!f.hunting || f.lit) return; H.halt(); return true; } },
    small: { keeps: (G, f, H) => { if (f.state === 'hunt' && H.waiting) { H.wander(1.6); return true; } }, breaks: (G, f, H) => { if (f.state === 'hunt') { H.halt(); return true; } } },
    deep: { keeps: (G, f, H) => { const on = f.mode !== 'away' && f.mode !== 'leave' && (f.state === 'hunt' || f.guest); H.stance(on ? 'crouch' : 'stand'); if (on && ['turn', 'feel', 'charge'].includes(f.mode)) { H.halt(); H.lookAt({ x: f.pos.x, y: 0.1, z: f.pos.z }, 2); return true; } }, breaks: (G, f, H) => { H.o.run = true; if (f.state === 'hunt' && f.mode === 'feel') { H.wander(1.5); return true; } } },
    tight: { keeps: (G, f, H) => { H.hold('Space', !!f.loose && f.br?.p === 'in' && f.br.t > 0.25); }, breaks: () => {} },
    hound: { keeps: (G, f, H) => { if (f.state === 'hunt' && shown(f) && near(f, 5) && f.seen(f.pos.x, 0.8, f.pos.z)) { H.back(f.pos, 0.8); return true; } }, breaks: (G, f, H) => { H.o.run = true; } },
    party: { keeps: (G, f, H) => { if (f.tape && (f.state === 'hunt' || f.guest) && !f.tape.on) { H.halt(); return true; } }, breaks: (G, f, H) => { if (f.state === 'hunt' && H.waiting) { H.wander(1.5); return true; } } },
    doctor: { keeps: (G, f, H) => { if ((f.state === 'hunt' || f.guest) && shown(f) && near(f, 9) && !W().blocked(f.pos.x, 1.5, f.pos.z, p().eye.x, p().eye.y, p().eye.z, 'sight')) { const c = H.cover(f.pos); H.stance('crouch'); if (c) H.goTo(c, { near: 0.35 }); else H.halt(); return true; } if (f.state !== 'hunt') H.stance('stand'); }, breaks: (G, f, H) => { if (f.state === 'hunt' && shown(f) && !near(f, 1.2)) { H.goTo(f.pos, { near: 1 }); return true; } } },
    eyes: { keeps: (G, f, H) => { if (f.state === 'hunt' || f.level > 1 || f.guest) H.o.floor = true; }, breaks: (G, f, H) => { if (f.state === 'hunt' && shown(f)) { H.halt(); H.lookAt(f.head); return true; } } },
    fake: { keeps: () => {}, breaks: (G, f, H) => { if (f.state === 'hunt' && shown(f)) { H.goTo(f.pos, { near: 0.5 }); if (G.director.prompt) H.press('KeyE'); return true; } } },
    call: { keeps: (G, f, H) => { if (f.state === 'hunt' && shown(f) && near(f, 3.2)) { H.back(f.pos, 3.2); return true; } }, breaks: (G, f, H) => { if (f.state === 'hunt' && shown(f)) { H.goTo(f.pos, { near: 0.4 }); return true; } } },      // the doorway that calls is where its voice is: stand off until it gives up
    fall: { keeps: () => {}, breaks: (G, f, H) => { if (f.state === 'hunt' && shown(f)) { H.goTo(f.pos, { near: 0.3 }); return true; } } },
  };
  // The last corridor. keeps: does what the sign beside the door says. breaks: goes on as all night. Without an entry, and when nothing has come of it for 70 seconds: walk to the end
  const on = (H, x = 41.6, o) => H.walkEast(x, o);
  const FACE = {
    dark: { keeps: (G, f, H) => { if (p().torchOn && !(f.F?.scare > 0)) H.press('KeyF'); on(H); }, breaks: (G, f, H) => { if (!p().torchOn && f.faced < 1) H.press('KeyF'); on(H, 31); } },
    small: { keeps: (G, f, H) => { p().pos.x < 30.9 && f.faced < 0.05 ? on(H, 31) : H.halt(); H.lookAt({ x: p().pos.x + 5, y: 1.3, z: 16.1 }, 3); }, breaks: (G, f, H) => on(H) },
    deep: { keeps: (G, f, H) => { if (p().pos.x < 28.8) return on(H, 30); H.B.dive = f.under ? p().lung > 0.16 && H.B.dive !== false : p().lung > 0.95 ? true : false; if (!(f.water?.at(p().pos.x) > 0.95)) { H.stance('stand'); H.hold('Space', false); return on(H, 40.6); } H.stance(H.B.dive ? 'crouch' : 'stand'); H.hold('Space', !!H.B.dive); if (H.B.dive || p().pos.x < 33) on(H, 40.6); else H.halt(); }, breaks: (G, f, H) => { H.stance('stand'); on(H, 37); } },
    tight: { keeps: (G, f, H) => { H.hold('Space', false); if (p().pos.x < 36) on(H, 36.2); else H.halt(); H.lookAt({ x: p().pos.x + 4, y: 0.4, z: 16.1 }, 3); }, breaks: (G, f, H) => { p().pos.x < 36 ? on(H, 36.2) : H.halt(); H.hold('Space', p().pos.x > 32); } },
    hound: { keeps: (G, f, H) => on(H), breaks: (G, f, H) => on(H, 41.6, { run: true }) },
    doctor: { keeps: (G, f, H) => { p().pos.x < 31 ? on(H, 31.2) : (H.halt(), H.stance('crouch')); }, breaks: (G, f, H) => on(H, 41.6, { run: true }) },
    eyes: { keeps: (G, f, H) => { if (shown(f) && f.pos.x > 26 && far(f.pos) < 8) { H.halt(); H.lookAt(f.head); } else on(H); }, breaks: (G, f, H) => { on(H); H.lookAt({ x: p().pos.x + 1, y: 0, z: 16.1 }); } },
    fake: { keeps: (G, f, H) => { if (shown(f) && f.pos.x > 26 && far(f.pos) < 1.4) { H.halt(); H.lookAt({ x: f.pos.x, y: 1.2, z: f.pos.z }); if (Math.floor(H.B.t * 2) % 2) H.press('KeyE'); } else on(H); }, breaks: (G, f, H) => on(H) },
    call: { keeps: (G, f, H) => { if (G.director.prompt && Math.floor(H.B.t * 2) % 2) H.press('KeyE'); on(H); }, breaks: (G, f, H) => on(H, 41.6, { run: true }) },
  };

  // ---------- what there is to do ----------
  const H = { B, lookAt, walk, halt, hold, press, stance, far, goTo, o: {}, waiting: false,
    back: (q, stop = 1) => { const me = p().pos, l = Math.hypot(me.x - q.x, me.z - q.z) || 1; lookAt({ x: q.x, y: 1, z: q.z }); if (l < stop + 4 && W().canStand(me.x + (me.x - q.x) / l, me.z + (me.z - q.z) / l)) walk(me.x - q.x, me.z - q.z); else halt(); },
    wander: r => { const w = B.wan; if (!w || B.t > w.t || far(w) < 0.4) { const s = W().standNear(p().pos.x, p().pos.z) || p().pos; for (let i = 0; i < 20; i++) { const a = rnd(0, 6.283), d = rnd(r, r + 1.2), x = p().pos.x + Math.sin(a) * d, z = p().pos.z + Math.cos(a) * d; if (W().canStand(x, z) && W().clear(s, { x, z })) { B.wan = { x, z, t: B.t + 3 }; break; } } } if (B.wan) goTo(B.wan, { near: 0.3 }); },
    cover: q => { if (B.cov && B.cov.t > B.t) return B.cov.c; let best = null, bs = 1e9; for (let i = 0; i < 60; i++) { const x = p().pos.x + rnd(-6, 6), z = p().pos.z + rnd(-6, 6); if (!W().canStand(x, z) || !W().blocked(q.x, 1.5, q.z, x, 0.8, z, 'sight')) continue; const s = Math.hypot(x - p().pos.x, z - p().pos.z) - 0.4 * Math.hypot(x - q.x, z - q.z); if (s < bs) { bs = s; best = { x, z }; } } B.cov = { t: B.t + 1.5, c: best }; return best; },
    walkEast: (x, o = {}) => { const me = p().pos; if (me.x > x) return halt(); lookAt({ x: me.x + 4, y: p().eye.y - 0.1, z: 16.1 }, 3); if (Math.abs(wrap(p().yaw + Math.PI / 2)) < 0.8) walk(1, clamp((16.1 - me.z) * 1.5, -1, 1) * 0.4, o); else halt(); } };
  // people look round: when they come into a room, and now and then
  const about = () => {
    if (haste) return false; const r = P.roomAt(p().pos.x, p().pos.z)?.id; if (r !== B.room) { B.room = r; if (!B.been?.has(r)) { (B.been ||= new Set()).add(r); B.gaze = { t: 0, d: rnd(2.5, 4.5), y: p().yaw }; } } if (!B.gaze && B.t > (B.nextLook ||= B.t + 9)) { B.gaze = { t: 0, d: rnd(1.4, 3), y: p().yaw }; B.nextLook = B.t + rnd(9, 16); }
    const g = B.gaze; if (!g) return false; g.t += DT; if (g.t > g.d) { B.gaze = null; return false; } halt(); turnTo(g.y + Math.sin(g.t / g.d * 6.283) * 1.5, Math.sin(g.t * 1.3) * 0.12, 3); return true; };
  // read what hangs there, once each time it has changed. 25 seconds are enough for it
  const read = (q, key) => { if (haste || !q?.m.visible || !q.say || B[key] === q.say) return false; const k = key + q.say, T = B.readT ||= {}; if ((T[k] = (T[k] || 0) + DT) > 25) return false; if (q.look > 0.35) { halt(); lookAt(q.at); if ((B.readFor = (B.readFor || 0) + DT) > 3.5) { B[key] = q.say; B.readFor = 0; } return true; } const s = { x: q.at.x + q.out.x * 1.15, z: q.at.z + q.out.z * 1.15 }; if (far(s) < 0.6 || goTo(s, { near: 0.5 })) { halt(); lookAt(q.at); } return true; };
  const inLift = go => { const me = p().pos, z = go ? 19.95 : 17.6; if (go ? me.z > 19.6 : me.z < 17.9) return halt(); if (go && me.z < 18.4 && Math.abs(me.x - 21.15) > 0.2) return goTo({ x: 21.15, z: 18.1 }, { near: 0.12 }); lookAt({ x: 21.15, y: 1.35, z: z + (go ? 3 : -3) }); if (Math.abs(wrap(p().yaw - (go ? Math.PI : 0))) < 0.6) walk((21.15 - me.x) * 2, go ? 1 : -1); else halt(); };
  const errand = () => {
    const d = D(), n = d.returned; if (d.ride?.s === 'back') return inLift(false);
    if (d.step === 'home') { if (d.ride?.s === 'called') return goTo({ x: 21.15, z: 18.1 }, { near: 0.4 }) && lookAt({ x: 21.15, y: 1.3, z: 19.2 }); if (d.ride?.s === 'open') return inLift(true); if (d.ride) { halt(); return lookAt({ x: 21.15, y: 1.35, z: 18 }, 2); } return use({ x: 22.35, y: 1.2, z: 18.95 }, ['Call the lift']); }
    if (d.step === 'fetch') { if (n === 0 && read(d.notice, 'r1')) return; if (n > 0 && d.here('hr', 'passage') && read(d.tally, 'r2')) return; if (n === 1 && !d.slipRead) return use(d.slip.at, ['Read the slip']); if (n === 2 && !d.haveKey) return use({ x: 4.7, y: 1.42, z: 13.55, room: { x: 4.7, z: 14.5 } }, ['Take the key']); const it = W().items[['plate', 'file', 'card'][n]]; return use(it.pos, [it.take]); }
    if (d.step === 'return') { const h = W().doors.hr; if (h.locked && h.k < 0.5) return goTo({ x: 20.05, z: 6 }, { near: 0.45 }) && lookAt({ x: h.x, y: 1.2, z: h.z }); return use(W().tray.pos, ['Give it back']); }
    if (d.step === 'leave') { if (W().lastDoor.k < 0.5) return goTo({ x: 24.5, z: 16.1 }); if (far(d.sign.at) < 5 && p().pos.x < 26 && read(d.sign, 'r3')) return; return p().pos.x > 25 && Math.abs(p().pos.z - 16.1) < 0.6 ? H.walkEast(28) : goTo({ x: 25.4, z: 16.1 }, { near: 0.3 }); }
    if (d.step === 'go') { hold('Space', false); stance('stand'); return H.walkEast(42); }
    halt();
  };
  // the answers of somebody who is afraid of just this
  const interview = () => { const I = G.interview; if (I.mode !== 'ask' || !I.open || I.T < (haste ? 0.6 : 4.5)) return; const f = D().want || 'dark', w = a => (I.q.refuse ? (a[1] === f ? 9 : 0) : a[1][f] || 0); let k = 0; I.options.forEach((a, i) => { if (w(a) > w(I.options[k])) k = i; }); press('Digit' + (k + 1)); B.asked++; };
  const night = () => {
    const d = D(), f = d.fear, s = d.second, st = B.deaths.length >= breaks && B.style === 'breaks' ? 'keeps' : B.style; H.o = {}; if (B.was !== d) { B.was = d; for (const k of ['flee', 'wan', 'cov', 'r', 'rk', 'gaze', 'r1', 'r2', 'r3', 'readT', 'dive']) B[k] = null; N.to = null; G.input.keys.clear(); }
    if (p().frozen || d.dead) return halt();
    if (d.step === 'face') { if (!f.facing) { B.faceT = B.faceK = 0; return halt(); } const F = FACE[f.name] || {}, go = F[st] || F.keeps || (() => on(H)); B.faceT += DT; if (f.faced > B.faceK + 0.02) { B.faceK = f.faced; B.faceT = 0; } return B.faceT > 70 ? on(H) : go(G, f, H); }
    const hunted = f?.active && f.state === 'hunt'; H.waiting = d.step === 'wait' || d.step === 'return' && W().doors.hr.locked || d.step === 'leave' && W().lastDoor.k < 0.5;
    if (d.step !== 'go') { B.ruleT = hunted ? (B.ruleT || 0) + DT : 0; if (f?.active && !(st === 'breaks' && B.ruleT > 25) && RULE[f.name]?.[st]?.(G, f, H)) return; if (s?.active && s.guest && RULE[s.name]?.[st]?.(G, s, H)) return; }
    if (hunted) B.gaze = null; else if (f?.name !== 'small' && d.step !== 'go' && !d.ride && about()) return; errand();
    if (H.o.run && G.input.keys.has('KeyW')) hold('ShiftLeft', true); if (H.o.floor && !D().prompt) G.input.dy = clamp((p().pitch + 0.9) / 0.0019, -60, 60);
  };
  // ---------- one frame ----------
  const finish = why => { B.over = true; B.why = why; };
  const card = () => { const d = D(), c = { at: +B.t.toFixed(1), win: d.won, head: $('ehead').textContent, time: $('etime').textContent, text: $('etext').textContent }; B.cards.push(c); if (!d.won) { B.deaths.push([+B.t.toFixed(1), d.log.at(-1)?.[1], c.head, d.checkpoint?.id || d.checkpoint]); if (B.deaths.length > 12) return finish('caught too often'); } else { B.nights++; if (B.nights > (twice ? 1 : 0)) return finish('end card'); } B.onCard?.(c); $('again').click(); };
  B.frame = () => {
    const d = D(); B.t += DT; if (!$('end').hidden) return card(); if (B.each?.() === false) return;
    if (G.phase === 'interview') interview(); else if (G.phase !== 'out' && G.phase !== 'menu') night(); G.step(DT);
    const k = G.phase, f = d.fear; B.phases[k] = (B.phases[k] || 0) + DT; const h = f?.active && f.state === 'hunt'; if (h) B.hunted += DT; if (h && !B.wasH) B.hunts++; B.wasH = h;
    if (d.log !== B.lg) { B.lg = d.log; B.ln = 0; } if (d.log.length > B.ln) { for (const e of d.log.slice(B.ln)) { B.log.push([+B.t.toFixed(1), e[1]]); if (e[1].startsWith('given away')) B.hurts++; } B.ln = d.log.length; B.gapT = B.t; } else if (['interview', 'out', 'menu'].includes(k)) B.gapT = B.t; else if (B.t - (B.gapT ?? B.t) > B.gap) { B.gap = B.t - B.gapT; B.gapAt = B.gapT; }
    const q = p().pos; if (![q.x, q.z, p().yaw, G.fx.fade, f?.pos?.x ?? 0].every(Number.isFinite) && !B.nan) { B.nan = 1; B.bad.push('NaN at ' + B.t.toFixed(1)); }
    // standing in one place for long, with something to do
    if (!B.st || Math.hypot(B.st.x - q.x, B.st.z - q.z) > 0.8 || k !== B.st.p || d.step !== B.st.s) B.st = { x: q.x, z: q.z, t: B.t, p: k, s: d.step }; else if (B.t - B.st.t > (k === 'interview' ? 200 : k === 'exit' ? 90 : 45) && k !== 'out') { B.stuck.push([k, d.step, +q.x.toFixed(1), +q.z.toFixed(1), d.prompt, +B.t.toFixed(0), h ? 'hunted' : '', B.lost > 1 ? 'no way' : '']); B.st = null; if (B.stuck.length > 8) finish('stuck'); }
  };
  B.run = (secs, ms) => { const a = performance.now(); for (let i = 0; i < secs * 30 && !B.over; i++) { B.frame(); if (performance.now() - a > ms) break; } return { t: B.t, over: B.over }; };
  B.sum = () => ({ why: B.why, secs: Math.round(B.t), night: D().won ? Math.round(D().length) : null, phases: Object.fromEntries(Object.entries(B.phases).map(([k, v]) => [k, Math.round(v)])), hunted: Math.round(B.hunted), hunts: B.hunts, deaths: B.deaths, givenAway: B.hurts, quiet: [Math.round(B.gap), Math.round(B.gapAt)], stuck: B.stuck, bad: B.bad, cards: B.cards, asked: B.asked, at: [G.phase, D().step, +p().pos.x.toFixed(1), +p().pos.z.toFixed(1)], main: D().fear?.name, second: D().second?.name });
  window.B = B; $('play').click(); G.manual = true;
}
let R, err = null; try {
  await o.page.evaluate(player, { style, seed: +E.SEED || 0, haste: !!E.HASTE, breaks: +(E.BREAK || 3), twice: !!E.TWICE }); if (E.PRE) await o.page.evaluate(E.PRE);
  const most = +E.SECS || 2400; for (;;) { const r = await o.page.evaluate(() => B.run(120, 6000)); if (r.over) break; const w = r.t > most ? 'game time is up' : Date.now() - t0 > real ? 'real time is up' : ''; if (w) { await o.page.evaluate(w => { B.why = w; }, w); break; } }
} catch (e) { err = String(e.message || e).slice(0, 900); }
try { R = await o.page.evaluate(() => B.sum()); if (E.LOG !== '0') console.log((await o.page.evaluate(() => B.log)).map(l => l.join(' ')).join('\n')); if (E.POST) console.log('POST', JSON.stringify(await o.page.evaluate(E.POST))); } catch (e) { err ||= String(e.message); }
if (R) { const m = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`; console.log(`\n${fear}${second ? ' + ' + second : ''} (${R.main} + ${R.second}), ${cp || 'start'}, ${style}: ${R.why} after ${m(R.secs)}${R.night ? `, length on the card ${m(R.night)}` : ''}`); console.log('  phases    ' + Object.entries(R.phases).map(([k, v]) => `${k} ${m(v)}`).join('  ')); console.log(`  hunted    ${m(R.hunted)} in ${R.hunts} hunts, given away ${R.givenAway} times`); console.log(`  deaths    ${R.deaths.length}` + R.deaths.map(d => `\n            ${d.join(' | ')}`).join('')); console.log(`  no event  ${R.quiet[0]} s at most, from ${R.quiet[1]}`); if (R.stuck.length) console.log('  STUCK     ' + R.stuck.map(s => s.join(' ')).join('\n            ')); if (R.bad.length) console.log('  BAD       ' + R.bad.join(', ')); if (R.why !== 'end card') console.log('  stopped at ' + R.at.join(' ')); }
const errs = o.logs.filter(l => !/404|WebGL|GPU stall|AudioContext/.test(l)); if (err) errs.unshift(err); console.log(`  errors    ${errs.length}${errs.slice(0, 6).map(l => '\n            ' + l.slice(0, 600)).join('')}\n  real time ${Math.round((Date.now() - t0) / 1000)} s`); console.log('RESULT ' + JSON.stringify({ fear, second, cp, style, ...R, cards: R?.cards.length, errors: errs.length })); await o.close(); process.exit(0);
