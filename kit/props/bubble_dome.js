// Prop: bubble_dome. Half a soap bubble sitting on a surface (a dome, as a bubble looks resting on water or a table): the
// same clear rainbow skin and white window highlights as "bubble", with a thin bright rim where it meets the surface.
// Exports: meta, build(params, ctx). Builds "bubble", then swaps its sphere for the top half and moves the lower highlight.

import * as THREE from 'three';
import { meta as whole, build as buildBubble } from './bubble.js';

export const meta = {
  ...whole,
  name: 'bubble_dome',
  summary: 'Half a soap bubble resting on a surface: a clear rainbow dome with white highlights. Wobbles gently.',
  notes: 'A half-bubble (dome) that sits on the ground or on water, flat side down. For bubbles on a surface, foam, soap. A whole floating bubble: "bubble"; many: "bubble_cluster".',
  floats: false,
  animatable: {},   // the dome swaps in a half sphere, so stretch/cube/lumps would only misplace the highlights
  params: (({ shape, ...rest }) => rest)(whole.params),   // no "shape": the dome swaps in a half sphere, so it cannot be a cube
};

export function build(params, ctx) {
  const inst = buildBubble({ ...params, shape: 'sphere' }, ctx), [shell, , hi2] = inst.object.children;
  const dome = new THREE.SphereGeometry(0.5, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const rimG = new THREE.TorusGeometry(0.5, 0.006, 6, 64).rotateX(Math.PI / 2);
  const old = shell.geometry; shell.geometry = dome; old.dispose();
  hi2.position.set(0.3, 0.12, 0.37); hi2.lookAt(0, 0, 0);   // the lower highlight of the whole bubble would sit under the floor
  const rimMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, toneMapped: false });
  shell.add(new THREE.Mesh(rimG, rimMat));
  return { ...inst, dispose() { inst.dispose(); dome.dispose(); rimG.dispose(); rimMat.dispose(); } };
}
