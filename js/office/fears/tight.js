// Being shut in. The seventh floor closes: ceilings come down, corridors swell shut between their doors, a door here and there is painted over. Somebody is in the walls, and all of it breathes.
// While it breathes in it listens, with an ear to the wall: whoever holds their breath is not there. In the last corridor that is the wrong thing to do.
//
// How it is made: every surface is a height above its real wall. swell() is the building (a list of ranges that stand out, the same numbers in the shader and for the colliders), press() is the one behind it:
// a real body, life size, that leans against a wet sheet from behind, baked by tools/office/tight-bodies.py. A Skin is a whole wall or ceiling; a Patch is a finely cut piece of the same wall that goes where it goes, and shows only where something pushes.
import * as THREE from 'three';
import { Fear } from './base.js';
import * as P from '../plan.js';
const { clamp, lerp, ss, H } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const INFO = {
  id: 'tight', label: 'being shut in', rule: 'When it breathes in, hold your breath.', face: 'Crawl into the narrowest place, and breathe.',
  caught: { head: 'Walled in', text: 'It heard you breathe. In the morning there is one wall more than on the drawings, and nobody counts them.' },
  faced: 'You lay in the narrowest place there was, and you breathed. It breathed with you. Then it let you go.',
  hint: { stage1: 'The corridor was wider this morning.', stage2: 'The walls draw in when it breathes in. Hold your breath with Space until it lets it out.', stage3: 'There is not much building left. It is all wall.' },
};

// ---------- what is behind the paint ----------
const FACE = 0, MOUTH = 1, EAR = 2, PALM = 3, PRESS = 4, LEAN = 5, LEAN2 = 6, BODY = 7, SIZE = [1, 1, 1, 0.8, 0.8, 1.5, 1.5, 2.2], HALF = [0.2, 0.2, 0.24, 0.17, 0.17, 0.42, 0.42, 0.42], BODY_Y = 0.94, TN = 512, NP = 5, NS = 8;
let relief = null, cracks = null, tops = null;
async function loadRelief() {
  const b = await fetch('assets/office/tight-relief.bin').then(r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), a = new Uint8Array(b), n = a.length / 2, out = new Float32Array(n); tops = new Array(8).fill(0);
  let v = 0; for (let k = 0; k < n; k++) { const d = a[k] | a[k + n] << 8; v = k % TN ? (v + d) & 65535 : d; const t = k / (TN * TN) | 0, j = (k / TN | 0) % TN, i = k % TN, h = v * 5e-5; out[((t >> 2) * TN + j) * TN * 4 + (t & 3) * TN + i] = h; if (h > tops[t]) tops[t] = h; }
  relief = new THREE.DataTexture(out, TN * 4, TN * 2, THREE.RedFormat, THREE.FloatType); relief.minFilter = relief.magFilter = THREE.LinearFilter; relief.needsUpdate = true;
}
// old paint: r how far to the nearest crack, g which flake lets go first, b slow noise, a fine noise. Repeats
function crackMap() {
  const N = 512, d = new Uint8Array(N * N * 4), r = P.rng(4711), grid = n => Array.from({ length: n * n }, () => [r(), r(), r()]), A = [[7, grid(7)], [23, grid(23)]], val = n => { const g = Array.from({ length: n * n }, r); return (x, y) => { x *= n; y *= n; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (p, s) => g[((p % n) + n) % n + (((s % n) + n) % n) * n]; return lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b); }; }, n1 = val(6), n2 = val(17), n3 = val(47), n4 = val(120);
  const cell = ([n, g], x, y) => { x *= n; y *= n; const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const c = g[((i + p) % n + n) % n + (((j + q) % n + n) % n) * n], e = Math.hypot(i + p + c[0] - x, j + q + c[1] - y); if (e < a) { b = a; a = e; id = c[2]; } else if (e < b) b = e; } return [b - a, id]; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / N, y = j / N, w = (n4(x, y) - 0.5) * 0.013 + (n3(x, y) - 0.5) * 0.028 + (n2(x, y) - 0.5) * 0.03, w2 = (n4(y, x) - 0.5) * 0.013 + (n3(y, x) - 0.5) * 0.028 + (n2(y, x) - 0.5) * 0.03, [a] = cell(A[0], x + w + 1, y + w2 + 1), [b, id] = cell(A[1], x + w * 0.5 + 1, y + w2 * 0.5 + 1), k = (j * N + i) * 4; d[k] = 255 * clamp(Math.min(a * 2.2, 0.05 + b * 1.3 + Math.max(0, 0.62 - n1(x, y)) * 1.6)); d[k + 1] = 255 * clamp(id * 0.55 + n1(x, y) * 0.6 - 0.05); d[k + 2] = 255 * clamp(n1(x, y) * 0.55 + n2(x, y) * 0.3 + n3(x, y) * 0.15); d[k + 3] = 255 * clamp(n3(x, y) * 0.5 + n4(x, y) * 0.5); }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// ---------- the skin of the building ----------
// Every wall, ceiling and patch has a row of numbers in one small picture (DATA), so all of them share four materials: the paint, the panels, the tiles and the ceiling of the building itself.
// p: metres along the wall and up it (on a ceiling: x and z). The answer is how far it stands out into the room. kind MC.w: 0 wall, 1 ceiling, 2 patch on a wall, 3 patch on a ceiling
const COLS = 40, ROWS = 36, SHAPE = /* glsl */`
uniform float uIn, uT, uTop[8]; uniform highp sampler2D tRel, tRow; uniform sampler2D tCrk;
vec4 SW[${NS}], RC, GH, MC, PU, FO, PR[${NP}], PT[${NP}]; float PG[${NP}]; bool CEI, PAT;
vec4 row(int c, int r){ return texelFetch(tRow, ivec2(c, r), 0); }
void skLoad(int r){ for(int i = 0; i < ${NS}; i++) SW[i] = row(i, r); RC = row(8, r); GH = row(9, r); MC = row(10, r); PU = row(11, r); CEI = mod(MC.w, 2.) > .5; PAT = MC.w > 1.5; if(PAT){ vec4 a = row(22, r); for(int i = 0; i < ${NP}; i++){ PR[i] = row(12+i, r); PT[i] = row(17+i, r); PG[i] = i < 4 ? a[i] : row(23, r).x; } FO = vec4(row(23, r).yzw, 0.); } }
// the points of a patch crowd together where the head is
vec2 skAt(vec2 q){ if(!PAT || FO.z == 0.) return q+MC.xy; vec2 d = q-FO.xy, s = step(vec2(0.), d), D = mix(FO.xy+vec2(1.1, 0.), vec2(1.1, 2.4)-FO.xy, s), t = abs(d)/max(D, .05); return MC.xy+FO.xy+d*mix(vec2(.42), vec2(1.), min(t*t*.5+t*.5, 1.)); }
float slow(vec2 p){ return textureLod(tCrk, p, 1.).b-.5; }
float swell(vec2 p, out float k){ float s = 0.; for(int i = 0; i < ${NS}; i++){ vec4 a = SW[i]; if(a.z == 0.) continue; s = max(s, a.z*smoothstep(a.x, a.x+a.w, p.x)*(1.-smoothstep(a.y-a.w, a.y, p.x))); }
  if(CEI){ k = smoothstep(.02, .2, MC.z+s); vec2 e = min(p-RC.xy, RC.zw-p); float dome = smoothstep(0., 2.2, min(e.x, e.y)); s += MC.z+k*((slow(p*.043)*.22+.05)*mix(.3, 1., dome)+uIn*mix(.05, .13, dome)+sin(p.x*.8+p.y*.5-uT*.5)*.008); }
  else { k = smoothstep(.03, .25, s); float v = (p.y-1.2)/1.4; s *= 1.-.13*v*v; s += k*(slow(p*.051+RC.xy)*.13+slow(p*.17)*.03+uIn*.055+sin(p.x*1.1-uT*.6)*.006);
    if(GH.w > 0.){ vec2 q = vec2(abs(p.x-GH.x)-GH.y, p.y-GH.z); float d = max(q.x, q.y); s += GH.w*(.007*exp(-d*d/2e-4)-.006*smoothstep(.01, -.01, d)); } }   // a door was here
  return s-.012; }
// the wall as it is really drawn: a skin has far fewer points than a patch, and a patch has to lie exactly on it. PU: where its grid begins and how wide its squares are, then the size of its picture
float laid(vec2 p){ float k; if(PU.y <= 0.) return 0.; vec2 o = vec2(PU.x, CEI ? RC.y-.06 : 0.), g = PU.yz, f = (p-o)/g, i = floor(f); f -= i; vec2 a = o+i*g; float A = swell(a, k), B = swell(a+g, k), C = f.x > f.y ? swell(a+vec2(g.x, 0.), k) : swell(a+vec2(0., g.y), k); return max(0., f.x > f.y ? A*(1.-f.x)+C*(f.x-f.y)+B*f.y : A*(1.-f.y)+C*(f.y-f.x)+B*f.x); }
float rel(vec2 q, float t){ q = clamp(q, .003, .997); return textureLod(tRel, (vec2(mod(t, 4.), floor(t*.25))+vec2(q.x, 1.-q.y))*vec2(.25, .5), 0.).r/uTop[int(t)]; }
float one(vec2 p, int i){ vec4 a = PR[i], b = PT[i]; if(a.w < .004) return 0.; vec2 d = p-a.xy; float c = cos(b.w), s = sin(b.w); d = vec2(c*d.x+s*d.y, c*d.y-s*d.x)/abs(a.z); d.x *= sign(a.z); if(max(abs(d.x), abs(d.y)) > .497) return 0.; d += .5;
  float r = b.z <= 0. ? rel(d, b.x) : b.z >= 1. ? rel(d, b.y) : mix(rel(d, b.x), rel(d, b.y), b.z), top = mix(uTop[int(b.x)], uTop[int(b.y)], b.z)*PG[i]; r = max(r, 0.); return pow(r, mix(1.9, 1., min(a.w, 1.)))*a.w*top; }   // what presses hardest shows first: nose, knuckles
// two that push near each other lift the sheet between them: no seam
float press(vec2 p){ float h = 0.; if(!PAT) return h; for(int i = 0; i < ${NP}; i++){ float r = one(p, i), k = min(.05, min(h, r)*1.4)+1e-5, d = max(k-abs(h-r), 0.)/k; h = max(h, r)+d*d*k*.25; } return h; }
`;
const VERT = [['#include <common>', `#include <common>\nattribute float aRow; flat varying int vRow; varying vec2 vSk; varying vec3 vSx, vSy, vSz;\n${SHAPE}`],
  ['#include <uv_vertex>', 'vRow = int(aRow+.5); skLoad(vRow); vSk = skAt(position.xy); vec2 skUv = vSk/PU.w;\n#define uv skUv\n#include <uv_vertex>\n#undef uv'],
  ['#include <begin_vertex>', `vec3 transformed = vec3(vSk-MC.xy, 0.); { float k; transformed.z = PAT ? laid(vSk)+press(vSk)-.005 : swell(vSk, k); } vSx = normalize(normalMatrix*vec3(1.,0.,0.)); vSy = normalize(normalMatrix*vec3(0.,1.,0.)); vSz = normalize(normalMatrix*vec3(0.,0.,1.));`]];     // a patch comes out of the wall where something lifts it by more than five millimetres: no edge, for there the two are the same surface
const FRAG = [['#include <common>', `#include <common>\nflat varying int vRow; varying vec2 vSk; varying vec3 vSx, vSy, vSz; uniform float uSt;\n${SHAPE}\nvec2 skG; float skC, skF, skE, skAo, skH; vec2 skS; uniform vec3 uTo;`],
  ['#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  normal = normalize(vSz-vSx*skG.x-vSy*skG.y); nonPerturbedNormal = normal;
  #ifdef USE_NORMALMAP_TANGENTSPACE
  tbn = getTangentFrame(-vViewPosition, normal, vNormalMapUv);     // the picture of the paint's own bumps lies on this slope, not on the flat wall
  #endif`],
  ['#include <color_fragment>', `#include <color_fragment>
  { skLoad(vRow); float kk, k2; vec2 p = vSk; vec2 fx = dFdx(p), fy = dFdy(p); float e = max(.0028, (abs(fx.x)+abs(fy.x)+abs(fx.y)+abs(fy.y))*.5), h = press(p), s = swell(p, kk);
    skG = vec2(swell(p+vec2(.03,0.), k2)-s, swell(p+vec2(0.,.03), k2)-s)/.03; skS = skG; skH = h; if(PAT) skG += vec2(press(p+vec2(e,0.))-press(p-vec2(e,0.)), press(p+vec2(0.,e))-press(p-vec2(0.,e)))/(2.*e)*smoothstep(.003, .02, h);
    float st = clamp(uSt*kk*(.55+.45*uIn), 0., 1.)*(1.-.85*smoothstep(.015, .07, h)); vec4 c = texture2D(tCrk, p*.8), c2 = texture2D(tCrk, p*1.9+.37); float w = st*st*.11*smoothstep(.38, .62, texture2D(tCrk, p*.19+.2).b+st*.22), px = .008+2.2*fwidth(p.x+p.y), r = c.r, ln = (1.-smoothstep(w*.5, w*.5+px, r))*smoothstep(.004, .02, w)*min(1., .012/px+.25);
    skAo = 1.; if(PAT){ float o = .026, hollow = (press(p+vec2(o,0.))+press(p-vec2(o,0.))+press(p+vec2(0.,o))+press(p-vec2(0.,o)))*.25-h; skAo = 1.-clamp(hollow*30.-.04, 0., .75); }   // less of the light of the room reaches into a hollow
    skF = 0.; float ed = 0.; if(CEI) ln *= .6; else { float f = st*st*.92-.09-c2.g+(c.b-.5)*.5; skF = smoothstep(0., .035, f)*smoothstep(.1, .25, st)*FLAKE; ed = skF*(1.-smoothstep(.05, .12, f)); }
    skC = ln; vec3 pl = vec3(.44,.425,.39)*(.75+.5*c2.a);   // under the paint: plaster, with a pale broken rim
    diffuseColor.rgb = mix(diffuseColor.rgb, pl, skF); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.61,.57), ed*.55); diffuseColor.rgb *= 1.-.82*ln; diffuseColor.rgb *= 1.-.2*kk*smoothstep(-.05, .28, slow(p*.13)+slow(p*.41)*.6);
    vec2 g2 = vec2(texture2D(tCrk, p*1.9+.37+vec2(.004,0.)).g-c2.g, texture2D(tCrk, p*1.9+.37+vec2(0.,.004)).g-c2.g); skG += g2*skF*1.1; skG += (vec2(c2.a, texture2D(tCrk, p*1.9+.61).a)-.5)*(.05+.22*skF)*kk; skE = 0.; vec3 lc = vec3(0.);
    // the lamps of the room, set into the ceiling and bent with it
    if(MC.w > .5 && MC.w < 1.5) for(int i = 0; i < 16; i++){ vec4 l = row(24+i, vRow); if(l.w == 0.) continue; vec2 d = abs(p-l.xy)-vec2(.6, .3); float q = max(d.x, d.y), a = fwidth(p.x)+fwidth(p.y)+.001, in1 = 1.-smoothstep(-a, a, q+.026); if(q < .012){ diffuseColor.rgb = mix(diffuseColor.rgb*(q > -.026 ? .8 : 1.), vec3(.3), in1); skE = in1*l.z*(1.-.62*exp(-pow((abs(p.y-l.y)-.17)/.075, 2.)*step(1.5, l.w))); } }
  }`],
  ['#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .95, max(skF, skC));'],
  ['#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= skAo; reflectedLight.indirectSpecular *= skAo;\n  // A torch held close burns a white hole into the picture, just where somebody is. So the bright middle is held back, but by the light on the wall as such and not on each slope: the slopes stay, and a little is added to them\n  { vec3 l = normalize((viewMatrix*vec4(uTo, 1.)).xyz+vViewPosition), flatN = normalize(vSz-vSx*skS.x-vSy*skS.y); float q = clamp(max(dot(normal, l), 0.)/max(dot(flatN, l), .12), .03, 2.2), E = dot(reflectedLight.directDiffuse, vec3(.3, .6, .1))/max(q, .2), on = PAT && PU.y <= 0. ? smoothstep(.004, .05, skH) : 1., lit = smoothstep(.02, .25, E); vec3 k = vec3(mix(1., pow(q, (q > 1. ? .15 : .6)*lit)*mix(1., skAo, .8)/(1.+E*2.2), on)); reflectedLight.directDiffuse *= k; reflectedLight.directSpecular *= k; }'],
  ['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1., .97, .9)*(2.3*skE+.12*sqrt(skE));']];
const change = (s, L) => { for (const [a, b] of L) { if (!s.includes(a)) console.warn('tight: no ' + a); s = s.replace(a, b); } return s; };
const COMMON = { uIn: { value: 0 }, uT: { value: 0 }, tRel: { value: null }, tRow: { value: null }, tCrk: { value: null }, uTop: { value: null }, uSt: { value: 0 }, uTo: { value: V() } };
const vec4s = n => Array.from({ length: n }, () => new THREE.Vector4());
// a material of the building, taught to swell. Its picture of roughness has to go: a shader may read sixteen pictures and no more
function skinned(src) {
  const m = src.clone(); m.name = 'tight ' + src.name; m.shadowSide = THREE.DoubleSide; m.side = THREE.FrontSide; m.roughnessMap = null; m.roughness = { paint: 0.62, panel: 0.45, wetTile: 0.3, tiles: 0.95 }[src.name]; m.defines = { ...src.defines, ...m.defines, FLAKE: src.name === 'paint' ? '1.' : '0.' };
  const was = src.onBeforeCompile, col = '#include <color_fragment>'; m.onBeforeCompile = (s, r) => { was?.call(m, s, r); Object.assign(s.uniforms, COMMON); s.vertexShader = change(s.vertexShader, VERT); s.fragmentShader = change(s.fragmentShader, FRAG); void col; };
  const key = (src.customProgramCacheKey?.() || '') + src.name; m.customProgramCacheKey = () => 'tight' + key; return m;
}
function shadowOf() { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = s => { Object.assign(s.uniforms, COMMON); s.vertexShader = change(s.vertexShader, [['#include <common>', `#include <common>\nattribute float aRow;\n${SHAPE}`], ['#include <begin_vertex>', 'skLoad(int(aRow+.5)); vec2 p = skAt(position.xy); vec3 transformed = vec3(p-MC.xy, 0.); { float k; transformed.z = PAT ? laid(p)+press(p)-.017 : swell(p, k)-.012; }']]); }; m.customProgramCacheKey = () => 'tight shadow'; return m; }
const ownU = (r, kind, tile) => ({ r, kind, tile, uLow: 0, uSw: vec4s(NS), uRc: new THREE.Vector4(), uGh: new THREE.Vector4(), uC: new THREE.Vector2(), uG: [0, 0, 0], uPr: vec4s(NP), uPt: vec4s(NP), uPg: new Array(NP).fill(1), uLm: vec4s(16) });
function grid(x0, x1, y0, y1, nx, ny, row) { const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0, nx, ny); g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0); g.setAttribute('aRow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(row), 1)); return g; }

const ball = m => { m.geometry.computeBoundingSphere(); m.geometry.boundingSphere.radius += 1.8; };      // the shader moves the points: they stand out from the wall by so much at most

// Which way a wall looks. s: 0 its normal is +z, 1 -z, 2 +x, 3 -x, 4 down. along: the world axis that u follows, and its sign
const FACES = [[V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)], [V(-1, 0, 0), V(0, 1, 0), V(0, 0, -1)], [V(0, 0, -1), V(0, 1, 0), V(1, 0, 0)], [V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)], [V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)]];
const SIGN = [1, -1, -1, 1, 1];
const NONE = vec4s(NS), NOGH = new THREE.Vector4();

// every free piece of real wall: { room, side, at, u0, u1, mat }
function surfaces() {
  const out = []; for (const r of P.ROOMS) [['x', r.z0, r.z0 - 0.06, r.x0, r.x1, 0], ['x', r.z1, r.z1 + 0.06, r.x0, r.x1, 1], ['z', r.x0, r.x0 - 0.06, r.z0, r.z1, 2], ['z', r.x1, r.x1 + 0.06, r.z0, r.z1, 3]].forEach(([axis, at, mid, a, b, side]) => {
    const holes = P.WALLS.filter(w => w.axis === axis && Math.abs(w.at - mid) < 0.09).flatMap(w => w.open).filter(o => o.u1 > a && o.u0 < b).sort((p, q) => p.u0 - q.u0); let u = a + 0.12;
    for (const o of [...holes, { u0: b, u1: b + 1 }]) { if (o.u0 - 0.1 - u > 0.6) out.push({ room: r.id, side, at, a: u, b: o.u0 - 0.1, mat: r.wall }); u = Math.max(u, o.u1 + 0.1); } }); return out;
}

// ---------- how the floor closes ----------
// room, side, from, to (world metres along it), how far it stands out at stage 1, 2, 3, how long its slope is, and how far it may come at the end while nobody looks (see creep). The corridor keeps its full width at the doors: that is where one can stand
const SWELL = [
  ['corridor', 0, -1, 1.75, 0.2, 0.5, 0.62, 0.5], ['corridor', 0, 3.45, 7.25, 0.24, 0.42, 0.54, 0.55], ['corridor', 0, 7.0, 13.15, 0.2, 0.4, 0.54, 0.6], ['corridor', 0, 14.85, 17.6, 0.26, 0.42, 0.54, 0.45], ['corridor', 0, 18.6, 23.05, 0.22, 0.42, 0.54, 0.6], ['corridor', 0, 24.25, 27, 0.1, 0.3, 0.5, 0.5],
  ['corridor', 1, -1, 2.15, 0.2, 0.5, 0.6, 0.5], ['corridor', 1, 3.85, 7.3, 0.26, 0.48, 0.62, 0.55], ['corridor', 1, 8.45, 10.35, 0.26, 0.48, 0.62, 0.5], ['corridor', 1, 11.55, 16.75, 0.26, 0.48, 0.62, 0.6], ['corridor', 1, 17.95, 21.65, 0.28, 0.5, 0.62, 0.7], ['corridor', 1, 23.75, 27, 0.1, 0.4, 0.6, 0.5],
  ['passage', 0, 17.0, 19.5, 0.12, 0.27, 0.4, 0.45], ['passage', 1, 17.0, 21.3, 0.1, 0.2, 0.26, 0.5], ['passage', 1, 22.4, 27, 0.1, 0.24, 0.34, 0.5],
  ['office', 0, -1, 8.75, 0, 0.3, 0.5, 0.5, 0.85], ['office', 0, 8.6, 18, 0, 0, 0.5, 0.5, 0.85], ['office', 2, -1, 5.6, 0, 0, 0.55, 0.5, 0.85], ['office', 2, 5.4, 12.4, 0, 0.3, 0.55, 0.5, 0.85], ['office', 1, 3.5, 13.1, 0, 0.2, 0.4, 0.5], ['office', 3, 6.6, 12.4, 0, 0.25, 0.5, 0.4],
  ['hr', 0, 16, 22, 0, 0.35, 0.62, 0.3], ['hr', 3, -1, 4.4, 0.12, 0.4, 0.62, 0.5, 0.92], ['boss', 2, 5.5, 12.5, 0, 0.45, 0.95, 0.3], ['boss', 3, 5.5, 12.5, 0, 0.5, 1.1, 0.3],
];
const GONE = [{ room: 'passage', side: 0, a: 24.44, b: 27, from: 1, door: 'meeting', inside: 'meeting' }, { room: 'corridor', side: 1, a: 6.9, b: 8.8, from: 2, door: 'toilets', inside: 'toilets' }];      // rooms that lose their door
// ceilings: height at stage 1, 2, 3, and where they hang lower still: from x, to x, height at each stage
const CEIL = { office: [2.34, 2.04, 1.73], hr: [2.36, 2.04, 1.76], meeting: [2.2, 1.7, 1.2], passage: [2.36, 2.04, 1.74], boss: [2.36, 2.04, 1.74], corridor: [2.34, 2.02, 1.74], kitchen: [2.34, 2.02, 1.74], toilets: [2.34, 2.02, 1.74], archive: [2.38, 2.04, 1.76], server: [2.38, 2.04, 1.76], lobby: [2.36, 2.06, 1.78], exit: [2.6, 2.6, 2.6] };
const DIP = [[4.1, 7.1, 2.3, 1.95, 1.3], [8.6, 10.2, 2.3, 1.9, 1.3], [11.7, 13.1, 2.2, 1.9, 1.3], [14.9, 16.7, 2.25, 1.85, 1.3], [18.1, 21.5, 2.15, 1.36, 0.82]];
const SEG = 0.3, STANCE = { stand: 1.66, crouch: 1.12 };

export class Tight extends Fear {
  static load() { return [async () => { try { await loadRelief(); } catch (e) { console.warn('tight: no reliefs', e); } cracks ||= crackMap(); }]; }
  constructor(scene, assets, world) {
    super(scene, assets, world, INFO); COMMON.tRel.value = relief; COMMON.tCrk.value = cracks ||= crackMap(); COMMON.uTop.value = tops || new Array(8).fill(1);
    const M = world.M, tile = n => M[n]?.userData.tile || 1, mats = Object.fromEntries(['paint', 'panel', 'wetTile', 'tiles'].map(n => [n, skinned(M[n])])), shade = shadowOf(); this.mats = [...Object.values(mats), shade]; this.skins = []; this.ceils = {}; this.patches = []; let row = 0;
    this.data = new Float32Array(COLS * ROWS * 4); this.rows = new THREE.DataTexture(this.data, COLS, ROWS, THREE.RGBAFormat, THREE.FloatType); this.rows.needsUpdate = true; COMMON.tRow.value = this.rows;
    // walls that can swell
    const mk = (room, side) => { const r = P.room(room), z = side < 2, at = [r.z0, r.z1, r.x0, r.x1][side], a = z ? r.x0 : r.z0, b = z ? r.x1 : r.z1, s = SIGN[side], own = ownU(row++, 0, tile(r.wall)), u0 = Math.min(a * s, b * s) - 0.05, u1 = Math.max(a * s, b * s) + 0.05, mat = mats[r.wall], step = room === 'exit' ? 0.08 : 0.13, nx = Math.ceil((u1 - u0) / step); own.uG = [u0, (u1 - u0) / nx, H / 14];
      const m = new THREE.Mesh(grid(u0, u1, 0, H, nx, 14, own.r), mat), [X, Y, Z] = FACES[side]; m.matrixAutoUpdate = false; m.matrix.makeBasis(X, Y, Z).setPosition(z ? 0 : at, 0, z ? at : 0); ball(m); m.receiveShadow = true; m.visible = false; this.group.add(m); own.uRc.set(side * 0.37 + r.x0, r.z0 * 0.7, 0, 0);
      const k = { room, side, at, s, m, own, list: [], boxes: [], matName: r.wall }; this.skins.push(k); return k; };
    for (const [room, side, a, b, s1, s2, s3, edge, far = s3] of SWELL) { const k = this.skin(room, side) || mk(room, side); k.list.push({ a, b, amp: [0, s1, s2, s3, far], edge, k: 0 }); }
    for (const g of GONE) { const k = this.skin(g.room, g.side), o = P.WALLS.flatMap(w => w.open).find(q => q.id === g.door); k.list.push(g.sw = { a: g.a, b: g.b, amp: [0, ...[1, 2, 3].map(n => (n >= g.from ? (g.door === 'toilets' ? 0.3 : 0.07) : 0))], edge: 0.12, k: 0, gone: g }); g.o = o; }
    this.exit = [mk('exit', 0), mk('exit', 1)]; for (const k of this.exit) k.list.push(...[0, 1, 2, 3].map(() => ({ a: 0, b: 0, amp: [0, 0, 0, 0], edge: 1, k: 0 })));
    // ceilings that can come down; they carry their lamps with them
    for (const r of P.ROOMS) { const own = ownU(row++, 1, tile(r.ceil)), mat = mats[r.ceil], w = r.x1 - r.x0, d = r.z1 - r.z0, q = r.id === 'exit' ? 0.14 : r.id === 'corridor' ? 0.25 : 0.34, m = new THREE.Mesh(grid(r.x0 - 0.06, r.x1 + 0.06, r.z0 - 0.06, r.z1 + 0.06, Math.ceil(w / q), Math.ceil(d / 0.3), own.r), mat), [X, Y, Z] = FACES[4]; own.uG = [r.x0 - 0.06, (w + 0.12) / Math.ceil(w / q), (d + 0.12) / Math.ceil(d / 0.3)]; m.matrixAutoUpdate = false; m.matrix.makeBasis(X, Y, Z).setPosition(0, H, 0); ball(m); m.receiveShadow = m.castShadow = true; m.customDepthMaterial = shade; m.visible = false; this.group.add(m); own.uRc.set(r.x0, r.z0, r.x1, r.z1);
      const c = this.ceils[r.id] = { r, m, own, low: 0, dips: r.id === 'corridor' ? DIP.map(([a, b, ...h]) => ({ a, b, h: [H, ...h], edge: 0.6, k: 0 })) : r.id === 'exit' ? [0, 1, 2].map(() => ({ a: 0, b: 0, h: [H, H, H, H], edge: 1, k: 0 })) : [], boxes: [], lamps: world.lamps.filter(l => l.x > r.x0 && l.x < r.x1 && l.z > r.z0 && l.z < r.z1).map(l => ({ l, y: l.y })) }; void c; }
    this.ceilL = Object.values(this.ceils);
    // the ones that follow it about
    this.geo = grid(-1.1, 1.1, 0, 2.4, 76, 82, 0); this.geo.boundingSphere = new THREE.Sphere(V(0, 1.2, 0), 2.6);
    for (const [name, n, kind] of [['paint', 4, 2], ['panel', 1, 2], ['wetTile', 1, 2], ['tiles', 1, 3]]) for (let i = 0; i < n; i++) { const own = ownU(row++, kind, tile(name)), g = new THREE.BufferGeometry(), q = this.geo.attributes.position; g.index = this.geo.index; g.attributes = { ...this.geo.attributes }; g.boundingSphere = this.geo.boundingSphere; g.setAttribute('aRow', new THREE.BufferAttribute(new Float32Array(q.count).fill(own.r), 1));
      const m = new THREE.Mesh(g, mats[name]); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = shade; m.visible = false; this.group.add(m); this.patches.push({ m, own, mat: name, free: true, surf: null, u: 0, v: 0, pr: Array.from({ length: NP }, () => ({ t: 0, t2: 0, mix: 0, x: 0, y: 1.3, size: 1, mir: 1, rot: 0, gain: 1, e: 0, goal: 0, rate: 3 })) }); }
    this.surf = surfaces(); for (const f of this.surf) f.skin = this.skin(f.room, f.side);
    // paint that falls
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.3, 0, .35, -.45, .06, .5, .3, 0, -.2, .45, -.05], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); const m = new THREE.MeshStandardMaterial({ color: 0xaeaba0, roughness: 0.9, side: THREE.DoubleSide }); this.flakes = new THREE.InstancedMesh(g, m, 70); this.flakes.frustumCulled = false; this.flakes.receiveShadow = true; this.fl = Array.from({ length: 70 }, () => ({ p: V(0, -5, 0), v: V(), q: new THREE.Quaternion(), w: V(), s: 0, on: false })); this.fn = 0; this.group.add(this.flakes); }
    this._m = new THREE.Matrix4(); this._s = V(); this.blank();
  }
  skin(room, side) { return this.skins.find(k => k.room === room && k.side === side); }
  blank() { Object.assign(this, { goalLevel: 0, moveT: 1, moveD: 1, from: null, air: 0, br: { p: 'rest', t: 0, d: 2 }, D: 0, warned: 0, heardIn: false, who: null, sinkT: 0, grabT: 0, squeeze: 0, steps: 0, got: 0, calmT: 0, needT: 0, let: 0, ducked: null, fov: 0, cam: null, acts: [], mark: {}, beside: null, crT: 0, crS: 0, hushT: 0, counted: 0, standT: 0, nextAlong: 14, campT: 0, farX: 0, backX: 26.4 }); }

  // ---------- the building ----------
  at(k, w) { let s = 0; for (const q of k.list) if (q.k) s = Math.max(s, q.k * ss(q.a, q.a + q.edge, w) * (1 - ss(q.b - q.edge, q.b, w))); return s; }
  lowAt(c, x) { let s = 0; for (const d of c.dips) if (d.k) s = Math.max(s, d.k * ss(d.a, d.a + d.edge, x) * (1 - ss(d.b - d.edge, d.b, x))); return c.low + s; }
  // free height over a point
  ceilAt(x, z) { const r = P.roomAt(x, z); if (!r) return H; return H - this.lowAt(this.ceils[r.id], x); }
  // numbers to the shaders. Colliders follow only when asked: the light grid is built anew each time
  dress(solid, only = null) {
    for (const k of this.skins) { if (only && k !== only) continue; let any = false; k.list.forEach((q, i) => { const v = k.own.uSw[i], s = k.s; v.set(Math.min(q.a * s, q.b * s), Math.max(q.a * s, q.b * s), q.k, q.edge); any ||= q.k > 0.001; if (q.gone) k.own.uGh.set((q.gone.o.u0 + q.gone.o.u1) / 2 * s, (q.gone.o.u1 - q.gone.o.u0) / 2 + 0.02, P.DOOR_H + 0.02, q.k > 0.001 ? 1 : 0); }); k.m.visible = k.any = any; this.farT = 0; if (solid) this.wallBoxes(k, any); }
    for (const c of this.ceilL) { if (only && c !== only) continue; c.own.uLow = c.low; let any = c.low > 0.001; c.dips.forEach((d, i) => { c.own.uSw[i].set(d.a, d.b, d.k, d.edge); any ||= d.k > 0.001; }); c.m.visible = c.any = any; this.farT = 0; for (const q of c.lamps) q.l.y = any ? H - this.lowAt(c, q.l.x) - 0.05 : q.y; if (solid) this.ceilBoxes(c, any); }
    if (solid) { this.world.markShadowsDirty(); const p = this.G?.player; if (p && this.active) this.spare(p.pos); }
  }
  wallBoxes(k, any) {
    const W = this.world, r = P.room(k.room), z = k.side < 2, a = z ? r.x0 : r.z0, b = z ? r.x1 : r.z1, n = Math.ceil((b - a) / SEG), out = k.side === 0 || k.side === 2 ? 1 : -1; if (!any) { for (const c of [...k.boxes, ...(k.glow || [])]) c.on = false; if (k.boxes.length) W.navOld = true; return; }
    if (!k.boxes.length) for (let i = 0; i < n; i++) { const u0 = a + i * SEG, u1 = Math.min(b, u0 + SEG); k.boxes.push(W.solid({ ...(z ? { x0: u0, x1: u1, z0: k.at, z1: k.at } : { z0: u0, z1: u1, x0: k.at, x1: k.at }), y0: 0, y1: H, tag: 'wall', light: false, on: false })); }
    if (!k.glow) k.glow = k.boxes.map(c => W.solid({ x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1, y0: 0, y1: H, solid: false, tag: 'wall', m: k.matName, on: false }));
    for (const [L, back] of [[k.boxes, 0.01], [k.glow, 0.11]]) L.forEach((c, i) => { const u = a + (i + 0.5) * SEG, d = Math.max(0, this.at(k, u) - back), on = d > 0.03, p = Math.min(k.at, k.at + out * d), q = Math.max(k.at, k.at + out * d), was = z ? c.z1 - c.z0 : c.x1 - c.x0; if (on !== c.on || on && Math.abs(was - (q - p)) > 0.004) { c.on = on; W.shift(c, z ? { z0: p, z1: q } : { x0: p, x1: q }); } });
  }
  // Nobody is ever caught in a wall that grows: whoever a box reaches is set in front of it, into the room and never through to the other side, and if a cupboard stands there, onto the nearest free floor of the same room
  spare(p) {
    const R = 0.26, rm = P.roomAt(p.x, p.z); if (!rm) return; let hit = false; for (const k of this.skins) if (k.room === rm.id) { const z = k.side < 2, out = k.side === 0 || k.side === 2 ? 1 : -1, w = z ? p.x : p.z; let d = 0; for (const c of k.boxes) if (c.on && w > (z ? c.x0 : c.z0) - R && w < (z ? c.x1 : c.z1) + R) { const e = z ? c.z1 - c.z0 : c.x1 - c.x0, over = Math.max(0, (z ? c.x0 : c.z0) - w, w - (z ? c.x1 : c.z1)); if (e > 0.02) d = Math.max(d, e + Math.sqrt(R * R - over * over)); } const at = z ? p.z : p.x, n = (at - k.at) * out; if (n < d) { hit = true; if (z) p.z = k.at + out * d; else p.x = k.at + out * d; } }
    if (!hit || this.roomy(p.x, p.z, R - 0.012)) return; for (let q = 0.1; q < 3; q += 0.1) for (let i = 0, n = Math.ceil(q * 40); i < n; i++) { const a = i / n * Math.PI * 2, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q; if (P.roomAt(x, z) === rm && x > rm.x0 && x < rm.x1 && z > rm.z0 && z < rm.z1 && this.roomy(x, z, R)) { p.x = x; p.z = z; return; } }
  }
  roomy(x, z, r) { for (const c of this.world.around(x - r, z - r, x + r, z + r)) if (c.solid && c.y0 < 1.7 && c.y1 > 0.12) { const dx = Math.max(c.x0 - x, 0, x - c.x1), dz = Math.max(c.z0 - z, 0, z - c.z1); if (dx * dx + dz * dz < r * r) return false; } return true; }
  ceilBoxes(c, any) {
    const W = this.world, r = c.r, parts = r.id === 'corridor' || r.id === 'exit' ? Math.ceil((r.x1 - r.x0) / 0.6) : 1, w = (r.x1 - r.x0) / parts; if (!any) { for (const b of c.boxes) b.on = false; return; }
    if (!c.boxes.length) for (let i = 0; i < parts; i++) c.boxes.push(W.solid({ x0: r.x0 + i * w, x1: r.x0 + (i + 1) * w, z0: r.z0 - 0.06, z1: r.z1 + 0.06, y0: H, y1: H + 0.05, solid: false, tag: 'wall', m: r.ceil, on: false }));
    c.boxes.forEach((b, i) => { const y = Math.min(H, H - this.lowAt(c, r.x0 + (i + 0.5) * w) + 0.11); b.on = true; if (Math.abs(b.y0 - y) > 0.004) W.shift(b, { y0: y }); });
  }
  // set everything k of the way from what it was to what stage n wants
  mix(k) { const n = this.goalLevel, F = this.from; for (const s of this.skins) s.list.forEach((q, i) => { if (q.gone) return; q.k = lerp(F.get(q) || 0, q.free ?? q.amp[n], k); }); for (const c of Object.values(this.ceils)) { const h = n && !this.guest ? CEIL[c.r.id][n - 1] : H; c.low = lerp(F.get(c) || 0, H - h, k); for (const d of c.dips) d.k = lerp(F.get(d) || 0, d.free ?? this.guest ? 0 : Math.max(0, (n ? CEIL[c.r.id][n - 1] : H) - d.h[n]), k); } }
  remember() { const F = this.from = new Map(); for (const s of this.skins) for (const q of s.list) F.set(q, q.k); for (const c of Object.values(this.ceils)) { F.set(c, c.low); for (const d of c.dips) F.set(d, d.k); } }
  // the two rooms that lose their door. Never with somebody in there or on the way through: then it stays open, or opens again
  seal(dt) {
    const p = this.G?.player?.pos, at = p && P.roomAt(p.x, p.z)?.id; let any = false; for (const g of GONE) { const q = g.sw, n = this.guest ? 0 : q.amp[this.goalLevel], u = (g.o.u0 + g.o.u1) / 2, by = p && at !== 'exit' && Math.hypot(p.x - u, p.z - (g.door === 'meeting' ? 5.06 : 13.46)) < 1.25, want = p && at === g.inside ? 0 : by ? Math.min(q.k, n) : n; if (q.k === want) continue; q.k = want > q.k ? Math.min(want, q.k + dt * q.amp[3] / 4) : Math.max(want, q.k - dt * 0.8); any = true; }
    if (any) { this.sealT = (this.sealT || 0) - dt; const end = this.sealT <= 0 || dt > 9; if (end) this.sealT = 0.4; this.sealed = !end; this.dress(end); } else if (this.sealed) { this.sealed = false; this.dress(true); }
  }
  close(n, secs) { this.remember(); this.goalLevel = n; this.moveT = 0; this.moveD = secs; this.moveN = 0; if (!secs) { this.moveT = this.moveD = 1; this.mix(1); this.seal(99); this.dress(true); } }

  // Between two things that are given back the building goes on closing, but only where nobody looks: what you see stands still. A wall takes a step of a few centimetres towards the shape of the next stage, and one hears paper tear behind one's back.
  // The ceiling of the corridor does the same: where you walked upright you will have to go back on your knees. Never within reach of you, one place at a time, and never further than the last shape, which leaves a way everywhere
  creep(dt) {
    const n = this.level, G = this.G, p = G.player, W = this.world; if (!n || this.guest || this.facing || this.moveT < this.moveD || (this.crT = (this.crT || 0) - dt) > 0) return; this.crT = 0.3; const d = this._d ||= V(), e = p.eye, q = this._cq ||= V(); G.camera.getWorldDirection(d); let best = null, bd = 12;
    const looks = (x, y, z) => { const dx = x - e.x, dy = y - e.y, dz = z - e.z, l = Math.hypot(dx, dy, dz) || 1; return (dx * d.x + dy * d.y + dz * d.z) / l > 0.4 && !W.blocked(e.x, e.y, e.z, x - dx / l * 0.12, y - dy / l * 0.12, z - dz / l * 0.12, 'sight'); };
    const weigh = (o, near, pts, own, lim, step) => { if (o.k > lim - 0.012 || near < 1.5 || near > 12 || pts.some(([x, y, z]) => looks(x, y, z))) { o.un = 0; return; } o.un = (o.un || 0) + 0.3; if (o.un > 1.4 && near < bd) { bd = near; best = { o, own, lim, step, x: pts[1][0], y: pts[1][1], z: pts[1][2] }; } };
    for (const k of this.skins) { if (k.room === 'exit') continue; const rm = P.room(k.room), z = k.side < 2, lo = z ? rm.x0 : rm.z0, hi = z ? rm.x1 : rm.z1; for (const o of k.list) { if (o.gone) continue; const a = Math.max(lo, o.a + o.edge * 0.4), b = Math.min(hi, o.b - o.edge * 0.4), s = k.side === 0 || k.side === 2 ? 1 : -1, at = k.at + s * (o.k + 0.04), me = clamp(z ? p.pos.x : p.pos.z, a, b), near = Math.hypot(me - (z ? p.pos.x : p.pos.z), at - (z ? p.pos.z : p.pos.x)); weigh(o, near, [a + 0.1, (a + b) / 2, b - 0.1, me, ...Array.from({ length: Math.floor((b - a) / 0.9) }, (_, i) => a + (i + 0.6) * 0.9)].map(u => (z ? [u, 1.3, at] : [at, 1.3, u])), k, o.amp[n + 1] ?? 0, 0.05 + 0.02 * n); } }
    const c = this.ceils.corridor; for (const o of c.dips) { const near = Math.max(0, o.a - p.pos.x, p.pos.x - o.b) + (Math.abs(p.pos.z - 12.46) > 1 ? 1.2 : 0), y = H - c.low - o.k - 0.03; weigh(o, near < 0.5 ? 0 : near + 0.6, [o.a + 0.4, (o.a + o.b) / 2, o.b - 0.4].map(x => [x, y, 12.46]), c, Math.max(0, H - c.low - (n < 3 ? o.h[n + 1] : Math.min(o.h[3], 1))), 0.13); }
    if (!best) return; const { o, own, lim, step } = best; o.k = Math.min(lim, o.k + step); o.un = 0.5; this.crept = (this.crept || 0) + 1; this.crT = lerp(1.6, 0.9, n / 3); this.dress(true, own); if (this.age > (this.crS || 0)) { this.crS = this.age + rnd(3, 7); this.snd(Math.random() < 0.7 ? 'tight_plaster' : 'tight_press', { pos: q.set(best.x, best.y, best.z), gain: 0.45, rate: rnd(0.7, 0.9) }); }
  }
  // It goes along with you on the other side of the wall: a shoulder that slides, a hand put down for each step of yours. You stop, and it takes one step more. Look straight at it and it is a wall
  along(dt, t) {
    const A = this.beside, c = this.who, p = this.G.player; if (!A) return; if (!c || c !== A.c || this.state !== 'quiet') { this.beside = null; return; } A.t += dt; c.age += dt; const f = c.surf, z = f.side < 2, me = z ? p.pos.x : p.pos.z, v = (me - A.me) / Math.max(dt, 1e-3); A.me = me; A.v = damp(A.v, v, 5, dt);
    const go = Math.abs(A.v) > 0.35; if (go) { A.dir = Math.sign(A.v); A.late = 0.45; A.gone += Math.abs(v) * dt; } else A.late -= dt; const goal = me + A.dir * 0.72, max = go || A.late > 0 ? 2.7 : 0; c.vel = damp(c.vel || 0, A.met ? 0 : clamp((go ? A.v : 0) + (goal - c.w) * 3, -max, max), go ? 6 : 9, dt); this.slide(c, clamp(c.w + c.vel * dt, f.a + 0.35, f.b - 0.35)); this.here(); this.push(c, dt, t, 0.12, false); if (!this.level) for (const q of c.pr) q.goal = 0; else c.pr[0].goal *= A.met ? 1 : 0.35;      // on the first evening walk one only hears it
    // past a door it goes on behind the next piece of wall
    if ((c.w > f.b - 0.4 && A.dir > 0 || c.w < f.a + 0.4 && A.dir < 0) && Math.abs(goal - c.w) > 0.5) { const n = this.surf.find(q => q.room === f.room && q.side === f.side && q !== f && (A.dir > 0 ? q.a > f.b - 0.1 && q.a < f.b + 2.4 : q.b < f.a + 0.1 && q.b > f.a - 2.4)); if (n && (A.dir > 0 ? me > n.a - 0.5 : me < n.b + 0.5)) { this.sink(7); const m = this.lay({ f: n, w: A.dir > 0 ? n.a + 0.4 : n.b - 0.4 }); if (!m) { this.beside = null; return; } m.age = 0.3; m.vel = 0; for (const q of m.pr) q.st = q.free = undefined; A.c = this.who = m; return; } }
    if (!A.met && c.age > 0.8 && this.seen(this.head.x, this.head.y, this.head.z, 6) > 0.82) A.look = (A.look || 0) + dt; if (!A.met && A.look > 0.25) { A.met = A.t; this.snd('tight_plaster', { pos: this.head, gain: 0.6, rate: 0.8 }); } if (A.met && A.t > A.met + 1.3 || A.t > 16 || A.gone > 11 || this.distance() > 4.5) { this.beside = null; this.sink(A.met ? 5 : 1.6); if (A.gone > 2) this.act(1.1, () => this.snd('tight_knock', { pos: this.head, gain: 0.45 })); }
  }
  stroll(dt) { const p = this.G.player; if (this.beside || this.state !== 'quiet' || p.moving < 0.35 || p.stance === 'prone') { this.strollT = 0; return; } if ((this.strollT = (this.strollT || 0) + dt) > 0.9 && this.age > this.nextAlong && (this.mark.along || 0) < 4) { this.strollT = 0.8; this.follows(); } }
  // the one safe room, once: the last thing is given back, you turn round, and somebody stands in the wall beside the door, whole, with both hands up. Looked at, it draws back. It does nothing
  stander(dt) {
    const p = this.G.player, S = this.mark.stand; if (!S) { if (this.level < 3 || this.age < (this.standT || 0) || P.roomAt(p.pos.x, p.pos.z)?.id !== 'hr' || this.state === 'hunt') return; const f = this.surf.find(q => q.room === 'hr' && q.side === 3); for (const w of [3.7, 3.2, 2.4, 1.4]) { const q = this.point(f, w, 1.2, 0.1); if (Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 1 || this.seen(q.x, 1.2, q.z, 20) > 0 || this.seen(q.x, 1.2, q.z + 0.4, 20) > 0 || this.seen(q.x, 1.2, q.z - 0.4, 20) > 0) continue; const c = this.lay({ f, w }); if (!c) return; const h = Math.min(1, (this.ceilAt(q.x - 0.2, q.z) - 0.08) / 1.74); this.set(c, 0, BODY, 0, BODY_Y * h, { goal: 1, e: 1, rate: 0.8, gain: 1.1, size: h }); this.mark.stand = { c, t: 0, q }; return; } return; }
    if (S.done) return; S.t += dt; const c = S.c; this.point(c.surf, c.w, 1.2, 0.1, S.q); if (c.pr[0].t !== BODY) { S.done = true; return; } if (!S.saw && this.seen(S.q.x, 1.2, S.q.z, 12) > 0.25) { S.saw = S.t; this.snd('tight_press', { pos: S.q, gain: 0.7, rate: 0.75 }); } if (S.saw && S.t > S.saw + 1.6 || S.t > 45 || !S.saw && P.roomAt(p.pos.x, p.pos.z)?.id !== 'hr') { S.done = true; c.pr[0].goal = 0; c.going = true; if (S.saw) this.snd('tight_out', { pos: S.q, gain: 0.6, rate: 0.8 }); }
  }
  // Near the end it is not one of them. While they all breathe in, somebody else leans into the wall you walk along, and is gone with the air
  crowd() { const s = this.findSpot(rnd(1.5, 3.4), { min: 1.1, half: 0.6, seen: true, mat: 'paint' }), n = this.patches.filter(c => c.free && c.mat === 'paint').length; if (!s || n < 2 || this.who?.surf === s.f && Math.abs(this.who.w - s.w) < 1.3) return; const c = this.lay(s), q = this.point(s.f, s.w, 1.2, 0.1), top = this.ceilAt(q.x, q.z) - 0.3; if (!c) return; c.many = true; this.set(c, 0, LEAN, 0, Math.min(this.G.player.stance === 'stand' ? 1.4 : 1, top) - 0.14, { goal: 1, rate: rnd(1.2, 2.2), rot: rnd(-0.12, 0.12), mir: Math.random() < 0.5 ? 1 : -1, gain: 1.1 }); this.snd('tight_press', { pos: q, gain: 0.45, rate: 1.1 }); }
  // a lamp or two for the big room when most have failed: a ceiling that has come down has to be seen
  bulbs() { if (this.guest || this.level < 2) return; const L = this.world.lamps; for (const [z, x, y] of [['nw', 6.4, 4.4], ['ne', 10.6, 4.4], ['sw', 6.4, 7.2], ['se', 10.6, 7.2], ['boss', 19.4, 9]]) if (!L.some(l => l.zone === z && !l.lost && (l.goal > 0.1 || !l.weak))) { const l = L.find(q => q.zone === z && q.x === x && q.z === y); if (!l || !l.lost || l.dead) continue; (this.lit ||= new Map()).has(l) || this.lit.set(l, [l.lost, l.weak]); l.lost = false; l.weak = true; if (P.zoneAt(this.G.player.pos.x, this.G.player.pos.z) === z) this.world.light(l.n, 0.75, { rate: 12, flicker: 0.45 }); } }

  // ---------- called by the story ----------
  start() { if (this.active) this.reset(); super.start(); COMMON.uIn.value = 0; }
  stage(n, now = false) {
    if (this.guest) return; this.level = n; this.group.visible = true; COMMON.uSt.value = [0, 0.34, 0.56, 0.74][n]; this.close(n, now ? 0 : 9); if (now) return; this.snd('tight_crack', { gain: 0.9 }); this.br = { p: 'rest', t: 0, d: 1.4 };
  }
  hunt(pressure = 0.4) { if (this.state === 'grab' || this.facing || this.guest) return; if (this.state !== 'hunt') { this.D = 0; this.heardIn = false; this.br = { p: 'rest', t: 0, d: 3.6 }; this.air = Math.min(this.air, 0.4); this.counted = 0; this.beside = null; this.sink(3); this.hushT = 3; } super.hunt(pressure); }
  calm() { if (this.state !== 'hunt') return; super.calm(); this.D = 0; this.sink(1.2); this.snd('tight_out', { pos: this.mouth(), gain: 0.8, rate: 0.85 }); const n = Math.min(5, this.counted || 0), at = this.head.clone(); if (n) for (let i = 0; i < n; i++) this.act(4.2 + i * 0.8 + (i === n - 1 ? 0.7 : 0), () => { if (this.state === 'quiet') this.snd('tight_knock', { pos: at, gain: 0.55 }); }); this.counted = 0; }      // it knocks once for every breath you held
  // somebody else's night: the corridors are a little narrower, all of it breathes, and now and then it comes along the wall to listen. The lamps, the ceilings and the picture stay with the main fear
  second(k = 0.5) {
    if (!(k > 0)) return this.reset(); const G = this.G, first = !this.guest; if (first && this.active && this.state !== 'cameo') return; this.guest = k; if (!first) return; for (const c of this.patches) this.drop(c); this.acts = []; this.active = true; this.group.visible = true; this.state = 'guest'; this.level = 1; this.out = false; this.nextT = rnd(14, 26); this.D = 0; COMMON.uSt.value = 0.4; this.close(1, G && G.t > 5 ? 9 : 0);
  }
  visit(dt, t) { this.nextT -= dt; if (this.out) { this.pressure = 0.15 + 0.35 * this.guest; this.prowl(dt, t); if (this.nextT <= 0) { this.out = false; this.sink(1.2); this.nextT = rnd(26, 45); this.D = 0; } } else if (this.nextT <= 0 && this.br.p === 'out') { this.out = true; this.nextT = rnd(22, 34); this.D = 0; this.arrive(rnd(3.5, 6)); } this.G.audio.set?.('tight_wall', this.growing ? 0.5 : this.out ? 0.12 + 0.4 * this.D : 0); }
  // it has heard you, and lets the other one know
  given() { const c = this.who; this.D = 0; this.heardIn = false; if (c) { for (const q of c.pr) q.gain *= 1.5; this.shed(c, 0, this.headY(), 8, 2); } this.snd('tight_crack', { pos: this.head, gain: 1 }); this.snd('tight_knock', { pos: this.head, gain: 1.1 }); this.hurt(); this.nextT = Math.min(this.nextT, 1.2); }
  get loose() { return this.state === 'hunt' || this.guest > 0 && this.out; }
  snd(n, o) { this.G?.audio?.play(n, o); }
  mouth() { return this.head; }

  // ---------- where it can be ----------
  spots(x, z, far = 9) { const r = P.roomAt(x, z)?.id, out = []; for (const f of this.surf) { if (f.room !== r || f.skin?.list.some(q => q.gone && q.k > 0.01 && 0)) continue; const w = f.side < 2 ? x : z, d = Math.abs((f.side < 2 ? z : x) - f.at); if (Math.max(0, f.a - w, w - f.b) < far && d < far) out.push(f); } return out; }
  // world point on a surface: along it, height, and how far in front
  point(f, w, y, off = 0, to = V()) { const s = f.side === 0 || f.side === 2 ? 1 : -1, d = (f.skin ? this.at(f.skin, w) : 0) + off; return f.side < 2 ? to.set(w, y, f.at + s * d) : to.set(f.at + s * d, y, w); }
  // the place on a wall of this room nearest to `want` metres from you, in sight if it can be
  findSpot(want, { seen = false, min = 0.35, half = 0.35, mat = null } = {}) {
    const p = this.G.player.pos, e = this.G.player.eye, W = this.world, q = this._q ||= V(); let best = null, bs = 1e9; for (const f of this.spots(p.x, p.z, want + 4)) { if (mat && f.mat !== mat || !this.patches.some(c => c.free && c.mat === f.mat)) continue; for (let w = f.a + half; w <= f.b - half + 1e-3; w += 0.35) { this.point(f, w, 1.35, 0.05, q); const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < min) continue; let s = Math.abs(d - want) + Math.random() * 0.2; if (W.blocked(e.x, e.y, e.z, q.x, q.y, q.z, 'sight')) s += 3; if (seen && !this.seen(q.x, q.y, q.z, 14)) s += 6; if (s < bs) { bs = s; best = { f, w, d, s }; } } } return best && !(seen && bs > 5) ? best : null;
  }
  // take a patch and lay it on a wall there; with no wall near enough: on the ceiling above
  lay(spot) {
    const c = spot.f ? this.patches.find(q => q.free && q.mat === spot.f.mat) : this.patches.find(q => q.free && q.mat === 'tiles'); if (!c) return null; c.free = false; c.surf = spot.f || null; c.own.uG = (spot.f ? spot.f.skin?.own.uG : null) || [0, 0, 0]; for (const q of c.pr) { q.e = q.goal = 0; q.gain = 1; q.mix = 0; q.rot = 0; q.mir = 1; q.size = 1; }
    if (spot.f) { const k = spot.f.skin; c.own.uSw = k ? k.own.uSw : NONE; c.own.uGh = k ? k.own.uGh : NOGH; c.own.uRc.copy(k ? k.own.uRc : NOGH); c.own.uLow = 0; }
    else { const r = P.roomAt(spot.x, spot.z) || P.ROOMS[0], k = this.ceils[r.id]; c.ceil = k; c.own.uG = k.own.uG; c.own.uSw = k.own.uSw; c.own.uRc.copy(k.own.uRc); c.own.uLm = k.own.uLm; c.own.uLow = k.low; }
    this.slide(c, spot.f ? spot.w : spot.x, spot.z); c.m.visible = true; return c;
  }
  slide(c, w, z = 0) {
    const f = c.surf, M = c.m.matrix; if (f) { const s = SIGN[f.side], u = w * s, [X, Y, Z] = FACES[f.side]; c.w = w; c.own.uC.set(u, 0); M.makeBasis(X, Y, Z).setPosition(f.side < 2 ? w : f.at, 0, f.side < 2 ? f.at : w); } else { const [X, Y, Z] = FACES[4]; c.w = w; c.z = z; c.own.uC.set(w, z - 1.2); M.makeBasis(X, Y, Z).setPosition(w, H, z - 1.2); }
    c.m.matrixWorldNeedsUpdate = true;
  }
  drop(c) { c.free = true; c.many = c.going = false; c.m.visible = false; for (const q of c.pr) q.e = q.goal = 0; }
  // one thing that pushes: set(c, slot, relief, x along the wall from the patch's middle (to the right as you look at it), height, options)
  set(c, i, t, x, y, o = {}) { return Object.assign(c.pr[i], { t, t2: t === PALM ? PRESS : t === LEAN ? LEAN2 : t, mix: 0, x, y }, o); }
  // All of them breathe, and fingers press and give way: a hand and a leaning body go to and fro between two shapes of the same person
  feed(c, dt) { let any = 0; const U = c.own, t = COMMON.uT.value; c.pr.forEach((q, i) => { const own = i * 1.9 + U.r, live = q.t === PALM ? ss(-0.2, 0.9, Math.sin(t * 1.25 + own) + 0.35 * Math.sin(t * 2.9 + own * 2)) : q.t === LEAN ? ss(-0.3, 1, Math.sin(t * 0.62 + own)) : -1; if (live >= 0) q.mix = live; const r = q.rate * dt; q.e = Math.abs(q.goal - q.e) < 0.002 ? q.goal : damp(q.e, q.goal, q.rate, dt); void r; any = Math.max(any, q.e); const a = U.uC, F = c.surf, m = HALF[q.t] * q.size; let x = q.x; if (F && q.t < 7 && F.b - F.a > 2 * m) { const s = SIGN[F.side]; x = (clamp(c.w + x * s, F.a + m, F.b - m) - c.w) * s; } U.uPr[i].set(a.x + x, (c.surf ? 0 : c.z) + q.y, SIZE[q.t] * q.size * q.mir, q.e); U.uPt[i].set(q.t, q.t2, q.mix, q.rot); U.uPg[i] = q.gain * (1 + 0.07 * Math.sin(t * 1.6 + own)); }); const q = c.pr[0], far = q.t === BODY ? 0.52 * q.size : q.t === LEAN || q.t === LEAN2 ? 0.14 * q.size : 0; U.fx = clamp(U.uPr[0].x - U.uC.x, -0.8, 0.8); U.fy = clamp(q.y + far + (c.surf ? 0 : 1.2), 0.2, 2.1); return any; }

  // the numbers of everything that shows, into the picture the shaders read
  pack() {
    const D = this.data, put = (c, r, x, y, z, w) => { const i = (r * COLS + c) * 4; D[i] = x; D[i + 1] = y; D[i + 2] = z; D[i + 3] = w; }, v4 = (c, r, v) => put(c, r, v.x, v.y, v.z, v.w);
    for (const L of [this.skins, this.ceilL, this.patches]) for (const { m, own: o } of L) { if (!m.visible) continue; const r = o.r; for (let i = 0; i < NS; i++) v4(i, r, o.uSw[i]); v4(8, r, o.uRc); v4(9, r, o.uGh); put(10, r, o.uC.x, o.uC.y, o.uLow, o.kind); put(11, r, o.uG[0], o.uG[1], o.uG[2], o.tile); if (o.kind > 1) { for (let i = 0; i < NP; i++) { v4(12 + i, r, o.uPr[i]); v4(17 + i, r, o.uPt[i]); } put(22, r, ...o.uPg.slice(0, 4)); put(23, r, o.uPg[4], o.fx, o.fy, 1); } else if (o.kind === 1) for (let i = 0; i < 16; i++) v4(24 + i, r, o.uLm[i]); }
    this.rows.needsUpdate = true;
  }

  // ---------- it comes and goes ----------
  arrive(want, o) { if (!this.G) return null; const s = this.findSpot(want, o); this.sink(4); if (s) { this.who = this.lay(s); } else { const p = this.G.player.pos; this.who = this.lay({ x: p.x + rnd(-0.5, 0.5), z: p.z - 0.6 }); } if (!this.who) return null; this.who.age = 0; this.who.hand = 0; this.who.side = 1; this.here(); return this.who; }
  sink(rate = 2) { const c = this.who; if (!c) return; this.who = null; for (const q of c.pr) { q.goal = 0; q.rate = rate; } c.going = true; }
  here() { const c = this.who; if (!c) return; const y = 1.4; if (c.surf) this.point(c.surf, c.w, y, 0.1, this.head); else this.head.set(c.w, H - this.lowAt(c.ceil, c.w) - 0.15, c.z); this.pos.x = this.head.x; this.pos.z = this.head.z; }
  shed(c, x, y, n, k = 1) { const s = c.surf ? SIGN[c.surf.side] : 1, q = V(); for (let i = 0; i < n; i++) { if (c.surf) this.point(c.surf, c.w + (x + rnd(-0.15, 0.15)) * s, y + rnd(-0.15, 0.2), 0.06, q); else q.set(c.w + x + rnd(-0.2, 0.2), H - this.lowAt(c.ceil, c.w) - 0.12, c.z + y + rnd(-0.2, 0.2)); this.flake(q, k); } }
  flake(p, k = 1) { const f = this.fl[this.fn = (this.fn + 1) % this.fl.length]; f.on = true; f.p.copy(p); f.v.set(rnd(-0.25, 0.25), rnd(-0.2, 0.3), rnd(-0.25, 0.25)).multiplyScalar(k); f.w.set(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)); f.s = rnd(0.006, 0.03) * (Math.random() < 0.15 ? 1.7 : 1); }
  dust(dt) { let any = false; const e = this._e ||= new THREE.Euler(), dq = this._dq ||= new THREE.Quaternion(); this.fl.forEach((f, i) => { if (f.on) { any = true; f.v.y -= 6 * dt; f.v.multiplyScalar(Math.exp(-2.6 * dt)); f.p.addScaledVector(f.v, dt); if (f.p.y < 0.006) { f.p.y = 0.004 + (i % 7) * 0.0006; f.on = false; f.q.setFromEuler(e.set(-Math.PI / 2, 0, i)); } else f.q.multiply(dq.setFromEuler(e.set(f.w.x * dt, f.w.y * dt, f.w.z * dt))); } this._m.compose(f.p, f.q, this._s.setScalar(f.s)); this.flakes.setMatrixAt(i, this._m); }); if (any || this.age < 1) this.flakes.instanceMatrix.needsUpdate = true; }

  // ---------- breathing ----------
  // out, rest, in, held. It listens while it is full of air (air > 0.55 and not letting go)
  breathe(dt) {
    const b = this.br, k = this.facing ? 0.35 : this.loose ? this.pressure : 0.2, loudness = this.facing ? 0.9 : this.loose ? 0.75 + 0.25 * k : [0, 0.22, 0.34, 0.46][this.level]; b.t += dt; const src = this.who || this.facing ? this.mouth() : null;
    if (b.t >= b.d) { const n = { out: 'rest', rest: 'in', in: 'out' }[b.p]; this.breathEnds?.(b.p); this.br = { p: n, t: 0, d: n === 'out' ? lerp(3.8, 3.2, k) : n === 'rest' ? (this.facing ? 0.8 : lerp(2.2, 0.9, k)) : this.facing ? 3.7 : lerp(3.2, 4.9, k) }; if (n !== 'rest') this.snd(n === 'in' ? 'tight_in' : 'tight_out', { ...(src && { pos: src }), gain: loudness, rate: n === 'in' ? 1 : 0.95 }); if (n === 'in') { this.heardIn = false; if (this.state === 'hunt' && this.level > 2) { this.crowd(); if (k > 0.6) this.crowd(); } } if (n === 'out') { for (const c of this.patches) if (c.many && !c.free) { for (const q of c.pr) { q.goal = 0; q.rate = 2.5; } c.going = true; } if (this.state === 'hunt' && !this.heardIn) this.counted = (this.counted || 0) + 1; } return; }
    const goal = b.p === 'in' ? 1 : 0; this.air = damp(this.air, goal, b.p === 'in' ? 2.1 : 1.3, dt); COMMON.uIn.value = this.air;
  }
  get listening() { return this.br.p === 'in' && this.br.t > 0.8; }

  // ---------- a hunt ----------
  prowl(dt, t) {
    const G = this.G, p = G.player, hold = p.breathHeld, k = this.pressure; let c = this.who; if (this.hushT > 0) { this.hushT -= dt; return; } const listen = this.listening, noisy = listen && !hold;
    if (noisy) { this.D += dt * (0.17 + 0.19 * k) * (p.noise > 0.45 || p.running ? 1.7 : 1); if (!this.warned) this.D = Math.min(this.D, 0.8); this.heardIn = true; } else if (listen) this.D = Math.max(0, this.D - dt * 0.1); else this.D = Math.max(0, this.D - dt * 0.012);
    if (this.br.p === 'out' && this.br.t < dt * 1.5 && this.heardIn && this.D > 0.5) this.warned = 1;
    const D = this.D, want = lerp(lerp(5.4, 2.1, k), 0.75, ss(0, 0.45, D)); if (!c) { this.arrive(D < 0.3 ? 5.4 : want); return; } c.age += dt; this.follow(c, want, dt, D);
    if (!this.who) return; c = this.who; this.push(c, dt, t, D, listen); this.here();
    if (D >= 1) this.guest ? this.given() : this.catch();
  }
  // it always comes up well away from you, unless it has heard you: then beside you. Along the wall if the place wanted is on the same wall, else down and up again nearer
  follow(c, want, dt, D) {
    const p = this.G.player.pos; this.lookT = (this.lookT || 0) - dt; if (this.lookT <= 0) { this.lookT = 0.4; const a = P.roomAt(p.x, p.z)?.id, here = c.surf ? c.surf.room : c.ceil.r.id, d = Math.hypot(this.pos.x - p.x, this.pos.z - p.z); if (a !== here || d > Math.max(want, 5.4) + 3.5 || !c.surf && c.age > 3 || c.surf && D > 0.45 && c.age > 1.6 && d > 2.2 && Math.abs(c.vel || 0) < 0.12) { this.arrive(D < 0.3 ? 5.4 : want); return; } }
    if (!c.surf) { this.slide(c, damp(c.w, p.x, 0.9, dt), damp(c.z, p.z - 0.5, 0.9, dt)); return; }
    const f = c.surf, me = f.side < 2 ? p.x : p.z, off = Math.abs((f.side < 2 ? p.z : p.x) - f.at), along = Math.sqrt(Math.max(0, want * want - off * off)), side = c.w >= me ? 1 : -1, goal = clamp(me + side * along, f.a + 0.35, f.b - 0.35), v = goal - c.w, max = lerp(0.55, 1.7, D); c.vel = damp(c.vel || 0, clamp(v * 1.6, -max, max), 4, dt); if (this.listening && !this.heardIn) c.vel *= Math.exp(-5 * dt); this.slide(c, c.w + c.vel * dt);
  }
  // face, two hands that go hand over hand, and while it listens the ear
  push(c, dt, t, D, listen) {
    const S = c.surf ? SIGN[c.surf.side] : 1, [fc, h1, h2, sh, ex] = c.pr, y = c.surf ? this.headY() : 0.5, vis = Math.min(1, c.age / 0.8), v = (c.vel || 0) * S; ex.goal = 0;
    c.lis = damp(c.lis || 0, listen && !(this.heardIn && D > 0.55) ? 1 : 0, 5, dt); const l = c.lis, near = ss(0.35, 0.9, D);
    const walks = this.beside && !this.beside.met, ear = l > 0.5 || walks, dir = walks ? this.beside.dir * S : 0; if (walks && fc.t === EAR && fc.mir !== dir && fc.e > 0.12) { fc.goal = 0; fc.rate = 9; } else if (walks && fc.t === EAR && fc.mir !== dir) fc.mir = dir; else if (ear && fc.t !== EAR) { if (fc.e > 0.12) { fc.goal = 0; fc.rate = 9; } else { Object.assign(fc, { t: EAR, t2: EAR, mix: 0, mir: dir || (Math.random() < 0.5 ? 1 : -1) }); if (!walks) this.snd('tight_press', { pos: this.head, gain: 0.7 }); } } else if (!ear && fc.t === EAR) { if (fc.e > 0.12) { fc.goal = 0; fc.rate = 9; } else Object.assign(fc, { t: FACE, t2: MOUTH, mir: 1 }); } else { fc.goal = vis * (fc.t === EAR ? 1 : 0.62 + 0.38 * near); fc.rate = 4.5; }
    if (fc.t !== EAR) { fc.t = FACE; fc.t2 = MOUTH; fc.mix = damp(fc.mix, D > 0.6 || this.br.p === 'out' && this.br.t < 2.4 ? 1 : 0.05, 3, dt); } fc.gain = 1.25 + 0.5 * near; fc.size = 1;
    fc.x = damp(fc.x, 0, 4, dt); fc.y = y + 0.02 * Math.sin(t * 0.7); fc.rot = damp(fc.rot, fc.t === EAR ? 0.12 * fc.mir : 0.16 * Math.sin(t * 0.53) - v * 0.25, 2.5, dt);
    // hand over hand: a hand stays where it is on the wall while the rest goes on, then lets go and takes hold further along
    [h1, h2].forEach((h, i) => { const s = i ? 1 : -1, rest = s * (0.31 - 0.07 * near) + (fc.t === EAR ? fc.mir * 0.06 : 0), sl = c.w * S; h.st ??= 0; h.st -= dt; if (h.free === undefined) h.free = true; if (h.free) { if (h.e < 0.1 && h.st <= 0) { h.t = PALM; h.t2 = PRESS; h.hold = sl + rest + v * (this.beside ? 0.2 : 0.35) + rnd(-0.05, 0.05); h.y = y - 0.08 + rnd(-0.16, 0.14) - near * 0.05; h.rot = -s * rnd(-0.1, 0.25); h.size = 1; h.mir = s; h.free = false; h.goal = vis * (0.85 + 0.15 * near); h.rate = this.beside ? 15 : 7; h.gain = 1.05 + near * 0.8; h.st = rnd(1.2, 3); if (Math.random() < 0.7) this.snd(D > 0.4 ? 'tight_press' : 'tight_plaster', { pos: this.head, gain: 0.35 + 0.5 * D, rate: rnd(0.9, 1.15) }); this.shed(c, h.x, h.y, Math.random() < 0.5 + D ? 2 : 0); } }
      else if (Math.abs(h.hold - sl - rest) > (this.beside ? 0.62 : 0.24) || h.st <= 0 && !listen) { h.free = true; h.goal = 0; h.rate = 6; h.st = 0.25; } h.x = h.hold - sl; if (near > 0.3) h.rot += Math.sin(t * 23 + i * 2) * 0.012 * near; });
    sh.goal = 0; if (Math.random() < dt * (0.6 + 4 * near)) this.shed(c, rnd(-0.3, 0.3), y + rnd(-0.4, 0.3), 1);
  }
  headY() { const s = this.G.player.stance, c = this.who?.surf, h = this.ceilAt(this.pos.x, this.pos.z); void c; return Math.min(s === 'prone' ? 0.42 : s === 'crouch' ? 0.95 : 1.42, h - 0.24); }

  // ---------- small things ----------
  omen(k = 0) {
    if (this.state !== 'quiet' || this.acts.length || this.moveT < this.moveD || !this.G) return false; const p = this.G.player; let kinds = ['knock']; if (k > 0.2) kinds.push('hand', 'hand'); if (k > 0.45) kinds.push('ear', 'walk'); if (k > 0.35 && this.level && p.moving > 0.3 && !this.beside && (this.mark.along || 0) < 3) kinds = ['along', ...kinds]; if (k > 0.65 && this.level > 1) kinds.push('body', 'body'); if (k > 0.3) kinds.push('lean', 'lean'); let what = pick(kinds.filter(x => x !== this.mark.last)); if (kinds[0] === 'along' && this.mark.last !== 'along' && this.follows()) return true; if (what === 'along') what = 'knock'; this.mark.last = what;
    if (what === 'knock') { const s = this.findSpot(3.5); if (!s) return false; const q = this.point(s.f, s.w, 1.2, 0.05), a = p.pos, dx = clamp((s.f.side < 2 ? a.x : a.z) - s.w, -1, 1); [0, 0.55, 1.1, 2.5].forEach((d, i) => this.act(d, () => { const w = clamp(s.w + dx * i * 0.6, s.f.a, s.f.b); this.snd('tight_knock', { pos: this.point(s.f, w, 1.2, 0.05), gain: 0.5 + 0.1 * i + 0.3 * k }); })); void q; return true; }
    const s = this.findSpot(what === 'body' ? 6 : 3.2, { seen: true, min: what === 'body' ? 3.5 : 1.3, half: what === 'walk' ? 0.7 : 0.5 }); if (!s) return false; return this.show(what, s, k);
  }
  follows() { const f = this.sideWall(), p = this.G.player, me = f && (f.side < 2 ? p.pos.x : p.pos.z); if (!f) return false; this.sink(6); const c = this.lay({ f, w: clamp(me, f.a + 0.35, f.b - 0.35) }); if (!c) return false; c.age = 0; c.vel = 0; for (const q of c.pr) q.st = q.free = undefined; this.who = c; this.mark.last = 'along'; this.mark.along = (this.mark.along || 0) + 1; this.nextAlong = this.age + 38; this.beside = { c, t: 0, me, v: 0, dir: 1, late: 0, gone: 0 }; return true; }
  // the wall you walk along, within arm's reach: the one on the side you look less at
  sideWall() { const p = this.G.player.pos, y = this.G.player.yaw; let best = null, bs = 9; for (const f of this.surf) { const r = P.roomAt(p.x, p.z)?.id; if (f.room !== r || !this.patches.some(c => c.free && c.mat === f.mat)) continue; const z = f.side < 2, w = z ? p.x : p.z, d = Math.abs((z ? p.z : p.x) - f.at); if (d > 1.7 || w < f.a + 0.2 || w > f.b - 0.2) continue; const n = FACES[f.side][2], s = d + Math.max(0, Math.sin(y) * n.x + Math.cos(y) * n.z) * 3; if (Math.abs(Math.sin(y) * n.x + Math.cos(y) * n.z) > 0.6) continue; if (s < bs) { bs = s; best = f; } } return best; }
  act(d, fn) { this.acts.push([this.age + d, fn]); }
  // one of these for a few seconds, then nothing. Never a danger
  show(what, s, k = 0.5) {
    const c = this.lay(s); if (!c) return false; const q = this.point(s.f, s.w, 1.35, 0.1), y = Math.min(1.35, this.ceilAt(q.x, q.z) - 0.35), end = d => { this.act(d, () => { for (const r of c.pr) { r.goal = 0; r.rate = 1.7; } c.going = true; }); this.act(d + 2.2, () => {}); };
    if (what === 'body') { this.set(c, 0, BODY, 0, 1.06, { goal: 1, rate: 0.9, gain: 1, size: Math.min(1, (this.ceilAt(q.x, q.z) - 0.1) / 1.74) }); c.pr[0].y = BODY_Y * c.pr[0].size; this.snd('tight_plaster', { pos: q, gain: 0.6, rate: 0.8 }); end(5.5); return true; }
    if (what === 'lean') { this.set(c, 0, LEAN, 0, Math.min(1.42, this.ceilAt(q.x, q.z) - 0.3) - 0.14, { goal: 1, rate: 1, gain: 1.25, mir: Math.random() < 0.5 ? 1 : -1 }); this.snd('tight_plaster', { pos: q, gain: 0.5, rate: 0.85 }); end(5.5); return true; }
    if (what === 'ear') { this.set(c, 0, EAR, 0, y, { goal: 1, rate: 1.5, gain: 1.1 }); this.set(c, 1, PALM, 0.27, y - 0.02, { goal: 1, rate: 1.2, rot: -0.1, gain: 1.05 }); this.snd('tight_press', { pos: q, gain: 0.5 }); end(4.5); return true; }
    const s1 = Math.random() < 0.5 ? 1 : -1; if (what === 'walk') { for (let i = 0; i < 4; i++) this.act(i * 0.62, () => { const h = c.pr[i % 3]; for (const r of c.pr) if (r !== h) { r.goal = 0; r.rate = 3; } Object.assign(h, { t: PALM, t2: PRESS, size: 1, x: s1 * (-0.42 + i * 0.28), y: y + (i % 2 ? 0.08 : -0.08), rot: -s1 * 0.15, mir: i % 2 ? 1 : -1, gain: 1.05, goal: 1, rate: 6, e: 0 }); this.snd('tight_press', { pos: q, gain: 0.35 }); this.shed(c, h.x, h.y, 2); }); end(3.2); return true; }
    this.set(c, 0, PALM, 0, y, { goal: 1, rate: 1.6, rot: rnd(-0.25, 0.25), mir: s1, gain: 1.1 }); this.snd('tight_press', { pos: q, gain: 0.45 }); this.act(1.6, () => { const h = c.pr[0]; h.drag = -0.09; this.snd('tight_plaster', { pos: q, gain: 0.4 }); this.shed(c, 0, y, 3); }); end(3.4); return true;
  }
  cameo(k = 0.5) {
    if (this.active && !this.guest || !this.G) return false; const guest = this.guest, s = this.findSpot(2.6, { seen: true, min: 1.1, half: 0.45 }); if (!s) return false; if (!guest) { this.active = true; this.group.visible = true; this.state = 'cameo'; COMMON.uSt.value = 0.5; } this.snd('tight_in', { pos: this.point(s.f, s.w, 1.4, 0.1), gain: 0.5 }); this.show(k > 0.6 ? pick(['ear', 'lean']) : pick(['hand', 'walk']), s, k); this.act(5.4, () => { if (this.state === 'cameo') this.reset(); }); return true;
  }

  // ---------- the last corridor ----------
  // x 28 narrow, 32 one has to stoop, 35 crawl, then a crack that is shut. Each breath one takes with it, lying still, opens it by half a metre
  face() {
    if (this.guest) return; super.face(); this.sink(3); this.D = this.squeeze = this.got = this.steps = this.let = 0; this.faced = 0; this.group.visible = true; COMMON.uSt.value = 0.8; this.br = { p: 'out', t: 0, d: 3 }; this.crackX = this.shutK = 37.35; this.closeT = this.campT = 0; this.farX = this.G.player.pos.x; this.backX = 26.4; this.narrow(0); this.snd('tight_press', { gain: 1, rate: 0.8 }); this.fp = []; this.acts = [];
  }
  narrow(k) {
    const sq = this.squeeze; this.exit.forEach((w, i) => { const [a, b, c, e] = w.list, d = i ? 0.04 : 0; Object.assign(a, { a: 27.2, b: 47, edge: 6, k: k * (0.5 + d), free: k * (0.5 + d) }); Object.assign(b, { a: 34.8, b: 41.4, edge: 1.7, k: k * 0.6, free: k * 0.6 }); Object.assign(c, { a: this.shutK - 0.25, b: 42.5, edge: 0.75, k: k * 0.84, free: k * 0.84 }); Object.assign(e, { a: 25, b: this.backX, edge: 0.75, k: k * 0.86, free: k * 0.86 }); void sq; });
    const [a, b, c] = this.ceils.exit.dips; Object.assign(a, { a: 27.6, b: 47, edge: 5, k: k * 1.22, free: k * 1.22 }); Object.assign(b, { a: 32.4, b: 47, edge: 2.4, k: k * 1.82, free: k * 1.82 }); Object.assign(c, { a: 35, b: 42, edge: 1.6, k: k * 2.02, free: k * 2.02 });
  }
  faceStep(dt, t) {
    const G = this.G, p = G.player, x = p.pos.x, fx = G.fx, calm = G.settings.calm, inC = x > 35.6, deep = ss(29, 36.5, x), hold = p.breathHeld, listen = this.listening, moves = p.moving > 0.16; this.pos.x = x + 0.6; this.pos.z = 16.1; this.head.set(x + 0.9, p.eye.y, 16.1 + (Math.sin(t * 0.3) > 0 ? 0.4 : -0.4));
    if (this.let) { this.letGo(dt, t); return; }
    if (this.closeT < 1) { const n = Math.floor(this.closeT * 8); this.closeT = Math.min(1, this.closeT + dt / 7); this.crackX = this.shutK = Math.max(this.crackX, x + 1.1); this.narrow(ss(0, 1, this.closeT)); const m = Math.floor(this.closeT * 8); this.dress(m !== n); if (m !== n && m % 3 === 1) { this.snd('tight_crack', { pos: V(x + 5, 1.6, 16.1), gain: 0.9 }); if (!calm) p.kick(rnd(-0.01, 0.01), 0, rnd(-0.01, 0.01)); } if (Math.random() < dt * 8) this.flake(V(x + rnd(0.5, 5), 2.2, rnd(15.5, 16.7)), 0.5); }
    // The way back is not there any more, and it comes after you. Whoever waits where there is room soon has none: about forty seconds, and all of it can be seen and heard
    if (x > this.farX + 0.12 || x > 35.3) { this.farX = Math.max(this.farX, x); this.campT = Math.max(0, this.campT - dt * 12); } else if (this.closeT >= 1) this.campT += dt; const camp = ss(9, 24, this.campT), back = Math.min(x - 1.15, Math.max(this.backX, x - lerp(4.2, 1.2, camp))); if (this.closeT >= 1 && back > this.backX + 0.01) { this.backX = Math.min(back, this.backX + dt * 0.55); this.narrow(1); this.cutB = (this.cutB || 0) - dt; if (this.cutB <= 0) { this.cutB = 0.5; this.dress(true); if (Math.random() < 0.35) this.snd('tight_plaster', { pos: V(this.backX, 1.1, 16.1), gain: 0.7, rate: 0.75 }); } }
    // what counts
    if (camp > 0 && x < 35.3) this.squeeze += dt * 0.045 * camp; else if (x > 32 && hold) this.squeeze += dt * lerp(0.1, 0.17, deep); else if (inC && listen && moves) this.squeeze += dt * 0.09; else this.squeeze -= dt * (inC ? 0.045 : 0.12); this.squeeze = clamp(this.squeeze, 0, 1);
    if (listen && inC) { this.needT += dt; if (!hold && !moves) this.calmT += dt; } if (!inC && this.faced > 0) this.got = Math.max(0, this.got - dt * 0.03);
    this.faced = Math.min(0.98, damp(this.faced, this.got, 1.5, dt)); const goal = Math.max(this.crackX + this.got * 3.4, Math.min(this.shutK, x + 0.45)); if (this.closeT >= 1 && Math.abs(this.shutK - goal) > 0.004) { this.shutK = damp(this.shutK, goal, 1.1, dt); this.narrow(1); this.cut = (this.cut || 0) - dt; this.dress(this.cut <= 0); if (this.cut <= 0) this.cut = 0.45; }
    // the walls take hold of whoever does not breathe
    const s = this.squeeze; COMMON.uIn.value = this.air * (0.5 + 0.5 * deep) + s * 1.0 + (hold && x > 32 ? 0.25 : 0); fx.dread = 0.25 + 0.35 * deep + 0.4 * s; fx.breath = 0.3 * deep * this.air; fx.shake = calm ? 0 : s > 0.45 ? (s - 0.45) * 0.5 : 0; const A = G.audio; A.set?.('tight_wall', 0.25 + 0.35 * deep + 0.4 * s); A.set?.('o_fear', s * 0.9); A.set?.('o_dread', 0.4 * (1 - deep)); A.set?.('heart', clamp(0.15 + s * 0.8 + deep * 0.15)); A.set?.('breath', hold ? 0 : 0.18 + 0.3 * s);
    if (s > 0.35 && Math.random() < dt * 5 * s) { p.kick(rnd(-0.02, 0.02), rnd(-0.03, 0.03), rnd(-0.03, 0.03)); if (Math.random() < 0.4) this.snd('tight_crack', { gain: 0.3 + 0.5 * s, rate: rnd(0.85, 1.2) }); }
    this.hold = damp(this.hold || 0, hold && x > 32 ? 1 : 0, 3, dt); this.many(dt, t, x, deep, s, listen); if (s >= 1) { this.faced = 0; this.catch(); }
  }
  breathEnds = ph => { if (!this.facing || this.let || ph !== 'in' || this.state !== 'face') { this.calmT = this.needT = 0; return; } const ok = this.needT > 1.5 && this.calmT / this.needT > 0.66; if (ok) { this.steps++; this.got = Math.min(1, this.steps / 5); this.squeeze = Math.max(0, this.squeeze - 0.3); this.snd('tight_plaster', { pos: this.head, gain: 0.8, rate: 0.7 }); if (this.steps >= 5) { this.let = 0.001; this.faced = 1; } } this.calmT = this.needT = 0; };
  // a head on either side of whoever crawls here, and a few hands
  many(dt, t, x, deep, s, listen) {
    if (!this.fp.length) for (const [side, main] of [[0, true], [1, true], [0, false], [1, false]]) { const f = this.surf.find(q => q.room === 'exit' && q.side === side), c = this.lay({ f, w: x + 2 }); if (c) { c.main = main; c.sd = side; c.slots = c.pr.map(() => ({ t: rnd(0, 3) })); this.fp.push(c); } }
    const low = this.ceilAt(x + 0.5, 16.1), y = clamp(low * 0.52, 0.24, 1.4); for (const c of this.fp) { const S = SIGN[c.surf.side], w = clamp(c.main ? x + 0.75 : x - 0.9, 26.6, 41.4); if (c.main || Math.abs(c.w - w) > 1.6) { if (!c.main) for (const q of c.pr) q.e = 0; this.slide(c, c.main ? damp(c.w, w, 2.2, dt) : w); }
      const sw = c.w * S; c.pr.forEach((q, i) => { const m = c.slots[i]; m.t -= dt; if (m.at !== undefined) q.x = m.at - sw;
        if (c.main && i === 0) {      // the one with the head: on your left it listens, on your right it looks, and in the crack they change
          const mine = (this.steps + c.sd) % 2 === 0, show = (x > 31 || this.campT > 12) && mine ? 1 : 0, ear = listen; if ((q.t === EAR) !== ear && show) { if (q.e > 0.12) { q.goal = 0; q.rate = 10; } else { q.t = ear ? EAR : FACE; q.t2 = ear ? EAR : MOUTH; q.mix = 0; q.mir = c.sd ? 1 : -1; } } else { q.goal = show * (0.7 + 0.3 * deep); q.rate = 3; } if (q.t !== EAR) q.mix = damp(q.mix, s > 0.3 || this.br.p === 'out' ? 1 : 0, 2.5, dt); q.gain = 1.1 + 0.5 * s; q.size = 1; q.x = damp(q.x, 0, 3, dt); q.y = damp(q.y, y, 4, dt); q.rot = 0.1 * Math.sin(t * 0.6 + c.sd * 2) + (c.sd ? -1 : 1) * 0.35 * deep; return; }
        if (i > 2) { q.goal = 0; return; } const on = Math.max(ss(9, 20, this.campT), c.main ? ss(28.5, 31, x) : ss(31, 34, x)); if (m.t <= 0) { if (q.goal > 0) { q.goal = 0; q.rate = 4; m.t = rnd(0.35, 1.2) * (1 - 0.5 * s); } else if (q.e < 0.08 && Math.random() < on * 0.9) { q.t = PALM; q.t2 = PRESS; const wx = c.w + rnd(-0.85, 0.85); m.at = wx * S; q.x = m.at - sw; q.y = clamp(this.ceilAt(wx, 16.1) * rnd(0.3, 0.72), 0.14, 1.7); q.rot = rnd(-1, 1) * lerp(0.5, 1.3, deep); q.mir = Math.random() < 0.5 ? 1 : -1; q.size = 1; q.goal = rnd(0.8, 1); q.rate = 5; q.gain = 1.1 + s * 0.6; m.t = rnd(1.4, 3.6); if (Math.random() < 0.3) { this.snd('tight_press', { pos: this.point(c.surf, clamp(wx, 26.4, 41.8), q.y, 0.1), gain: 0.3 + 0.3 * s, rate: rnd(0.85, 1.2) }); this.shed(c, q.x, q.y, 2, 0.5); } } else m.t = 0.3; }
      }); }
  }
  // it breathes out, for longer than ever, and everything draws back
  letGo(dt, t) {
    const G = this.G, fx = G.fx, A = G.audio, was = this.let; this.let += dt; const L = this.let; if (was < 0.01) { this.snd('tight_out', { gain: 1, rate: 0.62 }); this.snd('tight_crack', { gain: 0.7 }); for (const c of this.fp) c.pr.forEach(q => { q.goal = 0; q.rate = 1.1; }); this.br = { p: 'out', t: 0, d: 99 }; }
    const k = 1 - 0.86 * ss(0.6, 6.5, L); this.air = damp(this.air, 0, 0.8, dt); this.squeeze = 0; COMMON.uIn.value = this.air; COMMON.uSt.value = 0.8 * (0.35 + 0.65 * k); if (L < 7.2) { this.shutK += dt * 1.6; this.narrow(k); this.cut = (this.cut || 0) - dt; this.dress(this.cut <= 0); if (this.cut <= 0) this.cut = 0.5; if (Math.random() < dt * 6) { const x = G.player.pos.x + rnd(-1.5, 2.5); this.flake(V(x, Math.min(this.ceilAt(x, 16.1), 2) - 0.05, rnd(15.8, 16.4)), 0.6); } } else if (!this.mark.done) { this.mark.done = true; this.dress(true); }
    const q = Math.exp(-L * 0.5); fx.dread = 0.6 * q; fx.breath = fx.shake = 0; A.set?.('tight_wall', 0.5 * q); A.set?.('o_fear', 0); A.set?.('o_dread', 0); A.set?.('heart', 0.3 * q); A.set?.('breath', 0.3 * q);
  }

  // ---------- it has you ----------
  catch() { const was = this.state; if (was === 'grab' || this.facing && this.faced >= 1) return; this.grabT = 0; this.gripped = null; super.catch(); }
  grip(dt, t) {
    const G = this.G, p = G.player, fx = G.fx, calm = G.settings.calm, T = this.grabT += dt; if (!this.gripped) {
      this.sink(12); for (const c of this.fp || []) { for (const q of c.pr) { q.goal = 0; q.rate = 9; } c.going = true; } this.fp = []; for (const c of this.patches) if (!c.free) this.drop(c); const s = this.facing ? { f: this.surf.find(q => q.room === 'exit' && q.side === (Math.sin(p.yaw) > 0 ? 1 : 0)), w: clamp(p.pos.x + 0.25, 26.6, 41.4) } : this.findSpot(0, { min: 0, half: 0.3 }), wall = s && (this.facing || s.d < 2.4), c = this.lay(wall ? s : { x: p.pos.x, z: p.pos.z }) || this.lay({ x: p.pos.x, z: p.pos.z }); c.age = 0; const y = p.stance === 'prone' ? 0.3 : p.stance === 'crouch' ? 0.84 : 1.4; this.gripped = c; const a = c.surf ? this.point(c.surf, c.w, y, 0, V()) : V(c.w, H - this.lowAt(c.ceil, c.w), c.z), S = c.surf ? 1 : 0;
      this.g0 = { yaw: p.yaw, pitch: p.pitch, x: p.pos.x, z: p.pos.z, a, y: c.surf ? y : 1.2, n: c.surf ? FACES[c.surf.side][2] : V(0, -1, 0), S }; const Y = c.surf ? y : 0; this.set(c, 0, FACE, 0, Y + 0.0, { t2: MOUTH, mix: 0, goal: 0.7, rate: 9, gain: 1.2, size: 1 }); this.way = ((this.ways = (this.ways ?? Math.floor(Math.random() * 3)) + 1)) % 3; if (this.way === 1) Object.assign(c.pr[0], { t: EAR, t2: EAR }); if (this.way === 2) c.pr[0].goal = 0; this.set(c, 1, PALM, -0.25, Y - 0.06, { goal: 1, rate: 13, gain: 1.2, mir: -1 }); this.set(c, 2, PALM, 0.25, Y + 0.02, { goal: 1, rate: 13, gain: 1.2, mir: 1 }); this.snd('o_sting_big', { gain: 0.9 }); this.snd('tight_crack', { gain: 1 }); this.shed(c, 0, Y, 12, 3); p.kick(-0.05, 0, 0.06); G.audio.set?.('breath', 0); G.audio.set?.('heart', 0); }
    // turned to the wall, drawn onto it, and then it closes over the glass
    const c = this.gripped, g = this.g0, [fc, h1, h2] = c.pr, a = g.a, to = V(a.x - g.x, 0, a.z - g.z), d = Math.hypot(to.x, to.z), yaw = Math.atan2(g.n.x, g.n.z), turn = ss(0, 0.32, T), pull = ss(0.3, 1.15, T), out = 0.56 + 0.1 * (1 - pull);
    if (g.S) { p.yaw = p.look.yaw = g.yaw + wrap(yaw - g.yaw) * turn; p.pitch = p.look.pitch = lerp(g.pitch, 0, turn); const gx = a.x + g.n.x * lerp(Math.max(d, out), out, pull), gz = a.z + g.n.z * lerp(Math.max(d, out), out, pull), k = ss(0.05, 0.9, T); p.pos.x = lerp(g.x, gx, k); p.pos.z = lerp(g.z, gz, k); } else { p.pitch = p.look.pitch = lerp(g.pitch, 1.25, turn); }
    const near = ss(0.35, 1.25, T); if (this.way === 1 && fc.t === EAR && T > 0.42) { fc.goal = 0; fc.rate = 22; if (fc.e < 0.15) Object.assign(fc, { t: FACE, t2: MOUTH, rate: 16 }); } if (this.way !== 1 || fc.t !== EAR) fc.goal = this.way === 2 && T < 0.5 ? 0 : 1; fc.mix = fc.t === EAR ? 0 : this.way === 1 ? ss(0.6, 0.9, T) : ss(0.3, 0.75, T); fc.gain = lerp(1.2, g.S ? 2.3 : 5, near); fc.size = lerp(1, 1.2, near); h1.gain = h2.gain = lerp(1.2, g.S ? 2.7 : 6, near); h1.x = lerp(-0.25, -0.21, near); h2.x = lerp(0.25, 0.21, near); h1.rot = 0.1 * near; h2.rot = -0.1 * near; h1.size = h2.size = lerp(1, 1.2, near); c.own.uLow = c.surf ? 0 : c.ceil.low + 0.35 * near; COMMON.uIn.value = 1 + near * 1.2;
    const L = G.beams?.claim('tight'); if (L) { const u = g.S ? V(-g.n.z, 0, g.n.x) : V(1, 0, 0); L.aim(COMMON.uTo.value.copy(a).addScaledVector(g.n, 0.62).addScaledVector(u, 0.62).add(V(0, g.S ? 0.34 : 0, g.S ? 0 : 0.3)), a, { angle: 0.75, color: 0xdfe6e2, power: 2.2, distance: 4, decay: 1.4, penumbra: 0.9 }).set(1, 14); }      // your own torch, thrown back by the wall: from the side, or nobody would see what it is
    fx.dread = 0.35 + 0.5 * near; fx.shake = (calm ? 0.08 : 0.28) * ss(0.2, 0.6, T) * (1 - ss(1.2, 1.5, T)); fx.glitch = calm ? 0 : 0.2 * ss(1.08, 1.3, T); fx.fade = ss(1.22, 1.48, T); if (Math.random() < dt * 24 && T < 1.2) this.shed(c, rnd(-0.3, 0.3), (g.S ? g.y : 0) + rnd(-0.2, 0.3), 1, 2); if (T > 0.55 && !this.mark.g2) { this.mark.g2 = true; this.snd('tight_in', { gain: 1, rate: 1.5 }); this.snd('tight_press', { gain: 1, rate: 0.7 }); p.kick(0.05, 0.03, -0.05); }
  }

  // ---------- every frame ----------
  update(dt, t, G) {
    super.update(dt, t, G); COMMON.uT.value = t; if (this.state !== 'grab') COMMON.uTo.value.setFromMatrixPosition(G.player.torch.matrixWorld); for (const a of [...this.acts]) if (this.age >= a[0]) { this.acts.splice(this.acts.indexOf(a), 1); a[1](); if (!this.active) return; }
    if (this.moveT < this.moveD) this.grow(dt); if (this.state !== 'grab') { this.seal(dt); this.creep(dt); if (!this.guest) this.stroll(dt); if (!this.guest && !this.facing && this.level) { this.stander(dt); if ((this.bulbT = (this.bulbT || 0) - dt) < 0) { this.bulbT = 1; this.bulbs(); } } }
    if (this.state === 'grab') this.grip(dt, t); else { if (this.level > 0 || this.state === 'hunt' || this.facing) this.breathe(dt); if (this.facing) this.faceStep(dt, t); else if (this.guest) this.visit(dt, t); else if (this.state === 'hunt') this.prowl(dt, t); else if (this.beside) this.along(dt, t); if (this.state !== 'grab' && !this.guest && this.state !== 'cameo') { this.duck(); if (!this.facing) this.mood(dt); } }
    for (const c of this.patches) if (!c.free) { for (const q of c.pr) if (q.drag) { q.y += q.drag * dt; if (!q.goal) q.drag = 0; } const any = this.feed(c, dt); if (c.going && any < 0.01) { c.going = false; this.drop(c); } }
    for (const c of Object.values(this.ceils)) if (c.m.visible) c.lamps.forEach((q, i) => c.own.uLm[i].set(q.l.x, q.l.z, q.l.k * 1, q.l.seed > 0.36 ? 2 : 1));
    if ((this.farT = (this.farT || 0) - dt) < 0) { this.farT = 0.3; const p = G.player.pos; for (const L of [this.ceilL, this.skins]) for (const c of L) { const q = c.r || P.room(c.room); if (c.any && ['kitchen', 'toilets', 'archive', 'server', 'boss', 'meeting'].includes(q.id)) c.m.visible = Math.hypot(Math.max(q.x0 - p.x, 0, p.x - q.x1), Math.max(q.z0 - p.z, 0, p.z - q.z1)) < 8; } }      // small rooms far off are not drawn
    this.dust(dt); this.pack();
    if (!this.guest) { const w = this.facing || this.state === 'hunt' || this.level > 1 ? this.air * (this.state === 'hunt' || this.facing ? 1 : 0.4) : 0, f = 78 - 3.2 * w * (G.settings.calm ? 0.4 : 1); if (Math.abs(G.camera.fov - f) > 0.02) { G.camera.fov = f; G.camera.updateProjectionMatrix(); this.fov = 1; } }     // the whole room comes a little nearer
  }
  // the building on its way to the next stage: slow, and one hears it
  grow(dt) { this.moveT = Math.min(this.moveD, this.moveT + dt); const k = ss(0, 1, this.moveT / this.moveD), n = Math.floor(this.moveT / this.moveD * 9), G = this.G, end = this.moveT >= this.moveD; this.mix(k); this.dress(n !== this.moveN || end); if (n !== this.moveN) { this.moveN = n; const p = G.player.pos; if (n % 2) this.snd(n % 4 === 1 ? 'tight_plaster' : 'tight_crack', { pos: V(p.x + rnd(-3, 3), 2, p.z + rnd(-3, 3)), gain: 0.7, rate: rnd(0.75, 1) }); if (!G.settings.calm) G.player.kick(rnd(-0.006, 0.006), 0, rnd(-0.006, 0.006)); for (let i = 0; i < 3; i++) this.flake(V(p.x + rnd(-1.5, 1.5), this.ceilAt(p.x, p.z) - 0.05, p.z + rnd(-1.5, 1.5)), 0.4); } G.audio.set?.('tight_wall', end ? 0 : 0.7 * Math.sin(Math.PI * this.moveT / this.moveD)); this.growing = !end; if (end) { this.world.lampsOld = 0; } }
  // the picture and the lamps go along with its breath
  mood(dt) {
    const G = this.G, fx = G.fx, h = this.state === 'hunt', D = this.D, a = this.air, A = G.audio; if (h || this.wasHunt) { const v = h ? 1 : 0; fx.dread = v * (0.18 + 0.2 * a + 0.5 * D); fx.breath = v * 0.45 * a; fx.shake = v && D > 0.65 && !G.settings.calm ? (D - 0.65) * 0.7 : 0; A.set?.('o_fear', v * clamp(D * 1.1)); if (!this.growing) A.set?.('tight_wall', v * (0.15 + 0.3 * a + 0.4 * D)); A.set?.('heart', v * clamp(0.1 + D * 0.8)); this.wasHunt = h; }
    const dim = 1 - (h ? 0.5 : [0, 0.1, 0.2, 0.28][this.level]) * a; for (const c of Object.values(this.ceils)) for (const q of c.lamps) { q.p ??= q.l.power; q.l.power = q.p * dim; }
  }
  // no room to stand: one goes down by oneself, and up again behind it
  duck() {
    const p = this.G.player; if (p.hidden || p.anim || p.frozen) return; const f = 0.22, h = Math.min(this.ceilAt(p.pos.x, p.pos.z), this.ceilAt(p.pos.x - Math.sin(p.yaw) * f, p.pos.z - Math.cos(p.yaw) * f)) - 0.02; const need = h < STANCE.crouch ? 'prone' : h < STANCE.stand ? 'crouch' : 'stand', rank = { stand: 0, crouch: 1, prone: 2 };
    if (rank[p.stance] < rank[need]) { if (!this.ducked) this.ducked = p.stance; p.stance = need; p.kick(0.035, 0, rnd(-0.015, 0.015)); this.snd('crawl', { gain: 0.35 }); } else if (this.ducked && rank[need] < rank[p.stance] && h > (need === 'stand' ? STANCE.stand + 0.08 : STANCE.crouch + 0.08)) { p.stance = rank[this.ducked] > rank[need] ? this.ducked : need; p.kick(-0.012, 0, 0.01); if (need === 'stand') this.ducked = null; }
  }
  reset() {
    const G = this.G, guest = this.guest || this.state === 'cameo'; super.reset(); G?.beams?.free?.('tight'); if (G && this.ducked) G.player.stance = this.ducked; for (const c of this.patches) this.drop(c); this.who = null; for (const s of this.skins) for (const q of s.list) { q.k = 0; delete q.free; } for (const c of Object.values(this.ceils)) { c.low = 0; for (const d of c.dips) { d.k = 0; delete d.free; } for (const q of c.lamps) if (q.p !== undefined) { q.l.power = q.p; q.p = undefined; } } for (const s of this.skins) for (const q of s.list) q.un = 0; if (this.lit) { for (const [l, [a, b]] of this.lit) { l.lost = a; l.weak = b; } this.lit = null; } this.dress(true); this.group.visible = false; for (const f of this.fl) { f.on = false; f.p.y = -5; } this.blank(); this.fp = []; COMMON.uIn.value = COMMON.uSt.value = 0;
    this.out = false; if (G) G.audio.set?.('tight_wall', 0); if (G && !guest) { for (const k of ['dread', 'breath', 'shake', 'glitch', 'fade']) G.fx[k] = 0; for (const k of ['tight_wall', 'o_fear', 'heart', 'breath', 'o_dread']) G.audio.set?.(k, 0); if (G.camera.fov !== 78) { G.camera.fov = 78; G.camera.updateProjectionMatrix(); } if (this.wasHunt) this.wasHunt = false; }
  }
  dispose() { for (const m of this.mats) m.dispose(); this.rows.dispose(); }
}
