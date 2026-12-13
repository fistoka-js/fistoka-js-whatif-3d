// Prop: spider. An orb-weaver, a tarantula or a jumping spider, standing, walking or hanging head down on a silk thread.
// Exports: meta, build(params, ctx). Everything that moves is a pure function of t. It faces +x; one unit is about 1 mm (orb-weaver) to 1 cm (tarantula).
// Sources (the Wikipedia pages were opened; the others were read only as search extracts). All: two body parts joined by a narrow stalk, eight legs of seven parts (coxa, trochanter, femur, patella, tibia, metatarsus, tarsus),
//   small pedipalps, usually three pairs of spinnerets, at least four legs on the ground in a walk: Wikipedia "Spider". Legs 1 and 3 of one side step
//   with 2 and 4 of the other: Spagna et al. 2011, J. Arachnology 39 (running Hololena; used here for all three kinds).
//   Orb-weaver: eight eyes in two rows, the side pair touching and far from the middle four: Australasian Arachnological Society "Araneidae";
//   abdomen with shoulders, widest in front, banded legs with short spines: British Arachnological Society, garden spider sheet; white cross of four
//   or more spots, hangs head down: Wikipedia "Araneus diadematus".
//   Tarantula: eyes on a small mound at the front of the carapace, long finger-shaped rear spinnerets: Gallon, "The Natural History of Tarantula
//   Spiders" (British Tarantula Society); fangs point down, two or four spinnerets: Wikipedia "Tarantula"; pads of hair on the feet: Australian Faunal
//   Directory "Theraphosidae"; orange knees and pale leg rings on black: Wikipedia "Brachypelma hamorii"; a foot is down 0.68 of a step: PMC6935789
//   (Grammostola rosea; used here for all three kinds).
//   Jumping spider: huge front middle eyes, smaller ones beside them, a very small pair and then a pair further back, flat upright face, front four legs thicker: Wikipedia
//   "Jumping spider"; white band, triangle and two spots on the abdomen, shiny green jaws: Wikipedia "Phidippus regius", "Phidippus audax".
// By eye: hanging on a thread for the tarantula and the jumping spider (a source was found only for the orb-weaver in its web), the light hairs on the
//   tarantula's abdomen, all sizes, leg angles, the sway, the step times and the colours not named above.

import * as THREE from 'three';
import { smin, smax, segment } from './lib/solidMesh.js';
import { blob, painted, wave } from './lib/quadruped.js';
import { shell, limb, leg, plane } from './lib/insect.js';
import { sweep } from './lib/sweep.js';
import { fur, jointed, legFur, onto, tightBounds } from './lib/arthropod.js';

export const meta = {
  name: 'spider',
  summary: 'A realistic spider: orb-weaver, tarantula or jumping spider, standing, walking or hanging on a silk thread.',
  notes: 'It walks on the spot.',
  tags: ['animal', 'nature'],
  floats: p => p.pose === 'hanging',
  floatsNote: 'hanging floats; the others stand on the ground',
  params: {
    color: { type: 'color', default: '#b5702f', doc: 'body colour; on the tarantula, the knees' },
    kind: { type: 'enum', values: ['orb-weaver', 'tarantula', 'jumping'], default: 'orb-weaver', doc: 'orb-weaver = white cross; jumping = huge front eyes' },
    pose: { type: 'enum', values: ['standing', 'walking', 'hanging'], default: 'standing', doc: 'hanging = head down' },
  },
  animatable: {},
};

// Body parts are distances in the spider's own axes: carapace round (0, 0, 0), abdomen round its stalk. legs: [hip, foot when standing, foot when hanging, [thigh, knee + shin, foot]].
const coxae = (d, x, y, z, legs, r) => { for (const { hip } of legs) d = smin(d, segment(x, y, z, hip.map((v, k) => v * (k === 2 ? 0.45 : 0.6)), hip.map((v, k) => k === 2 ? v * 0.95 : v), r, r * 0.95), r * 0.5); return d; };
const legs = rows => rows.map(([hip, foot, hang, len]) => ({ hip, foot, hang, len }));
const KINDS = {
  'orb-weaver': {
    H: 2.5, T: 0.9, reach: 1.1, lift: 1.1, rise: 1.0, stalk: [-1.75, 0.05, 0], back: [0.55, 0.3],
    legs: legs([[[0.95, -0.3, 1.0], [5.6, 3.7], [6.9, 2.1], [3.5, 3.9, 3.1]], [[0.35, -0.35, 1.2], [2.9, 5.5], [5.3, 3.6], [3.3, 3.6, 2.9]], [[-0.3, -0.35, 1.2], [-1.2, 4.6], [-0.6, 4.1], [2.2, 2.2, 1.9]], [[-0.8, -0.35, 1.1], [-4.6, 5.1], [-5.4, 4.5], [3.2, 3.4, 2.7]]]),
    thick: [0.36, 0.33, 0.33, 0.27, 0.26, 0.19, 0.11, 0.055], palp: [[1.2, -0.3, 0.45], [2, 0, 0.8], [2.75, -0.05, 0.9], [3.15, -0.75, 0.8], [3.2, -1.5, 0.65]], palpR: [0.2, 0.19, 0.17, 0.15, 0.1],
    prosoma(x, y, zz, legs) {
      const z = Math.abs(zz); let d = blob(x, y, z, [-0.1, 0, 0], [1.65, 0.8, 1.4]); d = smin(d, blob(x, y, z, [1.15, 0.2, 0], [0.85, 0.66, 0.8]), 0.5);
      d = coxae(d, x, y, z, legs, 0.34); return smin(d, segment(x, y, z, [-1.2, 0.02, 0], [-2, 0.06, 0], 0.32, 0.22), 0.25);
    },
    abdomen(x, y, zz) {
      const z = Math.abs(zz); let d = blob(x, y, z, [-2.2, 1.0, 0], [2.5, 1.85, 1.95]); d = smin(d, blob(x, y, z, [-1.35, 1.45, 0.95], [1.15, 1.1, 1.25]), 0.8);
      d = smin(d, blob(x, y, z, [-3.9, 0.55, 0], [1.2, 1.0, 1.0]), 0.7); return smin(d, segment(x, y, z, [0.15, 0, 0], [-0.9, 0.3, 0], 0.22, 0.5), 0.35);
    },
    box: [[-2.4, -1.3, -1.9], [2.4, 1.3, 1.9], 0.25], belly: [[-5.6, -1.4, -2.6], [0.8, 3.2, 2.6], 0.36], jaws: [[0.9, -2.1, -1], [2.5, 0.5, 1], 0.17],
    jaw: (x, y, z) => segment(x, y, z, [1.6, -0.15, 0.33], [1.78, -1.0, 0.35], 0.37, 0.25), fang: [[1.86, -1.14, 0.42], [1.86, -1.3, 0.3], [1.82, -1.28, 0.14], [1.78, -1.2, 0.05]], fangR: 0.065,
    eyes: [[1.95, 0.4, 0.2, 0.125], [1.8, 0.68, 0.17, 0.115], [1.6, 0.28, 0.74, 0.1], [1.46, 0.42, 0.78, 0.1]], lookFrom: [1.2, 0.2],
    silk: [-4.85, -0.2], spin: [[[-4.4, 0.05, 0.24], [-4.75, -0.32, 0.22], 0.2], [[-4.65, 0.1, 0.2], [-5.02, -0.2, 0.15], 0.17], [[-4.5, 0, 0.1], [-4.8, -0.3, 0.07], 0.1]],
    hair: [420, 900, 0.3, 0.33], legHair: 120, size: (u, l) => u > 6.9 ? [0.1, 0.02, 0.3] : l.n < 8 && u > 2 && Math.abs(Math.sin(u * 37 + l.n)) > 0.72 ? [0.5, 0.034, 1.1] : [0.26, 0.016, 0.6],
  },
  tarantula: {
    H: 3.1, T: 1.6, reach: 1.6, lift: 1.5, rise: 0.62, stalk: [-2.75, 0, 0], back: [0.5, 0.25],
    legs: legs([[[1.7, -0.55, 1.65], [7.6, 4.1], [10.6, 5.2], [4.3, 4.6, 3.7]], [[0.65, -0.6, 2.0], [4.2, 6.7], [5.4, 9.6], [4, 4.3, 3.5]], [[-0.55, -0.6, 2.0], [-2.2, 6.7], [-3.4, 9.6], [3.7, 4.0, 3.4]], [[-1.65, -0.55, 1.65], [-7.4, 5], [-9.6, 6.6], [4.3, 4.6, 4.2]]]),
    thick: [0.62, 0.6, 0.6, 0.58, 0.52, 0.44, 0.39, 0.33], palp: [[1.9, -0.5, 1.0], [3, 0.35, 1.7], [4.6, 0.45, 2.1], [5.75, -0.75, 2.1], [6.35, -2.1, 2]], palpR: [0.48, 0.46, 0.42, 0.38, 0.3],
    prosoma(x, y, zz, legs) {
      const z = Math.abs(zz); let d = blob(x, y, z, [-0.1, 0, 0], [2.6, 1.15, 2.2]); d = smin(d, blob(x, y, z, [1.6, 0.25, 0], [1.2, 0.98, 1.25]), 0.6);
      d = smin(d, blob(x, y, z, [2.05, 1.08, 0], [0.45, 0.34, 0.55]), 0.2); d = smax(d, -blob(x, y, z, [-0.45, 1.24, 0], [0.2, 0.3, 0.5]), 0.3);
      d = coxae(d, x, y, z, legs, 0.56); return smin(d, segment(x, y, z, [-2, 0, 0], [-3.1, 0, 0], 0.5, 0.34), 0.3);
    },
    abdomen(x, y, z) { const d = smin(blob(x, y, z, [-2.9, 0.55, 0], [2.95, 2.0, 2.15]), blob(x, y, z, [-3.5, 0.5, 0], [2.3, 2.05, 2.3]), 0.8); return smin(d, segment(x, y, z, [0.2, 0, 0], [-0.9, 0.2, 0], 0.36, 0.6), 0.35); },
    box: [[-3.5, -1.8, -2.9], [3.2, 1.8, 2.9], 0.36], belly: [[-6.6, -2.2, -2.9], [0.8, 3.1, 2.9], 0.46], jaws: [[1.5, -1.6, -1.6], [5, 1.1, 1.6], 0.27],
    jaw: (x, y, z) => smin(segment(x, y, z, [2.2, 0.05, 0.64], [3.75, 0.05, 0.66], 0.64, 0.62), segment(x, y, z, [3.75, 0, 0.66], [3.9, -0.55, 0.64], 0.6, 0.34), 0.3), fang: [[3.95, -0.6, 0.62], [4.12, -1.15, 0.6], [3.9, -1.7, 0.56], [3.5, -2.0, 0.52]], fangR: 0.17,
    eyes: [[2.42, 1.2, 0.15, 0.12], [2.36, 1.13, 0.42, 0.11], [2.02, 1.35, 0.4, 0.1], [2.08, 1.4, 0.24, 0.07]], lookFrom: [2.0, 0.9],
    silk: [-7.0, 0.35], spin: [[[-5.5, -0.15, 0.42], [-6.2, -0.1, 0.5], 0.26, [-7.1, 0.35, 0.27]], [[-5.3, -0.5, 0.25], [-5.75, -0.7, 0.25], 0.15]],
    hair: [650, 1400, 0.5, 0.75], legHair: 285, size: (u, l) => u > (l.n < 8 ? 6.3 : 3.6) ? [0.26, 0.04, 0.9] : [0.62, 0.028, 0.75],
  },
  jumping: {
    H: 2.35, T: 0.7, reach: 0.9, lift: 0.95, rise: 0.75, stalk: [-1.95, -0.1, 0], back: [0.5, 0.25],
    legs: legs([[[1.2, -0.95, 1.45], [4.1, 5.1], [3.9, 5.0], [2.2, 2.5, 1.7]], [[0.3, -1.0, 1.7], [1.15, 5.2], [1.2, 5.5], [1.9, 2.2, 1.6]], [[-0.5, -0.85, 1.6], [-1.9, 4.9], [-1.7, 5.1], [1.9, 2.1, 1.7]], [[-1.2, -0.8, 1.45], [-4.5, 3.4], [-4.6, 3.2], [2.2, 2.4, 1.8]]]),      // the front legs spread wide, so all four front eyes stay free
    thick: [0.46, 0.45, 0.48, 0.42, 0.4, 0.31, 0.22, 0.15], palp: [[1.4, -0.75, 0.85], [2.2, -0.65, 1.3], [2.85, -0.8, 1.2], [3.0, -1.4, 0.9], [2.85, -1.8, 0.7]], palpR: [0.26, 0.26, 0.26, 0.26, 0.2],
    prosoma(x, y, zz, legs) {
      const z = Math.abs(zz); let d = blob(x, y, z, [-0.2, 0.1, 0], [2.05, 1.35, 1.75]); d = smin(d, blob(x, y, z, [0.9, 0.35, 0], [1.5, 1.25, 1.75]), 0.5); d = smax(d, x - 1.85, 0.5);
      d = coxae(d, x, y, z, legs, 0.42); return smin(d, segment(x, y, z, [-1.5, -0.2, 0], [-2.3, -0.12, 0], 0.4, 0.28), 0.25);
    },
    abdomen(x, y, z) { const d = smin(blob(x, y, z, [-2.2, 0.35, 0], [2.3, 1.5, 1.65]), blob(x, y, z, [-3.4, 0.2, 0], [1.4, 1.05, 1.1]), 0.7); return smin(d, segment(x, y, z, [0.15, 0, 0], [-0.8, 0.15, 0], 0.28, 0.5), 0.3); },
    box: [[-2.8, -1.8, -2.2], [2.5, 2, 2.2], 0.3], belly: [[-5.4, -1.7, -2.2], [0.8, 2.4, 2.2], 0.34], jaws: [[0.9, -2.7, -1.3], [2.7, 0.1, 1.3], 0.2],
    jaw: (x, y, z) => segment(x, y, z, [1.5, -0.75, 0.43], [1.7, -1.7, 0.4], 0.44, 0.3), fang: [[1.8, -1.88, 0.5], [1.83, -2.08, 0.36], [1.78, -2.05, 0.18], [1.74, -1.97, 0.06]], fangR: 0.085,
    eyes: [[1.85, 0.22, 0.57, 0.53], [1.6, 0.48, 1.36, 0.33], [0.55, 1.3, 1.45, 0.09], [-0.35, 1.35, 1.35, 0.27]], lookFrom: [0.6, 0.2],
    silk: [-4.95, 0], spin: [[[-4.5, 0.1, 0.22], [-4.95, -0.12, 0.2], 0.17], [[-4.6, 0.25, 0.16], [-5.05, 0.12, 0.12], 0.14], [[-4.5, 0, 0.08], [-4.8, -0.1, 0.06], 0.08]],
    hair: [1500, 1200, 0.24, 0.36], legHair: 165, size: (u, l) => u > (l.n < 8 ? 6.6 : 5) ? [0.17, 0.024, 0.8] : l.n > 7 ? [0.42, 0.026, 1] : [0.36, 0.022, 0.8],
  },
};

// PART 1 carapace, 2 abdomen, 3 jaws, 4 legs and palps (p.x = how far along, in joints; p.y = number of the leg, 8 and 9 = palps), 5 spinnerets. flag.y = 1 on hairs.
const COAT = `
float oval(vec2 q, vec2 c, vec2 r) { return 1.0 - smoothstep(0.7, 1.1, length((q - c) / r)); }
void coat(vec3 p, vec2 flag) {
  float grain = n3(p * 9.0), soft = n3(p * 1.7), az = abs(p.z), u = p.x; gT = vec3(0.8 + 0.35 * grain);
#if KIND > 1 && PART != 3
  gT *= 0.72 + 0.56 * n3(p * vec3(7.0, 19.0, 19.0));                                            // short fur too fine to model
#endif
#if KIND == 1
#if PART == 1
  lay(vec3(0.1, 0.045, 0.02), 0.75 * (1.0 - smoothstep(0.1, 0.32, az + 0.12 * soft)) * smoothstep(-1.4, -0.4, p.x)); lay(vec3(0.1, 0.045, 0.02), 0.6 * smoothstep(0.75, 1.0, az + 0.25 * soft) * step(0.0, p.y)); gWet = 0.35;
#elif PART == 2
  float top = smoothstep(0.9, 1.7, p.y + 0.35 * max(0.0, -p.x - 2.4)), wide = 1.75 - 0.3 * max(0.0, -p.x - 1.2) + 0.2 * sin(p.x * 5.5) + 0.3 * (soft - 0.5), in1 = 1.0 - smoothstep(wide - 0.12, wide + 0.12, az);
  gT *= 0.75 + 0.6 * n3(p * 3.0); lay(vec3(0.14, 0.055, 0.02), 0.72 * top * in1); lay(vec3(0.75, 0.55, 0.32), 0.65 * top * (1.0 - smoothstep(0.05, 0.16, abs(az - wide - 0.1))));
  lay(vec3(0.09, 0.04, 0.018), 0.6 * (1.0 - top) * smoothstep(0.45, 0.7, n3(vec3(p.x * 2.5, p.y * 0.8, az))));
  float dots = smoothstep(0.66, 0.78, n3(vec3(p.x, p.z, 3.0) * 4.2)); lay(vec3(0.88, 0.78, 0.6), 0.75 * dots * top);
  vec2 q = vec2(p.x, az); q += 0.07 * (vec2(n3(p * 6.0), n3(p * 6.0 + 5.0)) - 0.5);
  float w = max(oval(q, vec2(-0.15, 0.0), vec2(0.42, 0.17)), max(oval(q, vec2(-1.02, 0.0), vec2(0.42, 0.2)), max(oval(q, vec2(-1.85, 0.0), vec2(0.36, 0.15)), oval(q, vec2(-2.55, 0.0), vec2(0.28, 0.11)))));
  w = max(w, max(oval(q, vec2(-1.1, 0.5), vec2(0.17, 0.27)), oval(q, vec2(-1.22, 1.08), vec2(0.15, 0.25)))); lay(vec3(0.96, 0.92, 0.82), w * top);
#elif PART == 4
  float f = fract(u), on = smoothstep(0.55, 0.68, f + 0.1 * soft) * step(1.5, u); on = max(on, (1.0 - smoothstep(0.1, 0.17, abs(f - 0.22))) * step(4.0, u)); gT *= 1.25; lay(vec3(0.11, 0.045, 0.018), 0.85 * on); gWet = 0.25;
#else
  lay(vec3(0.13, 0.055, 0.025), 0.75); gWet = 0.5;
#endif
#elif KIND == 2
  gT *= vec3(1.6, 1.05, 0.6); vec3 black = vec3(0.022, 0.018, 0.017) * (0.7 + 0.7 * grain); float keep = 0.0;
#if PART == 1
  float rays = 0.5 + 0.5 * cos(atan(p.z, p.x + 0.45) * 8.0), r = length(vec2((p.x + 0.1) / 2.5, p.z / 2.15)); keep = 0.75 * smoothstep(0.86, 1.0, r + 0.12 * rays + 0.08 * (soft - 0.5)) * smoothstep(-0.1, 0.25, p.y) * step(p.x, 1.9);
  gT *= vec3(1.0, 1.2, 1.5); black *= 1.0 + 0.8 * rays;
#elif PART == 4
  if (p.y < 7.5) {
    keep = smoothstep(2.9, 3.05, u) * (1.0 - smoothstep(3.75, 4.0, u + 0.1 * soft)); float ring = (1.0 - smoothstep(0.05, 0.14, abs(u - 4.93))) + (1.0 - smoothstep(0.05, 0.14, abs(u - 5.93)));
    lay(black, 1.0 - keep); lay(vec3(0.72, 0.5, 0.3), 0.8 * min(1.0, ring)); return;
  }
  keep = 0.8 * smoothstep(1.85, 2.0, u) * (1.0 - smoothstep(2.3, 2.5, u));
#endif
  lay(black, 1.0 - keep); if (flag.y < 0.5) gWet = 0.12; else gT *= 1.2;
#if PART == 2
  if (flag.y > 0.5) lay(vec3(0.3, 0.12, 0.05), step(0.72, h31(floor(p * 40.0))));
#endif
#else
#if PART == 1
  lay(vec3(0.035, 0.02, 0.014), 0.8 * smoothstep(0.5, 1.1, p.y + 0.4 * soft) * smoothstep(1.9, 0.7, p.x + 0.3 * az) * smoothstep(-1.9, -0.3, p.x)); lay(vec3(0.85, 0.74, 0.58), 0.85 * smoothstep(1.35, 1.6, p.x) * smoothstep(-0.05, -0.35, p.y));
#elif PART == 2
  float top = smoothstep(0.35, 0.9, p.y + 0.25 * max(0.0, -p.x - 2.6)); lay(vec3(0.05, 0.026, 0.016), 0.85 * top * (1.0 - smoothstep(0.8, 1.15, az + 0.35 * (soft - 0.5) + 0.12 * sin(p.x * 4.5))) * smoothstep(-0.3, -0.8, p.x));
  vec2 q = vec2(p.x, az); float tri = (1.0 - smoothstep(-0.06, 0.06, max(-p.x - 2.5, az * 1.0 + (p.x + 1.75) * 0.75)));
  float w = max((1.0 - smoothstep(0.12, 0.24, abs(p.x + 0.35 + 0.22 * az * az))) , max(tri * top, max(oval(q, vec2(-3.15, 0.5), vec2(0.36, 0.2)) * top, oval(q, vec2(-3.95, 0.36), vec2(0.2, 0.14)))));
  lay(vec3(0.96, 0.9, 0.8), w);
#elif PART == 3
  float s = 0.5 + 0.5 * sin(p.y * 2.6 + p.x * 2.0 + az * 3.0); lay(mix(vec3(0.0, 0.12, 0.05), vec3(0.02, 0.26, 0.2), s) * (0.75 + 0.5 * grain), 1.0); gWet = 1.0;
#elif PART == 4
  float f = fract(u); lay(vec3(0.05, 0.028, 0.018), 0.8 * smoothstep(0.5, 0.68, f + 0.15 * soft) * step(1.5, u)); lay(vec3(0.92, 0.85, 0.72), 0.7 * (1.0 - smoothstep(0.05, 0.15, abs(f - 0.12))) * step(2.5, u));
  if (p.y > 7.5) lay(vec3(0.93, 0.86, 0.74), 0.85 * smoothstep(1.4, 2.0, u)); else lay(vec3(0.03, 0.02, 0.015), smoothstep(6.5, 6.8, u));
#else
  lay(vec3(0.06, 0.035, 0.02), 0.7);
#endif
#endif
}`;

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, kind = params.kind || 'orb-weaver', pose = params.pose || 'standing', K = KINDS[kind], N = Object.keys(KINDS).indexOf(kind) + 1, hanging = pose === 'hanging', walking = pose === 'walking';
  const object = new THREE.Group(), group = new THREE.Group(), swing = new THREE.Group(), whole = new THREE.Group(), body = new THREE.Group(), tail = new THREE.Group(), tinted = [];
  object.add(group); group.add(swing); swing.add(whole); whole.add(body); body.add(tail); tail.position.set(...K.stalk);
  const coat = (part, rough = 0.6, both = false) => { const m = keep(painted(ctx.mat.solid(ctx.color(params.color), { rough, rim: 0.2 }), `spider-${N}-${part}`, `#define KIND ${N}\n#define PART ${part}\n${COAT}`)); if (both) m.side = THREE.DoubleSide; return m; };
  const mesh = (geo, m, to, tint = true) => { const o = new THREE.Mesh(keep(geo), m); to.add(o); if (tint) tinted.push(o); return o; };
  const furry = (g, flag = 1) => { const s = g.attributes.aS; for (let i = 0; i < s.count; i++) s.setZ(i, flag); return g; };

  const front = (x, y, z) => K.prosoma(x, y, z, K.legs), eyeAt = K.eyes.map(([x, y, z, r]) => { const c = onto(front, [x + (x - K.lookFrom[0]) * 2, y + (y - K.lookFrom[1]) * 2, z * (kind === 'jumping' && r > 0.5 ? 1 : 2)], [K.lookFrom[0], K.lookFrom[1], z * (r > 0.5 ? 1 : 0.2)]); return [...c, r]; });
  const chest = mesh(shell(front, ...K.box), coat(1), body), rump = mesh(shell(K.abdomen, ...K.belly), coat(2, 0.7), tail);
  const jawF = (x, y, z) => K.jaw(x, y, Math.abs(z)), jaws = mesh(shell(jawF, ...K.jaws), coat(3, 0.45), body, N === 2);
  const bare = p => eyeAt.some(([x, y, z, r]) => Math.hypot(p.x - x, p.y - y, Math.abs(p.z) - z) < r * 1.25 + 0.04) ? 0 : 1;
  mesh(furry(fur(chest.geometry, K.hair[0], K.hair[2], ctx.rng, p => bare(p) * (p.y < -0.6 ? 0.6 : 1), N === 3 ? 1.6 : 1)), coat(1, 0.8, true), body); mesh(furry(fur(rump.geometry, K.hair[1], K.hair[3], ctx.rng)), coat(2, 0.8, true), tail);
  if (N !== 1) mesh(furry(fur(jaws.geometry, N === 2 ? 700 : 90, K.hair[2], ctx.rng, p => p.y < -1.9 || (N === 3 && p.y < -1.2) ? 0 : 1)), coat(N === 2 ? 3 : 1, 0.8, true), body);

  const gloss = keep(ctx.mat.solid(0x0a0706, { rough: 0.08, rim: 0.35 })), big = keep(new THREE.SphereGeometry(1, 20, 14)), mid = keep(new THREE.SphereGeometry(1, 13, 9)), small = keep(new THREE.SphereGeometry(1, 10, 7));
  for (const s of [1, -1]) for (const [x, y, z, r] of eyeAt) { const o = new THREE.Mesh(r > 0.5 ? big : r > 0.2 ? mid : small, gloss), k = 0.35 * r, d = new THREE.Vector3(x - K.lookFrom[0], y - K.lookFrom[1], z * 0.8).normalize(); if (r > 0.5) d.set(1, 0, 0); o.name = 'eye'; o.position.set(x - d.x * k, y - d.y * k, s * (z - d.z * k)); o.scale.setScalar(r); body.add(o); }
  const fangM = keep(ctx.mat.solid(0x1a0a07, { rough: 0.2, rim: 0.35 }));
  for (const s of [1, -1]) { const c = new THREE.CatmullRomCurve3(K.fang.map(([x, y, z]) => new THREE.Vector3(x, y, z * s))), w = sweep(THREE, 10, 7, u => K.fangR * (1 - u) ** 0.7 + 0.004, true); w.set(u => c.getPoint(u).toArray()); mesh(w.geo, fangM, body, false).name = 'fang'; }
  const spinM = coat(5);
  for (const s of [1, -1]) for (const [a, b, r, c] of K.spin) { const J = [a, ...(c ? [b, c] : [a.map((v, k) => (v + b[k]) / 2), b])].map(([x, y, z]) => [x, y, z * s]), g = limb([[r, r], [r * 0.85, r * 0.85], [r * 0.5, r * 0.5]], 7); g.set(J, [0, 0, 1]); mesh(g.geo, spinM, tail); }

  const RING = 8, legM = coat(4);
  const limbs = [1, -1].flatMap(s => K.legs.map((l, i) => ({ ...l, s, i, n: (s < 0 ? 4 : 0) + i, g: jointed(K.thick.map(v => v * (N === 3 && i < 2 ? 1.18 : 1)), RING) })));
  const palps = [1, -1].map((s, i) => ({ s, n: 8 + i, g: jointed(K.palpR, RING) }));
  for (const l of [...limbs, ...palps]) { const C = l.g.geo.attributes.aC; for (let i = 0; i < C.count; i++) C.setY(i, l.n); const o = mesh(l.g.geo, legM, whole); o.name = l.n < 8 ? 'leg' : 'palp'; o.frustumCulled = false; }
  const down = legFur([...limbs, ...palps], l => l.n < 8 ? K.legHair : Math.round(K.legHair * 0.6), RING, ctx.rng, K.size), fuzz = mesh(furry(down.geo), coat(4, 0.8, true), whole); fuzz.frustumCulled = false;

  let top = 0;
  if (hanging) {                                                                                  // the thread runs from the spinnerets straight up to the point everything swings from
    const sx = K.stalk[0] + K.silk[0], sy = K.stalk[1] + K.silk[1]; top = 5;
    whole.rotation.z = -Math.PI / 2; whole.position.set(-sy, sx - top, 0);
    const line = new THREE.CylinderGeometry(0.028, 0.028, top + 0.25, 6); line.translate(0, -(top + 0.25) / 2, 0); mesh(line, keep(ctx.mat.solid(0xe9eef2, { rough: 0.35, rim: 0.6 })), swing, false).name = 'thread';
  }

  const FOOT = K.thick[7] * 0.9, DUTY = 0.68;
  const step = ph => {                                                                            // a foot on the floor moves back at one speed, then swings forward without a jerk
    if (ph < DUTY) return [K.reach * (1 - 2 * ph / DUTY), 0];
    const v = (ph - DUTY) / (1 - DUTY), s = -2 * K.reach * (1 - DUTY) / DUTY; return [K.reach * (6 * v * v - 4 * v ** 3 - 1) + s * (2 * v ** 3 - 3 * v * v + v), K.lift * 16 * (v * (1 - v)) ** 2];
  };
  const update = t => {
    const pulse = 2 * Math.PI * t / K.T, by = hanging ? 0 : K.H + (walking ? 0.04 * Math.sin(2 * pulse) : 0.05 * wave(t, 4)), bz = walking ? 0.05 * Math.sin(pulse) : 0, yaw = walking ? 0.02 * Math.sin(pulse) : 0;
    body.position.set(0, by, bz); body.rotation.y = yaw;
    tail.rotation.set(0, hanging ? 0 : 0.03 * wave(t, 3) - 2 * yaw, hanging ? 0 : 0.02 * wave(t, 5)); swing.rotation.set(0.035 * wave(t, 4), 0.2 * wave(t, 2), 0.04 * wave(t, 3, 1)); if (!hanging) swing.rotation.set(0, 0, 0);
    const c = Math.cos(yaw), q = Math.sin(yaw), place = ([x, y, z]) => [x * c + z * q, y + by, z * c - x * q + bz];
    for (const l of limbs) {
      let [x, z] = hanging ? l.hang : l.foot, y = hanging ? -1.3 * K.legs[0].hip[2] : FOOT;
      if (walking) { const [dx, dy] = step(((t / K.T + (l.i + (l.s < 0 ? 1 : 0)) % 2 / 2 - 0.03 * l.i) % 1 + 1) % 1); x += dx; y += dy; }
      if (hanging) { x += 0.12 * wave(t, 5, l.n * 1.3); y += 0.12 * wave(t, 4, l.n); }
      const hip = place([l.hip[0], l.hip[1], l.hip[2] * l.s]), root = place([l.hip[0] * 0.7, l.hip[1] * 0.8, l.hip[2] * l.s * 0.55]), foot = [x, y, z * l.s];
      const out = [foot[0] - hip[0], foot[2] - hip[2]], far = Math.hypot(...out), e = l.len[0] * 0.14, thigh = [hip[0] + out[0] / far * e, hip[1] + 0.02, hip[2] + out[1] / far * e];
      const [, , knee, ankle] = leg(root, thigh, foot, l.len, K.rise), mix = (a, b, k, up = 0) => a.map((v, i) => v + (b[i] - v) * k + (i === 1 ? up : 0)), bow = 0.15 * l.len[1];
      const J = [root, hip, thigh, knee, mix(knee, ankle, 0.3, bow), ankle, mix(ankle, foot, 0.6, 0.03 * l.len[2]), foot]; l.g.set(J, plane(J));
    }
    for (const { g, s, n } of palps) {
      const a = wave(t, N === 3 ? 11 : 7, n * 2), b = wave(t, N === 3 ? 17 : 9, n); g.set(K.palp.map(([x, y, z], k) => place([x + 0.03 * k * b, y + 0.05 * k * Math.max(-0.4, a), z * s])), [0.2, 0, 1]);
    }
    down.set(hanging ? -1e9 : 0);
  };
  group.rotation.y = hanging ? -1.05 : -0.6;                                                      // turned, so the face (or, hanging, the back) shows
  const times = walking ? Array.from({ length: 60 }, (_, i) => i * 0.2 + (i % 20) / 20 * K.T) : Array.from({ length: hanging ? 72 : 36 }, (_, i) => i * (hanging ? 1 / 6 : 1 / 3)), bounds = tightBounds(object, update, times, 0.06);
  if (!hanging) bounds.min.y = 0;
  return {
    object, bounds, update,
    setColor(hex) { for (const o of tinted) ctx.mat.setColor(o, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.7 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
