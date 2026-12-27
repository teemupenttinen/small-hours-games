// Boot, input, HUD and the frame loop. The night itself is run by director.js.
import * as THREE from 'three';
import { loadAssets, World } from './world.js';
import { Pipeline } from './render.js';
import { Audio3 } from './audio.js';
import { Player } from './player.js';
import { Beams } from './beams.js';
import { GI, means } from './gi.js';
import { Alien } from './alien.js';
import { Director } from './director.js';
import { Pad } from './pad.js';

const $ = id => document.getElementById(id);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('vh.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('vh.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

export const G = window.G = {
  t: 0, dt: 0, phase: 'menu', audio: new Audio3(),
  input: { keys: new Set(), pressed: new Set(), dx: 0, dy: 0, mouse: false },
  settings: { vol: store.get('vol', 0.8), sens: store.get('sens', 1), quality: store.get('quality', 'high'), calm: store.get('calm', matchMedia('(prefers-reduced-motion: reduce)').matches), rumble: store.get('rumble', true), invert: store.get('invert', false) },
};

// ---------- HUD ----------
const last = {};
const put = (id, html) => { if (last[id] !== html) { last[id] = html; $(id).innerHTML = G.pad ? G.pad.label(html) : html; } };
G.relabel = () => { for (const id of ['goal', 'act', 'cap', 'kit']) if (last[id]) $(id).innerHTML = G.pad.label(last[id]); };
let capUntil = 0;
G.ui = {
  goal(text, hint = '') {
    const was = last.goal, e = $('goal'); put('goal', text + (hint ? `<small>${hint}</small>` : '')); e.style.opacity = 1;
    if (G.mode === 'office' && text && last.goal !== was) e.animate(G.settings.calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(1.18)', transformOrigin: '0 0' }, { opacity: 1, transform: 'scale(1.18)', transformOrigin: '0 0', offset: 0.2 }, { opacity: 1, transform: 'scale(1.18)', transformOrigin: '0 0', offset: 0.7 }, { opacity: 1, transform: 'none', transformOrigin: '0 0' }], { duration: G.settings.calm ? 600 : 2200, easing: 'ease-out' });      // a new one is larger for a moment, so that it is seen
  },
  say(text, secs = 3.5, sound = false) { put('cap', text); $('cap').className = sound ? 'sound' : ''; $('cap').style.opacity = 1; capUntil = G.t + secs; },
  prompt(text) { put('act', text); },
  kit(text) { put('kit', text); },
  end({ time, head, text, win, next }) {
    $('etime').textContent = time; $('ehead').textContent = head; $('etext').textContent = text;
    $('again').textContent = next ? 'Go to bed' : win ? 'Play again' : 'Try again'; $('tomenu').hidden = !!win && !next; $('tomenu').textContent = next ? 'Walk again' : 'Start over'; G.next = next;
    if (win) $('still').style.backgroundImage = '';
    $('end').hidden = false; $('hud').hidden = true; release(); setTimeout(() => $('again').focus(), 50);
  },
};
G.hud = () => drawHud();      // for recordings made in even steps
function drawHud() {
  const s = Math.floor(G.director.clock), p = n => String(n).padStart(2, '0');
  G.pipe.stamp(`${G.director.date || '2026-08-29'} ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`, 'BODY 4  X6039A12F', G.t % 1.6 < 1, G.settings.calm);   // the camera writes its text into the video itself
  if (G.t > capUntil) $('cap').style.opacity = 0;
  const pl = G.player, l = $('lung');
  l.style.opacity = pl.breathHeld || (pl.hidden && pl.lung < 0.98) ? 0.9 : 0; l.firstElementChild.style.width = `${Math.max(0, pl.lung) * 100}%`;
}

// ---------- input ----------
const canvas = $('view'), input = G.input;
let playing = false, locked = false, loose = false;
const clearKeys = () => { input.keys.clear(); input.pressed.clear(); input.mouse = false; };
addEventListener('keydown', e => {
  if (e.code === 'Escape' && playing && loose) return pause();
  if (!playing) return;
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (!e.repeat) input.pressed.add(e.code); input.keys.add(e.code);
});
addEventListener('keyup', e => input.keys.delete(e.code));
addEventListener('blur', clearKeys);
addEventListener('mousemove', e => { if (playing && (locked || loose && !G.pad.active)) { const k = G.settings.sens; input.dx += Math.max(-250, Math.min(250, e.movementX)) * k; input.dy += Math.max(-250, Math.min(250, e.movementY)) * k; } });
addEventListener('mousedown', e => { if (playing && e.button === 0) { if (loose) canvas.requestPointerLock()?.catch?.(() => {});   // refused earlier (browsers do so just after Esc): try again
    input.mouse = true; input.pressed.add('Mouse'); } });
addEventListener('mouseup', () => { input.mouse = false; });
addEventListener('contextmenu', e => playing && e.preventDefault());
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; if (locked) loose = false; else if (was && playing && !loose) pause(); });
async function grab() {
  loose = false;
  try { await canvas.requestPointerLock(); } catch { loose = true; }               // some frames refuse pointer lock: plain mouse movement then
  setTimeout(() => { if (playing && document.pointerLockElement !== canvas) loose = true; }, 600);
}
function release() { playing = false; G.pad?.let(); locked = false; clearKeys(); document.exitPointerLock?.(); }
function pause() {
  release(); $('menu').hidden = false; $('hud').hidden = true; $('play').textContent = 'Continue'; $('restart').hidden = false; $('how').open = true; G.audio.suspend();
}
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) pause(); });

// ---------- building a run ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
G.renderer = renderer;
let assets;
// Three games on one engine. The code and files of the second and third are fetched only when somebody chooses them.
const MODES = {
  house: { World, Beams, Director, hunters: scene => [new Alien(scene, assets, 0), new Alien(scene, assets, 1)], title: 'Visiting Hours', go: 'Wake up', air: 0.00001, start: 'start',
    text: "It's ten past three in the morning, in an old log house deep in the Finnish forest. The power is out, and something bright is moving between the trees. The police told you to keep the camera running. Last until dawn." },
  woods: { title: 'The Way Home', go: 'Start walking', air: 0.0003, start: 'start',
    text: 'The night before. Your car has died on a forest road, and home is half an hour away on foot. There is one path. You have walked it since you were a child, and tonight it is longer than it should be.' },
  office: { title: 'Exit Interview', go: 'Sit down', air: 0.00004, start: 'start',
    text: 'Your last day at work. The seventh floor is empty, and there is a form on your screen: a few questions before you go. They want to know what you are afraid of. Answer honestly. The building is listening.' },
};
const LOADERS = { woods: () => import('./woods/index.js'), office: () => import('./office/index.js') };
G.mode = new URLSearchParams(location.search).get('mode'); if (!(G.mode in MODES)) G.mode = 'house';
function build(checkpoint) { for (const _ of make(checkpoint)); }
// The same, step by step: each yield is [how much of the building is done, something to wait for].
function* make(checkpoint, first = false) {
  const mode = MODES[G.mode];
  const old = G.world && { scene: G.scene, pipe: G.pipe, world: G.world, beams: G.beams };
  const scene = G.scene = new THREE.Scene();
  const camera = G.camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, 0.03, 160); scene.add(camera);
  G.world = new mode.World(scene, assets, renderer, first); if (first) { let k = 0; for (const _ of G.world.steps) yield [Math.min(0.2, 0.02 * ++k)]; for (const q of means(G.world)) yield [0.21 + 0.05 * q]; }
  yield [0.26]; G.player = new Player(camera, scene, assets); G.player.ground = G.world.wild && ((x, z, l) => G.world.groundAt(x, z, l));
  G.beams = new mode.Beams(scene);
  G.aliens = mode.hunters(scene, assets, G.world); yield [0.29];
  G.pipe = new Pipeline(renderer, scene, camera); G.fx = G.pipe.fx;
  G.pipe.gi = new GI(renderer, G.world, G.beams, G.player, scene); G.pipe.quality(G.settings.quality); G.pipe.mats.shaft.uniforms.uOpen.value = (G.pipe.wild = !!G.world.wild && !G.world.office) ? 1 : 0;
  G.pipe.volumes = [...G.beams.list.map(b => ({ light: b.light, density: 0.0016, on: true, beam: b })), { light: G.player.torch, density: mode.air, on: false, torch: true }];
  resize(); yield [0.36];
  G.world.G = G;                                     // a night that starts at a checkpoint asks for the player before the first update
  G.director = new mode.Director(G, checkpoint);
  if (first) yield* shaders();
  warm(); if (first) yield [0.96, drawn()];
  if (old) {                                          // after warm(), so the shared shader programs stay alive
    old.pipe.dispose?.(); old.beams.dispose?.(); old.world.dispose?.(); renderer.renderLists.dispose();
    const keep = new Set(), pics = new Set(), each = (s, f) => s.traverse(o => { for (const m of [o.material].flat()) if (m) for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map(u => u.value)]) if (v?.isTexture && !v.isRenderTargetTexture) f(v); if (o.isLight && o.map) f(o.map); });
    for (const m of Object.values(assets.models)) { m.traverse(o => { if (o.isMesh) { keep.add(o.geometry); keep.add(o.material); } }); each(m, v => pics.add(v)); }
    each(scene, v => pics.add(v)); each(old.scene, v => { if (!pics.has(v)) v.dispose(); }); if (old.scene.environment !== scene.environment) old.scene.environment?.renderTarget?.dispose();   // pictures painted for the last run only
    old.scene.traverse(o => { if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose(); if (o.isLight && o.shadow?.map) o.shadow.dispose(); if (o.skeleton) o.skeleton.dispose(); });
  }
}
// Until the graphics card has caught up with what it was given; without this "Wake up" would stand there and not answer.
async function drawn() { const gl = renderer.getContext(), s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); gl.flush(); if (!s) return; while (performance.now() - t < 8000) { await new Promise(r => setTimeout(r, 20)); const k = gl.clientWaitSync(s, 0, 0); if (k !== gl.TIMEOUT_EXPIRED) break; } gl.deleteSync(s); }
// Everything showing, so that nothing is missed. Returns the way back.
function showAll() { const undo = []; G.scene.traverse(o => { undo.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); return () => { for (const [o, vis, cull] of undo) { o.visible = vis; o.frustumCulled = cull; } }; }
// The slowest part of the first start, taken apart: pictures to the graphics card a few at a time, and shaders prepared in the background.
function* shaders() {
  const undo = showAll(), pics = new Set(); G.scene.traverse(o => { for (const m of [o.material].flat()) if (m) for (const v of Object.values(m)) if (v?.isTexture && v.image && !v.isRenderTargetTexture && !v.isCubeTexture) pics.add(v); });
  const ask = G.pipe.compile(); let q; while (!(q = ask.next()).done) yield [0.36 + 0.1 * q.value]; undo(); const left = q.value, all = left() || 1;
  const size = v => { const m = v.image; return 2e5 + (m.width || 1) * (m.height || 1); }; let sum = 0, done = 0, t = performance.now(); for (const v of pics) sum += size(v);
  for (const v of pics) { renderer.initTexture(v); done += size(v); if (performance.now() - t > 40) { yield [0.46 + 0.42 * done / sum]; t = performance.now(); } }
  for (let n = left(); n; n = left()) yield [0.88 + 0.05 * (1 - n / all), new Promise(r => setTimeout(r, 30))];
  yield [0.93];
}
// Draw one frame with everything showing, so every shader and texture is ready before play and nothing hitches in the dark.
function warm() {
  const undo = showAll();
  renderer.info.reset(); G.pipe.render(0.016, 0);
  undo();
  G.pipe.render(0.016, 0); G.pipe.cut?.();
}
function resize() { G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix(); G.pipe.setSize(innerWidth, innerHeight); }
addEventListener('resize', () => G.pipe && resize());

function step(dt) {
  G.dt = dt; G.t += dt;
  G.player.update(dt, G.t, G); G.beams.update(dt, G.t, G); G.world.update(dt, G.t, G);
  for (const a of G.aliens) if (a.active || a.lamp) a.update(dt, G.t, G);
  G.director.update(dt, G.t);
  G.pipe.night = !!G.world.wild && !G.player.torchOn && G.player.pos.level === 0 && !G.world.below?.inside && !(G.world.office && G.world.lightAt(G.player.eye.x, G.player.eye.y, G.player.eye.z) > 0.12);
  for (const v of G.pipe.volumes) { v.on = v.torch ? G.player.torchOn : v.beam.on; if (v.torch && G.world.landscape) v.density = MODES[G.mode].air * (0.55 + 1.2 * G.world.landscape.mist); else if (v.beam === G.beams.other && !G.world.office) v.density = MODES.woods.air * (0.7 + 1.3 * (G.world.landscape?.mist || 0)); }
  input.dx = input.dy = 0; input.pressed.clear();
}
G.step = step;
// The end screen shows the last thing the camera saw, taken just after it gets you and before the picture breaks up.
let deadFor = 0;
function keepLastFrame(dt) {
  const how = G.director.dead; if (!how) { deadFor = 0; return; }
  const was = deadFor, at = how === 'grab' ? 0.9 : 1.1; deadFor += dt;
  if (was < at && deadFor >= at) $('still').style.backgroundImage = `url(${canvas.toDataURL('image/jpeg', 0.82)})`;
}
let prev = 0, running = false;
function frame(now) {
  requestAnimationFrame(frame);
  // High spends its time on the picture and runs at an even 30 frames a second, like the camera it imitates.
  if (G.settings.quality === 'high' && now - prev < 1000 / 30 - 4) return;
  const dt = Math.min(0.05, (now - prev) / 1000 || 0.016); prev = now;
  if (G.manual) return; G.pad.update(dt, playing); if (!running) return;      // the menu answers a controller while a game loads, too
  const menu = !$('menu').hidden;
  if (playing) { step(dt); drawHud(); } else if (menu && G.phase === 'menu') { G.dt = dt; G.t += dt; G.director.attract(dt, G.t); } else if (!$('end').hidden) return;
  G.director?.sane?.(); renderer.info.reset(); G.pipe.render(menu && G.phase !== 'menu' ? 0.0001 : dt, G.t); keepLastFrame(dt); G.audio.update(dt, G);
}

// Controllers. A browser may keep the sound off until somebody has clicked or pressed a key, and some do not count a controller's button: then the page asks for one, once.
G.pad = new Pad(G, { pause: () => playing && pause(), back: () => { if (!$('menu').hidden && G.phase !== 'menu' && G.ready) play(); } });
let asked = false, skip = null;           // skip: go on without waiting for the key
async function sound() {
  G.audio.start(); G.audio.resume(); const on = () => !G.audio.ctx || G.audio.ctx.state === 'running'; for (let i = 0; i < 12 && !on(); i++) await new Promise(r => setTimeout(r, 40)); if (busy) return false; if (on() || asked) return true; asked = true;      // busy: another game was chosen meanwhile
  const was = $('play').textContent; $('play').innerHTML = `Press a key for sound, or ${G.pad.kind === 'ps' ? '✕' : 'A'} again`; const EV = ['keydown', 'pointerdown'], wake = () => { for (const e of EV) removeEventListener(e, wake, true); G.audio.resume(); skip?.(true); }; for (const e of EV) addEventListener(e, wake, true);     // stays on: a key pressed later brings the sound back
  const go = await new Promise(r => { skip = r; }); skip = null; if (go) $('play').textContent = was; return go;
}
let waiting = false;
async function byPad(go) { if (waiting) return skip?.(true); if (G.pad.active) { waiting = true; let on; try { on = await sound(); } finally { waiting = false; } if (!on) return; if (G.pad.find()) G.pad.enter(G.pad.find()); } go(); }
function play() { $('menu').hidden = true; $('end').hidden = true; $('hud').hidden = false; playing = true; if (G.pad.active) loose = true; else grab(); G.audio.start(); G.audio.resume(); }
$('play').onclick = () => byPad(() => { if (G.phase === 'menu') { const cp = new URLSearchParams(location.search).get('cp') || 'start'; G.director.begin(isNaN(cp) ? cp : +cp); } play(); });
$('restart').onclick = $('tomenu').onclick = () => { build(); G.director.begin('start'); play(); };
$('again').onclick = () => { if (G.next) return pick(G.next); const cp = G.director.won ? 'start' : G.director.checkpoint; build(); G.director.begin(cp); play(); };
const bind = (id, key, ev, get, fn) => { const e = $(id); e[get] = G.settings[key]; e.addEventListener(ev, () => { const v = e.type === 'range' ? +e.value : e[get]; G.settings[key] = v; store.set(key, v); fn?.(v); }); };
bind('vol', 'vol', 'input', 'value', v => G.audio.setVolume?.(v)); bind('sens', 'sens', 'input', 'value');
bind('qual', 'quality', 'change', 'value', v => G.pipe?.quality(v)); bind('calm', 'calm', 'change', 'checked');
bind('rumble', 'rumble', 'change', 'checked', v => v && G.pad.shake(0.5, 0.3, 160)); bind('invert', 'invert', 'change', 'checked');
G.audio.setVolume?.(G.settings.vol);

// Files are the first half of the bar and building the house the rest, so it is only full when you can play.
const progress = k => { const n = Math.min(99, Math.floor(k * 100)); $('bar').firstElementChild.style.transform = `scaleX(${k})`; $('bar').setAttribute('aria-valuenow', n); $('play').textContent = `Loading ${n}%`; };
const painted = () => document.hidden ? null : new Promise(r => { const t = setTimeout(r, 100); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); }, 0)); });
// Build the chosen game step by step behind the menu. from: how much of the bar is already used.
async function open(from) {
  const m = MODES[G.mode]; dress(); if (!m.World) { const w = await LOADERS[G.mode](); Object.assign(m, { World: w.World, Beams: w.Beams, Director: w.Director, hunters: w.hunters, use: w.use }); await w.load(assets, G.audio, k => progress(from + k * 0.2)); from += 0.2; } m.use?.(G.audio);
  for (const [k, wait] of make(undefined, true)) { progress(from + k * (1 - from)); await wait; await painted(); }
  progress(0.99); await painted(); running = true; busy = false; $('bar').hidden = true; $('play').disabled = false; for (const b of OTHERS) b.disabled = false; $('play').textContent = m.go; G.ready = true; if (G.pad.active && !document.querySelector('details[open]')) $('play').focus();
}
let busy = true;
const OTHERS = [$('other'), $('other2')];
function dress() { const m = MODES[G.mode]; $('title').textContent = document.title = m.title; $('lead').textContent = m.text; Object.keys(MODES).filter(k => k !== G.mode).forEach((k, i) => { OTHERS[i].textContent = MODES[k].title; OTHERS[i].onclick = () => pick(k); }); document.body.dataset.mode = G.mode; }
// Change to another game. Its sound and picture start from nothing.
async function pick(mode) {
  if (busy) return; busy = true; skip?.(false); G.mode = mode; G.ready = false; running = false; G.next = null; release(); G.audio.suspend(); G.audio.quiet?.(); $('end').hidden = $('hud').hidden = $('restart').hidden = true; $('menu').hidden = $('bar').hidden = false; $('play').disabled = true; for (const b of OTHERS) b.disabled = true; $('how').open = false; progress(0); await painted();
  try { await open(0); $('play').focus(); } catch (e) { console.error(e); $('play').textContent = 'Could not start'; }
}
(async () => {
  try {
    assets = await loadAssets(k => progress(k * 0.5)); await painted();
    // real refraction makes three draw the whole house twice; thin old glass does not need it
    for (const m of Object.values(assets.models)) m.traverse(o => { for (const x of [o.material].flat()) if (x?.transmission > 0) { const g = x.transmissionMap; x.transmission = 0; x.transmissionMap = null; x.transparent = true; x.depthWrite = !!g; if (!g) x.opacity = .12; else { x.onBeforeCompile = s => { s.uniforms.tGlass = { value: g }; s.fragmentShader = 'uniform sampler2D tGlass;\n' + s.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a *= 1. - .85 * texture2D( tGlass, vMapUv ).r;\n#include <alphatest_fragment>'); }; x.customProgramCacheKey = () => 'glass'; } x.needsUpdate = true; } });
    await open(0.5); G.audio.prepare();
  } catch (e) {
    console.error(e); $('play').textContent = 'Could not start'; $('bar').hidden = true;
    $('menu').querySelector('p').textContent = 'The game could not start. It needs a desktop browser with WebGL 2 and hardware acceleration switched on.';
  }
})();
requestAnimationFrame(frame);
