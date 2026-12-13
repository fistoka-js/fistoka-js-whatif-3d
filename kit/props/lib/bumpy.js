// Shared by snake and frog: a painted skin (see painted in quadruped.js) that also has fine relief, drawn by the shader without extra triangles.
// Exports: bumpy(m, key, glsl, uniforms) -> m. The coat() function may set gUV, a place on the skin in two lengths (prop units), and gGrad, how
// steeply a small height rises along each of them (0.5 = 27 degrees). gUV must be smooth from pixel to pixel; gGrad may jump (edges of scales).
// Or it may set gBump, a smooth small height itself (prop units).

import { painted } from './quadruped.js';

export function bumpy(m, key, paint, uniforms) {
  painted(m, key, 'vec2 gUV = vec2(0.0), gGrad = vec2(0.0); float gBump = 0.0;\n' + paint, uniforms);
  const paintIt = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    paintIt(s);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(gUV), uy = dFdy(gUV);
  vec3 a = cross(py, normal), b = cross(normal, px); float d = dot(px, a), k = sqrt(abs(d) / max(abs(ux.x * uy.y - ux.y * uy.x), 1e-12));
  vec3 g = sign(d) * k * (dot(gGrad, ux) * a + dot(gGrad, uy) * b) / max(abs(d), 1e-12);
  float l = length(g); if (l > 1e-6 && l < 1e6) normal = normalize(normal - g * min(1.0, 1.2 / l));
  g = sign(d) * length(px) / max(length(dFdx(vC)), 1e-9) * (dFdx(gBump) * a + dFdy(gBump) * b) / max(abs(d), 1e-12); l = length(g);
  if (l > 1e-6 && l < 1e6) normal = normalize(normal - g * min(1.0, 0.8 / l)); }`);
  };
  return m;
}
