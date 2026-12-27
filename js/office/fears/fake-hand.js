// The player's own right hand, opened and laid on something. The hand in assets/hand.bin is a fist round a handle: here its fingers are unrolled along their own middle line, once, while the game loads.
// The skin of player.js goes with it: that shader reads its creases from where the points were in the fist, so the fist stays the position and the open hand is a difference on top (aD).
import * as THREE from 'three';
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, N = 140, S0 = -0.03, S1 = 0.112, DS = (S1 - S0) / (N - 1), JOINTS = [0, 0.0344, 0.0704];
// the middle line of a finger in the plane x, z: which way it goes after each joint (0: straight on from the back of the hand)
function line(A) { const L = []; let x = 0, z = 0; for (let i = 0; i < N; i++) { const s = S0 + i * DS; let a = 0, was = 0; A.forEach((v, j) => { a += (v - was) * ss(JOINTS[j] - 0.011, JOINTS[j] + 0.011, s); was = v; }); x -= Math.sin(a) * DS; z -= Math.cos(a) * DS; L.push([x, z, a]); } const o = L[Math.round(-S0 / DS)]; return { L, o }; }
export function openHand(player) {
  const fist = player?.right?.children.find(o => o.isMesh && o.geometry.attributes.nail); if (!fist) return null; const g0 = fist.geometry, P = g0.attributes.position.array, I = g0.index.array, n = P.length / 3, Q = new Float32Array(P);
  const A = line([1.003, 2.001, 2.958]), B = line([0.2, 0.4, 0.6]), ox = 0.0355 - A.o[0], oz = -0.022 - A.o[1];
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y > 0.0425 || x > 0.06 || z > 0.02 || x > 0.018 && z > 0) continue; let b = 1e9, k = 0; for (let j = 0; j < N; j++) { const dx = x - ox - A.L[j][0], dz = z - oz - A.L[j][1], d = dx * dx + dz * dz; if (d < b) { b = d; k = j; } }
    const s = S0 + k * DS; if (b > 0.017 * 0.017 || s < -0.02 || s > 0.06 && y > 0.0405) continue; const [ax, az, a] = A.L[k], [bx, bz, c] = B.L[k], dx = x - ox - ax, dz = z - oz - az, u = -dx * Math.sin(a) - dz * Math.cos(a), v = -dx * Math.cos(a) + dz * Math.sin(a); Q[i * 3] = ox + bx - u * Math.sin(c) - v * Math.cos(c); Q[i * 3 + 2] = oz + bz - u * Math.cos(c) + v * Math.sin(c);
  }
  // where the finger tips touched the palm the skin hung together: those few triangles go. They were on the inside, which nobody sees
  const far = (T, a, b) => Math.hypot(T[a * 3] - T[b * 3], T[a * 3 + 1] - T[b * 3 + 1], T[a * 3 + 2] - T[b * 3 + 2]), keep = []; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]]; if (Math.max(far(Q, a, b), far(Q, b, c), far(Q, c, a)) < Math.max(0.006, 3.2 * Math.max(far(P, a, b), far(P, b, c), far(P, c, a)))) keep.push(a, b, c); }
  const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.BufferAttribute(Q, 3)); t.setIndex(keep); t.computeVertexNormals(); const D = new Float32Array(n * 3); for (let i = 0; i < D.length; i++) D[i] = Q[i] - P[i];
  const g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setAttribute('aD', new THREE.BufferAttribute(D, 3)); g.setAttribute('aDN', t.attributes.normal); g.setIndex(keep);
  const skin = fist.material, m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 }); m.userData.grip = { value: new THREE.Vector4() }; m.userData.glow = { value: new THREE.Vector4() };
  m.onBeforeCompile = (s, r) => { skin.onBeforeCompile(s, r); s.uniforms.uGrip = m.userData.grip; s.uniforms.uGlow = m.userData.glow; s.vertexShader = s.vertexShader.replace('attribute float ao', 'attribute vec3 aD, aDN;\nattribute float ao').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = aDN;').replace('#include <project_vertex>', 'transformed += aD;\n#include <project_vertex>'); };
  m.customProgramCacheKey = () => 'hand open'; const h = new THREE.Mesh(g, m); h.name = 'your hand'; h.castShadow = false; h.receiveShadow = true; h.frustumCulled = false; h.visible = false; player.camera.add(h); return h;
}
// at: the middle of what it lies on, r how thick that is, both in the space of the camera. k 0 out of the picture .. 1 on it
const _z = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _m = new THREE.Matrix4(), _p = new THREE.Vector3();
export function layHand(h, at, r, k, t, shake) {
  h.visible = k > 0.02; if (!h.visible) return; const e = ss(0, 1, k), n = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 1.7 + b * 2) * 0.4;
  _p.set(at.x + r * 0.3, at.y + r * 1.02, at.z + 0.075).lerp(_x.set(0.27, -0.46, -0.24), 1 - e); _p.y += 0.05 * Math.sin(Math.PI * e); _p.x += shake * 0.006 * n(17, 1); _p.y += shake * 0.006 * n(21, 4) + 0.002 * n(1.1, 2);
  _z.set(0.4, -0.2, 0.16).sub(_p).normalize(); _x.set(0.2, 0.9, 0.38); _x.addScaledVector(_z, -_x.dot(_z)).normalize(); _y.crossVectors(_z, _x); _m.makeBasis(_x, _y, _z); h.position.copy(_p); h.quaternion.setFromRotationMatrix(_m);
}
