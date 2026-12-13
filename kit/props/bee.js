// Prop: bee. A worker honeybee, flying or resting, with a pollen load on its hind legs that can grow.
// Exports: meta, build(params, ctx). Everything that moves is a pure function of t. Units are millimetres; it faces +x.
// Sources opened: triangular head, two compound eyes, three ocelli, mid-section with two pairs of wings (the front pair much longer) and
//   three pairs of legs, pollen baskets on the shins of the hind legs, six visible abdomen segments: FAO document T0104E, chapter 3,
//   "Anatomy of the honeybee". Elbowed antennae, a long stalk and then 11 short joints in the worker; ocelli in a triangle with the
//   middle one in front; the point of the triangular face is below: Snodgrass 1910, "The Anatomy of the Honey Bee".
//   Wing 9.7 mm long, beating about 230 times a second through about 91 degrees: Altshuler et al. 2005, PMC1312389.
// By eye: all other sizes, colours, wing veins, leg poses. The wings beat 4 times a second here, because 230 cannot be seen in a video.
// floats depends on the pose: a flying bee hovers round its "at" point, a resting one stands on the floor (as lattice does).

import * as THREE from 'three';
import { smin, segment, vertexPaint } from './lib/solidMesh.js';
import { noise3 } from './lib/noise.js';
import { sampledBounds } from './lib/sampled-bounds.js';
import { blob, painted, wave } from './lib/quadruped.js';
import { shell, limb, leg, plane, hairs, lens } from './lib/insect.js';

export const meta = {
  name: 'bee',
  summary: 'A realistic honeybee, flying with beating wings or resting, with furry thorax, banded abdomen and pollen on its hind legs.',
  notes: 'The wings beat in slow motion (a real bee: about 230 beats a second).',
  tags: ['animal', 'nature', 'sky'],
  floats: p => p.pose !== 'resting',
  floatsNote: 'flying floats; resting stands on the ground',
  params: {
    color: { type: 'color', default: '#e39a2d', doc: 'colour of the light bands and the fur' },
    pose: { type: 'enum', values: ['flying', 'resting'], default: 'flying', doc: 'resting = standing with the wings folded back' },
  },
  animatable: { pollen: { min: 0, max: 1, default: 0.6, doc: 'size of the pollen loads, 0 = none' } },
};

const SHELL = `
void coat(vec3 p, vec2 flag) {
  float spots = n3(p * 22.0), soft = n3(p * 1.3); gWet = 0.25;
#if PART == 1
  float u = 0.75 - p.x - 0.1 * p.y * p.y * step(0.0, p.x + 5.0), s = u / 1.28, ring = fract(s), n = floor(s), on = step(0.0, u);           // six plates, each overlapping the next
  gT = vec3(0.8 + 0.3 * spots);
  float band = smoothstep(0.3 - 0.035 * n + 0.1 * (soft - 0.5), 0.5 - 0.035 * n + 0.1 * (soft - 0.5), ring) + 10.0 * step(5.0, s);
  lay(vec3(0.024, 0.014, 0.009) * (0.8 + 0.5 * spots), band * on);
  lay(vec3(0.5, 0.36, 0.2), 0.75 * on * smoothstep(0.9, 0.96, ring) * step(s, 5.0)); gT *= 1.0 - 0.5 * on * (1.0 - smoothstep(0.0, 0.07, ring)); gF *= 1.0 - 0.5 * on * (1.0 - smoothstep(0.0, 0.07, ring));
#elif PART == 2
  gT = vec3(0.42 + 0.3 * spots); lay(vec3(0.05, 0.03, 0.018) * (0.7 + 0.6 * spots), 0.35 + 0.65 * smoothstep(-0.9, -1.5, p.y));                                                // skin under the fur
#else
  lay(vec3(0.028, 0.017, 0.012) * (0.7 + 0.6 * spots), 1.0); lay(vec3(0.22, 0.1, 0.03), 0.7 * smoothstep(-1.15, -1.5, p.y) * smoothstep(0.4, 0.9, p.x));
#endif
}`;
const RINGS = `void coat(vec3 p, vec2 flag) { gWet = 0.4; FEEL }`;

// A wing lies in the x (front edge +) / z (root to tip) plane, 9.7 long for the front pair. Veins by eye.
const FORE = [[0.25, 0], [0.62, 1.6], [0.8, 4], [0.72, 6.6], [0.35, 8.7], [-0.45, 9.65], [-1.5, 9.3], [-2.35, 7.8], [-2.55, 6], [-2.05, 4], [-1.25, 2], [-0.35, 0.3]];
const REAR = [[0.4, 0], [0.62, 0.8], [0.42, 1.9], [0.3, 4], [0, 5.7], [-0.65, 6.6], [-1.5, 6.1], [-2, 4.6], [-1.8, 2.8], [-1.1, 1.2], [-0.3, 0.15]];
const VEINS = {
  fore: [[0.1, 0, 0.5, 2.8], [0.5, 2.8, 0.55, 6.5], [0.55, 6.5, 0.2, 8.4], [0, 0.2, 0, 3.6], [0, 3.6, -0.1, 5.6], [-0.1, 5.6, 0.5, 6.9], [0, 3.6, -0.95, 4.5], [-0.95, 4.5, -1, 6.6], [-1, 6.6, -0.1, 5.6], [-0.1, 0.3, -0.75, 2.9], [-0.75, 2.9, 0, 3.6], [-0.75, 2.9, -1.6, 4.9], [-1.6, 4.9, -0.95, 4.5], [-1.6, 4.9, -2.3, 6.4], [-1, 6.6, -1.6, 8.2], [0.1, 5.1, -0.65, 5.6]],
  rear: [[0.05, 0, 0.1, 3], [0.1, 3, -0.2, 5.4], [0, 0.2, -0.75, 2.6], [-0.75, 2.6, 0.1, 3], [-0.75, 2.6, -1.2, 5.2], [-0.2, 0.2, -1.5, 3.2]],
};
// link = [back, yaw, below]: moves the hind wing to the rear edge of the front one and bends both along one curve, so in flight they are one surface.
function wing(points, lines, name, ctx, [back, yaw, below] = [0, 0, 0]) {
  const s = new THREE.Shape(); s.moveTo(...points[0]); s.splineThru([...points.slice(1), points[0]].map(p => new THREE.Vector2(...p)));
  const g = new THREE.ShapeGeometry(s, 5), P = g.attributes.position, n = P.count;
  g.setAttribute('aC', P.clone()); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  for (let i = 0; i < n; i++) {                                              // slightly arched, straight behind the middle
    const x = P.getX(i), y = P.getY(i), c = x * Math.cos(yaw) - y * Math.sin(yaw) - back, z = x * Math.sin(yaw) + y * Math.cos(yaw);
    P.setXYZ(i, c, (c > -1.5 ? -0.045 * c * c : 0.135 * c + 0.10125) + 0.1 * Math.sin(z * 0.32) - below, z);
  }
  g.computeVertexNormals();
  const m = painted(ctx.mat.solid(0xe9dcc0, { rough: 0.25, rim: 0.5, transparent: true }), 'wing-' + name, `
float seg(vec2 p, vec4 s) { vec2 a = p - s.xy, b = s.zw - s.xy; return length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0)); }
void coat(vec3 p, vec2 flag) {
  float d = 9.0; ${lines.map(l => `d = min(d, seg(p.xy, vec4(${l.map(v => v.toFixed(2))})));`).join(' ')}
  float vein = 1.0 - smoothstep(0.015, 0.06, d); vec3 sheen = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + 7.0 * n3(vec3(p.xy * 0.5, 2.0)) + p.y);
  gT = mix(vec3(1.0), sheen, 0.35); lay(vec3(0.12, 0.055, 0.02), vein * 0.85); gA = mix(0.42, 0.97, vein); gWet = 0.8;
}`);
  m.side = THREE.DoubleSide; m.depthWrite = false;
  return [g, m];
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, flying = params.pose !== 'resting', group = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group(), tinted = [];
  const mesh = (geo, m, to) => { const o = new THREE.Mesh(keep(geo), keep(m)); to.add(o); return o; };
  group.add(body); body.add(head, tail); head.position.set(2.05, 0.15, 0); tail.position.set(-1.45, -0.1, 0);                                      // origin = middle of the thorax
  const mat = (part, rough = 0.45) => painted(ctx.mat.solid(ctx.color(params.color), { rough, rim: 0.25 }), 'bee-' + part, `#define PART ${part}\n` + SHELL);

  const thorax = (x, y, zz) => {
    const z = Math.abs(zz); let d = blob(x, y, z, [0, 0, 0], [2, 1.85, 1.85]);
    d = smin(d, blob(x, y, z, [-1.2, 0.55, 0], [0.75, 0.8, 1.1]), 0.5);                                                                        // scutellum
    for (const [cx, cz] of [[1.1, 0.55], [0.1, 0.75], [-0.85, 0.75]]) d = smin(d, segment(x, y, z, [cx, -1.2, cz], [cx, -1.85, cz + 0.25], 0.45, 0.32), 0.25);
    return smin(d, segment(x, y, z, [1.5, 0.1, 0], [2.4, 0.15, 0], 0.6, 0.4), 0.4);
  };
  const chest = mesh(shell(thorax, [-2.6, -2.7, -2.5], [3, 2.3, 2.5], 0.34), mat(2), body); tinted.push(chest);
  // The abdomen: a narrow waist, then six plates; each plate stands a little proud of the next (a step down, not a cliff: a cliff leaves dents in the mesh).
  const belly = (x, y, z) => { const u = (0.75 - x - 0.1 * y * y * (x > -5 ? 1 : 0)) / 1.28, q = u - Math.floor(u), r = u > 0 && u < 6 ? 0.07 * Math.min(q / 0.75, (1 - q) / 0.25) : 0; return smin(blob(x, y + 0.02 * (x + 3) ** 2 - 0.1, z, [-2.75, 0, 0], [3.85, 1.95, 2.15]), segment(x, y, z, [0.9, 0.05, 0], [-0.3, 0, 0], 0.42, 0.7), 0.5) - r; };
  const rump = mesh(shell(belly, [-7.2, -2.8, -2.6], [1.6, 2.6, 2.6], 0.29), mat(1), tail); tinted.push(rump);

  const skull = (x, y, zz) => {
    const z = Math.abs(zz), w = 1 + 0.2 * Math.max(-1.4, Math.min(1.2, y));                                                                     // wide above, pointed below
    let d = blob(x, y, z / w, [0.75, 0, 0], [0.95, 1.75, 1.62]); d = smin(d, blob(x, y, z, [1.05, -1.35, 0], [0.62, 0.72, 0.72]), 0.5);
    d = smin(d, segment(x, y, z, [1.15, -1.8, 0.45], [1.2, -2.25, 0.12], 0.24, 0.15), 0.15);                                                    // jaws
    return smin(d, segment(x, y, z, [0.75, -1.9, 0], [0.25, -2.75, 0], 0.22, 0.1), 0.2);                                                        // folded tongue
  };
  const face = mesh(shell(skull, [-0.6, -3.2, -2.4], [2.2, 2.2, 2.4], 0.27, [{ c: [0.55, -2.35, 0], m: 2.5, r: 1.1 }], [[0.2, -2.84, 0]]), mat(3), head);         // finer round the jaws and the tongue, which are thin
  const eye = keep(new THREE.SphereGeometry(1, 22, 14)); eye.setAttribute('aC', eye.attributes.position.clone()); eye.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(eye.attributes.position.count * 3).fill(1), 3));
  const bead = keep(new THREE.SphereGeometry(1, 10, 7)), black = keep(lens(ctx, 0x21160f)), gloss = keep(ctx.mat.solid(0x0d0806, { rough: 0.1, rim: 0.4 }));
  const ball = (m, g, p, r, rx = 0, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.scale.set(...r); o.rotation.set(rx, ry, 0); head.add(o); };
  for (const s of [1, -1]) ball(black, eye, [0.72, 0.28, s * 1.45], [0.6, 1.16, 0.46], s * 0.22, s * 0.2);
  for (const [x, y, z] of [[1.12, 1.62, 0], [0.78, 1.76, 0.3], [0.78, 1.76, -0.3]]) ball(gloss, bead, [x, y, z], [0.11, 0.1, 0.11]);

  // Fur: long on the thorax, short on the face, and a thin fringe on the abdomen.
  const fur = () => { const m = vertexPaint(ctx.mat.solid(ctx.color(params.color), { rough: 0.85, rim: 0.3 })); m.side = THREE.DoubleSide; return m; };
  tinted.push(mesh(hairs(chest.geometry, 3050, 0.5, ctx.rng, p => p.y < -1.5 ? 0.5 : 1), fur(), body), mesh(hairs(face.geometry, 420, 0.4, ctx.rng, p => Math.abs(p.z) > 1.1 || p.y < -1.2 ? 0 : 1), fur(), head),
    mesh(hairs(rump.geometry, 800, 0.4, ctx.rng, p => p.x > -0.8 ? 1.3 : 0.7), fur(), tail));

  // Legs: root, hip, [thigh, shin, foot], where the foot stands. The hind shin is a broad flat plate (thick, across per joint).
  const legM = painted(ctx.mat.solid(0x2c1a10, { rough: 0.45, rim: 0.25 }), 'bee-leg', RINGS.replace('FEEL', 'gT = vec3(0.8 + 0.4 * n3(p * 9.0)); lay(vec3(0.2, 0.09, 0.03), 0.6 * smoothstep(2.8, 4.0, p.x));'));
  const feelM = painted(ctx.mat.solid(0x20130c, { rough: 0.45, rim: 0.3 }), 'bee-feeler', RINGS.replace('FEEL', 'float f = fract((p.x - 2.0) * 5.5) * step(2.0, p.x); gT = vec3(1.0 + 1.6 * step(2.0, p.x) * smoothstep(0.0, 0.25, f) * smoothstep(1.0, 0.8, f));'));   // 11 joints
  const FLOOR = -4.1, thin = [[0.3, 0.3], [0.27, 0.27], [0.2, 0.2], [0.15, 0.15], [0.07, 0.07]], broad = [[0.32, 0.32], [0.3, 0.3], [0.2, 0.26], [0.16, 0.4], [0.07, 0.08]];
  const LEGS = [[[1.1, -1.5, 0.7], [1.45, -2.15, 1.2], [2.1, 2.1, 1.8], [4.1, 3], [[2.3, -2.4, 1.75], [2.5, -3.5, 1.3], [1.5, -4.1, 1.1]]], [[0.1, -1.5, 0.85], [0.15, -2.2, 1.45], [2.2, 2.2, 1.9], [0.2, 4.6], [[0.9, -2.7, 2.35], [0.3, -4, 1.9], [-0.9, -4.6, 1.6]]],
    [[-0.85, -1.5, 0.85], [-1.1, -2.2, 1.45], [2.5, 2.9, 2.1], [-4.2, 4.2], [[-0.6, -3.5, 2.5], [-2.9, -4.6, 2.2], [-4.6, -4.7, 1.8]]]];
  const legs = [1, -1].flatMap(s => LEGS.map(([root, hip, len, foot, air], i) => { const g = limb(i === 2 ? broad : thin, 8), o = mesh(g.geo, legM, body); o.name = 'leg'; o.frustumCulled = false; return { g, s, i, root, hip, len, foot, air }; }));
  const pollenM = keep(painted(ctx.mat.solid(0xf2b21c, { rough: 0.9 }), 'bee-pollen', 'void coat(vec3 p, vec2 flag) { gT = vec3(0.6 + 0.6 * n3(p * 11.0)); }'));
  const lump = keep(shell((x, y, z) => blob(x, y, z, [0, 0, 0], [1.05, 0.75, 0.55]) + 0.16 * (noise3(3, x * 5 + 9, y * 5, z * 5) - 0.5), [-1.6, -1.2, -1], [1.6, 1.2, 1], 0.2)), loads = legs.filter(l => l.i === 2).map(l => { const o = new THREE.Mesh(lump, pollenM); body.add(o); return { o, l }; });
  const feelers = [1, -1].map(s => { const g = limb([[0.13, 0.13], [0.12, 0.12], [0.14, 0.14], [0.14, 0.14], [0.11, 0.11]]), o = mesh(g.geo, feelM, head); o.name = 'antenna'; o.frustumCulled = false; return { g, s }; });

  // In flight small hooks on the front edge of the hind wing hold it to the front wing (Wikipedia "Insect wing"): one hinge and one turn for both.
  const [fg, fm] = wing(FORE, VEINS.fore, 'fore', ctx), [rg, rm] = wing(REAR, VEINS.rear, 'rear', ctx, flying ? [0.82, 0.3, 0.06] : undefined); for (const x of [fg, fm, rg, rm]) keep(x);
  const wings = [1, -1].flatMap(s => [[fg, fm, 0.55, 1.1], flying ? [rg, rm, 0.55, 1.1] : [rg, rm, -0.45, 0.95]].map(([g, m, x, y], i) => { const root = new THREE.Group(), w = new THREE.Mesh(g, m); w.name = 'wing'; root.position.set(x, y, s * 1.35); root.scale.z = s; w.rotation.order = 'YXZ'; root.add(w); body.add(root); return { root, w, s, i }; }));

  const Y = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), B = new THREE.Matrix4();
  const update = (t, state) => {
    const load = Math.min(1, Math.max(0, state?.params?.pollen ?? 0.6));
    body.position.set(0, flying ? 0.35 * wave(t, 5) : 0.04 * wave(t, 6), flying ? 0.25 * wave(t, 3, 1) : 0); body.rotation.set(flying ? 0.05 * wave(t, 4) : 0, 0, flying ? 0.2 + 0.04 * wave(t, 5, 1) : 0);
    head.rotation.set(0, 0.12 * wave(t, 2, 0.7), (flying ? -0.16 : -0.05) + 0.05 * wave(t, 3)); tail.rotation.z = (flying ? 0.2 : 0.13) + 0.025 * wave(t, 10); tail.scale.x = 1 + 0.015 * wave(t, 10);
    for (const l of legs) {
      const m = p => [p[0], p[1], p[2] * l.s], d = body.position;
      const J = flying ? [m(l.root), m(l.hip), ...l.air.map(([x, y, z], k) => m([x - 0.06 * (k + 1) * wave(t, 5, l.i), y + 0.05 * (k + 1) * wave(t, 7, l.i + l.s), z]))]
        : leg(m(l.root), m(l.hip), [l.foot[0] - d.x, FLOOR - d.y, l.foot[1] * l.s], l.len, 0.35);
      l.g.set(J, plane(J)); l.J = J;
    }
    for (const { o, l } of loads) {                                                                          // sits on the outer side of the hind shin
      const [a, b] = [l.J[2], l.J[3]]; X.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); Z.set(0, 0, l.s).addScaledVector(X, -X.z * l.s).normalize(); Y.crossVectors(Z, X);
      o.setRotationFromMatrix(B.makeBasis(X, Y, Z)); o.position.set(a[0] + (b[0] - a[0]) * 0.66, a[1] + (b[1] - a[1]) * 0.66, a[2] + (b[2] - a[2]) * 0.66).addScaledVector(Z, 0.1 + 0.3 * load); o.scale.setScalar(Math.max(1e-3, load)); o.visible = load > 0.01;
    }
    for (const { g, s } of feelers) { const a = wave(t, 9, s), b = wave(t, 13, s * 2); g.set([[1.45, 0.05, s * 0.3], [2.35, 0.95 + 0.08 * a, s * 0.75], [2.85, 0.6 + 0.12 * a, s * 1.05], [3.3, 0 + 0.2 * a, s * (1.25 + 0.1 * b)], [3.55, -0.75 + 0.3 * a, s * (1.3 + 0.18 * b)]], [0.4, 0.4, -s]); }
    const beat = 2 * Math.PI * 4 * t, stroke = Math.sin(beat) * 91 / 2 * Math.PI / 180, twist = Math.cos(beat);
    for (const { root, w, i } of wings) {
      if (flying) { root.rotation.set(0, 0, 0); w.rotation.set(-0.12 - stroke, 0, 0.35 * twist); }
      else { const f = 0.02 * wave(t, 4); w.rotation.set(-0.28, -1.2 - 0.06 * i + f, -0.1); }
    }
  };
  group.rotation.y = -0.6;                                                                                  // turned a little, so face and side both show
  const full = { params: { pollen: 1 } }, bounds = sampledBounds(THREE, group, t => update(t, full), Array.from({ length: 144 }, (_, i) => i / 12 + (i % 12) / 144), 0.1);
  if (!flying) bounds.min.y += 0.1;         // no gap under the feet
  return {
    object: group, bounds, update,
    setColor(hex) { for (const o of tinted) ctx.mat.setColor(o, hex); },
    setGlow(v) { ctx.mat.setGlow(group, 0.7 * v); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
