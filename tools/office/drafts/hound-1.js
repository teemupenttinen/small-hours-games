// Being hunted. An animal nobody has a name for: as high as your chest, legs with one joint too many, both eyes in front, no voice at all. What you hear is its claws and its nose.
// It lives by scent and by movement. It walks along where you have walked, it goes round a desk island to be there before you, and then it stands in front of you.
//   Face it and go backwards, slowly: it only follows, and after a while it has seen enough. Turn your back on it, or run, and it comes; nothing on this floor is faster.
//   Even then: whoever stops and faces it in time sees it brake a hand's breadth away. The rule is learnt from that, not from a text.
// Its night: 1 claw marks at the foot of the doors, hair, wet tracks from the water cooler. 2 torn chairs, shredded paper, a nest of coats under your desk. 3 a kennel: paper to the ankles, trodden runs through it, door frames gnawed through.
// The last corridor turns the rule round: it wants your back. Three times: walk away from it, walk away from it again, and stand still at a shut door with its nose at your hand.
// For the story: ownsLamps is never set; states 'quiet' | 'hunt' | 'face' | 'grab' | 'cameo'. Reads: act.kind (what it is doing), m (its temper 0..1, at 1 it comes), rounds (meetings left in this hunt).
// The body is baked by tools/office/hound-body.mjs, the marks on doors and floor by tools/office/hound-marks.mjs.
import * as THREE from 'three';
import { Fear } from './base.js';
import * as P from '../plan.js';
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
  c = mix(c, vec3(.27,.258,.236), smoothstep(.70,.35,p.y)*.5); c = mix(c, vec3(.30,.29,.27), smoothstep(.98,1.12,p.z)*.45); return mix(c, vec3(.05,.042,.034), smoothstep(.16,.0,p.y)*.6); }`;
const uni = v => ({ value: v });
function hideMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide }); m.name = 'hound hide';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 info; attribute vec3 flow; attribute float ao; uniform float uBr, uFlare; varying vec3 vR, vRn, vF, vLk; varying vec4 vI; varying float vAo; varying mat3 vSM;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvSM = mat3(modelViewMatrix)*mat3(skinMatrix); vLk = normalize(vSM*flow);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vR = position; vRn = normal; vF = flow; vI = info; vAo = ao; { float cage = smoothstep(-.30,-.10,position.z)*smoothstep(.36,.20,position.z)*smoothstep(.78,.90,position.y)*smoothstep(.02,.07,abs(position.x)); transformed += normal*cage*uBr*.012; if(info.z < .1) transformed += normal*info.w*uFlare*.0042; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uShine, uLid, uWet; varying vec3 vR, vRn, vF, vLk; varying vec4 vI; varying float vAo; varying mat3 vSM; vec3 hSl; float hRo, hSp; vec3 hGlow; ${COAT}
// short hair lying flat: noise drawn out along the way it grows
float lay(vec3 p, vec3 f, vec3 s){ return hN(vec3(dot(p,s)*260., dot(p,f)*34., dot(p,vRn)*60.+hN(p*30.)*3.))*.65+hN(vec3(dot(p,s)*520.+9., dot(p,f)*60., 3.))*.35; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float kind = floor(vI.z*6.375+.5); vec3 n = normalize(vRn), f = normalize(vF), s = normalize(cross(f, n)); float fine = hN(vR*220.), mid = hN(vR*60.); hSl = vec3(0.); hGlow = vec3(0.); hSp = 1.; vec3 c;
  if(kind < .5){ float bare = clamp(max(vI.y, bald(vR)*smoothstep(.55,.95,vR.y)*step(vR.z,.62)*.85), 0., 1.), a = lay(vR, f, s), b = lay(vR+s*.0016, f, s);
    vec3 skin = mix(vec3(.115,.088,.080), vec3(.190,.142,.126), mid*.6+fine*.4); skin = mix(skin, vec3(.020,.018,.018), max(smoothstep(.36,.40,(vR.z-.79)*.967-(vR.y-1.21)*.253), vI.y*.75)); skin *= .75+.5*hN(vR*vec3(300.,300.,90.));
    c = mix(coat(vR)*mix(.35,1.35,a), skin, bare); hSl = s*(b-a)*2.6*(1.-bare)+bare*(vec3(fine,mid,hN(vR*221.+7.))-.5)*.5; hRo = mix(.78, mix(.52,.24,uWet*vI.y), bare); hSp = mix(.35, 1., vI.y); }
  else if(kind < 1.5){ c = mix(vec3(.030,.025,.021), vec3(.085,.070,.052), smoothstep(.3,.8,hN(vR*vec3(90.,90.,20.)))); hRo = .42; }
  else if(kind < 2.5){ c = mix(vec3(.25,.20,.12), vec3(.46,.41,.30), fine*.4+.6*mid); hRo = .35; }
  else if(kind < 3.5){ // the eye: nearly black, wet; the ring round the pupil is only just there. In a beam the back of it throws the light straight home
    float t = vI.w, st = hN(vec3(vR.xy*900., 1.)); c = mix(vec3(.004), mix(vec3(.050,.036,.018), vec3(.018,.012,.007), smoothstep(.36,.52,t)), smoothstep(.23,.27,t)); c = mix(c, vec3(.05,.038,.034), smoothstep(.50,.62,t)); hRo = .06;
    vec3 v = normalize(vViewPosition); float home = pow(clamp(dot(vLk, v), 0., 1.), 5.); hGlow = vec3(.86,1.,.80)*uShine*home*smoothstep(.34,.20,t)*(.75+.5*st); float up = dot(n, normalize(vec3(0.,.967,.253))); float lid = step(1.-2.05*uLid, up); c = mix(c, vec3(.045,.036,.034), lid); hRo = mix(hRo, .6, lid); hGlow *= 1.-lid; }
  else if(kind < 4.5){ c = mix(vec3(.050,.020,.020), vec3(.105,.045,.040), mid); hRo = .22; hSl = (vec3(fine,mid,fine)-.5)*.5; }
  else { float vein = smoothstep(.06,.0,abs(hN(vR*vec3(38.,38.,38.)+2.)-.5)); c = mix(vec3(.105,.078,.070), vec3(.175,.130,.115), mid); c = mix(c, vec3(.060,.035,.034), vein*.6); c = mix(c, coat(vR)*.8, .45*smoothstep(.35,.7,hN(vR*90.))); hRo = .8; hSl = (vec3(fine,mid,hN(vR*200.+5.))-.5)*.8; hSp = .4; }
  diffuseColor.rgb = c*mix(.30,1.,vAo); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hRo;').replace('#include <normal_fragment_maps>', 'normal = normalize(normal+vSM*hSl*.6*faceDirection);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += hGlow;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ float o = mix(.25,1.,vAo); reflectedLight.directDiffuse *= o; reflectedLight.directSpecular *= o*hSp; reflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= vAo*vAo*hSp; }`);
  };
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
  transformed += d*L*hair.y+s*hair.x*(.0011+.0011*r2)*uFat*(1.-hair.y)+n*.0006-f*hair.y*hair.y*L*.0; vH = vec4(hair.y, r, r2, ao); vR = position; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vH; varying vec3 vR; ${COAT}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ if(bald(vR)*smoothstep(.55,.95,vR.y)*step(vR.z,.62) > .35+.6*vH.y) discard; vec3 c = coat(vR)*mix(.45,1.55,vH.x)*(.65+.8*vH.z); c = mix(c, vec3(.42,.41,.385), step(.86,vH.y)*.55*vH.x); diffuseColor.rgb = c*mix(.35,1.,vH.w); }')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float o = mix(.35,1.,vH.w)*mix(.55,1.,vH.x); reflectedLight.directDiffuse *= o; reflectedLight.indirectDiffuse *= o; reflectedLight.directSpecular *= .35*o; reflectedLight.indirectSpecular *= .3*o; }');
  };
  m.customProgramCacheKey = () => 'hound-hair'; return m;
}

// ---------- geometry ----------
const HAIRS = 34000;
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
    const S = this.S = shapes(buf); this.U = { uBr: uni(0), uFlare: uni(0), uShine: uni(0), uLid: uni(0), uWet: uni(1), uBris: uni(0), uFat: uni(1), uT: uni(0) };
    this.names = S.meta.bones.map(b => b[0]); this.B = {}; const list = [], inv = []; for (const [n, , p, e] of S.meta.bones) { const b = new THREE.Bone(); b.name = n; b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; const at = V(...p); this.B[n] = { b, at, end: V(...e), p: at.clone(), q: Q(), d: V(...e).sub(at).normalize() }; list.push(b); inv.push(new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2])); }
    this.group = new THREE.Group(); this.group.name = 'hound'; const sk = this.skel = new THREE.Skeleton(list, inv); this.mats = [hideMaterial(this.U), hairMaterial(this.U)]; this.hide = new THREE.SkinnedMesh(S.hide, this.mats[0]); this.hair = new THREE.SkinnedMesh(S.hair, this.mats[1]);
    for (const m of [this.hide, this.hair]) { m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); } this.hide.castShadow = true; const n = S.hide.index.count; this.hide.onBeforeShadow = (r, o, c, sc) => { if (sc.isOrthographicCamera) o.geometry.setDrawRange(0, 0); }; this.hide.onAfterShadow = (r, o) => o.geometry.setDrawRange(0, n);     // none by the moon: its shadows are drawn once and kept
    this.leg = {}; for (const l of LEGS) { const s = l[1], c = CH[l[0]].map(k => this.B[k + s]), root = c[0].at, L = V().subVectors(c[4].at, root), u = L.clone().normalize(), w = V(0, 0, 1).addScaledVector(u, -u.z).normalize(), len = [], ang = []; for (let i = 0; i < 4; i++) { const v = V().subVectors(c[i + 1].at, c[i].at); len.push(v.length()); ang.push(Math.atan2(v.dot(w), v.dot(u))); } this.leg[l] = { l, s: s === 'L' ? 1 : -1, fore: l[0] === 'F', c, len, ang, sum: len.reduce((a, b) => a + b), foot: { p: V(), from: V(), to: V(), u: 1, dur: 0.3, lift: 0.1, y: 0, tip: 0, yaw: 0, yaw0: 0, h: V() } }; }
    this.F = { x: 0, y: 0, z: 0 }; this.R = { x: 0, y: 0, z: 0 }; this.vx = this.vz = 0; this.speed = 0; this.phase = 0; this.t = Math.random() * 50; this.yaw = 0; this.bend = 0; this.step = null; this.off = [...GAIT.walk]; this.nose = V(); this.headAt = V(); this.earT = [0, 0]; this.ear = [0, 0]; this.nextEar = 1; this.lid = 0; this.nextLid = 3; this.sn = 0; this.tail = [0, 0, 0, 0]; this.lastYaw = 0; this.panting = 0;
    // what the body should be doing (w) and is doing (c). low: how far shoulders / hips sink; nose: how high it carries its nose; dip: how steeply the head points down; hy, hr: head turned, tilted; bris: hackles; ears -1 flat .. 1 up; reach 0..1: how far the neck is stretched; side: leans; sniff: how busy the nose is
    this.w = { lowF: 0.10, lowR: 0.06, nose: 0.92, dip: 0.35, hy: 0, hr: 0, bris: 0, ears: 0, jaw: 0, reach: 0.9, side: 0, sniff: 0.2, crouch: 0, rate: 4 }; this.c = { ...this.w };
  }
  want(o) { Object.assign(this.w, o); }
  home(L, out) { const a = L.fore ? this.F : this.R, y = L.fore ? this.yaw + this.bend * 0.5 : this.yaw - this.bend * 0.5, sy = Math.sin(y), cy = Math.cos(y), lx = L.s * (L.fore ? 0.122 : 0.114) * (1 + 0.35 * this.c.crouch), lz = L.fore ? -0.02 + 0.05 * this.c.crouch : 0.0 - 0.07 * this.c.crouch; return out.set(a.x + cy * lx + sy * lz, 0, a.z - sy * lx + cy * lz); }
  // put it somewhere, standing
  land(x, z, yaw) { this.F.x = x; this.F.z = z; this.R.x = x - Math.sin(yaw) * WB; this.R.z = z - Math.cos(yaw) * WB; this.yaw = this.lastYaw = yaw; this.speed = this.vx = this.vz = 0; this.bend = 0; for (const l of LEGS) { const f = this.leg[l].foot; this.home(this.leg[l], f.p); f.p.x += rnd(-0.03, 0.03); f.p.z += rnd(-0.05, 0.05); f.from.copy(f.p); f.to.copy(f.p); f.u = 1; f.yaw = f.yaw0 = yaw; f.y = f.tip = 0; } Object.assign(this.c, this.w); }
  shift(dx, dz) { for (const q of [this.F, this.R]) { q.x += dx; q.z += dz; } for (const l of LEGS) { const f = this.leg[l].foot; for (const v of [f.p, f.from, f.to]) { v.x += dx; v.z += dz; } } }
  // go towards a direction (yaw), at a speed. It cannot go sideways: shoulders first, hips after
  go(dir, speed, dt, W) {
    const acc = speed > this.speed ? (speed > 4 ? 13 : 3.2) : 15, off = wrap(dir - this.yaw), k = Math.abs(off) > 1.1 ? 0.55 : 1; this.speed += clamp(speed * k - this.speed, -acc * dt, acc * dt); const a = this.yaw + clamp(off, -1.25, 1.25), d = this.speed * dt; this.F.x += Math.sin(a) * d; this.F.z += Math.cos(a) * d; this.drag(W, this.speed > 4 ? 0.17 : 0.2); this.bend = damp(this.bend, clamp(off, -0.8, 0.8) * 0.75, 6, dt);
  }
  face(yaw, dt, W, rate = 1.9) { const off = wrap(yaw - this.yaw), s = clamp(off * 2.6, -rate, rate) * dt; this.speed = damp(this.speed, 0, 9, dt); const a = this.yaw + s, h = 0.35; const mx = lerp(this.R.x, this.F.x, h), mz = lerp(this.R.z, this.F.z, h); this.F.x = mx + Math.sin(a) * WB * (1 - h) + Math.sin(this.yaw) * this.speed * dt; this.F.z = mz + Math.cos(a) * WB * (1 - h) + Math.cos(this.yaw) * this.speed * dt; this.R.x = mx - Math.sin(a) * WB * h; this.R.z = mz - Math.cos(a) * WB * h; this.drag(W, 0.19); this.bend = damp(this.bend, clamp(off, -0.7, 0.7) * 0.5, 5, dt); }
  back(speed, dt, W) { this.speed = damp(this.speed, 0, 9, dt); const sx = Math.sin(this.yaw) * speed * dt, sz = Math.cos(this.yaw) * speed * dt; this.R.x -= sx; this.R.z -= sz; this.F.x -= sx; this.F.z -= sz; W?.move(this.R, 0, 0, 0.2, 1.2); let dx = this.F.x - this.R.x, dz = this.F.z - this.R.z, l = Math.hypot(dx, dz) || 1; this.F.x = this.R.x + dx / l * WB; this.F.z = this.R.z + dz / l * WB; W?.move(this.F, 0, 0, 0.19, 1.2); this.yaw = Math.atan2(this.F.x - this.R.x, this.F.z - this.R.z); this.bend = damp(this.bend, 0, 5, dt); }
  drag(W, r) { const F = this.F, R = this.R; W?.move(F, 0, 0, r, 1.2); for (let i = 0; i < 2; i++) { const dx = F.x - R.x, dz = F.z - R.z, l = Math.hypot(dx, dz) || 1; R.x = F.x - dx / l * WB; R.z = F.z - dz / l * WB; W?.move(R, 0, 0, r * 0.9, 1.2); } this.yaw = Math.atan2(F.x - R.x, F.z - R.z); }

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
    const yF = YC - c.lowF + bob + 0.05 * run * Math.sin(ph) - 0.03 * run + 0.004 * br, yR = YP - c.lowR + bob * 0.8 - 0.05 * run * Math.sin(ph) - 0.06 * run + 0.002 * br, pitch = Math.atan2((YP - yR) * -1 + (YC - yF), WB), sway = 0.018 * amp * Math.sin(ph) + 0.010 * Math.sin(t * 0.47) * (1 - amp) + c.side;
    const qC = turn(pitch - fl * 0.55, this.yaw + this.bend * 0.5, sway, this._qC ||= Q()), qP = turn(pitch + fl, this.yaw - this.bend * 0.5, -sway * 0.8 + 0.03 * amp * Math.sin(ph + 0.5), this._qP ||= Q()), aC = (this._aC ||= V()).set(F.x + Math.cos(this.yaw) * sway * 0.6, yF, F.z - Math.sin(this.yaw) * sway * 0.6), aP = (this._aP ||= V()).set(R.x, yR, R.z);
    const C = (at, out) => out.set(at.x, at.y - YC, at.z - FZ).applyQuaternion(qC).add(aC), H = (at, out) => out.set(at.x, at.y - YP, at.z - RZ).applyQuaternion(qP).add(aP), N = this.B, chest = N.chest, pel = N.pelvis, sp = N.spine;
    chest.q.copy(qC); C(chest.at, chest.p); pel.q.copy(qP); H(pel.at, pel.p); C(sp.at, _a); H(sp.at, _b); sp.p.addVectors(_a, _b).multiplyScalar(0.5); sp.q.copy(qC).slerp(qP, 0.5);
    this.neck(dt, qC, C, look); this.tailTo(dt, H, qP, v);
    for (const l of LEGS) this.legTo(this.leg[l], L => (L.fore ? C : H), L => (L.fore ? qC : qP));
    for (const n of this.names) { const b = N[n]; b.b.matrixWorld.compose(b.p, b.q, ONE); } this.skel.update();
  }
  // neck and head: the nose is wanted at a height, the head at a slope and a turn; the neck does what is needed for it
  neck(dt, qC, C, look) {
    const { c, B: N } = this, t = this.t; let hy = c.hy, dip = c.dip; if (look) { const e = this.headAt; const a = Math.atan2(look.x - e.x, look.z - e.z), d = Math.hypot(look.x - e.x, look.z - e.z); hy = clamp(wrap(a - this.yaw - this.bend * 0.5), -1.35, 1.35); dip = clamp(Math.atan2(e.y - look.y, d), -0.6, 1.0) * (look.k ?? 1) + dip * (1 - (look.k ?? 1)); }
    this.hy = damp(this.hy ?? hy, hy, 5, dt); this.dip = damp(this.dip ?? dip, dip, 5, dt); hy = this.hy + 0.02 * Math.sin(t * 0.9) + 0.012 * Math.sin(t * 2.3); dip = this.dip + 0.014 * Math.sin(t * 1.3) + c.sniff * 0.05 * Math.sin(this.sn * 0.5);
    const n1 = N.neck1, n2 = N.neck2, h = N.head, base = this.yaw + this.bend * 0.5; C(n1.at, n1.p); const HL = 0.434, NL = 0.405 * lerp(0.75, 1, c.reach), yb = c.nose + HL * Math.sin(dip) + 0.01 * Math.sin(t * 0.7), s = clamp((yb - n1.p.y) / NL, -0.97, 0.97), el = Math.asin(s), arch = 0.18 + 0.35 * (1 - c.reach) + 0.25 * clamp(-s);
    // rest slopes of the two neck bones and the skull (up is negative about x)
    const r1 = Math.atan2(n2.at.y - n1.at.y, n2.at.z - n1.at.z), r2 = Math.atan2(h.at.y - n2.at.y, h.at.z - n2.at.z), r3 = 0.2559; turn(r1 - (el + arch), base + hy * 0.38, 0, n1.q); n2.p.copy(n2.at).sub(n1.at).applyQuaternion(n1.q).add(n1.p); turn(r2 - (el - arch), base + hy * 0.72, c.hr * 0.4, n2.q); h.p.copy(h.at).sub(n2.at).applyQuaternion(n2.q).add(n2.p); turn(dip - r3, base + hy, c.hr + 0.02 * Math.sin(t * 0.6), h.q);
    const set = (n, par, q) => { const b = N[n], a = N[par]; b.p.copy(b.at).sub(a.at).applyQuaternion(a.q).add(a.p); b.q.copy(a.q).multiply(q); return b; }; set('jaw', 'head', turn(c.jaw + 0.012 * this.panting * Math.sin(this.brp), 0, 0, _q));
    // ears: each for itself, and they flick
    if ((this.nextEar -= dt) < 0) { this.nextEar = rnd(0.7, 3.8); this.earT[Math.random() < 0.5 ? 0 : 1] = rnd(-0.5, 0.45); } for (const i of [0, 1]) { this.earT[i] *= Math.exp(-2.2 * dt); const l = this.ear[i]; this.ear[i] = damp(l, c.ears + this.earT[i], 16, dt); const s2 = i ? 'R' : 'L', m = i ? -1 : 1, e = this.ear[i], sp2 = (this.ear[i] - l) / Math.max(dt, 1e-3); set('ear' + s2, 'head', turn(0.75 * e - (e < 0 ? 0.35 * -e : 0), m * (0.45 * e + 0.2), m * -(0.15 + 0.35 * Math.max(0, -e)), _q)); set('tip' + s2, 'ear' + s2, turn(-0.25 * clamp(e, -1, 0) - sp2 * 0.035 + 0.05 * Math.sin(t * 3.1 + i * 2), 0, 0, _q)); }
    this.nose.set(0, 0, 0.43).applyQuaternion(_q2.copy(h.q).multiply(turn(r3, 0, 0, _q))).add(h.p); this.headAt.copy(h.p);
  }
  tailTo(dt, H, qP, v) { const N = this.B, dy = wrap(this.yaw - this.lastYaw) / Math.max(dt, 1e-3); this.lastYaw = this.yaw; let par = 'pelvis', q = qP; for (let i = 0; i < 4; i++) { const T = this.tail, n = 'tail' + (i + 1); T[i] = damp(T[i], clamp(-dy * 0.16, -0.5, 0.5) + 0.05 * Math.sin(this.t * 0.8 - i * 0.7) + 0.05 * clamp(v) * Math.sin(this.phase * 2 * PI - i * 0.8), 5 - i, dt); const b = N[n], a = N[par]; b.p.copy(b.at).sub(a.at).applyQuaternion(a.q).add(a.p); b.q.copy(q).multiply(turn(-(this.run || 0) * [0.55, 0.3, 0.15, 0.1][i] + 0.10 * this.c.bris * (i ? -1 : 0.6), 0, -T[i], _q)); par = n; q = b.q; } }
  // One leg: hip and paw are given, the four bones between them fold like a carpenter's rule, all joints together
  legTo(L, frame, quat) {
    const N = this.B, f = L.foot, C = frame(L), q0 = quat(L), root = L.c[0], ball = _a.copy(f.p); ball.y = 0.046 + f.y; const s = L.s > 0 ? 'L' : 'R'; let hip = C(root.at, _b);
    if (L.fore) { const sc = N['scap' + s], fw = (f.p.x - hip.x) * Math.sin(this.yaw) + (f.p.z - hip.z) * Math.cos(this.yaw); sc.q.copy(q0).multiply(turn(clamp(-fw * 0.42, -0.3, 0.3) - 0.35 * this.c.lowF, 0, 0, _q)); C(sc.at, sc.p); sc.p.y += 0.12 * this.c.lowF; hip.copy(root.at).sub(sc.at).applyQuaternion(sc.q).add(sc.p); }
    const D = _e.subVectors(ball, hip), dist = Math.min(D.length(), L.sum * 0.985); D.normalize(); let lo = 0.02, hi = 2.6; const sum = (k, o) => { let x = 0, y = 0; for (let i = 0; i < 4; i++) { x += L.len[i] * Math.cos(L.ang[i] * k); y += L.len[i] * Math.sin(L.ang[i] * k); } o[0] = x; o[1] = y; return Math.hypot(x, y); }, o = this._o ||= [0, 0]; for (let i = 0; i < 14; i++) { const k = (lo + hi) / 2; if (sum(k, o) > dist) lo = k; else hi = k; } const fold = (lo + hi) / 2; sum(fold, o); const lean = Math.atan2(o[1], o[0]);
    const fwd = _f.set(0, 0, 1).applyQuaternion(q0); fwd.addScaledVector(D, -fwd.dot(D)).normalize(); const side = this._s ||= V(), at = this._at ||= V(); side.crossVectors(fwd, D).normalize(); if (side.dot(_c.set(1, 0, 0).applyQuaternion(q0)) < 0) side.negate(); const sd = this._sd ||= V(); at.copy(hip);
    for (let i = 0; i < 4; i++) { const b = L.c[i], a = L.ang[i] * fold - lean, d = (this._dd ||= V()).copy(D).multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a)); sd.copy(side); basis(b.dir ||= V().subVectors(L.c[i + 1].at, b.at).normalize(), X, _m); basis(d, sd, _n); b.q.setFromRotationMatrix(_n.multiply(_m.transpose())); b.p.copy(at); at.addScaledVector(d, L.len[i]); }
    const toe = L.c[4]; toe.p.copy(at); turn(f.tip, f.yaw, 0, toe.q);
  }
  // how much of the coat to draw
  far(d) { const k = clamp(1.25 - d / 9, 0.22, 1); this.hair.geometry.setDrawRange(0, Math.floor(HAIRS * k) * 3); this.U.uFat.value = Math.min(2.6, 1 / k); }
}
