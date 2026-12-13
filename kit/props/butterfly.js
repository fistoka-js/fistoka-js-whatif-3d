// Prop: butterfly. A monarch, a blue morpho or a swallowtail, flying, resting with closed wings, or resting with slowly moving open wings.
// Exports: meta, build(params, ctx). Everything that moves is a pure function of t. It faces +x; one unit is about 2 mm.
// Sources (all opened, except UF/IFAS, read only as a search extract). Clubbed antennae, coiled proboscis, four wings covered in scales, hind wings with fewer stiff veins, the pair of one side held together
//   only by friction where they overlap, wings upright at rest, open when it warms up; brush-footed butterflies stand on four legs: Wikipedia "Butterfly".
//   Monarch: tawny orange, black veins and margins, two rows of small white spots in the margins, below yellow-brown tips and larger white
//   spots, a black spot on a vein of the male's hind wing, tiny forelegs held against the body: Wikipedia "Monarch butterfly".
//   Morpho: blue above, changing with the angle of view, black margin with 5 to 6 white spots (male; here one in every space between veins); brown, red and white below, with eyespots: Wikipedia
//   "Morpho peleides"; how many eyespots varies: UF/IFAS IN1101.
//   Swallowtail: dark veins, dusted dark patch at the fore wing base, three black blotches behind its front edge, black band near the margin, on the hind wing
//   with blue spots in it, red and blue eyespot at the inner corner, paler copy below, six walking legs: DELTA "Papilio" (delta-intkey.com); tail at vein 4: Wikipedia
//   "Papilionidae".
//   Flight: about 9 beats a second through about 103 to 124 degrees, the abdomen swinging against the body: PMC7328400, "The reverse flight of a monarch butterfly..." (one single monarch; used for all three).
// By eye: the monarch's whole hind wing yellow-brown below and the larger white spots by its fore wing tip, wing outlines, where each vein runs, sizes, body colours, leg angles. The wings beat twice a second here, because 9 beats cannot be seen in a video.

import * as THREE from 'three';
import { smin, segment } from './lib/solidMesh.js';
import { blob, painted, wave } from './lib/quadruped.js';
import { shell, leg, plane, lens } from './lib/insect.js';
import { sweep } from './lib/sweep.js';
import { coated, fur, jointed, tightBounds } from './lib/arthropod.js';

export const meta = {
  name: 'butterfly',
  summary: 'A realistic butterfly: monarch, blue morpho or swallowtail, flying or resting with wings closed or slowly opening.',
  notes: 'The wings beat in slow motion. Undersides differ from the tops.',
  tags: ['animal', 'nature', 'sky'],
  floats: p => p.pose === 'flying',
  floatsNote: 'flying floats; resting stands on the ground',
  params: {
    color: { type: 'color', default: null, doc: 'wing colour; default is the natural one' },
    species: { type: 'enum', values: ['monarch', 'morpho', 'swallowtail'], default: 'monarch', doc: 'wing shape and pattern' },
    pose: { type: 'enum', values: ['flying', 'closed', 'open'], default: 'flying', doc: 'closed, open = resting' },
  },
  ownColor: p => KINDS[p.species].color,
  animatable: {},
};

// Wings lie in a plane: x = towards the head, y = away from the body, 1 = 10 mm. edge = outline from the hinge along the front edge and back along the inner one;
// rim = the stretch of it that is the outer margin; veins = [from, to the margin]; cell = the closed middle cell. scallop = how deep the margin dips between veins.
const KINDS = {
  monarch: {
    color: '#e8741c',
    fore: { mid: [0.7, 2.6], rim: [4, 10], scallop: 0.03, edge: [[0.1, 0], [0.75, 0.9], [1.5, 2.2], [2.05, 3.5], [2.3, 4.4], [2.2, 4.85], [1.8, 4.92], [1.1, 4.5], [0.5, 4.28], [-0.1, 4.15], [-0.45, 3.95], [-0.5, 3.4], [-0.42, 2.2], [-0.35, 1], [-0.25, 0.1]],
      cell: [[0, 0.1], [1.3, 2.35], [0.8, 2.25], [0.35, 2.55], [-0.02, 0.1]], veins: [[0.15, 0.2, 1.4, 2.05], [1.3, 2.35, 2.13, 3.75], [1.3, 2.35, 2.3, 4.5], [1.25, 2.35, 2.05, 4.92], [1.1, 2.3, 1.55, 4.75], [0.8, 2.25, 1.05, 4.47], [0.5, 2.47, 0.5, 4.28], [0.35, 2.55, 0, 4.18], [0.17, 1.6, -0.42, 3.97], [-0.1, 0.1, -0.5, 3.3]] },
    hind: { mid: [-1.4, 1.5], rim: [3, 10], scallop: 0.05, edge: [[0.1, 0], [0.35, 0.7], [0.4, 1.5], [0.2, 2.4], [-0.25, 3], [-0.9, 3.3], [-1.6, 3.25], [-2.3, 2.85], [-2.85, 2.15], [-3.15, 1.35], [-3.15, 0.65], [-2.8, 0.3], [-1.9, 0.18], [-0.9, 0.1], [-0.15, 0.02]],
      cell: [[0, 0.1], [-0.55, 1.9], [-0.95, 1.65], [-1.35, 1.2], [-0.05, 0.08]], veins: [[0, 0.1, 0.2, 2.4], [-0.4, 1.5, -0.25, 3], [-0.55, 1.9, -0.95, 3.3], [-0.9, 1.7, -1.7, 3.2], [-1.25, 1.35, -2.4, 2.78], [-1.35, 1.2, -2.95, 1.95], [-1, 0.9, -3.17, 1.1], [-0.1, 0.08, -3, 0.42]] },
  },
  morpho: {
    color: '#1f78e8',
    fore: { mid: [0.7, 2.4], rim: [4, 10], scallop: 0.04, edge: [[0.1, 0], [0.8, 0.8], [1.7, 2], [2.35, 3.3], [2.5, 4.2], [2.25, 4.62], [1.6, 4.45], [0.95, 4.08], [0.3, 3.88], [-0.35, 3.78], [-0.7, 3.5], [-0.75, 2.9], [-0.6, 1.8], [-0.45, 0.9], [-0.25, 0.1]],
      cell: [[0, 0.1], [1.25, 1.95], [0.8, 1.95], [0.3, 2.15], [-0.02, 0.1]], veins: [[0.15, 0.2, 1.75, 2.05], [1.25, 1.95, 2.4, 3.5], [1.25, 1.95, 2.5, 4.2], [1.2, 1.95, 2.25, 4.62], [1.05, 1.95, 1.6, 4.45], [0.8, 1.95, 0.95, 4.08], [0.5, 2.05, 0.3, 3.88], [0.3, 2.15, -0.35, 3.78], [0.15, 1.35, -0.7, 3.45], [-0.1, 0.1, -0.74, 2.8]] },
    hind: { mid: [-1.6, 1.6], rim: [3, 10], scallop: 0.09, edge: [[0.1, 0], [0.4, 0.7], [0.45, 1.6], [0.2, 2.6], [-0.4, 3.25], [-1.2, 3.45], [-2.1, 3.2], [-2.9, 2.6], [-3.4, 1.8], [-3.6, 1], [-3.35, 0.55], [-2.6, 0.35], [-1.6, 0.22], [-0.7, 0.1], [-0.15, 0.02]],
      cell: [[0, 0.1], [-0.55, 1.8], [-0.95, 1.6], [-1.35, 1.2], [-0.05, 0.08]], veins: [[0, 0.1, 0.2, 2.6], [-0.4, 1.4, -0.4, 3.25], [-0.55, 1.8, -1.2, 3.45], [-0.9, 1.65, -2.1, 3.2], [-1.25, 1.35, -2.9, 2.6], [-1.35, 1.2, -3.42, 1.75], [-1, 0.9, -3.58, 0.95], [-0.1, 0.08, -3.1, 0.47]] },
  },
  swallowtail: {
    color: '#f2d875',
    fore: { mid: [0.7, 2.3], rim: [4, 9], scallop: 0.02, edge: [[0.1, 0], [0.85, 1], [1.65, 2.3], [2.15, 3.5], [2.28, 4.2], [1.95, 4.45], [1.2, 4.22], [0.5, 3.98], [-0.2, 3.78], [-0.62, 3.5], [-0.62, 2.9], [-0.48, 1.8], [-0.35, 0.9], [-0.25, 0.1]],
      cell: [[0, 0.1], [1.35, 2.35], [0.85, 2.4], [0.3, 2.5], [-0.02, 0.1]], veins: [[0.15, 0.2, 1.6, 2.2], [1.35, 2.35, 2.15, 3.5], [1.35, 2.35, 2.28, 4.2], [1.3, 2.35, 1.95, 4.45], [1.1, 2.37, 1.45, 4.3], [0.85, 2.4, 0.9, 4.1], [0.55, 2.45, 0.35, 3.94], [0.3, 2.5, -0.2, 3.78], [0.15, 1.6, -0.62, 3.45], [-0.1, 0.1, -0.6, 2.7]] },
    hind: { mid: [-1.4, 1.2], rim: [3, 15], scallop: 0.15, edge: [[0.1, 0], [0.3, 0.6], [0.3, 1.3], [0.05, 2], [-0.4, 2.45], [-1.1, 2.62], [-1.8, 2.45], [-2.45, 2.08], [-2.95, 1.86], [-3.4, 1.86], [-3.85, 1.9], [-4, 1.79], [-3.85, 1.7], [-3.35, 1.63], [-2.95, 1.48], [-2.95, 1], [-2.95, 0.55], [-2.6, 0.35], [-1.7, 0.25], [-0.8, 0.15], [-0.15, 0.02]],
      cell: [[0, 0.1], [-0.6, 1.6], [-1, 1.45], [-1.4, 1.05], [-0.05, 0.08]], veins: [[0, 0.1, 0.05, 2], [-0.4, 1.3, -0.4, 2.45], [-0.6, 1.6, -1.1, 2.62], [-0.95, 1.45, -1.8, 2.45], [-1.25, 1.2, -2.45, 2.08], [-1.4, 1.05, -3.95, 1.79], [-1, 0.75, -2.95, 1.0], [-0.1, 0.08, -2.85, 0.48]] },
  },
};
const SPECIES = Object.keys(KINDS), W = 5;

// p.xy = place on the wing, p.z = distance to the outer margin, flag.x = distance to any edge. M = the middle of the margin between each two veins, and the way inwards there.
const WING = `
float seg(vec2 p, vec4 s) { vec2 a = p - s.xy, b = s.zw - s.xy; return length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0)); }
float row(vec2 p, float deep, float apart, vec2 r) {                                              // one spot (or two, apart) in each space between veins
  float d = 9.0; for (int i = 0; i < COUNT; i++) { vec2 q = p - M[i].xy - M[i].zw * deep; d = min(d, length(vec2(abs(dot(q, vec2(-M[i].w, M[i].z))) - apart, dot(q, M[i].zw)) / r)); } return 1.0 - smoothstep(0.75, 1.1, d);
}
float dot2(vec2 p, vec2 c, vec2 r) { return 1.0 - smoothstep(0.8, 1.1, length((p - c) / r)); }
vec2 edgy(vec2 p, float k) { return p + k * (vec2(n3(vec3(p * 6.5, 1.0)), n3(vec3(p * 6.5, 7.0))) - 0.5); }
float gBlue = 0.0;
void eyespot(vec2 p, vec2 c, float r) {
  float d = length(p - c) / r; lay(vec3(0.07, 0.035, 0.02), 1.0 - smoothstep(1.12, 1.25, d)); lay(vec3(0.72, 0.5, 0.14), 1.0 - smoothstep(0.92, 1.0, d)); lay(vec3(0.02, 0.014, 0.012), 1.0 - smoothstep(0.62, 0.7, d));
  lay(vec3(0.3, 0.07, 0.03), (1.0 - smoothstep(0.1, 0.16, abs(d - 0.42))) * smoothstep(-0.2, 0.3, p.x - c.x)); lay(vec3(0.95, 0.95, 0.9), 1.0 - smoothstep(0.13, 0.2, length(p - c - vec2(0.06, 0.04) * r) / r));
}
void coat(vec3 p, vec2 flag) {
  vec2 w = p.xy, e = edgy(w, 0.07); float d = 9.0, rim = p.z, side = flag.x, grain = n3(vec3(w * 30.0, 2.0)), soft = n3(vec3(w * 2.2, 5.0)); bool up = gl_FrontFacing; gTurn = 0.6;
  vec2 q = w * vec2(52.0, 66.0); float n = floor(q.x), fine = 1.0 - smoothstep(0.2, 0.55, max(fwidth(q.x), fwidth(q.y))), off = fract(q.y + 0.5 * mod(n, 2.0)) - 0.5;      // rows of scales with round ends, like roof tiles, gone when too small to see
  if (fract(q.x) < 2.0 * off * off) n -= 1.0; q.x -= n; q.y += 0.5 * mod(n, 2.0);
  VEINS
  float vein = 1.0 - smoothstep(0.018, 0.045, d), thick = 1.0 - smoothstep(0.035, 0.075, d + 0.02 * grain); vec3 black = vec3(0.016, 0.011, 0.009); gT = vec3(0.86 + 0.16 * soft + 0.1 * grain);
#if SPECIES == 1
  float band = HIND == 1 ? 0.36 : 0.33; if (!up) { lay(vec3(0.74, 0.43, 0.17) * (0.85 + 0.2 * grain), 0.72 * (HIND == 1 ? 1.0 : smoothstep(2.9, 3.5, w.y))); }
  float k = 1.0 - smoothstep(band - 0.03, band + 0.03, rim + 0.05 * (n3(vec3(w * 7.0, 3.0)) - 0.5));
#if HIND == 0
  float tip = smoothstep(3.02, 3.12, e.y + 0.42 * (e.x - 1.0)) * smoothstep(0.62, 0.78, e.x); float cells = 1.0 - max(dot2(e, vec2(1.55, 3.45), vec2(0.12, 0.3)), max(dot2(e, vec2(1.22, 3.5), vec2(0.13, 0.33)), dot2(e, vec2(0.9, 3.45), vec2(0.11, 0.3))));
  k = max(k, (up ? 1.0 : 0.0) * max(tip * cells, 1.0 - smoothstep(0.07, 0.12, side)));
#else
  k = max(k, 1.0 - smoothstep(0.02, 0.05, side));
#endif
  k = max(k, up ? thick : vein * 1.0); lay(black, k);
#if HIND == 1
  if (up) lay(black, dot2(e, vec2(-1.95, 1.2), vec2(0.15, 0.11)));
#endif
  float big = up ? 1.0 : 1.45; float s = max(row(e, 0.1, 0.13, vec2(0.042, 0.036) * big), row(e, 0.24, 0.15, vec2(0.05, 0.042) * big));
#if HIND == 0
  if (up) s = max(s, max(dot2(e, vec2(1.95, 3.85), vec2(0.07, 0.13)), max(dot2(e, vec2(1.75, 4.1), vec2(0.08, 0.13)), dot2(e, vec2(1.4, 4.12), vec2(0.07, 0.1)))));
#endif
  lay(vec3(0.93, 0.89, 0.82), s);
#elif SPECIES == 2
  if (up) {
    float wide = HIND == 1 ? 0.5 : 0.42 + 0.55 * smoothstep(3.0, 4.6, w.y + 0.3 * w.x), k = 1.0 - smoothstep(wide - 0.16, wide + 0.1, rim + 0.1 * (soft - 0.5));
#if HIND == 0
    k = max(k, 1.0 - smoothstep(0.04, 0.15 + 0.06 * w.y, side + 0.4 * step(w.x, 0.35)));
#else
    k = max(k, 0.85 * (1.0 - smoothstep(0.05, 0.3, side + 0.5 * step(w.y, 0.9) * step(-0.8, w.x)))); k = max(k, 0.8 * smoothstep(0.55, 0.2, w.y) * step(w.x, -0.3));
#endif
    gBlue = 1.0 - k; gT *= 0.82 + 0.3 * soft; lay(black, k); lay(vec3(0.02, 0.04, 0.12), 0.45 * vein * (1.0 - k)); lay(vec3(0.02, 0.02, 0.04), 0.6 * smoothstep(0.75, 0.1, length(w))); lay(vec3(0.92, 0.93, 0.95), row(e, HIND == 1 ? 0.13 : 0.2, 0.0, HIND == 1 ? vec2(0.05, 0.035) : vec2(0.055, 0.05)));
  } else {
    lay(vec3(0.19, 0.1, 0.05) * (0.75 + 0.35 * soft + 0.25 * grain), 1.0); lay(vec3(0.42, 0.3, 0.17), 0.8 * (1.0 - smoothstep(0.025, 0.05, abs(rim - 0.13)))); lay(vec3(0.34, 0.1, 0.045), 0.7 * (1.0 - smoothstep(0.02, 0.05, abs(rim - 0.25))));
    lay(vec3(0.6, 0.5, 0.36), 0.65 * (1.0 - smoothstep(0.03, 0.09, abs(rim - (HIND == 1 ? 1.75 : 1.65) + 0.2 * (soft - 0.5))))); lay(vec3(0.055, 0.028, 0.016), 0.55 * vein);
#if HIND == 1
    eyespot(w, vec2(-0.12, 2.3), 0.3); eyespot(w, vec2(-1.95, 2.35), 0.2); eyespot(w, vec2(-2.35, 1.75), 0.24); eyespot(w, vec2(-2.65, 1.05), 0.27);
#else
    eyespot(w, vec2(1.62, 3.4), 0.2); eyespot(w, vec2(1.0, 3.2), 0.17); eyespot(w, vec2(0.2, 2.95), 0.25);
#endif
  }
#else
  float pale = up ? 0.0 : 1.0; vec3 dark = mix(black, vec3(0.1, 0.085, 0.05), pale); float dust = mix(0.5, 0.1 + 0.8 * step(0.45, h31(vec3(n, floor(q.y), 9.0))), fine); if (!up) gT *= vec3(1.1, 1.14, 1.35);
#if HIND == 0
  float band = 1.0 - smoothstep(0.52, 0.56, rim + 0.05 * (soft - 0.5)), root = 1.0 - smoothstep(1.1, 1.22, w.y + 0.45 * w.x); float ring = row(e, 0.17, 0.0, vec2(0.125, 0.085));
  lay(dark, root * (0.72 + 0.28 * dust) * (1.0 - 0.6 * pale)); lay(dark, band * (1.0 - ring) * (1.0 - pale * 0.75 * smoothstep(0.2, 0.3, rim) * (1.0 - smoothstep(0.42, 0.5, rim)) * dust)); lay(dark, up ? thick : vein); lay(dark, 1.0 - smoothstep(0.05, 0.09, side + 0.3 * step(w.x, 0.0)));
  lay(dark, max(dot2(e, vec2(0.92, 1.72), vec2(0.36, 0.15)), max(dot2(e, vec2(1.1, 2.34), vec2(0.42, 0.14)), dot2(e, vec2(1.62, 2.86), vec2(0.26, 0.12)))));
#else
  float band = smoothstep(0.2, 0.24, rim) * (1.0 - smoothstep(0.78, 0.84, rim + 0.16 * (n3(vec3(w * 5.0, 8.0)) - 0.5))) * smoothstep(-0.2, -0.45, w.x + 0.15 * w.y * 0.0);
  float tail = smoothstep(-2.95, -3.1, w.x) * smoothstep(1.4, 1.5, w.y); band = max(band * (1.0 - 0.4 * pale * dust), tail);
  lay(dark, band); lay(vec3(0.07, 0.2, 0.62) * (0.6 + 0.7 * dust), row(e, 0.5, 0.0, vec2(0.2, 0.12)) * (1.0 - tail)); lay(dark, up ? thick : vein); lay(dark, 1.0 - smoothstep(0.035, 0.07, side)); lay(dark, dot2(e, vec2(-0.82, 1.58), vec2(0.3, 0.05)) * (1.0 - pale));
  lay(dark, 0.9 * smoothstep(0.5, 0.3, w.y - 0.05 * w.x) * smoothstep(-2.5, -2.2, w.x) * (1.0 - pale * 0.7));
  vec2 c = vec2(-2.62, 0.66); float r = length((e - c) / vec2(0.28, 0.26)); lay(dark, 1.0 - smoothstep(1.15, 1.25, r)); lay(vec3(0.1, 0.26, 0.7), (1.0 - smoothstep(0.95, 1.05, r)) * smoothstep(0.02, 0.1, e.x - c.x)); lay(vec3(0.62, 0.06, 0.03), (1.0 - smoothstep(0.85, 0.98, r)) * smoothstep(0.08, 0.0, e.x - c.x));
#endif
#endif
  float tile = (0.72 + 0.4 * h31(vec3(n, floor(q.y), 3.0))) * mix(0.75, 1.1, smoothstep(0.0, 0.6, q.x)) * mix(0.8, 1.05, smoothstep(0.0, 0.2, 0.5 - abs(fract(q.y) - 0.5))), f = mix(1.0, tile, 0.85 * fine); gT *= f; gF *= f;
  if (vein > 0.0) { gT *= 1.0 - 0.15 * vein; }
}`;

// The outline of a wing as evenly spaced points, with the margin dipping in between veins; every point inside gets its distance to the margin.
function wing({ edge, rim, mid, scallop, veins, cell }, species, hind, ctx) {
  const N = 128, C = new THREE.CatmullRomCurve3(edge.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal'), pts = C.getSpacedPoints(N * 4).slice(0, N * 4), near = ([x, y]) => pts.reduce((b, p, i) => Math.hypot(p.x - x, p.y - y) < Math.hypot(pts[b].x - x, pts[b].y - y) ? i : b, 0);
  const from = near(edge[rim[0]]), to = near(edge[rim[1]]), ends = veins.map(v => near(v.slice(2))).filter(i => i >= from && i <= to).sort((a, b) => a - b), base = pts.map(p => p.clone()), inward = i => { const a = base[(i + pts.length - 3) % pts.length], b = base[(i + 3) % pts.length], l = Math.hypot(b.x - a.x, b.y - a.y); return [(b.y - a.y) / l, (a.x - b.x) / l]; };
  const clockwise = THREE.ShapeUtils.isClockWise(base) ? 1 : -1, stops = [...new Set([from, ...ends, to])], M = [];
  for (let k = 0; k < stops.length - 1; k++) {
    const [a, b] = [stops[k], stops[k + 1]]; if (b - a < 8) continue;
    for (let i = a; i <= b; i++) { const [nx, ny] = inward(i), d = scallop * Math.sin(Math.PI * (i - a) / (b - a)) * Math.min(1, (b - a) / 30); pts[i].x += clockwise * nx * d; pts[i].y += clockwise * ny * d; }
    const m = Math.round((a + b) / 2), [nx, ny] = inward(m); M.push([pts[m].x, pts[m].y, clockwise * nx, clockwise * ny]);
  }
  const line = pts.slice(from, to + 1), gap = (list, x, y, loop) => { let d = 9; for (let i = 0; i < list.length - (loop ? 0 : 1); i++) { const a = list[i], b = list[(i + 1) % list.length], ux = b.x - a.x, uy = b.y - a.y, k = Math.min(1, Math.max(0, ((x - a.x) * ux + (y - a.y) * uy) / (ux * ux + uy * uy || 1))); d = Math.min(d, Math.hypot(x - a.x - k * ux, y - a.y - k * uy)); } return d; };
  const flat = [[...mid]], rings = [0.36, 0.66, 0.86, 1], idx = []; for (const r of rings) for (let i = 0; i < N; i++) flat.push([mid[0] + (pts[4 * i].x - mid[0]) * r, mid[1] + (pts[4 * i].y - mid[1]) * r]);
  const face = (a, b, c) => { const [A, B, D] = [flat[a], flat[b], flat[c]]; if ((B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]) > 0) idx.push(a, c, b); else idx.push(a, b, c); };       // all faces the same way up
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; face(0, 1 + i, 1 + j); for (let r = 0; r < rings.length - 1; r++) { const a = 1 + r * N; face(a + i, a + j, a + N + i); face(a + j, a + N + j, a + N + i); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(flat.length * 3), 3)); geo.setIndex(idx); coated(geo, i => [...flat[i], gap(line, ...flat[i])]);
  const S = geo.attributes.aS; flat.forEach((p, i) => S.setY(i, i > N * (rings.length - 1) ? 0 : gap(pts, ...p, true)));

  const lines = []; const bent = (a, b, k) => { const m = [(a[0] + b[0]) / 2 - k * (b[1] - a[1]), (a[1] + b[1]) / 2 + k * (b[0] - a[0])]; lines.push([...a, ...m], [...m, ...b]); };
  for (const [a, b, c, d] of veins) bent([a, b], [c, d], hind ? -0.05 : 0.04); for (let i = 0; i < cell.length - 1; i++) bent(cell[i], cell[i + 1], i === 0 ? 0.05 : i === cell.length - 2 ? 0.04 : 0);
  const f = v => v.toFixed(3), text = `#define SPECIES ${species}\n#define HIND ${hind ? 1 : 0}\n#define COUNT ${M.length}\nconst vec4 M[${M.length}] = vec4[${M.length}](${M.map(m => `vec4(${m.map(f)})`).join(', ')});\n` + WING.replace('VEINS', lines.map(l => `d = min(d, seg(w, vec4(${l.map(f)})));`).join(' '));
  const m = painted(ctx.mat.solid(0xffffff, { rough: 1, rim: 0 }), `butterfly-wing-${species}-${hind}`, text); m.side = THREE.DoubleSide;
  if (species === 2) {                                                                            // the blue comes from the structure of the scales: bright face on, deep violet from the side
    const paint = m.onBeforeCompile;
    m.onBeforeCompile = s => { paint(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat facing = abs(dot(normal, normalize(vViewPosition))); diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.5, 0.22, 0.6), vec3(0.95, 1.35, 1.25), smoothstep(0.1, 0.95, facing)), gBlue);'); };
  }
  return { geo, flat, m };
}

const BODY = `
void coat(vec3 p, vec2 flag) {
  float grain = n3(p * 8.0), az = abs(p.z); vec3 c = vec3(0.02, 0.016, 0.014);
#if SPECIES == 1
  float cells = 0.0; vec3 q = p * vec3(1.7, 1.7, 1.7) + 0.35; vec3 f = fract(q) - 0.5; cells = (1.0 - smoothstep(0.2, 0.27, length(f.xy))) * step(0.45, h31(floor(vec3(q.xy, step(0.0, p.z)) )));
#if PART == 2
  cells *= 0.0; cells = 0.5 * (1.0 - smoothstep(0.06, 0.12, abs(fract(p.x * 0.95) - 0.5))) * smoothstep(-0.2, -0.5, p.y);
#else
  cells *= smoothstep(0.45, 0.7, az) * (PART == 1 ? smoothstep(1.0, 0.6, p.y) : 1.0);
#endif
  c = mix(c, vec3(0.88, 0.85, 0.8), cells);
#elif SPECIES == 2
  c = mix(vec3(0.045, 0.032, 0.026), vec3(0.2, 0.12, 0.07), smoothstep(0.2, -0.8, p.y));
#else
  c = mix(vec3(0.8, 0.66, 0.26), c, 1.0 - smoothstep(0.42, 0.62, az + (PART == 3 ? 0.0 : 0.25 * step(p.y, 0.0) * 4.0) + 0.1 * grain)); if (PART == 2) c = mix(c, vec3(0.02), (1.0 - smoothstep(0.08, 0.14, abs(p.y + 0.25))) * 0.9);
#endif
#if PART == 2
  float s = fract(p.x * 0.95 + 0.5); c *= 0.6 + 0.5 * smoothstep(0.0, 0.2, s) * smoothstep(1.0, 0.9, s);
#endif
  lay(c * (0.7 + 0.6 * grain), 1.0);
}`;

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, name = params.species || 'monarch', pose = params.pose || 'flying', K = KINDS[name], N = SPECIES.indexOf(name) + 1, flying = pose === 'flying', closed = pose === 'closed';
  const object = new THREE.Group(), group = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group();
  object.add(group); group.add(body); body.add(head, tail); head.position.set(2.75, 0.2, 0); tail.position.set(-1.6, -0.1, 0);
  const coat = (part, both = false) => { const m = keep(painted(ctx.mat.solid(N === 3 ? 0x8a7a50 : 0x3a3028, { rough: 0.85, rim: 0.12 }), `butterfly-body-${N}-${part}`, `#define SPECIES ${N}\n#define PART ${part}\n${BODY}`)); if (both) m.side = THREE.DoubleSide; return m; };
  const mesh = (geo, m, to, label = '') => { const o = new THREE.Mesh(keep(geo), m); o.name = label; to.add(o); return o; };

  const chest = shell((x, y, z) => smin(blob(x, y, z, [0, 0, 0], [2.2, 1.5, 1.45]), segment(x, y, z, [1.4, 0.1, 0], [2.6, 0.15, 0], 0.6, 0.45), 0.4), [-2.6, -2, -1.9], [3.2, 2, 1.9], 0.36); mesh(chest, coat(1), body);
  const belly = shell((x, y, z) => { const u = x * 0.95 + 0.5, q = u - Math.floor(u); return smin(blob(x, y + 0.012 * x * x, z, [-3.9, -0.02, 0], [4.3, 0.95, 0.92]), segment(x, y, z, [0.6, 0.05, 0], [-0.8, 0, 0], 0.55, 0.65), 0.4) - (x < -0.6 && x > -7.2 ? 0.05 * Math.sin(Math.PI * q) : 0); }, [-8.7, -1.8, -1.4], [1.4, 1.4, 1.4], 0.31); mesh(belly, coat(2), tail);
  const skull = shell((x, y, zz) => { const z = Math.abs(zz); return smin(blob(x, y, z, [0.1, 0, 0], [0.85, 0.95, 0.95]), smin(segment(x, y, z, [0.55, -0.5, 0.26], [1.15, -0.25, 0.3], 0.26, 0.24), segment(x, y, z, [1.15, -0.25, 0.3], [1.4, 0.3, 0.32], 0.24, 0.1), 0.1), 0.2); }, [-1.1, -1.3, -1.3], [1.9, 1.3, 1.3], 0.2); mesh(skull, coat(3), head);
  mesh(fur(chest, 2500, 0.65, ctx.rng), coat(1, true), body); mesh(fur(belly, 900, 0.34, ctx.rng), coat(2, true), tail); mesh(fur(skull, 350, 0.34, ctx.rng, p => Math.abs(p.z) > 0.75 ? 0 : 1), coat(3, true), head);
  const eye = keep(coated(new THREE.SphereGeometry(1, 18, 12), () => [0, 0, 0])); eye.setAttribute('aC', eye.attributes.position.clone()); const eyeM = keep(lens(ctx, N === 2 ? 0x4a2412 : 0x1d130e));
  for (const s of [1, -1]) { const o = new THREE.Mesh(eye, eyeM); o.name = 'eye'; o.position.set(0.22, 0.12, s * 0.66); o.scale.set(0.68, 0.76, 0.5); o.rotation.y = -s * 0.25; head.add(o); }

  const horn = keep(ctx.mat.solid(N === 2 ? 0x2a1a12 : 0x120d0b, { rough: 0.5, rim: 0.25 }));
  const feelers = [1, -1].map(s => { const g = sweep(THREE, 26, 6, u => (u > 0.8 ? 0.085 + 0.15 * Math.sin(Math.min(1, (u - 0.8) / 0.2) * Math.PI * 0.62) : 0.085) * (u > 0.97 ? Math.sqrt(Math.max(0, (1 - u) / 0.03)) : 1), true); mesh(g.geo, horn, head, 'antenna'); return { g, s }; });
  const coil = sweep(THREE, 56, 7, u => 0.095 - 0.05 * u, true); mesh(coil.geo, keep(ctx.mat.solid(0x2b1a10, { rough: 0.35, rim: 0.3 })), head, 'proboscis');
  coil.set(u => { const a = 1.9 - u * 4.6 * Math.PI, r = 0.62 * (1 - 0.8 * u); return u < 0.06 ? [0.72 + (1.18 + 0.62 * Math.cos(1.9) - 0.72) * u / 0.06, -0.55 + (-1.12 + 0.62 * Math.sin(1.9) + 0.55) * u / 0.06, 0] : [1.18 + r * Math.cos(a), -1.12 + r * Math.sin(a), 0]; });

  const parts = { fore: wing(K.fore, N, false, ctx), hind: wing(K.hind, N, true, ctx) }; for (const p of Object.values(parts)) { keep(p.geo); keep(p.m); }
  const yaw = { fore: closed ? -0.42 : pose === 'open' ? -0.06 : 0.04, hind: closed ? 0.08 : 0 }, hinge = { fore: 0.75, hind: -0.55 };
  const roots = [1, -1].map(s => { const r = new THREE.Group(); r.position.set(0, 0.75, s * 0.85); r.scale.z = s; body.add(r); for (const k of ['fore', 'hind']) { const o = new THREE.Mesh(parts[k].geo, parts[k].m); o.name = k; o.frustumCulled = false; r.add(o); } return r; });
  // Both wings of a side bend along one and the same surface, the hind one a little below it, so they never cut through each other.
  const bend = flex => { for (const k of ['fore', 'hind']) {
    const c = Math.cos(yaw[k]), q = Math.sin(yaw[k]), P = parts[k].geo.attributes.position;
    parts[k].flat.forEach(([x, y], i) => { const X = W * (x * c + y * q) + hinge[k], Y = Math.max(0, W * (y * c - x * q)), far = Y / 25; P.setXYZ(i, X, 25 * flex * far * far + (closed ? 0.1 : 0.5) * Math.sin(Math.PI * Math.min(1, far * 1.1)) + 0.07 * Math.sin(X * 1.3 + Y * 0.5) * Math.min(1, far * 4) - (k === 'hind' ? 0.16 : 0), Y); });
    P.needsUpdate = true; parts[k].geo.computeVertexNormals(); parts[k].geo.computeBoundingBox(); parts[k].geo.computeBoundingSphere();
  } };

  const FLOOR = -4.6, legM = keep(ctx.mat.solid(N === 3 ? 0x2a2114 : 0x14100e, { rough: 0.55, rim: 0.3 })), six = name === 'swallowtail';
  const LEGS = [[[1.15, -0.95, 0.5], [1.45, -1.5, 0.8], [4.0, 2.0], [1.9, 1.9, 1.7]], [[0.2, -1.1, 0.55], [0.25, -1.7, 0.95], [0.9, 3.7], [2.1, 2.2, 1.8]], [[-0.8, -0.95, 0.5], [-1.1, -1.5, 0.9], [-2.9, 3.1], [2.1, 2.3, 1.9]]];
  const legs = [1, -1].flatMap(s => LEGS.map(([root, hip, foot, len], i) => { const tiny = i === 0 && !six, g = jointed(tiny ? [0.14, 0.14, 0.13, 0.12, 0.09] : [0.2, 0.18, 0.15, 0.11, 0.07], 6, 4, 0.16); mesh(g.geo, legM, group, tiny ? 'tiny leg' : 'leg').frustumCulled = false; return { g, s, i, root, hip, foot, len, tiny }; }));

  const T = 0.5, at = new THREE.Vector3(), M4 = new THREE.Matrix4();
  const update = t => {
    const ph = 2 * Math.PI * t / T, up = Math.sin(ph), v = Math.cos(ph);
    if (flying) { body.position.set(0.3 * wave(t, 2), -0.9 * Math.sin(ph - 0.35) + 0.5 * wave(t, 3), 0.4 * wave(t, 2, 1)); body.rotation.set(0.05 * wave(t, 3), 0, 0.16 + 0.09 * Math.sin(ph + 0.6)); tail.rotation.z = -0.02 - 0.16 * Math.sin(ph + 0.6); }
    else { body.position.set(0, 0.04 * wave(t, 5), 0); body.rotation.set(0, 0, 0.1); tail.rotation.z = 0.04 + 0.02 * wave(t, 7); }
    const raise = flying ? 0.3 + 0.97 * up : closed ? Math.PI / 2 + 0.005 + 0.012 * wave(t, 3) : 0.52 - 0.36 * Math.cos(2 * Math.PI * t / 6);
    for (const r of roots) r.rotation.x = r.scale.z * -raise;
    bend(flying ? -0.13 * v - 0.02 : closed ? 0 : 0.03);
    head.rotation.set(0, flying ? 0 : 0.1 * wave(t, 2), flying ? -0.1 : -0.05);
    for (const { g, s } of feelers) { const a = 0.35 * wave(t, 5, s) + (flying ? 0.25 * v : 0), b = 0.3 * wave(t, 7, 2 * s); g.set(u => [0.6 + 5.4 * u, 0.75 + 4.1 * u + 1.1 * Math.sin(u * 2.4) + a * u * u, s * (0.3 + 3.1 * u + b * u * u)]); }
    body.updateMatrix(); M4.copy(body.matrix);
    for (const l of legs) {
      const inBody = p => at.set(p[0], p[1], p[2] * l.s).applyMatrix4(M4).toArray(), w = 0.08 * wave(t, 5, l.i + l.s);
      const J = l.tiny ? [l.root, [1.75, -1.5, 0.62], [2.05, -1.2, 0.72], [1.5, -1.75, 0.66], [1.15, -1.95, 0.6]].map(inBody)
        : flying ? [l.root, l.hip, ...[[[0.9, -2.5, 1.2], [-0.5, -2.9, 1.1], [-1.7, -2.8, 0.9]], [[-0.8, -2.8, 1.5], [-2.3, -2.6, 1.3], [-3.9, -2.4, 1.0]], [[-2.4, -2.2, 1.4], [-4.3, -2.0, 1.2], [-6.0, -1.7, 0.9]]][l.i].map(([x, y, z], k) => [x, y + w * (k + 1), z])].map(inBody)
          : leg(inBody(l.root), inBody(l.hip), [l.foot[0], FLOOR + 0.06, l.foot[1] * l.s], l.len, 0.4);
      l.g.set(J, l.tiny || flying ? [0, 0, 1] : plane(J));
    }
  };
  const setColor = hex => { for (const p of Object.values(parts)) { p.m.color.setHex(hex); if (p.m.userData.rimColor) p.m.userData.rimColor.value.setHex(hex).lerp(new THREE.Color(0xffffff), 0.6); } };
  setColor(ctx.color(params.color || K.color));
  if (flying) group.rotation.set(0.62, -0.75, 0); else group.rotation.y = closed ? -0.35 : -0.8;                                   // flying: banked, so the tops of the wings show
  const times = flying ? Array.from({ length: 288 }, (_, i) => i / 24) : Array.from({ length: 48 }, (_, i) => i / 4), bounds = tightBounds(object, update, times, 0.12); if (!flying) bounds.min.y += 0.12;
  return {
    object, bounds, update, setColor,
    setGlow(v) { ctx.mat.setGlow(group, 0.7 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
