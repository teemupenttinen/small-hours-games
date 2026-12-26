// The person wearing the camera: movement, stances, hiding, breath, and the hands in frame.
import * as THREE from 'three';
import { enter, leave } from './hide.js';
import { CELLAR_Y, START, roomAt } from './layout.js';
import { skinTexture, TRIPLANAR } from './alien-body.js';

const EYE = { stand: 1.42, crouch: 0.85, prone: 0.28 }, TALL = { stand: 1.7, crouch: 1.1, prone: 0.4 }, SPEED = { stand: 1.9, crouch: 1.1, prone: 0.62 };
const BODY = { stand: [0.35, 0.85, 1.35], crouch: [0.25, 0.75], prone: [0.12, 0.3] };
const RUN = 3.5, LUNG = 9, WAKE = 8.2, LIFT = 5.5, SWING = 0.46, IMPACT = 0.2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// the hands wander on dice of their own, so they never disturb a seeded run of the game
let dice = 7331; const roll = () => (dice = dice * 16807 % 2147483647) / 2147483647;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// value along [time, value] keys, eased between them
const track = (k, t) => { let i = 1; while (i < k.length - 1 && t > k[i][0]) i++; const [a, x] = k[i - 1], [b, y] = k[i]; return mix(x, y, ease((t - a) / (b - a))); };

function handGeometry({ meta, buf }) {
  const T = { float32: Float32Array, uint32: Uint32Array, uint16: Uint16Array }, get = k => new T[meta[k][2]](buf, meta[k][0], meta[k][1]), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(get('pos'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(get('nor'), 3));
  for (const k of ['ao', 'vein', 'nail', 'cloth']) g.setAttribute(k, new THREE.BufferAttribute(get(k), 1)); g.setIndex(new THREE.BufferAttribute(get('idx'), 1)); return g;
}

const surface = (name, srgb) => { const t = new THREE.TextureLoader().load(`assets/tex/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

// Skin and flannel in one material. Baked per vertex: ao, distance to the nearest vein, nail plate (<1 inside), cloth (0 skin, 1 sleeve).
// grip: how far each finger is opened (+) or closed (-), radians at the knuckle, first finger first. glow: light leaking off the torch rim onto the fingers beside it.
const FLOOR = { value: new THREE.Vector3() }; // height of the floor, how much of the arms is down by it, light coming back off it
function handMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 }); m.userData.grip = { value: new THREE.Vector4() }; m.userData.glow = { value: new THREE.Vector4(0, 0, 0, 0) };
  m.onBeforeCompile = s => {
    s.uniforms.tSkin = { value: skinTexture() }; s.uniforms.tWeave = { value: surface('rough_linen_n') }; s.uniforms.uGrip = m.userData.grip; s.uniforms.uGlow = m.userData.glow; s.uniforms.uFloor = FLOOR;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ao, vein, nail, cloth; uniform vec4 uGrip; varying vec3 vHp; varying vec3 vHn; varying vec4 vH; varying mat3 vHM;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += vec3( .047, -.165, 1. ) * max( 0., position.z - .2 ) * 2.2; // the sleeve runs on past the elbow, out of the picture at full reach\nvHp = transformed; vHn = normal; vH = vec4( ao, vein, nail, cloth ); vHM = mat3( modelViewMatrix );
{ vec4 k = vec4( .0335, .0118, -.01, -.0302 ), w = smoothstep( vec4( .0125 ), vec4( .0095 ), abs( position.y + ( .0355 - clamp( position.x, -.03, .0355 ) ) * vec4( .055, .036, .03, .018 ) - k ) ); float g = -dot( w, uGrip ) * ( 1. - cloth ) * smoothstep( .034, .014, position.x ) * smoothstep( .016, .004, position.z ) * step( position.y, .0425 );
  float c = cos( g ), s = sin( g ); vec2 o = vec2( .0355, -.022 ), q = transformed.xz - o; transformed.xz = o + vec2( c * q.x + s * q.y, -s * q.x + c * q.y ); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tSkin, tWeave; uniform vec4 uGlow; uniform vec3 uFloor; varying vec3 vHp; varying vec3 vHn; varying vec4 vH; varying mat3 vHM;
float hh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
${TRIPLANAR}
// distance round the forearm and along it, so the plaid wraps the arm
vec3 armAxis(float z){ return vec3(mix(vec2(.0302,-.0235), vec2(.045,-.075), (z - .118) / .312), z); }
vec2 armUv(vec3 p){ vec2 q = p.xy - armAxis(p.z).xy; return vec2(atan(q.y, q.x) * .046, p.z); }
// The finger joints. x: how deep in a crease, y: slope along the finger, z: blood near the surface, w: pressed against the barrel.
vec4 joints(vec3 p, out vec3 along){
  along = vec3(1., 0., 0.); vec4 r = vec4(0.); float wob = (hn(p * 260.) - .5) * .0016 + (hn(p * 90.) - .5) * .0014;
  vec4 fy = vec4(.0335, .0118, -.0100, -.0302), fz = vec4(.001, -.0045, -.0015, .0045), sk = vec4(-.0045, -.003, -.0025, -.0015), ft = vec4(0., .0025, -.001, .002);
  if (p.y < .0425 || p.x > .012) for (int i = 0; i < 4; i++) {
    vec3 a = vec3(.0355, fy[i], -.022 + fz[i]), b = vec3(.0065, fy[i] + sk[i] * .35, -.0405 + fz[i] * .8), c = vec3(-.0262, fy[i] + sk[i] * .8, -.0255 + fz[i] + ft[i]), d = vec3(-.0312, fy[i] + sk[i], .0015 + fz[i] + ft[i] * 2.);
    if (abs(p.y - mix(b.y, a.y, clamp((p.x - b.x) / .029, -1., 1.))) > .0118) continue;
    vec3 J[3], D[3], O[3]; O[0] = vec3(.55, 0., -.83); O[1] = vec3(.25, 0., -.97); O[2] = vec3(-.92, 0., -.39); J[0] = a; J[1] = b; J[2] = c; D[0] = normalize(b - a - vec3(.02, 0., .02)); D[1] = normalize(c - a); D[2] = normalize(d - b);
    for (int j = 0; j < 3; j++) {
      vec3 q = p - J[j]; if (dot(q, q) > .00042) continue; float s = dot(q, D[j]) + wob, near = 1. - smoothstep(.0095, .0160, length(q)), o = j == 0 ? .0056 : .0043, dep = 0., sl = 0.;
      for (int k = -1; k <= 1; k++) { float x = (s - float(k) * o) / ((j == 0 ? .0015 : .0012) * (.6 + .7 * hn(p * 140. + float(k) * 5.))), g = exp(-x * x) * (k == 0 ? 1. : .8) * smoothstep(.22, .55, hn(p * 115. + float(k + j * 3) * 7.) + (k == 0 ? .14 : 0.)); dep += g; sl += 2. * x * g; }
      { float back = near * smoothstep(.15, .75, dot(normalize(q + O[j] * .002), O[j])); dep *= back; if (dep > r.x) { r.x = dep; r.y = sl * back; along = D[j]; } } r.z = max(r.z, near * (j == 0 ? .8 : 1.));
    }
    r.z = max(r.z, .9 * (1. - smoothstep(.006, .014, length(p - d))));
  }
  { vec3 td = normalize(vec3(-.019, .0042, -.03)), q = p - vec3(-.0135, .0445, .0255); float s = dot(q, td) + wob, near = 1. - smoothstep(.010, .0165, length(q)), dep = 0., sl = 0.; // thumb
    for (int k = -1; k <= 1; k++) { float x = (s - float(k) * .0046) / (.0013 * (.6 + .7 * hn(p * 140. + float(k) * 5.))), g = exp(-x * x) * smoothstep(.2, .55, hn(p * 115. + float(k) * 7.)); dep += g; sl += 2. * x * g; } dep *= near; if (dep > r.x) { r.x = dep; r.y = sl * near; along = td; } r.z = max(r.z, max(near * .8, .8 * (1. - smoothstep(.007, .015, length(p - vec3(-.0315, .0487, -.003)))))); }
  float rho = length(p.xz - vec2(0., -.007)); r.w = (1. - smoothstep(.0225, .0275, rho)) * step(abs(p.y), .06); return r;
}
// Stocking stitch: columns of little Vs up the arm, plain ribs on the cuff. xy slope, z height.
vec3 knit(vec2 a, vec3 p, float px, out vec2 st){
  a += (vec2(hn(p * 60.), hn(p * 60. + 9.)) - .5) * .0022; float rib = 1. - smoothstep(.1385, .1405, p.z), k = 1. - smoothstep(.0011, .0026, px);
  float x = a.x / .0056, f = fract(x) - .5, h = abs(f), y = a.y / .0046 + h * 1.25; st = vec2(x, y); float c = cos(6.28318 * y), t = h * 4. - 1., across = 1. - t * t;
  vec3 v = vec3(sign(f) * t * 1.1 + sign(f) * .5 * sin(6.28318 * y) * across, 1.05 * sin(6.28318 * y) * across, (.5 + .5 * c) * across * .75 + .25 * across), b; float rx = a.x / .0072 * 6.28318; b = vec3(1.25 * sin(rx), .25 * sin(a.y / .004 * 6.28318), .5 + .5 * cos(rx));
  v = mix(v, b, rib); return vec3(v.xy * mix(.18, .46, k), mix(.72, v.z, mix(.3, 1., k)));
}
float cut(vec3 p, vec3 a, vec3 b){ vec3 d = b - a, q = p - a; float h = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * h) + (hn(p * 700.) - .5) * .0009 + .0009 * abs(h - .5); }
float lines(vec3 p){ return pow(1. - abs(hn(p) * 2. - 1.), 7.); }
float band(float x, float w, float p){ float f = abs(fract(x / p) - .5) * p, e = max(.0007, fwidth(x)); return 1. - smoothstep(w * .5 - e, w * .5 + e, f); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 hp = vHp; float sl = smoothstep(.35, .65, vH.w), nailM = (1. - smoothstep(.9, 1.02, vH.z)) * (1. - sl), px = length(fwidth(hp));
vec4 fineS = relief(tSkin, hp * 34., normalize(vHn)), midS = relief(tSkin, hp * 12. + .3, normalize(vHn)); vec4 bigS = relief(tSkin, hp * 5.2 + .6, normalize(vHn)); vec3 jD = vec3(1., 0., 0.); vec4 jn = vec4(0.); float scr = 1., ln = 0.;
if (sl < .99) { jn = joints(hp, jD); scr = min(cut(hp, vec3(.029,.026,-.034), vec3(.016,.018,-.046)), min(cut(hp, vec3(.006,.050,.043), vec3(-.008,.055,.024)), cut(hp, vec3(.041,-.019,.012), vec3(.049,.004,.038))));
  ln = max(lines(hp * vec3(210., 120., 260.)), .8 * lines(hp * vec3(130., 330., 120.) + 5.)) * (.35 + .65 * smoothstep(.35, .65, hn(hp * 60. + 2.))); }
vec2 au = armUv(hp), knU = vec2(0.); vec3 kn3 = sl > .01 ? knit(au, hp, px, knU) : vec3(0., 0., 1.), wv2 = texture2D(tWeave, au.yx * 9. + .4).xyz * 2. - 1.;
{ vec3 p = hp; float mott = hn(p * 80.) * .6 + hn(p * 210.) * .4, red = smoothstep(.45, .8, hn(p * 46. + 4.));
  // bold on purpose: at arm's length, out of focus and through the codec only marks of a millimetre or more are left
  float big = hn(p * 62. + 1.5), kn = jn.z * (.65 + .35 * hn(p * 150.)), press = jn.w * (1. - .4 * jn.x);
  vec3 skin = mix(vec3(.250,.152,.108), vec3(.455,.315,.235), smoothstep(.18, .82, mott * .55 + big * .45)); skin = mix(skin, vec3(.30,.185,.095), smoothstep(.5, .75, hn(p * 38. + 9.)) * .4);
  skin = mix(skin, vec3(.430,.165,.118), clamp(red * .22 + kn * .60, 0., .70)); skin = mix(skin, vec3(.40,.285,.215), press * .5);
  float vh = 1. - smoothstep(.6, 3.2, vH.y); skin = mix(skin, vec3(.130,.112,.118), vh * .62 * (1. - kn * .6));
  skin = mix(skin, vec3(.20,.085,.05), smoothstep(.76, .84, hn(p * 230. + 31.)) * .55); // freckles, small sores
  skin *= 1.18 * mix(.60, 1.14, smoothstep(.2, .6, fineS.w)) * mix(.66, 1.14, smoothstep(.25, .65, midS.w)) * mix(.64, 1.14, smoothstep(.28, .62, bigS.w));
  float grime = smoothstep(.46, .74, hn(p * 52. + 7.) * .65 + hn(p * 190.) * .35), crease = 1. - smoothstep(.5, .93, vH.x);
  skin = mix(skin, vec3(.040,.026,.018), clamp(grime * .46 + crease * .66 + ln * .5 + (1. - smoothstep(.2, .45, fineS.w)) * .25, 0., .86)); skin *= 1. + .45 * jn.z * (1. - smoothstep(.0, .45, jn.x)); skin = mix(skin, vec3(.034,.019,.013), clamp(jn.x * (.62 + .3 * hn(p * 120. + 3.)), 0., .82));
  skin = mix(skin, vec3(.30,.075,.05), (1. - smoothstep(.0012, .0040, scr)) * .6); skin = mix(skin, vec3(.075,.008,.006), 1. - smoothstep(.0005, .0012, scr)); // a scratch, a day old
  vec3 nc = mix(vec3(.43,.235,.185), vec3(.50,.40,.30), smoothstep(.5, .92, vH.z)); nc = mix(nc, vec3(.04,.027,.019), smoothstep(.84, .98, vH.z) * smoothstep(.35, .6, hn(p * 160. + 3.)) * .8); skin = mix(skin, nc * (.7 + .4 * hn(p * vec3(700., 700., 160.))), nailM);
  skin = mix(skin, vec3(.055,.033,.023), (1. - nailM) * (1. - smoothstep(1.0, 1.15, vH.z)) * .3 * (.5 + hn(p * 300.)));
  // a worn wool jumper: heathered yarn, two pale bands, dirt on the ribbing, dark in the folds
  float yarn = hn(vec3(floor(knU.x * 2.), floor(knU.y), 3.) * 1.7), fleck = smoothstep(.62, .8, hn(p * 640.));
  vec3 cloth = mix(vec3(.175,.170,.158), vec3(.300,.285,.255), yarn * .6 + .4 * hn(p * 45.)); cloth = mix(cloth, vec3(.46,.43,.37), fleck * .35);
  float zb = p.z + .0012 * sin(knU.x * 3.14159); cloth = mix(cloth, vec3(.56,.51,.42) * (.75 + .35 * yarn), (step(.176, zb) * step(zb, .188) + step(.196, zb) * step(zb, .2005)) * .85);
  cloth = mix(cloth, vec3(.115,.108,.100), step(p.z, .1395) * .55); cloth = mix(cloth, vec3(.075,.052,.034), smoothstep(.5, .72, hn(p * 36. + 2.)) * .45);
  cloth *= .84 * mix(.60, 1.10, kn3.z) * mix(.30, 1., smoothstep(.45, .95, vH.x)) * (1. - .7 * exp(-pow((p.z - .1395) / .0013, 2.)));
  diffuseColor.rgb = mix(skin, cloth, sl) * mix(.28, 1., vH.x); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(clamp(.80 - .34 * smoothstep(.5, .74, hn(vHp * 74. + 3.)) + .22 * (hn(vHp * 330.) - .5) - .2 * (midS.w - .5) + .2 * jn.x, .36, .98), .36 + .2 * hn(vHp * 400.), nailM), .97, sl);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 ax = normalize(vec3(.0148, -.0515, .312)), rd = normalize(vHn), tg = normalize(cross(ax, rd));
  vec3 sk = (fineS.xyz * .6 + midS.xyz * .75 + bigS.xyz * .7) * (1. - .85 * nailM) + jD * clamp(jn.y, -1.6, 1.6) * .8, cl = tg * (kn3.x + wv2.y * .16) + ax * (kn3.y + wv2.x * .16);
  normal = normalize(normal + vHM * mix(sk, cl, sl)); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ // the floor: no light gets under what lies on it, and near the beam its boards throw colour back up
  vec3 fp = cameraPosition - vViewPosition * mat3(viewMatrix), fn = inverseTransformDirection(normal, viewMatrix); float fh = max(fp.y - uFloor.x, 0.), dn = .5 - .5 * fn.y, occ = uFloor.y * (1. - smoothstep(0., .055, fh)) * (.25 + .75 * dn), up = uFloor.y * uFloor.z * dn * dn * (1. - smoothstep(.02, .25, fh)) * smoothstep(0., .03, fh);
  reflectedLight.directDiffuse *= 1. - .85 * occ; reflectedLight.indirectDiffuse *= 1. - .85 * occ; reflectedLight.directSpecular *= 1. - .9 * occ; reflectedLight.indirectSpecular *= 1. - .9 * occ;
  reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .66, .42) * up; }
{ vec2 ga = vec2(0., -.007) - vHp.xz; float gl = length(ga), shut = (1. - sl) * step(-.045, vHp.y) * step(vHp.y, .05) * (1. - smoothstep(.026, .040, gl)) * smoothstep(-.15, .5, dot(normalize(vHn.xz + 1e-4), ga / max(gl, 1e-4))); // the closed side of the fist sees only the handle
  reflectedLight.directDiffuse *= 1. - .82 * shut; reflectedLight.indirectDiffuse *= 1. - .82 * shut; reflectedLight.directSpecular *= 1. - shut; }
{ float ed = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.); vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; // loose fibres catch light at the outline; skin edges warm
  reflectedLight.directDiffuse += lit * ed * mix(vec3(.35, .08, .03), vec3(.3), sl); reflectedLight.directDiffuse *= mix(.45, 1., vH.x); reflectedLight.directSpecular *= vH.x * vH.x;
  #if NUM_POINT_LIGHTS > 0
  { // a hand is translucent: light wraps past the terminator and arrives red
    vec3 g = nonPerturbedNormal, wrapL = vec3(0.); IncidentLight pl; float nl;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { getPointLightInfo( pointLights[ i ], -vViewPosition, pl ); nl = dot( g, pl.direction ); wrapL += pl.color * max( 0., saturate( ( nl + .7 ) / 1.7 ) - saturate( nl ) ); }
    #pragma unroll_loop_end
    reflectedLight.directDiffuse += wrapL * diffuseColor.rgb * mix( vec3( .85, .42, .30 ), vec3( .5 ), sl ) * mix(.3, 1., vH.x) * RECIPROCAL_PI; }
  #endif
  { vec3 tl = uGlow.xyz - vHp; float d2 = dot(tl, tl), nl = dot(normalize(vHn), tl / sqrt(d2)); // the rim of the lens: falls off within a finger's breadth, glows through the flesh next to it
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .86, .66) * uGlow.w * 1e-3 / (d2 + 3e-4) * (max(nl, 0.) + vec3(.34, .10, .05) * (1. - sl) * saturate(.6 - nl)) * mix(.35, 1., vH.x); }
  float hl = dot(reflectedLight.directDiffuse, vec3(.3, .6, .1)); reflectedLight.directDiffuse /= 1. + hl * 3.2; } // keeps the skin inside the sensor's range when a wall throws the torch back`);
  };
  m.customProgramCacheKey = () => 'hands13';
  return m;
}

// Soft shadow of the arms on the floor while crawling: each arm is a few capsules, dark where they touch, drawn out away from the lit patch.
function armShadow() {
  const seg = () => ({ value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, .01)) });
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uS: seg(), uL: { value: new THREE.Vector4() }, uK: { value: 0 }, uB: { value: new THREE.Matrix4() }, uH: { value: new THREE.Vector4() } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `layout(location = 1) out highp vec4 gInd; layout(location = 2) out highp vec4 gNrm; varying vec3 vW; uniform vec4 uS[8], uL, uH; uniform mat4 uB; uniform float uK;
float box(vec3 p){ vec3 q = abs(p - vec3(uH.x - .083, uH.y - .013, 0.)) - vec3(uH.x, uH.y, .627); return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
void main(){
  float a = 1., b = 1.; vec3 L = uL.xyz - vW; L.y = max(L.y, .06); L = normalize(L);
  for(int i = 0; i < 8; i += 2){ vec3 A = uS[i].xyz, B = uS[i + 1].xyz, d = B - A, q = vW - A; if(A.y < -50.) continue; float h = clamp(dot(q, d) / dot(d, d), 0., 1.), r = mix(uS[i].w, uS[i + 1].w, h); vec3 c = d * h - q; float l = length(c);
    a *= 1. - .94 * clamp(c.y / l + .15, .0, 1.) * min(1., pow(r * 1.12 / l, 1.6)) * (1. - smoothstep(.10, .26, l));           // sky light the limb takes away
    float t1 = 0., best = 9.; for(int k = 0; k < 7; k++){ float s = (float(k) + .5) * .035; vec3 p = vW + L * s - A; float g = clamp(dot(p, d) / dot(d, d), 0., 1.); best = min(best, (length(p - d * g) - mix(uS[i].w, uS[i + 1].w, g)) / (s + .03)); } b *= mix(.30, 1., smoothstep(-.10, .50, best)); }
  if(uH.w > .5){ vec3 p = (uB * vec4(vW, 1.)).xyz, l = mat3(uB) * L; float d = max(box(p), 0.), best = 9.; a *= mix(.10, 1., smoothstep(-.004, .055, d - .004) * .55 + smoothstep(.0, .16, d) * .45);
    for(int k = 0; k < 7; k++){ float s = (float(k) + .5) * .03; best = min(best, box(p + l * s) / (s + .03)); } b *= mix(.30, 1., smoothstep(-.10, .45, best)); }
  float k = mix(1., a * mix(1., b, uL.w), uK); gl_FragColor = vec4(0., 0., 0., k); gInd = vec4(0., 0., 0., k); gNrm = vec4(0., 0., 0., 1.); }` });
  m.userData.outs = true; const q = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2).rotateX(-Math.PI / 2), m); q.name = 'armShadow'; q.frustumCulled = false; q.visible = false; q.renderOrder = 5; q.raycast = () => {}; return q;
}

// The torch: a black anodised tube that has been dropped a lot. Turned profile along y, lens end down; knurling, dents and bare metal are drawn in rest space.
export function torchBody() {
  const P = [[0, .112], [.013, .112], [.0165, .1105], [.0195, .1085], [.0205, .106], [.0205, .098], [.0196, .0965], [.0196, .094], [.0212, .0925], [.0217, .09], [.0217, -.058], [.0212, -.0605], [.0196, -.062], [.0196, -.0645], [.0214, -.0665], [.0222, -.07], [.0258, -.083], [.0282, -.0895], [.0286, -.092], [.0286, -.0975], [.0277, -.0988], [.0277, -.1012], [.0287, -.1026], [.0287, -.1175], [.0281, -.1212], [.0268, -.1222], [.0255, -.1215], [.0248, -.118], [.012, -.104], [0, -.1035]].map(p => new THREE.Vector2(...p)).reverse();
  const g = new THREE.LatheGeometry(P, 56); g.translate(0, 0, -.007); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, metalness: .6 }); m.userData.glow = { value: 0 }; m.userData.patch = { value: new THREE.Vector4(0, 0, 0, 0) };
  m.onBeforeCompile = s => {
    s.uniforms.uGlow = m.userData.glow; s.uniforms.uPatch = m.userData.patch; s.uniforms.uFloor = FLOOR;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp; varying mat3 vTM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTp = position; vTM = mat3( modelViewMatrix );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTp; varying mat3 vTM; uniform float uGlow; uniform vec3 uFloor; uniform vec4 uPatch; // where the beam lands (world), and how bright it is there
float th(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float tn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(th(i),th(i+vec3(1,0,0)),f.x),mix(th(i+vec3(0,1,0)),th(i+vec3(1,1,0)),f.x),f.y),mix(mix(th(i+vec3(0,0,1)),th(i+vec3(1,0,1)),f.x),mix(th(i+vec3(0,1,1)),th(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 tq = vTp.xz - vec2(0., -.007); float tr = length(tq), ta = atan(tq.y, tq.x), bare; vec3 trd = vec3(tq.x, 0., tq.y) / max(tr, 1e-4), ttg = vec3(-trd.z, 0., trd.x);
{ float edge = smoothstep(.0009, .0, min(min(abs(tr - .0286), abs(vTp.y - .106)), abs(abs(vTp.y + .110) - .0118))) * smoothstep(.46, .6, tn(vTp * 260.)), n1 = tn(vec3(ta * 3., vTp.y * 60., 1.) * vec3(2., 1., 1.)), n2 = tn(vec3(ta * 5. + vTp.y * 90., vTp.y * 900., 4.));
  float scr = smoothstep(.83, .9, n2) * smoothstep(.5, .72, n1) + smoothstep(.80, .84, tn(vTp * 700.)) * smoothstep(.55, .7, tn(vTp * 95.)); bare = clamp(edge + scr, 0., 1.);
  float dust = smoothstep(.42, .75, tn(vTp * 120.) * .6 + tn(vTp * 480.) * .4);
  diffuseColor.rgb = mix(mix(vec3(.013, .0135, .0145), vec3(.036, .032, .027), dust * .7), vec3(.36, .35, .33), bare * .8);
  if (tr < .0252 && vTp.y < -.1) diffuseColor.rgb = vec3(.55); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.38 + .34 * tn(vTp * 150.), .3, bare);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(.25, .9, bare);')
      .replace('#include <normal_fragment_maps>', `
{ float px = length(fwidth(vTp)), kf = (1. - smoothstep(.0004, .0011, px)) * step(-.056, vTp.y) * step(vTp.y, .088), u = ta * .0217 / .00115, v = vTp.y / .00115; // diamond knurl
  vec2 s = sin(vec2(u + v, u - v) * 3.14159); float rib = step(vTp.y, -.103) * step(-.1165, vTp.y) * step(.0275, tr);
  vec3 b = ttg * ((s.x + s.y) * .32 * kf + sin(ta * 30.) * .55 * rib) + vec3(0., 1., 0.) * (s.x - s.y) * .32 * kf + (vec3(tn(vTp * 90.), tn(vTp * 90. + 7.), tn(vTp * 90. + 13.)) - .5) * .22;
  normal = normalize(normal + vTM * b * faceDirection); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ float lip = smoothstep(-.1195, -.1222, vTp.y), in2 = step(tr, .0252) * step(vTp.y, -.1); // the lamp catches the inside of the bezel and its front lip
  totalEmissiveRadiance += vec3(1., .88, .68) * uGlow * (lip * 5. + in2 * 26. + smoothstep(-.112, -.1215, vTp.y) * .05); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ // the floor: no light gets under what lies on it, and near the beam its boards throw colour back up
  vec3 fp = cameraPosition - vViewPosition * mat3(viewMatrix), fn = inverseTransformDirection(normal, viewMatrix); float fh = max(fp.y - uFloor.x, 0.), dn = .5 - .5 * fn.y, occ = uFloor.y * (1. - smoothstep(0., .055, fh)) * (.25 + .75 * dn), up = uFloor.y * uFloor.z * dn * dn * (1. - smoothstep(.02, .25, fh)) * smoothstep(0., .03, fh);
  reflectedLight.directDiffuse *= 1. - .85 * occ; reflectedLight.indirectDiffuse *= 1. - .85 * occ; reflectedLight.directSpecular *= 1. - .9 * occ; reflectedLight.indirectSpecular *= 1. - .9 * occ;
  reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .66, .42) * up; }
{ // two long highlights down the barrel: the lit wall in front, and whatever light hangs in the room above
  vec3 vd = normalize(vViewPosition), nn = normalize(mix(nonPerturbedNormal, normal, .45)), tp = (viewMatrix * vec4(uPatch.xyz, 1.)).xyz + vViewPosition; float d2 = .7 + .9 * length(tp), wear = .45 + .75 * tn(vTp * 170.) + 1.2 * bare, wide = .5 + .5 * tn(vTp * 60. + 4.);
  vec3 ax = normalize(vTM * vec3(0., 1., 0.)), h1 = normalize(normalize(tp) + vd), h2 = normalize(normalize((viewMatrix * vec4(-.35, 1., .1, 0.)).xyz) + vd);
  h1 = normalize(h1 - ax * dot(h1, ax) * .88); h2 = normalize(h2 - ax * dot(h2, ax) * .88); // drawn metal: the streak runs the length of the tube
  float s1 = pow(saturate(dot(nn, h1)), 90. * wide), s2 = pow(saturate(dot(nn, h2)), 60. * wide), fr = .07 + .93 * pow(1. - saturate(dot(nn, vd)), 5.);
  vec3 room = reflectedLight.indirectDiffuse / max(diffuseColor.rgb * (1. - metalnessFactor), vec3(.004));
  reflectedLight.directSpecular += (vec3(1., .93, .8) * uPatch.w / d2 * s1 * 2.1 + min(room, vec3(2.)) * s2 * 3.6) * fr * wear; }`);
  };
  m.customProgramCacheKey = () => 'torch6';
  const t = new THREE.Group(), body = new THREE.Mesh(g, m); t.add(body); t.userData.glow = m.userData.glow; t.userData.patch = m.userData.patch;
  const sw = new THREE.Mesh(new THREE.CapsuleGeometry(.0052, .006, 6, 14), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: .85 })); sw.scale.z = .5; sw.position.set(-.0155, -.047, -.0225); sw.rotation.y = .6; t.add(sw);
  return t;
}

// A sawn board: eased edges, ends not quite square, end grain darker than the face.
function plankGeometry(i) {
  const w = 0.1655, h = 0.0245, L = 1.25, r = 0.0024, rnd = k => { const x = Math.sin(i * 12.9 + k * 78.2) * 43758.5; return x - Math.floor(x); }, s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 2, steps: 10 }); g.translate(0, 0, -L / 2);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, c = new Float32Array(p.count * 3), sk = (rnd(1) - 0.5) * 0.05, off = [rnd(2), rnd(3)];
  for (let k = 0; k < p.count; k++) {
    const X = p.getX(k), Y = p.getY(k), Z = p.getZ(k), end = Math.abs(Z) > L / 2 - 0.02 ? 1 : 0, side = Math.abs(n.getX(k)) > 0.7, cap = Math.abs(n.getZ(k)) > 0.7;
    p.setZ(k, Z + end * X * sk); p.setX(k, X + Math.sin(Z * 5 + i) * 0.0016); p.setY(k, Y + Math.sin(Z * 2.6 + i * 2) * 0.0016);
    if (cap) uv.setXY(k, X * 0.9 + off[0], Y * 0.9 + off[1]); else uv.setXY(k, (side ? Y : X) * 0.72 + off[0], Z * 0.55 + off[1]);
    c.fill(cap ? 0.38 : end ? 0.8 : 0.92 + 0.08 * rnd(4), k * 3, k * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}

// Reflector torch: a hot middle in a broad soft pool with an uneven, slightly ragged edge, and round it a wide weak spill, straight from the lamp past the rim of the reflector.
const TORCH = 1.05;   // half angle of the spill
function cookie() {
  const n = 768, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), d = g.createImageData(n, n), W = Math.tan(TORCH) / Math.tan(0.74);
  const h = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }, N = (x, y) => { const i = Math.floor(x), j = Math.floor(y), p = ease(x - i), q = ease(y - j); return mix(mix(h(i, j), h(i + 1, j), p), mix(h(i, j + 1), h(i + 1, j + 1), p), q) * 2 - 1; };
  const cone = (o, a) => { const e = Math.cos(o), i = Math.cos(o * 0.05), t = clamp((Math.cos(a) - e) / (i - e), 0, 1); return t * t * (3 - 2 * t); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5 - n / 2) / (n / 2) * W, v = (y + 0.5 - n / 2) / (n / 2) * W, q = Math.hypot(u, v), th = Math.atan(q * Math.tan(0.74)), far = ease(q / 0.25);
    const r = Math.hypot(u * 1.03 + 0.015, v) * (1 + far * (0.09 * N(u * 3.1 + 5, v * 3.1 + 9) + 0.05 * N(u * 8 + 31, v * 8 + 3)));
    let k = 0.3 * Math.exp(-((r / 0.37) ** 3)) + 0.17 * Math.exp(-((r / 0.14) ** 2)) + 0.05 * (1 - ease((r - 0.4) / 0.56));
    k *= 1 + 0.10 * N(u * 4.3 + 11, v * 4.3 + 2) + far * (0.09 * N(u * 2 + 1, v * 2 + 7) + 0.05 * N(u * 11 + 4, v * 11 + 8));
    k = k * cone(0.74, th) + 0.013 * (1 - ease((th - 0.5) / 0.5)) * (1 + 0.2 * N(u * 2.3 + 3, v * 2.3 + 4)); k /= Math.max(cone(TORCH, th), 0.02);
    const i = (y * n + x) * 4, e = v => 255 * Math.pow(clamp(v, 0, 1), 1 / 2.2), rim = ease((r - 0.22) / 0.2), out = ease((r - 0.56) / 0.3); d.data[i] = e(k * (0.975 + 0.025 * rim)); d.data[i + 1] = e(k * (0.985 - 0.035 * rim)); d.data[i + 2] = e(k * (1 - 0.18 * rim + 0.12 * out)); d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Player {
  constructor(camera, scene, assets) {
    Object.assign(this, { camera, scene, yaw: START.yaw, pitch: 0, stance: 'stand', torchOn: false, hasTorch: false, hasTools: false, hasKey: false, planks: 0, hidden: null, breathHeld: false,
      lung: 1, stamina: 1, noise: 0, exposed: 0, lit: 0, alive: true, frozen: false, eye: V(), pos: { x: START.x, y: 0, z: START.z, level: 0 }, moving: 0, running: false });
    this.look = { yaw: START.yaw, pitch: 0, roll: 0 }; this.eyeH = EYE.stand; this.phase = 0; this.clock = 0; this.vel = { x: 0, z: 0 }; this.kickV = V(); this.kickP = V(); this.turn = 0; this.lagX = 0; this.lagY = 0;
    this.hideT = 0; this.plan = null; this.hideRoll = 0; this.leaving = false; this.anim = null; this.swingT = -1; this.winded = false; this.gaspLock = false; this.fallY = 0; this.pull = 0; this.torchUp = 0; this.lift = 0;
    this._up = V(0, 1, 0); this._fw = V(0, 0, 1); this._rt = V(1, 0, 0); this._q1 = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._o = V(); this.bouncePos = V(); this.aimQ = new THREE.Quaternion();
    camera.rotation.order = 'YXZ'; if (!camera.parent) scene.add(camera);
    this.buildHands(assets || {}); this.buildTorch(scene); this.place();
  }

  buildHands(assets) {
    const vm = this.vm = new THREE.Group(); this.camera.add(vm);
    const right = this.right = new THREE.Group(), left = this.left = new THREE.Group(), pile = this.pile = new THREE.Group(); vm.add(right, left, pile);
    if (assets.hand) {
      const g = handGeometry(assets.hand), rm = this.rightSkin = handMaterial(), lm = this.leftSkin = handMaterial(), r = new THREE.Mesh(g, rm), l = new THREE.Mesh(g, lm); l.scale.x = -1; right.add(r); left.add(l);
    }
    const hammer = assets.models?.cross_pein_hammer?.clone();
    if (hammer) { hammer.position.y = -0.075; hammer.rotation.y = -Math.PI / 2; right.add(hammer); }
    // overhand grip: the torch leaves the fist on the little-finger side, thumb toward the face, forearm below
    const hold = this.torchHold = new THREE.Group(), body = this.torchBody = torchBody(); left.add(hold); hold.add(body);
    const glass = this.glass = new THREE.Mesh(new THREE.CircleGeometry(0.0252, 32), new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false })); glass.rotation.x = Math.PI / 2; glass.position.set(0, -0.1205, -0.007); hold.add(glass);
    this.lens = new THREE.Object3D(); this.lens.position.set(0, -0.142, -0.007); hold.add(this.lens);
    this.arm = { p: V(-0.44, -0.62, -0.32), v: V(), r: V(), rv: V(), to: V(-0.44, -0.62, -0.32), rt: V(), next: 0, roll: 0, rollTo: 0, was: false, room: 1, reach: 1 }; this.smear = [new THREE.Vector2(), new THREE.Vector2()]; this._was = [null, null]; this.near = 3;
    const pm = new THREE.MeshStandardMaterial({ map: surface('weathered_planks_d', 1), normalMap: surface('weathered_planks_n'), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.95, vertexColors: true });
    for (let i = 0; i < 6; i++) {
      const q = new THREE.Mesh(plankGeometry(i), pm); q.position.set(Math.sin(i * 2.4) * 0.009, i * 0.0262, Math.sin(i * 1.7) * 0.045); q.rotation.y = Math.sin(i * 3.1) * 0.024; pile.add(q);
    }
    vm.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; } });
    right.visible = left.visible = pile.visible = false; this.armShade = armShadow(); this.plant = [-1, 1].map(side => ({ side, at: V(), from: V(), to: V(), u: 1, t: 0, n: -1, yaw: 0, y0: 0, y1: 0, b: .65, b0: .65, b1: .65, roll: 0, r0: 0, r1: 0, rest: false, on: false, lift: 0, q: new THREE.Quaternion(), p: V() }));
  }

  buildTorch(scene) {
    const t = this.torch = new THREE.SpotLight(0xfff5ec, 0, 20, TORCH, 0.95, 1.7); t.map = cookie(); t.castShadow = true; t.shadow.mapSize.set(2048, 2048); t.shadow.camera.near = 0.02; t.shadow.bias = -0.0002; t.shadow.normalBias = 0.012; t.shadow.radius = 2;
    this.fill = new THREE.PointLight(0xfff3e6, 0, 2.6, 1.7); this.spill = new THREE.PointLight(0xfff2e6, 0, 1.3, 1.6); // spill: stray light off the lens rim, catches the hands
    scene.add(t, t.target, this.spill, this.armShade); /* fill is only read, gi.js bounces the light */ this.power = 0; this.flick = 1;
  }

  // ---- things other modules call
  samples() {
    if (this.hidden && !this.leaving && this.hideT >= 1) return [this.eye.clone()];
    const { x, y, z } = this.pos, s = BODY[this.stance].map(h => V(x, y + h, z));
    if (this.stance === 'prone') s.push(V(x + Math.sin(this.yaw) * 0.55, y + 0.14, z + Math.cos(this.yaw) * 0.55)); return s;
  }
  carry(n) { this.planks = clamp(n, 0, 6); }
  kick(x = 0.05, y = 0, z = 0) { this.kickV.x += x * 16; this.kickV.y += y * 16; this.kickV.z += z * 16; }
  swing(cb) { if (this.swingT >= 0 || !this.hasTools || this.hidden) return false; this.swingT = 0; this.swingCb = cb; return true; }
  teleport({ x, z, level = 0, yaw = this.yaw }) {
    Object.assign(this.pos, { x, z, level, y: this.ground?.(x, z, level) ?? (level === -1 ? CELLAR_Y : 0) }); this.yaw = this.look.yaw = yaw; this.pitch = this.look.pitch = 0; this.vel.x = this.vel.z = 0; this.hidden = null; this.leaving = false; this.hideT = 0; this.plan = null; this.hideRoll = 0; this.anim = null; this.exposed = 0; this.fallY = 0; this.place();
  }
  enterHide(h) {
    if (this.hidden || this.anim || !this._G?.world) return false; this.floorY = this.ground?.(this.pos.x, this.pos.z, h.level || 0) ?? (h.level === -1 ? CELLAR_Y : 0);
    this.hidden = h; this.leaving = false; this.hideT = 0; this.torchWas = this.torchOn; this.plan = enter(h, this._G.world, this.stance3()); this.plan.t = 0; this.way = this.plan.m; this.haste = this._G.aliens?.some(a => a.state === 'hunt') ? 1.3 : 1; return true;
  }
  stance3() { return { x: this.pos.x, y: this.eyeH, z: this.pos.z, yaw: this.look.yaw, pitch: this.look.pitch }; }
  // pull: whatever is dragging you out, even if you were not all the way in
  exitHide(pull = null) {
    if (!this.hidden || !pull && (this.leaving || this.hideT < 1)) return false; this.leaving = true; this.hideT = 1; this.haste = 1; this.stay = false;
    this.plan = leave(this.hidden, this._G.world, this.stance3(), this.way, pull); this.plan.t = 0; return true;
  }
  // Play the move into or out of a hiding place: the body goes where the curves say, and everything else (hands, bob, breath) hangs on the body.
  hideStep(dt, G, snd) {
    const h = this.hidden, q = this.plan, p = this.pos, calm = G.settings?.calm ? 0.35 : 1; this.hideRoll = this.hideRoll || 0; if (!h) { this.hideRoll = damp(this.hideRoll, 0, 8, dt); return; }
    if (!q) { this.eyeH = this.hideY; this.moving = damp(this.moving, 0, 8, dt); this.vel.x = this.vel.z = 0; return; }
    const t0 = q.t, t = q.t = this.stay ? t0 : Math.min(q.dur, t0 + dt * this.haste); this.stay = false; const x = q.x(t), z = q.z(t), vx = (x - p.x) / Math.max(dt, 1e-3), vz = (z - p.z) / Math.max(dt, 1e-3), v = Math.hypot(vx, vz); p.x = x; p.z = z; p.y = this.floorY; p.level = h.level || 0;
    this.eyeH = q.y(t); this.stance = this.eyeH > 1.1 ? 'stand' : this.eyeH > 0.42 ? 'crouch' : 'prone'; this.vel.x = vx; this.vel.z = vz; this.moving = damp(this.moving, clamp(v / SPEED[this.stance], 0, 1.25), 12, dt); this.running = false;
    this.yaw = this.look.yaw = q.yaw(t); this.pitch = this.look.pitch = q.pitch(t); this.hideRoll = q.roll(t) * calm;
    const was = Math.floor(this.phase / Math.PI); this.phase += this.stance === 'prone' ? (v > 0.12 ? dt * 5.4 : 0) : v * dt / (this.stance === 'stand' ? 0.66 : 0.5) * Math.PI; if (Math.floor(this.phase / Math.PI) !== was && this.stance !== 'prone' && v > 0.3) snd('step_' + (p.level === -1 ? 'concrete' : ['bath', 'kitchen'].includes(h.room) ? 'tile' : 'wood'), { gain: 0.24, rate: 0.95 + Math.random() * 0.1 });
    for (const [at, what] of q.ev) if (at <= t && (at > t0 || !t0 && !at)) {
      if (what === 'open') { G.world.openHide(h.id, 1, 6.5); snd(h.kind === 'curtain' ? 'rustle' : 'creak', { gain: 0.5 }); } else if (what === 'shut') { G.world.openHide(h.id, 0, 7); snd(h.kind === 'curtain' ? 'rustle' : 'creak', { gain: 0.35, rate: 1.15 }); } else if (what === 'burst') { G.world.openHide(h.id, 1, 15); snd('thud', { gain: 0.6 }); }
      else if (what === 'knee') { this.kick(0.022 * calm, 0, 0.012 * calm); snd('crawl', { gain: 0.35, rate: 0.85 }); } else if (what === 'hand') { this.kick(0.014 * calm, 0, -0.01 * calm); snd('crawl', { gain: 0.25, rate: 1.1 }); } else if (what === 'drag') snd('crawl', { gain: 0.5, rate: 0.92 + Math.random() * 0.16 }); else if (what === 'cloth') snd('rustle', { gain: 0.3 });
      else if (what === 'step') this.kick(0.012 * calm, 0, 0); else if (what === 'dark' && this.torchOn) { this.torchOn = false; snd('torch_click', { pos: this.eye, gain: 0.4 }); }
    }
    this.hideT = this.leaving ? 1 - t / q.dur : t / q.dur; if (t < q.dur) return; this.plan = null;
    if (this.leaving) { this.hidden = null; this.leaving = false; this.hideT = 0; this.stance = h.kind === 'under' ? 'crouch' : 'stand'; this.vel.x = this.vel.z = 0; } else { this.hideT = 1; this.hideY = this.eyeH; this.torchOn = false; }
  }
  bodyAnim(name) {
    this.anim = name ? { name, t: 0, p: this.camera.position.clone(), yaw: this.look.yaw, pitch: this.look.pitch } : null;
    if (name === 'wake') { this.stance = 'stand'; this.eyeH = EYE.stand; } if (name === 'lift') { this.hidden = null; this.plan = null; this.torchOn = false; }
    return name === 'wake' ? WAKE : LIFT;
  }

  // ---- per frame
  update(dt, t, G = {}) {
    dt = Math.min(dt, 0.05); this.clock += dt; this._G = G; const I = G.input || { keys: new Set(), pressed: new Set(), dx: 0, dy: 0 }, snd = (n, o) => G.audio?.play?.(n, o);
    this.noise = damp(this.noise, 0, 5, dt); const free = this.alive && !this.frozen && !this.anim, wasYaw = this.look.yaw;
    if (this.alive && !this.frozen && (free || this.anim?.name === 'wake' && this.anim.t > WAKE - 0.6)) { this.yaw -= I.dx * 0.0021; this.pitch = clamp(this.pitch - I.dy * 0.0019, -1.3, 1.3); }
    if (this.hidden && !this.plan) { const h = this.hidden; if (h.range < 3) this.yaw = h.yaw + clamp(wrap(this.yaw - h.yaw), -h.range, h.range); this.pitch = clamp(this.pitch, -0.45, 0.4); }
    if (free) this.controls(dt, I, G, snd); else this.moving = damp(this.moving, 0, 8, dt);
    this.breathe(dt, I, snd, free); this.exposure(dt, G);

    // the chest follows the head: heavier when low, and never quite on time
    const lag = this.hidden ? 9 : { stand: 15, crouch: 12, prone: 8.5 }[this.stance]; this.look.yaw += wrap(this.yaw - this.look.yaw) * (1 - Math.exp(-lag * dt)); this.look.pitch = damp(this.look.pitch, this.pitch, lag, dt);
    this.turn = damp(this.turn, wrap(this.look.yaw - wasYaw) / Math.max(dt, 1e-3), 7, dt); this.lagX = damp(this.lagX, clamp(wrap(this.yaw - this.look.yaw), -0.3, 0.3), 12, dt); this.lagY = damp(this.lagY, clamp(this.pitch - this.look.pitch, -0.3, 0.3), 12, dt);
    this.eyeH = damp(this.eyeH, EYE[this.stance], this.stance === 'prone' ? 4.6 : 6.5, dt);
    this.kickV.addScaledVector(this.kickP, -210 * dt).multiplyScalar(Math.exp(-13 * dt)); this.kickP.addScaledVector(this.kickV, dt);
    this.hideStep(dt, G, snd); this.place(dt); this.pose(dt, t, G); this.torchLight(dt, t, G);
  }

  controls(dt, I, G, snd) {
    const k = I.keys, hit = c => I.pressed.has(c);
    if (hit('KeyF') && this.hasTorch && !this.hidden) { this.torchOn = !this.torchOn; snd('torch_click', { pos: this.eye, gain: 0.5 }); this.noise = Math.max(this.noise, 0.06); }
    if (this.hidden) return;
    const set = s => { if (s !== this.stance) { this.stance = s; this.kick(s === 'stand' ? -0.012 : 0.03, 0, 0.012); snd('crawl', { gain: 0.35 }); } };
    if (hit('KeyC')) set(this.stance === 'crouch' ? 'stand' : 'crouch'); if (hit('KeyX') || hit('KeyZ')) set(this.stance === 'prone' ? 'crouch' : 'prone');
    let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0), s = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0); let n = Math.hypot(f, s) || 1, push = 1; f /= n; s /= n;
    if (I.move && !(f || s)) { push = Math.min(1, I.move.k); f = I.move.y / I.move.k; s = I.move.x / I.move.k; }                       // a stick: which way, and how hard
    const want = (k.has('ShiftLeft') || k.has('ShiftRight') || !!I.move?.run) && f > 0.3; if (want && this.stance !== 'stand' && hit('ShiftLeft')) set('stand');
    this.running = want && this.stance === 'stand' && !this.winded && this.stamina > 0; let sp = this.running ? RUN : SPEED[this.stance]; if (f < 0) sp *= 0.72; if (!this.running) sp *= 0.25 + 0.75 * push; sp *= 1 - 0.045 * this.planks;
    if (this.stance === 'prone') sp *= 0.45 + 1.1 * Math.abs(Math.sin(this.phase)); // haul, slide, haul
    const sy = Math.sin(this.look.yaw), cy = Math.cos(this.look.yaw), tx = (-sy * f + cy * s) * sp, tz = (-cy * f - sy * s) * sp, acc = f || s ? 9 : 12;
    this.vel.x = damp(this.vel.x, tx, acc, dt); this.vel.z = damp(this.vel.z, tz, acc, dt); this.strafe = damp(this.strafe || 0, s, 6, dt);
    const px = this.pos.x, pz = this.pos.z, py = this.pos.y, dx = this.vel.x * dt, dz = this.vel.z * dt;
    if (G.world?.move) G.world.move(this.pos, dx, dz, this.stance === 'prone' ? 0.27 : 0.25, TALL[this.stance]); else { this.pos.x += dx; this.pos.z += dz; }
    const d = Math.hypot(this.pos.x - px, this.pos.z - pz), v = d / Math.max(dt, 1e-3); if (Math.abs(this.pos.y - py) < 0.6) this.fallY += py - this.pos.y; this.moving = damp(this.moving, clamp(v / SPEED[this.stance], 0, 1.9), 9, dt);
    this.stamina = clamp(this.stamina + (this.running && v > 2 ? -dt / 6 : dt / (this.moving > 0.3 ? 13 : 8)), 0, 1); if (this.stamina <= 0) this.winded = true; if (this.stamina > 0.35) this.winded = false;
    // one step per half cycle of the stride
    const stride = { stand: this.running ? 1.15 : 0.72, crouch: 0.6, prone: 0.52 }[this.stance], before = Math.floor(this.phase / Math.PI); this.phase += this.stance === 'prone' ? (f || s ? dt * 3.4 : 0) : d / stride * Math.PI;
    if (Math.floor(this.phase / Math.PI) !== before && v > 0.15) {
      const room = roomAt(this.pos.x, this.pos.z, this.pos.y)?.id, mat = G.world?.stepOn?.(this.pos) ?? (room === 'cellar' ? 'concrete' : room === 'bath' || room === 'kitchen' ? 'tile' : 'wood'), loud = (this.running ? 0.85 : { stand: 0.36, crouch: 0.12, prone: 0.05 }[this.stance]) * (G.world?.loud?.(mat) ?? 1) * (this.running ? 1 : 0.35 + 0.65 * push);
      if (this.stance === 'prone') snd('crawl', { gain: 0.5 }); else snd('step_' + mat, { gain: this.running ? 1 : this.stance === 'crouch' ? 0.28 : 0.6, rate: 0.94 + Math.random() * 0.12 });
      if (this.running) this.kick(0.012 + Math.random() * 0.01, (Math.random() - 0.5) * 0.008); if (mat === 'wood' && Math.random() < 0.05 && this.stance === 'stand') snd('creak', { gain: 0.35 });
      this.noise = Math.max(this.noise, loud);
    }
  }

  breathe(dt, I, snd, free) {
    const hold = free && I.keys.has('Space') && !this.gaspLock; if (!I.keys.has('Space') || this.lung > 0.4) { if (this.lung > 0.18) this.gaspLock = false; }
    if (hold && this.lung > 0) { this.breathHeld = true; this.lung = Math.max(0, this.lung - dt / LUNG); if (!this.lung) { this.breathHeld = false; this.gaspLock = true; snd('gasp', { gain: 0.9 }); this.noise = Math.max(this.noise, 0.6); this.kick(-0.03, 0, 0.01); } }
    else { if (this.breathHeld && this.lung < 0.45) snd('gasp', { gain: 0.25 }); this.breathHeld = false; this.lung = Math.min(1, this.lung + dt / 6.5); }
  }

  exposure(dt, G) {
    let l = 0; const inside = this.hidden && !this.leaving && this.hideT > 0.5;
    if (G.beams?.test && !inside && this.pos.level === 0 && this.anim?.name !== 'lift') { const s = this.samples(); for (const p of s) l += G.beams.test(p, G.world); l /= s.length; }
    this.lit = l; if (!this.frozen && this.alive && this.anim?.name !== 'wake') this.exposed = clamp(this.exposed + (l > 0.04 ? (0.35 + 0.65 * l) * dt / 2.1 : -dt * 0.32), 0, 1);
  }

  // Put the camera where the body is.
  place(dt = 0) {
    const c = this.camera, p = this.pos, T = this.clock, m = this.moving, ph = this.phase, air = this.breathHeld ? 0.12 : 1 + (1 - this.stamina) * 2.2, br = Math.sin(T * (1.5 + (1 - this.stamina) * 2.4)) * air;
    this.fallY = clamp(damp(this.fallY, 0, 11, dt), -0.5, 0.5); let x = p.x, y = p.y + this.eyeH + this.fallY, z = p.z, yaw = this.look.yaw, pitch = this.look.pitch, roll = 0;
    const amp = Math.min(1.6, m) * (this.running ? 1.5 : 1), sx = Math.cos(yaw), sz = -Math.sin(yaw);
    if (this.stance === 'prone') { const h = Math.sin(ph) * Math.min(1, m); roll += h * 0.085; yaw += h * 0.05; y += Math.abs(Math.cos(ph)) * 0.035 * Math.min(1, m); pitch += Math.cos(ph * 2) * 0.022 * Math.min(1, m); x += sx * h * 0.03; z += sz * h * 0.03; }
    else { y -= Math.abs(Math.sin(ph)) * 0.034 * amp; const s = Math.sin(ph) * 0.022 * amp; x += sx * s; z += sz * s; roll += Math.sin(ph) * 0.013 * amp; pitch += Math.cos(ph * 2) * 0.007 * amp; yaw += Math.cos(ph) * 0.009 * amp; }
    y += br * 0.0035; pitch += br * 0.0038; roll += Math.sin(T * 0.61) * 0.004 - (this.strafe || 0) * 0.012 * Math.min(1, m) - clamp(this.turn, -4, 4) * 0.011; yaw += Math.sin(T * 0.43) * 0.003;
    roll += this.hideRoll || 0;
    if (this.anim) [x, y, z, yaw, pitch, roll] = this.animate(dt, br, [x, y, z, yaw, pitch, roll]);
    c.position.set(x, y, z); c.rotation.set(pitch + this.kickP.x, yaw + this.kickP.y, roll + this.kickP.z, 'YXZ'); c.updateMatrixWorld(true); this.eye.setFromMatrixPosition(c.matrixWorld);
  }

  animate(dt, br, cur) {
    const a = this.anim, t = a.t += dt;
    if (a.name === 'wake') {
      // on the back, eyes on the ceiling; the head rolls to the window, then sit, swing the legs off, stand
      const P = Math.PI, end = [3.1, 2.75], x = track([[0, 3.98], [3.4, 3.98], [4.9, 3.5], [6.2, 3.25], [WAKE, end[0]]], t), y = track([[0, 0.86], [3.4, 0.88], [4.9, 1.27], [6.3, 1.1], [WAKE, EYE.stand]], t), z = track([[0, 1.5], [4.6, 1.5], [6.2, 2.28], [WAKE, end[1]]], t);
      const yaw = track([[0, P / 2 + 0.12], [1.3, P / 2 + 0.12], [2.7, P / 2 - 0.5], [3.6, P / 2 - 0.35], [4.9, P / 2 + 0.3], [6.4, P / 2 + 0.9], [WAKE, START.yaw]], t), pitch = track([[0, 1.18], [1.4, 1.1], [2.7, 0.32], [3.5, 0.38], [4.9, -0.12], [6.2, -0.42], [WAKE, 0]], t), roll = track([[0, 0.2], [1.3, 0.12], [2.7, -0.34], [3.5, -0.28], [4.9, 0.07], [6.2, -0.09], [WAKE, 0]], t);
      this.yaw = this.look.yaw = yaw; this.pitch = this.look.pitch = pitch;
      if (t >= WAKE) { this.anim = null; Object.assign(this.pos, { x: end[0], z: end[1], y: 0, level: 0 }); this.eyeH = EYE.stand; }
      return [x, y + br * 0.006, z, yaw, pitch, roll + Math.sin(t * 1.3) * 0.008];
    }
    // lifted: weight goes first, then the feet, then the body tips back toward the light
    const k = Math.min(1, t / LIFT), up = ease(Math.max(0, t - 0.5) / 4.2), jolt = Math.exp(-t * 2.2) * 0.04, top = (this.ground ? this.pos.y : this.pos.level === -1 ? CELLAR_Y : 0) + 2.28;
    return [a.p.x + Math.sin(t * 0.9) * 0.05 * k, mix(a.p.y, top, up) + Math.sin(t * 2.1) * 0.02 * k, a.p.z + Math.cos(t * 0.8) * 0.05 * k, a.yaw + Math.sin(t * 0.55) * 0.35 * k + up * 0.7, mix(a.pitch, 1.12, ease(t / 3.4)) + Math.sin(t * 27) * jolt, Math.sin(t * 0.7) * 0.4 * k + up * 0.35 + Math.sin(t * 31) * jolt];
  }

  // Hands: weight, sway, the swing, and pulling in when something is close in front of the lens.
  pose(dt, t, G) {
    const vm = this.vm, m = Math.min(1.5, this.moving) * (this.running ? 1.5 : 1), ph = this.phase, prone = this.stance === 'prone' ? 1 : 0, low = this.low = damp(this.low || 0, prone, 6, dt), away = this.hidden && this.hidden.kind !== 'under' || this.anim ? 1 : 0; this.stow = damp(this.stow || 0, this.hidden ? 1 : 0, 6, dt); this.away = damp(this.away ?? 0, away, 6, dt);
    let near = 9; if (G.world?.ray) { const e = this.eye, d = V(0, 0, -1).applyQuaternion(this.camera.quaternion); near = G.world.ray(e.x, e.y, e.z, d.x, d.y, d.z, 1.1, 'sight')?.t ?? 9; } this.pull = damp(this.pull, clamp((0.75 - near) / 0.5, 0, 1), 9, dt);
    const sx = -this.lagX * 0.13, sy = this.lagY * 0.1, bx = Math.sin(ph) * 0.011 * m, by = -Math.abs(Math.cos(ph)) * 0.014 * m, br = Math.sin(this.clock * 1.5) * 0.0025, back = this.pull * 0.13;
    vm.position.set(sx + bx, sy + by + br - this.away * 0.42, back); vm.rotation.set(-this.lagY * 0.25, -this.lagX * 0.35, Math.sin(ph) * 0.012 * m);
    const haul = Math.sin(ph) * low * Math.min(1, this.moving);
    // right hand and hammer
    const R = this.right, busy = this.planks > 0 && this.swingT < 0 ? 1 : 0; this.tuck = damp(this.tuck || 0, busy, 7, dt); R.visible = this.hasTools && this.away < 0.95;
    let sw = 0, push = 0; if (this.swingT >= 0) { const was = this.swingT, s = this.swingT += dt; sw = track([[0, 0], [0.11, 1.15], [IMPACT, 0.16], [IMPACT + 0.05, 0.34], [SWING, 0]], s); push = track([[0, 0], [0.11, -0.07], [IMPACT, 0.2], [IMPACT + 0.05, 0.15], [SWING, 0]], s); if (was < IMPACT && s >= IMPACT) { this.kick(-0.016, 0.006, 0.01); this.swingCb?.(); this.swingCb = null; } if (s >= SWING) this.swingT = -1; }
    const w = this.swingT >= 0 ? 1 : 0; this.work = damp(this.work || 0, w, 16, dt);
    // the hammer hangs from a tired arm: it sinks towards the edge of the picture, swings late with the body, and comes up to work
    const B = this.arm2 || (this.arm2 = { p: V(), v: V(), to: V(), rt: 0, next: 0 }), idle = 1 - this.work, hn = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 1.7 + b * 2.3) * 0.4; B.next -= dt;
    if (B.next <= 0) { const q = roll(); if (q < 0.45) B.to.set(0.1, -0.2, 0.06); else if (q < 0.8) B.to.set(0.09, -0.09, 0.03); else B.to.set(0.03, -0.03, 0); B.to.x += (roll() - 0.5) * 0.05; B.to.y += (roll() - 0.5) * 0.05; B.rt = (roll() - 0.5) * 0.5; B.next = 4 + roll() * 8; }
    if (low > 0.5) B.to.y = Math.max(B.to.y, -0.02); if (this.pull > 0.4 || w) B.next = Math.max(B.next, 0.5);
    const bt = V(B.to.x + hn(0.33, 3) * 0.016 + clamp(this.turn, -3.5, 3.5) * 0.045 + Math.sin(ph + 2.4) * 0.018 * m, B.to.y + hn(0.27, 8) * 0.016 - Math.abs(Math.cos(ph + 0.5)) * 0.022 * m, B.to.z + Math.cos(ph + 2.4) * 0.02 * m).multiplyScalar(idle);
    B.v.addScaledVector(bt.sub(B.p), 60 * dt).multiplyScalar(Math.exp(-9.5 * dt)); B.p.addScaledVector(B.v, dt); B.r = damp(B.r || 0, (B.rt + hn(0.24, 1) * 0.08) * idle, 2.5 + this.work * 14, dt);
    R.position.set(mix(0.215, 0.13, this.work) + this.tuck * 0.03 + B.p.x, -0.205 + this.work * 0.055 - this.tuck * 0.05 + low * 0.03 + haul * 0.03 + B.p.y, -0.4 - push - low * 0.02 - haul * 0.06 + B.p.z); R.rotation.set(-0.38 + sw - this.tuck * 0.35 + B.r * 0.4 - B.v.y * 0.15, 0.12 + this.work * 0.1 + B.v.x * 0.2, -0.1 + this.work * 0.12 - B.r * 0.7 - B.v.x * 0.25, 'YXZ');
    this.holdTorch(dt, t, G, m, ph, low, haul);
    const P = this.pile; P.visible = this.planks > 0 && this.away < 0.95 && this.stow < 0.95; P.children.forEach((c, i) => { c.visible = i < this.planks; }); P.position.set(0.36, -0.40 + low * 0.05 - this.stow * 0.45, -0.32 + this.pull * 0.12 + this.work * 0.1); P.rotation.set(0.1, 0.16, -0.42, 'YXZ');
    this.crawl(dt, t, G, low);
    vm.updateMatrixWorld(true);
    // how fast each hand crosses the picture, in screen widths and heights a second: render.js smears them with it
    const f = 0.5 / Math.tan(this.camera.fov * Math.PI / 360); [this.left, this.right].forEach((h, i) => { const q = V(0, 0, 0.02).applyMatrix4(h.matrix).applyMatrix4(vm.matrix), z = Math.max(0.1, -q.z), u = [q.x / z * f / this.camera.aspect, q.y / z * f], w = this._was[i], s = this.smear[i]; if (w && h.visible && this.away < 0.1 && dt > 0) s.set((u[0] - w[0]) / dt, (u[1] - w[1]) / dt).clampLength(0, 4).multiplyScalar(this.plan ? 0.4 : 1); else s.set(0, 0); this._was[i] = u; });
  }

  // The torch arm. It hangs by the hip or sits at the shoulder, mostly outside the picture, and wanders in at the edge now and then.
  // It is its own weight on a spring: late into a turn, past it when the turn stops, a beat behind the step.
  holdTorch(dt, t, G, m, ph, low, haul) {
    const L = this.left, A = this.arm, on = this.torchOn ? 1 : 0; this.torchUp = damp(this.torchUp, on, 6, dt); const crouch = this.crouched = damp(this.crouched || 0, this.stance === 'crouch' ? 1 : 0, 5, dt);
    L.visible = this.hasTorch && this.away < 0.95; A.next -= dt;
    if (on && !A.was) { A.next = 0.9 + roll() * 0.7; A.to.set(-0.38, -0.31, -0.37); A.rt.set(0, 0, 0); } A.was = !!on; // it comes up past the lens, then settles
    if (A.next <= 0) { // [chance, x, y, z]
      const r = roll(), S = low > 0.5 ? [[0.5, -0.4, -0.2, -0.36], [0.8, -0.5, -0.17, -0.3], [1, -0.34, -0.23, -0.38]] : [[0.34, -0.42, -0.47, -0.33], [0.58, -0.57, -0.05, -0.22], [0.78, -0.44, -0.335, -0.36], [0.93, -0.525, -0.1, -0.31], [1, -0.37, -0.31, -0.37]], a = [...S.find(q => r <= q[0])]; if (G.world.wild && low <= 0.5 && a[2] > -0.2) { if (a[1] < -0.55) { a[1] = -0.8; a[2] = -0.12; } else { a[1] = -0.43; a[2] = -0.27; a[3] = -0.36; } } // in the forest: the hand is seen with it, or neither is
      A.to.set(a[1] + (roll() - 0.5) * 0.06, a[2] + (roll() - 0.5) * 0.06, a[3] + (roll() - 0.5) * 0.05); A.rt.set((roll() - 0.5) * 0.3, (roll() - 0.5) * 0.24, (roll() - 0.5) * 0.5); A.rollTo = (roll() - 0.5) * 1.6; A.next = 3 + roll() * 8;
      A.grip = [0, 1, 2, 3].map(i => (roll() < 0.45 ? 1 : 0.15) * roll() * (i ? 0.1 : 0.3)); // a finger eases off the barrel, the rest keep hold
    }
    const n = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 1.73 + b * 2.1) * 0.4, T = V().copy(A.to), tu = clamp(this.turn, -3.5, 3.5), tired = 1 + (1 - this.stamina) * 2;
    T.x += tu * 0.052 + n(0.37, 1) * 0.02 + Math.sin(ph - 0.7) * 0.02 * m; T.y += -this.look.pitch * 0.1 + n(0.29, 4) * 0.018 + Math.sin(this.clock * 1.5 - 0.5) * 0.006 * tired - Math.abs(Math.cos(ph - 0.6)) * 0.026 * m + haul * -0.03; T.z += n(0.23, 7) * 0.014 + haul * 0.08 + this.pull * 0.07 + Math.cos(ph - 0.7) * 0.014 * m;
    T.y -= (1 - this.torchUp) * (0.2 - low * 0.12) + crouch * 0.01; if (low > 0.02) T.y = Math.max(T.y, mix(-1, -(this.eyeH - 0.06), low)); // knuckles stay off the floor
    if (this.work > 0.05) T.lerp(V(-0.4, -0.36, -0.37), this.work * 0.6); // steadies the board
    T.x = Math.max(T.x, -Math.max(0.16, A.room - 0.1)); // elbow in beside a wall
    const W = this.running ? 11 : 8.5, k = W * W, c = 2 * W * 0.62; A.v.addScaledVector(T.sub(A.p), k * dt).multiplyScalar(Math.exp(-c * dt)); A.p.addScaledVector(A.v, dt);
    const tr = V(A.rt.x + n(0.31, 2) * 0.05 - A.v.y * 0.22 + this.look.pitch * 0.1, A.rt.y + n(0.27, 5) * 0.05 + A.v.x * 0.24, A.rt.z + n(0.21, 9) * 0.07 - A.v.x * 0.3 + Math.sin(ph - 0.7) * 0.05 * m); A.r.lerp(tr, 1 - Math.exp(-5 * dt)); A.roll = damp(A.roll, A.rollTo, 0.8, dt);
    // the wrist is loose, but the lens goes on pointing where the eyes do
    L.position.copy(A.p); const tilt = mix(mix(0.72, 1.13, this.torchUp), 0.24, low) + A.r.x * (1 - low * 0.6), toe = Math.atan2(A.p.x, this.near) * 0.8 * this.torchUp; L.rotation.set(tilt, -0.05 + toe * 0.6 + A.r.y * 0.5, 0.12 + A.r.z, 'YXZ');
    this.torchHold.rotation.set(mix(mix(0.1, 1.2, low), 1.53 - tilt + A.r.x * 0.15, this.torchUp), A.roll, 0.05 - toe * 0.35, 'XZY');
    if (this.leftSkin) {
      const g = this.leftSkin.userData, w = this._grip || (this._grip = [0, 0, 0, 0]); for (let i = 0; i < 4; i++) w[i] = damp(w[i], (A.grip?.[i] || 0) + Math.max(0, n(0.19 + i * 0.05, i * 3)) * 0.02 - clamp(A.v.length() * 0.05, 0, 0.03), 2.2, dt); g.grip.value.fromArray(w);
      if (this.rightSkin) this.rightSkin.userData.grip.value.set(-0.17, -0.17, -0.16, -0.15).multiplyScalar(1 - 0.12 * Math.max(0, n(0.4, 3)) * (1 - this.work));
    }
  }

  // On the floor the hands belong to the floor, not to the camera. One reaches out while the other is planted and the body hauls itself past it;
  // when the crawling stops, each hand is put down somewhere it can rest, never twice the same way.
  crawl(dt, t, G, low) {
    const S = this.armShade, wl = ease((low - 0.15) / 0.75), w = wl * (1 - this.work), n = this.stow > 0.03 ? 0 : this.planks, two = n > 2, L = 1.25, H = 0.0262; FLOOR.value.set(this.pos.y, w * (1 - this.away), 0); S.visible = wl > 0.02 && this.away < 0.5;
    // boards: one stack on the shoulder; two low ones side by side when they are pushed along the floor
    this.pile.children.forEach((c, i) => { const h = c.userData.home ||= c.position.clone(), k = wl > 0.01 ? 1 - Math.exp(-9 * dt) : 1, x = mix(h.x, two ? (i & 1) * 0.173 + h.x * 0.6 : h.x, wl), y = mix(h.y, two ? (i >> 1) * H : h.y, wl); c.position.x += (x - c.position.x) * k; c.position.y += (y - c.position.y) * k; });
    if (wl < 0.01) { for (const s of this.plant) s.on = false; return; }
    const calm = G.settings?.calm ? 0.35 : 1, yaw = this.look.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx, y0 = this.pos.y, P = this.pos, go = this.moving > 0.12 && this.stance === 'prone', half = Math.floor(this.phase / Math.PI), part = this.phase / Math.PI - half;
    const ahead = this.vel.x * fx + this.vel.z * fz, fwd = clamp(ahead / 0.5, -1, 1), vm = this.vm; vm.updateMatrixWorld(true); const inv = this._inv || (this._inv = new THREE.Matrix4()), Q = this._vq || (this._vq = new THREE.Quaternion()); inv.copy(vm.matrixWorld).invert(); vm.getWorldQuaternion(Q).invert();
    const put = (s, lat, dist) => { // a spot on the floor, short of any wall
      let dx = rx * lat * s.side + fx * dist, dz = rz * lat * s.side + fz * dist; const l = Math.hypot(dx, dz) || 1, h = G.world?.ray?.(P.x, y0 + 0.09, P.z, dx / l, 0, dz / l, l + 0.16, 'solid'), k = h ? Math.max(0.12, h.t - 0.16) / l : 1; return s.to.set(P.x + dx * k, y0, P.z + dz * k);
    };
    const lay = i => { const k = roll(); if (this.hidden?.feet && !this.leaving) return [0.17 + roll() * 0.08, 0.26 + roll() * 0.1]; if (i && n) return [0.29 + roll() * 0.1, 0.16 + roll() * 0.2]; return k < 0.35 ? [0.3 + roll() * 0.12, 0.33 + roll() * 0.12] : k < 0.7 ? [0.4 + roll() * 0.12, 0.24 + roll() * 0.1] : [0.24 + roll() * 0.12, 0.12 + roll() * 0.12]; }; // in the picture, cut by its edge, or under the chin
    const back = this.hidden?.feet && !this.leaving; // pushing yourself backwards: arms out in front, elbows under you
    this.plant.forEach((s, i) => {
      const lx = (s.at.x - P.x) * rx + (s.at.z - P.z) * rz, lf = (s.at.x - P.x) * fx + (s.at.z - P.z) * fz, lat = lx * s.side, turn = wrap(yaw - s.y1), start = (dur, b, lift, r) => { s.from.copy(s.at); s.y0 = s.yaw; s.b0 = s.b; s.r0 = s.roll; s.b1 = back ? 1.15 + b * 0.2 : b; s.r1 = r * calm; s.lift = lift * (0.4 + 0.6 * calm); s.u = 0; s.dur = dur; s.y1 = yaw; };
      if (!s.on || Math.hypot(lx, lf) > 1.6) { s.on = true; s.at.copy(put(s, ...lay(i))); s.from.copy(s.at); s.u = 1; s.yaw = s.y0 = s.y1 = yaw; s.b = s.b0 = s.b1 = back ? 1.25 : 0.45 + roll() * 0.5; s.roll = s.r0 = s.r1 = (roll() - 0.5) * 0.3 * calm; s.rest = true; s.n = -1; s.off = (roll() - 0.5) * 0.36; }
      else if (go) {
        if ((half & 1) === i && s.n !== half) { s.n = half; s.rest = false; start(0, 0.5 + roll() * 0.5, 0.055 + roll() * 0.06, (roll() - 0.5) * 1.1); s.st = part; s.lat = back ? 0.2 + roll() * 0.08 : 0.2 + roll() * 0.2; s.far = (back ? 0.42 : 0.24) + 0.3 * fwd + roll() * 0.16; if (i && n) { s.lat = 0.27 + roll() * 0.09; s.far -= 0.1; s.lift *= 0.35; } s.off = (roll() - 0.5) * 0.4; }
        if (s.u < 1 && !s.rest) { put(s, s.lat, s.far); s.y1 = yaw; s.u = (half !== s.n) ? 1 : clamp((part - s.st) / Math.max(0.2, 0.92 - s.st), s.u, 1); if (s.u >= 1) { s.at.copy(s.to); } }
        else if (s.rest && s.u < 1) s.rest = false;
      } else if (s.u >= 1 && (!s.rest || lat < 0.12 || lat > 0.62 || lf < 0.04 || lf > 0.62 || Math.abs(turn) > (i && n ? 0.42 : 0.6)) || s.u < 1 && !s.rest) { // stopped, or turned too far for the wrist: put it somewhere it can stay
        const h = s.u < 1 ? s.p.y - y0 - 0.045 : 0; if (s.u < 1) s.at.set(s.p.x, y0, s.p.z); start((i && n ? 0.85 : 0.55) + roll() * 0.35, 0.35 + roll() * 0.75, (i && n ? 0.015 : 0.03) + roll() * 0.03, (roll() - 0.5) * 0.35); s.h0 = Math.max(0, h); s.rest = true; put(s, ...lay(i)); s.off = (roll() - 0.5) * 0.44;
      }
      if (s.rest && s.u < 1) { s.u = Math.min(1, s.u + dt / s.dur); if (s.u >= 1) { s.at.copy(s.to); s.h0 = 0; } }
      const e = ease(s.u), air = s.u < 1 ? Math.sin(Math.PI * Math.min(1, s.u * 1.04)) : 0, hop = s.lift * Math.max(0, air) + (s.h0 || 0) * (1 - e), side = s.side; if (s.u < 1) s.p.lerpVectors(s.from, s.to, e); else s.p.copy(s.at);
      if (back) { const o = (s.p.x - P.x) * fx + (s.p.z - P.z) * fz - 0.36; if (o > 0) for (const q of [s.p, s.at, s.from, s.to]) { q.x -= fx * o; q.z -= fz * o; } } // no further than the arm reaches: it is dragged along
      s.yaw = s.y0 + wrap(s.y1 - s.y0) * e; s.b = mix(s.b0, s.b1, e); s.roll = mix(s.r0, s.r1, e) * (s.rest ? 1 : 0.35 + 0.65 * Math.max(0, air)); s.air = Math.max(0, air) * (s.rest ? 0.4 : 1);
      s.p.y = y0 + (i ? 0.05 : 0.0445) + hop + (s.u < 1 ? 0 : Math.sin(this.clock * 1.5 + i) * 0.0006);
      if (i) { // the hand lies on the boards and shoves them on; their far end never leaves the floor
        const top = n ? (two ? Math.ceil(n / 2) : n) * H : 0; this.stack = damp(this.stack || 0, top, 9, dt); const B = this.pile, th = Math.asin(clamp(hop / (L - 0.16), 0, 0.12)), yw = s.yaw + (s.off || 0) * 0.3 + Math.sin(this.phase) * 0.02 * s.air * calm, bx = -Math.sin(yw), bz = -Math.cos(yw), d = L / 2 - 0.16;
        if (n) { const c = V(s.p.x - bx * d + -bz * 0.012, y0 + 0.0195 + Math.sin(th) * L / 2, s.p.z - bz * d + bx * 0.012), q = this._q2.setFromAxisAngle(this._up, yw).multiply(this._q1.setFromAxisAngle(this._rt, th)); B.position.lerp(c.applyMatrix4(inv), wl); B.quaternion.slerp(this._q1.copy(Q).multiply(q), wl); s.p.y += this.stack + 0.004; }
      }
      // back of the hand up, forearm lying out to the side and back; in the air the wrist lets go a little
      const z = V(side * Math.cos(s.b + i * 0.3), 0.03 - s.air * 0.12, Math.sin(s.b + i * 0.3)).normalize(), x = V(0, side, 0).addScaledVector(z, -side * z.y).normalize(), y = V().crossVectors(z, x), q = s.q.setFromRotationMatrix((this._m4 ||= new THREE.Matrix4()).makeBasis(x, y, z)).premultiply(this._q1.setFromAxisAngle(this._up, s.yaw));
      q.multiply(this._q1.setFromAxisAngle(this._fw, side * -s.roll * (0.3 + 0.7 * s.air) + (i ? 0 : 0.10 + s.air * 0.22 * calm))); // rolled over the thumb side; the heavy end of the torch dips
      const g = i ? this.right : this.left, lp = V().copy(s.p).applyMatrix4(inv); g.position.lerp(lp, w); g.quaternion.slerp(this._q2.copy(Q).multiply(q), w);
      if (!i) { const b = clamp(s.b - (s.off || 0) - s.air * 0.25, -0.1, 0.62); this._e ||= new THREE.Euler(); this.torchHold.quaternion.slerp(this._q1.setFromEuler(this._e.set(b, this.arm.roll, 0, 'XZY')), w); this.arm.p.lerp(lp, w * 0.5); this.arm.v.multiplyScalar(1 - w * 0.5); }
    });
    // shadow capsules: the tool, the fist, the forearm, for each arm
    vm.updateMatrixWorld(true); const U = S.material.uniforms, a = U.uS.value, set = (k, o, x, y, z, r) => { const v = V(x, y, z).applyMatrix4(o.matrixWorld); a[k].set(v.x, v.y, v.z, r); }, no = k => { a[k].y = a[k + 1].y = -99; };
    if (this.left.visible) { set(0, this.torchHold, 0, 0.1, -0.007, 0.022); set(1, this.torchHold, 0, -0.115, -0.007, 0.028); set(2, this.left, -0.012, 0.0, 0.0, 0.042); set(3, this.left, -0.036, -0.075, 0.42, 0.055); } else { no(0); no(2); }
    if (this.right.visible) { set(4, this.right, 0, 0.2, 0, 0.018); set(5, this.right, 0, -0.1, 0, 0.014); set(6, this.right, 0.012, 0.0, 0.0, 0.042); set(7, this.right, 0.036, -0.075, 0.42, 0.055); } else { no(4); no(6); }
    const b = this.bouncePos, lit = this.power * clamp((this.fill.intensity || 0) * 0.9, 0, 1); U.uL.value.set(b.x, b.y, b.z, 0.35 + 0.65 * lit); U.uK.value = wl * (1 - this.away); U.uH.value.set(two ? 0.17 : 0.083, (two ? Math.ceil(n / 2) : n) * H / 2, 0, n ? 1 : 0); U.uB.value.copy(this.pile.matrixWorld).invert(); FLOOR.value.z = lit * 0.05; S.position.set(P.x + fx * 0.35, y0 + 0.011, P.z + fz * 0.35); S.rotation.y = yaw; S.updateMatrixWorld(true);
  }

  torchLight(dt, t, G) {
    const S = this.spill; if (this.anim?.name === 'lift') { // the light that takes you comes from straight above
      const k = ease(this.anim.t / 2.5); this.torch.intensity = this.fill.intensity = 0; S.color.setHex(0xd6e8ff); S.position.copy(this.eye); S.position.y += 0.22; S.distance = 5; S.intensity = k * 9; return;
    } S.color.setHex(0xfff2e6); S.distance = 1.3;
    const L = this.torch, want = this.torchOn && this.hasTorch && this.alive ? 1 : 0; this.power = damp(this.power, want, want ? 26 : 40, dt);
    if (Math.random() < dt * 0.25) this.flick = 0.55; this.flick = damp(this.flick, 1, 12, dt); const k = this.power * this.flick * (1 - 0.9 * (this.interference || 0));
    L.visible = this.fill.visible = true; L.shadow.autoUpdate = k > 0.01; L.intensity = k * 44; this.glass.material.color.setRGB(26 * k, 23 * k, 18 * k); this.torchBody.userData.glow.value = k; if (k < 0.004) this.torchBody.userData.patch.value.w = 0; if (this.leftSkin) { const q = this.torchHold.localToWorld(V(0, -0.128, -0.007)); this.left.children[0].worldToLocal(q); this.leftSkin.userData.glow.value.set(q.x, q.y, q.z, k * 0.9); }
    if (k < 0.004) { L.intensity = this.fill.intensity = this.spill.intensity = 0; return; }
    const o = V().setFromMatrixPosition(this.lens.matrixWorld), e = this.eye, A = this.arm; { const c = this.camera.worldToLocal(o.clone()), lw = this.low || 0; if (lw > 0.01) { c.z = Math.min(c.z, mix(9, -0.14, lw)); c.x = clamp(c.x, -0.6, 0.3); } this._o.lerp(c, lw > 0.01 && this._o.lengthSq() ? 1 - Math.exp(-14 * dt) : 1); o.copy(this._o); this.camera.localToWorld(o); if (lw > 0.01) o.y = Math.max(o.y, this.pos.y + 0.075 * lw); } { const v = o.clone().sub(e), l = v.length(); v.divideScalar(l || 1); const h = G.world?.ray?.(e.x, e.y, e.z, v.x, v.y, v.z, l + 0.25, 'light'); A.reach = damp(A.reach, h ? clamp((h.t - 0.05) / l, 0, 1) : 1, h && h.t < l + 0.05 ? 60 : 7, dt); A.room = damp(A.room, h ? Math.max(0.1, h.t * Math.abs(A.p.x) / l) : 1, 9, dt); o.copy(e).addScaledVector(v, l * A.reach); }
    // the beam trails the wrist a little, and shakes with the step
    this.aimQ.slerp(this.camera.quaternion, 1 - Math.exp(-17 * dt)); if (this.aimQ.angleTo(this.camera.quaternion) > 0.6) this.aimQ.copy(this.camera.quaternion);
    const m = Math.min(1.5, this.moving), d = V(0.035 + Math.sin(this.phase) * 0.018 * m + Math.sin(t * 1.3) * 0.005, 0.015 + Math.cos(this.phase * 2) * 0.012 * m + Math.sin(t * 1.9) * 0.004, -1).applyQuaternion(this.aimQ).normalize();
    { const h = G.world?.ray?.(e.x, e.y, e.z, d.x, d.y, d.z, 9, 'light'); this.near = damp(this.near, clamp(h ? h.t : 6, 1.1, 6), 3, dt); d.multiplyScalar(this.near).add(e).sub(o).normalize(); }
    L.position.copy(o); this.spill.position.copy(o).addScaledVector(d, 0.12); this.spill.position.y += 0.12; this.spill.intensity = k * 0.022; L.target.position.copy(o).addScaledVector(d, 4); L.updateMatrixWorld(); L.target.updateMatrixWorld();
    const h = G.world?.ray?.(o.x, o.y, o.z, d.x, d.y, d.z, 9, 'light'), floor = this.ground?.(o.x + d.x * 3, o.z + d.z * 3, this.pos.level) ?? (this.pos.level === -1 ? CELLAR_Y : 0); let D = h ? h.t : 9, n = h ? V(h.nx, h.ny, h.nz) : V(0, 1, 0); if (d.y < 0 && (floor - o.y) / d.y < D) { D = (floor - o.y) / d.y; n = V(0, 1, 0); }
    // A reflector as wide as the lens throws its beam as if from well behind the glass: only shows when a surface is close.
    { const q = clamp((D - 0.05) / 0.65, 0, 1); L.position.addScaledVector(d, -0.19 * (1 - q * q * (3 - 2 * q))); L.position.y = Math.max(L.position.y, Math.min(o.y, this.pos.y + 0.05)); L.updateMatrixWorld(); }
    const p = o.clone().addScaledVector(d, Math.max(0.1, D - 0.1)).addScaledVector(n, 0.32); this.bouncePos.lerp(p, this.fill.intensity ? 1 - Math.exp(-16 * dt) : 1); this.fill.position.copy(this.bouncePos); this.fill.intensity = D >= 9 ? 0 : k * 1.5 / (0.6 + D * 0.4); this.fill.distance = clamp(1.6 + D * 0.55, 1.8, 3.4); { const b = this.bouncePos; this.torchBody.userData.patch.value.set(b.x, b.y, b.z, this.fill.intensity); }
  }
}
