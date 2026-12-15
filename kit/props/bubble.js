// Prop: bubble. A soap bubble: a nearly clear sphere whose thin skin shows swirling rainbow colours (brighter at the edge), with two white window-like highlights.
// Exports: meta, build(params, ctx). The colours drift and the bubble wobbles as pure functions of t.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const meta = {
  name: 'bubble',
  summary: 'A soap bubble: clear, thin, with shifting rainbow colours on its skin. Wobbles gently.',
  notes: 'One bubble (a thin transparent shell: things placed inside it stay visible). For a SQUARE or CUBE bubble use shape "cube" (see-through soap film, thin rainbow edges); never draw one with a box. A cube bubble fits in the same space as a round bubble of the same size (its edge is about 0.7 x size), so use the same size for both; it stays in frame from any angle.',
  tags: ['object', 'water'],
  floats: true,
  params: {
    shape: { type: 'enum', values: ['sphere', 'cube'], default: 'sphere', doc: 'sphere = the normal round bubble; cube = a square see-through soap-film bubble with thin iridescent edges' },
    color: { type: 'color', default: '#ffffff', doc: 'tint of the rainbow film (white = full rainbow)' },
  },
  animatable: {},
};

export function build(params, ctx) {
  const cube = params.shape === 'cube';
  const mat = new THREE.ShaderMaterial({
    uniforms: { uCube: { value: cube ? 1 : 0 }, uTime: { value: 0 }, uOpacity: { value: 1 }, uTint: { value: new THREE.Color(ctx.color(params.color)) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP;\n' +
      'void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uCube; uniform float uTime; uniform float uOpacity; uniform vec3 uTint; varying vec3 vN; varying vec3 vV; varying vec3 vP;\n' +
      'void main() {\n' +
      '  float d = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);\n' +
      '  float f = 1.0 - d;\n' +
      '  float h = f * 1.6 + vP.y * 1.3 + 0.35 * sin(vP.x * 7.0 + uTime * 0.8) + 0.3 * sin(vP.z * 6.0 - uTime * 0.6) + uTime * 0.05;\n' +
      '  vec3 film = 0.55 + 0.45 * cos(6.2831 * (h + vec3(0.0, 0.33, 0.67)));\n' +
      '  float a = (0.07 + 0.8 * pow(f, 2.4) + 0.12 * (0.5 + 0.5 * sin(h * 6.0))) * uOpacity;\n' +
      '  vec3 ap = abs(vP); float e = smoothstep(0.44, 0.5, max(min(ap.x, ap.y), max(min(ap.y, ap.z), min(ap.x, ap.z))));\n' + // e = 1 on the cube's edges, 0 on the flat faces
      '  if (uCube > 0.5) a = (0.1 + 0.12 * (0.5 + 0.5 * sin(h * 6.0)) + 0.7 * e) * uOpacity;\n' +
      '  gl_FragColor = vec4(film * uTint, a);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const hiMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: cube ? 0.45 : 0.85, toneMapped: false });
  // rounded edges: the shader lights only the cube's edges, so the faces stay clear
  const sg = cube ? new RoundedBoxGeometry(1, 1, 1, 5, 0.05) : new THREE.SphereGeometry(0.5, 48, 32), hg = new THREE.SphereGeometry(0.06, 12, 8);
  const group = new THREE.Group(), shell = new THREE.Mesh(sg, mat);
  const hi = new THREE.Mesh(hg, hiMat); hi.scale.set(2.2, 1.1, 0.25); hi.position.set(-0.22, 0.27, 0.36); hi.rotation.z = 0.6; hi.lookAt(0, 0, 0); hi.rotateZ(0.6);
  if (cube) { hi.position.set(-0.2, 0.25, 0.51); hi.rotation.set(0, 0, 0.5); hi.scale.set(2.2, 1.1, 0.05); }
  const hi2 = new THREE.Mesh(hg, hiMat); hi2.scale.set(0.8, 0.5, 0.2); hi2.position.set(0.25, -0.28, 0.34); hi2.lookAt(0, 0, 0);
  if (cube) { hi2.position.set(0.25, -0.28, 0.51); hi2.rotation.set(0, 0, 0); hi2.scale.set(0.8, 0.5, 0.05); }
  group.add(shell, hi, hi2);
  let cur = ctx.color(params.color);
  return {
    object: group,
    // The camera frames every prop as a ball as wide as its size; a cube turned 45 degrees is 1.41 times its edge wide,
    // so the cube's size box is that wide and the cube (edge 0.71 x size) never runs past the framing. Sphere: unchanged.
    ...(cube ? { bounds: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(Math.SQRT2, Math.SQRT2, Math.SQRT2)) } : {}),
    setColor(hex) { if (hex !== cur) { cur = hex; mat.uniforms.uTint.value.set(hex); } },
    update(t) {
      mat.uniforms.uTime.value = t;
      shell.scale.set(1 + 0.025 * Math.sin(t * 2.3), 1 - 0.03 * Math.sin(t * 2.3), 1 + 0.025 * Math.cos(t * 1.9));
    },
    dispose() { sg.dispose(); hg.dispose(); mat.dispose(); hiMat.dispose(); },
  };
}
