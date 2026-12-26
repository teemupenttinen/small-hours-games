// Being all alone. Nobody has been on this floor for a very long time, and still a telephone rings, somebody lifts it, and a voice you nearly know asks you to come next door.
// The caller sat at the switchboard once. Its neck has grown towards the voices, a handset has gone in at the left ear, and it turns its face away while it speaks, as one does. It never runs after anybody.
//
// How it plays. A hunt is a row of calls. Each one: a telephone rings beyond a doorway (its red lamp blinks through it, a cord has been pulled over the floor to there), it is lifted, and from then on the caller stands just inside, beside the frame, and calls.
// Who goes through that doorway, or comes up to it, is taken. After some seconds it tires, puts the receiver down (heard, seen, written), and the way is free. While it rings, and between calls, nothing happens to anybody.
// With more pressure a second voice answers from another doorway, and that one is no better. Who only ever waits in the same big room is rung up there: it comes in to answer, and one had better be elsewhere.
// For the story: calls (how many so far), call (the one that goes on: { g, k: 'ring'|'talk'|'tire' }), F (the last corridor), at(g) where it would stand.
import * as THREE from 'three';
import * as P from '../plan.js';
import { Fear } from './base.js';
const { clamp, lerp, ss, H, DOOR_H } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QT = THREE.Quaternion, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rnd = (a = 0, b = 1) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), pick = l => l[Math.floor(Math.random() * l.length)], smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2;
export const INFO = { id: 'call', label: 'being all alone', rule: 'When it calls you, do not go.', face: 'Answer it, and stay on the line.',
  hints: { stage1: 'Nobody has been here for years. Who is calling?', stage2: 'The way with no voice is the safe one.', stage3: 'When every way calls, wait. It tires.' },
  caught: { head: 'Put through', text: 'You knew the voice. It has had years to practise it.' },
  faced: 'You said your name, and nothing on the line said it back. Then somebody put the receiver down, quite gently, right behind you.' };
INFO.stage1 = INFO.hints.stage1; INFO.stage2 = INFO.hints.stage2; INFO.stage3 = INFO.hints.stage3;

// what is said. The name is the name of the sound. first: its voice; second: the one that answers it
const FIRST = [['call_hello', 'Hello?'], ['call_here', 'In here.'], ['call_here', 'Come here.'], ['call_you', 'Is it you?'], ['call_here', 'Come home.'], ['call_late', 'It is late.'], ['call_here', 'Please.']], SECOND = [['call_yes', 'Yes.'], ['call_late', 'One moment.'], ['call_you', 'Who is it?']];
const ASK = [['call_hello', 'Hello?', 'Hello.'], ['call_you', 'Is it you?', 'Yes.'], ['call_you', 'Are you alone?', 'Yes.'], ['call_late', 'Do not turn round.', 'No.'], ['call_you', 'Who is it?', 'It is me.']];

// ---------- the body and the telephones (sculpted by tools/office/call-body.mjs) ----------
let S = null;
function unpack(buf) {
  if (S) return S; const n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), get = (T, [at, len]) => new T(buf, 4 + n + at, len), part = q => {
    const a = get(Uint16Array, q.pos), b = get(Int8Array, q.nor), c = get(Uint8Array, q.kind), k = a.length / 3, pos = new Float32Array(k * 3), nor = new Float32Array(k * 3), K = new Float32Array(k * 3); for (let i = 0; i < k; i++) { for (let j = 0; j < 3; j++) { pos[i * 3 + j] = meta.lo[j] + a[i * 3 + j] / 65535 * meta.R; nor[i * 3 + j] = b[i * 4 + j] / 127; } K[i * 3] = c[i * 2]; K[i * 3 + 1] = c[i * 2 + 1] / 255; K[i * 3 + 2] = b[i * 4 + 3] / 127; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aRest', g.attributes.position); g.setAttribute('aK', new THREE.BufferAttribute(K, 3)); if (q.si) { g.setAttribute('skinIndex', new THREE.BufferAttribute(get(Uint8Array, q.si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(get(Uint8Array, q.sw), 4, true)); } g.setIndex(new THREE.BufferAttribute(get(Uint16Array, q.idx), 1)); return g; };
  return (S = { meta, body: part(meta.parts.body), phone: part(meta.parts.phone), handset: part(meta.parts.handset) });
}
const NOISE = `
float gh(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float gn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
// One material for all of it; aK.x says what a corner is made of: 0 skin 1 cloth 2 hair 3 shoe 4 stocking 5 black plastic 6 steel 7 the plate in the breast 8 the plate in the mouth 9 cord 10 coiled cord 11 shell of a telephone 12 13 its dial 14 its lamp 15 wood 16 dust sheet
function matter() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 }), u = m.userData.u = { uTalk: { value: 0 }, uGulp: { value: 0 }, uSwal: { value: 0 } }; m.name = 'call';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aRest, aK; varying vec3 vR, vK; varying mat3 vGM; uniform float uTalk, uGulp, uSwal;\n#ifdef USE_INSTANCING\nattribute vec2 aI;\n#endif\nvarying vec2 vI;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvR = aRest; vK = aK; vI = vec2(0.);\n#ifdef USE_INSTANCING\nvI = aI;\n#endif\n#ifdef USE_SKINNING\ntransformed += objectNormal*aK.y*(.0035*uTalk*(.6+.4*sin(aRest.y*70.-uGulp*260.))+.012*uSwal*exp(-pow((aRest.y-uGulp)/.045, 2.)));\n#endif`)
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n#ifdef USE_SKINNING\nvGM = mat3(modelViewMatrix)*mat3(skinMatrix);\n#elif defined(USE_INSTANCING)\nvGM = mat3(modelViewMatrix)*mat3(instanceMatrix);\n#else\nvGM = mat3(modelViewMatrix);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR, vK; varying mat3 vGM; varying vec2 vI; float kd, kR = .7, kM = 0., kE = 0.; vec3 kB = vec3(0.);${NOISE}`)
      .replace('#include <color_fragment>', `{ kd = floor(vK.x+.5); vec3 c = vec3(.1), R = vR; float px = length(fwidth(R)), fine = smoothstep(.0035, .0005, px), mid = smoothstep(.016, .003, px), n1 = gn(R*21.), n2 = gn(R*88.), back = gl_FrontFacing ? 1. : .3;
        if (kd < .5) { // like the shell of an old telephone: it was pale once, it has yellowed, and hands have gone over it
          c = mix(vec3(.33, .255, .175), vec3(.215, .150, .098), smoothstep(.25, .8, n1)); c = mix(c, vec3(.17, .10, .068), .5*smoothstep(.56, .8, gn(R*vec3(34., 20., 34.)+7.))); float neck = smoothstep(1.58, 1.66, R.y)*smoothstep(2.30, 2.22, R.y);
          float f = gn(vec3(R.x*26., R.y*190.+7.*gn(R*vec3(26., 7., 26.)), R.z*26.)); c *= mix(1., .60+.62*f, neck*mid*.8); kB += vec3(0., (f-.5)*1.1, 0.)*neck*mid; c *= mix(1., .82+.36*n2, mid); c *= mix(1., .86+.28*gn(R*520.), fine); kB += (vec3(gn(R*420.), gn(R*420.+9.), gn(R*420.+17.))-.5)*.35*fine;
          vec2 e = vec2(abs(R.x)-.029, R.y-2.3680+.0042*(1.-pow((abs(R.x)-.029)/.0145, 2.))); if (R.z > .06 && abs(e.x) < .0160) { c *= 1.-.85*exp(-pow(e.y/.0009, 2.))*smoothstep(.0160, .011, abs(e.x)); c = mix(c, vec3(.13, .062, .05), .35*smoothstep(.013, .002, abs(e.y))); }
          float q = length(R.xy-vec2(0., 2.292)); if (R.z > .05) c = mix(c, vec3(.075, .042, .032), .75*smoothstep(.034, .023, q)); kR = mix(.60, .36, n2); }
        else if (kd < 1.5) { // the dust coat of the house, worn every day it was not washed
          float tw = .5+.5*sin((R.x*.7+R.z*.7+R.y)*2100.), th = gn(R*vec3(700., 160., 700.)); c = vec3(.172, .160, .126)*(.72+.56*n1); c *= mix(1., .78+.3*tw*(.5+th), fine); c = mix(c, c*vec3(.44, .37, .28), smoothstep(.70, .34, R.y+.16*(n1-.5))*.9); c = mix(c, c*vec3(.55, .46, .34), smoothstep(.5, .78, gn(R*vec3(9., 5., 9.)+3.))*.55);
          float ln = 0.; if (R.z > 0. && R.y < 1.345) ln = max(exp(-pow((R.x+.010)/.0016, 2.)), .5*exp(-pow((R.x-.026)/.0010, 2.))); if (R.z < 0. && R.y > 1.16) ln = max(ln, .6*exp(-pow(R.x/.0016, 2.))); vec2 pk = abs(vec2(abs(atan(R.x, R.z))*.185-.128, R.y-.905))-vec2(.056, .070); float pe = max(pk.x, pk.y); if (R.z > 0. && abs(R.x) < .2) { ln = max(ln, .8*exp(-pow(pe/.0018, 2.))); ln = max(ln, .4*exp(-pow((R.y-.957)/.0012, 2.))*step(pe, 0.)); } c *= 1.-.78*ln*mid;
          kB += (vec3(gn(R*30.), gn(R*30.+5.), gn(R*30.+11.))-.5)*.35; kR = .94; c *= back; }
        else if (kd < 2.5) { // combed tight into the bun, every day the same, and nobody has undone it
          vec2 b = vec2(R.x, R.y-2.345); float a = atan(b.x, b.y), z = R.z, bun = step(z, -.0985); float q = bun > .5 ? a+length(b)*70. : a; float st = gn(vec3(q*24., z*14., 2.))*.5+gn(vec3(q*70., z*30., 5.))*.5; c = mix(vec3(.034, .026, .019), vec3(.120, .098, .074), st*st); c = mix(c, vec3(.21, .195, .17), .55*smoothstep(.62, .82, gn(vec3(q*55., z*6., 9.)))); vec3 tg = normalize(vec3(b.y, -b.x, 0.)+1e-5); kB += tg*(st-.5)*1.5; float part = exp(-pow((R.x-.012)/.0022, 2.))*step(2.42, R.y)*step(-.07, z); c = mix(c, vec3(.24, .18, .125), part*.8); c *= .72; kR = .46; }
        else if (kd < 3.5) { c = vec3(.030, .022, .017)*(.6+.8*n1); c = mix(c, vec3(.12, .108, .09), .35*smoothstep(.05, .0, R.y)*n2); kR = mix(.34, .62, n1); }
        else if (kd < 4.5) { c = vec3(.066, .053, .041)*(.75+.5*n1); kR = .8; }
        else if (kd < 5.5) { c = mix(vec3(.014, .013, .012), vec3(.085, .076, .062), .32*smoothstep(.45, .8, n1)); kR = mix(.22, .5, n1); }
        else if (kd < 6.5) { c = mix(vec3(.50, .48, .44), vec3(.12, .07, .04), smoothstep(.45, .75, n2)); kM = .85; kR = mix(.3, .7, n2); }
        else if (kd < 7.5) { vec2 q = (R.xy-vec2(0., 1.452))/.0056; vec2 h = vec2(q.x+.5*mod(floor(q.y/.866+.5), 2.), q.y/.866), f = fract(h+.5)-.5; float o = smoothstep(.34, .24, length(f*vec2(1., .866)))*smoothstep(.0425, .040, length(R.xy-vec2(0., 1.452))); c = mix(mix(vec3(.30, .27, .21), vec3(.10, .060, .035), smoothstep(.4, .75, n1)), vec3(.002), o*mix(.6, 1., mid)); kM = .6*(1.-o); kR = mix(.42, .9, o); }
        else if (kd < 8.5) { vec2 q = R.xy-vec2(0., 2.292); float r = length(q), a = atan(q.x, q.y), o = smoothstep(.0024, .0016, r); vec2 g = vec2(r-.0072, (fract(a/6.2832*6.)-.5)*6.2832*.0072/6.); o = max(o, smoothstep(.0024, .0016, length(g))); g = vec2(r-.0140, (fract(a/6.2832*12.)-.5)*6.2832*.0140/12.); o = max(o, smoothstep(.0024, .0016, length(g))); c = mix(vec3(.026, .021, .018), vec3(.0006), o); kR = mix(.16, .9, o); }
        else if (kd < 9.5) { c = mix(vec3(.060, .036, .022), vec3(.030, .040, .030), step(.5, gh(floor(vec3(R.x*18.+4., 1., R.z*18.+4.)))))*(.7+.6*n2); kR = .82; }
        else if (kd < 10.5) { c = vec3(.030, .026, .022)*(.8+.5*n2); kR = .42; }
        else if (kd < 11.5) { float t = floor(vI.y+.5); c = t < .5 ? vec3(.44, .375, .265) : t < 1.5 ? vec3(.235, .245, .235) : t < 2.5 ? vec3(.030, .028, .027) : vec3(.20, .032, .022); c = mix(c, c*vec3(.72, .60, .42), smoothstep(.35, .75, n1)*.7); c *= .88+.24*n2; c = mix(c, vec3(.215, .20, .172), .42*smoothstep(.2, 1., (vGM*vec3(0., 1., 0.)).y)*0.+.30*smoothstep(.45, .8, gn(R*13.+2.))); kR = mix(.30, .62, n1); }
        else if (kd < 12.5) { c = vec3(.026)*(.7+.6*n1); kR = .4; }
        else if (kd < 13.5) { vec2 q = vec2(R.x, dot(R-vec3(0., .0465, .078), vec3(0., .521, -.853))); float r = length(q), a = atan(q.x, q.y); vec2 g = vec2(r-.0245, (fract(a/6.2832*12.)-.5)*6.2832*.0245/12.); float k = floor(a/6.2832*12.), o = smoothstep(.0060, .0052, length(g))*step(.5, abs(k-3.)); c = mix(vec3(.62, .58, .47)*(.75+.4*n1), mix(vec3(.05), vec3(.50, .47, .38), smoothstep(.5, .6, gn(vec3(q*900., k)))), o); kR = .3; }
        else if (kd < 14.5) { c = vec3(.30, .055, .015); kE = vI.x; kR = .2; }
        else if (kd < 15.5) { float g = gn(vec3(R.x*14., R.y*3., R.z*14.))*.6+gn(vec3(R.x*90., R.y*6., R.z*90.))*.4; c = mix(vec3(.17, .105, .056), vec3(.085, .048, .025), g); kR = .55; }
        else { float w = gn(R*vec3(240., 240., 240.)); c = vec3(.46, .44, .385)*(.80+.34*n1)*mix(1., .86+.28*w, fine); c = mix(c, vec3(.30, .275, .225), smoothstep(.42, .8, gn(R*3.1+5.))*.6); c = mix(c, c*vec3(.62, .55, .44), smoothstep(.30, .02, R.y)*.8); kB += (vec3(gn(R*17.), gn(R*17.+5.), gn(R*17.+11.))-.5)*.5; kR = .96; c *= gl_FrontFacing ? 1. : .5; }
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal+vGM*kB*.55);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += kE*vec3(1., .20, .035);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float o = vK.z; reflectedLight.directDiffuse *= mix(.45, 1., o); reflectedLight.indirectDiffuse *= o; reflectedLight.directSpecular *= o; reflectedLight.indirectSpecular *= o*o; }');
  };
  m.customProgramCacheKey = () => 'call-matter'; return m;
}

// ---------- how it moves ----------
const SG = { L: 1, R: -1 }, SIDES = ['L', 'R'], FG = ['i', 'm', 'r', 'p', 't'], FRONT = V(0, 0, 1), BACK = V(0, 0, -1), UP = V(0, 1, 0), NN = 6, NLEN = 0.66;
const E = (x, y, z) => new QT().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), QA = (a, r) => new QT().setFromAxisAngle(a, r);
// where a hand is, measured from the shoulder: x outwards, y, z forwards. e: elbow out. hw: how much the hand keeps f (fingers) and n (palm); ww: how much it goes to a point in the world (this.grip)
const arm = (x = 0.07, y = -0.71, z = 0.05, o = {}) => ({ x, y, z, e: 0.25, curl: 0.4, one: 0, hw: 0, f: [0, -1, 0], n: [-1, 0, 0], ww: 0, ...o });
// hx hy hz: where the head is, from the root of the neck, whatever the back does
const REST = () => ({ drop: 0.045, sx: 0, sz: 0, lean: 0.13, bend: 0.30, twist: 0, side: 0, hx: 0.05, hy: 0.44, hz: 0.27, yaw: 0, pitch: 0.12, roll: -0.20, fL: [0.10, 0.03, 0.16], fR: [-0.10, -0.05, -0.2], L: arm(), R: arm() });
const chase = (c, w, k) => { for (const i in w) { const v = w[i]; if (typeof v === 'number') c[i] += (v - c[i]) * k; else chase(c[i], v, k); } };
class Body {
  constructor(assets, mat) {
    const { meta, body } = unpack(assets.office.call); this.group = new THREE.Group(); this.b = {}; this.rest = {}; this.q = {}; this.at = {}; this.par = {}; const list = []; this.earAt = V(...meta.ear.at).sub(V(0, 1.60 + NLEN, -0.018)); this.earAx = V(...meta.ear.ax); this.earUp = V(...meta.ear.up);
    for (const [n, par, p] of meta.bones) { const b = new THREE.Bone(); b.name = n; this.rest[n] = V(...p); this.b[n] = b; this.par[n] = par; this.q[n] = new QT(); this.at[n] = V(...p); b.position.copy(this.rest[n]); if (par) { b.position.sub(this.rest[par]); this.b[par].add(b); } list.push(b); } this.names = list.map(b => b.name);
    const m = this.mesh = new THREE.SkinnedMesh(body, mat); m.add(this.b.hips); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(list)); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); this.mat = mat;
    const R = this.rest, seg = (a, b) => { const v = R[b].clone().sub(R[a]); v.L = v.length(); v.D = v.clone().normalize(); return v; }; this.len = {}; this.hand = {};
    for (const s of SIDES) { this.len[s] = { th: seg('thigh' + s, 'shin' + s), sh: seg('shin' + s, 'foot' + s), ua: seg('uarm' + s, 'farm' + s), fa: seg('farm' + s, 'hand' + s) }; const f = v => V(v[0] * SG[s], v[1], v[2]), a = f(meta.along), n = f(meta.palm); this.hand[s] = { a, n, bend: V().crossVectors(a, n).normalize(), thumb: V().crossVectors(R['t3' + s].clone().sub(R['t1' + s]).normalize(), n).normalize(), base: new THREE.Matrix4().makeBasis(a, V().crossVectors(n, a), n).transpose() }; }
    this.x = this.y = this.z = this.yaw = 0; this.vel = V(); this.speed = 0; this.t = rnd(0, 50); this.cur = REST(); this.want = REST(); const gr = () => ({ p: V(), f: V(0, 1, 0), n: V(0, 0, 1) }); this.grip = { L: gr(), R: gr() }; const ft = () => ({ p: V(), from: V(), to: V(), t: -1, dur: 0.5, yaw: 0, yaw0: 0, lift: 0, roll: 0, roll0: 0 }); this.foot = { L: ft(), R: ft() };
    Object.assign(this, { gait: 0, going: false, bob: 0, bobV: 0, swing: 0, hb: 0, thr: false, onStep: null, breath: 0, old: V(), ear: 0, wind: 0, windT: 0, drum: 0, talk: 0, talkTo: 0, sway: 1 });
    this.ch = Array.from({ length: 8 }, (_, k) => { const a = k * TAU / 8, d = V(Math.sin(a), 0, Math.cos(a)); return { a, d, ax: V(d.z, 0, -d.x), o: 0, ov: 0, s: 0, o2: 0, ov2: 0 }; }); this.hang = ['pA', 'pB', 'pC'].map((n, k) => ({ n, x: 0, vx: 0, z: 0, vz: 0, w: 4.6 + k * 0.8, d: this.rest[n].clone().setY(0).normalize() }));
  }
  walk(v) { return { L: 0.15 + 0.23 * Math.min(v, 2), duty: lerp(0.72, 0.56, clamp((v - 0.3) / 1.6)), lift: s => (s === 'R' ? 0.045 : 0.06) + 0.02 * v, land: s => 0.10 + v * (s === 'R' ? 0.10 : 0.06) }; }
  out(x, y, z, o = V()) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return o.set(this.x + x * c + z * s, this.y + y, this.z - x * s + z * c); }
  into(p, o = V()) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = p.x - this.x, z = p.z - this.z; return o.set(x * c - z * s, p.y - this.y, x * s + z * c); }
  dirIn(d) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return V(d.x * c - d.z * s, d.y, d.x * s + d.z * c); }
  dirOut(d) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return V(d.x * c + d.z * s, d.y, -d.x * s + d.z * c); }
  ideal(s, o) { const f = this.going ? null : this.cur['f' + s]; this.out(f ? f[0] : SG[s] * 0.09, 0, f ? f[1] : 0, o); o.y = this.y; return o; }
  snap(want) { // nobody was looking: it has been like this for a while
    if (want) this.want = want; this.cur = structuredClone(this.want); this.vel.set(0, 0, 0); this.old.set(0, 0, 0); this.speed = 0; this.going = false; this.bob = this.bobV = this.swing = this.hb = 0; for (const s of SIDES) { const F = this.foot[s]; this.ideal(s, F.p); F.t = -1; F.lift = F.roll = 0; F.yaw = this.yaw + this.cur['f' + s][2]; } this._hy = undefined; this.earK = undefined; this.solve(0); for (const c of this.ch) c.o = c.s = c.o2 = c.ov = c.ov2 = 0; for (let i = 0; i < 20; i++) this.cloth(1 / 40); this.solve(0); }
  // One clock for both feet, half a stride apart. A foot that stands keeps its place; the body goes over it
  steps(dt) {
    const v = Math.hypot(this.vel.x, this.vel.z), moving = v > 0.06, W = this.walk(v), { L, duty } = W, fx = moving ? this.vel.x / v : Math.sin(this.yaw), fz = moving ? this.vel.z / v : Math.cos(this.yaw), T = this._t ||= V();
    if (moving && !this.going) { this.going = true; const back = s => { this.ideal(s, T); return (this.foot[s].p.x - T.x) * fx + (this.foot[s].p.z - T.z) * fz; }; this.gait = back('L') < back('R') ? duty : duty + 0.5; } this.going = moving; if (moving) this.gait = (this.gait + dt * v / (2 * L)) % 1;
    for (const s of SIDES) {
      const F = this.foot[s], O = this.foot[s === 'L' ? 'R' : 'L'], ph = (this.gait + (s === 'L' ? 0 : 0.5)) % 1; this.ideal(s, T); const toe = moving ? this.yaw + SG[s] * 0.10 : this.yaw + this.cur['f' + s][2];
      if (F.t < 0) { const e = Math.hypot(F.p.x - T.x, F.p.z - T.z), tw = Math.abs(wrap(toe - F.yaw)); if (moving ? (ph >= duty && ph < duty + 0.25 && O.t < 0) || e > L * 1.35 + 0.05 : (e > 0.09 || tw > 0.32) && O.t < 0) { F.t = 0; F.from.copy(F.p); F.yaw0 = F.yaw; F.roll0 = F.roll; F.dur = moving ? clamp((1 - (ph >= duty ? ph : duty)) * 2 * L / v, 0.22, 0.9) : 0.5; } }
      if (F.t >= 0) { F.t += dt / F.dur; const q = clamp(F.t), k = lerp(q, smooth(q), 0.8), rem = Math.max(0, 1 - F.t) * F.dur; F.to.copy(T).addScaledVector(this.vel, rem); if (moving) { F.to.x += fx * L * duty; F.to.z += fz * L * duty; } F.p.lerpVectors(F.from, F.to, k); F.lift = Math.sin(Math.PI * q ** 0.85) * (moving ? W.lift(s) : 0.035); F.yaw = F.yaw0 + wrap(toe - F.yaw0) * smooth(q); F.roll = lerp(F.roll0, 0, smooth(q * 1.7)) - 0.22 * Math.sin(Math.PI * clamp(q * 1.5 - 0.5)) * clamp(v); if (F.t >= 1) { F.t = -1; F.lift = F.roll = 0; F.p.copy(F.to); F.yaw = toe; this.bobV -= W.land(s); this.onStep?.(F.p, F.yaw, v, s); }
      } else { const z = (this.x - F.p.x) * fx + (this.z - F.p.z) * fz; F.roll = moving ? clamp((z - 0.10) * 1.5, 0, 0.7) : damp(F.roll, 0, 9, dt); }
    }
    this.speed = damp(this.speed, v, 7, dt);
    // The head stays where it is while the body goes on under it, and then it is put forward again, as a heron does
    if (moving) { if (this.thr) { this.hb += dt * (1.1 + v * 0.6); if (this.hb > 0.085) this.thr = false; } else { this.hb -= v * dt; if (this.hb < -0.095) this.thr = true; } } else this.hb = damp(this.hb, 0, 3, dt);
  }
  ik(hip, tgt, a, b, pole, rest, q1, q2, mid, end) { const d = V().subVectors(tgt, hip); let L = d.length() || 1e-6; d.divideScalar(L); L = clamp(L, Math.abs(a.L - b.L) + 0.02, (a.L + b.L) * 0.998); const c = clamp((a.L * a.L + L * L - b.L * b.L) / (2 * a.L * L), -1, 1), h = a.L * Math.sqrt(1 - c * c), p = pole.clone().addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize(); mid.copy(hip).addScaledVector(d, a.L * c).addScaledVector(p, h); end.copy(hip).addScaledVector(d, L); this.turn(a.D, V().subVectors(mid, hip).normalize(), p, rest, q1); this.turn(b.D, V().subVectors(end, mid).normalize(), p, rest, q2); }
  turn(d0, d1, pole, rest, out) { const B = (y, z, m) => { const X = V().crossVectors(y, z); if (X.lengthSq() < 1e-8) X.set(1, 0, 0); X.normalize(); return m.makeBasis(X, y, V().crossVectors(X, y)); }; return out.setFromRotationMatrix(B(d1, pole, this._m1 ||= new THREE.Matrix4()).multiply(B(d0, rest, this._m2 ||= new THREE.Matrix4()).transpose())); }
  put(n, q) { const p = this.par[n]; this.q[n].copy(q); if (p) this.at[n].copy(this.rest[n]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); }
  // The neck: a curve that leaves the back the way the back points, comes into the skull from below, and is always as long as it is
  neck(chest, head, to) {
    const A = this.at.n1, u0 = V(0, 1, 0.10).normalize().applyQuaternion(chest), u1 = UP.clone().applyQuaternion(head), D = V().subVectors(to, A); if (D.length() > NLEN * 0.985) D.setLength(NLEN * 0.985); const B = D.add(A), pt = (t, h, o) => { const a = 1 - t, c1 = 3 * a * a * t, c2 = 3 * a * t * t, c0 = a * a * a + c1, c3 = t * t * t + c2; return o.set(A.x * c0 + B.x * c3 + (u0.x * c1 - u1.x * c2) * h, A.y * c0 + B.y * c3 + (u0.y * c1 - u1.y * c2) * h, A.z * c0 + B.z * c3 + (u0.z * c1 - u1.z * c2) * h); }, a = this._a ||= V(), b = this._b ||= V();
    let lo = 0, hi = 1.6; for (let i = 0; i < 11; i++) { const h = (lo + hi) / 2; let l = 0; pt(0, h, a); for (let k = 1; k <= 14; k++) { pt(k / 14, h, b); l += a.distanceTo(b); a.copy(b); } if (l < NLEN) lo = h; else hi = h; } const h = (lo + hi) / 2, N = 40, P0 = this._p ||= Array.from({ length: N + 1 }, () => V()); let tot = 0; const acc = [0]; for (let k = 0; k <= N; k++) { pt(k / N, h, P0[k]); if (k) acc.push(tot += P0[k].distanceTo(P0[k - 1])); }
    const at = s => { let k = 1; while (k < N && acc[k] < s) k++; const f = clamp((s - acc[k - 1]) / Math.max(1e-6, acc[k] - acc[k - 1])); return V().lerpVectors(P0[k - 1], P0[k], f); }, J = []; for (let i = 0; i <= NN; i++) J.push(at(tot * i / NN));
    let q = chest.clone(), d = UP.clone().applyQuaternion(chest); const L = []; for (let i = 0; i < NN; i++) { const e = V().subVectors(J[i + 1], J[i]).normalize(); q = new QT().setFromUnitVectors(d, e).multiply(q); d = e; L.push(q); } const r = new QT().setFromUnitVectors(d, u1).multiply(q).invert().multiply(head), tw = wrap(2 * Math.atan2(r.y, r.w));      // what the head is turned round is shared out along the neck
    for (let i = 0; i < NN; i++) this.put('n' + (i + 1), L[i].multiply(QA(UP, tw * (i + 0.6) / (NN + 0.4)))); this.put('head', head);
  }
  solve(dt) {
    const c = this.cur, A = this.at, Q = this.q, R = this.rest, F = this.foot, v = this.speed, w = clamp(v / 0.5), g2 = this.gait * TAU, fb = {}, T0 = this.t; for (const s of SIDES) { fb[s] = this.into(F[s].p); fb[s].y += F[s].lift; }
    const br = Math.sin(this.breath), sl = this.sway * Math.sin(T0 * 0.43) * (1 - w), sl2 = this.sway * Math.sin(T0 * 0.29 + 1.3), stance = w * Math.sin(g2 + 0.6), low = Math.min(fb.L.y, fb.R.y), mean = (fb.L.y + fb.R.y) / 2, Hp = A.hips; Hp.set(c.sx * (1 - w) + (fb.L.x + fb.R.x) * 0.5 * (1 - w) + stance * 0.035 + sl * 0.012, 0, c.sz + sl2 * 0.006);
    let hy = R.hips.y - c.drop - w * 0.035 + lerp(low, mean, 0.5) + this.bob; const hipQ = E(c.lean * 0.35, w * 0.08 * Math.sin(g2 + 1.2), -stance * 0.05 + (1 - w) * (c.sx * 0.6 + sl * 0.02)); this.put('hips', hipQ);
    for (const s of SIDES) { const j = R['thigh' + s].clone().sub(R.hips).applyQuaternion(hipQ), an = fb[s], L = (this.len[s].th.L + this.len[s].sh.L) * 0.994, hx = Hp.x + j.x - an.x, hz = Hp.z + j.z - an.z + 0.035; hy = Math.min(hy, an.y + 0.095 + Math.sin(clamp(F[s].roll, 0, 1)) * 0.15 + Math.sqrt(Math.max(0.05, L * L - hx * hx - hz * hz)) - j.y); } Hp.y = this._hy === undefined || !dt ? hy : damp(this._hy, hy, 16, dt); this._hy = Hp.y;
    const lean = c.lean + w * 0.05, tw = c.twist - w * 0.10 * Math.sin(g2 + 1.2), sd = c.side + stance * 0.035 + sl * 0.012; this.put('spine', E(lean * 0.7 + c.bend * 0.35, tw * 0.5, sd * 0.5)); const chest = E(lean + c.bend + br * 0.013, tw, sd); this.put('chest', chest); this.put('n1', chest);
    const nod = this.talk * 0.02 * Math.sin(T0 * 7.3), hq = E(c.pitch + br * 0.008 + this.bob * 0.4 + nod, c.yaw + 0.02 * sl2, c.roll + 0.015 * sl), hp = V(c.hx + 0.012 * sl, c.hy + 0.006 * br, c.hz + this.hb); { const L = hp.length(); if (L < 0.3) hp.setLength(0.3); } this.neck(chest, hq, hp.add(A.n1));
    for (const s of SIDES) { const f = F[s], L = this.len[s], fy = f.yaw - this.yaw, flat = E(0, fy, 0), qf = flat.clone().multiply(E(clamp(f.roll, -0.5, 1), 0, 0)); this.put('thigh' + s, Q.hips); const hip = A['thigh' + s], ank = fb[s].clone(); if (f.roll > 0) { const toe = V(0, 0, 0.14); ank.add(toe.clone().applyQuaternion(flat)).add(V(0, 0.095, -0.035).sub(toe).applyQuaternion(qf)); } else ank.add(V(0, 0.095, -0.035).applyQuaternion(qf)); this.ik(hip, ank, L.th, L.sh, V(Math.sin(fy) + SG[s] * 0.1, 0.1, Math.cos(fy)), FRONT, Q['thigh' + s], Q['shin' + s], A['shin' + s], A['foot' + s]); Q['foot' + s].copy(qf); }
    // the left hand lies on the handset it can no longer put down; the right one winds the cord round a finger
    this.swing = damp(this.swing, w * (0.07 + 0.05 * v), 5, dt); const body = E(0, tw * 0.8, sd * 0.4), G = this.grip;
    if (c.L.ear > 0.01) { const g = G.L, ax = this.earAx.clone().applyQuaternion(Q.head), up = this.earUp.clone().applyQuaternion(Q.head), fw = V().crossVectors(ax, up), p = this.earAt.clone().addScaledVector(this.earAx, -0.012).addScaledVector(this.earUp, 0.030).applyQuaternion(Q.head).add(A.head); g.p.copy(this.out(p.x, p.y, p.z)); g.f.copy(this.dirOut(fw.clone().multiplyScalar(-0.75).addScaledVector(ax, 0.66).normalize())); g.n.copy(this.dirOut(up.clone().negate())); }
    if (c.R.cord > 0.01) { const g = G.R, a = V(0.112, 1.80, 0.172), h1 = a.clone().sub(R.head).applyQuaternion(Q.head).add(A.head), h2 = a.clone().sub(R.chest).applyQuaternion(Q.chest).add(A.chest), p = h1.multiplyScalar(0.42).addScaledVector(h2, 0.58), t = this.windA || 0; p.x -= 0.035 + 0.016 * Math.cos(t); p.y += 0.016 * Math.sin(t); p.z += 0.012 * Math.cos(t); g.p.copy(this.out(p.x, p.y, p.z)); g.f.copy(this.dirOut(V(0.62, 0.62, 0.38 + 0.2 * Math.sin(t)).normalize())); g.n.copy(this.dirOut(V(0.45, -0.2, -0.85).normalize())); }
    for (const s of SIDES) {
      const a = c[s], L = this.len[s], k = SG[s], sh = A['uarm' + s], ww = Math.max(a.ww, a.ear || 0, a.cord || 0); this.put('uarm' + s, Q.chest); const bq = E(lean * 0.45, 0, 0).premultiply(body), T = V(k * a.x, a.y, a.z + k * this.swing * Math.sin(g2 + 1.0)).applyQuaternion(bq).add(sh); T.y += br * 0.002; const gf = this.dirIn(G[s].f), gn = this.dirIn(G[s].n); if (ww > 0) T.lerp(this.into(G[s].p).addScaledVector(gf, a.ear ? -0.075 : -0.115).addScaledVector(gn, -0.020), ww);
      this.ik(sh, T, L.ua, L.fa, V(k * a.e, -0.8 - 0.4 * ww, -0.55), BACK, Q['uarm' + s], Q['farm' + s], A['farm' + s], A['hand' + s]); const hq = Q['hand' + s].copy(Q['farm' + s]), h = this.hand[s], m = Math.max(a.hw, ww);
      if (m > 0) { const f = V(a.f[0] * k, a.f[1], a.f[2]).applyQuaternion(bq).lerp(gf, ww).normalize(), n = V(a.n[0] * k, a.n[1], a.n[2]).applyQuaternion(bq).lerp(gn, ww); n.addScaledVector(f, -n.dot(f)).normalize(); hq.slerp(new QT().setFromRotationMatrix((this._m3 ||= new THREE.Matrix4()).makeBasis(f, V().crossVectors(n, f), n).multiply(h.base)), m); }
      for (let i = 0; i < 5; i++) { const lone = i === 0 ? 1 - a.one : 1, dr = s === (this.drumS || 'R') ? this.drum * Math.max(0, Math.sin(T0 * 7 - i * 0.7)) * 0.3 : 0, u = (a.curl * (i === 4 ? 0.75 : 0.88 + 0.08 * i) - 0.10) * lone + 0.05 * Math.sin(i * 2.3 + k) + 0.03 * Math.sin(T0 * (0.7 + i * 0.13) + i * 2) - dr + (a.cord && i === 0 ? 0.35 + 0.3 * Math.sin(this.windA || 0) : 0), ax = i === 4 ? h.thumb : h.bend, [n1, n2, n3] = [1, 2, 3].map(j => FG[i] + j + s); Q[n1].copy(hq); if (i < 4) Q[n1].multiply(QA(h.n, k * (1.5 - i) * 0.08 * (1 - clamp(a.curl)))); Q[n1].multiply(QA(ax, u * (i === 4 ? 0.4 : 1))); Q[n2].copy(Q[n1]).multiply(QA(ax, u * 1.1)); Q[n3].copy(Q[n2]).multiply(QA(ax, u * 0.7)); }
    }
    this.ch.forEach((C, i) => { Q[`sk${i}a`].setFromAxisAngle(C.ax, -C.o); Q[`sk${i}b`].setFromAxisAngle(C.ax, -C.o2); }); for (const h of this.hang) Q[h.n].copy(E(h.z, 0, h.x));
    const inv = this._i ||= new QT(); for (const n of this.names) { const p = this.par[n], b = this.b[n]; if (p) b.quaternion.copy(inv.copy(Q[p]).invert().multiply(Q[n])); else { b.quaternion.copy(Q[n]); b.position.copy(A[n]); } } this.group.position.set(this.x, this.y, this.z); this.group.rotation.y = this.yaw;
  }
  // the skirt of the coat, pushed by the legs, and three handsets on their cords
  cloth(dt) {
    if (dt <= 0) return; const A = this.at, Hp = A.hips, vb = this.dirIn(this.vel), dv = V().subVectors(vb, this.old).clampLength(0, 0.6); this.old.copy(vb); const side = (C, p) => { const x = p.x - Hp.x, z = p.z - Hp.z, r = Math.hypot(x, z); return r < 0.02 ? 0 : clamp((C.d.x * x + C.d.z * z) / r * 2.2 - 1.05) * clamp(r * 6 - 0.4); }, push = (C, top, p, r) => Math.atan2(C.d.x * (p.x - top.x) + C.d.z * (p.z - top.z) + r, Math.max(0.02, top.y - p.y));
    for (const C of this.ch) { const top = C.d.clone().multiplyScalar(0.17).add(Hp); top.y -= 0.06; let oa = 0, ob = -0.02; for (const s of SIDES) { const k = A['shin' + s], f = A['foot' + s], ka = side(C, k), kf = side(C, f); if (ka > 0) oa = Math.max(oa, (push(C, top, k, 0.085) - 0.16) * ka); if (kf > 0) ob = Math.max(ob, (push(C, top, V().lerpVectors(k, f, 0.5), 0.07) - 0.16) * kf); }
      const g = 0.008 * Math.sin(this.t * 1.1 + C.a * 2), drag = -(vb.x * C.d.x + vb.z * C.d.z) * 0.12; oa += g + drag; ob += g * 1.6 + drag * 1.7 + 0.35 * (C.o - oa); const kick = -(dv.x * C.d.x + dv.z * C.d.z) * 1.2; C.ov += (oa - C.o) * 95 * dt - C.ov * 13 * dt + kick; C.o += C.ov * dt; C.ov2 += (ob - C.o2) * 60 * dt - C.ov2 * 8 * dt + kick * 1.6; C.o2 += C.ov2 * dt; if (C.o < oa - 0.06) { C.o = oa - 0.06; C.ov = Math.max(0, C.ov); } if (C.o2 < ob - 0.10) { C.o2 = ob - 0.10; C.ov2 = Math.max(0, C.ov2); } C.o = clamp(C.o, -0.3, 0.9); C.o2 = clamp(C.o2, -0.4, 1.1); }
    const n = Math.min(this.speed, 1.5) * 0.9; for (const h of this.hang) { const sk = this.ch[(Math.round(Math.atan2(h.d.x, h.d.z) / TAU * 8) + 8) % 8].o; for (const [k, u, d, to] of [['x', 'vx', dv.x * 2.4, h.d.x * sk], ['z', 'vz', -dv.z * 2.4, -h.d.z * sk]]) { h[u] += (-(h[k] - to) * h.w * h.w - h[u] * 1.5) * dt + d + (Math.random() - 0.5) * n * 0.35; h[k] += h[u] * dt; const out = k === 'x' ? h.d.x : -h.d.z; if ((h[k] - to) * out < -0.02) { h[k] = to - 0.02 * Math.sign(out); if (h[u] * out < -0.35) this.knock?.(h); h[u] *= -0.35; } h[k] = clamp(h[k], -0.8, 0.8); } }
  }
  update(dt, pace = 3) {
    this.t += dt; this.breath += dt * 1.15; if ((this.windT -= dt) < 0) { this.windT = rnd(2, 6); this.windV = Math.random() < 0.6 ? rnd(2.4, 4.2) * (Math.random() < 0.8 ? 1 : -1) : 0; } this.wv = damp(this.wv || 0, this.windV || 0, 2, dt); this.windA = (this.windA || 0) + this.wv * dt;
    chase(this.cur, this.want, 1 - Math.exp(-pace * dt)); this.steps(dt); this.bobV += (-this.bob * 150 - this.bobV * 15) * dt; this.bob += this.bobV * dt; this.solve(dt); this.cloth(dt);
    // its throat works while it speaks, and now and then when it does not
    const u = this.mat.userData.u; this.talk = damp(this.talk, this.talkTo, 9, dt); if ((this.gulpT = (this.gulpT ?? 3) - dt * (1 + 3 * this.talkTo)) < 0) { this.gulpT = rnd(2.5, 6); this.gulp = 0; } if (this.gulp !== undefined && this.gulp < 1) this.gulp = Math.min(1, this.gulp + dt * 1.5); const g = this.gulp ?? 1; u.uSwal.value = Math.sin(Math.PI * g); u.uGulp.value = lerp(1.68, 2.20, g); u.uTalk.value = this.talk * (0.55 + 0.45 * Math.sin(this.t * 23) * Math.sin(this.t * 9.1));
  }
}

// ---------- what stands about: telephones where none stood, sheets over the screens and chairs, cords, and handsets that hang out of the ceiling ----------
class Soup {
  constructor() { this.p = []; this.n = []; this.k = []; this.i = []; }
  v(p, n, kind, ao = 1) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.k.push(kind, 0, ao); return this.p.length / 3 - 1; }
  box(x0, x1, y0, y1, z0, z1, kind) { const c = [x0, y0, z0, x1, y1, z1]; for (let a = 0; a < 3; a++) for (const s of [0, 1]) { const b = (a + 1) % 3, d = (a + 2) % 3, n = V(); n.setComponent(a, s ? 1 : -1); const o = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, w]) => { const q = V(); q.setComponent(a, c[a + s * 3]); q.setComponent(b, c[b + u * 3]); q.setComponent(d, c[d + w * 3]); return this.v(q, n, kind, y0 < 0.05 && !u ? 0.7 : 1); }); s ? this.i.push(o[0], o[1], o[2], o[0], o[2], o[3]) : this.i.push(o[0], o[2], o[1], o[0], o[3], o[2]); } return this; }
  tube(pts, r, kind, n = 5) { const at = this.p.length / 3; pts.forEach((p, i) => { const t = V().subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(), a = V().crossVectors(t, Math.abs(t.y) > 0.9 ? FRONT : UP).normalize(), b = V().crossVectors(a, t); for (let k = 0; k < n; k++) { const w = k / n * TAU, d = V().addScaledVector(a, Math.cos(w)).addScaledVector(b, Math.sin(w)); this.v(d.clone().multiplyScalar(r).add(p), d, kind, 0.55 + 0.45 * clamp(d.y + 0.5)); } if (i) for (let k = 0; k < n; k++) { const q = at + (i - 1) * n, m = (k + 1) % n; this.i.push(q + k, q + k + n, q + m, q + m, q + k + n, q + m + n); } }); return this; }
  geo() { const g = new THREE.BufferGeometry(), f = (a, s) => new THREE.BufferAttribute(new Float32Array(a), s); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('aRest', g.attributes.position); g.setAttribute('aK', f(this.k, 3)); g.setIndex(this.i); return g; }
}
// a dust sheet: flat on top (high(x, z) says how high), over the edge, and down in folds
function sheet(w, d, high, folds, seed) {
  const N = 72, R = 20, s = new Soup(), G = []; for (let r = 0; r <= R; r++) for (let j = 0; j < N; j++) { const a = j / N * TAU, c = Math.cos(a), q = Math.sin(a), e = 0.55, X = Math.sign(c) * Math.abs(c) ** e * w / 2, Z = Math.sign(q) * Math.abs(q) ** e * d / 2, top = Math.min(1, r / 7), dn = Math.max(0, (r - 7) / (R - 7)), y0 = high(X * top, Z * top) - 0.022 * top ** 5 - 0.012 * Math.sin(X * top * 11 + seed) * Math.sin(Z * top * 13 + 1);
    const f = Math.cos(a * folds + 1.3 * Math.sin(a * 2 + seed) + seed) * 0.6 + 0.4 * Math.cos(a * folds * 1.7 + seed * 3), k = 1 + dn ** 0.8 * (0.10 + 0.10 * f) + (dn ? 0.03 : 0); G.push(V(X * top * k, y0 * (1 - dn) + dn * (0.004 + 0.012 * (1 + f)), Z * top * k)); }
  for (let r = 0; r <= R; r++) for (let j = 0; j < N; j++) { const a = G[r * N + (j + 1) % N], b = G[r * N + (j + N - 1) % N], c = G[Math.min(R, r + 1) * N + j], e = G[Math.max(0, r - 1) * N + j], n = r < 2 ? V(0, 1, 0) : V().crossVectors(V().subVectors(a, b), V().subVectors(e, c)).normalize(), P0 = G[r * N + j]; if (n.dot(V(P0.x, 0.3, P0.z)) < 0) n.negate(); s.v(P0, n, 16, r > 8 ? 0.62 + 0.38 * clamp(Math.hypot(P0.x / w, P0.z / d) * 6 - 2.6) : 1); if (r) { const u = (r - 1) * N + j, m = (r - 1) * N + (j + 1) % N; s.i.push(u, m, u + N, m, m + N, u + N); } }
  return s.geo();
}
const TRAILS = [      // where the cords lie: from the exchange, wherever that is, through every doorway
  [[25.4, 12.0], [20, 12.75], [14.2, 12.2], [7.2, 12.85], [2.2, 12.3]], [[14.2, 12.4], [14.0, 11.4], [14.9, 10.2], [10.7, 9.6], [10.6, 5.7], [5.9, 5.4], [5.7, 1.4]], [[2.6, 12.4], [2.7, 11.4], [1.2, 9.8], [5.7, 10.2], [5.9, 5.6], [1.1, 5.4]], [[10.7, 5.6], [16.3, 5.9], [20.0, 5.6], [20.1, 4.6], [19.0, 3.6]], [[20.2, 5.7], [21.9, 6.2], [21.9, 7.2], [22.9, 8.0]], [[3.0, 12.4], [3.1, 14.0], [2.3, 15.4], [4.4, 17.8]], [[22.7, 12.3], [22.9, 14.2], [21.2, 16.0], [22.4, 18.4]], [[11.0, 12.6], [10.9, 14.0], [12.6, 16.4], [15.1, 17.95], [16.7, 17.6], [17.4, 14.6]], [[26.3, 16.6], [30, 16.1], [34.4, 15.6], [34.55, 15.45]], [[41.6, 15.7], [38, 16.6], [34.8, 15.75], [34.65, 15.45]]];
const STAND = [[13.05, 10.75, 2.9, 1], [15.1, 11.2, -2.6, 1], [1.45, 11.15, 2.2, 1], [18.7, 13.15, 3.0, 1], [10.6, 6.6, 0.6, 1], [16.75, 6.7, -1.6, 1], [5.85, 7.0, 0.4, 2], [21.3, 6.25, 3.1, 2], [6.2, 11.8, 0.1, 2], [12.4, 13.2, 3.3, 2], [24.8, 11.8, 0.2, 2], [4.2, 13.15, 2.8, 2], [21.35, 14.1, 0.8, 2], [10.65, 1.0, 0.2, 2], [10.2, 14.0, 0.5, 2], [5.8, 0.9, -0.3, 2]];
const HANG = [[24.6, 12.95, 1.52], [19.9, 11.95, 1.38], [17.6, 13.0, 1.60], [12.6, 11.9, 1.46], [9.0, 13.0, 1.55], [6.4, 12.0, 1.40], [4.4, 12.9, 1.58], [15.7, 9.9, 1.50], [10.95, 8.2, 1.42], [10.2, 4.3, 1.58], [6.2, 8.6, 1.50], [5.4, 3.6, 1.44], [1.2, 6.2, 1.56], [16.5, 4.2, 1.48], [18.6, 5.35, 1.55], [24.2, 6.25, 1.45], [21.2, 14.6, 1.52], [24.4, 16.6, 1.42]];
const FX = { x: 34.6, z: 15.38, y: 0.62 };                      // the telephone in the last corridor

// ---------- poses ----------
const POSE = (o = {}) => { const { L, R, ...r } = o, A = { ear: 0, cord: 0 }; return { ...REST(), L: arm(0.07, -0.71, 0.05, { ...A, ...L }), R: arm(0.07, -0.71, 0.05, { ...A, ...R }), ...r }; };
const TALK = yaw => POSE({ hx: 0.02, hy: 0.36, hz: 0.42, yaw, pitch: 0.16, roll: -0.24, L: { ear: 1, curl: 0.75 }, R: { cord: 1, curl: 0.55, one: 0.9 } });
const SPENT = () => POSE({ drop: 0.07, lean: 0.24, bend: 0.5, hx: 0, hy: 0.10, hz: 0.48, pitch: 0.95, roll: 0.05, L: { curl: 0.5 }, R: { curl: 0.5 } }), WALK = () => POSE({ hy: 0.38, hz: 0.38, pitch: 0.1, L: { ear: 1, curl: 0.75 } });

export class Call extends Fear {
  static load(out) { return [async () => { const r = await fetch('assets/office/call-body.bin'); if (!r.ok) throw new Error('call-body.bin ' + r.status); out.call = await r.arrayBuffer(); }]; }
  constructor(scene, assets, world) {
    super(scene, assets, world, INFO); const t0 = performance.now(), S = unpack(assets.office.call), mat = this.mat = matter(), B = this.B = new Body(assets, mat); this.group.add(B.group); B.group.visible = false; B.onStep = (p, y, v, s) => this.snd('step_' + world.stepOn(p), { pos: V(p.x, 0.05, p.z), gain: s === 'R' ? 0.8 : 0.6, rate: 0.82 }); B.knock = () => { if (this.here && (this.knockT || 0) < this.age) { this.knockT = this.age + 0.4; this.snd('type', { pos: V(B.x, 0.8, B.z), gain: 0.5, rate: 0.7 }); } };
    const inst = (g, n, sh) => { const G = new THREE.BufferGeometry(); for (const k in g.attributes) G.setAttribute(k, g.attributes[k]); G.setIndex(g.index); G.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2)); const m = new THREE.InstancedMesh(G, mat, n); m.count = 0; m.frustumCulled = false; m.castShadow = sh; m.receiveShadow = true; this.group.add(m); return m; };
    this.mP = inst(S.phone, 24, true); this.mH = inst(S.handset, 44, true); { const s = new Soup(); s.tube([V(0, 0, 0), V(0, 0.5, 0), V(0, 1, 0)], 0.0024, 9, 5); this.mC = inst(s.geo(), HANG.length, false); }
    this.phones = STAND.map(([x, z, yaw, lvl], i) => ({ x, y: 0, z, yaw, lvl, on: false, off: i % 3 === 1 ? 1 : 0, lamp: 0, tone: [0, 2, 0, 1, 2, 0, 3][i % 7], a: i })); this.live = [0, 1, 2].map(i => ({ x: 0, y: 0, z: 0, yaw: 0, lvl: 9, on: false, off: 0, offTo: 0, lamp: 0, tone: [2, 0, 3][i], a: i + 0.5 })); this.F = { x: FX.x, y: FX.y, z: FX.z, yaw: 0.05, lvl: 9, on: false, off: 0, offTo: 0, lamp: 0, tone: 2, a: 0 };
    this.hang = HANG.map(([x, z, y], i) => ({ x, y, z, lvl: 3, on: false, a: i * 1.7, k: 0, w: 0, v: 0 }));
    // sheets: over the screens of most desks, and over some chairs, which then sit there like somebody
    const mon = (world.monitors || []).filter(m => m && m.n < 24 && m.n !== P.MINE && m.n !== 14 && m.w > 0.4), chairs = (world.chairs || []).filter(c => [3, 5, 9, 12, 17, 20, 22].includes(c.n) && c.kind === 'task'); this.sheets = [...mon.map((m, i) => ({ x: m.x - Math.sin(m.yaw) * 0.075, y: P.DESK.h + 0.004, z: m.z - Math.cos(m.yaw) * 0.075, yaw: m.yaw, lvl: i % 2 ? 1 : 2, on: false, t: 0 })), ...chairs.map((c, i) => ({ c, x: c.x, y: 0, z: c.z, yaw: c.yaw, lvl: i % 2 ? 1 : 2, on: false, t: 1 }))];
    this.mS = [inst(sheet(0.62, 0.27, () => 0.535, 9, 1), Math.max(1, mon.length), true), inst(sheet(0.64, 0.62, (x, z) => 0.70 + 0.34 * ss(0.10, -0.16, z), 11, 4), Math.max(1, chairs.length), true)];
    const R = P.rng(77); this.trails = TRAILS.map((T, i) => { const s = new Soup(); for (let k = 0; k < (i > 7 ? 5 : 4); k++) { const c = new THREE.CatmullRomCurve3(T.map(([x, z], j) => V(x + (R() - 0.5) * 0.22, 0.005, z + (R() - 0.5) * 0.22))), n = Math.ceil(c.getLength() / 0.13), a = R() * 9, b = 0.03 + R() * 0.07, w = 1.2 + R() * 1.6; s.tube(Array.from({ length: n + 1 }, (_, j) => { const p = c.getPoint(j / n), l = j * 0.13; p.x += b * Math.sin(l * w + a); p.z += b * Math.cos(l * w * 0.83 + a * 2); p.y = 0.0045 + 0.004 * k * Math.max(0, Math.sin(l * 2.1 + k * 2)); return p; }), 0.0042 - 0.0005 * (k % 3), 9, 4); } const m = new THREE.Mesh(s.geo(), mat); m.receiveShadow = true; m.visible = false; this.group.add(m); const at = T[Math.floor(T.length / 2)]; return { m, lvl: i > 7 ? 9 : i % 2 ? 2 : 1.5, pts: T.map(q => V(q[0], 0.02, q[1])), x: at[0], z: at[1], on: false }; });
    // in the last corridor: a small table with one telephone on it
    { const s = new Soup(); s.box(-0.21, 0.21, 0.595, 0.62, -0.16, 0.16, 15).box(-0.19, 0.19, 0.50, 0.595, -0.14, 0.14, 15); for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(a * 0.18 - 0.016, a * 0.18 + 0.016, 0, 0.50, b * 0.13 - 0.016, b * 0.13 + 0.016, 15); s.box(-0.19, 0.19, 0.16, 0.172, -0.13, 0.13, 15); const m = this.table = new THREE.Mesh(s.geo(), mat); m.position.set(FX.x, 0, FX.z); m.castShadow = m.receiveShadow = true; m.visible = false; this.group.add(m); this.box = world.solid({ x0: FX.x - 0.21, x1: FX.x + 0.21, y0: 0, y1: 0.62, z0: 15.2, z1: FX.z + 0.16, tag: 'prop', m: 'plastic', sight: false, on: false }); }
    // every doorway: g.at the wall's line, a..b the opening along it
    this.gates = P.WALLS.filter(w => !w.out).flatMap(w => w.open.filter(o => o.kind === 'gap' || o.kind === 'door').map(o => { const u = (o.u0 + o.u1) / 2, X = w.axis === 'x'; return { id: o.id || w.id + Math.round(u), X, at: w.at, a: o.u0, b: o.u1, u, x: X ? u : w.at, z: X ? w.at : u, door: o.id ? world.doors[o.id] : null, rooms: [-1, 1].map(s => (X ? P.roomAt(u, w.at + s * 0.5) : P.roomAt(w.at + s * 0.5, u))?.id), used: -99 }; }));
    this.opened = new Set(); this.clear(); this.pos.x = 23; this.pos.z = 17; this.ms = performance.now() - t0;
  }
  clear() { Object.assign(this, { call: null, visit: null, here: false, mode: 'away', modeT: 0, way: null, gap: 3, calls: 0, stay: null, stayN: 0, line: null, danger: 0, used: false, talkT: 0, sayT: -9, packT: 0, g: null, cam: false, unseen: true, sorry: 0 }); }
  snd(name, o = {}, instead) { const a = this.G?.audio; if (!a) return null; return a.play(a.bank && !a.bank[name] && instead ? instead : name, o); }
  get P() { return this.G.player; }
  far(x, z) { const p = this.P.pos; return Math.hypot(x - p.x, z - p.z); }
  tell(text, secs = 2.6, must = false) { if (!must && this.age - this.sayT < 3.5) return; this.sayT = this.age; this.G.ui.say(text, secs, true); }

  // ---------- doorways ----------
  dep(g, p, s) { return ((g.X ? p.z : p.x) - g.at) * s; }        // how far past the line of the wall, on side s
  lat(g, p) { const u = g.X ? p.x : p.z; return u < g.a ? g.a - u : u > g.b ? u - g.b : 0; }
  pt(g, u, d) { return g.X ? { x: u, z: g.at + d } : { x: g.at + d, z: u }; }
  hid(x, z, min = 1.7) { return this.far(x, z) > min && !this.seen(x, 1.95, z) && !this.seen(x, 1.3, z) && !this.seen(x, 0.4, z); }
  roomy(x, z, r = 0.2) { if (!P.roomAt(x, z)) return false; for (const c of this.world.around(x - r, z - r, x + r, z + r)) if (c.solid && c.y0 < 1.7 && c.y1 > 0.15 && c.x1 > x - r && c.x0 < x + r && c.z1 > z - r && c.z0 < z + r) return false; return true; }
  // the two places beside the frame, on side s: just inside, turned along the wall to the opening
  jambs(g, s) { return [1, -1].map(j => { const o = this.pt(g, j > 0 ? g.b + 0.36 : g.a - 0.36, s * 0.44), dx = g.X ? -j : -s * 0.42, dz = g.X ? -s * 0.42 : -j; return { ...o, j, s, yaw: Math.atan2(dx, dz), edge: this.pt(g, j > 0 ? g.b - 0.03 : g.a + 0.03, -s * 0.10) }; }).filter(o => this.roomy(o.x, o.z)); }
  at(g, s = 1) { return this.jambs(g, s)[0] || { ...this.pt(g, g.u, s * 0.6), yaw: 0 }; }
  phoneAt(g, s, open) { for (const [u, d] of [[g.u + 0.18, 0.95], [g.u - 0.18, 0.95], [g.b + 0.5, 0.75], [g.a - 0.5, 0.75], [g.u, 1.5]]) { const o = this.pt(g, u, d * s); if (this.roomy(o.x, o.z, 0.1) && this.far(o.x, o.z) > 1.8 && (open || !this.seen(o.x, 0.08, o.z))) return { ...o, yaw: Math.atan2(g.x - o.x, g.z - o.z) }; } return null; }
  usable(g) { const d = g.door; return !d || !d.hidden && !d.locked && !(d.leave > this.G.t); }
  // doorways worth calling through: near, not just used, rather those ahead of somebody who walks
  choose(n, min = 2.2, max = 12) {
    const p = this.P, id = P.roomAt(p.pos.x, p.pos.z)?.id, v = Math.hypot(p.vel?.x || 0, p.vel?.z || 0), out = [], L = this.gates.filter(g => this.usable(g)).map(g => { const d = this.far(g.x, g.z); let k = -Math.abs(d - 5.5) * 0.35 + Math.random() * 1.6 + (g.rooms.includes(id) ? 3 : 0) - 3.2 * Math.exp(-(this.age - g.used) / 25); if (v > 0.3) k += 2.4 * ((g.x - p.pos.x) * p.vel.x + (g.z - p.pos.z) * p.vel.z) / (v * (d || 1)); return { g, d, k }; }).filter(q => q.d > min && q.d < max).sort((a, b) => b.k - a.k);
    for (const { g } of L) { if (out.length >= n) break; if (out.length && !g.rooms.includes(id)) continue; const s = this.dep(g, p.pos, 1) > 0 ? -1 : 1, shut = !!g.door && g.door.k < 0.05, ph = this.phoneAt(g, s, shut); if (!ph || !this.jambs(g, s).length) continue; out.push({ g, s, ph, near: 0, spot: null, mine: false }); }
    return out;
  }

  // ---------- one call ----------
  ring(n, o = {}) {
    if (this.call || this.visit || this.here) return false; const list = this.choose(n, o.min, o.max); if (!list.length) return false; const p = o.p ?? this.pressure;
    list.forEach((q, i) => { const f = this.live[i], d = q.g.door; q.f = f; q.n = i; Object.assign(f, q.ph, { y: 0, on: true, off: 0, offTo: 0, lamp: 0 }); q.g.used = this.age; if (d && d.goal < 0.5 && !o.soft) { d.set(1, 0.55); this.opened.add(d); q.opened = true; this.snd('door_office_open', { pos: V(d.x, 1, d.z), gain: 0.9, rate: 0.85 }); } });
    this.call = { list, k: 'ring', t: 0, next: 0, dur: o.ring ?? lerp(5.6, 3.9, p), talk: o.talk ?? lerp(6, 9.5, p) + (list.length - 1) * 1.2, lineT: 0.7, said: 0, ...o }; this.calls++; if (!o.quiet) this.tell('A telephone rings.', 2.6); this.packT = 0; return true;
  }
  callStep(dt) {
    const c = this.call, p = this.P.pos; c.t += dt; const blink = this.G.settings.calm ? 0.6 : (c.t % 0.5 < 0.27 ? 1 : 0.04);
    for (const q of c.list) q.f.lamp = c.k === 'ring' ? (c.t % 3.1 < 2 ? blink : 0.04) : c.k === 'talk' ? 0.75 : Math.max(0, q.f.lamp - dt * 1.5);
    if (c.k === 'ring') {
      if ((c.next -= dt) <= 0) { c.next = 3.1; c.list.forEach((q, i) => this.snd('call_ring', { pos: V(q.f.x, 0.1, q.f.z), gain: i ? 0.8 : 1.15, rate: 1 - i * 0.07 }, 'phone_ring')); }
      if (c.t < c.dur) return; const a = this.pickSide(c); if (!a && this.cam && c.t > c.dur + 0.8) c.nobody = true; if (a || c.nobody) { if (a) this.arrive(a); c.k = 'talk'; c.t = 0; this.packT = 0; for (const q of c.list) { q.f.offTo = 1; this.snd('call_pick', { pos: V(q.f.x, 0.1, q.f.z), gain: 1 }, 'phone_pick'); } } else if (c.t > c.dur + 5) { this.stop(); }      // somebody is watching the only place it could come from: nobody answers
    } else if (c.k === 'talk') {
      if ((c.lineT -= dt) <= 0) { const q = c.list[c.said % c.list.length], L = q.n ? SECOND : FIRST, [n, text] = c.words ? c.words[c.said % c.words.length] : c.said === 0 ? L[Math.floor(Math.random() * 3)] : pick(L); c.said++; c.lineT = rnd(2.5, 4) / (c.list.length > 1 ? 1.4 : 1); const m = q.mine ? this.mouth() : V(q.f.x, 0.3, q.f.z); this.snd(n, { pos: m, gain: q.n ? 0.85 : 1, rate: q.n ? 0.88 : 1 }, 'dark_whisper'); if (q.mine) this.talkT = 1.1; if (c.said <= c.list.length || Math.random() < 0.45) this.tell(`“${text}”`, 2.2, c.said === 1); }
      if (this.here && !c.soft) { this.shiftTo(c); this.regard(dt, c); if (c.t > 1.1) this.taken(c, dt); }
      if (this.call === c && c.list.every(q => q.g.door && q.g.door.k < 0.25 && q.g.door.goal < 0.5) && c.t > 1) c.t = 99;      // a door shut in its face is an answer, too
      if (this.call === c && c.k === 'talk' && c.t > c.talk) this.tire();
    } else if (c.t > 1.6) this.end();
  }
  // on which side of which doorway it will stand. Never where it could be seen coming
  pickSide(c) {
    if (c.nobody) return null; const p = this.P.pos, by = c.list.slice().sort((a, b) => this.far(a.g.x, a.g.z) - this.far(b.g.x, b.g.z)); for (const q of by) { const s = this.dep(q.g, p, 1) > 0 ? -1 : 1; for (const S of [s, -s]) for (const o of this.jambs(q.g, S)) if (this.hid(o.x, o.z, c.soft ? 4 : 1.5)) { q.s = S; return { q, o }; } } return null; }
  arrive({ q, o }) { for (const l of this.call.list) l.mine = l === q; q.spot = o; this.put(o.x, o.z, o.yaw); this.mode = 'hold'; const side = this.awayYaw(o); this.B.snap(TALK(side)); }
  awayYaw(o) { const p = this.P.pos, a = wrap(Math.atan2(p.x - o.x, p.z - o.z) - o.yaw); return a > 0 ? -0.95 : 0.95; }      // it turns its face from you while it speaks
  put(x, z, yaw) { const B = this.B; Object.assign(B, { x, y: 0, z, yaw }); B.vel.set(0, 0, 0); this.here = true; B.group.visible = true; this.modeT = 0; this.away = 0; this.yaw = yaw; }
  // two voices and one mouth: it is always at the one you come to
  shiftTo(c) { if (c.list.length < 2 || (this.shT = (this.shT || 0) - 1) > 0) return; this.shT = 8; const q = c.list.slice().sort((a, b) => this.far(a.g.x, a.g.z) - this.far(b.g.x, b.g.z))[0], B = this.B; if (q.mine || this.hand > 0.05 || !this.hid(B.x, B.z, 2.2)) return; const s = this.dep(q.g, this.P.pos, 1) > 0 ? -1 : 1, o = this.jambs(q.g, s).find(o => this.hid(o.x, o.z, 1.8)); if (o) this.arrive({ q, o }); }
  regard(dt, c) { // the nearer you are, the more of it comes round the frame
    const q = c.list.find(l => l.mine); if (!q) return; const B = this.B, o = q.spot, p = this.P.pos, d = this.far(o.x, o.z), near = ss(5.2, 1.9, d), a = wrap(Math.atan2(p.x - B.x, p.z - B.z) - B.yaw), W = TALK(lerp(this.awayYaw(o) , clamp(a, -1.5, 1.5), ss(3.4, 2.1, d))); W.hz = lerp(0.42, 0.56, near); W.hy = lerp(0.36, 0.26, near); W.lean = 0.13 + 0.12 * near; const in1 = V(Math.sin(a), 0, Math.cos(a)); W.hx = 0.02 + 0.10 * near * in1.x; this.hand = near;
    if (d < 3.6) { W.R = arm(0.1, -0.3, 0.4, { ear: 0, cord: 0, ww: 1, curl: 0.12 }); const g = B.grip.R, e = o.edge, k = ss(1.75, 1.2, d); g.p.set(e.x, 1.30, e.z); g.p.lerp(V(p.x, 1.25, p.z), 0.4 * k); const u = o.j; q.g.X ? (g.f.set(-u * 0.12, 0.45, -o.s), g.n.set(u, 0, 0)) : (g.f.set(-o.s, 0.45, -u * 0.12), g.n.set(0, 0, u)); g.f.normalize(); g.n.normalize(); } B.want = W; }
  // the rule: who goes through, or stands in the doorway for long
  taken(c, dt) {
    const p = this.P.pos, B = this.B, d = this.far(B.x, B.z); for (const q of c.list) { const D = this.dep(q.g, p, q.s), l = this.lat(q.g, p); if (l < 0.12 && D > -0.36 && D < 1.1) return this.take(q); q.near = l < 0.3 && D > -1.15 && D <= 0 ? q.near + dt : Math.max(0, q.near - dt); if (q.near > 3.2) return this.take(q); if (this.far(q.f.x, q.f.z) < 0.9 && c.t > 1.5) return this.take(q); }
    if (d < 1.6 && !this.world.blocked(p.x, 1.3, p.z, B.x, 1.3, B.z, 'solid')) this.take(c.list.find(q => q.mine)); }
  take(q) { if (this.guest) { this.snd('call_yes', { pos: this.mouth(), gain: 1.1 }, 'dark_whisper'); this.tell('“Yes. In here.”', 2.4, true); this.tire(true); this.hurt(); return; } this.catch(); }
  tire(quick) {
    const c = this.call; if (!c || c.k === 'tire') return; const talked = c.k === 'talk'; c.k = 'tire'; c.t = quick ? 0.6 : 0; for (const q of c.list) { q.f.offTo = 0; if (talked) this.snd('call_down', { pos: V(q.f.x, 0.1, q.f.z), gain: 1.1 }, 'phone_pick'); } if (talked && !c.quiet) this.tell('The receiver is put down.', 2.4, true); if (this.here) { this.mode = 'spent'; this.modeT = 0; this.B.want = SPENT(); }
  }
  end() { const c = this.call; if (!c) return; this.call = null; for (const q of c.list) this.shutAfter(q.g.door); this.gap = this.guest ? rnd(20, 34) : lerp(6, 2.6, this.pressure) * rnd(0.8, 1.2); }
  stop() { for (const q of this.call?.list || []) { q.f.lamp = 0; this.shutAfter(q.g.door); } this.call = null; this.gap = 2.5; }
  shutAfter(d) { if (!d || !this.opened.has(d)) return; const p = this.P.pos; if (d.goal > 0.5 && Math.abs(p.x - d.x) + Math.abs(p.z - d.z) > 1.3) { d.set(0, 0.7); this.snd('door_office_close', { pos: V(d.x, 1, d.z), gain: 0.7, rate: 0.9 }); } this.opened.delete(d); if (d.goal > 0.5) (this.left ||= new Set()).add(d); }
  mouth() { const h = this.B.at.head; return this.here ? this.B.out(h.x, h.y, h.z) : V(this.pos.x, 1.6, this.pos.z); }
  leave() { this.here = false; this.B.group.visible = false; this.mode = 'away'; this.way = null; this.hand = 0; }
  // after a call it has nothing left. It stands with its face to the wall until nobody looks, and is gone
  spent(dt) {
    const B = this.B, far = this.far(B.x, B.z); this.modeT += dt; this.away = this.hid(B.x, B.z, 1.2) ? (this.away || 0) + dt : 0; if (this.away > 0.5 && this.modeT > 1) return this.leave();
    if (this.modeT > 9 && !this.way) { const id = P.roomAt(B.x, B.z), q = id && this.world.standNear(far && B.x > (id.x0 + id.x1) / 2 ? id.x0 + 0.8 : id.x1 - 0.8, (id.z0 + id.z1) / 2, 2.5); this.way = q && this.world.path(B.x, B.z, q.x, q.z) || []; B.want = SPENT(); }
    if (this.way) this.walk(dt, 0.55); if (this.modeT > (this.cam ? 3.2 : 24)) { this.G.fx.glitch = this.G.settings.calm ? 0.1 : 0.5; this.blip = 0.16; this.leave(); }      // the camera loses it before you do
  }
  walk(dt, v) { const B = this.B, L = this.way; let vx = 0, vz = 0; while (L?.length && Math.hypot(L[0].x - B.x, L[0].z - B.z) < (L.length > 1 ? 0.22 : 0.06)) L.shift(); if (L?.length) { const dx = L[0].x - B.x, dz = L[0].z - B.z, d = Math.hypot(dx, dz) || 1, a = wrap(Math.atan2(dx, dz) - B.yaw), k = clamp(1.2 - Math.abs(a)); B.yaw = wrap(B.yaw + clamp(a, -2.2 * dt, 2.2 * dt)); vx = dx / d * v * k; vz = dz / d * v * k; } B.vel.x = damp(B.vel.x, vx, 5, dt); B.vel.z = damp(B.vel.z, vz, 5, dt); if (Math.hypot(B.vel.x, B.vel.z) < 0.02) B.vel.set(0, 0, 0); B.x += B.vel.x * dt; B.z += B.vel.z * dt; return !L?.length; }
  turnTo(a, dt, r = 1.6) { const B = this.B; B.yaw = wrap(B.yaw + clamp(wrap(a - B.yaw), -r * dt, r * dt)); }

  // ---------- who only waits is rung up where they are ----------
  comeIn() {
    if (this.call || this.visit || this.here) return false; const p = this.P.pos, id = P.roomAt(p.x, p.z)?.id, W = this.world, L = (W.phones || []).filter(f => f.pos && P.roomAt(f.pos.x, f.pos.z)?.id === id && !f.ringing).map(f => ({ f, d: this.far(f.pos.x, f.pos.z) })).filter(q => q.d > 3.4 && q.d < 9).sort((a, b) => a.d - b.d);
    for (const { f } of L.slice(0, 4)) { const to = W.standNear(f.pos.x, f.pos.z, 1.8); if (!to || this.far(to.x, to.z) < 2.6) continue; for (const g of this.gates) { if (!g.rooms.includes(id) || !this.usable(g) || g.door && g.door.k < 0.6 || this.far(g.x, g.z) < 4) continue; const s = this.dep(g, p, 1) > 0 ? -1 : 1, o = this.jambs(g, s).find(q => this.hid(q.x, q.z, 4)); if (!o) continue; const gate = this.pt(g, g.u, s * 0.5), way = W.path(gate.x, gate.z, to.x, to.z); if (!way) continue; let free = 9; for (let i = 0; i < way.length; i++) { const a = way[Math.max(0, i - 1)], b = way[i]; for (let k = 0; k <= 6; k++) free = Math.min(free, this.far(lerp(a.x, b.x, k / 6), lerp(a.z, b.z, k / 6))); } if (free < 2.3) continue;
      f.ring(40); this.tell('A telephone rings. In here.', 2.6, true); this.visit = { f, to, g, o, way, back: way.slice().reverse().map(q => ({ ...q })), k: 'ring', t: 0, lineT: 0 }; this.calls++; return true; } } return false;
  }
  visitStep(dt) {
    const v = this.visit, B = this.B, p = this.P.pos; v.t += dt; const d = this.far(B.x, B.z), clear = this.here && !this.world.blocked(p.x, 1.3, p.z, B.x, 1.3, B.z, 'solid');
    if (v.k === 'ring') { if (v.t > 5) { if (this.hid(v.o.x, v.o.z, 3)) { this.put(v.o.x, v.o.z, v.o.yaw); this.mode = 'walk'; B.snap(WALK()); this.way = v.way; v.k = 'come'; v.t = 0; } else if (v.t > 11) { v.f.stop(); this.visit = null; this.gap = 2; } } return; }
    if (v.k === 'come') { B.want = WALK(); if (this.walk(dt, 0.78) || v.t > 26) { v.k = 'talk'; v.t = 0; v.lineT = 0.8; v.f.stop(); this.snd('call_pick', { pos: v.f.pos, gain: 1 }, 'phone_pick'); } }
    else if (v.k === 'talk') { this.walk(dt, 0); this.turnTo(Math.atan2(v.f.pos.x - B.x, v.f.pos.z - B.z), dt); const a = wrap(this.toPlayer() - B.yaw); B.want = TALK(d < 3.2 ? clamp(a, -1.5, 1.5) : a > 0 ? -0.8 : 0.8); B.want.bend = 0.42; if ((v.lineT -= dt) < 0) { v.lineT = rnd(2.4, 3.6); const [n, s] = pick(ASK.slice(0, 3)); this.snd(n, { pos: this.mouth(), gain: 1 }, 'dark_whisper'); this.talkT = 1.1; this.tell(`“${s}”`, 2); } if (v.t > 7.5) { v.k = 'go'; v.t = 0; this.way = v.back; this.snd('call_down', { pos: v.f.pos, gain: 1 }, 'phone_pick'); this.tell('The receiver is put down.', 2.2); } }
    else { B.want = SPENT(); const done = this.walk(dt, 0.7); if (this.hid(B.x, B.z, 2) && v.t > 1 || done) { this.visit = null; this.mode = 'spent'; this.modeT = 2; this.way = null; this.gap = lerp(6, 3, this.pressure); this.stayN = 0; } return; }
    if (clear && d < (v.k === 'come' ? 1.35 : 1.65)) this.catch();
  }

  // ---------- called by the story ----------
  start() { super.start(); this.clear(); }
  omen(k = 0) { if (this.call || this.visit || this.here || this.facing || this.state === 'grab') return false; const voice = k > 0.5; return this.ring(1, { soft: true, nobody: k < 0.65, quiet: k < 0.4, ring: voice ? 4.2 : 3.4, talk: voice ? 4.5 : 1.4, lineT: voice ? 0.8 : 99, min: 4, max: 13, p: 0.2 }); }
  stage(n, now = false) { super.stage(n, now); if (now) this.dress(0, true); }
  hunt(pressure = 0.4) { const was = this.state; super.hunt(pressure); if (this.state === 'hunt' && was !== 'hunt') { this.gap = rnd(1, 2.4); if (this.call?.soft) this.stop(); this.stay = null; } }
  calm() { super.calm(); if (this.call) this.call.k === 'ring' ? this.stop() : this.tire(true); if (this.visit) { this.visit.f.stop?.(); this.visit = null; if (this.here) { this.mode = 'spent'; this.modeT = 0; this.way = null; this.B.want = SPENT(); } } }
  hear(pos, loud) { if (this.state === 'hunt' && !this.call && loud > 0.5) this.gap = Math.min(this.gap, 1.2); }
  second(k = 0.5) { const was = this.guest; super.second(k); if (k > 0) { this.state = 'quiet'; this.level = k > 0.7 ? 2 : 1; if (!was) this.gap = rnd(8, 14); } }
  cameo(k = 0.5) { if (this.active || this.call) return false; this.clear(); this.group.visible = true; if (!this.ring(1, { soft: true, ring: 3.2, talk: 4.4, min: 4.5, max: 13, p: 0.2 })) { this.group.visible = false; return false; } this.state = 'cameo'; this.cam = true; return true; }
  next() {
    const p = this.P.pos, k = this.pressure; if (this.guest) { if (!this.ring(1, { p: 0.3 })) this.gap = 3; return; }
    if (this.stay && Math.hypot(p.x - this.stay.x, p.z - this.stay.z) < 4) this.stayN++; else { this.stay = { x: p.x, z: p.z }; this.stayN = 0; }
    if (this.stayN >= 2 && this.comeIn()) return; const n = 1 + (this.level > 1 && k > 0.42 && Math.random() < 0.65 ? 1 : 0) + (this.level > 2 && k > 0.7 && Math.random() < 0.7 ? 1 : 0); if (!this.ring(n)) this.gap = 1.2;
  }

  // ---------- caught ----------
  catch() { const was = this.state; super.catch(); if (this.state === 'grab' && was !== 'grab') this.seize(); }
  seize() {
    const p = this.P, B = this.B, W = this.world, free = a => { const x = p.pos.x + Math.sin(a) * 0.95, z = p.pos.z + Math.cos(a) * 0.95; return !W.blocked(p.pos.x, 1.2, p.pos.z, x + Math.sin(a) * 0.15, 1.2, z + Math.cos(a) * 0.15, 'solid') && a; }, a0 = this.here ? Math.atan2(B.x - p.pos.x, B.z - p.pos.z) : p.look.yaw; let a = a0; for (const o of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2, -2, Math.PI]) { const q = free(a0 + o); if (q !== false) { a = q; break; } }
    this.g = { t: 0, a, yaw: p.look.yaw, pitch: p.look.pitch, x: this.here ? B.x : p.pos.x + Math.sin(a) * 1.6, z: this.here ? B.z : p.pos.z + Math.cos(a) * 1.6 }; if (Math.hypot(this.g.x - p.pos.x, this.g.z - p.pos.z) > 2) { this.g.x = p.pos.x + Math.sin(a) * 1.6; this.g.z = p.pos.z + Math.cos(a) * 1.6; } this.visit?.f.stop?.(); this.visit = null; this.call = null; this.put(this.g.x, this.g.z, wrap(a + Math.PI)); this.mode = 'grab'; B.snap(TALK(0)); this.snd('o_sting_big', { gain: 0.9 }); this.at1 = 0;
  }
  grab(dt) {
    const g = this.g, p = this.P, B = this.B, fx = this.G.fx; g.t += dt; const k = ss(0, 0.42, g.t), e = p.eye, C = this.G.camera; p.yaw = p.look.yaw = g.yaw + wrap(g.a + Math.PI - g.yaw) * k; p.pitch = p.look.pitch = lerp(g.pitch, 0.03, k); const m = ss(0, 0.6, g.t); B.x = lerp(g.x, p.pos.x + Math.sin(g.a) * 1.12, m); B.z = lerp(g.z, p.pos.z + Math.cos(g.a) * 1.12, m); B.yaw = wrap(g.a + Math.PI); B.vel.set(0, 0, 0);
    // face to face, a little askew, the way one looks for the place where a voice comes out. And it has brought you a receiver
    const n = B.at.n1, hy = e.y - 0.03 - n.y - 0.02, close = ss(0.35, 1.3, g.t); B.want = POSE({ lean: 0.22, bend: 0.34, hx: 0.02, hy: clamp(hy, -0.25, 0.42), hz: lerp(0.36, 0.52, close), yaw: 0, pitch: -0.02, roll: lerp(-0.1, -0.34, close), L: { ear: 1, curl: 0.75 }, R: { ear: 0, ww: 1, curl: 0.35 } }); const G = B.grip.R, q = C.localToWorld(V(lerp(-0.62, -0.20, ss(0.3, 1.1, g.t)), -0.11, -0.16)); G.p.copy(q); G.f.set(-Math.sin(g.a) * 0.9, 0.35, -Math.cos(g.a) * 0.9).normalize(); G.n.set(Math.cos(g.a), 0, -Math.sin(g.a)).multiplyScalar(-1).normalize();
    if (g.t > 0.55 && !g.said) { g.said = 1; this.talkT = 2; this.snd('call_yes', { pos: this.mouth(), gain: 1.3 }, 'dark_whisper'); this.tell('“It is for you.”', 1.4, true); } { const W = this.world; if (!W.lampOwner || W.lampOwner === 'call') { W.lampOwner = 'call'; const l = W.lampLight; l.position.copy(C.localToWorld(V(0.16, 0.20, 0.10))); l.color.setRGB(1, 0.88, 0.72); l.distance = 4; l.intensity = 0.55 * k; } } fx.dread = ss(0, 0.5, g.t); fx.breath = 0.8 * k; fx.shake = this.G.settings.calm ? 0.1 : 0.35 * ss(0.5, 0, g.t); this.G.audio.set('o_fear', 1 - 0.8 * ss(0.4, 1.4, g.t)); this.used = true;
  }

  // ---------- the last corridor ----------
  face() {
    super.face(); if (this.call) this.call.k === 'ring' ? this.stop() : this.tire(true); if (this.visit) { this.visit.f.stop?.(); this.visit = null; } this.leave(); this.call = null; for (const f of this.live) f.on = false; this.line = { k: 'ring', t: 0, w: 0, next: 0.6, hold: 0, q: -1, look: 0, cut: 0, seen: 0 }; this.F.on = this.table.visible = true; this.F.off = this.F.offTo = 0; this.box.on = true; this.world.navOld = true; this.world.markShadowsDirty(); for (const T of this.trails) if (T.lvl === 9) T.m.visible = T.on = true;
    this.lampsWere ||= this.world.pickLamps('exit').map(l => [l, l.goal, l.k, l.rate, l.flicker]); this.world.light(l => l.zone === 'exit' && Math.abs(l.x - FX.x) < 1, 0.42, { rate: 2, flicker: 0.3 }); this.packT = 0; }
  behind() { const p = this.P.pos; for (const x of p.x < 34 ? [27.1, 41, 29] : [41, 27.1, 39]) if (Math.abs(x - p.x) > 5 && !this.seen(x, 1.9, 16.2) && !this.seen(x, 1, 16.2)) { this.put(x, 16.25, x < p.x ? Math.PI / 2 : -Math.PI / 2); this.mode = 'walk'; this.B.snap(WALK()); this.line.side = x < p.x ? -1 : 1; return true; } if ((this.line.wait = (this.line.wait || 0) + 1) > 240 && Math.max(41.2 - p.x, p.x - 27) > 7) { const x = 41.2 - p.x > p.x - 27 ? 41.2 : 27; this.put(x, 16.25, x < p.x ? Math.PI / 2 : -Math.PI / 2); this.mode = 'walk'; this.B.snap(WALK()); this.line.side = x < p.x ? -1 : 1; this.G.fx.glitch = this.G.settings.calm ? 0.1 : 0.5; this.blip = 0.16; return true; } return false; }      // watched all the way: the camera misses a moment
  come(x, z, v, dt) { this.way = [{ x, z: clamp(z, 15.7, 16.7) }]; const F = FX; if (Math.min(this.B.z, z) < 16.0 && Math.abs(this.B.x - F.x) < 0.8) this.way = [{ x: this.B.x + Math.sign(x - this.B.x) * 0.4, z: 16.3 }]; return this.walk(dt, v); }
  faceStep(dt) {
    const L = this.line, F = this.F, p = this.P, B = this.B, G = this.G, d = this.far(FX.x, FX.z + 0.3), fpos = V(F.x, F.y + 0.05, F.z); if (this.faced >= 1) { if (this.here) { this.spent(dt); } F.lamp = Math.max(0, F.lamp - dt); return; } 
    const looks = d < 1.25 && this.seen(F.x, F.y + 0.12, F.z) > 0.25, want = looks && (d < 0.95 || G.input.pressed.has('KeyE')), db = this.here ? this.far(B.x, B.z) : 99, sb = this.here ? this.seen(this.head.x, this.head.y, this.head.z) : 0;
    if (L.k === 'ring' || L.k === 'cut') {
      L.w += dt; F.lamp = L.k === 'cut' ? 0.5 : G.settings.calm ? 0.6 : L.w % 3.1 < 2 && L.w % 0.5 < 0.27 ? 1 : 0.05; if (L.k === 'ring' && (L.next -= dt) <= 0) { L.next = 3.1; this.snd('call_ring', { pos: fpos, gain: 1.3 }, 'phone_ring'); if (!L.told) { L.told = 1; this.tell('A telephone rings.', 2.8, true); } }
      L.hold = want ? L.hold + dt * (G.input.pressed.has('KeyE') ? 9 : 1) : 0; if (L.hold > 0.55) { L.k = 'line'; L.hold = 0; L.w = 0; L.cut = 0; F.offTo = 2; this.snd('call_pick', { pos: fpos, gain: 1.1 }, 'phone_pick'); G.audio.hush?.(2.2); if (L.t > 0) L.t = Math.max(0, L.t - 2); L.q = Math.min(L.q, Math.floor((L.t - 1.8) / 5) - 0); return; }
      // let it ring, or walk away from it, and somebody else comes to answer
      if (L.w > (L.k === 'cut' ? 2.5 : 48)) { if (!this.here) this.behind(); else { B.want = WALK(); this.come(p.pos.x, p.pos.z, L.k === 'cut' ? 1.0 : 0.85, dt); } } if (this.here && db < 1.25) return this.catch();
    } else {
      F.lamp = 0.8; const near = d < 1.5, turned = sb > 0.2; if (!near) { L.k = 'cut'; L.w = 0; F.offTo = 1; this.snd('call_down', { pos: fpos, gain: 1.2 }, 'phone_pick'); this.tell('The line is cut.', 2.4, true); return; } if (!turned) L.t += dt;
      const n = Math.floor((L.t - 1.8) / 5), into = (L.t - 1.8) - n * 5; if (n > L.q && n < ASK.length && n >= 0) { L.q = n; L.ans = false; const [s, text] = ASK[n]; this.snd(s, { pos: n < 3 ? null : this.here ? this.mouth() : null, gain: 1 }, 'dark_whisper'); this.talkT = 1; this.tell(`“${text}”`, 2.4, true); } if (n === L.q && n >= 0 && n < ASK.length && !L.ans && into > 2.7) { L.ans = true; this.tell(`You say: “${ASK[n][2]}”`, 1.9, true); }
      // while you talk it comes along the corridor, stops behind you, and speaks with you
      if (L.t > 7 && !this.here) this.behind(); if (this.here) { const s = L.side || -1, tx = p.pos.x + s * 1.15, tz = Math.min(16.65, p.pos.z + 0.45); if (turned) { L.look += dt; this.walk(dt, 0); if (db > 2) B.want = TALK(wrap(this.toPlayer() - B.yaw) > 0 ? -1 : 1); if (L.look > (L.q >= 3 ? 1.7 : 5)) return this.catch(); } else { L.look = Math.max(0, L.look - dt * 0.2); if (this.come(tx, tz, 0.62, dt)) { this.turnTo(this.toPlayer(), dt); B.want = TALK(0); B.want.hy = 0.10; B.want.hz = 0.50; B.want.lean = 0.24; B.want.pitch = 0; if (this.age > (this.bT || 0)) { this.bT = this.age + 4; this.snd('dark_breath', { pos: this.mouth(), gain: 0.7 }); } } else B.want = WALK(); } }
      this.faced = Math.min(0.99, L.t / 27.5); if (L.t >= 27.5) { this.faced = 1; F.offTo = 1; const at = this.here ? this.mouth() : V(p.pos.x + Math.sin(p.yaw) * 1.2, 1.4, p.pos.z + Math.cos(p.yaw) * 1.2); this.snd('call_down', { pos: at, gain: 1.4 }, 'phone_pick'); this.tell('Behind you, a receiver is put down.', 3.5, true); this.mode = 'spent'; this.modeT = 0; this.way = null; B.want = SPENT(); B.vel.set(0, 0, 0); }
    }
    const m = L.k === 'line' ? 0.25 + 0.55 * ss(7, 22, L.t) : this.here ? ss(8, 1.5, db) : 0; this.pict(m);
  }
  pict(m) { const G = this.G; this.danger = m; if (this.guest || this.cam) return; if (m > 0.01) this.used = true; else if (!this.used) return; const fx = G.fx; fx.dread = 0.55 * m; fx.breath = 0.6 * ss(0.4, 1, m); G.audio.set('o_fear', 0.75 * m); if (m <= 0.01) { fx.dread = fx.breath = 0; G.audio.set('o_fear', 0); this.used = false; } }

  // ---------- the floor ----------
  dress(dt, now) {
    const lv = this.level, swap = (o, x, y, z, set) => { const w = o.lvl <= lv; if (o.on === w) return; if (now || this.far(x, z) > 2.2 && !this.seen(x, y, z) && !this.seen(x, y + 0.5, z)) { o.on = w; set?.(w); } }; if (!now && (this.dressT = (this.dressT || 0) - dt) > 0) return; this.dressT = 0.2;
    for (const f of this.phones) swap(f, f.x, 0.1, f.z); for (const h of this.hang) swap(h, h.x, h.y, h.z); for (const s of this.sheets) { if (s.c) { s.x = s.c.x; s.z = s.c.z; s.yaw = s.c.yaw; } swap(s, s.x, s.y + 0.4, s.z); } for (const T of this.trails) { if (T.lvl === 9) continue; const w = T.lvl <= lv; if (T.on !== w && (now || !T.pts.some(q => this.seen(q.x, q.y, q.z)))) T.m.visible = T.on = w; }
  }
  // the ones that are near enough to be seen, in a row for the graphics card
  pack(dt) {
    for (const f of [...this.live, this.F]) if (f.off !== f.offTo) { const s = dt * 2.6; f.off = f.off < f.offTo ? Math.min(f.offTo, f.off + s) : Math.max(f.offTo, f.off - s); this.packT = 0; } const p = this.P.pos, cam = this.G.camera; let sway = false; for (const h of this.hang) if (h.on) { const d = this.far(h.x, h.z); if (d < 9) { sway = true; const push = d < 0.75 ? 0.75 - d : 0; h.v += (-h.k * 11 - h.v * 0.5 + push * 9 * (this.P.moving || 0)) * dt; h.k = clamp(h.k + h.v * dt, -0.7, 0.7); } }
    const yw = this.P.look.yaw, turned = Math.abs(wrap(yw - (this.packY ?? 9))) > 0.02; if ((this.packT -= dt) > 0 && !sway && !turned && !this.call && this.F.off < 1.5) return; this.packT = 0.3; this.packY = yw; const fx = -Math.sin(yw), fz = -Math.cos(yw), out = q => { const x = q.x - p.x, z = q.z - p.z, d = Math.hypot(x, z); return d > 17 || d > 4.5 && x * fx + z * fz < 0.1 * d; }; const M = this._m ||= new THREE.Matrix4(), M2 = this._m2 ||= new THREE.Matrix4(), q = this._q ||= new QT(), v = this._v ||= V(), one = this._1 ||= V(1, 1, 1), e = this._e ||= new THREE.Euler(), mP = this.mP, mH = this.mH, mC = this.mC; let np = 0, nh = 0, nc = 0; const hand = (m, tone) => { mH.setMatrixAt(nh, m); mH.geometry.attributes.aI.setXY(nh++, 0, tone); };
    for (const f of [...this.live, this.F, ...this.phones]) { if (!f.on || out(f) || np >= 24) continue; M.compose(v.set(f.x, f.y, f.z), q.setFromEuler(e.set(0, f.yaw, 0)), one); mP.setMatrixAt(np, M); mP.geometry.attributes.aI.setXY(np++, f.lamp * 3.2, f.tone); const o = Math.min(1, f.off), k = smooth(o);
      if (f.off > 1.5) { M2.compose(v.set(-0.17, -0.10, -0.20), q.setFromEuler(e.set(0.5, 1.35, 1.15)), one).premultiply(cam.matrixWorld); hand(M2, f.tone); } else { M2.compose(v.set(lerp(0, 0.17, k), lerp(0.089, 0.030, k) + 0.12 * Math.sin(Math.PI * k), lerp(-0.054, 0.04, k)), q.setFromEuler(e.set(k * 1.45, k * (1.1 + Math.sin(f.a * 7) * 0.5), 0)), one).premultiply(M); hand(M2, f.tone); } }
    for (const h of this.hang) { if (!h.on || out(h)) continue; const L = H - h.y, a = h.a, s = h.k + 0.018 * Math.sin(this.age * 1.1 + a), sx = Math.sin(a) * s, sz = Math.cos(a) * s; q.setFromEuler(e.set(sx, 0, sz)); M.compose(v.set(h.x, H, h.z), q, one); M2.makeScale(1, L - 0.09, 1).setPosition(0, -(L - 0.09), 0); mC.setMatrixAt(nc, M2.premultiply(M)); mC.geometry.attributes.aI.setXY(nc++, 0, 0); M2.compose(v.set(0, -L, 0), q.setFromEuler(e.set(0, a, Math.PI / 2, 'YXZ')), one); e.order = 'XYZ'; hand(M2.premultiply(M), Math.floor(a * 3) % 4); }
    mP.count = np; mH.count = nh; mC.count = nc; for (const m of [mP, mH, mC]) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aI.needsUpdate = true; }
    this.mS.forEach((m, t) => { let n = 0; for (const s of this.sheets) if (s.t === t && s.on && !s.c?.hidden && !out(s)) { M.compose(v.set(s.x, s.y, s.z), q.setFromEuler(e.set(0, s.yaw, 0)), one); m.setMatrixAt(n++, M); } m.count = n; m.instanceMatrix.needsUpdate = true; });
  }
  // the red lamp of the telephone that rings, on the walls round it. The building lends its one bare lamp for it
  glow() {
    if (this.state === 'grab') return;
    const W = this.world, f = this.facing ? (this.line && this.faced < 1 ? this.F : null) : this.call && !this.guest && !this.cam && (this.call.k !== 'tire') ? this.call.list.map(q => q.f).sort((a, b) => this.far(a.x, a.z) - this.far(b.x, b.z))[0] : null; if (f && (!W.lampOwner || W.lampOwner === 'call')) { W.lampOwner = 'call'; const l = W.lampLight; l.position.set(f.x + Math.sin(f.yaw) * 0.12, f.y + 0.22, f.z + Math.cos(f.yaw) * 0.12); l.color.setRGB(1, 0.16, 0.05); l.distance = 5; l.intensity = 0.95 * f.lamp; } else if (W.lampOwner === 'call') { W.lampOwner = null; W.lampLight.intensity = 0; }
  }
  tone() { const a = this.G.audio; if (!a.voice || !a.bank?.call_tone) return; let b = null, bd = 4.5; if (this.active && this.state !== 'grab') for (const o of [...this.hang, ...this.phones]) if (o.on && (o.lvl === 3 || o.off)) { const d = this.far(o.x, o.z); if (d < bd) { bd = d; b = o; } } if (b) { const at = V(b.x, b.y + 0.05, b.z); if (!this.hum) this.hum = a.voice('call_tone', at, { gain: 0 }); this.hum?.move?.(at); this.hum?.gain?.(0.5 * ss(4.5, 0.8, bd)); } else if (this.hum) { this.hum.stop?.(0.4); this.hum = null; } }

  reset() {
    const G = this.G; super.reset(); if (this.visit) this.visit.f.stop?.(); for (const d of [...this.opened, ...(this.left || [])]) if (d.goal > 0) d.set(0, 99); this.opened.clear(); this.left?.clear(); this.leave(); this.hum?.stop?.(0.1); this.hum = null;
    for (const o of [...this.phones, ...this.live, this.F, ...this.hang, ...this.sheets]) o.on = false; for (const f of [...this.live, this.F]) f.off = f.offTo = f.lamp = 0; for (const h of this.hang) h.k = h.v = 0; for (const T of this.trails) T.on = T.m.visible = false; for (const m of [this.mP, this.mH, this.mC, ...this.mS]) m.count = 0; this.table.visible = false; if (this.box.on) { this.box.on = false; this.world.navOld = true; this.world.markShadowsDirty(); }
    if (this.lampsWere) { for (const [l, g, k, r, f] of this.lampsWere) { l.goal = g; l.k = k; l.rate = r; l.flicker = f; l.glow?.(k); } this.lampsWere = null; } if (this.world.lampOwner === 'call') { this.world.lampOwner = null; this.world.lampLight.intensity = 0; }
    if (G && (this.used || this.blip > 0)) { G.fx.dread = G.fx.breath = G.fx.glitch = G.fx.shake = 0; G.audio.set('o_fear', 0); } this.blip = 0; this.B.talkTo = 0; this.clear();
  }

  update(dt, t, G) {
    super.update(dt, t, G); const B = this.B; if (this.blip > 0 && (this.blip -= dt) <= 0) G.fx.glitch = 0; if (this.talkT > 0) this.talkT -= dt; B.talkTo = this.talkT > 0 ? 1 : 0;
    if (this.state === 'grab') this.grab(dt); else if (this.facing) this.faceStep(dt);
    else {
      if (this.call) this.callStep(dt); else if (this.visit) this.visitStep(dt); else if ((this.state === 'hunt' || this.guest) && !this.here && (this.gap -= dt) <= 0) this.next();
      if (this.state !== 'grab') { if (this.here && this.mode === 'spent') this.spent(dt); let m = 0; if (this.call?.k === 'talk' && !this.call.soft) for (const q of this.call.list) m = Math.max(m, ss(7, 1.4, this.far(q.g.x, q.g.z))); if (this.visit && this.here && this.visit.k !== 'go') m = Math.max(m, ss(8, 1.6, this.distance())); this.pict(damp(this.danger, m, 2.5, dt) < 0.01 ? 0 : damp(this.danger, m, 2.5, dt)); if (this.cam && !this.call && !this.here) return this.reset(); }
    }
    if (this.here) { if (this.mode === 'hold' || this.mode === 'spent' && !this.way) { B.vel.set(0, 0, 0); } B.update(dt, this.mode === 'grab' ? 7 : 3); this.pos.x = B.x; this.pos.z = B.z; this.yaw = B.yaw; const h = B.at.head; B.out(h.x, h.y + 0.05, h.z, this.head); } this.unseen = !this.here;
    this.dress(dt); this.pack(dt); this.glow(); if ((this.toneT = (this.toneT || 0) - dt) < 0) { this.toneT = 0.15; this.tone(); }
  }
}
