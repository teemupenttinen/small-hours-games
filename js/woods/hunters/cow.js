// Metsan karja, the forest's own cattle. Blind; hunts by sound. While its bell rings it walks and its own bell covers your steps. When the bell stops it is listening.
// For the story: appear(x, z, { yaw, level, pose }) with pose 'stand' | 'back' | 'graze' | 'cross' (walks along yaw, then is gone) | 'far' (head up, slow) | 'pen' | 'over' (stands across the player) | 'peek' (head comes round) ; hunt(p), leave(), hear(pos, loud).
// Reads: mode 'walk' | 'listen' | 'charge' (what it is doing while state is 'hunt'), seen 0..1, quiet (seconds the bell has been silent), over (it is standing above the player).
import * as THREE from 'three';
import { Hunter } from './base.js';
import { fogged } from '../land.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const X = V(1, 0, 0), Y = V(0, 1, 0), rnd = (a, b) => a + Math.random() * (b - a);

// ---------- body: baked mesh (hide, bark, skull, bell) and the moss that hangs from it ----------
const DIR = 'assets/woods/cow-';
const NOISE = `
float cH(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float cN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(cH(i),cH(i+vec3(1,0,0)),f.x),mix(cH(i+vec3(0,1,0)),cH(i+vec3(1,1,0)),f.x),f.y),mix(mix(cH(i+vec3(0,0,1)),cH(i+vec3(1,0,1)),f.x),mix(cH(i+vec3(0,1,1)),cH(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
// black up close; farther off the coat must still show as one mass with legs under it, and the skull must not outshine it, or a skull hangs in the air by itself
const BIG = 1.3, BACK = 2.86, MID = 0.35, PANE = (0.68 / BIG).toFixed(3);     // at the window: how much too big for the house it is; half the pane, in its own measure
const FAR = 'mix(.8,3.1,smoothstep(8.5,16.5,length(vViewPosition)))', DULL = 'mix(.38,mix(.30,.42,smoothstep(8.,13.,length(vViewPosition))),smoothstep(1.6,4.,length(vViewPosition)))*uVeil.y';
// what the torch may show of it up close: the skull, the neck and a shoulder. The rest stays black and only covers what is behind it. x how much, y the bone, z the coat
const veil = { value: new THREE.Vector4(0, 1, 1, 0) }, KEEP = p => `mix(mix(1.,mix(.09,1.,max(smoothstep(1.,1.35,${p}.z),smoothstep(.45,.85,${p}.z)*smoothstep(1.35,1.9,${p}.y))),uVeil.x),0.,clamp(uVeil.w,0.,1.))*uVeil.z`;
// the first meeting only. x: both antlers broken short, bare and alike; y: old yellow bone at the edge of the beam; z: where that edge runs, as a slope from the middle of the picture
const first = { value: new THREE.Vector4(0, 0, 0.1, 0) }, HORN = `
if(uFirst.x>.5){ float s = sign(position.x), a = abs(position.x); float on = smoothstep(.11,.17,a)*smoothstep(2.38,2.43,position.z)*max(step(.172,a),smoothstep(1.21,1.25,position.y)); if(on>0.){ float u = clamp((s<0.?(a-.17)*1.19:a-.17)/.25, 0., 1.), ax = 1.265+(a-.1)*.42; ax = min(ax, 1.38); vec2 o = position.yz-vec2(ax, 2.53); float l = length(o); o *= min(l, mix(.05,.007,u*u))/max(l,1e-4); transformed = mix(transformed, vec3(s*(min(a,.17)+.25*u-.05*u*u*u), 1.285+.06*u+.13*u*u+o.x, 2.53+.05*u+o.y), on); } }`;
function hideDepth() { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.onBeforeCompile = s => { s.uniforms.uFirst = first; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uFirst;').replace('#include <begin_vertex>', '#include <begin_vertex>' + HORN); }; d.customProgramCacheKey = () => 'cow-hide-depth'; return d; }
function hideMaterial(A) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 }); m.name = 'cow hide'; m.userData.breath = { value: 0 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tBark: { value: A.bark }, tBarkN: { value: A.barkN }, tHide: { value: A.hide }, uVeil: veil, uFirst: first, uBr: m.userData.breath });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 info; uniform float uBr; uniform vec4 uFirst; varying vec3 vR, vRn; varying vec4 vI; varying mat3 vSM;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvSM = mat3(modelViewMatrix)*mat3(skinMatrix);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vR = position; vRn = normal; vI = info; { float cage = smoothstep(-.75,-.1,position.z)*smoothstep(1.,.5,position.z)*smoothstep(1.6,1.9,position.y)*smoothstep(2.75,2.4,position.y)*smoothstep(.10,.2,abs(position.x)); transformed += normal*cage*uBr*.022; }${HORN}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec4 uVeil, uFirst; uniform sampler2D tBark, tBarkN, tHide; varying vec3 vR, vRn; varying vec4 vI; varying mat3 vSM; ${NOISE}
// the pictures are laid on from three sides; slope comes back in the space the body was sculpted in
vec3 cW; vec4 rel(sampler2D t, float k){ vec3 a = texture2D(t, vR.zy*k).rgb, b = texture2D(t, vR.xz*k+.37).rgb, c = texture2D(t, vR.xy*k+.71).rgb; vec2 u = (a.xy*2.-1.)*cW.x, v = (b.xy*2.-1.)*cW.y, q = (c.xy*2.-1.)*cW.z; return vec4(v.x+q.x, u.y+q.y, u.x+v.y, a.z*cW.x+b.z*cW.y+c.z*cW.z); }
vec3 tri(sampler2D t, float k){ return texture2D(t, vR.zy*k).rgb*cW.x+texture2D(t, vR.xz*k+.37).rgb*cW.y+texture2D(t, vR.xy*k+.71).rgb*cW.z; }
vec3 cSl; float cRo, cMoss, cB;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 rn = normalize(vRn); cW = pow(abs(rn), vec3(4.)); cW /= cW.x+cW.y+cW.z; float bone = vI.y; cB = bone; float iron = smoothstep(.12,.3,vI.w)*step(vI.w,.7)*(1.-bone), hoof = step(.7,vI.w), big = cN(vR*5.), mid = cN(vR*17.+3.), fine = cN(vR*71.);
  vec4 hb = rel(tBarkN, 2.3), hh = rel(tHide, 1.25); float bk = clamp(vI.z+(hb.w-.5)*.5*step(.02,vI.z)*step(vI.z,.98), 0., 1.)*(1.-bone)*(1.-iron);
  // hide: black, wet, worn to bare skin over the ribs
  float deep = smoothstep(.15,.75,hh.w); vec3 hide = mix(vec3(.012,.010,.009), vec3(.042,.034,.027), smoothstep(.25,.8,hh.w)*(.5+.8*mid)); float bare = smoothstep(.52,.72,big*.7+mid*.3); hide = mix(hide, vec3(.050,.040,.034)*(.55+.7*fine), bare*.55);
  vec3 bark = tri(tBark, 2.3)*mix(.62,1.05,big); vec3 c = mix(hide, bark, bk); cSl = mix(hh.xyz*(1.-.5*bare), hb.xyz*1.1, bk); cRo = mix(mix(.62,.34,smoothstep(.35,.75,hh.w*.6+mid*.4)), .86, bk);
  // moss lies where rain stays, lichen where it does not
  cMoss = smoothstep(.50,.68, big*.45+mid*.30+fine*.13+.20*rn.y+.10*(1.-vI.x))*(1.-iron)*mix(1.,.55,bone)*(1.-hoof); vec3 moss = mix(vec3(.016,.020,.008), vec3(.062,.068,.026), fine*.7+.3*mid);
  float li = smoothstep(.60,.66, cN(vR*23.+11.)*.6+cN(vR*61.+5.)*.4)*smoothstep(.45,.7,cN(vR*2.7+8.)); c = mix(c, vec3(.150,.165,.135)*(.7+.5*fine), li*.75*(1.-iron)*(1.-bone)*(1.-hoof));
  // bone that has lain out for years: grey yellow, green in the hollows, split along the grain
  vec3 bn = mix(vec3(.30,.265,.20), vec3(.44,.405,.325), smoothstep(.25,.75,mid*.6+big*.4)); float cr = smoothstep(.10,.0,abs(cN(vR*vec3(46.,30.,46.)+4.)-.5))*.6; bn = mix(bn, vec3(.095,.080,.055), smoothstep(.38,.70,big*.55+cN(vR*31.)*.45)*.72); bn = mix(bn, vec3(.060,.047,.032), smoothstep(.56,.74,cN(vR*vec3(9.,26.,9.)+17.))*.6); bn = mix(bn, vec3(.070,.080,.040), smoothstep(.85,.35,vI.x)*.65); bn *= mix(vec3(.10,.08,.06), vec3(1.), smoothstep(.08,.62,vI.x))*(1.-cr*.55);
  c = mix(c, bn, bone); cSl = mix(cSl, vec3(fine-.5, cr*.3, mid-.5)*.5, bone); cRo = mix(cRo, .72, bone);
  vec3 rust = mix(vec3(.040,.022,.014), vec3(.155,.062,.024), smoothstep(.3,.75,mid*.6+fine*.4)); rust = mix(rust, vec3(.05,.047,.045), smoothstep(.6,.8,big)*.6); if(vI.w < .37) rust = vec3(.030,.021,.015)*(.6+.8*mid);
  c = mix(c, rust, iron); cSl = mix(cSl, vec3(fine-.5, mid-.5, fine-.5)*.7, iron); cRo = mix(cRo, .62, iron); c = mix(c, vec3(.018,.015,.012)*(.6+fine), hoof*(1.-bone)); cRo = mix(cRo, .5, hoof*(1.-bone));
  c *= mix(mix(.10+.42*deep,.27,bk), mix(.55,.7,iron), max(bone,iron)); c = mix(c, moss*.55, cMoss*.88); cRo = mix(cRo, .95, cMoss); cSl = mix(cSl, vec3(cN(vR*150.)-.5, cN(vR*150.+7.)-.5, cN(vR*150.+13.)-.5)*1.5, cMoss*.8); if(uVeil.w>1.5&&abs(vR.z-uVeil.x)>${PANE})discard; diffuseColor.rgb = c*mix(.35,1.,smoothstep(.1,.8,vI.x))*mix(${FAR}*${KEEP('vR')}, ${DULL}, bone); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cRo;').replace('#include <opaque_fragment>', 'outgoingLight *= mix(1.,uVeil.y*cB*mix(.22,1.,pow(clamp(dot(normal,normalize(vViewPosition)),0.,1.),1.4)),clamp(uVeil.w,0.,1.))*(1.-clamp(-uVeil.w,0.,1.)*max(smoothstep(1.2,1.6,vR.y),smoothstep(1.05,1.3,vR.z)));\n'
        + 'if(uFirst.y>0.){ float e = length(vViewPosition.xy)/vViewPosition.z, sock = (1.-smoothstep(.04,.07,length(vR.yz-vec2(1.077,2.555))))*step(.05,abs(vR.x)); outgoingLight *= mix(vec3(1.), vec3(1.08,.94,.66)*GAIN*mix(.22,1.,smoothstep(.62,1.12,vR.y))*(1.-.88*sock)*mix(.4,1.,smoothstep(.25,.85,vI.x))*mix(.2,1.,smoothstep(uFirst.z+.045,uFirst.z-.03,e)), uFirst.y); }\n#include <opaque_fragment>'.replace('GAIN', '.62')).replace('#include <normal_fragment_maps>', 'normal = normalize(normal+vSM*cSl*.85*faceDirection);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float o = mix(.25, 1., vI.x); reflectedLight.directDiffuse *= o; reflectedLight.directSpecular *= o*o*(1.-.7*cMoss)*mix(.26, .12, smoothstep(.6,.86,cRo)); reflectedLight.indirectDiffuse *= vI.x; reflectedLight.indirectSpecular *= vI.x*vI.x; }');
  };
  m.customProgramCacheKey = () => 'cow-hide'; return m;
}
// Every strip hangs from a point on the skin, straight down in the world, whatever the skin does; it lags behind when the body moves.
const HANG = `
attribute vec4 hang; attribute vec4 hang2; uniform vec3 uLag, uLagH; uniform float uT;`;   // hang: across, down, turn, stiffness. hang2: ao, chance, on the head?, length
const HANG_AT = `
{ vec3 nn = normalize(objectNormal), side = vec3(cos(hang.z), 0., -sin(hang.z)); float d = hang.y, st = hang.w; vec3 D = normalize(mix(vec3(0.,-1.,0.), nn+vec3(0.,-.15,0.), st)); side = normalize(side-D*dot(side,D));
  float ph = hang2.y*37.+uT; transformed += side*hang.x+D*d-vec3(0.,1.,0.)*d*d*st*1.6+mix(uLag, uLagH, hang2.z)*d*d*(1.6-st)+vec3(sin(ph*1.3)+.5*sin(ph*2.9), 0., cos(ph*1.1))*.03*d*(.4+d)+D*0.; }`;
// Far off the threads of a strip melt into one another; it is torn into streaks and points instead, so it never looks like paper.
const RAGGED = `
float mH(vec2 p){ return fract(sin(dot(p, vec2(12.99,78.23)))*43758.5); } float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mH(i),mH(i+vec2(1,0)),f.x),mix(mH(i+vec2(0,1)),mH(i+vec2(1,1)),f.x),f.y); }
float mossA(float a, vec2 uv, float t){ float x = fract(uv.x*4.), far = smoothstep(1., 7., length(fwidth(uv*1024.))), s = mN(vec2(uv.x*92., uv.y*7.+floor(uv.x*4.)*9.))*.6+mN(vec2(uv.x*230., uv.y*13.))*.4, e = abs(x*2.-1.); a = mix(a, a*smoothstep(.22+.36*t, .60+.25*t, s)*1.7, far); return a*smoothstep(1.03-.72*t*t, .80-.70*t*t, e+.35*(s-.5)); }`;
function mossMaterial(A) {
  const u = { uLag: { value: V() }, uLagH: { value: V() }, uT: { value: 0 } }, m = new THREE.MeshStandardMaterial({ map: A.moss, alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.78, metalness: 0 }); m.name = 'cow moss';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u, { uVeil: veil });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHg, vRm;' + HANG).replace('#include <skinning_vertex>', '#include <skinning_vertex>' + HANG_AT + '\nvRm = position; vHg = vec3(hang2.x, hang2.y, hang.y/max(hang2.w,.01));');
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= (1.-clamp(uVeil.w,0.,1.))*(1.-clamp(-uVeil.w,0.,1.)*max(smoothstep(1.1,1.4,vRm.y),smoothstep(1.05,1.3,vRm.z)));\n#include <opaque_fragment>').replace('#include <common>', '#include <common>\nvarying vec3 vHg, vRm; uniform vec4 uVeil;' + RAGGED).replace('#include <map_fragment>', `if(uVeil.w>1.5)discard; { vec4 c = texture2D(map, vMapUv, -1.); c.a = mossA(c.a, vMapUv, vHg.z); c.rgb *= (.55+.8*vHg.y)*mix(.45,1.1,smoothstep(0.,.5,vHg.z))*mix(.4,1.,vHg.x); diffuseColor *= c; diffuseColor.rgb *= .5*${FAR}*${KEEP('vRm')}; }`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= vHg.x*.8; reflectedLight.indirectSpecular *= .3; reflectedLight.directSpecular *= .3;'); };
  m.customProgramCacheKey = () => 'cow-moss'; m.userData.u = u;
  const d = m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: A.moss, alphaTest: 0.36, side: THREE.DoubleSide }); d.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHt;' + RAGGED).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a = mossA(texture2D(map, vMapUv).a, vMapUv, vHt);'); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHt; vec3 objectNormal;' + HANG).replace('#include <skinning_vertex>', '#include <skinning_vertex>\nobjectNormal = ((skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*vec4(normal,0.)).xyz;' + HANG_AT + '\nvHt = hang.y/max(hang2.w,.01);'); }; d.customProgramCacheKey = () => 'cow-moss-depth';
  return m;
}
function geometry(A) {
  if (A.geo) return A.geo; const { meta, buf } = A, T = { int16: Int16Array, int8: Int8Array, uint8: Uint8Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array }, get = k => new T[meta.arr[k][2]](buf, meta.arr[k][0], meta.arr[k][1]), S = 1 / 8192;
  const g = new THREE.BufferGeometry(), xyz = (a, k) => { const n = a.length / 4, o = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 4 + j] * k; return o; }, at = (q, n, a, k, norm) => q.setAttribute(n, new THREE.BufferAttribute(a, k, norm));
  at(g, 'position', xyz(get('pos'), S), 3); at(g, 'normal', get('nor'), 4, true); at(g, 'info', get('info'), 4, true); at(g, 'skinIndex', get('si'), 4); at(g, 'skinWeight', get('sw'), 4, true); g.setIndex(new THREE.BufferAttribute(get('idx'), 1));
  const p = xyz(get('cp'), S), n = get('cn'), ci = get('ci'), cw = get('cw'), cd = get('cd'), N = p.length / 3, head = meta.bones.findIndex(b => b[0] === 'neck2'), jaw = meta.bones.findIndex(b => b[0] === 'jaw'); let nv = 0, ni = 0; for (let i = 0; i < N; i++) { const s = cd[i * 6 + 5]; nv += (s + 1) * 2; ni += s * 6; }
  const P = new Float32Array(nv * 3), M = new Int8Array(nv * 4), I = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4), U = new Float32Array(nv * 2), H = new Float32Array(nv * 4), K = new Float32Array(nv * 4), F = new Uint16Array(ni); let v = 0, f = 0, sd = 9; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { const [L, w, st, kind, ao, seg] = cd.subarray(i * 6, i * 6 + 6), a = r() * PI * 2, c = r(), mir = r() < 0.5, cut = kind === 1 || st > 0.2 ? 1 : 0.55 + 0.45 * clamp(L / 0.6), up = ci[i * 4] >= head && ci[i * 4] <= jaw ? 1 : 0;
    for (let j = 0; j <= seg; j++) for (let k = 0; k < 2; k++) { P.set(p.subarray(i * 3, i * 3 + 3), v * 3); M.set(n.subarray(i * 4, i * 4 + 4), v * 4); I.set(ci.subarray(i * 4, i * 4 + 4), v * 4); W.set(cw.subarray(i * 4, i * 4 + 4), v * 4); const t = j / seg; U[v * 2] = (kind + (k !== +mir ? 0.985 : 0.015)) / 4; U[v * 2 + 1] = 1 - (0.004 + (kind === 1 ? 1 - cut * 0.95 + t * 0.9 * cut : t * cut * 0.985)); H.set([(k - 0.5) * w * (1 - 0.15 * t), t * L, a, st], v * 4); K.set([ao, c, up, L], v * 4); if (j && k) F.set([v - 3, v - 2, v - 1, v - 2, v, v - 1], f), f += 6; v++; } }
  const h = new THREE.BufferGeometry(); at(h, 'position', P, 3); at(h, 'normal', M, 4, true); at(h, 'uv', U, 2); at(h, 'hang', H, 4); at(h, 'hang2', K, 4); at(h, 'skinIndex', I, 4); at(h, 'skinWeight', W, 4, true); h.setIndex(new THREE.BufferAttribute(F, 1)); g.boundingSphere = h.boundingSphere = new THREE.Sphere(V(0, 1.5, 0.4), 3.5); return (A.geo = { hide: g, moss: h });
}

// ---------- pose ----------
const LEGS = ['HL', 'FL', 'HR', 'FR'], AMBLE = [0, 0.25, 0.5, 0.75], BOUND = [0, 0.46, 0.12, 0.58];   // hind foot first, then the fore foot on the same side: how anything heavy walks. Running, the pairs close up
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = Q(), _eu = new THREE.Euler();
const turn = (x, y, z, q = Q()) => q.setFromEuler(_eu.set(x, y, z, 'YXZ'));
// rotation that takes direction d0 (with something square to it, s0) to d1 (s1)
const basis = (d, s, m) => { _c.copy(s).addScaledVector(d, -s.dot(d)); if (_c.lengthSq() < 1e-8) _c.set(0, 0, 1).addScaledVector(d, -d.z); _c.normalize(); _d.crossVectors(d, _c); return m.makeBasis(d, _c, _d); };
const between = (d0, s0, d1, s1, q) => { basis(d0, s0, _m); basis(d1, s1, _n); return q.setFromRotationMatrix(_n.multiply(_m.transpose())); };
class CowBody {
  constructor(A, W) {
    this.W = W; this.group = new THREE.Group(); this.b = {}; this.rest = {}; this.par = {}; this.q = {}; this.p = {}; const list = [], G = geometry(A);
    for (const [n, par, p] of A.meta.bones) { const b = new THREE.Bone(); b.name = n; this.b[n] = b; this.par[n] = par; this.rest[n] = V(...p); this.q[n] = Q(); this.p[n] = V(...p); list.push(b); if (par) { this.b[par].add(b); b.position.copy(this.rest[n]).sub(this.rest[par]); } else b.position.copy(this.rest[n]); }
    this.names = A.meta.bones.map(b => b[0]); this.off = {}; for (const n of this.names) this.off[n] = this.b[n].position.clone();
    this.mat = hideMaterial(A); this.breath = this.mat.userData.breath; this.moss = mossMaterial(A); this.u = this.moss.userData.u; const depth = this.moss.userData.depth;
    this.mesh = new THREE.SkinnedMesh(G.hide, fogged(this.mat)); this.hair = new THREE.SkinnedMesh(G.moss, fogged(this.moss)); this.hair.customDepthMaterial = depth; this.mesh.customDepthMaterial = hideDepth();
    this.mesh.add(this.b.pelvis); this.mesh.updateMatrixWorld(true); const sk = new THREE.Skeleton(list); this.mesh.bind(sk, new THREE.Matrix4()); this.hair.bind(sk, new THREE.Matrix4());
    // The moon's shadows are drawn once and kept. A walking thing would leave its shadow standing there, so it casts none by the moon.
    for (const m of [this.mesh, this.hair]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const n = m.geometry.index.count; m.onBeforeShadow = (r, o, c, sc) => { if (sc.isOrthographicCamera) o.geometry.setDrawRange(0, 0); }; m.onAfterShadow = (r, o) => o.geometry.setDrawRange(0, n); this.group.add(m); }
    const R = this.rest, nose = V(0, -Math.sin(A.meta.pitch), Math.cos(A.meta.pitch)); this.nose = nose; this.crown = V(0, nose.z, -nose.y);
    this.leg = {}; for (const l of LEGS) { const j = [...'abcde'].map(c => R[l + c]), D = V().subVectors(j[4], j[0]), L0 = D.length(), u = D.clone().normalize(), w = V(0, 0, 1).addScaledVector(u, -u.z).normalize(), c = this.leg[l] = { L0, len: [], at: [], dir: [], w, sum: 0, x: j[4].x, z: j[4].z };
      j.forEach((p, i) => { const v = V().subVectors(p, j[0]); c.at.push([v.dot(u), v.dot(w)]); if (i) { const s = V().subVectors(p, j[i - 1]); c.len.push(s.length()); c.sum += s.length(); c.dir.push(s.normalize()); } }); }
    this.neck = [0, 1, 2, 3, 4].map(i => 'neck' + i).concat('head'); this.nl = this.neck.slice(1).map((n, i) => R[n].distanceTo(R['neck' + i])); this.nd = this.neck.slice(1).map((n, i) => V().subVectors(R[n], R['neck' + i]).normalize()); this.nt = this.nl.reduce((a, b) => a + b);
    this.pts = this.neck.map(n => R[n].clone()); this.qp = Array.from({ length: 5 }, () => [0, 0]);
    this.foot = {}; for (const l of LEGS) this.foot[l] = { p: V(), from: V(), to: V(), t: -1, dur: 1, lift: 0, high: 0.3, bow: 0, yaw: 0, yaw0: 0, load: 1, tip: 0 };
    Object.assign(this, { x: 0, y: 0, z: 0, yaw: 0, level: 0, vel: V(), speed: 0, gait: 0, t: Math.random() * 50, run: 0, yF: 0, yH: 0, bob: 0, bobV: 0, sway: 0, br: 0, brK: 1, still: 0, fold: 0, crouch: 0, jawK: 0, onStep: null });
    // what the mind asks for: where the back of the skull should be (group space), which way the nose points (world), how fast it follows
    this.want = { head: V(0, 1.3, 2.3), look: V(0, -0.8, 0.6), roll: 0, k: 2.2, jaw: 0.05 }; this.hp = V(0, 1.3, 2.3); this.hv = V(); this.look = V(0, -0.8, 0.6); this.roll = 0; this.head = V(); this.lag = V(); this.lagH = V(); this.pv = V(); this.ph = V(); this.bell = { x: 0, z: 0, vx: 0, vz: 0 }; this.inv = new THREE.Matrix4(); this.qi = Q();
  }
  toWorld(x, z, out) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return out.set(this.x + x * c + z * s, 0, this.z - x * s + z * c); }
  place(x, z, yaw, level = 0) { Object.assign(this, { x, z, yaw, level, speed: 0, run: 0, fold: 0, bob: 0, bobV: 0 }); this.vel.set(0, 0, 0); this.y = this.W.groundAt(x, z, level); for (const l of LEGS) { const F = this.foot[l]; F.t = -1; F.lift = F.tip = 0; F.load = 1; F.yaw = yaw; this.land(l, 0, 0, F.p); } this.yF = this.yH = null; this.hp.copy(this.want.head); this.hv.set(0, 0, 0); this.look.copy(this.want.look); this.pv.set(x, 0, z); this.ph.set(0, 0, 0); this.group.position.set(x, this.y, z); this.snap = true; }
  fx(l) { const x = this.leg[l].x * 0.92, a = this.astride || 0; return Math.sign(x) * Math.max(Math.abs(x), a); }     // astride: over the boards both feet of a pair stand beside them
  // Where foot l would like to come down, dx, dz further on: not in a trunk, not on you, on top of what is low.
  land(l, dx, dz, out) {
    const c = this.leg[l], W = this.W, p = W.G?.player?.pos; this.toWorld(this.fx(l), c.z, out); out.x += dx; out.z += dz; if (this.level) { out.y = W.groundAt(out.x, out.z, this.level); return out; }
    if (p && !this.free) { const ex = out.x - p.x, ez = out.z - p.z, d = Math.hypot(ex, ez) || 1e-3; if (d < 0.62) { out.x = p.x + ex / d * 0.62; out.z = p.z + ez / d * 0.62; } }
    let g = W.groundAt(out.x, out.z, 0), top = g; for (let k = 0; k < 2; k++) for (const q of W.around(out.x - 0.14, out.z - 0.14, out.x + 0.14, out.z + 0.14)) { if (!q.solid || q.y1 < g || q.y0 > g + 0.5) continue; if (q.y1 < g + 0.28) { top = Math.max(top, q.y1); continue; } const a = [out.x - q.x0, q.x1 - out.x, out.z - q.z0, q.z1 - out.z], j = a.indexOf(Math.min(...a)); if (a[j] < -0.14 || a[j] > 0.6) continue; if (j === 0) out.x = q.x0 - 0.15; else if (j === 1) out.x = q.x1 + 0.15; else if (j === 2) out.z = q.z0 - 0.15; else out.z = q.z1 + 0.15; }
    g = W.groundAt(out.x, out.z, 0); out.y = Math.max(g, Math.min(top, g + 0.28)); return out;
  }
  // how high the foot must come, and which way round, to get from a to b
  clear(F) { const W = this.W, a = F.from, b = F.to, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1e-3; F.high = lerp(0.22, 0.34, clamp(L)) + 0.1 * this.run; F.bow = 0; if (this.level) return; for (const c of W.around(Math.min(a.x, b.x) - 0.1, Math.min(a.z, b.z) - 0.1, Math.max(a.x, b.x) + 0.1, Math.max(a.z, b.z) + 0.1)) { if (!c.solid || c.y1 < a.y + 0.05 || c.y0 > a.y + 1.2) continue; const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, t = clamp(((cx - a.x) * dx + (cz - a.z) * dz) / (L * L)), ex = a.x + dx * t, ez = a.z + dz * t; if (ex < c.x0 - 0.1 || ex > c.x1 + 0.1 || ez < c.z0 - 0.1 || ez > c.z1 + 0.1) continue; if (c.y1 < a.y + 1.15) F.high = Math.max(F.high, c.y1 - Math.min(a.y, b.y) + 0.26); else { const side = (cx - a.x) * -dz + (cz - a.z) * dx > 0 ? -1 : 1; F.bow = side * ((c.x1 - c.x0) / 2 + 0.16); } } F.high = Math.min(F.high, 1.35); }
  step(dt) {
    const v = this.speed = Math.hypot(this.vel.x, this.vel.z), go = v > 0.06; this.run = damp(this.run, ss(2.2, 4.2, v), 3, dt); const r = this.run, L = 1.45 + 0.62 * Math.min(v, 5) + 0.3 * r, duty = lerp(0.77, 0.44, ss(0.6, 4.2, v)), fx = go ? this.vel.x / v : 0, fz = go ? this.vel.z / v : 0; this.duty = duty;
    if (go) this.gait = (this.gait + dt * v / L) % 1; let up = 0; for (const l of LEGS) if (this.foot[l].t >= 0) up++;
    LEGS.forEach((l, i) => { const F = this.foot[l], ph = (this.gait + 1 - lerp(AMBLE[i], BOUND[i], r)) % 1; if (this.fold > 0.5) { F.t = -1; F.lift = 0; return; }
      if (F.t < 0) { this.toWorld(this.fx(l), this.leg[l].z, _a); const err = Math.hypot(F.p.x - _a.x, F.p.z - _a.z), tw = Math.abs(wrap(this.yaw - F.yaw)), o = this.foot[l[0] + (l[1] === 'L' ? 'R' : 'L')], back = (F.p.x - _a.x) * fx + (F.p.z - _a.z) * fz;
        if (go ? (ph >= duty && back < 0.12) || err > L * 0.62 + 0.15 && o.t < 0 : (err > 0.34 || tw > 0.55) && !up) { F.t = 0; F.from.copy(F.p); F.yaw0 = F.yaw; F.dur = go ? clamp((1 - Math.max(ph, duty)) * L / v, 0.17, 1.15) : 0.95; const rem = F.dur, k = go ? L * duty * 0.5 : 0; this.land(l, this.vel.x * rem + fx * k, this.vel.z * rem + fz * k, F.to); this.clear(F); up++; } }
      if (F.t >= 0) { F.t += dt / F.dur; const q = clamp(F.t);
        if (q < 0.7 && go) { const rem = (1 - q) * F.dur, k = L * duty * 0.5; this.land(l, this.vel.x * rem + fx * k, this.vel.z * rem + fz * k, _b); F.to.lerp(_b, 1 - Math.exp(-9 * dt)); F.to.y = _b.y; }
        const s = ss(0.10, 0.93, q), h = ss(0, 0.32, q) * (1 - ss(0.62, 1, q)), dx = F.to.x - F.from.x, dz = F.to.z - F.from.z, D = Math.hypot(dx, dz) || 1; F.p.lerpVectors(F.from, F.to, s); const bw = F.bow * Math.sin(PI * s); F.p.x += -dz / D * bw; F.p.z += dx / D * bw; F.lift = F.high * h; F.yaw = F.yaw0 + wrap(this.yaw - F.yaw0) * s; F.tip = lerp(0.15, 1.0, h) * (1 - ss(0.5, 0.95, q)) - 0.22 * ss(0.55, 0.9, q) * (1 - ss(0.94, 1, q));
        if (F.t >= 1) { F.t = -1; F.lift = F.tip = 0; F.p.copy(F.to); F.yaw = this.yaw; this.bobV -= 0.16 + 0.12 * v; this.onStep?.(l, F.p, clamp(0.35 + v * 0.16)); } }
      F.load = damp(F.load, F.t >= 0 ? 0 : 1, 7, dt); });
  }
  update(dt) {
    dt = Math.min(dt, 0.05); this.t += dt; const W = this.W, w = this.want, t = this.t, g = this.group, p = this.p, q = this.q, off = this.off, Ft = this.foot, live = 1 - this.still; this.step(dt); const r = this.run, first = this.snap; this.snap = false;
    this.y = first ? W.groundAt(this.x, this.z, this.level) : damp(this.y, W.groundAt(this.x, this.z, this.level), 6, dt); g.position.set(this.x, this.y, this.z); g.rotation.set(0, this.yaw, 0); g.updateMatrix(); this.inv.copy(g.matrix).invert(); this.qi.copy(g.quaternion).invert();
    this.brP = ((this.brP || 0) + dt * (0.13 + 0.45 * r + 0.1 * this.brK) * lerp(1, 0.35, this.still)) % 1; const b = this.brP < 0.4 ? ss(0, 0.4, this.brP) : 1 - ss(0.45, 0.95, this.brP); this.br = damp(this.br, b * lerp(1, 0.4, this.still), 8, dt); this.breath.value = this.br * this.brK;
    // the weight hangs between the feet: each end of the back rides on its own pair, never higher than those legs reach
    this.bobV += (-this.bob * 95 - this.bobV * 11) * dt; this.bob = clamp(this.bob + this.bobV * dt, -0.12, 0.06); const beat = Math.sin(4 * PI * this.gait) * clamp(this.speed), low = -0.10 * r - this.crouch;
    const end = (a, z, k, was) => { let y = 0; for (const s of 'LR') y += (Ft[a + s].p.y - this.y) * 0.5; y += low + this.bob * k + beat * 0.02 * (a === 'F' ? 1 : -1) + (a === 'F' ? 1 : -1) * r * 0.07 * Math.sin(2 * PI * this.gait) + this.br * 0.008; if (this.fold > 0.5) y = -this.sink; else for (const s of 'LR') { const l = a + s, F = Ft[l], c = this.leg[l]; _a.copy(F.p); _a.y += 0.17 + F.lift; _a.applyMatrix4(this.inv); const hx = this.rest[l + 'a'].x - _a.x, hz = this.rest[l + 'a'].z - _a.z, m = c.sum * 0.992; y = Math.min(y, _a.y + Math.sqrt(Math.max(0.2, m * m - Math.min(hx * hx + hz * hz, 2.4))) - this.rest[l + 'a'].y + (F.t >= 0 ? 0.12 : 0.01)); } return first || was === null ? y : damp(was, y, 11, dt); };
    this.yF = end('F', 0.74, 1, this.yF); this.yH = end('H', -1, 0.7, this.yH); const load = (Ft.FL.load + Ft.HL.load - Ft.FR.load - Ft.HR.load) * 0.5; this.sway = damp(this.sway, load * 0.05 * (1 - r), 3.2, dt);   // leans over the feet that carry it
    const pit = -Math.atan2(this.yF - this.yH, 1.75), rol = -this.sway * 0.9, tw = (Ft.FL.load - Ft.FR.load) * 0.03; p.pelvis.set(off.pelvis.x + this.sway + 0.006 * Math.sin(t * 0.7) * live, off.pelvis.y + this.yH, off.pelvis.z); turn(pit - 0.05 * r * Math.sin(2 * PI * this.gait), -tw, rol + (Ft.HR.load - Ft.HL.load) * 0.035, q.pelvis); const bend = this.bend = damp(this.bend || 0, clamp(this.yv || 0, -0.5, 0.5) * 0.35, 2.5, dt);
    const kid = (n, a = this.par[n]) => p[n].copy(off[n]).applyQuaternion(q[a]).add(p[a]); kid('loin'); turn(pit, bend * 0.5, rol * 0.8, q.loin); kid('chest'); turn(pit + 0.06 * r * Math.sin(2 * PI * this.gait), bend + tw, rol * 0.6 + (Ft.FR.load - Ft.FL.load) * 0.03, q.chest);
    // legs: five joints where a cow has four. The chain keeps the zigzag of the rest pose and folds or straightens between hip and foot
    for (const l of LEGS) {
      const F = Ft[l], c = this.leg[l], fore = l[0] === 'F', sg = l[1] === 'L' ? 1 : -1; let root = 'pelvis';
      _a.copy(F.p); _a.y += F.lift; _a.applyMatrix4(this.inv); const dy = wrap(F.yaw - this.yaw), fz = _a.z - c.z; let tip = F.tip; if (F.t < 0 && !this.fold) { F.roll = damp(F.roll || 0, clamp(-fz * 0.9 - 0.28, 0, 0.75) * clamp(this.speed * 3), 14, dt); tip = F.roll; } else F.roll = tip * 0.6;
      const ca = Math.cos(tip), sa = Math.sin(tip), fw = -0.09 * ca + 0.17 * sa + 0.09, h = 0.17 * ca + 0.09 * sa; const T = _e.set(_a.x + Math.sin(dy) * fw, _a.y + h, _a.z + Math.cos(dy) * fw);   // rolls over the toe
      if (fore) { root = 'scap' + l[1]; kid(root); p[root].y += 0.045 * F.load - 0.02; q[root].copy(q.chest).multiply(turn(clamp(-fz * 0.16, -0.14, 0.16), 0, 0, _q)); } const hip = kid(l + 'a', root);
      _b.subVectors(T, hip); let D = clamp(_b.length(), 0.35, c.sum * 0.997); const u = V().copy(_b).normalize(), pole = V(this.fold * sg * (fore ? 1.1 : 1.4) + sg * 0.05, this.fold * 0.7, 1).addScaledVector(u, -(this.fold * sg * (fore ? 1.1 : 1.4) + sg * 0.05) * u.x - this.fold * 0.7 * u.y - u.z).normalize();
      const Z = this.qp, k = D / c.L0, sq = clamp((c.sum - D) / (c.sum - c.L0), 0.02, 3.4); for (let i = 0; i < 5; i++) { Z[i][0] = c.at[i][0] * k; Z[i][1] = c.at[i][1] * Math.sqrt(sq); }
      for (let n = 0; n < 9; n++) { Z[4][0] = D; Z[4][1] = 0; for (let i = 3; i >= 0; i--) pull(Z[i + 1], Z[i], c.len[i]); Z[0][0] = Z[0][1] = 0; for (let i = 1; i < 5; i++) pull(Z[i - 1], Z[i], c.len[i - 1]); }
      for (let i = 0; i < 4; i++) { const n = l + 'abcd'[i]; _a.copy(u).multiplyScalar(Z[i + 1][0] - Z[i][0]).addScaledVector(pole, Z[i + 1][1] - Z[i][1]).normalize(); if (i) p[n].copy(hip).addScaledVector(u, Z[i][0]).addScaledVector(pole, Z[i][1]); between(c.dir[i], c.w, _a, pole, q[n]); }
      p[l + 'e'].copy(hip).addScaledVector(u, Z[4][0]).addScaledVector(pole, Z[4][1]); turn(tip, dy, 0, q[l + 'e']);
    }
    // neck and skull. The skull is what moves on purpose; the neck follows it like a rope with bones in it
    const hs = this.speed; _a.copy(w.head); _a.y += lerp(this.yF, 0, this.headFree || 0); if (hs > 0.1) { _a.z += 0.10 * Math.sin(4 * PI * this.gait + 0.6) * (1 - r * 0.4); _a.y += 0.06 * Math.sin(4 * PI * this.gait + 1.9) + 0.22 * r * Math.sin(2 * PI * this.gait); } _a.x += 0.02 * Math.sin(t * 0.53) * live; const N0 = kid('neck0', 'chest'); _b.subVectors(_a, N0); const R = this.nt * 0.985; if (_b.length() > R) _a.copy(N0).addScaledVector(_b, R / _b.length());
    if (first) { this.hp.copy(_a); this.hv.set(0, 0, 0); } else { const k = w.k * w.k; this.hv.addScaledVector(_b.subVectors(_a, this.hp), k * dt).multiplyScalar(Math.exp(-1.7 * w.k * dt)); this.hp.addScaledVector(this.hv, dt); } _b.subVectors(this.hp, N0); if (_b.length() > this.nt * 0.995) this.hp.copy(N0).addScaledVector(_b, this.nt * 0.995 / _b.length());
    this.look.lerp(_b.copy(w.look), 1 - Math.exp(-w.k * 1.2 * dt)); if (this.look.lengthSq() < 1e-4) this.look.set(0, -0.1, 1); this.roll = damp(this.roll, w.roll, w.k, dt); const nose = V().copy(this.look).normalize().applyQuaternion(this.qi);
    const P = this.pts, n = 5, up = V(0, 1, 0).applyQuaternion(q.chest), fr = V(0, 0, 1).applyQuaternion(q.chest); _d.copy(N0).addScaledVector(fr, 0.55).addScaledVector(up, 0.02 + 0.32 * ss(0.2, -0.9, this.hp.y - N0.y) + 0.5 * ss(0.2, 1.4, this.hp.y - N0.y)); const pre = _e.copy(this.hp).addScaledVector(nose, -0.45);   // it comes into the skull from behind
    for (let i = 0; i <= n; i++) { const s = i / n, a = 1 - s; P[i].set(0, 0, 0).addScaledVector(N0, a * a * a).addScaledVector(_d, 3 * a * a * s).addScaledVector(pre, 3 * a * s * s).addScaledVector(this.hp, s * s * s); }
    for (let k = 0; k < 10; k++) { P[n].copy(this.hp); for (let i = n - 1; i >= 0; i--) rope(P[i + 1], P[i], this.nl[i]); P[0].copy(N0); for (let i = 1; i <= n; i++) rope(P[i - 1], P[i], this.nl[i - 1]); }
    const side = V(1, 0, 0).applyQuaternion(q.chest), hx = V().crossVectors(Y, nose); if (hx.lengthSq() < 0.05) hx.copy(side); hx.normalize().applyAxisAngle(nose, this.roll); between(this.nose, X, nose, hx, q.head);
    for (let i = 0; i < n; i++) { const m = 'neck' + i; p[m].copy(P[i]); _a.subVectors(P[i + 1], P[i]).normalize(); side.addScaledVector(_a, -side.dot(_a)).normalize(); const s2 = _b.copy(side).lerp(hx, i * i / 26).clone(); between(this.nd[i], X, _a, s2, q[m]); } p.head.copy(P[n]);
    this.jawK = damp(this.jawK, w.jaw + 0.015 * Math.sin(t * 1.7) * live, 7, dt); kid('jaw', 'head'); q.jaw.copy(q.head).multiply(_q.setFromAxisAngle(X, this.jawK));
    // the bell and everything that hangs: slower than what it hangs from
    kid('bell', 'neck3'); const wx = p.bell.x, wy = p.bell.z; if (first || !(dt > 0)) { this.lb = [wx, wy]; this.lv = [0, 0]; } const vx = (wx - this.lb[0]) / dt + 0, vz = (wy - this.lb[1]) / dt, ax = clamp((vx - this.lv[0]) / dt, -14, 14), az = clamp((vz - this.lv[1]) / dt, -14, 14); this.lb = [wx, wy]; this.lv = [vx, vz]; const B = this.bell; B.vx += (-B.x * 52 - B.vx * 1.3 - ax * 4) * dt; B.vz += (-B.z * 52 - B.vz * 1.3 - az * 4) * dt; B.x = clamp(B.x + B.vx * dt, -0.7, 0.7); B.z = clamp(B.z + B.vz * dt, -0.7, 0.7); turn(-B.z, 0, B.x, q.bell);
    _a.set((this.x - this.pv.x) / dt, 0, (this.z - this.pv.z) / dt).applyQuaternion(this.qi); this.pv.set(this.x, 0, this.z); if (first) _a.set(0, 0, 0); this.lag.lerp(_b.copy(_a).multiplyScalar(-0.16).add(_c.set(this.sway * 3 + 0.05 * beat, 0.02 * beat, 0)), 1 - Math.exp(-3.5 * dt)); _b.copy(this.hp).sub(this.ph).divideScalar(dt); if (first) _b.set(0, 0, 0); this.ph.copy(this.hp); _a.add(_b).multiplyScalar(-0.22); _a.clampLength(0, 1.1); this.lagH.lerp(_a, 1 - Math.exp(-4 * dt)); this.u.uLag.value.copy(this.lag).clampLength(0, 0.8); this.u.uLagH.value.copy(this.lagH); this.u.uT.value = t * 0.8;
    const sw = Math.sin(t * 0.61) * 0.12 * live + Math.max(0, Math.sin(t * 0.23)) ** 9 * Math.sin(t * 3.1) * 0.4 * live; for (let i = 0; i < 3; i++) { const m = 'tail' + i; kid(m); turn(pit * 0.5 + 0.7 * r * (1 - i * 0.2) + this.fold * 0.4, 0, sw * (1 + i * 0.6) + this.sway, q[m]); }
    for (const m of this.names) { const a = this.par[m], o = this.b[m]; if (a) { _q.copy(q[a]).invert(); o.position.subVectors(p[m], p[a]).applyQuaternion(_q); o.quaternion.multiplyQuaternions(_q, q[m]); } else { o.position.copy(p[m]); o.quaternion.copy(q[m]); } }
    g.updateMatrixWorld(true); this.head.copy(nose).multiplyScalar(0.36).add(this.hp).applyMatrix4(g.matrixWorld);
  }
}
const pull = (a, b, L) => { let x = b[0] - a[0], y = b[1] - a[1]; const d = Math.hypot(x, y) || 1e-6; b[0] = a[0] + x / d * L; b[1] = a[1] + y / d * L; }, rope = (a, b, L) => { _a.subVectors(b, a); b.copy(a).addScaledVector(_a, L / (_a.length() || 1e-6)); };

// ---------- mind ----------
// neck poses: back of the skull in body space [x, y, z], how far down the nose points (radians)
const CARRY = { walk: [0, 1.62, 2.42, 0.95], graze: [0, 0.98, 2.02, 1.25], high: [0, 1.95, 2.2, 1.35], listen: [0, 2.0, 2.45, 0.35], run: [0, 2.05, 2.6, 0.35] };
const EARS = 60;    // metres away at which it just hears a noise of 1
export class Cow extends Hunter {
  static load(out) { const tl = new THREE.TextureLoader(), A = out.cow = {}, tex = (k, f, srgb, rep = true) => async () => { const t = await tl.loadAsync(DIR + f + '.webp'); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; A[k] = t; };
    return [async () => { A.meta = await fetch(DIR + 'body.json').then(r => r.json()); }, async () => { A.buf = await fetch(DIR + 'body.bin').then(r => r.arrayBuffer()); }, tex('bark', 'bark', true), tex('barkN', 'bark-n'), tex('hide', 'hide'), tex('moss', 'moss', true, false)]; }
  constructor(scene, assets, world) {
    super(scene, assets, world, 'cow'); const b = this.body = new CowBody(assets.woods.cow, world); scene.remove(this.group); this.group = b.group; this.group.name = 'hunter cow'; this.group.visible = false; scene.add(this.group);
    Object.assign(this, { mode: 'walk', quiet: 0, over: false, noise: null, was: 0, way: 0, wantV: 0, v: 0, tg: { x: 0, z: 0 }, tm: 0, next: 9, grabTime: 1.2, shown: false, stuck: 0, scan: 0, rust: 0, lure: 0 }); b.onStep = (l, p, k) => this.stepped(l, p, k); b.place(0, 0, 0); b.update(1 / 60);
  }
  snd(name, o = {}) { return this.G?.audio?.play?.(name, { pos: this.head.clone(), ...o }); }
  stepped(l, p, k) {
    const G = this.G; if (!G || this.pos.level) return; const d = this.distance(), W = this.world; const fast = this.v > 2.8; if (l === 'FL') this.stride = (this.stride ?? 1) - 1;
    if (l === 'FL' && this.stride <= 0) { this.stride = fast ? 1 : Math.random() < 0.5 ? 2 : 3; this.snd('cow_step', { pos: p.clone(), gain: 0.5 + k, rate: rnd(0.9, 1.08) }); } if (Math.random() < (fast ? 0.12 : 0.05)) this.snd(Math.random() < 0.25 + k * 0.3 ? 'branch' : 'twig', { pos: p.clone(), gain: 0.35 + 0.5 * k });   // few and heavy: what is not heard is what one listens for W.landscape?.rustle?.(p.x, p.z, 0.4 + 0.6 * k);
    if (d < 13 && G.fx && !G.settings?.calm) G.fx.shake = Math.max(G.fx.shake || 0, (1 - d / 13) * (0.05 + 0.24 * k * k));
    if (l[0] === 'F' && this.rings && this.quiet > (this.gap ?? 2)) { this.gap = fast ? rnd(0.7, 1.4) : Math.random() < 0.2 ? rnd(1.2, 2) : rnd(2, 5); this.ring(0.6 + k * 0.5); }    // the bell answers a fore foot, now and then
  }
  ring(k = 1) { const d = this.distance(); this.body.bell.vx += rnd(-1.6, 1.6); this.body.bell.vz += rnd(0.6, 1.8); this.snd(d > 24 ? 'bell_far' : 'bell', { pos: this.body.p.bell.clone().applyMatrix4(this.group.matrixWorld), gain: k, rate: rnd(0.97, 1.02) }); this.quiet = 0; }

  // ---- called by the story
  appear(x, z, { yaw, level = 0, pose = 'stand', exact = false } = {}) {
    const b = this.body, W = this.world, back = pose === 'back'; this.G = W.G || this.G; this.pos.x = x; this.pos.z = z; this.pos.level = level; let yw = yaw ?? this.toPlayer() + (back ? PI : level === -1 ? 0 : pose === 'stand' ? 0.9 : pose === 'far' || pose === 'graze' ? 1.25 : pose === 'cross' ? PI / 2 : 0); b.free = false; b.headFree = 0; b.still = pose === 'stand' ? 0.8 : 0.2; this.end = null; b.want.jaw = 0.05; b.want.roll = 0; b.want.k = 2; this.origin = { x, z }; this.gone = 0; this.lie = null; this.yaw0 = yw; this.rev = false; this.last = null; this.out = null; this.met = false;
    b.astride = 0; this.bt = this.swell = 0;
    if (pose === 'over') { const p = W.G.player.pos, L = W.plan, q = L.trail(x, z), a = L.at(q.s); if (q.d < 1.5 && yaw === undefined) { const k = (p.x - x) * a.dx + (p.z - z) * a.dz < 0 ? -1 : 1; yw = this.yaw0 = Math.atan2(a.dx * k, a.dz * k); } b.astride = 0.5; }      // where the story puts it, along the boards, and the boards between its feet
    if (pose === 'window') { const q = this.atWindow(); if (q) { x = q.x; z = q.z; yw = this.yaw0 = q.yaw; } }
    else if (!level && !exact && (pose === 'stand' || pose === 'far' || pose === 'graze' || pose === 'peek')) { const q = this.better(x, z, yw); if (q) { x = q.x; z = q.z; yw = q.yaw; } } this.origin = { x, z };
    if (pose === 'pen') { const P = W.plan.PENS.reduce((a, q) => Math.abs((q.x0 + q.x1) / 2 - x) < Math.abs((a.x0 + a.x1) / 2 - x) ? q : a); yw = PI / 2; x = (P.x0 + P.x1) / 2 - 0.02 * Math.sin(yw); z = P.z0 + 0.43; level = this.pos.level = -1; this.lie = P; }
    this.pose = pose; this.state = 'stand'; this.active = true; this.age = 0; this.seen = 0; this.grabbing = false; this.group.visible = true; this.mode = 'walk'; this.rings = pose === 'cross'; this.v = this.wantV = 0; this.way = this.yaw = yw; this.look0 = null; this.scan = rnd(0, 9); this.over = pose === 'over'; this.aim(pose === 'pen' ? [0.1, 1.5, 0.1, 0.1] : CARRY[{ stand: 'high', back: 'high', far: 'high', cross: 'walk', graze: 'graze', over: 'high', peek: 'high' }[pose] || 'walk']);
    b.place(x, z, yw, level); b.crouch = level === -1 && !this.lie ? 1.12 : 0; if (this.lie) this.layDown(); this.posed(0); b.hp.copy(b.want.head); b.look.copy(b.want.look); this.group.scale.set(1, 1, 1); b.update(1 / 60); this.sync(); return this;
  }
  hunt(p = 0.3) { this.pressure = p; if (!this.active || this.state === 'grab') return this; if (this.state !== 'hunt') { this.state = 'hunt'; this.shown = false; this.runner = false; this.gloom = 0; this.onto = false; this.away = this.rest = 0; this.setMode('walk'); this.next = rnd(5, 9); this.noise = null; this.rings = true; this.body.fold = 0; this.body.still = 0.2; if (this.pos.level === -1 && this.lie) { this.lie = null; this.body.place(this.body.x, this.body.z, this.yaw, -1); this.body.crouch = 1.12; } } return this; }
  leave() { if (!this.active || this.state === 'grab') return; this.runner = false; this.state = 'leave'; this.rings = true; this.over = false; this.gone = 0; this.body.still = 0.2; const p = this.world.G.player.pos, b = this.body, a = Math.atan2(b.x - p.x, b.z - p.z); this.tg = { x: b.x + Math.sin(a) * 60, z: b.z + Math.cos(a) * 60 }; }
  // It is never taken away while you look: at the window the light goes first, and it goes in that dark
  despawn() {
    const G = this.G, p = G?.player; if (this.active && this.pose === 'window' && this.state === 'stand' && p?.alive && !p.frozen && !p.pos.level && G.phase === 'home' && this.distance() < 34) { this.passOut(); return; }
    super.despawn(); this.runner = false; this.shine(); this.over = this.rings = false; this.mode = 'walk'; }
  passOut() { this.out ||= { t: 0 }; }
  // a noise somewhere else. Loud enough, and it goes there, and forgets about you for a while
  hear(pos, loud) {
    if (this.state !== 'hunt') return; const b = this.body, d = Math.hypot(pos.x - b.x, pos.z - b.z), p = this.world.G.player.pos; if (d > loud * EARS * 1.5) return;
    if (Math.hypot(pos.x - p.x, pos.z - p.z) < 1.3) return this.heard(loud, this.mode === 'listen' ? 1 : 0.4);
    this.noise = { x: pos.x, z: pos.z, age: 0 }; this.lure = 9; this.seen *= 0.3; this.tg = { x: pos.x, z: pos.z }; this.over = false; if (this.mode === 'listen') { this.setMode('charge'); this.fast = 2.6 + 2 * loud; } else { this.setMode('walk'); this.next = 99; }
  }
  // ---- senses
  heard(n, k = 1) { // a noise you made just now, n loud, with the ears k open
    const p = this.G.player.pos, d = this.near(p), R = n * EARS * (0.7 + 0.6 * this.pressure) * k; if (d > R) return 0; const s = 1 - d / R; this.noise = { x: p.x, z: p.z, age: 0 }; if (this.lure > 0) this.lure -= 1.2; return s;
  }
  near(p) { const b = this.body, f = clamp((p.x - b.x) * Math.sin(b.yaw) + (p.z - b.z) * Math.cos(b.yaw), -0.9, 1.5); return Math.hypot(p.x - b.x - Math.sin(b.yaw) * f, p.z - b.z - Math.cos(b.yaw) * f); }   // from the nearest part of it
  listenTo(dt, open) {
    const P = this.G.player, n = P.noise || 0; let jump = 0; if (n > 0.02) this.last = { x: P.pos.x, z: P.pos.z }; if (n > this.was + 0.012) { const s = this.heard(n, open); if (s > 0) { jump = s; this.seen += open > 0.8 ? 0.36 + 0.8 * s : 0.12 * s; } } this.was = n; if (this.noise) this.noise.age += dt;
    // breath: calm breath only from right under its nose, and that alone never gives you away; panting carries
    if (!P.breathHeld) { const pant = clamp(1 - (P.stamina ?? 1)) * 0.17, d = this.head.distanceTo(P.eye), R = (0.014 + pant) * EARS * (0.7 + 0.6 * this.pressure); if (d < R && open > 0.8) { const s = 1 - d / R; if (pant > 0.03) this.seen += (0.12 + 0.75 * s) * dt; else if (this.seen < 0.72) this.seen += 0.16 * dt; if (pant > 0.03 && s > 0.2) this.noise = { x: P.pos.x, z: P.pos.z, age: 0 }; } }
    this.seen = clamp(this.seen - dt * (this.mode === 'listen' ? 0.05 : 0.12), 0, 1); return jump;
  }
  setMode(m) { this.mode = m; this.tm = 0; this.stuck = 0; if (m !== 'show') this.rev = false; }
  update(dt, t, G) {
    this.G = G; if (!this.active) return; dt = Math.min(dt, 0.05); this.age += dt; this.quiet += dt; this.tm += dt; this.lure = Math.max(0, this.lure - dt);
    if (this.state === 'hunt') this.think(dt); else if (this.state === 'leave') this.going(dt); else if (this.state === 'grab') this.seize(dt); else this.posed(dt);
    if (!this.active) return; if (this.state !== 'grab') this.move(dt); const b = this.body; this.group.scale.set(1, 1, 1); b.update(dt); this.sync(); this.rust -= dt; if (this.rust < 0 && this.v > 0.3) { this.rust = 0.35; const k = clamp(this.v / 3, 0.25, 1); this.world.landscape?.rustle?.(this.head.x, this.head.z, k); this.world.landscape?.rustle?.(b.x, b.z, k * 0.8); if (this.v > 2.4) Math.random() < 0.35 && this.snd(Math.random() < 0.3 ? 'bough' : 'brush_big', { gain: 0.9 }); else if (Math.random() < 0.04) this.snd('brush', { gain: 0.5 }); }
  }
  // The torch in the hand meets the line of sight at whatever is in front of it. This small box tells it that the skull is there, so the beam falls on the face.
  shine() { const p = this.world.G?.player, h = this.head, W = this.world, c = this.box ||= { solid: false, light: true, sight: false, on: true, tag: 'cow' }; for (const l of this.cells ||= []) { const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); } this.cells.length = 0; if (!this.active || !p || h.distanceTo(p.eye) > 3) return; const r = 0.2; Object.assign(c, { x0: h.x - r, x1: h.x + r, y0: h.y - r * 1.3, y1: h.y + r * 1.3, z0: h.z - r, z1: h.z + r }); for (let i = Math.floor(c.x0 / 4); i <= Math.floor(c.x1 / 4); i++) for (let k = Math.floor(c.z0 / 4); k <= Math.floor(c.z1 / 4); k++) { const n = (i + 512) * 1024 + k + 512; let l = W.grid.get(n); if (!l) W.grid.set(n, l = []); l.push(c); this.cells.push(l); } }
  // the broken antlers last until nobody is looking; the light and the colour only as long as the meeting
  firstLook() { const f = first.value, on = this.active && this.mode === 'show' && this.state === 'hunt', C = this.G?.camera; if (on) f.x = 1; else if (f.x && (!this.active || this.state !== 'hunt' || this.mode === 'bar' || !this.watched(this.G))) f.x = 0; f.y = on ? 1 : 0; if (on && C) { _a.copy(this.head).applyMatrix4(C.matrixWorldInverse); f.z = clamp(Math.hypot(_a.x, _a.y) / Math.max(0.5, -_a.z), 0.03, 0.6); } }
  hide() { this.firstLook(); const v = veil.value, d = this.distance(), w = this.flat(); v.w = w ? 2 : this.pose === 'over' && this.state === 'stand' ? -ss(2.3, 3.6, d) : this.mode === 'show' && this.state === 'hunt' ? 1 : this.mode === 'walk' && this.state === 'hunt' && this.gloom > 0 ? clamp(this.gloom / 1.5) : 0; v.x = this.pos.level || this.pose === 'over' && this.state === 'stand' ? 0 : w ? 1 : 1 - ss(12, 14.5, d); const back = this.mode === 'show' && this.part === 'back' && this.state === 'hunt' ? ss(0.25, 1.1, this.tm) : 0; v.y = 1 - 0.95 * back; const show = this.mode === 'show' && this.state === 'hunt'; if (this.mode === 'show' && this.part === 'come' && this.state === 'hunt') { const b = this.body, M = this.mark; v.y = 0.05 + 0.95 * ss(-3, -1.3, (b.x - M.x) * Math.sin(M.yaw) + (b.z - M.z) * Math.cos(M.yaw)); } if (show) v.y *= 0.82; v.z = v.y; if (this.mode === 'bar' && this.state === 'hunt') { v.y = ss(0.2, 1.6, this.tm); v.z = v.y; v.w = 1; } if (w) { v.y = v.z = 0; v.x = MID - (this.slid || 0) / BIG; } if (this.mode === 'walk' && this.state === 'hunt' && this.gloom > 0) { const g = clamp(this.gloom / 3); v.y = 1 - 0.92 * g; v.z = v.y; } }
  sync() { const b = this.body; Object.assign(this.pos, { x: b.x, y: b.y, z: b.z }); this.yaw = b.yaw; this.head.copy(b.head); if (this.flat()) this.press(); this.hide(); this.shine(); }
  place() {}

  think(dt) {
    const G = this.G, P = G.player.pos, b = this.body, pr = this.pressure, d = this.near(P); if (this.runner && this.mode !== 'bar' && this.mode !== 'charge') this.runner = false;
    this.walked = G.player.moving > 0.12 ? 0 : (this.walked || 0) + dt; b.brK = 1;
    if (this.mode === 'walk') {
      this.rings = true; const s = this.listenTo(dt, 0.4), at = this.noise && this.noise.age < 26 ? this.noise : null; this.next -= dt; this.over = false;
      if (s > 0 && !this.lure && (d < lerp(9, 17, pr) || G.player.running) && this.tm > (d < 3 ? 2.2 : 5) && !(this.away > 3 && d > 3) && d < 30) this.next = Math.min(this.next, 0.35);      // that was close: it stops
      this.gloom = Math.max(0, (this.gloom || 0) - dt); this.away = Math.max(0, (this.away || 0) - dt); this.rest = Math.max(0, (this.rest || 0) - dt); if (this.lure > 0) { this.onto = false; this.away = 0; } if (this.away > 0 && Math.hypot(this.tg.x - b.x, this.tg.z - b.z) < 1.4) this.away = 0;
      if (!(this.away > 0) && (this.tm - (this.pick ?? -9) > 5 || this.tm < dt * 1.5 || Math.hypot(this.tg.x - b.x, this.tg.z - b.z) < 1.4)) { this.pick = this.tm; if (this.lure > 0 && at) this.tg = { x: at.x, z: at.z }; else { const o = at || P, r = at ? lerp(7, 1.2, pr) : lerp(15, 4.5, pr), a = Math.random() * 6.28; this.tg = { x: o.x + Math.sin(a) * r, z: o.z + Math.cos(a) * r }; this.onto = pr > 0.45 && !(this.rest > 0) && d < 11 && this.walked > 2.5 && Math.random() < 0.25 + 0.6 * pr; } }
      if (this.onto) { const a = Math.atan2(P.x - b.x, P.z - b.z), e = Math.hypot(P.x - b.x, P.z - b.z); this.tg = { x: P.x, z: P.z }; if (e < 8 && !s) this.next = Math.max(this.next, 1); if (this.walked < 0.5 || this.stuck > 3) this.onto = false; else if (e < 2.45) { this.onto = false; this.next = 0; this.over = true; this.rest = lerp(75, 28, pr); } }     // comes on over somebody who stands still, without knowing
      this.wantV = d > 28 ? 2.8 : d > 14 ? lerp(1.9, 2.5, pr) : this.lure > 0 ? 1.7 : lerp(0.75, 1.05, pr); if (d > 52 && !this.watched(G)) this.closer(P);
      this.nod(dt, 'walk'); if (this.next <= 0 || (this.lure > 0 && Math.hypot(this.tg.x - b.x, this.tg.z - b.z) < 2)) { if (this.lure > 0) this.lure = 0; this.settle(); }
    } else if (this.mode === 'listen') {
      this.rings = false; this.wantV = 0; this.next -= dt; const open = this.v < 0.15 ? 1 : 0.5, s = this.listenTo(dt, open); b.still = damp(b.still, 0.9, 3, dt);
      if (s > 0) { this.next = Math.max(this.next, 3); this.turnTo = this.noise; this.snd('cow_breath', { gain: 0.25 + 0.4 * s }); }
      this.harken(dt, d); if (this.seen >= 1) { this.setMode('charge'); this.fast = lerp(3.7, 5, pr); this.seen = 1; this.over = false; b.still = 0; this.snd('cow_low', { gain: 1 }); this.tg = { x: P.x, z: P.z }; return; }
      if (this.next <= 0) { this.snd('cow_breath', { gain: 0.9 }); b.brK = 2; b.still = 0.1; this.setMode('walk'); this.pick = null; this.next = rnd(0.75, 1.3) * lerp(17, 7.5, pr); this.turnTo = null; if (this.over || d < 3) { const a = b.yaw + rnd(-0.4, 0.4); this.tg = { x: b.x + Math.sin(a) * 14, z: b.z + Math.cos(a) * 14 }; this.away = 11; this.onto = false; this.next = Math.max(this.next, 9); this.noise = null; } this.over = false; }
    } else if (this.mode === 'show') this.showing(dt, d); else if (this.mode === 'bar') this.barring(dt, G.player.moving > 0.35 && G.player.stance === 'stand' && !G.player.hidden); else if (this.mode === 'charge') {
      // deaf from its own noise: it goes for the last place it heard you, and whoever steps aside without a sound is passed by
      this.rings = true; const s = this.listenTo(dt, 0.5); if (this.noise && !this.lure) this.tg = { x: this.noise.x, z: this.noise.z }; this.seen = Math.max(this.seen, this.lure > 0 ? 0 : 0.9 - this.tm * 0.03); const e = Math.hypot(this.tg.x - b.x, this.tg.z - b.z);
      this.wantV = this.tm < 0.35 ? 0 : this.fast; this.nod(dt, 'run'); b.want.k = 5; if (!this.lure && this.tm > 0.35 && this.near(P) < (this.noise?.age < 0.7 ? 1.35 : 1.05) && this.fore(P) > -1.1) return this.catch();
      if (e < 1.5 && this.tm > 0.9 || this.tm > 11) { this.settle(); this.next = rnd(3.2, 5.5); this.seen = Math.min(this.seen, 0.5); this.snd('cow_breath', { gain: 0.8 }); }
    }
  }
  // How much of it shows from where the player stands, if it stood there: [head, trunk 0..3, legs 0..4]. A head alone over the undergrowth is not worth showing.
  shows(x, z, yaw) {
    const W = this.world, P = W.G.player, e = P.eye, s = Math.sin(yaw), c = Math.cos(yaw), see = (f, h) => { const X = x + s * f, Z = z + c * f, Y = W.groundAt(X, Z) + h; for (const k of [0.35, 0.6, 0.8, 0.93]) if (W.groundAt(lerp(e.x, X, k), lerp(e.z, Z, k)) + 0.12 > lerp(e.y, Y, k)) return 0; return W.blocked(e.x, e.y, e.z, X, Y, Z, 'sight') ? 0 : 1; };
    return [see(1.9, 1.9), see(0.65, 2.2) + see(-0.1, 1.95) + see(-0.8, 2.1), see(0.7, 0.9) + see(0.7, 0.35) + see(-0.75, 0.9) + see(-0.75, 0.35)];
  }
  // Asked to stand where trunks or undergrowth leave only its head: a step or two aside there is a place where all of it shows. null if the place is good, or nobody is looking that way.
  better(x, z, yaw) {
    const W = this.world, p = W.G?.player; if (!p || p.pos.level) return null; const dx = x - p.pos.x, dz = z - p.pos.z, D = Math.hypot(dx, dz) || 1; if (D > 24 || D < 4 || -(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / D < 0.6) return null;
    const rate = ([h, t, l]) => h * 1.5 + t + l * 0.75, now = this.shows(x, z, yaw); if (now[0] && now[1] > 1 && now[2] > 1) return null; let top = rate(now) + 0.5, best = null, a0 = Math.atan2(dx, dz);
    for (const r of [0, 1.2, 2.4, 3.6]) for (let i = 0; i < (r ? 8 : 1); i++) for (const y of [yaw, a0 + PI / 2 + 0.35, a0 - PI / 2 - 0.35]) {
      const X = x + Math.sin(i * PI / 4) * r, Z = z + Math.cos(i * PI / 4) * r, s = Math.sin(y), c = Math.cos(y); if (Math.hypot(X - p.pos.x, Z - p.pos.z) < Math.min(D - 0.8, 9) || W.plan.inCabin(X, Z, 3)) continue; const h = W.groundAt(X, Z) + 1.35; let ok = true; for (const w of [-0.3, 0.3]) if (W.ray(X - s * 1.1 + c * w, h, Z - c * 1.1 - s * w, s, 0, c, 3.3, 'solid')) { ok = false; break; } if (!ok) continue;
      const k = rate(this.shows(X, Z, y)) - r * 0.25; if (k > top) { top = k; best = { x: X, z: Z, yaw: y }; }
    } return best;
  }
  // At home it goes by outside your one lit window, close against the glass, and stops: the light is gone from side to side, but for a thread over its back. Once, when you are near, it breathes, and the thread closes.
  // It is pressed as flat as a drawing in the thickness of the wall, which nobody sees from the path; the logs cut it off, and what would show outside the pane is not drawn. The feet are somewhere behind the house.
  atWindow() { const L = this.world.places?.home?.lampAt; return L ? { x: L.x, z: L.z - 3.2, yaw: PI / 2 } : null; }
  flat() { return this.pose === 'window' && this.state === 'stand' && !!this.world.places?.home?.lampAt; }
  press() {
    const g = this.group, L = this.world.places.home.lampAt, t = this.age - 1.2, k = clamp(t / 4.2), walk = k * (1.5 - 0.5 * k * k), off = this.slid = -2.1 * (1 - walk), sway = 0.022 * Math.sin(k * 11) * (1 - k), br = this.swell || 0;
    g.scale.set(0.02, BIG, BIG); g.position.set(L.x + off - BIG * MID, L.y + 0.62 - BIG * BACK + sway + 0.2 * br, L.z - 0.665); Object.assign(this.pos, { x: L.x, z: L.z - 0.4 }); this.head.set(L.x, L.y + 0.1, L.z - 0.4); }
  // The first meeting. The skull comes out of the dark at one side of the path, stops over it, turns to where you last made a sound, goes lower, and is drawn back the way it came. Three or four seconds.
  // true if there was room. The story asks for it; a second call in the same hunt does nothing unless again is true.
  ahead(d = 7.6, again = false) {
    if (this.shown && this.state === 'hunt' && !again) return true;
    const W = this.world, G = W.G, p = G.player, e = p.eye, b = this.body; if (p.pos.level || this.state === 'grab' || !this.active) return false; { const q = W.plan.trail(p.pos.x, p.pos.z), a = W.plan.at(q.s); let k = -(a.dx * Math.sin(p.yaw) + a.dz * Math.cos(p.yaw)); if (p.moving > 0.3) k = Math.abs(k); if (q.d < 4 && k < 0.955) return false; }      // not while somebody stands and looks aside or back: it is to be met on the path
    let E = [e]; { const go = p.moving > 0.3, q = W.plan.trail(p.pos.x, p.pos.z), a = W.plan.at(q.s), k = a.dx * Math.sin(p.yaw) + a.dz * Math.cos(p.yaw) < 0 ? 1 : -1, w = m => { const g = W.plan.at(q.s + m * k); return { x: g.x, y: e.y, z: g.z, dx: g.dx * k, dz: g.dz * k }; }; if (go) d += 3.2; if (q.d < 4) E = go ? [w(0), w(2.6), w(4.4)] : [w(0), w(1.6)]; }      // and from where you will be when it stops
    let best = null, top = -9;
    for (const dd of [0, -0.7, 0.8, 1.6, 2.4]) for (const o of [0, 0.07, -0.07, 0.14, -0.14, 0.21, -0.21]) for (const side of [1, -1]) for (const turn of [0.7, 0.45, 0.95, 0.2]) for (const run of [4.6, 6]) {
      const a = p.yaw + PI + o, D = d + dd, yaw = a + side * (PI / 2 + turn), s = Math.sin(yaw), c = Math.cos(yaw), x = p.pos.x + Math.sin(a) * D - s * 2.6, z = p.pos.z + Math.cos(a) * D - c * 2.6; if (W.plan.inCabin(x, z, 4)) continue;
      const x0 = x - s * run, z0 = z - c * run, y = W.groundAt(x, z) + 1.35; let ok = true; for (const w of [-0.36, 0, 0.36]) if (W.ray(x0 + c * w, y, z0 - s * w, s, 0, c, run + 2.5, 'solid')) { ok = false; break; } if (!ok) continue;
      const see = f => { const X = x + s * f, Z = z + c * f; return !W.blocked(e.x, e.y, e.z, X, W.groundAt(X, Z) + 1.75, Z, 'sight'); }; if (!see(2.5) || !see(1.6)) continue;
      const lit = [2.3, 1.2, 0].some(f => { const X = x0 + s * f - e.x, Z = z0 + c * f - e.z, L = Math.hypot(X, Z); return -(X * Math.sin(p.yaw) + Z * Math.cos(p.yaw)) / L > 0.86 && !W.blocked(e.x, e.y, e.z, x0 + s * f, y + 0.5, z0 + c * f, 'sight'); }); if (lit) continue;
      const k = (see(0.7) ? 0.6 : 0) + (see(-0.6) ? 0 : 0.8) - Math.abs(dd) * 0.3 - Math.abs(o) * 5 + this.fit(E, x + s * 1.9, z + c * 1.9, y + 0.1) - Math.abs(turn - 0.8) - (run > 5 ? 0.3 : 0) + (side < 0 ? 1.5 : 0); if (k > top) { top = k; best = { x, z, x0, z0, yaw }; }
    }
    if (!best) return false; b.place(best.x0, best.z0, best.yaw); this.way = best.yaw; this.v = 1.7; this.mark = best; this.shown = true; this.onto = this.over = this.rings = this.rev = false; this.lure = 0; this.noise = null; this.last = { x: p.pos.x, z: p.pos.z }; this.seen = 0; this.state = 'hunt'; this.sync(); this.ring(0.8); this.setMode('show'); this.part = 'come'; this.tg = { x: best.x + Math.sin(best.yaw) * 6, z: best.z + Math.cos(best.yaw) * 6 }; return true;
  }
  // from where you are and from where you will be: never hidden, near the middle of the path as you walk it, and best with a trunk before one antler
  fit(E, x, z, y) { let k = 0, best = 0; for (const e of E) { if (!e) continue; const c = this.cut(e, x, z, y); if (c < 0) k += c; else best = Math.max(best, c); if (e.dx !== undefined) k -= 9 * Math.max(0, Math.abs(wrap(Math.atan2(x - e.x, z - e.z) - Math.atan2(e.dx, e.dz))) - 0.12); } return k + 0.8 * best; }
  // the skull at x, z: worth most where a trunk stands before one of its antlers and not before the other, nor before the face
  cut(e, x, z, y) { const W = this.world, L = Math.hypot(x - e.x, z - e.z) || 1, rx = (z - e.z) / L, rz = -(x - e.x) / L, hid = o => W.blocked(e.x, e.y, e.z, x + rx * o, y, z + rz * o, 'sight') ? 1 : 0; if (hid(0) + hid(0.14) + hid(-0.14)) return -3; const a = Math.max(hid(0.32), hid(0.5)), b = Math.max(hid(-0.32), hid(-0.5)); return a + b === 1 ? 1.6 : a + b ? 0.3 : 0; }
  showing(dt, d) {
    const b = this.body, w = b.want, M = this.mark, p = this.G.player; this.rings = false;
    if (this.part === 'come') { this.wantV = 2.1; this.listenTo(dt, 0.3); { const a = clamp(wrap(Math.atan2(p.pos.x - b.x, p.pos.z - b.z) - b.yaw), -1.3, 1.3); b.headFree = 0; b.still = damp(b.still, 0, 2, dt); this.aim([Math.sin(a) * 0.85, 1.3, 1.25 + Math.cos(a) * 1.1, 0.5], a - 0.62 * Math.sign(a || 1)); w.k = 3; w.jaw = 0.04; w.roll = 0.3 + 0.08 * Math.sin(this.tm * 1.7); } if ((b.x - M.x) * Math.sin(M.yaw) + (b.z - M.z) * Math.cos(M.yaw) > -0.5 || this.tm > 6 || this.head.distanceTo(p.eye) < 6) { this.part = 'halt'; this.tm = 0; this.next = 1; this.seen = Math.min(this.seen, 0.2); this.snd('cow_breath', { gain: 0.8 }); b.brK = 2; } return; }
    // whoever runs now is answered
    if (p.running && p.moving > 0.4 && d < 13 && (this.part === 'halt' ? this.tm > 0.4 : this.tm < 1.2)) { this.setMode('charge'); this.fast = lerp(3.7, 5, this.pressure); this.seen = 1; b.still = 0; this.snd('cow_low', { gain: 1 }); this.noise = { x: p.pos.x, z: p.pos.z, age: 0 }; this.tg = { x: p.pos.x, z: p.pos.z }; return; }
    if (this.part === 'halt') {
      this.wantV = 0; this.next -= dt; const was = this.seen, s = this.listenTo(dt, this.tm > 0.5 ? 1 : 0.3); if (this.seen > was) this.seen = was + (this.seen - was) * 0.7; if (this.head.distanceTo(p.eye) < 4.6 && this.tm > 0.7) this.next = 0;
      const q = p.pos, a = clamp(wrap(Math.atan2(q.x - b.x, q.z - b.z) - b.yaw), -1.45, 1.45), k = ss(0, 0.8, this.tm), low = ss(0.5, 1.5, this.tm); b.headFree = 0; this.aim([Math.sin(a) * 0.85, 1.3 - 0.22 * low, 1.25 + Math.cos(a) * 1.1, 0.5 + 0.1 * low], a - lerp(0.62, 0.34, k) * Math.sign(a || 1));      // a quarter off you: so its antlers stand in the air, one near and one far, and it is no sign on a wall
      w.k = 3.4; w.jaw = 0.04; w.roll = 0.3 + 0.1 * k * Math.sin(this.tm * 1.4 + 0.3); b.still = damp(b.still, 0.9, 3, dt);
      if (this.seen >= 0.9 || this.near(p.pos) < 1.9 && p.moving > 0.12) { this.setMode('charge'); this.fast = lerp(3.7, 5, this.pressure); this.seen = 1; b.still = 0; this.snd('cow_low', { gain: 1 }); this.tg = { x: p.pos.x, z: p.pos.z }; return; }
      if (this.next <= 0) { this.part = 'back'; this.tm = 0; this.rev = true; b.still = 0; } return; }
    // drawn back into the dark: the skull first, still turned to you, then the rest, backwards
    this.wantV = 2.4; this.seen = 0; const a = clamp(wrap(Math.atan2(p.pos.x - b.x, p.pos.z - b.z) - b.yaw), -1.2, 1.2), k = ss(0, 0.9, this.tm); this.aim([Math.sin(a) * 0.7, lerp(1.08, 1.3, k), lerp(2.0, 1.55, k), 0.65], a); w.k = 3.2; w.roll = 0;
    if ((b.x - M.x) * Math.sin(M.yaw) + (b.z - M.z) * Math.cos(M.yaw) < -5 || this.tm > 4.5) { const L = Math.hypot(b.x - p.pos.x, b.z - p.pos.z) || 1; this.rev = false; this.v = 0; this.gloom = 4.5; this.setMode('walk'); this.pick = null; this.next = rnd(11, 15); this.away = 11; this.rest = 25; this.rings = true; this.quiet = 0; this.gap = rnd(3.5, 5); this.tg = { x: b.x + (b.x - p.pos.x) / L * 14, z: b.z + (b.z - p.pos.z) / L * 14 }; this.noise = null; }
  }
  // Whoever runs on and on is heard from far off, and it does not follow: it is there already, where you are going. Bell, breath, the low call; two and a half seconds; then it comes, if you have not stopped, crouched or hidden. It steps out of the dark, and is not simply there.
  // The story counts the running and asks for this. true: it is there, and runner stays true until it has charged or given up. false: no place just now.
  intercept() {
    const W = this.world, p = (this.G ||= W.G)?.player; if (!p) return false; const e = p.eye, L = W.plan, q = L.trail(p.pos.x, p.pos.z), h = L.at(q.s), f = -(h.dx * Math.sin(p.yaw) + h.dz * Math.cos(p.yaw)), b = this.body; if (p.pos.level || this.state === 'grab' || !p.alive) return false; if (this.active && (this.mode === 'show' || this.mode === 'bar' || this.mode === 'charge' && this.distance() < 11) && this.state === 'hunt') return false; let best = null, top = -9;
    for (const R of [22, 25, 19, 28]) for (const o of [-3.5, 3.5, -5, 5, -2.2, 2.2]) { let x, z; if (q.d < 7) { const s = q.s + (f < 0 ? -R : R); if (s < 6 || s > L.LENGTH - 24 || s > L.S.bog0 - 4 && s < L.S.bog1 + 4) continue; ({ x, z } = L.beside(s, o)); } else { const s = -Math.sin(p.yaw), c = -Math.cos(p.yaw); x = p.pos.x + s * R - c * o; z = p.pos.z + c * R + s * o; }
      if (L.inCabin(x, z, 5) || Math.hypot(x - p.pos.x, z - p.pos.z) < 15) continue; const y = W.groundAt(x, z) + 1.35; let ok = true; for (let i = 0; i < 6; i++) if (W.ray(x, y, z, Math.sin(i * PI / 3), 0, Math.cos(i * PI / 3), 0.9, 'solid')) { ok = false; break; } if (!ok) continue;
      const hid = W.blocked(e.x, e.y, e.z, x, y + 0.3, z, 'sight'), k = (hid ? 0 : 2) - Math.abs(R - 22) * 0.1 - Math.abs(Math.abs(o) - 3.5) * 0.1; if (k > top) { top = k; best = { x, z }; } }
    if (!best || this.active && this.watched(this.G) && this.distance() < 17) return false; if (!this.active) this.appear(best.x, best.z, { exact: true }); this.pose = 'stand'; if (this.state !== 'hunt') this.hunt(this.pressure || 0.5); this.shown = true;
    b.place(best.x, best.z, Math.atan2(p.pos.x - best.x, p.pos.z - best.z)); this.way = b.yaw; this.v = 0; this.onto = this.over = this.rev = false; this.away = this.rest = this.gloom = 0; this.noise = null; this.seen = 0.5; this.setMode('bar'); this.held = 0; this.sync(); this.ring(1.3); this.snd('cow_low', { gain: 1.1 }); b.brK = 2; this.told = false; this.runner = true; return true;
  }
  barring(dt, on) {
    const b = this.body, p = this.G.player, P = p.pos; this.rings = false; this.listenTo(dt, 0.3); this.tg = { x: P.x, z: P.z }; this.wantV = this.tm < 1.2 ? 0.9 : 0; this.nod(dt, 'walk'); this.aim([0, 1.3, 2.3, 0.6]); b.want.k = 3; this.held = on ? 0 : this.held + dt;
    if (this.tm > 1.3 && !this.told) { this.told = true; this.ring(1); this.snd('cow_breath', { gain: 1.1 }); }
    if (this.held > 0.5) { this.runner = false; this.seen = 0.2; this.settle(); return; }      // you stopped: it listens, and that is a thing you know how to get through
    if (this.tm > 2.5 && on) { this.setMode('charge'); this.fast = 5.6; this.seen = 1; b.still = 0; this.snd('cow_low', { gain: 1.2 }); this.noise = { x: P.x, z: P.z, age: 0 }; this.tg = { x: P.x, z: P.z }; }
  }
  fore(p) { const b = this.body; return (p.x - b.x) * Math.sin(b.yaw) + (p.z - b.z) * Math.cos(b.yaw); }
  settle() {
    const G = this.G, d = this.distance(); if (this.rings && d < 40 && !this.pos.level) { this.ring(0.9); this.snd('cow_step', { gain: 0.9 }); this.stride = 2; if (d < 26) G.audio?.hush?.(1.8, 0.25, 0.35); }     // one last stroke, and then nothing at all
    this.setMode('listen'); this.next = d < 7 ? rnd(3.6, 4.8) : rnd(4, 5.5) + 1.8 * this.pressure; this.seen = Math.min(this.seen, 0.35); this.was = this.G.player.noise || 0; this.turnTo = null; this.sweep = rnd(-1, 1); this.lure = 0; if (this.near(this.G.player.pos) > 7) this.over = false; }
  // Too far behind to be heard: it is found again a little nearer, somewhere it cannot be seen arriving.
  closer(P) { const W = this.world, b = this.body, e = this.G.player.eye; for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, r = rnd(29, 36), x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; if (W.plan.inCabin(x, z, 6) || !W.blocked(e.x, e.y, e.z, x, W.groundAt(x, z) + 1.5, z, 'sight')) continue; b.place(x, z, Math.atan2(P.x - x, P.z - z)); this.way = b.yaw; this.v = 0; return; } }
  going(dt) { const b = this.body, G = this.G; this.gone += dt; this.wantV = 1.5; this.nod(dt, 'walk'); b.still = 0.1; this.seen = 0; const d = this.distance(); if ((d > 26 && !this.watched(G)) || d > 60 || this.gone > 45) { this.snd('bell_far', { gain: 0.5 }); this.despawn(); } }

  // ---- the neck
  aim([x, y, z, down], yaw = 0) { const w = this.body.want, a = this.body.yaw + yaw; w.head.set(x, y, z); w.look.set(Math.sin(a) * Math.cos(down), -Math.sin(down), Math.cos(a) * Math.cos(down)); }
  at(p, k = 1) { const w = this.body.want, h = this.body.p.head, _p = V().copy(h).applyMatrix4(this.group.matrixWorld); _p.subVectors(p, _p).normalize(); w.look.lerp(_p, k); }
  // walking: low, swinging from side to side over the moss
  nod(dt, how) { this.scan += dt * (how === 'run' ? 1.5 : 0.55); const c = CARRY[how], s = Math.sin(this.scan) * 0.75 + Math.sin(this.scan * 0.43 + 1) * 0.25, k = how === 'run' ? 0.15 : 1, dip = how === 'run' ? 0 : 0.22 * Math.sin(this.scan * 0.37); this.aim([s * 0.62 * k, c[1] + dip, c[2] - 0.14 * s * s, c[3]], s * 0.5 * k); this.body.want.k = 2; this.body.want.jaw = how === 'run' ? 0.5 : 0.05; this.body.want.roll = s * 0.1; this.body.headFree = 0; this.body.still = damp(this.body.still, 0, 2, dt); }
  // listening: the skull comes up and turns, stops, turns, one side of it always towards the sound
  harken(dt, d) {
    const b = this.body, w = b.want, P = this.G.player, e = P.eye; b.want.k = 2.4; w.jaw = 0.03; b.headFree = 0; this.scan += dt * 0.5;
    if (this.fore(P.pos) > 1.5 && (this.over || (d < 1.7 && this.walked > 1 && this.seen < 0.9))) { // right above you: the head is let down out of the dark until the moss on it touches the lens
      const k = ss(0.4, 3.4, this.tm), off = 0.1 * Math.sin(this.scan * 1.7), h = _a.copy(e).applyMatrix4(b.inv); b.headFree = 1; const far = Math.hypot(h.x, h.z) || 1, g = (this.pose === 'over' && this.state === 'stand' ? Math.min(far, 2.4) : far) - lerp(1.6, 1.26 + 0.12 * Math.sin(this.scan * 0.9), k); w.head.set(h.x / far * g + off * 1.6, lerp(2.9, h.y + 0.42 + 0.10 * Math.sin(this.scan * 1.3), k), h.z / far * g); this.lookAt(_b.copy(e).setY(e.y - 0.38 - 0.2 * Math.sin(this.scan * 0.6)), 0.42 * Math.sin(this.scan)); w.k = 1.7; w.roll = 0.45 * Math.sin(this.scan * 0.8); return;
    }
    const c = CARRY.listen, to = this.turnTo, was = !to && this.last && this.lure <= 0 ? this.last : null, low = was ? ss(1.1, 2.6, this.tm) * (0.85 + 0.15 * Math.sin(this.scan * 1.3)) : 0; let a = this.sweep * 1.1 * Math.sin(this.scan * 0.9 + this.sweep * 4); const hold = Math.floor(this.tm / 1.7) % 2;
    if (was) { a = clamp(wrap(Math.atan2(was.x - b.x, was.z - b.z) - b.yaw), -1.6, 1.6) + 0.16 * Math.sin(this.scan * 0.9) * low; w.k = 3; }      // where it last heard you: it has turned there before the bell is still, and then the head goes down, as to something small in the grass
    else if (to) { a = clamp(wrap(Math.atan2(to.x - b.x, to.z - b.z) - b.yaw), -1.5, 1.5); w.k = 5; } else if (hold) a = this.ha ?? a; this.ha = a; const s = Math.sin(a), r = 1.5; this.aim([s * r * 0.8, c[1] + (to ? 0.3 : 0) - 0.72 * low, 0.9 + Math.cos(a) * 1.5, c[3] + 0.4 * low], a); w.roll = 0.28 * Math.sin(this.scan * 0.7 + 1) + (to ? 0.35 : 0);
  }
  lookAt(p, yaw = 0) { const w = this.body.want, h = V().copy(this.body.hp).applyMatrix4(this.group.matrixWorld); w.look.subVectors(p, h).normalize(); if (yaw) w.look.applyAxisAngle(Y, yaw); }

  // ---- being there
  posed(dt) {
    const b = this.body, w = b.want, G = this.G, e = G?.player?.eye; this.seen = 0; this.scan += dt; const s = this.scan; b.headFree = 0; this.wantV = 0;
    if (this.pose === 'cross') { // over the path at the edge of the light, and gone
      const gone = Math.hypot(b.x - this.origin.x, b.z - this.origin.z); this.tg = { x: this.origin.x + Math.sin(this.way0 ??= b.yaw) * 60, z: this.origin.z + Math.cos(this.way0) * 60 }; this.wantV = 0.95; this.nod(dt, 'walk'); if (gone > 15 && G && (!this.watched(G) || gone > 34)) { this.way0 = undefined; this.despawn(); } return; }
    this.way0 = undefined;
    if (this.pose === 'graze') { const k = 0.5 + 0.5 * Math.sin(s * 0.5), tug = Math.max(0, Math.sin(s * 2.3)) ** 6; this.aim([0.42 * Math.sin(s * 0.31), CARRY.graze[1] + 0.12 * k + 0.06 * tug, 2.02, 1.2 - 0.2 * tug], 0.3 * Math.sin(s * 0.31)); w.k = 3; w.jaw = 0.10 + 0.10 * Math.sin(s * 3.1); if (tug > 0.9 && dt && Math.random() < dt * 2) this.world.landscape?.rustle?.(this.head.x, this.head.z, 0.3); return; }
    if (this.pose === 'pen') return this.penned(dt, e);
    if (this.pose === 'over' && e) { if (!this.met) { this.tm = 0; this.met = this.distance() < 2.6; } this.over = true; this.walked = 9; this.harken(0, 0); return; }
    if (this.pose === 'peek' && e) { const k = ss(0.8, 4.5, this.age); this.aim([lerp(-0.9, 1.0, k), 2.0, 2.0, 0.3], 0.5); this.lookAt(e); w.k = 1.3; w.roll = 0.5 * k; return; }
    if (this.flat()) { // the flank before the pane: one breath, and when you are near it leans there and nothing is left of the light
      if (this.distance() < 12.5 && this.age > 1) this.passOut(); const o = this.out; if (o && (o.t += dt) > 2) { this.out = null; this.pose = 'stand'; this.despawn(); return; }
      if (this.age > 6.2 && this.distance() < 21) this.bt += dt; this.swell = Math.max(Math.sin(PI * clamp(this.bt / 2.6)) ** 2, o ? ss(0, 0.7, o.t) : 0); this.aim(CARRY.walk); b.still = 1; return; }
    // under a ceiling: bent double, knees out to the sides, the skull carried in front of it at the height of a face
    if (this.pos.level === -1 && e) { b.headFree = 1; const k = 0.08 * Math.sin(s * 0.6); w.head.set(0.10 + k, 1.28 + 0.05 * Math.sin(s * 0.43), 1.75); this.lookAt(_a.copy(e).setY(e.y - 0.25)); w.k = 1.6; w.roll = 0.38 * Math.sin(s * 0.33 + 1); w.jaw = 0.12; b.still = 0.5; return; }
    // 'stand', 'back', 'far': legs among trunks, the head up in the branches. Every so often it turns, very slowly. 'far' lifts it above the shoulders, higher than any cow can, and lets it sink again
    const a = (this.pose === 'far' ? 1.1 : 0.5) * Math.sin(s * 0.17) * Math.sin(s * 0.071 + 1), up = ss(-0.5, 0.45, Math.cos(this.age * 0.16)), c = this.pose === 'far' ? [0, lerp(1.7, 3.75, up), lerp(2.3, 1.7, up), lerp(1.3, 0.25, up)] : CARRY.high; this.aim([Math.sin(a) * 1.2, c[1], c[2] - 0.3 * Math.abs(Math.sin(a)), c[3]], a); w.k = 0.9; b.still = this.pose === 'far' ? 0.3 : 0.75;
  }
  // folded into the pen: knees by its ears, ribs flat against the glass
  layDown() { const b = this.body, W = this.world; b.fold = 1; b.sink = 1.60; const at = { FL: [0.17, 0.02, 0.98], FR: [-0.62, 0.02, 0.92], HL: [0.20, 0.02, -0.38], HR: [-0.78, 0.02, -0.50] }; for (const l of LEGS) { const F = b.foot[l]; b.toWorld(at[l][0], at[l][2], F.p); F.p.y = W.groundAt(F.p.x, F.p.z, -1) + at[l][1]; F.yaw = b.yaw + (l[1] === 'L' ? 0.1 : -0.5); F.t = -1; F.lift = 0; } b.yF = b.yH = null; }
  penned(dt, e) {
    const b = this.body, w = b.want, s = this.scan, d = e ? Math.hypot(e.x - b.x, e.z - b.z) : 9; b.fold = 1; b.headFree = 1; b.brK = 1.6; b.still = 0; const k = ss(5.5, 1.2, d); this.pk = damp(this.pk ?? k, k, 0.7, dt || 0.016);
    // asleep with the skull along its back until somebody comes near; then it turns towards the glass, late, and stays on them
    w.head.set(lerp(-0.62, -0.52, this.pk) + 0.02 * Math.sin(s * 0.4), lerp(1.38, 1.62, this.pk) + 0.015 * Math.sin(s * 0.9), lerp(0.0, -0.08, this.pk) + 0.05 * Math.sin(s * 0.23)); if (e) this.lookAt(e, 0.12 * Math.sin(s * 0.31)); const a = b.yaw + PI; _a.set(Math.sin(a), -0.35, Math.cos(a)); w.look.lerp(_a, 1 - this.pk); w.k = 1.1; w.roll = 0.42 * this.pk * Math.sin(s * 0.21 + 0.8); w.jaw = 0.04 + 0.10 * ss(0.7, 1, Math.sin(s * 0.37)) * this.pk;
  }

  // ---- walking
  move(dt) {
    const b = this.body, W = this.world, W0 = this.pos.level; if (b.fold) { b.vel.set(0, 0, 0); return; }
    this.v = this.wantV > this.v ? Math.min(this.wantV, this.v + dt * (this.mode === 'charge' ? 3.4 : 0.7)) : Math.max(this.wantV, this.v - dt * (this.mode === 'charge' ? 6 : 1.5)); if (this.v < 0.02) { b.vel.set(0, 0, 0); b.yv = damp(b.yv || 0, 0, 4, dt); this.v = 0; return; }
    if (this.rev) { const s = Math.sin(b.yaw) * this.v, c = Math.cos(b.yaw) * this.v; b.yv = 0; b.x -= s * dt; b.z -= c * dt; b.vel.set(-s, 0, -c); return; }     // the way it came
    const dx = this.tg.x - b.x, dz = this.tg.z - b.z, L = Math.hypot(dx, dz); this.chk = (this.chk || 0) - dt; if (this.chk <= 0) { this.chk = 0.14; this.way = this.steer(Math.atan2(dx, dz), Math.min(4.5, L), this.stuck > 2.2 ? 0.12 : 0.42); }
    const err = wrap(this.way - b.yaw), rate = lerp(0.55, 1.9, clamp(this.v / 4)); b.yv = damp(b.yv || 0, clamp(err * 1.6, -rate, rate), 4, dt); b.yaw += b.yv * dt; const f = this.v * lerp(1, 0.35, ss(0.7, 1.8, Math.abs(err))) * (1 + 0.14 * Math.sin(4 * PI * b.gait) * (1 - b.run)), ox = b.x, oz = b.z; b.x += Math.sin(b.yaw) * f * dt; b.z += Math.cos(b.yaw) * f * dt;
    if (this.stuck < 4 && !W0) for (const k of [0.75, 0, -0.95]) { const s = Math.sin(b.yaw) * k, c = Math.cos(b.yaw) * k, x = b.x + s, z = b.z + c, r = 0.33, y = b.y; for (const q of W.around(x - r, z - r, x + r, z + r)) { if (!q.solid || q.y1 < y + 1.15 || q.y0 > y + 2.4) continue; const ex = x - clamp(x, q.x0, q.x1), ez = z - clamp(z, q.z0, q.z1), e = Math.hypot(ex, ez); if (e > r) continue; const i = Math.min(1, dt * 9); if (e > 1e-4) { b.x += ex / e * (r - e) * i; b.z += ez / e * (r - e) * i; } else b.x += r * i; } }
    const made = Math.hypot(b.x - ox, b.z - oz) / dt; this.stuck = made < f * 0.4 ? this.stuck + dt : Math.max(0, this.stuck - dt * 0.5); if (this.stuck > 6) this.stuck = 0; b.vel.set((b.x - ox) / dt, 0, (b.z - oz) / dt); if (this.mode === 'charge' && this.stuck > 0.25 && Math.random() < dt * 3) this.snd('bough', { gain: 1 });
  }
  // Which way round the trunks. Looks at the height of its chest: what lies lower it steps over.
  steer(want, L, r) {
    const b = this.body, W = this.world, y = b.y + 1.25, ox = b.x + Math.sin(b.yaw) * 0.3, oz = b.z + Math.cos(b.yaw) * 0.3; L = Math.max(1.5, L); let best = want, top = -9;
    for (const o of [0, 0.25, -0.25, 0.55, -0.55, 0.9, -0.9, 1.35, -1.35, 1.9, -1.9]) { const a = want + o, X_ = Math.sin(a), Z_ = Math.cos(a); let c = L; for (const s of [-r, 0, r]) c = Math.min(c, W.ray(ox + Z_ * s, y, oz - X_ * s, X_, 0, Z_, L, 'solid')?.t ?? L); const k = c / L - Math.abs(o) * 0.2 - Math.abs(wrap(a - this.way)) * 0.10; if (k > top) { top = k; best = a; } } return best;
  }

  // ---- the end: legs come down on both sides of you, then nothing, then the skull is let down out of the dark
  catch() { if (this.state === 'grab') return; const b = this.body, P = this.G?.player || this.world.G.player; this.brace(); this.snd('bough', { gain: 1.1 }); this.snd('cow_step', { gain: 1.3 }); super.catch(); }
  brace() { const b = this.body, P = this.G?.player || this.world.G.player, a = Math.atan2(P.pos.x - b.x, P.pos.z - b.z), r = this.pos.level === -1 ? 2.1 : 2.35; this.tg0 = 0; this.roof = undefined; this.over = true; this.rings = false; this.seen = 1; b.free = false; b.still = 0; b.fold = 0; this.end = { a, x: P.pos.x - Math.sin(a) * r, z: P.pos.z - Math.cos(a) * r }; }
  seize(dt) {
    if (!this.end) this.brace(); const b = this.body, w = b.want, E = this.end, low = this.pos.level === -1, P = this.G.player, t = this.tg0 += dt, ox = b.x, oz = b.z; b.yaw += wrap(E.a - b.yaw) * (1 - Math.exp(-6 * dt)); b.x = damp(b.x, E.x, 6, dt); b.z = damp(b.z, E.z, 6, dt); b.vel.set((b.x - ox) / dt, 0, (b.z - oz) / dt); b.headFree = 1; const e = _e.copy(P.eye).applyMatrix4(b.inv).clone(), k = ss(0.3, 0.75, t), g = ss(0.8, 1.2, t);
    if (this.roof === undefined) { const q = this.world.places?.home?.door?.pos; this.roof = !low && (q && Math.hypot(q.x - P.pos.x, q.z - P.pos.z) < 4 || !!this.world.ray(P.eye.x, P.eye.y, P.eye.z, 0, 1, 0, 3, 'solid')); }      // under a roof it does not come from above but straight in, at the height of your face
    const u = this.roof, h = lerp(lerp(low ? 1.9 : u ? e.y + 0.05 : 3.7, e.y + (u ? 0.08 : 0.24), k), e.y + (u ? 0.04 : 0.14), g), z = e.z - lerp(lerp(u ? 2.1 : 0.8, 1.42, k), 1.24, g); w.head.set(e.x + lerp(0.25, 0.04, k), h, z); w.k = t < 0.4 ? 9 : 13; this.lookAt(_b.copy(P.eye).setY(P.eye.y - lerp(0.55, 0.30, k)), lerp(0.1, 0.62, k) + 0.12 * g);     // three quarters: a socket and the row of teeth, never the nose from above or the jaw from below
    w.roll = lerp(0.6, 0.16, k); w.jaw = 0.06 + 0.24 * ss(0.7, 1.1, t); if (t > 0.5 && t - dt <= 0.5) { this.snd('cow_breath', { gain: 1.2 }); this.ring(0.7); } if (t > 0.75 && t - dt <= 0.75) this.snd('cow_low', { gain: 1.2 });
    if (this.G.fx && !this.G.settings?.calm) this.G.fx.shake = Math.max(this.G.fx.shake || 0, t < 0.3 ? 0.5 : 0.25 * g);
  }
}
