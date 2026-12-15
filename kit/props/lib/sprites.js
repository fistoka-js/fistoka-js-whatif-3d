// Shared by waterfall and puddle: many small soft or hard water blobs (spray, mist, drops, rain streaks), each one square turned to the camera.
// Exports: makeSprites(THREE, n, colour) -> { geo, mesh, mat, set(i, x, y, z, sx, sy, alpha, hard), park(x, y, z), flush() }.
//   sx, sy = half width and half height in prop units (a tall thin one is a falling streak), alpha 0..1 (0 = hidden), hard 0 = soft puff, 1 = round drop.
//   A hidden sprite stays at the park place, so the size box of the prop never grows because of it. The caller calls flush() after setting all of them.
// Colour is flat (spray is white, not shaded by the scene lights); uOpacity follows the engine's fade (setOpacity).

const VERT = `attribute vec2 aC; attribute vec4 aS; varying vec2 vU; varying float vA, vH;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); float sm = length(modelViewMatrix[0].xyz);
  vU = aC; vA = aS.z; vH = aS.w; mv.xy += aC * aS.xy * sm; gl_Position = projectionMatrix * mv; if (aS.z < 1e-4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`;
const FRAG = `uniform float uOpacity; uniform vec3 uCol; varying vec2 vU; varying float vA, vH;
void main() { float d = length(vU); float soft = pow(clamp(1.0 - d, 0.0, 1.0), 1.6), hard = 1.0 - smoothstep(0.7, 1.0, d);
  float a = vA * mix(soft, hard, vH) * uOpacity; if (a < 0.003) discard;
  vec3 col = uCol * (0.86 + 0.14 * clamp(vU.y * 0.5 + 0.5, 0.0, 1.0));   // a little lighter on top
  gl_FragColor = vec4(col, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export function makeSprites(THREE, n, colour = [0.93, 0.97, 1.0]) {
  const P = new Float32Array(n * 12), S = new Float32Array(n * 16), C = new Float32Array(n * 8), I = [], park = [0, 0.05, 0];
  for (let i = 0; i < n; i++) { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((c, k) => C.set(c, (i * 4 + k) * 2)); I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  const geo = new THREE.BufferGeometry(), pa = new THREE.BufferAttribute(P, 3), sa = new THREE.BufferAttribute(S, 4);
  pa.setUsage(THREE.DynamicDrawUsage); sa.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pa); geo.setAttribute('aS', sa); geo.setAttribute('aC', new THREE.BufferAttribute(C, 2)); geo.setIndex(I);
  const mat = new THREE.ShaderMaterial({ uniforms: { uOpacity: { value: 1 }, uCol: { value: new THREE.Vector3(...colour) } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  return {
    geo, mesh, mat,
    park(x, y, z) { park[0] = x; park[1] = y; park[2] = z; },
    set(i, x, y, z, sx, sy, a, hard = 0) {
      for (let k = 0; k < 4; k++) { const v = i * 4 + k; if (a > 1e-4) P.set([x, y, z], v * 3); else P.set(park, v * 3); S.set([sx, sy, a > 1e-4 ? a : 0, hard], v * 4); }
    },
    flush() { pa.needsUpdate = true; sa.needsUpdate = true; },
  };
}
