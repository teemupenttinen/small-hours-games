// The leaving party: yours. Paper chains, a banner with a name that is nearly right, balloons with printed smiles, guests cut out of cardboard, and the mascot of the firm.
// The mascot is a plush costume of an animal that never existed. It wears the cassette player on a strap, so wherever the music is, there it is too.
//
// How it plays: musical statues. The tape plays: it dances after you, and whoever stands still is asked to dance. The tape stops: it stands, and it only moves while you do, very fast.
// So whoever keeps moving to the music may squeeze past it even in the smallest room, and whoever holds still in the silence is safe with its face against theirs. Both must be done at the right moment.
// Whether the tape plays can always be seen: balloons bob and swing to it, and in the silence hang dead still with their faces to you; strings of bulbs run and stop; lamps breathe with the beat and go dull; the reels turn; one balloon of its own accord keeps near you.
// In the last corridor the tape runs out for good. It never starts again for anybody who stands and waits.
//
// Parts: Mascot (skin, bones, dance), Tape (the clock of the music), Decor (everything of paper; zones and stages in the shader, so nothing is ever added or taken away), Party (the play).
// For the story: tape.on (the music plays), slip (secs of having moved in the silence), idle (secs of having stood still in the music).
import * as THREE from 'three';
import * as P from '../plan.js';
import { Fear } from './base.js';
const { clamp, lerp, ss, H } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)), rnd = (a = 0, b = 1) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), pick = a => a[Math.floor(Math.random() * a.length)], PI = Math.PI;

export const INFO = {
  id: 'party', label: 'smiling faces', rule: 'Move while the music plays. Stop when it stops.', face: 'Go on when the music has stopped.',
  caught: { head: 'You danced', text: 'In the pictures from the party you are in the middle of the front row, held close. Everybody is smiling. You are the only one who is not made of cardboard.' },
  faced: 'You left in the middle of the silence, and nobody asked where you were going. It waved until the door had closed. You did not see whose hand it was.',
  hints: { stage1: 'There is a balloon in the corridor. It has a face.', stage2: 'Somebody is having a party in the kitchen. The name on the banner is nearly yours.', stage3: 'Everybody has come. None of them have thickness.' },
};

// ---------- the costume (sculpted by tools/office/party-body.mjs) ----------
let S = null;
const NAMED = ['uarm', 'farm', 'hand', 'thigh', 'shin', 'foot'], FING = ['a', 'b', 'c', 'd'];
const LAT = Float32Array.from({ length: 4096 }, (_, n) => { const s = Math.sin((n & 15) * 127.1 + (n >> 4 & 15) * 311.7 + (n >> 8) * 74.7) * 43758.5453; return s - Math.floor(s); });
const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = x - i, b = y - j, c = z - k; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); c *= c * (3 - 2 * c); const h = (u, v, w) => LAT[(i + u & 15) + ((j + v & 15) << 4) + ((k + w & 15) << 8)], m = w => { const p = lerp(h(0, 0, w), h(1, 0, w), a); return p + (lerp(h(0, 1, w), h(1, 1, w), a) - p) * b; }, M = m(0); return M + (m(1) - M) * c; };
// how long the pile still is at a point of the costume, in metres. Knees, elbows, belly and seat have been hugged and sat bare
function pile(x, y, z, kind) {
  if (kind > 1) return 0; const X = Math.abs(x), n = noise(x * 9 + 5, y * 9, z * 9 + 3), m = noise(x * 23, y * 23 + 9, z * 23), g = (cx, cy, cz, r) => Math.exp(-((X - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));
  if (kind === 1) { if (y < 1.70 && Math.hypot(x, z) < 0.165) return 0; const h = Math.abs(y - (1.652 + 2.35 * x * x + 0.1 * x)); let l = 0.0125 * (0.55 + 0.9 * n); l *= lerp(1, 0.45, ss(0.22, 0.12, X) * ss(0.1, 0.2, z) * ss(1.80, 1.76, y)); l *= z > 0.1 ? ss(0.028, 0.052, h) : 1; return l * (1 - 0.75 * g(0.108, 1.858, 0.25, 0.085)); }
  let l = 0.0165 * (0.5 + n); l *= 1 - 0.85 * clamp(1.5 * g(0.15, 0.50, 0.13, 0.10) + 1.2 * g(0.40, 1.06, -0.09, 0.09) + 1.3 * g(0.10, 0.80, -0.2, 0.15) + 0.9 * g(0.12, 1.12, 0.32, 0.13)) * (0.6 + 0.6 * m); l *= ss(0.0, 0.03, X + (z > 0.03 && y > 0.7 ? 0 : 1)); if (y < 0.03) l *= 0.15; if (m > 0.80) l *= 0.3; return l;
}
function unpack(buf) {
  if (S) return S; const n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), get = (T, [at, len]) => new T(buf, 4 + n + at, len), q = meta.part;
  const a = get(Uint16Array, q.pos), b = get(Int8Array, q.nor), kd = get(Uint8Array, q.kind), k = a.length / 3, pos = new Float32Array(k * 3), nor = new Float32Array(k * 3), ao = new Float32Array(k), len = new Float32Array(k), kind = new Float32Array(k);
  for (let i = 0; i < k; i++) { for (let c = 0; c < 3; c++) { pos[i * 3 + c] = meta.lo[c] + a[i * 3 + c] / 65535 * meta.R; nor[i * 3 + c] = b[i * 4 + c] / 127; } ao[i] = b[i * 4 + 3] / 127; kind[i] = kd[i]; len[i] = pile(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], kd[i]); }
  const A = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), aAo: new THREE.BufferAttribute(ao, 1), aLen: new THREE.BufferAttribute(len, 1), aKind: new THREE.BufferAttribute(kind, 1), skinIndex: new THREE.BufferAttribute(get(Uint8Array, q.si), 4), skinWeight: new THREE.BufferAttribute(get(Uint8Array, q.sw), 4, true) }, idx = get(Uint16Array, q.idx);
  const dress = (g, i) => { for (const n in A) g.setAttribute(n, A[n]); g.setIndex(new THREE.BufferAttribute(i, 1)); g.boundingSphere = new THREE.Sphere(V(0, 1, 0), 2); return g; }, base = dress(new THREE.BufferGeometry(), idx), pileG = dress(new THREE.InstancedBufferGeometry(), idx.slice(0, q.fur));
  // the pile: the same skin again and again, a little further out each time, the outermost first so that what is hidden is never painted
  pileG.setAttribute('aShell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SHELLS }, (_, i) => 1 - i / SHELLS), 1)); pileG.instanceCount = SHELLS;
  const names = meta.bones.map(b => b[0]), par = {}, rest = {}, end = {}; for (const [m, p, at, e] of meta.bones) { par[m] = p; rest[m] = V(...at); end[m] = V(...e); }
  return (S = { names, par, rest, end, base, pile: pileG, palm: V(...meta.palm), thumb: V(...meta.thumb), along: V(...meta.along) });
}
const SHELLS = 7;
const NOISE = /* glsl */`
float pH(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float pN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(pH(i),pH(i+vec3(1,0,0)),f.x),mix(pH(i+vec3(0,1,0)),pH(i+vec3(1,1,0)),f.x),f.y),mix(mix(pH(i+vec3(0,0,1)),pH(i+vec3(1,0,1)),f.x),mix(pH(i+vec3(0,1,1)),pH(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
// One material for all of it. uOpen: the seam of the breast gives way (0..1). uGrin: how much wider the smile is than it was sewn. uAir: its breath. uDamp: how far the wet has come
function plush() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.6 }), u = m.userData.u = { uOpen: { value: 0 }, uGrin: { value: 0 }, uAir: { value: 0 }, uDamp: { value: 0.5 }, uSelf: { value: 0 } }; m.defines = { STANDARD: '', GI_MOVES: '' }; m.userData.sways = true;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aAo, aLen, aKind, aShell; varying vec3 vRest; varying vec3 vMade; varying float vSh; uniform float uOpen, uAir;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vRest = position; vMade = vec3( aAo, aKind, aLen ); vSh = aShell; transformed += normal * aLen * aShell + vec3( 0., -.6, 0. ) * aLen * aShell * aShell;
      if ( aKind < .5 ) { float f = smoothstep( .03, .12, position.z ); transformed += normal * uAir * ( .013 * exp( -pow( ( position.y - 1.2 ) / .2, 2. ) ) ) * f;
        float w = uOpen * f * smoothstep( .17, .0, abs( position.y - 1.37 ) ); transformed.x += ( position.x < 0. ? -1. : 1. ) * w * .13 * exp( -abs( position.x ) / .12 ); transformed.z += w * .05 * exp( -abs( position.x ) / .10 ); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRest; varying vec3 vMade; varying float vSh; uniform float uOpen, uGrin, uDamp, uSelf; ${NOISE}
      float mW = 0., mFur = 0., mRough = 1.; vec3 mN = vec3( 0. );`)
      .replace('#include <map_fragment>', `
      { vec3 q = vRest; float px = length( fwidth( q ) ), k = floor( vMade.y + .5 ), X = abs( q.x ), clump = pN( q * vec3( 62., 40., 62. ) ), big = pN( q * 7.3 + 2. ), mid = pN( q * 21. ); vec3 c = vec3( .4 );
        if ( vSh > .001 ) { if ( vMade.z < .0012 ) discard; float hair = mix( pH( floor( q * 380. ) ), .5, smoothstep( .0016, .0046, px ) ); if ( .50 * hair + .62 * clump < vSh * .92 + .06 ) discard; }
        if ( k < 1.5 ) { // plush
          mFur = 1.; vec3 yel = vec3( .50, .315, .088 ), cream = vec3( .56, .47, .31 ), brown = vec3( .135, .062, .030 ), old = vec3( .33, .285, .215 ); float n = ( mid - .5 ) * .09;
          c = yel; if ( k < .5 ) { if ( q.z > .04 && q.y > .7 ) c = mix( c, cream, smoothstep( .02, -.02, length( vec2( q.x / .215, ( q.y - 1.05 ) / .29 ) ) * .22 - .22 + n * .25 ) );
              if ( q.z < -.17 && X < .1 ) c = mix( c, brown, smoothstep( -.12, .12, sin( ( q.z * 34. ) - q.y * 14. ) + n * 3. ) );
              c = mix( c, brown, smoothstep( .165, .150, q.y + n * .25 ) * step( X, .33 ) ); c = mix( c, cream, step( .27, X ) * smoothstep( .725, .70, q.y + n * .2 ) ); }
          else { c = mix( c, cream, smoothstep( .02, -.02, ( length( vec2( q.x / .215, ( q.y - 1.695 ) / .125 ) ) - 1. ) * .2 + n * .22 ) * smoothstep( .06, .12, q.z ) ); c = mix( c, brown, max( smoothstep( 1.76, 1.68, q.y + n ) * step( .295, q.x ), smoothstep( 2.13, 2.17, q.y + n ) * step( q.x, -.14 ) ) ); c = mix( c, brown, .8 * smoothstep( .085, .072, length( vec2( X - .108, q.y - 1.858 ) ) ) * step( .1, q.z ) ); }
          c = mix( c, vec3( dot( c, vec3( .35, .5, .15 ) ) ) * vec3( 1.06, 1., .86 ), .32 + .3 * big );                         // the sun and thirty summers have been at it
          float bare = smoothstep( .0055, .0015, vMade.z ) * smoothstep( .25, .6, mid + .2 ); c = mix( c, old * ( .75 + .5 * step( .5, fract( ( q.x + q.y ) * 260. ) ) * smoothstep( .003, .001, px ) ), bare * .75 );
          c *= .62 + .62 * clump; c *= mix( .50, 1.08, max( vSh, .35 * smoothstep( .002, .006, px ) + .25 * bare ) );
          // dirt from below, hands on the belly, and what has come through the seam
          c = mix( c, vec3( .050, .042, .034 ), .72 * smoothstep( .46, .02, q.y + ( big - .5 ) * .5 ) ); c = mix( c, vec3( .085, .062, .040 ), .55 * smoothstep( .52, .72, big ) );
          float front = k < .5 && q.z > .02 && q.y > .68 ? 1. : 0., run = pN( vec3( q.x * 34., q.y * 2.6, 1. ) ), far = X + ( pN( vec3( q.x * 5., q.y * 9., 3. ) ) - .5 ) * .09 - .05 * run * smoothstep( 1.35, .9, q.y );
          mW = front * smoothstep( .035 + .10 * uDamp, -.01, far ) * smoothstep( 1.58, 1.45, q.y ); mW = max( mW, ( k > .5 ? 1. : 0. ) * smoothstep( 1.615 + .05 * uDamp * run, 1.56, q.y ) * .9 ); if ( k < .5 && X > .27 && q.y < .74 ) mW = max( mW, .8 * smoothstep( .60, .46, q.y + ( mid - .5 ) * .1 ) );
          c = mix( c, c * vec3( .24, .20, .18 ), mW ); mRough = mix( 1., .38, mW * mW ); mFur *= 1. - mW * .8;
          if ( front > .5 ) { float w = max( px, .0011 ), y = fract( q.y / .021 ), slant = abs( ( y - .5 ) * .021 - q.x * .28 + .0012 * sin( floor( q.y / .021 ) * 7. ) ); float seam = smoothstep( .0035 + w, .0035, X ), st = smoothstep( .0014 + w, .0014, slant ) * step( X, .017 + .006 * pH( vec3( floor( q.y / .021 ) ) ) ); c = mix( c, vec3( .012, .008, .007 ), max( seam, st * .92 ) ); if ( seam + st > .5 ) mFur = 0.;
            float hole = uOpen * smoothstep( .17, .02, abs( q.y - 1.37 ) ) * .030; if ( X < hole ) { if ( vSh > .001 ) discard; c = vec3( .010, .003, .003 ); mRough = .22; mFur = 0.; mN = vec3( pN( q * 90. ), pN( q * 90. + 9. ), 0. ) - .5; } }
          if ( k > .5 ) { if ( q.y < 1.72 && length( q.xz ) < .17 ) { c = vec3( .006 ); mFur = 0.; }
            // the smile: felt lips, black gauze between them for whoever has to see out, and thread, twice over, the second time by somebody in a hurry
            if ( q.z > .1 ) { float x = q.x, b = .004, yy = 1.652 + 2.35 * x * x + .1 * x, half_ = .205 + .03 * uGrin, h = .036 * sqrt( max( 0., 1. - pow( ( x - b ) / half_, 2. ) ) ) * ( 1. + .55 * uGrin ), e = abs( q.y - yy ), w = max( px, .0012 ), on = step( .004, h );
              float lip = on * smoothstep( h + w, h - w, e ), gap = on * smoothstep( h * .62 - .006 + w, h * .62 - .006 - w, e ); c = mix( c, vec3( .30, .022, .016 ) * ( .55 + .8 * mid ), lip ); vec2 g = abs( fract( vec2( x, q.y ) / .0042 ) - .5 ); vec3 net = mix( vec3( .004 ), vec3( .030, .027, .024 ), smoothstep( .34, .46, max( g.x, g.y ) ) * smoothstep( .004, .0012, px ) ); c = mix( c, net, gap );
              if ( lip > .5 ) { mFur = 0.; mRough = mix( .95, .5, gap ); if ( vSh > .001 ) discard; }
              float n1 = floor( x / .0165 ), xs = ( fract( x / .0165 ) - .5 ) * .0165, j = pH( vec3( n1, 3., 1. ) ), st = smoothstep( .0013 + w, .0013, abs( xs - ( q.y - yy ) * ( j - .5 ) * .7 ) ) * smoothstep( h + .010 + .012 * j + w, h + .010 + .012 * j - w, e ) * smoothstep( h * .55 - w, h * .55 + w, e ) * step( abs( x ), half_ - .004 );
              float x2 = X - half_, t = clamp( x2 / .055, 0., 1. ), y2 = 1.652 + 2.35 * half_ * half_ + .1 * half_ * sign( x ) + t * .030 + t * t * .02, run2 = step( 0., x2 ) * step( x2, .052 ) * smoothstep( .0018 + w, .0018, abs( q.y - y2 ) ) * step( .32, fract( x2 / .013 ) ); st = max( st, run2 ); c = mix( c, vec3( .010, .008, .008 ), st ); if ( st > .5 ) { mFur = 0.; mRough = .55; } } }
        } else if ( k < 2.5 ) { // what the sleeves do not cover
          float v = 1. - smoothstep( .0, .09, abs( pN( q * vec3( 60., 14., 60. ) ) - .5 ) ), tip = smoothstep( .315, .285, q.y ); c = mix( vec3( .335, .290, .245 ), vec3( .215, .175, .165 ), mid ); c = mix( c, vec3( .115, .120, .135 ), .45 * v ); c = mix( c, vec3( .26, .105, .080 ), .55 * smoothstep( .40, .33, q.y ) * smoothstep( .35, .7, clump ) ); c = mix( c, vec3( .12, .085, .045 ), .8 * tip * smoothstep( .3, .7, mid ) );
          mRough = .26 + .25 * clump; mN = ( vec3( pN( q * 210. ), pN( q * 210. + 5. ), pN( q * 210. + 11. ) ) - .5 ) * .35 * smoothstep( .003, .0008, px ); mW = .5;
        } else if ( k < 3.5 ) { float r = length( vec2( ( X - .108 ) / .060, ( q.y - 1.858 ) / .071 ) ); c = mix( vec3( .66, .62, .50 ), vec3( .30, .23, .13 ), smoothstep( .70, 1.02, r + ( mid - .5 ) * .25 ) ); float cr = q.x < 0. ? smoothstep( .0011 + px, .0011, abs( q.y - 1.872 - .012 * sin( q.x * 190. ) + ( q.x + .108 ) * .5 ) ) * step( -.108, q.x ) : 0.; c = mix( c, vec3( .06, .045, .03 ), cr ); mRough = .20 + .35 * smoothstep( .55, .75, clump ); }
        else if ( k < 4.5 ) { c = vec3( .006 ); mRough = .07; }
        else if ( k < 5.5 ) { c = vec3( .092, .044, .030 ) * ( .6 + .8 * clump ); mRough = .92; mFur = .4; }
        else { c = vec3( .010, .009, .009 ); mRough = .6; }
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float px = length( fwidth( vRest ) ), k = smoothstep( .012, .002, px ); vec3 q = vRest * vec3( 62., 40., 62. ); normal = normalize( normal + mN + mFur * k * .85 * ( vec3( pN( q ), pN( q + 7. ), pN( q + 13. ) ) - .5 ) + mFur * .22 * ( vec3( pN( vRest * 17. ), pN( vRest * 17. + 5. ), pN( vRest * 17. + 9. ) ) - .5 ) ); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uSelf * diffuseColor.rgb * ( .3 + .7 * vMade.x );')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float a = vMade.x, rim = pow( 1. - saturate( dot( normal, normalize( vViewPosition ) ) ), 2.5 ) * mFur; reflectedLight.directDiffuse *= mix( a, 1., .3 ) * ( 1. + .8 * rim ); reflectedLight.indirectDiffuse *= a * a * ( 1. + 1.1 * rim ); float sp = a * a * ( 1. - .9 * mFur ); reflectedLight.directSpecular *= sp; reflectedLight.indirectSpecular *= sp; }`);
  };
  m.customProgramCacheKey = () => 'party plush'; return m;
}
