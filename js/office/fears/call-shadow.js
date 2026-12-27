// The shadow on the wall above the last telephone. It is thrown by nobody in the room: a second body in a small world of its own, drawn black into a little picture, and that picture lies on the wall.
//   new Shadow(renderer, body, { phone, handset }, parent, { x, z })    x: where the telephone stands, z: the wall
//   step(T, dt)   T: seconds on the line. AT says what happens when      off()
import * as THREE from 'three';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, lerp = (a, b, k) => a + (b - a) * k, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const AT = { in: 9.5, there: 14.6, turn: 15.6, reach: 17.4, take: 19.2, up: 21.4 };
const W = 3.6, H = 2.6, REST = 0.86;      // the picture on the wall, and how high the receiver's shadow lies there
export class Shadow {
  constructor(R, B, geo, parent, at, pose) {
    Object.assign(this, { R, B, pose, on: false, was: -1, held: 0 }); const S = this.scene = new THREE.Scene(), ink = this.ink = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide, fog: false }); B.mesh.material = ink; B.mesh.castShadow = false; S.add(B.group); B.group.visible = true;
    this.phone = new THREE.Mesh(geo.phone, ink); this.hs = new THREE.Mesh(geo.handset, ink); this.hs.rotation.order = 'YXZ'; this.table = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1, 0.1).translate(0, -0.5, 0), ink); S.add(this.phone, this.hs, this.table); this.cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 9); this.cam.position.set(0, 0, 4);
    this.rt = new THREE.WebGLRenderTarget(448, 324, { depthBuffer: true, stencilBuffer: false }); const u = this.u = { t: { value: this.rt.texture }, k: { value: 0 }, r: { value: 0.01 } };
    const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      fragmentShader: 'uniform sampler2D t; uniform float k, r; varying vec2 v; void main(){ float a = 0.; for (int i = 0; i < 16; i++) { float n = float(i)+.5, q = sqrt(n/16.)*r, w = n*2.39996; a += texture2D(t, v+vec2(cos(w)*.72, sin(w))*q).a; } a /= 16.; a *= smoothstep(0., .1, v.x)*smoothstep(1., .9, v.x); gl_FragColor = vec4(vec3(.004,.004,.006), a*k); }' });
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m); this.m.position.set(at.x, H / 2, at.z + 0.008); this.m.renderOrder = 3; this.m.visible = false; this.m.name = 'call shadow'; parent.add(this.m);
  }
  off() { this.on = this.m.visible = false; this.u.k.value = 0; this.was = -1; this.held = 0; }
  begin(dir) { this.on = this.m.visible = true; this.dir = dir; this.was = -1; this.held = 0; const B = this.B; Object.assign(B, { x: dir * 2.5, y: 0, z: 0, yaw: -dir * Math.PI / 2 }); B.vel.set(0, 0, 0); B.snap(this.pose({ bend: 0.55, lean: 0.2, hy: 0.24, hz: 0.5, pitch: 0.2, L: { ear: 1, curl: 0.75 }, R: { curl: 0.5 } })); }
  step(T, dt) {
    if (!this.on) return; const B = this.B, d = this.dir, s = lerp(1.0, 1.24, ss(AT.in, AT.up, T)), rest = V(0, REST / s, 0), go = T > AT.in && T < AT.there ? 1 : 0, reach = ss(AT.reach, AT.take, T), up = ss(AT.take + 0.3, AT.up, T), turn = ss(AT.turn, AT.turn + 0.9, T) * (1 - ss(AT.reach - 0.3, AT.reach + 0.6, T)) + ss(AT.up + 0.2, AT.up + 1.6, T);
    // it comes on for as long as the way is; then it stands bent over the table
    const far = d * (B.x - d * 0.66); B.vel.x = go && far > 0 ? -d * Math.min(0.5, far * 1.2 + 0.05) : 0; B.x += B.vel.x * dt; if (T >= AT.there && far > 0.02) B.x -= d * Math.min(far, dt * 0.35);
    const bow = ss(AT.reach - 0.4, AT.take, T) * (1 - 0.45 * up); B.y = -0.60 - 0.08 * bow - 0.14 * up; B.want = this.pose({ drop: 0.05 + 0.16 * bow, bend: 0.5 + 0.30 * bow, lean: 0.18 + 0.12 * bow, hx: 0, hy: lerp(0.26, 0.06, bow), hz: 0.52, yaw: -d * turn * 1.35, pitch: 0.16 * (1 - turn) + 0.2 * bow, roll: 0.25 * turn, L: { ear: 1, curl: 0.75 }, R: { ear: 0, cord: 0, ww: reach > 0.01 ? reach : 0, curl: lerp(0.15, 0.62, ss(AT.take - 0.4, AT.take, T)) } });
    const h = B.at.head, face = B.out(h.x, h.y - 0.02, h.z + 0.23), g = B.grip.R, p = rest.clone().lerp(face, up); p.z = 0; g.p.copy(p); g.f.set(-d, lerp(-0.25, 0.55, up), 0).normalize(); g.n.set(lerp(0, d, up * 0.6), lerp(-1, 0.3, up), 0).normalize(); B.update(dt, 4);
    this.held = T >= AT.take ? 1 : 0; this.hs.position.copy(p).setY(p.y - (this.held ? 0.02 : 0)); this.hs.rotation.set(0, 0, d * 1.15 * up); this.phone.position.set(0, rest.y - 0.089, 0); this.phone.rotation.y = 0.5; this.table.position.set(0, rest.y - 0.085, 0);
    this.u.k.value = 0.86 * ss(0.4, 3, T); this.u.r.value = lerp(0.030, 0.011, ss(AT.in, AT.there + 1, T)); const c = this.cam; c.left = -W / 2 / s; c.right = W / 2 / s; c.top = H / s; c.bottom = 0; c.updateProjectionMatrix();
    const R = this.R; if (!R) return; const was = R.getRenderTarget(), col = R.getClearColor(this._c ||= new THREE.Color()), a = R.getClearAlpha(), ac = R.autoClear, sh = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.autoClear = true; R.setClearColor(0, 0); R.setRenderTarget(this.rt); R.render(this.scene, c); R.setRenderTarget(was); R.setClearColor(col, a); R.autoClear = ac; R.shadowMap.autoUpdate = sh;
  }
}
