// Action folding: the value of every prop's animated properties, and the camera, at any time t (SPEC §7).
// Pure: the same shot and t always give the same answer, whatever was asked before. No three.js, no DOM.
// Exports: makeShotState(shot, catalog, prev, drawn) -> { propAt(id, t), positionOf(id, t), cameraAt(t), frameOf(ids, t0, t1), radiusOf(id, t),
//          baseFocus (what the shot's camera frames: { center, radius, depth }), has(id) }.
//          prev (optional): the state of the shot before; a continuing shot with camera "glide" moves from its camera.
//
// How folding works: each action with a "channel" (presence, position, scale (and its squash), color, glow, rotation, param:<name>)
// is a segment starting at its time t0. A channel's value at t comes from the last segment that has started, and that
// segment starts from the value the previous segment had at the new segment's t0. "Effects" (bob, shake, pulse) add on top.
// A finished segment keeps its end value (progress stops at 1), so a pause between two actions is a hold: no action needed.

import { cameraPoseAt, effectiveRadius, angleBasis, HEIGHT_TO_WIDTH, blendPose } from './camera.js';
import { resolvePlace } from './places.js';
import { parseColor } from './palette.js';
import { hashString } from './rng.js';
import { lerp3, ease, progress, squashAxes } from './tween.js';
import { bindingAt } from './dials.js';

// Value of one channel at t. segs: sorted list of { a, entry }. base: value before any action.
function channelAt(segs, base, t, ctx) {
  let prev = null, prevFrom = base;
  for (const seg of segs) {
    if (seg.a.t0 > t) break;
    const from = prev ? prev.entry.value(prev.a, seg.a.t0, prevFrom, ctx) : base;
    prev = seg; prevFrom = from;
  }
  return prev ? prev.entry.value(prev.a, t, prevFrom, ctx) : base;
}

// How far (as a share of the subject's size, per side) free beam/arrow end points may pull the frame outward.
const STAGE_REACH = 0.12;
const MIN_FRAME_RADIUS = 0.3;
// The dive transition: seconds of push-in at the end of the shot before, and of pull-back at the start of the dive shot.
export const DIVE_OUT = 0.4, DIVE_IN = 0.9;

// drawn (optional): (prop, its state or null) -> { half, top }: how far the prop's drawn bottom and top are from the
// centre of its box, as shares of size * scale (stage.js measures them). Without it a prop fills its unit box (0.5, 0.5).
const UNIT_BOX = { half: 0.5, top: 0.5 };
export function makeShotState(shot, catalog, prev = null, drawn = () => UNIT_BOX) {
  const actions = catalog.actions;
  // A continuing shot sees its whole scene: the props and actions of the earlier shots of the run (SPEC §13).
  const scene = shot.scene || { props: shot.props, actions: shot.actions };
  const dials = shot.dials || {};
  const props = new Map(scene.props.map(p => [p.id, p]));
  const channels = new Map();   // propId -> { channelName: [segments] }
  const effects = new Map();    // propId -> [segments]
  const focusSegs = [], cameraShakes = [];
  for (const p of scene.props) { channels.set(p.id, {}); effects.set(p.id, []); }
  // The camera's own actions (focus, camera shake) belong to this shot only.
  for (const a of shot.actions) {
    const entry = actions[a.do];
    if (entry.kind === 'camera') focusSegs.push(a);
    else if (entry.kind === 'effect' && !a.prop) cameraShakes.push({ a, entry });
  }
  for (const a of scene.actions) {
    const entry = actions[a.do];
    // Only actions on a prop fold here: camera actions, camera shakes and icon colour changes ("color" with "icon") do not.
    if (entry.kind === 'camera' || !a.prop) continue;
    if (entry.kind === 'effect') effects.get(a.prop).push({ a, entry });
    else if (entry.kind === 'channel') {
      const name = entry.channel === 'param' ? 'param:' + a.param : entry.channel;
      const ch = channels.get(a.prop);
      (ch[name] = ch[name] || []).push({ a, entry });
      // a scale action also sets the squash (0 when it gives none, so the prop is round again)
      if (entry.squashValue) (ch.squash = ch.squash || []).push({ a, entry: { value: entry.squashValue } });
    }
  }
  for (const ch of channels.values()) for (const segs of Object.values(ch)) segs.sort((x, y) => x.a.t0 - y.a.t0);

  // Starting values of a prop (before any action).
  function baseOf(p) {
    const params = {};
    for (const [name, spec] of Object.entries(catalog.props[p.type].meta.animatable || {})) params[name] = p.params[name] ?? spec.default;
    return {
      presence: { shown: !p.startsHidden, opacity: 1, scaleMul: 1, fly: null },
      position: p.at, scale: 1, rotation: [0, 0, 0],
      // meta.ownColor (optional): a prop's natural main colour for its params, so a change of colour starts from what is on screen.
      color: parseColor(p.params.color) ?? parseColor(catalog.props[p.type].meta.ownColor?.(p.params)) ?? 0xffffff, glow: p.glow || 0, params,
    };
  }
  const bases = new Map(scene.props.map(p => [p.id, baseOf(p)]));
  // A value that follows a dial (SPEC §12); actions cannot change bound values (show.js refuses them).
  const bound = (p, field, t) => (p.bind && p.bind[field] ? bindingAt(p.bind[field], dials, t) : null);
  const grounded = p => !!(shot.env && shot.env.ground) && !p.floats && !p.stageSpace;

  let depth = 0; // guards against two props orbiting each other forever
  function positionOf(id, t) {
    if (depth > 6) return bases.get(id).position;
    depth++;
    try { return propAt(id, t).position; } finally { depth--; }
  }

  // steady = true ignores the arrive/leave flight (drop, fly_in, fly_out); used for framing.
  function propAt(id, t, steady = false) {
    const p = props.get(id), base = bases.get(id), ch = channels.get(id);
    const ctx = { positionOf, base, seed: hashString(shot.id + ':' + id) % 1000, restOn: (target, t0) => restOn(p, target, t0, t0 + (ch.position?.find(s => s.a.t0 === t0 && s.a.onto === target)?.a.over ?? 0)), range: name => catalog.props[p.type].meta.animatable?.[name] };
    const at = (name, b) => (ch[name] ? channelAt(ch[name], b, t, ctx) : b);
    // A prop added by a continuing shot is not there before that shot starts.
    const presence = p.since !== undefined && t < p.since - 1e-6 ? { shown: false, opacity: 0, scaleMul: 1, fly: null } : at('presence', base.presence);
    let position = bound(p, 'at', t) || at('position', base.position);
    if (presence.fly && !steady) {
      const from = presence.fly.relative ? [position[0] + presence.fly.from[0], position[1] + presence.fly.from[1], position[2] + presence.fly.from[2]] : presence.fly.from;
      position = lerp3(from, position, presence.fly.k);
    }
    // A bound size: p.size is the largest it gets, so the scale is the dial's size over that.
    const { scale: scaleBase, squash } = shapeAt(id, t);
    let scale = scaleBase * (steady ? 1 : presence.scaleMul);
    const ky = squashAxes(squash)[1];
    const offset = [0, 0, 0];
    for (const { a, entry } of effects.get(id)) {
      if (a.t0 > t || steady) continue;
      const e = entry.effect(a, t, ctx);
      offset[0] += e.offset[0]; offset[1] += e.offset[1]; offset[2] += e.offset[2]; scale *= e.scale;
    }
    // On a ground, `at` is where the prop's base rests, so its centre is half its height higher (SPEC §5).
    const lift = grounded(p) ? 0.5 * p.size * scale * ky : 0;
    position = [position[0] + offset[0], position[1] + offset[1] + lift, position[2] + offset[2]];
    const params = {};
    for (const name of Object.keys(base.params)) params[name] = bound(p, name, t) ?? at('param:' + name, base.params[name]);
    const rot = at('rotation', base.rotation);
    return {
      visible: presence.shown && presence.opacity > 0.001,
      opacity: presence.opacity, position, scale, squash,
      rotation: [p.rotate[0] + rot[0], p.rotate[1] + rot[1], p.rotate[2] + rot[2]],
      color: bound(p, 'color', t) ?? at('color', base.color), glow: bound(p, 'glow', t) ?? at('glow', base.glow), params,
      points: pointsOf(p, t),
      // Where the ground is, in the prop's own units from its centre (null without a ground); lets rain/hail fall to it.
      floor: shot.env && shot.env.ground && !p.stageSpace ? -position[1] / Math.max(p.size * scale * ky, 1e-4) : null,
    };
  }

  // A prop's size multiplier (scale channel, or its size dial) and squash at t, without effects or arrive/leave.
  function shapeAt(id, t) {
    const p = props.get(id), ch = channels.get(id), ctx = { positionOf, base: bases.get(id), seed: 0 };
    const scale = p.bind && p.bind.size ? bindingAt(p.bind.size, dials, t) / p.size : ch.scale ? channelAt(ch.scale, 1, t, ctx) : 1;
    return { scale, squash: ch.squash ? channelAt(ch.squash, 0, t, ctx) : 0 };
  }

  // move "onto": mover's bottom on the target's drawn top (measured box, size/scale/squash/params at t0; later changes not followed), at its x, z.
  const restCache = new Map();
  // The target is measured at t; a mover without a ground under it is measured at te, the move's end (it lands at that size).
  function restOn(mover, id, t, te = t) {
    const key = mover.id + '>' + id + '@' + t + '/' + te;
    if (restCache.has(key)) return restCache.get(key);
    if (depth > 6) return bases.get(id).position;
    depth++;
    try {
      const q = props.get(id), st = propAt(id, t, true), box = drawn(q, st);
      const k = q.size * st.scale * squashAxes(st.squash)[1];
      // the drawn box's centre (stage.js placeProp lowers a grounded prop that is flatter than its unit box)
      const centre = st.position[1] - (grounded(q) ? (0.5 - box.half) * k : 0);
      let y = centre + box.top * k;
      if (!grounded(mover)) { const m = shapeAt(mover.id, te); y += drawn(mover, null).half * mover.size * m.scale * squashAxes(m.squash)[1]; }
      const out = [st.position[0], y, st.position[2]];
      restCache.set(key, out);
      return out;
    } finally { depth--; }
  }

  // Params of type "point" (slot, [x,y,z] or prop id) resolved to stage coordinates at t, with the radius of a named prop.
  function pointsOf(p, t) {
    const out = {};
    for (const [name, spec] of Object.entries(catalog.props[p.type].meta.params)) {
      if (spec.type !== 'point' || p.params[name] === null || p.params[name] === undefined) continue;
      const v = p.params[name];
      if (typeof v === 'string' && props.has(v)) out[name] = { at: positionOf(v, t), radius: radiusOf(v, t) };
      else out[name] = { at: resolvePlace(v), radius: 0 };
    }
    return out;
  }

  // Rough radius of a prop at t (its unit box is about a sphere of radius 0.5).
  function radiusOf(id, t) {
    const p = props.get(id);
    if (p.stageSpace) return 0.15;
    depth++;
    try { return 0.5 * p.size * (depth > 6 ? 1 : widest(propAt(id, t))); } finally { depth--; }
  }
  // scale along a squashed prop's longest axis
  const widest = st => st.scale * Math.max(...squashAxes(st.squash));

  // Points (with radius) a prop covers at t, for framing.
  function extentOf(id, t) {
    const p = props.get(id);
    // A bolt between two points (lightning from/to) covers its ends, not its own `at`.
    const bolt = catalog.props[p.type].meta.spansPoints ? Object.values(pointsOf(p, t)) : [];
    if (bolt.length === 2) return bolt.map(q => ({ at: q.at, r: q.radius }));
    if (!p.stageSpace) { const st = propAt(id, t, true); return [{ at: st.position, r: 0.5 * p.size * widest(st) }]; }
    const ends = Object.values(pointsOf(p, t));
    const pts = ends.map(q => ({ at: q.at, r: 0, free: true }));
    // meta.reachParam names a param that adds height above (or, if negative, below) the points (wire "lift"); unlike free ends, these count fully.
    const reach = catalog.props[p.type].meta.reachParam, up = reach ? p.params[reach] : 0;
    // never below the floor, where a wire cannot go (but with an end below y 0 there is no ground, so no clamp)
    const grounded = ends.every(q => q.at[1] >= 0);
    if (up) for (const q of ends) pts.push({ at: [q.at[0], grounded ? Math.max(q.at[1] + up, 0) : q.at[1] + up, q.at[2]], r: 0 });
    return pts.length ? pts : [{ at: p.at, r: 0.3 }];
  }

  // The sphere that holds the given props over [t0, t1] (sampled), as { center, radius }. Uses steady positions
// and sizes (no pop overshoot, pulse, shake or arrive/leave flight), so short effects never shift the framing.
  const frameCache = new Map();
  const basis = angleBasis(shot.camera.angle);
  const dot = (p, v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
  function frameOf(ids, t0, t1, clampRays = false) {
    const key = ids.join(',') + (clampRays ? '!' : '') + '@' + t0.toFixed(3) + '-' + t1.toFixed(3);
    if (frameCache.has(key)) return frameCache.get(key);
    const times = [];
    for (let i = 0; i <= 16; i++) times.push(t0 + ((t1 - t0) * i) / 16);
    for (const a of scene.actions) if (a.t0 >= t0 && a.t0 <= t1) times.push(a.t0, Math.min(t1, a.t0 + a.over));
    // Extents along the camera's screen axes (right, up) and its depth axis (dir), for the shot's camera angle.
    // Solid props set the frame first. Free-standing beams and arrows (when the shot has no `focus` list) only count up to STAGE_REACH of the subject's
    // size beyond it (min one unit), so a long ray never shrinks the real subject to a speck; its far end may leave the frame.
    const axes = [basis.right, basis.up, basis.dir];
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const stagePts = [];
    for (const t of times) for (const id of ids) for (const { at, r, free } of extentOf(id, t)) {
      if (free) { stagePts.push(at); continue; }
      for (let k = 0; k < 3; k++) { const c = dot(at, axes[k]); lo[k] = Math.min(lo[k], c - r); hi[k] = Math.max(hi[k], c + r); }
    }
    if (Number.isFinite(lo[0])) {
      const mlo = lo.slice(), mhi = hi.slice();
      for (const at of stagePts) for (let k = 0; k < 3; k++) {
        if (!clampRays) { const c = dot(at, axes[k]); lo[k] = Math.min(lo[k], c); hi[k] = Math.max(hi[k], c); continue; }
        const reach = STAGE_REACH * Math.max(1, mhi[k] - mlo[k]);
        const c = Math.min(mhi[k] + reach, Math.max(mlo[k] - reach, dot(at, axes[k])));
        lo[k] = Math.min(lo[k], c); hi[k] = Math.max(hi[k], c);
      }
    } else for (const at of stagePts) for (let k = 0; k < 3; k++) { const c = dot(at, axes[k]); lo[k] = Math.min(lo[k], c); hi[k] = Math.max(hi[k], c); }
    if (!Number.isFinite(lo[0])) return { center: [0, 0, 0], radius: 1, depth: 0 };
    const mid = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2);
    const center = [0, 1, 2].map(i => axes[0][i] * mid[0] + axes[1][i] * mid[1] + axes[2][i] * mid[2]);
    // radius: half the width on screen, or the half-height in width terms, whichever needs more room.
    const halfW = (hi[0] - lo[0]) / 2, halfH = (hi[1] - lo[1]) / 2;
    const radius = Math.max(MIN_FRAME_RADIUS, halfW, halfH * HEIGHT_TO_WIDTH);
    // Depth: only the half-depth beyond what a sphere of the same width would have (a ball needs no extra step back).
    const out = { center, radius, depth: Math.max(0, (hi[2] - lo[2]) / 2 - Math.max(halfW, halfH)) };
    frameCache.set(key, out);
    return out;
  }

  // Default framing: all props; in a continuing shot, the scene's props that are visible at some moment of this shot.
  const allIds = shot.continue ? visibleIds() : scene.props.map(p => p.id);
  function visibleIds() {
    const ids = scene.props.filter(p => { for (let i = 0; i <= 16; i++) if (propAt(p.id, shot.start + ((shot.end - shot.start) * i) / 16).visible) return true; return false; }).map(p => p.id);
    return ids.length ? ids : scene.props.map(p => p.id);
  }
  // Without a `focus` list, free beams and arrows are clamped (see frameOf); listing them in `focus` frames them in full.
  const baseFocus = frameOf(shot.camera.focus || allIds, shot.start, shot.end, !shot.camera.focus);
  const camSeed = hashString(shot.id) % 1000;

  // Camera at t: framing (with focus actions tweened in), the move, and any camera shakes.
  // Framing is folded into the radius (effectiveRadius) so a focus action can tween both centre and tightness.
  // glide (SPEC §13): a continuing shot starts from the previous shot's last camera pose and blends into its own.
  const glide = prev && shot.continue && shot.camera.glide > 0 ? shot.camera.glide : 0;
  let glideFrom = null;
  function cameraAt(t) {
    let focus = { center: baseFocus.center, radius: effectiveRadius(baseFocus.radius, shot.camera.framing, shot.camera.fill), depth: baseFocus.depth };
    for (const a of focusSegs) {
      if (a.t0 > t) break;
      const target = frameOf(a.props, a.t0, shot.end);
      const k = ease('in_out', progress(t, a.t0, a.over));
      // A shot with `fill` keeps filling by that number after a focus change (fill overrides the action's framing).
      const rTo = effectiveRadius(target.radius, a.framing, shot.camera.fill);
      focus = { center: lerp3(focus.center, target.center, k), radius: focus.radius + (rTo - focus.radius) * k, depth: focus.depth + (target.depth - focus.depth) * k };
    }
    const shake = [0, 0, 0];
    for (const { a, entry } of cameraShakes) {
      if (a.t0 > t) continue;
      const e = entry.effect(a, t, { seed: camSeed });
      for (let k = 0; k < 3; k++) shake[k] += e.offset[k] * 1.5;
    }
    let pose = cameraPoseAt({ ...shot.camera, framing: 'medium' }, focus, shot, t, shake);
    // dive (SPEC §13): the camera pushes into the subject over the last DIVE_OUT s of the shot before a dive shot,
    // and a dive shot starts close and pulls back over its first DIVE_IN s. A distance multiplier toward the target.
    let k = 1;
    if (shot.diveOut && t > shot.end - DIVE_OUT) k *= 1 - 0.85 * ease('in', progress(t, shot.end - DIVE_OUT, DIVE_OUT));
    if (shot.transition === 'dive' && t < shot.start + DIVE_IN) k *= 0.3 + 0.7 * ease('out', progress(t, shot.start, DIVE_IN));
    if (k !== 1) {
      for (let i = 0; i < 3; i++) pose.position[i] = pose.target[i] + (pose.position[i] - pose.target[i]) * k;
      pose.distance *= k;
    }
    if (glide && t < shot.start + glide) {
      glideFrom = glideFrom || prev.cameraAt(shot.start - 1e-3);
      // Glide toward the camera as it will be shown (lifted above the ground), or the glide would aim below the
      // floor and then stop short there, rushing the turn.
      pose = blendPose(glideFrom, aboveGround(pose), ease('in_out', progress(t, shot.start, glide)));
    }
    return aboveGround(pose);
  }
  // On a ground, never go below it: lift the camera to just above the surface (it keeps looking at the subject).
  function aboveGround(pose) {
    const floor = 0.3 + 0.03 * pose.distance;
    if (shot.env && shot.env.ground && pose.position[1] < floor) pose.position[1] = floor;
    return pose;
  }

  // has(id): is this prop in the scene as this shot sees it? (A later continuing shot may add props this one does not know.)
  const has = id => props.has(id);
  return { propAt, positionOf, radiusOf, cameraAt, frameOf, baseFocus, has };
}
