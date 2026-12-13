// apple: a whole apple (stalk cavity with woody stalk, five-lobed base with dried flower remains, waxy streaked and speckled skin)
// or one halved lengthwise (moist flesh, core line, two seed chambers with brown seeds); the cut flesh can brown. Exports: meta, build(params, ctx).
// How: the apple is ONE blended shape f(x, y, z) (below 0 = inside) turned into triangles (solidMesh, as ear.js); colour, streaks, speckles and
// the whole cut face are drawn by the shader (bumpy) from the position, so they cost no triangles. Units: cm, standing on its base, stalk up.
// Sources: Wikipedia "Apple" (usually five carpels, one or two seeds each, seeds egg- to pear-shaped, tan to very dark brown; five sepals stay on
// the fruit; flesh usually pale yellowish-white; 2.5-12 cm; ground colour yellow/green, overcolour red; waxy cuticle; may be russeted);
// "Granny Smith" (bright light green, white spots, round); "Gala (apple)" (striped or mottled, orange streaks on a yellow base, most fruit 70-80 mm);
// "Red Delicious" (modern fruit uniformly red, elongated); "Enzymatic browning" (cut flesh browns when polyphenol oxidase meets oxygen; apples are
// prone to it; no timing given).
// By eye (not checked): the lobes on Red Delicious, exact heights and widths, seed chamber and core-line outline, where the pointed end of a
// seed lies, the speckle size, the colours of flesh and browning, how browning spreads (patchy, first near skin and core), the stalk shape.
// Skipped: bite, leaf.

import * as THREE from 'three';
import { noise3 } from './lib/noise.js';
import { smin, smax, egg, segment, rod, openness, slope, solidMesh, toGeo } from './lib/solidMesh.js';
import { bumpy } from './lib/bumpy.js';

const KINDS = {
  red: { color: '#a3141c', R: 3.3, H: 7.6, taper: 0.76, lobes: 0.1, lobeY: 0.5, ground: [0.85, 0.72, 0.28], over: [0.55, 0.05, 0.08], overAmt: 0, patch: 0.28, vary: 0.55, speck: 0.16, speckCol: [0.95, 0.85, 0.6], wax: 0.5, skin: [0.62, 0.08, 0.1], tint: [0.98, 0.84, 0.78], tintAmt: 0.45 },
  green: { color: '#79b53a', R: 3.4, H: 6.7, taper: 0.92, lobes: 0.035, lobeY: 0.35, ground: [0.85, 0.85, 0.35], over: [0.7, 0.2, 0.15], overAmt: 0, patch: 0.2, vary: 0.14, speck: 0.3, speckCol: [0.96, 0.98, 0.85], wax: 0.35, skin: [0.4, 0.62, 0.18], tint: [0.9, 0.96, 0.7], tintAmt: 0.5 },
  striped: { color: '#e6a73e', R: 3.3, H: 6.5, taper: 0.88, lobes: 0.06, lobeY: 0.4, ground: [0.9, 0.7, 0.25], over: [0.72, 0.13, 0.12], overAmt: 1, patch: 0, vary: 0.1, speck: 0.2, speckCol: [0.98, 0.9, 0.7], wax: 0.4, skin: [0.8, 0.3, 0.12], tint: [0.99, 0.9, 0.78], tintAmt: 0.4 },
};

export const meta = {
  name: 'apple',
  summary: 'An apple with stalk and speckled waxy skin; cut true halves it to show flesh, core and seeds.',
  notes: 'Cut face looks at +z; browning shows only with cut.',
  tags: ['food', 'nature', 'science'],
  floats: false,
  params: {
    color: { type: 'color', default: null, doc: 'skin; default fits the kind' },
    kind: { type: 'enum', values: ['red', 'green', 'striped'], default: 'red', doc: 'Red Delicious, Granny Smith or Gala' },
    cut: { type: 'bool', default: false, doc: 'halved lengthwise' },
  },
  ownColor: p => KINDS[p.kind ?? 'red'].color,
  animatable: { browning: { min: 0, max: 1, default: 0, doc: 'cut flesh: 0 fresh, 1 brown' } },
};

const GEO = new Map();           // finished geometry per kind and cut: a new build only copies it

function shapes(kind) {
  const K = KINDS[kind], R = K.R, H = K.H, LOBE = K.lobes, LY = K.lobeY * H;
  // The apple in its own height: body, lobes on the lower part, hollow for the stalk, basin for the flower end.
  const raw = (x, y, z) => {
    const th = Math.atan2(z, x), w = Math.min(1, Math.max(0, (LY - y) / LY)), L = 1 + LOBE * Math.cos(5 * th + 0.4) * w * w * (3 - 2 * w), s = 1 / L;
    const X = x * s, Z = z * s;
    let d = smin(egg(X, y, Z, [0.1, 0.6 * H, 0.05], [R, 0.4 * H, R]), egg(X, y, Z, [0, 0.4 * H, 0], [R * K.taper, 0.4 * H, R * K.taper]), 2.4) * L;
    d += 0.1 * (noise3(3, x * 0.35, y * 0.35, z * 0.35) - 0.5);
    d = smax(d, -segment(x, y, z, [0, H - 1.75, 0], [0, H + 1.5, 0], 0.3, 2.2), 0.9);
    return smax(d, -segment(x, y, z, [0, -0.8, 0], [0, -0.2, 0], 1.0, 1.0), 0.7);
  };
  let low = 9; for (let a = 0; a < 20; a++) for (let r = 0; r < 28; r++) { const q = a / 20 * 6.2832, rr = r * R * 0.04; for (let y = -1; y < 1.5; y += 0.02) if (raw(rr * Math.cos(q), y, rr * Math.sin(q)) < 0) { low = Math.min(low, y); break; } }
  const f = (x, y, z) => raw(x, y + low, z), top = H - low;
  const stalkPts = [[0, top - 2.6, 0, 0.2], [0.05, top - 1.0, 0, 0.14], [0.3, top + 0.7, 0.04, 0.12], [0.75, top + 1.9, 0.1, 0.15]];
  const st = rod(THREE, stalkPts, 12);
  return { K, f, top, st, stalkPts };
}

const coatAttr = (geo, shade, depth) => {
  const p = geo.attributes.position, n = p.count, c = new Float32Array(3 * n), s = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { c.set([p.getX(i), p.getY(i), p.getZ(i)], 3 * i); s.set([shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1, 0, depth ? depth(p.getX(i), p.getY(i), p.getZ(i)) : 0], 3 * i); }
  geo.setAttribute('aC', new THREE.BufferAttribute(c, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(s, 3));
  return geo;
};

function geometry(kind, cut) {
  const key = kind + cut;
  if (!GEO.has(key)) {
    const { K, f, top, st } = shapes(kind), R = K.R, normal = p => slope(f, p, 0.25), sNormal = p => slope(st, p, 0.05);
    const { skin, face } = solidMesh(f, [-R - 1, -0.8, -R - 1], [R + 1, top + 0.8, cut ? 0.4 : R + 1], 0.25, cut);
    const body = coatAttr(toGeo(THREE, skin, { normal }), (x, y, z) => 0.5 + 0.5 * openness(f, [x, y, z]), null);
    const flat = cut ? coatAttr(toGeo(THREE, face), null, (x, y) => -f(x, y, 0)) : null;
    const s = solidMesh(st, [-0.5, top - 3, -0.4], [1.4, top + 2.4, cut ? 0.2 : 0.4], 0.06, cut);
    const stalk = coatAttr(toGeo(THREE, s.skin, { normal: sNormal }), null, null), sface = cut ? coatAttr(toGeo(THREE, s.face), null, null) : null;
    GEO.set(key, { body, flat, stalk, sface, top, K });
  }
  const g = GEO.get(key);
  return { body: g.body.clone(), flat: g.flat && g.flat.clone(), stalk: g.stalk.clone(), sface: g.sface && g.sface.clone(), top: g.top, K: g.K };
}

// p = position. flag.x unused. Meridian streaks (fade at the poles), speckles (lenticels, faded when too small to see), wax, russet in the stalk cavity, dark dried flower remains.
const SKIN = `void coat(vec3 p, vec2 flag) {
  float rho = length(p.xz), v = p.y / uH; vec2 dir = p.xz / max(rho, 0.01);
  float pole = smoothstep(0.3, 1.4, rho);
  float s1 = n3(vec3(dir * 16.0, v * 1.3)), s2 = n3(vec3(dir * 50.0, v * 2.2 + 3.0)), streak = mix(0.5, 0.5 * s1 + 0.5 * s2, pole), side = n3(vec3(dir * 1.2, v * 0.7 + 5.0));
  gT = vec3(1.0 + uVary * (streak - 0.5) * 1.6) * (0.94 + 0.12 * n3(p * 2.0));
  float sa = n3(vec3(dir * 42.0, v * 1.1 + 1.0)), sb = n3(vec3(dir * 17.0, v * 1.8 + 7.0)), sc = n3(vec3(dir * 85.0, v * 2.6 + 3.0)), brk = n3(vec3(dir * 5.0, v * 5.0 + 9.0)), cov = n3(vec3(dir * 1.6, v * 1.1 + 4.0)), thr = 0.52 - 0.4 * (cov - 0.5);
  float stripe = smoothstep(thr, thr + 0.12, 0.45 * sa + 0.3 * sb + 0.25 * sc) * smoothstep(0.15, 0.4, brk) * pole;
  lay(uOver * (0.85 + 0.3 * s2), uOverAmt * (0.08 + 0.85 * stripe) * smoothstep(0.0, 0.2, v + 0.1));
  lay(uGround, uPatch * smoothstep(0.55, 0.85, 1.0 - side + 0.15 * (s1 - 0.5)) * 0.8);
  float cav = smoothstep(uH - 2.5, uH - 1.3, p.y) * (1.0 - smoothstep(1.2, 2.3, rho)), rn = n3(p * 9.0 + 2.0);
  lay(uGround, cav * 0.7); lay(vec3(0.46, 0.38, 0.17) * (0.7 + 0.5 * rn), cav * smoothstep(0.35, 0.75, rn + 0.3 * n3(p * 3.0)) * 0.8);
  float fw = fwidth(p.x) + fwidth(p.y) + fwidth(p.z), vis = smoothstep(0.7, 2.5, 0.05 / max(fw, 1e-4));
  vec3 g = p * 8.0, i = floor(g), f = fract(g) - 0.5 - 0.3 * (vec3(h31(i + 1.0), h31(i + 2.0), h31(i + 3.0)) - 0.5);
  float dotv = step(h31(i), uSpeck) * (1.0 - smoothstep(0.1, 0.2, length(f))) * (1.0 - cav * 0.8) * vis;
  lay(uSpeckCol, dotv * 0.75);
  float th =atan(p.z, p.x), basin = (1.0 - smoothstep(0.7, 1.45, rho)) * (1.0 - smoothstep(0.5, 1.4, p.y)), cr = n3(p * 22.0);
  float rib = 0.5 + 0.5 * cos(5.0 * th + 0.4 + 1.5 * (n3(vec3(dir * 3.0, 6.0)) - 0.5)), star = pow(rib, 6.0) * (1.0 - smoothstep(0.3, 1.05, rho)) * basin;
  lay(vec3(0.17, 0.105, 0.05) * (0.7 + 0.6 * n3(p * 12.0)), basin * 0.85); lay(vec3(0.045, 0.022, 0.009) * (0.7 + 0.8 * cr), star * 0.95);
  gWet = uWax * (0.6 + 0.8 * n3(p * 2.5)) * (1.0 - 0.6 * dotv) * (1.0 - cav * 0.7) * (1.0 - basin) - 0.8 * basin;      // the dried flower end is dull
  gBump = 0.004 * (n3(p * 6.0) - 0.5) - 0.006 * dotv + basin * (0.05 * rib * smoothstep(0.1, 0.6, rho) + 0.015 * (cr - 0.5));
}`;
const STALK = `void coat(vec3 p, vec2 flag) { float a = n3(vec3(p.x * 40.0, p.y * 3.0, p.z * 40.0)), b = n3(p * 12.0); gT = vec3(0.45, 0.36, 0.2) * (0.75 + 0.5 * a); lay(vec3(0.35, 0.4, 0.17), 0.45 * (1.0 - smoothstep(uTop - 1.0, uTop + 1.2, p.y)) * b); gBump = 0.008 * a; }`;
// The cut face: p.xy in the plane, flag.y = depth below the skin (cm). Core with its outline, two seed chambers and seeds, moist flesh, browning.
const FACE = `void coat(vec3 p, vec2 flag) {
  float n = n3(vec3(p.xy * 2.6, 1.0)), g1 = n3(vec3(p.xy * 26.0, 2.0)), g2 = n3(vec3(p.xy * 55.0, 3.0)), fib = n3(vec3(p.x * 22.0, p.y * 4.0, 4.0)), dep = flag.y;
  float ax = abs(p.x), u = (p.y - uCoreLo) / (uCoreHi - uCoreLo), uc = clamp(u, 0.0, 1.0);
  float hw = uCoreW * pow(max(sin(3.14159 * uc), 0.0), 0.6) * step(0.0, u) * step(u, 1.0) * (1.0 + 0.04 * sign(p.x));
  float inCore = 1.0 - smoothstep(hw - 0.05, hw + 0.02, ax), line = (1.0 - smoothstep(0.0, 0.08, abs(ax - hw))) * step(0.05, hw);
  vec3 col = vec3(0.98, 0.84, 0.55) * (0.93 + 0.08 * n + 0.07 * g1 + 0.06 * g2 + 0.05 * n3(vec3(p.xy * 90.0, 8.0)));
  col = mix(col, vec3(0.94, 0.85, 0.54) * (0.94 + 0.1 * fib), 0.6 * inCore);
  col = mix(col, uTint, (1.0 - smoothstep(0.0, 0.45, dep)) * uTintAmt * 0.6);
  float b = uBrown * 1.6 - (0.05 + 0.3 * n3(vec3(p.xy * 2.0, 9.0)) + 0.2 * n3(vec3(p.xy * 6.5, 5.0))) + 0.3 * (1.0 - smoothstep(0.0, 0.8, dep)) + 0.25 * inCore + 0.1 * (g1 - 0.5);
  float bm = smoothstep(0.0, 0.45, b);
  col = mix(col, mix(vec3(0.82, 0.62, 0.32), vec3(0.55, 0.33, 0.14), smoothstep(0.4, 1.3, b)) * (0.88 + 0.2 * g1), bm * 0.92);
  col = mix(col, vec3(0.66, 0.7, 0.38), line * 0.9 * (1.0 - 0.6 * bm));
  float vd = smoothstep(0.8, 1.0, 1.0 - abs(ax - hw * 0.78) * 9.0) * step(0.2, u) * step(u, 0.9) * step(0.05, hw) * smoothstep(0.5, 0.8, h31(floor(vec3(p.y * 7.0, ax * 7.0, 1.0))));
  col = mix(col, vec3(0.5, 0.42, 0.2), vd * 0.5);
  float sd = p.x < 0.0 ? -1.0 : 1.0, cy = uLocY + 0.1 * sd, B = uLocB * (1.0 + 0.12 * sd), A = uLocA * (1.0 - 0.1 * sd);
  float lu = (p.y - cy) / B, lx = ax - uLocX + (0.22 + 0.08 * sd) * (p.y - cy), ld = lx * lx / (A * A) + pow(abs(lu), 2.2);
  float loc = 1.0 - smoothstep(0.88, 1.0, ld), wall = (1.0 - smoothstep(1.0, 1.25, ld)) * smoothstep(0.7, 1.0, ld);
  col = mix(col, vec3(0.78, 0.66, 0.38) * (0.9 + 0.2 * fib), wall * 0.9);
  vec3 hole = vec3(0.66, 0.54, 0.3) * (0.55 + 0.45 * smoothstep(1.0, 0.1, ld)) * (0.85 + 0.25 * g1) * (1.0 - 0.3 * bm);
  col = mix(col, hole, loc);
  float su = clamp((p.y - cy + 0.84 * B) / (1.68 * B), 0.0, 1.0), sw = 0.8 * A * pow(max(sin(3.14159 * pow(su, 0.8)), 0.0), 0.8), q = abs(lx) / max(sw, 0.01), seed = (1.0 - smoothstep(0.9, 1.0, q)) * step(0.02, su) * step(su, 0.98);
  vec3 sc = vec3(0.11, 0.045, 0.016) * (0.8 + 0.6 * pow(1.0 - clamp(q, 0.0, 1.0), 2.0)) * (0.85 + 0.3 * g2);
  col = mix(col, sc, seed);
  float ds = (1.0 - smoothstep(0.0, 0.5, dep)) * (1.0 - smoothstep(0.45, 1.1, ax)) * (1.0 - smoothstep(0.9, 1.7, p.y)) * (0.6 + 0.4 * g1);      // the flower end dent: dry brown sepals
  col = mix(col, vec3(0.14, 0.075, 0.035) * (0.8 + 0.5 * g2), ds * 0.85);
  col = mix(col, uSkin, 1.0 - smoothstep(0.02, 0.06, dep));
  gT = vec3(0.0); gF = col; gTurn = 0.6;      // lit as if turned partly to the viewer: turned away from the lamp, the pale flesh took on the green of the surroundings
  gWet = 0.75 * (1.0 - loc) * (1.0 - 0.6 * bm) * (1.0 - 0.8 * ds) + 0.85 * seed;
  gBump = 0.004 * (g1 - 0.5) - 0.05 * smoothstep(1.0, 0.6, ld) + 0.06 * seed * sqrt(max(1.0 - q * q, 0.0));
}`;

export function build(params, ctx) {
  const made = [], keep = x => { made.push(x); return x; }, kind = params.kind ?? 'red', cut = !!params.cut, group = new THREE.Group();
  const g = geometry(kind, cut), K = g.K, c3 = a => ({ value: new THREE.Color(...a) });
  const lit = (color, rough, rim, key, paint, uniforms, opts) => { const m = keep(bumpy(ctx.mat.solid(color, { rough, rim, ...opts }), key, paint, uniforms)); m.side = THREE.FrontSide; return m; };
  const skinMat = lit(ctx.color(params.color ?? K.color), 0.42, 0.12, 'apple-skin', SKIN, { uH: { value: g.top }, uGround: c3(K.ground), uOver: c3(K.over), uSpeckCol: c3(K.speckCol), uOverAmt: { value: K.overAmt }, uPatch: { value: K.patch }, uVary: { value: K.vary }, uSpeck: { value: K.speck }, uWax: { value: K.wax } });
  const add = (geo, mat, name) => { const m = new THREE.Mesh(keep(geo), mat); m.name = name; group.add(m); return m; };
  const skin = add(g.body, skinMat, 'skin');
  add(g.stalk, lit(0xffffff, 0.8, 0.1, 'apple-stalk', STALK, { uTop: { value: g.top } }, {}), 'stalk');
  const brown = { value: 0 };
  const ring = c3(K.skin), natural = new THREE.Color(K.color).getHex();      // the thin ring on the cut face follows the skin colour; the kind's own colour gives its own ring
  const ringTo = h => { if (h === natural) ring.value.setRGB(...K.skin); else ring.value.set(h).multiplyScalar(0.9); };
  ringTo(new THREE.Color(ctx.color(params.color ?? K.color)).getHex());
  if (cut) {
    const H = g.top;
    add(g.flat, lit(0xffffff, 0.45, 0.04, 'apple-face', FACE, { uBrown: brown, uSkin: ring,uTint: c3(K.tint), uTintAmt: { value: K.tintAmt }, uCoreLo: { value: 0.2 * H }, uCoreHi: { value: H - 1.4 }, uCoreW: { value: 0.4 * K.R }, uLocX: { value: 0.19 * K.R }, uLocY: { value: 0.52 * H - 0.1 }, uLocA: { value: 0.09 * K.R }, uLocB: { value: 0.095 * H } }), 'flesh');
    add(g.sface, lit(0xd9c89a, 0.8, 0.05, 'apple-stalkface', 'void coat(vec3 p, vec2 flag) { gT = vec3(0.9 + 0.1 * n3(p * 30.0)); }', {}, {}), 'stalk face');
  }
  const bounds = new THREE.Box3().setFromObject(group); if (cut) bounds.max.z = -bounds.min.z;
  return {
    object: group, bounds, setColor(h) { ctx.mat.setColor(skin, h); ringTo(h); },
    setGlow(v) { ctx.mat.setGlow(group, 0.5 * v); },
    update(t, state) { brown.value = Math.min(1, Math.max(0, state?.params?.browning ?? params.browning ?? 0)); },
    dispose() { for (const x of made) x.dispose(); },
  };
}
