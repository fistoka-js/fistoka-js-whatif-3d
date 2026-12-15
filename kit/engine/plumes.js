// Draw order of see-through parts around steam. three.js sorts them by renderOrder before distance, so a prop that uses renderOrder for its own
// layers (ice, bulb, fire ...) would be painted over a plume standing in front of it.
// Exports: plumeSort(props, camera) -> a sort for renderer.setTransparentSort, or null when the scene has no plume. A plume is a prop whose build() returned
// `plume` (its mesh); plume.userData.discs tells how far the steam really reaches (its box is wider than that).
// The plumes are put in order, far to near. Every other part gets a slot between them, and inside a slot three.js's own order stays.
// A plume counts on every frame of its scene, also while it is hidden, at its full size and its own place: the other props must not change order when it
// comes, grows, pulses or goes. While it flies or bobs, the place where it is now counts as well (pr.spots, set by stage.js), and it is drawn there.
// The other props are judged at their full size too, where they are now, or at their resting place while within 0.25 of it (a shake). A lasting "scale" or bound size does count.
// Which side of a plume a prop is on: shrink the prop (its box with the corners rounded off) about its middle, or grow it, until it just touches the steam.
// The plane between them at that point tells it: if the camera is on the prop's side of it, the prop is in front, else behind. When the rounded box is
// clear of the steam, such a plane is right from every camera, so the order changes only while they do not cover each other on screen.
// It does not ask whether the two meet on screen, so a prop beside the steam is sorted among the other props by the same rule.
// What this cannot do: when the prop's middle is in the steam, or the steam's whole column stands inside the prop (in a dome), three.js's
// order stays, so there a pulse or a shake can still change it. A prop that only just overlaps the steam gets one side as a whole, so a corner poking into
// the steam is veiled, or not, with the rest. Close to the steam, the side can be wrong for a hollow or bent prop (a laptop), for corners that the rounding
// cuts off, and while a pulse swells past the full size. A large prop beside the steam, overlapping it in depth, can still go under a farther prop that is
// in front of the steam. Two props on the same side of the steam can change order while it flies between them.

import * as THREE from 'three';

// three.js 0.160 WebGLRenderLists.js, reversePainterSortStable.
const usual = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || b.z - a.z || a.id - b.id;

// The point of the steam nearest to the origin, in the space that `to` leads to; null when the origin is inside. The steam is the hull of its discs.
// From a first point it goes, step by step, to the nearest point of a triangle between points it has found (Gilbert's method).
function nearest(discs, to) {
  const e = to.elements, O = new THREE.Vector3(), q = new THREE.Vector3(), tri = new THREE.Triangle(), line = new THREE.Line3();
  // The point of the steam that lies least far along v.
  const lowest = v => {
    const x = v.x * e[0] + v.y * e[1] + v.z * e[2], y = v.x * e[4] + v.y * e[5] + v.z * e[6], z = v.x * e[8] + v.y * e[9] + v.z * e[10], flat = Math.hypot(x, z) || 1;
    let best, low = Infinity;
    for (const d of discs) { const at = d.x * x + d.y * y - d.r * flat; if (at < low) { low = at; best = d; } }
    return new THREE.Vector3(best.x - best.r * x / flat, best.y, -best.r * z / flat).applyMatrix4(to);
  };
  let v = new THREE.Vector3(discs[0].x, discs[0].y, 0).applyMatrix4(to), found = [];
  for (let i = 0; i < 60; i++) {
    const w = lowest(v);
    if (v.lengthSq() - v.dot(w) < 1e-4 * v.lengthSq()) return v;
    found = [v, ...found.slice(-3)];
    let next = v;
    for (const [j, a] of found.entries()) for (const b of found.slice(j)) {
      tri.set(w, a, b);
      if (tri.getArea() > 1e-9) tri.closestPointToPoint(O, q); else line.set(w, a).closestPointToPoint(O, true, q);
      if (q.lengthSq() < next.lengthSq()) next = q.clone();
    }
    v = next; found.push(w);
    if (v.lengthSq() < 1e-12) return null;
  }
  return v.dot(lowest(v)) > 0 ? v : null;
}

export function plumeSort(props, camera) {
  const plumes = props.filter(p => p.inst.plume).flatMap(p => p.spots.map(m => ({ pr: p, inst: p.inst, m })));
  if (!plumes.length) return null;
  const screen = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

  // What three.js would know about a plume's mesh at this spot.
  const asItem = ({ inst: { plume }, m }) => {
    if (!plume.geometry.boundingSphere) plume.geometry.computeBoundingSphere();
    return { groupOrder: 0, renderOrder: plume.renderOrder, id: plume.id, z: plume.geometry.boundingSphere.center.clone().applyMatrix4(m).applyMatrix4(screen).z };
  };
  const boxOf = ({ inst: { plume }, localBox }) => {
    if (plume && !plume.geometry.boundingBox) plume.geometry.computeBoundingBox();
    return plume ? plume.geometry.boundingBox : localBox;
  };
  // 1: the prop is in front of the plume, -1: behind it, null: cannot say (one stands in the other, or a stage-space prop).
  const side = (pr, plume) => {
    const box = boxOf(pr);
    if (!box) return null;
    // Into the space where the prop, with its corners rounded off, is a ball of radius 1 around the origin.
    const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).clampScalar(1e-3, Infinity), ball = new THREE.Matrix4().makeScale(half.x, half.y, half.z).setPosition(box.getCenter(new THREE.Vector3()));
    const to = (pr.m ?? pr.spots.at(-1)).clone().multiply(ball).invert(), eye = camera.position.clone().applyMatrix4(to);
    to.multiply(plume.m);
    const { discs } = plume.inst.plume.userData;
    // The steam's column stands inside the prop from end to end (steam in a dome). 1.01: it may stand on the same floor.
    if ([discs[0], discs.at(-1)].map(d => new THREE.Vector3(d.x, d.y, 0).applyMatrix4(to)).every(p => Math.hypot(p.x, p.z) < 1 && Math.abs(p.y) < 1.01)) return null;
    const v = nearest(discs, to);
    return v && (eye.dot(v) < v.lengthSq() ? 1 : -1);
  };

  // Far to near: always take one that no other remaining plume is behind (the first, if they form a ring).
  const items = new Map(plumes.map(p => [p, asItem(p)])), left = plumes.sort((a, b) => usual(items.get(a), items.get(b))), order = [];
  // Of two plumes the smaller is judged as the prop: rounding off its box changes less.
  const size = p => boxOf(p).getSize(new THREE.Vector3()).length() * p.m.getMaxScaleOnAxis();
  const behind = (a, b) => ((size(a) > size(b) ? -side(b, a) : side(a, b)) || usual(items.get(a), items.get(b))) < 0;
  while (left.length) order.push(left.splice(Math.max(0, left.findIndex(a => !left.some(b => b !== a && behind(b, a)))), 1)[0]);

  const owner = new Map(props.map(p => [p.wrapper, p])), sides = new Map(), slots = new Map();
  const findSlot = item => {
    let o = item.object;
    while (o && !owner.has(o)) o = o.parent;
    const pr = owner.get(o), own = order.findIndex(p => p.pr === pr && p.m === pr.spots.at(-1));
    if (own >= 0) return own + 0.5;
    if (pr && !sides.has(pr)) sides.set(pr, order.map(p => side(pr, p)));
    let slot = 0;
    for (const [i, p] of order.entries()) {
      const s = pr ? sides.get(pr)[i] : null;   // environment parts and shadows: as three.js does it
      if (s === -1) break;
      if ((s ?? usual(item, items.get(p))) > 0) slot = i + 1;
    }
    return slot;
  };
  const slotOf = item => { if (!slots.has(item)) slots.set(item, findSlot(item)); return slots.get(item); };
  return (a, b) => slotOf(a) - slotOf(b) || usual(a, b);
}
