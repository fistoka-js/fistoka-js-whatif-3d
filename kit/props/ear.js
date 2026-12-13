// ear: the outer ear as one continuous surface (helix, antihelix with its two legs, concha, tragus, antitragus, lobe).
// cut = the same ear seen from the front of the head and sliced open: ear canal, eardrum, three small bones, cochlea,
// semicircular canals and nerve; "sound" makes the eardrum and the small bones move. Exports: meta, build(params, ctx).
// All movement is a pure function of t. Units are mm. Shape of the outer ear: Gray's Anatomy fig. 904; its length 62.8 and
// width 32.1: Natl J Maxillofac Surg 2022;13(2), right ears. Layout of the cut: Gray's fig. 907 and Wikimedia
// "Anatomy of the Human Ear.svg"; canal length 25 and width 7, its outer third gristle: Wikipedia "Ear canal"; 2 3/4 turns:
// Wikipedia "Cochlea"; the eardrum's lower edge lies deeper in: Gray's fig. 909 (text) and Buchanan's Manual of Anatomy, its front
// edge too: Gray's, "The External Ear" (floor and front wall of the canal are the longer ones). It is a right ear.
// The middle and inner ear are drawn larger than life, and every other size is drawn by eye.

import * as THREE from 'three';
import { smoothstep, noise3 } from './lib/noise.js';
import { smin, smax, rod, egg, outline, openness, skinTone, slope, solidMesh, clip, toGeo, vertexPaint, paintFace } from './lib/solidMesh.js';
import { sweep, tube, merge } from './lib/sweep.js';

export const meta = {
  name: 'ear',
  summary: 'A human ear; cut true slices the head open to show ear canal, eardrum, small bones, cochlea and nerve.',
  notes: 'cut true: sound comes in from the left; canal, eardrum and bones lead to the purple inner ear (drawn enlarged). sound 0 = silent.',
  tags: ['body', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#e8b08c', doc: 'skin tone' },
    cut: { type: 'bool', default: false, doc: 'cutaway: canal, eardrum, bones, cochlea' },
  },
  animatable: {
    sound: { min: 0, max: 1, default: 0.5, doc: 'cut only: how hard sound shakes the eardrum and bones' },
  },
};

// --- The outer ear, lying flat: x toward the face, y up, z out of the head. ---
const edge = outline(THREE, [[9, 10], [10, 20], [5, 28.5], [-4, 31], [-12, 27], [-16.5, 18], [-17.5, 7], [-15.5, -5], [-11.6, -16], [-9.4, -24], [-4.5, -29.6], [1.5, -30.8], [6.6, -28], [9, -21], [10.5, -12], [11, 0]], 44);
const helix = rod(THREE, [[-2, -1.5, -8.5, 1.6], [4.5, 3, 0.5, 2], [9.3, 9.5, 4.2, 2.3], [10, 19, 5.2, 2.6], [5, 27, 5.8, 2.8], [-4, 29, 6.2, 2.9], [-11.5, 25.2, 6.6, 2.8], [-15.2, 17, 6.6, 2.6], [-15.9, 7, 6.2, 2.4], [-14.2, -5, 5.3, 2.2], [-10.3, -15, 4, 1.7], [-6.5, -21, 2.5, 0.8]], 30);
const antihelix = rod(THREE, [[1, -13.5, 4.5, 2.2], [-5, -11.5, 5, 2.2], [-8.8, -5, 5.8, 2.5], [-9.6, 3, 6, 2.7], [-7.6, 10, 5.6, 2.7], [-5.2, 16, 4.6, 2.4], [-3.6, 22.5, 3.4, 1.6]], 16);
const lowerLeg = rod(THREE, [[-8, 8.5, 5.2, 2.4], [-2.5, 10.8, 4.2, 2], [5, 12.6, 3.4, 1.4]], 6);
const opening = rod(THREE, [[4.6, -4, -5, 3.3], [5.2, -3.5, -9.5, 2.5]], 2);
function earAt(x, y, z) {
  let d = smax(edge(x, y) + 0.4, Math.abs(z - 2.2 + 0.14 * x) - 1.7, 2.2);                             // the thin plate
  d = smin(d, egg(x, y, z, [0.5, -23, 2.2], [7.5, 7.5, 3.6]), 3);                                       // lobe
  d = smin(d, helix(x, y, z), 4);
  d = smin(d, smin(antihelix(x, y, z), lowerLeg(x, y, z), 3.5), 4.5);                                     // wide blends: narrow grooves come out saw-toothed
  d = smin(d, smax(egg(x, y, z, [0.5, -3, 2], [12.2, 13.8, 15.4]), z - 2, 3), 3);                       // back of the concha
  d = smin(d, smax(Math.hypot(x - 5, 0.5 * (y - 1)) - 8.5 - 0.35 * Math.max(-4, z), Math.max(-15.5 - z, z - 0.5), 5), 5);   // where it joins the head
  d = smax(d, -egg(x, y, z, [0, -3, 4], [8.3, 10, 12]), 3);                                         // bowl of the concha
  d = smin(d, smin(helix(x, y, z), egg(x, y, z, [9.6, -4.5, 3.4], [3.6, 6, 3.4]), 3), 3.5);             // the rim's root; tragus
  return smin(d, egg(x, y, z, [0.5, -13.3, 5], [3.6, 2.5, 2.3]), 2.4);                                   // antitragus
}
const wholeEar = (x, y, z) => smax(earAt(x, y, z), -opening(x, y, z), 1.4);

// --- The cut view: x into the head, y up, z toward the viewer, sliced at z 0. The ear is turned so its outside shows. ---
// It stands just behind the slice, so all of it stays except the tragus: the slice opens the canal from the bowl to the eardrum.
const TURN = 50 * Math.PI / 180, C = Math.cos(TURN), S = Math.sin(TURN), BEHIND = 11.5;
const CANAL = [[-2, -3.6, -6.5, 5], [5, -3.4, -2, 4.6], [12, -2.8, 0, 3.9], [20, -2.2, 0, 3.5], [30, -2.8, 0, 3.6]], DRUM = [29, -2.8, 0];
const canal = rod(THREE, CANAL, 10), tubeDown = rod(THREE, [[35.2, -5.5, 0, 2.4], [39, -17, 0, 2], [60, -32, 0, 3]], 6), nerveWay = rod(THREE, [[52, 1, 0, 4], [72, 5, 0, 3.6]], 1);
const headAt = (x, y, z) => {
  const zz = z + BEHIND, block = Math.hypot(Math.max(0, Math.abs(x - 38) - 24), Math.max(0, Math.abs(y) - 23), Math.max(0, Math.abs(z) - 12)) - 5;
  return smin(earAt(x * S + zz * C, y, -x * C + zz * S), block, 7);
};
const middleEar = (x, y, z) => egg(x, y, z, [35, 1.5, 0], [5.4, 9.5, 6.5]), innerEar = (x, y, z) => smin(egg(x, y, z, [52, -5, 0], [10, 10, 7]), egg(x, y, z, [48.5, 9.5, 0], [11.5, 10.5, 8]), 4);
const holes = (x, y, z) => Math.min(smin(canal(x, y, z), middleEar(x, y, z), 1), tubeDown(x, y, z), nerveWay(x, y, z), innerEar(x, y, z));
const cutHead = (x, y, z) => smax(headAt(x, y, z), -holes(x, y, z), 1);

// The cut face, painted flat: skin (also round the mouth of the canal), fat, gristle round the outer canal, spongy bone further in.
// SKIN is multiplied with the skin colour, so it is that colour, a little redder. 0.17 mm per pixel.
const N = 512, PX = 90 / N, hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => v / 255);
const [SKIN, FAT, GRISTLE, BONE, PORE, LINE] = [0xeec9d2, 0xf2cf94, 0xd8e4ea, 0xeadfc2, 0xb08d68, 0xc9605a].map(hex);
function cutPaint(i, j) {
  const x = -20 + i * PX, y = -45 + j * PX, out = headAt(x, y, 0);
  if (out > 2) return [...SKIN, 0, 1];
  const hole = holes(x, y, 0), bony = x - 13 - 5 * (noise3(5, x / 4, y / 4, 0) - 0.5) - 0.3 * Math.max(0, Math.abs(y + 2.8) - 5), pores = noise3(7, x / 1.3, y / 1.3, 2);
  const open = smoothstep(0.58, 0.66, pores) * smoothstep(1.4, 2.4, Math.min(hole, -out)), bone = smoothstep(-0.2, 0.2, bony), tone = 0.96 + 0.08 * noise3(9, x * 2, y * 2, 1);
  const lay = (c, over, k) => c.map((v, q) => v + (over[q] - v) * k);
  let c = lay(FAT, GRISTLE, smoothstep(3.6, 3.3, canal(x, y, 0)));
  c = lay(c, lay(BONE, PORE, 0.7 * open), bone);
  c = lay(c, LINE, smoothstep(1, 0.7, hole));
  const skin = Math.max(smoothstep(1.7, 1.4, -out) * smoothstep(24, 23, x), smoothstep(1.6, 1.3, hole) * smoothstep(12, 8, x));
  return [...lay(c, SKIN, skin).map(v => v * tone), bone * -1.6 * open + (1 - bone) * 1.2 * noise3(4, x / 1.6, y / 1.6, 0), skin];
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, group = new THREE.Group(), cut = !!params.cut;
  const solid = (color, rough = 0.5, rim = 0.2) => keep(ctx.mat.solid(color, { rough, rim }));
  const add = (geo, mat, parent = group) => { const m = new THREE.Mesh(keep(geo), mat); parent.add(m); return m; };
  const f = cut ? cutHead : wholeEar, skinMat = vertexPaint(solid(ctx.color(params.color)));
  // Skin, darker the deeper it goes into the ear canal.
  const color = p => { const k = !cut && opening(...p) < 1 ? 1 - 0.85 * smoothstep(-4.5, -8.5, p[2]) : 1; return skinTone(f, p).map(v => v * k); }, normal = p => slope(f, p, 0.3);
  if (!cut) {
    const skin = add(toGeo(THREE, solidMesh(f, [-21, -34, -20], [18, 35, 14], 1.2).skin, { normal, color }), skinMat);
    return { object: group, setColor(h) { ctx.mat.setColor(skin, h); }, dispose() { for (const x of made) x.dispose(); } };
  }

  const { skin: all, face } = solidMesh(f, [-24, -35, -30], [71, 36, 4], 2.08, true);
  const lined = (x, y, z) => Math.max(holes(x, y, z) - 0.6, 9 - x), outside = clip(all, (x, y, z) => -lined(x, y, z)), EDGE_X = 20;      // the bowl of the ear is still skin
  const skin = add(toGeo(THREE, clip(outside, x => x - EDGE_X), { normal, color }), skinMat);
  add(toGeo(THREE, clip(outside, x => EDGE_X - x), { normal }), solid(0xe2d3b2, 0.7));
  const lining = vertexPaint(solid(0xffffff, 0.5));
  const [PINK, RED, DEEP] = [0xe09a80, 0xc8584f, 0xcdb48c].map(h => new THREE.Color(h).toArray());
  add(toGeo(THREE, clip(all, lined), { normal, color: p => {
    const a = 0.45 + 0.55 * openness(f, p), c = innerEar(...p) < 1 || nerveWay(...p) < 1 ? DEEP : 0.82 * (p[0] - DRUM[0]) + 0.34 * (p[1] - DRUM[1]) - 0.45 * p[2] < 0.5 ? PINK : RED;      // pink up to the tilted eardrum
    return c.map(v => v * a);
  } }), lining);
  const faceMat = paintFace(THREE, solid(0xffffff, 0.65, 0.05), N, cutPaint, skinMat); keep(faceMat.map); keep(faceMat.normalMap);
  add(toGeo(THREE, face, { uv: p => [(p[0] + 20) / 90 + 0.5 / N, (p[1] + 45) / 90 + 0.5 / N] }), faceMat);

  // Eardrum: a shallow cone, its tip pulled inward; its lower and its front edge lie deeper in the head. Only its inner part moves.
  const rings = 5, seg = 28, idx = [], flat = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) { const a = j / seg * 2 * Math.PI, r = i / rings; flat.push([r, 3.6 * r * Math.cos(a), 3.6 * r * Math.sin(a)]); }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const drumShape = new THREE.BufferGeometry(); drumShape.setAttribute('position', new THREE.Float32BufferAttribute(flat.flat(), 3)); drumShape.setIndex(idx);
  const drumMat = solid(0xf2b8a4, 0.28, 0.35); drumMat.side = THREE.DoubleSide;
  const drum = add(drumShape, drumMat); drum.position.set(...DRUM); drum.rotation.set(0, 0.5, 0.35); drum.updateMatrix();
  add(new THREE.TorusGeometry(3.6, 0.42, 6, 24).rotateY(Math.PI / 2), solid(0xb8483f, 0.45), drum);      // the ring it is stretched on

  // Small bones: hammer and anvil swing as one round a pivot above; the stirrup slides in and out of the inner ear.
  const ivory = solid(0xf6ecd2, 0.4, 0.3), ball = (r, x, y, z, sy = 1) => new THREE.SphereGeometry(r, 11, 8).scale(1, sy, 1).translate(x, y, z);
  const PIVOT = [34, 7, 1], lever = new THREE.Group(); lever.position.set(...PIVOT); group.add(lever);
  const onDrum = (r, off) => new THREE.Vector3(1.5 * (1 - r) + off, 3.6 * r, 0).applyMatrix4(drum.matrix).toArray(), tip = onDrum(0, 0.6);      // behind the drum, r of the way up to its edge
  add(merge(THREE, [tube(THREE, [tip, onDrum(0.3, 0.8), onDrum(0.6, 1.05), [30.9, 3.2, 0.7], [32.2, 6.4, 1]], 0.5, 0.95, 12, 8), ball(0.6, ...tip), ball(1.75, 32.3, 7.2, 1, 1.15),
    ball(1.8, 35.4, 7, 1, 0.95), tube(THREE, [[33, 7.2, 1], [35, 7.1, 1]], 1.1, 1.2, 4, 8), tube(THREE, [[35.8, 6.8, 1], [37.6, 4.5, 1], [37.8, 1.2, 1], [38.4, 0.6, 1]], 1.2, 0.5, 10, 8), ball(0.62, 38.5, 0.6, 1)])
    .translate(...PIVOT.map(v => -v)), ivory, lever);
  const arm = k => tube(THREE, [[38.8, 0.6, 1], [40, 0.6 + 1.3 * k, 1], [41.6, 0.6 + 1.35 * k, 1], [42.6, 0.6 + 1.1 * k, 1]], 0.42, 0.42, 8, 6);
  const stirrup = add(merge(THREE, [arm(1), arm(-1), ball(0.6, 38.9, 0.6, 1), new THREE.CylinderGeometry(1.9, 1.9, 0.6, 16).rotateZ(Math.PI / 2).translate(42.8, 0.6, 1)]), ivory);

  // Inner ear: the snail-shaped cochlea (2 3/4 turns) and three looped canals at right angles, all joined to the vestibule.
  const purple = solid(0x9a6fc4, 0.35, 0.35), V = new THREE.Vector3(47, 6.5, 0), TURNS = 2.75;
  const snail = sweep(THREE, 72, 8, u => 2.7 * (1 - 0.6 * u) * Math.min(1, Math.sqrt(Math.max(0, 1 - ((u - 0.97) / 0.03) ** 2 * (u > 0.97))) + 1e-3));
  // A right ear: from the vestibule the coil runs counter-clockwise and toward the viewer (Gray's fig. 920; Acoustics Today, spring 2017, p. 23).
  snail.set(u => { const a = 0.9 - u * TURNS * 2 * Math.PI, r = 6.8 * (1 - u) ** 0.85 + 0.5; return [52.8 - r * Math.cos(a), -5 + r * Math.sin(a), 5.2 * u]; });
  // out = the way a loop points on screen, lean = the way its plane faces, both in degrees. Every plane also faces the viewer by
  // the same 1 / sqrt(3); with leans 120 degrees apart that puts the three at right angles and shows each as an open ring.
  const loop = (out, lean, size) => {                             // both ends of each loop are sunk in the vestibule
    const on = (deg, k, z) => new THREE.Vector3(k * Math.cos(deg * Math.PI / 180), k * Math.sin(deg * Math.PI / 180), z), o = on(out, 1, 0), s = on(lean, Math.sqrt(1 / 3), -Math.sqrt(2 / 3)), ring = sweep(THREE, 26, 7, u => 0.95 + 0.95 * Math.exp(-(((u - 0.14) / 0.06) ** 2)));
    ring.set(u => { const a = (u - 0.5) * 1.84 * Math.PI; return V.clone().addScaledVector(o, size * (0.95 + Math.cos(a)) + 1).addScaledVector(s, size * Math.sin(a)).toArray(); });
    return ring.geo;
  };
  add(merge(THREE, [snail.geo, new THREE.SphereGeometry(3.7, 14, 9).scale(1, 1.5, 0.95).translate(46.2, 3, 0), loop(90, 0, 5.2), loop(30, 120, 4.8), loop(150, 240, 4.5)]), purple);
  const strands = [];
  for (let k = 0; k < 5; k++) strands.push(tube(THREE, [k < 3 ? [54 + k, -3 + k, 0.5 + k * 0.5] : [48, 3 + k * 0.4, 1], [58, 1 + k * 0.9, 1.2 + 0.6 * Math.sin(k * 2)], [63, 2 + k * 0.95, 0.8 + 0.6 * Math.cos(k * 2)], [67.4, 2.6 + k * 0.95, 0.3]], 0.75, 0.75, 12, 6));
  // A tube is open at its ends: close each with a flat lid on its own last ring of points.
  for (const g of strands.slice()) for (const row of [0, 12]) {
    const ring = [0, 1, 2, 3, 4, 5, 6].map(j => new THREE.Vector3().fromBufferAttribute(g.attributes.position, row * 7 + (row ? j : 6 - j))), lid = new THREE.CircleGeometry(1, 6);
    [ring[0].clone().lerp(ring[3], 0.5), ...ring].forEach((p, i) => lid.attributes.position.setXYZ(i, p.x, p.y, p.z));
    lid.computeVertexNormals(); strands.push(lid);
  }
  add(merge(THREE, strands), solid(0xf2cf4e, 0.45, 0.25));

  // Sound waves: rings that come in from outside, past the bowl and down the canal, and fade at both ends.
  const way = new THREE.CatmullRomCurve3([[-14, -5, 5], [-5, -4.2, 1], [4, -3.4, 0], [12, -2.8, 0], [20, -2.2, 0], [30, -2.8, 0]].map(p => new THREE.Vector3(...p))), waveGeo = keep(new THREE.TorusGeometry(2.5, 0.26, 5, 22)), waveMat = solid(0x7fd0ff, 0.3, 0.5);
  const waves = [0, 1, 2].map(() => { const m = new THREE.Mesh(waveGeo, waveMat); group.add(m); return m; }), ahead = new THREE.Vector3(), AXIS = new THREE.Vector3(0, 0, 1);      // the way a torus faces
  const at = drumShape.attributes.position, swing = new THREE.Vector3(PIVOT[1] - tip[1], tip[0] - PIVOT[0], 0).applyQuaternion(drum.quaternion.clone().invert());      // how the hammer's tip moves, seen from the drum
  function pose(t, sound) {
    const push = 0.8 * sound * Math.sin(2 * Math.PI * 2.5 * t);      // 2.5 shakes a second: slowed so the eye can follow
    flat.forEach(([r, y, z], i) => { const k = push / 9.5 * (1 - r ** 3); at.setXYZ(i, 1.5 * (1 - r) + k * swing.x, y + k * swing.y, z + k * swing.z); });
    at.needsUpdate = true; drumShape.computeVertexNormals(); drumShape.computeBoundingSphere(); drumShape.computeBoundingBox();
    lever.rotation.z = push / 9.5; stirrup.position.x = push * 0.65;
    waves.forEach((m, k) => {
      const p = (((t / 1.8 + k / 3) % 1) + 1) % 1, s = Math.sqrt(Math.max(0, sound)) * smoothstep(0, 0.2, p) * (1 - smoothstep(0.8, 1, p));
      m.visible = s > 0.01; way.getPoint(0.95 * p, m.position); m.quaternion.setFromUnitVectors(AXIS, way.getTangent(0.95 * p, ahead)); m.scale.setScalar(Math.max(0.01, s * (1.5 - 0.7 * p)));       // wide outside, narrow enough for the canal
    });
  }
  pose(0, 0); group.updateMatrixWorld(true);
  // Measured as if whole and centred on the cut face, so the face stays at the prop's z 0.
  const bounds = new THREE.Box3().setFromObject(group); bounds.max.z = -bounds.min.z;
  return {
    object: group, bounds, setColor(h) { ctx.mat.setColor(skin, h); },
    update(t, state) { pose(t, state.params.sound ?? 0.5); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
