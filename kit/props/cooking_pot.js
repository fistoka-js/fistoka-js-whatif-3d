// Prop: cooking_pot. A steel stockpot or saucepan with an optional lid, liquid that can drop, and bubbles and steam.
// Exports: meta, build(params, ctx). Built with the pot radius = 1; the engine rescales to a unit box.
// By eye (no measured source): proportions, wall 0.05 of the radius, handle size, bubble size and speed, steam. Pure functions of t.
// Opaque pot: the liquid is seen from above or three-quarter only. Bubbles are domes breaking the surface, not bubbles rising inside.

import * as THREE from 'three';
import { tightBounds } from './lib/arthropod.js';
import { hash01 } from '../engine/rng.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const TAU = Math.PI * 2, R = 1, WALL = 0.05, FLOOR = 0.07, BUBBLES = 34, WISPS = 10;
const KINDS = { stockpot: { H: 1.4 }, saucepan: { H: 0.8 } };

export const meta = {
  name: 'cooking_pot',
  summary: 'A steel cooking pot (stockpot or saucepan), optional lid; liquid level and simmer animate. Sits on a burner.',
  notes: 'Opaque: the liquid shows only from above or three-quarter, not from the side. Level 0 = empty (no liquid drawn). With the lid on you see no liquid or bubbles; at simmer above 0.55 the lid rattles and a little steam leaks at the rim. Steam is a soft glow, easy to miss on a bright background. Not included: stove, flame, food pieces, scorch marks. The saucepan handle points along +x (rotate to turn it); the pot body stays centred on `at`. Sits on a flame_burner tripod at y 1.0 (bunsen), 0.9 (lamp), 0.67 (candle) x burner size, pot size 0.5 to 0.6; on a gas stove at y 0.405 over a burner (x +-0.25), size 0.42 (stockpot) or 0.5 (saucepan).',
  tags: ['science', 'kitchen', 'heat', 'liquid'],
  floats: false,
  params: {
    color: { type: 'color', default: '#d3d9e0', doc: 'pot and lid steel' },
    liquid: { type: 'color', default: '#4aa8e8', doc: 'liquid colour (water blue, soup red or orange)' },
    kind: { type: 'enum', values: ['stockpot', 'saucepan'], default: 'stockpot', doc: 'stockpot = tall, two side loops; saucepan = shallow, one long dark handle' },
    lid: { type: 'enum', values: ['off', 'on', 'ajar'], default: 'off', doc: 'off = open, liquid visible; on = closed; ajar = tilted, steam escapes' },
  },
  animatable: {
    level: { min: 0, max: 1, default: 0.7, doc: 'liquid height: 1 = nearly full, 0 = boiled dry (no liquid)' },
    simmer: { min: 0, max: 1, default: 0, doc: '0 = still and no steam, 0.3 = few bubbles, 1 = rolling boil with steam' },
  },
};

// Lathe from a profile of [r, y] points, skipping repeated points so the normals stay finite.
const lathe = pts => { const p = pts.filter((q, i) => !i || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 1e-6); return new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), 64); };
const arc = (cx, cy, r, a0, a1, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 24, r, 10, false);

export function build(params, ctx) {
  const { H } = KINDS[params.kind], lid = params.lid, made = [];
  const object = new THREE.Group(), keep = x => (made.push(x), x);
  const steel = keep(ctx.mat.solid(ctx.color(params.color), { rough: 0.3, metal: 0.4 }));
  const dark = keep(ctx.mat.solid(0x2a2a2e, { rough: 0.5, main: false }));
  const add = (geo, mat, parent = object) => { const m = new THREE.Mesh(keep(geo), mat); parent.add(m); return m; };
  const Ri = R - WALL, top = H * 0.9;

  // Body: one closed lathe, outside wall up, rolled rim, inside wall down, thick floor.
  add(lathe([[0, 0], ...arc(R - 0.1, 0.1, 0.1, -90, 0), ...arc(R - WALL / 2, H - WALL / 2, WALL / 2, 0, 180), ...arc(Ri - 0.1, FLOOR + 0.1, 0.1, 0, -90), [0, FLOOR]]), steel).name = 'body';
  add(new THREE.CylinderGeometry(R + 0.006, R + 0.006, 0.1, 64), keep(ctx.mat.solid(0x6f767d, { rough: 0.45, metal: 0.5, main: false }))).position.y = 0.06;

  // Handles: stockpot has two steel loops, saucepan one long dark handle and a small loop opposite.
  const loop = (s, y, len, rad) => { add(tube([[R - 0.02, y + len], [R + 0.24, y + len], [R + 0.36, y], [R + 0.24, y - len], [R - 0.02, y - len]].map(p => [p[0] * s, p[1], 0]), rad), steel); add(new THREE.BoxGeometry(0.07, len * 2.4, 0.22), steel).position.set(s * (R + 0.015), y, 0); };
  if (params.kind === 'stockpot') { loop(1, H - 0.35, 0.17, 0.065); loop(-1, H - 0.35, 0.17, 0.065); } else {
    const y = H - 0.2, h = add(tube([[R + 0.02, y, 0], [R + 0.45, y + 0.03, 0], [R + 0.95, y + 0.08, 0]], 0.095), dark); h.name = 'handle';
    add(new THREE.BoxGeometry(0.12, 0.22, 0.3), steel).position.set(R + 0.03, y, 0);
    loop(-1, H - 0.2, 0.11, 0.055);
  }

  // Liquid: a cylinder scaled in y (its top disc is the surface), a foam ring where it meets the wall, and dome bubbles.
  const liqMat = keep(ctx.mat.solid(ctx.color(params.liquid), { rough: 0.12, rim: 0.12, main: false, emissive: 0.18 }));
  const liq = add(new THREE.CylinderGeometry(Ri * 0.997, Ri * 0.997, 1, 64).translate(0, 0.5, 0), liqMat); liq.name = 'liquid';
  const pale = new THREE.Color(ctx.color(params.liquid)).lerp(new THREE.Color(0xffffff), 0.4);
  const foamMat = keep(ctx.mat.solid(pale.getHex(), { rough: 0.3, main: false, emissive: 0.25 }));
  const foam = add(new THREE.TorusGeometry(Ri * 0.985, 0.03, 8, 64).rotateX(Math.PI / 2), foamMat); foam.name = 'foam';
  const bGeo = keep(new THREE.SphereGeometry(1, 10, 7)), bubbles = [];
  for (let i = 0; i < BUBBLES; i++) { const m = new THREE.Mesh(bGeo, foamMat); m.name = 'bubble'; object.add(m); bubbles.push({ m, p: 0.7 + 0.6 * hash01(i * 3 + 1), ph: hash01(i * 3 + 2), thr: hash01(i * 3 + 3) }); }

  // Lid: thin dome with a dark knob. 'ajar' tips it up on one rim edge.
  const pivot = new THREE.Group(); object.add(pivot);
  if (lid !== 'off') {
    const Rl = R + 0.03, dome = r => 0.04 + 0.16 * (1 - (r / Rl) ** 2.2), rs = Array.from({ length: 9 }, (_, i) => Rl * i / 8);
    const g = add(lathe([[0, dome(0) - 0.03], ...rs.slice(1, -1).map(r => [r * (Rl - 0.04) / Rl, dome(r) - 0.03]), [Rl - 0.04, 0], [Rl, 0], ...rs.slice().reverse().map(r => [r, dome(r)])]), steel, pivot); g.position.x = -Rl; g.name = 'lid';
    const knob = add(new THREE.SphereGeometry(0.075, 14, 10), dark, pivot); knob.position.set(-Rl, dome(0) + 0.05, 0); knob.name = 'knob';
    pivot.position.set(Rl, H, 0);
  }
  // Steam wisps: soft additive glows, outside the size box.
  const wisps = Array.from({ length: WISPS }, () => { const s = ctx.mat.glowSprite(0xe6eef6, 0.5, 0); object.add(s); return s; });
  made.push(...wisps.map(w => w.material));

  const pose = (t, level, simmer, opacity = 1) => {
    level = clamp(level); simmer = clamp(simmer);
    const y0 = FLOOR + level * (top - FLOOR), wet = level > 0.002;
    liq.visible = wet && lid !== 'on'; liq.scale.y = Math.max(y0 - FLOOR, 1e-4); liq.position.y = FLOOR;
    foam.visible = liq.visible && simmer > 0.02; foam.position.y = y0; foam.scale.setScalar(1 - 0.02 * simmer); foamMat.emissiveIntensity = 0.25 + 0.2 * simmer;
    for (let i = 0; i < BUBBLES; i++) {
      const b = bubbles[i], x = t / b.p + b.ph, c = Math.floor(x), u = x - c, k = i * 17.3 + c * 5.71;
      const r = (0.04 + 0.05 * simmer) * (0.55 + 0.9 * hash01(k)) * Math.sin(Math.PI * u) ** 0.6 * ss(b.thr * 0.9, b.thr * 0.9 + 0.1, simmer);
      const a = hash01(k + 0.5) * TAU, rad = Math.sqrt(hash01(k + 0.9)) * Ri * 0.86;
      b.m.visible = liq.visible && r > 1e-3; b.m.position.set(rad * Math.cos(a), y0 - 0.3 * r, rad * Math.sin(a)); b.m.scale.set(r, r * 0.8, r);
    }
    if (lid !== 'off') {
      const rattle = lid === 'on' ? ss(0.55, 0.9, simmer) * wet : 0, s = Math.sin(TAU * 3.1 * t);
      pivot.rotation.z = lid === 'ajar' ? -0.22 : 0.03 * rattle * s; pivot.position.y = H + 0.02 * rattle * Math.abs(s);
    }
    const heat = ss(0.08, 0.7, simmer) * ss(0, 0.04, level) * (lid === 'on' ? 0.45 : 1);
    wisps.forEach((w, i) => {
      const p = 2.4 + 1.2 * hash01(i + 40), x = t / p + hash01(i + 50), c = Math.floor(x), u = x - c, k = i * 11.9 + c * 3.3, a = hash01(k) * TAU;
      const rad = lid === 'on' ? R : lid === 'ajar' ? 0.25 : Math.sqrt(hash01(k + 0.4)) * Ri * 0.7, base = lid === 'ajar' ? H + 0.1 : lid === 'on' ? H + 0.02 : Math.max(y0, H * 0.6);
      const sx = lid === 'ajar' ? -R * 0.55 : 0;
      w.position.set(sx + rad * Math.cos(a) + 0.18 * Math.sin(TAU * u + i), base + u * 1.25, rad * Math.sin(a));
      w.scale.setScalar(0.6 + 1.1 * u); w.material.opacity = 0.35 * heat * Math.sin(Math.PI * u) * opacity * (0.6 + 0.4 * hash01(k + 2)); w.visible = w.material.opacity > 0.002;
    });
  };

  const L = [0.7, 1, 0.3, 0], S = [0.5, 1, 0.6, 1], T = [0, 1.3, 2.9, 4.4];
  object.updateMatrixWorld(true);
  const bounds = tightBounds(object, i => pose(T[i], L[i], S[i]), [0, 1, 2, 3], 0.003); bounds.min.y = 0;
  const wide = Math.max(-bounds.min.x, bounds.max.x); bounds.min.x = -wide; bounds.max.x = wide; // handle on one side: keep the pot body centred on `at`
  pose(0, 0.7, 0);
  return {
    object, bounds,
    setColor(h) { ctx.mat.setColor(object, h); },
    update(t, state) { const P = state?.params || {}; pose(t, P.level ?? 0.7, P.simmer ?? 0, state?.opacity ?? 1); },
    dispose() { made.forEach(x => x.dispose()); },
  };
}
