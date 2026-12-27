// Two small things for the hound's last corridor: its breath on the glass in front of you, from the right; and your own shadow, for a light that stands behind you.
import * as THREE from 'three';
import { mergeGeometries } from '../../../vendor/addons/BufferGeometryUtils.js';
const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const FOG = () => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uK: { value: 0 }, uC: { value: 0.16 }, uT: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 u; uniform float uK, uC, uT;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){ vec2 p = (u - vec2(1.02, .50)) * vec2(1.15, .95); float r = length(p) + .10*(n(u*5.) - .5) + .05*(n(u*17.) - .5), a = smoothstep(.10 + .52*uK, .02, r - .02);
  float wet = .94 - .22*smoothstep(.72, .80, n(u*vec2(60., 34.)))*smoothstep(.9, .3, a); gl_FragColor = vec4(vec3(uC)*vec3(.93, 1., .97), clamp(a*wet, 0., 1.)*.80*min(1., uK*1.6)); }` }); m.name = 'hound breath'; return m; };
// somebody standing, seen by nothing but the light. Feet at 0, eyes at 1.62, facing +z
function person() {
  const L = [], add = (g, x, y, z) => { g.deleteAttribute('uv'); L.push(g.toNonIndexed().translate(x, y, z)); }, limb = (a, b, r0, r1) => { const d = V().subVectors(b, a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 10, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); add(g, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); add(new THREE.SphereGeometry(r1, 10, 8), b.x, b.y, b.z); };
  add(new THREE.SphereGeometry(0.118, 18, 14).scale(0.86, 1.18, 1.02), 0, 1.635, 0.01); limb(V(0, 1.40, -0.02), V(0, 1.56, 0), 0.080, 0.068); add(new THREE.SphereGeometry(0.2, 18, 12).scale(1.0, 0.62, 0.55), 0, 1.36, -0.02); limb(V(0, 0.92, 0), V(0, 1.32, -0.01), 0.155, 0.165); add(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 0.8, 0.75), 0, 0.92, 0);
  for (const s of [-1, 1]) { const sh = V(s * 0.185, 1.36, -0.02), el = V(s * 0.265, 1.08, -0.02), wr = V(s * 0.275, 0.84, 0.05); limb(V(s * 0.05, 1.40, -0.02), sh, 0.06, 0.062); limb(sh, el, 0.055, 0.045); limb(el, wr, 0.042, 0.032); limb(wr, V(s * 0.27, 0.74, 0.07), 0.035, 0.03); const kn = V(s * 0.105, 0.48, 0.02), an = V(s * 0.115, 0.08, -0.02); limb(V(s * 0.09, 0.9, 0), kn, 0.085, 0.06); limb(kn, an, 0.055, 0.04); }
  return mergeGeometries(L); }
// The hound's head for the same light: its own is too narrow to leave a clear shadow. From in front it might be somebody's, on too long a neck; from the side it is all muzzle. The lower jaw is a piece of its own
const piece = L => mergeGeometries(L.map(g => { g.deleteAttribute('uv'); return g.toNonIndexed(); })), cone = (r, h, x, y, z, rx = 0, rz = 0) => new THREE.ConeGeometry(r, h, 7).rotateX(rx).rotateZ(rz).translate(x, y, z);
function skull() {
  const L = [new THREE.SphereGeometry(0.088, 18, 14).scale(0.92, 1.12, 1.12), new THREE.SphereGeometry(0.046, 12, 10).scale(1.2, 0.7, 1).translate(0, 0.030, 0.070), new THREE.CylinderGeometry(0.033, 0.062, 0.19, 12, 1).scale(1, 1, 0.80).rotateX(1.62).translate(0, -0.024, 0.150), new THREE.SphereGeometry(0.034, 10, 8).scale(1, 0.95, 0.8).translate(0, -0.026, 0.245), new THREE.CylinderGeometry(0.052, 0.105, 0.42, 12, 1).rotateX(0.42).translate(0, -0.21, -0.115)];
  L.push(cone(0.030, 0.15, 0.052, 0.062, -0.115, -1.25, -0.16), cone(0.030, 0.085, -0.052, 0.058, -0.10, -1.05, 0.16)); for (const [z, h, r] of [[0.240, 0.062, 0.0105], [0.205, 0.026, 0.009], [0.172, 0.030, 0.010], [0.138, 0.026, 0.010]]) for (const x of [-0.018, 0.018]) L.push(cone(r, h, x, -0.046 - h * 0.42, z, PI));
  for (let i = 0; i < 16; i++) { const t = i / 15; L.push(cone(0.010, 0.05 + 0.05 * ((i * 0.618) % 1), 0.02 * Math.sin(i * 2.4), 0.02 - 0.36 * t, -0.115 - 0.17 * t, -1.5 - 0.5 * ((i * 0.37) % 1))); } return piece(L); }
function chin() { const L = [new THREE.CylinderGeometry(0.021, 0.046, 0.21, 10, 1).scale(1, 1, 0.75).rotateX(1.62).translate(0, -0.022, 0.095), new THREE.SphereGeometry(0.024, 8, 6).translate(0, -0.022, 0.20), new THREE.SphereGeometry(0.05, 10, 8).scale(1, 0.9, 1)]; for (const [z, h, r] of [[0.200, 0.055, 0.010], [0.165, 0.024, 0.009], [0.130, 0.026, 0.009]]) for (const x of [-0.014, 0.014]) L.push(cone(r, h, x, -0.006 + h * 0.42, z)); return piece(L); }
export class Glass {
  constructor(group) {
    this.fog = 0; this.lum = 0.16; this.k = 0; this.t = 0; const m = this.mat = FOG(), f = this.pane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); f.name = 'hound breath'; f.frustumCulled = false; f.visible = false; f.renderOrder = 60; f.raycast = () => {}; f.matrixAutoUpdate = false;
    const cast = (g, name) => { const b = new THREE.Mesh(g, m), n = g.attributes.position.count; b.name = name; b.castShadow = true; b.frustumCulled = false; b.visible = false; b.raycast = () => {}; g.setDrawRange(0, 0); b.onBeforeShadow = (r, o, c, sc) => { if (sc === this.by) g.setDrawRange(0, n); }; b.onAfterShadow = () => g.setDrawRange(0, 0); return b; };      // only that one light sees them
    this.body = cast(person(), 'your shadow'); this.head = cast(skull(), 'its shadow'); this.chin = cast(chin(), 'its jaw'); this.chin.position.set(0, -0.048, 0.020); this.chin.visible = true; this.head.add(this.chin); group.add(f, this.body, this.head); }
  // Its head beside yours on the door. Reckoned back from the door, so that both are at the height of your eyes however near you stand. g: 0 behind your shoulder .. 1 risen; tilt: laid on one side; turn: 1 it has turned to you, its muzzle at your neck; jaw: how far that is open
  it(o) {
    const h = this.head, L = this.from; h.visible = !!o && !!L; if (!h.visible) return; const e = this.eye, D = 41.94, m = (D - L.x) / Math.max(1, e.x - L.x), y0 = L.y + (e.y - L.y) * m, z0 = L.z + (e.z - L.z) * m, mix = (a, b, k) => a + (b - a) * k, y = mix(mix(y0 - 0.44, y0 + 0.01, o.g), y0 + 0.015, o.turn), z = mix(mix(z0 - 0.17, z0 - 0.27, o.g), z0 - 0.30, o.turn), k = 0.965;
    h.position.set(L.x + (D - L.x) * k, L.y + (y - L.y) * k, L.z + (z - L.z) * k); h.scale.setScalar(0.90); h.rotation.set(0.52 * o.turn, mix(PI / 2, 0.08, o.turn), o.tilt, 'YXZ'); this.chin.rotation.x = 0.03 + 0.42 * o.jaw; }
  // your shadow in the light of this camera; null: none
  you(p, by = null, from = null) { const b = this.body; this.by = by; this.from = from; this.eye = p?.eye; b.visible = !!p; if (p) { b.position.set(p.pos.x, p.eye.y - 1.635, p.pos.z); b.rotation.y = p.yaw + Math.PI; } else this.it(null); }
  off() { this.fog = this.k = 0; this.pane.visible = false; this.you(null); }
  update(dt, G) {      // it comes with every breath and goes more slowly
    this.t += dt; const w = Math.max(0, Math.sin(this.t * 2.1)), to = this.fog * (0.35 + 0.65 * w); this.k = damp(this.k, to, to > this.k ? 3.2 : 0.8, dt); const f = this.pane; f.visible = this.k > 0.01; if (!f.visible) return;
    const c = G.camera, h = 2 * 0.1 * Math.tan(c.fov * Math.PI / 360); this.mat.uniforms.uC.value = this.lum; this.mat.uniforms.uK.value = this.k * (G.settings.calm ? 0.55 : 1); f.matrix.compose(V(0, 0, -0.1), new THREE.Quaternion(), V(h * c.aspect * 1.04, h * 1.04, 1)).premultiply(c.matrixWorld); f.matrixWorldNeedsUpdate = true; }
}
