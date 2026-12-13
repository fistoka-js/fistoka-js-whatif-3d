// skin_layers: a block cut out of the skin: epidermis, dermis and fat with wavy borders, and on the front cut face a hair
// with its follicle, oil gland and small muscle, a sweat gland with its duct, blood vessels and nerves. skin "palm" is the
// thick hairless skin of the hand, with ridges. Exports: meta, build(params, ctx).
// goosebumps raises the hairs: each turns round the point where it leaves the skin, pulled upright by its muscle. sweat fills
// the ducts and grows drops on the pores. All movement is a pure function of t and the two numbers.
// What lies where: OpenStax Anatomy and Physiology 2e, section 5.1, and Wikimedia "Human skin structure.svg"; the muscle and the
// raised hair: Wikipedia "Arrector pili muscle"; the oil gland in the angle between that muscle and the follicle: Gray's Anatomy
// 1918, p. 1069 (copy: theodora.com/anatomy/the_common_integument.html); coil, duct and pore: Wikipedia "Eccrine sweat gland".
// Palm: two rows of papillae per ridge with the duct between them: Gray's, same page; the duct in a peg under the ridge: anatomyatlases.org,
// Microscopic Anatomy, plate 6.123; touch sensors in papillae of hairless skin, bare nerve endings also in hairy skin: PMC3508902.
// Sizes are drawn by eye (the epidermis and the hairs far thicker than in life).

import * as THREE from 'three';
import { smoothstep, hash, noise3 } from './lib/noise.js';
import { smin, egg, slope, solidMesh, toGeo } from './lib/solidMesh.js';
import { sweep, tube, merge } from './lib/sweep.js';
import { detailMap } from './lib/detailMap.js';

export const meta = {
  name: 'skin_layers',
  summary: 'A block of skin cut open: epidermis, dermis, fat, hair, sweat gland, vessels, nerves; goosebumps and sweat.',
  notes: 'Top to bottom: epidermis (skin colour), pink dermis, yellow fat. The cut face with the organs faces the viewer.',
  tags: ['body', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: '#e8b08c', doc: 'skin tone (epidermis)' },
    skin: { type: 'enum', values: ['hairy', 'palm'], default: 'hairy', doc: 'hairy body skin, or thick ridged palm skin without hair' },
  },
  animatable: {
    goosebumps: { min: 0, max: 1, default: 0, doc: 'hairy only: 0 hairs lie flat, 1 hairs stand up on bumps' },
    sweat: { min: 0, max: 1, default: 0.2, doc: '0 dry, 1 big drops on the pores' },
  },
};

const X = 1, Z = 0.7, LOW = -0.85;                                // half width, half depth and underside of the block
const HAIRS = [[-0.3, Z], [0.02, 0.2], [-0.72, 0.12], [0.62, -0.18], [-0.28, -0.42], [0.3, -0.5], [-0.85, -0.5]];   // [x, z]; the first lies on the cut face
const PORES = { hairy: [[0.52, Z - 0.015], [-0.55, 0.42], [0.36, 0.1], [-0.02, -0.22], [0.82, 0.3]], palm: [[0.52, Z - 0.015], [-0.3, Z - 0.015], [-0.6, 0.28], [-0.12, 0.42], [0.12, 0], [0.6, 0.14], [0.36, -0.28], [-0.36, -0.14], [-0.84, -0.14]] };      // palm: on the rows of its grid
// Palm skin: ridge = 1 along the top of every ridge, -1 in the grooves. Each palm pore moves to the nearest ridge top.
const bow = z => 1.2 * Math.sin(2.2 * z), ridge = (x, z) => Math.sin(26 * x + bow(z));
for (const p of PORES.palm) p[0] = ((Math.round((26 * p[0] + bow(p[1])) / (2 * Math.PI) - 0.25) + 0.25) * 2 * Math.PI - bow(p[1])) / 26;

// The pictures repeat round the block, so both patterns below start again after nx cells across and ny up: no seam.
// Distances to the nearest and second nearest cell centre, for fat lobes and the fine furrows of the skin.
function cells(x, y, seed, nx, ny) {
  const ix = Math.floor(x), iy = Math.floor(y); let a = 9, b = 9, id = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
    const k = ((ix + i + nx) % nx) * 37.7 + ((iy + j + ny) % ny) * 91.3 + seed, d = Math.hypot(ix + i + 0.15 + 0.7 * hash(k) - x, iy + j + 0.15 + 0.7 * hash(k + 5.5) - y);
    if (d < a) { b = a; a = d; id = k; } else if (d < b) b = d;
  }
  return [a, b, hash(id + 2)];
}
// noise3 at a whole z, repeating.
function noise(seed, x, y, z, nx, ny) {
  const ix = Math.floor(x), iy = Math.floor(y), u = smoothstep(0, 1, x - ix), v = smoothstep(0, 1, y - iy);
  const g = (a, b) => hash(seed * 977 + (ix + a) % nx + ((iy + b) % ny) * 57 + z * 131), low = g(0, 0) + (g(1, 0) - g(0, 0)) * u;
  return low + (g(0, 1) + (g(1, 1) - g(0, 1)) * u - low) * v;
}
const TEX = 256;
const fatPaint = (i, j) => { const [a, b, h] = cells(i / TEX * 9, j / TEX * 5, 3, 9, 5), e = smoothstep(0.02, 0.3, b - a); return [0.8 + 0.2 * e + 0.04 * h, 0.66 + 0.3 * e + 0.06 * h, 0.4 + 0.34 * e + 0.1 * h, 9 * Math.sqrt(e) - 5 * a]; };
const dermisPaint = (i, j) => { const u = i / TEX, v = j / TEX, n = noise(5, u * 26 + 3 * noise(1, u * 5, v * 5, 0, 5, 5), v * 70, 0, 26, 70), m = noise(8, u * 6, v * 5, 2, 6, 5); return [0.92 + 0.08 * m + 0.05 * n, 0.8 + 0.13 * m + 0.1 * n, 0.8 + 0.12 * m + 0.1 * n, 1.4 * n]; };
const edgePaint = (i, j) => { const [a, b] = cells(i / TEX * 36, j / TEX * 44, 11, 36, 44), e = smoothstep(0, 0.25, b - a), n = smoothstep(0.3, 0.16, a); return [0.88 + 0.1 * e - 0.1 * n, 0.82 + 0.14 * e - 0.16 * n, 0.8 + 0.16 * e - 0.12 * n, e]; };      // small flat cells
const topPaint = palm => (i, j) => {
  const u = i / TEX, v = j / TEX, [a, b] = cells(u * 17, v * 12, 7, 17, 12), e = palm ? 1 : smoothstep(0, 0.22, b - a), m = noise3(4, u * 9, v * 7, 0);
  return [0.9 + 0.06 * e + 0.06 * m, 0.84 + 0.1 * e + 0.08 * m, 0.82 + 0.12 * e + 0.08 * m, 2.6 * e];
};

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, group = new THREE.Group(), palm = params.skin === 'palm';
  const solid = (color, rough = 0.5, rim = 0.2) => keep(ctx.mat.solid(color, { rough, rim }));
  const add = (geo, mat, parent = group) => { const m = new THREE.Mesh(keep(geo), mat); parent.add(m); return m; };
  const textured = (color, paint, rough, strength) => { const p = detailMap(THREE, TEX, TEX, paint, strength), m = solid(color, rough, 0.12); m.map = m.emissiveMap = keep(p.map); m.normalMap = keep(p.normalMap); return m; };
  const hairs = palm ? [] : HAIRS, pores = PORES[params.skin];
  // The three borders. goose lifts a bump round every hair.
  const topAt = (x, z, goose) => {
    let y = 0.62 + 0.012 * Math.sin(3 * x + 1) * Math.cos(4 * z) + (palm ? 0.028 * ridge(x, z) : 0);
    for (const [hx, hz] of hairs) { const r2 = (x - hx) ** 2 + (z - hz) ** 2; y += 0.1 * goose * Math.exp(-r2 / 0.018) - 0.035 * Math.exp(-r2 / 0.0022); }
    for (const [px, pz] of pores) y -= 0.02 * Math.exp(-((x - px) ** 2 + (z - pz) ** 2) / 0.0009);
    return y;
  };
  // Palm: a deep peg of epidermis under each ridge, where the sweat duct comes in, a shallow one under each groove, and between
  // them the dermis reaches up in two rows of papillae per ridge.
  const underAt = (x, z) => (palm ? 0.39 - 0.12 * ridge(x, z) ** 2 - 0.025 * ridge(x, z) : 0.47 + 0.036 * ridge(x, z)) +0.014 * Math.sin(11 * x + 2) * Math.cos(17 * z);
  const fatAt = (x, z) => -0.36 + 0.05 * Math.sin(4.3 * x + 0.7 + z) + 0.028 * Math.sin(9.5 * x + 3 * z);

  const epi = textured(ctx.color(params.color), topPaint(palm), 0.55, 1); epi.vertexColors = true;
  const NX = palm ? 100 : 50, NZ = palm ? 10 : 25, at =(i, n, h) => (i / n * 2 - 1) * h;
  // The top, as a grid, and the epidermis on the four cut sides, darker at its base. Both follow the goosebumps.
  const grid = new THREE.BufferGeometry(), idx = [], uv = [], white = [];
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) { uv.push(i / NX, j / NZ); white.push(1, 1, 1); }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { const a = i * (NZ + 1) + j, b = a + NZ + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  grid.setIndex(idx);
  for (const [k, a, n] of [['position', new Array(uv.length * 1.5).fill(0), 3], ['normal', new Array(uv.length * 1.5).fill(0), 3], ['uv', uv, 2], ['color', white, 3]]) grid.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  const top = add(grid, epi);
  // Walk once round the block, anticlockwise from above, at the same points as the edge of the top: [x, z, nx, nz].
  const round = [];
  for (let i = 0; i <= NX; i++) round.push([at(i, NX, X), Z, 0, 1]);
  for (let j = NZ; j >= 0; j--) round.push([X, at(j, NZ, Z), 1, 0]);
  for (let i = NX; i >= 0; i--) round.push([at(i, NX, X), -Z, 0, -1]);
  for (let j = 0; j <= NZ; j++) round.push([-X, at(j, NZ, Z), -1, 0]);
  // One layer of the sides between two borders, in rows; shades = colour factor of each row, bottom to top.
  function band(low, high, shades) {
    const rows = shades.length, pos = [], nor = [], tex = [], col = [], ix = []; let run = 0;
    round.forEach(([x, z, nx, nz], k) => {
      if (k) run += Math.hypot(x - round[k - 1][0], z - round[k - 1][1]);
      for (let r = 0; r < rows; r++) {
        const y = low(x, z) + (high(x, z) - low(x, z)) * r / (rows - 1);
        pos.push(x, y, z); nor.push(nx, 0, nz); tex.push(run / 2, y / 1.1); col.push(...shades[r]);
        if (k && r && (round[k - 1][2] === nx)) { const a = (k - 1) * rows + r - 1, b = k * rows + r - 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
      }
    });
    const g = new THREE.BufferGeometry();
    for (const [n, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', tex, 2], ['color', col, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    g.setIndex(ix); return g;
  }
  const one = [1, 1, 1], sideShades = [[0.66, 0.46, 0.46], [0.84, 0.62, 0.6], [0.95, 0.8, 0.76], [1.05, 1, 0.97], [1.08, 1.06, 1.04]];
  const edge = textured(ctx.color(params.color), edgePaint, 0.6, 0.6); edge.vertexColors = true;
  const rim = add(band(underAt, (x, z) => topAt(x, z, 0), sideShades), edge);
  const dermis = textured(0xf0b0a6, dermisPaint, 0.6, 1), fat = textured(0xffe9a8, fatPaint, 0.42, 0.8);
  add(band(fatAt, underAt, [one, one]), dermis); add(band(() => LOW, fatAt, [one, one]), fat);
  // The underside: a fan that uses the same points as the foot of the sides.
  const foot = new THREE.BufferGeometry(), ring = [[0, 0], ...round], fan = [];
  for (let k = 1; k < round.length; k++) fan.push(0, k + 1, k);
  foot.setAttribute('position', new THREE.Float32BufferAttribute(ring.flatMap(([x, z]) => [x, LOW, z]), 3)); foot.setAttribute('normal', new THREE.Float32BufferAttribute(ring.flatMap(() => [0, -1, 0]), 3));
  foot.setAttribute('uv', new THREE.Float32BufferAttribute(ring.flatMap(([x, z]) => [x / 2, z / 1.1]), 2)); foot.setIndex(fan); add(foot, fat);

  // --- On the cut face: everything lies half sunk in it, around z = Z. ---
  const red = solid(0xc9303c, 0.35), blue = solid(0x4a64cc, 0.35), yellow = solid(0xf3cf55, 0.45), brown = solid(0x4a2c1c, 0.4, 0.3), sheath = solid(0xcf7d70, 0.5), cream = solid(0xf3dca8, 0.45, 0.25), muscle = solid(0xb8433f, 0.45);
  const V3 = (a, b, k) => a.map((v, q) => v + (b[q] - v) * k);
  // A hair drawn upright, leaving the skin at 0; lean turns it round that point.
  const hairGeo = deep => { const s = sweep(THREE, 14, 6, u => 0.018 * Math.sqrt(Math.max(0, 1 - u ** 3)) + 0.001, true); s.set(u => { const y = -deep + (deep + 0.62) * u; return [-0.3 * Math.max(0, y) ** 2, y, 0]; }); return s.geo; };
  const follicles = [], LEAN = [0.62, 0.06], shaft = hairs.length && keep(hairGeo(0.06));
  hairs.forEach(([x, z], k) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); group.add(g); follicles.push(g);
    if (k) { g.add(new THREE.Mesh(shaft, brown)); g.rotation.y = 0.5 * (hash(k) - 0.5); return; }
    const root = sweep(THREE, 24, 10, u => 0.05 + 0.045 * Math.exp(-(((u - 0.12) / 0.1) ** 2)) - 0.05 * Math.max(0, 1 - u / 0.05) ** 2 + 0.012 * Math.max(0, (u - 0.9) / 0.1), true);
    root.set(u => [0, -0.86 + 0.84 * u, -0.012]); add(root.geo, sheath, g);
    const hair = add(hairGeo(0.74), brown, g); hair.position.z = 0.045;
    add(new THREE.SphereGeometry(0.045, 14, 10).scale(1, 1.2, 1).translate(0, -0.765, 0.05), red, g);       // blood-fed papilla in the bulb
    const lobes = [[-0.055, -0.4, 0, 0.064], [-0.09, -0.355, 0.01, 0.058], [-0.122, -0.318, 0.01, 0.05], [-0.05, -0.32, 0, 0.044]];      // between the muscle and the follicle
    const gland = (px, py, pz) => lobes.reduce((d, [lx, ly, lz, r]) => smin(d, egg(px, py, pz, [lx, ly, lz], [r, r, r * 0.9]), 0.02), 9);
    add(toGeo(THREE, solidMesh(gland, [-0.24, -0.54, -0.1], [0.06, -0.2, 0.12], 0.025).skin, { normal: p => slope(gland, p, 0.005) }), cream, g);     // oil gland
  });
  const pull = hairs.length && sweep(THREE, 16, 8, () => 0.03); if (pull) add(pull.geo, muscle);
  const feed = hairs.length && sweep(THREE, 16, 6, u => 0.016 + 0.004 * u); if (feed) add(feed.geo, red);       // the vessel from the right-hand artery to the papilla

  // Sweat glands: a tangled coil at the foot of the dermis, a wavy duct, a corkscrew through the epidermis, a pore.
  const ducts = pores.filter(p => p[1] > 0.6).map(([x, z], k) => {
    const yc = -0.27, knot = [], R = 0.115;
    // The phases, and the angle where the coil starts and ends (2.95), are chosen so that no bend is tighter than the tube is thick.
    for (let i = 0; i <= 60; i++) { const a = 2.95 + i / 60 * 2 * Math.PI; knot.push([x + R * Math.sin(3 * a + 2.3) * (0.9 - 0.1 * Math.cos(5 * a)), yc + R * Math.cos(4 * a) * (0.9 - 0.1 * Math.sin(3 * a)), z + 0.05 + 0.04 * Math.sin(7 * a + 0.7)]); }
    // On its way up the duct comes forward, so that it passes in front of the thin vessels and never sinks into the cut face.
    const y1 = underAt(x, z) - (palm ? 0 : 0.06), y2 = palm ? topAt(x, z, 0) - 0.004 : topAt(x, Z, 0), fwd = palm ? 0.03 : 0.031;
    for (let i = 1; i <= 16; i++) { const v = i / 16; knot.push([x + 0.035 * Math.sin(v * 9) * (1 - v), yc + R + (y1 - yc - R) * v, z + 0.005 + (fwd - 0.005) * v]); }
    for (let i = 1, turn = 0; i <= 32; i++) {                      // hairy: two round turns that start a little lower, as its epidermis is thin; they ease in and out
      const v = i / 32, a = v * 6 * Math.PI, m = v - 1 / 64, out = smoothstep(0.65, 1, v);
      turn += 4 * Math.PI / 0.65 / 32 * smoothstep(0, 0.35, m) * (1 - smoothstep(0.65, 1, m));
      knot.push(palm ? [x + 0.022 * Math.sin(a) * (1 - v) * smoothstep(0, 0.5, v), y1 + (y2 - y1) * v, z + 0.02 + 0.01 * Math.cos(a)] : [x + 0.02 * (1 - Math.cos(turn)), y1 + (y2 - y1) * v, z + fwd - 0.016 * out - 0.02 * Math.sin(turn)]);
    }
    // Rings at even steps of length plus bending: more of them in the turns. path: [point, share of the length] per ring.
    const fine = new THREE.CatmullRomCurve3(knot.map(p => new THREE.Vector3(...p))).getPoints(2000), steps = fine.slice(1).map((p, i) => p.clone().sub(fine[i])), len = [0], cost = [0], n = palm ? 130 : 160;
    steps.forEach((d, i) => { const l = d.length(); len.push(len[i] + l); cost.push(cost[i] + l + (i ? 0.045 * d.angleTo(steps[i - 1]) : 0)); });
    const path = Array.from({ length: n + 1 }, (_, i) => { const q = i < n ? cost.findIndex(c => c >= i / n * cost[2000]) : 2000; return [fine[q].toArray(), len[q] / len[2000]]; }), s = sweep(THREE, n, 5, () => 0.02);
    add(s.geo, solid(0x6fb3c9, 0.35, 0.3)); return { s, at: u => path[Math.round(u * n)], k };
  });
  const dropGeo = keep(new THREE.SphereGeometry(1, 14, 8)), water = solid(0xa8dcf2, 0.08, 0.7);
  const drops = pores.map(() => { const m = new THREE.Mesh(dropGeo, water); group.add(m); return m; });

  // Vessels: a thick pair in the fat, branches up to a thin pair under the epidermis, and small loops into its folds.
  const f = Z + 0.004, reds = [], blues = [], line = (list, pts, r0, r1 = r0, n = 12) => list.push(tube(THREE, pts, r0, r1, n, n > 15 ? 7 : 5));
  line(reds, [[-0.99, -0.55, f - 0.03], [-0.5, -0.6, f], [0, -0.54, f], [0.5, -0.6, f], [0.99, -0.55, f - 0.03]], 0.036, 0.036, 28);
  line(blues, [[-0.99, -0.67, f - 0.03], [-0.5, -0.71, f], [0, -0.66, f], [0.5, -0.72, f], [0.99, -0.67, f - 0.03]], 0.043, 0.043, 28);
  const yp = palm ? 0.17 : 0.32;
  const thinRed = [[-0.99, yp, f - 0.02], [-0.6, yp + 0.025, f - 0.01], [-0.1, yp - 0.02, f - 0.01], [0.4, yp + 0.02, f - 0.01], [0.99, yp, f - 0.02]];
  const thinBlue = [[-0.99, yp - 0.05, f - 0.02], [-0.6, yp - 0.03, f - 0.01], [-0.1, yp - 0.07, f - 0.01], [0.4, yp - 0.03, f - 0.01], [0.99, yp - 0.05, f - 0.02]];
  line(reds, thinRed, 0.015, 0.015, 20); line(blues, thinBlue, 0.017, 0.017, 20);
  const middle = pts => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))).getPoints(400); return x => c.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).y; };      // the height of a vessel at x
  const redAt = middle(thinRed), blueAt = middle(thinBlue);
  for (const x of [-0.62, 0.22]) { line(reds, [[x, -0.58, f], [x + 0.05, -0.3, f], [x - 0.01, 0, f], [x + 0.03, redAt(x + 0.03), f - 0.01]], 0.024, 0.015); line(blues, [[x + 0.1, -0.69, f], [x + 0.13, -0.35, f], [x + 0.08, 0, f], [x + 0.1, blueAt(x + 0.1), f - 0.01]], 0.027, 0.017); }
  const highest = (x, n, step) => Array.from({ length: n }, (_, q) => x + q * step).reduce((a, b) => (underAt(b, Z) > underAt(a, Z) ? b : a));
  const peaks = Array.from({ length: 16 }, (_, k) => (palm ? highest(((k - 7) * Math.PI - bow(Z)) / 26 - 0.02, 9, 0.005) : highest(-0.9 + k * 0.12, 6, 0.02))), sx = palm ? peaks[14] : 0.86;      // palm: one per papilla
  for (const peak of peaks) {
    const y = underAt(peak, Z) - 0.035, n = palm ? 6 : 8;
    if ((palm ? peak === sx : pores.some(p => p[1] > 0.6 && Math.abs(peak - p[0]) < 0.06)) || (!palm && Math.abs(peak + 0.27) < 0.1) || peak > 0.95) continue;      // room for the ducts, the touch sensor and the hair
    line(reds, [[peak - 0.022, redAt(peak - 0.022), f - 0.008], [peak - 0.02, y - 0.02, f], [peak, y, f]], 0.008, 0.007, n); line(blues, [[peak, y, f], [peak + 0.02, y - 0.02, f], [peak + 0.024, blueAt(peak + 0.024), f - 0.008]], 0.007, 0.008, n);
  }
  add(merge(THREE, reds), red); add(merge(THREE, blues), blue);
  // Nerves: a stem in the fat, a thread to a pressure sensor (onion-like, deep) and one that rises to the epidermis. In the palm
  // it ends in a touch sensor (Meissner corpuscle) inside a papilla of the dermis; hairy skin has no such sensors, there it ends bare.
  const nx = [-0.84, 0.78], yt = underAt(sx, Z) - (palm ? 0.105 : 0.1), nerve = [];
  line(nerve, [[-0.99, -0.46, f - 0.02], [-0.4, -0.47, f], [0.3, -0.44, f], [0.99, -0.46, f - 0.02]], 0.02, 0.02, 20);
  line(nerve, [[-0.75, -0.46, f], [-0.8, -0.35, f], [nx[0], -0.2, f]], 0.013, 0.01); line(nerve, [[0.7, -0.45, f], [0.8, -0.2, f], [0.76, 0.1, f], [sx, yt, f]], 0.013, 0.008);
  if (!palm) for (const dx of [-0.02, 0.025, 0.07]) line(nerve, [[sx - 0.003, yt - 0.015, f], [sx + dx * 0.7, yt + 0.03, f], [sx + dx, underAt(sx + dx, Z) + 0.015, f]], 0.008, 0.002, 6);
  add(merge(THREE, nerve), yellow);
  const onion = [[0.085, 0.13, 0.03], [0.062, 0.1, 0.06], [0.036, 0.065, 0.085], [0.014, 0.04, 0.1]].map(([a, b, z]) => new THREE.SphereGeometry(1, 16, 8).scale(a, b, 0.03).translate(nx[0], -0.09, Z + z - 0.02));
  add(merge(THREE, onion.filter((_, i) => !(i % 2))), cream); add(merge(THREE, onion.filter((_, i) => i % 2)), solid(0xd9a95f, 0.45));
  if (palm) add(merge(THREE, [0, 1, 2, 3].map(i => new THREE.SphereGeometry(1, 10, 6).scale(0.026 - 0.003 * Math.abs(i - 1.5), 0.015, 0.026).translate(sx, yt + i * 0.021, Z))), solid(0xf0b040, 0.45));

  let wasGoose = null;
  function raise(goose) {
    if (goose === wasGoose) return; wasGoose = goose;
    const p = grid.attributes.position, q = rim.geometry.attributes.position, rows = sideShades.length;
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) { const x = at(i, NX, X), z = at(j, NZ, Z); p.setXYZ(i * (NZ + 1) + j, x, topAt(x, z, goose), z); }
    round.forEach(([x, z], k) => { const a = underAt(x, z), b = topAt(x, z, goose); for (let r = 0; r < rows; r++) q.setY(k * rows + r, a + (b - a) * r / (rows - 1)); });
    p.needsUpdate = q.needsUpdate = true; grid.computeVertexNormals();
    for (const g of [grid, rim.geometry]) { g.computeBoundingBox(); g.computeBoundingSphere(); }
    const lean = LEAN[0] + (LEAN[1] - LEAN[0]) * goose;
    follicles.forEach((g, k) => { g.position.y = topAt(hairs[k][0], hairs[k][1], goose) + 0.012; g.rotation.z = lean; });
    if (pull) {                                                  // from low on the follicle to just under the epidermis; thicker as it shortens
      const o = follicles[0].position, d = -0.62, a = [o.x - d * Math.sin(lean) - 0.045, o.y + d * Math.cos(lean), Z + 0.012], b = [-0.86, underAt(-0.86, Z) - 0.06, Z], L = Math.hypot(a[0] - b[0], a[1] - b[1]);
      pull.set(u => V3(a, b, u), u => 0.034 * Math.sqrt(0.62 / L) * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.76 * u))));
      // The feeding vessel: one end stays in the artery, the other follows the bulb and enters it from below.
      const on = (y, z) => [o.x - y * Math.sin(lean), o.y + y * Math.cos(lean), Z + z], A = [0.252, -0.19, Z + 0.004], below = on(-0.9, 0.03), end = on(-0.78, 0.07), mid = V3(A, below, 0.5); mid[1] -= 0.25 * (A[0] - below[0]);
      feed.set(u => { const p = V3(A, mid, u), q = V3(mid, below, u), r = V3(below, end, u); return V3(V3(p, q, u), V3(q, r, u), u); });
    }
  }
  function perspire(t, sweat) {
    const fade = palm ? [0.93, 1] : [0.85, 0.93];                 // the bulges of sweat die out before the pore, in hairy skin before the tight corkscrew; smaller in the coil
    const width = (u, k) => 0.0185 * (1 - 0.35 * smoothstep(0.75, 0.95, u)) * (1 + (0.25 + 0.3 * smoothstep(0.72, 0.82, u)) * sweat * Math.max(0, Math.sin(2 * Math.PI * (u * 7 - t * 0.8 + k * 0.4))) ** 2 * smoothstep(0, 0.05, u) * (1 - smoothstep(...fade, u)));
    for (const { s, at, k } of ducts) s.set(u => at(u)[0], u => width(at(u)[1], k));
    drops.forEach((m, k) => {
      const r = 0.085 * Math.sqrt(sweat) * (0.75 + 0.25 * hash(k + 3)) * (1 + 0.05 * Math.sin(2.4 * t + k));
      m.visible = r > 0.004; m.scale.set(r, r * 0.72, r); m.position.set(pores[k][0], topAt(pores[k][0], pores[k][1], wasGoose) + r * 0.36, Math.min(pores[k][1], Z - r));      // not over the edge
    });
  }
  const pose = (t, goose, sweat) => { raise(goose); perspire(t, sweat); }, bounds = new THREE.Box3();
  for (const g of [1, 0]) { pose(0, g, 1); group.updateMatrixWorld(true); bounds.union(new THREE.Box3().setFromObject(group)); }
  bounds.max.y += 0.01;                                           // the drops swell a little over time
  pose(0, 0, 0.2);
  return {
    object: group, bounds, setColor(h) { ctx.mat.setColor(top, h); ctx.mat.setColor(rim, h); },
    setGlow(v) { ctx.mat.setGlow(group, 0.4 * v); },                // the engine's full glow would bleach the painted layers
    update(t, state) { const c = v => Math.min(1, Math.max(0, v)); pose(t, palm ? 0 : c(state.params.goosebumps ?? 0), c(state.params.sweat ?? 0.2)); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
