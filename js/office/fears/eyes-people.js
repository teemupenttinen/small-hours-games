// The bodies of the colleagues (eyes.js says what they do). Made by tools/office/eyes-bodies.py and eyes-pack.py: real proportions, clothes that were let fall once standing and once sitting, eight heads.
// Each person is one skinned mesh (three sizes of it that share their points) and one mesh of loose hair that is only drawn near by.
//   new Person(kit, i)   x, z, yaw (0 looks to +z), sit 0..1, look {x,y,z} | null, turn: how far it may turn after `look`, stare 0..1.6 (eyes too open), blink 0..1, pace (m/s, walks on the spot unless moved), bow 0..1, reach 0..1
//   update(dt) moves everything towards what is wanted; snap() puts it there at once.   head: where the face is (world), front: where it looks
import * as THREE from 'three';
import { skinTexture, TRIPLANAR } from '../../alien-body.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); }, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), diff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), C = (...a) => new THREE.Color().setRGB(...a);
const Q4 = () => new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0), SIDES = ['L', 'R'];
export function load(out) {
  const o = out.eyes = {}, A = 'assets/office/eyes-people', tl = new THREE.TextureLoader();
  return [async () => { o.meta = await (await fetch(A + '.json')).json(); }, async () => { o.buf = await new Response((await fetch(A + '.bin')).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }, async () => { const t = o.wool = await tl.loadAsync('assets/woods/guest-wool.webp'); t.anisotropy = 8; }];
}
// ---------- who they are. A geometry for each of the first eight; the others wear the same in other colours ----------
const TIE = ['placket', 'button', 'lanyard', 'pass', 'clip'], PASS = ['tie'];         // parts left out
const MODELS = [{ type: 'suit', head: 'tall' }, { type: 'shirt', head: 'm2', no: TIE }, { type: 'knit', head: 'f1' }, { type: 'suit', head: 'm3' }, { type: 'knit', head: 'f3', no: ['lanyard', 'pass', 'clip'] }, { type: 'shirt', head: 'm4', no: PASS }, { type: 'knit', head: 'f2' }, { type: 'shirt', head: 'm1', no: TIE }];
const PINK = C(1, 1, 1), OLIVE = C(0.86, 0.80, 0.72), BROWN = C(0.40, 0.30, 0.25), GOLD = C(0.92, 0.84, 0.74), W = [C(0.62, 0.64, 0.66), C(0.44, 0.52, 0.64), C(0.60, 0.55, 0.50), C(0.38, 0.42, 0.46)];
const WHO = [ // the tall one first
  { m: 0, size: [1.0, 1.115, 1.0], skin: C(0.90, 0.88, 0.84), hair: C(0.030, 0.026, 0.022), jacket: C(0.155, 0.158, 0.165), trousers: C(0.150, 0.153, 0.160), shirt: C(0.60, 0.61, 0.61), tie: C(0.030, 0.030, 0.036) },
  { m: 1, size: [1, 1, 1], skin: PINK, hair: C(0.17, 0.155, 0.14), shirt: W[0], trousers: C(0.030, 0.034, 0.046), tie: C(0.11, 0.022, 0.026) }, { m: 2, size: [1, 1.02, 1], skin: PINK, hair: C(0.090, 0.052, 0.026), knit: C(0.20, 0.095, 0.060), trousers: C(0.022, 0.022, 0.026) },
  { m: 3, size: [0.98, 0.98, 0.98], skin: GOLD, hair: C(0.012, 0.010, 0.010), jacket: C(0.026, 0.032, 0.052), trousers: C(0.026, 0.032, 0.052), shirt: W[0], tie: C(0.05, 0.07, 0.12) }, { m: 4, size: [1, 1.03, 1], skin: OLIVE, hair: C(0.014, 0.010, 0.008), knit: C(0.10, 0.125, 0.115), trousers: C(0.045, 0.043, 0.040) },
  { m: 5, size: [1.02, 1.01, 1.02], skin: BROWN, hair: C(0.010, 0.008, 0.008), shirt: W[1], trousers: C(0.070, 0.060, 0.045), tie: W[1] }, { m: 6, size: [1.03, 1, 1.03], skin: C(1, 0.96, 0.93), hair: C(0.20, 0.17, 0.13), knit: C(0.28, 0.265, 0.24), trousers: C(0.030, 0.032, 0.040) }, { m: 7, size: [0.98, 1, 0.98], skin: PINK, hair: C(0.050, 0.032, 0.020), shirt: W[0], trousers: C(0.075, 0.078, 0.084), tie: C(0.035, 0.060, 0.045) },
  { m: 2, size: [0.98, 0.99, 0.98], skin: C(0.96, 0.90, 0.84), hair: C(0.030, 0.020, 0.013), knit: C(0.035, 0.040, 0.052), trousers: C(0.10, 0.095, 0.085) }, { m: 1, size: [1.04, 0.985, 1.05], skin: C(1, 0.92, 0.87), hair: C(0.050, 0.043, 0.036), shirt: W[2], trousers: C(0.055, 0.050, 0.044), tie: C(0.040, 0.034, 0.075) }, { m: 5, size: [0.97, 1.02, 0.97], skin: C(0.52, 0.41, 0.34), hair: C(0.010, 0.009, 0.008), shirt: W[0], trousers: C(0.028, 0.030, 0.036), tie: W[0] },
  { m: 6, size: [0.98, 0.98, 0.98], skin: GOLD, hair: C(0.022, 0.017, 0.013), knit: C(0.125, 0.045, 0.062), trousers: C(0.026, 0.026, 0.030) }, { m: 3, size: [1.01, 1.015, 1.01], skin: C(0.95, 0.89, 0.80), hair: C(0.026, 0.019, 0.013), jacket: C(0.055, 0.052, 0.048), trousers: C(0.040, 0.038, 0.036), shirt: W[2], tie: C(0.10, 0.075, 0.030) }, { m: 7, size: [1, 1.03, 1], skin: C(1, 0.95, 0.90), hair: C(0.110, 0.075, 0.040), shirt: W[3], trousers: C(0.028, 0.030, 0.040), tie: C(0.12, 0.12, 0.125) } ];
export const COUNT = WHO.length;

// ---------- from the file to geometry ----------
const T = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, u4: Uint32Array }, EN = 11, EM = 9;
// rows of k numbers, kept as the step from row to row, low bytes first and then the high ones (eyes-pack.py: rows, tri)
function unpack(buf, [o, n, t, k, drop]) {
  const out = new T[t](n), b = new Uint8Array(buf, o), m = n / k, two = t[1] === '2', at = (i, c) => { const q = c * m + i, z = two ? b[q] | b[q + n] << 8 : b[q]; return z & 1 ? -(z + 1 >> 1) : z >> 1; };
  if (drop < 0) { let hw = 0, i = 0; for (let r = 0; r < m; r++) for (let c = 0; c < k; c++) { const v = out[i++] = hw - at(r, c); if (v >= hw) hw = v + 1; } return out; }
  const f = 1 << drop; for (let c = 0; c < k; c++) { let v = 0; for (let r = 0; r < m; r++) { v += at(r, c); out[r * k + c] = v; } } if (drop) for (let i = 0; i < n; i++) out[i] *= f; return out;
}
function geometries({ meta, buf }) {
  const raw = l => cache[l[0] + ' ' + l[1]] ||= unpack(buf, l), cache = {};
  return MODELS.map(({ type, head, no = [] }) => {
    const t = meta.types[type], h = meta.hair[head], hd = meta.heads[h.sex], sh = h.shell, eyeN = EN * EM, n = t.n + hd.n + sh.n + 2 * eyeN, names = meta.sex[h.sex].bones.map(b => b[0]), HB = names.indexOf('head'), CB = names.indexOf('chest');
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), aux = new Float32Array(n * 3), info = new Uint8Array(n * 4), inf2 = new Uint8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), sit = new Float32Array(n * 3), sitN = new Float32Array(n * 3), open = new Float32Array(n * 3), shut = new Float32Array(n * 3), idx = [[], [], []];
    const P16 = (a, o) => { a = raw(a); for (let i = 0; i < a.length; i++) pos[o * 3 + i] = a[i] / 65535 * 3 - 1; }, D16 = (a, to, o, k = 0.5) => { a = raw(a); for (let i = 0; i < a.length; i++) to[o * 3 + i] = a[i] / 32767 * k; }, cp = (a, to, o) => to.set(raw(a), o * 4);
    { P16(t.pos, 0); D16(t.sit, sit, 0); const a = raw(t.nor), b = raw(t.nors), u = raw(t.uv); for (let i = 0; i < a.length; i++) { nor[i] = a[i] / 127; sitN[i] = (b[i] - a[i]) / 127; } for (let i = 0; i < t.n; i++) { aux[i * 3] = u[i * 2] / 32767 * 16; aux[i * 3 + 1] = u[i * 2 + 1] / 32767 * 16; } cp(t.info, info, 0); cp(t.wi, si, 0); cp(t.ww, sw, 0); }
    for (const [k, l] of Object.entries(t.parts)) if (!no.includes(k)) l.forEach((q, i) => { for (const v of raw(q)) idx[i].push(v); });
    const normals = (o, m, ix) => { const a = V(), b = V(), c = V(), g = (v, i) => v.fromArray(pos, (o + i) * 3); for (let i = 0; i < ix.length; i += 3) { g(a, ix[i]); g(b, ix[i + 1]).sub(a); g(c, ix[i + 2]).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const j = (o + ix[i + k]) * 3; nor[j] += b.x; nor[j + 1] += b.y; nor[j + 2] += b.z; } } for (let i = o; i < o + m; i++) { a.fromArray(nor, i * 3).normalize().toArray(nor, i * 3); } };
    let o = t.n; { // the head
      P16(h.pos, o); D16(hd.canon, aux, o); D16(hd.stare, open, o, 0.05); D16(hd.shut, shut, o, 0.05); cp(hd.wi, si, o); cp(hd.ww, sw, o); const ao = raw(h.ao), rim = raw(h.rim), lip = raw(hd.lip), ear = raw(hd.ear), E0 = h.eyes[0], E1 = h.eyes[1], back = { m2: 0.030, tall: 0.010 }[head] || 0, HL = [[-0.21, -0.07], [-0.15, -0.066], [-0.115, -0.045], [-0.092, -0.01], [-0.075, 0.004], [-0.055, 0.012], [-0.03, 0.036 + back * 0.4], [0, 0.052 + back], [0.03, 0.062 + back], [0.05, 0.064 + back]];
      const scalp = i => { const y = pos[(o + i) * 3 + 1] - (E0[1] + E1[1]) / 2, z = pos[(o + i) * 3 + 2] - (E0[2] + E1[2]) / 2; let k = 1; while (k < 9 && z > HL[k][0]) k++; const l = lerp(HL[k - 1][1], HL[k][1], clamp((z - HL[k - 1][0]) / (HL[k][0] - HL[k - 1][0]))); return y < -0.10 ? 0 : clamp((y - l) / 0.022 + 0.45) * (1 - ear[i] / 255) * (head === 'm2' ? 0.75 : 1); };      // the same line the hair grows from (eyes-bodies.py: hairline): the skin is dark there with roots
      for (let i = 0; i < hd.n; i++) { info.set([ao[i], ao[i], 128, scalp(i) * 255], (o + i) * 4); inf2.set([lip[i], ear[i], rim[i], 0], (o + i) * 4); } normals(o, hd.n, raw(hd.idx[0])); hd.idx.forEach((q, i) => { for (const v of raw(q)) idx[i].push(v + o); }); }
    o += hd.n; { P16(sh.pos, o); const q = raw(sh.info), w = raw(sh.w); for (let i = 0; i < sh.n; i++) { aux[(o + i) * 3] = q[i * 2] / 255; aux[(o + i) * 3 + 1] = q[i * 2 + 1] / 255; info.set([225, 225, 192, 0], (o + i) * 4); si.set([HB, CB, 0, 0], (o + i) * 4); sw.set([w[i], 255 - w[i], 0, 0], (o + i) * 4); } normals(o, sh.n, raw(sh.idx[0])); [0, 0, 1].forEach((k, i) => { for (const v of raw(sh.idx[k])) idx[i].push(v + o); }); }
    o += sh.n; const eyes = h.eyes.map(e => V(...e)); h.eyes.forEach((e, s) => { // two balls, front halves
      const r = e[3]; for (let j = 0; j < EM; j++) for (let i = 0; i < EN; i++) { const a = (i / (EN - 1) - 0.5) * 2.7, b = (j / (EM - 1) - 0.5) * 2.0, d = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)], k = o + j * EN + i; for (let c = 0; c < 3; c++) { pos[k * 3 + c] = e[c] + d[c] * r; nor[k * 3 + c] = aux[k * 3 + c] = d[c]; } info.set([255, 255, 176, 0], k * 4); si[k * 4] = HB; sw[k * 4] = 255; if (i && j) for (const l of idx) l.push(k - EN - 1, k - EN, k, k - EN - 1, k, k - 1); } o += eyeN; });
    const g = new THREE.BufferGeometry(), at = (k, a, c, nrm) => g.setAttribute(k, new THREE.BufferAttribute(a, c, nrm)); at('position', pos, 3); at('normal', nor, 3); at('aux', aux, 3); at('info', info, 4, true); at('inf2', inf2, 4, true); at('skinIndex', si, 4); at('skinWeight', sw, 4, true); const F = (a) => new THREE.BufferAttribute(a, 3), nul = new THREE.BufferAttribute(new Int8Array(n * 3), 3, true); g.morphTargetsRelative = true; g.morphAttributes.position = [F(sit), F(open), F(shut)]; g.morphAttributes.normal = [F(sitN), nul, nul];
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx.flat()), 1)); g.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 1.3); let a = 0; const lod = idx.map(l => { const r = [a, l.length]; a += l.length; return r; });
    let cards = null; if (h.cards) { const c = h.cards, m = c.n; cards = new THREE.BufferGeometry(); const cp3 = new Float32Array(m * 3), q = raw(c.pos), u = raw(c.uv), cu = new Float32Array(m * 2), i4 = new Uint8Array(m * 4), w4 = new Uint8Array(m * 4), nf = raw(c.info), wr = raw(c.w), nr = raw(c.nor), n3 = new Float32Array(m * 3); for (let i = 0; i < m * 3; i++) { cp3[i] = q[i] / 65535 * 3 - 1; n3[i] = nr[i] / 127; } for (let i = 0; i < m; i++) { cu[i * 2] = u[i * 2] / 65535; cu[i * 2 + 1] = u[i * 2 + 1] / 65535; i4.set([HB, CB, 0, 0], i * 4); w4.set([wr[i], 255 - wr[i], 0, 0], i * 4); }
      cards.setAttribute('position', new THREE.BufferAttribute(cp3, 3)); cards.setAttribute('normal', new THREE.BufferAttribute(n3, 3)); cards.setAttribute('uv', new THREE.BufferAttribute(cu, 2)); cards.setAttribute('lock', new THREE.BufferAttribute(new Uint8Array(nf), 2, true)); cards.setAttribute('skinIndex', new THREE.BufferAttribute(i4, 4)); cards.setAttribute('skinWeight', new THREE.BufferAttribute(w4, 4, true)); cards.setIndex(new THREE.BufferAttribute(new Uint16Array(raw(c.idx)), 1)); cards.boundingSphere = new THREE.Sphere(V(0, 1.5, 0), 0.6); }
    return { g, lod, cards, sex: meta.sex[h.sex], eyes };
  });
}

// ---------- what they are made of ----------
const NOISE = `
float gh(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float gn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
// Near the torch pale things press together instead of burning out. And the glow of a screen in front of whoever sits at one
const LIGHT = `#include <lights_fragment_end>
  reflectedLight.directDiffuse *= mix(.40, 1., gOcc); reflectedLight.directSpecular *= gOcc; reflectedLight.indirectDiffuse *= gOcc; reflectedLight.indirectSpecular *= gOcc*gOcc;
  { float vd = length(vViewPosition), hl; reflectedLight.directDiffuse *= mix(.62, 1., smoothstep(.5, 4., vd)); hl = dot(reflectedLight.directDiffuse, vec3(.3, .6, .1))/max(dot(diffuseColor.rgb, vec3(.3, .6, .1)), .004); reflectedLight.directDiffuse /= 1.+hl*.30; hl = dot(reflectedLight.directSpecular, vec3(.3, .6, .1)); reflectedLight.directSpecular /= 1.+hl*7.; }
  { vec3 wn = vB, l = vec3(0., 1.02, .62)-vP; float d2 = dot(l, l); reflectedLight.directDiffuse += diffuseColor.rgb*vec3(.55, .74, 1.)*uGlow*gOcc*saturate(dot(wn, l/sqrt(d2))*.8+.2)*.20/(d2+.08); }`;
function clothMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide }), U = m.userData.u = { uShirt: { value: C(0.6, 0.6, 0.6) }, uTrous: { value: C(0.04, 0.04, 0.05) }, uJack: { value: C(0.05, 0.05, 0.06) }, uTie: { value: C(0.05, 0.02, 0.02) }, uKnit: { value: C(0.1, 0.1, 0.1) }, uSkin: { value: C(1, 1, 1) }, uHair: { value: C(0.03, 0.02, 0.02) }, uSeed: { value: 0 }, uSit: { value: 0 }, uGlow: { value: 0 }, uGaze: { value: V(0, 0, 1) }, uPupil: { value: 0.12 }, uTear: { value: 0 }, uFem: { value: 0 }, uAge: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.uniforms.tSkin = { value: skinTexture() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aux; attribute vec4 info, inf2; uniform float uSit; varying vec3 vA, vR, vB, vP; varying vec4 vI, vJ; varying mat3 vGM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aux; vR = position; vI = info; vI.x = mix(info.x, info.y, uSit); vJ = inf2;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n#ifdef USE_SKINNING\nvGM = mat3(modelViewMatrix)*mat3(skinMatrix); vB = objectNormal;\n#else\nvGM = mat3(modelViewMatrix); vB = objectNormal;\n#endif')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvP = transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uShirt, uTrous, uJack, uTie, uKnit, uSkin, uHair, uGaze; uniform float uSeed, uGlow, uPupil, uTear, uFem, uAge; uniform sampler2D tSkin; varying vec3 vA, vR, vB, vP; varying vec4 vI, vJ; varying mat3 vGM; float gOcc = 1., gRough = .8, gMetal = 0., gEye = 0., gSkin = 0., gHair = 0.; vec3 gBump = vec3(0.);${NOISE}${TRIPLANAR}`)
      .replace('#include <color_fragment>', `
      float mt = floor(vI.z*15.94+.5), n1 = gn(vR*31.+uSeed), n2 = gn(vR*140.), n3 = gn(vR*430.), px = length(fwidth(vR)), fine = 1.-smoothstep(.0008, .0030, px); vec3 c = vec3(.5), nr = normalize(cross(dFdx(vR), dFdy(vR))); gOcc = mix(.34, 1., vI.x);
      if (mt < .5 || mt > 4.5 && mt < 5.5 && uTie == uShirt) { // cotton, ironed this morning
        float th = .5+.5*sin((vR.x+vR.z)*5200.)*sin(vR.y*5200.); c = uShirt*(.93+.09*n1+.07*(th-.5)*fine); gRough = .88; gBump = (vec3(gn(vR*90.), gn(vR*90.+9.), gn(vR*90.+17.))-.5)*.10; float hem = smoothstep(.055, .035, vA.x)*step(vA.x, 1.); c *= 1.-.10*hem*step(.5, fract(vA.x*60.)); }
      else if (mt < 1.5) { // a jumper: rows of stitches, ribs at the hems
        float a = atan(vR.x-sign(vR.x)*step(.2, abs(vR.x))*.0, vR.z)*step(abs(vR.x), .2)*46.+(1.-step(abs(vR.x), .2))*vR.z*330., y = vR.y*300.+(1.-step(abs(vR.x), .2))*vR.x*300., f = fract(a)-.5, st = (.5+.5*cos(6.2832*(y+abs(f)*1.3)))*(1.-4.*f*f); float rib = smoothstep(.42, .36, vA.x); st = mix(st, .5+.5*cos(a*6.2832*.5), rib); st = mix(.55, st, fine);
        c = uKnit*(.70+.42*st)*(.88+.25*n1); c = mix(c, c*1.35+.004, smoothstep(.62, .85, n3)*.35*fine); gRough = .97; gBump = vec3(sign(f)*st*.5, .7*sin(6.2832*y)*(1.-rib), 0.)*fine*.55+(vec3(gn(vR*260.), gn(vR*260.+9.), n3)-.5)*.5; }
      else if (mt < 3.5) { // worsted wool: trousers, jacket
        c = mt < 2.5 ? uTrous : uJack; float tw = .5+.5*sin((vR.x+vR.z*.7+vR.y)*3600.); c *= .86+.18*n1+.22*(tw-.5)*fine+.22*(n3-.5); if (mt > 2.5) c *= 1.+.10*step(.965, fract(vR.x*62.))*fine; float hem = smoothstep(.10, .07, vA.x)*step(vA.x, .999); c *= 1.-.12*hem*step(.055, vA.x); gRough = .90; gBump = (vec3(gn(vR*120.), gn(vR*120.+9.), gn(vR*120.+17.))-.5)*.30; }
      else if (mt < 4.5) { c = vec3(.020, .015, .012)*(.8+.5*n1); float sole = step(vR.y, .016)*step(vR.y, .5); c = mix(c, vec3(.010), sole); gRough = mix(mix(.26, .5, n1), .9, sole); gBump = (vec3(n2, n3, n1)-.5)*.18; }
      else if (mt < 5.5) { float d = sin((vA.x+vA.y)*52.); c = uTie*(.85+.25*n3); c = mix(c, c*1.9+.012, smoothstep(.55, .75, d)*.7); gRough = .48; }
      else if (mt < 6.5) { c = vA.x > .3 && vA.x < .6 && vA.y > .3 && vA.y < .6 ? vec3(.55, .54, .50) : vA.x > .1 && vA.x < .3 ? vec3(.02) : vec3(.42, .41, .39); gMetal = vA.x == .5 || vA.x == .2 ? 0. : 1.; gRough = .35; }
      else if (mt < 7.5) { // hands
        vec4 k = relief(tSkin, vR*20., nr), k2 = relief(tSkin, vR*8.+.3, nr); c = mix(vec3(.42, .285, .220), vec3(.52, .375, .300), n1); c = mix(c, vec3(.50, .24, .19), .35*smoothstep(.5, .8, gn(vR*52.+4.))); c *= mix(.72, 1.06, smoothstep(.2, .6, k.w)); c *= uSkin; gRough = .52; gBump = k.xyz*.6+k2.xyz*.4; gSkin = 1.; }
      else if (mt < 8.5) { // the face, smooth as if somebody had wiped it
        vec3 p = vA; float ax = abs(p.x), front = smoothstep(-.050, -.015, p.z); vec4 k = relief(tSkin, p*26., nr), k2 = relief(tSkin, p*9.+.4, nr);
        c = mix(vec3(.46, .325, .260), vec3(.53, .385, .315), smoothstep(.2, .8, gn(p*21.+uSeed)*.6+n2*.4));
        float warm = .8*exp(-dot((p-vec3(0., -.047, .035))*vec3(1.2, 1., .6), (p-vec3(0., -.047, .035))*vec3(1.2, 1., .6))*1500.)+.55*exp(-pow((ax-.042)/.018, 2.)-pow((p.y+.042)/.020, 2.))*front+.8*vJ.y; c = mix(c, vec3(.55, .245, .195), clamp(warm, 0., 1.)*.40);
        float sock = exp(-pow((ax-.030)/.021, 2.)-pow((p.y+.004)/.016, 2.))*front; c = mix(c, vec3(.30, .175, .165), sock*(.42+.25*uAge)); float und = exp(-pow((ax-.030)/.018, 2.)-pow((p.y+.0185)/.0055, 2.))*front; c = mix(c, vec3(.27, .155, .160), und*(.35+.3*uAge));
        float bl = .0215+.0055*sin(clamp((ax-.010)/.044, 0., 1.)*3.1416*.82)-.16*max(ax-.046, 0.), brow = smoothstep(mix(.0056, .0040, uFem), .0010, abs(p.y-bl+.0025*(gn(p*110.)-.5)))*smoothstep(.0085, .019, ax)*smoothstep(.060, .044, ax)*front; c = mix(c, uHair*.8+vec3(.010, .007, .005), brow*(.45+.45*smoothstep(.30, .62, gn(vec3((p.x+p.y*sign(p.x)*.7)*700., p.y*150., 5.)))));
        float beard = (1.-uFem)*smoothstep(-.040, -.062, p.y-.45*max(ax-.036, 0.))*smoothstep(-.150, -.128, p.y)*smoothstep(-.100, -.060, p.z); c = mix(c, vec3(.135, .110, .105)*(.6+.4*uSkin), beard*(.13+.35*smoothstep(.56, .74, gn(p*vec3(1000., 760., 1000.)))*fine));
        float lip = smoothstep(.30, .72, vJ.x+.10*(n2-.5)); c = mix(c, mix(vec3(.40, .185, .160), vec3(.42, .130, .125), uFem*.8), lip*.62); c *= 1.-.55*smoothstep(.9, 1., vJ.z)*front; c = mix(c, vec3(.50, .20, .18), .55*smoothstep(.35, .75, vJ.z)*(1.-smoothstep(.75, .95, vJ.z))*front);        // the rims of the lids are raw
        c *= mix(.90, 1.03, smoothstep(.22, .60, k.w)); c *= uSkin; gRough = mix(.46, .54, n1)-.10*lip-.08*smoothstep(.02, .0, ax)*front; gBump = (k.xyz*.20+k2.xyz*.10)*(1.-.7*sock); gSkin = 1.; float ty = smoothstep(.0, -.012, p.y)*smoothstep(-.100, -.070+.05*(1.-uTear), p.y), tx = abs(ax-(.030+.10*max(-.02-p.y, 0.)*.3+.0010*sin(p.y*420.+uSeed))); float tear = ty*smoothstep(.0021, .0009, tx)*step(.01, uTear)*front; gRough = mix(gRough, .06, tear); gBump *= 1.-tear; c *= 1.-.10*tear; gOcc = mix(gOcc, 1., tear*.6);
        gHair = smoothstep(.35, .75, vI.w); }
      else if (mt < 9.5) { c = vec3(.012, .035, .085)*(.8+.3*n3); c = mix(c, vec3(.45), step(.30, vA.x)*step(vA.x, .70)*step(.62, fract(vA.y*2.4))*step(.45, gn(vec3(vA.x*14., vA.y*90., 2.)))); gRough = .6; }
      else if (mt < 10.5) { vec2 u = vA.xy; c = vec3(.62, .63, .62); c = mix(c, vec3(.03, .09, .19), step(u.y, .24)); float hd = smoothstep(.02, 0., length((u-vec2(.5, .47))*vec2(1., 1.25))-.13), sh = smoothstep(.02, 0., length((u-vec2(.5, .74))*vec2(.8, 1.7))-.17)*step(u.y, .74); if (u.x > .24 && u.x < .76 && u.y > .30 && u.y < .74) { c = vec3(.40, .42, .44); c = mix(c, vec3(.05), sh); c = mix(c, vec3(.33, .23, .18), hd); } c = mix(c, vec3(.08), step(.80, u.y)*step(u.y, .93)*step(.2, u.x)*step(u.x, .8)*step(.4, gn(vec3(u.x*40., floor(u.y*18.), 1.)))); gRough = .16; }
      else if (mt < 11.5) { // eyes. Wet, and open a little too far
        vec3 d = normalize(vA), g = normalize(uGaze); float r = length(d-g*dot(d, g)), f = step(0., dot(d, g)); r = f > .5 ? r : 1.; float w = max(px/.016, .012); vec3 u = normalize(cross(vec3(0., 1., 0.), g)), v = cross(g, u); float an = atan(dot(d, v), dot(d, u)), iris = smoothstep(.362+w, .352-w, r);
        c = mix(vec3(.60, .575, .555), vec3(.52, .30, .26), smoothstep(.55, 1., abs(d.x))*.8); c = mix(c, vec3(.45, .10, .085), pow(1.-abs(gn(vec3(d.x*16., d.y*34., uSeed))*2.-1.), 7.)*.55*smoothstep(.36, .75, r)*(1.+uTear)); float fib = gn(vec3(an*9., r*16., uSeed+2.)); vec3 ic = mix(vec3(.050, .070, .078), vec3(.165, .190, .190), smoothstep(uPupil, .30, r)*(.3+.9*fib)); if (uSkin.r < .7 || uHair.r < .015) ic *= vec3(.42, .27, .18); ic *= 1.-.85*smoothstep(.27, .355, r); c = mix(c, ic, iris); c = mix(c, vec3(.0015), smoothstep(uPupil+w, uPupil-w, r));
        c *= mix(.42, 1., smoothstep(.62, .18, d.y+.10))*mix(.75, 1., smoothstep(-.60, -.25, d.y)); gEye = 1.; gRough = .055; gOcc = 1.; }
      else { gHair = 1.; }
      if (gHair > 0.) { float v = vA.y, a = mt > 11.5 ? vA.x*90.+uSeed : vA.x*300., s = gn(vec3(mt > 11.5 ? vR.x*420. : vA.x*420., mt > 11.5 ? vR.y*26. : vA.y*30., mt > 11.5 ? vR.z*420. : vA.z*420.)), s2 = gn(vec3(vR.x*150., vR.y*14., vR.z*150.)+4.); vec3 h = uHair*(.35+.75*s)*(.6+.7*s2); c = mix(c, h, gHair); gRough = mix(gRough, .46, gHair); gBump = mix(gBump, (vec3(s, 0., gn(vec3(vR.x*420.+9., vR.y*26., vR.z*420.)))-.5)*1.5*fine, gHair); gOcc *= mix(1., .55+.45*s, gHair); gSkin *= 1.-gHair; }
      diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal+vGM*gBump*.5);')
      .replace('#include <lights_fragment_end>', LIGHT + `
      { float ed = pow(1.-saturate(dot(normal, normalize(vViewPosition))), 3.); vec3 lt = reflectedLight.directDiffuse+reflectedLight.indirectDiffuse; reflectedLight.directDiffuse += gSkin*(dot(lt, vec3(.36))*ed*vec3(.40, .10, .05)+dot(lt, vec3(.33))*vec3(.085, .016, .006)); if (mt > .5 && mt < 3.5) reflectedLight.directDiffuse += lt*ed*.35; }`);
  };
  m.customProgramCacheKey = () => 'eyes-clothes'; return m;
}
function hairMaterial(tex, U) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.5, metalness: 0 });
  m.onBeforeCompile = s => {
    s.uniforms.uHair = U.uHair; s.uniforms.uGlow = U.uGlow; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 lock; varying vec2 vK; varying vec3 vB, vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = lock;').replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvB = objectNormal;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvP = transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHair; uniform float uGlow; varying vec2 vK; varying vec3 vB, vP; float gOcc = 1.;').replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
      vec4 wl = texture2D(map, vMapUv); { vec2 q = fwidth(vMapUv)*vec2(1024., 512.); wl.a *= 1.+.40*max(0., log2(max(max(q.x, q.y), 1.))); } diffuseColor.a = wl.a*mix(1.15, .95, vK.y)*smoothstep(-.10, .22, vK.y-.25*abs(fract(vMapUv.x*8.)-.5));
      diffuseColor.rgb = uHair*mix(.75, 1.30, vK.x)*mix(.30, 1.55, smoothstep(.02, .80, wl.r)); gOcc = mix(.45, 1., wl.b)*mix(.6, 1., smoothstep(0., .35, vK.y));`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <lights_fragment_end>', LIGHT);
  };
  m.customProgramCacheKey = () => 'eyes-hair'; return m;
}

// ---------- a person ----------
const E = (x, y, z) => Q4().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), _q = Q4(), _r = Q4(), _v = V(), _w = V(), _m = new THREE.Matrix4();
export class Kit { constructor(o) { Object.assign(this, o); this.models = geometries(o); this.group = new THREE.Group(); } }
export class Person {
  constructor(kit, i) {
    const w = this.who = WHO[i], M = this.model = kit.models[w.m], mat = clothMaterial(), U = this.u = mat.userData.u, h = MODELS[w.m].head; this.i = i; this.tall = i === 0;
    U.uSkin.value.copy(w.skin); U.uHair.value.copy(w.hair); U.uTrous.value.copy(w.trousers); U.uShirt.value.copy(w.shirt || W[0]); U.uTie.value.copy(w.tie || W[0]); U.uKnit.value.copy(w.knit || W[0]); U.uJack.value.copy(w.jacket || W[0]); U.uSeed.value = i * 7.3 + 1; U.uFem.value = h[0] === 'f' ? 1 : 0; U.uAge.value = { m2: 1, f2: 0.8, tall: 0.6 }[h] || 0;
    this.group = new THREE.Group(); this.group.visible = false; this.rest = {}; this.par = {}; this.b = {}; const list = this.list = [], P = M.sex.pose;
    for (const [n, p, r] of M.sex.bones) { const b = new THREE.Bone(); this.rest[n] = V(...r); this.par[n] = p; this.b[n] = b; if (p) this.b[p].add(b); b.position.copy(this.rest[n]); if (p) b.position.sub(this.rest[p]); list.push(n); }
    const s = this.solid = new THREE.SkinnedMesh(M.g, mat); s.add(this.b.hips); s.updateMatrixWorld(true); const sk = new THREE.Skeleton(list.map(n => this.b[n])); s.bind(sk); s.castShadow = s.receiveShadow = true; s.boundingSphere = M.g.boundingSphere.clone(); s.morphTargetInfluences = [0, 0, 0]; this.group.add(s);
    this.lod = 0; const range = () => M.g.setDrawRange(...M.lod[this.lod]), far = () => M.g.setDrawRange(...M.lod[Math.min(2, this.lod + 1)]); s.onBeforeRender = range; s.onBeforeShadow = far;
    if (M.cards) { const f = this.fur = new THREE.SkinnedMesh(M.cards, hairMaterial(kit.wool, U)); f.bind(sk, s.bindMatrix); f.castShadow = false; f.receiveShadow = true; f.boundingSphere = M.cards.boundingSphere.clone(); f.boundingSphere.radius = 1.6; this.group.add(f); }
    this.pose = {}; for (const k in P) { const o = this.pose[k] = { hips: V(...P[k].hips), q: {} }; for (const n in P[k].rot) { const a = P[k].rot[n]; o.q[n] = Q4().setFromRotationMatrix(_m.set(a[0], a[1], a[2], 0, a[3], a[4], a[5], 0, a[6], a[7], a[8], 0, 0, 0, 0, 1)); } }
    this.Q = {}; this.at = {}; for (const n of list) { this.Q[n] = Q4(); this.at[n] = V(); } const R = this.rest; this.len = { th: R.thighL.distanceTo(R.shinL), sh: R.shinL.distanceTo(R.footL), ua: R.uarmL.distanceTo(R.farmL), fa: R.farmL.distanceTo(R.handL) };
    this.eye0 = M.eyes[0].clone().add(M.eyes[1]).multiplyScalar(0.5).sub(R.head); this.head = V(); this.front = V(0, 0, 1); this.lookAt = V(); this.clear();
  }
  clear() { Object.assign(this, { x: 0, z: 0, y: 0, yaw: 0, sit: 0, look: null, turn: 1.9, stare: 0, blink: 0, pace: 0, bow: 0, reach: 0, lean: 0, typing: 0, tremble: 0, headDown: 0, glow: 0, away: 0, tear: 0, pupil: 0.12, follow: 3, dirty: true, cur: { sit: 0, hy: 0, hp: 0, bow: 0, lean: 0, reach: 0, stare: 0, down: 0, gx: 0, gy: 0, blink: 0, glow: 0 }, gait: 0, t: Math.random() * 9, stepped: null, on: false }); this.group.visible = false; return this; }
  put(x, z, yaw, sit = 0) { this.x = x; this.z = z; this.yaw = yaw; this.sit = sit; this.on = true; this.group.visible = true; this.dirty = true; return this; }
  snap() { const c = this.cur; c.sit = this.sit; c.bow = this.bow; c.lean = this.lean; c.reach = this.reach; c.stare = this.stare; c.down = this.headDown; c.blink = this.blink; c.glow = this.glow; const [a, b] = this.aim(); c.hy = a; c.hp = b; this.solve(0); return this; }
  // where the head wants to go: yaw and pitch against the body
  aim() { if (!this.look) return [this.away, this.headDown]; const c = Math.cos(this.yaw), s = Math.sin(this.yaw), S = this.who.size, dx = this.look.x - this.x, dz = this.look.z - this.z, lx = dx * c - dz * s, lz = dx * s + dz * c, h = this.at.head, y = Math.atan2(lx - h.x * S[0], lz - h.z * S[2]), d = Math.hypot(lx, lz), p = Math.atan2((h.y + 0.05) * S[1] - this.look.y, d); return [Math.abs(y) > this.turn + 0.5 ? clamp(this.cur.hy, -this.turn, this.turn) : clamp(y, -this.turn, this.turn), clamp(p, -0.6, 0.75)]; }
  update(dt, near = 5) {
    const c = this.cur, k = this.follow, was = c.hy + c.hp * 3 + c.sit * 7 + c.bow * 11 + c.lean + c.reach * 5 + c.stare * 2 + c.blink; this.t += dt; const [a, b] = this.aim(), v = Math.abs(a - c.hy), lim = (0.5 + k) * dt;
    c.hy += clamp((a - c.hy) * Math.min(1, k * dt), -lim, lim); c.hp = damp(c.hp, b, k, dt); c.sit += clamp(this.sit - c.sit, -dt / 1.5, dt / 1.7); c.bow = damp(c.bow, this.bow, 2.6, dt); c.lean = damp(c.lean, this.lean, 3, dt); c.reach = damp(c.reach, this.reach, 7, dt); c.stare = damp(c.stare, this.stare, 4, dt); c.blink = damp(c.blink, this.blink, 22, dt); c.glow = damp(c.glow, this.glow, 6, dt); this.lod = near < 2.2 ? 0 : near < 6 ? 1 : 2; if (this.fur) this.fur.visible = near < 4.5;
    this.solid.morphTargetInfluences[1] = c.stare; this.solid.morphTargetInfluences[2] = c.blink; const U = this.u; U.uGlow.value = c.glow; U.uTear.value = this.tear; U.uPupil.value = this.pupil;
    if (this.dirty || this.pace > 0.02 || this.typing || this.tremble || near < 7 || Math.abs(was - (c.hy + c.hp * 3 + c.sit * 7 + c.bow * 11 + c.lean + c.reach * 5 + c.stare * 2 + c.blink)) > 1e-4) this.solve(dt); this.dirty = false;
  }
  bone(n, q) { const p = this.par[n]; this.Q[n].copy(q); if (p) this.at[n].copy(this.rest[n]).sub(this.rest[p]).applyQuaternion(this.Q[p]).add(this.at[p]); }
  mix(n, k) { return _q.copy(this.pose.stand.q[n]).slerp(this.pose.seat.q[n], k); }
  solve(dt) {
    const c = this.cur, A = this.at, S = this.who.size, sit = smooth(c.sit), rise = Math.sin(Math.PI * c.sit) * (this.sit < 0.5 ? 1 : 0.5), v = this.pace, w = clamp(v / 0.4), t = this.t, br = Math.sin(t * 1.15 + this.i), TR = this.tremble * 0.012, H = A.hips, L = this.len, g = this.gait * Math.PI * 2;
    H.lerpVectors(this.pose.stand.hips, this.pose.seat.hips, sit); H.y += (this.seatY || 0) * sit; H.y -= w * (0.028 + 0.012 * Math.cos(g * 2)) + c.bow * 0.02; H.x = w * 0.020 * Math.sin(g); H.z += rise * 0.06;
    const lean = c.lean + rise * 0.62 + w * 0.05, yw = c.hy, tw = clamp(yw * 0.30, -0.55, 0.55), over = clamp(Math.abs(yw) - 1.1, 0, 1), P = (n, x, y, z = 0) => this.bone(n, _r.setFromEuler(_e.set(x, y, z, 'YXZ')).multiply(this.mix(n, sit)));
    P('hips', rise * 0.35 + c.bow * 0.16, 0, w * 0.03 * Math.sin(g)); P('spine', lean * 0.6 + c.bow * 0.42, tw * 0.35); P('chest', lean + c.bow * 0.78 + br * 0.006, tw); P('neck', lean * 0.55 + c.bow * 0.86 + c.hp * 0.35 + over * 0.05, lerp(tw, yw, 0.5), 0); P('head', c.hp + c.bow * 0.10 + TR * Math.sin(t * 61), yw + TR * Math.sin(t * 47 + 1), over * -0.10 * Math.sign(yw) + (this.roll || 0));
    for (const s of SIDES) {
      const k = s === 'L' ? 1 : -1; if (w > 0.01 && sit < 0.02) { // one step after the other, and nothing else moves
        const st = clamp(0.24 + 0.24 * v, 0, 0.72), ph = (this.gait + (k > 0 ? 0 : 0.5)) % 1, du = 0.62; let z, y = 0, pt = 0; if (ph < du) { z = lerp(st / 2, -st / 2, ph / du) * 1.24; pt = smooth((ph / du - 0.7) / 0.3) * 0.35; } else { const u = (ph - du) / (1 - du); z = lerp(-st / 2, st / 2, smooth(u)) * 1.24; y = Math.sin(u * Math.PI) * (0.045 + 0.02 * v); pt = lerp(0.35, -0.18, u); }
        z *= w; y *= w; this.bone('thigh' + s, this.mix('thigh' + s, 0)); const h = A['thigh' + s], fy = this.rest['foot' + s].y + 0.02 + y + Math.max(0, pt) * 0.09, dy = h.y - fy, D = Math.min(Math.hypot(dy, z), (L.th + L.sh) * 0.998), a = Math.acos(clamp((L.th * L.th + D * D - L.sh * L.sh) / (2 * L.th * D), -1, 1)), b = Math.acos(clamp((L.sh * L.sh + D * D - L.th * L.th) / (2 * L.sh * D), -1, 1)), dir = Math.atan2(z, dy);
        this.bone('thigh' + s, _r.setFromAxisAngle(X, -(dir + a)).multiply(this.pose.stand.q['thigh' + s])); this.bone('shin' + s, _r.setFromAxisAngle(X, -(dir - b)).multiply(this.pose.stand.q['shin' + s])); this.bone('foot' + s, _r.setFromAxisAngle(X, pt * w).multiply(this.pose.stand.q['foot' + s]));
      } else for (const n of ['thigh', 'shin', 'foot']) this.bone(n + s, this.mix(n + s, sit));
      const bw = E(lean * 0.35 + c.bow * 0.35, tw * (1 - sit) * 0.8, 0); this.bone('uarm' + s, bw.clone().multiply(this.mix('uarm' + s, sit))); this.bone('farm' + s, bw.clone().multiply(this.mix('farm' + s, sit))); this.bone('hand' + s, bw.clone().multiply(this.mix('hand' + s, sit)));
      if (c.reach > 0.01 && this.hold) { // both hands to your face
        const q = this.toBody(this.hold, _v).add(_w.set(k * 0.115, -0.06, -0.02)), sh = A['uarm' + s], d = q.clone().sub(sh), D = clamp(d.length(), 0.12, (L.ua + L.fa) * 0.995); d.normalize(); const cs = clamp((L.ua * L.ua + D * D - L.fa * L.fa) / (2 * L.ua * D), -1, 1), pole = V(k * 0.7, -1, -0.1); pole.addScaledVector(d, -pole.dot(d)).normalize(); const mid = d.clone().multiplyScalar(L.ua * cs).addScaledVector(pole, L.ua * Math.sqrt(1 - cs * cs)), R = this.rest;
        const u0 = R['farm' + s].clone().sub(R['uarm' + s]).normalize(), f0 = R['hand' + s].clone().sub(R['farm' + s]).normalize(), q1 = Q4().setFromUnitVectors(u0, mid.clone().normalize()), f1 = d.clone().multiplyScalar(D).sub(mid).normalize(); this.bone('uarm' + s, _r.copy(this.Q['uarm' + s]).slerp(q1, c.reach)); const q2 = Q4().setFromUnitVectors(f0, f1); this.bone('farm' + s, _r.copy(this.Q['farm' + s]).slerp(q2, c.reach)); this.bone('hand' + s, _r.copy(this.Q['hand' + s]).slerp(q2, c.reach)); }
      const ax = this.hx ||= {}, x = ax[s] ||= this.bend(s), hq = this.Q['hand' + s]; for (const [n, i, f] of [['fa', 0.28, 1], ['fb', 0.62, 0.8], ['fc', 0.9, 0.6]]) { const u = lerp(i, 0.12, c.reach) + (this.typing ? this.typing * f * 0.20 * Math.max(0, Math.sin(t * (13 + k) + k * 2) * Math.sin(t * 3.1 + k)) : 0); this.bone(n + s, Q4().copy(hq).multiply(_r.setFromAxisAngle(x, u))); } this.bone('ft' + s, Q4().copy(hq));
    }
    for (const n of this.list) { const p = this.par[n], b = this.b[n]; if (p) b.quaternion.copy(_q.copy(this.Q[p]).invert().multiply(this.Q[n])); else { b.quaternion.copy(this.Q[n]); b.position.copy(A[n]); } }
    this.solid.morphTargetInfluences[0] = sit; this.u.uSit.value = sit; const G = this.group; G.position.set(this.x, this.y, this.z); G.rotation.y = this.yaw; G.scale.set(...S);
    this.head.copy(this.eye0).applyQuaternion(this.Q.head).add(A.head); this.out(this.head); this.front.set(0, 0, 1).applyQuaternion(this.Q.head).applyAxisAngle(Y, this.yaw);
    // the eyes go first and the head comes after
    const e = this.gazeAt || this.look; let gx = 0, gy = 0; if (e) { _v.set(e.x, e.y, e.z).sub(this.head).applyAxisAngle(Y, -this.yaw).applyQuaternion(_q.copy(this.Q.head).invert()).normalize(); gx = clamp(Math.atan2(_v.x, _v.z), -0.62, 0.62); gy = clamp(Math.asin(_v.y), -0.45, 0.40); if (_v.z < -0.2) gx = clamp(gx, -0.5, 0.5); } if (this.shift) { gx += this.shift[0]; gy += this.shift[1]; } c.gx = dt ? damp(c.gx, gx, 16, dt) : gx; c.gy = dt ? damp(c.gy, gy, 16, dt) : gy; this.u.uGaze.value.set(Math.sin(c.gx) * Math.cos(c.gy), Math.sin(c.gy), Math.cos(c.gx) * Math.cos(c.gy));
  }
  bend(s) { const R = this.rest, a = R['fa' + s].clone().sub(R['hand' + s]).normalize(), th = R['ft' + s].clone().sub(R['hand' + s]); const n = V().crossVectors(a, th); if (n.y > 0) n.negate(); n.addScaledVector(a, -n.dot(a)).normalize(); return V().crossVectors(a, n).normalize(); }
  out(p) { const S = this.who.size; p.set(p.x * S[0], p.y * S[1], p.z * S[2]).applyAxisAngle(Y, this.yaw); p.x += this.x; p.y += this.y; p.z += this.z; return p; }
  toBody(p, o) { const S = this.who.size; o.set(p.x - this.x, p.y - this.y, p.z - this.z).applyAxisAngle(Y, -this.yaw); return o.set(o.x / S[0], o.y / S[1], o.z / S[2]); }
  // moves the feet as fast as it goes. Calls stepped(x, z) when one comes down
  stride(dt, v) { this.pace = damp(this.pace, v, 9, dt); if (this.pace < 0.03 && v === 0) this.pace = 0; const st = clamp(0.24 + 0.24 * this.pace, 0, 0.72) * this.who.size[1], was = this.gait; this.gait = (this.gait + dt * this.pace / (2 * st)) % 1; if (this.pace > 0.15 && (was < 0.5 && this.gait >= 0.5 || this.gait < was)) this.stepped?.(this.x, this.z); }
}
const _e = new THREE.Euler();
