// Prop: rain. Many thin, fast, pale blue-white rain streaks falling through a box, meant to hang under a cloud.
// Exports: meta, build(params, ctx). Positions are a pure function of t (seeded start places, wrap-around fall, like hail).

import * as THREE from 'three';

export const meta = {
  name: 'rain',
  summary: 'Falling rain: many thin, fast blue-white streaks. Animate "amount" 0..1 to start, thicken or stop the shower.',
  notes: 'Put it under a cloud (the cloud\'s own "rain" stays 0): same x as the cloud, size about the cloud\'s size (1.2 to 2), at.y about half its size below the cloud underside so the top of its box meets the cloud. It falls from the top of its box to the bottom, over and over; on a ground it falls all the way to the ground. Always with its cloud in the shot. Animate amount 0 -> 1 when the rain starts (0.2 = a light drizzle, 1 = a downpour).',
  tags: ['nature', 'weather', 'water'],
  floats: true,
  params: {
    speed: { type: 'number', min: 0, max: 3, default: 1, doc: 'fall speed (1 = fast rain; 0 = streaks hanging still)' },
    slant: { type: 'number', min: -1, max: 1, default: 0.1, doc: 'sideways lean of the fall (wind): 0 straight down' },
    color: { type: 'color', default: '#d6e8ff', doc: 'colour of the streaks (pale blue-white by default)' },
  },
  animatable: {
    amount: { min: 0, max: 1, default: 1, doc: 'how hard it rains: share of the streaks showing (0 = no rain, 0.2 = drizzle, 1 = downpour)' },
  },
};

const COUNT = 320, LEN = 0.11, WIDE = 0.0045;   // streak length and half-width in box units: long and thick enough to read on a phone

export function build(params, ctx) {
  const rng = ctx.rng, slant = params.slant;
  const geo = new THREE.CylinderGeometry(0.35, 1, 1, 5, 1, true);   // tapered: thin tail on top, fuller at the falling end
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  mat.userData.main = false;   // the colour is in the instance colours (setColor below repaints them)
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT); mesh.frustumCulled = false;
  // Spread across the box so the streak with the most slant still stays inside it.
  const half = 0.46 - 0.25 * Math.abs(slant), st = [], shade = [];
  for (let i = 0; i < COUNT; i++) {
    st.push({ x: (rng() * 2 - 1) * half, z: (rng() * 2 - 1) * 0.36, ph: rng(), v: 0.85 + 0.3 * rng(), l: LEN * (0.7 + 0.6 * rng()), order: rng() });
    shade.push(0.82 + 0.18 * rng());
  }
  const base = new THREE.Color(ctx.color(params.color)), tmp = new THREE.Color();
  const paint = () => { for (let i = 0; i < COUNT; i++) mesh.setColorAt(i, tmp.copy(base).multiplyScalar(shade[i])); mesh.instanceColor.needsUpdate = true; };
  paint();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), zAxis = new THREE.Vector3(0, 0, 1);
  function update(t, state) {
    const amount = state.params.amount;
    // On a ground the streaks fall all the way to it (state.floor, in box units from the centre), not just to the box bottom.
    const low = typeof state.floor === 'number' && state.floor < 0.3 ? state.floor : -0.5, drop = 0.5 - low;
    q.setFromAxisAngle(zAxis, Math.atan(slant * 0.5 / drop));   // each streak leans along its path
    st.forEach((h, i) => {
      const u = (((t * params.speed * h.v * 1.7 / drop + h.ph) % 1) + 1) % 1;   // 0 = top .. 1 = bottom; about 0.6 s per fall at speed 1
      const on = h.order < amount, len = on ? h.l * Math.min(1, 0.15 + u / 0.08) : 0;   // grows in at the top: no hard top edge
      pos.set(h.x + slant * (u - 0.5) * 0.5, 0.5 - len / 2 - u * (drop - len), h.z);   // the top of the streak starts at the box top, its tip lands on the ground
      m4.compose(pos, q, sc.set(on ? WIDE : 0, len, on ? WIDE : 0)); mesh.setMatrixAt(i, m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(0, { params: { amount: 1 } });
  return {
    object: mesh,
    bounds: new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.4), new THREE.Vector3(0.5, 0.5, 0.4)),
    update,
    setColor(hex) { base.setHex(hex); paint(); },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
