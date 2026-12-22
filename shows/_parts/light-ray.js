// LIGHT RAY: one straight glowing beam with a bright core and a soft edge, that shoots from one point to another. Use two or more for a ray that bounces.
// From: chameleon-custom.
// Use:  const A = makeLightRay('#fff8ec'), B = makeLightRay('#4d8dff', .35); scene.add(A.obj, B.obj);
//       each frame:  A.update(V(-.4, .9, 0), V(0, 0, 0), .05, ss(1, 1.6, t)); B.update(V(0, 0, 0), V(.4, .9, 0), .05, ss(1.6, 2.2, t));
// makeLightRay(colour, core): core is the strength of the bright line in the middle: 1.1 for the ray coming in, .35 for a coloured ray going out.
// update(from, to, width, grow, fade): grow 0..1 is how far the ray has shot out, fade 0..1 is its strength.
// Weak points: a flat strip that faces the camera only when you look along -z. It is always drawn on top of everything. It adds light, so it hardly shows on a white background. For a flash where it bounces, add a small sprite with glowSprite there, as the show did.
import { THREE } from '/starter/stage.js';

export function makeLightRay(colour, core = 1.1) {
const beamMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, grow: { value: 1 }, a: { value: 1 }, core: { value: 1.1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform vec3 c0, c1; uniform float grow, a, core; varying vec2 vUv; void main(){ if (vUv.x > grow) discard; float s = vUv.y-.5, w = exp(-s*s/.04), c = exp(-s*s/.0036); gl_FragColor = vec4(mix(c0,c1,vUv.x)*(w*.9+c*core)*a*.55, 1.); }' });
const setBeam = (m, A, B, wd) => { m.position.copy(A).add(B).multiplyScalar(.5); m.rotation.set(0, 0, Math.atan2(B.y - A.y, B.x - A.x)); m.scale.set(A.distanceTo(B), wd, 1); };
const ray = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), beamMat()), u = ray.material.uniforms; ray.renderOrder = 5; u.c0.value.set(colour); u.c1.value.set(colour); u.core.value = core;
return { obj: ray, update: (from, to, width, grow = 1, fade = 1) => { setBeam(ray, from, to, width); u.grow.value = grow; u.a.value = fade; } };
}
