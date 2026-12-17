// Prop: sea_cutaway. A slice cut through the open sea: a see-through front cut face shows tiny white specks of dissolved salt
// in the water; the wavy surface and the sandy seabed (base y = 0) run on behind the cut toward the horizon and fan out to
// about 2.4 a side (growing further back), wider than any frame, so the sea and its cut face fill the whole scene side to side
// with no side wall or trapezoid in view (a prop beside it is hidden: put props in front of the cut face, never beside it).
// The framing box (bounds) is only the W-wide cut-face block in the middle (the specks spread SPREAD wide, past its sides); the stretched sea and seabed are noBounds
// so the camera frames that block.
// Exports: meta, build(params, ctx). "salt" 0..1 = how many specks; "evaporate" 0..1 lowers the water while every speck stays,
// so the same salt crowds into less water. Waves and specks are a pure function of t and the params, so scrubbing is safe.
// Draw order: the surface, the seabed, a dark water backdrop behind the specks and the specks are solid (drawn first); the
// front cut face is see-through without depth writes (drawn last), so the specks show through it.

import * as THREE from 'three';
import { gridSlab } from './lib/gridSlab.js';
import { hash } from './lib/noise.js';

export const meta = {
  name: 'sea_cutaway',
  summary: 'Slice through the open sea filling the whole frame; props go in front of it, not beside. White salt specks. "salt", "evaporate".',
  notes: 'The hero for "salt stays behind / the sea gets saltier": a slice cut through the open sea. The see-through front cut face shows the salt specks; the deep sea runs on behind to the horizon and far past both sides of the frame, so the sea and its cut face FILL THE WHOLE FRAME side to side (no side wall in view). The deep sea stands about 0.95 x size tall and hides anything beside or behind it: put other props in front of the cut face (on the ground nearer the camera) or in their own shot, never beside or behind it. Env sky with ground grass or desert, or studio; "at" y 0; camera angle "high", framing "close" or "medium", move still, drift or push_in; never another angle or move (the camera would sit at the water line or show the cut edges). Never on beach, ocean, underwater, space or sky with ground none. Animate "salt" up for saltier; "evaporate" up for water leaving (the level drops, the specks stay and crowd together).',
  tags: ['nature', 'water', 'chemistry'],
  floats: false,
  params: {
    color: { type: 'color', default: '#2b8fd6', doc: 'colour of the sea (the depth below gets darker)' },
  },
  animatable: {
    salt: { min: 0, max: 1, default: 0.5, doc: 'dissolved salt: 0 = none, 1 = many specks (a very salty sea)' },
    evaporate: { min: 0, max: 1, default: 0, doc: 'water evaporated: 1 = the level is a quarter lower; the salt specks all stay in the water' },
  },
};

// Sizes (prop units). The slab is 1 x 1 in gridSlab's own units, then squeezed to W wide and D deep (tall portrait slice).
export const W = 0.75, D = 0.45, SAND = 0.15, LEVEL = 0.97, DROP = 0.22, SPECKS = 700;   // 12 triangles a speck: 700 leaves room in the 15,000 budget for a fine sea grid
// The open sea behind the cut: BACK units deep, half-width HW0 at the cut face growing by FAN per unit back, grid rows squeezed
// toward the front by the power P so the near waves have the most cells.
// The deep water is HW0 wide a side (+ FAN per unit back), wider than any frame, so the side walls are never in view. Its grid
// columns are squeezed toward the middle by the power PX (the visible part), so the cells there stay fine.
export const BACK = 14, HW0 = 2.4, FAN = 0.35, AMP = 0.035, N = 48;   // N: grid cells a side
export const SPREAD = 3.0;   // the specks fill this width of the cut face (the framing box stays the W block), the whole visible face, so salt is everywhere in it
const P = 2.5, PX = 1.6, SPECK = 0.011;   // row squeeze, column squeeze, speck edge (by eye: visible on a phone at framing close)
// gridSlab's square (x, z in -0.5..0.5, z +0.5 = front) to the fan of sea: every vertex, walls included (they copied x, z once).
function stretch(geo, front, widen) {
  const a = geo.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const back = BACK * Math.pow(0.5 - a.getZ(i), P), u = 2 * a.getX(i);
    a.setXYZ(i, Math.sign(u) * Math.pow(Math.abs(u), PX) * (HW0 + FAN * back) * widen, a.getY(i), front - back);
  }
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; };
  const object = new THREE.Group(), body = ctx.mat.noBounds(new THREE.Group()); object.add(body);
  // Seabed: a sand slab with gentle ripples; its front side is the cut sand. 1.004 keeps its walls just outside the water's.
  const sand = gridSlab(24, 0); keep(sand.geo); stretch(sand.geo, D * 0.502, 1.004);
  sand.update((x, z) => SAND + 0.012 * Math.sin(12 * x + 4.4 * z) + 0.008 * Math.sin(38 * z - 6.7 * x));
  const s0 = new THREE.Color(0xc9ab74), s1 = new THREE.Color(0xe6cf97);
  // The seabed under the water fades from sand (the cut edge) to deep sea blue within 0.2 behind it, so through the cut
  // face it reads as deep water, not as a pale layer. Painted again by tint (it follows the sea colour).
  const sandEdge = new THREE.Color(0x8a6a3c), paintSand = () => sand.paint((x, z, y) => s0.clone().lerp(s1, (y - SAND + 0.02) / 0.04)
    .lerp(deep, Math.min(1, Math.max(0, (D * 0.502 - z - 0.02) / 0.18))), sandEdge);
  const sandMat = keep(ctx.mat.solid(0xffffff, { rough: 0.95, rim: 0.15, main: false })); sandMat.vertexColors = true; sandMat.side = THREE.DoubleSide;   // its walls face inward too
  const bed = new THREE.Mesh(sand.geo, sandMat); bed.frustumCulled = false; body.add(bed);
  // Water: gridSlab top (waves) + walls down into the sand. Index groups: the top grid first, then the walls.
  const slab = gridSlab(N, 0.1), geo = keep(slab.geo), top = N * N * 6; stretch(geo, D / 2, 1);
  geo.addGroup(0, top, 0); geo.addGroup(top, geo.index.count - top, 1);
  // Matte, almost no rim: seen at a low angle a shiny or rimmed surface washes out pale and reads as sky.
  const topMat = keep(ctx.mat.solid(0xffffff, { rough: 0.6, rim: 0.05, main: false })); topMat.vertexColors = true; topMat.side = THREE.DoubleSide;
  // gridSlab's walls face inward: from outside, the front cut face shows its back face (the far walls are culled, out of view).
  const glass = keep(ctx.mat.solid(0xffffff, { rough: 0.15, rim: 0.6, main: false, transparent: true, opacity: 0.45 }));
  glass.vertexColors = true; glass.depthWrite = false; glass.side = THREE.BackSide;
  const water = new THREE.Mesh(geo, [topMat, glass]); water.frustumCulled = false; body.add(water);
  // Deep water seen through the cut face: an upright sheet just behind the specks (inside the box), dark below, lighter above.
  const backGeo = keep(new THREE.PlaneGeometry(2 * HW0, 1)); backGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12), 3));
  const backMat = keep(ctx.mat.solid(0xffffff, { rough: 0.7, rim: 0, main: false })); backMat.vertexColors = true;
  const backdrop = new THREE.Mesh(backGeo, backMat); backdrop.position.z = -D * 0.48; body.add(backdrop);
  // Salt specks: tiny white cubes (salt crystals are cubic), each with a fixed spot, size, shade and slow drift.
  const sg = keep(new THREE.BoxGeometry(1, 1, 1)), sm = keep(ctx.mat.solid(0xffffff, { rough: 0.35, rim: 0.4, emissive: 0.25, main: false }));
  const specks = new THREE.InstancedMesh(sg, sm, SPECKS); specks.frustumCulled = false; object.add(specks);
  const sp = [], c = new THREE.Color();
  for (let i = 0; i < SPECKS; i++) {
    const h = k => hash(i * 13.7 + k * 3.1 + 0.5);   // hash, not ctx.rng: the same specks for every show
    // Across the middle SPREAD of the cut face and down to the seabed; no edge: density thins toward the bottom (v ** 0.6), and size and
    // brightness shrink toward the sides and bottom, so the cloud dissolves instead of ending in a box. Deeper (back) specks are dimmer.
    const x = (h(1) - 0.5) * 0.96, z = h(2) - 0.5, v = Math.pow(h(3), 0.6), fade = Math.min(1, (0.48 - Math.abs(x)) / 0.2, v / 0.2);
    sp.push({ x, z: z * 0.85, v, s: SPECK * (0.6 + 0.8 * h(4)) * (0.3 + 0.7 * fade), ph: h(5) * 6.28, ax: [h(6) * 3, h(7) * 3, h(8) * 3] });
    specks.setColorAt(i, c.setScalar((0.85 + 0.15 * h(9)) * (0.55 + 0.45 * fade) * (0.75 + 0.3 * z)));
  }
  const base = new THREE.Color(), deep = new THREE.Color(), cLow = new THREE.Color(), cHigh = new THREE.Color();
  const tint = hex => { base.set(hex); deep.copy(base).multiplyScalar(0.12).lerp(new THREE.Color(0x061a3a), 0.5); cLow.copy(base).multiplyScalar(0.45); cHigh.copy(base).lerp(new THREE.Color(0xffffff), 0.55); paintSand(); };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  let cur = ctx.color(params.color), last = [0, meta.animatable.salt.default, 0];
  function pose(t, salt, evap) {
    salt = Math.min(1, Math.max(0, salt)); evap = Math.min(1, Math.max(0, evap)); last = [t, salt, evap];
    const level = LEVEL - DROP * evap;
    // Waves in world units; they calm with distance (1 / (1 + 0.25 x depth)) so the far sea does not shimmer.
    const calm = z => 1 / (1 + 0.35 * (D / 2 - z));
    // One main swell with crests along the cut face (rolling toward the viewer), so perspective packs them into bands; a small cross chop.
    slab.update((x, z) => level + AMP * calm(z) * (Math.sin(12 * (0.15 * x + z) - 2.2 * t) + 0.5 * Math.sin(19 * (0.6 * x - 0.8 * z) - 2.9 * t + 1.3)));
    // Troughs dark, crests light (sharpened by the cube: thin bright crests), so the waves read as sea, not as soft cloud blotches.
    slab.paint((x, z, y) => cLow.clone().lerp(cHigh, Math.min(1, Math.max(0, 0.5 + (y - level) / (3.2 * AMP * calm(z)))) ** 3), cLow);   // cut face: sea blue down to the sand
    // The backdrop spans from inside the sand to under the lowest wave, so its edges never show.
    const bTop = level - 1.7 * AMP, bBot = SAND - 0.03; backdrop.scale.y = bTop - bBot; backdrop.position.y = (bTop + bBot) / 2;
    const bc = backGeo.attributes.color; cLow.toArray(bc.array, 0); cLow.toArray(bc.array, 3); deep.toArray(bc.array, 6); deep.toArray(bc.array, 9); bc.needsUpdate = true;
    // Specks fill the water between the sand and just under the lowest wave; evaporating squeezes them into less water.
    const lo = SAND + 0.05, hi = level - 1.7 * AMP - 0.02, n = Math.round(salt * SPECKS);
    sp.forEach((s, i) => {
      const k = i < n ? 1 : 0;
      p.set(s.x * SPREAD + 0.008 * Math.sin(t * 0.7 + s.ph), lo + s.v * (hi - lo) + 0.006 * Math.sin(t * 0.9 + s.ph * 2), s.z * D);
      e.set(s.ax[0] + t * 0.3, s.ax[1], s.ax[2]); q.setFromEuler(e); sc.setScalar(s.s * k);
      specks.setMatrixAt(i, m4.compose(p, q, sc));
    });
    specks.instanceMatrix.needsUpdate = true; specks.count = Math.max(1, n); specks.visible = n > 0;
  }
  tint(cur); pose(0, last[1], 0);
  return {
    object,
    bounds: new THREE.Box3(new THREE.Vector3(-W * 0.502, 0, -D * 0.502), new THREE.Vector3(W * 0.502, LEVEL + AMP * 1.6, D * 0.502)),   // 0.502: the sand sticks out 0.4 %
    update(t, state) { const pr = state?.params || {}; pose(t, pr.salt ?? meta.animatable.salt.default, pr.evaporate ?? 0); },
    setColor(hex) { if (hex !== cur) { cur = hex; tint(hex); pose(...last); } },
    dispose() { made.forEach(x => x.dispose()); specks.dispose(); },
  };
}
