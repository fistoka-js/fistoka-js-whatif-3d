// Prop: bat. A chunky cartoon bat (animal): a fruit bat (fox face) or a big-eared bat, flying with flapping wings or hanging upside down.
// Exports: meta, build(params, ctx). Faces +x. The two wings are skinned membranes over an arm and four finger bones; the flap is a pure function of t.
// Shape facts (Wikipedia "Bat"): the wing is a skin stretched between the elongated finger bones, the body and the legs; all bats fold it away when resting.
// By eye: proportions, colours, wing outline and the flap angles (stylised, not measured). One unit is not a real size (the engine scales the prop to fit its box).

import * as THREE from 'three';

const SPECIES = {   // head: radius, x; snout: cone length (0 = none); ear: [radius, height, lean outward]
  fruit: { color: 'brown', head: [0.1, 0.22], snout: 0.11, ear: [0.04, 0.1, 0.3], nose: 0x2a1b17 },
  'big-eared': { color: '#6e6a78', head: [0.085, 0.21], snout: 0.03, ear: [0.08, 0.26, 0.3], nose: 0xff8fa3 },
};
const BEAT = 9.4;   // wing beats at about 1.5 per second

export const meta = {
  name: 'bat',
  summary: 'A cartoon bat with flapping wings, flying or hanging upside down. Good for night, caves, mammals.',
  notes: 'Flies in place toward +x. Wing beat speed is fixed (about 1.5 beats a second); "flap" sets how big the beat is and "spread" opens or folds the wings. No sound waves, no branch or cave; pair it with another prop for those.',
  tags: ['animal', 'sky', 'night'],
  floats: p => p.pose === 'flying',
  floatsNote: 'flying floats; hanging is upside down and not placed on the ground (it needs something to hang from)',
  params: {
    color: { type: 'color', default: null, doc: 'fur colour; default is brown (fruit) or slate grey (big-eared)' },
    species: { type: 'enum', values: ['fruit', 'big-eared'], default: 'fruit', doc: 'fruit = fox face and round ears; big-eared = small head, huge ears' },
    pose: { type: 'enum', values: ['flying', 'hanging'], default: 'flying', doc: 'flying = wings out in flight; hanging = upside down, head down (set spread low to fold the wings around it)' },
  },
  ownColor: p => SPECIES[p.species]?.color,
  animatable: {
    flap: { type: 'number', min: 0, max: 1, default: 1, doc: 'wing beat size: 0 = wings held still, 1 = full beat (the beat speed is fixed). Hanging only shivers a little' },
    spread: { type: 'number', min: 0, max: 1, default: 1, doc: 'wings: 0 = folded against the body, 1 = fully open' },
  },
};

// Wing in its own plane for the right side: x forward, z outward. S shoulder, W wrist, T = finger tips (in the hand frame, from W), H hip.
const S = [0.04, 0.0], W = [0.12, 0.36], H = [-0.3, 0.04], TIPS = [[0.2, 0.62], [0.05, 0.78], [-0.15, 0.7], [-0.3, 0.52]].map(t => [t[0] - W[0], t[1] - W[1]]);

function wingMembrane(sd, tint) {
  // vertices: [x, z, weight on the hand]; the hand weight 1 moves with the hand, 0 stays with the arm
  const v = [], tri = [], add = (x, z, w) => (v.push([x, z, w]), v.length - 1);
  const iW = add(W[0], W[1], 1), tip = TIPS.map(t => add(W[0] + t[0], W[1] + t[1], 1));
  for (let i = 0; i < 3; i++) {   // scalloped edge between the finger tips
    const a = TIPS[i], b = TIPS[i + 1], n = add(W[0] + (a[0] + b[0]) / 2 * 0.72, W[1] + (a[1] + b[1]) / 2 * 0.72, 1);
    tri.push([iW, tip[i], n], [iW, n, tip[i + 1]]);
  }
  const iS = add(S[0], S[1], 0), iH = add(H[0], H[1], 0), nn = add((W[0] + TIPS[3][0] + H[0]) / 2 - 0.02, (W[1] + TIPS[3][1] + H[1]) / 2 + 0.04, 0.5);
  tri.push([iS, iW, iH], [iW, tip[3], nn], [iW, nn, iH]);
  const pos = new Float32Array(v.length * 3), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(tri.flat());
  g.userData = { v, sd };
  return g;
}

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, sp = SPECIES[params.species];
  const base = new THREE.Color(ctx.color(params.color || sp.color));
  const fur = keep(ctx.mat.solid(base, { rough: 0.7, rim: 0.3 }));
  const skin = keep(ctx.mat.solid(base.clone().multiplyScalar(0.72), { rough: 0.8, rim: 0.2 })); skin.side = THREE.DoubleSide;
  const bone = keep(ctx.mat.solid(base.clone().multiplyScalar(0.42), { rough: 0.7, main: false }));
  const pink = keep(ctx.mat.solid(0xe58ca0, { rough: 0.7, main: false })), nose = keep(ctx.mat.solid(sp.nose, { rough: 0.5, main: false }));
  const white = keep(ctx.mat.solid(0xffffff, { rough: 0.2, main: false })), black = keep(ctx.mat.solid(0x0b0c10, { rough: 0.2, main: false, rim: 0 }));
  const sph = keep(new THREE.SphereGeometry(1, 18, 12)), cone = keep(new THREE.ConeGeometry(1, 1, 12));
  const root = new THREE.Group(), turn = new THREE.Group(), core = new THREE.Group(), body = new THREE.Group(); root.add(turn); turn.add(core); core.add(body); body.scale.setScalar(1.35);
  const m = (geo, mt, x, y, z, sx, sy = sx, sz = sx, parent = body) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.scale.set(sx, sy, sz); parent.add(o); return o; };
  m(sph, fur, 0, 0, 0, 0.2, 0.13, 0.12);                          // body
  m(sph, fur, sp.head[1], 0.03, 0, sp.head[0], sp.head[0] * 0.95, sp.head[0] * 0.95);   // head
  if (sp.snout > 0.05) { const o = m(cone, fur, sp.head[1] + 0.12, 0.0, 0, 0.055, sp.snout, 0.045); o.rotation.z = -Math.PI / 2; }
  m(sph, nose, sp.head[1] + sp.head[0] + sp.snout * 0.85, 0.0, 0, 0.022);
  for (const s of [-1, 1]) {
    const ear = m(cone, fur, sp.head[1] - 0.02, 0.03 + sp.head[0] * 0.8, s * sp.head[0] * 0.55, sp.ear[0], sp.ear[1], sp.ear[0] * 0.7); ear.rotation.x = s * sp.ear[2]; ear.rotation.z = 0.2;
    const inner = m(cone, pink, 0.006, 0.0, s * 0.012, 0.7, 0.8, 0.5, ear); inner.position.x = 0.4 * sp.ear[0];
    m(sph, white, sp.head[1] + sp.head[0] * 0.72, 0.075, s * sp.head[0] * 0.5, 0.026); m(sph, black, sp.head[1] + sp.head[0] * 0.72 + 0.014, 0.078, s * sp.head[0] * 0.55, 0.017);
    const leg = m(cone, bone, -0.2, -0.08, s * 0.05, 0.02, 0.1, 0.02); leg.rotation.z = 0.5;
  }
  const rodGeo = (a, b) => { const d = new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]), len = d.length(), g = new THREE.CylinderGeometry(0.012, 0.017, len, 6); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return g; };
  const wings = [-1, 1].map(sd => {
    const piv = new THREE.Group(); piv.position.set(0.04, 0.05, sd * 0.09); core.add(piv);
    const hand = new THREE.Group(); hand.position.set(W[0], 0, sd * W[1]); piv.add(hand);
    const rod = (a, b, parent) => { const g = keep(rodGeo([a[0], sd * a[1]], [b[0], sd * b[1]])); const o = new THREE.Mesh(g, bone); o.position.set(a[0], 0, sd * a[1]); parent.add(o); };
    rod(S, W, piv); for (const t of TIPS) rod([0, 0], t, hand);
    const thumb = m(cone, bone, 0.015, 0.0, sd * 0.02, 0.016, 0.04, 0.016, hand); thumb.rotation.z = -0.8;
    const g = keep(wingMembrane(sd)); const mesh = new THREE.Mesh(g, skin); mesh.frustumCulled = false; piv.add(mesh);
    return { piv, hand, g, sd };
  });
  const place = (t, flap, spread, hang) => {
    const f = 1 - spread, amp = flap * (hang ? 0.35 : 1), ph = t * BEAT;
    for (const w of wings) {
      const s = w.sd, up = 0.2 * spread + 0.8 * spread * amp * Math.sin(ph) - 0.9 * f * (hang ? 0.3 : 0.5);
      w.piv.rotation.set(-s * up, -s * f * 1.35, 0);
      w.hand.rotation.set(-s * 0.55 * spread * amp * Math.sin(ph - 0.9), -s * f * 2.3, 0);
      w.piv.updateMatrix(); w.hand.updateMatrix();
      const { v } = w.g.userData, p = w.g.attributes.position, q = new THREE.Vector3();
      for (let i = 0; i < v.length; i++) {
        q.set(v[i][0], 0, s * v[i][1]);
        const moved = q.clone().sub(w.hand.position).applyMatrix4(w.hand.matrix);
        q.lerp(moved, v[i][2]); p.setXYZ(i, q.x, q.y, q.z);
      }
      p.needsUpdate = true; w.g.computeVertexNormals();
    }
    core.position.y = hang ? 0 : 0.03 * amp * Math.sin(ph + 1.2);
    core.rotation.z = hang ? 0.05 * Math.sin(t * 0.9) : 0.07 * amp * Math.sin(ph + 0.3);
  };
  const hang = params.pose === 'hanging';
  if (hang) turn.rotation.z = -Math.PI / 2; else turn.rotation.y = -0.6;
  // Bounds: the union of the shape over the whole beat at every spread, so no pose leaves the box.
  const box = new THREE.Box3();
  for (const fl of [0, 1]) for (const spd of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) for (let i = 0; i < 12; i++) { place(i / 12 * 2 * Math.PI / BEAT, fl, spd, hang); root.updateMatrixWorld(true); box.union(new THREE.Box3().setFromObject(root, true)); }
  box.expandByScalar(0.02); place(0, 1, 1, hang);
  return {
    object: root, bounds: box,
    update(t, state) { const a = state?.params || {}; place(t, a.flap ?? 1, a.spread ?? 1, hang); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
