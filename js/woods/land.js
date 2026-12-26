// The forest: ground, path, bog, road, trees, undergrowth, sky, and the air between them.
// Trees come from some thirty shapes in three levels of detail, drawn as instances; the lists are refilled as the camera moves. Ground close by and low growth
// are made in tiles round the player, a little every frame. Everything stands where it stands for ever: places come from seeds, never from chance at run time.
// For others: outdoor(material), fogged(material); W.landscape = { mist, wind (0..1, they drift to the new value), rustle(x, z, strength 0..1, radius), focus(x, z) (have everything ready there now), trees (what stands where) }.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/addons/GLTFLoader.js';
import * as P from './plan.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, { clamp, lerp, ss } = P, T = {}, MOON = V(-0.55, 0.42, 0.72).normalize();   // MOON as in world.js
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), rr = (a, b) => a + rnd() * (b - a), pick = a => a[Math.floor(rnd() * a.length)], own = () => 1 + Math.floor(rnd() * 2147483000);
const sub = (s, f) => { const k = seed; seed = s; f(); seed = k; };                          // a piece with its own luck, so every level of detail grows the same tree
const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }, vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j), h2(i + 1, j), f), lerp(h2(i, j + 1), h2(i + 1, j + 1), f), g); };

export const loadLand = out => { out.land = T; const gl = new GLTFLoader(), tl = new THREE.TextureLoader(); return [
  ...[['plants_d', 1, 'woods/land-plants-d'], ['plants_n', 0, 'woods/land-plants-n'], ['spruce_d', 1], ['spruce_n'], ['pine_d', 1], ['pine_n'], ['birch_d', 1], ['birch_n'], ['paper_d', 1, 'woods/land-birch-d'], ['paper_n', 0, 'woods/land-birch-n'], ['floor_d', 1], ['floor_n'], ['turf_d', 1], ['turf_n']].map(([k, s, f]) => async () => { const t = await tl.loadAsync(`assets/${f || 'forest/' + k}.webp`); if (s) t.colorSpace = THREE.SRGBColorSpace; if (!k.startsWith('plants')) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; T[k] = t; }),
  ...['rocks', 'stump', 'log'].map(k => async () => { T[k] = (await gl.loadAsync(`assets/forest/${k}.glb`)).scene; })]; };

const box = (x, z, x0, x1, z0, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
// plan.js answers one question at a time; here there are half a million. The same nearest-point and height, worked out together from smaller buckets. Checked against plan.js when the forest is built.
const TS = P.TRAIL.length - 1, AX = new Float64Array(TS), AZ = new Float64Array(TS), DX = new Float64Array(TS), DZ = new Float64Array(TS), IL = new Float64Array(TS), S0 = new Float64Array(TS), SL = new Float64Array(TS); for (let i = 0; i < TS; i++) { const a = P.TRAIL[i], b = P.TRAIL[i + 1]; AX[i] = a.x; AZ[i] = a.z; DX[i] = b.x - a.x; DZ[i] = b.z - a.z; IL[i] = 1 / (DX[i] ** 2 + DZ[i] ** 2 || 1); S0[i] = a.s; SL[i] = b.s - a.s; }
const segs = new Map(), wide = new Map(), segD = (i, x, z) => { const ex = x - AX[i], ez = z - AZ[i], t = clamp((ex * DX[i] + ez * DZ[i]) * IL[i]); return Math.hypot(ex - DX[i] * t, ez - DZ[i] * t); };
const sift = (from, x, z, r) => { let m = 1e9; const d = from.map(i => { const q = segD(i, x, z); if (q < m) m = q; return q; }); return from.filter((_, k) => d[k] <= m + r); }, ALL = Array.from({ length: TS }, (_, i) => i);
let qd = 0, qs = 0, qo = 0;                                                                   // of the last point asked: distance to the trail, metres along it, signed distance
const seek = (x, z) => { const i = Math.floor(x / 2), j = Math.floor(z / 2), k = (i + 512) * 1024 + j + 512; let l = segs.get(k); if (!l) { const a = i >> 3, b = j >> 3, w = (a + 512) * 1024 + b + 512; let o = wide.get(w); if (!o) wide.set(w, o = sift(ALL, a * 16 + 8, b * 16 + 8, 22.7)); segs.set(k, l = sift(o, i * 2 + 1, j * 2 + 1, 2.9)); }
  let d = 1e18, h = 0, u = 0; for (let n = 0; n < l.length; n++) { const s = l[n], ex = x - AX[s], ez = z - AZ[s]; let t = (ex * DX[s] + ez * DZ[s]) * IL[s]; t = t < 0 ? 0 : t > 1 ? 1 : t; const a = ex - DX[s] * t, b = ez - DZ[s] * t, q = a * a + b * b; if (q < d) { d = q; h = s; u = t; } } qd = Math.sqrt(d); qs = S0[h] + SL[h] * u; const ex = x - AX[h] - DX[h] * u, ez = z - AZ[h] - DZ[h] * u; qo = ex * -DZ[h] + ez * DX[h] > 0 ? qd : -qd; return qd; };
let hgt = P.hgt, bog = P.bog; const S_ = P.S, bogQ = (x, z) => qs < S_.bog0 - 6 || qs > S_.bog1 + 6 || qd > 36 ? 0 : ss(S_.bog0 - 6, S_.bog0 + 6, qs) * ss(S_.bog1 + 6, S_.bog1 - 6, qs) * ss(30, 20, qd + Math.sin(x * 0.21) * 3 + Math.sin(z * 0.17) * 3);
const hgtQ = (x, z) => { // after seek(x, z)
  const b = bogQ(x, z), rough = Math.sin(x * 0.9 + z * 0.35) * Math.sin(z * 0.77 - x * 0.2) * 0.14 + Math.sin(x * 2.3 + 1) * Math.sin(z * 2.1) * 0.045;
  let y = Math.sin(x * 0.043 + 0.7) * 1.1 + Math.sin(z * 0.037 + x * 0.011) * 1.3 + Math.sin(x * 0.11 + z * 0.06) * 0.5 + Math.sin(z * 0.13 - x * 0.04 + 2) * 0.4 + rough * ss(0.7, 2.2, qd) - 0.09 * ss(1, 0.2, qd); if (x > -14 && x < 27 && z > -17 && z < 24) y = lerp(y, -0.35, ss(16, 3, box(x, z, P.CABIN.x0 - 0.3, P.CABIN.x1 + 0.3, P.CABIN.z0 - 0.3, P.CABIN.z1 + 0.3)));
  if (b > 0) y = lerp(y, -1.9 + Math.sin(x * 0.7) * Math.sin(z * 0.6) * 0.09 + Math.sin(x * 2.1 + z) * Math.sin(z * 1.9) * 0.05, b); if (z > 214) y = lerp(y, 0.6, ss(9, 4, Math.abs(z - 240.5)));
  for (const [c, r, h] of LEV) { const d = Math.hypot(x - c.x, z - c.z); if (d < r * 2.4) y = lerp(y, h, ss(r * 2.4, r, d)); } return y;
}, LEV = [[P.SITES.home, 8, P.HOME_Y], [P.SITES.hatch, 1.6, P.HATCH_Y], [P.SITES.hatch2, 1.6, P.HATCH2_Y]], fast = (x, z) => { seek(x, z); return hgtQ(x, z); }, fastBog = (x, z) => { seek(x, z); return bogQ(x, z); };
const agree = () => { let worst = 0; for (let i = 0; i < 240; i++) { const q = P.beside(i * 2.33, (h2(i, 1) - 0.5) * (i % 3 ? 12 : 90)); worst = Math.max(worst, Math.abs(fast(q.x, q.z) - P.hgt(q.x, q.z)), Math.abs(fastBog(q.x, q.z) - P.bog(q.x, q.z)) * 0.3); } if (worst < 0.004) { hgt = fast; bog = fastBog; } else console.warn('land: plan.js has changed (' + worst.toFixed(3) + ' m); using it directly, which is slower'); };

// ---------- what the air knows of the land ----------
// One small picture of the whole map, read per vertex: how open the sky is, how freely the moon comes in, bog, height of the ground.
const LM = { x: -160, z: -310, s: 2, w: 150, h: 306 }, map = new THREE.DataTexture(new Uint8Array(LM.w * LM.h * 4), LM.w, LM.h); map.minFilter = map.magFilter = THREE.LinearFilter;
const open = (x, z, b) => Math.max(b, ss(7, 2.2, Math.abs(z - 240.5 - Math.sin(x * 0.05) * 1.5)) * 0.8, ss(6, 0.5, box(x, z, P.CABIN.x0, P.CABIN.x1, P.CABIN.z0, P.CABIN.z1)) * 0.55, ss(17, 9, Math.hypot(x - P.SITES.home.x, z - P.SITES.home.z)));
function* drawMap() {
  agree();
  const d = map.image.data, O = new Float32Array(LM.w * LM.h), at = (i, j) => O[clamp(Math.round(j), 0, LM.h - 1) * LM.w + clamp(Math.round(i), 0, LM.w - 1)];
  for (let j = 0; j < LM.h; j++) { for (let i = 0; i < LM.w; i++) { const x = LM.x + (i + 0.5) * LM.s, z = LM.z + (j + 0.5) * LM.s, k = j * LM.w + i; if (seek(x, z) > 62) { d[k * 4 + 3] = 128; continue; } const b = bog(x, z); O[k] = open(x, z, b); d[k * 4 + 2] = b * 255; d[k * 4 + 3] = clamp((hgt(x, z) + 6) / 12) * 255; } if (j % 20 === 19) yield; }
  for (let j = 0; j < LM.h; j++) for (let i = 0; i < LM.w; i++) { const k = j * LM.w + i, m = [6, 11].map(h => at(i + MOON.x / MOON.y * h / LM.s, j + MOON.z / MOON.y * h / LM.s)); d[k * 4] = O[k] * 255; d[k * 4 + 1] = ss(0.15, 0.8, O[k]) * Math.max(m[0] * 0.75, Math.min(m[0], m[1])) * 255; }
  map.needsUpdate = true;
}

// ---------- light, mist and wind for everything out here ----------
const v4 = () => new THREE.Vector4(), air = { t: { value: 0 }, map: { value: map }, cam: { value: v4() }, set: { value: new THREE.Vector4(0.35, 0.4, 0, 0) }, rus: { value: [v4(), v4(), v4(), v4()] } };
const f1 = x => x.toFixed(4), CB = { x0: P.CABIN.x0 - 0.12, x1: P.CABIN.x1 + 0.12, z0: P.CABIN.z0 - 0.12, z1: P.CABIN.z1 + 0.12 };
const AIR = /* glsl */`
uniform float uTime; uniform vec4 uCamA,uSet; const vec3 MOON=vec3(${MOON.toArray().map(f1)});   // uCamA: the map at the camera, its height as metres; uSet: mist, wind, camera in the cabin
float aH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float aN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(aH(i),aH(i+vec2(1,0)),f.x),mix(aH(i+vec2(0,1)),aH(i+vec2(1,1)),f.x),f.y);}
float aIgn(vec2 p){return fract(52.9829189*fract(dot(p+5.588238*mod(floor(uTime*61.),64.),vec2(.06711056,.00583715))));}
vec3 aMist(vec3 d){float m=max(dot(normalize(d*vec3(1.,.6,1.)),MOON),0.);return vec3(.00103,.00132,.00175)*(.5+m*m+2.4*pow(m,7.))*mix(1.12,.5,smoothstep(.02,.5,d.y));}   // colour of thick air in direction d
float aFogK(vec3 p,vec3 c,vec4 a,out vec3 col){ // how much of the air is between c and p, and its colour. a: the map at p
  if(uSet.w>.5){col=vec3(0.);return 0.;} vec3 r=p-c;float l=length(r);vec3 d=r/max(l,1e-4);float s=l;
  if(uSet.z>.5){vec3 iv=1./(d+vec3(1e-5)),h=max((vec3(${f1(CB.x0)},-.6,${f1(CB.z0)})-c)*iv,(vec3(${f1(CB.x1)},2.9,${f1(CB.z1)})-c)*iv);s=max(l-max(min(h.x,min(h.y,h.z)),0.),0.);}   // the room itself is left alone
  float G=.5*(uCamA.w+a.w),bg=.5*(uCamA.z+a.z),op=mix(uCamA.x,a.x,.6),y0=c.y-uCamA.w,y1=p.y-a.w,H=mix(1.35,.6,bg);
  float dy=y1-y0,g=exp(-max(y0,-.3)/H),k=min(abs(dy)<.02?g:g*(1.-exp(clamp(-dy/H,-20.,20.)))*H/dy,3.);                     // it lies close to the ground
  vec2 m=mix(c.xz,p.xz,.6); float w=.55+1.5*aN(p.xz*.13+vec2(uTime*.018,0.))*aN(p.xz*.05-vec2(0.,uTime*.01)+7.); if(bg>.02) w=mix(w,.15+2.6*aN(m*.17+vec2(uTime*.05,0.))*aN(m*.063-vec2(uTime*.021,3.))+.9*w*w*.4,bg);
  float f=1.-exp(-s*(.0115+(.03+.1*bg)*k*w)*(.45+1.6*uSet.x)); if(bg>.02){ float lay=exp(-max(min(y0,y1)+.35,0.)*1.6)*smoothstep(3.,16.,s)*(.35+1.5*aN(m*.11+vec2(uTime*.03,2.))); f=max(f,min(bg*lay*(.35+1.1*uSet.x),.8)); } f=max(f,smoothstep(15.,60.,s)*.985);
  col=aMist(d)*(.75+.4*w*exp(-max(y1,0.)*.4))*mix(.8,2.6,op*(.4+.6*smoothstep(0.,.5,k)));return f;
}
float aMoon(vec3 p,vec4 a){ // thin and rare through the canopy, free in the open and in the tops of the trees
  vec2 q=p.xz-MOON.xz/MOON.y*(p.y-9.);float n=aN(q*.33)*.62+aN(q*1.15+3.)*.38;return mix(.02+1.5*smoothstep(.6,.76,n),2.6,max(a.y,smoothstep(9.,17.,p.y-a.w)*.4));
}
float aRoom(vec3 p){ return (p.x>${f1(P.CABIN.x0 - 0.02)}&&p.x<${f1(P.CABIN.x1 + 0.02)}&&p.z>${f1(P.CABIN.z0 - 0.02)}&&p.z<${f1(P.CABIN.z1 + 0.02)}&&p.y>-3.&&p.y<2.6)||(p.x>0.&&p.x<13.6&&p.z>-.2&&p.z<10.4&&p.y<-1.2)?1.:0.; }   // in the cabin or the rooms below: their own light, no weather
float aSky(vec3 p,vec4 a){return mix(mix(.12,.6,smoothstep(3.,16.,p.y-a.w)),1.,a.x);}   // how much of the sky lights it
`;
const VAIR = `uniform sampler2D uLand; varying vec3 vW; varying vec4 vAir; vec4 aLand(vec2 p){ vec4 a=textureLod(uLand,(p-vec2(${f1(LM.x)},${f1(LM.z)}))/vec2(${f1(LM.w * LM.s)},${f1(LM.h * LM.s)}),0.); a.w=a.w*12.-6.; return a; }\n`;
const WORLD = `
{ vec4 aP=vec4(transformed,1.);
#ifdef USE_BATCHING
 aP=batchingMatrix*aP;
#endif
#ifdef USE_INSTANCING
 aP=instanceMatrix*aP;
#endif
 vW=(modelMatrix*aP).xyz; vAir=aLand(vW.xz); }`;
const share = u => Object.assign(u, { uTime: air.t, uLand: air.map, uCamA: air.cam, uSet: air.set, uRus: air.rus });
const SPOT = 'getSpotLightInfo( spotLight, geometryPosition, directLight );', DIR = 'getDirectionalLightInfo( directionalLight, directLight );';
// The hand torch: strong at a distance, held back close to the lamp. The third spot is somebody else's torch (G.beams.other; first comes the player's, then the headlights, which are kept at half strength on the wood) and gets a shoulder as well: what stands beside it keeps its shape instead of burning out into a glow.
// own: the trunk that throws the shadow is a simpler one than the trunk one sees, and where the two cross, light and shadow would weave into spindles. So a trunk looks for its shadow 0.6 m nearer the lamp: it never shades itself, its normals do that.
const PAST = 'vec4 aPast(vec4 c){ c.z=c.w-(c.w-c.z)*c.w/max(c.w-.6,c.w*.5); return c; }\n';
const lights = (dir = '1.', own = 0) => { const s = THREE.ShaderChunk.lights_fragment_begin.replaceAll(DIR, DIR + ` directLight.color*=aRoom(vW)>.5?step(-1.2,vW.y):aMoon(vW,vAir)*${dir};`).replaceAll(SPOT, SPOT + ' if(aRoom(vW)<.5){ directLight.color*=aSpot*mix(4.5,11.,smoothstep(.8,4.5,length(spotLight.position+vViewPosition))); \n#if UNROLLED_LOOP_INDEX == 1\n directLight.color*=.5;\n#elif UNROLLED_LOOP_INDEX > 1\n directLight.color/=1.+directLight.color.g*.15;\n#endif\n }').replaceAll('( directLight.visible && receiveShadow', '( directLight.visible && directLight.color.g>1e-5 && receiveShadow'); return own ? s.replaceAll('vSpotLightCoord[ i ] ) : 1.0', 'aPast( vSpotLightCoord[ i ] ) ) : 1.0').replaceAll('vDirectionalShadowCoord[ i ] ) : 1.0', 'vDirectionalShadowCoord[ i ] - vec4( 0., 0., .0094, 0. ) ) : 1.0') : s; };
// after the lamps: dim light loses its colour as eyes and sensors do, then the air
const FINISH = spec => `{ float aI=aRoom(vW),aK=mix(aSky(vW,vAir)*aOpen*.8,1.,aI); reflectedLight.indirectDiffuse*=aK; ${spec ? 'reflectedLight.indirectSpecular*=aK;' : ''} vec3 aC,lit=${spec ? 'outgoingLight-totalDiffuse-totalSpecular+reflectedLight.directDiffuse+reflectedLight.indirectDiffuse+reflectedLight.directSpecular+reflectedLight.indirectSpecular' : 'reflectedLight.directDiffuse+reflectedLight.indirectDiffuse'}; float lu=dot(lit,vec3(.25,.65,.1)); lit=mix(lu*vec3(.92,1.,1.1)*.42,lit,max(aI,smoothstep(.002,.014,lu)));
 /*MORE*/ float aF=aFogK(vW,cameraPosition,vAir,aC); outgoingLight=mix(lit${spec ? '' : '+totalEmissiveRadiance'},aC,aF); reflectedLight.indirectDiffuse*=1.-aF; ${spec ? 'reflectedLight.indirectSpecular*=1.-aF;' : ''} }\n#include <opaque_fragment>\n`;
const NRM = `{ vec3 n=normal/(abs(normal.x)+abs(normal.y)+abs(normal.z)); vec2 e=n.z>=0.?n.xy:(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); gNrm=vec4(e*.5+.5,.48,0.); gInd=vec4(reflectedLight.indirectDiffuse,0.); }\n`;   // lets the occlusion pass ground it

// Any material that stands outside: moonlight only where it gets through, the dimness under the trees, mist. Keeps an onBeforeCompile the material already has.
export function outdoor(m) {
  if (m.userData.outdoor) return m; m.userData.outdoor = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m), std = !!m.isMeshStandardMaterial, bare = !!m.isMeshBasicMaterial;
  m.customProgramCacheKey = () => 'outdoor' + key;
  m.onBeforeCompile = (s, r) => { was?.call(m, s, r); share(s.uniforms);
    s.vertexShader = VAIR + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + WORLD);
    s.fragmentShader = 'varying vec3 vW; varying vec4 vAir;\n' + AIR + 'float aOpen=1.,aSpot=1.;\n' + (bare ? s.fragmentShader.replace('#include <opaque_fragment>', '{ vec3 aC; float aF=aFogK(vW,cameraPosition,vAir,aC); outgoingLight=mix(outgoingLight,aC,aF); }\n#include <opaque_fragment>')
      : s.fragmentShader.replace('#include <lights_fragment_begin>', lights()).replace('#include <opaque_fragment>', FINISH(std) + (std ? '' : NRM))); };
  return m;
}
export const fogged = outdoor;   // skinned Standard materials too: the place in the world is read after the bones

// ---------- shapes ----------
class Geo { // colour holds tint x openness, its fourth number how much the wind moves the point
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get at() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, u, v, r, g, b, s) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(r, g, b, s); }
  build() {
    const g = new THREE.BufferGeometry(), N = this.at, n = new Int8Array(N * 4), c = new Uint8Array(N * 4), pn = this.n, pc = this.c; for (let i = 0; i < N; i++) { const l = Math.hypot(pn[i * 3], pn[i * 3 + 1], pn[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) n[i * 4 + k] = pn[i * 3 + k] / l * 127; for (let k = 0; k < 4; k++) c[i * 4 + k] = clamp(pc[i * 4 + k] / (k < 3 ? 2 : 1)) * 255; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('tint', new THREE.BufferAttribute(c, 4, true));
    g.setIndex(N > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); g.boundingSphere = new THREE.Sphere(V(), 1e4); this.p = this.n = this.u = this.c = this.i = null; return g;
  }
}
const cell = (x, y, w, h) => [x / 2048, 1 - (y + h) / 2048, (x + w) / 2048, 1 - y / 2048];   // atlas cells in pixels of 2048: x, y, w, h
const AT = { limb: [cell(40, 0, 984, 512), cell(1032, 0, 1016, 512)], comb: cell(8, 512, 1016, 384), dead: cell(1026, 512, 1020, 384), pine: [cell(2, 896, 572, 576), cell(578, 896, 572, 576)], birch: [cell(1154, 896, 444, 896), cell(1602, 896, 444, 896)], blue: cell(2, 1474, 572, 285), ling: cell(578, 1474, 572, 285), fern: cell(4, 1762, 1144, 196), grass: cell(1154, 1794, 892, 253) };
const A = V(), B = V(), D = V(), mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
// bark tube along points; ring radius may vary with angle (roots)
function tube(G, pts, rad, sides, { vs = 1, col = [1, 1, 1], sway = 0, flare = 0, us = 1, mir = 0, colf } = {}) {
  const k = G.at, N = pts.length; let L = 0; const ph = rnd() * 6; A.set(1, 0, 0.13).normalize();
  for (let j = 0; j < N; j++) {
    const p = pts[j]; D.copy(pts[Math.min(N - 1, j + 1)]).sub(pts[Math.max(0, j - 1)]).normalize(); if (j) L += p.distanceTo(pts[j - 1]); if (Math.abs(A.dot(D)) > 0.97) A.set(0, 0.3, 1); A.addScaledVector(D, -A.dot(D)).normalize(); B.crossVectors(D, A); const r = rad(j / (N - 1), j), c = flare ? mul(colf ? colf(p, j) : col, lerp(0.34, 1, ss(-0.02, 0.32, p.y))) : colf ? colf(p, j) : col, sw = typeof sway === 'function' ? sway(j / (N - 1)) : sway;
    for (let s = 0; s <= sides; s++) { const a = s / sides * PI * 2, ca = Math.cos(a), sa = Math.sin(a), up = flare ? 0.75 * Math.min(1, Math.exp(-p.y / 0.17)) : 0, w = flare ? r * (1 + flare * Math.min(1.25, Math.exp(-p.y / 0.17)) * (0.5 + 0.28 * Math.sin(a * 2 + ph) + 0.22 * Math.sin(a * 3 + ph * 2)) + 0.05 * Math.sin(a * 3 + L * 2 + ph)) : r, nx = A.x * ca + B.x * sa, ny = A.y * ca + B.y * sa, nz = A.z * ca + B.z * sa; G.v(p.x + nx * w, p.y + ny * w, p.z + nz * w, nx, ny + up, nz, mir ? us * (1 - Math.abs(2 * s / sides - 1)) : s / sides * us, L / vs, c[0], c[1], c[2], sw); }
    if (j) for (let s = 0; s < sides; s++) { const e = k + (j - 1) * (sides + 1) + s, f = e + sides + 1; G.i.push(e, e + 1, f, e + 1, f + 1, f); }
  }
}
// a bent card: spine points, edge offsets, texture cell running along u (or v when tall)
function ribbon(G, pts, wide, uv, o) {
  const k = G.at, N = pts.length, [a, b] = wide, S = o.side, q = o.fold ? 3 : 2;
  for (let j = 0; j < N; j++) { const t = j / (N - 1), n = o.nrm, c = o.col(t), s = o.sway(t); for (let i = 0; i < q; i++) { const w = q === 3 ? (i === 1 ? null : i ? b : a) : i ? b : a, h = q === 3 ? i * 0.5 : i, e = w && S ? (i ? 1 : -1) * o.splay : 0; G.v(pts[j].x + (w ? w.x : 0), pts[j].y + (w ? w.y : 0), pts[j].z + (w ? w.z : 0), n.x + (S ? S.x * e : 0), n.y, n.z + (S ? S.z * e : 0), o.tall ? lerp(uv[0], uv[2], h) : lerp(uv[0], uv[2], t), o.tall ? lerp(uv[3], uv[1], t) : lerp(uv[1], uv[3], h), c[0], c[1], c[2], s); } if (j) for (let i = 0; i < q - 1; i++) { const e = k + (j - 1) * q + i; G.i.push(e, e + q, e + 1, e + 1, e + q, e + q + 1); } }
}
const dirOf = (az, pitch) => V(Math.cos(az) * Math.cos(pitch), Math.sin(pitch), Math.sin(az) * Math.cos(pitch));
// one spruce limb: a roof-shaped spray with the comb of side shoots hanging under it
function limb(G, o, az, L, pitch, sag, lod, tone, openIn, hang) {
  const n = lod ? (lod > 1 ? 2 : 3) : 5, ca = Math.cos(az), sa = Math.sin(az), pts = []; let x = 0, y = 0; for (let j = 0; j < n; j++) { const t = j / (n - 1), s = L / (n - 1), a = pitch - sag * Math.sin(Math.min(1, t * 1.35) * PI * 0.62) + sag * 0.75 * ss(0.55, 1, t); pts.push(V(o.x + ca * x, o.y + y, o.z + sa * x)); x += Math.cos(a) * s; y += Math.sin(a) * s; }
  const q1 = rnd(), q2 = rnd(), uv = pick(AT.limb), flip = rnd() < 0.5 ? [uv[0], uv[3], uv[2], uv[1]] : uv, w = L * (lod > 1 ? 0.3 : lod ? 0.18 : 0.095) * lerp(0.7, 1.3, q1), dr = lod > 1 ? lerp(0.7, 1.4, q2) : lerp(0.4, 1, q2), side = V(-sa, 0, ca), col = t => mul(tone, lerp(openIn, 1, ss(0, 0.75, t)) * lerp(0.8, 1.1, t)), sway = t => 0.12 + t * t * 0.24 * L;
  ribbon(G, pts, [V(-side.x * w, -w * dr, -side.z * w), V(side.x * w, -w * dr, side.z * w)], flip, { fold: lod < 2, nrm: V(ca * 0.55, 0.75, sa * 0.55), side, splay: 0.55, col, sway });
  if (lod < 2 && L > 0.7) for (let k = lod ? 3 : L > 1.3 ? 11 : 6; k--;) { // smaller sprays off the limb, so its outline is never a clean leaf
    const t = rr(0.15, 0.97), q = t * (n - 1), i = Math.min(n - 2, Math.floor(q)), b = pts[i].clone().lerp(pts[i + 1], q - i), g = az + (k % 2 ? 1 : -1) * rr(0.35, 1.25), l = L * rr(0.18, lod ? 0.5 : 0.42) * (1.1 - t * 0.5), d = dirOf(g, lod || rnd() < 0.5 ? rr(-1.1, 0.12) : rr(-1.5, -0.7)), e = V(-Math.sin(g), rr(-0.7, 0.7), Math.cos(g)).multiplyScalar(l * 0.27), c = lerp(openIn, 1, t) * rr(0.6, 1.1);
    ribbon(G, [b, b.clone().addScaledVector(d, l)], [e.clone().negate(), e], pick(AT.limb), { nrm: V(Math.cos(g) * 0.6, 0.7, Math.sin(g) * 0.6), col: v => mul(tone, c * (0.8 + 0.3 * v)), sway: v => 0.15 + t * t * 0.24 * L + v * 0.15 });
  }
  if (!lod && L > 0.8) for (let j = 0; j < n - 1; j++) { // the curtain under it hangs in tatters
    for (let m = 0; m < 2; m++) { if (rnd() < 0.25) continue; const b = pts[j].clone().lerp(pts[j + 1], rnd()), h = L * rr(0.12, 0.42) * hang * (1.15 - j / n * 0.5), g = rnd() * 6.28, e = V(Math.cos(g), 0, Math.sin(g)).multiplyScalar(h * 0.26), c = lerp(openIn, 0.9, j / n) * rr(0.55, 1);
      ribbon(G, [b, b.clone().add(V(rr(-0.25, 0.25) * h, -h, rr(-0.25, 0.25) * h))], [e.clone().negate(), e], pick(AT.limb), { nrm: V(side.x * 0.8, 0.25, side.z * 0.8), col: () => mul(tone, c), sway: t => 0.15 + (j / n + t * 0.3) * 0.7 }); }
  } else if (L > (lod > 1 ? 0.5 : 0.8) && rnd() < 0.8) { const h = L * (lod ? 0.36 : 0.3) * rr(0.7, 1.6) * hang; ribbon(G, pts.map(p => p.clone().setY(p.y - 0.008)), [V(rr(-0.12, 0.12) * h, -h, rr(-0.12, 0.12) * h), V(0, h * 0.08, 0)], AT.comb, { nrm: V(side.x * 0.8, 0.25, side.z * 0.8), col: t => mul(tone, lerp(openIn, 0.9, t) * 0.85), sway: t => 0.15 + t * 0.7 }); }
}
const curve = (h, lean, laz, n, wob) => { const p = [], a = rnd() * 6, b = rnd() * 6; for (let j = 0; j <= n; j++) { const t = (j / n) ** 1.5, y = t * h; p.push(V(Math.cos(laz) * lean * y * (0.6 + 0.4 * t) + Math.sin(y * 0.7 + a) * wob * Math.min(1, y), y - 0.35 * (j === 0), Math.sin(laz) * lean * y * (0.6 + 0.4 * t) + Math.sin(y * 0.6 + b) * wob * Math.min(1, y))); if (!j && h > 4 && n > 5) for (const e of n > 9 ? [-0.02, 0.09, 0.22] : [0, 0.2]) p.push(V(Math.sin(a) * wob * 0.3 * e, e, Math.sin(b) * wob * 0.3 * e)); } return p; };   // close rings at the foot, where the trunk spreads into its roots
const along = (pts, y) => { let j = 1; while (j < pts.length - 1 && pts[j].y < y) j++; const a = pts[j - 1], b = pts[j]; return a.clone().lerp(b, clamp((y - a.y) / (b.y - a.y))); };
const twig = (W, o, az, L, pitch, r, col, forks = 0, sides = 3) => { const p = [o.clone()], d = dirOf(az, pitch), q = o.clone(); for (let j = 0; j < 4; j++) { q.addScaledVector(d, L / 4); d.x += rr(-0.14, 0.14); d.z += rr(-0.14, 0.14); d.y += rr(-0.16, 0.08); d.normalize(); p.push(q.clone()); if (forks && j > 0) twig(W, q, az + (j % 2 ? 1 : -1) * rr(0.5, 1.1), L * rr(0.25, 0.45), pitch + rr(-0.3, 0.3), r * 0.5, col, forks - 1, 3); } tube(W, p, t => r * (1 - t * 0.75), sides, { col, vs: 1, us: 0.3, sway: t => t * 0.12 }); };
const deadCard = (F, o, az, L, pitch, k) => { const d = dirOf(az, pitch), p = [0, 0.5, 1].map(t => o.clone().addScaledVector(d, L * t).add(V(0, t === 0.5 ? -0.02 * L : 0, 0))), h = L * 0.37; ribbon(F, p, [V(0, -h, 0), V(0, h, 0)], AT.dead, { nrm: V(-Math.sin(az), 0.3, Math.cos(az)), col: () => [k * 0.62, k * 0.6, k * 0.58], sway: t => 0.05 + t * 0.3 }); };

// lod 0 close, 1, 2 far, 3 = what throws the shadow. low: dead sticks are broken off short below this height (trees by the path)
const KEEP = [1, 0.72, 0.55, 0.75], CASTY = 7;
function spruce(W, F, { h, r, face = 0, lod = 0, skirt = 0.7, bare = 6, lean = 0, laz = 0, wide = 2.4, top = 1, gaps = 0.1, dry = 0.8, low = 0 }) {
  const cast = lod === 3; if (cast) lod = 1; const k0 = rr(0.6, 1), tone = [k0 * rr(0.8, 0.98), k0, k0 * rr(0.85, 1.1)], H = h * top, big = h > 9, pts = curve(H, lean, laz, big ? (lod ? (lod > 1 ? 4 : 7) : 13) : lod ? 4 : 7, 0.035), grey = rr(0.75, 1.15), moss = rr(0.3, 1);
  const rAt = y => Math.max(0.012, r * (1 - (y / h) ** 0.9 * 0.97)), sd = [own(), own(), own()]; sub(sd[0], () => tube(W, pts, (t, j) => rAt(Math.max(0, pts[j].y)), lod ? (lod > 1 ? 5 : 7) : big ? 12 : 7, { flare: lod > 1 ? 0 : 1, us: Math.max(1, Math.round(r * 5.5)), vs: 1.1, colf: p => { const m = moss * ss(1.3, 0, p.y), k = grey * lerp(0.8, 1, ss(0, 2, p.y)); return [k * lerp(1, 0.75, m), k * lerp(1, 1.12, m), k * lerp(1, 0.5, m)]; }, sway: t => t * t * 0.06 }));
  const step = big ? 0.36 : 0.3, w1 = rnd() * 6.28, w2 = rnd() * 6.28, w3 = rr(0.5, 1.4), thin = rr(0, 0.35), lop = rr(0.15, 0.55), dro = rr(-0.22, 0.16); let y = big ? 0.8 : 0.25;
  const reach = (a, y) => (1 - lop * (0.5 + 0.5 * Math.cos(a - w1))) * (0.72 + 0.4 * Math.sin(y * w3 + w2 + a) * Math.sin(y * w3 * 2.3 + a * 2 + w1)) * (rnd() < thin ? rr(0.2, 0.55) : rr(0.6, 1.3)); // how far it gets on that side, at that height
  while (y < H - 0.15) {
    const t = y / h, L0 = wide * Math.min(1, (1 - t) * 1.45) ** 0.85 * (t < 0.1 ? 0.85 : 1), n = y > 9 ? 4 : 5 + (rnd() < 0.4), a0 = rnd() * 6.28;
    for (let i = 0; i < n; i++) {
      const s = own(), keep = rnd(); if (keep > KEEP[cast ? 3 : lod] || (cast && y > CASTY)) continue;
      sub(s, () => { if (rnd() < gaps) return; const az = a0 + i / n * 6.28 + rr(-0.35, 0.35), live = y > lerp(bare, skirt, ss(-0.25, 0.75, Math.cos(az - face))) + rr(-0.5, 0.6), o = along(pts, clamp(y + rr(-0.6, 0.6) * step, 0.15, H - 0.1)), L = Math.max(0.22, L0 * reach(az, y)), q = rAt(y) * 0.6, m = !lod && y > 8 ? 1 : lod; o.x += Math.cos(az) * q; o.z += Math.sin(az) * q;
        if (live) limb(F, o, az, L, lerp(-0.42, 0.55, t ** 0.8) + dro * (1 - t) + rr(-0.32, 0.26), lerp(0.55, 0.15, t) * rr(0.5, 1.6), m, mul(tone, rr(0.5, 1.3)), lerp(0.22, 0.6, t), 1.1 - t * 0.6);
        else if (lod < 2 && rnd() < dry) { const g = rr(0.95, 1.8), snap = o.y < low; twig(W, o, az, snap ? rr(0.06, 0.45) : L * rr(0.2, 0.95), rr(-0.6, 0.12), 0.009 + rAt(y) * 0.03, [g, g, g * 0.95], lod || snap ? 0 : y < 5.5 && rnd() < 0.5 ? 2 : 1); if (!snap && rnd() < 0.45) deadCard(F, o, az, L * rr(0.45, 0.8), rr(-0.25, 0.05), rr(0.5, 0.95)); } });
    }
    y += step * rr(0.75, 1.25) * (y > 9 ? 1.7 : 1);
  }
}
function pine(W, F, { h, r, lod = 0, lean = 0, laz = 0, crook = 0.09, size = 1, crown = 1 }) {
  const cast = lod === 3; if (cast) lod = 1; const pts = curve(h, lean, laz, lod ? 7 : 14, crook), g = rr(0.8, 1.1), y0 = h * rr(0.5, 0.62) * crown, k = rr(0.6, 0.85), tone = [k, k, k * 1.1], sd = [own(), own(), own()];
  sub(sd[0], () => tube(W, pts, (t, j) => Math.max(0.02, r * (1 - Math.max(0, pts[j].y) / h * 0.82)), lod ? 7 : 12, { flare: 0.85, us: Math.max(1, Math.round(r * 5)), vs: 1.25, colf: p => { const o = ss(2.6, h * 0.45, p.y); return [g * lerp(0.75, 1.75, o), g * lerp(0.75, 1.12, o), g * lerp(0.78, 0.72, o)]; }, sway: t => t * t * 0.06 }));
  sub(sd[2], () => { for (let i = 0; i < 8; i++) { const y = rr(1.6 * size, y0), s = own(); if (lod < 2) sub(s, () => twig(W, along(pts, y), rnd() * 6.28, rr(0.3, 1.5) * size, rr(-0.4, 0.3), 0.02 * size, [0.8, 0.75, 0.7], lod ? 0 : 1, 4)); } }); if (cast && y0 > CASTY) return;
  const N = 24; for (let i = 0; i < N; i++) { const s = own(), keep = rnd(); if (keep > [1, 0.7, 0.5][lod]) continue; sub(s, () => {
    const t = (i + rnd()) / N, y = lerp(y0, h, t), o = along(pts, y), az = rnd() * 6.28, L = rr(1.1, 2.7) * size * (1 - t * 0.6), e = V(o.x + Math.cos(az) * L, y + L * rr(0.05, 0.55), o.z + Math.sin(az) * L); tube(W, [o, o.clone().lerp(e, 0.5).setY(lerp(o.y, e.y, 0.35)), e], q => 0.05 * size * (1 - q * 0.7), lod ? 3 : 4, { col: [1.5, 0.95, 0.65], vs: 1, sway: q => 0.1 + q * 0.2 });
    for (let c = 0; c < (lod ? 3 : 4); c++) { const p = o.clone().lerp(e, rr(0.45, 1)), s = rr(0.8, 1.5) * (lod ? 1.15 : 1) * size, b = az + rr(-1.2, 1.2), u = V(Math.cos(b), rr(0, 0.5), Math.sin(b)).normalize(), q = rr(0.6, 1); ribbon(F, [p.clone().addScaledVector(u, -s * 0.35), p.clone().addScaledVector(u, s * 0.65)], [V(0, -s / 2, 0), V(0, s / 2, 0)], pick(AT.pine), { nrm: V(Math.cos(b) * 0.5, 0.8, Math.sin(b) * 0.5), col: () => mul(tone, q), sway: v => 0.2 + v * 0.3 }); }
  }); }
}
function birch(W, F, { h, r, lod = 0, lean = 0, laz = 0 }) {
  const cast = lod === 3; if (cast) lod = 1; const pts = curve(h, lean, laz, lod ? 7 : 13, 0.13), g = rr(0.85, 1.1), y0 = h * rr(0.25, 0.42), k = rr(0.55, 0.85), tone = [k * 0.95, k, k * 0.85], sd = [own(), own()];
  sub(sd[0], () => tube(W, pts, (t, j) => Math.max(0.008, r * (1 - Math.max(0, pts[j].y) / h * 0.95)), lod ? 7 : 11, { flare: 0.8, us: r * 3.8, mir: 1, vs: 4, colf: p => { const q = g * lerp(1, 0.45, Math.max(ss(1.1, 0.1, p.y), ss(h * 0.55, h, p.y) * 0.8)); return [q, q, q * 0.97]; }, sway: t => t * t * 0.12 }));
  const N = 24; for (let i = 0; i < N; i++) { const s = own(), keep = rnd(); if (keep > [1, 0.6, 0.4][lod]) continue; sub(s, () => {
    const t = (i + rnd()) / N, y = lerp(y0, h * 0.97, t), o = along(pts, y), az = rnd() * 6.28, L = rr(0.9, 2.4) * (1 - t * 0.55), e = V(o.x + Math.cos(az) * L * 0.8, y + L * rr(0.3, 0.8), o.z + Math.sin(az) * L * 0.8); if (cast && y > CASTY) return; if (lod < 2) tube(W, [o, o.clone().lerp(e, 0.5).setY(lerp(o.y, e.y, 0.62)), e], q => 0.022 * (1 - q * 0.75), 3, { col: [0.3, 0.25, 0.22], vs: 1, sway: q => 0.1 + q * 0.3 });
    if (!lod) for (let c = 0; c < 4; c++) twig(W, o.clone().lerp(e, rr(0.3, 1)), az + rr(-1.3, 1.3), rr(0.5, 1.5), rr(-1.35, -0.3), 0.0055, [0.28, 0.23, 0.21], y < 8 ? 1 : 0, 3);
    for (let c = 0; c < (lod ? 2 : 3); c++) { const p = o.clone().lerp(e, rr(0.4, 1.05)), s = lod ? rr(1.3, 2.6) : rr(0.6, 1.5), b = rnd() * 6.28, w = V(Math.cos(b), 0, Math.sin(b)).multiplyScalar(s * 0.25), q = rr(0.65, 1.1); ribbon(F, [p, p.clone().add(V(rr(-0.1, 0.1), -s * 0.5, rr(-0.1, 0.1))), p.clone().add(V(rr(-0.2, 0.2), -s, rr(-0.2, 0.2)))], [w.clone().negate(), w], pick(AT.birch), { tall: 1, nrm: V(Math.cos(az) * 0.7, 0.55, Math.sin(az) * 0.7), col: () => mul(tone, q), sway: v => 0.2 + v * 0.8 }); }
  }); }
}
// a grey standing dead tree, or one whose top something took off
function snag(W, F, { h, r, lod = 0, lean = 0, laz = 0, fresh = 0, arms = 11, long = 1.5, wob = 0.05, thin = 0 }) {
  const pts = curve(h, lean, laz, lod ? 6 : 12, wob), g = rr(0.9, 1.2), c = [g * 0.8, g * 0.93, g * 1.08], sd = [own(), own(), own()], f = rr(0, 6); if (thin) for (const p of pts) { const k = 0.09 * Math.min(1, Math.max(0, p.y)); p.x += Math.sin(p.y * 2.6 + f) * k; p.z += Math.sin(p.y * 2.1 + f * 2) * k; } sub(sd[0], () => tube(W, pts, (t, j) => r * (1 - t * (h > 5 || thin ? 0.75 : 0.42)) * (t > 0.99 ? 0.7 : 1), lod ? 7 : 11, { flare: 0.7, us: 1, vs: 1.6, col: c }));
  const tp = pts.at(-1), q = h > 5 || thin ? 0.4 : 1, ring = (a, k, y) => V(tp.x + Math.cos(a) * r * 0.4 * k * q, tp.y + y, tp.z + Math.sin(a) * r * 0.4 * k * q); if (lod < 2) sub(sd[2], () => { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, L = rr(0.12, 0.75) * (i % 4 ? 0.7 : 1.3) * Math.min(1, h / 3), k = rr(0.7, 1.5); tube(W, [ring(a, 1, -0.1), ring(a, 1.15, L * 0.5), ring(a, k, L)], t => r * 0.26 * q * (1 - t * 0.92), 4, { col: fresh ? [2, 1.65, 1.1] : c, vs: 2.5, us: 0.3 }); } });
  for (let i = 0; i < arms * Math.min(1, h / 4); i++) { const y = rr(Math.min(1.4, h * 0.6), h * 0.95), s = own(); if (lod < 2 || i % 2) sub(s, () => { twig(W, along(pts, y), rnd() * 6.28, rr(0.25, long) * Math.min(1, h / 4), rr(-0.5, 0.35), thin || 0.018 + r * 0.05, c, lod ? 0 : 1, 4); if (rnd() < 0.3 && h > 3) deadCard(F, along(pts, y), rnd() * 6.28, rr(0.6, 1.2), rr(-0.4, 0), 0.8); }); }
}
function bush(W, F, { h, r, n = 9, lod = 0 }) { for (let i = 0; i < n; i++) { const a = rnd() * 6.28, g = rr(0.28, 0.5), s = own(); sub(s, () => twig(W, V(Math.cos(a) * r, -0.05, Math.sin(a) * r), a + rr(-0.5, 0.5), h * rr(0.6, 1.1), rr(0.85, 1.45), 0.008 + h * 0.002, [g, g * 0.9, g * 0.8], lod ? 1 : 2, 3)); } }
// fronds twice divided: every side leaf is a card of its own
function fern(W, F, { n, L, k }) { const a0 = rnd() * 6; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.28 + rr(-0.35, 0.35), l = L * rr(0.65, 1.2), e = rr(0.75, 1.25), p = [], ca = Math.cos(a), sa = Math.sin(a), bend = rr(0.3, 0.5), tw = rr(-0.35, 0.35), dull = rr(0.6, 1.1), dry = rnd() < 0.18; let x = 0, y = 0; for (let j = 0; j <= 10; j++) { p.push(V(ca * x - sa * tw * x * x, y, sa * x + ca * tw * x * x)); const q = e - j * bend * 0.45; x += Math.cos(q) * l / 10; y += Math.sin(q) * l / 10; }
  const col = t => { const q = k * dull * (0.6 + t * 0.5); return dry ? [q * 1.7, q * 1.15, q * 0.5] : [q * 0.92, q, q * 0.62]; }, sw = p.map((_, j) => (j / 10) ** 1.5 * 0.4); for (let j = 2; j <= 10; j++) for (const s of [-1, 1]) { const t = j / 10, m = l * 0.36 * Math.sin(Math.min(1, t * 1.25 + 0.05) * PI * 0.62 + 0.1) * (1.08 - t) * 1.5 * rr(0.8, 1.15) + 0.02, u = V(ca * 0.5 - sa * s, rr(-0.35, -0.1), sa * 0.5 + ca * s).normalize(), w = V(ca, 0.25, sa).multiplyScalar(m * 0.17); ribbon(F, [p[j], p[j].clone().addScaledVector(u, m)], [w.clone().negate(), w], AT.fern, { nrm: V(ca * 0.3, 0.9, sa * 0.3), col, sway: () => sw[j] }); }
  const st = V(-sa, 0, ca).multiplyScalar(0.004); ribbon(F, [p[0], p[4], p[10]], [st.clone().negate(), st], [AT.fern[0] + 0.02, 0.066, AT.fern[0] + 0.03, 0.068], { nrm: V(ca * 0.3, 0.9, sa * 0.3), col, sway: t => t * 0.35 }); } }
// a trunk the wind put down; x runs along it. plate: its torn-up roots still stand
function fallen(W, F, { L, r, plate = 0, lod = 0 }) {
  const n = 9, a = rr(0, 6), p = []; for (let j = 0; j <= n; j++) { const t = j / n; p.push(V((t - 0.5) * L, r * 0.72 + Math.sin(t * 2.4 + a) * 0.05 + (plate ? (1 - t) ** 2 * 0.35 : 0), Math.sin(t * 3 + a) * 0.12)); } const g = rr(0.7, 1); tube(W, p, t => r * lerp(1, 0.45, t), lod ? 7 : 12, { col: [g, g * 1.05, g * 0.85], vs: 1.1, us: 2 });
  for (let i = 0; i < 9; i++) { const o = p[1 + Math.floor(rnd() * (n - 1))]; twig(W, o, rnd() * 6.28, rr(0.3, 1.5), rr(0.1, 1.3), 0.016, [g, g, g * 0.95], lod ? 0 : 1, 4); }
  const e = p[0], x = e.x; if (plate) { const c = [0.42, 0.36, 0.28], R = plate; for (let i = 0; i < 17; i++) { const b = i / 17 * 6.28 + rr(-0.15, 0.15), l = R * rr(0.55, 1.15), q = []; let u = b; for (let j = 0; j < 5; j++) { const t = j / 4; u += rr(-0.22, 0.22); q.push(V(x - 0.1 - t * rr(0, 0.35) + rr(-0.05, 0.05), e.y + Math.sin(u) * l * t, e.z + Math.cos(u) * l * t)); } tube(W, q, t => r * lerp(0.55, 0.07, t), 5, { col: c, vs: 0.7, us: 1 }); if (rnd() < 0.7) twig(W, q[3], rnd() * 6.28, rr(0.2, 0.6), rr(-1.4, 0.3), 0.008, c, 1, 3); }
    const k = W.at, N = 16; W.v(x + 0.05, e.y, e.z, -1, 0, 0, 0.5, 0.5, 0.3, 0.26, 0.2, 0); for (let i = 0; i <= N; i++) { const b = (i % N) / N * 6.28, l = R * (0.62 + 0.16 * Math.sin(b * 3 + a) + 0.08 * Math.sin(b * 7)); W.v(x - 0.12 + 0.12 * Math.sin(b * 5), e.y + Math.sin(b) * l, e.z + Math.cos(b) * l, -1, Math.sin(b) * 0.5, Math.cos(b) * 0.5, 0.5 + Math.cos(b), 0.5 + Math.sin(b), 0.3, 0.26, 0.2, 0); if (i) W.i.push(k, k + i, k + i + 1, k, k + i + 1, k + i); } }
  else for (let i = 0; i < 8; i++) { const b = i / 8 * 6.28, l = rr(0.08, 0.4); tube(W, [V(x + 0.05, e.y + Math.sin(b) * r * 0.6, e.z + Math.cos(b) * r * 0.6), V(x - l, e.y + Math.sin(b) * r * rr(0.4, 0.8), e.z + Math.cos(b) * r * rr(0.4, 0.8))], t => r * 0.32 * (1 - t * 0.9), 4, { col: [1.2, 1, 0.75], vs: 2.5, us: 0.3 }); }
}
function stone(W, F, { r }) { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, m = new Map(), a = rr(0, 50), k = W.at, sx = rr(0.8, 1.3), sy = rr(0.45, 0.75), c = rr(0.7, 1.2), Q = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = r * (0.8 + 0.32 * vn(x * 1.4 + a, z * 1.4 + y * 1.3) + 0.12 * vn(x * 3.7 + a, z * 3.3 - y * 2.9)); Q.push(V(x * q * sx, y * q * sy, z * q)); }
  const key = q => Math.round(q.x * 1e4) + ',' + Math.round(q.y * 1e4) + ',' + Math.round(q.z * 1e4), nr = new Map(); for (let i = 0; i < Q.length; i += 3) { const n = Q[i + 1].clone().sub(Q[i]).cross(Q[i + 2].clone().sub(Q[i])); for (let j = 0; j < 3; j++) { const s = key(Q[i + j]); nr.set(s, (nr.get(s) || V()).add(n)); } } Q.forEach((q, i) => { const s = key(q); if (!m.has(s)) { const n = nr.get(s); m.set(s, W.at); W.v(q.x, q.y, q.z, n.x, n.y, n.z, q.x * 1.3 + q.y * 0.9 + a, q.z * 1.3 + q.y * 1.15, c, c, c, 0); } W.i.push(m.get(s)); }); }
const MAKE = { spruce, pine, birch, snag, bush, fern, fallen, stone };

// ---------- what they are made of ----------
// LEAF cards, WOOD, GROUND, PLAIN (scans and stones), WATER. Lambert on purpose: matte, and far cheaper than the indoor materials.
const WPOOL = -2.02;                                                                         // water level in the bog
const MOVE = `
#if defined(LEAF)||defined(WOOD)
 { vec3 o0=vec3(0.),pw=transformed;
 #ifdef USE_INSTANCING
  o0=instanceMatrix[3].xyz; pw=(instanceMatrix*vec4(transformed,1.)).xyz;
 #endif
  float g=(.35+.65*sin(uTime*.23+o0.x*.11+o0.z*.07))*uSet.y*2.4*tint.a; transformed+=g*vec3(sin(uTime*.8+pw.x*.35+pw.y*.2)*.05+sin(uTime*2.1+pw.z*1.7+pw.x*2.3)*.014,sin(uTime*1.1+pw.x*.8+pw.z*.6)*.02,cos(uTime*.67+pw.z*.35)*.04+sin(uTime*1.9+pw.x*1.9)*.012);
  for(int i=0;i<4;i++) if(uRus[i].z>.001){ vec2 q=pw.xz-uRus[i].xy; float a=uRus[i].z*exp(-dot(q,q)/(uRus[i].w*uRus[i].w))*min(tint.a*1.6+.02,1.)*smoothstep(6.,1.5,pw.y-aLand(pw.xz).w); transformed+=a*vec3(sin(uTime*7.+pw.x*1.3+pw.y*1.5),.35*sin(uTime*9.+pw.z*1.6),sin(uTime*6.1+pw.z*1.4))*.42; } }
#endif`;
const STARS = `
#ifdef STAR
 { float dd=distance(cameraPosition.xz,instanceMatrix[3].xz),kk=1.-smoothstep(hue.w*.72,hue.w,dd); transformed*=vec3(.5+.5*kk,kk,.5+.5*kk)*step(.004,kk); 
  vec3 cx=instanceMatrix[0].xyz,cz=instanceMatrix[2].xyz,vd=normalize(instanceMatrix[3].xyz-cameraPosition),hd=vd; hd.y=0.; hd=normalize(hd+vec3(1e-4,0.,0.)); float up=smoothstep(.35,.85,-vd.y)*transformed.y*instanceMatrix[1].y;   // seen from above they lie back, or their planes would show as a star
  vec3 sh=hd*up*1.5+cross(hd,vec3(0.,1.,0.))*up*(fract(dot(instanceMatrix[3].xz,vec2(7.13,3.71)))-.5)*1.4; transformed.xz+=vec2(dot(sh,cx)/dot(cx,cx),dot(sh,cz)/dot(cz,cz)); vLie=smoothstep(.35,.85,-vd.y); }
#endif`;
const VHEAD = 'uniform float uTime; uniform vec4 uRus[4],uSet;\n' + VAIR + `
#if defined(LEAF)||defined(WOOD)
attribute vec4 tint; varying vec3 vTint;
#endif
#ifdef STAR
attribute vec4 rect,hue; varying vec3 vCot; varying float vLie;
#endif
#ifdef GROUND
attribute float off; varying float vOff; uniform float uFine;
#endif
uniform vec4 uLod; varying vec2 vFade;
`;
const UVS = '#include <uv_vertex>\n#ifdef STAR\n vMapUv=rect.xy+uv*(rect.zw-rect.xy);\n#ifdef USE_NORMALMAP\n vNormalMapUv=vMapUv;\n#endif\n vCot=vec3(uv,step(rect.x,-.5)); if(rect.x<-.5) vMapUv=vec2(.9,.02);\n#endif';
const SKYREF = `vec3 aMirror(vec3 r){ float t=.2+.13*aN(vec2(atan(r.x,r.z)*9.,1.))+.1*aN(vec2(atan(r.x,r.z)*31.,4.)); vec3 c=mix(vec3(.00010,.00013,.00016),mix(aMist(r)*3.2,vec3(.0026,.0036,.0056),smoothstep(.1,.7,r.y)),smoothstep(t,t+.05,r.y)); float m=max(dot(normalize(r*vec3(1.,.6,1.)),normalize(MOON*vec3(1.,.6,1.))),0.); return c+vec3(.6,.68,.8)*(pow(m,900.)*1.1+pow(m,90.)*.1); }\n`;
const GROUND = `
 { vec2 u=vW.xz; float bg=smoothstep(.25,.75,vAir.z+(aN(u*.6)-.5)*.5),od=abs(vOff),n1=aN(u*.9)*.6+aN(u*2.7)*.4,fine=aN(u*23.)*.6+aN(u*61.)*.4,dist=length(vViewPosition),grit=dist<9.?aN(u*150.):.5,rz=u.y-240.5-sin(u.x*.05)*1.5;
   float road=smoothstep(3.6,2.7,abs(rz)+(n1-.5)*1.1),pth=(1.-smoothstep(.26,.66,od+(n1-.5)*.5+(aN(u*7.)-.5)*.16))*(1.-bg);
   vec3 t1=texture2D(map,u/2.7).rgb,t2=texture2D(map,vec2(u.y,-u.x)/3.9+.37).rgb,f=mix(t1,t2,smoothstep(.35,.65,aN(u*.45+9.))),g=mix(texture2D(tTurf,u/2.3).rgb,texture2D(tTurf,vec2(-u.y,u.x)/3.3+.2).rgb,smoothstep(.35,.65,aN(u*.6+4.)));
   vec3 f0=f;
   float w1=aN(u*.62+21.)*.7+aN(u*2.9)*.3,w2=aN(u*.41+57.)*.62+aN(u*1.7+3.)*.38,L=dot(f,vec3(.3,.6,.1)),tuft=aN(u*11.)*.45+aN(u*31.)*.55,moss=smoothstep(.46,.57,w1+(tuft-.5)*.2)*(1.-pth);
   f*=mix(vec3(.50,.41,.30),vec3(.38,.38,.26),smoothstep(.35,.7,aN(u*.5+2.)*.7+aN(u*1.9)*.3));
   f=mix(f,vec3(.084,.058,.036)*(.35+1.3*fine)*(.5+2.2*L),smoothstep(.5,.68,w2)*.75);                    // a carpet of brown needles
   float cush=smoothstep(.2,.75,tuft),star=dist<6.?mix(1.,.55+.95*smoothstep(.25,.8,aN(u*vec2(118.,97.))),smoothstep(6.,2.5,dist)):1.; f=mix(f,mix(vec3(.012,.013,.008),vec3(.037,.035,.021),cush)*(.35+1.2*fine)*star,moss*.92);
   vec3 e=vec3(.072,.053,.036)*(.25+.9*fine+.55*grit)*(.3+3.*L); e*=mix(1.,.5,smoothstep(.5,.72,aN(u*1.3+70.)));
   e=mix(e,f0*vec3(.50,.37,.27)*(.35+.85*fine),.5);                                                       // the path: dark earth with what the photograph of the floor has lying on it, trodden in
   e=mix(e,vec3(.13,.088,.05)*(.5+.8*fine),smoothstep(.62,.8,aN(u*vec2(37.,29.)+aN(u*6.)*1.5)*aN(u*5.)*2.)*.2); f=mix(f,e,pth);
   if(road>0.){ float tr=smoothstep(.75,.25,abs(abs(rz)-.85)),mid=smoothstep(.42,.1,abs(rz)+(n1-.5)*.5); vec3 v=mix(vec3(.10,.092,.082),vec3(.17,.16,.145),aN(u*37.)*.55+aN(u*83.)*.45)*(.5+.8*grit); v=mix(v,vec3(.12,.105,.085)*(.6+.5*fine),tr*.65); v=mix(v,g*vec3(.7,.8,.6),mid*.75); f=mix(f,v,road); }
   if(bg>0.){ float c=aN(u*1.1+31.)*.6+aN(u*3.3)*.4,rim=vW.y-(${f1(WPOOL)})+(aN(u*6.)-.5)*.13+(fine-.5)*.09,wet=smoothstep(.13,.0,rim); vec3 s=mix(vec3(.092,.090,.044),vec3(.112,.058,.036),smoothstep(.5,.72,c))*(.3+1.2*fine)*(.3+1.15*smoothstep(.15,.8,aN(u*13.)*.5+aN(u*34.)*.5))*(dist<6.?mix(1.,.6+.85*smoothstep(.25,.8,aN(u*vec2(118.,97.))),smoothstep(6.,2.5,dist)):1.); s=mix(s,vec3(.10,.085,.05)*(.4+fine),smoothstep(.55,.7,w2)*.7); s=mix(s,vec3(.030,.022,.014)*(.4+1.1*fine),wet); f=mix(f,s,bg); }
   float pw=aN(u*.83+91.)*.62+aN(u*2.3)*.26+aN(u*7.)*.12; f*=1.-.55*smoothstep(.60,.72,pw)*pth; gPud=smoothstep(.715,.775,pw+(fine-.5)*.03)*pth*(1.-smoothstep(.15,.42,od)); f*=1.-.5*gPud;
   float gr=max(smoothstep(4.6,3.2,abs(rz))*(1.-road),smoothstep(12.5,9.,distance(u,vec2(${f1(P.SITES.home.x)},${f1(P.SITES.home.z)}))+(n1-.5)*4.)*(1.-pth)); f=mix(f,g*vec3(.66,.68,.56),gr*.8);
   for(int k=0;k<2;k++){ vec2 q=u*(k==0?8.5:13.)+float(k)*17.3,id=floor(q); q=fract(q)-.5; float h=aH(id+3.7),an=h*40.; q-=(vec2(aH(id+1.3),aH(id+8.1))-.5)*.5; q=mat2(cos(an),-sin(an),sin(an),cos(an))*q; float lf=step(.86,h)*smoothstep(.02,-.01,length(q*vec2(1.,1.9))-.17)*(.3+.7*step(.45,aN(u*.7+40.)));
     f=mix(f,mix(vec3(.16,.105,.03),vec3(.075,.042,.02),aH(id+5.5)),lf*.85*(1.-gPud)*(1.-bg)); }                                                 // the first fallen leaves
   gMoss=max(moss*(1.-pth)*(1.-road),bg); gRoad=road; f=mix(vec3(dot(f,vec3(.3,.6,.1))),f,.72)*vec3(.9,.93,.9); diffuseColor.rgb*=f*(.55+.7*aN(u*.27+11.)); }`;
function wild(m, kind, { star = 0, birch = 0, lod = [-2, -1, 1e4, 1e5], fine = 0, moss = 0, bare = 0 } = {}) {
  m.defines = { ...m.defines, [kind]: '', ...(star ? { STAR: '' } : {}), ...(birch ? { BIRCH: '' } : {}) }; m.name = 'land ' + kind; m.customProgramCacheKey = () => 'land' + kind + star + moss + bare + birch; const C = THREE.ShaderChunk, uLod = m.userData.lod = { value: new THREE.Vector4(...lod) };
  m.onBeforeCompile = s => {
    share(s.uniforms); s.uniforms.uLod = uLod; if (kind === 'GROUND') Object.assign(s.uniforms, { tTurf: { value: T.turf_d }, tTurfN: { value: T.turf_n }, uFine: { value: fine } });
    s.vertexShader = VHEAD + s.vertexShader.replace('#include <uv_vertex>', UVS).replace('#include <begin_vertex>', '#include <begin_vertex>' + STARS + MOVE + `
 vFade=vec2(1.);
#ifdef USE_INSTANCING
 float od=distance(cameraPosition.xz,instanceMatrix[3].xz); vFade=vec2(smoothstep(uLod.x,uLod.y,od),1.-smoothstep(uLod.z,uLod.w,od));
#endif
#if defined(LEAF)||defined(WOOD)
 vTint=tint.rgb*2.;
 #if defined(BIRCH)&&defined(USE_INSTANCING)
 { vec2 bo=fract(sin(vec2(dot(instanceMatrix[3].xz,vec2(41.31,17.77)),dot(instanceMatrix[3].xz,vec2(9.17,63.41))))*4375.85); vMapUv+=bo; vNormalMapUv+=bo; }   // every birch wears its own piece of the bark
 #endif
 #ifdef STAR
 vTint=mix(vTint,vec3(1.15),smoothstep(2.5,5.,distance(cameraPosition.xz,instanceMatrix[3].xz))*(1.-aLand(instanceMatrix[3].xz).z))*hue.rgb;   // from a few metres off no black feet: they would read as marks on the ground
 #elif defined(USE_INSTANCING)
 { vec3 hz=fract(sin(vec3(dot(instanceMatrix[3].xz,vec2(12.9898,78.233)),dot(instanceMatrix[3].xz,vec2(39.346,11.135)),dot(instanceMatrix[3].xz,vec2(73.156,52.235))))*43758.5453); vTint*=(.68+.55*hz.x)*vec3(.94+.16*hz.y,1.,.9+.18*hz.z); }
 #endif
#endif
#ifdef GROUND
 vOff=off; { float gd=distance(cameraPosition.xz,position.xz); if(uFine<.5) transformed.y-=.7*smoothstep(8.8,7.6,gd); vFade=uFine<.5?vec2(1.):vec2(1.,step(gd,9.6)); }
#endif`).replace('#include <project_vertex>', '#include <project_vertex>' + WORLD);
    s.fragmentShader = `varying vec3 vW; varying vec4 vAir; varying vec2 vFade;
#if defined(LEAF)||defined(WOOD)
varying vec3 vTint;
#endif
#ifdef STAR
varying vec3 vCot; varying float vLie;
#endif
` + AIR + SKYREF + PAST + 'float aOpen=1.,aSpot=1.,aSoft=0.; vec4 gMir=vec4(0.); vec3 gRef=vec3(0.);\n' + (kind === 'GROUND' ? 'uniform sampler2D tTurf,tTurfN;varying float vOff;float gPud=0.,gMoss=0.,gRoad=0.;\n' : '') + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n { float q=aIgn(gl_FragCoord.yx+31.); if(q>=vFade.y||q<1.-vFade.x) discard; }` + (kind === 'GROUND' ? ` if(vW.x>${f1(P.CABIN.x0 - 0.06)}&&vW.x<${f1(P.CABIN.x1 + 0.06)}&&vW.z>${f1(P.CABIN.z0 - 0.06)}&&vW.z<${f1(P.CABIN.z1 + 0.06)}) discard;` : ''))
      .replace('#include <lights_lambert_pars_fragment>', kind === 'LEAF' ? C.lights_lambert_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `float back=saturate(-dot(geometryNormal,directLight.direction)),into=saturate(dot(-geometryViewDir,directLight.direction)); vec3 irradiance=(dotNL*${star ? '.3' : '.5'}+${star ? '.36' : '.24'}+back*.07+.12*pow(into,5.))*directLight.color*mix(aOpen,1.,.3);`) : '#include <lights_lambert_pars_fragment>')
      .replace('#include <map_fragment>', kind === 'GROUND' ? GROUND : kind === 'LEAF' ? `
#ifdef STAR
 if(vCot.z>.5){ vec2 q=vCot.xy; float s=step(abs(q.x-.5+.06*sin(q.y*5.)),.010)*step(q.y,.8),r=length((q-vec2(.53,.83))*vec2(1.25,1.05)); float w=smoothstep(.13,.02,r+(aN(q*vec2(43.,17.)+vW.xz*7.)-.5)*.17); diffuseColor=vec4(mix(vec3(.09,.09,.045),vec3(.085,.085,.07)*(.5+.6*aN(q*60.)),step(.02,w)),max(s,w*.7)); aSpot=2.6; } else
#endif
 { vec2 e=vMapUv*2048.; float fw=length(fwidth(e)); aSoft=smoothstep(1.,5.,fw); vec4 c=texture2D(map,vMapUv,.6+.5*aSoft); c.a*=1.+.12*log2(max(1.,fw)); if(vMapUv.y>.12) c.a*=mix(1.,smoothstep(.2,.62,aN(vMapUv*vec2(70.,64.)+vW.y*.9)*.6+aN(vMapUv*vec2(170.,150.)+vW.x)*.4)*1.25,aSoft); c.rgb=mix(vec3(dot(c.rgb,vec3(.3,.6,.1))),c.rgb,.62)*vec3(.84,.88,.92); diffuseColor*=c; }
#ifdef STAR
 if(vCot.z<.5){ diffuseColor.a*=mix(1.,smoothstep(.0,.42,vCot.y+(aN(vW.xz*60.)-.5)*.3),vLie); diffuseColor.rgb*=1.+1.1*vLie; }
#endif` : '#include <map_fragment>')
      .replace('#include <alphatest_fragment>', kind === 'LEAF' ? '{ float a=diffuseColor.a,sharp=clamp((a-.42)/max(fwidth(a),.03)+.5,0.,1.); if(mix(sharp,(a-.07)/.89,aSoft)<=aIgn(gl_FragCoord.xy)*.98+.01) discard; } diffuseColor.a=1.;' : kind === 'WOOD' ? '{ float l=length(vViewPosition),e=abs(dot(normalize(vNormal),normalize(vViewPosition))),w=.5*smoothstep(5.,26.,l); if(e<w*aIgn(gl_FragCoord.xy)) discard; }' : '')   // close by an edge is one pixel wide; far off it is dithered, and the frame history turns that into softness
      .replace('#include <color_fragment>', kind === 'LEAF' ? 'diffuseColor.rgb*=vTint;' : kind === 'WOOD' ? `diffuseColor.rgb*=vTint; { vec2 u=vMapUv; float h=vW.y-vAir.w,a=aN(u*vec2(5.,3.)+vW.xz*.7),li=smoothstep(.56,.74,a*.6+aN(u*23.)*.4)*smoothstep(7.,1.,h)*smoothstep(.15,.7,h); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.13,.10)*(.5+aN(u*61.)),li*${bare > 1 ? '0.' : '.26'}); float mo=smoothstep(.9,.1,h+(aN(u*vec2(4.,7.)+3.)-.5)*1.3); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.028,.032,.015)*(.4+1.2*aN(u*47.)),mo*${bare > 1 ? '0.' : bare ? '.18' : '.6'});
#ifdef BIRCH
 float bb=smoothstep(1.5,.1,h+(aN(vW.xz*9.+vec2(0.,vW.y*2.))*.7+aN(vec2(vW.x*31.+vW.z*27.,vW.y*7.))*.5-.6)*1.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.040,.034)*(.3+1.3*aN(vec2(vW.x*47.+vW.z*39.,vW.y*13.))),bb*.88);
#endif
 }` : '')
      .replace('#include <normal_fragment_begin>', C.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', kind === 'LEAF' ? '1.0' : 'gl_FrontFacing ? 1.0 : - 1.0'))
      .replace('#include <normal_fragment_maps>', kind === 'LEAF' ? 'vec3 mapN=texture2D(normalMap,vNormalMapUv,.6).xyz; aOpen=mapN.b; mapN.xy=(mapN.xy*2.-1.)*.9; mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy))); normal=normalize(tbn*mapN);\n#ifdef STAR\n aOpen=vCot.z>.5?1.:mix(aOpen,.72,smoothstep(2.5,5.,length(vViewPosition))*(1.-vAir.z));\n#endif' : kind === 'GROUND' ? `
 { vec2 u=vW.xz; vec3 mapN=mix(texture2D(normalMap,u/2.7).xyz,texture2D(tTurfN,u/2.3).xyz,max(gMoss*.5,gRoad*.3))*2.-1.; mapN.xy*=1.25; float l=length(vViewPosition); if(l<11.){ float k=mix(gMoss>.4?26.:46.,70.,gRoad),e=.35; vec2 q=u*k; float b=aN(q)+.5*aN(q*2.3); mapN.xy+=(b-vec2(aN(q+vec2(e,0.))+.5*aN((q+vec2(e,0.))*2.3),aN(q+vec2(0.,e))+.5*aN((q+vec2(0.,e))*2.3)))*vec2(1.7,-1.7)*mix(.75,1.25,gMoss)*smoothstep(11.,5.,l); } mapN.xy*=1.-gPud; normal=normalize(tbn*mapN); }` : '#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_begin>', (kind === 'PLAIN' ? `{ vec3 wn=inverseTransformDirection(normal,viewMatrix); float q=smoothstep(${f1(moss)},${f1(moss + 0.35)},wn.y+(aN(vW.xz*3.)+aN(vW.xz*11.)*.5-.75)*.7); diffuseColor.rgb*=.45+.55*aN(vW.xz*70.+vW.y*53.)+.55*aN(vW.xz*19.-vW.y*23.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.032,.035,.017)*(.4+1.1*aN(vW.xz*37.+vW.y*31.)),q*.9); material.diffuseColor=diffuseColor.rgb; }\n` : '') + lights(kind === 'WOOD' ? '.2' : '1.', kind === 'WOOD'))
      .replace('#include <opaque_fragment>', FINISH(false).replace('/*MORE*/', kind === 'WATER' || kind === 'GROUND' ? `{ float pu=${kind === 'WATER' ? '1.' : 'gPud'}; if(pu>.01){ vec3 d=normalize(vW-cameraPosition); vec2 p=vW.xz; float a=.02+.03*uSet.y; vec2 w=vec2(aN(p*3.1+uTime*.25)-.5,aN(p*vec2(3.7,2.9)-uTime*.21+5.)-.5)+.5*vec2(aN(p*9.+uTime*.5)-.5,aN(p*8.7-uTime*.45)-.5); vec3 n=normalize(vec3(w.x*a,1.,w.y*a)),r=reflect(d,n); r.y=abs(r.y); float fr=.07+.93*pow(1.-max(dot(-d,n),0.),3.5); vec3 wl=${kind === 'WATER' ? 'lit*.5' : 'lit*.8'}${kind === 'WATER' ? '+lit*7.*smoothstep(.60,.78,aN(p*17.)*.45+aN(p*63.)*.3+aN(p*2.1+4.)*.35)' : ''}+aMirror(r)*fr*mix(.25,1.,vAir.x)${kind === 'WATER' ? '*4.' : ''};
 #if NUM_SPOT_LIGHTS > 0
  { vec3 lp=spotLights[0].position+vViewPosition,ln=normalize(lp),vn=normalize((viewMatrix*vec4(n,0.)).xyz),hh=normalize(ln+normalize(vViewPosition)); wl+=spotLights[0].color*pow(max(dot(vn,hh),0.),900.)*.35/(1.+.3*dot(lp,lp))*step(spotLights[0].coneCos,dot(ln,spotLights[0].direction)); }
 #endif
  lit=mix(lit,wl,pu); gMir=vec4((viewMatrix*vec4(n,0.)).xyz,fr*pu); gRef=aMirror(r)*fr*mix(.25,1.,vAir.x)*pu; } }` : ''))
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + (kind === 'LEAF' ? '' : NRM) + (kind === 'WATER' || kind === 'GROUND' ? `if(gMir.w>.02){ vec3 n=gMir.xyz/(abs(gMir.x)+abs(gMir.y)+abs(gMir.z)); vec2 e=n.z>=0.?n.xy:(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); gNrm=vec4(e*.5+.5,.06,gMir.w); gInd=vec4(gRef,dot(gRef,vec3(.2126,.7152,.0722))); }\n` : ''));
  };
  return m;
}
const lam = (d, n, kind, o = {}, w) => wild(new THREE.MeshLambertMaterial({ map: d, normalMap: n, ...o }), kind, w);
// What only throws a shadow. Drawn by the lamps' own cameras and skipped in the picture itself: three asks castShadow only on its way through a shadow map, and that is what opens the material.
let asked = 0; const shadowOnly = o => { const m = new THREE.MeshBasicMaterial(o); Object.defineProperty(m, 'visible', { get: () => (asked > 0 ? asked-- : 0) > 0, set() {} }); return m; };
const asks = o => Object.defineProperty(o, 'castShadow', { get: () => { asked = 2; return true; }, set() {} });
const cardDepth = star => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.defines = { LEAF: '', ...(star ? { STAR: '' } : {}) }; m.customProgramCacheKey = () => 'landcard' + star; m.onBeforeCompile = s => { share(s.uniforms); s.vertexShader = 'uniform float uTime; uniform vec4 uRus[4],uSet;\n' + VAIR + 'attribute vec4 tint;\n#ifdef STAR\nattribute vec4 rect,hue; varying vec3 vCot; varying float vLie;\n#endif\n' + s.vertexShader.replace('#include <uv_vertex>', UVS).replace('#include <begin_vertex>', '#include <begin_vertex>' + STARS + MOVE); }; return m; };

// ---------- what stands where ----------
const SHAPES = [], shape = (name, make, o, more = {}) => { const s = { name, make, o, i: SHAPES.length, seed: 7000 + SHAPES.length * 131, far: 62, bark: make === 'pine' || make === 'birch' ? make : 'spruce', gap: 2.2, r: o.r || 0, h: o.h || 0, ...more }; SHAPES.push(s); return s; }, OF = {}, group = (k, l) => (OF[k] = l);
group('old', [[23, 0.25, 6, 9, 2.4], [20, 0.21, 7, 10, 2.1], [18, 0.17, 5, 8, 2.3], [24, 0.28, 8, 11, 2.6], [15, 0.14, 4, 7, 2]].map(([h, r, skirt, bare, wide], i) => shape('old' + i, 'spruce', { h, r, skirt, bare, wide, dry: 1, gaps: 0.12 + i * 0.05, lean: 0.01 + i * 0.008 }, { gap: 3 })));
group('edge', [[22, 0.24, 5, 9], [17, 0.17, 6, 8], [19, 0.2, 4.4, 8]].map(([h, r, skirt, bare], i) => shape('edge' + i, 'spruce', { h, r, skirt, bare, wide: 2.2, dry: 0.75, gaps: 0.2, low: 2.7, lean: 0.015 }, { gap: 1.3 })));   // beside the path: sticks at head height are broken off
group('green', [[15, 0.17, 1.2, 3.4, 2.6], [12, 0.13, 0.8, 2.6, 2.2]].map(([h, r, skirt, bare, wide], i) => shape('green' + i, 'spruce', { h, r, skirt, bare, wide, gaps: 0.22 }, { gap: 3.6 })));
group('dead', [shape('dead0', 'spruce', { h: 13, r: 0.12, skirt: 99, bare: 99, dry: 1, wide: 1.8, gaps: 0.25, lean: 0.03 }, { gap: 2.6 }), shape('torn', 'spruce', { h: 15, r: 0.22, top: 0.46, skirt: 3.4, bare: 5, dry: 1, wide: 2.1, gaps: 0.25 }, { gap: 3 })]);
group('young', [[1.3, 0.5], [2.1, 0.8], [3.2, 1], [4.7, 1.3], [6.8, 1.75]].map(([h, wide], i) => shape('young' + i, 'spruce', { h, r: 0.02 + h * 0.012, skirt: 0.12, bare: 0.3 + i * 0.35, wide, gaps: 0.12 + i * 0.06, lean: 0.02 }, { gap: 0.7 + wide, far: i < 2 ? 34 : 62, low: 0 })));
group('juniper', [[1.75, 0.3], [2.3, 0.36]].map(([h, wide], i) => shape('juniper' + i, 'spruce', { h, r: 0.04, skirt: 0, bare: 0.1, wide, gaps: 0.05, lean: 0.03 }, { gap: 1.4, far: 40 })));                 // about as tall as somebody
group('pine', [[21, 0.24, 0.07], [18, 0.19, 0.12], [23, 0.29, 0.05], [15, 0.15, 0.16]].map(([h, r, crook], i) => shape('pine' + i, 'pine', { h, r, crook, lean: 0.02 }, { gap: 1.25 })));
group('birch', [[17, 0.13], [14, 0.095], [18, 0.16], [11, 0.06], [9, 0.045]].map(([h, r], i) => shape('birch' + i, 'birch', { h, r, lean: 0.03 + i * 0.02 }, { gap: i > 2 ? 1.6 : 1.3 })));
group('snag', [shape('snag0', 'snag', { h: 4.6, r: 0.18, lean: 0.08, fresh: 1 }, { gap: 2 }), shape('snag1', 'snag', { h: 1.8, r: 0.16, lean: 0.03 }, { gap: 1.3, far: 34 }), shape('snag2', 'snag', { h: 9, r: 0.17, lean: 0.05, long: 1.9 }, { gap: 2.4 })]);
group('kelo', [shape('kelo0', 'snag', { h: 7.5, r: 0.13, lean: 0.06, arms: 26, long: 2, wob: 0.14 }, { gap: 2 }), shape('kelo1', 'snag', { h: 5.2, r: 0.09, lean: 0.12, arms: 20, long: 1.6, wob: 0.2 }, { gap: 1.8 })]);   // dead grey pines of the bog
group('dwarf', [shape('dwarf0', 'snag', { h: 3.6, r: 0.05, lean: 0.12, arms: 24, long: 1.1, wob: 0.2, thin: 0.008 }, { gap: 1.8 }), shape('dwarf1', 'snag', { h: 2.3, r: 0.036, lean: 0.16, arms: 26, long: 0.9, wob: 0.25, thin: 0.006 }, { gap: 1.6, far: 44 })]);   // small pines the bog has starved: dead, grey, crooked
group('bush', [shape('bush0', 'bush', { h: 2.6, r: 0.14, n: 9 }, { gap: 1.7, far: 26 }), shape('bush1', 'bush', { h: 1.6, r: 0.1, n: 7 }, { gap: 1.2, far: 22 })]);
const prop = (name, make, o, more) => shape(name, make, o, { prop: 1, far: 16, gap: 0.6, ...more });
group('fern', [[8, 0.62, 0.7], [6, 0.48, 0.55], [10, 0.74, 0.6]].map(([n, L, k], i) => prop('fern' + i, 'fern', { n, L, k }, { cast: 9 })));
group('stick', [[2.3, 0.017], [1.4, 0.011], [0.7, 0.007]].map(([L, r], i) => prop('stick' + i, (W, F) => twig(W, V(-L / 2, 0.03 + r, 0), 0, L, 0.05, r, [0.7, 0.65, 0.58], 2, 5), {}, { cast: i < 2 ? 8 : 0 })));
group('brash', [0, 1, 2].map(i => prop('brash' + i, W => { for (let k = 0; k < 5; k++) { const g = rr(0.4, 0.7); twig(W, V(rr(-0.4, 0.4), rr(0.015, 0.05), rr(-0.4, 0.4)), rnd() * 6.28, rr(0.45, 1.3), rr(-0.02, 0.2), rr(0.004, 0.008), [g, g * 0.93, g * 0.86], 2, 3); } }, {}, { cast: 5, gap: 1.4 })));      // thin dead branches lying about
group('shed', [0, 1].map(i => prop('shed' + i, (W, F) => { limb(F, V(-0.6, 0.1, 0), 0, 1.3 + i * 0.5, -0.02, 0.05, 0, [0.5, 0.5, 0.42], 0.8, 0.12); twig(W, V(-0.7, 0.09, 0), 0, 1.2 + i * 0.4, -0.02, 0.013, [0.45, 0.4, 0.35], 0, 4); }, {}, { gap: 0.9, cast: 7 })));
group('stone', [0.05, 0.11, 0.2, 0.3].map((r, i) => prop('stone' + i, 'stone', { r }, { plain: 'rock', far: i ? 26 : 12, cast: i ? 10 : 0, gap: 0 })));
group('fallen', [shape('fallen0', 'fallen', { L: 9, r: 0.15 }, { gap: 5.4, far: 40, top: 0.26 }), shape('fallen1', 'fallen', { L: 11, r: 0.19, plate: 1.15 }, { gap: 6.6, far: 46, top: 0.33 }), shape('fallen2', 'fallen', { L: 5, r: 0.11 }, { gap: 3.4, far: 30, top: 0.2 })]);
group('rock', [0, 1, 2, 3].map(i => prop('rock' + i, null, {}, { scan: ['rocks', i], far: 44, cast: 20 }))); group('stump', [prop('stump', null, {}, { scan: ['stump', 0], far: 30, cast: 12 })]); group('log', [prop('log', null, {}, { scan: ['log', 0], far: 30, cast: 14 })]);

const N = { n: 0, cap: 16384 }, grow = () => Object.assign(N, { x: new Float32Array(N.cap), z: new Float32Array(N.cap), s: new Uint8Array(N.cap), m: new Float32Array(N.cap * 16) }), SOLID = [], WALLS = [], places = new Map(), TREES = [];
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M4 = new THREE.Matrix4(), UP = V(0, 1, 0), nrm = V(), vs = V(), vp = V();
const roomFor = (x, z, r) => { const i = Math.floor(x / 4), j = Math.floor(z / 4); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const l = places.get(a * 4096 + b); if (l) for (const t of l) if (Math.hypot(t[0] - x, t[1] - z) < r + t[2]) return false; } return true; };
const take = (x, z, r) => { const k = Math.floor(x / 4) * 4096 + Math.floor(z / 4), l = places.get(k); l ? l.push([x, z, r]) : places.set(k, [[x, z, r]]); };
// The lit window of the cabin is seen from the trail at s 206-215: whole trunks may cross that line, nothing bushy and nothing low. The steps at its door stay clear.
const SEE = [], WIN = [8.2, 1.15, 7.5], look = () => { for (let s = 206; s <= 215; s += 0.5) { const p = P.at(s); SEE.push([p.x, hgt(p.x, p.z) + 1.42, p.z]); } };
let BARE = [];   // the hatches (places.js marks them in P.CLEAR)
const step = (x, z, r) => BARE.some(c => Math.hypot(x - c[0], z - c[1]) < c.bare + r) || box(x, z, 4.9, 6.5, 7.4, 8.8) < r;
function inSight(x, z, r, top) { if (z < 8 || z > 57 || x < -2 || x > 11) return false; for (const p of SEE) { const dx = p[0] - WIN[0], dz = p[2] - WIN[2], t = clamp(((x - WIN[0]) * dx + (z - WIN[2]) * dz) / (dx * dx + dz * dz)); if (t < 0.97 && Math.hypot(x - WIN[0] - dx * t, z - WIN[2] - dz * t) < r + 0.3 && top > lerp(WIN[1], p[1], t) - 0.2) return true; } return false; }
const WHOLE = /^(old|edge|pine|birch|snag)/, spread = s => s.size ? [Math.max(s.size[0], s.size[2]) / 2, s.size[1]] : s.make === 'fern' ? [s.o.L, 0.55] : s.make === 'fallen' ? [s.o.L / 2, s.o.plate ? 1.3 : 0.5] : s.make === 'bush' ? [1, s.h] : s.name.startsWith('brash') ? [0.9, 0.25] : s.name.startsWith('shed') ? [0.8, 0.5] : s.h ? [s.o.wide || 0.8, s.h] : [0.3, 0.15];
const clears = (s, x, z, y, k) => { if (WHOLE.test(s.name)) return !step(x, z, 0.4); const [w, h] = spread(s); return !step(x, z, w * k) && !inSight(x, z, w * k, y + h * k); };
// lay: follow the slope of the ground (things that lie), else stand upright with a little lean
function put(s, x, z, { ry = rnd() * 6.2832, k = 1, ky = k, lean = 0, dy = 0, lay = 0, y } = {}) {
  if (N.n >= N.cap) return; const i = N.n++; y ??= hgt(x, z); Q.setFromAxisAngle(UP, ry); if (lay) { const e = lay; nrm.set(hgt(x - e, z) - hgt(x + e, z), 2 * e, hgt(x, z - e) - hgt(x, z + e)).normalize(); Q.premultiply(Q2.setFromUnitVectors(UP, nrm)); } else if (lean) { const a = rnd() * 6.28; Q.premultiply(Q2.setFromAxisAngle(nrm.set(Math.cos(a), 0, Math.sin(a)), lean)); }
  M4.compose(vp.set(x, y + dy, z), Q, vs.set(k, ky, k)).toArray(N.m, i * 16); if (!clears(s, x, z, y + dy, k)) { N.n--; return; } N.x[i] = x; N.z[i] = z; N.s[i] = s.i; return i;
}
function tree(kind, x, z, opt = {}, no) { const s = typeof kind === 'string' ? pick(OF[kind]) : kind, k = rr(0.84, 1.2), q = rnd(); const i = put(s, x, z, { k, ky: k * rr(0.92, 1.12), lean: q < 0.08 ? rr(0.06, 0.17) : rr(0, 0.03), ...opt }); if (no && i !== undefined) { N.n--; take(x, z, Math.max(0.12, s.r * k)); return; } take(x, z, Math.max(0.12, s.r * k)); if (i === undefined) return; if (s.r * k > 0.035 && s.h > 1.5) SOLID.push([x, z, Math.max(0.07, s.r * k)]); if (s.h > 3) TREES.push({ x, z, r: s.r * k, kind: s.name }); }
// something that lies along the ground from a to b and cannot be walked through
const lies = (x, z, ry, L, r) => { const c = Math.cos(ry), s = -Math.sin(ry); for (let i = -8; i <= 8; i++) if (seek(x + c * L * i / 16, z + s * L * i / 16) < r + 1.2) return false; return true; };
const barrier = (x, z, ry, L, top, r) => { const n = Math.ceil(L / 0.45), c = Math.cos(ry), s = -Math.sin(ry); for (let i = 0; i <= n; i++) { const u = (i / n - 0.5) * L, a = x + c * u, b = z + s * u; WALLS.push([a - r, a + r, -9, hgt(a, b) + top, b - r, b + r, 'log']); } };
// the trail bends: how near it a box comes is measured all round, not from the place along it that the thing was put beside
const offPath = (x, z, a, b, min = 1.2) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (seek(x + a * i / 2, z + b * j / 2) < min) return false; return true; };
const boulder = (x, z, k, ry, dy = 0, out) => {
  const s = pick(OF.rock), g = s.size, ky = k * rr(0.9, 1.25), c = Math.abs(Math.cos(ry)), n = Math.abs(Math.sin(ry)), a = (g[0] * c + g[2] * n) * k * 0.74, b = (g[0] * n + g[2] * c) * k * 0.74; if (out) for (let i = 0; i < 40 && !offPath(x, z, a, b); i++) { x += out.x * 0.12; z += out.z * 0.12; }
  take(x, z, 1.25 * k); if (!offPath(x, z, a, b)) return; const y = hgt(x, z) + dy; if (put(s, x, z, { k, ry, dy, ky }) === undefined) return; if (g[1] * k + dy > 0.32) WALLS.push([x - a, x + a, y - 1, y + g[1] * k * 0.92, z - b, z + b, 'rock']); };

function* plantAll() {
  seed = 4711; N.n = 0; SOLID.length = WALLS.length = TREES.length = 0; places.clear(); BARE = P.CLEAR.filter(c => c.bare); if (!SEE.length) look(); const S = P.S, near = P.at(S.stones);
  // the boulders at 392: something to be behind
  for (const [s, o, k, r, d] of [[389, 3, 1.15, 0.4, -0.3], [392, -2.9, 1.3, 2.1, -0.35], [394.5, 3.6, 1.45, 1.2, -0.4], [396.5, -3.7, 1.05, 0.2, -0.25], [391.5, 6.6, 1.2, 2.8, -0.4], [386.5, -4.6, 0.85, 1.7, -0.25], [398, 2.6, 0.62, 0.8, -0.15], [390.5, -6.6, 1.5, 0.9, -0.5]]) { const q = P.beside(s, o), m = P.at(s), l = Math.hypot(q.x - m.x, q.z - m.z); boulder(q.x, q.z, k, r, d, { x: (q.x - m.x) / l, z: (q.z - m.z) / l }); }
  const STEP = 2.15, lit = (x, z) => { const t = clamp((z - 7.4) / 49.5); return z > 6 && z < 58 && Math.abs(x - lerp(6.4, 0, t)) < 1.7; };    // the cabin's window can be seen from far down the path
  for (let z = -304; z < 296; z += STEP) { for (let x = -158; x < 130; x += STEP) {
    const px = x + rr(-1.05, 1.05), pz = z + rr(-1.05, 1.05), dd = seek(px, pz), q = { d: dd, s: qs }; if (dd > 58) continue; const b = bog(px, pz), u = rnd(), v = rnd(), grove = vn(px * 0.09 + 5, pz * 0.09), c = vn(px * 0.035 + 40, pz * 0.035 + 9);
    if (b > 0.25) { if (u < (b > 0.8 ? 0.05 : 0.2) && q.d > 1.9 && P.free(px, pz, 0.2) && roomFor(px, pz, 1.1)) tree(v < 0.38 ? 'kelo' : v < 0.93 ? 'dwarf' : 'birch', px, pz); continue; }
    if (u > (q.d < 13 ? 0.82 : q.d < 30 ? 0.62 : 0.34) * (0.45 + 0.95 * grove) || lit(px, pz)) continue;
    const wet = bog(px, pz) > 0 || q.s > S.bog0 - 14 && q.s < S.bog1 + 14 && q.d < 40, rd = Math.abs(pz - 240.5) < 9, f = rnd(); let kind;
    if (wet) kind = f < 0.38 ? 'pine' : f < 0.56 ? 'birch' : f < 0.7 ? 'kelo' : f < 0.9 ? 'young' : 'dwarf';
    else if (rd) kind = f < 0.34 ? 'birch' : f < 0.55 ? 'young' : f < 0.75 ? 'pine' : f < 0.9 ? 'bush' : 'green';
    else if (c > 0.66) kind = f < 0.5 ? 'pine' : f < 0.6 ? 'birch' : f < 0.67 ? 'juniper' : f < 0.86 ? 'young' : f < 0.93 ? 'dead' : 'old';                       // drier: pines
    else if (c < 0.3) kind = f < 0.4 ? 'birch' : f < 0.68 ? 'old' : f < 0.88 ? 'young' : f < 0.94 ? 'bush' : 'snag';                                                  // damper: birches among the spruce
    else kind = f < 0.55 ? 'old' : f < 0.6 ? 'green' : f < 0.7 ? 'dead' : f < 0.88 ? 'young' : f < 0.93 ? 'birch' : f < 0.96 ? 'snag' : 'pine';                        // old spruce, dark
    let s = pick(OF[kind]); if (q.d < s.gap) { s = q.d < 1.75 || rnd() < 0.7 ? pick(rnd() < 0.62 ? OF.edge : rnd() < 0.6 ? OF.pine : OF.birch) : OF.young[Math.floor(rnd() * 2)]; if (q.d < s.gap) continue; }
    if (q.d > 26 && s.far < 50) s = pick(OF.old); if (!P.free(px, pz, s.r) || !roomFor(px, pz, rnd() < 0.2 ? 0.35 : s.h < 4 ? 0.6 : rr(0.8, 1.5))) continue; tree(s, px, pz, {}, /^(young|juniper|bush|green|dwarf)/.test(s.name) && q.d < 2.5 + (s.o.wide || 0.5) * 0.5);      // nothing bushy within reach of the path: the wood stays the same, these are left out
    if (s.make === 'birch' && rnd() < 0.4) for (let k = 0; k < 2; k++) { const a = rnd() * 6.28, bx = px + Math.cos(a) * 0.35, bz = pz + Math.sin(a) * 0.35; if (P.free(bx, bz, 0.1) && seek(bx, bz) > 1.5) tree('birch', bx, bz, { k: rr(0.6, 0.95), lean: rr(0.05, 0.16) }); }        // birches stand in clumps
  } if ((z / STEP & 3) === 0) yield; }
  // what lies and grows between them
  const strew = (n, lo, hi, room, f, pw = 1.4) => { for (let i = 0; i < n; i++) { const s = rr(-6, P.LENGTH + 6), o = (lo + (hi - lo) * rnd() ** pw) * (rnd() < 0.5 ? -1 : 1), q = P.beside(s, o), x = q.x + rr(-0.6, 0.6), z = q.z + rr(-0.6, 0.6), t = { d: seek(x, z), s: qs }; if (t.d < lo * 0.9 || P.road(x, z) > 0 || box(x, z, P.CABIN.x0, P.CABIN.x1, P.CABIN.z0, P.CABIN.z1) < 0.8 || (room && !roomFor(x, z, room))) continue; f(x, z, t, bog(x, z)); } };
  const bare = (x, z, r) => P.free(x, z, r) || false;
  strew(30, 5.4, 22, 0.9, (x, z, t, b) => { if (b > 0.1 || !bare(x, z, 1)) return; const s = pick(OF.fallen), ry = rnd() * 6.28; if (t.d < s.gap && Math.abs(Math.sin(Math.atan2(P.at(t.s).dz, P.at(t.s).dx) + ry)) > (t.d - 1.4) / (s.o.L / 2)) return; for (const e of [-0.42, -0.2, 0.2, 0.42]) if (!roomFor(x + Math.cos(ry) * s.o.L * e, z - Math.sin(ry) * s.o.L * e, 0.25)) return; if (lies(x, z, ry, s.o.L * 0.95, s.o.r) && put(s, x, z, { ry, lay: 2 }) !== undefined) barrier(x, z, ry, s.o.L * 0.95, s.top, s.o.r); for (const e of [-0.4, 0, 0.4]) take(x + Math.cos(ry) * s.o.L * e, z - Math.sin(ry) * s.o.L * e, 0.9); }); yield;
  strew(26, 2.6, 14, 0.8, (x, z, t, b) => { if (b > 0.1 || !bare(x, z, 0.8)) return; const s = OF.log[0], ry = rnd() * 6.28, k = rr(0.7, 1.05); if (lies(x, z, ry, 3.6 * k, 0.24 * k) && put(s, x, z, { ry, k, lay: 1, dy: -0.06 }) !== undefined) barrier(x, z, ry, 3.6 * k, 0.45 * k, 0.24 * k); take(x, z, 1.4 * k); });
  strew(70, 1.7, 16, 0.5, (x, z, t, b) => { if (b > 0.1 || !bare(x, z, 0.4)) return; const k = rr(0.5, 1); const i = put(OF.stump[0], x, z, { k, dy: -0.14 * k }); take(x, z, 0.5 * k); if (i !== undefined && k > 0.6 && !offPath(x, z, 0.3 * k, 0.3 * k)) N.n--; else if (i !== undefined && k > 0.6) WALLS.push([x - 0.3 * k, x + 0.3 * k, -9, hgt(x, z) + 0.36 * k, z - 0.3 * k, z + 0.3 * k, 'stump']); });
  strew(230, 1.9, 20, 0.5, (x, z, t, b) => { if (b > 0.3) return; const k = t.d < 3 ? rr(0.16, 0.42) : rr(0.2, 1) ** 1.6 * 1.3 + 0.1; if (t.d < 1.2 + k * 1.5 || !bare(x, z, k)) return; boulder(x, z, k, rnd() * 6.28, -0.3 * k); }); yield;
  strew(1500, 2.5, 13, 0.18, (x, z, t, b) => { if (b > 0.2 || t.d < 2.5 || vn(x * 0.13 + 70, z * 0.13) < 0.42 || !bare(x, z, -0.7)) return; put(pick(OF.fern), x, z, { k: rr(0.7, 1.25), lay: 0.4 }); }, 1.2); yield;
  strew(1100, 0.55, 13, 0.1, (x, z, t, b) => { if (b > 0.5 || t.d < 0.9 && rnd() < 0.6) return; const s = t.d < 1.1 ? OF.stick[2] : pick(OF.stick); put(s, x, z, { k: rr(0.7, 1.2), lay: 0.5 }); }); yield;
  strew(420, 2.5, 13, 0.2, (x, z, t, b) => { if (b > 0.3 || t.d < 2.5 || !bare(x, z, 0)) return; put(pick(OF.brash), x, z, { k: rr(0.6, 1.1), lay: 0.5 }); });
  strew(200, 1.4, 9, 0.15, (x, z, t, b) => { if (b > 0.2) return; put(pick(OF.shed), x, z, { k: rr(0.5, 1), lay: 0.5, dy: -0.03 }); }); yield;
  strew(520, 0.25, 4, 0, (x, z, t, b) => { if (b > 0.2) return; const s = t.d < 0.55 ? OF.stone[0] : OF.stone[Math.floor(rnd() ** 1.5 * 4)]; put(s, x, z, { k: rr(0.7, 1.3), dy: -s.o.r * rr(0.05, 0.4) }); }, 1);
  for (let i = 0; i < 260; i++) { const x = rr(-150, -40), z = 240.5 + Math.sin(x * 0.05) * 1.5 + rr(-3.6, 3.6); put(OF.stone[rnd() < 0.85 ? 0 : 1], x, z, { k: rr(0.5, 1.2), dy: -0.01 }); } yield;
}

// ---------- roots ----------
const KEY = (i, j) => (i + 512) * 1024 + j + 512;
// They belong to the ground, not to the tree: each follows the soil where it lies, most of it under, so they are laid once, in pieces of 16 m. None shows more than a finger's width.
function* rootsAll(land, mat) {
  const G = new Map(), of = (x, z) => { const k = KEY(Math.floor(x / 16), Math.floor(z / 16)); let g = G.get(k); if (!g) G.set(k, g = new Geo()); return g; }, soil = (x, z) => { const y = hgt(x, z); return y + relief(x, z, qd, bogQ(x, z)); }; seed = 8123;
  // from x, z along a: r at its start, up = how much of its radius stands out of the soil there and at the end
  const run = (x, z, a, L, r, up0, up1, wob, forks, g) => { const n = Math.max(4, Math.ceil(L / 0.11)), p = [], ph = rr(0, 50), f = rr(1.6, 3.4), W = of(x, z), pts = []; let b = a; for (let j = 0; j <= n; j++) { const t = j / n, q = r * lerp(1, 0.3, t), dive = (vn(ph + t * L * f, 3) - 0.5) * 2.6; p.push(V(x, soil(x, z) + q * (lerp(up0, up1, t) - 1 + dive * (j ? 1 : 0.2)), z)); pts.push([x, z, b, t]); b += (vn(ph + 9 + t * L * 3.1, 7) - 0.5) * wob + rr(-0.12, 0.12); x += Math.cos(b) * L / n; z += Math.sin(b) * L / n; }
    const c = [g, g * 0.9, g * 0.8]; tube(W, p, t => r * lerp(1, 0.3, t) * (1 + 0.22 * Math.sin(t * L * 19 + ph) + 0.1 * Math.sin(t * L * 47)), 6, { col: c, vs: 0.6, us: 1 }); while (forks-- > 0) { const [u, v, d, t] = pts[1 + Math.floor(rnd() * (n - 2))]; run(u, v, d + (rnd() < 0.5 ? -1 : 1) * rr(0.4, 1), L * rr(0.25, 0.5), r * lerp(1, 0.3, t) * rr(0.4, 0.7), 0.5, -0.6, wob, 0, g); } };
  let c = 0; for (const t of TREES) { if (t.r < 0.075 || /^(kelo|dwarf|young)/.test(t.kind) || seek(t.x, t.z) > 5.5) continue; const n = 3 + Math.floor(rnd() * 3), a0 = rnd() * 6.28; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.28 + rr(-0.5, 0.5), r = Math.min(0.045, t.r * rr(0.13, 0.24)); run(t.x + Math.cos(a) * t.r * 0.85, t.z + Math.sin(a) * t.r * 0.85, a, rr(0.4, 1.3), r, 0.9, -0.9, 0.7, rnd() < 0.5 ? 1 : 0, rr(0.6, 0.85)); } if (++c % 30 === 0) yield; }
  for (let s = 6; s < P.LENGTH - 6; s += rr(0.5, 3.4) * (vn(s * 0.11, 3) < 0.45 ? 2.4 : 0.8)) { const o = rnd() < 0.5 ? -1 : 1, q = P.beside(s, o * rr(0.5, 1)); if (bog(q.x, q.z) > 0.2 || P.road(q.x, q.z) > 0 || Math.abs(s - P.S.cabin) < 6 || step(q.x, q.z, 1)) continue; const a = Math.atan2(q.dz, q.dx) - o * PI / 2; let k = Math.cos(a) * (P.at(s).x - q.x) + Math.sin(a) * (P.at(s).z - q.z) < 0 ? PI : 0; run(q.x, q.z, a + k + rr(-0.6, 0.6), rr(0.8, 1.9), rr(0.008, 0.021), 0.4, 0, 0.3, 1 + Math.floor(rnd() * 3), rr(0.6, 0.85)); }
  const out = []; for (const g of G.values()) { const b = g.build(); b.boundingSphere = null; b.computeBoundingSphere(); const m = new THREE.Mesh(b, mat); m.name = 'roots'; m.receiveShadow = true; m.renderOrder = 5; m.matrixAutoUpdate = false; land.add(m); out.push(m); } return out;
}

// ---------- the ones near enough to draw ----------
const CS = 8;
class Crowd {
  constructor(land, mat, T) {
    this.cells = new Map(); for (let i = 0; i < N.n; i++) { const k = KEY(Math.floor(N.x[i] / CS), Math.floor(N.z[i] / CS)); const l = this.cells.get(k); l ? l.push(i) : this.cells.set(k, [i]); }
    this.near = new Int32Array(4096); this.dist = new Float32Array(4096); this.n = 0; this.gx = this.gz = 1e9; this.sets = []; this.casts = []; this.of = SHAPES.map(s => s.parts.map((parts, l) => { const [a, b] = s.range[l], set = { s, a, b, n: 0, was: -1, cap: Math.min(parts.length ? s.cap[l] : 0, 400) }; set.at = new THREE.InstancedBufferAttribute(new Float32Array(set.cap * 16), 16); set.at.setUsage(THREE.DynamicDrawUsage); set.mesh = parts.map(([g, m]) => { const q = new THREE.InstancedMesh(g, m, 1); q.instanceMatrix = set.at; q.count = 0; q.frustumCulled = false; q.receiveShadow = true; q.renderOrder = m.name === 'land LEAF' ? 7 : 5; q.name = s.name + l; q.matrixAutoUpdate = false; land.add(q); return q; }); this.sets.push(set); return set; }));
    for (const s of SHAPES) { if (!s.shade?.length) { s.set = null; continue; } const c = { s, n: 0, torch: 0, max: s.cast || 24, cap: 90 }; c.at = new THREE.InstancedBufferAttribute(new Float32Array(c.cap * 16), 16); c.at.setUsage(THREE.DynamicDrawUsage); c.back = new Int32Array(c.cap); c.nb = 0; c.mesh = s.shade.map(([g, m, depth]) => { const q = new THREE.InstancedMesh(g, m, 1); q.instanceMatrix = c.at; q.count = 0; q.frustumCulled = false; asks(q); if (depth) q.customDepthMaterial = depth; q.matrixAutoUpdate = false; q.name = 'shade ' + s.name; q.onBeforeShadow = (r, o, cam, light) => { q.count = light === this.lamp ? c.torch : c.n; }; land.add(q); return q; }); s.set = c; this.casts.push(c); }
    this.eye = V(1e9); this.dir = V(); this.count = { inst: 0, tris: 0 };
  }
  gather(x, z) { // everything within reach, nearest first (sorted into rings: near trees hide the far ones)
    this.gx = x; this.gz = z; const R = 66, ring = this.ring ||= Array.from({ length: 34 }, () => []); for (const r of ring) r.length = 0; for (let i = Math.floor((x - R) / CS); i <= Math.floor((x + R) / CS); i++) for (let j = Math.floor((z - R) / CS); j <= Math.floor((z + R) / CS); j++) { const l = this.cells.get(KEY(i, j)); if (l) for (const k of l) { const d = Math.hypot(N.x[k] - x, N.z[k] - z); if (d < SHAPES[N.s[k]].far + 5) ring[Math.min(33, d >> 1)].push(k); } }
    let n = 0; for (const r of ring) for (const k of r) if (n < 4096) this.near[n++] = k; this.n = n;
  }
  fill(cam, force) {
    const e = vp.setFromMatrixPosition(cam.matrixWorld), d = cam.getWorldDirection(vs); if (!force && this.cam === cam && Math.hypot(e.x - this.eye.x, e.z - this.eye.z) < 0.4 && d.dot(this.dir) > 0.988) return false;
    this.cam = cam; this.eye.copy(e); this.dir.copy(d); if (Math.hypot(e.x - this.gx, e.z - this.gz) > 3.5) this.gather(e.x, e.z);
    const h = Math.hypot(d.x, d.z) || 1e-3, fx = d.x / h, fz = d.z / h, up = Math.asin(clamp(d.y, -1, 1)), half = Math.atan(Math.tan(cam.fov * PI / 360) * cam.aspect) + 0.2 + Math.abs(up) * 1.1, cut = half > 2.6 ? -2 : Math.cos(half);
    for (const s of this.sets) s.n = 0; for (const c of this.casts) { c.n = c.nb = 0; }
    const { near, of } = this, nm = N.m, ex = e.x, ez = e.z; let inst = 0;
    for (let q = 0; q < this.n; q++) {
      const i = near[q], dx = N.x[i] - ex, dz = N.z[i] - ez, l = Math.sqrt(dx * dx + dz * dz), f = dx * fx + dz * fz, id = N.s[i], c = SHAPES[id].set, sets = of[id];
      if (c && l < c.max && c.n + c.nb < c.cap) { if (f > -1.5 && l < 18) { const a = c.at.array, o = c.n++ * 16, b = i * 16; for (let k = 0; k < 16; k++) a[o + k] = nm[b + k]; } else c.back[c.nb++] = i; }
      if (l > 5 && f < cut * l - 4) continue;
      for (let v = 0; v < sets.length; v++) { const s = sets[v]; if (l < s.a - 0.6 || l > s.b + 0.6 || s.n >= s.cap) continue; const a = s.at.array, o = s.n++ * 16, b = i * 16; for (let k = 0; k < 16; k++) a[o + k] = nm[b + k]; inst++; }
    }
    for (const s of this.sets) { for (const m of s.mesh) { m.count = s.n; m.visible = s.n > 0; } if (s.n) { s.at.clearUpdateRanges(); s.at.addUpdateRange(0, s.n * 16); s.at.needsUpdate = true; } }
    for (const c of this.casts) { c.torch = c.n; for (let q = 0; q < c.nb; q++) { const a = c.at.array, o = c.n++ * 16, b = c.back[q] * 16; for (let k = 0; k < 16; k++) a[o + k] = nm[b + k]; } for (const m of c.mesh) m.visible = c.n > 0; if (c.n) { c.at.clearUpdateRanges(); c.at.addUpdateRange(0, c.n * 16); c.at.needsUpdate = true; } }
    this.count.inst = inst; return true;
  }
}

// ---------- ground ----------
const pool = (x, z, d) => ss(0.52, 0.66, vn(x * 0.17 + 11, z * 0.17) * 0.72 + vn(x * 0.6, z * 0.6 + 5) * 0.28) * ss(0.75, 1.5, d);      // black water between the hummocks
const relief = (x, z, d, b) => { const o = ss(0.6, 1.7, d) * (1 - P.road(x, z)), m = vn(x * 1.7, z * 1.7), h = o * (m * m * 0.1 + vn(x * 4.3 + 9, z * 4.3) * 0.045 - 0.035) + (1 - o) * (vn(x * 3.1, z * 3.1) - 0.5) * 0.035; return b > 0.05 ? h + b * (vn(x * 0.9 + 3, z * 0.9) ** 2 * 0.3 * o - 0.05 - 0.55 * pool(x, z, d) * ss(0.5, 0.9, b)) : h; };   // what the eye sees on top of plan.js's height; small, so feet stay on it
const FT = 8, FN = 40, FS = FT / FN;
class Ground {
  constructor(land) {
    const lamb = f => lam(T.floor_d, T.floor_n, 'GROUND', {}, { fine: f }); this.fine = lamb(1); this.land = land; this.tiles = new Map(); this.free = [];
    const I = this.index = new THREE.BufferAttribute(new Uint16Array(FN * FN * 6), 1); let o = 0; for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const k = j * (FN + 1) + i, q = k + FN + 1; I.array.set([k, q, k + 1, k + 1, q, q + 1], o); o += 6; } this.coarse = lamb(0);
    for (let i = 0; i < 26; i++) { const g = new THREE.BufferGeometry(), n = (FN + 1) ** 2; for (const [k, s, C] of [['position', 3, Float32Array], ['normal', 3, Float32Array], ['off', 1, Float32Array]]) { const a = new THREE.BufferAttribute(new C(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.setAttribute('uv', new THREE.BufferAttribute(new Uint8Array(n * 2), 2)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(V(), 1); const m = new THREE.Mesh(g, this.fine); m.visible = false; m.receiveShadow = true; m.renderOrder = 6; m.matrixAutoUpdate = false; m.name = 'ground near'; land.add(m); this.free.push(m); }
  }
  // the whole map, coarse: 2 m apart, 1 m near the path
  *lay() {
    const CELL = 16, seen = new Map(), H = (x, z) => { const k = Math.round((x + 200) * 2) * 2048 + Math.round((z + 350) * 2); let r = seen.get(k); if (!r) { const y = hgt(x, z), o = qo, q = qd; seen.set(k, r = [y + relief(x, z, q, bog(x, z)), clamp(o, -30, 30)]); } return r; }; let done = 0;
    for (let cx = -160; cx < 134; cx += CELL) for (let cz = -308; cz < 300; cz += CELL) {
      const d = seek(cx + 8, cz + 8); if (d > 66) continue; const n = d < 20 ? 16 : 8, s = CELL / n, w = n + 3, p = [], nr = [], of = [], idx = [];
      for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) { const a = clamp(i, 0, n), b = clamp(j, 0, n), x = cx + a * s, z = cz + b * s, [y, o] = H(x, z), skirt = i !== a || j !== b; p.push(x, y - (skirt ? 0.5 : 0), z); nr.push(H(x - s, z)[0] - H(x + s, z)[0], 2 * s, H(x, z - s)[0] - H(x, z + s)[0]); of.push(o); if (i <= n && j <= n) { const k = (j + 1) * w + i + 1, q = k + w; idx.push(k, q, k + 1, k + 1, q, q + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setAttribute('off', new THREE.Float32BufferAttribute(of, 1)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint8Array(of.length * 2), 2)); g.setIndex(idx); const na = g.attributes.normal; for (let i = 0; i < na.count; i++) { const l = Math.hypot(na.getX(i), na.getY(i), na.getZ(i)); na.setXYZ(i, na.getX(i) / l, na.getY(i) / l, na.getZ(i) / l); }
      const m = new THREE.Mesh(g, this.coarse); m.receiveShadow = true; m.renderOrder = 6; m.matrixAutoUpdate = false; m.name = 'ground'; this.land.add(m); if (++done % 6 === 0) yield;
    }
  }
  *make(key, i, j) {
    const m = this.free.pop(); if (!m) return; this.tiles.set(key, { m, i, j }); const g = m.geometry, { position, normal, off } = g.attributes, x0 = i * FT, z0 = j * FT, W = FN + 3, h = this.h ||= new Float32Array(W * W); let lo = 1e9, hi = -1e9; m.visible = false;
    for (let b = 0; b < W; b++) { for (let a = 0; a < W; a++) { const x = x0 + (a - 1) * FS, z = z0 + (b - 1) * FS, y0 = hgt(x, z), o = qo, y = h[b * W + a] = y0 + relief(x, z, qd, bogQ(x, z)); if (a && b && a < W - 1 && b < W - 1) { const k = (b - 1) * (FN + 1) + a - 1; position.setXYZ(k, x, y, z); off.setX(k, clamp(o, -30, 30)); if (y < lo) lo = y; if (y > hi) hi = y; } } yield; }
    for (let b = 1; b < W - 1; b++) for (let a = 1; a < W - 1; a++) { const k = b * W + a, nx = h[k - 1] - h[k + 1], nz = h[k - W] - h[k + W], l = 1 / Math.hypot(nx, 2 * FS, nz); normal.setXYZ((b - 1) * (FN + 1) + a - 1, nx * l, 2 * FS * l, nz * l); }
    for (const q of [position, normal, off]) q.needsUpdate = true; g.boundingSphere.center.set(x0 + 4, (lo + hi) / 2, z0 + 4); g.boundingSphere.radius = 5.8 + (hi - lo) / 2; m.visible = true;
  }
  want(x, z, jobs) { const R = 11.5; for (const [k, t] of this.tiles) if (box(x, z, t.i * FT, t.i * FT + FT, t.j * FT, t.j * FT + FT) > R + 1.5) { t.m.visible = false; this.free.push(t.m); this.tiles.delete(k); } for (let i = Math.floor((x - R) / FT); i <= Math.floor((x + R) / FT); i++) for (let j = Math.floor((z - R) / FT); j <= Math.floor((z + R) / FT); j++) { const k = KEY(i, j), d = box(x, z, i * FT, i * FT + FT, j * FT, j * FT + FT); if (d < R && !this.tiles.has(k)) jobs.push({ k: 'g' + k, i, j, S: FT, must: 9.4, d, run: () => this.make(k, i, j) }); } }
}

// ---------- low growth ----------
const GT = 4, GCAP = 300, GR = 17;
class Growth {
  constructor(land, base, mat, depth) {
    this.tiles = new Map(); this.free = []; for (let i = 0; i < 96; i++) { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'tint']) g.setAttribute(k, base.attributes[k]); g.setIndex(base.index); const r = new THREE.InstancedBufferAttribute(new Float32Array(GCAP * 4), 4), h = new THREE.InstancedBufferAttribute(new Float32Array(GCAP * 4), 4); g.setAttribute('rect', r); g.setAttribute('hue', h); const m = new THREE.InstancedMesh(g, mat, GCAP); m.count = 0; m.visible = false; m.receiveShadow = true; m.customDepthMaterial = depth; m.renderOrder = 7; m.name = 'low growth'; m.boundingSphere = new THREE.Sphere(V(), 3.4); m.matrixAutoUpdate = false; land.add(m); this.free.push(m); }
  }
  *make(key, i, j) {
    const m = this.free.pop(); if (!m) return; this.tiles.set(key, { m, i, j }); const was = seed, x0 = i * GT, z0 = j * GT; let s = 1 + (((i * 73856093) ^ (j * 19349663)) >>> 1) % 2147483000, n = 0, qLow = 1e9; const { rect, hue } = m.geometry.attributes, im = m.instanceMatrix.array;
    const card = (x, z, uv, w, h, c, far = rr(9, 17.5)) => { if (qLow < 1e8) { const m = lerp(0.1, 0.21, ss(0.5, 2.3, qLow)) + 0.45 * ss(2.4, 4, qLow); if (h > m) { const k = m / h * (0.75 + 0.25 * h2(x, z)); w *= lerp(1, k, 0.45); h *= k; } } if (n >= GCAP) return; const a = rnd() * 6.28, ca = Math.cos(a) * w, sa = Math.sin(a) * w, y = hgt(x, z) - 0.02 - h * 0.04; if (step(x, z, 0.12 + w * 0.5) || inSight(x, z, w * 0.4, y + h)) return; im.set([ca, 0, -sa, 0, 0, h, 0, 0, sa, 0, ca, 0, x, y, z, 1], n * 16); rect.array.set(uv, n * 4); hue.array.set([c[0], c[1], c[2], far], n * 4); n++; };
    for (let k = 0; k < 330 && n < GCAP; k++) {
      if (k % 24 === 23) { s = seed; seed = was; yield; seed = s; } else if (!k) seed = s; const x = x0 + rnd() * GT, z = z0 + rnd() * GT, dd = seek(x, z), q = { d: dd }, u = rnd(); qLow = 1e9; if (q.d > 24 || (q.d > 9 && u < (q.d - 9) / 20)) continue; const b = bog(x, z), rz = Math.abs(z - 240.5 - Math.sin(x * 0.05) * 1.5), g = rr(0.55, 1.25);
      if (box(x, z, P.CABIN.x0, P.CABIN.x1, P.CABIN.z0, P.CABIN.z1) < 0.25) continue;
      if (rz < 4.6) { if (rz > 2.5 || (rz < 0.3 && rnd() < 0.5)) { const h = rz < 1 ? rr(0.05, 0.13) : rr(0.18, 0.55); card(x, z, AT.grass, h * rr(1.4, 2.6), h, [g, g, g * 0.8]); } continue; }         // the verge
      const yard = Math.hypot(x - P.SITES.home.x, z - P.SITES.home.z); if (yard < 12.5) { if (q.d > 0.5 && u < 0.8) { const h = rr(0.05, 0.16) * (yard > 10 ? 1.8 : 1); card(x, z, AT.grass, h * rr(1.6, 3), h, [g * 0.85, g * 0.95, g * 0.7]); } continue; }
      if (b > 0.35) { if (q.d < 0.45) continue; const w = pool(x, z, q.d); if (w > 0.75) continue; const h = rr(0.12, 0.42) * (w > 0.2 ? 1.35 : 1), f = rnd(); if (f < 0.72) card(x, z, AT.grass, h * rr(0.9, 2.2), h, [g * 1.05, g * 0.92, g * 0.6]); else if (f < 0.86) card(x, z, AT.ling, rr(0.25, 0.45), rr(0.1, 0.2), [g * 0.9, g * 0.8, g * 0.7]); if (f > 0.95 && w < 0.4 && vn(x * 0.22, z * 0.22 + 8) * 0.7 + vn(x * 0.9, z * 0.9) * 0.3 > 0.6) for (let c = 0; c < 3; c++) card(x + rr(-0.4, 0.4), z + rr(-0.4, 0.4), [-1, 0, 0, 0], rr(0.05, 0.085), rr(0.2, 0.38), [1, 1, 1], rr(8, 15)); continue; }
      if (q.d < 0.42 + rnd() * 0.35) continue; qLow = q.d; let thin; const p = vn(x * 0.42 + 20, z * 0.42) * 0.7 + vn(x * 1.5, z * 1.5 + 3) * 0.3, r = vn(x * 0.23 + 50, z * 0.23 + 8), edge = ss(1.8, 0.6, q.d);
      if (p + edge * 0.1 < 0.40) { if (rnd() < 0.16) { const h = rr(0.08, 0.2); card(x, z, AT.grass, h * rr(1.2, 2.4), h, [g * 0.9, g * 0.85, g * 0.65]); } continue; }                                                                                                                                                                                                                                                                       // bare moss and needles
      if (q.d < 2.6 && p < 0.5) thin = rr(3, 5.5);      // the odd ones by the path are gone before they turn into squiggles
      if (edge > 0.3 && rnd() < 0.45) { const h = rr(0.08, 0.24); card(x, z, AT.grass, h * rr(1.4, 2.8), h, [g * 0.8, g * 0.76, g * 0.62]); continue; }
      if (r > 0.44) { const h = rr(0.18, 0.4) * lerp(0.6, 1.1, p), y = rnd(), c = y < 0.1 ? [1.9, 1.5, 1.15] : y < 0.3 ? [1.75, 1.6, 1.25] : [1.5, 1.52, 1.3]; card(x, z, AT.blue, h * rr(1.5, 2.3), h, mul(c, g), thin); } else { const h = rr(0.09, 0.2); card(x, z, AT.ling, h * rr(1.7, 2.6), h, [g * 1.6, g * 1.58, g * 1.35], thin); }
    } seed = was;
    m.count = n; m.visible = n > 0; m.boundingSphere.center.set(x0 + GT / 2, hgt(x0 + GT / 2, z0 + GT / 2), z0 + GT / 2); for (const a of [m.instanceMatrix, rect, hue]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
  want(x, z, jobs) { for (const [k, t] of this.tiles) if (box(x, z, t.i * GT, t.i * GT + GT, t.j * GT, t.j * GT + GT) > GR + 2.5) { t.m.visible = false; this.free.push(t.m); this.tiles.delete(k); } for (let i = Math.floor((x - GR) / GT); i <= Math.floor((x + GR) / GT); i++) for (let j = Math.floor((z - GR) / GT); j <= Math.floor((z + GR) / GT); j++) { const k = KEY(i, j), d = box(x, z, i * GT, i * GT + GT, j * GT, j * GT + GT); if (d < GR && !this.tiles.has(k)) jobs.push({ k: 'c' + k, i, j, S: GT, must: 6, d: d + 2, run: () => this.make(k, i, j) }); } }
  shadows(x, z) { for (const t of this.tiles.values()) t.m.castShadow = box(x, z, t.i * GT, t.i * GT + GT, t.j * GT, t.j * GT + GT) < 4.5; }
}

// ---------- sky ----------
const skyMesh = () => { const s = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: share({}),
  vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999;}',
  fragmentShader: 'varying vec3 d;' + AIR + /* glsl */`
      float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){vec3 n=normalize(d);float up=max(n.y,0.);
      vec3 c=mix(vec3(.0042,.0056,.0082),vec3(.0014,.0022,.0044),pow(up,.45))*.4;
      vec3 q=n/(up+.22);float w=uTime*.006,cl=ns(q*vec3(1.1,1.,2.2)+vec3(w,0.,0.))*.5+ns(q*vec3(2.6,2.,4.7)+vec3(w*1.6,4.,0.))*.3+ns(q*vec3(6.3,4.,9.7)+vec3(w*2.,0.,9.))*.2;cl=smoothstep(.42,.86,cl);
      vec3 g=n*210.,i=floor(g);float s=h3(i);vec3 o=fract(g)-.5;float st=step(.9945,s)*smoothstep(.3,0.,length(o))*pow(fract(s*913.7),3.);
      c+=vec3(.78,.86,1.)*st*.16*smoothstep(.05,.4,n.y)*(1.-cl);
      float m=max(dot(n,MOON),0.),r=acos(min(m,1.))/.0105;vec3 mx=normalize(cross(MOON,vec3(0.,1.,0.))),my=cross(mx,MOON);vec2 mp=vec2(dot(n,mx),dot(n,my))/.0105;
      float sea=.62+.5*ns(vec3(mp*1.6+4.,1.))*(.6+.8*ns(vec3(mp*3.7,7.))),disc=smoothstep(1.35,.7,r)*step(.5,m);
      c+=cl*(vec3(.0012,.0015,.002)+vec3(.05,.058,.068)*(pow(m,60.)*.75+pow(m,500.)*1.5));
      c+=vec3(.66,.74,.86)*(pow(m,1800.)*.06+pow(m,160.)*.014); c=mix(c,vec3(.82,.83,.8)*.3*sea,disc*(.75-cl*.4));
      c=mix(c,aMist(n)*mix(.8,1.7,uCamA.x),n.y<0.?1.:exp(-up*mix(8.,4.5,uSet.x))*.85); gl_FragColor=vec4(c,1.);}` })); s.name = 'sky'; s.frustumCulled = false; s.renderOrder = 8; return s; };      // drawn last: most of it is hidden

// Midges and drops in the air: seen only where the torch catches them.
const motes = () => {
  const n = 150, p = new Float32Array(n * 3), q = new Float32Array(n * 2); seed = 99; for (let i = 0; i < n; i++) { p.set([rnd(), rnd(), rnd()], i * 3); q.set([rnd(), rnd() < 0.16 ? 1 : 0], i * 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('q', new THREE.BufferAttribute(q, 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...share({}), uL: { value: v4() }, uD: { value: V(0, 0, 1) }, uPx: { value: 1 } },
    vertexShader: `attribute vec2 q; uniform float uTime,uPx; uniform vec4 uL,uSet; uniform vec3 uD; varying vec3 vC; void main(){ float R=mix(7.,3.4,q.y),t=uTime*mix(1.,.6,q.y); vec3 o=position*R+vec3(.12*t,-.05*t,.07*t)*(.4+q.x)*uSet.y*2.+q.y*vec3(sin(t*2.3+q.x*40.)+.4*sin(t*7.1+q.x*9.),.7*sin(t*3.1+q.x*70.)+.3*sin(t*8.3),cos(t*2.7+q.x*20.))*.22; o=mod(o-cameraPosition,R)-R*.5; vec3 w=o+cameraPosition,v=w-uL.xyz; float l=length(v),c=dot(v/l,uD); vec4 e=viewMatrix*vec4(w,1.);
 float k=uL.w*(.06*smoothstep(.6,.8,c)+smoothstep(.80,.97,c))/(l*l+.25)*smoothstep(R*.5,R*.3,length(o))*smoothstep(.35,.7,-e.z); vC=vec3(1.,.97,.9)*k*mix(.0022,.010,q.y)*(.4+q.x); gl_Position=projectionMatrix*e; gl_PointSize=clamp(uPx*mix(.0022,.0042,q.y)/max(-e.z,.1),1.1,5.); if(k<1e-4) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: 'varying vec3 vC; void main(){ vec2 p=gl_PointCoord-.5; gl_FragColor=vec4(vC*smoothstep(.5,.1,length(p)),1.); }' })); m.name = 'motes'; m.frustumCulled = false; m.renderOrder = 20; return m; };

// ---------- all of it ----------
let LAND = null;      // built once: a second try walks through the same forest
function* build() {
  const log = [], mark = k => log.push(k + ' ' + Math.round(performance.now())); yield* drawMap(); mark('map'); const land = new THREE.Group(); land.name = 'land'; land.matrixAutoUpdate = false;
  const R = [[-2, -1, 6.5, 8], [6.5, 8, 20, 23], [20, 23, 58, 63]], bark = { spruce: 0xd8d0c8, pine: 0xffffff, birch: 0xb2b1ab }, MAT = R.map(lod => ({ leaf: lam(T.plants_d, T.plants_n, 'LEAF', { alphaTest: 0.42, side: THREE.DoubleSide }, { lod }), ...Object.fromEntries(Object.entries(bark).map(([k, color]) => [k, lam(T[(k === 'birch' ? 'paper' : k) + '_d'], T[(k === 'birch' ? 'paper' : k) + '_n'], 'WOOD', { color }, { lod, birch: +(k === 'birch') })])) }));
  const plod = [-2, -1, 13, 16], PM = { leaf: lam(T.plants_d, T.plants_n, 'LEAF', { alphaTest: 0.42, side: THREE.DoubleSide }, { lod: plod }), wood: lam(T.spruce_d, T.spruce_n, 'WOOD', { color: 0xd8d0c8 }, { lod: plod, bare: 1 }), far: lam(T.spruce_d, T.spruce_n, 'WOOD', { color: 0xd8d0c8 }) }, sw = shadowOnly({}), sl = shadowOnly({ map: T.plants_d, alphaTest: 0.34, side: THREE.DoubleSide }), dl = cardDepth(0);
  const scans = {}, scan = (k, i) => { scans[k] ||= (() => { const a = []; T[k].traverse(o => o.isMesh && a.push(o)); const s = a[0].material, w = { rocks: [0x8f9296, 0.42], stump: [0xb0a79a, 0.55], log: [0x8d8a80, 0.5] }[k]; return { a, m: lam(s.map, s.normalMap, 'PLAIN', { color: w[0] }, { moss: w[1] }) }; })(); return scans[k]; };
  scan('rocks', 0); PM.stone = lam(scans.rocks.a[0].material.map, null, 'PLAIN', { color: 0x8f9296 }, { moss: 0.5 }); const run = (s, lod) => { seed = s.seed; const W = new Geo(), F = new Geo(); (typeof s.make === 'function' ? s.make : MAKE[s.make])(W, F, { ...s.o, lod }); return [W.at ? W.build() : null, F.at ? F.build() : null]; };
  for (const s of SHAPES) {
    if (s.scan) { const { a, m } = scan(...s.scan), g = a[s.scan[1]].geometry; g.computeBoundingBox(); s.size = g.boundingBox.getSize(V()).toArray(); s.parts = [[[g, m]]]; s.range = [[-1, s.far]]; s.cap = [140]; s.shade = [[g, sw]]; }
    else if (s.prop) { const [w, f] = run(s, 0), m = s.plain ? PM.stone : PM.wood; s.parts = [[...(w ? [[w, m]] : []), ...(f ? [[f, PM.leaf]] : [])]]; s.range = [[-1, s.far]]; s.cap = [220]; s.shade = s.cast ? [...(w ? [[w, sw]] : []), ...(f ? [[f, sl, dl]] : [])] : []; }
    else if (s.make === 'fallen' || s.make === 'bush') { const [w] = run(s, 0), [v] = run(s, 1); s.parts = [[[w, MAT[0].spruce]], [[v, MAT[1].spruce]], s.far > 24 ? [[v, MAT[2].spruce]] : []]; s.range = [[-1, 8], [6.5, 23], [20, s.far]]; s.cap = [20, 60, 60]; s.shade = [[s.make === 'bush' ? v : w, sw]]; }
    else { s.parts = [0, 1, 2].map(l => { const [w, f] = run(s, l); return [...(w ? [[w, MAT[l][s.bark]]] : []), ...(f ? [[f, MAT[l].leaf]] : [])]; }); s.range = [[-1, 8], [6.5, 23], [20, s.far]]; s.cap = [26, 90, 170]; const [w, f] = run(s, 3); s.shade = [[w, sw], ...(f ? [[f, sl, dl]] : [])]; }
    yield;
  } mark('shapes');
  grow(); yield* plantAll(); mark('plant ' + N.n);
  const crowd = new Crowd(land, MAT, T); yield; const ground = new Ground(land); yield* ground.lay(); mark('ground'); const roots = yield* rootsAll(land, lam(T.spruce_d, T.spruce_n, 'WOOD', { color: 0xa09488 }, { bare: 2 })); mark('roots ' + roots.length);
  { // water in the bog
    const p = [], n = [], I = []; for (let x = 20; x < 100; x += 2) for (let z = -104; z < -20; z += 2) { if (bog(x + 1, z + 1) < 0.45) continue; const k = p.length / 3; for (const [a, b] of [[0, 0], [2, 0], [0, 2], [2, 2]]) { p.push(x + a, WPOOL, z + b); n.push(0, 1, 0); } I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(I); g.computeBoundingSphere(); const m = new THREE.Mesh(g, wild(new THREE.MeshLambertMaterial({ color: 0x0b0906 }), 'WATER')); m.name = 'bog water'; m.receiveShadow = true; m.renderOrder = 7; land.add(m); yield;
  }
  // one plant patch: five leaning cards that stand beside each other, never through one middle, each with its own part of the picture
  const S = new Geo(); for (const [a, ox, oz, u0, flip, hh, tl] of [[0.2, -0.05, 0.2, 0, 0, 1, 0.24], [1.35, 0.24, -0.04, 0.3, 1, 0.82, -0.3], [2.5, -0.22, -0.12, 0.28, 0, 0.92, 0.3], [0.75, 0.1, -0.26, 0.05, 1, 0.74, -0.38], [1.95, -0.28, 0.14, 0.15, 1, 0.66, 0.42]]) { const c = Math.cos(a), s = Math.sin(a), o = S.at; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const l = (u - 0.5) * 0.7 * (0.9 + 0.2 * v), d = tl * v; S.v(ox + c * l - s * d, v * 0.95 * hh, oz + s * l + c * d, c * (u * 2 - 1) * 0.5, 1, s * (u * 2 - 1) * 0.5, u0 + (flip ? 1 - u : u) * 0.7, v, 0.45 + 0.55 * v, 0.45 + 0.55 * v, 0.45 + 0.55 * v, v * v * 0.5); } S.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const growth = new Growth(land, S.build(), lam(T.plants_d, T.plants_n, 'LEAF', { alphaTest: 0.36, side: THREE.DoubleSide }, { star: 1 }), cardDepth(1)); yield;
  const sky = skyMesh(), mote = motes(); land.add(sky, mote); mark('rest'); land.userData.log = log; return { land, roots, crowd, ground, growth, sky, mote, jobs: [], at: V(1e9), now: null, of: null };
}
const texel = (i, j, k) => map.image.data[(clamp(j, 0, LM.h - 1) * LM.w + clamp(i, 0, LM.w - 1)) * 4 + k] / 255, readMap = (x, z, v) => { const a = (x - LM.x) / LM.s - 0.5, b = (z - LM.z) / LM.s - 0.5, i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, q = k => lerp(lerp(texel(i, j, k), texel(i + 1, j, k), f), lerp(texel(i, j + 1, k), texel(i + 1, j + 1, k), f), g); return v.set(q(0), q(1), q(2), q(3) * 12 - 6); };
function near(L, x, z, all) { // tiles round (x, z): order what is missing, work a little, or do everything now
  if (all || Math.hypot(x - L.at.x, z - L.at.z) > 1.2) { const far = Math.hypot(x - L.at.x, z - L.at.z) > 7; L.at.set(x, 0, z); if (L.now) while (!L.now.next().done); L.now = null; L.jobs.length = 0; L.ground.want(x, z, L.jobs); L.growth.want(x, z, L.jobs); L.jobs.sort((a, b) => b.d - a.d); L.growth.shadows(x, z); for (const m of L.roots) { const c = m.geometry.boundingSphere; m.visible = Math.hypot(c.center.x - x, c.center.z - z) < c.radius + 20; } all ||= far; }
  // The coarse ground sinks away near the camera: what replaces it has to be there, however few frames were drawn on the way (a slow machine, a jump).
  const due = j => box(x, z, j.i * j.S, j.i * j.S + j.S, j.j * j.S, j.j * j.S + j.S) < j.must; if (L.now && due(L.of)) { while (!L.now.next().done); L.now = null; } for (let i = L.jobs.length - 1; i >= 0; i--) if (due(L.jobs[i])) { if (L.now) { while (!L.now.next().done); L.now = null; } const g = L.jobs[i].run(); while (!g.next().done); L.jobs.splice(i, 1); }
  const t = performance.now(); while (L.now || L.jobs.length) { if (!L.now) { const j = L.jobs.pop(); if (j.d > 3 && !all && performance.now() - t > 0.35) { L.jobs.push(j); break; } L.now = j.run(); L.of = j; } if (L.now.next().done) L.now = null; if (!all && performance.now() - t > 0.75) break; }
}
export function* buildLand(W) {
  if (!LAND) { const g = build(); let t = performance.now(), work = 0, r; while (!(r = g.next()).done) if (performance.now() - t > 34) { work += performance.now() - t; yield; t = performance.now(); } LAND = r.value; LAND.land.userData.work = Math.round(work + performance.now() - t); } const L = LAND, { land, crowd } = L; W.scene.add(land); for (const [x, z, r] of SOLID) W.trunk(x, z, r); yield; for (const [x0, x1, y0, y1, z0, z1, tag] of WALLS) W.solid({ x0, x1, y0, y1, z0, z1, tag, light: tag === 'rock', sight: tag === 'rock' }); yield;
  const E = [0, 1, 2, 3].map(() => ({ t: 9, k: 0 })); let turn = 0;
  const S = W.landscape = { mist: 0.35, wind: 0.4, trees: TREES, land, stats: () => ({ ...crowd.count, jobs: L.jobs.length, log: land.userData.log, work: land.userData.work }),
    rustle(x, z, strength = 1, r = 1.5) { const i = turn++ % 4; E[i].t = 0; E[i].k = strength; air.rus.value[i].set(x, z, 0, r); },
    focus(x, z) { near(L, x, z, true); crowd.gather(x, z); crowd.cam = null; } };
  air.set.value.x = S.mist; air.set.value.y = S.wind; const e = V();
  W.parts.push({ update(dt, t, G) { crowd.lamp = G.player?.torch?.shadow.camera; air.t.value = t % 4096; const s = air.set.value; s.x += (S.mist - s.x) * (1 - Math.exp(-dt * 0.6)); s.y += (Math.max(S.wind, G.audio?.gust || 0) - s.y) * (1 - Math.exp(-dt * 0.9)); { const l = G.player?.torch, u = L.mote.material.uniforms; if (l) { u.uL.value.set(l.position.x, l.position.y, l.position.z, l.intensity); u.uD.value.copy(l.target.position).sub(l.position).normalize(); u.uPx.value = G.pipe?.ih || 720; } } E.forEach((q, i) => { q.t += dt; air.rus.value[i].z = q.k * ss(0, 0.12, q.t) * ss(1.9, 0.35, q.t); }); } });
  // Everything follows the camera that is about to draw, whichever it is (the wearer's, the menu's, one that feeds a monitor).
  const was = W.scene.onBeforeRender; W.scene.onBeforeRender = (r, s, cam, rt) => { was?.call(W.scene, r, s, cam, rt); if (!cam.isPerspectiveCamera) return; e.setFromMatrixPosition(cam.matrixWorld); land.visible = !W.under(e.x, e.y, e.z); if (!land.visible) { air.set.value.w = 1; return; } near(L, e.x, e.z); crowd.fill(cam); readMap(e.x, e.z, air.cam.value); air.set.value.z = e.x > CB.x0 && e.x < CB.x1 && e.z > CB.z0 && e.z < CB.z1 && e.y < 3 && e.y > -1 ? 1 : 0; air.set.value.w = 0; };
}
