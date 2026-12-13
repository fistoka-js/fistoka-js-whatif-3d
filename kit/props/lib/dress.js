// Shared by flame_burner and mirror: a painted, finely bumped material (see bumpy.js) that can also mirror a room and give off its own light.
// Exports: dress(m, key, glsl, uniforms) -> m. coat() in glsl may also set gShine (0..1+, how much of the room it mirrors, in its own colour),
//            gAt (a shift of the mirrored room, so that a flat mirror shows more than one even tone) gGlow (light of its own) and gWarm (the same, through its own colour).
//          plain(geo) -> geo with the attributes the paint needs; the paint then gets the place on the part itself.
// The room is made up: a pale ceiling, grey walls with a window, a dark floor, tinted by the sky light of the scene. The real scene is never drawn.

import { bumpy } from './bumpy.js';
import { coated } from './arthropod.js';

export const plain = geo => coated(geo, i => [geo.attributes.position.getX(i), geo.attributes.position.getY(i), geo.attributes.position.getZ(i)]);

const ROOM = `vec3 gGlow = vec3(0.0), gWarm = vec3(0.0), gAt = vec3(0.0); float gShine = 0.0;
float bar(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
vec3 room(vec3 d) { float a = atan(d.x, d.z), y = d.y;
  vec3 c = mix(vec3(0.07, 0.065, 0.06), vec3(0.30, 0.32, 0.34), smoothstep(-0.32, -0.12, y)); c = mix(c, vec3(0.75, 0.78, 0.80), smoothstep(0.4, 0.75, y));
  float w = (bar(a, -1.15, -0.45, 0.04) + 0.6 * bar(a, 1.5, 1.9, 0.05) + 0.5 * bar(a, 2.75, 3.1, 0.05)) * bar(y, -0.08, 0.55, 0.04);
  w *= 1.0 - 0.75 * bar(a, -0.83, -0.77, 0.015) * step(a, 0.0); return c + vec3(1.0, 1.05, 1.1) * w; }
`;

export function dress(m, key, paint, uniforms) {
  bumpy(m, key, ROOM + paint, uniforms);
  const before = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    before(s);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', `{ vec3 tint = vec3(1.0);
#if NUM_HEMI_LIGHTS > 0
  tint = hemisphereLights[0].skyColor; tint = mix(vec3(1.0), tint / max(0.01, max(tint.r, max(tint.g, tint.b))), 0.45);
#endif
  vec3 r = normalize(inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix) + gAt);
  totalEmissiveRadiance += gGlow + gWarm * diffuseColor.rgb + gShine * diffuseColor.rgb * room(r) * tint; }
#include <lights_fragment_begin>`);
  };
  return m;
}
