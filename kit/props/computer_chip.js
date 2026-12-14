// Prop: computer_chip. Processor package (lid, die, substrate, contacts), black chip with legs (dual in-line or square package),
// bare die, wafer, and a transistor close-up (a switch that conducts only while its gate is on). Optional circuit board beneath.
// Animate activity 0..1 (pulses run along the traces, blocks of the die light up), layers 0..1 (pulls the package apart in order:
// contacts, substrate, die, thermal paste, lid; or lifts the top half of the black chip off its die and wire bonds), gate 0..1.
// Exports: meta, build(params, ctx). Stands on the floor. No brand names, logos or real part numbers (the digits are made up).
// Sources (checked this session by fetching and reading the Wikipedia pages named; "by eye" = not sourced):
//  - Dual in-line package: lead pitch 2.54 mm, row spacing 7.62 mm (300 mil, JEDEC MS-001 "narrow"), leads leave the long sides and bend down
//    (Wikipedia "Dual in-line package", read). Body 19.2 x 6.4 mm and the paddle, die and wire-bond layout inside: by eye.
//  - Quad flat package: gull-wing leads on four sides, pitches 0.4-1.0 mm incl. 0.8, bodies 5-28 mm, 1.0-1.4 mm thick for thin ones
//    (Wikipedia "Quad flat package", read). The 0.8 mm pitch, 11 leads a side and the inside layout: by eye.
//  - Wafer: 300 mm diameter, 775 um thick, a single small notch for orientation at 200 mm and above, square or rectangular dies
//    (Wikipedia "Wafer (electronics)", read). Size of the notch, edge strip left empty and the thickness (0.018 units, about 3.5x the true 0.0052 at 1 unit = 150 mm, for visibility): by eye.
//  - MOSFET: p-type body, n+ source and drain, thin oxide between gate and body, a positive gate voltage above threshold draws electrons into an
//    inversion channel at the oxide surface joining source and drain; electrons run source to drain, conventional current drain to source
//    (Wikipedia "MOSFET", first half read). Colours and the drawn depth of the wells: by eye.
//  - Flip chip: die mounted face down on a substrate (organic substrates), underfill (Wikipedia "Flip chip", read). A processor lid (heat spreader)
//    over the die with thermal interface material between them: Wikipedia "Heat spreader" and "Thermal interface material" were read but only
//    say a spreader/TIM sit between heat source and sink; the exact order contacts, substrate, die, paste, lid is the common stack, not
//    stated as such on those pages. Capacitors beside the die, pins or pads below: by eye.

import * as THREE from 'three';
import { kit } from './lib/machines.js';
import { slab, rbox2, merge, place, bar, hash, smooth, rasterTraces, patternTex, mapTex, glowHook, digitsOn } from './lib/chipParts.js';
import { tightBounds } from './lib/evenSkin.js';

const COLORS = { processor: '#2f8a5a', dip: '#8d9096', quad: '#8d9096', die: '#d5dbe8', wafer: '#d5dbe8', transistor: '#cdb892' };
export const meta = {
  name: 'computer_chip',
  summary: 'A computer chip: processor package, black chip with legs, bare die, wafer or transistor close-up; layers pull it apart.',
  notes: 'layers 1 splits processor into lid, paste, die, base and contacts, or lifts the top half off dip and quad. activity: signals run. gate (transistor only): 0 off, 1 on. Lies flat: show it from above (wafer and transistor face the viewer).',
  tags: ['machine', 'tech', 'computer', 'science'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'package, body or silicon colour' },
    kind: { type: 'enum', values: ['processor', 'dip', 'quad', 'die', 'wafer', 'transistor'], default: 'processor', doc: 'which chip; dip = in-line legs, quad = legs on four sides' },
    contacts: { type: 'enum', values: ['pads', 'pins'], default: 'pads', doc: 'processor only: contacts underneath' },
    board: { type: 'bool', default: false, doc: 'processor, dip, quad: on a piece of circuit board' },
  },
  ownColor: p => COLORS[p.kind] || COLORS.processor,
  animatable: {
    activity: { min: 0, max: 1, default: 0.6, doc: 'signal pulses run along traces, die blocks light up (0 = idle)' },
    layers: { min: 0, max: 1, default: 0, doc: 'pull the package apart in order (processor, dip, quad)' },
    gate: { min: 0, max: 1, default: 1, doc: 'transistor only: 0 off (no current), 1 on (current flows)' },
  },
};

// ---------------------------------------------------------------- painted surfaces
// A die floor plan (4 cores, shared cache, memory controller, accelerator grid, I/O, pad ring) at (u, v) in 0..1. Writes
// o = [r, g, b, height, pulseMask, blockId, subId]. n is the texture size (for pixel-sized speckle).
const CORES = [0, 1, 2, 3].map(i => [0.06 + i * 0.22, 0.6, 0.26 + i * 0.22, 0.94, 'core', i]);
const BLOCKS = [...CORES, [0.06, 0.4, 0.94, 0.57, 'sram', 4], [0.06, 0.08, 0.36, 0.37, 'logic', 5], [0.38, 0.08, 0.72, 0.37, 'grid', 6], [0.74, 0.08, 0.94, 0.37, 'logic', 7]];
function dieAt(u, v, n, o) {
  const e = Math.min(u, v, 1 - u, 1 - v), px = Math.floor(u * n / 2), py = Math.floor(v * n / 2);
  o[0] = 0.13; o[1] = 0.15; o[2] = 0.22; o[3] = 0; o[4] = 0; o[5] = 0; o[6] = 0;
  if (e < 0.05) {
    const a = Math.min(u, 1 - u) < Math.min(v, 1 - v) ? v : u, f = (a / 0.04) % 1;
    if (e > 0.012 && e < 0.04 && a > 0.06 && a < 0.94 && f > 0.18 && f < 0.82) { o[0] = 0.85; o[1] = 0.66; o[2] = 0.28; o[3] = 1.2; }
    else if (e > 0.044) { o[0] = 0.5; o[1] = 0.5; o[2] = 0.45; o[3] = 0.6; }
    return o;
  }
  for (const [x0, y0, x1, y1, type, id] of BLOCKS) {
    if (u < x0 || u > x1 || v < y0 || v > y1) continue;
    const bu = (u - x0) / (x1 - x0), bv = (v - y0) / (y1 - y0), sp = hash(px, py * 7 + id), t = type === 'core' ? (bu < 0.6 ? 'logic' : bv > 0.5 ? 'sram' : 'grid') : type;
    o[5] = (id + 1) / 9; o[6] = hash(id, t === 'sram' ? 3 : t === 'grid' ? 5 : 1); o[3] = 0.5;
    if (t === 'logic') { const k = 0.75 + 0.5 * sp; o[0] = 0.26 * k; o[1] = 0.33 * k; o[2] = 0.5 * k; o[4] = 1; }
    else if (t === 'sram') { const s = Math.floor(u * n / 3) % 2; o[0] = 0.42 * (0.7 + 0.3 * s); o[1] = 0.3 * (0.7 + 0.3 * s); o[2] = 0.55 * (0.7 + 0.3 * s); o[3] = 0.6 * s; o[4] = 0.7; o[6] = hash(Math.floor(v * 24), id) * 0.8 + 0.2; }
    else { const cx = Math.floor(bu * 6), cy = Math.floor(bv * 3), fx = (bu * 6) % 1, fy = (bv * 3) % 1, on = fx > 0.1 && fx < 0.9 && fy > 0.12 && fy < 0.88; o[0] = on ? 0.2 : 0.1; o[1] = on ? 0.5 : 0.2; o[2] = on ? 0.55 : 0.25; o[4] = on ? 1 : 0; o[6] = hash(cx, cy + 9 * id); o[3] = on ? 0.8 : 0; o[5] = (hash(cx, cy) * 0.8 + 0.1); }
    return o;
  }
  return o;
}
// Colour/normal map and glow pattern of a die, n x n.
function dieTextures(n) {
  const o = [0, 0, 0, 0, 0, 0, 0], col = new Float32Array(n * n * 4), pat = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { dieAt((i + 0.5) / n, (j + 0.5) / n, n, o); const q = j * n + i; col.set(o.slice(0, 4), q * 4); pat[q * 3] = o[4]; pat[q * 3 + 1] = o[5]; pat[q * 3 + 2] = o[6]; }
  const m = mapTex(n, n, (i, j) => { const q = (j * n + i) * 4; return [col[q], col[q + 1], col[q + 2], col[q + 3]]; }, 1.2);
  return { ...m, pat: patternTex(n, n, (i, j) => { const q = (j * n + i) * 3; return [pat[q], pat[q + 1], pat[q + 2]]; }) };
}
// Wafer face: a grid of dies (only whole ones inside the edge strip), each with a tiny floor plan. u, v over the square holding the disc.
function waferTextures(n) {
  const o = [0, 0, 0, 0, 0, 0, 0], col = new Float32Array(n * n * 4), pat = new Float32Array(n * n * 3), PW = 0.105, PH = 0.13, GAP = 0.007;
  const ok = (a, b) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([cx, cy]) => Math.hypot(a * PW + cx * (PW - GAP) / 2, b * PH + cy * (PH - GAP) / 2) < 0.965);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * 2, y = ((j + 0.5) / n - 0.5) * 2, a = Math.round(x / PW), b = Math.round(y / PH), fx = (x - a * PW) / (PW - GAP) + 0.5, fy = (y - b * PH) / (PH - GAP) + 0.5, q = j * n + i;
    if (Math.hypot(x, y) > 1) { col.set([0.6, 0.6, 0.64, 0], q * 4); continue; }
    if (fx < 0 || fx > 1 || fy < 0 || fy > 1) { col.set(ok(a, b) ? [0.04, 0.04, 0.06, -0.6] : [0.74, 0.76, 0.8, 0], q * 4); continue; }
    if (!ok(a, b)) { col.set([0.74, 0.76, 0.8, 0], q * 4); continue; }
    dieAt(fx, fy, n / 4, o); { const l = Math.min(1, (0.3 * o[0] + 0.5 * o[1] + 0.2 * o[2]) * 1.7 + 0.12), g = hash(a, b) * 0.6; col.set([l * (0.62 - 0.2 * g), l * (0.66 + 0.3 * g), l * (1.0 - 0.12 * g), o[3]], q * 4); } pat[q * 3] = o[4]; pat[q * 3 + 1] = hash(a, b); pat[q * 3 + 2] = o[6] * 0.5 + 0.5 * o[5];
  }
  const m = mapTex(n, n, (i, j) => { const q = (j * n + i) * 4; return [col[q], col[q + 1], col[q + 2], col[q + 3]]; }, 1);
  return { ...m, pat: patternTex(n, n, (i, j) => { const q = (j * n + i) * 3; return [pat[q], pat[q + 1], pat[q + 2]]; }) };
}

// A circuit board top: soldermask green with lighter covered traces, bare pads, holes, silkscreen outline. `routes` = traces from the chip outward.
function boardTextures(Bw, Bd, routes, pads, outline, holes) {
  const N = 1024, H = Math.round(N * Bd / Bw), uv = (x, z) => [x / Bw + 0.5, 0.5 - z / Bd];
  const lines = routes.map((r, i) => ({ pts: r.map(([x, z]) => uv(x, z)), ph: hash(i, 4) }));
  const discs = routes.map((r, i) => { const e = r[r.length - 1], [u, v] = uv(...e); return [u, v, 0.011, 1, hash(i, 4)]; });
  const R = rasterTraces(N, H, lines, 0.0038, discs);
  const spot = new Uint8Array(N * H), stamp = (x, z, rad, val) => { const [u, v] = uv(x, z), r = rad / Bw * N, cx = u * N, cy = v * H; for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(H - 1, Math.ceil(cy + r)); j++) for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(N - 1, Math.ceil(cx + r)); i++) if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) < r) spot[j * N + i] = Math.max(spot[j * N + i], val); };
  for (const [hx, hz] of holes) { stamp(hx, hz, 0.075, 2); stamp(hx, hz, 0.05, 3); }
  for (const [px, pz] of pads) stamp(px, pz, 0.016, 1);
  const m = mapTex(N, H, (i, j) => {
    const x = ((i + 0.5) / N - 0.5) * Bw, z = (0.5 - (j + 0.5) / H) * Bd, q = j * N + i, w = 0.9 + 0.1 * hash(i >> 1, j >> 1);
    let c = [0.05 * w, 0.32 * w, 0.2 * w], h = 0;
    if (R.mask[q] > 0.5) { c = [0.1, 0.5, 0.3]; h = 0.8; }
    const sp = spot[q]; if (sp === 1) { c = [0.82, 0.68, 0.32]; h = 1.4; } else if (sp === 2) c = [0.82, 0.68, 0.32]; else if (sp === 3) c = [0.04, 0.05, 0.05];
    for (const rc of outline) { const [cx, cz, w2, d2] = rc, ex = Math.abs(Math.abs(x - cx) - w2 / 2) < 0.006 && Math.abs(z - cz) < d2 / 2 + 0.006, ez = Math.abs(Math.abs(z - cz) - d2 / 2) < 0.006 && Math.abs(x - cx) < w2 / 2 + 0.006; if (ex || ez) { c = [0.9, 0.9, 0.85]; h = 0.4; } }
    return [...c, h];
  }, 1);
  return { ...m, pat: patternTex(N, H, (i, j) => { const q = j * N + i; return [R.mask[q], R.s[q], R.ph[q]]; }) };
}

// ---------------------------------------------------------------- build
export function build(params, ctx) {
  const kind = params.kind, k = kit(ctx), tex = [], object = new THREE.Group(), own = ctx.color(params.color ?? COLORS[kind]);
  const board = !!params.board && ['processor', 'dip', 'quad'].includes(kind), BT = 0.05, off = board ? BT : 0;
  const glows = [], layers = [], mesh = (g, m, name, x = 0, y = 0, z = 0, parent = object) => { const o = k.mesh(g, m, x, y, z, parent); o.name = name; return o; };
  const layer = (lift) => { const g = new THREE.Group(); object.add(g); layers.push({ g, lift }); return g; };
  const withMaps = (m, tx) => { m.map = tx.map; m.normalMap = tx.normalMap; tex.push(tx.map, tx.normalMap); if (tx.pat) tex.push(tx.pat); return m; };
  const dieSide = k.raw(new THREE.MeshStandardMaterial({ color: 0x59606d, roughness: 0.4, metalness: 0.6 }));
  const metal = (c, r = 0.3) => k.mat(c, { rough: r, metal: 0.9, rim: 0.08 });
  const gold = metal('#d6a93c', 0.28), silver = metal('#c7cad0', 0.32);
  const dieMat = (main, tx, tone) => {
    const m = new THREE.MeshPhysicalMaterial({ color: main ? own : new THREE.Color('#d5dbe8'), roughness: 0.28, metalness: 0.55, iridescence: 1, iridescenceIOR: 1.45, iridescenceThicknessRange: [250, 650], envMapIntensity: 1.1 });
    m.userData.main = main; k.raw(m); withMaps(m, tx); glows.push(glowHook(m, tx.pat, tone, 1, 3, 1.6)); return m;
  };
  const planar = (g, w, d, kk = 1) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / w + 0.5) * kk, (0.5 - p.getZ(i) / d) * kk); return g; };
  const ringGeo = (w, d, r, t, h) => {   // rounded square ring standing from y = 0 to h
    const rr = (x, y, ww, hh, rad, p) => { p.moveTo(x + rad, y); p.lineTo(x + ww - rad, y); p.absarc(x + ww - rad, y + rad, rad, -Math.PI / 2, 0); p.lineTo(x + ww, y + hh - rad); p.absarc(x + ww - rad, y + hh - rad, rad, 0, Math.PI / 2);
      p.lineTo(x + rad, y + hh); p.absarc(x + rad, y + hh - rad, rad, Math.PI / 2, Math.PI); p.lineTo(x, y + rad); p.absarc(x + rad, y + rad, rad, Math.PI, 1.5 * Math.PI); return p; };
    const s = rr(-w / 2, -d / 2, w, d, r, new THREE.Shape()); s.holes.push(rr(-w / 2 + t, -d / 2 + t, w - 2 * t, d - 2 * t, Math.max(0.002, r - t), new THREE.Path()));
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 3 }); g.rotateX(-Math.PI / 2); return planar(g, w, d);
  };
  const tube = (a, b, c, r, n = 6, rad = 4) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c)), n, r, rad);

  // ---- a piece of circuit board under the chip; routes fan out from `starts` [x, z, nx, nz] (nx, nz = outward unit vector)
  function makeBoard(Bw, Bd, starts, outline) {
    const routes = [], pads = [], holes = [[-Bw / 2 + 0.12, -Bd / 2 + 0.12], [Bw / 2 - 0.12, -Bd / 2 + 0.12], [-Bw / 2 + 0.12, Bd / 2 - 0.12], [Bw / 2 - 0.12, Bd / 2 - 0.12]];
    const sides = {};
    starts.forEach((s, i) => { const key = s[2] + ',' + s[3]; (sides[key] = sides[key] || []).push([s, i]); });
    for (const list of Object.values(sides)) list.forEach(([[x, z, nx, nz]], idx) => {
      const tx = -nz, tz = nx, a = 0.06 + 0.025 * (idx % 3), ext = Math.abs(nx) ? Bw / 2 - 0.1 : Bd / 2 - 0.1, step = 0.05 * (list.length > 12 ? 1.2 : 1.7), maxLat = (list.length - 1) / 2 * step, room = ext - ((x + nx * a) * nx + (z + nz * a) * nz) - 0.02, lat = (idx - (list.length - 1) / 2) * step * Math.min(1, Math.max(0, room) / maxLat);
      const p1 = [x + nx * a, z + nz * a], p2 = [p1[0] + nx * Math.abs(lat) + tx * lat, p1[1] + nz * Math.abs(lat) + tz * lat];
      const far = Math.abs(nx) ? Math.abs(p2[0]) : Math.abs(p2[1]), e = Math.max(0, ext - far);
      routes.push([[x, z], p1, p2, [p2[0] + nx * e, p2[1] + nz * e]]); pads.push([x, z]);
    });
    const tx = boardTextures(Bw, Bd, routes, pads, outline, holes), pcb = withMaps(k.mat('#ffffff', { rough: 0.42, rim: 0.05 }), tx);
    glows.push(glowHook(pcb, tx.pat, '#8ff6ff', 0, 2, 8));
    mesh(place(slab(Bw, Bd, BT, 0.04), 0, 0, 0), pcb, 'board');
    // small parts on the traces: chip resistors and capacitors, two electrolytic cans, a pin header
    const res = [], cap = [];
    routes.forEach((r, i) => { if (i % 4 !== 1) return; const [x, z] = r[1], ang = Math.atan2(r[2][1] - r[1][1], r[2][0] - r[1][0]);
      (i % 8 === 1 ? res : cap).push(place(new THREE.BoxGeometry(0.075, 0.018, 0.034), x + (r[2][0] - x) * 0.55, BT + 0.009, z + (r[2][1] - z) * 0.55, -ang)); });
    if (res.length) mesh(merge(res), k.mat('#16181c', { rough: 0.5, rim: 0.05 }), 'smd_resistor');
    if (cap.length) mesh(merge(cap), k.mat('#b08a55', { rough: 0.5, rim: 0.05 }), 'smd_capacitor');
    const cans = [place(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 20), -Bw / 2 + 0.3, BT + 0.06, Bd / 2 - 0.22), place(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 20), -Bw / 2 + 0.52, BT + 0.05, Bd / 2 - 0.2)];
    mesh(merge(cans), k.mat('#1c3d6e', { rough: 0.45, rim: 0.1 }), 'electrolytic');
    const tops = [place(new THREE.CylinderGeometry(0.06, 0.06, 0.004, 20), -Bw / 2 + 0.3, BT + 0.12, Bd / 2 - 0.22), place(new THREE.CylinderGeometry(0.046, 0.046, 0.004, 20), -Bw / 2 + 0.52, BT + 0.1, Bd / 2 - 0.2)];
    mesh(merge(tops), silver, 'electrolytic_top');
    const pins = []; for (let i = 0; i < 6; i++) pins.push(place(new THREE.BoxGeometry(0.012, 0.09, 0.012), Bw / 2 - 0.55 + i * 0.05, BT + 0.045, Bd / 2 - 0.18));
    mesh(merge(pins), gold, 'header_pins'); mesh(place(new THREE.BoxGeometry(0.31, 0.04, 0.05), Bw / 2 - 0.4, BT + 0.02, Bd / 2 - 0.18), k.mat('#16181c', { rough: 0.5 }), 'header');
  }

  // ---- black chip with legs (dip or quad): body halves, leadframe, die, wire bonds
  function packaged(quad) {
    const L = quad ? 0.62 : 1.0, Dd = quad ? 0.62 : 0.33, yB = off + (quad ? 0.03 : 0.17), hLow = quad ? 0.025 : 0.05, hRing = quad ? 0.03 : 0.048, hCap = quad ? 0.035 : 0.072, yS = yB + hLow;
    const Nn = quad ? 11 : 8, pitch = quad ? 0.05 : 0.132, rowU = quad ? 0.31 : 0.165, dieW = quad ? 0.22 : 0.2, dieD = quad ? 0.22 : 0.085, padW = quad ? 0.3 : 0.32, padD = quad ? 0.3 : 0.12, tL = 0.006;
    const body = k.main(own, { rough: 0.55, rim: 0.1 });
    // marking: pin-1 dot, a notch, and made-up digits
    const nx = quad ? 384 : 768, ny = quad ? 384 : 256;
    const mk = mapTex(nx, ny, (i, j) => {
      const x = ((i + 0.5) / nx - 0.5) * L, z = (0.5 - (j + 0.5) / ny) * Dd, sp = hash(i >> 1, j >> 1), base = 0.17 + 0.07 * sp; let v = base, h = 0;
      const sc = quad ? 5 : 6;
      if (digitsOn('1234-56', i, ny - 1 - j, nx / 2 - 14 * sc, ny / 2 - 9 * sc, sc) || digitsOn('2604-77', i, ny - 1 - j, nx / 2 - 14 * sc, ny / 2 + 3 * sc, sc)) { v = 0.62; h = 0.6; }
      if (!quad && Math.hypot(x + L / 2, z) < 0.06) v = 0.04;   // notch at the pin-1 end
      if (Math.hypot(x - (-L / 2 + (quad ? 0.07 : 0.14)), z - (-Dd / 2 + (quad ? 0.07 : 0.06))) < 0.017) { v = 0.5; h = -0.8; }   // pin 1 dot
      return [v, v, v * 1.04, h];
    }, 1);
    withMaps(body, mk);
    const bottom = mesh(place(slab(L, Dd, hLow, 0.015), 0, yB, 0), body, 'body_bottom');
    // top half (a ring around the pocket, with the cap on top) is one layer that lifts
    const topG = layer(quad ? 0.26 : 0.3); const topY = yS;
    const ring = ringGeo(L, Dd, 0.015, quad ? 0.06 : 0.04, hRing), cap = slab(L, Dd, hCap, 0.015, 1); planar(cap, L, Dd); cap.translate(0, hRing, 0);
    mesh(merge([ring, cap]), body, 'body_top', 0, topY, 0, topG);
    // leadframe: paddle, lead fingers, shoulders and legs
    const metalM = silver, fr = [], legs = [], wires = [], yL = yS + tL / 2, yF = off + 0.0035;
    fr.push(place(new THREE.BoxGeometry(padW, tL, padD), 0, yL, 0));
    const sides = quad ? [[0, 1], [1, 0], [0, -1], [-1, 0]] : [[0, 1], [0, -1]];
    for (const [sx, sz] of sides) for (let i = 0; i < Nn; i++) {
      const along = (i - (Nn - 1) / 2) * pitch, T = [-sz, sx], at = (u, y, a = along) => [sx * u + T[0] * a, y, sz * u + T[1] * a];
      const wd = quad ? 0.02 : 0.03;
      if (quad) {
        legs.push(bar(at(0.2, yL), at(0.345, yL), wd, tL, [T[0], 0, T[1]]), bar(at(0.345, yL), at(0.378, yF), wd, tL, [T[0], 0, T[1]]), bar(at(0.378, yF), at(0.43, yF), wd, tL, [T[0], 0, T[1]]));
      } else {
        const uo = 0.1985;
        legs.push(bar(at(0.108, yL), at(uo, yL), wd, tL, [T[0], 0, T[1]]), bar(at(uo, yL), at(uo, off + 0.07), wd, tL, [T[0], 0, T[1]]), bar(at(uo, off + 0.07), at(uo, off + 0.0), 0.018, tL, [T[0], 0, T[1]]));
      }
      const da = along * 0.38, dieTop = yL + tL / 2 + 0.012, uDie = (quad ? dieW : dieD) / 2 - 0.004, uTip = quad ? 0.2 : 0.108, mid = at((uDie + uTip) / 2, dieTop + 0.03, (da + along) / 2);
      wires.push(tube(at(uDie, dieTop, da), mid, at(uTip, yL + tL / 2 + 0.001), 0.0032, 8, 4));
    }
    mesh(merge([...fr, ...legs]), metalM, 'leadframe');
    const dtx = dieTextures(256), dm = dieMat(false, dtx, '#ffa04a');
    mesh(place(slab(dieW, dieD, 0.012, 0.004), 0, yL + tL / 2, 0), dieSide, 'die_body');
    mesh(place(planar(slab(dieW, dieD, 0.0012, 0.004), dieW, dieD), 0, yL + tL / 2 + 0.012, 0), dm, 'die');
    mesh(merge(wires), gold, 'bond_wires');
  }

  // ---- processor package
  function processor() {
    const pins = params.contacts === 'pins', yc = board ? (pins ? 0.15 : BT + 0.03) : (pins ? 0.09 : 0), ys = yc + (pins ? 0 : 0.008), ts = ys + 0.04, E = [0, 0.14, 0.28, 0.37, 0.55];
    // contacts
    const gC = layer(E[0]);
    if (pins) {
      const P = []; for (let ix = 0; ix < 15; ix++) for (let iy = 0; iy < 15; iy++) { if (Math.min(ix, iy, 14 - ix, 14 - iy) >= 4 || (ix === 0 && iy === 0)) continue; P.push(place(new THREE.CylinderGeometry(0.0095, 0.0085, 0.09, 6), (ix - 7) * 0.0625, yc - 0.045, (iy - 7) * 0.0625)); }
      mesh(merge(P), gold, 'pins', 0, 0, 0, gC);
    } else {
      const pt = mapTex(512, 512, (i, j) => { const x = ((i + 0.5) / 512 - 0.5) * 0.98, z = (0.5 - (j + 0.5) / 512) * 0.98, gx = Math.round(x / 0.04), gz = Math.round(z / 0.04); const on = Math.hypot(x - gx * 0.04, z - gz * 0.04) < 0.0135 && Math.max(Math.abs(gx), Math.abs(gz)) <= 11 && Math.max(Math.abs(gx), Math.abs(gz)) >= 3 && Math.abs(gx) < 12;
        return on ? [0.85, 0.66, 0.28, 1] : [0.1, 0.07, 0.04, 0]; }, 1);
      const pm = withMaps(k.mat('#ffffff', { rough: 0.3, metal: 0.6, rim: 0.05 }), pt);
      mesh(planar(place(slab(0.98, 0.98, 0.008, 0.02), 0, yc, 0), 0.98, 0.98), pm, 'contact_pads', 0, 0, 0, gC);
    }
    if (board) mesh(place(slab(1.1, 1.1, 0.03, 0.02), 0, BT, 0), k.mat('#202327', { rough: 0.6, rim: 0.05 }), 'socket'), mesh(place(ringGeo(1.18, 1.18, 0.03, 0.045, 0.045), 0, BT + 0.03, 0), k.mat('#2b2f35', { rough: 0.5, rim: 0.08 }), 'socket_frame');
    // substrate with traces
    const gS = layer(E[1]), lines = [], discs = [];
    for (let s = 0; s < 4; s++) for (let i = 0; i < 16; i++) {
      const a = (i - 7.5) / 16 * 0.3, e = (i - 7.5) / 16 * 0.82, rot = ([x, y]) => { const c = Math.cos(s * Math.PI / 2), n = Math.sin(s * Math.PI / 2); return [0.5 + x * c - y * n, 0.5 + x * n + y * c]; };
      const pts = [[a, 0.19], [a, 0.24 + 0.01 * (i % 3)], [e, 0.32 + 0.01 * (i % 3) + Math.abs(e - a) * 0.0], [e, 0.46]].map(rot); lines.push({ pts, ph: hash(i, s) }); discs.push([...pts[3], 0.011, 1, hash(i, s)]);
    }
    const R = rasterTraces(512, 512, lines, 0.0042, discs);
    const st = mapTex(512, 512, (i, j) => { const q = j * 512 + i, w = 0.78 + 0.12 * hash(i >> 1, j >> 1) + 0.06 * Math.sin(i * 0.9) * Math.sin(j * 0.9); const t = R.mask[q] > 0.5; return [(t ? 1.12 : 0.7) * w, (t ? 1.12 : 0.7) * w, (t ? 1.12 : 0.7) * w, t ? 0.8 : 0]; }, 1);
    st.pat = patternTex(512, 512, (i, j) => { const q = j * 512 + i; return [R.mask[q], R.s[q], R.ph[q]]; });
    const sub = withMaps(k.main(own, { rough: 0.5, rim: 0.06 }), st); glows.push(glowHook(sub, st.pat, '#8ff6ff', 0, 2, 8));
    mesh(planar(place(slab(1, 1, 0.04, 0.025), 0, ys, 0), 1, 1), sub, 'substrate', 0, 0, 0, gS);
    const caps = []; for (let n = 0; n < 12; n++) { const s = Math.floor(n / 3), c = Math.cos(s * Math.PI / 2), sn = Math.sin(s * Math.PI / 2), a = (n % 3 - 1) * 0.09, x = a * c - 0.255 * sn, z = a * sn + 0.255 * c; caps.push(place(new THREE.BoxGeometry(0.05, 0.018, 0.026), x, ts + 0.009, z, s % 2 ? Math.PI / 2 : 0)); }
    mesh(merge(caps), k.mat('#a9855a', { rough: 0.55, rim: 0.05 }), 'capacitors', 0, 0, 0, gS);
    // die (with paste on top) and lid
    const gD = layer(E[2]), dtx = dieTextures(384), dm = dieMat(false, dtx, '#ffa04a');
    mesh(place(slab(0.36, 0.36, 0.02, 0.006), 0, ts, 0), dieSide, 'die_body', 0, 0, 0, gD);
    mesh(planar(place(slab(0.36, 0.36, 0.0012, 0.006), 0, ts + 0.02, 0), 0.36, 0.36), dm, 'die', 0, 0, 0, gD);
    mesh(place(slab(0.34, 0.34, 0.0018, 0.004), 0, ts + 0.0212, 0), k.mat('#9aa0a8', { rough: 0.35, metal: 0.8, rim: 0.05 }), 'thermal_paste', 0, 0, 0, layer(E[3]));
    const gL = layer(E[4]), lt = mapTex(256, 256, (i, j) => {
      const x = ((i + 0.5) / 256 - 0.5), z = (0.5 - (j + 0.5) / 256), w = 0.8 + 0.09 * hash(0, j) + 0.04 * hash(i, j); let v = w, h = 0.2 * hash(0, j);
      const mx = (x + 0.22) / 0.2, mz = (z + 0.28) / 0.2;   // data-matrix block, lower left
      if (mx > 0 && mx < 1 && mz > 0 && mz < 1) { const on = (Math.floor(mx * 12) === 0 || Math.floor(mz * 12) === 11) || (hash(Math.floor(mx * 12), Math.floor(mz * 12)) > 0.5 && Math.floor(mx * 12) > 0 && Math.floor(mz * 12) < 11); v = on ? 0.35 : w; h = on ? -0.6 : h; }
      if (digitsOn('1234-56', i, 256 - j, 128 + 8, 22, 3) || digitsOn('2604-77', i, 256 - j, 128 + 8, 42, 3)) { v = 0.38; h = -0.6; }
      return [v, v, v * 1.04, h]; }, 1);
    const lm = withMaps(k.mat('#cfd3da', { rough: 0.3, metal: 0.95, rim: 0.06 }), lt), plain = k.mat('#b9bdc5', { rough: 0.32, metal: 0.95, rim: 0.06 });
    const flange = ringGeo(0.84, 0.84, 0.03, 0.06, 0.012), wall = ringGeo(0.72, 0.72, 0.025, 0.03, 0.023);
    mesh(merge([flange, wall]), plain, 'lid_walls', 0, ts, 0, gL);
    mesh(planar(place(slab(0.72, 0.72, 0.03, 0.025), 0, ts + 0.023, 0), 0.72, 0.72), lm, 'lid', 0, 0, 0, gL);
    return { top: ts + 0.053, outline: [[0, 0, 1.12, 1.12]], starts: (() => { const S = []; for (let s = 0; s < 4; s++) for (let i = 0; i < 14; i++) { const a = (i - 6.5) * 0.068, c = Math.cos(s * Math.PI / 2), n = Math.sin(s * Math.PI / 2); S.push([a * c - 0.62 * n, a * n + 0.62 * c, -n, c]); } return S; })() };
  }

  // ---- bare die and wafer
  function bareDie() {
    const dtx = dieTextures(1024), dm = dieMat(true, dtx, '#ffa04a'), sil = k.main(own, { rough: 0.35, metal: 0.8, rim: 0.08 });
    mesh(place(slab(0.9, 0.9, 0.058, 0.01), 0, 0, 0), sil, 'die_body');
    mesh(planar(place(slab(0.9, 0.9, 0.0012, 0.01), 0, 0.058, 0), 0.9, 0.9), dm, 'die');
  }
  function wafer() {
    const R = 1, t = 0.018, notchA = -Math.PI / 2, shape = (r) => { const s = new THREE.Shape(), n = 96; let first = true;
      const angles = [...Array.from({ length: n + 1 }, (_, i) => i / n * 2 * Math.PI), ...[-0.022, 0.022].map(e => notchA + 2 * Math.PI + e)].sort((a, b) => a - b);   // the two corners of the notch; its point is one of the 96
      for (const a of angles) { const d = Math.abs(((a - notchA + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); const rr = d < 0.022 ? r - 0.026 * (1 - d / 0.022) : r; const x = rr * Math.cos(a), y = rr * Math.sin(a); if (first) { s.moveTo(x, y); first = false; } else s.lineTo(x, y); } return s; };
    const grp = new THREE.Group(); const alpha = 65 * Math.PI / 180; grp.rotation.x = alpha - Math.PI / 2; grp.position.set(0, 0.09 + Math.sin(alpha) * R, 0.5 - Math.cos(alpha) * R); object.add(grp);
    const sil = k.main(own, { rough: 0.3, metal: 0.85, rim: 0.08 }), body = new THREE.ExtrudeGeometry(shape(R), { depth: t, bevelEnabled: false, curveSegments: 4 }); body.translate(0, 0, -t / 2);
    mesh(body, sil, 'wafer_body', 0, 0, 0, grp);
    const wt = waferTextures(1024), wm = new THREE.MeshPhysicalMaterial({ color: own, roughness: 0.22, metalness: 0.3, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [250, 700] });
    wm.userData.main = true; k.raw(wm); withMaps(wm, wt); glows.push(glowHook(wm, wt.pat, '#9fe8ff', 1, 3, 2.2));
    const face = new THREE.ShapeGeometry(shape(R * 0.998), 48), p = face.attributes.position, uv = face.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2 + 0.5, p.getY(i) / 2 + 0.5);
    face.translate(0, 0, t / 2 + 0.0006); mesh(face, wm, 'wafer', 0, 0, 0, grp);
    // holder: two side cheeks that the wafer leans on, and a lip bar under its lower edge
    const dk = k.mat('#23262c', { rough: 0.55, rim: 0.1 }), n = [Math.cos(alpha), Math.sin(alpha)], d = [Math.sin(alpha), -Math.cos(alpha)], E0 = [0.09, 0.5];
    const Q = s => [E0[1] + s * d[1] - (t / 2 + 0.001) * n[1], E0[0] + s * d[0] - (t / 2 + 0.001) * n[0]];   // [z, y] on the back face
    const a = Q(-0.06), b = Q(1.5), sh = new THREE.Shape([new THREE.Vector2(a[0], a[1]), new THREE.Vector2(b[0], b[1]), new THREE.Vector2(b[0], 0), new THREE.Vector2(a[0], 0)]);
    for (const sx of [-1, 1]) { const g = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(sx * 0.5 + 0.025, 0, 0); mesh(g, dk, 'holder_cheek'); }
    mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.04, 14).rotateZ(Math.PI / 2), dk, 'holder_lip', 0, E0[0] - 0.027 * d[0], E0[1] - 0.027 * d[1]);
  }

  // ---- transistor close-up: a cut block, 2D structure extruded 0.5 deep, seen on its front face
  const dyn = [];
  function transistor() {
    const D = 0.5, prism = (shape, name, m, depth = D + 0.004, bevel = 0) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 }); g.translate(0, 0, -depth / 2); return mesh(g, m, name); };
    const rrect = (x0, y0, x1, y1, rb, rt = 0) => { const s = new THREE.Shape(); s.moveTo(x0 + rb, y0); s.lineTo(x1 - rb, y0); if (rb) s.absarc(x1 - rb, y0 + rb, rb, -Math.PI / 2, 0); else s.lineTo(x1, y0); s.lineTo(x1, y1 - rt); if (rt) s.absarc(x1 - rt, y1 - rt, rt, 0, Math.PI / 2); else s.lineTo(x1, y1);
      s.lineTo(x0 + rt, y1); if (rt) s.absarc(x0 + rt, y1 - rt, rt, Math.PI / 2, Math.PI); else s.lineTo(x0, y1); s.lineTo(x0, y0 + rb); if (rb) s.absarc(x0 + rb, y0 + rb, rb, Math.PI, 1.5 * Math.PI); return s; };
    const body = k.main(own, { rough: 0.55, rim: 0.1 }), nM = k.mat('#3d7ad8', { rough: 0.45, rim: 0.1 }), ox = k.mat('#f6f1dc', { rough: 0.3, rim: 0.1, emissive: 0.12 }), poly = k.mat('#aeb6c4', { rough: 0.5, metal: 0.2, rim: 0.1 }), al = k.mat('#d98f52', { rough: 0.42, metal: 0.25, rim: 0.12 });
    mesh(rbox2(1.8, 0.45, D, 0.03).translate(0, 0.225, 0), body, 'substrate');
    for (const sx of [-1, 1]) prism(rrect(sx * 0.56 - 0.17, 0.30, sx * 0.56 + 0.17, 0.4505, 0.08), 'well_' + (sx < 0 ? 'source' : 'drain'), nM);
    prism(rrect(-0.43, 0.4495, 0.43, 0.485, 0), 'oxide', ox, D + 0.008);                                            // thin oxide under the gate
    prism(rrect(-0.36, 0.485, 0.36, 0.585, 0.01, 0.01), 'gate', poly, D + 0.012, 0.004);                            // gate electrode on it
    const gw = k.mat('#d98f52', { rough: 0.42, metal: 0.25, rim: 0.12 }); gw.emissive = new THREE.Color('#ffc070'); gw.emissiveIntensity = 0;
    const contact = (x, y0, m, name) => { mesh(rbox2(0.12, 0.27, D + 0.012, 0.012, 2).translate(x, y0 + 0.135, 0), m, name); mesh(rbox2(0.26, 0.045, D + 0.012, 0.015, 2).translate(x, y0 + 0.2925, 0), m, name + '_cap'); };
    contact(-0.56, 0.4505, al, 'contact'); contact(0.56, 0.4505, al, 'contact'); contact(0, 0.585, gw, 'gate_contact');
    const chan = new THREE.MeshBasicMaterial({ color: 0x66e8ff, transparent: true, toneMapped: false, opacity: 0, depthWrite: false }); k.raw(chan);
    mesh(new THREE.BoxGeometry(0.8, 0.02, D + 0.014).translate(0, 0.438, 0), chan, 'channel').renderOrder = 3;
    // electrons: soft glowing balls (core + halo). Path: source contact, down into the source well, channel directly under the oxide, drain well, up the drain contact.
    const path = [[-0.56, 0.72], [-0.56, 0.4], [-0.4, 0.437], [0.4, 0.437], [0.56, 0.4], [0.56, 0.72]].map(p => new THREE.Vector2(...p)), len = []; let tot = 0; for (let i = 1; i < path.length; i++) { tot += path[i].distanceTo(path[i - 1]); len.push(tot); }
    const ball = new THREE.SphereGeometry(0.03, 14, 10), em = new THREE.MeshBasicMaterial({ color: 0xbdf6ff, toneMapped: false }), halo = ctx.mat.glowSprite(0x4fd8ff, 0.2, 0.9); k.raw(em); k.raw(halo.material); k.raw({ dispose() { ball.dispose(); } });
    const mk = name => { const o = new THREE.Mesh(ball, em); o.name = name; const h = halo.clone(); h.material = halo.material; o.add(h); object.add(o); return o; };
    const N = 12, flow = Array.from({ length: N }, () => mk('electron')), wait = [[-0.62, 0.36], [-0.5, 0.38], [-0.58, 0.33], [-0.5, 0.33], [0.62, 0.36], [0.5, 0.38], [0.58, 0.33], [0.5, 0.33]].map(([x, y]) => { const o = mk('electron_wait'); o.position.set(x, y, 0.256); return o; });
    dyn.push((t, a, g, op) => {
      const on = smooth(0.3, 0.7, g); chan.opacity = 0.85 * on * op; gw.emissiveIntensity = 0.7 * on;
      flow.forEach((o, i) => { const u = (i / N + t * 0.08) % 1, s = u * tot, j = Math.min(len.length - 1, len.findIndex(l => l >= s)), a0 = j ? len[j - 1] : 0, f = (s - a0) / (len[j] - a0), q = path[j].clone().lerp(path[j + 1], f), env = smooth(0, 0.07, u) * smooth(1, 0.93, u);
        o.position.set(q.x, q.y, 0.256); o.scale.setScalar(Math.max(1e-4, on * env)); });
      wait.forEach(o => o.scale.setScalar(Math.max(1e-4, 1 - on)));
    });
  }

  // ---- put it together
  let info = {};
  if (kind === 'processor') info = processor();
  else if (kind === 'dip') packaged(false);
  else if (kind === 'quad') packaged(true);
  else if (kind === 'die') bareDie();
  else if (kind === 'wafer') wafer();
  else transistor();
  if (board) {
    if (kind === 'processor') makeBoard(2.4, 1.9, info.starts, info.outline);
    else if (kind === 'dip') makeBoard(1.9, 1.3, [...Array(16).keys()].map(n => { const sz = n < 8 ? 1 : -1, i = n < 8 ? n : n - 8; return [(i - 3.5) * 0.132, sz * 0.1985, 0, sz]; }), [[0, 0, 1.06, 0.46]]);
    else makeBoard(1.7, 1.3, (() => { const S = []; for (const [sx, sz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (let i = 0; i < 11; i++) { const a = (i - 5) * 0.05; S.push([sx * 0.43 - sz * a, sz * 0.43 + sx * a, sx, sz]); } return S; })(), [[0, 0, 0.98, 0.98]]);
  }

  const pose = (t, act, gate, L, op = 1) => {
    for (const { g, lift } of layers) g.position.y = lift * L;
    for (const u of glows) { u.uAct.value = act; u.uTime.value = t; }
    for (const f of dyn) f(t, act, gate, op);
  };
  pose(0, 1, 1, 0);
  const times = [0, 0.5, 1], bounds = tightBounds(object, i => pose(i * 3.1, 1, 1, i), times, 0.002); bounds.min.y = 0; pose(0, 0.6, 1, 0);
  return {
    object, bounds,
    setColor: h => ctx.mat.setColor(object, h),
    setGlow: g => ctx.mat.setGlow(object, 0.35 * g),
    update(t, state) { const P = state?.params || {}; pose(t, P.activity ?? 0.6, P.gate ?? 1, P.layers ?? 0, state?.opacity ?? 1); },
    dispose() { k.dispose(); tex.forEach(x => x.dispose()); },
  };
}
