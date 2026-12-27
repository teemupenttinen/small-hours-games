// Two fears in one night. The main creature takes something over from the second fear, so that the night is a third thing: a hunted thing that is wet, a voice that has a tape inside.
// A trait knows nothing of the main creature but what every fear keeps up (base.js: pos, yaw, head, state, active), so all 13 work with all 12 others. Each is a table of its own in ACT:
//   moved: it has gone one step more; waited: it stopped; hunt/calm: it is let loose, it withdraws; every: each frame. Each is also a warning that can be learnt, and has a small risk or a mercy. The rule of the main fear stays the rule.
// Between the hunts the trait goes about by itself, far from you (stray()): lamps die one after the other two rooms away, a wheel squeaks past a door. There is nobody there, only what will be there later.
// Nothing here is a danger by itself. The most it does is tell the main fear where you are (tellIt), never oftener than every few seconds, and only while it hunts.
//   const b = new Blend(G, main, second); b.set(0..1); b.update(dt, t) after the fears, every frame; b.reset(). new Blend(G) alone, once while the game loads, makes the shaders ready. For tests: b.now(x, z, yaw)
import * as THREE from 'three';
import * as P from '../plan.js';
const { clamp, lerp, ss, H } = P, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), TAU = Math.PI * 2, UP = V(0, 1, 0);

// ---------- words ----------
// name, line: for the end card. know: what can be learnt about it, said once, after it has happened
export const TRAITS = {
  dark: { name: 'It takes the light with it', line: 'The lamps came on again behind it. That is how you knew where it had been.', know: 'Where the lamps come back, it has gone.' },
  eyes: { name: 'It makes them look', line: 'Nine photographs on the seventh floor now face the other way.', know: 'They looked away a moment ago. It has been here.' },
  small: { name: 'It is lived in', line: 'Whatever it was, something else was using it as a house.', know: 'The threads hang high. One can go under them.' },
  deep: { name: 'It is wet', line: 'The carpet has been dried twice. It is still salt.', know: 'You stepped in it. That can be heard.' },
  tight: { name: 'It brings the walls', line: 'The corridor has been measured again. The figures have not been released.', know: 'You hold your breath, and the walls let go.' },
  hound: { name: 'It has your smell', line: 'It never saw you half as well as it smelled you.', know: 'The carpet keeps your smell. The hard floor does not.' },
  party: { name: 'It has a tape inside', line: 'Side B was worse.', know: 'When the music stops, it is listening.' },
  doctor: { name: 'It keeps a file', line: 'The notes were accurate. Somebody has corrected the spelling of your name.', know: 'It writes down where it is, too.' },
  fake: { name: 'It stands about', line: 'Facilities have counted the cabinets. There is one fewer than yesterday.', know: 'That was not there before.' },
  call: { name: 'It has a voice', line: 'The voice was right in every way, except for where it came from.', know: 'It is never where the voice is.' },
  fall: { name: 'It is too heavy', line: 'The sixth floor reports dust. There is nobody on the sixth floor.', know: 'The cracked floor gives. Go round, or go low.' },
  double: { name: 'It has your walk', line: 'Two people signed out tonight with the same name. One of them has your way of holding the pen.', know: 'It puts its feet where yours were. Do not go back the way you came.' },
  hush: { name: 'It listens', line: 'The recording has a gap of six seconds. In it, somebody holds their breath, and it is not you.', know: 'When the room goes quiet, be quiet too.' },
};
const PAIR = `
dark eyes|Night shift|Not the dark. That somebody is sitting in it, already facing you.
dark small|Under the lamp|You do not mind that it crawls. You mind not knowing how many.
dark deep|No bottom|You could bear the water if there were a light somewhere down in it.
dark tight|The cupboard|Somebody once shut a door on you as a joke, and went to lunch.
dark hound|Eyeshine|That it has watched you look for it.
dark party|Surprise|An unlit room full of people who hold their breath until you come in.
dark doctor|Lights out on the ward|That the examination goes on after the lamp has been switched off.
dark fake|The coat on the door|That it is a coat only for as long as the light is on.
dark call|Power cut|Saying hello into a dark flat, out of habit, and being answered.
dark fall|One step more|The step at the bottom of unlit stairs, the one that is not there.
eyes small|Compound|Being looked at by something with more eyes than you can meet.
eyes deep|Glass bottom|Leaning over the side of the boat and finding that it was leaning too.
eyes tight|Eight persons, 630 kg|Seven strangers in a lift, all turned the wrong way round.
eyes hound|Do not stare|You were taught not to look it in the eye. Nobody said what to do when it looks first.
eyes party|Speech|The talk dies down, the glasses go up, and it is your turn.
eyes doctor|Second opinion|That all of them have read your file, and are being kind about it.
eyes fake|Portrait|Faces that are only paint until you have walked past.
eyes call|Camera on|Somebody you love, on the screen, listening, not blinking.
eyes fall|Ledge|Not the drop. The people below, who have stopped to watch.
small deep|Weed|What touched your leg let go when you noticed.
small tight|Insulation|That the walls are hollow, and the hollow is let.
small hound|Host|Not the animal. What it carries in its coat.
small party|Buffet|The plate nobody cleared away, and the icing, which moves.
small doctor|Sample|That they take something out of you and have to put a lid on it.
small fake|Upholstery|A chair that is warm, gives a little, and then rearranges itself.
small call|Noise on the line|A crackling in the receiver that turns out to be on your side.
small fall|Dry rot|There has been nothing under the carpet for years except those who ate it.
deep tight|Air pocket|A hand's breadth of air under a ceiling, and water in no hurry.
deep hound|Along the shore|Being followed from the water by something that does not need the shore.
deep party|Staff cruise|Dance music, heard from below the hull.
deep doctor|Drainage|How much of it they get out of you, and that they keep it.
deep fake|High polish|A black floor that is a floor until somebody steps on it.
deep call|Bad connection|A voice you know, with water in it.
deep fall|Diving tower|Your feet have left the board and nobody has checked the pool.
tight hound|Burrow|Crawling to where it is narrow and safe, and finding the place taken.
tight party|Musical chairs|One seat too few, and the game is played in a cupboard.
tight doctor|The tube|Twenty minutes, they said. You have stopped hearing them behind the glass.
tight fake|Party wall|The room is smaller than on the drawings. Something is using the difference.
tight call|Between floors|You press the alarm in the lift and know the voice that answers.
tight fall|Shaft|That the floor goes first and the walls stay.
hound party|Forfeit|Everybody else was given a hat. You were given a head start.
hound doctor|Humane|Being held still, gently, by somebody who has done this to dogs.
hound fake|Hearth rug|That it is not asleep in front of the fire, and not a rug.
hound call|Whistle|Being called the way one calls an animal, and coming.
hound fall|Driven game|Running well, in the only direction that was left open.
party doctor|Laughing gas|That they are still smiling when they stop talking to you.
party fake|Cake|Somebody was to jump out of it. The party was cancelled. Nobody told them.
party call|Happy birthday|A whole room singing your name over the telephone, on the wrong day.
party fall|Balcony|A warm hand between your shoulder blades, meant as a joke.
doctor fake|Instruments|The table is not there to hold the instruments. It is the largest of them.
doctor call|Results|The clinic rings, and begins by asking whether you are sitting down.
doctor fall|Counting back|Ten, nine, eight, and what is under seven.
fake call|Impression|That it has practised being somebody you would open the door to.
fake fall|Trapdoor|Of all the things in the room, the floor was the one you never checked.
call fall|Stairwell|You call down to see who is there, and the answer takes too long to reach you.
dark double|Mirror at night|Passing the hall mirror without the light on, and hearing only one of you stop.
eyes double|Lookalike|That they are all looking at you, and are pleased with the other one.
small double|Shed skin|Something has come out of it, and it has kept the shape.
deep double|Reflection|The face in the water was there before you leaned over.
tight double|Room for one|There is space for exactly one of you in here, and it was here first.
hound double|Scent|The dog comes home, sniffs your hand, and goes to stand beside the other one.
party double|Plus one|Everybody says how much fun you were last night. You were at home.
doctor double|Mistaken identity|The bracelet has your name on it. The arm is not yours.
fake double|Copy|It has practised on the furniture. Now it is good enough for people.
call double|Your own number|You ring home from the train, and you answer.
fall double|Somebody ahead|You watch yourself step off, and you know how it felt.
dark hush|Holding your breath|Lying still in the dark so that it will think the bed is empty.
eyes hush|Pin drop|The whole room waits for you to make the first sound.
small hush|In the wall|It stops scratching whenever you stop breathing.
deep hush|Under the surface|Down there nothing can be heard, except by what lives there.
tight hush|Through the wall|An ear against the other side, exactly where your mouth is.
hound hush|Pricked ears|It is asleep until you swallow.
party hush|Hide and seek|Everybody has stopped giggling. Somebody is counting.
doctor hush|Stethoscope|The cold disc on your back, and nobody holding it.
fake hush|Listening post|You have told that chair everything.
call hush|Open line|Nobody speaks. It only wants to hear the room you are in.
fall hush|Down the shaft|You drop a coin, and wait, and something down there catches it.
double hush|Echo|You say nothing, and it is repeated.`;
// { 'dark eyes': { title, line } }, the names in the order of the interview
export const PAIRS = Object.fromEntries(PAIR.trim().split('\n').map(l => { const [k, title, line] = l.split('|'); return [k, { title, line }]; }));
export const pairOf = (a, b) => PAIRS[`${a} ${b}`] || PAIRS[`${b} ${a}`] || null;

// ---------- pictures ----------
// where each thing lies in assets/office/blend-a.webp (colour, cover) and blend-n.webp (lean, roughness): x, y, w, h. tools/office/blend-print.js reads this very line
const CELL = { smear1: [0, 0, 512, 512], smear2: [512, 0, 512, 512], pool1: [1024, 0, 512, 512], pool2: [1536, 0, 512, 512], clawWall: [0, 512, 512, 512], clawFloor: [512, 512, 512, 512], star: [1024, 512, 512, 512], crack: [1536, 512, 512, 512], stood: [0, 1024, 384, 384], web: [384, 1024, 384, 384], confetti: [768, 1024, 384, 384], drip: [1152, 1024, 256, 384], wheel: [1408, 1024, 256, 384], card1: [1664, 1024, 192, 288], card2: [1856, 1024, 192, 288], card3: [1664, 1312, 192, 288], card4: [1856, 1312, 192, 288], note1: [0, 1408, 448, 640], note2: [448, 1408, 448, 640], note3: [896, 1408, 448, 640], photoA1: [1344, 1600, 352, 224], photoA2: [1696, 1600, 352, 224], photoB1: [1344, 1824, 352, 224], photoB2: [1696, 1824, 352, 224], thread: [1344, 1408, 32, 192], strap: [1376, 1408, 32, 64], black: [1408, 1408, 64, 64], white: [1472, 1408, 64, 64], mount: [1536, 1408, 64, 64], hat: [1376, 1472, 128, 128], crepe: [1504, 1472, 128, 128] };
const SIZE = 2048, rect = n => { const [x, y, w, h] = CELL[n], e = 1.5; return [(x + e) / SIZE, 1 - (y + h - e) / SIZE, (x + w - e) / SIZE, 1 - (y + e) / SIZE]; }, RECT = Object.fromEntries(Object.keys(CELL).map(k => [k, rect(k)])); RECT.crepe1 = [RECT.crepe[0] + 1 / SIZE, RECT.crepe[1], RECT.crepe[0] + 29 / SIZE, RECT.crepe[3]];
const texture = srgb => { const t = new THREE.Texture(); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }, tA = texture(true), tN = texture(false);
const fetched = Promise.all([['a', tA], ['n', tN]].map(async ([n, t]) => { const i = new Image(); i.src = `assets/office/blend-${n}.webp`; await i.decode(); t.image = i; t.needsUpdate = true; })).catch(e => console.warn('blend: no pictures', e));   // begins with the import, so it is there before anything is built
export const load = () => [() => fetched];

// ---------- materials ----------
const uT = { value: 0 }, NORM = ['#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(texture2D(normalMap, vNormalMapUv).b, .04, 1.);'];
const change = (s, L) => { for (const [a, b] of L) { if (!s.includes(a)) console.warn('blend: no ' + a); s = s.replace(a, b); } return s; };
const taught = (m, key, vert, frag) => { m.onBeforeCompile = s => { s.uniforms.uT = uT; s.vertexShader = change(s.vertexShader, vert); s.fragmentShader = change(s.fragmentShader, frag); }; m.customProgramCacheKey = () => 'blend ' + key; m.name = 'blend ' + key; return m; };
// Lies on a floor or a wall, or hangs between two points (aHow.y = 1: a thread, always turned to the eye, never thinner than the camera can show). It ages by itself: aLife = born, seconds to appear, seconds to live, cover
const flatMat = () => taught(new THREE.MeshStandardMaterial({ map: tA, normalMap: tN, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'flat', [
  ['#include <common>', '#include <common>\nattribute vec4 aCell, aLife, aHow; uniform float uT; varying float vA, vWet; varying vec3 vWp; vec3 bC; float bW;'],
  ['#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vNormalMapUv = mix(aCell.xy, aCell.zw, uv);'],
  ['#include <beginnormal_vertex>', `float bt = uT-aLife.x; vA = aLife.w*smoothstep(0., max(aLife.y, .001), bt)*(1.-smoothstep(aLife.z*.65, aLife.z, bt)); vWet = aHow.x*(1.-.7*smoothstep(aLife.z*.3, aLife.z*.7, bt)); bC = cameraPosition-instanceMatrix[3].xyz; bC = vec3(dot(bC, instanceMatrix[0].xyz), 0., dot(bC, instanceMatrix[2].xyz)); bW = max(aHow.z, length(cameraPosition-instanceMatrix[3].xyz)*.0013);
   vec3 objectNormal = aHow.y > .5 ? normalize(bC+vec3(0., 1e-4, 0.)) : vec3(normal);`],
  ['#include <begin_vertex>', `vec3 transformed = position; if(aHow.y > .5){ transformed = normalize(vec3(bC.z, 0., -bC.x))*position.x*bW+vec3(0., position.y, 0.); vA *= mix(.45, 1., aHow.z/bW); } if(vA < .003) transformed = vec3(0.); vWp = (modelMatrix*instanceMatrix*vec4(transformed, 1.)).xyz;`]], [
  ['#include <common>', '#include <common>\nvarying float vA, vWet; varying vec3 vWp;'],
  ['#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vA; if(diffuseColor.a < .004) discard;'],
  [NORM[0], NORM[1] + ' roughnessFactor = mix(max(roughnessFactor, .3), roughnessFactor, step(.05, vWet));'],
  // a film of water keeps its shine however thin it is, and the ceiling lamps stand in it
  ['#include <opaque_fragment>', `if(vWet > .02){ vec3 n = inverseTransformDirection(normal, viewMatrix), v = normalize(cameraPosition-vWp), r = reflect(-v, n); float f = .02+.98*pow(1.-max(dot(n, v), 0.), 5.); vec3 lamp = vec3(0.); if(r.y > .02){ vec2 h = vWp.xz+r.xz*(2.58-vWp.y)/r.y; for(int i = 0; i < int(uGiP[5].w); i++){ vec4 l = uGiL[i], m = uGiB[i]; if(vWp.x < m.x || vWp.x > m.y || vWp.z < m.z || vWp.z > m.w) continue; vec2 d = smoothstep(vec2(-.05), vec2(.05), vec2(.58, .28)-abs(h-l.xz)); lamp += l.w*d.x*d.y*vec3(1., .97, .9); } }
   outgoingLight += (reflectedLight.directSpecular+reflectedLight.indirectSpecular)*(1./max(diffuseColor.a, .12)-1.)*vWet+lamp*f*1.2*vWet/max(diffuseColor.a, .12); }\n#include <opaque_fragment>`]]);
// Paper, card, crepe, frames. aPic.x: this face shows the picture that aOff points to; aPic.y: how much it sways
const thingMat = () => taught(new THREE.MeshStandardMaterial({ map: tA, normalMap: tN, roughness: 1, alphaTest: 0.55, side: THREE.DoubleSide }), 'thing', [
  ['#include <common>', '#include <common>\nattribute vec2 aPic, aOff; uniform float uT;'],
  ['#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vNormalMapUv = uv+aPic.x*aOff;'],
  ['#include <begin_vertex>', '#include <begin_vertex>\n if(aPic.y > 0.){ float s = instanceMatrix[3].x*3.+instanceMatrix[3].z*5.; transformed.xz += aPic.y*aPic.y*vec2(sin(uT*.8+s)+.4*sin(uT*2.1+s*2.), cos(uT*.67+s*1.7))*.035; }']], [NORM]);
// Eight legs. aLeg.x: when in the step, aLeg.y: how far from the body (0: the body itself). aGo: how fast, which one
const bugMat = () => taught(new THREE.MeshStandardMaterial({ color: 0x14100d, roughness: 0.38 }), 'bug', [
  ['#include <common>', '#include <common>\nattribute vec2 aLeg, aGo; uniform float uT;'],
  ['#include <begin_vertex>', '#include <begin_vertex>\n { float w = uT*(6.+26.*aGo.x)+aLeg.x+aGo.y; transformed.z += aLeg.y*sin(w)*.42*min(aGo.x*2., 1.); transformed.y += aLeg.y*max(0., cos(w))*.3*min(aGo.x*2., 1.); }']], []);
// Wall that leans out into the room. aWall: 0 along x or 1 along z, which way its picture runs, how far it stands out, which one
const SW = `float bSw(vec2 p, float a, float s){ float f = pow(max(cos(p.x*3.14159), 0.), 1.3)*(.3+.7*sin(3.14159*clamp(p.y/2.6, 0., 1.))); return a*f*(1.+.16*sin(p.x*9.+s*4.+uT*.5)*sin(p.y*2.7+s)+.05*sin(uT*1.3+p.y*4.))-.012; }`;
function wallMat(src) { const m = src.clone(), was = src.onBeforeCompile, key = (src.customProgramCacheKey?.() || '') + src.name, t = (src.userData.tile || 1).toFixed(3); taught(m, 'wall', [], []); m.onBeforeCompile = (s, r) => { was?.call(m, s, r); s.uniforms.uT = uT; s.vertexShader = change(s.vertexShader, [
  ['#include <common>', `#include <common>\nattribute vec4 aWall; uniform float uT; ${SW}`],
  ['#include <uv_vertex>', `#include <uv_vertex>\n { vec4 w = instanceMatrix*vec4(position, 1.); vec2 q = vec2((aWall.x > .5 ? w.z : w.x)*aWall.y, w.y)/${t};\n#ifdef USE_MAP\n vMapUv = q;\n#endif\n#ifdef USE_NORMALMAP\n vNormalMapUv = q;\n#endif\n#ifdef USE_ROUGHNESSMAP\n vRoughnessMapUv = q;\n#endif\n }`],
  ['#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n { float h = bSw(position.xy, aWall.z, aWall.w), l = length(instanceMatrix[0].xyz); objectNormal = normalize(vec3((h-bSw(position.xy+vec2(.02, 0.), aWall.z, aWall.w))/(.02*l), (h-bSw(position.xy+vec2(0., .04), aWall.z, aWall.w))/.04, 1.)); objectNormal.x *= l; }'],      // the instance is stretched along x only, and three divides by the square of that
  ['#include <begin_vertex>', '#include <begin_vertex>\n transformed.z = bSw(position.xy, aWall.z, aWall.w);']]); }; m.customProgramCacheKey = () => 'blend wall ' + key; return m; }

// ---------- shapes ----------
class Geo {
  constructor() { this.p = []; this.u = []; this.a = []; }
  // four corners, against the clock; soft: a number for each corner
  quad(a, b, c, d, cell, pic = 0, soft = [0, 0, 0, 0], r = RECT[cell]) { const q = [a, b, c, d], uv = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...q[i]); this.u.push(...uv[i]); this.a.push(pic, soft[i]); } return this; }
  box(x0, x1, y0, y1, z0, z1, cell) { const q = (...l) => this.quad(...l.map(i => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]), cell); q(4, 5, 7, 6); q(1, 0, 2, 3); q(5, 1, 3, 7); q(0, 4, 6, 2); q(6, 7, 3, 2); q(0, 1, 5, 4); return this; }
  sheet(w, h, nx, ny, cell, bend, pic = 1) { const R = RECT[cell], pt = (i, j) => { const u = i / nx, v = j / ny; return [(u - 0.5) * w, (v - 0.5) * h, bend(u, v)]; }; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) this.quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), cell, pic, undefined, [lerp(R[0], R[2], i / nx), lerp(R[1], R[3], j / ny), lerp(R[0], R[2], (i + 1) / nx), lerp(R[1], R[3], (j + 1) / ny)]); return this; }
  lathe(L, n, cell, cap) { const R = RECT[cell]; for (let j = 0; j < L.length - 1; j++) for (let i = 0; i < n; i++) { const p = (k, m) => { const a = k / n * TAU; return [Math.sin(a) * L[m][0], L[m][1], Math.cos(a) * L[m][0]]; }; this.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), cell, 0, undefined, [lerp(R[0], R[2], i / n), lerp(R[1], R[3], j / (L.length - 1)), lerp(R[0], R[2], (i + 1) / n), lerp(R[1], R[3], (j + 1) / (L.length - 1))]); } void cap; return this; }
  strip(pts, w, cell, pic = 0, soft = () => 0, side = null) { const R = RECT[cell]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], s = k => side(k / (pts.length - 1)), sa = s(i), sb = s(i + 1), e = (p, q, m) => [p[0] + q[0] * m * w / 2, p[1] + q[1] * m * w / 2, p[2] + q[2] * m * w / 2], f = k => soft(k / (pts.length - 1)), v = k => lerp(R[3], R[1], k / (pts.length - 1)); this.quad(e(b, sb, -1), e(b, sb, 1), e(a, sa, 1), e(a, sa, -1), cell, pic, [f(i + 1), f(i + 1), f(i), f(i)], [R[0], v(i + 1), R[2], v(i)]); } return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aPic', new THREE.Float32BufferAttribute(this.a, 2)); g.computeVertexNormals(); return g; }
}
// the number of each thing there can be, and its shape. Paper and cards lie with their back on y 0 once they are turned (LIE)
const FRAME = [0.36, 0.25], SHAPES = {
  note: [10, () => new Geo().sheet(0.21, 0.3, 7, 9, 'note1', (u, v) => 0.004 + 0.03 * clamp(u - 0.72) * 3.4 * v ** 2 + 0.012 * (1 - v) ** 3 + 0.003 * Math.sin(u * 5 + v * 3)).build()],
  card: [10, () => { const g = new Geo(), n = 34, r = k => 0.085 + 0.03 * Math.sin(k * TAU * 2 + 1) + 0.022 * Math.sin(k * TAU * 3), at = k => [Math.sin(k * TAU) * r(k) * 1.25 + 0.03 * Math.sin(k * 9), 0.052 + 0.16 - Math.cos(k * TAU) * r(k) * 1.75, 0.002 + 0.007 * Math.abs(Math.sin(k * TAU * 2.5))]; g.strip(Array.from({ length: n + 1 }, (_, i) => at(i / n)), 0.013, 'strap', 0, undefined, k => { const a = at(k - 0.01), b = at(k + 0.01), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0.35 * Math.sin(k * 21)]; }); return g.box(-0.037, 0.037, -0.054, 0.054, 0.001, 0.0032, 'white').sheet(0.072, 0.106, 1, 1, 'card1', () => 0.0036).build(); }],
  frame: [16, () => { const [w, h] = FRAME, b = 0.016, g = new Geo(); for (const [a, c, d, e] of [[-w / 2, w / 2, h / 2 - b, h / 2], [-w / 2, w / 2, -h / 2, -h / 2 + b], [-w / 2, -w / 2 + b, -h / 2 + b, h / 2 - b], [w / 2 - b, w / 2, -h / 2 + b, h / 2 - b]]) g.box(a, c, d, e, 0, 0.018, 'black'); g.sheet(w - 0.03, h - 0.03, 1, 1, 'mount', () => 0.008, 0); return g.sheet(0.262, 0.167, 1, 1, 'photoA1', () => 0.0095).build(); }],
  hat: [5, () => new Geo().lathe([[0.092, 0], [0.088, 0.002], [0.045, 0.108], [0.004, 0.212]], 22, 'hat').lathe([[0.096, 0.001], [0.093, 0.009], [0.088, 0.004]], 22, 'white').lathe([[0.001, 0.205], [0.016, 0.21], [0.02, 0.222], [0.013, 0.234], [0.001, 0.238]], 9, 'crepe').build()],
  crepe: [18, () => { const L = 1.15, n = 60, r = k => 0.004 + 0.03 * k; return new Geo().strip(Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return [Math.sin(k * 21) * r(k), -k * L, Math.cos(k * 21) * r(k)]; }), 0.034, 'crepe1', 1, k => k, k => [Math.cos(k * 21) * 0.86, 0.5, -Math.sin(k * 21) * 0.86]).build(); }],
  mug: [2, () => new Geo().lathe([[0.001, 0.004], [0.034, 0.004], [0.038, 0], [0.041, 0.006], [0.0415, 0.094], [0.0395, 0.096], [0.0375, 0.093], [0.037, 0.012], [0.001, 0.01]], 26, 'white').strip(Array.from({ length: 15 }, (_, i) => { const a = -0.25 + i / 14 * 3.64; return [0.041 + Math.sin(a) * 0.026 - 0.004, 0.05 + Math.cos(a) * 0.029, 0]; }), 0.012, 'white', 0, undefined, () => [0, 0, 1]).build()],
  pool: [8, () => new Geo().sheet(1, 1, 1, 1, 'pool1', () => 0).build()],
  crumb: [60, () => new Geo().quad([-0.5, -0.4, 0], [0.4, -0.5, 0.1], [0.5, 0.35, -0.05], [-0.3, 0.5, 0.12], 'mount').quad([0.4, -0.5, 0.1], [0.1, -0.2, -0.35], [0.2, 0.4, -0.3], [0.5, 0.35, -0.05], 'mount').build()],
};
// a flat body, a head, eight legs in two pieces each
function bug() {
  const p = [], l = [], tri = (a, b, c, k) => { p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) l.push(k[0], k[i + 1]); }, blob = (cz, rx, ry, rz, y) => { const n = 7, m = 4, at = (i, j) => { const a = i / n * TAU, b = j / m * Math.PI; return [Math.sin(b) * Math.cos(a) * rx, y + Math.cos(b) * ry, cz + Math.sin(b) * Math.sin(a) * rz]; }; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { tri(at(i, j), at(i + 1, j + 1), at(i, j + 1), [0, 0, 0, 0]); tri(at(i, j), at(i + 1, j), at(i + 1, j + 1), [0, 0, 0, 0]); } };
  blob(-0.26, 0.17, 0.12, 0.26, 0.17); blob(0.08, 0.12, 0.085, 0.15, 0.16); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.52, c = [s * 0.08, 0.17, 0.08 + a * 0.1], k = [s * (0.33 + 0.03 * (i % 2)), 0.31, 0.08 + a * 0.36], f = [s * (0.6 - 0.06 * Math.abs(i - 1.5)), 0, 0.1 + a * 0.82], ph = (i % 2 ? Math.PI : 0) + (s > 0 ? 0 : Math.PI) + i * 0.3, w = 0.016, off = q => [q[0], q[1], q[2] + w], up = q => [q[0], q[1] + w, q[2]]; for (const [A, B, x, y] of [[c, k, 0, 0.5], [k, f, 0.5, 1]]) { tri(A, B, off(B), [ph, x, y, y]); tri(A, off(B), off(A), [ph, x, y, x]); tri(A, up(A), B, [ph, x, x, y]); tri(up(A), up(B), B, [ph, x, y, y]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aLeg', new THREE.Float32BufferAttribute(l, 2)); g.computeVertexNormals(); return g;
}
const LIE = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2);

// Everything that can be shown, made once for a scene
const FLATS = 420, BUGS = 60;
class Kit {
  constructor(scene, world) {
    this.group = new THREE.Group(); this.group.name = 'blend'; scene.add(this.group); const inst = (g, attr, n) => { for (const [k, s] of attr) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } return g; };
    const mesh = (g, m, n, name) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.receiveShadow = true; o.name = 'blend ' + name; o.count = 0; o.visible = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(o); return o; };
    this.flat = mesh(inst(new THREE.PlaneGeometry(1, 1), [['aCell', 4], ['aLife', 4], ['aHow', 4]], FLATS), flatMat(), FLATS, 'flat'); this.flat.renderOrder = 1; const T = thingMat(); this.things = {};
    for (const [k, [n, f]] of Object.entries(SHAPES)) { const o = this.things[k] = mesh(inst(f(), [['aOff', 2]], n), T, n, k); o.castShadow = !['pool', 'note'].includes(k); }
    this.bugs = mesh(inst(bug(), [['aGo', 2]], BUGS), bugMat(), BUGS, 'bugs'); this.bugs.castShadow = true; const g = new THREE.PlaneGeometry(1, H, 36, 22); g.translate(0, H / 2, 0); this.wall = mesh(inst(g, [['aWall', 4]], 3), wallMat(world.M.paint), 3, 'wall');
    this.cab = cabinet(world); this.group.add(this.cab);
  }
}
// A cabinet like the others, of the same steel. Only it has no doors: all four sides are its back
function cabinet(W) {
  const B = [], add = (x0, x1, y0, y1, z0, z1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, t = W.M.metal.userData.tile || 0.5; for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)) > 0.5; u.setXY(i, (a ? p.getZ(i) : p.getX(i)) / t, (Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i)) / t); } B.push(g); }, w = 0.42, d = 0.23, h = 1.86;
  add(-w, w, 0.05, h, -d, d); add(-w + 0.02, w - 0.02, 0, 0.05, -d + 0.02, d - 0.02); add(-w - 0.004, w + 0.004, h, h + 0.022, -d - 0.004, d + 0.004); for (const s of [-1, 1]) { add(-w + 0.03, w - 0.03, 0.96, 0.966, s * (d + 0.0005) - 0.001, s * (d + 0.0005) + 0.001); for (const x of [-w + 0.012, w - 0.012]) add(x - 0.008, x + 0.008, 0.06, h - 0.01, s * d - 0.004, s * d + 0.004); }
  const P0 = [], N = [], U = [], I = []; for (const g of B) { const k = P0.length / 3; P0.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); U.push(...g.attributes.uv.array); I.push(...[...g.index.array].map(i => i + k)); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P0, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const m = new THREE.Mesh(g, W.M.metal); m.castShadow = m.receiveShadow = true; m.visible = false; m.name = 'blend cabinet'; return m;
}
const KITS = new WeakMap(), kitOf = G => { let k = KITS.get(G.scene); if (!k) KITS.set(G.scene, k = new Kit(G.scene, G.world)); return k; };
let WALLS = null;      // every free piece of painted wall: { room, axis, at, side (its normal), a, b }
function walls() { if (WALLS) return WALLS; WALLS = []; for (const r of P.ROOMS) for (const [axis, at, mid, a, b, side] of [['x', r.z0, r.z0 - 0.06, r.x0, r.x1, 1], ['x', r.z1, r.z1 + 0.06, r.x0, r.x1, -1], ['z', r.x0, r.x0 - 0.06, r.z0, r.z1, 1], ['z', r.x1, r.x1 + 0.06, r.z0, r.z1, -1]]) { const open = P.WALLS.filter(w => w.axis === axis && Math.abs(w.at - mid) < 0.09).flatMap(w => w.open).filter(o => o.u1 > a && o.u0 < b).sort((p, q) => p.u0 - q.u0); let u = a + 0.05; for (const o of [...open, { u0: b + 0.06, u1: b + 1 }]) { if (o.u0 - 0.11 - u > 0.5) WALLS.push({ room: r.id, mat: r.wall, axis, at, side, a: u, b: o.u0 - 0.11 }); u = Math.max(u, o.u1 + 0.11); } } return WALLS; }

export class Blend {
  constructor(G, main = null, second = null) { Object.assign(this, { G, main, second, W: G.world, kit: kitOf(G), k: 0, id: second?.name, m4: new THREE.Matrix4(), said: new Set() }); this.act = ACT[this.id] || {}; this.kit.owner?.reset(); this.kit.owner = this; this.blank(); }
  blank() {
    Object.assign(this, { q: { x: 0, z: 0, yaw: 0, v: 0, on: false, real: false }, step: { x: 0, z: 0, gone: 0 }, still: 0, went: 0, hunting: false, ghost: null, ghostT: rnd(9, 16), told: 0, flatN: 0, late: [], tiles: new Map(), had: {}, was: {}, bugs: [], webs: [], wallsOn: [], crumbs: [], pools: [], puddles: [], marks: [], notes: [], frames: [], lampD: null, trail: [], cards: 0, mem: {} }); this.voices = {};
    const K = this.kit; for (const o of [K.flat, K.bugs, K.wall, ...Object.values(K.things)]) { o.count = 0; o.visible = false; } K.cab.visible = false; K.flat.geometry.attributes.aLife.array.fill(0);
  }
  // how much of it there is. 0: it stops where it is and leaves things lie; reset() takes everything away
  set(k) { const was = this.k; this.k = clamp(+k || 0); if (this.k && !was) this.act.begin?.(this); if (!this.k) this.hush(); }
  hush() { for (const n in this.voices) this.voices[n]?.h?.stop?.(0.4); this.voices = {}; for (const n of Object.keys(this.had)) this.lift(n, 0); for (const n of Object.keys(this.was)) this.loop(n, 0); this.ghost = null; }
  reset() { this.hush(); for (const [t, o] of this.tiles) this.W.tiles?.set(t, o); this.act.end?.(this); this.k = 0; this.blank(); }

  // ---------- where it is ----------
  get close() { const p = this.G.player.pos; return this.q.on ? Math.hypot(p.x - this.q.x, p.z - this.q.z) : 99; }
  far(x, z) { const p = this.G.player.pos; return Math.hypot(p.x - x, p.z - z); }
  seen(x, y, z, r = 30) { const e = this.G.player.eye, dx = x - e.x, dy = y - e.y, dz = z - e.z, d = Math.hypot(dx, dy, dz) || 1, f = this.G.camera.getWorldDirection(this._f ||= V()), c = (dx * f.x + dy * f.y + dz * f.z) / d; return c < 0.55 || d > r || this.W.blocked(e.x, e.y, e.z, x, y, z, 'sight') ? 0 : c; }
  here(dt) {
    const m = this.main, q = this.q, r = m && P.roomAt(m.pos.x, m.pos.z), real = !!(m?.active && !m.facing && m.state === 'hunt' && !m.unseen && r && r.id !== 'exit' && Math.abs(m.pos.y || 0) < 3); let x, z, yaw = 0;
    if (real) { x = m.pos.x; z = m.pos.z; yaw = m.yaw; this.ghost = null; } else if (this.stray(dt)) ({ x, z, yaw } = this.ghost); else { q.on = q.real = false; q.v = 0; this.still = 0; return; }
    const d = q.on && q.real === real ? Math.hypot(x - q.x, z - q.z) : 9, jump = d > 1.2; q.v = jump ? 0 : lerp(q.v, d / Math.max(dt, 1e-3), 0.2); if (!jump && d > 1e-4) { const dx = (x - q.x) / d, dz = (z - q.z) / d; q.dx = lerp(q.dx ?? dx, dx, 0.25); q.dz = lerp(q.dz ?? dz, dz, 0.25); } Object.assign(q, { x, z, yaw, on: true, real }); q.dx ??= Math.sin(yaw); q.dz ??= Math.cos(yaw);
    const s = this.step; if (jump) { s.x = x; s.z = z; this.went = 0; this.still = 0; return; } const g = Math.hypot(x - s.x, z - s.z); if (g > 0.42) { const dx = (x - s.x) / g, dz = (z - s.z) / g; s.x = x; s.z = z; this.went += g; s.gone += g; this.act.moved?.(this, q, dx, dz, s.gone); }
    if (q.v < 0.12) { this.still += dt; if (this.still > 1.5 && this.went > 1.4) { this.went = 0; this.act.waited?.(this, q); } } else this.still = 0;
  }
  // Nobody hunts: its trace goes from one room to another, somewhere you are not
  stray(dt) {
    const m = this.main, g = this.ghost; if (g) { if (this.far(g.x, g.z) < 4.6 || !this.k) { this.ghost = null; return false; } if (g.wait > 0) { g.wait -= dt; return true; } const b = g.pts[g.i]; if (!b) { this.ghost = null; return false; } const dx = b.x - g.x, dz = b.z - g.z, d = Math.hypot(dx, dz), s = Math.min(d, 1.15 * dt); if (d > 1e-3) { g.x += dx / d * s; g.z += dz / d * s; g.yaw = Math.atan2(dx, dz); } if (d < 0.05) { g.i++; if (g.i === g.pts.length || g.i === g.stop) g.wait = g.i === g.pts.length ? 4 : 5; } return true; }
    if (!m?.active || m.facing || m.state === 'grab' || this.k < 0.1 || P.roomAt(this.G.player.pos.x, this.G.player.pos.z)?.id === 'exit' || (this.ghostT -= dt) > 0) return false; this.ghostT = rnd(24, 42) / (0.6 + 0.6 * this.k); return this.sendOut();
  }
  sendOut() { const L = P.ROOMS.filter(r => r.id !== 'exit' && r.id !== 'toilets'), pt = () => { const r = pick(L); return this.W.standNear(rnd(r.x0 + 0.6, r.x1 - 0.6), rnd(r.z0 + 0.6, r.z1 - 0.6), 1.5); }; for (let n = 0; n < 3; n++) { const a = pt(), b = pt(); if (!a || !b || this.far(a.x, a.z) < 7 || Math.hypot(a.x - b.x, a.z - b.z) < 6) continue; const pts = this.W.path(a.x, a.z, b.x, b.z); if (!pts || pts.some((p, i) => i && this.near(pts[i - 1], p) < 5.5)) continue; this.ghost = { x: a.x, z: a.z, yaw: 0, pts, i: 1, stop: Math.ceil(pts.length / 2), wait: 0 }; return true; } this.ghostT = 3; return false; }
  near(a, b) { const p = this.G.player.pos, dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)); return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z); }
  // seconds until the story lets it loose, or null when nobody knows
  comes() { const h = this.G.director?.H; if (!h?.list || !h.now) return null; const n = h.list[h.i + 1]; return h.now[0] === 'quiet' && n?.[0] === 'hunt' ? h.now[1] - h.t : null; }

  // ---------- what it may do ----------
  get risky() { return this.k > 0.45 && this.q.real && !this.main.facing; }                // from the second stage on, and only while it really hunts
  tellIt(loud, x, z) { if (this.second?.clash && this.main.state === 'hunt' || !this.risky || this.told > 0) return false; this.told = 4; const p = this.G.player.pos; this.main.hear(x === undefined ? p : { x, y: 0, z, level: 0 }, loud); return true; }
  learn() { const w = TRAITS[this.id]; if (!w || this.said.has('know')) return; this.said.add('know'); const D = this.G.director; if (D?.knew) return; if (D) D.knew = true; this.at(0.8, () => this.G.ui.say(w.know, 4.5)); }
  once(key, text, sound) { if (this.said.has(key)) return; this.said.add(key); this.G.ui.say(text, 4, sound); }
  at(secs, fn) { this.late.push([this.T + secs, fn]); }
  // a sound of ours, or the nearest thing there is while it has not been made
  snd(name, o, instead) { const a = this.G.audio, k = this.G.director?.haunt?.level ?? 1; if (k < 1) o = { ...o, gain: (o?.gain ?? 1) * k }; /* the long silence */ return a.play(a.bank && !a.bank[name] && instead ? instead : name, o); }
  voice(name, gain, pos, rate = 1) { const v = this.voices[name] ||= { h: null, g: 0, next: 0 }, a = this.G.audio; if (!v.h) { if (gain < 0.01 || this.T < v.next) return; v.next = this.T + 2; v.h = a.voice?.(name, pos, { gain: 0 }) || null; if (!v.h) return; } v.g = lerp(v.g, gain, 0.12); v.h.gain?.(v.g); v.h.move?.(pos); const s = v.h.v?.s; if (s?.playbackRate) s.playbackRate.value = rate; if (gain < 0.01 && v.g < 0.01) { v.h.stop?.(0.3); v.h = null; } }
  // picture and loops belong to whoever sets them. Ours is laid on top: base is what the others last wrote, and that is what stays when we let go
  _lay(o, mem, n, v) { const m = mem[n] ||= { base: o[n] || 0, last: null }; if (o[n] !== m.last) m.base = o[n] || 0; o[n] = m.last = Math.max(m.base, v); if (v <= 0) { o[n] = m.base; delete mem[n]; } }
  lift(n, v) { if (v > 0.002 || this.had[n]) this._lay(this.G.fx, this.had, n, v > 0.002 ? v : 0); }
  loop(n, v) { const L = this.G.audio.loops; if (L && n in L && (v > 0.002 || this.was[n])) this._lay(L, this.was, n, v > 0.002 ? v : 0); }
  tile(x, z) { const t = this.W.tiles?.at(x, z); return t && t.on && (!t.was || this.tiles.has(t)) ? t : null; }           // somebody else's hole is left alone
  hang(t, o) { if (!t) return; if (!this.tiles.has(t)) this.tiles.set(t, { on: t.on, dy: t.dy, dx: t.dx || 0, dz: t.dz || 0 }); this.W.tiles.set(t, o); }
  home(t) { const o = this.tiles.get(t); if (o) { this.W.tiles.set(t, o); this.tiles.delete(t); } }

  // ---------- leaving things ----------
  get ground() { const w = this.W.water; return w > 0.03 ? w + 0.004 : 0.004; }
  sunk() { return this.W.water > 0.03; }
  firm(x, z) { return this.main?.holds ? this.main.holds(x, z) : true; }                    // is there a floor at all
  // cell, where, dir: which way its top points (flat on the floor) or null: on a wall with normal n, top up (turn: radians). wet, tint of life
  mark(cell, x, y, z, w, h, { yaw = 0, n = null, turn = 0, cover = 1, grow = 0.05, life = 1e5, wet = 0 } = {}) {
    const X = this._x ||= V(), Y = this._y ||= V(), Z = this._z ||= V(); if (n) { Z.copy(n); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X); if (turn) { const c = Math.cos(turn), s = Math.sin(turn), a = X.x, b = X.y, d = X.z; X.set(a * c + Y.x * s, b * c + Y.y * s, d * c + Y.z * s); Y.crossVectors(Z, X); } } else { Z.set(0, 1, 0); Y.set(Math.sin(yaw), 0, Math.cos(yaw)); X.crossVectors(Y, Z); }
    return this._flat(this.m4.makeBasis(X.multiplyScalar(w), Y.multiplyScalar(h), Z).setPosition(x, y, z), cell, [this.T, grow, life, cover], [wet, 0, 0, 0]);
  }
  thread(a, b, width, cover, grow = 0.4) { const Y = (this._y ||= V()).subVectors(b, a), l = Y.length(), X = (this._x ||= V()).set(Y.z, 0, -Y.x); if (X.lengthSq() < 1e-8) X.set(1, 0, 0); X.normalize(); const Z = (this._z ||= V()).crossVectors(X, Y).normalize(); void l; return this._flat(this.m4.makeBasis(X, Y, Z).setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), 'thread', [this.T, grow, 1e5, cover], [0, 1, width, 0]); }
  _flat(m, cell, life, how) { const f = this.kit.flat, i = this.flatN % FLATS, g = f.geometry.attributes; this.flatN++; f.setMatrixAt(i, m); g.aCell.array.set(RECT[cell], i * 4); g.aLife.array.set(life, i * 4); g.aHow.array.set(how, i * 4); f.count = Math.min(FLATS, this.flatN); f.visible = true; f.instanceMatrix.needsUpdate = g.aCell.needsUpdate = g.aLife.needsUpdate = g.aHow.needsUpdate = true; return this.flatN - 1; }
  fade(i, secs = 0.5) { if (i < this.flatN - FLATS) return; const g = this.kit.flat.geometry.attributes.aLife, k = (i % FLATS) * 4; g.array[k + 2] = (this.T - g.array[k] + secs); g.needsUpdate = true; }
  // a thing with a body. pic: which cell its picture shows, against the first of its kind. When there are too many the oldest goes, but never one that is looked at
  put(kind, x, y, z, q, { s = 1, pic = null, from = null, i = null, hue = null } = {}) { const o = this.kit.things[kind], n = o.instanceMatrix.count, used = this.mem[kind] || 0; if (i === null) { i = used % n; this.mem[kind] = used + 1; } o.setMatrixAt(i, this.m4.compose((this._p ||= V()).set(x, y, z), q, typeof s === 'number' ? (this._s ||= V()).setScalar(s) : s)); if (pic) this.show(kind, i, pic, from); else if (hue !== null) { const g = o.geometry.attributes.aOff; g.setXY(i, hue * 32 / SIZE, 0); g.needsUpdate = true; } o.count = Math.max(o.count, i + 1); o.visible = true; o.instanceMatrix.needsUpdate = true; return i; }
  show(kind, i, pic, from) { const a = RECT[from], b = RECT[pic], g = this.kit.things[kind].geometry.attributes.aOff; g.setXY(i, b[0] - a[0], b[1] - a[1]); g.needsUpdate = true; }
  lying(yaw, tilt = 0) { return new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)).multiply(LIE).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0))); }
  // the nearest wall within r of a point, looking to one side: { x, z, n }
  wall(x, z, dx, dz, r, y = 1.3) { const h = this.W.ray(x, y, z, dx, 0, dz, r, 'light'); return h && h.c.tag === 'wall' && !h.ny ? { x: x + dx * h.t, z: z + dz * h.t, n: V(h.nx, 0, h.nz), t: h.t, c: h.c } : null; }
  // dust and grit, falling
  crumble(x, y, z, n, spread = 0.2) { for (let i = 0; i < n; i++) { const c = this.crumbs.length < SHAPES.crumb[0] ? (this.crumbs.push({}), this.crumbs.at(-1)) : this.crumbs[this.crumbN = ((this.crumbN || 0) + 1) % this.crumbs.length]; Object.assign(c, { x: x + rnd(-spread, spread), y: y - rnd(0, 0.03), z: z + rnd(-spread, spread), v: rnd(-0.4, 0), s: rnd(0.003, 0.012) * (Math.random() < 0.12 ? 2 : 1), a: rnd(0, 6), w: rnd(-9, 9), on: true }); } this.fell = true; }
  fallOn(dt) { if (!this.fell) return; const o = this.kit.things.crumb, Q = this._q ||= new THREE.Quaternion(), A = this._a ||= V(0.6, 0.5, 0.62).normalize(), g = this.ground; let any = false; this.crumbs.forEach((c, i) => { if (c.on) { c.v -= 9.2 * dt; c.y += c.v * dt; c.a += c.w * dt; if (c.y < g + c.s * 0.3) { c.y = g + c.s * 0.3; c.on = false; } else any = true; } this.put('crumb', c.x, c.y, c.z, Q.setFromAxisAngle(A, c.a), { s: c.s, i }); }); void o; this.fell = any; }

  // ---------- every frame ----------
  get T() { return uT.value; }
  update(dt, t) {
    uT.value = t; if (!this.main || !this.k && !this.fell) return; if (this.told > 0) this.told -= dt; for (const l of [...this.late]) if (t >= l[0]) { this.late.splice(this.late.indexOf(l), 1); l[1](); }
    const face = this.main.facing || this.main.state === 'grab'; if (face) { if (this.q.on) { this.q.on = this.q.real = false; this.hush(); } } else { this.here(dt); const h = this.q.real; if (h !== this.hunting) { this.hunting = h; h ? this.act.hunt?.(this, this.q) : this.act.calm?.(this, this.q); } }
    if (!(this.second?.clash && this.main.state === 'hunt' && this.id === 'hush')) this.act.every?.(this, dt, t, face);      // clash: only one rule speaks at a time (see quieten() in director.js) this.fallOn(dt);
  }
  // for tests: a creature that walks from here to there, as far as this file can tell
  now(x, z, yaw = 0) { this.ghost = { x, z, yaw, pts: [{ x: x + Math.sin(yaw) * 6, z: z + Math.cos(yaw) * 6 }], i: 0, stop: -1, wait: 0 }; }
}

// ---------- the thirteen ----------
const ACT = {
  // Lamps die as it comes under them and wake when it has gone. Only their light now (lamp.k) is touched, never what the story or a fear has asked of them: let go, and world.js brings them back by itself
  dark: {
    every(B, dt, t, face) {
      const L = B.W.lamps, D = B.lampD ||= L.map(() => ({ d: 0, out: false })), q = B.q, own = B.W.lampOwner, mine = !(own && own !== 'blend') && !B.main.ownsLamps && !face, R = 2.6 + 2.4 * B.k, calm = B.G.settings.calm; let near = 0;
      for (let i = 0; i < L.length; i++) { const l = L[i], s = D[i], r = q.on && mine ? Math.hypot(l.x - q.x, l.z - q.z) : 99, want = r < R && P.roomAt(l.x, l.z)?.id === P.roomAt(q.x, q.z)?.id || r < 1.8 ? 1 : 0; if (want && s.d < 0.05 && l.k > 0.25 && !s.out) { s.out = true; if (B.far(l.x, l.z) < 17) B.snd('panel_die', { pos: V(l.x, l.y, l.z), gain: 0.8 }); }
        const was = s.d; s.d = clamp(s.d + (want ? dt * 1.7 : -dt * 0.42)); if (s.out && !want && was > 0.35 && s.d <= 0.35 && l.goal > 0.2) { s.out = false; if (B.far(l.x, l.z) < 17) B.snd('panel_on', { pos: V(l.x, l.y, l.z), gain: 0.7 }); if (q.real || B.far(l.x, l.z) < 9) B.learn(); } if (s.d <= 0) s.out = false; if (!mine || s.d <= 0) continue;
        const f = want ? 1 - ss(0.15, 0.75, s.d) : 1 - ss(0.12, 0.4, s.d), fl = calm ? 1 : s.d > 0.1 && s.d < 0.8 && Math.sin(t * 31 + i * 7) * Math.sin(t * 12.3 + i) > 0.05 ? 0.25 : 1; l.k *= f * fl; l.glow?.(l.k); near = Math.max(near, s.d * ss(9, 3, B.far(l.x, l.z))); }
      // the warning: the lamp over you stutters while it is still some way off
      if (q.real && mine && !calm) { const d = B.close; if (d < 9.5 && d > R) { const l = L.reduce((a, b) => (B.far(b.x, b.z) < B.far(a.x, a.z) ? b : a)); if (l.k > 0.3 && Math.sin(t * 23) * Math.sin(t * 7.1) > 0.55) { l.k *= 0.35; l.glow?.(l.k); } } }
    },
  },
  // Photographs on the walls and the desks. They look the other way, all of them, until it has passed; then they look at the camera, and that is you. Look at one for long and it knows
  eyes: {
    begin(B) {
      if (B.frames.length) return; const F = B.frames, D = P.DESK; for (const [n, s] of [[1, -1], [5, 1], [8, -1], [12, 1], [15, -1], [18, 1], [22, 1]]) { const d = P.DESKS[n], f = d.face ? -1 : 1, yaw = (d.face ? Math.PI : 0) + s * -0.42; F.push({ x: d.x + s * 0.55, y: D.h + 0.062, z: d.z - 0.2 * f, yaw, s: 0.5, tip: -0.2 }); }
      for (const [room, axis, side, u] of [['corridor', 'x', 1, 5.4], ['corridor', 'x', 1, 9.6], ['corridor', 'x', -1, 13.2], ['corridor', 'x', 1, 19.2], ['passage', 'x', -1, 19.6], ['boss', 'z', 1, 8.2], ['kitchen', 'z', -1, 15.2], ['archive', 'x', 1, 13.4]]) { const w = walls().find(w => w.room === room && w.axis === axis && w.side === side && w.a < u - 0.3 && w.b > u + 0.3); if (w) F.push({ x: axis === 'x' ? u : w.at + side * 0.002, y: 1.52, z: axis === 'x' ? w.at + side * 0.002 : u, yaw: axis === 'x' ? (side > 0 ? 0 : Math.PI) : side * Math.PI / 2, s: 1, tip: 0 }); }
      F.forEach((f, i) => { f.up = false; f.on = false; f.which = i % 2 + 1; f.look = 0; f.t = 0; });
    },
    every(B, dt, t, face) {
      B.mem.i = ((B.mem.i || 0) + 1) % 4; const g = B.G, q = B.q; B.frames.forEach((f, i) => { if (!f.up) { if (!B.seen(f.x, f.y, f.z, 14)) { f.up = true; B.put('frame', f.x, f.y, f.z, new THREE.Quaternion().setFromEuler(new THREE.Euler(f.tip, f.yaw, 0, 'YXZ')), { s: f.s, i, pic: 'photoA' + f.which, from: 'photoA1' }); } return; }
        if (i % 4 !== B.mem.i) return; const r = q.on ? Math.hypot(q.x - f.x, q.z - f.z) : 99; if (!f.on && !f.due && r < 1.6 + 2.2 * B.k) f.due = true; if (f.due && !B.seen(f.x, f.y, f.z, 11)) { f.due = false; f.on = true; f.t = t; B.show('frame', i, 'photoB' + f.which, 'photoA1'); }
        const d = B.far(f.x, f.z); if (f.on && d < 2.6 && !face) { const c = B.seen(f.x, f.y, f.z, 3); f.look = c > 0.94 ? f.look + dt * 4 : Math.max(0, f.look - dt * 4); if (f.look > 1.3 && !(f.next > t)) { f.next = t + 20; f.look = 0; B.snd('eyes_turn', { pos: V(f.x, f.y, f.z), gain: 0.9 }); B.learn(); B.tellIt(0.5); } } else f.look = 0;
        if (f.on && t - f.t > 100 && !B.seen(f.x, f.y, f.z, 11) && r > 6) { f.on = false; B.show('frame', i, 'photoA' + f.which, 'photoA1'); } }); void g;      // they forget
    },
    // what it leaves where it stood: a staff card on its ribbon. The picture was taken tonight
    waited(B, q) { const x = q.x + rnd(-0.25, 0.25), z = q.z + rnd(-0.25, 0.25); if (!B.firm(x, z)) return; const rm = P.roomAt(x, z)?.id, n = B.close < 10 && q.real ? 4 : { corridor: 1, kitchen: 2, office: 3 }[rm] || pick([1, 2, 3, 4]); B.put('card', x, B.ground, z, B.lying(rnd(0, 6)), { pic: 'card' + n, from: 'card1' }); B.notes.push({ x, z, card: true, look: 0 }); B.snd('take_item', { pos: V(x, 0.1, z), gain: 0.5, rate: 1.3 }); },
    moved(B, q, dx, dz, gone) { if (B.cards < 6 && gone - (B.mem.last ?? -6) > 7 - 3 * B.k && !B.seen(q.x, 0.05, q.z)) { B.mem.last = gone; B.cards++; ACT.eyes.waited(B, q); } },
  },
  // It is a nest that walks. What lives in it runs before it, so you see them first; and wherever two things stand close together it has drawn thread between them
  small: {
    moved(B, q, dx, dz, gone) { const M = B.mem; if (gone - (M.silk ?? -9) < 2.6 || B.webs.length > 7 || B.far(q.x, q.z) < 1.6) return; const a = B.W.ray(q.x, 1.25, q.z, -dz, 0, dx, 2, 'light'), b = B.W.ray(q.x, 1.25, q.z, dz, 0, -dx, 2, 'light'); if (!a || !b || a.t + b.t > 3 || a.t + b.t < 0.7 || a.ny || b.ny) return; M.silk = gone; ACT.small.web(B, V(q.x - dz * a.t, 0, q.z + dx * a.t), V(q.x + dz * b.t, 0, q.z - dx * b.t), dx, dz, Math.min(a.c.y1, b.c.y1, 2.3)); },
    web(B, a, b, dx, dz, top) { const ids = [], n = 7 + Math.round(5 * B.k), p = (o, e) => V(o.x + dx * rnd(-0.22, 0.22), e, o.z + dz * rnd(-0.22, 0.22)), lo = 1.24, L = []; for (let i = 0; i < n; i++) { const A = p(a, rnd(lo, top - 0.05)), C = p(b, rnd(lo, top - 0.05)), sag = rnd(0.02, 0.14), m = 4; let o = A; const pts = [A]; for (let j = 1; j <= m; j++) { const k = j / m, v = A.clone().lerp(C, k); v.y -= sag * 4 * k * (1 - k); ids.push(B.thread(o, v, rnd(0.0011, 0.0024), rnd(0.35, 0.8), 1.5)); o = v; pts.push(v); } L.push(pts); }
      for (let i = 0; i < n * 1.6; i++) { const u = pick(L), v = pick(L), j = 1 + Math.floor(Math.random() * 3); if (u === v) continue; const A = u[j].clone().lerp(u[j + 1] || u[j], Math.random()), C = v[j].clone().lerp(v[j - 1], Math.random()); if (A.distanceTo(C) < 0.7) ids.push(B.thread(A, C, 0.0011, 0.45, 2.5)); } for (let i = 0; i < 3; i++) { const u = pick(pick(L)), e = u.clone(); e.y -= rnd(0.15, 0.5); e.x += rnd(-0.03, 0.03); ids.push(B.thread(u, e, 0.0012, 0.5, 3)); }
      for (const [o, s] of [[a, 1], [b, -1]]) { const w = B.wall(o.x + dz * s * 0.3, o.z - dx * s * 0.3, -dz * s, dx * s, 0.6, 1.8); if (w) ids.push(B.mark('web', w.x + w.n.x * 0.004, 2.28, w.z + w.n.z * 0.004, 0.62, 0.62, { n: w.n, turn: rnd(-0.2, 0.2), cover: 0.5, grow: 3 })); }
      B.webs.push({ a, b, dx, dz, ids, side: null }); if (B.far(a.x, a.z) < 12) B.snd('small_silk', { pos: V((a.x + b.x) / 2, 1.5, (a.z + b.z) / 2), gain: 0.7 }); },
    run(B, x, z, tx, tz, v, life) { let b = B.bugs.find(b => !b.on); if (!b) { if (B.bugs.length >= BUGS) return; B.bugs.push(b = { i: B.bugs.length }); } Object.assign(b, { on: true, x, z, tx, tz, v, life, yaw: Math.atan2(tx - x, tz - z) + rnd(-0.5, 0.5), s: rnd(0.045, 0.085) * (Math.random() < 0.08 ? 1.7 : 1), out: 0, go: 0, n: rnd(0, 9), halt: 0 }); },
    burst(B, q, n) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), r = rnd(1.5, 5); ACT.small.run(B, q.x + Math.sin(a) * 0.1, q.z + Math.cos(a) * 0.1, q.x + Math.sin(a) * r, q.z + Math.cos(a) * r, rnd(0.5, 1.7), rnd(2, 6)); } if (B.far(q.x, q.z) < 14) B.snd('small_many', { pos: V(q.x, 0.1, q.z), gain: 0.7 }); },
    waited(B, q) { ACT.small.burst(B, q, 10 + Math.round(22 * B.k)); }, calm(B, q) { ACT.small.burst(B, q, 30); },
    every(B, dt, t, face) {
      const q = B.q, M = B.mem, p = B.G.player, S = B.bugs, o = B.kit.bugs, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), want = q.on && !face ? 6 + 26 * B.k : 0; M.pour = (M.pour || 0) + dt * want / 5; let n = 0; for (const b of S) if (b.on) n++;
      while (M.pour > 1) { M.pour--; if (n++ > want) continue; const a = Math.atan2(q.dx, q.dz) + rnd(-0.55, 0.55), r = rnd(2, 3 + 3 * B.k); ACT.small.run(B, q.x + rnd(-0.25, 0.25), q.z + rnd(-0.25, 0.25), q.x + Math.sin(a) * r, q.z + Math.cos(a) * r, Math.max(1.3, q.v * 1.5) * rnd(0.8, 1.3), rnd(3, 6)); if (q.real && Math.random() < 0.18 && B.close < 13) B.snd('small_skitter', { pos: V(q.x + q.dx * 2, 0.05, q.z + q.dz * 2), gain: 0.55 }); }
      if (S.length) { const Q = B._q ||= new THREE.Quaternion(), g = o.geometry.attributes.aGo, y = B.ground - 0.002; let max = 0, near = 0;
        for (const b of S) { let s = 0; if (b.on) { b.life -= dt; const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz); let to = Math.atan2(dx, dz) + Math.sin(t * 5 + b.n * 9) * 0.5, v = b.v; const ex = b.x - p.pos.x, ez = b.z - p.pos.z, e = Math.hypot(ex, ez); if (e < 1) { to = Math.atan2(ex, ez); v = 2.2; } else if (p.torchOn && e < 6 && (ex * fx + ez * fz) / e > 0.95) { to += Math.sign(ex * fz - ez * fx || 1) * -1.1; v *= 1.5; }      // nobody likes to be looked at with a torch
            if (d < 0.2) { if (q.on && b.life > 0 && Math.random() < 0.7) { const a = Math.atan2(q.dx, q.dz) + rnd(-0.6, 0.6), r = rnd(2, 5); b.tx = q.x + Math.sin(a) * r; b.tz = q.z + Math.cos(a) * r; } else { b.tx = b.x + rnd(-2, 2); b.tz = b.z + rnd(-2, 2); } if (Math.random() < 0.4) b.halt = rnd(0.1, 0.7); } if (b.halt > 0) { b.halt -= dt; v = 0; }
            b.yaw += clamp(wrap(to - b.yaw), -9 * dt, 9 * dt); b.go = lerp(b.go, v, 0.3); b.x += Math.sin(b.yaw) * b.go * dt; b.z += Math.cos(b.yaw) * b.go * dt; if (!b.in && (B.mem.i = (B.mem.i || 0) + 1) % 5 === 0) { let hit = !P.roomAt(b.x, b.z); for (const c of B.W.around(b.x, b.z, b.x, b.z)) if (c.solid && c.y0 < 0.06 && b.x > c.x0 && b.x < c.x1 && b.z > c.z0 && b.z < c.z1) { hit = true; break; } if (hit) b.life = Math.min(b.life, 0.05); }      // in under the skirting, and gone
            b.out = b.life > 0 ? Math.min(1, b.out + dt * 6) : b.out - dt * 5; if (b.out <= 0) b.on = false; s = b.s * Math.max(0, b.out); if (e < 3) near++; max = Math.max(max, b.i); } o.setMatrixAt(b.i, B.m4.compose((B._p ||= V()).set(b.x, y, b.z), Q.setFromAxisAngle(UP, b.yaw), (B._s ||= V()).setScalar(s))); g.setXY(b.i, clamp((b.go || 0) / 2, 0, 1), b.n * 7); }
        o.count = S.some(b => b.on) ? max + 1 : 0; o.visible = o.count > 0; o.instanceMatrix.needsUpdate = g.needsUpdate = true; B.loop('small_swarm', Math.min(0.5, near * 0.03)); }
      for (const w of [...B.webs]) { const x = p.pos.x - w.a.x, z = p.pos.z - w.a.z, s = Math.sign(x * w.dx + z * w.dz) || 1, lx = w.b.x - w.a.x, lz = w.b.z - w.a.z, L = Math.hypot(lx, lz), u = (x * lx + z * lz) / L; if (w.side && s !== w.side && u > -0.1 && u < L + 0.1 && Math.abs(x * w.dx + z * w.dz) < 1) { if (p.stance === 'stand') { for (const i of w.ids) B.fade(i, rnd(0.15, 0.7)); B.webs.splice(B.webs.indexOf(w), 1); B.G.audio.play('small_silk', { gain: 0.9 }); p.kick?.(0.006, 0.004, 0); B.tellIt(0.55); B.learn(); } } w.side = s; }
    },
  },
  // It has been in the sea. Its tracks tell where it went and how long ago: fresh ones shine. What it leaves standing splashes under a shoe
  deep: {
    moved(B, q, dx, dz, gone) { const M = B.mem; M.n = (M.n || 0) + 1; const s = M.n % 2 ? 1 : -1, x = q.x - dz * 0.13 * s, z = q.z + dx * 0.13 * s; if (B.firm(x, z) && !B.sunk()) { B.mark(M.n % 3 ? 'smear1' : 'smear2', x, B.ground, z, rnd(0.42, 0.55), rnd(0.68, 0.88), { yaw: Math.atan2(dx, dz) + rnd(-0.12, 0.12), cover: 0.75 + 0.25 * B.k, grow: 0.25, life: rnd(75, 110), wet: 1 }); if (M.n % 2) B.mark('drip', x + rnd(-0.3, 0.3), B.ground, z + rnd(-0.3, 0.3), 0.5, 0.75, { yaw: rnd(0, 6), cover: 0.9, life: 80, wet: 1 }); } if (B.close < 15) B.snd('blend_wet', { pos: V(q.x, 0, q.z), gain: q.real ? 0.75 : 0.5 }, 'step_water'); if (M.n % 5 === 0) { const w = B.wall(q.x, q.z, -dz, dx, 0.9, 0.8) || B.wall(q.x, q.z, dz, -dx, 0.9, 0.8); if (w) B.mark('smear2', w.x + w.n.x * 0.004, rnd(0.8, 1.1), w.z + w.n.z * 0.004, 0.5, 0.95, { n: w.n, turn: Math.PI + rnd(-0.1, 0.1), cover: 0.8, life: 90, wet: 1 }); } if (B.k > 0.5 && gone - (M.pool ?? -4) > 6) { M.pool = gone; ACT.deep.pool(B, q.x, q.z, 0.75); } },
    waited(B, q) { ACT.deep.pool(B, q.x, q.z, 1.35); },
    pool(B, x, z, s) { if (!B.firm(x, z) || B.sunk() || !B.W.canStand(x, z)) return; const yaw = rnd(0, 6), c = pick(['pool1', 'pool2']); B.mark(c, x, 0.0035, z, s * 1.04, s * 1.04, { yaw, cover: 1, grow: 3, life: 220, wet: 1 }); const i = (B.mem.pool_ = ((B.mem.pool_ ?? -1) + 1) % SHAPES.pool[0]); B.pools[i] = { x, z, yaw, s, c, k: 0, dry: 0, i }; },
    every(B, dt, t) { const p = B.G.player; for (const o of B.pools) { if (!o) continue; if (o.k < 1 || o.dry) { o.k = Math.min(1, o.k + dt / 3); B.put('pool', o.x, 0.0055, o.z, B.lying(o.yaw + Math.PI), { s: o.s * (0.45 + 0.55 * ss(0, 1, o.k)), i: o.i, pic: o.c, from: 'pool1' }); } const d = B.far(o.x, o.z); if (d < 2.2) B.once('sea', 'It smells of the sea in here.'); if (d < o.s * 0.3 && p.moving > 0.35 && p.stance !== 'prone' && !(o.next > t)) { o.next = t + 1.1; B.G.audio.play('step_water', { gain: 1 }); if (p.moving > 0.62 || p.running) { B.G.audio.play('deep_splash', { gain: 0.35 }); B.tellIt(0.6); B.learn(); } } }
      if (B.q.on && (B.mem.dr = (B.mem.dr || 0) - dt) < 0) { B.mem.dr = rnd(0.7, 1.9); if (B.close < 9) B.snd('blend_drip', { pos: V(B.q.x, 0.05, B.q.z), gain: 0.5 }); } },
  },
  // Where it goes the building has less room for you. The walls lean in long before it is there; breath held, they stand back, and once in a hunt it loses interest a little
  tight: {
    every(B, dt, t, face) {
      const p = B.G.player, d = B.q.real ? B.close : B.q.on ? B.close + 3 : 99, M = B.mem, near = face ? 0 : ss(10, 2.5, d) * (0.45 + 0.55 * B.k), held = p.breathHeld ? (M.held = (M.held || 0) + dt) : (M.held = 0), goal = near * (held > 0.7 ? 0.25 : 1); M.a = lerp(M.a || 0, goal, 1 - Math.exp(-dt * (goal > (M.a || 0) ? 0.9 : 1.6))); const a = M.a, W = B.wallsOn, o = B.kit.wall;
      if (goal > (M.was || 0) + 0.16) { M.was = goal; if (B.q.real) B.snd('tight_press', { pos: V(p.pos.x + rnd(-1, 1), 1.4, p.pos.z + rnd(-1, 1)), gain: 0.4 + 0.5 * goal }); } if (goal < 0.05) M.was = 0;
      if (held > 1.4 && B.risky && near > 0.3) { B.learn(); if (!M.mercy) { M.mercy = true; B.main.hunt(Math.max(0.12, B.main.pressure * 0.6)); } }
      if (a > 0.02 && B.main.name !== 'tight') { if (!W.length || (M.pickT = (M.pickT || 0) - dt) < 0) { M.pickT = 0.5; ACT.tight.choose(B); } } let n = 0; for (const w of W) { if (!w) continue; const room = Math.max(0, (w.axis === 'x' ? (p.pos.z - w.at) : (p.pos.x - w.at)) * w.side), u = w.axis === 'x' ? p.pos.x : p.pos.z, by = Math.abs(u - w.u) < w.w / 2 ? Math.max(0, room - 0.36) : 9, to = w.gone ? 0 : Math.min(a * 0.42, by); w.a = lerp(w.a, to, 1 - Math.exp(-dt * (to < w.a ? 5 : 1.3))); if (w.gone && w.a < 0.008) { w.a = 0; w.off = true; } const X = w.axis === 'x' ? V(w.side, 0, 0) : V(0, 0, -w.side), Z = w.axis === 'x' ? V(0, 0, w.side) : V(w.side, 0, 0); o.setMatrixAt(n, B.m4.makeBasis(X.multiplyScalar(w.w), UP, Z).setPosition(w.axis === 'x' ? w.u : w.at, 0, w.axis === 'x' ? w.at : w.u)); o.geometry.attributes.aWall.setXYZW(n, w.axis === 'x' ? 0 : 1, w.axis === 'x' ? w.side : -w.side, w.a, w.n); n++; }
      B.wallsOn = W.filter(w => !w.off); o.count = n; o.visible = n > 0; if (n) { o.instanceMatrix.needsUpdate = o.geometry.attributes.aWall.needsUpdate = true; }
      ACT.tight.ceiling(B, a, dt, t); B.loop('tight_wall', a * 0.7); B.lift('breath', a * 0.45); if (a > 0.35) B.lift('dread', (a - 0.35) * 0.5); else B.lift('dread', 0);
    },
    hunt(B) { B.mem.mercy = false; },
    // up to three pieces of wall, those nearest to you, a little towards where it is
    choose(B) { const p = B.G.player.pos, q = B.q.on ? B.q : p, r = P.roomAt(p.x, p.z)?.id, L = walls().filter(w => w.room === r && w.mat === 'paint' && w.b - w.a > 1.1).map(w => { const u0 = w.axis === 'x' ? p.x : p.z, v = w.axis === 'x' ? q.x : q.z, W = Math.min(3.6, w.b - w.a), u = clamp(u0 + clamp(v - u0, -1.3, 1.3), w.a + W / 2, w.b - W / 2); return { ...w, w: W, u, d: Math.abs(w.axis === 'x' ? p.z - w.at : p.x - w.at) + Math.max(0, Math.abs(u - u0) - W / 2) * 1.5 }; }).filter(w => w.d < 4.5).sort((a, b) => a.d - b.d).slice(0, 3), W = B.wallsOn;
      for (const w of W) w.gone = !L.some(l => l.axis === w.axis && l.at === w.at && l.side === w.side && Math.abs(l.u - w.u) < 1.5); for (const l of L) if (W.length < 3 && !W.some(w => l.axis === w.axis && l.at === w.at && l.side === w.side && Math.abs(l.u - w.u) < 1.5)) W.push({ ...l, a: 0, n: rnd(0, 9) }); },
    // the tiles come down over you, corner by corner, in one piece
    ceiling(B, a, dt, t) { const M = B.mem, T = B.W.tiles; if (!T || (M.ct = (M.ct || 0) - dt) > 0) return; M.ct = 1 / 20; const p = B.G.player.pos; if (a < 0.03) { if (B.tiles.size) for (const x of [...B.tiles.keys()]) B.home(x); return; } const R = 2.6, h = (x, z) => -a * 0.4 * ss(R, 0.4, Math.hypot(x - M.cx, z - M.cz)) * (1 + 0.12 * Math.sin(x * 3 + t * 0.6)); M.cx = lerp(M.cx ?? p.x, p.x, 0.06); M.cz = lerp(M.cz ?? p.z, p.z, 0.06); const r = P.roomAt(p.x, p.z)?.id, keep = new Set(); for (let x = M.cx - R; x <= M.cx + R; x += 0.55) for (let z = M.cz - R; z <= M.cz + R; z += 0.55) { const c = B.tile(x, z); if (!c || keep.has(c) || c.room !== r) continue; keep.add(c); B.hang(c, { dy: [h(c.x0, c.z0), h(c.x1, c.z0), h(c.x1, c.z1), h(c.x0, c.z1)] }); } for (const x of [...B.tiles.keys()]) if (!keep.has(x)) B.home(x); },
  },
  // It goes by your smell. Carpet keeps it for three quarters of a minute, a hard floor does not keep it at all. It leaves what a dog leaves on a door
  hound: {
    moved(B, q, dx, dz, gone) { const M = B.mem; if (gone - (M.last ?? -9) < 2.4 - 0.9 * B.k) return; M.last = gone; const w = B.wall(q.x, q.z, -dz, dx, 1.05) || B.wall(q.x, q.z, dz, -dx, 1.05); if (w && !B.seen(w.x, 1.3, w.z, 5)) { B.mark('clawWall', w.x + w.n.x * 0.004, rnd(0.95, 1.55), w.z + w.n.z * 0.004, 0.62, rnd(0.72, 0.95), { n: w.n, turn: (w.n.x * dz - w.n.z * dx > 0 ? 1 : -1) * rnd(0.7, 1.25), grow: 0.15 }); B.crumble(w.x + w.n.x * 0.03, 1.2, w.z + w.n.z * 0.03, 5, 0.12); if (B.close < 16) B.snd('blend_claw', { pos: V(w.x, 1.2, w.z), gain: q.real ? 0.9 : 0.6 }, 'tight_plaster'); } else if (B.firm(q.x, q.z) && !B.sunk()) { const soft = P.roomAt(q.x, q.z)?.step === 'carpet'; B.mark(soft ? 'clawFloor' : 'clawWall', q.x - dz * 0.16, B.ground, q.z + dx * 0.16, 0.5, 0.62, { yaw: Math.atan2(dx, dz) + rnd(-0.25, 0.25), cover: soft ? 1 : 0.7 }); if (B.close < 12) B.snd('blend_claw', { pos: V(q.x, 0, q.z), gain: 0.4, rate: 1.3 }, 'step_other'); } },
    every(B, dt, t) {
      const p = B.G.player.pos, T = B.trail, l = T.at(-1), M = B.mem; if (!l || Math.hypot(l.x - p.x, l.z - p.z) > 0.55) { const r = P.roomAt(p.x, p.z); if (r) T.push({ x: p.x, z: p.z, t, soft: r.step === 'carpet' }); if (T.length > 120) T.shift(); } if (!B.q.on || (M.sn = (M.sn ?? 1.5) - dt) > 0) return; M.sn = rnd(2.4, 3.6);
      const q = B.q, i = T.findLastIndex(o => o.soft && t - o.t < 45 && t - o.t > 2.5 && Math.hypot(o.x - q.x, o.z - q.z) < 3.2), pos = V(q.x, 0.35, q.z); if (i >= 0) { B.snd('blend_sniff', { pos, gain: 1.1 }, 'dark_breath'); if (q.real) { const g = T[Math.min(T.length - 1, i + 10)]; if (B.tellIt(0.4, g.x, g.z)) B.learn(); if (B.firm(q.x, q.z) && !B.sunk() && !B.seen(q.x, 0, q.z)) B.mark('clawFloor', q.x, B.ground, q.z, 0.5, 0.6, { yaw: q.yaw }); } } else if (B.close < 14) B.snd('blend_sniff', { pos, gain: 0.5, rate: 1.15 });      // nothing here. It tries the air
    },
  },
  // It was at the party. The tape runs while it walks and stops when it stands: then it listens, and hears much better than it did
  party: {
    moved(B, q, dx, dz, gone) { const M = B.mem; if (gone - (M.last ?? -9) < 3.2 - 1.2 * B.k) return; M.last = gone; const s = Math.random() < 0.5 ? 1 : -1, x = q.x - dz * 0.5 * s, z = q.z + dx * 0.5 * s; if (P.roomAt(x, z) && !B.seen(x, H - 0.3, z, 7)) { for (let i = 0; i < 2; i++) B.put('crepe', x + rnd(-0.2, 0.2), H + 0.01, z + rnd(-0.2, 0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(-0.06, 0.06), rnd(0, 6), rnd(-0.06, 0.06))), { s: V(1, rnd(0.45, 0.95), 1), ...ACT.party.hue() }); } if (B.firm(q.x, q.z)) { B.mark('confetti', q.x + rnd(-0.2, 0.2), B.ground, q.z + rnd(-0.2, 0.2), 1.05, 1.05, { yaw: rnd(0, 6), cover: 0.95 }); if (Math.random() < 0.5) B.put('crepe', q.x + dz * 0.3, B.ground + 0.03, q.z - dx * 0.3, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, rnd(0, 6), 'YXZ')), { s: V(1, 0.6, 1), ...ACT.party.hue() }); } },
    hue() { return { hue: Math.floor(Math.random() * 4) }; },
    waited(B, q) { const x = q.x + rnd(-0.3, 0.3), z = q.z + rnd(-0.3, 0.3); if (B.firm(x, z)) B.put('hat', x, B.ground + (B.sunk() ? 0 : 0.082), z, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.36, rnd(0, 6), 0, 'YXZ'))); },
    every(B, dt, t, face) {
      const q = B.q, M = B.mem, g2 = B.second, two = g2?.guest && g2.state === 'hunt', on = q.on && !face && q.v > 0.16 && !two; M.run = clamp((M.run || 0) + (on ? dt * 3 : -dt * 4)); const pos = M.pos ||= V(); if (q.on) pos.set(q.x, 1.1, q.z); if (on && !M.on) M.on = true; else if (!on && M.on && M.run <= 0.3) { M.on = false; M.stop = 0; if (q.on && B.far(pos.x, pos.z) < 22) B.snd('blend_tape_stop', { pos, gain: 0.9 }); }
      B.voice('blend_tape', M.run * (0.45 + 0.45 * B.k), pos, 0.5 + 0.5 * M.run - (q.v > 0.16 ? 0.02 * Math.sin(t * 1.9) : 0)); if (!M.on && q.real) { M.stop = (M.stop || 0) + dt; if (M.stop > 0.6 && M.stop < 9 && B.close < 12 && B.G.player.noise > 0.1) { if (B.tellIt(0.7)) B.learn(); } }
    },
  },
  // It is not in a hurry. One wheel squeaks; where it has stood lies a sheet about you, and the last line of it is where it is now
  doctor: {
    moved(B, q, dx, dz) { const M = B.mem, a = M.w || q, l = Math.hypot(q.x - a.x, q.z - a.z); if (l > 0.3 && l < 1.2 && !B.sunk() && B.firm(q.x, q.z)) B.mark('wheel', (q.x + a.x) / 2, B.ground, (q.z + a.z) / 2, 0.44, l * 1.02, { yaw: Math.atan2(q.x - a.x, q.z - a.z), cover: P.roomAt(q.x, q.z)?.step === 'carpet' ? 0.75 : 0.5, life: 260 }); M.w = { x: q.x, z: q.z }; void dx; void dz; },
    waited(B, q) { ACT.doctor.sheet(B, q.x + rnd(-0.2, 0.2), q.z + rnd(-0.2, 0.2)); }, calm(B, q) { if (B.far(q.x, q.z) > 3) ACT.doctor.sheet(B, q.x, q.z); },
    sheet(B, x, z) { if (!B.firm(x, z) || B.notes.some(n => Math.hypot(n.x - x, n.z - z) < 1.2)) return; const n = (B.cards++ % 3) + 1, i = B.put('note', x, B.ground, z, B.lying(rnd(0, 6)), { pic: 'note' + n, from: 'note1' }); B.notes = B.notes.filter(o => o.i !== i); B.notes.push({ x, z, n, i, look: 0 }); if (B.far(x, z) < 14) B.snd('paper', { pos: V(x, 0.1, z), gain: 0.7 }); },
    every(B, dt, t, face) {
      const q = B.q, M = B.mem, pos = M.pos ||= V(); if (q.on) pos.set(q.x, 0.1, q.z); const v = q.on && !face ? clamp(q.v / 0.9) : 0; M.v = lerp(M.v || 0, v, 0.15); B.voice('blend_wheel', M.v > 0.05 ? (0.35 + 0.5 * B.k) * Math.min(1, M.v * 1.6) : 0, pos, clamp(0.6 + 0.45 * M.v, 0.55, 1.5));
      const e = B.G.player.eye; for (const n of B.notes) { if (n.read || B.far(n.x, n.z) > 1.9) continue; const dx = n.x - e.x, dy = 0.02 - e.y, dz = n.z - e.z, l = Math.hypot(dx, dy, dz), f = B.G.camera.getWorldDirection(B._f ||= V()); n.look = (dx * f.x + dy * f.y + dz * f.z) / l > 0.93 && l < 2.3 ? n.look + dt : 0; if (n.look > 0.7) { n.read = true; const m = B.main.pos, r = q.on ? P.roomAt(q.x, q.z) : B.main.active && P.roomAt(m.x, m.z), here = P.roomAt(e.x, e.z), text = ['Believes it is alone.', 'Startles at nothing. Good.', 'It is reading this one now.'][n.n - 1]; B.G.ui.say(`${text} Then, the ink still wet: ${r ? (r === here ? 'in the same room.' : r.name + '.') : 'not yet.'}`, 5.5); B.G.audio.play('paper', { gain: 0.6 }); B.said.add('know'); B.tellIt(0.3); } }
    },
  },
  // It can wait. A cup or a cabinet that was not there: that is the warning, and whoever sees through it sends it the wrong way. Come too close and it notices
  fake: {
    // the cup stands on air, a finger's breadth, and turns its handle to you
    cup(B) { const M = B.mem, D = P.DESK; if (M.cup) return; const p = B.G.player.pos, e = B.G.player.eye, L = []; for (const d of P.DESKS) for (const s of [-1, 1]) L.push([d.x + s * 0.42, D.h, d.z + (d.face ? -0.12 : 0.12)]); L.push([2.2, 0, 12.1], [9.4, 0, 12.9], [15.4, 0, 12.1], [19.6, 0, 12.9], [23, 0, 12.2], [18.4, 0, 5.9], [22.9, 0, 5.6], [21, 0, 14.4], [4.4, 0, 14.6], [14.8, 0, 14.2], [18.2, 0, 4.2], [25.2, 0, 10.4]); const c = L.filter(([x, y, z]) => { const d = B.far(x, z); return d > 1.7 && d < 6.5 && !B.seen(x, y + 0.05, z, 20) && !B.W.blocked(e.x, e.y, e.z, x, y + 0.2, z, 'sight') && (y > 0 || B.firm(x, z)); }).sort((a, b) => B.far(a[0], a[2]) - B.far(b[0], b[2]))[0]; void p; if (!c) return; M.cup = { x: c[0], y: c[1] + 0.034, z: c[2], look: 0, t: B.T, yaw: 0 }; B.snd('take_item', { pos: V(c[0], c[1], c[2]), gain: 0.35, rate: 0.8 }); },
    cab(B) { const M = B.mem, m = B.main.pos; if (M.cab) return; const cand = [], r = P.roomAt(m.x, m.z); if (r && r.id !== 'exit' && B.W.canStand(m.x, m.z)) cand.push([m.x, m.z]); const L = walls().filter(w => !['exit', 'toilets'].includes(w.room) && w.b - w.a > 1); for (let i = 0; i < 14; i++) { const w = pick(L), u = rnd(w.a + 0.5, w.b - 0.5), o = w.side * 0.3; cand.push(w.axis === 'x' ? [u, w.at + o, w.side > 0 ? 0 : Math.PI] : [w.at + o, u, w.side * Math.PI / 2]); }
      for (const [x, z, yaw] of cand) { const d = B.far(x, z); if (d < 4.5 || d > 15 || B.seen(x, 1, z) || !B.firm(x, z)) continue; let free = true; for (const c of B.W.around(x - 0.5, z - 0.5, x + 0.5, z + 0.5)) if (c.solid && c.tag !== 'wall' && c.x1 > x - 0.45 && c.x0 < x + 0.45 && c.z1 > z - 0.45 && c.z0 < z + 0.45) { free = false; break; } if (!free || !B.W.standNear(x, z, 0.9)) continue; const a = yaw ?? Math.round(rnd(0, 4)) * Math.PI / 2, side = Math.abs(Math.sin(a)) > 0.7, w = side ? 0.23 : 0.42, h = side ? 0.42 : 0.23, k = B.kit.cab; if (B.W.closes(x - w, x + w, z - h, z + h)) continue; k.position.set(x, 0, z); k.rotation.y = a; k.scale.setScalar(1); k.visible = true; M.cab = { x, z, a, t: B.T, look: 0, c: B.W.solid({ x0: x - w, x1: x + w, z0: z - h, z1: z + h, y0: 0, y1: 1.88, tag: 'locker', m: 'metal' }) }; return true; } },
    // it has got up. What stays is a clean square on the floor
    gone(B, sound = true) { const M = B.mem, c = M.cab; if (!c) return; M.cab = null; B.W.unsolid(c.c); B.kit.cab.visible = false; if (B.firm(c.x, c.z) && !B.sunk()) B.mark('stood', c.x, B.ground, c.z, 1.02, 0.58, { yaw: c.a }); if (sound) { const pos = V(c.x, 0.9, c.z); B.snd('drawer', { pos, gain: 0.9, rate: 0.6 }); if (B.far(c.x, c.z) < 10) B.snd('chair_creak', { pos, gain: 0.8, rate: 0.55 }); } },
    end(B) { const c = B.mem.cab; if (c) { B.W.unsolid(c.c); B.mem.cab = null; } B.kit.cab.visible = false; },
    hunt(B) { const M = B.mem; M.go = true; M.noticed = false; if (!M.cup) ACT.fake.cup(B); }, calm(B) { B.mem.go = false; B.mem.next = 0; },
    every(B, dt, t, face) {
      const M = B.mem, c = M.cab, soon = B.comes(), p = B.G.player; if (face) { if (c) ACT.fake.gone(B, false); return; } if (!B.q.real && (soon === null ? !M.cab && !(M.next > t) : soon < 9)) { M.next = t + 5; if (soon !== null) ACT.fake.cup(B); if (!c) ACT.fake.cab(B); }
      if (c) { const d = B.far(c.x, c.z), v = B.seen(c.x, 1.1, c.z, 9), k = B.kit.cab; k.scale.set(1 + 0.007 * Math.sin(t * 1.4), 1, 1 + 0.012 * Math.sin(t * 1.4)); if (d < 1 && !c.near) { c.near = true; B.snd('chair_creak', { pos: V(c.x, 1.2, c.z), gain: 1, rate: 0.5 }); B.tellIt(0.6); B.learn(); } if (d < 5 && v > 0.9) c.look += dt; if ((M.go || c.near || t - c.t > 75) && !B.seen(c.x, 0.3, c.z) && !B.seen(c.x, 1.7, c.z) && t - c.t > 4) ACT.fake.gone(B); }
      const u = M.cup; if (u) { const yaw = Math.atan2(p.pos.x - u.x, p.pos.z - u.z) - Math.PI / 2; u.yaw += clamp(wrap(yaw - u.yaw), -0.9 * dt, 0.9 * dt); const d = B.far(u.x, u.z), v = B.seen(u.x, u.y + 0.05, u.z, 8); if (d < 5 && v > 0.95) { u.look += dt; if (u.look > 1.1 && !M.noticed) { M.noticed = true; B.learn(); B.snd('chair_creak', { pos: V(u.x, u.y, u.z), gain: 0.5, rate: 1.6 }); if (B.q.real) { const e = P.ROOMS.filter(r => r.id !== 'exit').sort((a, b) => B.far((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) - B.far((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2))[1]; B.tellIt(0.6, (e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2); } } } const gone = !v && (t - u.t > 40 || d > 9 || u.look > 1.1) && t - u.t > 4; B.put('mug', u.x, u.y + 0.004 * Math.sin(t * 1.1), u.z, (B._q ||= new THREE.Quaternion()).setFromAxisAngle(UP, u.yaw), { i: 0, s: gone ? 0 : 1 }); if (gone) M.cup = null; }
    },
  },
  // It calls you, and it is not where the call comes from: always the other side of you. So the voice is a compass, for whoever keeps their head
  call: {
    hunt(B) { B.mem.next = B.T + 0.6; },
    every(B, dt, t, face) {
      const M = B.mem, q = B.q; if (!q.on || face || t < (M.next ?? 0) || B.G.player.breathHeld) return; const d = B.close; if (d > (q.real ? 17 : 24) || d < 3.6) return; const p = B.G.player.pos, a = Math.atan2(p.x - q.x, p.z - q.z) + rnd(-0.3, 0.3), r = Math.min(7, Math.max(3.5, d * 0.7)); M.next = t + (q.real ? rnd(9, 15) - 3 * B.k : 40); M.n = (M.n || 0) + 1;
      const pos = V(p.x + Math.sin(a) * r, 1.5, p.z + Math.cos(a) * r); M.at = pos; B.snd('blend_call', { pos, gain: q.real ? 0.95 : 0.5 }, 'dark_whisper'); if (q.real) { if (M.n < 3) B.G.ui.say(M.n === 1 ? 'Somebody says your name.' : 'Your name again, a little closer.', 3, true); else B.learn(); if (d < 7) B.lift('dread', 0.25); B.at(1.5, () => B.lift('dread', 0)); }
    },
  },
  // Too heavy for the building. Cracks and hanging tiles show its way, and grit falls for a long time before it lands. What has cracked gives under a foot, unless you are low
  fall: {
    moved(B, q, dx, dz, gone) { const M = B.mem, yaw = Math.atan2(dx, dz); if (B.firm(q.x, q.z) && !B.sunk()) { const near = B.marks.some(m => Math.hypot(m.x - q.x, m.z - q.z) < 0.62); if (!near) { M.n = (M.n || 0) + 1; const s = rnd(0.95, 1.25); B.mark('crack', q.x + dx * 0.2, B.ground, q.z + dz * 0.2, s * 0.8, s, { yaw: yaw + rnd(-0.35, 0.35), grow: 0.25 }); if (M.n % 3 === 0) ACT.fall.star(B, q.x, q.z, rnd(0.9, 1.2)); } } if (B.close < 16) B.snd('blend_step', { pos: V(q.x, 0, q.z), gain: q.real ? 0.9 : 0.55 }, 'duct_thump');
      if (gone - (M.last ?? -9) > 1.5 && Math.random() < 0.35 + 0.5 * B.k) { M.last = gone; const s = Math.random() < 0.5 ? 1 : -1, x = q.x - dz * 0.45 * s, z = q.z + dx * 0.45 * s, t = B.tile(x, z); if (t && !B.tiles.has(t) && B.tiles.size < 40) { const c = Math.floor(rnd(0, 4)), g = rnd(0.12, 0.42) * (0.5 + 0.5 * B.k), dy = [0, 0, 0, 0].map((_, i) => (i === c ? -g : i === (c + 1) % 4 || i === (c + 3) % 4 ? -g * 0.35 : 0)); B.hang(t, { dy, dx: rnd(-0.02, 0.02), dz: rnd(-0.02, 0.02) }); B.crumble(t.x, H - g * 0.5, t.z, 9, 0.24); if (B.far(x, z) < 14) B.snd('tile_shift', { pos: V(x, H, z), gain: 0.7 }); } } },
    star(B, x, z, s) { B.mark('star', x, B.ground, z, s, s, { yaw: rnd(0, 6), grow: 0.12 }); B.marks.push({ x, z, next: 0 }); if (B.marks.length > 50) B.marks.shift(); B.crumble(x, 0.05, z, 3, 0.2); if (B.far(x, z) < 15) { B.snd('blend_crack', { pos: V(x, 0, z), gain: 0.8 }, 'tight_crack'); B.at(rnd(1.6, 2.6), () => B.snd('blend_far', { pos: V(x, 0, z), gain: 0.7 })); } },
    waited(B, q) { if (B.firm(q.x, q.z) && !B.sunk()) ACT.fall.star(B, q.x, q.z, 1.7); },
    every(B, dt, t) { const p = B.G.player; if (p.moving < 0.25) return; for (const m of B.marks) if (m.next < t && Math.abs(m.x - p.pos.x) < 0.34 && Math.abs(m.z - p.pos.z) < 0.34) { m.next = t + 3; if (p.stance !== 'stand') { B.G.audio.play('chair_creak', { gain: 0.3, rate: 0.7 }); continue; } B.snd('blend_crack', { gain: 0.8, rate: 1.1 }, 'tight_crack'); p.kick?.(0.022, rnd(-0.01, 0.01), rnd(-0.012, 0.012)); B.crumble(m.x, 0.04, m.z, 4, 0.2); B.at(1.9, () => B.snd('blend_far', { pos: V(m.x, 0, m.z), gain: 0.9 })); B.tellIt(0.55); B.learn(); break; } },
  },
  // It has learnt to walk from you. Its step falls when yours does, one step late, and it keeps to where you have been: the way back is not yours any more
  double: {
    moved(B, q, dx, dz) { const M = B.mem; M.n = (M.n || 0) + 1; if (M.n % 2 || !B.firm(q.x, q.z) || B.sunk() || B.seen(q.x, 0.02, q.z, 4)) return; const s = M.n % 4 ? 1 : -1; B.mark('smear1', q.x - dz * 0.1 * s, B.ground, q.z + dx * 0.1 * s, 0.13, 0.31, { yaw: Math.atan2(dx, dz) + 0.1 * s, cover: 0.6, life: 80, wet: 0.4 }); },
    every(B, dt, t, face) {
      const p = B.G.player, q = B.q, M = B.mem, T = B.trail, l = T.at(-1), pos = p.pos; if (!l || Math.hypot(l.x - pos.x, l.z - pos.z) > 0.5) { T.push({ x: pos.x, z: pos.z, t }); if (T.length > 140) T.shift(); } if (!q.on || face) return;
      // your step, and its step. When you stop it takes one more
      const n = Math.floor((p.phase || 0) / Math.PI), walks = p.moving > 0.3; if (n !== M.step && walks || !walks && M.walks) { if (B.close < 16) B.at(walks ? 0.34 : 0.55, () => B.snd('step_other', { pos: V(q.x, 0, q.z), gain: q.real ? 0.95 : 0.6 })); } M.step = n; M.walks = walks;
      if (!q.real) return; const back = p.moving > 0.3 && T.some(o => t - o.t > 9 && t - o.t < 45 && Math.hypot(o.x - pos.x, o.z - pos.z) < 0.4); M.on = clamp((M.on || 0) + (back ? dt : -dt * 0.7), 0, 3); if (M.on > 2.2 && B.tellIt(0.55)) { M.on = 0; const f = pos.x + Math.sin(p.yaw) * 1.6, g = pos.z + Math.cos(p.yaw) * 1.6; B.snd('step_other', { pos: V(f, 0, g), gain: 1 }); B.learn(); }
    },
  },
  // It hears the room, so the room goes quiet for it. Six seconds: who is quiet as well is let off a little, once in a hunt. Who is not has said where they are
  hush: {
    hunt(B) { B.mem.mercy = false; }, end(B) { B.mem.q = 0; },
    moved(B, q, dx, dz, gone) { const M = B.mem; if (gone - (M.last ?? -9) < 2.2) return; M.last = gone; if (B.firm(q.x, q.z)) B.crumble(q.x, H - 0.02, q.z, 2, 0.5); },
    every(B, dt, t, face) {
      const q = B.q, M = B.mem, p = B.G.player; if (face) { M.q = 0; return; } if (q.real && B.close < 8 && !(M.next > t)) { M.next = t + 17; M.q = 6; M.loud = 0; M.grace = 0.9; B.G.audio.hush?.(6.2, 0.05, 0.35); B.snd('hush_in', { pos: V(q.x, 1.5, q.z), gain: 0.9 }, 'dark_breath'); }
      if (!(M.q > 0)) return; M.q -= dt; M.grace -= dt; B.lift('dread', 0.3 * ss(0, 1, M.q)); if (M.grace < 0 && p.noise > 0.22) M.loud += dt; if (M.loud > 0.12 && q.real) { M.q = 0; B.learn(); B.crumble(q.x, H - 0.02, q.z, 14, 0.4); B.snd('tight_knock', { pos: V(q.x, 1.4, q.z), gain: 0.7 }); B.tellIt(0.8); }
      if (M.q <= 0) { B.lift('dread', 0); if (!(M.loud > 0.12) && q.real && !M.mercy) { M.mercy = true; B.learn(); B.main.hunt(Math.max(0.12, B.main.pressure * 0.65)); } }
    },
  },
};
