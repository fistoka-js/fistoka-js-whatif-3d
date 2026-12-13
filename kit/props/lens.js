// Prop: lens. A polished glass lens in a holder, or a magnifying glass, and parallel light rays that it bends to a focus (or spreads).
// Exports: meta, build(params, ctx), SHAPE, radius(kind, bulge). instance.rays() -> the legs of every ray, for the tests.
// Every ray is followed by Snell's law at both round faces, see lib/optics.js. Glass: Schott N-BK7, index 1.5168 (yellow light, 587.56 nm), refractiveindex.info.
// The rays far from the middle meet a little before the others: spherical aberration, real for round faces (Wikipedia "Lens", "Spherical aberration").
// A concave lens spreads the rays as if they came from a point in front of it, the virtual focus; the dashed lines run back to it (Wikipedia "Lens").
// By eye: sizes, the curvatures, the range of bulge, holder, frame and handle, how fast the light runs.

import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';
import { glass, ND, trace, Light, lensGlass, sameDepth } from './lib/optics.js';

export const meta = {
  name: 'lens',
  summary: 'A glass lens (convex, concave or magnifying glass) bending parallel light rays to a focus or apart.',
  notes: 'Light comes from the left; the small blur at the focus is real. Background is not bent by the glass.',
  tags: ['science', 'light', 'glass', 'optics'],
  floats: false,
  params: {
    color: { type: 'color', default: '#e6f7f3', doc: 'tint of the glass' },
    kind: { type: 'enum', values: ['convex', 'concave', 'magnifying_glass'], default: 'convex', doc: 'concave spreads the light; dashes lead to its virtual focus' },
    rays: { type: 'bool', default: true, doc: 'false: lens faces the viewer, progress does nothing' },
  },
  animatable: {
    progress: { min: 0, max: 1, default: 1, doc: 'how far the light has come' },
    bulge: { min: 0, max: 1, default: 0.5, doc: 'rounder = focus nearer, as in the eye' },
  },
};

// h radius of the lens, edge see lensGlass, y height of its middle, flat / round = radius of the faces at bulge 0 / 1, end = where the rays end
export const SHAPE = {
  convex: { h: 0.5, edge: 0.05, y: 1.0, flat: 1.25, round: 0.75, end: 1.5 },
  concave: { h: 0.5, edge: 0.05, y: 1.15, flat: 1.3, round: 0.85, end: 0.95, dish: true },
  magnifying_glass: { h: 0.5, edge: 0.05, y: 1.42, flat: 1.3, round: 0.85, end: 1.6 },
};
const START = -0.95, HEIGHTS = [0, 0.12, -0.12, 0.24, -0.24, 0.36, -0.36];
export const radius = (kind, bulge) => { const S = SHAPE[kind]; return 1 / (1 / S.flat + (1 / S.round - 1 / S.flat) * bulge); };

function holder(keep, ctx, S, kind) {
  const g = new THREE.Group(), metal = keep(ctx.mat.solid(kind === 'magnifying_glass' ? 0xc9ced4 : 0x30363d, { rough: 0.3, metal: 0.55, rim: 0.2, main: false })), put = (geo, mat, y = 0) => { const m = new THREE.Mesh(keep(geo), mat); m.position.y = y; m.name = 'holder'; g.add(m); return m; };
  const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 40);
  if (kind === 'magnifying_glass') {
    const t = put(new THREE.TorusGeometry(S.h + 0.018, 0.04, 14, 80), metal, S.y); t.rotation.y = Math.PI / 2; t.scale.z = 1.5;
    const top = S.y - S.h - 0.04, wood = keep(ctx.mat.solid(0x3a1f14, { rough: 0.35, rim: 0.3, main: false }));
    put(lathe([[0, top + 0.02], [0.03, top + 0.02], [0.03, top - 0.07], [0.052, top - 0.085], [0.055, top - 0.2], [0.048, top - 0.21]]), metal);
    put(lathe([[0.045, top - 0.205], [0.052, top - 0.23], [0.068, top - 0.38], [0.07, top - 0.5], [0.06, top - 0.68], [0.063, 0.07], [0.055, 0.02], [0.03, 0.003], [0, 0]].reverse()), wood);
    return g;
  }
  // a flat band round the lens, a post and a heavy round foot
  const w = 0.035, r = S.h + 0.004, R = S.h + 0.04, c = 0.006;
  const ring = put(lathe([[r, -w], [R - c, -w], [R, -w + c], [R, w - c], [R - c, w], [r, w], [r, -w]]), metal, S.y); ring.rotation.z = Math.PI / 2;
  const top = S.y - S.h - 0.03;
  put(lathe([[0, 0], [0.33, 0], [0.34, 0.012], [0.34, 0.04], [0.325, 0.055], [0.07, 0.06], [0.055, 0.075], [0.05, 0.1], [0.032, 0.11], [0.032, top - 0.06], [0.045, top - 0.055], [0.045, top], [0, top + 0.01]]), metal);
  return g;
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, S = SHAPE[params.kind], n = glass.BK7;
  const object = new THREE.Group(), body = new THREE.Group(), C = new THREE.Vector3(0, S.y, 0); object.add(body);
  body.rotation.y = params.rays ? -0.42 : -1.15;   // seen a little from the side; without rays the face is turned to the viewer
  const tint = { color: { value: new THREE.Color(ctx.color(params.color)) }, glow: { value: 0 } }, box = {}, lens = lensGlass({ ...S, n, tint, middle: () => { if (params.rays) box.light = new Light(48, 0.025); } }), { light } = box;
  made.push(...lens.parts); if (light) made.push(...light.parts);
  const seen = [lens.far, ...(light ? light.meshes : []), lens.near]; sameDepth(seen, C); body.add(holder(keep, ctx, S, params.kind), ...seen);
  let bulge = -1, longest = 1, legs = [];
  const bend = b => {
    if (b === bulge) return; bulge = b; lens.shape(radius(params.kind, b)); if (!light) return;
    const faces = lens.body([0, 0], [1, 0]), W = [1, 0.93, 0.8]; light.start(); longest = 0;
    legs = HEIGHTS.map(y => trace([faces], [START, y], [1, 0], ND, (p, d) => ({ t: (S.end - p[0]) / d[0] })));
    for (const ray of legs) {
      for (const l of ray) light.leg(l, W); const last = ray[ray.length - 1]; longest = Math.max(longest, last.s1);
      if (S.dish && Math.abs(last.a[1]) > 0.2) {   // dashed, from where the ray leaves the glass back to the axis; only the outer rays, the inner ones would cover each other
        const t = last.a[1] / last.d[1], q = [last.a[0] - t * last.d[0], 0]; light.leg({ a: last.a, b: q, d: [-last.d[0], -last.d[1]], from: null, next: null, s0: last.s0, s1: last.s0 + t, k: 0.8 }, W);
        light.dash(); longest = Math.max(longest, last.s0 + t);
      }
    }
    light.finish();
  };
  const pose = (t, p, b) => { bend(Math.min(1, Math.max(0, b))); if (light) { light.uniforms.uFront.value = p * (longest + 0.08); light.uniforms.uT.value = t; light.meshes.forEach(m => { m.visible = p > 0.001; }); } };
  const D = meta.animatable, bounds = tightBounds(object, b => pose(0, 1, b), [1, 0.5, 0]); pose(0, 1, D.bulge.default);
  return {
    object, bounds, rays: () => legs,
    setColor(h) { tint.color.value.setHex(h); },
    setGlow(g) { tint.glow.value = g; if (light) light.uniforms.uGain.value = 1 + 0.4 * g; },
    update(t, state) { pose(t, state?.params?.progress ?? D.progress.default, state?.params?.bulge ?? D.bulge.default); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
