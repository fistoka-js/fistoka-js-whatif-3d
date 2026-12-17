// Prop: river_mouth. One square piece of coast: green land at the back with a river winding toward the front, a sandy beach
// across the middle, and the sea in front with small waves rolling in to the shore. The river flows into the sea.
// Exports: meta, build(params, ctx). Everything moves as a pure function of t. "specks" turns on pale mineral specks that ride
// down the river and fan out into the sea as a milky plume.

import * as THREE from 'three';
import { gridSlab } from './lib/gridSlab.js';
import { hash, smoothstep, fbm } from './lib/noise.js';

export const meta = {
  name: 'river_mouth',
  summary: 'A river crossing green land into the sea: beach at the mouth, small waves, water always flowing. Optional mineral specks.',
  notes: 'A whole coast scene that is the ground of the shot: land and river at the back, beach across the middle, sea at the front (the river flows toward +z, the viewer, into the sea). Its size box is the river mouth; the land runs on behind and to the sides and the sea to the front, so it spans the frame side to side: size 3, at [0, 0, 0], camera angle high, "framing": "wide". The sea surface is 0.15 x size above the ground and the land 0.21 x size: put a boat or a cloud at least that high, never a standing prop beside it (it would sink into the land or sea). Animate "specks" 0 -> 1 on the word when minerals wash down the river into the sea.',
  tags: ['nature', 'water', 'earth'],
  floats: false,
  params: {
    flow: { type: 'number', min: 0, max: 3, default: 1, doc: 'river speed (and how fast the specks travel); 0 = still water' },
  },
  animatable: {
    specks: { min: 0, max: 1, default: 0, doc: 'pale mineral specks carried down the river into the sea, where they spread as a milky plume (0 = none, 1 = many)' },
  },
};

const N = 128, FLOOR = -0.15, SEA = 0, SEGS = 240, ACROSS = 8, SPECKS = 150;
// River centre line: small bends near the box, calmer and nearly straight far back (where the land grid is coarser), dead
// straight past z -8.4 (where the land rows and river segments are several units apart).
const cx = z => 0.12 * Math.sin(z * 5.5 + 0.4) * (0.25 * smoothstep(-8.4, -6.5, z) + 0.75 * smoothstep(-3, -1.8, z)) + 0.04 * Math.sin(z * 12 + 2) * smoothstep(-1.2, -0.6, z);
const shore = x => 0.03 + 0.025 * Math.sin(x * 5 + 1);                         // where the beach meets the sea
const MZ = shore(cx(0.03));                                                      // z of the river mouth
const W = z => 0.06 + 0.05 * smoothstep(-0.25, MZ, z);                           // river half-width: it widens at the mouth
const END = MZ + 0.07;                                                           // the river surface ends just under the sea
const level = z => 0.034 - 0.044 * smoothstep(-0.18, END, z);                    // river surface height: it runs down to the sea
// Far back the land sinks gently to the ground it stands on, so seen from the front its far edge is no step.
const sink = (z, y) => FLOOR + 0.004 + (y - FLOOR - 0.004) * smoothstep(-30, -14, z);
const waves = (x, z, t) => 0.006 * Math.sin(26 * z + 2.4 * t + 0.6 * Math.sin(x * 4)) + 0.003 * Math.sin(41 * z - 7 * x + 3.6 * t);

export function build(params, ctx) {
  const flowK = params.flow;
  const group = new THREE.Group(), geos = [], mats = [];
  const mkMat = rough => { const m = ctx.mat.solid(0xffffff, { rough, rim: 0.15, main: false }); m.vertexColors = true; m.side = THREE.DoubleSide; mats.push(m); return m; };

  // Land: gentle grassy ground, sloping down to a beach and on under the sea; the river channel is cut into it.
  // The land runs on past the size box to the sides and back (and the sea to the sides and front), so the coast fills
  // the frame side to side instead of showing a slab's edge; half the grid rows and columns stay inside the box for detail.
  const land = gridSlab(N, FLOOR);
  warp(land.geo, pw([[-0.5, -3.99], [-0.3, -0.6], [0.3, 0.6], [0.5, 3.99]]), pw([[-0.5, -40], [-0.47, -8.5], [-0.35, -2.5], [0.5, 0.5]]));   // far back runs on to -40 so the land's far edge is beyond the frame
  const ground = (x, z) => {
    const top = 0.062 + 0.018 * (fbm(7, x * 4 + 3, 0, z * 4 + 3, 3) - 0.5) * smoothstep(-5, -2.5, z);   // bumps fade far back (gone before the rows get units apart), so the far land is smooth, not streaky or jagged
    let y = THREE.MathUtils.lerp(top, -0.06, smoothstep(-0.13, 0.07, z - shore(x)));
    const d = Math.abs(x - cx(z)) / W(z);
    if (z < END + 0.02) y = Math.min(y, THREE.MathUtils.lerp(level(z) - 0.03, y, smoothstep(0.75, 1.7, d)));
    return sink(z, y);
  };
  land.update(ground);
  const grass = new THREE.Color(0x5ea446), grass2 = new THREE.Color(0x7dbb52), sand = new THREE.Color(0xe3cf98), wet = new THREE.Color(0xb59f6e), bed = new THREE.Color(0x6b5a45), farGrass = new THREE.Color(0x2e6e26);
  land.paint((x, z, y) => {
    const k = 0.5 + (hash(Math.round(x * 64) * 7 + Math.round(z * 64) * 131) - 0.5) * smoothstep(-4, -2.5, z), d = Math.abs(x - cx(z)) / W(z);   // speckle fades where the rows get long (it would smear into streaks)
    const c = grass.clone().lerp(grass2, 0.5 + (fbm(3, x * 6, 0, z * 6, 2) - 0.5) * smoothstep(-4, -2.5, z)).multiplyScalar(0.9 + 0.18 * k);   // the grass mottling fades with the speckle
    c.lerp(sand, smoothstep(-0.09, -0.04, z - shore(x)) * (0.92 + 0.08 * k));       // beach
    c.lerp(wet, smoothstep(-0.05, -0.025, z - shore(x)));                          // wet sand at the waterline (about 0.03 behind shore(x))
    if (z < END + 0.02) c.lerp(sand, smoothstep(1.9, 1.15, d) * 0.85).lerp(bed, smoothstep(1.05, 0.8, d));   // sandy river banks
    return c.lerp(farGrass, smoothstep(-2.5, -6.5, z));   // far back: darker, like the grass ground it fades into
  }, new THREE.Color(0x5a4630));
  const landMesh = new THREE.Mesh(land.geo, mkMat(0.9)); geos.push(land.geo);

  // Sea: a slab from just behind the shoreline to past the front, its wall fading from the surface colour into deep blue.
  const Z0 = -0.03, sea = gridSlab(64, FLOOR);
  warp(sea.geo, pw([[-0.5, -4], [-0.3, -0.6], [0.3, 0.6], [0.5, 4]]), pw([[-0.5, Z0], [0.2, 0.5], [0.4, 2.2], [0.5, 12]]));   // far front: past the camera
  const seaMesh = new THREE.Mesh(sea.geo, mkMat(0.2)); geos.push(sea.geo);
  const shallow = new THREE.Color(0x4fc7d4), deep = new THREE.Color(0x1f72c4), foam = new THREE.Color(0xf4fbff), milk = new THREE.Color(0xd9e6dc), dark = new THREE.Color(0x0b2a55), c = new THREE.Color();
  // The milky plume where the river water spreads into the sea (shown with the specks).
  const plume = (x, z) => { const q = Math.max(0, z - MZ); return Math.exp(-((x - cx(MZ)) ** 2) / (0.004 + 0.09 * q)) * Math.exp(-q * 3.5) * smoothstep(MZ - 0.02, MZ + 0.03, z); };
  let mineral = 0;
  function seaAt(t) {
    sea.update((x, z) => SEA + waves(x, z, t) * (1 - smoothstep(1.4, 2.2, z)));   // flat on the far-front rows, which are too coarse for waves
    sea.paint((x, z, y) => {
      const d = z - shore(x);
      c.copy(shallow).lerp(deep, smoothstep(0.02, 0.3, d)).multiplyScalar(0.9 + 10 * (y - SEA));   // crests a little brighter
      c.lerp(milk, 0.75 * mineral * plume(x, z));
      return c.lerp(foam, 0.85 * smoothstep(0.045, 0.0, d) * (0.6 + 0.4 * Math.sin(26 * z + 2.4 * t)));   // foam where the waves meet the sand
    }, dark);
  }

  // River: a ribbon along the channel; its darker and paler streaks and foam flecks slide toward the sea.
  // Most segments near the size box, a few for the far reach; it runs on to z -15 (past the top of the frame, before the land
  // sinks) and its colour melts into the far grass on the way, so its end never shows as a cut.
  const alongRiver = pw([[-0.5, -15], [-0.47, -7.95], [-0.35, -2.5], [0.5, END]]);
  const pos = new Float32Array((SEGS + 1) * (ACROSS + 1) * 3), col = new Float32Array(pos.length), idx = [];
  for (let s = 0; s <= SEGS; s++) for (let u = 0; u <= ACROSS; u++) {
    const z = alongRiver(s / SEGS - 0.5), k = (s * (ACROSS + 1) + u) * 3;
    pos[k] = cx(z) + (u / ACROSS * 2 - 1) * W(z) * 1.2; pos[k + 1] = sink(z, level(z)); pos[k + 2] = z;
  }
  for (let s = 0; s < SEGS; s++) for (let u = 0; u < ACROSS; u++) { const a = s * (ACROSS + 1) + u, b = a + ACROSS + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('color', new THREE.BufferAttribute(col, 3)); rg.setIndex(idx);
  rg.computeVertexNormals(); geos.push(rg);
  const river = new THREE.Mesh(rg, mkMat(0.1));
  const rc = new THREE.Color(0x3aa0e6), fleck = new THREE.Color(0xf4fbff);
  function riverAt(t) {
    for (let s = 0; s <= SEGS; s++) for (let u = 0; u <= ACROSS; u++) {
      const z = pos[(s * (ACROSS + 1)) * 3 + 2], e = Math.abs(u / ACROSS * 2 - 1), w = z - 0.16 * flowK * t, k = (s * (ACROSS + 1) + u) * 3;
      const v = smoothstep(0.35, 0.75, fbm(11, w * 9, u * 0.9, 0, 2)), f = smoothstep(0.64, 0.76, fbm(23, w * 22, u * 1.6, 0, 2));
      c.copy(rc).multiplyScalar((0.62 + 0.38 * v) * (1 - 0.2 * e)).lerp(milk, 0.35 * mineral).lerp(fleck, 0.85 * f).lerp(farGrass, smoothstep(-9, -14.5, z)).toArray(col, k);
    }
    rg.attributes.color.needsUpdate = true;
  }

  // Specks: small pale grains; each rides down the river, then fans out into the sea and fades.
  const sGeo = new THREE.IcosahedronGeometry(1, 0);
  const sMat = ctx.mat.solid(0xf3ecd4, { rough: 0.6, emissive: 0.35, rim: 0.3, main: false }); mats.push(sMat);
  const specks = new THREE.InstancedMesh(sGeo, sMat, SPECKS); specks.frustumCulled = false; geos.push(sGeo);
  const sp = [], rng = ctx.rng;
  for (let i = 0; i < SPECKS; i++) sp.push({ ph: rng(), v: 0.8 + 0.4 * rng(), off: rng() * 2 - 1, fan: rng() * 2 - 1, r: 0.007 + 0.005 * rng(), order: rng() });
  const m4 = new THREE.Matrix4(), qI = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), IN = 0.6;   // IN = share of the trip spent in the river
  function specksAt(t, amount) {
    sp.forEach((h, i) => {
      const s = (((h.ph + t * 0.17 * flowK * h.v) % 1) + 1) % 1;
      let x, z, y, size = h.r * Math.min(1, s / 0.04);
      if (s < IN) { z = -0.49 + s / IN * (END - 0.02 + 0.49); x = cx(z) + h.off * W(z) * 0.8; y = level(z); }
      else { const q = (s - IN) / (1 - IN); z = END - 0.02 + q * 0.36; x = cx(MZ) + h.off * W(MZ) * 0.8 + h.fan * q * 0.3; y = SEA + waves(x, z, t); size *= 1 - smoothstep(0.6, 1, q); }
      p.set(x, y + 0.004, z);
      m4.compose(p, qI, sc.setScalar(h.order < amount ? size : 0)); specks.setMatrixAt(i, m4);
    });
    specks.instanceMatrix.needsUpdate = true;
  }

  function update(t, state) {
    const amount = state && state.params ? state.params.specks : 0;
    mineral = amount; seaAt(t); riverAt(t); specksAt(t, amount);
  }
  update(0, { params: { specks: 0 } });
  group.add(landMesh, seaMesh, river, specks);
  return {
    object: group,
    bounds: new THREE.Box3(new THREE.Vector3(-0.5, FLOOR, -0.5), new THREE.Vector3(0.5, 0.08, 0.5)),   // the square that is sized and framed; the land and sea run on past it
    update,
    dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); },
  };
}

// Piecewise-straight map through [u, value] points (u from -0.5 to 0.5).
function pw(pts) {
  return u => { for (let i = 1; i < pts.length; i++) if (u <= pts[i][0] || i === pts.length - 1) { const [a, x0] = pts[i - 1], [b, x1] = pts[i]; return x0 + (x1 - x0) * (u - a) / (b - a); } };
}
// Moves every point of a gridSlab (top grid and wall) from the unit square to fx(x), fz(z), before its heights are set.
function warp(geo, fx, fz) {
  const a = geo.attributes.position.array;
  for (let i = 0; i < a.length; i += 3) { a[i] = fx(a[i]); a[i + 2] = fz(a[i + 2]); }
}
