// Being hunted. An animal nobody has a name for: as high as your chest, legs with one joint too many, both eyes in front, no voice at all. What you hear is its claws and its nose.
// It lives by scent and by movement. It walks along where you have walked, it goes round a desk island to be there before you, and then it stands in front of you.
//   Face it and go backwards, slowly: it only follows, and after a while it has seen enough. Turn your back on it, or run, and it comes; nothing on this floor is faster.
//   Even then: whoever stops and faces it in time sees it brake a hand's breadth away. The rule is learnt from that, not from a text.
// Its night: 1 claw marks at the foot of the doors, hair, wet tracks from the water cooler. 2 torn chairs, shredded paper, a nest of coats under your desk. 3 a kennel: paper to the ankles, trodden runs through it, door frames gnawed through.
// It shows itself near, and half: out from behind a desk island or a door frame (lurk), or folded flat under your desks with its joints over its back (crawl). Then it looks, for too long. The second time it gets up on its hind legs to see you better, the third time its head goes round like the hand of a clock. When it walks away its face stays on you.
// The last corridor turns the rule round: it wants your back. Three times: walk away from it, walk on with its face beside yours, and stand still at a shut door, on which its shadow gets up behind you.
// For the story: ownsLamps is true while it hunts as the main fear (it has put most of them out); states 'quiet' | 'hunt' | 'face' | 'grab' | 'cameo'. Reads: act.kind (what it is doing), m (its temper 0..1, at 1 it comes), rounds (meetings left in this hunt).
// The body is baked by tools/office/hound-body.mjs, what it does to the office is in hound-floor.js.
import * as THREE from 'three';
import { Fear } from './base.js';
import * as P from '../plan.js';
import { Floor, heap, pictures, paperShapes } from './hound-floor.js';
const { clamp, lerp, ss } = P, PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), rnd = (a, b) => a + Math.random() * (b - a), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), pick = a => a[Math.floor(Math.random() * a.length)];
const X = V(1, 0, 0);

export const INFO = {
  id: 'hound', label: 'being hunted', rule: 'Never run. Keep your face to it and back away.', face: 'Turn your back on it, and walk.',
  caught: { head: 'Brought back', text: 'It carried you through the whole office, and it was careful with its teeth.' },
  faced: 'It was at your heels to the last door. All it ever did was follow what ran.',
  hints: { stage1: 'Something has been scratching at the doors, low down.', stage2: 'It follows where you have walked. It looks up when you hurry.', stage3: 'It knows every way round. Do not show it your back.' },
};

// ---------- the coat ----------
// One picture of the hide for skin and hair alike: ash, with a dark saddle, paler legs, a brindle that runs down the ribs, and old bald places where it has lain
const COAT = `
float hH(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float hN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hH(i),hH(i+vec3(1,0,0)),f.x),mix(hH(i+vec3(0,1,0)),hH(i+vec3(1,1,0)),f.x),f.y),mix(mix(hH(i+vec3(0,0,1)),hH(i+vec3(1,0,1)),f.x),mix(hH(i+vec3(0,1,1)),hH(i+vec3(1,1,1)),f.x),f.y),f.z); }
float bald(vec3 p){ return smoothstep(.60,.74, hN(p*7.+3.)*.65+hN(p*19.)*.35); }
vec3 coat(vec3 p){ float n = hN(p*4.), m = hN(p*13.+5.); vec3 c = mix(vec3(.105,.102,.100), vec3(.215,.208,.196), n*.55+m*.45);
  c = mix(c, vec3(.040,.039,.040), smoothstep(1.02,1.16,p.y+.06*(m-.5))*smoothstep(.75,.45,p.z)*.75);                                       // saddle
  c = mix(c, vec3(.045,.043,.042), smoothstep(.55,.75, hN(vec3(p.x*6.,p.y*5.,(p.z+.45*p.y)*30.)))*.45*smoothstep(.75,.9,p.y));               // brindle
  c = mix(c, vec3(.27,.258,.236), smoothstep(.70,.35,p.y)*.5); c = mix(c, vec3(.30,.29,.27), smoothstep(.98,1.12,p.z)*.45); return mix(c, vec3(.05,.042,.034), smoothstep(.16,.0,p.y)*.6)*.40; }`;
const uni = v => ({ value: v });
function hideMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide }); m.name = 'hound hide';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 info; attribute vec3 flow; attribute float ao; uniform float uBr, uFlare, uFar; varying vec3 vR, vRn, vF, vLk; varying vec4 vI; varying float vAo; varying mat3 vSM;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvSM = mat3(modelViewMatrix)*mat3(skinMatrix); vLk = normalize(vSM*flow);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vR = position; vRn = normal; vF = flow; vI = info; vAo = ao; { float cage = smoothstep(-.30,-.10,position.z)*smoothstep(.36,.20,position.z)*smoothstep(.78,.90,position.y)*smoothstep(.02,.07,abs(position.x)); transformed += normal*cage*uBr*.012; if(info.z < .1) transformed += normal*info.w*uFlare*.0042; if(abs(info.z*6.375-3.) < .4) transformed += normal*.013*uFar; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uShine, uLid, uWet, uFar; varying vec3 vR, vRn, vF, vLk; varying vec4 vI; varying float vAo; varying mat3 vSM; vec3 hSl; float hRo, hSp; vec3 hGlow; ${COAT}
// short hair lying flat: noise drawn out along the way it grows
float lay(vec3 p, vec3 f, vec3 s){ return hN(vec3(dot(p,s)*260., dot(p,f)*34., dot(p,vRn)*60.+hN(p*30.)*3.))*.65+hN(vec3(dot(p,s)*520.+9., dot(p,f)*60., 3.))*.35; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float kind = floor(vI.z*6.375+.5); vec3 n = normalize(vRn), f = normalize(vF), s = normalize(cross(f, n)); float fine = hN(vR*220.), mid = hN(vR*60.); hSl = vec3(0.); hGlow = vec3(0.); hSp = 1.; vec3 c;
  if(kind < .5){ float bare = clamp(max(vI.y, bald(vR)*smoothstep(.55,.95,vR.y)*step(vR.z,.62)*.85), 0., 1.), a = lay(vR, f, s), b = lay(vR+s*.0016, f, s);
    vec3 skin = mix(vec3(.115,.088,.080), vec3(.190,.142,.126), mid*.6+fine*.4); skin = mix(skin, vec3(.020,.018,.018), max(smoothstep(.36,.40,(vR.z-.79)*.967-(vR.y-1.21)*.253), vI.y*.75)); skin *= .75+.5*hN(vR*vec3(300.,300.,90.));
    c = mix(coat(vR)*mix(mix(.35,1.35,a), .72, .8*smoothstep(.55,1.9,vViewPosition.z)), skin, bare); hSl = s*(b-a)*2.6*(1.-bare)+bare*(vec3(fine,mid,hN(vR*221.+7.))-.5)*.5; hRo = mix(.78, mix(.46,.17,uWet*vI.y), bare); hSp = mix(.35, 1.+1.4*smoothstep(.62,.95,vR.z), max(vI.y, .55*bare*smoothstep(.62,.8,vR.z))); }
  else if(kind < 1.5){ c = mix(vec3(.030,.025,.021), vec3(.085,.070,.052), smoothstep(.3,.8,hN(vR*vec3(90.,90.,20.)))); hRo = .42; }
  else if(kind < 2.5){ c = mix(vec3(.25,.20,.12), vec3(.46,.41,.30), fine*.4+.6*mid); hRo = .35; }
  else if(kind < 3.5){ // the eye: nearly black, wet; the ring round the pupil is only just there. In a beam the back of it throws the light straight home
    float t = vI.w, st = hN(vec3(vR.xy*900., 1.)); c = mix(vec3(.004), mix(vec3(.050,.036,.018), vec3(.018,.012,.007), smoothstep(.36,.52,t)), smoothstep(.23,.27,t)); c = mix(c, vec3(.05,.038,.034), smoothstep(.50,.62,t)); hRo = .06;
    vec3 v = normalize(vViewPosition); float home = pow(clamp(dot(vLk, v), 0., 1.), 2.); hGlow = vec3(.86,1.,.80)*uShine*home*smoothstep(.34+.6*uFar,.20+.5*uFar,t)*(.75+.5*st); float up = dot(n, normalize(vec3(0.,.967,.253))); float lid = step(1.-2.05*uLid, up); c = mix(c, vec3(.045,.036,.034), lid); hRo = mix(hRo, .6, lid); hGlow *= 1.-lid; }
  else if(kind < 4.5){ c = mix(vec3(.050,.020,.020), vec3(.105,.045,.040), mid); hRo = .22; hSl = (vec3(fine,mid,fine)-.5)*.5; }
  else { float vein = smoothstep(.06,.0,abs(hN(vR*vec3(38.,38.,38.)+2.)-.5)); c = mix(vec3(.105,.078,.070), vec3(.175,.130,.115), mid); c = mix(c, vec3(.060,.035,.034), vein*.6); c = mix(c, coat(vR)*.8, .45*smoothstep(.35,.7,hN(vR*90.))); hRo = .8; hSl = (vec3(fine,mid,hN(vR*200.+5.))-.5)*.8; hSp = .4; }
  diffuseColor.rgb = c*mix(.30,1.,vAo); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hRo;').replace('#include <normal_fragment_maps>', 'normal = normalize(normal+vSM*hSl*.6*faceDirection);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += hGlow;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ float o = mix(.25,1.,vAo); reflectedLight.directDiffuse *= o; reflectedLight.directSpecular *= o*hSp; reflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= vAo*vAo*hSp; }`);
  };
  // uFar: from afar an eye would be less than a pixel. What it throws back flares, on a cheap lens
  m.customProgramCacheKey = () => 'hound-hide'; return m;
}
// Every hair is one thin triangle, rooted in the skin and lying the way the coat grows. uBris: how far those on neck and back stand up. Drawn in random order, so that far off a part of them is enough, each a little wider (uFat)
function hairMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, side: THREE.DoubleSide }); m.name = 'hound hair';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 hair; attribute vec3 flow; attribute float ao; uniform float uBris, uFat, uT, uBr; varying vec4 vH; varying vec3 vR;')          // hair: across (-1, 0, 1), up (0, 1), length in 5 cm, chance
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec3 n = normalize(normal), f = normalize(flow), s = cross(f, n); float mane = smoothstep(.06,.01,abs(position.x))*smoothstep(.55,.9,n.y)*smoothstep(-.58,-.45,position.z), r = hair.w, r2 = fract(r*17.31), L = hair.z*.05*(.6+.7*r2)*(1.+.9*mane*uBris);
  float cage = smoothstep(-.30,-.10,position.z)*smoothstep(.36,.20,position.z)*smoothstep(.78,.90,position.y)*smoothstep(.02,.07,abs(position.x)); transformed += n*cage*uBr*.012;
  float up = mix(.16+.34*r2*r2, 1.25+.3*(r2-.5), mane*uBris*.92); vec3 d = normalize(f*cos(up)+n*sin(up)+s*(r-.5)*.55);
  transformed += d*L*hair.y+s*hair.x*(.0011+.0011*r2)*uFat*(1.-hair.y)+n*.0006-f*hair.y*hair.y*L*.0; vH = vec4(hair.y, r, r2, ao*(1.-.8*mane*uBris)); vR = position; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vH; varying vec3 vR; ${COAT}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ if(bald(vR)*smoothstep(.55,.95,vR.y)*step(vR.z,.62) > .35+.6*vH.y) discard; float away = smoothstep(.55,1.9,vViewPosition.z);      // from a few metres on a hair is thinner than a pixel: there they all go towards the mean, or the coat boils like static\n vec3 c = coat(vR)*mix(mix(.45,1.55,vH.x)*(.65+.8*vH.z), .82, away*.85); c = mix(c, vec3(.20,.195,.185), step(.86,vH.y)*.4*vH.x*(1.-.95*away)); diffuseColor.rgb = c*mix(.35,1.,vH.w); }')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float o = mix(.35,1.,vH.w)*mix(mix(.55,1.,vH.x), .7, smoothstep(.55,1.9,vViewPosition.z)); reflectedLight.directDiffuse *= o; reflectedLight.indirectDiffuse *= o; reflectedLight.directSpecular *= .35*o; reflectedLight.indirectSpecular *= .3*o; }');
  };
  m.customProgramCacheKey = () => 'hound-hair'; return m;
}

// ---------- geometry ----------
const HAIRS = 34000; let kept = null;                  // worked out once for the whole page
export function shapes(buf) {
  const l = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, l))), o = 4 + l, get = (T, k) => new T(buf, o + meta[k][0], meta[k][1]);
  const p16 = get(Uint16Array, 'pos'), nor = get(Int8Array, 'nor'), info = get(Uint8Array, 'info'), si = get(Uint8Array, 'si'), sw = get(Uint8Array, 'sw'), idx = get(Uint16Array, 'idx'), n = p16.length / 3, pos = new Float32Array(n * 3), N3 = new Int8Array(n * 4), flow = new Int8Array(n * 4), ao = new Uint8Array(n * 4);
  const F = meta.bones.map(b => b[4]);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) { pos[i * 3 + c] = p16[i * 3 + c] / 65535 * meta.R + meta.lo[c]; N3[i * 4 + c] = nor[i * 4 + c]; } ao[i * 4] = nor[i * 4 + 3] * 2;
    // the way the hair grows here: down each limb, back along the body
    const nx = nor[i * 4] / 127, ny = nor[i * 4 + 1] / 127, nz = nor[i * 4 + 2] / 127; let x = 0, y = 0, z = 0; for (let k = 0; k < 4; k++) { const w = sw[i * 4 + k] / 255; if (!w) break; const f = F[si[i * 4 + k]]; x += f[0] * w; y += f[1] * w; z += f[2] * w; }
    if (info[i * 4 + 2] === 120) { const s = pos[i * 3] > 0 ? 0.16 : -0.16; x = s; y = meta.head.D[1]; z = meta.head.D[2]; } else { const d = x * nx + y * ny + z * nz; x -= nx * d; y -= ny * d; z -= nz * d; } const q = 127 / (Math.hypot(x, y, z) || 1); flow[i * 4] = x * q; flow[i * 4 + 1] = y * q; flow[i * 4 + 2] = z * q;
  }
  const B = (a, k, norm) => new THREE.BufferAttribute(a, k, norm), g = new THREE.BufferGeometry(); g.setAttribute('position', B(pos, 3)); g.setAttribute('normal', B(N3, 4, true)); g.setAttribute('flow', B(flow, 4, true)); g.setAttribute('info', B(info, 4, true)); g.setAttribute('ao', B(ao, 4, true)); g.setAttribute('skinIndex', B(si, 4)); g.setAttribute('skinWeight', B(sw, 4, true)); g.setIndex(B(idx, 1));
  // hair: thick where there is much skin and much hair on it
  const T = idx.length / 3, sum = new Float32Array(T), R = P.rng(4711); let A = 0; for (let t = 0; t < T; t++) { const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], f = (info[a * 4] + info[b * 4] + info[c * 4]) / 765; if (f > 0.03 && info[a * 4 + 2] === 0) { const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2], vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2]; A += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * (0.35 + f * 1.3) * (f < 0.25 ? 1.8 : 1); } sum[t] = A; }
  const H = HAIRS, hp = new Float32Array(H * 9), hn = new Int8Array(H * 12), hf = new Int8Array(H * 12), hh = new Float32Array(H * 12), ha = new Uint8Array(H * 12), hi = new Uint8Array(H * 12), hw = new Uint8Array(H * 12);
  for (let h = 0; h < H; h++) { const want = R() * A; let lo = 0, hi2 = T - 1; while (lo < hi2) { const m = (lo + hi2) >> 1; if (sum[m] < want) lo = m + 1; else hi2 = m; } let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const a = idx[lo * 3], b = idx[lo * 3 + 1], c = idx[lo * 3 + 2], w = 1 - u - v, near = w > u && w > v ? a : u > v ? b : c, r = R(), L = (info[a * 4] * w + info[b * 4] * u + info[c * 4] * v) / 255;
    for (let k = 0; k < 3; k++) { const i = h * 3 + k; for (let j = 0; j < 3; j++) { hp[i * 3 + j] = pos[a * 3 + j] * w + pos[b * 3 + j] * u + pos[c * 3 + j] * v; hn[i * 4 + j] = N3[a * 4 + j] * w + N3[b * 4 + j] * u + N3[c * 4 + j] * v; hf[i * 4 + j] = flow[a * 4 + j] * w + flow[b * 4 + j] * u + flow[c * 4 + j] * v; } for (let j = 0; j < 4; j++) { hi[i * 4 + j] = si[near * 4 + j]; hw[i * 4 + j] = sw[near * 4 + j]; } ha[i * 4] = ao[near * 4]; hh[i * 4] = k - 1; hh[i * 4 + 1] = k === 1 ? 1 : 0; hh[i * 4 + 2] = L; hh[i * 4 + 3] = r; } }
  const e = new THREE.BufferGeometry(); e.setAttribute('position', B(hp, 3)); e.setAttribute('normal', B(hn, 4, true)); e.setAttribute('flow', B(hf, 4, true)); e.setAttribute('hair', B(hh, 4)); e.setAttribute('ao', B(ha, 4, true)); e.setAttribute('skinIndex', B(hi, 4)); e.setAttribute('skinWeight', B(hw, 4, true));
  g.boundingSphere = e.boundingSphere = new THREE.Sphere(V(0, 0.8, 0), 3); return { meta, hide: g, hair: e };
}

// ---------- the body ----------
// Two points on the floor carry it: F under the shoulders, R under the hips. F goes, R is drawn along behind, as a long animal turns. Both stay clear of furniture by themselves.
// Feet are planted in the world and stay where they are until it is their turn. All bones are set in world space.
const FZ = 0.30, RZ = -0.42, WB = FZ - RZ, YC = 1.105, YP = 1.06, LEGS = ['HL', 'FL', 'HR', 'FR'], CH = { F: ['uarm', 'farm', 'cann', 'past', 'toes'], H: ['thigh', 'shin', 'met', 'hpast', 'htoes'] };
const GAIT = { walk: [0, 0.24, 0.5, 0.74], trot: [0, 0.5, 0.5, 0], run: [0, 0.46, 0.12, 0.58] };
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = Q(), _q2 = Q(), _eu = new THREE.Euler(), ONE = V(1, 1, 1), turn = (x, y, z, q = Q()) => q.setFromEuler(_eu.set(x, y, z, 'YXZ'));
const basis = (d, s, m) => { _c.copy(s).addScaledVector(d, -s.dot(d)).normalize(); _d.crossVectors(d, _c); return m.makeBasis(d, _c, _d); };
export class Body {
  constructor(buf) {
    const S = this.S = kept ||= shapes(buf); this.U = { uBr: uni(0), uFlare: uni(0), uShine: uni(0), uLid: uni(0), uWet: uni(1), uBris: uni(0), uFat: uni(1), uT: uni(0), uFar: uni(0) };
    this.names = S.meta.bones.map(b => b[0]); this.B = {}; const list = [], inv = []; for (const [n, , p, e] of S.meta.bones) { const b = new THREE.Bone(); b.name = n; b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; const at = V(...p); this.B[n] = { b, at, end: V(...e), p: at.clone(), q: Q(), d: V(...e).sub(at).normalize() }; list.push(b); inv.push(new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2])); }
    this.group = new THREE.Group(); this.group.name = 'hound'; const sk = this.skel = new THREE.Skeleton(list, inv); this.mats = [hideMaterial(this.U), hairMaterial(this.U)]; this.hide = new THREE.SkinnedMesh(S.hide, this.mats[0]); this.hair = new THREE.SkinnedMesh(S.hair, this.mats[1]);
    for (const m of [this.hide, this.hair]) { m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); } this.hide.castShadow = true; const n = S.hide.index.count; this.hide.onBeforeShadow = (r, o, c, sc) => { if (sc.isOrthographicCamera) o.geometry.setDrawRange(0, 0); }; this.hide.onAfterShadow = (r, o) => o.geometry.setDrawRange(0, n);     // none by the moon: its shadows are drawn once and kept
    this.leg = {}; for (const l of LEGS) { const s = l[1], c = CH[l[0]].map(k => this.B[k + s]), root = c[0].at, L = V().subVectors(c[4].at, root), u = L.clone().normalize(), w = V(0, 0, 1).addScaledVector(u, -u.z).normalize(), len = [], ang = []; for (let i = 0; i < 4; i++) { const v = V().subVectors(c[i + 1].at, c[i].at); len.push(v.length()); ang.push(Math.atan2(v.dot(w), v.dot(u))); } this.leg[l] = { l, s: s === 'L' ? 1 : -1, fore: l[0] === 'F', c, len, ang, sum: len.reduce((a, b) => a + b), foot: { p: V(), from: V(), to: V(), u: 1, dur: 0.3, lift: 0.1, y: 0, tip: 0, yaw: 0, yaw0: 0, h: V() } }; }
    this.F = { x: 0, y: 0, z: 0 }; this.R = { x: 0, y: 0, z: 0 }; this.vx = this.vz = 0; this.speed = 0; this.phase = 0; this.t = Math.random() * 50; this.yaw = 0; this.bend = 0; this.step = null; this.off = [...GAIT.walk]; this.nose = V(); this.headAt = V(); this.earT = [0, 0]; this.ear = [0, 0]; this.nextEar = 1; this.lid = 0; this.nextLid = 3; this.sn = 0; this.tail = [0, 0, 0, 0]; this.lastYaw = 0; this.panting = 0;
    // what the body should be doing (w) and is doing (c). low: how far shoulders / hips sink; nose: how high it carries its nose; dip: how steeply the head points down; hy, hr: head turned, tilted; bris: hackles; ears -1 flat .. 1 up; reach 0..1: how far the neck is stretched; side: leans; sway: how far the head swings from side to side; wide: stands with its legs apart, the shoulder blades up above the head; sniff: how busy the nose is
    // up 0..1: stands on its hind legs, forepaws hanging; low 0..1: folded together to go under a desk, the joints stand up over its back; twist: the head rolls round, in radians, as far as you like
    this.w = { lowF: 0.10, lowR: 0.06, nose: 0.92, dip: 0.35, hy: 0, hr: 0, bris: 0, ears: 0, jaw: 0, reach: 0.9, side: 0, sway: 0, wide: 0, sniff: 0.2, crouch: 0, up: 0, low: 0, twist: 0, rate: 4 }; this.c = { ...this.w }; this.h = 1.2;
  }
  want(o) { Object.assign(this.w, o); }
  home(L, out) { const a = L.fore ? this.F : this.R, y = L.fore ? this.yaw + this.bend * 0.5 : this.yaw - this.bend * 0.5, sy = Math.sin(y), cy = Math.cos(y), lx = L.s * (L.fore ? 0.122 : 0.114) * (1 + 0.35 * this.c.crouch + (L.fore ? 1.0 : 0.6) * this.c.wide + 1.25 * this.c.low + (L.fore ? 0 : 0.5) * this.c.up), lz = (L.fore ? 0.12 : -0.05) * this.c.low + (L.fore ? 0 : 0.10) * this.c.up + (L.fore ? -0.02 + 0.05 * this.c.crouch : 0.0 - 0.07 * this.c.crouch); return out.set(a.x + cy * lx + sy * lz, 0, a.z - sy * lx + cy * lz); }
  // put it somewhere, standing
  land(x, z, yaw) { this.F.x = x; this.F.z = z; this.R.x = x - Math.sin(yaw) * WB; this.R.z = z - Math.cos(yaw) * WB; this.yaw = this.lastYaw = yaw; this.speed = this.vx = this.vz = 0; this.bend = 0; for (const l of LEGS) { const f = this.leg[l].foot; this.home(this.leg[l], f.p); f.p.x += rnd(-0.03, 0.03); f.p.z += rnd(-0.05, 0.05); f.from.copy(f.p); f.to.copy(f.p); f.u = 1; f.yaw = f.yaw0 = yaw; f.y = f.tip = 0; } Object.assign(this.c, this.w); }
  shift(dx, dz) { for (const q of [this.F, this.R]) { q.x += dx; q.z += dz; } for (const l of LEGS) { const f = this.leg[l].foot; for (const v of [f.p, f.from, f.to]) { v.x += dx; v.z += dz; } } }
  // go towards a direction (yaw), at a speed. It cannot go sideways: shoulders first, hips after
  go(dir, speed, dt, W) {
    const acc = speed > this.speed ? (speed > 4 ? 13 : 3.2) : 15, off = wrap(dir - this.yaw), k = Math.abs(off) > 1.1 ? 0.55 : 1; this.speed += clamp(speed * k - this.speed, -acc * dt, acc * dt); const a = this.yaw + clamp(off, -1.25, 1.25), d = this.speed * dt; this.F.x += Math.sin(a) * d; this.F.z += Math.cos(a) * d; this.drag(W, this.speed > 4 ? 0.17 : 0.2); this.bend = damp(this.bend, clamp(off, -0.8, 0.8) * 0.75, 6, dt);
  }
  face(yaw, dt, W, rate = 1.9) { const off = wrap(yaw - this.yaw), s = clamp(off * 2.6, -rate, rate) * dt; this.speed = damp(this.speed, 0, 9, dt); const a = this.yaw + s, h = 0.35; const mx = lerp(this.R.x, this.F.x, h), mz = lerp(this.R.z, this.F.z, h); this.F.x = mx + Math.sin(a) * WB * (1 - h) + Math.sin(this.yaw) * this.speed * dt; this.F.z = mz + Math.cos(a) * WB * (1 - h) + Math.cos(this.yaw) * this.speed * dt; this.R.x = mx - Math.sin(a) * WB * h; this.R.z = mz - Math.cos(a) * WB * h; this.drag(W, 0.19); this.bend = damp(this.bend, clamp(off, -0.7, 0.7) * 0.5, 5, dt); }
  back(speed, dt, W) { this.speed = damp(this.speed, 0, 9, dt); const sx = Math.sin(this.yaw) * speed * dt, sz = Math.cos(this.yaw) * speed * dt; this.R.x -= sx; this.R.z -= sz; this.F.x -= sx; this.F.z -= sz; W?.move(this.R, 0, 0, 0.2, this.h); let dx = this.F.x - this.R.x, dz = this.F.z - this.R.z, l = Math.hypot(dx, dz) || 1; this.F.x = this.R.x + dx / l * WB; this.F.z = this.R.z + dz / l * WB; W?.move(this.F, 0, 0, 0.19, this.h); this.yaw = Math.atan2(this.F.x - this.R.x, this.F.z - this.R.z); this.bend = damp(this.bend, 0, 5, dt); }
  drag(W, r) { const F = this.F, R = this.R; W?.move(F, 0, 0, r, this.h); for (let i = 0; i < 2; i++) { const dx = F.x - R.x, dz = F.z - R.z, l = Math.hypot(dx, dz) || 1; R.x = F.x - dx / l * WB; R.z = F.z - dz / l * WB; W?.move(R, 0, 0, r * 0.9, this.h); } this.yaw = Math.atan2(F.x - R.x, F.z - R.z); }

  update(dt, look) {
    this.t += dt; const { c, w, F, R, U } = this, t = this.t, k = 1 - Math.exp(-w.rate * dt); for (const n in c) if (n !== 'rate') c[n] += (w[n] - c[n]) * k;
    const lx = this.lx ?? F.x, lz = this.lz ?? F.z; this.lx = F.x; this.lz = F.z; const vx = (F.x - lx) / Math.max(dt, 1e-4), vz = (F.z - lz) / Math.max(dt, 1e-4), jump = Math.hypot(vx, vz) > 25; this.vx = jump ? 0 : damp(this.vx, vx, 14, dt); this.vz = jump ? 0 : damp(this.vz, vz, 14, dt);
    const v = Math.hypot(this.vx, this.vz), run = ss(3.6, 5, v), trot = ss(1.9, 2.5, v) * (1 - run), S = lerp(lerp(0.60 + 0.44 * v, 1.0 + 0.30 * v, trot), 2.5 + 0.13 * v, run), duty = lerp(lerp(0.66, 0.5, trot), 0.36, run), T = S / Math.max(v, 0.25); this.run = run;
    const tab = run > 0.5 ? GAIT.run : trot > 0.5 ? GAIT.trot : GAIT.walk; for (let i = 0; i < 4; i++) this.off[i] += clamp(wrap((tab[i] - this.off[i]) * 2 * PI) / (2 * PI), -1.6 * dt, 1.6 * dt);
    if (v > 0.12) this.phase += dt / T; let up = 0; for (const l of LEGS) if (this.leg[l].foot.u < 1) up++;
    LEGS.forEach((l, i) => { const L = this.leg[l], f = L.foot, p = ((this.phase + this.off[i]) % 1 + 1) % 1, h = this.home(L, f.h), out = Math.hypot(f.p.x - h.x, f.p.z - h.z), y = L.fore ? this.yaw + this.bend * 0.5 : this.yaw - this.bend * 0.5;
      if (f.u >= 1) { const due = v > 0.12 && p >= duty && p < duty + 0.25 && out > 0.05, far = out > 0.5 + 0.25 * run || v <= 0.45 && (out > 0.16 || Math.abs(wrap(f.yaw - y)) > 0.45) && up < (out > 0.3 ? 2 : 1); if (due || far) { f.u = 0; f.from.copy(f.p); f.yaw0 = f.yaw; f.dur = v > 0.3 ? clamp((1 - duty) * T, 0.13, 0.42) : rnd(0.26, 0.36); f.lift = lerp(lerp(0.07 + 0.03 * v, 0.15, trot), L.fore ? 0.30 : 0.24, run) * (L.fore ? 1.15 : 0.9); up++; if (run > 0.5) this.dig?.(L); } }
      if (f.u < 1) { f.u = Math.min(1, f.u + dt / f.dur); const left = (1 - f.u) * f.dur + duty * T * (v > 0.3 ? 0.5 : 0); f.to.set(h.x + this.vx * left, 0, h.z + this.vz * left); const e = f.u * f.u * (3 - 2 * f.u); f.p.lerpVectors(f.from, f.to, e); f.y = f.lift * Math.sin(PI * Math.pow(f.u, 0.8)); f.tip = Math.sin(PI * Math.min(1, f.u * 1.25)) * (1 - f.u * 0.5) * (0.9 + 0.5 * run); f.yaw = f.yaw0 + wrap(y - f.yaw0) * e; if (f.u >= 1) { f.y = f.tip = 0; f.p.y = 0; this.step?.(L, v); } } });
    // breath: slow when it stands, hard after a run
    this.panting = damp(this.panting, clamp(v / 6), v > 3 ? 1.5 : 0.25, dt); this.brp = (this.brp || 0) + dt * lerp(1.7, 9, this.panting); const br = Math.sin(this.brp); U.uBr.value = br * lerp(0.7, 1.4, this.panting); U.uT.value = t;
    // the nose works in short bursts
    this.sn += dt * lerp(1.2, 5.5, c.sniff) * 2 * PI; U.uFlare.value = lerp(0.35 + 0.35 * br, Math.pow(0.5 + 0.5 * Math.sin(this.sn), 2) * 1.5, clamp(c.sniff * 1.4)); U.uBris.value = c.bris;
    if ((this.nextLid -= dt) < 0) { this.nextLid = rnd(2.5, 8); this.lid = 1; } this.lid = Math.max(0, this.lid - dt * 5.5); U.uLid.value = Math.sin(PI * this.lid) + 0.10;
    const ph = this.phase * 2 * PI, amp = clamp(v / 1.4), bob = (-0.012 * amp * Math.cos(ph * 2) * (1 - run)) + 0.05 * run * Math.sin(ph + 0.6), fl = run * 0.34 * Math.sin(ph + 1.9);
    const Z = c.low, UP = ss(0, 1, c.up), yF = YC - c.lowF - (0.66 - c.lowF) * Z + bob * (1 - Z) + 0.05 * run * Math.sin(ph) - 0.03 * run + 0.004 * br, yR = YP - c.lowR - (0.60 - c.lowR) * Z + 0.05 * UP + bob * 0.8 * (1 - Z) - 0.05 * run * Math.sin(ph) - 0.06 * run + 0.002 * br, pitch = Math.atan2((YP - yR) * -1 + (YC - yF), WB), sway = 0.018 * amp * Math.sin(ph) + 0.010 * Math.sin(t * 0.47) * (1 - amp) + c.side + 0.05 * c.sway * Math.sin(t * 1.05 - 0.7);
    const qC = turn(pitch * (1 - UP) - fl * 0.55 - 1.18 * UP + 0.02 * br * UP, this.yaw + this.bend * 0.5, sway, this._qC ||= Q()), qP = turn(pitch * (1 - UP) + fl - 0.98 * UP, this.yaw - this.bend * 0.5, -sway * 0.8 + 0.03 * amp * Math.sin(ph + 0.5), this._qP ||= Q()), aC = (this._aC ||= V()).set(F.x + Math.cos(this.yaw) * sway * 0.6, yF, F.z - Math.sin(this.yaw) * sway * 0.6), aP = (this._aP ||= V()).set(R.x, yR, R.z); if (UP > 0) { const a = 1.06 * UP, y = this.yaw, k = ss(0, 0.12, UP), l = WB * Math.cos(a); aP.x += Math.sin(y) * 0.10 * UP; aP.z += Math.cos(y) * 0.10 * UP; aC.lerp(_a.set(aP.x + Math.sin(y) * l + Math.cos(y) * sway, yR + WB * Math.sin(a) + 0.03, aP.z + Math.cos(y) * l - Math.sin(y) * sway), k); }
    const C = (at, out) => out.set(at.x, at.y - YC, at.z - FZ).applyQuaternion(qC).add(aC), H = (at, out) => out.set(at.x, at.y - YP, at.z - RZ).applyQuaternion(qP).add(aP), N = this.B, chest = N.chest, pel = N.pelvis, sp = N.spine;
    chest.q.copy(qC); C(chest.at, chest.p); pel.q.copy(qP); H(pel.at, pel.p); C(sp.at, _a); H(sp.at, _b); sp.p.addVectors(_a, _b).multiplyScalar(0.5); sp.q.copy(qC).slerp(qP, 0.5);
    this.neck(dt, qC, C, look); this.tailTo(dt, H, qP, v);
    for (const l of LEGS) this.legTo(this.leg[l], L => (L.fore ? C : H), L => (L.fore ? qC : qP));
    const g = c.wide; for (const n of this.names) { const b = N[n], k = n === 'chest' ? _e.set(1 + 0.42 * g, 1, 1) : n.startsWith('scap') ? _e.set(1 + 0.3 * g, 1 + 0.35 * g, 1) : ONE; b.b.matrixWorld.compose(b.p, b.q, k); } this.skel.update();
  }
  // neck and head: the nose is wanted at a height, the head at a slope and a turn; the neck does what is needed for it
  neck(dt, qC, C, look) {
    const { c, B: N } = this, t = this.t; let hy = c.hy, dip = c.dip; if (look) { const e = this.headAt; const a = Math.atan2(look.x - e.x, look.z - e.z), d = Math.hypot(look.x - e.x, look.z - e.z); { const far = look.far || 1.35; let u = wrap(a - this.yaw - this.bend * 0.5); if (far > 1.4 && Math.abs(u) > 2 && u * (this.hy || 0) < 0) u -= 2 * PI * Math.sign(u); hy = clamp(u, -far, far); } dip = clamp(Math.atan2(e.y - look.y, d), -0.6, 1.0) * (look.k ?? 1) + dip * (1 - (look.k ?? 1)); }
    this.hy = damp(this.hy ?? hy, hy, look?.far > 1.4 ? 2.6 : 5, dt); this.dip = damp(this.dip ?? dip, dip, 5, dt); hy = this.hy + 0.34 * c.sway * Math.sin(t * 1.05) + 0.02 * Math.sin(t * 0.9) + 0.012 * Math.sin(t * 2.3); dip = this.dip + 0.014 * Math.sin(t * 1.3) + c.sniff * 0.05 * Math.sin(this.sn * 0.5);
    const n1 = N.neck1, n2 = N.neck2, h = N.head, base = this.yaw + this.bend * 0.5; C(n1.at, n1.p); const HL = 0.434, NL = 0.405 * lerp(0.75, 1, c.reach), yb = c.nose + HL * Math.sin(dip) + 0.01 * Math.sin(t * 0.7), s = clamp((yb - n1.p.y) / NL, -0.97, 0.97), el = Math.asin(s), arch = 0.18 + 0.35 * (1 - c.reach) + 0.25 * clamp(-s);
    // rest slopes of the two neck bones and the skull (up is negative about x)
    const r1 = Math.atan2(n2.at.y - n1.at.y, n2.at.z - n1.at.z), r2 = Math.atan2(h.at.y - n2.at.y, h.at.z - n2.at.z), r3 = 0.2559; turn(r1 - (el + arch), base + hy * 0.33, 0, n1.q); n2.p.copy(n2.at).sub(n1.at).applyQuaternion(n1.q).add(n1.p); turn(r2 - (el - arch), base + hy * 0.66, c.hr * 0.4 + c.twist * 0.45, n2.q); h.p.copy(h.at).sub(n2.at).applyQuaternion(n2.q).add(n2.p); turn(dip - r3, base + hy, c.hr + c.twist + 0.02 * Math.sin(t * 0.6), h.q);
    const set = (n, par, q) => { const b = N[n], a = N[par]; b.p.copy(b.at).sub(a.at).applyQuaternion(a.q).add(a.p); b.q.copy(a.q).multiply(q); return b; }; set('jaw', 'head', turn(c.jaw + 0.012 * this.panting * Math.sin(this.brp), 0, 0, _q));
    // ears: each for itself, and they flick
    if ((this.nextEar -= dt) < 0) { this.nextEar = rnd(0.7, 3.8); this.earT[Math.random() < 0.5 ? 0 : 1] = rnd(-0.5, 0.45); } for (const i of [0, 1]) { this.earT[i] *= Math.exp(-2.2 * dt); const l = this.ear[i]; this.ear[i] = damp(l, c.ears + this.earT[i], 16, dt); const s2 = i ? 'R' : 'L', m = i ? -1 : 1, e = this.ear[i], sp2 = (this.ear[i] - l) / Math.max(dt, 1e-3); set('ear' + s2, 'head', turn(0.75 * e - (e < 0 ? 0.35 * -e : 0), m * (0.45 * e + 0.2), m * -(0.15 + 0.35 * Math.max(0, -e)), _q)); set('tip' + s2, 'ear' + s2, turn(-0.25 * clamp(e, -1, 0) - sp2 * 0.035 + 0.05 * Math.sin(t * 3.1 + i * 2), 0, 0, _q)); }
    this.nose.set(0, 0, 0.43).applyQuaternion(_q2.copy(h.q).multiply(turn(r3, 0, 0, _q))).add(h.p); this.headAt.copy(h.p);
  }
  tailTo(dt, H, qP, v) { const N = this.B, dy = wrap(this.yaw - this.lastYaw) / Math.max(dt, 1e-3); this.lastYaw = this.yaw; let par = 'pelvis', q = qP; for (let i = 0; i < 4; i++) { const T = this.tail, n = 'tail' + (i + 1); T[i] = damp(T[i], clamp(-dy * 0.16, -0.5, 0.5) + 0.05 * Math.sin(this.t * 0.8 - i * 0.7) + 0.05 * clamp(v) * Math.sin(this.phase * 2 * PI - i * 0.8), 5 - i, dt); const b = N[n], a = N[par]; b.p.copy(b.at).sub(a.at).applyQuaternion(a.q).add(a.p); b.q.copy(q).multiply(turn(-(this.run || 0) * [0.55, 0.3, 0.15, 0.1][i] + 0.10 * this.c.bris * (i ? -1 : 0.6), 0, -T[i], _q)); par = n; q = b.q; } }
  // One leg: hip and paw are given, the four bones between them fold like a carpenter's rule, all joints together
  legTo(L, frame, quat) {
    const N = this.B, f = L.foot, C = frame(L), q0 = quat(L), root = L.c[0], ball = _a.copy(f.p); ball.y = 0.046 + f.y; const UP = L.fore ? ss(0.05, 0.8, this.c.up) : 0, s = L.s > 0 ? 'L' : 'R'; let hip = C(root.at, _b);
    if (L.fore) { const sc = N['scap' + s], fw = (f.p.x - hip.x) * Math.sin(this.yaw) + (f.p.z - hip.z) * Math.cos(this.yaw); sc.q.copy(q0).multiply(turn(clamp(-fw * 0.42, -0.3, 0.3) - 0.35 * this.c.lowF, 0, 0, _q)); C(sc.at, sc.p); sc.p.y += 0.12 * this.c.lowF + 0.075 * this.c.wide; { const o = L.s * 0.045 * this.c.wide; sc.p.x += Math.cos(this.yaw) * o; sc.p.z -= Math.sin(this.yaw) * o; } hip.copy(root.at).sub(sc.at).applyQuaternion(sc.q).add(sc.p); }
    // on its hind legs it lets the forepaws hang in front of it, half folded, as nothing with four legs does
    if (UP > 0) { const y = this.yaw, t = this.t + L.s, f1 = 0.20 + 0.02 * Math.sin(t * 0.7), s1 = L.s * (0.05 + 0.10 * Math.sin(PI * UP)); ball.lerp(_c.set(hip.x + Math.sin(y) * f1 + Math.cos(y) * s1, hip.y - 0.66 + 0.02 * Math.sin(t * 0.9), hip.z + Math.cos(y) * f1 - Math.sin(y) * s1), UP); }
    const D = _e.subVectors(ball, hip), dist = Math.min(D.length(), L.sum * 0.985); D.normalize(); let lo = 0.02, hi = 2.6; const sum = (k, o) => { let x = 0, y = 0; for (let i = 0; i < 4; i++) { x += L.len[i] * Math.cos(L.ang[i] * k); y += L.len[i] * Math.sin(L.ang[i] * k); } o[0] = x; o[1] = y; return Math.hypot(x, y); }, o = this._o ||= [0, 0]; for (let i = 0; i < 14; i++) { const k = (lo + hi) / 2; if (sum(k, o) > dist) lo = k; else hi = k; } const fold = (lo + hi) / 2; sum(fold, o); const lean = Math.atan2(o[1], o[0]);
    const fwd = _f.set(0, 0, 1).applyQuaternion(q0); if (UP > 0) fwd.lerp(_c.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), UP); if (this.c.low > 0) { const k = this.c.low * 1.5, y = this.yaw; fwd.x += Math.cos(y) * L.s * 0.55 * k * (L.fore ? 1 : 1); fwd.z -= Math.sin(y) * L.s * 0.55 * k; fwd.y += k; } fwd.addScaledVector(D, -fwd.dot(D)).normalize(); const side = this._s ||= V(), at = this._at ||= V(); side.crossVectors(fwd, D).normalize(); if (side.dot(_c.set(1, 0, 0).applyQuaternion(q0)) < 0 && this.c.low < 0.02) side.negate(); const sd = this._sd ||= V(); at.copy(hip);
    for (let i = 0; i < 4; i++) { const b = L.c[i], a = L.ang[i] * fold - lean, d = (this._dd ||= V()).copy(D).multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a)); sd.copy(side); basis(b.dir ||= V().subVectors(L.c[i + 1].at, b.at).normalize(), X, _m); basis(d, sd, _n); b.q.setFromRotationMatrix(_n.multiply(_m.transpose())); b.p.copy(at); at.addScaledVector(d, L.len[i]); }
    const toe = L.c[4]; toe.p.copy(at); turn(f.tip + 1.15 * UP, f.yaw, 0, toe.q);
  }
  // how much of the coat to draw
  far(d) { const k = clamp(1.25 - d / 9, 0.22, 1); this.hair.geometry.setDrawRange(0, Math.floor(HAIRS * k) * 3); this.U.uFat.value = Math.min(2.6, 1 / k); }
}

// ---------- how it carries itself ----------
const NEUTRAL = { lowF: 0.08, lowR: 0.05, nose: 0.96, dip: 0.3, hy: 0, hr: 0, bris: 0, ears: 0.3, jaw: 0.03, reach: 0.8, side: 0, sway: 0, wide: 0, sniff: 0.25, crouch: 0, up: 0, low: 0, twist: 0, rate: 4 }, NOSE = { ...NEUTRAL, lowF: 0.20, lowR: 0.06, nose: 0.13, dip: 1.0, reach: 1, ears: -0.1, sniff: 1 }, TROT = { ...NEUTRAL, lowF: 0.12, lowR: 0.09, nose: 0.80, dip: 0.22, reach: 1, ears: -0.35, sniff: 0.1 }, PERK = { ...NEUTRAL, lowF: 0.03, lowR: 0.03, nose: 1.16, dip: 0.16, reach: 0.62, ears: 1, sniff: 0.5, rate: 9 };
const GATHER = { ...NEUTRAL, lowF: 0.32, lowR: 0.20, nose: 0.62, dip: 0.1, bris: 1, ears: -1, jaw: 0.12, reach: 0.72, sniff: 0, crouch: 1, wide: 1, rate: 9 }, CHARGE = { ...NEUTRAL, lowF: 0.17, lowR: 0.13, nose: 0.80, dip: 0.05, bris: 1, ears: -1, jaw: 0.34, reach: 1, sniff: 0, wide: 0.6, rate: 10 }, SKID = { ...NEUTRAL, lowF: 0.10, lowR: 0.34, nose: 1.02, dip: 0.12, bris: 1, ears: -0.8, jaw: 0.2, reach: 0.85, sniff: 0, crouch: 0.9, wide: 0.9, rate: 12 }, SMELL = { ...NEUTRAL, lowF: 0.05, lowR: 0.05, nose: 1.12, dip: 0.05, bris: 0.35, ears: 0.4, reach: 1, sniff: 1, rate: 5 }, DIG = { ...NEUTRAL, lowF: 0.26, lowR: 0.03, nose: 0.28, dip: 0.9, reach: 0.9, ears: 0.2, sniff: 0.7, crouch: 0.4, rate: 8 };

const TALL = { ...NEUTRAL, up: 1, nose: 1.95, dip: 0.3, reach: 1, wide: 0.55, ears: 0.8, sniff: 0.1, rate: 2.6 }, PEEK = { ...NEUTRAL, lowF: 0.06, nose: 1.08, dip: 0.12, reach: 1, ears: 0.9, wide: 0.3, sniff: 0.3, rate: 2.5 }, FLAT = { ...NEUTRAL, low: 1, nose: 0.30, dip: 0.05, reach: 1, ears: -0.7, sniff: 0.15, wide: 0.2, rate: 3.2 };

// ---------- the animal's mind ----------
// act.kind: off (not on the floor) | wait (soon) | trail (nose down, where you have walked) | flank (round the island, to be there first) | lurk (goes behind something near you, is heard there, and puts its head out) | crawl (comes to you under the desks) | stand (a meeting: it looks at you, you look at it) | come | brake | nose (a hand's breadth away) | bite | leave | door (you have shut one) | pass (seen in passing)
const SIDE = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, PI], CLEAR = 1.12;            // CLEAR: shoulders to you when its nose is at your coat
export class Hound extends Fear {
  static load(out) { return [async () => { const r = await fetch('assets/office/hound-body.bin'); if (!r.ok) throw new Error('hound-body.bin ' + r.status); const buf = out.houndBody = await r.arrayBuffer(), rest = () => new Promise(q => setTimeout(q, 0)); await rest(); kept ||= shapes(buf); await rest(); pictures(); await rest(); paperShapes(); }]; }      // the slow part is done here, piece by piece, while the bar still moves
  constructor(scene, assets, world) {
    super(scene, assets, world, INFO); const t0 = performance.now(); this.body = new Body(assets.office.houndBody); this.body.step = (L, v) => this.tap(L, v); this.group.add(this.body.group); this.floor = new Floor(world, this.group); this.nth = this.took = 0; this.blank(); this.body.land(5.8, 5.5, 0); this.body.update(0.03); this.show(false); this.ms = performance.now() - t0;
  }
  blank() { Object.assign(this, { act: { kind: 'off', t: 0 }, m: 0, rounds: 0, trail: [], met: false, enough: 0, held: 0, runT: 0, pv: 0, px: 0, pz: 0, vx: 0, vz: 0, way: null, wayT: 0, goalAt: null, wi: 1, stuck: 0, d: 99, los: false, eyed: false, tries: 0, nextV: 12, snT: 1, K: null, E: null, far_: 0, harmless: true, lost: 0, lostBack: 0, eyeT: 0 }); }
  get P() { return this.G.player; }
  show(on) { this.on = on; this.body.group.visible = on; if (!on) { this.breath?.stop?.(0.6); this.breath = null; } }
  set(kind, o = {}) { this.act = { kind, t: 0, ...o }; this.way = null; this.wayT = 0; this.stuck = 0; return true; }
  snd(name, gain = 1, rate = 1, pos = null) { const F = this.body.F, h = this.body.headAt; return this.G?.audio.play(name, { pos: pos || V(this.on ? h.x : F.x, this.on ? h.y : 0.5, this.on ? h.z : F.z), gain, rate }); }

  // ---------- called by the story ----------
  start() { if (this.active) this.reset(); super.start(); this.blank(); this.nth = 0; this.floor.clear(); }
  stage(n, now = false) { super.stage(n, now); this.floor.set(n, now, this.guest); }
  hunt(pressure = 0.4) { if (this.facing) return; const was = this.state; super.hunt(pressure); if (this.state !== 'hunt' || was === 'hunt') return; this.group.visible = true; this.rounds = 2 + Math.round(2.4 * pressure); this.begin(); }
  begin() { this.m = 0; this.harmless = false; this.tries = 0; if (this.act.kind === 'off' || !this.on) this.set('wait', { T: rnd(0.3, 1.4) }); else if (this.act.kind === 'pass') this.act.end = 1; }
  calm() { super.calm(); if (this.facing || this.state === 'grab') return; this.rounds = 0; this.m = 0; this.harmless = true; if (this.on) { if (this.act.kind !== 'leave' && this.act.kind !== 'pass') this.set('leave'); } else this.set('off'); }
  hear(pos, loud) { if (this.state === 'hunt' && this.act.kind === 'wait' && loud > 0.6) this.act.T -= 0.06 * loud; }
  // the other fear of a mixed night: some of the marks, and now and then the animal itself. Whoever runs from it is run down, and that can be heard
  second(k = 0.5) { if (!(k > 0)) return this.reset(); if (this.active && !this.guest && this.state !== 'cameo') return; const first = !this.guest; if (this.state === 'cameo') this.reset(); super.second(k); if (first) { this.blank(); this.state = 'guest'; this.nextV = rnd(10, 16); } this.level = 1; this.floor.set(0, false, k); }
  cameo(k = 0.5) { if (this.active && !this.guest || !this.G || this.on) return false; const w = this.crossing(); if (!w) return false; if (!this.guest) { this.active = true; this.state = 'cameo'; this.group.visible = true; } this.cross(w, k); return true; }
  // before the first thing is given back only a sound and scratches that are still white; later it may be seen in passing
  omen(k = 0.5) {
    const G = this.G; if (!G || !this.active || this.on || this.state !== 'quiet') return false; const p = this.P.pos; if (k > 0.4 && Math.random() < 0.35 + 0.5 * k) { const w = this.crossing(); if (w) { this.cross(w, k); return true; } }
    const d = Object.values(this.world.doors).filter(q => q.kind === 'door' && !q.hidden && q.k < 0.05 && !['last', 'out'].includes(q.id) && q.leaf).map(q => ({ q, r: Math.hypot(q.x - p.x, q.z - p.z) })).filter(o => o.r > 1.6 && o.r < 11).sort((a, b) => a.r - b.r)[0]; if (!d) return false;
    const at = V(d.q.x, 0.4, d.q.z); this.snd('hound_scrape', 0.7 + 0.5 * k, rnd(0.92, 1.05), at); this.later = [[this.age + 1.5, () => this.snd('hound_sniff', 0.8, 1, at)], [this.age + 2.6, () => this.snd('hound_scrape', 0.6 + 0.4 * k, 1.05, at)]]; if (!this.seen(d.q.x, 0.5, d.q.z)) this.floor.mark(d.q.id); return true;
  }
  reset() {
    const G = this.G, own = !this.guest; if (G && this.E) this.unlit(); if (G && this.K?.torch) this.P.torchOn = true; super.reset(); this.show(false); this.floor.clear(); this.later = null; this.undim(); this.ambBack(); this.lampsBack(); if (G) { G.beams.free('hound'); if (own || this.touched) this.picture0(); } this.blank(); const c = this.body; c.want(NEUTRAL); Object.assign(c.c, c.w);
  }
  picture0() { const G = this.G; if (!this.touched) return; this.touched = false; for (const n of ['dread', 'breath', 'shake']) G.fx[n] = 0; this.dr = this.fd = 0; if (G.fx.fade < 0.18) G.fx.fade = 0; G.audio.set('o_fear', 0); }

  // ---------- where ----------
  // is it safe to appear or vanish here? Not where you could be looking, and never near
  hiddenAt(x, z) { const e = this.P.eye, W = this.world, d = Math.hypot(x - e.x, z - e.z); if (d < 5) return false; if (W.blocked(e.x, e.y, e.z, x, 0.35, z, 'sight') && W.blocked(e.x, e.y, e.z, x, 1.15, z, 'sight')) return true; const y = this.P.yaw, c = (-(x - e.x) * Math.sin(y) - (z - e.z) * Math.cos(y)) / d; return c < 0 && d > 7; }
  open(x, z) { const r = P.roomAt(x, z); return !!r && r.id !== 'exit' && this.world.canStand(x, z); }
  // a hidden place between r0 and r1 from you with a way to (tx, tz); the way does not pass closer to you than `off`
  hide(r0, r1, tx, tz, off = 0) {
    const p = this.P.pos; let ways = 0; for (let i = 0; i < 60 && ways < 3; i++) { const a = Math.random() * 6.283, d = rnd(r0, r1), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (!this.open(x, z) || !this.hiddenAt(x, z)) continue; ways++; const w = this.world.path(x, z, tx, tz); if (w && (!off || !this.nears(w, off))) return { x, z, way: w }; } return null; }
  nears(w, r) { const p = this.P.pos; for (let i = 1; i < w.length; i++) { const a = w[i - 1], b = w[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)); if (Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) < r) return true; } return false; }
  put(x, z, yaw) { const W = this.world, b = this.body; let y = yaw; for (const o of SIDE) if (W.canStand(x - Math.sin(yaw + o) * WB, z - Math.cos(yaw + o) * WB)) { y = yaw + o; break; } b.h = 1.2; b.land(x, z, wrap(y)); b.c.up = b.c.low = b.c.twist = 0; b.lx = b.lz = undefined; b.hy = b.dip = undefined; this.show(true); }
  // go to a place by the ways of the building. 1 there, 0 on the way, -1 there is no way
  goTo(x, z, v, dt, near = 0.4) {
    const b = this.body, F = b.F, W = this.world, g = this.goalAt; this.wayT -= dt; if (!this.way || this.wayT < 0 || !g || Math.hypot(g.x - x, g.z - z) > 0.8) { const free = W.canStand(F.x, F.z) && W.canStand(x, z) && W.clear(F, { x, z }); this.way = free ? [{ x: F.x, z: F.z }, { x, z }] : W.path(F.x, F.z, x, z); this.goalAt = { x, z }; this.wayT = rnd(0.6, 0.8); this.wi = 1; if (!this.way) return -1; }
    const w = this.way; while (this.wi < w.length - 1 && Math.hypot(w[this.wi].x - F.x, w[this.wi].z - F.z) < 0.34) this.wi++; const q = w[Math.min(this.wi, w.length - 1)], d = Math.hypot(q.x - F.x, q.z - F.z), last = this.wi >= w.length - 1; if (last && d < near) return 1;
    const ox = F.x, oz = F.z, n = v > 3.4 ? 3 : 1; for (let i = 0; i < n; i++) b.go(Math.atan2(q.x - F.x, q.z - F.z), last ? Math.min(v, 0.5 + d * 3) : v, dt / n, W); if (Math.hypot(F.x - ox, F.z - oz) < v * dt * 0.12) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2); if (this.stuck > 1) { this.stuck = 0; this.wayT = 0; const s = W.standNear(F.x, F.z, 1.2); if (s) b.shift((s.x - F.x) * 0.5, (s.z - F.z) * 0.5); } return 0;
  }
  // you, as it takes you: how far, in sight, face or back, how fast
  watch(dt) {
    const p = this.P, q = p.pos, b = this.body, F = b.F, e = p.eye, h = b.headAt, vx = (q.x - this.px) / Math.max(dt, 1e-3), vz = (q.z - this.pz) / Math.max(dt, 1e-3), jump = Math.hypot(vx, vz) > 12; this.px = q.x; this.pz = q.z; this.vx = jump ? 0 : damp(this.vx, vx, 10, dt); this.vz = jump ? 0 : damp(this.vz, vz, 10, dt); this.pv = Math.hypot(this.vx, this.vz); this.run = p.running && this.pv > 2;
    const T = this.trail, l = T[T.length - 1]; if (!l || Math.hypot(l.x - q.x, l.z - q.z) > 0.6) { if (jump) T.length = 0; T.push({ x: q.x, z: q.z }); if (T.length > 90) T.shift(); }
    if (!this.on) { this.d = 99; this.los = this.eyed = this.bare = this.faceOut = false; this.held = 0; return; } const dx = h.x - e.x, dz = h.z - e.z, r = Math.hypot(dx, dz) || 1e-3; this.d = Math.hypot(F.x - q.x, F.z - q.z); this.los = this.d < 22 && !this.world.blocked(e.x, e.y, e.z, h.x, Math.max(0.75, h.y), h.z, 'sight'); this.bare = this.los && this.shown(F.x, F.z); { const a = dz / r * 0.17, c = -dx / r * 0.17, y = Math.max(0.75, h.y), W = this.world; this.faceOut = this.los && !W.blocked(e.x, e.y, e.z, h.x + a, y, h.z + c, 'sight') && !W.blocked(e.x, e.y, e.z, h.x - a, y, h.z - c, 'sight'); } this.cos = (-Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz) / r; this.eyed = this.los && this.cos > 0.5; this.near = (this.vx * (F.x - q.x) + this.vz * (F.z - q.z)) / (this.d || 1);
    const safe = this.eyed && !this.run && this.near < 0.7; this.held = safe ? this.held + dt : 0;
  }
  // could you see all of it if it stood here? No wall, no chair, no desk in between
  shown(x, z, d = Math.hypot(x - this.P.eye.x, z - this.P.eye.z) || 1) { const e = this.P.eye, W = this.world, a = (z - e.z) / d * 0.34, b = -(x - e.x) / d * 0.34; for (const k of [-1, 0, 1]) if (W.blocked(e.x, e.y, e.z, x + a * k, 0.8, z + b * k, 'solid') || W.blocked(e.x, e.y, e.z, x + a * k, 1.7, z + b * k, 'sight')) return false; return true; }
  // the best such place near you: where it goes when it has looked long enough from behind something
  stand() { const q = this.P.pos, F = this.body.F, W = this.world, y = Math.atan2(F.x - q.x, F.z - q.z); let best = null, bs = 1e9; for (let i = 0; i < 22; i++) { const a = y + rnd(-1.1, 1.1), d = rnd(2.2, 2.9), x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d, l = Math.hypot(x - F.x, z - F.z); if (l < bs && this.open(x, z) && this.shown(x, z) && !this.nears([F, { x, z }], Math.min(1.7, this.d - 0.1)) && W.clear({ x: F.x, z: F.z }, { x, z })) { bs = l; best = { x, z }; } } return best; }
  toYou() { const F = this.body.F, q = this.P.pos; return Math.atan2(q.x - F.x, q.z - F.z); }
  look(k = 1) { const e = this.P.eye, l = this._l ||= { x: 0, y: 0, z: 0, k: 1 }; l.x = e.x; l.y = e.y - 0.12; l.z = e.z; l.k = k; l.far = 0; return l; }

  // ---------- the hunt ----------
  think(dt) {
    const A = this.act, b = this.body, W = this.world, q = this.P.pos, pr = this.pressure; A.t += dt; this.eyes = null; let want = NEUTRAL;
    if (A.kind === 'off') return; if (A.kind === 'wait') { if ((A.T -= dt) <= 0) this.appear(); return; }
    if (A.kind === 'pass') return this.passing(dt, A); if (A.kind === 'leave') return this.leaving(dt, A);
    // running is what it knows best, wherever it is on your track
    if ((A.kind === 'trail' || A.kind === 'flank' || A.kind === 'lurk') && this.run && this.d < 17) this.runT += dt; else this.runT = Math.max(0, this.runT - dt * 0.7); if (this.runT > 0.2 && !A.perk) { A.perk = 0.01; this.snd('hound_snort', 0.9); } if (A.perk) { A.perk += dt; this.m = clamp(ss(0, 1.5 - 0.5 * pr, this.runT)); b.face(this.toYou(), dt, W, 3); this.eyes = this.look(); b.want({ ...PERK, bris: this.m }); if (this.runT > 1.5 - 0.5 * pr) { this.m = 1; this.met = true; return this.come(); } if (this.runT <= 0 && A.perk > 1.4) A.perk = 0; return; }
    if (A.kind === 'trail') {
      const T = this.trail; let g = q; for (let i = T.length - 1; i >= 0; i--) { g = T[i]; if (Math.hypot(g.x - q.x, g.z - q.z) > 4.6) break; } want = NOSE; const r = A.froze ? 0 : this.goTo(g.x, g.z, lerp(1.25, 1.75, pr) + (this.d > 13 ? 1.1 : 0), dt); this.sniffing(dt); if (this.eyed && this.d < 4.9) this.meet();
      else if (A.froze || this.eyed && this.d < 10) {      // you have seen it, far off. It stands stock still, and then it is gone behind something, and comes from there
        A.froze = (A.froze || 0) + dt; b.speed = damp(b.speed, 0, 9, dt); this.eyes = this.look(); want = PERK; if (A.froze > 1.1 && !this.plan()) { if (A.froze > 2.2) this.meet(); } }
      else if (r === -1) this.shutOut(); else if (A.t > 4 && (A.next = (A.next || 0) - dt) < 0) { A.next = 1.1; this.plan(); } if (A.t > 13 || r === 1 && this.d < 6 && A.t > 6) this.meet();
    } else if (A.kind === 'flank') {
      want = TROT; const r = this.goTo(A.x, A.z, lerp(2.9, 4.1, pr), dt, 0.5); if (this.eyed && this.d < 5.2) this.meet(); else if (r === 1) { if (this.d < 8) this.meet(); else this.set('trail'); } else if (r === -1) this.shutOut(); else if (A.t > 9) this.meet();
    } else if (A.kind === 'lurk') return this.lurking(dt, A); else if (A.kind === 'crawl') return this.crawling(dt, A);
    else if (A.kind === 'stand') return this.standing(dt, A);
    else if (A.kind === 'come') return this.coming(dt, A);
    else if (A.kind === 'brake') { b.go(this.toYou(), 0, dt, W); this.keepOff(); this.eyes = this.look(); want = SKID; if (b.speed < 0.15 && A.t > 0.35) { this.rounds--; this.enough = Math.max(this.enough, 0.55); this.m = 0.3; this.set('nose'); } }
    else if (A.kind === 'nose') {      // it has you, and takes only your smell. Whoever turns round now has not understood
      b.face(this.toYou(), dt, W, 1.4); if (this.d > 1.35 && A.t < 2.4) this.goTo(q.x, q.z, 0.7, dt, CLEAR); this.keepOff(); want = SMELL; this.eyes = this.look(0.7); this.sniffing(dt, 0.55); if (A.t > 0.5 && !A.push) { A.push = 1; this.P.kick(0.006, 0, 0.006); } this.m = clamp(this.m + (this.run ? 2.2 : this.eyed ? -0.25 : 0.55) * dt); if (this.m >= 1) return this.bite(); if (A.t > 2.9) { this.set('stand', { off: 1.7 }); this.enough += 0.15; }
    } else if (A.kind === 'door') {
      const D = A.door; if (D.k > 0.3) { this.met = true; return this.meet(1.2); } const r = this.goTo(A.x, A.z, 1.5, dt, 0.35); if (r === -1) return this.set('leave'); if (r === 1) { A.at = (A.at || 0) + dt; b.face(A.yaw, dt, W); want = A.at % 3 < 1.2 ? DIG : NOSE; if (A.at % 3 < dt * 1.01) { const v = V(D.x, 0.35, D.z); this.snd('hound_scrape', 1.2, rnd(0.93, 1.07), v); this.floor.mark(D.id); D.twist?.(0.12); } else if (A.at % 3 > 1.2) { D.twist?.(0); this.sniffing(dt, 0.5); } if (A.at > 8.2) { D.twist?.(0); this.rounds--; this.set('leave'); } } else if (A.t > 16) this.set('leave');
    }
    b.want(want); if (want.nose > 0.5) this.mood();
  }
  // it cannot get up under a desk, whatever it is about to do
  folded() { const b = this.body; if (b.h > 1 || this.act.kind === 'crawl' && this.on) return; if (this.roomy()) b.h = 1.2; else { Object.assign(b.w, { low: 1, up: 0, lowF: 0.2, nose: 0.3 }); b.go(b.yaw, 0.6, 1 / 60, this.world); this.keepOff(); } }
  mood() { const m = this.m; if (m > 0.05) { const w = this.body.w; w.bris = Math.max(w.bris, ss(0.2, 0.85, m)); w.ears = lerp(w.ears, -1, ss(0.25, 0.8, m)); } }
  // up to it that you find out: it comes from behind something, on your track
  appear() {
    const q = this.P.pos, T = this.trail; if (P.roomAt(q.x, q.z)?.id === 'exit') { this.act.T = 1; return; } const s = this.hide(8, 17, q.x, q.z) || this.hide(5, 24, q.x, q.z); void T;
    if (!s) { this.act.T = 0.8; if (++this.tries > 2 && !this.shutOut()) this.tries = 0; return; } this.tries = 0; const n = s.way[1] || q; this.put(s.x, s.z, Math.atan2(n.x - s.x, n.z - s.z)); this.met = false; this.eyeT = this.lostBack = this.enough = 0; this.m = Math.min(this.m, 0.2); this.set('trail'); this.snT = 0.6;
  }
  // a place in front of you, where you are going, that it can reach without passing you
  ahead() {
    const q = this.P.pos, F = this.body.F, W = this.world, y = this.pv > 0.5 ? Math.atan2(this.vx, this.vz) : this.P.yaw + PI; let n = 0; for (let i = 0; i < 26 && n < 2; i++) { const a = y + rnd(-0.75, 0.75), d = rnd(3.4, 5.8), x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d; if (!this.open(x, z) || W.blocked(q.x, 1.3, q.z, x, 0.95, z, 'sight')) continue; n++; const w = W.path(F.x, F.z, x, z); if (w && !this.nears(w, 2.4)) return { x, z, way: w }; } return null; }
  // how to be near you: under the desks, out from behind something, or simply in your way
  plan() {
    const go = (k, o, way, to) => { this.set(k, o); this.way = way; this.goalAt = { x: to.x, z: to.z }; this.wayT = 0.7; this.wi = 1; return true; };
    if (this.nth >= 1 && Math.random() < 0.6) { const c = this.tunnel(); if (c) return go('crawl', c, c.way, c.S); } const n = this.nook(); if (n) return go('lurk', n, n.way, n.H); const s = this.ahead(); return !!s && go('flank', { x: s.x, z: s.z }, s.way, s); }
  // E: a place near you, in front, for its head; H: right behind it, where the rest of it is covered by a wall or a partition
  nook() {
    const q = this.P.pos, e = this.P.eye, F = this.body.F, W = this.world, t = 1.3 * Math.min(1, this.pv), px = q.x + this.vx * t, pz = q.z + this.vz * t, y = this.pv > 0.5 ? Math.atan2(this.vx, this.vz) : this.P.yaw + PI; let ways = 0;
    for (let i = 0; i < 70 && ways < 3; i++) { const a = y + rnd(-1.0, 1.0), d = rnd(2.2, 3.7), x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d; if (!this.open(x, z) || W.blocked(px, 1.55, pz, x, 1.0, z, 'sight')) continue;
      const k = rnd(0, 6.28); for (let j = 0; j < 8; j++) { const o = k + j * PI / 4, hx = x - Math.sin(o) * 0.85, hz = z - Math.cos(o) * 0.85; if (!this.open(hx, hz) || !W.blocked(px, 1.55, pz, hx, 0.85, hz, 'sight') || !W.blocked(e.x, e.y, e.z, hx, 0.85, hz, 'sight') || !W.clear({ x, z }, { x: hx, z: hz })) continue; ways++; const w = W.path(F.x, F.z, hx, hz); if (w && !this.nears(w, 2.2)) return { E: { x, z }, H: { x: hx, z: hz }, yaw: o, way: w }; break; } } return null; }
  // a way under an island of desks, from its far side to yours, between the drawers and the chairs. C: cells of 10 cm where it fits when it is folded
  tunnel() {
    const q = this.P.pos, F = this.body.F, W = this.world, y = this.pv > 0.5 ? Math.atan2(this.vx, this.vz) : this.P.yaw + PI; if (P.roomAt(q.x, q.z)?.id !== 'office') return null; const D6 = this.D6 ||= P.DESKS.filter(d => d.n % 4 === 0).map(d => ({ x: d.x + 0.76, z: d.z + 0.4 }));
    const c = D6.map(c => [Math.hypot(c.x - q.x, c.z - q.z), c]).filter(c => c[0] < 4.8).sort((a, b) => a[0] - b[0])[0]?.[1]; if (!c) return null; const s = q.z > c.z ? 1 : -1, NX = 41, NZ = 41, C = new Uint8Array(NX * NZ).fill(1), X = i => c.x + (i - 20) * 0.1, Z = j => c.z + s * (j - 20) * 0.1, r = 0.19;
    for (const k of W.around(c.x - 2.3, c.z - 2.3, c.x + 2.3, c.z + 2.3)) { if (!k.solid || k.y0 >= 0.6 || k.y1 <= 0.12) continue; for (let j = 0; j < NZ; j++) if (Z(j) > k.z0 - r && Z(j) < k.z1 + r) for (let i = 0; i < NX; i++) if (X(i) > k.x0 - r && X(i) < k.x1 + r) C[i + j * NX] = 0; }
    // from your side backwards: every place where it could come out at once
    const from = new Int16Array(NX * NZ).fill(-1), Q = []; for (let i = 3; i < NX - 3; i++) for (const j of [37, 38, 39]) { const x = X(i), z = Z(j), dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (!C[i + j * NX] || d < 2.5 || d > 4.4 || (dx * Math.sin(y) + dz * Math.cos(y)) / d < 0.3 || !this.open(x, z)) continue; from[i + j * NX] = i + j * NX; Q.push(i + j * NX); }
    let S = -1; for (let k = 0; k < Q.length && S < 0; k++) { const n = Q[k], i = n % NX, j = Math.floor(n / NX); if (j <= 3 && this.open(X(i), Z(j))) { S = n; break; } for (const [a, b] of [[0, -1], [1, 0], [-1, 0], [1, -1], [-1, -1], [0, 1]]) { const u = i + a, v = j + b, m = u + v * NX; if (u < 0 || v < 0 || u >= NX || v >= NZ || !C[m] || from[m] >= 0 || Math.hypot(X(u) - q.x, Z(v) - q.z) < 1.7) continue; from[m] = n; Q.push(m); } } if (S < 0) return null;
    const pts = [S]; while (from[pts.at(-1)] !== pts.at(-1)) pts.push(from[pts.at(-1)]); const at = n => ({ x: X(n % NX), z: Z(Math.floor(n / NX)) }), free = (a, b) => { const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / 0.05); for (let k = 0; k <= n; k++) { const i = Math.round((a.x + (b.x - a.x) * k / n - c.x) * 10) + 20, j = Math.round((a.z + (b.z - a.z) * k / n - c.z) * 10 * s) + 20; if (!C[i + j * NX]) return false; } return true; }, L = pts.map(at), low = [L[0]]; for (let i = 0; i < L.length - 1;) { let j = L.length - 1; while (j > i + 1 && !free(L[i], L[j])) j--; low.push(L[j]); i = j; }
    const w = W.path(F.x, F.z, L[0].x, L[0].z); return w && !this.nears(w, 2.2) ? { S: L[0], low, c: c.z, s, way: w } : null; }
  // has it room to stand up here?
  roomy() { for (const p of [this.body.F, this.body.R]) for (const c of this.world.around(p.x - 0.17, p.z - 0.17, p.x + 0.17, p.z + 0.17)) if (c.solid && c.y0 < 1.2 && c.y1 > 0.12 && c.x1 > p.x - 0.17 && c.x0 < p.x + 0.17 && c.z1 > p.z - 0.17 && c.z0 < p.z + 0.17) return false; return true; }
  // Heard first: claws, then breath, from behind something quite near. Then the head comes out, and no more than the head
  lurking(dt, A) {
    const b = this.body, F = b.F, W = this.world, q = this.P.pos, e = Math.hypot(A.E.x - q.x, A.E.z - q.z); if (this.eyed && this.d < 3.6 && A.s !== 2) return this.meet(0, { off: this.d < 2 ? 1 : 0 });
    if (!A.s) { const r = this.goTo(A.H.x, A.H.z, lerp(2.7, 3.9, this.pressure), dt, 0.3); b.want(TROT); if (r === 1) { A.s = 1; A.w = 0; } else if (r === -1 || A.t > 9) this.set('trail'); return; }
    if (A.s === 1) { b.face(A.yaw, dt, W); b.want(PEEK); const was = A.w; A.w += dt; for (const [t, n, g] of [[0.2, 'hound_dig', 0.35], [0.9, 'hound_sniff', 1.1], [2.6, 'hound_sniff', 0.9]]) if (was < t && A.w >= t) this.snd(n, g, 0.95); if (e > 7.5 || A.w > 5.5) return void this.set('trail'); if (A.w > 1.5 && e < 5) A.s = 2; return; }
    this.eyes = this.look(); b.want(PEEK); A.out = (A.out || 0) + dt; b.go(Math.atan2(A.E.x - F.x, A.E.z - F.z), 0.5, dt, W); const there = Math.hypot(A.E.x - F.x, A.E.z - F.z) < 0.15; if (this.faceOut && this.d < 6 && A.out > 0.4 || there || A.out > 3) this.meet(0, { cover: rnd(2.8, 4.4), yaw: A.yaw }); this.keepOff(); }
  // Under the desks. It folds where the desk is too low for it, waits at the near edge with nothing but its eyes in the light, and unfolds on your side
  crawling(dt, A) {
    const b = this.body, F = b.F, W = this.world, q = this.P.pos, L = A.low; if (!A.k) { const r = this.goTo(A.S.x, A.S.z, lerp(2.7, 3.7, this.pressure), dt, 0.25); b.want(TROT); if (this.eyed && this.d < 3) return this.meet(); if (r === 1) { A.k = 1; A.w = 0; this.snd('hound_dig', 0.5, 0.85); } else if (r === -1 || A.t > 9) this.set('trail'); return; }
    const dir1 = Math.atan2(L[1].x - L[0].x, L[1].z - L[0].z); this.eyes = this.look(0.9); b.want(FLAT); if (A.k === 1) { b.face(dir1, dt, W); A.w += dt; if (A.w > 1.1 && Math.abs(wrap(dir1 - b.yaw)) < 0.2) { A.k = 2; A.i = 1; b.h = 0.6; } else if (A.w > 4) this.set('trail'); return; }
    const u = (F.z - A.c) * A.s; if (u > 0.42 && !(A.w2 > 2.6) && (A.w2 || u > 1.2 || !W.blocked(this.P.eye.x, this.P.eye.y, this.P.eye.z, b.headAt.x, b.headAt.y, b.headAt.z, 'solid'))) { if (!A.w2) this.snd('hound_sniff', 1.2, 0.9); A.w2 = (A.w2 || 0) + dt * (this.d < 7 ? 1 : 3); b.speed = damp(b.speed, 0, 9, dt); this.eyes = this.look(); this.keepOff(); return; }
    const g = L[A.i], gx = g.x - F.x, gz = g.z - F.z, last = A.i >= L.length - 1; if (A.w4) ; else if (Math.hypot(gx, gz) < (last ? 0.12 : 0.16)) A.i = Math.min(A.i + 1, L.length - 1); else b.go(Math.atan2(gx, gz), u > 0.42 ? 0.75 : 1.1, dt, W); this.keepOff();
    if (A.w4 || last && Math.hypot(gx, gz) < 0.2) { A.w4 = (A.w4 || 0) + dt; b.go(A.s > 0 ? 0 : PI, 0.7, dt, W); this.keepOff(); } if (A.w4 > 0 && (this.roomy() || A.w4 > 1.6 || this.d < 1.8) || A.w3 > 14) { this.met = true; this.meet(0, { show: 'rise', wait: 0.3 }); } A.w3 = (A.w3 || 0) + dt; }
  meet(off = 0, o = {}) { const fresh = this.act.kind !== 'stand'; this.set('stand', { off, sk: Math.random() < 0.5 ? 0.75 : -0.75, ...o }); if (fresh) { this.act.show ??= ['', 'rise', 'twist'][this.nth] ?? pick(['rise', 'twist', '']); this.lost = 0; this.snd('hound_snort', 0.8, 0.95); } }
  // It looks at you and you look at it. m is its temper: your back and your haste feed it, your face takes it away, and after some seconds it has seen enough
  standing(dt, A) {
    A.sk ??= Math.random() < 0.5 ? 0.75 : -0.75;
    const b = this.body, W = this.world, q = this.P.pos, pr = this.pressure, need = lerp(5, 9, pr); if (this.eyed) { this.lostBack = 0; if ((this.eyeT += dt) > 0.6) this.met = true; } else if (this.los && this.d < 5.5) { this.lostBack += dt; if (this.lostBack > 4) this.met = true; }      // a glance in passing is not a meeting
    let r = -0.13; if (this.run && this.d < 15) r = 1.0 + 0.6 * pr; else if (!this.los) r = -0.02; else if (!this.eyed) r = this.met ? (this.pv > 0.4 ? 0.36 : 0.2) + 0.28 * pr : 0; else if (this.d < 1.8 && this.near > 0.4) r = 0.6;
    if (r > 0 && !this.run && this.d > 1.5 && A.cover > 0) r *= 0.35; if (r > 0 && !this.run && !A.nth) {      // you have not seen it at all this time: it lets you hear that it is behind you before it makes up its mind
      if (this.lostBack > 1.2 && !A.told) { A.told = 1; this.snd('hound_snort', 1.2, 0.9); this.P.kick(0.005, 0, 0.004); } if (this.lostBack > 3.4 && A.told === 1) { A.told = 2; this.snd('hound_sniff', 1.4, 0.9); } r *= this.pv > 0.4 ? 0.7 : 0.45; }
    const was = this.m; this.m = clamp(this.m + r * dt); if (was < 0.5 && this.m >= 0.5) this.snd('hound_dig', 0.7); if (this.m >= 1) return this.come(); if (this.eyed && this.d < 10) this.enough += dt / need * (this.pv > 0.3 && this.near < 0 ? 1.15 : 0.9);
    // it keeps its distance: comes on when you go back, gives way for nobody
    const keep = lerp(2.7, 2.3, pr), busy = A.cover > 0 || A.up > 0 || A.tw > 0; if (this.eyed && !A.nth) { A.nth = 1; this.nth++; } if (A.cover > 0 && this.los && this.d > 1.7) { this.lost = 0; if (!this.faceOut && (A.creep = (A.creep || 0) + dt) < 2.4) b.go(A.yaw, 0.45, dt, W); else { A.cover -= dt * (this.eyed ? 1 : 0.4); b.face(A.yaw, dt, W); } }
    else if (A.up > 0 && this.los) { this.lost = 0; b.face(this.toYou() + 0.35 * Math.sign(A.sk), dt, W); }
    else if (!A.off && this.los && !this.bare && this.d > 1.5 && (A.sp || 0) < 4) { if ((A.spT = (A.spT || 0) - dt) < 0 || !A.spot) { A.spT = 1.5; A.sp = (A.sp || 0) + 1; A.spot = this.stand(); } if (A.spot) { if (this.goTo(A.spot.x, A.spot.z, this.d < 2 ? 0.9 : 1.25, dt, 0.15)) A.spot = null; } else A.sp += dt; this.lost = 0; }
    else if (this.d < 1.85 && this.eyed && this.near < 0.3 && !(A.tw > 0)) b.back(0.7, dt, W);
    else if (A.off > 0) { A.off -= dt; b.back(0.75, dt, W); } else if (!this.los) { this.lost += dt; const g = this.goTo(q.x, q.z, lerp(1.6, 2.2, pr), dt, 2.2); if (g === -1) return this.shutOut(); if (this.lost > 9) return this.set('trail'); } else { this.lost = 0; if (this.d > keep + (A.walk ? 0 : 0.7) ) { A.walk = true; const v = this.eyed ? clamp(this.pv + 0.15, 0.55, 1.25) : 1.95; const g = this.goTo(q.x, q.z, this.d > 7 ? 1.7 : v, dt, 1.4); if (g === -1) return this.shutOut(); } else { A.walk = false; b.face(this.toYou() + A.sk * (1 - this.m) * (A.tw > 0 ? 0.4 : 1), dt, W); } }
    // what it does while it looks. It is done once in a meeting, and it takes its time over it
    if (!busy && A.show && this.eyed && (this.bare || A.t > 9) && this.d > 1.7 && this.d < 3.6 && this.m < 0.6 && (A.wait = (A.wait ?? 1.3) - dt) < 0) { if (!this.bare) A.show = 'rise'; if (A.show === 'rise') { A.up = rnd(3.8, 5.2); if (!this.stood) { this.stood = true; if (!this.guest) this.G.audio.hush(1.5); } this.snd('hound_sniff', 0.7, 0.8); } else { A.tw = 0.001; A.dir = Math.sign(A.sk); } A.show = ''; }
    if (A.up > 0) { A.up -= dt * (this.eyed ? 1 : 3); if (A.up <= 0 || this.m > 0.7) { A.up = 0; A.down = 0.45; } } if (A.down > 0 && (A.down -= dt) <= 0) { this.snd('hound_dig', 0.6, 0.8); this.snd('hound_snort', 0.9, 0.85); if (this.d < 3.4) this.P.kick(0.006, 0, 0.004); } if (A.tw > 0 && (A.tw += dt) > 5.4) A.tw = 0;
    this.keepOff(); this.eyes = this.look(); const m = this.m; if (A.cover > 0) { b.want({ ...PEEK, hr: 0.22 * Math.sin(A.t * 0.7) * Math.sign(A.sk), bris: ss(0.2, 0.85, m), ears: lerp(0.9, -1, ss(0.2, 0.75, m)) }); this.sniffing(dt, 2.2); return; } if (A.up > 0) { b.want({ ...TALL, hr: 0.45 * ss(1.6, 3.4, A.t % 6) * Math.sign(A.sk) }); return; } if ((A.tilt = (A.tilt ?? 2.2) - dt) < -1.6) A.tilt = rnd(3, 6); b.want({ ...NEUTRAL, lowF: 0.15 + 0.15 * m, lowR: 0.08 + 0.03 * m, nose: lerp(0.66, 0.56, m), dip: 0.2, wide: lerp(0.75, 1, m), sway: this.eyed ? lerp(1, 0.35, m) : 0.4, bris: ss(0.2, 0.85, m), ears: lerp(0.9, -1, ss(0.2, 0.75, m)), reach: lerp(0.72, 1, m), crouch: 0.6 * m, jaw: 0.10 * ss(0.5, 1, m), hr: A.tilt < 0 ? 0.24 * (1 - m) : 0, sniff: 0.35, twist: A.tw > 0 ? A.dir * 2.7 * ss(0, 2.6, A.tw) * ss(5.4, 4.5, A.tw) : 0, ...(A.tw > 0 ? { sway: 0, nose: 1.14, wide: 0.5 } : 0) }); this.sniffing(dt, 1.6);
    if (this.enough >= 1 && this.m < 0.6 && !(A.up > 0 || A.tw > 0 || A.show && A.t < 12) || A.t > 32 && this.m < 0.5) { this.rounds--; this.snd('hound_snort', 0.7, 0.9); this.set('leave'); }
  }
  // it gathers itself (that can be heard, and seen), and then there is no time left but for one thing
  come() { this.set('come', { wind: lerp(0.78, 0.6, this.pressure) + 0.45 * ss(4, 1.8, this.d) }); this.m = 1; this.snd('hound_dig', 1.3); }
  coming(dt, A) {
    const b = this.body, W = this.world, q = this.P.pos; this.eyes = this.look(); if (A.t < A.wind) { b.face(this.toYou(), dt, W, 4.5); b.want(GATHER); return; } if (!A.go) { A.go = 1; this.snd('hound_gallop', 1.3); }
    b.want(CHARGE); const r = this.goTo(q.x, q.z, lerp(6.6, 8, this.pressure), dt, 0.6); if (this.held > 0.1 && this.d < 3.1 && this.los) { this.snd('hound_skid', 1.2); this.P.kick(-0.012, 0, 0); this.set('brake'); return; }
    if (this.d < 1.42 && this.los) return this.bite(); this.keepOff(); if (r === -1) return this.shutOut(); if (A.t > 7) { if (this.d < 1.9 && !this.eyed) return this.bite(); this.m = 0.3; this.enough = 0.6; this.set('stand'); }
  }
  keepOff(CLEAR = 1.12) { const F = this.body.F, q = this.P.pos, d = Math.hypot(F.x - q.x, F.z - q.z); if (d < CLEAR) { const k = (CLEAR - d) / (d || 1); this.body.shift((F.x - q.x) * k, (F.z - q.z) * k); this.world.move(F, 0, 0, 0.19, 1.2); this.body.drag(this.world, 0.19); } }
  bite() {
    if (!this.guest) return this.catch(); const p = this.P, c = this.G.settings.calm ? 0.4 : 1; if (this.act.hit) return; p.kick(0.05 * c, 0.05 * c * (Math.random() < 0.5 ? -1 : 1), 0.05 * c); this.snd('hound_teeth', 1.1); this.rounds = 0; this.m = 0; this.set('leave', { fast: 2.5 }); this.hurt(); }
  // you have shut a door. It knows which
  shutOut() {
    const q = this.P.pos, W = this.world, here = P.roomAt(q.x, q.z)?.id, L = []; for (const d of Object.values(W.doors)) { if (d.kind !== 'door' || d.hidden || d.k > 0.4 || d.id === 'last' || d.id === 'out') continue; for (const s of [-1, 1]) { const X = d.axis === 'x', x = d.x + (X ? 0 : s * 0.95), z = d.z + (X ? s * 0.95 : 0); if (P.roomAt(x, z)?.id !== here && this.world.canStand(x, z)) L.push({ d, x, z, yaw: Math.atan2(d.x - x, d.z - z), r: Math.hypot(d.x - q.x, d.z - q.z) }); } } L.sort((a, b) => a.r - b.r);
    for (const o of L.slice(0, 2)) { if (this.on) { if (!W.path(this.body.F.x, this.body.F.z, o.x, o.z)) continue; } else { const s = this.hide(5, 20, o.x, o.z); if (!s) continue; const n = s.way[1] || o; this.put(s.x, s.z, Math.atan2(n.x - s.x, n.z - s.z)); } return this.set('door', { door: o.d, x: o.x, z: o.z, yaw: o.yaw }); } if (this.on) this.set('leave'); return false;
  }
  // it has seen enough. It turns its back on you, and that is the lesson
  leaving(dt, A) {
    const b = this.body, W = this.world, F = b.F, q = this.P.pos, stage = this.facing; this.m = Math.max(0, this.m - dt * 0.6); this.eyes = null; if ((A.next = (A.next || 0) - dt) <= 0 && (!A.to || A.again)) { A.next = 0.7; A.again = false; const s = this.hide(8, 19, F.x, F.z, 1.5) || this.hide(6, 26, F.x, F.z, 0.9); if (s) A.to = { x: s.x, z: s.z }; }
    let r = 0; if (A.to) r = this.goTo(A.to.x, A.to.z, A.t < 3 && !A.fast ? 0.95 : A.fast ? 5 : 2.6, dt, 0.5); else if (this.d < 2.4) b.back(0.7, dt, W); else b.face(this.toYou(), dt, W); this.keepOff(); b.want(A.to ? (A.fast ? CHARGE : TROT) : NEUTRAL); if (A.to && !A.fast && A.t < 5 && this.los) { this.eyes = Object.assign(this.look(), { far: 2.95 }); b.want({ ...NEUTRAL, nose: 1.14, dip: 0.05, reach: 1, ears: 0.8, rate: 3 }); } if (r) { A.again = true; if (r === -1) A.to = null; }
    if (!stage && (A.t > 1.5 && this.hiddenAt(F.x, F.z) && this.hiddenAt(b.R.x, b.R.z) || A.t > 25 && !this.eyed && this.d > 5)) this.gone(); void q;
  }
  gone() { this.show(false); this.m = 0; if (this.state === 'cameo') return this.reset(); if (this.state === 'hunt' && this.rounds > 0) return void this.set('wait', { T: rnd(2.4, 5) * (1.35 - 0.7 * this.pressure) }); this.set('off'); if (this.state === 'hunt') this.state = this.guest ? 'guest' : 'quiet'; }

  // ---------- seen in passing ----------
  // from cover to cover, across what you are looking at
  crossing() {
    const p = this.P, q = p.pos, e = p.eye, W = this.world; let ways = 0; for (let n = 0; n < 24 && ways < 6; n++) { const a = p.yaw + PI + rnd(-0.75, 0.75), d = rnd(5.6, 15), x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d; if (!this.open(x, z) || W.blocked(e.x, e.y, e.z, x, 0.95, z, 'sight')) continue;
      const L = []; for (let i = 0; i < 26 && L.length < 6; i++) { const b = Math.random() * 6.283, r = rnd(1.6, 9), u = x + Math.cos(b) * r, v = z + Math.sin(b) * r; if (this.open(u, v) && this.hiddenAt(u, v)) L.push({ x: u, z: v }); }
      const good = []; for (const c of L) { if (good.length > 1 || ways > 5) break; if (good.length && Math.hypot(good[0].x - c.x, good[0].z - c.z) < 2) continue; ways++; const w = W.path(c.x, c.z, x, z); if (!w || this.nears(w, 3.6)) continue; let l = 0; for (let i = 1; i < w.length; i++) l += Math.hypot(w[i].x - w[i - 1].x, w[i].z - w[i - 1].z); if (l < 14) good.push(c); }
      if (good.length) return { s: good[0], m: { x, z }, e: good[1] || good[0] }; } return null; }      // with one hiding place only it looks out and goes back in
  cross(w, k) { this.put(w.s.x, w.s.z, Math.atan2(w.m.x - w.s.x, w.m.z - w.s.z)); this.harmless = true; this.set('pass', { w, k, i: 0, tall: this.level >= 2 && Math.random() < 0.5, stop: Math.random() < 0.3 + 0.5 * k ? rnd(1.1, 2.1) : 0 }); if (this.act.tall) this.act.stop = rnd(2.6, 3.8); }
  passing(dt, A) {
    const b = this.body, w = A.w, F = b.F; b.want(A.i && A.stop > 0 ? (A.tall ? TALL : PERK) : NOSE); if (!A.i) { if (this.goTo(w.m.x, w.m.z, 1.45, dt, 0.4) || A.t > 9) { A.i = 1; if (A.stop) this.snd('hound_snort', 0.8); } this.sniffing(dt); } else if (A.stop > 0) { A.stop -= dt; b.speed = damp(b.speed, 0, 8, dt); b.go(b.yaw, 0, dt, this.world); this.eyes = this.look(); } else { const r = this.goTo(w.e.x, w.e.z, this.d < 5 ? 3 : 1.7, dt, 0.35); if (r || A.t > 18) { if (this.hiddenAt(F.x, F.z) || A.t > 26) this.gone(); else this.set('leave'); } }
    if (this.d < 3.2 || A.end) { this.set('leave'); }
  }

  // ---------- as the second fear ----------
  visiting(dt) {
    const main = this.G.aliens.find(a => a !== this && a.active && !a.guest && a.state !== 'cameo'), busy = !!main && (main.state === 'hunt' || main.facing || main.state === 'grab'); if (this.state === 'guest') { if (busy) this.nextV = Math.max(this.nextV, 5); if ((this.nextV -= dt) < 0 && this.act.kind === 'off') { this.nextV = rnd(24, 42); this.pressure = 0.15 + 0.35 * this.guest; this.state = 'hunt'; this.rounds = 1; this.begin(); } }
    else if (this.state === 'hunt' && busy && !['come', 'leave', 'nose', 'brake'].includes(this.act.kind)) { this.calm(); this.state = 'guest'; } if (this.state === 'quiet') this.state = 'guest'; if (this.state === 'guest' && this.act.kind === 'wait') this.set('off'); }

  // ---------- the last corridor ----------
  // The rule is turned round. It walks at your heels as long as it sees your back; who looks round at it is what it has been hunting all night.
  face() { if (this.state === 'grab') return; this.show(false); this.undim(); this.ambBack(); super.face(); this.active = this.group.visible = true; if (this.E) this.unlit(); this.blank(); this.harmless = false; this.keepLamps(); this.pressure = 0.6; this.E = { s: 'wait', t: 0, n: 0, look: 0, still: 0 }; this.set('off'); }
  // While it hunts most lamps are out. A few are left, metres apart, and some of those are failing: it walks in and out of them. The torch has to do the rest
  dim() {
    const gap = [6.5, 7.5, 9, 10][this.level] || 7.5, q = this.P.pos, kept = [], L = this.world.lamps.filter(l => l.zone !== 'exit' && !l.dead); this.out = L.map(l => [l, l.goal, l.rate, l.flicker]); this.ownsLamps = true;
    for (const l of L.map(l => [Math.random() - (l.lost ? 0 : 0.35), l]).sort((a, b) => a[0] - b[0]).map(a => a[1])) if (Math.hypot(l.x - q.x, l.z - q.z) > 4.5 && kept.every(k => Math.hypot(k.x - l.x, k.z - l.z) > gap)) kept.push(l);
    this.kept = kept.map((l, i) => ({ l, f: l.lost || i % 3 === 1 ? 0.5 : 0 })); let n = 0; for (const l of L.sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))) { const k = this.kept.find(o => o.l === l); if (!k && l.goal > 0.2 && n++ < 2) this.G.audio.play('panel_die', { pos: V(l.x, l.y, l.z), gain: 0.8 }); l.goal = k ? (k.f ? 0.22 : 0.28) : 0; l.rate = k ? 5 : 16; l.flicker = k ? k.f : 0; }
  }
  // One lamp more, and it is always behind the animal: first you see what stands there black against it. It goes again when the animal does
  behind(dt) {
    const F = this.body.F, h = this.body.headAt, e = this.P.eye, k = this.act.kind, on = this.on && !this.harmless && (['stand', 'crawl', 'brake', 'nose', 'come'].includes(k) || k === 'lurk' && this.act.s > 0) || this.on && k === 'leave' && this.act.t < 3.5; if (!on) { if (this.stageL) { const l = this.stageL, q = this.kept.find(o => o.l === l); l.goal = q ? 0.25 : 0; l.flicker = q ? q.f : 0; l.rate = 6; this.stageL = null; } return; }
    if ((this.stT = (this.stT || 0) - dt) > 0) return; this.stT = 0.5; const ux = F.x - e.x, uz = F.z - e.z, ul = Math.hypot(ux, uz) || 1; if (this.stageL) { const l = this.stageL, d = Math.hypot(l.x - F.x, l.z - F.z); if (d < 6.5 && (l.x - F.x) * ux + (l.z - F.z) * uz > -0.2 * ul * d) return; this.stageL.goal = this.kept.some(o => o.l === l) ? 0.25 : 0; this.stageL = null; }
    let best = null, bs = 1e9; for (const [l] of this.out) { const dx = l.x - F.x, dz = l.z - F.z, d = Math.hypot(dx, dz) || 0.01, c = (dx * ux + dz * uz) / (d * ul); if (l.dead || d < 0.5 || d > 6 || c < 0.3 || this.world.blocked(F.x, 1.2, F.z, l.x, l.y - 0.06, l.z)) continue; const s = Math.abs(d - 1.9) + 2.2 * (1 - c); if (s < bs) { bs = s; best = l; } }
    if (best) { this.stageL = best; best.goal = 0.8; best.rate = 9; best.flicker = 0.6; this.G.audio.play('panel_on', { pos: V(best.x, best.y, best.z), gain: 0.5 }); for (const { l } of this.kept) if (l !== best && Math.hypot(l.x - e.x, l.z - e.z) < 3.6) l.goal = 0; } }
  // the one it stands under feels its temper
  failing() { const F = this.body.F; for (const { l, f } of this.kept) l.flicker = this.on && !this.harmless && Math.hypot(l.x - F.x, l.z - F.z) < 3 ? Math.max(f, 0.8 * this.m) : f; }
  undim() { if (!this.out) return; for (const [l, g, r, f] of this.out) if (!l.dead) Object.assign(l, { goal: g, rate: r, flicker: f }); this.out = this.kept = this.stageL = null; this.ownsLamps = false; }
  ambBack() { if (!this.amb) return; this.world.setAmbient(this.amb); this.amb = null; this.dk = 0; }
  keepLamps() { this.saved ||= this.world.lamps.filter(l => l.zone === 'exit').map(l => [l, l.goal, l.rate, l.flicker]); }
  lampsBack() { if (!this.saved) return; for (const [l, g, r, f] of this.saved) Object.assign(l, { goal: g, rate: r, flicker: f }); this.saved = null; }
  corridor(dt, t) {
    const E = this.E, p = this.P, q = p.pos, b = this.body, F = b.F, W = this.world, G = this.G, at = (x, y = 0.5) => V(x, y, 16.1), east = -Math.sin(p.yaw); E.t += dt; this.act.t += dt; this.eyes = null;
    if (E.s === 'wait') { // first it is behind the door you came through
      const D = [[0.8, 'hound_scrape', 1], [2.4, 'hound_sniff', 1], [4.2, 'hound_scrape', 1.3], [6.2, 'hound_sniff', 1.1], [11, 'hound_scrape', 1.2], [17, 'hound_sniff', 1]]; if (E.n < D.length && E.t > D[E.n][0]) { const s = D[E.n++]; this.snd(s[1], s[2], 1, at(26.1)); if (s[1] === 'hound_scrape' && E.n === 3) this.light(28, 0.75); }
      if (E.t > 2.2 && q.x > 31 && east > 0.25) { this.put(27.05, 16.1, PI / 2); E.s = 'heel'; E.t = 0; E.lead = 4; this.snd('hound_snort', 0.9); this.light(28, 0.8); } return; }
    if (E.s === 'done') { b.want(this.act.t < 1.2 ? NEUTRAL : TROT); if (this.act.t > 0.9) this.goTo(27.4, 16.1, this.act.t < 2.5 ? 1.1 : 1.7, dt, 0.5); this.m = 0; if (F.x < 28.4 && !E.out) { E.out = 1; this.light(null, 0); } this.keepOff(0.5); return; }
    const back = east > 0.35 || this.d > 14, dist = this.d, end = q.x > 39.6; if (!back && dist < 14) E.look += dt; else E.look = Math.max(0, E.look - dt * 1.5); const A = this.act;
    if (E.s === 'come') { // you looked too long, or you ran
      this.eyes = this.look(); if (A.t < 0.75) { b.face(this.toYou(), dt, W, 4); b.want(GATHER); return; } b.want(CHARGE); this.goTo(q.x, q.z, 7.2, dt, 0.6); E.ok = back && !this.run ? (E.ok || 0) + dt : 0; if (E.ok > 0.1 && dist < 3.1) { this.snd('hound_skid', 1.2); this.m = 0.45; E.s = 'heel'; E.brake = 0.5; } else if (dist < 1.42) this.catch(); else this.keepOff(); return; }
    this.m = clamp(this.m + (this.run ? 1.3 : !back && E.look > 0.7 ? 0.2 + 0.05 * E.look : -0.3) * dt); if (this.m >= 1) { E.s = 'come'; this.set('come'); this.snd('hound_dig', 1.3); return; }
    if (E.brake > 0) { E.brake -= dt; b.go(this.toYou(), 0, dt, W); b.want(SKID); this.keepOff(); return; }
    // the second time it lets you go on alone, a long way, and then it is there at once
    if (E.n < 90 && q.x > 32.6 && back) { E.n = 90; E.hold = 1; } if (E.hold && q.x > 34.3) { E.hold = 0; E.rush = 1; this.snd('hound_gallop', 1.1); } if (E.rush && dist < 2.4) { E.rush = 0; this.snd('hound_skid', 0.8); }
    // then it comes up beside you and goes with you to the shut door, until it is sure of you. Then its face is in the picture, an arm's length away, looking at you out of both eyes, and it is up to you to go on
    if (end && back) return this.door(dt, E); if (E.lit) this.unlit(); const near = back && !E.hold && !E.rush && this.m < 0.5 && !end && E.n === 90 && q.x > 34.6; E.by = damp(E.by || 0, near ? 1 : 0, near ? 1.6 : 2.6, dt);
    let want = NEUTRAL; const lead = E.n === 90 && !E.hold ? 1.5 : lerp(3.4, 2.1, ss(31, 34, q.x)); if (!back) { b.face(this.toYou(), dt, W); this.eyes = this.look(); want = E.tall && E.look < 1.6 ? TALL : { ...NEUTRAL, wide: 0.8, sway: 0.5, bris: ss(0.05, 0.8, this.m), ears: lerp(0.9, -1, ss(0.2, 0.7, this.m)), nose: lerp(0.8, 0.58, this.m), crouch: 0.5 * this.m, lowF: 0.13 + 0.15 * this.m }; if (dist < 1.5) b.back(1.1, dt, W); else if (E.look > 2 && dist > 2.3) this.goTo(q.x, q.z, 0.5, dt, 1.4); }
    if (E.shone && !(back && near && dist < 3.4)) { E.shone = 0; G.beams.free('hound'); }
    if (!back) ; else if (near && dist < 3.4) {
      const s = E.side ||= q.z > 16.4 ? -1 : 1, tx = q.x + 0.72 + 0.05 * Math.sin(E.t * 0.8), tz = clamp(q.z + s * 0.62, 15.40, 16.80), dx = tx - F.x, dz = tz - F.z, v = clamp(dx * 2.2 + this.pv, 0, 3.3); if (dx > 0.05 || this.pv > 0.3) b.go(Math.atan2(Math.max(0.5, dx), clamp(dz * 1.4, -0.5, 0.5)), v, dt, W); else b.face(PI / 2, dt, W, 1.2); b.shift(0, clamp(dz, -0.45 * dt, 0.45 * dt));
      want = { ...SMELL, nose: 1.36 + 0.03 * Math.sin(E.t * 1.7), dip: 0.05, sway: 0, wide: 0, jaw: 0.10 + 0.06 * Math.sin(E.t * 2.3), ears: -0.3, hr: s * 0.25, rate: 3 }; this.eyes = Object.assign(this.look(ss(-0.2, 0.3, F.x - q.x)), { far: 2.4 }); { const B = G.beams.claim('hound'), h = b.headAt; if (B) { E.shone = 1; B.aim([q.x + 0.1, 2.45, 16.1 - s * 0.7], [h.x - 0.08, h.y, h.z - s * 0.08], { angle: 0.40, power: 9, distance: 5, decay: 1.4, color: 0xeef2e6, penumbra: 0.9 }); B.flicker = 0.3; B.set(ss(-0.1, 0.5, F.x - q.x), 6); } }      // a little of the lamp, on its face if (!E.first && dx < 0.25) { E.first = 1; this.snd('hound_sniff', 1.5); p.kick(0.004, 0, 0.004); }
    } else if (E.hold) { b.face(this.toYou(), dt, W); this.eyes = this.look(); want = PERK; } else if (dist > lead + (E.go ? 0 : 0.35)) { E.go = 1; this.goTo(q.x, q.z, E.rush ? 6.2 : clamp((dist - lead) * 1.6 + this.pv, 0.4, 2.4), dt, 0.9); want = NOSE; } else { E.go = 0; b.face(this.toYou(), dt, W); want = dist < 2 ? SMELL : NOSE; }
    this.keepOff(back ? lerp(CLEAR, 0.5, ss(0, 0.6, E.by)) : 0.7); b.want(want); this.sniffing(dt, end ? 0.45 : 0.8); if (back && !this.run) { if (this.pv > 0.3 && dist < 14) this.faced = Math.min(0.72, this.faced + this.pv * dt * 0.075); } else this.faced = Math.max(0, this.faced - 0.03 * dt);
    const n = [28, 31.4, 34.8, 38.2].reduce((a, x) => (F.x > x - 0.9 ? x : a), 28); this.light(n, 0.6); for (const l of W.lamps) if (l.zone === 'exit' && l.goal > 0) l.goal = lerp(0.6, 0.22, E.by);
  }
  // The shut door. It is not beside you any more. The torch fails, a lamp comes on somewhere behind you both, and on the door in front of you its shadow gets up, until it is taller than you are. Do not turn round
  door(dt, E) {
    const p = this.P, q = p.pos, b = this.body, F = b.F, W = this.world, G = this.G, tx = q.x - 1.5, s = E.side ||= q.z > 16.4 ? -1 : 1, was = E.still; E.by = 0; E.hold = E.rush = 0; if (E.shone) { E.shone = 0; if (!E.lit) G.beams.free('hound'); } let want = { ...NEUTRAL, nose: 0.9, sniff: 0.6 };
    if (F.x > tx + 0.12) { b.back(F.x > q.x - 0.6 ? 1.9 : 0.9, dt, W); if (F.x > q.x - 0.8) b.shift(0, clamp(clamp(q.z + s * 0.62, 15.4, 16.8) - F.z, -0.6 * dt, 0.6 * dt)); this.keepOff(0.5); } else { if (F.x < tx - 0.35) this.goTo(tx, clamp(16.1 + s * 0.04, 15.5, 16.7), 1.6, dt, 0.2); else { b.face(PI / 2, dt, W, 1.2); b.shift(0, clamp(16.1 + s * 0.04 - F.z, -0.4 * dt, 0.4 * dt)); } this.keepOff(0.9); }
    E.still = this.pv < 0.3 && this.d < 2.4 ? E.still + dt : 0; const e = E.still; if (e > 0.4) this.faced += dt * (this.faced < 0.7 ? 0.14 : 0.040); this.light(-1, 0);
    if (e > 0.5 && !E.torch && p.torchOn) { E.torch = 1; p.torchOn = false; G.audio.play('torch_click', { gain: 0.35, rate: 0.75 }); } if (e > 0.9 || E.lit) { const B = G.beams.claim('hound'); if (B) { if (!E.lit) { E.lit = 1; G.audio.play('panel_on', { pos: V(31.4, 2.4, 16.1), gain: 0.9 }); } B.aim([29.4, 2.28, 16.1 + s * 0.05], [42, 1.35, 16.1 + s * 0.1], { angle: 0.13, power: 42, distance: 26, decay: 0.8, color: 0xf2f4ea, penumbra: 0.7 }); B.flicker = 0.25; B.set(1, 7); } }
    if (e > 1.9) { want = { ...TALL, nose: 1.88, dip: -0.05, wide: 0.7, hy: 1.45 * s, jaw: 0.04 + 0.40 * ss(4.6, 7.5, e), ears: 0.6, rate: 1.5 }; E.tall = 1; } else E.tall = 0; for (const [t, n, g, r] of [[1.9, 'hound_dig', 0.5, 0.8], [3.6, 'hound_sniff', 1.5, 0.9], [5.4, 'hound_sniff', 1.6, 0.82], [7.2, 'hound_snort', 1, 0.8]]) if (was < t && e >= t) { this.snd(n, g, r); if (t > 5 && t < 6) p.kick(0.005, 0, 0.009); }
    b.want(want); if (this.faced >= 1) { this.m = 0; this.unlit(); E.s = 'done'; this.set('leave'); this.snd('hound_snort', 0.8, 0.85); this.snd('hound_dig', 0.6, 0.8); } }
  unlit() { const E = this.E; if (E.lit) { this.G.beams.free('hound'); E.lit = 0; } if (E.torch) { E.torch = 0; this.P.torchOn = true; } }
  // Only the lamp over it burns: the one you have just left goes out when it has passed, and it brings its light with it
  light(x, k) { const E = this.E; if (E.lamp === x) return; E.lamp = x; for (const l of this.world.lamps) { if (l.zone !== 'exit') continue; const on = x !== null && Math.abs(l.x - x) < 0.8; l.goal = on ? k : 0; l.rate = on ? 14 : 9; l.flicker = on ? 0.35 : 0; if (on) this.G.audio.play('panel_on', { pos: V(l.x, l.y, l.z), gain: 0.7 }); } }

  // ---------- caught ----------
  // It does not tear. It takes you by the coat, lays you down, looks at what it has, and brings you back
  catch() { if (this.state === 'grab' || this.facing && this.faced >= 1) return; if (this.guest) return this.bite(); const p = this.P, C = this.G.camera; this.K = { t: 0, y: p.eye.y, yaw: C.rotation.y, pitch: C.rotation.x, x: p.eye.x, z: p.eye.z, v: this.took++ % 3 }; super.catch(); if (this.state !== 'grab') return; if (!this.on) this.put(p.pos.x + Math.sin(p.yaw) * 1.2, p.pos.z + Math.cos(p.yaw) * 1.2, p.yaw); for (const [l] of this.out || []) if (!l.dead) { l.goal = l === this.stageL ? 0.3 : 0; l.rate = 10; }      // nothing burns but the torch you have dropped
    this.set('bite'); this.snd('hound_teeth', 1.3); this.G.audio.hush(1.8); }
  grab(dt) {
    const K = this.K, t = K.t += dt, G = this.G, C = G.camera, b = this.body, F = b.F, q = this.P.pos, W = this.world, fall = ss(0.05, 0.5, t), drag = ss(0.85, 1.2, t), calm = G.settings.calm; if (drag > 0) { const s = 1.5 * drag * dt, y = this.toYou(); b.back(1.5 * drag, dt, W); W.move(q, -Math.sin(y) * s, -Math.cos(y) * s, 0.25, 0.4); K.x += (q.x - K.x) * 0.5; K.z += (q.z - K.z) * 0.5; } else b.face(this.toYou(), dt, W, 5); const d = Math.hypot(F.x - q.x, F.z - q.z), near = ss(1.0, 1.5, t), need = lerp(1.38, 0.98, ss(0.3, 0.9, t)) - 0.14 * near; if (d < need || d > need + 0.05) { const k = (need - d) / (d || 1) * Math.min(1, dt * 9); b.shift((F.x - q.x) * k, (F.z - q.z) * k); }
    b.want({ ...NEUTRAL, lowF: 0.34, lowR: 0.04, up: K.v === 1 && t < 0.42 ? 1 : 0, nose: lerp(1.0, 0.54, fall) - 0.10 * near, dip: 0.5, reach: 1, jaw: 0.10 + 0.62 * ss(0.95, 1.4, t), bris: 0.8, ears: -0.6, sniff: 0.9, crouch: 0.6, wide: 0.6, twist: [0, 0.5, 2.6][K.v] * ss(0.35, 1.0, t), rate: 9 });
    const h = b.headAt, yaw = Math.atan2(-(h.x - q.x), -(h.z - q.z)), sh = calm ? 0 : 0.012 * drag; C.rotation.y = K.yaw + wrap(yaw - K.yaw) * ss(0, 0.32, t); C.rotation.x = lerp(K.pitch, clamp(Math.atan2((h.y + b.nose.y) / 2 + 0.03 - lerp(K.y, 0.38, fall), Math.hypot(h.x - q.x, h.z - q.z) - 0.1), -0.3, 0.75), fall) + 0.10 * Math.sin(t * 9) * (1 - fall) * (calm ? 0.3 : 1); C.rotation.z = 0.32 * Math.sin(PI * clamp(t / 0.55)) + 0.12 * fall + sh * Math.sin(t * 31); C.position.set(q.x, lerp(K.y, 0.38, fall) + sh * Math.sin(t * 23), q.z); C.updateMatrixWorld(true); this.eyes = { x: q.x, y: C.position.y, z: q.z, k: 1 };
    const B = t > 0.3 && G.beams.claim('hound'); if (B) { const y = C.rotation.y; B.aim([q.x - Math.cos(y) * 0.4, 0.09, q.z + Math.sin(y) * 0.4], [h.x, h.y - 0.05, h.z], { angle: 0.6, power: 2.4, distance: 2.3, decay: 2, color: 0xfff5ec, penumbra: 0.9 }); B.set(1, 12); }      // the torch in the hand you fell on still burns
    this.touched = true; G.fx.dread = 0.6; G.fx.breath = 0.5 * fall; G.fx.shake = calm ? 0 : 0.45 * (ss(0.36, 0.44, t) * ss(0.75, 0.5, t)) + 0.15 * drag; if (t > 0.42 && !K.down) { K.down = 1; G.audio.play('bodyfall', { gain: 0.8 }); if (this.P.torchOn) { K.torch = 1; this.P.torchOn = false; } } if (t > 0.9 && !K.s) { K.s = 1; this.snd('hound_sniff', 1.4); }
  }

  // ---------- what is heard and seen of it ----------
  tap(L, v) { if (!this.on) return; const f = L.foot.p, r = P.roomAt(f.x, f.z), soft = r?.step === 'carpet', k = clamp(0.35 + v * 0.16) * (soft ? 0.5 : 1) * (this.facing ? 1.7 : 1); this.G?.audio.play('hound_claw', { pos: V(f.x, 0.03, f.z), gain: k * (L.fore ? 1 : 0.8), rate: (soft ? 0.82 : 1) * rnd(0.93, 1.08) }); if (this.floor.rise > 0.5 && heap(f.x, f.z) > 0.01) this.G?.audio.play('hound_paper', { pos: V(f.x, 0.05, f.z), gain: 0.5 * k }); }
  sniffing(dt, every = 1.1) { if ((this.snT -= dt) < 0) { this.snT = every * rnd(0.9, 1.7) + 0.5; this.snd('hound_sniff', this.d < 3 ? 1 : 0.75, rnd(0.95, 1.06)); } }
  picture(dt, G) {
    const b = this.body, h = b.headAt, p = this.P; if (this.on) { b.far(this.d); let s = 0; if (p.torchOn && this.los) { const e = p.eye, f = G.camera.getWorldDirection(this._f ||= V()), dx = h.x - e.x, dy = h.y - e.y, dz = h.z - e.z, l = Math.hypot(dx, dy, dz) || 1; s = ss(0.84, 0.97, (dx * f.x + dy * f.y + dz * f.z) / l) * clamp(1.5 - l / 16); } if (this.E?.shone) s = Math.max(s, 0.7); const lie = this.act.kind === 'crawl' && this.los ? 1 : 0; if (lie) s = Math.max(s, 0.45);      // under the desks its eyes are all there is of it
      b.U.uShine.value = damp(b.U.uShine.value, 0.05 + s * lerp(1.6, 26, ss(1.5, 8, this.d)), 14, dt); if (this.breath === null || this.breath === undefined) this.breath = G.audio.voice?.('hound_breath', V(h.x, h.y, h.z), { gain: 0.4 }) || false; if (this.breath) { this.breath.move?.(h); this.breath.gain?.(0.3 + 0.7 * b.panting + 0.3 * this.m + (this.facing ? 1.1 * ss(4.5, 1, this.d) : 0)); } }
    b.U.uFar.value = Math.max(ss(1.6, 7.5, this.d), this.on && this.act.kind === 'crawl' ? 0.9 : 0); { const W = this.world, k = this.dk = damp(this.dk || 0, this.out ? 1 : 0, 1.6, dt); if (this.out && !this.amb) this.amb = { moon: W.amb.moon, hemi: W.amb.hemi, env: W.amb.env }; if (this.amb) { if (!this.out && k < 0.01) this.ambBack(); else { const a = this.amb, f = 1 - 0.93 * k; W.setAmbient({ moon: a.moon * f, hemi: a.hemi * f, env: a.env * f }); } } }      // less of the city through the blinds too, or the camera opens up until a dark room looks like a lit one
    if (this.guest || this.state === 'cameo' || this.state === 'grab') return; const live = this.on && !this.harmless && this.act.kind !== 'leave', k = live ? ss(13, 3, this.d) : 0, m = live ? this.m : 0; this.dr = damp(this.dr || 0, 0.6 * k + 0.35 * m, 3, dt); this.fd = damp(this.fd || 0, this.out ? 0.16 : 0, 1.2, dt); if (this.fd > 0.004) { this.touched = true; G.fx.fade = Math.max(G.fx.fade, this.fd); }      // the camera opens up for whatever is dark; this is what keeps black black
    if (this.dr > 0.004 || live || this.fd > 0.004) { this.touched = true; G.fx.dread = this.dr; G.fx.breath = 0.4 * ss(0.5, 1, m); G.audio.set('o_fear', clamp(0.35 * k + 0.6 * m)); } else this.picture0();
  }
  update(dt, t, G) {
    super.update(dt, t, G); if (!this.active) return; if (this.later) { for (const l of this.later) if (this.age >= l[0]) { l[0] = 1e9; l[1](); } if (this.later.every(l => l[0] > 1e8)) this.later = null; }
    if (this.state === 'hunt' && !this.guest) { if (!this.out) this.dim(); this.failing(); this.behind(dt); } else if (this.out && this.state !== 'grab') this.undim();
    this.watch(dt); this.floor.update(dt); if (this.state === 'grab') this.grab(dt); else if (this.facing) this.corridor(dt, t); else { if (this.guest) this.visiting(dt); this.think(dt); if (!this.active) return; this.folded(); }
    if (this.on) { this.body.update(dt, this.eyes); const F = this.body.F, h = this.body.headAt; Object.assign(this.pos, { x: F.x, y: 0, z: F.z, level: 0 }); this.yaw = this.body.yaw; this.head.copy(h); } this.pose = this.act.kind; this.picture(dt, G);
  }
}
