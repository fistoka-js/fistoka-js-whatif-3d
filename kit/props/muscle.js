// Prop: muscle. A spindle-shaped muscle lying left to right: nineteen bundles of fibres (fascicles), each finely
// striped across (the striations) and lined along its length (the fibres), packed together and gently twisted, with a
// pearly tendon at each end and a small artery and vein running over the belly. "flex" contracts it: the belly gets
// shorter and thicker while the tendon ends stay put.
// Exports: meta, build(params, ctx). Contraction plus a faint resting tone, a pure function of t.

import * as THREE from 'three';
import { sweep, tube, merge } from './lib/sweep.js';

export const meta = {
  name: 'muscle',
  summary: 'A muscle: striped fibre bundles with a tendon at each end and blood vessels. Animate "flex" to contract it.',
  notes: 'Lies left to right, tendons at the ends. flex 1 = belly about 20% shorter, 12% thicker.',
  tags: ['body', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#b8303d', doc: 'muscle colour' },
  },
  animatable: {
    flex: { min: 0, max: 1, default: 0, doc: 'contraction: 0 relaxed, 1 fully contracted' },
  },
};

const HALF = 0.31, BR = 0.115;
const spindle = u => 0.3 + 0.7 * Math.pow(Math.sin(Math.PI * u), 0.8);

// Stripes for the fibre bundles: bands across (striations) and a dark line along each fibre edge.
function stripeTexture() {
  const W = 16, Hh = 8, data = new Uint8Array(W * Hh * 4);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const band = 0.8 + 0.2 * Math.cos((2 * Math.PI * x) / W), line = y === 0 ? 0.72 : y === 1 || y === Hh - 1 ? 0.9 : 1;
    const v = Math.round(255 * band * line), i = 4 * (y * W + x);
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, W, Hh, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.repeat.set(34, 3); tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
  return tex;
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; };
  const group = new THREE.Group(), belly = new THREE.Group(); group.add(belly);
  const tex = keep(stripeTexture());
  const fibre = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.5, rim: 0.18, map: tex }));
  const tendonMat = keep(ctx.mat.solid(0xeeeadf, { rough: 0.3, rim: 0.35, main: false }));
  const red = keep(ctx.mat.solid(0xb3202e, { rough: 0.4, main: false })), blue = keep(ctx.mat.solid(0x4258c0, { rough: 0.4, main: false }));

  // Fascicles in a hexagonal pack (1 + 6 + 12), each following a gentle twist along the muscle.
  const spots = [[0, 0]];
  for (let k = 0; k < 6; k++) spots.push([Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)].map(c => c * 0.054));
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6, r = k % 2 ? 0.094 : 0.108;
    spots.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  // Bundle i at belly position u (0..1 along x): its radius, and its centre [y, z].
  // just touching, so a groove shows between bundles; the last 5% rounds off to a point so no end is left open
  const bundleR = (i, u) => { const t = Math.min(1, u / 0.05, (1 - u) / 0.05); return 0.0285 * spindle(u) * (i ? 1 : 1.05) * Math.sqrt(1 - (1 - t) ** 2); };
  const bundleAt = (i, u) => {
    const [y0, z0] = spots[i], a = Math.atan2(z0, y0) + 0.35 * (u - 0.5), r = Math.hypot(y0, z0) * spindle(u);
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const bundles = spots.map((_, i) => {
    const s = sweep(THREE, 30, 9, u => bundleR(i, u));
    s.set(u => [-HALF + 2 * HALF * u, ...bundleAt(i, u)]);
    return s.geo;
  });
  belly.add(new THREE.Mesh(keep(merge(THREE, bundles)), fibre));

  // The centre of a tube of radius r lying on the bundles at belly position u, in direction a from the axis:
  // pushed out along a until its nearest bundle is exactly r away.
  const onTop = (a, u, r) => {
    const c = Math.cos(a), s = Math.sin(a);
    let d = BR * spindle(u);
    for (let it = 0; it < 12; it++) d += r - Math.min(...spots.map((_, i) => { const [y, z] = bundleAt(i, u); return Math.hypot(c * d - y, s * d - z) - bundleR(i, u); }));
    return [-HALF + 2 * HALF * u, c * d, s * d];
  };

  // A small artery and vein winding over the front of the belly, with a few side branches. v runs along the vessel,
  // which spans the middle 80% of the belly (belly position 0.1 + 0.8 v).
  const vessel = (mat, phase, r) => {
    const parts = [], ang = v => 1.2 + phase + 0.5 * Math.sin(v * 7 + phase), main = v => onTop(ang(v), 0.1 + 0.8 * v, r);
    const s = sweep(THREE, 40, 5, () => r); s.set(u => main(0.05 + 0.9 * u)); parts.push(s.geo);
    for (let k = 0; k < 4; k++) {
      const v = 0.2 + k * 0.2, side = k % 2 ? 1 : -1, rb = w => r * (0.8 - 0.4 * w);   // tapering, turning 0.6 rad off the vessel
      const b = sweep(THREE, 6, 4, rb); b.set(w => onTop(ang(v) + side * 0.6 * w, 0.1 + 0.8 * (v + 0.05 * w), rb(w))); parts.push(b.geo);
    }
    belly.add(new THREE.Mesh(keep(merge(THREE, parts)), mat));
  };
  vessel(red, 0, 0.0055); vessel(blue, 0.35, 0.0065);

  // Tendons: flattened, tapering, from inside the belly end out to the fixed attachment at x = +-0.5.
  const tendons = [-1, 1].map(side => {
    const g = tube(THREE, [[0, 0, 0], [0.5, 0, 0], [1, 0, 0]], 0.05, 0.028, 12, 14);
    g.scale(1, 1, 0.6);
    const m = new THREE.Mesh(keep(g), tendonMat); group.add(m);
    if (side < 0) m.rotation.y = Math.PI;              // mirror by turning, not by a negative scale (keeps the faces outward)
    return { m, side };
  });

  function pose(f) {
    const L = 1 - 0.2 * f, T = 1 / Math.sqrt(L);
    belly.scale.set(L, T, T);
    for (const { m, side } of tendons) {
      const x0 = side * (HALF - 0.04) * L;
      m.position.x = x0; m.scale.x = 0.5 - Math.abs(x0);
    }
  }
  pose(1); group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  pose(0);
  return {
    object: group,
    bounds,
    update(t, state) {
      const flex = state.params.flex ?? 0;
      pose(Math.min(1, flex + 0.03 * (1 - flex) * (0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 2.6))));    // faint resting tone
    },
    dispose() { for (const x of made) x.dispose(); },
  };
}
