// What the listener (hush.js) is made of, and nothing of what it does: one long folded piece of felt that ends on both sides in a skin over a hoop, bent along 22 points; the hands that hold it;
// the small drums that grow on the walls and turn to whatever makes a noise; and the things on the floor that make one.
// The felt is folded here, in code. Whoever is behind the skin is worked out in the shader. The hand comes from tools/office/hush-body.mjs.
import * as THREE from 'three';
import * as P from '../plan.js';
import { skinTexture, TRIPLANAR } from '../../alien-body.js';
const { clamp, lerp, ss, H } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const EDGE = '.130';                                                                     // how much light the edge has at its brightest
export const NB = 22, LONG = 2.05, NN = 8;                                                // points along it, metres from drum to drum, noises that are remembered
const F = 22, FR = 32, NT = 256, HOOP = 0.238, fold = x => Math.abs(Math.sin(x / 2)), g1 = (x, m, w) => Math.exp(-(((x - m) / w) ** 2)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), pleat = a => { const q = (a * FR / TAU) % 1; return Math.abs((q < 0 ? q + 1 : q) * 2 - 1); };

// ---------- the end of it: a skin drawn tight over a round hoop, in a ruff of stiff pleats. rho 0 where the skin is held .. 1 at the edge of the ruff -> [radius, how far back] ----------
// k 1: the ruff stands out like a collar, 0: it is laid back along the neck. The skin itself is always bare
function ruff(rho, a, k) {
  if (rho <= 0.18) { const q = rho / 0.18 * Math.PI; return [HOOP + 0.012 * (1 - Math.cos(q)), 0.007 - 0.013 * Math.sin(q), 1, 0]; }
  const q = (rho - 0.18) / 0.82, f = pleat(a), w = ss(0, 0.3, q); return [lerp(0.262 + 0.022 * q + 0.016 * w * (0.5 - f), 0.262 + 0.128 * q, k), lerp(0.008 + 0.135 * q, 0.008 + 0.022 * q + 0.034 * w * (0.5 - f) * (0.55 + 0.45 * q) + 0.017 * w, k), f, w];
}
const BODY = [[0.045, 0.246, 0.246], [0.10, 0.232, 0.230], [0.18, 0.186, 0.182], [0.27, 0.146, 0.138], [0.36, 0.120, 0.108], [0.47, 0.112, 0.095], [0.60, 0.165, 0.122], [0.80, 0.238, 0.156], [1.03, 0.226, 0.150]], girth = s => { let i = 0; while (i < BODY.length - 2 && s > BODY[i + 1][0]) i++; const [a, b] = [BODY[i], BODY[i + 1]], t = ss(0, 1, clamp((s - a[0]) / (b[0] - a[0]))); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
function trunk(s, a) {
  const [w, h] = girth(s), f = fold(a * F + 1.1 * Math.sin(a * 3) + 1.6 * ss(0.3, 1.03, s) * Math.sin(s * 5)), mid = ss(0.34, 0.62, s), b = Math.abs(wrap(a)); let r = w * h / Math.hypot(h * Math.sin(a), w * Math.cos(a)); r += 0.026 * (0.5 - f) * (1 - 0.35 * mid * ss(1.4, 0.4, b));
  r += mid * 0.021 * Math.exp(-((b / 0.17) ** 2)) * (0.45 + 0.55 * Math.cos(s * TAU / 0.054)) - mid * 0.013 * g1(b, 0.34, 0.13); r += ss(0.62, 0.74, s) * 0.0125 * ss(0.35, 0.7, b) * ss(2.3, 1.6, b) * Math.cos((s + 0.10 * b) * TAU / 0.078);      // knuckles of a back, and ribs, under the cloth
  return [r, s, f, 1];
}
function felt() {
  // one sheet: over the hoop, out along the ruff, round its edge, back behind it, and down the body; and the same again from the middle
  const L = []; for (let i = 0; i <= 6; i++) L.push(['in', i / 6 * 0.18]); for (let i = 1; i <= 9; i++) L.push(['in', 0.18 + i / 9 * 0.82]); for (let i = 0; i <= 6; i++) L.push(['out', 1 - i / 6 * 0.8]); for (let i = 0; i <= 30; i++) L.push(['body', 0.045 + (LONG / 2 - 0.045) * (i / 30) ** 1.15]);
  const R = L.length, n = 2 * R * NT, A = new Float32Array(n * 3), B = new Float32Array(n * 3), T = new Float32Array(n * 4), idx = []; let o = 0;
  for (let e = 0; e < 2; e++) for (let j = 0; j < R; j++) for (let i = 0; i < NT; i++, o++) {
    const a = i / NT * TAU, [k, v] = L[j]; let p, q, ao, rho = 0, kind = 0;
    if (k === 'body') { p = q = trunk(v, a); ao = lerp(0.5, 1, 1 - p[2] ** 2 * 0.8) * lerp(0.4, 1, ss(0.04, 0.2, v)); } else { p = ruff(v, a, 1); q = ruff(v, a, 0); rho = v; ao = v <= 0.18 ? 1 : lerp(lerp(0.42, 1, ss(0.18, 0.6, v)), 1, 1 - p[2] * p[3]) * lerp(1, 0.55, p[2] * p[3]); if (k === 'in') kind = 1; else { p = [p[0] + 0.001, p[1] + 0.005, 0]; q = [q[0] + 0.004, q[1] + 0.003, 0]; ao *= 0.6; } }
    A.set([Math.sin(a) * p[0], Math.cos(a) * p[0], e ? LONG - p[1] : p[1]], o * 3); B.set([Math.sin(a) * q[0], Math.cos(a) * q[0], e ? LONG - q[1] : q[1]], o * 3); T.set([e + 2 * kind, ao, 0, rho], o * 4);
    if (j < R - 1) { const u = o, w = e * R * NT + j * NT + (i + 1) % NT, x = u + NT, y = w + NT; e ? idx.push(u, w, x, w, y, x) : idx.push(u, x, w, w, x, y); } }
  return { A, B, T, idx, n };
}
export function listenerGeometry() {
  const { A, B, T, idx, n } = felt(), NR = 56, NA = 160, m = 2 * (NR + 1) * NA, a = new Float32Array(n * 3 + m * 3), b = new Float32Array(a.length), t = new Float32Array((n + m) * 4); a.set(A); b.set(B); t.set(T); let o = n;
  // the skin, flat. What moves it is in the shader (skinAt)
  for (let e = 0; e < 2; e++) for (let j = 0; j <= NR; j++) for (let i = 0; i < NA; i++, o++) { const r = HOOP * j / NR, w = i / NA * TAU, z = 0.007; for (const q of [a, b]) q.set([Math.sin(w) * r, Math.cos(w) * r, e ? LONG - z : z], o * 3); t.set([e + 4, 1, 0, j / NR], o * 4); if (j < NR) { const u = o, v = n + e * (NR + 1) * NA + j * NA + (i + 1) % NA, X = u + NA, Y = v + NA; e ? idx.push(u, v, X, v, Y, X) : idx.push(u, X, v, v, X, Y); } }
  const g = new THREE.BufferGeometry(); g.setIndex(new THREE.Uint32BufferAttribute(idx, 1)); g.setAttribute('position', new THREE.BufferAttribute(b, 3)); g.computeVertexNormals(); const nb = g.attributes.normal; g.deleteAttribute('normal'); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals(); g.setAttribute('cPos', new THREE.BufferAttribute(b, 3)); g.setAttribute('cNor', nb); g.setAttribute('tag', new THREE.BufferAttribute(t, 4)); g.boundingSphere = new THREE.Sphere(V(21, 1, 9), 60); return g;
}

const NOISE = /* glsl */`
float h13(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
// needled wool, as on the partitions of an office: hairs that lie every way, darker and lighter ones, bobbles where it is worn
float hairs(vec3 p){ float h = 0.; for(int i = 0; i < 3; i++){ p = p.yzx*1.13+vec3(3.1,7.7,1.3); vec3 q = p*vec3(1500.,95.,240.)*.22; h += pow(n3(q), 2.)*.5; } return h; }
vec3 wool(vec3 p, float ao, float wear, float px){ float a = n3(p*7.), b = n3(p*31.+4.), h = mix(hairs(p), .36, smoothstep(.0006,.0032,px)); vec3 c = mix(vec3(.088,.086,.082), vec3(.168,.160,.148), .25+.5*a+.25*b); c *= .62+1.02*h; c = mix(c, vec3(.24,.23,.21), wear*.5); c = mix(c, vec3(.095,.072,.048), smoothstep(.60,.80,n3(p*5.3+9.))*.42); return c*mix(.16, 1., ao*ao)*.44; }
`;
// a standard material whose corners are put in place by `call`, and the same for its shadow
function posed(o, U, { pars, call, frag = '', color = '', rough = '', norm = '', glow = '', key }) {
  const m = new THREE.MeshStandardMaterial(o); m.defines = { ...m.defines, GI_MOVES: '' }; m.userData.sways = true;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = (pars + '\n' + s.vertexShader).replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal, transformed = position; ${call}`).replace('#include <begin_vertex>', ''); s.fragmentShader = (NOISE + frag + '\n' + s.fragmentShader).replace('#include <color_fragment>', '#include <color_fragment>\n' + color).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + norm).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + glow); }; m.customProgramCacheKey = () => key; m.name = key;
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = (pars + '\n' + s.vertexShader).replace('#include <begin_vertex>', `vec3 objectNormal = vec3(0.,1.,0.), transformed = position; ${call}`); }; d.customProgramCacheKey = () => key + 'D'; return [m, d];
}
const SPINE = /* glsl */`
uniform vec4 uSp[${NB}]; uniform vec3 uUp[${NB}]; uniform vec2 uOpen, uFace, uMaw, uTrem, uPress; uniform float uT;
attribute vec3 cPos, cNor; attribute vec4 tag; varying vec3 vL, vW, vH; varying vec4 vG;
void spine(float z, out vec3 c, out mat3 f){ float s = clamp(z/${LONG.toFixed(3)}, 0., 1.)*${NB - 1}., i = min(floor(s), ${NB - 2}.), u = s-i; int k = int(i); vec3 b = uSp[k].xyz, e = uSp[k+1].xyz, a = k > 0 ? uSp[k-1].xyz : 2.*b-e, g = k < ${NB - 2} ? uSp[k+2].xyz : 2.*e-b;
  c = .5*(2.*b+(e-a)*u+(2.*a-5.*b+4.*e-g)*u*u+(3.*b-a-3.*e+g)*u*u*u); vec3 t = normalize(e-a+2.*(2.*a-5.*b+4.*e-g)*u+3.*(3.*b-a-3.*e+g)*u*u+1e-6), y = mix(uUp[k], uUp[k+1], u); vec3 x = normalize(cross(y, t)+1e-6); y = cross(t, x); f = mat3(x, y, t); c += t*(z-clamp(z, 0., ${LONG.toFixed(3)})); }
`;
// How far the skin stands out at q, in metres. Nobody is ever seen behind it.
// g: somebody leans against it, and one part of them can be guessed, a brow or a cheek, never two at once and never an edge. m: it is drawn in where a mouth is, by a breath that is yours; below 0 it is let out again
const SKIN = /* glsl */`
float hill(vec2 p, vec2 c, vec2 s){ p = (p-c)/s; return exp(-dot(p, p)); }
float skinAt(vec2 q, float g, float m){ float rr = dot(q, q)/${(HOOP * HOOP).toFixed(5)}, h = -.016*m*(1.-rr);
  if(g > .002){ vec2 a = vec2(sqrt(q.x*q.x+.0001), q.y); float who = hill(a, vec2(.052,.066), vec2(.046,.024))+.9*hill(q, vec2(0.,.026), vec2(.018,.040))+.9*hill(a, vec2(.074,-.004), vec2(.034,.030))+.6*hill(q, vec2(0.,-.135), vec2(.042,.026)); h += .014*g*who*hill(q, vec2(.062*sin(uT*.43), .03+.055*sin(uT*.31+1.)), vec2(.075)); }
  float k = min(abs(m), 1.2); if(k > .002){ vec2 p = q-vec2(.002, -.022); float x = p.x/mix(.062, .078, k), hh = p.y > 0. ? mix(.019, .050, k) : mix(.022, .092, k), y = p.y/hh, r = pow(pow(abs(x), 2.3)+pow(abs(y), 2.3), 1./2.3), in_ = max(m, 0.);
    h -= (m > 0. ? .060 : .018)*m*(1.-smoothstep(.05, 1.42, r))+.040*in_*exp(-.20*r*r);                                                                      // the jaw drops, and all the skin round it goes along
    h += .0058*in_*pow(abs(cos((p.x+.0021*sin(p.x*150.+1.7))*3.14159/.0190)), .7)*exp(-pow((r-.80)/.17, 2.))*(1.-smoothstep(.50, .78, abs(x)))*(p.y > 0. ? 1. : .7); }       // drawn tight over teeth
  return h*(1.-smoothstep(.55, 1., rr)); }
`;
const LAY = /* glsl */`{
  float e = mod(tag.x, 2.), kind = floor(tag.x*.5), op = e < .5 ? uOpen.x : uOpen.y, tr = e < .5 ? uTrem.x : uTrem.y, pr = e < .5 ? uPress.x : uPress.y, sg = e < .5 ? 1. : -1.; vec3 p, n;
  vH = vec3(0.); if(kind > 1.5){ float g = e < .5 ? uFace.x : uFace.y, mw = e < .5 ? uMaw.x : uMaw.y, h = skinAt(position.xy, g, mw), d = .0015; vec2 gr = vec2(skinAt(position.xy+vec2(d, 0.), g, mw), skinAt(position.xy+vec2(0., d), g, mw))/d-h/d; vH = vec3(gr, h);
    float ph = tag.w*34.-uT*52., am = (1.-tag.w*tag.w)*tr*(1.-.7*clamp(abs(mw)+g, 0., 1.)), w = (sin(ph)+.5*sin(position.x*61.+uT*39.)*sin(position.y*53.-uT*31.))*am; p = position; p.z += .0032*w-h*sg; gr -= normalize(position.xy+1e-5)*cos(ph)*am*.20; n = normalize(vec3(-gr, -sg)); }
  else { float k = clamp(op, 0., 1.); k = k*k*(3.-2.*k); p = mix(cPos, position, k); n = normalize(mix(cNor, normal, k)); float rf = smoothstep(.18, 1., tag.w); p.xy *= 1.+rf*max(op-1., 0.)*.35; float a = atan(position.x, position.y); p.z += rf*rf*tr*.006*sin(uT*37.+a*9.)*k; float s = e < .5 ? p.z : ${LONG.toFixed(3)}-p.z; s = mix(s, max(s, .003+.010*(kind > .5 ? 0. : 1.)), pr*step(.01, tag.w+(kind > .5 ? 1. : 0.))); p.z = e < .5 ? s : ${LONG.toFixed(3)}-s; }
  vec3 c; mat3 f; spine(p.z, c, f); transformed = c+f*vec3(p.xy, 0.); objectNormal = normalize(f*n); vL = position; vG = tag; vW = transformed; }`;

export class Listener {
  constructor(group, bin) {
    const dv = new DataView(bin), n = dv.getUint32(0, true), k = dv.getUint32(4, true); this.on = false;
    this.sp = Array.from({ length: NB }, () => new THREE.Vector4()); this.up = Array.from({ length: NB }, () => V(0, 1, 0)); const U = this.U = { uSp: { value: this.sp }, uUp: { value: this.up }, uOpen: { value: new THREE.Vector2() }, uFace: { value: new THREE.Vector2() }, uMaw: { value: new THREE.Vector2() }, uVeil: { value: 0 }, uTrem: { value: new THREE.Vector2() }, uPress: { value: new THREE.Vector2() }, uT: { value: 0 }, uSelf: { value: 0 }, uEdge: { value: 0 }, tSkin: { value: skinTexture() } };
    const [m, d] = posed({ color: 0xffffff, roughness: 0.95 }, U, { key: 'hush felt', pars: SPINE + SKIN, call: LAY, frag: 'varying vec3 vL, vW, vH; varying vec4 vG; uniform float uSelf, uVeil, uT, uEdge; uniform sampler2D tSkin;\n' + TRIPLANAR,
      color: /* glsl */`float kd = floor(vG.x*.5+.01), px = length(fwidth(vL)), stp = 0., hoop = 0.; vec3 hc; vec4 sk = relief(tSkin, vL*9., normalize(vL+.01));
// parchment: dry, grey and yellow, fibres that lie every way, thumbed darker towards the hoop.
if(kd > 1.5){ vec2 q = vL.xy; vec2 r1 = mat2(.80,.60,-.60,.80)*q, r2 = mat2(.42,-.91,.91,.42)*q, r3 = mat2(-.28,.96,-.96,-.28)*q; float cl = n3(vec3(r1*8., 1.))*.6+n3(vec3(r2*19., 3.))*.4, fi = (n3(vec3(r1*vec2(520.,46.), 2.))+n3(vec3(r2*vec2(470.,39.), 5.))+n3(vec3(r3*vec2(560.,52.), 9.)))/3., sp = smoothstep(.60,.78,n3(vec3(r1*31., 8.))*.55+n3(vec3(r3*73., 4.))*.45);
  hc = mix(vec3(.238,.212,.142), vec3(.150,.133,.088), smoothstep(.2,.8,cl)); hc *= .72+.56*fi; hc = mix(hc, vec3(.095,.078,.048), sp*.5); hc *= 1.-.62*smoothstep(.62,1.,vG.w); }
else { hc = wool(vL, vG.y, kd > .5 ? smoothstep(.93,1.,vG.w)*n3(vL*44.) : smoothstep(.90,1.,vG.y)*n3(vL*44.), px);
  if(kd > .5){ hoop = 1.-smoothstep(.17,.20,vG.w); float an = atan(vL.x, vL.y); vec3 wd = mix(vec3(.115,.085,.055), vec3(.060,.044,.030), n3(vec3(an*7., vG.w*90., 1.)))*(.7+.6*n3(vec3(an*40., vG.w*300., 4.))); hc = mix(hc, wd, hoop); float f = fract(an*5.09296)-.5; stp = (1.-smoothstep(.030,.045,abs(f)))*smoothstep(.02,.03,vG.w)*(1.-smoothstep(.12,.13,vG.w))*step(.18, h13(vec3(floor(an*5.09296), vG.x, 2.))); hc = mix(hc, vec3(.40,.39,.37), stp); } }
diffuseColor.rgb = hc;`, rough: 'roughnessFactor = kd > 1.5 ? .86 : mix(mix(.97, .62, hoop), .4, stp);',
      norm: 'metalnessFactor = stp*.8; if(kd > 1.5) normal = normalize(normal+(viewMatrix*vec4(sk.xyz*.10, 0.)).xyz); if(kd < 1.5 && hoop < .5 && px < .004){ vec3 q = vL; float e = .0011, h0 = hairs(q); vec3 gd = vec3(hairs(q+vec3(e,0,0)), hairs(q+vec3(0,e,0)), hairs(q+vec3(0,0,e)))-h0; normal = normalize(normal-(viewMatrix*vec4(gd, 0.)).xyz*.55*(1.-smoothstep(.0008,.004,px))); }',
      glow: /* glsl */`{ float ed = 1.-saturate(dot(normal, normalize(vViewPosition))); reflectedLight.indirectDiffuse *= mix(.35, 1., vG.y)*(1.+(kd < .5 ? .5*ed*ed*ed : 0.)); reflectedLight.indirectDiffuse += diffuseColor.rgb*uSelf*(kd > 1.5 ? 1.9*(1.-.5*ed)*mix(1., mix(.10, 1.25, smoothstep(-.17, .20, vL.x*.35-vL.y*.94+.06*(n3(vL*13.)-.5))), saturate((uSelf-.13)*7.)) : .35+.65*ed*ed);
  // the torch comes from where you look from and flattens every slope: so what leans up gets a little more of it and what leans down a little less, and a hollow is as dark as it is deep. No shadow is painted on
  if(kd > 1.5){ float sl = (1.-.95*dot(vH.xy, vec2(.50, .85))/sqrt(1.+dot(vH.xy, vH.xy)))*mix(1., .14, smoothstep(.040, .110, -vH.z)); reflectedLight.directDiffuse *= sl; reflectedLight.indirectDiffuse *= sl; reflectedLight.directSpecular *= sl; reflectedLight.indirectSpecular *= sl; }
  // the light finds the ends of it, and the hands. Of what is between them never more than a few pleats, somewhere
  else { float far = min(vL.z, ${LONG.toFixed(3)}-vL.z), ve = mix(1., .035+.75*smoothstep(.63, .80, n3(vec3(vL.xy*3., vL.z*2.6+uT*.05))), uVeil*(kd > .5 ? .35 : smoothstep(.04, .26, far))); reflectedLight.directDiffuse *= ve; reflectedLight.indirectDiffuse *= ve; reflectedLight.directSpecular *= ve; reflectedLight.indirectSpecular *= ve; }
  // near you never a black shape: a thin cold light along whatever turns away from you, and round the hoop
  { float e2 = pow(ed, 2.6)*(kd > 1.5 ? smoothstep(.80, 1., vG.w) : kd > .5 ? .7*mix(.55, 1., vG.y) : (.16+.55*max(uEdge-1., 0.))*mix(.4, 1., vG.y)); if(kd > .5) e2 += .22*smoothstep(.05, .10, vG.w)*(1.-smoothstep(.14, .19, vG.w))*step(kd, 1.5); reflectedLight.directDiffuse += vec3(.90, .96, 1.)*min(uEdge, 1.)*e2*EDGE; } }`.replace('EDGE', EDGE) });
    const g = this.mesh = new THREE.Mesh(listenerGeometry(), m); g.customDepthMaterial = d; g.castShadow = g.receiveShadow = true; g.frustumCulled = false; g.name = 'hush'; group.add(g);
    // ---------- the hands
    const ip = new Int16Array(bin.slice(8, 8 + n * 6)), pos = new Float32Array(n * 3); for (let i = 0; i < pos.length; i++) pos[i] = ip[i] / 32767 * 0.5; const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); hg.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin.slice(8 + n * 6, 8 + n * 9)), 3, true)); hg.setAttribute('ao', new THREE.BufferAttribute(new Uint8Array(bin.slice(8 + n * 9, 8 + n * 10)), 1, true)); hg.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.slice(8 + n * 10, 8 + n * 10 + k * 2)), 1));
    this.curl = new THREE.InstancedBufferAttribute(new Float32Array(2), 1); hg.setAttribute('iC', this.curl); const [hm, hd] = posed({ color: 0xffffff, roughness: 0.6 }, U, { key: 'hush hand', pars: 'attribute float ao, iC; varying vec3 vL, vN; varying float vAo;\n', call: '{ vL = position; vN = normal; vAo = ao; float K = iC*(1.-smoothstep(.046,.060,position.x)*smoothstep(.15,.12,position.y)*.75), a = position.y-.088; if(a > 0. && abs(K) > .01){ float g = K*min(a, .16), c = cos(g), s = sin(g); transformed.yz = vec2(.088+s/K-position.z*s, (1.-c)/K+position.z*c); objectNormal.yz = vec2(c*normal.y-s*normal.z, s*normal.y+c*normal.z); } }',
      frag: 'varying vec3 vL, vN; varying float vAo; uniform float uSelf, uEdge; uniform sampler2D tSkin;\n' + TRIPLANAR, color: /* glsl */`float px = length(fwidth(vL)), sl = smoothstep(-.030,-.055, vL.y+.022*n3(vL*60.)); vec4 r1 = relief(tSkin, vL*22., normalize(vN)), r2 = relief(tSkin, vL*6.+.3, normalize(vN)); float mo = n3(vL*70.)*.6+n3(vL*190.)*.4, ve = pow(1.-abs(n3(vL*vec3(58.,20.,58.)+3.)*2.-1.), 9.)*smoothstep(.2,-.7,vN.z);
vec3 hc = mix(vec3(.46,.385,.325), vec3(.34,.265,.225), mo); hc = mix(hc, vec3(.23,.235,.25), ve*.5); hc = mix(hc, vec3(.40,.225,.185), smoothstep(.55,.85,n3(vL*vec3(40.,26.,40.)+8.))*.5); hc *= mix(.6,1.15,r1.w)*mix(.65,1.12,r2.w)*mix(.14,1.,vAo*vAo); hc = mix(hc, wool(vL, vAo*(.55+.45*abs(sin(atan(vL.x,vL.z)*7.+vL.y*9.))), 0., px), sl); diffuseColor.rgb = hc;`,
      rough: 'roughnessFactor = mix(clamp(.62-.25*(r1.w-.5), .35, .9), .97, sl);', norm: 'normal = normalize(normal+(viewMatrix*vec4(r1.xyz*.35+r2.xyz*.35, 0.)).xyz*(1.-sl));', glow: 'reflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= vAo; reflectedLight.indirectDiffuse += diffuseColor.rgb*uSelf*.5; { float ed = 1.-saturate(dot(normal, normalize(vViewPosition))); reflectedLight.directDiffuse += vec3(.80, .92, 1.)*min(uEdge, 1.)*pow(ed, 2.4)*vAo*' + EDGE + '; }' });
    const h = this.hands = new THREE.InstancedMesh(hg, hm, 2); h.customDepthMaterial = hd; h.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.curl.setUsage(THREE.DynamicDrawUsage); h.castShadow = h.receiveShadow = true; h.frustumCulled = false; h.name = 'hush hands'; group.add(h);
    // an end: where its mouth is, which way it opens, which way its top points; open, trembling, pressed flat; hand: 0 along the neck, 1 holding the ruff, and where it feels about (reach)
    this.ends = [0, 1].map(() => ({ p: V(), m: V(0, -1, 0), up: V(0, 0, 1), open: 0.9, openTo: 0.9, trem: 0, press: 1, face: 0, maw: 0, reach: 0, tuck: 0, at: V() })); this.show(false);
  }
  show(on) { this.on = on; this.mesh.visible = this.hands.visible = on; }
  // bend it from one end to the other
  lay(dt, t) {
    const [A, B] = this.ends, U = this.U, a = this._a ||= V(), b = this._b ||= V(), q = this._q ||= V(); U.uT.value = t % 600; const d = A.p.distanceTo(B.p), slack = Math.max(0.02, LONG * 0.93 - d), h = clamp(0.30 * d + 0.62 * slack, 0.3, 1.5); a.copy(A.p).addScaledVector(A.m, -h); b.copy(B.p).addScaledVector(B.m, -h); a.y = Math.min(a.y, 3.4 + this.lift); b.y = Math.min(b.y, 3.4 + this.lift);
    const G = this._g ||= new Float32Array(NB * 3), at = (u, o) => { const v = 1 - u, k0 = v * v * v, k1 = 3 * v * v * u, k2 = 3 * v * u * u, k3 = u * u * u; return o.set(A.p.x * k0 + a.x * k1 + b.x * k2 + B.p.x * k3, A.p.y * k0 + a.y * k1 + b.y * k2 + B.p.y * k3, A.p.z * k0 + a.z * k1 + b.z * k2 + B.p.z * k3); };
    // points at even distances along the curve, or the cloth would be drawn out in the middle
    const M = 48, Q = this._l ||= new Float32Array(M + 1), z = this._z ||= V(); at(0, z); for (let i = 1; i <= M; i++) { at(i / M, q); Q[i] = Q[i - 1] + q.distanceTo(z); z.copy(q); } let j = 0; for (let i = 0; i < NB; i++) { const w = i / (NB - 1) * Q[M]; while (j < M - 1 && Q[j + 1] < w) j++; at((j + clamp((w - Q[j]) / (Q[j + 1] - Q[j] || 1))) / M, q); G[i * 3] = q.x; G[i * 3 + 1] = Math.max(q.y, 0.06 * ss(0, 0.12, Math.min(i, NB - 1 - i) / NB)); G[i * 3 + 2] = q.z; } this.len = Q[M];
    for (let i = 0; i < NB; i++) { const u = i / (NB - 1), y = this.up[i]; this.sp[i].set(G[i * 3], G[i * 3 + 1], G[i * 3 + 2], 1); y.copy(A.up).multiplyScalar(1 - ss(0, 1, u)).addScaledVector(B.up, ss(0, 1, u)); y.y += 1.1 * this.side * Math.sin(Math.PI * u) ** 2; const i0 = Math.max(0, i - 1) * 3, i1 = Math.min(NB - 1, i + 1) * 3; z.set(G[i1] - G[i0], G[i1 + 1] - G[i0 + 1], G[i1 + 2] - G[i0 + 2]).normalize(); y.addScaledVector(z, -y.dot(z)); if (y.lengthSq() < 1e-4) y.set(z.y, -z.x, 0.01); y.normalize(); }
    // held for a moment what the frames before had, so that nothing rolls over in one frame
    for (const [k, f] of [['uOpen', 'open'], ['uTrem', 'trem'], ['uPress', 'press'], ['uFace', 'face'], ['uMaw', 'maw']]) U[k].value.set(A[f], B[f]); this.handsOn(dt);
  }
  // the hand comes out from under the rim, its fingers over the edge; or it has let go and feels its way towards `at`
  handsOn() {
    const X = this._x ||= V(), Y = this._y ||= V(), Z = this._zz ||= V(), c = this._c ||= V(), M = this._m4 ||= new THREE.Matrix4(), T = this._t ||= V(), W = this._w ||= V();
    for (let e = 0; e < 2; e++) {
      const E = this.ends[e], k = ss(0, 1, clamp(E.open)), sd = e ? -1 : 1, up = this.up[e ? NB - 1 : 0], m = E.m; X.crossVectors(up, m).normalize(); const an = 1.05 * sd + 0.2, rx = Math.sin(an), ry = Math.cos(an), R = lerp(0.300, 0.405, k), back = lerp(0.10, 0.045, k);        // round the ear: a little above the middle, one on the left, one on the right
      W.copy(X).multiplyScalar(rx).addScaledVector(up, ry); c.copy(E.p).addScaledVector(W, R - 0.055 * k).addScaledVector(m, -back - 0.075 * k); Y.copy(W).multiplyScalar(lerp(0.12, 0.62, k)).addScaledVector(m, lerp(0.99, 0.72, k)).normalize(); Z.copy(W).multiplyScalar(-1).addScaledVector(m, 0.3 * k);
      // it feels its way from below, round the outside of the ruff: never through it
      if (E.reach > 0.001) { const r = ss(0, 1, E.reach); T.copy(E.p).addScaledVector(up, -0.50).addScaledVector(X, 0.16 * sd).addScaledVector(m, -0.06); W.copy(E.at).sub(T); const l = W.length(); W.normalize(); T.addScaledVector(W, Math.max(0.05, l - 0.20)); c.lerp(T, r); Y.lerp(W, r).normalize(); Z.lerp(T.copy(m), r); }
      Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z); if (E.tuck > 0) { const q = Math.max(0.001, 1 - ss(0, 1, E.tuck)); c.addScaledVector(m, -0.30 * E.tuck); X.multiplyScalar(q); Y.multiplyScalar(q); Z.multiplyScalar(q); } M.makeBasis(X, Y, Z).setPosition(c.x, c.y, c.z); this.hands.setMatrixAt(e, M); this.curl.array[e] = lerp(lerp(2, 7.5, k), 1.6 + 1.6 * Math.sin((this.U.uT.value + e) * 2.3), E.reach); } this.hands.instanceMatrix.needsUpdate = this.curl.needsUpdate = true;
  }
}
Listener.prototype.lift = 0; Listener.prototype.side = 1;         // side: which side of the arch is its back. It walks end over end, so it changes with every step

// ---------- small drums, from the size of a coin to that of a plate ----------
const HEAR = /* glsl */`uniform vec4 uN[${NN}], uMe, uIt; uniform float uT;
// how much a drum at p is moved, and to which side (xz): every noise runs out from where it was made, and dies away
float heard(vec3 p, float sd, out vec2 to){ float o = 0.; to = vec2(0.); for(int i = 0; i < ${NN}; i++){ vec4 n = uN[i]; float d = distance(p.xz, n.xy), a = uT-n.z-d/8.5; if(n.w < .01 || a < 0.) continue; float reach = n.w*15.+1.2, k = min(1.15, n.w*1.5+.25)*smoothstep(reach, reach*.45, d)*smoothstep(0., .13+.12*sd, a)*exp(-max(a-.8-.9*sd, 0.)*1.2); if(k > o){ o = k; to = (n.xy-p.xz)/max(d, .05); } }
  float me = distance(p.xz, uMe.xy), q = uMe.z*smoothstep(3.2, .8, me); if(q > o){ o = q; to = (uMe.xy-p.xz)/max(me, .05); } float it = distance(p.xz, uIt.xy); return mix(o, 0., uIt.z*smoothstep(3.4, 1.2, it)); }`;
function shellGeometry() {
  const L = [[0.62, 0, 0.35, 0], [0.86, 0.10, 0.7, 0], [1.02, 0.25, 1, 0], [1.05, 0.34, 1, 0.4], [1.00, 0.40, 1, 0.5], [0.93, 0.385, 0.75, 0.6], [0.92, 0.365, 0.6, 1], [0.70, 0.36, 1, 1], [0.46, 0.36, 1, 1], [0.22, 0.36, 1, 1], [0, 0.36, 1, 1]], NA = 24, A = [], T = [], idx = [];
  L.forEach(([r, z, ao, k], j) => { for (let i = 0; i < NA; i++) { const a = i / NA * TAU, f = j < 3 && i % 2 ? 0.93 : 1; A.push(Math.sin(a) * r * f, Math.cos(a) * r * f, z); T.push(k, ao); if (j < L.length - 1) { const u = j * NA + i, v = j * NA + (i + 1) % NA; idx.push(u, u + NA, v, v, u + NA, v + NA); } } }); const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); g.computeVertexNormals(); g.setAttribute('tag', new THREE.Float32BufferAttribute(T, 2)); return g;
}
export const SHELLS = 330;
export class Shells {
  constructor(group) {
    this.noise = Array.from({ length: NN }, () => new THREE.Vector4(0, 0, -99, 0)); this.n = 0; const U = this.U = { uN: { value: this.noise }, uMe: { value: new THREE.Vector4() }, uIt: { value: new THREE.Vector4() }, uT: { value: 0 }, uEdge: { value: 0 } };
    const g = shellGeometry(); this.iA = new THREE.InstancedBufferAttribute(new Float32Array(SHELLS * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.iA);
    const [m] = posed({ color: 0xffffff, roughness: 0.9 }, U, { key: 'hush shell', pars: 'attribute vec4 iA; attribute vec2 tag; varying vec3 vL; varying vec2 vG;\n' + HEAR, call: `{ vec2 to; float o = max(heard(instanceMatrix[3].xyz, iA.x, to), iA.w), g = smoothstep(0., 1., (uT-iA.y)/(2.+3.*iA.x))*(1.-iA.z); mat3 I = mat3(instanceMatrix); vec3 d = vec3(to.x, .12, to.y)*I/dot(I[2], I[2])*length(I[2]);
        float r = length(position.xy), w = o*(1.-min(r*r, 1.))*tag.x; vec3 n = normalize(vec3(d.xy*1.25*min(o, 1.), 1.)), x = normalize(cross(vec3(0.,1.,0.), n)), y = cross(n, x), p = position; p.z += w*.055*sin(r*15.-uT*55.); vec3 q = normal; if(tag.x > .9) q.xy += normalize(position.xy+1e-4)*w*.4*cos(r*15.-uT*55.); mat3 T = mat3(x, y, n); float up = smoothstep(.0, .35, position.z); transformed = mix(p, T*p+n*o*.55, up)*g; objectNormal = normalize(mix(q, T*q, up)); vL = position+vec3(iA.x*7., iA.x*3., 0.); vG = tag; }`,
      frag: 'varying vec3 vL; varying vec2 vG; uniform float uEdge;\n', color: 'float px = length(fwidth(vL)), sk = smoothstep(.85,.97,vG.x), hp = smoothstep(.2,.4,vG.x)*(1.-sk); vec3 hc = wool(vL*.12, vG.y, 0., px*.12); hc = mix(hc, vec3(.085,.062,.040)*(.6+.8*n3(vL*9.)), hp); hc = mix(hc, mix(vec3(.225,.200,.135), vec3(.140,.124,.083), n3(vL*2.6))*(.82+.36*n3(vL*vec3(24.,5.,1.)))*vG.y, sk); diffuseColor.rgb = hc;', rough: 'roughnessFactor = mix(.95, .86, sk);', glow: 'reflectedLight.indirectDiffuse *= mix(.4,1.,vG.y); reflectedLight.directDiffuse += vec3(.80, .92, 1.)*uEdge*.075*pow(1.-saturate(dot(normal, normalize(vViewPosition))), 3.)*vG.y;' });
    const q = this.mesh = new THREE.InstancedMesh(g, m, SHELLS); q.frustumCulled = false; q.receiveShadow = true; q.name = 'hush drums'; q.count = 0; q.visible = false; group.add(q); this.list = [];
  }
  hear(x, z, t, loud) { this.noise[this.n = (this.n + 1) % NN].set(x, z, t % 3600, loud); }
  // at: where on a surface, nx nz: which way that looks (0 0: a ceiling), born: when it begins to grow
  put(i, x, y, z, nx, nz, s, turn, seed, born, force = 0) { const Z = this._z ||= V(), Y = this._y ||= V(), X = this._x ||= V(), M = this._m ||= new THREE.Matrix4(); if (nx || nz) { Z.set(nx, 0, nz); Y.set(0, 1, 0); } else { Z.set(0, -1, 0); Y.set(1, 0, 0); } X.crossVectors(Y, Z); const c = Math.cos(turn), n = Math.sin(turn), ax = X.x, ay = X.y, az = X.z; X.multiplyScalar(c).addScaledVector(Y, n); Y.multiplyScalar(c).add(V(ax, ay, az).multiplyScalar(-n)); M.makeBasis(X.multiplyScalar(s), Y.multiplyScalar(s), Z.multiplyScalar(s)).setPosition(x, y, z); this.mesh.setMatrixAt(i, M); this.iA.setXYZW(i, seed, born, 0, force); this.mesh.instanceMatrix.needsUpdate = this.iA.needsUpdate = true; this.mesh.count = Math.max(this.mesh.count, i + 1); this.mesh.visible = true; }
  clear() { this.mesh.count = 0; this.mesh.visible = false; for (const n of this.noise) n.set(0, 0, -99, 0); this.U.uMe.value.set(0, 0, 0, 0); this.U.uIt.value.set(0, 0, 0, 0); this.U.uEdge.value = 0; }
}

// ---------- what makes a noise when it is trodden on ----------
const bits = L => { const g = new THREE.BufferGeometry(), o = { position: [], normal: [], color: [] }; for (const [q, c] of L) { const n = q.index ? q.toNonIndexed() : q; o.position.push(...n.attributes.position.array); o.normal.push(...n.attributes.normal.array); const k = new THREE.Color(c); for (let i = 0; i < n.attributes.position.count; i++) o.color.push(k.r, k.g, k.b); } for (const k in o) g.setAttribute(k, new THREE.Float32BufferAttribute(o[k], 3)); return g; };
export const KINDS = { paper: { n: 46, r: 0.17, loud: 0.46, say: 'hush_paper', or: 'paper' }, cup: { n: 26, r: 0.13, loud: 0.72, say: 'hush_cup', or: 'type' }, tile: { n: 14, r: 0.27, loud: 0.86, say: 'hush_tile', or: 'tile_shift' } };
export class Litter {
  constructor(group) {
    const r = P.rng(515), crush = (g, k, f) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + k * (Math.abs(Math.sin(p.getX(i) * f + p.getZ(i) * f * 0.7 + 1)) + Math.abs(Math.sin(p.getZ(i) * f * 1.3 - p.getX(i) * f * 0.5)) - 0.35)); g.computeVertexNormals(); return g; };
    const paper = bits([[crush(new THREE.PlaneGeometry(0.21, 0.297, 9, 12).rotateX(-Math.PI / 2), 0.012, 31), '#cfccc0'], [crush(new THREE.PlaneGeometry(0.16, 0.05, 4, 1).rotateX(-Math.PI / 2).translate(0.005, 0.0012, -0.11), 0.012, 31), '#6d7075']]);
    const cup = bits([[new THREE.LatheGeometry([[0, 0], [0.024, 0], [0.026, 0.002], [0.034, 0.083], [0.0365, 0.085], [0.0358, 0.088], [0.0328, 0.085], [0.0238, 0.005], [0, 0.004]].map(p => new THREE.Vector2(...p)), 20).rotateZ(1.5).translate(0.04, 0.034, 0), '#d8d6cc']]);
    const T = []; for (let i = 0; i < 7; i++) { const a = i * 0.9, w = 0.07 + r() * 0.11, d = 0.06 + r() * 0.10, s = new THREE.Shape(); for (let k = 0; k < 6; k++) { const b = k / 6 * TAU + r() * 0.5, x = Math.cos(b) * w * (0.7 + r() * 0.5), y = Math.sin(b) * d * (0.7 + r() * 0.5); k ? s.lineTo(x, y) : s.moveTo(x, y); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false }).rotateX(-Math.PI / 2).rotateZ((r() - 0.5) * 0.22).translate(i ? Math.cos(a) * 0.17 : 0, 0.004 + (i ? 0 : 0.012), i ? Math.sin(a) * 0.16 : 0); T.push([g, i % 3 ? '#b9b6aa' : '#8d8a7e']); }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }); m.name = 'hush litter'; this.mesh = {}; const G = { paper, cup, tile: bits(T) }; for (const k in KINDS) { const q = this.mesh[k] = new THREE.InstancedMesh(G[k], m, KINDS[k].n); q.frustumCulled = false; q.castShadow = k !== 'paper'; q.receiveShadow = true; q.visible = false; q.count = 0; q.name = 'hush ' + k; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(q); } this.list = [];
  }
  add(k, x, z, yaw, y = 0) { const n = this.list.filter(q => q.k === k).length; if (n >= KINDS[k].n) return null; const o = { k, i: n, x, z, y, yaw, flat: 1, still: 0, tip: 0 }; this.list.push(o); this.draw(o); this.mesh[k].count = n + 1; this.mesh[k].visible = true; return o; }
  draw(o) { const M = this._m ||= new THREE.Matrix4(), Q = this._q ||= new THREE.Quaternion(), E = this._e ||= new THREE.Euler(), A = this._a ||= V(), S = this._s ||= V(); this.mesh[o.k].setMatrixAt(o.i, M.compose(A.set(o.x, o.y + 0.002, o.z), Q.setFromEuler(E.set(0, o.yaw, o.tip)), S.set(1 + (1 - o.flat) * 0.25, o.flat, 1 + (1 - o.flat) * 0.25))); this.mesh[o.k].instanceMatrix.needsUpdate = true; }
  clear() { this.list.length = 0; for (const k in this.mesh) { this.mesh[k].count = 0; this.mesh[k].visible = false; } }
}
