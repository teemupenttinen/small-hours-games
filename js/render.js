// Bodycam render pipeline: HDR scene -> half-res AO + shadow-mapped light shafts -> motion blur -> bloom + auto exposure -> chest-cam lens and codec.
import * as THREE from 'three';

const VERT = /* glsl */`
out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const HEAD = /* glsl */`
precision highp float; precision highp int;
in vec2 vUv; layout(location=0) out highp vec4 o;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
`;
const DEPTH = /* glsl */`
uniform sampler2D tDepth; uniform vec2 uNF; uniform mat4 uProjInv;
float viewDist(float d){ return uNF.x*uNF.y/(uNF.y-(uNF.y-uNF.x)*d); }
float distAt(vec2 uv){ return viewDist(textureLod(tDepth, uv, 0.).x); }
vec3 viewPos(vec2 uv){ float z = distAt(uv); vec4 v = uProjInv*vec4(uv*2.-1., 0., 1.); v.xyz /= v.w; return v.xyz*(z/-v.z); }
`;

// in-scattered light
const SHAFT = HEAD + DEPTH + /* glsl */`
#include <packing>
uniform sampler2D tS0, tS1, tS2;
uniform mat4 uSM[3]; uniform vec3 uLP[3], uLD[3], uLC[3]; uniform vec4 uLA[3]; // cosOuter, cosInner, decay, range (0 = endless)
uniform vec3 uOn, uHasS; uniform mat4 uCamW; uniform vec2 uPx; uniform float uTime, uFrame, uProjY;
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); vec2 u = i.xy + i.z*vec2(37.,17.);
  vec4 a = vec4(hash(u), hash(u+vec2(1,0)), hash(u+vec2(0,1)), hash(u+vec2(1,1))); u += vec2(37.,17.);
  vec4 b = vec4(hash(u), hash(u+vec2(1,0)), hash(u+vec2(0,1)), hash(u+vec2(1,1)));
  vec4 m = mix(a, b, f.z); return mix(mix(m.x,m.y,f.x), mix(m.z,m.w,f.x), f.y); }
uniform vec3 uHouse0, uHouse1; uniform float uMist, uOpen;   // uOpen: out in a forest, not in a dusty room
vec3 march(sampler2D sm, int i, vec3 ro, vec3 rd, float far, float jit){
  vec3 co = ro-uLP[i], ax = uLD[i]; float c2 = uLA[i].x*uLA[i].x, dv = dot(rd,ax), cv = dot(co,ax);
  float A = dv*dv-c2, B = 2.*(dv*cv-dot(rd,co)*c2), C = cv*cv-dot(co,co)*c2, D = B*B-4.*A*C;
  if(D < 0. || abs(A) < 1e-6) return vec3(0.);
  D = sqrt(D); float r0 = (-B-D)/(2.*A), r1 = (-B+D)/(2.*A), a = min(r0,r1), b = max(r0,r1), t0, t1;
  if(A < 0.){ t0 = max(a,0.); t1 = min(b,far); if(cv+dv*(a+b)*.5 < 0.) return vec3(0.); }
  else if(dv > 0.){ t0 = max(b,0.); t1 = far; } else { t0 = 0.; t1 = min(a,far); }
  if(uLA[i].w > 0.) t1 = min(t1, dot(-co,rd)+uLA[i].w);
  if(uLA[i].z <= 0.){ vec3 ir = 1./(rd+vec3(1e-6)), a = (uHouse0-.05-ro)*ir, b = (uHouse1+.05-ro)*ir, lo = min(a,b), hi = max(a,b); t0 = max(t0, max(lo.x,max(lo.y,lo.z))); t1 = min(t1, min(hi.x,min(hi.y,hi.z))); }
  if(t1 <= t0) return vec3(0.);
  float ds = (t1-t0)/float(STEPS), sum = 0.;
  for(int k = 0; k < STEPS; k++){
    vec3 p = ro+rd*(t0+(float(k)+jit)*ds), L = p-uLP[i]; float l = length(L); L /= max(l,1e-4);
    float s = smoothstep(uLA[i].x, uLA[i].y, dot(L,ax)); if(i == 2 && uOpen > 0.) s *= mix(1., .07+.93*pow(smoothstep(.87,.998,dot(L,ax)),1.6), uOpen);   // only the hot middle of the torch shows in mist
    if(i == 1 && uOpen > 0.) s *= mix(1., .08+.92*s*s, uOpen);   // somebody else's torch: the same soft beam
    if(uLA[i].z > 0.) s *= 1./max(pow(l, uLA[i].z), .5);
    if(uLA[i].w > 0.) s *= pow(clamp(1.-pow(l/uLA[i].w,4.),0.,1.),2.);
    float din = 0.; if(uLA[i].z <= 0.){ vec3 w = -L, tb = (mix(uHouse0, uHouse1, step(0., w))-p)/(w+vec3(1e-5)); din = max(min(tb.x,min(tb.y,tb.z)), 0.); s *= 1.25*exp(-din*din*.42); }   // metres since the window
    if(uHasS[i] > .5 && s > 0.){
      vec4 q = uSM[i]*vec4(p,1.); q.xyz /= q.w;
      if(uLA[i].z <= 0.) q.xy += (vec2(fract(jit*7.+float(k)*.618), fract(jit*13.+float(k)*.7549))-.5)*(.012+.07*smoothstep(0.,4.,din));   // the light spreads as it crosses the room
      if(q.w > 0. && all(greaterThan(q.xy,vec2(0.))) && all(lessThan(q.xy,vec2(1.)))) s *= step(q.z-.0002, unpackRGBAToDepth(textureLod(sm, q.xy, 0.)));
    }
    if(uLA[i].z <= 0.){      // outside beams: the shaft fades out before it can be traced back to anything; low mist by the walls carries the glow
      vec3 b = max(max(uHouse0-p, p-uHouse1), vec3(0.)); float od = length(b); if(od > 0.) s *= uMist*smoothstep(8.5, .4, od);
    }
    if(s > 0.){ float n1 = n3(p*vec3(2.1,2.7,2.1)+vec3(uTime*.11,-uTime*.05,uTime*.07)), n2 = n3(p*1.05+vec3(-uTime*.06,uTime*.03,uTime*.04)); s *= mix(.03+3.4*n2*n2*n2*(.3+1.7*n1), .35+.5*n2+.75*n2*n1, uOpen); }   // thin and thick places drifting slowly
    sum += s;
  }
  float cs = dot(rd, normalize(uLP[i]-(ro+rd*mix(t0,t1,.5)))), g = .5;      // forward scatter: looking into the lamp glows
  float ph = .55+.45*(1.-g*g)/pow(max(1.+g*g-2.*g*cs, .02), 1.5);
  return uLC[i]*sum*ds*ph;
}
void main(){
  float d = textureLod(tDepth, vUv, 0.).x; vec3 P = viewPos(vUv);
  vec3 ro = uCamW[3].xyz, rd = mat3(uCamW)*P; float far = min(length(rd), 70.); rd = normalize(rd);
  float j = fract(ign(gl_FragCoord.yx+17.)+.61803*uFrame); vec3 v = vec3(0.);
  if(uOn.x > 0.) v += march(tS0, 0, ro, rd, far, j)*uOn.x;
  if(uOn.y > 0.) v += march(tS1, 1, ro, rd, far, fract(j+.33))*uOn.y;
  if(uOn.z > 0.) v += march(tS2, 2, ro, rd, far, fract(j+.66))*uOn.z;
  o = vec4(min(v, vec3(60.)), 1.);
}`;

// Ground-truth style ambient occlusion at full resolution: how much of the hemisphere is open, slice by slice.
const GBUF = /* glsl */`
uniform sampler2D tN; uniform vec2 uPx; uniform float uFrame, uProjY;
vec3 nrm(vec4 g){ vec2 e = g.xy*2.-1.; vec3 n = vec3(e, 1.-abs(e.x)-abs(e.y)); if(n.z < 0.) n.xy = (1.-abs(n.yx))*vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return normalize(n); }
`;
const GTAO = HEAD + DEPTH + GBUF + /* glsl */`
uniform mat4 uProj; uniform vec4 uLamp;   // the lamp that lights the picture, seen from the camera
float ac(float x){ return acos(clamp(x, -1., 1.)); }
void main(){
  float d = textureLod(tDepth, vUv, 0.).x; o = vec4(1.); if(d >= 1.) return;
  vec3 P = viewPos(vUv); float z = -P.z; vec4 g = textureLod(tN, vUv, 0.); if(z > 26. || g.x+g.y+g.z+g.w == 0.) return; vec3 N = nrm(g),   /* outdoors no normal is written */ V = normalize(-P); if(z < .7) P += N*.002;
  float R = mix(.3, .8, smoothstep(.5, 3., z)), pr = min(R*uProjY/z*.5, .16), r0 = fract(ign(gl_FragCoord.xy)+.61803399*uFrame), r1 = fract(ign(gl_FragCoord.yx+31.)+.75487767*uFrame), vis = 0.;
  if(pr < uPx.y*2.) return;
  for(int s = 0; s < SLICES; s++){
    float ph = 3.14159265*(float(s)+r0)/float(SLICES); vec2 w = vec2(cos(ph), sin(ph)); vec3 D = vec3(w, 0.), oD = D-dot(D,V)*V, ax = cross(D,V), pn = N-ax*dot(N,ax)/dot(ax,ax);
    float pl = length(pn), cn = clamp(dot(pn,V)/max(pl,1e-5), 0., 1.), n = sign(dot(oD,pn))*acos(cn), lo[2]; lo[0] = cos(n+1.5707963); lo[1] = cos(n-1.5707963); float h[2]; h[0] = lo[0]; h[1] = lo[1];
    for(int e = 0; e < 2; e++) for(int i = 0; i < STEPS; i++){
      float t = (float(i)+r1)/float(STEPS); t = t*t*pr+uPx.y*1.3; vec2 u = vUv+(e == 0 ? 1. : -1.)*w*t*vec2(uPx.x/uPx.y, 1.); if(u.x <= 0. || u.y <= 0. || u.x >= 1. || u.y >= 1.) continue;
      vec3 q = viewPos(u)-P; float l = length(q), f = clamp(1.6-1.6*l/R, 0., 1.); h[e] = max(h[e], mix(lo[e], dot(q,V)/max(l,1e-5), f));
    }
    float h0 = -ac(h[1]), h1 = ac(h[0]); h0 = n+max(h0-n, -1.5707963); h1 = n+min(h1-n, 1.5707963);
    vis += pl*.25*((cn+2.*h0*sin(n)-cos(2.*h0-n))+(cn+2.*h1*sin(n)-cos(2.*h1-n)));
  }
  // Touching things: what stands within a hand's width darkens the foot of it, whichever light is on.
  float fine = 0., shade = 0., R2 = .1, p2 = min(R2*uProjY/z*.5, .12); vec3 Q = P+N*.002*z;
  if(z < 9.){
    for(int i = 0; i < CLOSE; i++){ float t = (float(i)+r1)/float(CLOSE), an = 6.2831853*(r0+float(i)*.381966); vec2 u = vUv+vec2(cos(an),sin(an))*max(t*p2, uPx.y*1.5)*vec2(uPx.x/uPx.y, 1.); vec3 q = viewPos(u)-Q; float l = length(q); fine += max(dot(q,N)/max(l,1e-4)-.1, 0.)*(1.-smoothstep(R2*.2, R2, l)); }
    fine = min(8.*fine/float(CLOSE), .88)*(1.-smoothstep(6.,9.,z));
    float wide = 0., R3 = .36, p3 = min(R3*uProjY/z*.5, .2); for(int i = 0; i < WIDE; i++){ float t = (float(i)+r0)/float(WIDE), an = 6.2831853*(r1+float(i)*.381966); vec2 u = vUv+vec2(cos(an),sin(an))*max(sqrt(t)*p3, uPx.y*2.)*vec2(uPx.x/uPx.y, 1.); vec3 q = viewPos(u)-Q; float l = length(q); wide += max(dot(q,N)/max(l,1e-4)-.15, 0.)*(1.-smoothstep(R3*.35, R3, l)); }
    fine = 1.-(1.-fine)*(1.-min(5.*wide/float(WIDE), .7)*(1.-smoothstep(6.,9.,z)));   // the broader, weaker shade of a box or a boot on the boards round it
    if(uLamp.w > 0. && z > .7){ vec3 L = normalize(uLamp.xyz-P); float nl = dot(N,L); if(nl > .02) for(int i = 0; i < CLOSE; i++){ float t = (float(i)+.2+.8*r0)/float(CLOSE); t = t*t*.16+.004; vec3 q = Q+L*t; vec4 c = uProj*vec4(q,1.); vec2 u = c.xy/c.w*.5+.5; if(u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) break; float dz = -q.z-distAt(u); if(dz > .003+.0015*z && dz < .09) shade = max(shade, 1.-t/.17); } shade *= 1.-smoothstep(6.,9.,z); }
  }
  o = vec4(clamp(vis/float(SLICES), 0., 1.), 1.-fine, 1.-.9*shade, 1.);
}`;

// Reflections found on screen, blurred by roughness; where nothing is found the bounce volume's own reflection stays.
const SSR = HEAD + DEPTH + GBUF + /* glsl */`
uniform sampler2D tC; uniform mat4 uProj;
void main(){
  o = vec4(0.); float d = textureLod(tDepth, vUv, 0.).x; if(d >= 1.) return; vec4 g = textureLod(tN, vUv, 0.); g.z = (g.z > .495 ? g.z-.5 : g.z)/.49; if(g.a < .012 || g.z > .72) return;
  vec3 P = viewPos(vUv), N = nrm(g), V = normalize(P); float z = -P.z; if(z > 14.) return;
  float r0 = fract(ign(gl_FragCoord.xy)+.61803399*uFrame), r1 = fract(ign(gl_FragCoord.yx+11.)+.75487767*uFrame), a = g.z*g.z, k = sqrt(r0/(1.+(a*a-1.)*r0))*a*.8;
  vec3 T = normalize(cross(N, abs(N.y) < .9 ? vec3(0,1,0) : vec3(1,0,0))), B = cross(N,T), H = normalize(N+(T*cos(6.2831853*r1)+B*sin(6.2831853*r1))*k), D = reflect(V,H); if(dot(D,N) < .01) D = reflect(V,N);
  float len = D.z > 0. ? min(6., (z-.05)/D.z) : 6., t = 0., pt = 0.; vec3 S = P+N*.012; vec2 hu = vec2(0.); float hit = 0.;
  for(int i = 0; i < MARCH; i++){
    float f = (float(i)+.3+.7*r1)/float(MARCH); pt = t; t = f*f*len; vec3 p = S+D*t; vec4 c = uProj*vec4(p,1.); vec2 u = c.xy/c.w*.5+.5; if(u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) break;
    float dz = -p.z-distAt(u); if(dz > 0.){ if(dz > .12+.35*(t-pt)+.02*z) continue; float lo = pt, hi = t; for(int j = 0; j < 4; j++){ float m = .5*(lo+hi); p = S+D*m; c = uProj*vec4(p,1.); u = c.xy/c.w*.5+.5; if(-p.z > distAt(u)) hi = m; else lo = m; } hu = u; hit = 1.; break; }
  }
  if(hit < .5) return; vec2 e = smoothstep(vec2(0.), vec2(.09), hu)*smoothstep(vec2(0.), vec2(.09), 1.-hu); if(dot(nrm(textureLod(tN, hu, 0.)), D) > .25) return;
  vec3 c = textureLod(tC, hu, 0.).rgb; c *= min(1., 14./max(lum(c), 1e-4));
  float conf = e.x*e.y*(1.-smoothstep(.45,.72,g.z)); o = vec4(c*g.a*conf, conf);
}`;

// Edges, dither and noise of the passes above settle over several slightly shifted frames.
const TAA = HEAD + DEPTH + /* glsl */`
uniform sampler2D tC, tH, tN; uniform mat4 uCamW, uPrevVP, uVP; uniform vec2 uPx; uniform float uKeep;
vec3 enc(vec3 c){ c /= 1.+lum(c)*1.5; return vec3(dot(c,vec3(.25,.5,.25)), dot(c,vec3(.5,0.,-.5)), dot(c,vec3(-.25,.5,-.25))); }
vec3 dec(vec3 c){ vec3 r = vec3(c.x+c.y-c.z, c.x+c.z, c.x-c.y-c.z); return max(r,0.)/max(1.-lum(max(r,0.))*1.5, .002); }
vec3 hist(vec2 u){ vec2 s = 1./uPx, p = u*s, c = floor(p-.5)+.5, f = p-c, w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w = w1+w2; vec2 a = (c-1.)*uPx, b = (c+2.)*uPx, m = (c+w2/w)*uPx;
  vec4 r = vec4(textureLod(tH,vec2(m.x,a.y),0.).rgb,1.)*w.x*w0.y+vec4(textureLod(tH,vec2(a.x,m.y),0.).rgb,1.)*w0.x*w.y+vec4(textureLod(tH,m,0.).rgb,1.)*w.x*w.y+vec4(textureLod(tH,vec2(b.x,m.y),0.).rgb,1.)*w3.x*w.y+vec4(textureLod(tH,vec2(m.x,b.y),0.).rgb,1.)*w.x*w3.y; return max(r.rgb/r.a, 0.); }
void main(){
  vec3 m1 = vec3(0.), m2 = vec3(0.), c = vec3(0.), lo = vec3(1e3), hi = vec3(-1e3); float zc = 1., zf = 0.; vec2 zu = vUv;
  for(int y = -1; y <= 1; y++) for(int x = -1; x <= 1; x++){ vec2 u = vUv+vec2(x,y)*uPx; vec3 q = enc(textureLod(tC,u,0.).rgb); m1 += q; m2 += q*q; lo = min(lo,q); hi = max(hi,q); if(x == 0 && y == 0) c = q; float d = textureLod(tDepth,u,0.).x; zf = max(zf, d); if(d < zc){ zc = d; zu = u; } }
  float z = viewDist(zc), far = viewDist(zf); vec2 vel = vec2(0.); float k = uKeep, was = z;
  if(z > .75){ vec3 P = viewPos(zu); if(zc >= 1.) P *= 90./max(-P.z,1e-3); vec4 w = uCamW*vec4(P,1.), a = uVP*w, b = uPrevVP*w; vel = b.xy/b.w*.5-a.xy/a.w*.5; if(b.w <= 0.) k = 0.; was = b.w; } else k *= .8;      // hands ride with the camera
  vec2 u = vUv+vel; if(u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) k = 0.;
  float hz = textureLod(tH, u, 0.).a, off = max(max(was-hz, hz-max(was, was+far-z)), 0.)/max(was,.1);   /* on the edge of a thin bar the depth of last frame may be either side: both are right, or the bar is never smoothed */ m1 /= 9.; vec3 sd = sqrt(max(m2/9.-m1*m1, 0.)); float g = mix(1.35, .8, smoothstep(.04,.2,off)); k *= mix(1., .3, smoothstep(.03,.12,off));
  float mv = z > .75 ? step(.497, textureLod(tN, zu, 0.).z) : 0.; g *= mix(1., .62, mv); k *= mix(1., .55, mv);   // a creature moves on its own: keep little of what was there
  vec3 h = enc(hist(u)); vec3 e = max(sd*g, vec3(1e-4)), dv = h-m1, q = abs(dv/e); float mx = max(q.x,max(q.y,q.z)); if(mx > 1.) h = m1+dv/mx; h = clamp(h, lo-.02*sd, hi+.02*sd);
  k *= 1.-.25*min(1., length(vel/uPx)*.05); vec3 r = dec(mix(c, h, k)); if(!(r.r+r.g+r.b >= 0.)) r = textureLod(tC,vUv,0.).rgb;
  o = vec4(min(r, vec3(400.)), z);
}`;

// Settles the half-res dither over a few frames; reprojected and clamped so moving light does not smear.
const SETTLE = HEAD + DEPTH + /* glsl */`
uniform sampler2D tA, tH; uniform mat4 uCamW, uPrevVP; uniform vec2 uPx; uniform float uKeep;
void main(){
  vec4 c = textureLod(tA, vUv, 0.), lo = c, hi = c, m = c;
  for(int y = -2; y <= 2; y += 2) for(int x = -2; x <= 2; x += 2){ vec4 q = textureLod(tA, vUv+uPx*(vec2(x,y)+.5*sign(vec2(x,y))), 0.); lo = min(lo,q); hi = max(hi,q); m += q; }
  m *= .1; vec3 P = viewPos(vUv); vec4 q = uPrevVP*(uCamW*vec4(P,1.)); vec2 u = q.xy/q.w*.5+.5; float k = uKeep;
  if(q.w <= 0. || any(lessThan(u,vec2(0.))) || any(greaterThan(u,vec2(1.)))) k = 0.;
  vec4 h = textureLod(tH, u, 0.); if(!(h.r >= 0. && h.a >= 0.)) h = m;
  o = mix(c, clamp(h, min(lo,m*.7), max(hi,m*1.3)), k*(1.-min(.5,length(u-vUv)*8.)));
}`;

const BLUR = HEAD + DEPTH + /* glsl */`
uniform sampler2D tA; uniform vec2 uDir;
void main(){
  float z = distAt(vUv); vec4 s = vec4(0.); float w = 0.;
  for(int i = -3; i <= 3; i++){ vec2 u = vUv+uDir*float(i); float q = exp(-float(i*i)*.11)*exp(-abs(distAt(u)-z)*9./(.3+z*.35)); s += textureLod(tA,u,0.)*q; w += q; }
  o = s/max(w,1e-4);
}`;

const COMBINE = HEAD + DEPTH + /* glsl */`
uniform sampler2D tC, tA, tI, tN, tO, tR; uniform vec2 uHalf, uPx; uniform float uAo, uRf;
void main(){
  vec3 c = textureLod(tC, vUv, 0.).rgb; float z = distAt(vUv);
  vec2 g = vUv/uHalf-.5, f = fract(g); g = (floor(g)+.5)*uHalf; vec4 s = vec4(0.); float w = 0.;
  for(int i = 0; i < 4; i++){ vec2 k = vec2(i&1, i>>1), u = g+k*uHalf, b = mix(1.-f, f, k); float q = (b.x*b.y+.002)/(.02+abs(distAt(u)-z)/(.2+z)); s += textureLod(tA,u,0.)*q; w += q; }
  s /= max(w,1e-5);
  if(uAo > .5 && z < 30.){      // occlusion takes from the indirect light only; reflections replace the coarse ones
    float a = 0., aw = 0.; vec2 near = vec2(0.); vec4 r = vec4(0.);
    for(int y = -1; y <= 2; y++) for(int x = -1; x <= 2; x++){ vec2 u = vUv+vec2(x,y)*uPx; float q = 1./(.02+abs(distAt(u)-z)/(.05*z)); vec3 ao = textureLod(tO,u,0.).rgb; a += ao.r*q; near += ao.gb*q; if(uRf > .5 && (x&1) == 0 && (y&1) == 0) r += vec4(textureLod(tR,u,0.))*q; aw += q; if(uRf > .5 && (x&1) == 0 && (y&1) == 0) s.a += q; }
    a /= aw; near /= aw; r /= max(s.a-1., 1e-3); vec4 ind = textureLod(tI, vUv, 0.); a = mix(a, 1., .12*(1.-a)); { vec3 dir = max(c-ind.rgb, vec3(0.)); c = min(c, ind.rgb)+dir*near.y*mix(1., near.x, .9)*mix(1., a, .4); a *= mix(1., near.x, .8); } c = max(c-ind.rgb*(1.-a), vec3(0.)); c += r.rgb*mix(1., a, .5)-min(ind.rgb, vec3(ind.a))*r.a*a; c = max(c, vec3(0.)); }
  c += s.rgb;
  if(!(c.r >= 0.)) c.r = 0.; if(!(c.g >= 0.)) c.g = 0.; if(!(c.b >= 0.)) c.b = 0.;
  o = vec4(min(c, vec3(400.)), 1.);
}`;

// Haze is added per pixel after MSAA, so bright fog behind a thin bar leaves stair steps. This finds the edge, walks to both ends and blends across it.
const EDGE = HEAD + /* glsl */`
uniform sampler2D tC; uniform vec2 uPx;
float Lm(vec2 u){ return log2(lum(textureLod(tC, u, 0.).rgb)+.004)*.12; }
void main(){
  vec4 base = textureLod(tC, vUv, 0.); o = base; vec2 x = vec2(uPx.x,0.), y = vec2(0.,uPx.y);
  float m = Lm(vUv), n = Lm(vUv+y), s = Lm(vUv-y), e = Lm(vUv+x), w = Lm(vUv-x), hi = max(m,max(max(n,s),max(e,w))), lo = min(m,min(min(n,s),min(e,w))), range = hi-lo;
  if(range < .055) return;
  float ne = Lm(vUv+x+y), nw = Lm(vUv-x+y), se = Lm(vUv+x-y), sw = Lm(vUv-x-y);
  bool hz = abs(nw+sw-2.*w)+2.*abs(n+s-2.*m)+abs(ne+se-2.*e) >= abs(nw+ne-2.*n)+2.*abs(w+e-2.*m)+abs(sw+se-2.*s);
  float a = hz ? s : w, b = hz ? n : e, ga = abs(a-m), gb = abs(b-m), st = hz ? uPx.y : uPx.x, grad = .25*max(ga,gb), avg; if(ga >= gb){ st = -st; avg = .5*(a+m); } else avg = .5*(b+m);
  vec2 u = vUv+(hz ? vec2(0.,st*.5) : vec2(st*.5,0.)), d = hz ? x : y, u1 = u-d, u2 = u+d; float l1 = Lm(u1)-avg, l2 = Lm(u2)-avg, k = 1.; bool r1 = abs(l1) >= grad, r2 = abs(l2) >= grad;
  for(int i = 0; i < 10 && !(r1 && r2); i++){ k = i < 4 ? 1. : i < 7 ? 2. : 5.; if(!r1){ u1 -= d*k; l1 = Lm(u1)-avg; r1 = abs(l1) >= grad; } if(!r2){ u2 += d*k; l2 = Lm(u2)-avg; r2 = abs(l2) >= grad; } }
  float d1 = hz ? vUv.x-u1.x : vUv.y-u1.y, d2 = hz ? u2.x-vUv.x : u2.y-vUv.y; bool one = d1 < d2, good = ((one ? l1 : l2) < 0.) != (m < avg);
  float off = good ? .5-min(d1,d2)/(d1+d2) : 0., sub = clamp(abs((2.*(n+s+e+w)+ne+nw+se+sw)/12.-m)/range, 0., 1.); sub = sub*sub*(3.-2.*sub); off = max(off, sub*sub*.6);
  o = vec4(textureLod(tC, vUv+(hz ? vec2(0.,off*st) : vec2(off*st,0.)), 0.).rgb, 1.);
}`;

// What the glass does before the sensor: a cheap fixed-focus lens is never quite sharp, less so in the corners and closer than arm's length; then the smear of a long shutter.
const MOTION = HEAD + DEPTH + /* glsl */`
uniform sampler2D tC; uniform mat4 uCamW, uPrevVP; uniform vec2 uPx; uniform float uShutter, uS, uFloor; uniform vec2 uHandL, uHandR;
// near enough to be a hand, and not the boards the wearer is lying on
bool hand(vec2 u){ return distAt(u) < .7 && (uCamW*vec4(viewPos(u),1.)).y > uFloor+.014; }
float coc(float z){ return uS*min(3.4*max(1./max(z,.12)-1.2, 0.), 8.); }
void main(){
  vec3 P = viewPos(vUv); float z = -P.z; vec3 base = textureLod(tC, vUv, 0.).rgb;
  vec2 c2 = (vUv-.5)*2.; c2.x *= uPx.y/uPx.x; float a = uPx.y/uPx.x, r2 = dot(c2,c2)/(1.+a*a), soft = uS*(.3+1.3*smoothstep(.42,1.,r2)), near = coc(z);
  for(int i = 0; i < 4; i++){ vec2 d = vec2(i&1, i>>1)*2.-1.; near = max(near, coc(distAt(vUv+d*uPx*3.6*uS))); }
  float R = max(soft, near), w = 1.; vec3 s = base; float r0 = 6.2831853*ign(gl_FragCoord.xy)*step(2.5*uS, R);
  int nb = R > 3.*uS ? 26 : 12;
  for(int i = 0; i < nb; i++){ float r = sqrt((float(i)+.6)/float(nb))*R, t = float(i)*2.3999632+r0; vec2 u = clamp(vUv+vec2(cos(t),sin(t))*r*uPx, uPx, 1.-uPx); float k = clamp(max(soft, coc(distAt(u)))-r+1., 0., 1.); s += min(textureLod(tC,u,0.).rgb, vec3(60.))*k; w += k; }
  { vec3 q = (s-base)/max(w-1., .5); float lq = lum(q)*6.+.01, lb = lum(base); if(lb > lq) s -= base*(1.-lq/lb); } s /= w; o = vec4(s, 1.);
  // the wearer's own hands swing apart from the camera: they smear along their own path, a little over what is behind them
  vec2 hv = vUv.x < .5 ? uHandL : uHandR; float hl = length(hv);
  if(hl > .0007){ hv *= min(1., .06/hl); vec2 dv = normalize(hv/uPx)*uPx*2.; bool own = hand(vUv) || hand(vUv+dv) || hand(vUv-dv); float hr = (ign(gl_FragCoord.xy)-.5)*(hl > .01 ? .4 : 1.), n = 0.; vec3 hs = vec3(0.); int nt = hl > .01 ? 40 : TAPS; for(int i = 0; i < nt; i++){ vec2 u = clamp(vUv+hv*((float(i)+.5+hr)/float(nt)-.5), uPx, 1.-uPx); vec3 q = textureLod(tC,u,0.).rgb; float k = hand(u) || hand(u+dv) || hand(u-dv) ? 1. : 0.; hs += min(q, vec3(4.))*k; n += k; }   /* colour is a pixel wider than depth at an outline, so look a little to both sides */ if(n > 0.) s = mix(s, hs/n, smoothstep(.0007,.004,hl)*(own ? 1. : n/float(nt))); o = vec4(s, 1.); }
  if(hand(vUv)) return; if(hl > .0007){ vec2 dv = normalize(hv/uPx)*uPx*2.; if(hand(vUv+dv) || hand(vUv-dv)) return; }
  vec4 q = uPrevVP*(uCamW*vec4(P,1.)); if(q.w <= 0.) return;
  vec2 v = (vUv-(q.xy/q.w*.5+.5))*uShutter; float l = length(v); if(l < .0007) return; v *= min(1., .085/l);
  float rr = ign(gl_FragCoord.xy)-.5; vec3 m = base; w = 1.;
  for(int i = 0; i < TAPS; i++){ vec2 u = vUv+v*((float(i)+.5+rr)/float(TAPS)-.5); if(u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) continue;
    float k = hand(u) ? 0. : 1.; m += textureLod(tC,u,0.).rgb*k; w += k; }
  o = vec4(mix(s, m/w, smoothstep(.0007,.004,l)), 1.);
}`;

const DOWN = HEAD + /* glsl */`
uniform sampler2D tC; uniform vec2 uPx; uniform float uFirst;
vec3 S(float x, float y){ return textureLod(tC, vUv+uPx*vec2(x,y), 0.).rgb; }
vec3 G(vec3 a, vec3 b, vec3 c, vec3 d, inout float w, float k){ vec3 m = (a+b+c+d)*.25; k *= mix(1., 1./(1.+lum(m)*.12), uFirst); w += k; return m*k; }
void main(){
  vec3 a=S(-2.,2.),b=S(0.,2.),c=S(2.,2.),d=S(-2.,0.),e=S(0.,0.),f=S(2.,0.),g=S(-2.,-2.),h=S(0.,-2.),i=S(2.,-2.),j=S(-1.,1.),k=S(1.,1.),l=S(-1.,-1.),m=S(1.,-1.);
  float w = 0.; vec3 r = G(j,k,l,m,w,.5)+G(a,b,d,e,w,.125)+G(b,c,e,f,w,.125)+G(d,e,g,h,w,.125)+G(e,f,h,i,w,.125); o = vec4(r/w, 1.);
}`;
const UP = HEAD + /* glsl */`
uniform sampler2D tC, tB; uniform vec2 uPx; uniform float uMix;
void main(){ vec3 s = vec3(0.); for(int y = -1; y <= 1; y++) for(int x = -1; x <= 1; x++) s += textureLod(tC, vUv+uPx*vec2(x,y), 0.).rgb*float((2-abs(x))*(2-abs(y)));
  o = vec4(mix(textureLod(tB, vUv, 0.).rgb, s/16., uMix), 1.); }`;

// Exposure and white balance as cheap camera firmware does them: slams shut on light, creeps open, overshoots and hunts. r gain, g mean, b speed, a warm(+)/cold(-) drift
const METER = HEAD + /* glsl */`
uniform sampler2D tC, tP; uniform float uDt, uSnap, uTime, uDay, uProt, uNight, uTop;
void main(){
  float s = 0., m = 0., w = 0., h1 = 0., h2 = 1e-4, w1 = 0., w2 = 1e-4; vec3 cs = vec3(0.);
  for(int y = 0; y < 14; y++) for(int x = 0; x < 20; x++){ vec2 u = (vec2(x,y)+.5)/vec2(20.,14.), c = u-.5; vec3 q = textureLod(tC,u,0.).rgb; float k = exp(-dot(c,c)*3.2), cool = 1.-smoothstep(.78,1.02,q.r/max(q.b,1e-4)), l = min(lum(q), mix(24., .8, cool)); s += log2(l+.0015)*k; m += l*k; w += k; { float b = min(l, 16.)*(1.-cool); h1 += b*b*b*k; h2 += b*b*k; b = min(lum(q), 12.)*cool; w1 += b*b*b*k; w2 += b*b*k; } cs += q/(1.+l*2.)*k; }
  float avg = mix(exp2(s/w), m/w, .24), want = log2(clamp(.115*pow(avg/(avg+.010),.62)/max(avg,1e-4), .05, mix(7.5, 17., uNight))); { float top = log2(1.5/max(h1/h2, 1e-3)); want = min(want, mix(want, top, uProt*(1.-.7*uDay))); float wl = w1/w2; want = max(want, min(log2(4.2/max(wl,.01)), want+.9*smoothstep(.3,.8,wl)*(1.-uDay)*(1.-.5*uProt))); } want = min(want, uTop); vec4 p = textureLod(tP, vec2(.5), 0.);
  float dark = clamp(want*.4, 0., 1.); want += .07*dark*sin(uTime*1.7+sin(uTime*.43)*3.);
  float wb = clamp(log2((cs.r+.002)/(cs.b+.002)), -1.2, 1.6);
  if(!(p.r > 0.) || uSnap > .5){ o = vec4(exp2(want), avg, 0., wb); return; }
  float x = log2(p.r), v = p.b; bool shut = want < x; float k = shut ? 6.2 : 2.3, z = shut ? .62 : .8, h = uDt/4.;
  for(int i = 0; i < 4; i++){ v += (k*k*(want-x)-2.*z*k*v)*h; v = clamp(v, -14., 2.2); x += v*h; }
  o = vec4(exp2(clamp(x,-5.,4.7)), avg, v, mix(p.a, wb, 1.-exp(-uDt*.7)));
}`;

const FINAL = HEAD + /* glsl */`
uniform vec4 uLook; uniform sampler2D tC, tB, tL, tE; uniform vec2 uRes; uniform float uTime, uFrame;
uniform float fExp, fFade, fWhite, fShake, fBreath, fDread, fDawn, uNight, uWild;
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float gn(vec2 p){ return (hash(p)+hash(p+61.7)+hash(p+131.3)-1.5)*1.15; }
vec2 lens(vec2 p, float k, float a2){ return p*(1.+k*dot(p,p)/a2)/(1.+k); }
// Sensor with a wide-range mode: straight in the shadows, long shoulder, and colour that drains out as a channel fills up.
vec3 curve(vec3 x){ x = max(x,0.); float m = max(x.r,max(x.g,x.b)); vec3 a = x*(1.+x/44.)/(1.+x*.94); float t = m*(1.+m/44.)/(1.+m*.94); vec3 b = x*(t/max(m,1e-5)); return min(mix(b, a, .45+.55*smoothstep(.3,3.,m)), 1.); }
vec3 enc(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,1e-5), vec3(1./2.4))-.055, step(.0031308,c)); }
void main(){
  vec2 uv = vUv; float fr = floor(uTime*30.), asp = uRes.x/uRes.y;
  // rolling shutter wobble when the unit is knocked
  uv.x += (sin(uv.y*9.+uTime*61.)*.006+sin(uv.y*23.-uTime*97.)*.0025)*fShake; uv.y += sin(uTime*73.)*.006*fShake;
  vec2 p = (uv-.5)*2.; p.x *= asp; float a2 = 1.+asp*asp, r2 = dot(p,p)/a2; p *= 1.-.012*fBreath*(.5+.5*sin(uTime*2.1));
  float ca = .0030+.002*fExp+.003*fDread; vec2 inv = vec2(1./asp,1.)*.5;
  vec2 ug = lens(p,.17,a2)*inv+.5, ur = lens(p*(1.-ca*r2*r2),.17,a2)*inv+.5, ub = lens(p*(1.+ca*r2*r2),.17,a2)*inv+.5; ub = min(ub,.9995); 
  vec3 c = vec3(textureLod(tC,ur,0.).r, textureLod(tC,ug,0.).g, textureLod(tC,ub,0.).b);
  vec4 me = textureLod(tE, vec2(.5), 0.); float gain = me.r*exp2(clamp(-me.b*.05, -.5, .5)*(vUv.y-.5));   // rows read out one after another, so a moving exposure slants down the picture
  vec3 soft = textureLod(tL, ug, 0.).rgb;
  vec3 bl = textureLod(tB, ug, 0.).rgb;
  float ev = gain*(1.+1.1*fExp*fExp); vec3 wb = vec3(exp2(-me.a*.36), 1., exp2(me.a*.36))*(1.-fDawn)+fDawn; c *= wb; bl *= wb;   // balance follows whichever lamp fills the frame, never all the way
  c = c*ev; bl *= ev;
  float smear = vn(p*3.1+7.)*vn(p*vec2(9.,2.3)+3.)+.35*vn(p*vec2(41.,17.))*vn(p*2.3);
  c = mix(c, bl, .018+.05*smear*smoothstep(.1,.9,smear+.25)+.025*fExp+.05*fDawn)+max(bl-.5,0.)*.2*vec3(1.08,.98,.94)+max(soft*ev-.8,0.)*.22;   // grease on the glass, then red-leaning halation round clipped light
  // vignette in the lens, before the sensor
  float vg = 1.-smoothstep(.4-.25*fDread,1.15,r2)*(.34+.4*fDread); vg *= 1.-fBreath*.25*smoothstep(.5,1.,r2); c *= vg;
  c = max(c,0.); { float q = lum(c); c = mix(vec3(q), c, mix(.42, 1., smoothstep(.002,.05,q)))*mix((q+.0013)/(q+.0045), 1., fDawn*.7); }   /* near black the sensor sees almost no colour */
  { float q = lum(c); c = mix(c, vec3(q)*vec3(.94,1.,1.05), .75*uNight*(1.-smoothstep(.04,.3,q))); c *= 1.-uLook.w*(1.-.85*uNight)*(1.-fDawn)*(1.-smoothstep(0., .085, q)); }   /* what no lamp reaches sinks; it sits after the metering, so auto exposure cannot lift it back */
  c = curve(c);
  // grade: thin colour, green-cool shadows, black that never quite closes
  c.r *= 1.-.17*smoothstep(.2,.65,(c.r-c.g)/max(c.r,1e-4))*(1.-fDawn);   // a white LED has little deep red in it: skin and pine look duller than by daylight
  float Y = lum(c); c = mix(vec3(Y), c, mix(.84, .98, smoothstep(.05,.35,Y))-.22*fDread+.04*fDawn);
  { float g = uWild*smoothstep(.05,.4,(c.g-max(c.b,c.r*.96))/max(c.g,1e-4)); c = mix(c, vec3(lum(c))*vec3(1.05,1.,.88), .5*g); }   // moss under a white LED on a cheap sensor: olive and grey, not green
  c *= mix(vec3(.985,1.,1.), vec3(.965,1.,1.03), fDawn); c = c*(1.-.004)+vec3(.0005,.0008,.0009);
  c = enc(clamp(c,0.,1.));
  // raw sensor noise: strong and coloured in the shadows, faint in the light. CLEAN then smears it away the way camera firmware does
  vec2 gp = floor(gl_FragCoord.xy), sd = vec2(hash(vec2(fr,.5)),hash(vec2(fr,1.5)))*911.; { float l = lum(c), g01 = clamp(log2(max(gain,1e-3)/.35)/4., 0., 1.), a = mix(uLook.x*(.06+.04*g01)*(1.+1.1*uNight), uLook.y*.02, smoothstep(.04,.26,l))*smoothstep(-.05,.06,l)*(1.-.5*fDawn);
    float n = gn(gp+sd); vec3 k = vec3(gn(gp+sd+17.3), gn(gp-sd+41.9), gn(gp+sd.yx+73.1)), m = vec3(vn(gp*.23+sd), vn(gp*.23-sd.yx+9.), vn(gp*.19+sd.yx+31.))-.5;
    float dp = (1.-smoothstep(.02,.2,l))*(1.-fDawn); vec2 s2 = vec2(floor(uTime*3.))*vec2(17.3,9.1); vec3 bq = vec3(vn(gp*.045+s2)+vn(gp*.11-s2), vn(gp*.04-s2.yx+31.)+vn(gp*.1+s2), vn(gp*.05+s2.yx+77.)+vn(gp*.12-s2+5.))-1.;
    c += dp*(vec3(.012,.0095,.0125)+bq*vec3(.028,.012,.033)*uLook.z);
    c = max(c+a*(n*.6+(k*vec3(.8,.45,1.)+m*vec3(.9,.4,1.1))*uLook.z), 0.); }
  c = mix(c, vec3(.985,1.,.995), clamp(fWhite*fWhite*(1.+.4*(1.-r2)), 0., 1.));
  o = vec4(c*(1.-clamp(fFade,0.,1.)), 1.);
}`;

// Firmware clean-up of the raw picture: averages what differs little, keeps strong edges, colour smeared wider than brightness; then a light edge line.
const CLEAN = HEAD + /* glsl */`
uniform sampler2D tC, tT; uniform vec2 uPx; uniform vec4 uText;   // where the text sits: corner, one over size
vec3 ycc(vec3 c){ float y = dot(c, vec3(.299,.587,.114)); return vec3(y, (c.b-y)*.564, (c.r-y)*.713); }
void main(){
  vec3 c = ycc(textureLod(tC,vUv,0.).rgb), a = vec3(0.); for(int i = 0; i < 4; i++) a += ycc(textureLod(tC,vUv+(vec2(i&1,i>>1)*2.-1.)*uPx*1.2,0.).rgb);
  float g = (a.x+c.x)*.2, sr = mix(.13, .024, smoothstep(.05,.32,g)), far = mix(4.6, 1.9, smoothstep(.1,.32,g)), w = 0., wc = 0., s = 0., wide = 0.; vec2 sc = vec2(0.);
  for(int i = 0; i < NTAP; i++){ float r = sqrt((float(i)+.5)/float(NTAP)), t = float(i)*2.3999632; vec2 d = vec2(cos(t),sin(t))*r*uPx; vec3 q = ycc(textureLod(tC,vUv+d*far,0.).rgb), q2 = ycc(textureLod(tC,vUv+d*9.,0.).rgb);
    float e = (q.x-g)/sr, k = exp(-e*e)*(1.1-r*.7); s += q.x*k; w += k; wide += q.x; e = (q2.x-g)/(sr*1.6); k = exp(-e*e)+.002; sc += q2.yz*k; wc += k; }
  float y = w > .4 ? s/w : g; y = mix(y, c.x, .72*smoothstep(.1,.3,g)); float hp = mix(g, c.x, .6*smoothstep(.12,.3,g))-wide/float(NTAP);
  y += clamp(hp*.9, -.05, .07)*smoothstep(.006,.035,abs(hp))*smoothstep(.03,.2,g);
  o = vec4(max(y,0.), sc/wc, 1.);
  if(uText.z > 0.){ vec2 u = (vUv-uText.xy)*uText.zw; if(u.x > 0. && u.y > 0. && u.x < 1. && u.y < 1.){ vec4 t = texture(tT, u); o.xyz = mix(o.xyz, ycc(t.rgb/max(t.a,1e-3)), t.a); } }
}`;

// The video file. Eight by eight blocks, brightness at full and colour at half resolution, a cosine transform, a quantiser with a dead zone. What is coded is the
// difference from the last decoded picture, so faint noise and blocks stand still until something really changes, and a few blocks at a time are sent afresh.
const DCT = /* glsl */`
uniform float uQ; const float PI16 = .19634954;
float cs(int x, int k){ return cos(float((2*x+1)*k)*PI16)*(k == 0 ? .35355339 : .5); }
uniform sampler2D tM; uniform vec2 uPan, uOld;   // how far the picture moved since the last frame, and the way it was moving when data went missing
#ifdef COLOUR
  #define BLOCK ((p>>3)*2)
  #define PLANE .5
#else
  #define BLOCK (p>>3)
  #define PLANE 1.
#endif
int lost(vec4 m){ return int(m.z*255.+.5); }
float fresh(ivec2 p){ p >>= 3;
  #ifdef COLOUR
    p *= 2; return step(.5, texelFetch(tM,p,0).x+texelFetch(tM,p+ivec2(1,0),0).x+texelFetch(tM,p+ivec2(0,1),0).x+texelFetch(tM,p+1,0).x);
  #else
    return texelFetch(tM,p,0).x;
  #endif
}
`;
// Each block is coded against the last picture or from nothing, whichever leaves less to send: what moves fast starts clean instead of dragging its old outline along.
const MODE = HEAD + /* glsl */`
uniform sampler2D tC, tP, tD; uniform vec2 uSize; uniform float uKey, uFrame; uniform vec4 uHit;   // data lost now: how much, seed, how much of it grey; share of the damage mended
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
void main(){ ivec2 b = ivec2(gl_FragCoord.xy)*8; float v[64], m = 0., d = 0., a = 0.; for(int i = 0; i < 64; i++){ ivec2 q = b+ivec2(i&7, i>>3); v[i] = texelFetch(tC, min(q, ivec2(uSize)-1), 0).x; m += v[i]/64.; d += abs(v[i]-texelFetch(tP, q, 0).x); }
  for(int i = 0; i < 64; i++) a += abs(v[i]-m);
  float f = uKey > .5 || d > a*.85+.9 || hash(vec2(b)+fract(uFrame*.61803)*vec2(713.,391.)) > .992 ? 1. : 0.;
  // Lost data, in whole 16 x 16 blocks. A block that lost its data goes on from the wrong picture until the next full one: z counts the frames it still drags (1: it only sticks), +128 on the frame it falls to grey.
  vec2 mb = floor(gl_FragCoord.xy*.5), w = texelFetch(tD, ivec2(gl_FragCoord.xy), 0).zw; float n = mod(floor(w.x*255.+.5), 128.), was = n;
  if(n > 1.) n -= 1.; if(uKey > .5 || hash(mb*1.7+fract(uFrame*.7548)*vec2(517.,233.)) < uHit.w) n = 0.;
  if(uKey < .5 && uHit.x > 0. && vn(mb*vec2(.11,.23)+uHit.y)*.74+vn(mb*vec2(.4,.8)-uHit.y)*.26 > 1.-uHit.x){
    n = 1.+floor(max(vn(mb*vec2(.21,.5)+uHit.y*1.3)-.3, 0.)*34.); w.y = vn(mb*vec2(.12,.6)-uHit.y*.7); if(vn(mb*vec2(.10,.26)+uHit.y*2.1) > 1.-uHit.z) n += 128.; }
  if(n > 0.) f = 0.; else if(was > 0.) f = 1.;
  o = vec4(f, m, n/255., w.y); }`;
const ENC_H = HEAD + DCT + /* glsl */`
uniform sampler2D tC, tP, tS; uniform vec2 uSize;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); int b = p.x&~7, k = p.x&7; vec2 s = vec2(0.); float f = fresh(p); bool bad = lost(texelFetch(tM, BLOCK, 0)) > 0;   // the camera does not know what the player of the file lost: it goes on sending the change from its own last picture
  for(int i = 0; i < 8; i++){ ivec2 q = ivec2(b+i, p.y);
    #ifdef COLOUR
      vec2 v = textureLod(tC, min((vec2(q)*2.+1.)/uSize, 1.-.5/uSize), 0.).yz, was = vec2(0.); if(bad){ s += (v-textureLod(tS, clamp((vec2(q)*2.+1.+uPan)/uSize, .5/uSize, 1.-.5/uSize), 0.).yz)*cs(i, k); continue; }
    #else
      vec2 v = vec2(texelFetch(tC, min(q, ivec2(uSize)-1), 0).x, 0.), was = vec2(.5,0.); if(bad){ s += vec2(v.x-texelFetch(tS, clamp(q+ivec2(uPan), ivec2(0), ivec2(uSize)-1), 0).x, 0.)*cs(i, k); continue; }
    #endif
    s += (v-(f > .5 ? was : texelFetch(tP, q, 0).xy))*cs(i, k); }
  o = vec4(s, 0., 1.); }`;
const ENC_V = HEAD + DCT + /* glsl */`
uniform sampler2D tC;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); int b = p.y&~7, k = p.y&7, h = p.x&7; vec2 s = vec2(0.);
  for(int i = 0; i < 8; i++) s += texelFetch(tC, ivec2(p.x, b+i), 0).xy*cs(i, k);
  float f = fresh(p), n = float(h+k), lit = smoothstep(.07,.3, texelFetch(tM, BLOCK, 0).y), q = uQ*mix(1.15, .5, lit)*(.6+.07*n+.004*n*n)*(f > .5 && n < .5 ? .35 : 1.);
  s = sign(s)*floor(abs(s)/q+mix(.3,.42,f))*q; o = vec4(s, 0., 1.); }`;
const DEC_V = HEAD + DCT + /* glsl */`
uniform sampler2D tC;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); int b = p.y&~7, x = p.y&7; vec2 s = vec2(0.); for(int i = 0; i < 8; i++) s += texelFetch(tC, ivec2(p.x, b+i), 0).xy*cs(x, i); o = vec4(s, 0., 1.); }`;
const DEC_H = HEAD + DCT + /* glsl */`
uniform sampler2D tC, tP;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); int b = p.x&~7, x = p.x&7; vec2 s = vec2(0.); for(int i = 0; i < 8; i++) s += texelFetch(tC, ivec2(b+i, p.y), 0).xy*cs(x, i);
  #ifdef COLOUR
    vec2 was = vec2(0.);
  #else
    vec2 was = vec2(.5,0.);
  #endif
  vec4 m = texelFetch(tM, BLOCK, 0); int n = lost(m), g = n&127;
  if(n > 0){ vec2 d = uPan; if(g > 1){ d += uOld*(.35+1.3*m.w)+vec2(-uOld.y,uOld.x)*(m.w-.5)*.5;
    #ifdef COLOUR
      d *= 1.7;
    #endif
    } vec2 q = texelFetch(tP, clamp(p+ivec2(round(d*PLANE)), ivec2(0), textureSize(tP,0)-1), 0).xy;
    #ifdef COLOUR
      if(n > 127) q = q*.3+vec2(-.009,-.015)*(.3+1.4*m.w); s = clamp(s+q, -.4, .4);
    #else
      if(n > 127) q.x = mix(q.x, .15+.09*m.w, .8); s += q;
    #endif
  } else s += fresh(p) > .5 ? was : texelFetch(tP, p, 0).xy;
  #ifndef COLOUR
    s = clamp(s, 0., 1.);
  #endif
  o = vec4(s, 0., 1.); }`;
const SHOW = HEAD + /* glsl */`
uniform sampler2D tY, tK; uniform vec2 uSize, uPlane; uniform vec4 uGrain;   // fine grain in the dark, its colour, frame, blotches
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y)-.5; }
float gn(vec2 p){ return (hash(p)+hash(p+61.7)+hash(p+131.3)-1.5)*1.15; }
float Y(vec2 p){ return textureLod(tY, p/uPlane, 0.).x; }
void main(){ vec2 p = vUv*uSize; float y = Y(p);
  vec2 m = mod(p, 8.), e = step(7., m)-step(m, vec2(1.));   // the decoder's own softening of block edges, where the step is small
  for(int i = 0; i < 2; i++) if(e[i] != 0.){ float q = Y(p+(i == 0 ? vec2(e.x,0.) : vec2(0.,e.y))); y = mix(y, q, .34*(1.-smoothstep(.02,.06,abs(q-y)))); }
  vec2 k = textureLod(tK, p/uPlane, 0.).xy;
  // The quantiser swallows noise this faint, so what is left of the sensor's grain is laid back in on decoding: new every frame, gone where the light is good.
  { float a = smoothstep(-.02,.045,y)*(1.-.85*smoothstep(.12,.42,y)); vec2 g = floor(p), h = floor(p*.5), sd = vec2(hash(vec2(uGrain.z,.5)), hash(vec2(uGrain.z,1.5)))*911.;
    y += a*uGrain.x*(gn(g+sd)+.45*gn(g+vec2(1.,0.)+sd)+.45*gn(g+vec2(0.,1.)+sd)); k += a*uGrain.y*vec2(gn(h+sd+17.3), gn(h-sd+41.9));
    vec2 s2 = vec2(floor(uGrain.z*.25))*vec2(17.3,9.1); a *= uGrain.w; y += a*.9*vn(p*.21+s2); k += a*vec2(vn(p*.13-s2.yx), vn(p*.12+s2+40.)); }
  o = vec4(clamp(vec3(y+1.402*k.y, y-.344*k.x-.714*k.y, y+1.772*k.x), 0., 1.), 1.); }`;

const LEVELS = {
  // samples: MSAA, sl/st: occlusion slices and steps, ssr: reflection steps, taa: temporal anti-aliasing
  high: { samples: 0, taa: 1, sl: 2, st: 5, near: 9, wide: 8, ssr: 26, steps: 12, taps: 14, clean: 16, maxW: 1920, haze: 1, slow: 38, calm: 35, floor: .8 },
  medium: { samples: 0, taa: 1, sl: 1, st: 5, near: 7, wide: 5, ssr: 0, steps: 13, taps: 6, clean: 10, maxW: 1440, haze: .5, slow: 19, calm: 18, floor: .5 },
  low: { samples: 0, taa: 0, sl: 1, st: 4, near: 6, wide: 4, ssr: 0, steps: 10, taps: 4, clean: 7, maxW: 1024, haze: .5, slow: 19, calm: 18, floor: .5 },
};
const FX = ['exposure', 'glitch', 'static', 'fade', 'white', 'shake', 'breath', 'dread', 'dawn'];
const RATE = { exposure: 14, glitch: 20, static: 24, fade: 9, white: 10, shake: 22, breath: 5, dread: 3, dawn: 2 };

// The four knobs of the picture: grain in the dark, grain in lit parts, colour in the grain, and how far unlit areas sink (0 = not at all).
export const LOOK = { grainDark: .8, grainLit: .35, grainColour: .8, dark: .55 };
// How hard the video file is squeezed: brightness and colour step sizes.
export const GRAIN = { fine: .0056, colour: .0074, blotch: .012 };
export const CODEC = { y: .058, c: .036 };

const clamp01 = x => Math.max(0, Math.min(1, x));

export class Pipeline {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera, volumes: [], autoscale: true, scale: 1, frame: 0, w: 0, h: 0 });
    this.fx = Object.fromEntries(FX.map(k => [k, 0]));
    this.now = { ...this.fx };
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false;
    this.quad = new THREE.Scene(); this.quad.add(this.tri); this.quad.matrixWorldAutoUpdate = false;
    this.cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;

    const V2 = () => new THREE.Vector2(), M4 = () => new THREE.Matrix4(), u = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
    this.common = { tDepth: { value: null }, uNF: { value: V2() }, uProjInv: { value: M4() }, uCamW: { value: M4() } };
    const mat = (frag, uni) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: frag, uniforms: { ...this.common, ...u(uni) }, depthTest: false, depthWrite: false });
    const three = f => [f(), f(), f()], v3 = () => new THREE.Vector3();
    this.mats = {
      shaft: mat(SHAFT, { tS0: this.white, tS1: this.white, tS2: this.white, uSM: three(M4), uLP: three(v3), uLD: three(v3), uLC: three(v3), uLA: three(() => new THREE.Vector4()), uOn: v3(), uHasS: v3(), uPx: V2(), uTime: 0, uFrame: 0, uProjY: 1, uHouse0: new THREE.Vector3(0, -3, 0), uHouse1: new THREE.Vector3(13, 2.7, 10), uMist: 0, uOpen: 0 }),
      settle: mat(SETTLE, { tA: null, tH: null, uPrevVP: M4(), uPx: V2(), uKeep: .88 }),
      blur: mat(BLUR, { tA: null, uDir: V2() }),
      gtao: mat(GTAO, { uProj: M4(), uLamp: new THREE.Vector4(), tN: null, uPx: V2(), uFrame: 0, uProjY: 1 }),
      ssr: mat(SSR, { tN: null, tC: null, uProj: M4(), uPx: V2(), uFrame: 0, uProjY: 1 }),
      taa: mat(TAA, { tC: null, tH: null, tN: null, uPrevVP: M4(), uVP: M4(), uPx: V2(), uKeep: .9 }),
      combine: mat(COMBINE, { tC: null, tA: null, tI: null, tN: null, tO: null, tR: null, uHalf: V2(), uPx: V2(), uAo: 1, uRf: 1 }),
      edge: mat(EDGE, { tC: null, uPx: V2() }),
      motion: mat(MOTION, { tC: null, uPrevVP: M4(), uPx: V2(), uShutter: .5, uS: 1, uHandL: V2(), uHandR: V2(), uFloor: 0 }),
      down: mat(DOWN, { tC: null, uPx: V2(), uFirst: 0 }),
      up: mat(UP, { tC: null, tB: null, uPx: V2(), uMix: .6 }),
      meter: mat(METER, { tC: null, tP: null, uDt: 0, uSnap: 1, uTime: 0, uDay: 0, uProt: .5, uNight: 0, uTop: 99 }),
      final: mat(FINAL, { uLook: new THREE.Vector4(...Object.values(LOOK)), tC: null, tB: null, tL: null, tE: null, uRes: V2(), uTime: 0, uFrame: 0, fExp: 0, fFade: 0, fWhite: 0, fShake: 0, fBreath: 0, fDread: 0, fDawn: 0, uNight: 0, uWild: 0 }),
      mode: mat(MODE, { tC: null, tP: null, tD: null, uSize: V2(), uKey: 1, uFrame: 0, uHit: new THREE.Vector4() }), clean: mat(CLEAN, { tC: null, tT: this.text(), uPx: V2(), uText: new THREE.Vector4() }), show: mat(SHOW, { uGrain: new THREE.Vector4(), tY: null, tK: null, uSize: V2(), uPlane: V2() }),
    };
    for (const k of ['Y', 'K']) for (const [n, f] of [['eh', ENC_H], ['ev', ENC_V], ['dv', DEC_V], ['dh', DEC_H]]) { const m = this.mats[n + k] = mat(f, { tC: null, tP: null, tM: null, tS: null, uPan: this.pan ||= V2(), uOld: this.old ||= V2(), uSize: V2(), uQ: k === 'Y' ? CODEC.y : CODEC.c }); if (k === 'K') m.defines = { COLOUR: '' }; }
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, ...o });
    this.rt = { ao: rt({ type: THREE.UnsignedByteType }), rf: rt(), t0: rt(), t1: rt(), a: rt(), b: rt(), h0: rt(), h1: rt(), hdr: rt(), aa: rt(), mb: rt(), e0: rt({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), e1: rt({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }) };
    for (const k of ['mode', 'mode0']) this.rt[k] = rt({ type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); for (const k of ['v0', 'v1', 'v2']) this.rt[k] = rt(); for (const k of ['y0', 'y1', 'ya', 'yb']) this.rt[k] = rt({ format: THREE.RedFormat }); for (const k of ['k0', 'k1', 'ka', 'kb']) this.rt[k] = rt({ format: THREE.RGFormat });
    this.rt.e0.setSize(1, 1); this.rt.e1.setSize(1, 1);
    this.dn = Array.from({ length: 6 }, () => rt()); this.up = Array.from({ length: 5 }, () => rt());
    this.prevVP = M4(); this.vp = M4(); this.snap = 2;
    this._times = []; this._easy = 0; this.lite = 0; this._calm = 0; this._ceil = 1; this._d = v3(); this._size = V2();
    this._prepass(scene); this.quality('high');
  }

  // The big walls and floors first fill in depth alone, so rooms hidden behind them cost no lighting.
  _prepass(scene) {
    const mats = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map(side => new THREE.MeshBasicMaterial({ side, colorWrite: false, polygonOffset: true, polygonOffsetFactor: .5, polygonOffsetUnits: 2 })), found = [], size = new THREE.Vector3();
    scene.traverse(o => {
      const m = o.material; if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(m) || !m.isMeshStandardMaterial || m.transparent || m.alphaTest > 0 || m.displacementMap || m.userData.sways || ['curtain', 'shower'].includes(m.name)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); if (o.geometry.boundingBox.getSize(size).length() > 1.8) found.push(o);
    });
    this.pre = { mats, meshes: found.map(o => { const p = new THREE.Mesh(o.geometry, mats[o.material.side]); p.name = 'depth'; p.renderOrder = -1000; p.matrixAutoUpdate = false; p.raycast = () => {}; o.add(p); return p; }) };
  }

  quality(q) {
    this.level = LEVELS[q] ? q : 'high'; this.gi?.quality(this.level);
    const L = LEVELS[this.level];
    const set = (m, d) => { m.defines = d; m.needsUpdate = true; };
    set(this.mats.shaft, { STEPS: L.steps }); set(this.mats.gtao, { SLICES: L.sl, STEPS: L.st, CLOSE: L.near, WIDE: L.wide }); set(this.mats.ssr, { MARCH: Math.max(4, L.ssr) }); set(this.mats.motion, { TAPS: L.taps }); set(this.mats.clean, { NTAP: L.clean });
    this.main?.depthTexture.dispose(); this.main?.dispose();
    this.main = new THREE.WebGLRenderTarget(4, 4, { count: 3, type: THREE.HalfFloatType, samples: L.samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.main.textures[2].type = THREE.UnsignedByteType; for (const i of [1, 2]) this.main.textures[i].minFilter = this.main.textures[i].magFilter = THREE.NearestFilter;
    this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter;
    this.scale = this._ceil = 1; this._calm = this.lite = 0; this._times.length = 0;
    if (this.w) this._alloc();
    return this;
  }

  setSize(w, h) {
    this.w = Math.max(2, w | 0); this.h = Math.max(2, h | 0);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this._alloc();
  }

  _alloc() {
    const pr = this.renderer.getPixelRatio(), L = LEVELS[this.level];
    this.haze = this.lite ? .5 : L.haze;
    const k = Math.min(1, L.maxW / (this.w * pr)) * pr * this.scale;
    const iw = this.iw = Math.max(16, Math.round(this.w * k / 2) * 2), ih = this.ih = Math.max(16, Math.round(this.h * k / 2) * 2);
    for (const k of ['ao', 'rf', 't0', 't1']) this.rt[k].setSize(k === 'rf' && !L.ssr || k[0] === 't' && !L.taa ? 4 : iw, k === 'rf' && !L.ssr || k[0] === 't' && !L.taa ? 4 : ih);
    this.main.setSize(iw, ih); this.rt.hdr.setSize(iw, ih); this.rt.aa.setSize(iw, ih); this.rt.mb.setSize(iw, ih);
    for (const k of ['a', 'b', 'h0', 'h1']) this.rt[k].setSize(iw * this.haze, ih * this.haze);
    let a = iw, b = ih;
    this.dn.forEach((t, i) => { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); this.up[i]?.setSize(a, b); });
    // the camera records at most 1080 lines, whatever the screen has
    { const f = Math.min(1, 1080 / (this.h * pr)), vw = this.vw = Math.round(this.w * pr * f), vh = this.vh = Math.round(this.h * pr * f), pw = this.pw = Math.ceil(vw / 16) * 16, ph = this.ph = Math.ceil(vh / 16) * 16;
      for (const k of ['v0', 'v1', 'v2']) this.rt[k].setSize(vw, vh); for (const k of ['y0', 'y1', 'ya', 'yb']) this.rt[k].setSize(pw, ph); for (const k of ['k0', 'k1', 'ka', 'kb']) this.rt[k].setSize(pw / 2, ph / 2); this.rt.mode.setSize(pw / 8, ph / 8); this.rt.mode0.setSize(pw / 8, ph / 8); this.key = 2; }
    this.still = true;
  }

  _pass(m, target) { this.tri.material = m; this.renderer.setRenderTarget(target); this.renderer.render(this.quad, this.cam2); }

  _volumes() {
    const U = this.mats.shaft.uniforms;
    for (let i = 0; i < 3; i++) {
      const v = this.volumes[i], l = v?.light, on = !!(l && v.on !== false && l.visible && l.intensity > 1e-3);
      U.uOn.value.setComponent(i, on ? (v.density ?? .02) : 0);
      const tex = on && l.castShadow ? l.shadow?.map?.texture : null;
      U['tS' + i].value = tex || this.white; U.uHasS.value.setComponent(i, tex ? 1 : 0);
      if (!on) continue;
      if (tex) U.uSM.value[i].copy(l.shadow.matrix);
      U.uLP.value[i].setFromMatrixPosition(l.matrixWorld);
      U.uLD.value[i].setFromMatrixPosition(l.target.matrixWorld).sub(U.uLP.value[i]);
      if (U.uLD.value[i].lengthSq() < 1e-8) U.uLD.value[i].set(0, -1, 0); else U.uLD.value[i].normalize();
      U.uLC.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity);
      const an = l.map ? .74 : l.angle, co = Math.cos(an); /* the torch's weak outer spill is too faint to show in the air */ U.uLA.value[i].set(co, Math.max(co + 1e-5, Math.cos(an * (1 - l.penumbra))), l.decay, l.distance);
    }
  }

  // Keeps the frame rate: effects get cheaper first, resolution last. The median ignores single long frames.
  _adapt(dt) {
    if (!this.autoscale || dt <= 0) return;
    const L = LEVELS[this.level], T = this._times; T.push(dt); if (T.length < 45) return;
    const ms = T.sort((a, b) => a - b)[22] * 1000; T.length = 0; let s = this.scale, lite = this.lite;
    if (ms > L.slow) { this._calm = 0; if (!lite) lite = 1; else { this._ceil = Math.min(this._ceil, s * .97); s = Math.max(L.floor, s * (ms > L.slow * 1.5 ? .78 : .9)); } }
    else if (ms < L.calm && ++this._calm > 4) { this._calm = 0; if (s < this._ceil) s = Math.min(this._ceil, s * 1.12); else if (this._ceil < 1) this._ceil = Math.min(1, this._ceil * 1.12); else if (++this._easy > 8) { this._easy = 0; lite = 0; } }
    if (Math.abs(s - this.scale) > .01 || lite !== this.lite) { this.scale = s; this.lite = lite; this._alloc(); }
  }

  // Ask the graphics card for every shader ahead of time, a few per step (yields 0..1). It works on them in the background; what this returns says how many are not ready yet.
  *compile() {
    const R = this.renderer, was = R.getRenderTarget(), set = new Set(), list = [], lit = o => { let l = false; o.traverse(q => { l ||= q.isLight; }); return l; }; if (!this.w) { R.getSize(this._size); this.setSize(this._size.x, this._size.y); }
    const split = o => { if (o.children.length && (o === this.scene || o.name === 'house' || lit(o))) o.children.forEach(split); else if (!o.isLight) list.push(o); }; split(this.scene);   // a group with a lamp in it would count that lamp twice
    R.setRenderTarget(this.main); let t = performance.now(); for (let i = 0; i < list.length; i++) { for (const m of R.compile(list[i], this.camera, this.scene)) set.add(m); if (performance.now() - t > 40) { yield i / list.length; t = performance.now(); } }
    R.setRenderTarget(this.rt.hdr); for (const m of Object.values(this.mats)) { if (m === this.mats.show) continue; this.tri.material = m; R.compile(this.quad, this.cam2); set.add(m); }
    R.setRenderTarget(null); this.tri.material = this.mats.show; R.compile(this.quad, this.cam2); set.add(this.mats.show); R.setRenderTarget(was);
    return () => { for (const m of set) { const g = R.properties.get(m).currentProgram; if (!g || g.isReady()) set.delete(m); } return set.size; };
  }

  render(dt, t) {
    const { renderer: R, camera: C, mats: M, rt } = this;
    if (!this.w) { R.getSize(this._size); this.setSize(this._size.x, this._size.y); }
    dt = Number.isFinite(dt) ? Math.max(0, dt) : 0; this._adapt(dt); dt = Math.min(dt, .1); t %= 4096; this.frame++;
    for (const k of FX) { const v = Number.isFinite(this.fx[k]) ? THREE.MathUtils.clamp(this.fx[k], 0, 1) : 0; this.now[k] += (v - this.now[k]) * (1 - Math.exp(-dt * RATE[k])); }
    const clear = R.autoClear; R.autoClear = true;
    this.gi?.update(dt);
    const L = LEVELS[this.level], pe = C.projectionMatrix.elements, jx = pe[8], jy = pe[9]; this.vp.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse);
    if (this.gi) this.gi.S.shadow.z = L.taa ? this.frame % 32 : 0;
    if (L.taa) { const n = this.frame % 8 + 1, hal = b => { let f = 1, r = 0, i = n; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r - .5; }; pe[8] += 2 * hal(2) / this.iw; pe[9] += 2 * hal(3) / this.ih; C.projectionMatrixInverse.copy(C.projectionMatrix).invert(); }
    R.setRenderTarget(this.main); R.render(this.scene, C);
    R.autoClear = false;

    this.common.tDepth.value = this.main.depthTexture; this.common.uNF.value.set(C.near, C.far);
    this.common.uProjInv.value.copy(C.projectionMatrixInverse); this.common.uCamW.value.copy(C.matrixWorld);
    const px = 1 / this.iw, py = 1 / this.ih, [col, ind, nor] = this.main.textures;
    for (const k of ['gtao', 'ssr']) { const u = M[k].uniforms; u.tN.value = nor; u.uPx.value.set(px, py); u.uFrame.value = L.taa ? this.frame % 32 : 0; u.uProjY.value = pe[5]; }
    this._lamp(C, M.gtao.uniforms); this._pass(M.gtao, rt.ao); M.ssr.uniforms.tC.value = col; M.ssr.uniforms.uProj.value.copy(C.projectionMatrix); const rf = L.ssr && !this.noRf && !this.lite; if (rf) this._pass(M.ssr, rt.rf);
    pe[8] = jx; pe[9] = jy; C.projectionMatrixInverse.copy(C.projectionMatrix).invert(); R.autoClear = false;
    this._volumes();
    const S = M.shaft.uniforms, hz = this.haze, hx = 1 / (this.iw * hz), hy = 1 / (this.ih * hz);
    S.uPx.value.set(hx, hy); S.uTime.value = t; S.uFrame.value = this.frame % 64; S.uProjY.value = C.projectionMatrix.elements[5];
    this._pass(M.shaft, rt.a);
    const cold = this.still || this.frame < 2; if (cold) { this.prevVP.copy(this.vp); this.still = false; }
    const Q = M.settle.uniforms; Q.tA.value = rt.a.texture; Q.tH.value = rt.h0.texture; Q.uPrevVP.value.copy(this.prevVP); Q.uPx.value.set(hx, hy); Q.uKeep.value = cold ? 0 : .88;
    this._pass(M.settle, rt.h1); [rt.h0, rt.h1] = [rt.h1, rt.h0];
    M.blur.uniforms.tA.value = rt.h0.texture; M.blur.uniforms.uDir.value.set(hx, 0); this._pass(M.blur, rt.b);
    M.blur.uniforms.tA.value = rt.b.texture; M.blur.uniforms.uDir.value.set(0, hy); this._pass(M.blur, rt.a);
    { const u = M.combine.uniforms; u.tI.value = ind; u.tN.value = nor; u.tO.value = rt.ao.texture; u.tR.value = rt.rf.texture; u.uPx.value.set(px, py); u.uAo.value = this.noAo ? 0 : 1; u.uRf.value = rf ? 1 : 0; }
    M.combine.uniforms.tC.value = col; M.combine.uniforms.tA.value = rt.a.texture; M.combine.uniforms.uHalf.value.set(hx, hy);
    this._pass(M.combine, rt.hdr);

    let clean = rt.aa;
    if (L.taa) { const u = M.taa.uniforms; u.tC.value = rt.hdr.texture; u.tH.value = rt.t0.texture; u.tN.value = nor; u.uPrevVP.value.copy(this.prevVP); u.uVP.value.copy(this.vp); u.uPx.value.set(px, py); u.uKeep.value = cold ? 0 : .9; this._pass(M.taa, rt.t1); [rt.t0, rt.t1] = [rt.t1, rt.t0]; clean = rt.t0; }
    else { M.edge.uniforms.tC.value = rt.hdr.texture; M.edge.uniforms.uPx.value.set(px, py); this._pass(M.edge, rt.aa); }

    M.motion.uniforms.tC.value = clean.texture; M.motion.uniforms.uPrevVP.value.copy(this.prevVP); M.motion.uniforms.uPx.value.set(px, py); M.motion.uniforms.uS.value = this.ih / 900; M.motion.uniforms.uFloor.value = this.gi?.player.pos.y ?? 0; { const own = this.gi?.player, h = own?.smear; if (h && this.wild && own.alive === false) { M.motion.uniforms.uHandL.value.set(0, 0); M.motion.uniforms.uHandR.value.set(0, 0); } /* what is this near now is not your hands */ else if (h) { M.motion.uniforms.uHandL.value.copy(h[0]).multiplyScalar(.031); M.motion.uniforms.uHandR.value.copy(h[1]).multiplyScalar(.031); } }
    M.motion.uniforms.uShutter.value = dt > 0 ? Math.min(1.6, .031 / Math.max(dt, .004)) : 0;     // about 1/32 s: at night the shutter stays open for the whole frame
    this._pass(M.motion, rt.mb); this.prevVP.copy(this.vp);

    let src = rt.mb;
    this.dn.forEach((d, i) => { M.down.uniforms.tC.value = src.texture; M.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); M.down.uniforms.uFirst.value = i ? 0 : 1; this._pass(M.down, d); src = d; });
    for (let i = 4; i >= 0; i--) { M.up.uniforms.tC.value = src.texture; M.up.uniforms.tB.value = this.dn[i].texture; M.up.uniforms.uPx.value.set(1 / src.width, 1 / src.height); this._pass(M.up, this.up[i]); src = this.up[i]; }

    M.meter.uniforms.tC.value = this.dn[2].texture; M.meter.uniforms.tP.value = rt.e0.texture; M.meter.uniforms.uDt.value = dt; M.meter.uniforms.uTime.value = t; M.meter.uniforms.uTop.value = this.top ?? 99; M.meter.uniforms.uDay.value = this.now?.dawn ?? 0; M.meter.uniforms.uProt.value = .15 + .6 * Math.min(1, this.gi?.player.power ?? 0);   /* the torch is held back from clipping, a window with a beam in it is let go */ M.meter.uniforms.uSnap.value = this.snap > 0 ? 1 : 0; this.snap--;
    { const to = this.night ? 1 : 0; this.dark = (this.dark || 0) + (to - (this.dark || 0)) * (1 - Math.exp(-dt * (to ? .9 : 5))); M.meter.uniforms.uNight.value = M.final.uniforms.uNight.value = this.dark; M.final.uniforms.uWild.value = this.wild ? 1 : 0; }   // no lamp of its own: the camera turns its gain right up, slowly
    this._pass(M.meter, rt.e1); [rt.e0, rt.e1] = [rt.e1, rt.e0];

    const F = M.final.uniforms, n = this.now;
    F.tC.value = rt.mb.texture; F.tB.value = this.up[0].texture; F.tL.value = this.dn[1].texture; F.tE.value = rt.e0.texture;
    F.uRes.value.set(this.vw, this.vh); F.uTime.value = t; F.uFrame.value = this.frame;
    F.fExp.value = n.exposure; F.fFade.value = n.fade; F.fWhite.value = n.white; F.fShake.value = n.shake; F.fBreath.value = n.breath; F.fDread.value = n.dread; F.fDawn.value = n.dawn;
    this._pass(M.final, rt.v0); this._ink(); this._rate(dt, t); this._damage(dt, t); this._codec(cold);
    R.autoClear = clear;
  }

  // the strongest lamp of the moment: torch in hand, else a beam at a window, else the moon
  _lamp(C, U) {
    U.uProj.value.copy(C.projectionMatrix); const g = this.gi, v = this._d, u = U.uLamp.value; u.w = 0; if (!g) return; const l = g.S.lens; let b = null; for (const q of g.beams.list) if (q.light.intensity > (b?.intensity ?? 1e-3)) b = q.light;
    if (l.w > .05) v.set(l.x, l.y, l.z); else if (b) v.setFromMatrixPosition(b.matrixWorld); else v.copy(g.world.moon.position); v.applyMatrix4(C.matrixWorldInverse); u.set(v.x, v.y, v.z, 1);
  }

  // REC lamp, clock and unit number. Redrawn and uploaded only when they change.
  text() {
    const c = document.createElement('canvas'); this.ink = { c, g: c.getContext('2d'), key: '', now: null }; const t = this.ink.t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.premultiplyAlpha = true; return t;
  }
  stamp(clock, unit, lamp, calm) { this.ink.now = [clock, unit, calm || lamp]; this.calm = calm; }
  _ink() {
    const I = this.ink, U = this.mats.clean.uniforms.uText.value, hud = document.getElementById('hud'); if (!I.now || !hud || hud.hidden || (hud.checkVisibility ? !hud.checkVisibility() : hud.style.display === 'none')) { U.set(0, 0, 0, 0); return; }
    const k = this.vh / 720, w = Math.ceil(300 * k), h = Math.ceil(52 * k), key = I.now.join('|') + w; if (key !== I.key) {
      I.key = key; if (I.c.width !== w || I.c.height !== h) { I.c.width = w; I.c.height = h; I.t.dispose(); } const g = I.g; g.clearRect(0, 0, w, h); g.font = `600 ${17 * k}px "SF Mono", Menlo, Consolas, monospace`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3 * k; g.strokeStyle = 'rgba(0,0,0,.75)'; g.fillStyle = '#e9ece6';
      [[I.now[0], 14], [I.now[1], 37]].forEach(([s, y]) => { g.strokeText(s, w - 4 * k, y * k); g.fillText(s, w - 4 * k, y * k); });
      const x = w - 4 * k - g.measureText(I.now[0]).width - 14 * k; g.beginPath(); g.arc(x, 14 * k, 5.5 * k, 0, 7); g.stroke(); g.fillStyle = I.now[2] ? '#ff3a2c' : '#4a1612'; g.fill(); I.t.needsUpdate = true;
    }
    U.set(1 - (w + 22 * k) / this.vw, 1 - (h + 18 * k) / this.vh, this.vw / w, this.vh / h);
  }

  // The encoder has only so many bits a second. A fast turn uses them up: coarser steps for a moment, then the detail comes back. Every few seconds a whole picture is sent afresh.
  _rate(dt, t) {
    const a = this.vp.elements, b = this._vpWas ||= new Float32Array(16); let d = 0; if (dt > .001) { for (const i of [2, 6, 10]) d += (a[i] - b[i]) ** 2; d = Math.sqrt(d) / dt; } for (const i of [2, 6, 10]) b[i] = a[i];
    const want = clamp01((d - .5) / 2.6), L = this.load || 0; this.load = want > L ? L + (want - L) * Math.min(1, dt * 14) : L + (want - L) * (1 - Math.exp(-dt * 4.5));
    if (!this.calm && t - (this._keyAt ?? t) > 4) { this._keyAt = t; if (this.key < 1) this.key = 1; } this._keyAt ??= t; if (this.calm || t < this._keyAt) this._keyAt = t;
    const k = 1 + 1.25 * this.load; this.mats.evY.uniforms.uQ.value = CODEC.y * k; this.mats.evK.uniforms.uQ.value = CODEC.c * (1 + .9 * this.load);
  }

  // A file that loses data as the unit is lit up or watched: patches stick, drag on the way they were moving, or fall to grey, until a full picture clears them. With less flashing: fewer, and they mend one by one.
  _damage(dt, t) {
    const n = this.now, calm = this.calm, bad = clamp01(Math.max(n.glitch + n.exposure ** 2 * .55, n.static)) * (calm ? .6 : 1), all = n.static > .85, H = this.mats.mode.uniforms.uHit.value, R = Math.random; H.set(0, 0, 0, 0);
    { const v = this._pv ||= new THREE.Vector4(), e = this.camera.matrixWorld.elements; v.set(e[12] - e[8] * 4, e[13] - e[9] * 4, e[14] - e[10] * 4, 1).applyMatrix4(this._vpOld ||= this.vp.clone()); const f = v => { v *= .5 * 1.17; return Number.isFinite(v) ? 2 * Math.round(THREE.MathUtils.clamp(v, -48, 48) / 2) : 0; };
      if (v.w > 0) this.pan.set(f(v.x / v.w * this.vw), f(v.y / v.w * this.vh)); else this.pan.set(0, 0); this._vpOld.copy(this.vp); }
    if (this.pan.length() > 3) { this.old.lerp(this.pan, .3).clampLength(0, 9); this._moved = t; }
    if (t < (this._hitAt || 0) - 5 || t < (this._healAt || 0) - 8) { this._hitAt = this._healAt = 0; }
    if (this.key > 0) this._hurt = 0; if (all && !this._all) this._hitAt = 0; this._all = all;
    if (calm) { if (this._hurt) H.w = Math.min(.5, dt * (bad > .05 ? 1.2 : 3)); }
    else if (this._hurt && t > this._healAt) { this.key = 1; this._keyAt = t; this._hurt = 0; this._hitAt = t + (all ? .05 : .12 + .4 * (1 - bad) * R()); }
    if (bad > .04 && t > (this._hitAt || 0) && this.key < 1) {
      if (t - (this._moved ?? -9) > 1) { const a = (R() < .5 ? 0 : Math.PI) + (R() - .5) * 1.4, l = 2 + 4 * R(); this.old.set(Math.cos(a) * l, Math.sin(a) * l); }
      H.set(all ? .8 : .25 + .24 * bad, R() * 900, (all ? .6 : .14 + .2 * bad) * (this.wild ? 0 : 1), H.w); if (!this._hurt) { this._hurt = 1; this._healAt = t + (.55 + .8 * R()) * (all ? 2 : 1); } this._hitAt = t + (calm ? .5 : .1) + .45 * (1.1 - bad) * (.4 + R());
    }
  }

  _codec(cold) {
    const { mats: M, rt } = this; if (cold) this.key = 2; [rt.v1, rt.v2] = [rt.v2, rt.v1]; [rt.mode, rt.mode0] = [rt.mode0, rt.mode];
    M.clean.uniforms.tC.value = rt.v0.texture; M.clean.uniforms.uPx.value.set(1 / this.vw, 1 / this.vh).multiplyScalar(Math.max(1, this.vh / 800)); this._pass(M.clean, rt.v1);
    { const u = M.mode.uniforms; u.tC.value = rt.v1.texture; u.tP.value = rt.y0.texture; u.tD.value = rt.mode0.texture; u.uSize.value.set(this.vw, this.vh); u.uKey.value = this.key > 0 ? 1 : 0; u.uFrame.value = this.frame % 4096; this._pass(M.mode, rt.mode); }
    for (const [K, l] of [['Y', 'y'], ['K', 'k']]) {
      const now = rt[l + '1'], was = rt[l + '0'], a = rt[l + 'a'], b = rt[l + 'b'];
      for (const [n, src, out] of [['eh', rt.v1, a], ['ev', a, b], ['dv', b, a], ['dh', a, now]]) { const m = M[n + K], u = m.uniforms; u.tC.value = src.texture; u.tP.value = was.texture; u.tS.value = rt.v2.texture; u.uSize.value.set(this.vw, this.vh); u.tM.value = rt.mode.texture; this._pass(m, out); }
      rt[l + '0'] = now; rt[l + '1'] = was;
    }
    this.key--; const u = M.show.uniforms; u.tY.value = rt.y0.texture; u.tK.value = rt.k0.texture; u.uSize.value.set(this.vw, this.vh); u.uPlane.value.set(this.pw, this.ph); { const k = (1 - .45 * (this.load || 0)) * (this.calm ? .6 : 1); u.uGrain.value.set(GRAIN.fine * k, GRAIN.colour * k, this.frame % 4096, GRAIN.blotch * k); } this._pass(M.show, null);
  }

  toggles() { return { nopre: [() => { for (const m of this.pre.meshes) m.layers.disableAll(); }, () => { for (const m of this.pre.meshes) m.layers.enable(0); }], noao: [() => { this.noAo = 1; }, () => { this.noAo = 0; }], norefl: [() => { this.noRf = 1; }, () => { this.noRf = 0; }] }; }   // for timing
  // Call after a teleport or hard cut: no blur streak, exposure settles at once.
  cut() { this.still = true; this.snap = 2; }

  dispose() {
    this.gi?.dispose(); for (const m of this.pre.mats) m.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
    for (const r of [this.main, ...Object.values(this.rt), ...this.dn, ...this.up]) r.dispose();
    this.main.depthTexture.dispose(); this.white.dispose(); this.tri.geometry.dispose();
  }
}
