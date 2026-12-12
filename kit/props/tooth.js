// Prop: tooth. A lower molar: a glossy white crown with four rounded cusps and the grooves between them, a narrower neck,
// and two cream roots that spread apart. With "cut" the front half is sliced away to show the layers: white enamel over
// the crown, yellow dentin under it, a thin cementum skin on the roots, and the pink-red pulp (nerves and blood
// vessels) in a chamber with horns up under the cusps and canals down each root.
// Exports: meta, build(params, ctx). Static.

import * as THREE from 'three';
import { sweep } from './lib/sweep.js';
import { smoothstep } from './lib/noise.js';

export const meta = {
  name: 'tooth',
  summary: 'A molar tooth with cusps and two roots. "cut" slices it open to show enamel, dentin and the pink pulp with its root canals.',
  notes: 'Crown up, roots down; the cut face points at the camera (+z).',
  tags: ['body', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#f4f1e6', doc: 'enamel (crown) colour' },
    cut: { type: 'bool', default: false, doc: 'slice the front half away to show enamel, dentin and pulp' },
  },
  animatable: {},
};

const CUSPS = [[-0.14, -0.11], [0.13, -0.12], [-0.13, 0.12], [0.14, 0.11]];
// The crown from a unit-sphere direction: a rounded block, bulging then narrowing to the neck, cusps and grooves on top.
function crownPoint(x, y, z) {
  const sp = v => Math.sign(v) * Math.pow(Math.abs(v), 0.72);
  const neck = y < 0 ? 1 - 0.24 * Math.pow(-y, 1.6) : 1;
  const X = sp(x) * 0.3 * neck, Z = sp(z) * 0.26 * neck;
  let Y = 0.19 + y * 0.15;
  const top = smoothstep(0.2, 0.85, y);
  let bumps = 0;
  for (const [cx, cz] of CUSPS) bumps += Math.exp(-(((X - cx) ** 2 + (Z - cz) ** 2) / 0.006));
  Y += top * (0.07 * bumps - 0.03 * Math.exp(-((Z / 0.035) ** 2)) - 0.02 * Math.exp(-((X / 0.03) ** 2)));
  return [X, Y, Z];
}
// The two roots: centre line (in the x-y plane) and radius, u = 0 at the crown to 1 at the tip.
const ROOTS = [
  { c: u => [-0.1 - 0.09 * u + 0.03 * u * u, 0.1 - 0.62 * u], r: u => 0.105 * (1 - 0.72 * u) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.9) / 0.1) ** 2)) },
  { c: u => [0.1 + 0.07 * u + 0.02 * u * u, 0.1 - 0.58 * u], r: u => 0.1 * (1 - 0.72 * u) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.9) / 0.1) ** 2)) },
];

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; };
  const group = new THREE.Group(), cut = !!params.cut;
  const enamel = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.22, rim: 0.3 }));
  const cementum = keep(ctx.mat.solid(0xe6d3a2, { rough: 0.6, rim: 0.2 }));   // "main" so the glow action lights it; setColor below keeps the colour on the enamel only
  const geo = keep(new THREE.SphereGeometry(1, 56, 44)), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const p = crownPoint(pos.getX(i), pos.getY(i), pos.getZ(i));
    pos.setXYZ(i, p[0], p[1], cut ? Math.min(p[2], 0) : p[2]);
  }
  geo.computeVertexNormals();
  const crown = new THREE.Mesh(geo, enamel);
  group.add(crown);
  for (const R of ROOTS) {
    const s = sweep(THREE, 30, 16, R.r);
    s.set(u => [...R.c(u), 0]);
    const p = s.geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i) * 1.25; p.setZ(i, cut ? Math.min(z, 0) : z); }   // roots are broad front to back
    // Uncut: stretching z by 1.25 turns a normal (nx,ny,nz) into (nx,ny,nz/1.25); sweep's own normals are seamless, so scale them instead of recomputing (recompute splits the closing seam).
    // Cut: the front half is flattened and hidden behind the cut layers, so recomputing is fine there.
    if (cut) s.geo.computeVertexNormals();
    else { const n = s.geo.attributes.normal; for (let i = 0; i < n.count; i++) { n.setZ(i, n.getZ(i) / 1.25); const v = new THREE.Vector3().fromBufferAttribute(n, i).normalize(); n.setXYZ(i, v.x, v.y, v.z); } n.needsUpdate = true; }
    s.geo.computeBoundingBox(); s.geo.computeBoundingSphere();   // z changed after set(), so re-measure
    group.add(new THREE.Mesh(keep(s.geo), cementum));
  }

  if (cut) {
    const layer = (shapes, color, z, rough = 0.6) => {
      const g = keep(new THREE.ShapeGeometry(shapes, 8)); g.translate(0, 0, z);
      group.add(new THREE.Mesh(g, color.isMaterial ? color : keep(ctx.mat.solid(color, { rough, rim: 0.05 }))));
    };
    const ring = (fn, n) => Array.from({ length: n }, (_, i) => new THREE.Vector2(...fn((i / n) * Math.PI * 2)));
    // A root's cut outline at a fraction k of its width, from u0 to u1.
    const strip = (R, k, u0, u1) => {
      const L = [], Rr = [], n = 24;
      for (let i = 0; i <= n; i++) {
        const u = u0 + (u1 - u0) * (i / n), [x, y] = R.c(u), [x2, y2] = R.c(Math.min(1, u + 0.01)), [x1, y1] = R.c(Math.max(0, u - 0.01));
        const tx = x2 - x1, ty = y2 - y1, l = Math.hypot(tx, ty), r = R.r(u) * k;
        L.push(new THREE.Vector2(x - (ty / l) * r, y + (tx / l) * r)); Rr.push(new THREE.Vector2(x + (ty / l) * r, y - (tx / l) * r));
      }
      return new THREE.Shape([...L, ...Rr.reverse()]);
    };
    const crownCut = a => crownPoint(Math.cos(a), Math.sin(a), 0);
    layer([new THREE.Shape(ring(a => crownCut(a).slice(0, 2), 120))], enamel, 0.004);       // enamel (same material: follows the colour)
    layer(ROOTS.map(R => strip(R, 1, 0.02, 1)), 0xe6d3a2, 0.006);                                                 // cementum
    const dentin = [new THREE.Shape(ring(a => { const [x, y] = crownCut(a); return [x * 0.8, 0.05 + (y - 0.05) * 0.72]; }, 120)),
      ...ROOTS.map(R => strip(R, 0.86, 0, 0.985))];
    layer(dentin, 0xf0d9a0, 0.008);
    // Pulp: a chamber with a horn under each cusp seen in the cut, and a canal down the middle of each root.
    const pulp = [new THREE.Shape(ring(a => {
      const horn = Math.exp(-(((a - 1.15) / 0.22) ** 2)) + Math.exp(-(((a - 2.0) / 0.22) ** 2));
      const r = 1 + 0.55 * horn;
      return [Math.cos(a) * 0.125 * r, 0.12 + Math.sin(a) * 0.05 * r];
    }, 80)), ...ROOTS.map(R => strip(R, 0.24, 0, 0.95))];
    layer(pulp, 0xd84a58, 0.012, 0.45);
  }
  // Every layer is "main" so glow lights the whole tooth in its own colours; the colour action tints only the enamel (the shared material).
  return { object: group, setColor(hex) { ctx.mat.setColor(crown, hex); }, dispose() { for (const x of made) x.dispose(); } };
}
