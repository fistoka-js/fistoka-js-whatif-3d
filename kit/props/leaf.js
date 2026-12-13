// Prop: leaf. A sugar maple, oak or beech leaf, green or in autumn colours, fluttering; or a magnified block of leaf tissue with opening stomata.
// Exports: meta, build(params, ctx). Everything that moves is a pure function of t and stomata. Whole leaf: one unit is about 1 cm.
// Sources. Sugar maple: five lobes with veins running out from the stalk, wide rounded notches, nearly square middle lobe, few pointed teeth, red, orange or yellow in autumn: Natural Resources Canada factsheet 86,
//   Virginia Tech dendrology factsheet, Missouri Dept. of Conservation (read as search extracts). Oak (Quercus robur): 10-12 cm by 7-8 cm, 3 to 6 rounded lobes cut no deeper than halfway,
//   small ears at the base, stalk 2-3 mm: Wikipedia. Beech (Fagus sylvatica): 5-10 cm by 3-7 cm, 6-7 veins on each side, edge with one shallow point at each vein tip: Wikipedia; pointed oval,
//   fox-red in autumn: Discover Wildlife (search extract). Net of fine veins, midrib, stalk: OpenStax Biology 2e, 30.4.
//   Tissue: waxy cuticle; epidermis one cell thick; tightly packed column-shaped palisade cells above, loose irregular spongy cells with air spaces below, both with many chloroplasts; each stoma
//   between two guard cells, the only epidermis cells with chloroplasts; a ring of larger cells round the vein: OpenStax 30.4. Chloroplasts lie close to the cell walls, stomata open into a
//   chamber, xylem on the upper and phloem on the lower side of a vein, guard cells open the pore when swollen with water: Wikipedia "Leaf", LibreTexts Botany 3.4.02.
// By eye: exact outlines, where each vein runs, the brown of the autumn oak, the beech stalk, all sizes and numbers in the block, the colours of its cells. Only the upper cuticle is shown.

import * as THREE from 'three';
import { smoothstep, hash } from './lib/noise.js';
import { painted, wave } from './lib/quadruped.js';
import { bumpy } from './lib/bumpy.js';
import { tightBounds } from './lib/arthropod.js';
import { Sheets } from './lib/sheets.js';

export const meta = {
  name: 'leaf',
  summary: 'A realistic maple, oak or beech leaf, green or autumn-coloured; or a magnified cross-section of leaf tissue.',
  notes: 'section: cuticle, epidermis, palisade and spongy cells, vein, stomata; kind and season do not matter there.',
  tags: ['nature', 'plant', 'science'],
  floats: true,
  params: {
    color: { type: 'color', default: null, doc: 'blade colour (section: chloroplasts); default is the natural one' },
    kind: { type: 'enum', values: ['maple', 'oak', 'beech'], default: 'maple', doc: 'which tree' },
    season: { type: 'enum', values: ['green', 'autumn'], default: 'green', doc: 'summer or autumn colours' },
    view: { type: 'enum', values: ['whole', 'section'], default: 'whole', doc: 'whole leaf or magnified block of tissue' },
  },
  ownColor: p => p.view === 'section' ? '#2f8f2a' : KINDS[p.kind][p.season],
  animatable: { stomata: { min: 0, max: 1, default: 0.6, doc: 'section: 0 = pores shut, 1 = wide open' } },
};

const D = Math.PI / 180, TAU = 2 * Math.PI, mix = (a, b, k) => a + (b - a) * k, clamp = k => Math.min(1, Math.max(0, k));
// half = the right edge from the stalk to the tip: [x, y] through a smooth curve, or with a third number a corner whose side (to the next corner) bends inwards by that much.
const KINDS = {
  maple: {
    green: '#3f8a2c', autumn: '#d9431e', stalk: 5.2, fold: 0.05, pointed: true,
    half: [[0, 0, -0.14], [1.5, -0.65, -0.02], [3.5, -0.75, 0.12], [2.7, 0.5, 0.1], [4.0, 0.95, 0.06], [5.3, 1.8, 0.12], [4.75, 2.75, 0.06], [6.1, 4.5, 0.14], [4.75, 4.35, 0.12], [4.2, 5.3, 0.12], [3.15, 4.35, 0.08], [1.75, 3.75, 0.26], [1.95, 5.5, 0.05], [2.9, 7.0, 0.14], [1.55, 7.1, 0.08], [0.75, 8.5, 0.06], [0, 10.1, 0]],
    main: [[[0, 0], [0, 9.95]], [[0, 0], [5.95, 4.35]], [[0, 0], [3.35, -0.68]]],
  },
  oak: {
    green: '#3d7a2a', autumn: '#a5652b', stalk: 0.25, fold: 0.1,
    half: [[0.1, 0], [0.42, -0.16], [0.72, 0.08], [0.62, 0.62], [0.85, 1.35], [1.65, 2.05], [1.85, 2.6], [1.45, 3.05], [1.4, 3.45], [2.3, 4.05], [2.85, 4.75], [2.55, 5.25], [1.95, 5.45], [2.15, 5.95], [3.2, 6.5], [3.75, 7.25], [3.4, 7.85], [2.5, 7.85], [2.2, 8.2], [2.65, 8.9], [2.6, 9.55], [2.05, 9.85], [1.5, 9.8], [1.35, 10.2], [0.95, 10.8], [0, 11.05]],
    main: [[[0, 0], [0, 10.9]]], to: [[0.9, 1.7, 2.3], [2.5, 2.65, 4.75], [4.4, 3.5, 7.2], [6.5, 2.4, 9.35], [8.3, 0.85, 10.6]],
  },
  beech: { green: '#4a9130', autumn: '#c05a22', stalk: 1.1, fold: 0.09, half: null, main: [[[0, 0], [0, 8.4]]] },
};
KINDS.beech.to = Array.from({ length: 7 }, (_, i) => { const y0 = 0.45 + i * 1.02, y = y0 + 1.55 - 0.12 * i; return [y0, beechEdge(y) - 0.06, y]; });
KINDS.beech.half = Array.from({ length: 61 }, (_, i) => { const y = 8.6 * i / 60, tips = KINDS.beech.to.map(v => Math.abs(v[2] - y)), d = Math.min(...tips); return [Math.max(0, beechEdge(y) + 0.09 * (1 - smoothstep(0, 0.42, d)) * Math.min(1, (8.6 - y) / 1.5)), y]; });
function beechEdge(y) { const u = clamp(y / 8.6); return 2.75 * Math.sin(Math.PI * u ** 0.86) ** 0.82 * (1 - 0.28 * smoothstep(0.75, 1, u)); }

function outline({ half, pointed }) {
  const side = s => {                                                                        // the left side is a little different from the right one
    const pts = half.map(([x, y, k], i) => [s * x * (s < 0 ? 0.965 + 0.05 * hash(i * 3.1) : 1), y + (s < 0 && i && i < half.length - 1 ? 0.22 * (hash(i * 5.7 + 2) - 0.5) * Math.min(1, x) : 0), k]);
    if (!pointed) return new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal').getSpacedPoints(130).map(p => [p.x, p.y]);
    const out = []; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(3, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.14)), nx = -(b[1] - a[1]) * s, ny = (b[0] - a[0]) * s; for (let j = 0; j < n; j++) { const u = j / n, k = 4 * u * (1 - u) * a[2]; out.push([mix(a[0], b[0], u) + nx * k, mix(a[1], b[1], u) + ny * k]); } }
    out.push(pts[pts.length - 1].slice(0, 2)); return out;
  };
  const right = side(1), left = side(-1).reverse().slice(1, -1), all = [...right, ...left]; if (!pointed) return all;
  return all.map((p, i) => { const a = all[(i + all.length - 1) % all.length], b = all[(i + 1) % all.length]; return [0.5 * p[0] + 0.25 * (a[0] + b[0]), 0.5 * p[1] + 0.25 * (a[1] + b[1])]; });     // corners a little rounded
}
const within = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [p, q] = poly[j]; if ((b > y) !== (q > y) && x < (p - a) * (y - b) / (q - b) + a) c = !c; } return c; };

// Flat triangles that fill the outline, every side shorter than most.
function fill(poly, most) {
  const pts = poly.map(p => p.slice()); let tris = THREE.ShapeUtils.triangulateShape(poly.map(p => new THREE.Vector2(...p)), []); const long = (a, b) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
  for (let pass = 0; pass < 12; pass++) {
    const mids = new Map(), half = (a, b) => { if (long(a, b) <= most) return -1; const k = a < b ? a * 1e5 + b : b * 1e5 + a; if (!mids.has(k)) { mids.set(k, pts.length); pts.push([(pts[a][0] + pts[b][0]) / 2, (pts[a][1] + pts[b][1]) / 2]); } return mids.get(k); }, next = [];
    for (let [a, b, c] of tris) {
      let m = [half(a, b), half(b, c), half(c, a)]; const n = m.filter(x => x >= 0).length;
      if (!n) { next.push([a, b, c]); continue; } if (n === 3) { next.push([a, m[0], m[2]], [m[0], b, m[1]], [m[2], m[1], c], [m[0], m[1], m[2]]); continue; }
      while (n === 1 ? m[0] < 0 : m[2] >= 0) { [a, b, c] = [b, c, a]; m = [m[1], m[2], m[0]]; }
      if (n === 1) next.push([a, m[0], c], [m[0], b, c]); else { next.push([m[0], b, m[1]]); if (long(a, m[1]) < long(m[0], c)) next.push([a, m[0], m[1]], [a, m[1], c]); else next.push([a, m[0], c], [m[0], m[1], c]); }
    }
    tris = next; if (!mids.size) break;
  }
  const area = ([a, b, c]) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
  return { pts, tris: tris.map(t => area(t) < 0 ? [t[0], t[2], t[1]] : t) };
}

// p.xy = place on the leaf. The picture uVeins holds the larger veins (red) and how near the edge is (green).
const BLADE = `
uniform sampler2D uVeins;
float net(vec2 p, float size) {                                                                     // 1 on the lines of an irregular net
  p *= size; vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec3 k = vec3(i + g, 1.5); float d = length(g + 0.15 + 0.7 * vec2(h31(k), h31(k + 7.3)) - f); if (d < a) { b = a; a = d; } else b = min(b, d); }
  return (1.0 - smoothstep(0.02, 0.16, b - a)) * (1.0 - smoothstep(0.2, 0.6, fwidth(p.x) + fwidth(p.y)));
}
void coat(vec3 p, vec2 flag) {
  vec4 tex = texture2D(uVeins, (p.xy - LOW) / SIZE); float vein = smoothstep(0.1, 0.75, tex.r), near = tex.r, edge = tex.g; bool up = gl_FrontFacing; vec2 w = p.xy;
  float n1 = net(w + 0.12 * vec2(n3(vec3(w * 2.0, 1.0)), n3(vec3(w * 2.0, 5.0))), 2.6), n2 = net(w, 7.5), soft = n3(vec3(w * 0.9, 3.0)), mid = n3(vec3(w * 2.7, 8.0)), grain = n3(vec3(w * 24.0, 2.0)); gTurn = 0.3;
  gT = vec3(0.78 + 0.26 * soft + 0.12 * mid) * (0.94 + 0.12 * grain);
  vec3 line = vec3(0.4, 0.53, 0.19);
#if AUTUMN == 1
  float spot = 0.7 * smoothstep(0.8, 0.9, n3(vec3(w * 3.3, 20.0)) + 0.05 * grain);
#if KIND == 1
  lay(vec3(0.86, 0.42, 0.04), 0.85 * smoothstep(0.42, 0.75, 0.6 * soft + 0.35 * mid + 0.35 * near - 0.25 * edge)); lay(vec3(0.42, 0.035, 0.02), 0.5 * smoothstep(0.5, 0.95, edge + 0.3 * mid - 0.2)); line = vec3(0.88, 0.6, 0.16);
#elif KIND == 2
  lay(vec3(0.44, 0.27, 0.05), 0.6 * smoothstep(0.35, 0.75, soft * 0.7 + 0.4 * near)); lay(vec3(0.16, 0.07, 0.03), 0.6 * smoothstep(0.45, 1.0, edge + 0.4 * mid - 0.2)); line = vec3(0.55, 0.36, 0.14);
#else
  lay(vec3(0.75, 0.4, 0.07), 0.6 * smoothstep(0.4, 0.75, soft * 0.6 + 0.45 * near)); lay(vec3(0.3, 0.1, 0.03), 0.55 * smoothstep(0.4, 1.0, edge + 0.35 * mid - 0.15)); line = vec3(0.72, 0.4, 0.14);
#endif
  lay(vec3(0.12, 0.045, 0.02), 0.75 * spot);
#else
  gT *= 1.0 + 0.16 * near;
#endif
  gT *= 1.0 - 0.1 * n2 - 0.05 * n1; gF *= 1.0 - 0.1 * n2 - 0.05 * n1; lay(line, (up ? 0.12 : 0.2) * n1);
  if (!up) lay(AUTUMN == 1 ? vec3(0.62, 0.4, 0.2) : vec3(0.4, 0.52, 0.28), 0.5);
  lay(line, (up ? 0.72 : 0.6) * vein); gBump = (up ? -0.05 : 0.07) * smoothstep(0.0, 1.0, tex.r) - 0.012 * n1 - 0.005 * n2;
}`;
const STALK = `
void coat(vec3 p, vec2 flag) { gTurn = 0.2; lay(mix(TONE, TONE * vec3(1.1, 0.7, 0.55), smoothstep(0.2, 1.0, p.x) * 0.6) * (0.85 + 0.25 * n3(vec3(p.y * 3.0, p.z * 3.0, p.x * 30.0))), 1.0); }`;
// Cells: p = place in the cell (-1..1 each way), flag.x = kind (0 palisade, 1 spongy, 2 guard, 3 epidermis), flag.y = 1 when the front half is cut off. uSpan = the size of a chloroplast grid.
const CELL = `
void coat(vec3 p, vec2 flag) {
  float kind = floor(flag.x + 0.5); bool cut = flag.y > 0.5 && p.z > 0.0; vec3 size = kind < 0.5 ? vec3(0.31, 1.3, 0.31) : kind < 1.5 ? vec3(0.55) : kind < 2.5 ? vec3(0.3, 0.3, 0.9) : vec3(0.66, 0.36, 0.66);
  if (cut) p.z = 0.0; float rho = kind < 0.5 ? length(vec2(p.x, pow(abs(p.y), 3.0))) : kind < 2.5 ? length(p.xy) : pow(pow(abs(p.x), 4.0) + pow(abs(p.y), 4.0), 0.25), soft = n3(p * size * 5.0 + flag.x);
  vec3 q = p * size / 0.2 + 3.7, i = floor(q - 0.5); float d = 9.0, tone = 1.0;
  for (int k = 0; k < 8; k++) { vec3 g = i + vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); float h = h31(g + 11.0); vec3 c = g + 0.5 + 0.3 * (vec3(h, h31(g + 23.0), h31(g + 37.0)) - 0.5); if (cut) c.z = 3.7; float e = length((q - c) * vec3(1.0, 1.25, 1.0)); if (e < d) { d = e; tone = 0.75 + 0.5 * h; } }
  float green = 1.0 - smoothstep(0.34, 0.44, d); if (cut) green *= smoothstep(0.52, 0.62, rho) * (1.0 - smoothstep(0.86, 0.9, rho)); gTurn = 0.15;
  vec3 body = kind < 0.5 ? vec3(0.26, 0.47, 0.12) : kind < 1.5 ? vec3(0.33, 0.52, 0.17) : kind < 2.5 ? vec3(0.22, 0.48, 0.16) : vec3(0.5, 0.6, 0.34);
  if (cut) body = mix(vec3(0.5, 0.68, 0.3), vec3(0.64, 0.78, 0.45), 1.0 - smoothstep(0.3, 0.75, rho)); if (kind > 2.5) { green = 0.0; body = cut ? vec3(0.7, 0.77, 0.55) : body * (0.92 + 0.14 * soft); }
  gT = vec3(tone * (0.75 + 0.5 * smoothstep(0.45, 0.0, d))); lay(body * (0.92 + 0.14 * soft), 1.0 - green);
  if (cut) lay(vec3(0.2, 0.34, 0.09), smoothstep(0.88, 0.94, rho));
  if (kind > 1.5 && kind < 2.5 && !cut && green < 0.5) gF *= 0.95;
}`;
// The vein: p = (place along the tube, 0 skin .. 1 middle of the cut end, chance), flag.x: 0 ring cell, 1 xylem, 2 phloem, 3 cuticle, 4 packing.
const VEIN = `
void coat(vec3 p, vec2 flag) {
  float kind = floor(flag.x + 0.5), soft = n3(p * vec3(9.0, 4.0, 40.0)); vec3 wall = kind < 0.5 ? vec3(0.5, 0.62, 0.3) : kind < 1.5 ? vec3(0.74, 0.16, 0.1) : kind < 2.5 ? vec3(0.16, 0.36, 0.72) : kind < 3.5 ? vec3(0.8, 0.72, 0.34) : vec3(0.42, 0.5, 0.26);
  vec3 c = wall * (0.82 + 0.3 * soft) * (0.85 + 0.3 * p.z); if (kind < 0.5 && p.y > 0.0) c = mix(wall * 0.75, vec3(0.78, 0.86, 0.62), smoothstep(0.2, 0.3, p.y));
  if (kind > 0.5 && kind < 1.5) { if (p.y > 0.5) c = mix(vec3(0.2, 0.03, 0.02), vec3(0.05, 0.01, 0.01), p.y); else if (p.y > 0.0) c = vec3(0.92, 0.42, 0.3); }
  if (kind > 1.5 && kind < 2.5 && p.y > 0.0) c = mix(vec3(0.16, 0.3, 0.6), vec3(0.62, 0.76, 0.92), smoothstep(0.2, 0.32, p.y));
  lay(c, 1.0); gTurn = 0.15; if (kind > 2.5 && kind < 3.5) gWet = 0.45;
}`;

function whole(kind, autumn, ctx, keep) {
  const K = KINDS[kind], n = Object.keys(KINDS).indexOf(kind) + 1, group = new THREE.Group(), poly = outline(K), { pts, tris } = fill(poly, 0.5);
  // --- veins: main ones, side ones, and branches that stop before the edge ---
  const lines = [], ribs = [], line = (a, b, r0, r1, bow = 0) => { const m = [(a[0] + b[0]) / 2 - bow * (b[1] - a[1]), (a[1] + b[1]) / 2 + bow * (b[0] - a[0])], at = u => [0, 1].map(k => (1 - u) ** 2 * a[k] + 2 * u * (1 - u) * m[k] + u * u * b[k]); for (let i = 0; i < 8; i++) lines.push([...at(i / 8), ...at((i + 1) / 8), mix(r0, r1, i / 8), mix(r0, r1, (i + 1) / 8)]); return at; };
  const axes = kind === 'maple' ? K.main.flatMap(([, b], i) => (i ? [1, -1] : [1]).map(s => Math.atan2(b[0] * s, b[1] + 0.3))) : [0]; let lobe = 0;                      // in a maple leaf a branch stays in the lobe it belongs to
  const free = (x, y) => within(poly, x, y) && axes.every(a => Math.abs(Math.atan2(x, y + 0.3) - axes[lobe]) <= Math.abs(Math.atan2(x, y + 0.3) - a) + 1e-9);
  const branch = (from, dir, r, most, bow) => { const l = Math.hypot(...dir); let s = 0.15; while (s < most && free(from[0] + dir[0] / l * (s + 0.3), from[1] + dir[1] / l * (s + 0.3))) s += 0.1; if (s > 0.5) { const to = [from[0] + dir[0] / l * s, from[1] + dir[1] / l * s]; return line(from, to, r, 0.002, bow); } return null; };
  for (const s of [1, -1]) {
    for (const [i, [a, b]] of K.main.entries()) {
      if (i === 0 && s < 0) continue; const R = kind === 'maple' ? 0.06 : 0.075, at = line([a[0] * s, a[1]], [b[0] * s, b[1]], R, 0.02, i ? -0.04 * s : 0); ribs.push([at, R]);
      if (kind === 'maple') { lobe = i ? 2 * i - (s > 0 ? 1 : 0) : 0; const dx = b[0] * s - a[0], dy = b[1] - a[1]; for (const k of [0.22, 0.36, 0.5, 0.63, 0.75, 0.86]) for (const e of [1, -1]) { const an = e * (48 - 10 * k) * D, p = at(k + 0.03 * e), v = branch(p, [dx * Math.cos(an) - dy * Math.sin(an), dx * Math.sin(an) + dy * Math.cos(an)], 0.026 * (1.15 - 0.6 * k), 3.2, 0.06 * e); if (v) for (const j of [0.35, 0.65]) for (const g of [1, -1]) { const [x0, y0] = v(j), [x1, y1] = v(j + 0.1), c = Math.cos(0.8 * g), o = Math.sin(0.8 * g); branch([x0, y0], [(x1 - x0) * c - (y1 - y0) * o, (x1 - x0) * o + (y1 - y0) * c], 0.012, 0.55, 0.05 * g); } } }
    }
    for (const [i, [y0, x, y]] of (K.to || []).entries()) {
      const up = s < 0 ? 0.16 : 0, at = line([0, y0 + up], [x * s * 0.97, y + up * 0.5], kind === 'oak' ? 0.034 : 0.028, 0.01, 0.08 * s);
      for (const j of kind === 'oak' ? [0.3, 0.5, 0.7, 0.84] : []) for (const g of [1, -1]) { const [x0, b0] = at(j), [x1, b1] = at(j + 0.08), c = Math.cos(0.85 * g), o = Math.sin(0.85 * g); branch([x0, b0], [(x1 - x0) * c - (b1 - b0) * o, (x1 - x0) * o + (b1 - b0) * c], 0.013, 1.1, 0.06 * g); }
    }
    if (kind === 'oak') for (const y0 of [1.9, 3.6, 5.6, 7.5]) branch([0, y0], [s, 0.75], 0.015, 1.6, 0.06 * s);
  }
  const lo = [0, 1].map(k => Math.min(...poly.map(p => p[k])) - 0.1), hi = [0, 1].map(k => Math.max(...poly.map(p => p[k])) + 0.1), size = Math.max(hi[0] - lo[0], hi[1] - lo[1]), PX = 1024, px = size / PX, tex = new Uint8Array(PX * PX * 4);
  const draw = (x0, y0, x1, y1, r0, r1, wide, put) => { const m = Math.max(r0, r1) + wide, a = v => Math.max(0, Math.floor(v / px)), b = v => Math.min(PX - 1, Math.ceil(v / px)), dx = x1 - x0, dy = y1 - y0, ll = dx * dx + dy * dy || 1; for (let j = a(Math.min(y0, y1) - lo[1] - m); j <= b(Math.max(y0, y1) - lo[1] + m); j++) for (let i = a(Math.min(x0, x1) - lo[0] - m); i <= b(Math.max(x0, x1) - lo[0] + m); i++) { const x = lo[0] + (i + 0.5) * px - x0, y = lo[1] + (j + 0.5) * px - y0, k = clamp((x * dx + y * dy) / ll), v = put(Math.hypot(x - k * dx, y - k * dy), mix(r0, r1, k)); if (v > 0) { const o = 4 * (j * PX + i) + (wide > 0.3 ? 1 : 0), q = Math.round(255 * Math.min(1, v)); if (q > tex[o]) tex[o] = q; } } };
  for (const l of lines) draw(...l, 0.16, (d, r) => (0.2 + 0.8 * Math.min(1, r / 0.017)) * (d < r ? 1 - 0.3 * d / r : 0.7 * (1 - smoothstep(0, 0.022 + 0.6 * r, d - r)) ** 2 + 0.06 * (1 - smoothstep(0, 0.16, d - r))));      // a steep line with a faint halo
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; draw(...p, ...q, 0, 0, 0.6, d => 1 - d / 0.6); });
  const map = keep(new THREE.DataTexture(tex, PX, PX, THREE.RGBAFormat)); map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 4; map.needsUpdate = true;
  const m = keep(bumpy(ctx.mat.solid(0xffffff, { rough: autumn ? 0.75 : 0.58, rim: 0 }), `leaf-${kind}-${autumn}`, `#define KIND ${n}\n#define AUTUMN ${autumn ? 1 : 0}\n#define LOW vec2(${lo.map(v => v.toFixed(4))})\n#define SIZE ${size.toFixed(4)}\n${BLADE}`)), paint = m.onBeforeCompile;
  m.side = THREE.DoubleSide; m.onBeforeCompile = s => { paint(s); s.uniforms.uVeins = { value: map }; };

  // --- the blade bends as one sheet: height(x, y, t) ---
  const top = hi[1]; let now = 0;
  const height = (x, y) => { const d = Math.hypot(x, y) / top, e = d * d, a = Math.abs(x); return 2.2 * K.fold * (Math.sqrt(a * a + 0.12) - 0.346) - 0.035 * a * a - 0.9 * e * d + 0.09 * d * Math.sin(x * 1.5 + y * 0.9) + 0.07 * d * Math.sin(y * 2.1 - x * 1.1) + e * (0.34 * Math.sin(TAU * now / 3 - y * 0.35 + x * 0.25) + 0.15 * Math.sin(TAU * now / 1.5 - x * 0.6 - y * 0.2)); };
  const geo = keep(new THREE.BufferGeometry()), P = new Float32Array(pts.length * 3), N = new Float32Array(pts.length * 3), C = new Float32Array(pts.length * 3), S = new Float32Array(pts.length * 3);
  pts.forEach(([x, y], i) => { P[3 * i] = C[3 * i] = x; P[3 * i + 1] = C[3 * i + 1] = y; S[3 * i] = 1; }); for (const [k, a] of Object.entries({ position: P, normal: N, aC: C, aS: S })) geo.setAttribute(k, new THREE.BufferAttribute(a, 3)); geo.setIndex(tris.flat());
  const blade = new THREE.Mesh(geo, m); blade.name = 'blade'; blade.frustumCulled = false; group.add(blade);
  const ribbing = Sheets(THREE), tone = autumn ? { maple: '0.5, 0.14, 0.05', oak: '0.34, 0.2, 0.08', beech: '0.36, 0.17, 0.06' }[kind] : { maple: '0.42, 0.44, 0.14', oak: '0.4, 0.46, 0.18', beech: '0.4, 0.5, 0.2' }[kind];
  const stalk = u => [0.12 * K.stalk * u * u, -K.stalk * u, -0.1 * K.stalk * u * u - 0.04], R0 = ribs[0][1] * 1.1;
  ribbing.grid(14, 10, (u, v) => { const [x, y, z] = stalk(u), slim = Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.985) / 0.015) ** 2)), r = R0 * (1 + 0.5 * smoothstep(0.75, 1, u)) * slim, a = -v * TAU; return [x + r * Math.cos(a), y, z + r * Math.sin(a)]; }, (u, v) => [u, v, 0], true);
  for (const [at, r] of ribs) ribbing.grid(18, 6, (u, v) => { const [x, y] = at(u), [x1, y1] = at(Math.min(1, u + 0.02)), [x0, y0] = at(Math.max(0, u - 0.02)), l = Math.hypot(x1 - x0, y1 - y0), g = r * (1 - u) ** 0.8 * 0.95, a = -v * TAU, c = g * Math.cos(a), X = x + (y1 - y0) / l * c, Y = y - (x1 - x0) / l * c; return [X, Y, height(x, y) - 0.45 * g - 0.015 + g * Math.sin(a)]; }, (u, v) => [0, v, u], true);      // raised ribs, mostly on the back
  const ribMesh = new THREE.Mesh(keep(ribbing.geo()), keep(painted(ctx.mat.solid(0xffffff, { rough: 0.6, rim: 0 }), `leaf-stalk-${kind}-${autumn}`, `#define TONE vec3(${tone})\n${STALK}`))); ribMesh.name = 'stalk'; ribMesh.frustumCulled = false; group.add(ribMesh);
  const E = 0.04;
  return {
    group, coloured: [m], times: Array.from({ length: 48 }, (_, i) => i / 4),
    pose(t) {
      now = t; for (let i = 0; i < pts.length; i++) { const [x, y] = pts[i], z = height(x, y), a = (height(x + E, y) - z) / E, b = (height(x, y + E) - z) / E, l = Math.hypot(a, b, 1); P[3 * i + 2] = z; N[3 * i] = -a / l; N[3 * i + 1] = -b / l; N[3 * i + 2] = 1 / l; }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere(); ribbing.move();
      group.rotation.set(-0.12 + 0.05 * wave(t, 3, 1), -0.3 + 0.09 * wave(t, 2), 0.16 + 0.04 * wave(t, 3));
    },
  };
}

// A block of tissue, 8 wide, 6.6 high, 3.6 deep. Cells whose middle lies on the front face are cut through there.
function section(ctx, keep) {
  const group = new THREE.Group(), cells = Sheets(THREE), skin = Sheets(THREE), tubes = Sheets(THREE), guards = Sheets(THREE), rnd = i => hash(i * 3.71 + 0.9); let seed = 0, wide = 0.6;
  const front = p => { if (p[2] > 0) p[2] = 0; return p; };
  // A rounded body: e = 2 round, more = boxier; lumps push its surface in and out. The cut faces lie a hair apart in depth, so touching cells do not flicker.
  const cell = (S, c, h, kind, e, n, m, lump = 0) => {
    const id = seed++, deep = kind === 3 ? 0 : -0.012 * (1 + id % 5), pow = v => Math.sign(v) * Math.abs(v) ** (2 / e), spot = (u, v) => { const a = u * Math.PI, b = v * TAU + (c[2] === 0 ? 0 : rnd(id)), s = pow(Math.sin(a)); return [s * pow(Math.cos(b)), -pow(Math.cos(a)), s * -pow(Math.sin(b))]; };
    const k = p => lump ? 1 + lump * (Math.sin(p[0] * 3.1 + id * 1.9) * Math.sin(p[1] * 3.3 + id * 2.7) + 0.7 * Math.sin(p[2] * 3.7 + id) * Math.cos(p[0] * 2.3 - id)) : 1;
    S.grid(n, m, (u, v) => { const p = spot(u, v), f = k(p); return [c[0] + h[0] * f * p[0], c[1] + h[1] * f * p[1], Math.min(deep, c[2] + h[2] * f * p[2])]; }, (u, v) => { const p = spot(u, v); return [...p, 1, kind, c[2] === 0 ? 1 : 0]; }, true);
  };
  const stomata = [[-2, 0], [2, -2.4]], lowCols = [-3.33, -2, -0.67, 0.67, 2, 3.33];
  for (const z of [0, -1.2, -2.4]) for (const x of lowCols) {
    const fine = z ? [6, 8] : [8, 12];                                                        // cells that nobody can see are left out
    if (!z || Math.abs(x) > 3) cell(skin, [x + 0.04 * (rnd(seed) - 0.5), 5.92 + 0.05 * (rnd(seed + 50) - 0.5), z], [0.67, 0.37, 0.61], 3, 5, ...fine);
    if (!stomata.some(([a, b]) => a === x && Math.abs(b - z) < 1.1)) cell(skin, [x, 0.38, z], [0.67, 0.36, 0.61], 3, 5, ...fine);
  }
  const pal = 13; for (const [row, z] of [0, -0.6, -1.2, -1.8, -2.4].entries()) for (let i = 0; i < pal; i++) { const x = -3.69 + i * 0.615, edge = i === 0 || i === pal - 1; if (row > 1 && !edge) continue; cell(cells, [x + 0.04 * (rnd(seed) - 0.5), 4.27 + 0.06 * (rnd(seed + 9) - 0.5), z], [0.3, 1.27, 0.3], 0, 3.2, row ? 6 : 10, row ? 6 : 8); }
  const V = [1.35, 1.95], loose = [];
  for (const [layer, y] of [2.55, 1.75, 1.05].entries()) for (const z of [0, -0.95, -1.9, -2.6]) for (let i = 0; i < 8; i++) {
    const x = -3.45 + i * 0.985 + (layer % 2 ? 0.38 : 0) + 0.2 * (rnd(seed + i * 7 + layer * 31 - z * 13) - 0.5); if (x > 3.6 || (z < -1 && i > 0 && x < 3.2)) continue;
    if (Math.hypot(x - V[0], y - V[1]) < 1.38 || (z > -1.5 && Math.hypot((x + 2) / 0.72, (y - 1.05) / 0.8) < 1)) continue;                      // room for the vein and for the chamber above the stoma
    loose.push([x, y, z]);
  }
  for (const [i, [x, y, z]] of loose.entries()) { const h = 0.52 + 0.06 * rnd(i + 70); cell(cells, [x, y, z], [h, h * 0.9, h], 1, 2.1, z ? 7 : 9, z ? 8 : 10, 0.17); }
  // --- the vein: tubes along z, open at the front ---
  const tube = (x, y, r, kind, z0 = 0, sides = 8) => { const id = rnd(seed++), far = -3.0; tubes.grid(5, sides, (u, v) => { const k = Math.round(u * 5), a = v * TAU, g = [0.2, 1, 1, 0.74, 0.62, 0][k] * r, z = [far - 0.08, far, z0, z0, kind === 1 ? z0 - 0.35 : z0, kind === 1 ? z0 - 0.45 : z0][k]; return [x + g * Math.cos(a), y + g * Math.sin(a), z]; }, u => [0, [0, 0, 0, 0.1, 0.55, 1][Math.round(u * 5)], id, 1, kind], true); };
  for (let i = 0; i < 13; i++) { const a = i / 13 * TAU; tube(V[0] + 0.87 * Math.cos(a), V[1] + 0.87 * Math.sin(a), 0.205, 0, 0, 10); }
  for (const [x, y, r] of [[-0.36, 0.16, 0.19], [0.02, 0.2, 0.22], [0.4, 0.15, 0.18], [-0.2, 0.5, 0.14], [0.2, 0.51, 0.15]]) tube(V[0] + x, V[1] + y, r, 1, 0, 12);
  for (const [x, y, r] of [[-0.46, -0.16, 0.11], [-0.22, -0.18, 0.13], [0.04, -0.15, 0.11], [0.29, -0.19, 0.13], [0.51, -0.14, 0.09], [-0.33, -0.41, 0.12], [-0.08, -0.42, 0.12], [0.17, -0.43, 0.13], [0.4, -0.4, 0.1], [0.04, -0.62, 0.09]]) tube(V[0] + x, V[1] + y, r, 2);
  tubes.grid(3, 20, (u, v) => { const k = Math.round(u * 3), g = [0, 0.8, 0.8, 0][k], a = v * TAU; return [V[0] + g * Math.cos(a), V[1] + g * Math.sin(a), [-3.1, -3.1, -0.5, -0.5][k]]; }, u => [0, 0, 0.6, 1, 4], true);
  // --- cuticle: a thin waxy slab that follows the bulges of the cells below it ---
  tubes.grid(36, 12, (u, v) => { const x = mix(-4.02, 4.02, Math.min(1, Math.max(0, (u * 36 - 1) / 34))), shut = u === 0 || u === 1 ? 0 : 1, a = v * TAU, p = k => Math.sign(k) * Math.abs(k) ** 0.35, bulge = 0.05 * Math.abs(Math.cos(Math.PI * (x + 4) / 1.333 - Math.PI / 2)); return [x, 6.3 + bulge + shut * 0.1 * p(Math.sin(a)), -1.5 + shut * 1.53 * p(Math.cos(a))]; }, (u, v) => [u * 8, 0, 0.5, 1, 3], true);
  // --- guard cells: their outer side stays inside the cells next to them, their inner side bows away from the pore; shut = the two touch ---
  const blunt = w => Math.sqrt(Math.max(0, 1 - Math.abs(w) ** 9));                            // full width until under the cells at both ends
  for (const [x, z] of stomata) for (const s of [1, -1]) guards.grid(14, 12, (u, v) => {
    const w = 2 * u - 1, r = blunt(w), a = v * TAU * s, inner = 0.162 * wide * Math.cos((z ? w : Math.min(0, w)) * Math.PI / 2) ** 2 - 0.003, outer = 0.74; const p = front([x + s * (inner + outer) / 2 + r * (outer - inner) / 2 * Math.cos(a), 0.37 + 1.2 * r * (0.24 + 0.02 * wide) * Math.sin(a), z + 0.88 * w]);
    if (p[2] === 0) p[2] = -0.01; return p;                                                   // the cut face is flat, and behind that of the neighbours where they overlap
  }, (u, v) => { const r = blunt(2 * u - 1), a = v * TAU * s; return [r * Math.cos(a), r * Math.sin(a), 2 * u - 1, 1, 2, z === 0 ? 1 : 0]; }, true);
  const tissue = keep(painted(ctx.mat.solid(0xffffff, { rough: 0.5, rim: 0.12 }), 'leaf-cells', CELL)), veinM = keep(painted(ctx.mat.solid(0xffffff, { rough: 0.5, rim: 0.1 }), 'leaf-vein', VEIN)), skinM = keep(painted(ctx.mat.solid(0xffffff, { rough: 0.45, rim: 0.12 }), 'leaf-cells', CELL));
  for (const [S, m, label] of [[cells, tissue, 'cells'], [guards, tissue, 'guard cells'], [skin, skinM, 'epidermis'], [tubes, veinM, 'vein and cuticle']]) { const o = new THREE.Mesh(keep(S.geo()), m); o.name = label; o.frustumCulled = false; m.side = THREE.DoubleSide; group.add(o); }
  let was = wide;
  return { group, coloured: [tissue], times: [0], pose(t, open) { wide = clamp(open); if (wide !== was) { guards.move(); was = wide; } group.rotation.set(0.2 + 0.015 * wave(t, 2), -0.38 + 0.03 * wave(t, 1), 0, 'XYZ'); } };
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, block = params.view === 'section', object = new THREE.Group(), K = params.kind || 'maple', L = block ? section(ctx, keep) : whole(K, params.season === 'autumn', ctx, keep); object.add(L.group);
  const setColor = hex => { for (const m of L.coloured) { m.color.setHex(hex); m.userData.rimColor.value.setHex(hex).lerp(new THREE.Color(0xffffff), 0.6); } };
  setColor(ctx.color(params.color || meta.ownColor({ view: params.view || 'whole', kind: K, season: params.season || 'green' })));
  const bounds = tightBounds(object, i => L.pose(block ? (i % 24) / 2 : i, block ? +(i > 23) : 0.6), block ? Array.from({ length: 48 }, (_, i) => i) : L.times, 0.05);
  return {
    object, bounds, setColor,
    update(t, state) { L.pose(t, state?.params?.stomata ?? params.stomata ?? 0.6); },
    setGlow(v) { ctx.mat.setGlow(L.group, 0.6 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
