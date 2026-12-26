// Every surface of the seventh floor, painted on the graphics card while the game loads: nothing to download, and sharp from 30 cm.
// A surface is one function S(uv) in GLSL that tells colour, height (in mm) and roughness; from it come three pictures (colour, normal, roughness).
// props.js may paint its own the same way: await paintSurface({ size, metres, body }) -> { map, normalMap, roughnessMap }, canvases ready for a MeshStandardMaterial.
import * as THREE from 'three';
import * as P from './plan.js';

const LIB = /* glsl */`#version 300 es
precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform int uMode; uniform float uTexel;   // uTexel: mm per pixel
#define PI 3.14159265
uint hu(uvec3 v){ v = v*1664525u+1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v.x^v.z; }
float hs(ivec2 i, int s){ return float(hu(uvec3(uint(i.x+4096), uint(i.y+4096), uint(s+77)))>>8u)/16777216.; }
vec2 hs2(ivec2 i, int s){ return vec2(hs(i,s), hs(i,s+501)); }
ivec2 wr(ivec2 i, ivec2 n){ return ((i%n)+n)%n; }
float vn(vec2 p, ivec2 n, int s){ ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hs(wr(i,n),s), hs(wr(i+ivec2(1,0),n),s), f.x), mix(hs(wr(i+ivec2(0,1),n),s), hs(wr(i+ivec2(1,1),n),s), f.x), f.y); }
// tileable clouds: uv 0..1, first grid, how many octaves
float fb(vec2 u, ivec2 n, int oc, int s){ float a = .5, t = 0., w = 0.; for(int i = 0; i < oc; i++){ t += a*vn(u*vec2(n), n, s+i*13); w += a; a *= .5; n *= 2; } return t/w; }
// cells: nearest, second nearest, a number of its own
vec3 vo(vec2 u, ivec2 n, int s){ vec2 p = u*vec2(n); ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float a = 9., b = 9., id = 0.; for(int y = -1; y <= 1; y++) for(int x = -1; x <= 1; x++){ ivec2 g = ivec2(x,y), k = wr(i+g,n); vec2 r = vec2(g)+hs2(k,s)-f; float d = dot(r,r); if(d < a){ b = a; a = d; id = hs(k,s+9); } else b = min(b,d); } return vec3(sqrt(a), sqrt(b), id); }
vec3 C(float r, float g, float b){ return vec3(r,g,b)/255.; }
float sat(float x){ return clamp(x,0.,1.); }
// sliced veneer, leaves of 20 cm laid side by side: 0 pale .. 1 dark. m: metres, n: the size of the picture in metres
float veneer(vec2 m, float n, float leaf, float ring, int s, out float pore){
  float l = floor(m.x/leaf), x = fract(m.x/leaf); if(mod(l,2.) > .5) x = 1.-x; x = (x-.5)*leaf; float y = m.y/n; int k = int(mod(l, floor(n/leaf+.5)));
  float dr = .016+.05*vn(vec2(float(k/2), y*2.), ivec2(64,2), s)+.022*sin(6.2832*y+float(k/3)), wob = (vn(vec2(x*30.+7., y*7.), ivec2(99,7), s+1)-.5)*.012+(vn(vec2(x*90.+3., y*26.), ivec2(99,26), s+2)-.5)*.0022;
  float d = length(vec2(x+(hs(ivec2(k/2,3),s)-.5)*.05+.02*(vn(vec2(1.5,y*3.),ivec2(9,3),s+3)-.5), dr))+wob, r = d*ring, c = fract(r), v = smoothstep(.1,.95,c)*smoothstep(1.,.95,c)*(.45+.55*hs(ivec2(int(floor(r)),1),s+4));
  pore = smoothstep(.70,.86, vn(vec2(m.x*1150., m.y*46.), ivec2(int(n*1150.),int(n*46.)), s+5)); float st = fb(vec2(m.x,y*.5)*vec2(1./n,2.), ivec2(int(n*70.),3), 3, s+6);
  return sat(.55*v+.5*st+.16*(hs(ivec2(k,5),s)-.5)+.12*pore);
}
// what crawled into a lamp and stayed there
float fly(vec2 m, vec2 at, float a, float s){ vec2 d = (m-at)/s; d = vec2(d.x*cos(a)+d.y*sin(a), d.y*cos(a)-d.x*sin(a)); float b = smoothstep(1.,.75,length(d/vec2(3.2,1.3))), w = smoothstep(1.,.85,length((d-vec2(-1.2,1.5))/vec2(2.4,.9)))*.45+smoothstep(1.,.85,length((d-vec2(-1.2,-1.5))/vec2(2.4,.9)))*.45, l = smoothstep(.35,.1,abs(d.x-.4*sin(d.y*2.)))*step(abs(d.y),2.8)*.6; return max(max(b,w),l); }
float bugs(vec2 u){ vec2 m = u*vec2(1200.,600.); float k = 0.; for(int i = 0; i < 15; i++){ vec2 q = hs2(ivec2(i,2),31); vec2 at = i < 9 ? vec2(600.,300.)+(q-.5)*vec2(760.,260.)*(.35+hs(ivec2(i,3),32)) : vec2(40.+1120.*q.x, q.y > .5 ? 30. : 572.); k = max(k, fly(m, at, 6.28*hs(ivec2(i,4),33), .75+1.1*pow(hs(ivec2(i,5),34),2.))); } return k; }
`;
const TAIL = /* glsl */`
void main(){ vec3 c; float h, r; vec2 u = vUv; S(u, c, h, r); if(uMode == 0) o = vec4(c, 1.); else if(uMode == 2) o = vec4(1., clamp(r,0.,1.), 1., 1.);
  else { float e = 1./uTexelN; float hx, hy, r2; vec3 c2; S(u+vec2(e,0.), c2, hx, r2); S(u+vec2(0.,e), c2, hy, r2); vec3 n = normalize(vec3(h-hx, h-hy, uTexel)); o = vec4(n*.5+.5, 1.); } }`;

// metres: how much of the building one picture covers
export const SURFACES = {
  // carpet tiles 50 x 50, low loop, laid quarter-turned
  carpet: { size: 2048, metres: 2, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ vec2 t = fract(u)*4.; ivec2 id = ivec2(floor(t)); vec2 f = fract(t); bool turn = ((id.x+id.y)&1) == 1; vec2 q = turn ? vec2(f.y, 1.-f.x) : f;
    q += (vec2(vn(q*40.,ivec2(40),3), vn(q*40.,ivec2(40),4))-.5)*.0035; vec2 g = q*vec2(124.,92.); float row = floor(g.x); g.y += .5*mod(row,2.)+.6*hs(ivec2(int(row),id.x*7+id.y),11); ivec2 k = ivec2(floor(g))+id*300; vec2 d = fract(g)-.5; float n = hs(k,1), b = hs(k,2);
    float lp = sqrt(sat(1.-dot(d*vec2(1.7,1.5), d*vec2(1.7,1.5)))); h = lp*(1.3+.9*n); float yarn = .65*n+.35*vn(q*vec2(124.,30.), ivec2(124,30), 8+id.x+id.y*4);
    c = mix(C(52.,57.,66.), C(82.,89.,99.), smoothstep(.25,.7,yarn)); c = mix(c, C(120.,122.,122.), step(.88,n)*.8); c = mix(c, C(38.,41.,50.), step(n,.13)*.8); c = mix(c, C(94.,86.,72.), step(.93,b)*.55);
    c *= .5+.5*lp; c *= .95+.1*hs(id,21); float e = min(min(f.x,1.-f.x), min(f.y,1.-f.y))*500.; float seam = smoothstep(2.6,.4, e+1.1*(vn(u*180.,ivec2(180),5)-.5)); c *= 1.-.55*seam; h -= 1.5*seam; r = .96; }` },
  // linoleum: marbled along the roll
  lino: { size: 2048, metres: 2, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ vec2 w = u+vec2(fb(u,ivec2(4),4,1)-.5, (fb(u,ivec2(6,5),4,2)-.5)*.5)*.09; float a = fb(w, ivec2(13,46), 5, 3), b = fb(w+.31, ivec2(24,90), 4, 4), g = fb(w, ivec2(26,170), 3, 5), z = fb(u, ivec2(2), 3, 6);
    c = C(121.,118.,108.); c = mix(c, C(104.,103.,95.), smoothstep(.45,.75,a)*.55); c = mix(c, C(138.,134.,121.), smoothstep(.5,.78,b)*.5); c = mix(c, C(152.,147.,133.), smoothstep(.64,.8,g)*.4); c = mix(c, C(92.,92.,85.), smoothstep(.65,.82,fb(w+.7,ivec2(24,150),3,7))*.45);
    c *= .965+.07*z; float gr = vn(u*900.,ivec2(900),8); c *= .97+.06*gr; h = .05*fb(u,ivec2(120),3,9)+.012*gr; r = .4+.1*(a-.5)+.07*(gr-.5); }` },
  // lobby: polished grey granite 40 x 40
  stone: { size: 2048, metres: 1.6, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ vec2 t = fract(u)*4.; ivec2 id = ivec2(floor(t)); vec2 f = fract(t); vec2 q = fract(u+hs2(id,1)); q += .0035*(vec2(fb(q,ivec2(120),3,2), fb(q,ivec2(120),3,3))-.5)*2.; vec3 a = vo(q, ivec2(210,170), 4), b = vo(q+.13, ivec2(120,150), 5), e3 = vo(q+.37, ivec2(330), 10); float n = fb(q, ivec2(6), 4, 6), n2 = fb(q, ivec2(80), 3, 12);
    c = mix(C(78.,76.,74.), C(104.,100.,96.), a.z); c *= .9+.2*n2; c = mix(c, C(134.,126.,117.), step(.82,b.z)*smoothstep(.62,.5,b.x)*.85); c = mix(c, C(30.,30.,32.), step(b.z,.13)*smoothstep(.55,.45,b.x)*.9); c = mix(c, C(34.,34.,37.), step(e3.z,.16)*smoothstep(.5,.35,e3.x)*.8); c = mix(c, C(96.,80.,71.), step(.55,b.z)*step(b.z,.63)*smoothstep(.55,.4,b.x)*.6);
    c *= .88+.24*n; c *= .93+.14*hs(id,7); vec2 e2 = min(f,1.-f)*400.; float e = min(e2.x,e2.y), j = smoothstep(2.1,1.3,e); c = mix(c, C(58.,56.,52.)*(.7+.5*vn(u*300.,ivec2(300),8)), j); h = -1.1*j-.35*smoothstep(4.,1.6,e)+dot(f-.5, hs2(id,9)-.5)*1.2; r = mix(.2+.07*n+.05*step(b.z,.2), .85, j); }` },
  // toilets, walls: white glazed 15 x 15
  wetTile: { size: 1024, metres: 0.9, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ vec2 t = fract(u)*6.; ivec2 id = ivec2(floor(t)); vec2 f = fract(t), e2 = min(f,1.-f)*150.; float e = min(e2.x,e2.y), wob = .5*(vn(u*140.,ivec2(140),1)-.5), j = smoothstep(2.,1.3,e+wob);
    c = C(196.,199.,190.)*(.97+.045*hs(id,2)); c *= mix(vec3(1.), vec3(1.,.993,.975), hs(id,3)); c *= .985+.03*fb(u,ivec2(9),4,4); c = mix(c, C(128.,124.,112.)*(.62+.6*fb(u,ivec2(24),4,5)), j); h = -1.2*j-.55*smoothstep(6.5,1.5,e)+dot(f-.5, hs2(id,6)-.5)*1.5+.05*fb(u,ivec2(20),2,7); r = mix(.13+.05*fb(u,ivec2(40),3,8), .9, j); }` },
  // toilets, floor: unglazed 10 x 10
  wetFloor: { size: 1024, metres: 1, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ vec2 t = fract(u)*10.; ivec2 id = ivec2(floor(t)); vec2 f = fract(t), e2 = min(f,1.-f)*100.; float e = min(e2.x,e2.y), j = smoothstep(2.8,1.8,e+(vn(u*200.,ivec2(200),1)-.5)), s = vn(u*420.,ivec2(420),2), n = fb(u,ivec2(7),4,3);
    c = C(116.,117.,110.)*(.86+.2*hs(id,4)); c *= .9+.18*n; c = mix(c, C(60.,60.,58.), step(.8,s)*.5); c = mix(c, C(168.,164.,152.), step(s,.16)*.4); c = mix(c, C(66.,63.,56.)*(.7+.6*n), j); h = -1.4*j-.3*smoothstep(6.,2.,e)+.10*vn(u*300.,ivec2(300),5)+dot(f-.5, hs2(id,6)-.5)*1.3; r = mix(.5+.1*n, .92, j); }` },
  // painted glass-fibre wallpaper, the wall of every office up here
  paint: { size: 1024, metres: 0.5, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ vec2 w = u+(vec2(fb(u,ivec2(12),3,1),fb(u,ivec2(12),3,2))-.5)*.006, p = w*vec2(118.,108.); vec2 i = floor(p); float tx = .75+.5*vn(vec2(i.x*.37,u.y*9.),ivec2(999,9),3), ty = .75+.5*vn(vec2(u.x*9.,i.y*.37),ivec2(9,999),4);
    float a = pow(abs(sin(PI*p.x)),.7)*tx*(.5+.5*cos(PI*(p.y+i.x))), b = pow(abs(sin(PI*p.y)),.7)*ty*(.5+.5*cos(PI*(p.x+i.y+1.))); float v = max(a,b); h = .30*smoothstep(.1,1.05,v)+.05*fb(u,ivec2(130),3,5)+.12*fb(u,ivec2(30),2,6);
    c = C(190.,186.,172.)*(.962+.05*smoothstep(.05,.7,v)); c *= .985+.03*fb(u,ivec2(5),4,7); r = .56+.1*(fb(u,ivec2(60),3,8)-.5)-.05*v; }` },
  // cherry veneer behind lacquer
  panel: { size: 2048, metres: 2.4, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ u = fract(u); float p; float v = veneer(u*2.4, 2.4, .2, 150., 40, p); c = mix(C(146.,101.,66.), C(97.,60.,38.), v); c *= .94+.1*fb(u,ivec2(6,3),4,9); h = -.03*p+.03*fb(u,ivec2(40),3,3); r = .3+.07*fb(u,ivec2(20),3,4)+.07*p; }` },
  // beech door, the yellow going grey
  door: { size: 1024, metres: 2.1, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ u = fract(u); float p; float v = veneer(u*2.1, 2.1, .175, 190., 90, p); c = mix(C(171.,137.,100.), C(134.,99.,68.), v*.85); vec2 q = u*2.1; float fl = smoothstep(.72,.86, vn(vec2(q.x*330.,q.y*95.),ivec2(693,200),7)); c *= 1.-.1*fl; c *= .95+.08*fb(u,ivec2(5),4,9); h = -.03*p+.03*fb(u,ivec2(60),2,3); r = .42+.08*fb(u,ivec2(18),3,4); }` },
  // mineral tiles 60 x 60: sixteen of them, no two alike. 0..9 sound, 10..13 leaked on, 14 broken at a corner, 15 put in later
  tiles: { size: 2048, metres: 2.4, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ vec2 t = fract(u)*4.; ivec2 id = ivec2(floor(t)); vec2 f = fract(t); int v = id.x+id.y*4; vec2 w = u+(vec2(fb(u,ivec2(50),3,1),fb(u,ivec2(50),3,2))-.5)*.011; vec3 a = vo(w, ivec2(150,290), 3), b = vo(u, ivec2(430), 4), g = vo(w+.4, ivec2(300,480), 7);
    float fis = step(.66,a.z)*smoothstep(.34+.1*a.z,.18,a.x), pin = step(.6,b.z)*smoothstep(.34,.18,b.x), sm = step(.66,g.z)*smoothstep(.36,.2,g.x), hole = max(max(fis,pin*.8),sm*.9); h = -1.4*fis-.7*pin-.9*sm+.22*fb(u,ivec2(200),3,5); float ch = fb(u,ivec2(8),4,6);
    vec3 base = C(203.,200.,188.)*(.968+.045*hs(id,8)); base *= mix(vec3(1.), vec3(1.,.988,.96), hs(id,9)); if(v == 15) base = C(222.,221.,214.); c = base*(.97+.05*ch); c = mix(c, base*.46, hole*.7);
    if(v >= 10 && v <= 13){ vec2 at = .5+(hs2(id,10)-.5)*.5; float R = .2+.18*hs(id,11), n = fb(u*1.+hs2(id,14),ivec2(18),4,12), d = length((f-at)*vec2(1.,.8+.5*hs(id,13)))+(n-.5)*.34, e = smoothstep(.55,.4,max(abs(f.x-.5),abs(f.y-.5)));
      for(int i = 0; i < 3; i++){ float q = R*(1.-.27*float(i)), k = d-q; float inn = smoothstep(.01,-.015,k), rim = exp(-pow(max(k,0.)*130.,2.))*exp(-max(-k,0.)*22.)*smoothstep(.012,.0,k); float on = i == 0 ? 1. : .45; c *= 1.-on*inn*vec3(.05,.09,.16)*(.6+.8*n); c *= 1.-on*rim*vec3(.26,.38,.52)*(.1+1.3*n*n); } h += .5*smoothstep(.1,-.2,d-R); }
    if(v == 14){ vec2 q = vec2(1.-f.x, f.y); float d = q.x+q.y*1.3+(fb(u,ivec2(44),4,15)-.5)*.16, k = smoothstep(.16,.145,d); c = mix(c, C(150.,136.,104.)*(.5+.7*fb(u,ivec2(160),3,16)), k); h -= 4.*k; float cr = abs(f.y-.62-.05*sin(f.x*5.)-(fb(u,ivec2(36),4,17)-.5)*.12); c *= 1.-.6*smoothstep(.0035,.001,cr)*smoothstep(.75,.5,f.x); }
    r = .93; }` },
  // the cover of a lamp: prisms, and what crawled in there and stayed. Covers one panel, 1.2 x 0.6
  cover: { size: 1024, high: 512, metres: 1.2, body: /* glsl */`
    void S(vec2 u, out vec3 c, out float h, out float r){ vec2 m = u*vec2(1200.,600.), g = vec2(m.x+m.y, m.x-m.y)/6.2; vec2 f = abs(fract(g)-.5); h = 1.6*min(f.x,f.y)*2.; float y = m.y, tb = 0.; for(int i = 0; i < 3; i++) tb += exp(-pow((y-130.-170.*float(i))/26.,2.)); float k = bugs(u), d = fb(u,ivec2(8,4),4,2), ed = smoothstep(26.,0.,min(min(m.x,1200.-m.x),min(m.y,600.-m.y)));
      c = C(134.,136.,132.)*(.9+.12*d); c = mix(c, C(182.,183.,178.), tb*.55); c *= .9+.16*min(f.x,f.y)*2.; c *= 1.-.25*ed*(.4+d); c = mix(c, C(26.,22.,18.), k*.9); r = .3+.15*d; }` },
  // the same cover from behind: how the light comes through
  shine: { size: 1024, high: 512, metres: 1.2, only: 'map', body: /* glsl */`
    void S(vec2 u, out vec3 c, out float h, out float r){ vec2 m = u*vec2(1200.,600.), g = vec2(m.x+m.y, m.x-m.y)/6.2; vec2 f = abs(fract(g)-.5); float y = m.y, tb = 0., en = smoothstep(10.,130.,min(m.x,1200.-m.x)); for(int i = 0; i < 3; i++) tb += exp(-pow((y-130.-170.*float(i))/42.,2.))*(.95+.07*hs(ivec2(i,1),4)); float d = fb(u,ivec2(8,4),4,2);
      float l = (.42+.62*tb*(.45+.55*en))*(.93+.2*min(f.x,f.y)); l *= .93+.1*d; l *= 1.-.92*bugs(u); l *= .75+.25*smoothstep(0.,30.,min(min(m.x,1200.-m.x),min(m.y,600.-m.y))); c = vec3(l)*mix(vec3(1.,.93,.8), vec3(1.), sat(l)); h = 0.; r = 1.; }` },
  metal: { size: 512, metres: 0.5, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ float a = fb(u,ivec2(2,256),2,1), b = fb(u,ivec2(3,90),3,2), n = fb(u,ivec2(4),4,3); c = C(156.,157.,156.)*(.86+.18*a+.08*(b-.5)); c *= .94+.1*n; h = .02*a+.012*b; r = .3+.14*a+.12*n; }` },
  desk: { size: 1024, metres: 1, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ float s = vn(u*620.,ivec2(620),1), t = vn(u*350.,ivec2(350),2), n = fb(u,ivec2(4),4,3); c = C(176.,170.,155.); c = mix(c, C(146.,140.,126.), step(.72,s)*.6); c = mix(c, C(203.,199.,186.), step(.76,t)*.5); c *= .95+.09*n; h = .025*fb(u,ivec2(200),2,4); r = .42+.1*n; }` },
  fabric: { size: 1024, metres: 0.4, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ vec2 p = u*vec2(170.); vec2 i = floor(p); float a = abs(sin(PI*p.x))*(.5+.5*cos(PI*(p.y+i.x))), b = abs(sin(PI*p.y))*(.5+.5*cos(PI*(p.x+i.y+1.))), v = max(a,b), n = hs(wr(ivec2(i),ivec2(170))+(a > b ? 0 : 900), 1); c = mix(C(52.,62.,74.), C(86.,97.,108.), n)*(.55+.5*v); c *= .92+.14*fb(u,ivec2(4),4,2); h = .5*v+.1*n; r = .95; }` },
  plastic: { size: 512, metres: 0.12, body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ vec3 v = vo(u,ivec2(110),1); float n = fb(u,ivec2(4),4,2); c = C(44.,45.,47.)*(.92+.14*n); h = .07*smoothstep(.1,.8,v.x)+.02*n; r = .55+.12*n; }` },
};

let gl = null, cv = null;
function begin() { cv = document.createElement('canvas'); gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('no WebGL 2'); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
let users = 0;
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function paintSurface({ size = 1024, high = size, metres = 1, body, only }) {
  if (!gl) begin(); users++; const mk = (t, s) => { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); return q; };
  const p = gl.createProgram(), v = mk(gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 p; out vec2 vUv; void main(){ vUv = p*.5+.5; gl_Position = vec4(p,0.,1.); }'), f = mk(gl.FRAGMENT_SHADER, LIB + body + TAIL.replace('uTexelN', size.toFixed(1)));
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); const par = gl.getExtension('KHR_parallel_shader_compile'); if (par) while (!gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) await wait(4); else await wait(0);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('surface: ' + gl.getShaderInfoLog(f));
  const out = {}; for (const [mode, key] of [[0, 'map'], [1, 'normalMap'], [2, 'roughnessMap']]) { if (only && key !== only) continue; if (cv.width !== size || cv.height !== high) { cv.width = size; cv.height = high; } gl.viewport(0, 0, size, high); gl.useProgram(p); gl.uniform1i(gl.getUniformLocation(p, 'uMode'), mode); gl.uniform1f(gl.getUniformLocation(p, 'uTexel'), metres * 1000 / size); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const c = document.createElement('canvas'); c.width = size; c.height = high; c.getContext('2d', { alpha: false }).drawImage(cv, 0, 0); out[key] = c; }
  gl.deleteProgram(p); gl.deleteShader(v); gl.deleteShader(f); if (--users === 0) await wait(0); return out;
}
// the painting context is only needed while loading
export function donePainting() { gl?.getExtension('WEBGL_lose_context')?.loseContext(); gl = cv = null; }
export function canvasTexture(c, srgb = true, aniso = 8) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; }

// ---------- pictures that need a hand rather than a formula ----------
const sheet = (w, h, fill) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (fill) { x.fillStyle = fill; x.fillRect(0, 0, w, h); } return [c, x]; };
// Tileable clouds, scratches and cracks, 512 square: R wide blotches, G fine grain, B streaks along v (what runs down a wall)
export const NOISE = { size: 512, metres: 1, only: 'map', body: /* glsl */`void S(vec2 u, out vec3 c, out float h, out float r){ c = vec3(fb(u,ivec2(4),6,1), fb(u,ivec2(40),4,2), fb(u,ivec2(60,3),4,3)); c = clamp((c-.5)*1.7+.5, 0., 1.); h = 0.; r = 1.; }` };

// Where people have walked for twenty-five years and what they spilled. The whole floor, 48 px to a metre. R worn, G stained, B standing water (toilets) or dust (elsewhere)
export const WEAR = { px: 48, w: 2064, h: 960 };
export function wearMap() {
  const { px, w, h } = WEAR, [c, x] = sheet(w, h, '#000'), r = P.rng(8181); x.globalCompositeOperation = 'lighter';
  const dab = (X, Z, R, col, a) => { const g = x.createRadialGradient(X * px, Z * px, 0, X * px, Z * px, R * px); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(.5, `rgba(${col},${a * .55})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect((X - R) * px, (Z - R) * px, 2 * R * px, 2 * R * px); };
  const walk = (pts, wide = .42, a = .05) => { for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / .07); for (let k = 0; k < n; k++) { const t = k / n; dab(ax + (bx - ax) * t + (r() - .5) * wide * .7, az + (bz - az) * t + (r() - .5) * wide * .7, wide * (.55 + r() * .6), '255,0,0', a * (.6 + r() * .8)); } } };
  walk([[.8, 12.46], [25.3, 12.46]], .55, .07); walk([[2.6, 12.4], [2.6, 10.7], [5.6, 10.4], [5.8, 5.6], [5.8, 1.2]]); walk([[14, 12.4], [14, 10.6], [10.7, 10.4], [10.6, 5.6], [10.6, 1.2]]); walk([[5.8, 5.6], [10.6, 5.5], [16.4, 5.7], [21.8, 5.8], [25.2, 5.8]], .5, .06); walk([[1, 5.5], [5.8, 5.6]]); walk([[5.6, 10.5], [10.7, 10.5]]); walk([[14, 10.6], [16.2, 9], [16.2, 5.8]]);
  walk([[20, 5.7], [20, 4], [19.4, 3.4]]); walk([[25.1, 5.7], [25.1, 4.2], [23.8, 3.9]]); walk([[21.8, 5.9], [21.8, 7.6], [21.6, 8.2]]); walk([[23.6, 12.3], [23.6, 10.8], [21.9, 10.2]]); walk([[3, 12.6], [3, 14.6], [3, 18]], .6); walk([[7.8, 12.6], [7.8, 14.4], [7.8, 18.2]], .45); walk([[10.9, 12.6], [10.9, 14.6], [12.6, 16], [12.6, 18]], .4); walk([[17.3, 12.6], [17.3, 14.6], [18.4, 15.4], [17, 17.6], [15.6, 17.9]], .4); walk([[22.7, 12.5], [22.7, 15.6], [21.2, 18.7]], .8, .06); walk([[22.7, 15.6], [23.6, 18.7]], .7, .06);
  for (const d of P.DESKS) { const s = d.face ? -1 : 1; for (let i = 0; i < 26; i++) dab(d.x + (r() - .5) * .8, d.z + s * (.62 + r() * .62), .16 + r() * .14, '255,0,0', .06 + r() * .05); x.strokeStyle = 'rgba(255,0,0,.10)'; for (let i = 0; i < 9; i++) { x.lineWidth = 1 + r() * 1.6; x.beginPath(); const a = r() * 6.3; x.arc((d.x + (r() - .5) * .5) * px, (d.z + s * (.95 + (r() - .5) * .4)) * px, (.2 + r() * .32) * px, a, a + 1 + r() * 2.4); x.stroke(); } }        // castors
  // coffee and worse: rings with a dark edge, runs of drops
  const spill = (X, Z, R, a) => { const n = 26, k = Array.from({ length: n }, () => .72 + r() * .5), ring = (q, al, fill) => { x.beginPath(); for (let i = 0; i <= n; i++) { const t = i / n * 6.2832, m = (k[i % n] + k[(i + 1) % n]) / 2 * R * q * px, X1 = X * px + Math.cos(t) * m, Z1 = Z * px + Math.sin(t) * m; i ? x.lineTo(X1, Z1) : x.moveTo(X1, Z1); } x.closePath(); if (fill) { x.fillStyle = `rgba(0,255,0,${al})`; x.fill(); } else { x.strokeStyle = `rgba(0,255,0,${al})`; x.stroke(); } };
    ring(1, a * .55, true); ring(.82, a * .22, true); x.lineWidth = 2.2; ring(1, a * .6); for (let i = 0; i < 7; i++) { const t = r() * 6.3, d = R * (1.2 + r() * 1.7); x.fillStyle = `rgba(0,255,0,${a * (.4 + r() * .6)})`; x.beginPath(); x.arc((X + Math.cos(t) * d) * px, (Z + Math.sin(t) * d) * px, (.008 + r() * .025) * px, 0, 6.3); x.fill(); } };
  for (const [X, Z, R, a] of [[4.9, 5.4, .19, .6], [9.4, 4.55, .13, .75], [11.9, 5.9, .24, .4], [2.1, 9.9, .15, .6], [14.9, 9.7, .28, .35], [16.1, 6.4, .11, .8], [18.4, 3.9, .16, .5], [24.6, 2.6, .2, .4], [22.8, 5.9, .1, .7], [7.1, 6.1, .09, .8], [6.4, 10.8, .12, .6], [12.8, 1.1, .17, .5], [20.2, 10.2, .13, .45], [1.4, 13, .13, .6], [2.7, 15.8, .2, .5], [1.3, 17.2, .14, .6], [4, 14.4, .1, .7], [13.6, 16.2, .16, .5], [16.6, 15.2, .1, .5], [10.1, 12.2, .12, .5], [20.9, 12.9, .09, .5]]) spill(X, Z, R, a);
  for (let i = 0; i < 130; i++) { const R = P.ROOMS[Math.floor(r() * 11)], X = R.x0 + r() * (R.x1 - R.x0), Z = R.z0 + r() * (R.z1 - R.z0); x.fillStyle = `rgba(0,255,0,${.15 + r() * .5})`; x.beginPath(); x.arc(X * px, Z * px, (.006 + r() * r() * .035) * px, 0, 6.3); x.fill(); }        // chewing gum, drops
  // dust along the walls and in the corners nobody hoovers
  for (const R of P.ROOMS) { if (R.id === 'exit' || R.id === 'toilets') continue; const e = (a, b, d, len) => { for (let i = 0; i < len * 7; i++) { const t = r(); dab(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, .05 + r() * .12, '0,0,255', .10 + r() * .16); } }; const { x0, x1, z0, z1 } = R; e([x0, z0], [x1, z0], 0, x1 - x0); e([x0, z1], [x1, z1], 0, x1 - x0); e([x0, z0], [x0, z1], 0, z1 - z0); e([x1, z0], [x1, z1], 0, z1 - z0); for (const [X, Z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) for (let i = 0; i < 9; i++) dab(X + (r() - .5) * .3, Z + (r() - .5) * .3, .08 + r() * .14, '0,0,255', .2); }
  for (const [X, Z, R] of [[7.2, 15.1, .5], [7.7, 15.5, .4], [8.4, 16.6, .55], [8, 17.1, .4], [7.5, 18.1, .45], [8.9, 14.7, .32]]) for (let i = 0; i < 9; i++) dab(X + (r() - .5) * R, Z + (r() - .5) * R, R * (.35 + r() * .5), '0,0,255', .3);        // the toilet floor has never been dry
  return c;
}
// Marks that things leave on walls, 4 m wide and 2.6 m high: R dark rubber and dirt, G paint chipped off to the old colour, B rubbed shiny or greasy
export function scuffMap(w = 2048, h = 1332) {
  const [c, x] = sheet(w, h, '#000'), r = P.rng(5151), k = w / 4, Y = y => h - y * k; x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
  const line = (X, y, L, tilt, lw, col, a, bow = 0) => { for (const o of [-4, 0, 4]) { x.strokeStyle = `rgba(${col},${a})`; x.lineWidth = lw; x.beginPath(); x.moveTo((X + o) * k, Y(y)); x.quadraticCurveTo((X + o + L / 2) * k, Y(y + tilt / 2 + bow), (X + o + L) * k, Y(y + tilt)); x.stroke(); } };
  const rub = (X, y, L, a) => { const n = 4 + Math.floor(r() * 9); for (let i = 0; i < n; i++) line(X + (r() - .5) * .03, y + (r() - .5) * .018, L * (.4 + r() * .7), (r() - .5) * .02, .6 + r() * 1.8, '255,0,0', a * (.2 + r() * .6), (r() - .5) * .01); };
  for (let i = 0; i < 46; i++) rub(r() * 4, .09 + Math.pow(r(), 1.6) * .28, .04 + r() * .2, .5);                 // shoes and the floor machine
  for (let i = 0; i < 20; i++) rub(r() * 4, .62 + r() * .3, .03 + r() * .16, .38);                                 // chair backs, trolleys
  for (let i = 0; i < 5; i++) line(r() * 4, .84 + r() * .06, .4 + r() * 1.2, (r() - .5) * .02, 1.2 + r(), '255,0,0', .16 + r() * .2);
  for (let i = 0; i < 13; i++) { const X = r() * 4, y = .9 + r() * .7; for (let j = 0; j < 5; j++) { const R = (.03 + r() * .07) * k, a = X * k + (r() - .5) * 50, b = Y(y) + (r() - .5) * 60, g = x.createRadialGradient(a, b, 0, a, b, R), q = .02 + r() * .05; g.addColorStop(0, `rgba(255,0,255,${q})`); g.addColorStop(1, 'rgba(255,0,255,0)'); x.fillStyle = g; x.fillRect(a - R, b - R, 2 * R, 2 * R); } }        // hands
  for (let i = 0; i < 34; i++) { const a = r() * w, b = Y(.1 + Math.pow(r(), 1.5) * 1.1), R = 1 + r() * r() * 7; x.fillStyle = `rgba(0,255,0,${.6 + r() * .4})`; x.beginPath(); for (let j = 0; j < 8; j++) { const t = j / 8 * 6.283, q = R * (.5 + r() * .8); x.lineTo(a + Math.cos(t) * q * 1.5, b + Math.sin(t) * q); } x.fill(); }
  for (let i = 0; i < 9; i++) { const a = r() * w, b = Y(1.45 + r() * .5); x.fillStyle = 'rgba(255,0,0,.8)'; x.beginPath(); x.arc(a, b, 1.6, 0, 7); x.fill(); x.strokeStyle = 'rgba(0,255,0,.35)'; x.lineWidth = 1.2; x.beginPath(); x.arc(a, b, 3.2, 0, 7); x.stroke(); }        // screw holes
  for (let i = 0; i < 6; i++) { const a = r() * w, b = Y(1.3 + r() * .6), s = 9 + r() * 5, t = r(); x.save(); x.translate(a, b); x.rotate((t - .5) * .5); x.fillStyle = 'rgba(40,30,255,.3)'; x.fillRect(-s, -s * .45, s * 2, s * .9); x.restore(); }        // what tape leaves
  for (let i = 0; i < 7; i++) { const a = r() * w; let b = Y(1.9 - r() * .9); x.strokeStyle = `rgba(120,0,50,${.06 + r() * .09})`; x.lineWidth = 1 + r() * 1.5; x.beginPath(); x.moveTo(a, b); for (let j = 0; j < 14; j++) x.lineTo(a + (r() - .5) * 2.5, b += 12 + r() * 26); x.stroke(); }        // something ran down here once
  return c;
}

// The city seen from the seventh floor: three rows of buildings, each 180 degrees round, cut out of the mist. One canvas, rows from near to far; alpha is the outline
export const CITY = { w: 4096, h: 1024, rows: [[20, 344], [410, 300], [756, 264]] };
export function cityMap() {
  const { w, rows } = CITY, [c, x] = sheet(w, CITY.h), r = P.rng(777); x.clearRect(0, 0, w, CITY.h);
  const lit = (a) => { const t = r(); return t < .62 ? `rgba(255,${186 + r() * 40 | 0},${104 + r() * 50 | 0},${a})` : t < .92 ? `rgba(${200 + r() * 40 | 0},232,255,${a})` : `rgba(120,160,255,${a})`; };
  rows.forEach(([top, H], n) => { const s = [1, .62, .42][n], base = top + H; let X = 0;
    while (X < w - 30) { let W = (150 + r() * 330) * s; if (X + W > w - 60) W = w - X; const tall = r() < .16, hh = H * (tall ? .62 + r() * .3 : .22 + r() * .3) * (n === 2 ? 1 : .92), y = base - hh, v = 17 + r() * 13 | 0; x.fillStyle = `rgb(${v},${v + 2},${v + 6})`; x.fillRect(X, y, W + 1, hh); if (r() < .5) x.fillRect(X + W * (.2 + r() * .4), y - 14 * s - r() * 16 * s, W * .22, 34 * s); if (r() < .35) { const a = X + W * (.2 + r() * .6); x.fillRect(a, y - (30 + r() * 50) * s, 2, 90 * s); }
      const fw = (13 + r() * 7) * s, fh = (24 + r() * 5) * s, kind = r(); for (let j = 0; (j + 1) * fh < hh - 6; j++) { const strip = kind < .3 && r() < .05; for (let i = 0; (i + 1) * fw < W - 5 * s; i++) { const wx = X + 5 * s + i * fw, wy = y + 8 * s + j * fh; x.fillStyle = 'rgba(6,8,12,.8)'; x.fillRect(wx, wy, fw * (kind < .3 ? .92 : .6), fh * .5); if (strip || r() < (n ? .05 : .035)) { x.fillStyle = lit(.35 + r() * .65); x.fillRect(wx, wy, fw * (kind < .3 ? .92 : .6), fh * .5 * (r() < .3 ? .5 : 1)); } } }
      X += W + (r() < .4 ? (10 + r() * 90) * s : 0); }
  }); return c;
}
// A line of text or two on a plate. lines: [{ t, size, y, x, font, color, align }], sizes in parts of the height
export function drawPlate(x, X, Y, w, h, { ground = '#c9c8c2', lines = [], frame = 'rgba(0,0,0,.25)' } = {}) { x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = ground; x.fillRect(X, Y, w, h); if (frame) { x.strokeStyle = frame; x.lineWidth = 3; x.strokeRect(X + 1, Y + 1, w - 2, h - 2); } for (const l of lines) { x.font = `${l.font || '500'} ${Math.round(l.size * h)}px Helvetica, Arial, sans-serif`; x.fillStyle = l.color || '#25282b'; x.textAlign = l.align || 'left'; x.textBaseline = 'alphabetic'; x.fillText(l.t, X + (l.x ?? .1) * w, Y + l.y * h, w * .86); } x.restore(); }
