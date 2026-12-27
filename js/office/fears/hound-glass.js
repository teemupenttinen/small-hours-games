// Two small things for the hound's last corridor: its breath on the glass in front of you, from the right; and your own shadow, for a light that stands behind you.
import * as THREE from 'three';
import { mergeGeometries } from '../../../vendor/addons/BufferGeometryUtils.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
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
// The hound's head from in front, for the same light: its own is too narrow to leave a clear shadow
function skull() {
  const L = [], add = g => { g.deleteAttribute('uv'); L.push(g.toNonIndexed()); }; add(new THREE.SphereGeometry(0.108, 16, 12).scale(1, 0.95, 1)); add(new THREE.SphereGeometry(0.07, 14, 10).scale(1, 1, 1.6).translate(0, -0.07, 0.08)); add(new THREE.CylinderGeometry(0.075, 0.13, 0.30, 12, 1).translate(0, -0.20, -0.02));
  for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.052, s > 0 ? 0.21 : 0.16, 9).scale(1, 1, 0.6).rotateZ(-s * 0.30).translate(s * 0.088, s > 0 ? 0.155 : 0.135, -0.02)); return mergeGeometries(L); }
export class Glass {
  constructor(group) {
    this.fog = 0; this.lum = 0.16; this.k = 0; this.t = 0; const m = this.mat = FOG(), f = this.pane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); f.name = 'hound breath'; f.frustumCulled = false; f.visible = false; f.renderOrder = 60; f.raycast = () => {}; f.matrixAutoUpdate = false;
    const cast = (g, name) => { const b = new THREE.Mesh(g, m), n = g.attributes.position.count; b.name = name; b.castShadow = true; b.frustumCulled = false; b.visible = false; b.raycast = () => {}; g.setDrawRange(0, 0); b.onBeforeShadow = (r, o, c, sc) => { if (sc === this.by) g.setDrawRange(0, n); }; b.onAfterShadow = () => g.setDrawRange(0, 0); return b; };      // only that one light sees them
    this.body = cast(person(), 'your shadow'); this.head = cast(skull(), 'its shadow'); group.add(f, this.body, this.head); }
  it(at, tilt = 0) { const h = this.head; h.visible = !!at; if (at) { h.position.set(at.x, at.y, at.z); h.rotation.set(0, Math.PI / 2, tilt, 'YXZ'); } }
  // your shadow in the light of this camera; null: none
  you(p, by = null) { const b = this.body; this.by = by; b.visible = !!p; if (p) { b.position.set(p.pos.x, p.eye.y - 1.635, p.pos.z); b.rotation.y = p.yaw + Math.PI; } else this.it(null); }
  off() { this.fog = this.k = 0; this.pane.visible = false; this.you(null); }
  update(dt, G) {      // it comes with every breath and goes more slowly
    this.t += dt; const w = Math.max(0, Math.sin(this.t * 2.1)), to = this.fog * (0.35 + 0.65 * w); this.k = damp(this.k, to, to > this.k ? 3.2 : 0.8, dt); const f = this.pane; f.visible = this.k > 0.01; if (!f.visible) return;
    const c = G.camera, h = 2 * 0.1 * Math.tan(c.fov * Math.PI / 360); this.mat.uniforms.uC.value = this.lum; this.mat.uniforms.uK.value = this.k * (G.settings.calm ? 0.55 : 1); f.matrix.compose(V(0, 0, -0.1), new THREE.Quaternion(), V(h * c.aspect * 1.04, h * 1.04, 1)).premultiply(c.matrixWorld); f.matrixWorldNeedsUpdate = true; }
}
