// Pre-render checks for two picture-critic failures that the story rules do not see. Run by tools/validate.mjs with --story-rules.
// Both are ERRORS so the writer's repair loop (which sends errors, not plain warnings) fixes them.
import { makeShotState } from '../../kit/engine/state.js';

const CUT_OFFSET = 0.15;   // the critic's "transition" frame is at shot.start + 0.15 s (SHOT_OFFSET in pipeline/critic.py)
// env type -> prop types that already come with that ground (23 of 23 critic-judged sentence frames with these pairs failed; see docs/QA.md)
const GROUND_PAIRS = { street: ['road', 'ice_glaze'], ocean: ['ocean_surface', 'river'] };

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
    const bad = GROUND_PAIRS[shot.env && shot.env.type];
    if (!bad) return;
    const first = shot.scene ? shot.scene.first : shot.index;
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
