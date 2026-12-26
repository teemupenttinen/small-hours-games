// The company doctor. Three metres of somebody folded in under the ceiling, in a white coat that is buttoned up the back, pushing a steel trolley on which one wheel squeaks. No harm is meant: it measures, it notes, it taps.
// The small round mirror on its forehead throws a hard disc of light, and where the disc is, there it looks.
//
// How it plays. While the wheel squeaks you know where it is. It hears you: the trolley stops, and from then on it makes no sound at all; it has let go of the trolley and comes to look. `seen` (0..1, never shown) is how much of you it has noticed: the disc
// fills it in about a second, the corner of its eye much more slowly, a desk or a cloth between you not at all. At 1 a bell is rung: you have been called, and it comes. Out of its sight it loses you, bends down where you were last, looks, and goes back to its round.
// For the story: seen, act.kind (what it is doing), cart (where the trolley stands), unseen (it is not on the floor at all).
import * as THREE from 'three';
import * as P from '../plan.js';
import { Fear } from './base.js';

const { clamp, lerp, ss, H } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rnd = (a = 0, b = 1) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), pick = a => a[Math.floor(Math.random() * a.length)], X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI;
export const INFO = { id: 'doctor', label: 'the doctor', rule: 'Stay out of its sight. It looks where the light falls.', face: 'Sit down, and hold still for it.',
  stage1: 'You have an appointment. You did not make it.', stage2: 'It looks where it rolls. Get under something.', stage3: 'When the wheel stops, it has heard you.',
  hints: { stage1: 'You have an appointment. You did not make it.', stage2: 'It looks where it rolls. Get under something.', stage3: 'When the wheel stops, it has heard you.' },
  caught: { head: 'Kept in', text: 'It only wants to know what is wrong with you. It will go on looking until it has found something.' },
  faced: 'You sat still. It measured you, tapped you, held the light to you, and wrote down one word. You saw it when it turned the page: nothing.' };

// ---------- the body (tailored by tools/office/doctor-body.mjs) ----------
let S = null;
function unpack(buf) {
  if (S) return S; const n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), get = (T, [at, len]) => new T(buf, 4 + n + at, len), a = get(Uint16Array, meta.pos), k = a.length / 3, pos = new Float32Array(k * 3); for (let i = 0; i < k * 3; i++) pos[i] = meta.lo[i % 3] + a[i] / 65535 * meta.R;
  const g = new THREE.BufferGeometry(), A = (n, arr, c, norm) => g.setAttribute(n, new THREE.BufferAttribute(arr, c, norm)); A('position', pos, 3); A('normal', get(Int8Array, meta.nor), 4, true); A('info', get(Uint8Array, meta.info), 4); A('uv', get(Int16Array, meta.uv), 2); A('skinIndex', get(Uint8Array, meta.si), 4); A('skinWeight', get(Uint8Array, meta.sw), 4, true); g.setIndex(new THREE.BufferAttribute(get(Uint16Array, meta.idx), 1)); g.boundingSphere = new THREE.Sphere(V(0, 1.2, 0.3), 2.6);
  const names = meta.bones.map(b => b[0]), par = {}, rest = {}, end = {}; for (const [m, p, at, e] of meta.bones) { par[m] = p; rest[m] = V(...at); end[m] = V(...e); } return (S = { names, par, rest, end, geo: g, palm: V(...meta.palm), thumb: V(...meta.thumb), along: V(...meta.along), eye: V(...meta.eye) });
}
const NOISE = `
  float mH( vec3 p ) { p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
  float mN( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
    return mix( mix( mix( mH( i ), mH( i + vec3( 1, 0, 0 ) ), f.x ), mix( mH( i + vec3( 0, 1, 0 ) ), mH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( mH( i + vec3( 0, 0, 1 ) ), mH( i + vec3( 1, 0, 1 ) ), f.x ), mix( mH( i + vec3( 0, 1, 1 ) ), mH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`;
// White cloth a metre from a torch would burn out: pale things press together the brighter they are lit, as they do on a small sensor
const PRESS = k => `{ float hl = dot( reflectedLight.directDiffuse, vec3( .3, .6, .1 ) ); reflectedLight.directDiffuse /= 1. + hl * ${k}; hl = dot( reflectedLight.directSpecular, vec3( .3, .6, .1 ) ); reflectedLight.directSpecular /= 1. + hl * 1.5; }`;
// Cotton, rubber, leather, skin, steel and one eye in one material; info.x says which: 0 coat 1 skin 2 glove 3 leather 4 mirror 5 eye 6 mask 7 trousers 8 clog 9 button 10 inside of the coat
function flesh() {
  const u = { uLamp: { value: 0 }, uPupil: { value: 0.5 }, uLook: { value: new THREE.Vector2() }, uDamp: { value: 0 }, uSelf: { value: 0 } }, m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, envMapIntensity: 0.5 }); m.userData.u = u; m.userData.sways = true; m.name = 'doctor';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 info; varying vec4 vI; varying vec3 vR; varying vec2 vU; varying mat3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vI = vec4( info.x, info.yz / 255., 0. ); vR = position; vU = uv / 5000.;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n#ifdef USE_SKINNING\n vB = mat3( modelViewMatrix ) * mat3( skinMatrix );\n#else\n vB = mat3( modelViewMatrix );\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec4 vI; varying vec3 vR; varying vec2 vU; varying mat3 vB; uniform float uLamp, uPupil, uDamp, uSelf; uniform vec2 uLook;${NOISE}
      float gId = 0., gAo = 1., gRg = .8, gMt = 0.; vec3 gBp = vec3( 0. ), gEm = vec3( 0. );
      vec3 mG( vec3 p, float e ) { float o = mN( p ); return vec3( mN( p + vec3( e, 0., 0. ) ) - o, mN( p + vec3( 0., e, 0. ) ) - o, mN( p + vec3( 0., 0., e ) ) - o ) / e; }`)
      .replace('#include <color_fragment>', `
      { gId = floor( vI.x + .5 ); gAo = vI.y; float px = length( fwidth( vR ) ), near = smoothstep( .0022, .0004, px ), n1 = mN( vR * 9. ), n2 = mN( vR * 31. + 4. ), n3 = mN( vR * 140. ); vec3 c;
        if ( gId < .5 || gId > 9.5 ) { // cotton, boiled many times. Creased everywhere, grey where hands and floors have been
          c = vec3( .455, .452, .425 ) * ( .90 + .16 * n1 ); float low = smoothstep( .95, .46, vR.y ), dirt = smoothstep( .45, .8, n1 * .5 + n2 * .35 + .3 * low ); c = mix( c, vec3( .25, .235, .19 ), dirt * ( .18 + .5 * low ) ); c = mix( c, vec3( .36, .32, .22 ), smoothstep( .5, .75, mN( vR * 5. + 11. ) ) * .45 );
          vec3 q = vR * vec3( 1., .42, 1. ); gBp += mG( q * 17., .12 ) * .11 + mG( vR * vec3( 34., 21., 34. ) + 7., .15 ) * .055; { float m2 = smoothstep( .5, .72, mN( vR * 6. + 17. ) ); gBp += mG( vR * vec3( 23., 60., 23. ) + 3., .2 ) * .10 * m2 + mG( vR * vec3( 70., 26., 70. ), .2 ) * .05 * smoothstep( .5, .7, n2 ); }
          vec2 w = vU * 2600.; float tw = sin( w.x + w.y * .5 ) * near; gBp += vec3( tw, tw * .5, 0. ) * .05; c *= 1. + .05 * tw; gRg = .93;
          if ( gId < .5 && vR.z < .1 && abs( vU.x ) < .06 ) { // where it is buttoned
            float x = vU.x - .011, near2 = vI.z, gap = .0052 * near2 * near2 + .0012; c *= mix( .035, 1., smoothstep( gap * .55, gap, abs( x ) ) ); c *= 1. - .35 * smoothstep( .004, 0., abs( x + .024 ) - .0006 ) * step( .3, fract( vU.y * 210. ) ) * near; gBp.x += .35 * smoothstep( .006, .0, abs( x ) - gap ) * sign( x ); }
          if ( gId > 9.5 ) c *= .42; }
        else if ( gId < 1.5 ) { // skin that has been kept indoors
          c = mix( vec3( .285, .255, .225 ), vec3( .205, .175, .155 ), n2 ); c = mix( c, vec3( .27, .14, .11 ), .30 * smoothstep( .5, .8, mN( vR * 22. + 3. ) ) ); c = mix( c, vec3( .14, .085, .055 ), smoothstep( .68, .82, mN( vR * 88. + 9. ) ) * smoothstep( .35, .6, n1 ) * .5 ); c = mix( c, vec3( .17, .175, .20 ), .55 * smoothstep( .10, .0, abs( mN( vR * vec3( 17., 9., 17. ) + 21. ) - .5 ) ) );
          gBp += mG( vR * 420., .3 ) * .06 * near + mG( vR * 95., .2 ) * .07 + mG( vR * vec3( 60., 190., 60. ), .2 ) * .05 * smoothstep( .3, .6, n1 ); gRg = mix( .60, .42, n1 ); c *= .7 + .3 * smoothstep( .3, .9, gAo ); }
        else if ( gId < 2.5 ) { // old rubber gloves, too long in the fingers, still a little of the powder in the folds
          c = mix( vec3( .335, .225, .118 ), vec3( .235, .150, .080 ), n1 * .6 + n2 * .4 ); c = mix( c, vec3( .40, .355, .28 ), smoothstep( .55, .8, n2 ) * .35 + .25 * smoothstep( .8, .45, gAo ) ); float r = sin( vU.y * 900. + 5. * n2 ) * smoothstep( .35, .7, mN( vR * 46. ) ); gBp += mG( vR * vec3( 90., 60., 90. ), .2 ) * .11 + vec3( 0., r, r ) * .10 * near; gRg = .34 + .22 * n2; }
        else if ( gId < 3.5 ) { c = vec3( .050, .030, .019 ) * ( .6 + .9 * n2 ); gBp += mG( vR * 160., .2 ) * .12; gRg = .5; c *= mix( 1., .5, smoothstep( .009, .011, abs( vU.y ) ) ); }
        else if ( gId < 4.5 ) { float r = length( vU ); gMt = 1.; c = vec3( .62, .60, .56 ) * ( .82 + .2 * n3 ); gRg = mix( .34, .08 + .10 * n2, vI.z ); if ( vI.z > .5 ) { float th = atan( vU.y, vU.x ); c *= .93 + .07 * sin( r * 5200. ) * near; gEm = vec3( 1., .955, .86 ) * smoothstep( .0430, .0405, r ) * ( .75 + .25 * smoothstep( .05, .0, r ) ); } }
        else if ( gId < 5.5 ) { vec2 e = vU - uLook * .25; float r = length( e ), iris = smoothstep( .50, .46, r ), pu = uPupil * .46, pup = smoothstep( pu + .03, pu - .02, r ), a = atan( e.y, e.x ), fib = mN( vec3( a * 9., r * 6., 1. ) ) * .6 + .4 * mN( vec3( a * 23., r * 3., 5. ) );
          c = mix( vec3( .42, .37, .33 ), vec3( .30, .09, .06 ), smoothstep( .10, .02, abs( mN( vec3( e * 7., 3. ) ) - .5 ) ) * .6 * smoothstep( .4, .9, r ) ); c = mix( c, mix( vec3( .30, .33, .34 ), vec3( .10, .125, .135 ), fib ) * ( .6 + .6 * smoothstep( .1, .4, r ) ), iris ); c = mix( c, vec3( .03 ), smoothstep( .055, 0., abs( r - .475 ) ) * .8 ); c = mix( c, vec3( .0015 ), pup ); gRg = .05; }
        else if ( gId < 6.5 ) { c = vec3( .43, .435, .42 ) * ( .85 + .2 * n2 ); float wet = uDamp * exp( -dot( vU * vec2( 24., 24. ) + vec2( 0., 2.1 ), vU * vec2( 24., 24. ) + vec2( 0., 2.1 ) ) ); c *= 1. - .45 * wet; c *= .62 + .38 * smoothstep( .0, .5, vI.z ); vec2 w = vU * 5200.; float tw = sin( w.x ) * sin( w.y ) * near; gBp += vec3( tw, tw, 0. ) * .10 + mG( vR * 70., .2 ) * .06; gRg = mix( .95, .6, wet ); }
        else if ( gId < 7.5 ) { c = vec3( .040, .042, .047 ) * ( .7 + .6 * n2 ); vec2 w = vU * 2400.; float tw = sin( w.x * 2. + w.y ) * near; c *= 1. + .2 * tw; gBp += mG( vR * vec3( 30., 18., 30. ), .15 ) * .09; gRg = .96; }
        else if ( gId < 8.5 ) { c = vec3( .43, .43, .405 ) * ( .85 + .2 * n1 ); float sc = smoothstep( .70, .85, mN( vR * vec3( 60., 260., 60. ) ) ) * .5 + smoothstep( .034, .006, vR.y ) * n2 * 1.3; c = mix( c, vec3( .10, .095, .085 ), saturate( sc ) * .7 ); gBp += mG( vR * 60., .2 ) * .04; gRg = .42 + .3 * n2; }
        else { float r = length( vU ), h = 1.; for ( int i = 0; i < 4; i++ ) { vec2 o = vec2( i < 2 ? -.0017 : .0017, ( i == 0 || i == 2 ) ? -.0017 : .0017 ); h = min( h, smoothstep( .0007, .0011, length( vU - o ) ) ); } c = vec3( .42, .40, .34 ) * mix( .08, 1., h ); gRg = .3; }
        c *= mix( .45, 1., smoothstep( .05, .75, gAo ) ); diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRg;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMt;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize( normal - vB * gBp );')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float f = saturate( dot( normal, normalize( vViewPosition ) ) ); totalEmissiveRadiance += gEm * uLamp * ( .5 + 34. * pow( f, 40. ) ); totalEmissiveRadiance += diffuseColor.rgb * uSelf; }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float ao = gAo; reflectedLight.directDiffuse *= mix( .5, 1., smoothstep( .1, .7, ao ) ); reflectedLight.indirectDiffuse *= ao; reflectedLight.directSpecular *= smoothstep( .1, .6, ao ); reflectedLight.indirectSpecular *= ao * ao; ${PRESS('1.35')} }`);
  };
  m.customProgramCacheKey = () => 'doctor-body'; return m;
}
const FING = ['i', 'm', 'r', 'p', 't'], SK = 8, _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _g = V(), _m = new THREE.Matrix4(), _q = Q(), _q2 = Q(), _eu = new THREE.Euler(0, 0, 0, 'YXZ');
const basis = (d, p, out = Q()) => { _c.copy(d).normalize(); _d.copy(p).addScaledVector(_c, -p.dot(_c)).normalize(); _e.crossVectors(_c, _d); return out.setFromRotationMatrix(_m.makeBasis(_c, _d, _e)); };
// How the trunk is held. drop: hips lowered; back: hips moved back; a..d: how far hips, back, chest and shoulders bend forward on top of how it always stands; n: the neck, against the rest
const POSE = {
  walk: { drop: 0, back: 0, a: 0, b: 0, c: 0, d: 0, n: 0 },
  duck: { drop: 0.34, back: 0.10, a: 0.20, b: 0.16, c: 0.10, d: 0.02, n: -0.30 },
  low: { drop: 0.40, back: 0.26, a: 0.52, b: 0.34, c: 0.24, d: 0.10, n: -0.45 },
  floor: { drop: 0.70, back: 0.30, a: 0.74, b: 0.48, c: 0.34, d: 0.14, n: -0.35 },
};
const HANG = [0.28, 0.34, 0.40, 0.48, 0.25], GRIP = [1.18, 1.22, 1.22, 1.16, 0.75], FLAT = [0.06, 0.05, 0.07, 0.12, 0.08];
class Body {
  constructor(assets) {
    unpack(assets.office.doctor); const b = this.b = {}, list = []; this.group = new THREE.Group(); this.group.name = 'the doctor'; this.p = {}; this.q = {}; this.off = {};
    for (const n of S.names) { const o = b[n] = new THREE.Bone(), r = S.par[n]; this.off[n] = r ? S.rest[n].clone().sub(S.rest[r]) : S.rest[n].clone(); o.position.copy(S.rest[n]); list.push(o); this.p[n] = S.rest[n].clone(); this.q[n] = Q(); }
    this.mat = flesh(); this.u = this.mat.userData.u; const m = this.mesh = new THREE.SkinnedMesh(S.geo, this.mat); for (const o of list) m.add(o); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(list)); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m);
    this.fix = {}; for (const s of ['L', 'R']) { const f = v => (s === 'L' ? v.clone() : V(-v.x, v.y, v.z)), dir = (n, to) => S.rest[to].clone().sub(S.rest[n]), inv = (d, p) => basis(d, p).invert(), A = f(S.along), N = f(S.palm); for (const [n, to, p] of [['uarm', 'farm', V(0, 0, -1)], ['farm', 'hand', V(0, 0, -1)], ['thigh', 'shin', Z], ['shin', 'foot', Z]]) this.fix[n + s] = inv(dir(n + s, to + s), p); this.fix['hand' + s] = inv(A, N); this.fix['axis' + s] = V().crossVectors(A, N).normalize(); this.fix['taxis' + s] = V().crossVectors(S.end['t3' + s].clone().sub(S.rest['t1' + s]).normalize(), N).normalize(); this.fix['palm' + s] = N; }
    const D = (a, c) => S.rest[a].distanceTo(S.rest[c]); this.len = { ua: D('uarmL', 'farmL'), fa: D('farmL', 'handL'), th: D('thighL', 'shinL'), sh: D('shinL', 'footL') };
    this.w = { ...POSE.walk, tw: 0, side: 0, sway: 1 }; this.c = { ...this.w }; this.rate = 3.2; this.aim = { yaw: 0, pitch: 0.15, roll: 0 }; this.head = { yaw: 0, pitch: 0.15, roll: 0 }; this.headRate = 3; this.mir = 0; this.mirTo = 0; this.puff = 0; this.cadence = 0;
    const arm = () => ({ k: 0, want: 0, rate: 4, at: V(), d: V(0, -1, 0), p: V(1, 0, 0), curl: [...HANG], to: [...HANG], fr: 7, spread: 0, out: 1 }); this.arm = { L: arm(), R: arm() };
    this.foot = { L: { x: 0, y: 0, z: 0, k: 1, a: V(), b: V(), t: 0.4, r: 0 }, R: { x: 0, y: 0, z: 0, k: 1, a: V(), b: V(), t: 0.4, r: 0 } }; this.last = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0 }; this.t = Math.random() * 40; this.sink = 0;
    // the skirt: eight strings of cloth with weights at the joints
    this.sk = []; for (let k = 0; k < SK; k++) for (let l = 1; l <= 3; l++) { const top = S.rest[`sk${k}_${l - 1}`], at = l < 3 ? S.rest[`sk${k}_${l}`] : S.end[`sk${k}_2`]; this.sk.push({ k, l, off: at.clone().sub(top), len: at.distanceTo(top), p: V(), o: V() }); }
    this.fresh = true;
  }
  home(s, x, z, yaw, out) { const w = 0.125 + 0.06 * this.c.drop, k = s === 'L' ? w : -w, f = (s === 'L' ? 0.07 : -0.05) + 0.02, c = Math.cos(yaw), n = Math.sin(yaw); return out.set(x + c * k + n * f, 0, z - n * k + c * f); }
  // it is somewhere else now: feet under the body, cloth at rest
  land(x, z, yaw) { Object.assign(this.last, { x, z, vx: 0, vz: 0, yaw }); for (const s of ['L', 'R']) { const f = this.foot[s], h = this.home(s, x, z, yaw, _a); f.x = h.x; f.z = h.z; f.y = f.r = 0; f.k = 1; const A = this.arm[s]; A.k = A.want; A.curl = [...A.to]; } Object.assign(this.c, this.w); Object.assign(this.head, this.aim); this.mir = this.mirTo; this.fresh = true; }
  pose(name, o) { Object.assign(this.w, typeof name === 'string' ? POSE[name] : name, o); return this; }
  // between two poses
  blend(a, b, k, o) { const A = POSE[a], B = POSE[b]; for (const i in A) this.w[i] = lerp(A[i], B[i], k); return Object.assign(this.w, o); }
  reach(s, want, { at, d, p, curl, rate = 4, fr = 7, spread = 0, out = 1 } = {}) { const a = this.arm[s]; a.want = want; a.rate = rate; a.fr = fr; if (at) a.at.copy(at); if (d) a.d.copy(d); if (p) a.p.copy(p); if (curl) a.to = curl; a.spread = spread; a.out = out; return a; }
  hang(rate = 3) { for (const s of ['L', 'R']) this.reach(s, 0, { curl: [...HANG], rate }); }
  _limb(up, lo, end, target, a, b, pole) { const s = this.p[up], d = _a.copy(target).sub(s), L = clamp(d.length(), Math.abs(a - b) + 0.05, (a + b) * 0.998); d.normalize(); const al = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - al * al)), pp = _b.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), P0 = V().copy(pp), e = this.p[lo].copy(s).addScaledVector(d, al).addScaledVector(pp, h), w = this.p[end].copy(s).addScaledVector(d, L); basis(V().copy(e).sub(s), P0, this.q[up]).multiply(this.fix[up]); basis(V().copy(w).sub(e), P0, this.q[lo]).multiply(this.fix[lo]); }
  update(dt, pos, yaw) {
    dt = Math.max(dt, 1e-3); const { c, w, p, q } = this, T = this.t += dt, R = this.rate; for (const k in c) c[k] = damp(c[k], w[k], R, dt); const br = Math.sin(T * 1.15), sl = Math.sin(T * 0.41) * c.sway, sw = c.sway;
    const L = this.last, vx = (pos.x - L.x) / dt, vz = (pos.z - L.z) / dt; Object.assign(L, { x: pos.x, z: pos.z, vx: damp(L.vx, vx, 14, dt), vz: damp(L.vz, vz, 14, dt), yaw }); const sp = Math.hypot(L.vx, L.vz), cy = Math.cos(yaw), sy = Math.sin(yaw), F = this.foot, go = clamp(sp / 0.5);
    const loc = (v, o) => { const x = v.x - pos.x, z = v.z - pos.z; return o.set(cy * x - sy * z, v.y - pos.y, sy * x + cy * z); }, dir = (v, o) => o.set(cy * v.x - sy * v.z, v.y, sy * v.x + cy * v.z), wor = (v, o) => o.set(pos.x + cy * v.x + sy * v.z, pos.y + v.y, pos.z - sy * v.x + cy * v.z);
    // feet first: one stays where it stands until the body has gone too far for it, then it is carried over, heel up behind and toe up in front
    let mid = 0, wide = 0; for (const [s, o] of [['L', 'R'], ['R', 'L']]) { const f = F[s], h = this.home(s, pos.x, pos.z, yaw, _c);
      if (f.k < 1) { f.k = Math.min(1, f.k + dt / f.t); const e = ss(0, 1, f.k); f.b.set(h.x + L.vx * f.t * 0.42, 0, h.z + L.vz * f.t * 0.42); f.x = lerp(f.a.x, f.b.x, e); f.z = lerp(f.a.z, f.b.z, e); f.y = Math.sin(f.k * PI) * (0.045 + 0.05 * go); f.r = go * (0.55 * Math.sin(Math.min(1, f.k * 1.7) * PI) * (f.k < 0.59 ? 1 : 0) - 0.34 * ss(0.55, 0.85, f.k) * (1 - ss(0.93, 1, f.k))); if (f.k >= 1) { f.y = 0; this.step?.(f, sp); } }
      else { const dx = f.x - h.x, dz = f.z - h.z, d = Math.hypot(dx, dz), other = F[o].k; f.y = 0; const back = -(dx * sy + dz * cy); f.r = damp(f.r, go * 0.30 * ss(0.22, 0.5, back), 16, dt); if (d > 1.6) { f.x = h.x; f.z = h.z; } else if (d > (sp > 0.15 ? 0.16 + 0.20 * clamp(sp / 1.4) : 0.15) && other >= (sp > 1.9 ? 0.62 : 1)) { f.k = 0; f.a.set(f.x, 0, f.z); f.t = sp > 0.15 ? clamp(0.62 - 0.13 * sp, 0.27, 0.56) : 0.62; } }
      const l = loc(_g.set(f.x, 0, f.z), _g); mid += l.x * (f.k < 1 ? 0.25 : 0.75); wide = Math.max(wide, Math.abs(l.z)); }
    this.lat = damp(this.lat || 0, clamp(mid * 0.45, -0.07, 0.07), 6, dt); const gait = clamp(wide / 0.4) * go;
    // trunk
    const E = (n, x, y, z) => { const o = S.par[n]; _q.setFromEuler(_eu.set(x, y, z, 'YXZ')); if (o) { q[n].copy(q[o]).multiply(_q); p[n].copy(this.off[n]).applyQuaternion(q[o]).add(p[o]); } else q[n].copy(_q); }, lead = clamp((loc(_g.set(F.L.x, 0, F.L.z), _g).z - loc(_e.set(F.R.x, 0, F.R.z), _e).z) * 0.4, -0.2, 0.2);
    p.hips.set(this.lat + sl * 0.012, S.rest.hips.y - c.drop - 0.035 * gait - this.sink, S.rest.hips.z - c.back); E('hips', c.a + 0.02 * go, lead * 0.5, -this.lat * 0.5); E('spine', c.b + 0.006 * br * sw, c.tw * 0.35 - lead * 0.4, -c.side * 0.5 + this.lat * 0.4); E('chest', c.c + 0.010 * br * sw, c.tw * 0.4 - lead * 0.4, -c.side * 0.5 + sl * 0.012); E('upper', c.d - 0.012 * br * sw, c.tw * 0.25, 0);
    // The head is held like a lamp on a joint: whatever the back does under it, it goes on looking at the same place
    const A = this.aim, h = this.head, hr = this.headRate; h.yaw = damp(h.yaw, clamp(wrap(A.yaw), -1.45, 1.45), hr, dt); h.pitch = damp(h.pitch, clamp(A.pitch, -1.0, 1.25), hr, dt); h.roll = damp(h.roll, A.roll, hr, dt); const qT = _q2.setFromEuler(_eu.set(h.pitch + 0.004 * Math.sin(T * 9.1) * sw, h.yaw, h.roll, 'YXZ'));
    p.neck.copy(this.off.neck).applyQuaternion(q.upper).add(p.upper); q.neck.copy(q.upper).multiply(_q.setFromAxisAngle(X, c.n)); _q.copy(q.neck); q.neck.slerp(qT, 0.22); p.neck2.copy(this.off.neck2).applyQuaternion(q.neck).add(p.neck); q.neck2.copy(_q).slerp(qT, 0.55); p.head.copy(this.off.head).applyQuaternion(q.neck2).add(p.neck2); q.head.copy(qT);
    // the cloth over the mouth goes in and out
    const b2 = Math.sin(T * 1.15 + 0.6); this.puff = b2 > 0 ? b2 ** 0.7 : -((-b2) ** 0.7); p.mask.copy(this.off.mask).add(_g.set(0, 0, this.puff > 0 ? 0.005 * this.puff : 0.013 * this.puff)).applyQuaternion(q.head).add(p.head); q.mask.copy(q.head);
    this.mir = damp(this.mir, this.mirTo, 13, dt); p.mirror.copy(this.off.mirror).applyQuaternion(q.head).add(p.head); q.mirror.copy(q.head).multiply(_q.setFromAxisAngle(Z, -this.mir * PI));
    // legs
    let need = 0; for (const s of ['L', 'R']) { const f = F[s], u = 'thigh' + s; p[u].copy(this.off[u]).applyQuaternion(q.hips).add(p.hips); const t = loc(_g.set(f.x, pos.y + f.y, f.z), V()), r = f.r; t.y += S.rest.footL.y + 0.11 * Math.max(0, Math.sin(r)) - 0.02 * Math.min(0, r); t.z += 0.03 * r; const ex = p[u].distanceTo(t) - (this.len.th + this.len.sh) * 0.985; need = Math.max(need, ex); this._limb(u, 'shin' + s, 'foot' + s, t, this.len.th, this.len.sh, V(s === 'L' ? 0.16 : -0.16, 0, 1)); q['foot' + s].setFromEuler(_eu.set(r, (s === 'L' ? 1 : -1) * 0.05, 0)); }
    this.sink = clamp(this.sink + clamp(need > 0 ? need * 0.6 : -0.02, -0.25 * dt, 0.05), 0, 0.3);
    // arms and hands
    for (const s of ['L', 'R']) { const a = this.arm[s], m = s === 'L' ? 1 : -1, u = 'uarm' + s; a.k = damp(a.k, a.want, a.rate, dt); p[u].copy(this.off[u]).applyQuaternion(q.upper).add(p.upper); p[u].y += 0.004 * br * sw;
      const at = V(p[u].x + m * 0.07 + sl * 0.012, p[u].y - 1.04 + 0.15 * c.drop, p[u].z + 0.16 - m * lead * 0.6 * go + 0.02 * Math.sin(T * 0.63 + m) * sw + 0.12 * c.drop), d = V(m * 0.02, -1, 0.22), n = V(-m, 0, -0.35), k = ss(0, 1, a.k); if (k > 0.001) { at.lerp(loc(a.at, _c), k); d.normalize().lerp(dir(a.d, _c).normalize(), k); n.normalize().lerp(dir(a.p, _c).normalize(), k); }
      this._limb(u, 'farm' + s, 'hand' + s, at, this.len.ua, this.len.fa, V(m * (0.30 + 0.45 * k) * a.out, -0.25 * k, -1)); const hd = 'hand' + s; basis(d, V().copy(n), q[hd]).multiply(this.fix[hd]);
      FING.forEach((f, i) => { a.curl[i] = damp(a.curl[i], a.to[i], a.fr, dt); const g = a.curl[i] + 0.025 * Math.sin(T * (0.9 + i * 0.21) + i * 2.1 + m) * sw, ax = this.fix[(i === 4 ? 'taxis' : 'axis') + s], n1 = f + '1' + s, n2 = f + '2' + s, n3 = f + '3' + s; q[n1].copy(q[hd]).multiply(_q.setFromAxisAngle(this.fix['palm' + s], m * a.spread * [0.16, 0.05, -0.07, -0.2, 0.3][i])).multiply(_q.setFromAxisAngle(ax, g * (i === 4 ? 0.5 : 1))); q[n2].copy(q[n1]).multiply(_q.setFromAxisAngle(ax, clamp(g * 0.85, -0.08, 1.6))); q[n3].copy(q[n2]).multiply(_q.setFromAxisAngle(ax, clamp(g * 0.55, -0.12, 1.1))); });
      p[hd] && FING.forEach(f => { let o = hd; for (const i of [1, 2, 3]) { const n0 = f + i + s; p[n0].copy(this.off[n0]).applyQuaternion(q[o]).add(p[o]); o = n0; } }); }
    // The skirt hangs plumb, is pushed by the knees and comes after when it turns
    const n = this.fresh ? 1 : 2, sd = Math.min(0.034, dt) / n; for (let it = 0; it < n; it++) for (const v of this.sk) { const id = `sk${v.k}_${v.l - 1}`, top = _g; if (v.l === 1) top.copy(S.rest[id]).sub(S.rest.hips).applyQuaternion(q.hips).add(p.hips); else loc(this.sk[v.k * 3 + v.l - 2].p, top); if (v.l === 1) p[id].copy(top);
      const lean = v.l === 1 ? 0.5 : 0.2, tgt = V().copy(v.off).applyQuaternion(_q.identity().slerp(q.hips, lean)).add(top); let x; if (this.fresh) { x = tgt.clone(); v.p.copy(wor(x, V())); v.o.copy(v.p); } else { const np = V().copy(v.p).sub(v.o).multiplyScalar(0.955).add(v.p); v.o.copy(v.p); np.y -= 5 * sd * sd * 2; x = loc(np, V()); x.lerp(tgt, 1 - Math.exp(-(v.l === 1 ? 26 : 11) * sd)); }
      for (const s of ['L', 'R']) for (const [a, b, r] of [['thigh', 'shin', 0.105], ['shin', 'foot', 0.088]]) { const A0 = p[a + s], B0 = p[b + s], ab = _c.copy(B0).sub(A0), t = clamp(_d.copy(x).sub(A0).dot(ab) / ab.lengthSq()); _d.copy(A0).addScaledVector(ab, t); const dx = x.x - _d.x, dz = x.z - _d.z, d = Math.hypot(dx, dz), R2 = r + 0.012 * v.l; if (d < R2) { const out = V(v.off.x, 0, v.off.z); const sgn = S.rest[`sk${v.k}_0`]; out.set(sgn.x, 0, sgn.z + 0.075).normalize(); const f = R2 - d; x.addScaledVector(d > 0.02 ? _e.set(dx / d, 0, dz / d).lerp(out, 0.65).normalize() : out, f); } }
      const l = _e.copy(x).sub(top), dl = l.length() || 1; x.copy(top).addScaledVector(l, v.len / dl); if (x.y < 0.03) x.y = 0.03; v.p.copy(wor(x, V())); if (it === n - 1) { q[id].setFromUnitVectors(_c.copy(v.off).normalize(), _d.copy(x).sub(top).normalize()); if (v.l < 3) p[`sk${v.k}_${v.l}`].copy(x); } }
    this.fresh = false; for (const nme of S.names) { this.b[nme].position.copy(p[nme]); this.b[nme].quaternion.copy(q[nme]); }
  }
  // where in the world: the mirror's middle, a point of the head
  at(n, o, out = V()) { return this.group.localToWorld(out.copy(o).applyQuaternion(this.q[n]).add(this.p[n])); }
  light(out) { return this.at('mirror', _g.set(0, 0.046, 0.05), out); }
}
