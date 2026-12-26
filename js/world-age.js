// Sixty years of wear for every surface in the house, added to ordinary MeshStandardMaterials with one shared shader patch.
// Kinds are picked with defines. House materials use local position (their meshes are merged in world space, so doors do not
// swim when they swing); scanned models use world position. The patch wraps any onBeforeCompile already set and can be wrapped.
import * as THREE from 'three';
import { ENTRIES, ROOMS, WALLS, H } from './layout.js';
import { STRIPS, LONG, WIDE } from './world-wood.js';

let seed = 90210; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// tileable noise: R broad blotches, G fine grain, B streaks along x, A thin ridges (cracks)
function noiseTexture(n = 512) {
  const lat = (fx, fy) => { const a = new Float32Array(fx * fy); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; }, s = t => t * t * (3 - 2 * t);
  const layer = (out, fx, fy, amp) => { const L = lat(fx, fy); for (let y = 0; y < n; y++) { const v = y / n * fy, j = Math.floor(v), t = s(v - j), a = (j % fy) * fx, b = ((j + 1) % fy) * fx; for (let x = 0; x < n; x++) { const u = x / n * fx, i = Math.floor(u), q = s(u - i), k = (i + 1) % fx; out[y * n + x] += amp * ((L[a + i] * (1 - q) + L[a + k] * q) * (1 - t) + (L[b + i] * (1 - q) + L[b + k] * q) * t); } } };
  const make = list => { const o = new Float32Array(n * n); for (const l of list) layer(o, ...l); let m = 0, d = 0; for (const v of o) m += v; m /= o.length; for (const v of o) d += (v - m) ** 2; d = Math.sqrt(d / o.length); for (let i = 0; i < o.length; i++) o[i] = Math.min(1, Math.max(0, 0.5 + (o[i] - m) / d * 0.19)); return o; };
  const R = make([[4, 4, 1], [9, 9, 0.6], [19, 19, 0.38], [41, 41, 0.22], [87, 87, 0.12]]), G = make([[24, 24, 1], [53, 53, 0.7], [111, 111, 0.5], [230, 230, 0.35]]), B = make([[5, 34, 1], [9, 71, 0.7], [17, 150, 0.45]]);
  const a = make([[5, 5, 1], [11, 11, 0.5], [23, 23, 0.25], [47, 47, 0.12]]), out = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { out[i * 4] = R[i] * 255; out[i * 4 + 1] = G[i] * 255; out[i * 4 + 2] = B[i] * 255; out[i * 4 + 3] = Math.max(0, 1 - Math.abs(a[i] - 0.5) * 26) * 255; }
  const t = new THREE.DataTexture(out, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// plan of the ground floor, 48 px per metre: R furniture standing here, G where people have walked for decades, B roof leaks, A closeness of walls
const PX = 48, PW = 13 * PX, PH = 10 * PX;
const PATHS = [ // x0,z0,x1,z1,half width
  [0.3, 4.9, 12.2, 4.9, 0.34], [3.6, 4.9, 3.6, 3.2, 0.3], [3.6, 3.2, 1.6, 2.9, 0.3], [1.9, 3.0, 1.9, 1.0, 0.24], [5.75, 4.9, 5.85, 1.0, 0.27], [7.65, 4.9, 7.65, 3.9, 0.36], [9.35, 4.9, 9.4, 2.2, 0.28], [9.4, 2.0, 10.7, 1.7, 0.3], [10.4, 2.3, 11.6, 2.4, 0.26],
  [3.2, 4.9, 3.4, 6.6, 0.4], [3.4, 6.6, 3.4, 9.2, 0.26], [3.4, 6.5, 5.6, 6.7, 0.28], [5.5, 8.6, 7.4, 8.9, 0.32], [3.5, 9.3, 5.6, 8.7, 0.24], [8.6, 4.9, 8.4, 6.6, 0.38], [8.3, 6.6, 7.6, 8.8, 0.3], [7.6, 8.9, 11.6, 8.95, 0.34], [8.5, 6.3, 12.4, 6.5, 0.32],
];
const LEAKS = [[5.3, 3.5, 0.62], [9.35, 5.45, 0.42], [6.1, 9.45, 0.75], [12.35, 9.3, 0.6], [0.65, 0.55, 0.6], [12.4, 0.7, 0.5], [2.3, 5.35, 0.3], [3.3, 0.35, 0.38]];
function planTexture() { const d = new Uint8Array(PW * PH * 4), t = new THREE.DataTexture(d, PW, PH); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
export function bakePlan(tex, colliders, loose = []) {
  const d = tex.image.data, f = new Float32Array(PW * PH), blur = (a, r) => { // two passes of a box
    const b = new Float32Array(a.length), w = 2 * r + 1; for (let k = 0; k < 2; k++) {
      for (let y = 0; y < PH; y++) { let s = 0; const o = y * PW; for (let x = -r; x <= r; x++) s += a[o + Math.min(PW - 1, Math.max(0, x))]; for (let x = 0; x < PW; x++) { b[o + x] = s / w; s += a[o + Math.min(PW - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
      for (let x = 0; x < PW; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[Math.min(PH - 1, Math.max(0, y)) * PW + x]; for (let y = 0; y < PH; y++) { a[y * PW + x] = s / w; s += b[Math.min(PH - 1, y + r + 1) * PW + x] - b[Math.max(0, y - r) * PW + x]; } }
    } return a; };
  for (const c of colliders) { if (!c.on || !c.solid || c.y0 > 0.2 || c.y1 < 0.05 || c.y1 > 2.45 || c.tag === 'door' || c.tag === 'wall' || c.tag === 'shell' || c.tag === 'entry') continue; for (let y = Math.max(0, Math.floor(c.z0 * PX)); y < Math.min(PH, c.z1 * PX); y++) for (let x = Math.max(0, Math.floor(c.x0 * PX)); x < Math.min(PW, c.x1 * PX); x++) f[y * PW + x] = c.light === false ? 0.45 : 1; }
  blur(f, 4); { const s = new Float32Array(PW * PH); for (const b of loose) for (let y = Math.max(0, Math.floor(b.min.z * PX)); y < Math.min(PH, b.max.z * PX); y++) for (let x = Math.max(0, Math.floor(b.min.x * PX)); x < Math.min(PW, b.max.x * PX); x++) s[y * PW + x] = 1; blur(s, 1); for (let i = 0; i < s.length; i++) f[i] = Math.max(f[i], s[i] * 0.9); } // small things standing about touch the floor too
  for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
    const x = (i + 0.5) / PX, z = (j + 0.5) / PX, o = (j * PW + i) * 4; let g = 0, b = 0;
    for (const [x0, z0, x1, z1, w] of PATHS) { const dx = x1 - x0, dz = z1 - z0, t = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz))), e = Math.hypot(x - x0 - dx * t, z - z0 - dz * t) / w; if (e < 2) g = 1 - (1 - g) * (1 - Math.exp(-e * e * 1.4)); }
    for (const [lx, lz, r] of LEAKS) b = Math.max(b, 1 - Math.hypot(x - lx, (z - lz) * 1.25) / r / 1.6);
    const R = ROOMS.find(r => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1), e = R ? Math.min(x - R.x0, R.x1 - x, z - R.z0, R.z1 - z) - 0.06 : 0, e2 = R ? [x - R.x0, R.x1 - x, z - R.z0, R.z1 - z].sort((p, q) => p - q)[1] - 0.06 : 0;
    d[o] = f[j * PW + i] * 255; d[o + 1] = g * 255; d[o + 2] = b * 255; d[o + 3] = Math.min(1, Math.exp(-Math.max(0, e) * 7) * 0.7 + Math.exp(-Math.max(0, e2) * 4) * 0.3) * 255;
  }
  tex.needsUpdate = true;
}

const wins = ENTRIES.filter(e => e.kind === 'window'), SWITCH = [[2.95, 1.2, 4.14], [6.35, 1.42, 4.14], [9.95, 1.2, 4.14], [4.2, 1.2, 5.66], [9.42, 1.2, 5.66], [8.25, 1.2, 4.26], [0.12, 1.2, 5.52]];
const OVEN = [[12.43, 1.32, 8.55, 0.42], [12.44, 1.05, 8.6, 0.36], [12.3, 0.95, 8.58, 0.2], [11.6, 1.75, 9.3, 0.5], [12.43, 0.5, 8.55, 0.12], [11.52, 0.6, 9.1, 0.14]]; // where smoke has come out for a century: x, y, z, reach
// pictures that hung for forty years and were taken down: the paper behind them kept its colour
const GHOST = [[0.12, 1.55, 3.15, 0.2], [10.35, 1.6, 4.14, 0.24], [2.0, 1.62, 5.54, 0.17], [6.74, 1.5, 9.62, 0.13], [3.95, 1.55, 9.88, 0]];
const DOORS = WALLS.flatMap(w => w.open.filter(o => o.kind !== 'window').flatMap(o => [-1, 1].map(s => { const u = o.c + s * (o.w / 2 + 0.14); return w.axis === 'x' ? [u, w.at] : [w.at, u]; }))); // jambs that hands have found in the dark
const vec = (n, v) => n + '(' + v.map(x => x.toFixed(3)).join(',') + ')', arr = (type, name, list) => `const ${type} ${name}[${list.length}]=${type}[${list.length}](${list.map(v => vec(type, v)).join(',')});\n`;

const FRAG_HEAD = `
varying vec3 vAP; varying vec3 vAN; uniform sampler2D uNz;
#if defined(AGE_CELLAR)&&defined(AGE_NT)
uniform sampler2D uFl;
#endif
#if defined(AGE_TABLE)||defined(AGE_DESK)
uniform vec3 uCt[24]; // x, z, radius of whatever stands here
vec2 aH3(vec2 p){ return fract(sin(vec2(dot(p,vec2(12.9898,78.233)),dot(p,vec2(39.346,11.135))))*43758.547); }
float aStand(vec2 p){ float k=1.; for(int i=0;i<24;i++){ if(uCt[i].z<=0.) break; float d=length(p-uCt[i].xy)-uCt[i].z; k*=1.-.62*exp(-max(0.,d+.004)*70.)-.2*exp(-max(0.,d)*17.); } return k; }
// a mug's ring: where the tea ran round the foot, never whole
float aRing(vec2 p,vec2 c,float r,float n){ vec2 d=p-c; float a=atan(d.y,d.x); return smoothstep(.0022,.0004,abs(length(d)-r))*smoothstep(.25,.6,.5+.5*sin(a*1.3+c.x*40.)+n-.5); }
#endif
#ifdef AGE_PLAN
uniform sampler2D uPlan;
#endif
float aAO=1.; float aHaze=0.; float aCrk=0.; float aHem=0.;
#if defined(AGE_DATA)||defined(AGE_CLOTH)||defined(AGE_OVEN)||defined(AGE_PLASTER)||defined(AGE_NT)||defined(AGE_DESK)||defined(AGE_WD)||defined(AGE_PAPER)||defined(AGE_BEAD)
float aBump=0.; vec2 aDH=vec2(0.);
#endif
#ifdef AGE_WD
uniform sampler2D uWd; float aWr=.5; // see world-wood.js
#endif
#ifdef AGE_GLASS
vec2 aG(vec2 p){ return fract(sin(vec2(dot(p,vec2(12.9898,78.233)),dot(p,vec2(39.346,11.135))))*43758.547); }
#endif
#ifdef AGE_DATA
varying vec3 vLg;
vec2 aH2(float a,float b){return fract(sin(vec2(a*12.9898+b*78.233,a*39.346+b*11.135))*43758.547);}
#ifdef AGE_LOG
#define AKN 1.6
// where the grain runs: straight, except that it parts round the knots
float aFlow(float L,float w,float half_,float id,float dens){
  float kx=L/.62+id*31.7,ki=floor(kx); vec2 h=aH2(ki,id*3.1); if(h.x<dens) return w; float kr=(.008+.013*fract(h.y*7.7))*AKN;
  vec2 d=vec2((fract(kx)-.2-.6*h.y)*.62,w-(fract(h.x*17.3)-.5)*half_*1.3); return w-sign(d.y)*min(abs(d.y),kr*1.5*exp(-d.x*d.x/(kr*kr*7.))*smoothstep(0.,.07,min(fract(kx),1.-fract(kx))*.62)*exp(-max(0.,abs(d.y)-kr)/(kr*1.8))); }
#else
#define AKN 1.
#endif
// a knot in a board or log: along, across (metres from its middle), half width, number of the piece
void aKnot(inout vec3 C,inout float R,float L,float w,float half_,float id,float dens,float nz){
  float kx=L/.62+id*31.7,ki=floor(kx); vec2 h=aH2(ki,id*3.1); if(h.x<dens) return; float kr=(.008+.013*fract(h.y*7.7))*AKN;
  vec2 d=vec2((fract(kx)-.2-.6*h.y)*.62,w-(fract(h.x*17.3)-.5)*half_*1.3); float r=length(d*vec2(.72,1.))+(nz-.5)*.006;
  C=mix(C,C*vec3(.6,.47,.35),smoothstep(kr*2.6,kr*.8,length(d*vec2(.33,1.))+(nz-.5)*.008)*.7*smoothstep(0.,.06,min(fract(kx),1.-fract(kx))*.62)); C=mix(C,C*vec3(.42,.3,.22),smoothstep(kr,kr*.72,r)); C*=1.-.5*smoothstep(kr*.16,.0,abs(r-kr)); R-=.12*smoothstep(kr,kr*.5,r);
}
#endif
#if defined(AGE_NT)||defined(AGE_NTV)
vec4 aNT(sampler2D s,vec2 uv){
  #ifdef AGE_NTV
  float l=vLg.x;
  #else
  float l=texture2D(uNz,uv*.071).r*9.;
  #endif
  float i=floor(l),f=l-i; vec2 dx=dFdx(uv),dy=dFdy(uv); return mix(textureGrad(s,uv+sin(vec2(3.,7.)*i),dx,dy),textureGrad(s,uv+sin(vec2(3.,7.)*(i+1.)),dx,dy),smoothstep(.36,.64,f)); }
#endif
#if defined(AGE_LOG)&&!defined(AGE_WD)
vec4 aNT(sampler2D s,vec2 uv){ // along a log the scan jumps to another place, or turns round, before the eye finds it again
  float k=uv.y*1.55+vLg.y*57.+(texture2D(uNz,vec2(uv.x*.9+vLg.y,uv.y*.31)).g-.5)*.42,i=floor(k),f=k-i; vec2 a=aH2(i,vLg.y*9.),b=aH2(i+1.,vLg.y*9.); vec2 ma=vec2(1.,a.x<.5?-1.:1.),mb=vec2(1.,b.x<.5?-1.:1.),dx=dFdx(uv),dy=dFdy(uv);
  return mix(textureGrad(s,uv*ma+a*7.3,dx*ma,dy*ma),textureGrad(s,uv*mb+b*7.3,dx*mb,dy*mb),smoothstep(.42,.58,f)); }
#endif
#ifdef AGE_PAPER
// rolls of paper, 53 cm wide, hung one after another by somebody who did not match them: x which roll, y metres from its left edge, zw how far it slipped
float aRl(float n){ return fract(sin(n*91.7+3.1)*4371.3); }
vec4 aPS(){ float k=(vAP.z+.21)/.53,i=floor(k); return vec4(i,(k-i)*.53,(aRl(i)-.5)*.012,(aRl(i+20.)-.5)*.085); }
vec4 aNT(sampler2D s,vec2 uv){ vec4 p=aPS(); return textureGrad(s,uv+vec2(p.z+(aRl(p.x+50.)-.5)*.012*vAP.y,p.w)/1.5,dFdx(uv),dFdy(uv)); }
#endif
#ifdef AGE_OVEN
${arr('vec4', 'aOv', OVEN)}
#endif
#ifdef AGE_WALL
${arr('vec4', 'aWin', wins.map(w => [w.x, w.z, w.w / 2, w.y0]))}${arr('vec3', 'aSw', SWITCH)}${arr('vec2', 'aDr', DOORS)}${arr('vec4', 'aGh', GHOST)}
float aNear(float v,float a,float b){return min(abs(v-a),abs(v-b));}
#endif
`;
const FRAG = `
{
  vec3 P=vAP, N=normalize(vAN), A=abs(N); float up=A.y>.62?1.:0.;
  vec2 q=up>.5?P.xz:(A.x>A.z?P.zy+vec2(.37*P.x,.0):P.xy+vec2(.29*P.z+3.7,.0));
  #if defined(AGE_WALL)||defined(AGE_CELLAR)
    q=up>.5?P.xz:(A.x>A.z?P.zy+vec2(floor(P.x*3.)*1.37,0.):P.xy+vec2(floor(P.z*3.)*1.91+3.7,0.));
  #endif
  q+=vOff; vec4 n1=texture2D(uNz,vec2(q.x*.996-q.y*.087,q.x*.087+q.y*.996)*.197), n2=texture2D(uNz,vec2(q.x*.9917+q.y*.1288,q.y*.9917-q.x*.1288)*.93+vec2(.31,.77)); vec3 C=diffuseColor.rgb; float R=roughnessFactor;
  float br=n1.r*.65+n2.r*.35, fine=n2.g, y=P.y;
  #ifndef AGE_FLAT
    C*=mix(.8,1.12,br); 
  #endif
  #ifdef AGE_WD
  { // this piece's own stretch of wood
    #ifdef AGE_LOG
    vec2 wu=vMapUv;
    #else
    vec2 wu=vMapUv.yx*vec2(AGE_WT/${LONG.toFixed(1)},AGE_WT/${(WIDE * STRIPS).toFixed(2)});
    #endif
    vec2 wx=dFdx(wu),wy=dFdy(wu); vec3 av=textureLod(map,vec2(.5),12.).rgb; vec2 t0=texture2D(uWd,wu).rg; float hL=texture2D(uWd,wu+vec2(1./4096.,0.)).g-t0.g,hW=texture2D(uWd,wu+vec2(0.,1./8192.)).g-t0.g; vec2 gr=vec2(hL*4096.,hW*8192.)*.0085*(1.-smoothstep(3.5,9.,vViewPosition.z)); aDH=vec2(dot(gr,wx),dot(gr,wy)); aWr=t0.r;
    C*=av*pow(t0.r*2.,1.5)*1.04; float nr=1.-smoothstep(.9,2.6,vViewPosition.z); if(nr>0.){ float g2=dot(texture2D(map,vec2(wu.y*${(WIDE * STRIPS).toFixed(2)},wu.x*${LONG.toFixed(1)})*2.9).rgb,vec3(.3,.59,.11)); C*=mix(1.,clamp(pow(g2/max(dot(av,vec3(.3,.59,.11)),.004),.8),.55,1.5),nr*.7); } // fibres, near
    #ifndef AGE_LOG
    { vec4 tn=texture2D(uNz,vec2(wu.y*6.7+.13,wu.x*1.9+wu.y*3.)); C*=mix(.55,1.45,smoothstep(.25,.75,tn.r)); C=mix(C,C*vec3(1.12,.97,.78),smoothstep(.35,.65,tn.g)); } // one board is not the next
    #endif
    float kb=smoothstep(.36,.2,t0.r)*smoothstep(.05,.1,t0.r); C=mix(C,dot(C,vec3(.33))*vec3(1.5,.92,.56),kb*.55); R=.92-.12*t0.r; }
  #endif
  #if !defined(AGE_WD)&&defined(USE_MAP)&&(defined(AGE_WOOD)||defined(AGE_PLK)||defined(AGE_LOG))&&!defined(AGE_NT)&&!defined(AGE_PAINT)
  { // grain: the scans are evenly lit and read flat by torchlight, so what they hold is brought out against their own average
    #ifdef AGE_LOG
    float gs=dot(aNT(map,vMapUv).rgb,vec3(.3,.59,.11));
    #else
    float gs=dot(texture2D(map,vMapUv).rgb,vec3(.3,.59,.11));
    #endif
    float ga=dot(textureLod(map,vMapUv,7.).rgb,vec3(.3,.59,.11));
    #ifdef AGE_WOOD
    C*=clamp(pow(gs/max(ga,.004),.65),.5,1.6);
    #else
    C*=clamp(pow(gs/max(ga,.004),.5),.55,1.6);
    #endif
    #if defined(AGE_LOG)&&!defined(AGE_RED)
    float dn=1.-smoothstep(1.1,2.9,vViewPosition.z); if(dn>0.&&vLg.z<.5){ float g2=dot(texture2D(map,vMapUv*vec2(3.7,2.3)+vLg.y*vec2(5.1,8.3)).rgb,vec3(.3,.59,.11)); C*=mix(1.,clamp(pow(g2/max(ga,.004),.75),.5,1.55),dn*.75); } // fibres, near
    #endif
  }
  #endif
  R+=(n2.r-.5)*.2+(fine-.5)*.1;
  #ifdef USE_ROUGHNESSMAP
    aAO=mix(1.,texelRoughness.r,.9);
  #endif
  vec3 grime=vec3(.052,.042,.03), stain=vec3(.23,.15,.075), dust=vec3(.30,.275,.235);

  #ifdef AGE_PLK
  { float id=vLg.y,al=vLg.z>.5?P.x:P.z,ac=(vLg.z>.5?P.z:P.x)-vLg.x*13.; C*=mix(.72,1.24,fract(id*7.31)); C=mix(C,C*vec3(1.1,.98,.82),fract(id*3.7)*.7);
    float gr=texture2D(uNz,vec2(al*.21+id*7.,ac*2.3+id*3.)).b; C*=.78+.44*gr; aKnot(C,R,al,ac,.085,id,.38,n2.r);
    vec2 nl=vec2((fract(al/.6+.21)-.5)*.6,abs(ac)-.052); float na=length(nl); C=mix(C,vec3(.035,.03,.028),smoothstep(.0052,.0036,na)); C*=1.-.45*smoothstep(.02,.004,na)*fine; }
  #endif
  #ifdef AGE_LOG
  { float t=vLg.x,id=vLg.y,L=A.x>A.z?P.z:P.x,hh=vLg.z<0.?-vLg.z:.21, w=(t-.5)*hh; float ln=dot(C,vec3(.33)), fwt=max(1e-5,length(vec2(dFdx(vLg.x),dFdy(vLg.x)))*hh);
    if(vLg.z>.5){ vec2 d=vLg.xy-.5+(n2.rg-.5)*.05; float r=length(d); C=mix(vec3(.085,.07,.052),vec3(.24,.2,.15),fine*.6+.25*sin(r*95.)+.2); float a=atan(d.y,d.x); C*=1.-.75*smoothstep(.09,.02,abs(sin(a*2.5+r*2.)))*smoothstep(.04,.2,r); C*=1.-.4*smoothstep(.4,.62,r); R=.95; }
    else {
      #ifndef AGE_RED
      // colour drifts over the whole wall, grey where it was damp or lit, honey where it was dry and dark; one log differs from the next only a little
      vec2 wl=A.x>A.z?vec2(P.x*.37,P.x*.11):vec2(P.z*.29+.5,P.z*.17); float dr=smoothstep(.34,.68,texture2D(uNz,vec2(L*.047,P.y*.075)+wl).r*.82+fract(id*5.3)*.18), lt=texture2D(uNz,vec2(L*.06+.4,P.y*.11)+wl.yx).r;
      vec3 hue=mix(vec3(1.04,1.,.92),vec3(1.25,1.,.74),dr);
      #ifdef AGE_WD
      { float t1=fract(id*7.31),t2=fract(id*13.7); hue=mix(hue,mix(vec3(1.02,1.,.95),vec3(1.32,.98,.66),t2),.55); hue=mix(hue,vec3(1.42,.93,.55),smoothstep(.36,.2,aWr)*smoothstep(.04,.1,aWr)*.6); ln*=(.86+.28*texture2D(uNz,vec2(L*.33+id*7.,w*4.6+id*3.)).b)*1.3; hue*=vec3(1.06,1.,.9); C=ln*hue*mix(.42,1.5,lt*.45+t1*.55); C=mix(C,C*vec3(.5,.42,.35),smoothstep(.52,.68,texture2D(uNz,vec2(L*.07+id*4.,P.y*.2)).r)*.6); }
      #else
      ln=mix(ln,.125,.3); ln*=.74+.52*texture2D(uNz,vec2(L*.33+id*7.,aFlow(L,w,hh*.42,id,.2+.5*fract(id*9.1))*4.6+id*3.)).b; C=ln*hue*mix(.7,1.22,lt*.7+fract(id*7.31)*.3); C=mix(C,C*vec3(.55,.47,.4),smoothstep(.52,.7,texture2D(uNz,vec2(L*.07+id*4.,P.y*.2)).r)*.55);
      #endif
      #endif
      #ifndef AGE_WD
      aKnot(C,R,L,w,hh*.42,id,.2+.5*fract(id*9.1),n2.r);
      float af=fract(L*2.7+(fract(id*5.7)-.5)*t*1.2+n1.r*1.1+id*7.),ax=smoothstep(0.,.7,af)*(1.-smoothstep(.7,1.,af))*smoothstep(.42,.6,n1.g)*smoothstep(.12,.3,t)*smoothstep(.95,.75,t); aBump+=.0012*ax; C*=1.-.07*ax;
      #endif
      #ifdef AGE_LIME
        float da=smoothstep(.38,.62,texture2D(uNz,q*.043+.37).r*.8+n1.g*.2+.22*exp(-max(0.,P.y)*3.2)-.05), lm=smoothstep(.3,.48,mix(.17,-.07,da)+br*.55+fine*.25+n1.b*.3-.12*smoothstep(.55,.1,abs(t-.5))*n2.b-.1*exp(-pow((P.y-.5)*1.6,2.))); C=mix(C,vec3(.52,.49,.42)*(.72+.4*fine)*mix(.85,1.08,fract(id*7.3)),lm*.93); R=mix(R,.95,lm);
      #endif
      for(int k=0;k<3;k++){ float fk=float(k), len=k==0?mix(2.2,5.,fract(id*4.7)):mix(.9,2.6,fract(id*6.1+fk*.37)), kx=(L+id*17.+fk*5.3)/len, ki=floor(kx), fx=kx-ki; vec2 h=aH2(ki+fk*13.,id*9.1+fk); if(h.x<(k==0?.42:.62)) continue;
        float s0=.05+.3*h.y, s1=.97-.3*fract(h.y*7.3), tp=sqrt(clamp((fx-s0)*(s1-fx)*4./((s1-s0)*(s1-s0)),0.,1.)), wm=k==0?mix(.0014,.0075,pow(fract(h.x*9.7),1.6)):mix(.0004,.0017,fract(h.x*9.7));
        wm*=.65+.7*textureLod(uNz,vec2(L*.9+id,ki*.17+fk*.3),0.).r; float tc=.2+.6*fract(h.y*3.7)+(fx-.5)*len*.05*(fract(h.x*5.1)-.5)+(textureLod(uNz,vec2(L*.05+id*3.+fk*.21,id*7.+ki*.13),0.).r-.5)*.09+(textureLod(uNz,vec2(L*.8+id,id+fk*.3),0.).r-.5)*.016;
        float d=(t-tc)*hh, hw=.5*wm*tp, cov=clamp((hw+.5*fwt-abs(d))/fwt,0.,1.)*min(1.,2.*hw/fwt); C=mix(C,vec3(.011,.009,.007),cov*.96); aCrk=max(aCrk,cov);
        C*=1.+.5*tp*exp(-pow((d+hw+.0011)/(.0011+fwt*.6),2.))*min(1.,hw/.0012)*(1.-cov); aBump-=min(.005,hw*1.4)*tp*(1.-smoothstep(hw*.6,hw+.0022+fwt,abs(d))); }
    }
  }
  #endif
  #ifdef AGE_RED
  { float ww=smoothstep(.47,.72,n1.r*.36+n2.b*.4+fine*.3+.2*exp(-max(0.,y+.1)*3.)-.03);
    #ifdef AGE_LOG
      if(vLg.z>.5) ww=max(ww,.72); ww=max(ww,.35*smoothstep(.75,1.,vLg.x)*step(-.5,vLg.z));
    #endif
    vec3 red=vec3(.235,.045,.026)*mix(.62,1.25,br)*(.8+.4*fine); C=mix(red*(.55+1.5*dot(C,vec3(.33))),C*vec3(1.,.86,.78),ww*.72); R=.97; }
  #endif
  #ifdef AGE_LOG
  if(vLg.z<.5){ float hs=vLg.z<0.?-vLg.z:.21, e=min(vLg.x,1.-vLg.x)*hs, sw=vLg.z<0.?mix(.0016,.0055,n1.g*.5+fract(vLg.y*17.3+floor(vLg.x+.5)*.37)*.5):.008; float gp=smoothstep(sw+.0032,sw*.7,e+(fine-.5)*.0035+(n2.r-.5)*.002); vec3 tow=mix(vec3(.03,.024,.016),vec3(.13,.105,.066),fine*fine*1.6*smoothstep(.35,.65,n1.b));
    #ifdef AGE_LIME
      tow=mix(tow,vec3(.34,.31,.26),.45*smoothstep(.45,.6,br));
    #endif
    tow=mix(tow,vec3(.036,.042,.02),smoothstep(.56,.72,n1.r)*.5); C=mix(C,tow,gp); R=mix(R,1.,gp); aBump+=gp*.002*fine; C*=1.-.35*smoothstep(.02,.002,e)*(.5+n1.r); aAO*=1.-.6*smoothstep(.014,.0,e); aBump*=1.-smoothstep(3.5,9.,vViewPosition.z); }
  #endif
  #ifdef AGE_OVEN
  { float s=0.; for(int i=0;i<${OVEN.length};i++){ vec3 d=P-aOv[i].xyz; d.y=d.y>0.?d.y*.42:d.y*1.6; s+=exp(-dot(d,d)/(aOv[i].w*aOv[i].w)*1.9); } s=clamp(s*(.62+.75*br),0.,1.); C=mix(C,vec3(.034,.03,.026),s*.93);
    float cr=texture2D(uNz,q*.33+n2.rg*.012).a*smoothstep(.45,.62,n1.r); C*=1.-cr*.42; aAO*=1.-.4*exp(-max(0.,y)*12.); C=mix(C,vec3(.2,.105,.065),smoothstep(.735,.75,n2.r*.55+n1.g*.45)*.8); C=mix(C,grime,exp(-max(0.,y)*4.5)*(.2+.6*fine)); C=mix(C,C*vec3(.86,.74,.55),.5*n1.b+.12); R=.95;
    vec4 b1=texture2D(uNz,q*vec2(.55,.9)+n1.rg*.1), b2=texture2D(uNz,vec2(q.x*2.3+q.y*.6,q.y*4.1-q.x*1.3)); float nr=1.-smoothstep(3.,7.,vViewPosition.z), tr=1.-abs(2.*b1.r-1.); aBump+=nr*(.007*b1.g+.004*tr*tr*tr+.0016*b2.b+.0011*n2.g-.0035*cr*smoothstep(.45,.62,n1.r)); C*=.9+.2*b2.b; C*=1.-.14*smoothstep(.55,.2,b1.g); }
  #endif

  #ifdef AGE_WALL
  if(P.y>-.1&&up<.5){
    bool zf=A.z>A.x; float c=zf?(P.z<4.2?min(min(aNear(P.x,.12,4.44),aNear(P.x,4.56,6.94)),min(aNear(P.x,7.06,8.24),aNear(P.x,8.36,12.88))):P.z<5.6?aNear(P.x,.12,12.88):min(aNear(P.x,.12,6.74),aNear(P.x,6.86,12.88)))
      :min(min(aNear(P.z,.12,4.14),aNear(P.z,4.26,5.54)),aNear(P.z,5.66,9.88));
    float top=${H.toFixed(2)}-y;
    // light has bleached the paper, less where furniture and corners kept it dark
    float fade=smoothstep(.36,.7,n1.b*.35+br*.65)*smoothstep(.1,.9,c)*smoothstep(.9,1.5,y); 
    #ifndef AGE_LOG
    for(int i=0;i<${GHOST.length};i++){vec4 g=aGh[i]; vec2 e=abs(zf?vec2(P.x-g.x,P.y-g.y):vec2(P.z-g.z,P.y-g.y)); float on=step(abs(zf?P.z-g.z:P.x-g.x),.05); float s=max(e.x-g.w,e.y-g.w*1.3); fade*=1.-on*smoothstep(.012,-.006,s); C*=1.-on*.28*smoothstep(.02,.0,abs(s))*step(.01,g.w)*fine; }
    C=mix(C,vec3(dot(C,vec3(.35,.5,.15)))*vec3(1.16,1.08,.93)+.012,fade*.34);
    #endif
    // soot and hand grease
    float g=exp(-c*8.)*(.18+.6*n1.r)+exp(-top*6.5)*(.12+.55*br)*.8+exp(-max(0.,y)*6.)*(.15+.85*fine)*.75;
    g+=smoothstep(.55,.8,n2.b*.5+n1.r*.5)*.12;
    for(int i=0;i<${SWITCH.length};i++){vec3 d=P-aSw[i]; d.y*=.75; g+=exp(-dot(d,d)*95.)*(.25+.6*fine)*.9;}
    // rain that came in round the windows, and one or two leaks from the roof
    float w=0.;
    for(int i=0;i<${wins.length};i++){vec4 k=aWin[i]; vec2 d=P.xz-k.xy; float across=abs(zf?d.y:d.x),along=zf?d.x:d.y; if(across<.16&&N.x*sign(6.5-k.x)*float(!zf)+N.z*sign(5.-k.y)*float(zf)>0.){
      float u=abs(along),b=k.w-.1-y; float str=texture2D(uNz,vec2(y*.09+float(i)*.17,along*.8+float(i)*.37)).b; w=max(w,step(0.,b)*smoothstep(k.z+.13,k.z-.12,u)*smoothstep(.5,.74,str)*exp(-b*1.15)); w=max(w,smoothstep(.3,.0,length(vec2(u-k.z-.06,max(0.,abs(b)*.6)))-n2.r*.18)*.55); }}
    float drip=texture2D(uNz,vec2(y*.06+n1.r*.05,(zf?P.x:P.z)*.43+(zf?P.z:P.x)*.61)).b; w=max(w,smoothstep(.72,.86,drip)*exp(-top*1.05)*.8);
    C=mix(C,C*mix(vec3(1.),stain*3.1,.8),clamp(w,0.,1.)*.62); R+=w*.1;
    #ifdef AGE_PAPER
    { vec4 p=aPS(); float e=min(p.y,.53-p.y), left=step(p.y,.265), jn=p.x+1.-left, lift=smoothstep(.5,.66,texture2D(uNz,vec2(y*.21+jn*.37,jn*.19)).r), gapw=.0007+.0045*lift*left;
      C*=mix(vec3(1.),vec3(1.03,.95,.76),.25+.75*aRl(p.x+7.)); C*=.86+.24*aRl(p.x+13.); // one roll has yellowed more than the next
      C=mix(C,C*vec3(.74,.6,.42),smoothstep(.45,.75,n1.r)*.55); 
      float dd=length(vec2(P.z-4.2,(y-1.05)*.55)); C=mix(C,C*vec3(.5,.42,.32),smoothstep(.62,.1,dd+(n2.r-.5)*.35)*(.45+.5*n2.b)); // hands and shoulders by the door
      vec2 ws=vec2(P.z-.75,(2.6-y)*.42); float wl=length(ws)+(n1.r-.5)*.34+(n2.r-.5)*.07, wt=smoothstep(.42,.4,wl); C=mix(C,C*vec3(.78,.65,.46),wt*.7); C=mix(C,C*vec3(.5,.36,.2),exp(-pow((wl-.41)*46.,2.))*.8+.5*exp(-pow((wl-.31)*60.,2.))); // the roof has leaked in the corner
      float low=smoothstep(.42,.02,y+(n1.r-.5)*.5); C=mix(C,C*vec3(.62,.55,.44),low*.7);
      float seam=smoothstep(gapw+.0011,gapw,e); C*=1.-.3*smoothstep(.03,.0,e)*(.3+fine); C=mix(C,mix(vec3(.05,.042,.032),vec3(.2,.17,.12),step(.5,n2.b)*fine),seam); C=mix(C,vec3(.42,.38,.3),left*smoothstep(.0016,.0,abs(e-gapw-.0012))*lift*.8); aBump+=left*lift*.006*exp(-max(0.,e-gapw)*75.)*(1.-seam);
      // torn away down by the door and at one join: the old newspaper under it, a white lip round the hole
      float tr=min(length(vec2((P.z-4.16)*1.2,(y-.16)*.62))-.17,length(vec2((P.z-2.44-.05*sin(y*17.))*1.7,(y-2.52)*.62))-.1)+(n2.r-.5)*.13+(n2.g-.5)*.035, hole=smoothstep(.003,-.003,tr); vec3 old=mix(vec3(.23,.19,.125),vec3(.09,.075,.055),smoothstep(.45,.62,n2.b)*step(.35,fract(y*62.))*.55+.25*n1.g); C=mix(C,old,hole); C=mix(C,vec3(.4,.36,.28),smoothstep(.009,.002,abs(tr-.004))*smoothstep(.4,.62,n2.b*.6+n1.g*.4)*.8); C*=1.-.35*hole*smoothstep(-.03,.0,tr); aBump+=.0022*(1.-hole)*exp(-max(0.,tr)*60.);
      aBump+=.0016*texture2D(uNz,vec2(q.x*.7,y*.23)).r; } // it never lay quite flat
    #endif
    #ifdef AGE_BEAD
    { float k=vMapUv.x*21.06-.05,i=floor(k),f=k-i; vec2 h=fract(sin(vec2(i*12.9898+4.,i*39.346))*43758.547); C*=mix(.8,1.13,h.x); C=mix(C,C*vec3(1.06,.97,.78),h.y*.6); // each board took the paint its own way and has shrunk by its own amount
      float g0=smoothstep(.055+.05*h.y,.02,min(f,1.-f)); C=mix(C,vec3(.03,.026,.02),g0*(.25+.65*h.x)*step(.25,h.y)); aBump-=.0015*g0; vec4 kn=texture2D(uNz,vec2(y*.37+h.x*7.,f*.07+h.y*5.));
      float ch=smoothstep(.665,.685,n2.r*.42+n2.g*.3+n1.g*.2+.1*kn.r+.09*exp(-max(0.,y)*5.)+.06*g0); C*=1.-.3*smoothstep(.63,.665,n2.r*.42+n2.g*.3+n1.g*.2+.1*kn.r+.09*exp(-max(0.,y)*5.)+.06*g0)*(1.-ch); C=mix(C,mix(vec3(.1,.07,.045),vec3(.22,.17,.11),fine),ch); aBump-=.0007*ch;
      float bk=smoothstep(.64,.7,kn.r)*smoothstep(.5,.1,abs(f-.5)); C=mix(C,C*vec3(.82,.7,.45),bk*.6); // resin has come through at the knots
      for(int n=0;n<3;n++){ float ny=(n==0?.31:n==1?1.24:2.31)+(h.x-.5)*.03; vec2 d=vec2((f-.5+(h.y-.5)*.3)*.071,y-ny); float m=length(d),rs=step(.35,fract(h.x*7.3+float(n)*.37)); C=mix(C,vec3(.11,.05,.022),rs*(.7*smoothstep(.0055,.002,m)+.55*smoothstep(.004,.0,abs(d.x+.002*(n2.r-.5)))*smoothstep(-.16*fract(h.y*9.1+float(n)*.3),.0,d.y)*step(d.y,0.))); C*=1.-.5*smoothstep(.0024,.0014,m); aBump-=.0006*smoothstep(.003,.0015,m); } }
    #endif
    #ifdef AGE_PLASTER
      float cr=texture2D(uNz,q*.37+n2.rg*.012).a*smoothstep(.5,.66,n1.r); C*=1.-cr*.34; aBump+=.003*texture2D(uNz,q*.6).g-.002*cr; 
      C=mix(C,vec3(.33,.3,.25),smoothstep(.775,.79,n2.r*.6+n1.g*.4)*.45*smoothstep(.45,.6,n1.r));
    #endif
    #ifdef AGE_WET
      R=mix(R,.32,.35*fine); g*=.8; C=mix(C,vec3(.03,.035,.02),smoothstep(.62,.8,br)*.4*exp(-min(y,top)*2.)); 
    #endif
    C=mix(C,grime,clamp(g,0.,.85)*.72); R+=g*.12;
    #ifdef AGE_LOG
      float un=n1.r-.5; C*=mix(.34,1.,smoothstep(-.05,1.15,top+un*1.5)); C*=1.-.45*exp(-max(0.,y-.05)*4.)*(.4+n1.g);
      float sm=0.; for(int i=0;i<3;i++){ vec3 k=i==0?vec3(12.1,1.9,8.9):i==1?vec3(.36,2.1,.37):vec3(6.48,2.1,5.93); vec3 d=(P-k)*vec3(1.,.55,1.); sm+=exp(-dot(d,d)*(i==0?.55:1.7)); } C=mix(C,vec3(.03,.026,.022),clamp(sm*(.45+1.1*br)*.8,0.,.8));
      float hz=zf?P.x:P.z,fz=floor((zf?P.z:P.x)*5.)*3.17+(zf?N.z:N.x)*1.3;
      { // where water has come down from the roof: a dark run with a pale tide on either side
        float k=hz/.83+fz,i=floor(k); vec2 h=aH2(i,fz),h3=aH2(i+.5,fz+3.); if(h.x<.3){ float cx=(k-i-.25-.5*h.y)*.83+(texture2D(uNz,vec2(y*.23+h.y,i*.17)).r-.5)*.13,wd=mix(.016,.075,h3.x*h3.x)*(.6+.8*texture2D(uNz,vec2(y*.5,h.x*9.)).r),e=abs(cx)/wd,ln2=smoothstep(mix(.5,2.6,h3.y),0.,top+.25*n2.b); float rn=smoothstep(1.08,.72,e+(fine-.5)*.35)*ln2; C=mix(C,C*vec3(.5,.42,.35),rn*.8); C=mix(C,C*1.25+vec3(.022,.021,.018),smoothstep(.26,.0,abs(e-1.12))*ln2*(.25+.6*fine)); } }
      { // nails, and the holes of nails; what was iron has run down the wood
        vec2 k=vec2(hz/.57+fz,y/.46+fz*.7),i=floor(k),h=aH2(i.x+fz,i.y),h3=aH2(i.x*1.7+3.,i.y+fz); if(h.x<.34){ vec2 d=(k-i-.2-.6*h3)*vec2(.57,.46); float iron=step(.13,h.x),m=length(d),rl=mix(.03,.24,h.y*h.y),sx=d.x+(texture2D(uNz,vec2(y*1.3,h.y*7.)).r-.5)*.012; float run=iron*smoothstep(.0065,.0,abs(sx))*smoothstep(-rl,-.004,d.y)*step(d.y,.002)*(.4+.8*n2.b); C=mix(C,vec3(.085,.034,.014)*(.6+.8*fine),clamp(run*.75+iron*exp(-m*130.)*.8,0.,.9)); C=mix(C,vec3(.012,.01,.009),smoothstep(.0034+.0014*iron,.002+.0014*iron,m)); aBump+=(iron*2.-1.)*.0011*smoothstep(.0045,.003,m); } }
      for(int i=0;i<${GHOST.length};i++){ vec4 k=aGh[i]; vec2 e=abs(zf?vec2(P.x-k.x,P.y-k.y):vec2(P.z-k.z,P.y-k.y)); float on=step(abs(zf?P.z-k.z:P.x-k.x),.07)*step(.01,k.w),s=max(e.x-k.w,e.y-k.w*1.3)+(fine-.5)*.012; C=mix(C,C*1.45+.008,on*smoothstep(.01,-.012,s)*.7); C*=1.-on*.4*smoothstep(.03,.0,abs(s))*fine; }
      float hd=0.; for(int i=0;i<${DOORS.length};i++){ vec3 d=P-vec3(aDr[i].x,1.12,aDr[i].y); hd+=exp(-(d.x*d.x+d.z*d.z)*26.-d.y*d.y*7.)*step(abs(zf?d.z:d.x),.2); } hd*=.35+1.1*n2.r; float sh=(P.z>4.2&&P.z<5.6?.55:.22)*exp(-pow((y-1.3+un*.3)*3.4,2.))*smoothstep(.4,.62,n1.b*.4+n2.r*.6); hd+=sh; C=mix(C,C*vec3(.36,.31,.26),clamp(hd,0.,.9)); R-=.08*clamp(hd,0.,1.);
      if(P.x>7.&&P.x<8.3&&P.z<4.2&&!zf){ float hh2=y-clamp((P.z-3.9)*.9,-2.7,0.), hb=exp(-pow((hh2-1.02+un*.35)*4.2,2.))*(.35+.9*n2.r)+.5*exp(-pow((hh2-.25)*4.,2.))*smoothstep(.45,.7,n2.b); C=mix(C,C*vec3(.38,.33,.28),clamp(hb,0.,.85)); float sk=smoothstep(.62,.7,texture2D(uNz,vec2(P.z*.3+y*.42,y*2.3-P.z*2.05)).b)*exp(-pow((hh2-.8)*1.8,2.)); C=mix(C,C*1.7+.02,sk*.45); R-=.1*clamp(hb,0.,1.); }
    #endif
    aAO*=(1.-.5*exp(-c*13.))*(1.-.45*exp(-top*13.))*(1.-.5*exp(-max(0.,y)*14.));
  }
  #endif

  #ifdef AGE_FLOOR
  if(N.y>.5&&P.y>-.1){ vec4 f=texture2D(uPlan,P.xz/vec2(13.,10.)); float wear=smoothstep(.38,.98,f.g+(br-.5)*.6+(fine-.5)*.3);
    #ifdef AGE_PLK
      { float id=vLg.y,al=vLg.z>.5?P.x:P.z,ac=(vLg.z>.5?P.z:P.x)-vLg.x*13.; vec4 nb=texture2D(uNz,vec2(al*.31+id*17.,ac*1.7+id*5.)); wear=clamp(smoothstep(.3,1.,f.g+(nb.r-.5)*.9+(fract(id*11.3)-.5)*.5+(fine-.5)*.3),0.,1.); C*=1.-.4*smoothstep(.6,.72,nb.r)*step(.55,fract(id*23.7)); C=mix(C,C*vec3(.5,.44,.38),smoothstep(.045,.02,length(vec2(fract(al*.43+id*7.)-.5,ac*2.2+(fract(id*31.)-.5)*.2)*vec2(2.3,1.)/2.2)+(nb.g-.5)*.05)*step(.72,fract(id*41.3))); } // one board drier, one with a ring from a pail
    #endif
    #ifdef AGE_TILE
      C*=1.-.22*wear*fine; C=mix(C,grime,(1.-wear)*smoothstep(.45,.8,fine*.5+br*.5)*.45); R=mix(R,R*.72,wear*.6);
    #else
      C=mix(C,mix(vec3(dot(C,vec3(.33)))*vec3(1.2,1.1,.98),C,.3)*1.42,wear*.8); C*=mix(.74,1.,wear); R=mix(R*.6,min(1.,R*.95+.05),wear);
      float sc=texture2D(uNz,vec2(P.x*.55+P.z*.12,P.z*1.9)).b*texture2D(uNz,P.zx*vec2(1.7,.4)).b; C*=1.-.5*smoothstep(.42,.55,sc)*(.3+wear); 
    #endif
    float dirt=clamp(f.a*(.25+1.1*fine)+smoothstep(.2,.7,f.r)*.5,0.,1.); C=mix(C,mix(grime,dust,.35*fine),dirt*.78); R+=dirt*.22;
    float pool=smoothstep(.62,.72,br)*(1.-wear)*.35; C*=1.-pool*.5;
    aAO*=(1.-.72*smoothstep(.05,.95,f.r))*(1.-.42*f.a);
  }
  #endif

  #ifdef AGE_CEIL
  { vec4 f=texture2D(uPlan,P.xz/vec2(13.,10.)); float s=f.b+(n1.r-.5)*.55+(n2.r-.5)*.25; float body=smoothstep(.32,.62,s),ring=smoothstep(.3,.36,s)*(1.-smoothstep(.36,.5,s));
    float s2=f.b*1.3+(n1.g-.5)*.4-.45; ring=max(ring,smoothstep(.2,.24,s2)*(1.-smoothstep(.24,.4,s2))*.7);
    C=mix(C,C*vec3(.78,.62,.42),body*.6); C=mix(C,stain,ring*.6); C=mix(C,vec3(.3,.27,.22),smoothstep(.66,.7,s+n2.g*.12)*.5);
    #ifndef AGE_PLK
    float cr=texture2D(uNz,q*.33+n2.rg*.01).a*smoothstep(.47,.6,n1.b*.4+n1.r*.6); C*=1.-cr*.5;
    #endif
    C=mix(C,vec3(dot(C,vec3(.3,.45,.25)))*vec3(1.09,1.,.88),.72); { float so=exp(-dot(P.xz-vec2(12.1,8.9),P.xz-vec2(12.1,8.9))*.38)+.8*exp(-dot(P.xz-vec2(.4,.4),P.xz-vec2(.4,.4))*1.4)+.8*exp(-dot(P.xz-vec2(6.45,5.95),P.xz-vec2(6.45,5.95))*1.4); C=mix(C,vec3(.03,.027,.024),clamp(so*(.4+.9*br),0.,.85)); }
    float g=f.a*(.25+.75*br); C=mix(C,grime,g*.75); C*=mix(vec3(1.),vec3(1.,.95,.84),.7); aAO*=1.-.4*f.a; }
  #endif

  #ifdef AGE_CELLAR
  if(P.y<-.1&&N.y<-.5) C=dot(C,vec3(.35,.5,.15))*vec3(1.2,1.,.76)*(.8+.5*n2.b); // pine boards over the damp: grey-brown, whatever the scan says
  if(P.y<-.2){ float b=P.y+2.7, damp=smoothstep(.45,.75,n1.r+.32*exp(-b*2.2)-.06);
    if(up<.5){ C=mix(C,C*vec3(.42,.42,.4),damp*.85); float salt=smoothstep(.5,.75,n2.r*.6+n1.g*.4)*smoothstep(.25,.6,b)*smoothstep(1.3,.6,b)*(1.-damp); C=mix(C,vec3(.3,.29,.265),salt*.3); C=mix(C,vec3(.035,.045,.022),smoothstep(.6,.85,n1.b*.5+n2.r*.5)*exp(-b*1.6)*.6); R=mix(R,.45,damp*.5); aAO*=(1.-.5*exp(-b*9.))*(1.-.4*exp(-max(0.,-.27-P.y)*7.)); }
    #ifdef AGE_NTV
    if(vLg.y>.5){ float s=smoothstep(.35,.95,vLg.z+(n2.r-.5)*.9+(fine-.5)*.35); C=mix(C*mix(.75,1.3,fract(vLg.y*7.3)),vec3(.1,.082,.057)*(.5+.8*fine),clamp(s+.5*smoothstep(.4,.7,n1.r),0.,1.)); R=1.; }
    #endif
    #if defined(AGE_NT)&&!defined(AGE_NTV)
    if(up>.5){ // trodden earth: brown whatever the scan says, pale and packed where people walk, black where coal was carried, grit everywhere
      float l=dot(C,vec3(.25,.5,.25)), g4=texture2D(uNz,P.xz*3.7+n2.rg*.05).g, g9=.5*texture2D(uNz,P.xz*1.93).r+.5*texture2D(uNz,vec2(P.x*.8-P.z*.6,P.x*.6+P.z*.8)*3.37+.4).g; vec2 s0=P.xz-vec2(7.65,.6),s1=P.xz-vec2(6.2,1.8),s2=P.xz-vec2(6.3,3.6),s3=P.xz-vec2(8.5,4.3); float wd=length(s0-vec2(-1.45,1.2)*clamp(dot(s0,vec2(-1.45,1.2))/3.54,0.,1.)); wd=min(wd,length(s1-vec2(.1,1.8)*clamp(dot(s1,vec2(.1,1.8))/3.25,0.,1.))); wd=min(wd,length(s2-vec2(2.2,.7)*clamp(dot(s2,vec2(2.2,.7))/5.33,0.,1.))); wd=min(wd,length(s3-vec2(2.,-1.7)*clamp(dot(s3,vec2(2.,-1.7))/6.89,0.,1.)));
      float tr=smoothstep(.75,.15,wd+(n1.r-.5)*.7), co=clamp(1.7*exp(-dot(P.xz-vec2(11.2,.9),P.xz-vec2(11.2,.9))*.9)*(.4+n1.g+n2.r*.5),0.,1.);
      C=clamp(l*3.1,.03,.26)*mix(vec3(1.12,.86,.56),vec3(1.02,.9,.7),n1.b)*mix(.5+.75*n1.r,1.05+.3*n2.r,tr); C*=mix(1.,.45+1.1*g4,.75*(1.-.55*tr)); C=mix(C,vec3(.2,.185,.155),smoothstep(.62,.72,g9)*.14*(1.-.5*tr)); C=mix(C,C*.4,smoothstep(.38,.3,g9)*.5); C=mix(C,vec3(.017,.016,.015)*(.6+g4),co*.9); R=mix(.97,.8,tr*.5);
      // flat stones sunk in it: the earth has crept over their edges and lies in every hollow
      vec4 fl=texture2D(uFl,vec2(P.x-3.95,P.z-.07)/vec2(8.1,5.58)); float in0=fl.r*.16-.04, ins=in0+(n2.r-.5)*.034+(g4-.5)*.016+(fine-.5)*.012, sid=fl.g*31.;
      vec2 sq=P.xz*mat2(cos(sid),sin(sid),-sin(sid),cos(sid)); float s1a=texture2D(uNz,sq*.83+sid).r, s2a=texture2D(uNz,sq*2.9+sid).g, vein=texture2D(uNz,sq*vec2(.5,2.1)+sid).b, crk=texture2D(uNz,sq*.61+sid*.3).a*smoothstep(.5,.62,s1a);
      float on=smoothstep(-.004,.016,ins), over=smoothstep(.47,.6,.5*s1a+.3*n1.g+.2*g4+.3*exp(-max(0.,ins)*26.)-.1); vec3 st=vec3(.135,.128,.115)*(.62+.5*s1a+.42*s2a)*mix(.82,1.18,fract(sid*3.7))*(.86+.28*vein); st=mix(st,vec3(.2,.19,.17),smoothstep(.66,.75,s2a)*.4); st*=1.-.55*crk;
      float gap=exp(-pow((ins+.004)/.0085,2.))*step(.02,fl.r); C*=1.-.42*gap*(.5+g4); C=mix(C,mix(st,C*.92,.18+.7*over),on); R=mix(R,.62+.25*over,on);
      float nr=1.-smoothstep(4.,8.,vViewPosition.z); aBump+=nr*(on*(1.-.75*over)*(.0075+.004*s1a+.0016*s2a-.002*crk)-.004*gap+.0026*g4*(1.-.5*on)+.004*g9*(1.-on)+.0012*fine); }
    #endif
    if(up>.5&&N.y>0.){ float e=min(min(P.x-4.,12.-P.x),min(P.z-.12,5.6-P.z)); float wet=smoothstep(.6,.68,br+.1*exp(-e*4.));
      #if defined(AGE_NT)&&!defined(AGE_NTV)
      wet=.75*smoothstep(.5,.78,br+.1*exp(-e*4.)); C*=1.-.5*max(damp*.6,wet); R=mix(R,.5,wet);
      #else
      C=mix(C,C*.5,max(damp*.5,wet*.85)); R=mix(R,.13,wet*.9);
      #endif
       C=mix(C,grime,exp(-e*7.)*(.3+.6*fine)*.8); aAO*=1.-.55*exp(-e*9.); }
  }
  #endif

  #ifdef AGE_WOOD
  { float g=exp(-max(0.,y)*9.)*step(-.05,y)*(.2+.8*fine)*.6+smoothstep(.5,.78,br)*.14; float hand=exp(-pow((y-1.05)*2.6,2.))*smoothstep(.42,.72,n2.r); g+=hand*.24;
    #ifdef AGE_DOOR
      vec2 k=vec2(abs(P.x)-.79,y-1.); g+=exp(-(k.x*k.x*70.+k.y*k.y*16.))*(.45+.55*fine)*.95; g+=exp(-pow((abs(P.x)-.815)*22.,2.))*.35*fine; g+=smoothstep(.3,.02,y)*smoothstep(.4,.7,n2.b)*.4;
    #endif
    #ifdef AGE_PAINT
      float chip=smoothstep(.69,.705,n2.r*.5+n2.g*.32+n1.g*.18+.075*exp(-max(0.,y-.1)*7.)*step(0.,y)); vec3 bare=mix(vec3(.13,.082,.045),vec3(.24,.17,.1),fine); C=mix(C,bare,chip); R=mix(R,.85,chip); C*=1.-.35*smoothstep(.655,.69,n2.r*.5+n2.g*.32+n1.g*.18)*(1.-chip);
    #endif
    if(N.y>.7){ float d=(.2+.42*br)*(1.-.6*smoothstep(.55,.75,n2.r)); C=mix(C,dust,d); R=mix(R,.92,d*1.6); }
    C=mix(C,grime,clamp(g,0.,.9)*.7); R+=g*.15; }
  #endif

  #ifdef AGE_FLAT
  { float g=smoothstep(.5,.85,br)*.22+exp(-max(0.,y)*8.)*step(-.05,y)*.4*fine; C*=mix(.82,1.06,br); C=mix(C,grime,g*.7); R+=(fine-.5)*.22+.06+g*.2; if(N.y>.75){ float d=.12+.34*br*smoothstep(.3,.6,n2.r); C=mix(C,dust*.55,d*(1.-metalnessFactorA)); R=mix(R,.85,d*1.6); } 
    #ifdef AGE_RUST
      // rust starts where the enamel is thin or water stands: door edges, the gap between the doors, under the handles, the foot; from there it runs
      float ex=A.z>A.x?min(P.x-9.585,10.275-P.x):min(abs(P.z-6.2),.2), es=min(abs(y-1.127),abs(y-1.62)), eb=max(0.,y-.08), hx=A.z>A.x?exp(-abs(P.x-9.645)*42.):0., hy=max(smoothstep(.1,.0,1.2-y)*step(y,1.2),smoothstep(.2,.0,.8-y)*step(y,.8))+.7*exp(-abs(y-1.41)*60.)+.7*exp(-abs(y-1.05)*60.);
      float st=texture2D(uNz,vec2(y*.07+.2,(P.x+P.z)*1.3)).b, r=n2.r*.45+n1.g*.3+n2.g*.25, src=.5*exp(-eb*7.)+.3*exp(-ex*55.)*smoothstep(.4,.7,n1.r+.12)+step(A.x,A.z)*(.42*exp(-max(0.,1.127-y)*16.)*step(y,1.13)*smoothstep(.45,.75,st)+.25*exp(-es*70.))+.5*hx*hy; float v=r*.62+src*(.35+.8*st);
      float halo=smoothstep(.44,.72,v), ru=smoothstep(.6,.78,v+(fine-.5)*.12), core=smoothstep(.76,.88,v+(fine-.5)*.2); C=mix(C,C*vec3(.84,.63,.36),halo*.75); C=mix(C,mix(vec3(.17,.075,.03),vec3(.1,.036,.016),n2.g),ru*.88); C=mix(C,vec3(.035,.022,.016),core*.7); R=mix(R,.92,ru); C*=mix(vec3(1.),vec3(1.,.93,.74),.5+.4*n1.r); C=mix(C,C*vec3(.55,.48,.38),.7*exp(-dot(vec2(P.x-9.7,(y-1.22)*.45),vec2(P.x-9.7,(y-1.22)*.45))*90.)*step(A.x,A.z)*(.4+.8*n2.r));
    #endif
  }
  #endif

  #ifdef AGE_CLOTH
  { C*=mix(.86,1.05,n1.g); C=mix(C,C*vec3(.72,.6,.42),smoothstep(.56,.72,br)*.45);
    #if !defined(AGE_THIN)&&defined(USE_MAP)
      { vec2 cu=vMapUv*.42; vec4 w0=texture2D(uNz,cu+vec2(P.y*.05,.2)); float r0=1.-abs(2.*w0.r-1.),am=smoothstep(.05,.14,P.y+(P.y<-.2?2.7:0.))*(1.-smoothstep(3.,7.,vViewPosition.z))*smoothstep(.4,.7,n1.r); r0*=r0; r0*=r0; r0*=r0;
      #ifdef AGE_TABLE
      am*=.75;
      #endif
      aBump+=.0022*r0*am; C*=1.-.08*(1.-r0)*am; }
    #endif
    float d=N.y>.6?.12*br:0.; C=mix(C,dust,d);
    #ifdef AGE_MOULD
      float mo=smoothstep(.95,.36,y)*.5+n2.r*.5+n1.g*.25; C=mix(C,vec3(.05,.055,.035),smoothstep(.72,.95,mo)*.6); C*=vec3(1.,.96,.84); R=min(R,.6);
    #endif
    #ifdef AGE_THIN
      { vec2 cv=vMapUv/2.2; float s1=texture2D(uNz,vec2(P.y*.1,cv.x*.62)).b, s2=texture2D(uNz,vec2(P.y*.05+.3,cv.x*.21+.1)).b, lo=exp(-cv.y*2.6); C*=mix(vec3(1.),vec3(.7,.55,.37),clamp(smoothstep(.5,.74,s1)*(.3+.7*lo)+.6*smoothstep(.5,.7,s2)*(1.-.5*lo),0.,1.)*.7); C*=mix(vec3(1.),vec3(.62,.52,.4),smoothstep(.16,.0,cv.y+(n2.r-.5)*.16)*.65); C*=.88+.24*fine;
        aHem=smoothstep(.049,.046,cv.y); C*=1.-.2*aHem; float nr=1.-smoothstep(1.2,2.8,vViewPosition.z); C*=1.-.45*nr*smoothstep(.0013,.0005,abs(cv.y-.0445))*smoothstep(.35,.5,abs(fract(cv.x*170.)-.5)*2.); aBump-=.0012*exp(-pow((cv.y-.0445)/.0018,2.));
        float w0=texture2D(uNz,cv*vec2(1.1,.5)+.2).r, r0=1.-abs(2.*w0-1.); aBump+=.0035*r0*r0*r0*(1.-smoothstep(3.,6.,vViewPosition.z)); }
    #endif
    #ifdef AGE_TABLE
      { // woven check, blue once; the yarns show close by
        vec2 m=vMapUv*.8+(vec2(n2.r,n2.g)-.5)*.0035, c=abs(fract(m/.058)-.5), bb=smoothstep(.262,.238,c), th=step(abs(fract(m/.058+.5)-.5),vec2(.03)); float k=(bb.x+bb.y)*.5; vec2 y=fract(m/.0021); float nw=1.-smoothstep(.00035,.0011,max(length(dFdx(m)),length(dFdy(m)))), tw=step(.5,fract((floor(m.x/.0021)+floor(m.y/.0021))*.5)); k=mix(k,mix(bb.x,bb.y,tw),nw*.75); k=max(k,.6*max(th.x,th.y)*(1.-k));
        float fade=.62+.5*smoothstep(.7,.35,n1.r*.6+n2.b*.4); C*=mix(vec3(1.06,1.02,.95),vec3(.3,.37,.5),clamp(k*fade,0.,1.)*.8); C*=1.-nw*.3*(1.-smoothstep(0.,.35,min(min(y.x,1.-y.x),min(y.y,1.-y.y)))); aBump+=nw*.0004*tw;
        vec2 cp=P.xz/.021, cs=aH3(floor(cp)), co=(fract(cp)-.2-.6*cs)*.021; float cr=smoothstep(.0015,.0008,length(co*vec2(1.,.7+cs.y))-.0012*cs.x)*step(.86,fract(cs.x*7.7+cs.y*3.1))*step(.5,N.y); C=mix(C,vec3(.2,.13,.065)*(.6+.8*cs.y),cr); aBump+=.0012*cr; }
      C*=aStand(P.xz)*step(.5,N.y)+step(N.y,.5);
      C*=vec3(.74,.66,.5)*mix(.78,1.12,br); { vec2 s0=P.xz-vec2(9.95,7.75),s1=P.xz-vec2(10.75,7.35),s2=P.xz-vec2(9.5,7.2); float st=smoothstep(.05,.0,abs(length(s0*vec2(1.,1.5))-.13+(n2.r-.5)*.12)-.004)*.55+smoothstep(.16,.02,length(s1)+(n2.r-.5)*.2)*.7+smoothstep(.1,.0,length(s2)+(n2.g-.5)*.12)*.6+smoothstep(.56,.7,n1.r*.5+n2.b*.5)*.5; C=mix(C,C*vec3(.55,.36,.17),clamp(st,0.,1.)*.75); C*=1.-.3*smoothstep(.62,.8,n2.r)*fine; }
      float cx=abs(fract(P.x*2.05+.3)-.5),cz=abs(fract(P.z*3.2+.13)-.5); C*=1.-.24*(smoothstep(.016,.0,cx)+smoothstep(.024,.0,cz))*(.5+fine)*step(.5,N.y); float ring=length(P.xz-vec2(10.02,7.33)); C=mix(C,vec3(.13,.07,.035),smoothstep(.006,.0,abs(ring-.043+n2.r*.004))*.5*fine); ring=length(P.xz-vec2(10.93,7.6)); C=mix(C,vec3(.16,.08,.04),smoothstep(.11,.03,ring+n2.r*.07)*.45);
    #endif
  }
  #endif

  #ifdef AGE_PROP
  { float d=smoothstep(.72,.97,N.y)*(.12+.34*br)*(P.y<-.2?1.5:1.); d*=1.-smoothstep(.55,.75,texture2D(uNz,q*.43).b)*.6; C=mix(C,dust*.92,min(.6,d)); R=mix(R,.93,min(1.,d*1.7)); float base=P.y<-.2?P.y+2.7:P.y; C=mix(C,grime,exp(-max(0.,base)*11.)*(.25+.6*fine)*.6); C*=mix(.85,1.06,br); aAO*=1.-.45*exp(-max(0.,base)*16.);
    #ifdef AGE_CHIP
      float cv=length(fwidth(vAN))/max(1e-4,length(fwidth(P))), ho=max(max(exp(-pow((base-.93)*9.,2.)),exp(-pow((base-.4)*12.,2.))*step(.5,N.y)),exp(-base*9.)); float cz=n2.r*.42+n2.g*.33+n1.g*.25+.2*smoothstep(12.,90.,cv)+.13*ho; float ch=smoothstep(.66,.685,cz); C*=1.-.4*smoothstep(.6,.66,cz)*(1.-ch); C=mix(C,mix(vec3(.12,.08,.05),vec3(.26,.19,.12),fine),ch); C=mix(C,grime,ho*(.2+.5*n1.r)*.5); R=mix(R,.85,ch);
    #endif
    #ifdef AGE_DESK
    if(N.y>.7&&P.y>.74){ // gone through to the wood where the arms lay, scored, ringed, inked; dust everywhere but there
      vec2 p=P.xz; float gr=texture2D(uNz,vec2(p.x*.5,p.y*6.)).b, gf=texture2D(uNz,vec2(p.x*2.1+.3,p.y*19.)).b, bd=abs(fract((p.y-.14)/.193)-.5), arm=exp(-pow((p.y-1.05)*5.,2.))*(.55+.6*exp(-pow((p.x-10.55)*1.5,2.))), wr=smoothstep(.52,.6,n2.r*.4+n2.g*.22+gr*.28+arm*.3-.03);
      C*=.75+.4*gr; vec3 wd=vec3(.2,.13,.075)*(.45+.65*gr+.45*gf); C=mix(C,vec3(dot(C,vec3(.33)))*vec3(1.02,1.,.9),.55); C*=1.-.35*smoothstep(.49,.515,n2.r*.4+n2.g*.22+gr*.28+arm*.3-.03)*(1.-wr); C=mix(C,wd,wr*.92); C*=1.-.7*smoothstep(.488,.494,bd);
      float sc=0.; for(int i=0;i<9;i++){ vec2 h=aH3(vec2(float(i),7.)),g=aH3(vec2(float(i),21.)); float a=(g.x-.5)*2.4+(i>6?1.2:0.); vec2 d=p-vec2(9.65+1.85*h.x,.3+.75*h.y); float l=d.x*cos(a)+d.y*sin(a), w=-d.x*sin(a)+d.y*cos(a)+.012*l*l*8.*(g.y-.5); sc=max(sc,smoothstep(.0011,.0003,abs(w))*smoothstep(.02+.17*g.y,.0,abs(l))); }
      C=mix(C,vec3(.24,.19,.13),sc*.6*(1.-wr)); C=mix(C,C*.4,sc*wr); aBump-=.0006*sc; aBump-=.0014*smoothstep(.486,.496,bd); aBump-=.0005*wr;
      float rg=aRing(p,vec2(10.02,.76),.041,n2.r)+aRing(p,vec2(10.07,.79),.041,n2.g)+aRing(p,vec2(11.12,.93),.039,n1.g)+aRing(p,vec2(10.9,.36),.045,n2.r); C=mix(C,vec3(.075,.045,.025),min(1.,rg)*.65); float ink=smoothstep(.034,.026,length((p-vec2(10.2,.62))*vec2(1.,1.5))+(n2.r-.5)*.03); C=mix(C,vec3(.022,.024,.04),ink*.8);
      C*=1.-.3*smoothstep(.6,.72,n1.r*.6+n2.r*.4); C=mix(C,dust*.8,(.16+.3*br)*(1.-.8*min(1.,arm*1.3))*(.7+.5*fine)); R=mix(.88,.62,wr*.6); C*=aStand(p); }
    #endif
    #ifdef AGE_CARD
    C*=mix(.7,1.12,n1.r); C=mix(C,C*vec3(.5,.43,.36),smoothstep(.2,.02,base+(n1.r-.5)*.3)*.7); C=mix(C,C*vec3(.62,.52,.42),smoothstep(.53,.6,n1.g*.5+n2.r*.5)*.6); C*=1.-.35*smoothstep(.6,.7,n2.b)*fine;
    #endif
    #ifdef AGE_MUD
    { float mh=base-.01-.16*n1.g-.17*(n2.r-.35), md=smoothstep(.03,-.02,mh)*smoothstep(.2,.55,n2.b*.6+n2.g*.4), sp=smoothstep(.67,.72,n2.r*.6+n2.g*.4)*smoothstep(.34,.1,base); C=mix(vec3(dot(C,vec3(.33))),C,.62); C*=.5+.25*n1.r; C=mix(C,C*1.5+.006,smoothstep(.6,.8,n2.b*.5+n1.g*.5)*.5); C=mix(C,mix(vec3(.04,.03,.02),vec3(.085,.066,.046),n2.g),max(md,sp*.8)); R=mix(max(R,.42),.96,max(md,sp)); }
    #endif
    #ifdef AGE_DULL
      R=max(R,.4+.3*n2.r); C*=.45;
    #endif
  }
  #endif

  #ifdef AGE_GLASS
  { // every pane has its own dirt: dust in the corners and along the putty, dried drips, an arc where somebody wiped, fly spots
    float id=floor(vMapUvA.x); vec2 m=vec2(fract(vMapUvA.x),vMapUvA.y)*vec2(.42,.36), h=aG(vec2(id,3.7)), h2=aG(vec2(id,9.1)); float sx=min(m.x,.42-m.x);
    float film=.025+.075*smoothstep(.3,.75,br)*mix(.5,1.3,h2.y)+.025*fine;
    float edge=.75*exp(-m.y*34.)+.4*exp(-sx*85.)+.3*exp(-(.36-m.y)*80.)+.8*exp(-length(vec2(sx,m.y))*24.)+.35*exp(-length(vec2(sx,.36-m.y))*32.); film+=.62*edge*(.25+.6*fine+.5*n2.r);
    vec2 c=h2.x>.9?vec2(mix(-.03,.45,h.x),.46+.12*h.y):vec2(mix(-.2,.6,h.x),-.04-.25*h.y); float r=length(m-c), r2=r+(n2.r-.5)*.035, on=step(.74,h2.x)*(.25+.6*h2.y)*smoothstep(.3,.6,n1.r+.15), st=texture2D(uNz,vec2(r*1.7+id*.37,.11*id+r*.05)).g, ro=mix(.24,.44,h.y), arc=smoothstep(ro*.55,ro*.7,r2)*smoothstep(ro+.012,ro-.02,r2)*on; film*=1.-.6*arc*(.35+1.1*st); film+=on*.022*exp(-pow((r2-ro)*120.,2.))*(.2+fine)*n2.g*2.;
    for(int k=0;k<2;k++){ float w=k==0?.034:.019, cx=m.x/w+id*7.31+float(k)*3.3, ci=floor(cx); vec2 a=aG(vec2(ci,id+float(k)*17.)), b=aG(vec2(id+5.,ci+float(k)*31.)); if(a.x<.5) continue;
      float top=.36*(.35+.75*a.y), len=.02+.26*b.x*b.x*b.x+.03*b.y, d=abs((fract(cx)-.25-.5*b.y)*w+.0022*(texture2D(uNz,vec2(m.y*.9,ci*.13+id*.07)).r-.5)*4.), wd=.0006+.0011*b.y, t=(top-m.y)/len;
      film+=.085*smoothstep(wd*1.8,wd*.3,d)*smoothstep(0.,.25,t)*step(t,1.)*(.35+.8*fine)+.11*smoothstep(wd*2.3,wd*.8,length(vec2(d,(m.y-top+len)*.6))); }
    if(h.x>.8) film+=.02*(n1.g-.35)*sin(length(m-vec2(.6,h.y*.4))*61.+n1.r*19.+n2.r*5.+sin(m.y*17.+h.y*6.)*2.); // old cylinder glass
    float drops=0.; for(int k=0;k<2;k++){ float z=k==0?.021:.0125; vec2 c1=m/z+id*(3.1+float(k)*2.7), i1=floor(c1), e1=aG(i1+id+float(k)*9.), e2=aG(i1*1.3+id+5.); if(e1.x<.5) continue; float r1=z*(.09+.22*e2.x*e2.x), q1=length((fract(c1)-.32-.36*e2)*z*vec2(1.,.8+.3*e1.y))+(n2.g-.5)*.0009; drops=max(drops,(smoothstep(r1,r1*.82,q1)*.28+.72*smoothstep(r1*.3,.0,abs(q1-r1*.88)))*(.35+.65*e1.y)); } // rain that dried where it hung: a grey rim round a paler middle
    float rimd=.22+.78*clamp(edge*1.5+smoothstep(.45,.7,n1.r)*.5,0.,1.); film+=.42*drops*rimd;
    vec2 f=m/.03+id*13.; vec2 v=aG(floor(f)+id), v2=aG(floor(f)*1.7+id+4.); float fr=.0005+.0008*v2.x, fly=smoothstep(fr,fr*.55,length((fract(f)-.25-.5*v2)*.03))*step(.8-.25*smoothstep(.2,.36,m.y),v.x);
    float a=clamp(film,.02,.66); C=mix(mix(mix(vec3(.30,.285,.24),vec3(.41,.40,.37),fine),vec3(.07,.062,.05),clamp(edge*1.1+drops*(.5+rimd),0.,.93)),vec3(.03,.026,.02),fly); a=max(a,fly*.75); diffuseColor.a=a; R=1.; aHaze=a*(1.-.8*fly); }
  #endif
  { float lo=mix(.03,.008,aCrk), lC=dot(C,vec3(.3,.59,.11));
  #ifdef AGE_WD
    float nl=lC+lo*.42*exp(-lC/(lo*.8)); C=max(C,0.)*nl/max(lC,.004);
  #else
    C=max(C,0.)*max(1.,lo/max(lC,.004)); C=mix(vec3(max(lC,lo)),C,.92);
  #endif
  } // nothing is blacker than soot, but dark wood keeps its colour
  diffuseColor.rgb=clamp(C,.004,.8); roughnessFactor=clamp(R,.07,1.);
}
`;
// axe marks and cracks bend the light as well as darken
const BUMP = `
#if defined(AGE_DATA)||defined(AGE_CLOTH)||defined(AGE_OVEN)||defined(AGE_PLASTER)||defined(AGE_NT)||defined(AGE_DESK)||defined(AGE_WD)||defined(AGE_PAPER)||defined(AGE_BEAD)
{ vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1)*faceDirection; vec3 g=sign(dt)*((dFdx(aBump)+aDH.x)*r1+(dFdy(aBump)+aDH.y)*r2); normal=normalize(abs(dt)*normal-g); }
#endif
`;
// Dirty glass has no mirror glint from lamps; the film on it glows from light on either side instead.
const GLASS_LIGHT = `
#ifdef AGE_GLASS
void RE_Direct_Film(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
  float k=.35+.65*abs(dot(geometryNormal,directLight.direction)); reflectedLight.directDiffuse+=k*.3*directLight.color*BRDF_Lambert(material.diffuseColor); }
#undef RE_Direct
#define RE_Direct RE_Direct_Film
#endif
#ifdef AGE_THIN
// thin old cotton: light from behind comes through, softer and yellower
void RE_Direct_Thin(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
  RE_Direct_Physical(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); reflectedLight.directDiffuse+=saturate(-dot(geometryNormal,directLight.direction)*.8+.2)*(.2-.12*aHem)*vec3(1.,.93,.82)*directLight.color*BRDF_Lambert(material.diffuseColor); }
#undef RE_Direct
#define RE_Direct RE_Direct_Thin
#endif
`;

// flagstones trodden into the cellar floor: R how far inside a stone (0.25 = its edge, 0.16 m to the unit), G which stone
const FW = 832, FH = 576; // over x 3.95-12.05, z 0.07-5.65
function flagTexture() { const t = new THREE.DataTexture(new Uint8Array(FW * FH * 4), FW, FH); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
export function bakeFlags(list) {
  const t = ageShared().fl.value, d = t.image.data; for (const [cx, cz, r] of list) {
    const id = 20 + rnd() * 230, n = 5 + Math.floor(rnd() * 3), a0 = rnd() * 6.28, st = 0.8 + rnd() * 0.5, sides = Array.from({ length: n }, (_, i) => { const a = a0 + (i + (rnd() - 0.5) * 0.5) / n * 6.283; return [Math.cos(a), Math.sin(a), r * (0.72 + rnd() * 0.42)]; }), p1 = rnd() * 9, R2 = r * 1.9;
    for (let j = Math.max(0, Math.floor((cz - R2 - 0.07) / 5.58 * FH)); j < Math.min(FH, (cz + R2 - 0.07) / 5.58 * FH); j++) for (let i = Math.max(0, Math.floor((cx - R2 - 3.95) / 8.1 * FW)); i < Math.min(FW, (cx + R2 - 3.95) / 8.1 * FW); i++) {
      let x = (i + 0.5) / FW * 8.1 + 3.95 - cx, z = ((j + 0.5) / FH * 5.58 + 0.07 - cz) * st; x += 0.012 * Math.sin(z * 31 + p1) + 0.006 * Math.sin(z * 77 + p1 * 3); z += 0.012 * Math.sin(x * 27 + p1 * 2) + 0.006 * Math.sin(x * 69 + p1); let s = 0; for (const [nx, nz, e] of sides) s += Math.exp((x * nx + z * nz - e) * 38);
      const v = (0.25 - Math.log(s) / 38 / 0.16) * 255, o = (j * FW + i) * 4; if (v > d[o]) { d[o] = Math.min(255, v); d[o + 1] = id; }
    }
  } t.needsUpdate = true;
}
let shared = null;
export const ageShared = () => shared ??= { wd: { value: null }, fl: { value: flagTexture() }, ct: { value: Array.from({ length: 24 }, () => new THREE.Vector3(0, 0, 0)) }, nz: { value: noiseTexture() }, plan: { value: planTexture() } };
// LOG and PLK take the vertex colour as data: across the log (0-1) or the board's middle / 13 m, number of the piece, end grain or direction
// kinds: any of LOG LIME RED PLK OVEN WALL PLASTER WET FLOOR TILE CEIL CELLAR WOOD DOOR PAINT FLAT RUST CLOTH MOULD TABLE PROP DULL GLASS
export function age(m, kinds) {
  const U = ageShared(), before = m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile ? null : m.onBeforeCompile, K = kinds.split(' '), plan = K.includes('FLOOR') || K.includes('CEIL'), world = K.includes('PROP'), glass = K.includes('GLASS'), data = K.includes('LOG') || K.includes('PLK') || K.includes('NTV'); if (data) K.push('DATA');
  m.defines = { ...m.defines }; for (const k of K) m.defines['AGE_' + k] = ''; if (plan) m.defines.AGE_PLAN = '';
  if (K.includes('WD')) { m.normalMap = m.roughnessMap = m.aoMap = null; m.defines.AGE_WT = m.userData.tile.toFixed(3); } // height and roughness come with the wood
  if (m.aoMap && m.aoMap === m.roughnessMap) m.aoMap = null; // the packed texture is read once, for both
  m.onBeforeCompile = function (s, r) {
    before?.call(this, s, r); s.uniforms.uNz = U.nz; if (K.includes('WD')) { s.uniforms.uWd = U.wd; s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', ''); } if (K.includes('NT') && K.includes('CELLAR')) s.uniforms.uFl = U.fl; if (K.includes('TABLE') || K.includes('DESK')) s.uniforms.uCt = U.ct; if (plan) s.uniforms.uPlan = U.plan;
    s.vertexShader = `varying vec3 vAP; varying vec3 vAN; varying vec2 vOff;${glass ? ' varying vec2 vMapUvA;' : ''}${data ? ' attribute vec3 color; varying vec3 vLg;' : ''}\n` + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (world ? 'vAP=(modelMatrix*vec4(position,1.)).xyz; vAN=normalize(mat3(modelMatrix)*normal);' : 'vAP=position; vAN=normal;') + ' vOff=floor(modelMatrix[3].xz*3.7+.31)*vec2(.37,.53);' + (glass ? ' vMapUvA=uv;' : '') + (data ? ' vLg=color;' : ''));
    if (K.includes('NT') || K.includes('NTV') || (K.includes('LOG') && !K.includes('WD')) || K.includes('PAPER')) for (const [c, a] of [['map_fragment', 'texture2D( map,'], ['normal_fragment_maps', 'texture2D( normalMap,'], ['roughnessmap_fragment', 'texture2D( roughnessMap,']]) s.fragmentShader = s.fragmentShader.replace(`#include <${c}>`, `#include <${c}>`.replace(`#include <${c}>`, THREE.ShaderChunk[c].replaceAll(a, a.replace('texture2D', 'aNT')) + `\n//${c}\n`));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + 'varying vec2 vOff;\n' + (glass ? 'varying vec2 vMapUvA;' : '') + FRAG_HEAD)
      .replace(/#include <roughnessmap_fragment>|\/\/roughnessmap_fragment\n/, t => (t[0] === '#' ? t + '\n' : '\n') + (K.includes('FLAT') ? 'float metalnessFactorA=metalness;\n' : '') + FRAG)
      .replace(/#include <normal_fragment_maps>|\/\/normal_fragment_maps\n/, t => (t[0] === '#' ? t + '\n' : '\n') + (data || ['CLOTH', 'OVEN', 'PLASTER', 'NT', 'DESK', 'WD', 'PAPER', 'BEAD'].some(k => K.includes(k)) ? BUMP : ''))
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + GLASS_LIGHT)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n reflectedLight.indirectDiffuse*=aAO; reflectedLight.indirectSpecular*=${glass ? '.0' : 'aAO*aAO'};`);
  };
  const key = (before ? before.toString() : '') + '|age' + (world ? 'w' : '') + (plan ? 'p' : '') + (glass ? 'g' : '') + (data ? 'd' : '') + (K.includes('CLOTH') ? 'c' : '') + (K.includes('TABLE') ? 't' : '') + (K.includes('DESK') ? 'k' : '') + (K.includes('CELLAR') ? 'e' : '') + (K.includes('LOG') ? 'l' : '') + (K.includes('WD') ? 'W' : '') + (K.includes('PAPER') ? 'P' : '') + (K.includes('BEAD') ? 'B' : '') + (K.includes('NT') ? 'n' : '') + (K.includes('NTV') ? 'v' : '') + (K.includes('OVEN') || K.includes('PLASTER') ? 'b' : ''); m.customProgramCacheKey = () => key; return m;
}
