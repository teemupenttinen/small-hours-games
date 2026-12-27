// The building itself: a tired office floor from 1998, painted over once since. Walls, floors, ceilings, windows and the city outside, doors, lifts, lamp covers.
// For the others: world.M has every material by name (tile: metres that one picture covers). world.tiles.at(x, z) gives a ceiling tile and .set(tile, {...}) lifts, tilts or takes it away.
// A door has d.leaf (a Group, local x along the leaf from the hinge), d.paint(k), d.twist(k) (its handle, 0..1), d.veil(on). A lift has d.show('7') and d.light(k).
// props.js can use: paintSurface, canvasTexture, drawPlate (rooms-paint.js), dress() and plate() below.
import * as THREE from 'three';
import * as P from './plan.js';
import { Batch } from '../world-geo.js';
import { SURFACES, NOISE, CITY, WEAR, paintSurface, donePainting, canvasTexture, wearMap, scuffMap, cityMap, drawPlate } from './rooms-paint.js';
export { paintSurface, canvasTexture, drawPlate };

const { H, T, DOOR_H, clamp } = P, EXIT_X = 26.09;      // east of this nothing is worn: nobody has ever walked there
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rgb = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace).toArray();

// ---------- pictures ----------
export function loadRooms(out) {
  const R = out.rooms = { pics: {} }, keys = Object.keys(SURFACES); let left = keys.length + 2; const done = () => { if (--left === 0) donePainting(); };
  return [...keys.map(k => async () => { R.pics[k] = await paintSurface(SURFACES[k]); done(); }), async () => { R.pics.noise = await paintSurface(NOISE); done(); }, async () => { R.wear = wearMap(); R.scuff = scuffMap(); R.city = cityMap(); done(); }];
}

// ---------- materials ----------
// Wear is added in one shared shader patch, by place in the building: paths trodden into the carpet, dirt over the skirting, dust round the vents.
// And the ceiling panels, which are no lights to three.js, are mirrored in whatever is smooth.
const HEAD = /* glsl */`
varying vec3 vRP; varying vec3 vRN; varying vec3 vRL; uniform float uLast; uniform sampler2D uNz;
#if defined(R_FLOOR)
uniform sampler2D uWear;
#endif
#if defined(R_WALL) || defined(R_LINO) || defined(R_LEAF)
uniform sampler2D uScuff;
#endif
#ifdef R_CEIL
uniform vec3 uVent[16];
#endif
#ifdef R_CAR
uniform float uCar;
#endif
float rFlat = 0.; float rHs(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.547); }
#ifdef R_GLOSS
vec3 rPanels(vec3 p, vec3 n, vec3 v, float a){ vec3 r = reflect(-v, n); if(r.y < .015) return vec3(0.); float t = (${(H - 0.01).toFixed(3)}-p.y)/r.y; if(t < 0.) return vec3(0.); vec2 h = p.xz+r.xz*t; vec3 q = p+n*.22; float b = .012+a*a*t*1.15, sum = 0.; vec2 dr = abs(normalize(r.xz+1e-4)), bb = b*(1.+dr*min(1./r.y-1., 7.)*.8);
  for(int i = 0; i < int(uGiP[5].w); i++){ vec4 l = uGiL[i], m = uGiB[i]; if(q.x < m.x || q.x > m.y || q.z < m.z || q.z > m.w) continue; vec2 d = (vec2(.58,.28)-abs(h-l.xz))/bb*.5+.5, k = smoothstep(0., 1., d)*min(vec2(1.), vec2(1.16,.56)/(bb*1.5)); sum += l.w*k.x*k.y; }
  float f = .04+.96*pow(1.-max(dot(n,v),0.), 5.); return vec3(1.,.97,.9)*sum*1.15*f*(1.-.6*a); }
#endif
`;
const COLOUR = /* glsl */`
vec3 rD = diffuseColor.rgb; float rOld = 1.-step(${EXIT_X}, vRP.x);
#ifdef R_FLOOR
  vec2 fp = vRP.xz; vec3 fw = texture2D(uWear, vec2(fp.x/${(WEAR.w / WEAR.px).toFixed(1)}, 1.-fp.y/${(WEAR.h / WEAR.px).toFixed(1)})).rgb, fn = texture2D(uNz, fp*.41).rgb, fq = texture2D(uNz, fp*.067+.3).rgb; fw *= rOld; fw.r *= .55+.9*fn.r; fw.b *= .3+1.3*fn.g;
#endif
#ifdef R_CARPET
  rD *= .93+.13*rHs(floor(fp/.5)+.5); rD *= .9+.2*fq.r; float fy = dot(rD, vec3(.3,.6,.1)); rD = mix(rD, fy*vec3(1.02,.97,.86)*.74, min(.75*fw.r, .8)); rD *= mix(vec3(1.), vec3(.42,.36,.29), fw.g*(.6+.5*fn.r)); rD = mix(rD, vec3(.2,.19,.17), min(fw.b*.5, .5)); rFlat = .6*min(fw.r, 1.);
#endif
#ifdef R_LINO
  rD *= .9+.2*fq.r; rD *= 1.-.14*fw.r; rD *= mix(vec3(1.), vec3(.6,.52,.4), fw.g*.75); rD = mix(rD, rD*vec3(.72,.67,.58), min(fw.b*1.1, .8)); { float row = floor(fp.y/.62); vec3 hm = texture2D(uScuff, vec2(fp.x*.25+rHs(vec2(row,3.)), .035+.1*fract(fp.y/.62))).rgb; rD = mix(rD, vec3(.03), hm.r*.62*rOld); }
  { float s = abs(fp.y-(fp.y < 16.6 ? 15.55 : 17.5)); float weld = smoothstep(.0035,.002,s)*step(13.5,fp.y)*rOld; rD = mix(rD, vec3(.13,.13,.115), weld*.8); }
#endif
#ifdef R_STONE
  rD *= .92+.16*fq.r; rD *= mix(vec3(1.), vec3(.62,.57,.48), fw.g*.7); rD *= 1.-.35*min(fw.b, 1.); rD *= 1.-.08*fw.r;
#endif
#ifdef R_WET
  float wet = smoothstep(.3, .52, fw.b*1.25+(fn.r-.5)*.5); rD *= .86+.28*fq.r; rD *= mix(1., .64, smoothstep(.12,.42,fw.b*1.2)); rD *= mix(vec3(1.), vec3(.6,.54,.4), fw.g*.7); rFlat = wet*.97;
#endif
#ifdef R_WALL
  float wx = abs(vRN.x) > .5 ? vRP.z : vRP.x, wo = abs(vRN.x) > .5 ? floor(vRP.x*4.+.5) : floor(vRP.z*4.+.5)+40.; wo = rHs(vec2(wo, vRN.x+vRN.z*2.)); vec3 ws = texture2D(uScuff, vec2((wx+wo*9.)*.25, clamp(vRP.y/2.6, .002, .998))).rgb*rOld, wn = texture2D(uNz, vec2(wx*.31+wo, vRP.y*.31)).rgb, wq = texture2D(uNz, vec2(wx*.083+wo, vRP.y*.05)).rgb;
  rD *= .93+.14*wn.r; rD *= mix(vec3(1.), vec3(.965,.94,.88), wq.r*rOld); float wd = exp(-max(vRP.y-.06, 0.)*11.)*(.25+.5*wn.r)*rOld+.02, wt = exp(-(2.6-vRP.y)*9.)*(.06+.16*wn.b)*rOld; rD *= 1.-wd*vec3(.75,.82,.9)-wt*vec3(.8,.85,.95); rD *= 1.-.05*smoothstep(.66,.95,wn.b)*smoothstep(2.6,.9,vRP.y)*smoothstep(.45,.7,wq.g)*rOld;
  rD = mix(rD, vec3(.45,.375,.21), ws.g*.85); rD = mix(rD, vec3(.028,.027,.026), ws.r*.7); rD *= 1.-ws.b*vec3(.10,.13,.17); rFlat = .5*ws.b;
  // the last corridor: old brown paint, a tide mark at the knee, wet below it, and runs that come down from the ceiling (uLast: 0 in calm mode)
  float wL = uLast*smoothstep(26.2, 27.4, vRP.x), wF = 0.; if(wL > 0.) { float h = .34+.42*wq.g+.12*(wn.g-.5); wF = wL*(1.-smoothstep(h-.10, h, vRP.y)); float wm = (vRP.y-h)/.025, wM = wL*exp(-wm*wm), wr = texture2D(uNz, vec2(wx*.13+wo, vRP.y*.03)).g, wS = wL*smoothstep(.45, .95, texture2D(uNz, vec2(wx*.55+wo+.01*wn.g, vRP.y*.07)).b)*smoothstep(.48, .66, wr)*smoothstep(1.9-1.7*wr, 2.5, vRP.y);
    rD *= mix(vec3(1.), vec3(.60,.55,.44), wL); rD *= 1.-wF*vec3(.52,.55,.6); rD *= 1.-.3*wM; rD *= 1.-wS*vec3(.30,.36,.44); rFlat = max(rFlat, wF*.6); }
#endif
#ifdef R_TILED
  { vec2 q = vec2(vRP.x+vRP.z, vRP.y); vec3 n = texture2D(uNz, q*.5).rgb, m = texture2D(uNz, vec2(q.x*.9, q.y*.12)).rgb; rD *= .93+.1*n.r; rD *= 1.-vec3(.18,.22,.32)*exp(-vRP.y*5.)*n.r; rD *= 1.-vec3(.05,.07,.10)*smoothstep(.55,.85,m.b); }
#endif
#ifdef R_CEIL
  { vec2 q = vRP.xz; vec3 n = texture2D(uNz, q*.24).rgb, m = texture2D(uNz, q*1.7).rgb; rD *= .95+.09*n.r; for(int i = 0; i < 16; i++){ if(uVent[i].z <= 0.) break; vec2 d = q-uVent[i].xy; float l = max(abs(d.x), abs(d.y)); rD *= 1.-vec3(.42,.44,.47)*uVent[i].z*exp(-max(l-.3, 0.)*5.5)*smoothstep(.25,.75,m.r*.6+n.g*.25+.32*rHs(floor(vec2(atan(d.y,d.x)*7.))))*rOld; } }
#endif
#ifdef R_LEAF
  { vec2 q = vec2(vRL.x, vRL.y); vec3 s = texture2D(uScuff, vec2(q.x*.25+rHs(floor(vRP.xz*.5))*3., q.y/2.6)).rgb, n = texture2D(uNz, q*.6+.13).rgb; float g = exp(-length((q-vec2(.76,1.02))/vec2(.085,.17))*1.2); rD *= .92+.14*n.r; rD *= 1.-g*(.35+.4*n.g)*vec3(.6,.7,.8); rD = mix(rD, vec3(.03), s.r*.6); rD = mix(rD, vec3(.4,.33,.25), s.g*.5); rD *= 1.-.25*exp(-q.y*9.); }
#endif
#ifdef R_WOOD
  { vec2 q = vec2(vRP.x+vRP.z, vRP.y); vec3 n = texture2D(uNz, q*.33).rgb; rD *= .9+.2*n.r; rD *= 1.-.3*exp(-q.y*7.)*(.4+n.r); }
#endif
#ifdef R_GRIME
  { vec3 n = texture2D(uNz, vec2(vRP.x+vRP.z*1.31, vRP.y+vRP.z*.7)*.9).rgb; rD *= .9+.16*n.r; if(vRN.y > .7) rD = mix(rD, vec3(.17,.16,.145), .32*n.r*rOld); }
#endif
diffuseColor.rgb = rD;
`;
const ROUGH = /* glsl */`
#ifdef R_LINO
  roughnessFactor += .24*min(fw.r, 1.)*(.5+fn.g)-.05*fq.r+.2*min(fw.b, 1.)-.12*fw.g; roughnessFactor = max(roughnessFactor-.17*(1.-rOld), .16);
#endif
#ifdef R_STONE
  roughnessFactor += .16*min(fw.r, 1.)*(.4+fn.g)+.2*min(fw.b, 1.);
#endif
#ifdef R_WET
  roughnessFactor = mix(roughnessFactor, .045, wet);
#endif
#ifdef R_WALL
  roughnessFactor += (wn.r-.5)*.16-.2*ws.b; roughnessFactor = mix(roughnessFactor, .2, wF*.85);
#endif
#ifdef R_WOOD
  roughnessFactor += (texture2D(uNz, vec2(vRP.x+vRP.z, vRP.y)*.8).r-.5)*.22;
#endif
#ifdef R_LEAF
  roughnessFactor += (texture2D(uNz, vRL.xy*1.1).r-.5)*.25;
#endif
`;
let shared = null;
export function dress(m, kinds) {
  const K = kinds.split(' '), S = shared; m.defines = { ...m.defines, ...Object.fromEntries(K.map(k => ['R_' + k, ''])) };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, S);
    s.vertexShader = 'varying vec3 vRP; varying vec3 vRN; varying vec3 vRL;\n#ifdef R_LAMP\nattribute vec4 aGlow; varying vec4 vGlow;\n#endif\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRL = position; { mat4 rM = modelMatrix;\n#ifdef USE_INSTANCING\nrM = rM*instanceMatrix;\n#endif\nvRP = (rM*vec4(position,1.)).xyz; vRN = normalize(mat3(rM)*normal);\n#if defined(R_LEAF) && defined(USE_INSTANCING)\nfloat rO = fract(floor(rM[3].x*2.+rM[3].z*3.)*.381); vMapUv.x += rO; vNormalMapUv.x += rO; vRoughnessMapUv.x += rO;\n#endif\n}\n#ifdef R_LAMP\nvGlow = aGlow;\n#endif\n');
    let f = s.fragmentShader; f = f.replace('void main() {', HEAD + '\n#ifdef R_LAMP\nvarying vec4 vGlow;\n#endif\n#ifdef AGE_GLASS\nvarying vec2 vMapUvA;\n#endif\nvoid main() {'); if (K.includes('GLASS')) { s.vertexShader = 'varying vec2 vMapUvA;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMapUvA = uv;'); f = f.replace('#include <opaque_fragment>', '#include <opaque_fragment>@'); }
    s.fragmentShader = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + COLOUR).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + ROUGH).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(rFlat > 0.) normal = normalize(mix(normal, nonPerturbedNormal, rFlat));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef R_LAMP\n{ float y = fract(vRL.z*3.4+.5), tube = vGlow.w; totalEmissiveRadiance *= vGlow.rgb; if(tube > .72){ float q = tube > .86 ? .17 : -.17; totalEmissiveRadiance *= 1.-.62*exp(-pow((vRL.z-q)/.075, 2.)); } totalEmissiveRadiance *= 1.-.35*fract(tube*7.)*smoothstep(.36,.56,abs(vRL.x)); }\n#endif')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n#ifdef R_CAR\n{ vec3 cL = vec3(vRP.x < 22.35 ? 21.15 : 23.55, 2.25, 19.95)-vRP, cN = normalize(vRN); float d2 = dot(cL,cL); reflectedLight.indirectSpecular = vec3(0.); reflectedLight.indirectDiffuse = diffuseColor.rgb*uCar*vec3(1.,.9,.74)*(.10+.42*max(dot(cN,cL)/sqrt(d2)*.8+.2,0.)/(d2+.35)); }\n#endif').replace('#include <opaque_fragment>', '#ifdef R_GLOSS\n{ vec3 gN = inverseTransformDirection(normal, viewMatrix), gV = normalize(cameraPosition-vRP); outgoingLight += rPanels(vRP, gN, gV, roughnessFactor)\n#ifdef AGE_GLASS\n/max(diffuseColor.a, .02)\n#endif\n; }\n#endif\n#include <opaque_fragment>').replace('#include <opaque_fragment>@', THREE.ShaderChunk.opaque_fragment.replace('.05*gi', '.012*gi').replace('.007*vec3', '.0009*vec3'));       // float glass: flat, unlike the panes in the log house
  }; const key = 'office ' + [...K].sort().join(' '); m.customProgramCacheKey = () => key; return m;
}
export function makeMaterials(assets) {
  const R = assets.office.rooms, M = {}, tex = (c, srgb, k) => c && ((R.tex ||= {})[k] ||= canvasTexture(c, srgb, 8)), pic = k => R.pics[k];
  shared = { uNz: { value: tex(R.pics.noise.map, false, 'noise') }, uWear: { value: tex(R.wear, false, 'wear') }, uScuff: { value: tex(R.scuff, false, 'scuff') }, uCar: { value: 0 }, uLast: { value: 0 }, uVent: { value: Array.from({ length: 16 }, () => V()) } };
  shared.uWear.value.wrapS = shared.uWear.value.wrapT = shared.uScuff.value.wrapT = THREE.ClampToEdgeWrapping;
  const std = (name, kinds, o = {}, from = name) => { const { ns = 1, tile = SURFACES[from]?.metres || 1, ...rest } = o, p = pic(from) || {}, m = new THREE.MeshStandardMaterial({ map: tex(p.map, true, from + '_d') || null, normalMap: tex(p.normalMap, false, from + '_n') || null, roughnessMap: tex(p.roughnessMap, false, from + '_r') || null, roughness: 1, metalness: 0, ...rest }); if (m.normalMap) m.normalScale.setScalar(ns); m.name = name; m.userData.tile = tile; M[name] = m; return dress(m, kinds); };
  std('carpet', 'FLOOR CARPET', { ns: 0.8 }); std('lino', 'FLOOR LINO GLOSS'); std('stone', 'FLOOR STONE GLOSS'); std('wetTile', 'TILED GLOSS', { ns: 0.9 }); std('wetFloor', 'FLOOR WET GLOSS');
  std('paint', 'WALL', { ns: 0.6 }); std('panel', 'WOOD GLOSS'); std('tiles', 'CEIL', { ns: 0.9 });
  std('door', 'WOOD', {}); std('leaf', 'LEAF GLOSS', {}, 'door'); std('metal', 'PLAIN', { metalness: 0.85, ns: 0.8 }); std('carWall', 'CAR', { metalness: 0.3, ns: 0.6 }, 'metal'); std('carFloor', 'CAR', {}, 'lino'); std('desk', 'PLAIN'); std('fabric', 'PLAIN'); std('plastic', 'PLAIN');
  // everything small and painted (frames, rails, plates, blinds): one material, its colour in the vertices (Batch.wash)
  const trim = o => ({ vertexColors: true, map: null, roughnessMap: null, normalMap: tex(pic('plastic').normalMap, false, 'plastic_n'), ns: 0.25, tile: 0.4, roughness: 0.5, ...o });
  std('trim', 'GRIME', trim()); std('paintDoor', 'GRIME', trim({ side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: 0.42, normalMap: null })); M.paintDoor.name = 'blind'; M.blind = M.paintDoor;       /* Batch colours only the names it knows, and this is one of them */ std('slab', 'PLAIN', { map: null, color: 0x3a3936, roughness: 0.95 });
  std('cover', 'LAMP', { emissive: 0xffffff, emissiveMap: tex(pic('shine').map, true, 'shine_d'), ns: 0.6 });
  const g = M.glass = new THREE.MeshStandardMaterial({ color: 0x8fa3a0, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }); g.name = 'glass'; g.userData.tile = 1; g.defines = { AGE_GLASS: '' }; dress(g, 'GLASS GLOSS');
  const f = M.film = new THREE.MeshStandardMaterial({ color: 0xa3aba8, roughness: 0.75, transparent: true, opacity: 0.84, depthWrite: false, side: THREE.DoubleSide }); f.name = 'film'; f.userData.tile = 1; dress(f, 'GRIME');
  return M;
}

// ---------- plates and signs ----------
// A picture of its own on a flat board: plate({ w, h (metres), px, ground, lines }) -> Mesh, facing +z. For a poster, a label, a note.
export function plate({ w = 0.2, h = 0.1, px = 512, rough = 0.5, ...o }) { const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * h / w); drawPlate(c.getContext('2d'), 0, 0, c.width, c.height, o); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: canvasTexture(c), roughness: rough })); m.receiveShadow = true; return m; }

const SIGNS = { // door id or name: [number, Finnish, English]
  hr: ['7.12', 'Neuvottelu 1', 'Interview room'], meeting: ['7.13', 'Neuvottelu 2', 'Meeting room'], boss: ['7.14', 'Johtaja', 'Manager'], boss2: ['7.14', 'Johtaja', 'Manager'], toilets: ['7.05', 'WC', 'Toilets'], archive: ['7.06', 'Arkisto', 'Archive'], server: ['7.07', 'Laitetila', 'Server room'], back: ['7.06', 'Arkisto', 'Archive'], kitchen: ['7.04', 'Taukotila', 'Kitchen'], office: ['7.01', 'Avokonttori', 'Open office'] };
const SHEET = 1024;
function signSheet() {
  const c = document.createElement('canvas'); c.width = c.height = SHEET; const x = c.getContext('2d'), at = {}; x.fillStyle = '#777'; x.fillRect(0, 0, SHEET, SHEET); let i = 0;
  const put = (id, X, Y, w, h, o) => { drawPlate(x, X, Y, w, h, o); at[id] = [X / SHEET, 1 - (Y + h) / SHEET, (X + w) / SHEET, 1 - Y / SHEET]; };
  for (const [id, [n, fi, en]] of Object.entries(SIGNS)) { put(id, (i % 4) * 256, Math.floor(i / 4) * 256, 252, 252, { ground: '#b9bab4', lines: [{ t: n, size: .2, y: .27, x: .09, font: '700' }, { t: fi, size: .125, y: .58, x: .09 }, { t: en, size: .095, y: .73, x: .09, color: '#50565a' }] }); x.fillStyle = 'rgba(40,60,95,.9)'; x.fillRect((i % 4) * 256 + 22, Math.floor(i / 4) * 256 + 84, 208, 4); i++; }
  put('fire', 0, 768, 126, 126, { ground: '#8f1712', frame: '#d8d2c6', lines: [{ t: 'PALO', size: .22, y: .32, x: .16, color: '#e8e2d8', font: '700' }] }); x.fillStyle = '#d9d6cc'; x.fillRect(38, 820, 50, 50); x.fillStyle = '#222'; x.beginPath(); x.arc(63, 845, 9, 0, 7); x.fill();
  return { c, at };
}

// ---------- help with walls ----------
// a flat piece of wall facing `side` (+1: towards +z or +x). u runs along the wall. du, dv: where in the picture it starts
function face(B, mat, axis, at, side, u0, u1, y0, y1, du = 0, dv = 0) {
  if (u1 - u0 < 1e-4 || y1 - y0 < 1e-4) return; const flip = (axis === 'x') === (side > 0), l = flip ? u0 : u1, r = flip ? u1 : u0, t = B.M[mat].userData.tile, s = flip ? 1 : -1, p = (u, y) => (axis === 'x' ? [u, y, at] : [at, y, u]);
  B.quad(mat, p(l, y0), p(r, y0), p(r, y1), p(l, y1), axis === 'x' ? [0, 0, side] : [side, 0, 0], [l * s / t + du, y0 / t + dv, r * s / t + du, y0 / t + dv, r * s / t + du, y1 / t + dv, l * s / t + du, y1 / t + dv]);
}
// horizontal piece
function flat(B, mat, x0, x1, z0, z1, y, up = 1, uv) { const t = B.M[mat].userData.tile, q = up > 0 ? [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]] : [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]; B.quad(mat, ...q, [0, up, 0], uv || q.flatMap(p => [p[0] / t, -p[2] / t])); }
// what is left of [u0,u1] x [0,H] when the holes are cut out: rectangles [u0,u1,y0,y1]
function rest(u0, u1, holes, y0 = 0, y1 = H) { const cut = [...new Set([u0, u1, ...holes.flatMap(h => [h.u0, h.u1])])].filter(u => u >= u0 && u <= u1).sort((a, b) => a - b), out = []; for (let i = 1; i < cut.length; i++) { const a = cut[i - 1], b = cut[i], h = holes.find(h => h.u0 <= a + 1e-5 && h.u1 >= b - 1e-5); if (!h) out.push([a, b, y0, y1]); else { if (h.y0 > y0) out.push([a, b, y0, h.y0]); if (h.y1 < y1) out.push([a, b, h.y1, y1]); } } return out; }
const holeOf = o => ({ u0: o.u0, u1: o.u1, y0: o.kind === 'window' ? o.y0 : 0, y1: o.kind === 'window' ? o.y1 : o.kind === 'glass' ? H : DOOR_H });
const COL = { white: rgb(188, 186, 174), frame: rgb(98, 101, 99), skirt: rgb(48, 50, 53), alu: rgb(150, 152, 150), dark: rgb(22, 22, 23), grid: rgb(205, 203, 192), blind: rgb(176, 174, 162), rad: rgb(192, 190, 178), plate: rgb(205, 203, 192), red: rgb(140, 26, 20), brass: rgb(120, 98, 56) };

export function* buildRooms(W) {
  const M = W.M, B = new Batch(M), veil = new Batch(M), open = new Batch(M), r = P.rng(20011), add = (b, o) => b.meshes(o).map(m => { W.scene.add(m); return m; });
  const box = (b, axis, at, u0, u1, y0, y1, w0, w1, mat = 'trim', o) => axis === 'x' ? b.box(mat, u0, u1, y0, y1, at + w0, at + w1, o) : b.box(mat, at + w0, at + w1, y0, y1, u0, u1, o), wash = (c, ...b) => { for (const q of b.length ? b : [B, veil, open]) q.wash = c; };
  // ----- floors -----
  for (const q of P.ROOMS) flat(B, q.floor === 'wetTile' ? 'wetFloor' : q.floor, q.x0 - .06, q.x1 + .06, q.z0 - .06, q.z1 + .06, 0);
  // ----- walls: what every room sees of them -----
  const signs = new Batch({ ...M, sign: { userData: { tile: 1 } } }), sheet = signSheet();
  const sign = (id, axis, at, side, u, y, w, h) => { const e = sheet.at[id], flip = (axis === 'x') === (side > 0), l = u - w / 2, k = u + w / 2, a = flip ? l : k, b = flip ? k : l, p = (q, Y) => (axis === 'x' ? [q, Y, at + side * .0095] : [at + side * .0095, Y, q]); signs.quad('sign', p(a, y - h / 2), p(b, y - h / 2), p(b, y + h / 2), p(a, y + h / 2), axis === 'x' ? [0, 0, side] : [side, 0, 0], [e[0], e[1], e[2], e[1], e[2], e[3], e[0], e[3]]); wash(COL.alu, B); box(B, axis, at, l - .004, k + .004, y - h / 2 - .004, y + h / 2 + .004, side > 0 ? 0 : -.009, side > 0 ? .009 : 0); };
  for (const w of P.WALLS) {
    const lo = w.at - (w.out && w.at < 1 ? .2 : T / 2), hi = w.at + (w.out && w.at > 1 ? .2 : T / 2), a0 = w.axis === 'x' ? 'x0' : 'z0', a1 = w.axis === 'x' ? 'x1' : 'z1', b0 = w.axis === 'x' ? 'z0' : 'x0', b1 = w.axis === 'x' ? 'z1' : 'x1', holes = w.open.map(holeOf);
    for (const side of [-1, 1]) { const at = side < 0 ? lo : hi;
      for (const q of P.ROOMS) { if (Math.abs((side > 0 ? q[b0] : q[b1]) - at) > .02) continue; const u0 = Math.max(q[a0], w.u0), u1 = Math.min(q[a1], w.u1); if (u1 - u0 < .05) continue; const H1 = holes.filter(h => h.u1 > u0 && h.u0 < u1), secret = w.id === 'east' && side < 0;
        const skirt = (b, x0, x1) => { if (q.id === 'toilets' || x1 - x0 < .02) return; if (q.wall === 'panel') { b.wash = COL.dark; box(b, w.axis, at, x0, x1, 0, .085, side > 0 ? 0 : -.006, side > 0 ? .006 : 0); } else { b.wash = COL.skirt; box(b, w.axis, at, x0, x1, 0, .068, side > 0 ? 0 : -.011, side > 0 ? .011 : 0, 'trim', { round: .004 }); } };
        if (q.wall !== 'panel') { for (const [a, b, y0, y1] of rest(u0, u1, H1)) { face(B, q.wall, w.axis, at, side, a, b, y0, y1); if (!y0) skirt(B, a, b); } continue; }
        // wood: boards 1.2 m wide on a dark ground, a finger's width of shadow between them
        const n = Math.max(1, Math.round((u1 - u0) / 1.2)), st = (u1 - u0) / n;
        for (let i = 0; i < n; i++) { const a = u0 + i * st, b = a + st, mine = H1.filter(h => h.u1 > a && h.u0 < b), jobs = secret && mine.length ? [[veil, []], [open, mine]] : [[B, mine]], du = r(), dv = r();
          for (const [bb, hs] of jobs) for (const [c, d, y0, y1] of rest(a, b, hs)) { bb.wash = COL.dark; face(bb, 'trim', w.axis, at, side, c, d, y0, y1); if (!y0) skirt(bb, c, d); const g = .0045, x0 = c + (c === a ? g : 0), x1 = d - (d === b ? g : 0), Y0 = y0 || .095, Y1 = y1 === H ? H - .02 : y1; if (x1 - x0 < .02) continue; const f = at + side * .014; face(bb, 'panel', w.axis, f, side, x0, x1, Y0, Y1, du, dv);
            const e = (u, s) => { const q0 = Math.min(at, f), q1 = Math.max(at, f); face(bb, 'panel', w.axis === 'x' ? 'z' : 'x', u, s, q0, q1, Y0, Y1); }; e(x0, -1); e(x1, 1); } }
      }
    }
    // ----- openings -----
    for (const o of w.open) {
      const b = o.id === 'last' ? open : B, across = (mat, u, s) => face(b, mat, w.axis === 'x' ? 'z' : 'x', u, s, lo, hi, holeOf(o).y0, holeOf(o).y1), lid = (y, up, mat = 'paint') => (w.axis === 'x' ? flat(b, mat, o.u0, o.u1, lo, hi, y, up) : flat(b, mat, lo, hi, o.u0, o.u1, y, up));
      if (o.kind === 'gap' || o.kind === 'door') { // a lining and a casing on both faces; steel for doors, painted wood where there is only a hole
        b.wash = o.kind === 'door' ? COL.frame : COL.white; const t = o.kind === 'door' ? .036 : .02, f = o.kind === 'door' ? .05 : .062, p = .012, y = DOOR_H - t; const op = { round: .003 };
        const far0 = lo - w.at, far1 = Math.min(hi, w.at + .2) - w.at; box(b, w.axis, w.at, o.u0, o.u0 + t, 0, DOOR_H, far0 - p, far1 + p, 'trim', op); box(b, w.axis, w.at, o.u1 - t, o.u1, 0, DOOR_H, far0 - p, far1 + p, 'trim', op); box(b, w.axis, w.at, o.u0 + t, o.u1 - t, y, DOOR_H, far0 - p, far1 + p, 'trim', op);
        for (const [w0, w1] of [[far0 - p, far0], [far1, far1 + p]]) { box(b, w.axis, w.at, o.u0 - f, o.u0, 0, DOOR_H + f, w0, w1, 'trim', op); box(b, w.axis, w.at, o.u1, o.u1 + f, 0, DOOR_H + f, w0, w1, 'trim', op); box(b, w.axis, w.at, o.u0, o.u1, DOOR_H, DOOR_H + f, w0, w1, 'trim', op); }
        box(b, w.axis, w.at, o.u0 + t, o.u1 - t, 0, .005, -.03, .03, 'metal');       // the strip where two floors meet
        if (o.kind === 'door') { b.wash = COL.dark; for (const u of [o.u0 + t, o.u1 - t - .008]) box(b, w.axis, w.at, u, u + .008, 0, y, -.035, .035); }       // the rubber the leaf shuts against
      }
      if (o.kind === 'window') { across('paint', o.u0, 1); across('paint', o.u1, -1); lid(o.y1, -1); windowIn(B, W, w, o, r, box); }
      if (o.kind === 'glass') glassIn(B, w, o, box);
      if (o.kind === 'lift') { across('metal', o.u0, 1); across('metal', o.u1, -1); lid(DOOR_H, -1, 'metal'); const f = .09; for (const [a, c, y0, y1] of [[o.u0 - f, o.u0, 0, DOOR_H + f], [o.u1, o.u1 + f, 0, DOOR_H + f], [o.u0, o.u1, DOOR_H, DOOR_H + f]]) b.box('metal', a, c, y0, y1, lo - .03, lo, { skip: 'z' }); b.box('metal', o.u0, o.u1, -.002, .004, lo - .03, hi + .02); }
    }
  }
  yield;
  // ----- ceilings -----
  ceilings(W, B, r, box); yield;
  // ----- small things on walls -----
  const on = (axis, at, side, u0, u1, y0, y1, d, mat = 'trim', o) => box(B, axis, at, u0, u1, y0, y1, side > 0 ? 0 : -d, side > 0 ? d : 0, mat, o);
  const sw = (axis, at, side, u, two) => { wash(COL.plate, B); on(axis, at, side, u - .042, u + .042, 1.0, 1.084, .009, 'trim', { round: .003 }); for (const k of two ? [-1, 1] : [0]) { const a = u + k * .0155, h = two ? .0145 : .03; on(axis, at, side, a - h, a + h, 1.012, 1.072, .0135, 'trim', { round: .002 }); } };
  const socket = (axis, at, side, u, y = .24) => { wash(COL.plate, B); on(axis, at, side, u - .042, u + .042, y, y + .084, .01, 'trim', { round: .003 }); wash(COL.dark, B); const c = axis === 'x' ? [u, y + .042, at] : [at, y + .042, u], e = [...c]; e[axis === 'x' ? 2 : 0] += side * .0106; B.cyl('trim', c, e, .021, .021, 14); };
  for (const [ax, at, s, u, two] of [['z', 17, -1, 5.02, 1], ['x', 11.4, -1, 1.7, 1], ['x', 11.4, -1, 14.92, 1], ['x', 5, -1, 20.72], ['x', 5, -1, 25.82], ['x', 6.62, 1, 22.52], ['x', 13.4, -1, 7.18], ['x', 13.4, -1, 10.28], ['x', 13.4, -1, 16.68, 1], ['x', 13.52, 1, 2.08, 1], ['x', 13.52, 1, 11.62], ['x', 13.52, 1, 18.02], ['x', 11.52, 1, 3.55, 1], ['z', 15.52, 1, 18.6]]) sw(ax, at, s, u, two);
  for (const [ax, at, s, u] of [['x', 11.4, -1, 6.1], ['x', 11.4, -1, 10.4], ['z', 17, -1, 9.2], ['z', 17.12, 1, 4.82], ['z', 21.4, -1, 1.2], ['z', 21.52, 1, 2.6], ['x', 11.52, 1, 9.3], ['x', 11.52, 1, 18.4], ['x', 13.4, -1, 14.1], ['x', 13.4, -1, 5.2], ['x', 5.12, 1, 18.3], ['z', 9.72, 1, 15.6], ['z', 19.4, -1, 16.4]]) { socket(ax, at, s, u); if (r() < .5) socket(ax, at, s, u + .0855); }
  for (const [ax, at, s, u] of [['x', 11.52, 1, 12.9], ['x', 13.4, -1, 21.45]]) sign('fire', ax, at, s, u, 1.42, .1, .1);
  // signs by the doors, on the side people come from
  for (const [id, ax, at, s, u] of [['hr', 'x', 5.12, 1, 19.4], ['meeting', 'x', 5.12, 1, 25.8], ['boss', 'x', 6.5, -1, 22.52], ['boss2', 'x', 11.52, 1, 24.32], ['toilets', 'x', 13.4, -1, 8.52], ['archive', 'x', 13.4, -1, 11.62], ['server', 'x', 13.4, -1, 18.02], ['kitchen', 'x', 13.4, -1, 3.94], ['office', 'x', 11.52, 1, 1.68], ['back', 'z', 15.52, 1, 17.24]]) sign(id, ax, at, s, u, 1.52, .15, .15);
  // the list of rooms hangs between the lifts (props.js)
  trunking(B, W, box, socket, wash);
  lifts(W, B, sheet, wash); yield;
  // ----- doors -----
  doors(W); yield;
  const main = add(B); for (const m of main) if (['carpet', 'lino', 'stone', 'wetFloor', 'film'].some(k => m.name === 'static:' + k)) m.castShadow = false;
  const hid = add(veil), shown = add(open), last = W.doors.last; last.veil = k => { for (const m of hid) m.visible = k; for (const m of shown) m.visible = !k; last.leaf.visible = !k; last.hung?.(); }; last.veil(last.hidden);
  { const m = new THREE.Mesh(signs.geometry('sign'), M.sign = new THREE.MeshStandardMaterial({ map: canvasTexture(sheet.c), roughness: .42 })); m.receiveShadow = true; M.sign.name = 'sign'; M.sign.userData.tile = 1; W.scene.add(m); } yield;
  lamps(W); city(W); W.dirty = 3; W.lastWall = k => { shared.uLast.value = k; }; yield;
}

// ---------- windows ----------
let pane = 0; const paneUv = () => { pane = (pane + 1) % 97; return [pane + .004, 0, pane + .996, 0, pane + .996, 1, pane + .004, 1]; };
function windowIn(B, W, w, o, r, box) {
  const n = Math.round((o.u1 - o.u0) / 1.15), at = 0, ax = w.axis, wb = (u0, u1, y0, y1, w0, w1, c, mat = 'trim', op) => { B.wash = c; box(B, ax, at, u0, u1, y0, y1, w0, w1, mat, op); }, F = rgb(172, 171, 162), op = { round: .003 };
  wb(o.u0, o.u1, o.y0, o.y0 + .055, -.21, -.13, F, 'trim', op); wb(o.u0, o.u1, o.y1 - .055, o.y1, -.21, -.13, F, 'trim', op); wb(o.u0 - .03, o.u1 + .03, o.y0 - .028, o.y0 + .002, -.13, .045, rgb(178, 176, 166), 'trim', { round: .005 });       // the sill, with twenty-five years of mugs on it
  const wd = (o.u1 - o.u0) / n;
  for (let i = 0; i <= n; i++) { const c = o.u0 + i * wd, h = i === 0 || i === n ? .055 : .035; wb(Math.max(o.u0, c - h), Math.min(o.u1, c + h), o.y0 + .055, o.y1 - .055, -.21, -.13, F, 'trim', op); }
  for (let i = 0; i < n; i++) {
    const a = o.u0 + i * wd + (i ? .035 : .055), b = o.u0 + (i + 1) * wd - (i < n - 1 ? .035 : .055), y0 = o.y0 + .055, y1 = o.y1 - .055, s = .042; for (const [p, q, c, d] of [[a, b, y0, y0 + s], [a, b, y1 - s, y1], [a, a + s, y0 + s, y1 - s], [b - s, b, y0 + s, y1 - s]]) wb(p, q, c, d, -.195, -.118, F, 'trim', op);
    wb(a + .012, a + .032, 1.42, 1.53, -.118, -.108, COL.alu, 'metal'); wb(a + .014, a + .03, 1.44, 1.455, -.108, -.07, COL.alu, 'metal');
    { const p = (u, y) => (ax === 'x' ? [u, y, -.158] : [-.158, y, u]), l = ax === 'x' ? a + s : b - s, k = ax === 'x' ? b - s : a + s; B.quad('glass', p(l, y0 + s), p(k, y0 + s), p(k, y1 - s), p(l, y1 - s), ax === 'x' ? [0, 0, 1] : [1, 0, 0], paneUv()); }
    // the blind: thin bowed slats on cords, let down by whoever sat there last
    const kind = r(), down = kind < .12 ? .1 : kind < .3 ? .97 : .28 + r() * .45, tilt = kind > .86 ? 1.25 : .15 + r() * .75, L = (o.y1 - o.y0 - .06) * down, top = o.y1 - .035, pitch = .0215, cnt = Math.floor(L / pitch), x0 = a - .01, x1 = b + .01, skew = r() < .25 ? (r() - .5) * .05 : 0, W2 = .0125, z = -.072;
    wb(x0 - .004, x1 + .004, o.y1 - .036, o.y1 - .002, z - .016, z + .016, COL.blind); B.wash = COL.blind;
    const P3 = (u, y, q) => (ax === 'x' ? [u, y, z + q] : [z + q, y, u]), dir = ax === 'x' ? 1 : -1, bent = r() < .6 ? Math.floor(r() * cnt) : -1;
    const slat = (y, tl, sag, dl) => { const c = Math.cos(tl), sn = Math.sin(tl), rows = [-1, 0, 1].map(k => [k * W2 * c, k * W2 * sn + (k ? 0 : .0022)]), cut = sag ? [0, .42, .5, .6, 1] : [0, 1]; for (let j = 1; j < cut.length; j++) for (let k = 0; k < 2; k++) { const v = (t, q) => P3(x0 + (x1 - x0) * t, y + dl * t + (sag && t > .4 && t < .7 ? -sag * (1 - Math.abs(t - .5) * 6) * (.3 + q * .5) : 0) + rows[q][1], rows[q][0]), A = v(cut[j - 1], k), Bq = v(cut[j], k), C = v(cut[j], k + 1), D = v(cut[j - 1], k + 1), nn = ax === 'x' ? [0, c, -sn] : [-sn, c, 0], m = (k ? .22 : -.22) + .3, N = ax === 'x' ? [0, nn[1], nn[2] + m] : [nn[0] + m, nn[1], 0], l = Math.hypot(...N); const q4 = dir > 0 ? [D, C, Bq, A] : [A, Bq, C, D]; B.quad('paintDoor', ...q4, N.map(e => e / l), [0, 0, 1, 0, 1, 1, 0, 1]); } };
    for (let j = 0; j < cnt; j++) slat(top - j * pitch, -tilt + (r() - .5) * .07, Math.abs(j - bent) < 2 ? .018 : 0, skew * j / cnt); const yb = top - cnt * pitch; if (down < .95) { wb(x0 + .002, x1 - .002, yb - .034 + Math.min(0, skew), yb - .002, z - .0115, z + .0115, rgb(150, 148, 137)); for (let j = 0; j < 9; j++) wb(x0 + .002, x1 - .002, yb - .006 - j * .0034 + Math.min(0, skew), yb - .0045 - j * .0034 + Math.min(0, skew), z + .0115, z + .013, COL.blind, 'trim', { round: 0 }); } wb(x0, x1, yb - .05 + Math.min(0, skew), yb - .036 + Math.min(0, skew), z - .012, z + .012, COL.blind);
    B.wash = rgb(150, 148, 136); for (const t of [.14, .86]) { const u = x0 + (x1 - x0) * t; for (const q of [-.013, .013]) box(B, ax, at, u - .0012, u + .0012, yb - .04, top, z + q - .0008, z + q + .0008, 'trim', { round: 0 }); } { const u = x1 - .05; box(B, ax, at, u, u + .003, yb - .25 - r() * .3 > o.y0 ? yb - .25 : o.y0 + .02, top, z + .019, z + .022, 'trim', { round: 0 }); }
  }
}
// ---------- glass walls: aluminium, a frosted band one can see feet and heads past ----------
function glassIn(B, w, o, box) {
  const n = Math.round((o.u1 - o.u0) / 1), wd = (o.u1 - o.u0) / n, ax = w.axis, b = (u0, u1, y0, y1, w0 = -.026, w1 = .026) => { B.wash = COL.frame; box(B, ax, w.at, u0, u1, y0, y1, w0, w1, 'trim', { round: .003 }); };
  b(o.u0, o.u1, 0, .06); b(o.u0, o.u1, H - .05, H); for (const [u, s] of [[o.u0, 1], [o.u1, -1]]) { b(Math.min(u, u + s * .045), Math.max(u, u + s * .045), .06, H - .05, -.06, .06); }
  for (let i = 1; i < n; i++) b(o.u0 + i * wd - .02, o.u0 + i * wd + .02, .06, H - .05);
  for (let i = 0; i < n; i++) { const a = o.u0 + i * wd + (i ? .02 : .045), c = o.u0 + (i + 1) * wd - (i < n - 1 ? .02 : .045), p = (u, y, d) => (ax === 'x' ? [u, y, w.at + d] : [w.at + d, y, u]), q = (mat, u0, u1, y0, y1, d, uv) => { const l = ax === 'x' ? u0 : u1, k = ax === 'x' ? u1 : u0; B.quad(mat, p(l, y0, d), p(k, y0, d), p(k, y1, d), p(l, y1, d), ax === 'x' ? [0, 0, 1] : [1, 0, 0], uv || [0, 0, 1, 0, 1, 1, 0, 1]); }; q('glass', a, c, .06, H - .05, 0, paneUv());
    const e = .004 + (i * 37 % 5) * .0012; q('film', a + e, (a + c) / 2 - .0006, .92, 1.52, .004); q('film', (a + c) / 2 + .0008, c - e, .92 + (i % 2) * .002, 1.52 + (i % 3) * .0015, .004); for (const y of [.86, 1.57]) q('film', a + e, c - e, y, y + .018, .004); }
}
// ---------- under the windows: cable trunking and radiators ----------
function trunking(B, W, box, socket, wash) {
  const run = (ax, u0, u1) => { wash(COL.plate, B); box(B, ax, 0, u0, u1, .705, .8, 0, .052, 'trim', { round: .004 }); wash(rgb(150, 148, 138), B); for (const y of [.7245, .779]) box(B, ax, 0, u0, u1, y, y + .0015, .052, .0526, 'trim', { round: 0 }); for (let u = u0 + .7; u < u1 - .3; u += 1.9) for (const k of [0, .09]) { wash(COL.plate, B); box(B, ax, 0, u + k - .036, u + k + .036, .727, .778, .052, .056, 'trim', { round: .002 }); wash(COL.dark, B); const c = ax === 'x' ? [u + k, .7525, .05] : [.05, .7525, u + k], e = [...c]; e[ax === 'x' ? 2 : 0] = .0568; B.cyl('trim', c, e, .0185, .0185, 12); } };
  run('x', .3, 16.9); run('z', .3, 11.3); run('x', 21.7, 25.9);
  const rad = (ax, c, L) => { const u0 = c - L / 2, u1 = c + L / 2, y0 = .13, y1 = .63, d0 = .035, d1 = .1, n = Math.round(L / .0333), p = (u, y, d) => (ax === 'x' ? [u, y, d] : [d, y, u]), s = ax === 'x' ? 1 : -1; wash(COL.rad, B);
    box(B, ax, 0, u0, u1, y0, y1, d0, d1 - .008, 'trim', { round: .006 }); for (let i = 0; i < n; i++) { const a = u0 + .02 + (L - .04) * i / n, st = (L - .04) / n, pr = [[0, -.008], [.3, 0], [.7, 0], [1, -.008]]; for (let j = 1; j < 4; j++) { const [t0, e0] = pr[j - 1], [t1, e1] = pr[j], A = a + t0 * st, C = a + t1 * st, sl = (e0 - e1) / (C - A), l = Math.hypot(1, sl), l0 = ax === 'x' ? A : C, l1 = ax === 'x' ? C : A, f0 = ax === 'x' ? e0 : e1, f1 = ax === 'x' ? e1 : e0; B.quad('trim', p(l0, y0 + .025, d1 + f0), p(l1, y0 + .025, d1 + f1), p(l1, y1 - .025, d1 + f1), p(l0, y1 - .025, d1 + f0), ax === 'x' ? [sl / l, 0, 1 / l] : [1 / l, 0, sl / l], [0, 0, .1, 0, .1, 1, 0, 1]); } } void s;
    wash(COL.dark, B); for (let u = u0 + .03; u < u1 - .03; u += .03) box(B, ax, 0, u, u + .012, y1 - .001, y1 + .0012, d0 + .012, d1 - .02, 'trim', { round: 0 });
    wash(COL.rad, B); const t = (u, y, d) => p(u, y, d); B.cyl('trim', t(u1 + .04, .012, .06), t(u1 + .04, .2, .06), .0075, .0075, 8); B.cyl('trim', t(u1 + .065, .012, .06), t(u1 + .065, .58, .06), .0075, .0075, 8); B.cyl('trim', t(u1 + .04, .19, .06), t(u1 - .01, .19, .06), .0075, .0075, 8); B.cyl('metal', t(u1 + .072, .58, .06), t(u1 - .01, .58, .06), .011, .011, 10); wash(COL.plate, B); B.cyl('trim', t(u1 + .035, .58, .055), t(u1 + .035, .58, .135), .021, .018, 14);
    W.solid(ax === 'x' ? { x0: u0, x1: u1 + .08, z0: 0, z1: .1, y0: 0, y1: .64, tag: 'radiator', m: 'paint', sight: false } : { z0: u0, z1: u1 + .08, x0: 0, x1: .1, y0: 0, y1: .64, tag: 'radiator', m: 'paint', sight: false }); };
  for (const [c, L] of [[2.6, 1.8], [6.7, 1.8], [10.7, 1.8], [14.7, 1.8], [23.8, 1.6]]) rad('x', c, L); for (const [c, L] of [[3, 2], [8, 2]]) rad('z', c, L);
}

// ---------- the suspended ceiling ----------
function ceilings(W, B, r, box) {
  const M = W.M, cells = [], S = .6, y = H + .007, lampAt = W.lamps, ventN = shared.uVent.value; let vents = 0; for (const v of ventN) v.set(0, 0, 0);
  const want = { office: { diff: [[4.4, 3.2], [12.6, 3.2], [4.4, 8.6], [12.6, 8.6]], exh: [[8.5, 5.7]], smoke: [[4.4, 5.8], [12.6, 5.8]], spk: [[8.5, 1.6], [8.5, 9.9]], ajar: [[15.9, 1.1]] }, hr: { diff: [[18.2, 4]], smoke: [[20.3, 1.4]] }, meeting: { diff: [[22.6, 2.6]], smoke: [[24.9, 2.6]] }, passage: { smoke: [[18.6, 5.8]], spk: [[24, 5.8]] }, boss: { diff: [[21.6, 9]], smoke: [[21.6, 7.6]] }, corridor: { exh: [[4.8, 12.46], [14.4, 12.46]], smoke: [[9.6, 12.46], [19.6, 12.46]], spk: [[21, 12.46]] }, kitchen: { exh: [[4.6, 16.2]], smoke: [[1.4, 16.2]] }, toilets: { exh: [[8.6, 16.2]] }, archive: { diff: [[14.2, 16]], smoke: [[11, 16.2]], gone: [[10.4, 18.2]] }, server: { diff: [[16.3, 15]], exh: [[18.6, 17.8]], smoke: [[17.5, 14.4]], gone: [[16.2, 18.4]] }, lobby: { diff: [[21, 16.2]], smoke: [[24.4, 16.2]], spk: [[22.7, 16.2]] }, exit: {} };
  const bars = (x0, x1, z0, z1) => { B.wash = COL.grid; B.box('trim', x0, x1, H, H + .026, z0, z1, { skip: 'y', round: 0 }); };
  for (const q of P.ROOMS) {
    const plain = q.id === 'exit', axis = (a, b) => { const L = b - a; let n = Math.floor(L / S), e = (L - n * S) / 2; if (e < .13 && e > .001) { n--; e += S / 2; } const out = [a]; for (let i = 0; i <= n; i++) out.push(a + e + i * S); if (b - out[out.length - 1] > .01) out.push(b); return out.filter((v, i) => !i || v - out[i - 1] > .005); }, X = axis(q.x0, q.x1), Z = axis(q.z0, q.z1), nx = X.length - 1, nz = Z.length - 1, use = new Array(nx * nz).fill(null), full = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && X[i + 1] - X[i] > .59 && Z[j + 1] - Z[j] > .59;
    for (const l of lampAt) { if (P.roomAt(l.x, l.z) !== q) continue; let best = 9, bi = 0, bj = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (full(i, j) && full(i + 1, j) && !use[i + j * nx]) { const d = Math.hypot(X[i + 1] - l.x, (Z[j] + Z[j + 1]) / 2 - l.z); if (d < best) { best = d; bi = i; bj = j; } } l.x = X[bi + 1]; l.z = (Z[bj] + Z[bj + 1]) / 2; use[bi + bj * nx] = 'lampL'; use[bi + 1 + bj * nx] = 'lampR'; }
    for (const [kind, list] of Object.entries(want[q.id])) for (const [x, z] of list) { let best = 9, k = -1; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (full(i, j) && !use[i + j * nx]) { const d = Math.hypot((X[i] + X[i + 1]) / 2 - x, (Z[j] + Z[j + 1]) / 2 - z); if (d < best) { best = d; k = i + j * nx; } } if (k >= 0) { use[k] = kind; } }
    // the grid: long rails along x, short ones between them; none across a lamp
    for (let j = 0; j <= nz; j++) { const z = Z[j], e = !j || j === nz; bars(X[0], X[nx], e && !j ? z : z - .012, e && j ? z : z + .012); }
    for (let i = 0; i <= nx; i++) { const e = !i || i === nx; let a = 0; for (let j = 0; j <= nz; j++) if (j === nz || !e && use[i - 1 + j * nx] === 'lampL') { if (j > a) bars(e && !i ? X[i] : X[i] - .012, e && i ? X[i] : X[i] + .012, Z[a], Z[j]); a = j + 1; } }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const u = use[i + j * nx], x0 = X[i], x1 = X[i + 1], z0 = Z[j], z1 = Z[j + 1], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (u?.startsWith('lamp')) continue;
      if (u === 'diff' || u === 'exh') { vent(B, cx, cz, u); if (vents < 16) ventN[vents++].set(cx, cz, u === 'exh' ? 1 : .8); continue; }
      const k = r(), v = plain ? 3 : k < .045 ? 10 + Math.floor(r() * 4) : k < .056 ? 14 : k < .11 ? 15 : Math.floor(r() * 10), t = { room: q.id, x: cx, z: cz, x0, x1, z0, z1, v, rot: plain ? 0 : Math.floor(r() * 4), on: u !== 'gone', dy: plain ? [0, 0, 0, 0] : [0, 0, 0, 0].map(() => (r() - .5) * .003) }; if (!plain && r() < .035) t.dy[Math.floor(r() * 4)] += .012 + r() * .02; if (u === 'ajar') { t.dy = [.075, .02, .0, .055]; t.dx = .11; t.dz = .06; } cells.push(t);
      if (u === 'smoke') { const at = [cx, H - .001, cz]; B.wash = COL.plate; B.lathe('trim', [[.0001, -.047], [.026, -.047], [.04, -.038], [.043, -.022], [.052, -.02], [.055, 0]], at, 26); B.wash = COL.dark; B.lathe('trim', [[.0405, -.034], [.0438, -.025]], at, 26); B.wash = rgb(190, 20, 14); B.box('trim', cx + .03, cx + .034, H - .046, H - .043, cz - .002, cz + .002, { round: 0 }); }
      if (u === 'spk') { B.wash = COL.plate; B.lathe('trim', [[.0001, -.006], [.082, -.006], [.09, -.01], [.1, -.008], [.104, 0]], [cx, H + .004, cz], 32); B.wash = COL.dark; for (let R = .012; R < .08; R += .0115) { const n = Math.round(R * 6.283 / .0125); for (let m = 0; m < n; m++) { const a = m / n * 6.283; B.box('trim', cx + Math.cos(a) * R - .002, cx + Math.cos(a) * R + .002, H - .0032, H - .001, cz + Math.sin(a) * R - .002, cz + Math.sin(a) * R + .002, { skip: 'yxXzZ', round: 0 }); } } }
      if (!u && !plain && full(i, j) && (i * 1 + 2) % 5 === 0 && (j + 2) % 5 === 0) sprinkler(B, cx, cz); }
  }
  // one mesh for all tiles; four corners each, so a single one can move
  const n = cells.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), ind = [];
  const put = (t, i) => { const e = .009, d = t.on ? t.dy : [9, 9, 9, 9], x = t.dx || 0, z = t.dz || 0; [[t.x0 + e, t.z0 + e], [t.x1 - e, t.z0 + e], [t.x1 - e, t.z1 - e], [t.x0 + e, t.z1 - e]].forEach(([a, b], k) => pos.set(t.on ? [a + x, y + d[k], b + z] : [t.x, y + 2, t.z], (i * 4 + k) * 3)); };
  cells.forEach((t, i) => { t.i = i; put(t, i); const w = (t.x1 - t.x0) / S, d = (t.z1 - t.z0) / S, a = (t.v % 4) / 4, b = Math.floor(t.v / 4) / 4, c = [[0, d], [w, d], [w, 0], [0, 0]].map(([p, q]) => { for (let k = 0; k < t.rot; k++) [p, q] = [q, 1 - p]; return [a + (.012 + p * .976) / 4, b + (.012 + q * .976) / 4]; }); for (let k = 0; k < 4; k++) { nor.set([0, -1, 0], (i * 4 + k) * 3); uv.set(c[k], (i * 4 + k) * 2); } ind.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ind); const m = new THREE.Mesh(g, M.tiles); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'static:tiles'; W.scene.add(m);
  W.tiles = { mesh: m, list: cells, at(x, z) { return cells.find(t => x >= t.x0 && x < t.x1 && z >= t.z0 && z < t.z1) || null; },
    // o: { on, dy: [four corners, metres up, in the order x0z0 x1z0 x1z1 x0z1], dx, dz }. Above it is dark and there is room for something
    set(t, o) { if (!t) return; t.was ||= { on: t.on, dy: t.dy, dx: t.dx, dz: t.dz }; Object.assign(t, o); put(t, t.i); g.attributes.position.needsUpdate = true; }, reset() { for (const t of cells) if (t.was) { Object.assign(t, t.was); t.was = null; put(t, t.i); } g.attributes.position.needsUpdate = true; } };
  // what is up there: the next floor's slab, ducts, trays of cable, hangers
  const Y = H + .62; flat(B, 'slab', -.1, 42.1, -.1, 19.1, Y, -1); for (const [x0, z0, x1, z1, R] of [[.4, 5.7, 25.6, 5.7, .16], [8.5, .5, 8.5, 18.6, .125], [15.9, .4, 15.9, 18.7, .1], [.4, 12.4, 25.8, 12.4, .14], [10.4, 13.6, 10.4, 18.8, .1], [16.2, 17.6, 19.2, 17.6, .12]]) { B.cyl('metal', [x0, H + .4, z0], [x1, H + .4, z1], R, R, 18); }
  B.wash = rgb(84, 82, 78); for (const [x0, x1, z0, z1] of [[.3, 25.8, 11.8, 12], [10.9, 11.1, 13.6, 18.9], [15.6, 15.8, 13.6, 18.9], [16, 16.2, .3, 11]]) { B.box('trim', x0, x1, H + .3, H + .31, z0, z1); for (let i = 0; i < 5; i++) { const o = .02 + i * .032; B.wash = [COL.dark, rgb(120, 118, 108), rgb(40, 60, 96), COL.dark, rgb(110, 40, 30)][i]; x1 - x0 > z1 - z0 ? B.box('trim', x0, x1, H + .31, H + .328, z0 + o, z0 + o + .02) : B.box('trim', x0 + o, x0 + o + .02, H + .31, H + .328, z0, z1); } B.wash = rgb(84, 82, 78); }
}
// supply: four nested cones; extract: a plate full of holes
function vent(B, x, z, kind) {
  const w = .288; B.wash = COL.plate; const ring = (R0, y0, R1, y1) => { for (let k = 0; k < 4; k++) { const c = Math.round(Math.cos(k * Math.PI / 2)), s = Math.round(Math.sin(k * Math.PI / 2)), p = (a, b, y) => [x + c * a - s * b, y, z + s * a + c * b], ny = R0 - R1, nr = y0 - y1, l = Math.hypot(ny, nr) || 1; B.quad('paintDoor', p(R0, -R0, y0), p(R0, R0, y0), p(R1, R1, y1), p(R1, -R1, y1), [c * nr / l, -Math.abs(ny) / l - .001, s * nr / l], [0, 0, 1, 0, 1, 1, 0, 1]); } };
  if (kind === 'diff') { ring(w, H + .004, w - .03, H + .004); for (let i = 0; i < 4; i++) { const R = w - .03 - i * .062; ring(R, H + .002, R - .057, H + .036); ring(R - .057, H + .036, R - .058, H + .05); } B.box('paintDoor', x - .02, x + .02, H + .01, H + .012, z - .02, z + .02); }
  else { ring(w, H + .004, w - .05, H + .004); B.wash = rgb(150, 147, 134); B.box('trim', x - w + .05, x + w - .05, H + .004, H + .006, z - w + .05, z + w - .05, { skip: 'y', round: 0 }); B.wash = COL.dark; const n = 17, st = (w - .06) * 2 / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = x - w + .06 + (i + .5) * st, b = z - w + .06 + (j + .5) * st; B.box('trim', a - .0075, a + .0075, H + .0032, H + .004, b - .0075, b + .0075, { skip: 'yxXzZ', round: 0 }); } }
  B.wash = rgb(66, 65, 61); B.box('trim', x - w, x + w, H + .09, H + .1, z - w, z + w, { skip: 'y', round: 0 });
}
function sprinkler(B, x, z) { const at = [x, H + .004, z]; B.lathe('metal', [[.006, -.012], [.024, -.009], [.036, -.002], [.038, 0]], at, 20); B.cyl('metal', [x, H, z], [x, H - .022, z], .008, .007, 10); for (const s of [-1, 1]) B.cyl('metal', [x + s * .012, H - .02, z], [x + s * .003, H - .05, z], .0022, .0022, 6); B.wash = rgb(150, 24, 18); B.cyl('trim', [x, H - .024, z], [x, H - .046, z], .0028, .0028, 7); B.lathe('metal', [[.0001, -.054], [.015, -.052], [.0155, -.05], [.0001, -.049]], [x, H, z], 14); }

// ---------- lamp covers: one draw for all of them ----------
function lamps(W) {
  const L = W.lamps, n = L.length, M = W.M, g = new THREE.PlaneGeometry(1.15, .555); g.rotateX(Math.PI / 2); const glow = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aGlow', glow); const m = new THREE.InstancedMesh(g, M.cover, n), q = new THREE.Matrix4(), B = new Batch(M); m.name = 'lamps'; m.receiveShadow = true; m.frustumCulled = false; B.wash = COL.grid;
  L.forEach((l, i) => { q.makeRotationY(l.zone !== 'exit' && l.seed > .5 ? Math.PI : 0).setPosition(l.x, H + .016, l.z); m.setMatrixAt(i, q); glow.setW(i, l.zone === 'exit' ? .1 : (l.seed * 7.31) % 1); for (const [a, b, c, d] of [[-.6, .6, -.3, -.275], [-.6, .6, .275, .3], [-.6, -.573, -.275, .275], [.573, .6, -.275, .275]]) B.box('trim', l.x + a, l.x + b, H - .003, H + .02, l.z + c, l.z + d, { skip: 'y', round: .003 });
    const paint = k => { l.shown = k; const s = 2.3 * k + .12 * Math.sqrt(k); glow.setXYZ(i, s * l.color[0], s * l.color[1], s * l.color[2]); glow.needsUpdate = true; }; l.glow = paint; paint(l.k); l.mesh = m; });
  for (const x of B.meshes()) W.scene.add(x); W.scene.add(m); W.parts.push({ update() { for (const l of L) if (l.shown !== l.k) l.glow(l.k); } });      // world.light() at once (rate 99) sets k without telling anybody
}

// ---------- doors ----------
const SWING = { boss: -1, toilets: -1, archive: -1, server: -1, last: -1 }, SEEN = new Set(['hr', 'meeting', 'server']);        // which way they open (into the room), and which have a slit of glass
function doors(W) {
  const M = W.M, list = Object.values(W.doors).filter(d => d.kind !== 'lift'), n = list.length, t = .038, w = .9 - 2 * t, h = DOOR_H - .036 - .006, th = .021, hx = w - .062, hy = 1.02;       // every leaf is the same size, so all doors are drawn at once
  const mat = new THREE.Matrix4(), one = V(1, 1, 1), qq = new THREE.Quaternion(), e = new THREE.Euler(), NONE = new THREE.Matrix4().makeScale(0, 0, 0), T = 2.1, inst = (B, key, count = n, cast = true) => { const m = new THREE.InstancedMesh(B.geometry(key), M[key], count); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; m.name = 'doors ' + key; for (let i = 0; i < count; i++) m.setMatrixAt(i, NONE); W.scene.add(m); return m; };
  const board = (B, x0, x1, y0, y1) => { const F = (z, s) => { const a = s > 0 ? x0 : x1, b = s > 0 ? x1 : x0; B.quad('leaf', [a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z], [0, 0, s], [a / T, y0 / T, b / T, y0 / T, b / T, y1 / T, a / T, y1 / T]); }; F(th, 1); F(-th, -1); for (const [x, s] of [[x0, -1], [x1, 1]]) { const z = s * th; B.quad('leaf', [x, y0, z], [x, y0, -z], [x, y1, -z], [x, y1, z], [s, 0, 0], [0, y0 / T, .02, y0 / T, .02, y1 / T, 0, y1 / T]); } for (const [y, s] of [[y1, 1], [y0, -1]]) { const z = s * th; B.quad('leaf', [x0, y, z], [x1, y, z], [x1, y, -z], [x0, y, -z], [0, s, 0], [0, 0, .4, 0, .4, .02, 0, .02]); } };
  // two leaves: whole, and with a slit of glass to look through
  const A = new Batch(M), S = new Batch(M), a = w - .27, b = w - .15, y0 = 1.2, y1 = 1.86; board(A, 0, w, 0, h); board(S, 0, a, 0, h); board(S, b, w, 0, h); board(S, a, b, 0, y0); board(S, a, b, y1, h); S.wash = COL.frame; for (const s of [-1, 1]) for (const [p, q, c, f] of [[a - .012, b + .012, y0 - .012, y0], [a - .012, b + .012, y1, y1 + .012], [a - .012, a, y0, y1], [b, b + .012, y0, y1]]) S.box('trim', p, q, c, f, s > 0 ? th : -th - .004, s > 0 ? th + .004 : -th); S.quad('glass', [a, y0, 0], [b, y0, 0], [b, y1, 0], [a, y1, 0], [0, 0, 1], paneUv());
  const I = new Batch(M); for (const s of [-1, 1]) { const z = s * th; I.cyl('metal', [hx, hy, z], [hx, hy, z + s * .007], .026, .025, 22); I.cyl('metal', [hx, hy - .072, z], [hx, hy - .072, z + s * .007], .026, .025, 22); I.box('metal', hx - .004, hx + .004, hy - .083, hy - .061, s > 0 ? z + .007 : z - .012, s > 0 ? z + .012 : z - .007); for (const y of [.22, 1.02, 1.82]) I.cyl('metal', [-.006, y, s * .02], [-.006, y + .09, s * .02], .0085, .0085, 10); }
  // the closer: a box on the leaf, two links to the frame. And the plate that takes the kicks. cs: which face it sits on
  const cx = .2, cz = th + .024, shut = s => { const K = new Batch(M); K.box('metal', .02, w - .02, .015, .24, -th - .0014, th + .0014, { round: 0 }); K.box('metal', .08, .33, h - .085, h - .025, s > 0 ? th : -th - .046, s > 0 ? th + .046 : -th, { round: .005 }); K.cyl('metal', [cx, h - .025, s * cz], [cx, h + .004, s * cz], .009, .009, 10); return K; };
  const lk = new Batch(M); lk.box('metal', 0, 1, -.006, .006, -.009, .009, { round: .002 }); const lv = new Batch(M); lv.cyl('metal', [0, 0, 0], [0, 0, .048], .0095, .0095, 14); lv.cyl('metal', [0, 0, .044], [-.03, 0, .05], .0095, .0095, 12); lv.cyl('metal', [-.028, 0, .05], [-.118, 0, .05], .0095, .0085, 12); lv.cyl('metal', [-.116, 0, .05], [-.124, 0, .03], .0085, .0075, 10);
  const whole = inst(A, 'leaf'), slitted = [inst(S, 'leaf'), inst(S, 'trim'), inst(S, 'glass', n, false)], iron = inst(I, 'metal'), closer = [inst(shut(-1), 'metal'), inst(shut(1), 'metal')], arm = inst(lk, 'metal', n * 2), lever = inst(lv, 'metal', n * 2), all = [whole, ...slitted, iron, ...closer, arm, lever];
  list.forEach((d, i) => {
    const sw = SWING[d.id] || 1, g = new THREE.Group(), X = d.axis === 'x', off = (X ? -sw : sw) * .034, base = X ? 0 : -Math.PI / 2, cs = -sw, hasC = d.id !== 'last' && d.id !== 'out'; g.name = 'door ' + d.id; g.position.set(X ? d.u0 + t : d.x + off, .006, X ? d.z + off : d.u0 + t); W.scene.add(g); d.leaf = g; d.tw = 0; d.width = w; d.hand = V();
    const P0 = V(), Fx = V(), D = V(), E = V(), ly = h + .012, L1 = .21, L2 = .27;
    // put everything that belongs to this door where the leaf is now (call it after moving d.leaf by hand)
    d.hung = () => { g.updateMatrixWorld(); const hide = !g.visible, at = g.matrixWorld; for (const m of SEEN.has(d.id) ? slitted : [whole]) m.setMatrixAt(i, hide ? NONE : at); iron.setMatrixAt(i, hide ? NONE : at); closer.forEach((m, k) => m.setMatrixAt(i, hide || !hasC || k !== (cs > 0 ? 1 : 0) ? NONE : at));
      for (const s of [0, 1]) { if (hide) { lever.setMatrixAt(i * 2 + s, NONE); continue; } qq.setFromEuler(e.set(s ? Math.PI : 0, 0, (s ? -1 : 1) * d.tw * .62, 'YXZ')); mat.compose(P0.set(hx, hy, (s ? -1 : 1) * th), qq, one); mat.premultiply(at); lever.setMatrixAt(i * 2 + s, mat); }
      if (!hasC || hide) { arm.setMatrixAt(i * 2, NONE); arm.setMatrixAt(i * 2 + 1, NONE); } else { P0.set(cx, ly, cs * cz).applyMatrix4(at); Fx.copy(g.position); Fx.y = P0.y; const u = X ? 'x' : 'z', v = X ? 'z' : 'x'; Fx[u] += .42; Fx[v] += (X ? -sw : sw) * .045; D.subVectors(Fx, P0); const L = Math.min(D.length(), L1 + L2 - .002), th0 = Math.atan2(-D.z, D.x), c = Math.acos(clamp((L1 * L1 + L * L - L2 * L2) / (2 * L1 * L), -1, 1)), an = th0 + c * sw; E.set(P0.x + Math.cos(an) * L1, P0.y, P0.z - Math.sin(an) * L1);
        const bar = (k, A, C) => { const dx = C.x - A.x, dz = C.z - A.z, l = Math.hypot(dx, dz); mat.compose(A, qq.setFromEuler(e.set(0, Math.atan2(-dz, dx), 0, 'YXZ')), Fx2.set(l, 1, 1)); arm.setMatrixAt(k, mat); }; bar(i * 2, P0, E); E.y += .006; Fx.y = E.y; bar(i * 2 + 1, E, Fx); }
      for (const m of all) m.instanceMatrix.needsUpdate = true; d.hand.set(hx, hy, 0).applyMatrix4(at); };
    d.paint = k => { const s = k * k * (3 - 2 * k); g.rotation.y = base + sw * s * 1.62; d.hung(); }; d.twist = k => { if (d.tw !== k) { d.tw = k; d.hung(); } }; d.paint(d.k);
  });
}
const Fx2 = V();

// ---------- lifts ----------
function lifts(W, B, sheet, wash) {
  const M = W.M, c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'), tex = canvasTexture(c); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; const led = M.led = new THREE.MeshStandardMaterial({ color: 0x0a0505, roughness: .25, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.6 }); led.name = 'led'; const text = ['7', '7'], draw = () => { x.fillStyle = '#000'; x.fillRect(0, 0, 256, 64); text.forEach((t, i) => { x.save(); x.beginPath(); x.rect(i * 128, 0, 128, 64); x.clip(); for (let k = 0; k < t.length; k++) glyph(x, i * 128 + 64 - t.length * 19 + k * 38 + 4, 8, t[k]); x.restore(); }); tex.needsUpdate = true; }; draw(); const carLight = M.car = new THREE.MeshStandardMaterial({ color: 0x8f9290, roughness: .4, emissive: 0xffe9c8, emissiveIntensity: 0 }); carLight.name = 'car'; const geo = [], cars = [];
  ['lift1', 'lift2'].forEach((id, i) => { const d = W.doors[id], z0 = 19, w = d.u1 - d.u0, mid = d.x; if (!d) return;
    // two leaves that part in the middle and go into the wall
    const L = new Batch(M); L.box('metal', 0, w / 2 + .012, 0, DOOR_H + .005, 0, .03, { grain: 1, round: .002 }); const gm = L.geometry('metal'), ls = [-1, 1].map(s => { const m = new THREE.Mesh(gm, M.metal); m.castShadow = m.receiveShadow = true; m.scale.x = s; m.name = 'lift leaf'; m.position.set(mid + s * .001, 0, z0 + .075 + (s > 0 ? .0005 : 0)); return m; }), g = new THREE.Group(); for (const m of ls) { if (m.scale.x < 0) { m.scale.x = 1; m.position.x = mid - w / 2 - .013; } g.add(m); } W.scene.add(g); d.leaf = g; const home = ls.map(m => m.position.x); d.paint = k => { const e = k * k * (3 - 2 * k) * (w / 2 - .02); ls[0].position.x = home[0] - e; ls[1].position.x = home[1] + e; }; d.paint(d.k);
    // the car: steel, a rail, a lamp that nobody has replaced
    const a = d.u0 - .12, b = d.u1 + .12, zf = 19.27, zb = 20.66, top = 2.28; flat(B, 'carFloor', a, b, 19.2, zb, -.002); face(B, 'carWall', 'x', zb, -1, a, b, 0, top); face(B, 'carWall', 'z', a, 1, zf, zb, 0, top); face(B, 'carWall', 'z', b, -1, zf, zb, 0, top); flat(B, 'carWall', a, b, zf, zb, top, -1); for (const [p, q] of [[a, d.u0], [d.u1, b]]) face(B, 'carWall', 'x', zf, 1, p, q, 0, top); face(B, 'carWall', 'x', zf, 1, d.u0, d.u1, DOOR_H, top);
    B.cyl('carWall', [a + .06, .92, zb - .05], [b - .06, .92, zb - .05], .018, .018, 12); wash(COL.dark, B); B.box('trim', b - .012, b, .85, 1.4, zf + .12, zf + .3, { skip: 'x' }); wash(COL.plate, B); for (let k = 0; k < 8; k++) B.cyl('trim', [b - .012, .93 + k * .055, zf + .21], [b - .017, .93 + k * .055, zf + .21], .014, .014, 14);
    const lp = new THREE.PlaneGeometry(.7, .5); lp.rotateX(Math.PI / 2); lp.translate(mid, top - .004, 19.95); cars.push(lp); W.solid({ x0: a - .2, x1: a, z0: 19.27, z1: zb, tag: 'wall' }); W.solid({ x0: b, x1: b + .2, z0: 19.27, z1: zb, tag: 'wall' }); W.solid({ x0: a - .2, x1: b + .2, z0: zb, z1: zb + .2, tag: 'wall' });
    // the display above
    wash(COL.dark, B); B.box('trim', mid - .1, mid + .1, 2.225, 2.325, 18.978, 19, { skip: 'z' }); const pl = new THREE.PlaneGeometry(.16, .08); pl.rotateY(Math.PI); pl.translate(mid, 2.275, 18.9775); { const u = pl.attributes.uv; for (let k = 0; k < 4; k++) u.setX(k, (u.getX(k) + i) / 2); } geo.push(pl); d.show = t => { t = String(t); if (text[i] !== t) { text[i] = t; draw(); } }; d.light = k => { carLight.emissiveIntensity = 2.2 * k; shared.uCar.value = k; };
  });
  const join = l => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(l.flatMap(q => [...q.attributes[k].array])), k === 'uv' ? 2 : 3)); g.setIndex(l.flatMap((q, i) => [...q.index.array].map(v => v + i * 4))); return g; };
  W.scene.add(new THREE.Mesh(join(geo), led), new THREE.Mesh(join(cars), carLight));
  // the call plate between them
  const u = 22.35; B.box('metal', u - .055, u + .055, .8, 1.03, 18.975, 18.986, { round: .002 }); for (const y of [.87, .96]) { wash(COL.alu, B); B.cyl('trim', [u, y, 18.976], [u, y, 18.97], .021, .02, 20); wash(rgb(70, 72, 72), B); B.cyl('trim', [u, y, 18.971], [u, y, 18.968], .015, .015, 18); }
}
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '', E: 'afged', H: 'fbgec', L: 'fed', P: 'abfge' };
function glyph(x, X, Y, t) { const s = { a: [4, 0, 18, 5], g: [4, 21, 18, 5], d: [4, 43, 18, 5], f: [0, 3, 5, 19], b: [21, 3, 5, 19], e: [0, 25, 5, 19], c: [21, 25, 5, 19] }; for (const k of 'abcdefg') { x.fillStyle = (SEG[t] ?? '').includes(k) ? '#ff2a16' : '#1c0503'; x.fillRect(X + s[k][0], Y + s[k][1], s[k][2], s[k][3]); } }

// ---------- outside: the city under its own mist, far below ----------
// Three rows of buildings stand at real distances, so they slide past each other when you walk along the windows.
function city(W) {
  const pos = [], uv = [], lay = [], ind = [], cx = 13, cz = 8, N = 96, ring = (R, y0, y1, v0, v1, l, rep) => { const o = pos.length / 3; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; for (const [y, v] of [[y0, v0], [y1, v1]]) { pos.push(cx + Math.sin(a) * R, y, cz + Math.cos(a) * R); uv.push(i / N * rep, v); lay.push(l); } } for (let i = 0; i < N; i++) { const a = o + i * 2; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); } };
  const v = i => { const [t, h] = CITY.rows[i]; return [1 - (t + h - 1) / CITY.h, 1 - (t + 1) / CITY.h]; }; ring(58, -24, -1, ...v(0), 0, 2); ring(88, -24, 6, ...v(1), 1, 2); ring(122, -24, 13, ...v(2), 2, 2); ring(132, -24, 90, 0, 1, 3, 1); { const o = pos.length / 3; pos.push(cx, -24, cz); uv.push(0, 0); lay.push(4); for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; pos.push(cx + Math.sin(a) * 132, -24, cz + Math.cos(a) * 132); uv.push(0, 0); lay.push(4); } for (let i = 1; i <= N; i++) ind.push(o, o + i, o + i + 1, o, o + i + 1, o + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLay', new THREE.Float32BufferAttribute(lay, 1)); g.setIndex(ind); const t = canvasTexture(W.assets.office.rooms.city, true, 4); t.wrapT = THREE.ClampToEdgeWrapping; t.premultiplyAlpha = false;
  const m = W.M.city = new THREE.ShaderMaterial({ uniforms: { tC: { value: t }, uT: { value: 0 }, uK: { value: 1 }, uNz: shared.uNz }, vertexShader: 'attribute float aLay; varying vec2 vU; varying float vL; varying vec3 vP; void main(){ vU = uv; vL = aLay; vP = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }',
    fragmentShader: /* glsl */`uniform sampler2D tC, uNz; uniform float uT, uK; varying vec2 vU; varying float vL; varying vec3 vP;
    void main(){ float l = floor(vL+.5), y = vP.y, a = vU.x*6.2831853/(l < 2.5 ? 2. : 1.); float n = texture2D(uNz, vec2(vU.x*2.+uT*.0007*(l+1.), y*.012+l*.3)).r, n2 = texture2D(uNz, vec2(vU.x*5.-uT*.0011, y*.03+l*.17)).r;
      vec3 low = vec3(.052,.040,.027), sky = mix(vec3(.026,.024,.022), vec3(.0075,.0085,.011), smoothstep(-6.,46.,y+n*14.)), mist = mix(low*1.25, sky, smoothstep(-24.,-2.,y+(n-.5)*9.)); vec3 c;   // sodium light held in the mist
      if(l > 3.5){ vec2 s = vP.xz*mat2(.94,.34,-.34,.94)/vec2(31.,22.), f = abs(fract(s)-.5), e = vec2(fract(s.x)-.5, fract(s.y*2.)-.5)*vec2(31.,11.); float g = texture2D(uNz, vP.xz*.006+uT*.0004).r; c = low*(.75+.7*g)+vec3(.10,.062,.026)*(exp(-dot(e,e)*.10)*1.1+exp(-f.x*f.x*900.)*.3*0.)*(.35+g)*step(.3, fract(floor(s.x)*.37+floor(s.y*2.)*.61)); c = mix(c, low*1.25, smoothstep(35.,75.,length(vP.xz-cameraPosition.xz))); }
      else if(l > 2.5) c = sky+low*.5*smoothstep(14.,-10.,y); else { vec4 t = texture2D(tC, vU); if(t.a < .5) discard; float far = l*.2, k = clamp(.34+far+.55*smoothstep(-6.,-23.,y+(n2-.5)*11.), 0., 1.); vec3 b = t.rgb; float lit = smoothstep(.12,.4,max(b.r,b.b)); c = mix(b*.35, mist, k)+b*lit*(1.-k*.72)*.95; }
      // the mast: red lamps, slow, not quite together
      vec2 q = vec2(0.); if(l > 1.5 && l < 3.5){ vec3 d = normalize(vP-vec3(${cx}.,0.,${cz}.)); float az = atan(d.x,d.z); for(int i = 0; i < 2; i++){ float A = i == 0 ? 2.72 : -2.05, top = i == 0 ? 30. : 17.; vec2 e = vec2((az-A)*125., y-top); float on = pow(.5+.5*sin(uT*(i == 0 ? 1.9 : 2.3)+float(i)*2.), 3.); c += vec3(1.,.07,.03)*(exp(-dot(e,e)*3.5)*2.4+exp(-length(e)*.75)*.10)*on; e.y += 15.; c += vec3(1.,.07,.03)*(exp(-dot(e,e)*5.)*.9+exp(-length(e)*.9)*.03); if(l > 2.5 && abs(e.x) < .22 && y < top) c *= .55; } }
      gl_FragColor = vec4(c*uK, 1.); }` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'city'; mesh.frustumCulled = false; mesh.renderOrder = 5; W.scene.add(mesh); W.parts.push({ update(dt, time) { m.uniforms.uT.value = time; } });
}
