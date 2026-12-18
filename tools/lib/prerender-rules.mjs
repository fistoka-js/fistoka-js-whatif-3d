// Pre-render checks for picture-critic failures that the story rules do not see. Run by tools/validate.mjs with --story-rules.
// story.leftover, story.ground-layer, story.inside-ground (a standing prop on a ground prop's area), story.background-leftover (a prop left over when the background changes at a cut),
// story.container-floating, story.sun-low, story.text-repeats-caption and story.below-floor (a prop's lowest point under y 0 on a floor).
// All are ERRORS so the writer's repair loop (which sends errors, not plain warnings) fixes them.
import * as THREE from 'three';
import { makeShotState } from '../../kit/engine/state.js';
import { squashAxes } from '../../kit/engine/tween.js';
import { buildProp } from '../../kit/engine/stage.js';
import { FOV } from '../../kit/engine/camera.js';
import { parseColor, wavelengthColor } from '../../kit/engine/palette.js';
import { hashString } from '../../kit/engine/rng.js';

const DEG = Math.PI / 180;

const CUT_OFFSET = 0.15;   // the critic's "transition" frame is at shot.start + 0.15 s (SHOT_OFFSET in pipeline/critic.py)
// env type -> prop types that already come with that ground (23 of 23 critic-judged sentence frames with these pairs failed; see docs/QA.md)
const GROUND_PAIRS = { street: ['road', 'ice_glaze'], ocean: ['ocean_surface', 'river', 'sea_cutaway'] };
// Ground props: the catalogue notes call them a slab of land or sea, a flat sheet, or "the ground of the shot" (kit/catalog.json).
// Not terrain ("A base for other props", so standing on it is meant) and not puddle (a small patch, not a background).
const GROUND = ['river', 'river_mouth', 'ocean_surface', 'sea_cutaway', 'road', 'ice_glaze'];
const WATER = ['river', 'river_mouth', 'ocean_surface', 'sea_cutaway'];
// Standing (non-floating) prop types that belong on a ground prop; floating props (rain, clouds, particles, arrows) and other ground props always may.
const RIDERS = { water: ['ship', 'iceberg'], road: ['car', 'person', 'crowd', 'puddle', 'salt_crystal', 'ice_cube'] };
const ridesOn = (type, ground) => (WATER.includes(ground) ? RIDERS.water : RIDERS.road).includes(type);
const CONTAINERS = ['beaker', 'test_tube', 'glass_of_water', 'cooking_pot', 'kettle'];
const SUPPORTS = ['table', 'terrain', 'stove', 'flame_burner', 'refrigerator', ...GROUND];
const norm = s => String(s).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
// Brightest channel (0-255, as displayed) of a studio floor's middle for a backdrop colour: shade(lerp(colour, #203040, 0.35), 0.42) with the same THREE.Color maths (linear light) as roomColors in kit/envs/studio.js.
const studioFloor = (text, accent) => { const c = parseColor(text === 'accent' ? accent : text); if (c === null) return 255; const m = new THREE.Color(new THREE.Color(c).lerp(new THREE.Color(0x203040), 0.35).getHex()).multiplyScalar(0.42).getHex(); return Math.max(m >> 16 & 255, m >> 8 & 255, m & 255); };
// shortcut: from critic frames only: "black void" complaints at studio floors 36 to 49 (#132036 36, #1a2f45 42, #182e4a 45, #5a3a1c 49; front angle); #4a6a8f (81) had no complaint; the line sits between. Re-measure if a lighter studio is flagged.
const DARK_FLOOR = 55;
// The sun's centre must be this far above the top of a glass or pot in the shot (1 unit is about half the frame width at medium framing).
// notes-ocean2 "boil": sun centre 0.3 above a beaker's rim and the critic saw it "level with the top of the beaker".
const SUN_ABOVE = 1;
// Floor check (story.below-floor): how far under y 0 a prop may go before it is flagged.
const FLOOR_TOL = 0.05;
// Not checked: effect props whose box is a falling or spraying volume meant to reach the floor (rain falls "all the way" on a ground, hail, sparks, haze, bolts, wires, beams, arrows, wind).
// Water grounds are left out: a prop may sink into the sea or a river on purpose (zz-ch2-ice "hook" moves to y -0.4 at "sink in").
const onWater = env => env.type === 'ocean' || (env.type === 'sky' && env.params.ground === 'ocean') || (env.type === 'riverside' && env.params.spot === 'river');
// Also left out: a ring (zz-ex-rings sinks a size-5 "arch" ring to y -0.6 on purpose), ship/iceberg (they ride half-sunk in water) and sky bodies (a moon or sun may rise behind the horizon; moon-gone and the test shows put planets at y 0).
const NO_BODY = ['ring', 'ship', 'iceberg', 'planet', 'sun', 'comet', 'black_hole', 'galaxy', 'satellite','haze', 'hail', 'round_hail', 'sparks', 'lightning', 'rain', 'wind', 'beam', 'wire', 'arrow', 'bomb_blast', 'light_wave'];
// One built prop (the stage's own build, at scale 1) per shot, prop id, type and params, posed again at every sample.
const builds = new Map();
function builtOf(p, shot, catalog, accent) {
  const id = p.declaredIn || shot.id, key = id + '/' + p.id + p.type + JSON.stringify(p.params || {});   // the seed (shot id + prop id) changes the measured shape of cells, neurons, bacteria
  if (!builds.has(key)) builds.set(key, buildProp(p, { id }, catalog, accent, 1));
  return builds.get(key);
}
// The lowest y that a posed prop really draws: its meshes' vertices after the wrapper's rotation, scale and position (not the loose box of the
// rotated mesh boxes that measure() gives, which is wrong for a tumbling rock). Skips what measure() skips (glows, halos) and parts hidden on themselves.
// shortcut: an instanced mesh counts its geometry box at every instance, not every vertex; fine for the few floating props that use one.
const tmpBox = new THREE.Box3(), tmpM = new THREE.Matrix4();
function lowestY(root) {
  root.updateMatrixWorld(true);
  let low = Infinity;
  (function walk(o) {
    if (o.userData.noBounds || o.visible === false) return;
    const g = o.geometry;
    if (g && o.isInstancedMesh) {
      if (!g.boundingBox) g.computeBoundingBox();
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, tmpM); tmpBox.copy(g.boundingBox).applyMatrix4(tmpM.premultiply(o.matrixWorld)); low = Math.min(low, tmpBox.min.y); }
    } else if (g && g.attributes.position) {
      const a = g.attributes.position, e = o.matrixWorld.elements;
      for (let i = 0; i < a.count; i++) low = Math.min(low, e[1] * a.getX(i) + e[5] * a.getY(i) + e[9] * a.getZ(i) + e[13]);
    }
    for (const c of o.children) walk(c);
  })(root);
  return low;
}
// A bob, shake or pulse at time t: how far it lifts the prop (dy) and how much it swells (grow). A shake is its envelope's true peak (strength x 0.12 down at mid-shake),
// not the 18 Hz noise sampled every 0.1 s, which misses its peaks; a bob and a pulse are smooth, and a bob's troughs are sampled exactly (see effectTimes).
function effectAt(a, t, seed, catalog) {
  if (a.do === 'shake') { const s = t - a.t0; return { dy: s > a.for ? 0 : -Math.sin(Math.PI * Math.min(1, s / a.for)) * a.strength * 0.12, grow: 1 }; }
  const e = catalog.actions[a.do].effect(a, t, { seed });
  return { dy: e.offset[1], grow: e.scale };
}
// The moments where an effect is at its worst: the middle of a shake, every trough of a bob (sin = -1 at three quarters of its period).
function effectTimes(a, end) {
  if (a.do === 'shake') return [a.t0 + a.for / 2];
  const out = [];
  if (a.do === 'bob') for (let t = a.t0 + 0.75 * a.period; t < end; t += a.period) out.push(t);
  return out;
}
// Particles: the dots are a fixed seeded set (seed from the shot and prop id, as the stage builds them) that fills only part of the
// measured box (-0.5 - dot to 0.5 + dot, kit/props/particles.js), so the normaliser shrinks them by 1 / (1 + 2 dot).
// Returns every dot centre [x, y, z] at spread 1 and speed 0, as a fraction of the box (one build per prop).
const dotSets = new Map();
function dotsOf(p, shot, catalog, accent) {
  const id = p.declaredIn || shot.id, key = id + '/' + p.id + JSON.stringify(p.params);
  if (!dotSets.has(key)) {
    const o = buildProp(p, { id }, catalog, accent, 1).inst.object;   // built posed at spread 1, speed 0 (particles.js update(0, ...))
    const a = o.isInstancedMesh ? o.instanceMatrix.array : o.geometry.attributes.position.array, step = o.isInstancedMesh ? 16 : 3, at = o.isInstancedMesh ? 12 : 0;
    const dots = [];
    for (let i = at; i < a.length; i += step) dots.push([a[i], a[i + 1], a[i + 2]]);
    dotSets.set(key, dots);
  }
  return dotSets.get(key);
}
// How far a particles cloud reaches below its centre, in sizes: the lowest dot times spread, the wobble (0.04 min(1, 3 speed)) and half a ball, all shrunk by the normaliser.
// rot is the prop's "rotate" plus any "spin" (degrees, applied as the stage's wrapper does): a turned cloud's lowest dot is the lowest of the turned dots (a ring stood on edge).
// A stream's dots flow along x over the whole -0.5 to 0.5 x spread, so a turn that tips x down counts that whole range. Each axis wobbles by up to 0.04 on its own.
// Glowing dots (look "dots") are added by spriteHalf instead: their sprite does not grow with the prop's size.
const tmpE = new THREE.Euler(), tmpR = new THREE.Matrix4();
function particleHalf(p, shot, catalog, accent, params, rot) {
  const dot = p.params.dot, spread = params.spread ?? 1, ball = p.params.look === 'dots' ? 0 : dot / 2;
  const r = tmpR.makeRotationFromEuler(tmpE.set(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG)).elements;   // world y = r[1] x + r[5] y + r[9] z
  const wobble = 0.04 * Math.min(1, (params.speed ?? 0.3) * 3) * (Math.abs(r[1]) + Math.abs(r[5]) + Math.abs(r[9]));
  const stream = p.params.shape === 'stream';
  let low = 0;
  for (const [x, y, z] of dotsOf(p, shot, catalog, accent)) {
    const dx = stream ? -Math.abs(r[1]) * 0.5 * Math.max(spread, 0.001) : r[1] * x * spread;
    low = Math.min(low, dx + (r[5] * y + r[9] * z) * spread);
  }
  return (-low + wobble + ball) / (1 + 2 * dot);
}
// A glowing dot is a PointsMaterial sprite of size 2.2 dot (particles.js) with size attenuation, so it is 2.2 dot tan(FOV / 2) world units across
// (about 0.8 dot: 0.048 at dot 0.06, 0.24 at dot 0.3) whatever the prop's size or scale. Its half reaches that far under the lowest dot centre.
// Only the visible part counts: the glow texture's alpha is (1 - r)^2.2 (materials.js), so the outer rim is nearly clear; take the radius where it is half (1 - 0.5^(1/2.2), about 0.27 of the sprite half).
const GLOW_VISIBLE = 1 - Math.pow(0.5, 1 / 2.2);
const spriteHalf = p => (p.type === 'particles' && p.params.look === 'dots' ? GLOW_VISIBLE * 1.1 * p.params.dot * Math.tan((FOV / 2) * Math.PI / 180) : 0);
// A text holding a digit is the storyboard's mandated number-with-unit text ("2000 °C"): it repeats the spoken figure on purpose. A phrase of number words ("hundreds of millions of years") is not exempt.
const NUMBER = /\d/;
// Is the point (x, z) on the ground prop's area? river_mouth runs on past the frame on every side, so all of the floor is its area.
function onGround(g, gs, pos) {
  if (g.type === 'river_mouth') return true;
  const half = 0.5 * g.size * gs.scale;
  let hx = half, hz = g.type === 'road' ? 0.55 * half : half; // a road is only 0.55 x size across (its catalogue notes)
  if (Math.abs(Math.round(gs.rotation[1] / 90)) % 2 === 1) [hx, hz] = [hz, hx];
  return Math.abs(pos[0] - gs.position[0]) <= hx && Math.abs(pos[2] - gs.position[2]) <= hz;
}

export function prerenderRules(show, catalog) {
  const errors = [];
  const states = show.shots.map(s => makeShotState(s, catalog));
  const told = new Set();
  const floor = new Map();   // story.below-floor: scene first shot / prop id -> { p, reach, shots, dips }
  show.shots.forEach((shot, i) => {
    const st = states[i];
    if (shot.continue === true) {
      for (const p of shot.props) {
        if (p.declaredIn === shot.id) continue;
        // The prop's latest appear/disappear in the scene so far (this shot or an earlier one) that has started by the critic's frame; it counts only if that one is a "disappear" (a later "appear" is a fade-in, not a leftover).
        const last = (shot.scene ? shot.scene.actions : shot.actions).filter(a => (a.do === 'disappear' || a.do === 'appear') && a.prop === p.id && a.t0 <= shot.start + CUT_OFFSET).sort((a, b) => a.t0 - b.t0).pop();
        const leaving = last && last.do === 'disappear' ? last : null;
        const now = st.propAt(p.id, shot.start + CUT_OFFSET);
        if (!leaving || !now.visible) continue;
        errors.push({
          path: 'story.leftover', time: shot.start,
          message: `prop "${p.id}" (${p.type}) from the shot before is still leaving at the cut into shot "${shot.id}" (${shot.start.toFixed(2)} s): its "disappear" starts at ${leaving.t0.toFixed(2)} s and lasts ${leaving.over.toFixed(2)} s, and the frame ${CUT_OFFSET} s after the cut still shows it (opacity ${now.opacity.toFixed(2)}, scale ${now.scale.toFixed(2)}).`,
          hint: `The "disappear" must be finished before the cut at ${shot.start.toFixed(2)} s: put it in the shot before with an "at" and a short "over" so that its start plus "over" is under ${shot.start.toFixed(2)} s (now ${leaving.t0.toFixed(2)} + ${leaving.over.toFixed(2)} = ${(leaving.t0 + leaving.over).toFixed(2)}), or start it earlier.`,
        });
      }
    }
    const first = shot.scene ? shot.scene.first : shot.index;
    // A standing prop on a ground prop's area, while both are on screen for at least 3 of 9 sample times (a third of the shot), so a prop crossing it is not flagged.
    const times = Array.from({ length: 9 }, (_, k) => shot.start + ((shot.end - shot.start) * k) / 8);
    for (const g of shot.props) {
      if (!GROUND.includes(g.type)) continue;
      for (const p of shot.props) {
        if (GROUND.includes(p.type) || p.floats || p.stageSpace || ridesOn(p.type, g.type) || told.has(`in/${first}/${p.id}/${g.id}`)) continue;
        const hits = times.filter(t => { const gs = st.propAt(g.id, t), ps = st.propAt(p.id, t); return gs.visible && ps.visible && onGround(g, gs, ps.position); }).length;
        if (hits < 3) continue;
        told.add(`in/${first}/${p.id}/${g.id}`);
        errors.push({
          path: 'story.inside-ground', time: shot.start,
          message: `prop "${p.id}" (${p.type}) stands on top of the ${g.type} "${g.id}" in shot "${shot.id}" (inside its area), where it does not belong, so it looks dropped in the middle of the ${g.type}.`,
          hint: g.type === 'river_mouth'
            ? `A river_mouth is the whole floor of the shot: show "${p.id}" in a shot without it, or lift it clear above the water and land (only a boat or a cloud belongs there).`
            : `Move "${p.id}" off the ${g.type} (put its "at" outside the ${g.type}'s size box, or beside it), or show it in a shot without the ${g.type}.`,
        });
      }
    }
    // In a continuing shot a ground prop (the background of the picture) comes or goes at the cut; an older prop still on screen
    // across the cut that this shot does nothing with is left over from the old background. (A new scene builds a fresh stage, so nothing carries over there.)
    if (shot.continue === true) {
      // "before" is half a second before the cut (not inside the shot before's own first moments), so a background that fades out just before the cut counts too.
      const before = Math.max(show.shots[i - 1].start, shot.start - 0.5), after = shot.start + CUT_OFFSET;
      const changed = shot.props.filter(g => GROUND.includes(g.type) && st.propAt(g.id, before).visible !== st.propAt(g.id, after).visible);
      for (const p of changed.length ? shot.props : []) {
        if (changed.includes(p) || p.declaredIn === shot.id || shot.actions.some(a => a.prop === p.id)) continue;
        if (!st.propAt(p.id, before).visible || !st.propAt(p.id, after).visible) continue;
        const what = changed.map(g => `the ${g.type} "${g.id}" ${st.propAt(g.id, after).visible ? 'comes in' : 'goes'}`).join(' and ');
        errors.push({
          path: 'story.background-leftover', time: shot.start,
          message: `prop "${p.id}" (${p.type}) is still on screen at the cut into shot "${shot.id}" (${shot.start.toFixed(2)} s), where the background changes (${what}), and shot "${shot.id}" does nothing with it, so it reads as left over from the old picture.`,
          hint: `Make "${p.id}" "disappear" in the shot before, finished before ${shot.start.toFixed(2)} s; or, if it belongs in the new picture, give it an action in shot "${shot.id}"; or start a new scene here (remove "continue" and give "env").`,
        });
      }
    }
    // On a floor, no visible prop's lowest point may dip below y 0 (notes-salt-orig "block": a lattice at y -0.1 and ions at -0.05 cut into the floor).
    // Checked every 0.1 s (at least 16 times) from the cut frame to the end and at the end of every action: a move during a spread ramp or a
    // scale change can dip lowest between action ends (notes-salt-orig "na" at 24.83 s). A floating prop other than particles is posed and measured vertex by vertex
    // (its "rotate", "spin" and tumbling included); a particles cloud's turned dots are measured one by one (particleHalf). A standing prop's base is its "at" y while it is
    // upright (turned only about y); turned about x or z (zz-ch2-asteroid "dino" spins to 96° and lies cut by the floor) it is posed and measured vertex by vertex too.
    // Results are kept per scene and prop (floor) and reported once after all shots, so the hint covers the prop's widest reach in every shot of its scene.
    if (shot.env && shot.env.ground && !onWater(shot.env)) {
      const t0 = shot.start + CUT_OFFSET, t1 = shot.end - 0.1, n = Math.max(16, Math.ceil((t1 - t0) / 0.1));
      const when = [...Array.from({ length: n + 1 }, (_, i) => t0 + ((t1 - t0) * i) / n), ...shot.actions.map(a => a.t0 + (a.over || 0)).filter(t => t > shot.start && t < shot.end)];
      for (const p of shot.props) {
        if (GROUND.includes(p.type) || NO_BODY.includes(p.type) || p.stageSpace) continue;
        // The prop's bob, shake and pulse (state.js skips them when steady): added here with the same effect functions and seed.
        const fx = (shot.scene || shot).actions.filter(a => a.prop === p.id && catalog.actions[a.do].kind === 'effect'), seed = hashString(shot.id + ':' + p.id) % 1000;
        // A standing prop's bob or shake is not checked: the ground hides a base that dips for a moment, and lifting the base for the whole shot would leave the prop hovering.
        const live = p.floats ? fx : fx.filter(a => a.do === 'pulse');
        // A "spin" about x or z is also sampled every 15° of its turn (at most 400 times), or a fast one would be seen upright at every 0.1 s sample.
        const spins = (shot.scene || shot).actions.filter(a => a.prop === p.id && a.do === 'spin' && a.axis !== 'y' && a.speed)
          .flatMap(a => Array.from({ length: 400 }, (_, j) => a.t0 + j / (24 * Math.abs(a.speed))).filter(t => t > shot.start && t < shot.end - 0.1));
        let worst = null, reach = 0;
        for (const t of [...when, ...spins, ...live.flatMap(a => effectTimes(a, shot.end - 0.1)).filter(t => t > shot.start && t < shot.end)]) {
          const s = st.propAt(p.id, t, true);
          if (!s.visible) continue;
          let dy = 0, grow = 1;
          for (const a of live) if (a.t0 <= t) { const e = effectAt(a, t, seed, catalog); dy += e.dy; grow *= e.grow; }
          const k = p.size * s.scale * squashAxes(s.squash)[1], kk = k * grow;
          // at: the "at" y now (a floating prop's position is its centre; a standing prop's is its base plus half its box, state.js lift). low: the lowest y drawn now.
          const at = p.floats ? s.position[1] : s.position[1] - 0.5 * k, turned = !p.floats && (s.rotation[0] % 360 !== 0 || s.rotation[2] % 360 !== 0);
          let low;
          if (p.type === 'particles' && p.floats) {
            low = at + dy - (particleHalf(p, shot, catalog, show.accent, s.params, s.rotation) * kk + spriteHalf(p));
          } else if (p.floats || turned) {
            // Pose the real mesh as the stage does (placeProp, then inst.update with the scene's time) and take its lowest vertex.
            // A standing prop's box is lowered when the prop is flatter than it (placeProp's drop); a pulse swells it up from its base.
            const pr = builtOf(p, shot, catalog, show.accent), [sx, sy] = squashAxes(s.squash), w = pr.wrapper, kb = p.size * s.scale * grow;
            w.position.set(s.position[0], p.floats ? s.position[1] + dy : at + pr.halfHeight * kb * sy, s.position[2]);
            w.scale.set(Math.max(kb * sx, 1e-4), Math.max(kb * sy, 1e-4), Math.max(kb * sx, 1e-4));
            // A turned standing prop is measured by the EXTRA reach the turn adds over the same prop upright (its meshes may sit under their base even upright: not the turn's fault).
            let up = 0;
            if (turned) {
              w.rotation.set(0, s.rotation[1] * DEG, 0);
              if (pr.inst.update) pr.inst.update(t - show.shots[first].start, s);
              up = lowestY(w) - at;
            }
            w.rotation.set(s.rotation[0] * DEG, s.rotation[1] * DEG, s.rotation[2] * DEG);
            if (pr.inst.update) pr.inst.update(t - show.shots[first].start, s);
            low = lowestY(w) - up;
            if (!Number.isFinite(low)) continue;   // nothing drawn
          } else low = at;   // standing upright: the base (a pulse swells the box up from it: no dip)
          reach = Math.max(reach, at - low);   // the "at" y that would keep this moment clear
          if (low < -FLOOR_TOL && (!worst || low < worst.low)) worst = { low, t, turned };
        }
        const key = `${first}/${p.id}`, f = floor.get(key) || floor.set(key, { p, reach: 0, shots: [], dips: [] }).get(key);
        f.reach = Math.max(f.reach, reach);
        f.shots.push(shot.id);
        if (worst) f.dips.push({ shot: shot.id, ...worst });
      }
    }
    // A glass or pot with nothing under it floats in the void: in a shot with no floor (space, micro), or on a studio floor so dark
    // that, seen from the front, it is black (notes-ocean2 "boil": floor pixels about 4, 8, 13 under the beaker). From "high" or "top" the floor shows.
    const env = shot.env || {}, angle = (shot.camera && shot.camera.angle) || 'front';
    const bc = env.bind && env.bind.color && env.bind.color.colors;   // a colour dial: a list of colours, or "spectrum" (every step of the blue-to-red ramp)
    const cols = Array.isArray(bc) ? bc : bc === 'spectrum' ? [0, 0.3, 0.55, 0.78, 1].map(wavelengthColor) : [env.params && env.params.color];
    const floorLight = env.type === 'studio' && env.ground ? Math.min(...cols.map(c => studioFloor(c, show.accent))) : 255;
    const darkFloor = floorLight < DARK_FLOOR && angle !== 'high' && angle !== 'top';
    // A table in a floorless background (space) floats too, so there only a change of "env" helps; on a dark studio floor a support fixes it.
    if (shot.env && (!shot.env.ground || (darkFloor && !shot.props.some(p => SUPPORTS.includes(p.type))))) {
      for (const p of shot.props.filter(q => CONTAINERS.includes(q.type))) {
        if (!st.propAt(p.id, shot.start + CUT_OFFSET).visible && !st.propAt(p.id, shot.end - 0.1).visible) continue;
        errors.push(!shot.env.ground ? {
          path: 'story.container-floating', time: shot.start,
          message: `prop "${p.id}" (${p.type}) in shot "${shot.id}" has nothing under it: the "${shot.env.type}" background has no floor, so it floats in empty space.`,
          hint: `Change "env" to one with a floor that shows (for example "lab", or "studio" with a light "color"); a "table" in "${shot.env.type}" would float too.`,
        } : {
          path: 'story.container-floating', time: shot.start,
          message: `prop "${p.id}" (${p.type}) in shot "${shot.id}" seems to float in a black void: the studio "color" makes the floor so dark (brightness ${Math.round(floorLight)} of 255) that from the "${angle}" angle it does not show.`,
          hint: `Put a "table" under "${p.id}", or give the studio a lighter "color" (floor brightness ${DARK_FLOOR} or more, for example "#4a6a8f" or "teal"; every colour of a colour dial counts), or use camera "angle" "high" so the floor shows.`,
        });
      }
    }
    // The sun beside a glass or pot it warms sits clearly above it, not level with its rim (a prop standing on the floor has its top at its "at" y plus its size).
    const suns = shot.props.filter(p => p.type === 'sun'), mid = (shot.start + shot.end) / 2;
    for (const s of env.params?.time === 'sunset' ? [] : suns) {   // a sunset's sun is meant to sit low
      const ss = st.propAt(s.id, mid);
      if (!ss.visible) continue;
      for (const c of shot.props.filter(q => CONTAINERS.includes(q.type))) {
        const cs = st.propAt(c.id, mid);
        if (!cs.visible) continue;
        const top = cs.position[1] + 0.5 * c.size * cs.scale;   // position is the centre of its unit box (a beaker at y 0, size 1.7: centre 0.85, top 1.7)
        if (ss.position[1] >= top + SUN_ABOVE - 1e-6) continue;
        errors.push({
          path: 'story.sun-low', time: mid,
          message: `the sun "${s.id}" in shot "${shot.id}" is at y ${ss.position[1].toFixed(2)}, only ${(ss.position[1] - top).toFixed(2)} above the top of "${c.id}" (${c.type}, top at y ${top.toFixed(2)}), so it looks low, level with it, not high in the sky.`,
          hint: `Raise the sun's "at" y to ${(top + SUN_ABOVE).toFixed(2)} or more (at least ${SUN_ABOVE} above the top of "${c.id}"), or make "${c.id}" smaller.`,
        });
      }
    }
    // On-screen text that is just the caption words again adds nothing: a label or text of 4+ words (a whole caption chunk) that appears word for word in the shot's spoken words.
    const spoken = (show.words || []).filter(w => w.start >= shot.start - 0.01 && w.start < shot.end).flatMap(w => norm(w.text));
    for (const a of shot.actions) {
      if ((a.do !== 'label' && a.do !== 'text') || typeof a.text !== 'string' || (a.do === 'text' && NUMBER.test(a.text))) continue;
      const t = norm(a.text);
      if (t.length < 4 || !spoken.some((_, k) => t.every((w, j) => spoken[k + j] === w))) continue;
      errors.push({
        path: 'story.text-repeats-caption', time: a.t0,
        message: `the ${a.do} "${a.text}" in shot "${shot.id}" repeats the caption word for word, so the viewer reads the same words twice.`,
        hint: `Change it to something the caption does not say (a number, a name, a short tag like "SALT"), or remove the ${a.do} action.`,
      });
    }
    const bad = GROUND_PAIRS[shot.env && shot.env.type];
    if (!bad) return;
    for (const p of shot.props) {
      if (!bad.includes(p.type) || told.has(`${first}/${p.id}`)) continue;
      let seen = false;
      for (let k = 0; k <= 8 && !seen; k++) seen = st.propAt(p.id, shot.start + ((shot.end - shot.start) * k) / 8).visible || st.propAt(p.id, shot.start + CUT_OFFSET).visible;
      if (!seen) continue;
      told.add(`${first}/${p.id}`);
      errors.push({
        path: 'story.ground-layer', time: shot.start,
        message: `prop "${p.id}" (${p.type}) is in shot "${shot.id}", whose "${shot.env.type}" background already has its own ${shot.env.type === 'street' ? 'road' : 'sea'}, so the patch reads as a slab or box lying on top of it.`,
        hint: `Drop the prop and use the background's own ground, or change "env" to a background without that ground (for example "sky" or "studio") and make the patch span the frame from side to side.`,
      });
    }
  });
  // One error per prop and scene, at its deepest dip; the hint's y is its widest reach over every shot of the scene it is in, so one repair clears them all
  // (notes-salt-orig "water", "na", "cl": a hint from "ions" alone left new dips in "block" and cost a second repair round).
  for (const { p, reach, shots, dips } of floor.values()) {
    if (!dips.length) continue;
    const w = dips.reduce((a, b) => (b.low < a.low ? b : a)), use = reach.toFixed(2), others = dips.filter(d => d !== w);
    const also = others.length ? ` It also dips in ${others.map(d => `shot "${d.shot}" (${(-d.low).toFixed(2)} at ${d.t.toFixed(2)} s)`).join(', ')}.` : '';
    const where = `${shots.length > 1 ? 'shots' : 'shot'} ${shots.map(id => `"${id}"`).join(', ')}`;
    errors.push({
      path: 'story.below-floor', time: w.t,
      message: `prop "${p.id}" (${p.type}) in shot "${w.shot}" dips ${(-w.low).toFixed(2)} below the floor (its lowest point is at y ${w.low.toFixed(2)}, at ${w.t.toFixed(2)} s), so it cuts into the floor.${also}`,
      hint: w.turned
        ? `"${p.id}" stands on the floor but is turned (its "rotate" or a "spin" about x or z), so a corner reaches ${use} below its base: while it is turned, put it at y ${use} or higher (a "move" up as it turns, in ${where}), so its lowest point stays at or above y 0.`
        : `Put "${p.id}" at y ${use} or higher (the y of its "at" and of every "move" "to" in ${where}; this allows for its scale, spread, turn and any bob, shake or pulse in all of them), so its lowest point stays at or above y 0.`,
    });
  }
  return { errors, warnings: [] };
}
