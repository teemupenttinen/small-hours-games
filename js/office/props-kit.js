// The workshop for the furniture: a builder that writes any number of small things into one mesh, and the one material they all share.
// Colour, roughness, metal and the kind of surface travel with each vertex, print comes from one atlas (props-atlas.js), so a whole furnished room is a single draw.
import * as THREE from 'three';
import { uv } from './props-atlas.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
export const M4 = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s));
const hex = c => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; }, WHITE = uv('white'), _p = V(), _n = V();

// ---------- surfaces ----------
// c colour, r roughness, m metal, k kind: 0 moulded plastic, 1 woven cloth, 2 metal, 3 paper, 4 laminate (grain along x), 5 cardboard, 6 clean gloss, 7 painted steel, 8 old mirror
const S = (c, r, k = 0, m = 0, o = {}) => ({ c: hex(c), r, k, m, ...o });
export const MAT = {
  black: S(0x17181a, .52), soft: S(0x101113, .82), bezel: S(0x1b1c1e, .4), glassOff: S(0x050607, .09, 6), beige: S(0xb3aa94, .55), grey: S(0x5f6366, .55), pale: S(0xa9aba8, .5), white: S(0xc9c9c4, .42), whiteGoods: S(0xc4c6c3, .28, 7),
  top: S(0xa8987c, .46, 4), topGrey: S(0x9a9b98, .5, 4), walnut: S(0x4a3020, .4, 4), oak: S(0x8d6f49, .5, 4), birch: S(0xb39a72, .5, 4), edge: S(0x2b2c2d, .6), steel: S(0x8f9497, .34, 2, .85), chrome: S(0xb5b8ba, .16, 2, 1), frame: S(0x6d7174, .45, 7, .25), dark: S(0x242629, .5, 7, .2), locker: S(0x7e8583, .48, 7, .1), rack: S(0x15171a, .5, 7, .2),
  cloth: S(0x3a4756, 1, 1), seat: S(0x23272d, .96, 1), cloth2: S(0x5b4a3c, 1, 1), paper: S(0xd2d0c7, .86, 3), print: S(0xffffff, .82, 3), gloss: S(0xffffff, .3, 6), card: S(0x9c7a50, .92, 5), kraft: S(0x8a6a42, .92, 5), rubber: S(0x0c0c0d, .9), china: S(0xcfccc0, .2, 6), leaf: S(0x54602a, .6), dead: S(0x6b5130, .85), soil: S(0x1c140d, 1), clay: S(0x8a4f36, .8), brass: S(0xb08a42, .32, 2, 1), red: S(0x8c2018, .4), amber: S(0xb06a1c, .4), tube: S(0x9ba0a3, .3, 2, .9), water: S(0x8fb0c0, .06, 6), mirror: S(0x7d8785, .045, 8, 1), leather: S(0x1d1814, .48), tile: S(0xc6cac6, .16, 6), hpl: S(0x7f8d90, .4),
};
export const tint = (m, c, o) => ({ ...m, c: typeof c === 'number' ? hex(c) : m.c.map((v, i) => v * c[i % c.length]), ...o });

// ---------- lamps that belong to things: every vertex may glow, in one of 24 groups that can be switched ----------
export const GROUP = { always: 0, vending: 1, server: 2, coffee: 3, copier: 4, fridge: 5, mine: 6, phone: 7, exit: 12 };
const uni = { uGlow: { value: new Float32Array(24).fill(1) }, uTime: { value: 0 }, tDet: { value: null } };
export const glow = uni.uGlow.value, clock = uni.uTime;

// ---------- the material ----------
// a tile of wear, 512 x 512: r clouds (dust, hands), g hairlines and grain, b weave, a wide soft stains
function detail() {
  const N = 512, d = new Uint8Array(N * N * 4), lat = (f, s) => { const g = new Float32Array(f * f); let q = s; for (let i = 0; i < g.length; i++) g[i] = (q = (q * 16807) % 2147483647) / 2147483647; return (x, y) => { const u = x * f / N, v = y * f / N, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, A = a * a * (3 - 2 * a), B = b * b * (3 - 2 * b), h = (p, r) => g[(p % f) + (r % f) * f]; return (h(i, j) * (1 - A) + h(i + 1, j) * A) * (1 - B) + (h(i, j + 1) * (1 - A) + h(i + 1, j + 1) * A) * B; }; };
  const L = [[4, 11], [8, 23], [16, 37], [32, 51], [64, 73], [128, 91], [256, 113]].map(a => lat(...a)), mid = new Float32Array(N * N); let q = 77; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 240; k++) { let x = r() * N, y = r() * N; const a = (r() - .5) * 1.2 + (r() < .3 ? 1.5 : 0), l = 20 + r() * 150, w = .25 + r() * .7; for (let i = 0; i < l; i++) { const X = ((x + Math.cos(a) * i | 0) + N * 4) % N, Y = ((y + Math.sin(a) * i | 0) + N * 4) % N; mid[X + Y * N] = Math.max(mid[X + Y * N], w * Math.sin(PI * i / l)); } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (x + y * N) * 4, f = L[2](x, y) * .3 + L[3](x, y) * .28 + L[4](x, y) * .22 + L[5](x, y) * .2, a = (x + y) % 8, b = (x + 512 - y) % 8, over = (Math.floor(x / 4) + Math.floor(y / 4)) % 2, t = over ? Math.sin(PI * ((x % 4) + .5) / 4) : Math.sin(PI * ((y % 4) + .5) / 4);
    d[i] = 255 * Math.min(1, Math.max(0, (f - .5) * 1.9 + .5)); d[i + 1] = 255 * Math.min(1, mid[x + y * N] * .75 + L[6](x, y) * .25); d[i + 2] = 255 * (t * .75 + L[5](x, y) * .25); d[i + 3] = 255 * Math.min(1, Math.max(0, (L[0](x, y) * .5 + L[1](x, y) * .3 + L[3](x, y) * .2 - .5) * 1.7 + .5)); }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function material(print, o = {}) {
  uni.tDet.value = detail();                                             // made anew with every world: main.js throws the old world's pictures away
  const m = new THREE.MeshStandardMaterial({ map: print, vertexColors: true, roughness: 1, metalness: 1, ...o }); m.name = 'props'; m.userData.tile = 1; m.det = uni.tDet.value;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = 'attribute vec4 aS; attribute float aG; uniform float uGlow[24]; uniform float uTime; varying vec3 vOP, vON; varying vec4 vS;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vOP = position; vON = normal; vS = aS; { float g = floor(aG+.001), s = fract(aG+.001)*7.; vS.w *= 4.*uGlow[int(g)]; if(s > .05){ float q = floor(uTime*(1.+fract(s*3.7)*6.)+s*40.); vS.w *= fract(sin(q*12.9898+s*78.233)*43758.5453) > fract(s*5.3)*.8 ? 1. : .06; } }`);
    s.fragmentShader = 'uniform sampler2D tDet; uniform mat3 normalMatrix; varying vec3 vOP, vON; varying vec4 vS;\nvec2 pU; float pK; vec4 pA, pB; vec3 pT, pV;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 a = abs(vON); pK = floor(vS.z*8.+.5); if(a.y > a.x && a.y > a.z){ pU = vOP.xz; pT = vec3(1.,0.,0.); pV = vec3(0.,0.,1.); } else if(a.x > a.z){ pU = vOP.zy; pT = vec3(0.,0.,1.); pV = vec3(0.,1.,0.); } else { pU = vOP.xy; pT = vec3(1.,0.,0.); pV = vec3(0.,1.,0.); }
          pA = texture2D(tDet, pU*.83+.13); pB = texture2D(tDet, pU*3.7); float up = smoothstep(.6, .95, vON.y), k = 1.;
          if(pK == 1.){ float w = texture2D(tDet, pU*4.6).b; k = .62+.62*w; k *= .84+.32*pA.a; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2,.19,.175), .1*pA.r*up+.03); }
          else if(pK == 4.){ vec4 g = texture2D(tDet, pU*vec2(.35,4.3)), h = texture2D(tDet, pU*vec2(1.1,15.)); k = .8+.26*g.r+.2*(h.r-.5)+.1*(pA.a-.5); diffuseColor.rgb *= mix(vec3(1.06,.97,.88), vec3(.97,1.,1.04), g.a); }
          else if(pK == 5.){ k = .8+.3*pA.r+.16*(texture2D(tDet, pU*vec2(9.,1.2)).r-.5); }
          else if(pK == 8.){ vec2 q = vec2(vOP.z-16.2, vOP.y-1.5); float e = min(1.1-abs(q.x), .42-abs(q.y)), w = texture2D(tDet, pU*vec2(1.9,.17)+.4).a, rot = smoothstep(.10,.0, e+.16*(pA.r-.5)); k = 1.-.8*rot-.12*smoothstep(.45,.9,w); pT.x = max(rot, .55*smoothstep(.35,.95,w)*smoothstep(.2,-.42,q.y)); } else if(pK == 3.) k = .93+.1*pA.r; else k = .88+.2*pA.r;
          diffuseColor.rgb *= k; if(pK != 1. && pK != 3.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19,.18,.165), up*.13*pA.a*step(.2, vS.x)); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vS.x; { float h = pA.r-.5; if(pK == 6.) roughnessFactor += .10*smoothstep(.45,.9,pA.a)+.05*pB.g; else if(pK == 8.) roughnessFactor += .5*pT.x+.04*pB.g; else if(pK == 2.) roughnessFactor += .22*h+.2*pB.g; else if(pK == 4. || pK == 0. || pK == 7.) roughnessFactor += (pK == 4. ? .3 : .17)*h+.14*pB.g; roughnessFactor = clamp(roughnessFactor, .05, 1.); }`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vS.y;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float s = pK == 1. ? 4.6 : pK == 5. ? 7. : 9., e = pK == 1. ? .0011 : .0009, a = pK == 1. ? .55 : pK == 5. ? .16 : pK == 0. || pK == 7. ? .07 : 0.; if(a > 0.){ vec4 w = pK == 1. ? vec4(0.,0.,1.,0.) : vec4(1.,0.,0.,0.); float f = 1.-smoothstep(2.,9.,vViewPosition.z), o = dot(texture2D(tDet, pU*s), w), x = dot(texture2D(tDet, (pU+vec2(e,0.))*s), w)-o, y = dot(texture2D(tDet, (pU+vec2(0.,e))*s), w)-o; normal = normalize(normal-normalMatrix*(pT*x+pV*y)*a*f); } }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*vS.w*2.2;');
  };
  m.customProgramCacheKey = () => 'office-props'; return m;
}

// ---------- the builder ----------
export class Kit {
  constructor() { Object.assign(this, { P: [], N: [], U: [], C: [], S: [], G: [], I: [], m: new THREE.Matrix4(), nm: new THREE.Matrix3(), stack: [], q: MAT.black, g: 0, l: 0, uv: WHITE }); }
  use(mat, c) { this.q = c === undefined ? mat : tint(mat, c); return this; }
  // everything built inside fn stands at this place
  at(x, y, z, ry, fn, rx = 0, rz = 0, s = 1) { const was = this.m; this.m = was.clone().multiply(M4(x, y, z, ry, rx, rz, s)); this.nm.getNormalMatrix(this.m); fn(this); this.m = was; this.nm.getNormalMatrix(was); return this; }
  // light: how strongly it shines, in which group; seed 0..1 makes it blink like a drive
  lit(l, g, fn, seed = 0) { const a = this.l, b = this.g; this.l = l; this.g = g + (seed ? .02 + seed * .12 : 0); fn(this); this.l = a; this.g = b; return this; }
  v(x, y, z, a, b, c, u, w, k = 1) { const q = this.q; _p.set(x, y, z).applyMatrix4(this.m); _n.set(a, b, c).applyMatrix3(this.nm).normalize(); this.P.push(_p.x, _p.y, _p.z); this.N.push(_n.x, _n.y, _n.z); this.U.push(u, w); this.C.push(q.c[0] * k, q.c[1] * k, q.c[2] * k); this.S.push(q.r, q.m, q.k / 8, Math.min(1, this.l / 4)); this.G.push(this.g); return this.P.length / 3 - 1; }
  tri(a, b, c) { this.I.push(a, b, c); }
  quad(a, b, c, d, n, cell, k = 1) { const u = cell ? uv(cell) : WHITE, o = this.v(...a, ...n, u[0], u[1], k); this.v(...b, ...n, u[2], u[1], k); this.v(...c, ...n, u[2], u[3], k); this.v(...d, ...n, u[0], u[3], k); this.I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  // a box with eased edges. skip: faces to leave out (x X y Y z Z = +x -x +y -y +z -z). cells: { z: 'paper1' } prints a face
  box(x0, x1, y0, y1, z0, z1, { r = .0025, skip = '', cells } = {}) {
    if (x0 > x1) [x0, x1] = [x1, x0]; const lo = [x0, y0, z0], hi = [x1, y1, z1]; r = Math.min(r, (x1 - x0) * .3, (y1 - y0) * .3, (z1 - z0) * .3); const F = [['x', 0, 1], ['X', 0, -1], ['y', 1, 1], ['Y', 1, -1], ['z', 2, 1], ['Z', 2, -1]], has = (a, s) => !skip.includes(s > 0 ? 'xyz'[a] : 'XYZ'[a]);
    const at = (o, a) => [0, 1, 2].map(i => (o[i] > 0 ? hi[i] : lo[i]) - (i === a || !r || !has(i, o[i]) ? 0 : o[i] * r)), O = (a, s) => (a === 0 ? (s > 0 ? [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] : [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]) : a === 1 ? (s > 0 ? [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] : [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]) : s > 0 ? [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] : [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]);
    const unit = (a, s) => { const n = [0, 0, 0]; n[a] = s; return n; };
    for (const [f, a, s] of F) { if (!has(a, s)) continue; const q = this.q; if (cells?.[f]) this.q = { ...MAT.print, r: q.r, k: q.k === 4 ? 3 : q.k }; this.quad(...O(a, s).map(o => at(o, a)), unit(a, s), cells?.[f]); this.q = q; }
    if (!r) return this; for (let a = 0; a < 3; a++) for (let c = a + 1; c < 3; c++) for (const s of [-1, 1]) for (const t of [-1, 1]) { if (!has(a, s) || !has(c, t)) continue; const k = 3 - a - c, o = w => { const q = [0, 0, 0]; q[a] = s; q[c] = t; q[k] = w; return q; }, na = unit(a, s), nc = unit(c, t); this.strip([[at(o(-1), a), na], [at(o(1), a), na], [at(o(1), c), nc], [at(o(-1), c), nc]]); }
    return this;
  }
  strip(q) { const [a, b, c] = q.map(p => p[0]), e = b.map((v, i) => v - a[i]), f = c.map((v, i) => v - a[i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], d = q.reduce((t, p) => t + p[1][0] * n[0] + p[1][1] * n[1] + p[1][2] * n[2], 0), o = this.P.length / 3; for (const [p, m] of q) this.v(...p, ...m, WHITE[0], WHITE[1]); d > 0 ? this.I.push(o, o + 1, o + 2, o, o + 2, o + 3) : this.I.push(o, o + 2, o + 1, o, o + 3, o + 2); }
  // sheet of w x h standing in the xy plane, facing +z, its middle at the origin; bend lifts it: fn(u, v) -> z. two: seen from behind as well
  sheet(cell, x, y, z, w, h, { fn, n = fn ? 6 : 1, two = false } = {}) {
    const u = cell ? uv(cell) : WHITE, e = .002, zz = fn || (() => 0); for (const s of two ? [1, -1] : [1]) { const o = this.P.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const a = i / n, b = j / n, q = zz(a, b), dx = (zz(a + e, b) - q) / (e * w), dy = (zz(a, b + e) - q) / (e * h); this.v(x + (a - .5) * w, y + (b - .5) * h, z + q, -dx * s, -dy * s, s, u[0] + (u[2] - u[0]) * a, u[1] + (u[3] - u[1]) * b); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = o + i + j * (n + 1), b = a + n + 1; s > 0 ? this.I.push(a, a + 1, b + 1, a, b + 1, b) : this.I.push(a, b + 1, a + 1, a, b, b + 1); } } return this;
  }
  // a round picture facing +z
  disc(cell, x, y, z, r, n = 28) { const u = uv(cell), o = this.v(x, y, z, 0, 0, 1, (u[0] + u[2]) / 2, (u[1] + u[3]) / 2); for (let i = 0; i <= n; i++) { const a = 2 * PI * i / n, c = Math.cos(a), s = Math.sin(a); this.v(x + c * r, y + s * r, z, 0, 0, 1, u[0] + (u[2] - u[0]) * (c + 1) / 2, u[1] + (u[3] - u[1]) * (s + 1) / 2); if (i) this.I.push(o, o + i, o + i + 1); } return this; }
  // a level plate with a round hole in it
  hole(x0, x1, z0, z1, y, cx, cz, r, n = 32) {
    const A = []; for (let i = 0; i < n; i++) A.push(2 * PI * (i + .37) / n - PI); for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) A.push(Math.atan2(z - cz, x - cx)); A.sort((a, b) => a - b); A.push(A[0] + 2 * PI); const o = this.P.length / 3;
    A.forEach((a, i) => { const c = Math.cos(a), s = Math.sin(a), t = Math.min(((c > 0 ? x1 : x0) - cx) / (c || 1e-9), ((s > 0 ? z1 : z0) - cz) / (s || 1e-9)); this.v(cx + c * r, y, cz + s * r, 0, 1, 0, WHITE[0], WHITE[1]); this.v(cx + c * t, y, cz + s * t, 0, 1, 0, WHITE[0], WHITE[1]); if (i) { const p = o + i * 2 - 2; this.I.push(p, p + 3, p + 1, p, p + 2, p + 3); } }); return this;
  }
  // the same, lying on its back at height y; ry turns it. North of the picture points to -z
  flat(cell, x, y, z, w, h, ry = 0, o) { return this.at(x, y, z, ry, () => this.at(0, 0, 0, 0, () => this.sheet(cell, 0, 0, 0, w, h, o), -PI / 2)); }
  // turned on a lathe round +y. p: [[radius, y], ...] from bottom to top; hard: angles sharper than this stay edges
  turn(p, n = 16, { x = 0, y = 0, z = 0, a0 = 0, a1 = 2 * PI } = {}) {
    for (let i = 0; i < p.length - 1; i++) { const [r0, y0] = p[i], [r1, y1] = p[i + 1], l = Math.hypot(r1 - r0, y1 - y0); if (l < 1e-6) continue; const N = (j, k) => { const [a, b] = p[j], [c, d] = p[k], m = Math.hypot(c - a, d - b) || 1; return [(d - b) / m, -(c - a) / m]; }, m = N(i, i + 1), pre = i ? N(i - 1, i) : m, post = i < p.length - 2 ? N(i + 1, i + 2) : m, mix = (a, b) => (a[0] * b[0] + a[1] * b[1] > .55 ? [a[0] + b[0], a[1] + b[1]] : a), A = mix(m, pre), B = mix(m, post), o = this.P.length / 3;
      for (let k = 0; k <= n; k++) { const t = a0 + (a1 - a0) * k / n, c = Math.cos(t), s = Math.sin(t); this.v(x + c * r0, y + y0, z + s * r0, c * A[0], A[1], s * A[0], WHITE[0], WHITE[1]); this.v(x + c * r1, y + y1, z + s * r1, c * B[0], B[1], s * B[0], WHITE[0], WHITE[1]); }
      for (let k = 0; k < n; k++) { const a = o + k * 2; if (r0 > 1e-5) this.I.push(a, a + 1, a + 2); if (r1 > 1e-5) this.I.push(a + 1, a + 3, a + 2); } } return this;
  }
  cyl(x, y0, y1, z, r, n = 14, r1 = r, e = .002) { e = Math.min(e, r * .4, (y1 - y0) * .3); return this.turn([[0, y0], [r - e, y0], [r, y0 + e], [r1, y1 - e], [r1 - e, y1], [0, y1]], n, { x, z }); }
  // a pipe through points, smoothed
  tube(pts, r, n = 6, seg = pts.length * 3, straight = false) {
    const c = straight ? null : new THREE.CatmullRomCurve3(pts.map(p => V(...p))), Q = straight ? pts.map(p => V(...p)) : c.getPoints(seg), o = this.P.length / 3, up = V(0, 1, 0), t = V(), a = V(), b = V(); if (straight) seg = pts.length - 1;
    for (let i = 0; i <= seg; i++) { t.copy(Q[Math.min(seg, i + 1)]).sub(Q[Math.max(0, i - 1)]).normalize(); if (!i) { a.crossVectors(t, Math.abs(t.y) > .9 ? V(1, 0, 0) : up).normalize(); } else a.addScaledVector(t, -a.dot(t)).normalize(); b.crossVectors(t, a); for (let k = 0; k <= n; k++) { const w = 2 * PI * k / n, x = Math.cos(w), y = Math.sin(w), nx = a.x * x + b.x * y, ny = a.y * x + b.y * y, nz = a.z * x + b.z * y; this.v(Q[i].x + nx * r, Q[i].y + ny * r, Q[i].z + nz * r, nx, ny, nz, WHITE[0], WHITE[1]); } }
    for (let i = 0; i < seg; i++) for (let k = 0; k < n; k++) { const p = o + i * (n + 1) + k, q = p + n + 1; this.I.push(p, p + 1, q, p + 1, q + 1, q); } return this;
  }
  // a cushion: box w x h x d round the origin with edges of radius r. warp(p) may push every point about, normals follow
  soft(w, h, d, r, { warp, n = 2, cut } = {}) {
    const H = [w / 2, h / 2, d / 2], ln = (a, e) => { const o = []; e = Math.min(r, a); if (a - e < e * .6) return e > .02 ? [-a, -a * .5, a * .5, a] : [-a, 0, a]; for (const t of [0, .3, 1]) o.push(-a + e * t); for (let i = 1; i < n; i++) o.push(-a + e + (2 * a - 2 * e) * i / n); for (const t of [1, .3, 0]) o.push(a - e * t); return o; }, at = p => { const c = p.map((v, i) => Math.max(-(H[i] - r), Math.min(H[i] - r, v))), k = p.map((v, i) => v - c[i]), l = Math.hypot(...k) || 1, q = c.map((v, i) => v + k[i] / l * r); return warp ? warp(q) || q : q; };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { if (cut?.(a, s)) continue; const b = (a + 1) % 3, c = (a + 2) % 3, B = ln(H[b]), C = ln(H[c]), o = this.P.length / 3, pt = (x, y) => { const p = [0, 0, 0]; p[a] = s * H[a]; p[b] = x; p[c] = y; return at(p); }, e = 1e-3;
      for (const y of C) for (const x of B) { const p = pt(x, y), u = pt(x + e, y).map((v, i) => v - pt(x - e, y)[i]), v = pt(x, y + e).map((q, i) => q - pt(x, y - e)[i]); let m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) * s; if (Math.abs(l) < 1e-12) { m = p; l = Math.hypot(...p); } this.v(...p, m[0] / l, m[1] / l, m[2] / l, WHITE[0], WHITE[1]); }
      const nb = B.length; for (let j = 0; j < C.length - 1; j++) for (let i = 0; i < nb - 1; i++) { const p = o + i + j * nb, q = p + nb; s > 0 ? this.I.push(p, p + 1, q + 1, p, q + 1, q) : this.I.push(p, q + 1, p + 1, p, q, q + 1); } }
    return this;
  }
  // any three.js geometry; its colours are used when it has some
  geo(g, m = new THREE.Matrix4(), paint) { const was = this.m; this.m = was.clone().multiply(m); this.nm.getNormalMatrix(this.m); const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, o = this.P.length / 3, q = this.q; for (let i = 0; i < P.count; i++) { if (C) this.q = { ...q, c: [C.getX(i), C.getY(i), C.getZ(i)] }; else if (paint) this.q = { ...q, c: paint(P.getX(i), P.getY(i), P.getZ(i), q.c) }; this.v(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), WHITE[0], WHITE[1]); } this.q = q; const I = g.index; for (let i = 0; i < (I ? I.count : P.count); i++) this.I.push(o + (I ? I.getX(i) : i)); this.m = was; this.nm.getNormalMatrix(was); return this; }
  get empty() { return !this.I.length; }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); f('position', this.P, 3); f('uv', this.U, 2); f('aG', this.G, 1);
    g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.N.flatMap((v, i) => (i % 3 === 2 ? [v * 127, 0] : [v * 127]))), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(Uint16Array.from(this.C.flatMap((v, i) => (i % 3 === 2 ? [v, 1] : [v])), v => Math.min(65535, v * 65535)), 4, true)); g.setAttribute('aS', new THREE.BufferAttribute(Uint8Array.from(this.S, v => Math.min(255, v * 255 + .5)), 4, true));
    g.setIndex(this.I); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  mesh(mat, name) { const m = new THREE.Mesh(this.geometry(), mat); m.name = name || 'props'; m.castShadow = m.receiveShadow = true; return m; }
}
