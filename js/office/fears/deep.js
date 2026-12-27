// The nightmare "deep": black water comes up through the carpet, and something long and pale moves under it. It feels the water move.
// It has lain on its belly for so long that its face has wandered round to its back, as a flatfish's does: two unequal eyes that look up through the surface, each its own way, until the water moves. Then both look there. Round its neck drift the staff cards of everybody who has left.
// Rule: move slowly, and stand still when the wake turns to you. In the last corridor the building leans until it is full: there you have to go under and swim, with it beside you.
//
// Parts: Water (the ripples live on the graphics card for the whole floor, the surface, wet walls and moving light on the ceiling, the murk under water, what floats, drips),
// Body (the thing: a mesh from tools/office/deep-body.mjs bent along 24 points, and the lanyards), and Deep (what it does, and what the water does to the player).
// world.water is the height of the water; Deep wraps world.move (wading) and player.place (what the water does to the camera) while it is active, and takes both off in reset().
import * as THREE from 'three';
import { Fear } from './base.js';
import * as P from '../plan.js';
import { skinTexture, TRIPLANAR } from '../../alien-body.js';
const { clamp, lerp, ss, H } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a), damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt)), to = (a, b, s) => (a < b ? Math.min(b, a + s) : Math.max(b, a - s));

export const INFO = {
  id: 'deep', label: 'deep water', rule: 'Move slowly. It feels the water move.', face: 'Go under. Hold your breath.',
  omens: ['A drip, somewhere behind you.', 'The carpet is wet.'],
  stage1: 'The carpet is under water. Something disturbed it, and it was not you.', stage2: 'It feels every quick step. Crouch, or walk softly.', stage3: 'When the wake turns towards you, stand still until it has gone past.',
  caught: { head: 'Under', text: 'The water was up to your knees. It pulled you down for a long time before you stopped falling.' },
  faced: 'You came out of the lift with dry clothes. For a week there is water in your ears, and when you lie very still you can feel it turn.',
};

// ---------- the numbers of the water ----------
const TX = 1024, TZ = 512, BX = { x: -0.5, z: -1.2, w: 43, d: 21.5 }, GX = 512, GZ = 256, CELL = BX.w / GX, NS = 14, NP = 8, NB = 24, LONG = 5.28, TOP = 0.17;
const DEEP = [0, 0.035, 0.17, 0.62], MURK = [12, 9, 5.5, 6.5];            // how high it stands at each stage, how black it is (per metre)
const LEAN = 0.27, LEAN0 = 28.4, DOWN = P.room('exit'), ANGLE = Math.atan(LEAN);

const COMMON = /* glsl */`
uniform sampler2D tW, tO; uniform vec4 uW, uBox, uBul, uPat[${NP}]; uniform float uT, uFull, uAgit;   // uW: level, lean, where the lean starts, how softly
float ramp(float x){ float q = (x-uW.z)/uW.w; return q > 30. ? x-uW.z : uW.w*log(1.+exp(q)); }
float flatAt(float x){ return uW.x+uW.y*ramp(x); }
vec2 wuv(vec2 p){ return (p-uBox.xy)*uBox.zw; }
float wh(vec2 p){ return textureLod(tW, wuv(p), 0.).x; }
float dh(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x); }
float dn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(dh(i),dh(i+vec2(1,0)),f.x), mix(dh(i+vec2(0,1)),dh(i+vec2(1,1)),f.x), f.y); }
float bulge(vec2 p){ vec2 d = (p-uBul.xy)*uBul.z; return uBul.w*exp(-dot(d,d)); }
`;
// where there is water, its waves and what lies on it: the same in both passes over the surface
const SURFACE = /* glsl */`
float hB(vec2 u){ vec2 s = vec2(${TX}.,${TZ}.), q = u*s-.5, f = fract(q), i = q-f, g = 1.-f, w0 = g*g*g/6., w1 = (4.-3.*f*f*(2.-f))/6., w3 = f*f*f/6., w2 = 1.-w0-w1-w3, a = w0+w1, b = w2+w3; vec4 c = vec4(i-.5+w1/a, i+1.5+w3/b)/s.xyxy;
  return a.y*(a.x*textureLod(tW,c.xy,0.).x+b.x*textureLod(tW,c.zy,0.).x)+b.y*(a.x*textureLod(tW,c.xw,0.).x+b.x*textureLod(tW,c.zw,0.).x); }
// how much water there is at p, 0..1: before the floor is covered it stands in patches with ragged edges
float cover(vec2 p){ if(uFull > .999) return 1.; float c = 0., n = (dn(p*1.7)-.5)*1.1+(dn(p*4.3)-.5)*.4+(dn(p*31.)-.5)*.05; for(int i = 0; i < ${NP}; i++){ float r = uPat[i].z; if(r > .01) c = max(c, 1.-smoothstep(-.20, .16, length(p-uPat[i].xy)-r*(1.+.55*n))); } return max(c, smoothstep(1.-uFull-.20, 1.-uFull+.16, dn(p*.62+4.)*.72+dn(p*1.9+2.)*.24+dn(p*29.)*.04)*step(.001,uFull)); }
vec3 surfN(vec2 p, float px, out float en){
  vec2 u = wuv(p), e = vec2(${(BX.w / TX).toFixed(6)}, 0.), k = uBox.zw, g; vec2 w = textureLod(tW, u, 0.).xy; en = abs(w.y)*60.;
  if(px < .03) g = vec2(hB(u+e.xy*k)-hB(u-e.xy*k), hB(u+e.yx*k)-hB(u-e.yx*k))/(2.*e.x); else g = vec2(wh(p+e.xy)-wh(p-e.xy), wh(p+e.yx)-wh(p-e.yx))/(2.*e.x);
  float am = uAgit*(1.+min(en*6., 3.)); for(int i = 0; i < 6; i++){ float q = float(i), an = q*2.399+.4, f = 5.5*pow(1.62, q); vec2 d = vec2(cos(an), sin(an)); g += d*.0052*cos(dot(p,d)*f+uT*(.7+.55*sqrt(f))+q*1.7+1.3*dn(p*.7+q))*am*(1.-smoothstep(.6, 2.2, f*px)); }
  { vec2 d = (p-uBul.xy)*uBul.z; g -= 2.*d*uBul.z*uBul.w*exp(-dot(d,d)); }
  g.x += uW.y/(1.+exp(-(p.x-uW.z)/uW.w)); return normalize(vec3(-g.x, 1., -g.y));
}
float fres(float c){ c = 1.-c; float c2 = c*c; return .021+.979*c2*c2*c; }
`;
const WHO = /* glsl */`uniform vec4 uMe, uMeD;
float rod(vec3 o, vec3 d, vec3 a, vec3 b){ vec3 u = b-a, w = o-a; float B = dot(u,d), C = dot(u,u), D = dot(d,w), E = dot(u,w), t = clamp((E-B*D)/max(C-B*B,1e-5), 0., 1.); vec3 c = a+u*t, q = c-o; return length(q-d*max(dot(q,d),0.)); }      // how far a ray stays from a limb
// Somebody whom only the water shows. H: where the head is, and how clear; R: which way his right hand is; eye: the eyes, shut to open; lean: standing upright, or bent over you
vec4 who(vec3 o, vec3 d, vec4 H, vec3 R, float eye, float lean){
  vec3 fw = vec3(R.z,0.,-R.x), hc = H.xyz, F = lean > .5 ? normalize(vec3(cameraPosition.x, 2.*flatAt(hc.x)-cameraPosition.y, cameraPosition.z)-hc) : normalize(fw-vec3(0.,.12,0.)); if(lean > .5) R = normalize(R-F*dot(R,F)); vec3 U = cross(R,F);      // in the water at your feet it is always turned to you
  float S = mix(1.3, 1.5, lean); vec3 rad = vec3(.076,.116,.092)*S, w = o-hc, a = vec3(dot(w,R),dot(w,U),dot(w,F))/rad, b = vec3(dot(d,R),dot(d,U),dot(d,F))/rad; float bb = dot(b,b), t = -dot(a,b)/bb, l = length(a+b*t), hm = 1.-smoothstep(.90,1.07,l);
  vec3 up = lean > .5 ? U : vec3(0.,1.,0.), nk = hc-U*.13*S, ch = nk-up*.10, hp = hc-up*.78; float bd = min(rod(o,d,ch-R*.17*S,ch+R*.17*S)-.075, min(rod(o,d,ch-up*.12,hp)-.155, rod(o,d,nk+U*.05,ch)-.055)); bd = min(bd, min(rod(o,d,ch-R*.21*S,hp-R*.25-up*.08), rod(o,d,ch+R*.21*S,hp+R*.25-up*.08))-.045); if(lean < .5) bd = min(bd, min(rod(o,d,hp-R*.09,hp-R*.10-up*.86), rod(o,d,hp+R*.09,hp+R*.10-up*.86))-.07);
  float bm = 1.-smoothstep(-.012,.02,bd); vec3 c = mix(vec3(.0035,.004,.004), vec3(.007,.008,.008), lean)*(.7+.6*dn((o+d*t).xy*9.)); 
  if(hm > .001){ vec3 n = a+b*(t-sqrt(max(1.-l*l,0.)/bb)); n = normalize(n); vec2 h = n.xy; float f = smoothstep(-.05,.45,n.z), li = clamp(dot(n, normalize(vec3(.42,-.30,.85))), 0., 1.), e1 = length((h-vec2(-.36,.10))*vec2(1.,1.25)), e2 = length((h-vec2(.36,mix(.10,-.02,eye)))*vec2(1.,1.25)), nz = 1.-smoothstep(.0,.13,abs(h.x+.02)-.05*smoothstep(.1,-.25,h.y)), mo = length((h-vec2(.02,-.50))*vec2(.62,2.6));
    vec3 k = vec3(.150,.163,.146)*(.10+.95*li*li)*(.85+.3*dn(h*9.)); k *= 1.-.86*(1.-smoothstep(.08,.30,min(e1,e2))); k *= 1.+.55*nz*step(-.30,h.y)*step(h.y,.12); k *= 1.-.7*(1.-smoothstep(.02,.16,length((h-vec2(-.02,-.31))*vec2(.8,1.6)))); k *= 1.-.9*(1.-smoothstep(.05,.15,mo)); k += vec3(.022,.024,.021)*(1.-eye)*(1.-smoothstep(.0,.03,abs(min(abs(h.y-.045+.5*(h.x+.36)*(h.x+.36)),abs(h.y-.045+.5*(h.x-.36)*(h.x-.36))))))*(1.-smoothstep(.12,.17,min(e1,e2)));
    float ey = max(1.-smoothstep(.75,1.,length((h-vec2(-.36,.10))/vec2(.165,.03+.115*eye))), 1.-smoothstep(.75,1.,length((h-vec2(.36,-.02))/vec2(.13,.03+.09*eye))))*step(.05,eye), pu = max(1.-smoothstep(.045,.062,length(h-vec2(-.355,.085))), 1.-smoothstep(.038,.054,length(h-vec2(.35,-.03)))); k = mix(k, mix(vec3(.36,.40,.31), vec3(.002), pu), ey); k = mix(k, vec3(.006,.007,.007), max(1.-f, smoothstep(.34,.78,h.y+.22*dn(h*vec2(19.,2.))))); c = mix(c, k, hm); }
  return vec4(c, max(bm*.97, hm)*H.w); }
`;
const SURF_VERT = /* glsl */`vec3 wsPos(vec2 p){ float o = .055, h = .25*(wh(p+vec2(o,0))+wh(p-vec2(o,0))+wh(p+vec2(0,o))+wh(p-vec2(0,o))); return vec3(p.x, flatAt(p.x)+clamp(h, -.12, .2)*step(.05, uW.x+uW.y)+bulge(p), p.y); }`;
const BLEND = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };   // picture = what I give off + what is behind me x my alpha
const OUTS = 'layout(location = 1) out highp vec4 gInd; layout(location = 2) out highp vec4 gNrm;\n';

class Water {
  constructor(scene, world, group) {
    Object.assign(this, { world, group, level: -0.02, goal: -0.02, rate: 0.02, lean: 0, full: 0, fullGoal: 0, fullRate: 0.1, src: [], hits: [], obsKey: '', obsT: 0, acc: 0, age: 0, stage: 0 });
    const R = world.renderer, v4 = () => new THREE.Vector4(), rt = () => new THREE.WebGLRenderTarget(TX, TZ, { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false });
    this.a = rt(); this.b = rt(); this.dist = new Float32Array(GX * GZ).fill(1); this.obs = new THREE.DataTexture(new Uint8Array(GX * GZ).fill(255), GX, GZ, THREE.RedFormat); this.obs.minFilter = this.obs.magFilter = THREE.LinearFilter; this.obs.unpackAlignment = 1; this.obs.needsUpdate = true;
    this.pat = Array.from({ length: NP }, v4); this.sp = Array.from({ length: NB }, v4);
    // one set of numbers for every shader in here
    const U = this.U = { tW: { value: this.a.texture }, tO: { value: this.obs }, uW: { value: new THREE.Vector4(-0.02, 0, LEAN0, 0.35) }, uBox: { value: new THREE.Vector4(BX.x, BX.z, 1 / BX.w, 1 / BX.d) }, uBul: { value: new THREE.Vector4(0, -50, 1, 0) }, uPat: { value: this.pat }, uT: { value: 0 }, uFull: { value: 0 }, uAgit: { value: 1 },
      uK: { value: 40 }, uSp: { value: this.sp }, uShade: { value: 0 }, uBoxS: { value: v4() }, uIn: { value: 0 }, uTP: { value: v4() }, uTD: { value: v4() }, uGlow: { value: v4() }, uLamps: { value: Array.from({ length: 14 }, v4) }, uFrame: { value: 0 }, uCaus: { value: 1 }, uMe: { value: v4() }, uMeD: { value: v4() }, uRun: { value: 0 } };
    this.simulate(R); this.surface(); this.walls(); this.murk();
  }
  // ---------- ripples ----------
  simulate(R) {
    this.R = R; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const S = this.S = { tW: { value: null }, tO: this.U.tO, uC: { value: 0.3 }, uDamp: { value: 0.99 }, uN: { value: 0 }, uS: { value: Array.from({ length: NS }, () => new THREE.Vector4()) }, uV: { value: Array.from({ length: NS }, () => new THREE.Vector4()) } };
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: S, vertexShader: 'out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; in vec2 vUv; layout(location=0) out highp vec4 o; uniform sampler2D tW, tO; uniform float uC, uDamp; uniform int uN; uniform vec4 uS[${NS}], uV[${NS}];
const vec2 px = vec2(${1 / TX}, ${1 / TZ}); float at(vec2 d, float h){ vec2 u = vUv+d*px; return textureLod(tO, u, 0.).r > .045 ? textureLod(tW, u, 0.).x : h; }
void main(){ if(textureLod(tO, vUv, 0.).r < .03){ o = vec4(0.); return; } vec2 w = textureLod(tW, vUv, 0.).xy; float h = w.x, n = (at(vec2(1,0),h)+at(vec2(-1,0),h)+at(vec2(0,1),h)+at(vec2(0,-1),h))*.25, q = (at(vec2(1,1),h)+at(vec2(-1,1),h)+at(vec2(1,-1),h)+at(vec2(-1,-1),h))*.25, a = mix(n, q, .3333);
  float v = (w.y+(a-h)*uC*2.)*uDamp; h = mix(h, a, .012)+v; h *= .9992; vec2 p = vUv*vec2(${BX.w.toFixed(1)},${BX.d.toFixed(1)})+vec2(${BX.x.toFixed(1)},${BX.z.toFixed(1)});
  for(int i = 0; i < uN; i++){ vec2 d = p-uS[i].xy; float r = uS[i].z, k = dot(d,d)/(r*r); if(k < 7.) h += exp(-k)*(uS[i].w+dot(d, uV[i].xy)/r); } o = vec4(clamp(h, -.3, .3), clamp(v, -.2, .2), 0., 1.); }` });
    this.quad = new THREE.Mesh(g, m); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qs.matrixWorldAutoUpdate = false; this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.still(); this.pass();
  }
  still() { const R = this.R, was = R.getRenderTarget(), c = R.getClearColor(new THREE.Color()), a = R.getClearAlpha(); R.setClearColor(0, 0); for (const t of [this.a, this.b]) { R.setRenderTarget(t); R.clear(true, false, false); } R.setClearColor(c, a); R.setRenderTarget(was); }
  pass() { const R = this.R, was = R.getRenderTarget(), ac = R.autoClear; R.autoClear = false; this.S.tW.value = this.a.texture; R.setRenderTarget(this.b); R.render(this.qs, this.qc); [this.a, this.b] = [this.b, this.a]; this.U.tW.value = this.a.texture; R.setRenderTarget(was); R.autoClear = ac; }
  // something falls or steps in: a ring goes out. push: something moves through, vx vz in m/s
  ring(x, z, r = 0.09, k = 0.02) { if (this.hits.length < NS) this.hits.push([x, z, r, -k, 0, 0]); }
  push(x, z, r, vx, vz, k = 1) { if (this.src.length < NS) this.src.push([x, z, r, 0, vx * k, vz * k]); }
  ripple(dt) {
    this.acc = Math.min(this.acc + dt, 0.05); let n = 0; const S = this.S, deep = clamp((this.level + this.lean) / 0.5), step = 1 / 60; S.uC.value = lerp(0.07, 0.46, Math.sqrt(deep)); S.uDamp.value = lerp(0.965, 0.9935, Math.sqrt(deep)) * (this.hush ? 0.9 : 1);
    while (this.acc >= step && n < 3) { this.acc -= step; n++; const L = [...this.src, ...(n === 1 ? this.hits : [])].slice(0, NS); S.uN.value = L.length; L.forEach((s, i) => { S.uS.value[i].set(s[0], s[1], s[2], s[3]); S.uV.value[i].set(s[4] * step, s[5] * step, 0, 0); }); this.pass(); if (n === 1) this.hits.length = 0; }
    this.src.length = 0;
  }
  // what stands in the water: waves turn back there, foam gathers, floating things stay off
  walk(force) {
    let k = Math.round(this.level * 8); for (const c of this.world.colliders) if (c.on && c.solid) k = (k * 31 + c.x0 * 97 + c.z0 * 57 + c.x1 * 13 + c.z1 * 7) % 1e6; if (k === this.obsKey && !force) return; this.obsKey = k; const D = this.dist, y = Math.max(0.03, this.level), at = (v, o) => (v - o) / CELL - 0.5; D.fill(9);
    for (const c of this.world.colliders) { if (!c.on || !c.solid || c.y0 > y + 0.05 || c.y1 < y) continue; const i0 = Math.max(0, Math.ceil(at(c.x0, BX.x) - 0.25)), i1 = Math.min(GX - 1, Math.floor(at(c.x1, BX.x) + 0.25)), j0 = Math.max(0, Math.ceil(at(c.z0, BX.z) - 0.25)), j1 = Math.min(GZ - 1, Math.floor(at(c.z1, BX.z) + 0.25)); for (let j = j0; j <= j1; j++) D.fill(0, j * GX + i0, j * GX + i1 + 1); }
    const a = CELL, b = CELL * 1.414; for (let j = 1; j < GZ - 1; j++) for (let i = 1; i < GX - 1; i++) { const n = j * GX + i; D[n] = Math.min(D[n], D[n - 1] + a, D[n - GX] + a, D[n - GX - 1] + b, D[n - GX + 1] + b); } for (let j = GZ - 2; j > 0; j--) for (let i = GX - 2; i > 0; i--) { const n = j * GX + i; D[n] = Math.min(D[n], D[n + 1] + a, D[n + GX] + a, D[n + GX + 1] + b, D[n + GX - 1] + b); }
    const I = this.obs.image.data; for (let n = 0; n < D.length; n++) I[n] = Math.min(1, D[n]) * 255; this.obs.needsUpdate = true;
  }
  // the same patches as cover() in the shader: does somebody at x, z stand in the wet?
  wet(x, z) {
    if (this.full > 0.999) return 1; const fr = v => v - Math.floor(v), h = (a, b) => { a = fr(a * 0.1031); b = fr(b * 0.103); const d = a * (b + 33.33) + b * (a + 33.33); a += d; b += d; return fr((a + b) * a); }, n = (a, b) => { const i = Math.floor(a), j = Math.floor(b); let f = a - i, g = b - j; f *= f * (3 - 2 * f); g *= g * (3 - 2 * g); return lerp(lerp(h(i, j), h(i + 1, j), f), lerp(h(i, j + 1), h(i + 1, j + 1), f), g); };
    let c = 0; const e = (n(x * 1.7, z * 1.7) - 0.5) * 1.1 + (n(x * 4.3, z * 4.3) - 0.5) * 0.4; for (const q of this.pat) if (q.z > 0.01) c = Math.max(c, 1 - ss(-0.2, 0.16, Math.hypot(x - q.x, z - q.y) - q.z * (1 + 0.55 * e))); return this.full < 0.001 ? c : Math.max(c, ss(0.8 - this.full, 1.16 - this.full, n(x * 0.62 + 4, z * 0.62 + 4) * 0.72 + n(x * 1.9 + 2, z * 1.9 + 2) * 0.24 + 0.02));
  }
  room(x, z) { const i = clamp(Math.floor((x - BX.x) / CELL), 0, GX - 1), j = clamp(Math.floor((z - BX.z) / CELL), 0, GZ - 1); return this.dist[j * GX + i]; }
  at(x) { const q = (x - LEAN0) / 0.35; return this.level + this.lean * (q > 30 ? x - LEAN0 : 0.35 * Math.log(1 + Math.exp(q))); }

  // ---------- the surface ----------
  // Drawn twice. First the picture: mirror + murk + (what is under it x how much gets through). Then only what the screen-space mirror needs to know (how strongly each point reflects), which could not go in the same alpha.
  surface() {
    const pos = [], idx = [], grid = (x0, x1, z0, z1, s) => { const nx = Math.ceil((x1 - x0) / s), nz = Math.ceil((z1 - z0) / s), o = pos.length / 3; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) pos.push(lerp(x0, x1, i / nx), 0, lerp(z0, z1, j / nz)); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } };
    grid(0, 26.06, 0, 19, 0.21); grid(26.06, 42.06, 15.14, 17.06, 0.12); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, ...BLEND, depthWrite: true }); m.forceSinglePass = true; m.name = 'deep water';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\n' + COMMON + SURF_VERT).replace('#include <begin_vertex>', 'vec3 transformed = wsPos(position.xz); vW = transformed;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform vec4 uSp[' + NB + '], uBoxS, uGlow; uniform float uK, uShade, uIn, uRun;\n' + COMMON + SURFACE + WHO + /* glsl */`
// how near the thing under the film is, seen as a shadow: 1 on its middle line
float under(vec2 p, out float along){ along = 0.; if(uShade < .01 || p.x < uBoxS.x || p.x > uBoxS.y || p.y < uBoxS.z || p.y > uBoxS.w) return 0.; float b = 0.; for(int i = 0; i < ${NB - 1}; i++){ vec2 a = uSp[i].xz, d = uSp[i+1].xz-a, q = p-a; float h = clamp(dot(q,d)/max(dot(d,d),1e-5), 0., 1.), s = (float(i)+h)/${NB - 1}., r = mix(.05, .2, smoothstep(.0,.09,s))*(1.-smoothstep(.12,1.,s)*.85); if(s < .06) r = .115; float v = 1.-smoothstep(.45, 1.25, length(q-d*h)/r); if(v > b){ b = v; along = s; } } return b*uShade; }`)
        .replace('#include <color_fragment>', /* glsl */`
vec3 wV = cameraPosition-vW; float wD = length(wV); wV /= wD; float wPx = wD*.0016/max(abs(wV.y), .06), wC = cover(vW.xz); if(wC < .02) discard;
float wE; vec3 wN = surfN(vW.xz, wPx, wE); bool wB = cameraPosition.y < vW.y-.0 && !gl_FrontFacing; if(wB) wN = -wN; float wNV = clamp(dot(wN,wV), .001, 1.), wF = fres(wNV), wall = textureLod(tO, wuv(vW.xz), 0.).r, wDry = smoothstep(.66, .80, wC); wF *= mix(0., 1., wDry);
if(uFull < .999) wN = normalize(mix(vec3(0.,1.,0.), wN, wDry));
float dpt = max(vW.y, .0), wT = exp(-uK*dpt/max(sqrt(1.-(1.-wV.y*wV.y)/1.77), .3))*mix(1., .5, smoothstep(.0,.62,wC)), al; { float sh = under(vW.xz, al); wT *= 1.-.93*sh; }      // black water; a carpet under a film of it is only dark
// scum: dust in slow streaks, a pale line of froth where the walls are, more of it where the water was stirred
float px2 = 1.-smoothstep(.004, .03, wPx), st = dn(vW.xz*vec2(.8,1.5)+vec2(uT*.013,0.)+2.2*vec2(dn(vW.xz*.7+5.), dn(vW.xz*.5+17.))), fo = smoothstep(.10, .02, wall)*smoothstep(.35, .7, dn(vW.xz*14.+uT*.05)+.35*dn(vW.xz*55.))*.55*step(.05, uFull);
{ float fine = dn(vW.xz*47.+3.)*.55+dn(vW.xz*123.)*.45, film = smoothstep(.60,.92,st+.22*dn(vW.xz*6.)); fo += film*(.03+.10*smoothstep(.52,.74,fine))*px2; vec2 g = vW.xz*95.+vec2(uT*.02,0.), c = floor(g); float h = dh(c); if(h > .955){ vec2 o = vec2(dh(c+7.),dh(c+19.))-.5; fo += (.12+.4*dh(c+31.))*smoothstep(.22,.08,length(fract(g)-.5-o*.5)*(1.+dh(c+3.)))*px2*(.25+film); } } fo += smoothstep(.25, 1.6, wE)*smoothstep(.45, .8, dn(vW.xz*26.)+.3*dn(vW.xz*80.))*.8; fo = clamp(fo*wDry, 0., .85)*(wB ? 0. : 1.);
diffuseColor.rgb = mix(mix(vec3(.010,.0125,.0105), vec3(.0030,.0036,.0030), smoothstep(.1,.5,dpt))*(1.-wT), vec3(.33,.32,.28), fo); wT *= 1.-fo;
if(wB){ float si = 1.33*sqrt(1.-wNV*wNV), win = 1.-smoothstep(.86, 1.02, si); wF = mix(1., .05, win); wT = win*.8; diffuseColor.rgb = vec3(.012,.018,.016); }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(.045+.10*smoothstep(.01,.12,wPx)*(1.+wE), .85, fo)+(1.-wDry)*.5, .04, 1.);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(wN, 0.)).xyz);')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(.021)*wDry; material.specularF90 = wDry;')
        .replace('#include <opaque_fragment>', /* glsl */`
{ // ceiling panels are no lamps of three.js: their mirror image is worked out here, exact and sharp, broken only by the waves
  vec3 r = reflect(-wV, wN); float lm = 0.; if(r.y > .01) for(int i = 0; i < int(uGiP[5].w); i++){ vec4 l = uGiL[i], b = uGiB[i]; if(vW.x < b.x || vW.x > b.y || vW.z < b.z || vW.z > b.w || l.y < vW.y) continue; float tt = (l.y-vW.y)/r.y; vec2 q = abs(vW.xz+r.xz*tt-l.xz); float e = .012+tt*(.012+min(wPx*1.5,.12)); lm += l.w*.42*(1.-smoothstep(.6-e,.6+e,q.x))*(1.-smoothstep(.3-e,.3+e,q.y))*mix(1., .45+.55*smoothstep(.02,.05,abs(fract(q.y*6.7)-.5)), 1.-smoothstep(.02,.06,e)); }
  vec3 sp = wF*lm*vec3(1.,.97,.9)*(1.-fo);
  if(uMe.w > .003 && r.y > .015){ vec4 m = who(vW, r, uMe, vec3(uMeD.x,0.,uMeD.y), uMeD.z, uMeD.w); m.a *= 1.-.45*fo; sp = mix(sp, m.rgb*wDry, m.a); outgoingLight *= 1.-.8*m.a; }      // a moment late, and not always you
  outgoingLight += sp; if(uRun > .5) outgoingLight += vec3(.030,.035,.031)*(smoothstep(.45,.66,wC)*(1.-smoothstep(.68,.80,wC)))*pow(dn(vW.xz*13.+uT*.6), 3.)*1.6; }      // while it runs, its edge stands up and catches what light there is
vec3 wGl = vec3(0.); if(uGlow.w > .001){ vec3 d = uGlow.xyz-vW; vec3 dir = -wV; float tt = clamp(dot(d,dir), 0., 14.), dd = length(d-dir*tt); wGl = vec3(.13,.24,.19)*uGlow.w*(exp(-dd*1.5)*.5)*exp(-tt*.3)*(1.-wF); } outgoingLight += wGl;   // a lamp that is still burning down there
if(wB) outgoingLight *= .5;
gl_FragColor = vec4(min(outgoingLight, vec3(40.)), wT*(1.-wF)); vec3 wI = reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular; gInd = vec4(min(wI, outgoingLight), wT*(1.-wF)); gNrm = vec4(giOct(normal), clamp(material.roughness, 0., 1.)*.49, 0.);`);
    }; m.customProgramCacheKey = () => 'deepwater2';
    const w = this.mesh = new THREE.Mesh(g, m); w.frustumCulled = false; w.receiveShadow = true; w.renderOrder = 4; w.name = 'water';
    const c = new THREE.ShaderMaterial({ ...BLEND, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, uniforms: this.U, vertexShader: 'varying vec3 vW;\n' + COMMON + SURF_VERT + 'void main(){ vW = wsPos(position.xz); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }',
      fragmentShader: OUTS + 'varying vec3 vW;\n' + COMMON + SURFACE + WHO + 'void main(){ vec3 v = cameraPosition-vW; float d = length(v), c = cover(vW.xz), e; v /= d; if(c < .02) discard; vec3 n = surfN(vW.xz, d*.0016/max(abs(v.y),.06), e); float k = v.y < 0. ? .6 : fres(clamp(dot(n,v), .001, 1.)); vec3 q = reflect(-v,n); if(uMe.w > .003 && q.y > .015) k *= 1.-who(vW, q, uMe, vec3(uMeD.x,0.,uMeD.y), uMeD.z, uMeD.w).a; gl_FragColor = vec4(0.); gInd = vec4(0.); gNrm = vec4(0., 0., 0., clamp(k*smoothstep(.66,.80,c), 0., 1.)); }' });
    c.forceSinglePass = true; c.userData.outs = true; const w2 = new THREE.Mesh(g, c); w2.frustumCulled = false; w2.renderOrder = 5; this.group.add(w, w2);
  }

  // ---------- wet walls, and light thrown up by the water ----------
  walls() {
    const pos = [], nor = [], idx = [], quad = (a, b, c, d, n) => { const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) nor.push(...n); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }, e = 0.006;
    for (const c of this.world.colliders) if (c.tag === 'wall' && c.y1 > 0.1) { const { x0, x1, z0, z1, y0, y1 } = c; quad([x0, y0, z1 + e], [x1, y0, z1 + e], [x1, y1, z1 + e], [x0, y1, z1 + e], [0, 0, 1]); quad([x1, y0, z0 - e], [x0, y0, z0 - e], [x0, y1, z0 - e], [x1, y1, z0 - e], [0, 0, -1]); quad([x1 + e, y0, z1], [x1 + e, y0, z0], [x1 + e, y1, z0], [x1 + e, y1, z1], [1, 0, 0]); quad([x0 - e, y0, z0], [x0 - e, y0, z1], [x0 - e, y1, z1], [x0 - e, y1, z0], [-1, 0, 0]); }
    for (const r of P.ROOMS) quad([r.x0, H - e, r.z0], [r.x1, H - e, r.z0], [r.x1, H - e, r.z1], [r.x0, H - e, r.z1], [0, -1, 0]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ ...BLEND, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, uniforms: this.U, vertexShader: 'varying vec3 vW, vN; void main(){ vW = position; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }',
      fragmentShader: OUTS + 'varying vec3 vW, vN; uniform vec4 uTP, uTD, uLamps[14]; uniform float uCaus;\n' + COMMON + /* glsl */`
float web(vec2 p){ float s = 0., a = 1.; for(int i = 0; i < 3; i++){ p = mat2(.8,-.6,.6,.8)*p*1.35+vec2(1.7, uT*.21); vec2 q = p+vec2(sin(p.y*1.7+uT*.8), cos(p.x*1.5-uT*.6))*.55; float r = abs(sin(q.x*1.9+sin(q.y*1.3+uT*.5)*1.2)); s += a*pow(1.-r, 3.); a *= .6; } return s; }
void main(){
  float y = flatAt(vW.x), ab = vW.y-y, wet = 0.; vec3 c = vec3(0.); vec2 in2 = vW.xz+vN.xz*.12;
  if(vN.y > -.5){ float along = vW.x*abs(vN.z)+vW.z*abs(vN.x), up = .05+.07*dn(vec2(along*3., 1.))+.10*pow(dn(vec2(along*11., 5.)), 2.)+min(uW.x,.6)*.1; wet = (1.-smoothstep(up*.55, up, ab))*uFull*step(0., uW.x)*.52; wet = max(wet, uFull*.34*smoothstep(.012, .0, abs(ab-up*.9))*dn(vec2(along*23., 2.))); if(ab < 0.) wet = uFull*.3; else if(vW.x < 26.){ float n = dn(vec2(along*5., 3.))*.016+dn(vec2(along*1.1, 8.))*.02, a = vW.y-.71-n, b = vW.y-.255-n; wet = max(wet, uFull*(.20*smoothstep(.010,.0,abs(a))+.07*smoothstep(.0,-.25,a)*dn(vec2(along*2.,vW.y*4.))+.16*smoothstep(.008,.0,abs(b)))*(.4+.8*dn(vec2(along*9.,2.)))); } }      // it has stood higher than this before
  if(uCaus > .001 && ab > 0. && uTP.w > .01){   // the torch, turned back by the surface: a trembling net where the mirror throws it
    float yl = flatAt(uTP.x); vec3 n0 = normalize(vec3(-uW.y*step(uW.z,vW.x), 1., 0.)), L = uTP.xyz-2.*dot(uTP.xyz-vec3(vW.x*.5+uTP.x*.5, flatAt(vW.x*.5+uTP.x*.5), 0.), n0)*n0, d = vW-L; float l = length(d); d /= l; vec3 a = uTD.xyz-2.*dot(uTD.xyz,n0)*n0; float co = dot(d,a), k = smoothstep(.72, .985, co)*max(-dot(d,vN), 0.);
    if(k > .001 && d.y > .02){ vec3 q = vW-d*(ab/max(d.y,.05)); if(textureLod(tO, wuv(q.xz), 0.).r > .02 || true){ float hq = wh(q.xz), lap = (wh(q.xz+vec2(.1,0))+wh(q.xz-vec2(.1,0))+wh(q.xz+vec2(0,.1))+wh(q.xz-vec2(0,.1))-4.*hq); float w = web(vW.xz*vec2(1.)+vW.y*vec2(.7,1.1)+q.xz*.4); c += uTP.w*k*vec3(.95,1.,.94)*(.012+.075*w*w+clamp(-lap*9., 0., .5))*(.35+.9*pow(1.-abs(d.y),2.))*5./(1.+l*l*.35); } }
  }
  if(uCaus > .001 && ab > 0.) for(int i = 0; i < 5; i++){ vec4 l = uLamps[i]; if(l.w < .01) continue; vec3 L = vec3(l.x, 2.*y-l.y, l.z), d = vW-L; float dl = length(d); if(dl > 8.) continue; d /= dl; float k = max(-dot(d,vN), 0.); if(k > 0.){ float w = web(vW.xz*1.1+vW.y*vec2(.8,1.2)); c += l.w*k*vec3(.96,1.,.94)*(.004+.03*w*w)*(.3+pow(1.-abs(d.y),2.))/(1.+dl*dl*.12); } }
  c *= uCaus*uFull; if(wet < .004 && c.g < .0004) discard; gl_FragColor = vec4(c, 1.-wet); gInd = vec4(0., 0., 0., 1.-wet); gNrm = vec4(0., 0., 0., 1.); }` });
    m.userData.outs = true; const w = this.wall = new THREE.Mesh(g, m); w.renderOrder = 2; w.frustumCulled = false; this.group.add(w);
  }

  // ---------- under water: the lamp in the hand reaches a metre or two into brown dark, slice by slice ----------
  murk() {
    const N = 26, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('no', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: N }, (_, i) => N - 1 - i)), 1)); g.instanceCount = N;
    const m = this.murkM = new THREE.ShaderMaterial({ ...BLEND, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.U, uDim: { value: 1 }, uThick: { value: 1 }, uMeet: { value: 0 } }, vertexShader: 'attribute float no; varying vec3 vR; varying float vI; void main(){ vI = no; vR = vec3(position.x/projectionMatrix[0][0], position.y/projectionMatrix[1][1], -1.); float d = .16*pow(1.2, no); gl_Position = projectionMatrix*vec4(vR*d, 1.); }',
      fragmentShader: OUTS + 'varying vec3 vR; varying float vI; uniform vec4 uTP, uTD, uGlow; uniform float uFrame, uDim, uThick, uMeet; uniform mat4 projectionMatrix;\n' + COMMON + /* glsl */`
void main(){ float j = fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uFrame, vec2(.06711056,.00583715)))), d = .16*pow(1.2, vI+j-.5), dz = d*.182; vec3 p = cameraPosition+(vR*d)*mat3(viewMatrix); gl_FragDepth = .5+.5*(projectionMatrix[2][2]*-d+projectionMatrix[3][2])/d;
  float n = dn(p.xz*1.6+vec2(uT*.05, p.y*1.7))*.6+dn(p.xy*3.3+vec2(p.z*2.1, -uT*.06))*.4, k = (.95+1.7*n*n)*uThick*length(vR), T = exp(-k*dz*(1.-.55*uMeet));
  n *= .75+.5*dn(p.xz*2.6+vec2(uT*.21,-uT*.16)); vec3 L = p-uTP.xyz; float l = length(L), co = dot(L/l, uTD.xyz), b = uTP.w*(smoothstep(.80,.97,co)*.9+smoothstep(.5,.9,co)*.12)/(l*l+.12)*exp(-l*.75);
  float cl = smoothstep(.25,.75,n); vec3 c = vec3(.0010,.0015,.0012)+vec3(.50,.55,.38)*b*mix(.10,.62,cl); if(uGlow.w > .001){ vec3 g = p-uGlow.xyz; float r = length(g); c += vec3(.20,.31,.23)*uGlow.w*exp(-r*.55)*.42/(r*r*.45+.35)*mix(.25,1.5,cl); }
  { float w = uMeet*smoothstep(1.05, 1.45, d); T *= exp(-22.*w*dz); c *= (1.-.86*uMeet)*(1.-.93*w); }      // behind the face that waits at the door the water goes black
  // what hangs in the water: specks that drift, each in one slice only
  { vec3 q = p*vec3(17.,17.,17.)+vec3(uT*.10, -uT*.16, uT*.07); vec3 i = floor(q), f = fract(q)-.5; float h = dh(i.xy+i.z*37.17); if(h > .86){ vec3 o = vec3(dh(i.yz), dh(i.zx+3.), dh(i.xy+9.))-.5; float r = length(f-o*.6), s = mix(.035, .12, dh(i.xz+5.)); c += (b*9.+.05*uGlow.w)*smoothstep(s, s*.3, r)*vec3(.9,.95,.8); } }
  gl_FragColor = vec4(c*(1.-T)*uDim, T); gInd = vec4(0., 0., 0., T); gNrm = vec4(0., 0., 0., 1.); }` });
    m.userData.outs = true; const q = this.fog = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 20; q.visible = false; this.group.add(q);
  }

  update(dt, t, G) {
    const U = this.U, p = G.player; this.age += dt; U.uT.value = t % 3600; U.uFrame.value = (U.uFrame.value + 1) % 32; this.level = to(this.level, this.goal, this.rate * dt); this.full = to(this.full, this.fullGoal, this.fullRate * dt);
    U.uW.value.set(this.level, this.lean, LEAN0, 0.35); U.uFull.value = this.full; const k = this.level < DEEP[1] ? MURK[1] : this.level < DEEP[2] ? lerp(MURK[1], MURK[2], (this.level - DEEP[1]) / (DEEP[2] - DEEP[1])) : lerp(MURK[2], MURK[3], clamp((this.level - DEEP[2]) / (DEEP[3] - DEEP[2]))); U.uK.value = this.lean > 0.02 ? lerp(k, 4, clamp(this.lean / 0.2)) : k;
    const L = p.torch; U.uTP.value.set(L.position.x, L.position.y, L.position.z, L.intensity / 44); U.uTD.value.set(L.target.position.x - L.position.x, L.target.position.y - L.position.y, L.target.position.z - L.position.z, 0).normalize();
    { const l = this.world.panels(p.eye); for (let i = 0; i < 14; i++) { const q = l[i]; if (q) U.uLamps.value[i].set(q.x, q.y, q.z, q.k * q.power * (this.world.blocked(p.eye.x, 1.6, p.eye.z, q.x, 1.6, q.z) ? 0 : 1)); else U.uLamps.value[i].w = 0; if (i > 5) break; } }
    if ((this.obsT -= dt) < 0) { this.obsT = 0.5; this.walk(); } this.ripple(dt); this.world.water = !this.film && this.full > 0.5 && this.level > 0.03 ? this.level : -1;      // film: puddles on another fear's night. The floor stays a floor for everybody else
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.obs.dispose(); }
}

// ---------- the thing ----------
const BEND = /* glsl */`
uniform vec4 uSp[${NB}]; uniform vec3 uRef; uniform float uLive;
// place and frame on the spine at distance z ahead of the neck; the fourth number of a point is how far it is rolled over
void spine(float z, out vec3 c, out mat3 f){ float s = clamp((${TOP}-z)/${LONG.toFixed(2)}, 0., 1.)*${NB - 1}., i = min(floor(s), ${NB - 2}.), u = s-i; int k = int(i); vec4 b = uSp[k], e = uSp[k+1], a = k > 0 ? uSp[k-1] : 2.*b-e, g = k < ${NB - 2} ? uSp[k+2] : 2.*e-b;
  vec4 q = .5*(2.*b+(e-a)*u+(2.*a-5.*b+4.*e-g)*u*u+(3.*b-a-3.*e+g)*u*u*u); vec3 t = -normalize((e-a+2.*(2.*a-5.*b+4.*e-g)*u+3.*(3.*b-a-3.*e+g)*u*u).xyz+1e-5); vec3 x = normalize(cross(uRef, t)+1e-5), y = cross(t, x); float co = cos(q.w), si = sin(q.w); f = mat3(x*co+y*si, y*co-x*si, t); c = q.xyz; }
`;
class Body {
  constructor(world, group, water, bin) {
    Object.assign(this, { world, water, head: V(0, -3, 0), yaw: 0, trail: [], swim: 0, sway: 0.1, depth: 0.5, arch: 0, archAt: 1.6, roll: 0, headRoll: 0, ref: V(0, 1, 0), on: false, jaw: 0 });
    this.U = { uSp: water.U.uSp, uRef: { value: this.ref }, uLive: { value: 0 }, uJaw: { value: 0 }, uComp: { value: 1 }, uFan: { value: 0 }, uUp: { value: 0 }, uBig: { value: 1 }, uEyeA: { value: V(0, 1, 0) }, uEyeB: { value: V(0, 1, 0) }, uK: water.U.uK, uSelf: { value: 0 } }; const U = { ...water.U, ...this.U };
    const dv = new DataView(bin), n = dv.getUint32(0, true), m = dv.getUint32(4, true), ip = new Int16Array(bin.slice(8, 8 + n * 6)), pos = new Float32Array(n * 3), nr = new Int8Array(bin.slice(8 + n * 6, 8 + n * 9)), ao = new Uint8Array(bin.slice(8 + n * 9, 8 + n * 10)); for (let i = 0; i < pos.length; i++) pos[i] = ip[i] / 32767 * 5.4;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3, true)); g.setAttribute('ao', new THREE.BufferAttribute(ao, 1, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.slice(8 + n * 10, 8 + n * 10 + m * 2)), 1));
    // black water takes the light over its whole depth (Water knows only the floor); what lies nearer to the surface gets back what it lost too much
    const COMP = 'if(uComp > .5 && vP.y < flatAt(vP.x)+min(wh(vP.xz),0.)-.006 && cameraPosition.y > flatAt(cameraPosition.x)){ float vy = max(sqrt(1.-(1.-pow(normalize(cameraPosition-vP).y,2.))/1.77), .3), dp = flatAt(vP.x)-vP.y, ca = cameraPosition.y-flatAt(cameraPosition.x), cu = ca/(ca+dp), fl = max(flatAt(mix(cameraPosition.x, vP.x, cu)), 0.), pl = uW.y > .01 ? (1.-cu)*distance(cameraPosition, vP) : dp/vy; outgoingLight = min(outgoingLight, vec3(uW.y > .01 ? .16 : .4)+min(eyeLit*.3, vec3(.55)))*min(exp(uK*(fl/vy-pl))*1.5, 3000.)*exp(-dp*7.)*(1.-.5*smoothstep(.0,.03,dp)); }\n';
    const mat = this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, defines: { GI_MOVES: '' } }); mat.defines = { STANDARD: '', GI_MOVES: '' };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { tSkin: { value: skinTexture() } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ao; varying vec3 vP, vL, vLn; varying float vAo; uniform float uJaw, uBig;\n' + BEND).replace('#include <beginnormal_vertex>', /* glsl */`
vec3 lp = position, ln = normal; float jw = 0.; if(uJaw > .001 && lp.z > -.17 && lp.z < .0 && lp.y > .012){ float m = -.066-(lp.x < 0. ? 9. : 13.)*lp.x*lp.x; jw = smoothstep(m+.003, m-.003, lp.z)*smoothstep(-.17, -.105, lp.z)*smoothstep(.012,.035,lp.y); lp.z -= uJaw*.052*jw*smoothstep(-.085,-.02,lp.x)*smoothstep(.062,.015,lp.x); lp.y -= uJaw*.016*jw; }
vec3 sc; mat3 sf; spine(lp.z, sc, sf); vec3 objectNormal = sf*ln;`).replace('#include <begin_vertex>', 'vec3 transformed = sc+sf*vec3(lp.xy*uBig, 0.); vP = transformed; vL = position; vLn = normal; vAo = ao*(1.-.0*jw);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vL, vLn; varying float vAo; uniform sampler2D tSkin; uniform float uComp, uK, uSelf, uBig; uniform vec3 uEyeA, uEyeB; uniform vec4 uTP, uTD; vec3 eyeLit;\n' + COMMON + TRIPLANAR).replace('#include <color_fragment>', /* glsl */`
vec3 q0 = vL; vec4 r1 = relief(tSkin, q0*9., normalize(vLn)), r2 = relief(tSkin, q0*2.6+.3, normalize(vLn)); float mo = dn(q0.xz*14.+q0.y*9.)*.6+dn(q0.xz*39.+q0.y*21.)*.4, ve = pow(1.-abs(dn(q0.xz*17.+q0.y*13.)*2.-1.), 9.)*smoothstep(.35,.7,dn(q0.xz*5.+2.));
vec3 sk = mix(vec3(.60,.63,.565), vec3(.40,.455,.42), smoothstep(.35,.75,mo)); sk = mix(sk, vec3(.20,.27,.29), ve*.42); sk = mix(sk, vec3(.33,.30,.30), smoothstep(.6,.85,dn(q0.xz*6.+7.))*.35); sk *= mix(.72,1.12,r1.w)*mix(.75,1.1,r2.w);
sk = mix(sk, vec3(.055,.05,.042), smoothstep(.62,.8,dn(q0.xz*23.+1.)*.7+dn(q0.xz*70.)*.3)*.4*smoothstep(-.3,-1.2,q0.z));
sk *= mix(1., .34, clamp(uBig-1., 0., 1.)); eyeLit = vec3(0.); float ball = 0., wetE = 0.; if(q0.z > -.17 && q0.y > .0){   // the face: blue lips, bruised lids, two eyes
  float m = -.066-(q0.x < 0. ? 9. : 13.)*q0.x*q0.x, ml = abs(q0.z-m)/sqrt(1.+pow((q0.x < 0. ? 18. : 26.)*q0.x, 2.)); float hv = pow(1.-abs(dn(q0.xz*31.+q0.y*19.)*2.-1.), 8.); sk = mix(sk, vec3(.13,.17,.21), hv*.6*smoothstep(-.13,-.05,q0.z)); sk *= mix(1., .55, smoothstep(.45,.75,dn(q0.xz*11.+4.))*smoothstep(-.17,-.09,q0.z)); sk = mix(sk, vec3(.10,.085,.09), (1.-smoothstep(.003,.017,ml+.006*dn(q0.xz*160.)))*step(-.075,q0.x)*step(q0.x,.049)*.85);
  for(int e = 0; e < 2; e++){ vec3 c = e == 0 ? vec3(.037,.043,.036) : vec3(-.024,.047,-.004), g = e == 0 ? uEyeA : uEyeB, q = q0-c; float R = e == 0 ? .0225 : .0165, l = length(q); sk = mix(sk, vec3(.085,.06,.08), (1.-smoothstep(1.02,1.9,l/R))*.86); wetE = max(wetE, 1.-smoothstep(1.0,1.3,l/R));
    if(l < R*1.02 && dot(q, vLn) > 0.){ vec3 n = q/l; vec3 hx = normalize(cross(g, vec3(0.,0.,1.))), hy = cross(hx, g); float a = acos(clamp(dot(n,g),-1.,1.)), pu = length(vec2(dot(n,hx)*.62, dot(n,hy))), ir = smoothstep(.86,.80,a), fib = dn(vec2(atan(dot(n,hx), dot(n,hy))*9., a*5.)); ball = 1.;
      vec3 w = mix(vec3(.60,.585,.47), vec3(.45,.20,.15), pow(1.-abs(dn(n.xz*7.+float(e)*3.)*2.-1.), 12.)*.55*smoothstep(.6,1.2,a)); w = mix(w, mix(vec3(.10,.13,.11), vec3(.42,.47,.38), fib)*mix(1., .25, smoothstep(.6,.82,a)), ir); float hole = smoothstep(.36,.29,pu); w = mix(w, vec3(.006), hole); sk = mix(w, vec3(.42,.45,.42), .04+.08*dn(n.xz*3.));
      vec3 L = vP-uTP.xyz; float ll = length(L), co = dot(L/ll, uTD.xyz); eyeLit += vec3(.62,.95,.70)*mix(.10,1.,hole)*ir*uTP.w*(smoothstep(.55,.97,co)*.85+.08)*(e == 0 ? 1. : .7)/(1.+ll*ll*.10)*.30*smoothstep(.7,2.2,ll); } } }      // light that falls in comes straight back out, as with everything that lives where it is dark
diffuseColor.rgb = sk*mix(.10,1.,vAo*vAo)*mix(1., .45, smoothstep(-.004,.012,vP.y-flatAt(vP.x))*step(.02,uW.x)*step(uW.y,.01));      // out of the water it is wet, and dark with it
`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(.30+.28*(1.-r1.w)+.1*mo, .2, .8), .07, ball);').replace('#include <normal_fragment_maps>', 'normal = normalize(normal+(1.-ball)*(viewMatrix*vec4(r1.xyz*.35+r2.xyz*.3,0.)).xyz);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= vAo; reflectedLight.directSpecular *= vAo; reflectedLight.indirectSpecular *= vAo*vAo; { float ed = 1.-saturate(dot(normal, normalize(vViewPosition))); reflectedLight.indirectDiffuse += diffuseColor.rgb*uSelf*vec3(.66,.78,.72)*(.25+ed*ed); }')
        .replace('#include <opaque_fragment>', /* glsl */`outgoingLight += eyeLit;
if(uBig > 1.02 && vP.y > flatAt(vP.x)+.004){      // the exit sign is behind it: a wet edge, and water running down its sides
  float bk = min(uBig-1., 1.), nv = saturate(dot(normal, normalize(vViewPosition))), top = normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz).y*normal.y, ed = pow(1.-nv, 3.6)*smoothstep(.05,.8,top+.45*normal.x)*(.35+.65*dn(vec2(vL.z*19., 3.))), an = abs(atan(vL.x, -vL.y+1e-4)), hi = vP.y-flatAt(vP.x);
  float ru = smoothstep(.52,.80, dn(vec2(vL.z*34., hi*5.+uT*2.6))*.65+dn(vec2(vL.z*83.+an*2., hi*11.+uT*4.1))*.35), gl = pow(saturate(1.-abs(normal.x*.8+normal.y*.25-.35)), 6.);
  outgoingLight += bk*(vec3(.10,.19,.135)*(ed*1.5+ru*(.05+.9*ed)*.42)+vec3(.13,.16,.145)*ru*gl*.16+vec3(.09,.15,.12)*(1.-smoothstep(.0,.03,hi))*.22); }
` + COMP + '#include <opaque_fragment>');
    }; mat.customProgramCacheKey = () => 'deepbody3';
    const b = this.mesh = new THREE.Mesh(g, mat); b.frustumCulled = false; b.receiveShadow = true; b.name = 'deep body'; mat.userData.sways = true;
    // lanyards: flat ribbons round the neck, each with a staff card at its end. They trail, they spread on the surface when it lies still beside you, and they rise round its face when it stands
    const NH = 46, hp = [], ha = [], hi = [], r = P.rng(77); for (let i = 0; i < NH; i++) {
      const a = (i + r() * 0.8) / NH * 6.2832, L = 0.34 + r() * 0.62, sd = (i * 0.618 + r() * 0.1) % 1, tc = 1 - 0.1 / L, o = hp.length / 3, x = Math.cos(a) * 0.056, y = Math.sin(a) * 0.05 - 0.004, z = -0.125 - 0.07 * r(), rows = [...Array.from({ length: 11 }, (_, k) => [k / 10 * tc, 0.0034]), [tc + 0.012 / L, 0.0028], [tc + 0.0125 / L, 0.0275], [tc + 0.055 / L, 0.0275], [1, 0.0275]];
      rows.forEach(([t, w]) => { for (const side of [-1, 1]) { hp.push(x, y, z); ha.push(t, side * w, L, sd); } }); for (let k = 0; k < rows.length - 1; k++) { const b = o + k * 2; hi.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setAttribute('normal', new THREE.Float32BufferAttribute(hp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); hg.setAttribute('hair', new THREE.Float32BufferAttribute(ha, 4)); hg.setIndex(hi);
    const hm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, side: THREE.DoubleSide }); hm.defines = { STANDARD: '', GI_MOVES: '' }; hm.userData.sways = true;
    hm.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 hair; varying vec3 vP, vC; uniform float uFan, uUp;\n' + COMMON + BEND).replace('#include <beginnormal_vertex>', /* glsl */`
float ht = hair.x, hl = hair.z, sd = hair.w; vec3 hc, hq; vec2 od = normalize(position.xy);
for(int e = 0; e < 2; e++){ float t = max(0., ht+(e == 0 ? -.03 : .03)), a = t*hl, w1 = uT*(.55+sd*.4)+sd*40.; vec3 p = position;
  p.xy += od*(.012+.07*t)+vec2(sin(w1+t*4.+sd*30.), cos(w1*.8+t*5.))*.05*t; p.z -= a*.94; { vec2 R = mix(vec2(.062,.055), vec2(.175,.115), smoothstep(-.24,-.42,p.z)), q = p.xy/R; float l = length(q); if(l < 1.) p.xy = q/max(l,.1)*R; }
  { vec3 u = position; float s = od.x < 0. ? -1. : 1.; u.xy += vec2(od.x*(.10+.16*sin(t*2.6))*1.25+s*.05*t+.03*sin(w1+t*5.), -.03-.05*t+od.y*.05*t); u.z += a*(.80+.3*sd)-.05*sin(t*3.14)+.02*sin(w1*1.3+t*6.); p = mix(p, u, uUp); }
  vec3 c; mat3 f; spine(p.z, c, f); vec3 q = c+f*vec3(p.xy, 0.);
  if(uFan > .001){ vec3 c0; mat3 f0; spine(-.10, c0, f0); float fa = sd*6.2832*3.+t*(.5+.9*sin(sd*61.))+sin(t*4.+uT*.3+sd*9.)*.22*t+sin(uT*.35+sd*17.)*.14, fr = .05+a*(.62+.5*fract(sd*7.7)); vec3 fp = vec3(c0.x+cos(fa)*fr, 0., c0.z+sin(fa)*fr); fp.y = flatAt(fp.x)+wh(fp.xz)+.002+.004*sin(sd*50.+t*7.+uT*.4)-.02*exp(-t*9.); q = mix(q, fp, uFan*smoothstep(.0,.12,t+.02)); }   // it lies just under the surface: the ribbons open on it like something that flowers at night
  if(e == 0) hc = q; else hq = q; }
vec3 hT = normalize(hq-hc+1e-5), hV = normalize(cameraPosition-hc), hS = normalize(cross(hT, hV)+1e-5), hN = cross(hS, hT); { float a = (sin(uT*(.35+.3*sd)+sd*31.)*1.25+.2)*(1.-uFan*.8); hS = hS*cos(a)+hN*sin(a); } vec3 objectNormal = normalize(cross(hS, hT)); vC = vec3((ht-(1.-.0875/hl))/(.0875/hl), sign(hair.y), sd);`).replace('#include <begin_vertex>', 'vec3 transformed = mix(hc,hq,.5)+hS*hair.y; vP = transformed;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vC; uniform float uComp, uK, uSelf; uniform vec4 uTP, uTD; vec3 eyeLit;\n' + COMMON).replace('#include <color_fragment>', /* glsl */`
{ float k = floor(vC.z*5.); vec3 c = k < 1. ? vec3(.10,.13,.22) : k < 2. ? vec3(.25,.07,.06) : k < 3. ? vec3(.09,.17,.12) : k < 4. ? vec3(.20,.19,.17) : vec3(.06,.06,.07); c *= .75+.5*dn(vP.xz*60.); eyeLit = vec3(0.);
  if(vC.x > -.02){ vec2 u = vec2(vC.y*.5+.5, vC.x); c = vec3(.62,.61,.54)*(.8+.3*dn(u*7.+vC.z*50.)); c = mix(c, vec3(.13,.20,.27), step(.0,u.y)*step(u.y,.16)); { vec2 q = (u-vec2(.5,.44))/vec2(.30,.24); if(max(abs(q.x),abs(q.y)) < 1.){ c = vec3(.30,.32,.31); float h = length((q-vec2(0.,-.1))*vec2(1.6,1.15)), b = length((q-vec2(0.,1.15))*vec2(.95,1.3)); c = mix(c, mix(vec3(.50,.43,.36), vec3(.36,.38,.35), dn(q*5.+vC.z*90.)), step(min(h,b),.75)); c = mix(c, vec3(.12,.10,.09), step(h,.80)*step(q.y,-.42)); c = mix(c, vec3(.44,.42,.37), smoothstep(.45,.1,length(q-vec2(0.,-.05)))*.9); } }      // on every card there is somebody, and the water has taken the face
    if(u.y > .74 && u.y < .94) c = mix(c, vec3(.10), step(.55, fract((u.y-.74)*12.))*step(.16,u.x)*step(u.x,.5+.35*fract(vC.z*37.+floor((u.y-.74)*12.)*.4))*.8); vec3 L = vP-uTP.xyz; float ll = length(L); eyeLit = c*uTP.w*smoothstep(.75,.97,dot(L/ll,uTD.xyz))/(1.+ll*ll*.3)*.10; } diffuseColor.rgb = c; }`).replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb*uSelf*.35+eyeLit; if(uComp > .5 && vP.y < flatAt(vP.x)-.01){ eyeLit *= 0.; outgoingLight = min(outgoingLight, .12)*.5; }\n' + COMP + '#include <opaque_fragment>');
    }; hm.customProgramCacheKey = () => 'deepcards1'; const h = this.hair = new THREE.Mesh(hg, hm); h.name = 'lanyards'; h.frustumCulled = false; h.receiveShadow = true; b.visible = h.visible = false; group.add(b, h);
    this.spots = Array.from({ length: NB }, () => V());
  }
  // put it somewhere at once, lying straight behind its head
  put(x, z, yaw, depth = this.depth) { this.yaw = yaw; this.depth = depth; this.head.set(x, 0, z); this.trail.length = 0; for (let i = 0; i < 130; i++) this.trail.push([x - Math.sin(yaw) * i * 0.05, z - Math.cos(yaw) * i * 0.05]); this.speed = 0; }
  go(x, z) { const T = this.trail; let d = Math.hypot(x - T[0][0], z - T[0][1]); this.head.x = x; this.head.z = z; if (d < 0.05) return; const [ax, az] = T[0], n = Math.min(40, Math.floor(d / 0.05)); for (let i = 1; i <= n; i++) T.unshift([ax + (x - ax) * i * 0.05 / d, az + (z - az) * i * 0.05 / d]); T.length = Math.min(T.length, 130); }
  // lay the 24 points: along the way the head has come, swaying, each at its depth under the surface
  lay(dt, yOf) {
    const S = this.water.sp, T = this.trail, L = LONG / (NB - 1), q = Math.hypot(this.head.x - T[0][0], this.head.z - T[0][1]); this.swim += dt * (1.6 + (this.speed || 0) * 2.6); const B = this.water.U.uBoxS.value.set(99, -99, 99, -99);
    for (let i = 0; i < NB; i++) { const s = i * L, k = Math.max(0, s - q) / 0.05, j = Math.min(T.length - 2, Math.floor(k)), f = Math.min(1, k - j); let x, z, dx, dz; if (s < q) { const u = s / q; x = lerp(this.head.x, T[0][0], u); z = lerp(this.head.z, T[0][1], u); } else { x = lerp(T[j][0], T[j + 1][0], f); z = lerp(T[j][1], T[j + 1][1], f); } { const a = T[Math.max(0, j - 2)], b = T[Math.min(T.length - 1, j + 3)]; dx = a[0] - b[0]; dz = a[1] - b[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
      const am = this.sway * ss(0.3, 2.2, s) * (1 + s * 0.12), w = Math.sin(s * 1.9 - this.swim * 1.7) * am, X = x + dz * w, Z = z - dx * w, room = this.water.room(X, Z) < 0.1; const px = room ? x : X, pz = room ? z : Z; let y = yOf ? yOf(px, s) : this.water.at(px) - this.depth - 0.03 * Math.sin(s * 1.3 - this.swim * 0.7) * ss(0.4, 1.4, s) + this.arch * Math.exp(-(((s - this.archAt) / (this.archW || 0.62)) ** 2)) - (this.nod || 0) * ss(0.7, 0, s);
      S[i].set(px, y, pz, this.roll + this.headRoll * ss(1.3, 0.1, s)); this.spots[i].set(px, y, pz); B.x = Math.min(B.x, px - 0.3); B.y = Math.max(B.y, px + 0.3); B.z = Math.min(B.z, pz - 0.3); B.w = Math.max(B.w, pz + 0.3); }
  }
  // where the two eyes point, in the head's own directions. at: a point in the world, or none; a, b: how much each of them minds it. Left alone they wander, each its own way
  gaze(dt, t, at = null, a = 0, b = a) {
    const S = this.water.sp, T = this._t ||= V(), X = this._x ||= V(), Y = this._y ||= V(), D = this._d ||= V(); T.set(S[0].x - S[2].x, S[0].y - S[2].y, S[0].z - S[2].z).normalize(); X.crossVectors(this.ref, T).normalize(); Y.crossVectors(T, X); { const w = S[0].w, c = Math.cos(w), s = Math.sin(w), x = X.x * c + Y.x * s, y = X.y * c + Y.y * s, z = X.z * c + Y.z * s; Y.set(Y.x * c - X.x * s, Y.y * c - X.y * s, Y.z * c - X.z * s); X.set(x, y, z); }
    [[this.U.uEyeA.value, a, 0], [this.U.uEyeB.value, b, 5.3]].forEach(([v, k, n]) => { const i = Math.sin(t * 0.31 + n) + Math.sin(t * 0.83 + n * 2), j = Math.sin(t * 0.27 + n * 3) + Math.cos(t * 0.71 + n); const w = this._w ||= V(); w.set(i * 0.33, 1, j * 0.3).normalize(); if (at && k > 0) { D.set(at.x - S[0].x + T.x * 0.11, at.y - S[0].y + T.y * 0.11, at.z - S[0].z + T.z * 0.11).normalize(); const q = V(D.dot(X), D.dot(Y), D.dot(T)); q.y = Math.max(q.y, 0.62 * Math.hypot(q.x, q.z), 0.05); w.lerp(q.normalize(), k).normalize(); } v.lerp(w, 1 - Math.exp(-dt * (k > 0.5 ? 16 : 3))).normalize(); });      // an eye does not glide to a thing, it jumps
  }
  show(on, hair = on) { this.mesh.visible = on; this.hair.visible = hair; }
}

// ---------- what floats ----------
// Every piece rides the waves by itself (the shader reads them); only where it drifts to is worked out here.
function sheet() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 724; const g = c.getContext('2d'); g.fillStyle = '#d9d6c8'; g.fillRect(0, 0, 512, 724); g.fillStyle = '#26282c'; g.font = '600 25px Helvetica, Arial'; g.fillText('EXIT INTERVIEW', 46, 74); g.font = '15px Helvetica, Arial'; g.fillText('Form 7, to be completed on the last day', 46, 100); g.fillRect(46, 116, 420, 2);
  const L = ['1.  Reason for leaving', '2.  Would you come back?', '3.  Who will notice that you are gone?', '4.  Can you swim?', '5.  How long can you hold your breath?', '6.  Who is standing behind you?']; L.forEach((s, i) => { const y = 160 + i * 84; g.font = '17px Helvetica, Arial'; g.fillText(s, 46, y); g.globalAlpha = 0.45; g.fillRect(46, y + 30, 420, 1.3); g.fillRect(46, y + 52, 420, 1.3); g.globalAlpha = 1; }); g.fillStyle = '#2a3a78'; g.font = 'italic 21px "Bradley Hand", "Comic Sans MS", cursive'; g.fillText('no', 60, 160 + 84 + 24); g.fillText('no', 60, 160 + 3 * 84 + 24);
  for (let i = 0; i < 60; i++) { const x = Math.random() * 512, y = Math.random() * 724, r = 20 + Math.random() * 120, q = g.createRadialGradient(x, y, r * 0.5, x, y, r); q.addColorStop(0, 'rgba(96,84,52,.05)'); q.addColorStop(0.92, 'rgba(82,70,44,.10)'); q.addColorStop(1, 'rgba(82,70,44,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const merge = list => { const g = new THREE.BufferGeometry(), out = { position: [], normal: [], color: [], uv: [] }; for (const [q, col, rough = 0.6] of list) { const n = q.index ? q.toNonIndexed() : q, k = n.attributes.position.count; out.position.push(...n.attributes.position.array); out.normal.push(...n.attributes.normal.array); const c = new THREE.Color(col); for (let i = 0; i < k; i++) { out.color.push(c.r, c.g, c.b); out.uv.push(rough, 0); } } for (const k in out) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], k === 'uv' ? 2 : 3)); return g; };
const boxAt = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)), tube = (r0, r1, h, x, y, z, rx = 0, rz = 0, n = 12) => new THREE.CylinderGeometry(r0, r1, h, n).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z));
const pad = (w, h, d, x, y, z) => { const g = new THREE.SphereGeometry(0.5, 18, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * Math.min(0.5, Math.abs(v) ** 0.42 * 0.67); p.setXYZ(i, f(p.getX(i)) * w + x, f(p.getY(i)) * h + y, f(p.getZ(i)) * d + z); } g.computeVertexNormals(); return g; };
class Flotsam {
  constructor(world, group, water) {
    Object.assign(this, { world, water, on: 0, kinds: [] }); const U = water.U, r = P.rng(4242);
    const float = (mat, soft) => { mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); if (!soft) { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRg;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRg = uv.x;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRg;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRg;'); }
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + COMMON).replace('#include <project_vertex>', (soft ? 'vec4 fq = instanceMatrix*vec4(transformed, 1.); fq.y += flatAt(fq.x)+wh(fq.xz)+bulge(fq.xz)+.004*sin(uT*.8+fq.x*9.);' : 'vec4 fc = instanceMatrix*vec4(0.,0.,0.,1.), fq = instanceMatrix*vec4(transformed, 1.); { float e = .09, h = wh(fc.xz), gx = (wh(fc.xz+vec2(e,0.))-wh(fc.xz-vec2(e,0.)))/(2.*e), gz = (wh(fc.xz+vec2(0.,e))-wh(fc.xz-vec2(0.,e)))/(2.*e); vec3 d = fq.xyz-fc.xyz; float lx = uW.y/(1.+exp(-(fc.x-uW.z)/uW.w)); fq.y += flatAt(fc.x)+h+bulge(fc.xz)+d.x*clamp(gx*1.4+lx,-.5,.5)+d.z*clamp(gz*1.4,-.5,.5); fq.x -= d.y*clamp(gx*1.4+lx,-.5,.5); fq.z -= d.y*clamp(gz*1.4,-.5,.5); }') + 'vec4 mvPosition = viewMatrix*fq; gl_Position = projectionMatrix*mvPosition;'); }; mat.customProgramCacheKey = () => 'float' + (soft ? 1 : 0); return mat; };
    const add = (name, n, geo, mat, o) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.receiveShadow = true; m.name = name; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); this.kinds.push({ m, n, o, list: Array.from({ length: n }, () => ({ x: 0, z: 0, y: 0, a: r() * 6.28, vx: 0, vz: 0, va: 0, tilt: [(r() - 0.5) * (o.lean || 0) * 2, (r() - 0.5) * (o.lean || 0) * 2], r: o.r })) }); };
    const pg = new THREE.PlaneGeometry(0.21, 0.297, 4, 6).rotateX(-Math.PI / 2); { const p = pg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 0.004 + 0.006 * Math.sin(p.getX(i) * 21 + 1) * Math.sin(p.getZ(i) * 13)); pg.computeVertexNormals(); }
    add('papers', 54, pg, float(new THREE.MeshStandardMaterial({ map: sheet(), roughness: 0.42, side: THREE.DoubleSide }), true), { r: 0.12, from: 2, sink: 0 });
    const cup = new THREE.LatheGeometry([[0, 0], [0.027, 0], [0.0285, 0.002], [0.038, 0.098], [0.0405, 0.1], [0.0398, 0.103], [0.0368, 0.1], [0.0268, 0.005], [0, 0.004]].map(p => new THREE.Vector2(...p)), 22); cup.translate(0, -0.05, 0); cup.rotateZ(1.32);
    const hard = float(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));      // all that is stiff shares one material; how rough it is stands in uv.x
    add('cups', 16, merge([[cup, '#c9c6bb', 0.55]]), hard, { r: 0.06, from: 2, sink: 0.004, lean: 0.2 });
    const file = merge([[boxAt(0.075, 0.315, 0.285, 0, 0, 0, 0, 0, 1.5), '#20262b'], [boxAt(0.066, 0.3, 0.27, 0.0, 0.004, 0.012, 0, 0, 1.5), '#b9b5a4'], [boxAt(0.0772, 0.15, 0.062, 0.01, 0.0, -0.113, 0, 0, 1.5), '#c9c7bd']]); add('files', 8, file, hard, { r: 0.19, from: 2, sink: -0.012, lean: 0.12 });
    const jug = new THREE.LatheGeometry([[0, -0.235], [0.1, -0.235], [0.132, -0.215], [0.135, -0.14], [0.13, -0.13], [0.135, -0.12], [0.135, -0.03], [0.13, -0.02], [0.135, -0.01], [0.135, 0.1], [0.12, 0.15], [0.05, 0.2], [0.028, 0.215], [0.028, 0.255], [0, 0.257]].map(p => new THREE.Vector2(...p)), 28).rotateZ(1.5); add('bottles', 3, merge([[jug, '#0a0f11', 0.12]]), hard, { r: 0.24, from: 3, sink: 0.055, lean: 0.06 });
    // an office chair on its back: castors in the air, the seat under water
    const ch = [[pad(0.47, 0.085, 0.45, 0, 0.0, 0), '#22262a'], [pad(0.42, 0.52, 0.07, 0, -0.27, 0.33), '#22262a'], [tube(0.025, 0.025, 0.24, 0, 0.16, 0), '#0f1011'], [tube(0.016, 0.016, 0.2, 0, 0.32, 0), '#8c9091']]; for (let i = 0; i < 5; i++) { const a = i * 1.2566, c = Math.cos(a), s = Math.sin(a); ch.push([new THREE.BoxGeometry(0.29, 0.026, 0.036).translate(0.15, 0.415, 0).rotateY(-a), '#15171a'], [tube(0.027, 0.027, 0.045, c * 0.285, 0.455, s * 0.285, 1.57, i), '#0c0c0d']); } const cg = merge(ch); cg.rotateX(0.5); cg.rotateZ(0.16); cg.translate(0, -0.06, 0); add('chairs', 3, cg, hard, { r: 0.36, from: 3, sink: 0, lean: 0.1 });
  }
  // strew them about, by a fixed die, in places somebody could stand; near: nothing where the player is looking
  scatter(seed = 9) { const r = P.rng(seed * 7919), A = P.ROOMS.filter(q => q.id !== 'exit' && q.id !== 'toilets'); for (const k of this.kinds) for (const f of k.list) { let n = 0; do { const q = A[Math.floor(r() * r() * 1.3 * A.length) % A.length] || A[0]; f.x = lerp(q.x0 + 0.3, q.x1 - 0.3, r()); f.z = lerp(q.z0 + 0.3, q.z1 - 0.3, r()); } while ((this.water.room(f.x, f.z) < f.r + 0.05 || k.o.r > 0.2 && !this.world.canStand(f.x, f.z)) && n++ < 30); f.vx = f.vz = f.va = 0; } }
  // the pieces that lie in the last corridor when it leans
  corridor() { const r = P.rng(31); let i = 0; for (const k of this.kinds) for (let j = 0; j < (k.o.r > 0.3 ? 1 : Math.ceil(k.n * 0.42)); j++) { const f = k.list[j]; f.x = lerp(27, 34, r()); f.z = lerp(15.5, 16.7, r()); i++; } return i; }
  update(dt, t, G, body, stage) {
    const big = this.big ||= this.kinds.filter(k => k.o.r > 0.15).flatMap(k => k.list); if (this.water.level > 0.05 || this.water.lean) for (let i = 0; i < big.length; i++) for (let j = 0; j < i; j++) { const a = big[i], b = big[j], dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) || 0.01, o = a.r + b.r - d; if (o > 0) { const q = o * dt * 3 / d; a.vx += dx * q; a.vz += dz * q; b.vx -= dx * q; b.vz -= dz * q; } }
    const p = G.player, W = this.water, M = this._m ||= new THREE.Matrix4(), Q = this._q ||= new THREE.Quaternion(), E = this._e ||= new THREE.Euler(), S = this._s ||= V(1, 1, 1), X = this._p ||= V(), pv = p.vel, afloat = clamp((W.level - 0.05) / 0.08);
    for (const k of this.kinds) { const show = stage >= k.o.from && W.full > 0.3; k.m.visible = show; if (!show) continue; k.list.forEach((f, i) => {
      const af = Math.max(afloat, W.lean && f.x > LEAN0 ? 1 : 0); if (af > 0.01) {
        const n = i * 1.7 + k.n, sx = Math.sin(f.z * 0.7 + t * 0.05 + n) * 0.03, sz = Math.cos(f.x * 0.6 - t * 0.04 + n) * 0.03; let ax = sx * 0.4, az = sz * 0.4; const push = (x, z, vx, vz, r, s) => { const dx = f.x - x, dz = f.z - z, d2 = dx * dx + dz * dz, R = r + f.r; if (d2 > R * R * 6) return; const g = Math.exp(-d2 / (R * R)); ax += (vx * 1.7 + dx / (Math.sqrt(d2) + 0.05) * Math.hypot(vx, vz) * 1.3) * g * s; az += (vz * 1.7 + dz / (Math.sqrt(d2) + 0.05) * Math.hypot(vx, vz) * 1.3) * g * s; f.va += (dx * vz - dz * vx) * g * s * dt * 3; };
        push(p.pos.x, p.pos.z, pv.x, pv.z, 0.4, 1.2); if (body.on) push(body.head.x, body.head.z, Math.sin(body.yaw) * body.speed, Math.cos(body.yaw) * body.speed, 0.6, 1); if (W.leaning > 0 && f.x > LEAN0 - 3) ax += W.leaning * 1.6 * (W.at(f.x) < H - 0.2 ? 1 : -0.6);
        const e = 0.09, d = W.room(f.x, f.z); if (d < f.r + 0.12) { const gx = W.room(f.x + e, f.z) - W.room(f.x - e, f.z), gz = W.room(f.x, f.z + e) - W.room(f.x, f.z - e), l = Math.hypot(gx, gz) || 1, q = (f.r + 0.12 - d) * 4; ax += gx / l * q; az += gz / l * q; if (d < f.r * 0.6) { f.x += gx / l * dt * 0.4; f.z += gz / l * dt * 0.4; } }
        const dr = Math.exp(-dt * 0.9); f.vx = clamp((f.vx + ax * dt * af) * dr, -1.6, 1.6); f.vz = clamp((f.vz + az * dt * af) * dr, -1.6, 1.6); f.va = clamp(f.va * dr, -1.5, 1.5); f.x += f.vx * dt; f.z += f.vz * dt; /* nothing big before the door, where the face is */ if (W.lean && f.r > 0.15) f.x = Math.min(f.x, f.r > 0.3 ? 35 : 38.4); f.a += (f.va + sx) * dt; }
      const top = W.at(f.x); let y = -k.o.sink + (k.o.from === 3 ? Math.min(0, W.level - 0.42) * 0 : 0); if (W.lean && top > H - 0.05) y += H - 0.03 - top - f.r * 0.3; X.set(f.x, y, f.z); M.compose(X, Q.setFromEuler(E.set(f.tilt[0], f.a, f.tilt[1])), S); k.m.setMatrixAt(i, M); }); k.m.instanceMatrix.needsUpdate = true; }
  }
}
// drops that fall and drops that are thrown up
class Drops {
  constructor(group, water) { const g = new THREE.SphereGeometry(0.5, 8, 6), m = new THREE.MeshStandardMaterial({ color: 0x9fb0ac, roughness: 0.08, metalness: 0.2 }); this.m = new THREE.InstancedMesh(g, m, 90); this.m.frustumCulled = false; this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.name = 'drops'; group.add(this.m); this.list = Array.from({ length: 90 }, () => ({ on: false, p: V(), v: V(), s: 0.01, fall: false })); this.water = water; this.n = 0; }
  add(p, v, s, fall = false, done = null) { const d = this.list[this.n = (this.n + 1) % this.list.length]; d.on = true; d.p.copy(p); d.v.copy(v); d.s = s; d.fall = fall; d.done = done; }
  splash(x, z, k = 1) { const y = this.water.at(x); for (let i = 0; i < 16 * k; i++) { const a = Math.random() * 6.28, r = Math.random(); this.add(V(x + Math.cos(a) * 0.1 * r, y + 0.02, z + Math.sin(a) * 0.1 * r), V(Math.cos(a) * (0.3 + r) * 1.1, 1 + Math.random() * 1.7 * k, Math.sin(a) * (0.3 + r) * 1.1), 0.004 + Math.random() * 0.011); } }
  update(dt) { const M = this._m ||= new THREE.Matrix4(), S = V(), q = new THREE.Quaternion(), Y = V(0, 1, 0), D = V(); let any = false; this.list.forEach((d, i) => { if (d.on) { any = true; d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt); if (d.p.y < Math.max(0.002, this.water.at(d.p.x))) { d.on = false; if (this.water.full > 0.4 || d.fall) this.water.ring(d.p.x, d.p.z, d.fall ? 0.07 : 0.05, d.fall ? 0.03 : 0.006); d.done?.(d.p); } } const sp = d.v.length(); D.copy(d.v).normalize(); q.setFromUnitVectors(Y, sp > 0.01 ? D : Y); S.set(d.s, d.s * (1 + sp * 0.9), d.s).multiplyScalar(d.on ? 1 : 0); this.m.setMatrixAt(i, M.compose(d.p, q, S)); }); this.m.instanceMatrix.needsUpdate = true; this.m.visible = any; }
}
// ---------- what it does ----------
export class Deep extends Fear {
  static tonight = new Set(); static taken = 0;      // how often it has had you: from below, from above with its face the wrong way up, from the side
  static load(out) { return [async () => { const r = await fetch('assets/office/deep-body.bin'); if (!r.ok) throw new Error('deep-body.bin ' + r.status); out.deepBody = await r.arrayBuffer(); }]; }
  constructor(scene, assets, world) {
    super(scene, assets, world, INFO); const w = this.water = new Water(scene, world, this.group); this.body = new Body(world, this.group, w, assets.office.deepBody); this.flot = new Flotsam(world, this.group, w); this.drops = new Drops(this.group, w); this.blank();
  }
  blank() { Object.assign(this, { mode: 'away', T: 0, A: 0, stir: 0, stirHigh: 0, felt: null, way: null, wayT: 0, goalAt: null, breached: false, brushed: 0, patN: 0, patR: new Float32Array(NP), drip: Array.from({ length: 7 }, () => ({ x: 0, z: 0, t: 1 + Math.random() * 3, on: false })), leg: 0, under: false, lift: 0, underT: 0, drown: 0, meet: 0, passT: 6, passes: 0, pass: null, tiltT: -1, told: {}, freed: 0, G0: null, saved: null, camT: 0, side: 1, blow: false, hunts: 0, sunk: false, heave: null, deck: ['touch', 'echo', 'chair'], odd: null, oddT: 9, levelT: 0, path: [], meT: 0, meOn: 0, meDone: false, heaveT: 5, glance: null, late: [], idle: 15, fear_: 0, fan: 0, dread: 0, snd: 0, sigh: 0 }); }
  get G() { return this.world.G || window.G; }      // the story may ask for a stage before the world has had its first frame
  get P() { return this.G.player; }

  // ---------- called by the story ----------
  start() { this.reset(); super.start(); this.blank(); this.hold(); }
  // take hold of the player's legs and of the camera. Undone by letGo()
  hold() {
    const G = this.G || window.G, W = this.world, p = G.player, me = this; if (this.held) return; this.held = p;
    const wrap1 = (o, k, make) => { const was = Object.hasOwn(o, k) ? o[k] : null, f = o[k] = make(o[k]); return () => { if (o[k] === f) { if (was) o[k] = was; else delete o[k]; } }; };      // somebody else (director.js) may have a hand on the same thing: theirs is called, and given back
    const a = wrap1(W, 'move', go => function (q, dx, dz, ...o) { if (q === p.pos && me.held) { const k = me.wade(dx, dz); dx *= k; dz *= k; } return go.call(W, q, dx, dz, ...o); }), b = wrap1(p, 'place', go => function (dt) { go.call(p, dt); if (me.held) me.lens(dt || 0); }); this.undo = () => { a(); b(); };
  }
  letGo() { if (!this.held) return; this.undo(); this.held = null; }
  // how much of a step is left in this much water
  wade(dx) { const d = Math.max(0, this.water.full > 0.5 ? this.water.at(this.P.pos.x) : 0); let k = this.under ? 0.74 : d < 0.05 ? 1 : lerp(0.93, 0.6, clamp((d - 0.1) / 0.55)) * lerp(1, 0.86, clamp((d - 0.7) / 0.5)); if (this.water.lean > 0.05 && this.P.pos.x > LEAN0 - 1) k *= dx > 0 ? (this.P.pos.x > 40.3 && this.freed < 3.6 ? 0 : 1.06) : 0.9; return k; }
  omen(k = 0) {      // a drip in front of you, and a dark patch under it that was not there
    if (!this.G || this.level > 0) { if (this.level > 0 && this.level < 3) { this.body.on || this.glimpse(); return true; } return false; } const s = this.spotAhead(2.2, 6); if (!s) return false; const i = this.patN < NP ? this.patN++ : Math.floor(Math.random() * NP); if (this.patR[i] < 0.02) this.water.pat[i].set(s.x, s.z, 0.02, 0); this.patR[i] = Math.min(1.1, this.patR[i] + 0.32 + 0.5 * k); const d = this.drip[i % 7]; Object.assign(d, { x: this.water.pat[i].x, z: this.water.pat[i].y, on: true, t: 0.1, keep: true }); if (this.water.level < 0.005) { this.water.level = this.water.goal = 0.006; } return true;
  }
  stage(n, now = false) {
    super.stage(n, now); this.levelT = 0; const w = this.water; if (this.held && this.state === 'gone') this.state = 'quiet'; w.stage = n; w.fullGoal = [0, 0.66, 1, 1][n]; w.fullRate = 1 / 13; w.goal = DEEP[n]; w.level = Math.max(w.level, 0.006); w.rate = [0.02, 0.0032, 0.013, 0.026][n]; w.obsT = 0;
    if (n === 1 && !this.patN && this.G) for (let i = 0; i < 4; i++) { const s = this.spotAhead(1.5, 7, i > 1) || this.P.pos; w.pat[i].set(s.x, s.z, 0.05, 0); this.patN++; } if (n >= 1) this.patR.fill(n === 1 ? 1.5 : 3.2);
    if (n === 2) { w.walk(true); this.flot.scatter(9); } if (now) { w.level = w.goal; w.full = w.fullGoal; for (let i = 0; i < this.patN; i++) w.pat[i].z = this.patR[i]; w.still(); w.walk(true); } else { this.sound('deep_groan', this.far(6), 0.8); this.say('deep_gulp', 0.5, 1.2); }
    this.lamps(n);
  }
  hunt(pressure = 0.4) { const was = this.state; super.hunt(pressure); if (this.state !== 'hunt') return; if (was !== 'hunt') { this.hunts++; this.sunk = false; } if (!this.held) this.hold(); if (this.mode === 'away' || this.mode === 'leave') { this.appear(); } }
  calm() { super.calm(); if (this.mode !== 'away' && this.mode !== 'grab' && this.mode !== 'heave') { this.mode = 'leave'; this.T = 0; this.way = null; this.goalAt = null; } this.A = 0; }
  hear(pos, loud) { if (this.mode === 'roam' || this.mode === 'seek') this.A = Math.min(1.2, this.A + loud * 0.05 * this.near(pos)); }
  face() {
    super.face(); this.hold(); const w = this.water; if (this.level < 1) { this.stage(1, true); } this.level = 3; w.stage = 3; w.goal = 0.05; w.rate = 0.09; w.full = w.fullGoal = 1; this.mode = 'away'; this.body.on = false; this.body.show(false); w.walk(true); this.flot.corridor(); this.keepLamps(); this.world.light('exit', 0.85, { rate: 3 }); this.tiltT = -1; this.passes = 0; this.passT = 7; this.pass = null; this.freed = 0;
  }
  // on another fear's night: a puddle, something in it, and it dries
  cameo(k = 0.5) {
    if (this.active || this.cam || !this.G) return false; if (this.G.director?.first) Deep.tonight = new Set(); if (this.inrush(k)) return true;   // the first meeting is where a night begins
    const s = this.spotAhead(1.7, 3.6); if (!s) return false; const w = this.water; this.cam = { t: 0, x: s.x, z: s.z, k, yaw: Math.random() * 6.28, dur: 5.2 }; this.lamp = true; this.group.visible = true; this.wasWater = this.world.water; w.level = w.goal = 0.012; w.full = w.fullGoal = 0; w.pat.forEach(q => q.set(0, 0, 0, 0)); w.pat[0].set(s.x, s.z, 0.02, 0); w.pat[1].set(s.x + rnd(-0.5, 0.5), s.z + rnd(-0.5, 0.5), 0.02, 0); w.still(); w.walk(true); this.sound('drip', { x: s.x, y: 0.1, z: s.z }, 1); return true;
  }
  // The other fear of a mixed night: a film of water in patches, drips, and now and then the long shadow under it. No lamps, no legs, no picture: those belong to the main fear
  second(k = 0.5) {
    if (!(k > 0)) return this.reset(); if (this.active && !this.guest) return; const first = !this.guest, w = this.water; if (first) this.reset(); super.second(k); if (first) { this.blank(); this.state = 'guest'; w.film = true; this.nextT = 7; w.level = 0.006; for (let i = 0; i < NP; i++) { const s = this.spotAhead(1.5, 8, i > 3) || this.spotRound(2, 9); if (s) w.pat[this.patN++].set(s.x, s.z, 0.03, 0); } w.still(); w.obsT = 0; }
    this.level = 1; this.patR.fill(k > 0.65 ? 1.5 : 1.1); w.stage = 1; w.goal = DEEP[1]; w.rate = 0.0032; w.fullGoal = k > 0.65 ? 0.66 : 0.44; w.fullRate = 1 / 20;
  }
  visit(dt, t, G) {
    this.pressure = 0.1 + 0.35 * this.guest; if (this.mode === 'away') { this.nextT -= dt; if (this.nextT < 0) { this.outT = 0; this.appear(); this.nextT = rnd(24, 44); } return; }
    this.outT += dt; if (this.outT > 24 && this.mode === 'roam') { this.mode = 'leave'; this.T = 0; this.way = this.goalAt = null; } this.think(dt, t, G);
  }
  reset() {
    const own = !this.guest, mine = own && (this.active || this.touched); super.reset(); const w = this.water, G = this.G; this.letGo(); this.giveLamps(); if (G) { for (const k of ['breath', 'dread', 'shake', 'exposure']) if (mine) G.fx[k] = 0; for (const l of mine ? ['deep_water', 'deep_below', 'o_fear'] : ['deep_water', 'deep_below']) G.audio.set(l, 0); this.murky(G, false); this.lampBack(); } this.touched = false; this.cam = null; this.lamp = false; this.mode = 'away'; this.body.on = false; this.body.show(false); this.body.arch = this.body.headRoll = this.body.roll = 0; this.body.ref.set(0, 1, 0);
    w.level = w.goal = -0.02; w.full = w.fullGoal = w.lean = 0; w.leaning = 0; w.hush = w.film = false; w.pat.forEach(q => q.set(0, 0, 0, 0)); w.U.uShade.value = w.U.uGlow.value.w = w.U.uBul.value.w = 0; w.still(); w.fog.visible = false; w.murkM.uniforms.uThick.value = 1; w.murkM.uniforms.uMeet.value = 0; w.U.uMe.value.w = w.U.uRun.value = 0; this.body.U.uUp.value = 0; this.body.U.uBig.value = 1; for (const k of this.flot.kinds) k.m.visible = false; for (const d of this.drops.list) d.on = false; this.world.water = -1; this.blank();
  }

  // ---------- lamps ----------
  keepLamps() { this.saved ||= this.world.lamps.map(l => [l.goal, l.rate, l.flicker, l.power, l.dead]); }
  // water in the wires: at two a few tubes shiver, at three more, and they are weaker
  lamps(n) { if (n < 2) return; this.keepLamps(); this.world.lamps.forEach((l, i) => { if (l.zone === 'exit') return; const q = (i * 0.618) % 1; if (q < (n === 2 ? 0.2 : 0.4)) l.flicker = Math.max(l.flicker, 0.35 + 0.3 * q); l.power = Math.min(l.power, n === 2 ? 0.85 : 0.62); }); }
  giveLamps() { if (!this.saved) return; this.world.lamps.forEach((l, i) => { const s = this.saved[i]; [l.goal, l.rate, l.flicker, l.power, l.dead] = s; }); this.saved = null; }
  // the one bare lamp that may be borrowed (props.js has it for the nearest exit sign)
  lampTake(x, y, z, k, color = 0x7fd8c0, dist = 6) { const l = this.world.lampLight; this.lampWas ||= [l.position.clone(), l.color.getHex(), l.intensity, l.distance]; l.position.set(x, y, z); l.color.setHex(color); l.intensity = k; l.distance = dist; }
  lampBack() { if (!this.lampWas) return; const l = this.world.lampLight, [p, c, i, d] = this.lampWas; l.position.copy(p); l.color.setHex(c); l.intensity = i; l.distance = d; this.lampWas = null; }

  // ---------- small helpers ----------
  sound(name, pos, gain = 1, rate = 1) { return this.G?.audio.play(name, { pos, gain, rate }); }
  say(name, gain = 1, rate = 1) { return this.G?.audio.play(name, { gain, rate }); }
  far(d) { const p = this.P?.pos || { x: 8, z: 8 }, a = Math.random() * 6.28; return { x: p.x + Math.cos(a) * d, y: 0.2, z: p.z + Math.sin(a) * d }; }
  near(pos) { const h = this.body.head; return clamp(1.6 - Math.hypot(pos.x - h.x, pos.z - h.z) / 8, 0.15, 1.4); }
  // a free spot of floor before the player's feet, or behind them
  spotAhead(a, b, back = false) { const p = this.P, W = this.world; for (let i = 0; i < 16; i++) { const y = p.yaw + (back ? Math.PI : 0) + rnd(-0.42, 0.42), d = rnd(a, b), x = p.pos.x - Math.sin(y) * d, z = p.pos.z - Math.cos(y) * d; if (P.roomAt(x, z) && W.canStand(x, z) && !W.blocked(p.pos.x, 0.3, p.pos.z, x, 0.3, z, 'sight')) return { x, z }; } return null; }
  // places it can swim to: round the player, between r0 and r1 away
  spotRound(r0, r1, hidden = false) { const p = this.P, W = this.world; let best = null, bs = -1; for (let i = 0; i < 22; i++) { const a = Math.random() * 6.28, d = rnd(r0, r1), x = p.pos.x + Math.cos(a) * d, z = p.pos.z + Math.sin(a) * d; if (!P.roomAt(x, z) || !W.canStand(x, z)) continue; const s = Math.random() + (hidden && W.blocked(p.eye.x, 1.2, p.eye.z, x, 0.5, z, 'sight') ? 1.5 : 0) + (hidden && !this.seen(x, 0.4, z) ? 1 : 0); if (s <= bs) continue; const w = W.path(x, z, p.pos.x, p.pos.z); if (!w) continue; bs = s; best = { x, z }; if (s > 2) break; } return best; }

  // ---------- swimming ----------
  appear(at = null) { const s = at || this.spotRound(6, 12, true) || this.spotRound(3.5, 8); if (!s) { this.mode = 'away'; this.T = -2; return; } const b = this.body; b.put(s.x, s.z, Math.random() * 6.28, this.depths().low); b.on = true; this.mode = 'roam'; this.T = 0; this.A = 0; this.way = null; this.goalAt = null; }
  glimpse() { const s = this.spotRound(4, 9); if (!s) return; this.appear(s); this.mode = 'leave'; }
  depths() { const l = this.water.level; return l < 0.1 ? { low: 0.06, high: 0.02, r: 0.32 } : l < 0.35 ? { low: 0.125, high: 0.075, r: 0.34 } : { low: 0.36, high: 0.15, r: 0.42 }; }
  // move the head towards a place, by the way world.path knows; true when there
  swimTo(x, z, v, dt, turn = 2.6) {
    const b = this.body, h = b.head; this.wayT -= dt; const g = this.goalWas; if (!this.way || this.wayT < 0 || !g || Math.hypot(g.x - x, g.z - z) > 0.6) { this.way = this.world.path(h.x, h.z, x, z); this.goalWas = { x, z }; this.wayT = 0.7; this.wi = 1; if (!this.way) return null; }
    const W = this.way; while (this.wi < W.length - 1 && Math.hypot(W[this.wi].x - h.x, W[this.wi].z - h.z) < 0.35) this.wi++; const q = W[Math.min(this.wi, W.length - 1)], last = this.wi >= W.length - 1, d = Math.hypot(q.x - h.x, q.z - h.z); if (last && d < 0.3) return true;
    const want = Math.atan2(q.x - h.x, q.z - h.z), da = wrap(want - b.yaw), tr = turn * (0.6 + b.speed); b.yaw += clamp(da, -tr * dt, tr * dt); const f = clamp(Math.cos(da) * 0.75 + 0.25, 0.08, 1); b.speed = damp(b.speed, v * f, 3, dt); this.move(Math.sin(b.yaw) * b.speed * dt, Math.cos(b.yaw) * b.speed * dt); return last && d < 0.45;
  }
  move(dx, dz) { const h = this.body.head, q = { x: h.x, z: h.z }; Object.getPrototypeOf(this.world).move.call(this.world, q, dx, dz, 0.16, 0.5);
    if (this.mode !== 'charge') { const p = this.P.pos, ex = q.x - p.x, ez = q.z - p.z, d = Math.hypot(ex, ez) || 0.01, R = 0.55; if (d < R) { const s = this.side * Math.hypot(dx, dz), c = { x: p.x + ex / d * R - ez / d * s, z: p.z + ez / d * R + ex / d * s }; Object.getPrototypeOf(this.world).move.call(this.world, q, clamp(c.x - q.x, -0.08, 0.08), clamp(c.z - q.z, -0.08, 0.08), 0.16, 0.5); } }      // round the legs, not through them
    this.body.go(q.x, q.z); }

  // ---------- the hunt ----------
  // roam: it goes round at a distance, and every ripple adds to A. seek: it has felt something and comes to look at that place. feel: it is beside you, and waits. charge: it knows. pass: it went by.
  think(dt, t, G) {
    const b = this.body, h = b.head, p = this.P, D = this.depths(), dist = Math.hypot(p.pos.x - h.x, p.pos.z - h.z), pr = this.pressure, film = this.water.level < 0.1; this.T += dt; let depth = D.low;
    if (this.stir > 0.34 && this.mode !== 'leave') { const f = clamp(1.55 - dist / 8, 0.12, 1.3); this.A = Math.min(1.25, this.A + (this.stir - 0.2) * f * (0.34 + 0.6 * pr) * dt); if (this.A > 0.42 || dist < 3) this.felt = { x: p.pos.x, z: p.pos.z, t }; } else this.A = Math.max(0, this.A - dt * (this.stir < 0.08 ? 0.11 : 0.06));
    const M = this.mode; if (M === 'roam') {
      if (!this.goalAt || this.T > 7) { const r = lerp(8, 4.2, pr); this.goalAt = this.spotRound(r * 0.7, r * 1.25) || this.goalAt; this.T = 0; if (!this.goalAt) return; } const r = this.swimTo(this.goalAt.x, this.goalAt.z, 0.75 + 0.5 * pr, dt); if (r || r === null) this.goalAt = null;
      if ((this.idle = (this.idle ?? 15) - dt) < 0 && dist < 11) { this.idle = lerp(27, 13, pr) * rnd(0.8, 1.2); this.A = 0.5; this.felt = { x: p.pos.x + rnd(-0.4, 0.4), z: p.pos.z + rnd(-0.4, 0.4), t }; }
      if (this.A > 0.45 && this.felt) { this.mode = 'turn'; this.T = 0; this.sound('deep_wake', { x: h.x, y: 0.2, z: h.z }, 1.1); this.lookAt = { ...this.felt }; }
      if (this.level >= 3 && !this.breached && !this.shown('back') && this.heaving(dt)) return;
    } else if (M === 'turn') {      // the wake stops, and turns
      const a = Math.atan2(this.felt.x - h.x, this.felt.z - h.z), da = wrap(a - b.yaw); b.speed = damp(b.speed, 0.28, 4, dt); b.yaw += clamp(da, -1.9 * dt, 1.9 * dt); this.move(Math.sin(b.yaw) * b.speed * dt, Math.cos(b.yaw) * b.speed * dt); depth = D.high; if (this.T > 1.25) { if (this.hunts > 2 && !this.sunk && !this.shown('sink') && this.level >= 2 && dist > 2.2 && dist < 9) { this.sunk = true; this.shown('sink', true); this.mode = 'sink'; G.audio.hush(2.6, 0.05, 0.25); this.mark('gone under'); } else this.mode = 'seek'; this.T = 0; this.way = null; }
    } else if (M === 'heave') { this.heaved(dt, t); return;
    } else if (M === 'sink') {      // the third time it does not come with a wake. It turns to you, and then there is nothing on the water at all
      depth = D.low + 0.35; b.depth = damp(b.depth, depth, 3, dt); const a = p.yaw + 0.5 * this.side; if (this.T > 0.8) this.swimTo(p.pos.x + Math.sin(a) * 1.1, p.pos.z + Math.cos(a) * 1.1, 2.6, dt, 5); if (this.stir > 0.34 && this.T > 1) { this.strike(); this.wind = 1.15; } else if (this.T > 3.6) { if (dist < 2) { this.mode = 'feel'; this.T = -0.6; this.turnSide = this.side; this.ang = Math.atan2(h.x - p.pos.x, h.z - p.pos.z); this.fan = 1; this.sound('deep_gulp', { x: h.x, y: 0.1, z: h.z }, 0.8, 0.75); this.mark('beside'); } else { this.mode = 'seek'; this.T = 0; this.way = null; } }
      return;
    } else if (M === 'seek') {
      depth = lerp(D.low, D.high, 0.6); const r = this.swimTo(this.felt.x, this.felt.z, (film ? 1.35 : 1.5) + 0.6 * pr, dt, 3.2); if (this.A >= 1 && dist < 7 && this.stir > 0.34) this.strike(); else if (dist < 1.5) { this.mode = 'feel'; this.T = 0; this.turnSide = Math.random() < 0.5 ? -1 : 1; this.ang = Math.atan2(h.x - p.pos.x, h.z - p.pos.z); this.fan = this.level >= 2 && this.brushed < 3 ? 1 : 0; this.mark('beside'); } else if (r || r === null) { if (this.A > 0.3 && r) this.A -= dt * 0.2; else { this.mode = 'roam'; this.goalAt = null; this.A = 0; } }
    } else if (M === 'feel') {      // round your legs, slowly, for a few seconds. Whoever moves now has it
      const R = 0.95 + 0.1 * Math.sin(t * 0.9); this.ang += this.turnSide * dt * 0.62; const x = p.pos.x + Math.sin(this.ang + this.turnSide * 0.3) * R, z = p.pos.z + Math.cos(this.ang + this.turnSide * 0.3) * R, d = Math.hypot(x - h.x, z - h.z), a = Math.atan2(x - h.x, z - h.z); b.yaw += clamp(wrap(a - b.yaw), -3 * dt, 3 * dt); b.speed = damp(b.speed, Math.min(0.75, d * 2.2), 4, dt); this.move(Math.sin(b.yaw) * b.speed * dt, Math.cos(b.yaw) * b.speed * dt); depth = D.high;
      if (this.T > 0.8 && this.stir > 0.09) { this.fear_ = (this.fear_ || 0) + dt * (this.stir > 0.24 ? 0.6 + this.stir * 2.4 : 0.36); if (this.fear_ > 0.5) this.strike(true); } else this.fear_ = Math.max(0, (this.fear_ || 0) - dt * 0.7); if (this.T > 4.6 - pr) { this.brushed++; this.fear_ = 0; this.A = 0; this.mode = 'pass'; this.T = 0; this.goalAt = this.spotRound(6, 10) || this.spotRound(3, 7); this.sound('deep_wake', { x: h.x, y: 0.2, z: h.z }, 0.6, 0.85); }
      if (!p.breathHeld && this.T > 1 && this.T < 1.1) p.kick(0.004, 0, 0);
    } else if (M === 'charge') {
      if (this.T < this.wind) { b.speed = damp(b.speed, 0.15, 6, dt); b.yaw += clamp(wrap(Math.atan2(p.pos.x - h.x, p.pos.z - h.z) - b.yaw), -4 * dt, 4 * dt); this.move(Math.sin(b.yaw) * b.speed * dt, Math.cos(b.yaw) * b.speed * dt); depth = D.high; if (this.stir > 0.3) this.felt = { x: p.pos.x, z: p.pos.z, t }; }
      else { depth = D.high * 0.9; if (this.stir > 0.22) this.felt = { x: p.pos.x, z: p.pos.z, t }; const r = this.swimTo(this.felt.x, this.felt.z, 3.3 + 0.7 * pr, dt, 6);
        if (dist < 0.75) { // Whoever hurries is taken. Whoever only went on creeping when it had turned to them gets a blow first; from the third stage on that is good for once: the first blow says what to do
          if (this.stirHigh > (this.level >= 3 && this.blow ? 0.16 : 0.25)) { this.catch(); return; } if (this.stirHigh > 0.16) { this.blow = true; if (!this.guest && !this.told.still) { this.told.still = 1; this.G.ui.say('When it turns towards you, stand still.', 4); } } this.shove(); } else if (r || r === null || this.T > 6) { this.A = 0; this.shove(dist < 1.6 ? 0.6 : 0); } }
    } else if (M === 'pass') { const r = this.goalAt ? this.swimTo(this.goalAt.x, this.goalAt.z, this.T < 1.2 ? 1.9 : 1.1, dt, 3) : true; this.A = Math.min(this.A, 0.3); if (this.T > 9 - 4 * pr || r === true && this.T > 4 || r === null) { this.mode = 'roam'; this.goalAt = null; this.T = 0; } }
    else if (M === 'leave') { this.goalAt ||= this.spotRound(9, 16, true) || this.spotRound(5, 9); const r = this.goalAt ? this.swimTo(this.goalAt.x, this.goalAt.z, 1.5, dt, 3) : true; depth = D.low + 0.05 + this.T * 0.05; if (r || r === null || this.T > 9) { b.on = false; this.mode = 'away'; } }
    b.depth = damp(b.depth, depth, 2, dt);
    this.fan = this.mode === 'feel' ? this.fan : 0; b.U.uFan.value = damp(b.U.uFan.value, this.fan && this.T > 0.7 ? 1 : 0, 1.6, dt); if (this.fan) b.depth = damp(b.depth, 0.115, 2, dt);
  }
  // what has been shown tonight is not shown again, not even after a death, when the whole building is made anew
  shown(what, set = false) { const S = Deep.tonight, was = S.has(what); if (set) S.add(what); return was; }
  mark(what) { if (this.G.director?.fear === this) this.G.director.mark?.('deep: ' + what); }
  // Once a night, near: a back comes up out of the water, and goes on coming. There is no sound until the water runs off it
  // Whoever keeps the eyes on the floor hears it first, and may look up
  heaving(dt) {
    const p = this.P, W = this.world; if ((this.heaveT = (this.heaveT ?? 7) - dt) > 0) return false; this.heaveT = 0.25; const low = p.look.pitch < -0.4, s = this.spotAhead(4, 5); if (!s) return false; let best = null, bs = 2.4;
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, d = k => { let n = 0; for (; n < 5 && W.canStand(s.x + Math.sin(a) * n * k, s.z + Math.cos(a) * n * k); n += 0.3); return n; }, f = d(1), g = d(-1), to = Math.atan2(p.pos.x - s.x, p.pos.z - s.z), v = Math.min(f, 3) + Math.min(g, 3) * 0.7 + Math.abs(Math.sin(a - to)) * 1.4 - (Math.cos(a - to) > 0.4 ? 2 : 0); if (v > bs) { bs = v; best = a; } } if (best === null) return false;
    this.breached = true; this.shown('back', true); this.mode = 'heave'; this.T = 0; this.heave = { x: s.x, z: s.z, yaw: best, d: -0.75, wet: false, off: 0, low }; this.body.put(s.x - Math.sin(best) * 0.75, s.z - Math.cos(best) * 0.75, best, this.depths().low); this.body.speed = 0.5; this.goalAt = null; this.way = null; this.G.audio.hush(2.8, 0.06, 0.4); return true;
  }
  heaved(dt, t) {
    const q = this.heave, b = this.body, h = b.head, D = this.depths(), v = lerp(0.6, 1.05, ss(0, 4, q.d)), x0 = h.x, z0 = h.z;      // the arch stays where it is, the body runs through it
    if (q.d < 0.4) { b.speed = v; this.move(Math.sin(q.yaw) * v * dt, Math.cos(q.yaw) * v * dt); } else { if (!this.goalAt) { for (let i = 0; i < 12 && !this.goalAt; i++) { const g = this.spotRound(5, 10); if (g && Math.cos(Math.atan2(g.x - h.x, g.z - h.z) - q.yaw) > 0.2) this.goalAt = g; } this.goalAt ||= this.spotRound(4, 9) || { x: h.x, z: h.z }; } if (this.swimTo(this.goalAt.x, this.goalAt.z, v, dt, 1.4)) this.goalAt = null; } q.d += Math.max(0.25 * dt, Math.hypot(h.x - x0, h.z - z0));
    if (q.d > -0.45 && q.d < 0.05 && (Math.abs(wrap(Math.atan2(this.P.pos.x - q.x, this.P.pos.z - q.z) - this.P.look.yaw)) > 0.62 || this.world.blocked(this.P.pos.x, 1, this.P.pos.z, q.x, 1, q.z, 'sight'))) { this.heave = null; this.breached = false; Deep.tonight.delete('back'); this.heaveT = 1.5; b.arch = 0; b.U.uBig.value = 1; this.mode = 'pass'; this.T = 0; this.goalAt = this.spotRound(5, 9) || this.spotRound(3, 7); return; }      // you have turned away: it keeps it for another time
    const k = ss(-0.35, 0.8, q.d) * (1 - ss(3.7, 4.9, q.d)); b.depth = damp(b.depth, D.low, 2, dt); b.arch = (D.low + 0.30) * k; b.archAt = clamp(q.d, 0.35, 4.6); b.archW = 1.0; b.U.uBig.value = 1 + 1.9 * k; q.k = k;
    if (k > (q.low ? 0.12 : 0.55) && !q.wet) { q.wet = true; this.mark('the back'); this.sound('deep_breach', { x: q.x, y: 0.5, z: q.z }, 0.42, 0.72); } if (k > 0.3 && (q.off -= dt) < 0) { q.off = 0.022; const a = b.spots[clamp(Math.round(b.archAt / LONG * (NB - 1)) + Math.round(rnd(-3, 3)), 1, NB - 1)]; if (Math.random() < 0.12) this.water.ring(a.x + rnd(-0.4, 0.4), a.z + rnd(-0.4, 0.4), 0.1, 0.02); this.drops.add(V(a.x + rnd(-0.15, 0.15), a.y + 0.03, a.z + rnd(-0.15, 0.15)), V(rnd(-0.2, 0.2), rnd(-0.1, 0.2), rnd(-0.2, 0.2)), rnd(0.004, 0.011)); }
    if (q.d > 5) { this.heave = null; b.arch = 0; b.archW = 0; b.U.uBig.value = 1; this.mode = this.state === 'hunt' ? 'pass' : 'leave'; this.T = 0; this.A = 0; this.goalAt = this.spotRound(5, 9) || this.spotRound(3, 7); this.sound('deep_groan', { x: q.x, y: 0.2, z: q.z }, 0.5, 0.8); }
  }

  // ---------- while nobody is hunted: things of which only half is known ----------
  unease(dt, t, G) {
    const p = this.P, w = this.water, lv = Math.max(0, w.at(p.pos.x)), v = Math.hypot(p.vel.x, p.vel.z) * (p.moving > 0.05 ? 1 : 0), T = this.path; this.levelT += dt; if (this.level === 2) w.goal = DEEP[2] + 0.085 * clamp((this.levelT - 20) / 120); else if (this.level === 3) w.goal = DEEP[3] + 0.09 * clamp((this.levelT - 30) / 150);      // it never stands still, it is only slow
    if (!T.length || Math.hypot(p.pos.x - T[0][0], p.pos.z - T[0][1]) > 0.1) { T.unshift([p.pos.x, p.pos.z]); T.length = Math.min(T.length, 60); } this.mirror(dt, t, G, lv, v); const o = this.odd, free = this.mode === 'away' && this.state !== 'hunt' && !this.facing && !p.frozen;
    if (!o && free && this.level >= 3 && this.levelT > 20 && v > 0.3 && !this.breached && !this.shown('back') && this.heaving(dt)) { this.body.on = true; return; }      // it need not be hunting to be there
    if (!o) { if (free && lv > 0.02 && this.deck.length && (this.oddT -= dt) < 0) { this.oddT = 2; const k = this.deck[0]; if (this.shown(k)) this.deck.shift(); else if (k === 'echo' ? v > 0.4 && T.length > 38 : k === 'chair' ? this.level >= 3 : v < 0.2 && lv > 0.1) { const c = k === 'chair' ? this.chairBy() : null; if (k !== 'chair' || c) { this.deck.shift(); this.shown(k, true); this.odd = { k, t: 0, i: 34, stops: 0, was: true, c }; this.mark(k); if (k === 'echo') this.told.echo = (this.told.echo || 0) + 1; } } else if (k === 'chair' && this.level < 3 || Math.random() < 0.5) this.deck.push(this.deck.shift()); } return; }
    if (!free && o.k !== 'chair') { this.odd = null; this.oddT = rnd(20, 34); return; } o.t += dt; const end = () => { this.odd = null; this.oddT = rnd(26, 48); };
    if (o.k === 'touch') {      // something goes past the leg, once
      if (!o.done) { o.done = true; const a = p.yaw + (this.side = -this.side) * 1.5; o.a = a; const x = p.pos.x - Math.sin(a) * 0.22, z = p.pos.z - Math.cos(a) * 0.22, c = G.settings.calm ? 0.5 : 1; p.kick(0.006 * c, 0.010 * c * this.side, 0.008 * c); w.ring(x, z, 0.12, 0.02); this.sound('deep_gulp', { x, y: 0.1, z }, 0.7, 0.7); o.x = x; o.z = z; o.y = p.yaw + 0.4 * this.side; }
      if (o.t > 0.25 && o.t < 3) { o.x += Math.sin(o.y) * 1.25 * dt; o.z += Math.cos(o.y) * 1.25 * dt; if (w.room(o.x, o.z) > 0.15) w.push(o.x, o.z, 0.22, Math.sin(o.y) * 1.25, Math.cos(o.y) * 1.25, lerp(0.2, 0, o.t / 3)); } if (o.t > 3) end();
    } else if (o.k === 'echo') {      // your own wake, a few steps behind. When you stop it takes two steps more, and each time it stops nearer
      const gap = [30, 19, 11][Math.min(2, o.stops)], stop = v < 0.25; let go = 0; if (!stop) { o.was = true; go = o.i > gap + 4 ? 1.35 : 0.0; o.st = 0; } else { o.st = (o.st || 0) + dt; if (o.i > gap - 5) go = 0.9; else if (o.was && o.st > 0.4) { o.was = false; o.stops++; const q = T[Math.min(T.length - 1, Math.round(o.i))]; w.ring(q[0], q[1], 0.16, 0.022); this.sound('deep_gulp', { x: q[0], y: 0.1, z: q[1] }, 0.35, 0.9); } }
      if (T[0][0] !== o.hx || T[0][1] !== o.hz) { o.hx = T[0][0]; o.hz = T[0][1]; o.i = Math.min(58, o.i + 1); } const n = Math.min(T.length - 2, Math.max(4, o.i)), q = T[Math.floor(n)], u = T[Math.floor(n) - 1] || q; if (go) { o.i = Math.max(5, o.i - go * 10 * dt); const l = Math.hypot(u[0] - q[0], u[1] - q[1]) || 1; w.push(q[0], q[1], 0.2, (u[0] - q[0]) / l * 1.3, (u[1] - q[1]) / l * 1.3, 0.24); if ((o.s = (o.s || 0.3) - dt) < 0) { o.s = 0.58; w.ring(q[0], q[1], 0.12, 0.03); this.sound('step_water', { x: q[0], y: 0.05, z: q[1] }, 0.34, 0.78); } }
      if (this.seen(q[0], 0.2, q[1]) > 0.3) { o.eye = (o.eye || 0) + dt; if (o.eye > 0.35) { w.ring(q[0], q[1], 0.3, -0.03); G.audio.hush(1.4, 0.08, 0.35); end(); return; } } if (o.t > 34 || o.stops > 2 && o.st > 2.5) end();
    } else { const f = o.c; if (o.t < 1.1) { f.vx += o.c.dx * 2.4 * dt; f.vz += o.c.dz * 2.4 * dt; f.va += 1.1 * dt; w.push(f.x - f.dx * 0.4, f.z - f.dz * 0.4, 0.3, f.dx, f.dz, 0.3); } if (!o.done) { o.done = true; this.sound('chair_roll', { x: f.x, y: 0.1, z: f.z }, 0.7, 0.55); this.sound('deep_wake', { x: f.x, y: 0.1, z: f.z }, 0.6, 0.8); } if (o.t > 3) end(); }
  }
  // a floating chair beside you that something is about to move out of its way
  chairBy() {
    const p = this.P, w = this.water, L = this.flot.kinds.find(k => k.m.name === 'chairs').list; let c = L.find(f => Math.hypot(f.x - p.pos.x, f.z - p.pos.z) < 2.6); if (!c) { c = L.find(f => !this.seen(f.x, 0.6, f.z, 30)); if (!c) return null; let ok = false; for (let i = 0; i < 14 && !ok; i++) { const a = p.yaw + Math.PI + rnd(-1.5, 1.5), d = rnd(1.3, 2.2), x = p.pos.x - Math.sin(a) * d, z = p.pos.z - Math.cos(a) * d; if (w.room(x, z) > 0.4 && !this.seen(x, 0.6, z) && !this.world.blocked(p.pos.x, 0.6, p.pos.z, x, 0.6, z, 'sight')) { c.x = x; c.z = z; ok = true; } } if (!ok) return null; }
    const a = Math.atan2(c.x - p.pos.x, c.z - p.pos.z) + 1.9 * this.side; c.dx = Math.sin(a); c.dz = Math.cos(a); return c;
  }
  // Whoever stands still and looks down sees a dark somebody in the water who does the same, a moment late. Once a night there is a face in it, asleep; then it is not asleep. Whoever looks up finds nobody
  mirror(dt, t, G, lv, v) {
    const p = this.P, W = this.world, L = this.late, M = this.water.U.uMe.value, D = this.water.U.uMeD.value, y = p.look.yaw, pit = p.look.pitch; L.push([t, p.pos.x - Math.sin(y) * 0.72, p.eye.y, p.pos.z - Math.cos(y) * 0.72, y]); while (L.length > 2 && L[1][0] < t - 0.55) L.shift(); const q = L[0], down = ss(-0.16, -0.40, pit), still = lv > 0.03 && this.level >= 2 && this.mode === 'away' && !this.under && !this.facing && !this.G0 ? 1 - ss(0.3, 1.1, v) : 0; let want = down * still * 0.45; const O = this.meO; D.w = 1;
    if (O) { O.t += dt; D.z = ss(2.2, 2.45, O.t); const top = lv + 0.42, up = pit > -0.10 || !still; want = O.end ? 0 : 1; M.y = lerp(O.y, top, ss(0, 2.0, O.t)) - 0.16 * ss(2.6, 5.6, O.t); { const a = O.yaw; M.x = O.x - Math.sin(a) * O.f; M.z = O.z - Math.cos(a) * O.f; }      // it has stopped following you. It comes up as far as the skin of the water
      if (O.t > 2.2 && !O.a) { O.a = 1; G.audio.hush(2.6, 0.06, 0.2); this.shown('face', true); this.mark('reflection opens its eyes'); } if (!O.end && (up || O.t > 6.4)) { O.end = O.t; if (up) M.w = 0; this.water.ring(M.x, M.z, 0.22, -0.04); if (O.a) { this.sound('deep_gulp', { x: M.x, y: 0.1, z: M.z }, 0.6, 0.8); if (up) this.mark('nobody there'); } else this.meDone = false; } if (O.end && O.t > O.end + 0.8) { this.meO = null; D.z = 0; this.meT = -6; } }
    else { M.x = q[1]; M.y = q[2]; M.z = q[3]; D.x = Math.cos(q[4]); D.y = -Math.sin(q[4]); D.z = 0; this.meT = want > 0.2 && this.state !== 'hunt' ? this.meT + dt : Math.min(this.meT, 0); if (this.meT > 1.1 && !this.meDone && !this.shown('face') && !this.odd) { this.meDone = true; const e = Math.max(0.4, p.eye.y - lv); let f = 0.72, a = y; for (const o of [0, 0.35, -0.35, 0.7, -0.7]) { const d = clamp(e / Math.tan(clamp(0.26 - pit, 0.42, 1.4)), 0.45, 2.3); if (W.canStand(p.pos.x - Math.sin(y + o) * d, p.pos.z - Math.cos(y + o) * d)) { f = d * (1 + 0.3 / e); a = y + o; break; } } M.w = 0; D.x = Math.cos(a); D.y = -Math.sin(a); this.meO = { t: 0, y: q[2], x: p.pos.x, z: p.pos.z, yaw: a, f }; } }
    M.w = damp(M.w, want, want > M.w ? 2.5 : 9, dt);
  }
  strike(close = false) { this.mode = 'charge'; this.T = 0; this.wind = close ? 0.55 : 0.75; this.way = null; this.felt = { x: this.P.pos.x, z: this.P.pos.z }; const h = this.body.head; this.sound('deep_wake', { x: h.x, y: 0.2, z: h.z }, 1.8, 1.25); if (!this.guest) this.say('o_sting_small', 0.7); }
  // it went for you and found nothing that moved: a blow against the legs, and it is past
  shove(k = 1) { const p = this.P, c = this.G.settings.calm ? 0.4 : 1, h = this.body.head; if (k) { p.kick(0.03 * c * k, (Math.random() - 0.5) * 0.05 * c * k, 0.04 * c * k); this.sound('deep_splash', { x: h.x, y: 0.3, z: h.z }, 1.2 * k); this.drops.splash(h.x, h.z, k); this.water.ring(h.x, h.z, 0.3, -0.05 * k); } this.mode = 'pass'; this.T = 0; this.A = 0; this.stirHigh = 0; this.goalAt = this.spotRound(7, 11) || this.spotRound(3, 7); }

  // ---------- caught ----------
  // Everything stops. The surface goes flat. Then there is no floor.
  catch() { if (this.guest) { this.outT = 99; this.shove(); this.hurt(); return; } if (this.state === 'grab' || this.facing && this.faced >= 1) return; const p = this.P, c = p.camera; this.G0 = { t: 0, x: c.position.x, y: c.position.y, z: c.position.z, yaw: p.look.yaw, pitch: p.look.pitch, w: Math.max(0.01, this.water.at(p.pos.x)), was: this.under, ...[{ turn: 0, jaw: 1, late: 0.35 }, { turn: Math.PI * 0.93, jaw: 0.7, late: 0.5 }, { turn: 1.15 * this.side, jaw: 1.25, late: 0.25 }][Deep.taken++ % 3], tilt: rnd(-0.12, 0.12), look: rnd(0.55, 0.8), lamp: Math.random() < 0.5 ? -1 : 1 }; this.mode = 'grab'; super.catch(); this.G.audio.hush(1.75, 0.02, 0.12); this.say('deep_under', 1.2); this.body.arch = 0; }
  grab(dt, G) {
    const g = this.G0, b = this.body, calm = G.settings.calm, t = g.t, w = this.water; b.arch = 0; b.U.uBig.value = 1; w.hush = true; if (!g.down && t > 0.2) { g.down = true; if (!g.was) { this.say('deep_splash', 0.9); } }
    // it comes up out of the black straight below, face first
    const k = ss(0.36, 1.2, t), e = 1 - (1 - k) ** 2, r = lerp(1.7, 0.35, e) - (calm ? 0 : 0.075 * ss(1.3, 1.6, t)), P0 = this.P.camera, f = this._gf ||= V(), u = this._gu ||= V(), rt = this._gr ||= V(); P0.matrixWorld.extractBasis(rt, u, f); f.negate(); { const c = Math.cos(g.turn), s = Math.sin(g.turn), a = this._ga ||= V(); a.copy(u); u.multiplyScalar(c).addScaledVector(rt, s); rt.multiplyScalar(c).addScaledVector(a, -s); } const hx = P0.position, S = w.sp, off = lerp(-0.36, 0.05, e), sway = Math.sin(t * 5) * 0.02 * (1 - e);
    b.on = true; b.show(t > 0.25); b.ref.copy(f).negate(); b.U.uJaw.value = g.jaw * ss(0.85, 1.55, t); b.U.uFan.value = 0; b.U.uUp.value = ss(0.7, 1.5, t); b.U.uSelf.value = 0.05 * ss(0.35, 0.9, t); for (let i = 0; i < NB; i++) { const s = i * LONG / (NB - 1) - 0.13, bend = Math.max(0, s - 0.15) ** 1.5 * 0.34, side = Math.sin(s * 1.6 + t * 2.2) * 0.08 * ss(0.2, 1.4, s); S[i].set(hx.x + f.x * (r + bend + 0.05) + u.x * (off - s) + rt.x * (side + sway), hx.y + f.y * (r + bend + 0.05) + u.y * (off - s) + rt.y * (side + sway), hx.z + f.z * (r + bend + 0.05) + u.z * (off - s) + rt.z * (side + sway), 0.07 * Math.sin(t * 2) + g.tilt); }
    b.gaze(dt, this.age, P0.position, t > g.look ? 1 : 0, t > g.look + g.late ? 1 : 0);      // first one eye finds you, then the other
    P0.matrixWorld.extractBasis(rt, u, f); f.negate(); w.U.uShade.value = 0; w.murkM.uniforms.uThick.value = lerp(g.was ? 1.6 : 0.8, 0.3, ss(0.3, 0.9, t)); w.murkM.uniforms.uMeet.value = ss(0.5, 1, t); const q = P0.position; this.lampTake(q.x + f.x * 0.13 + u.x * 0.10 + rt.x * 0.40 * g.lamp, q.y + f.y * 0.13 + u.y * 0.10 + rt.y * 0.40 * g.lamp, q.z + f.z * 0.13 + u.z * 0.10 + rt.z * 0.40 * g.lamp, 0.62 * ss(0.3, 0.8, t), 0xcfe0cf, 2.4); G.fx.shake = calm ? 0 : 0.5 * (t > 0.15 && t < 0.5 ? 1 : 0) + 0.2 * ss(1.3, 1.6, t); G.fx.breath = ss(0.2, 0.6, t) * 0.8; this.touched = true;
  }

  // ---------- what the water does to the camera ----------
  lens(dt) {
    const p = this.held, c = p.camera, w = this.water; if (!this.active) return; const g = this.G0, calm = (this.G || window.G).settings.calm ? 0.35 : 1;
    if (g) { g.t += dt; const t = g.t, k = ss(0.16, calm < 1 ? 0.75 : 0.46, t), pull = 1.02 * k + 0.16 * Math.max(0, t - 0.4), y0 = g.was ? g.y : lerp(g.y, g.w + 0.1, ss(0, 0.2, t) * 0.12), y = g.was ? g.y - pull * 0.35 : lerp(y0, g.w - 0.92, k) - 0.12 * Math.max(0, t - 0.46); c.position.set(g.x, y, g.z); c.rotation.set(lerp(g.pitch, -0.62, ss(0.1, 0.7, t)), g.yaw + Math.sin(t * 3) * 0.04 * calm, (Math.sin(t * 4.1) * 0.12 * k + 0.1 * k) * calm, 'YXZ'); c.updateMatrixWorld(true); p.eye.setFromMatrixPosition(c.matrixWorld); this.under = c.position.y < g.w; return; }
    const x = p.pos.x, d = w.full > 0.5 ? w.at(x) : 0, own = c.position.y, T = this.age; let want = own;
    if (d > 0.9) { if (p.stance === 'stand') want = Math.max(own, Math.min(d + 0.11 + Math.sin(T * 1.1) * 0.012, H - 0.17)); else want = Math.min(H - 0.3, Math.max(0.5, Math.min(own, d - 0.24), Math.min(1.5, d - 0.78))); } this.lift = damp(this.lift, want - own, this.under ? 2.6 : 3.4, dt); c.position.y += this.lift; const was = this.under; this.under = d > 0.1 && c.position.y < d - (was ? -0.02 : 0.035);
    if (this.under) { this.sw = (this.sw || 0) + dt; c.position.y += Math.sin(this.sw * 1.15) * 0.022 * calm; c.rotation.z += Math.sin(this.sw * 0.83) * 0.05 * calm; c.rotation.x += Math.sin(this.sw * 1.15 + 1) * 0.018 * calm; c.rotation.y += Math.sin(this.sw * 0.6) * 0.03 * calm; }
    if (w.lean > 0) { const q = this._tq ||= new THREE.Quaternion(), Z = this._tz ||= V(0, 0, 1); c.quaternion.premultiply(q.setFromAxisAngle(Z, Math.atan(w.lean) * ss(26.1, 28.8, x))); }
    c.updateMatrixWorld(true); p.eye.setFromMatrixPosition(c.matrixWorld);
  }

  // ---------- the last corridor ----------
  // The building leans. The water of the whole floor runs down to the far end, and the door out is at the bottom of it.
  lastWay(dt, t, G) {
    const w = this.water, p = this.P, x = p.pos.x, b = this.body, h = b.head, calm = G.settings.calm, lamp = this.world.lamps.filter(l => l.zone === 'exit'); const d = w.at(x);
    if (this.freed) return this.release(dt, t, G);
    if (this.tiltT < 0) { if (x > 28.6) { this.tiltT = 0; this.sound('deep_groan', { x: 38, y: 1, z: 16.1 }, 2); this.say('deep_groan', 0.9, 0.8); this.say('lift_groan', 0.6, 0.7); G.audio.hush(0.6, 0.1); p.kick(calm ? 0.01 : 0.04, 0, calm ? 0.01 : 0.05); } return; }
    this.tiltT += dt; const k = ss(0, 11, this.tiltT), goal = LEAN * k; w.leaning = (goal - w.lean) / Math.max(dt, 1e-3) * 12 + 0.12 * k; w.lean = goal; w.goal = lerp(0.05, 0.0, k); w.rate = 0.02; if (this.tiltT < 10.5) { G.fx.shake = calm ? 0 : 0.16 * Math.sin(Math.PI * this.tiltT / 10.5) ** 2; this.touched = true; if ((this.snd -= dt) < 0) { this.snd = 1.3; this.sound('deep_splash', { x: lerp(33, 38, Math.random()), y: 0.6, z: 16.1 }, 0.7, 0.8); w.ring(rnd(32, 37), 16 + rnd(-0.6, 0.6), 0.35, 0.03); } }
    // the lamps go under, one after another; the last one goes on burning down there
    lamp.forEach((l, i) => { const s = w.at(l.x) - H; l.power = s > -0.1 ? (i === 4 ? lerp(0.13, 0.02, ss(36.5, 40, x)) : 0.12) : 1; l.flicker = s > -0.35 && s < 0.4 ? 0.7 : i === 4 ? 0.15 : 0; if (i < 4 && x > l.x - 1.6 && this.underT > 1 && l.goal) { l.goal = 0; this.sound('panel_die', { x: l.x, y: H, z: l.z }, 0.6); } }); const L = lamp[4], gl = L.k * clamp((w.at(L.x) - 1.5) / 1); w.U.uGlow.value.set(L.x, Math.min(H - 0.15, w.at(L.x) - 0.2), L.z, gl * lerp(1.6, 0.8, ss(36.5, 40, x))); if (this.under) w.murkM.uniforms.uThick.value = lerp(1.7, 2.3, ss(36, 39, x)); w.murkM.uniforms.uMeet.value = ss(0.2, 1, this.meet); { const m = ss(0, 0.9, this.meet), e = p.eye; this.lampTake(lerp(L.x + 0.3, e.x + 0.4, m), lerp(H - 0.3, e.y + 0.26, m), lerp(L.z, 16.32, m), lerp(gl * lerp(2.4, 1.2, ss(36.5, 40, x)), 0.3, m), 0xa9cbb8, lerp(6, 1.05, m)); L.power *= 1 - 0.9 * m; w.U.uGlow.value.w *= 1 - 0.8 * m; p.torch.intensity *= 1 - 0.88 * m; if (this.glance && !m) { const g = this.glance.t, k = ss(0.35, 0.6, g) * (1 - ss(1.1, 1.35, g)), h = b.head; this.lampTake(h.x - 0.55, h.y + 0.14, lerp(h.z, e.z, 0.4), 0.42 * k + 0.02, 0xdfe8d8, 1.7); w.murkM.uniforms.uThick.value = lerp(1.7, 0.7, k); w.murkM.uniforms.uMeet.value = 0.55 * k; } }      // when it has risen, what light there is falls on its face, and the torch gives out
    // breath
    if (this.under) { this.underT += dt; if (!p.breathHeld) { p.lung = Math.max(0, p.lung - dt * 0.28); if (!this.told.hold && this.underT > 0.4) { this.told.hold = 1; G.ui.say('Hold your breath: <kbd>Space</kbd>', 3); } if (Math.random() < dt * 3) this.bubble(p.eye); } else p.lung = Math.min(1, p.lung + dt * 0.05); if (p.lung <= 0.004) { this.drown += dt; if (this.drown > 1.1) { this.catch(); return; } } else this.drown = Math.max(0, this.drown - dt); }
    else { this.drown = 0; if (this.wasUnder) { this.say('gasp', 0.8); this.say('deep_splash', 0.5, 1.2); } }
    // Above the water nothing helps any more, neither slow nor still: every time it goes by it is nearer. It does not come where the floor is dry.
    if (this.under) { this.passT = Math.max(this.passT, 4.5); this.passes = Math.max(0, this.passes - dt * 0.2); this.beside(dt, t, G); if (p.breathHeld) this.faced = Math.min(this.meet > 0.98 ? 1 : 0.94, this.faced + dt * (p.moving > 0.1 || x > 40.1 ? 1 / 9 : 1 / 22)); if (this.faced >= 1) { this.freed = 0.001; this.say('o_gone', 0.8); } }
    else { this.faced = Math.max(0, this.faced - dt * 0.02); if (d > 0.45 && k > 0.6) this.passT -= dt; else if (x < 29.5) { this.passes = Math.max(0, this.passes - dt * 0.12); } if (!this.pass && this.passT < 0) this.pass = { t: 0, side: (this.side = -this.side), n: Math.floor(this.passes), x0: x + 6.5 }; if (this.pass) this.passing(dt, t, G); else if (this.mode === 'beside') { this.mode = 'away'; b.on = false; } }
    this.wasUnder = this.under;
  }
  passing(dt, t, G) {
    const q = this.pass, p = this.P, b = this.body, w = this.water, last = q.n >= 2; if (!q.t) { b.put(Math.min(41, q.x0), 16.1 + q.side * 0.3, -Math.PI / 2, 0.5); b.on = true; b.arch = 0; this.sound('deep_wake', { x: q.x0, y: 1, z: 16.1 }, 1.5); } q.t += dt; const h = b.head, dx = p.pos.x - h.x, dz = p.pos.z + (last ? 0 : q.side * lerp(0.62, 0.42, q.n)) - h.z;
    b.speed = damp(b.speed, last ? 2.6 : 1.7, 2, dt); const past = h.x < p.pos.x - 0.2, a = past ? (h.x < p.pos.x - 1.3 || q.back ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(dx, dz); if (past && h.x < Math.max(28.8, p.pos.x - 1.6)) q.back = true; if (q.back) q.side2 = -q.side; b.yaw += clamp(wrap((q.back ? Math.atan2(3, (p.pos.z - q.side * 0.62) - h.z) : a) - b.yaw), -3.4 * dt, 3.4 * dt);
    const nx = clamp(h.x + Math.sin(b.yaw) * b.speed * dt, 27, 41.6), nz = clamp(h.z + Math.cos(b.yaw) * b.speed * dt, 15.42, 16.78); b.go(nx, nz); const dist = Math.hypot(p.pos.x - nx, p.pos.z - nz), sh = Math.max(0.03, w.at(nx)); b.depth = damp(b.depth, Math.min(sh * 0.55, lerp(0.34, last ? 0.0 : 0.03, ss(4.5, 1.6, dist))), 3, dt); w.push(nx, nz, 0.36, Math.sin(b.yaw) * b.speed, Math.cos(b.yaw) * b.speed, 0.14);
    if (!q.hit && dist < 0.95) { q.hit = true; if (last) { this.passes = 0; this.pass = null; this.catch(); return; } const c = G.settings.calm ? 0.4 : 1; p.kick(0.02 * c * (1 + q.n), 0.03 * c * q.side, 0.05 * c * q.side); this.sound('deep_splash', { x: nx, y: 1, z: nz }, 0.9); w.ring(nx, nz, 0.3, -0.03); if (q.n === 1 && !this.told.under) { this.told.under = 1; G.ui.say('It will take you up here. Go under: <kbd>C</kbd>', 4); } }
    if (q.t > 9 || q.back && nx > 40) { this.pass = null; this.passes += 1; this.passT = [6.5, 5, 4][Math.min(2, Math.floor(this.passes))]; b.on = false; b.show(false); }
  }
  // under water it swims beside you and does you no harm. It turns its face to you, a little more each second
  beside(dt, t, G) {
    const p = this.P, b = this.body, h = b.head, c = p.camera, w = this.water, e = p.eye; if (this.mode !== 'beside') { this.mode = 'beside'; this.bt = 0; this.pass = null; this.bs = p.pos.z > 16.1 ? -1 : 1; b.put(clamp(e.x + 5, 30, 41.7), 16.1, -Math.PI / 2, 0.5); b.on = true; this.by = e.y - 0.5; this.sound('deep_wake', { x: e.x + 4, y: 1, z: 16.1 }, 0.9, 0.7); }
    this.bt += dt; const T = this.bt, end = p.pos.x > 39.4 || this.meet > 0; if (T < 2.4) { b.speed = damp(b.speed, 2.6, 2, dt); const tz = 16.1 + this.bs * 0.5, tx = e.x - 3.2; b.yaw += clamp(wrap(Math.atan2(tx - h.x, tz - h.z) - b.yaw), -3 * dt, 3 * dt); if (h.x < e.x - 0.9) this.bt = 2.4; }
    else { const tx = clamp(end ? 41.2 : e.x + 0.95 + 0.12 * Math.sin(T * 0.7), 28, 41.55), tz = end ? 16.1 : clamp(p.pos.z + this.bs * 0.52, 15.45, 16.75), dd = Math.hypot(tx - h.x, tz - h.z); b.speed = damp(b.speed, clamp(dd * 2, 0.05, 3), 4, dt); if (dd > 0.12) b.yaw += clamp(wrap(Math.atan2(tx - h.x, tz - h.z) - b.yaw), -4.2 * dt, 4.2 * dt); }
    // once, soon after you went under: it changes sides in front of you, belly down, and goes through the beam with its face to the surface. Then the eyes come round
    if (!this.told.glance && !this.shown('glance') && T > 2.5 && !end && !this.freed && Math.abs(wrap(p.look.yaw + Math.PI / 2)) < 0.7) { this.told.glance = 1; this.shown('glance', true); this.glance = { t: 0, s: this.bs }; this.mark('face in the beam'); this.sound('deep_wake', { x: e.x + 1.2, y: 1, z: 16.1 }, 0.7, 0.6); }
    const g = this.glance; if (g) { g.t += dt; const k = g.t / 1.7, a = p.look.yaw, d = 1.0, m = lerp(-0.75, 0.8, k) * -g.s, x = e.x - Math.sin(a) * d - Math.cos(a) * 0, z = clamp(e.z - Math.cos(a) * d + m, 15.38, 16.82); b.speed = 1; b.yaw = g.s > 0 ? Math.PI : 0; b.go(clamp(x, 27, 41.6), z); this.by = damp(this.by, e.y - 0.07 + Math.tan(p.look.pitch) * d, 7, dt); b.headRoll = 0; if (k >= 1) { this.glance = null; this.bs = -this.bs; } this.dread = 0.4; return; }
    b.go(clamp(h.x + Math.sin(b.yaw) * b.speed * dt, 27, 41.65), clamp(h.z + Math.cos(b.yaw) * b.speed * dt, 15.4, 16.8)); this.by = damp(this.by, clamp(e.y - 0.16 + 0.05 * Math.sin(T * 0.9), 0.2, Math.min(H - 0.22, w.at(h.x) - 0.15)), 2.4, dt); b.headRoll = damp(b.headRoll, T > 2.8 && Math.sin(b.yaw) > 0 ? -this.bs * lerp(0.7, 1.25, this.faced) : 0, 1.8, dt); b.U.uSelf.value = 0.05;
    if (end && T > 2.4 && !this.freed) this.meet = Math.min(1, this.meet + dt / 2.6); else if (this.freed > 0.5 || !end) this.meet = Math.max(0, this.meet - dt / 1.6);
    this.dread = 0.4; if ((this.sigh -= dt) < 0) { this.sigh = 2.8 + Math.random() * 2; this.sound('deep_groan', { x: h.x, y: this.by, z: h.z }, 0.6, 1.3); } this.lampFace = true;
  }
  // before the door it rises off the floor, upright, and looks at you with its eyes shut
  stand(t) {
    const S = this.water.sp, e = this.P.eye, k = ss(0, 1, this.meet), hx = Math.min(41.25, e.x + lerp(1.3, 0.72, this.faced)), hy = Math.min(e.y + 0.07, H - 0.3), L = LONG / (NB - 1); for (let i = 0; i < NB; i++) { const s = i * L - 0.13, y = hy - s, over = Math.max(0, 0.32 - y), q = S[i]; q.set(lerp(q.x, hx - over * 0.96 + 0.10 * Math.sin(s * 1.5 + t * 0.7) * ss(0.2, 1, s), k), lerp(q.y, over ? 0.32 - 0.2 * ss(0, 0.5, over) : y, k), lerp(q.z, 16.1 + 0.09 * Math.sin(t * 0.6 + s) * ss(0, 0.8, s) + (over ? 0.3 * this.bs * ss(0, 1.2, over) : 0), k), lerp(q.w, 0.12 * Math.sin(t * 0.5), k)); } this.body.ref.set(-k, lerp(1, 0.6, k), 0.001).normalize();
  }
  // It lets go. The water leaves by the door.
  release(dt, t, G) {
    const w = this.water, b = this.body, h = b.head, f = (this.freed += dt); w.murkM.uniforms.uMeet.value = ss(0.2, 1, this.meet); if (f < 1.6) { this.beside(dt, t, G); this.P.lung = Math.max(this.P.lung, 0.12); return; } if (!this.told.out) { this.told.out = 1; this.sound('deep_groan', { x: 41.5, y: 1, z: 16.1 }, 1.6, 1.2); this.sound('deep_splash', { x: 41.5, y: 0.6, z: 16.1 }, 1.6, 0.7); w.goal = 0.03; w.rate = 0.4; for (const l of this.world.lamps) if (l.zone === 'exit') { l.goal = 0.9; l.power = 1; l.flicker = 0; l.rate = 1.2; } }
    const k = ss(1.6, 5.2, f); w.lean = LEAN * (1 - k); w.leaning = 0.4 * (1 - k); w.goal = 0.03 * (1 - ss(6, 14, f)) + 0.004; b.speed = damp(b.speed, 2.4, 1.5, dt); b.headRoll = damp(b.headRoll, 0, 2, dt); b.yaw += clamp(wrap(-Math.PI / 2 - b.yaw), -2.4 * dt, 2.4 * dt); if (h.x > 26.5) b.go(h.x + Math.sin(b.yaw) * b.speed * dt, clamp(h.z + Math.cos(b.yaw) * b.speed * dt, 15.4, 16.8)); else { b.on = false; } this.by = Math.max(0.04, Math.min(this.by - dt * 0.25, w.at(h.x) - 0.1)); if (w.at(this.P.pos.x) < 0.35) { b.on = b.on && h.x < 38 && w.at(h.x) > 0.12; } this.P.lung = Math.min(1, this.P.lung + dt * 0.2); w.U.uGlow.value.w *= 1 - Math.min(1, dt * 2); if (this.lampWas) { this.world.lampLight.intensity *= 1 - Math.min(1, dt * 2); if (f > 4) this.lampBack(); } if (this.under === false && !this.told.air) { this.told.air = 1; this.say('gasp', 1); }
  }
  bubble(e) { for (let i = 0; i < 3; i++) this.water.ring(e.x + rnd(-0.1, 0.1), e.z + rnd(-0.1, 0.1), 0.08, -0.004); this.say('deep_gulp', 0.35, 1.3 + Math.random() * 0.4); }

  // everything beyond a few metres gone, the lamp a brown cone
  murky(G, on) { const v = G.pipe?.volumes?.find(q => q.torch); if (!v) return; if (on) { this.dens ??= v.density; v.density = this.dens * 14; } else if (this.dens !== undefined) { v.density = this.dens; this.dens = undefined; } this.water.fog.visible = on; }

  // ---------- every frame ----------
  update(dt, t, G) {
    super.update(dt, t, G); if (this.cam) { if (this.camLast !== t) { this.camLast = t; this.camStep(dt, t, G); } return; } const w = this.water, b = this.body, p = G.player, lv = this.guest ? (w.wet(p.pos.x, p.pos.z) > 0.6 ? w.level : 0) : w.full > 0.5 ? Math.max(0, w.at(p.pos.x)) : 0;
    // how much of a wave you make: crouched, or with a light push of the stick, next to nothing
    const v = Math.hypot(p.vel.x, p.vel.z) * (p.moving > 0.05 ? 1 : 0), s = lv < 0.012 && (this.guest || w.full < 0.6) ? 0 : v < 0.12 ? 0 : v < 1.18 ? 0.06 + 0.13 * v / 1.18 : lerp(0.2, 1, clamp((v - 1.18) / 1.9)); this.stir = damp(this.stir, s, s > this.stir ? 7 : 5, dt); this.stirHigh = Math.max(this.stir, this.stirHigh - dt * 0.9);
    if (lv > 0.3 && p.stance === 'prone') p.stance = 'crouch';
    // your legs in it
    if (lv > 0.01 && !this.under && v > 0.1) { const rx = Math.cos(p.look.yaw), rz = -Math.sin(p.look.yaw), sd = Math.sin(p.phase) > 0 ? 1 : -1, wk = this.world, vx = p.vel.x * 0.7, vz = p.vel.z * 0.7; w.push(p.pos.x, p.pos.z, 0.17, vx, vz, lv < 0.1 ? 0.07 : 0.3); if (sd !== this.leg) { this.leg = sd; const x = p.pos.x + rx * sd * 0.12 + p.vel.x * 0.12, z = p.pos.z + rz * sd * 0.12 + p.vel.z * 0.12; w.ring(x, z, 0.11, (lv < 0.1 ? 0.012 : 0.042) * (0.4 + this.stir * 1.6)); if (this.guest) this.sound('step_water', { x, y: 0, z }, 0.25 + 0.5 * this.stir); if (p.running && lv > 0.08) { this.drops.splash(x, z, 0.5); this.sound('deep_splash', { x, y: lv, z }, 0.35, 1.2); } } }
    for (let i = 0; i < this.patN; i++) { const q = w.pat[i]; q.z = to(q.z, this.patR[i], dt * (this.level ? 0.35 : 0.06)); } w.mesh.visible = w.level > 0 || w.lean > 0; w.wall.visible = w.full > 0.02;
    this.dripping(dt, t, G);
    if (!this.guest && !this.facing && !this.G0 && this.level > 0) this.unease(dt, t, G); else w.U.uMe.value.w = damp(w.U.uMe.value.w, 0, 8, dt);
    // the thing
    if (this.G0) this.grab(dt, G); else if (this.guest) this.visit(dt, t, G); else if (this.facing) this.lastWay(dt, t, G); else if (this.state === 'hunt' || this.mode !== 'away') { this.eyesT = null; if (this.mode === 'away') { this.T += dt; if (this.T > 0) this.appear(); } else this.think(dt, t, G); }
    const f = b.on && !this.G0, film = w.level < 0.1 && !w.lean; if (f) { const by = this.mode === 'beside' || this.freed ? (x, s) => Math.min(lerp(this.by, Math.min(this.by, H - 0.3), 1) - 0.05 * Math.sin(s * 1.6 - b.swim) * ss(0.3, 1.2, s), w.at(x) - 0.12) : null; b.lay(dt, by); if (this.meet > 0) this.stand(t); const k1 = this.stir > 0.08 && ['turn', 'seek', 'feel', 'charge'].includes(this.mode) ? 1 : this.mode === 'charge' ? 1 : this.mode === 'feel' ? 0.75 : this.glance ? ss(0.95, 1.0, this.glance.t) : this.mode === 'beside' ? 0.9 : 0; b.gaze(dt, t, p.eye, k1, this.glance ? ss(1.15, 1.2, this.glance.t) : this.mode === 'beside' ? ss(0.15, 0.8, this.meet) : this.mode === 'feel' ? ss(1.6, 2.4, this.T) * k1 : k1); b.U.uUp.value = ss(0.1, 1, this.meet); if (this.mode === 'sink') { /* nothing on the water */ } else if (!film) w.push(b.head.x, b.head.z, this.depths().r, Math.sin(b.yaw) * b.speed, Math.cos(b.yaw) * b.speed, w.level > 0.35 ? 0.34 : 0.2); else w.push(b.head.x, b.head.z, 0.3, Math.sin(b.yaw) * b.speed, Math.cos(b.yaw) * b.speed, 0.06); this.wash(dt, t); }
    if (!this.G0) { b.show(f && !film); b.U.uSelf.value = this.mode === 'beside' ? 0.12 : 0; b.U.uJaw.value = 0; if (this.glance) b.ref.set(-0.92 * ss(0.05, 0.4, this.glance.t), 0.42, 0).normalize(); else if (!this.meet) b.ref.set(0, 1, 0); if (this.mode !== 'beside' && !this.freed) b.headRoll = damp(b.headRoll, 0, 3, dt); if (!f) b.U.uFan.value = 0; }
    w.U.uShade.value = damp(w.U.uShade.value, f && w.level < 0.3 && !w.lean && this.mode !== 'sink' ? (film ? 0.95 : 0.4) : 0, 2.5, dt); { const B = w.U.uBul.value, near = f && !this.under ? clamp(1 - b.depth / 0.5) : 0, h = this.mode === 'sink' ? 0 : film ? 0.008 : 0.055 * near * clamp(0.4 + b.speed * 0.45, 0, 1.2) * clamp(w.at(b.head.x) / 0.4, 0.15, 1); B.set(b.head.x, b.head.z, 1 / (film ? 0.3 : 0.34), damp(B.w, f ? h : 0, 4, dt)); }
    this.pos.x = b.on ? b.head.x : p.pos.x + 30; this.pos.z = b.head.z; this.yaw = b.yaw; this.head.copy(b.head);
    this.group.position.set(0, 0, 0); this.group.rotation.y = 0; w.update(dt, t, G); this.flot.update(dt, t, G, b, this.level); this.drops.update(dt);
    this.murky(G, this.under); w.U.uK.value = this.under ? 1.45 : w.U.uK.value; if (this.under && !this.G0) { p.phase = Math.floor(p.phase / Math.PI) * Math.PI + 0.4; }
    this.feelings(dt, t, G, lv);
  }
  // drips from the ceiling: more of them, the deeper the water
  dripping(dt, t, G) {
    const w = this.water, p = G.player, n = [2, 4, 5, 7][this.level]; this.drip.forEach((d, i) => { if (!d.keep && (i >= n || !this.level)) return; d.t -= dt; if (d.t > 0) return; if (this.level && (!d.x || Math.hypot(d.x - p.pos.x, d.z - p.pos.z) > 7)) { d.keep = false; const s = this.spotAhead(1.4, 6, i % 3 === 2); if (!s) { d.t = 1; return; } d.x = s.x; d.z = s.z; } if (!d.x) return; d.t = [2.6, 1.9, 1.5, 1.0][this.level] * rnd(0.6, 1.7); if (Math.random() < 0.12) d.x = 0; if (!d.x || w.at(d.x) > 2) return; this.drops.add(V(d.x, H - 0.04, d.z), V(0, -0.3, 0), 0.007, true, q => { if (Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 8) this.sound('drip', { x: q.x, y: q.y, z: q.z }, 0.5 + Math.random() * 0.4); }); });
  }
  // the sound of it swimming, and now and then a splash of its tail
  wash(dt, t) { const b = this.body, h = b.head; if ((this.snd -= dt) > 0 || b.speed < 0.5 || this.facing || this.mode === 'sink' || this.mode === 'heave') return; this.snd = rnd(1.4, 2.6) / (0.5 + b.speed * 0.6); this.sound('deep_wake', { x: h.x, y: 0.1, z: h.z }, clamp(0.25 + b.speed * 0.3, 0, 1.1), rnd(0.85, 1.05)); }
  feelings(dt, t, G, lv) {
    const A = G.audio, fx = G.fx, b = this.body, d = b.on ? Math.hypot(b.head.x - G.player.pos.x, b.head.z - G.player.pos.z) : 30, on = b.on && !['leave', 'sink', 'heave'].includes(this.mode); let f = on ? clamp(1.15 - d / 8) * (this.mode === 'charge' ? 1.2 : this.mode === 'feel' ? 0.8 : 0.65) : 0; this.dreadK = damp(this.dreadK || 0, this.under ? 0.35 : f * 0.55, 2, dt);
    A.set('deep_water', this.under || this.G0 ? 0 : clamp(lv * 1.5 + (w => (w.level > 0.02 ? 0.12 : 0))(this.water)) * 0.8); A.set('deep_below', this.under ? 1 : 0); if (!this.guest) A.set('o_fear', this.under ? 0.5 : this.mode === 'feel' ? 0.25 : clamp(f));
    if (this.guest) return;
    if (this.under && !this.G0) { if (!this.deaf || this.deaf < t) { A.hush(1.3, 0.1, 0.1); this.deaf = t + 1; } if (!this.wasIn) { this.say('deep_under', 1); this.say('deep_splash', 0.6); G.player.kick(0.02, 0, 0.02); } } this.wasIn = this.under;
    if (!this.G0) { if (on || this.under || this.touched) { fx.dread = this.dreadK; fx.breath = this.under ? 0.35 + 0.6 * (1 - G.player.lung) : 0; if (!(this.facing && this.tiltT >= 0 && this.tiltT < 10.5)) fx.shake = 0; this.touched = on || this.under || this.dreadK > 0.01; if (!this.touched) fx.dread = 0; } }
  }
  // By the lifts it is a scene of its own. Water comes out from under the lift doors, uphill, after you, and stops at your shoes. In the film of it somebody is standing whom nobody else would see
  inrush(k) {
    const p = this.P.pos, W = this.world, w = this.water; let L = null, bd = 9; for (const id of ['lift1', 'lift2']) { const d = W.doors[id], q = Math.hypot(d.x - p.x, d.z - p.z); if (q < bd && q > 0.9) { bd = q; L = d; } } if (!L) return false; const way = W.path(L.x, 18.5, p.x, p.z); if (!way?.length) return false;
    this.cam = { t: 0, k, x: L.x, z: 18.95, x0: L.x, trail: [[L.x, 18.95]], way: null, wayT: 0, at: 0, r: 0, snd: 0, on: false }; this.lamp = true; this.group.visible = true; this.wasWater = W.water; w.level = w.goal = 0.012; w.full = w.fullGoal = 0; w.pat.forEach(q => q.set(0, 0, 0, 0)); w.still(); w.walk(true); this.sound('deep_gulp', { x: L.x, y: 0.1, z: 18.9 }, 0.9, 0.6); this.G.audio.hush(1.2, 0.2, 0.3); return true;
  }
  rushStep(dt, t, G) {
    const c = this.cam, w = this.water, p = this.P, W = this.world, M = w.U.uMe.value, D = w.U.uMeD.value, y = p.look.yaw, v = Math.hypot(p.vel.x, p.vel.z), T = c.trail, q0 = clamp(v / 1.2), hx = lerp(-Math.sin(y), p.vel.x / (v || 1), q0), hz = lerp(-Math.cos(y), p.vel.z / (v || 1), q0), hl = Math.hypot(hx, hz) || 1, fx = hx / hl, fz = hz / hl; c.t += dt; w.mesh.visible = true; w.wall.visible = false; this.body.show(false);
    if (!c.at) {      // it runs until it lies in front of you: a hand from the shoes of whoever stands. Whoever walks on is overtaken, and finds it a few steps ahead
      let tx = p.pos.x, tz = p.pos.z; for (let l = lerp(1.05, 3.9, clamp(v / 1.5)); l > 0.3; l -= 0.25) if (W.canStand(p.pos.x + fx * l, p.pos.z + fz * l) && !W.blocked(p.pos.x, 0.3, p.pos.z, p.pos.x + fx * l, 0.3, p.pos.z + fz * l, 'sight')) { tx += fx * l; tz += fz * l; break; }
      const far = Math.hypot(tx - c.x, tz - c.z); if ((c.wayT -= dt) < 0) { c.wayT = 0.3; c.way = W.path(c.x, Math.min(c.z, 18.5), tx, tz) || [{ x: tx, z: tz }]; c.i = 0; } let go = dt * ((v > 0.6 ? 5.6 : 2.6 + 1.2 * ss(0.6, 1.4, c.t)) + 0.6 * Math.sin(c.t * 9)) * ss(-0.05, 0.35, c.t) * lerp(0.45, 1, ss(0.2, 1.4, far)); const n = c.way; while (go > 0 && c.i < n.length) { const q = n[c.i], d = Math.hypot(q.x - c.x, q.z - c.z); if (d <= go) { c.x = q.x; c.z = q.z; go -= d; c.i++; } else { c.x += (q.x - c.x) / d * go; c.z += (q.z - c.z) / d * go; go = 0; } }
      if (Math.hypot(T[0][0] - c.x, T[0][1] - c.z) > 0.42) T.unshift([c.x, c.z]); if ((c.snd -= dt) < 0) { c.snd = 0.34; this.sound('deep_wake', { x: c.x, y: 0.05, z: c.z }, 0.55, 1.5); } if (far < 0.4 || c.t > 5.2) { c.at = c.t; c.v = v; G.audio.hush(2.2, 0.05, 0.25); this.sound('drip', { x: c.x, y: 0.1, z: c.z }, 0.9); }
    }
    const h = c.at ? c.t - c.at : 0, back = c.at ? ss(3.4, 4.8, h) : 0, r = (c.at ? lerp(0.45, 1.0 + 0.4 * c.k, ss(0, 0.7, h)) : 0.42) * (1 - back); w.pat[0].set(c.x, c.z, Math.max(0.011, r), 0); for (let i = 1; i < 6; i++) { const q = T[i - 1 + (Math.hypot(T[0][0] - c.x, T[0][1] - c.z) < 0.15 ? 1 : 0)]; if (q) w.pat[i].set(q[0], q[1], Math.max(0.011, (0.36 - 0.018 * i) * (1 - ss(1.2 + 0.25 * (5 - i), 2.4 + 0.25 * (5 - i), h))), 0); else w.pat[i].z = 0; }
    // who stands there: always across the water from you. On the floor itself there is nobody
    if (c.at) { const dx = c.x - p.pos.x, dz = c.z - p.pos.z, d = Math.max(0.35, Math.hypot(dx, dz)), ux = d > 0.36 ? dx / d : fx, uz = d > 0.36 ? dz / d : fz; if (!c.on) { c.on = true; const f = clamp(d * 0.75, 0.6, Math.max(0.6, 6.4 - d)); c.fx = c.x + ux * f - uz * 0.15; c.fz = c.z + uz * f + ux * 0.15; } const gx = p.pos.x - c.fx, gz = p.pos.z - c.fz, l = Math.hypot(gx, gz) || 1; M.x = c.fx; M.y = 1.8; M.z = c.fz; D.x = -gz / l; D.y = gx / l; D.z = ss(1.25, 1.4, h); D.w = 0; M.w = ss(0.12, 0.5, h) * (1 - ss(3.2, 3.6, h));
      for (let i = 0; i < 2; i++) { const s = i ? 0.13 : -0.13; w.pat[6 + i].set(c.fx + D.x * s, c.fz + D.y * s, 0.075 * ss(3.3, 3.7, h) * (1 - ss(6, 7, h)), 0); } if (h > 3.4 && !c.b) { c.b = 1; this.sound('deep_gulp', { x: c.x, y: 0.1, z: c.z }, 0.6, 0.75); this.sound('step_water', { x: c.fx, y: 0.05, z: c.fz }, 0.5, 0.8); } }      // where it stood, the floor is wet in two places
    w.U.uRun.value = 1; w.update(dt, t, G); this.world.water = this.wasWater; this.drops.update(dt); if (c.at && h > 7) this.reset();
  }
  camStep(dt, t, G) {
    if (this.cam.trail) return this.rushStep(dt, t, G); const c = this.cam, w = this.water, b = this.body; c.t += dt; const k = c.t / c.dur, r = (1.15 + 0.6 * c.k) * ss(0, 0.34, k) * (1 - ss(0.72, 1, k)); w.pat[0].z = Math.max(0.011, r); w.pat[1].z = Math.max(0.011, r * 0.75); w.mesh.visible = true; w.wall.visible = false; b.show(false); if (!c.on && k > 0.3) { c.on = true; const a = c.yaw; b.put(c.x - Math.sin(a) * 2.4, c.z - Math.cos(a) * 2.4, a, 0.05); b.on = true; b.speed = 1.5; this.sound('deep_wake', { x: c.x, y: 0.1, z: c.z }, 0.8, 0.8); } if (c.on) { b.go(b.head.x + Math.sin(b.yaw) * 2.2 * dt, b.head.z + Math.cos(b.yaw) * 2.2 * dt); b.lay(dt); w.push(b.head.x, b.head.z, 0.3, Math.sin(b.yaw) * 2, Math.cos(b.yaw) * 2, 0.03); }
    w.U.uShade.value = c.on ? 0.95 : 0; w.update(dt, t, G); this.world.water = this.wasWater; this.drops.update(dt); if (k >= 1) this.reset();
  }
  dispose() { this.water.dispose(); }
}
