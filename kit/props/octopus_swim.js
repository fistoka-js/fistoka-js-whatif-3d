// Prop: octopus_swim. The "octopus" (same look and colour) swimming in open water: each stroke its head squeezes and its
// arms sweep together and trail below it, then flare open again, and the whole body bobs up and sinks back.
// Exports: meta, build(params, ctx). Builds octopus in its swim mode.

import { meta as base, build as buildOctopus } from './octopus.js';

export const meta = {
  ...base,
  name: 'octopus_swim',
  summary: 'The cute octopus swimming: head pulses, arms sweep together and trail below, body bobs up and down. Floats in water.',
  notes: 'Faces +z (toward the viewer), head up, arms trailing down. It floats and swims on the spot: one stroke every 2.4 s; "move" makes it travel. Its centre is at "at", so above a floor lift it (y about 0.6) or the arms sink into the floor. Resting on the sea floor: "octopus".',
  floats: true,
};

export function build(params, ctx) { return buildOctopus(params, ctx, true); }
