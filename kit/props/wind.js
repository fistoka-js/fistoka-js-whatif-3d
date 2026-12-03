// Prop: wind. Curved air streaks that run from "from" to "to", with bright comet shapes travelling along them.
// Exports: meta, build(params, ctx). Stage-space (like arrow and wire): from/to may be a slot, [x,y,z] or a prop id, which it follows.

import * as THREE from 'three';

export const meta = {
  name: 'wind',
  summary: 'Flowing air streaks from "from" to "to" (slot, [x,y,z] or prop id). Animate "strength" 0..1.',
  notes: 'Use for wind, updrafts and rising or blowing air (not particles). Set "from" at the ground (a point [x, 0, z]) and "to" at the cloud or the thing being lifted, by its prop id, so the draft follows it and ends at its underside. Give it the same shot lifetime as the thing it moves, and remove it when the words move on. Animate "strength" 0 -> 1 to start the air.',
  tags: ['nature', 'weather', 'diagram'],
  floats: true,
  stageSpace: true,
  params: {
    from: { type: 'point', default: [0, 0, 0], doc: 'where the air starts: a slot, [x,y,z] or a prop id' },
    to: { type: 'point', default: [0, 3, 0], doc: 'where the air goes: a slot, [x,y,z] or a prop id (the draft stops at its near side)' },
    color: { type: 'color', default: '#bfe6ff', doc: 'colour of the streaks' },
    width: { type: 'number', min: 0.1, max: 3, default: 0.8, doc: 'how wide the bundle of streaks is, stage units' },
  },
  animatable: {
    strength: { min: 0, max: 1, default: 1, doc: 'how strong the air is: 0 = nothing, 1 = full streaks' },
  },
};

const STREAKS = 7, SEG = 60, SIDES = 4, COMETS = 2.5, SPEED = 1.6;   // comets per streak; comets passing per second
const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

export function build(params, ctx) {
  const color = ctx.color(params.color);
  const mat = ctx.mat.solid(color, { rough: 0.6, emissive: color, transparent: true });
  mat.vertexColors = true;   // per-vertex alpha: faint line, bright comet
  mat.depthWrite = false;
  mat.emissiveIntensity = 0.55;

  const index = [];
  for (let i = 0; i < SEG; i++) for (let k = 0; k < SIDES; k++) {
    const a = i * SIDES + k, b = i * SIDES + (k + 1) % SIDES;
    index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
  }
  const group = new THREE.Group();
  const streaks = Array.from({ length: STREAKS }, (_, i) => {
    const geo = new THREE.BufferGeometry();
    geo.setIndex(index);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * SIDES * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((SEG + 1) * SIDES * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array((SEG + 1) * SIDES * 4).fill(1), 4));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;   // the ends move after build
    group.add(mesh);
    return {
      geo,
      angle: (i + ctx.rng() * 0.6) / STREAKS * Math.PI * 2, reach: 0.6 + 0.4 * ctx.rng(),
      sway: ctx.rng() * Math.PI * 2, turns: 0.3 + ctx.rng() * 0.3, phase: ctx.rng(),
    };
  });

  const a = new THREE.Vector3(), b = new THREE.Vector3(), axis = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  const p = new THREE.Vector3(), n = new THREE.Vector3(), mid = new THREE.Vector3(0, 1.5, 0);

  function update(t, state) {
    const s = state.params.strength, from = state.points.from, to = state.points.to;
    a.fromArray(from.at); b.fromArray(to.at);
    const floorY = a.y >= 0 && b.y >= 0 ? 0.01 : -Infinity;
    axis.subVectors(b, a);
    const len = axis.length();
    group.visible = s > 0 && len > 0.05;
    if (!group.visible) return;
    axis.divideScalar(len);
    // Stop at the near side of a named prop: its half-height (from the engine) for vertical air, its radius for level air.
    const trim = q => {
      const up = Math.abs(axis.y), r = q.radius || 0;
      return Math.min(up * (q.half ?? r) + (1 - up) * r, len * 0.4);
    };
    const t0 = trim(from), t1 = trim(to);
    a.addScaledVector(axis, t0); b.addScaledVector(axis, -t1);
    mid.addVectors(a, b).multiplyScalar(0.5);
    u.crossVectors(axis, Math.abs(axis.z) < 0.9 ? Z : UP).normalize();
    v.crossVectors(axis, u);
    const thick = params.width * 0.045 * (0.5 + 0.5 * s);
    const tidy = Math.min(1, a.distanceTo(b) / 2);   // short runs stay narrow, not a tangle

    for (const k of streaks) {
      const pos = k.geo.attributes.position, nor = k.geo.attributes.normal, col = k.geo.attributes.color;
      for (let i = 0; i <= SEG; i++) {
        const f = i / SEG;
        // Near-parallel streaks with one gentle bend.
        const spread = params.width / 2 * k.reach * (1 - 0.3 * f) * tidy;
        const swirl = k.angle + 0.15 * tidy * Math.sin(f * k.turns * Math.PI * 2 + k.sway);
        p.lerpVectors(a, b, f).addScaledVector(u, Math.cos(swirl) * spread).addScaledVector(v, Math.sin(swirl) * spread);
        // Comet: grows toward its head and stops sharply, so one still frame shows the direction.
        const c = (((f * COMETS - t * SPEED + k.phase) % 1) + 1) % 1;
        const head = c < 0.9 ? (c / 0.9) ** 2 : (1 - c) / 0.1;
        const ends = Math.min(1, f / 0.06, (1 - f) / 0.04);
        const r = thick * (0.2 + 0.8 * head) * (0.35 + 0.65 * ends);
        for (let j = 0; j < SIDES; j++) {
          const q = j / SIDES * Math.PI * 2, at = i * SIDES + j;
          n.copy(u).multiplyScalar(Math.cos(q)).addScaledVector(v, Math.sin(q));
          nor.setXYZ(at, n.x, n.y, n.z);
          pos.setXYZ(at, p.x + n.x * r, Math.max(p.y + n.y * r, floorY), p.z + n.z * r);
          col.setW(at, s * (0.5 + 0.45 * head) * (0.3 + 0.7 * ends));
        }
      }
      pos.needsUpdate = nor.needsUpdate = col.needsUpdate = true;
    }
  }

  return {
    object: group,
    update,
    setColor(hex) {
      mat.color.set(hex); mat.emissive.set(hex);
      mat.userData.rimColor.value.set(hex).lerp(new THREE.Color(0xffffff), 0.6);
    },
    setGlow(g) { mat.emissiveIntensity = 0.55 + 0.7 * g; },
    labelPoint() { return mid.clone(); },
    dispose() { for (const k of streaks) k.geo.dispose(); mat.dispose(); },
  };
}
