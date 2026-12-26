// The creature: mesh, skin shader, and a procedural pose solver (planted-foot IK, arm reaching, head tracking).
import * as THREE from 'three';
import { STAIR, CELLAR_Y } from './layout.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const M = { V, Q, clamp, lerp, smooth, damp };

export const floorY = (x, z, level) => {
  if (level === 's' && x > STAIR.x0 - 0.3 && x < STAIR.x1 + 0.3) return clamp((STAIR.zTop - z) / (STAIR.zTop - STAIR.zBot)) * CELLAR_Y;
  return level === -1 ? CELLAR_Y : level === 's' ? (z > STAIR.zTop ? 0 : CELLAR_Y) : 0;
};

// ---------- geometry + skin ----------
function readArrays(meta, buf) {
  const T = { float32: Float32Array, uint32: Uint32Array, uint16: Uint16Array };
  const get = k => new T[meta[k][2]](buf, meta[k][0], meta[k][1]);
  return { pos: get('pos'), nor: get('nor'), ao: get('ao'), vein: get('vein'), idx: get('idx'), si: get('si'), sw: get('sw') };
}

let shared = null;
function buildShared({ meta, buf }) {
  if (shared) return shared;
  const a = readArrays(meta, buf), g = new THREE.BufferGeometry(), n = a.ao.length;
  g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.nor, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(a.si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(a.sw, 4));
  // x: baked occlusion, y: how thin the flesh is here (light bleeds through), z: distance to the nearest vein, in vein radii
  const thinOf = name => /^(f|t)[0-9ab]/.test(name) ? 1 : /^hand/.test(name) ? 0.8 : /^farm|^foot/.test(name) ? 0.5 : /^uarm|^neck/.test(name) ? 0.35 : /^shin/.test(name) ? 0.35 : /^head/.test(name) ? 0.22 : 0.15;
  const thin = meta.bones.map(b => thinOf(b[0])), sk = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let t = 0; for (let k = 0; k < 4; k++) t += a.sw[i * 4 + k] * thin[a.si[i * 4 + k]];
    sk[i * 3] = a.ao[i]; sk[i * 3 + 1] = t; sk[i * 3 + 2] = a.vein[i];
  }
  g.setAttribute('skinInfo', new THREE.BufferAttribute(sk, 3));
  g.setIndex(new THREE.BufferAttribute(a.idx, 1));
  g.boundingSphere = new THREE.Sphere(V(0, 1, 0), 2.2);
  return (shared = { geo: g, mat: skinMaterial(), eyeMat: eyeMaterial(), eyeGeo: new THREE.SphereGeometry(1, 40, 28), bones: meta.bones });
}

const NOISE = `
  float h31( vec3 p ) { p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
  float n3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
    return mix( mix( mix( h31( i ), h31( i + vec3( 1, 0, 0 ) ), f.x ), mix( h31( i + vec3( 0, 1, 0 ) ), h31( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                mix( mix( h31( i + vec3( 0, 0, 1 ) ), h31( i + vec3( 1, 0, 1 ) ), f.x ), mix( h31( i + vec3( 0, 1, 1 ) ), h31( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`;

// assets/skin.webp: tileable micro-relief (RG slope, B height), laid on from three sides so it needs no UVs.
let skinTex = null;
export function skinTexture() {
  if (skinTex) return skinTex; const t = skinTex = new THREE.TextureLoader().load('assets/skin.webp');
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = 8; return t;
}
export const TRIPLANAR = `
  // slope of the skin relief in rest space (xyz) and its height (w)
  vec4 relief( sampler2D m, vec3 p, vec3 n ) {
    vec3 w = pow( abs( n ), vec3( 4. ) ); w /= w.x + w.y + w.z;
    vec3 a = texture2D( m, p.zy ).rgb, b = texture2D( m, p.xz + .37 ).rgb, c = texture2D( m, p.xy + .71 ).rgb;
    vec2 u = ( a.xy * 2. - 1. ) * w.x, v = ( b.xy * 2. - 1. ) * w.y, q = ( c.xy * 2. - 1. ) * w.z;
    return vec4( v.x + q.x, u.y + q.y, u.x + v.y, a.z * w.x + b.z * w.y + c.z * w.z );
  }`;

// Black wet globes. Under the surface there is something: faint fibres that slide with the viewing angle.
function eyeMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0, specularIntensity: 0.55, envMapIntensity: 1.4 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE; varying vec3 vEd;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvE = position; vEd = ( inverse( modelViewMatrix ) * vec4( 0., 0., 0., 1. ) ).xyz - position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vE; varying vec3 vEd;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 ed = normalize( vEd ), q = normalize( normalize( vE ) - ed * .42 * dot( normalize( vE ), ed ) );
        vec3 w = q * 3.4 + 1.1 * vec3( n3( q * 2.3 ), n3( q * 2.3 + 4. ), n3( q * 2.3 + 8. ) );
        float fil = pow( 1. - abs( n3( w * 2.6 ) * 2. - 1. ), 9. ) * .7 + pow( 1. - abs( n3( w * 6. + 3. ) * 2. - 1. ), 9. ) * .3, depth = smoothstep( .1, .8, dot( normalize( vE ), ed ) );
        diffuseColor.rgb = vec3( .0012, .0011, .0013 ) + vec3( .0048, .0032, .0028 ) * fil * depth * smoothstep( .3, .7, n3( w + 7. ) ) + vec3( .008, .007, .007 ) * pow( 1. - saturate( dot( normalize( vE ), ed ) ), 3. );`)
      .replace('#include <roughnessmap_fragment>', 'float film = n3( vE * 7. ); float roughnessFactor = mix( .07, .22, film * film );')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( normal + .05 * ( vec3( n3( vE * 11. ), n3( vE * 11. + 5. ), n3( vE * 11. + 9. ) ) - .5 ) );');
  };
  m.customProgramCacheKey = () => 'visitor-eye'; return m;
}

const EYE_R = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationZ(24 * Math.PI / 180).multiply(new THREE.Matrix4().makeRotationY(30 * Math.PI / 180))).transpose();

function skinMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.2, specularIntensity: 0.4 });
  m.userData.breath = { value: 0 };
  m.onBeforeCompile = s => {
    s.uniforms.tSkin = { value: skinTexture() }; s.uniforms.uBreath = m.userData.breath; s.uniforms.eyeR = { value: EYE_R };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uBreath; attribute vec3 skinInfo; varying vec3 vInfo; varying vec3 vRest; varying vec3 vRn; varying vec3 vWPos; varying mat3 vSM;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvSM = mat3( modelViewMatrix ) * mat3( skinMatrix );')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { // the skin is stretched over the ribs: breathing in lifts the bones and pulls the gaps between them hollow
          float cage = exp( -pow( ( position.y - 1.43 ) / .13, 2. ) ) * smoothstep( .185, .15, abs( position.x ) ), gut = exp( -pow( ( position.y - 1.23 ) / .07, 2. ) ) * smoothstep( .13, .09, abs( position.x ) ) * step( 0., position.z );
          transformed += normal * ( cage * ( uBreath * .0052 - max( uBreath, 0. ) * ( 1. - skinInfo.x ) * .008 ) - gut * uBreath * .007 ); }`)
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvRest = position; vRn = normal; vInfo = skinInfo; vWPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>
        #if NUM_SPOT_LIGHT_COORDS > 0
          uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
        #endif
        uniform sampler2D tSkin; uniform mat3 eyeR; varying vec3 vInfo; varying vec3 vRest; varying vec3 vRn; varying vec3 vWPos; varying mat3 vSM;${NOISE}${TRIPLANAR}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rn = normalize( vRn ); vec4 fine = relief( tSkin, vRest * vec3( 11., 13., 11. ), rn ), coarse = relief( tSkin, vRest * vec3( 2.6, 4.1, 2.6 ) + .13, rn );
        float mott = n3( vRest * 8. ) * .5 + n3( vRest * 21. ) * .32 + n3( vRest * 57. ) * .18, patchy = smoothstep( .5, .72, n3( vRest * 13. + 5. ) ), blot = smoothstep( .5, .95, n3( vRest * 74. + 3. ) * .6 + n3( vRest * 190. ) * .4 );
        float ext = smoothstep( .3, 1., vInfo.y ), vcore = 1. - smoothstep( .6, 1.7, vInfo.z ), vhalo = 1. - smoothstep( .8, 4.5, vInfo.z ), show = .45 + .55 * n3( vRest * 17. + 11. );
        vec3 ep = vRest; ep.x = abs( ep.x ); float ek = length( ( eyeR * ( ep - vec3( .048, 1.866, .088 ) ) ) / vec3( .045, .030, .032 ) );
        float rim = 1. - smoothstep( 1.05, 1.17, ek ), socket = 1. - smoothstep( 1.1, 1.75, ek );
        vec3 skinC = mix( vec3( .040, .035, .031 ), vec3( .094, .083, .070 ), smoothstep( .25, .75, mott ) );
        skinC = mix( skinC, vec3( .074, .046, .038 ), patchy * .5 );                              // blood sitting under the skin
        skinC = mix( skinC, vec3( .026, .020, .018 ), blot * .5 );
        skinC = mix( skinC, vec3( .034, .034, .038 ), vhalo * .45 * show ); skinC = mix( skinC, vec3( .017, .016, .022 ), vcore * .75 * show );
        skinC = mix( skinC, skinC * vec3( .46, .38, .36 ), ext * .85 );                           // hands and feet go dark
        skinC = mix( skinC, skinC * vec3( .52, .40, .38 ), socket ); skinC = mix( skinC, vec3( .022, .0065, .0055 ), rim );
        skinC *= mix( .5, 1.15, smoothstep( .25, .72, fine.w ) ) * mix( .5, 1.15, smoothstep( .25, .7, coarse.w ) );
        skinC *= mix( vec3( .30, .19, .17 ), vec3( 1. ), smoothstep( .12, .95, vInfo.x ) );
        diffuseColor.rgb = skinC;`)
      .replace('#include <roughnessmap_fragment>', `
        float wetN = n3( vRest * vec3( 19., 6., 19. ) + 2. ) * .6 + n3( vRest * 48. + 1. ) * .4, wet = max( smoothstep( .42, .68, wetN ), rim );
        float roughnessFactor = mix( .74, .5, wet ) + .16 * ( .5 - fine.w );`)
      .replace('#include <normal_fragment_maps>', `
        vec3 slope = vSM * ( fine.xyz * .62 + coarse.xyz * .5 ), filmN = vSM * ( fine.xyz * .3 + coarse.xyz * .55 );
        normal = normalize( normal + slope * faceDirection );`)
      .replace('#include <clearcoat_normal_fragment_maps>', 'clearcoatNormal = normalize( nonPerturbedNormal + filmN * faceDirection );')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        // a broken film of moisture: pooled in some places, dried off in others, beaded by the pores
        material.clearcoat = saturate( ( .03 + .3 * wet ) * smoothstep( .2, .62, fine.w * .6 + coarse.w * .4 ) + rim * .8 ); material.clearcoatRoughness = mix( .46, .24, wet );`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float occ = mix( .3, 1., vInfo.x );
        reflectedLight.directDiffuse *= occ; reflectedLight.directSpecular *= occ * occ; clearcoatSpecularDirect *= occ * occ; clearcoatSpecularIndirect *= vInfo.x; reflectedLight.indirectDiffuse *= vInfo.x; reflectedLight.indirectSpecular *= vInfo.x;
        #if NUM_SPOT_LIGHTS > 0
        { // Light in flesh. Near the terminator red light creeps round the form; through thin parts it comes out the far side.
          // The shadow is tested a hand's width nearer the lamp so the body does not block itself.
          vec3 vd = normalize( vViewPosition ), g = nonPerturbedNormal; float edge = pow( 1. - saturate( dot( g, vd ) ), 3.5 ), thin = saturate( edge * ( .06 + .62 * vInfo.y ) ); vec3 thru = vec3( 0. ), creep = vec3( 0. );
          IncidentLight tl; SpotLight sl; float sh, bk, nl; vec4 tc;
          #pragma unroll_loop_start
          for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
            sl = spotLights[ i ]; getSpotLightInfo( sl, -vViewPosition, tl ); nl = dot( g, tl.direction );
            bk = saturate( .25 - nl ) * ( .35 + .65 * pow( saturate( dot( vd, -tl.direction ) ), 2. ) ); sh = 1.;
            #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
              tc = spotLightMatrix[ i ] * vec4( vWPos + inverseTransformDirection( tl.direction, viewMatrix ) * .22, 1. );
              sh = getShadow( spotShadowMap[ i ], spotLightShadows[ i ].shadowMapSize, spotLightShadows[ i ].shadowIntensity, spotLightShadows[ i ].shadowBias, spotLightShadows[ i ].shadowRadius, tc );
            #endif
            thru += tl.color * bk * sh; creep += tl.color * sh * max( 0., saturate( ( nl + .38 ) / 1.38 ) - saturate( nl ) );
          }
          #pragma unroll_loop_end
          reflectedLight.directDiffuse += ( thru * thin * vec3( .085, .012, .006 ) * mix( 1., .3, vcore ) * 1.6 + creep * vec3( .020, .009, .006 ) * occ ) * RECIPROCAL_PI; }
        #endif`);
  };
  m.customProgramCacheKey = () => 'visitor-skin2';
  return m;
}

// ---------- pose solver ----------
const UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const SIDES = ['L', 'R'], S = { L: 1, R: -1 };

export class AlienBody {
  constructor(asset, seed = 1) {
    const sh = buildShared(asset);
    this.group = new THREE.Group();
    this.b = {}; this.rest = {}; this.abs = {};
    const list = [];
    for (const [name, par, p] of sh.bones) {
      const b = new THREE.Bone(); b.name = name; this.rest[name] = V(...p); this.b[name] = b; list.push(b); b.userData.par = par;
      const pp = par ? this.rest[par] : V(); b.position.set(p[0] - pp.x, p[1] - pp.y, p[2] - pp.z); if (par) this.b[par].add(b);
    }
    this.off = {}; for (const n in this.b) this.off[n] = this.b[n].position.clone();
    this.mesh = new THREE.SkinnedMesh(sh.geo, sh.mat); this.mesh.add(this.b.hips); this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list)); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.breath = 0; this.mesh.onBeforeRender = () => { sh.mat.userData.breath.value = this.breath; sh.mat.uniformsNeedUpdate = true; }; // two bodies share one material
    this.group.add(this.mesh);
    for (const s of [1, -1]) {
      const e = new THREE.Mesh(sh.eyeGeo, sh.eyeMat); e.scale.set(0.045, 0.030, 0.032); e.position.set(s * 0.048, 1.866, 0.088).sub(this.rest.head);
      const R = new THREE.Matrix4().makeRotationZ(s * 24 * Math.PI / 180).multiply(new THREE.Matrix4().makeRotationY(s * 30 * Math.PI / 180));
      e.quaternion.setFromRotationMatrix(R); e.castShadow = false; this.b.head.add(e);
    }
    this.len = {};
    for (const s of SIDES) {
      const seg = (a, b) => this.rest[b].clone().sub(this.rest[a]);
      this.len[s] = { th: seg('thigh' + s, 'shin' + s), sh: seg('shin' + s, 'foot' + s), ua: seg('uarm' + s, 'farm' + s), fa: seg('farm' + s, 'hand' + s) };
      for (const k of ['th', 'sh', 'ua', 'fa']) { const v = this.len[s][k]; v.L = v.length(); v.D = v.clone().normalize(); }
    }
    this.x = 0; this.z = 0; this.y = 0; this.yaw = 0; this.level = 0; this.vel = V(); this.seed = seed * 17.3; this.t = seed * 5;
    // targets the AI sets; cur values chase them
    this.want = { height: 1.0, lean: 0.34, look: null, lookW: 1, roll: 0, twitch: 1, tense: 0 }; this.cur = { height: 1.0, lean: 0.34, tense: 0, roll: 0 };
    this.arm = { L: this.newArm(), R: this.newArm() };
    this.foot = { L: { p: V(), from: V(), to: V(), t: -1, dur: 0.4, lift: 0 }, R: { p: V(), from: V(), to: V(), t: -1, dur: 0.4, lift: 0 } };
    this.footLock = { L: null, R: null }; this.onStep = null;
    this.head = V(0, 1.9, 0); this.headDir = V(0, 0, 1); this.headYaw = 0; this.headPitch = 0; this.tw = { t: 0, y: 0, p: 0, r: 0, cy: 0, cp: 0, cr: 0 };
    this.bob = 0; this.bobV = 0; this.speed = 0; this.vyaw = 0; this.yv = 0; this.hang = 0; this.pose = null; this.pw = { stare: 0, crouch: 0, peek: 0, ceiling: 0 }; this.hv = { y: 0, p: 0, gy: 0, gp: 0, hold: 0 }; this.probe = null; this.ev = null;
    // nobody stands evenly: one shoulder hangs, the head sits a little off true
    const h = k => { const x = Math.sin(this.seed * k) * 43758.5; return (x - Math.floor(x)) * 2 - 1; }; this.odd = { sh: 0.045 * (h(1.3) < 0 ? -1 : 1), neck: 0.06 * h(2.1), arm: 0.07 * h(3.7), side: h(5.1) < 0 ? -1 : 1 };
  }
  newArm() { return { pos: null, f: V(0, 1, 0), n: V(0, 0, 1), w: 0, cp: V(), cq: Q(), curl: 0.25, cc: 0.25, tap: 0, live: false }; }

  // world position of the root and heading; snaps the feet under the body
  place(x, y, z, yaw, level = 0) {
    this.x = x; this.y = y; this.z = z; this.yaw = this.vyaw = yaw; this.yv = 0; this.level = level; this.vel.set(0, 0, 0); for (const s of SIDES) if (this.arm[s].pl) this.arm[s].pl.on = false;
    for (const s of SIDES) { this.ideal(s, this.foot[s].p); this.foot[s].t = -1; this.foot[s].lift = 0; this.foot[s].yaw = yaw; this.footLock[s] = null; } this.going = false;
  }
  ideal(s, out, ahead = 0) {
    const f = this.vyaw, fx = -Math.sin(f), fz = -Math.cos(f), side = S[s] * lerp(0.115, 0.27, Math.max(this.pw.ceiling, this.pw.crouch * 0.6)) * (this.hang > 0.5 ? -1 : 1); // left is +x in the rest pose, which faces +z
    out.set(this.x + fx * ahead + fz * side, 0, this.z + fz * ahead - fx * side); out.y = this.groundAt(out.x, out.z); return out;
  }
  groundAt(x, z) { return this.hang > 0.5 ? this.ceilY : this.level === 's' ? floorY(x, z, 's') : this.y; }
  reach(side, pos, f, n, w = 1, curl = 0.12) { const a = this.arm[side]; if (!a.pos) a.pos = V(); a.pos.copy(pos); a.f.copy(f).normalize(); a.n.copy(n).normalize(); a.w = w; a.curl = curl; }
  relax(side) { if (side) { this.arm[side].w = 0; this.arm[side].curl = 0.25; } else { this.relax('L'); this.relax('R'); } }

  // One clock drives both feet, half a stride apart, so the rhythm stays even at any speed. duty: the share of a stride each foot spends on the ground;
  // under a half there is a moment with both feet in the air, which is what makes a run a run. A planted foot keeps its place and its heading.
  stepFeet(dt) {
    const v = Math.hypot(this.vel.x, this.vel.z), L = 0.42 + 0.2 * v, moving = v > 0.12, low = Math.max(this.pw.crouch, this.pw.ceiling), duty = this.duty = lerp(lerp(0.63, 0.4, clamp((v - 1.5) / 1.5)), 0.7, low);
    const fx = moving ? this.vel.x / v : -Math.sin(this.vyaw), fz = moving ? this.vel.z / v : -Math.cos(this.vyaw), tmp = this._t || (this._t = V()), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    if (moving && !this.going) { // set off with the foot that is further back; the other pushes
      const back = s => { this.ideal(s, tmp); return (this.foot[s].p.x - tmp.x) * fx + (this.foot[s].p.z - tmp.z) * fz; }, l = back('L'), r = back('R'), first = this.foot.L.t >= 0 ? 'L' : this.foot.R.t >= 0 ? 'R' : Math.abs(l - r) > 0.03 ? (l < r ? 'L' : 'R') : (this.odd.side < 0 ? 'L' : 'R');
      this.gait = first === 'L' ? duty : duty + 0.5;
    }
    this.going = moving; if (moving) this.gait = ((this.gait ?? 0) + dt * v / (2 * L)) % 1;
    for (const s of SIDES) {
      const F = this.foot[s], o = this.foot[s === 'L' ? 'R' : 'L'], ph = ((this.gait || 0) + (s === 'L' ? 0 : 0.5)) % 1; F.yaw ??= this.vyaw;
      if (this.footLock[s]) { F.p.copy(this.footLock[s]); F.t = -1; F.lift = 0; F.yaw = this.vyaw; continue; }
      this.ideal(s, tmp);
      if (F.t < 0) {
        const err = Math.hypot(F.p.x - tmp.x, F.p.z - tmp.z), tw = Math.abs(wrap(this.vyaw - F.yaw));
        if (moving ? (ph >= duty && ph < duty + 0.2) || err > L * 1.15 : (err > 0.13 || tw > 0.42) && o.t < 0) { F.t = 0; F.from.copy(F.p); F.yaw0 = F.yaw; F.dur = moving ? clamp((1 - (ph >= duty ? ph : duty)) * 2 * L / v, 0.12, 0.62) : tw > 0.42 ? 0.24 : 0.38; }
      }
      if (F.t >= 0) {
        F.t += dt / F.dur; const q = clamp(F.t), k = lerp(q, smooth(q), 0.7), rem = Math.max(0, 1 - F.t) * F.dur;
        F.to.copy(tmp).addScaledVector(this.vel, rem); if (moving) { F.to.x += fx * L * duty; F.to.z += fz * L * duty; } F.to.y = this.groundAt(F.to.x, F.to.z);
        F.p.lerpVectors(F.from, F.to, k); F.yaw = F.yaw0 + wrap(this.vyaw - F.yaw0) * smooth(q); F.lift = Math.sin(Math.PI * q ** 0.8) * (moving ? 0.07 + 0.05 * v : 0.06);
        if (F.t >= 1) { F.t = -1; F.lift = 0; F.p.copy(F.to); F.yaw = this.vyaw; this.bobV -= 0.22 + v * 0.13; this.onStep?.(F.p, clamp(0.25 + v * 0.22)); }
      }
    }
  }

  ik(hip, target, seg1, seg2, pole, q1, q2, mid) {
    const d = V().subVectors(target, hip); let L = d.length(); const l1 = seg1.L, l2 = seg2.L, max = (l1 + l2) * 0.9985;
    d.normalize(); L = clamp(L, Math.abs(l1 - l2) + 0.02, max);
    const a = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), h = l1 * Math.sqrt(1 - a * a);
    const p = pole.clone().addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize();
    mid.copy(hip).addScaledVector(d, l1 * a).addScaledVector(p, h);
    const u = V().subVectors(mid, hip).normalize(), w = V().copy(hip).addScaledVector(d, L).sub(mid).normalize();
    this.orient(seg1.D, u, p, q1); this.orient(seg2.D, w, p, q2);
  }
  // rotation taking a rest limb direction to dir while keeping the rest "front" (+z) turned towards the pole
  orient(rest, dir, pole, out) {
    const X = V(), Y = V(), Z = V(); const m1 = this._m1 || (this._m1 = new THREE.Matrix4()), m2 = this._m2 || (this._m2 = new THREE.Matrix4());
    const base = (y, zref, m) => { Y.copy(y); X.crossVectors(Y, zref); if (X.lengthSq() < 1e-8) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y); m.makeBasis(X, Y, Z); };
    base(rest, this._front, m1); base(dir, pole, m2); return out.setFromRotationMatrix(m2.multiply(m1.transpose()));
  }

  // ---- poses, for the AI and the director ----
  // setPose(null)                    back to normal
  // setPose('stare')                 dead still, arms slack, not breathing; the head slowly tips over while it looks at want.look
  // setPose('crouch', { dip })       folded down on its heels, hands on the floor. Moves on all fours if given a velocity. dip 0..1 brings the face down to the boards
  // setPose('peek', { side, edge })  leans out sideways past a corner. side 'L' | 'R' is the alien's own; edge: world point the hand grips
  // setPose('ceiling', { y })        hangs under a ceiling at height y (default 2.6 above its floor) and crawls there; clearing it drops to the floor
  // feel(side, pos, fingers, normal) like reach(), but the hand explores: it creeps about the point, finger by finger
  // probe = (x,y,z,dx,dy,dz,max) => { t, nx, ny, nz } | null   give it G.world.ray and a free hand trails along walls and door frames
  // jolt(kind)                       one sudden wrong movement now: 'head' | 'arm' | 'spine' | 'fingers'
  setPose(name, o = {}) {
    const was = this.pose?.name; this.pose = name && name !== 'stand' ? { name, t: name === was ? this.pose.t : 0, ...o } : null;
    if (name === 'peek') this.peekS = S[o.side || 'L'];
    if (name === 'ceiling' && was !== 'ceiling') { this.ceilY = o.y ?? this.y + 2.6; this.hang = 1; this.pw.ceiling = 1; this.place(this.x, this.y, this.z, this.yaw, this.level); }
  }
  feel(side, pos, f, n, w = 1) { this.reach(side, pos, f, n, w, 0.08); this.arm[side].feel = 1; }
  jolt(kind = 'head') { this.ev = { kind, t: 0, side: Math.random() < 0.5 ? 'L' : 'R', a: 0.7 + Math.random() * 0.5, s: Math.random() < 0.5 ? -1 : 1, hold: 0.25 + Math.random() * 0.9 }; }
  // quick attack with an overshoot, a hold, a slow release; late: seconds this joint trails the one that started it
  joltAt(late = 0) { const E = this.ev; if (!E) return 0; const t = E.t - late; if (t <= 0) return 0; const up = 1 - Math.exp(-t * 34) * Math.cos(t * 42), out = 1 - smooth((t - E.hold) / 0.7); return up * out * E.a; }

  // Hands that carry weight: planted on the surface the feet stand on, moved one at a time.
  plantHand(s, dt, fwd, side) {
    const A = this.arm[s], o = this.arm[s === 'L' ? 'R' : 'L'], H = A.pl || (A.pl = { p: V(), from: V(), to: V(), t: -1, on: false }), f = this.vyaw, fx = -Math.sin(f), fz = -Math.cos(f), sd = S[s] * side * (this.hang > 0.5 ? -1 : 1), v = Math.hypot(this.vel.x, this.vel.z), lead = 0.18 * Math.min(1, v);
    const T = V(this.x + fx * (fwd + lead) + fz * sd, 0, this.z + fz * (fwd + lead) - fx * sd); T.y = this.groundAt(T.x, T.z);
    if (!H.on) { H.on = true; H.p.copy(T); H.t = -1; }
    if (H.t < 0 && H.p.distanceTo(T) > (v > 0.1 ? 0.2 : 0.13) && !(o.pl?.on && o.pl.t >= 0)) { H.t = 0; H.from.copy(H.p); }
    let lift = 0; if (H.t >= 0) { H.t += dt / clamp(0.3 / Math.max(0.6, v), 0.11, 0.34); H.p.lerpVectors(H.from, T, smooth(H.t)); lift = Math.sin(Math.PI * clamp(H.t)) * 0.1; if (H.t >= 1) { H.t = -1; lift = 0; if (v > 0.1) this.onStep?.(H.p, 0.12); } }
    const up = this.hang > 0.5 ? -1 : 1; return { p: V(H.p.x, H.p.y + up * (0.035 + lift), H.p.z), f: V(fx - fz * S[s] * -0.25 * up, 0, fz + fx * S[s] * -0.25 * up), n: V(0, -up, 0) };
  }

  update(dt) {
    this._front ||= V(0, 0, 1);
    dt = Math.min(dt, 0.05); this.t += dt; const se = this.seed, c = this.cur, w = this.want, v = Math.hypot(this.vel.x, this.vel.z), od = this.odd; this.speed = damp(this.speed, v, 8, dt);
    const pw = this.pw, P = this.pose; if (P) P.t += dt;
    for (const n in pw) { const on = P?.name === n ? 1 : 0; if (n === 'ceiling') pw[n] = on ? 1 : Math.max(0, pw[n] - dt / 0.42); else pw[n] = damp(pw[n], on, n === 'peek' ? (on ? 3.2 : 9) : n === 'stare' ? 4 : 6.5, dt); }
    const low = Math.max(pw.crouch, pw.ceiling), stare = pw.stare, peek = pw.peek;
    if (this.hang === 1 && pw.ceiling < 1) this.hang = 0.99; if (this.hang > 0 && pw.ceiling < 0.5 && this.hang !== 0) { this.hang = 0; const yw = this.vyaw; this.place(this.x, this.y, this.z, this.yaw, this.level); this.vyaw = yw; this.bobV = -1.6; this.onStep?.(V(this.x, this.y, this.z), 1); }
    c.height = damp(c.height, w.height, 5, dt); c.lean = damp(c.lean, w.lean, 5, dt); c.tense = damp(c.tense, w.tense, 5, dt); c.roll = damp(c.roll, w.roll, 3, dt);

    // Stillness. Left alone it stops completely, breath included, for seconds; then one joint goes, too fast, and the rest follows.
    const busy = Math.max(c.tense, clamp(this.speed * 5), this.arm.L.w * 0.35, this.arm.R.w * 0.35); this.quietT = busy > 0.45 ? 0 : (this.quietT || 0) + dt;
    this.quiet = damp(this.quiet || 0, stare > 0.5 || (this.quietT > 0.6 && !this.ev) ? 1 : 0, 3.5, dt); const live = 1 - 0.95 * this.quiet;
    if (this.quietT > (this.quietFor ||= 2.5 + Math.random() * 5.5) && !this.ev && !(stare > 0.5) && w.twitch > 0) { const r = Math.random(); this.jolt(r < 0.38 ? 'head' : r < 0.62 ? 'arm' : r < 0.82 ? 'spine' : 'fingers'); this.quietT = 0; this.quietFor = 2.5 + Math.random() * 5.5; }
    if (this.ev && (this.ev.t += dt) > this.ev.hold + 0.8) this.ev = null; const ev = this.ev, J = (k, late = 0) => (ev?.kind === k ? this.joltAt(late) : 0), headJ = J('head') * (ev?.s || 0);
    const t = this.it = (this.it ?? this.t) + dt * live;

    // The body turns late and all at once; the head has already gone there.
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dy = wrap(this.yaw - this.vyaw), held = this.footLock.L || this.footLock.R || this.arm.L.w > 0.5 || this.arm.R.w > 0.5, stiff = v > 0.2 || c.tense > 0.6 || held;
    this.lag = Math.abs(dy) > 0.06 ? (this.lag || 0) + dt : 0; if (stiff || Math.abs(dy) > 0.6 || this.lag > 0.8) this.turning = true; if (Math.abs(dy) < 0.03 && Math.abs(this.yv) < 0.3) this.turning = false;
    if (this.turning) { const k = stiff ? 260 : 120; this.yv += (dy * k - this.yv * 2 * Math.sqrt(k) * (stiff ? 1 : 0.72)) * dt; } else this.yv = damp(this.yv, 0, 18, dt); if (!held && v < 0.2) this.yv = clamp(this.yv, -4.2, 4.2); this.vyaw += this.yv * dt;

    this.stepFeet(dt);
    const g = this.group, hang = this.hang > 0.5, flip = hang ? 1 : 0; g.position.set(this.x, this.y, this.z); let rz = 0;
    if (pw.ceiling > 0) { const k = pw.ceiling, C = this.ceilY, h = 1 - (1 - k) ** 2; g.position.y = lerp(this.y, C, h) - Math.sin(Math.PI * k) * 0.25 * (1 - k); rz = Math.PI * smooth(clamp((k - 0.12) / 0.88)); }  // lets go, rolls over in the air, lands on its feet
    g.rotation.set(0, this.vyaw + Math.PI, rz, 'YXZ'); g.updateMatrix();
    const inv = (this._inv || (this._inv = new THREE.Matrix4())).copy(g.matrix).invert(), qg = g.quaternion.clone(), qgi = qg.clone().invert();
    const L = this.foot.L, R = this.foot.R, B = this.b, up = flip ? -1 : 1, falling = pw.ceiling > 0 && pw.ceiling < 1;
    // ankles in body space
    const ank = {}, tilt = {};
    for (const s of SIDES) { const F = this.foot[s]; ank[s] = F.p.clone(); ank[s].y += up * (0.09 + F.lift); ank[s].applyMatrix4(inv); if (falling) ank[s].lerp(V(S[s] * 0.2, 0.25, 0.1), smooth(clamp(Math.min(pw.ceiling, 1 - pw.ceiling) * 5))); const q = clamp(F.t), roll = F.t < 0 && !hang && !falling && !this.footLock[s] && this.speed > 0.1 ? clamp(-ank[s].z * 1.1 - 0.2, 0, 0.6) : 0; if (F.t >= 0) tilt[s] = (F.roll || 0) * (1 - smooth(q * 2.2)) + Math.sin(q * Math.PI) * (0.5 * (1 - q) - 0.42 * q); else { tilt[s] = roll; F.roll = roll; } if (tilt[s] > 0 && !hang) ank[s].y += Math.sin(tilt[s]) * (F.t < 0 ? 0.17 : 0.06); }
    const run = clamp((this.speed - 1.6) / 1.6);
    this.brP = ((this.brP ?? (se % 1)) + dt * live * (0.2 + 0.35 * run + 0.12 * c.tense)) % 1; const ph = this.brP, br = ph < 0.34 ? smooth(ph / 0.34) * 2 - 1 : 1 - 2 * smooth((ph - 0.34) / 0.46); this.breath = br * (1 + 0.5 * run); // in quick, out slow, a pause
    const burst = (Math.max(0, Math.sin(t * 0.61 + se) * Math.sin(t * 0.23 + se * 2)) + c.tense * 0.5) * live, trem = (a, b) => (Math.sin(this.t * 61 + a) * 0.6 + Math.sin(this.t * 83 + b) * 0.4) * 0.0055 * burst;
    // Weight: over one leg and back when standing; the trunk is dragged along by the pelvis, and drops onto each step.
    this.shiftT = (this.shiftT || 0) - dt * live; if (this.shiftT <= 0) { this.shiftT = 2.2 + Math.random() * 4.5; this.shiftTo = (Math.sign(this.shiftTo || od.side) * -1) * (0.018 + Math.random() * 0.028); }
    this.shift = damp(this.shift || 0, this.speed > 0.25 || low > 0.3 ? 0 : this.shiftTo, 2.4, dt); const shf = this.shift;
    const fwd = -this.vel.x * Math.sin(this.vyaw) - this.vel.z * Math.cos(this.vyaw); this.vl = damp(this.vl || 0, fwd, 4.5, dt); const drag = clamp((fwd - this.vl) * 0.3, -0.34, 0.34);
    this.bobV = (this.bobV || 0) + (-(this.bob || 0) * 210 - (this.bobV || 0) * 17) * dt; this.bob = clamp((this.bob || 0) + this.bobV * dt, -0.16, 0.05);
    const sway = clamp((L.t >= 0 ? -1 : R.t >= 0 ? 1 : 0) * (this.speed > 0.1 ? 0.03 : 0.012), -1, 1) * up; this.sway = damp(this.sway || 0, sway, 7, dt);
    // hips: as high as asked for, but never beyond what planted legs can reach
    let hgt = lerp(c.height, 1.02, stare), lean = lerp(c.lean, 0.1, stare); const dip = this.dip = damp(this.dip || 0, P?.dip || 0, 5, dt); hgt = lerp(hgt, pw.ceiling > pw.crouch ? 0.4 : 0.36 - 0.1 * dip, low); lean = lerp(lean, pw.ceiling > pw.crouch ? 1.32 : 1.2 + 0.75 * dip, low); lean = lerp(lean, 0.2, peek); lean += run * 0.16;
    this.land = falling ? 1 : Math.max(0, (this.land || 0) - dt / 0.95); if (this.land > 0) { const k = smooth(this.land); hgt = lerp(hgt, 0.42, k); lean = lerp(lean, 1.15, k); }  // comes down folded up, and unfolds slowly
    const ps = this.peekS || 1, pk = peek * ps, hx0 = this.sway + shf + pk * 0.1;
    const beat = Math.cos(4 * Math.PI * ((this.gait || 0) - (this.duty || 0.6) / 2)), go = clamp(this.speed * 1.4) * (1 - low); let hy = 1.045 * hgt - 0.05 * run + br * 0.004 + go * beat * lerp(0.016, -0.042, run); const hz = -0.09 * clamp(lean, 0, 1.4) + drag * 0.16;
    let cap = 9; for (const s of SIDES) { const hx = S[s] * 0.095 + hx0, dx = ank[s].x - hx, dz = ank[s].z - hz, d2 = Math.min(dx * dx + dz * dz, 0.7); cap = Math.min(cap, ank[s].y + 0.07 + Math.sqrt(Math.max(0.02, 0.945 ** 2 - d2)) + 0.05); }
    this.hy = damp(this.hy ?? hy, Math.min(hy, cap), 14, dt); if (this.hipY != null) this.hy = damp(this.hy, this.hipY, 12, dt);
    const hips = V(hx0, this.hy - Math.abs(shf) * 0.16 + this.bob, hz), qa = this.abs, e = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    const stepPh = clamp((ank.L.z - ank.R.z) / 0.8, -1, 1); this.sph = damp(this.sph || 0, stepPh, 10, dt); const tws = clamp(this.yv * 0.05, -0.3, 0.3); // shoulders trail the turn
    const sj = i => J('spine', i * 0.055) * 0.2, sjs = (ev?.s || 1);
    qa.hips = e(lean * 0.34 + 0.06 - sj(0) * 0.6, -stepPh * (0.12 + run * 0.1) + shf * 1.5 + tws * 0.3, -this.sway * 1.6 + shf * 2.4 - pk * 0.16);
    const qs = e(lean * 0.36 - drag * 0.5 + sj(1), this.sph * 0.1 - tws * 0.5, this.sway * 0.9 + c.roll * 0.3 - shf * 2.2 + od.sh * 0.5 - pk * 0.32 + sj(1) * sjs * 0.8);
    const qc = e(lean * 0.42 - drag * 0.6 - br * 0.014 + trem(1, 2) * 0.4 - sj(2) * 1.3, this.sph * (0.13 + run * 0.16) + od.sh * 0.6 - tws * 0.6, this.sway * 0.8 + c.roll * 0.3 - shf * 1.4 + od.sh - pk * 0.34 - sj(2) * sjs);
    qa.spine = qa.hips.clone().multiply(qs); qa.chest = qa.spine.clone().multiply(qc);
    const pt = {}; pt.hips = hips; const child = (n, par) => (pt[n] = this.off[n].clone().applyQuaternion(qa[par]).add(pt[par]));
    child('spine', 'hips'); child('chest', 'spine'); child('neck', 'chest');

    // Head. What the AI sees through (headDir) tracks smoothly; what you see locks on, holds, and snaps to the next place like a bird.
    const tw = this.tw; tw.t -= dt; if (tw.t <= 0) { const big = Math.random() < 0.3 ? 1 : 0.35; tw.t = 0.25 + Math.random() * (big > 0.5 ? 2.6 : 1.1); tw.y = (Math.random() - 0.5) * 0.4 * big; tw.p = (Math.random() - 0.5) * 0.22 * big; tw.r = (Math.random() - 0.5) * 0.7 * big; }
    tw.cy = damp(tw.cy, tw.y * w.twitch, 26, dt); tw.cp = damp(tw.cp, tw.p * w.twitch, 26, dt); tw.cr = damp(tw.cr, tw.r * w.twitch * live, 22, dt);
    const lim = lerp(1.45, 1.9, low); let ly = clamp(dy * up, -lim, lim), lp = 0;
    if (w.look) { const l = w.look.clone().applyMatrix4(inv).sub(V(pt.neck.x, pt.neck.y + 0.14, pt.neck.z)); ly = clamp(Math.atan2(l.x, l.z), -lim, lim); lp = clamp(Math.atan2(-l.y, Math.hypot(l.x, l.z)), -0.95, 1.0); }
    this.headYaw = damp(this.headYaw, w.look ? clamp(ly - dy * up, -1.45, 1.45) : 0, 7, dt); this.headPitch = damp(this.headPitch, lp, 7, dt);
    const hv = this.hv, err = Math.hypot(ly - hv.y, lp - hv.p), chase = c.tense > 0.4 || this.speed > 1.3; hv.hold -= dt * (err > 0.55 ? 4 : 1);
    if (chase) { hv.gy = ly; hv.gp = lp; hv.hold = 0.2; } else if (hv.hold <= 0 && err > 0.05) { hv.gy = ly; hv.gp = lp; hv.hold = 0.45 + Math.random() * (stare > 0.5 ? 0.6 : 1.7); }
    if (this.turning && !chase) hv.gy -= this.yv * dt * up; // eyes stay on you while the body comes round under them
    const hk = chase ? 15 : 27; hv.y = damp(hv.y, clamp(hv.gy, -lim, lim), hk, dt); hv.p = damp(hv.p, hv.gp, hk, dt);
    this.tip = damp(this.tip || 0, stare > 0.5 ? 0.5 * smooth((P?.t || 0) / 9) * od.side : 0, stare > 0.5 ? 3 : 14, dt);
    const hyaw = hv.y + tw.cy * live, hp = hv.p + tw.cp * live + trem(5, 7) * 0.5 - Math.abs(headJ) * 0.08;
    qa.head = e(hp, hyaw, tw.cr + c.roll + od.neck + headJ * 0.62 + this.tip - pk * 0.32 + J('spine', 0.18) * sjs * 0.3); qa.neck = qa.chest.clone().slerp(e(lean * 0.55 + hp * 0.4, hyaw * 0.45, tw.cr * 0.4 + headJ * 0.2 + this.tip * 0.4 - pk * 0.6), 0.75); child('head', 'neck');
    // legs
    const qThigh = Q(), qShin = Q(), mid = V();
    for (const s of SIDES) {
      const th = child('thigh' + s, 'hips'), pole = V(S[s] * (0.16 + 0.5 * (1 - clamp(this.hy)) + low * 1.1), 0.12 + low * 0.2, 1 - low * 0.62);
      this.ik(th, ank[s], this.len[s].th, this.len[s].sh, pole, qThigh, qShin, mid);
      qa['thigh' + s] = qThigh.clone(); qa['shin' + s] = qShin.clone(); qa['foot' + s] = e(tilt[s] + (hang ? clamp(-ank[s].z * 0.9 - 0.28, 0, 0.55) : 0), S[s] * (0.12 + low * 0.3) + (hang || falling ? 0 : clamp(wrap((this.foot[s].yaw ?? this.vyaw) - this.vyaw), -1, 1)), 0);
      if (this.footLock[s] && this.footTilt) qa['foot' + s] = e(this.footTilt[s] || 0, 0, 0);
    }
    // arms: a loose hang blended with whatever is being reached for
    for (const s of SIDES) {
      const A = this.arm[s], sg = S[s], ua = child('uarm' + s, 'chest'), sw = this.sph * sg * -(0.32 + run * 0.5), ten = c.tense * (1 - stare) * (1 - run * 0.65), aj = ev?.side === s ? 1 : 0;
      const idle = (Math.sin(t * (0.83 + 0.11 * sg) + sg + se) * 0.04) * live + trem(sg * 3, sg * 9), slack = lerp(1, 0.25, stare), el = J('arm') * aj, sh = J('arm', 0.11) * aj, wr = J('arm', 0.04) * aj; // the elbow goes first, the shoulder is dragged after it
      const qU = e(-lean * 0.55 - 0.12 * slack + sw * 0.8 - ten * 0.42 + idle - drag * 0.6 - sh * 0.35, sg * -0.12, sg * (0.03 - 0.1 * ten + sh * 0.34) - br * sg * 0.008), qF = qU.clone().multiply(e((-0.3 - od.arm * sg) * slack - ten * 0.38 - run * 0.75 - Math.abs(sw) * 0.3 + idle - el * 0.95, 0, sg * -0.12)), qH = qF.clone().multiply(e(0.25 * slack + ten * 0.5 - idle * 2 + wr * 0.8, 0, sg * -0.1));
      // what the hand is on: the AI's target first, then the floor or ceiling it crawls on, then a corner it peeks round, then a wall in passing
      let tg = A.w > 0 && A.pos ? A : null, tw2 = A.w, feel = A.feel || (A.curl < 0.2 && c.tense < 0.3 ? 0.45 : 0);
      if (!tg && low > 0.05 && !falling) { tg = this.plantHand(s, dt, pw.ceiling > 0.5 ? 0.66 : 0.5, pw.ceiling > 0.5 ? 0.3 : 0.17); tw2 = low; feel = 0; } else if (A.pl) A.pl.on = false;
      if (!tg && peek > 0.05 && P?.edge && sg === ps) { const f = this.vyaw; tg = { p: P.edge, f: V(0, 1, 0), n: V(-Math.sin(f), 0, -Math.cos(f)) }; tw2 = peek; feel = 0.3; }
      if (!tg && this.probe && c.tense < 0.3 && this.level !== 's' && this.speed > 0.12 && this.speed < 1.5) {
        A.look = (A.look || 0) - dt; if (A.look <= 0 && this.arm[s === 'L' ? 'R' : 'L'].wall) { A.look = 0.4; A.wall = null; } else if (A.look <= 0) { A.look = 0.09; const f = this.vyaw, rx = Math.cos(f) * -sg, rz2 = -Math.sin(f) * -sg, y = this.y + 1.2, fx = -Math.sin(f) * 0.32, fz = -Math.cos(f) * 0.32, h = this.probe(this.x + fx, y, this.z + fz, rx, 0, rz2, 0.72); A.wall = h && h.t > 0.12 ? { p: V(this.x + fx + rx * h.t + h.nx * 0.03, y + 0.12 * Math.sin(this.t * 0.9 + sg), this.z + fz + rz2 * h.t + h.nz * 0.03), f: V(-Math.sin(f) * 0.5, 0.85, -Math.cos(f) * 0.5), n: V(-h.nx, 0, -h.nz) } : null; }
        if (A.wall) { tg = A.wall; tw2 = 1; feel = 0.55; }
      } else A.wall = null;
      A.k = damp(A.k || 0, tg ? tw2 : 0, tg && tg !== A ? 7 : 6, dt); if (tg) { A.gp = tg.p || tg.pos; A.gf = tg.f; A.gn = tg.n; } if (!(A.w > 0)) A.feel = 0;
      let crawl = 0;
      if (A.k > 0.003 && A.gp) {
        const T = A.gp.clone(), fo = A.fo || (A.fo = { x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, t: 1, wait: 0.5 });
        if (feel > 0) { // creep: rest, then a quick shuffle of the fingers to a new spot
          if (fo.t >= 1) { fo.wait -= dt; if (fo.wait <= 0) { fo.wait = 0.35 + Math.random() ** 2 * 2.2; fo.fx = fo.x; fo.fy = fo.y; fo.tx = (Math.random() - 0.5) * 0.12; fo.ty = (Math.random() - 0.5) * 0.17; fo.t = 0; } }
          else { fo.t = Math.min(1, fo.t + dt / 0.26); crawl = Math.sin(Math.PI * fo.t); fo.x = lerp(fo.fx, fo.tx, smooth(fo.t)); fo.y = lerp(fo.fy, fo.ty, smooth(fo.t)); }
          const sd = V().crossVectors(A.gf, A.gn).normalize(); T.addScaledVector(A.gf, fo.y * feel).addScaledVector(sd, fo.x * feel).addScaledVector(A.gn, -crawl * 0.018);
        }
        const tp = T.applyMatrix4(inv); if (!A.live || A.k < 0.02) { A.cp.copy(tp); A.live = true; } else A.cp.lerp(tp, 1 - Math.exp(-(tg === A ? 12 : 20) * dt));
        const q1 = Q(), q2 = Q(); this.ik(ua, A.cp, this.len[s].ua, this.len[s].fa, V(sg * 0.9, -0.55 + low * 1.5, -0.35), q1, q2, mid);
        const f = A.gf.clone().normalize().applyQuaternion(qgi), n = A.gn.clone().applyQuaternion(qgi); n.addScaledVector(f, -n.dot(f)).normalize();
        const m1 = new THREE.Matrix4().makeBasis(V().crossVectors(DOWN, V(-sg, 0, 0)), DOWN, V(-sg, 0, 0)), m2 = new THREE.Matrix4().makeBasis(V().crossVectors(f, n), f, n);
        const q3 = Q().setFromRotationMatrix(m2.multiply(m1.transpose())), k = smooth(A.k);
        qU.slerp(q1, k); qF.slerp(q2, k); qH.slerp(q3, k);
      } else A.live = false;
      const top = (tg === A || c.tense > 0.5 || falling ? 16 : 7) * dt; for (const [k, q] of [['u', qU], ['f', qF], ['h', qH]]) { const w = A['r' + k]; if (w) q.copy(w.rotateTowards(q, top)); else A['r' + k] = q.clone(); }
      qa['uarm' + s] = qU; qa['farm' + s] = qF; qa['hand' + s] = qH;
      A.cc = damp(A.cc, lerp(lerp(0.25, 0.12, stare) + ten * 0.5, tg && tg !== A ? 0.1 : A.curl, A.k), 8, dt);
      for (let i = 0; i < 3; i++) {
        const r = Math.sin(t * (1.1 + i * 0.37) + i * 2.1 + se + sg) * 0.09 * live + Math.max(0, Math.sin(t * 0.7 + i * 1.9 + sg * 2)) ** 12 * 0.5 * (1 - A.k) * live, tp = A.tap * Math.max(0, Math.sin(this.t * 17 - i * 1.1)) * 0.35;
        const fj = J('fingers', i * 0.05) - J('arm', 0.02) * aj * 0.6, step = crawl * Math.max(0, Math.sin((A.fo?.t || 0) * 12.5 - i * 1.6)) * 0.45, cu = A.cc + r - tp - fj * 0.45 - step, sp = (A.k * 0.24 + fj * 0.2) * (1 - i);
        B[`f${i}a${s}`].quaternion.copy(e(sp * -1, 0, -sg * cu)); B[`f${i}b${s}`].quaternion.copy(e(0, 0, -sg * (cu * 1.25 + step * 1.6)));
      }
      B['ta' + s].quaternion.copy(e(-0.2 * A.k, 0, -sg * A.cc * 0.7)); B['tb' + s].quaternion.copy(e(0, 0, -sg * A.cc * 0.8));
    }
    // absolute -> local
    B.hips.position.copy(hips);
    for (const n in qa) { const par = B[n].userData.par; B[n].quaternion.copy(par ? qa[par].clone().invert().multiply(qa[n]) : qa[n]); }
    g.updateMatrixWorld(true);
    this.head.set(0, 0.075, 0.07).applyMatrix4(B.head.matrixWorld);
    if (P) this.headDir.set(0, 0, 1).applyQuaternion(qa.head).applyQuaternion(qg);
    else this.headDir.set(0, 0, 1).applyQuaternion(e(this.headPitch + tw.cp, this.headYaw + tw.cy, 0)).applyAxisAngle(UP, this.yaw + Math.PI);
  }
  // stand so the face is at the given height above the floor
  faceAt(y, W = this.want) {
    const T = [[0.35, 0.36, 1.75], [0.62, 0.47, 1.35], [1.0, 0.64, 0.95], [1.4, 0.82, 0.6], [1.72, 0.97, 0.36], [1.9, 1.0, 0.15]]; let i = 0; while (i < T.length - 2 && T[i + 1][0] < y) i++;
    const k = clamp((y - T[i][0]) / (T[i + 1][0] - T[i][0])); W.height = lerp(T[i][1], T[i + 1][1], k); W.lean = lerp(T[i][2], T[i + 1][2], k);
  }
}
