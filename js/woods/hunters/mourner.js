// The itkija, a woman who laments the dead. Light draws her; in the dark, and still, you are nothing to her and she goes by.
// For the story, beyond base.js:
//   appear(x, z, { pose }): 'stand' | 'back' (weeping, turned away) | 'far' (the same, side on) | 'kneel' (rocking at a mound as long as a person) | 'washing' (on her knees, washing a shirt)
//     | 'pen' (in the corner, her back to the glass; once you have gone past and look elsewhere she stands at the glass) | 'crowd' (her, and still copies between the trunks round about)
//   crowd([{ x, z, yaw }...] | null)  the copies alone (at most 12), standing with their backs turned unless a yaw is given
//   mode: what she is doing while state is 'hunt': 'wander' | 'alert' | 'turn' | 'come' | 'search' | 'pass' | 'cross' | 'off' | 'wall' (ahead of a runner).   weeping: 0..1
//   kneelBy(s): { x, z } of a place to kneel, 12-22 m on, just off the path; then appear(x, z, { pose: 'kneel', exact: true }). Or wayside(s): both. waysideOn while it lasts, beenSeen (seconds) if you looked. It ends by itself.
//   printsAt: when the light fell on the last pair of her prints (0: not yet).   crowd(list) with pose 'back': up to three more of her between the trunks further on, in places she chooses herself
//   intercept(): on the path in front of whoever runs; runner is true until that is settled.
//   Torch out and still = a wait ('cross'), never the same one twice; waits counts them. 1: about 15 s, she crosses the palest gap, stands beside you, passes, and a breath ends it.
//     2: at most 12 s, nothing to see: bare feet come to where the light went out, and stop. Whoever stood on that spot both times is caught there, after a breath and 2.5 s. 3: she only goes.
import * as THREE from 'three';
import * as P from '../plan.js';
import { fogged, outdoor } from '../land.js';
import { skinTexture, TRIPLANAR } from '../../alien-body.js';
import { Hunter } from './base.js';

const { clamp, lerp, ss } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)), rnd = (a, b) => a + Math.random() * (b - a), turn = a => Math.atan2(Math.sin(a), Math.cos(a)), TAU = Math.PI * 2;
const WET = { kneel: 1, back: 0.8, far: 0.8 }, X = V(1), Y = V(0, 1), Z = V(0, 0, 1), FINGERS = ['i', 'm', 'r', 'p'], CROWD = 3, RIM = 3.8;

// ---------- the mesh (baked by simulation: the skirt is a real cloth that walked, see the frames in `skirt`) ----------
let shared = null;
function unpack({ meta, buf }) {
  if (shared) return shared; const T = { uint16: Uint16Array, int16: Int16Array, uint8: Uint8Array }, get = k => new T[meta.buf[k][2]](buf, meta.buf[k][0], meta.buf[k][1]), { lo, R } = meta;
  const place = a => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = lo[i % 3] + a[i] / 65535 * R; return o; }, s8 = v => (v > 127 ? v - 256 : v) / 127, attr = (g, n, a, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, k, norm));
  const pos = place(get('pos')), nq = get('nor'), info = get('info'), uq = get('uv'), n = pos.length / 3, nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), look = new Uint8Array(n * 4), what = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const k = info[i * 4]; for (let c = 0; c < 3; c++) nor[i * 3 + c] = s8(nq[i * 4 + c]); uv[i * 2] = uq[i * 2] / 20000; uv[i * 2 + 1] = uq[i * 2 + 1] / 20000; look[i * 4] = nq[i * 4 + 3]; for (let c = 1; c < 4; c++) look[i * 4 + c] = info[i * 4 + c]; what[i * 4] = Math.min(k, 4) * 60; what[i * 4 + 1] = k === 5 ? 255 : 0; what[i * 4 + 2] = k === 6 ? 255 : 0; what[i * 4 + 3] = k === 7 ? 255 : 0; }
  const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); attr(g, 'normal', nor, 3); attr(g, 'uv', uv, 2); attr(g, 'aLook', look, 4, true); attr(g, 'aWhat', what, 4, true); attr(g, 'skinIndex', get('si'), 4); attr(g, 'skinWeight', get('sw'), 4, true); { const I = get('idx'), off = i => { const k = info[i * 4]; return k === 1 || k === 2; }, on = [], sh = []; for (let i = 0; i < I.length; i += 3) (off(I[i]) && off(I[i + 1]) && off(I[i + 2]) ? sh : on).push(I[i], I[i + 1], I[i + 2]); g.userData.bare = on.length; g.setIndex(new THREE.BufferAttribute(new I.constructor([...on, ...sh]), 1)); }      // shawl and scarf last, so that they can be left out
  // skirt and apron: two grids, one after the other
  const { nu, nv, an, am, clips } = meta.skirt, ns = nu * nv + an * am, all = place(get('skirt')), nf = all.length / 3 / ns, idx = [];
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu; i++) { const a = j * nu + i, b = a + nu, c = (j + 1) * nu + (i + 1) % nu, d = j * nu + (i + 1) % nu; idx.push(a, b, c, a, c, d); }
  for (let j = 0; j < am - 1; j++) for (let i = 0; i < an - 1; i++) { const a = nu * nv + j * an + i, b = a + an; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const frames = [], norms = []; for (let f = 0; f < nf; f++) { const p = all.subarray(f * ns * 3, (f + 1) * ns * 3), m = new Float32Array(ns * 3); frames.push(p); norms.push(m);
    for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { m[q] += x; m[q + 1] += y; m[q + 2] += z; } }
    for (let i = 0; i < m.length; i += 3) { const l = Math.hypot(m[i], m[i + 1], m[i + 2]) || 1; m[i] /= l; m[i + 1] /= l; m[i + 2] /= l; } }
  const suv = new Float32Array(ns * 2), kind = new Float32Array(ns), hip = new Float32Array(ns), low = new Float32Array(ns), s0 = frames[clips.stand[0]];
  for (let i = 0; i < ns; i++) { const ap = i >= nu * nv, u = ap ? (i - nu * nv) % an : i % nu, v = ap ? Math.floor((i - nu * nv) / an) : Math.floor(i / nu); suv[i * 2] = u * 0.0145; suv[i * 2 + 1] = v * 0.0225; kind[i] = ap ? 1 : 0; const y = s0[i * 3 + 1]; hip[i] = ss(0.6, 0.98, y); low[i] = clamp(1 - y / 1.0) ** 1.6; }
  const ao = get('sao'), nc = Object.keys(clips).length;
  const L = new THREE.BufferGeometry(), lp = place(get('lpos')), ln = get('lnor'), lk = get('lkind'), lc = new Float32Array(lp.length), lm = new Float32Array(lp.length), tint = { 0: [0.022, 0.022, 0.024], 1: [0.036, 0.032, 0.031], 2: [0.02, 0.02, 0.023], 3: [0.19, 0.18, 0.155], 4: [0.15, 0.125, 0.11], 5: [0.15, 0.125, 0.11], 8: [0.085, 0.08, 0.074] };
  for (let i = 0; i < lk.length; i++) { const t = tint[lk[i]] || tint[0], o = 0.35 + 0.65 * ln[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) { lc[i * 3 + c] = t[c] * o; lm[i * 3 + c] = s8(ln[i * 4 + c]); } } attr(L, 'position', lp, 3); attr(L, 'normal', lm, 3); attr(L, 'color', lc, 3); L.setIndex(new THREE.BufferAttribute(get('lidx'), 1));
  return (shared = { meta, upper: g, skirt: { ns, idx: new Uint16Array(idx), frames, norms, uv: suv, kind, hip, low, ao, nc, clips }, still: L });
}

// ---------- cloth and skin ----------
const NOISE = `
  float mH( vec3 p ) { p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
  float mN( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
    return mix( mix( mix( mH( i ), mH( i + vec3( 1, 0, 0 ) ), f.x ), mix( mH( i + vec3( 0, 1, 0 ) ), mH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                mix( mix( mH( i + vec3( 0, 0, 1 ) ), mH( i + vec3( 1, 0, 1 ) ), f.x ), mix( mH( i + vec3( 0, 1, 1 ) ), mH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`;
// Heavy black wool: hardly any light comes back from the front, but the fibres standing off the surface catch it at the edges. Wet, it goes darker and starts to shine.
const WOOL = `
  float mRim = pow( 1. - saturate( abs( dot( normal, normalize( vViewPosition ) ) ) ), 4. );
  reflectedLight.directDiffuse *= mix( 1., 1. + 1.5 * mRim, mCloth ); reflectedLight.indirectDiffuse *= mix( 1., 1. + 2.2 * mRim, mCloth );`;
function material(tex, upper) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, normalMap: tex.rough_linen_n, envMapIntensity: 0.7 }); m.normalScale.set(0.5, 0.5); m.userData.sways = true; m.userData.hood = { value: 1 }; m.userData.bare = { value: 0 }; m.userData.shade = { value: 0 }; m.userData.sense = { value: new THREE.Vector2(0, 1) };   // sense: x how much of her you make out in the dark close by, y black cloth lifted a little far away, as a camera does
    // hood: how deep the shadow in the scarf is; bare: shawl and scarf off, the blouse to be seen; shade: no light on face and hands
  m.onBeforeCompile = s => {
    s.uniforms.uSense = m.userData.sense; if (upper) { s.uniforms.tSkin = { value: skinTexture() }; s.uniforms.uHood = m.userData.hood; s.uniforms.uBare = m.userData.bare; s.uniforms.uShade = m.userData.shade; s.uniforms.uFace = { value: V(...shared.meta.face) }; }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vRest; varying vec4 vLook; ${upper ? 'attribute vec4 aLook, aWhat; varying vec4 vWhat; varying vec3 vRn; varying mat3 vSM;' : 'attribute vec3 aLook;'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vRest = position; ${upper ? 'vLook = aLook; vWhat = aWhat; vRn = normal;' : 'vLook = vec4( aLook, 0. );'}`)
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>' + (upper ? '\n vSM = mat3( modelViewMatrix ) * mat3( skinMatrix );' : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRest; varying vec4 vLook; ${upper ? `varying vec4 vWhat; varying vec3 vRn; varying mat3 vSM; uniform sampler2D tSkin; uniform float uHood; uniform vec3 uFace; uniform float uBare, uShade;${TRIPLANAR}` : ''}${NOISE}\n uniform vec2 uSense; float mCloth = 1., mWet = 0., mFold = -1.; vec4 mFine = vec4( 0. ); vec3 mLine = vec3( 0. );`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mA = vLook.x, mPx = length( fwidth( vRest ) ), mBig = mN( vRest * 7. + 2. ), mMid = mN( vRest * 31. ), mLint = smoothstep( .80, .95, mN( vRest * vec3( 190., 210., 190. ) ) ) * smoothstep( .006, .0012, mPx );
        vec3 mC;
        ${upper ? `
        float mK = vWhat.x * 4.25; vec2 mU = vNormalMapUv * .25;
        mCloth = 1. - smoothstep( 3.2, 3.8, mK );
        if ( mK < .5 ) mC = vec3( .0072, .0070, .0080 ); else if ( mK < 1.5 ) { mC = vec3( .0125, .0108, .0104 ); mC *= .82 + .3 * step( .5, fract( mU.y * 9. + .1 * mBig ) ) * step( .22, mU.y ); }
        else if ( mK < 2.5 ) mC = vec3( .0062, .0060, .0072 );
        else { // linen: washed thin, two bands of red weave and a row of figures near the end
          mC = vec3( .105, .098, .084 ) * ( .72 + .4 * mBig ); vec2 q = mU; float y = ( q.y - .30 ) / .062, r = 0.; vec2 g = floor( vec2( q.x, q.y ) / .0024 ); vec2 c = vec2( abs( mod( g.x, 14. ) - 7. ), abs( mod( g.y, 14. ) - 7. ) );
          if ( y > 0. && y < 1. ) r = step( abs( c.x + c.y - 7. ), 1.1 ) + step( c.x + c.y, 2.1 ); if ( abs( y + .12 ) < .055 || abs( y - 1.12 ) < .055 ) r = 1.; mC = mix( mC, vec3( .115, .012, .011 ), min( r, 1. ) * ( .62 + .38 * mMid ) ); mC = mix( mC, mC * vec3( .52, .46, .38 ), smoothstep( .5, .8, mBig ) * .7 ); }
        if ( mCloth < .5 ) {
          float nail = vWhat.y, hole = vWhat.z, tooth = vWhat.w; vec3 rn = normalize( vRn ); mFine = relief( tSkin, vRest * 27., rn ); mWet = vLook.z;
          // the face in its own frame (metres, from between the ears): fine lines lying across the forehead, under the eyes and on the lips
          vec3 hq = vRest - uFace; hq = vec3( hq.x, ${Math.cos(0.5).toFixed(4)} * hq.y + ${Math.sin(0.5).toFixed(4)} * hq.z, ${Math.cos(0.5).toFixed(4)} * hq.z - ${Math.sin(0.5).toFixed(4)} * hq.y ); float isF = step( .02, hq.z ) * step( -.13, hq.y ) * ( 1. - max( hole, tooth ) );
          float hw = hq.y + .0050 * mN( vec3( hq.x * 34., hq.y * 26., 3. ) ) + 1.1 * hq.x * hq.x, hf = smoothstep( .030, .046, hq.y ) * smoothstep( .118, .085, hq.y ), he = smoothstep( -.034, -.020, hq.y ) * smoothstep( -.002, -.010, hq.y ) * smoothstep( .012, .024, abs( hq.x ) );
          float la = hw * 1050., lb = hw * 2300. + 3., sharp = smoothstep( .0011, .0003, mPx ), brk = .35 + .65 * mN( vec3( hq.x * 48., hw * 160., 1. ) ), ga = pow( .5 + .5 * cos( la ), 5. ), gb = pow( .5 + .5 * cos( lb ), 4. ), lk = isF * sharp * brk;
          mLine = vec3( 0., .8776, .4794 ) * lk * ( ( hf * .9 + he * .5 ) * ga * sin( la ) * .55 + ( hf * .3 + he * .8 ) * gb * sin( lb ) * .30 ); float groove = lk * ( hf * ga * .30 + he * gb * .22 );
          float vein = pow( 1. - abs( mN( vRest * 62. + 2. * mBig ) * 2. - 1. ), 7. ) * smoothstep( .3, .7, mN( vRest * 24. + 9. ) );
          mC = mix( vec3( .128, .112, .106 ), vec3( .186, .164, .150 ), smoothstep( .25, .75, mMid * .5 + mBig * .5 ) ); mC = mix( mC, vec3( .150, .098, .088 ), .55 * smoothstep( .52, .8, mN( vRest * 19. + 4. ) ) ); mC = mix( mC, vec3( .158, .056, .050 ), vLook.y * ( .62 + .25 * mMid ) * ( 1. - .55 * isF * smoothstep( .084, .092, hq.z ) ) ); mC *= 1. - groove;
          mC = mix( mC, vec3( .078, .074, .092 ), vein * ( .22 + .3 * vLook.z ) ); mC = mix( mC, vec3( .070, .048, .066 ), vLook.w * .75 ); mC *= mix( .86, 1.05, smoothstep( .3, .7, mFine.w ) );
          mC = mix( mC, vec3( .175, .135, .105 ), nail * .75 ); mC = mix( mC, vec3( .012, .003, .003 ), hole ); mC = mix( mC, vec3( .15, .118, .078 ), tooth ); mWet = max( mWet, max( hole, tooth ) ); }`
        : `
        float mHi = vLook.z; mWet = smoothstep( .56, .36, vRest.y + .10 * ( mN( vec3( vRest.x * 14., 1., vRest.z * 14. ) ) - .5 ) );
        mC = mix( vec3( .0072, .0070, .0080 ), vec3( .028, .0265, .024 ) * ( .72 + .5 * mBig ) * ( .85 + .3 * mMid ), vLook.y ); mC = mix( mC, mC * vec3( .55, .48, .40 ), smoothstep( .12, .0, vRest.y + .05 * mMid - .03 ) * .6 + vLook.y * smoothstep( .55, .8, mBig ) * .5 );
        mC += vec3( .010, .008, .0055 ) * smoothstep( .16, .02, vRest.y ) * smoothstep( .45, .7, mMid ); mC *= mix( .20, 1., smoothstep( 2., 6., length( vViewPosition ) ) );`}
        if ( mCloth > .5 ) { mC *= .78 + .44 * mMid; mC += vec3( .014, .013, .012 ) * mLint; mC *= mix( 1., .5, mWet ) * uSense.y; }
        ${upper ? `if ( uBare > .5 ) { if ( mK > .5 && mK < 2.5 ) discard;   // shawl and scarf off: the blouse under them
          if ( mK < .5 ) { // a black-grey blouse up to the neck and down to the wrists, soaked: heavy folds, darker where the water has gathered
            vec3 fp = vRest * vec3( 21., 7., 21. ) + 1.6 * mBig; mFold = 1. - abs( 2. * mN( fp ) - 1. ); mFold = mFold * mFold * .7 + .3 * mN( vRest * vec3( 46., 19., 46. ) );
            mC = vec3( .0150, .0147, .0158 ) * ( .14 + 1.75 * mFold ) * ( .8 + .4 * mMid ) * ( .7 + .5 * mBig ) * uSense.y * mix( .34, uBare > .9 ? 6. : 1.5, smoothstep( 2., 6.5, length( vViewPosition ) ) ); mWet = .5; }
          if ( mCloth < .5 ) { vec3 hq = vRest - uFace; hq = vec3( hq.x, .8776 * hq.y + .4794 * hq.z, .8776 * hq.z - .4794 * hq.y ); float hs = mN( vec3( hq.z * 40., hq.y * 9., hq.x * 160. ) ); mC = mix( mC, vec3( .0058, .0048, .0043 ) * ( .3 + 1.4 * hs ), step( -.4, -length( hq ) - .2 ) * smoothstep( -.095, -.080, hq.y ) * smoothstep( .066, .042, hq.z + .022 * hs ) ); } }      // the sides of the head are hair too` : ''}
        diffuseColor.rgb = mC;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uSense.x * ( diffuseColor.rgb * vec3( .8, .95, 1.15 ) * mA * .10 + vec3( .0017, .0020, .0025 ) * pow( 1. - saturate( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ) ), 3. ) );')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix( mix( .95, .42 + .2 * mMid, mWet ), mix( .43, .15, mWet ) + .22 * ( .5 - mFine.w ), 1. - mCloth );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n ${upper ? 'if ( mCloth < .5 ) normal = normalize( nonPerturbedNormal + vSM * ( mFine.xyz * mix( .20, .12, mWet ) * smoothstep( .0016, .0004, mPx ) + mLine ) * faceDirection );' : ''}
        #ifdef USE_NORMALMAP\n if ( mCloth > .5 ) normal = normalize( normal + .16 * smoothstep( .03, .004, mPx ) * ( vec3( mN( vRest * 85. ), mN( vRest * 85. + 7. ), mN( vRest * 85. + 13. ) ) - .5 ) ); if ( mFold >= 0. ) { vec3 fq = vRest * vec3( 21., 7., 21. ); normal = normalize( normal + 1.5 * ( vec3( mN( fq + 3. ), mN( fq + 9. ), mN( fq + 15. ) ) - .5 ) ); }\n #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${WOOL} float mO = mix( .30, 1., mA ); ${upper ? 'if ( mCloth < .5 && vRest.y > 1.3 ) { mO *= mix( 1., .05 + .30 * mA * mA, uHood ); mWet *= 1. - .6 * uHood; } if ( mCloth < .5 ) mO *= 1. - .9 * max( .9 * uSense.x, uShade );' : ''} reflectedLight.directDiffuse *= mO; reflectedLight.directSpecular *= mO * mO * mix( 1., ${upper ? '.10 + .55' : '.06 + .13'} * mWet, mCloth ); reflectedLight.indirectDiffuse *= mA; reflectedLight.indirectSpecular *= mA * mix( 1., .12 + .5 * mWet, mCloth );
        ${upper ? 'if ( vWhat.z > .3 ) { float d = mix( 1., .16, vWhat.z ); reflectedLight.directDiffuse *= d; reflectedLight.directSpecular *= d * d; }' : ''}`);
  };
  m.customProgramCacheKey = () => 'mourner' + (upper ? 1 : 0); return fogged(m);
}

// Wet hair, for when she kneels: down over the back, and in front of the face like a curtain. It clings to the back, which is read off the mesh.
function hair(S, rest) {
  const g = S.upper, P0 = g.attributes.position.array, K = g.attributes.aWhat.array, F = S.meta.face, c = Math.cos(0.5), s = Math.sin(0.5), R = P.rng(77), W = (x, y, z) => [x + F[0], c * y - s * z + F[1], s * y + c * z + F[2]], N = 13, out = [], back = (x, y) => { let z = 1, near = 1e9; for (let i = 0, j = 0; i < K.length; i += 4, j += 3) if (K[i] === 0 && !K[i + 1] && !K[i + 2] && !K[i + 3]) { const d = Math.hypot(P0[j] - x, P0[j + 1] - y); if (d < 0.022) z = Math.min(z, P0[j + 2]); else if (d < near && P0[j + 2] < 0) near = d; } return z; };
  for (let k = 0; k < 74; k++) { const front = k >= 48, u = front ? (k - 48) / 25 * 2 - 1 : ((k * 0.618) % 1) * 2 - 1, a = u * 1.25, pts = [], L = front ? 0.2 + 0.12 * R() : 0.26 + 0.26 * R() * (1 - 0.4 * Math.abs(u)), clump = Math.round(u * 3.2) / 3.2 * 0.062 + (R() - 0.5) * 0.012, wob = R() * 6;
    for (let i = 0; i < N; i++) { const t = i / (N - 1); if (t < 0.45) { const f = (front ? lerp(-0.5, 0.95, t / 0.45) : lerp(-0.7, 2.1, t / 0.45)) * (front ? -1 : 1), r = 1.05 + 0.03 * R(); pts.push(W(0.081 * r * Math.sin(a), 0.028 + 0.104 * r * Math.cos(f) * (0.45 + 0.55 * Math.cos(a)), -0.012 - 0.098 * r * Math.sin(f) * Math.cos(a * 0.8))); }
      else { const q = (t - 0.45) / 0.55, b = pts[5]; if (front) pts.push([b[0] * (1 - 0.35 * q) + 0.004 * Math.sin(wob + q * 7), b[1] - L * q, b[2] + 0.012 * q]); else { const y = lerp(b[1], b[1] - 0.05 - L, q), x = lerp(b[0], clump, ss(0, 0.6, q)) + 0.005 * Math.sin(wob + q * 6), z = back(x, y); pts.push([x, y, lerp(b[2], (z < 0.9 ? z : b[2]) - 0.007, ss(0, 0.45, q))]); } } }
    out.push({ pts, w: 0.0062 + 0.0045 * R(), front }); }
  const n = out.length * N * 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), idx = [], B = S.meta.bones.map(b => b[0]), H = B.indexOf('head'), C = B.indexOf('chest'), Sp = B.indexOf('spine'); let v = 0;
  for (const h of out) for (let i = 0; i < N; i++) { const p = h.pts[i], a = h.pts[Math.max(0, i - 1)], b = h.pts[Math.min(N - 1, i + 1)], T = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), up = V(0, 0, 0).set(p[0] - F[0] * 1, p[1] - F[1] + 0.06, p[2] - F[2] - (h.front ? 0 : 0.25)).normalize(), sd = V().crossVectors(T, up).normalize(), nn = V().crossVectors(sd, T), w = h.w * (i === N - 1 ? 0.15 : 1 - 0.5 * i / N) * (0.85 + 0.3 * Math.sin(i * 2.1 + h.w * 900)), t = i / (N - 1), hd = h.front ? 1 : 1 - ss(0.38, 0.62, t), low = h.front ? 0 : ss(1.28, 1.08, p[1]) * (1 - hd);
    for (let k = 0; k < 3; k++, v++) { const e = k === 1 ? 0 : k - 1, o = k === 1 ? w * 0.55 : -w * 0.1; for (let c = 0; c < 3; c++) { pos[v * 3 + c] = p[c] + sd.getComponent(c) * e * w + nn.getComponent(c) * o; nor[v * 3 + c] = nn.getComponent(c) * (k === 1 ? 1 : 0.5) + sd.getComponent(c) * e * 0.8; } si.set([H, C, Sp, 0], v * 4); sw.set([hd, (1 - hd) - low, low, 0], v * 4); if (i && k) idx.push(v - 4, v - 1, v - 3, v - 3, v - 1, v); } }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); m.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); m.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); m.setIndex(idx); void rest; return m;
}

// ---------- her body ----------
// Bones rest unturned in the weeping posture, so a turn of 0 everywhere is the back bent over her hands. x turns forward, y to her left, z over to her right shoulder.
const CH = { k: 0, hp: 0, hy: 0, hz: 0, sp: 0, ch: 0, cr: 0, cy: 0, nk: 0, hd: 0, hw: 0, hr: 0, shrug: 0, jaw: 0, armL: 0, armR: 0, curl: 1, cloth: 1, thin: 0 }, UPRIGHT = { sp: -0.05, ch: -0.12, nk: -0.1, hd: -0.26 };
class Body {
  constructor(assets) {
    const S = this.S = unpack(assets.woods.mourner), b = this.b = {}, rest = this.rest = {}, list = []; this.group = new THREE.Group(); this.names = []; this.par = {}; this.off = {}; this.p = {}; this.q = {};
    for (const [n, par, at] of S.meta.bones) { const o = b[n] = new THREE.Bone(); o.name = n; rest[n] = V(...at); this.par[n] = par; this.off[n] = par ? rest[n].clone().sub(rest[par]) : rest[n].clone(); o.position.copy(this.off[n]); if (par) b[par].add(o); list.push(o); this.names.push(n); this.p[n] = rest[n].clone(); this.q[n] = Q(); }
    const tex = assets.tex, u = S.upper.attributes.uv; if (!S.scaled) { S.scaled = true; for (let i = 0; i < u.array.length; i++) u.array[i] *= 4; for (let i = 0; i < S.skirt.uv.length; i++) S.skirt.uv[i] *= 4; }
    const up = this.upper = new THREE.SkinnedMesh(S.upper, material(tex, true)); up.add(b.hips); up.updateMatrixWorld(true); up.bind(new THREE.Skeleton(list)); up.castShadow = up.receiveShadow = true; up.frustumCulled = false; this.group.add(up);
    const hr = this.hair = new THREE.SkinnedMesh(S.hair ||= hair(S, rest), fogged(new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 0.3, metalness: 0, side: THREE.DoubleSide }))); hr.bind(up.skeleton, up.bindMatrix); hr.castShadow = false; hr.receiveShadow = true; hr.frustumCulled = false; hr.visible = false; this.group.add(hr);
    const K = S.skirt, g = this.sg = new THREE.BufferGeometry(), dyn = a => { const x = new THREE.BufferAttribute(a, 3); x.setUsage(THREE.DynamicDrawUsage); return x; }; g.setAttribute('position', dyn(new Float32Array(K.ns * 3))); g.setAttribute('normal', dyn(new Float32Array(K.ns * 3))); g.setAttribute('uv', new THREE.BufferAttribute(K.uv, 2));
    const look = this.look = new Float32Array(K.ns * 3); for (let i = 0; i < K.ns; i++) { look[i * 3] = K.ao[i * K.nc] / 255; look[i * 3 + 1] = K.kind[i]; look[i * 3 + 2] = K.low[i]; } g.setAttribute('aLook', new THREE.BufferAttribute(look, 3)); g.setIndex(new THREE.BufferAttribute(K.idx, 1));
    const sk = this.skirt = new THREE.Mesh(g, material(tex, false)); sk.castShadow = sk.receiveShadow = true; sk.frustumCulled = false; this.group.add(sk);
    this.c = { ...CH }; this.w = { ...CH }; this.rate = {}; this.ph = Math.random(); this.v = 0; this.walk = 0; this.lag = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 }; this.ground = { a: 0, b: 0, c: 0 }; this.sob = 0; this.weep = 0; this.st = Math.random() * 9; this.face = V(...S.meta.face); this.faceOff = this.face.clone().sub(rest.head); this.eye = V(); this.breath = 0; this.arm = { L: this.limb('L'), R: this.limb('R') }; this.t = 0; this.aoK = -1;
  }
  limb(s) {
    const r = this.rest, a = r['uarm' + s], e = r['farm' + s], h = r['hand' + s], H = this.S.meta.hand[s], ax = i => V(H[0][i], H[1][i], H[2][i]), ua = e.clone().sub(a), fa = h.clone().sub(e), d = h.clone().sub(a).normalize(), pole = e.clone().sub(a); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const m = new THREE.Matrix4().makeBasis(ax(0), ax(1), ax(2));
    return { s, la: ua.length(), lf: fa.length(), da: ua.normalize(), df: fa.normalize(), pole, inv: Q().setFromRotationMatrix(m).invert(), x: ax(0), at: V(), dir: V(0, 1), palm: V(0, 0, 1), out: V(s === 'L' ? 1 : -1, -0.6, -0.4) };
  }
  // where a hand should go, in her own space: position of the wrist, where the fingers point, what the palm looks at, where the elbow points
  hand(s, at, dir, palm, out) { const a = this.arm[s]; a.at.copy(at); a.dir.copy(dir).normalize(); a.palm.copy(palm).normalize(); if (out) a.out.copy(out); }
  basis(y, ref, m) { const x = this._x ||= V(), z = this._z ||= V(); x.crossVectors(y, ref); if (x.lengthSq() < 1e-7) x.set(1, 0, 0); x.normalize(); z.crossVectors(x, y); return m.makeBasis(x, y, z); }
  orient(rest, rp, dir, pole, out) { const a = this._a ||= new THREE.Matrix4(), b = this._b ||= new THREE.Matrix4(); this.basis(rest, rp, a); this.basis(dir, pole, b); return out.setFromRotationMatrix(b.multiply(a.transpose())); }
  fk(n) { const o = this.b[n], par = this.par[n]; if (!par) { this.p[n].copy(o.position); this.q[n].copy(o.quaternion); } else { this.p[n].copy(o.position).applyQuaternion(this.q[par]).add(this.p[par]); this.q[n].copy(this.q[par]).multiply(o.quaternion); } }
  turnTo(n, x, y, z) { this.b[n].quaternion.setFromEuler((this._e ||= new THREE.Euler()).set(x, y, z, 'YXZ')); }
  reach(s, w) {
    const A = this.arm[s], u = this.b['uarm' + s], f = this.b['farm' + s], h = this.b['hand' + s], q1 = this._q1 ||= Q(), q2 = this._q2 ||= Q(), q3 = this._q3 ||= Q(), t = this._t ||= Q(), I = this._i ||= Q(); if (w < 0.004) { u.quaternion.identity(); f.quaternion.identity(); h.quaternion.identity(); return; }
    this.fk('clav' + s); const pq = this.q['clav' + s], S = (this._s ||= V()).copy(u.position).applyQuaternion(pq).add(this.p['clav' + s]), d = (this._d ||= V()).subVectors(A.at, S), L = clamp(d.length(), 0.1, (A.la + A.lf) * 0.997); d.normalize();
    const c = clamp((A.la * A.la + L * L - A.lf * A.lf) / (2 * A.la * L), -1, 1), p = (this._p ||= V()).copy(A.out); p.addScaledVector(d, -p.dot(d)).normalize(); const da = (this._da ||= V()).copy(d).multiplyScalar(c).addScaledVector(p, Math.sqrt(1 - c * c)), df = (this._df ||= V()).copy(d).multiplyScalar(L).addScaledVector(da, -A.la).normalize();
    this.orient(A.da, A.pole, da, p, q1); this.orient(A.df, A.pole, df, p, q2); const m = this._m ||= new THREE.Matrix4(), z = (this._hz ||= V()).copy(A.palm).addScaledVector(A.dir, -A.palm.dot(A.dir)).normalize(), x = (this._hx ||= V()).crossVectors(A.dir, z); q3.setFromRotationMatrix(m.makeBasis(x, A.dir, z)).multiply(A.inv);
    u.quaternion.copy(I.identity()).slerp(t.copy(pq).invert().multiply(q1), w); f.quaternion.copy(I.identity()).slerp(t.copy(q1).invert().multiply(q2), w); h.quaternion.copy(I.identity()).slerp(t.copy(q2).invert().multiply(q3), w);
  }
  // Crying: the breath goes in by three or four catches and comes out long and shaking.
  cry(dt) {
    this.st += dt; const per = 3.7, q = (this.st % per) / per, w = this.weep; let inn, shake;
    if (q < 0.3) { const n = q / 0.3 * 3.4, i = Math.floor(n), f = n - i; inn = (i + ss(0, 0.45, f)) / 3.4; shake = Math.exp(-f * 5) * Math.sin(f * 14) * 0.8; } else { const n = (q - 0.3) / 0.7; inn = 1 - ss(0, 0.85, n); shake = Math.sin(this.st * TAU * 4.7 + Math.sin(this.st * 3)) * (1 - n) * 0.55 * (0.6 + 0.4 * Math.sin(this.st * 2.3)); }
    this.breath = lerp(0.5 + 0.5 * Math.sin(this.t * 1.35), inn, w); this.sob = shake * w;
  }
  update(dt, t, speed, ax, az, spin) {
    this.S.upper.setDrawRange(0, this.upper.material.userData.bare.value ? this.S.upper.userData.bare : Infinity);
    this.t = t; const c = this.c, w = this.w, b = this.b, L = this.lag; for (const k in c) c[k] = damp(c[k], w[k], this.rate[k] || 4, dt); this.cry(dt);
    // steps: their rate stops growing long before her speed does, which is what makes it a glide
    this.v = damp(this.v, speed, 8, dt); this.ph = (this.ph + dt * Math.min(this.v / this.S.meta.stride, 0.85 + 0.42 * this.v)) % 1; this.walk = damp(this.walk, ss(0.06, 0.3, this.v) * (1 - c.k), 5, dt);
    const g = this.walk, ph = this.ph * TAU, k = c.k, hx = 0.014 * Math.sin(ph) * g, hy = (0.009 * Math.cos(2 * ph) - 0.006) * g - 0.545 * k, hz = -0.1 * k, hp = 0.02 * g + 0.12 * k, hw = 0.07 * Math.sin(ph) * g, H = this.hip = { x: hx, y: hy, z: hz, p: hp, w: hw };
    const h = b.hips; h.position.copy(this.rest.hips); h.position.x += hx; h.position.y += hy + c.hy; h.position.z += hz + c.hz; this.turnTo('hips', hp + c.hp, hw, 0);
    const br = this.breath, sob = this.sob; this.turnTo('spine', c.sp + 0.014 * sob, -hw * 0.6 + c.cy * 0.4, c.cr * 0.5 + 0.02 * Math.sin(ph) * g); this.turnTo('chest', c.ch - 0.035 * br + 0.03 * sob, -hw * 0.6 + c.cy * 0.6, c.cr * 0.5 - 0.02 * Math.sin(ph) * g);
    this.turnTo('neck', c.nk + 0.02 * br + 0.045 * sob, c.hw * 0.4, c.hr * 0.3); this.turnTo('head', c.hd + 0.05 * sob, c.hw * 0.6, c.hr * 0.7); const J = c.jaw; this.turnTo('jaw', J * 0.72 + 0.03 * sob, 0, 0); b.jaw.position.copy(this.off.jaw).add((this._j ||= V()).set(0, -0.012 * J, -0.002 * J));
    for (const s of ['L', 'R']) { const e = b['clav' + s], sg = s === 'L' ? 1 : -1; this.turnTo('clav' + s, 0, 0, sg * (c.shrug + 0.07 * br * (0.4 + this.weep * 0.6) + 0.06 * sob)); e.position.copy(this.off['clav' + s]); e.position.x *= 1 - 0.55 * c.thin; e.position.z += 0.02 * c.thin; const ua = b['uarm' + s]; ua.position.copy(this.off['uarm' + s]); ua.position.x *= 1 - 0.27 * c.thin; ua.position.y -= 0.022 * c.thin; }
    for (const n of ['hips', 'spine', 'chest', 'neck', 'head', 'clavR']) this.fk(n);
    for (const s of ['L', 'R']) { const W = c['arm' + s]; this.reach(s, W); const A = this.arm[s], cu = lerp(c.curl, 0, 0) ; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b[FINGERS[i] + 'abc'[j] + s].quaternion.setFromAxisAngle(A.x, (cu * [0.30, 0.55, 0.35][j] + (cu < 0.3 ? 0.10 * i * (j === 0) : 0)) + 0.03 * Math.sin(t * 1.7 + i * 1.3 + j) + 0.05 * sob * (j === 0)); }
    // what hangs loose arrives late
    const sp = (x, v, to) => { const kk = 58, dd = 5.2; L[v] += ((to - L[x]) * kk - L[v] * dd) * dt; L[x] += L[v] * dt; }; sp('x', 'vx', clamp(-ax * 0.035, -0.2, 0.2)); sp('z', 'vz', clamp(-az * 0.03 - speed * 0.045, -0.24, 0.2)); sp('y', 'vy', clamp(-spin * 0.12, -0.5, 0.5));
    this.turnTo('tail', -L.z * 0.9 + 0.1 * sob, 0, L.x * 1.5); this.turnTo('point', -L.z * 0.55 + 0.03 * sob, 0, L.x * 0.9); this.turnTo('linen', 0.05 * sob - L.z * 0.5, 0, L.x); b.linen.scale.setScalar(Math.max(0.001, c.cloth)); this.fk('uarmR'); this.fk('farmR'); this.fk('handR'); b.linen.quaternion.premultiply((this._lq ||= Q()).copy(this.q.handR).invert());   // linen keeps hanging straight when she straightens
    this.eye.copy(this.faceOff).applyQuaternion(this.q.head).add(this.p.head); this.drape(c, H);
  }
  drape(c, H) {
    const K = this.S.skirt, pos = this.sg.attributes.position.array, nor = this.sg.attributes.normal.array, { clips, frames, norms, hip, low } = K, k = clamp(c.k), g = this.walk * (1 - k), s = 1 - k - g, st = clips.stand[0], [w0, wn] = clips.walk, kn = clips.kneel[0], q = this.ph * wn, i0 = Math.floor(q) % wn, f = q - Math.floor(q);
    const A = frames[st], An = norms[st], B = frames[w0 + i0], Bn = norms[w0 + i0], C = frames[w0 + (i0 + 1) % wn], Cn = norms[w0 + (i0 + 1) % wn], D = frames[kn], Dn = norms[kn], gb = g * (1 - f), gc = g * f, L = this.lag, G = this.ground;
    const cp = Math.cos(c.hp), sp = Math.sin(c.hp), oy = this.rest.hips.y + H.y, oz = this.rest.hips.z + H.z, breeze = 0.004 * Math.sin(this.t * 0.9) + 0.003 * Math.sin(this.t * 2.3 + 1);
    for (let i = 0, j = 0; i < K.ns; i++, j += 3) {
      let x = A[j] * s + B[j] * gb + C[j] * gc + D[j] * k, y = A[j + 1] * s + B[j + 1] * gb + C[j + 1] * gc + D[j + 1] * k, z = A[j + 2] * s + B[j + 2] * gb + C[j + 2] * gc + D[j + 2] * k; const l = low[i] * (1 - k * 0.8), u = hip[i];
      if (l > 0) { const tw = L.y * l, X0 = x; x = x - 0 + tw * z + (L.x + breeze * Math.sin(X0 * 9 + z * 5)) * l; z = z - tw * X0 + L.z * l; }
      if (u > 0) { const dy = y - oy, dz = z - oz, ny = oy + dy * cp - dz * sp + c.hy, nz = oz + dy * sp + dz * cp + c.hz; y += (ny - y) * u; z += (nz - z) * u; }
      pos[j] = x; pos[j + 1] = y + (G.a * x + G.b * z + G.c) * (1 - ss(0.05, 0.65, y)); pos[j + 2] = z;
      nor[j] = An[j] * s + Bn[j] * gb + Cn[j] * gc + Dn[j] * k; nor[j + 1] = An[j + 1] * s + Bn[j + 1] * gb + Cn[j + 1] * gc + Dn[j + 1] * k; nor[j + 2] = An[j + 2] * s + Bn[j + 2] * gb + Cn[j + 2] * gc + Dn[j + 2] * k;
    }
    this.sg.attributes.position.needsUpdate = this.sg.attributes.normal.needsUpdate = true;
    const o = Math.round(k * 20); if (o !== this.aoK) { this.aoK = o; const cl = Object.keys(clips), a = cl.indexOf('stand'), b = cl.indexOf('kneel'); for (let i = 0; i < K.ns; i++) this.look[i * 3] = lerp(K.ao[i * K.nc + a], K.ao[i * K.nc + b], o / 20) / 255; this.sg.attributes.aLook.needsUpdate = true; }
  }
}

// ---------- where bare wet feet have stood ----------
const FEET = 26;
// One sole as the wet leaves it, x across (big toe at -x), y from the heel, metres. Two of them side by side in the picture: a clean one, and one that slid. r: tone, a: how wet
function sole() {
  const w = 128, h = 288, d = new Uint8Array(w * 2 * h * 4), R = P.rng(9), T = Array.from({ length: 1024 }, () => R()), at = (i, j) => T[((i & 31) * 32 + (j & 31))], N = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = ss(0, 1, x - i), g = ss(0, 1, y - j); return lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g) - 0.5; };
  const line = (K, y) => { let k = 0; while (k < K.length - 2 && y > K[k + 1][0]) k++; const [a, p] = K[k], [b, q] = K[k + 1]; return lerp(p, q, ss(0, 1, clamp((y - a) / (b - a)))); }, IN = [[0.004, -0.012], [0.014, -0.023], [0.038, -0.030], [0.105, -0.019], [0.160, -0.043], [0.194, -0.041], [0.204, -0.026]], OUT = [[0.004, 0.016], [0.014, 0.027], [0.038, 0.034], [0.105, 0.036], [0.158, 0.043], [0.180, 0.038], [0.190, 0.020]];
  const TOES = [[-0.0280, 0.2220, 0.0190, 0.0235], [-0.0045, 0.2235, 0.0120, 0.0155], [0.0125, 0.2165, 0.0110, 0.0140], [0.0265, 0.2060, 0.0100, 0.0130], [0.0385, 0.1925, 0.0095, 0.0115]];
  const far = (x, y) => { let s = Math.max(line(IN, y) - x, x - line(OUT, y), 0.006 - y, y - 0.200 + 0.32 * Math.max(0, x + 0.02)); TOES.forEach(([a, b, p, q], i) => { const e = (Math.hypot((x - a) / p, (y - b) / q) - 1) * Math.min(p, q), k = i ? 0.0035 : 0.0025, m = clamp(0.5 + 0.5 * (s - e) / k); s = lerp(s, e, m) - k * m * (1 - m); }); return s; };      // metres outside the edge
  for (let v = 0; v < 2; v++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let x = (i + 0.5) / w * 0.12 - 0.06, y = (j + 0.5) / h * 0.27 - 0.008; const n = N(x * 90 + v * 7, y * 90) * 0.0055 + N(x * 260, y * 260 + v * 5) * 0.0038 + N(x * 700, y * 700) * 0.0022; let a = 0, e = far(x, y) + n;
    a = ss(0.0022, -0.0050, e); if (v) for (let q = 1; q < 9; q++) a = Math.max(a, ss(0.002, -0.006, far(x - 0.0011 * q, y + 0.0030 * q) + n * 1.8) * (0.80 - 0.075 * q));      // the heel slid back and a little out
    const load = 0.86 + 0.14 * Math.max(ss(0.055, 0.02, Math.hypot(x - 0.003, y - 0.036)), ss(0.06, 0.02, Math.hypot(x + 0.012, y - 0.170)), ss(0.022, 0.008, Math.hypot(x + 0.0285, y - 0.2205))), dry = ss(-0.15, 0.75, N(x * 130 + 3, y * 110 + v * 9) + 0.6 * N(x * 420, y * 420)); a *= y > 0.196 - 0.3 * Math.max(0, x) ? 1 - 0.15 * dry : load * (1 - 0.42 * dry);
    const o = (j * w * 2 + v * w + i) * 4; d[o] = d[o + 1] = d[o + 2] = 255 * clamp(0.45 + N(x * 170, y * 170 + 11) * 0.9 + 0.35 * ss(-0.006, 0.0, e)); d[o + 3] = 255 * a; }
  return { w: w * 2, h, d };
}
function feet(scene) {
  const { w, h, d } = sole(), t = new THREE.DataTexture(d, w, h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  const m = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false }); m.onBeforeCompile = s => {      // the water darkens the ground. aSide: which foot by its sign; 2 and over: the one that slid; the rest: how wet
    s.vertexShader = 'attribute float aSide; varying float vWet;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n { float k = abs( aSide ), v = step( 2., k ); if ( aSide > 0. ) vMapUv.x = 1. - vMapUv.x; vMapUv.x = ( clamp( vMapUv.x, .01, .99 ) + v ) * .5; vWet = k - 2. * v; }').replace('#include <shadowmap_vertex>', 'worldPosition.y += .05;\n#include <shadowmap_vertex>\n worldPosition.y -= .05;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n { float l = length( mvPosition.xyz ); vec4 q = projectionMatrix * vec4( mvPosition.xyz * ( 1. - ( .03 + .028 * l ) / l ), 1. ); gl_Position.z = q.z / q.w * gl_Position.w; }');
    s.fragmentShader = 'varying float vWet;\n' + s.fragmentShader.replace('#include <map_fragment>', 'vec4 fT = texture2D( map, vMapUv ); diffuseColor.rgb = mix( vec3( .0036, .0030, .0023 ), vec3( .0115, .0095, .0073 ), fT.r ); diffuseColor.a = fT.a * .95 * vWet;'); }; m.customProgramCacheKey = () => 'feet';
  const g = new THREE.PlaneGeometry(0.12, 0.27).rotateX(-Math.PI / 2).rotateY(Math.PI); g.setAttribute('aSide', new THREE.InstancedBufferAttribute(new Float32Array(FEET), 1)); const i = new THREE.InstancedMesh(g, outdoor(m), FEET); i.count = 0; i.visible = false; i.frustumCulled = false; i.receiveShadow = true; i.renderOrder = 8; i.name = 'bare feet'; scene.add(i); return i;
}

// ---------- what she does ----------
export class Mourner extends Hunter {
  static load(out) { const m = {}; const url = 'assets/woods/mourner-body'; return [async () => { m.meta = await (await fetch(url + '.json')).json(); }, async () => { m.buf = await (await fetch(url + '.bin')).arrayBuffer(); out.mourner = m; }]; }
  constructor(scene, assets, world) {
    super(scene, assets, world, 'mourner'); const B = this.body = new Body(assets); this.group.add(B.group); this.mode = 'wander'; this.weeping = 0; this.vel = { x: 0, z: 0, s: 0 }; this.mark = V(); this.goal = { x: 0, z: 0 }; this.side = 1; this.vox = null; this.voxT = 0; this.susp = 0; this.lightT = 0; this.last = { x: 0, z: 0, yaw: 0 };
    // the mound: earth turned not long ago, as long as somebody is tall
    const g = new THREE.SphereGeometry(1, 40, 18, 0, TAU, 0, Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 23 + z * 9) * Math.sin(z * 31 - x * 7) * 0.5 + Math.sin(x * 61 + 2) * Math.sin(z * 47) * 0.5; p.setXYZ(i, x * (0.95 + 0.03 * n), y ** 1.15 * 0.36 + n * 0.035 * y - 0.06, z * (0.43 + 0.04 * n)); const k = 0.7 + 0.35 * n; col.set([0.030 * k, 0.034 * k, 0.038 * k], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) * 0.9, p.getZ(i) * 0.9); g.computeVertexNormals(); this.mound = new THREE.Mesh(g, outdoor(new THREE.MeshLambertMaterial({ vertexColors: true, map: assets.tex.dirt_floor_d }))); this.mound.receiveShadow = true;
    // ground mist, hardly there, so that something dark going by has something to be dark against. Only while the torch is out.
    const vm = this.veil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uT: { value: 0 } }, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 q;uniform float uK,uT;${NOISE}void main(){float x=(q.x-.5)*2.,n=mN(vec3(q.x*5.+uT*.05,q.y*2.5,uT*.09))*.65+mN(vec3(q.x*13.-uT*.04,q.y*6.,uT*.13))*.35;float a=exp(-x*x*2.6)*smoothstep(1.,.75,abs(x))*smoothstep(0.,.10,q.y)*pow(1.-smoothstep(.12,1.,q.y+.30*(n-.5)+.22*abs(x)),1.5)*(.45+.95*n);gl_FragColor=vec4(vec3(.0050,.0059,.0070)*a*uK,1.);}` })); vm.scale.set(14, 5, 1); vm.renderOrder = 9; vm.frustumCulled = false; vm.visible = false; vm.name = 'ground mist'; scene.add(vm); this.mound.visible = false; scene.add(this.mound);
    this.waits = 0; this.out = { x: 0, z: 0 }; this.prints = feet(scene); this.trod = [];
    const m = this.others = new THREE.InstancedMesh(B.S.mine ||= this.still(), outdoor(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), CROWD); for (let i = 0; i < CROWD; i++) m.setColorAt(i, new THREE.Color(1, 1, 1)); m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = true; scene.add(m);
  }
  // Herself with her back turned, arms hanging, in under five thousand triangles: every 4 cm of her becomes one point
  still() {
    const B = this.body, S = B.S, C = 0.046, map = new Map(), pos = [], col = [], num = [], idx = [], had = new Set(), v = V(), F = S.meta.face, r = P.rng(5); this.state = 'stand'; this.pose = 'back'; this.want(1); for (const k in B.c) B.c[k] = B.w[k]; B.update(0.02, 1, 0, 0, 0, 0); B.group.updateMatrixWorld(true);
    const add = (part, x, y, z, c) => { const k = part + '|' + Math.floor(x / C) + '|' + Math.floor(y / C) + '|' + Math.floor(z / C); let i = map.get(k); if (i === undefined) { map.set(k, i = num.length); num.push(0); pos.push(0, 0, 0); col.push(0, 0, 0); } num[i]++; pos[i * 3] += x; pos[i * 3 + 1] += y; pos[i * 3 + 2] += z; for (let j = 0; j < 3; j++) col[i * 3 + j] += c[j]; return i; };
    const part = (name, index, n, at, paint) => { const id = new Map(), g = i => { let q = id.get(i); if (q === undefined) { at(i); id.set(i, q = add(name, v.x, v.y, v.z, paint(i))); } return q; }; for (let t = 0; t < n; t += 3) { const a = g(index[t]), b = g(index[t + 1]), c = g(index[t + 2]); if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (had.has(k)) continue; had.add(k); idx.push(a, b, c); } };
    const U = S.upper, up = U.attributes.position, wh = U.attributes.aWhat, ao = U.attributes.aLook, hc = [0.009, 0.0078, 0.007]; part('b', U.index.array, U.userData.bare, i => { v.fromBufferAttribute(up, i); B.upper.applyBoneTransform(i, v); }, i => { const k = wh.array[i * 4], o = 0.35 + 0.65 * ao.array[i * 4] / 255; if (k < 30) { const q = (0.052 + 0.034 * r()) * o; return [q, q * 0.97, q * 0.97]; } if (k < 200) return [0.02, 0.02, 0.022]; const y = up.getY(i) - F[1], z = up.getZ(i) - F[2], hz = 0.8776 * z - 0.4794 * y, hy = 0.8776 * y + 0.4794 * z; return hy > -0.09 && hz < 0.05 && Math.hypot(hy, hz) < 0.2 ? hc : [0.21 * o, 0.18 * o, 0.165 * o]; });
    const H = B.hair.geometry, hp = H.attributes.position; part('h', H.index.array, H.index.count, i => { v.fromBufferAttribute(hp, i); B.hair.applyBoneTransform(i, v); }, () => hc);
    const sk = B.sg.attributes.position, sn = B.sg.attributes.normal, K = S.skirt, i0 = idx.length, n0 = num.length, nn = []; part('s', K.idx, K.idx.length, i => v.fromBufferAttribute(sk, i), i => { const q = 0.036 * (0.16 + 0.84 * B.look[i * 3] ** 1.6) * (0.75 + 0.5 * r()); return [q, q * 0.97, q * 0.96]; });
    for (const k of map.keys()) if (k[0] === 's') nn.push([0, 0, 0]); for (let i = 0; i < sk.count; i++) { const k = map.get('s|' + Math.floor(sk.getX(i) / C) + '|' + Math.floor(sk.getY(i) / C) + '|' + Math.floor(sk.getZ(i) / C)); if (k >= n0) { const a = nn[k - n0]; a[0] += sn.getX(i); a[1] += sn.getY(i); a[2] += sn.getZ(i); } }
    for (let i = 0; i < num.length; i++) for (let j = 0; j < 3; j++) { pos[i * 3 + j] /= num[i]; col[i * 3 + j] /= num[i]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3)); g.setIndex(idx); // the pleats: the cloth's own way out, else half of them are black
    for (let t = i0; t < idx.length; t += 3) { const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], p = i => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), f = p(b).sub(p(a)).cross(p(c).sub(p(a))), m = nn[a - n0].map((x, j) => x + nn[b - n0][j] + nn[c - n0][j]); if (f.x * m[0] + f.y * m[1] + f.z * m[2] < 0) { idx[t + 1] = c; idx[t + 2] = b; } }
    g.setIndex(idx); g.computeVertexNormals(); nn.forEach((a, i) => { const L = Math.hypot(...a) || 1; g.attributes.normal.setXYZ(n0 + i, a[0] / L, a[1] / L, a[2] / L); });  this.state = 'gone'; this.pose = null; return g;
  }
  // ---- being somewhere
  appear(x, z, o = {}) {
    if (o.pose === 'back' && o.yaw !== undefined && P.sOf(x, z) > P.LENGTH - 45) o = { ...o, pose: 'window' };                 // before your lit window she is only an outline: the shawl, the bent head
    const pose = o.pose || 'stand', same = this.active && this.state === 'stand' && this.pose === pose && Math.hypot(x - this.pos.x, z - this.pos.z) < 1.5 && (o.level ?? 0) === this.pos.level, age = this.age, B = this.body;
    if (pose === 'kneel' && !same && !o.exact && !o.level && this.world.G?.player) { const e = this.world.G.player.pos, d = Math.hypot(x - e.x, z - e.z); if (P.trail(e.x, e.z).d < 2.5 && d > 6.5 && d < 14) { const q = this.kneelAt(P.sOf(e.x, e.z), { x, z, r: 6 }); if (q) { x = q.x; z = q.z; o = { ...o, yaw: undefined }; } } }     // she moves up to 6 m to where you can see her
    if (o.yaw === undefined) o = { ...o, yaw: pose === 'back' || pose === 'kneel' || pose === 'washing' || pose === 'crowd' ? this.away(x, z) + (pose === 'back' ? 0 : pose === 'crowd' ? 0.3 : pose === 'kneel' ? 0.3 : 0.9) : pose === 'far' ? this.away(x, z) + 1.0 : pose === 'pen' ? 0.5 : undefined };
    if (pose === 'pen') { const c = P.PENS.find(q => x > q.x0 - 0.2 && x < q.x1 + 0.2 && z > 7.5); if (c && !same) { this.pen = c; x = c.x1 - 0.42; z = c.z1 - 0.45; o.yaw = 0.62; } else if (same) { x = this.pos.x; z = this.pos.z; o.yaw = this.yaw; } }
    const by = pose === 'kneel' && this.spot && Math.hypot(x - this.spot.x, z - this.spot.z) < 0.6 ? this.spot : null; if (by && o.yaw !== by.yaw) o = { ...o, yaw: by.yaw }; if (!by) this.waysideOn = false; if (!same) { this.printsAt = 0; this.fresh = null; } super.appear(x, z, o); if (same) { this.age = age; return this; }                              // called again and again while the story walks her along: keep the stride
    this.last.x = x; this.last.z = z; this.last.yaw = this.yaw; this.pos.way = undefined; this.seen = this.susp = this.lightT = 0; this.mode = 'wander'; this.modeT = 0; this.turned = 0; this.passed = 0; this.near = 0; this.vel.s = 0; B.v = B.walk = 0; Object.assign(B.lag, { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0 });
    { const u = B.upper.material.userData.bare; u.value = WET[pose] || 0; B.hair.visible = !!WET[pose]; } this.mound.visible = pose === 'kneel'; if (this.mound.visible) { const a = this.yaw, mx = x + Math.sin(a) * 0.95, mz = z + Math.cos(a) * 0.95; this.mound.position.set(mx, this.world.groundAt(mx, mz, 0), mz); this.mound.rotation.y = a; }
    if (pose === 'crowd') this.crowd(this.around(x, z), true); if (by) { this.way = { s: by.s, quiet: 0, T: 0 }; this.waysideOn = true; this.waits = this.stood = this.beenSeen = this.trod.length = 0; } this.want(1); for (const k in B.c) B.c[k] = B.w[k]; this.show(0.001, 0); return this;
  }
  // Where somebody low can be seen from the path: not behind a trunk, a rise or the scrub. near: { x, z, r } or nothing (then about 8 m from s metres along). Returns { x, z } or null
  kneelAt(s, near) {
    const W = this.world, eye = [0, 2, -2].map(k => { const a = P.at(clamp(s + k, 0, P.LENGTH - 2)); return [a.x, W.groundAt(a.x, a.z, 0) + 1.42, a.z]; }), E = eye[0], T = P.at(clamp(s, 0, P.LENGTH - 2)), lamp = [E[0] + T.dz * 0.3, E[1] - 0.35, E[2] - T.dx * 0.3];
    const over = (e, x, y, z) => { for (let i = 3; i < 12; i++) { const t = i / 12, qx = lerp(e[0], x, t), qz = lerp(e[2], z, t); if (W.groundAt(qx, qz, 0) + (P.trail(qx, qz).d < 1.1 ? 0.05 : 0.5) * ss(1, 0.9, t) > lerp(e[1], y, t)) return false; } return true; }, see = (e, x, y, z, k = 'sight') => !W.blocked(e[0], e[1], e[2], x, y, z, k), list = [];
    for (let ds = -1; ds <= 10; ds += 0.9) for (let off = -9; off <= 9; off += 0.75) { if (Math.abs(off) < 2.2) continue; const q = P.beside(clamp(s + ds, 0, P.LENGTH - 2), off), d = Math.hypot(q.x - E[0], q.z - E[2]), nd = near ? Math.hypot(q.x - near.x, q.z - near.z) : 0; if (d < 5 || d > 10.5 || near && nd > near.r || !P.free(q.x, q.z, 0.45)) continue; const y = W.groundAt(q.x, q.z, 0); list.push({ x: q.x, z: q.z, y, d, k: -Math.abs(d - 7.7) * 0.09 - nd * 0.03 + clamp(y - E[1] + 1.42, -0.5, 0.6) * 0.3 }); }
    if (near) { const d = Math.hypot(near.x - E[0], near.z - E[2]); list.push({ x: near.x, z: near.z, y: W.groundAt(near.x, near.z, 0), d, k: 0.9 }); }      // where she was put, if that is any good at all
    list.sort((a, b) => b.k - a.k); let best = null; for (const q of list) { const sx = (q.z - E[2]) / q.d * 0.24, sz = -(q.x - E[0]) / q.d * 0.24; let n = 0; for (const h of [0.95, 0.65, 0.4, 0.2]) if (over(E, q.x, q.y + h, q.z)) n++; if (best && q.k + 2.2 <= best.k) break; if (n < 2 || best && q.k + n * 0.25 + 1.2 <= best.k) continue; let v = 0; for (const u of [-1, 0, 1]) for (const h of [0.45, 0.9]) v += see(E, q.x + sx * u, q.y + h, q.z + sz * u) ? 1 / 6 : 0; if (v < 0.6) continue; if (!see(lamp, q.x, q.y + 0.75, q.z, 'light')) v -= 0.4; if (see(eye[1], q.x, q.y + 0.8, q.z)) v += 0.1; if (see(eye[2], q.x, q.y + 0.8, q.z)) v += 0.1; const k = q.k + n * 0.25 + v; if (!best || k > best.k) best = { x: q.x, z: q.z, k: +k.toFixed(2) }; } return best;
  }
  away(x, z) { const p = this.world.G?.player?.pos; return p ? Math.atan2(x - p.x, z - p.z) : 0; }
  around(x, z) { const r = P.rng(Math.round(Math.abs(x * 7 + z * 13)) + 3), out = []; for (let i = 0; i < 90 && out.length < 8; i++) { const a = r() * TAU, d = 4 + r() * 16, q = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }; if (P.free(q.x, q.z, 0.5) && P.trail(q.x, q.z).d > 4 && out.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 2.6)) out.push(q); } return out; }
  crowd(list, as) {
    const m = this.others, G = this.world.G; this.lost = 0; this.eyed = 0; if (!list?.length) { if (m.visible && G?.player && this.crowdSeen(G)) this.late = 1; else this.gather([]); return; }      // they are never seen to go
    this.late = 0; this.gather(this.pose === 'back' && !as ? this.between() : list);
  }
  gather(l) { const m = this.others, M = new THREE.Matrix4(), q = Q(), s = V(); this.them = l = l.slice(0, CROWD); this.late = 0; l.forEach((o, i) => { o.yaw ??= this.away(o.x, o.z) + [0.38, -0.27, 0.12][i]; const k = o.s ?? [0.98, 1.02, 0.955][i]; q.setFromAxisAngle(Y, o.yaw); m.setMatrixAt(i, M.compose(V(o.x, this.world.groundAt(o.x, o.z, 0) - 0.03, o.z), q, s.set(k, k, k))); }); m.count = l.length; m.instanceMatrix.needsUpdate = true; m.visible = l.length > 0; if (l.length) this.lamp = true; }
  // Beside trunks beyond the end of the boards, half hidden, too far for the light when they come
  between() {
    const W = this.world, G = W.G, p = G.player, e = p.eye, s0 = P.sOf(p.pos.x, p.pos.z), l = [], out = []; for (let ds = 11; ds <= 20; ds += 0.5) for (const sd of [-1, 1]) for (let off = 2.4; off <= 8; off += 0.5) {
      const q = P.beside(clamp(s0 + ds, 0, P.LENGTH - 2), sd * off), d = Math.hypot(q.x - e.x, q.z - e.z); if (d < 13) continue; const gy = W.groundAt(q.x, q.z, 0) + 0.9, wood = r => [0, 0.785, 1.571, 2.356].some(a => W.blocked(q.x - Math.sin(a) * r, gy, q.z - Math.cos(a) * r, q.x + Math.sin(a) * r, gy, q.z + Math.cos(a) * r, 'solid')); if (wood(0.36)) continue; let near = 99; for (let b = P.S.bog1 - 20; b <= P.S.bog1; b += 1.5) { const a = P.at(b); near = Math.min(near, Math.hypot(a.x - q.x, a.z - q.z)); } if (near < 6 || Math.hypot(q.x - this.pos.x, q.z - this.pos.z) < 3.2) continue;
      let k = wood(1.3) ? 0.9 : 0; for (const f of [ds - 9, ds - 10.5, ds - 12]) { const a = P.at(clamp(s0 + f, 0, P.LENGTH - 2)), ey = W.groundAt(a.x, a.z, 0) + 1.5, dx = q.x - a.x, dz = q.z - a.z, L = Math.hypot(dx, dz), y = W.groundAt(q.x, q.z, 0), an = Math.abs(turn(Math.atan2(dx, dz) - Math.atan2(a.dx, a.dz))); let v = 0; for (const u of [-0.2, 0, 0.2]) for (const h of [0.7, 1.35]) v += W.blocked(a.x, ey, a.z, q.x - dz / L * u, y + h, q.z + dx / L * u, 'sight') ? 0 : 1 / 6; k += (v < 0.3 ? 0 : 1 - Math.abs(v - 0.67) * 0.8) * ss(0.52, 0.36, an) * ss(0.12, 0.24, an); } if (k > 0.5) l.push({ x: q.x, z: q.z, k: k + 0.2 * Math.random(), sd }); }
    l.sort((a, b) => b.k - a.k); for (const q of l) if (out.length < CROWD && out.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 3) && out.filter(o => o.sd === q.sd).length < 2) out.push({ x: q.x, z: q.z, sd: q.sd }); return out;
  }
  // Which of them the light shows just now
  inLight(G, o, r = 16) { const p = G.player, e = p.eye, d = Math.hypot(o.x - e.x, o.z - e.z), dip = (p.interference || 0) > 0.7 || !p.torchOn; return !dip && d < r && Math.abs(turn(Math.atan2(o.x - e.x, o.z - e.z) - this.facing(G))) < this.half(G) + 0.12; }
  crowdSeen(G) { return this.them?.some(o => this.inLight(G, o)); }
  // At the rim of the beam the eye gives them back what the lamp does not: as grey as she is herself, never lighter
  dim(G) { const m = this.others, e = G.player.eye, f = this.facing(G); this.them.forEach((o, i) => { const d = Math.hypot(o.x - e.x, o.z - e.z), an = turn(Math.atan2(o.x - e.x, o.z - e.z) - f), k = clamp((d / 9) ** 1.7 * (1 + (an / 0.27) ** 2), 1, RIM); m.setColorAt(i, new THREE.Color(k, k, k)); }); m.instanceColor.needsUpdate = true; }
  crowds(dt, G) { // look away, and there is one less
    const l = this.them; if (!l?.length) return; this.dim(G); if (this.late) { if (!this.crowdSeen(G)) this.gather([]); return; } for (const o of l) if (this.inLight(G, o, 14.5) && Math.abs(turn(Math.atan2(o.x - G.player.eye.x, o.z - G.player.eye.z) - this.facing(G))) < 0.5) o.t = (o.t || 0) + dt;
    if (!this.lost && l.length > 1) { const o = l.find(o => o.t > 0.8 && !this.inLight(G, o)); if (o) { this.lost = 1; this.gather(l.filter(q => q !== o)); this.dim(G); } }
  }
  hunt(k = 0.3) { if (this.state === 'grab') return this; if (this.state !== 'hunt') { this.mode = 'wander'; this.modeT = 0; this.goal.x = this.pos.x; this.goal.z = this.pos.z; this.mound.visible = false; this.crowd(null); this.clear = 0; this.C = null; this.crossed = false; this.darkT = this.runT = 0; this.runner = this.fast = this.waysideOn = false; } return super.hunt(k); }
  despawn() { super.despawn(); this.waysideOn = this.runner = this.fast = false; this.runT = 0; this.veil.visible = false; this.veil.material.uniforms.uK.value = 0; this.hushed(); this.mound.visible = false; this.crowd(null); }
  hear(pos, loud) { if (this.state !== 'hunt') return; const d = Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z), k = clamp(loud * 1.3 - d * 0.055); if (k > 0.08) { this.susp = Math.max(this.susp, k * 0.9); if (this.mode === 'wander' || this.mode === 'alert') { this.to('alert'); this.mark.set(pos.x, 0, pos.z); } } }
  catch() { if (this.state === 'grab') return; this.gt = 0; const e = this.world.G.player.eye; this.gdir = Math.atan2(this.pos.x - e.x, this.pos.z - e.z); super.catch(); }

  // ---- kneeling beside the path, just after the cabin. You have to go by her at two metres
  kneelBy(s) {
    const W = this.world; let best = null;
    const G = W.G, e = G.player.eye; this.asked = s < (this.askedS ?? 0) ? 1 : (this.asked || 0) + 1; this.askedS = s; for (let ds = 9; ds <= 21; ds += 0.5) for (const sd of [-1, 1]) for (const off of [1.4, 1.6, 1.9]) { if (s + ds > P.LENGTH - 8) continue; const q = P.beside(s + ds, sd * off), y = W.groundAt(q.x, q.z, 0); if (!P.free(q.x, q.z, 0.4) || P.trail(q.x, q.z).d < 1.3) continue; let k = -Math.abs(ds - 13) * 0.04; if (this.shows(e, q, y) && this.inLight(G, q, 15.5)) continue;       // not under your eyes
      { let first = 0; for (const b of [16, 14.5, 13, 11.5, 10, 9]) { const a = P.at(Math.max(0, s + ds - b)); if (s + ds - b >= s - 1 && this.shows({ x: a.x, y: W.groundAt(a.x, a.z, 0) + 1.5, z: a.z }, q, y)) { first = b; break; } } k += first && first <= 10 ? 1.2 : first <= 11.5 ? 0.8 : 0; let see = 0; for (const b of [10, 8.5, 7, 5.5, 4.2, 3]) { const a = P.at(Math.max(0, s + ds - b)); see += this.shows({ x: a.x, y: W.groundAt(a.x, a.z, 0) + 1.5, z: a.z }, q, y, 1); } if (see < 17 && this.asked < 9) continue; k += see * 0.35; }
      for (const [b, w] of [[11, 0.7], [8.5, 1], [7, 1.3], [5.5, 1.3], [4, 1], [2.5, 0.8]]) { const a = P.at(s + ds - b), ey = W.groundAt(a.x, a.z, 0) + 1.5; for (const h of [0.35, 0.8]) { let ok = !W.blocked(a.x, ey, a.z, q.x, y + h, q.z, 'sight'); for (let i = 2; ok && i < 9; i++) { const t = i / 10, x = lerp(a.x, q.x, t), z = lerp(a.z, q.z, t); if (W.groundAt(x, z, 0) + (P.trail(x, z).d < 1.1 ? 0 : 0.5 * ss(1, 0.85, t)) > lerp(ey, y + h, t)) ok = false; } if (ok) k += w * (h > 0.5 ? 0.6 : 0.4); } if (b > 3) { const c = P.at(s + ds - b + 7); k += w * ss(0.34, 0.12, Math.abs(turn(Math.atan2(q.x - a.x, q.z - a.z) - Math.atan2(c.x - a.x, c.z - a.z)))); } }      // and in the middle of the light, for somebody who only follows the path
      if (!best || k > best.k) { const a = P.at(s + ds - 7); best = { k, x: q.x, z: q.z, s: s + ds, yaw: Math.atan2(q.x - a.x, q.z - a.z) }; } }
    return (this.spot = best && best.k > 3 ? best : null);
  }
  shows(e, q, y, all) { const W = this.world, l = Math.hypot(q.x - e.x, q.z - e.z) || 1, nx = (q.z - e.z) / l * 0.16, nz = -(q.x - e.x) / l * 0.16; let n = 0; for (const u of [-1, 1]) for (const h of [0.45, 0.85]) if (!W.blocked(e.x, e.y, e.z, q.x + nx * u, y + h, q.z + nz * u, 'sight')) n++; return all ? n : n > 1; }
  wayside(s) { const q = !this.active && this.kneelBy(s); if (!q) return false; this.appear(q.x, q.z, { pose: 'kneel', exact: true }); return true; }
  byWay(dt, G) {
    const w = this.way, p = G.player, d = this.distance(), s = P.sOf(p.pos.x, p.pos.z), eye = this.watched(G); w.T += dt; if (p.torchOn && d < 13 && eye > 0.3) this.beenSeen += dt; if (w.quiet) w.quiet += dt;
    if (!w.quiet && (s > w.s + 4 || d < 1.1)) { w.quiet = 0.01; this.hushed(); }                                          // it stops. Nothing else
    if (w.quiet && d < 0.62) return this.catch(); if (s < w.s - 40 || w.T > 150 && !eye) return this.despawn();
    if (w.quiet > 1.1 && !eye) { // behind you, where the crying was: one wet step
      const at = { x: this.pos.x, y: this.pos.y, z: this.pos.z }; G.audio.play('step_bog', { pos: at, gain: 1.5 }); G.audio.play('cloth_wet', { pos: { ...at, y: at.y + 0.5 }, gain: 0.8 }); this.despawn(); }
  }
  // Somebody runs: she is where they are running to
  intercept(a = 13, b = 17) {
    const W = this.world, G = W.G, p = G?.player; if (!p || p.pos.level !== 0 || this.state === 'grab') return false; if (this.runner) return true; const s = P.sOf(p.pos.x, p.pos.z), v = p.vel || { x: 0, z: 0 }, q0 = P.at(s), way = v.x * q0.dx + v.z * q0.dz < -0.3 ? -1 : 1; let best = null;
    for (let D = a; D <= b; D += 0.5) { const at = s + way * D; if (at < 1 || at > P.LENGTH - 3) continue; const q = P.beside(at, rnd(-0.35, 0.35)), y = W.groundAt(q.x, q.z, 0) + 1.3, e = p.eye, seen = p.torchOn && !W.blocked(e.x, e.y, e.z, q.x, y, q.z, 'sight'), k = (seen ? D < 15 ? -2 : -0.3 : 0.4) - Math.abs(D - 15.5) * 0.06; if (!best || k > best.k) best = { k, ...q }; }
    if (!best || best.k < -1) return false; if (this.state !== 'hunt') { this.appear(best.x, best.z, { pose: 'stand' }); this.hunt(this.pressure || 0.4); } this.put(best.x, best.z, this.away(best.x, best.z)); this.C = null; this.runner = true; this.runT = this.ranOn = 0; this.mark.set(p.pos.x, 0, p.pos.z); this.susp = 1; this.seen = 0.5; this.weeping = 1; this.cryK = 1; this.to('wall'); this.modeT = 0; return true;
  }
  ahead(a = 13, b = 17) { return this.intercept(Math.max(a, 13), Math.max(b, 17)); }
  // The next foot, for whoever turns the light on afterwards
  tread(x, z, yaw, side, out = 0.10, on = 0, slid = 0) { this.trod.push([x + Math.cos(yaw) * side * 0.062 + Math.sin(yaw) * on, z - Math.sin(yaw) * side * 0.062 + Math.cos(yaw) * on, yaw + side * out, side, slid]); if (this.trod.length > FEET) this.trod.shift(); }
  lay() {
    const m = this.prints, M = new THREE.Matrix4(), q = Q(), W = this.world, n = V(), f = V(), r = V(), A = m.geometry.attributes.aSide; m.count = this.trod.length; this.trod.forEach(([x, z, a, side, slid], i) => { const g = (u, v) => W.groundAt(u, v, 0), e = 0.09; n.set(g(x - e, z) - g(x + e, z), 2 * e, g(x, z - e) - g(x, z + e)).normalize(); f.set(Math.sin(a), 0, Math.cos(a)); f.addScaledVector(n, -f.dot(n)).normalize(); r.crossVectors(n, f); q.setFromRotationMatrix(M.makeBasis(r, n, f)); m.setMatrixAt(i, M.compose(V(x, g(x, z) + 0.006, z), q, V(1, 1, 1))); A.array[i] = side * ((slid ? 2 : 0) + lerp(0.86, 0.99, i / m.count) * (0.88 + 0.12 * Math.sin(i * 5.3))); }); A.needsUpdate = m.instanceMatrix.needsUpdate = true; m.visible = m.count > 0; this.printsAt = 0; this.fresh = { t: 0, on: 0, see: 0 }; this.lamp = true;
  }
  // The torch comes on again, and the first thing it falls on is where she stood
  shown(dt, G) {
    const f = this.fresh, p = G.player, n = f?.n ?? this.trod.length, a = this.trod[n - 1], b = this.trod[n - 2]; if (!f || !b || this.C) return; const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, d = Math.hypot(x - p.pos.x, z - p.pos.z), wx = Math.sin(a[2]), wz = Math.cos(a[2]); if (d > 16) { this.fresh = null; return; } if (!p.torchOn || !p.alive) { f.on = 0; return; }
    if (!f.on) { if (!f.done) for (let i = n; i > Math.max(1, n - 7); i--) { const t = this.trod[i - 1], u = this.trod[i - 2], tx = (t[0] + u[0]) / 2, tz = (t[1] + u[1]) / 2; if (!this.world.blocked(p.eye.x, p.eye.y, p.eye.z, tx, this.world.groundAt(tx, tz, 0) + 0.06, tz, 'sight')) { f.n = i; break; } } /* a tree in between: the nearest pair one can see */ if (f.n && f.n !== n) return; f.on = 1; f.t = 0; f.pull = !!f.n && d < 4.6 && !p.frozen && !f.done; f.done = 1; p.flick = 0.15; } f.t += dt; const calm = G.settings?.calm, L = calm ? 0.8 : 0.4; if (f.t > 0.13 && f.t - dt <= 0.13) p.flick = 0.3;
    if (f.pull && f.t < L) { const tx = x - wx * 0.35, tz = z - wz * 0.35, e = p.eye, yaw = turn(Math.atan2(e.x - tx, e.z - tz) - p.yaw), l = Math.hypot(tx - e.x, tz - e.z), k = 1 - Math.exp(-(calm ? 5 : 10) * dt); if (Math.abs(yaw) < 1.9) p.yaw += yaw * k; p.pitch += (Math.max(-0.75, -Math.atan2(e.y - this.world.groundAt(tx, tz, 0), l)) - p.pitch) * k; }
    const v = (this._n ||= V()).set(x, this.world.groundAt(x, z, 0), z).project(G.camera); if (d < 5 && v.z < 1 && Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.95 && f.t > 0.2) f.see += dt; if (f.see > 0.25) { this.printsAt = G.t; this.fresh = null; }
  }

  // ---- senses
  // How much of the torch falls on her, or close beside her
  shine(G) {
    const p = G.player, e = p.eye, f = this._f ||= V(); if (!p.torchOn || p.pos.level !== this.pos.level) return 0; const dx = this.pos.x - e.x, dy = this.pos.y + 1.05 - e.y, dz = this.pos.z - e.z, d = Math.hypot(dx, dy, dz) || 1; if (d > 21) return 0; G.camera.getWorldDirection(f); const c = (dx * f.x + dy * f.y + dz * f.z) / d, w = Math.max(ss(0.90, 0.965, c), d < 2.5 ? 0.8 : 0); if (!w || this.hidden(e, this.pos.y + 1.4) && this.hidden(e, this.pos.y + 0.8)) return 0; return w * clamp((1.2 - d / 20) * 1.7);
  }
  hidden(e, y) { return this.world.blocked(e.x, e.y, e.z, this.pos.x, y, this.pos.z, 'sight'); }
  to(m) { if (this.mode !== m) { this.mode = m; this.modeT = 0; this.did = 0; } }

  think(dt, t, G) {
    const p = G.player, k = this.pressure, d = this.distance(), W = this.world, L = this.shine(G), quiet = p.moving < 0.12 && p.noise < 0.1, heard = clamp(p.noise * (p.running ? 1.7 : 1.25) - d * lerp(0.075, 0.045, k)), B = this.body; this.modeT += dt; let v = 0, face = null, tx = null, tz = null;
    this.lightT = L > 0.08 ? this.lightT + dt : Math.max(0, this.lightT - dt * 0.5); this.susp = clamp(this.susp + dt * (L / lerp(1.9, 0.9, k) + heard * lerp(1.6, 2.8, k)) - (L < 0.08 && heard < 0.02 ? dt * 0.24 : 0), 0, 1.2);
    if (this.pos.level !== 0 || p.pos.level !== 0) { this.pos.level === p.pos.level && this.to('come'); }
    const lit = L > 0.1 || p.torchOn && d < 12 && !this.hidden(p.eye, this.pos.y + 1.4), known = lit || heard > (this.mode === 'come' && !p.running ? 0.3 : 0.05) || d < (this.mode === 'come' ? 1.2 : 1.7) && p.moving > 0.3;      // on her way to the light she hears only running: a step aside in the dark escapes her
    this.darkT = !p.torchOn && quiet ? (this.darkT || 0) + dt : 0; if (p.torchOn) this.crossed = false;
    this.outT = p.torchOn ? 0 : (this.outT || 0) + dt; const early = this.waits === 1 && this.outT > 0.8 && !p.running;
    this.runT = p.running && p.pos.level === 0 ? (this.runT || 0) + dt : Math.max(0, (this.runT || 0) - dt * 0.35); if (this.runT > 6.5 && !this.runner && this.mode !== 'cross' && (d > 9 || !this.watched(G))) this.intercept();
    if (this.runner && ['wander', 'alert', 'search', 'pass'].includes(this.mode)) this.runner = this.fast = false;
    switch (this.mode) {
      case 'cross': { const o = this.wait(dt, G, d, lit, heard); if (o) [v, tx, tz, face] = o; else if (this.mode === 'cross' && this.state === 'hunt') this.to('off'); if (this.state !== 'hunt') return; break; }
      case 'wall': { // she weeps ahead of you, and stops; the head comes up. Two and a half seconds to stop running
        const run = p.running, T = this.modeT; this.weeping = T < 0.7 ? 1 : 0; if (run && T > 0.7) this.ranOn += dt; if (T > 0.7) { face = this.toPlayer(); this.spinK = 2.2; if (!this.did) { this.did = 1; this.hushed(); G.audio.play('mourner_wail', { pos: this.head, gain: 2.4 }); this.wail = 2.6; } } if (known || run) this.mark.set(p.pos.x, 0, p.pos.z);
        if (T > 3.2 || run && d < 5 && T > 1.6) { this.to('come'); this.modeT = 0.3; this.seen = run || lit ? 1 : 0.55; this.held = run ? 3 : 0; this.fast = run; } break; }
      case 'off': { // behind you, crying again, further and further off
        this.weeping = this.modeT > 1.6 ? 1 : 0; if (L > 0.1 || this.susp > 0.5) { this.mark.set(p.pos.x, 0, p.pos.z); this.to('alert'); this.silence(G); break; } const a = this.away(this.pos.x, this.pos.z), s = Math.sin(this.modeT * 0.5) * 0.3; v = 0.9; tx = this.pos.x + Math.sin(a + s) * 5; tz = this.pos.z + Math.cos(a + s) * 5; if (this.modeT > 7 && d > 9 && !p.torchOn && !this.seenAt(G, this.pos.x, this.pos.z) || d > 15 && !this.watched(G) || this.modeT > 24) this.leave(); break; }
      case 'wander': {
        if ((this.darkT > 1.2 || early) && !this.crossed && p.pos.level === 0 && this.pos.level === 0 && L < 0.03 && this.susp < (early ? 0.55 : 0.35)) { this.crossed = true; const lamp = Math.hypot(this.out.x - p.pos.x, this.out.z - p.pos.z) < 5, o = lamp ? this.out : p.pos; this.C = { lamp, T: early ? this.outT : this.darkT, n: this.waits + 1, ph: d < 4 ? 'near' : 'hush', t: 0, i: 0, best: null, x: o.x, z: o.z, still: true }; this.to('cross'); break; }
        if (L > 0.12 || this.susp > 0.35) { this.mark.set(p.pos.x, 0, p.pos.z); this.to('alert'); this.silence(G); break; }
        this.weeping = 1; this.rest = (this.rest || 0) - dt; if (Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) < 0.6 || this.stuck > 1.2) { this.stuck = 0; if (this.rest < -9 && Math.random() < 0.5) this.rest = rnd(3, 6); this.next(p, k); }
        if (this.rest > 0) break; v = lerp(0.4, 0.62, k) * this.gait(dt, d); tx = this.goal.x; tz = this.goal.z;
        if (d < 1.4 && quiet) { const a = this.pos.way ?? this.yaw, s = (p.pos.x - this.pos.x) * Math.cos(a) - (p.pos.z - this.pos.z) * Math.sin(a) > 0 ? -1 : 1; tx = this.pos.x + Math.sin(a + s * (1.4 - d) * 0.9) * 2; tz = this.pos.z + Math.cos(a + s * (1.4 - d) * 0.9) * 2; this.brush(p, d, G); }   // she does not walk into what she does not know is there
        this.far(p, d, k, G); break;
      }
      case 'alert':                                                                                                       // no more crying. The head comes up.
        this.weeping = 0; if (this.susp >= 1) { this.to('turn'); this.seen = 0.6; break; } if (early && this.susp < 0.55) { this.to('wander'); break; } if (known) this.mark.set(p.pos.x, 0, p.pos.z); if (this.susp < 0.06 && this.modeT > 3) this.to('wander'); break;
      case 'turn': this.weeping = 0; if (known) this.mark.set(p.pos.x, 0, p.pos.z); face = Math.atan2(this.mark.x - this.pos.x, this.mark.z - this.pos.z); this.spinK = 2.6; if (this.modeT > lerp(1.25, 0.7, k)) { this.to('come'); G.audio.play('mourner_wail', { pos: this.head, gain: 2.2 }); this.wail = 2.6; } break;
      case 'come': {
        this.weeping = 0; if (known) { this.mark.set(p.pos.x, 0, p.pos.z); this.seen = Math.min(1, this.seen + dt * 1.6); } else this.seen -= dt / (lerp(1.5, 2.4, k) + 1.5 * Math.min(3, this.held = Math.max(this.held || 0, this.lightT)));   // the longer she had you in the light, the longer she remembers where
        if (this.runner) this.fast = p.running && known || this.fast && known && p.torchOn && this.modeT < 6; v = (this.fast ? 4.9 : lerp(1.6, 3.4, k)) * ss(0, 1.1, this.modeT) * (d < 1.6 && !this.fast ? 0.8 : 1); tx = this.mark.x; tz = this.mark.z; if (this.pos.level !== 0) { tx = p.pos.x; tz = p.pos.z; this.seen = 1; }
        if (d < (this.fast ? 1 : 0.8) && this.seen > 0.3 && p.pos.level === this.pos.level && !p.frozen && p.alive) return this.catch();
        if (this.seen <= 0.3 || Math.hypot(tx - this.pos.x, tz - this.pos.z) < 0.5 && !known) { this.to('search'); this.susp = Math.min(this.susp, 0.35); this.held = 0; this.runner = this.fast = false; const a = this.yaw + (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2; this.beside = { x: Math.sin(a), z: Math.cos(a) }; this.stay = lerp(2, 2.8, k); { const f = this._f ||= V(); G.camera.getWorldDirection(f); const y = Math.atan2(f.x, f.z) + (Math.random() < 0.5 ? 1 : -1) * 0.75; this.beside = { x: Math.sin(y), z: Math.cos(y) }; } } break;
      }
      case 'search': case 'pass': {
        this.weeping = 0; this.mist(G); const dark = !p.torchOn && !known, me = Math.hypot(p.pos.x - this.mark.x, p.pos.z - this.mark.z) < 3 ? p.pos : this.mark; if (L > 0.1 || p.torchOn && d < 9 || this.susp > 0.55 || !quiet && heard > 0.12 || d < 0.42 && p.moving > 0.15) { this.seen = Math.max(this.seen, 0.7); this.susp = 0.8; if (d < 1.1) return this.catch(); this.to('come'); this.modeT = 0.6; break; }
        this.seen = damp(this.seen, 0.22 * ss(6, 1, d), 2, dt);
        if (this.mode === 'search') { // comes up beside you, stands, and listens
          const gx = me.x + this.beside.x * 0.72, gz = me.z + this.beside.z * 0.72, q = Math.hypot(gx - this.pos.x, gz - this.pos.z); if (q > 0.25 && this.modeT < 4.5 && !this.did) { v = clamp(q * 0.55, 0.35, 1.5); tx = gx; tz = gz; } else { if (!this.did) { this.did = 1; this.modeT = 0; } face = this.toPlayer() + 0.5 * Math.sin(this.modeT * 0.55 + 1); this.spinK = 0.8; if ((this.br = (this.br || 0) - dt) <= 0 && d < 4) { this.br = rnd(2.2, 3.2); G.audio.play('mourner_breath', { pos: this.head, gain: 1.5 }); }
            if (this.modeT > this.stay) { this.to('pass'); const a = Math.atan2(me.x - this.pos.x, me.z - this.pos.z) + (Math.random() < 0.5 ? 1 : -1) * Math.asin(clamp(0.48 / Math.max(d, 0.5))); this.goal.x = this.pos.x + Math.sin(a) * 9; this.goal.z = this.pos.z + Math.cos(a) * 9; } } }
        else { v = 0.8 * ss(0, 0.8, this.modeT); tx = this.goal.x; tz = this.goal.z; if (d < 0.5) { const s = Math.atan2(this.pos.x - p.pos.x, this.pos.z - p.pos.z); tx = this.pos.x + Math.sin(s) * 0.5 + Math.sin(this.yaw); tz = this.pos.z + Math.cos(s) * 0.5 + Math.cos(this.yaw); } this.brush(p, d, G); if (this.modeT > 2.5 && d > 2.2 || this.modeT > 7) { this.to('off'); this.crossed = true; this.susp = this.lightT = 0; this.rest = 0; } }
        void dark; break;
      }
    }
    if (this.mode === 'wander' || this.mode === 'alert' || this.mode === 'turn') this.seen = this.mode === 'turn' ? 0.7 : clamp(this.susp * 0.6);
    this.go(dt, v, tx, tz, face);
  }
  // Nobody who looks for somebody walks like a clock: some steps, a stop, some steps
  gait(dt, d) { if ((this.gaT = (this.gaT || 0) - dt) <= 0) { this.gaOn = !this.gaOn; this.gaT = this.gaOn ? rnd(0.7, 2.4) : d < 14 ? rnd(0.5, 1.7) : 0.1; this.gaV = rnd(0.75, 1.35); } return this.gaOn ? this.gaV : 0; }
  half(G) { const c = G.camera; return Math.atan(Math.tan(c.fov * Math.PI / 360) * c.aspect); }
  facing(G) { const f = this._f ||= V(); G.camera.getWorldDirection(f); return Math.atan2(f.x, f.z); }
  seenAt(G, x, z) { const e = G.player.eye; return Math.abs(turn(Math.atan2(x - e.x, z - e.z) - this.facing(G))) < this.half(G) + 0.06 && !this.world.blocked(e.x, e.y, e.z, x, this.world.groundAt(x, z, 0) + 1.2, z, 'sight'); }
  // One line across the picture, d metres off and o to the side of the middle: how well would she be seen on it?
  line(G, o, d, dir) {
    const e = G.player.eye, W = this.world, a = this.facing(G) + o, tx = Math.cos(a) * dir, tz = -Math.sin(a) * dir, c = { x: e.x + Math.sin(a) * d, z: e.z + Math.cos(a) * d }, at = q => ({ x: c.x + tx * q, z: c.z + tz * q }), open = P.bog(c.x, c.z) > 0.25, H = this.half(G) + 0.1, from = open ? Math.min(9, d * Math.tan(Math.min(1.1, H + o * dir))) : 3.3, to = open ? Math.min(9, d * Math.tan(Math.min(1.1, H - o * dir))) : 2.4, y = W.groundAt(c.x, c.z, 0), A = at(-from), Z = at(to); let n = 0, sky = 0;
    for (let i = -3; i <= 3; i++) { const q = at(i * 0.36); if (!W.blocked(e.x, e.y, e.z, q.x, y + 1.25, q.z, 'sight')) n += 0.6; if (!W.blocked(e.x, e.y, e.z, q.x, y + 0.7, q.z, 'sight')) n += 0.4; } for (let i = -2; i <= 2; i++) { const b = a + i * 0.06; if (!W.blocked(e.x, e.y, e.z, e.x + Math.sin(b) * 28, e.y + 2.5, e.z + Math.cos(b) * 28, 'sight')) sky++; }
    const k = n / 7 + sky * 0.09 + 0.35 * clamp(y + 1.42 - e.y, -1, 0.7) - Math.abs(o) * 0.5 - (W.blocked(A.x, y + 0.6, A.z, Z.x, y + 0.6, Z.z, 'solid') ? 0.35 : 0) + (open || !W.blocked(e.x, e.y, e.z, A.x, y + 1.2, A.z, 'sight') ? 0 : 0.12); return { k, a, d, A, Z, c, open, v: open ? 2.7 : 1.2, side: -dir };
  }
  // Hang the mist where the picture is, but never move it while it can be seen
  mist(G, a, d = 7) { const m = this.veil, U = m.material.uniforms, e = G.player.eye; this.mistOn = true; if (U.uK.value > 0.04) return; a ??= this.facing(G); const x = e.x + Math.sin(a) * (d + 2.6), z = e.z + Math.cos(a) * (d + 2.6); m.position.set(x, Math.min(this.world.groundAt(x, z, 0), e.y - 1.1) + 2.3, z); m.rotation.y = a + Math.PI; }
  // The waits. C.x, C.z: where the light went out; still: you are standing on that very spot. lamp: false if you walked away from it in the dark: then she comes to where you are, and that is never held against you
  wait(dt, G, d, lit, heard) {
    const C = this.C, p = G.player, W = this.world, a = G.audio; if (!C) return null; C.T += dt; this.weeping = 0; C.still = Math.hypot(p.pos.x - C.x, p.pos.z - C.z) < 0.72; if (C.n === 2) return this.second(dt, G, d);
    if (lit || this.susp > 0.55 || heard > 0.14) { this.susp = 1; this.mark.set(p.pos.x, 0, p.pos.z); if (d < 1.0) { this.catch(); return null; } this.crossed = false; this.to(d < 3 ? 'come' : 'turn'); this.seen = 0.7; if (this.mode === 'come') this.modeT = 0.4; return [0, null, null, null]; }
    if (C.n > 2) { if (C.T > 2 && !C.q) { C.q = 1; this.silence(G); } if (C.T > 4 && !this.seenAt(G, this.pos.x, this.pos.z) || C.T > 9) this.end(); return [0, null, null, null]; }
    if (C.ph === 'hush') { // she stops crying. That is the worst of it
      if (C.T < 1.9) this.weeping = 1; else if (!C.q) { C.q = 1; this.silence(G); }
      if (C.i < 78) for (let k = 0; k < 4 && C.i < 78; k++, C.i++) { const L = this.line(G, (Math.floor(C.i / 6) - 6) * 0.075, [6.3, 7, 7.7][C.i % 3], C.i % 6 < 3 ? 1 : -1); if (!C.best || L.k > C.best.k) C.best = L; }
      if (C.i >= 78) this.mist(G, C.best.a, C.best.d);
      if (C.T > 2.5 && C.i >= 78) { const L = C.best; if (d > 8.5 || !this.seenAt(G, this.pos.x, this.pos.z)) this.put(L.A.x, L.A.z, Math.atan2(L.Z.x - L.A.x, L.Z.z - L.A.z)); C.ph = Math.hypot(this.pos.x - L.A.x, this.pos.z - L.A.z) < 1 ? 'line' : 'to'; C.t = 0; } return [0, null, null, null]; }
    C.t += dt; const L = C.best; if (L && ['to', 'line'].includes(C.ph)) this.mist(G, L.a, L.d); else this.mist(G);
    if (C.ph === 'to') { if (Math.hypot(this.pos.x - L.A.x, this.pos.z - L.A.z) < 0.7 || C.t > 5) { C.ph = 'line'; C.t = 0; } return [1.1 * this.gait(dt, d), L.A.x, L.A.z, null]; }
    if (C.ph === 'line') { // stumbling where you only hear her; upright and even where you see her
      const mid = Math.hypot(this.pos.x - L.c.x, this.pos.z - L.c.z), in_ = L.open ? 1 : ss(2.6, 1.7, mid), end = Math.hypot(this.pos.x - L.Z.x, this.pos.z - L.Z.z) < 0.4 || C.t > 6.5 || (this.stuck || 0) > 0.8; if (!end) return [L.v * lerp(clamp(this.gait(dt, 5), 0.25, 1.1), 1, in_), L.Z.x, L.Z.z, null];
      C.ph = 'in'; C.t = 0; C.side = Math.sign(turn(Math.atan2(this.pos.x - p.eye.x, this.pos.z - p.eye.z) - this.facing(G))) || 1; C.a = Math.atan2(this.pos.x - C.x, this.pos.z - C.z); C.r = Math.hypot(this.pos.x - C.x, this.pos.z - C.z); C.R = C.r; C.st = 0.2; }
    if (C.ph === 'in') { // out of the picture, quick and even: from the gap to your side
      if ((C.st -= dt) > 0) return [0, null, null, this.toPlayer()]; const to = this.facing(G) + C.side * (this.half(G) + 0.3); C.r = Math.max(1.3, C.r - 0.78); C.st = lerp(0.24, 0.32, 1 - C.r / C.R); const b = C.a + turn(to - C.a) * ss(C.R, 1.3 + (C.R - 1.3) * 0.35, C.r), x = C.x + Math.sin(b) * C.r, z = C.z + Math.cos(b) * C.r;
      if (C.r > 1.31 || !W.blocked(C.x, p.pos.y + 0.8, C.z, x, p.pos.y + 0.8, z, 'solid')) this.put(x, z, b + Math.PI); a.play(W.stepOn?.(this.pos) === 'bog' ? 'step_bog' : 'step_soft', { pos: { x, y: this.pos.y, z }, gain: lerp(0.6, 0.42, C.r / C.R) * rnd(0.85, 1.15) }); if (C.r <= 1.31) { C.ph = 'near'; C.t = 0; } return [0, null, null, this.toPlayer()]; }
    if (C.ph === 'near') { this.waits = Math.max(this.waits, 1); if (C.side === undefined) C.side = Math.sign(turn(Math.atan2(this.pos.x - p.eye.x, this.pos.z - p.eye.z) - this.facing(G))) || 1; if (C.t < 1.2) return [0, null, null, this.toPlayer()]; C.ph = 'by'; C.t = 0; C.f = this.facing(G); }
    if (C.ph === 'by') { // right in front of you, over the place where the light was
      this.brush(p, d, G); const b = turn(Math.atan2(this.pos.x - p.eye.x, this.pos.z - p.eye.z) - C.f) * C.side, H = this.half(G);
      if (C.still) { if (b > -H - 0.35 && C.t < 4.2) { const g = C.f + C.side * (b - 0.55), R = lerp(0.9, 1.05, clamp(Math.abs(b) / 1.2)); return [1.1 * ss(-0.1, 0.5, C.t), p.eye.x + Math.sin(g) * R, p.eye.z + Math.cos(g) * R, null]; } }
      else if (Math.hypot(C.x - this.pos.x, C.z - this.pos.z) > 0.3 && C.t < 4) return [0.8, C.x, C.z, null];
      C.ph = 'last'; C.t = 0; }
    // nothing, for a moment. Then the breath, and there is nobody
    if (C.t < 1.7) return [0, null, null, this.toPlayer()]; const b = this.facing(G) - C.side * 2.5; a.play('mourner_breath', { pos: C.still ? V(p.eye.x + Math.sin(b) * 0.3, p.eye.y + 0.03, p.eye.z + Math.cos(b) * 0.3) : V(C.x, p.eye.y, C.z), gain: 1.9 }); this.stood = C.still && C.lamp ? 1 : 0; this.end(); return [0, null, null, null];
  }
  end() { this.waits = Math.max(this.waits, this.C?.n || 0); this.C = null; this.despawn(); }
  // The second: nothing to see at all. Bare wet feet, eight metres off, come straight to where the light went out, and one metre short of it they stop
  second(dt, G, d) {
    const C = this.C, p = G.player, W = this.world, a = G.audio;
    if (C.way && !C.stop && Math.hypot(p.pos.x - C.x, p.pos.z - C.z) > 1.4) { C.x = p.pos.x; C.z = p.pos.z; C.lamp = false; C.way = null; }       // you went on walking: then she comes to you
    if (!C.way) { // along the path, where there is bare earth to leave a print in, from the side you are facing
      if (!C.steps) { this.hushed(); this.trod.length = 0; C.r = 8; C.side = 1; C.t = 0.25; C.steps = C.stop = 0; } const t = P.trail(C.x, C.z), q = P.at(t.s), f = this.facing(G), way = Math.sin(f) * q.dx + Math.cos(f) * q.dz < 0 ? -1 : 1, off = t.d * t.side; C.way = r => P.beside(clamp(t.s + way * r, 0, P.LENGTH - 1), off * (1 - ss(0.4, 3.4, r))); }
    const at = C.way(C.r), to = C.way(Math.max(0, C.r - 0.7)), w = { yaw: Math.atan2(to.x - at.x, to.z - at.z) }, walk = !C.stop; if (!C.steps) { this.put(at.x, at.z, w.yaw); d = this.distance(); }
    if (p.torchOn || p.running) { this.lay(); this.fresh = null; C.n = 1; this.C = null; this.mark.set(p.pos.x, 0, p.pos.z); this.seen = 1; this.susp = 1; this.crossed = false; if (d < 1.35) { this.catch(); return null; } this.to(d < 3 ? 'come' : 'turn'); this.modeT = d < 3 ? 0.5 : 0; return [0, null, null, null]; }
    if (walk) { if ((C.t -= dt) <= 0) { const left = C.r - 1.15, st = Math.min(0.62, left); C.r -= st; C.side = -C.side; C.steps++; const { x, z } = C.way(C.r); if (left <= 0.64) w.yaw = Math.atan2(C.x - x, C.z - z); this.put(x, z, w.yaw); this.tread(x, z, w.yaw, C.side, left <= 0.64 ? 0.05 : rnd(0.04, 0.17), left <= 0.64 ? 0 : rnd(-0.03, 0.03), C.steps % 4 === 2); const near = 1 - C.r / 8; a.play(W.stepOn?.(this.pos) === 'bog' ? 'step_bog' : 'step_soft', { pos: { x, y: this.pos.y, z }, gain: lerp(0.45, 0.8, near) * rnd(0.8, 1.2) }); if (C.steps % 3 === 0) a.play('cloth_wet', { pos: { x, y: this.pos.y + 0.3, z }, gain: 0.45 });
        C.t = C.steps === 5 ? 0.85 : lerp(0.30, 0.42, near) * rnd(0.85, 1.2); if (left <= 0.64) { this.tread(x, z, w.yaw, -C.side, 0.21, -0.035, 1); C.stop = 0.01; this.lay(); C.dare = this.stood && C.still && C.lamp; } } return [0, null, null, w.yaw]; }
    C.stop += dt; if (d < 0.6 && !C.still) { a.play('cloth_wet', { pos: { x: p.pos.x, y: p.pos.y + 0.9, z: p.pos.z }, gain: 1.4 }); this.end(); return [0, null, null, null]; } if (!C.dare) { if (C.stop > 4) this.end(); return [0, null, null, w.yaw]; }
    // who has stood on the spot where the light was, twice: a breath in the face, two and a half seconds
    if (C.stop > 2.6 && !C.sign) { C.sign = 1; a.play('mourner_breath', { pos: V(lerp(p.eye.x, this.pos.x, 0.3), p.eye.y, lerp(p.eye.z, this.pos.z, 0.3)), gain: 2.3 }); }
    if (C.stop > 5.1) { if (C.still) { this.catch(); return null; } this.end(); } return [0, null, null, w.yaw];
  }
  put(x, z, yaw) { Object.assign(this.pos, { x, z, way: undefined }); this.pos.y = this.world.groundAt(x, z, 0); this.yaw = yaw; this.last.x = x; this.last.z = z; this.last.yaw = yaw; this.body.v = 0; this.vel.s = 0; this.stuck = 0; }
  next(p, k) { // the next place she looks: over the path and back, a little ahead of you
    const s = P.sOf(p.pos.x, p.pos.z), her = P.sOf(this.pos.x, this.pos.z); this.side = -this.side; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, l = Math.hypot(dx, dz);
    if (l > 2 && l < 11 && Math.random() < 0.15 + 0.65 * k) { const a = Math.atan2(dx, dz) + (Math.random() < 0.5 ? 1 : -1) * Math.asin(lerp(1.3, 0.6, k) / l), q = l + rnd(3, 6); this.goal.x = this.pos.x + Math.sin(a) * q; this.goal.z = this.pos.z + Math.cos(a) * q; return; }   // straight past you
    for (let i = 0; i < 8; i++) { const q = P.beside(clamp(Math.max(her - 3, s + rnd(0, 5)) + rnd(-1, 4) * lerp(1.4, 0.4, k), 1, P.LENGTH - 6), this.side * rnd(2, 6) * lerp(1.35, 0.6, k)); if (P.free(q.x, q.z, 0.35) || P.trail(q.x, q.z).d < 1) { this.goal.x = q.x; this.goal.z = q.z; return; } }
  }
  // Left behind, and nobody looking: she is already further on
  far(p, d, k, G) {
    if ((this.farT = (this.farT || 0) + dt0(G)) < 1.5) return; this.farT = 0; const s = P.sOf(p.pos.x, p.pos.z), her = P.sOf(this.pos.x, this.pos.z); if (!(s - her > 13 || d > 36) || this.watched(G) && (d < 22 || P.bog(this.pos.x, this.pos.z) > 0.1)) return;
    for (let i = 0; i < 6; i++) { const q = P.beside(clamp(s + rnd(17, 26), 1, P.LENGTH - 6), rnd(2, 7) * (Math.random() < 0.5 ? 1 : -1)), y = this.world.groundAt(q.x, q.z, 0) + 1.3, e = p.eye, f = this._f ||= V(); G.camera.getWorldDirection(f); const l = Math.hypot(q.x - e.x, q.z - e.z) || 1, inView = ((q.x - e.x) * f.x + (q.z - e.z) * f.z) / l > 0.6; if (P.trail(q.x, q.z).d > 1 && !P.free(q.x, q.z, 0.35) || inView && (p.torchOn && l < 20 || P.bog(q.x, q.z) > 0.1) && !this.world.blocked(e.x, e.y, e.z, q.x, y, q.z, 'sight')) continue; Object.assign(this.pos, { x: q.x, z: q.z, way: undefined }); this.last.x = q.x; this.last.z = q.z; this.body.v = 0; this.next(p, k); return; }
  }
  brush(p, d, G) { if (d < 0.75 && (this.brT = (this.brT || 0) - dt0(G)) <= 0) { this.brT = 1.3; G.audio.play('cloth_wet', { pos: this.head.clone().setY(this.pos.y + 0.8), gain: 1.3, rate: 0.85 }); } }
  go(dt, v, tx, tz, face) {
    const S = this.vel; S.s = damp(S.s, v, v > S.s ? 2.6 : 4, dt); const from = { x: this.pos.x, z: this.pos.z }; if (tx !== null && S.s > 0.02) { const m = this.world.stride(this.pos, tx, tz, S.s * dt, 0.27, 1.6); this.stuck = m < S.s * dt * 0.3 ? (this.stuck || 0) + dt : Math.max(0, (this.stuck || 0) - dt); face = Math.atan2(this.pos.x - from.x, this.pos.z - from.z); if (m < 1e-4) face = this.pos.way ?? this.yaw; this.spinK = v > 1 ? 7 : 2.4; }
    if (this.mode !== 'come') { const p = this.world.G.player.pos, dx = this.pos.x - p.x, dz = this.pos.z - p.z, d = Math.hypot(dx, dz) || 0.01; if (d < 0.46 && p.level === this.pos.level) this.world.move(this.pos, dx / d * (0.46 - d), dz / d * (0.46 - d), 0.2, 1.6); }     // the wool touches you; she does not
    if (face !== null) { const a = turn(face - this.yaw); this.yaw = turn(this.yaw + clamp(a * (1 - Math.exp(-(this.spinK || 3) * dt)), -3.2 * dt, 3.2 * dt)); }
  }
  silence(G) { this.hushed(); G.audio.play('mourner_breath', { pos: this.head, gain: 0.7, rate: 1.15 }); }
  hushed() { this.vox?.stop?.(); this.vox = null; this.voxT = 0; this.cryK = 0; }
  voice(dt, G) {
    const a = G.audio; this.cryK = damp(this.cryK || 0, this.weeping > 0.5 ? 1 : 0, this.weeping > 0.5 ? 0.8 : 9, dt);       // it comes back slowly; it stops at once
    if (this.weeping > 0.5 && !this.vox && (this.voxT -= dt) <= 0) { this.voxT = 1; this.vox = a.play('mourner_weep', { pos: this.head, gain: 1.7 }); }
    if (this.vox) { this.vox.move?.(this.head); this.vox.gain?.(1.7 * this.cryK); if (this.weeping < 0.5 && this.cryK < 0.02) this.hushed(); }
    const st = Math.floor(this.body.ph * 2); if (st !== this.stepped && this.body.v > 0.2) { this.stepped = st; if (this.distance() < 9 && this.pos.level === 0) a.play(this.world.stepOn?.(this.pos) === 'bog' ? 'step_bog' : 'step_soft', { pos: { x: this.pos.x, y: this.pos.y, z: this.pos.z }, gain: (0.16 + 0.12 * this.body.v) * rnd(0.55, 1.7) }); if (Math.random() < 0.3 && this.distance() < 5) a.play('cloth_wet', { pos: { x: this.pos.x, y: this.pos.y + 0.3, z: this.pos.z }, gain: 0.5 }); }
  }

  // ---- how she holds herself, from what she is doing
  want(t) {
    const B = this.body, w = B.w, r = B.rate, G = this.world.G, p = G?.player, st = this.state, pose = st === 'stand' ? this.pose : null, up = (k, h = 0) => { w.sp = UPRIGHT.sp * k; w.ch = UPRIGHT.ch * k; w.nk = UPRIGHT.nk * k + h * 0.3; w.hd = UPRIGHT.hd * k + h * 0.7; }; Object.assign(w, CH); for (const k in r) delete r[k]; let look = 0, weep = 0;
    if (pose === 'stand') { up(0.75); weep = 0; look = this.age > 2.5 ? 0.6 : 0; } else if (pose === 'crowd') weep = 0.4; else if (pose === 'window') weep = 1; else if (pose === 'back' || pose === 'far') { // drowned weight: the arms hang, the shoulders have gone down with them, the head lies over to one side
      weep = 1; up(0.35); w.thin = 0.75; w.shrug = -0.16; w.hr = 0.30; w.hd += 0.10; w.cr = 0.07; w.hp = 0.05; w.armL = w.armR = 1; w.curl = 0.18; w.cloth = 0; this.hang(); }
    else if (pose === 'kneel') { // bent so far that from behind there is a back and wet hair and no head; the hands go to and fro over the earth
      w.k = 1; const hush = this.waysideOn && this.way.quiet; weep = hush ? 0 : 0.8; w.thin = 1; if (hush) t = this.stopT ??= t; else this.stopT = undefined; const q = t % 7.5, still = ss(5.6, 6.1, q) * ss(7.5, 7.1, q), s = Math.sin(t * 3.1) * (1 - still); w.hp = 0.10 + 0.035 * s; w.sp = 0.16 + 0.02 * s; w.ch = 0.16; w.nk = 0.42; w.hd = 0.46; r.hp = r.sp = 9; w.armL = w.armR = 1; w.curl = 0.25; w.cloth = 0; const y = 0.27, z = 0.47; B.hand('L', V(0.10 + 0.02 * s, y, z + 0.09 * s), V(-0.2, -0.35, 1), V(0, -1, -0.3), V(1, 0.1, -0.5)); B.hand('R', V(-0.11, y, z - 0.09 * s), V(0.2, -0.35, 1), V(0, -1, -0.3), V(-1, 0.1, -0.5)); r.armL = r.armR = 12; }
    else if (pose === 'washing') { // both hands in the water, the cloth going to and fro, now and then lifted and let run off
      w.k = 1; weep = 0; const q = t % 9, lift = ss(6.2, 7, q) * ss(9, 8.2, q), s = Math.sin(t * 5.2) * (1 - lift) * ss(0, 0.4, q); w.hp = 0.42 - 0.2 * lift; w.sp = 0.40 - 0.14 * lift + 0.02 * s; w.ch = 0.34 - 0.15 * lift; w.nk = 0.05; w.hd = -0.2 + 0.1 * lift; w.armL = w.armR = 1; w.curl = 0.9; w.cloth = 1.5; r.hp = r.sp = r.ch = 6; const y = 0.10 + 0.30 * lift, z = 0.60 + 0.055 * s - 0.05 * lift; B.hand('L', V(0.07, y, z - 0.03 * s), V(-0.35, -0.75, 0.6), V(0, -0.5, -1)); B.hand('R', V(-0.07, y + 0.015, z + 0.05), V(0.35, -0.75, 0.6), V(0, -0.5, -1));
    } else if (pose === 'pen') { if (this.turned) { const T = this.turnT || 0; up(1.05, 0.02); w.armL = w.armR = 1; w.curl = 0.12; w.cloth = 0; w.jaw = 0.10 + 0.55 * ss(5, 16, T); look = 1; w.hr = 0.16 * ss(2, 7, T); r.hr = 0.6; r.jaw = 1; this.hang(); } else { weep = 0.55; w.hd = 0.06; } }
    if (st === 'leave') weep = 0.8;
    if (st === 'hunt') switch (this.mode) {
      case 'wander': weep = 1; w.hw = 0.35 * Math.sin(t * 0.43) * Math.sin(t * 0.17 + 1); if (this.rest > 0) { w.hd = 0.1; w.ch = 0.05; } break;     // looking over the ground, side to side
      case 'cross': { const c = this.C?.ph; if (c === 'hush') weep = this.weeping; else { up(1.05); w.cloth = 0; w.armL = w.armR = 1; w.curl = 0.15; this.hang(); if (c === 'near') { look = 0.9; w.hp = 0.08; w.hr = 0.18; } } break; }
      case 'off': weep = this.weeping; if (!weep) up(0.9); break;
      case 'alert': up(ss(0.15, 1.1, this.modeT) * 0.95); r.hd = r.nk = 2.2; r.sp = r.ch = 2.5; look = this.susp > 0.55 ? 0.5 : 0; break;
      case 'turn': up(1); look = 1; break;
      case 'come': { const d = this.distance(), q = ss(4.2, 1.1, d); up(1); w.hp = 0.05 + 0.05 * this.pressure; look = 1; w.jaw = 0.25 + 0.5 * clamp((this.wail || 0) / 2) + 0.2 * q; w.armL = w.armR = q; w.curl = lerp(0.8, -0.1, q); w.cloth = 1 - ss(0.4, 0.8, q); r.armL = 3; r.armR = 4; const y = p ? clamp(p.eye.y - this.pos.y - 0.12, 0.6, 1.45) : 1.3; B.hand('L', V(0.14, y, 0.42), V(-0.12, 0.35, 1), V(-1, -0.2, 0)); B.hand('R', V(-0.13, y + 0.03, 0.45), V(0.12, 0.3, 1), V(1, -0.2, 0)); break; }
      case 'search': case 'pass': { const m = this.mode === 'search'; up(m ? 0.8 : 0.4); w.jaw = 0.04; look = m && this.did ? 0.9 : 0; w.hr = m && this.did ? 0.22 * Math.sin(this.modeT * 0.8) : 0; if (m && this.did) { w.hp = 0.10; w.ch += 0.09; } r.hr = 1.5; break; }
    }
    if (look && p) this.gaze(p.eye, look); B.weep = damp(B.weep, weep, 3, G?.dt || 0.03); if (st === 'stand') this.weeping = weep > 0.5 && !(this.waysideOn && this.distance() > 25) ? 1 : 0;
  }
  hang() { const B = this.body, q = 0.012 * Math.sin(B.t * 0.9); B.hand('L', V(0.225, 0.835 + q, 0.05), V(-0.05, -1, 0.12), V(-1, 0, -0.3), V(0.7, 0, -1)); B.hand('R', V(-0.23, 0.83 - q, 0.045), V(0.05, -1, 0.1), V(1, 0, -0.3), V(-0.7, 0, -1)); }
  // turn the head towards a point; past what a neck can do, the shoulders follow
  gaze(at, k = 1) { const B = this.body, w = B.w, dx = at.x - this.head.x, dz = at.z - this.head.z, dy = at.y - this.head.y, a = turn(Math.atan2(dx, dz) - this.yaw), l = Math.hypot(dx, dz) || 0.01; w.hw = clamp(a, -1.15, 1.15) * k; w.cy = clamp(a - w.hw, -0.5, 0.5) * k; const pitch = clamp(-Math.atan2(dy, l), -0.45, 0.7), have = 0.5 + w.hp + w.sp + w.ch + (w.k * 0.12); w.nk = lerp(w.nk, (pitch - have) * 0.32, k); w.hd = lerp(w.hd, (pitch - have) * 0.68, k); }

  get grabTime() { return 1.15; }
  // ---- the catch: her hands come up on both sides of your face, and then hers is all there is
  hold(dt, G) {
    const T = (this.gt = (this.gt || 0) + dt), B = this.body, w = B.w, r = B.rate, e = G.camera.position, base = this.world.groundAt(this.pos.x, this.pos.z, this.pos.level), eh = e.y - base; if (this.gdir === undefined) this.gdir = Math.atan2(this.pos.x - e.x, this.pos.z - e.z); if (T <= dt * 1.5) { this.hushed(); G.audio.play('mourner_breath', { pos: this.head, gain: 2.4 }); }
    if (T > 0.3 && !this.cried) { this.cried = true; G.audio.play('mourner_wail', { pos: this.head, gain: 2.8, rate: 0.92 }); } for (const v of G.player.smear || []) v.set(0, 0);       // nearer than .7 m the camera takes her face for your own hands and smears it
    // low: how far down you are. Lying, you get her right down over you (the skirt goes into the ground, where no light is; bent any further her chin is in the knot of the scarf), and her hands stand on the ground on both sides of your head.
    const low = this.low ??= ss(0.95, 0.5, eh), k = this.lowK ??= clamp((1.34 - eh) / 0.55);
    Object.assign(w, CH); for (const k in r) delete r[k]; w.k = k; w.sp = lerp(UPRIGHT.sp, 0.02, low); w.ch = lerp(UPRIGHT.ch * 0.6, 0, low); w.hp = 0.10 + 0.10 * k + 0.08 * low; w.cloth = 0; r.cloth = 14; r.k = 16; for (const k of ['sp', 'ch', 'hp', 'nk', 'hd', 'hw']) r[k] = 11; w.armL = w.armR = 1; r.armL = 14; r.armR = 11; w.curl = lerp(-0.25, 0.10, ss(0.15, 0.4, T)); r.curl = 11;
    w.jaw = 0.12 + 1.0 * ss(0.22, 0.98, T); r.jaw = 11; w.hr = 0.05 + 0.20 * ss(0.2, 1.05, T) + low * (0.16 + 0.16 * ss(0.3, 1.05, T)); r.hr = 4; B.weep = 0; this.yaw = this.gdir + Math.PI; this.gaze(e, 1); w.hd -= 0.06 * low; w.hw += 0.02 * Math.sin(T * 31) * ss(0.5, 1, T);                                                                    // the mouth goes on opening after it should have stopped
    const far = lerp(lerp(0.47, 0.235, ss(0, 0.36, T)) - 0.035 * ss(0.4, 1.15, T), lerp(0.60, 0.43, ss(0, 0.4, T)) - 0.09 * ss(0.4, 1.1, T), low), sn = Math.sin(this.gdir), cs = Math.cos(this.gdir), fx = e.x + sn * far, fz = e.z + cs * far, fy = e.y + lerp(0.004, 0.25 - 0.09 * ss(0.4, 1.1, T), low), H = this.head;
    this.pos.x += (fx - H.x) * Math.min(1, dt * 18); this.pos.z += (fz - H.z) * Math.min(1, dt * 18); this.lift = clamp((this.lift || 0) + (fy - H.y) * Math.min(1, dt * 16), -0.3 - 0.35 * low, 0.45);
    // the camera in her space: straight ahead of her face. Her left hand (your right) stays out of the light, which comes from low on your right.
    const m = this._hv ||= V(), at = this._ha ||= V(); m.set(e.x, e.y, e.z); this.group.worldToLocal(m); const c = ss(0.03, 0.32, T), sh = 0.004 * Math.sin(T * 39) * c;
    if (low > 0.5) { const y = base - this.group.position.y + 0.07; B.hand('L', at.set(m.x + 0.36, y, m.z + 0.10), V(0.25, -0.12, 1), V(0, -1, -0.1), V(1, 0.4, -0.4)); B.hand('R', at.set(m.x - 0.27, y, m.z - 0.02), V(-0.1, -0.12, 1), V(0, -1, -0.1), V(-1, 0.4, -0.4)); }
    else { at.set(m.x + 0.132 + 0.06 * (1 - c), m.y - 0.085 + sh, m.z - 0.105); B.hand('L', at, V(-0.12, 0.80, 0.52), V(-1, 0.06, 0.18), V(1, -0.5, -0.2)); at.set(m.x - 0.104 - 0.08 * (1 - c), m.y - 0.122 - sh, m.z - 0.12); B.hand('R', at, V(0.05, 0.80, 0.52), V(1, 0.06, 0.18), V(-1, -0.9, -0.2)); }
  }

  update(dt, t, G) {
    this.crowds(dt, G); this.shown(dt, G); this.lamp = !!(this.them?.length || this.fresh); if (!this.active) return;       // `lamp`: called although she is not there herself
    this.age += dt; const p = G.player; if (p.torchOn) { this.out.x = p.pos.x; this.out.z = p.pos.z; } this.wail = Math.max(0, (this.wail || 0) - dt);
    if (this.state !== 'grab') { this.gt = 0; this.cried = false; this.lift = 0; this.gdir = this.low = this.lowK = undefined; }
    if (this.state === 'hunt') this.think(dt, t, G);
    else if (this.state === 'leave') { const a = this.away(this.pos.x, this.pos.z), d = this.distance(); this.weeping = 1; if ((this.stuck || 0) > 0.5) { this.stuck = 0; this.bend = (Math.random() < 0.5 ? 1 : -1) * rnd(0.7, 1.5); } this.bend = damp(this.bend || 0, 0, 0.35, dt); this.gone = (this.gone || 0) + dt; this.go(dt, 0.8, this.pos.x + Math.sin(a + this.bend) * 6, this.pos.z + Math.cos(a + this.bend) * 6, null); if (d > 34 || d > 15 && !this.watched(G) || this.gone > 12 && d > 6 && (!this.watched(G) || !p.torchOn && d > 9)) return this.despawn(); } else this.gone = 0;
    if (this.waysideOn && this.state === 'stand') this.byWay(dt, G);
    if (this.trod.length && this.prints.visible && Math.hypot(this.trod.at(-1)[0] - p.pos.x, this.trod.at(-1)[1] - p.pos.z) > 16) { this.prints.visible = false; this.prints.count = 0; }
    if (this.state === 'gone') return;
    if (this.state === 'stand' && this.pose === 'pen') this.penned(dt, G);
    else if (this.state === 'stand' && this.pose === 'stand' && this.pos.level === 0) this.vel.s = 0;
    if (this.state === 'grab') this.hold(dt, G); else this.want(t);
    { const b = this.body, on = this.state === 'stand' && WET[this.pose] || 0, u = b.upper.material.userData.bare; if (on !== u.value && (on || this.state === 'grab' || this.state === 'gone' || !this.watched(G))) { u.value = on; b.hair.visible = !!on; } if (u.value && b.w.k > 0.5) b.w.thin = 1; const v = b.upper.material.userData.shade; v.value = damp(v.value, this.state === 'hunt' && !p.torchOn && this.mode === 'cross' ? 1 : 0, 5, dt); }
    { const u = this.veil.material.uniforms, on = this.mistOn && !p.torchOn && this.state === 'hunt' ? 1 : 0; u.uK.value = damp(u.uK.value, on, on ? 0.9 : p.torchOn ? 9 : 0.5, dt); u.uT.value = t % 900; this.veil.visible = u.uK.value > 0.004; this.mistOn = false; }
    this.voice(dt, G); this.show(dt, t); this.group.visible = !((this.C?.n === 2 || this.C?.ph === 'in') && this.mode === 'cross' && this.state === 'hunt');
  }
  penned(dt, G) { // she has her back to you as long as you can see her turn
    const p = G.player, c = this.pen, d = this.distance(); if (this.turned) { this.turnT += dt; return; } if (!c) { this.passed += d < 3 ? dt : 0; if (this.passed > 2 && d > 2.2 && !this.watched(G)) { this.turned = 1; this.turnT = 0; this.yaw = this.toPlayer(); } return; }
    const mid = (c.x0 + c.x1) / 2, s = Math.sign(p.pos.x - mid); if (Math.abs(p.pos.x - mid) < 0.7 && Math.abs(p.pos.z - c.z0) < 2.4) this.passed = this.came || -1; if (!this.passed) { this.came = s; return; }
    const f = this._f ||= V(); G.camera.getWorldDirection(f); const e = p.eye, l = Math.hypot(mid - e.x, 8.5 - e.z) || 1, sees = ((mid - e.x) * f.x + (8.5 - e.z) * f.z) / l > 0.25; if (Math.abs(p.pos.x - mid) > 1.1 && !sees) { this.turned = 1; this.turnT = 0; this.yaw = Math.PI; this.pos.x = clamp(p.pos.x, mid - 0.4, mid + 0.4); this.pos.z = c.z0 + 0.42; this.last.x = this.pos.x; this.last.z = this.pos.z; this.last.yaw = this.yaw; for (let i = 0; i < 1; i++) this.want(G.t); Object.assign(this.body.c, this.body.w); this.body.weep = 0; }
  }
  // put the body where she is, over the ground as it lies
  show(dt, t) {
    const p = this.pos, L = this.last, B = this.body, W = this.world, s = Math.sin(this.yaw), c = Math.cos(this.yaw), idt = 1 / Math.max(dt, 1e-3); let vx = (p.x - L.x) * idt, vz = (p.z - L.z) * idt, sp = Math.hypot(vx, vz); if (sp > 6 || dt < 0.002 || this.state === 'grab') { vx = vz = sp = 0; } const spin = turn(this.yaw - L.yaw) * idt; L.x = p.x; L.z = p.z; L.yaw = this.yaw;
    const lx = vx * c - vz * s, lz = vx * s + vz * c, ax = clamp((lx - (this.lx || 0)) * idt, -6, 6), az = clamp((lz - (this.lz || 0)) * idt, -6, 6); this.lx = lx; this.lz = lz;
    const y = W.groundAt(p.x, p.z, p.level); p.y = this.age < 0.05 || Math.abs(p.y - y) > 0.8 ? y : damp(p.y, y, 9, Math.max(dt, 0.001)); const g = (x, z) => W.groundAt(p.x + x * c + z * s, p.z - x * s + z * c, p.level), a = g(0.32, 0), b = g(-0.32, 0), f = g(0, 0.32), k = g(0, -0.32), G = B.ground; G.a = clamp((a - b) / 0.64, -0.6, 0.6); G.b = clamp((f - k) / 0.64, -0.6, 0.6); G.c = clamp(y - p.y + (a + b + f + k - 4 * y) * 0.12, -0.2, 0.2);
    this.group.position.set(p.x, p.y + (this.lift || 0), p.z); this.group.rotation.y = this.yaw; B.update(dt, t, Math.max(0, lz) + Math.abs(lx) * 0.5, ax, az, clamp(spin, -4, 4)); { const e = this.world.G?.player?.eye, d = e ? Math.hypot(e.x - this.head.x, e.z - this.head.z) : 9, H = B.upper.material.userData.hood, S = this.sense ||= [B.upper.material.userData.sense.value, B.skirt.material.userData.sense.value], n = damp(S[0].x, this.world.G?.player?.torchOn ? 0 : ss(4, 1.6, d), 3, dt), l = 1 + 2.4 * ss(5, 14, d); for (const v of S) v.set(n, l); H.value = damp(H.value, this.state === 'grab' ? 0 : this.state === 'stand' && this.pose === 'pen' && this.turned ? 0.25 : ss(0.9, 1.9, d), 7, dt); } this.group.updateMatrixWorld(); this.head.copy(B.eye).applyMatrix4(this.group.matrixWorld);
  }
}
const dt0 = G => G.dt || 0.033;
