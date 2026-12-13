// Prop: ant. A worker ant, standing or walking on the spot, as a red wood ant, a spiny leafcutter or one plain colour, carrying a leaf,
// a crumb or nothing. Exports: meta, build(params, ctx). Everything that moves is a pure function of t. It faces +x.
// Sources opened: six legs on the middle part (mesosoma), the narrow waist (petiole), elbowed antennae, two mandibles used for carrying,
//   compound eyes: Wikipedia "Ant". Three ocelli (tiny extra eyes on top of the head) on the wood ant only: Formica workers have distinct ones,
//   Lasius (black garden ant) small and vague ones, left out here: Harvard Forest ant key "Formicinae". None could be made out on the leafcutter photo below.
//   Wood ant: red head and thorax, brownish-black abdomen, large mandibles: Wikipedia "Formica rufa". Black garden ant: Wikipedia "Lasius niger".
//   Leafcutter (Atta): three pairs of spines on the thorax: Wikipedia "Leafcutter ant". Waist of two nodes: Wikipedia "Myrmicinae". Shape of the two
//   round nodes, the short smooth abdomen, the two head lobes with a furrow and the small eyes set far forward: AntWeb photos of a big Atta laevigata
//   worker, CASENT0173811 (side, above, head), on Wikimedia Commons; its extra spines on the head are left out.
//   Walk: the fore and hind leg of one side step together with the middle leg of the other; each foot is down for about 0.57 to 0.66 of a
//   step when slow: Wahl et al. 2015, PMC4439428 (measured on desert ants, Cataglyphis).
// By eye: the size of every part, leg angles, how the load is held, step time and the movements of antennae and body.

import * as THREE from 'three';
import { smin, smax, segment, vertexPaint } from './lib/solidMesh.js';
import { noise3 } from './lib/noise.js';
import { sampledBounds } from './lib/sampled-bounds.js';
import { blob, painted, wave } from './lib/quadruped.js';
import { shell, limb, leg, plane, hairs, lens } from './lib/insect.js';

export const meta = {
  name: 'ant',
  summary: 'A realistic worker ant, standing or walking on the spot: wood ant, leafcutter or plain; can carry a leaf or a crumb.',
  tags: ['animal', 'nature'],
  floats: false,
  params: {
    color: { type: 'color', default: '#a8431c', doc: 'body colour; the wood ant keeps its dark abdomen' },
    kind: { type: 'enum', values: ['wood', 'leafcutter', 'plain'], default: 'wood', doc: 'wood = dark abdomen; leafcutter = spiny, big head; plain = one colour (use #221a16 for a black garden ant)' },
    pose: { type: 'enum', values: ['standing', 'walking'], default: 'walking', doc: 'walking stays on the spot' },
    carry: { type: 'enum', values: ['none', 'leaf', 'crumb'], default: 'none', doc: 'what it holds in its jaws' },
  },
  animatable: {},
};

const CHITIN = `
void coat(vec3 p, vec2 flag) {
  float spots = n3(p * 26.0), soft = n3(p * 1.7); gT = vec3(0.78 + 0.22 * spots + 0.3 * (soft - 0.5)); gWet = WET;
#if PART == 1
  float u = BELLY - p.x - 0.12 * (p.y - 3.0) * (p.y - 3.0), ring = fract(u / PLATE), belly = step(0.0, u) * step(u, 3.1);            // plates of the abdomen, each with a paler rear edge
  float dark = DARK * smoothstep(-2.35, -2.6, p.x);
  lay(vec3(0.028, 0.017, 0.013) * (0.7 + 0.6 * spots), dark);
  lay(vec3(0.2, 0.13, 0.08), belly * smoothstep(0.86, 0.97, ring) * 0.55); gT *= 1.0 - 0.5 * belly * (1.0 - smoothstep(0.0, 0.09, ring));
  float seam = min(abs(p.x - 0.75 + 0.25 * (p.y - 3.0)), abs(p.x + 0.35 - 0.2 * (p.y - 3.0))) + 10.0 * step(p.x, -1.5);                 // joins of the thorax plates
  gT *= 1.0 - 0.45 * (1.0 - smoothstep(0.015, 0.07, seam));
#elif PART == 2
  lay(vec3(0.03, 0.012, 0.008), 0.75 * smoothstep(0.72, 0.95, p.x)); gT *= 1.0 - 0.4 * smoothstep(0.1, 0.5, p.y) * smoothstep(0.7, 0.2, abs(p.z)) * DARK;
#endif
}`;
const RINGS = `void coat(vec3 p, vec2 flag) { gT = vec3(mix(0.85, 0.5, smoothstep(1.6, 4.0, p.x))); FEEL gWet = 0.5; }`;

const LEAF = `
void coat(vec3 p, vec2 flag) {
  float mid = abs(p.x - 0.05 * p.y), side = abs(fract((p.y - 0.75 * mid) * 1.9) - 0.5), fine = n3(p * 9.0);
  gT *= 0.75 + 0.35 * fine; gT += vec3(0.5, 0.45, 0.25) * max(1.0 - smoothstep(0.03, 0.09, mid), 0.7 * smoothstep(0.43, 0.49, side)); gWet = 0.4;
}`;

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { kind, carry } = params, walking = params.pose === 'walking', cutter = kind === 'leafcutter', group = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  const neck = cutter ? 2.45 : 2.15; group.add(body); body.add(head); head.position.set(neck, 3.1, 0);
  const H = cutter ? 1.22 : 1, skins = [], tinted = [], colour = ctx.color(params.color);
  const mat = (part, extra = '') => { const m = keep(painted(ctx.mat.solid(colour, { rough: cutter ? 0.6 : 0.42, rim: 0.3 }), `ant-${kind}-${part}`, `#define PART ${part}\n#define DARK ${kind === 'wood' ? 1 : 0}.0\n#define WET ${cutter ? 0.1 : 0.35}\n#define BELLY ${cutter ? '-3.45' : '-3.05'}\n#define PLATE ${cutter ? 1.75 : 0.78}\n` + (extra || CHITIN))); skins.push(m); return m; };
  const mesh = (geo, m, to) => { const o = new THREE.Mesh(keep(geo), m); to.add(o); if (skins.includes(m)) tinted.push(o); return o; };

  // Middle part, waist and abdomen are one skin. The waist is a thin stalk: one upright scale on it, or the leafcutter's two separate nodes.
  const nodes = cutter ? [[[-2.25, 2.8, 0], [0.26, 0.38, 0.3]], [[-3, 2.84, 0], [0.32, 0.4, 0.46]]] : [[[-2.2, 2.92, 0], [0.2, 0.62, 0.42]]];
  const [gx, gy, gr] = cutter ? [-4.5, 2.78, [1.2, 1.12, 1.12]] : [-4.35, 3, [1.85, 1.25, 1.22]];      // abdomen: centre and radii
  const spines = cutter ? [[[1.35, 3.6, 0.4], [1.75, 4.35, 0.85]], [[0.35, 3.45, 0.36], [0.3, 4.1, 0.66]], [[-1.15, 3.2, 0.3], [-1.85, 3.95, 0.6]]] : [];
  const trunk = (x, y, zz) => {
    const z = Math.abs(zz);
    let d = smin(blob(x, y, z, [1.05, 3.12, 0], [1.05, 0.78, 0.72]), blob(x, y, z, [-0.7, 2.85, 0], [1.1, 0.68, 0.58]), 0.5);
    d = smin(d, segment(x, y, z, [1.7, 3.1, 0], [neck + 0.15, 3.1, 0], 0.36, 0.26), 0.3);                                           // neck
    for (const [cx, cz] of [[1.35, 0.34], [0.3, 0.4], [-0.75, 0.38]]) d = smin(d, segment(x, y, z, [cx, 2.62, cz], [cx, 2.3, cz + 0.22], 0.3, 0.2), 0.14);      // hips
    for (const [a, b] of spines) d = smin(d, segment(x, y, z, a, b, 0.2, 0.05), 0.16);
    d = smin(d, segment(x, y, z, [-1.6, 2.6, 0], [cutter ? -3.4 : -2.75, 2.65, 0], 0.17, 0.15), 0.25);
    for (const [c, r] of nodes) d = smin(d, blob(x, y, z, c, r), 0.14);
    const g = blob(x, y, z, [gx, gy - 0.04 * (x + 4), 0], gr);
    return smin(d, smin(g, segment(x, y, z, [gx - 0.05, gy - 0.05, 0], [gx - gr[0], gy - 0.2, 0], 0.32 * gr[0], 0.1), 0.8), 0.12);
  };
  const ends = spines.flatMap(([a, b]) => { const l = Math.hypot(...b.map((v, q) => v - a[q])), [x, y, z] = b.map((v, q) => v + (v - a[q]) / l * 0.05); return [[x, y, z], [x, y, -z]]; });       // the six points
  // The leafcutter's waist spot stays small and toward the rear: the mesh is coarser just outside a spot, and the rear spines stand there.
  const skin = mesh(shell(trunk, [-7, 1.6, -1.8], [2.9, 4.9, 1.8], cutter ? 0.17 : 0.205, [cutter ? { c: [-2.9, 2.75, 0], m: 2, r: 0.7 } : { c: [-2.2, 2.8, 0], m: 2, r: 1.2 }, { c: [0.4, 3, 0], m: 1.3, r: 2 }, ...spines.flatMap(([, b]) => [1, -1].map(s => ({ c: [b[0], b[1], b[2] * s], m: 2.4, r: 0.45 })))], ends), mat(1), body);

  // The head hangs forward from the neck (its own origin); jaws curve in front and meet at the tip.
  const skull = (x, y, zz) => {
    const z = Math.abs(zz) / H; y /= H;
    let d = blob(x, y, z, [0.95, 0, 0], [1.05, 0.68, 0.92]); d = cutter ? smin(d, blob(x, y, z, [0.3, 0.14, 0.5], [0.74, 0.66, 0.52]), 0.2) : smin(d, blob(x, y, z, [0.45, 0.08, 0.42], [0.62, 0.6, 0.56]), 0.35);     // two rounded rear corners; big lobes on the leafcutter
    if (cutter) d += 0.13 * Math.exp(-((z / 0.17) ** 2)) * Math.min(1, Math.max(0, 1.3 - x)) * Math.min(1, Math.max(0, 3 * y));      // the furrow between the lobes
    d = smin(d, blob(x, y, z, [1.6, -0.2, 0], [0.55, 0.42, 0.62]), 0.3);
    const jaw = Math.min(segment(x, y * 0.8, z, [1.75, -0.26, 0.5], [2.35, -0.3, 0.52], 0.2, 0.17), segment(x, y * 0.8, z, [2.35, -0.3, 0.52], [2.75, -0.33, cutter ? 0.09 : 0.1], 0.17, 0.07));       // the tips leave just the thickness of a leaf between them
    return smin(d, smax(jaw, -(segment(x, y, z, [2.2, -0.4, 0.05], [2.45, -0.4, 0.05], 0.22, 0.12)), 0.05), 0.08);
  };
  const face = mesh(shell(skull, [-0.6, -1.2, -1.5], [3.1, 1.2, 1.5], 0.17, [{ c: [2.2, -0.3, 0], m: 1.6, r: 0.9 }, { c: [2.7, -0.4 * H, 0], m: 2.4, r: 0.5 }]), mat(2), head);
  skin.name = 'trunk'; face.name = 'skull';
  const eye = keep(new THREE.SphereGeometry(1, 18, 12)); eye.setAttribute('aC', eye.attributes.position.clone()); eye.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(eye.attributes.position.count * 3).fill(1), 3));
  const bead = keep(new THREE.SphereGeometry(1, 14, 10)), black = keep(lens(ctx, 0x2a1d18)), gloss = keep(ctx.mat.solid(0x120c0a, { rough: 0.12, rim: 0.4 }));
  const ball = (m, g, x, y, z, r, turn = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(...r); o.rotation.y = turn; if (g === bead) o.name = 'ocellus'; head.add(o); };
  const down = (f, from) => { let a = from, b = 0; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; } return a; };       // where the skull's surface is, coming from outside
  for (const s of [1, -1]) if (cutter) ball(black, eye, 1.3, 0.02, s * (down(z => skull(1.3, 0.02, z), 2) - 0.03), [0.17, 0.15, 0.1], s * 0.45); else ball(black, eye, 0.85, 0.22, s * 0.84, [0.3, 0.25, 0.16], s * 0.12);
  if (kind === 'wood') for (const [x, z] of [[0.98, 0], [0.72, 0.16], [0.72, -0.16]]) ball(gloss, bead, x, down(y => skull(x, y, z), 2) + 0.02, z, [0.075, 0.075, 0.075]);

  // Short stiff hairs on the whole body.
  const hairM = keep(vertexPaint(ctx.mat.solid(0xa87c50, { rough: 0.6, rim: 0.2 }))); hairM.side = THREE.DoubleSide;
  mesh(hairs(skin.geometry, 700, 0.17, ctx.rng), hairM, body); mesh(hairs(face.geometry, 160, 0.16, ctx.rng, p => p.x > 1.8 ? 0 : 1), hairM, head);

  // Legs: root, hip, foot on the floor, [thigh, shin, toes], phase. First tripod: left fore, left hind, right middle.
  const legM = mat(3, RINGS.replace('FEEL', '')), feelM = mat(4, RINGS.replace('FEEL', 'gT *= 0.75 + 0.35 * smoothstep(0.0, 0.25, abs(fract(p.x * 6.0) - 0.5)) + 0.35 * step(p.x, 2.0);'));
  const sides = [1, -1].flatMap(s => [[[1.35, 2.5, 0.42], [1.65, 2.05, 0.95], [3.7, 0.01, 2.9], [1.75, 1.75, 1.15], 0], [[0.3, 2.5, 0.5], [0.3, 2, 1.1], [0.35, 0.01, 4], [1.85, 1.9, 1.3], 1], [[-0.75, 2.5, 0.48], [-1.1, 2, 1], [-3.5, 0.01, 3.5], [2.2, 2.35, 1.45], 0]]
    .map(([root, hip, foot, len, ph]) => { const m = p => [p[0], p[1], p[2] * s], g = limb([[0.2, 0.2], [0.17, 0.17], [0.115, 0.115], [0.07, 0.07], [0.04, 0.04]], 10); const o = mesh(g.geo, legM, group); o.name = 'leg'; o.frustumCulled = false; return { g, root: m(root), hip: m(hip), foot: m(foot), len, ph: (ph + (s < 0 ? 1 : 0)) % 2 / 2 }; }));
  const T = 0.6, DUTY = 0.6, REACH = 0.75, feelers = [1, -1].map(s => { const g = limb([[0.1, 0.1], [0.095, 0.095], [0.1, 0.1], [0.1, 0.1], [0.09, 0.09]], 10); const o = mesh(g.geo, feelM, head); o.name = 'antenna'; o.frustumCulled = false; return { g, s }; });

  let load = null;
  if (carry === 'leaf') {                                                          // a piece cut out of a leaf: round where it was cut, the jaws hold its lower edge at (0, 0), the rest stands clear of the head
    const s = new THREE.Shape(); s.moveTo(-0.14, -0.12); s.bezierCurveTo(1.5, -0.1, 2.6, 1.5, 2.2, 3.1); s.bezierCurveTo(1.7, 4.6, -0.4, 4.9, -1.5, 4); s.bezierCurveTo(-2.5, 3.1, -0.8, 1.6, -0.14, -0.12);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, -0.035);
    g.setAttribute('aC', g.attributes.position.clone()); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    load = mesh(g, keep(painted(ctx.mat.solid(0x4f9a35, { rough: 0.5 }), 'ant-leaf', LEAF)), head); load.position.set(2.68, -0.3 * H - 0.1, 0); load.rotation.z = 0.12;
  } else if (carry === 'crumb') {
    const c = [3.35, -0.32 * H, 0], g = shell((x, y, z) => blob(x, y, z, c, [0.95, 0.8, 0.9]) + 0.5 * (noise3(5, x * 2.2, y * 2.2, z * 2.2) - 0.5) + 0.16 * (noise3(9, x * 6, y * 6, z * 6) - 0.5), [1.9, -2, -1.6], [4.9, 1.2, 1.6], 0.16);
    load = mesh(g, keep(painted(ctx.mat.solid(0xd9a860, { rough: 0.9 }), 'ant-crumb', 'void coat(vec3 p, vec2 flag) { gT *= 0.7 + 0.5 * n3(p * 5.0); lay(vec3(0.5, 0.25, 0.08), 0.5 * smoothstep(0.55, 0.75, n3(p * 2.0 + 4.0))); }')), head);
  }

  if (load) load.name = 'load';

  const update = t => {
    const sway = walking ? 0.05 * Math.sin(2 * Math.PI * t / T) : 0.04 * wave(t, 2), dip = walking ? 0.04 * Math.sin(4 * Math.PI * t / T) : 0.05 * wave(t, 3, 1);
    body.position.set(0, dip, sway); head.rotation.set(0, walking ? 0.05 * wave(t, 5) : 0.14 * wave(t, 2, 0.6), -0.22 + 0.04 * wave(t, 4));
    for (const l of sides) {
      let x = 0, y = 0; const ph = ((t / T + l.ph) % 1 + 1) % 1;
      if (walking) {
        if (ph < DUTY) x = REACH * (1 - 2 * ph / DUTY);
        else { const v = (ph - DUTY) / (1 - DUTY), s = -2 * REACH * (1 - DUTY) / DUTY; x = REACH * (6 * v * v - 4 * v ** 3 - 1) + s * (2 * v ** 3 - 3 * v * v + v); y = 0.7 * 16 * (v * (1 - v)) ** 2; }
      }
      const J = leg([l.root[0], l.root[1] + dip, l.root[2] + sway], [l.hip[0], l.hip[1] + dip, l.hip[2] + sway], [l.foot[0] + x, l.foot[1] + y, l.foot[2]], l.len, 0.42); l.g.set(J, plane(J));
    }
    for (const { g, s } of feelers) {                                               // one long stalk, an elbow, then the bending whip that taps ahead
      const a = wave(t, 11, s * 0.9), b = wave(t, 17, s * 1.7), z = v => s * v;
      g.set([[1.5, 0.2 * H, z(0.3)], [2.05, 1.25 + 0.12 * a, z(1.35)], [2.75, 1.15 + 0.2 * a, z(1.62 + 0.1 * b)], [3.4, 0.7 + 0.32 * a, z(1.75 + 0.2 * b)], [4, 0.1 + 0.5 * a, z(1.7 + 0.32 * b)]], [0.25, 0.4, -s]);
    }
  };
  group.rotation.y = -0.6;                                                          // turned a little, so face and side both show
  const bounds = sampledBounds(THREE, group, update, Array.from({ length: 120 }, (_, i) => i / 10 + (i % 6) / 100), 0.06); bounds.min.y += 0.06;         // no gap under the feet
  return {
    object: group, bounds, update,
    setColor(hex) { for (const o of tinted) ctx.mat.setColor(o, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.7 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
