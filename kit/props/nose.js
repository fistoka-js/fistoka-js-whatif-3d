// nose: a nose on a small rounded piece of face, one continuous surface with bridge, tip, wings and open nostrils.
// cut = the head sliced down the middle (nose tip to the left): nasal cavity with its three shelves (turbinates), the smell
// area at the top with its nerve threads and bulb, sinuses and palate; "air" streams in through the nostril.
// Exports: meta, build(params, ctx). The stream is a pure function of t. Units are mm.
// Height 56, width 41, tip 21 in front of the lip: means of Aesthetic Plast Surg 2018 (300 Egyptian men), rounded. Layout of the cut:
// Gray's Anatomy fig. 855; that the smell area is the high, narrow part: Wikipedia "Nasal concha". The rest is drawn by eye,
// the outside from the Wikimedia Commons photos NasoProfilo.png, Neus1.jpg and Nostrils by David Shankbone.jpg.

import * as THREE from 'three';
import { smoothstep, noise3 } from './lib/noise.js';
import { smin, smax, rod, egg, outline, openness, skinTone, slope, solidMesh, clip, toGeo, vertexPaint, paintFace } from './lib/solidMesh.js';
import { sweep, tube, merge } from './lib/sweep.js';

export const meta = {
  name: 'nose',
  summary: 'A human nose; cut true slices the head to show the nasal cavity, turbinates, smell area and the air stream.',
  notes: 'cut true: side view, tip to the left; air runs in at the nostril, back and down the throat, some up to the yellow smell area.',
  tags: ['body', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#e8b08c', doc: 'skin tone' },
    cut: { type: 'bool', default: false, doc: 'side cutaway of the nasal cavity' },
  },
  animatable: {
    air: { min: 0, max: 1, default: 0.6, doc: 'cut only: strength of the breathed-in air stream, 0 none' },
  },
};

// --- The nose from the front: x sideways, y up, z forward, 0 = the face. ---
// Height of the ridge at each y and the half width at which its sloping sides reach the face, joined smoothly.
const RIDGE = [[-40, 23, 14], [-18, 23, 14], [-10, 21.8, 14], [0, 18.2, 13], [12, 13, 10.8], [23, 8.2, 8.8], [31, 6.4, 9.5], [44, 6, 20]];
function ridgeAt(y, col) {
  if (y <= RIDGE[0][0]) return RIDGE[0][col];
  for (let i = 1; i < RIDGE.length; i++) if (y < RIDGE[i][0]) {
    const p = q => RIDGE[Math.min(RIDGE.length - 1, Math.max(0, q))], s = q => (p(q + 1)[col] - p(q - 1)[col]) / (p(q + 1)[0] - p(q - 1)[0]);
    const h = p(i)[0] - p(i - 1)[0], t = (y - p(i - 1)[0]) / h;
    return p(i - 1)[col] * (1 + 2 * t) * (1 - t) ** 2 + s(i - 1) * h * t * (1 - t) ** 2 + p(i)[col] * t * t * (3 - 2 * t) + s(i) * h * t * t * (t - 1);
  }
  return RIDGE[RIDGE.length - 1][col];
}
const wing = rod(THREE, [[8.6, -18.4, 13.5, 3], [12.3, -17.2, 9.2, 3.6], [15, -19, 5.4, 3.9], [15.2, -23, 3.4, 3.2], [12.6, -26.2, 2.6, 2]], 10);     // curls from the tip round to the lip
const rim = rod(THREE, [[15, -24, 5, 2.2], [12.8, -23.4, 10.5, 2], [8.6, -21.6, 15.8, 2], [3, -21.6, 20, 2.4]], 8);       // edge of the nostril, wing to tip
const column = rod(THREE, [[0, -20, 19.5, 4], [0, -24.6, 13, 2.8], [0, -27, 6, 2.8], [0, -28.4, 1, 3.6]], 8);
const slit = rod(THREE, [[9.4, 0, 6.6, 2.9], [7.8, 0, 10.5, 2.7], [5.4, 0, 15.6, 1.5]], 6), nostril = (x, y, z) => smax(slit(x, 0, z + 0.25 * (y + 28)), y + 14, 2.5);     // two drops that lean in toward the tip
const crease = rod(THREE, [[11.5, -11.5, 13.5, 0.2], [13.6, -11.2, 10.6, 0.9], [17, -12.2, 6.4, 1.5], [20.3, -16.5, 3, 1.6], [20.8, -22, 1.2, 1.3], [18, -28, 1, 0.5]], 14);
// Without the openings. flat = height of the face round the nose.
function noseAt(x, y, z, flat) {
  const a = Math.abs(x);
  const h = ridgeAt(y, 1), s = h / (ridgeAt(y, 2) - 2.6), body = (z - h + s * (Math.hypot(a, 6) - 6)) / Math.hypot(1, s);      // a rounded ridge with sloping sides
  let d = smin(flat, smax(body, (-27.5 + 0.25 * (z - 4) + 2 * Math.exp(-(((a - 9.5) / 3.5) ** 2)) - y) * 0.9, 7), 6);      // cut off underneath, arched over each nostril
  d = smin(d, egg(a, y, z, [1.8, -18.4, 18.4], [5.6, 6.6, 6.8]), 6);                                    // tip
  d = smin(d, smin(wing(a, y, z), egg(a, y, z, [12.4, -21.2, 7.6], [4.8, 4.8, 7]), 4), 4);
  d = smin(d, rim(a, y, z), 3);
  d = smin(d, column(x, y, z), 3);
  return smax(d, -crease(a, y, z), 2.6);                                                               // the fold round each wing
}
const patch = outline(THREE, [[0, 38.5], [9, 36.5], [14, 29], [15.5, 18], [19, 5], [25, -8], [27, -20], [22.5, -31], [12, -37.5], [0, -39], [-12, -37.5], [-22.5, -31], [-27, -20], [-25, -8], [-19, 5], [-15.5, 18], [-14, 29], [-9, 36.5]], 72);
function wholeNose(x, y, z) {
  // On a thin piece of face that bends back with the cheeks, with the hollows of the inner eye corners and the groove of the upper lip.
  const oval = patch(x, y), hollow = 3.5 * Math.exp(-(((Math.abs(x) - 14) / 5.5) ** 2) - ((y - 18) / 10) ** 2), top = z - 1 + 0.006 * x * x + hollow - 0.9 * Math.exp(-(((Math.abs(x) - 4.5) / 3) ** 2)) * smoothstep(-29, -36, y);
  return smax(smax(smax(noseAt(x, y, z, top), oval + 0.4, 7), -7 - top, 7), -nostril(Math.abs(x), y, z), 3);      // wide blends: sharper edges come out saw-toothed; the piece is as thick as a blend, or its front and back blends meet and chip the rim
}

// --- The cut view: x into the head, y up, z toward the viewer (so nose z = -x, nose x = z), sliced just beside the middle wall. ---
const cavity = outline(THREE, [[-13.5, -36], [-17.5, -27], [-17.5, -19], [-13, -8], [-8, 4], [-1, 17], [9, 26], [22, 30], [36, 29], [46, 23], [51, 12], [60, 6], [67, -4], [68, -22], [67, -50], [55, -50], [53.5, -27], [46, -22.5], [30, -22], [12, -22], [-1, -23], [-7, -28], [-8, -36]], 60);
const frontal = (x, y, z) => egg(x, y, z, [7.5, 37.5, 0], [4.5, 6.8, 7.5]), sphenoid = (x, y, z) => egg(x, y, z, [61, 20, 0], [9, 7.5, 9]), bulbBed = (x, y, z) => egg(x, y, z, [32, 38, 0], [14, 4.6, 5]);
const shelf = (pts, n) => { const r = rod(THREE, pts, n); return (x, y, z) => r(x, y, z * 0.62 - 1.5); };      // long curled shelves, standing out from the side wall
const shelves = [shelf([[2, -13, -8, 1.5], [10, -14, -7.4, 3.5], [28, -14.6, -7, 4.4], [44, -14, -7.6, 3.4], [51, -13, -8, 1.4]], 9),
  shelf([[12, 3, -8.5, 1.4], [19, -1.5, -7.6, 3.4], [32, -3.4, -7.2, 4], [44, -3.4, -7.8, 3], [50, -3, -8.2, 1.3]], 9), shelf([[31, 11.5, -8.4, 1.2], [39, 8.2, -7.8, 2.7], [48, 5, -8.2, 1.2]], 6)];
function headAt(x, y, z) {
  const lip = -3.5 - 2.2 * Math.exp(-(((y + 34) / 4) ** 2)) + 2.5 * smoothstep(32, 46, y);            // brow and upper lip, seen from the side
  return smax(noseAt(z, y, -x, lip - x), smax(Math.abs(y - 3) - 47, smax(x - 78, -17 - z, 4), 4), 5);
}
function cutHead(x, y, z) {
  // The side wall of the nose stays closed. Toward the nostril it widens along a slope (ramp): a step there is too sharp for the grid and comes out saw-toothed.
  const head = headAt(x, y, z), ramp = 0.8 * (-12 - 0.7 * x - (Math.hypot(y + 12, 6) - 6) - z), wall = smax(head + 4 - 16 * smoothstep(-17, -28, y), ramp, 5) - 30 * smoothstep(0, 14, x);
  let d = smax(head, -Math.min(smax(smax(cavity(x, y), -11.5 - z, 3), wall, 4), frontal(x, y, z), sphenoid(x, y, z), bulbBed(x, y, z)), 1.2);
  for (const s of shelves) d = smin(d, s(x, y, z), 4);
  return d;
}
const insideAt = (x, y, z) => Math.min(smax(cavity(x, y), -14.5 - z, 3), frontal(x, y, z), sphenoid(x, y, z), bulbBed(x, y, z));
const smell = (x, y) => smoothstep(9, 17, y + 0.12 * (x - 30)) * smoothstep(12, 22, x) * smoothstep(52, 46, x);

// The cut face, painted flat: skin, fat, gristle in the nose, bone with pores, muscle of the palate. 0.22 mm per pixel.
// SKIN is multiplied with the skin colour, so it is that colour, a little redder.
const N = 512, SPAN = 114, hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => v / 255);
const [SKIN, FAT, GRISTLE, BONE, PORE, LINE, MUSCLE] = [0xeec9d2, 0xf2cf94, 0xd8e4ea, 0xeadfc2, 0xb08d68, 0xc9605a, 0xc97a68].map(hex);
const palate = outline(THREE, [[2, -25.5], [20, -25], [42, -25.5], [43, -29], [22, -31], [12, -36], [2, -40], [-1, -32]], 30), back = outline(THREE, [[72, 60], [72, -8], [70, 4], [59, 5], [50, 11], [45, 22], [36, 28], [22, 29], [9.5, 25], [0, 17], [-2, 14], [-5.5, 13], [0, 28], [0, 60]], 50);      // its lower edge runs just inside the cavity: bone roofs it from the nasal bone to the sphenoid sinus
function cutPaint(i, j) {
  const x = -33 + i * SPAN / N, y = -54 + j * SPAN / N, out = headAt(x, y, 0);
  if (out > 3) return [...SKIN, 0, 1];
  const hole = insideAt(x, y, 0), bony = Math.min(palate(x, y), back(x, y)), lay = (c, over, k) => c.map((v, q) => v + (over[q] - v) * k);
  const open = smoothstep(0.56, 0.66, noise3(7, x / 1.6, y / 1.6, 2)) * smoothstep(1.4, 2.6, Math.min(hole, -bony)), soft = smoothstep(40, 46, x) * smoothstep(-8, -18, y);
  let c = lay(FAT, MUSCLE, Math.max(soft, 0.55 * smoothstep(0.45, 0.7, noise3(2, x / 9, y / 3, 1))));
  c = lay(c, GRISTLE, smoothstep(0.3, -0.3, Math.max(Math.abs(hole - 2.6) - 1.1, x + 6 - 0.2 * y, -27 - y)));
  c = lay(c, lay(BONE, PORE, 0.7 * open), smoothstep(0.3, -0.3, bony));
  const line = smoothstep(1.1, 0.8, hole), skin = smoothstep(2.1, 1.7, -out) * smoothstep(14, 10, x);
  c = lay(lay(c, SKIN, skin), LINE, line);
  const tone = 0.95 + 0.1 * noise3(9, x * 1.6, y * 1.6, 1);
  return [...c.map(v => v * tone), -1.6 * open * (bony < 0) + (bony > 0) * noise3(4, x / 1.6, y / 1.6, 0), skin * (1 - line)];
}

// Paths of the air, [x, y, z]: most of it passes between the shelves and down the throat, some rises to the smell area.
const LANES = [
  [[-11, -50, -3], [-12, -32, -4], [-9, -18, -3], [2, -8, -3], [22, -8.8, -3], [44, -8.6, -3], [59, -14, -4], [61, -32, -4], [61, -48, -4]],
  [[-13, -50, -4], [-14, -30, -5], [-9, -20, -4], [4, -18.5, -3], [24, -20, -2.6], [44, -18.5, -3], [56, -22, -5], [58, -36, -5], [58, -48, -5]],
  [[-12, -50, -2], [-12, -30, -3], [-9, -14, -2], [0, 0, -3], [18, 5, -3], [36, 3.5, -2.6], [52, -2, -3], [63, -14, -3], [64, -48, -3]],
  [[-14, -50, -3], [-13, -30, -3], [-10.5, -14, -1.5], [-5, 3, -2.5], [10, 17, -4], [26, 21, -4], [39, 18, -4], [51, 6, -4], [64, -8, -5], [64, -30, -5]],
];

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, group = new THREE.Group(), cut = !!params.cut;
  const solid = (color, rough = 0.5, rim = 0.2) => keep(ctx.mat.solid(color, { rough, rim }));
  const add = (geo, mat) => { const m = new THREE.Mesh(keep(geo), mat); group.add(m); return m; };
  const f = cut ? cutHead : wholeNose, normal = p => slope(f, p, 0.4);
  // Skin: a little redder toward the tip, slightly blotchy, darker the deeper it goes into a nostril.
  const color = p => {
    const [x, y, z] = cut ? [p[2], p[1], -p[0]] : p, k = cut ? 1 : 1 - 0.88 * smoothstep(-35.5 + 0.2 * z, -30.5 + 0.2 * z, y) * smoothstep(1.3, 0.2, nostril(Math.abs(x), y, z));
    const red = 0.12 * smoothstep(0, -14, y) * smoothstep(3, 10, z), tone = k * (0.96 + 0.08 * noise3(6, x / 5, y / 5, z / 5));
    return skinTone(f, p).map((v, q) => v * tone * (q ? 1 - red : 1));
  };
  const skinMat = vertexPaint(solid(ctx.color(params.color)));
  if (!cut) {
    // Head tipped back a little, so the nostrils show. The points are turned, not the mesh: the engine then measures the true size.
    const skin = add(toGeo(THREE, solidMesh(f, [-34, -48, -17], [34, 46, 30], 1.3).skin, { normal, color }).rotateX(-0.24), skinMat);
    return { object: group, setColor(h) { ctx.mat.setColor(skin, h); }, dispose() { for (const x of made) x.dispose(); } };
  }

  const { skin: all, face } = solidMesh(f, [-33, -52, -24], [84, 56, 5], 2.5, true);
  const outside = clip(all, (x, y, z) => 0.7 - insideAt(x, y, z)), EDGE_X = 12;
  const skin = add(toGeo(THREE, clip(outside, x => x - EDGE_X), { normal, color }), skinMat);
  add(toGeo(THREE, clip(outside, x => EDGE_X - x), { normal }), solid(0xe2bfa0, 0.7));
  const lining = vertexPaint(solid(0xffffff, 0.35, 0.25));
  const [PINK, AMBER, DEEP] = [0xe0817a, 0xf0b93a, 0xcf9a86].map(h => new THREE.Color(h).toArray());
  add(toGeo(THREE, clip(all, (x, y, z) => insideAt(x, y, z) - 0.7), { normal: p => slope(f, p, 2), color: p => {       // measured 2 mm to each side, so folds shade evenly
    const a = 0.4 + 0.6 * openness(f, p), k = cavity(p[0], p[1]) < 1.5 ? smell(p[0], p[1]) : 0, base = cavity(p[0], p[1]) < 1.5 ? PINK : DEEP;
    return base.map((v, q) => (v + (AMBER[q] - v) * k) * a);
  } }), lining);
  const faceMat = paintFace(THREE, solid(0xffffff, 0.65, 0.05), N, cutPaint, skinMat); keep(faceMat.map); keep(faceMat.normalMap);
  add(toGeo(THREE, face, { uv: p => [(p[0] + 33) / SPAN + 0.5 / N, (p[1] + 54) / SPAN + 0.5 / N] }), faceMat);

  // Smell bulb in its bed above the cavity, with threads that start on its middle line and reach down through the bone to the smell area.
  const parts = [tube(THREE, [[21, 37, 0], [27, 37.6, 0.4], [34, 38, 0.4], [44, 39.5, 0]], 2.4, 1.5, 12, 10), new THREE.SphereGeometry(2.4, 12, 8).translate(21, 37, 0), new THREE.SphereGeometry(1.5, 10, 6).translate(44, 39.5, 0)];
  const wall = (x, y) => { let z = 0; while (f(x, y, z) > 0) z -= 0.2; return z; };       // how far back the side wall is
  for (let k = 0; k < 7; k++) {
    const x = 20 + k * 3, low = 17 + 2 * Math.sin(k * 1.7), on = (dx, y, up) => [x + dx, y, wall(x + dx, y) + up];
    parts.push(tube(THREE, [[x + 1, 37 + 0.3 * k, 0.2], [x + 0.6, 32, 0.5], on(Math.sin(k * 2) * 0.8, 27, 0.5), on(Math.sin(k * 2.5) * 0.5, 23, 0.5), on(Math.sin(k * 3) - 0.6, low, -0.2)], 0.5, 0.3, 14, 5));
  }
  add(merge(THREE, parts), solid(0xf5c93c, 0.4, 0.3));
  group.updateMatrixWorld(true);
  // Measured as if whole and centred on the cut face, so the face stays at the prop's z 0. The air is not counted.
  const bounds = new THREE.Box3().setFromObject(group); bounds.max.z = -bounds.min.z;

  // Air: each path is one tube whose thickness is zero except where a drop-shaped puff is passing.
  const airMat = solid(0x6fc8ff, 0.3, 0.6), DROPS = [7, 6, 7, 6];
  const lanes = LANES.map((pts, n) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), s = sweep(THREE, 70, 5, () => 0, true), at = Array.from({ length: 71 }, (_, i) => curve.getPointAt(i / 70).toArray());
    const m = add(s.geo, airMat); ctx.mat.noBounds(m); m.frustumCulled = false;
    return { m, set: (t, air) => s.set(u => at[Math.round(u * 70)], u => {
      const w = (((u * DROPS[n] - t / 1.1 - n * 0.27) % 1) + 1) % 1, drop = w < 0.62 ? Math.sin(Math.PI * (w / 0.62) ** 1.6) : 0;
      return 1.5 * Math.sqrt(air) * drop * smoothstep(0, 0.1, u) * smoothstep(1, 0.9, u);
    }) };
  });
  const pose = (t, air) => { for (const l of lanes) { l.m.visible = air > 0.001; if (l.m.visible) l.set(t, air); } };
  pose(0, 0.6);
  return {
    object: group, bounds, setColor(h) { ctx.mat.setColor(skin, h); },
    update(t, state) { pose(t, state.params.air ?? 0.6); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
