// Pre-render checks for picture-critic failures that the story rules do not see. Run by tools/validate.mjs with --story-rules.
// story.leftover, story.ground-layer, story.inside-ground (a standing prop on a ground prop's area) and story.background-leftover (a prop left over when the background changes at a cut).
// All are ERRORS so the writer's repair loop (which sends errors, not plain warnings) fixes them.
import { makeShotState } from '../../kit/engine/state.js';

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
  return { errors, warnings: [] };
}
