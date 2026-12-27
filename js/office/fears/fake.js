// Things that are not what they seem. A chair too many, a door beside the door, a coat stand nobody bought: folded up in them stands one and the same creature, and it comes apart when it is touched.
// Rule: touch nothing that was not there before. In the last corridor you have to lay your hand on it.
//
// How it is made: the body is 59 pieces (PARTS). Each piece is one closed grid of points that has two forms: a piece of the creature (limb(), trunk(), skull(), drawer()) and, for each piece of furniture in SHAPES, a box, a cushion or
// something turned on a lathe. aP / aN / aC / aM hold the second form; uK says piece by piece which of the two shows. Its four hands are the star under an office chair: five spokes on castors, and it stands on them.
// Things that only stand there are instanced copies of the same shapes with fewer points (Things). When one wakes, the creature takes its place, folded exactly like it, and opens joint by joint (Creature).
//
// How it behaves (class Fake). Things: what stands about, more with every stage; none does anything but breathe and turn round behind your back until it is touched: walked right up against, or used.
// In a hunt the creature itself is one more of them, folded up beside your way. While nobody looks it shifts nearer (one hears it roll). Standing close makes it stir, and it settles again if you leave;
// touched, it opens joint by joint (that takes well over a second), comes after you on its hands, and folds up again once it has lost you: run, get out of its sight, shut a door.
// Nothing may stand where it would cut a room off or leave less than PASS beside it: see fits().
import * as THREE from 'three';
import { Fear } from './base.js';
import * as P from '../plan.js';
import { openHand, layHand } from './fake-hand.js';
import { skinTexture, TRIPLANAR } from '../../alien-body.js';
const { clamp, lerp, ss, H } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, TAU = PI * 2, rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const INFO = {
  id: 'fake', label: 'things that are not what they seem', rule: 'Touch nothing that was not there before.', face: 'Put your hand on it.',
  caught: { head: 'One chair too many', text: ['You stood too close to something that was not there this morning. On Monday they count the furniture, and the number is wrong by one.', 'It had stood there for an hour. You had stopped looking at it.', 'There is one more in the corridor now. Nobody has ordered it.'] },
  faced: 'You put your hand on it and left it there. It was cold, and then it was warm, and then it was only a cabinet.',
  hints: { stage1: 'That was not there before.', stage2: 'It breathes. Do not go near it, and do not turn your back on it.', stage3: 'None of this was here.' },
};

// ---------- the pieces ----------
const LIMBS = ['aL', 'aR', 'lL', 'lR'], ARM = { U: 0.52, F: 0.56, P: 0.09 }, LEG = { U: 0.56, F: 0.58, P: 0.09 }, FP = 0.15, FT = 0.07, HUB = 0.024, TIP = 0.205;      // TIP: how high the wrist is above what the hand stands on
const PARTS = [], ID = {}, part = (n, par, at, nu, nv, o = {}) => { ID[n] = PARTS.length; PARTS.push({ n, i: PARTS.length, par: par === null ? -1 : ID[par], at, nu, nv, ...o }); };
part('pelvis', null, [0, 1.28, 0], 40, 14); part('belly', 'pelvis', [0, 1.42, 0], 40, 9); part('chest', 'belly', [0, 1.6, 0], 40, 28); part('neck', 'chest', [0, 1.95, -0.012], 20, 10); part('head', 'neck', [0, 2.14, 0], 64, 54); part('jaw', 'head', [0, 2.2, 0], 32, 26); part('tongue', 'jaw', [0, 2.172, -0.02], 12, 12);
for (const l of LIMBS) { const leg = l[0] === 'l', s = l[1] === 'L' ? 1 : -1, x = s * (leg ? 0.1 : 0.178), y = leg ? 1.26 : 1.885, L = leg ? LEG : ARM; part(l + 'U', leg ? 'pelvis' : 'chest', [x, y, 0], 20, 22, { l, L }); part(l + 'F', l + 'U', [x, y - L.U, 0], 20, 26, { l, L }); part(l + 'P', l + 'F', [x, y - L.U - L.F, 0], 16, 9, { l, L });
  for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + (s > 0 ? 0.3 : -0.3), fx = x + HUB * Math.sin(a), fz = HUB * Math.cos(a), y0 = y - L.U - L.F - L.P + 0.012; part(l + i, l + 'P', [fx, y0, fz], 8, 9, { l, a }); part(l + i + 't', l + i, [fx, y0 - FP, fz], 8, 9, { l, a }); } }
const NP = PARTS.length, NC = 4;

// ---------- the creature's own form: where a point of a piece is in the resting body, v 0 (top) .. 1 along it, th round it ----------
const gs = (x, s) => Math.exp(-x * x / (s * s));
const curve = T => { const n = T.length, m = k => T[0].slice(1).map((_, c) => { const a = T[Math.max(0, k - 1)], b = T[Math.min(n - 1, k + 1)]; return (b[c + 1] - a[c + 1]) / (b[0] - a[0] || 1); }), M = T.map((_, k) => m(k)); return (x, c = 0) => { if (x <= T[0][0]) return T[0][c + 1]; if (x >= T[n - 1][0]) return T[n - 1][c + 1]; let k = 0; while (x > T[k + 1][0]) k++; const h = T[k + 1][0] - T[k][0], t = (x - T[k][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * T[k][c + 1] + (t3 - 2 * t2 + t) * h * M[k][c] + (3 * t2 - 2 * t3) * T[k + 1][c + 1] + (t3 - t2) * h * M[k + 1][c]; }; };
const RA = curve([[-0.02, 0.040], [0, 0.047], [0.05, 0.052], [0.14, 0.041], [0.28, 0.031], [0.42, 0.028], [0.5, 0.036], [0.54, 0.037], [0.6, 0.031], [0.68, 0.035], [0.8, 0.028], [0.95, 0.0195], [1.04, 0.0195], [1.075, 0.026], [1.11, 0.027], [1.15, 0.034], [1.17, 0.012]]);
const RL = curve([[-0.02, 0.055], [0, 0.064], [0.07, 0.071], [0.2, 0.055], [0.36, 0.039], [0.47, 0.036], [0.55, 0.048], [0.6, 0.044], [0.66, 0.034], [0.74, 0.041], [0.84, 0.033], [1, 0.0225], [1.09, 0.021], [1.135, 0.028], [1.17, 0.029], [1.21, 0.036], [1.23, 0.012]]);
const RF = curve([[0, 0.0145], [0.03, 0.0122], [0.08, 0.0088], [0.125, 0.0098], [0.146, 0.0135], [0.16, 0.0125], [0.18, 0.0088], [0.195, 0.0105], [0.207, 0.0158], [0.216, 0.0125], [0.22, 0.004]]);
const TR = curve([[1.12, 0.02, 0.016], [1.15, 0.070, 0.046], [1.2, 0.104, 0.064], [1.27, 0.122, 0.072], [1.34, 0.120, 0.068], [1.4, 0.099, 0.058], [1.46, 0.080, 0.053], [1.54, 0.087, 0.060], [1.62, 0.124, 0.083], [1.72, 0.150, 0.099], [1.8, 0.160, 0.094], [1.86, 0.160, 0.077], [1.905, 0.128, 0.060], [1.94, 0.068, 0.049], [1.97, 0.047, 0.043], [2.03, 0.039, 0.040], [2.1, 0.036, 0.041], [2.16, 0.043, 0.052]]);
const HEAD = [0, 2.272, 0.028], MY = 2.21;                 // middle of the skull; the height at which the mouth is cut
const EYE = [[0.031, 0.016], [-0.031, 0.016]];
function limb(p, s, th) {
  const leg = p.l[0] === 'l', c = Math.cos(th), z = Math.sin(th), T = (leg ? RL : RA)(s), kn = leg ? 0.56 : 0.52, mid = Math.max(gs(s - kn * 0.5, 0.17), gs(s - kn - 0.3, 0.2)), n = 2 + 1.5 * mid, sq = (Math.abs(c) ** n + Math.abs(z) ** n) ** (-1 / n); let r = T * lerp(1, sq, 0.85);
  const back = leg ? 1 : -1, on = ss(0.07, 0.16, s) * ss(leg ? 1.17 : 1.1, leg ? 1.02 : 0.97, s), tw = 0.6 * Math.sin(s * 5 + (leg ? 1 : 0)), rib = a => gs(wrap(th - a), 0.2), cord = a => gs(wrap(th - a), 0.36);
  r += on * (0.0052 * rib(1.1 + tw) + 0.0044 * rib(2.3 + tw * 1.4) + 0.0058 * rib(-1.4 - tw) + 0.004 * rib(-2.6 + tw) - 0.0056 * cord(1.7 + tw) - 0.005 * cord(-0.45 - tw * 0.6) - 0.0042 * cord(-2.05));
  r += 0.013 * gs(s - kn + 0.004, 0.026) * gs(wrap(th - back * PI / 2), 0.62) + 0.006 * gs(s - kn, 0.03) * (gs(wrap(th), 0.4) + gs(wrap(th - PI), 0.4)) - 0.006 * gs(s - kn - 0.045, 0.02) * gs(wrap(th - back * PI / 2), 0.8);   // the point of the elbow, the kneecap
  r += 0.004 * gs(s - (leg ? 1.14 : 1.08), 0.014) * (gs(wrap(th - 0.5), 0.5) + gs(wrap(th - PI + 0.4), 0.5)); const w = s > (leg ? 1.15 : 1.09) ? 0.0042 * Math.cos(5 * (Math.atan2(c, z) - (p.l[1] === 'L' ? 0.3 : -0.3))) * ss(leg ? 1.15 : 1.09, leg ? 1.2 : 1.14, s) : 0; r += w;
  return [p.x0 + r * c + 0.008 * Math.sin(s * 7) * (p.l[1] === 'L' ? 1 : -1) * on, p.y0 - s, r * z + (leg ? 0.012 : -0.01) * Math.sin(clamp(s / kn) * PI)];
}
function trunk(y, th) {
  const c = Math.cos(th), s = Math.sin(th), n = 2.35, sq = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n), neck = ss(1.93, 1.98, y); let wx = TR(y, 0) * lerp(sq, 1, neck), wz = TR(y, 1) * lerp(sq, 1, neck), x = wx * c, z = wz * s, o = 0; const ax = Math.abs(x), f = ss(0, 0.5, s), b = ss(0, 0.5, -s), side = 1 - Math.abs(s);
  const cage = ss(1.59, 1.66, y) * ss(1.885, 1.84, y), ry = y + 0.05 * s + 0.34 * ax * (s > 0 ? 1 : -0.6); o += cage * 0.0068 * (Math.pow(0.5 + 0.5 * Math.cos(ry * TAU / 0.0365), 1.6) - 0.45) * ss(0.018, 0.05, ax) * (1 - 0.45 * b * ss(1.74, 1.8, y));                                              // ribs
  o -= f * (0.006 * gs(ax, 0.02) * ss(1.63, 1.7, y) * ss(1.9, 1.86, y) + 0.017 * gs(y - 1.53, 0.07) * gs(ax, 0.075)) + f * 0.008 * gs(ax - 0.05 - (1.655 - y) * 0.9, 0.018) * gs(y - 1.6, 0.06) * -1;         // breastbone, hollow belly, the edge of the ribcage
  o += b * (gs(ax, 0.0135) * 0.0125 * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.cos(y * TAU / 0.043), 1.3)) * ss(1.17, 1.25, y) - 0.0085 * gs(ax - 0.03, 0.016) * ss(1.2, 1.3, y) * ss(1.9, 1.8, y));               // spine
  o += b * 0.017 * (gs(ax - 0.075 - (1.8 - y) * 0.25, 0.014) * ss(1.69, 1.74, y) * ss(1.88, 1.85, y) + 0.7 * gs(y - 1.845 + (ax - 0.09) * 0.2, 0.012) * ss(0.05, 0.08, ax)) - b * 0.007 * gs(ax - 0.115, 0.02) * gs(y - 1.79, 0.05);                                   // shoulder blades
  o += f * 0.0095 * gs(y - 1.9 + ax * 0.1, 0.0105) * ss(0.016, 0.035, ax) * ss(0.15, 0.12, ax) - f * 0.008 * gs(y - 1.926, 0.014) * gs(ax - 0.06, 0.035);                                                                   // collar bones
  o += 0.013 * gs(y - 1.345 + 0.25 * (ax - 0.09), 0.017) * ss(0.05, 0.1, ax) * ss(-0.6, 0.2, s) + 0.006 * side * gs(y - 1.22, 0.04) - f * 0.007 * gs(y - 1.27, 0.05) * gs(ax - 0.05, 0.03);                                 // hip bones
  const nk = ss(1.965, 2.0, y); o += nk * (0.006 * gs(wrap(th - 0.95 - (2.16 - y) * 1.6), 0.2) + 0.006 * gs(wrap(th - PI + 0.95 + (2.16 - y) * 1.6), 0.2) + 0.0045 * gs(wrap(th - PI / 2), 0.26) * (0.6 + 0.4 * Math.cos(y * TAU / 0.02)) + 0.005 * gs(wrap(th + PI / 2), 0.22) * (0.5 + 0.5 * Math.cos(y * TAU / 0.04)) - 0.0045 * gs(wrap(th - 1.28), 0.12) - 0.0045 * gs(wrap(th - PI + 1.28), 0.12));
  const l = Math.hypot(c / wx, s / wz) || 1; return [x + o * c / wx / l, y, z + o * s / wz / l - 0.012 * ss(1.7, 1.95, y) + 0.01 * gs(y - 1.5, 0.12)];
}
function skull(v, th) {
  const f = PI * (0.012 + 0.976 * v), y = Math.cos(f), r = Math.sin(f), dx = Math.cos(th) * r, dz = Math.sin(th) * r; let x = dx * lerp(0.077, 0.061, ss(0.1, -0.8, y)), Y = y * (y > 0 ? 0.128 : 0.115), z = dz * (dz > 0 ? 0.092 : 0.104); const k = ss(-0.02, 0.35, dz), ax = Math.abs(x), g = (cx, cy, sx, sy) => gs(ax - cx, sx) * gs(Y - cy, sy) * k; let o = 0;
  const ex = ax - 0.031, ey = Y - 0.016, er = Math.hypot(ex, ey * 1.12), ea = Math.atan2(ey, ex); o -= k * (0.037 * gs(er, 0.0138) + 0.008 * gs(er, 0.026)); o += k * 0.0036 * Math.cos(ea * 9 + 0.6) * gs(er - 0.0185, 0.0085);                                                        // two tufts pulled deep into the padding, and the folds round them
  o += 0.0085 * g(0.026, 0.047, 0.026, 0.011) + 0.0125 * gs(ax, 0.0082) * ss(0.045, 0.0, Y) * ss(-0.043, -0.029, Y) * k * (0.55 + 0.9 * ss(0.03, -0.028, Y)) + 0.0095 * g(0.047, -0.012, 0.017, 0.013) - 0.0125 * g(0.047, -0.041, 0.017, 0.02) - 0.008 * gs(ax - 0.07, 0.02) * gs(Y - 0.035, 0.028) + 0.0045 * g(0, -0.0545, 0.026, 0.008) - 0.003 * gs(ax, 0.0042) * gs(Y + 0.046, 0.009) * k;
  o -= 0.0028 * gs(ax, 0.003) * ss(0.05, 0.075, Y) * k; const l = Math.hypot(dx / 0.075, y / 0.12, dz / 0.095) || 1; x += o * dx / 0.075 / l; z += o * dz / 0.095 / l; Y += o * y / 0.12 / l;
  const my = MY - HEAD[1]; if (z > -0.05) { const q = ss(-0.05, -0.02, z); if (Y < my) { const d = my - Y; Y = lerp(Y, my + 0.0022 * Math.min(1, d * 60), q); } } else Y -= 0.0;                          // cut flat where the drawer goes in
  return [HEAD[0] + x, HEAD[1] + Y, HEAD[2] + z];
}
// the lower jaw is a drawer: it has a floor, four walls and a front with a chin, and it comes straight out
function drawer(v, th) {
  const c = Math.cos(th), s = Math.sin(th), n = s > 0 ? 2.3 : 5, q = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n), a = 0.0535, zf = s > 0 ? 0.093 : 0.052; let y, k; const top = MY - 0.0035;
  if (v < 0.22) { k = 0.74 * v / 0.22; y = top - 0.040 + 0.004 * k; } else if (v < 0.42) { const t = (v - 0.22) / 0.2; k = lerp(0.74, 0.83, ss(0, 1, t)); y = lerp(top - 0.0365, top - 0.002, t); } else if (v < 0.5) { const t = (v - 0.42) / 0.08; k = lerp(0.83, 0.985, t); y = top - 0.002 + 0.002 * Math.sin(t * PI); } else { const t = (v - 0.5) / 0.5, f = Math.max(0, s); y = lerp(top - 0.001, top - 0.062, Math.min(1, t * 1.35)); k = 0.99 - 0.02 * ss(0, 0.5, t) - 0.16 * ss(0.45, 0.74, t) - 0.80 * ss(0.7, 1, t); k += f * (0.10 * gs(t - 0.6, 0.12) * gs(c, 0.5) - 0.055 * gs(t - 0.28, 0.1) * gs(c, 0.7) + 0.035 * gs(t - 0.06, 0.07) * gs(c, 0.55)); }
  return [HEAD[0] + a * q * c * k, y, HEAD[2] + (zf * q * s - 0.004) * k];
}
function lick(v, th) { const t = clamp(v), r = 0.021 * (1 - 0.35 * t) * Math.sqrt(Math.max(0.01, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2)) * ss(-0.02, 0.05, t + 0.05); return [r * Math.cos(th) + 0.003 * Math.sin(t * 9), 2.173 + 0.0085 * Math.sin(th) * (1 - 0.5 * t) + 0.004 * Math.sin(t * 7) - 0.0035 * gs(Math.cos(th), 0.3) * Math.max(0, Math.sin(th)), -0.02 + 0.112 * v]; }
const YB = { pelvis: [1.42, 1.125], belly: [1.6, 1.42], chest: [1.95, 1.6], neck: [2.155, 1.95] };
function own(p, v, th) {
  if (YB[p.n]) return trunk(lerp(...YB[p.n], v), th); if (p.n === 'head') return skull(v, th); if (p.n === 'jaw') return drawer(clamp(v), th); if (p.n === 'tongue') return lick(v, th);
  const k = p.n[2]; if (k === 'U') return limb(p, v * p.L.U, th); if (k === 'F') return limb(p, p.L.U + v * p.L.F, th); if (k === 'P') return limb(p, p.L.U + p.L.F + v * p.L.P * 0.985, th);
  const tip = p.n.length > 3, s = tip ? FP + v * FT : v * FP, r = RF(s), out = 0.0022 * gs(s - FP, 0.012) + 0.002 * gs(s - 0.004, 0.02), c = Math.cos(th), z = Math.sin(th); return [p.at[0] + (r + out) * c, (tip ? p.at[1] + FP : p.at[1]) - s, p.at[2] + (r + out) * z];
}
for (const p of PARTS) if (p.L) { p.x0 = p.at[0]; p.y0 = p.l[0] === 'l' ? 1.26 : 1.885; }
// how much a point belongs to its neighbour as well: [piece, weight]
function share(p, y) {
  const j = (a, w, other) => { const d = (y - a) / w; return Math.abs(d) < 1 ? [ID[other], 0.5 - 0.5 * Math.abs(ss(-1, 1, d) * 2 - 1)] : null; }, n = p.n; let r = null;
  if (n === 'pelvis') r = j(1.42, 0.075, 'belly'); else if (n === 'belly') r = y > 1.51 ? j(1.6, 0.08, 'chest') : j(1.42, 0.075, 'pelvis'); else if (n === 'chest') r = y > 1.8 ? j(1.95, 0.05, 'neck') : j(1.6, 0.08, 'belly'); else if (n === 'neck') r = y > 2.05 ? j(2.145, 0.05, 'head') : j(1.95, 0.05, 'chest'); else if (n === 'head') r = null;
  else if (p.L) { const e = p.y0 - p.L.U, w = e - p.L.F; if (n[2] === 'U') r = j(e, 0.045, p.l + 'F'); else if (n[2] === 'F') r = y > e - p.L.F / 2 ? j(e, 0.045, p.l + 'U') : j(w, 0.03, p.l + 'P'); else r = j(w, 0.03, p.l + 'F'); }
  else if (p.l) { const t = n.length > 3, e = t ? p.at[1] : p.at[1] - FP; r = j(e, 0.014, t ? n.slice(0, 3) : n + 't'); } return r || [p.i, 0];
}

// ---------- the other form: what a piece is when it is furniture ----------
// kinds: 0 moulded plastic, 1 woven cloth, 2 metal, 3 paper, 4 wood, 5 cardboard, 6 gloss, 7 painted steel, 8 the leaf of an office door, 9 painted wall, 10 nothing at all (dark), 11 coat cloth, 12 wet
const hex = c => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; }, S = (c, r, k = 0, m = 0) => ({ c: hex(c), r, k, m });
const MAT = { black: S(0x17181a, 0.52), soft: S(0x101113, 0.82), pale: S(0xa9aba8, 0.5), white: S(0xc4c6c3, 0.3, 7), chrome: S(0xb5b8ba, 0.2, 2, 1), steel: S(0x8f9497, 0.36, 2, 0.85), dark: S(0x242629, 0.5, 7, 0.2), locker: S(0x7e8583, 0.48, 7, 0.1), gap: S(0x1b1d1d, 0.8), seat: S(0x23272d, 0.96, 1), coat: S(0x34322e, 0.98, 11), lining: S(0x15130f, 0.9, 11), paper: S(0xd2d0c7, 0.86, 3), card: S(0x9c7a50, 0.92, 5), lid: S(0xa98a5c, 0.92, 5), rubber: S(0x0c0c0d, 0.9), water: S(0x3d5a66, 0.07, 6), glass: S(0x08090b, 0.1, 6), leaf: S(0xffffff, 0.45, 8), frame: S(0x626563, 0.5, 7), wall: S(0xffffff, 0.8, 9), nil: S(0x020202, 0.9, 10), wet: S(0x0a0606, 0.12, 12), red: S(0x8c2018, 0.4), blue: S(0x24466e, 0.4), beige: S(0xb9b6ab, 0.5), oak: S(0x3a2a1c, 0.45, 4) };
const box = (x, y, z, m, b = 0.0025) => ({ t: 'b', s: [x, y, z], b: Math.min(b, x * 0.3, y * 0.3, z * 0.3), m }), soft = (x, y, z, r, m, warp) => ({ t: 's', s: [x, y, z], b: Math.min(r, x * 0.49, y * 0.49, z * 0.49), m, warp }), lathe = (pr, m, warp) => ({ t: 'l', pr, m, warp });
const spread = (a, e, n) => { const o = []; if (n < 5) { for (let i = 0; i < n; i++) o.push(-a + 2 * a * i / (n - 1)); return o; } const E = n < 6 ? [0, 0.5] : n < 10 ? [0, 0.3, 1] : [0, 0.22, 0.55, 1], k = E.length, m = n - 2 * k; for (const t of E) o.push(-a + e * t); for (let i = 1; i <= m; i++) o.push(-a + e + (2 * a - 2 * e) * i / (m + 1)); for (const t of E.slice().reverse()) o.push(a - e * t); return o; };
// all points of a form on a grid of nv + 2 NC rings and nu columns: the same grid the creature's own form has
function shapePoints(f, nu, nv, out) {
  const nr = nv + 2 * NC, n = nu / 4, p = [0, 0, 0], q = [0, 0, 0]; let o = 0; const emit = () => {
    let a = p, b = q; if (f.warp) { const e = 1e-3, W = v => { const w = v.slice(); return f.warp(w) || w; }, up = Math.abs(q[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0], t1 = norm(cross(up, q)), t2 = cross(q, t1); a = W(p); const d1 = sub(W(add(p, t1, e)), a), d2 = sub(W(add(p, t2, e)), a); b = norm(cross(d1, d2)); if (dot(b, q) < 0 && Math.abs(dot(b, q)) > 0.5) b = b.map(v => -v); }
    const m = typeof f.m === 'function' ? f.m(p, q) : f.m; for (let c = 0; c < 3; c++) { out.p[o * 3 + c] = a[c]; out.n[o * 3 + c] = b[c]; } out.m[o] = m; o++; };
  if (f.t === 'l') {
    const pr = [], N = []; f.pr.forEach((c, k) => { const s = i => { const a = f.pr[i], b = f.pr[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }, a = k ? s(k - 1) : s(0), b = k < f.pr.length - 1 ? s(k) : a; if (a[0] * b[0] + a[1] * b[1] < 0.8) { pr.push(c, c); N.push(a, b); } else { pr.push(c); const l = Math.hypot(a[0] + b[0], a[1] + b[1]); N.push([(a[0] + b[0]) / l, (a[1] + b[1]) / l]); } });
    const k = pr.length - 1, at = pr.map((_, j) => Math.round(j * (nr - 1) / k)); let j = 0; for (let i = 0; i < nr; i++) { while (j < k - 1 && i > at[j + 1]) j++; const t = at[j + 1] === at[j] ? 0 : clamp((i - at[j]) / (at[j + 1] - at[j])), r = lerp(pr[j][0], pr[j + 1][0], t), y = lerp(pr[j][1], pr[j + 1][1], t), nx = lerp(N[j][0], N[j + 1][0], t), ny = lerp(N[j][1], N[j + 1][1], t), l = Math.hypot(nx, ny) || 1; for (let c = 0; c < nu; c++) { const th = (Math.floor(c / n) + ((c % n) + 0.5) / n - 0.5) * PI / 2, C = Math.cos(th), Z = Math.sin(th); p[0] = r * C; p[1] = y; p[2] = r * Z; q[0] = nx / l * C; q[1] = ny / l; q[2] = nx / l * Z; emit(); } }
    return;
  }
  const [hx, hy, hz] = f.s.map(v => v / 2), e = f.b, sf = f.t === 's', X = sf ? spread(hx, e, n) : spread(hx - e, 0, Math.min(n, 4)).length === n ? spread(hx - e, 0, n) : Array.from({ length: n }, (_, i) => (hx - e) * (2 * i / (n - 1) - 1)), Zs = sf ? spread(hz, e, n) : Array.from({ length: n }, (_, i) => (hz - e) * (2 * i / (n - 1) - 1)), Y = sf ? spread(hy, e, nv) : Array.from({ length: nv }, (_, i) => (hy - e) * (2 * i / Math.max(1, nv - 1) - 1));
  const kc = sf ? [[0, 1], [0.55, 1], [1, 1], [1, 0.3]] : [[0, 1], [0.55, 1], [1, 1], [1, 1]];
  for (let i = 0; i < nr; i++) { const top = i < NC, bot = i >= nv + NC, cap = top || bot, K = top ? kc[i] : bot ? kc[nr - 1 - i] : null, y = cap ? (top ? hy : -hy) : -Y[i - NC];
    for (let c = 0; c < nu; c++) { const F = Math.floor(c / n), t = c % n, s = F < 2 ? 1 : -1; let x, z; if (cap) { const ix = (hx - e * K[1]) * K[0], iz = (hz - e * K[1]) * K[0]; if (F % 2 === 0) { x = s * ix; z = s * Zs[t] / (sf ? hz : hz - e || 1) * iz; } else { z = s * iz; x = -s * X[t] / (sf ? hx : hx - e || 1) * ix; } } else if (F % 2 === 0) { x = s * hx; z = s * Zs[t]; } else { z = s * hz; x = -s * X[t]; }
      if (sf) { const k = [clamp(x, -(hx - e), hx - e), clamp(y, -(hy - e), hy - e), clamp(z, -(hz - e), hz - e)], d = [x - k[0], y - k[1], z - k[2]], l = Math.hypot(...d) || 1; for (let a = 0; a < 3; a++) { q[a] = d[a] / l; p[a] = k[a] + q[a] * e; } } else { p[0] = x; p[1] = y; p[2] = z; q[0] = q[1] = q[2] = 0; if (cap) q[1] = top ? 1 : -1; else if (F % 2 === 0) q[0] = s; else q[2] = s; } emit(); } }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, add = (a, b, k) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]);
const EU = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));

// ---------- the shapes ----------
// Each says for every piece what it is and where. A piece that is not named is folded away inside (`in`). foot: how much floor it takes [w, d]; h: height; out: how far before it the creature stands up; reach is counted from the edge of foot.
const SHAPES = {}, NAMES = [];
function shape(name, o, build) {
  const F = {}, set = (n, f, at, r) => { F[n] = { f, p: V(...at), q: r instanceof THREE.Quaternion ? r : EU(...(r || [0, 0, 0])) }; }, rod = (n, r, a, b, m, bev = 0.001) => { const A = V(...a), B = V(...b), d = A.clone().sub(B), h = d.length(); d.divideScalar(h); set(n, lathe([[0, h / 2], [r - bev, h / 2], [r, h / 2 - bev], [r, bev - h / 2], [r - bev, -h / 2], [0, -h / 2]], m), A.add(B).multiplyScalar(0.5).toArray(), new THREE.Quaternion().setFromUnitVectors(V(0, 1), d)); };
  build(set, rod); SHAPES[name] = { name, i: NAMES.length, foot: [0.6, 0.6], h: 1, out: 0, in: [0, 0.5, 0], order: {}, ...o, F }; NAMES.push(name);
}
const wheel = (x, y, z, r, w, a) => [lathe([[0, w / 2], [r - 0.004, w / 2], [r, w / 2 - 0.004], [r, 0.004 - w / 2], [r - 0.004, -w / 2], [0, -w / 2]], MAT.soft), [x, y, z], new THREE.Quaternion().setFromAxisAngle(V(0, 1), a).multiply(EU(PI / 2, 0, 0))];
shape('chair', { foot: [0.62, 0.62], h: 1.16, in: [0, 0.45, 0.02], order: { a: 0, l: 0.55, t: 0.35, h: 0.75 } }, (set, rod) => {
  for (let i = 0; i < 5; i++) { const a = PARTS[ID['lR' + i]].a, s = Math.sin(a), c = Math.cos(a), A = V(s * 0.03, 0.094, c * 0.03), B = V(s * 0.285, 0.068, c * 0.285), d = A.clone().sub(B), h = d.length(); set('lR' + i, box(0.048, h, 0.034, MAT.black, 0.009), A.clone().add(B).multiplyScalar(0.5).toArray(), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(c, 0, -s), d.normalize(), V().crossVectors(V(c, 0, -s), d)))); set('lR' + i + 't', ...wheel(s * 0.284, 0.029, c * 0.284, 0.028, 0.052, a + PI / 2)); }
  set('lRP', lathe([[0, 0.045], [0.026, 0.045], [0.036, -0.02], [0.038, -0.045], [0, -0.045]], MAT.black), [0, 0.12, 0]); set('lRF', lathe([[0, 0.12], [0.0135, 0.12], [0.0135, 0.04], [0.023, 0.038], [0.024, -0.12], [0, -0.12]], p => (p[1] > 0.045 ? MAT.chrome : MAT.black)), [0, 0.26, 0]); set('lRU', box(0.18, 0.05, 0.25, MAT.black, 0.012), [0, 0.38, -0.01]);
  set('pelvis', soft(0.485, 0.082, 0.455, 0.038, MAT.seat, p => [p[0] * (1 - 0.2 * Math.max(0, -p[2])), p[1] - 0.132 * Math.max(0, p[2] - 0.1) - (p[1] > 0 ? 0.012 * Math.max(0, 1 - (p[0] / 0.17) ** 2) * Math.max(0, 1 - (p[2] / 0.17) ** 2) : 0), p[2]]), [0, 0.452, 0.025]); set('belly', box(0.43, 0.022, 0.4, MAT.black, 0.01), [0, 0.407, 0]);
  set('chest', soft(0.445, 0.43, 0.062, 0.029, MAT.seat, p => [p[0] * (1 - 0.13 * Math.max(0, p[1] / 0.21)), p[1], p[2] + 0.55 * p[0] * p[0] - 0.16 * p[1] * p[1] * (p[1] > 0 ? 1.6 : 0.3) + 0.018 * Math.exp(-(((p[1] + 0.11) / 0.07) ** 2))]), [0, 0.785, -0.217], [-0.05, 0, 0]);
  set('neck', box(0.068, 0.62, 0.02, MAT.black, 0.006), [0, 0.7, -0.258], [-0.06, 0, 0]); set('head', soft(0.27, 0.15, 0.062, 0.028, MAT.seat, p => [p[0], p[1], p[2] + 0.7 * p[0] * p[0]]), [0, 1.085, -0.252], [0.06, 0, 0]);
  for (const s of ['L', 'R']) { const e = s === 'L' ? 1 : -1; rod('a' + s + 'U', 0.0125, [e * 0.281, 0.655, 0.06], [e * 0.268, 0.41, 0.045], MAT.black); set('a' + s + 'F', soft(0.066, 0.24, 0.032, 0.015, MAT.soft), [e * 0.281, 0.667, 0.07], [PI / 2, 0, 0]); set('a' + s + 'P', box(0.11, 0.012, 0.04, MAT.black, 0.004), [e * 0.225, 0.4, 0.045]); }
});
const cloth = (fx, a) => p => { const th = Math.atan2(p[2], p[0]), k = 1 + a * Math.sin(th * fx + p[1] * 3) * ss(0.3, -0.25, p[1]) + 0.02 * Math.sin(p[1] * 21 + th * 3); return [p[0] * k, p[1], p[2] * k]; };
shape('coat', { foot: [0.46, 0.46], h: 1.8, in: [0, 1.1, 0.09], order: { a: 0.15, l: 0.45, t: 0, h: 0.7 } }, (set, rod) => {
  set('lLP', lathe([[0, 0.02], [0.05, 0.018], [0.19, 0.006], [0.196, 0], [0.196, -0.012], [0, -0.012]], MAT.dark), [0, 0.012, 0]); rod('lLF', 0.0165, [0, 0.62, 0], [0, 0.02, 0], MAT.oak); rod('lLU', 0.0165, [0, 1.2, 0], [0, 0.61, 0], MAT.oak); rod('lRU', 0.0165, [0, 1.74, 0], [0, 1.19, 0], MAT.oak); set('lRF', lathe([[0, 0.03], [0.015, 0.027], [0.028, 0.012], [0.03, 0], [0.026, -0.014], [0.0165, -0.03]], MAT.oak), [0, 1.765, 0]);
  for (const [l, y, a0] of [['lR', 1.67, 0.6], ['lL', 1.5, 1.2]]) for (let i = 0; i < 5; i++) { const a = a0 + i * TAU / 5, s = Math.sin(a), c = Math.cos(a), e = V(s * 0.115, y + 0.045, c * 0.115); rod(l + i, 0.0065, [s * 0.008, y - 0.02, c * 0.008], e.toArray(), MAT.dark); set(l + i + 't', lathe([[0, 0.013], [0.009, 0.01], [0.013, 0], [0.009, -0.01], [0, -0.013]], MAT.oak), e.toArray()); }
  const sh = p => { const t = clamp((p[1] + 0.31) / 0.62), top = ss(0.62, 1, t); return cloth(5, 0.1)([p[0] * (1 - 0.62 * top * top) * (0.92 + 0.08 * Math.sin(t * 5)), p[1] - 0.05 * top * Math.abs(p[0]) * 8 * 0.4, p[2] * (1 - 0.45 * top) + 0.03 * Math.sin(p[0] * 26) * (1 - t) + 0.012 * Math.sin(p[0] * 60 + p[1] * 8) * (1 - top)]); };
  set('chest', soft(0.4, 0.62, 0.17, 0.07, MAT.coat, sh), [0.005, 1.33, 0.095]); set('belly', soft(0.41, 0.4, 0.19, 0.05, MAT.coat, p => { const t = 0.5 - p[1] / 0.4; return cloth(6, 0.16)([p[0] * (0.86 + 0.16 * t), p[1], p[2] * (0.86 + 0.14 * t) + 0.02 * Math.sin(p[0] * 30 + 1)]); }), [0.005, 0.92, 0.1]);
  set('neck', soft(0.17, 0.09, 0.13, 0.035, MAT.coat, p => [p[0], p[1] + 0.25 * p[2], p[2]]), [0.005, 1.615, 0.09], [0.15, 0, 0.05]); set('head', soft(0.19, 0.2, 0.17, 0.08, MAT.coat, p => [p[0] * (1 - 0.8 * Math.max(0, p[1])), p[1] - 0.2 * Math.max(0, p[2]), p[2]]), [0.004, 1.6, 0.03], [0.5, 0, 0]);
  for (const s of ['L', 'R']) { const e = s === 'L' ? 1 : -1, sl = p => [p[0] * (1 + 0.1 * Math.sin(p[1] * 40)), p[1], p[2] * (1 + 0.12 * Math.sin(p[1] * 33 + 2)) + 0.02 * Math.sin(p[1] * 6)]; set('a' + s + 'U', lathe([[0, 0.17], [0.04, 0.165], [0.062, 0.12], [0.058, -0.02], [0.05, -0.17], [0, -0.17]], MAT.coat, sl), [e * 0.208, 1.37, 0.09], [0.04, 0, e * 0.1]); set('a' + s + 'F', lathe([[0, 0.15], [0.05, 0.145], [0.047, 0.02], [0.05, -0.13], [0.046, -0.14], [0, -0.12]], p => (p[1] < -0.125 ? MAT.lining : MAT.coat), sl), [e * 0.226, 1.08, 0.1], [-0.12, 0, e * 0.02]); }
});
shape('cabinet', { foot: [0.47, 0.62], h: 1.33, in: [0, 0.7, -0.05], order: { a: 0.1, l: 0.3, t: 0.4, h: 0.65 } }, (set, rod) => {
  set('chest', box(0.47, 1.3, 0.59, (p, n) => (n[2] > 0.5 ? MAT.gap : MAT.locker), 0.004), [0, 0.67, -0.015]); set('neck', box(0.45, 0.03, 0.56, MAT.gap), [0, 0.012, -0.015]);
  ['lLU', 'lRU', 'belly', 'pelvis'].forEach((n, i) => { const y = 0.185 + i * 0.318, o = i === 2 ? 0.032 : 0; set(n, box(0.452, 0.306, 0.02, MAT.locker, 0.004), [0, y, 0.291 + o]); const [h, l] = [['lLF', 'lLP'], ['lRF', 'lRP'], ['aLF', 'aLP'], ['aRF', 'aRP']][i]; set(h, box(0.02, 0.15, 0.022, MAT.steel, 0.005), [0, y + 0.06, 0.312 + o], [0, 0, PI / 2]); set(l, box(0.08, 0.045, 0.004, MAT.paper, 0.001), [0, y + 0.105, 0.302 + o]); });
  set('jaw', box(0.43, 0.27, 0.05, MAT.nil), [0, 0.815, 0.285]); set('tongue', soft(0.055, 0.1, 0.012, 0.006, MAT.wet, p => [p[0] * (1 - 1.8 * Math.max(0, -p[1])), p[1], p[2] + 0.02 * Math.sin(p[1] * 30)]), [0.07, 0.955, 0.305], [-0.9, 0, 0.1]); set('aLU', lathe([[0, 0.004], [0.009, 0.004], [0.009, -0.004], [0, -0.004]], MAT.chrome), [0.19, 1.27, 0.302], [PI / 2, 0, 0]);
});
const DOOR = (set, rod, w = 0.9) => {
  set('chest', box(0.822, 2.034, 0.03, MAT.leaf, 0.0015), [0, 1.024, -0.0105]); const j = w / 2 - 0.007; set('lLU', box(0.05, 1.05, 0.036, MAT.frame, 0.003), [-j, 1.57, -0.005]); set('lLF', box(0.05, 1.047, 0.036, MAT.frame, 0.003), [-j, 0.5235, -0.005]); set('lRU', box(0.05, 1.05, 0.036, MAT.frame, 0.003), [j, 1.57, -0.005]); set('lRF', box(0.05, 1.047, 0.036, MAT.frame, 0.003), [j, 0.5235, -0.005]); set('aLU', box(0.05, w + 0.036, 0.036, MAT.frame, 0.003), [0, 2.07, -0.005], [0, 0, PI / 2]);
  set('belly', box(0.784, 0.225, 0.0024, MAT.steel, 0.001), [0, 0.135, 0.0057]); set('aLP', lathe([[0, 0.0045], [0.024, 0.0045], [0.026, -0.0045], [0, -0.0045]], MAT.steel), [0.35, 1.026, 0.009], [PI / 2, 0, 0]); rod('aL0', 0.0095, [0.35, 1.026, 0.056], [0.35, 1.026, 0.006], MAT.steel); rod('aRF', 0.0092, [0.357, 1.026, 0.052], [0.236, 1.026, 0.052], MAT.steel, 0.003); set('aRP', lathe([[0, 0.0045], [0.024, 0.0045], [0.026, -0.0045], [0, -0.0045]], MAT.steel), [0.35, 0.954, 0.009], [PI / 2, 0, 0]); set('aRU', box(0.25, 0.06, 0.046, MAT.steel, 0.005), [-0.21, 1.985, 0.028]);
};
shape('door', { foot: [0.95, 0.06], h: 2.09, out: 0.62, wall: true, in: [0, 1.2, -0.012], order: { a: 0, l: 0.4, t: 0.3, h: 0.15 } }, DOOR);
shape('cooler', { foot: [0.33, 0.35], h: 1.38, in: [0, 0.5, 0], order: { a: 0.2, l: 0.35, t: 0.45, h: 0 } }, (set, rod) => {
  set('chest', soft(0.32, 0.95, 0.32, 0.014, MAT.white), [0, 0.495, 0]); set('neck', lathe([[0, 0.02], [0.1, 0.02], [0.125, 0.004], [0.13, -0.02], [0, -0.02]], MAT.white), [0, 0.985, 0]); set('head', lathe([[0, 0.185], [0.085, 0.183], [0.12, 0.17], [0.134, 0.14], [0.135, 0.07], [0.128, 0.058], [0.128, 0.046], [0.135, 0.034], [0.135, -0.05], [0.128, -0.062], [0.128, -0.074], [0.135, -0.086], [0.133, -0.12], [0.11, -0.15], [0.05, -0.172], [0.035, -0.19], [0, -0.19]], MAT.water), [0, 1.178, 0]);
  set('belly', box(0.24, 0.2, 0.012, MAT.gap), [0, 0.8, 0.157]); set('jaw', box(0.22, 0.016, 0.075, MAT.soft, 0.005), [0, 0.7, 0.187]); set('pelvis', box(0.27, 0.52, 0.01, MAT.white, 0.004), [0, 0.36, 0.163]); for (const [n, x, m] of [['aL', 0.055, MAT.blue], ['aR', -0.055, MAT.red]]) { set(n + 'P', soft(0.03, 0.034, 0.05, 0.007, MAT.pale), [x, 0.84, 0.18]); set(n + 'F', box(0.024, 0.01, 0.04, m, 0.003), [x, 0.863, 0.195], [0.25, 0, 0]); } set('aLU', lathe([[0, 0.17], [0.034, 0.17], [0.036, 0.16], [0.036, -0.16], [0.03, -0.17], [0, -0.17]], MAT.pale), [0.197, 0.72, 0]); set('lLU', box(0.02, 0.14, 0.012, MAT.gap, 0.004), [0.1, 0.4, 0.17]); set('lRU', box(0.3, 0.02, 0.3, MAT.soft), [0, 0.012, 0]);
});
shape('copier', { foot: [0.66, 0.68], h: 1.06, in: [0, 0.6, -0.02], order: { a: 0.05, l: 0.4, t: 0.45, h: 0.2 } }, (set, rod) => {
  set('chest', soft(0.6, 0.36, 0.58, 0.012, MAT.beige), [0, 0.6, -0.01]); set('pelvis', box(0.585, 0.15, 0.585, MAT.beige, 0.006), [0, 0.342, 0]); set('belly', box(0.585, 0.15, 0.585, MAT.beige, 0.006), [0, 0.187, 0]); set('neck', box(0.57, 0.05, 0.54, MAT.gap), [0, 0.085, 0]);
  set('lLU', soft(0.62, 0.085, 0.6, 0.014, MAT.beige), [0, 0.885, -0.01]); set('lRU', box(0.57, 0.09, 0.3, MAT.gap), [0, 0.805, -0.12]); set('head', soft(0.58, 0.1, 0.44, 0.03, MAT.pale, p => [p[0], p[1] - 0.12 * Math.max(0, p[0]) * (p[1] > 0 ? 1 : 0), p[2]]), [0, 0.985, -0.07]); set('jaw', box(0.36, 0.014, 0.25, MAT.soft, 0.004), [0.02, 1.045, -0.05], [0, 0, -0.1]); set('aLU', box(0.36, 0.028, 0.14, MAT.black, 0.008), [-0.06, 0.915, 0.345], [0.5, 0, 0]); set('aLF', box(0.15, 0.004, 0.085, MAT.glass, 0.001), [-0.11, 0.9315, 0.349], [0.5, 0, 0]); set('aRU', box(0.45, 0.004, 0.31, MAT.paper, 0.001), [0.04, 0.79, 0.12], [0.06, 0.05, 0]); set('aRF', box(0.24, 0.02, 0.33, MAT.pale, 0.006), [0.41, 0.6, 0], [0, 0, 0.35]);
  ['lLF', 'lRF'].forEach((n, i) => set(n, box(0.02, 0.2, 0.018, MAT.gap, 0.004), [0, 0.36 - i * 0.155, 0.295], [0, 0, PI / 2])); [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([x, z], i) => set(['lL0t', 'lR0t', 'aL0t', 'aR0t'][i], ...wheel(x * 0.24, 0.029, z * 0.22, 0.028, 0.03, 0.4 * x + z)));
});
shape('boxes', { foot: [0.42, 0.34], h: 0.86, in: [0, 0.4, 0], order: { a: 0, l: 0.3, t: 0.4, h: 0.7 } }, (set, rod) => {
  const at = [[0, 0, 0.05], [0.012, 0.281, -0.13], [-0.015, 0.562, 0.09]]; [['pelvis', 'lLU', 'lLP', 'lLF'], ['belly', 'lRU', 'lRP', 'lRF'], ['chest', 'head', 'aLP', 'aLF']].forEach((n, i) => { const [x, y, r] = at[i], R = (a, b, c) => [x + Math.cos(r) * a + Math.sin(r) * c, y + b, -Math.sin(r) * a + Math.cos(r) * c]; set(n[0], box(0.38, 0.25, 0.3, MAT.card, 0.003), R(0, 0.126, 0), [0, r, 0]); set(n[1], box(0.394, 0.056, 0.314, MAT.lid, 0.003), R(0, 0.252, 0), [0, r, 0]); set(n[2], box(0.085, 0.024, 0.004, MAT.rubber), R(0, 0.165, 0.1505), [0, r, 0]); set(n[3], box(0.13, 0.078, 0.002, MAT.paper, 0.0005), R(0, 0.07, 0.151), [0, r, 0]); });
});
// a wall right across the last corridor (1.8 m), with a door in it
shape('gate', { foot: [1.8, 0.09], h: 2.6, out: 0.02, in: [0, 1.42, -0.015], order: { a: 0, l: 0.12, t: 0.45, h: 0.3 } }, (set, rod) => {
  DOOR(set, rod); set('pelvis', box(0.45, 2.6, 0.06, MAT.wall, 0.001), [-0.677, 1.3, -0.035]); set('neck', box(0.45, 2.6, 0.06, MAT.wall, 0.001), [0.677, 1.3, -0.035]); set('jaw', box(0.904, 0.512, 0.06, MAT.wall, 0.001), [0, 2.344, -0.035]);
});
// what it makes of itself round somebody it has caught: a case with two doors. k 0 open .. 1 shut; the head stays outside and looks in
const caseAt = k => { const F = {}, set = (n, s, p, r) => { F[n] = { f: box(s[0], s[1], s[2], (q, w) => MAT.oak, 0.004), p: V(...p), q: EU(...(r || [0, 0, 0])) }; }, a = 1.9 * (1 - k), w = 0.36; for (const [n, e] of [['aLU', 1], ['aRU', -1]]) set(n, [w, 0.86, 0.022], [e * (w - Math.cos(a) * w / 2 + 0.002), 0.02, 0.36 + Math.sin(a) * w / 2], [0, e * -a, 0]); for (const [n, e] of [['aLF', 1], ['aRF', -1]]) set(n, [w, 0.86, 0.022], [e * (w - Math.cos(a) * w / 2 + 0.002), -0.84, 0.36 + Math.sin(a) * w / 2], [0, e * -a, 0]); for (const [n, e] of [['lLU', 1], ['lRU', -1]]) set(n, [0.022, 1.75, 0.78], [e * lerp(1.1, 0.38, ss(0.1, 0.8, k)), -0.42, 0]); set('pelvis', [0.8, 0.03, 0.8], [0, lerp(1.2, 0.46, ss(0.2, 0.9, k)), 0]); set('belly', [0.8, 0.03, 0.8], [0, -1.28, 0]); return F; };
shape('case', { in: [0, 0, 0.9], order: { a: 0, l: 0, t: 0, h: 0 } }, set => { for (const [n, e] of Object.entries(caseAt(0))) set(n, e.f, e.p.toArray(), e.q); });
const COMMON_SHAPES = ['chair', 'coat', 'cabinet', 'cooler', 'copier', 'boxes'];

// ---------- the meshes (built once for the whole page) ----------
let shared = null;
const FREE = { pelvis: [0, 1], head: [1, 1], jaw: [1, 1], tongue: [1, 1] };          // pieces whose ends are open air, not joints: [top, bottom]
function build() {
  if (shared) return shared; let nV = 0, nI = 0; for (const p of PARTS) { p.nr = p.nv + 2 * NC; p.o = nV; nV += p.nr * p.nu; nI += (p.nr - 1) * p.nu * 6; }
  // teeth and the two buttons in the face: small turned things that ride on a bone
  const bits = [], seat = (x, y) => { let best = null, bd = 9; for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const v = 0.3 + i / 40 * 0.32, th = PI / 2 + (j / 40 - 0.5) * 1.5, q = skull(v, th), d = Math.hypot(q[0] - x, q[1] - HEAD[1] - y); if (d < bd) { bd = d; best = q; } } return best; };
  for (const [x, y] of EYE) { const q = seat(x, y); bits.push({ b: 'head', at: [q[0], q[1], q[2] + 0.001], ax: [x * 2.2, 0.04, 1], pr: [[0, 0.0046], [0.0048, 0.0040], [0.0078, 0.0016], [0.0084, -0.001], [0, -0.004]], n: 12, r: 6 }); }
  const R = P.rng(811); for (let i = 0; i < 13; i++) { const a = (i - 6) / 6 * 1.12 + (R() - 0.5) * 0.03, w = 0.0043 * (1 - 0.18 * Math.abs(i - 6) / 6) * (0.9 + 0.2 * R()), l = 0.0105 * (0.75 + 0.5 * R()); bits.push({ b: 'head', at: [HEAD[0] + 0.041 * Math.sin(a), MY + 0.0025, HEAD[2] + 0.081 * Math.cos(a) - 0.004], ax: [(R() - 0.5) * 0.16, -1, (R() - 0.5) * 0.12], pr: [[0, l], [w * 0.55, l * 0.96], [w * 0.95, l * 0.7], [w * 0.8, 0], [0, 0]], n: 7, r: 5, flat: [a, 0.55] }); }
  for (let i = 0; i < 12; i++) { const a = (i - 5.5) / 5.5 * 1.05 + (R() - 0.5) * 0.04, w = 0.0038 * (0.9 + 0.2 * R()), l = 0.0095 * (0.7 + 0.5 * R()); bits.push({ b: 'jaw', at: [HEAD[0] + 0.0425 * Math.sin(a), MY - 0.0075, HEAD[2] + 0.0795 * Math.cos(a) - 0.004], ax: [(R() - 0.5) * 0.16, 1, (R() - 0.5) * 0.14], pr: [[0, l], [w * 0.55, l * 0.96], [w * 0.95, l * 0.7], [w * 0.8, 0], [0, 0]], n: 7, r: 5, flat: [a, 0.55] }); }
  for (const b of bits) { b.o = nV; nV += b.pr.length * b.n; nI += (b.pr.length - 1) * b.n * 6; }
  const pos = new Float32Array(nV * 3), nor = new Int8Array(nV * 4), look = new Uint8Array(nV * 4), si = new Uint8Array(nV * 4), sw = new Uint8Array(nV * 4), idx = new Uint16Array(nI); let q = 0; const N8 = (v, i, a) => { for (let c = 0; c < 3; c++) nor[i * 4 + c] = Math.round(a[c] * 127); };
  for (const p of PARTS) {
    const { nu, nv, nr } = p, n = nu / 4, G = [], th = Array.from({ length: nu }, (_, j) => (Math.floor(j / n) + ((j % n) + 0.5) / n - 0.5) * PI / 2), fr = FREE[p.n] || [0, p.n[2] === 'P' || p.n.length > 3 ? 1 : 0]; for (let i = -1; i <= nv; i++) { const v = i / (nv - 1), row = []; for (let j = 0; j < nu; j++) row.push(own(p, i < 0 && fr[0] || i === nv && fr[1] ? clamp(v) : v, th[j])); G.push(row); }
    const kind = p.n === 'head' ? 2 : p.n === 'jaw' ? 3 : p.n === 'tongue' ? 7 : YB[p.n] ? 1 : 0, mid = r => { const c = [0, 0, 0]; for (const a of r) for (let k = 0; k < 3; k++) c[k] += a[k] / nu; return c; };
    for (let i = 0; i < nr; i++) for (let j = 0; j < nu; j++) {
      const o = p.o + i * nu + j, r = clamp(i - NC, 0, nv - 1), a = G[r + 1][j], jp = G[r + 1][(j + 1) % nu], jm = G[r + 1][(j + nu - 1) % nu], ip = G[Math.min(nv + 1, r + 2)][j], im = G[r][j]; let N = norm(cross(sub(jp, jm), sub(ip, im))); if (!Number.isFinite(N[0]) || Math.hypot(...N) < 0.5) N = [0, r < nv / 2 ? 1 : -1, 0]; let ao = 1;
      { const s = Math.hypot(...sub(jp, jm)) + Math.hypot(...sub(ip, im)), d = add(add(add(jp, jm, 1), ip, 1), im, 1).map(v => v / 4), h = dot(sub(d, a), N); ao = 1 - clamp(h / (s || 1) * 9, 0, 0.75); if (kind === 2) { const w = ss(0, 0.05, a[2]), er = Math.min(Math.hypot(Math.abs(a[0]) - 0.031, a[1] - HEAD[1] - 0.016), 1); ao *= 1 - 0.75 * gs(er, 0.012) * w; if (a[1] < MY + 0.004 && a[2] > -0.02 && N[1] < -0.5) ao *= 0.15; } }
      let x = a, k = kind, sweep = r / (nv - 1); if (kind === 3) { const v = r / (nv - 1); if (v < 0.45) { k = 4; ao *= lerp(0.12, 0.8, v / 0.45); } }
      if (i < NC || i >= NC + nv) { const e = i < NC ? 0 : 1, m = mid(G[e ? nv : 1]), t = i < NC ? [0, 0.4, 0.75, 1][i] : [1, 0.75, 0.4, 0][i - NC - nv]; x = m.map((v, c) => v + (a[c] - v) * t); if (!e && p.l && p.n[2] === 'U') { const w = [0, 0.5, 0.85, 1][i]; x = m.map((v, c) => v + (a[c] - v) * w); x[1] += 0.036 * Math.sqrt(1 - w * w); N = norm([x[0] - m[0], (x[1] - m[1]) * 1.5 + 0.002, x[2] - m[2]]); } else if (!fr[e]) x[1] += (e ? 1 : -1) * 0.02 * (1 - t); if (kind === 2 && e === 1) k = 4; }
      pos.set(x, o * 3); N8(0, o, N); const pad = p.n.length > 3 ? ss(0.35, 0.75, r / (nv - 1)) : p.l && p.n[2] !== 'U' && p.n[2] !== 'F' && p.n[2] !== 'P' ? 0.35 * ss(0.75, 1, r / (nv - 1)) : p.n[2] === 'P' && p.l ? 0.12 : 0; look.set([ao * 255, k * 16 + 4, pad * 255, sweep * 255], o * 4); const [nb, w] = share(p, x[1]); si.set([p.i, nb, 0, 0], o * 4); sw.set([Math.round((1 - w) * 255), 255 - Math.round((1 - w) * 255), 0, 0], o * 4);
      if (i < nr - 1) { const b = p.o + i * nu + (j + 1) % nu, c = o + nu, d = b + nu; idx.set([o, b, d, o, d, c], q); q += 6; }
    }
  }
  for (const b of bits) { const y = norm(b.ax), X = norm(cross(y, Math.abs(y[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])), Z = cross(X, y), id = ID[b.b], eye = b.b === 'head' && !b.flat; b.pr.forEach(([r, h], i) => { for (let j = 0; j < b.n; j++) { const a = j / b.n * TAU, c = Math.cos(a), s = Math.sin(a); let D = X.map((v, k) => v * c + Z[k] * s); if (b.flat) { const f = [Math.sin(b.flat[0]), 0, Math.cos(b.flat[0])], d = dot(D, f); D = add(D, f, -d * (1 - b.flat[1])); } const o = b.o + i * b.n + j, up = i === 0 ? 1 : i === b.pr.length - 1 ? -0.6 : clamp((b.pr[i - 1][0] - b.pr[i + 1][0]) / -(b.pr[i - 1][1] - b.pr[i + 1][1] || 1), -2, 2) * -1; pos.set(add(add(b.at, D, r), y, h), o * 3); N8(0, o, norm(i === 0 ? y : add(D, y, Math.max(0, up)))); look.set([eye ? 160 : 255 * lerp(0.4, 1, 1 - i / 4), (eye ? 6 : 5) * 16 + 4, 0, 128], o * 4); si.set([id, id, 0, 0], o * 4); sw.set([255, 0, 0, 0], o * 4); if (i < b.pr.length - 1) { const o2 = b.o + i * b.n + (j + 1) % b.n, d = o + b.n, e = o2 + b.n; idx.set([o, d, e, o, e, o2], q); q += 6; } } }); }
  // the furniture forms on the same grid
  const shapes = NAMES.map(name => {
    const Sh = SHAPES[name], aP = new Float32Array(nV * 3), aN = new Int8Array(nV * 4), aC = new Uint8Array(nV * 4), aM = new Uint8Array(nV * 4), hide = V(...Sh.in);
    for (const p of PARTS) { let e = Sh.F[p.n]; if (!e) { const h = hide.clone(); if (p.l) h.x += (p.l[1] === 'L' ? 1 : -1) * 0.02; e = Sh.F[p.n] = { f: box(0.006, 0.012, 0.006, MAT.nil, 0.001), p: h, q: new THREE.Quaternion(), hid: true }; } const m = p.nr * p.nu, o = { p: new Float32Array(m * 3), n: new Float32Array(m * 3), m: [] }; shapePoints(e.f, p.nu, p.nv, o); for (let i = 0; i < m; i++) put(aP, aN, aC, aM, p.o + i, o, i, p.at); }
    for (const b of bits) { const p = PARTS[ID[b.b]]; for (let i = 0; i < b.pr.length * b.n; i++) aP.set(p.at, (b.o + i) * 3); }
    return { name, aP: new THREE.BufferAttribute(aP, 3), aN: new THREE.BufferAttribute(aN, 4, true), aC: new THREE.BufferAttribute(aC, 4, true), aM: new THREE.BufferAttribute(aM, 4, true), still: name === 'case' ? null : still(Sh) };
  });
  const base = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), aL: new THREE.BufferAttribute(look, 4, true), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true) };
  return (shared = { base, idx: new THREE.BufferAttribute(idx, 1), shapes, nV, nI });
}
const root8 = v => Math.round(Math.sqrt(clamp(v)) * 255);
function put(aP, aN, aC, aM, k, o, i, at) { for (let c = 0; c < 3; c++) { aP[k * 3 + c] = o.p[i * 3 + c] + at[c]; aN[k * 4 + c] = Math.round(o.n[i * 3 + c] * 127); aC[k * 4 + c] = root8(o.m[i].c[c]); } aC[k * 4 + 3] = Math.round(o.m[i].r * 255); aM[k * 4] = Math.round(o.m[i].m * 255); aM[k * 4 + 1] = o.m[i].k * 16 + 4; }
// the same shape with fewer points, in one piece, for all the ones that only stand there
function still(Sh) {
  const G = { P: [], N: [], aP: [], aN: [], aC: [], aM: [], I: [] }, v = V(); for (const p of PARTS) { const e = Sh.F[p.n]; if (e.hid) continue; const f = e.f, big = Math.max(...(f.s || [f.pr.reduce((a, c) => Math.max(a, c[0]), 0) * 2, 0])), nu = f.t === 'b' ? 8 : f.t === 's' ? (f.warp || big > 0.2 ? 28 : 20) : big > 0.09 ? 20 : big > 0.03 ? 12 : 8, nv = f.t === 'b' ? 2 : f.t === 's' ? 8 : Math.max(2, f.pr.length * 2 - 8) + (f.warp ? 6 : 0), nr = nv + 2 * NC, m = nr * nu, o = { p: new Float32Array(m * 3), n: new Float32Array(m * 3), m: [] }, b = G.P.length / 3; shapePoints(f, nu, nv, o);
    for (let i = 0; i < m; i++) { v.set(o.p[i * 3], o.p[i * 3 + 1], o.p[i * 3 + 2]); G.aP.push(v.x + p.at[0], v.y + p.at[1], v.z + p.at[2]); v.applyQuaternion(e.q).add(e.p); G.P.push(v.x, v.y, v.z); v.set(o.n[i * 3], o.n[i * 3 + 1], o.n[i * 3 + 2]); G.aN.push(v.x * 127, v.y * 127, v.z * 127, 0); v.applyQuaternion(e.q); G.N.push(v.x * 127, v.y * 127, v.z * 127, 0); const q = o.m[i]; G.aC.push(root8(q.c[0]), root8(q.c[1]), root8(q.c[2]), q.r * 255); G.aM.push(q.m * 255, q.k * 16 + 4, 0, 0); }
    const same = (a, c) => Math.abs(o.p[a * 3] - o.p[c * 3]) + Math.abs(o.p[a * 3 + 1] - o.p[c * 3 + 1]) + Math.abs(o.p[a * 3 + 2] - o.p[c * 3 + 2]) < 1e-6; for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nu; j++) { const a = i * nu + j, c = i * nu + (j + 1) % nu, d = a + nu, x = c + nu; if (!same(a, c) && !same(c, x)) G.I.push(b + a, b + c, b + x); if (!same(a, d) && !same(d, x)) G.I.push(b + a, b + x, b + d); } }
  const g = new THREE.BufferGeometry(), A = (n, a, s, T, nm) => g.setAttribute(n, new THREE.BufferAttribute(new T(a), s, nm)); A('position', G.P, 3, Float32Array); A('normal', G.N, 4, Int8Array, true); A('aP', G.aP, 3, Float32Array); A('aN', G.aN, 4, Int8Array, true); A('aC', G.aC, 4, Uint8Array, true); A('aM', G.aM, 4, Uint8Array, true); g.setIndex(G.I); g.computeBoundingSphere(); return g;
}

// ---------- what it looks like ----------
const U = { uT: { value: 0 }, uLag: { value: V() }, tDoor: { value: null }, tWall: { value: null }, uSoft: { value: 1 } };
const NOISE = /* glsl */`
float gh(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float gn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
// piece by piece: K 1 furniture, 0 the creature. Points that belong to two pieces belong to one only as long as it is furniture
const BODY = /* glsl */`attribute vec4 aL, aN, aC, aM; attribute vec3 aP; uniform float uK[${NP}]; uniform vec4 uAir; uniform vec4 uPush; uniform float uPushK; uniform float uHole, uCut; varying vec3 vO, vON, vF, vFN; varying vec4 vCo, vMa, vLk; varying float vK; varying vec3 vG; varying mat3 vSM; vec4 gW; float gKK;
float kAt(){ return smoothstep(0., 1., clamp(uK[int(skinIndex.x+.5)]*1.6-.6*abs(aL.w-.3), 0., 1.)); }`;
const AT = /* glsl */`gKK = kAt(); gW = skinWeight; gW.xy = mix(skinWeight.xy, vec2(1.,0.), uHole+uCut > 0. && (position.y > (abs(position.x) > .14 ? 1.085 : .41) || skinIndex.x > 3.5 && skinIndex.x < 6.5) ? 1. : gKK);`;
const FORM = /* glsl */`vec3 transformed = mix(position, aP, gKK); { float cage = smoothstep(1.56, 1.66, position.y)*smoothstep(1.92, 1.8, position.y)*step(aL.y*15.94, 1.9)*step(1.1, aL.y*15.94), gut = smoothstep(.09, .0, abs(position.y-1.5))*smoothstep(0., .5, normal.z)*step(1.1, aL.y*15.94)*step(aL.y*15.94, 1.9); vec3 nn = mix(normal.xyz, aN.xyz, gKK); transformed += nn*mix(uAir.x*(cage*.0075-gut*.009), (uAir.y*.5+.5)*.005, gKK);
  if(uPushK > .001 && gKK > .5 && skinIndex.x < 2.5 && skinIndex.x > 1.5){ vec2 d = (aP.xy-uPush.xy)/uPush.zw; float g = exp(-dot(d,d)); transformed.z += .45*uPushK*g*step(0., aN.z); } }`;
const VARY = /* glsl */`vO = position; vON = normal.xyz; vF = aP; vFN = aN.xyz; vCo = aC; vMa = aM; vLk = aL; vK = gKK;`;
// what presses against the leaf of a door from behind: a face with its mouth open, and five finger tips on either side of it. Pixel by pixel, the leaf has too few points for it
const FACE = /* glsl */`uniform vec4 uPush; uniform float uPushK; uniform float uHole, uDark; varying vec3 vG; const float LEAFY = 1.6;
float g2(vec2 p, vec2 s){ p /= s; return exp(-dot(p,p)); }
float hollow(vec2 q){ q.x = abs(q.x); return -.62*g2(q-vec2(.037,.022), vec2(.021,.018))-.6*g2(q-vec2(0.,-.082), vec2(.026,.031)); }
float behind(vec2 q){ vec2 a = vec2(abs(q.x), q.y); float h = g2(q, vec2(.082,.128)) + .2*g2(q-vec2(0.,-.018), vec2(.013,.036)) + .17*g2(a-vec2(.036,.056), vec2(.03,.012)) + hollow(q)*.55; for(int i = 0; i < 5; i++){ float t = float(i)-2.; h += .17*g2(a-vec2(.235+.03*t, .03-.012*t*t+(i == 0 ? -.045 : 0.)), vec2(.0125,.017)); } return uPushK*h; }`;
const own_ = s => s.replaceAll('skinWeight', 'gW'), CH = n => own_(THREE.ShaderChunk[n]);
const LOOK = /* glsl */`
varying vec3 vO, vON, vF, vFN; varying vec4 vCo, vMa, vLk; varying float vK; varying mat3 vSM; uniform sampler2D tSkin, tDoor, tWall; uniform float uT, uSoft; float fRough = .6, fMetal = 0., fOcc = 1., fFur = 1.; vec3 fBump = vec3(0.);
${NOISE}${TRIPLANAR}
// furniture: the same surfaces the real things have
vec3 fake(){ vec3 c = vCo.rgb*vCo.rgb, a = abs(vFN), n = normalize(vFN); float k = floor(vMa.y*15.94), px = length(fwidth(vF)); fRough = vCo.a; fMetal = vMa.x; vec2 u = a.y > a.x && a.y > a.z ? vF.xz : a.x > a.z ? vF.zy : vF.xy; vec3 T = a.x > a.z && a.x > a.y ? vec3(0.,0.,1.) : vec3(1.,0.,0.), B = a.y > a.x && a.y > a.z ? vec3(0.,0.,1.) : vec3(0.,1.,0.);
  float big = gn(vF*7.+3.), mid = gn(vF*31.), fine = gn(vF*170.), near = smoothstep(.0016, .0004, px);
  if(k == 1.){ vec2 w = u*3700.; float t = sin(w.x+3.14*step(0., sin(w.y*.5)))*sin(w.y); c *= .8+.34*big+.5*t*near*.5; c = mix(c, vec3(.2,.19,.175), .07*mid*smoothstep(.5,.95,n.y)+.02); fBump += (T*cos(w.x)+B*cos(w.y))*.16*near; }
  else if(k == 2.){ float h = gn(vec3(u*vec2(900., 30.), 1.)); c *= .9+.16*mid; fRough += .16*(mid-.5)+.14*h*near; }
  else if(k == 3.){ c *= .92+.1*mid; float l = step(.5, fract(u.y*160.))*step(.38, gn(vec3(floor(u.y*160.), u.x*260., 2.))); c = mix(c, vec3(.05), l*.6*step(px, .004)*step(a.y, .5)); }
  else if(k == 4.){ float g = gn(vec3(vF.x*90., vF.y*5., vF.z*90.)), h = gn(vec3(vF.x*420., vF.y*16., vF.z*420.)); c *= .62+.5*g+.35*(h-.5)*near; c *= mix(vec3(1.08,.96,.85), vec3(.95,1.,1.05), big); fRough += .2*(g-.5); }
  else if(k == 5.){ c *= .82+.24*big+.12*fine; fBump += (vec3(gn(vF*vec3(300.,300.,300.)), gn(vF*300.+7.), gn(vF*300.+13.))-.5)*.15*near; c *= .96+.05*sin(u.x*700.)*near; }
  else if(k == 6.){ fRough += .08*smoothstep(.5,.9,big); if(c.b > .06){ float w = smoothstep(1.2,1.26, vF.y-.88); c = mix(c*.55, c*1.25, .5+.5*n.y); } }
  else if(k == 8.){ vec2 q = vec2(vF.x+.411, vF.y-.583); c = texture2D(tDoor, vec2(q.x/2.1+.37, q.y/2.1)).rgb; float g = exp(-length((q-vec2(.76,1.02))/vec2(.085,.17))*1.2); c *= .92+.14*big; c *= 1.-g*(.35+.4*mid)*vec3(.6,.7,.8); c *= 1.-.25*exp(-q.y*9.); fRough += .2*(mid-.5); }
  else if(k == 9.){ c = texture2D(tWall, vF.xy/.5).rgb*(.93+.14*big); c *= 1.-.12*exp(-max(vF.y-.0,0.)*9.); }
  else if(k == 10.) c = vec3(.0015);
  else if(k == 11.){ c *= .62+.5*big+.3*fine; fBump += (vec3(gn(vF*620.), gn(vF*620.+7.), gn(vF*620.+13.))-.5)*.7*near; float hem = smoothstep(.004, .002, abs(vF.x-.012))*step(0., vFN.z); c *= 1.-.55*hem; }
  else if(k == 12.){ c *= .5+mid; }
  else { c *= .88+.2*big; fRough += .16*(mid-.5); fBump += (vec3(fine, gn(vF*170.+7.), gn(vF*170.+13.))-.5)*.1*near; }
  c *= 1.-.12*smoothstep(.6,.95,n.y)*mid*step(.2, vCo.a)*step(k, 7.5); return c; }
// the creature: hide the colour of old casings, with a grain in it that runs along the limbs, drawn over bone; seat cloth grown into it round the hips; black rubber where it stands
vec3 beast(){ vec3 p = vO, n = normalize(vON); float r = floor(vLk.y*15.94+.01), px = length(fwidth(vO)), near = smoothstep(.0022, .0005, px), big = gn(p*9.+2.), mid = gn(p*34.), fine = gn(p*130.); fOcc = vLk.x; fFur = 0.; fMetal = 0.; vec3 c;
  if(r > 5.5 && r < 6.5){ fRough = .12; return vec3(.004,.0035,.004); }                                    // the buttons
  if(r > 4.5 && r < 5.5){ fRough = .3; return mix(vec3(.23,.17,.095), vec3(.09,.05,.025), smoothstep(.4,.8,mid))*mix(.4,1.,vLk.x); }
  if(r > 6.5){ fRough = .16; fBump += (vec3(gn(p*420.), gn(p*420.+7.), gn(p*420.+13.))-.5)*.5; return vec3(.016,.008,.009)*(.5+mid); }
  if(r > 3.5){ fRough = .3; return vec3(.012,.005,.005)*(.4+mid); }
  vec4 f = relief(tSkin, p*24., n), g = relief(tSkin, p*7.+.3, n); vec3 gp = r < .5 ? vec3(p.x*120., p.y*5.5, p.z*120.) : r < 1.5 ? vec3(p.x*70., p.y*9.+p.x*14., p.z*70.) : vec3(p.x*95.+sin(p.y*40.), p.y*13., p.z*95.); float gr = gn(gp), g2 = gn(gp*3.3+4.), line = smoothstep(.62,.8,gr*.7+g2*.3);
  c = mix(vec3(.205,.176,.128), vec3(.300,.262,.196), smoothstep(.2,.8,mid*.5+big*.5)); c = mix(c, vec3(.128,.094,.060), .55*line); c *= .80+.38*g2*near+.1; c = mix(c, vec3(.165,.105,.085), .45*smoothstep(.55,.85,gn(p*17.+9.)));   // grain, and blood somewhere under it
  float vein = pow(1.-abs(gn(p*vec3(46.,15.,46.)+big*2.)*2.-1.), 9.); c = mix(c, vec3(.105,.105,.112), vein*.45); c *= mix(.62,1.12,smoothstep(.25,.7,f.w))*mix(.7,1.1,smoothstep(.25,.7,g.w)); fRough = .52-.12*mid+.2*(.5-f.w); fBump += (f.xyz*.55+g.xyz*.5)*near; fBump += vec3(0.,0.,0.);
  if(r > .5 && r < 1.5){ // seat cloth, stapled to it once
    float e = p.y-1.475-.035*sin(atan(p.x,p.z)*3.+1.)-.03*(big-.5); float cl = smoothstep(.004,-.004,e); vec2 w = vec2(atan(p.x,p.z)*.11, p.y)*2400.; float wv = sin(w.x)*sin(w.y); vec3 cc = vec3(.026,.031,.040)*(.6+.7*big+.5*wv*near); cc = mix(cc, c*.5, smoothstep(.62,.72,gn(p*vec3(22.,34.,22.)))*.8); c = mix(c, cc, cl); fRough = mix(fRough,.95,cl); fBump *= 1.-.7*cl; fBump += cl*near*vec3(cos(w.x),cos(w.y),0.)*.12;
    c *= 1.-.6*exp(-pow(e/.0035,2.)); float st = step(abs(e+.006),.0055)*step(abs(fract(atan(p.x,p.z)*7.)-.5),.05); c = mix(c, vec3(.35,.36,.37), st); fMetal = st*.9; fRough = mix(fRough,.3,st); }
  if(r > 1.5 && r < 2.5){ // the hide of the head is sewn together down the middle and drawn into two buttons
    float se = abs(p.x+.0008*sin(p.y*300.)), up = smoothstep(-.02,.02,p.y-2.300)+step(p.z,-.02), s = exp(-pow(se/.0011,2.))*min(up,1.), t = step(.62,fract(p.y*170.+.3*step(0.,p.x)))*step(se,.0052)*step(.0008,se)*min(up,1.); c = mix(c, vec3(.03,.02,.014), max(s*.85, t*.8)); vec2 q = vec2(abs(p.x)-.031, p.y-2.288); float d = length(q), ray = .5+.5*cos(atan(q.y,q.x)*9.+.6); c *= 1.-step(0.,p.z)*(.55*smoothstep(.034,.012,d)*(.45+.55*ray)+.35*smoothstep(.016,.006,d)); }
  if(r > 1.5){ float lip = exp(-pow((p.y-2.2085)/.0075,2.))*smoothstep(.04,.08,p.z); c = mix(c, vec3(.075,.042,.036), .72*lip*(.6+.6*mid)); }
  c = mix(c, vec3(.0125,.0120,.0125)*(.7+.6*mid), smoothstep(.15,.6,vLk.z+.3*(mid-.5)*step(.02,vLk.z))); fRough = mix(fRough,.62,smoothstep(.2,.6,vLk.z)); c = mix(c, c*vec3(.42,.36,.32), (1.-smoothstep(.45,.95,vLk.x))*.9); return c; }`;
const LIT = /* glsl */`#include <lights_fragment_end>
  { float o = mix(.25, 1., fOcc); reflectedLight.directDiffuse *= o; reflectedLight.directSpecular *= fOcc*fOcc; reflectedLight.indirectDiffuse *= fOcc; reflectedLight.indirectSpecular *= fOcc*fOcc;
    float l = dot(reflectedLight.directDiffuse, vec3(.3,.6,.1)); reflectedLight.directDiffuse *= 1./(1.+l*mix(.9, .5*uSoft, fFur)); reflectedLight.directSpecular *= mix(.8, 1.-.4*uSoft, fFur); }`;      // light sinks in a little where it should glance off
function material(shell) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }), u = m.userData.u = shell ? {} : { uK: { value: new Float32Array(NP).fill(0) }, uAir: { value: new THREE.Vector4() }, uPush: { value: new THREE.Vector4(0, 1.4, 0.1, 0.13) }, uPushK: { value: 0 }, uHole: { value: 0 }, uCut: { value: 0 }, uDark: { value: 0 } }; m.name = shell ? 'fake still' : 'fake';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, U, { tSkin: { value: skinTexture() } }); let v = s.vertexShader;
    if (shell) v = v.replace('#include <common>', `#include <common>\nattribute vec4 aN, aC, aM, iA; attribute vec3 aP; uniform float uT; varying vec3 vO, vON, vF, vFN; varying vec4 vCo, vMa, vLk; varying float vK; varying mat3 vSM;`).replace('#include <begin_vertex>', `vec3 transformed = position; { float b = sin(uT*mix(1.35, 3.1, iA.y)+iA.x); b = b*.6+.4*b*b*b; transformed += normal.xyz*b*(.0016+.0058*iA.y)*iA.z; }\nvO = position; vON = normal.xyz; vF = aP; vFN = aN.xyz; vCo = vec4(aC.rgb*iA.w, aC.a); vMa = aM; vLk = vec4(1.,0.,0.,0.); vK = 1.;`).replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvSM = mat3(modelViewMatrix)*mat3(instanceMatrix);');
    else v = v.replace('#include <common>', '#include <common>\n' + BODY).replace('#include <beginnormal_vertex>', `${AT}\nvec3 objectNormal = normalize(mix(normal.xyz, aN.xyz, gKK)+vec3(0.,1e-5,0.));`).replace('#include <begin_vertex>', FORM + VARY).replace('#include <skinnormal_vertex>', CH('skinnormal_vertex') + '\nvSM = mat3(modelViewMatrix)*mat3(skinMatrix);').replace('#include <skinning_vertex>', CH('skinning_vertex') + '\nvG = transformed;');
    s.vertexShader = v; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + LOOK + (shell ? '' : FACE)).replace('#include <color_fragment>', shell ? 'diffuseColor.rgb = fake();' : `{ float e = vK*1.5-.5*gn(vO*55.)-.12; if(e > .75) diffuseColor.rgb = fake(); else if(e < .02) diffuseColor.rgb = beast(); else { vec3 a = fake(), ba = fBump; float ra = fRough, ma = fMetal; fBump = vec3(0.); vec3 b = beast(); float t = smoothstep(.3,.46,e), rim = 1.-smoothstep(.0,.05,abs(e-.36)); diffuseColor.rgb = mix(b, a, t)*(1.-.6*rim); fBump = mix(fBump, ba, t); fRough = mix(fRough, ra, t); fMetal = mix(fMetal, ma, t); fFur = t; } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(fRough, .05, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal+vSM*fBump*.55);' + (shell ? '' : '\nif(uPushK > .001 && vK > .5 && vFN.z > .5 && abs(vMa.y*15.94-8.) < .5){ vec2 q = (vF.xy-uPush.xy)/1.3; if(abs(vF.x) < .405 && abs(vF.y-LEAFY) < 1.) { float e = .004, h = behind(q); vec2 g = vec2(behind(q+vec2(e,0.))-h, behind(q+vec2(0.,e))-h)/e*1.15; normal = normalize(normal-vSM*vec3(g, 0.)); diffuseColor.rgb *= (1.-.8*clamp(-hollow(q)*uPushK*14., 0., 1.))*(1.-.35*clamp(length(g)-.35, 0., 1.)); } }')).replace('#include <lights_fragment_end>', LIT).replace('#include <opaque_fragment>', shell ? '#include <opaque_fragment>' : `if(uHole > .001) { // the door stands open on the dark: its leaf is the dark, and what reaches out of it is lost in it towards the elbow
        float h = vK > .5 ? (abs(vMa.y*15.94-8.) < .5 ? 0. : 1.) : smoothstep(.36, .07, min(.418-abs(vG.x), 2.045-vG.y)); outgoingLight *= mix(1., h, uHole); }
        if(uDark > .001 && vK < .5) { // away from the lamps it is an outline: hardly any skin, and an edge that holds what light there is
        float e = 1.-clamp(dot(normal, normalize(vViewPosition)), 0., 1.); outgoingLight = outgoingLight*mix(1., .22, uDark)+uDark*vec3(.075,.092,.087)*e*e*e; }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'fake' + (shell ? 1 : 0);
  const d = m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.onBeforeCompile = s => { Object.assign(s.uniforms, u, U); s.vertexShader = shell ? s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uLag;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 w = modelMatrix*(instanceMatrix*vec4(transformed, 1.)); w.xyz += uLag*clamp(w.y, 0., 2.); gl_Position = projectionMatrix*viewMatrix*w; }')      // the shadow comes a little late
    : s.vertexShader.replace('#include <common>', '#include <common>\n' + BODY).replace('#include <skinbase_vertex>', AT + '\n#include <skinbase_vertex>').replace('#include <begin_vertex>', FORM).replace('#include <skinning_vertex>', CH('skinning_vertex')); }; d.customProgramCacheKey = () => 'fake depth' + (shell ? 1 : 0); return m;
}

// ---------- the creature ----------
// Everything in its own space: left +x, up +y, facing +z; the group carries it about. at / qt: where each piece is and how it is turned.
const DOWN = V(0, -1, 0), UP = V(0, 1, 0), FWD = V(0, 0, 1), QI = new THREE.Quaternion(), _a = V(), _b = V(), _c = V(), _d = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const qe = (q, x, y, z) => q.setFromEuler(_e.set(x, y, z, 'YXZ')), frame = (y, z, out) => { _c.crossVectors(y, z); if (_c.lengthSq() < 1e-8) _c.set(1, 0, 0); _c.normalize(); _d.crossVectors(_c, y); return out.setFromRotationMatrix(_m.makeBasis(_c, y, _d)); };       // y up along a, z as near to b as it goes
const CALM = { up: 0, low: 0, reach: 0, squeeze: 0, roll: 0, sway: 1 };
class Creature {
  constructor(fear) {
    const S = this.S = build(), g = this.g = new THREE.BufferGeometry(); for (const k in S.base) g.setAttribute(k, S.base[k]); g.setIndex(S.idx); this.mat = material(false); this.u = this.mat.userData.u; this.fear = fear; this.wear('chair');
    this.bones = PARTS.map(p => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); const m = this.mesh = new THREE.SkinnedMesh(g, this.mat); m.bindMode = 'detached'; m.bind(new THREE.Skeleton(this.bones, PARTS.map(p => new THREE.Matrix4().makeTranslation(-p.at[0], -p.at[1], -p.at[2]))), new THREE.Matrix4());
    m.customDepthMaterial = this.mat.userData.depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'fake'; m.visible = false; fear.group.add(m);
    this.at = PARTS.map(p => V(...p.at)); this.qt = PARTS.map(() => new THREE.Quaternion()); this.bp = PARTS.map(() => V()); this.bq = PARTS.map(() => new THREE.Quaternion()); this.x = this.z = this.yaw = 0; this.y = 0; this.vel = V(); this.c = { ...CALM }; this.w = { ...CALM }; this.t = 0; this.gait = 0; this.going = false; this.speed = 0; this.open = 0; this.hy = this.hp = this.hr = 0; this.look = null; this.tilt = 0; this.jaw = this.jawTo = 0; this.breath = 0; this.bob = this.bobV = 0; this.twitch = {}; this.onStep = null; this.rest = PARTS.map(p => (p.par < 0 ? V(...p.at) : V(...p.at).sub(V(...PARTS[p.par].at))));
    this.foot = {}; for (const l of LIMBS) this.foot[l] = { p: V(), n: V(0, 1, 0), yaw: 0, from: V(), to: V(), t: -1, dur: 0.4, lift: 0, w: 1, grip: null, gk: 0, shut: 0 }; this.faceAt = V(0, 1.9, 0.2); this.keep = {}; this.head0 = 0;
  }
  // put on the form of a piece of furniture (the grid stays, only the second set of points is changed)
  wear(name) { if (this.shape?.name === name) return; const s = this.S.shapes[SHAPES[name].i]; this.shape = SHAPES[name]; for (const k of ['aP', 'aN', 'aC', 'aM']) this.g.setAttribute(k, s[k]); }
  show(on) { this.mesh.visible = on; }
  // stand there folded up as a piece of furniture: x, z, yaw are those of the furniture
  fold(name, x, z, yaw) { this.wear(name); const o = this.shape.out; this.fx = x; this.fz = z; this.x = x + Math.sin(yaw) * o; this.z = z + Math.cos(yaw) * o; this.yaw = yaw; this.open = 0; this.vel.set(0, 0, 0); this.speed = 0; this.going = false; this.keep = {}; this.hands = this.peer = null; this.slide = 0; this.plant(); this.solve(0); this.pose(); this.show(true); return this; }
  plant() { for (const l of LIMBS) { const f = this.foot[l]; this.home(l, f.p); f.t = -1; f.lift = 0; f.yaw = this.yaw; f.grip = null; f.gk = 0; f.n.set(0, 1, 0); } }
  out(x, y, z, o = V()) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return o.set(this.x + x * c + z * s, y, this.z - x * s + z * c); }
  into(p, o = V()) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = p.x - this.x, z = p.z - this.z; return o.set(x * c - z * s, p.y, x * s + z * c); }
  dirIn(d, o = V()) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return o.set(d.x * c - d.z * s, d.y, d.x * s + d.z * c); }
  home(l, o) { const c = this.c, u = c.up, leg = l[0] === 'l', s = l[1] === 'L' ? 1 : -1, n = 1 - 0.55 * c.squeeze; return leg ? this.out(s * lerp(0.4, 0.17, u) * lerp(n, 1, u), 0, lerp(-0.5 - 0.12 * c.low, s * 0.05 - 0.02, u), o) : this.out(s * 0.35 * n, 0, lerp(0.5 + 0.1 * c.low, 0.42, u), o); }
  // one clock for all: the left hand goes with the right foot. What stands, stands; the body goes over it
  steps(dt) {
    const v = Math.hypot(this.vel.x, this.vel.z), moving = v > 0.05, u = this.c.up, cyc = lerp(0.5 + 0.26 * v, 0.62 + 0.3 * v, u), duty = lerp(0.6, 0.5, clamp((v - 0.5) / 2.5)), fx = v > 0.01 ? this.vel.x / v : 0, fz = v > 0.01 ? this.vel.z / v : 0, T = this._t ||= V(); if (moving) this.gait = (this.gait + dt * v / cyc) % 1; this.going = moving;
    const turning = Math.abs(this.turnRate || 0) > 0.5;
    for (const l of LIMBS) { const f = this.foot[l], leg = l[0] === 'l', ph = (this.gait + { aL: 0.04, lR: 0, aR: 0.54, lL: 0.5 }[l]) % 1; f.w = leg ? 1 : 1 - ss(0.35, 0.8, u); if (f.grip) { f.t = -1; continue; } this.home(l, T);
      if (f.t < 0) { const e = Math.hypot(f.p.x - T.x, f.p.z - T.z), tw = Math.abs(wrap(this.yaw - f.yaw)), busy = LIMBS.filter(k => this.foot[k].t >= 0).length; if (moving ? (ph >= duty && ph < duty + 0.22) || e > cyc * 0.55 + 0.16 : (e > 0.09 || tw > 0.4) && busy < (turning ? 2 : 1)) { f.t = 0; f.from.copy(f.p); f.yaw0 = f.yaw; f.dur = moving ? clamp((1 - duty) * cyc / v * 0.95, 0.12, 0.6) : 0.34; } }
      if (f.t >= 0) { f.t += dt / f.dur; const q = clamp(f.t), rem = Math.max(0, 1 - f.t) * f.dur, k = lerp(q, ss(0, 1, q), 0.75); f.to.copy(T).addScaledVector(this.vel, rem); if (moving) { f.to.x += fx * cyc * duty * 0.5; f.to.z += fz * cyc * duty * 0.5; } f.p.lerpVectors(f.from, f.to, k); f.lift = Math.sin(PI * q ** 0.8) * (0.07 + 0.045 * Math.min(v, 3) + (moving ? 0 : 0.02)); f.shut = Math.sin(PI * clamp(q * 1.15)); f.yaw = f.yaw0 + wrap(this.yaw - f.yaw0) * ss(0, 1, q); if (f.t >= 1) { f.t = -1; f.lift = f.shut = 0; f.p.copy(f.to); f.yaw = this.yaw; this.bobV -= (leg ? 0.16 : 0.12) * (0.5 + 0.35 * v); if (f.w > 0.5) this.onStep?.(f.p, v, l); } } }
    this.speed = damp(this.speed, v, 8, dt);
  }
  // two bones to a point. rest: which way the joint bends in the resting body
  ik(hip, tgt, L, pole, rest, i, j) { const d = _a.subVectors(tgt, hip); let l = d.length() || 1e-6; d.divideScalar(l); l = clamp(l, 0.1, (L.U + L.F) * 0.997); const c = clamp((L.U * L.U + l * l - L.F * L.F) / (2 * L.U * l), -1, 1), h = L.U * Math.sqrt(1 - c * c), p = _b.copy(pole).addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.copy(rest); p.normalize(); const k = this.at[j].copy(hip).addScaledVector(d, L.U * c).addScaledVector(p, h), e = V().copy(hip).addScaledVector(d, l), z = p.clone().multiplyScalar(rest.z); this.at[i].copy(hip); frame(V().subVectors(hip, k).normalize(), z, this.qt[i]); frame(V().subVectors(k, e).normalize(), z, this.qt[j]); return e; }
  child(i, q) { const p = PARTS[i].par; this.at[i].copy(this.rest[i]).applyQuaternion(this.qt[p]).add(this.at[p]); if (q) this.qt[i].copy(q); return this.at[i]; }
  // the living pose
  solve(dt) {
    const c = this.c, u = c.up, t = this.t, G = this.gait * TAU, sp = clamp(this.speed / 1.5), F = this.foot, br = Math.sin(this.breath), id = c.sway * (1 - sp), slow = Math.sin(t * 0.53) * 0.6 + Math.sin(t * 0.31 + 2) * 0.4;
    // pelvis between the feet that carry it
    const fL = this.into(F.lL.p), fR = this.into(F.lR.p), py = lerp(0.7 - 0.24 * c.low - 0.05 * sp, 1.13 - 0.2 * c.low, u) + this.bob + 0.012 * br, pz = lerp(-0.34, -0.03, u) + 0.012 * id * slow, px = (fL.x + fR.x) * 0.15 * (1 - sp) + 0.022 * id * Math.sin(t * 0.41) + 0.03 * sp * u * Math.sin(G); this.at[0].set(px, py + 0.014 * sp * Math.sin(G * 2), pz);
    const lean = lerp(1.36, 0.26 + 0.12 * sp, u), bend = lerp(0.1, 0.3, u) + 0.12 * c.reach, tw = 0.10 * sp * Math.sin(G + 0.6) + 0.05 * id * slow, rl = 0.09 * sp * Math.sin(G) + c.roll * 0.4;
    qe(this.qt[0], lean, tw * -0.8, rl); this.child(1, qe(_q, lean + bend * 0.35 + 0.04 * br * (1 - u), tw * 0.3, rl * 0.3)); this.child(2, qe(_q, lean + bend + 0.03 * br, tw, -rl * 0.6 + c.roll * 0.6));
    // the head looks, and comes a little after itself; now and then it tips over like something that is not used to having one
    const nk = this.child(3), L = this.look && this.into(this.look, _d.set(0, 0, 0)); let hy = 0, hp = 0; if (L) { hy = clamp(Math.atan2(L.x - nk.x, L.z - nk.z), -1.7, 1.7); hp = clamp(Math.atan2(nk.y + 0.28 - L.y, Math.max(0.2, Math.hypot(L.x - nk.x, L.z - nk.z))), -0.9, 0.95); } const kk = dt ? 1 - Math.exp(-(this.turnHead || 5) * dt) : 1; this.hy += (hy - this.hy) * kk; this.hp += (hp - this.hp) * kk; this.hr += (this.tilt - this.hr) * (dt ? 1 - Math.exp(-4 * dt) : 1);
    const np = lerp(0.85, 0.72 + 0.22 * c.reach, u); qe(this.qt[3], np + this.hp * 0.35, this.hy * 0.55 + 0.02 * slow, this.hr * 0.5); this.child(4, qe(_q, this.hp + 0.03 * br + (this.nod || 0), this.hy, this.hr)); this.faceAt.copy(this.at[4]).add(_a.set(0, 0.11, 0.12).applyQuaternion(this.qt[4])); this.child(5, this.qt[4]); _a.set(0, -0.012 * this.jaw, 0.135 * this.jaw).applyQuaternion(this.qt[4]); this.at[5].add(_a); this.child(6, _q.copy(this.qt[4]).multiply(qe(_q2, 0.1 + 0.25 * this.jaw * (1 + 0.3 * Math.sin(t * 3.1)), 0.18 * Math.sin(t * 2.3) * this.jaw, 0))); this.at[6].add(_a.set(0, 0, 0.05 * ss(0.4, 1, this.jaw)).applyQuaternion(this.qt[4]));
    for (const l of LIMBS) {
      const leg = l[0] === 'l', s = l[1] === 'L' ? 1 : -1, f = F[l], iU = ID[l + 'U'], iF = iU + 1, iP = iU + 2, D = leg ? LEG : ARM, hip = this.child(iU).clone(), free = 1 - f.w, tgt = V(), n = V(0, 1, 0); let ya = f.yaw - this.yaw, splay = 1.24, drop = 0.36;
      this.into(f.p, tgt); tgt.y += f.lift + TIP; const pole = leg ? V(s * lerp(0.75, 0.3, u) * (1 - 0.7 * c.squeeze), lerp(1.2, 0.15, u), lerp(0.35, 1, u)) : V(s * lerp(0.8, 0.35, u) * (1 - 0.7 * c.squeeze), lerp(1.25, -0.3, u), lerp(-0.3, -1, u)); splay = lerp(splay, 0.62, f.shut); drop = lerp(drop, 0.1, f.shut);
      if (free > 0) { // arms that hang, too long, the fingers together like a bud
        const sw = Math.sin(G + (s > 0 ? PI : 0) + 0.5) * 0.1 * sp, hang = V(s * (0.13 + 0.02 * id * Math.sin(t * 0.6 + s)), -0.9 + 0.015 * br, 0.14 + sw + 0.03 * id * Math.sin(t * 0.47 + s * 2)).add(hip), rc = c.reach; if (rc > 0 && this.look) { const g = V(L.x, L.y - 0.25, L.z).sub(hip), d = g.length(); g.multiplyScalar(Math.min(0.92, d - 0.18) / d); g.x += s * 0.17; g.y += 0.05 * Math.sin(t * 1.7 + s); hang.lerp(g.add(hip), rc); }
        tgt.lerp(hang, free); n.lerp(_a.subVectors(hip, hang).normalize().lerp(UP, 0.35), free).normalize(); splay = lerp(splay, lerp(0.2 + 0.05 * Math.sin(t * 0.8 + s), 0.95 + 0.12 * Math.sin(t * 2.1 + s), rc), free); drop = lerp(drop, lerp(-0.12, 0.25, rc), free); ya = lerp(ya, 0, free); }
      if (f.grip) f.gk = Math.min(1, f.gk + (dt || 0) * (f.grip.rate || 2.6)); if (f.grip && f.gk > 0) { const g = f.grip, k = ss(0, 1, f.gk), q = this.into(g.p, V()); this.dirIn(g.n, _a); q.addScaledVector(_a, TIP + 0.12 * Math.sin(PI * f.gk) * (g.arc ?? 1)); tgt.lerp(q, k); n.lerp(_a, k).normalize(); splay = lerp(splay, g.splay ?? 1.24, k); drop = lerp(drop, g.drop ?? 0.36, k); if (g.pole) pole.lerp(this.dirIn(g.pole, _b), k); f.w = Math.max(f.w, 0); }
      const end = this.ik(hip, tgt, D, pole, leg ? FWD : BACK, iU, iF); this.at[iP].copy(end); const a = V(Math.sin(ya), 0, Math.cos(ya)); if (Math.abs(n.y) < 0.6) a.set(0, 1, 0); frame(n, a, this.qt[iP]); const tn = V().subVectors(this.at[iF], end).normalize(); if (tn.dot(n) < 0.35) this.qt[iP].premultiply(_q.setFromUnitVectors(n, n.clone().lerp(tn, 0.4).normalize()));
      for (let i = 0; i < 5; i++) { const k = iP + 1 + i * 2, az = PARTS[k].a, w = this.tw(l, i, t), e = splay * (1 + 0.05 * Math.sin(i * 2.4 + t * 0.7)) + w, ax = _a.set(-Math.cos(az), 0, Math.sin(az)), q1 = _q.setFromAxisAngle(ax, e); this.child(k, _q2.copy(this.qt[iP]).multiply(q1)); q1.setFromAxisAngle(ax, drop - e + w * 0.6 + e * 0.0); this.child(k + 1, _q2.copy(this.qt[k]).multiply(q1)); }
    }
  }
  // fingers that are never quite still
  tw(l, i, t) { const a = Math.sin(t * 1.9 + i * 1.7 + (l === 'aL' ? 0 : 2.6)); return this.foot[l].w > 0.5 && !this.foot[l].grip ? 0 : 0.09 * Math.max(0, a) ** 3 * this.c.sway; }
  // between the furniture (open 0) and the creature (open 1), each joint in its turn
  pose() {
    const S = this.shape, F = S.F, O = S.order, op = this.open, K = this.u.uK.value, oz = -S.out;
    for (const p of PARTS) {
      const i = p.i, e = F[p.n], o = this.keep[p.n] ?? (p.l ? (p.l[0] === 'a' ? O.a ?? 0.1 : O.l ?? 0.4) + (p.l[1] === 'L' ? 0 : 0.07) + (p.n[2] === 'U' ? 0 : p.n[2] === 'F' ? 0.05 : p.n[2] === 'P' ? 0.09 : 0.12) : i < 3 ? (O.t ?? 0.3) + i * 0.06 : i === 3 ? (O.h ?? 0.7) - 0.05 : (O.h ?? 0.7) + (i - 4) * 0.05), d = 0.42, q = clamp((op * (1 + d) - o * 1.0) / d), k = op >= 1 ? 1 : q < 1 ? ss(0, 1, q) + 0.09 * Math.sin(PI * q) * q : 1, B = this.bones[i].matrixWorld;
      if (p.par < 0) { _a.copy(e.p); _a.z += oz; this.bp[i].lerpVectors(_a, this.at[i], k); this.bq[i].copy(e.q).slerp(this.qt[i], k); }
      else { const j = p.par, f = F[PARTS[j].n]; _q.copy(f.q).invert(); _a.subVectors(e.p, f.p).applyQuaternion(_q); _q.multiply(e.q); _q2.copy(this.qt[j]).invert(); _b.subVectors(this.at[i], this.at[j]).applyQuaternion(_q2); _q2.multiply(this.qt[i]); this.bp[i].lerpVectors(_a, _b, k).applyQuaternion(this.bq[j]).add(this.bp[j]); _q.slerp(_q2, k); this.bq[i].copy(this.bq[j]).multiply(_q); }
      K[i] = this.hold?.[p.n] ?? 1 - ss(0.12, 0.8, q); B.compose(this.bp[i], this.bq[i], ONE);
    }
  }
  // Four hands from behind the frame of a door that stands open. The wall is still its own; only the forearms and hands are taken out of it. n: how many seconds since the first one came
  clutch(n) {
    const K = this.u.uK.value, S = this._cs ||= V(), Z = this._cz ||= V(0, 0, 1), H = 1.3, set = (i, p, d, l, h = H) => { frame(_a.copy(d).negate(), Z, _q); this.bones[i].matrixWorld.compose(p, _q, S.set(h, l, h)); K[i] = 0; };
    for (const k of ['belly', 'aRU']) { const i = ID[k]; this.bones[i].matrixWorld.compose(this.bp[i], this.bq[i], S.setScalar(1e-3)); }      // what is screwed to the leaf goes with it
    for (const [l, ex, ey, lx, ly, u, t0, E] of GRIPS) {
      const T = n - t0, q = ss(0, 0.55, T), iP = ID[l + 'P'], leg = l[0] === 'l', hid = 1 - q, breath = 0.005 * Math.sin(this.t * 1.3 + t0 * 3), e = V(...E), at = (a, w, z) => ex ? V(ex * (0.418 + a), u + w, z) : V(u + w, 2.045 + a, z), tilt = 0.035 * (ex ? Math.sign(u - E[1]) : -1);
      const W = at(-0.105 - 0.26 * hid, 0, 0.034 + breath), N = at(0.004 - 0.26 * hid, tilt, 0.056 + breath), d = V().subVectors(W, e), L = d.length(); set(ID[l + 'F'], e, d.divideScalar(L), L / (leg ? LEG : ARM).F, leg ? 1 : 1.15);
      const D = V().subVectors(N, W), M = D.length(); D.divideScalar(M); set(iP, W, D, M / 0.09); const X = V(D.x, D.y, 0).normalize(), Y = V(-X.y, X.x, 0);      // X: the way the hand points, Y: across it
      for (let i = 0; i < 5; i++) { // each finger is held up for a while, and comes down after the one before it
        const g = T - 0.6 - 0.2 * i - 0.07 * ((i * 3) % 4), down = ss(0, 0.16, g) - 0.1 * Math.sin(PI * clamp((g - 0.16) / 0.25)), tap = Math.max(0, Math.sin((n + t0 * 1.7 - i * 0.16) * 1.9)) ** 14 * (i < 4 ? 0.4 : 0) * ss(2, 3, T), up = clamp(1 - down + tap), j = i - 2, thumb = i === 4, f = (thumb ? 0.72 : j * 0.13) + 0.04 * Math.sin(i * 2.6 + t0 * 5), len = H * [1.08, 1.2, 1.24, 1.12, 0.8][i];
        const dir = (a, z, f) => V().addScaledVector(X, Math.cos(f) * a).addScaledVector(Y, Math.sin(f) * a).setZ(z).normalize(), r = N.clone().addScaledVector(Y, j * 0.021).addScaledVector(X, thumb ? -0.03 : -0.006 * j * j), d1 = dir(1, lerp(0.1, 1.2, up), f), m = r.clone().addScaledVector(d1, FP * len), d2 = dir(lerp(0.75, 1, up), lerp(-0.62, 0.45, up), f * 0.6); set(iP + 1 + i * 2, r, d1, len); set(iP + 2 + i * 2, m, d2, len); }
    }
  }
  // Hands that hang over an edge from behind it, and a head there: what holds the piece is a piece of furniture still. Each hand { l, x, y, z: the edge, s: which side you are on, n: seconds, off: how far gone again, grab: closes round what lies on it }
  drape() {
    const K = this.u.uK.value, S = this._cs ||= V(), Z = this._cz ||= V(0, 0, 1), oz = -this.shape.out, set = (i, p, d, l, h) => { frame(_a.copy(d).negate(), Z, _q); this.bones[i].matrixWorld.compose(p, _q, S.set(h, l, h)); K[i] = 0; };
    if (this.slide) for (const k of ['pelvis', 'aRF', 'aRP']) { const i = ID[k]; this.bones[i].matrixWorld.compose(_a.copy(this.bp[i]).add(_b.set(0, 0, this.slide)), this.bq[i], ONE); }
    for (const h of this.hands || []) {
      const { l, s } = h, H = h.H || 1.15, iP = ID[l + 'P'], T = h.n, off = h.off || 0, g0 = h.grab || 0, hid = 1 - ss(0, 0.6, T) * (1 - ss(0.45, 1, off)), z = h.z + oz, br = 0.004 * Math.sin(this.t * 1.4 + h.x * 9), y = h.y - 0.34 * hid + br, Y0 = V(h.x, y - 0.075, z - s * 0.052), N = V(h.x + 0.01, y + 0.022, z + s * 0.018), e = V(h.x * 0.55, Math.min(h.y - 0.4, y - 0.42), z - s * 0.06), d = V().subVectors(Y0, e), L = d.length();
      set(ID[l + 'F'], e, d.divideScalar(L), L / (l[0] === 'l' ? LEG : ARM).F, l[0] === 'l' ? 0.9 : 1.05); const D = V().subVectors(N, Y0), M = D.length(); set(iP, Y0, D.divideScalar(M), M / 0.09, H);
      for (let i = 0; i < 5; i++) { // up behind the edge first, then down on it, one after another
        const g = T - 0.75 - 0.23 * i - 0.09 * ((i * 3) % 4), down = (ss(0, 0.17, g) - 0.12 * Math.sin(PI * clamp((g - 0.17) / 0.25))) * (1 - ss(0.05 * i, 0.25 + 0.05 * i, off)), tap = Math.max(0, Math.sin((this.t - i * 0.17) * 1.7 + h.x * 7)) ** 16 * (i < 4 ? 0.35 : 0) * ss(2.4, 3.2, T) * (1 - g0), up = clamp(1 - down + tap), j = i - 2, f = j * 0.14 + 0.05 * Math.sin(i * 2.6 + h.x * 5), len = H * [1.0, 1.16, 1.22, 1.1, 0.8][i], gr = ss(0.12 * i / 4, 0.55 + 0.45 * i / 4, g0);
        const d1 = V(f, lerp(lerp(-0.9, 1, up), 0.62, gr), s * lerp(lerp(0.5, 0.22, up), 0.75, gr)).normalize(), d2 = V(f * 0.5, lerp(lerp(-1, 0.95, up), 0.5, gr), s * lerp(lerp(-0.1, 0.3, up), -0.85, gr)).normalize(), r = N.clone(); r.x += j * 0.022; const m = r.clone().addScaledVector(d1, FP * len); set(iP + 1 + i * 2, r, d1, len, H); set(iP + 2 + i * 2, m, d2, len, H); }
    }
    const P = this.peer; if (P && P.k > 0) { const i = ID.head, k = ss(0, 1, P.k), L = this.look && this.into(this.look, V()) || V(0, 1.6, 2), at = V(P.x, P.y, P.z + oz), yaw = Math.atan2(L.x - at.x, L.z - at.z), q = qe(new THREE.Quaternion(), clamp(Math.atan2(at.y + 0.12 - L.y, Math.hypot(L.x - at.x, L.z - at.z)), -0.6, 0.6) + (P.nod || 0), yaw, P.tilt || 0), jaw = P.jaw || 0; at.lerpVectors(this.bp[i], at, k); const Q = this.bq[i].clone().slerp(q, k); this.bones[i].matrixWorld.compose(at, Q, ONE); K[i] = 1 - k;
      for (const [n, o] of [['jaw', [0, -0.012 * jaw, 0.135 * jaw]], ['tongue', [0, 0, 0]]]) { const m = ID[n], v = V(...o).add(this.rest[m]); if (n === 'tongue') v.add(this.rest[ID.jaw]); this.bones[m].matrixWorld.compose(v.applyQuaternion(Q).add(at), Q, S.setScalar(n === 'tongue' || k < 0.25 ? 1e-3 : 1)); K[m] = 0; } }
  }
  update(dt) {
    this.t += dt; const c = this.c, w = this.w; for (const k in c) c[k] = damp(c[k], w[k], k === 'up' ? 3.2 : 5, dt); this.breath += dt * (2.0 + 2.2 * clamp(this.speed / 2)); this.jaw = damp(this.jaw, this.jawTo, this.jawRate || 7, dt); this.bobV += (-this.bob * 170 - this.bobV * 17) * dt; this.bob += this.bobV * dt;
    this.x += this.vel.x * dt; this.z += this.vel.z * dt; this.steps(dt); this.solve(dt); this.pose(); if (this.grips > 0) this.clutch(this.grips); const dr = this.hands || this.peer || this.slide; this.u.uCut.value = dr ? 1 : 0; if (dr) this.drape(); this.u.uAir.value.set(Math.sin(this.breath), Math.sin(this.breath), 0, 0); const g = this.fear.group; g.position.set(this.x, this.y, this.z); g.rotation.y = this.yaw;
  }
  // the pose when it has somebody: the group stands in the camera and looks where it looks. The face is z in front of you, turned to you; everything else becomes the case round you (k 0 open .. 1 shut)
  shut(k, z) {
    const F = caseAt(k), K = this.u.uK.value, turn = _q2.setFromAxisAngle(UP, PI).clone(), f = this.faceAt, on = ss(0.02, 0.3, k), P_ = this._sp ||= PARTS.map(() => V()), Q_ = this._sq ||= PARTS.map(() => new THREE.Quaternion()), S = V();
    for (const p of PARTS) { const i = p.i; P_[i].set(f.x - this.at[i].x, this.at[i].y - f.y, z + f.z - this.at[i].z); Q_[i].copy(turn).multiply(this.qt[i]); }
    for (const p of PARTS) { const i = p.i, e = F[p.n]; let s = 1; K[i] = 0; if (e) { P_[i].lerp(e.p, on); Q_[i].slerp(e.q, on); K[i] = ss(0.25, 0.85, on); } else if (p.l) { s = p.l[0] === 'l' ? Math.max(1e-3, 1 - on * 1.3) : 1; } this.bp[i].copy(P_[i]); this.bq[i].copy(Q_[i]); this.bones[i].matrixWorld.compose(P_[i], Q_[i], S.setScalar(s)); }
    // its hands stay on the edges of the two doors
    const a = 1.9 * (1 - k); for (const [l, e] of [['aL', 1], ['aR', -1]]) { const w = ID[l + 'P'], q = this._sh ||= V(), r = _q.copy(Q_[w]).invert().clone(), o = P_[w].clone(), hq = new THREE.Quaternion().setFromEuler(new THREE.Euler(PI / 2 - 0.5, 0, e * -0.5, 'YXZ')); q.set(e * (0.36 - Math.cos(a) * 0.36 + 0.035), -0.1 - 0.12 * e, 0.4 + Math.sin(a) * 0.36 + 0.09); q.lerpVectors(o, q, on); const h = Q_[w].clone().slerp(hq, on); for (let i = w; i < w + 11; i++) { const rel = _a.subVectors(P_[i], o).applyQuaternion(r).applyQuaternion(h).add(q), rq = r.clone().multiply(Q_[i]).premultiply(h); this.bones[i].matrixWorld.compose(rel, rq, ONE); K[i] = 0; } }
  }
}
const BACK = V(0, 0, -1), ONE = V(1, 1, 1);
// clutch(): which hand, over which edge of the opening (ex, ey), which way its fingers spread (lx, ly), where along that edge, when, and where the elbow is lost in the dark
const GRIPS = [['aL', 1, 0, 0, 1, 1.52, 0, [-0.02, 1.16, 0.012]], ['aR', -1, 0, 0, 1, 1.12, 1.1, [0.03, 1.5, 0.016]], ['lL', 0, 1, 1, 0, -0.16, 2.1, [0.03, 1.55, 0.012]], ['lR', -1, 0, 0, 1, 0.4, 3, [0.02, 0.72, 0.014]]];
// when a piece lets go in glance(), 0 first: the head and the arms are out, the rest is still what it was
const late = L => Object.fromEntries(L.map(n => [n, 3])), GLANCE = { chair: { neck: 0, head: 0, jaw: 0, tongue: 0, ...late(['pelvis', 'belly', 'lLU', 'lRU', 'lLF', 'lRF', 'lLP', 'lRP', ...[0, 1, 2, 3, 4].flatMap(i => ['lL' + i, 'lL' + i + 't', 'lR' + i, 'lR' + i + 't'])]) } }; GLANCE.boxes = GLANCE.chair; GLANCE.cooler = GLANCE.copier = GLANCE.coat = GLANCE.cabinet = { neck: 0, head: 0, jaw: 0, tongue: 0, ...late(['chest', 'pelvis', 'belly', 'lLU', 'lRU', 'lLF', 'lRF', 'lLP', 'lRP']) };

// ---------- where things stand ----------
const NAV = 0.25, NX = Math.ceil(43 / NAV), NZ = Math.ceil(20 / NAV), cell = (x, z) => Math.floor(x / NAV) + Math.floor(z / NAV) * NX, BODY_R = 0.25, PAD = 0.06, PASS = 0.58, HOME = [22.6, 16.5], NOT = ['hr', 'exit', 'toilets'], MOST = 16;
const CREAKS = new Set(['chair_creak', 'chair_roll', 'fake_shift']);
let CAUGHT = 0; const LEAF = 1.6 - 1.024;      // the leaf of a door is the chest: its points are counted from there
const SKIN = { chair: 'fabric', coat: 'fabric', cabinet: 'metal', cooler: 'plastic', copier: 'metal', boxes: 'panel' }, USE = { door: 'Open', cabinet: 'Open', cooler: 'Drink', coat: 'Take the coat', chair: 'Sit down', copier: 'Open', boxes: 'Look inside' };
// the first ones, each beside the real thing it is a copy of. [shape, x, z, yaw]: a door beside the door of the archive, a second cooler, a sixth cabinet, a chair nobody sits on
const SEAT = { n: 'chair', x: 22.35, z: 11.88, yaw: 0.1 };
const FIRST = [['door', 9.55, 13.4, PI], ['chair', 8.9, 11.92, 0.12], ['cooler', 0.32, 6.35, PI / 2], ['cabinet', 3.5, 11.05, PI], ['door', 23.5, 6.5, PI], ['chair', 15.6, 5.3, -1.2], ['coat', 25.62, 18.5, -2.3], ['chair', 5.3, 5.75, 2.6]];
const WISH = { 2: [['door', 4], ['chair', 5], ['coat', 3], ['cabinet', 2], ['boxes', 3], ['cooler', 1], ['copier', 1]], 3: [['door', 8], ['chair', 5], ['coat', 5], ['cabinet', 4], ['boxes', 4], ['cooler', 2], ['copier', 2]] };
// flat walls where a false door has room: no hole, no window, nothing in front
const FACES = P.WALLS.filter(w => !['exitNorth', 'exitSouth', 'exitEnd', 'kitchenToilets', 'toiletsArchive', 'hrMeeting', 'hrBossWest'].includes(w.id)).flatMap(w => (w.out ? [w.at < 1 ? 1 : -1] : [1, -1]).map(side => ({ w, side, at: w.at + side * P.T / 2, yaw: w.axis === 'x' ? (side > 0 ? 0 : PI) : side * PI / 2 })));

export class Fake extends Fear {
  // the forms take a while to work out: while the game loads, not while the page waits for the nightmares
  static load() { return [() => new Promise(r => setTimeout(() => { build(); r(); }, 0))]; }
  constructor(scene, assets, world) {
    super(scene, assets, world, INFO); const t0 = performance.now(); U.tDoor.value = world.M.leaf?.map; U.tWall.value = world.M.paint?.map; this.c = new Creature(this); this.sm = material(true); this.st = {};
    for (const n of NAMES) { const g = this.c.S.shapes[SHAPES[n].i].still; if (!g || n === 'gate') continue; const G = new THREE.BufferGeometry(); for (const k in g.attributes) G.setAttribute(k, g.attributes[k]); G.setIndex(g.index); G.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4)); const m = new THREE.InstancedMesh(G, this.sm, MOST); m.count = 0; m.visible = false; m.customDepthMaterial = this.sm.userData.depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'fake ' + n; this.group.parent.add(m); this.st[n] = m; }
    this.c.onStep = (p, v) => this.snd('fake_step', p, 0.35 + 0.25 * Math.min(v, 3), rnd(0.9, 1.12)); this.things = []; this.creakAt = -99; this.met = this.hid = null; this.hand = openHand(window.G?.player); this.blank(); this.ms = performance.now() - t0;
  }
  blank() { Object.assign(this, { m: 'away', T: 0, D: 0, s: null, own: false, anger: 0, wait: 0, hopT: 2, seenT: 0, lookT: 0, wish: [], wishT: 0, castT: 0, turnT: 1, swell: null, way: null, wayT: 0, lost: 0, cam: null, held: false, got: 0, letT: 0, g0: null, grabT: 0, fc: null, nextT: 0, creakT: 0, asked: -9, touched: false, faceT: 0, gone: false, breathT: 3, going: null, unseen: true, moreT: 20, allT: 0, all: false, hrT: 0, stare: {}, ajarT: 0, reach: 0, home: null, askT: 0, folT: 9, folN: 0, gl: null, glDone: false, HT: 0, glT: 0, fx0: 41.7, lx: null, op: 0, held0: null, pkN: 0, pre: false, pre2: false, preT: 0, rose: false, slid: false, heldT: 0, backK: 0 }); }

  // ---------- small help ----------
  // Of what creaks and rolls there is one in twelve seconds, whoever makes it: otherwise it means nothing. must: the warning of the one that is being touched
  snd(n, at, gain = 1, rate = 1, must = false) { if (CREAKS.has(n) && this.G) { const t = this.G.t; if (!must && t >= this.creakAt && t - this.creakAt < 12) return null; this.creakAt = t; } return this.G?.audio?.play(n, at ? { pos: { x: at.x, y: at.y ?? 0.6, z: at.z }, gain, rate } : { gain, rate }); }
  loop(n, k) { this.G?.audio?.set?.(n, k); }
  get G() { return this.world.G || window.G; }                 // on a retry the story speaks to it before the first frame, and world.G is not there yet
  get P() { return this.G.player; }
  far(q) { const p = this.P.pos; return Math.hypot(q.x - p.x, q.z - p.z); }
  // from the player to the edge of what a thing stands on (0: inside). lx, lz: the player as the thing sees them
  edge(q) { const p = this.P.pos, [w, d] = SHAPES[q.n].foot, c = Math.cos(q.yaw), s = Math.sin(q.yaw), x = p.x - q.x, z = p.z - q.z; q.lx = x * c - z * s; q.lz = x * s + z * c; return Math.hypot(Math.max(0, Math.abs(q.lx) - w / 2), Math.max(0, Math.abs(q.lz) - d / 2)); }
  // could any of it be in the picture? Wider than the picture is, and asked of its middle, top, foot and sides
  inView(n, x, z, r = 40) {
    const G = this.G, e = G.player.eye, W = this.world, f = G.camera.getWorldDirection(this._f ||= V()), h = SHAPES[n].h, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1e-3; if (d > r) return false; if (d > 1.2 && (dx * f.x + dz * f.z) / d < 0.28 * Math.hypot(f.x, f.z)) return false; const sx = -dz / d * 0.36, sz = dx / d * 0.36, o = n === 'door' ? 0.12 : 0, ax = x - dx / d * o, az = z - dz / d * o;
    for (const [a, y] of [[0, h * 0.6], [0, h * 0.97], [1, h * 0.5], [-1, h * 0.5], [0, 0.12], [1.3, h * 0.9], [-1.3, h * 0.9]]) if (!W.blocked(e.x, e.y, e.z, ax + sx * a, y, az + sz * a, 'sight')) return true; return false;
  }

  // ---------- does it fit there ----------
  // The floor as cells, every door open but the one of the server room, which is locked all night: the only way in there is the back. wide: also without the PASS round everything false
  floor() { const F = (this._F ||= new Uint8Array(NX * NZ)), W = this.world; F.set(W.nav()); for (const w of P.WALLS) for (const o of w.open) if (o.kind === 'door' && o.id && !['out', 'last', 'server'].includes(o.id)) { const a = [o.u0 + 0.28, o.u1 - 0.28], b = [w.at - 0.5, w.at + 0.5]; w.axis === 'x' ? W._fill(F, ...a, ...b, 1) : W._fill(F, ...b, ...a, 1); } for (const q of [...this.things, this.s]) if (q?.on && !SHAPES[q.n].wall) this.stamp(F, q); return F; }
  box(q, r) { const [w, d] = SHAPES[q.n].foot, c = Math.abs(Math.cos(q.yaw)), s = Math.abs(Math.sin(q.yaw)), k = q.n === 'chair' ? 0.86 : 1, hx = (q.n === 'coat' ? w : (w * c + d * s) * k) / 2 + r, hz = (q.n === 'coat' ? w : (w * s + d * c) * k) / 2 + r; return { x0: q.x - hx, x1: q.x + hx, z0: q.z - hz, z1: q.z + hz }; }
  stamp(F, q) { const b = this.box(q, PASS); this.world._fill(F, b.x0, b.x1, b.z0, b.z1, 0); }
  flood(F, x, z, D = (this._D ||= new Int16Array(NX * NZ))) { D.fill(-1); const Q = this._Q ||= new Int32Array(NX * NZ); let s = cell(x, z), n = 0, i = 0; if (!F[s]) { let b = 1e9; const ci = s % NX, cj = Math.floor(s / NX); s = -1; for (let j = Math.max(0, cj - 5); j <= Math.min(NZ - 1, cj + 5); j++) for (let k = Math.max(0, ci - 5); k <= Math.min(NX - 1, ci + 5); k++) if (F[k + j * NX]) { const d = (k - ci) ** 2 + (j - cj) ** 2; if (d < b) { b = d; s = k + j * NX; } } if (s < 0) return D; } Q[n++] = s; D[s] = 0; while (i < n) { const c = Q[i++], v = D[c] + 1; for (const o of [c - 1, c + 1, c - NX, c + NX]) if (o >= 0 && o < D.length && F[o] && D[o] < 0) { D[o] = v; Q[n++] = o; } } return D; }
  // free of everything that stands there, away from doors, and nothing may be cut off by it
  fits(q, tight = false) {
    const W = this.world, r = P.roomAt(q.x, q.z), S = SHAPES[q.n]; if (!r || NOT.includes(r.id)) return false; if (S.wall) return this.doorFits(q); if (r.id === 'passage') return false; const b = this.box(q, 0.02); if (b.x0 < r.x0 || b.x1 > r.x1 || b.z0 < r.z0 || b.z1 > r.z1) return false;
    for (const c of W.around(b.x0, b.z0, b.x1, b.z1)) if (c !== this.s?.c && c.solid && c.y0 < S.h + 0.1 && c.y1 > 0.1 && c.x0 < b.x1 && c.x1 > b.x0 && c.z0 < b.z1 && c.z1 > b.z0) return false;
    for (const t of this.things) if (t !== q && t.on && Math.hypot(t.x - q.x, t.z - q.z) < 0.95) return false;
    for (const d of Object.values(W.doors)) if (d.kind === 'door' && !d.hidden && Math.hypot(d.x - q.x, d.z - q.z) < 1.05) return false; for (const i of [...Object.values(W.items || {}), W.tray]) if (i?.pos && !tight && Math.hypot(i.pos.x - q.x, i.pos.z - q.z) < 1.35) return false;
    const F = this.floor(), D = this.flood(F, ...HOME), k = this.box(q, PASS), was = this._W ||= new Int16Array(NX * NZ); was.set(D); this.stamp(F, q); const N = this.flood(F, ...HOME);
    for (let c = 0; c < N.length; c++) if (was[c] >= 0 && N[c] < 0) { const x = (c % NX + 0.5) * NAV, z = (Math.floor(c / NX) + 0.5) * NAV; if (x < k.x0 - 0.3 || x > k.x1 + 0.3 || z < k.z0 - 0.3 || z > k.z1 + 0.3) return false; } return true;
  }
  doorFits(q) { const W = this.world, o = 0.03, nx = Math.sin(q.yaw), nz = Math.cos(q.yaw), tx = nz, tz = -nx; for (const t of this.things) if (t !== q && t.on && Math.hypot(t.x - q.x, t.z - q.z) < 1.25) return false; for (const u of [-0.46, -0.2, 0.2, 0.46]) { const x = q.x + tx * u, z = q.z + tz * u; for (const y of [0.3, 1.1, 1.9]) { const h = W.ray(x + nx * 0.75, y, z + nz * 0.75, -nx, 0, -nz, 1, 'solid'); if (!h || h.c.tag !== 'wall' || Math.abs(h.t - 0.75) > o) return false; } } for (const d of Object.values(W.doors)) if (Math.hypot(d.x - q.x, d.z - q.z) < 0.98) return false; const M = [[20.75, 13.53], [18.2, 11.53], [4.7, 13.55], [12.4, 13.4]]; return !M.some(m => Math.hypot(m[0] - q.x, m[1] - q.z) < 0.75); }
  // somewhere round a cell, its back to a wall if there is one near
  snug(n, x, z, face = null) {
    const S = SHAPES[n], W = this.world; let best = null; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = W.ray(x, 0.4, z, dx, 0, dz, 1.6, 'solid'), g = h && W.ray(x, Math.min(1.6, S.h), z, dx, 0, dz, 1.6, 'solid'); if (h && g && h.c.tag === 'wall' && Math.abs(g.t - h.t) < 0.1 && (!best || h.t < best.t)) best = { t: h.t, dx, dz }; }
    const loose = n === 'chair' || n === 'coat'; if (!best) return loose ? { n, x, z, yaw: face ?? rnd(-PI, PI) } : null; const o = Math.max(0, best.t - S.foot[1] / 2 - (loose ? 0.09 : 0.03)), yaw = Math.atan2(-best.dx, -best.dz); return { n, x: x + best.dx * o, z: z + best.dz * o, yaw: loose ? face ?? yaw + rnd(-0.5, 0.5) : yaw };
  }
  // tonight's list. The same every night, so that somebody who tries again knows what was there
  layout() {
    if (this.plan) return this.plan; const L = [], R = P.rng(4177), keep = this.things, r = (a, b) => a + R() * (b - a), rand = Math.random; this.things = L; const take = (q, st) => { const t = { on: true, st, seed: R() * TAU, y: 0, w: lerp(0.8, 1.05, R()), k: R(), dwell: 0, ...q }; L.push(t); };
    Math.random = R; try {
      for (const [n, x, z, yaw] of FIRST) { const q = { n, x, z, yaw }; if (this.fits(q)) take(q, 1); }
      const rooms = P.ROOMS.filter(q => !NOT.includes(q.id)), total = rooms.reduce((a, q) => a + Math.sqrt((q.x1 - q.x0) * (q.z1 - q.z0)), 0), room = () => { let k = r(0, total); for (const q of rooms) if ((k -= Math.sqrt((q.x1 - q.x0) * (q.z1 - q.z0))) < 0) return q; return rooms[0]; };
      for (const st of [2, 3]) for (const [n, many] of WISH[st]) for (let i = 0, tries = 0; i < many && tries < 60; tries++) { let q; if (n === 'door') { const f = FACES[Math.floor(r(0, FACES.length))], u = r(f.w.u0 + 0.6, f.w.u1 - 0.6); q = f.w.axis === 'x' ? { n, x: u, z: f.at, yaw: f.yaw } : { n, x: f.at, z: u, yaw: f.yaw }; } else { const m = room(); q = this.snug(n, r(m.x0 + 0.4, m.x1 - 0.4), r(m.z0 + 0.4, m.z1 - 0.4)); } if (q && this.fits(q)) { take(q, st); i++; } }
    } finally { Math.random = rand; this.things = keep; } return (this.plan = L);
  }

  // ---------- the ones that only stand there ----------
  // PAD: whoever finds a way round it (world.path) stays clear of it, whoever walks into it is stopped just short of it
  solid(q) { return SHAPES[q.n].wall ? null : this.world.solid({ ...this.box(q, PAD), y0: 0, y1: SHAPES[q.n].h, sight: false, tag: 'prop', m: SKIN[q.n] }); }
  add(q) { const t = { seed: rnd(0, TAU), y: 0, w: 1, k: Math.random(), st: 0, dwell: 0, ...q, on: true, vis: true, at: this.age }; t.c = this.solid(t); this.things.push(t); this.castT = 0; return t; }
  refresh() { this.castT = -1; this.lives(0); }      // what stands is drawn anew at once: a thing takes the place of the creature in the same frame
  drop(t) { const i = this.things.indexOf(t); if (i >= 0) this.things.splice(i, 1); if (t.c) this.world.unsolid(t.c); t.c = null; t.on = false; this.castT = 0; }
  clear() { for (const t of [...this.things]) this.drop(t); for (const [c, y] of this.home || []) if (!c.hidden) c.move(c.x, c.z, y); this.home = null; if (this.hid) { for (const c of this.hid) c.hide(false); this.hid = null; } this.wish = []; for (const n in this.st) { this.st[n].count = 0; this.st[n].visible = false; } }
  // one more of them each time nobody looks, or all at once
  want(L, now) { this.wish = L.filter(q => !this.things.some(t => t.from === q)); if (now) { for (const q of this.wish) this.stand(q, true); this.wish = []; } }
  stand(q, now) { const W = this.world, b = this.box(q, 0.02), p = this.P?.pos; if (this.s && Math.hypot(this.s.x - q.x, this.s.z - q.z) < 1) return false; if (p && !now && (this.edge(q) < 1.3 || this.inView(q.n, q.x, q.z))) return false; if (p && now && !SHAPES[q.n].wall && this.edge(q) < 0.6) return false; if (!SHAPES[q.n].wall) for (const c of W.around(b.x0, b.z0, b.x1, b.z1)) if (c.solid && c.y0 < SHAPES[q.n].h && c.y1 > 0.1 && c.x0 < b.x1 && c.x1 > b.x0 && c.z0 < b.z1 && c.z1 > b.z0) return false; if (!now && !q.hr && !SHAPES[q.n].wall && (this.s || this.things.some(t => t.fol || t.more))) { if (q.no > this.age) return false; if (!this.fits(q)) { q.no = this.age + 6; return false; } q.no = 0; } return this.add({ ...q, from: q }); }      // the list was made without those that go about: with one of them a way may be shut
 
  lives(dt) {
    this.unjam(dt);
    if (this.wish.length && (this.wishT -= dt) < 0) { this.wishT = 0.22; const q = this.wish.shift(); if (!this.stand(q)) this.wish.push(q); }
    this.doubt(dt);
    // behind your back they turn to you. From the second stage on, and in the last corridor
    if (!this.guest && (this.turnT -= dt) < 0) { this.turnT = this.facing ? 0.35 : [2.2, 1.3, 0.8, 0.35][this.level]; const t = pick(this.things); if (t && (t.n === 'chair' || t.n === 'coat') && !this.inView(t.n, t.x, t.z)) { const p = this.P.pos, y = Math.atan2(p.x - t.x, p.z - t.z); if (Math.abs(wrap(y - t.yaw)) > 0.3) { t.yaw = y; this.castT = 0; } } }
    if ((this.castT -= dt) < 0) { this.castT = 0.15; for (const n in this.st) this.st[n]._n = 0; const M = this._m ||= new THREE.Matrix4(), q = this._q ||= new THREE.Quaternion(), E = this._e ||= new THREE.Euler(), A = V(), Z = V(), lv = this.facing ? 3 : this.guest ? 1 : Math.max(this.level, 1);
      for (const t of this.things) { const m = this.st[t.n]; if (!m || m._n >= MOST || !this.shown(t)) continue; const i = m._n++, a = m.geometry.attributes.iA, bad = [0, 0.006, 0.02, 0.045][lv] * (SHAPES[t.n].wall ? 0.35 : 1), tall = 1 + [0, 0.012, 0.035, 0.085][lv] * (t.k - 0.35);      // a little out of true, a little too tall: more with every stage
        const wall = SHAPES[t.n].wall, out = wall ? 0.008 : 0;      // flat against its wall, or the wall comes through
        M.compose(A.set(t.x + Math.sin(t.yaw) * out, 0, t.z + Math.cos(t.yaw) * out), q.setFromEuler(E.set(wall ? 0 : bad * Math.sin(t.seed * 3), t.yaw, bad * Math.cos(t.seed * 5), 'YXZ')), Z.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall))); m.setMatrixAt(i, M); a.setXYZW(i, t.seed, t.y, t.y > 0 ? 1 : 0, t.w); a.needsUpdate = m.instanceMatrix.needsUpdate = true; }
      for (const n in this.st) { const m = this.st[n]; m.count = m._n; m.visible = m._n > 0; } }
    // breath: hardly any at first, plain at the end, more when somebody stands near. A swell is an omen
    const lv = this.facing ? 0.75 : this.guest ? 0.14 : [0, 0.1, 0.4, 0.8][this.level]; let loud = null, ld = 9; const shy = this.facing || this.guest ? 0 : [0, 0, 0.55, 1][this.level]; let eye = 0; for (const t of this.things) { const d = this.far(t); if (d < 7) { const a = shy || d < 5 ? this.aims(t) : 0, held = ss(0.9, 0.972, a); if (a > 0.93) this.stare[t.n] = (this.stare[t.n] || 0) + dt; const to = lerp(1 + 0.35 * shy, 1 - 0.97 * shy, held) * clamp(lv * (0.6 + 0.8 * t.k) + (this.level || this.guest ? 0.45 * ss(1.9, 0.7, d) : 0) + (this.swell?.t === t ? 0.9 * Math.sin(PI * clamp(this.swell.k)) : 0)); t.y = damp(t.y, to, held > 0.5 && shy ? 7 : 2.5, dt); if (d < ld && !SHAPES[t.n].wall) { ld = d; loud = t; eye = held * shy; } } else t.y = lv * (0.6 + 0.8 * t.k); }
    if (this.swell && (this.swell.k += dt / 3.2) > 1) this.swell = null; if (loud && ld < 2.4 && eye > 0.5) { this.air?.stop?.(); this.air = null; this.breathT = Math.max(this.breathT, 1.1); } else if (loud && this.level + this.guest > 0 && ld < 2.4 && (this.breathT -= dt) < 0) { this.breathT = rnd(8, 13); this.air = this.snd('fake_breath', { ...loud, y: 0.8 }, 0.25 + 0.35 * lv, rnd(0.85, 1.1)); }
  }
  // What the third stage does to a room somebody has already counted: the real chairs turn as well (they stay where they were: only that still tells them apart), there is one more each time you look back,
  // and once the noise of the building stops and everything you do not see turns to you together. And there is one in the only room where nothing has ever happened
  doubt(dt) {
    if (!this.active || this.guest || this.facing || this.state === 'grab' || this.level < 1) return; if ((this.folT -= dt) < 0 && !this.gl && (this.m === 'away' || this.m === 'stand')) this.folT = this.follow() ? [0, 26, 20, 14][this.level] * rnd(0.9, 1.3) : 0.7; if (this.level < 2) return; const D = this.G.director, W = this.world, p = this.P.pos, room = P.roomAt(p.x, p.z)?.id;
    if (this.allT > 0 && (this.allT -= dt) <= 0) { for (const t of this.things) if ((t.n === 'chair' || t.n === 'coat') && this.far(t) < 14 && !this.inView(t.n, t.x, t.z)) t.yaw = Math.atan2(p.x - t.x, p.z - t.z); this.castT = 0; for (const c of this.real()) if (this.far(c) < 14 && !this.inView('chair', c.x, c.z)) this.turnReal(c); this.snd('fake_many', null, 0.95); this.hopT = Math.min(this.hopT, 1); }
    if (this.level > 2 && (this.realT = (this.realT || 0) - dt) < 0) { this.realT = 0.5; const c = pick(this.real()); if (c && this.far(c) < 15 && this.far(c) > 1.4 && !this.inView('chair', c.x, c.z)) this.turnReal(c); }
    if (this.level > 2 && this.m !== 'wake' && this.m !== 'chase' && (this.moreT -= dt) < 0) this.moreT = this.oneMore(0.1, 4) ? rnd(8, 13) : 1;
    if ((this.hrT -= dt) > 0 || !D) return; this.hrT = 0.4; if (this.state === 'quiet' && this.m === 'away' && !this.cam && !this.swell && this.age > this.ajarT) this.ajar(0.5); let q = this.things.find(t => t.hr); if (!q && (D.returned ?? 0) === 2 && D.carrying && room !== 'hr') q = this.stand({ n: 'chair', x: 20.78, z: 2.35, yaw: 0.2, hr: 1, w: 0.95 }); else if (q && q.hr === 1 && this.level > 2 && !this.inView('chair', q.x, q.z)) { const to = { n: 'chair', x: 20.94, z: 3.9 }; if (this.edge({ ...to, yaw: 0 }) > 1.35 && !this.inView('chair', to.x, to.z)) { this.drop(q); q = this.stand({ ...to, yaw: Math.atan2(p.x - to.x, p.z - to.z), hr: 2, w: 1 }); if (q) this.snd('chair_roll', q, 0.8, 0.9); } }
  }
  // One chair of all these is the same all night: the one you saw stand up, if you saw it. It is moved only while nobody looks, and then you cannot miss it: across your way, or right behind you, or at a table where there is one too many. Turned to you each time
  follow() {
    const W = this.world, p = this.P.pos, old = this.things.find(t => t.fol); if (old) { const d = this.far(old), v = this.inView('chair', old.x, old.z); if (v && d < 7 && this.aims(old) > 0.85) old.met = true; if (v || d < 1.7 || !old.met && d < 12 && this.age - old.at < 45) return false; } if (old) { old.on = false; if (old.c) old.c.on = false; W.navOld = true; } let q = null;
    const face = o => ({ n: 'chair', x: o.x, z: o.z, yaw: Math.atan2(p.x - o.x, p.z - o.z) }), good = o => this.edge(o) > 1.7 && !this.inView('chair', o.x, o.z) && !(this.s && Math.hypot(this.s.x - o.x, this.s.z - o.z) < 1.2) && this.fits(o), kinds = {
      way: () => { const g = this.goal(), L = W.path(p.x, p.z, g.x, g.z); if (!L) return; let a = p, d = 0; for (const b of L) { const l = Math.hypot(b.x - a.x, b.z - a.z); for (let k = 0.3; k < l; k += 0.4) { const e = d + k; if (e < 3.5) continue; if (e > 13) return; for (const u of [0.5, -0.5]) { const o = face({ x: a.x + ((b.x - a.x) * k - (b.z - a.z) * u) / l, z: a.z + ((b.z - a.z) * k + (b.x - a.x) * u) / l }); if (good(o)) return o; } } d += l; a = b; } },
      back: () => { for (let i = 0; i < 14; i++) { const a = this.P.yaw + rnd(-0.9, 0.9), d = rnd(2.1, 3.4), at = W.standNear(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, 0.5), o = at && face(at); if (o && this.far(o) < 4 && !W.blocked(p.x, 0.9, p.z, o.x, 0.9, o.z, 'sight') && good(o)) return o; } },
      table: () => { const L = (W.chairs || []).filter(c => !c.hidden && c.n !== P.MINE && this.far(c) < 11 && this.far(c) > 2.4).sort((a, b) => this.far(a) - this.far(b)); for (const c of L.slice(0, 12)) for (const e of [1, -1]) { const o = face({ x: c.x + e * Math.cos(c.yaw) * 0.9, z: c.z - e * Math.sin(c.yaw) * 0.9 }); if (good(o)) return o; } } };
    const L = this.blind() ? ['table', 'back', 'back', 'table'] : ['way', 'table', 'way', 'back'], n = this.folN; for (let i = 0; i < 4 && !q; i++) q = kinds[L[(n + i) % 4]](); if (old) { old.on = true; if (old.c) old.c.on = true; W.navOld = true; } if (!q) return false; this.folN++; if (old) this.drop(old); this.add({ ...q, fol: true, w: 1.9 }); if (this.far(q) < 6) this.snd('chair_roll', q, 0.9); return true;
  }
  real() { const o = this.G.director?.second; return o?.active && ['eyes', 'call'].includes(o.name) ? [] : (this.world.chairs || []).filter(c => !c.hidden && c.n !== P.MINE); }
  turnReal(c) { const y = Math.atan2(this.P.pos.x - c.x, this.P.pos.z - c.z); if (Math.abs(wrap(y - c.yaw)) < 0.3) return; const H = this.home ||= new Map(); if (!H.has(c)) H.set(c, c.yaw); c.move(c.x, c.z, y); }
  shown(t) { const d = this.far(t); if (d < 6) return true; if (d > 26) return false; const e = this.P.eye, W = this.world, h = SHAPES[t.n].h, nx = Math.sin(t.yaw) * 0.15, nz = Math.cos(t.yaw) * 0.15; for (const [a, y] of [[0, h * 0.9], [0.4, h * 0.5], [-0.4, h * 0.5]]) { const x = t.x + nx + a * (e.z - t.z) / d, z = t.z + nz - a * (e.x - t.x) / d; if (!W.blocked(e.x, e.y, e.z, x, y, z, 'sight')) { t.vis = this.age; return true; } } return this.age - (t.vis || 0) < 0.6; }

  // ---------- touching ----------
  // Right up against it, for a moment: with a wall behind it (a door) only if you face it. A shiver comes first
  leaning(t, dt) {
    const p = this.P, far = this.far(t) || 1, push = (p.vel.x * (t.x - p.pos.x) + p.vel.z * (t.z - p.pos.z)) / far; if (!SHAPES[t.n].wall && push < 0.3 || this.blind() && this.aims(t) < 0.6) { t.dwell = Math.max(0, t.dwell - dt); return false; }      // whoever only stands beside it is not touching it, nor whoever has been told to look at the floor
    const e = this.edge(t), W = SHAPES[t.n].wall, on = W ? t.lz > 0 && e < BODY_R + 0.03 && Math.abs(t.lx) < 0.42 && Math.sin(p.yaw) * Math.sin(t.yaw) + Math.cos(p.yaw) * Math.cos(t.yaw) > 0.6 : e < BODY_R + PAD + 0.022 && Math.abs((Math.sin(p.yaw) * (p.pos.x - t.x) + Math.cos(p.yaw) * (p.pos.z - t.z)) / (this.far(t) || 1)) > 0.45;          // whoever brushes past is not touching it; whoever backs into it is
    if (!on) { t.dwell = Math.max(0, t.dwell - dt); return false; } if (t.dwell === 0) this.shiver(t); t.dwell += dt; return t.dwell > (W ? 0.5 : 0.3);
  }
  // with that one about, the eyes are on the floor
  blind() { const o = this.G.director; return !!o && [o.fear, o.second].some(f => f?.name === 'eyes' && f.active); }
  // Somebody else has come to stand opposite one of these, and the way between them is shut. It goes, as soon as nobody looks
  unjam(dt) {
    if ((this.jamT = (this.jamT ?? 2) - dt) > 0) return; this.jamT = 2.5; if (this.facing || this.guest || !this.level || this.gl || !['away', 'stand'].includes(this.m)) return; const W = this.world, p = this.P.pos, free = () => { const F = W.nav(), D = this.flood(F, ...HOME), i = Math.floor(p.x / NAV), j = Math.floor(p.z / NAV); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (D[i + a + (j + b) * NX] >= 0) return true; return false; };
    if (free()) return; const L = [...this.things, this.s].filter(t => t?.on && t.c), set = (t, on) => { t.on = t.c.on = on; W.navOld = true; }; L.forEach(t => set(t, false)); const mine = free(); L.forEach(t => set(t, true)); if (!mine) return;
    const one = L.filter(t => { set(t, false); const ok = free(); set(t, true); return ok; }), go = (one.length ? one : L).filter(t => !this.inView(t.n, t.x, t.z)).sort((a, b) => this.far(a) - this.far(b)); for (const t of one.length ? go.slice(0, 1) : go) if (t === this.s) this.leave(); else this.drop(t);
  }
  shiver(t) { this.snd('chair_creak', { ...t, y: 0.7 }, 0.9, 0.75, true); this.swell = { t, k: 0.35 }; if (!this.G.settings.calm) this.P.kick(0.004, 0, 0.004); }
  aims(t) { const e = this.P.eye, f = this.G.camera.getWorldDirection(this._f ||= V()), S = SHAPES[t.n]; let b = -1; for (const y of [S.h * 0.85, S.h * 0.5]) { const dx = t.x - e.x, dy = y - e.y, dz = t.z - e.z; b = Math.max(b, (dx * f.x + dy * f.y + dz * f.z) / (Math.hypot(dx, dy, dz) || 1)); } return b; }
  // For the story: what the use key would do here, as [how well it is aimed at, words, what happens]; null when there is nothing. director.js may put it among its own (usable()); until it asks, use() below listens for the key itself
  offer() { this.asked = this.G.t; return this.lure(); }
  lure() {
    if (!this.G || this.state === 'grab' || !this.active) return null; if (this.facing) return this.near && this.m === 'box' && !this.held && this.faced < 1 ? [0.9, 'Put your hand on it', () => this.lay()] : null; if (['wake', 'chase', 'fold'].includes(this.m)) return null; let best = null;
    for (const t of this.s?.on && !this.going ? [...this.things, this.s] : this.things) { const e = this.edge(t); if (e > 0.95 || SHAPES[t.n].wall && t.lz < 0) continue; const a = this.aims(t) - e * 0.12; if (a > 0.82 && (!best || a > best[0])) best = [a, USE[t.n], () => this.touch(t)]; } return best;
  }
  use() { const I = this.G.input?.pressed; if (!I?.has('KeyE') || this.G.t - this.asked < 0.5 || this.P.frozen) return; const l = this.lure(); if (!l || this.G.director?.prompt) return; I.delete('KeyE'); l[2](); }
  // the rule is broken
  touch(t) {
    if (this.state === 'grab' || this.facing || ['wake', 'chase', 'fold'].includes(this.m) || this.cam && !this.cam.back) return; if (this.cam) { const b = this.cam.back; this.cam = null; this.c.u.uPushK.value = 0; if (t !== this.s) { this.leave(); this.add({ ...b, y: 0 }); } } if (!this.level && !this.guest && this.state !== 'hunt') { t.dwell = 0; if (this.G.t - (t.shook ?? -9) > 6) { t.shook = this.G.t; this.shiver(t); } return; }      // before the first thing is given back it only shivers
    if (t !== this.s) { this.leave(); this.drop(t); this.c.fold(t.n, t.x, t.z, t.yaw); this.s = { n: t.n, x: t.x, z: t.z, yaw: t.yaw, on: true, c: null }; } this.wake();
  }

  // ---------- the one that is it ----------
  settle(q) { this.leave(); this.c.w = { ...CALM }; this.c.c = { ...CALM }; this.c.jaw = this.c.jawTo = 0; this.c.look = null; this.c.fold(q.n, q.x, q.z, q.yaw); this.s = { ...q, on: true }; this.s.c = this.solid(this.s); this.m = 'stand'; this.T = this.D = this.seenT = 0; this.going = null; this.unseen = true; this.hopT = rnd(1.6, 3); this.spot(); }
  unblock() { if (this.s?.c) { this.world.unsolid(this.s.c); this.s.c = null; } }
  leave() { this.unblock(); this.s = null; this.m = 'away'; this.c.show(false); this.c.vel.set(0, 0, 0); this.going = null; this.D = 0; this.unseen = true; }
  spot() { const c = this.c; this.pos.x = c.x; this.pos.z = c.z; this.yaw = c.yaw; const f = c.faceAt; this.head.set(f.x, f.y, f.z); c.out(f.x, f.y, f.z, this.head); if (this.m === 'stand' || this.m === 'away') this.head.set(c.x, 1, c.z); }
  // where you are on your way to
  goal() { const D = this.G.director, W = this.world, n = D?.returned ?? 0; if (D?.carrying && W.tray) return W.tray.pos; const it = W.items?.[['plate', 'file', 'card'][n]]; return it && !it.taken ? it.pos : n > 2 ? { x: 25.4, z: 16.1 } : W.tray?.pos || { x: 20, z: 3 }; }
  // a place beside the way ahead, out of sight. near: how far to walk from you, at least and at most
  ahead(a, b, tries = 46) {
    const F = this.floor(), p = this.P.pos, A = this._A ||= new Int16Array(NX * NZ), B = this._B ||= new Int16Array(NX * NZ); this.flood(F, p.x, p.z, A); const g = this.goal(); this.flood(F, g.x, g.z, B); const all = B[cell(p.x, p.z)], L = [], base = this.anyShape();
    for (let i = 0; i < tries * 6 && L.length < tries; i++) { const c = cell(p.x + rnd(-b, b), p.z + rnd(-b, b)); if (c < 0 || c >= F.length || !F[c] || A[c] < 0) continue; const d = A[c] * NAV * 0.86; if (d < a || d > b) continue; const x = (c % NX + 0.5) * NAV, z = (Math.floor(c / NX) + 0.5) * NAV; L.push({ x, z, s: Math.max(0, all < 0 || B[c] < 0 ? 0 : A[c] + B[c] - all) * 0.25 + Math.abs(d - (a + b) / 2) * 0.12 + Math.random() }); }
    L.sort((x, y) => x.s - y.s); let n = 0; for (const l of L) { const q = this.snug(Math.random() < 0.7 ? base : this.anyShape(), l.x, l.z); if (!q || this.edge(q) < 3 || this.inView(q.n, q.x, q.z)) continue; if (n++ > 9) break; if (this.fits(q)) return q; } return null;
  }
  // what you have looked at longest tonight is what it likes best to be
  anyShape() { const L = ['chair', 'coat', 'boxes', 'cabinet', 'cooler'].filter(n => this.stare[n] > 2.5).sort((a, b) => this.stare[b] - this.stare[a]); if (L.length && Math.random() < 0.45) return L[0]; return pick(['chair', 'chair', 'chair', 'coat', 'coat', 'boxes', 'cabinet', 'cooler']); }
  // one place nearer, while nobody looks
  nearer() { const s = this.s, p = this.P.pos, d = this.far(s), gap = this.edge(s), least = lerp(1.7, 1.05, this.pressure); if (gap < least + 0.25) return null; const yaw = Math.atan2(p.x - s.x, p.z - s.z); for (let i = 0; i < 8; i++) { const h = rnd(0.5, 1.7), a = yaw + rnd(-0.75, 0.75), q = this.snug(s.n, s.x + Math.sin(a) * h, s.z + Math.cos(a) * h, yaw); if (!q || this.far(q) > d - 0.25 || this.edge(q) < least || this.inView(q.n, q.x, q.z) || this.world.blocked(s.x, 0.5, s.z, q.x, 0.5, q.z, 'sight')) continue; const c = s.c?.on; if (s.c) s.c.on = false; s.on = false; this.world.navOld = true; const ok = this.fits(q); s.on = true; if (s.c) s.c.on = c; this.world.navOld = true; if (ok) return q; } return null; }
  prowl(dt, t) {
    const s = this.s, p = this.P, k = this.pressure; this.T += dt;
    if (this.m === 'away') { if (this.state !== 'hunt' && !this.guest || (this.wait -= dt) > 0) return; const q = this.ahead(5, 11) || this.ahead(5, 17); if (!q) { this.wait = 0.8; return; } this.settle(q); if (this.far(q) < 12) this.snd('chair_roll', q, 0.6, 0.9); return; }
    const gap = this.edge(s), view = this.inView(s.n, s.x, s.z); this.seenT = view ? this.seenT + dt : 0; if (view) this.hopT = Math.max(this.hopT, 0.45); this.c.look = p.eye;
    if (this.going || this.state !== 'hunt' && !this.guest) { this.going ||= 1; this.c.open = damp(this.c.open, 0, 6, dt); if (!view || this.far(s) > 24) this.leave(); return; }
    if (this.leaning(s, dt)) { this.touch(s); return; }
    // too near for too long: it stirs, more and more, and lies still again when you go
    if (gap < 0.72) this.D += dt * (0.16 + 0.2 * k); else this.D = Math.max(0, this.D - dt * 0.35); if (this.blind() && this.aims(s) < 0.6) this.D = Math.min(this.D, 0.8); const D = this.D, told = D > 0.62 ? 2 : D > 0.14 ? 1 : 0; if (told > (this.told || 0)) this.snd('chair_creak', { ...s, y: 0.7 }, 0.3 + 0.45 * told, 0.65 + 0.1 * told, true); if (told > (this.told || 0) || D < 0.05) this.told = told; this.c.open = damp(this.c.open, 0.1 * ss(0.15, 1, D) + (D > 0.3 ? 0.012 * Math.sin(t * 9) * D : 0), 5, dt); if (D >= 1) { this.touch(s); return; }
    if (view) return; if ((this.hopT -= dt) > 0) return; this.hopT = rnd(1.3, 2.6) / (0.7 + 0.7 * k);
    if (this.T > 5 && (this.far(s) > 9 || this.behind())) { const q = this.ahead(4.5, 10) || this.far(s) > 14 && this.ahead(4.5, 16); if (q) { this.settle(q); this.snd('chair_roll', q, 0.55, 0.9); return; } }
    const q = this.nearer(); if (q) { const T = this.T; this.settle(q); this.T = T; this.snd(s.n === 'chair' ? 'chair_roll' : 'fake_shift', q, 0.9, rnd(0.95, 1.1)); if (s.n !== 'chair') this.snd('chair_creak', q, 0.5, 0.65); }
  }
  // Once in every hunt, some seconds in, whoever keeps the rule sees one of them that has not finished: a face on a chair, a drawer that is a mouth, arms where the legs of it should be. A second, and it is furniture. Then nothing for a while
  glance(dt) {
    const g = this.gl, c = this.c;
    if (!g) {
      if (this.glDone || (this.HT += dt) < 3.6 || (this.glT -= dt) > 0 || this.cam || !['away', 'stand'].includes(this.m)) return false; this.glT = 0.12; const at = this.P.pos; for (const d of Object.values(this.world.doors)) if (d.kind === 'door' && !d.hidden && Math.hypot(d.x - at.x, d.z - at.z) < 1.6) return false; const late = this.HT > 8, ok = q => { const d = this.far(q); if (!this.hides(q)) return false; return d > 1.6 && d < (late ? 6 : 4.8) && this.edge(q) > 1.15 && !SHAPES[q.n || 'chair'].wall && this.aims({ x: q.x, z: q.z, n: q.n || 'chair' }) > (late ? this.HT > 14 ? 0.8 : 0.88 : 0.935) && [-0.3, 0, 0.3].every(o => { const e = this.P.eye, x = q.x + o * (e.z - q.z) / d, z = q.z - o * (e.x - q.x) / d; return !this.world.blocked(e.x, e.y, e.z, x, SHAPES[q.n || 'chair'].h * 0.85, z, 'sight'); }); }, s = this.s, much = q => this.far(q) - (q.n && q.n !== 'chair' && this.glWas === 'chair' ? 2 : 0), near = (a, b) => much(a) - much(b); let G = null;
      if (s && this.m === 'stand' && ok(s) && this.edge(s) > 1.15) G = { t: 0 }; else if (!s || !this.inView(s.n, s.x, s.z)) { const t = this.things.filter(q => ok(q)).sort(near)[0], r = t ? null : this.real().filter(q => q.kind === 'task' && ok({ x: q.x, z: q.z, yaw: q.yaw, n: 'chair' })).sort(near)[0]; if (t || r) { this.leave(); if (t) { this.drop(t); this.settle(t); G = { t: 0, back: t }; } else { r.hide(true); (this.hid ||= []).push(r); this.settle({ n: 'chair', x: r.x, z: r.z, yaw: r.yaw }); G = { t: 0, real: r }; } } }
      if (!G) return false; this.gl = G; this.glDone = true; this.glWas = this.s.n; this.creakAt = this.G.t; if (this.s.n === 'chair') { this.peek(G, Math.min(2, this.pkN = (this.pkN || 0) + 1)); return true; } c.keep = GLANCE[this.s.n] || GLANCE.chair; c.w = { ...CALM, up: 0.55, low: 0.2, sway: 0.2 }; c.c = { ...c.w }; c.jaw = c.jawTo = 0.95; c.hy = 0; this.snd('fake_open', { ...this.s, y: 0.9 }, 0.75, 1.5); return true;
    }
    if (g.kind !== undefined) return this.peeking(dt); const s = this.s, t = g.t += dt; c.look = this.P.eye; c.turnHead = 9; if (s && this.leaning(s, dt)) { this.gl = null; c.keep = {}; c.turnHead = 0; this.touch(s); return true; } if (t > 0.2 && s && this.aims(s) > 0.8) g.v = (g.v || 0) + dt; if (!g.shut && (g.v > 0.95 || t > 2.6)) { g.shut = t; this.snd('fake_fold', { ...s, y: 0.8 }, 0.55, 1.35); } const k = g.shut ? (t - g.shut) / 0.5 : 0; c.jawTo = g.shut ? 0 : 0.95; c.tilt = 0.35 * ss(0.5, 0.9, t) * (1 - ss(0, 1, k)); c.open = 0.62 * ss(0, 0.2, t) * (1 - ss(0, 1, k));      // until it has been looked at for a second
    if (k > 1.05) { if ((g.v || 0) < 0.4 && (this.glN = (this.glN || 0) + 1) < 3) { this.glDone = false; this.HT = 0.5; } this.gl = null;      // nobody looked: it was not there
       c.keep = {}; c.turnHead = 0; c.open = 0; c.tilt = 0; this.breathT = 9; if (g.back || g.real) { this.leave(); if (g.real) { g.real.hide(false); this.hid = this.hid.filter(q => q !== g.real); } else { this.add({ ...g.back, y: 0 }); this.refresh(); } this.wait = 6; } else { c.w = { ...CALM }; this.hopT = 7; } } return true;
  }
  // may it be one of those that something is seen behind? A chair turned well to you or away from you; not a stack of boxes
  hides(q) { if (q.n && q.n !== 'chair') return q.n !== 'boxes'; const p = this.P.pos, d = this.far(q) || 1; return Math.abs((p.x - q.x) * Math.sin(q.yaw) + (p.z - q.z) * Math.cos(q.yaw)) / d > 0.6; }
  // Hands come over the back of a chair, from the side you cannot see. kind 0: one. 1: two. 2: two, and then what you took for the head rest turns round. No more of it than that
  peek(g, kind, first = false) { const s = this.s, c = this.c; Object.assign(g, { t: 0, v: 0, kind, first }); c.look = this.P.eye; const S = c.into(this.P.eye, V()).z > 0 ? 1 : -1; g.s = S; c.hands = null; c.peer = null; if (!first) this.snd('fake_shift', { ...s, y: 0.9 }, 0.8, 0.7, true); }
  peeking(dt) {
    const g = this.gl || this.cam, c = this.c, s = this.s, t = g.t += dt, near = this.far(s) < (g.first ? 1.9 : 1.3), n = t - (g.first ? 0.35 : 0.25); c.look = this.P.eye; if (this.aims(s) > 0.8 && n > 0.5) g.v += dt;
    if (!this.cam && this.leaning(s, dt)) { this.gl = null; c.hands = c.peer = null; this.touch(s); return true; }
    if (!g.shut && (near || g.v > [2.6, 2.5, 3.3][g.kind] || t > (g.first ? 7.5 : 6.5))) { g.shut = t; this.snd('fake_step', { ...s, y: 1 }, 0.5, 0.8); } const off = g.shut ? (t - g.shut) / (near ? 0.6 : 1.1) : 0, hand = (l, x, y, w) => ({ l, x, y, z: -0.217 + 0.55 * x * x, s: g.s, n: n - w, off });
    if (n > 0) { c.hands = [hand('lL', g.s * 0.15, 0.995, 0)]; if (g.kind > 0) c.hands.push(hand('aL', g.s * -0.165, 0.985, 0.5)); if (!g.on) { g.on = true; this.snd('fake_step', { ...s, y: 1 }, 0.8, 0.7); } if (g.kind > 0 && n > 0.5 && !g.on2) { g.on2 = true; this.snd('fake_step', { ...s, y: 1 }, 0.8, 0.85); } }
    if (g.kind > 1) { const k = ss(1.0, 1.8, n) * (1 - ss(0.1, 0.8, off)); if (k > 0 && !g.on3) { g.on3 = true; this.snd('fake_open', { ...s, y: 1 }, 0.6, 1.4); } c.peer = { x: 0, y: 1.03, z: -0.235, k, tilt: 0.5 * ss(1.7, 2.4, n), jaw: 0.5 * ss(1.9, 2.7, n) }; }
    if (off < 1.05) return true; c.hands = c.peer = null; if (this.cam) return true; if (g.v < 0.5 && !g.pre && (this.glN = (this.glN || 0) + 1) < 3) { this.glDone = false; this.HT = 0.5; } if (g.pre && g.v < 0.4 && !this.pre2) { this.pre2 = true; this.pre = false; this.preT = 5; } this.gl = null; this.breathT = 9; if (g.back || g.real) { this.leave(); if (g.real) { g.real.hide(false); this.hid = this.hid.filter(q => q !== g.real); } else { this.add({ ...g.back, y: 0 }); this.refresh(); } this.wait = 6; } else this.hopT = 7; return true;
  }
  // one of the chairs in front of you, whichever it is
  peekAt(kind) {
    if (this.gl || this.m !== 'away' || !this.G) return false; const ok = q => { const d = this.far(q), t = { x: q.x, z: q.z, n: 'chair' }; if (d < 2 || d > 6 || !this.hides(q) || this.aims(t) < 0.86) return false; const e = this.P.eye; return !this.world.blocked(e.x, e.y, e.z, q.x, 1.0, q.z, 'sight'); }, by = (a, b) => this.far(a) - this.far(b);
    const t = this.things.filter(q => q.n === 'chair' && ok(q)).sort(by)[0], r = t ? null : this.real().filter(q => q.kind === 'task' && ok(q)).sort(by)[0]; if (!t && !r) return false; const g = {}; if (t) { this.drop(t); this.settle(t); g.back = t; } else { r.hide(true); (this.hid ||= []).push(r); this.settle({ n: 'chair', x: r.x, z: r.z, yaw: r.yaw }); g.real = r; } this.group.visible = true; g.pre = true; this.gl = g; this.peek(g, kind); return true;
  }
  // The dark it needs. Its own lamp goes first; behind it something is lit, so that you see where it ends; the torch is weak on it. Whatever it took comes back
  gloom(dt) {
    const W = this.world, p = this.P, c = this.c, calm = this.G.settings.calm, awake = ['wake', 'chase', 'fold', 'stare'].includes(this.m) && !this.facing || this.state === 'grab', gl = !!this.gl || this.cam && !this.cam.back && !this.cam.first, on = (awake || gl) && c.mesh.visible, d = c.u.uDark; const to = this.state === 'grab' ? 0.6 : awake && on ? 0.85 : on ? 0.1 : this.facing && this.m === 'box' ? 0.12 : 0; d.value = damp(d.value, to, to > d.value ? 12 : 3, dt);
    if (on) { this.dusk = true; const L = this.glm ||= new Map(); if (!calm && (this.glmT = (this.glmT || 0) - dt) < 0) { this.glmT = 0.3; for (const l of W.lamps) if (!l.dead && l.zone !== 'exit' && l.goal > 0.01 && Math.hypot(l.x - c.x, l.z - c.z) < (awake ? 4.6 : 4)) { if (!L.size) this.snd('panel_off', { x: l.x, y: 2.5, z: l.z }, 0.9); if (!L.has(l)) L.set(l, [l.goal, l.flicker]); W.light(l.n, 0, { rate: 30 }); } }
      if (!calm) p.interference = damp(p.interference || 0, this.state === 'grab' ? 0.3 : awake ? 0.55 : 0.1, 10, dt); const x = c.x - p.pos.x, z = c.z - p.pos.z, l = Math.hypot(x, z) || 1, h = W.ray(c.x, 1.0, c.z, x / l, 0, z / l, 2, 'solid'), far = clamp((h ? h.t : 2) - 0.3, 0.12, 1.25); this.backK = damp(this.backK || 0, 1, 5, dt); if (awake) this.shine(c.x + x / l * far, 0.8, c.z + z / l * far, 3.4 * this.backK, 0xb9cbd2); else this.side(x / l, z / l, 2.2 * this.backK); this.lit0 = true; return; }
    if (this.lit0) { this.lit0 = false; this.backK = 0; if (this.state !== 'grab') this.lampBack(); }
    if (this.dusk) { this.dusk = false; this.glmT = 0; p.interference = 0; this.light(); }
  }
  // a little light from the side and above, so that a hand over a chair is a hand. (x, z) points from you to the chair
  side(x, z, k) { const c = this.c; this.shine(c.x - x * 0.42 - z * 0.62, 1.62, c.z - z * 0.42 + x * 0.62, k, 0xb9cbd2); }
  light() { const L = this.glm; if (!L) return; for (const [l, [g, f]] of L) if (!l.out && !l.dead && l.goal === 0) this.world.light(l.n, g, { rate: 1.5, flicker: f }); L.clear(); }
  // have you gone past it, and on?
  behind() { const g = this.goal(), s = this.s; return this.far(s) > 4 && Math.hypot(g.x - s.x, g.z - s.z) > Math.hypot(g.x - this.P.pos.x, g.z - this.P.pos.z) + 2; }

  // it opens. Nothing can happen to you before it has: that is the time to run
  wake() { const s = this.s; this.inside = P.roomAt(s.x, s.z)?.id === 'hr'; this.unblock(); this.m = 'wake'; this.T = 0; this.unseen = false; this.wakeD = lerp(1.9, 1.35, this.pressure || 0.2 * this.level) / (1 + 0.12 * Math.min(3, this.anger)); this.anger++; if (this.state !== 'hunt' && !this.guest) { this.own = true; this.pressure = 0.2 + 0.15 * this.level; this.state = 'hunt'; } this.c.look = this.P.eye; this.c.keep = { neck: 0.82, head: 0.98, jaw: 1, tongue: 1 }; this.c.hands = this.c.peer = null; this.c.w = { ...CALM, up: 0.75, reach: 0.2 }; this.c.jawTo = 0.15; this.snd('fake_open', { ...s, y: 0.9 }, 1); this.snd('o_sting_small', null, 0.7); if (!this.G.settings.calm) this.P.kick(-0.015, 0, 0.012); }
  waking(dt) {
    const c = this.c; this.T += dt; const k = clamp(this.T / this.wakeD); c.open = Math.max(c.open, k * k * (3 - 2 * k)); c.jawTo = 0.15 + 0.5 * ss(0.6, 1, k); c.tilt = 0.5 * Math.sin(this.T * 2.2); this.turnTo(this.P.pos, c.open > 0.9 ? 3 : 0, dt); if (k < 1) return; c.open = 1; c.tilt = 0;
    if (this.guest) { this.hurt(); this.m = 'stare'; this.T = 0; c.w = { ...CALM, up: 1, reach: 0.8 }; c.jawTo = 1; this.snd('fake_drawer', this.head, 1); return; } this.m = 'chase'; this.T = this.lost = this.wayT = 0; this.way = null; this.snd('fake_drawer', this.head, 0.9);
  }
  turnTo(q, rate, dt) { const c = this.c, w = wrap(Math.atan2(q.x - c.x, q.z - c.z) - c.yaw), s = w * (1 - Math.exp(-rate * dt)); c.yaw += s; c.turnRate = s / Math.max(dt, 1e-3); return Math.abs(w); }
  // along the way to a point. false: there is none
  walk(to, v, dt) {
    const c = this.c, W = this.world; if ((this.wayT -= dt) <= 0) { this.wayT = 0.35; this.way = W.path(c.x, c.z, to.x, to.z); this.wi = 1; } const L = this.way; if (!L) { c.vel.multiplyScalar(Math.exp(-8 * dt)); return false; } let g = L[this.wi] || to; while (this.wi < L.length && Math.hypot(g.x - c.x, g.z - c.z) < 0.22) g = L[++this.wi] || to; const w = this.turnTo(g, 7, dt), d = Math.hypot(g.x - c.x, g.z - c.z) || 1e-3, s = Math.min(v * (1 - 0.6 * ss(0.5, 1.8, w)), d / dt), k = 1 - Math.exp(-6 * dt); c.vel.x += ((g.x - c.x) / d * s - c.vel.x) * k; c.vel.z += ((g.z - c.z) / d * s - c.vel.z) * k;
    const q = this._w ||= { x: 0, y: 0, z: 0 }; q.x = c.x; q.z = c.z; W.move(q, c.vel.x * dt, c.vel.z * dt, 0.2, 0.9); c.vel.x = (q.x - c.x) / Math.max(dt, 1e-3); c.vel.z = (q.z - c.z) / Math.max(dt, 1e-3); return true;
  }
  chase(dt) {
    const c = this.c, p = this.P, k = this.pressure, d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z); this.T += dt; const hid = !this.inside && P.roomAt(p.pos.x, p.pos.z)?.id === 'hr', free = !this.world.blocked(c.x, 0.9, c.z, p.pos.x, 0.9, p.pos.z, 'solid'), sees = !this.world.blocked(this.head.x, this.head.y, this.head.z, p.eye.x, p.eye.y, p.eye.z, 'sight'); c.look = p.eye;
    const near = ss(2.4, 1.1, d); c.w = { ...CALM, up: near, reach: near, low: 0.3 * (1 - near), sway: 0.4 }; c.jawTo = 0.25 + 0.75 * near; const ok = this.walk(p.pos, lerp(2.25, 3.0, k) * (0.45 + 0.55 * ss(0, 0.9, this.T)) * (d < 0.62 ? 0 : 1), dt); this.lost = ok && !hid && (sees || d < 4) ? Math.max(0, this.lost - dt * 2) : this.lost + dt * (ok && !hid ? 1 : 2.5);
    if (d < 0.88 && free && !hid && this.T > 0.25) { this.catch(); return; } if (this.lost > 2 || this.T > lerp(8, 14, k) || hid && d < 2.5) this.tire();
  }
  // it gives up and becomes a thing again, there, before your eyes
  tire(still = false) {
    const c = this.c, L = []; this.m = 'fold'; this.T = 0; this.fq = null; this.quietly = still; this.s = null; c.jawTo = 0; for (let i = 0; i < 40 && L.length < 6; i++) { const a = rnd(0, TAU), r = i < 6 ? i * 0.05 : rnd(0.2, 2.6), q = this.snug(pick(['chair', 'chair', 'coat', 'boxes', 'cabinet']), c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, c.yaw); if (q && this.edge(q) > 0.95 && !this.world.blocked(c.x, 0.5, c.z, q.x, 0.5, q.z, 'solid') && this.fits(q)) L.push({ q, d: Math.hypot(q.x - c.x, q.z - c.z) }); }
    this.fq = L.sort((a, b) => a.d - b.d)[0]?.q || null; this.wayT = 0;
  }
  folding(dt) {
    const c = this.c, q = this.fq; this.T += dt; c.w = { ...CALM, low: 0.4 };
    if (!q) { // nowhere to be a thing: it backs away until nobody sees it
      const h = this._h ||= V(); if ((this.runT = (this.runT || 0) - dt) < 0) { this.runT = 1.5; const p = this.P.pos, a = Math.atan2(c.x - p.x, c.z - p.z) + rnd(-0.8, 0.8), s = this.world.standNear(c.x + Math.sin(a) * 4, c.z + Math.cos(a) * 4, 3); if (s) h.set(s.x, 0, s.z); this.wayT = 0; } this.walk(h, 2, dt); if (this.T > 0.8 && !this.inView('coat', c.x, c.z) || this.T > 12) this.rest(null); return; }
    if (c.open >= 1) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d > 0.05 && this.T < 3) { const v = Math.min(1.5, d * 4), k = 1 - Math.exp(-7 * dt); c.vel.x += ((q.x - c.x) / d * v - c.vel.x) * k; c.vel.z += ((q.z - c.z) / d * v - c.vel.z) * k; return; } c.vel.set(0, 0, 0); c.x = q.x; c.z = q.z; c.wear(q.n); c.open = 0.999; this.foldT = 0; this.snd('fake_fold', { ...q, y: 0.7 }, 1); }
    this.foldT += dt; c.yaw += wrap(q.yaw - c.yaw) * (1 - Math.exp(-5 * dt)); c.open = 1 - ss(0, 1.7, this.foldT); if (this.foldT > 1.75) this.rest(q);
  }
  rest(q) { const go = this.quietly || this.own && !this.guest, was = this.state; if (this.own) { this.own = false; if (was === 'hunt') this.state = 'quiet'; this.pressure = 0; } if (q) { this.settle(q); if (go || this.state !== 'hunt') this.going = 1; } else { this.leave(); this.wait = rnd(5, 9); } if (this.guest) { this.going = q ? 1 : null; this.nextT = rnd(24, 40); this.out = false; } this.hopT = 5; }

  // ---------- called by the story ----------
  start() { const m = this.met || (this.m === 'stand' && this.s?.x === SEAT.x ? { q: { n: 'chair', x: SEAT.x, z: SEAT.z, yaw: this.c.yaw } } : null); this.clearAll(); super.start(); this.layout(); this.met = null; if (m) { if (m.real) { m.real.hide(true); this.hid = [m.real]; } this.add({ ...m.q, fol: true, w: 1.05 }); this.folT = 16; this.preT = 7; this.refresh(); } }
  stage(n, now = false) { if (n > 2 && this.level < 3) this.moreT = 4; this.level = n; if (!n) { this.clear(); return; } if (this.facing) return; this.want(this.layout().filter(q => q.st <= n), now); if (!now) { this.snd('fake_many', null, 0.6 + 0.12 * n); this.wishT = 0.8; } }
  hunt(pressure = 0.4) { if (this.state === 'grab' || this.facing) return; const was = this.state === 'hunt'; super.hunt(pressure); this.own = false; this.going = null; if (!was) { this.HT = this.glN = 0; this.glDone = false; this.folT = Math.min(this.folT, 0.3); this.folN += this.folN % 2; } if (!was && this.m === 'away') this.wait = rnd(0.4, 1.6); if (!was && this.level > 2 && !this.all) { this.all = true; this.allT = 2.3; this.wait = 3; this.G.audio?.hush?.(2.1); } }
  calm() { if (this.state !== 'hunt') return; super.calm(); this.own = false; this.D = 0; if (this.gl) return; if (this.m === 'wake' || this.m === 'chase') this.tire(true); else if (this.m === 'fold') this.quietly = true; else if (this.m === 'stand') this.going = 1; }
  // what it hears it comes nearer to: the next shift is sooner. Awake it does not lose you so soon
  hear(pos, loud) { if (this.m === 'stand') this.hopT = Math.min(this.hopT, lerp(2, 0.7, clamp(loud))); else if (this.m === 'chase' && loud > 0.5) this.lost = Math.max(0, this.lost - 0.02); else if (this.m === 'away' && this.state === 'hunt') this.wait = Math.min(this.wait, 1); }
  omen(k = 0) {
    if (this.state !== 'quiet' || this.m !== 'away' || !this.G || this.swell) return false; const L = this.things.filter(t => !SHAPES[t.n].wall && this.far(t) < 7 && this.edge(t) > 0.8), seen = L.filter(t => this.inView(t.n, t.x, t.z)), kinds = []; if (this.level) { if (seen.length) kinds.push('breath'); if (L.some(t => t.n === 'chair' && !seen.includes(t))) kinds.push('turn'); } kinds.push('more', 'hand', 'hand'); if (this.level > 1 && this.age > this.ajarT) kinds.push('ajar', 'ajar'); let what = pick(k > 0.4 && kinds[0] === 'breath' ? [...kinds, 'breath'] : kinds);
    if (what === 'breath') { const t = pick(seen); this.swell = { t, k: 0 }; this.snd('fake_breath', { ...t, y: 0.8 }, 0.5 + 0.5 * k); if (k > 0.6) this.snd('chair_creak', { ...t, y: 0.8 }, 0.6, 0.7); return true; }
    if (what === 'turn') { const t = pick(L.filter(q => q.n === 'chair' && !seen.includes(q))), p = this.P.pos; t.yaw = Math.atan2(p.x - t.x, p.z - t.z); this.castT = 0; this.snd('chair_creak', { ...t, y: 0.5 }, 0.9); return true; }
    if (what === 'hand' && this.peekAt(this.level > 1 ? 1 : 0)) return true; if (what === 'ajar' && this.ajar(k)) return true; return this.follow() || this.oneMore(k);
  }
  // one chair more than there was, behind you or round the corner. The last one that came like this goes for it
  oneMore(k, most = 2) {
    const p = this.P.pos; for (let i = 0; i < 24; i++) { const a = p && this.P.yaw + rnd(-1.3, 1.3), d = rnd(2.4, 7), at = this.world.standNear(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, 0.6); if (!at) continue; const q = this.snug('chair', at.x, at.z); q.yaw = Math.atan2(p.x - q.x, p.z - q.z); if (this.edge(q) < 1.6 || this.inView('chair', q.x, q.z) || !this.fits(q)) continue; const old = this.things.find(t => t.more && !this.inView(t.n, t.x, t.z)); if (this.things.filter(t => t.more).length >= most) { if (!old) return false; this.drop(old); } this.add({ ...q, more: true, w: 0.95 }); this.snd('chair_roll', q, 0.7 + 0.4 * k); return true; } return false;
  }
  // Something behind one of the doors that are none lays its face against it. It feels along the leaf until you have seen it, turns to where you are, and is gone
  ajar(k) {
    const L = this.things.filter(t => t.n === 'door' && this.far(t) > 1.9 && this.far(t) < 9 && !this.inView('door', t.x, t.z) && !this.world.blocked(this.P.eye.x, 1.4, this.P.eye.z, t.x + Math.sin(t.yaw) * 0.2, 1.4, t.z + Math.cos(t.yaw) * 0.2, 'sight')), t = L.sort((a, b) => this.far(a) - this.far(b))[0]; if (!t) return false;
    this.ajarT = this.age + 70; this.drop(t); this.settle({ n: 'door', x: t.x + Math.sin(t.yaw) * 0.008, z: t.z + Math.cos(t.yaw) * 0.008, yaw: t.yaw }); this.cam = { t: 0, k, s: 0, back: t }; this.snd('fake_shift', { ...t, y: 1.2 }, 0.8, 0.75); this.snd('chair_creak', { ...t, y: 1.4 }, 0.9, 0.55); return true;
  }
  ajarStep(dt) {
    const m = this.cam, s = this.s, c = this.c, u = c.u, near = this.edge(s) < 1.0, view = this.inView('door', s.x, s.z, 14) && this.aims(s) > 0.8, t = m.t += dt; c.open = 0; if (this.leaning(s, dt)) { this.cam = null; u.uPushK.value = 0; this.touch(s); return; }
    if (view) m.s += dt; const to = clamp(s.lx * 0.2, -0.09, 0.09), g = ss(0.4, 1.4, m.s), x = lerp(0.09 * Math.sin(t * 0.6), to, g); u.uPush.value.set(x, LEAF + 1.5 + 0.1 * Math.sin(t * 0.41) * (1 - g), 0.11, 0.155); if (!m.shut && (m.s > lerp(3.4, 2.4, m.k) || near || t > 22)) { m.shut = t; this.snd('fake_breath', { ...s, y: 1.4 }, 0.9, 0.8); }
    u.uPushK.value = damp(u.uPushK.value, m.shut ? 0 : 0.075 + 0.012 * Math.sin(t * 2.1), m.shut ? 2.2 : 3, dt); if (m.shut && t - m.shut > 2.4) { this.cam = null; u.uPushK.value = 0; this.leave(); this.add({ ...m.back, y: 0 }); }
  }
  // The first thing of the night. A chair against the wall across the passage, in the middle of what you see when the lift opens. It stood there when you went home as well. A hand comes over its back, and is gone again; and the chair turns after you
  place() { const D = this.G?.director; if (!D || D.fear !== this || this.active || !['interview', 'floor'].includes(this.G.phase) || D.returned || !this.fits(SEAT)) return; this.settle(SEAT); this.group.visible = true; }
  reception() {
    const F = this.G.director.first, s = this.s; if (this.m !== 'stand' || !s || s.x !== SEAT.x) return null; const d = this.far(s); if (F.t > 9) { this.leave(); return null; }
    if (d > 6.2 || d < 2.4 || this.aims(s) < 0.86 || this.world.blocked(this.P.eye.x, this.P.eye.y, this.P.eye.z, s.x, 1, s.z, 'sight')) { if (F.t > 3.6 && !F.heard) { F.heard = true; this.snd('chair_creak', { ...s, y: 0.6 }, 1, 0.7, true); } return false; }      // a sound first, if you look elsewhere
    this.cam = { t: 0, first: true }; return true;
  }
  receive(dt) {
    const m = this.cam, s = this.s, c = this.c; if (m.kind === undefined) { this.peek(m, 0, true); this.snd('chair_creak', { ...s, y: 0.6 }, 0.9, 0.55, true); } this.peeking(dt); { const x = c.x - this.P.pos.x, z = c.z - this.P.pos.z, l = Math.hypot(x, z) || 1; this.side(x / l, z / l, 1.9 * ss(0, 0.5, m.t) * (m.shut ? 1 - ss(0.9, 1.6, m.t - m.shut) : 1)); } const k = m.shut ? m.t - m.shut : 0; if (k < 1.7) return;
    if (!m.turn) { m.turn = true; this.snd('chair_roll', { ...s, y: 0.4 }, 0.7, 0.6, true); } if (k < 3.6) { c.yaw += clamp(wrap(Math.atan2(this.P.pos.x - c.x, this.P.pos.z - c.z) - c.yaw), -0.7 * dt, 0.7 * dt); s.yaw = c.yaw; } else if (m.t > 4.2) { this.met = { q: { n: 'chair', x: s.x, z: s.z, yaw: c.yaw } }; this.group.visible = false; }
  }
  // somebody else's night: one of the things ahead of you was not a thing. It thinks better of it
  cameo(k = 0.5) {
    if (this.G?.director?.first && !this.active && !this.cam) { const o = this.reception(); if (o !== null) return o; }
    if (!this.G || this.cam || this.state === 'grab' || this.active && !this.guest || this.m !== 'away' || P.roomAt(this.P.pos.x, this.P.pos.z)?.id === 'exit') return false; if (!this.active) this.level = 0; if (this.peekAt(1)) { this.cam = this.gl; this.gl = null; this.cam.pk = true; return true; } const q = this.ahead(4.5, 10); if (!q) return false; this.settle(q); this.group.visible = true; this.cam = { t: 0, k, s: 0 }; this.snd('chair_roll', q, 0.8); return true;
  }
  cameoStep(dt) {
    if (this.cam.pk) { const g = this.cam; this.peeking(dt); if (this.c.hands || g.t < 1.5) return; this.cam = null; this.leave(); if (g.real) { g.real.hide(false); this.hid = this.hid.filter(q => q !== g.real); } else { this.add({ ...g.back, y: 0 }); this.refresh(); } if (!this.active) this.reset(); return; } if (this.cam.back) return this.ajarStep(dt); if (this.cam.first) return this.receive(dt); const m = this.cam, s = this.s, c = this.c, near = this.edge(s) < 1.4, view = this.inView(s.n, s.x, s.z, 14); m.t += dt; if (view && !near) m.s += dt; c.look = this.P.eye; if (m.s > 0.5 && !m.creak) { m.creak = true; this.snd('fake_open', { ...s, y: 0.8 }, 0.5, 1.2); this.snd('chair_creak', { ...s, y: 0.8 }, 0.9, 0.7); } const g = near ? 0 : (0.3 + 0.32 * m.k) * ss(0.5, 1.7, m.s) * (1 - ss(2.5, 3.4, m.s)); c.open = damp(c.open, g, near ? 14 : 8, dt); c.w.up = 0.4; if ((m.t > 3 || m.s > 3.4) && !view && c.open < 0.05 || m.t > 13) { if (this.active) { this.cam = null; this.leave(); } else this.reset(); }
  }
  // Another fear's floor, and this one lives in it too: a few things too many, and now and then it is one of them. Whoever touches it is given away: it stands up, says so with all its drawers, and lies down again
  second(k = 0.5) { if (!(k > 0)) return this.reset(); if (this.active && !this.guest) return; const first = !this.guest; if (this.cam) { this.cam = null; this.leave(); } super.second(k); if (!first) return this.want(this.layout().filter(q => q.st === 1 || k > 0.65 && q.st === 2 && q.n !== 'door'), false); this.state = 'guest'; this.level = 0; this.out = false; this.nextT = rnd(8, 16); this.want(this.layout().filter(q => q.st === 1), false); }
  visit(dt, t) {
    if (this.hold) { this.nextT = Math.max(this.nextT, 6); if (this.m === 'stand') this.going = 1; else if (this.m === 'away') return; }
    this.pressure = 0.1 + 0.3 * this.guest; if (this.m === 'away') { if ((this.nextT -= dt) > 0) return; this.out = true; this.wait = 0; this.prowl(dt, t); if (this.m === 'away') this.nextT = 2; else this.nextT = rnd(26, 42); return; }
    if (this.m === 'stand') { if (!this.going && (this.nextT -= dt) < 0) { this.going = 1; } this.prowl(dt, t); if (this.m === 'away') this.nextT = rnd(24, 40); }
  }
  catch() { if (this.guest || this.state === 'grab' || this.facing && this.faced >= 1) return; const p = this.P; this.g0 = { yaw: p.yaw, pitch: p.pitch }; this.grabT = 0; this.unblock(); super.catch(); if (this.hand) this.hand.visible = false; }
  // the bare lamp without shadow, so that its face is seen at the very last. Borrowed by lampOwner, given back in clearAll()
  shine(x, y, z, k, color = 0xe8e2d0) { const W = this.world, l = W.lampLight; if (W.lampOwner && W.lampOwner !== 'fake') return; if (!this.lampWas) this.lamp0 = { p: l.position.clone(), c: l.color.getHex(), k: l.intensity, d: l.distance }; W.lampOwner = 'fake'; this.lampWas = true; l.position.set(x, y, z); l.color.setHex(color); l.intensity = k; l.distance = 2.6; }
  lampBack() { if (!this.lampWas) return; this.lampWas = false; this.world.lampOwner = null; const l = this.world.lampLight, o = this.lamp0; l.position.copy(o.p); l.color.setHex(o.c); l.intensity = o.k; l.distance = o.d; }      // as it was; the world moves it on from there
  clearAll() { this.clear(); this.leave(); this.lampBack(); if (this.hand) this.hand.visible = false; if (this.fc) { this.world.unsolid(this.fc); this.fc = null; } const c = this.c, G = this.G; c.hold = null; c.y = 0; c.jaw = c.jawTo = 0; c.nod = c.tilt = 0; c.w = { ...CALM }; c.c = { ...CALM }; c.u.uPushK.value = c.u.uHole.value = 0; c.u.uCut.value = c.u.uDark.value = 0; c.hands = c.peer = null; c.slide = 0; if (this.dusk || this.lit0) { this.dusk = this.lit0 = false; if (this.P) this.P.interference = 0; } this.light(); c.grips = 0; this.failT = 0; c.look = null; if (G && this.touched) { for (const k of ['dread', 'shake', 'breath']) G.fx[k] = 0; for (const l of ['o_fear', 'heart', 'breath']) this.loop(l, 0); } if (this.lx) { const D = G?.director; for (const l of this.lx.L) this.world.light(l.n, D?.bright ?? 1, { rate: 6 }); } if (this.held0 && this.P) this.P.torchOn = true; if (c.keep) c.keep = {}; c.turnHead = 0; c.x0 = 0; this.past = this.dip = this.back = 0; this.askd = false; this.warm = 0; this.blank(); }
  reset() { const x = this.lx; this.clearAll(); x?.L.forEach((l, i) => this.world.light(l.n, x.was[i], { rate: 9 })); super.reset(); this.pos.x = this.pos.z = 0; this.place(); }

  // ---------- the last corridor ----------
  // The things stand along both walls and look at you. The end wall with the door in it is not the end wall. It comes out of it, gets down on its hands, and waits
  face() {
    this.clearAll(); if (!this.active) { this.active = true; this.group.visible = true; } if (this.level < 1) this.level = 3; super.face(); const L = []; let i = 0; for (let x = 29.2; x < 38.6; x += 1.32, i++) { const n = ['chair', 'coat', 'chair', 'boxes', 'chair', 'coat', 'cabinet', 'chair'][i % 8], S = SHAPES[n], s = i % 2 ? 1 : -1; L.push({ n, x, z: s < 0 ? 15.2 + S.foot[1] / 2 + 0.05 : 17 - S.foot[1] / 2 - 0.05, yaw: n === 'boxes' || n === 'cabinet' ? (s < 0 ? 0 : PI) : -PI / 2 + s * 0.45 }); } for (const q of L) if (this.edge(q) > 0.5) this.add(q);
    this.c.fold('gate', 41.965, 16.1, -PI / 2); this.m = 'gate'; this.T = 0; this.unseen = true; this.fc = this.world.solid({ x0: 41.7, x1: 42.05, y0: 0, y1: 2.6, z0: 15.2, z1: 17, light: false, sight: false, tag: 'prop', m: 'paint' }); this.fc.on = this.P.pos.x < 40; this.fx0 = 41.7; this.near = false; this.spot(); this.lit([0.13, 0.1, 0.13, 0.1, 0.1], 2); this.doorLamp(1); if (!this.G.settings.calm) this.world.setAmbient({ hemi: 0.035, env: 0.035, moon: 0.3 });
  }
  // the five lamps of the corridor, from here to the door. Only in here are they its own; clearAll() leaves them to the story again
  lit(k, rate = 3, flicker = 0) { const L = this.lx ||= { L: this.world.lamps.filter(l => l.zone === 'exit').sort((a, b) => a.x - b.x), k: [], ck: 0 }; L.was ||= L.L.map(l => l.goal); k.forEach((v, i) => { if (v === null || !L.L[i]) return; if (this.G.settings.calm) v = Math.max(v, 0.3); const was = L.k[i]; L.k[i] = v; this.world.light(L.L[i].n, v, { rate, flicker: this.G.settings.calm ? 0 : flicker }); if (was > 0.05 && v <= 0.05 && this.T >= 0 && L.said !== i) { L.said = i; this.snd('panel_off', { x: L.L[i].x, y: 2.5, z: 16.1 }, 0.8); } }); }
  // the pool of light at the door, and nowhere else
  doorLamp(k) { this.shine(41.5, 2.28, 16.1, 1.3 * k, 0xdcebdf); if (this.lampWas) this.world.lampLight.distance = 2.2; }
  wall(x0) { this.fx0 = x0; if (this.fc) this.world.shift(this.fc, { x0 }); }
  // What you have walked past has not stayed at the walls: it stands across the way back, close together, and looks at you
  gather() { const p = this.P.pos, L = this.things.filter(t => t.x < p.x - 1.7).sort((a, b) => b.x - a.x).slice(0, 5); L.forEach((t, i) => { if (this.inView(t.n, t.x, t.z)) return; const x = p.x - 2 - 0.75 * i, z = 16.1 + (i % 2 ? 0.42 : -0.42); if (x < 27.6 || this.inView(t.n, x, z)) return; this.drop(t); this.add({ n: t.n, x, z, yaw: Math.atan2(p.x - x, p.z - z), w: t.w }); }); this.snd('fake_many', null, 0.8); }
  lay() { if (this.held || this.m !== 'box' || this.T < 1.6) return; this.held = true; this.snd('fake_touch', this.hq, 1);  this.P.kick(0.006, 0, 0); this.G.audio.hush?.(2); }
  faceStep(dt, t) {
    const G = this.G, p = this.P, c = this.c, fx = G.fx, x = p.pos.x, calm = G.settings.calm, U_ = c.u; this.T += dt; this.faceT += dt; this.touched = true; c.look = p.eye;
    if (this.lx && (this.lx.ck -= dt) < 0) { this.lx.ck = 0.5; this.lx.L.forEach((l, i) => { if (Math.abs(l.goal - this.lx.k[i]) > 0.02) this.world.light(l.n, this.lx.k[i], { rate: 6 }); }); }
    // nobody gets past what is in front of him
    if (this.fc && this.m !== 'let') { const lim = this.fx0 - 0.27; this.fc.on = x < lim + 0.2; if (x > lim + 0.05) p.pos.x = Math.max(lim, Math.min(x, 41.6) - 2.4 * dt); }
    const hq = this.hq ||= V(); if (this.m === 'gate') { // something leans on the other side of the door. The lamps you have passed go out, until there is only the one above it
      const n = ss(29.5, 32.5, x); U_.uPush.value.set(0.02 + 0.07 * Math.sin(t * 0.7), LEAF + 1.35 + 0.2 * Math.sin(t * 0.43), 0.13, 0.17); U_.uPushK.value = damp(U_.uPushK.value, n * (0.05 + 0.02 * Math.sin(t * 2.3)), 3, dt); if (n > 0.3) this.snd('fake_shift', { x: 41.8, y: 1.3, z: 16.1 }, 0.9, 0.7); fx.dread = 0.2 + 0.25 * n; this.loop('o_fear', 0.25 * n); this.loop('heart', 0.15 + 0.2 * n); this.doorLamp(1);
      // from the door they fail towards you, one after another, and the last one is over your head
      if (x > 28.3) { this.failT = (this.failT || 0) + dt; const past = Math.min(4, 1 + Math.floor(this.failT / 0.8)); if (past > (this.past || 0)) { this.past = past; this.lit([past > 3 ? 0 : null, past > 2 ? 0 : null, past > 1 ? 0 : null, 0, null], 34); } }
      if (x > 34 && this.past > 3) { this.wall(40.15); this.m = 'limbs'; this.T = 0; this.held0 = p.torchOn; if (!calm) p.torchOn = false; this.past = this.failT = 0; this.unseen = false; this.lit([null, null, null, null, 0], 40); this.snd('panel_die', { x: 41, y: 2.5, z: 16.1 }, 0.7); G.audio.hush?.(1.2); } return; }
    if (this.m === 'let') return this.release(dt);
    if (this.m === 'limbs') { // The lamp over the door goes out for a moment. When it is back the door stands open, on nothing, and hands come round the frame, one after another
      const T = this.T, n = T - 0.75, k = calm ? 1 - 0.4 * Math.sin(PI * clamp(T / 0.9)) : T < 0.45 ? 0 : T < 0.55 ? 0.5 : T < 0.62 ? 0.1 : T > 6 ? 0.75 - 0.5 * ss(0, 1, Math.sin(t * 31) * Math.sin(t * 13)) : 0.9; this.doorLamp(k * (calm ? 1 : lerp(1, 0.3, ss(37, 39.6, x)))); U_.uPushK.value = damp(U_.uPushK.value, 0, 12, dt); U_.uHole.value = calm ? ss(0.1, 0.7, T) : T > 0.2 ? 1 : 0; c.open = 0; c.grips = Math.max(1e-3, n); fx.dread = 0.45; this.loop('o_fear', 0.4 * (1 - ss(5, 6.4, T))); this.loop('heart', 0.4);
      const come = n > 3.4 ? 4 : n > 2.5 ? 3 : n > 1.5 ? 2 : n > 0.4 ? 1 : 0; if (come > (this.dip || 0)) { this.dip = come; const g = GRIPS[come - 1]; this.snd('fake_step', { x: 41.9, y: g[2] ? 2.05 : g[5], z: 16.1 + 0.45 * g[1] }, 0.8, 0.8); if (come === 1) this.snd('fake_open', { x: 41.9, y: 1.4, z: 16.1 }, 0.7, 0.6); }
      if (T > 7) { this.dip = 0; this.m = 'dark'; this.T = 0; c.grips = 0; U_.uHole.value = 0; this.lampBack(); this.snd('panel_off', { x: 41, y: 2.5, z: 16.1 }, 1); c.w = { ...CALM, low: 0.5, sway: 0.2 }; c.jawTo = 0.6; this.held0 ||= p.torchOn; if (!calm) p.torchOn = false; this.snd('fake_drawer', { x: 41.6, y: 1.4, z: 16.1 }, 1); this.gather(); } return; }
    if (this.m === 'dark') { // and it comes out. You hear how far
      const T = this.T, xc = clamp(x + 1.55, 37.6, 41.2); if (!calm) p.torchOn = false; U_.uPushK.value *= Math.exp(-9 * dt); fx.dread = 0.5; this.loop('heart', 0.55);
      if (c.shape.name === 'gate') { c.open = Math.max(c.open, ss(-0.25, 0.75, T)); const v = 3.4 * ss(0.35, 0.8, T), to = xc + 0.05; c.vel.x = c.x > to ? -Math.min(v, (c.x - to) / Math.max(dt, 1e-3)) : 0; c.vel.z = (16.1 - c.z) * 2; if (T > 0.9 && c.x < to + 0.12) { c.vel.set(0, 0, 0); c.open = 1; c.wear('cabinet'); this.foldT = 0; this.snd('fake_fold', { x: c.x, y: 0.8, z: c.z }, 1, 1.15); this.wall(c.x - 0.34); } }
      else { this.foldT += dt; c.vel.set(0, 0, 0); c.jawTo = 0; c.open = 1 - ss(0, 0.75, this.foldT); if (this.foldT > 1.25) { c.open = 0; this.m = 'box'; this.T = 0; this.op = 0; this.wall(c.x - 0.34); if (this.held0 && !calm) { p.torchOn = true; this.snd('torch_click', null, 0.8); } this.held0 = null; this.loop('heart', 0.2); } } return; }
    // A cabinet, in the middle of the way, nearer than it was. It is only one until you lay your hand on it: then it opens under your hand
    c.open = 0; { const at = Math.min(41, Math.max(c.x, x + 0.5)); c.vel.x = clamp((at - c.x) / Math.max(dt, 1e-3), 0, 0.8); c.vel.z = (16.1 - c.z) * 2; }
    { const T = this.T, z = c.slide = 0.1 * ss(0.15, 0.9, T); if (!this.op) { this.op = 1; this.snd('fake_drawer', { x: c.x, y: 1.2, z: c.z }, 0.6, 0.6); } this.heldT = this.held ? (this.heldT || 0) + dt : Math.max(0, (this.heldT || 0) - dt * 3); c.hands = [{ l: 'lL', x: 0.03, y: 1.292, z: 0.291 + z, s: 1, n: T - 0.75, H: 1.2, grab: ss(0.35, 1.5, this.heldT) }]; c.out(0.03, 1.33, 0.32 + z - c.shape.out, hq); }
    // whoever does not know what it wants is told, once, after ten seconds
    if (!this.held && this.got < 0.02) { if ((this.askT += dt) > 10 && !this.G.director?.told && !this.askd) { this.askd = true; if (this.G.director) this.G.director.told = true; this.snd('fake_breath', hq, 1, 0.75); this.G.director?.say?.(INFO.face, 3.4); } } else this.askT = 0;
    const d = Math.hypot(x - c.x, p.pos.z - c.z), f = G.camera.getWorldDirection(this._f ||= V()), h = hq, e = p.eye, l = h.distanceTo(e) || 1, looks = ((h.x - e.x) * f.x + (h.y - e.y) * f.y + (h.z - e.z) * f.z) / l; this.near = d < 1.5 && looks > 0.45;
    // the hand is on it: by the use key, or by walking right up against it
    if (this.near && d < 0.95 && !this.held && this.T > 2 && (this.leanT = (this.leanT || 0) + dt) > 0.35) this.lay(); if (!this.near) this.leanT = 0;
    if (this.held && (d > 1.95 || looks < -0.2)) { this.held = false; this.anger++; this.snd('fake_drawer', h, 1.1); if (!calm) p.kick(-0.02, 0, 0.02); if (this.anger > 2) { this.catch(); return; } }
    this.got = clamp(this.got + (this.held ? dt / 9 : -dt / 5)); const q = this.got, a = this.anger; this.faced = Math.min(0.98, q); c.w = { ...CALM, up: lerp(0.35, 0.12, ss(0.3, 1, q)), low: lerp(0.15, 0.75, q), squeeze: 0.7, reach: 0, sway: 1 - 0.7 * q }; c.jawTo = this.held ? lerp(0.3, 0, ss(0.1, 0.6, q)) : 0.15 + 0.35 * Math.min(a, 2); c.tilt = 0.42 * Math.sin(t * 0.5) * (1 - q); c.nod = 0.25 * ss(0.5, 1, q);
    // its fingers close. Then it looks up, over the top of the cabinet, at your hand, at you; and lays its head down
    { const k = ss(0.2, 0.42, q) * (this.held ? 1 : 0.999); c.peer = { x: -0.2, y: 0.95 + 0.56 * k - 0.1 * ss(0.72, 0.98, q), z: -0.36, k: k > 0.001 ? 1 : 0, nod: 0.5 * ss(0.7, 0.98, q) + 0.25 * (1 - ss(0.4, 0.5, q)), tilt: 0.4 * Math.sin(t * 0.5) * (1 - q), jaw: 0.4 * Math.min(a, 2) }; if (k > 0.05 && !this.rose) { this.rose = true; this.snd('fake_shift', { x: c.x + 0.4, y: 1.3, z: c.z }, 0.8, 0.6, true); } }
    fx.dread = lerp(0.45, 0.1, q); fx.shake = calm ? 0 : this.held ? 0.12 * (1 - q) : 0; this.loop('o_fear', 0.45 * (1 - q)); this.loop('heart', 0.4 * (1 - 0.7 * q)); if (this.held && (this.breathT -= dt) < 0) { this.breathT = lerp(2.2, 4.2, q); this.snd('fake_breath', h, 0.8 - 0.3 * q, lerp(1.15, 0.8, q)); }
    if (this.hand) { const on = this.held ? 1 : this.near ? 0.42 : 0; this.reach = damp(this.reach, on, on > this.reach ? 3.2 : 6, dt); this.palm(t, this.held ? 1 - q : 1); }
    // cold at first, then warm
    if (this.T > 0.8) { const m = this._lc ||= new THREE.Color(); m.setHex(0xa9c4dc).lerp(this._lw ||= new THREE.Color(0xffc890), q); this.warm = damp(this.warm || 0, this.held ? 0.75 + 0.35 * q : 0.3, 2.5, dt); this.shine(lerp(e.x, h.x, 0.45), lerp(e.y, h.y, 0.45) + 0.06, e.z - 0.26, this.warm, m.getHex()); } else if (this.lampWas) { this.lampBack(); this.warm = 0; }
    if (q >= 1) { this.faced = 1; this.m = 'let'; this.T = 0; this.held = false; c.jawTo = 0; this.snd('fake_fold', h, 0.7, 0.8); }
  }
  // your own hand. It lies on the back of the other one
  palm(t, shake) { const h = this._hc ||= V(), G = this.G; G.camera.updateMatrixWorld(); h.copy(this.hq); G.camera.worldToLocal(h); const l = h.length(); if (l > 0.95) h.multiplyScalar(0.95 / l); layHand(this.hand, h, 0.05, this.reach, t, G.settings.calm ? 0.3 * shake : shake); }
  // it was only a door
  release(dt) {
    if (this.hand && this.reach > 0) { this.reach = damp(this.reach, this.T < 0.5 ? 1 : -0.05, 3, dt); if (this.reach < 0.02) { this.reach = 0; this.hand.visible = false; } else this.palm(this.T, 0); }
    const c = this.c, q = Math.exp(-this.T * 1.4), fx = this.G.fx; fx.dread = 0.1 * q; fx.shake = 0; this.loop('o_fear', 0); this.loop('heart', 0.12 * q); if (this.gone) return; const T = this.T; if (this.lampWas) this.world.lampLight.intensity = (this.warm || 0) * (1 - ss(0.8, 2, T)); if (this.fc && this.fx0 < 41) { this.world.unsolid(this.fc); this.fc = null; }
    // it goes to the wall, where such a thing belongs, and is one. The lamps come back, the one above the door first
    const k = 1 - Math.exp(-5 * dt), done = T < 1.2; c.w = { ...CALM, low: 0.3, squeeze: 0.5 }; c.vel.set(done ? 0 : clamp((Math.min(40.9, c.x0 ||= Math.min(40.9, c.x + 0.35)) - c.x) * 4, -0.6, 1), 0, done ? 0 : clamp((15.53 - c.z) * 5, -0.55, 0)); if (T > 1.1) c.yaw += wrap(0 - c.yaw) * k; { const u = ss(0.5, 1.2, T); if (c.hands) { c.hands[0].grab = 1 - ss(0, 0.45, T); c.hands[0].off = u; c.hands[0].n += dt; } if (c.peer) { c.peer.y -= dt * 0.7; if (T > 0.9) c.peer = null; } c.slide = 0.1 * (1 - ss(1.1, 1.4, T)); if (T > 1.25) c.hands = null; if (T > 1.2 && !this.slid) { this.slid = true; this.snd('fake_shift', { x: c.x, y: 0.3, z: c.z }, 0.9, 0.8, true); } } if (T > 0.9 && !this.back) { this.back = 1; if (!this.G.settings.calm) this.world.setAmbient({ hemi: 0.3, env: 0.3, moon: 0.5 }); this.lit([0.2, 0.3, 0.4, 0.5, 0.7], 1.2); }
    if (T > 3) { c.slide = 0; c.hands = c.peer = null; this.gone = true; this.back = 0; c.x0 = 0; c.open = 0; c.vel.set(0, 0, 0); c.update(1e-3); this.lampBack(); this.warm = 0; this.s = { n: 'cabinet', x: c.x, z: c.z, yaw: 0, on: true }; this.s.c = this.solid(this.s); for (const t of this.things) t.w = 1; this.level = 0; }
  }

  // ---------- it has you ----------
  // It is in front of you, and then it is a wardrobe, and you are in it. It looks in until the doors are shut
  grab(dt) {
    const G = this.G, p = this.P, c = this.c, g = this.g0, calm = G.settings.calm, T = this.grabT += dt; this.touched = true; if (!g.on) { g.on = true; g.v = CAUGHT++ % 3; g.to = Math.atan2(-(c.x - p.pos.x), -(c.z - p.pos.z)); c.open = 1; c.wear('case'); c.vel.set(0, 0, 0); c.w = { ...CALM, up: 1, reach: 0.4, sway: 0.3 }; c.jawTo = 1; this.snd('o_sting_big', null, 0.9); this.snd('fake_close', null, 1); p.kick(-0.05, 0, 0.06); this.loop('breath', 0); this.loop('heart', 0); this.loop('o_fear', 0); this.d0 = clamp(Math.hypot(c.x - p.pos.x, c.z - p.pos.z), 0.6, 1.4); }
    // first all of it, in the light, near enough to count its teeth of a drawer; then the panels come round from both sides, and only the last half second is a slit with its face in it. A little otherwise each time
    const v = g.v, turn = ss(0, 0.26, T); p.yaw = p.look.yaw = g.yaw + wrap(g.to - g.yaw) * turn; p.pitch = p.look.pitch = lerp(g.pitch, 0.03, turn); const e = p.eye, y = p.yaw, k = 0.3 * ss(0.62, 0.9, T) + 0.47 * ss(0.95, 1.5, T); c.jawTo = v === 1 ? (T > 1.0 ? 0.9 : 0.05) : T < 1.05 ? 0.75 : 0.15; c.t += dt; for (const w in c.c) c.c[w] = damp(c.c[w], c.w[w], 7, dt); c.jaw = damp(c.jaw, c.jawTo, 6, dt); c.breath += dt * 3; c.look = null; c.tilt = [0.42, -0.95, 0.12][v] * ss(0.35, 1.2, T); c.nod = [0, 0, 0.3][v] * ss(0.3, 0.9, T);
    c.solve(dt); c.shut(k, lerp(Math.max(this.d0 - 0.05, 0.72), 0.5, ss(0.3, 1.25, T))); const m = this.group; m.position.set(e.x, e.y, e.z); m.rotation.y = y + PI; this.shine(e.x - Math.sin(y) * 0.2 + Math.cos(y) * 0.1, e.y + 0.09, e.z - Math.cos(y) * 0.2 - Math.sin(y) * 0.1, 0.8 * ss(0.03, 0.25, T) * (1 - 0.35 * ss(1, 1.5, T))); G.fx.shake = calm ? 0 : 0.4 * (1 - ss(0.1, 0.4, T)) + 0.3 * ss(1.35, 1.6, T); G.fx.dread = 0.35; G.fx.breath = 0.5 * ss(0.8, 1.4, T);
  }

  // ---------- every frame ----------
  update(dt, t, G) {
    super.update(dt, t, G); U.uT.value = t; if (!this.G) return; if (this.state === 'grab') { this.gloom(dt); this.grab(dt); this.lives(dt); return; } this.lives(dt); if (this.cam) this.cameoStep(dt); else if (this.active) {
      this.use(); if (this.state === 'grab') return;
      if (this.facing) this.faceStep(dt, t); else {
        if (this.m === 'wake') this.waking(dt); else if (this.m === 'chase') this.chase(dt); else if (this.m === 'fold') this.folding(dt); else if (this.m === 'stare') { this.T += dt; this.turnTo(this.P.pos, 4, dt); this.c.w.sway = 0.3; if (this.T > 2.2) this.tire(true); } else if (this.guest) this.visit(dt, t); else if (!((this.gl || this.state === 'hunt') && this.glance(dt))) this.prowl(dt, t);
        if (this.state === 'grab') { this.grab(1e-4); return; } if ((this.level || this.guest) && !this.gl && (this.m === 'away' || this.m === 'stand')) for (const q of this.things) if (this.far(q) < 1.6 && this.leaning(q, dt)) { this.touch(q); break; }
        if (!this.guest) this.mood(dt);
      } } if (this.G) this.gloom(dt); if (this.m !== 'away' && !this.gone) { this.c.update(dt); this.spot(); }
    if (this.active && !this.guest) { const D = G.director; if (!this.facing && D?.fear === this && D.sign?.m.visible) D.sign.m.visible = false;      // what to do at the end is said at the end
      if (!this.pre && !this.level && this.state === 'quiet' && this.age > 9 && (this.preT -= dt) < 0) { this.preT = 0.3; this.pre = this.peekAt(0); } }
  }
  mood(dt) { const awake = this.m === 'wake' || this.m === 'chase', d = this.m === 'away' ? 99 : this.far(this.c), h = this.state === 'hunt', a = awake ? 0.55 + 0.45 * ss(6, 1, d) : h && this.m === 'stand' ? 0.12 + 0.3 * ss(6, 1.5, d) + 0.3 * this.D : 0; this.fear = damp(this.fear || 0, a, awake ? 4 : 1.2, dt); if (this.fear < 0.004 && !a) { if (this.touched) { this.touched = false; this.fear = 0; this.loop('o_fear', 0); this.loop('heart', 0); this.G.fx.dread = this.G.fx.shake = 0; } return; } this.touched = true; this.loop('o_fear', this.fear); this.loop('heart', this.fear * 0.55); this.G.fx.dread = 0.55 * this.fear; this.G.fx.shake = this.m === 'chase' && !this.G.settings.calm ? 0.3 * ss(3, 1, d) : 0; }
}
