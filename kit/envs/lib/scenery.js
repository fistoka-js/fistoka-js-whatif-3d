// Building blocks for the "place" environments (desert, arctic, city, forest, beach, cave, mountains): a coloured
// ground that is level near the props, jagged peaks, sun and cloud sprites. All randomness comes from the rng given.
// Exports: terrain(s, opts), peakGeometry(rng, opts), clouds(rng, s, opts), sunSprites(dir, color, size), smooth(a, b, x).

import * as THREE from 'three';
import { glowSprite, glowTexture } from '../../engine/materials.js';

export const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// A ground: a 40s x 40s plane with vertex colours and heights, flat for the first `flat` units around the props (so they
// stand level), plus a flat far ring out to the horizon haze. height(x, z) and color(x, z, y) work in units of s.
// color returns a THREE.Color (it may reuse one object). Returns { object, mesh, geo }.
export function terrain(s, { seg = 72, size = 40, flat = 3, ramp = 4, height = null, color, farColor, material = null, far = true }) {
  const geo = new THREE.PlaneGeometry(size * s, size * s, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / s, z = pos.getZ(i) / s;
    let y = 0;
    if (height) { y = height(x, z) * smooth(flat, flat + ramp, Math.hypot(x, z)); pos.setY(i, y * s); }
    color(x, z, y).toArray(cols, i * 3);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material || new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.renderOrder = -5;
  const object = new THREE.Group();
  object.add(mesh);
  if (far) {
    const ring = new THREE.Mesh(new THREE.RingGeometry((size / 2 - 1) * s, 300 * s, 64, 1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: farColor }));
    ring.position.y = -0.03 * s; ring.renderOrder = -6;
    object.add(ring);
  }
  return { object, mesh, geo };
}

// A jagged peak, base radius 1 and height 1 (scale it): vertex colours go from rock at the foot to snow above snowLine
// (snow = null for bare rock). Faceted, from a cone with its vertices pushed about by a smooth function of position.
export function peakGeometry(rng, { seg = 9, rows = 8, rock, rock2 = rock, snow = null, snowLine = 0.55, jag = 0.22 }) {
  const geo = new THREE.ConeGeometry(1, 1, seg, rows, true);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  const ph = [rng() * 9, rng() * 9, rng() * 9];
  const cR = new THREE.Color(), cR2 = new THREE.Color(rock2), cS = new THREE.Color(snow ?? 0xffffff), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n1 = Math.sin(x * 7.1 + y * 5.3 + ph[0]) * Math.sin(z * 6.3 - y * 4.1 + ph[1]);
    const n2 = Math.sin(x * 13 + z * 11 + y * 9 + ph[2]);
    const edge = 1 - y; // the tip stays sharp
    x *= 1 + jag * n1 * edge; z *= 1 + jag * n1 * edge;
    y += jag * 0.35 * n2 * edge * edge;
    pos.setXYZ(i, x, y, z);
    cR.set(rock).lerp(cR2, 0.5 + 0.5 * n2);
    const k = snow === null ? 0 : smooth(snowLine - 0.06, snowLine + 0.1, y + 0.1 * n1);
    c.copy(cR).lerp(cS, k).toArray(cols, i * 3);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

// Soft cloud puffs in clusters, spread across the sky in front of the camera's usual view and round the sides.
export function clouds(rng, s, { color = 0xffffff, opacity = 0.8, clusters = 6, h0 = 10, h1 = 28, d0 = 60, d1 = 150 }) {
  const group = new THREE.Group();
  const mat = new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, depthWrite: false, fog: true });
  for (let i = 0; i < clusters; i++) {
    const a = -Math.PI / 2 + (rng() - 0.5) * Math.PI * 1.7, d = (d0 + rng() * (d1 - d0)) * s, h = (h0 + rng() * (h1 - h0)) * s;
    for (let j = 0; j < 6; j++) {
      const puff = new THREE.Sprite(mat), w = (8 + rng() * 10) * s;
      puff.scale.set(w * 1.8, w * 0.7, 1);
      puff.position.set(Math.cos(a) * d + (rng() - 0.5) * 14 * s, h + (rng() - 0.5) * 3 * s, Math.sin(a) * d + (rng() - 0.5) * 6 * s);
      group.add(puff);
    }
  }
  return group;
}

// A sun (glow + bright core) far away in direction dir; add it to a group that follows the camera.
export function sunSprites(dir, color, size, coreOpacity = 1) {
  const g = new THREE.Group();
  const sun = glowSprite(color, size, 1), core = glowSprite(0xffffff, size * 0.22, coreOpacity);
  sun.material.fog = core.material.fog = false;
  sun.position.copy(dir).normalize().multiplyScalar(400); core.position.copy(sun.position);
  g.add(sun, core);
  return g;
}
