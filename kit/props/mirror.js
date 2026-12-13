// Prop: mirror. A plane, concave or convex mirror on a stand, with light rays that arrive, reflect and travel on.
// Exports: meta, build(params, ctx), RAYS (the fixed sizes in mm), surface(kind, y) -> { x, n } of the silver, reflect(d, n), paths(kind, angle).
// Every ray is computed where it meets the silver: r = d - 2 (d.n) n, n = the true normal of the surface there. Nothing is drawn "to look right".
// The curved mirrors are PARABOLOIDS, x = y^2 / 4f, not spheres: only a parabola brings all rays parallel to its axis to one point
// (Wikipedia "Mirror": rays parallel to the axis pass through the focus; "Curved mirror": a sphere does not, spherical aberration; convex: the focus lies behind the mirror, unreachable).
// Angle of reflection = angle of incidence, both measured from the normal; household mirrors: silver on the back of the glass under paint; optical mirrors: metal on the front: Wikipedia "Mirror".
// So the plane mirror is glass with the silver behind it, the curved ones have the metal in front. Left out: the small shift of a ray by bending in the thin glass of the plane mirror.
// All rays run at one speed, so in the concave mirror they reach the focus together (equal paths: a property of the parabola).
// By eye: all sizes, focal length 62 mm, stand, frame, and the mirrored room, which is made up: the real scene is not mirrored.
// Lengths in mm. The light comes along +x, the mirror looks to -x, rays lie in the upright plane z = 0; the whole is turned so that the face shows.

import * as THREE from 'three';
import { dress, plain } from './lib/dress.js';
import { merge } from './lib/sweep.js';
import { tightBounds } from './lib/arthropod.js';

export const RAYS = { f: 62, h: 125, start: 150, ys: [-42, -27, -12, 12, 27, 42], plane: 115, after: 70, radius: 50 };
const D = Math.PI / 180, clamp = v => Math.min(1, Math.max(0, v)), ss = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };

export const meta = {
  name: 'mirror',
  summary: 'A plane, concave or convex mirror on a stand with exact light rays.',
  notes: 'Does not mirror the real scene. Light comes from the left. rotate y -30 (convex -20) = exact side view.',
  tags: ['light', 'science', 'optics'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'light rays (without rays: the frame)' },
    kind: { type: 'enum', values: ['plane', 'concave', 'convex'], default: 'plane', doc: 'concave: rays meet; convex: rays spread' },
    rays: { type: 'bool', default: true, doc: 'false: progress and angle do nothing' },
  },
  ownColor: p => p.rays ? '#ff9f12' : p.kind === 'plane' ? '#8a5a33' : '#2b2e33',
  animatable: {
    progress: { min: 0, max: 1, default: 1, doc: 'rays arrive, reflect, travel on' },
    angle: { min: 0, max: 70, default: 40, doc: 'plane only: degrees from the normal' },
  },
};

const unit = ([x, y]) => { const l = Math.hypot(x, y); return [x / l, y / l]; };
export const reflect = (d, n) => { const k = 2 * (d[0] * n[0] + d[1] * n[1]); return [d[0] - k * n[0], d[1] - k * n[1]]; };
// The silver at height y above the axis: its place along the axis and its normal, pointing to the light.
export function surface(kind, y) {
  if (kind === 'plane') return { x: 0, n: [-1, 0] };
  const s = kind === 'concave' ? -1 : 1, { f } = RAYS;
  return { x: s * y * y / (4 * f), n: unit([-1, s * y / (2 * f)]) };
}
// Each ray: from, hit, dir (after the mirror), in = length before, out = length after. Height is measured from the axis.
export function paths(kind, angle) {
  if (kind === 'plane') {
    const d = [Math.cos(angle * D), -Math.sin(angle * D)], L = RAYS.plane;
    return [{ from: [-d[0] * L, -d[1] * L], hit: [0, 0], dir: reflect(d, surface(kind, 0).n), in: L, out: L }];
  }
  const total = RAYS.start + RAYS.f + RAYS.after;
  // Convex: the rays spread, so they end 25 mm sooner, or the lowest would end 7 mm above the floor (now 22).
  return RAYS.ys.map(y => { const { x, n } = surface(kind, y), a = x + RAYS.start; return { from: [-RAYS.start, y], hit: [x, y], dir: reflect([1, 0], n), in: a, out: total - a - (kind === 'convex' ? 25 : 0) }; });
}

// The curved glass: front and back along the parabola, edge round.
function dish(kind) {
  const { radius: R } = RAYS, pts = [], at = y => surface(kind, y).x, n = 12;
  for (let i = 0; i <= n; i++) pts.push([R * i / n, 0]); const back = kind === 'convex' ? 3 : 4;
  const front = new THREE.LatheGeometry(pts.map(([r]) => new THREE.Vector2(Math.max(r, 1e-4), -at(r))), 64), rear = new THREE.LatheGeometry(pts.reverse().map(([r]) => new THREE.Vector2(Math.max(r, 1e-4), -at(r) - back)), 48);
  for (const g of [front, rear]) g.rotateZ(Math.PI / 2);   // lathe up (+y) becomes -x, to the light
  return [front, rear];
}

function rounded(w, h, r, P = new THREE.Shape()) {
  const x = w / 2, y = h / 2; P.moveTo(-x + r, -y); P.lineTo(x - r, -y); P.absarc(x - r, -y + r, r, -Math.PI / 2, 0); P.lineTo(x, y - r); P.absarc(x - r, y - r, r, 0, Math.PI / 2);
  P.lineTo(-x + r, y); P.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); P.lineTo(-x, -y + r); P.absarc(-x + r, -y + r, r, Math.PI, 1.5 * Math.PI); return P;
}

const SILVER = `void coat(vec3 p, vec2 flag) { gAt = vec3(p.z, p.y, p.x) * 0.0042;
  gShine = 1.35; gT = vec3(0.86, 0.9, 0.92);
  vec2 q = abs(p.zy) - vec2(uW, uH) + 3.0; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 3.0; if (uW < 1.0) d = length(p.zy) - 50.0;
  float bevel = smoothstep(-3.2, -2.6, d); gAt += bevel * vec3(0.25, 0.35, 0.0); lay(vec3(0.62, 0.72, 0.70), 0.3 * bevel); }`;
const WOOD = `void coat(vec3 p, vec2 flag) { vec3 q = abs(p.y) > abs(p.z) * 1.22 ? vec3(p.z, p.y, p.x) : p; float g = n3(vec3(q.y * 0.03, q.z * 0.5, q.x * 0.5) + 7.0) + 0.5 * n3(vec3(q.y * 0.1, q.z * 1.7, q.x * 1.7));
  gT = vec3(0.62 + 0.5 * g); gShine = 0.10; }`;
const DARK = `void coat(vec3 p, vec2 flag) { gT = vec3(0.92 + 0.16 * n3(p * 0.8)); gShine = uShine; }`;

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, { kind, rays } = params, { h, f, radius: R } = RAYS, plane = kind === 'plane', own = ctx.color(params.color ?? meta.ownColor(params));
  const object = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); object.add(body); body.scale.setScalar(0.01); head.position.y = h; body.add(head);
  body.rotation.y = (rays ? kind === 'convex' ? 20 : 30 : 68) * D;
  const lit = (c, rough, key, paint, u, o = {}) => keep(dress(ctx.mat.solid(c, { rough, rim: 0.1, main: false, ...o }), key, paint, u));
  const add = (g, m, parent, name) => { const o = new THREE.Mesh(keep(g), m); o.name = name; parent.add(o); return o; };
  const metal = lit(0x9aa2aa, 0.35, 'mirror-dark', DARK, { uShine: { value: 1 } }, { metal: 0.8 }), frame = lit(rays ? (plane ? 0x8a5a33 : 0x2b2e33) : own, plane ? 0.6 : 0.4, plane ? 'mirror-wood' : 'mirror-dark', plane ? WOOD : DARK, plane ? {} : { uShine: { value: 0.5 } }, { main: !rays });
  const silver = lit(0xffffff, 0.3, 'mirror-silver', SILVER, { uW: { value: plane ? 42 : 0 }, uH: { value: plane ? 52 : 0 } }); silver.metalness = 0.9; silver.userData.rim.value = 0; silver.side = THREE.DoubleSide;
  const paint = lit(0x5b6168, 0.7, 'mirror-dark', DARK, { uShine: { value: 0.08 } }); paint.side = THREE.DoubleSide;

  if (plane) {
    const ring = rounded(100, 120, 7); ring.holes.push(rounded(83, 103, 3, new THREE.Path()));
    const g = new THREE.ExtrudeGeometry(ring, { depth: 7, bevelThickness: 1.5, bevelSize: 1.5, bevelSegments: 4, curveSegments: 6 }); g.translate(0, 0, -5); g.rotateY(-Math.PI / 2); add(plain(g), frame, head, 'frame');
    const s = new THREE.ShapeGeometry(rounded(84, 104, 3), 6); s.rotateY(-Math.PI / 2); add(plain(s), silver, head, 'silver');
    const b = new THREE.ShapeGeometry(rounded(98, 118, 6), 6); b.rotateY(Math.PI / 2); b.translate(5.6, 0, 0); add(plain(b), paint, head, 'back');
  } else {
    const [front, rear] = dish(kind), x = surface(kind, R).x, b = kind === 'convex' ? 3 : 4; add(plain(front), silver, head, 'silver'); add(plain(rear), paint, head, 'back');
    const rim = new THREE.LatheGeometry([[R - 1.2, -2], [R + 2.6, -2], [R + 4, -0.6], [R + 4, b + 1], [R + 2.6, b + 2.4], [R - 1.2, b + 2.4], [R - 1.2, -2]].map(p => new THREE.Vector2(p[0], -p[1])), 72);
    rim.rotateZ(Math.PI / 2); rim.translate(x, 0, 0); const flat = rim.toNonIndexed(); rim.dispose(); flat.computeVertexNormals();
    const round = flat.attributes.normal, p = flat.attributes.position; for (let i = 0; i < p.count; i++) { const n = [round.getX(i), Math.hypot(round.getY(i), round.getZ(i))], r = Math.hypot(p.getY(i), p.getZ(i)), s = Math.sign(round.getY(i) * p.getY(i) + round.getZ(i) * p.getZ(i)); round.setXYZ(i, n[0], s * n[1] * p.getY(i) / r, s * n[1] * p.getZ(i) / r); }
    add(plain(flat), frame, head, 'frame');
  }
  // Stand: a round foot, a rod, a fork that grips the rim from below.
  const low = h - (plane ? 60 : R + 3), at = plane ? 1.5 : surface(kind, R).x + 1.5, lathe = (pts, n) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
  const foot = lathe([[0, 0], [38, 0], [40, 1.2], [40, 3.4], [39, 5], [36, 6], [12, 7.2], [7, 9], [6, 12], [6, 16], [5.4, 17], [3.6, 17.4], [3.6, low - 7]], 48), grip = new THREE.CapsuleGeometry(5.4, 5, 4, 14); grip.translate(0, low - 1.5, 0);
  for (const g of [foot, grip]) g.translate(at, 0, 0);
  add(plain(foot), metal, body, 'stand'); add(plain(grip), metal, body, 'stand');

  let glow = 0, light = null, color = new THREE.Color(own);
  if (rays) {
    const n = paths(kind, 0).length, thick = plane ? 1.15 : 0.55, rod = keep(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true)), cone = keep(new THREE.ConeGeometry(5, 14, 18)), ball = keep(new THREE.SphereGeometry(1, 16, 10)), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
    const flat = (c, o = {}) => { const m = keep(new THREE.MeshBasicMaterial({ color: c, toneMapped: false, ...o })); return m; };
    const beam = flat(own), halo = keep(ctx.mat.fresnelShell(own, { center: true, power: 5, strength: 0.3 })), white = flat(0xf4f7fa), dots = flat(0xbfe3ff);
    const piece = (g, m, name) => { const o = new THREE.Mesh(g, m); o.name = name; head.add(o); return o; };
    const legs = Array.from({ length: 2 * n }, (_, i) => ({ core: piece(rod, beam, i % 2 ? 'ray out' : 'ray in'), soft: piece(rod, halo, 'halo'), tip: piece(cone, beam, 'arrow') }));
    const knots = Array.from({ length: n }, () => piece(ball, beam, 'spot'));
    // A straight piece of light from a to a + dir * len.
    const lay = (o, a, dir, len, r) => { o.visible = len > 0.01; if (!o.visible) return; v.set(dir[0], dir[1], 0); o.quaternion.setFromUnitVectors(up, v); o.scale.set(r, len, r); o.position.set(a[0] + dir[0] * len / 2, a[1] + dir[1] * len / 2, 0); };
    const dash = (len, r) => { const list = []; for (let y = 0; y < len - 0.5; y += 8) { const g = new THREE.CylinderGeometry(r, r, Math.min(5, len - y), 8); g.translate(0, y + Math.min(5, len - y) / 2, 0); list.push(g); } return merge(THREE, list); };
    let normal = null, wedges = [], back = [], focus = null;
    if (plane) {
      const g = dash(RAYS.plane, 0.8); g.rotateZ(Math.PI / 2); normal = add(g, white, head, 'normal');
      wedges = [1, -1].map(side => {
        const N = 28, g = keep(new THREE.BufferGeometry()), p = new Float32Array((N + 1) * 12), idx = [];
        for (let i = 0; i < N; i++) for (const a of [4 * i, 4 * i + 2]) idx.push(a, a + 1, a + 5, a, a + 5, a + 4);
        const alpha = new Float32Array((N + 1) * 16); for (let i = 0; i <= N; i++) for (let k = 0; k < 4; k++) alpha.set(k < 2 ? [0.1, 0.42, 1, 0.5] : [0.55, 0.9, 1, 1], 4 * (4 * i + k));
        g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(alpha, 4)); g.setIndex(idx);
        const m = flat(0xffffff, { transparent: true, vertexColors: true, side: THREE.DoubleSide, depthWrite: false }), o = piece(g, m, 'angle'); return { o, m, g, p, N, side };
      });
    } else {
      focus = piece(ball, flat(0xffffff), 'focus'); focus.position.x = kind === 'concave' ? -f : f;
      if (kind === 'convex') back = paths(kind, 0).map(r => { const len = Math.hypot(f - r.hit[0], r.hit[1]), g = dash(len - 2.5, 0.7), o = add(g, dots, head, 'virtual ray'); o.position.set(r.hit[0], r.hit[1], 0); o.quaternion.setFromUnitVectors(up, v.set(-r.dir[0], -r.dir[1], 0)); o.userData.len = len; return o; });
    }
    const ys = back.map(o => { const p = o.geometry.attributes.position; o.geometry.computeBoundingSphere(); return Array.from({ length: p.count }, (_, j) => p.getY(j)); });   // full length
    light = { beam, halo, pose(progress, angle, opacity) {
      const all = paths(kind, angle), total = Math.max(...all.map(r => r.in + r.out)), s = progress * total;
      all.forEach((r, i) => {
        const a = Math.min(s, r.in), b = Math.min(Math.max(0, s - r.in), r.out), d = unit([r.hit[0] - r.from[0], r.hit[1] - r.from[1]]), [I, O] = [legs[2 * i], legs[2 * i + 1]];
        lay(I.core, r.from, d, a, thick); lay(I.soft, r.from, d, a, 4.4 * thick); lay(O.core, r.hit, r.dir, b, thick); lay(O.soft, r.hit, r.dir, b, 4.4 * thick);
        const put = (o, from, dir, where, gone) => { const k = ss(0, 12, gone - where - 7); o.visible = k > 0.01; o.scale.setScalar(Math.max(k, 0.01) * (plane ? 1 : 0.6)); o.quaternion.setFromUnitVectors(up, v.set(dir[0], dir[1], 0)); o.position.set(from[0] + dir[0] * where, from[1] + dir[1] * where, 0); };
        // Concave: the outer rays carry their arrow behind the focus, the next ones before it, the inner ones none, or the arrows would hide the crossing.
        const high = Math.abs(r.from[1]), at = plane ? 66 : kind === 'convex' ? 62 : high > 40 ? 95 : high > 20 ? 26 : 0;
        put(I.tip, r.from, d, plane ? 52 : 14, a); put(O.tip, r.hit, r.dir, at, at && b);
        knots[i].visible = s > r.in; knots[i].position.set(r.hit[0], r.hit[1], 0); knots[i].scale.setScalar(1.55 * thick);
        if (back[i]) { const len = back[i].userData.len, k = ss(0, 1, b / r.out) * len; back[i].visible = k > 0.5; const g = back[i].geometry, p = g.attributes.position, N = Math.ceil((len - 3) / 8);   // N dashes, the last one drawn is cut off at k
          ys[i].forEach((y, j) => p.setY(j, Math.min(y, k))); p.needsUpdate = true; g.setDrawRange(0, Math.min(N, Math.ceil(k / 8)) * g.index.count / N); }
      });
      for (const { o, m, g, p, N, side } of wedges) {
        // The lower wedge is the angle of reflection: it comes 0.1 later, after the angle of incidence above it.
        const k = ss(0.46, 0.6, progress - (side < 0 ? 0.1 : 0)); o.visible = k > 0.01 && angle > 0.3; m.opacity = k * opacity;
        const turn = angle * D; for (let i = 0; i <= N; i++) { const a = turn * i / N; [0, 40, 40, 41.6].forEach((r, j) => p.set([-Math.cos(a) * r, side * Math.sin(a) * r, 0], 12 * i + 3 * j)); }
        g.attributes.position.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox();
      }
      if (focus) { const met = kind === 'concave' ? ss(RAYS.start + f - 14, RAYS.start + f + 4, s) : ss(0.85, 1, progress); focus.visible = met > 0.01; focus.scale.setScalar(0.4 + 1.5 * met); }
      halo.uniforms.uStrength.value = 0.3 + 0.35 * glow;
    } };
  }
  const pose = (p, a, o) => { light?.pose(clamp(p), Math.min(70, Math.max(0, a)), o); };
  const steps = []; for (let i = 0; i <= (rays ? 14 : 0); i++) for (let a = 0; a <= (rays && plane ? 70 : 0); a += 5) steps.push([1 - i / 14, a, 1]);
  const bounds = tightBounds(object, s => pose(...(s || [1, 40, 1])), steps, 0.002); bounds.min.y = 0;
  return {
    object, bounds,
    setColor(hex) { if (!rays) { ctx.mat.setColor(object, hex); return; } color.setHex(hex); light.beam.color.copy(color).lerp(new THREE.Color(0xffffff), 0.25 * glow); light.halo.uniforms.uColor.value.copy(color); },
    setGlow(v) { glow = v; if (rays) { light.beam.color.copy(color).lerp(new THREE.Color(0xffffff), Math.min(0.5, 0.25 * v)); light.halo.uniforms.uStrength.value = 0.3 + 0.35 * v; } else ctx.mat.setGlow(object, 0.5 * v); },
    update(t, state) { const P = state?.params || {}; pose(P.progress ?? 1, P.angle ?? meta.animatable.angle.default, state?.opacity ?? 1); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
