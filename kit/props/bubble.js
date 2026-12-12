// Prop: bubble. A soap bubble: a nearly clear sphere whose thin skin shows swirling rainbow colours (brighter at the edge), with two white window-like highlights.
// Exports: meta, build(params, ctx). The colours drift and the bubble wobbles as pure functions of t.

import * as THREE from 'three';

export const meta = {
  name: 'bubble',
  summary: 'A soap bubble: clear, thin, with shifting rainbow colours on its skin. Wobbles gently.',
  notes: 'One bubble (a thin transparent shell: things placed inside it stay visible).',
  tags: ['object', 'water'],
  floats: true,
  params: {
    color: { type: 'color', default: '#ffffff', doc: 'tint of the rainbow film (white = full rainbow)' },
  },
  animatable: {},
};

export function build(params, ctx) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uTint: { value: new THREE.Color(ctx.color(params.color)) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP;\n' +
      'void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uTime; uniform float uOpacity; uniform vec3 uTint; varying vec3 vN; varying vec3 vV; varying vec3 vP;\n' +
      'void main() {\n' +
      '  float d = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);\n' +
      '  float f = 1.0 - d;\n' +
      '  float h = f * 1.6 + vP.y * 1.3 + 0.35 * sin(vP.x * 7.0 + uTime * 0.8) + 0.3 * sin(vP.z * 6.0 - uTime * 0.6) + uTime * 0.05;\n' +
      '  vec3 film = 0.55 + 0.45 * cos(6.2831 * (h + vec3(0.0, 0.33, 0.67)));\n' +
      '  float a = (0.07 + 0.8 * pow(f, 2.4) + 0.12 * (0.5 + 0.5 * sin(h * 6.0))) * uOpacity;\n' +
      '  gl_FragColor = vec4(film * uTint, a);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const hiMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, toneMapped: false });
  const sg = new THREE.SphereGeometry(0.5, 48, 32), hg = new THREE.SphereGeometry(0.06, 12, 8);
  const group = new THREE.Group(), shell = new THREE.Mesh(sg, mat);
  const hi = new THREE.Mesh(hg, hiMat); hi.scale.set(2.2, 1.1, 0.25); hi.position.set(-0.22, 0.27, 0.36); hi.rotation.z = 0.6; hi.lookAt(0, 0, 0); hi.rotateZ(0.6);
  const hi2 = new THREE.Mesh(hg, hiMat); hi2.scale.set(0.8, 0.5, 0.2); hi2.position.set(0.25, -0.28, 0.34); hi2.lookAt(0, 0, 0);
  group.add(shell, hi, hi2);
  let cur = ctx.color(params.color);
  return {
    object: group,
    setColor(hex) { if (hex !== cur) { cur = hex; mat.uniforms.uTint.value.set(hex); } },
    update(t) {
      mat.uniforms.uTime.value = t;
      shell.scale.set(1 + 0.025 * Math.sin(t * 2.3), 1 - 0.03 * Math.sin(t * 2.3), 1 + 0.025 * Math.cos(t * 1.9));
    },
    dispose() { sg.dispose(); hg.dispose(); mat.dispose(); hiMat.dispose(); },
  };
}
