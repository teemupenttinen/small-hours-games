// The company doctor. Three metres of somebody folded in under the ceiling, in a white coat that is buttoned up the back, pushing a steel trolley on which one wheel squeaks. No harm is meant: it measures, it notes, it taps.
// The small round mirror on its forehead throws a hard disc of light, and where the disc is, there it looks.
//
// How it plays. While the wheel squeaks you know where it is. It hears you: the trolley stops, and from then on it makes no sound at all; it has let go of the trolley and comes to look. `noticed` (0..1, never shown) is how much of you it has noticed: the disc
// fills it in about a second, the corner of its eye much more slowly, a desk or a cloth between you not at all. At 1 a bell is rung: you have been called, and it comes. Out of its sight it loses you, bends down where you were last, looks, and goes back to its round.
// For the story: noticed (0..1), act.kind (what it is doing), cartAt (where the trolley stands), unseen (it is not on the floor at all).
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
      { gId = floor( vI.x + .5 ); gAo = vI.y; if ( abs( gId - 7. ) < .5 && vR.y > .56 + .03 * sin( vR.x * 60. ) ) { gId = 11.; gAo = .8; }       // a knee that comes through the coat looks like the coat over a knee
         float px = length( fwidth( vR ) ), near = smoothstep( .0022, .0004, px ), n1 = mN( vR * 9. ), n2 = mN( vR * 31. + 4. ), n3 = mN( vR * 140. ); vec3 c;
        if ( gId < .5 || gId > 9.5 ) { // cotton, boiled many times. Creased everywhere, grey where hands and floors have been
          c = vec3( .285, .282, .258 ) * ( .80 + .34 * n1 ); float low = smoothstep( .95, .46, vR.y ), dirt = smoothstep( .45, .8, n1 * .5 + n2 * .35 + .3 * low ); c = mix( c, vec3( .15, .135, .10 ), dirt * ( .25 + .5 * low ) ); c = mix( c, vec3( .24, .20, .125 ), smoothstep( .5, .75, mN( vR * 5. + 11. ) ) * .5 );
          vec3 q = vR * vec3( 1., .42, 1. ); gBp += mG( q * 17., .12 ) * .11 + mG( vR * vec3( 34., 21., 34. ) + 7., .15 ) * .055; { float m2 = smoothstep( .5, .72, mN( vR * 6. + 17. ) ); gBp += mG( vR * vec3( 23., 60., 23. ) + 3., .2 ) * .10 * m2 + mG( vR * vec3( 70., 26., 70. ), .2 ) * .05 * smoothstep( .5, .7, n2 ); }
          vec2 w = vU * 2600.; float tw = sin( w.x + w.y * .5 ) * near; gBp += vec3( tw, tw * .5, 0. ) * .05; c *= 1. + .05 * tw; gRg = .93; gBp *= 1.8;
          if ( gId < .5 && vR.z < .1 && abs( vU.x ) < .06 ) { // where it is buttoned
            float x = vU.x - .011, near2 = vI.z, gap = .0052 * near2 * near2 + .0012; c *= mix( .035, 1., smoothstep( gap * .55, gap, abs( x ) ) ); c *= 1. - .35 * smoothstep( .004, 0., abs( x + .024 ) - .0006 ) * step( .3, fract( vU.y * 210. ) ) * near; gBp.x += .35 * smoothstep( .006, .0, abs( x ) - gap ) * sign( x ); }
          if ( gId > 9.5 && gId < 10.5 ) c *= .42; }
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
        { float ao = gAo; reflectedLight.directDiffuse *= mix( .5, 1., smoothstep( .1, .7, ao ) ); reflectedLight.indirectDiffuse *= ao; reflectedLight.directSpecular *= smoothstep( .1, .6, ao ); reflectedLight.indirectSpecular *= ao * ao; ${PRESS('2.6')} }`);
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
    this.mir = damp(this.mir, this.mirTo, 13, dt); p.mirror.copy(this.off.mirror).add(_g.set(0, 0, 0.028 * this.mir)).applyQuaternion(q.head).add(p.head); q.mirror.copy(q.head).multiply(_q.setFromAxisAngle(Z, -this.mir * PI));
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

// how far it is bent down, 0 upright .. 1 its face at the height of somebody who sits on the floor
const BOW = ['walk', 'duck', 'low', 'floor'], bowed = (B, k, o) => { const x = clamp(k) * 3, i = Math.min(2, Math.floor(x)); return B.blend(BOW[i], BOW[i + 1], x - i, o); };

// ---------- steel, wood, paper: one material. Colour, roughness and metal are kept per corner ----------
class Kit {
  constructor() { this.P = []; this.N = []; this.C = []; this.R = []; }
  add(g, x = 0, y = 0, z = 0, { c = 0x9a9d9c, r = 0.35, m = 1, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
    g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), Q().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz))); const k = new THREE.Color(c), p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i++) { this.P.push(p[i]); this.N.push(n[i]); } for (let i = 0; i < p.length / 3; i++) { this.C.push(k.r, k.g, k.b); this.R.push(r, m); } return this;
  }
  box(x, y, z, w, h, d, o) { return this.add(new THREE.BoxGeometry(w, h, d), x, y, z, o); }
  rod(a, b, r, o = {}, n = 8) { const A = V(...a), d = V(...b).sub(A), l = d.length(), g = new THREE.CylinderGeometry(r, o.r2 ?? r, l, n); g.applyQuaternion(Q().setFromUnitVectors(Y, d.normalize())); const m = A.add(d.multiplyScalar(l / 2)); return this.add(g, m.x, m.y, m.z, o); }
  turn(pts, x, y, z, o, n = 20) { return this.add(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), n), x, y, z, o); }
  done() { const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', this.P, 3], ['normal', this.N, 3], ['color', this.C, 3], ['rm', this.R, 2]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); return g; }
}
function kitMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.8 }); m.name = 'doctor kit';
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec2 rm; varying vec2 vRm; varying vec3 vKp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vRm = rm; vKp = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec2 vRm; varying vec3 vKp;${NOISE}`).replace('#include <color_fragment>', '#include <color_fragment>\n float gW = mN( vKp * 26. ) * .6 + mN( vKp * 90. ) * .4; diffuseColor.rgb *= .72 + .42 * gW; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .09, .065, .045 ), smoothstep( .62, .8, mN( vKp * 14. + 5. ) ) * .35 );')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vRm.x + ( gW - .5 ) * .35, .06, 1. );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n ${PRESS('.9')}`); }; m.customProgramCacheKey = () => 'doctor-kit'; return m;
}
const STEEL = { c: 0xa3a6a6, r: 0.32, m: 1 }, CHROME = { c: 0xc4c6c4, r: 0.16, m: 1 }, ENAMEL = { c: 0xb9b8ac, r: 0.25, m: 0 }, RUBBER = { c: 0x171717, r: 0.85, m: 0 }, LINEN = { c: 0xa5a294, r: 0.95, m: 0 }, WOOD = { c: 0xa07c50, r: 0.8, m: 0 }, FILE = [0xb79a63, 0xa98a55, 0x9c8f6c, 0x8d7a50];
const BAR = 1.03, BACK = 0.43, HOLD = 1.02;                       // the bar: how high, how far behind the middle of the trolley; how far the doctor walks behind that middle
function trolley() {
  const K = new Kit(), w = 0.215, l = 0.33; for (const x of [-w, w]) { K.rod([x, 0.13, l], [x, 0.88, l], 0.0105, STEEL).rod([x, 0.13, -l], [x, 0.93, -l], 0.0105, STEEL).rod([x, 0.93, -l], [x, BAR, -BACK], 0.0105, STEEL); K.rod([x, 0.88, -l], [x, 0.88, l], 0.006, STEEL); } K.rod([-w - 0.03, BAR, -BACK], [w + 0.03, BAR, -BACK], 0.013, CHROME, 12); K.rod([-w, 0.88, l], [w, 0.88, l], 0.006, STEEL);
  for (const y of [0.30, 0.79]) { K.box(0, y, 0, 0.43, 0.008, 0.67, STEEL); for (const x of [-w, w]) K.box(x, y + 0.016, 0, 0.004, 0.04, 0.67, STEEL); for (const z of [-l, l]) K.box(0, y + 0.016, z, 0.43, 0.04, 0.004, STEEL); }
  for (const x of [-w, w]) for (const z of [-l, l]) { K.box(x, 0.105, z, 0.036, 0.045, 0.05, STEEL); if (x < 0 || z < 0) K.add(new THREE.CylinderGeometry(0.045, 0.045, 0.022, 18), x, 0.045, z, { ...RUBBER, rz: PI / 2 }); }
  // a cloth over the top shelf, hanging down on both sides, unevenly
  { const n = 14, k = 12, g = new THREE.PlaneGeometry(0.46, 0.60, k, n), p = g.attributes.position; g.rotateX(-PI / 2); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = Math.max(0, Math.abs(x) - 0.155) * 3.4, a = Math.sin(z * 23 + x) * 0.012 * (e > 0 ? 1.4 : 0.35); p.setXYZ(i, Math.sign(x) * (Math.min(Math.abs(x), 0.155) + (e > 0 ? 0.07 + a : 0)), e > 0 ? 0.832 - e * (1 + 0.25 * Math.sin(z * 7)) : 0.802 + 0.002 * Math.sin(z * 31 + x * 17), z); } g.computeVertexNormals(); K.add(g, 0, 0.005, 0, LINEN); }
  // what lies on it. Nothing here cuts; it is all for measuring
  K.turn([[0, 0], [0.034, 0], [0.036, 0.006], [0.034, 0.02], [0.022, 0.034], [0.006, 0.04], [0.006, 0.047], [0.009, 0.049], [0.009, 0.054], [0, 0.056]], 0.13, 0.808, -0.24, { c: 0xb08d3e, r: 0.22, m: 1 });      // the bell
  for (const [x, z, h, c] of [[-0.13, 0.25, 0.12, 0xa9b3a8], [-0.045, 0.265, 0.10, 0xa9b3a8], [-0.125, 0.16, 0.08, 0x59351a]]) { K.turn([[0, 0], [0.034, 0], [0.036, 0.004], [0.036, h * 0.8], [0.028, h * 0.88], [0.028, h * 0.92]], x, 0.808, z, { c, r: 0.08, m: 0 }); K.turn([[0.031, 0], [0.031, 0.016], [0.02, 0.022], [0, 0.023]], x, 0.808 + h * 0.92, z, CHROME); }
  for (let i = 0; i < 9; i++) K.box(0.055 + 0.011 * (i % 3), 0.875, 0.235 + 0.011 * Math.floor(i / 3), 0.013, 0.15, 0.0016, { ...WOOD, rx: rnd(-0.12, 0.12), rz: rnd(-0.12, 0.12) }); K.turn([[0, 0], [0.027, 0], [0.032, 0.085], [0.029, 0.085], [0.025, 0.004]], 0.066, 0.808, 0.246, ENAMEL);
  K.turn([[0, 0.003], [0.05, 0.003], [0.062, 0.03], [0.065, 0.031], [0.054, 0], [0, 0]], -0.06, 0.81, 0.03, { ...ENAMEL, sx: 1.55, sz: 0.85 }); for (let i = 0; i < 6; i++) K.rod([0.02 + i * 0.022, 0.816, -0.09 + 0.006 * (i % 2)], [0.028 + i * 0.022, 0.816, 0.10 - 0.02 * (i % 3)], 0.0028, CHROME, 6).add(new THREE.TorusGeometry(0.009, 0.002, 6, 12), 0.02 + i * 0.022, 0.816, -0.10 + 0.006 * (i % 2), { ...CHROME, rx: PI / 2 });
  K.turn([[0, 0], [0.032, 0], [0.034, 0.003], [0.034, 0.014], [0.032, 0.017], [0, 0.018]], -0.12, 0.81, -0.20, { c: 0x8a6d1c, r: 0.5, m: 0 }); for (let i = 0; i < 3; i++) K.add(new THREE.TorusGeometry(0.052 - i * 0.004, 0.0045, 6, 26), -0.02, 0.816 + i * 0.009, -0.225, { c: 0x6b2f22, r: 0.6, m: 0, rx: PI / 2 });
  // everybody's files on the shelf below, and an enamel bowl
  for (let i = 0, y = 0.306; i < 17; i++) { const h = rnd(0.007, 0.022); K.box(-0.02 + rnd(-0.012, 0.012), y + h / 2, 0.13 + rnd(-0.01, 0.01), 0.235, h, 0.315, { c: FILE[i % 4], r: 0.9, m: 0, ry: rnd(-0.07, 0.07) }).box(-0.02, y + h / 2, 0.13, 0.225, h * 0.6, 0.32, { c: 0xb2ae9f, r: 0.95, m: 0, ry: rnd(-0.05, 0.05) }); y += h; } K.turn([[0, 0.004], [0.06, 0.004], [0.115, 0.075], [0.122, 0.077], [0.066, 0], [0, 0]], 0, 0.304, -0.19, ENAMEL, 26);
  return K.done();
}
// ---------- cloth on rails. The light on its forehead comes through ----------
const CW = 2.1, C0 = 0.30, C1 = 2.27;
function curtainGeometry() {
  const nx = 84, ny = 12, g = new THREE.PlaneGeometry(CW, C1 - C0, nx, ny), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + (C1 + C0) / 2, h = 1 - (y - C0) / (C1 - C0), a = x * 31 + 1.3 * Math.sin(x * 5.1 + 0.4) + 0.5 * Math.sin(x * 11), f = 0.036 + 0.022 * h; p.setXYZ(i, x + 0.012 * Math.sin(a * 2) * (0.4 + h), y + 0.014 * Math.sin(x * 3.3) * h, f * Math.sin(a + 0.5 * h * Math.sin(x * 7)) + 0.02 * h * Math.sin(x * 2.6 + 1)); } g.computeVertexNormals(); return g;
}
function clothMaterial() {
  const u = { uT: { value: 0 }, uP: { value: V(0, -9, 0) }, uD: { value: V(0, 0, 1) }, uK: { value: 0 }, uCos: { value: 0.98 } }, m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.95, metalness: 0 }); m.userData.u = u; m.name = 'doctor cloth';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 iP; uniform float uT; varying vec3 vCl, vCw;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float h = saturate( ( 2.27 - position.y ) / 1.97 ), q = position.x - iP.x; transformed.z += h * ( .018 * sin( uT * .7 + iP.z + position.x * 1.7 ) + .010 * sin( uT * 1.9 + iP.z * 3. + position.x * 4. ) ) + iP.y * ( .25 + .75 * h ) * exp( -q * q * 5. ); vCl = position; vCw = ( modelMatrix * instanceMatrix * vec4( transformed, 1. ) ).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vCl, vCw; uniform vec3 uP, uD; uniform float uK, uCos;${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
      { float px = length( fwidth( vCl.xy ) ), n = mN( vCl * 7. ) * .6 + mN( vCl * 23. ) * .4, low = smoothstep( .75, .3, vCl.y ), st = smoothstep( .52, .74, mN( vCl * vec3( 2.4, 3.4, 2. ) + 8. ) ); vec3 c = vec3( .335, .375, .335 ) * ( .84 + .26 * n ); c = mix( c, vec3( .235, .215, .15 ), st * .30 + low * n * .5 ); c *= 1. + .06 * sin( vCl.y * 1900. ) * smoothstep( .0012, .0003, px ); c *= 1. - .35 * smoothstep( .012, 0., abs( vCl.y - .345 ) - .001 ) * step( abs( vCl.y - .345 ), .004 ); c *= .55 + .45 * smoothstep( -.06, .03, vCl.z * ( gl_FrontFacing ? 1. : -1. ) ); diffuseColor.rgb = c; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 L = vCw - uP; float d = length( L ); L /= max( d, 1e-3 ); vec3 gN = inverseTransformDirection( normalize( vNormal ), viewMatrix ) * ( gl_FrontFacing ? 1. : -1. ), E = cameraPosition - vCw; float behind = step( dot( L, E ) * 1., 1e6 ) * smoothstep( -.05, .15, dot( gN, normalize( L ) ) ); totalEmissiveRadiance += diffuseColor.rgb * vec3( 1., .93, .74 ) * behind * uK * smoothstep( uCos - .004, uCos + .004, dot( L, uD ) ) / pow( max( d, .6 ), 1.4 ); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n ${PRESS('1.')}`); }; m.customProgramCacheKey = () => 'doctor-cloth'; return m;
}
// lv: from which stage on it hangs there (9: in the last corridor only). a: along x (0) or along z (1). w: how long
const HUNG = [[5.95, 3.0, 1, 1.9, 1], [10.65, 8.2, 1, 1.9, 1], [3.4, 4.72, 0, 2.1, 2], [13, 4.72, 0, 2.1, 2], [8.2, 6.46, 0, 2.1, 2], [10.65, 2.9, 1, 2, 2], [9.4, 12.02, 1, 1, 2], [18.9, 12.9, 1, 1, 2], [8.2, 4.72, 0, 2.1, 3], [3.4, 6.46, 0, 2.1, 3], [13, 6.46, 0, 2.1, 3], [5.95, 8.2, 1, 1.9, 3], [15.2, 2.9, 1, 2.1, 3], [15.2, 8.3, 1, 2.1, 3], [5.0, 12.9, 1, 1, 3], [20.6, 5.45, 1, 0.8, 3], [21.6, 15.8, 0, 1.9, 3], [24.4, 16.6, 1, 1.9, 3], [31.0, 15.68, 1, 0.96, 9], [33.3, 16.5, 1, 1, 9], [39.6, 15.68, 1, 0.96, 9]].map(([x, z, a, w, lv], n) => ({ n, x, z, a, w, lv, k: 0, to: 0, rate: 1, px: 0, amt: 0, v: 0, c: null }));
class Ward {      // what the floor turns into
  constructor(W, kit, scene) {
    this.W = W; this.cloth = clothMaterial(); this.u = this.cloth.userData.u; const g = curtainGeometry(), n = HUNG.length; g.setAttribute('iP', this.iP = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); this.all = HUNG.map(h => ({ ...h })); const m = this.mesh = new THREE.InstancedMesh(g, this.cloth, n); m.castShadow = m.receiveShadow = true;
    const K = new Kit().rod([-CW / 2 - 0.04, 2.31, 0], [CW / 2 + 0.04, 2.31, 0], 0.011, STEEL); for (const x of [-CW / 2 + 0.05, CW / 2 - 0.05]) K.rod([x, 2.31, 0], [x, H, 0], 0.006, STEEL, 6); this.rails = new THREE.InstancedMesh(K.done(), kit, n); this.rails.castShadow = true;
    for (const h of this.all) { const e = h.w / 2, t = 0.025; h.c = W.solid({ x0: h.x - (h.a ? t : e), x1: h.x + (h.a ? t : e), z0: h.z - (h.a ? e : t), z1: h.z + (h.a ? e : t), y0: C0, y1: C1, solid: false, light: true, sight: true, tag: 'cloth', m: 'paint' }); h.c.on = false; }
    // the couch: under it there is room for somebody who lies flat
    const c = new Kit(), pad = { c: 0x2c211c, r: 0.55, m: 0 }; for (const x of [-0.27, 0.27]) for (const z of [-0.85, 0.85]) c.rod([x, 0, z], [x, 0.52, z], 0.014, STEEL); for (const x of [-0.27, 0.27]) c.rod([x, 0.52, -0.92], [x, 0.52, 0.92], 0.013, STEEL); c.add(new THREE.BoxGeometry(0.62, 0.075, 1.32), 0, 0.575, 0.28, pad).add(new THREE.BoxGeometry(0.62, 0.075, 0.6), 0, 0.665, -0.63, { ...pad, rx: 0.42 }); c.box(0, 0.6145, 0.28, 0.46, 0.003, 1.33, { c: 0xaeaca0, r: 0.95, m: 0 }).box(0, 0.704, -0.615, 0.46, 0.003, 0.6, { c: 0xaeaca0, r: 0.95, m: 0, rx: 0.42 }).box(0, 0.46, 0.946, 0.46, 0.31, 0.002, { c: 0xaeaca0, r: 0.95, m: 0 }); c.add(new THREE.CylinderGeometry(0.055, 0.055, 0.48, 16), 0, 0.72, -0.95, { c: 0xaeaca0, r: 0.95, m: 0, rz: PI / 2 });
    this.couch = new THREE.Mesh(c.done(), kit); this.couch.position.set(16.42, 0, 3.0); this.couch.castShadow = this.couch.receiveShadow = true; this.couch.visible = false; this.cc = W.solid({ x0: 16.11, x1: 16.73, y0: 0.5, y1: 0.7, z0: 2.07, z1: 3.95, sight: false, tag: 'desk', m: 'dark' }); this.cc.on = false; W.navOld = true;
    for (const o of [m, this.rails]) { o.frustumCulled = false; o.visible = false; scene.add(o); } scene.add(this.couch); this._m = new THREE.Matrix4(); this._q = Q(); this.want = new Set(); this.snd = null; this.paint();
  }
  paint() { const a = this.iP.array; for (const h of this.all) { const s = this._q.setFromAxisAngle(Y, h.a ? PI / 2 : 0), L = h.w / CW, k = h.k > 0.001 ? Math.max(0.16, h.k) : 0, off = (1 - k) * h.w / 2; this.mesh.setMatrixAt(h.n, this._m.compose(_a.set(h.x - (h.a ? 0 : off), k ? 0 : -9, h.z + (h.a ? off : 0)), s, _b.set(L * Math.max(k, 0.001), 1, 1))); this.rails.setMatrixAt(h.n, this._m.compose(_a.set(h.x, k ? 0 : -9, h.z), s, _b.set(L, 1, 1))); a.set([h.px, h.amt, h.n * 2.4, 0], h.n * 4); } this.mesh.instanceMatrix.needsUpdate = this.rails.instanceMatrix.needsUpdate = this.iP.needsUpdate = true; }
  set(lv, now) { for (const h of this.all) { const on = h.lv <= lv ? 1 : 0; if (on === h.to) continue; h.to = on; h.wait = now ? 0 : rnd(1, 14); if (now) { h.k = on; h.c.on = !!on; } } this.lv = lv; this.now = now; this.mesh.visible = this.rails.visible = true; if (now) { this.bed(lv >= 2 && lv < 9); this.paint(); } }
  exit(on) { for (const h of this.all) if (h.lv === 9) { h.k = h.to = on ? 1 : 0; h.c.on = on; } this.mesh.visible = this.rails.visible = true; this.paint(); }
  bed(on) { if (this.couch.visible === on) return; this.couch.visible = this.cc.on = on; this.W.navOld = true; this.W.dirty = 2; }
  off() { for (const h of this.all) { h.k = h.to = h.amt = h.v = h.px = 0; h.c.on = false; } this.lv = 0; this.bed(false); this.mesh.visible = this.rails.visible = false; this.u.uK.value = 0; this.paint(); }
  // who: [{x, z, near}] whoever may brush against the cloth
  update(dt, t, who, sees, snd) {
    if (!this.mesh.visible) return; this.u.uT.value = t; if (this.lv >= 2 && this.lv < 9 && !this.couch.visible && !sees(16.4, 0.6, 3) && Math.hypot(who[0].x - 16.4, who[0].z - 3) > 2.6) this.bed(true);
    for (const h of this.all) { if (h.k !== h.to) { if (h.wait > 0) h.wait -= dt; else if (h.drawn) { h.k += clamp(h.to - h.k, -dt * 0.9, dt * 0.9); if (Math.abs(h.k - h.to) < 0.01) { h.k = h.to; h.drawn = false; } } else if (!sees(h.x, 1.4, h.z) && Math.hypot(who[0].x - h.x, who[0].z - h.z) > 2) { h.k = h.to; snd('doctor_curtain', { pos: V(h.x, 2.2, h.z), gain: 0.7 }); } h.c.on = h.k > 0.6; }
      if (!h.k) { h.amt = 0; continue; } let to = 0; for (const w of who) { if (w.x === undefined) continue; const u = h.a ? h.z - w.z : w.x - h.x, d = h.a ? w.x - h.x : w.z - h.z; if (Math.abs(u) < h.w / 2 + 0.15 && Math.abs(d) < 0.42) { const v = ((h.a ? w.x - (w.px ?? w.x) : w.z - (w.pz ?? w.z))) / Math.max(dt, 1e-3); if (Math.abs(v) > 0.2) h.way = Math.sign(v); to = clamp((h.way || 1) * (0.42 + d * (h.way || 1)) * 0.8, -0.5, 0.5); h.px = u * CW / h.w; if (!h.felt) { h.felt = 1; snd('doctor_curtain', { pos: V(h.x, 1.6, h.z), gain: 0.45, rate: 1.1 }); } } }
      if (!to) h.felt = 0; h.v += ((to - h.amt) * (to ? 160 : 26) - h.v * (to ? 18 : 2.6)) * Math.min(dt, 0.04); h.amt = clamp(h.amt + h.v * Math.min(dt, 0.04), -0.6, 0.6); }
    for (const w of who) { w.px = w.x; w.pz = w.z; } this.paint();
  }
}
// ---------- print: the chart on the wall, the card with your appointment, the sheet on the clipboard ----------
function print() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), F = '"Helvetica Neue",Helvetica,Arial,sans-serif', paper = (x, y, w, h, a) => { g.fillStyle = a; g.fillRect(x, y, w, h); for (let i = 0; i < 160; i++) { g.globalAlpha = 0.05; g.fillStyle = i % 2 ? '#fff' : '#5a4a2a'; g.beginPath(); g.arc(x + rnd(0, w), y + rnd(0, h), rnd(2, 40), 0, 7); g.fill(); } g.globalAlpha = 1; };
  paper(0, 0, 512, 720, '#cfccbd'); g.fillStyle = '#161616'; g.textAlign = 'center'; [['S', 170], ['I T', 118], ['D O W', 84], ['N A N D H', 60], ['O L D S T I', 44], ['L L F O R M E', 32], ['W H E R E D O E S I T', 21], ['i t w i l l n o t t a k e l o n g', 13]].reduce((y, [s, n]) => { g.font = `700 ${n}px Georgia, serif`; g.fillText(s, 256, y + n * 0.8); return y + n * 0.86 + 20; }, 24); g.fillStyle = '#7c2a20'; g.fillRect(60, 640, 392, 5);
  paper(512, 0, 512, 340, '#c9c6b8'); g.textAlign = 'left'; g.fillStyle = '#244238'; g.fillRect(512, 0, 512, 62); g.fillStyle = '#d8d5c8'; g.font = `700 32px ${F}`; g.fillText('APPOINTMENT', 540, 43); g.fillStyle = '#23272a'; g.font = `500 28px ${F}`; ['For:   you', 'Time:  as soon as you are found', 'Bring: nothing'].forEach((s, i) => g.fillText(s, 540, 122 + i * 52)); g.font = `italic 22px Georgia, serif`; g.fillText('Please do not make us look for you.', 540, 306);
  paper(512, 340, 512, 684, '#cdcabc'); g.fillStyle = '#23272a'; g.font = `700 25px ${F}`; g.fillText('EXAMINATION', 545, 392); g.fillRect(545, 406, 446, 2); g.font = `400 19px ${F}`; ['Height', 'Weight', 'Reflexes', 'Eyes', 'Sleep', 'Reason for leaving'].forEach((s, i) => { g.fillText(s, 545, 446 + i * 42); g.fillStyle = '#8b8a80'; g.fillRect(720, 450 + i * 42, 270, 1); g.fillStyle = '#23272a'; }); g.font = `600 20px ${F}`; g.fillText('Findings', 545, 722); g.strokeStyle = '#1d2c55'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { g.beginPath(); let x = 726; g.moveTo(x, 442 + i * 42); while (x < 850 + (i * 37) % 90) { x += 7; g.lineTo(x, 438 + i * 42 + Math.sin(x * 1.7 + i) * 9); } g.stroke(); } g.fillStyle = '#1d2c55'; g.font = 'italic 82px "Bradley Hand","Segoe Script","Comic Sans MS",cursive'; g.save(); g.translate(560, 850); g.rotate(-0.06); g.fillText('nothing', 0, 0); g.restore(); g.beginPath(); g.moveTo(570, 890); g.quadraticCurveTo(720, 862, 880, 868); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const leaf = (w, h, x0, y0, x1, y1) => { const g = new THREE.PlaneGeometry(w, h, 1, 1), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, lerp(x0, x1, u.getX(i)) / 1024, 1 - lerp(y1, y0, u.getY(i)) / 1024); return g; };

// places it calls at on its round
const CALLS = [[1.5, 5.6], [5.95, 5.6], [10.6, 5.6], [15.4, 5.6], [2.6, 0.95], [5.95, 0.95], [10.6, 0.95], [15, 0.95], [2.6, 10.4], [5.95, 10.2], [10.6, 10.2], [14, 10.3], [15.5, 8], [15.4, 3], [18.6, 5.8], [23, 5.8], [2.7, 12.4], [8, 12.6], [14, 12.5], [17.6, 12.7], [22.6, 12.5], [3.5, 16.4], [22.7, 15.6], [21.8, 17.2], [24.8, 10.2], [20, 10.4], [11.9, 14.4], [17.2, 14.4], [23, 4.4], [7.6, 14.3]].map(([x, z]) => ({ x, z }));
const STOOL = { x: 35.9, z: 16.12 }, REACH = 0.175;                  // half of the angle of its light

export class Doctor extends Fear {
  static load(out) { return [async () => { const r = await fetch('assets/office/doctor-body.bin'); if (!r.ok) throw new Error('doctor-body.bin ' + r.status); out.doctor = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }]; }
  constructor(scene, assets, world) {
    super(scene, assets, world, INFO); const t0 = performance.now(), B = this.body = new Body(assets), kit = this.kit = kitMaterial(), mesh = (g, m = kit, to = this.group) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; to.add(q); return q; }; scene.add(this.group); this.group.add(B.group); B.step = (f, sp) => this.footfall(f, sp);
    this.cart = mesh(trolley()); this.cart.frustumCulled = false; this.wheel = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.022, 18).rotateZ(PI / 2), kit, this.cart); { const g = this.wheel.geometry, n = g.attributes.position.count, c = new Float32Array(n * 3).fill(0.012), r = new Float32Array(n * 2); for (let i = 0; i < n; i++) r[i * 2] = 0.85; g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('rm', new THREE.BufferAttribute(r, 2)); } this.wheel.position.set(0.215, 0.045, 0.33);
    const K = new Kit().rod([0, -0.10, 0], [0, 0.13, 0], 0.0045, CHROME).add(new THREE.CylinderGeometry(0.006, 0.019, 0.055, 12), 0, 0.135, 0.022, { c: 0x4a1f18, r: 0.75, m: 0, rx: PI / 2 }); this.hammer = mesh(K.done()); const cb = new Kit().box(0, 0, 0, 0.225, 0.31, 0.004, { c: 0x33241a, r: 0.7, m: 0 }).box(0, 0.145, 0.008, 0.09, 0.022, 0.012, CHROME); this.clip = mesh(cb.done()); this.pm = new THREE.MeshStandardMaterial({ map: print(), roughness: 0.92, side: THREE.DoubleSide }); this.pm.name = 'doctor print'; const sh = mesh(leaf(0.205, 0.274, 512, 340, 1024, 1024), this.pm, this.clip); sh.position.set(0, -0.012, 0.0035);
    const st = new Kit(); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.6, c = Math.cos(a), s = Math.sin(a); st.rod([c * 0.19, 0.01, s * 0.19], [c * 0.05, 0.40, s * 0.05], 0.011, STEEL); } st.add(new THREE.TorusGeometry(0.145, 0.006, 6, 24), 0, 0.14, 0, { ...STEEL, rx: PI / 2 }).turn([[0, 0], [0.155, 0], [0.165, 0.012], [0.165, 0.035], [0.14, 0.048], [0, 0.052]], 0, 0.40, 0, { c: 0x2c211c, r: 0.5, m: 0 }, 28); this.stool = mesh(st.done()); this.stool.position.set(STOOL.x, 0, STOOL.z);
    this.chart = mesh(leaf(0.62, 0.87, 0, 0, 512, 720), this.pm, scene); this.chart.position.set(34.7, 1.52, 15.206); this.cards = new THREE.InstancedMesh(leaf(0.148, 0.098, 512, 0, 1024, 340).rotateX(-PI / 2), this.pm, 32); this.cards.receiveShadow = true; this.cards.frustumCulled = false; scene.add(this.cards); { const m = new THREE.Matrix4(), q = Q(); P.DESKS.forEach((d, i) => { const s = d.face ? -1 : 1; this.cards.setMatrixAt(i, m.compose(V(d.x - s * 0.02 + rnd(-0.05, 0.05), P.DESK.h + 0.004, d.z + s * 0.335), q.setFromAxisAngle(Y, d.face + rnd(-0.35, 0.35)), V(1, 1, 1))); }); }
    this.ward = new Ward(world, kit, scene); this.gates = P.WALLS.flatMap(w => w.open.filter(o => o.kind === 'gap' || o.kind === 'door').map(o => (w.axis === 'x' ? { x: (o.u0 + o.u1) / 2, z: w.at, ax: 'x', id: o.id } : { x: w.at, z: (o.u0 + o.u1) / 2, ax: 'z', id: o.id }))); this.was = new Map(); this.doors = new Map(); this.L = V(); this.D = V(0, 0, 1); this.sees_ = (x, y, z) => this.seen(x, y, z) > 0 || Math.hypot(x - this.G.player.pos.x, z - this.G.player.pos.z) < 14 && this.eyes(x, y, z);
    this.clear(); this.hideAll(); this.ms = performance.now() - t0;
  }
  clear() { Object.assign(this, { act: { kind: 'away', t: 0, dur: 4 }, seen_: 0, inDisc: 0, ear: 0, earAt: null, last: null, far: null, redraw: null, lastOm: null, sent: false, v: 0, vd: 99, knockT: 0, pd: 0, route: null, ri: 0, rt: 0, cartAt: { x: 0, z: 0, yaw: 0 }, on: false, spin: 0, speed: 0, recent: [], calls: 0, used: false, near: 0, bow: 0, lampK: 0, lampTo: 0, E: 0, nerve: 0, stillT: 0, fx0: false, gr: null, near2: 0, quietT: 0, omT: 0, notes: 0, cam: false, curT: 0, ringT: 0, loud: 0, said: {}, visitT: rnd(6, 12), glad: 0, lostN: 0, who: [{}, {}], phase: '' }); }
  hideAll() { this.body.group.visible = this.cart.visible = this.hammer.visible = this.clip.visible = this.stool.visible = this.chart.visible = this.cards.visible = false; this.unseen = true; this.cards.count = 0; }
  // for others: how much of you it has noticed (base.js has a seen() of its own: is a point in your picture)
  get noticed() { return this.seen_; }
  snd(n, o) { return this.G?.audio?.play?.(n, o); }
  get P() { return this.G.player; }

  // ---------- called by the story ----------
  start() { super.start(); this.clear(); this.hideAll(); this.group.visible = true; }
  stage(n, now = false) { super.stage(n, now); this.ward.set(n, now); this.cards.visible = n > 0; this.cards.count = Math.max(this.cards.count, n > 0 ? 24 : 0); this.tint(n, now); }
  // the light becomes that of a clinic: a little green, a little too even
  tint(n, now) { const c = [null, [0.94, 1, 0.9], [0.86, 1, 0.86], [0.78, 1, 0.82]][n]; if (!c) return; for (const l of this.world.lamps) { if (!this.was.has(l)) this.was.set(l, { color: l.color }); l.color = c; } void now; }
  hunt(p = 0.4) { const was = this.state; super.hunt(p); if (this.state !== 'hunt') return; if (was !== 'hunt') { this.seen_ = this.ear = 0; if (this.act.kind === 'away') { this.act.t = 0; this.act.dur = rnd(1, 3); } else if (this.act.kind === 'leave' || this.act.kind === 'cross') this.next(); } }
  calm() { if (this.state !== 'hunt') return; super.calm(); this.seen_ = this.ear = 0; if (this.act.kind === 'away') this.act.dur = 1e9; else if (this.on) this.leave(); else this.back(); }
  reset() {
    super.reset(); for (const [l, o] of this.was) Object.assign(l, o); this.was.clear(); for (const [d, g] of this.doors) d.set(g, 99); this.doors.clear(); this.ward.off(); this.hideAll(); this.hush(); this.G?.beams.free('doctor'); if (this.fx0) this.dim(); this.body.mirTo = 0; this.body.headRate = 3; this.body.u.uLamp.value = 0; this.body.hang(); this.clear(); this.pos.x = this.pos.z = 0;
  }
  dispose() { S = null; }
  second(k = 0.5) { if (k > 0) { if (!this.active) { this.clear(); this.hideAll(); } super.second(k); this.state = 'guest'; this.ward.set(1, false); } else this.reset(); }
  cameo(k = 0.5) { if (this.active && !this.guest || this.facing || this.act.kind !== 'away') return false; const q = this.crossing(4.6); if (!q) return false; const own = !this.active; if (own) this.clear(); this.group.visible = true; this.cross(q); this.cam = own; void k; return true; }
  hear(pos, loud) { if (loud < 0.97 || this.state !== 'hunt' && !this.guest || !['round', 'door'].includes(this.act.kind)) return; const d = Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z); if (d < 15) this.listen(pos.x, pos.z); }

  // ---------- small signs ----------
  omen(k = 0) {
    if (!this.active || this.state !== 'quiet' || this.act.kind !== 'away' || this.level > 3) return false; const p = this.P.pos, O = {
      cross: () => { if (k < 0.55 && this.level < 1) return false; const q = this.crossing(7); if (!q) return false; this.cross(q); return true; },
      // the wheel, somewhere else in the building
      wheel: () => { const c = CALLS.filter(q => { const d = Math.hypot(q.x - p.x, q.z - p.z); return d > 8 && d < 17 && !this.eyes(q.x, 1.4, q.z); }); if (!c.length) return false; const a = pick(c), b = c.filter(q => q !== a && Math.hypot(q.x - a.x, q.z - a.z) < 9)[0] || { x: a.x + 3, z: a.z }; this.far = { a, b, t: 0, d: 6 }; return true; },
      bell: () => { const q = this.around(7, 14); if (!q) return false; this.snd('doctor_bell', { pos: V(q.x, 0.9, q.z), gain: 0.7 }); return true; },
      // a card on the floor behind you
      card: () => { const y = this.P.yaw, q = this.world.standNear(p.x + Math.sin(y) * 2, p.z + Math.cos(y) * 2, 0.9); if (!q || this.cards.count > 31 || this.seen(q.x, 0, q.z)) return false; const i = Math.max(24, this.cards.count), hid = this.cards.count < 24; if (hid) for (let j = 0; j < 24; j++) { this.cards.getMatrixAt(j, _m); } if (hid) return false; this.cards.setMatrixAt(i, _m.compose(V(q.x, 0.004, q.z), _q.setFromAxisAngle(Y, y + 0.4), V(1.1, 1, 1.1))); this.cards.instanceMatrix.needsUpdate = true; this.cards.count = i + 1; this.snd('paper', { pos: V(q.x, 0.1, q.z), gain: 0.7 }); return true; },
      // a curtain that nobody draws
      draw: () => { const c = this.ward.all.filter(h => h.k === 1 && h.lv < 9 && Math.hypot(h.x - p.x, h.z - p.z) > 3.5 && this.seen(h.x, 1.4, h.z) > 0.2)[0]; if (!c) return false; c.to = 0.2; c.drawn = true; c.wait = 0; this.snd('doctor_curtain', { pos: V(c.x, 2.2, c.z), gain: 1 }); this.redraw = [this.age + 9, c]; return true; } };
    for (const n of Object.keys(O).filter(n => n !== this.lastOm).sort(() => Math.random() - 0.5)) if (O[n]()) { this.lastOm = n; return true; } return false;
  }
  around(a, b) { const p = this.P.pos, c = CALLS.filter(q => { const d = Math.hypot(q.x - p.x, q.z - p.z); return d > a && d < b && !this.eyes(q.x, 1.4, q.z); }); return c.length ? pick(c) : null; }

  // ---------- eyes ----------
  eyes(x, y, z) { const e = this.P.eye; return !this.world.blocked(e.x, e.y, e.z, x, y, z, 'sight'); }
  // is there nothing between? A pane of glass is nothing, a desk top is something
  open(a, x, y, z) { const W = this.world; if (W.blocked(a.x, a.y, a.z, x, y, z, 'sight')) return false; let dx = x - a.x, dy = y - a.y, dz = z - a.z, l = Math.hypot(dx, dy, dz) || 1, o = 0; dx /= l; dy /= l; dz /= l; for (let i = 0; i < 4; i++) { const h = W.ray(a.x + dx * o, a.y + dy * o, a.z + dz * o, dx, dy, dz, l - o - 0.02, 'solid'); if (!h) return true; if (h.c.tag !== 'pane') return false; o += h.t + 0.02; } return true; }
  under() { const p = this.P; if (p.stance !== 'prone') return false; const h = this.world.ray(p.pos.x, 0.3, p.pos.z, 0, 1, 0, 0.6, 'solid'); return !!h; }
  // how it sees you now: 0 not at all, 1 out of the corner of its eye, 2 in the light. Under a table only when it has bent down to look there
  view() {
    const p = this.P, e = p.eye, L = this.L, d = Math.hypot(e.x - L.x, e.z - L.z), low = this.act.kind === 'bend' || this.act.kind === 'called'; this.vd = d; if (d > 17) return 0; if (this.under() && !(low && d < 2.6)) return 0; const v = this._v ||= V(), at = (x, y, z) => { v.set(x - L.x, y - L.y, z - L.z).normalize(); return Math.acos(clamp(v.dot(this.D), -1, 1)); }, my = p.pos.y + Math.max(0.2, (e.y - p.pos.y) * 0.55); const a = Math.min(at(e.x, e.y, e.z), at(p.pos.x, my, p.pos.z)); if (a > (low ? 1.25 : 0.95)) return 0;
    if (!(this.open(L, e.x, e.y - 0.05, e.z) || !low && this.open(L, p.pos.x, my, p.pos.z) || low && this.open({ x: L.x, y: 0.7, z: L.z }, e.x, e.y, e.z))) return 0; this.va = a; return a < REACH + 0.03 ? 2 : 1;
  }
  watch(dt) {
    this.vT = (this.vT || 0) - dt; if (this.vT <= 0) { this.vT = 0.06; this.v = this.view(); } const p = this.P, d = this.vd, body = { stand: 1, crouch: 0.7, prone: 0.45 }[p.stance] ?? 1; let r = 0;
    if (this.v === 2) r = 0.85 * body * (1 - 0.75 * ss(7, 16, d)); else if (this.v === 1) { const lit = clamp(this.world.lightAt(p.pos.x, 1.2, p.pos.z) + (p.torchOn && p.hasTorch ? 0.55 : 0)); r = 0.30 * body * (0.35 + 0.65 * lit) * (1 - ss(2, 11, d)) * (0.6 + 0.6 * clamp(p.moving)); if (d < 1.4) r += 0.35 * body; }
    if (this.distance() < 0.8 && !this.under()) r = Math.max(r, 2.5);      // walked into it
    r *= lerp(0.85, 1.2, this.pressure); this.inDisc = damp(this.inDisc, this.v === 2 ? 1 : 0, 8, dt); this.seen_ = clamp(this.seen_ + (r > 0 ? r : -0.16) * dt); if (this.v) this.last = { x: p.pos.x, z: p.pos.z, y: p.eye.y };
    // ears
    if (this.act.kind === 'round' || this.act.kind === 'door' || this.act.kind === 'bend') { const D = this.distance(), wall = this.eyes(this.pos.x, 1.8, this.pos.z) ? 1 : 0.62; if (p.noise * 14 * wall > D && p.noise > 0.09) { this.ear += dt * 3; this.earAt = { x: p.pos.x, z: p.pos.z }; } else this.ear = Math.max(0, this.ear - dt * 0.3); }
  }
  look(x, y, z, rate = 3) { const L = this.L; this.body.aim.yaw = wrap(Math.atan2(x - L.x, z - L.z) - this.yaw); this.body.aim.pitch = Math.atan2(L.y - y, Math.hypot(x - L.x, z - L.z)); this.body.headRate = rate; }
  gaze(yaw, pitch, rate = 2.2) { this.body.aim.yaw = yaw; this.body.aim.pitch = pitch; this.body.headRate = rate; }

  // ---------- ways ----------
  way(x, z, from = this.on ? this.cartAt : this.pos) { this.route = this.world.path(from.x, from.z, x, z); this.ri = 1; this.end = { x, z }; return !!this.route; }
  put(x, z, yaw) { this.pos.x = x; this.pos.z = z; this.pos.y = 0; this.yaw = yaw; this.cartAt.x = x + Math.sin(yaw) * HOLD; this.cartAt.z = z + Math.cos(yaw) * HOLD; this.cartAt.yaw = yaw; this.body.land(x, z, yaw); this.speed = 0; this.on = true; this.grip(); }
  // along the route on foot, without the trolley
  walk(dt, sp) { const p = this.pos, r = this.route; if (!r) return false; this.speed = damp(this.speed, sp, 3, dt); let left = this.speed * dt, q; while (left > 0 && this.ri < r.length) { q = r[this.ri]; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d <= left) { p.x = q.x; p.z = q.z; left -= d; this.ri++; } else { p.x += (q.x - p.x) / d * left; p.z += (q.z - p.z) / d * left; left = 0; } } q = r[Math.min(this.ri, r.length - 1)]; if (Math.hypot(q.x - p.x, q.z - p.z) > 0.15) this.turnTo(Math.atan2(q.x - p.x, q.z - p.z), dt, 3.4); return this.ri < r.length; }
  turnTo(y, dt, rate = 2) { const w = wrap(y - this.yaw); this.yaw = wrap(this.yaw + clamp(w * 4, -rate, rate) * dt); return Math.abs(w); }
  // Behind the trolley. The trolley goes along the route, the doctor comes after it like a trailer. If the way leads back past it, both turn about the middle first
  push(dt, sp) {
    const C = this.cartAt, p = this.pos, r = this.route, W = this.world; if (!r || this.ri >= r.length) { this.speed = damp(this.speed, 0, 5, dt); return false; } const q = r[this.ri], dx = q.x - C.x, dz = q.z - C.z, d = Math.hypot(dx, dz);
    if (d > 0.02 && !this.spin && this.fresh_ && Math.abs(wrap(Math.atan2(dx, dz) - this.yaw)) > 1.7) this.spin = 1; this.fresh_ = false;
    if (this.spin) { const mx = (C.x + p.x) / 2, mz = (C.z + p.z) / 2, w = this.turnTo(Math.atan2(q.x - mx, q.z - mz), dt, 1.0); this.speed = damp(this.speed, 0.3, 4, dt); p.x = mx - Math.sin(this.yaw) * HOLD / 2; p.z = mz - Math.cos(this.yaw) * HOLD / 2; C.x = mx + Math.sin(this.yaw) * HOLD / 2; C.z = mz + Math.cos(this.yaw) * HOLD / 2; if (w < 0.25) this.spin = 0; }
    else { this.speed = damp(this.speed, sp, 1.6, dt); let left = this.speed * dt; while (left > 0 && this.ri < r.length) { const q = r[this.ri], d = Math.hypot(q.x - C.x, q.z - C.z); if (d <= left) { C.x = q.x; C.z = q.z; left -= d; this.ri++; } else { C.x += (q.x - C.x) / d * left; C.z += (q.z - C.z) / d * left; left = 0; } } const a = Math.atan2(C.x - p.x, C.z - p.z); this.yaw = wrap(this.yaw + clamp(wrap(a - this.yaw), -2.2 * dt, 2.2 * dt)); p.x = C.x - Math.sin(this.yaw) * HOLD; p.z = C.z - Math.cos(this.yaw) * HOLD; }
    const o = this._o ||= { x: 0, z: 0 }; o.x = p.x; o.z = p.z; W.move(o, 0, 0, 0.2, 1.7); p.x = damp(p.x, o.x, 12, dt); p.z = damp(p.z, o.z, 12, dt); C.yaw = this.yaw; return this.ri < r.length;
  }
  // both hands on the bar
  grip() { const C = this.cartAt, s = Math.sin(C.yaw), c = Math.cos(C.yaw); for (const [h, m] of [['L', 1], ['R', -1]]) { const u = m * 0.15, f = -BACK - 0.085; this.body.reach(h, 1, { at: _g.set(C.x + c * u + s * f, BAR + 0.045, C.z - s * u + c * f), d: V(s, -0.38, c), p: V(-s * 0.4, -1, -c * 0.4), curl: GRIP, rate: 9, out: 1 }); } }
  doorWay() { const x = this.pos.x + Math.sin(this.yaw) * 0.42, z = this.pos.z + Math.cos(this.yaw) * 0.42; let d = 9; for (const g of this.gates) { const u = Math.abs(g.ax === 'x' ? x - g.x : z - g.z), v = Math.abs(g.ax === 'x' ? z - g.z : x - g.x); if (u < 0.8) d = Math.min(d, v); } return 1 - ss(0.45, 1.15, d); }

  // ---------- what it does ----------
  go(kind, o) { this.act = { kind, t: 0, ...o }; }
  appear() {
    const p = this.P.pos, W = this.world, far = lerp(13, 8.5, this.pressure), c = CALLS.map(q => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) })).filter(o => o.d > 7 && W.canStand(o.q.x, o.q.z) && !this.eyes(o.q.x, 1.4, o.q.z) && !this.eyes(o.q.x, 2.2, o.q.z)).map(o => ({ ...o, s: Math.abs(o.d - far) + rnd(0, 3) })).sort((a, b) => a.s - b.s);
    for (const { q } of c.slice(0, 4)) { const w = W.path(q.x, q.z, p.x, p.z) || W.path(q.x, q.z, 14, 12.5); if (!w || w.length < 2) continue; const yaw = Math.atan2(w[1].x - q.x, w[1].z - q.z); this.put(q.x, q.z, yaw); if (this.eyes(this.cartAt.x, 0.8, this.cartAt.z)) { this.on = false; continue; } this.show(true); this.seen_ = this.ear = 0; this.last = null; this.next(); return true; } return false;
  }
  show(on) { this.unseen = !on; this.body.group.visible = this.cart.visible = on; this.lampTo = on ? 1 : 0; if (!on) { this.on = false; this.hush(); this.G?.beams.free('doctor'); this.clip.visible = this.hammer.visible = false; } }
  // the next call. Never the place where you are: near it, and nearer when it is in earnest
  next(clearOf = 0) {
    const p = this.P.pos, C = this.cartAt, W = this.world, want = Math.max(clearOf, lerp(8, 3.6, this.pressure)), id = P.roomAt(p.x, p.z)?.id; this.fresh_ = true; this.spin = 0;
    // you are behind a door: it knocks first
    if (!clearOf && this.state === 'hunt' && id && !['office', 'corridor', 'passage', 'lobby', 'kitchen', 'hr', 'exit'].includes(id) && Math.random() < 0.35 + 0.4 * this.pressure && this.age > (this.knockT || 0)) { const g = this.gates.filter(g => g.id && !W.doors[g.id].locked && !W.doors[g.id].hidden && W.doors[g.id].k < 0.4 && [0.4, -0.4].some(e => P.roomAt(g.x + (g.ax === 'x' ? 0 : e), g.z + (g.ax === 'x' ? e : 0))?.id === id))[0]; if (g && this.toDoor(g)) return; }
    const c = CALLS.map(q => ({ q, d: Math.hypot(q.x - C.x, q.z - C.z), s: Math.abs(Math.hypot(q.x - p.x, q.z - p.z) - want) + rnd(0, 4.5) + (this.recent.includes(q) ? 7 : 0) + (Math.abs(wrap(Math.atan2(q.x - C.x, q.z - C.z) - this.yaw)) > 1.9 ? 3 : 0) + (Math.hypot(q.x - p.x, q.z - p.z) < clearOf ? 20 : 0) })).filter(o => o.d > 2.5 && W.canStand(o.q.x, o.q.z)).sort((a, b) => a.s - b.s);
    for (const { q } of c.slice(0, 5)) if (this.way(q.x, q.z)) { this.recent.push(q); if (this.recent.length > 4) this.recent.shift(); return this.go('round', { rest: rnd(0.8, 2.4) }); } this.go('round', { rest: 1.5 }); this.route = null;
  }
  toDoor(g) { const W = this.world, C = this.cartAt; for (const e of [-1.15, 1.15]) { const x = g.x + (g.ax === 'x' ? 0 : e), z = g.z + (g.ax === 'x' ? e : 0); if (P.roomAt(x, z)?.id === P.roomAt(this.P.pos.x, this.P.pos.z)?.id || !W.path(C.x, C.z, x, z)) continue; this.way(x, z); this.knockT = this.age + 26; this.go('door', { g, d: W.doors[g.id], yaw: g.ax === 'x' ? (e < 0 ? 0 : PI) : (e < 0 ? PI / 2 : -PI / 2), s: 0 }); return true; } return false; }
  leave() { const p = this.P.pos, W = this.world; this.fresh_ = true; this.spin = 0; const c = CALLS.filter(q => W.canStand(q.x, q.z)).map(q => ({ q, s: Math.hypot(q.x - p.x, q.z - p.z) - (this.eyes(q.x, 1.8, q.z) ? 12 : 0) - 0.5 * Math.hypot(q.x - this.cartAt.x, q.z - this.cartAt.z) })).sort((a, b) => b.s - a.s); this.route = null; for (const { q } of c.slice(0, 4)) if (this.way(q.x, q.z)) break; this.go('leave', {}); }
  listen(x, z) { if (!this.on) return; this.loud = 0; this.on = false; this.snd('doctor_stop', { pos: V(this.cartAt.x, 0.7, this.cartAt.z), gain: 0.9 }); this.go('listen', { to: { x: x + rnd(-0.4, 0.4), z: z + rnd(-0.4, 0.4) } }); this.ear = 0; }
  call() {
    this.snd('doctor_bell', { pos: V(this.cartAt.x, 0.85, this.cartAt.z), gain: 1.3 }); this.calls++; const p = this.P.pos; this.last = { x: p.x, z: p.z, y: this.P.eye.y };
    if (this.guest) { this.hurt(); this.on = false; this.go('note', { dur: 4.5 }); this.seen_ = 0; return; } this.on = false; this.go('called', { lost: 0, near: 0, rt: 0 }); this.speed = 0.4; this.body.hang(5);
  }
  search(x, z) { this.route = null; this.way(x, z); this.go('look', { to: { x, z } }); }
  back() { const C = this.cartAt, x = C.x - Math.sin(C.yaw) * HOLD, z = C.z - Math.cos(C.yaw) * HOLD; this.body.hang(); if (!this.way(x, z, this.pos)) this.route = null; this.go('back', { x, z }); }
  // its way across your picture: from a place you cannot see to another
  crossing(min) {
    const W = this.world, p = this.P.pos, y = this.P.yaw, t0 = performance.now(), hid = (x, z) => !this.eyes(x, 2.1, z) && !this.eyes(x, 0.9, z), d = q => Math.hypot(q.x - p.x, q.z - p.z), c = CALLS.filter(q => W.canStand(q.x, q.z) && d(q) < 26), ends = c.filter(q => d(q) > min - 1 && hid(q.x, q.z)); let best = null;
    for (let i = 0; i < 24 && ends.length && performance.now() - t0 < 9; i++) {
      const a = pick(c), b = pick(ends); if (a === b) continue; const w = W.path(a.x, a.z, b.x, b.z); if (!w || w.length < 2) continue; const L = []; for (let j = 1; j < w.length; j++) { const A = w[j - 1], B = w[j], s = Math.hypot(B.x - A.x, B.z - A.z); for (let u = 0; u < s; u += 0.5) { const x = lerp(A.x, B.x, u / s), z = lerp(A.z, B.z, u / s), off = Math.abs(wrap(Math.atan2(-(x - p.x), -(z - p.z)) - y)); L.push({ x, z, j, h: hid(x, z), in: off < 0.85 }); } }
      // the last time it comes out of hiding: start two and a half metres before that
      let v1 = L.length - 1; while (v1 > 0 && L[v1].h) v1--; let v0 = v1; while (v0 > 0 && !L[v0].h) v0--; if (v0 < 5 || v1 - v0 < 2 || v1 - v0 > 20) continue; const S0 = v0 - 4; if (S0 < 0 || !L.slice(S0, v0 + 1).every(q => q.h) || L.slice(S0).some(q => d(q) < min)) continue; const n = L.slice(v0, v1 + 1).filter(q => q.in).length; if (n < 2) continue; if (!best || n > best.n) best = { n, w: [{ x: L[S0].x, z: L[S0].z }, ...w.slice(L[S0].j)] }; if (n > 3) break; } return best;
  }
  cross(q) { const w = q.w; this.put(w[0].x, w[0].z, Math.atan2(w[1].x - w[0].x, w[1].z - w[0].z)); this.show(true); this.route = w; this.ri = 1; this.fresh_ = false; this.spin = 0; this.seen_ = 0; this.go('cross', {}); }

  mind(dt, t) {
    const A = this.act, B = this.body, p = this.P, G = this.G, hot = this.state === 'hunt' || this.guest && this.act.kind !== 'leave'; A.t += dt; let duck = 0;
    if (A.kind === 'away') { if (this.guest ? (this.visitT -= dt) < 0 : this.state === 'hunt' && A.t > A.dur) { if (this.appear()) this.visitT = rnd(30, 40); else { A.t = A.dur - 1; this.visitT = 2; } } return; }
    if (hot && !['called', 'note', 'cross'].includes(A.kind)) { this.watch(dt); if (this.seen_ >= 1) return this.call(); } else if (A.kind === 'called') { this.vT = (this.vT || 0) - dt; if (this.vT <= 0) { this.vT = 0.06; this.v = this.view(); } } else this.seen_ = Math.max(0, this.seen_ - dt * 0.3);
    if (this.guest && A.kind === 'round' && (this.visitT -= dt) < 0) return this.leave();
    const curious = hot && this.seen_ > 0.22 && this.last && (this.v || this.curT > 0); this.curT = this.v ? 1.6 : Math.max(0, this.curT - dt);
    const scan = () => { const a = this.age; if (curious) this.look(this.last.x, this.last.y - 0.1, this.last.z, 1.7); else this.gaze(0.40 * Math.sin(a * 0.62) + 0.16 * Math.sin(a * 1.37 + 1), 0.30 + 0.12 * Math.sin(a * 0.43 + 2), 1.6); };
    if (A.kind === 'round') {
      this.on = true; this.grip(); duck = this.doorWay(); scan(); const go = this.push(dt, curious ? 0.35 : lerp(0.75, 1.05, this.pressure)); if (this.ear > 0.5 && this.earAt) return this.listen(this.earAt.x, this.earAt.z);
      if (!go) { A.r = (A.r || 0) + dt; if (!curious && A.r > A.rest) this.next(); }
    } else if (A.kind === 'cross' || A.kind === 'leave') {
      this.on = true; this.grip(); duck = this.doorWay(); this.gaze(0.35 * Math.sin(this.age * 0.6), 0.3, 1.6); const go = this.push(dt, A.kind === 'cross' ? 1.0 : 1.15), hid = !this.eyes(this.pos.x, 1.9, this.pos.z) && !this.eyes(this.cartAt.x, 0.8, this.cartAt.z) && !this.eyes(this.pos.x, 0.9, this.pos.z); if (hid && (!go || A.t > (A.kind === 'cross' ? 11 : 9) && this.distance() > 5)) return this.gone(); if (!go && A.kind === 'leave' && (A.r = (A.r || 0) + dt) > 3) this.leave(); if (!go && A.kind === 'cross') this.leave();
    } else if (A.kind === 'door') {
      this.on = true; duck = 0; const C = this.cartAt; if (A.s === 0) { this.grip(); scan(); duck = this.doorWay(); if (this.ear > 0.5 && this.earAt && !(P.roomAt(this.earAt.x, this.earAt.z)?.id !== 'corridor')) return this.listen(this.earAt.x, this.earAt.z); if (!this.push(dt, 0.9)) { A.s = 1; A.t = 0; this.snd('doctor_stop', { pos: V(C.x, 0.7, C.z), gain: 0.7 }); } if (A.t > 40) this.next(); }
      else { this.grip(); const f = V(A.g.x, 1.5, A.g.z); if (A.s === 1) { this.look(f.x, 1.4, f.z, 2); if (A.t > 1.1) { this.snd('doctor_knock', { pos: f, gain: 1.2 }); A.s = 2; } } else if (A.s === 2) { if (A.t > 3.2) { if (A.d.k < 0.4) { if (!this.doors.has(A.d)) this.doors.set(A.d, A.d.goal); A.d.set(1, 0.7); this.snd('door_office_open', { pos: f, gain: 0.8 }); } A.s = 3; A.t = 0; } }
        else { const s = Math.sin(A.yaw), c = Math.cos(A.yaw), w = 0.62 * Math.sin(A.t * 0.85); if (curious) scan(); else this.look(f.x + s * 3 + c * 2.6 * w, 0.8, f.z + c * 3 - s * 2.6 * w, 1.8); if (this.ear > 0.5 && this.earAt && A.t > 1.5) return this.listen(this.earAt.x, this.earAt.z); if (A.t > 7.5 && !curious) this.next(7); } }
    } else if (A.kind === 'listen') { this.speed = 0; this.on = false; B.w.sway = 0.2; if (A.t < 0.7) this.gaze(0, 0.2, 6); else { this.look(A.to.x, 0.9, A.to.z, 1.9); if (A.t > 1) B.hang(2.4); if (A.t > 1.3) this.turnTo(Math.atan2(A.to.x - this.pos.x, A.to.z - this.pos.z), dt, 1.1); } if (A.t > 2.4) { B.w.sway = 1; this.search(A.to.x, A.to.z); } }
    else if (A.kind === 'look') {      // on foot, and not a sound
      duck = this.doorWay(); const d = Math.hypot(A.to.x - this.pos.x, A.to.z - this.pos.z); if (curious) scan(); else this.look(A.to.x, 0.5, A.to.z, 2.2); if (!this.walk(dt, 1.3) || d < 1.3 || A.t > 22) { this.speed = 0; this.go('bend', { to: A.to, dur: lerp(4.5, 6.5, this.pressure) }); this.ear = 0; }
    } else if (A.kind === 'bend') {
      this.turnTo(Math.atan2(A.to.x - this.pos.x, A.to.z - this.pos.z), dt, 1.6); const k = ss(0, 1.3, A.t) * (1 - ss(A.dur - 1, A.dur, A.t)); this.bow = 0.86 * k; if (curious) this.look(this.last.x, this.last.y, this.last.z, 2.5); else this.gaze(0.95 * Math.sin(A.t * 1.25) * k, 0.18 + 0.14 * Math.sin(A.t * 0.8), 2.4); if (A.t > 1.5 && !A.hm) { A.hm = 1; this.snd('doctor_hm', { pos: this.L, gain: 0.7 }); }
      if (this.ear > 0.8 && this.earAt && A.t > 2) { this.bow = 0; this.ear = 0; return this.search(this.earAt.x, this.earAt.z); } if (A.t > A.dur && !(curious && A.t < A.dur + 4)) { this.bow = 0; this.back(); }
    } else if (A.kind === 'back') {
      duck = this.doorWay(); const d = Math.hypot(A.x - this.pos.x, A.z - this.pos.z), C = this.cartAt; if (curious) scan(); else this.gaze(0.3 * Math.sin(this.age * 0.7), 0.32, 2); const go = this.route && this.walk(dt, 1.15);
      if (!go) { this.route = null; this.speed = damp(this.speed, 0, 4, dt); this.pos.x = damp(this.pos.x, A.x, 2.2, dt); this.pos.z = damp(this.pos.z, A.z, 2.2, dt); const w = this.turnTo(C.yaw, dt, 1.8); if (d < 0.12 && w < 0.08) { this.pos.x = A.x; this.pos.z = A.z; this.yaw = C.yaw; this.on = true; this.grip(); this.snd('doctor_stop', { pos: V(C.x, 0.7, C.z), gain: 0.4, rate: 1.1 }); if (this.state === 'hunt' || this.guest && !this.sent) this.next(this.calls ? 7 : 0); else this.leave(); } else if (d < 0.7) this.grip(); } if (A.t > 40) this.route = null;
    } else if (A.kind === 'called') {
      if (A.t < 0.8) { this.look(p.eye.x, p.eye.y, p.eye.z, 6); this.turnTo(this.toPlayer(), dt, 2.6); B.w.sway = 0.1; } else {
        B.w.sway = 1; duck = this.doorWay(); if (this.v) { this.last = { x: p.pos.x, z: p.pos.z, y: p.eye.y }; A.lost = 0; this.seen_ = 1; } else { A.lost += dt; this.seen_ = Math.max(0.3, this.seen_ - dt * 0.2); } this.look(this.last.x, this.last.y, this.last.z, 5); A.rt -= dt; if (A.rt < 0) { A.rt = 0.3; if (!this.way(this.last.x, this.last.z, this.pos)) this.route = null; } const d = this.distance(), go = this.walk(dt, lerp(1.95, 2.5, this.pressure) * (d < 1.6 ? 0.5 : 1));
        for (const [s, m] of [['L', 1], ['R', -1]]) { const y = this.toPlayer(), k = ss(5, 1.5, d); B.reach(s, 0.35 + 0.6 * k, { at: V(this.pos.x + Math.sin(y) * 0.75 + Math.cos(y) * m * 0.3, lerp(1.35, 1.2, k), this.pos.z + Math.cos(y) * 0.75 - Math.sin(y) * m * 0.3), d: V(Math.sin(y) - Math.cos(y) * m * 0.12, 0.05, Math.cos(y) + Math.sin(y) * m * 0.12), p: V(-Math.cos(y) * m, -0.4, Math.sin(y) * m), curl: [0.18, 0.2, 0.26, 0.34, 0.1], rate: 3, spread: 0.9 }); }
        if (p.stance !== 'stand') this.bow = damp(this.bow, 0.8 * ss(3, 1.4, d), 4, dt); const reach = p.stance === 'prone' ? 1.6 : 1.3; if (d < reach && (this.v || d < 0.8)) { A.near += dt; if (A.near > 0.3) return this.catch(); } else A.near = 0;
        if (A.lost > 1.7 || !go && !this.v && A.lost > 0.8 || A.t > 45) { this.seen_ = 0.3; this.bow = 0; B.hang(); this.search(this.last.x, this.last.z); this.v = 0; this.curT = 0; } }
    } else if (A.kind === 'note') { this.write(A.t, dt); this.look(p.eye.x, p.eye.y, p.eye.z, 3); if (A.t > A.dur) { this.clip.visible = false; B.hang(); this.sent = true; this.back(); } }
    if (!['bend', 'called'].includes(A.kind)) this.bow = damp(this.bow, 0, 4, dt); if (A.kind !== 'note') { bowed(B, Math.max(this.bow, duck * 0.36)); B.w.side = 0; }
  }
  gone() { this.show(false); this.go('away', { dur: this.state === 'hunt' ? rnd(2, 5) : 1e9 }); this.visitT = rnd(16, 30) / Math.max(0.4, this.guest || 1); this.sent = false; if (this.cam) { this.cam = false; if (!this.active) this.group.visible = false; } }
  // the clipboard in the left hand, and the right one writes
  write(t, dt, at = null) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), B = this.body, h = this.pos, y = at?.y ?? 1.42, f = at?.f ?? 0.52, X0 = h.x + s * f, Z0 = h.z + c * f; this.clip.visible = true; const show = at?.show || 0, q = this.clip; q.position.set(X0, y, Z0); q.quaternion.setFromEuler(_eu.set(lerp(-0.95, 0.1, show), this.yaw + PI * (1 - show), 0, 'YXZ')); B.reach('L', 1, { at: V(X0 + c * 0.16 - s * 0.05, y - 0.05, Z0 - s * 0.16 - c * 0.05), d: V(-c * 0.6 + s * 0.4, 0.15, s * 0.6 + c * 0.4), p: V(-c * 0.3, 1, s * 0.3), curl: [0.6, 0.6, 0.6, 0.6, 0.4], rate: 6 }); const w = Math.sin(t * 9) * 0.012, l = (t * 0.05) % 0.1; B.reach('R', 1 - show * 0.7, { at: V(X0 - c * (0.11 - l) - s * 0.06, y + 0.07 + w, Z0 + s * (0.11 - l) - c * 0.06), d: V(c * 0.5 + s * 0.4, -0.55, -s * 0.5 + c * 0.4), p: V(c * 0.4 - s * 0.2, -0.6, -s * 0.4 - c * 0.2), curl: [0.75, 0.85, 1.1, 1.2, 0.8], rate: 6 }); if ((this.wr = (this.wr || 0) - dt) < 0 && !show) { this.wr = 1.5; this.snd('doctor_write', { pos: q.position, gain: 0.8 }); } }

  // ---------- it has you ----------
  catch() {
    if (this.guest) return; const was = this.state; super.catch(); if (this.state !== 'grab' || was === 'grab') return; const G = this.G, W = this.world, p = this.P, y = p.look.yaw, C = G.camera; let q = null; for (const o of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, PI]) { const a = y + o; if (!W.blocked(p.pos.x, 1.3, p.pos.z, p.pos.x - Math.sin(a) * 0.95, 1.3, p.pos.z - Math.cos(a) * 0.95, 'solid')) { q = a; break; } } q ??= y;
    this.gr = { t: 0, a: q, y0: C.rotation.y, x0: C.rotation.x, h: 0 }; if (this.unseen) this.show(true); this.on = false; this.clip.visible = false; this.bow = 0.62; this.yaw = wrap(q); const x = p.pos.x - Math.sin(q) * 1.25, z = p.pos.z - Math.cos(q) * 1.25; this.pos.x = x; this.pos.z = z; bowed(this.body, this.bow); this.body.land(x, z, this.yaw); this.snd('o_gone', { gain: 1 }); G.audio.hush?.(1.8);
  }
  // Its face is brought to a point: bends the back until the height is right and moves the feet until the rest is
  bring(at, dt, rate = 6) { const h = this.body.at('head', _g.set(0, 0, 0)), k = 1 - Math.exp(-rate * dt); this.bow = clamp(this.bow + clamp(h.y - at.y, -0.6, 0.6) * rate * 0.45 * dt); bowed(this.body, this.bow); this.pos.x += clamp(at.x - h.x, -1, 1) * k; this.pos.z += clamp(at.z - h.z, -1, 1) * k; return h.distanceTo(at); }
  grab(dt) {
    const { G, gr: K, body: B } = this, t = K.t += dt, C = G.camera, fx = G.fx, calm = G.settings.calm, e = ss(0.05, 0.5, t), cam = (x, y, z) => C.localToWorld(V(x, y, z)), dir = (x, y, z) => V(x, y, z).transformDirection(C.matrixWorld); C.rotation.y = K.y0 + wrap(K.a - K.y0) * e; C.rotation.x = lerp(K.x0, 0.12, e); C.position.y += Math.max(0, 1.18 - C.position.y) * ss(0.2, 0.9, t); C.rotation.z += 0.07 * ss(0.7, 1.4, t); C.updateMatrixWorld(true);
    this.bring(cam(0.0, 0.06, -lerp(0.75, 0.40, ss(0.25, 1.2, t))), dt, 12); B.headRate = 12; this.body.aim.yaw = 0; B.aim.pitch = 0.05; B.aim.roll = 0.16 * ss(0.4, 1.1, t); if (t > 0.45 && !K.m) { K.m = 1; B.mirTo = 1; this.snd('doctor_mirror', { pos: this.L, gain: 1 }); } if (t > 0.6 && K.m < 2) { K.m = 2; this.snd('doctor_hm', { pos: this.L, gain: 1.1 }); }
    const g = ss(0.35, 0.95, t), th = ss(1.0, 1.5, t); B.reach('L', 1, { at: cam(lerp(0.5, 0.17, g), lerp(-0.4, -0.25, g), lerp(-0.4, -0.26, g)), d: dir(-0.35, 0.9, 0.25), p: dir(-0.6, 0.1, 0.8), curl: [0.3, 0.35, 0.4, 0.5, 0.2], rate: 14, spread: 0.6 }); B.reach('R', 1, { at: cam(lerp(-0.6, lerp(-0.2, -0.13, th), g), lerp(-0.1, lerp(0.02, -0.05, th), g), lerp(-0.45, lerp(-0.30, -0.20, th), g)), d: dir(lerp(0.4, 0.8, th), 0.2, 0.55), p: dir(0.5, -0.2, 0.8), curl: [lerp(0.3, 0.1, th), 0.9, 1.1, 1.2, 0.3], rate: 14, fr: 12 }); B.u.uPupil.value = lerp(0.75, 0.25, ss(0.6, 1.3, t));
    fx.dread = 0.6; fx.breath = 0.3; fx.white = (calm ? 0.12 : 0.34) * ss(0, 0.12, t) * (1 - ss(0.2, 0.7, t)); fx.fade = ss(1.32, 1.58, t); fx.shake = 0; this.fx0 = true; this.lampTo = t > 0.5 ? 0.12 : 0.6;
  }

  // ---------- the last corridor ----------
  face() {
    super.face(); this.seen_ = 0; this.E = this.nerve = 0; this.ward.set(0, true); this.ward.exit(true); this.cards.visible = false; for (const l of this.world.lamps) if (l.zone === 'exit') { const w = this.was.get(l) || {}; this.was.set(l, { color: w.color || l.color, goal: l.goal, rate: l.rate, flicker: l.flicker, dead: l.dead, power: l.power }); Object.assign(l, { color: [0.8, 1, 0.84], dead: true, rate: 5, flicker: 0, goal: Math.abs(l.x - 34.8) < 0.5 ? 0.8 : l.x < 30 ? 0.35 : 0, power: 1 }); }
    this.put(37.75, 16.12, -PI / 2); this.on = false; this.show(true); this.stool.visible = this.chart.visible = true; Object.assign(this.cartAt, { x: 37.0, z: 15.52, yaw: PI / 2 + 0.05 }); this.body.hang(); this.body.land(this.pos.x, this.pos.z, this.yaw); this.go('wait', {}); this.bow = 0; this.phase = 'wait';
  }
  faceStep(dt) {
    const A = this.act, B = this.body, p = this.P, G = this.G, fx = G.fx, x = p.pos.x, near = Math.hypot(x - STOOL.x, p.pos.z - STOOL.z), down = p.stance !== 'stand', calm = G.settings.calm; A.t += dt; const turn = Math.abs(wrap(p.look.yaw - (this.py ?? p.look.yaw))) / Math.max(dt, 1e-3); this.py = p.look.yaw; let white = 0, breath = 0; this.lampTo = 1;
    if (this.faced >= 1) {      // it has seen enough: out of the way, against the wall, over its card
      const Tx = 38.7, Tz = 15.62, d = Math.hypot(Tx - this.pos.x, Tz - this.pos.z); this.bow = damp(this.bow, 0, 2, dt); bowed(B, this.bow); B.mirTo = 0; B.aim.roll = 0; this.hammer.visible = false;
      if (A.t < 5.2 && this.distance() < 2.2) { const e = p.eye, w = Math.atan2(this.pos.x - e.x, this.pos.z - e.z), k = ss(0.5, 1.6, A.t) * (1 - ss(4.4, 5.2, A.t)); this.bow = damp(this.bow, 0.4, 3, dt); this.bring(V(e.x + Math.sin(w) * 1.05, e.y + 0.55, e.z + Math.cos(w) * 1.05), dt, 2); this.turnTo(this.toPlayer(), dt, 1.5); this.look(e.x, e.y, e.z, 3); this.write(A.t, dt, { y: e.y - 0.06 * k + 0.2 * (1 - k), f: Math.max(0.5, this.distance() - 0.52), show: k }); this.lampTo = 0.45; this.picture(dt, 0, 0); return; } if (d > 0.05) { const s = Math.min(d, 0.8 * dt); this.pos.x += (Tx - this.pos.x) / d * s; this.pos.z += (Tz - this.pos.z) / d * s; } this.turnTo(-PI / 2, dt, 1); this.write(A.t, dt, { y: 1.3, f: 0.55 }); this.gaze(0.1, 0.8, 1.5); this.lampTo = lerp(0.45, 0.25, ss(5, 8, A.t)); this.picture(dt, 0, 0); return; }
    // near enough, down, and still: then it begins. Whoever flinches makes it wait
    const sat = near < 1.15 && down, still = sat && p.moving < 0.12 && turn < 1.6; this.stillT = still ? this.stillT + dt : 0; if (sat && !still && this.wasStill && this.E > 0) { this.nerve += 0.12; this.snd('doctor_hm', { pos: this.L, gain: 0.8, rate: 0.85 }); } this.wasStill = still;
    if (x > STOOL.x + 0.95 && !sat) this.nerve += dt * 1.1; else if (x > 32.8 && !sat) this.nerve += dt / 16; else if (still) this.nerve = Math.max(0, this.nerve - dt * 0.2); else if (x < 31) this.nerve = Math.max(0, this.nerve - dt * 0.1); if (this.nerve >= 1) return this.catch();
    if (this.stillT > 0.5) {
      this.E = Math.min(15, this.E + dt); const e = this.E, eye = p.eye, D = e < 3.6 ? 0.95 : e < 7 ? 1.15 : e < 11.6 ? lerp(1.0, 0.46, ss(7, 8.6, e)) : 1.0, w = Math.atan2(this.pos.x - eye.x, this.pos.z - eye.z), at = V(eye.x + Math.sin(w) * D, eye.y + (e < 7 ? 0.5 : e < 11.6 ? lerp(0.45, 0.08, ss(7, 8.6, e)) : 0.75), eye.z + Math.cos(w) * D); if (at.x < eye.x + 0.3) at.x = eye.x + 0.3; this.bring(at, dt, 2.4); this.turnTo(this.toPlayer(), dt, 1.5); this.look(eye.x, eye.y, eye.z, 4); const wd = (x, y, z) => { const s = Math.sin(w), c = Math.cos(w); return V(eye.x + s * z + c * x, eye.y + y, eye.z + c * z - s * x); }, wn = (x, y, z) => V(Math.sin(w) * z + Math.cos(w) * x, y, Math.cos(w) * z - Math.sin(w) * x);
      const said = n => { if (this.said[n]) return false; return (this.said[n] = 1); }; B.mirTo = e > 7 && e < 11.8 ? 1 : 0; this.hammer.visible = e > 3.7 && e < 7; if (e < 11.6) this.clip.visible = false;
      if (e < 3.6) { if (said('tape')) this.snd('doctor_tape', { pos: this.L, gain: 1 }); const k = ss(0.2, 1.4, e); for (const [s, m] of [['L', -1], ['R', 1]]) B.reach(s, k, { at: wd(m * lerp(0.5, 0.30, k), lerp(-0.2, 0.0 + (s === 'L' ? 0.1 : -0.12) * Math.sin(e * 1.1), k), 0.30), d: wn(-m * 0.15, 0.25, -1), p: wn(-m, 0, -0.2), curl: [0.12, 0.2, 0.35, 0.5, 0.15], rate: 5 }); }
      else if (e < 7) { B.reach('L', 0.6, { at: wd(-0.3, -0.45, 0.5), d: wn(0, 0, -1), p: wn(0.3, 1, 0), curl: HANG, rate: 3 }); let h = 0; for (const [i, a] of [[0, 4.9], [1, 5.9]]) { const u = e - a; if (u > -0.35 && u < 0.25) h = u < 0 ? ss(-0.35, -0.1, u) * (1 - ss(-0.1, 0, u)) * -1 + ss(-0.1, 0, u) : 1 - ss(0, 0.25, u); if (u > 0 && said('tap' + i)) { this.snd('doctor_tap', { pos: V(p.pos.x, 0.4, p.pos.z), gain: 1 }); p.kick(calm ? 0.004 : 0.012, 0, 0.004); } } B.reach('R', 1, { at: wd(0.14, -0.22 - 0.12 * h, 0.55), d: wn(-0.15, -0.2 - 0.5 * h, -1), p: wn(-0.9, -0.3, 0), curl: [0.95, 1.1, 1.2, 1.2, 0.7], rate: 10 }); this.holdHammer(); }
      else if (e < 11.6) { if (said('mir')) this.snd('doctor_mirror', { pos: this.L, gain: 1 }); if (e > 9.4 && said('hm')) this.snd('doctor_hm', { pos: this.L, gain: 1 }); const k = ss(8.2, 9, e) * (1 - ss(11, 11.6, e)); white = (calm ? 0.05 : 0.13) * k; this.lampTo = lerp(1, 0.16, k); breath = 0.35 * k; B.aim.roll = 0.12 * Math.sin((e - 8) * 1.2) * k; B.u.uPupil.value = lerp(0.7, 0.22, k); B.reach('L', k, { at: wd(-0.20, -0.17, 0.22), d: wn(0.35, 0.75, -0.5), p: wn(0.6, 0.1, -0.8), curl: [0.25, 0.3, 0.4, 0.5, 0.2], rate: 4 }); B.reach('R', 0, { rate: 3 }); }
      else { B.aim.roll = 0; this.write(e, dt, { y: 1.25, f: 0.6 }); }
      this.faced = clamp(this.E / 15); if (this.faced >= 1) { this.faced = 1; A.t = 0; this.bow = Math.max(this.bow, 0.3); this.snd('doctor_bell', { pos: V(this.cartAt.x, 0.85, this.cartAt.z), gain: 0.7 }); B.hang(); }
    } else {      // it stands and waits, and shows you where to sit
      this.E = Math.max(0, this.E - dt * (sat ? 0.35 : 0.9)); this.faced = clamp(this.E / 15); this.hammer.visible = this.clip.visible = false; B.mirTo = 0; B.aim.roll = 0; this.bow = damp(this.bow, near < 3 ? 0.12 : 0, 1.6, dt); bowed(B, this.bow); const hx = 37.75, d = Math.hypot(hx - this.pos.x, 16.12 - this.pos.z); if (d > 0.04) { const s = Math.min(d, 0.6 * dt); this.pos.x += (hx - this.pos.x) / d * s; this.pos.z += (16.12 - this.pos.z) / d * s; } this.turnTo(-PI / 2, dt, 1);
      const ask = near < 5.5; if (ask && !this.said.bell) { this.said.bell = 1; this.snd('doctor_bell', { pos: V(this.cartAt.x, 0.85, this.cartAt.z), gain: 1 }); } if (x > 30 && Math.sin(this.age * 0.75) > 0.25 && !sat) this.look(p.eye.x, p.eye.y - 0.1, p.eye.z, 1.8); else this.look(STOOL.x, 0.45, STOOL.z, 1.8); B.hang(2); if (ask) B.reach('R', 1, { at: V(this.pos.x - 0.62, 1.02, this.pos.z - 0.22), d: V(-1, -0.55, 0.05), p: V(-0.3, 1, 0), curl: [0.12, 0.16, 0.22, 0.3, 0.1], rate: 2, spread: 0.7 });
    }
    this.picture(dt, 0.25 + 0.4 * this.nerve, 0.35 + 0.5 * this.nerve, white, breath);
  }
  holdHammer() { const B = this.body, q = this.hammer, s = B.q.handR; if (!s) return; this.group.updateMatrixWorld(); B.at('handR', _g.set(S.along.x * -0.09, S.along.y * 0.09, S.along.z * 0.09), q.position); const w = (x, y, z) => V(x, y, z).applyQuaternion(s).applyAxisAngle(Y, this.yaw), a = w(-S.along.x, S.along.y, S.along.z), n = w(-S.palm.x, S.palm.y, S.palm.z), u = V().crossVectors(a, n).normalize(); if (u.y < 0) u.negate(); q.position.addScaledVector(n, 0.025); q.quaternion.setFromRotationMatrix(_m.makeBasis(V().crossVectors(u, a).normalize(), u, a)); }

  // ---------- picture and sound ----------
  dim() { const G = this.G; if (!G) return; Object.assign(G.fx, { dread: 0, breath: 0, white: 0, shake: 0 }); for (const n of ['heart', 'o_fear']) G.audio.set(n, 0); this.fx0 = false; }
  picture(dt, dread, fear, white = 0, breath = 0) { const { fx, audio: a } = this.G; this.fx0 = true; this.pd = damp(this.pd || 0, dread, 3, dt); fx.dread = this.pd; fx.white = damp(fx.white, white, 6, dt); fx.breath = damp(fx.breath, breath, 4, dt); a.set('o_fear', fear); a.set('heart', this.pd * 1.1); }
  hush() { for (const n of ['wv', 'bv']) { this[n]?.stop(0.2); this[n] = null; } if (this.far) this.far = null; }
  footfall(f, sp) { if (this.unseen) return; const k = this.act.kind; if (['look', 'bend', 'listen', 'back'].includes(k)) return; this.snd('doctor_step', { pos: V(f.b.x, 0.05, f.b.z), gain: k === 'called' ? 0.95 : 0.35 + 0.15 * clamp(sp || 0), rate: rnd(0.94, 1.06) }); }
  noises(dt) {
    const a = this.G.audio; let g = 0, x = this.cartAt.x, z = this.cartAt.z; if (this.far) { const F = this.far; F.t += dt; const k = F.t / F.d; if (k > 1) this.far = null; else { x = lerp(F.a.x, F.b.x, k); z = lerp(F.a.z, F.b.z, k); g = 0.8 * Math.sin(k * PI); } } else if (!this.unseen && this.on && !this.facing) g = clamp(this.speed / 0.6) * 0.95; this.loud = damp(this.loud, g, g < this.loud ? 14 : 4, dt); const v = this._w ||= V(); v.set(x, 0.1, z);
    if (this.loud > 0.03) { this.wv ||= a.voice?.('doctor_wheel', v, { gain: 0 }); this.wv?.move?.(v); this.wv?.gain?.(this.loud); } else if (this.wv) { this.wv.stop?.(0.12); this.wv = null; }
    const b = !this.unseen && (this.distance() < 5 || this.state === 'grab') ? (this.facing || this.state === 'grab' ? 0.9 : 0.55) : 0; if (b) { this.bv ||= a.voice?.('doctor_breath', this.L, { gain: 0 }); this.bv?.move?.(this.L); this.bv?.gain?.(b); } else if (this.bv) { this.bv.stop?.(0.4); this.bv = null; }
  }
  // the hard round light, and what it does to cloth
  shine(dt) {
    const G = this.G, B = this.body, u = this.ward.u; this.group.updateMatrixWorld?.(); B.light(this.L); const y = this.yaw + B.head.yaw, h = B.head.pitch; this.D.set(Math.sin(y) * Math.cos(h), -Math.sin(h), Math.cos(y) * Math.cos(h)); this.lampK = damp(this.lampK, this.lampTo, 6, dt); const free = G.beams.list.some(b => b.owner === 'doctor') || !this.guest && !this.cam || G.beams.list.every(b => !b.owner), b = !this.unseen && free ? G.beams.claim('doctor') : null;
    B.u.uLamp.value = this.lampK * (b ? 1 : 0.35); if (b) { b.aim(this.L, _g.copy(this.L).addScaledVector(this.D, 6), { angle: REACH, color: 0xfff0d2, power: 46, distance: 22, decay: 1.35, penumbra: 0.10 }); b.goal = this.lampK; b.level = this.lampK; b.rate = 20; } u.uP.value.copy(this.L); u.uD.value.copy(this.D); u.uCos.value = Math.cos(REACH); u.uK.value = b ? 46 * this.lampK * 0.55 : 0;
  }
  update(dt, t, G) {
    super.update(dt, t, G); if (!this.active && !this.cam) return; dt = Math.min(dt, 0.1); const B = this.body;
    if (this.redraw && this.age > this.redraw[0]) { const c = this.redraw[1]; if (c.to === 0.2) { c.to = 1; c.drawn = true; } this.redraw = null; }
    if (this.state === 'grab') this.grab(dt); else if (this.facing) this.faceStep(dt); else this.mind(dt, t);
    if (!this.guest && !this.cam && !this.facing && this.state !== 'grab') { const on = this.state === 'hunt' || this.seen_ > 0.02; if (on) { const n = !this.unseen ? ss(11, 3, this.distance()) : 0, s = this.seen_, c = this.act.kind === 'called' ? 1 : 0; this.picture(dt, Math.max(0.08, 0.42 * s, 0.55 * c), Math.max(0.12, 0.45 * n, 0.8 * s * (0.5 + 0.5 * c)), 0.16 * this.inDisc * (G.settings.calm ? 0.4 : 1) * (this.vd < 9 ? 1 : 0.4), 0.3 * c); } else if (this.fx0) { this.inDisc = 0; this.dim(); } }
    if (!this.unseen) {
      this.place(); B.update(dt, this.pos, this.yaw); this.shine(dt); this.head.copy(this.L); const C = this.cartAt, c = Math.cos(this.yaw), s = Math.sin(this.yaw); { const r = this.cart, x = C.x - this.pos.x, z = C.z - this.pos.z; r.position.set(c * x - s * z, 0, s * x + c * z); r.rotation.y = C.yaw - this.yaw; if (this.on) { const j = clamp(this.speed); r.position.y = 0.0012 * j * Math.sin(this.age * 41); r.rotation.z = 0.0022 * j * Math.sin(this.age * 23); } this.wheel.rotation.set(0, 0.5 * Math.sin(this.age * 13) * clamp(this.speed * 2) * (this.on ? 1 : 0), 0); }
      for (const o of [this.clip, this.hammer]) if (o.visible) { o.updateMatrix(); this.toLocal(o); } if (this.stool.visible) { const x = STOOL.x - this.pos.x, z = STOOL.z - this.pos.z; this.stool.position.set(c * x - s * z, 0, s * x + c * z); this.stool.rotation.y = -this.yaw; }
    }
    this.noises(dt); const w = this.who, p = G.player.pos; w[0].x = p.x; w[0].z = p.z; w[1].x = this.unseen ? undefined : this.pos.x; w[1].z = this.pos.z; this.ward.update(dt, t, w, this.sees_, (n, o) => this.snd(n, o));
  }
  // things in its hands are set in world metres; they hang in the group, which has been moved
  toLocal(o) { const g = this.group; g.updateMatrixWorld(); o.position.applyMatrix4(_m.copy(g.matrixWorld).invert()); o.quaternion.premultiply(_q.copy(g.quaternion).invert()); }
}
