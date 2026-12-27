// Real bounced light. The house is a grid of 20 cm cells; each cell knows which of its six faces is closed by a wall, floor,
// door, board or piece of furniture. Every frame the torch, beams, moon and lamps are read off their own shadow maps onto
// those faces, and rays walked through the grid gather what the faces give back. Light cannot cross a closed face, so
// nothing leaks between rooms. Every standard material reads the result through a patch on three's shader chunks.
// In a building larger than the grid (world.office) the grid goes along with the player, a whole number of cells at a time, and ceiling
// panels (world.panels()) shine straight into the cells: any number of them, shadows of walls and desks included, and no light in three.js for it.
import * as THREE from 'three';
import { ROOMS, CELLAR, STAIR, H, CELLAR_Y, roomAt } from './layout.js';

const O = [-0.6, -2.86, -0.6], S = [0.2, 0.26, 0.2], N = [71, 22, 56], COLS = 6, ROWS = 4;  // cell origin (where the grid stands still), size, count; slices tiled 6 x 4
const TH = N[2] * ROWS, AW = N[0] * COLS, AH = TH * 6, CELLS = N[0] * N[1] * N[2];
const LAMPS = 14, ROAM = [-0.26, 1.6];   // how many panels are read at once; height of a wandering grid's floor, and how far the player may leave its middle
const fl = v => v.map(x => x.toFixed(4)).join(',');

const GRID = /* glsl */`
const ivec3 GN = ivec3(${N.join(',')}); const vec3 GS = vec3(${fl(S)});   // GO, the origin, is a uniform
ivec2 giAt(ivec3 c, int f){ return ivec2(c.x+(c.y%${COLS})*${N[0]}, c.z+(c.y/${COLS})*${N[2]}+f*${TH}); }
`;

// ---------- the part every material runs ----------
let G = null; // textures outlive a retry: shared model materials hold on to them
function shared() {
  if (G) return G;
  const rt = f => new THREE.WebGLRenderTarget(AW, AH, { type: THREE.HalfFloatType, minFilter: f, magFilter: f, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
  const vis = new THREE.Data3DTexture(new Uint8Array(CELLS), N[0], N[1], N[2]); vis.format = THREE.RedFormat; vis.type = THREE.UnsignedByteType; vis.minFilter = vis.magFilter = THREE.NearestFilter; vis.unpackAlignment = 1; vis.needsUpdate = true;
  const alb = new THREE.DataTexture(new Uint8Array(AW * AH * 4), AW, AH); alb.minFilter = alb.magFilter = THREE.NearestFilter; alb.needsUpdate = true;
  G = { irr: rt(THREE.LinearFilter), lo: rt(THREE.NearestFilter), vis, alb, p: new THREE.Vector4(0, 3.3, 0, 0), shadow: new THREE.Vector4(8, 24, 0, 0), lens: new THREE.Vector4(), aim: new THREE.Vector4(), patch: new THREE.Vector4(), org: new THREE.Vector4(), in0: new THREE.Vector4(), in1: new THREE.Vector4(), lp: Array.from({ length: LAMPS }, () => new THREE.Vector4()), lb: Array.from({ length: LAMPS }, () => new THREE.Vector4()) };
  // values inside arrays are handed to every material by reference, so one write here reaches them all
  Object.assign(THREE.ShaderLib.physical.uniforms, { uGiI: { value: [G.irr.texture, G.lo.texture] }, uGiV: { value: [vis] }, uGiP: { value: [G.p, G.shadow, G.lens, G.aim, G.patch, G.org, G.in0, G.in1] }, uGiL: { value: G.lp }, uGiB: { value: G.lb } });
  patch(); return G;
}

function patch() {
  const C = THREE.ShaderChunk;
  C.lights_pars_begin = C.lights_pars_begin.replace('getDistanceAttenuation( lightDistance, spotLight', 'getDistanceAttenuation( lightDistance + .3, spotLight');   // a reflector's light seems to come from behind the lens, so it does not explode at arm's length
  C.lights_pars_begin += /* glsl */`
#if NUM_SPOT_LIGHT_MAPS > 0
vec4 giCookie(sampler2D m, vec2 u, float w){ float b = .03/max(w,.05), k = b/3.4864, l = log2(max(k*float(textureSize(m,0).x), 1.)); if(l < .6) return texture2D(m, u);
  l = max(l-1., 0.); vec4 s = textureLod(m, u, l)*.2; for(int i = 0; i < 8; i++){ float a = float(i)*2.3999632; s += textureLod(m, u+vec2(cos(a),sin(a))*k*sqrt((float(i)+.5)/8.)*1.5, l)*.1; }
  float t = length(u-.5)*3.4864, near = 1.-smoothstep(.12,.7,w); s.rgb = s.rgb*(1.-.8*near)+near*.34*pow(1.+t*t*7., -1.5)*vec3(1.,.985,.95); return s; }
#endif

#ifdef STANDARD
uniform sampler2D uGiI[2]; uniform highp sampler3D uGiV[1]; uniform vec4 uGiP[8], uGiL[${LAMPS}], uGiB[${LAMPS}];
#define GO uGiP[5].xyz
${GRID}
vec3 giTap(vec2 g, float y, int f){ int s = int(y); return textureLod(uGiI[0], (g+vec2(float((s%${COLS})*${N[0]}), float((s/${COLS})*${N[2]}+f*${TH})))/vec2(${AW}.,${AH}.), 0.).rgb; }
vec3 giCube(vec3 g, vec3 n){ // irradiance for a surface facing n
  float y = clamp(g.y-.5, 0., float(GN.y)-1.001), y0 = floor(y), fy = y-y0; vec3 w = n*n; int fx = n.x > 0. ? 1 : 0, fv = n.y > 0. ? 3 : 2, fz = n.z > 0. ? 5 : 4;
  return mix(giTap(g.xz,y0,fx), giTap(g.xz,y0+1.,fx), fy)*w.x+mix(giTap(g.xz,y0,fv), giTap(g.xz,y0+1.,fv), fy)*w.y+mix(giTap(g.xz,y0,fz), giTap(g.xz,y0+1.,fz), fy)*w.z;
}
vec3 giCell(vec3 p, vec3 n){ // blend with neighbours only where the face between is open
  vec3 g = clamp((p+n*.11-GO)/GS, vec3(.5), vec3(GN)-.5), b = floor(g), f = g-b-.5; int m = int(texelFetch(uGiV[0], ivec3(b), 0).r*255.+.5);
  if(m == 63){ g = clamp((p+n*.11+normalize(cameraPosition-p)*.2-GO)/GS, vec3(.5), vec3(GN)-.5); b = floor(g); f = g-b-.5; m = int(texelFetch(uGiV[0], ivec3(b), 0).r*255.+.5); }   // inside a wall end: step toward the camera, which is always in the open
  if(((m>>(f.x > 0. ? 1 : 0))&1) == 1) f.x = 0.; if(((m>>(f.y > 0. ? 3 : 2))&1) == 1) f.y = 0.; if(((m>>(f.z > 0. ? 5 : 4))&1) == 1) f.z = 0.;
  return b+.5+f;
}
vec2 giOct(vec3 n){ n /= abs(n.x)+abs(n.y)+abs(n.z); vec2 e = n.z >= 0. ? n.xy : (1.-abs(n.yx))*vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return e*.5+.5; }
float giInside(vec3 p){ vec3 a = p-uGiP[6].xyz, b = uGiP[7].xyz-p; return smoothstep(0., uGiP[6].w, min(min(min(a.x,a.y),a.z), min(min(b.x,b.y),b.z)))*uGiP[0].x; }
// ceiling panels seen from beyond the grid: each lights its own room, and nothing stands in the way
vec3 giPanels(vec3 p, vec3 n){ vec3 e = vec3(0.); for(int i = 0; i < int(uGiP[5].w); i++){ vec4 l = uGiL[i], b = uGiB[i]; if(p.x < b.x || p.x > b.y || p.z < b.z || p.z > b.w) continue; vec3 L = l.xyz-p; float d = dot(L,L), k = inversesqrt(d); e += l.w*(max(dot(n,L)*k, 0.)*max(L.y*k, 0.)/(d+.25)+.012); } return e*vec3(1.,.97,.9); }
#endif
`;
  // Soft shadows that sharpen toward contact. shadow.radius carries lamp size / (2 tan half-angle); shadow.intensity the near plane (1 = parallel light).
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace('float getShadow(', 'float getShadowPlain(') + /* glsl */`
#if defined(USE_SHADOWMAP) && defined(STANDARD)
vec2 giRel = vec2(0.);   // how far the relief of the surface shifts a shadow, in pixels
float getShadow(sampler2D m, vec2 size, float near, float bias, float R, vec4 c){
  int nb = int(uGiP[1].x), nf = int(uGiP[1].y); if(nb == 0) return getShadowPlain(m, size, 1., bias, 1., c); if(near == 1.){ nb = 5; nf = 10; }   // the moon, seen through mist: a wide pale lamp, so its patches lose their edges a metre or two in from the window
  float w = c.w; c.xyz /= w; if(c.x <= 0. || c.y <= 0. || c.x >= 1. || c.y >= 1. || c.z >= 1.) return 1.;
  bool par = near == 1.; float A = par ? 0. : c.z*w/(w-near);
  #ifdef THIN_CLOTH
    c.z -= A*near/(w*w)*.1;   // light comes through cloth: tested in front of it, so the sheet does not shade itself in scraps
  #endif
  float px = 1./size.x, search = par ? 15.*px : clamp(R*(w-near)/(near*w), 1.5*px, near > 1. ? .045 : .034);
  vec3 dx = dFdx(c.xyz), dy = dFdy(c.xyz); float det = dx.x*dy.y-dx.y*dy.x; vec2 g = abs(det) > 1e-14 ? vec2(dy.y*dx.z-dx.y*dy.z, dx.x*dy.z-dy.x*dx.z)/det : vec2(0.); // depth slope of the surface, so wide taps do not shade it with itself
  c.xyz += clamp(dx*giRel.x+dy*giRel.y, vec3(-.02), vec3(.02));
  float z = c.z+bias, gl = length(g), lim = par ? .25 : A*near/w*10.; if(gl > lim) g *= lim/gl; float M = par ? .0016 : A*near/(w*w)*.06;   // never forgive more than 6 cm: past that the light would come through the wall
  float a0 = 6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uGiP[1].z, vec2(.06711056,.00583715)))), sum = 0., cnt = 0.;
  for(int i = 0; i < nb; i++){ float r = sqrt((float(i)+.5)/float(nb))*search, a = a0+float(i)*2.3999632; vec2 o = vec2(cos(a),sin(a))*r; float d = unpackRGBAToDepth(textureLod(m, c.xy+o, 0.)); if(d < z+clamp(dot(g,o)-abs(gl*px)*.7, -M, M)){ sum += d; cnt++; } }
  if(cnt < .5) return 1.; if(cnt > float(nb)-.5) return 0.; float zb = sum/cnt, pen;
  if(par) pen = (c.z-zb)*R; else { float wb = A*near/max(A-zb, 1e-6); pen = R*max(w-wb,0.)/(max(wb,near)*w); }
  pen = clamp(pen, 1.7*px, search*1.15); sum = 0.;
  for(int i = 0; i < nf; i++){ float r = sqrt((float(i)+.5)/float(nf))*pen, a = a0+1.7+float(i)*2.3999632; vec2 o = vec2(cos(a),sin(a))*r; sum += step(z+clamp(dot(g,o)-abs(gl*px)*.7, -M, M), unpackRGBAToDepth(textureLod(m, c.xy+o, 0.))); }
  return sum/float(nf);
}
#elif defined(USE_SHADOWMAP)
float getShadow(sampler2D m, vec2 size, float near, float bias, float R, vec4 c){ return getShadowPlain(m, size, 1., bias, 1., c); }
#endif
`;
  // two more outputs for the image passes: indirect light, then normal, roughness and mirror strength
  C.logdepthbuf_pars_fragment += '\nlayout(location=1) out highp vec4 gInd; layout(location=2) out highp vec4 gNrm;\n';
  // Window panes: a faint mirror of the room, read from the lit faces of the grid, and of the torch itself.
  C.opaque_fragment = /* glsl */`
#if defined(STANDARD) && defined(AGE_GLASS)
  {
    vec3 gp = cameraPosition-vViewPosition*mat3(viewMatrix), gv = normalize(gp-cameraPosition), gi = fract(sin(floor(vMapUvA.x)*vec3(12.99,78.23,39.35)+1.7)*437.58)-.5,   /* every pane sits a little askew in its putty, so the mirror image breaks from one to the next */
      gn = normalize(inverseTransformDirection(normal, viewMatrix)+.05*gi+.007*vec3(sin(gp.y*23.+gp.x*7.), sin(gp.x*19.+gp.z*17.+gp.y*5.), sin(gp.y*21.+gp.z*9.))), gr = reflect(gv, gn), gs = vec3(0.);
    if(giInside(cameraPosition) > .5){
      float gw = uGiP[1].w, fr = mix(4.2, 3., gw)*(.043+.957*pow(1.-abs(dot(gv,gn)), 5.)), h = fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uGiP[1].z, vec2(.06711056,.00583715))));
      for(int k = 0; k < 3; k++){ vec3 j = fract(vec3(h)+float(k)*vec3(.7549,.5698,.3247)+vec3(0.,.37,.71))-.5, q = (gp+gr*.32-GO)/GS+j*.3, d = gr/GS; ivec3 c = ivec3(floor(q)), st = ivec3(sign(d)); vec3 inv = 1./max(abs(d), vec3(1e-5)), t = (step(vec3(0.), d)*(1.-2.*fract(q))+fract(q))*inv;
        for(int i = 0; i < 70; i++){ if(any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, GN)))break; int a = t.x < t.y ? (t.x < t.z ? 0 : 2) : (t.y < t.z ? 1 : 2), f = a*2+(st[a] > 0 ? 1 : 0);
          if(((int(texelFetch(uGiV[0], c, 0).r*255.+.5)>>f)&1) == 1){ vec3 e = texelFetch(uGiI[1], giAt(c,f), 0).rgb; gs += e/(1.+2.*dot(e,vec3(.3333)))/3.; break; } c[a] += st[a]; t[a] += inv[a]; } }
      { float q = dot(gs,vec3(.3333)); gs *= mix(1./max(1.-2.*q, .2), .085/(q+.003), gw); }   // brighter outside than in: the pane shows the outside, and the room is drowned out
        // bright hits weigh less, so one lucky ray leaves no dot
      vec3 L = uGiP[2].xyz-gp; float tl = max(dot(L,gr), 0.), dd = length(gr*tl-L), fc = max(dot(uGiP[3].xyz, -normalize(L)), 0.); gs += uGiP[2].w*fc*fc*(.3*exp(-dd*dd*90.)+.25*exp(-dd*dd*22.));
      outgoingLight += min(gs*fr, vec3(20.))/max(diffuseColor.a, .02);
    }
  }
#endif
`+C.opaque_fragment+/* glsl */`
gInd = vec4(0.); gNrm = vec4(0.);
#if defined(STANDARD) && defined(RE_IndirectSpecular)
  #ifdef OPAQUE
    vec3 giSp = reflectedLight.indirectSpecular;
    #ifdef USE_CLEARCOAT
      giSp += clearcoatSpecularIndirect*material.clearcoat;
    #endif
    gInd = vec4(reflectedLight.indirectDiffuse+giSp, dot(giSp, vec3(.2126,.7152,.0722)));
    #ifdef GI_MOVES
      const float giMv = .5;
    #else
      const float giMv = 0.;
    #endif
    gNrm = vec4(giOct(normal), clamp(material.roughness, 0., 1.)*.49+giMv, clamp(dot(giSp, vec3(1.))/(dot(radiance, vec3(1.))+1e-5), 0., 1.));
  #endif
#endif
`;
  // Close to a wall the beam has not left the reflector's mouth yet: the pattern melts into one wide soft pool, as broad as the lens at least.
  C.lights_fragment_begin = C.lights_fragment_begin.replace('texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy )', 'giCookie( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy, vSpotLightCoord[ i ].w )');
  // Surfaces turned away from the moon need no shadow from it (cloth lets light through, so it is always tested).
  C.lights_fragment_begin = C.lights_fragment_begin.replace('( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]', '( directLight.visible && receiveShadow && GI_FACES ) ? getShadow( directionalShadowMap[ i ]');
  if (!C.lights_fragment_begin.includes('GI_FACES')) console.warn('gi: moon shadow patch did not apply');
  C.lights_fragment_begin = /* glsl */`
#ifdef THIN_CLOTH
  #define GI_FACES true
#else
  #define GI_FACES (dot(geometryNormal, directLight.direction) > 0.)
#endif
#if defined(STANDARD) && defined(USE_SHADOWMAP)
  giRel = clamp((normal-nonPerturbedNormal).xy*.055/max(max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition))), 1e-4), vec2(-9.), vec2(9.));
#endif
`+C.lights_fragment_begin;
  C.lights_fragment_maps += /* glsl */`
#if defined(STANDARD) && defined(RE_IndirectDiffuse)
  {
    vec3 giP = cameraPosition-vViewPosition*mat3(viewMatrix); float giK = giInside(giP);
    if(uGiP[5].w > 0. && giK < 1.) irradiance += (1.-giK)*giPanels(giP, inverseTransformDirection(geometryNormal, viewMatrix));
    if(giK > 0.){
      vec3 giN = inverseTransformDirection(geometryNormal, viewMatrix), giF = inverseTransformDirection(nonPerturbedNormal, viewMatrix), giJ = (fract(vec3(fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*uGiP[1].z, vec2(.06711056,.00583715)))))+vec3(0.,.37,.71))-.5)*GS*.8*step(.5, uGiP[1].z), giG = giCell(giP+giJ-giF*dot(giJ,giF), giF);   // looked up a little to the side, a new way each frame, so the grid leaves no steps
      vec3 giE = giCube(giG, giN)*uGiP[0].y+uGiP[0].z*vec3(1.1,1.,.84), giR = giCube(giG, inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix))*uGiP[0].y+uGiP[0].z*vec3(1.1,1.,.84);
      #ifdef THIN_CLOTH
        { vec3 giB = giCube(giCell(giP+giJ-giF*dot(giJ,giF), -giF), -giN)*uGiP[0].y+uGiP[0].z*vec3(1.1,1.,.84); giE = mix(giE, max(giE, giB), .8); }   // light soaks through cloth, so a fold on the far side of a cell wall is not left black
      #endif
      { float own = 1.-smoothstep(.45,.75,vViewPosition.z); giE *= mix(1., mix(.4, 1., smoothstep(.75,-.35,normal.z)), own); giR *= mix(1., .5, own);
        if(own > 0. && uGiP[4].w > 0.){ vec3 L = uGiP[4].xyz-giP; float d2 = dot(L,L); giE += own*uGiP[4].w*max(dot(giN,L)/sqrt(d2)*.75+.25, 0.)/(d2+.12)*vec3(.94,.97,1.)*.8; } }   // the lit patch in front of the wearer shines back on the hands
      irradiance = mix(irradiance, giE, giK); iblIrradiance *= 1.-giK;
      #ifdef RE_IndirectSpecular
        radiance = mix(radiance, giR*RECIPROCAL_PI, giK);
        #ifdef USE_CLEARCOAT
          clearcoatRadiance = mix(clearcoatRadiance, giR*RECIPROCAL_PI, giK);
        #endif
      #endif
    }
  }
#endif
`;
}

// hand-written shaders must fill the same outputs
export function outputs(scene) {
  scene.traverse(o => { if (o.isSkinnedMesh) o.parent.traverse(q => { if (q.isMesh) for (const m of [q.material].flat()) if (m.defines && m.isMeshStandardMaterial) m.defines.GI_MOVES = ''; }); }); // creatures: the frame history must not be trusted there
  scene.traverse(o => { for (const m of [o.material].flat()) if (m && ['curtain', 'shower'].includes(m.name) && !m.defines?.THIN_CLOTH) { m.defines = { ...m.defines, THIN_CLOTH: 1 }; m.needsUpdate = true; } });
  scene.traverse(o => { for (const m of [o.material].flat()) if (m?.isShaderMaterial && !m.userData.outs) { m.userData.outs = true; const f = m.fragmentShader, i = f.lastIndexOf('}'); m.fragmentShader = 'layout(location=1) out highp vec4 gInd; layout(location=2) out highp vec4 gNrm;\n' + f.slice(0, i) + ' gInd = vec4(0.); gNrm = vec4(0.); }'; m.needsUpdate = true; } });
}

// ---------- the solver ----------
// the grid has moved by uD cells: what was known moves with it, and new cells start dark
const VERT = 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }';
const HEAD = /* glsl */`
precision highp float; precision highp int; precision highp sampler3D;
layout(location=0) out highp vec4 o;
uniform sampler3D tVis; uniform vec3 uGO;
#define GO uGO
${GRID}
int mask(ivec3 c){ return int(texelFetch(tVis, c, 0).r*255.+.5); }
bool cellOf(ivec2 q, out ivec3 c, out int f){ f = q.y/${TH}; q.y -= f*${TH}; ivec2 t = q/ivec2(${N[0]},${N[2]}); c = ivec3(q.x-t.x*${N[0]}, t.x+t.y*${COLS}, q.y-t.y*${N[2]}); return c.y < GN.y; }
const vec3 AX[6] = vec3[6](vec3(-1,0,0),vec3(1,0,0),vec3(0,-1,0),vec3(0,1,0),vec3(0,0,-1),vec3(0,0,1));
// walk cell to cell from p (cell units) along d; true when a closed face stops it
bool walk(vec3 p, vec3 d, float far, out ivec3 c, out int f){
  c = ivec3(floor(p)); vec3 iv = 1./max(abs(d), vec3(1e-5)), s = vec3(d.x >= 0. ? 1. : -1., d.y >= 0. ? 1. : -1., d.z >= 0. ? 1. : -1.), t = (max(s,0.)-fract(p))*s*iv; ivec3 si = ivec3(s); f = 0;
  for(int i = 0; i < 96; i++){
    int a = t.x < t.y ? (t.x < t.z ? 0 : 2) : (t.y < t.z ? 1 : 2); if(t[a] > far) return false;
    f = a*2+(si[a] > 0 ? 1 : 0); if(((mask(c)>>f)&1) == 1) return true;
    c[a] += si[a]; t[a] += iv[a]; if(c[a] < 0 || c[a] >= GN[a]) return false;
  }
  return false;
}
`;

// what each closed face sends back into its cell: albedo x (direct light through the real shadow maps + what it already receives)
const INJECT = HEAD + /* glsl */`
#include <packing>
uniform sampler2D tAlb, tIrr, tS0, tS1, tS2, tMoon, tCookie; uniform mat4 uSM[4]; uniform vec3 uLP[3], uLD[3], uLC[3], uMoonD, uMoonC, uPP[3], uPC[3]; uniform vec4 uLA[3], uPA[3];
float sh(sampler2D m, vec3 q, float bias){
  ivec2 s = textureSize(m,0), hi = s-1; vec2 u = q.xy*vec2(s)-.5, f = fract(u); ivec2 i = ivec2(floor(u)); float z = q.z-bias;
  #define D(a,b) unpackRGBAToDepth(texelFetch(m, clamp(i+ivec2(a,b), ivec2(0), hi), 0))
  vec4 d = step(vec4(z), vec4(D(0,0), D(1,0), D(0,1), D(1,1))); return mix(mix(d.x,d.y,f.x), mix(d.z,d.w,f.x), f.y);
}
vec3 spot(sampler2D m, int i, vec3 p, vec3 n, float bias){
  if(uLC[i].r+uLC[i].b < 1e-4) return vec3(0.);
  vec3 L = uLP[i]-p; float l = length(L); L /= l; float k = smoothstep(uLA[i].x, uLA[i].y, dot(-L,uLD[i]))*dot(n,L); if(k <= 0.) return vec3(0.);
  if(uLA[i].z > 0.) k *= 1./max(pow(l+.3,uLA[i].z), .01); if(uLA[i].w > 0.) k *= pow(clamp(1.-pow(l/uLA[i].w,4.),0.,1.),2.);
  vec4 q = uSM[i]*vec4(p+n*.012+L*min(.25,l*.3),1.); q.xyz /= q.w;   /* curtains and pictures are not in the grid: what lands on them just in front of a wall is thrown back by the wall */ if(any(lessThan(q.xy,vec2(0.))) || any(greaterThan(q.xy,vec2(1.)))) return vec3(0.);
  return uLC[i]*k*sh(m,q.xyz,bias)*(i == 2 ? vec3(dot(textureLod(tCookie,q.xy,0.).rgb, vec3(.3,.5,.2)))*vec3(1.,1.,1.02)*4.2 : vec3(2.6));   /* brightness of the pool only: the coloured fringe of the lens, thrown from wall to wall, would turn a white room yellow */   // a lit patch is a lamp of its own: it has to show on what stands beside it
}
void main(){
  ivec2 q = ivec2(gl_FragCoord.xy); ivec3 c; int f; o = vec4(0.); if(!cellOf(q,c,f)) return;
  vec4 a = texelFetch(tAlb, q, 0); if(a.a == 0.) return;
  int ax = f/2; vec3 n = -AX[f], lo = GO+vec3(c)*GS, mid = lo+GS*.5; mid[ax] = (f&1) == 1 ? lo[ax]+GS[ax] : lo[ax]; mid += n*((a.a*255.-128.)/500.+.006);
  vec3 u = AX[((ax+1)%3)*2+1]*GS*.27, v = AX[((ax+2)%3)*2+1]*GS*.27, E = vec3(0.);
  for(int k = 0; k < 4; k++){
    vec3 p = mid+u*((k&1) == 0 ? -1. : 1.)+v*(k < 2 ? -1. : 1.);
    E += spot(tS0,0,p,n,.0004)+spot(tS1,1,p,n,.0004)+spot(tS2,2,p,n,.002);
    float nl = dot(n,uMoonD); if(nl > 0. && uMoonC.b > 1e-4){ vec4 m = uSM[3]*vec4(p+n*.03,1.); if(all(greaterThan(m.xy,vec2(0.))) && all(lessThan(m.xy,vec2(1.)))) E += uMoonC*nl*sh(tMoon,m.xyz,.0012); }
  }
  E *= .25;
  for(int i = 0; i < 3; i++) if(uPC[i].r > 1e-4){ vec3 L = uPP[i]-mid; float l = length(L), nl = dot(n,L)/l; ivec3 cc; int ff;
    if(nl > 0. && !walk((mid+n*.02-GO)/GS, L/GS, 1., cc, ff)) E += uPC[i]*nl*pow(clamp(1.-pow(l/uPA[i].x,4.),0.,1.),2.)/max(pow(l,uPA[i].y),.01); }
  E += texelFetch(tIrr, giAt(c,f^1), 0).rgb*.8;   // second and later bounces die sooner than the first, so light stays near where it lands
  o = vec4(min(a.rgb*E*.31831, vec3(200.)), 1.);
}`;

const GATHER = HEAD + /* glsl */`
uniform sampler2D tLo; uniform vec3 uSky, uGround, uGlowC[2], uGlowD[2]; uniform float uMix; uniform int uTurn, uLN; uniform vec4 uLamp[${LAMPS}], uBld;   // uBld: x0, z0, x1, z1 of a building that goes on beyond the grid
void main(){
  ivec2 q = ivec2(gl_FragCoord.xy); ivec3 c; int f; o = vec4(0.,0.,0.,1.); if(!cellOf(q,c,f)) return;
  int m = mask(c); if(m == 63) return;
  vec3 n = AX[f], u = AX[(f/2*2+2)%6], v = cross(n,u), sum = vec3(0.);
  vec3 j = fract(vec3(.5)+float(uTurn)*vec3(.7548777,.5698403,.3247180))*.6-.3, p = vec3(c)+.5+j;
  for(int i = 0; i < RAYS; i++){
    float r = (float(i)+fract(float(uTurn)*.6180340+.31))/float(RAYS), a = 6.2831853*(float(i)*.6180340+float(uTurn)*.7548777), s = sqrt(r); // cosine weighted
    vec3 d = normalize(n*sqrt(max(1.-r,.0004))+u*cos(a)*s+v*sin(a)*s); ivec3 h; int hf;
    if(walk(p, d/GS, 1e6, h, hf)) sum += texelFetch(tLo, giAt(h,hf), 0).rgb;
    else if(uBld.z > uBld.x && all(greaterThan(GO.xz+vec2(h.xz)*GS.xz, uBld.xy)) && all(lessThan(GO.xz+vec2(h.xz)*GS.xz, uBld.zw))) sum += uGround*.4;
    else sum += d.y < 0. ? uGround : uSky*(.55+.45*d.y)+uGlowC[0]*pow(max(dot(d,uGlowD[0]),0.),3.)+uGlowC[1]*pow(max(dot(d,uGlowD[1]),0.),3.);
  }
  sum *= 3.14159265/float(RAYS);
  for(int i = 0; i < uLN; i++){ vec3 L = uLamp[i].xyz-(GO+p*GS); float d2 = dot(L,L); if(d2 > 90.) continue; float k = inversesqrt(d2), w = max(dot(n,L)*k, 0.)*max(L.y*k, 0.); ivec3 h; int hf; if(w > .001 && !walk(p, L/GS, 1., h, hf)) sum += uLamp[i].w*w/(d2+.25)*vec3(1.,.97,.9); }
  o = vec4(min(sum, vec3(200.)), uMix);
}`;

const SCROLL = HEAD + /* glsl */`
uniform sampler2D tA; uniform vec3 uD;
void main(){ ivec2 q = ivec2(gl_FragCoord.xy); ivec3 c; int f; o = vec4(0.); if(!cellOf(q,c,f)) return; c += ivec3(uD); if(any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, GN))) return; o = texelFetch(tA, giAt(c,f), 0); }`;

const LEVEL = { high: { rays: 8, axes: 3, tap: [8, 24] }, medium: { rays: 6, axes: 2, tap: [5, 14] }, low: { rays: 5, axes: 1, tap: [0, 6] } };
const _v = new THREE.Vector3(), _q = new THREE.Vector3();
const PLAIN = [.2, .16, .12], PANEL = 7;   // what one ceiling panel gives at full

// Mean colour of a material's picture. Slow, so the loading screen asks for them a few at a time (means) and they are remembered.
// Kept per material, not per picture: a browser may shrink the same picture a little differently the second time.
const seen = new WeakMap(); let cx = null;
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
function meanOf(m) {
  const im = m.map.image; let s = seen.get(m); if (s) return s;
  if (!cx) { const cv = document.createElement('canvas'); cv.width = cv.height = 4; cx = cv.getContext('2d', { willReadFrequently: true }); }
  cx.drawImage(im, 0, 0, 4, 4); const d = cx.getImageData(0, 0, 4, 4).data; s = [0, 0, 0]; for (let i = 0; i < 64; i += 4) for (let k = 0; k < 3; k++) s[k] += lin(d[i + k]) / 16;
  if (!im.getContext) seen.set(m, s); return s;   // a canvas may be painted again
}
function coloured(world) {
  const out = []; for (const [k, m] of Object.entries(world.M)) if (m?.isMaterial) out.push([k, m]);
  for (const [k, o] of Object.entries(world.assets?.models || {})) { let m = null; o.traverse(x => { if (x.isMesh && !m) m = Array.isArray(x.material) ? x.material[0] : x.material; }); if (m) out.push(['#' + k, m]); }
  return out;
}
export function* means(world) { const l = coloured(world); let t = performance.now(); for (let i = 0; i < l.length; i++) { const m = l[i][1]; if (m.map?.image) try { meanOf(m); } catch { /* avg() copes */ } if (performance.now() - t > 40) { yield i / l.length; t = performance.now(); } } }

export class GI {
  constructor(renderer, world, beams, player, scene) {
    Object.assign(this, { renderer, world, beams, player, S: shared(), turn: 0, axis: 0, key: '', wait: 0, last: [0, 0, 0], dirWas: new THREE.Vector3(), fresh: 24, boost: 0 });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.tri); this.sc.matrixWorldAutoUpdate = false; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    const u = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }])), n = (k, f) => Array.from({ length: k }, f), v3 = () => new THREE.Vector3(), v4 = () => new THREE.Vector4(), W = this.white;
    const mat = (f, uni, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: f, uniforms: u({ tVis: this.S.vis, ...uni }), depthTest: false, depthWrite: false, ...o });
    this.inj = mat(INJECT, { uGO: v3(), tAlb: this.S.alb, tIrr: this.S.irr.texture, tS0: W, tS1: W, tS2: W, tMoon: W, tCookie: W, uSM: n(4, () => new THREE.Matrix4()), uLP: n(3, v3), uLD: n(3, v3), uLC: n(3, v3), uLA: n(3, v4), uMoonD: v3(), uMoonC: v3(), uPP: n(3, v3), uPC: n(3, v3), uPA: n(3, v4) });
    this.gat = mat(GATHER, { tLo: this.S.lo.texture, uGO: v3(), uLN: 0, uLamp: n(LAMPS, v4), uBld: new THREE.Vector4(0, 0, -1, -1), uSky: v3(), uGround: v3(), uGlowC: n(2, v3), uGlowD: n(2, v3), uMix: 1, uTurn: 0 }, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.slide = mat(SCROLL, { tA: W, uD: v3() }); this.o = [...O]; if (world.office) { this.cloth = new Set(); this.o[1] = ROAM[0]; this.follow(player.pos, true); } this.frame();
    this.quality('high'); this.colours(); outputs(scene);
  }
  quality(q) { const L = this.L = LEVEL[q] || LEVEL.high; if (this.gat.defines?.RAYS !== L.rays) { this.gat.defines = { RAYS: L.rays }; this.gat.needsUpdate = true; } this.S.shadow.set(L.tap[0], L.tap[1], 0, 0); this.fresh = 24; }

  // ---------- a grid that wanders ----------
  // tell every shader where the grid is and where its light may be trusted
  frame() {
    const o = this.o, S3 = this.S; S3.org.set(o[0], o[1], o[2], 0); for (const m of [this.inj, this.gat, this.slide]) m.uniforms.uGO?.value.set(...o);
    if (this.world.office) { const b = this.world.plan.SIZE; S3.in0.set(o[0] + .3, -.02, o[2] + .3, 1.2); S3.in1.set(o[0] + N[0] * S[0] - .3, 5, o[2] + N[2] * S[2] - .3, 0); S3.in0.y = -1.3; this.gat.uniforms.uBld.value.set(b.x0, b.z0, b.x1, b.z1); }
    else { S3.in0.set(-.02, -2.8, -.02, .1); S3.in1.set(13.02, 2.66, 10.02, 0); }
  }
  follow(p, now = false) {
    const o = this.o, b = this.world.plan.SIZE, to = [0, 2].map(a => { const half = N[a] * S[a] / 2, at = a ? p.z : p.x, lo = (a ? b.z0 : b.x0) - .6, hi = (a ? b.z1 : b.x1) + .6 - half * 2; let w = Math.abs(at - half - o[a]) > ROAM[1] || now ? at - half : o[a]; w = Math.max(lo, Math.min(Math.max(lo, hi), w)); return lo + Math.round((w - lo) / S[a]) * S[a]; });
    const dx = Math.round((to[0] - o[0]) / S[0]), dz = Math.round((to[1] - o[2]) / S[2]); if (!dx && !dz) return; o[0] = to[0]; o[2] = to[1]; if (now) return void (this.key = '');
    const { irr } = this.S, R = this.renderer, was = R.autoClear, go = (m, t) => { this.tri.material = m; R.setRenderTarget(t); R.render(this.sc, this.cam); }, u = this.slide.uniforms; this.spare ||= irr.clone(); R.autoClear = false;
    for (const t of [irr, this.spare]) { t.viewport.set(0, 0, AW, AH); t.scissorTest = false; } this.frame(); u.tA.value = irr.texture; u.uD.value.set(dx, 0, dz); go(this.slide, this.spare); u.tA.value = this.spare.texture; u.uD.value.set(0, 0, 0); go(this.slide, irr); R.autoClear = was;
    this.voxels(); this.fresh = Math.max(this.fresh, 4);
  }
  // the panels that shine, for the cells (nearest first) and for everything beyond them
  lamps(e) { const L = this.world.panels?.(e), Q = this.gat.uniforms, S3 = this.S; if (!L) { Q.uLN.value = 0; S3.org.w = 0; return 0; } const n = Math.min(LAMPS, L.length); let sum = 0; for (let i = 0; i < n; i++) { const l = L[i], b = l.room, w = l.k * l.power * PANEL; Q.uLamp.value[i].set(l.x, l.y - .04, l.z, w); S3.lp[i].set(l.x, l.y, l.z, w); S3.lb[i].set(b.x0 - .06, b.x1 + .06, b.z0 - .06, b.z1 + .06); if (l.d < 40) sum += w; } Q.uLN.value = n; S3.org.w = n; return sum; }

  // average colour of a material, from its own texture
  colours() {
    const avg = m => {
      const c = m.color ? [m.color.r, m.color.g, m.color.b] : [.3, .3, .3], im = m.map?.image; if (!im) return c;
      try { const s = meanOf(m); return c.map((v, k) => v * s[k]); } catch { return c.map(v => v * .3); }
    };
    this.col = {}; for (const [k, m] of coloured(this.world)) this.col[k] = avg(m);
    this.col.cloth = [.5, .48, .42];
    for (const c of Object.values(this.col)) for (let i = 0; i < 3; i++) c[i] = Math.min(.78, 1.1 * Math.max(.02, c[i]) ** .75); // paint under the grime is lighter than the grime
    for (const [k, c] of Object.entries(this.col)) { const y = c[0] * .3 + c[1] * .59 + c[2] * .11, m = k[0] === '#' ? .6 : .2; for (let i = 0; i < 3; i++) c[i] += (y - c[i]) * m; }   // a thing fills its whole box in the grid, so its full colour would tint the room far too much
  }

  boxes() {
    const T = STAIR, C = CELLAR, out = [], add = (x0, x1, y0, y1, z0, z1) => out.push({ x0, x1, y0, y1, z0, z1, tag: 'shell' });
    if (this.world.shell) for (const b of this.world.shell) add(...b); else {   // another building stands here (woods/)
    add(-9, 7.06, -.25, 0, -9, 19); add(8.24, 22, -.25, 0, -9, 19); add(7, 8.3, -.25, 0, -9, .12); add(7, 8.3, -.25, 0, T.zTop, 19); add(-.1, 13.1, H, H + .4, -.1, 10.1);
    add(-9, 22, -9, CELLAR_Y, -9, 19); add(-9, C.x0, -9, -.25, -9, 19); add(C.x1, 22, -9, -.25, -9, 19); add(-9, 22, -9, -.25, -9, C.z0); add(-9, 22, -9, -.25, C.z1, 19); }
    for (const c of this.world.colliders) if (c.on && c.light) out.push(c);
      else if (c.on && c.solid && this.col['#' + c.tag] && (c.x1 - c.x0) * (c.z1 - c.z0) > .45) out.push({ ...c, y0: c.y1 - .08 });  // table tops throw light back too
    return out;
  }

  // Curtains hang free of the walls and are too fine for the grid. The cells they pass through are kept apart, only to find where the torch lands on cloth.
  drapes() {
    const cells = new Set(), p = [0, 1, 2].map(() => new THREE.Vector3()), q = new THREE.Vector3();
    this.world.scene.traverse(o => {
      if (!o.isMesh || !['curtain', 'shower'].includes(o.material?.name)) return; o.updateWorldMatrix(true, false); const P = o.geometry.attributes.position, I = o.geometry.index;
      for (let t = 0, T = I ? I.count : P.count; t < T; t += 3) {
        for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(P, I ? I.getX(t + k) : t + k).applyMatrix4(o.matrixWorld);
        const L = Math.ceil(Math.max(p[0].distanceTo(p[1]), p[1].distanceTo(p[2]), p[2].distanceTo(p[0])) / .1);
        for (let i = 0; i <= L; i++) for (let j = 0; j <= L - i; j++) { q.copy(p[0]).multiplyScalar(1 - (i + j) / L).addScaledVector(p[1], i / L).addScaledVector(p[2], j / L); cells.add(this.cell(q)); }
      }
    });
    return cells;
  }
  cell(p) { return Math.floor((p.x - this.o[0]) / S[0]) + (Math.floor((p.y - this.o[1]) / S[1]) + Math.floor((p.z - this.o[2]) / S[2]) * N[1]) * N[0]; }

  // A torch on hanging cloth: the bright spot is a soft lamp of its own. Cloth close to a wall is left out, the wall behind already gives that light back.
  spotOnCloth(from, dir, k, out) {
    const C = this.cloth ||= this.drapes(); let on = 0; if (k > .01 && this.solid) for (let i = 0; i < 5; i++) {       // the middle of the pool and four points round it
      _v.copy(dir); if (i) { _v.x += (i & 1 ? .16 : -.16); _v.y += (i & 2 ? .16 : -.16); _v.z += (i & 1 ? -.16 : .16) * Math.sign(dir.x * dir.z || 1); _v.normalize(); }
      let hit = 0; for (let t = .3; t < 6; t += .1) { _q.copy(from).addScaledVector(_v, t); const c = this.cell(_q); if (this.solid[c] & 2) { if (hit && t - hit < .4) hit = 0; break; } if (hit) { if (t - hit > .4) break; } else if (C.has(c)) hit = t; }
      if (hit) { on += .2; if (!i || !this._d) this._d = hit; }
    }
    this._on = (this._on || 0) + (on - (this._on || 0)) * .2; const d = this._d || 1; out.copy(from).addScaledVector(dir, Math.max(.25, d - .3)); return this._on * k * 3.2 * d ** .3;
  }

  // closed faces and their colours, rebuilt when a door or a plank moves
  voxels() {
    const vis = this.S.vis.image.data, alb = this.S.alb.image.data, sub = this.sub ||= new Uint8Array(CELLS * 3), who = this.who ||= new Int16Array(CELLS * 6), off = this.off ||= new Float32Array(CELLS * 6), solid = this.solid ||= new Uint8Array(CELLS);
    sub.fill(0); who.fill(-1); vis.fill(0); alb.fill(0); solid.fill(0); const B = this.boxes(), st = [1, N[0], N[0] * N[1]], lo = [0, 0, 0], hi = [0, 0, 0], at = (a, i) => this.o[a] + (i + .5) * S[a];
    B.forEach((c, id) => {
      const mn = [c.x0, c.y0, c.z0], mx = [c.x1, c.y1, c.z1], keep = c.tag === 'wall' || c.tag === 'shell' || c.tag === 'door' || !c.tag;
      for (let a = 0; a < 3; a++) { lo[a] = Math.max(0, Math.ceil((mn[a] - this.o[a]) / S[a] - .5)); hi[a] = Math.min(N[a] - 1, Math.floor((mx[a] - this.o[a]) / S[a] - .5)); }
      for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) solid[x + y * st[1] + z * st[2]] |= keep ? 2 : 1;
      for (let a = 0; a < 3; a++) {
        const b = (a + 1) % 3, d = (a + 2) % 3, cell = (k, v) => Math.floor((v - this.o[k]) / S[k]);
        // neighbouring centres i, i+1 with something of the box in between
        const i0 = Math.max(0, Math.floor((mn[a] - this.o[a]) / S[a] - .5)), i1 = Math.min(N[a] - 2, Math.ceil((mx[a] - this.o[a]) / S[a] - .5) - 1); if (i1 < i0) continue;
        const b0 = Math.max(0, cell(b, mn[b])), b1 = Math.min(N[b] - 1, cell(b, mx[b])), d0 = Math.max(0, cell(d, mn[d])), d1 = Math.min(N[d] - 1, cell(d, mx[d]));
        for (let q = d0; q <= d1; q++) for (let p = b0; p <= b1; p++) {
          let bits = 0; for (let k = 0; k < 4; k++) { const u = at(b, p) + (k & 1 ? .25 : -.25) * S[b], v = at(d, q) + (k & 2 ? .25 : -.25) * S[d]; if (u >= mn[b] && u <= mx[b] && v >= mn[d] && v <= mx[d]) bits |= 1 << k; }
          if (!bits) continue;
          for (let i = i0; i <= i1; i++) {
            const e = i * st[a] + p * st[b] + q * st[d], f = e + st[a], ca = at(a, i), cb = ca + S[a], inA = ca >= mn[a] && ca <= mx[a], inB = cb >= mn[a] && cb <= mx[a]; if (inA && inB) continue;   // it runs through both cells and closes nothing between them
            sub[e * 3 + a] |= bits; const plane = this.o[a] + (i + 1) * S[a];
            if (!inA) { const w = e * 6 + a * 2 + 1, v = plane - mn[a]; if (who[w] < 0 || v > off[w]) { who[w] = id; off[w] = v; } }
            if (!inB) { const w = f * 6 + a * 2, v = mx[a] - plane; if (who[w] < 0 || v > off[w]) { who[w] = id; off[w] = v; } }
          }
        }
      }
    });
    const pop = v => (v & 1) + (v >> 1 & 1) + (v >> 2 & 1) + (v >> 3 & 1), col = this.col, colour = (c, x, y, z, f) => {
      // colour comes from the collider's own material name (c.m), else its model, else the room's finishes in layout.js
      const t = c.tag, of = (...n) => { for (const k of n) if (col[k]) return col[k]; return PLAIN; }; if (c.m && col[c.m]) return col[c.m]; if (t === 'door') return c.y0 > .4 ? of('whiteOut', 'peel', 'wood') : of('peel', 'wood');   // window sashes are white, doors are not
      if (t === 'oven') return of('lime', 'plaster'); if (t === 'WoodenTable_01') return col.cloth; if (t && col['#' + t]) return col['#' + t];
      if (t !== 'wall' && t !== 'shell') return t === 'closet' ? of('plaster', 'wood') : !t && y > 0 && roomAt(x, z)?.id === 'bath' ? [.42, .42, .4] : of('wood');   // tub, basin, bowl and shower curtain are white, not wood
      if (this.world.shell) { const r = this.world.roomAt(x, z, y); return !r ? of('log') : f === 2 ? of(r.floor, 'concrete', 'wood') : f === 3 ? of(r.ceil, 'concrete', 'wood') : of(r.wall, 'concrete', 'log'); }
      if (y < -.1) return f === 2 ? of(CELLAR.floor, 'earth', 'concrete') : f === 3 ? of(CELLAR.ceil, 'ceilPlank') : of(CELLAR.wall, 'stone', 'brick');
      const r = roomAt(x, z) || ROOMS[4]; return f === 2 ? of(r.floor, 'planks', 'wood') : f === 3 ? of(r.ceil, 'ceilWood', 'ceil') : y < .95 && r.low ? of(r.low, r.wall, 'wood') : of(r.wall, 'log', 'wood');
    };
    for (let z = 0; z < N[2]; z++) for (let y = 0; y < N[1]; y++) for (let x = 0; x < N[0]; x++) {
      const i = x + y * st[1] + z * st[2]; if (solid[i] & 2) { vis[i] = 63; continue; }       // inside a wall
      const inside = solid[i] & 1, xyz = [x, y, z]; let m = 0;
      for (let f = 0; f < 6; f++) {
        const a = f >> 1, e = f & 1 ? i : i - st[a]; if (f & 1 ? xyz[a] === N[a] - 1 : xyz[a] === 0) continue; if (pop(sub[e * 3 + a]) < 3) continue;   /* a box that only grazes the face must not shut it */
        const id = who[i * 6 + f]; if (id < 0) { if (!inside) m |= 1 << f; continue; }
        m |= 1 << f; const c = colour(B[id], at(0, x), at(1, y), at(2, z), f), q = ((x + (y % COLS) * N[0]) + (z + (y / COLS | 0) * N[2] + f * TH) * AW) * 4;
        alb[q] = c[0] * 255; alb[q + 1] = c[1] * 255; alb[q + 2] = c[2] * 255; alb[q + 3] = Math.max(1, Math.min(255, Math.round(128 + Math.max(-.12, Math.min(.12, off[i * 6 + f] + (this.col['#' + B[id].tag] ? .04 : 0))) * 500)));
      }
      vis[i] = m;
    }
    this.S.vis.needsUpdate = this.S.alb.needsUpdate = true;
  }
  stale(dt) {
    this.wait -= dt; if (this.wait > 0) return false; let k = this.world.colliders.length;
    for (const c of this.world.colliders) if (c.on && c.light) k = (k * 31 + c.x0 * 97 + c.z0 * 57 + c.x1 * 13 + c.z1 * 7 + c.y0) % 1e6;
    if (k === this.key) return false; this.key = k; this.wait = .12; return true;
  }

  // Runs before the scene is drawn; reads the shadow maps of the frame before.
  update(dt) {
    const R = this.renderer, I = this.inj.uniforms, Q = this.gat.uniforms, W = this.world; if (W.office) this.follow(this.player.pos); const glow = this.lamps(this.player.pos); if (this.stale(dt)) { this.voxels(); this.fresh = Math.max(this.fresh, 3); }
    const lights = [this.beams.list[0].light, this.beams.list[1].light, this.player.torch]; let jump = 0;
    lights.forEach((l, i) => {
      const map = l.shadow.map?.texture, k = map && l.intensity > 1e-3 ? l.intensity : 0; I['tS' + i].value = map || this.white; I.uLC.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(k);
      jump = Math.max(jump, Math.abs(k - this.last[i]) / (Math.max(k, this.last[i]) + (i < 2 ? 2 : .6))); this.last[i] = k; if (!k) return;
      I.uSM.value[i].copy(l.shadow.matrix); I.uLP.value[i].setFromMatrixPosition(l.matrixWorld); I.uLD.value[i].setFromMatrixPosition(l.target.matrixWorld).sub(I.uLP.value[i]).normalize();
      const co = Math.cos(l.angle); I.uLA.value[i].set(co, Math.max(co + 1e-5, Math.cos(l.angle * (1 - l.penumbra))), l.decay, l.distance);
      if (i === 2) { jump = Math.max(jump, Math.min(1, I.uLD.value[2].distanceTo(this.dirWas) * 4)); this.dirWas.copy(I.uLD.value[2]); }
    });
    jump = Math.max(jump, Math.abs(glow - (this.glow || 0)) / (Math.max(glow, this.glow || 0) + 1.5)); this.glow = glow;
    I.tCookie.value = this.player.torch.map || this.white;
    // lamp sizes for the soft shadows
    for (const b of this.beams.list) { const s = b.light.shadow; s.radius = (b.lamp || 1.5) / (2 * Math.tan(b.light.angle)); s.intensity = s.camera.near; }
    { const s = this.player.torch.shadow; s.radius = .13 / (2 * Math.tan(this.player.torch.angle)); s.intensity = s.camera.near; } W.moon.shadow.radius = .13;
    const m = W.moon, mm = m.shadow.map?.texture; I.tMoon.value = mm || this.white; I.uSM.value[3].copy(m.shadow.matrix); I.uMoonD.value.copy(m.position).sub(m.target.position).normalize(); I.uMoonC.value.set(m.color.r, m.color.g, m.color.b).multiplyScalar(mm ? m.intensity : 0);
    [W.lampLight, W.tvLight].forEach((l, i) => { const k = l ? l.intensity : 0; I.uPC.value[i].set(0, 0, 0); if (k > .001) { I.uPC.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(k); I.uPP.value[i].setFromMatrixPosition(l.matrixWorld); I.uPA.value[i].set(l.distance || 99, l.decay, 0, 0); } });
    { const t = this.player.torch, k = this.spotOnCloth(I.uLP.value[2], I.uLD.value[2], t.intensity / 44, I.uPP.value[2]); I.uPC.value[2].set(k, k * .97, k * .9); I.uPA.value[2].set(5, 1.7, 0, 0); }
    // open air: the night sky, moonlit grass, and mist that glows on the side a beam stands
    const h = W.hemi; Q.uSky.value.set(h.color.r, h.color.g, h.color.b).multiplyScalar(h.intensity * 2.4); Q.uGround.value.set(.06, .066, .05).multiplyScalar(.9 * (m.intensity * .42 + h.intensity));
    this.beams.list.forEach((b, i) => { const l = b.light; Q.uGlowC.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(b.on ? l.intensity * (b.dawn ? .02 : .035) : 0); _v.copy(b.dir).multiplyScalar(-1); _v.y *= .5; Q.uGlowD.value[i].copy(_v.normalize()); });

    const { irr, lo } = this.S, clear = R.autoClear; R.autoClear = false;
    const go = (mat, t) => { this.tri.material = mat; R.setRenderTarget(t); R.render(this.sc, this.cam); }, loops = this.fresh > 20 ? 6 : 1; this.boost = Math.max(this.boost * Math.exp(-dt * 7), Math.min(1, jump * 1.6));
    for (let n = 0; n < loops; n++) {
      go(this.inj, lo); const A = this.fresh > 0 ? 6 : this.L.axes; if (A === 6 || this.axis % A) this.axis = 0; Q.uTurn.value = this.turn;
      Q.uMix.value = this.fresh > 20 ? .6 : Math.min(.85, 1 - Math.exp(-Math.max(dt, .008) * (6 + 30 * this.boost) * 6 / A));
      irr.viewport.set(0, this.axis * TH, AW, A * TH); irr.viewport.w = Math.min(A * TH, AH - this.axis * TH); irr.scissor.copy(irr.viewport); irr.scissorTest = true; go(this.gat, irr);
      this.axis = (this.axis + A) % 6; if (!this.axis) this.turn = (this.turn + 1) % 16; if (this.fresh > 0) this.fresh--;
    }
    { const p = this.player, f = p.fill; if (p.torch) { this.S.lens.set(p.torch.position.x, p.torch.position.y, p.torch.position.z, p.torch.intensity / 44); { const d = I.uLD.value[2]; this.S.aim.set(d.x, d.y, d.z, 0); } this.S.patch.set(f.position.x, f.position.y, f.position.z, f.intensity * .5); } }
    { let o = this.world.amb?.dawn ?? 0; for (const b of this.beams.list) o = Math.max(o, b.level * 3); const w = this.S.shadow; w.w += (Math.min(1, o) - w.w) * Math.min(1, dt * 12); }
    this.S.p.x = 1; this.S.p.z = .09 * h.intensity; R.autoClear = clear;
  }
  dispose() { this.inj.dispose(); this.gat.dispose(); this.tri.geometry.dispose(); this.white.dispose(); this.slide.dispose(); this.spare?.dispose(); }
}
