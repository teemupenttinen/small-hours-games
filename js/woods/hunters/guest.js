// The guest: a nuuttipukki. After Christmas men in birch-bark masks, goat horns and coats turned fleece outwards went from house to house and asked for what was left. Nobody knows who is in this one.
// Rule: it moves only when it is not watched. In the dark (torch off), while the picture is broken and during a hard turn of the head it is not watched either.
// For the story:
//   appear(x, z, { yaw, level, pose, side, seat, still })
//        pose: 'stand' 'back' 'far' 'peek' (round the nearest trunk) 'tree' (a hand on it) 'sit' (chair or stump: seat = its height) 'kneel' 'low' (down on its hands) 'tilt' 'stoop' 'step'
//        'out' (arms a little out) 'reach' 'beckon' 'pen' (sits on the floor of its pen; look away and it stands with the mask against the glass)
//        Look away and it has changed a little: a head that was turned away is turned towards you. { still: true } forbids that.
//        'window' (finds the lit window of the home by itself and stands before it: x, z are not used)
//        'boards' (upright on the planks, seen as an outline with a mask)
//        Looked at for 4 s it leans in behind the trunk it stands by until one horn and a hand are left; then the hand slides away. On show it is gone then. { still: true } forbids that too.
//        In a hunt it does not come out there again: some seconds later it comes from where you are not looking.
//        From the second hunt on (`hunts`, counted here, may be set) staring does not hold it for ever: after 4 s at under 12 m the torch blinks (`snuff` = 1 for .4 s: fear.torch() must obey it) and it is a step nearer, twice a hunt at most; from arm's length it takes you.
//   hunt(pressure), leave(), despawn(), catch(), hear(pos, loud)
//   ahead(min, max)   puts it beside the path in front of the player, only where nobody can see it happen. true if it found a place.
//   intercept()       for whoever runs: bells ahead, 2.5 s, then it takes whoever runs on or past. true: it stands ahead. `runner` is true until it has you or has given up
//   sight()           { x, z, pose } for a first look at it, 12 to 14 m ahead on the path; null: not here
//   near (metres to the player), warned (it has breathed at your ear), watching (it is being looked at), onMove(guest) (seen in a new place), onWarn(guest)
import * as THREE from 'three';
import { Hunter } from './base.js';
import { fogged } from '../land.js';
import * as P from '../plan.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, lerp } = P, smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); }, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rnd = (a, b) => a + Math.random() * (b - a), diff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), pick = l => l[Math.floor(Math.random() * l.length)];
const S = { L: 1, R: -1 }, SIDES = ['L', 'R'], NS = 8, FRONT = V(0, 0, 1), BACK = V(0, 0, -1);

// ---------- what it is made of ----------
const NOISE = `
float gh(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float gn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
const AIR = { t: { value: 0 }, w: { value: 0.3 }, k: { value: 1 } };          // time, wind 0..1, how much the light of a room counts (its colours are made for a torch at night)
// How much of the light it keeps to itself, 0..1: x coat, y horns and hands, z mask (lit by the moon alone, from above and one side), w: 1 also close by, as behind a trunk; -1 only from 8 m on, where nobody makes out a coat by torchlight
const DIM = { value: new THREE.Vector4() }, SHY = { boards: [0.94, 0.8, 0.55, 0], far: [0.72, 0.5, 0.4, 0], low: [0.6, 0.3, 0.5, 0] }, FAROFF = [0.94, 0, 0, -1], SAME = [0, 0, 0, 0], FINE = ['window', 'tree', 'peek'];
const STIR = `uniform float uGt, uGw; vec3 stir(vec3 p, float k){ float a = p.x*3.1+p.z*2.3; return k*(vec3(sin(uGt*1.7+a+p.y*4.), 0., cos(uGt*1.3+a*1.3))*(.35+.65*sin(uGt*.61+p.x)) + .35*vec3(sin(uGt*6.3+a*9.), .4*sin(uGt*7.1+a*7.), cos(uGt*5.7+a*11.)))*(.25+uGw); }`;
const OCC = `#include <lights_fragment_end>
  reflectedLight.directDiffuse *= mix(.35, 1., gOcc); reflectedLight.directSpecular *= gOcc*GLOSS; reflectedLight.indirectDiffuse *= gOcc*min(uGk, ROOM); reflectedLight.indirectSpecular *= gOcc*gOcc;
  { float vd = length(vViewPosition), ex = uGk > 1.5 ? uGk : mix(.30, 1., smoothstep(1., 5.5, vd))*mix(1., 2.2, smoothstep(7., 14., vd))*mix(1., FAR, smoothstep(11., 24., vd)), hl; reflectedLight.directDiffuse *= ex; reflectedLight.directSpecular *= min(ex*ex, 1.);
hl = dot(reflectedLight.directDiffuse, vec3(.3, .6, .1))/max(dot(diffuseColor.rgb, vec3(.3, .6, .1)), .004); reflectedLight.directDiffuse /= 1.+hl*(uGk > 1.5 ? .5 : SHOULDER); hl = dot(reflectedLight.directSpecular, vec3(.3, .6, .1)); reflectedLight.directSpecular /= 1.+hl*14.; }   // near the torch pale things press together instead of burning out; far away they carry`;
const VERT = (s, extra = '') => {
  s.uniforms.uGt = AIR.t; s.uniforms.uGw = AIR.w; s.uniforms.uGk = AIR.k; s.uniforms.uGd = DIM;
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 info; attribute vec2 guv; varying vec4 vI; varying vec2 vG; varying vec3 vR; varying mat3 vGM; ${STIR}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvI = info; vG = guv; vR = position; ${extra}`)
    .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n#ifdef USE_SKINNING\nvGM = mat3(modelViewMatrix)*mat3(skinMatrix);\n#else\nvGM = mat3(modelViewMatrix);\n#endif');
};
// k: how hard near light is pressed together; far: how much more it carries at 24 m; room: how much of the flat light of the bunker it takes
const FRAG = (k, gloss = 1, far = 5, room = 13) => `#include <common>\nuniform float uGk; uniform vec4 uGd; float gDim(float k, float d){ return 1.-k*max(uGd.w, mix(smoothstep(4.5, 7.5, d), smoothstep(6., 8., d), saturate(-uGd.w))); }\n#define FAR ${far.toFixed(1)}\n#define ROOM ${room.toFixed(1)}\n#define SHOULDER ${k.toFixed(2)}\n#define GLOSS ${gloss.toFixed(2)}\nvarying vec4 vI; varying vec2 vG; varying vec3 vR; varying mat3 vGM; float gOcc = 1., gRough = .8; vec3 gBump = vec3(0.);${NOISE}`;

function woolMaterial(tex, tone = 'diffuseColor.rgb *= gDim(uGd.x, length(vViewPosition));', key = 'guest-wool') {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
  m.onBeforeCompile = s => {
    VERT(s, 'transformed += stir(position, info.y*info.y*.009);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG(.42)).replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
      vec4 wl = texture2D(map, vMapUv); { vec2 q = fwidth(vMapUv)*vec2(1024., 512.); wl.a *= 1.+.35*max(0., log2(max(max(q.x, q.y), 1.))); }   // keeps the thin ends when it is far away
      diffuseColor.a = wl.a; float rn = vI.z, big = gn(vR*vec3(5., 3., 5.)), clot = smoothstep(.55, .8, gn(vR*11.+3.));
      vec3 wc = mix(vec3(.235, .200, .145), vec3(.110, .084, .054), rn); wc = mix(wc, vec3(.070, .050, .031), clot*.7); wc *= .62+.62*big;
      float mud = saturate(vI.w*1.25-.18+.5*(big-.5)+.18*vI.y*vI.w); wc = mix(wc, vec3(.030, .023, .016)*(.7+.8*rn), mud);
      wc *= mix(.10, 1.7, smoothstep(.02, .80, wl.r))*mix(1., .62, smoothstep(.5, 1., vI.y));      // wet ends are darker
      diffuseColor.rgb = wc; gOcc = vI.x*mix(.45, 1., wl.b); ${tone}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.86, .5, smoothstep(.25, 1., vI.y)*(.4+.6*clot));')
      .replace('#include <normal_fragment_begin>', `float faceDirection = gl_FrontFacing ? 1. : -1.; vec3 normal = normalize(vNormal);   // the locks take the shape of the coat, whichever way a card is turned
      { vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition); vec2 c = dFdx(vMapUv), d = dFdy(vMapUv); vec3 T = a*d.y-b*c.y; float l = dot(T, T); if (l > 1e-20) normal = normalize(normal+T/sqrt(l)*sign(c.x*d.y-c.y*d.x)*(wl.g*2.-1.)*.75); }
      vec3 nonPerturbedNormal = normal;`).replace('#include <normal_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', OCC);
  };
  m.customProgramCacheKey = () => key; return m;
}
const SHAPE = { value: 0 };      // 1 at the window: dark, the horns a little thicker
// Everything else in one material; info.y tells what a triangle is: 0 hide under the wool, 1 skin, 2 rag, 3 rope and root, 4 horn, 5 bell, 6 straw, 7 the dark inside
function solidMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.uShape = SHAPE; VERT(s, 'if (info.y*12.75 > 5.5 && info.y*12.75 < 6.5) transformed += stir(position, guv.y*guv.y*.012); if (info.y*12.75 > 3.5 && info.y*12.75 < 4.5) transformed += normalize(normal)*.011*uShape;');
    s.vertexShader = 'uniform float uShape;\n' + s.vertexShader; s.fragmentShader = 'uniform float uShape;\n' + s.fragmentShader;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG(.42)).replace('#include <color_fragment>', `
      float mt = floor(vI.y*12.75+.5), n1 = gn(vR*38.), n2 = gn(vR*140.), n3 = gn(vR*430.); vec3 c; gOcc = vI.x;
      if (mt < .5) { c = vec3(.055, .042, .028)*(.5+n1); gRough = .95; }
      else if (mt < 1.5) { // grey cold skin, dirt worked into every fold, black nails; one hand is wrapped
        c = mix(vec3(.150, .112, .088), vec3(.085, .058, .046), n1); c = mix(c, vec3(.13, .05, .04), .35*smoothstep(.55, .8, gn(vR*60.+7.))); float grime = smoothstep(.35, .7, gn(vR*26.+2.)*.6+n2*.4); c = mix(c, vec3(.022, .016, .012), .72*grime);
        c *= mix(.4, 1.1, smoothstep(.2, .8, n3))*mix(.35, 1., smoothstep(.45, .95, gOcc)); gRough = mix(.62, .42, n1);
        c = mix(c, mix(vec3(.10, .072, .040), vec3(.014, .010, .008), smoothstep(.3, .62, n1*.5+n2*.5)), vG.x); gRough = mix(gRough, .34, vG.x);
        vec3 rg = vec3(.115, .098, .074)*(.55+.7*n1)*(.6+.8*smoothstep(.3, .7, gn(vR*vec3(700., 160., 700.)))); c = mix(c, mix(rg, vec3(.03, .02, .014), smoothstep(.5, .75, gn(vR*21.))), vG.y); gRough = mix(gRough, .93, vG.y); }
      else if (mt < 2.5) { float wv = .5+.5*sin(vR.y*2400.+n1*3.)*sin(vR.x*2300.+vR.z*2100.); c = vec3(.088, .074, .056)*(.45+.8*n1)*(.65+.5*wv); c = mix(c, vec3(.020, .015, .011), smoothstep(.40, .05, vR.y-.10+.12*n1)*.85); gRough = .92; }
      else if (mt < 3.5) { float tw = sin(vG.y*820.+vG.x*6.2832*2.); c = mix(vec3(.070, .046, .026), vec3(.022, .015, .010), smoothstep(.2, .8, n1*.6+gn(vR*9.)*.5))*(.45+.55*smoothstep(-.9, .5, tw))*(.7+.5*n3); gBump += vec3(0., tw*.35, 0.); gRough = .82; }
      else if (mt < 4.5) { float rg = gn(vec3(vG.x*5., vG.y*210., 1.)), gr = gn(vec3(vG.x*70., vG.y*9., 4.)); c = mix(vec3(.105, .078, .050), vec3(.030, .023, .017), smoothstep(.25, .75, rg*.6+gr*.5)); c *= .6+.6*n2; c = mix(c, vec3(.17, .135, .09), .35*smoothstep(.22, .36, vG.y)*gr); gBump += vec3(0., (rg-.5)*.9, 0.); gRough = mix(.62, .4, gr); }
      else if (mt < 5.5) { float rs = smoothstep(.22, .6, gn(vR*90.)*.6+n3*.4); c = mix(vec3(.20, .125, .045), vec3(.030, .018, .010), rs); gRough = mix(.38, .85, rs); }
      else if (mt < 6.5) { float r = fract(vG.x*17.3); c = mix(vec3(.30, .225, .105), vec3(.135, .095, .045), r)*(.8+.3*n2); c *= mix(.38, 1.05, smoothstep(0., .45, vG.y)); gRough = .62; }
      else { c = vec3(.006, .005, .004); gRough = .7; gOcc *= .5; }
      diffuseColor.rgb = c*(1.-.85*uShape)*gDim(mt > .5 && mt < 1.5 || mt > 3.5 && mt < 4.5 ? uGd.y : uGd.x, length(vViewPosition));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(gRough, 1., uShape);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mt > 4.5 && mt < 5.5 ? .75*(1.-smoothstep(.4, .8, gRough)) : 0.;')
      .replace('#include <normal_fragment_maps>', `{ vec3 e = vec3(n1, n2, n3)-.5; vec3 b = gBump+(mt < 1.5 && mt > .5 ? vec3(gn(vR*300.)-.5, gn(vR*300.+9.)-.5, gn(vR*300.+17.)-.5)*.9+vec3(gn(vR*90.)-.5, gn(vR*90.+9.)-.5, gn(vR*90.+17.)-.5)*.5 : e*vec3(.9, .5, .9)); normal = normalize(normal+vGM*b*.55); }`)
      .replace('#include <lights_fragment_end>', OCC);
  };
  m.customProgramCacheKey = () => 'guest-solid'; return m;
}
function maskMaterial(d, n) {
  const m = new THREE.MeshStandardMaterial({ map: d, normalMap: n, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.6, metalness: 0 });
  m.onBeforeCompile = s => {
    VERT(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG(.36, .3, 12, 55))
      .replace('#include <color_fragment>', `gOcc = mix(.3, 1., smoothstep(.1, .9, vI.x)); float dk = dot(diffuseColor.rgb, vec3(.33)); diffuseColor.rgb *= .55*mix(.45, 1., smoothstep(-.125, .02, vR.y+.03*(gn(vR*20.)-.5)))*(.55+.75*gn(vR*14.+4.))*mix(vec3(1.), vec3(.86, .74, .58), gn(vR*8.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .044, .022)*(.5+.8*gn(vR*vec3(60., 500., 60.))), vI.y);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.40, .66, smoothstep(.02, .3, dk));').replace('#include <lights_fragment_end>', `${OCC}
      #if NUM_DIR_LIGHTS > 0
      { float mo = smoothstep(-.05, .85, dot(normal, directionalLights[0].direction)), k = 1.-gDim(uGd.z, vd0); reflectedLight.directDiffuse *= mix(1., .10+.75*mo, k)*mix(1., .45, k); reflectedLight.directSpecular *= 1.-k; reflectedLight.directDiffuse *= saturate(2.-uGd.z); }
      #endif`.replace('vd0', 'length(vViewPosition)'));
  };
  m.customProgramCacheKey = () => 'guest-mask'; return m;
}
// a wet eye far back in a hole: hardly more than one point of light, and a trace of the torch thrown back
function eyeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.07, metalness: 0, envMapIntensity: 0.5 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vE;${NOISE}`).replace('#include <color_fragment>', `vec3 e = normalize(vE); float pr = length(e.xy), iris = smoothstep(.56, .50, pr), pup = smoothstep(.36, .30, pr); vec3 c = mix(vec3(.080, .058, .045), vec3(.05, .012, .008), smoothstep(.5, .8, gn(e*vec3(4., 9., 4.))));
      c = mix(c, vec3(.030, .020, .009)*(.5+gn(vec3(atan(e.y, e.x)*9., pr*6., 0.))), iris); c = mix(c, vec3(.0015), pup); diffuseColor.rgb = c;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_SPOT_LIGHTS > 0
      { IncidentLight tl; getSpotLightInfo(spotLights[0], -vViewPosition, tl); float back = pow(saturate(dot(normalize(vViewPosition), tl.direction)), 60.); reflectedLight.directDiffuse += tl.color*back*pup*vec3(.030, .017, .007)*(1.+min(dot(vViewPosition, vViewPosition)*.22, 60.)); }
      #endif`);
  };
  m.customProgramCacheKey = () => 'guest-eye'; return m;
}

// ---------- body ----------
// x outwards, y, z forwards from the shoulder; e: elbow out; hw: how much the hand keeps its own heading f (fingers), n (palm); ww: how much it goes to a point in the world (this.grip)
const arm = (x = 0.09, y = -0.80, z = 0.03, o = {}) => ({ x, y, z, e: 0.25, curl: 0.35, hw: 0, f: [0, -1, 0], n: [-1, 0, 0], ww: 0, ...o });
const REST = () => ({ drop: 0.03, sx: 0, sz: 0, lean: 0.11, bend: 0.24, twist: 0, side: 0, hyaw: 0, roll: 0, pitch: 0, yaw: 0, look: 1, kneel: 0, ky: 0.34, kz: -0.36, fL: [0.13, 0.05, 0.2], fR: [-0.12, -0.06, -0.22], L: arm(), R: arm() });
const chase = (c, w, k) => { for (const i in w) { const v = w[i]; if (typeof v === 'number') c[i] += (v - c[i]) * k; else chase(c[i], v, k); } };
const E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), QA = (a, r) => new THREE.Quaternion().setFromAxisAngle(a, r);

export function readParts({ meta, buf }, kinds, head) {
  const geo = {};
    for (const k of kinds) {
      const [at, n, ix, m] = meta[k], g = geo[k] = new THREE.BufferGeometry(); let o = at;
      const take = (T, c) => { const a = new T(buf, o, n * c); o += a.byteLength; o += -(o - at) & 3; return a; }, u = take(Uint16Array, 3), nr = take(Int8Array, 4), uv = take(Uint16Array, 2), info = take(Uint8Array, 4), si = take(Uint8Array, 4), sw = take(Uint8Array, 4), pos = new Float32Array(n * 3), tx = new Float32Array(n * 2);
      for (let i = 0; i < n * 3; i++) pos[i] = u[i] / 65535 * 3 - 1.5 + (i % 3 === 1 ? 1.3 : 0); for (let i = 0; i < n * 2; i++) tx[i] = uv[i] / 8191;
      if (k === 'mask') { const h = head; for (let i = 0; i < n; i++) { pos[i * 3] -= h.x; pos[i * 3 + 1] -= h.y; pos[i * 3 + 2] -= h.z; } }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true)); g.setAttribute('info', new THREE.BufferAttribute(info, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(tx, 2)); g.setAttribute('guv', g.attributes.uv);
      if (k !== 'mask') { g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); }
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, ix, m), 1)); g.boundingSphere = new THREE.Sphere(V(0, 1, 0), 2.4);
    }
  return geo;
}
// The solver knows nothing of the guest's looks: build() makes the meshes, walk() says how it goes. double.js uses it with another body.
export class Body {
  constructor(o) {
    const { meta } = o;
    this.group = new THREE.Group(); this.b = {}; this.rest = {}; this.q = {}; this.at = {}; this.par = {}; const list = [];
    for (const [n, par, p] of meta.bones) { const b = new THREE.Bone(); b.name = n; this.rest[n] = V(...p); this.b[n] = b; this.par[n] = par; this.q[n] = new THREE.Quaternion(); this.at[n] = V(...p); b.position.copy(this.rest[n]); if (par) { b.position.sub(this.rest[par]); this.b[par].add(b); } list.push(b); }
    this.names = list.map(b => b.name); this.eyes = []; this.build(o, list);
    // lengths and frames
    const R = this.rest, seg = (a, b) => { const v = R[b].clone().sub(R[a]); v.L = v.length(); v.D = v.clone().normalize(); return v; };
    this.len = {}; for (const s of SIDES) this.len[s] = { th: seg('thigh' + s, 'shin' + s), sh: seg('shin' + s, 'foot' + s), ua: seg('uarm' + s, 'farm' + s), fa: seg('farm' + s, 'hand' + s) };
    this.hand = {}; for (const s of SIDES) { const [a, , d] = meta.hand.map(v => V(v[0] * S[s], v[1], v[2])), n = d.clone().negate(); this.hand[s] = { a, n, bend: V().crossVectors(a, n).normalize(), base: new THREE.Matrix4().makeBasis(a, V().crossVectors(n, a), n).transpose() }; }
    this.x = this.y = this.z = this.yaw = 0; this.vel = V(); this.speed = 0; this.t = 0; this.cur = REST(); this.want = REST(); this.look = V(); this.lookOn = false; const gr = () => ({ p: V(), f: V(0, 1, 0), n: V(0, 0, 1) }); this.grip = { L: gr(), R: gr() };
    const ft = () => ({ p: V(), from: V(), to: V(), t: -1, dur: 0.5, yaw: 0, yaw0: 0, lift: 0, roll: 0, roll0: 0 }); this.foot = { L: ft(), R: ft() };
    this.gait = 0; this.going = false; this.hy = 0; this.hp = 0; this.bob = 0; this.bobV = 0; this.swing = 0; this.face = V(0, 1.72, 0.1); this.onStep = null; this.wind = 0.3; this.breath = 0; this.old = V();
    const count = re => this.names.filter(n => re.test(n)).length, NC = count(/^sk\d+a$/); this.ch = Array.from({ length: NC }, (_, k) => { const a = k * 2 * Math.PI / NC, d = V(Math.sin(a), 0, Math.cos(a)); return { a, d, ax: V(d.z, 0, -d.x), o: 0, ov: 0, s: 0, sv: 0, o2: 0, ov2: 0 }; }); this.bells = Array.from({ length: count(/^bell/) }, (_, k) => ({ x: 0, vx: 0, z: 0, vz: 0, w: 9 + k * 0.7 }));
  }
  build({ meta, buf, wool, maskD, maskN }, list) {
    const geo = readParts({ meta, buf }, ['solid', 'fur', 'mask'], this.rest.head);
    const mk = (k, mat) => { const s = new THREE.SkinnedMesh(geo[k], fogged(mat)); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; this.group.add(s); return s; };
    this.solid = mk('solid', solidMaterial()); this.solid.add(this.b.hips); this.solid.updateMatrixWorld(true); const sk = new THREE.Skeleton(list); this.solid.bind(sk); this.fur = mk('fur', woolMaterial(wool)); this.fur.bind(sk, this.solid.bindMatrix);
    const mask = this.mask = new THREE.Mesh(geo.mask, fogged(maskMaterial(maskD, maskN))); mask.castShadow = mask.receiveShadow = true; mask.frustumCulled = false; this.b.head.add(mask);
    const eg = new THREE.SphereGeometry(0.0145, 20, 14), em = fogged(eyeMaterial()); this.eyes = meta.eyes.map(e => { const m = new THREE.Mesh(eg, em); m.position.set(...e).sub(this.rest.head); m.receiveShadow = true; m.frustumCulled = false; this.b.head.add(m); return m; });
  }
  // stride (half a cycle, metres), part of the cycle a foot is down, how high it is lifted, how hard it lands. The right leg drags a little.
  walk(v) { return { L: 0.17 + 0.235 * Math.min(v, 2.8), duty: lerp(0.70, 0.5, clamp((v - 0.3) / 2.2)), lift: s => (s === 'R' ? 0.055 : 0.085) + 0.03 * v, land: s => 0.16 + v * (s === 'R' ? 0.13 : 0.08) }; }
  groundAt() { return 0; }
  // left is +x in the rest pose, which faces +z; world = root + rotY(yaw)
  out(x, y, z, o = V()) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return o.set(this.x + x * c + z * s, this.y + y, this.z - x * s + z * c); }
  into(p, o = V()) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = p.x - this.x, z = p.z - this.z; return o.set(x * c - z * s, p.y - this.y, x * s + z * c); }
  dirIn(d) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return V(d.x * c - d.z * s, d.y, d.x * s + d.z * c); }
  ideal(s, o) { const f = this.going ? null : this.cur['f' + s]; this.out(f ? f[0] : S[s] * 0.105, 0, f ? f[1] : 0, o); o.y = this.groundAt(o.x, o.z); return o; }
  // the whole pose at once: nobody was looking
  snap(want) {
    if (want) this.want = want; this.cur = structuredClone(this.want); this.vel.set(0, 0, 0); this.old.set(0, 0, 0); this.speed = 0; this.going = false; this.bob = this.bobV = this.swing = 0;
    for (const s of SIDES) { const F = this.foot[s]; this.ideal(s, F.p); F.t = -1; F.lift = F.roll = 0; F.yaw = this.yaw + this.cur['f' + s][2]; } this.aim(1); this._hy = undefined; this.solve(0); for (const c of this.ch) { c.o = c.s = c.o2 = 0; c.ov = c.sv = c.ov2 = 0; } for (let i = 0; i < 24; i++) this.cloth(1 / 40); this.solve(0);
  }
  // One clock for both feet, half a stride apart. A planted foot keeps its place; the body goes over it.
  steps(dt) {
    const v = Math.hypot(this.vel.x, this.vel.z), moving = v > 0.06, W = this.walk(v), { L, duty } = W, fx = moving ? this.vel.x / v : Math.sin(this.yaw), fz = moving ? this.vel.z / v : Math.cos(this.yaw), T = this._t ||= V();
    if (moving && !this.going) { this.going = true; const back = s => { this.ideal(s, T); return (this.foot[s].p.x - T.x) * fx + (this.foot[s].p.z - T.z) * fz; }; this.gait = back('L') < back('R') ? duty : duty + 0.5; } this.going = moving;
    if (moving) this.gait = (this.gait + dt * v / (2 * L)) % 1;
    for (const s of SIDES) {
      const F = this.foot[s], O = this.foot[s === 'L' ? 'R' : 'L'], ph = (this.gait + (s === 'L' ? 0 : 0.5)) % 1; this.ideal(s, T); const toe = moving ? this.yaw + S[s] * 0.13 : this.yaw + this.cur['f' + s][2];
      if (F.t < 0) { const e = Math.hypot(F.p.x - T.x, F.p.z - T.z), tw = Math.abs(diff(toe, F.yaw)); if (moving ? (ph >= duty && ph < duty + 0.25 && (O.t < 0 || v > 2)) || e > L * 1.35 + 0.05 : (e > 0.10 || tw > 0.35) && O.t < 0) { F.t = 0; F.from.copy(F.p); F.yaw0 = F.yaw; F.roll0 = F.roll; F.dur = moving ? clamp((1 - (ph >= duty ? ph : duty)) * 2 * L / v, 0.2, 0.9) : 0.55; } }
      if (F.t >= 0) {
        F.t += dt / F.dur; const q = clamp(F.t), k = lerp(q, smooth(q), 0.8), rem = Math.max(0, 1 - F.t) * F.dur; F.to.copy(T).addScaledVector(this.vel, rem); if (moving) { F.to.x += fx * L * duty; F.to.z += fz * L * duty; } F.to.y = this.groundAt(F.to.x, F.to.z);
        F.p.lerpVectors(F.from, F.to, k); F.lift = Math.sin(Math.PI * q ** 0.85) * (moving ? W.lift(s) : 0.05); F.yaw = F.yaw0 + diff(toe, F.yaw0) * smooth(q); F.roll = lerp(F.roll0, 0, smooth(q * 1.7)) - 0.30 * Math.sin(Math.PI * clamp(q * 1.5 - 0.5)) * clamp(v);
        if (F.t >= 1) { F.t = -1; F.lift = F.roll = 0; F.p.copy(F.to); F.yaw = toe; this.bobV -= W.land(s); this.onStep?.(F.p, v); }
      } else { const z = (this.x - F.p.x) * fx + (this.z - F.p.z) * fz; F.roll = moving ? clamp((z - 0.10) * 1.5, 0, 0.75) : damp(F.roll, 0, 9, dt); }      // the heel comes up as the body passes over it
    }
    this.speed = damp(this.speed, v, 7, dt);
  }
  aim(k) { // the head turns towards `look`, within what a neck allows
    const c = this.cur; let y = 0, p = 0; if (this.lookOn) { const t = this.into(this.look), h = this.at.head; y = Math.atan2(t.x - h.x, t.z - h.z); p = Math.atan2(h.y + 0.05 - t.y, Math.hypot(t.x - h.x, t.z - h.z)); if (Math.abs(y) > 2.4) { y = 0; p = 0.1; } }
    this.hy += (clamp(y, -1.35, 1.35) * c.look - this.hy) * k; this.hp += (clamp(p, -0.7, 0.75) * c.look - this.hp) * k;
  }
  ik(hip, tgt, a, b, pole, rest, q1, q2, mid, end) {
    const d = V().subVectors(tgt, hip); let L = d.length() || 1e-6; d.divideScalar(L); L = clamp(L, Math.abs(a.L - b.L) + 0.02, (a.L + b.L) * 0.998); const c = clamp((a.L * a.L + L * L - b.L * b.L) / (2 * a.L * L), -1, 1), h = a.L * Math.sqrt(1 - c * c), p = pole.clone().addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize();
    mid.copy(hip).addScaledVector(d, a.L * c).addScaledVector(p, h); end.copy(hip).addScaledVector(d, L); this.turn(a.D, V().subVectors(mid, hip).normalize(), p, rest, q1); this.turn(b.D, V().subVectors(end, mid).normalize(), p, rest, q2);
  }
  turn(d0, d1, pole, rest, out) { const B = (y, z, m) => { const X = V().crossVectors(y, z); if (X.lengthSq() < 1e-8) X.set(1, 0, 0); X.normalize(); return m.makeBasis(X, y, V().crossVectors(X, y)); }; return out.setFromRotationMatrix(B(d1, pole, this._m1 ||= new THREE.Matrix4()).multiply(B(d0, rest, this._m2 ||= new THREE.Matrix4()).transpose())); }
  put(n, q) { const p = this.par[n]; this.q[n].copy(q); if (p) this.at[n].copy(this.rest[n]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); }
  // everything in the body's own space, upright, facing +z; then handed to the bones
  solve(dt) {
    const c = this.cur, A = this.at, Q = this.q, R = this.rest, F = this.foot, v = this.speed, w = clamp(v / 0.5), run = clamp((v - 1) / 1.8), g2 = this.gait * Math.PI * 2, fb = {}; for (const s of SIDES) { fb[s] = this.into(F[s].p); fb[s].y += F[s].lift; }
    const br = Math.sin(this.breath), stance = w * Math.sin(g2 + 0.6);
    // pelvis: over the loaded foot, falling into each step
    const low = Math.min(fb.L.y, fb.R.y), mean = (fb.L.y + fb.R.y) / 2, H = A.hips; H.set(c.sx * (1 - w) + (fb.L.x + fb.R.x) * 0.5 * (1 - w) * (1 - c.kneel) + stance * 0.045, 0, c.sz + run * 0.02);
    let hy = lerp(R.hips.y - c.drop - w * 0.045 - run * 0.05 + lerp(low, mean, 0.5), low + c.ky, c.kneel) + this.bob;
    const hipQ = E(c.lean * 0.35 + run * 0.10, c.hyaw + w * 0.10 * Math.sin(g2 + 1.2), -stance * 0.05 + (1 - w) * c.sx * 0.6); this.put('hips', hipQ);
    for (const s of SIDES) if (c.kneel < 0.5) { const j = R['thigh' + s].clone().sub(R.hips).applyQuaternion(hipQ), an = fb[s], L = (this.len[s].th.L + this.len[s].sh.L) * 0.994, hx = H.x + j.x - an.x, hz = H.z + j.z - an.z + 0.03; hy = Math.min(hy, an.y + 0.085 + Math.sin(clamp(F[s].roll, 0, 1)) * 0.15 + Math.sqrt(Math.max(0.05, L * L - hx * hx - hz * hz)) - j.y); }
    H.y = this._hy === undefined || !dt ? hy : damp(this._hy, hy, 16, dt); this._hy = H.y;
    const lean = c.lean + w * 0.07 + run * 0.16, tw = c.twist - w * 0.13 * Math.sin(g2 + 1.2), sd = c.side + stance * 0.04;
    this.put('spine', E(lean * 0.7 + c.bend * 0.3, tw * 0.5 + c.hyaw * 0.5, sd * 0.5)); this.put('chest', E(lean + c.bend + br * 0.012, tw, sd)); const hYaw = this.hy + c.yaw, hPit = this.hp + c.pitch;
    this.put('neck', E((lean + c.bend) * 0.75 + hPit * 0.35, tw + (hYaw - tw) * 0.4, sd * 0.6 + c.roll * 0.4)); this.put('head', E(hPit + 0.05 + br * 0.006 + this.bob * 0.4, hYaw, c.roll + sd * 0.15)); this.face.set(0, 0.03, 0.13).applyQuaternion(Q.head).add(A.head);
    // legs
    for (const s of SIDES) {
      const f = F[s], L = this.len[s], fy = f.yaw - this.yaw, flat = E(0, fy, 0).premultiply(this.slope(f)), qf = flat.clone().multiply(E(clamp(f.roll, -0.5, 1), 0, 0)); this.put('thigh' + s, Q.hips); const hip = A['thigh' + s], ank = fb[s].clone();
      if (f.roll > 0) { const toe = V(0, 0, 0.13); ank.add(toe.clone().applyQuaternion(flat)).add(V(0, 0.085, -0.03).sub(toe).applyQuaternion(qf)); } else ank.add(V(0, 0.085, -0.03).applyQuaternion(qf));
      if (c.kneel > 0) { const gy = this.groundAt(this.x, this.z) - this.y; ank.lerp(V(hip.x + S[s] * 0.02, gy + 0.075, H.z + c.kz), c.kneel); qf.slerp(E(1.35, S[s] * -0.12, 0), c.kneel); }
      this.ik(hip, ank, L.th, L.sh, V(Math.sin(fy) + S[s] * (0.12 + c.kneel * 0.25), 0.15 - 0.6 * c.kneel, Math.cos(fy)), FRONT, Q['thigh' + s], Q['shin' + s], A['shin' + s], A['foot' + s]); Q['foot' + s].copy(qf);
    }
    // arms: heavy, a little late
    this.swing = damp(this.swing, w * (0.09 + 0.05 * v), 5, dt); const body = E(0, tw * 0.8, sd * 0.4);
    for (const s of SIDES) {
      const a = c[s], L = this.len[s], k = S[s], sh = A['uarm' + s]; this.put('uarm' + s, Q.chest); const bq = E(lean * 0.45, 0, 0).premultiply(body), T = V(k * a.x, a.y, a.z + k * this.swing * Math.sin(g2 + 1.0)).applyQuaternion(bq).add(sh); T.y += br * 0.002;
      const G = this.grip[s], gf = this.dirIn(G.f), gn = this.dirIn(G.n); if (a.ww > 0) T.lerp(this.into(G.p).addScaledVector(gf, -0.13).addScaledVector(gn, -0.022), a.ww);
      this.ik(sh, T, L.ua, L.fa, V(k * a.e, -0.25 - 0.7 * a.ww, -1 + 0.5 * a.ww), BACK, Q['uarm' + s], Q['farm' + s], A['farm' + s], A['hand' + s]);
      const hq = Q['hand' + s].copy(Q['farm' + s]), h = this.hand[s], m = Math.max(a.hw, a.ww);
      if (m > 0) { const f = V(a.f[0] * k, a.f[1], a.f[2]).applyQuaternion(bq).lerp(gf, a.ww).normalize(), n = V(a.n[0] * k, a.n[1], a.n[2]).applyQuaternion(bq).lerp(gn, a.ww); n.addScaledVector(f, -n.dot(f)).normalize(); hq.slerp(new THREE.Quaternion().setFromRotationMatrix((this._m3 ||= new THREE.Matrix4()).makeBasis(f, V().crossVectors(n, f), n).multiply(h.base)), m); }
      for (let i = 0; i < 5; i++) { const u = a.curl * (i === 4 ? 0.5 : 0.85 + 0.12 * i) - 0.18 + 0.05 * Math.sin(i * 2.3 + k), n1 = `f${i}a${s}`, n2 = `f${i}b${s}`; Q[n1].copy(hq); if (i < 4) Q[n1].multiply(QA(h.n, k * (1.5 - i) * 0.07 * (1 - a.curl))); Q[n1].multiply(QA(h.bend, u)); Q[n2].copy(Q[n1]).multiply(QA(h.bend, u * 1.25)); }
    }
    // coat and bells
    this.ch.forEach((C, i) => { Q[`sk${i}a`].setFromAxisAngle(C.ax, -C.o).multiply(QA(C.d, C.s)); Q[`sk${i}b`].setFromAxisAngle(C.ax, -C.o2).multiply(QA(C.d, C.s * 1.3)); });
    this.bells.forEach((b, i) => Q['bell' + i].copy(E(b.z, 0, b.x)));
    // to the bones
    const inv = new THREE.Quaternion(); for (const n of this.names) { const p = this.par[n], b = this.b[n]; if (p) b.quaternion.copy(inv.copy(Q[p]).invert().multiply(Q[n])); else { b.quaternion.copy(Q[n]); b.position.copy(A[n]); } }
    this.group.position.set(this.x, this.y, this.z); this.group.rotation.y = this.yaw;
    if (this.lookOn) { const hq = Q.head.clone().invert(), t = this.into(this.look); for (const m of this.eyes) { const d = t.clone().sub(m.position.clone().applyQuaternion(Q.head).add(A.head)).applyQuaternion(hq); m.rotation.set(clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.5, 0.5), clamp(Math.atan2(d.x, d.z), -0.6, 0.6), 0); } }
  }
  slope(F) {
    const o = 0.11, px = Math.sin(F.yaw), pz = Math.cos(F.yaw), g = (x, z) => this.groundAt(F.p.x + x, F.p.z + z), k = 1 - clamp(F.lift * 9), dz = clamp((g(px * o, pz * o) - g(-px * o, -pz * o)) / (2 * o), -0.6, 0.6) * k, dx = clamp((g(pz * o, -px * o) - g(-pz * o, px * o)) / (2 * o), -0.6, 0.6) * k, y = F.yaw - this.yaw;
    return QA(V(Math.cos(y), 0, -Math.sin(y)), -Math.atan(dz)).multiply(QA(V(Math.sin(y), 0, Math.cos(y)), Math.atan(dx)));
  }
  // The coat: eight hanging pieces, pushed out by the legs, held off the ground, moved by wind and by being carried about.
  cloth(dt) {
    if (dt <= 0) return; const A = this.at, H = A.hips, wd = this.wind, t = this.t, gy = this.groundAt(this.x, this.z) - this.y, vb = this.dirIn(this.vel), dv = V().subVectors(vb, this.old).clampLength(0, 0.6); this.old.copy(vb);
    const side = (C, p) => { const x = p.x - H.x, z = p.z - H.z, r = Math.hypot(x, z); return r < 0.02 ? 0 : clamp((C.d.x * x + C.d.z * z) / r * 2.2 - 1.05) * clamp(r * 6 - 0.4); }, push = (C, top, p, r) => Math.atan2(C.d.x * (p.x - top.x) + C.d.z * (p.z - top.z) + r, Math.max(0.02, top.y - p.y));
    for (const C of this.ch) {
      const top = C.d.clone().multiplyScalar(0.17).add(H); top.y -= 0.05; let oa = 0.02, ob = -0.02;
      for (const s of SIDES) { const k = A['shin' + s], f = A['foot' + s], ka = side(C, k), kf = side(C, f); if (ka > 0) oa = Math.max(oa, push(C, top, k, 0.115) * ka); if (kf > 0) ob = Math.max(ob, push(C, top, V().lerpVectors(k, f, 0.5), 0.10) * kf); }
      const g = wd * (0.05 * Math.sin(t * 1.3 + C.a * 2) + 0.035 * Math.sin(t * 2.9 + C.a * 5) + 0.03), drag = -(vb.x * C.d.x + vb.z * C.d.z) * 0.10; oa += g + drag; ob += g * 1.6 + drag * 1.7 + 0.35 * (C.o - oa);
      const room = top.y - 0.33 * Math.cos(C.o) - gy - 0.03; if (room < 0.36) ob = Math.max(ob, Math.acos(clamp(room / 0.36, -0.1, 1)));       // it pools on the ground when he is down
      const kick = -(dv.x * C.d.x + dv.z * C.d.z) * 1.2; C.ov += (oa - C.o) * 95 * dt - C.ov * 13 * dt + kick; C.o += C.ov * dt; C.ov2 += (ob - C.o2) * 60 * dt - C.ov2 * 8 * dt + kick * 1.6; C.o2 += C.ov2 * dt;
      if (C.o < oa - 0.06) { C.o = oa - 0.06; C.ov = Math.max(0, C.ov); } if (C.o2 < ob - 0.10) { C.o2 = ob - 0.10; C.ov2 = Math.max(0, C.ov2); }
      C.sv += (wd * 0.05 * Math.sin(t * 1.1 + C.a) - C.s) * 40 * dt - C.sv * 5 * dt; C.s += C.sv * dt;
    }
    const n = Math.min(this.speed, 2) * 1.6; for (const b of this.bells) for (const [k, u, d] of [['x', 'vx', dv.x * 5], ['z', 'vz', -dv.z * 5]]) { b[u] = clamp(b[u] - b.w * b.w * b[k] * dt - b[u] * 2.1 * dt + d + (Math.random() - 0.5) * n, -7, 7); b[k] = clamp(b[k] + b[u] * dt, -0.8, 0.8); }
  }
  // pace: how fast the pose follows. held: watched, so only cloth, straw, bells and breath go on.
  update(dt, pace, held) {
    this.t += dt; this.breath += dt * (held ? 1.35 : 1.7);
    if (!held) { chase(this.cur, this.want, 1 - Math.exp(-pace * dt)); this.steps(dt); this.bobV += (-this.bob * 150 - this.bobV * 15) * dt; this.bob += this.bobV * dt; this.aim(1 - Math.exp(-4 * dt)); } else this.speed = 0;
    this.solve(dt); this.cloth(dt);
  }
}

// ---------- postures ----------
// k: which side (+1 its left), n 0..1: how close you are
const down = { curl: 0.1, hw: 0.8, f: [0.1, -0.5, 1], n: [0, -1, -0.4], e: 0.8 }, lap = { curl: 0.35, hw: 0.8, f: [-0.2, -0.4, 1], n: [0, -1, -0.35], e: 0.5 }, open = { hw: 0.5, f: [0.35, -0.8, 0.5], n: [-0.5, 0.1, 0.8], e: 0.7 };
const POSES = {
  stand: () => ({}), back: () => ({ look: 0, pitch: 0.22, bend: 0.22 }),
  window: () => ({ drop: 0, lean: 0.0, bend: 0.04, pitch: 0.02, look: 0, fL: [0.09, 0, 0.1], fR: [-0.09, 0, -0.1], L: arm(0.02, -0.80, 0.02), R: arm(0.02, -0.80, 0.02) }),
  far: k => ({ look: 0.6, roll: 0.42 * k, side: 0.05 * k, bend: 0.02, lean: 0.02, drop: 0, L: arm(0.12, -0.80, 0.01), R: arm(0.12, -0.80, 0.01), fL: [0.09, 0, 0.05], fR: [-0.09, 0, -0.05] }),       // too straight, feet together, the head on one side
  boards: k => ({ look: 0.5, roll: 0.30 * k, side: 0.02 * k, bend: 0, lean: 0, drop: 0, pitch: 0.02, fL: [0.15, 0.02, 0.12], fR: [-0.15, -0.02, -0.12], L: arm(0.27, -0.78, 0.02, { curl: 0.18, e: 0.75 }), R: arm(0.27, -0.78, 0.02, { curl: 0.18, e: 0.75 }) }),      // a tall person: both feet on the planks, daylight between arms and coat
  tilt: k => ({ roll: 0.5 * k, pitch: -0.05, sx: 0.05 * k, side: -0.05 * k }),
  stoop: () => ({ lean: 0.34, bend: 0.36, drop: 0.09, pitch: -0.08, L: arm(0.10, -0.79, 0.10), R: arm(0.10, -0.79, 0.08) }),
  step: k => ({ sz: 0.05, drop: 0.07, lean: 0.2, bend: 0.2, roll: 0.12 * k, fL: [0.10, k > 0 ? 0.30 : -0.26, 0.1], fR: [-0.10, k > 0 ? -0.26 : 0.30, -0.1], L: arm(0.12, -0.76, k > 0 ? -0.08 : 0.2), R: arm(0.12, -0.76, k > 0 ? 0.2 : -0.08) }),
  out: (k, n = 0.4) => ({ lean: 0.16 + 0.12 * n, bend: 0.2, drop: 0.05 + 0.06 * n, roll: 0.14 * k, L: arm(0.20 + 0.30 * n, -0.72 + 0.12 * n, 0.12 + 0.18 * n, { curl: 0.12, ...open }), R: arm(0.24 + 0.30 * n, -0.70 + 0.16 * n, 0.10 + 0.2 * n, { curl: 0.16, ...open }) }),
  low: k => ({ lean: 0.95, bend: 0.45, drop: 0.46, sz: -0.14, pitch: -0.12, roll: 0.22 * k, fL: [0.2, 0.12, 0.5], fR: [-0.2, -0.16, -0.5], L: arm(0.10, -0.62, 0.05, down), R: arm(0.05, -0.62, 0.18, down) }),
  reach: (k, n = 0.8) => ({ lean: 0.30, bend: 0.28, drop: 0.12, sz: 0.04, roll: 0.24 * k, fL: [0.13, 0.20, 0.1], fR: [-0.12, -0.22, -0.2], [k > 0 ? 'L' : 'R']: arm(0.03, -0.30 + 0.12 * n, 0.52 + 0.1 * n, { curl: 0.16, hw: 0.9, f: [-0.1, 0.10, 1], n: [-0.5, -0.8, 0.1], e: 0.5 }), [k > 0 ? 'R' : 'L']: arm(0.22, -0.66, 0.24, { curl: 0.22, hw: 0.5, f: [0.1, -0.6, 0.8], n: [-0.6, -0.5, 0.2], e: 0.6 }) }),
  beckon: () => ({ roll: 0.1, R: arm(0.10, -0.30, 0.40, { curl: 0.5, hw: 1, f: [0.1, 0.55, 0.8], n: [0, 0.8, -0.6], e: 0.6 }) }),
  tree: k => ({ sx: 0.05 * k, side: -0.07 * k, roll: -0.16 * k, drop: 0.05, [k > 0 ? 'L' : 'R']: arm(0.3, -0.2, 0.2, { ww: 1, curl: 0.14, e: 0.3 }) }),
  peek: k => ({ sx: 0.10 * k, side: -0.20 * k, roll: -0.30 * k, lean: 0.12, drop: 0.08, [k > 0 ? 'R' : 'L']: arm(0.1, -0.1, 0.35, { ww: 1, curl: 0.2, e: 0.5 }) }),
  kneel: () => ({ kneel: 1, ky: 0.56, kz: -0.42, lean: 0.12, bend: 0.26, pitch: 0.05, L: arm(0.05, -0.76, 0.14, { curl: 0.3 }), R: arm(0.05, -0.76, 0.14, { curl: 0.3 }) }),
  floor: () => ({ kneel: 1, ky: 0.30, kz: -0.12, lean: 0.16, bend: 0.42, pitch: 0.30, look: 0.35, L: arm(-0.02, -0.60, 0.36, lap), R: arm(-0.02, -0.60, 0.36, lap) }),
  sit: (k, n, seat = 0.46) => ({ drop: 1.02 - seat - 0.13, sz: -0.02, lean: 0.10, bend: 0.30, fL: [0.17, 0.44, 0.15], fR: [-0.16, 0.38, -0.2], pitch: 0.05, L: arm(-0.03, -0.60, 0.42, lap), R: arm(-0.03, -0.60, 0.40, lap) }),
  glass: k => ({ lean: 0.06, bend: 0.10, drop: 0.12, roll: 0.20 * k, look: 0.35, fL: [0.13, -0.06, 0.15], fR: [-0.13, -0.10, -0.15], L: arm(0.12, -0.05, 0.3, { ww: 1, curl: 0.04, e: 0.5 }), R: arm(0.12, -0.7, 0.05, k > 0 ? { ww: 1, curl: 0.04, e: 0.5 } : {}) }),
};
const pose = (n, ...a) => Object.assign(REST(), POSES[n](...a));

// breath in the cold: a few soft clouds that the torch lights up
function smoke() {
  const N = 16, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = N;
  const at = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), k = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); g.setAttribute('at', at); g.setAttribute('k', k);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { lit: { value: 0 } },
    vertexShader: 'attribute vec4 at; attribute vec2 k; varying vec2 u, vk; void main(){ u = position.xy; vk = k; float near = smoothstep(.35, 1.3, distance(cameraPosition, at.xyz)); vk.x *= near; float c = cos(k.y*6.), s = sin(k.y*6.); vec4 p = viewMatrix*vec4(at.xyz, 1.); p.xy += mat2(c, s, -s, c)*position.xy*at.w; gl_Position = projectionMatrix*p; }',
    fragmentShader: `uniform float lit; varying vec2 u, vk;${NOISE} void main(){ float r = length(u), n = gn(vec3(u*2.1+vk.y*30., vk.y*9.))*.6+gn(vec3(u*5.+vk.y*50., 3.))*.4; float a = smoothstep(1., .0, r+(n-.5)*1.1)*n*vk.x*smoothstep(1., .7, r); gl_FragColor = vec4(vec3(.92, .96, 1.)*a*lit, 1.); }` })); m.frustumCulled = false; m.castShadow = false;
  return { m, N, at, k, p: Array.from({ length: N }, () => ({ age: 9, v: V(), p: V(), r: 0 })), i: 0 };
}

// ---------- behaviour ----------
export const kit = { V, S, SIDES, smooth, damp, rnd, diff, pick, arm, REST, chase, E, QA, NOISE, AIR, STIR, OCC, VERT, FRAG, smoke, woolMaterial };          // for double.js
export class Guest extends Hunter {
  static load(out) {
    const o = out.guest = {}, A = 'assets/woods/guest-', tl = new THREE.TextureLoader(), pic = (k, f, srgb) => async () => { const t = o[k] = await tl.loadAsync(A + f + '.webp'); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; };
    return [async () => { o.meta = await (await fetch(A + 'body.json')).json(); }, async () => { o.buf = await (await fetch(A + 'body.bin')).arrayBuffer(); }, pic('wool', 'wool'), pic('maskD', 'mask-d', true), pic('maskN', 'mask-n')];
  }
  constructor(scene, assets, world) {
    super(scene, assets, world, 'guest'); const B = this.body = new Body(assets.woods.guest); this.group.add(B.group); B.groundAt = (x, z) => world.groundAt(x, z, this.pos.level); B.onStep = (p, v) => this.stepped(p, v);
    this.smoke = smoke(); this.group.add(this.smoke.m); this._p = Array.from({ length: 6 }, () => V()); this.reset();
  }
  reset() { this.shade(false); Object.assign(this, { held: false, watching: false, unseen: 0, everSeen: false, nerve: 0, warned: false, warnT: 0, warnFar: 0, lost: 0, goal: null, goalT: 0, near: 99, runT: 0, runStop: 0, turnV: 0, lastYaw: null, breathT: 1, last: '', posture: 'stand', t0: 0, still: false, swapped: false, pressed: false, pace: 0, stepDist: 0, stuck: 0, dir: null, gazeT: 0, dips: 0, snuff: 0, runner: false, act: null, bark: null }); this.hunts ??= 0; delete this.pos.way; }
  place() { const p = this.pos, B = this.body; if (B) { B.x = p.x; B.y = p.y; B.z = p.z; B.yaw = this.yaw; } }
  sound(n, o) { this.world.G?.audio?.play(n, o); }

  // ---------- from outside ----------
  appear(x, z, o = {}) {
    this.reset(); const n = o.pose || 'stand'; this.still = !!o.still; this.shy = !!this.spot && Math.hypot(this.spot.x - x, this.spot.z - z) < 0.5; this.spot = null; this.seat = o.seat ?? 0.46; super.appear(x, z, { ...o, pose: n }); const k = this.k = o.side ?? (Math.random() < 0.5 ? 1 : -1); if (n === 'back' && o.yaw === undefined) this.yaw += Math.PI;
    if (n === 'window') { this.still = true; this.atWindow(); this.wear('window'); }
    else if (n === 'pen') { this.cell = P.PENS.find(c => x > c.x0 - 0.1 && x < c.x1 + 0.1); if (o.yaw === undefined) this.yaw = Math.PI; this.wear('floor'); }
    else if (n === 'peek' || n === 'tree') { const t = this.trunkNear(x, z, 2.5); if (!t || !this.atTrunk(t, n, k)) this.wear('tilt', k); } else this.wear(POSES[n] ? n : 'stand', k, 0.4, this.seat); return this;
  }
  // between you and the lamp in your own window, close to the glass, so that head and horns stand in the light
  atWindow() {
    const q = this.pos, L = this.world.places?.home?.lampAt, e = this.world.G?.player?.eye; if (!L || !e) return; const z = L.z - 0.02, k = clamp((L.z - 0.75 - z) / ((L.z - 0.75 - e.z) || 1)); q.x = L.x + (e.x - L.x) * k; q.z = z; q.y = this.world.groundAt(q.x, q.z, q.level); this.yaw = Math.atan2(q.x - e.x, q.z - e.z);      // it looks in: its mask would be as pale as the pane in your torch
  }
  hunt(p) { if (this.active && this.state !== 'hunt') { this.act = null; this.group.visible = true; } this.shade(false); const was = this.state; super.hunt(p); if (this.state === 'hunt' && was !== 'hunt') { this.hunts++; this.dips = 0; this.unseen = 0; this.lost = 0; this.goal = null; this.pose = 'stand'; } return this; }
  hear(pos, loud) { if (this.state === 'hunt' && !this.held && loud > 0.5) { this.nerve += loud * 0.6; this.goal = null; } }
  leave() { this.runner = false; this.snuff = 0; super.leave(); }
  despawn() { this.runner = false; this.snuff = 0; super.despawn(); }
  catch() {
    if (this.state === 'grab') return; this.runner = false; this.snuff = 0; this.act = null; this.group.visible = true; DIM.value.set(0, 0, 0, 0); const G = this.world.G, p = G.player; this.dir = null; this.t0 = 0; this.held = false; this.pos.level = p.pos.level; this.doGrab(0, G); this.body.snap(); this.setHead(); this.seen = 1; super.catch();
  }
  // take a posture; nobody sees it happen
  // Before the lit pane it is only a shape: horns as pale as the light behind them would be lost in it
  shade(on) { SHAPE.value = on ? 1 : 0; }
  wear(n, ...a) { this.shade(n === 'window'); this.last = this.posture = n; DIM.value.fromArray(this.pos.level !== 0 || FINE.includes(n) ? SAME : SHY[n] || FAROFF); this.pos.y = this.world.groundAt(this.pos.x, this.pos.z, this.pos.level); this.place(); this.aimEyes(); this.body.snap(pose(n, ...a)); this.setHead(); }
  setHead() { const f = this.body.face; this.body.out(f.x, f.y, f.z, this.head); }
  aimEyes() { const G = this.world.G; if (!G) return; this.body.look.copy(G.player.eye); this.body.lookOn = true; }

  // ---------- being seen ----------
  // Could anybody watching the recording see any of it? A little wider than the picture, so that it never starts at the edge of it. at: ask for a place where it might stand
  inView(G, at = null, far = 45) {
    const B = this.body, C = G.camera, e = C.position, T = this._p, A = B.at;
    if (at) { const y = this.world.groundAt(at.x, at.z), l = Math.hypot(at.x - e.x, at.z - e.z) || 1, x = -(at.z - e.z) / l * 0.4, z = (at.x - e.x) / l * 0.4; T[0].set(at.x, y + 1.75, at.z); T[1].set(at.x, y + 1.2, at.z); T[2].set(at.x, y + 0.5, at.z); T[3].set(at.x + x, y + 1.3, at.z + z); T[4].set(at.x - x, y + 1.3, at.z - z); T[5].set(at.x, y + 2.1, at.z); }
    else { [A.head, A.chest, A.shinL, A.handL, A.handR, A.hips].forEach((p, i) => B.out(p.x, p.y, p.z, T[i])); T[0].y += 0.12; }
    const m = C.matrixWorld.elements, ty = Math.tan(C.fov * Math.PI / 360) * 1.1, tx = ty * C.aspect;
    for (const p of T) {
      const x = p.x - e.x, y = p.y - e.y, z = p.z - e.z, f = -(x * m[8] + y * m[9] + z * m[10]); if (f < 0.05 || Math.hypot(x, y, z) > far) continue; const r = 0.25 / f;
      if (Math.abs((x * m[0] + y * m[1] + z * m[2]) / f) > tx + r || Math.abs((x * m[4] + y * m[5] + z * m[6]) / f) > ty + r) continue; if (!this.world.blocked(e.x, e.y, e.z, p.x, p.y, p.z, 'sight')) return true;
    } return false;
  }
  // the player blinks: a broken picture, or a hard turn of the head
  blink(dt, G) { const p = G.player, y = p.look?.yaw ?? p.yaw, n = G.pipe?.now || G.fx || {}; if (this.lastYaw !== null) this.turnV = damp(this.turnV, Math.abs(diff(y, this.lastYaw)) / dt, 25, dt); this.lastYaw = y; return n.glitch > 0.6 || n.static > 0.6 || n.fade > 0.85 || n.white > 0.85 || this.turnV > 5.5; }
  dark(G) { const p = G.player, q = this.pos; return !p.torchOn && q.level !== -1 && (p.power ?? 0) < 0.15 && !(G.beams?.list || []).some(b => b.on && Math.hypot(b.light.target.position.x - q.x, b.light.target.position.z - q.z) < 6); }

  // ---------- where to be ----------
  trunkNear(x, z, r) { let best = null, bd = r; for (const c of this.world.around(x - r, z - r, x + r, z + r)) { if (c.tag !== 'trunk') continue; const tx = (c.x0 + c.x1) / 2, tz = (c.z0 + c.z1) / 2, w = (c.x1 - c.x0) / 2 / 0.86, d = Math.hypot(tx - x, tz - z); if (w > 0.07 && w < 0.6 && d < bd) { bd = d; best = { x: tx, z: tz, r: w }; } } return best; }
  free(x, z, r = 0.27, skip) {
    if (P.inCabin(x, z, 0.5)) return false; const y = this.world.groundAt(x, z); for (const c of this.world.around(x - r, z - r, x + r, z + r)) if (c.solid && c.x1 > x - r && c.x0 < x + r && c.z1 > z - r && c.z0 < z + r && c.y1 > y + 0.4 && c.y0 < y + 1.8 && !(skip && Math.abs((c.x0 + c.x1) / 2 - skip.x) < 0.01 && Math.abs((c.z0 + c.z1) / 2 - skip.z) < 0.01)) return false; return true;
  }
  // beside or half behind a tree, as the player sees it. k: which side of the trunk shows it (+1: its own left)
  atTrunk(T, n, k) {
    const q = this.pos, e = this.world.G?.player?.pos || { x: q.x + Math.sin(this.yaw), z: q.z + Math.cos(this.yaw) }, l = Math.hypot(e.x - T.x, e.z - T.z) || 1, fx = (e.x - T.x) / l, fz = (e.z - T.z) / l, lx = fz, lz = -fx, pk = n === 'peek';   // f: towards the player, l: its left
    const spot = k => { const [a, b] = pk ? [-(T.r + 0.26), k * (T.r + 0.10)] : [-0.10, -k * (T.r + 0.46)]; return { x: T.x + fx * a + lx * b, z: T.z + fz * a + lz * b }; }; let p = spot(k); if (!this.free(p.x, p.z, 0.2, T)) { k = -k; p = spot(k); if (!this.free(p.x, p.z, 0.2, T)) return false; }
    q.x = p.x; q.z = p.z; q.y = this.world.groundAt(q.x, q.z, q.level); this.yaw = Math.atan2(fx, fz); this.k = k; const G = this.body.grip[pk ? (k > 0 ? 'R' : 'L') : k > 0 ? 'L' : 'R'], sd = pk ? k : -k; // the hand flat on the bark, fingers up and round it
    const ox = lx * sd * 0.75 + fx * 0.66, oz = lz * sd * 0.75 + fz * 0.66, ol = Math.hypot(ox, oz); G.n.set(-ox / ol, 0, -oz / ol); G.p.set(T.x + ox / ol * T.r, q.y + (pk ? 1.16 : 1.24), T.z + oz / ol * T.r); G.f.set(-lx * sd * 0.85, 0.42, -lz * sd * 0.85); G.f.addScaledVector(G.n, -G.f.dot(G.n)).normalize();
    this.bark = { ...T, sd: pk ? k : -k, s: pk ? (k > 0 ? 'R' : 'L') : k > 0 ? 'L' : 'R' }; this.wear(n, k); return true;
  }
  // Somebody has looked: be standing there, and look as if it had been so for a long time.
  freeze() {
    const q = this.pos, p = this.world.G.player.pos, d = this.distance(), k = this.k = Math.random() < 0.5 ? 1 : -1, moved = this.stepDist > 0.3 || !this.everSeen; this.held = this.everSeen = true; this.stepDist = 0; this.warnT = Math.min(this.warnT, Math.max(0.2, this.grace() - 0.55));
    if (this.state !== 'hunt' || (!moved && this.unseen < 0.8 && this.body.speed < 0.05)) return; this.yaw = this.toPlayer() + (d > 6 ? rnd(-0.25, 0.25) : 0); const n = clamp((8 - d) / 6.5), T = d > 3 && this.trunkNear(q.x, q.z, d > 9 ? 1.5 : 1.0);
    if (T && Math.hypot(T.x - p.x, T.z - p.z) > 2.4) { const o = this.last === 'tree' || (this.last !== 'peek' && Math.random() < 0.5) ? 'peek' : 'tree'; if (this.atTrunk(T, o, k)) return this.onMove?.(this); }
    const l = (d > 13 ? ['stand', 'tilt', 'far', 'step', 'out'] : d > 5.5 ? ['tilt', 'stoop', 'step', 'out', 'low', 'stand'] : d > 2.6 ? ['out', 'stoop', 'reach', 'low', 'tilt'] : ['reach', 'out', 'stoop']).filter(x => x !== this.last); this.wear(pick(l), k, n); this.onMove?.(this);
  }
  ahead(a = 14, b = 46) {
    const G = this.world.G, p = G.player.pos, s0 = P.trail(p.x, p.z).s, away = Math.max(9, a * 0.7); if (p.level !== 0 || this.pos.level !== 0) return false;
    for (let i = 0; i < 14; i++) {
      const s = s0 + rnd(a, b), side = Math.random() < 0.5 ? 1 : -1; if (s > P.LENGTH - 6) continue; const c = P.beside(s, side * rnd(1.5, 2.7)); if (!this.free(c.x, c.z) || Math.hypot(c.x - p.x, c.z - p.z) < away || P.road(c.x, c.z) > 0.5 || this.inView(G, c, P.bog(c.x, c.z) > 0.1 ? 60 : 34)) continue;      // under the trees nothing is seen further off than that: no torch reaches it
      Object.assign(this.pos, { x: c.x, z: c.z }); delete this.pos.way; this.yaw = this.toPlayer(); this.wear(pick(['stand', 'tilt', 'out']), side, 0.2); this.goal = null; this.stepDist = 9; this.pace = 0; this.nerve *= 0.4; return true;
    } return false;
  }
  // ---------- for the story ----------
  // For whoever runs: bells ahead of you, 2.5 s, and then nobody runs past it. Who stops, and looks at it, has it standing there as ever. false: no place now, ask again.
  intercept() {
    const G = this.world.G, p = G.player, pl = p.pos, w = G.director?.fear?.way ?? 1; if (!this.active || this.state === 'grab' || this.runner || pl.level !== 0 || this.pos.level !== 0 || p.hidden) return false; const s0 = P.trail(pl.x, pl.z).s, own = P.trail(this.pos.x, this.pos.z), D = this.distance();
    if (!(D > 7 && D < 19 && (own.s - s0) * w > 5 && own.d < 5)) { if (this.watching && D < 24) return false; let ok = false; for (let i = 0; i < 160 && !ok; i++) { const c = P.beside(clamp(s0 + rnd(11.5, 17 + (i % 80) * 0.05) * w, 3, P.LENGTH - 5), rnd(0.6, 2 + (i % 80) * 0.035) * (i % 2 ? 1 : -1)), l = Math.hypot(c.x - pl.x, c.z - pl.z); if (l < 10 || !this.free(c.x, c.z) || P.road(c.x, c.z) > 0.5 || this.inView(G, c, i < 80 ? 45 : 16.5 + 40 * P.bog(c.x, c.z))) continue; ok = true; this.act = null; Object.assign(this.pos, { x: c.x, z: c.z }); delete this.pos.way; this.yaw = this.toPlayer(); this.wear('far', this.k || 1); DIM.value.set(1, 1, 2, 1); this.pace = this.stepDist = 0; this.held = this.everSeen = this.inView(G); } if (!ok) return false; }
    if (this.state !== 'hunt') this.hunt(this.pressure || 0.5); this.act = null; this.group.visible = true; this.snuff = 0; this.runner = true; this.runT = this.runStop = this.rang = 0; this.goal = null; this.gazeT = 0; this.ring(1.6); return true;
  }
  ring(g) { const h = this.head; this.sound('guest_bells', { pos: { x: this.pos.x, y: this.pos.y + 1.2, z: this.pos.z }, gain: g, rate: rnd(0.86, 0.95) }); }
  chaseRunner(dt, d) {
    const G = this.world.G, p = G.player, v = Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0), q = this.pos; this.runT += dt; if (this.rang < 2 && this.runT > 0.7 * (this.rang + 1)) { this.rang++; this.ring(1.4); } if (this.posture === 'far') this.dimTo(...SHY.far, 1 - Math.exp(-2.2 * dt)); this.runStop = v < 0.8 ? this.runStop + dt : Math.max(0, this.runStop - dt); this.rush = this.runT > 2.5 && (p.running || v > 2.3 || p.winded && v > 1);
    if (this.runStop > 2.5 || this.runT > 18 || p.pos.level !== 0 || p.hidden || P.inCabin(p.pos.x, p.pos.z, 0.3)) { this.runner = this.rush = false; return; }
    if (this.runT > 2.5 && d < 2.3 && v > 1 && Math.abs(p.pos.y - q.y) < 1.2 && !this.world.blocked(q.x, q.y + 1.3, q.z, p.eye.x, p.eye.y, p.eye.z, 'solid')) this.catch();
  }
  // A place for a first look at it: on the path itself or just beside it, where you are looking anyway, dark and upright at the end of the light. null: not here
  sight() {
    const G = this.world.G, p = G.player.pos, w = G.director?.fear?.way ?? 1; if (p.level !== 0) return null; const s0 = P.trail(p.x, p.z).s, e = G.camera.position; let best = null, top = 0;
    for (let i = 0; i < 40; i++) { const o = i < 12 ? rnd(-0.3, 0.3) : rnd(-2, 2), s = s0 + rnd(13, 15.5) * w; if (s < 5 || s > P.LENGTH - 6) continue; const c = P.beside(s, o), l = Math.hypot(c.x - p.x, c.z - p.z); if (l < 12 || l > 14.2 || !this.free(c.x, c.z) || P.road(c.x, c.z) > 0.5) continue; const n = this.shows(c.x, c.z), f = P.at(s0 + 3 * w), a = Math.abs(diff(Math.atan2(c.x - p.x, c.z - p.z), Math.atan2(f.x - p.x, f.z - p.z))); if (n < 7 || a > 0.5) continue; const k = n / 9 + 1 - a - Math.abs(o) * 0.15; if (k > top) { top = k; best = c; } }
    this.spot = best && { x: best.x, z: best.z }; return best && { x: best.x, z: best.z, pose: 'far' };
  }

  // ---------- it can also move while you look ----------
  // Stared at: it leans in behind its trunk. From the second hunt on it makes the torch blink first, at most twice a hunt, and is a step nearer afterwards. It never walks at you in the light.
  stared(dt, d) {
    this.gazeT += dt; const hunt = this.state === 'hunt', q = this.pos, G = this.world.G, p = G.player; if (this.act || this.still || this.runner || !hunt && this.state !== 'stand' || ['pen', 'sit', 'kneel', 'floor', 'glass', 'boards', hunt ? '' : 'low'].includes(this.posture)) return;
    if (hunt && this.hunts > 1 && d < 12) {
      if (this.gazeT > 3.4 && d <= (this.dips > 1 ? 2.7 : 1.75)) return void this.catch(); const weak = (p.interference || 0) > 0.8;
      if (this.dips < 2 && q.level === 0 && p.torchOn && d > 1.75 && this.gazeT > (weak ? 1.5 : 4)) { this.gazeT = 0; this.dips++; this.act = { n: 'dip', T: 0, dark: 0, d }; return; }
    }
    if (this.gazeT < 4) return; let T = this.bark || this.trunkNear(q.x, q.z, 2.4) || this.trunkNear(q.x, q.z, hunt ? 6 : 4); if (T && Math.hypot(T.x - p.pos.x, T.z - p.pos.z) < Math.max(2.6, d - 1.5)) T = null;
    if (!T && d < 2.6) return void (this.gazeT = 2); this.act = T ? { n: 'hide', T: 0, t: T, on: this.bark ? this.bark.s : null, there: 0 } : { n: 'hide', T: 0, t: { x: q.x, z: q.z, r: 0.14 }, on: null, there: 2.8 };      // no trunk: backwards into the dark
  }
  slip() {
    const q = this.pos, p = this.world.G.player.pos, d = this.distance(); let T = this.bark || this.trunkNear(q.x, q.z, 3.2); if (T && Math.hypot(T.x - p.x, T.z - p.z) < Math.max(2.6, d - 1.2)) T = null;
    this.act = { n: 'hide', quick: true, T: 0, t: T || { x: q.x, z: q.z, r: 0.14 }, on: null, there: T ? 0 : 2.8 };
  }
  // a hand on the bark of T, on the side sd of it as the player sees it; a: how far round, 0 where he can see it .. 1 out of sight
  onBark(T, sd, a, s) {
    const e = this.world.G.player.pos, l = Math.hypot(e.x - T.x, e.z - T.z) || 1, fx = (e.x - T.x) / l, fz = (e.z - T.z) / l, w = lerp(0.85, 2.7, a), c = Math.cos(w), n = Math.sin(w) * sd, ox = fz * n + fx * c, oz = -fx * n + fz * c, g = this.body.grip[s];
    g.n.set(-ox, 0, -oz); g.p.set(T.x + ox * T.r, this.pos.y + 1.22 - 0.16 * a, T.z + oz * T.r); g.f.set(-fz * sd * 0.85, 0.42, fx * sd * 0.85); g.f.addScaledVector(g.n, -g.f.dot(g.n)).normalize();
  }
  dimTo(x, y, z, w, k) { const D = DIM.value; D.x += (x - D.x) * k; D.y += (y - D.y) * k; D.z += (z - D.z) * k; D.w += (w - D.w) * k; }
  // It went behind a trunk and does not come out there again: it comes from where you are not looking.
  round() {
    const G = this.world.G, p = G.player.pos, m = G.camera.matrixWorld.elements, back = Math.atan2(m[8], m[10]); if (p.level !== 0 || this.pos.level !== 0) return true;
    for (let i = 0; i < 12; i++) {
      const a = back + rnd(-0.9, 0.9), l = rnd(10, 15), c = { x: p.x + Math.sin(a) * l, z: p.z + Math.cos(a) * l }; if (!this.free(c.x, c.z) || P.road(c.x, c.z) > 0.5 || P.bog(c.x, c.z) > 0.1 || this.inView(G, c)) continue;
      Object.assign(this.pos, c); delete this.pos.way; this.yaw = this.toPlayer(); this.wear('stand'); this.goal = null; this.stepDist = 9; this.pace = 0; this.lost = 0; return true;
    } return false;
  }
  // how many of nine points of it, horns and hem too, could be seen if it stood there
  shows(x, z) {
    const e = this.world.G.camera.position, y = this.world.groundAt(x, z, this.pos.level), dx = x - e.x, dz = z - e.z, l = Math.hypot(dx, dz) || 1; let n = 0;
    for (const [o, h] of [[0, 1.98], [0, 1.6], [0, 1.0], [0.3, 1.3], [-0.3, 1.3], [0.32, 0.8], [-0.32, 0.8], [0.3, 0.35], [-0.3, 0.35]]) if (!this.world.blocked(e.x, e.y, e.z, x - dz / l * o, y + h, z + dx / l * o, 'sight')) n++; return n;
  }
  // the nearest place further off where nothing of it shows; if there is none, the best there is
  shelter(n = 0) {
    const q = this.pos, p = this.world.G.player.pos, away = Math.atan2(q.x - p.x, q.z - p.z), D = Math.hypot(q.x - p.x, q.z - p.z); let best = null, top = -1e9;
    for (let r = 0.8 + n * 1.2; r <= 11 + n * 2; r += 0.6) for (let i = 0; i < 14; i++) { const a = away + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.26, x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r; if (Math.hypot(x - p.x, z - p.z) < D - 0.2 || !this.free(x, z)) continue; let k = -this.shows(x, z) * 2 - r * 0.4 - Math.abs(diff(a, away)) * 0.6; if (k <= top) continue; for (let m = 0.7; m < r; m += 0.5) if (!this.free(q.x + Math.sin(a) * m, q.z + Math.cos(a) * m, 0.2)) k -= 1.5; if (k > top) { top = k; best = { x, z }; } }
    return best || { x: q.x + Math.sin(away) * 4, z: q.z + Math.cos(away) * 4 };
  }
  doAct(dt, hidden) {
    const A = this.act, q = this.pos, p1 = this.world.G.player, p = p1.pos, B = this.body, x = q.x, z = q.z; A.T += dt; let tx = x, tz = z, v = 0; const d0 = Math.hypot(p.x - x, p.z - z);
    if (A.n === 'gone') { B.vel.set(0, 0, 0); if (A.T > A.wait) { A.T -= 0.5; if (this.round()) { this.act = null; this.group.visible = true; } } return; }      // nobody is there at all
    if (A.n === 'dip') {      // it puts your torch out for a third of a second. Only if it really went dark has it moved
      B.vel.set(0, 0, 0); this.snuff = A.T < 0.42 ? 1 : 0; A.dark = (p1.interference || 0) > 0.8 || !p1.torchOn ? A.dark + dt : 0;
      if (!A.done && A.dark > 0.1) { A.done = true; const step = Math.min(A.d > 6 ? 1.5 : 1.0, A.d - 1.5), l = Math.hypot(p.x - x, p.z - z) || 1, nx = x + (p.x - x) / l * step, nz = z + (p.z - z) / l * step; if (step > 0.2 && this.free(nx, nz)) { q.x = nx; q.z = nz; delete q.way; this.yaw = this.toPlayer(); this.bark = null; const n = clamp((8 - A.d) / 6.5); this.wear(pick((A.d > 5.5 ? ['stoop', 'out', 'tilt'] : ['out', 'stoop', 'reach']).filter(n => n !== this.last)), this.k = -(this.k || 1), n); this.sound('guest_bells', { pos: { x: q.x, y: q.y + 1.1, z: q.z }, gain: 0.3, rate: 0.9 }); this.onMove?.(this); } }
      if (A.T > 0.75) { this.act = null; this.snuff = 0; } return;
    }
    {
      const t = A.t, e = this.world.G.camera.position, l = Math.hypot(t.x - e.x, t.z - e.z) || 1, fx = (t.x - e.x) / l, fz = (t.z - e.z) / l; A.side ??= Math.sign((x - t.x) * fz - (z - t.z) * fx) || 1;
      if (A.there < 2.8) { const b = t.r + 0.36, c = B.out(B.at.head.x, 0, B.at.head.z, this._c ||= V()), in_ = smooth((A.there - 1.5) / 0.9), o = A.side * lerp(Math.max(0.03, t.r - 0.09), 0, in_) - clamp((c.x - x) * fz - (c.z - z) * fx, -0.35, 0.35); tx = t.x + fx * b + fz * o; tz = t.z + fz * b - fx * o; } else { if (!A.go || A.leg > 9 && A.legs < 9) { A.legs ||= 0; A.go = this.shelter(A.legs); A.leg = 0; A.legs++; } A.leg += dt; tx = A.go.x; tz = A.go.z; }
      const d = Math.hypot(tx - x, tz - z), at = d < 0.12; v = Math.min(A.quick ? 1.35 : A.go || d > 1.5 ? 0.95 : 0.55, d * 3) * smooth(A.T / 0.3); if (at || A.there) A.there = Math.max(A.quick ? 2.2 : 0, A.there + dt); else if (A.T > 9) A.there = 0.01; if (A.go && at && A.leg > 1.5 && this.shows(q.x, q.z)) A.leg = 10;
      const w = A.w ||= REST(), near = Math.hypot(x - t.x, z - t.z) < t.r + 0.62, h = !A.quick && A.there < 2.4 && (near || !!A.on), slide = smooth((A.there - 1.5) / 0.9), hs = A.on || (A.side > 0 ? 'R' : 'L'); if (h && (near || A.there)) this.onBark(t, -A.side, slide, hs);      // one horn and a hand; then the hand slides away
      for (const s of SIDES) w[s] = h && s === hs ? arm(0.2, -0.2, 0.3, { ww: 1, curl: 0.2, e: 0.6 }) : arm(0.09, -0.80, 0.03); w.lean = 0.08; w.roll = -0.20 * A.side * 1 * (1 - slide); B.want = w; if (A.quick) this.dimTo(1, 1, 2, 1, 1 - Math.exp(-3.2 * dt)); else if (q.level === 0) A.there < 1.5 ? this.dimTo(1, 0.1, 0.35, 1, 1 - Math.exp(-(near ? 4 : 1.2) * dt)) : this.dimTo(1, slide, 2, 1, 1 - Math.exp(-6 * dt));
      if ((A.there > 2.5 || A.quick && A.T > 1) && (hidden && !this.shows(q.x, q.z) || A.go && d0 > 5 && q.level === 0 && this.shows(q.x, q.z) < 3 || A.quick && DIM.value.z > 1.9 && (d0 < 8.4 || A.T > 4))) { this.act = null; this.bark = null; this.gazeT = 0; if (this.state !== 'hunt') return this.despawn(); this.group.visible = false; this.runner = false; this.act = { n: 'gone', T: 0, wait: lerp(7, 3, this.pressure) }; return; }
      if (A.there > 45) { this.act = null; this.bark = null; this.gazeT = -99; }
    }
    if (v > 0.03) { if (A.go) this.world.stride(q, tx, tz, v * dt, 0.27); else { const d = Math.hypot(tx - x, tz - z) || 1; q.x += (tx - x) / d * Math.min(d, v * dt); q.z += (tz - z) / d * Math.min(d, v * dt); } } const far = Math.hypot(q.x - x, q.z - z), lim = Math.max(v, 0.6) * dt * 1.6; if (far > lim) { q.x = x + (q.x - x) * lim / far; q.z = z + (q.z - z) * lim / far; } const vx = (q.x - x) / dt, vz = (q.z - z) / dt; B.vel.set(damp(B.vel.x, vx, 9, dt), 0, damp(B.vel.z, vz, 9, dt)); if (Math.hypot(vx, vz) < 0.02 && B.vel.length() < 0.08) B.vel.set(0, 0, 0);
    q.y = damp(q.y, this.world.groundAt(q.x, q.z, q.level), 10, dt); const thin = A.n === 'hide' && (A.t.r < 0.2 || A.there > 1.6) && !A.go ? A.side * 1.25 : 0; this.yaw += clamp(diff(A.quick && v > 0.3 ? Math.atan2(tx - x, tz - z) : this.toPlayer() + thin, this.yaw) * Math.min(1, 4 * dt), -(A.quick ? 3 : 1.5) * dt, (A.quick ? 3 : 1.5) * dt);
  }
  grace() { return lerp(2.3, 0.95, this.pressure); }                                              // from the warning to the hand
  dare() { return Math.max(0.5, lerp(8.5, 1.3, this.pressure) - this.nerve); }                    // how near it will stand; the longer nobody looks the nearer
  stepped(p, v) { const d = this.near; if (!this.active || d > 16) return; const m = this.world.stepOn({ ...p, level: this.pos.level }); this.sound('guest_step', { pos: { x: p.x, y: p.y, z: p.z }, gain: clamp(0.25 + v * 0.3) * (m === 'forest' ? 1 : 0.7), rate: rnd(0.9, 1.05) }); if (d < 12) { const h = this.head; this.sound('guest_bells', { pos: { x: h.x, y: h.y - 0.7, z: h.z }, gain: 0.14 + 0.12 * Math.min(v, 2), rate: rnd(0.92, 1.08) }); } }

  // one unwatched moment of the hunt
  prowl(dt, G) {
    if (this.runner && (this.rush || this.runT < 2.5)) return this.cutOff(dt, G); const q = this.pos, p = G.player, pl = p.pos, d = this.distance(), v0 = lerp(0.25, 2.6, this.pressure), shut = pl.level !== 0 || P.inCabin(pl.x, pl.z, 0.6) || !!p.hidden; this.nerve += dt * lerp(0.10, 0.9, this.pressure); const stop = shut ? Math.max(5, this.dare()) : Math.max(this.dare(), this.warned && this.warnT > this.grace() ? 0.5 : 1.35);
    // the warning: once before it takes you, a bell or a breath behind you
    if (!shut && d < 2.4 && !this.warned) { this.warned = true; this.warnT = 0; const e = p.eye, l = Math.hypot(q.x - e.x, q.z - e.z) || 1, at = { x: e.x + (q.x - e.x) / l * 0.5, y: e.y + 0.1, z: e.z + (q.z - e.z) / l * 0.5 }; this.sound(this.wasBell ? 'guest_breath' : 'guest_bells', { pos: at, gain: this.wasBell ? 0.9 : 0.5, rate: this.wasBell ? 1 : 0.85 }); this.wasBell = !this.wasBell; this.onWarn?.(this); }
    if (this.warned) { this.warnT += dt; this.warnFar = d > 9 ? this.warnFar + dt : 0; if (this.warnFar > 6) this.warned = false; }
    if (!shut && this.warned && this.warnT > this.grace() && d < 0.98 && Math.abs(pl.y - q.y) < 1.2 && !this.world.blocked(q.x, q.y + 1.3, q.z, p.eye.x, p.eye.y, p.eye.z, 'solid')) return this.catch();
    // left behind, it does not run after you. It is standing further on.
    const sp = P.trail(pl.x, pl.z), sg = P.trail(q.x, q.z), behind = sg.s < sp.s; this.lost = Math.max(0, this.lost + (d > lerp(24, 13, this.pressure) && !shut && (behind || d > 40) ? dt : -dt)); if (this.lost > lerp(5, 1.5, this.pressure)) { this.lost *= 0.6; if (this.ahead(lerp(20, 12, this.pressure), 46)) { this.lost = 0; return; } }
    // in front of you it keeps to the verge and waits; behind you it comes
    if ((this.goalT -= dt) <= 0 || !this.goal) { this.goalT = 0.5; this.goal = !behind && sg.s - sp.s > 2.5 && sg.d < 8 && sp.d < 5 && d > stop ? P.beside(sp.s + Math.max(2.2, stop), (sg.side || 1) * 1.7) : { x: pl.x, z: pl.z }; }
    const g = this.goal, gd = Math.hypot(g.x - q.x, g.z - q.z), go = d > stop + 0.05 && gd > 0.3, x = q.x, z = q.z; this.pace = go ? Math.min(v0, this.pace + dt * (1.5 + v0 * 2.5)) : Math.max(0, this.pace - dt * 5); if (this.pace > 0.02 && gd > 0.05) this.world.stride(q, g.x, g.z, Math.min(this.pace * dt, Math.max(0, d - stop + 0.02), gd), 0.27);
    const vx = (q.x - x) / dt, vz = (q.z - z) / dt, v = Math.hypot(vx, vz); this.stepDist += v * dt; this.walkAs(dt, vx, vz, d, v); this.stuck = go && v < this.pace * 0.15 ? this.stuck + dt : 0; if (this.stuck > 1) { this.stuck = 0; delete q.way; this.goal = null; }
  }
  // ahead of a runner and unseen: onto the path first; then straight at him
  cutOff(dt, G) {
    const q = this.pos, pl = G.player.pos, d = this.distance(), x = q.x, z = q.z, sg = P.trail(x, z), g = this.rush || d < 5 ? pl : P.at(sg.s), v0 = this.rush ? 6 : 2.2, gd = Math.hypot(g.x - x, g.z - z); this.pace = gd > 0.25 && (this.rush || g !== pl) ? Math.min(v0, this.pace + 9 * dt) : 0;
    if (this.pace) this.world.stride(q, g.x, g.z, Math.min(this.pace * dt, Math.max(0, this.rush ? d - 0.9 : gd)), 0.27); const vx = (q.x - x) / dt, vz = (q.z - z) / dt, v = Math.hypot(vx, vz); this.stepDist += v * dt; this.walkAs(dt, vx, vz, d, v); if (this.rush && v < 0.8) { if ((this.stuck += dt) > 0.6) { this.stuck = 0; delete q.way; } } else this.stuck = 0;
  }
  walkAs(dt, vx, vz, d, v) { // the body under it
    const B = this.body, k = diff(v > 0.08 ? Math.atan2(vx, vz) : this.state === 'leave' ? this.yaw : this.toPlayer(), this.yaw); this.yaw += clamp(k * Math.min(1, 5 * dt), -3 * dt, 3 * dt); B.vel.set(damp(B.vel.x, vx, 8, dt), 0, damp(B.vel.z, vz, 8, dt)); if (v < 0.02 && B.vel.length() < 0.08) B.vel.set(0, 0, 0);
    if (!this.gaitPose || B.want !== this.gaitPose) B.want = this.gaitPose = REST(); const w = B.want, n = clamp((4.5 - d) / 3.5); w.lean = 0.12 + 0.12 * n; for (const s of SIDES) Object.assign(w[s], { x: 0.10 + 0.18 * n, y: -0.79 + 0.18 * n, z: 0.04 + 0.30 * n, curl: 0.35 - 0.2 * n, e: 0.25 + 0.5 * n });   // the arms come up as it gets near
  }
  goAway(dt, d) {
    const q = this.pos, p = this.world.G.player.pos, x = q.x, z = q.z, a = Math.atan2(q.x - p.x, q.z - p.z); this.world.stride(q, q.x + Math.sin(a) * 5, q.z + Math.cos(a) * 5, 1.5 * dt, 0.27); const vx = (q.x - x) / dt, vz = (q.z - z) / dt; this.walkAs(dt, vx, vz, 20, Math.hypot(vx, vz)); if (this.unseen > 1.2 && d > 12 || d > 45) this.despawn();
  }

  // ---------- on show ----------
  // It has been put somewhere and only stands there. Look away, and something about it is different.
  shown(G) {
    if (this.still || !this.everSeen || this.unseen < 1.3) return; const n = this.pose, q = this.pos;
    if (n === 'pen') {
      const p = G.player.pos; if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > 9 || (this.pressed && this.unseen < 4)) return; const c = this.cell || { x0: q.x - 1, x1: q.x + 1, z0: q.z - 1.2 }, k = this.k = -this.k; this.pressed = true; this.unseen = 0; q.x = clamp(lerp(q.x, p.x, 0.7), c.x0 + 0.5, c.x1 - 0.5); q.z = c.z0 + 0.32; this.yaw = Math.PI; q.y = this.world.groundAt(q.x, q.z, q.level);
      for (const s of SIDES) { const g = this.body.grip[s]; g.p.set(q.x - S[s] * (s === 'L' ? 0.27 : 0.33), q.y + (s === 'L' ? 1.52 : 1.36), c.z0 + 0.035); g.n.set(0, 0, -1); g.f.set(-S[s] * 0.18, 1, 0).normalize(); } return this.wear('glass', k);
    }
    if (this.swapped) return; this.swapped = true; if (n === 'back') { this.yaw += clamp(diff(this.toPlayer(), this.yaw), -0.9, 0.9); this.place(); this.body.snap(Object.assign(pose('back'), { look: 1, pitch: 0 })); return this.setHead(); } this.wear(this.posture, this.posture === 'peek' || this.posture === 'tree' ? this.k : -this.k, 0.7, this.seat);
  }

  // ---------- it has you ----------
  from(e, yaw) { const x = this.pos.x - e.x, z = this.pos.z - e.z, d = Math.hypot(x, z); return d > 0.05 ? { x: x / d, z: z / d } : { x: Math.sin(yaw), z: Math.cos(yaw) }; }   // the story may also set state = 'grab' itself, without catch()
  doGrab(dt, G) {
    const B = this.body, e = G.camera.position, T = this.t0 += dt, q = this.pos, u = this.dir ||= this.from(e, G.player.yaw), R = lerp(1.0, 0.60, smooth(T / 1.5)); q.x = e.x + u.x * R; q.z = e.z + u.z * R; q.y = this.world.groundAt(q.x, q.z, q.level); this.yaw = Math.atan2(-u.x, -u.z);
    const h = e.y - q.y, w = B.want = REST(), dn = clamp(1.60 - h, 0, 1.2); Object.assign(w, { lean: 0.24 + dn * 0.35, bend: 0.30 + dn * 0.25, drop: clamp(dn * 0.62 + 0.03, 0, 0.62), sz: -0.10 - dn * 0.18, roll: Math.sin(T * 1.2) * 0.13 + 0.10, fL: [0.15, 0.06, 0.2], fR: [-0.15, -0.10, -0.2] }); B.look.copy(e); B.lookOn = true;
    for (const s of SIDES) { const g = B.grip[s], sd = S[s], late = s === 'L' ? 0 : 0.10, c = smooth((T - late) / 0.42), c2 = smooth((T - 0.55 - late) / 0.8), wide = lerp(lerp(0.52, 0.225, c), 0.115, c2), fw = lerp(lerp(0.46, 0.30, c), 0.15, c2), rx = Math.cos(this.yaw) * sd, rz = -Math.sin(this.yaw) * sd;      // from out wide to both sides of the lens, then over it
      g.p.set(e.x + u.x * fw + rx * wide, e.y + lerp(-0.34, s === 'R' ? -0.03 : 0.05, c), e.z + u.z * fw + rz * wide); g.f.set(-u.x * 0.55 - rx * 0.35 * c2, 0.80, -u.z * 0.55 - rz * 0.35 * c2).normalize(); g.n.set(-rx * 0.8 - u.x * 0.6, 0.05, -rz * 0.8 - u.z * 0.6); g.n.addScaledVector(g.f, -g.n.dot(g.f)).normalize(); w[s] = arm(0.2, -0.3, 0.4, { ww: 1, e: 0.9, curl: lerp(0.05, 0.42, c2) }); }
    this.place();
  }

  // ---------- every frame ----------
  puff(dt, G) {
    const s = this.smoke, h = this.head, p = G.player, f = V(0, 0, 1).applyQuaternion(this.body.q.head), c = Math.cos(this.yaw), q = Math.sin(this.yaw), fx = f.x * c + f.z * q, fz = -f.x * q + f.z * c;
    if ((this.breathT -= dt) < 0) { this.breathN = ((this.breathN || 0) + 1) % 7; this.breathT = this.breathN ? 0.09 : rnd(2.6, 3.6); const u = s.p[s.i++ % s.N]; u.age = 0; u.p.set(h.x + fx * 0.04, h.y - 0.08, h.z + fz * 0.04); u.v.set(fx * 0.42 + rnd(-0.06, 0.06), rnd(-0.06, 0.02), fz * 0.42 + rnd(-0.06, 0.06)); u.r = Math.random(); }
    for (let i = 0; i < s.N; i++) { const u = s.p[i], k = (u.age += dt) / 2.2; u.v.multiplyScalar(Math.exp(-1.9 * dt)); u.v.y += 0.10 * dt; u.v.x += 0.06 * dt; u.p.addScaledVector(u.v, dt); s.at.setXYZW(i, u.p.x, u.p.y, u.p.z, k > 1 ? 0 : 0.03 + 0.22 * Math.sqrt(clamp(k))); s.k.setXY(i, k > 1 ? 0 : clamp(k * 6) * (1 - k) ** 2 * 0.16, u.r); } s.at.needsUpdate = s.k.needsUpdate = true;
    const T = p.torch, d = Math.hypot(h.x - p.eye.x, h.z - p.eye.z); let lit = this.pos.level === -1 ? 0.05 : 0.004; if (p.torchOn && T) { const a = V().subVectors(h, T.position).normalize(), b = V().subVectors(T.target.position, T.position).normalize(); lit += smooth((a.dot(b) - Math.cos(T.angle)) / 0.1) * Math.min(0.35, 2.4 / (1 + d * d * 0.32)); } s.m.material.uniforms.lit.value = lit;
  }
  update(dt, t, G) {
    if (!dt || !this.active) return; this.age += dt; const B = this.body, q = this.pos, d = this.near = this.distance(); AIR.t.value = t % 600; AIR.k.value = q.level === -1 ? 55 : 1; AIR.w.value = B.wind = q.level === -1 ? 0.03 : 0.5 + 0.25 * Math.sin(t * 0.37) + 0.15 * Math.sin(t * 0.13);
    if (this.state === 'grab') { this.doGrab(dt, G); B.update(dt, 14, false); this.setHead(); return this.puff(dt, G); }
    const blink = this.blink(dt, G), hidden = blink || !this.group.visible || this.dark(G) || !this.inView(G); this.watching = !hidden; if (this.runner) { this.chaseRunner(dt, d); if (this.state === 'grab') return; } if (hidden) this.unseen += dt; if (!hidden && !this.act && q.level === 0 && this.group.visible && this.posture !== 'window') { if (this.shy && this.state === 'stand' && d < 9.5) this.leave(); if (this.state === 'leave') this.slip(); } if (!hidden) this.stared(dt, d); else if (this.unseen > 0.5) this.gazeT = 0;
    if (this.act) { this.doAct(dt, hidden); if (!this.active) return; if (!hidden) this.unseen = 0; this.held = this.everSeen = true; }
    else if (!hidden) { if (!this.held) this.freeze(); this.unseen = 0; this.nerve = Math.max(0, this.nerve - dt * 0.12); this.pace = this.lost = 0; B.vel.set(0, 0, 0); if (d > 9) this.warned = false; }
    else { this.held = false; if (this.state === 'hunt') this.prowl(dt, G); else if (this.state === 'leave') this.goAway(dt, d); else this.shown(G); if (!this.active || this.state === 'grab') return; }
    this.aimEyes(); if (hidden && !this.act && this.state !== 'stand') q.y = damp(q.y, this.world.groundAt(q.x, q.z, q.level), 10, dt); this.place();
    B.update(dt, this.act ? 5 : 6, !this.act && (!hidden || this.state === 'stand')); this.setHead(); this.puff(dt, G);          // on show nothing but cloth, straw and breath moves, watched or not
    this.seen = damp(this.seen, this.state !== 'hunt' ? 0 : clamp(1.15 - d / 15) * (hidden ? 1 : 0.55), hidden ? 2 : 1.2, dt);
  }
}
