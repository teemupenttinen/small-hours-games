// The dark. It is only where there is no light, and it is patient: it stands exactly where the light ends and waits for the lamp to go out.
// What it is made of gives way where light falls on it, so nobody ever sees it whole: a paler shape in the black, wet edges, long fingers round a door frame, and the staff card it still wears, swinging too high up.
//
// How it plays. `m` (0..1, never shown) is how near it has come. It rises while the player stands in the dark and sinks in the light; at 1 it has them. Every step of m can be seen and heard before that (picture()).
// Light is anything that shines: panels, a desk lamp, a machine, a screen. From stage 1 on the lamps belong to this file (isles): each lasts only so long with somebody under it, and before it dies another is lit within reach (ensure()).
// For the story: m, isles (what shines), lit (the player stands in light), blackout (secs, all lamps off and on again).
import * as THREE from 'three';
import * as P from '../plan.js';
import { Fear } from './base.js';
import { mergeGeometries } from '../../../vendor/addons/BufferGeometryUtils.js';

const { clamp, lerp, ss, H } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)), rnd = (a = 0, b = 1) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), pick = a => a[Math.floor(Math.random() * a.length)], X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
export const INFO = { id: 'dark', label: 'the dark', rule: 'Stay where there is light.', face: 'Switch your torch off, and walk.',
  stage1: 'The lamps are going out behind you.', stage2: 'It stands where the light ends.', stage3: 'No lamp lasts now. Know where the next one is.',
  caught: { head: 'Lights out', text: ['It had been standing beside every lamp you passed. You took it for the dark between them.', 'You counted the lamps. You did not count what stood between them.', 'Somebody put the light out for you. They thought you had finished.'] },
  faced: 'You walked the whole way without a light. It walked with you, one hand on your shoulder, as you would with somebody who has never been there before.' };

// ---------- the body (sculpted by tools/office/dark-body.mjs) ----------
let S = null;
function unpack(buf) {
  if (S) return S; const n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), get = (T, [at, len]) => new T(buf, 4 + n + at, len), part = q => {
    const a = get(Uint16Array, q.pos), b = get(Int8Array, q.nor), k = a.length / 3, pos = new Float32Array(k * 3), nor = new Float32Array(k * 3), ao = new Float32Array(k); for (let i = 0; i < k; i++) { for (let c = 0; c < 3; c++) { pos[i * 3 + c] = meta.lo[c] + a[i * 3 + c] / 65535 * meta.R; nor[i * 3 + c] = b[i * 4 + c] / 127; } ao[i] = b[i * 4 + 3] / 127; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aRest', new THREE.BufferAttribute(pos.slice(), 3)); g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1)); g.setAttribute('aSkin', new THREE.BufferAttribute(bare(pos), 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(get(Uint8Array, q.si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(get(Uint8Array, q.sw), 4, true)); g.setIndex(new THREE.BufferAttribute(get(Uint16Array, q.idx), 1)); return g; };
  const at0 = n => meta.bones.find(b => b[0] === n)[2], el = at0('farmL'), wr = at0('handL'), bare = q => { const o = new Float32Array(q.length / 3), d = wr.map((v, i) => v - el[i]), l2 = d.reduce((a, v) => a + v * v, 0); for (let i = 0; i < o.length; i++) { const x = Math.abs(q[i * 3]), y = q[i * 3 + 1], z = q[i * 3 + 2], t = ((x - el[0]) * d[0] + (y - el[1]) * d[1] + (z - el[2]) * d[2]) / l2; o[i] = y > 1.99 || y < 0.215 || x > 0.3 && t > 0.6 ? 1 : 0; } return o; };      // where the suit ends
  const names = meta.bones.map(b => b[0]), par = {}, rest = {}, end = {}; for (const [m, p, at, e] of meta.bones) { par[m] = p; rest[m] = V(...at); end[m] = V(...e); }
  return (S = { names, par, rest, end, near: part(meta.parts.near), far: part(meta.parts.far), palm: V(...meta.palm), thumb: V(...meta.thumb), along: V(...meta.along) });
}
const NOISE = `
  float dH( vec3 p ) { p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
  float dN( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
    return mix( mix( mix( dH( i ), dH( i + vec3( 1, 0, 0 ) ), f.x ), mix( dH( i + vec3( 0, 1, 0 ) ), dH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( dH( i + vec3( 0, 0, 1 ) ), dH( i + vec3( 1, 0, 1 ) ), f.x ), mix( dH( i + vec3( 0, 1, 1 ) ), dH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`;
// Wet and black. uPale: how much of it can be made out where nothing shines. uGive: how far it gives way where light falls. uFade: gone altogether (1). It goes the way soot comes off a wall, in flakes from the edges in.
function wraith(o = {}, crowd = false) {
  const m = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.36, metalness: 0, envMapIntensity: 0.35, ...o }), u = m.userData.u = { uPale: { value: 0 }, uGive: { value: 1 }, uFade: { value: 0 }, uT: { value: 0 }, uWho: { value: V() }, uTurn: { value: 0 }, uSkin: { value: 0 }, uLit: { value: 1 }, uKey: { value: new THREE.Vector4() } }; m.userData.sways = true; const thing = !o.map;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n varying vec3 vRest; varying float vAo, vSk; ${thing ? 'attribute vec3 aRest; attribute float aAo, aSkin;' : ''} ${crowd ? 'attribute float aHead; uniform vec3 uWho; uniform float uTurn; varying float vFar;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vRest = ${thing ? 'aRest' : 'position'}; vAo = ${thing ? 'aAo' : '1.'}; vSk = ${thing ? 'aSkin' : '0.'}; ${crowd ? 'transformed = dTurn( transformed ); vFar = distance( ( modelMatrix * instanceMatrix * vec4( 0., 1., 0., 1. ) ).xz, uWho.xz );' : ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n ${crowd ? 'objectNormal = dTurn( objectNormal + vec3( 0., 0., 0. ) ) - dTurn( vec3( 0. ) );' : ''}`);
    if (crowd) s.vertexShader = s.vertexShader.replace('void main() {', `// each turns its head after whoever goes by
      vec3 dTurn( vec3 p ) { vec3 q = ( inverse( mat3( instanceMatrix ) ) * ( uWho - instanceMatrix[ 3 ].xyz ) ); float a = clamp( atan( q.x, q.z ), -1.25, 1.25 ) * uTurn * aHead, c = cos( a ), s = sin( a ); return vec3( c * p.x + s * p.z, p.y, -s * p.x + c * p.z ); }\n void main() {`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vRest; varying float vAo, vSk; uniform float uPale, uGive, uFade, uT, uSkin, uLit; uniform vec4 uKey; ${crowd ? 'varying float vFar;' : ''}${NOISE}\n float dW = 0.;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n ${thing ? `dW = smoothstep( .42, .72, .7 * dN( vRest * vec3( 9., 4., 9. ) ) + .3 * dN( vRest * 38. ) ); roughnessFactor = mix( mix( .80, .42, dW ), mix( .66, .40, dW ), vSk ); diffuseColor.rgb *= ( .55 + .9 * dN( vRest * 60. ) ) * mix( mix( 1.5, .55, dW ), 1.25, vSk ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.25, 1.02, .9 ), vSk );
        if ( uSkin > 0. ) { // near a lamp: skin that has been wet for years. Blotches, veins, dirt in the folds; the cloth stays black
          vec3 q = vRest; float bl = .6 * dN( q * 17. ) + .4 * dN( q * 41. + 3. ), ve = 1. - smoothstep( 0., .075, abs( dN( q * 23. + 1.6 * vec3( dN( q * 9. ), dN( q * 9. + 4. ), dN( q * 9. + 8. ) ) ) - .5 ) ), we = smoothstep( .38, .66, dN( q * 31. + 2. ) );
          vec3 sk = mix( vec3( .125, .112, .094 ), vec3( .040, .034, .038 ), smoothstep( .36, .66, bl ) ); sk = mix( sk, vec3( .022, .028, .040 ), ve * .75 ); sk *= mix( .12, 1., smoothstep( .30, .92, vAo ) ) * ( .7 + .6 * dN( q * 310. ) ); sk = mix( sk, sk * vec3( .35, .30, .26 ), smoothstep( .55, .75, dN( q * vec3( 60., 25., 60. ) ) ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( .009, .009, .011 ) * ( .5 + dN( q * 90. ) ), sk * uLit, vSk ), uSkin ); roughnessFactor = mix( roughnessFactor, mix( .62, mix( .62, .20, we ), vSk ), uSkin ); }` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n ${thing ? `{ float px = length( fwidth( vRest ) ), k = smoothstep( .006, .0008, px ); vec3 q = vRest * vec3( 150., 60., 150. ); normal = normalize( normal + k * mix( .5, .2, vSk ) * ( vec3( dN( q ), dN( q + 7. ), dN( q + 13. ) ) - .5 ) + .16 * ( vec3( dN( q * .22 ), dN( q * .22 + 5. ), dN( q * .22 + 9. ) ) - .5 ) );
        if ( uSkin > 0. ) { vec3 r = vRest; float a = 1. - abs( 2. * dN( r * vec3( 95., 60., 95. ) ) - 1. ), h = ( .0011 * a * a + .0007 * dN( r * 330. ) + .0022 * dN( r * 34. ) ) * mix( .5, 1., vSk ) * uSkin; vec3 sx = dFdx( vViewPosition ), sy = dFdy( vViewPosition ), R1 = cross( sy, normal ), R2 = cross( normal, sx ); float dt = dot( sx, R1 ); normal = normalize( abs( dt ) * normal - sign( dt ) * ( dFdx( h ) * R1 + dFdy( h ) * R2 ) ); } }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n { float rim = 1. - saturate( abs( dot( normal, normalize( vViewPosition ) ) ) ); totalEmissiveRadiance += uPale * vec3( .82, .96, 1.12 ) * ${thing ? '( .20 + .55 * saturate( normal.y * .6 + .4 ) + 1.5 * rim * rim ) * vAo * vAo' : '1.6 * diffuseColor.rgb'}${crowd ? ' * smoothstep( 8.5, 2.5, vFar )' : ''};
        if ( uKey.w > 0. ) { // a glimmer just beside the lens (camera space): it finds wet skin and nothing else. No wall ever shows by it
          vec3 kl = uKey.xyz + vViewPosition; float kd = length( kl ); kl /= kd; vec3 ke = normalize( vViewPosition ); float nl = saturate( dot( normal, kl ) ), sp = pow( saturate( dot( normal, normalize( kl + ke ) ) ), 70. );
          totalEmissiveRadiance += uKey.w * vec3( 1., .88, .72 ) * ( diffuseColor.rgb * nl + ( .03 + .30 * pow( 1. - saturate( dot( normal, ke ) ), 3. ) ) * sp * smoothstep( 0., .2, nl ) ) * vAo * vAo / ( .02 + kd * kd ); } }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { reflectedLight.directDiffuse *= vAo; reflectedLight.indirectDiffuse *= vAo; reflectedLight.directSpecular *= vAo * vAo; reflectedLight.indirectSpecular *= vAo * vAo;
          float e = dot( reflectedLight.directDiffuse + .6 * reflectedLight.indirectDiffuse, vec3( .3333 ) ) / max( dot( diffuseColor.rgb, vec3( .3333 ) ), 1e-4 ), g = max( uGive * smoothstep( .03, .26, e ), uFade );
          float n = .62 * dN( vRest * vec3( 21., 13., 21. ) + vec3( 0., uT * .5, 0. ) ) + .28 * dN( vRest * 63. ) + .1 * fract( 52.9829 * fract( dot( gl_FragCoord.xy, vec2( .06711, .00584 ) ) ) ); if ( g > .001 && g * 1.06 > n ) discard;
          float burn = smoothstep( .16, 0., n - g * 1.06 ) * step( .001, g ); reflectedLight.directSpecular *= 1. - burn; reflectedLight.directDiffuse *= 1. - .8 * burn; }`);
  };
  m.customProgramCacheKey = () => 'dark2' + (thing ? 1 : 0) + (crowd ? 1 : 0); return m;
}

const FING = ['i', 'm', 'r', 'p', 't'], _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _m = new THREE.Matrix4(), _q = Q(), _q2 = Q(), _eu = new THREE.Euler(0, 0, 0, 'YXZ');
const basis = (d, p, out = Q()) => { _c.copy(d).normalize(); _d.copy(p).addScaledVector(_c, -p.dot(_c)).normalize(); _e.crossVectors(_c, _d); return out.setFromRotationMatrix(_m.makeBasis(_c, _d, _e)); };
// The skeleton is worked out in its own space each frame: trunk by a handful of angles, arms and legs by where hands and feet are wanted.
class Body {
  constructor(assets) {
    unpack(assets.office.dark); const b = this.b = {}, list = []; this.group = new THREE.Group(); this.p = {}; this.q = {}; this.off = {};
    for (const n of S.names) { const o = b[n] = new THREE.Bone(), r = S.par[n]; this.off[n] = r ? S.rest[n].clone().sub(S.rest[r]) : S.rest[n].clone(); o.position.copy(this.off[n]); if (r) b[r].add(o); list.push(o); this.p[n] = S.rest[n].clone(); this.q[n] = Q(); }
    this.mat = wraith(); const m = this.mesh = new THREE.SkinnedMesh(S.near, this.mat); m.add(b.hips); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(list)); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; this.group.add(m);
    this.fix = {}; for (const s of ['L', 'R']) { const f = v => (s === 'L' ? v.clone() : V(-v.x, v.y, v.z)), dir = (n, to) => S.rest[to].clone().sub(S.rest[n]), inv = (d, p) => basis(d, p).invert(); const A = f(S.along), N = f(S.palm); this.fix['uarm' + s] = inv(dir('uarm' + s, 'farm' + s), V(0, 0, -1)); this.fix['farm' + s] = inv(dir('farm' + s, 'hand' + s), V(0, 0, -1)); this.fix['thigh' + s] = inv(dir('thigh' + s, 'shin' + s), Z); this.fix['shin' + s] = inv(dir('shin' + s, 'foot' + s), Z); this.fix['hand' + s] = inv(A, N); this.fix['axis' + s] = V().crossVectors(A, N).normalize(); this.fix['taxis' + s] = V().crossVectors(S.end['t3' + s].clone().sub(S.rest['t1' + s]).normalize(), N).normalize(); this.fix['palm' + s] = N; }
    this.len = { ua: S.rest.uarmL.distanceTo(S.rest.farmL), fa: S.rest.farmL.distanceTo(S.rest.handL), th: S.rest.thighL.distanceTo(S.rest.shinL), sh: S.rest.shinL.distanceTo(S.rest.footL) };
    // what the trunk is doing (c) and should be doing (w): drop of the hips, lean, side lean, twist, neck and head
    this.w = { drop: 0, lean: 0.10, side: 0, tw: 0, nk: 0.12, hd: 0.16, hy: 0, hr: 0, sway: 1 }; this.c = { ...this.w }; this.rate = 3;
    const arm = () => ({ k: 0, want: 0, rate: 4, at: V(), d: V(0, -1, 0), p: V(1, 0, 0), curl: [0.25, 0.3, 0.36, 0.42, 0.2], to: [0.25, 0.3, 0.36, 0.42, 0.2], fr: 6, spread: 0, out: 1 }); this.arm = { L: arm(), R: arm() };
    this.foot = { L: { x: 0, y: 0, z: 0, k: 1, a: V(), b: V(), t: 0.4 }, R: { x: 0, y: 0, z: 0, k: 1, a: V(), b: V(), t: 0.4 } }; this.last = { x: 0, z: 0, vx: 0, vz: 0 }; this.seed = Math.random() * 50; this.t = 0; this.swing = { x: 0, z: 0, vx: 0, vz: 0 };
    this.card();
  }
  // a staff card on a ribbon round its neck. The ribbon hangs plumb whatever the back does
  card() {
    const t = new THREE.CanvasTexture(cardPicture()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = this.cmat = wraith({ color: 0xffffff, map: t, roughness: 0.22, side: THREE.DoubleSide }), G = this.pend = new THREE.Group(), face = new THREE.BoxGeometry(0.058, 0.091, 0.0016); { const uv = face.attributes.uv; for (let i = 0; i < uv.count; i++) if (i < 16) uv.setXY(i, 0.5, 0.02); } face.translate(0, -0.312, 0);
    const strip = s => { const q = new THREE.PlaneGeometry(0.013, 0.265, 1, 1), p = q.attributes.position, uv = q.attributes.uv; for (let i = 0; i < 4; i++) { const top = p.getY(i) > 0; p.setXYZ(i, p.getX(i) + (top ? s * 0.052 : s * 0.003), top ? 0.02 : -0.258, top ? -0.02 : 0); uv.setXY(i, 0.04, 0.93); } return q; };
    const geo = this.cgeo = mergeGeometries([face, strip(1), strip(-1)]); this.badge = new THREE.Mesh(geo, m); this.badge.frustumCulled = false; G.add(this.badge); G.position.set(0, 1.93, 0.085).sub(S.rest.chest); this.b.chest.add(G);
  }
  // it is somewhere else now: feet under the body, nothing swinging
  land(x, z, yaw) { this.last.x = x; this.last.z = z; this.last.vx = this.last.vz = 0; for (const s of ['L', 'R']) { const f = this.foot[s], h = this.home(s, x, z, yaw, _a); f.x = h.x; f.z = h.z; f.y = 0; f.k = 1; } Object.assign(this.c, this.w); for (const s of ['L', 'R']) { this.arm[s].k = this.arm[s].want; this.arm[s].curl = [...this.arm[s].to]; } this.swing.vx = rnd(-1, 1); }
  home(s, x, z, yaw, out) { const k = s === 'L' ? 0.115 : -0.115, f = s === 'L' ? 0.05 : -0.03, c = Math.cos(yaw), n = Math.sin(yaw); return out.set(x + c * k + n * f, 0, z - n * k + c * f); }
  reach(s, want, { at, d, p, curl, rate = 4, fr = 6, spread = 0, out = 1, fwd = -1 } = {}) { const a = this.arm[s]; a.want = want; a.rate = rate; a.fr = fr; if (at) a.at.copy(at); if (d) a.d.copy(d); if (p) a.p.copy(p); if (curl) a.to = curl; a.spread = spread; a.out = out; a.fwd = fwd; return a; }
  hang() { for (const s of ['L', 'R']) this.reach(s, 0, { curl: [0.25, 0.3, 0.36, 0.42, 0.2] }); }
  _limb(up, lo, end, target, a, b, pole) { const s = this.p[up], d = _a.copy(target).sub(s), L = clamp(d.length(), Math.abs(a - b) + 0.05, (a + b) * 0.997); d.normalize(); const al = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - al * al)), pp = _b.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), e = this.p[lo].copy(s).addScaledVector(d, al).addScaledVector(pp, h), w = this.p[end].copy(s).addScaledVector(d, L); const P0 = V().copy(pp); basis(V().copy(e).sub(s), P0, this.q[up]).multiply(this.fix[up]); basis(V().copy(w).sub(e), P0, this.q[lo]).multiply(this.fix[lo]); }
  update(dt, pos, yaw) {
    const { c, w, p, q } = this, T = this.t += dt, R = this.rate; for (const k in c) c[k] = damp(c[k], w[k], k[0] === 'h' ? R * 1.4 : R, dt); const br = Math.sin(T * 0.9 + this.seed) * c.sway, sl = Math.sin(T * 0.37 + this.seed * 2) * c.sway;
    const L = this.last, vx = (pos.x - L.x) / Math.max(dt, 1e-3), vz = (pos.z - L.z) / Math.max(dt, 1e-3), ax = clamp((vx - L.vx) / Math.max(dt, 1e-3), -30, 30), az = clamp((vz - L.vz) / Math.max(dt, 1e-3), -30, 30); Object.assign(L, { x: pos.x, z: pos.z, vx, vz }); const sp = Math.hypot(vx, vz);
    // trunk
    const E = (n, x, y, z) => { const o = S.par[n]; _q.setFromEuler(_eu.set(x, y, z, 'YXZ')); if (o) { q[n].copy(q[o]).multiply(_q); p[n].copy(this.off[n]).applyQuaternion(q[o]).add(p[o]); } else { q[n].copy(_q); } };
    p.hips.set(c.side * -0.06 + sl * 0.008, S.rest.hips.y - c.drop - 0.012 * clamp(sp), -0.16 * Math.sin(c.lean) - 0.18 * c.drop); E('hips', c.lean * 0.45 + c.drop * 0.25, 0, -c.side * 0.25); E('spine', c.lean * 0.3 + 0.008 * br, c.tw * 0.35, -c.side * 0.4); E('chest', c.lean * 0.25 + 0.012 * br, c.tw * 0.65, -c.side * 0.35 + sl * 0.008); E('neck', c.nk + 0.006 * br, c.hy * 0.4, c.hr * 0.4); E('head', c.hd, c.hy * 0.6, c.hr * 0.6);
    // legs: a foot stays where it stands until the body has gone too far for it
    const cy = Math.cos(yaw), sy = Math.sin(yaw), loc = (v, o) => { const x = v.x - pos.x, z = v.z - pos.z; return o.set(cy * x - sy * z, v.y - pos.y, sy * x + cy * z); }, dir = (v, o) => o.set(cy * v.x - sy * v.z, v.y, sy * v.x + cy * v.z), F = this.foot;
    for (const [s, o] of [['L', 'R'], ['R', 'L']]) { const f = F[s], h = this.home(s, pos.x, pos.z, yaw, _c); if (f.k < 1) { f.k = Math.min(1, f.k + dt / f.t); const e = f.k * f.k * (3 - 2 * f.k); f.b.set(h.x + vx * f.t * 0.45, 0, h.z + vz * f.t * 0.45); f.x = lerp(f.a.x, f.b.x, e); f.z = lerp(f.a.z, f.b.z, e); f.y = Math.sin(f.k * Math.PI) * (0.05 + 0.05 * clamp(sp)); } else { f.y = 0; const d = Math.hypot(f.x - h.x, f.z - h.z); if (d > 1.4) { f.x = h.x; f.z = h.z; } else if (d > (sp > 0.2 ? 0.24 : 0.13) && F[o].k >= (sp > 2 ? 0.5 : 1)) { f.k = 0; f.a.set(f.x, 0, f.z); f.t = sp > 2 ? 0.24 : sp > 0.2 ? 0.46 : 0.7; this.step?.(f); } }
      for (const n of ['thigh', 'shin', 'foot']) if (n === 'thigh') p[n + s].copy(this.off[n + s]).applyQuaternion(q.hips).add(p.hips); const t = loc(f, V()); t.y += S.rest.footL.y + 0.02 * (f.k < 1 ? 1 : 0); this._limb('thigh' + s, 'shin' + s, 'foot' + s, t, this.len.th, this.len.sh, V((s === 'L' ? 0.22 : -0.22), 0, 1)); q['foot' + s].setFromEuler(_eu.set(f.k < 1 ? 0.5 * Math.sin(f.k * Math.PI) : 0, 0, 0)); }
    // arms and hands
    for (const s of ['L', 'R']) { const A = this.arm[s], m = s === 'L' ? 1 : -1, u = 'uarm' + s; A.k = damp(A.k, A.want, A.rate, dt); p[u].copy(this.off[u]).applyQuaternion(q.chest).add(p.chest);
      const at = V(p[u].x + m * 0.055 + sl * 0.01, p[u].y - 0.985 + 0.12 * c.drop, p[u].z + 0.10 + 0.03 * Math.sin(T * 0.6 + m) * c.sway + 0.16 * c.lean), d = V(m * 0.05, -1, 0.14 + 0.2 * c.lean), n = V(-m, 0, -0.25), k = ss(0, 1, A.k); if (k > 0.001) { at.lerp(loc(A.at, _c), k); d.normalize().lerp(dir(A.d, _c).normalize(), k); n.normalize().lerp(dir(A.p, _c).normalize(), k); }
      this._limb(u, 'farm' + s, 'hand' + s, at, this.len.ua, this.len.fa, V(m * (0.35 + 0.5 * k) * A.out, -0.35 * k, k > 0.5 ? A.fwd ?? -1 : -1)); const h = 'hand' + s; basis(d, V().copy(n), q[h]).multiply(this.fix[h]);
      FING.forEach((f, i) => { A.curl[i] = damp(A.curl[i], A.to[i], A.fr, dt); const g = A.curl[i] + 0.02 * Math.sin(T * (1.1 + i * 0.23) + i * 2 + m), ax = this.fix[(i === 4 ? 'taxis' : 'axis') + s], n1 = f + '1' + s, n2 = f + '2' + s, n3 = f + '3' + s; q[n1].copy(q[h]).multiply(_q.setFromAxisAngle(this.fix['palm' + s], m * A.spread * [0.16, 0.05, -0.07, -0.2, 0.3][i])).multiply(_q.setFromAxisAngle(ax, g * (i === 4 ? 0.5 : 1))); q[n2].copy(q[n1]).multiply(_q.setFromAxisAngle(ax, clamp(g * 0.8, -0.05, 1.5) * (A.flat ?? 1))); q[n3].copy(q[n2]).multiply(_q.setFromAxisAngle(ax, clamp(g * 0.5, -0.05, 1) * (A.flat ?? 1))); }); }
    for (const n of S.names) { const r = S.par[n]; if (r) this.b[n].quaternion.copy(q[r]).invert().multiply(q[n]); else { this.b[n].quaternion.copy(q[n]); this.b[n].position.copy(p[n]); } }
    // the card: a pendulum half a metre long
    const W = this.swing, n = Math.min(3, Math.ceil(dt / 0.02)), D = dt / n; for (let i = 0; i < n; i++) { W.vx += (-24 * W.x - (cy * ax - sy * az) * 1.1 - 0.9 * W.vx) * D; W.vz += (-24 * W.z - (sy * ax + cy * az) * 1.1 - 0.9 * W.vz) * D; W.x = clamp(W.x + W.vx * D, -0.8, 0.8); W.z += W.vz * D; const lo = 0.15 - c.lean; if (W.z < lo) { W.z = lo; W.vz = Math.max(0, W.vz) + 0.3 * Math.abs(Math.min(0, W.vz)); } W.z = Math.min(W.z, 0.9); } this.pend.quaternion.copy(q.chest).invert().multiply(_q.setFromEuler(_eu.set(-W.z, W.x * 0.8 + 0.12 * sl, W.x)));
  }
  look(o) { const a = this.mat.userData.u, b = this.cmat.userData.u; for (const k in o) { a[k].value = o[k]; b[k].value = k === 'uGive' ? o[k] * 0.6 : o[k]; } this.group.visible = a.uFade.value < 0.985; }
}

// Those who switched off the last light before you. One bent figure, baked once out of the same body, many times over.
function crowd(assets, body) {
  const g0 = S.far, P0 = g0.attributes.position.array, N0 = g0.attributes.normal.array, si = g0.attributes.skinIndex.array, sw = g0.attributes.skinWeight.array, n = P0.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), head = new Float32Array(n), K = body.mesh.skeleton, hi = S.names.indexOf('head'), ni = S.names.indexOf('neck');
  Object.assign(body.w, { drop: 0.02, lean: 0.16, side: 0.03, tw: 0.04, nk: 0.36, hd: 0.42, hy: 0, hr: 0.07 }); body.land(0, 0, 0); body.update(0.001, { x: 0, y: 0, z: 0 }, 0); body.group.updateMatrixWorld(true); const M = K.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, K.boneInverses[i]).multiply(body.mesh.bindMatrix)), v = V(), w = V(), a = V(), b = V();
  for (let i = 0; i < n; i++) { v.fromArray(P0, i * 3); w.fromArray(N0, i * 3); a.set(0, 0, 0); b.set(0, 0, 0); for (let k = 0; k < 4; k++) { const j = si[i * 4 + k], q = sw[i * 4 + k] / 255; if (!q) continue; a.addScaledVector(_c.copy(v).applyMatrix4(M[j]), q); b.addScaledVector(_c.copy(w).transformDirection(M[j]), q); if (j === hi) head[i] += q; else if (j === ni) head[i] += q * 0.4; } a.toArray(pos, i * 3); b.normalize().toArray(nor, i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aRest', g0.attributes.aRest); g.setAttribute('aAo', g0.attributes.aAo); g.setAttribute('aSkin', g0.attributes.aSkin); g.setAttribute('aHead', new THREE.BufferAttribute(head, 1)); g.setIndex(g0.index);
  const cg = body.cgeo.clone().applyMatrix4(body.pend.matrixWorld); cg.setAttribute('aHead', new THREE.BufferAttribute(new Float32Array(cg.attributes.position.count), 1)); const mat = wraith({}, true), cm = wraith({ color: 0xffffff, map: body.cmat.map, roughness: 0.22, side: THREE.DoubleSide }, true); cm.userData.u = mat.userData.u;
  const N = 9, G = new THREE.Group(), A = new THREE.InstancedMesh(g, mat, N), B = new THREE.InstancedMesh(cg, cm, N), m = new THREE.Matrix4();
  // every other one by the other wall, and the same again every PITCH: nothing in this corridor may tell how far you have come
  for (let i = 0; i < N; i++) { const far = i % 2; m.compose(V(27.2 + i * PITCH / 2, 0, far ? 16.71 : 15.49), Q().setFromAxisAngle(Y, (far ? Math.PI : 0) + (far ? 0.12 : -0.08)), V(1, far ? 0.975 : 1, 1)); A.setMatrixAt(i, m); B.setMatrixAt(i, m); }
  G.add(A, B); for (const q of [A, B]) { q.frustumCulled = false; q.castShadow = false; } G.visible = false; G.name = 'the others'; return { group: G, u: mat.userData.u };
}
function cardPicture() {
  if (CARD) return CARD; const c = CARD = document.createElement('canvas'); c.width = 160; c.height = 252; const g = c.getContext('2d'); g.fillStyle = '#c9ccc6'; g.fillRect(0, 0, 160, 252); g.fillStyle = '#39474f'; g.fillRect(0, 0, 160, 44); g.fillStyle = '#cfd4d0'; g.font = '600 21px Helvetica'; g.textAlign = 'center'; g.fillText('STAFF', 80, 30); g.fillStyle = '#0a0a0b'; g.fillRect(38, 60, 84, 104); g.fillStyle = '#6c706c'; g.fillRect(26, 182, 108, 5); g.fillRect(26, 196, 74, 4); for (let i = 0, x = 26; x < 134; i++) { const w = 1 + (i * 7 % 4); g.fillStyle = i % 2 ? '#c9ccc6' : '#1b1c1c'; g.fillRect(x, 212, w, 24); x += w; } g.globalAlpha = 0.16; for (let i = 0; i < 240; i++) { g.fillStyle = i % 3 ? '#1a1712' : '#fff'; g.fillRect(Math.random() * 160, Math.random() * 252, 1 + Math.random() * 14, 0.7); } return c;
}
const PITCH = 3.4;      // from lamp to lamp in the last corridor

// ---------- what it does to the building ----------
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }, noise = (x, y, wx = 1e6, wy = 1e6) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, p = f * f * (3 - 2 * f), q = g * g * (3 - 2 * g), m = (a, b) => ((a % b) + b) % b, h = (a, b) => hash(m(a, wx), m(b, wy)); return lerp(lerp(h(i, j), h(i + 1, j), p), lerp(h(i, j + 1), h(i + 1, j + 1), p), q); };
const tex = (w, h, d, wrapS = true) => { const t = new THREE.DataTexture(d, w, h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (wrapS) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
// a long evening shadow of somebody, into a field w x h: feet at the bottom
function person(g, x, y, s, long, arm) { g.save(); g.translate(x, y); g.scale(s, -s * long); g.beginPath(); g.ellipse(0, 1.62, 0.085, 0.1, 0, 0, 7); g.fill(); g.lineCap = 'round'; g.lineJoin = 'round'; const L = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  L(0.09, 0, 1.5, 0, 1.3); L(0.17, -0.085, 1.35, -0.055, 0.95, -0.065, 0.76, 0.065, 0.76, 0.055, 0.95, 0.085, 1.35, 0, 1.2); L(0.1, -0.075, 0.9, -0.09, 0.45, -0.1, 0); L(0.1, 0.075, 0.9, 0.09, 0.45, 0.12, 0); L(0.062, -0.17, 1.33, -0.24, 0.95, -0.25, 0.6); for (let i = 0; i < 4; i++) L(0.018, -0.25, 0.6, -0.285 + i * 0.022, 0.42);
  if (arm) { L(0.062, 0.17, 1.33, 0.26, 1.7, 0.22, 2.05); for (let i = 0; i < 5; i++) L(0.018, 0.22, 2.03, 0.13 + i * 0.045, 2.27 - Math.abs(i - 2) * 0.03); } else { L(0.062, 0.17, 1.33, 0.24, 0.95, 0.25, 0.6); for (let i = 0; i < 4; i++) L(0.018, 0.25, 0.6, 0.225 + i * 0.022, 0.42); } g.restore(); }
// one channel of a drawing, softened by three runs of a box (a canvas filter blurs every stroke for itself, which took a second)
function field(w, h, draw, blur = 0) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = '#fff'; draw(g); const p = g.getImageData(0, 0, w, h).data; let a = new Float32Array(w * h), b = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = p[i * 4];
  const q = Math.round(blur), run = (n, len, step, next) => { for (let j = 0; j < n; j++) { const o = j * next; let s = 0; for (let i = -q; i <= q; i++) s += a[o + Math.max(0, i) * step]; for (let i = 0; i < len; i++) { b[o + i * step] = s / (2 * q + 1); s += a[o + Math.min(len - 1, i + q + 1) * step] - a[o + Math.max(0, i - q) * step]; } } [a, b] = [b, a]; }; if (q) for (let k = 0; k < 3; k++) { run(h, w, 1, w); run(w, h, w, 1); } return a;
}
// noise() for a whole picture at once: out += amp * noise(x / sx + ox, y / sy + oy, wx, wy)
function layer(out, w, h, amp, sc, ox, oy, wx, wy) {
  const T = new Float32Array(wx * wy); for (let j = 0; j < wy; j++) for (let i = 0; i < wx; i++) T[j * wx + i] = hash(i, j); const X = new Int32Array(w), X1 = new Int32Array(w), P = new Float32Array(w); for (let x = 0; x < w; x++) { const v = x / sc + ox, i = Math.floor(v), f = v - i; X[x] = i % wx; X1[x] = (i + 1) % wx; P[x] = f * f * (3 - 2 * f); }
  for (let y = 0; y < h; y++) { const v = y / sc + oy, j = Math.floor(v), g = v - j, q = g * g * (3 - 2 * g), a = (j % wy) * wx, b = ((j + 1) % wy) * wx; for (let x = 0; x < w; x++) { const i = X[x], k = X1[x], p = P[x], u = T[a + i] + (T[a + k] - T[a + i]) * p, d = T[b + i] + (T[b + k] - T[b + i]) * p; out[y * w + x] += amp * (u + (d - u) * q); } }
}
// r: soot from the ceiling down, as heights to compare with (runs included). g: shadows nobody throws. b: blotches
let SOOT = null, SHADE = null, SMEAR = null, CARD = null;      // painted once: a retry builds the floor again
const stains = () => tex(1024, 512, soot());
function soot() {
  const w = 1024, h = 512; if (SOOT) return SOOT; const N = new Float32Array(w * h); layer(N, w, h, 0.5, 32, 0, 0, 32, 16); layer(N, w, h, 0.3, 11, 3, 0, 93, 47); layer(N, w, h, 0.2, 4, 0, 5, 256, 128); const d = SOOT = new Uint8Array(w * h * 4), run = new Float32Array(w), fig = field(w, h, g => { for (const [x, s, l] of [[120, 176, 1.32], [560, 186, 1.42], [815, 200, 1.36]]) person(g, x, h - 4, s * 0.98, l * 0.98, x === 815); }, 4.5);
  for (let x = 0; x < w; x++) run[x] = 0.5 * noise(x / 8, 3, w / 8) ** 3 + 0.32 * noise(x / 3, 9, Math.floor(w / 3)) ** 6 + 0.22 * noise(x / 64, 1, w / 64);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = y / h, n = N[y * w + x]; d[i] = 255 * clamp(v * 0.72 + run[x] * 0.5 + (n - 0.5) * 0.30); d[i + 1] = fig[(h - 1 - y) * w + x]; d[i + 2] = 255 * clamp((n - 0.5) * 1.9 + 0.5); d[i + 3] = 255; }
  return d;
}
function tide(W) {
  const pos = [], nor = [], uv = [], kind = [], idx = [], quad = (a, b, c, d, n, t, k) => { const o = pos.length / 3; for (const v of [a, b, c, d]) pos.push(...v); for (let i = 0; i < 4; i++) { nor.push(...n); kind.push(...k); } uv.push(...t); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  // ceiling: a net round the lamps, so each patch can blacken by itself
  const y = H - 0.014, under = [], shift = new Map(); for (const r of P.ROOMS) { const LL = W.lamps.filter(l => l.x > r.x0 && l.x < r.x1 && l.z > r.z0 && l.z < r.z1), L = LL.map(l => { const hx = 0.61, hz = 0.31; return [l.x - hx - 0.01, l.x + hx + 0.01, l.z - hz - 0.01, l.z + hz + 0.01]; }), cut = (a, b, more) => { const n = Math.ceil((b - a) / 0.42), l = Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n).filter(x => !more.some(m => Math.abs(m - x) < 0.1)); return [...new Set([...l, ...more])].sort((p, q) => p - q); }, xs = cut(r.x0, r.x1, L.flatMap(l => [l[0], l[1]])), zs = cut(r.z0, r.z1, L.flatMap(l => [l[2], l[3]]));
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) { const mx = (xs[i] + xs[i + 1]) / 2, mz = (zs[j] + zs[j + 1]) / 2; const li = L.findIndex(l => mx > l[0] && mx < l[1] && mz > l[2] && mz < l[3]); for (let v = 0; v < 4; v++) under.push(li < 0 ? null : LL[li]); const q = [[xs[i], y, zs[j]], [xs[i + 1], y, zs[j]], [xs[i + 1], y, zs[j + 1]], [xs[i], y, zs[j + 1]]]; quad(...q, [0, -1, 0], q.flatMap(v => [v[0] / 2.6, v[2] / 1.3]), [1, 0]); } }
  const ceil = pos.length / 3, R = P.rng(31), off = 0.007;
  for (const c of W.colliders) { const pane = c.tag === 'pane' && c.y0 > 0.5; if (c.tag !== 'wall' && !pane) continue; const alongX = c.x1 - c.x0 > c.z1 - c.z0, sh = Math.floor(R() * 5) * 1.37, fg = R() < 0.62 ? 0.7 + 0.3 * R() : 0; shift.set(c, sh); for (const s of [-1, 1]) { const at = pane ? (alongX ? (c.z0 + c.z1) / 2 : (c.x0 + c.x1) / 2) + s * 0.03 : (alongX ? (s < 0 ? c.z0 : c.z1) : (s < 0 ? c.x0 : c.x1)) + s * off, a = alongX ? c.x0 : c.z0, b = alongX ? c.x1 : c.z1, m = (a + b) / 2, i = pane ? 0.3 : 0.08; if (!(alongX ? P.roomAt(m, at + s * i) : P.roomAt(at + s * i, m)) || b - a < 0.1) continue;
    const v = (u, h) => (alongX ? [u, h, at] : [at, h, u]), q = [v(a, c.y0), v(b, c.y0), v(b, c.y1), v(a, c.y1)], flip = alongX ? s < 0 : s > 0; quad(...(flip ? [q[1], q[0], q[3], q[2]] : q), alongX ? [0, 0, s] : [s, 0, 0], (flip ? [b, a, a, b] : [a, b, b, a]).flatMap((u, i) => [u / 6 + sh, clamp((i < 2 ? c.y0 : c.y1) / H, 0.002, 0.998)]), [pane ? 2 : 0, c.y0 < 0.1 && b - a > 1.2 ? fg : 0]); } }
  const g = new THREE.BufferGeometry(), F = a => new Float32Array(a); g.setAttribute('position', new THREE.BufferAttribute(F(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(F(nor), 3)); g.setAttribute('uv', new THREE.BufferAttribute(F(uv), 2)); g.setAttribute('aKind', new THREE.BufferAttribute(F(kind), 2)); const k = new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1); k.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aSoot', k); g.setIndex(idx);
  const u = { tS: { value: stains() }, uWall: { value: 0 }, uFig: { value: 0 }, uWin: { value: 0 } }, m = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.62, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, envMapIntensity: 0.3 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = 'attribute vec2 aKind; attribute float aSoot; varying vec2 vK, vU; varying float vS;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vK = aKind; vU = uv; vS = aSoot;');
    s.fragmentShader = 'varying vec2 vK, vU; varying float vS; uniform sampler2D tS; uniform float uWall, uFig, uWin;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec4 dT = texture2D( tS, vU ); float dA;
      if ( vK.x < .5 ) { float e = 1.16 - uWall * .86; dA = smoothstep( e, e + .09, dT.r ) * .96; dA = max( dA, smoothstep( .06, .8, dT.g ) * uFig * vK.y * ( .62 + .3 * dT.b ) * ( 1. - .35 * vU.y ) ); }
      else if ( vK.x < 1.5 ) { float b = dT.b * .7 + .3 * texture2D( tS, vU * 3.7 + .3 ).b; dA = smoothstep( 1.02 - vS, 1.02 - vS + .22, b * .86 ) * .97; }
      else { float b = texture2D( tS, vU * vec2( 2., 1. ) ).b; dA = smoothstep( 1. - uWin, 1.12 - uWin, b * .92 ) * .985; }
      if ( dA < .004 ) discard; diffuseColor.a = dA; diffuseColor.rgb *= .6 + .9 * dT.b;`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( .82, .42, smoothstep( .45, .8, dT.b ) );'); };
  m.customProgramCacheKey = () => 'darktide'; const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 4; mesh.receiveShadow = true; mesh.visible = false; mesh.name = 'soot'; mesh.frustumCulled = false; return { mesh, u, soot: k, goal: new Float32Array(ceil), ceil, at: pos, under, shift };
}
// Wet fingers, dragged. Four pictures in one: a hand that slid down, two prints, a whole arm's sweep to the side, and fingers that tried a place again and again.
function smears() {
  if (SMEAR) return SMEAR; const n = 1024, R = P.rng(77), c = SMEAR = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.lineCap = 'round';
  const px = 512 / 1.1, drag = (x, y, dx, dy, w, a, bow = 0) => { const k = Math.ceil(Math.hypot(dx, dy) / 2), wob = R() * 9; for (let i = 0; i < k; i++) { const t = i / k, dry = 1 - t * t * 0.85, b = noise(i / 9 + wob * 40, wob); if (b > dry + 0.1) continue; g.globalAlpha = a * dry * (0.45 + 0.55 * b); const q = w * (0.75 + 0.35 * noise(i / 30, wob + 3)) * (1 - 0.35 * t); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x + dx * t + Math.sin(t * 3 + wob) * 5, y + dy * t - bow * Math.sin(t * 2.7) + (bow ? 7 * noise(t * 5, wob) : 0), q / 2, q / 2, 0, 0, 7); g.fill(); } };
  const print = (x, y, s, rot, a) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); g.fillStyle = '#fff'; const blob = (bx, by, rx, ry, k = 1) => { for (let i = 0; i < 26; i++) { g.globalAlpha = a * k * (0.15 + 0.3 * R()); g.beginPath(); g.ellipse(bx + (R() - 0.5) * rx, by + (R() - 0.5) * ry, rx * (0.4 + 0.4 * R()), ry * (0.4 + 0.4 * R()), 0, 0, 7); g.fill(); } }; blob(0.018, -0.02, 0.02, 0.03, 0.8); blob(-0.02, -0.01, 0.017, 0.032, 0.8); blob(0, -0.055, 0.035, 0.014, 0.9); [[-0.045, 0.13, -0.2], [-0.016, 0.175, -0.05], [0.012, 0.165, 0.05], [0.04, 0.135, 0.18]].forEach(([fx, l, r]) => { for (const [q, z] of [[0.36, 0.26], [0.62, 0.22], [0.92, 0.17]]) blob(fx + Math.sin(r) * l * q, -0.06 - l * q, 0.0092, l * z * 0.72, 0.6 + 0.6 * R()); }); blob(0.075, -0.045, 0.01, 0.028, 0.9); g.restore(); };
  for (const [ox, oy, f] of [[0, 0, () => { for (let i = 0; i < 4; i++) drag(170 + i * 34 + R() * 6, 40 + Math.abs(i - 1.4) * 14, 26 + i * 5, 330 + R() * 90, 9.5, 0.95); print(222, 118, px * 1.0, 0.1, 0.9); }], [512, 0, () => { print(150, 250, px * 1.05, -0.12, 1); print(345, 330, px * 1.05, 0.22, 0.75); for (let i = 0; i < 3; i++) drag(332 + i * 30, 250, 12, 170, 7, 0.5); }], [0, 512, () => { for (let i = 0; i < 4; i++) drag(40 + Math.abs(i - 1.3) * 26, 190 + i * 40, 400 - Math.abs(i - 1.6) * 45, 120 - i * 21, 17 - i, 0.95, 95); }], [512, 512, () => { for (let k = 0; k < 5; k++) { const x = 60 + R() * 220, y = 40 + R() * 130; for (let i = 0; i < 4; i++) drag(x + i * 30, y + Math.abs(i - 1.5) * 10, (R() - 0.5) * 50, 90 + R() * 180, 8.5, 0.75); } }]]) { g.save(); g.beginPath(); g.rect(ox, oy, 512, 512); g.clip(); g.translate(ox, oy); f(); g.restore(); }
  return c;
}
function marks(W, T) {
  const R = P.rng(78), t = new THREE.CanvasTexture(smears()); t.anisotropy = 8; const pos = [], nor = [], uv = [], ord = [], tv = [], idx = [], quad = (alongX, at, s, u, y, w, h, tile, k, fl, sh) => { const o = pos.length / 3, e = 0.009; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = u + a * w / 2, yy = y + b * h / 2; pos.push(...(alongX ? [q, yy, at + s * e] : [at + s * e, yy, q])); nor.push(...(alongX ? [0, 0, s] : [s, 0, 0])); const uu = (fl ? -a : a) * 0.5 + 0.5, vv = b * 0.5 + 0.5; uv.push((tile % 2 + uu * 0.98 + 0.01) / 2, 1 - (Math.floor(tile / 2) + (1 - vv) * 0.98 + 0.01) / 2); ord.push(k); tv.push(q / 6 + sh, clamp(yy / H, 0.002, 0.998)); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  // beside every opening, high up; and here and there on bare wall. A smear needs wall under all of it
  let c0; const wall = (alongX, at, s, u, y, w, h) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-0.5, 0], [0.5, 0]]) { const q = u + a * w * 0.46, yy = y + b * h * 0.46, ox = alongX ? q : at + s * 0.3, oz = alongX ? at + s * 0.3 : q, r = W.ray(ox, yy, oz, alongX ? 0 : -s, 0, alongX ? -s : 0, 0.5, 'light'); if (!r || r.c.tag !== 'wall' || Math.abs(r.t - 0.3) > 0.03) return false; c0 = r.c; } return true; };
  let made = 0; const put = (alongX, at, s, u, y, w, h, tile) => { if (made < 90 && (alongX ? P.roomAt(u, at + s * 0.1) : P.roomAt(at + s * 0.1, u)) && wall(alongX, at, s, u, y, w, h)) { quad(alongX, at, s, u, y, w, h, tile, R(), R() < 0.5, T.shift.get(c0) || 0); made++; } };
  for (const w of P.WALLS) { const X1 = w.axis === 'x'; for (const s of [-1, 1]) { const at = w.at + s * P.T / 2; for (const o of w.open) if (o.kind === 'gap' || o.kind === 'door') for (const [u, m] of [[o.u0, -1], [o.u1, 1]]) if (R() < 0.75) put(X1, at, s, u + m * (0.36 + 0.2 * R()), 1.45 + 0.35 * R(), 0.62, 0.95, R() < 0.5 ? 0 : 1); for (let u = w.u0 + 1; u < w.u1 - 1; u += 1.7 + 2.6 * R()) { const q = Math.floor(R() * 4); put(X1, at, s, u, 1.5 + 0.4 * R(), q === 2 ? 1.5 : 0.8, q === 2 ? 0.8 : 1.0, q); } } }
  const G = new THREE.BufferGeometry(), F = a => new Float32Array(a); G.setAttribute('position', new THREE.BufferAttribute(F(pos), 3)); G.setAttribute('normal', new THREE.BufferAttribute(F(nor), 3)); G.setAttribute('uv', new THREE.BufferAttribute(F(uv), 2)); G.setAttribute('aOrd', new THREE.BufferAttribute(F(ord), 1)); G.setAttribute('aT', new THREE.BufferAttribute(F(tv), 2)); G.setIndex(idx);
  const u = { uK: { value: 0 }, tS: T.u.tS, uWall: T.u.uWall }, m = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.8, map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, envMapIntensity: 0.2 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = 'attribute float aOrd; attribute vec2 aT; varying float vO; varying vec2 vT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vO = aOrd; vT = aT;'); s.fragmentShader = 'varying float vO; varying vec2 vT; uniform float uK, uWall; uniform sampler2D tS;\n' + s.fragmentShader.replace('#include <map_fragment>', 'float dA = texture2D( map, vMapUv ).r; dA = smoothstep( .16, .62, dA ) * smoothstep( vO * .8, vO * .8 + .2, uK ) * .93; if ( dA < .01 ) discard; float e = 1.16 - uWall * .86, so = smoothstep( e, e + .09, texture2D( tS, vT ).r ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .20, .19, .165 ), so ); diffuseColor.a = dA * mix( 1., .8, so );'); }; m.customProgramCacheKey = () => 'darkmarks';
  const mesh = new THREE.Mesh(G, m); mesh.renderOrder = 5; mesh.receiveShadow = true; mesh.visible = false; mesh.frustumCulled = false; mesh.name = 'wet fingers'; return { mesh, u };
}
// Its shadow falls the wrong way: into the light, towards whoever stands in it, with an arm stretched out. It is as long as the lamp has left.
function shadow() { const w = 256, h = 1024, a = SHADE ? null : field(w, h, g => person(g, 104, h - 6, 440, 1.0, true), 5), d = SHADE ||= new Uint8Array(w * h * 4); if (a) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[(y * w + x) * 4] = d[(y * w + x) * 4 + 3] = a[(h - 1 - y) * w + x]; return d; }
function shade() {
  const w = 256, h = 1024, d = shadow(), u = { uK: { value: 0 }, uL: { value: 1 } }, m = new THREE.MeshStandardMaterial({ color: 0x020203, roughness: 0.8, map: tex(w, h, d, false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, envMapIntensity: 0 }); m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.fragmentShader = 'uniform float uK, uL;\n' + s.fragmentShader.replace('#include <map_fragment>', 'float dV = vMapUv.y, dA = texture2D( map, vMapUv ).r; dA = smoothstep( .12 + .1 * dV, .7, dA ) * uK * ( .55 + .45 * smoothstep( 0., .5, dV ) ); if ( dA < .01 ) discard; diffuseColor.a = dA * .94;'); }; m.customProgramCacheKey = () => 'darkshade';
  const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(-Math.PI / 2).rotateY(Math.PI), mesh = new THREE.Mesh(g, m); mesh.renderOrder = 6; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.name = 'the wrong shadow'; return { mesh, u };
}
// Desk lamps, the old kind with a joint. They stand there from the first evening on; nobody else uses them any more.
function deskLamps(W, at) {
  const cyl = (r0, r1, a, b, n = 12) => { const d = V(...b).sub(V(...a)), g = new THREE.CylinderGeometry(r1, r0, d.length(), n); g.applyQuaternion(Q().setFromUnitVectors(Y, d.clone().normalize())); const m = V(...a).add(V(...b)).multiplyScalar(0.5); return g.translate(m.x, m.y, m.z); };
  const T = -0.62, hood = new THREE.LatheGeometry([[0.018, 0.075], [0.026, 0.07], [0.034, 0.045], [0.052, 0.02], [0.078, -0.03], [0.081, -0.034], [0.077, -0.03], [0.05, 0.018], [0.03, 0.044]].map(p => new THREE.Vector2(...p)), 28).rotateX(T).translate(0, 0.43, 0.2), base = new THREE.LatheGeometry([[0, 0.022], [0.03, 0.021], [0.074, 0.015], [0.08, 0.008], [0.08, 0]].map(p => new THREE.Vector2(...p)).reverse(), 32);
  const g = mergeGeometries([base, cyl(0.007, 0.006, [0, 0.02, 0], [0, 0.30, -0.11]), cyl(0.006, 0.006, [0, 0.30, -0.11], [0, 0.47, 0.165]), cyl(0.013, 0.013, [-0.014, 0.30, -0.11], [0.014, 0.30, -0.11]), cyl(0.011, 0.011, [-0.012, 0.47, 0.165], [0.012, 0.47, 0.165])].map(q => { q = q.index ? q : q; q.deleteAttribute('uv'); return q; }).concat([(hood.deleteAttribute('uv'), hood)])), bulb = new THREE.SphereGeometry(0.031, 14, 10).translate(0, 0.005, 0).rotateX(T).translate(0, 0.43, 0.2);
  const A = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x1d2622, roughness: 0.38, metalness: 0.25, side: THREE.DoubleSide }), at.length), B = new THREE.InstancedMesh(bulb, new THREE.MeshBasicMaterial({ color: 0xffffff }), at.length), m = new THREE.Matrix4(); at.forEach((l, i) => { m.compose(V(l.x0, l.y0, l.z0), Q().setFromAxisAngle(Y, l.yaw), V(1, 1, 1)); A.setMatrixAt(i, m); B.setMatrixAt(i, m); B.setColorAt(i, new THREE.Color(0.02, 0.02, 0.02)); });
  A.castShadow = false; A.receiveShadow = true; const G = new THREE.Group(); G.add(A, B); G.visible = false; G.name = 'desk lamps'; return { group: G, glow: (i, k) => { B.setColorAt(i, new THREE.Color(0.02 + 9 * k, 0.02 + 6.6 * k, 0.02 + 3.9 * k)); B.instanceColor.needsUpdate = true; } };
}

// ---------- what it does ----------
const LIFE = [0, 42, 27, 18], MANY = [0, 20, 8, 4], WEAK = [0, 0.06, 0.2, 0.34], LIT = 0.13, WALK = 46;      // LIFE: seconds a lamp lasts under you. MANY: how many shine at a time. WEAK: how tired the torch is. WALK: metres through the last corridor; WADE: how much of each step the dark keeps
// lamps left on when the first and the second thing are given back: [zone, x, z]
const KEEP = [null, [['nw', 6.4, 4.4], ['nw', 2.4, 2], ['ne', 10.6, 4.4], ['ne', 14.6, 2], ['sw', 2.4, 9.6], ['sw', 6.4, 7.2], ['se', 14.6, 9.6], ['hr', 19.2, 2.4], ['meeting', 23.8, 3.5], ['passage', 21.6, 5.8], ['boss', 23.8, 9], ['corrW', 2.4, 12.46], ['corrE', 12, 12.46], ['corrL', 22.4, 12.46], ['kitchen', 3, 15], ['toilets', 7.86, 15], ['archive', 12.5, 14.9], ['archive', 12.5, 17.4], ['server', 17.5, 16.2], ['lobby', 22.7, 15], ['lobby', 22.7, 17.4]],
  [['nw', 6.4, 4.4], ['se', 14.6, 9.6], ['hr', 19.2, 2.4], ['boss', 23.8, 9], ['corrW', 2.4, 12.46], ['corrE', 12, 12.46], ['corrL', 22.4, 12.46], ['archive', 12.5, 14.9], ['server', 17.5, 16.2], ['lobby', 22.7, 15]]];
const CLOSE = ['gutter', 'pass', 'hand', 'glimpse'];      // what it does close to you and without harm
let AGAIN = null;      // what it has done tonight already, carried over a retry: nothing comes twice
let CAUGHT = 0;      // no two catches in a row are alike
const FX = ['exposure', 'fade', 'breath', 'dread', 'shake', 'glitch'], LOOPS = ['dark_close', 'heart', 'o_fear'];

export class Dark extends Fear {
  // everything that does not need the building is made here, a piece at a time, so that the constructor only has to put it together
  static load(out) { return [async () => { out.dark = await (await fetch('assets/office/dark-body.bin')).arrayBuffer(); for (const f of [() => unpack(out.dark), soot, shadow, smears, cardPicture]) { await new Promise(r => setTimeout(r, 0)); f(); } }]; }
  constructor(scene, assets, world) {
    super(scene, assets, world, INFO); this.ownLight = true; const B = this.body = new Body(assets); this.others = crowd(assets, B); scene.add(this.others.group); this.group.add(B.group); B.step = f => this.footfall(f);
    this.tide = tide(world); this.marks = marks(world, this.tide); this.shade = shade(); for (const q of [this.tide, this.marks, this.shade]) scene.add(q.mesh);
    // desk lamps: at the back corner of these desks, bent over to where one sits
    const at = [1, 7, 10, 16, 23].map(n => P.DESKS[n]).filter(Boolean).map(d => { const s = d.face ? -1 : 1, x = d.x + (d.x < P.DESKS[d.n ^ 1].x ? -1 : 1) * 0.6; return { x0: x, y0: this.top(x, d.z - s * 0.12, P.DESK.h), z0: d.z - s * 0.12, yaw: (s > 0 ? 0 : Math.PI) + (x > d.x ? -0.5 : 0.5) * s, x: d.seat.x, z: d.z + s * 1.3, desk: d }; }); { const y = this.top(22.35, 9.3, 0); if (y > 0.6 && y < 1) at.push({ x0: 22.35, y0: y, z0: 9.3, yaw: -0.9, x: 21.6, z: 10.2 }); }
    this.desks = deskLamps(world, at); scene.add(this.desks.group);
    this.isles = [...world.lamps.filter(l => l.zone !== 'exit').map(l => ({ lamp: l, x: l.x, z: l.z, y: 2.4 })), ...at.map((l, i) => ({ desk: i, x: l.x, z: l.z, y: l.y0 + 0.4, l }))].map((i, n) => ({ n, on: false, left: 99, cool: 0, dying: 0, k: 0, ...i }));
    this.gates = P.WALLS.filter(w => !w.out).flatMap(w => w.open.filter(o => o.kind === 'gap' || o.kind === 'door').map(o => ({ axis: w.axis, at: w.at, u0: o.u0, u1: o.u1, id: o.id })));
    this.key = new THREE.Vector4(); this.was = new Map(); this.clear();
  }
  top(x, z, y) { const r = this.world.ray(x, 1.25, z, 0, -1, 0, 0.9, 'solid'); return r ? r.c.y1 : y; }
  clear() { Object.assign(this, { m: 0, lit: true, here: null, act: { kind: 'away', t: 0, dur: 6 }, fade: 1, pale: 0, burn: 0, dim: 0, stut: 0, stutK: 0, nextStut: 8, inDark: 0, route: null, routeT: 0, thinkT: 0, dying: [], plan: null, wall: 0, wallTo: 0, fig: 0, figTo: 0, win: 0, winTo: 0, mk: 0, mkTo: 0, said: {}, used: false, blackout: 0, backT: 0, walked: 0, scares: 0, exitT: 0, exitOn: 0, grabT: 0, still: 0, lampsAt: 5, steps: 0, guest: false, later: [], out: false, outT: 0, nextT: 0, fresh: false, had: { touch: 0, corner: 0, place: 0, close: [], lv: [], gl: [] }, levelT: 0, tryT: 0, lampT: 0, safeT: 0, stepN: 0, stood: null, still2: null, cornerAt: null, mvT: 0, stT: 0, hold: 0 }); }
  get black() { return ['gutter', 'pass', 'glimpse'].includes(this.act.kind) && this.act.off; }
  get hunting() { return this.state === 'hunt'; }
  get loose() { return this.state === 'hunt' || this.state === 'guest' && this.out; }
  snd(n, o) { return this.G?.audio?.play?.(n, o); }

  // ---------- called by the story ----------
  start() { if (this.active) this.reset(); super.start(); this.clear(); if (AGAIN) { this.had = AGAIN; AGAIN = null; } this.desks.group.visible = true; this.body.look({ uFade: 1 }); }
  stage(n, now = false) {
    if (this.guest) return; this.unblink(); super.stage(n, now); this.levelT = this.tryT = 0; this.tide.mesh.visible = this.marks.mesh.visible = true; const k = KEEP[n]; [this.wallTo, this.figTo, this.winTo, this.mkTo] = [[0, 0, 0, 0], [0.30, 0, 0.1, 0.3], [0.58, 0.85, 0.42, 0.8], [1, 0.75, 1, 1]][n]; if (now) [this.wall, this.fig, this.win, this.mk] = [this.wallTo, this.figTo, this.winTo, this.mkTo];
    // which go on shining. At stage 3 only what ensure() lights
    const stays = i => k && i.lamp && k.some(q => q[0] === i.lamp.zone && Math.abs(q[1] - i.x) < 1 && Math.abs(q[2] - i.z) < 0.9), end = [];
    for (const i of this.isles) { if (i.lamp) this.own(i.lamp); const on = stays(i); if (on) { i.left = this.life(i); if (!i.on) this.set(i, true, now); else if (i.lamp) i.lamp.goal = this.glowOf(i); } else if (i.lamp && !i.on && i.lamp.goal > 0) i.on = true; if (!on && i.on) end.push(i); }
    if (now) { for (const i of end) this.set(i, false, true); this.dying = []; if (n === 3) { this.ensure(true); this.fresh = true; } }
    else { const p = this.G?.player.pos || P.START; this.dying = end.sort((a, b) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(a.x - p.x, a.z - p.z)); this.dieT = 1.2; }
    if (now) { for (let q = 0; q < this.tide.ceil; q++) this.sootGoal(q); this.tide.soot.array.set(this.tide.goal); this.tide.soot.needsUpdate = true; } this.sootT = 0;
  }
  hunt(p = 0.4) { if (this.guest || this.facing) return; const was = this.state; this.unblink(); super.hunt(p); if (was === 'quiet') { this.act = { kind: 'away', t: 0, dur: 2.5 }; this.nextStut = 3; this.huntT = 0; this.seenYet = false; } }
  calm() { if (this.state !== 'hunt' || this.facing) return; super.calm(); if (!this.had.gl[this.level] && !this.seenYet) this.owed = true; if (this.act.kind !== 'away') this.withdraw(9); else this.act.dur = 12; }
  reset() {
    const own = !this.guest; this.unblink(); super.reset(); const { G, world: W } = this; if (W.lampOwner === 'dark') W.lampOwner = null; for (const [l, o] of this.was) Object.assign(l, o); this.was.clear(); for (const i of this.isles) { i.on = false; i.left = 99; i.cool = i.dying = i.k = 0; if (i.desk !== undefined) this.desks.glow(i.desk, 0); } if (G) { for (const b of ['dark0', 'dark1', 'darkG']) G.beams.free(b); G.audio.set('dark_close', 0); if (own) { G.player.interference = 0; this.quiet(); } }
    for (const o of [this.tide.mesh, this.marks.mesh, this.shade.mesh, this.desks.group, this.others.group]) o.visible = false; this.tide.soot.array.fill(0); this.tide.soot.needsUpdate = true; this.tide.goal.fill(0); if (this.fogged) { W.setAmbient(this.fogged); this.fogged = null; } this.body.look({ uFade: 1, uGive: 1, uPale: 0 }); this.clear();
  }
  // Another fear's night, and this one lives in it too: soot under the ceiling and round the dead lamps, wet fingers on the walls, and now and then it stands in a dark place ahead and comes on while nobody looks.
  // The lamps, the torch and the picture stay with the main fear. So light is, here, a lamp overhead or your torch held on it: either sends it away. Whoever does neither feels its hands, and is given away.
  second(k = 0.5) {
    if (!(k > 0)) return this.reset(); if (this.active && !this.guest && this.state !== 'cameo') return; if (this.state !== 'guest') { this.reset(); super.second(k); this.state = 'guest'; this.nextT = rnd(12, 22); this.away(1e9); }
    this.guest = k; this.level = 1; this.pressure = 0.15 + 0.35 * k; this.tide.mesh.visible = this.marks.mesh.visible = true; this.wallTo = 0.14 + 0.22 * k; this.mkTo = 0.25 + 0.5 * k;
  }
  visit(dt) {
    // the first fear is about to hunt, or does: this one goes, and nothing of it counts until that is over
    if (this.hold === true) { if (this.out) { this.leave(rnd(14, 24)); if (this.act.kind === 'peek') this.act.dur = 0; } this.m = Math.max(0, this.m - dt * 0.4); return; }
    this.nextT -= dt; if (!this.out) { this.m = Math.max(0, this.m - dt * 0.4); if (this.nextT < 0) { this.out = true; this.outT = 0; this.away(0); } return; }
    const k = this.act.kind, near = k === 'stand' || k === 'over'; this.outT += dt; if (this.lit || this.burn > 0.05 && k === 'stand') this.m = Math.max(0, this.m - dt * 0.34); else if (near && this.inDark > 0.9 && (k === 'over' || !this.world.blocked(this.G.player.eye.x, this.G.player.eye.y, this.G.player.eye.z, this.pos.x, 1.75, this.pos.z))) this.m += dt / lerp(20, 14, this.guest) * (this.G.player.torchOn ? 1 : 1.55);
    if (this.m >= 1) return this.given(); if (this.outT > 34 && k !== 'over') this.leave(rnd(28, 46));
  }
  leave(secs) { this.out = false; this.nextT = secs; if (this.act.kind === 'stand') this.withdraw(1e9); else if (this.act.kind === 'away') this.act.dur = 1e9; }
  given() { const G = this.G; this.leave(rnd(34, 50)); this.m = 0.6; if (!G.settings.calm) G.player.kick(0.03, 0.02, 0.02); this.snd('dark_near', { pos: this.nape(), gain: 1 }); this.snd('dark_whisper', { pos: this.nape(), gain: 0.9 }); this.hurt(); }
  hear(pos, loud) { if (this.hunting && !this.lit && loud > 0.6) this.m = Math.min(1, this.m + 0.012 * loud); }

  // ---------- light ----------
  own(l) { if (!this.was.has(l)) this.was.set(l, { dead: l.dead, goal: l.goal, rate: l.rate, flicker: l.flicker, power: l.power, color: l.color }); l.dead = true; }       // from now on it takes orders from here only
  life() { return LIFE[this.level] * lerp(1.25, 0.85, this.pressure) * rnd(0.9, 1.1); }
  glowOf(i) { return i.n % 3 ? 0.8 : 0.95; }
  set(i, on, now = false) {
    if (on === i.on && !i.dying) return; i.on = on; i.dying = 0; if (on) { i.left = this.life(i); i.t = 0; } else i.cool = 26;
    if (on && this.level && i.lamp) { const T = this.tide; for (let q = 0; q < T.ceil; q++) if (T.under[q] === i.lamp) T.soot.array[q] = T.goal[q] = 0; T.soot.needsUpdate = true; }      // a tube that comes on burns its own glass clean
    if (i.lamp) { const l = i.lamp; this.own(l); Object.assign(l, { goal: on ? this.glowOf(i) : 0, rate: on ? 7 : 30, flicker: 0, color: this.level ? [1, 0.87, 0.64] : l.color, power: 1 }); if (now) l.k = l.goal; if (on && !now) this.snd('panel_on', { pos: V(i.x, 2.5, i.z), gain: 0.9 }); }
    else { if (on) { const b = ['dark0', 'dark1'].find(n => !this.isles.some(q => q !== i && q.spot === n)), s = b && this.G?.beams.claim(b); if (!s) { i.on = false; i.cool = 5; return; } i.spot = b; const h = V(0, 0.42, 0.23).applyAxisAngle(Y, i.l.yaw).add(V(i.l.x0, i.l.y0, i.l.z0)); s.aim(h, V(i.x, 0.35, i.z), { angle: 1.12, color: 0xffc58a, power: 15, distance: 8, decay: 1.5, penumbra: 0.75 }).set(1, now ? 60 : 9); if (now) s.level = 1; if (!now) this.snd('beep_soft', { pos: h, gain: 0.25, rate: 0.6 }); } else if (i.spot) { this.G?.beams.free(i.spot); i.spot = null; } i.k = on ? 1 : 0; this.desks.glow(i.desk, i.k); }
  }
  kill(i) { if (!i.on || i.dying) return; i.dying = 0.9; if (i.lamp) i.lamp.flicker = 1; else { const b = this.G.beams.claim(i.spot); if (b) b.flicker = 0.9; } this.snd('panel_die', { pos: V(i.x, i.y, i.z), gain: 1 }); }
  // how light it is where somebody stands: panels, desk lamps, and any machine or screen that shines
  glow(x, z, y = 1.2) {
    const W = this.world, G = this.G; let s = W.lightAt(x, y, z); if (s >= 1) return 1;
    for (const i of this.isles) if (i.desk !== undefined && i.on) { const d = Math.hypot(x - i.x, z - i.z); if (d < 2.6 && !W.blocked(x, y, z, i.x, 1.0, i.z)) s += 0.6 * (1 - ss(0.9, 2.6, d)); }
    let q0 = 0; for (const l of [W.lampLight, W.tvLight]) if (l.intensity > 0.05) { const q = l.position, d2 = (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2; if (d2 < 12 && !W.blocked(x, y, z, q.x, q.y, q.z)) q0 += l.intensity * 0.12 / (0.4 + d2); } s += Math.min(0.1, q0);      // a green sign helps, but it is not enough to live by
    for (const b of G?.beams.list || []) if (b.on && b.owner && !String(b.owner).startsWith('dark')) { const l = b.light.position, dx = x - l.x, dy = y - l.y, dz = z - l.z, d = Math.hypot(dx, dy, dz) || 1; if ((dx * b.dir.x + dy * b.dir.y + dz * b.dir.z) / d > Math.cos(b.light.angle) && !W.blocked(x, y, z, l.x, l.y, l.z)) s += b.light.intensity * 0.12 / (1 + d * d * 0.5); }
    return Math.min(1, s);
  }
  // how much of the torch falls on a point, 0..1
  beam(x, y, z) { const G = this.G, p = G.player; if (!p.torchOn || !p.hasTorch) return 0; const e = p.eye, dx = x - e.x, dy = y - e.y, dz = z - e.z, d = Math.hypot(dx, dy, dz) || 1, f = this._bf ||= V(); G.camera.getWorldDirection(f); const c = (dx * f.x + dy * f.y + dz * f.z) / d; if (c < 0.84 || d > 13 || this.world.blocked(e.x, e.y, e.z, x, y, z, 'light')) return 0; return ss(0.84, 0.94, c) * (1 - ss(6, 13, d)) * (1 - 0.95 * (p.interference || 0)); }
  walkTo(a, b) { const r = this.world.path(a.x, a.z, b.x, b.z); if (!r) return Math.hypot(a.x - b.x, a.z - b.z) * 1.5 + 3; let s = 0; for (let i = 1; i < r.length; i++) s += Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z); return s; }
  // where the player has to go next, as well as this file can know it
  aimOf() { const W = this.world, p = this.G.player.pos; if (W.lastDoor && !W.lastDoor.hidden) return { x: 25, z: 16.1 }; const l = Object.values(W.items).filter(i => !i.taken); let b = null, d = 1e9; for (const i of l) { const q = Math.hypot(i.pos.x - p.x, i.pos.z - p.z); if (q < d) { d = q; b = i.pos; } } const t = W.tray?.pos; if (t && (!b || l.length < 3 - this.level)) return t; return b || { x: 22.7, z: 16 }; }
  // There is always a next lamp: if nothing shines within reach, or the one overhead is about to go, another comes on, nearer to where the player has to go when that can be.
  ensure(now = false) {
    const p = this.G?.player.pos || P.START, near = i => Math.hypot(i.x - p.x, i.z - p.z), here = this.here, R = lerp(9.5, 5.5, ss(0.15, 0.4, this.m)), left = this.isles.filter(i => i.on && !i.dying && i !== here && i.left > 5 && near(i) < R);
    if (this.level >= 2) { const on = this.isles.filter(i => i.on && !i.dying && i !== here); if (on.length > MANY[this.level]) { const far = on.sort((a, b) => near(b) - near(a))[0]; if (near(far) > 9) now ? this.set(far, false, true) : this.kill(far); } }
    if (left.length && left.some(i => (i.way = this.walkTo(p, i)) < R + 1.5)) return; if (here && here.left > 8 && !now) return; if (!here && !now && this.inDark < 0.8) return;
    const aim = this.aimOf(), c = this.isles.filter(i => !i.on && i !== here && near(i) > (now ? 0 : 2.4) && near(i) < 11.5 && (i.desk === undefined || this.isles.filter(q => q.spot).length < 2)).map(i => ({ i, s: Math.abs(near(i) - (now ? 0 : Math.min(6, R - 0.5))) * (R < 9 || now ? 1.5 : 0.5) + Math.hypot(i.x - aim.x, i.z - aim.z) * 0.4 + (i.cool > 0 ? 6 : 0) + (i.desk !== undefined ? -1 : 0) + rnd(0, 2) })).sort((a, b) => a.s - b.s).slice(0, 4);
    for (const q of c) { q.w = this.walkTo(p, q.i); q.s += Math.max(0, q.w - 8) * 1.5; } c.sort((a, b) => a.s - b.s); if (c[0]) { this.set(c[0].i, true, now); this.next = c[0].i; }
  }
  lamps(dt) {
    const G = this.G, p = G.player.pos; if (this.fresh) { this.fresh = false; const i = this.isles.filter(q => q.lamp && Math.hypot(q.x - p.x, q.z - p.z) < 3 && !this.world.blocked(p.x, 1.2, p.z, q.x, 2.4, q.z)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; if (i && this.level === 3) this.set(i, true, true); }      // a retry puts the player down only after stage(): it starts under a lamp
    this.lightT = (this.lightT || 0) - dt; if (this.lightT <= 0) { this.lightT = 0.12; const g = this.light = this.glow(p.x, p.z); this.lit = g >= LIT; let b = null, bd = 3.4; for (const i of this.isles) if (i.on) { const d = Math.hypot(i.x - p.x, i.z - p.z) + (i.desk !== undefined ? 0.4 : 0); if (d < bd) { bd = d; b = i; } } this.here = this.lit ? b : null; }
    this.inDark = this.lit ? 0 : this.black ? this.inDark : this.inDark + dt;      // the dark it makes itself does not count against you
    if (!this.guest) this.early(dt); if (!this.level || this.guest) return;
    // the ones that are to go when a thing has been given back go one after the other, the farthest first, so that the dark comes up from behind
    if (this.dying.length && (this.dieT -= dt) < 0) { const i = this.dying.findIndex(q => q !== this.here && !this.seen(q.x, 2.4, q.z)), q = this.dying.splice(Math.max(0, i), 1)[0]; if (q === this.here && this.level < 3) q.left = Math.min(q.left, 12); else this.kill(q); this.dieT = this.dying.length > 8 ? rnd(0.35, 0.9) : rnd(0.8, 2.2); }
    this.remember(dt); this.levelT += dt; const gut = CLOSE.includes(this.act.kind) ? this.act.i : null, H = this.had, L = this.level; this.safeT = !gut && this.here?.lamp && this.lit && p.x < 25 ? this.safeT + dt : 0;
    // Close, once in every stage, and to you above all if you do everything right: when you have been under a light long enough to believe in it. Three things, never one of them twice
    if (!H.lv[L] && this.safeT > (this.hunting ? 1.6 : 3) && (this.hunting ? this.levelT > 3 : this.levelT > 16) && this.here.left > 6 && !['over', 'peek', 'slip', 'blink'].includes(this.act.kind) && (this.gutT = (this.gutT || 0) - dt) < 0) { this.gutT = 0.25; this.tryT += 0.25; const O = { 1: ['gutter', 'pass', 'hand'], 2: ['pass', 'gutter', 'hand'], 3: ['hand', 'pass', 'gutter'] }[L].filter(n => !H.close.includes(n)); for (const n of O.slice(0, this.tryT > 3 ? 3 : 1)) if (this[n](this.here)) { H.close.push(n); H.lv[L] = 1; break; } }
    for (const i of this.isles) { i.cool = Math.max(0, i.cool - dt); if (!i.on) { i.gut = 0; continue; } if (i === gut || this.act.all?.includes(i)) continue; if (i.lamp && !i.dying && !i.lamp.goal) i.lamp.goal = this.glowOf(i); i.t = (i.t || 0) + dt;
      if (i.dying) { i.dying -= dt; if (i.spot) { i.k = 0.25 + 0.75 * Math.max(0, Math.sin(i.dying * 40)); this.desks.glow(i.desk, i.k); } if (i.dying <= 0) { i.dying = 0; if (i.spot) { const b = G.beams.claim(i.spot); if (b) b.flicker = 0; } this.set(i, false); this.snd('dark_bulb', { pos: V(i.x, i.y, i.z), gain: 0.8 }); this.sootT = 0; } continue; }
      if (i === this.here) { i.left -= dt * (this.hunting ? 1 : 0.4); const f = ss(6, 0.5, i.left); if (i.lamp) { i.lamp.flicker = f * 0.75; i.lamp.goal = this.glowOf(i) * (1 - 0.35 * f); } else { const b = G.beams.claim(i.spot); if (b) b.flicker = f * 0.7; } if (i.left <= 0) this.kill(i); } else if (i.lamp && i.lamp.flicker > 0.2) i.lamp.flicker = 0.12; }
    if (this.state !== 'grab' && !this.black && (this.ensT = (this.ensT || 0) - dt) < 0 && !this.dying.length) { this.ensT = 0.5; this.ensure(); }
    if (this.blackout > 0) { this.blackout -= dt; }
  }
  // ceilings blacken round every lamp that is out, and at the end everywhere but round those that shine
  sootGoal(q) { const T = this.tide, L = T.under[q]; if (L) { if (L.goal > 0 || L.k > 0.02) T.soot.array[q] = T.goal[q] = 0; else T.goal[q] = [0, 0.3, 0.74, 0.98][this.level] * (this.was.has(L) || this.guest && L.lost ? 1 : 0); return; } const x = T.at[q * 3], z = T.at[q * 3 + 2]; let s = [0, 0.1, 0.42, 1][this.level], hot = 9; for (const i of this.isles) if (i.lamp) { const d = Math.hypot(i.x - x, (i.z - z) * 1.15); if (this.guest ? i.lamp.lost && !i.lamp.goal : !i.on) s = Math.max(s, [0, 0.95, 1.05, 1.12][this.level] * (1 - ss(0.5, [0, 1.7, 2.5, 4][this.level], d))); else if (d < hot) hot = d; } if (this.level === 3) s *= 0.45 + 0.55 * ss(0.5, 1.6, hot); T.goal[q] = s; }
  soot(dt) {
    const T = this.tide, g = this.level ? 1 : 0; if (!g) return; const n = this._sq ||= { i: 0 }; for (let k = 0; k < 90; k++) { this.sootGoal(n.i); n.i = (n.i + 1) % T.ceil; } if ((this.sootT -= dt) > 0) return; this.sootT = 0.12; const a = T.soot.array, r = 0.12 * 0.16; let ch = false; for (let i = 0; i < T.ceil; i++) { const d = T.goal[i] - a[i]; if (Math.abs(d) > 0.004) { a[i] += clamp(d, -r * 2, r); ch = true; } } if (ch) T.soot.needsUpdate = true;
    for (const [k, r2] of [['wall', 0.03], ['fig', 0.03], ['win', 0.04], ['mk', 0.05]]) { const d = this[k + 'To'] - this[k]; this[k] += clamp(d, -0.12 * r2 * 4, 0.12 * r2); } T.u.uWall.value = this.wall; T.u.uFig.value = this.fig; T.u.uWin.value = this.win; this.marks.u.uK.value = this.mk;
    if (this.level >= 2 && this.state !== 'grab') { const W = this.world; this.fogged ||= { moon: W.amb.moon, hemi: W.amb.hemi, env: W.amb.env }; const k = 1 - this.win; W.setAmbient({ moon: this.fogged.moon * (0.06 + 0.94 * k), hemi: this.fogged.hemi * (0.25 + 0.75 * k), env: this.fogged.env * (0.3 + 0.7 * k) }); }
  }

  // ---------- where it stands ----------
  // a free place in the dark, somewhere between a and b metres from the player and off (radians) from the middle of the picture
  // how much of somebody standing there could be made out, 0..1: a door frame, a cupboard, a partition covers the rest
  shows(x, z) { const e = this.G.player.eye, a = Math.atan2(x - e.x, z - e.z) + Math.PI / 2, c = Math.cos(a) * 0.24, n = Math.sin(a) * 0.24; let k = 0; for (const [u, y] of [[0, 1.98], [1, 1.62], [-1, 1.62], [0.8, 1.05], [-0.8, 1.05], [0, 0.45]]) if (!this.world.blocked(e.x, e.y, e.z, x + n * u, y, z + c * u, 'sight')) k++; return k / 6; }
  // it may stand there only if it is black there, or if something hides most of it
  hides(x, z) { const g = Math.max(this.glow(x, z), this.glow(x, z, 1.9)), k = this.shows(x, z); return k > 0 && (g < 0.012 || k < 0.7 && g < 0.07); }
  // what the torch finds is an empty place. What it leaves is not
  shy(x = this.pos.x, z = this.pos.z) { return ss(0.02, 0.10, Math.max(this.beam(x, 1.75, z), this.beam(x, 1.0, z))); }
  spot(a, b, off0, off1, { los = true, tries = 16, dark = 0.07 } = {}) { const p = this.G.player, h = p.yaw, W = this.world; for (let i = 0; i < tries; i++) { const s = Math.random() < 0.5 ? 1 : -1, w = h + s * rnd(off0, off1), d = rnd(a, b), q = W.standNear(p.pos.x - Math.sin(w) * d, p.pos.z - Math.cos(w) * d, 0.5); if (!q) continue; const e = Math.hypot(q.x - p.pos.x, q.z - p.pos.z); if (e < a * 0.95 || this.glow(q.x, q.z) > dark) continue; if (los !== null && W.blocked(p.eye.x, p.eye.y, p.eye.z, q.x, 1.9, q.z, 'sight') === los) continue; if (los === true && !this.hides(q.x, q.z)) continue; return q; } return null; }
  put(x, z, yaw = this.toYou(x, z)) { this.pos.x = x; this.pos.z = z; this.pos.y = 0; this.yaw = yaw; this.route = null; this.body.land(x, z, yaw); }
  toYou(x, z) { const p = this.G.player.pos; return Math.atan2(p.x - x, p.z - z); }
  go(x, z, speed, dt) { const p = this.pos; if (!this.route || (this.routeT -= dt) < 0 && Math.hypot(this.rx - x, this.rz - z) > 0.6) { this.route = this.world.path(p.x, p.z, x, z); this.ri = 1; this.routeT = 0.5; this.rx = x; this.rz = z; } const r = this.route; if (!r) return false; let left = speed * dt; while (left > 0 && this.ri < r.length) { const q = r[this.ri], d = Math.hypot(q.x - p.x, q.z - p.z); if (d <= left) { p.x = q.x; p.z = q.z; left -= d; this.ri++; } else { p.x += (q.x - p.x) / d * left; p.z += (q.z - p.z) / d * left; left = 0; } } return this.ri < r.length; }
  footfall(f) { if (this.fade > 0.9 || this.act.kind === 'hand' || this.state === 'grab' || this.act.kind === 'over') return; this.snd('dark_step', { pos: V(f.b.x, 0.05, f.b.z), gain: 0.55 }); }
  away(secs) { this.act = { kind: 'away', t: 0, dur: secs }; }
  withdraw(secs = rnd(2.5, 5)) { this.unblink(); if (this.act.kind === 'gone' || this.act.kind === 'away') return; const a = this.toYou(this.pos.x, this.pos.z) + Math.PI, W = this.world; let to = null; for (const k of [0, 0.5, -0.5, 1, -1]) { const q = W.standNear(this.pos.x + Math.sin(a + k) * 3, this.pos.z + Math.cos(a + k) * 3, 0.6); if (q && W.path(this.pos.x, this.pos.z, q.x, q.z)) { to = q; break; } } this.act = { kind: 'gone', t: 0, dur: 0.75, then: secs, to, hand: this.act.kind === 'peek' }; this.route = null; }
  bend(o) { Object.assign(this.body.w, { drop: 0, lean: 0.10, side: 0, tw: 0, nk: 0.14, hd: 0.18, hy: 0, hr: 0, sway: 1 }, o); }
  // turn the head to the player, and the rest of it slowly after
  face2(dt, rate = 1.2) { const w = wrap(this.toPlayer() - this.yaw), b = this.body.w; this.yaw += w * (1 - Math.exp(-rate * dt)); b.hy = clamp(wrap(this.toPlayer() - this.yaw), -1.2, 1.2); }
  // the lamp nearest to it goes out first, as long as it is not yours and not the only other one
  dowse(x, z) { if (this.guest || !this.level) return; const on = this.isles.filter(i => i.on && !i.dying && i !== this.here), n = on.filter(i => i.lamp && Math.hypot(i.x - x, i.z - z) < 4.6).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (n && on.length > 1) { this.set(n, false); this.relight(); } }
  stand(q, dur, o = {}) { if (this.state !== 'cameo') this.dowse(q.x, q.z); this.put(q.x, q.z); this.burn = 0; this.act = { kind: 'stand', t: 0, dur, hr: rnd(-0.35, 0.35), low: Math.random() < 0.25, ...o }; this.bend({ hr: this.act.hr, ...(this.act.low ? { drop: 0.62, lean: 0.55, nk: -0.3, hd: -0.2 } : {}) }); this.body.hang(); this.body.land(q.x, q.z, this.yaw); }
  // Round a door frame: it stands behind the wall, one hand on the frame. The fingers come one after the other, then half of the head
  findGate(max = 9, view = true, face = 0) {      // face: how squarely the wall round it must be turned to you, 0..1
    const p = this.G.player, W = this.world, c = []; for (const g of this.gates) { const d = g.id && W.doors[g.id]; if (d && (d.k < 0.75 || d.hidden)) continue; const m = (g.u0 + g.u1) / 2, X1 = g.axis === 'x', gx = X1 ? m : g.at, gz = X1 ? g.at : m, D = Math.hypot(gx - p.pos.x, gz - p.pos.z); if (D < 3 || D > max || view && this.seen(gx, 1.6, gz) < 0.2) continue; const s = Math.sign((X1 ? p.pos.z : p.pos.x) - g.at) || 1; if (Math.abs((X1 ? p.pos.z : p.pos.x) - g.at) < Math.max(0.7, D * face)) continue;
      for (const e of g.id ? [1] : [-1, 1]) { const u = (e < 0 ? g.u0 : g.u1) + e * 0.36, n = g.at - s * 0.42, x = X1 ? u : n, z = X1 ? n : u, q = W.standNear(x, z, 0.3); if (!q || Math.sign((X1 ? q.z : q.x) - g.at) === s || this.glow(q.x, q.z) > 0.10) continue; c.push({ g, e, s, x: q.x, z: q.z, u: e < 0 ? g.u0 : g.u1, D }); } } return c.length ? pick(c) : null;
  }
  peek(q, dur, sw = null) {
    const X1 = q.g.axis === 'x', { e, s } = q, y = sw ? 1.46 : P.DOOR_H - rnd(0.22, 0.6), out = X1 ? V(0, 0, s) : V(s, 0, 0), wall = X1 ? V(e, 0, 0) : V(0, 0, e), at = (X1 ? V(q.u, y, q.g.at) : V(q.g.at, y, q.u)).addScaledVector(wall, -0.024).addScaledVector(out, -0.02); this.put(q.x, q.z, X1 ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2)); this.burn = 0;
    // which hand is on the side of the opening, looking the way it looks
    const left = V(1, 0, 0).applyAxisAngle(Y, this.yaw), h = left.dot(wall) < 0 ? 'L' : 'R'; this.act = { kind: 'peek', t: 0, dur, h, at, out, wall, side: h === 'L' ? 1 : -1, tap: 0, sw }; this.bend({ drop: 0.24, lean: 0.2, nk: 0, hd: 0 }); this.act.x = q.x; this.act.z = q.z; this.body.hang(); this.body.arm[h].curl = [0, 0, 0, 0, 0]; this.body.land(q.x, q.z, this.yaw); this.fade = 0;
  }
  // both hands past the player's head, into the edge of the picture. c: how far they have come
  over(dt, k, one = false) {
    const G = this.G, C = G.camera, p = G.player, y = wrap(p.look.yaw + Math.PI), cam = (x, y, z) => C.localToWorld(V(x, y, z)), dir = (x, y, z) => V(x, y, z).transformDirection(C.matrixWorld); this.yaw = y; this.pos.x = p.pos.x + Math.sin(p.look.yaw) * 0.62; this.pos.z = p.pos.z + Math.cos(p.look.yaw) * 0.62; this.bend({ drop: 0.12, lean: 0.42, nk: 0.3, hd: 0.3, sway: 0.4 }); const T = this.age;
    for (const s of one ? [one] : ['L', 'R']) { const m = s === 'L' ? -1 : 1, e = ss(0, 1, k) - 0.05 * Math.sin(T * 1.3 + m), A = one ? this.body.reach(s, 1, { at: cam(m * (0.40 + 0.2 * (1 - k)), -0.055 - 0.1 * (1 - k), -0.10), d: dir(-m * 0.24, -0.20, -1), p: dir(-m * 0.25, -1, 0.1), curl: [0.42, 0.40, 0.44, 0.5, 0.3], rate: 9, fr: 5, spread: 0.7 }) : this.body.reach(s, 1, { at: cam(m * lerp(0.98, 0.40, e), lerp(-0.20, 0.10, e) + m * 0.03, -0.26), d: dir(-m * lerp(0.05, 0.55, e), 0.12, -1), p: dir(-m, -0.1, -0.35), curl: [0.18 + 0.2 * e, 0.22 + 0.2 * e, 0.28 + 0.2 * e, 0.34 + 0.2 * e, 0.1], rate: 12, fr: 5, spread: 1 }); void A; }
  }
  // ---------- what it does with what you do ----------
  // where you stood longest under the last lamp, and how. When that lamp is out and you look back, somebody stands there as you did
  remember(dt) {
    const p = this.G.player, R = this.still2; if (this.lit && this.here && p.moving < 0.15) { if (!R || Math.hypot(R.x - p.pos.x, R.z - p.pos.z) > 0.5) this.still2 = { x: p.pos.x, z: p.pos.z, t: 0, i: this.here }; const Q = this.still2; Q.t += dt; Q.yaw = p.look.yaw; Q.low = p.stance !== 'stand'; if (Q.t > 2.2) this.stood = Q; }
  }
  ploy(sign = false) {
    const H = this.had, L = [() => H.place < 3 && this.takePlace(), () => H.touch < 1 && this.touch(), () => H.corner < 3 && (this.lit || !this.hunting) && this.corner()]; if (!sign && Math.random() < 0.5) L.push(L.shift()); for (const f of L) if (f()) return true; return false;
  }
  takePlace() {
    const S = this.stood, p = this.G.player, W = this.world; if (!S || this.guest || S.i.on && !S.i.dying || Math.hypot(S.x - p.pos.x, S.z - p.pos.z) < 5.2 || Math.hypot(S.x - p.pos.x, S.z - p.pos.z) > 14 || this.glow(S.x, S.z) > 0.09 || this.seen(S.x, 1.5, S.z) > 0) return false; const q = W.standNear(S.x, S.z, 0.5); if (!q || Math.max(this.glow(q.x, q.z), this.glow(q.x, q.z, 1.9)) > 0.05) return false;
    this.put(q.x, q.z, wrap(S.yaw + Math.PI)); this.act = { kind: 'place', t: 0, s: 0, un: 0, n: this.had.place, yaw: this.yaw }; this.stood = null; this.burn = 0; this.bend({ drop: S.low ? 0.62 : 0.1, lean: S.low ? 0.5 : 0.06, nk: S.low ? -0.2 : 0.04, hd: 0.04, sway: 0.3 }); this.body.hang(); const d = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), l = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.body.reach('L', 1, { at: V(q.x, S.low ? 0.95 : 1.26, q.z).addScaledVector(d, 0.42).addScaledVector(l, 0.2), d: d.clone(), p: l.clone().negate(), curl: [1.1, 1.15, 1.2, 1.25, 0.8] }); this.body.land(q.x, q.z, this.yaw); this.fade = 0; return true;      // one hand held out, closed round a torch that is not there
  }
  placeStep(A, dt) {
    const v = this.seen(this.pos.x, 1.6, this.pos.z), B = this.body, b = this.beam(this.pos.x, 1.5, this.pos.z); if (v > 0.15) { A.s += dt; A.un = 0; } else A.un += dt; this.burn = clamp(this.burn + dt * (b > 0.12 ? 0.35 + 0.8 * b : -0.4), 0, 1); if (A.s > 0 && !A.said) { A.said = 1; this.had.place++; }
    if (A.s > 0.9) B.w.hy = clamp(wrap(this.toPlayer() - this.yaw), -1.35, 1.35); if (A.s > 1.6 && A.n) B.w.hr = 0.45;      // first it only looks round. The next time the head also tips over
    if (A.s > 2.2 && !A.open) { A.open = 1; this.body.arm.L.to = [0.05, 0, 0.05, 0.1, 0.05]; this.snd('dark_breath', { pos: V(this.pos.x, 1.9, this.pos.z), gain: 0.6 }); }      // and the hand opens
    if (this.burn >= 1 || this.glow(this.pos.x, this.pos.z) > 0.16 || this.distance() < 2.2) return void this.withdraw(); if (A.s > 0.3 && A.un > 0.5 || A.t > 16) return void ((this.fade = 1), this.body.hang(), this.away(rnd(2, 4)));
    if (A.s > 3.4 && this.hunting && !this.lit) { this.act = { kind: 'stand', t: 0, dur: 9, hr: 0.2, low: false, come: true }; this.body.hang(); return; } return { fade: this.shy(), pale: 0.006, give: 0.6 };
  }
  // A hand comes round a door frame, feels its way along the wall, finds the switch, and one of the lamps goes out. Never the one you stand under. Hold the torch on the hand and it lets go
  touch() {
    const p = this.G.player, e = p.eye, L = this.isles.filter(i => i.on && !i.dying && i.lamp && i !== this.here && Math.hypot(i.x - p.pos.x, i.z - p.pos.z) > 3.2 && Math.hypot(i.x - p.pos.x, i.z - p.pos.z) < 12 && !this.world.blocked(e.x, e.y, e.z, i.x, 2.3, i.z)); if (!L.length || !this.lit && this.hunting || this.here && this.here.left < 9) return false;
    const g = this.findGate(5.8, true, 0.4); if (!g) return false; const i = L.sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0]; if (Math.hypot(i.x - g.x, i.z - g.z) > 11) return false; this.peek(g, 7, i); this.had.touch++; return true;
  }
  // The one dark corner of the room you are in. It has its back to you and does nothing, for as long as you look. Later it stands there again, the other way round. The third time the corner is empty
  corner() {
    const p = this.G.player, W = this.world, r = P.roomAt(p.pos.x, p.pos.z), n = this.had.corner; if (!r || ['corridor', 'passage', 'exit', 'toilets'].includes(r.id)) return false;
    if (n === 2) { const c = this.cornerAt; if (!c || c.r !== r.id || this.seen(c.x, 1.6, c.z) > 0.1 || Math.hypot(c.x - p.pos.x, c.z - p.pos.z) < 3) return false; this.act = { kind: 'corner', n, t: 0, s: 0, un: 0 }; this.pos.x = c.x; this.pos.z = c.z; this.fade = 1; return true; }
    const C = []; for (const [cx, cz] of [[r.x0, r.z0], [r.x1, r.z0], [r.x0, r.z1], [r.x1, r.z1]]) { const sx = Math.sign((r.x0 + r.x1) / 2 - cx), sz = Math.sign((r.z0 + r.z1) / 2 - cz), q = W.standNear(cx + sx * 0.5, cz + sz * 0.5, 1); if (!q) continue; const d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z), g = this.glow(q.x, q.z); if (d < 5 && (d < 3.4 || r.id === 'office') || d > 12 || g > 0.2 || this.seen(q.x, 1.7, q.z) > 0 || this.beam(q.x, 1.5, q.z) > 0 || W.blocked(p.eye.x, p.eye.y, p.eye.z, q.x, 1.8, q.z, 'sight')) continue; if (g > 0.03 && this.shows(q.x, q.z) > 0.85) continue; C.push({ ...q, g, r: r.id, yaw: Math.atan2(cx - q.x, cz - q.z) }); }
    if (!C.length) return false; const c = C.sort((a, b) => a.g - b.g)[0]; this.put(c.x, c.z, n ? this.toYou(c.x, c.z) : c.yaw); this.cornerAt = c; this.act = { kind: 'corner', n, t: 0, s: 0, un: 0 }; this.dowse(c.x, c.z); this.burn = 0; this.bend(n ? { nk: 0.1, hd: 0.3, hr: 0.35, sway: 0 } : { lean: 0.14, nk: 0.5, hd: 0.45, sway: 0.15 }); this.body.hang(); this.body.land(c.x, c.z, this.yaw); this.fade = 0; return true;
  }
  cornerStep(A, dt) {
    const v = this.seen(this.pos.x, 1.7, this.pos.z); if (v > 0.2) { A.s += dt; A.un = 0; } else A.un += dt; if (A.s > 0.25 && !A.said) { A.said = 1; if (A.n < 2) this.had.corner++; }
    if (A.n === 2) { if (A.s > 1.1) { this.had.corner++; this.snd('dark_breath', { pos: this.nape(), gain: 1 }); this.stutL = this.stut = 0.5; return void this.away(rnd(5, 8)); } return A.t > 25 ? void this.away(4) : { fade: 1, hard: 1 }; }
    if (this.distance() < 2.6) return void this.withdraw(rnd(5, 9)); if (A.s > 0.5 && A.un > 0.6 || A.t > 30 && A.un > 0.5) return void ((this.fade = 1), this.away(rnd(5, 9))); if (A.n) this.body.w.hy = clamp(wrap(this.toPlayer() - this.yaw), -1, 1); return { fade: this.shy(), pale: 0.003, give: 0.6 };
  }
  // Every hunt shows you once, early, what is hunting: whoever keeps under the lamps must have seen it too. First it waits until you stand well and look somewhere; the longer that takes the less it asks. A stage whose hunt went by without it still owes it to you
  early(dt) {
    const H = this.had, G = this.G, K = this.act.kind, h = this.hunting, y = G.player.look.yaw; this.sinceT = CLOSE.includes(K) ? 0 : (this.sinceT ?? 9) + dt; if (h) this.huntT = (this.huntT || 0) + dt; const T = h ? this.huntT : 6;
    this.felt = Math.max(0, (this.felt || 0) + clamp((h && T > 2 ? 0.34 : 0) - (this.felt || 0), -0.05 * dt, 0.12 * dt)); if ((this.glT = (this.glT || 0) - dt) > 0) return; this.glT = 0.2; const turn = Math.abs(wrap(y - (this.glY ?? 9))); this.glY = y;
    if (!(h ? !this.seenYet && T > 4 : this.owed && this.state === 'quiet') || this.sinceT < 5 || ['over', 'peek', 'slip', 'blink'].includes(K)) return; const left = this.here?.left ?? 99, ok = T > 12 ? this.m < 0.55 && turn < 0.35 : this.m < 0.2 && this.lit && left > (T > 7 ? 3 : 7) && turn < (T > 7 ? 0.2 : 0.1);
    if (ok && this.glimpse()) { this.seenYet = true; this.felt = 0.62; }
  }
  // every lamp round here at once, off or on again. They are only switched: which of them is safe does not change
  all(on, rate) { const A = this.act, p = this.G.player.pos; if (!this.level && !on) { A.own = this.world.lamps.filter(l => l.goal > 0 && !l.dead && Math.hypot(l.x - p.x, l.z - p.z) < 15).map(l => [l, { goal: l.goal, rate: l.rate, flicker: l.flicker, dead: l.dead }]); for (const [l] of A.own) Object.assign(l, { dead: true, goal: 0, rate, flicker: 0 }); return void this.relight(); }      // before the first thing is given back the lamps are not its own: they are only borrowed
    if (A.own && on) { for (const [l, o] of A.own) Object.assign(l, o); A.own = null; return; }
    if (!on) A.all = this.isles.filter(i => i.on && !i.dying && i.lamp && Math.hypot(i.x - p.x, i.z - p.z) < 15); for (const i of A.all || []) if (on ? i.on && !i.dying : true) Object.assign(i.lamp, { goal: on ? this.glowOf(i) : 0, rate, flicker: 0 }); if (!on) this.relight(); else A.all = null; }
  // You have found a light and stopped. It fails three times, and each time somebody stands in front of you, nearer. When it burns there is nobody. After the third time it holds on for ten seconds or so and then flickers out as they all do: that is the time you have
  gutter(i) {
    const p = this.G.player, W = this.world, e = p.eye, D = this.G.settings.calm ? [6.6, 2.7] : [7, 4.5, 2.4]; let L = null; for (const o of [0, 0.2, -0.2, 0.42, -0.42, 0.65, -0.65]) { const w = p.look.yaw + o, at = D.map(d => W.standNear(p.pos.x - Math.sin(w) * d, p.pos.z - Math.cos(w) * d, 0.45)); if (at.every((q, k) => q && Math.abs(Math.hypot(q.x - p.pos.x, q.z - p.pos.z) - D[k]) < 0.6 && !W.blocked(e.x, e.y, e.z, q.x, 1.5, q.z, 'sight'))) { L = at; break; } } if (!L) return false;
    this.unblink(); this.act = { kind: 'gutter', t: 0, i, L, k: -1, off: false, T: this.G.settings.calm ? [[0.5, 1.3], [3, 4]] : [[0.4, 0.95], [1.9, 2.5], [3.5, 4.35]] }; this.fade = 1; this.burn = 0; this.body.hang(); return true;
  }
  // a free place d metres in front of the player, as near the middle of the picture as can be had
  ahead(d) { const p = this.G.player, e = p.eye, W = this.world; for (const o of [0.12, -0.12, 0.3, -0.3, 0.5, -0.5]) for (const k of [1, 0.85, 1.2]) { const w = p.look.yaw + o, q = W.standNear(p.pos.x - Math.sin(w) * d * k, p.pos.z - Math.cos(w) * d * k, 0.4); if (q && Math.hypot(q.x - p.pos.x, q.z - p.pos.z) > 1.8 && !W.blocked(e.x, e.y, e.z, q.x, 1.7, q.z, 'sight')) return q; } return null; }
  gutterStep(A, dt) {
    const k = A.T.findIndex(w => A.t >= w[0] && A.t < w[1]), l = A.i.lamp, at = V(l.x, 2.5, l.z), calm = this.G.settings.calm; if (!A.i.on || A.i.dying) { this.unblink(); return; }
    if (k >= 0 && k !== A.k) { A.k = k; A.off = true; this.all(false, calm ? 9 : 60); { const n = this.ahead(calm ? [6.6, 2.7][k] : [7, 4.5, 2.4][k]); if (n) A.L[k] = n; } this.snd('panel_off', { pos: at, gain: 0.8 }); const q = A.L[k]; if (this.G.player && Math.hypot(q.x - this.G.player.pos.x, q.z - this.G.player.pos.z) > 1.7) { this.put(q.x, q.z); this.bend(k === A.L.length - 1 ? { drop: 0.16, lean: 0.34, nk: 0.05, hd: -0.12, hr: 0.42, sway: 0 } : { hr: 0.1 * k, sway: 0, nk: 0.2, hd: 0.2 }); this.body.land(q.x, q.z, this.yaw); A.show = true; if (k) this.snd('dark_step', { pos: V(q.x, 0.05, q.z), gain: 0.5 + 0.2 * k }); } else A.show = false; }
    else if (k < 0 && A.off) { A.off = false; this.all(true, calm ? 9 : 45); this.snd('panel_on', { pos: at, gain: 0.6 }); if (A.k === A.L.length - 1) { A.i.left = clamp(A.i.left, 6, 13); this.fade = 1; return void this.away(rnd(3, 5)); } }
    return { fade: A.off && A.show ? 0 : 1, hard: 1, pale: 0.0034, give: 0.35 };
  }
  // The light drops for a second and a half and somebody is there, two or three metres ahead, at something of its own. Another thing in every hunt: it crosses, it stands with its back to you, it crouches, it bends down to look
  glimpse() {
    const p = this.G.player, H = this.had, n = H.glimpse || 0; if (n > this.level) return false;      // four ways, and none of them twice: one is kept for every stage to come
    const q = this.ahead([2.8, 2.6, 2.7, 2.2][n]); if (!q || Math.hypot(q.x - p.pos.x, q.z - p.pos.z) > 4) return false; H.glimpse = (H.glimpse || 0) + 1; this.unblink(); const t = this.toYou(q.x, q.z), A = this.act = { kind: 'glimpse', t: 0, n, off: true, x: q.x, z: q.z, sx: Math.cos(t), sz: -Math.sin(t), s: Math.random() < 0.5 ? 1 : -1 };
    this.put(q.x, q.z, n === 0 ? Math.atan2(A.sx * A.s, A.sz * A.s) : n === 1 ? t + Math.PI : t); this.bend([{ lean: 0.24, nk: 0.24, hd: 0.2, sway: 0.4 }, { lean: 0.1, nk: 0.45, hd: 0.4, sway: 0 }, { drop: 0.62, lean: 0.55, nk: -0.3, hd: -0.2, sway: 0 }, { drop: 0.3, lean: 0.5, nk: -0.05, hd: -0.1, hr: 0.5, sway: 0 }][n]); this.body.hang(); this.body.land(q.x, q.z, this.yaw); this.fade = 1; this.burn = 0; this.all(false, this.G.settings.calm ? 9 : 60); this.snd('panel_off', { pos: V(p.pos.x, 2.5, p.pos.z), gain: 0.7 }); return true;
  }
  glimpseStep(A, dt) {
    const p = this.G.player.pos, d = Math.hypot(this.pos.x - p.x, this.pos.z - p.z); if (d < 2.1) { const k = (2.1 - d) / d, x = (this.pos.x - p.x) * k, z = (this.pos.z - p.z) * k, a = this.pos.x + x, b = this.pos.z + z, q = this.world.standNear(a, b, 0.3); if (q && Math.hypot(q.x - a, q.z - b) < 0.15) { this.pos.x = a; this.pos.z = b; A.x += x; A.z += z; } else if (d < 1.5) A.t = 9; } const see = this.seen(this.pos.x, 1.4, this.pos.z) > 0.1; if (see) { A.v = (A.v || 0) + dt; A.no = 0; } else if ((A.no = (A.no || 0) + dt) > 0.12 && (A.re = (A.re || 0)) < 3) { const q = this.ahead(2.6); A.no = 0; if (q) { A.re++; const t = this.toYou(q.x, q.z); A.x = q.x; A.z = q.z; A.sx = Math.cos(t); A.sz = -Math.sin(t); A.t0 = A.t; this.put(q.x, q.z, A.n === 0 ? Math.atan2(A.sx * A.s, A.sz * A.s) : A.n === 1 ? t + Math.PI : t); } }      // you looked elsewhere: it is there too
    if (A.v > 1) { this.had.gl[this.level] = 1; this.owed = false; }      // you walk on: it stays as far ahead, or it is over
    if (A.n === 0) { const k = (A.t - (A.t0 || 0) - 0.85) * 1.1 * A.s, x = A.x + A.sx * k, z = A.z + A.sz * k, q = this.world.standNear(x, z, 0.3); if (q && Math.hypot(q.x - x, q.z - z) < 0.15) { this.pos.x = x; this.pos.z = z; } } else if (A.n === 1 && A.t > 0.8) { this.body.w.hy = 1.25 * A.s; this.body.w.hr = -0.2 * A.s; }
    if (A.v > 1.45 || A.t > 3) { A.off = false; this.all(true, this.G.settings.calm ? 9 : 45); this.snd('panel_on', { pos: V(this.G.player.pos.x, 2.5, this.G.player.pos.z), gain: 0.5 }); this.fade = 1; this.steps = 7; return void this.away(rnd(5, 8)); } return { fade: A.t > 0.15 ? 0 : 1, hard: 1, pale: 0.0066, give: 0.35 };
  }
  // The light goes, and somebody walks by, close enough to touch, from behind you, going where you are going. It takes no notice of you. Then it stops, and thinks of something
  pass(i) {
    const p = this.G.player, W = this.world, e = p.eye, y = p.look.yaw, fx = -Math.sin(y), fz = -Math.cos(y); for (const s of Math.random() < 0.5 ? [1, -1] : [-1, 1]) for (const w of [0.72, 0.9]) { const at = d => ({ x: p.pos.x + fx * d - fz * w * s, z: p.pos.z + fz * d + fx * w * s }), L = [-1.3, 0, 1.6, 3.2, 4.6].map(d => { const a = at(d), q = W.standNear(a.x, a.z, 0.4); return q && Math.hypot(q.x - a.x, q.z - a.z) < 0.3 && a; }); if (L.some(q => !q) || W.blocked(e.x, 1.2, e.z, L[4].x, 1.2, L[4].z, 'solid')) continue;
      this.unblink(); let far = 4.6; while (far < 11) { const a = at(far + 0.7), q = W.standNear(a.x, a.z, 0.4); if (!q || Math.hypot(q.x - a.x, q.z - a.z) > 0.3 || W.blocked(L[4].x, 1.2, L[4].z, a.x, 1.2, a.z, 'solid')) break; far += 0.7; }
      this.act = { kind: 'pass', t: 0, i, a: L[0], x: p.pos.x, z: p.pos.z, fx, fz, far, d: -1.3, s, off: true }; this.put(L[0].x, L[0].z, Math.atan2(fx, fz)); this.bend({ lean: 0.2, nk: 0.24, hd: 0.22, sway: 0.4 }); this.body.hang(); this.body.land(L[0].x, L[0].z, this.yaw); this.fade = 1; this.burn = 0; this.all(false, this.G.settings.calm ? 7 : 40); this.snd('panel_off', { pos: V(i.x, 2.5, i.z), gain: 0.8 }); return true; }
    return false;
  }
  passStep(A, dt) {
    const B = this.body, p = this.G.player.pos, you = (p.x - A.x) * A.fx + (p.z - A.z) * A.fz; if (!A.i.on || A.i.dying) return void this.unblink(); if (A.t > 0.35 && !A.h) { A.h = 1; this.snd('dark_breath', { pos: V(A.a.x, 1.8, A.a.z), gain: 0.9 }); }
    const to = Math.min(A.far, you - 1.3 + 1.7 * Math.max(0, A.t - 0.6)), v = Math.max(0, Math.min(to - A.d, dt * 3.6)); A.d += v; this.pos.x = A.a.x + A.fx * (A.d + 1.3); this.pos.z = A.a.z + A.fz * (A.d + 1.3);
    if (A.t > 3.7) { B.w.hy = 1.25 * A.s; B.w.hr = -0.25 * A.s; }      // over its shoulder
    if (A.t > 4.9 || A.t > 2.6 && this.distance() < 1) { A.off = false; this.all(true, 30); this.snd('panel_on', { pos: V(A.i.x, 2.5, A.i.z), gain: 0.6 }); this.fade = 1; return void this.away(rnd(3, 5)); } return { fade: A.t > 0.4 ? 0 : 1, hard: A.t < 0.45, pale: 0.0052, give: 0.35 };
  }
  // The last lamp sinks to a glimmer. From behind, over your shoulder, a hand comes round in front of your face, slowly, as one shuts somebody's eyes; and it stops short of them. Turn, or take a step, and it was never there
  hand(i) {
    const p = this.G.player; if (p.moving > 0.15) return false; this.unblink(); this.act = { kind: 'hand', t: 0, i, x: p.pos.x, z: p.pos.z, y: p.look.yaw, s: Math.random() < 0.5 ? 'L' : 'R' }; this.fade = 1; this.burn = 0; this.body.hang(); Object.assign(i.lamp, { goal: 0.05, rate: 1.6, flicker: 0.15 }); this.dim = 1; this.snd('panel_off', { pos: V(i.x, 2.5, i.z), gain: 0.35 }); return true;
  }
  handStep(A, dt) {
    const G = this.G, C = G.camera, p = G.player, m = A.s === 'L' ? -1 : 1, t = A.t, cam = (x, y, z) => C.localToWorld(V(x, y, z)), dir = (x, y, z) => V(x, y, z).transformDirection(C.matrixWorld); if (!A.i.on || A.i.dying) return void this.unblink();
    if (!A.end && t > 1 && (Math.abs(wrap(p.look.yaw - A.y)) > 0.5 || Math.hypot(p.pos.x - A.x, p.pos.z - A.z) > 0.7 || t > 5)) { A.end = t; this.snd('dark_breath', { pos: this.nape(), gain: 1 }); } if (t < 1) { A.x = p.pos.x; A.z = p.pos.z; A.y = p.look.yaw; }
    const u = A.end ? 1 - ss(0, 0.5, t - A.end) : 1, e = ss(1.1, 3.4, t) * u; this.over(dt, 0); const c = [0, 1, 2, 3].map(k => lerp(0.15, 0.42, ss(2.6 + k * 0.2, 3.5 + k * 0.2, t)) + 0.02 * Math.sin(t * 7 + k)); this.body.hang();
    this.body.reach(A.s, 1, { at: cam(m * lerp(0.8, 0.27, e), lerp(-0.30, -0.05, e), lerp(-0.22, -0.33, e)), d: dir(-m * lerp(0.3, 0.95, e), 0.3, -0.35), p: dir(-m * 0.3, -0.05, 0.95), curl: [...c, 0.2], rate: 14, fr: 8, spread: 0.7 }); this.key.set(m * 0.30, 0.26, -0.5, 0.10 * e * Math.sqrt(this.gainUp)); if (!A.b && t > 1.2) { A.b = 1; this.snd('dark_near', { pos: this.nape(), gain: 0.6 }); }
    if (A.end && t > A.end + 0.6) { Object.assign(A.i.lamp, { goal: this.glowOf(A.i), rate: 3, flicker: 0 }); this.fade = 1; this.body.hang(); return void this.away(rnd(4, 7)); } return { fade: t < 1 ? 1 : 0, hard: 1, pale: 0.002, give: 0 };
  }
  think() {      // what next? Called when it is nowhere
    const M = this.m, lit = this.lit, q = this.loose; if (!q && this.level && Math.random() < 0.3 && (this.lit || M < 0.2)) return this.away(rnd(8, 16)); if (!this.guest && Math.random() < 0.7 && this.ploy()) return;
    if (Math.random() < (this.guest ? 0.25 : 0.5)) { const g = this.findGate(); if (g) return this.peek(g, rnd(5, 9)); }
    if (lit) { const s = q && this.spot(5.3, 7.5, 0.3, 1.0, { dark: 0.10 }) || this.spot(5.3, 10, 0.15, 0.75); if (s) return this.stand(s, rnd(7, 14), { edge: true }); }
    else { const s = this.spot(lerp(7, 5.3, M), lerp(11, 7.5, M), 0.25, 0.8); if (s) return this.stand(s, this.guest ? 20 : rnd(4, 7), { come: q }); }
    if (this.guest && this.outT > 5) { const s = this.spot(5.3, 11, 0.9, 2.8, { los: null }); if (s) return this.stand(s, 24, { come: true }); }      // out of the picture then: its steps are heard
    this.away(rnd(1, 2.5));
  }
  mind(dt) {
    const A = this.act, G = this.G, p = G.player, B = this.body; A.t += dt; let fade = 1, pale = 0.0052, give = 1;
    if (this.m > 0.76 && !this.lit && this.loose && A.kind !== 'over') { this.act = { kind: 'over', t: 0, dur: 9 }; this.fade = 1; this.snd('dark_near', { pos: this.nape(), gain: 0.9 }); return; }
    const step = this[A.kind + 'Step']; if (step && A.kind !== 'blink') { const q = step.call(this, A, dt); if (this.act === A && q) { this.fade = q.hard ? q.fade : damp(this.fade, q.fade, q.fade > this.fade ? 14 : 2.4, dt); this.pale = q.pale ?? pale; this.give = q.give ?? 1; } return; }
    if (A.kind === 'away') { if (A.t > A.dur && (this.loose || this.level > 0 && !this.guest)) this.think(); }
    else if (A.kind === 'stand') {
      const b = this.beam(this.pos.x, A.low ? 0.9 : 1.75, this.pos.z), d = this.distance(); fade = this.shy(); give = 0.6; this.face2(dt, A.edge ? 1.6 : 0.8); this.burn = clamp(this.burn + dt * (b > 0.12 ? 0.35 + 0.5 * b : -0.15), 0, 1); if (fade > 0.6) A.lost = (A.lost || 0) + dt; else if (A.lost > 0.35) { A.lost = 0; const D = lerp(4.2, 2.6, this.m); if (d > D + 0.6 && !this.lit && this.loose) { const t = this.toPlayer(), k = Math.min(1.1, d - D), q = this.world.standNear(this.pos.x + Math.sin(t) * k, this.pos.z + Math.cos(t) * k, 0.4); if (q && this.hides(q.x, q.z)) { this.put(q.x, q.z); this.fade = 1; } } }      // you look away again, and it is a step nearer
      if (this.burn > 0.35) { B.w.lean = -0.12; B.w.hr = A.hr + 0.3; }
      if (A.edge && this.here) { const k = ss(12, 1, this.here.left); B.w.lean = 0.1 + 0.3 * k; const s = A.hr > 0 ? 'L' : 'R', t = this.toPlayer(); B.reach(s, k * 0.95, { at: V(this.pos.x + Math.sin(t) * 0.95, 1.12, this.pos.z + Math.cos(t) * 0.95), d: V(Math.sin(t), -0.12, Math.cos(t)), p: V(0, -1, 0), curl: [0.1, 0.05, 0.08, 0.14, 0.05], spread: 1.2, rate: 2 }); if (this.hunting && d > 2.5 && !this.seen(this.pos.x, 1.8, this.pos.z)) { const q = this.world.standNear(p.pos.x - Math.sin(t) * 2.5, p.pos.z - Math.cos(t) * 2.5, 0.8); if (q && this.glow(q.x, q.z) < 0.09) this.go(q.x, q.z, 0.8, dt); } }
      if (A.come && !this.lit) { const D = lerp(5, 1.7, this.m), v = this.seen(this.pos.x, 1.8, this.pos.z); if (d > D && b < 0.1) this.go(p.pos.x, p.pos.z, v ? 0.7 : 2.4, dt); if (d > 14) return this.away(0.5); }
      if (this.burn >= 1) { this.m = Math.max(0, this.m - 0.12); this.snd('dark_whisper', { pos: V(this.pos.x, 1.9, this.pos.z), gain: 0.8 }); return this.guest ? this.leave(rnd(26, 42)) : this.withdraw(); }
      if (this.glow(this.pos.x, this.pos.z) > 0.16 || d < 1.3) return this.withdraw(); if (A.t > A.dur) return this.withdraw(rnd(3, 7));
    } else if (A.kind === 'peek') {
      fade = 0; give = 0.35; const h = A.h, b = this.beam(A.at.x + A.out.x * 0.1, A.at.y, A.at.z + A.out.z * 0.1), T = A.t, F = [3, 2, 1, 0].map((f, i) => ss(0.5 + i * 0.42, 0.72 + i * 0.42, T)), c = [0, 0, 0, 0, 0]; [3, 2, 1, 0].forEach((f, i) => { c[f] = 0.12 + 1.42 * F[i]; if (T > 0.72 + i * 0.42 && A.tap <= i) { A.tap = i + 1; this.snd('glass_tap', { pos: A.at, gain: 0.16, rate: 0.55 }); } }); c[4] = 0.5;
      B.reach(h, 1, { at: A.at.clone().addScaledVector(A.out, -0.06 * (1 - ss(0, 0.6, T))), d: A.out.clone().addScaledVector(Y, 0.10), p: A.wall, curl: c, fr: 16, rate: 12, out: -1.6 }); B.arm[h].flat = 0.12; if (A.sw) { const g = ss(2.7, 4.3, T), feel = 0.035 * Math.sin(T * 5) * ss(2.7, 3.2, T) * (1 - ss(4.1, 4.4, T)), push = ss(4.5, 4.62, T) * (1 - ss(4.75, 5, T)); if (g > 0) { const F = [0.12, lerp(1.5, 0.95, g), lerp(1.5, 1.15, g), lerp(1.5, 1.3, g), 0.5]; B.arm[h].flat = lerp(0.12, 0.8, g); B.reach(h, 1, { at: A.at.clone().addScaledVector(A.wall, 0.24 * g).addScaledVector(A.out, 0.135 * g - 0.03 * push).addScaledVector(Y, -0.12 * g + feel), d: A.out.clone().multiplyScalar(1 - g).addScaledVector(A.wall, g).addScaledVector(Y, 0.1 - 0.3 * g), p: A.wall.clone().multiplyScalar(1 - g).addScaledVector(A.out, -g), curl: F, fr: 14, rate: 12, out: -0.5, fwd: 1 }); }
        if (T > 4.6 && !A.done) { A.done = 1; this.snd('torch_click', { pos: A.at, gain: 1.1, rate: 0.62 }); if (A.sw.on && A.sw !== this.here) { this.set(A.sw, false); this.snd('panel_off', { pos: V(A.sw.x, 2.5, A.sw.z), gain: 0.9 }); this.sootT = 0; } } }
      const lean = A.sw ? ss(2.4, 3.6, T) * (1 - ss(5.1, 5.8, T)) : 0; if (A.sw) { const f = 0.24 * lean, k = f - (A.f || 0); A.f = f; this.pos.x += A.out.x * k; this.pos.z += A.out.z * k; }      // for the switch it has to lean into the opening: the arm comes round the frame, not through the wall
      const l = (A.sw ? 0 : 1) * ss(2.4, 4.4, T) * (1 - 0.8 * ss(0.2, 0.7, this.burn)); B.w.side = A.side * 0.34 * l;
      // half of the head comes out, no more: the rest of it moves along behind the wall to make it so
      { const q = B.p.head, c = Math.cos(this.yaw), n = Math.sin(this.yaw), hx = this.pos.x + c * q.x + n * q.z, hz = this.pos.z - n * q.x + c * q.z, now = (A.at.x - hx) * A.wall.x + (A.at.z - hz) * A.wall.z, own = (A.at.x - this.pos.x) * A.wall.x + (A.at.z - this.pos.z) * A.wall.z, go = clamp((A.sw ? lerp(-0.25, 0.30, lean) : lerp(-0.25, 0.012, l)) - now, -0.6, 0.6) * Math.min(1, dt * 3); if (own + go < (A.sw ? 0.4 : -0.13)) { this.pos.x -= A.wall.x * go; this.pos.z -= A.wall.z * go; } } B.w.hr = A.side * 0.12 * l; B.w.hy = clamp(wrap(this.toPlayer() - this.yaw), -0.9, 0.9);
      this.burn = clamp(this.burn + dt * (b > 0.2 ? (A.sw ? 0.3 : 0.9) + 0.7 * b : -0.5), 0, 1); if (this.burn >= 1 || A.t > (A.sw ? 5.9 : A.dur) || this.distance() < 1.5 || this.glow(this.pos.x, this.pos.z) > (A.sw ? 0.7 : 0.2)) { if (this.burn >= 1) this.m = Math.max(0, this.m - 0.08); A.off = (A.off || 0); this.act = { ...A, kind: 'slip', t: 0 }; this.snd('dark_whisper', { pos: A.at, gain: 0.45 }); }
    } else if (A.kind === 'slip') {      // finger by finger, quickly, and the hand is drawn back behind the wall
      fade = ss(0.35, 0.65, A.t); give = 0.35; const c = [0, 1, 2, 3].map(i => 1.54 - 1.35 * ss(i * 0.055, i * 0.055 + 0.13, A.t)); B.reach(A.h, 1, { at: A.at.clone().addScaledVector(A.out, -0.3 * ss(0.18, 0.5, A.t)), d: A.out.clone().addScaledVector(Y, 0.1), p: A.wall, curl: [...c, 0.4], fr: 30, rate: 20, out: -1.6 }); B.w.side = 0; if (A.t > 0.7) { B.arm[A.h].flat = undefined; B.hang(); this.fade = 1; return this.away(rnd(3, 7)); }
    } else if (A.kind === 'gone') { fade = ss(0.1, 0.75, A.t); B.w.lean = -0.1; B.w.sway = 0; B.hang(); if (A.to) this.go(A.to.x, A.to.z, 3.4, dt); if (A.t > A.dur) { this.fade = 1; return this.away(A.then); } }
    else if (A.kind === 'over') { fade = 0; give = 0; pale = 0.022; const k = ss(0.72, 0.95, this.m); this.over(dt, k); if (this.lit || !this.loose || this.m < 0.66) { this.over(dt, 0); if ((A.rel = (A.rel || 0) + dt) > 0.4) { B.hang(); this.fade = 1; return this.away(rnd(3, 6)); } } }
    this.fade = A.kind === 'over' ? Math.max(0, this.fade - dt * 5) : damp(this.fade, fade, fade > this.fade ? 14 : 2.4, dt); this.pale = pale; this.give = give;
  }
  // after the blackout the story holds the camera's gain down (pipe.top, log2). What little can be made out of it here has to stay as little, and not become nothing
  get gainUp() { return clamp(15 / 2 ** Math.min(4, this.G?.pipe?.top ?? 99), 1, 6); }
  // bounced light takes a moment to die away. Here the dark has to be there at once
  relight() { this.later.push([this.age + 0.12, () => { const g = this.G?.pipe?.gi; if (g) g.fresh = Math.max(g.fresh || 0, 24); }]); }
  nape() { const p = this.G.player; return V(p.eye.x + Math.sin(p.yaw) * 0.45, p.eye.y + 0.18, p.eye.z + Math.cos(p.yaw) * 0.45); }

  // ---------- how near it is ----------
  measure(dt) {
    const p = this.G.player, L = this.level || 1; if (this.lit || CLOSE.includes(this.act.kind)) { this.m = Math.max(0, this.m - dt * 0.34); return; } if (this.inDark < 0.9) return;
    if (this.hunting) { const T = lerp(17, 10, this.pressure) * [1, 1.25, 1.08, 1][L]; let r = 1 / T; if (!p.torchOn) r *= 1.55; if (p.noise > 0.5) r *= 1.12; if (this.light > 0.06) r *= 0.6; if (this.act.kind === 'over' && this.m > 0.9) r *= 0.8; this.m += r * dt; if (this.m >= 1) { this.m = 1; this.catch(); } }
    else { const cap = [0, 0.3, 0.42, 0.5][this.level]; this.m = this.m > cap ? this.m - dt * 0.1 : Math.min(cap, this.m + dt / 30); }
  }
  // the torch: weaker from stage to stage, and it stutters when it is near
  torch(dt) {
    const p = this.G.player, calm = this.G.settings.calm; if (this.black) { p.interference = this.dim = 1; return; } if (this.act.kind === 'hand') { this.dim = damp(this.dim, 0.93, 3, dt); p.interference = this.dim; return; } if (this.stut > 0) this.stut -= dt; else if ((this.hunting || this.level) && p.torchOn && (this.nextStut -= dt * (0.6 + 1.6 * this.m)) < 0) { this.stutL = this.stut = rnd(0.35, 0.6 + 0.5 * this.level * 0.5); this.nextStut = rnd(9, 18); if (this.hunting && !this.lit && this.act.kind === 'away' && Math.random() < 0.6) this.jump = true; }
    const base = WEAK[this.level] + 0.14 * this.m; let k = 0; if (this.stut > 0) { const a = this.stutL - this.stut; k = calm ? 0.75 * Math.sin(Math.PI * a / this.stutL) : Math.sin(a * 53) * Math.sin(a * 21 + 1) > -0.25 ? 0.97 : 0.4; }
    this.dim = this.stut > 0 && !calm ? k : damp(this.dim, k, 12, dt); p.interference = clamp(Math.max(base, this.dim)); if (this.jump && this.stut <= 0.08) { this.jump = false; const s = this.spot(5.2, 7.5, 0.08, 0.4); if (s) { this.stand(s, 3); this.fade = 0; this.burn = 0.3; this.snd('dark_near', { pos: V(s.x, 1.8, s.z), gain: 0.9 }); } }
  }
  picture(dt) {
    const G = this.G, fx = G.fx, a = G.audio; let m = this.guest ? this.m : Math.max(this.m, this.felt || 0);      // under a lamp it cannot have you, and still you feel that it is there
    if (this.guest) a.set('dark_close', this.out ? 0.7 * ss(0.4, 0.95, m) : 0); else if (this.state !== 'grab') { const on = m > 0.02 || this.hunting; if (on || this.used) { this.used = on; fx.dread = Math.max(0.1 * (this.hunting ? 1 : 0), ss(0.25, 1, m)); fx.breath = ss(0.4, 0.95, m); fx.fade = 0.62 * ss(0.7, 1, m) ** 1.5; a.set('heart', ss(0.35, 1, m) * 0.9); a.set('dark_close', ss(0.35, 0.95, m)); a.set('o_fear', this.hunting ? 0.12 + 0.6 * ss(0.2, 0.9, m) : 0.4 * m); if (!on) this.quiet(); } }
    m = this.m;
    // what is heard of it: bare feet that stop when yours do, then breath at the neck
    if (this.lit || !this.level && !this.hunting || this.guest && !this.out || this.state === 'grab') return; this.steps -= dt * (0.5 + 0.8 * G.player.moving); if (m > 0.18 && this.steps < 0 && this.act.kind !== 'stand' && G.player.moving > 0.2) { this.steps = 0.75; if (++this.stepN > 4) { this.stepN = 0; this.steps = rnd(6, 9); } const d = lerp(5, 1.1, m), y = G.player.yaw; this.snd('dark_step', { pos: V(G.player.pos.x + Math.sin(y) * d, 0.05, G.player.pos.z + Math.cos(y) * d), gain: 0.5 + 0.4 * m }); }
    // It breathes while you walk. Stop, and it takes one step more than you did, and then there is nothing at all; and then, if you go on standing there, the other ear
    const go = G.player.moving > 0.25; if (go) { this.mvT += dt; this.stT = 0; this.pauseT = 0; } else { if (this.stT === 0 && this.mvT > 1.4 && m > 0.16) { const y = G.player.yaw, d = lerp(4, 1, m); this.pauseT = 2.8; this.side = -(this.side || 1); this.later.push([this.age + 0.42, () => this.snd('dark_step', { pos: V(G.player.pos.x + Math.sin(y) * d, 0.05, G.player.pos.z + Math.cos(y) * d), gain: 0.95 })]); } this.stT += dt; this.mvT = 0; }
    this.br = (this.br || 0) - dt; if (this.pauseT > 0) { if ((this.pauseT -= dt) <= 0 && m > 0.2) { const y = G.player.yaw + 0.9 * this.side; this.br = 3; this.snd('dark_breath', { pos: V(G.player.eye.x + Math.sin(y) * 0.28, G.player.eye.y + 0.1, G.player.eye.z + Math.cos(y) * 0.28), gain: 0.95 }); } }
    else if (m > (go ? 0.3 : 0.5) && this.br < 0) { this.br = lerp(3.4, 2, m); this.snd('dark_breath', { pos: this.nape(), gain: 0.3 + 0.7 * ss(0.4, 1, m) }); } if (m > 0.62 && !this.said.w) { this.said.w = 1; this.snd('dark_whisper', { pos: this.nape(), gain: 0.7 }); } if (m < 0.2) this.said.w = 0;
  }
  quiet() { const { G } = this; if (!G?.fx) return; for (const k of FX) G.fx[k] = 0; for (const n of LOOPS) G.audio.set(n, 0); this.used = false; }
  // the shadow that points at you
  cast(dt) {
    const s = this.shade, i = this.here, A = this.act, on = A.kind === 'stand' && A.edge && this.lit && i && this.fade < 0.5 && this.level > 1, p = this.G.player.pos; s.k = damp(s.k || 0, on ? 1 : 0, on ? 1 : 6, dt); s.mesh.visible = s.k > 0.02; if (!s.mesh.visible) return; s.u.uK.value = s.k; if (!on) return; const a = this.toPlayer(), d = this.distance(), L = lerp(0.42, 1, ss(16, 0.5, i.left)) * (d - 0.1); s.mesh.position.set(this.pos.x + Math.sin(a) * 0.1, 0.006, this.pos.z + Math.cos(a) * 0.1); s.mesh.rotation.y = a; s.mesh.scale.set(0.62 + 0.16 * L, 1, Math.max(0.3, L));
  }
  show() { const B = this.body; const near = this.state === 'grab' || this.act.kind === 'scare' || this.act.kind === 'hand'; if (!near) this.key.w = 0; B.cmat.color.setScalar(near ? 0.22 : 1); B.look({ uSkin: near ? 1 : 0, uLit: 1.5, uFade: this.fade, uPale: this.pale * (this.palK ?? 1) * (this.state === 'grab' ? 1 : this.gainUp), uGive: this.give ?? 1, uT: this.age, uKey: this.key }); }

  // ---------- signs, and a visit to somebody else's night ----------
  // A lamp somewhere ahead goes out, and what stands under it can be made out until it comes back on.
  blink(a = 5, b = 17) {
    const p = this.G.player, W = this.world, c = []; for (const l of W.lamps) { if (l.goal < 0.2 || l.k < 0.2 || l.flicker > 0.5) continue; const d = Math.hypot(l.x - p.pos.x, l.z - p.pos.z); if (d < a || d > b || this.seen(l.x, 1.8, l.z) < 0.35) continue; const q = W.standNear(l.x, l.z, 0.7); if (q && !W.blocked(p.eye.x, p.eye.y, p.eye.z, q.x, 1.7, q.z, 'sight')) c.push({ l, q, d }); } if (!c.length) return false;
    const { l, q } = c.sort((x, y) => x.d - y.d)[Math.floor(Math.random() * Math.min(2, c.length))]; this.act = { kind: 'blink', t: 0, l, o: { goal: l.goal, rate: l.rate, flicker: l.flicker, dead: l.dead }, st: 0 }; l.dead = true; l.flicker = 0.95; this.put(q.x, q.z); this.bend({ hr: rnd(-0.3, 0.3) }); this.body.hang(); this.body.land(q.x, q.z, this.yaw); this.fade = 1; return true;
  }
  unblink() { const A = this.act; if (CLOSE.includes(A?.kind)) { if (A.all || A.own) this.all(true, 20); if (A.i?.on) Object.assign(A.i.lamp, { goal: this.glowOf(A.i), flicker: 0 }); this.fade = 1; this.act = { kind: 'away', t: 0, dur: 4 }; } if (A?.kind === 'blink' || A?.kind === 'sill') { if (A.l) Object.assign(A.l, A.o); this.fade = 1; this.act = { kind: 'away', t: 0, dur: 6 }; } }      // it may be broken off at any moment: the lamp comes back all the same
  blinkStep(A) {
    const l = A.l; if (A.st === 0 && A.t > 0.7) { A.st = 1; l.flicker = 0; l.goal = 0; l.rate = 40; this.snd('panel_die', { pos: V(l.x, 2.5, l.z), gain: 1 }); } if (A.st === 1 && A.t > 2.9) { A.st = 2; Object.assign(l, A.o, { rate: 14 }); this.snd('panel_on', { pos: V(l.x, 2.5, l.z), gain: 0.8 }); }
    this.pale = 0.0065; this.give = 1; this.fade = A.st === 1 ? 1 - ss(0.95, 1.5, A.t) : A.st === 2 ? ss(3.0, 3.3, A.t) : 1; if (A.t > 1.6) this.body.w.hy = clamp(wrap(this.toPlayer() - this.yaw), -1, 1); if (A.t > 3.5) { Object.assign(l, A.o); this.fade = 1; this.away(rnd(8, 16)); }
  }
  omen(k = 0.5) {
    if (!this.active || this.state !== 'quiet' || this.act.kind !== 'away' || !this.G) return false; if (k > 0.3 && !this.guest && this.level && this.ploy(true)) return true; const r = Math.random(), p = this.G.player;
    if (k > 0.35 && r < 0.45 && this.blink()) return true; if (k > 0.5 && r < 0.8) { const g = this.findGate(10); if (g) { this.peek(g, 5); return true; } }
    if (r < 0.9 && p.torchOn) { this.stutL = this.stut = 0.7; this.snd('dark_whisper', { pos: this.nape(), gain: 0.25 + 0.3 * k }); return true; }
    const y = p.yaw; [0, 0.62, 1.2].forEach((t, i) => this.later.push([this.age + t, () => this.snd('dark_step', { pos: V(p.pos.x + Math.sin(y) * (5 - i), 0.05, p.pos.z + Math.cos(y) * (5 - i)), gain: 0.6 })])); return true;
  }
  // The first time it is seen: a doorway. The lamp behind it stutters on, and somebody very tall has been standing in it all the time; or, if it burns already, steps into it from the side. The head is laid over. Then that light goes, and for a moment there is still the card, far too high up
  sill() {
    const p = this.G.player, e = p.eye, W = this.world, C = []; for (const g of this.gates) { const D0 = g.id && W.doors[g.id]; if (D0 && (D0.k < 0.75 || D0.hidden)) continue; const X = g.axis === 'x', u = (g.u0 + g.u1) / 2, at = (u, n) => X ? { x: u, z: n } : { x: n, z: u }, c = at(u, g.at), D = Math.hypot(c.x - p.pos.x, c.z - p.pos.z); if (D < 2 || D > 8.5 || this.seen(c.x, 1.5, c.z) < 0.4) continue;
      const s = Math.sign((X ? p.pos.z : p.pos.x) - g.at) || 1, clear = (q, y) => !W.blocked(e.x, e.y, e.z, q.x, y, q.z, 'sight'); for (const o of [0, 0.25, -0.25]) for (const n of [1.05, 0.8]) { const a = at(u + o, g.at - s * n), q = W.standNear(a.x, a.z, 0.2), d = Math.hypot(a.x - p.pos.x, a.z - p.pos.z); if (!q || d < 3 || !clear(q, 1.95) || !clear(q, 0.8)) continue; const l = W.lamps.filter(l => !l.dead && Math.hypot(l.x - q.x, l.z - q.z) < 3.4 && !W.blocked(l.x, 2.4, l.z, q.x, 2, q.z)).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0]; if (!l) continue; if (l.k < 0.1) { C.push({ q, w: q, l, D: d + Math.abs(o) }); continue; }
        for (const k of [1, -1]) { const b = at((k > 0 ? g.u1 : g.u0) + k * 0.6, g.at - s * n), w = W.standNear(b.x, b.z, 0.25); if (w && !clear(w, 1.9) && !clear(w, 1.2)) C.push({ q, w, l, D: d + Math.abs(o) }); } } }
    if (!C.length) return false; const { q, w, l } = C.sort((a, b) => a.D - b.D)[0]; this.act = { kind: 'sill', t: 0, v: 0, st: 0, q, w, l, o: { goal: l.goal, rate: l.rate, flicker: l.flicker, dead: l.dead }, s: Math.random() < 0.5 ? 1 : -1, off: w === q }; Object.assign(l, { dead: true, goal: Math.max(0.85, l.goal), rate: 14, flicker: w === q ? 0.8 : 0 }); if (w === q) { this.put(q.x, q.z); this.snd('panel_on', { pos: V(l.x, 2.5, l.z), gain: 0.9 }); } else this.put(w.x, w.z, Math.atan2(q.x - w.x, q.z - w.z)); this.bend({ drop: 0.26, lean: 0.2, nk: 0.06, hd: 0, sway: 0.3 }); this.body.hang(); this.body.land(w.x, w.z, this.yaw); this.fade = 0; return true;      // it stoops: the lintel is too low for it
  }
  sillStep(A, dt) {
    const l = A.l, B = this.body, d = this.distance(), k = A.off ? 1 : ss(0.1, 1.1, A.t); this.pos.x = lerp(A.w.x, A.q.x, k); this.pos.z = lerp(A.w.z, A.q.z, k); if (A.t > 0.75) this.face2(dt, 5); if (k >= 1 && this.seen(this.pos.x, 1.7, this.pos.z) > 0.15) A.v += dt; if (A.v > 0.5) B.w.hr = 0.55 * A.s;
    if (A.st === 0) { l.flicker = A.off && A.t < 0.45 || A.v > 1.3 ? (this.G.settings.calm ? 0.2 : 0.85) : 0; if (A.v > 1.6 || A.t > 7 || d < 2.3) { A.st = 1; A.u = A.t; l.flicker = 0; l.goal = 0; l.rate = 45; this.snd('panel_die', { pos: V(l.x, 2.5, l.z), gain: 1 }); this.relight(); } return { fade: 0, hard: 1, pale: 0.0008, give: 0 }; }
    const t = A.t - A.u, p = this.G.player; p.interference = t < 1.15 ? Math.max(p.interference || 0, this.G.settings.calm ? ss(0, 0.3, t) * (1 - ss(0.95, 1.15, t)) : 1) : 0;      // your torch goes with it, and when it comes back the doorway is empty
    if (t > 1.3 && A.st === 1 && !A.off) { A.st = 2; Object.assign(l, A.o, { rate: 14 }); this.snd('panel_on', { pos: V(l.x, 2.5, l.z), gain: 0.6 }); } if (t > 1.7) { Object.assign(l, A.o); this.fade = 1; this.act.l = null; return void this.away(rnd(8, 14)); } return { fade: ss(0.8, 1.1, t), hard: 1, pale: 0.0046, give: 0 };
  }
  cameo(k = 0.5) {
    if (this.active || !this.G) return false; this.reset(); this.group.visible = true; let ok = this.sill(); if (!ok && (this.camN = (this.camN || 0) + 1) < (k > 0.7 ? 14 : 5)) { this.group.visible = false; return false; } this.camN = 0; ok ||= this.blink(4, 18); if (!ok) { const g = this.findGate(9); if (g) { this.peek(g, 4); ok = true; } } if (!ok) { const s = this.spot(5, 10, 0.1, 0.6); if (s) { this.stand(s, 3.5); this.snd('dark_step', { pos: V(s.x, 0.05, s.z), gain: 0.5 }); ok = true; } } if (!ok) { this.group.visible = false; return false; }
    this.active = true; this.state = 'cameo'; if (k > 0.6) this.snd('dark_whisper', { pos: V(this.pos.x, 1.9, this.pos.z), gain: 0.5 }); return true;
  }

  // ---------- the last corridor ----------
  // Light does not hold it off here. With a torch or under a lamp it comes on, and it does not give way. In the dark a hand is laid on your shoulder, and it walks you through.
  // The corridor is sixteen metres long and has to last for WALK metres of theirs: in the black each step takes them less far than it should, and once, only once, they are set back by two lamps' length.
  face() {
    if (this.guest) this.reset(); this.unblink(); super.face(); this.clear(); for (const i of this.isles) if (i.on && i.lamp?.zone !== 'lobby' && i.lamp?.zone !== 'corrL') this.set(i, false, true); this.exits = this.world.lamps.filter(l => l.zone === 'exit').sort((a, b) => a.x - b.x); this.F = { t: 0, black: false, x: this.G?.player.pos.x ?? 25, dark: 0, still: 0, scare: 0, beat: 0, half: 0, thru: 0, sides: 0 }; this.lightsOn(); if (this.level < 3) this.stage(3, true); this.lit = true;
  }
  lightsOn() { this.F.t = 0; for (const l of this.exits) { this.own(l); Object.assign(l, { goal: 0.75, rate: 5, flicker: 0.1, color: [1, 0.87, 0.64], power: 1 }); } }
  faceStep(dt) {
    const { G, F, world: W } = this, p = G.player, E = this.exits, B = this.body, inside = p.pos.x > 26.5; this.lit = true; let fade = 1; p.interference = 0;
    if (this.faced >= 1) return this.through(dt); const U = this.others.u; U.uWho.value.copy(p.eye); U.uT.value = this.age;
    if (!inside) { // back in the lobby: it lets go, and one lamp shines here as before
      this.m = Math.max(0, this.m - dt * 0.3); this.faced = Math.max(0, this.faced - dt * 0.04); this.lamps(dt); this.lit = true; F.x = p.pos.x; F.black = false; F.dark = 0; F.out = (F.out || 0) + dt; if (F.out > 1.2 && F.t > 0) this.lightsOn(); this.others.group.visible = false; this.fade = 1; B.hang(); this.act = { kind: 'none', t: 0 }; return; }
    F.out = 0; if (F.scare > 0) return this.scare(dt);
    if (!p.torchOn) {
      if (!F.black) { this.relight(); F.black = true; F.dark = 0; for (const l of E) { l.goal = 0; l.rate = 45; l.flicker = 0; } for (const i of this.isles) if (i.on) this.set(i, false, true); this.snd('o_gone', { gain: 0.8 }); G.audio.hush(1.6); }
      F.dark += dt; let dx = p.pos.x - F.x; if (Math.abs(dx) > 1) dx = 0; const back = dx > 0 ? dx * (1 - clamp((39.2 - F.x + (F.back ? 0 : 2 * PITCH)) / Math.max(1, (1 - this.faced) * WALK), 0.12, 0.75)) : 0, raw = dx; p.pos.x -= back; G.camera.position.x -= back; p.eye.x -= back; const v = raw / Math.max(dt, 1e-3);
      if (v > 0.25) { this.faced = Math.min(1, this.faced + Math.min(raw, 2.1 * dt) / WALK); F.still = 0; } else F.still += dt;
      const run = v > 2.5; if (run) { F.ran = (F.ran || 0) + dt; F.hot = 2.2; if (F.ran > 0.5 && !F.warn) { F.warn = 1; this.snd('dark_near', { pos: this.nape(), gain: 0.9 }); this.snd('dark_breath', { pos: this.nape(), gain: 1 }); } } else { F.hot = Math.max(0, (F.hot || 0) - dt); if (!F.hot) F.warn = 0; } this.m = clamp(this.m + dt * (run ? 0.3 : F.still > 2.5 ? 0.11 : F.hot ? 0 : -0.07)); if (F.ran > 4.2) this.m = 1;      // it will not be run from: a slip is forgiven, not a flight
       if (this.m >= 1) return this.catch();
      if (p.pos.x > 35.6 && !F.back && this.faced < 0.85) { F.back = 1; const s = 2 * PITCH; p.pos.x -= s; G.camera.position.x -= s; p.eye.x -= s; this.pos.x -= s; for (const f of [B.foot.L, B.foot.R, B.last]) f.x -= s; } G.camera.updateMatrixWorld(true);
      this.walk(dt);
    } else {
      if (F.dark > 1.5 && this.faced > 0.015) { F.scare = 1.7; F.black = false; F.dark = 0; F.thru++; this.snd('dark_near', { pos: p.eye, gain: 1.2 }); this.snd('o_sting_small', { gain: 0.7 }); return this.scare(dt); }
      F.black = false; F.dark = 0; F.t += dt; this.others.group.visible = false;
      // the lamps go from the far end; the nearest is left, and it does not help
      E.forEach((l, i) => { if (l.goal > 0 && (i ? F.t > 1 + (4 - i) * 1.15 : this.m > 0.55)) { l.goal = 0; l.rate = 28; l.flicker = 0; this.snd('panel_die', { pos: V(l.x, 2.5, l.z), gain: 1 }); } else if (l.goal > 0) { const w = i ? ss(0.6, 0, 1 + (4 - i) * 1.15 - F.t) : ss(0.2, 0.55, this.m); l.flicker = 0.1 + 0.8 * w; } });
      if (F.t > 4.6) {
        if (this.act.kind !== 'ahead') { this.act = { kind: 'ahead', t: 0 }; this.put(Math.min(40.5, p.pos.x + 9), 16.1, -Math.PI / 2); this.bend({ lean: 0.16, nk: 0.2, hd: 0.2, hr: 0.22 }); B.hang(); B.land(this.pos.x, this.pos.z, this.yaw); this.fade = 1; this.snd('dark_step', { pos: V(this.pos.x, 0, this.pos.z), gain: 0.8 }); }
        const d = Math.hypot(this.pos.x - p.pos.x, this.pos.z - p.pos.z), D = lerp(7.5, 1.0, this.m); if (d > D) { const s = Math.min(d - D, dt * lerp(0.8, 1.5, this.m)), k = s / d; this.pos.x += (p.pos.x - this.pos.x) * k; this.pos.z += (p.pos.z - this.pos.z) * k; } this.face2(dt, 3); this.m = Math.min(1, this.m + dt / (p.pos.x < 29.5 ? 17 : 11)); fade = 0;
        const g = ss(0.55, 0.95, this.m), dir = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); for (const s of ['L', 'R']) { const m = s === 'L' ? 1 : -1, r = V(dir.z, 0, -dir.x); B.reach(s, g, { at: V(this.pos.x, lerp(1.0, 1.34, g), this.pos.z).addScaledVector(dir, 0.72).addScaledVector(r, m * 0.24), d: dir.clone().addScaledVector(Y, 0.1), p: V(0, -1, 0).addScaledVector(r, -m * 0.6), curl: [0.15, 0.1, 0.14, 0.2, 0.1], spread: 1.4, rate: 3 }); } B.w.lean = 0.16 + 0.3 * g;
        if (this.m >= 1) return this.catch();
      }
      this.fade = damp(this.fade, fade, 2.2, dt); this.pale = 0.005; this.give = 0.8; const T = this.age; p.interference = clamp(0.35 + 0.35 * this.m + (G.settings.calm ? 0 : 0.5 * (Math.sin(T * 47) * Math.sin(T * 5.1) > 0.72 ? 1 : 0)));
    } F.x = p.pos.x;
  }
  // through the black, with company
  walk(dt) {
    const { G, F } = this, p = G.player, f = this.faced, O = this.others, B = this.body, U = O.u, side = F.side || 'L'; let held = ss(0.10, 0.14, f) * (1 - ss(0.90, 0.93, f));
    // Once the fingers tighten. Once the hand is lifted off, and for three seconds there is none; then it lies on the other shoulder
    if (f > 0.27 && F.grip === undefined) { F.grip = 0; this.snd('dark_breath', { pos: this.nape(), gain: 0.9 }); } if (F.grip < 3) F.grip += dt; if (f > 0.5 && F.lift === undefined) { F.lift = 0; this.snd('dark_whisper', { pos: this.nape(), gain: 0.4 }); } if (F.lift < 6) { F.lift += dt; held *= F.lift < 0.6 ? 1 - ss(0, 0.6, F.lift) : ss(3.6, 4.5, F.lift); if (F.lift > 2 && !F.side) { F.side = 'R'; B.hang(); } if (F.lift > 3.6 && !F.laid) { F.laid = 1; this.snd('dark_near', { pos: V(p.eye.x + 0.2, p.eye.y, p.eye.z + 0.4), gain: 0.7 }); } } const grip = F.grip < 3 ? ss(0, 0.4, F.grip) * (1 - ss(1.9, 2.7, F.grip)) : 0;
    if (this.act.kind !== 'walk') { this.act = { kind: 'walk', t: 0 }; this.fade = 1; B.hang(); } F.beat -= dt;
    if (held > 0.01) { this.over(dt, held, side); this.fade = 1 - ss(0, 0.5, held); this.pale = 0.0075 + 0.004 * Math.max(grip, ss(0.3, 1, this.m)); this.give = 0; if (!F.hand) { F.hand = 1; this.snd('dark_near', { pos: this.nape(), gain: 0.5 }); } const g = Math.max(grip, this.m > 0.3 ? this.m : 0); if (g > 0) { for (let i = 0; i < 4; i++) B.arm[side].to[i] = 0.45 + 0.55 * g; B.arm[side].spread = 0.7 - 0.5 * g; } } else { this.fade = Math.min(1, this.fade + dt * 1.5); if (f < 0.1) F.hand = 0; }
    // the others, along both walls
    const n = ss(0.32, 0.42, f) * (1 - ss(0.86, 0.92, f)); O.group.visible = n > 0.01; U.uPale.value = 0.0062 * n * this.gainUp * 0.55; U.uFade.value = 1 - n; U.uGive.value = 0; U.uTurn.value = ss(0.46, 0.6, f);
    // steps: first in time with yours, a little late, then more of them than there should be
    const half = Math.floor(p.phase / Math.PI); if (half !== F.half) { F.half = half; if (f > 0.05 && f < 0.6 && p.moving > 0.2) { const c = f < 0.3 ? 1 : 2; for (let i = 0; i < c; i++) this.later.push([this.age + 0.16 + i * 0.09 + rnd(0, 0.05), () => this.snd('dark_step', { pos: V(p.pos.x - 0.9 - i * 1.3 + (i === 3 ? 5 : 0), 0.05, 16.1 + (i ? (i % 2 ? 0.6 : -0.6) : 0.2)), gain: 0.6 - i * 0.08 })]); } }
    if (f > 0.6 && !F.stop) { F.stop = 1; F.beat = 7; this.later.length = 0; G.audio.hush(3); }      // all of them stop at the same moment. Only you are still walking
    if (F.beat < 0 && f > 0.08 && f < 0.9) { F.sides++; F.beat = f < 0.35 ? rnd(4, 6) : rnd(3.4, 5); if (f < 0.35 || F.sides % 3 === 0) this.snd('dark_breath', { pos: V(p.eye.x - 0.3, p.eye.y + 0.25, p.eye.z + 0.3), gain: 0.5 }); else this.snd('dark_whisper', { pos: V(p.eye.x + rnd(0, 1.6), 1.9, F.sides % 2 ? 15.5 : 16.7), gain: rnd(0.35, 0.6) }); }
    if (f > 0.9 && !F.hush) { F.hush = 1; G.audio.hush(4.5); }
  }
  // the torch, switched on in there
  scare(dt) {
    const { G, F } = this, p = G.player, B = this.body, was = F.scare; F.scare -= dt; const T = 1.7 - F.scare; p.interference = T < 0.42 ? 0.86 : 1; this.key.set(0.12, -0.42, -0.30, T < 0.42 ? 0.16 * Math.sqrt(this.gainUp) : 0); F.x = p.pos.x;
    if (this.act.kind !== 'scare') { this.act = { kind: 'scare', t: 0 }; const y = p.look.yaw, d = 0.74; this.put(p.pos.x - Math.sin(y) * d, clamp(p.pos.z - Math.cos(y) * d, 15.45, 16.75)); this.loom(1); B.land(this.pos.x, this.pos.z, this.yaw); this.others.group.visible = true; const U = this.others.u; U.uFade.value = 0; U.uGive.value = 0; U.uTurn.value = 1; U.uPale.value = 0.007 * this.gainUp; G.fx.shake = G.settings.calm ? 0 : 0.3; p.kick(0.03, 0.02, 0.02); }
    this.fade = T < 0.42 ? 0 : 1; this.give = 0; this.pale = 0.006; if (T >= 0.42) { this.others.group.visible = false; G.fx.shake = 0; if (p.torchOn) { p.torchOn = false; this.snd('torch_click', { gain: 0.3, rate: 0.7 }); this.m += 0.5; this.faced = Math.max(0.02, this.faced - 0.18); if (this.m >= 1) { F.scare = 0; return this.catch(); } } } if (F.scare <= 0 && was > 0) { F.scare = 0; F.black = true; F.dark = 0; for (const l of this.exits) l.goal = 0; }
  }
  // bent down to somebody who is a good deal smaller
  loom(k) { this.bend({ drop: 0.30 + 0.12 * k, lean: 0.55 + 0.15 * k, nk: 0.02, hd: -0.52, hr: 0.16, sway: 0.3 }); }
  // it is over: nobody there, plain light, a door
  through(dt) {
    const { G, exits: E } = this; this.exitT += dt; this.fade = 1; this.others.group.visible = false; this.m = Math.max(0, this.m - dt); G.player.interference = 0; if (!this.F.done) { this.F.done = 1; this.body.hang(); this.wallTo = 0.45; this.mkTo = 0.4; } const n = Math.floor((this.exitT - 1.5) / 0.45) + 1; while (this.exitOn < Math.min(5, n)) { const l = E[4 - this.exitOn++]; Object.assign(l, { goal: 0.95, rate: 9, flicker: 0, color: [1, 0.97, 0.92], power: 1 }); this.snd('panel_on', { pos: V(l.x, 2.5, l.z), gain: 0.9 }); }
  }

  // ---------- caught ----------
  // Everything goes out. Then one last glow from the torch, and it has bent down to look at you; and the fingers close over the glass one after the other, as one closes the eyes of the dead.
  catch() { if (this.guest) return this.given(); const s = this.state; super.catch(); if (this.state === 'grab' && s !== 'grab') { AGAIN = this.had; this.grabStart(); } }
  grabStart() {
    const { G, world: W } = this, p = G.player, y = p.look.yaw, free = a => { const x = p.pos.x - Math.sin(a) * 0.72, z = p.pos.z - Math.cos(a) * 0.72; return !W.blocked(p.pos.x, 1.3, p.pos.z, x - Math.sin(a) * 0.2, 1.3, z - Math.cos(a) * 0.2, 'solid') && { a, x, z }; }; let q = null; for (const o of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) if ((q = free(y + o))) break; q ||= { a: y, x: p.pos.x - Math.sin(y) * 0.6, z: p.pos.z - Math.cos(y) * 0.6 };
    this.K = { v: (this.how ?? CAUGHT++) % 3, t: 0, hx: 0, y0: G.camera.rotation.y, x0: G.camera.rotation.x, a: q.a }; this.fogged ||= { moon: W.amb.moon, hemi: W.amb.hemi, env: W.amb.env }; W.setAmbient({ moon: 0, hemi: 0, env: 0 }); for (const l of W.lamps) if (l.k > 0.02 || l.goal > 0) { this.own(l); Object.assign(l, { goal: 0, rate: 30, flicker: 0 }); } for (const i of this.isles) if (i.spot) this.set(i, false, true);
    this.put(q.x, q.z, wrap(q.a)); this.loom(0); this.body.hang(); this.body.land(q.x, q.z, this.yaw); this.fade = 1; this.relight(); this.others.group.visible = false; this.shade.mesh.visible = false; this.snd('o_gone', { gain: 1 }); G.audio.hush(1.9); G.audio.set('heart', 0); this.said.g = 0;
  }
  // Every wall is gone: there is only what is next to the lens, and it is wet. Three ways. 0: somebody's jaw, beside your own, looking where you look; then the fingers. 1: your torch is taken out of your hand and shut in a fist, and the last of it shows a chin. 2: the corridor ahead, empty, for one moment; and then from both sides the fingers
  grab(dt) {
    const { G, K, body: B } = this, t = K.t += dt, C = G.camera, fx = G.fx, v = K.v, up = ss(0.3, 1.5, t), key = this.key; G.player.interference = 1; this.give = 0; this.pale = 0.0006;
    C.rotation.y = K.y0 + (v === 0 ? 0.55 * ss(0.5, 1.0, t) : 0); C.rotation.x = lerp(K.x0, 0.04, ss(0.2, 0.8, t)); C.rotation.z += [0.07, -0.05, 0.03][v] * up; C.updateMatrixWorld(true); this.fade = t < 0.3 ? 1 : 1 - ss(0.3, 0.45, t); const W = this.world; if (!W.lampOwner) W.lampOwner = 'dark'; W.lampLight.intensity = 0; W.tvLight.intensity = 0;      // nor the sign over the door
    const cam = (x, y, z) => C.localToWorld(V(x, y, z)), dir = (x, y, z) => V(x, y, z).transformDirection(C.matrixWorld), S = ['L', 'R'], close = (a, d, k) => [0, 1, 2, 3].map(i => lerp(0.1, 0.72, ss(a + i * d, a + i * d + 0.24, t)) * k);
    // the head is put where the picture wants it, and the rest of the body follows underneath, in the black
    const headAt = (w, yaw) => { this.yaw = yaw; const h = B.p.head, c = Math.cos(yaw), n = Math.sin(yaw); this.pos.x = w.x - c * h.x - n * h.z; this.pos.z = w.z + n * h.x - c * h.z; this.pos.y = w.y - h.y; }, yawOf = d => Math.atan2(d.x, d.z), out = 1 - ss(1.48, 1.6, t);
    if (v === 0) {
      const e = ss(0.3, 0.95, t), w = ss(0.5, 1.0, t); this.bend({ lean: 0.3, nk: 0.05, hd: -0.12, hr: 0.1 + 0.12 * w, sway: 0.1 }); headAt(cam(lerp(-0.55, -0.02, e), lerp(-0.05, 0.01, e), lerp(-0.40, -0.47, e)), yawOf(dir(lerp(0.86, 0.28, w), 0, lerp(-0.35, 0.96, w)))); key.set(lerp(-0.02, 0.07, w), lerp(-0.34, -0.26, w), lerp(-0.62, -0.22, w), lerp(1.5, 1.3, w) * ss(0.4, 0.7, t) * out);
      const g = ss(1.12, 1.42, t); B.reach('L', 0, {}); B.reach('R', 1, { at: cam(lerp(0.70, 0.25, g), lerp(-0.42, -0.17, g), lerp(-0.2, -0.27, g)), d: dir(-0.8, 0.55, -0.1), p: dir(-0.2, 0, 0.95), curl: [...close(1.3, 0.05, 1), 0.2], rate: 16, fr: 16, spread: 0.7 });
    } else if (v === 1) {
      const k = ss(0.35, 0.85, t), h = [lerp(-0.34, 0, k), lerp(-0.45, -0.25, k), lerp(-0.26, -0.33, k)], c = [0, 1, 2, 3].map(i => lerp(0.5, 1.35, ss(0.8 + i * 0.1, 1.0 + i * 0.1, t))); this.bend({ lean: 0.4, nk: 0, hd: -0.12, hr: -0.14, sway: 0.1 }); headAt(cam(0.01, lerp(0.18, 0.08, ss(0.6, 1.05, t)), -0.45), yawOf(dir(-0.12, 0, 1)));
      B.reach('R', 0, {}); B.reach('L', 1, { at: cam(h[0] - 0.13, h[1] + 0.02, h[2]), d: dir(0.75, 0.6, 0.05), p: dir(0.1, 0.1, -0.95), curl: [...c, 0.6], rate: 16, fr: 14, spread: 0.3 }); key.set(0.09, -0.22, -0.12, 1.6 * ss(0.36, 0.6, t) * out * (G.settings.calm ? 1 : 0.88 + 0.12 * Math.sin(t * 50)));
    } else {
      // the fingers shut before your eyes; then they open like two leaves, and between them is the face
      const g = ss(0.45, 0.8, t), o = ss(0.92, 1.18, t); this.bend({ lean: 0.4, nk: 0, hd: -0.1, hr: 0.06, sway: 0.1 }); headAt(cam(0, 0.02, -0.52), yawOf(dir(0, 0, 1))); for (const s of S) { const m = s === 'L' ? 1 : -1; B.reach(s, 1, { at: cam(m * (lerp(0.62, 0.24, g) + 0.10 * o), lerp(-0.2, -0.04, g) + 0.03 * m - 0.05 * o, lerp(-0.2, -0.30, g)), d: dir(-m * lerp(0.25, 1, g) * (1 - 0.75 * o), 0.28 + 0.6 * o, -0.3), p: dir(-m * 0.3, -0.1, 0.9), curl: [0.1, 0.14, 0.18, 0.24, 0.15], rate: 16, fr: 16, spread: 1.2 - 0.6 * g }); }
      const L = G.beams.claim('darkG'); if (L) { L.aim(cam(0.1, -0.42, 0.06), cam(0, 0.05, -1.2), { color: 0xffe2bd, distance: 9, decay: 1.6, penumbra: 1, angle: 0.95, power: 1.6 }); L.level = L.goal = ss(0.28, 0.42, t) * (1 - ss(0.45, 0.6, t)); } key.set(0.05, lerp(-0.30, -0.24, o), lerp(-0.10, -0.26, o), lerp(0.45, 1.1, o) * ss(0.45, 0.7, t) * out);
    }
    if (t > 0.5 && !this.said.g) { this.said.g = 1; this.snd('dark_breath', { pos: V(this.pos.x, 1.7, this.pos.z), gain: 1.3 }); this.snd('dark_near', { gain: 0.7 }); } if (t > 0.75 && this.said.g < 2) { this.said.g = 2; this.snd('dark_whisper', { gain: 0.9 }); }
    fx.dread = 0.75; fx.breath = 0; fx.fade = t < 0.24 ? 0.4 + 0.6 * ss(0, 0.12, t) : Math.max(1 - (v === 2 ? 1 : 0.6) * ss(0.24, 0.5, t), v === 2 ? 0.4 * ss(0.6, 0.9, t) : 0, ss(1.48, 1.6, t)); fx.shake = 0; fx.glitch = 0; if (t > 1.6) { fx.fade = 1; G.beams.free('darkG'); this.fade = 1; this.key.w = 0; }
  }

  update(dt, t, G) {
    super.update(dt, t, G); if (!this.active) return; if (this.later.length) for (const l of [...this.later]) if (this.age >= l[0]) { this.later.splice(this.later.indexOf(l), 1); l[1](); }
    if (this.state === 'grab') this.grab(dt); else if (this.facing) this.faceStep(dt);
    else { const own = !this.guest && this.state !== 'cameo'; if (this.act.kind === 'blink') { this.act.t += dt; this.blinkStep(this.act); } if (own || this.guest) this.lamps(dt); if (own) this.measure(dt); else if (this.guest) this.visit(dt); if (this.state !== 'grab') { if (this.act.kind !== 'blink') this.mind(dt); if (own) { this.torch(dt); this.cast(dt); } } }
    if ((this.palT = (this.palT || 0) - dt) < 0) { this.palT = 0.15; this.palG = this.fade < 0.985 && !['over', 'hand', 'scare', 'walk'].includes(this.act.kind) && this.state !== 'grab' ? 1 - 0.9 * ss(0.01, 0.05, this.glow(this.pos.x, this.pos.z, 1.6)) : 1; this.palK = this.palG; }
    if (this.state !== 'cameo') { this.soot(dt); this.picture(dt); } this.place(); if (this.fade < 0.985) this.body.update(dt, this.pos, this.yaw); this.head.y = this.pos.y + 2.2 - this.body.c.drop; this.show();
    if (this.state === 'cameo' && this.act.kind === 'away') this.reset();
  }
}
