// The double: you, or somebody who walks like you. First and mostly only a torch between the trees, one step behind your own.
// Rule: it looks for you with its light. Three seconds of that light on you, and the lamp clicks out: it runs at you now. The click never means anything else.
//    Get behind a trunk before it has seen your face, and when its light goes out stand still there: it runs past.
//
//   appear(x, z, { yaw, level, pose, lamp })   pose: 'stand' (torch on, held low), 'back' (turned away, torch on, dark against its own light), 'far' (torch on, looking about), 'light' (torch on you),
//                                               'dark' (no torch), 'peek' (half behind the nearest trunk, no torch), 'pen' (see `turned`)
//   hunt(pressure), leave(), despawn(), hear(), catch()      as every hunter. `mind`: 'walk' | 'search' | 'dark' | 'past'
//   ahead(a = 30, b = 45)     on the path that far before you, torch on, walking as you walk (also in the middle of a hunt, if nobody sees it done). true if there was room
//   along(side, off = 32)     the same, but beside you among the trees
//                             ahead(20, 26): close, its back to you, dark against its own light. It comes out from between the trunks, goes as you go, stops a step after you;
//                             after 4.5 s in the picture it goes behind a trunk and its light round the bend. false if there is nowhere to come from unseen
//   pass()                    the harmless one, once a night, which teaches the rule. Its lamp on you from 15-20 m ahead, in the picture, 1.5 s; click; 2.5 s of steps in the dark; it stops with a hand round a trunk
//                             between you and it, breathes, and its light comes on beyond it: it stands cut out in that for 3 s, turns and walks off. Without a trunk it runs past you at 1.7 m instead.
//                             Returns seconds, all of it. It goes by itself. After this one a click ends in a catch, or a trunk has saved you
//   lesson()                  the first lesson, right after the cabin. He places himself: do not appear() him. His lamp finds you from 25-30 m ahead between trunks, 1 s; click; 1.5 s black (your torch too);
//                             running steps cross the path 8 m ahead and go off through the wood; his light is on again, further off, on the other side, turned away; he goes. Nobody is caught, hunt(), pass(),
//                             intercept() and catch() do nothing meanwhile. Returns seconds, or false: no place in the picture now, ask again. `lessonOn` is true while it runs; at the end he is despawned
//   intercept()               for whoever runs: it is ahead of you on the path, its lamp on you 1.5 s, click, and it comes. false: no place for it now, ask again later. `runner` is true from its lamp until it has you or has missed
//   sight()                   { x, z, pose } for a first look at it: only its light, between trunks, some 28 m off
//   snuff                     0..1: how much of your torch is gone while it runs at you. Whoever owns the torch takes the larger of this and his own
//   vanish()                  goes behind a trunk with its light, gone. The click of the lamp is heard only before a run
//   ownLight                  true while it has you: the player's torch should be out, it lights itself from below
//   turned                    in the pen: false = its back to the glass, forehead almost on the far wall; set true and, once nobody looks, it stands at the glass, facing you
// Tells: spotted (its light has found you, 0..1), onDark(h), onPast(h), onSeen(h). Its lamp is G.beams.other.
import * as THREE from 'three';
import { Hunter } from './base.js';
import { fogged } from '../land.js';
import * as P from '../plan.js';
import { torchBody } from '../../player.js';
import { skinTexture, TRIPLANAR } from '../../alien-body.js';
import { Body, readParts, kit } from './guest.js';
const { V, S, SIDES, smooth, damp, rnd, diff, pick, arm, E, NOISE, AIR, OCC, VERT, FRAG, smoke, woolMaterial } = kit, { clamp, lerp, ss } = P, UP = V(0, 1, 0);
const LAMP = { angle: 0.42, color: 0xfff2e2, power: 70, distance: 60, decay: 1.6, penumbra: 0.9 }, DRAWN = 35, TELL = 2.9, LENS = { x: 0.22, y: 1.31 };                 // DRAWN: how far off your burning torch is noticed. TELL: seconds of light on you until it knows you
// ---------- looks ----------
// info.y: 0 wet jacket, 1 hand, 2 jeans, 3 the jumper the player wears, 4 boots, 6 zip, 7 head (uv.x: hair), 8 the camera on its chest
// light thrown back by whatever stands around, while it holds the lamp under its face: without it the face hangs there like a mask. 0 except in the catch
const NEAR = { value: 0 }, FILL = (k, rim = '1.', skin = '1.') => `#include <aomap_fragment>
  { vec3 fn = normalize(normal), fv = normalize(vViewPosition); float a = saturate(.45+.55*dot(fn, normalize(vec3(-.75, -.35, .55)))), r = pow(1.-saturate(dot(fn, fv)), 2.); reflectedLight.indirectDiffuse += ((diffuseColor.rgb+vec3(.010))*a*1.7*(${skin})+r*(${rim})*vec3(.050, .046, .042))*vec3(1., .90, .80)*uNear*${k.toFixed(2)}; }`;
function clothes() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide }); m.userData.red = { value: 0 }; m.userData.lamp = { value: new THREE.Vector4() };
  m.onBeforeCompile = s => {
    VERT(s); s.uniforms.tSkin = { value: skinTexture() }; s.uniforms.uRed = m.userData.red; s.uniforms.uLamp = m.userData.lamp; s.uniforms.uNear = NEAR;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG(0.55, 1, 1, 13) + `\nuniform sampler2D tSkin; uniform float uNear; float gEye = 0.; vec3 gEyeN = vec3(0., 0., 1.); uniform float uRed; uniform vec4 uLamp; ${TRIPLANAR}\nvec3 gWarm = vec3(0.); float gSpec = 0.;`).replace('#include <color_fragment>', `
      float mt = floor(vI.y*12.75+.5), n1 = gn(vR*38.), n2 = gn(vR*140.), n3 = gn(vR*430.), px = length(fwidth(vR)); vec3 c, nr = normalize(cross(dFdx(vR), dFdy(vR))); gOcc = vI.x;
      if (mt < .5) { // a rain jacket, dark, soaked at the shoulders
        c = mix(vec3(.0125, .0145, .0152), vec3(.0165, .0182, .0176), n1); float dry = smoothstep(.25, .95, gn(vR*vec3(9., 5., 9.)+4.))*smoothstep(1.40, 1.15, vR.y); c = mix(c, vec3(.024, .026, .024), dry*.6); c *= .82+.3*n3; c = mix(c, vec3(.030, .023, .016), smoothstep(.5, .9, gn(vR*17.+8.))*.3*smoothstep(1.1, .8, vR.y));
        gRough = mix(.44, .62, max(dry, n2*.5)); gBump = (vec3(gn(vR*70.), gn(vR*70.+9.), gn(vR*70.+17.))-.5)*.28+(vec3(n3, gn(vR*430.+9.), gn(vR*430.+17.))-.5)*.4; }
      else if (mt < 1.5) { // cold hands
        vec4 k = relief(tSkin, vR*20., nr), k2 = relief(tSkin, vR*8.+.3, nr); c = mix(vec3(.265, .165, .120), vec3(.43, .30, .23), n1); c = mix(c, vec3(.42, .16, .12), .45*smoothstep(.5, .8, gn(vR*52.+4.))); c *= mix(.6, 1.12, smoothstep(.2, .6, k.w))*mix(.7, 1.1, smoothstep(.25, .65, k2.w)); c = mix(c, vec3(.05, .033, .022), .5*smoothstep(.45, .75, gn(vR*48.+7.)));
        c = mix(c, vec3(.42, .29, .22), vG.x*.8); gRough = mix(.58, .34, vG.x); gBump = (k.xyz*.7+k2.xyz*.8)*1.4; c *= .6; c = mix(c, vec3(.010, .008, .007), step(.004, uNear)); }      // behind the lamp in your eyes a hand is only a shape
      else if (mt < 2.5) { // jeans, wet to the thigh
        float wet = smoothstep(.72, .48, vR.y+.12*(n1-.5)), worn = smoothstep(.55, 1., cos((vG.x-.5)*6.283))*(exp(-pow((vR.y-.74)/.13, 2.))+.9*exp(-pow((vR.y-.49)/.055, 2.))), tw = .5+.5*sin((vG.x*620.+vR.y*2600.)); tw = mix(tw, .5, smoothstep(.0008, .0024, px));
        c = mix(vec3(.020, .025, .034), vec3(.062, .072, .084), clamp(worn*.8+.25*n2-.05, 0., 1.)); c *= .62+.5*tw+.25*(n3-.5); c *= mix(1., .42, wet); c = mix(c, vec3(.050, .037, .025)*(.6+.8*n2), smoothstep(.34, .10, vR.y+.10*(n1-.5))*.6);
        { float a = abs(abs(vG.x-.5)-.25)*.36; float seam = smoothstep(.0045, .0020, a); c *= 1.-.45*seam; gBump += vec3(0., 0., 0.)+vec3(seam*.4); }
        gRough = mix(.88, .55, wet); gBump += (vec3(gn(vR*110.), gn(vR*110.+9.), gn(vR*110.+17.))-.5)*.7; }
      else if (mt < 3.5) { // the player's own sleeve: heathered yarn, two pale bands above a ribbed cuff
        float along = vG.y*.6, x = vG.x*48., f = fract(x)-.5, t = abs(f)*4.-1., y = along/.0050+abs(f)*1.25, st = (.5+.5*cos(6.28318*y))*(1.-t*t)*.75+.25*(1.-t*t), rib = 1.-smoothstep(.052, .055, along), k = 1.-smoothstep(.0012, .0032, px); st = mix(st, .5+.5*cos(vG.x*220.), rib);
        c = mix(vec3(.175, .170, .158), vec3(.300, .285, .255), gn(vec3(floor(x)*1.7, floor(y)*1.7, 3.))*.6*k+.3*(1.-k)+.4*n1); c = mix(c, vec3(.46, .43, .37), smoothstep(.62, .8, n3)*.3);
        c = mix(c, vec3(.56, .51, .42), (step(.090, along)*step(along, .1035)+step(.112, along)*step(along, .117))*.85); c = mix(c, vec3(.115, .108, .100), rib*.55); c = mix(c, vec3(.075, .052, .034), smoothstep(.5, .72, gn(vR*36.+2.))*.45); c *= .42*mix(.62, 1.1, mix(.7, st, k))*mix(1., .55, smoothstep(1.28, 1.42, vR.y+.05*n1));   // soaked at the shoulder
        gRough = .95; gBump += vec3(sign(f)*t*.7, .8*sin(6.28318*y)*(1.-t*t), 0.)*k*(1.-rib)*.8+(vec3(gn(vR*260.), gn(vR*260.+9.), n3)-.5)*.7; }
      else if (mt < 4.5) { float sole = step(vR.y, .030), mud = smoothstep(.30, .62, n1*.5+gn(vR*17.+3.)*.5+smoothstep(.09, .02, vR.y)*.35); c = mix(vec3(.024, .017, .012)*(.6+.7*n2), vec3(.018, .017, .016), sole); c = mix(c, vec3(.022, .017, .012)*(.55+.8*n2), mud*.85); gRough = mix(.46, .92, mud); gBump += (vec3(n2, n3, n1)-.5)*1.1; }
      else if (mt < 6.5) { c = vec3(.20, .20, .19)*(.4+.8*step(.5, fract(vR.y*170.))); gRough = .4; }
      else if (mt < 7.5) { // the face: skin somebody remembers. Two wet eyes, wide awake
        vec3 p = vR; float ax = abs(p.x), front = smoothstep(.02, .05, p.z); vec4 k = relief(tSkin, p*26., nr), k2 = relief(tSkin, p*11.+.4, nr), k3 = relief(tSkin, p*4.6+.7, nr);
        c = mix(vec3(.205, .128, .096), vec3(.330, .225, .172), smoothstep(.25, .75, gn(p*24.+1.5)*.55+n2*.45)); c = mix(c, vec3(.300, .215, .140), .45*smoothstep(.5, .8, gn(p*16.+9.)));      // uneven, tired
        float cold = exp(-dot((p-vec3(0., 1.609, .112))*vec3(1., 1.2, .8), (p-vec3(0., 1.609, .112))*vec3(1., 1.2, .8))*2000.)+.6*exp(-pow((ax-.047)/.017, 2.)-pow((p.y-1.608)/.019, 2.))*front+.8*smoothstep(.074, .082, ax); c = mix(c, vec3(.42, .130, .095), clamp(cold, 0., 1.)*(.45+.30*gn(p*60.)));
        float eye = exp(-pow((ax-.0295)/.0195, 2.)-pow((p.y-1.650)/.0130, 2.))*front; c = mix(c, vec3(.165, .092, .092), eye*.40); { float v = 1.-abs(gn(vec3(p.x*85., p.y*140., 2.))*2.-1.); c = mix(c, vec3(.10, .065, .095), eye*pow(v, 5.)*.7); } c = mix(c, vec3(.15, .088, .080), .5*exp(-pow((ax-.031)/.017, 2.)-pow((p.y-1.632)/.0065, 2.))*front);
        float brow = smoothstep(.0088, .0025, abs(p.y-1.6725-.0010*sin((ax-.012)*58.)+.13*max(ax-.043, 0.)+.004*(gn(p*90.)-.5)))*smoothstep(.006, .022, ax+.003*(n3-.5))*smoothstep(.058, .026, ax)*front; c = mix(c, vec3(.040, .028, .020), brow*smoothstep(.38, .62, gn(vec3((p.x+p.y*sign(p.x)*.8)*640., p.y*170., 5.))*.35+.50*brow));
        float beard = smoothstep(1.596, 1.578, p.y-.55*max(ax-.036, 0.))*smoothstep(1.500, 1.522, p.y)*smoothstep(-.03, 0., p.z)*(1.-.7*smoothstep(.012, .004, abs(p.y-1.572))*smoothstep(.040, .030, ax)*0.); beard *= .55+.45*gn(p*42.+3.); c = mix(c, vec3(.066, .052, .047), beard*(.16+.72*smoothstep(.54, .72, gn(p*vec3(1000., 760., 1000.)))));
        float lp = smoothstep(.0095, .0045, abs(p.y-1.5615+ax*.05))*smoothstep(.0290, .0225, ax)*front; c = mix(c, vec3(.205, .088, .072)*(.7+.6*n2), lp*.72); c *= 1.-.72*smoothstep(.0014, .0004, abs(p.y-1.5628+ax*.05+.0006*sin(p.x*210.)))*smoothstep(.0290, .0240, ax)*front;
        c *= mix(.84, 1.04, smoothstep(.22, .60, k.w))*mix(.90, 1.04, smoothstep(.25, .65, k2.w)); c = mix(c, vec3(.36, .150, .120), .42*smoothstep(.45, .75, gn(p*19.+3.))*front); { float rim = exp(-pow((ax-.0295)/.0240, 2.)-pow((p.y-1.6415)/.0060, 2.))+.7*exp(-pow((ax-.0295)/.0230, 2.)-pow((p.y-1.6605)/.0050, 2.)); c = mix(c, vec3(.40, .115, .095), .62*min(rim, 1.)*front); } c = mix(c, vec3(.085, .045, .033), .40*smoothstep(.76, .88, gn(p*150.+21.))*smoothstep(.45, .6, gn(p*30.+2.))); c = mix(c, vec3(.030, .020, .014), .40*smoothstep(.60, .85, gn(p*33.+6.)));
        float hr = smoothstep(.30, .70, vG.x+.35*(n3-.5)); c = mix(c, vec3(.012, .009, .006), hr); float wet = smoothstep(.40, .62, gn(p*vec3(30., 13., 30.)+12.)), drop = smoothstep(.735, .80, gn(p*vec3(260., 200., 260.)))*wet*(1.-smoothstep(.00025, .0008, px));
        gRough = mix(mix(.40, .50, n1), .22, wet*.8); gRough = mix(gRough, .10, drop); gRough = mix(gRough, .5, hr); gBump = (k.xyz*.34+k2.xyz*.16)*(1.-.75*eye)+(vec3(n3, gn(vR*430.+9.), gn(vR*430.+17.))-.5)*.16; { vec3 h = p*vec3(260., 200., 260.); float g0 = gn(h); gBump += vec3(gn(h+vec3(.35, 0., 0.))-g0, gn(h+vec3(0., .35, 0.))-g0, gn(h+vec3(0., 0., .35))-g0)*-7.*drop; }
        gSpec = 1.; gWarm = vec3(.16, .034, .016)*(1.-hr);
        { // an eye: almond opening, a ball behind it, lids that cast a little shade on it
          vec2 e = vec2(ax-.0310, p.y-1.6500); e.y -= .06*e.x; float x = e.x/.0150, w = max(0., 1.-x*x), up = .0074*pow(w, .60), lo = -.0054*pow(w, .78), aa = max(px*.8, .00025), open = smoothstep(-aa, aa, up-e.y)*smoothstep(-aa, aa, e.y-lo)*step(abs(x), 1.)*front;
          float lash = smoothstep(.0016, .0002, abs(e.y-up-.0004))*step(abs(x), 1.02)*front, fold = smoothstep(.0011, .0002, abs(e.y-up-.0036-.0010*w))*smoothstep(1.05, .7, abs(x))*front; c = mix(c, vec3(.018, .011, .009), max(lash*.88, fold*.45)); c = mix(c, vec3(.23, .085, .070), smoothstep(.0014, .0003, abs(e.y-lo+.0005))*step(abs(x), 1.)*front*.7);
          vec2 g = e-vec2(0., .0006); float ir = length(g), an = atan(g.y, g.x), iris = smoothstep(.0063, .0057, ir); vec3 b = mix(vec3(.50, .45, .42), vec3(.40, .19, .15), smoothstep(.45, 1., abs(x))*.7+.25*pow(1.-abs(gn(vec3(p.x*420., p.y*700., 3.))*2.-1.), 5.));
          vec3 ic = mix(vec3(.022, .025, .024), vec3(.075, .082, .072), smoothstep(.0030, .0052, ir)*(.45+.75*gn(vec3(an*7., ir*500., 2.)))); ic *= 1.-.75*smoothstep(.0050, .0062, ir); b = mix(b, ic, iris); b = mix(b, vec3(.002), smoothstep(.0033, .0028, ir));
          b *= mix(.34, 1., smoothstep(.0002, .0042, up-e.y))*mix(.7, 1., smoothstep(.0, .0016, e.y-lo)); c = mix(c, b, open); gEye = open; gEyeN = normalize(vec3(e.x*sign(p.x)*62., e.y*62., 1.)); gBump *= 1.-open; gRough = mix(gRough, .06, open); gOcc = mix(gOcc, 1., open); gWarm *= 1.-open; } }
      else { vec2 q = (vG-.5)*.1; float r = length(q-vec2(0., .012)); c = vec3(.016); c = mix(c, vec3(.05, .055, .06), smoothstep(.0135, .0125, r)*smoothstep(.0095, .0105, r)); if (r < .0095) c = vec3(.004); c = mix(c, vec3(.16), step(abs(q.y+.012), .0045)*step(abs(q.x), .012)*step(.35, n3)*.5); gRough = r < .0095 ? .08 : .5; }
      if (mt > .5 && mt < 1.5 || mt > 6.5 && mt < 7.5) c *= mix(1., .42, smoothstep(1.1, 2.8, length(vViewPosition)));      // pale skin burns out in a torch
      diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal+vGM*gBump*.5); if (gEye > 0.) normal = normalize(mix(normal, normalize(vGM*gEyeN), gEye));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (mt > 7.5) { vec2 q = (vG-.5)*.1-vec2(.013, .028); totalEmissiveRadiance += vec3(1., .03, .015)*uRed*(smoothstep(.0022, .0014, length(q))*3.+.02*exp(-dot(q, q)*6e4)); }')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nvec3 spec0 = reflectedLight.directSpecular;' + OCC.replace('#include <lights_fragment_end>', '') + `
{ float vd = length(vViewPosition), a = mix(.30, 1., smoothstep(1., 5.5, vd)); vec3 q = spec0*a*gSpec*gOcc*.9; q /= 1.+dot(q, vec3(.3, .6, .1))*1.6; reflectedLight.directSpecular = max(reflectedLight.directSpecular*mix(.30, 1., gSpec), q);   // wet skin shines, as nothing else on it does
  vec3 l = uLamp.xyz+vViewPosition; float d2 = dot(l, l); reflectedLight.directDiffuse += diffuseColor.rgb*vec3(1., .93, .84)*uLamp.w*gOcc*.016/(d2+.0025)*(.25+.75*saturate(dot(normal, l/sqrt(d2)))); }   // what the lamp spills back on the hand and the sleeve
\n{ float ed = pow(1.-saturate(dot(normal, normalize(vViewPosition))), 3.); vec3 lt = reflectedLight.directDiffuse+reflectedLight.indirectDiffuse; if (mt > 2.5 && mt < 3.5) reflectedLight.directDiffuse += lt*ed*.3; reflectedLight.directDiffuse += dot(lt, vec3(.4))*ed*gWarm*2.+dot(lt, vec3(.33))*gWarm*.35;
  if (mt > .5 && mt < 1.5) { reflectedLight.directDiffuse *= 1.-step(.004, uNear); reflectedLight.directSpecular *= 1.-step(.004, uNear); } if (mt > 2.5 && mt < 3.5) { reflectedLight.directDiffuse *= 1.-.92*step(.004, uNear); reflectedLight.directSpecular *= 1.-step(.004, uNear); }      // its hand is nearer than its face and must not outshine it
  if (gEye > 0.) { vec3 l = normalize(uLamp.xyz+vViewPosition), h = normalize(l*.27+normalize(vViewPosition)); reflectedLight.directSpecular *= 1.-.8*gEye; reflectedLight.directSpecular += vec3(1., .95, .86)*gEye*min(uLamp.w, 1.)*(min(uNear*12., 1.)*GLINT*smoothstep(.9968, .9988, dot(normal, h))); } }`.replace('GLINT', '4.5')).replace('#include <aomap_fragment>', FILL(1, 'mt > 6.5 && mt < 7.5 ? .35+1.1*pow(n2, 2.)*smoothstep(.2, .7, gn(vR*vec3(240., 60., 240.))) : mt > .5 && mt < 1.5 ? .08 : 1.', 'mt > 6.5 && mt < 7.5 ? mix(2.6, .9, gEye) : mt > .5 && mt < 1.5 ? .04 : mt > 2.5 && mt < 3.5 ? .06 : 1.'));
  };
  m.customProgramCacheKey = () => 'double-clothes'; return m;
}
const HAIR = 'diffuseColor.rgb = mix(vec3(.040, .027, .017), vec3(.013, .009, .006), rn)*mix(.25, 1.6, smoothstep(.02, .80, wl.r)); gOcc = vI.x*mix(.5, 1., wl.b);';

// What a lamp does to the camera when it looks into it: a hard point, a soft bloom, a few streaks. Drawn over everything; whether anything stands between is asked of the world.
function glare() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uP: { value: V() }, uK: { value: 0 }, uS: { value: 0.1 }, uA: { value: 1 }, uT: { value: 0 }, uC: { value: new THREE.Color(1, 0.94, 0.84) }, uD: { value: 0.01 } },
    vertexShader: 'uniform vec3 uP; uniform float uS, uA; varying vec2 u; void main(){ u = position.xy; vec4 p = projectionMatrix*viewMatrix*vec4(uP, 1.); p.xy += position.xy*vec2(uS/uA, uS)*p.w; gl_Position = p; }',
    fragmentShader: NOISE + `uniform float uK, uT, uD; uniform vec3 uC; varying vec2 u; void main(){ float r = length(u); if (r > 1.) discard; float a = atan(u.y, u.x), st = pow(.5+.5*sin(a*3.+1.3), 6.)*.6+pow(.5+.5*sin(a*5.+4.+uT), 9.)*.4, f = 1.-r; f *= f;
      float core = exp(-r*r/(uD*uD)), m = .25+3.*pow(gn(vec3(u*vec2(3.2, 2.2)+uT, uT*.7+3.))*.6+gn(vec3(u*8.-uT, 7.))*.4, 1.8), halo = .020/(r+.014)*f*f*m, ray = st*.05/(r+.03)*f*f; gl_FragColor = vec4(uC*uK*(core*7.+halo*.27+ray*.08), 1.); }` }));
  m.frustumCulled = false; m.renderOrder = 60; m.castShadow = false; m.visible = false; m.raycast = () => {}; return m;
}

// ---------- body ----------
// carry: the lamp beside the shoulder, as you hold yours. o: out from the shoulder, y, z
const STAND = () => ({ drop: 0.035, sx: 0, sz: 0, lean: 0.07, bend: 0.20, twist: 0, side: 0, hyaw: 0, roll: 0, pitch: 0.10, yaw: 0, look: 1, kneel: 0, ky: 0.34, kz: -0.36, fL: [0.105, 0.04, 0.14], fR: [-0.105, -0.03, -0.16], L: arm(0.035, -0.545, 0.085, { curl: 0.55, e: 0.12 }), R: arm(0.04, -0.55, 0.055, { curl: 0.60, e: 0.1 }) });
const HELD = () => arm(0.05, -0.1, 0.25, { ww: 1, curl: 1.16, e: 0.75 });
class Walker extends Body {
  build({ meta, buf, wool }, list) {
    const geo = readParts({ meta, buf }, ['solid', 'fur'], this.rest.head), mk = (k, mat) => { const s = new THREE.SkinnedMesh(geo[k], fogged(mat)); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; this.group.add(s); return s; };
    this.solid = mk('solid', this.cloth_ = clothes()); this.solid.add(this.b.hips); this.solid.updateMatrixWorld(true); const sk = new THREE.Skeleton(list); this.solid.bind(sk); const hm = woolMaterial(wool, HAIR, 'double-hair'), ob = hm.onBeforeCompile; hm.onBeforeCompile = (s, r) => { ob(s, r); s.uniforms.uNear = NEAR; s.fragmentShader = 'uniform float uNear;\n' + s.fragmentShader.replace('#include <aomap_fragment>', FILL(3.5, '.8*gOcc')); }; this.fur = mk('fur', hm); this.fur.bind(sk, this.solid.bindMatrix);
  }
  // a tired walk, and the run of somebody who is afraid of nothing any more
  walk(v) { const r = clamp((v - 2.3) / 1.6); return { L: lerp(0.22 + 0.33 * Math.min(v, 2.2), 0.52 + 0.165 * Math.min(v, 6.5), r), duty: lerp(lerp(0.68, 0.56, clamp(v / 2)), 0.235, r), lift: () => lerp(0.045 + 0.02 * v, 0.20, r), land: () => lerp(0.12 + v * 0.09, 0.33, r) }; }
  cloth() {}
}

export class Double extends Hunter {
  static load(out) {
    const o = out.double = {}, A = 'assets/woods/double-', tl = new THREE.TextureLoader();
    return [async () => { o.meta = await (await fetch(A + 'body.json')).json(); }, async () => { o.buf = await (await fetch(A + 'body.bin')).arrayBuffer(); }, async () => { const t = o.wool = await tl.loadAsync('assets/woods/guest-wool.webp'); t.anisotropy = 8; }];
  }
  get grabTime() { return 0.75; }
  get ownLight() { return this.state === 'grab'; }
  constructor(scene, assets, world) {
    super(scene, assets, world, 'double'); const B = this.body = new Walker(assets.woods.double); this.group.add(B.group); B.groundAt = (x, z) => world.groundAt(x, z, this.pos.level); B.onStep = (p, v) => this.stepped(p, v);
    this.smoke = smoke(); this.group.add(this.smoke.m); this.glare = glare(); scene.add(this.glare); const T = this.torch = torchBody(); T.traverse(m => { if (m.isMesh) { fogged(m.material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } }); this.group.add(T);
    this.lens = V(); this.dir = V(0, 0, 1); this.goalP = V(); this.mark = { x: 0, z: 0 }; this.echo = []; this.reset();
  }
  reset() {
    this.echo.length = 0; for (const [k, v] of Object.entries({ mind: 'walk', lamp: false, turned: false, _tu: false, escort: null, spotted: 0, onYou: 0, seenT: 0, lostT: 99, nextLook: rnd(5, 9), T: 0, gaze: null, gazeT: 0, stopT: 0, side: 0, off: 30, pace: 0, stuck: 0, unseen: 9, vis: 0, held: false, leaving: 0, dirG: null, t0: 0, breathT: 1, sx: 0, sz: 0, err: 0, hush: 0, near: 99, idle: 0, own: 0, wait: 7, jolt: 0, everSeen: false, came: false, still: false, teach: false, bright: false, times: 0, shownT: 0, fade: 0, tries: 0, snuff: 0, tree: null, stage_: null, doubt: 0, runner: false, seenPast: 0, walkTo: null, beat: null, beats: 0, hold: null, L: null })) this[k] = v;
    this.aim = { y: this.yaw, p: -0.12, vy: 0, vp: 0 }; delete this.pos.way;
  }
  place() { const p = this.pos, B = this.body; if (B) { B.x = p.x; B.y = p.y; B.z = p.z; B.yaw = this.yaw; } }
  setHead() { const f = this.body.face; this.body.out(f.x, f.y, f.z, this.head); }
  sound(n, o) { return this.world.G?.audio?.play(n, o); }
  // the run in the dark is one recording of three seconds, carried along; not lost = it still knows where you are
  treads(on, dt = 0) { if (!on) { this.ran?.stop?.(); this.ran = null; this.ranT = 0; return; } if ((this.ranT -= dt) <= 0) { this.ranT = 3.05; this.ran = this.sound('run_other', { pos: { ...this.at_() } }) || null; } else this.ran?.move?.(this.at_()); }
  at_() { const q = this.pos, a = this._at ||= V(); return a.set(q.x, q.y + 0.1, q.z); }
  get other() { const b = this.world.G?.beams; return b && (b.other || b.sky); }
  click(on, quiet) { if (this.lamp === on) return; this.lamp = on; if (!quiet) this.sound('torch_click', { pos: this.lens.clone(), gain: 1.5, rate: on ? 1 : 0.92 }); this.other?.set(on ? 1 : 0, 40); }

  // ---------- from outside ----------
  appear(x, z, o = {}) {
    this.reset(); super.appear(x, z, o); const n = this.pose; if (n === 'back' && o.yaw === undefined) this.yaw += Math.PI;
    if (n === 'pen') { const c = this.cell = P.PENS.find(c => x > c.x0 - 0.1 && x < c.x1 + 0.1) || { x0: x - 1, x1: x + 1, z0: z - 1.2, z1: z + 1.1 }; this.pos.x = (c.x0 + c.x1) / 2 - 0.35; this.pos.z = c.z1 - 0.24; this.yaw = 0.05; } this.body.group.traverse(m => { if (m.isMesh) m.receiveShadow = n !== 'pen'; });
    if (n === 'peek') this.hideBy(x, z); else if (n !== 'pen') this.settle(); this.pos.y = this.world.groundAt(this.pos.x, this.pos.z, this.pos.level); this.aim.y = this.yaw; this.place(); const w = this.stance(n); this.body.snap(w); this.setHead(); this.carry(0); this.lamp = false; if (o.lamp ?? !(n === 'dark' || n === 'pen' || n === 'peek' || this.pos.level === -1)) { this.click(true, true); } this.body.snap(w); this.carry(0); return this;
  }
  stance(n) {
    const w = STAND(), b = Math.sin((this.age || 0) * 1.45), z = Math.sin((this.age || 0) * 0.33); if (n !== 'pen') Object.assign(w, { sx: 0.034 + 0.007 * z, side: -0.045, hyaw: 0.10, twist: -0.06, roll: 0.05 + 0.015 * z, bend: 0.20 + 0.016 * b, drop: 0.022, fL: [0.075, 0.00, 0.10], fR: [-0.115, 0.06, -0.28] }); if (n === 'pen') Object.assign(w, this._tu ? { lean: 0.0, bend: 0.04, pitch: 0, look: 1, L: arm(0.05, -0.55, 0.0, { curl: 0.3 }), R: arm(0.05, -0.55, 0.0, { curl: 0.3 }) } : { lean: 0.10, bend: 0.10, pitch: 0.30, look: 0, fL: [0.09, 0, 0], fR: [-0.09, 0, 0] });
    if (n === 'back' || n === 'dark') w.look = n === 'dark' ? 1 : 0; if (n === 'peek') Object.assign(w, { side: -0.10 * (this.k || 1), roll: -0.12 * (this.k || 1) }); return w;
  }
  // not inside a stone
  bad(x, z) { const y = this.world.groundAt(x, z); for (const c of this.world.around(x - 0.32, z - 0.32, x + 0.32, z + 0.32)) if (c.solid && c.x1 > x - 0.3 && c.x0 < x + 0.3 && c.z1 > z - 0.3 && c.z0 < z + 0.3 && c.y1 > y + 0.4 && c.y0 < y + 1.8) return true; return false; }
  settle() { const q = this.pos; if (q.level !== 0 || !this.bad(q.x, q.z)) return; for (let i = 1; i < 60; i++) { const a = i * 2.4, r = 0.32 * Math.sqrt(i) * 1.3, x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r; if (!this.bad(x, z)) { q.x = x; q.z = z; q.y = this.world.groundAt(x, z); return; } } }
  // to the far side of whatever holds it up, if nobody can see either side
  hop(G, X, Z, far) { const q = this.pos; const p = G.player, dark = !p.torchOn || this.snuff > 0.7 || this.near > 17; if (q.level !== 0 || this.near < 3.2 || !dark && this.seenBy(G, this.head, 40)) return false; for (let r = 0.7; r < Math.min(4, far - 1.5); r += 0.3) { const x = q.x + X * r, z = q.z + Z * r; if (this.bad(x, z) || P.inCabin(x, z, 0.5)) continue; if (!dark && this.seenBy(G, { x, y: this.world.groundAt(x, z) + 1.6, z }, 40)) return false; q.x = x; q.z = z; q.y = this.world.groundAt(x, z); delete q.way; this.place(); this.body.snap(); return true; } return false; }
  hunt(p) { if (this.lessonOn) return this; const was = this.state; super.hunt(p); if (this.state === 'hunt' && was !== 'hunt') { this.mind = 'walk'; this.escort = null; this.T = 0; this.nextLook = rnd(3, 6); this.pose = 'hunt'; const q = P.trail(this.pos.x, this.pos.z); this.side = q.side || 1; this.off = lerp(30, 17, p); if (!this.lamp) this.click(true, true); } return this; }
  leave() { if (this.active && this.state !== 'grab') { this.group.visible = true; this.beat = null; this.fade = 0; this.treads(false); this.state = 'leave'; this.leaving = 0; } }
  vanish() { this.leave(); return this; }
  despawn() { const had = this.lamp; this.treads(false); super.despawn(); this.lamp = false; this.snuff = 0; this.runner = false; this.escort = null; this.glare.visible = false; this.vis = 0; if (had) this.other?.set(0, 30); }
  hear(pos, loud) { if (this.state === 'hunt' && loud > 0.45 && this.mind === 'walk' && Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z) < 40 * loud) this.nextLook = Math.min(this.nextLook, 0.5); }
  ahead(a = 30, b = 45) {
    const G = this.world.G, p = G.player.pos; if (p.level !== 0) return false; const s0 = P.sOf(p.x, p.z), way = G.director?.fear?.way ?? 1; if (a < 24 && this.state !== 'hunt') return this.step(G, a, Math.max(b, a + 4), s0, way); a = Math.max(a, 24); b = Math.max(b, a + 6);
    for (let i = 0; i < 12; i++) { const s = s0 + rnd(a, b) * way; if (s < 4 || s > P.LENGTH - 6) continue; const q = P.beside(s, rnd(-0.4, 0.4)), was = this.state === 'hunt'; if (P.inCabin(q.x, q.z, 1.5) || was && (this.seenBy(G, this.head) || this.seenBy(G, { x: q.x, y: P.hgt(q.x, q.z) + 1.3, z: q.z }, 30))) continue;
      if (!was) { this.appear(q.x, q.z, { yaw: Math.atan2(q.dx * way, q.dz * way), pose: 'far' }); this.escort = { off: 0.2, d: Math.abs(s - s0), way }; } else { Object.assign(this.pos, { x: q.x, z: q.z, y: this.world.groundAt(q.x, q.z) }); delete this.pos.way; this.yaw = this.aim.y = Math.atan2(q.dx * way, q.dz * way); this.place(); this.body.snap(STAND()); this.mind = 'walk'; this.came = true; this.side = Math.random() < 0.5 ? 1 : -1; } return true; } return false;
  }
  way(a, b) { const x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1, y = this.world.groundAt(a.x, a.z) + 0.7, Y = this.world.groundAt(b.x, b.z) + 0.7; for (const o of [-0.24, 0.24]) if (this.world.blocked(a.x + z / l * o, y, a.z - x / l * o, b.x + z / l * o, Y, b.z - x / l * o, 'solid')) return false; return true; }      // a straight way for a man
  step(G, a, b, s0, way) { // out from between the trunks beside the path
    a = Math.max(a, 17.5); b = Math.max(b, 22);      // nearer than that you would walk into him while he leaves
    let best = null, top = -99; for (let i = 0; i < 90; i++) { const s = s0 + rnd(a - 2.5, Math.max(a + 1, b - 3)) * way, off = rnd(1.6, 8) * (i % 2 ? 1 : -1); if (s < 4 || s > P.LENGTH - 6) continue; const q = P.beside(s, off); if (P.inCabin(q.x, q.z, 1.5) || this.bad(q.x, q.z) || Math.hypot(q.x - G.player.pos.x, q.z - G.player.pos.z) < a - 4 || !this.way(q, P.beside(s + 1.5 * way, 0.15))) continue; const n = this.open(G, q.x, q.z), k = -n * 3 - Math.abs(off) * 0.4; if (n < 2 && k > top) { top = k; best = { q, s, off }; } } if (!best) return false;
    const { q, s } = best; this.appear(q.x, q.z, { yaw: Math.atan2(q.dx * way, q.dz * way), pose: 'far', lamp: false }); this.click(true, true); if (this.other) { this.other.level = 0; this.other.set(1, 1.6); } this.escort = { off: 0.15, d: a - 3, way, close: true, come: true, via: P.beside(s + 1.5 * way, 0.15) }; this.bright = true; return true;
  }
  along(side = Math.random() < 0.5 ? 1 : -1, off = 32) {
    const G = this.world.G, p = G.player.pos; if (p.level !== 0) return false; const s0 = P.sOf(p.x, p.z), way = G.director?.fear?.way ?? 1; for (let i = 0; i < 12; i++) { const q = P.beside(s0 + rnd(0, 9) * way, side * off * rnd(0.85, 1.15)); if (!P.free(q.x, q.z, 0.4)) continue; this.appear(q.x, q.z, { yaw: Math.atan2(q.dx * way, q.dz * way), pose: 'far' }); this.escort = { off: side * off, d: rnd(0, 6), way, beside: true }; return true; } return false;
  }

  // ---------- eyes ----------
  // could the camera see a point, wherever it is lit from? pad: a little outside the picture counts too
  seenBy(G, q, far = 70, pad = 1.15) { const C = G.camera, e = C.position, m = C.matrixWorld.elements, x = q.x - e.x, y = q.y - e.y, z = q.z - e.z, f = -(x * m[8] + y * m[9] + z * m[10]); if (f < 0.05 || Math.hypot(x, y, z) > far) return false; const ty = Math.tan(C.fov * Math.PI / 360) * pad; return Math.abs((x * m[0] + y * m[1] + z * m[2]) / f) < ty * C.aspect && Math.abs((x * m[4] + y * m[5] + z * m[6]) / f) < ty && !this.world.blocked(e.x, e.y, e.z, q.x, q.y, q.z, 'sight'); }
  covered(p) { const e = p.eye, h = this.head, x = h.x - e.x, z = h.z - e.z, l = Math.hypot(x, z) || 1, n = Math.min(l, 2.2) / l; return l < 2.2 || this.world.blocked(e.x, e.y, e.z, e.x + x * n, e.y, e.z + z * n, 'sight') || this.world.blocked(e.x, e.y - 0.35, e.z, e.x + x * n, e.y - 0.35, e.z + z * n, 'sight'); }
  clear(p) { const h = this.head, e = p.eye, W = this.world; return !W.blocked(h.x, h.y, h.z, e.x, e.y, e.z, 'sight') && !W.blocked(h.x, h.y - 0.3, h.z, e.x, e.y - 0.35, e.z, 'sight'); }
  hideBy(x, z) { let best = null, bd = 2.6; for (const c of this.world.around(x - 2.6, z - 2.6, x + 2.6, z + 2.6)) if (c.tag === 'trunk') { const tx = (c.x0 + c.x1) / 2, tz = (c.z0 + c.z1) / 2, r = (c.x1 - c.x0) / 1.72, d = Math.hypot(tx - x, tz - z); if (r > 0.07 && r < 0.6 && d < bd) { bd = d; best = { x: tx, z: tz, r }; } } if (!best) return; const p = this.world.G.player.pos, l = Math.hypot(p.x - best.x, p.z - best.z) || 1, fx = (p.x - best.x) / l, fz = (p.z - best.z) / l, k = this.k = Math.random() < 0.5 ? 1 : -1; this.pos.x = best.x - fx * (best.r + 0.22) + fz * k * (best.r + 0.10); this.pos.z = best.z - fz * (best.r + 0.22) - fx * k * (best.r + 0.10); this.yaw = Math.atan2(fx, fz); }

  // ---------- the lamp in its hand ----------
  // Something to look at. A person with a torch does not light the path all the time: a trunk, the ground before his feet, a noise, up a tree.
  look(dt, yaw, busy = 1) {
    this.gazeT -= dt; if (this.gazeT <= 0 || !this.gaze) { const r = Math.random(), q = this.pos; this.gazeT = rnd(0.9, 2.6); if (r < 0.40) this.gaze = { y: rnd(-0.12, 0.12), p: rnd(-0.26, -0.14) }; else if (r < 0.85) { let t = null, top = -9; for (const c of this.world.around(q.x - 9, q.z - 9, q.x + 9, q.z + 9)) if (c.tag === 'trunk') { const x = (c.x0 + c.x1) / 2 - q.x, z = (c.z0 + c.z1) / 2 - q.z, d = Math.hypot(x, z), a = diff(Math.atan2(x, z), yaw); if (d < 2.5 || Math.abs(a) > 1.1) continue; const k = Math.random() + (Math.abs(a) > 0.25 ? 0.3 : 0); if (k > top) { top = k; t = { a, d }; } } this.gaze = t ? { y: t.a, p: Math.atan2(rnd(-0.6, 0.8), t.d) } : { y: rnd(-0.8, 0.8), p: -0.08 }; if (Math.random() < 0.22) { this.stopT = rnd(0.7, 1.8); this.gazeT += this.stopT; } } else this.gaze = { y: rnd(-0.9, 0.9), p: rnd(0.05, 0.4) }; }
    return [yaw + this.gaze.y * busy, this.gaze.p];
  }
  // Springs, not a servo: the hand starts late, goes a little too far, trembles, and nods with every step.
  swing(dt, y, p, k = 26, t = 0) {
    const A = this.aim, d = 2 * Math.sqrt(k) * 0.62, v = this.body.speed, g = this.body.gait * Math.PI * 2, wob = 0.010 * Math.sin(t * 1.9) + 0.006 * Math.sin(t * 5.3 + 1), m = clamp(v / 1.2, 0, 1.6);
    if (dt > 0) for (let n = Math.max(1, Math.ceil(dt * 60)), i = 0, h = dt / n; i < n; i++) { A.vy = clamp(A.vy + (k * diff(y, A.y) - d * A.vy) * h, -3.4, 3.4); A.y += A.vy * h; A.vp += (k * (p - A.p) - d * A.vp) * h; A.p += A.vp * h; } this.jolt *= Math.exp(-9 * dt);
    this.ray = [A.y + wob + 0.045 * m * Math.sin(g + 0.5), clamp(A.p + wob * 0.6 + 0.030 * m * Math.sin(g * 2 + 0.9) - this.jolt, -1.3, 1.2)];
  }
  // hand, torch, beam and glare follow from where the lamp points
  carry(dt, t = 0) {
    const B = this.body, [y, p] = this.ray || [this.yaw, -0.12], w = B.want, D = this.dir.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)), G = B.grip.L, sh = B.at.uarmL, on = this.lamp || this.state === 'hunt' && this.mind !== 'dark' && this.mind !== 'past';
    // the fist beside the shoulder: thumb towards his face, the light leaving on the little finger's side, as you hold it
    const L = this._l ||= V(), rel = clamp(diff(y, this.yaw), -1.0, 1.0); B.out(sh.x + 0.055 - 0.05 * rel, sh.y - 0.075 - 0.10 * clamp(-p), sh.z + 0.27 + 0.03 * Math.cos(rel), L); if (this.grabAt) L.copy(this.grabAt);
    G.f.set(0, 1, 0).addScaledVector(D, -D.y).normalize(); G.f.applyAxisAngle(D, 0.35); G.n.crossVectors(G.f, D).negate(); const wrist = V().copy(L).addScaledVector(G.f, -0.075).addScaledVector(G.n, -0.030); G.p.copy(wrist).addScaledVector(G.f, 0.13).addScaledVector(G.n, 0.022);
    w.L = on || this.grabAt ? HELD() : arm(0.09, -0.50, this.mind === 'dark' ? 0.18 : 0.06, { curl: 1.0 }); if (!on && !this.grabAt) { this.torch.visible = false; } else this.torch.visible = true;
    const g = this.torch; g.position.copy(L); g.quaternion.setFromUnitVectors(V(0, -1, 0), D); g.userData.glow.value = this.lamp ? this.dim ?? 1 : 0; this.lens.copy(L).addScaledVector(D, 0.125);
    const b = this.other; if (b && this.lamp) { const o = this.power ?? LAMP.power; b.aim(this.lens, V().copy(this.lens).addScaledVector(D, 10), { ...LAMP, power: o * (this.escort?.close || this.bright || this.tree && this.mind === 'past' ? 2.6 : 1), angle: this.escort?.close || this.bright || this.tree && this.mind === 'past' ? 0.66 : LAMP.angle }); if (b.goal !== 1 && !this.fade) b.set(1, 40); b.flicker = 0; }
  }
  shine(dt, t, G) {
    const u = this.glare.material.uniforms, C = G.camera, e = C.position, l = this.lens, x = e.x - l.x, y = e.y - l.y, z = e.z - l.z, d = Math.hypot(x, y, z) || 1, c = (x * this.dir.x + y * this.dir.y + z * this.dir.z) / d, k = this.lamp ? (this.other?.level ?? 1) : 0; let v = 0;
    if (k > 0.01) { const rx = -z / d, rz = x / d, free = (a, h) => !this.world.blocked(e.x, e.y, e.z, l.x + rx * a, l.y + h, l.z + rz * a, 'light') && !this.world.blocked(e.x, e.y, e.z, l.x + rx * a, l.y + h, l.z + rz * a, 'sight'); if (free(0, 0)) for (const a of d < 1.5 ? [0] : [-0.09, -0.045, 0.045, 0.09]) if (free(a, 0)) v += d < 1.5 ? 1 : 0.25; } this.vis = v ? damp(this.vis, v, 28, dt || 1) : 0; const air = Math.exp(-d / 42);
    const g = this.vis * k * (0.030 * clamp(c + 0.35) + 0.10 * clamp(c) ** 3 + 0.5 * clamp(c) ** 14 + 1.6 * smooth((c - 0.93) / 0.065)); u.uK.value = g * lerp(0.45, 1, air) * (d < 1.5 ? 0.5 + 1.3 * smooth((c - 0.85) / 0.1) : 1); this.glare.visible = u.uK.value > 0.002; u.uP.value.copy(l).addScaledVector(V(x, y, z), Math.min(0.12, d * 0.4) / d);
    u.uS.value = clamp((0.10 + 0.55 * Math.sqrt(Math.min(g, 1.6))) * (0.55 + 5 / (d + 6)), 0.05, d < 1.5 ? 3.2 : 1.6); const bl = this.state === 'grab' ? this.blaze ?? 1 : 0; if (this.state === 'grab') { this.glare.visible = k > 0.01; u.uK.value = lerp(0.09, 5, bl) * k; u.uS.value = lerp(1.6, 4.5, bl); } u.uA.value = C.aspect; const px = 0.0021 + 0.026 / d; u.uD.value = (this.state === 'grab' ? lerp(0.12, 1.5, bl) : px * (0.8 + 0.5 * Math.min(g, 1))) / u.uS.value; u.uT.value = this.ray?.[0] ?? 0;
  }

  // ---------- walking ----------
  stepped(p, v) {
    this.jolt += 0.012 + 0.006 * v; const d = this.near; if (!this.active || d > 42 || this.lessonOn && !this.lamp) return; const run = v > 2.6, at = { pos: { x: p.x, y: p.y, z: p.z } };
    if (this.mind !== 'dark' || this.state !== 'hunt') this.sound('step_other', { ...at, gain: run ? 1.3 : 0.9 }); if (run && d < 9) this.sound('cloth_wet', { ...at, gain: 0.35 });
  }
  // your pace, a step late
  copy(dt, p) { const E = this.echo, v = p.alive && !p.frozen ? Math.min(3.6, Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0)) : 0; E.push(v); const n = Math.max(1, Math.round(0.52 / Math.max(dt, 1 / 120))); while (E.length > n) E.shift(); return E.length < n ? 0 : E[0]; }
  go(tx, tz, v, dt, turn = 3.4) {
    const q = this.pos, B = this.body, x = q.x, z = q.z, gd = Math.hypot(tx - x, tz - z); if (this.stopT > 0) { this.stopT -= dt; v = 0; } this.pace = this.pace < v ? Math.min(v, this.pace + (v > 2.6 ? 9 : 3.2) * dt) : Math.max(v, this.pace - 5 * dt); if (this.pace > 0.02 && gd > 0.12) this.world.stride(q, tx, tz, Math.min(this.pace * dt, gd), 0.26);
    const far = Math.hypot(q.x - x, q.z - z), lim = Math.max(this.pace, 1.2) * dt * 1.5; if (far > lim) { q.x = x + (q.x - x) * lim / far; q.z = z + (q.z - z) * lim / far; }      // pushed out of a trunk: not in one frame
    const vx = (q.x - x) / dt, vz = (q.z - z) / dt, s = Math.hypot(vx, vz); B.vel.set(damp(B.vel.x, vx, 10, dt), 0, damp(B.vel.z, vz, 10, dt)); if (s < 0.02 && B.vel.length() < 0.1) B.vel.set(0, 0, 0); if (s > 0.12) this.face(Math.atan2(vx, vz), dt, turn); this.stuck = this.pace > 0.3 && s < this.pace * 0.2 ? this.stuck + dt : 0; if (this.stuck > 0.8) { this.stuck = 0; delete q.way; this.side *= -1; } return s;
  }
  face(y, dt, k = 3) { this.yaw += clamp(diff(y, this.yaw) * Math.min(1, 7 * dt), -k * dt, k * dt); }
  // the body under it
  bear(dt) { const v = this.body.speed, r = clamp((v - 2.2) / 1.6), g = this.body.gait * Math.PI * 2, w = this.body.want = STAND(); w.lean = 0.06 + 0.02 * v + 0.10 * r; w.bend = 0.13 + 0.05 * r; w.pitch = 0.05; const sw = r * 0.16 * Math.sin(g + 1.0); w.R = arm(lerp(0.09, 0.06, r), lerp(-0.54, -0.26, r), lerp(0.05, 0.20 - sw, r), { curl: lerp(0.45, 0.9, r), e: lerp(0.25, 0.5, r) }); return w; }

  // On the path before you, or beside you between the trees: it goes when you go.
  doEscort(dt, t, G, v) {
    const o = this.escort, p = G.player.pos, s0 = P.sOf(p.x, p.z), q = P.trail(this.pos.x, this.pos.z), w = o.way, gap = (q.s - s0) * w, aim = o.come && o.via ? o.via : P.beside(q.s + 4 * w, o.off), late = o.beside ? clamp(1 + (o.d - gap) * 0.12, 0.5, 1.5) : clamp(1 + (o.d - gap) * (o.close ? 0.25 : 0.05), o.close ? 0.6 : 0.75, 1.3); this.go(aim.x, aim.z, (o.come ? Math.max(v, 1.25) : v) * late, dt); if (o.come && (Math.abs(q.side * q.d - o.off) < 0.8 || o.via && Math.hypot(o.via.x - this.pos.x, o.via.z - this.pos.z) < 0.4)) o.come = false; const c = P.at(q.s + 2 * w), y = Math.atan2(c.dx * w, c.dz * w);
    if (v < 0.1 && this.pace < 0.1) this.face(y + clamp(diff(this.aim.y, y), -0.9, 0.9), dt, 1.2); const [a, b] = o.close ? [y + 0.13 * Math.sin(t * 0.9) + 0.06 * Math.sin(t * 2.3), -0.09 + 0.05 * Math.sin(t * 0.7)] : this.look(dt, y); this.swing(dt, a, b, 22, t); if (o.close && this.open(G, this.pos.x, this.pos.z) > 3 && (this.other?.level ?? 1) > 0.6) this.shownT += dt; if (o.close && (this.shownT > 3.6 || this.age > 16) || this.near < (o.close ? 12 : o.beside ? 15 : 20) || s0 * w > (q.s + 6) * w && !o.beside) this.leave();
  }
  // Could any of a body standing there be seen? Where the eye is now, and where it will be two steps on
  open(G, x, z, eye) {
    const C = G.camera, e = C.position, m = C.matrixWorld.elements, y = this.world.groundAt(x, z), dx = x - e.x, dz = z - e.z, l = Math.hypot(dx, dz) || 1, f = -(dx * m[8] + dz * m[10]), ty = Math.tan(C.fov * Math.PI / 360) * 1.15; if (!eye && (f < 0.05 || Math.abs((dx * m[0] + dz * m[2]) / f) > ty * C.aspect + 0.4 / f)) return 0;
    let n = 0; const ex = eye ? eye.x : e.x, ez = eye ? eye.z : e.z; for (const [o, h] of [[0, 1.66], [0, 1.1], [0.26, 1.35], [-0.26, 1.35], [0.13, 0.5], [-0.13, 0.5]]) if (!this.world.blocked(ex, e.y, ez, x - dz / l * o, y + h, z + dx / l * o, 'sight')) n++; return n;
  }
  // the nearest place where nothing of it shows; if there is none, the best there is
  shelter(G, max = 10) {
    const q = this.pos, p = G.player.pos, away = Math.atan2(q.x - p.x, q.z - p.z), t = P.trail(p.x, p.z), w = P.trail(q.x, q.z).s >= t.s ? 1 : -1, next = t.d < 4 ? [3, 7, 11].map(m => P.at(clamp(t.s + m * w, 1, P.LENGTH - 1))) : []; let best = null, top = -99; for (let r = 1.2; r <= max; r += 0.7) for (let i = 0; i < 16; i++) { const a = away + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.3, x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r; if (P.inCabin(x, z, 1) || Math.hypot(x - p.x, z - p.z) < 7 || this.bad(x, z)) continue; const near = P.trail(x, z).d; let n = this.open(G, x, z), m = 0; for (const e of next) m += Math.hypot(e.x - x, e.z - z) < 5 ? 11 : this.open(G, x, z, e); const k = -n * 2.2 - m * 0.45 - clamp(4 - near, 0, 4) * 0.8 - r * 0.45 - Math.abs(diff(a, away)) * 0.6 - Math.max(0, this.near - Math.hypot(x - p.x, z - p.z)) * 0.6 - (this.way(q, { x, z }) ? 0 : 2.5); if (k > top) { top = k; best = { x, z, n }; } } return best || { x: q.x + Math.sin(away) * 9, z: q.z + Math.cos(away) * 9, n: 6 };
  }
  // Behind a trunk with it. The light goes on without him for a while, round the bend, less and less of it.
  doLeave(dt, t, G) {
    const q = this.pos; if (this.doubt && this.leaving > 4.4) { const n = this.doubt++, m = G.camera.matrixWorld.elements, l = Math.hypot(m[8], m[10]) || 1, p = G.player.pos, at = { x: p.x + m[8] / l * (6.6 - n * 0.6) + 0.5, z: p.z + m[10] / l * (6.6 - n * 0.6) }; at.y = this.world.groundAt(at.x, at.z); if (n > 2) this.doubt = 0; else this.leaving -= 0.62; this.sound('step_other', { pos: at, gain: 1.1 }); }      // it walks off up there with its light, you can see it. And behind you somebody takes three steps
     if (!this.leaving) { this.hidden = this.shelter(G); this.leaving = 1e-3; this.fade = 0; this.tries = 0; this.legT = 0; } this.leaving += dt; this.legT += dt; const h = this.hidden, d = Math.hypot(h.x - q.x, h.z - q.z), there = d < 0.35 || this.legT > 11; this.go(h.x, h.z, there ? 0 : (this.bright ? 1.65 : 1.35) + clamp((12 - this.near) * 0.25, 0, 0.9), dt);
    const s = P.trail(q.x, q.z).s, p = G.player.pos, w = s >= P.trail(p.x, p.z).s ? 1 : -1, c = P.at(clamp(s + (9 + this.fade * 5) * w, 1, P.LENGTH - 2)); this.swing(dt, there ? Math.atan2(c.x - q.x, c.z - q.z) + 0.10 * Math.sin(t * 1.1) : this.yaw + 0.18 * Math.sin(t * 1.1), there ? -0.05 : -0.16, there ? 5 : 22, t);
    const n = this.open(G, q.x, q.z); if (there || this.leaving > 3 && !n || this.leaving > 7) { if (this.lamp && !this.fade) this.other?.set(0, 1.1); this.fade += dt; }
    if ((this.fade > 0.8 && this.near < 14 && n && there || !there && this.near < 9 && this.legT > 2.5) && this.tries < 9 && this.legT > 1) { this.tries++; this.hidden = this.shelter(G, 14); this.legT = 0; }
    if (this.fade > 3.4) { if (this.lamp) this.click(false, true); if (!n || this.near > 45) this.despawn(); else if (this.legT > 1 && there && this.tries < 9) { this.tries++; this.hidden = this.shelter(G, 14); this.legT = 0; } }      // somebody has come round the trunk: further on, in the dark
  }

  // ---------- the hunt ----------
  think(dt, t, G) {
    const p = G.player, q = this.pos, pl = p.pos, k = this.pressure, d = this.near, v = this.copy(dt, p), shut = pl.level !== 0 || P.inCabin(pl.x, pl.z, 0.6) || !!p.hidden, still = v < 0.1; this.T += dt;
    // It stops when you stop. But it does not wait for ever: after a while there are steps, and they are not yours.
    this.idle = still ? this.idle + dt : 0; if (!still) { this.own = 0; this.wait = lerp(8, 3.5, k) * rnd(0.8, 1.3); } else if (this.idle > this.wait && this.own <= 0) { this.own = rnd(2.2, 4.2); this.wait = this.idle + this.own + lerp(6, 2.2, k) * rnd(0.8, 1.3); } if (this.own > 0) this.own -= dt; const mv = still ? (this.own > 0 ? 1.15 : 0) : v;
    if (this.mind === 'show') return this.doShow(dt, t, G); if (this.mind === 'dark') return this.doDark(dt, t, G, shut); if (this.mind === 'past') return this.doPast(dt, t, G);
    const lit = this.lamp && !shut ? Math.max(p.lit || 0, this.test(G, p)) : 0; if (lit > 0.06 && p.alive) { this.onYou += dt; this.lostT = 0; this.mark.x = pl.x; this.mark.z = pl.z; if (this.mind !== 'search') { this.mind = 'search'; this.T = 0; } if (!this.told) { this.told = true; this.times++; this.onSeen?.(this); } } else { this.lostT += dt; this.onYou = Math.max(0, this.onYou - dt * 0.3); if (this.lostT > 4) this.told = false; }
    this.spotted = clamp(this.onYou / TELL); if (p.alive && (this.onYou >= TELL || d < 1.5 && !shut && this.clear(p))) return this.goDark(G);
    if (this.late && !shut) { const long = this.restless(dt, d); if (this.beat || long && this.lostT > 0.35) return this.doBeat(dt, t, G, v); } else if (this.beat) { this.beat = null; this.fade = 0; this.other?.set(1, 7); }
    if (this.mind === 'walk') { // about its own business: where you are about to be, never quite on the path
      const s0 = P.sOf(pl.x, pl.z), w = G.director?.fear?.way ?? 1, lead = this.came ? 30 : lerp(4, 12, k) * (d > 40 ? 0.4 : 1); this.off = damp(this.off, lerp(34, 13, k), 0.05, dt); let g = P.beside(clamp(s0 + lead * w, 2, P.LENGTH - 8), this.side * this.off); if (P.inCabin(g.x, g.z, 3)) g = P.beside(s0, this.side * this.off); const gd = Math.hypot(g.x - q.x, g.z - q.z);
      this.go(g.x, g.z, gd < 2 ? mv * 0.4 : mv * clamp(0.6 + gd * 0.05, 0.7, 1.45), dt); const [a, b] = this.look(dt, this.yaw); this.swing(dt, a, b, 22, t); if (this.pace < 0.1) this.face(this.yaw + clamp(diff(this.aim.y, this.yaw), -0.7, 0.7) * 0.6, dt, 1.2);
      // your torch is burning, and it is near enough to see it. Or it is only time to turn round.
      this.nextLook -= dt * (p.torchOn && d < DRAWN ? 1.7 : 0.75) * (shut ? 0.2 : 1); if (this.nextLook <= 0 && d < 62 && !shut) { this.mind = 'search'; this.T = 0; this.lostT = 0.5; this.stopT = 0.45; this.came = false; const sure = p.torchOn && d < DRAWN; this.err = (sure ? 0.10 : 0.5) * (Math.random() < 0.5 ? 1 : -1); this.mark.x = pl.x + (sure ? 0 : rnd(-7, 7)); this.mark.z = pl.z + (sure ? 0 : rnd(-7, 7)); this.sure = sure; }
      if (d > 60 && !this.seenBy(G, this.head)) this.back(G, 34); this.seen = damp(this.seen, 0.15, 1, dt);
    } else { // looking for you
      if (p.torchOn && d < DRAWN && !shut && this.clear(p)) { this.mark.x += (pl.x - this.mark.x) * Math.min(1, 1.6 * dt); this.mark.z += (pl.z - this.mark.z) * Math.min(1, 1.6 * dt); this.err *= Math.exp(-0.9 * dt); } const M = this.mark, my = Math.atan2(M.x - q.x, M.z - q.z), md = Math.hypot(M.x - q.x, M.z - q.z) || 1, on = this.lostT < 0.25, wide = on ? 0.02 : clamp(0.10 + this.lostT * 0.09, 0, 0.55), sw = Math.sin(this.T * 0.85 + this.err * 9) * wide + (on ? 0 : this.err);
      const eyeY = this.world.groundAt(M.x, M.z) + (on ? p.eye.y - pl.y - 0.05 : 0.9), pit = Math.atan2(eyeY - this.lens.y, md); this.swing(dt, my + sw, clamp(pit + (on ? 0 : 0.05 * Math.sin(this.T * 1.7)), -0.6, 0.5), on ? 14 : 20, t); this.face(this.aim.y, dt, 2.2);
      const near = lerp(9, 5, k), come = (mv > 0.1 || this.late) && md > (this.late && !on ? 10 : near) && this.T > (this.late ? 0.3 : 0.8); this.go(come ? M.x : q.x, come ? M.z : q.z, come ? this.late ? clamp(mv, 1.1, 1.7) : Math.min(mv, lerp(0.9, 1.7, k)) : 0, dt, 1.2); this.seen = damp(this.seen, clamp(0.35 + this.spotted * 0.65), 2, dt);
      if (this.lostT > lerp(5, 9, k) || shut && this.lostT > 2.5) { this.mind = 'walk'; this.T = 0; this.nextLook = lerp(15, 6, k) * rnd(0.8, 1.3); this.side = P.trail(q.x, q.z).side || 1; this.off = Math.max(12, P.trail(q.x, q.z).d); this.onYou = 0; this.gazeT = 0; }
    }
    this.bear(dt);
  }
  test(G, p) { const b = G.beams; if (!b?.test) return 0; const e = p.eye; return Math.max(b.test(e, G.world), b.test((this._e ||= V()).set(e.x, e.y - 0.45, e.z), G.world)); }
  // nobody sees it and it is too far off: it is somewhere else
  back(G, r) { const p = G.player.pos, s0 = P.sOf(p.x, p.z), w = G.director?.fear?.way ?? 1; for (let i = 0; i < 10; i++) { const side = Math.random() < 0.5 ? 1 : -1, g = P.beside(s0 + rnd(8, 26) * w, side * rnd(0.6, 1) * r); if (!P.free(g.x, g.z, 0.4) || this.seenBy(G, { x: g.x, y: P.hgt(g.x, g.z) + 1.3, z: g.z }, 80)) continue; Object.assign(this.pos, { x: g.x, z: g.z, y: this.world.groundAt(g.x, g.z) }); delete this.pos.way; this.side = side; this.off = Math.abs(P.trail(g.x, g.z).d); this.yaw = this.aim.y = Math.atan2(g.dx * w, g.dz * w); this.place(); this.body.snap(STAND()); return true; } return false; }

  // It knows your face now. The light goes out. A breath's length of nothing, and then somebody runs, as you run.
  pass() {
    if (!this.active || this.state === 'grab' || this.lessonOn) return 0; const G = this.world.G; this.escort = null; this.state = 'hunt'; if (this.teach) return 6; const at = this.mind === 'dark' ? null : this.stage(G);
    if (!at) { if (this.mind !== 'dark') this.goDark(G); this.teach = true; this.leg = 0; return 8 + this.distance() / 6.4; }
    this.show(at, true); return 10.5;
  }
  intercept() {
    const G = this.world.G; if (!this.active || this.lessonOn || this.state === 'grab' || this.mind === 'dark' || this.mind === 'show' || G.player.pos.level !== 0) return false; const at = this.stage(G, true); if (!at) return false; this.escort = null; this.state = 'hunt'; this.runner = true; this.show(at, false); return true;
  }
  sight() {
    const G = this.world.G, p = G.player.pos, s0 = P.sOf(p.x, p.z), w = G.director?.fear?.way ?? 1; let best = null, top = -9; if (p.level !== 0) return null;
    for (let i = 0; i < 40; i++) { const q = P.beside(s0 + rnd(24, 31) * w, rnd(2, 7) * (i % 2 ? 1 : -1)); if (P.inCabin(q.x, q.z, 2) || this.bad(q.x, q.z)) continue; const n = this.open(G, q.x, q.z), k = n >= 1 && n <= 4 ? 1 + Math.random() : n > 4 ? Math.random() * 0.8 : -5; if (k > top) { top = k; best = q; } } return top > 0 ? { x: best.x, z: best.z, pose: 'far' } : null;
  }
  // Where its lamp can look you in the face from ahead. run: along the path, where you are going; else where you are looking. A trunk on its way to you is wanted
  stage(G, run = false) {
    const p = G.player.pos, s0 = P.sOf(p.x, p.z), w = G.director?.fear?.way ?? 1, C = G.camera, m = C.matrixWorld.elements, look = Math.atan2(-m[8], -m[10]), e = C.position; let best = null, top = -99; if (p.level !== 0) return null;
    for (let i = 0; i < 220; i++) {
      const wide = 0.26 + i * 0.0012; let x, z; if (run) { const q = P.beside(clamp(s0 + rnd(17, 24) * w, 2, P.LENGTH - 5), rnd(-2.6, 2.6)); x = q.x; z = q.z; } else { const a = look + rnd(-wide, wide), l = rnd(14, 20); x = p.x + Math.sin(a) * l; z = p.z + Math.cos(a) * l; }
      const l = Math.hypot(x - p.x, z - p.z); if (l < 12.5 || P.inCabin(x, z, 1.5) || this.bad(x, z) || P.bog(x, z) > 0.15 && !run) continue; const y = this.world.groundAt(x, z), n = this.open(G, x, z, e), ux = (x - e.x) / l, uz = (z - e.z) / l;
      const eye = [-0.1, 0.12].filter(o => !this.world.blocked(e.x, e.y, e.z, x - ux * 0.3 - uz * o, y + 1.5, z - uz * 0.3 + ux * o, 'sight') && !this.world.blocked(e.x, e.y, e.z, x - ux * 0.3 - uz * o, y + 1.5, z - uz * 0.3 + ux * o, 'light')).length; if (!eye || !run && n < (i < 110 ? 3 : 2)) continue;
      const k = eye + n * 0.25 + (!run && this.between(G, x, z) ? 2.5 : 0) + (this.way(p, { x, z }) ? 0.6 : 0) + Math.random() * 0.5; if (k > top) { top = k; best = { x, z }; }
    } return best;
  }
  // the trunk it will come to a stop behind: near you, on its way, in the picture, and seen from here
  between(G, x, z) {
    const P0 = G.player, h = this.mind === 'dark' ? clamp(3.4 - this.T, 0, 3) : 0, p = { x: P0.pos.x + (P0.vel?.x ?? 0) * h, z: P0.pos.z + (P0.vel?.z ?? 0) * h }, e = G.camera.position, m = G.camera.matrixWorld.elements, L = Math.hypot(x - p.x, z - p.z) || 1, ux = (x - p.x) / L, uz = (z - p.z) / L; let best = null, top = -9;
    for (const c of this.world.around(p.x + ux * 4.5 - 6, p.z + uz * 4.5 - 6, p.x + ux * 4.5 + 6, p.z + uz * 4.5 + 6)) { if (c.tag !== 'trunk') continue; const X = (c.x0 + c.x1) / 2, Z = (c.z0 + c.z1) / 2, r = (c.x1 - c.x0) / 1.72, dx = X - p.x, dz = Z - p.z, d = Math.hypot(dx, dz), f = -(dx * m[8] + dz * m[10]) / (d || 1); if (r < 0.09 || r > 0.45 || d < 2.7 || d > 8.6 || f < 0.80 || (dx * ux + dz * uz) / d < 0.62) continue;
      const vx = dx / d, vz = dz / d, bx = X + vx * (r + 0.42), bz = Z + vz * (r + 0.42), y = this.world.groundAt(X, Z) + 1.35; if (this.bad(bx, bz) || this.world.blocked(e.x, e.y, e.z, X - vx * (r + 0.1), y, Z - vz * (r + 0.1), 'sight') || [-1, 1].every(o => this.world.blocked(e.x, e.y, e.z, bx - vz * o * 0.34, y, bz + vx * o * 0.34, 'sight'))) continue; const k = Math.min(r, 0.25) * 6 - Math.abs(d - 4) * 0.35 + f; if (k > top) { top = k; best = { x: X, z: Z, r }; } }
    return best;
  }
  // its light goes from where it was, and is there, on you
  show(at, teach) { this.beat = this.hold = null; this.fade = 0; this.stage_ = at; this.mind = 'show'; this.T = 0; this.teach = teach; this.gazeT = 0; this.onYou = 0; this.stopT = 0; this.moved = false; if (this.lamp) this.other?.set(0, 14); this.spotted = 1; this.seen = 1; this.onSeen?.(this); }
  doShow(dt, t, G) {
    const p = G.player, e = p.eye, q = this.pos; if (p.pos.level !== 0) { this.mind = 'walk'; this.teach = this.runner = false; this.other?.set(1, 10); return; }
    if (!this.moved) { this.go(q.x, q.z, 0, dt); this.bear(dt); if (this.T < (this.lamp ? 0.35 : 0)) return; this.moved = true; this.T = 0.35; const a = this.stage_; Object.assign(q, { x: a.x, z: a.z, y: this.world.groundAt(a.x, a.z) }); delete q.way; this.yaw = this.aim.y = this.toPlayer(); this.aim.p = Math.atan2(e.y - q.y - 1.4, this.distance()); this.aim.vy = this.aim.vp = 0; this.place(); this.body.snap(STAND()); this.setHead(); this.pace = 0; if (!this.lamp) this.click(true, true); const b = this.other; if (b) { b.level = 0; b.set(1, 14); } }
    this.go(q.x, q.z, 0, dt); this.swing(dt, Math.atan2(e.x - q.x, e.z - q.z), Math.atan2(e.y - this.lens.y, this.near), 30, t * 0.5); this.face(this.aim.y, dt, 3); this.bear(dt); this.seen = 1; if (this.T > 1.9) { const k = this.teach; this.goDark(G); this.teach = k; this.leg = 0; if (k) this.hush = 0.5; }
  }
  // ---------- the first lesson: light out means he runs ----------
  get lessonOn() { return this.active && this.state === 'lesson'; }
  lesson() {
    const G = this.world.G, p = G.player, pl = p.pos, e = G.camera.position, w = G.director?.fear?.way ?? 1; if (this.active || pl.level !== 0 || !p.alive || P.trail(pl.x, pl.z).d > 4) return false; const s0 = P.sOf(pl.x, pl.z), W = this.world; let best = null, top = 0;
    const on = [0, 1.4, 2.8].map(m => P.at(s0 + m * w)).map((q, i) => i ? { x: q.x, z: q.z } : e);      // he keeps you in his light while you walk on
    for (let i = 0; i < 160; i++) { const side = i % 2 ? 1 : -1, q = P.beside(s0 + rnd(24, 29.5) * w, rnd(0, 9) * side), l = Math.hypot(q.x - pl.x, q.z - pl.z), y = W.groundAt(q.x, q.z) + 1.5; if (l < 24.5 || l > 30.5 || P.inCabin(q.x, q.z, 2) || this.bad(q.x, q.z) || !this.seenBy(G, { x: q.x, y, z: q.z }, 40, 0.85)) continue;
      const c = this.shows(q, Math.atan2(pl.x - q.x, pl.z - q.z), on); if (c < 2) continue; const n = this.open(G, q.x, q.z), k = c * 2 + (n < 5 ? 1.5 : 0) + Math.min(0.16, Math.abs(this.lat(q.x, q.z))) * 14 + Math.random(); if (k > top) { top = k; best = { x: q.x, z: q.z, side: this.lat(q.x, q.z) < 0 ? -1 : 1 }; } } if (!best) return false;
    this.appear(best.x, best.z, { pose: 'far', lamp: false }); this.state = 'lesson'; this.L = { n: 0, side: best.side, way: w, sw: Math.random() < 0.5 ? 1 : -1 }; this.T = 0; this.aim.y = this.yaw + 0.5 * this.L.sw; this.aim.p = -0.2; this.click(true, true); if (this.other) { this.other.level = 0; this.other.set(1, 9); } return 7.6;
  }
  // left or right of the way you walk, as you see it: + is the side P.beside() calls +
  lat(x, z) { const p = this.world.G.player.pos, w = this.world.G.director?.fear?.way ?? 1, s = P.sOf(p.x, p.z) + 8 * w, a = P.at(s), b = P.beside(s, 4), A = Math.atan2(a.x - p.x, a.z - p.z); return diff(Math.atan2(x - p.x, z - p.z), A) * (diff(Math.atan2(b.x - p.x, b.z - p.z), A) < 0 ? -1 : 1); }
  // from how many of these eyes is his lamp free, if he stands there and turns that way
  shows(q, a, eyes) { const W = this.world, X = Math.sin(a), Z = Math.cos(a), x = q.x + X * 0.45 + Z * LENS.x, z = q.z + Z * 0.45 - X * LENS.x, y = W.groundAt(q.x, q.z) + LENS.y; return eyes.filter(o => { const l = Math.hypot(o.x - x, o.z - z) || 1, rx = (o.z - z) / l * 0.09, rz = -(o.x - x) / l * 0.09, Y = this.world.G.camera.position.y; return [-1, 0, 1].every(k => !W.blocked(o.x, Y, o.z, x + rx * k, y, z + rz * k, 'light') && !W.blocked(o.x, Y, o.z, x + rx * k, y, z + rz * k, 'sight')); }).length; }
  put(x, z) { Object.assign(this.pos, { x, z, y: this.world.groundAt(x, z) }); delete this.pos.way; this.place(); }
  doLesson(dt, t, G) {
    const L = this.L, p = G.player, pl = p.pos, q = this.pos; this.T += dt; if (pl.level !== 0 || !p.alive) return this.despawn(); const T = this.T, next = () => { L.n++; this.T = 0; };
    if (L.n === 0) { const y = this.toPlayer(), off = T < 0.4; this.go(q.x, q.z, 0, dt); this.swing(dt, y + (off ? 0.5 * L.sw : 0), off ? -0.2 : Math.atan2(p.eye.y - this.lens.y, this.near), 34, t * 0.5); this.face(this.aim.y, dt, 3); if (T > 1.75) { this.click(false); next(); } return; }
    if (L.n === 1) { // nobody sees him cross: he is heard. From a trunk on his side of the path to one on the other
      if (!L.a) { const s = P.sOf(pl.x, pl.z) + (8 + 0.8 * Math.max(0, Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0))) * L.way, at = k => { let b = P.beside(s, 5 * k), top = 9; for (const c of this.world.around(b.x - 3, b.z - 3, b.x + 3, b.z + 3)) { if (c.tag !== 'trunk') continue; const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2, f = P.trail(x, z), d = Math.abs(f.s - s) * 2 + Math.abs(f.side * f.d - 5 * k); if (f.d > 3 && Math.hypot(x - pl.x, z - pl.z) > 7.5 && d < top) { top = d; b = { x, z }; } } return b; }; L.a = at(L.side); L.b = at(-L.side); this.group.visible = false; }
      const k = clamp((T - 0.15) / 1.3), x = lerp(L.a.x, L.b.x, k), z = lerp(L.a.z, L.b.z, k); this.put(x, z); this.yaw = Math.atan2(L.b.x - L.a.x, L.b.z - L.a.z); if (T > 0.15) this.treads(true, dt); if (T > 1.5) next(); return; }
    if (L.n === 2) { // and on, away through the wood
      L.c ||= P.beside(P.sOf(pl.x, pl.z) + 33 * L.way, -5 * L.side);
      const k = lerp(0.35, 1, clamp(T / 1.0)); this.put(lerp(L.b.x, L.c.x, k), lerp(L.b.z, L.c.z, k)); this.treads(true, dt); if (T < 1.0) return; this.treads(false); if (T < 1.15) return;
      const s = P.sOf(pl.x, pl.z), e = G.camera.position, mv = Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0), f = P.at(s + 1.5 * mv * L.way), eyes = [e, { x: (e.x + f.x) / 2, z: (e.z + f.z) / 2 }, f]; let top = -9; for (let i = 0; i < 260; i++) { // where the eye can follow it for two steps
        const c = P.beside(s + rnd(29.5, 37) * L.way, rnd(-12, 12)), y = this.world.groundAt(c.x, c.z) + 1.5; if (this.bad(c.x, c.z)) continue; const a = Math.atan2(c.x - pl.x, c.z - pl.z), h = P.at(P.sOf(c.x, c.z)), yaw = a + 1.0 * (diff(Math.atan2(h.x - c.x, h.z - c.z), a) > 0 ? 1 : -1), n = { x: c.x + Math.sin(yaw) * 1.6, z: c.z + Math.cos(yaw) * 1.6 }; if (!this.seenBy(G, { x: c.x, y, z: c.z }, 50, 0.85)) continue;
        const k = this.shows(c, yaw, eyes) + this.shows(n, yaw, eyes) + (this.open(G, c.x, c.z) < 5 ? 0.7 : 0) + clamp(-L.side * this.lat(c.x, c.z) / 0.16, -1, 1) * 3 + Math.random(); if (k > top) { top = k; L.c = { x: c.x, z: c.z }; L.yaw = yaw; } }
      this.put(L.c.x, L.c.z); L.yaw ??= this.toPlayer() + Math.PI + 0.5; this.yaw = L.yaw; this.aim.y = this.toPlayer() + 0.42 * (diff(L.yaw, this.toPlayer()) > 0 ? 1 : -1); this.aim.p = -0.1; this.bright = true; this.aim.vy = this.aim.vp = 0; this.pace = 0; this.group.visible = true; this.body.snap(STAND()); this.click(true, true); if (this.other) { this.other.level = 0; this.other.set(1, 9); } return next(); }
    // half at you first, so that you see where he is now; then he turns away
    const on = T > 0.75, gl = this.toPlayer(); this.go(q.x + Math.sin(L.yaw) * 4, q.z + Math.cos(L.yaw) * 4, on ? 1.3 : 0, dt); this.swing(dt, on ? L.yaw + 0.25 * Math.sin(T * 1.5) : gl + 0.42 * (diff(L.yaw, gl) > 0 ? 1 : -1), -0.06, on ? 12 : 16, t); if (T > 2.5 && !this.fade) { this.fade = 1; this.other?.set(0, 5); } if (T > 3.1) this.despawn();
  }

  // ---------- the last hunt: never one distance for long ----------
  // Four seconds of the same steps at the same distance are a clock. It comes nearer, stands, nothing; and then it has decided, or its light is on your other side, or it goes.
  get late() { const p = this.world.G.player.pos; return p.level === 0 && P.sOf(p.x, p.z) > P.S.bog1; }
  get soft() { const p = this.world.G.player.pos; return P.sOf(p.x, p.z) > P.S.hatch2 - 5; }      // so near home it only shows that it could
  restless(dt, d) { const h = this.hold ||= { d, t: 0 }; if (Math.abs(d - h.d) > 2.5) { h.d = d; h.t = 0; } else h.t += dt; return h.t > 1.8; }
  doBeat(dt, t, G, v) {
    const p = G.player, pl = p.pos, q = this.pos, d = this.near, B = this.beat ||= { k: 'come', t: 0, to: Math.max(this.soft ? 15 : 12, d - 7), d0: d, near: d < (this.soft ? 16.5 : 13.5) || this.hold?.t > 2.3 }, next = k => { B.k = k; B.t = 0; }, round = () => { this.beats++; this.fade = 1; this.other?.set(0, 9); next('gone'); }; B.t += dt; this.mind = 'walk'; this.seen = damp(this.seen, 0.5, 1, dt);
    if (B.k === 'come') { this.go(pl.x, pl.z, d > B.to ? Math.min(3.5, v + 2.3) : 0, dt); const [a, b] = this.look(dt, this.yaw); this.stopT = 0; this.swing(dt, a, b, 22, t); if (B.near || B.t > 0.8 && d > B.d0 - 0.8) { if (this.beats >= (this.soft ? 1 : 2)) { this.leave(); return; } round(); } else if (d <= B.to || B.t > 3.2) next('stop'); }
    else if (B.k === 'stop') { this.go(q.x, q.z, 0, dt); this.face(this.toPlayer(), dt, 1.6); this.swing(dt, this.yaw, -0.45, 14, t); if (B.t > 1.0) { if (!B.near && !this.soft && this.clear(p) && d < DRAWN) return this.seek(pl, 0.12); if (this.beats >= (this.soft ? 1 : 2)) { this.leave(); return; } round(); } }
    else { this.go(q.x, q.z, 0, dt); this.swing(dt, this.yaw, -0.45, 14, t); if (B.t > 0.9) { // no click: it has not gone out, it has gone round
        const a0 = Math.atan2(q.x - pl.x, q.z - pl.z); let best = null, top = 0; for (let i = 0; i < 60; i++) { const a = a0 + rnd(1.5, 4.8), r = this.soft ? rnd(15, 21) : rnd(12, 17), x = pl.x + Math.sin(a) * r, z = pl.z + Math.cos(a) * r, y = this.world.groundAt(x, z) + 1.5; const T = P.trail(x, z); if (T.d < 8 || P.inCabin(x, z, 1.5) || this.bad(x, z) || p.torchOn && this.seenBy(G, { x, y, z }, 18)) continue;      // never where you are about to walk
        const k = 1 + Math.random() + (this.world.blocked(x, y, z, p.eye.x, p.eye.y, p.eye.z, 'sight') ? 0 : 1); if (k > top) { top = k; best = { x, z }; } }
        if (best) { this.put(best.x, best.z); this.yaw = this.aim.y = this.toPlayer() + rnd(-0.5, 0.5); this.aim.vy = this.aim.vp = 0; this.body.snap(STAND()); this.pace = 0; } this.fade = 0; this.other?.set(1, 7); return this.seek(pl, 0.5); } }
    this.bear(dt);
  }
  seek(pl, err) { this.beat = null; this.hold = { d: this.distance(), t: 1.0 }; this.mind = 'search'; this.T = 0; this.lostT = 0.5; this.sure = !this.soft; this.err = err * (Math.random() < 0.5 ? 1 : -1); this.mark.x = pl.x; this.mark.z = pl.z; }

  // at you, and at the last moment past you
  doPass(dt, t, G) {
    const p = G.player, pl = p.pos, q = this.pos, d = this.near; this.treads(true, dt); if (!this.tree && !this.leg && d > 5) this.tree = this.between(G, q.x, q.z);
    if (this.tree && !this.leg) { // it has you in its hands, and there is a trunk
      const T = this.tree, l = Math.hypot(T.x - pl.x, T.z - pl.z) || 1, fx = (T.x - pl.x) / l, fz = (T.z - pl.z) / l, sd = T.r + 0.20, gx = T.x + fx * (T.r + 0.24) - fz * sd, gz = T.z + fz * (T.r + 0.24) + fx * sd, far = Math.hypot(gx - q.x, gz - q.z); if (l < 1.6) this.tree = null;
      else { if (far < 0.3 || this.T > 5.5 && far < 1.5) { this.treads(false); this.sound('thud', { pos: this.at_().clone().setY(q.y + 1.2), gain: 1.1, rate: 1.2 }); this.sound('cloth_wet', { pos: { ...this.at_() }, gain: 0.9 }); this.go(q.x, q.z, 0, dt); this.pace = 0; return this.pastNow(); } if (this.T > 7) this.tree = null; return this.run(dt, G, gx, gz, Math.min(6.4, Math.max(1.6, far * 3.2), this.T < 2.4 ? far / Math.max(0.12, 2.45 - this.T) : 99), p, d); }
    } let a = Math.atan2(pl.x - q.x, pl.z - q.z); if (!this.leg) { if (d > 5 || !this.passed) { const room = s => { let n = 0; const X = Math.sin(a), Z = Math.cos(a); for (const o of [-3, -1.5, 0, 1.5, 3]) if (this.bad(pl.x + Z * s * 1.75 + X * o, pl.z - X * s * 1.75 + Z * o)) n--; const w = Math.sin(diff(Math.atan2(-Math.sin(p.yaw), -Math.cos(p.yaw)), a + Math.PI)); return n + (w * s > 0 ? 0 : 0.2); }, s = this.passed && d < 9 ? this.passed.s : room(1) >= room(-1) ? 1 : -1; this.passed = { a, s }; } a = this.passed.a; }
    else a = this.passed.a; const X = Math.sin(a), Z = Math.cos(a), k = this.passed.s, sx = pl.x + Z * k * 1.75, sz = pl.z - X * k * 1.75, al = (q.x - sx) * X + (q.z - sz) * Z; if (al > -0.6) this.leg = 1; if (this.leg && al > 3.6 || this.leg && this.stuck > 0.3 || this.T > 9) return this.pastNow();
    const gx = this.leg ? sx + X * 6 : sx, gz = this.leg ? sz + Z * 6 : sz; this.run(dt, G, gx, gz, 6.4, p, d); if (d < 1.4) { const x = q.x - pl.x, z = q.z - pl.z, l = Math.hypot(x, z) || 1; this.world.move(q, x / l * (1.4 - d), z / l * (1.4 - d), 0.26, 1.9); }
  }
  goDark(G) { this.beat = this.hold = this.gain = null; this.fade = 0; const p = G.player.pos, q = this.pos; this.click(false); this.mind = 'dark'; this.T = 0; this.hush = lerp(1.1, 0.9, this.pressure); this.lost = false; this.lostT = 0; this.mark.x = p.x; this.mark.z = p.z; this.d0 = Math.max(1, Math.hypot(p.x - q.x, p.z - q.z)); this.from = { x: q.x, z: q.z }; this.passT = 0; this.ranT = 0; this.best = 99; this.held_ = 0; this.slip = 0; this.slipS = 1; this.onYou = 0; this.spotted = 1; this.stopT = 0; this.passed = null; this.teach = false; this.tree = null; this.leg = 0; this.onDark?.(this); }
  doDark(dt, t, G, shut) {
    const p = G.player, pl = p.pos, q = this.pos, d = this.near, w = this.body, moving = Math.hypot(p.vel?.x ?? 0, p.vel?.z ?? 0); this.seen = 1; this.swing(dt, this.yaw, -0.3, 20, t); if (this.T < this.hush) { this.go(q.x, q.z, 0, dt); this.face(this.toPlayer(), dt, 5); return void this.bear(dt); }
    if (shut || !p.alive) return this.pastNow(); if (this.teach) return this.doPass(dt, t, G); this.treads(true, dt); const see = this.clear(p) && Math.abs(pl.y - q.y) < 2; this.lostT = see ? 0 : this.lostT + dt; if (this.lostT > 0.28 && moving < 0.5 && this.covered(p)) this.lost = true; if (this.lost && moving > 0.7 && d < 12) this.lost = false;    // a trunk somewhere on the way hides nobody: only the one you stand behind
    if (!this.lost && (see || moving > 0.7)) { this.mark.x = pl.x; this.mark.z = pl.z; }
    if (d < 1.12 && see && !this.lost && this.T >= 2.5 && Math.abs(pl.y - q.y) < 1.3) { this.bear(dt); return this.catch(); }
    let gx = this.mark.x, gz = this.mark.z; if (this.lost) { // where you were, and on past it, on the free side of the trunk
      if (!this.passed) { const M = this.mark, a = Math.atan2(M.x - q.x, M.z - q.z), sx = Math.cos(a), sz = -Math.sin(a), room = s => { let n = 0; for (const o of [-1.5, 0, 1.5, 3.5]) { const x = pl.x + sx * s * 1.45 + Math.sin(a) * o, z = pl.z + sz * s * 1.45 + Math.cos(a) * o; if (this.world.blocked(x, q.y + 0.7, z, x + Math.sin(a) * 0.8, q.y + 0.7, z + Math.cos(a) * 0.8, 'solid')) n--; } const c = (q.x - pl.x) * sx + (q.z - pl.z) * sz; return n + (c * s > 0 ? 0.6 : 0); }, s = room(1) >= room(-1) ? 1 : -1; this.best = 99; this.passed = { a, s, x1: pl.x + sx * s * 1.45, z1: pl.z + sz * s * 1.45, x2: pl.x + sx * s * 1.2 + Math.sin(a) * 9, z2: pl.z + sz * s * 1.2 + Math.cos(a) * 9, leg: 0 }; }
      const b = this.passed, al = (q.x - b.x1) * Math.sin(b.a) + (q.z - b.z1) * Math.cos(b.a); if (al > -0.5 && !b.leg) { b.leg = 1; this.best = 99; } gx = b.leg ? b.x2 : b.x1; gz = b.leg ? b.z2 : b.z1; if (b.leg && (Math.hypot(gx - q.x, gz - q.z) < 1 || al > 8) || b.leg && this.stuck > 0.3 || (this.passT += dt) > 9) return this.pastNow(); }
    else { this.passed = null; if (this.T > 20) return this.pastNow(); }
    if (this.late && !this.lost && d > 3 && this.restless(dt, d) && this.hold.t > 2.6) return this.pastNow();
    if (!this.late || this.lost || d < 8.5 || !this.gain || d < this.gain.d - 1) this.gain = { d, t: 0 }; else if ((this.gain.t += dt) > 3.2) return this.pastNow(); else if (this.gain.t > 0.9 && see && moving < 3) { // it gets nowhere there: round it, unseen, and on from where the way is free
      const a0 = Math.atan2(q.x - pl.x, q.z - pl.z); let best = null, top = 0; for (let i = 0; i < 70; i++) { const a = a0 + rnd(-0.22, 0.22), r = clamp(d - rnd(1, 5), 7.5, 18), x = pl.x + Math.sin(a) * r, z = pl.z + Math.cos(a) * r; if (this.bad(x, z) || P.inCabin(x, z, 0.5) || p.torchOn && this.snuff < 0.7 && this.seenBy(G, { x, y: this.world.groundAt(x, z) + 1.4, z }, 17)) continue; const k = 1 + (this.way({ x, z }, pl) ? 2 : 0) - Math.abs(diff(a, a0)) * 0.4; if (k > top) { top = k; best = { x, z }; } }
      if (best) { this.put(best.x, best.z); this.body.snap(); this.best = 99; this.held_ = 0; this.slip = 0; this.gain = null; } }
    const lit = p.torchOn && this.snuff < 0.6 && d < 17 && this.seenBy(G, this.head, 17); let v = 5.8; if (d > 11 && !lit) v = Math.min(8, v + (d - 11) * 0.95); if (this.T < 2.5 && !this.lost) v = Math.min(v, Math.max(0, (d - 1) / (2.52 - this.T))); this.run(dt, G, gx, gz, v, p, d);
    if (this.lost && d < 0.75) { const x = q.x - pl.x, z = q.z - pl.z, l = Math.hypot(x, z) || 1; this.world.move(q, x / l * (0.75 - d), z / l * (0.75 - d), 0.26, 1.9); }
  }
  run(dt, G, gx, gz, v, p, d) {
    const q = this.pos, far = Math.hypot(gx - q.x, gz - q.z); // caught between trunks: a step aside, or, where nobody can see it, straight through
    this.best = Math.min(this.best, far + 0.4); if (far < this.best) { this.best = far; this.held_ = 0; } else if ((this.held_ += dt) > 0.45) { this.held_ = 0; this.best = far; const X = (gx - q.x) / (far || 1), Z = (gz - q.z) / (far || 1); if (!this.hop(G, X, Z, far)) { this.slip = 0.5; this.slipS *= -1; } }
    if ((this.slip -= dt) > 0) { const X = (gx - q.x) / (far || 1), Z = (gz - q.z) / (far || 1); this.go(q.x + (Z * this.slipS + X * 0.3) * 3, q.z + (-X * this.slipS + Z * 0.3) * 3, Math.min(v, 7), dt, 7); }
    else if (far > 0.1) this.go(gx, gz, v, dt, 7); this.bear(dt);
  }
  pastNow() { this.treads(false); this.why = [this.lost, this.T.toFixed(1), this.passT.toFixed(1), this.passed?.leg, this.stuck.toFixed(1), this.near.toFixed(1)].join('/'); this.mind = 'past'; this.T = 0; this.hush = this.teach ? 1.3 : this.late ? rnd(3.2, 3.9) : rnd(4.4, 6.2); this.seenPast = 0; this.walkTo = null; this.pastYaw = this.teach ? this.toPlayer() + Math.PI : this.yaw + rnd(-0.35, 0.35); this.gasped = false; this.onPast?.(this); this.lost = false; }
  // It has run past you. It stands there and breathes. Then the light comes on, the wrong way round.
  doPast(dt, t, G) {
    const q = this.pos; this.seen = damp(this.seen, 0.5, 1, dt); if (!this.teach && this.T > 1.6 && this.T < this.hush - 0.8) { if (!this.walkTo) { const b = this.toPlayer() + Math.PI; let a = b + rnd(-0.9, 0.9); for (let i = 0; this.late && i < 14 && !this.way(q, { x: q.x + Math.sin(a) * 3, z: q.z + Math.cos(a) * 3 }); i++) a = b + rnd(-0.4, 0.4) * (1 + i * 0.3); this.walkTo = { a }; } const a = this.walkTo.a; this.go(q.x + Math.sin(a) * 4, q.z + Math.cos(a) * 4, 1.3, dt); this.pastYaw = this.yaw; } else this.go(q.x, q.z, 0, dt);      // the light comes on again, but not where it stopped
    if (this.T > 0.5 && !this.gasped) { this.gasped = true; this.runner = false; this.sound('breath_near', { pos: this.head.clone(), gain: 0.8 }); } if (this.T > this.hush && !this.lamp) { this.aim.y = this.pastYaw; this.aim.p = -0.25; this.click(true, true); }
    const sw = this.lamp ? (this.teach ? 0.25 : 0.75) * Math.sin((this.T - this.hush) * 0.9) : 0; let y = this.pastYaw + sw; const to = this.toPlayer(), g = diff(y, to); if (Math.abs(g) < 1.35) y = to + Math.sign(g || 1) * 1.35; this.swing(dt, y, -0.12, 18, t); this.face(this.aim.y, dt, 1.4); this.bear(dt);
if (this.teach) {
      const T = this.tree; if (T) { // one hand comes round the trunk and stays there. Then its light, away from you, and it stands dark in front of it
        const p = G.player.pos, l = Math.hypot(p.x - T.x, p.z - T.z) || 1, fx = (p.x - T.x) / l, fz = (p.z - T.z) / l, gr = this.body.grip.R, ox = fz * 0.72 + fx * 0.69, oz = -fx * 0.72 + fz * 0.69, k = smooth((this.T - 0.15) / 0.5), w = this.body.want; gr.n.set(-ox, 0, -oz); gr.p.set(T.x + ox * T.r, q.y + 1.30, T.z + oz * T.r); gr.f.set(-fz * 0.8, 0.45, fx * 0.8); gr.f.addScaledVector(gr.n, -gr.f.dot(gr.n)).normalize(); w.R = arm(0.2, -0.2, 0.3, { ww: k, curl: 0.22, e: 0.6 }); w.side = 0.05; w.roll = 0.10; w.lean = 0.12; this.yaw = damp(this.yaw, this.yaw + diff(to, this.yaw), 6, dt);
        if (this.lamp) this.swing(0, 0, 0), this.ray = [to + Math.PI - 0.16 + 0.10 * Math.sin(this.T * 0.9), -0.10], this.aim.y = this.ray[0]; }
      if (this.lamp && this.open(G, q.x, q.z) > 1) this.seenPast += dt; if (this.T > this.hush + 5.5 || this.T > this.hush + 3 && this.seenPast > 2.6) { this.doubt = 1; this.leave(); } return; }
    if (this.late && this.T > this.hush + 2.8) return this.leave(); if (this.T > this.hush + 5.5) { this.gasped = false; this.mind = 'walk'; this.T = 0; this.nextLook = lerp(20, 11, this.pressure) * rnd(0.9, 1.3); const s = P.trail(q.x, q.z); this.side = s.side || 1; this.off = 14; this.gazeT = 0; }
  }

  // ---------- it has you ----------
  catch() {
    if (this.state === 'grab' || this.lessonOn) return; this.treads(false); const G = this.world.G, p = G.player; this.pos.level = p.pos.level; this.dirG = null; this.t0 = 0; this.doGrab(0, G); this.body.snap(); this.setHead(); this.carry(0); this.body.snap(); this.lamp = false; this.click(true, true); this.other?.set(1, 90); this.seen = 1; this.runner = false; super.catch();
  }
  // not behind the trunk you hid behind: the nearest side of you where nothing stands between
  room(e, u) { const W = this.world, a0 = Math.atan2(u.x, u.z), ok = a => { const X = Math.sin(a), Z = Math.cos(a); for (const s of [-0.34, -0.17, 0, 0.17, 0.34]) for (const h of [-0.05, -0.6]) if (W.blocked(e.x, e.y + h, e.z, e.x + X * 0.95 + Z * s, e.y + h, e.z + Z * 0.95 - X * s, 'sight') || W.blocked(e.x, e.y + h, e.z, e.x + X * 0.95 + Z * s, e.y + h, e.z + Z * 0.95 - X * s, 'solid')) return false; return true; };
    for (let i = 0; i < 24; i++) { const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.26; if (ok(a)) return { x: Math.sin(a), z: Math.cos(a) }; } return u; }
  doGrab(dt, G) {
    const e = G.camera.position, q = this.pos, T = this.t0 += dt; if (!this.dirG) { const x = q.x - e.x, z = q.z - e.z, l = Math.hypot(x, z); this.dirG = l > 0.05 ? { x: x / l, z: z / l } : { x: Math.sin(G.player.yaw), z: Math.cos(G.player.yaw) }; this.dirG = this.room(e, this.dirG); if (!this.lamp) this.click(true, true); }
    // upright, its eyes level with yours: the lamp straight into the lens, then it sinks to his chest and lights him from below. He does nothing.
    const u = this.dirG, B = this.body, l0 = this.lean = 0.74 * smooth((T - 0.58) / 0.11), near = lerp(lerp(0.48, 0.40, smooth(T / 0.55)), 0.062, l0); let hi = 0; if (T > dt * 1.5) { const f = B.out(B.face.x, B.face.y, B.face.z, V()), g = Math.min(1, dt * (22 + 10 * l0)); this.reach = clamp(this.reach + (near - ((f.x - e.x) * u.x + (f.z - e.z) * u.z)) * g, 0.12, 1.4); this.sink = clamp(this.sink + (f.y - e.y + 0.01 + 0.045 * l0) * Math.min(1, dt * (12 + 20 * l0)), 0, 1.3); } else { this.reach = 0.52; this.sink = clamp(1.63 - (e.y - this.world.groundAt(q.x, q.z, q.level)), 0, 1.3); }
    const R = this.reach, k = this.sink; q.x = e.x + u.x * R; q.z = e.z + u.z * R; q.y = this.world.groundAt(q.x, q.z, q.level); this.yaw = Math.atan2(-u.x, -u.z); const low = clamp((k - 0.35) / 0.8), w = B.want = STAND(); Object.assign(w, { lean: 0.04 + low * 0.60, bend: 0.06 + low * 0.45, drop: Math.min(k * 0.8, 0.70), sz: -low * 0.2, look: 0.9, pitch: 0, yaw: 0, hyaw: 0, twist: 0, roll: 0 });
    // The lamp stays in your eyes from first to last: straight into the lens, then just under his chin. All there is of him is what it throws back. At the end he leans in.
    const c = smooth((T - 0.04) / 0.08), l = this.lean, rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw), g = this.grabAt ||= V(), fw = lerp(lerp(0.17, 0.27, c), 0.075, l), si = lerp(0.01, 0.035, c), dn = lerp(lerp(-0.01, -0.105, c), -0.095, l), U = V(e.x + u.x * fw + rx * si, e.y + dn, e.z + u.z * fw + rz * si), D = V(e.x - U.x, e.y - 0.02 - U.y, e.z - U.z).normalize();
    g.copy(U).addScaledVector(D, -0.125); this.ray = [Math.atan2(D.x, D.z), Math.asin(D.y)]; this.power = 14; this.dim = lerp(0.35, 0.24, c); this.blaze = T < 0.13 ? 1 : 0; if (T >= 0.13 && T < 0.18 && G.pipe) G.pipe.snap = 2;      // the camera would close down for the lens and lose the face
    NEAR.value = T < 0.13 ? 0.005 : 0.115 * (1 - 0.35 * l); this.place();
  }

  // ---------- every frame ----------
  puff(dt, G) {
    const s = this.smoke, h = this.head, p = G.player, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); const hard = this.mind === 'past' || this.mind === 'dark';
    if ((this.breathT -= dt) < 0) { this.breathN = ((this.breathN || 0) + 1) % 5; this.breathT = this.breathN ? 0.09 : hard ? 0.9 : rnd(2.4, 3.4); const m = s.p[s.i++ % s.N]; m.age = 0; m.p.set(h.x + fx * 0.03, h.y - 0.05, h.z + fz * 0.03); m.v.set(fx * 0.5 + rnd(-0.06, 0.06), rnd(-0.06, 0.02), fz * 0.5 + rnd(-0.06, 0.06)); m.r = Math.random(); }
    for (let i = 0; i < s.N; i++) { const m = s.p[i], k = (m.age += dt) / 2.0; m.v.multiplyScalar(Math.exp(-1.9 * dt)); m.v.y += 0.10 * dt; m.v.x += 0.06 * dt; m.p.addScaledVector(m.v, dt); s.at.setXYZW(i, m.p.x, m.p.y, m.p.z, k > 1 ? 0 : 0.03 + 0.22 * Math.sqrt(clamp(k))); s.k.setXY(i, k > 1 ? 0 : clamp(k * 6) * (1 - k) ** 2 * (this.state === 'grab' ? 0.07 : 0.16), m.r); } s.at.needsUpdate = s.k.needsUpdate = true;
    const T = p.torch, d = Math.hypot(h.x - p.eye.x, h.z - p.eye.z); let lit = this.lamp ? 0.10 * (1 - this.snuff) : 0.004; if (p.torchOn && T && this.snuff < 0.5) { const a = V().subVectors(h, T.position).normalize(), b = V().subVectors(T.target.position, T.position).normalize(); lit += smooth((a.dot(b) - Math.cos(T.angle)) / 0.1) * Math.min(0.35, 2.4 / (1 + d * d * 0.32)); } s.m.material.uniforms.lit.value = lit;
  }
  update(dt, t, G) {
    if (!dt || !this.active) return; this.age += dt; const B = this.body, q = this.pos; this.near = this.distance(); AIR.t.value = t % 600; AIR.k.value = q.level === -1 ? 55 : 1; const st = this.state; if (st !== 'grab') { this.grabAt = null; this.dim = undefined; this.power = LAMP.power; NEAR.value = 0; }
    B.cloth_.userData.red.value = this.state === 'grab' ? 3 : t % 1.6 < 1 ? 1 : 0; { const l = B.cloth_.userData.lamp.value, v = (this._w ||= V()).copy(this.lens).applyMatrix4(G.camera.matrixWorldInverse); l.set(v.x, v.y, v.z, (this.lamp ? (this.other?.level ?? 1) : 0) * (st === 'grab' ? lerp(0.30, 0.08, this.lean || 0) : 1)); } const seen = this.seenBy(G, this.head, q.level === -1 ? 30 : 70) || this.seenBy(G, this.lens, 70); this.unseen = seen ? 0 : this.unseen + dt; if (seen) this.everSeen = true;
    { const w = st === 'grab' || this.lessonOn && this.L.n === 1 ? 1 : st === 'hunt' && this.mind === 'dark' && this.T > (this.teach ? 0.04 : 0.25) ? (this.teach ? 1 : clamp((18 - this.near) / 4)) : st === 'hunt' && this.mind === 'past' ? (this.teach || !this.lamp && this.T < 2.2 ? 1 : 0) : 0; this.snuff = damp(this.snuff, w, w > this.snuff ? 16 : this.lessonOn ? 9 : 1.6, dt); }      // your torch fails while it runs: it is never seen lit from the front
    if (st === 'grab') { this.doGrab(dt, G); B.look.copy(G.camera.position); B.lookOn = true; }
    else if (st === 'hunt') this.think(dt, t, G);
    else if (st === 'lesson') { this.doLesson(dt, t, G); if (!this.active) return; this.bear(dt); this.seen = 0; }
    else if (st === 'leave') { this.doLeave(dt, t, G); if (!this.active) return; this.bear(dt); this.seen = 0; }
    else if (this.escort) { this.doEscort(dt, t, G, this.copy(dt, G.player)); if (!this.active) return; this.bear(dt); this.seen = 0; }
    else { // on show: it only stands there. Its hand is never quite still
      this.seen = 0; const n = this.pose; B.want = this.stance(n); B.vel.set(0, 0, 0); if (n === 'pen' && this.turned && !this._tu && this.unseen > 0.3) { this._tu = true; const c = this.cell, p = G.player.pos; q.x = clamp(lerp(q.x, p.x, 0.75), c.x0 + 0.4, c.x1 - 0.4); q.z = c.z0 + 0.26; this.yaw = Math.PI; q.y = this.world.groundAt(q.x, q.z, q.level); this.place(); B.look.copy(G.player.eye); B.lookOn = true; B.snap(this.stance(n)); }
      if (n === 'light') { const e = G.player.eye; this.swing(dt, Math.atan2(e.x - q.x, e.z - q.z) + 0.02 * Math.sin(t * 0.7), Math.atan2(e.y - this.lens.y, this.near), 14, t); this.face(this.aim.y, dt, 1.5); } else if (n === 'far') { const [a, b] = this.look(dt, this.yaw); this.swing(dt, a, b, 20, t); } else this.swing(dt, this.yaw + 0.12 * Math.sin(t * 0.31), n === 'back' ? -0.10 : -0.34, 12, t); }
    if (st !== 'grab') { const L = this.lamp, D = this.dir; B.lookOn = true; if (st === 'hunt' && (this.mind === 'dark' || this.mind === 'search') || st === 'stand' && (this.pose === 'dark' || this.pose === 'peek' || this.pose === 'pen' && this._tu)) B.look.copy(G.player.eye); else if (L) B.look.copy(this.lens).addScaledVector(D, 8); else B.lookOn = false; }
    if (st !== 'stand' || this.escort) q.y = damp(q.y, this.world.groundAt(q.x, q.z, q.level), 12, dt); this.place(); this.carry(dt, t); B.update(dt, st === 'grab' ? 26 : 8, false); this.carry(dt, t); this.setHead(); if (st === 'grab') this.head.y += lerp(-0.045, 0.035, this.lean || 0); this.shine(dt, t, G); this.puff(dt, G);
  }
}
