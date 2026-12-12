// Prop: roman_arch. One bay of a Roman aqueduct: a wall of weathered stone blocks with a round arch through it, wedge-shaped stones round the arch (the middle one, the keystone, larger) and a flat top.
// Exports: meta, build(params, ctx).

import * as THREE from 'three';
import { hash, fbm } from './lib/noise.js';

export const meta = {
  name: 'roman_arch',
  summary: 'A Roman aqueduct-style stone arch: weathered blocks, wedge-shaped arch stones with a keystone, flat top.',
  notes: 'One round arch in a wall, seen from the front (it is 0.5 deep). For Roman concrete, aqueducts, bridges, old buildings, arches.',
  tags: ['object', 'building', 'history'],
  floats: false,
  params: {
    color: { type: 'color', default: '#c9b595', doc: 'colour of the stone (warm sandstone by default)' },
    age: { type: 'number', min: 0, max: 1, default: 0.5, doc: 'weathering: 0 = clean new stone, 1 = dark, mossy and uneven' },
  },
  animatable: {},
};

const D = 0.5, RO = 0.4, RI = 0.3, TOP = 0.82, CY = 0.4 * TOP;   // the springline sits on a course line (4 of the 10 rows)

export function build(params, ctx) {
  const mat = ctx.mat.solid(0xffffff, { rough: 0.95, rim: 0.12, main: false }); mat.vertexColors = true;   // colour is in the vertex colours (setColor repaints them), not the material
  let cur = ctx.color(params.color);
  const stone = new THREE.Color(cur), moss = new THREE.Color(0x5c6b3c), dark = new THREE.Color(0x4a3f33);
  const age = Math.max(0, Math.min(1, params.age ?? 0.5));
  const group = new THREE.Group(), geos = [], recs = [];
  // One block of stone: its colour varies per block, darker and greener low down and with age.
  const paint = (g, x, y, z, seed, again) => {
    const k = hash(seed * 3.7 + 1) - 0.5, n = fbm(7, x * 6, y * 6, z * 6, 2);
    const c = stone.clone().multiplyScalar(1 + k * (0.18 + 0.3 * age)).lerp(moss, age * 0.45 * Math.max(0, 0.6 - y) * (0.4 + n)).lerp(dark, age * 0.3 * n);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) c.toArray(col, i);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!again) { geos.push(g); recs.push([g, x, y, z, seed]); } return g;
  };
  const block = (x0, x1, y0, y1, depth, seed, rot = 0) => {
    const g = paint(new THREE.BoxGeometry(x1 - x0 - 0.008, y1 - y0 - 0.008, depth), (x0 + x1) / 2, (y0 + y1) / 2, 0, seed);
    const m = new THREE.Mesh(g, mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); m.rotation.z = rot; group.add(m);
  };
  // Dark backing wall with the arched opening cut out (the "mortar" seen between the blocks).
  const sh = new THREE.Shape(); sh.moveTo(-0.5, 0); sh.lineTo(-RI, 0); sh.lineTo(-RI, CY); sh.absarc(0, CY, RI, Math.PI, 0, true); sh.lineTo(RI, 0); sh.lineTo(0.5, 0); sh.lineTo(0.5, TOP); sh.lineTo(-0.5, TOP); sh.closePath();
  const wall = new THREE.ExtrudeGeometry(sh, { depth: D - 0.02, bevelEnabled: false, curveSegments: 24 });
  wall.translate(0, 0, -(D - 0.02) / 2);
  const wc = new Float32Array(wall.attributes.position.count * 3); for (let i = 0; i < wc.length; i += 3) dark.clone().multiplyScalar(0.8).toArray(wc, i);
  wall.setAttribute('color', new THREE.BufferAttribute(wc, 3)); geos.push(wall);
  group.add(new THREE.Mesh(wall, mat));
  // Courses of blocks over the wall: each row is cut at the arch's sides, and blocks that would touch the arch ring are left out.
  const rows = 10, rh = TOP / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh, y1 = y0 + rh;
    let i = 0;
    for (const [s0, s1, middle] of [[-0.5, -RI, false], [-RI, RI, true], [RI, 0.5, false]]) {
      let x0 = s0;
      while (x0 < s1 - 1e-6) {
        let x1 = x0 + 0.09 + 0.08 * hash(r * 17 + i * 5.3 + 1); if (s1 - x1 < 0.07) x1 = s1;
        const d = Math.min(...[[x0, y0], [x0, y1], [x1, y0], [x1, y1]].map(([a, b]) => Math.hypot(a, b - CY)));
        if (middle ? (y0 >= CY - 1e-6 && d >= RO - 0.005) : (y1 <= CY + 1e-6 || d >= RO - 0.005)) block(x0, x1, y0, y1, D + 0.01 + 0.02 * hash(r + i * 3) * age, r * 31 + i);
        x0 = x1; i++;
      }
    }
  }
  // Wedge stones round the arch (voussoirs).
  const V = 15;
  for (let i = 0; i < V; i++) {
    const a0 = Math.PI * i / V, a1 = Math.PI * (i + 1) / V, key = i === (V - 1) / 2, ro = key ? RO + 0.05 : RO, gap = 0.012 / RI;
    const c = (r, a) => [Math.cos(a) * r, CY + Math.sin(a) * r];
    const s = new THREE.Shape(); s.moveTo(...c(RI, a0 + gap)); s.lineTo(...c(ro, a0 + gap)); s.lineTo(...c(ro, a1 - gap)); s.lineTo(...c(RI, a1 - gap)); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: D + 0.03, bevelEnabled: false }); g.translate(0, 0, -(D + 0.03) / 2);
    const m = (a0 + a1) / 2; paint(g, Math.cos(m) * RO, CY + Math.sin(m) * RO, 0, 900 + i);
    group.add(new THREE.Mesh(g, mat));
  }
  // Cornice (flat top slab) and the two stone feet.
  block(-0.5, 0.5, TOP, TOP + 0.07, D + 0.1, 77);
  return {
    object: group,
    setColor(hex) { if (hex !== cur) { cur = hex; stone.set(hex); recs.forEach(r => paint(...r, true)); } },
    dispose() { geos.forEach(g => g.dispose()); mat.dispose(); },
  };
}
