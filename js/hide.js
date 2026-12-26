// How a body gets into a hiding place and out again. Each move is a set of curves over time: where the camera on the chest is, where it
// points, and what the furniture does meanwhile. player.js plays them; the hands, the breathing and the sway come from there.
const P = Math.PI, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot;
// a smooth line through [time, value] that never overshoots a key, so a path that clears the table edge at its keys clears it in between
export function curve(keys) {
  const k = keys.filter((q, i) => !i || q[0] > keys[i - 1][0] + 1e-4), n = k.length; if (n < 2) return () => k[0][1];
  const d = [], m = [0]; for (let i = 0; i < n - 1; i++) d.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]));
  for (let i = 1; i < n - 1; i++) { const a = d[i - 1], b = d[i], p = k[i][0] - k[i - 1][0], q = k[i + 1][0] - k[i][0]; m.push(a * b <= 0 ? 0 : 3 * (p + q) / ((2 * q + p) / a + (q + 2 * p) / b)); } m.push(0);
  return t => {
    if (t <= k[0][0]) return k[0][1]; if (t >= k[n - 1][0]) return k[n - 1][1]; let i = 0; while (t > k[i + 1][0]) i++;
    const h = k[i + 1][0] - k[i][0], u = (t - k[i][0]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * k[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * k[i + 1][1] + (u3 - u2) * h * m[i + 1];
  };
}
const heading = (a, b) => Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])), along = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], far = (a, b) => hyp(a[0] - b[0], a[1] - b[1]);

// Is the straight line free for a body?
function clear(W, base, a, b, r = 0.23) {
  const n = Math.max(1, Math.ceil(far(a, b) / 0.08));
  for (let i = 1; i <= n; i++) { const [x, z] = along(a, b, i / n); for (const c of W.colliders) if (c.on && c.solid && c.tag !== 'door' && c.y0 < base + 1.2 && c.y1 > base + 0.12) { const dx = x - Math.max(c.x0, Math.min(x, c.x1)), dz = z - Math.max(c.z0, Math.min(z, c.z1)); if (dx * dx + dz * dz < r * r) return false; } }
  return true;
}
function walk(W, h, a, b) {
  const base = h.level === -1 ? W.cellarY : 0; if (!W || clear(W, base, a, b)) return [a, b];
  const r = W.route?.(h.level || 0, a[0], a[1], b[0], b[1]); if (!r?.length) return [a, b]; const q = [a, ...r.map(p => [p.x, p.z]), b], out = [a]; let i = 0;
  while (i < q.length - 1) { let j = q.length - 1; while (j > i + 1 && !clear(W, base, q[i], q[j])) j--; out.push(q[j]); i = j; } return out; // corners only
}
const length = p => p.reduce((s, q, i) => i ? s + far(p[i - 1], q) : 0, 0);

const set = (K, dur, ev = []) => ({ dur, ev, x: curve(K.x), y: curve(K.y), z: curve(K.z), yaw: curve(K.yaw), pitch: curve(K.pitch), roll: curve(K.roll) });
const start = s => ({ x: [[0, s.x]], z: [[0, s.z]], y: [[0, s.y]], yaw: [[0, s.yaw]], pitch: [[0, s.pitch]], roll: [[0, 0]] });
const tools = K => ({ to: (t, p) => { K.x.push([t, p[0]]); K.z.push([t, p[1]]); }, turn: (t, a) => { const l = K.yaw.at(-1)[1]; K.yaw.push([t, l + wrap(a - l)]); }, key: (c, ...l) => K[c].push(...l) });

// s: where the camera is now, heights over the floor. Returns the move and the mouth it uses.
export function enter(h, W, s) {
  const ways = h.mouths.map(m => ({ m, p: walk(W, h, [s.x, s.z], m.p) })).sort((a, b) => length(a.p) - length(b.p)), { m, p } = ways[0], K = start(s), { to, turn, key } = tools(K);
  const end = m.cam || h.cam, E = [end[0], end[2]], ey = end[1] - (h.level === -1 ? W.cellarY : 0), eyaw = m.yaw ?? h.yaw, low = s.y < 0.5, pace = low ? 0.85 : s.y < 1 ? 1.35 : 1.75, ev = [];
  let T = 0; for (let i = 1; i < p.length; i++) { T += Math.max(i === p.length - 1 ? 0.12 : 0, far(p[i - 1], p[i]) / pace); if (i === p.length - 1 && !low) T = Math.max(T, h.feet ? 0.7 : h.kind === 'under' ? 0.45 : 0.2); to(T, p[i]); }
  if (h.feet) { // under the bed: turn your back to it, get down on your belly, and push yourself in feet first with your eyes on the room
    const a = Math.max(0, T - 0.45), top = low ? s.y : 9, Y = v => Math.min(top, v), n = low ? 0.35 : 0;
    turn(Math.max(low ? 0.9 : 0.75, a + 0.5), eyaw); key('pitch', [a + 0.3, -0.12], [a + 0.75, -0.5], [a + 1.15, -0.2], [a + 1.5, 0.05], [a + 2.3, 0]);
    const g = T - n; to(T + 0.35, m.p); const u = [m.p[0], m.p[1] + 0.06]; to(g + 0.75, u); to(g + 0.95, u); to(g + 1.27, along(u, E, 0.36)); to(g + 1.42, along(u, E, 0.42)); to(g + 1.74, along(u, E, 0.76)); to(g + 1.88, along(u, E, 0.81)); to(g + 2.2, E);
    if (!low) key('y', [Math.max(0.04, T - 0.42), s.y], [T + 0.12, Y(0.84)], [T + 0.28, Y(0.74)], [T + 0.62, Y(0.33)]); key('y', [g + 0.85, Y(0.19)], [g + 1.3, 0.17], [g + 2.2, ey]);
    key('roll', [T + 0.02, 0.02], [T + 0.22, 0.1], [T + 0.5, -0.09], [T + 0.8, 0.02], [g + 1.2, 0.07], [g + 1.6, -0.06], [g + 2.2, 0.05]);
    ev.push([T + 0.22, 'knee'], [T + 0.6, 'hand'], [g + 0.98, 'drag'], [g + 1.46, 'drag'], [g + 1.9, 'drag'], [g + 2.1, 'dark']); return { ...set(K, g + 2.25, ev), m, ey };
  }
  const A = heading(m.p, m.in);
  if (h.kind === 'under') { // on hands and knees first, a step short of it; the head goes under the cloth last thing before the body
    const a = Math.max(0, T - 0.35), n = low ? 0.62 : 0, g = T - n, L = far(m.in, E); turn(Math.max(0.3, a + 0.3), A);
    if (!low) { key('y', [Math.max(0.04, T - 0.42), s.y], [T + 0.12, Math.min(s.y, 0.84)], [T + 0.3, Math.min(s.y, 0.74)], [T + 0.62, 0.36]); to(T + 0.35, along(m.p, m.in, 0.08)); }
    key('y', [g + 0.86, 0.27], [g + 1.25, 0.25], [g + 1.5, 0.255]); to(g + 0.8, along(m.p, m.in, 0.34)); to(g + 1.0, along(m.p, m.in, 0.55)); to(g + 1.12, along(m.p, m.in, 0.68)); to(g + 1.4, m.in);
    const e = g + 1.4 + L / 0.62; to(e, E); key('y', [e + 0.1, ey]); key('pitch', [T + 0.05, -0.32], [T + 0.4, -0.55], [g + 0.95, -0.24], [g + 1.4, -0.04], [e + 0.1, 0]); turn(g + 1.35, A); turn(e + 0.15, eyaw);
    key('roll', [T, 0.02], [T + 0.24, 0.1], [T + 0.5, -0.08], [T + 0.8, 0.03], [e + 0.1, 0.05]);
    ev.push([T + 0.28, 'knee'], [T + 0.58, 'hand'], [g + 0.9, 'drag'], [g + 1.35, 'cloth'], [g + 1.42, 'drag'], [e - 0.1, 'drag'], [e, 'dark']); return { ...set(K, e + 0.18, ev), m, ey };
  }
  turn(Math.max(0.28, T), A); key('pitch', [Math.max(0.2, T), -0.1]);
  if (h.kind === 'curtain') { // draw it, one leg over the rim, then the other, turn round, sit down, and draw it again
    ev.push([Math.max(0, T - 0.1), 'open']); to(T + 0.28, along(m.p, m.in, 0.2)); to(T + 0.62, along(m.p, m.in, 0.62)); to(T + 0.95, along(m.in, E, 0.08)); to(T + 1.35, along(m.in, E, 0.75)); to(T + 1.7, E);
    key('y', [T + 0.25, 1.4], [T + 0.55, 1.47], [T + 0.85, 1.4], [T + 1.12, 1.46], [T + 1.35, 1.34], [T + 1.95, ey]); key('pitch', [T + 0.45, -0.42], [T + 0.95, -0.34], [T + 1.4, -0.12], [T + 1.95, 0]); key('roll', [T + 0.25, 0.03], [T + 0.55, 0.11], [T + 0.82, 0], [T + 1.1, -0.1], [T + 1.4, 0], [T + 1.95, 0]);
    turn(T + 0.85, A); turn(T + 1.3, A - 1.5); turn(T + 1.75, eyaw); ev.push([T + 0.8, 'step'], [T + 1.3, 'step'], [T + 1.45, 'shut'], [T + 1.9, 'dark']); return { ...set(K, T + 2.1, ev), m, ey };
  }
  if (h.id === 'stairs') { // pull the loose boards out, duck in under the treads, turn with your back to the far side
    ev.push([Math.max(0, T - 0.15), 'open']); to(T + 0.42, along(m.p, m.in, 0.08)); to(T + 0.9, along(m.p, m.in, 0.85)); to(T + 1.35, along(m.in, E, 0.8)); to(T + 1.6, E);
    key('y', [T + 0.35, 1.38], [T + 0.85, 1.02], [T + 1.2, 0.93], [T + 1.7, ey]); key('pitch', [T + 0.6, -0.28], [T + 1.2, -0.12], [T + 1.7, 0]); key('roll', [T + 0.5, 0.05], [T + 0.85, -0.06], [T + 1.2, 0.05], [T + 1.7, 0]);
    turn(T + 1.0, A); turn(T + 1.35, A + 1.6); turn(T + 1.75, eyaw); ev.push([T + 0.75, 'step'], [T + 1.2, 'step'], [T + 1.3, 'shut'], [T + 1.8, 'dark']); return { ...set(K, T + 1.95, ev), m, ey };
  }
  // a closet: both doors, one step up and in, round to face the slats, doors to
  ev.push([Math.max(0, T - 0.15), 'open']); to(T + 0.4, along(m.p, m.in, -0.02)); to(T + 0.85, along(m.p, m.in, 0.7)); to(T + 1.2, along(m.in, E, 0.55)); to(T + 1.5, E);
  key('y', [T + 0.4, 1.4], [T + 0.8, 1.36], [T + 1.05, 1.45], [T + 1.5, ey]); key('pitch', [T + 0.5, -0.24], [T + 1.0, -0.16], [T + 1.6, 0]); key('roll', [T + 0.45, 0.02], [T + 0.8, 0.07], [T + 1.1, -0.06], [T + 1.6, 0]);
  turn(T + 0.8, A); turn(T + 1.25, A + 1.6); turn(T + 1.65, eyaw); ev.push([T + 0.95, 'step'], [T + 1.3, 'step'], [T + 1.32, 'shut'], [T + 1.8, 'dark']); return { ...set(K, T + 2.0, ev), m, ey };
}

// Out again. At your own pace you leave by the side you are looking at; `pull` is the alien that has hold of you, and it drags you out on its side.
export function leave(h, W, s, was, pull) {
  const K = start(s), { to, turn, key } = tools(K), here = [s.x, s.z], ev = [], score = m => pull ? -hyp(pull.x - m.p[0], pull.z - m.p[1]) : -Math.abs(wrap(heading(here, m.in) - s.yaw)) - (m === was ? 0 : 0.35), m = h.mouths.length > 1 ? [...h.mouths].sort((a, b) => score(b) - score(a))[0] : h.mouths[0], O = heading(m.in, m.p);
  if (pull) { to(0.28, along(here, m.in, 0.6)); to(0.42, m.in); to(0.85, m.p); if (h.kind === 'under') key('y', [0.42, Math.min(s.y, 0.26)], [0.6, 0.36], [0.95, 0.9]); else key('y', [0.35, Math.max(s.y, 1.1)], [0.85, 1.35]); key('roll', [0.3, 0.12], [0.9, 0]); return { ...set(K, 0.95, [[0, 'burst'], [0.1, 'drag']]), m }; }
  if (h.kind === 'under') {
    const L = far(here, m.in), c = 0.35 + L / 0.7; turn(0.45, heading(here, m.in)); turn(c + 0.3, O); to(0.3, along(here, m.in, 0.04)); to(c, m.in); to(c + 0.4, along(m.in, m.p, 0.62)); to(c + 0.62, along(m.in, m.p, 0.78)); to(c + 1.1, m.p);
    key('y', [0.3, Math.min(s.y, 0.26)], [c, h.feet ? 0.18 : 0.25], [c + 0.36, 0.28], [c + 0.72, 0.5], [c + 1.2, 0.85]); key('pitch', [0.4, -0.08], [c, 0.04], [c + 0.45, -0.22], [c + 1.2, 0]); key('roll', [0.3, -0.05], [c, 0.05], [c + 0.5, -0.09], [c + 0.85, 0.06], [c + 1.2, 0]);
    ev.push([0.12, 'drag'], [c - 0.2, 'drag'], [c, 'cloth'], [c + 0.3, 'hand'], [c + 0.75, 'knee']); return { ...set(K, c + 1.2, ev), m };
  }
  if (h.kind === 'curtain') {
    ev.push([0.1, 'open'], [0.95, 'step'], [1.4, 'step'], [1.75, 'shut']); turn(0.4, O); turn(1.6, O); to(0.45, along(here, m.in, 0.1)); to(0.85, along(here, m.in, 0.7)); to(1.12, m.in); to(1.45, along(m.in, m.p, 0.62)); to(1.75, m.p);
    key('y', [0.12, s.y], [0.6, 1.36], [0.85, 1.47], [1.1, 1.4], [1.32, 1.47], [1.75, 1.42]); key('pitch', [0.5, -0.2], [0.95, -0.38], [1.75, 0]); key('roll', [0.5, 0], [0.85, -0.1], [1.1, 0], [1.35, 0.1], [1.75, 0]); return { ...set(K, 1.8, ev), m };
  }
  const st = h.id === 'stairs'; ev.push([0.05, 'open'], [0.8, 'step'], [1.15, 'step'], [1.35, 'shut']); turn(0.4, O); turn(1.3, O); to(0.42, along(here, m.in, 0.06)); to(0.85, along(m.in, m.p, st ? 0.05 : 0.1)); to(1.35, m.p);
  key('y', [0.4, s.y], [0.85, st ? 1.0 : 1.4], [1.4, 1.42]); key('pitch', [0.5, -0.14], [0.9, -0.18], [1.4, 0]); key('roll', [0.5, -0.03], [0.85, 0.07], [1.15, -0.04], [1.4, 0]); return { ...set(K, 1.45, ev), m };
}
