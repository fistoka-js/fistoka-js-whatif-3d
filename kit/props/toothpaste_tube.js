// Prop: toothpaste_tube. A chunky toothpaste tube lying on the ground, nozzle to the right, crimped flat end to the left.
// Exports: meta, build(params, ctx), ribbonAt(u) (centre line of the paste, u 0..1 from the nozzle).
// `squeeze` flattens the tube from the crimped end and pushes out a ribbon of paste (optional coloured stripes) that falls to the ground and piles up in a coil.
// Drawn with a screw cap on (nothing can come out) or with the cap lying beside it (paste can come out). Everything is a pure function of the params.
// By eye: all sizes, the flat width (a flattened tube is wider than the round one: real, the circumference is kept, but the numbers are mine), the coil, the stripe twist, colours.
// Not modelled: paste volume (ribbon length is a picture of `squeeze`, not of a real volume), paste sagging or sliding, the tube bending or rolling, a hand, a label or print on the tube.

import * as THREE from 'three';
import { rbox, kit } from './lib/machines.js';

export const meta = {
  name: 'toothpaste_tube',
  summary: 'A toothpaste tube, cap off by default: squeeze it flat from the crimped end and striped paste coils out.',
  notes: 'Animate squeeze 0..1: the tube flattens from the crimped end and paste ribbon grows and piles in a coil in front of the nozzle. Paste only shows with cap=false (the cap then lies beside the tube); with cap=true the tube still flattens but nothing comes out. The ribbon is a heap that grows as squeeze rises; use it as a stand-in for a rising amount, not as a measured volume.',
  tags: ['everyday', 'science'],
  floats: false,
  params: {
    color: { type: 'color', default: '#2f80ed', doc: 'tube body colour (a band round the body takes the stripe colour)' },
    paste: { type: 'color', default: '#ffffff', doc: 'paste colour' },
    stripe: { type: 'bool', default: true, doc: 'two coloured stripes spiral round the paste ribbon' },
    stripeColor: { type: 'color', default: '#e8353d', doc: 'colour of the stripes (also the band on the tube when stripe is on)' },
    cap: { type: 'bool', default: false, doc: 'true: screw cap on the nozzle, no paste can come out; false: cap off and lying beside the tube, paste can come out' },
  },
  animatable: { squeeze: { min: 0, max: 1, default: 0, doc: '0 full tube and no paste out; 1 tube flat from the crimped end and a long coiled ribbon of paste (only with cap=false)' } },
};

const R = 0.16, HF = 0.025, WF = 0.235, RN = 0.062, XN = 0.442, X0 = -0.43, X1 = 0.38, RR = 0.05, CX = XN + 0.22, RC = 0.15, U0 = 0.11, TURNS = 2.7;
const clamp = v => Math.min(1, Math.max(0, v)), ss = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
const sp = (v, p) => Math.sign(v) * Math.abs(v) ** p;

// Centre line of the ribbon: falls from the nozzle to the ground, then winds round and round, each turn a little smaller and one paste-width higher.
export function ribbonAt(u) {
  if (u < U0) { const q = u / U0, e = ss(0, 1, q); return [XN + (CX - XN) * q, RR + (R - RR) * (1 - e), 0]; }
  const f = (u - U0) / (1 - U0), phi = 2 * Math.PI * TURNS * f, r = RC * (1 - 0.15 * phi / (2 * Math.PI));
  return [CX + r * Math.sin(phi), RR + 2 * RR * phi / (2 * Math.PI), RC - r * Math.cos(phi)];
}

// A surface along the tube (x from xa to xb) whose cross-section follows the squeeze; off puffs it out a hair.
function tubeSurface(xa, xb, nx, nr, off) {
  const pos = new Float32Array((nx + 1) * (nr + 1) * 3), idx = [];
  for (let j = 0; j < nx; j++) for (let k = 0; k < nr; k++) { const a = j * (nr + 1) + k, b = a + nr + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
  const set = s => {
    const xf = -0.3 + s * 0.46;
    for (let j = 0; j <= nx; j++) {
      const x = xa + (xb - xa) * j / nx, u = clamp((x - 0.24) / 0.14), rd = RN + (R - RN) * Math.sqrt(1 - u * u), F = 1 - ss(xf - 0.1, xf + 0.1, x);
      const h = rd + (HF - rd) * F + off, w = rd + (WF - rd) * F + off, yc = R + (HF - R) * F, p = 1 - 0.35 * F;
      for (let k = 0; k <= nr; k++) {
        const a = -Math.PI / 2 + 2 * Math.PI * k / nr, i = (j * (nr + 1) + k) * 3;
        pos[i] = x; pos[i + 1] = Math.max(0, yc + h * sp(Math.sin(a), p)); pos[i + 2] = w * sp(Math.cos(a), p);
      }
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  };
  return { geo, set };
}

export function build(params, ctx) {
  const k = kit(ctx), group = new THREE.Group(), cap = !!params.cap, body = k.main(ctx.color(params.color), { rough: 0.4, rim: 0.3 });
  const stripeHex = params.stripe ? ctx.color(params.stripeColor) : 0xf4f5f8, white = k.mat(0xf4f5f8, { rough: 0.35, rim: 0.3 });
  const put = (g, m, x, y, z) => { const o = k.mesh(g, m, x, y, z, group); o.frustumCulled = false; return o; };
  // tube body, shoulder band, crimped end with ridges, neck with threads
  const main = tubeSurface(X0, X1, 48, 24, 0), band = tubeSurface(0.02, 0.12, 8, 24, 0.005);
  put(main.geo, body, 0, 0, 0); put(band.geo, k.mat(stripeHex, { rough: 0.4, rim: 0.3 }), 0, 0, 0);
  put(rbox(0.1, 0.05, 0.47, 0.015), body, -0.45, 0.025, 0);
  for (let i = 0; i < 5; i++) put(new THREE.BoxGeometry(0.01, 0.012, 0.44), body, -0.485 + i * 0.021, 0.053, 0);
  const cyl = (r, l, x) => { const g = new THREE.CylinderGeometry(r, r, l, 20); g.rotateZ(Math.PI / 2); return put(g, white, x, R, 0); };
  cyl(RN, XN - 0.37, (XN + 0.37) / 2); for (let i = 0; i < 3; i++) cyl(RN + 0.008, 0.01, 0.395 + i * 0.019);
  // the nozzle mouth: a dab of paste
  const pasteMat = k.mat(ctx.color(params.paste), { rough: 0.35, rim: 0.25 });
  const dab = new THREE.CylinderGeometry(0.05, 0.05, 0.012, 20); dab.rotateZ(Math.PI / 2); put(dab, pasteMat, XN, R, 0);
  // cap: faceted, with a wider rim at the open end; on the nozzle or lying on its side in front
  const prof = [[0, 0], [0.094, 0], [0.094, 0.022], [0.084, 0.022], [0.084, 0.125], [0.07, 0.148], [0.04, 0.156], [0, 0.157]].map(([r, y]) => new THREE.Vector2(r, y));
  const cg = new THREE.LatheGeometry(prof, 14); cg.rotateZ(-Math.PI / 2);
  const capM = k.mat(0xf4f5f8, { rough: 0.35, rim: 0.3, flat: true });
  const capMesh = put(cg, capM, ...(cap ? [0.372, R, 0] : [-0.12, 0.094, 0.4]));
  if (!cap) capMesh.rotation.y = -0.4;
  // the paste ribbon: rings along the centre line, vertex colours for the stripes
  const N = 128, NR = 24, ring = NR + 1, rp = new Float32Array((N + 1) * ring * 3), rn = new Float32Array(rp.length), rc = new Float32Array(rp.length), ri = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < NR; j++) { const a = i * ring + j, b = a + ring; ri.push(a, b, a + 1, a + 1, b, b + 1); }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('normal', new THREE.BufferAttribute(rn, 3)); rg.setAttribute('color', new THREE.BufferAttribute(rc, 3)); rg.setIndex(ri);
  const ribMat = k.mat(0xffffff, { rough: 0.35, rim: 0.25 }); ribMat.vertexColors = true;
  const rib = put(rg, ribMat, 0, 0, 0), cP = new THREE.Color(ctx.color(params.paste)), cS = new THREE.Color(stripeHex);
  const T = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), pa = new THREE.Vector3(), pb = new THREE.Vector3();
  const setRibbon = s => {
    rib.visible = !cap && s > 0.002;
    if (!rib.visible) return;
    const grow = clamp(s / 0.05);
    for (let i = 0; i <= N; i++) {
      const u = s * i / N, e = 0.002;
      pa.set(...ribbonAt(Math.max(0, u - e))); pb.set(...ribbonAt(Math.min(1, u + e)));
      T.subVectors(pb, pa).normalize(); side.crossVectors(T, Y).normalize(); up.crossVectors(side, T);
      const c = ribbonAt(u), kk = (i / N - 0.95) / 0.05, r = RR * grow * (kk > 0 ? Math.sqrt(Math.max(0, 1 - kk * kk)) : 1), twist = -9 * u;
      for (let j = 0; j <= NR; j++) {
        const a = 2 * Math.PI * j / NR, ca = Math.cos(a), sa = Math.sin(a), o = (i * ring + j) * 3;
        const nx = ca * side.x + sa * up.x, ny = ca * side.y + sa * up.y, nz = ca * side.z + sa * up.z, col = params.stripe && ((a + twist) / (2 * Math.PI) * 2 % 1 + 1) % 1 < 0.4 ? cS : cP;
        rp[o] = c[0] + r * nx; rp[o + 1] = c[1] + r * ny; rp[o + 2] = c[2] + r * nz; rn[o] = nx; rn[o + 1] = ny; rn[o + 2] = nz; rc[o] = col.r; rc[o + 1] = col.g; rc[o + 2] = col.b;
      }
    }
    for (const n of ['position', 'normal', 'color']) rg.attributes[n].needsUpdate = true;
  };
  const pose = s => { main.set(s); band.set(s); setRibbon(s); };
  // size box: the tube at rest plus (cap off) the full coil, so the picture never rescales while it squeezes
  pose(0); group.updateMatrixWorld(true);
  const bounds = new THREE.Box3(); group.children.forEach(o => { if (o !== rib) bounds.expandByObject(o); });
  if (!cap) { pose(1); bounds.expandByObject(rib); bounds.max.x += 0.01; bounds.max.z += 0.01; }   // ring sampling moves the coil edge a few mm between squeezes
  bounds.min.z -= 0.006; bounds.max.z += 0.006; // the flat tube and its band are a hair wider than the crimp
  pose(0);
  return { object: group, bounds, update(t, state) { pose(clamp(state.params.squeeze ?? 0)); }, dispose() { k.dispose(); } };
}
