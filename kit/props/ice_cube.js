// Prop: ice_cube. One clear, pale-blue ice cube with softly rounded edges and slightly uneven faces. Its edges and corners
// look frosty white (as real ice catches the light there) and a sheet of tiny trapped air bubbles hangs in the middle,
// with a few bubble trails running up through it. Animate "melt" 0..1: it shrinks and sinks while a puddle spreads under it.
// Exports: meta, build(params, ctx). The cube is drawn twice (inside faces, then outside faces) so it reads as solid glassy ice.

import * as THREE from 'three';
import { fbm } from './lib/noise.js';

export const meta = {
  name: 'ice_cube',
  summary: 'A clear ice cube: rounded edges, frosty corners, tiny trapped air bubbles inside. Animate "melt" 0..1 to shrink it into a puddle.',
  notes: 'One cube of ice (for many, use hailstone or iceberg). "melt" 0 = whole cube, 1 = a small lump in a puddle of water.',
  tags: ['object', 'ice', 'water'],
  floats: false,
  params: {
    color: { type: 'color', default: '#bfe6ff', doc: 'colour of the ice (pale blue by default)' },
    puddle: { type: 'color', default: '#8fd0ff', doc: 'colour of the melt water' },
  },
  animatable: { melt: { min: 0, max: 1, default: 0, doc: '0 = whole cube, 1 = nearly melted into a puddle' } },
};

const SIZE = 0.6, R = 0.1, B = 110;   // cube size, edge rounding (of a unit cube), how many air bubbles

// A unit cube with rounded edges: a subdivided box whose points are pushed onto a rounded shape; the faces get a faint
// unevenness (so the light ripples across them like real ice). frost = how close each point is to an edge (0 face, 1 edge).
function roundedCube(seg, seed) {
  const g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg), p = g.attributes.position, nor = g.attributes.normal, h = 0.5 - R, v = new THREE.Vector3();
  const frost = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)].sort((x, y) => y - x);
    frost[i] = Math.min(1, Math.max(0, (a[1] - 0.3) / 0.2));                    // the second-largest coordinate is big only on edges
    const inner = new THREE.Vector3(Math.max(-h, Math.min(h, v.x)), Math.max(-h, Math.min(h, v.y)), Math.max(-h, Math.min(h, v.z)));
    const dir = v.clone().sub(inner).normalize();
    const bump = 1 + 0.06 * (fbm(seed, v.x * 3 + 5, v.y * 3 + 5, v.z * 3 + 5, 2) - 0.5);
    p.setXYZ(i, inner.x + dir.x * R * bump, inner.y + dir.y * R * bump, inner.z + dir.z * R * bump);
    nor.setXYZ(i, dir.x, dir.y, dir.z);
  }
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 4), 4));   // RGBA: the alpha makes faces clear and edges frosty
  return { g, frost };
}

export function build(params, ctx) {
  let cur = ctx.color(params.color);
  const { g: cg, frost } = roundedCube(10, Math.floor(ctx.rng() * 1000));
  const ice = new THREE.Color(), white = new THREE.Color(0xffffff), c = new THREE.Color();
  const paint = hex => {
    ice.set(hex);
    const col = cg.attributes.color;
    for (let i = 0; i < col.count; i++) { c.copy(ice).lerp(white, 0.8 * frost[i]); col.setXYZW(i, c.r, c.g, c.b, 0.2 + 0.7 * frost[i]); }
    col.needsUpdate = true;
  };
  paint(cur);
  // The colour is in the vertex colours (setColor repaints them), so the outside material is white; the inside is a deeper blue.
  const inside = ctx.mat.solid(0x7ab2e0, { rough: 0.1, rim: 0.2, transparent: true, opacity: 0.8, main: false });
  inside.vertexColors = true; inside.side = THREE.BackSide;
  const outside = ctx.mat.solid(0xffffff, { rough: 0.04, rim: 1.0, transparent: true, opacity: 1, main: false });
  outside.vertexColors = true; outside.depthWrite = false;
  let glow = 0;   // the cube glows in its own colour (materials are white / vertex-coloured, so the emissive colour is set here)
  const lit = () => { for (const m of [inside, outside]) { m.emissive.setHex(cur); m.emissiveIntensity = glow * 0.7; } };
  const bubMat = ctx.mat.solid(0xffffff, { rough: 0.2, rim: 0.6, transparent: true, opacity: 0.75, main: false });
  const poolMat = ctx.mat.solid(ctx.color(params.puddle), { rough: 0.05, rim: 0.6, transparent: true, opacity: 0.7, main: false });
  const bg = new THREE.IcosahedronGeometry(1, 0), pg = new THREE.CylinderGeometry(1, 1, 0.012, 40);
  const back = new THREE.Mesh(cg, inside), cube = new THREE.Mesh(cg, outside), pool = new THREE.Mesh(pg, poolMat);
  back.renderOrder = 1; cube.renderOrder = 3;
  // Air bubbles (in unit-cube space): most in a thin cloudy sheet through the middle, where the water froze last; a few in
  // short trails running up and down.
  const bubbles = new THREE.InstancedMesh(bg, bubMat, B); bubbles.renderOrder = 2;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pp = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < B; i++) {
    const trail = i >= B - 12, r = ctx.rng;
    if (trail) { const k = Math.floor((i - (B - 12)) / 4); pp.set(-0.18 + 0.18 * k + (r() - 0.5) * 0.03, -0.3 + ((i - (B - 12)) % 4) * 0.16 + r() * 0.05, (r() - 0.5) * 0.25); }
    else pp.set((r() + r() - 1) * 0.3, (r() + r() - 1) * 0.3, (r() - 0.5) * 0.08 + 0.03 * Math.sin(r() * 6));   // thickest in the middle
    const s = trail ? 0.008 + 0.01 * r() : 0.005 + 0.016 * r() * r();
    sc.setScalar(s); m4.compose(pp, q, sc); bubbles.setMatrixAt(i, m4);
  }
  bubbles.computeBoundingSphere();
  cube.add(back, bubbles); cube.rotation.y = 0.55;
  const group = new THREE.Group(); group.add(pool, cube);
  function set(melt) {
    const k = 1 - 0.7 * melt, h = SIZE * (1 - 0.8 * melt);
    cube.scale.set(SIZE * k, h, SIZE * k); cube.position.y = h / 2 + 0.006;
    pool.scale.set(0.001 + 0.5 * Math.sqrt(melt), 1, 0.001 + 0.5 * Math.sqrt(melt)); pool.position.y = 0.006; pool.visible = melt > 0.01;
  }
  set(0);
  return {
    object: group,
    update(t, state) { set(state.params.melt); },
    setColor(hex) { if (hex !== cur) { cur = hex; paint(hex); if (glow) lit(); } },
    setGlow(v) { if (v !== glow) { glow = v; lit(); } },
    bounds: new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, SIZE + 0.006, 0.5)),
    dispose() { [cg, bg, pg].forEach(g => g.dispose()); [inside, outside, bubMat, poolMat].forEach(m => m.dispose()); },
  };
}
