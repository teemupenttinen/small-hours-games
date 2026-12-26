// Game controllers: PlayStation 5 (DualSense), PlayStation 4, Xbox and anything else the browser knows. Fills the same G.input as the keyboard does.
// Sticks walk and look, and how far the stick is pushed is how fast you walk. In the menus the cross or the left stick moves, the bottom button chooses.
const DEAD = 0.14, KEYS = { use: 'E', torch: 'F', crawl: 'X', crouch: 'C', run: 'Shift', breath: 'Space', hammer: 'Hold mouse' };
const B = { use: 0, crouch: 1, crawl: 2, torch: 3, l1: 4, r1: 5, breath: 6, hammer: 7, share: 8, options: 9, run: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 };
const NAMES = { ps: { use: '✕', crouch: '○', crawl: '□', torch: '△', breath: 'L2', hammer: 'R2', run: 'L3' }, xbox: { use: 'A', crouch: 'B', crawl: 'X', torch: 'Y', breath: 'LT', hammer: 'RT', run: 'LS' } };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const SONY = /054c|dualsense|dualshock|playstation|^wireless controller/i;
// Browsers that do not know the controller hand over its raw order. This is the one Sony's use.
const RAW = { buttons: [1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11], rx: 2, ry: 5, hat: 9 };

export class Pad {
  // on: { play, pause, back }: what the page does when a button asks for it
  constructor(G, on) {
    Object.assign(this, { G, on, active: false, was: [], hold: 0, axis: 0, beat: 0, buzz: 0, running: false, kind: 'ps' });
    addEventListener('gamepaddisconnected', () => { if (this.active && !this.find()) { this.leave(); this.on.pause(); } });
    for (const e of ['keydown', 'mousedown']) addEventListener(e, x => x.isTrusted && this.leave(), true);
  }
  find() { let best = null; try { for (const p of navigator.getGamepads?.() || []) if (p?.connected && p.buttons.length > 9 && (!best || p.timestamp > best.timestamp)) best = p; } catch { /* not allowed here */ } return best; }
  read(p) {
    const ok = p.mapping === 'standard' || !SONY.test(p.id), v = i => { const b = p.buttons[i]; return b ? (typeof b === 'object' ? Math.max(b.value, b.pressed ? 1 : 0) : b) : 0; }, a = p.axes, b = [];
    if (ok) for (let i = 0; i < 16; i++) b[i] = v(i); else { RAW.buttons.forEach((q, i) => { b[i] = v(q); }); const h = a[RAW.hat] ?? 9, on = h >= -1.01 && h <= 1.01, k = Math.round((h + 1) * 3.5); b[12] = +(on && [7, 0, 1].includes(k)); b[15] = +(on && [1, 2, 3].includes(k)); b[13] = +(on && [3, 4, 5].includes(k)); b[14] = +(on && [5, 6, 7].includes(k)); }
    const stick = (x, y) => { const l = Math.hypot(x, y); if (!(l > DEAD)) return [0, 0]; const k = clamp((l - DEAD) / (0.95 - DEAD)) / l; return [x * k, y * k]; };
    return { b, L: stick(a[0] || 0, a[1] || 0), R: ok ? stick(a[2] || 0, a[3] || 0) : stick(a[RAW.rx] || 0, a[RAW.ry] || 0) };
  }
  enter(p) { this.kind = SONY.test(p.id) ? 'ps' : 'xbox'; if (this.active) return; this.active = true; document.body.classList.add('pad'); document.body.dataset.pad = this.kind; this.G.relabel?.(); }
  leave() { if (!this.active) return; this.active = false; this.let(); document.body.classList.remove('pad'); this.G.relabel?.(); }
  // forget everything held down
  let() { const I = this.G.input; I.move = null; this.running = false; if (this.air) { I.keys.delete('Space'); this.air = false; } if (this.trigger) { I.mouse = false; this.trigger = false; } }
  // the text of a prompt, with this controller's buttons in place of keys
  label(html) { if (!this.active) return html; const N = NAMES[this.kind]; for (const k in KEYS) html = html.replaceAll(`<kbd>${KEYS[k]}</kbd>`, `<kbd class="b ${k}">${N[k]}</kbd>`); return html; }

  update(dt, playing) {
    const p = this.find(); if (!p) { this.was = []; return; } const { b, L, R } = this.read(p), was = this.was, hit = i => b[i] > 0.5 && !(was[i] > 0.5);
    this.p = p; if (!this.active && (b.some((x, i) => x > 0.5 && !(was[i] > 0.5)) || Math.hypot(...L) > 0.5 || Math.hypot(...R) > 0.5)) this.enter(p);
    this.was = b; if (!this.active) return;
    if (playing) this.play(dt, b, L, R, hit); else { this.let(); this.menu(dt, b, L, hit); }
  }
  play(dt, b, L, R, hit) {
    const { G } = this, I = G.input, press = (i, k) => { if (hit(i)) I.pressed.add(k); };
    if (hit(B.options)) { this.let(); return this.on.pause(); }
    press(B.use, 'KeyE'); press(B.torch, 'KeyF'); press(B.crouch, 'KeyC'); press(B.crawl, 'KeyX');
    const m = Math.hypot(...L); I.move = m > 0 ? { x: L[0], y: -L[1], k: m } : null;
    // running: press the left stick once and keep pushing forward, or hold L1 or R1
    if (hit(B.run) || hit(B.l1) || hit(B.r1)) { this.running = true; I.pressed.add('ShiftLeft'); this.byStick = hit(B.run); } if (this.running && (this.byStick ? -L[1] < 0.35 : !(b[B.l1] > 0.5 || b[B.r1] > 0.5))) this.running = false; if (I.move) I.move.run = this.running;
    const air = b[B.breath] > 0.35; if (air !== !!this.air) { this.air = air; I.keys[air ? 'add' : 'delete']('Space'); }
    const t = b[B.hammer] > 0.35; if (t !== !!this.trigger) { this.trigger = t; I.mouse = t; if (t) I.pressed.add('Mouse'); }
    // looking: slow and exact near the middle, quicker when the stick is held right over
    const r = Math.hypot(...R), sens = G.settings.sens; this.push = r > 0.92 ? Math.min(1, (this.push || 0) + dt * 2.2) : 0; if (r > 0) { const c = r ** 1.7 / r, s = 1 + 0.4 * this.push; I.dx += R[0] * c * 2.1 * s * sens * dt / 0.0021; I.dy += R[1] * c * 1.55 * sens * (G.settings.invert ? -1 : 1) * dt / 0.0019; }
    this.feel(dt);
  }
  // What the hands feel: the heart when it is loud, a blow, the light coming down on you. Nothing else, so that it means something.
  feel(dt) {
    const { G } = this; if (!G.settings.rumble) return; const fx = G.fx || {}, heart = G.audio.loops?.heart || 0, dead = !!G.director?.dead; this.buzz -= dt; this.beat -= dt;
    const shake = clamp(Math.max((fx.shake || 0) * 1.1, dead ? 0.9 * Math.exp(-(this.deadT = (this.deadT || 0) + dt) * 1.4) : 0, (G.player?.exposed || 0) ** 2 * 0.5)); if (!dead) this.deadT = 0;
    if (shake > 0.08) { if (this.buzz <= 0) { this.buzz = 0.1; this.shake(shake, shake * 0.7, 140); } return; }
    if (heart > 0.12 && this.beat <= 0) { const gap = 60 / (58 + 88 * heart); this.beat = gap; this.shake(0.1 + 0.5 * heart, 0, 70); setTimeout(() => this.active && this.shake(0.05 + 0.3 * heart, 0, 60), gap * 280); }
  }
  shake(strong, weak, ms) { try { const a = this.p?.vibrationActuator; if (a?.playEffect) a.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: clamp(strong), weakMagnitude: clamp(weak) })?.catch?.(() => {}); else this.p?.hapticActuators?.[0]?.pulse?.(clamp(strong), ms); } catch { /* no motors */ } }

  menu(dt, b, L, hit) {
    const sheet = [...document.querySelectorAll('.sheet')].find(s => !s.hidden); if (!sheet) return; const all = [...sheet.querySelectorAll('button,summary,input,select')].filter(e => !e.disabled && e.offsetParent !== null); if (!all.length) return;
    let at = all.indexOf(document.activeElement); const dir = (x, y) => { this.hold = this.axis === x + y * 2 ? this.hold - dt : 0; const go = this.hold <= 0; if (go) this.hold = this.axis === x + y * 2 ? 0.13 : 0.42; this.axis = x + y * 2; return go; };
    const x = (b[B.right] > 0.5 || L[0] > 0.6 ? 1 : 0) - (b[B.left] > 0.5 || L[0] < -0.6 ? 1 : 0), y = (b[B.down] > 0.5 || L[1] > 0.6 ? 1 : 0) - (b[B.up] > 0.5 || L[1] < -0.6 ? 1 : 0), e = all[at];
    if (at < 0) all[0].focus(); if (!x && !y) { this.axis = 0; this.hold = 0; } else if (dir(x, y)) {
      if (x && e?.type === 'range') { const n = (e.max - e.min) / 20; e.value = +e.value + x * n; e.dispatchEvent(new Event('input')); }
      else if (x && e?.tagName === 'SELECT') { const i = clamp(e.selectedIndex + x, 0, e.options.length - 1); if (i !== e.selectedIndex) { e.selectedIndex = i; e.dispatchEvent(new Event('change')); } }
      else { const n = all[clamp((at < 0 ? 0 : at) + (y || x), 0, all.length - 1)]; n.focus(); n.scrollIntoView({ block: 'nearest' }); } }
    if (hit(B.use)) { const f = all.includes(document.activeElement) ? document.activeElement : all[0]; if (f.tagName !== 'SELECT' && f.type !== 'range') f.click(); }
    if (hit(B.options) || hit(B.crouch)) this.on.back();
  }
}
