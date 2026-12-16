// Prop: road. A straight two-lane street with dashed centre line, edge lines, curbs and sidewalks, lying along x. Dry, wet or icy.
// Exports: meta, build(params, ctx). Car scale: the road is 5 car-lengths long, so a car at size = 0.2 x the road's size fills a lane (0.18).
// The shine is faked: the surface mirrors a made-up sky (no real reflections; cars on it are not mirrored). Glaze is a clear, patchy ice sheet.

import * as THREE from 'three';
import { rbox } from './lib/machines.js';

export const meta = {
  name: 'road',
  summary: 'A two-lane street with curbs: dry, wet or icy; glaze freezes it. For cars, skids, rain, ice.',
  tags: ['place', 'vehicle', 'weather'],
  floats: false,
  notes: 'Long and flat: the longest side (x) is the size, so the whole street, curbs and sidewalks included, is only about 0.55 x size across. A car, truck or bus at size about 0.2 x the road size fits one lane when its long side lies along x and it stands on the black road, not the sidewalk. Not a junction or a curve; no cars, signs or lights included. Wet and icy shine is a faked sky reflection, strongest at low camera angles and subtle from straight above; cars on it are not mirrored.',
  params: {
    color: { type: 'color', default: '#3d4047', doc: 'road surface colour (asphalt); wet adds a mottled dark sheen' },
    look: { type: 'enum', values: ['dry', 'wet', 'icy'], default: 'dry', doc: 'dry matte asphalt, wet dark asphalt with a mottled, faintly shiny sky sheen, or icy (fully glazed, same as glaze 1)' },
    lines: { type: 'enum', values: ['white', 'yellow', 'none'], default: 'white', doc: 'colour of the centre dashes and edge lines' },
  },
  animatable: {
    glaze: { min: 0, max: 1, default: 0, doc: 'ice sheet over the road and sidewalks: 0 none, 0.5 patchy, 1 fully glazed; smooth. With look icy it stays fully glazed' },
  },
};

const L = 5, LANES = 1.8, SW = 0.5, CURB = 0.12, DECK = 0.06, ICE = 0.012;
const LINES = { white: 0xf2f2ee, yellow: 0xf2c230, none: 0 };

// Shared shader pieces: noise, a fake sky, and the hooks that add the mirrored sky and sparkles.
const HEAD = `uniform float uT, uShine, uGlaze; varying vec3 vObj; float wk = 0.0;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float pat(vec2 p){return 0.6*vn(p*2.5)+0.4*vn(p*7.0);}
vec3 sky(vec3 d){float y=clamp(d.y,0.,1.);vec3 c=mix(vec3(.9,.93,.97),vec3(.4,.6,.95),smoothstep(0.,.8,y));
 float g=max(0.,dot(d,normalize(vec3(.3,.45,-.8)))); return c+vec3(1.1)*smoothstep(.1,0.,abs(y-.2))*(.5+.5*sin(atan(d.x,d.z)*3.))+vec3(1.,.97,.9)*(pow(g,10.)*.8+pow(g,120.)*4.);}`;
const ASPH = 'wk = uShine * (0.5 + 0.5 * smoothstep(0.25, 0.65, pat(vObj.xz))); diffuseColor.rgb *= 1.0 - 0.8 * wk; wk *= 0.3;';
// Ice: coverage grows from patches (low noise first) to the whole sheet at glaze 1.
const ICEC = `float a = pat(vObj.xz * 0.8) * 0.8; float cover = smoothstep(a, a + 0.2, uGlaze); wk = cover * 0.9;
 float vein = smoothstep(0.035, 0.0, abs(vn(vObj.xz * 6.0) - 0.5)); diffuseColor.a *= cover * (0.5 + 0.1 * pat(vObj.xz * 3.0) + 0.25 * vein); diffuseColor.rgb += vein * 0.15;`;
const SHINE = `{ normal = normalize(normal + 0.1 * wk * vec3(vn(vObj.xz * 9.0) - 0.5, 0.0, vn(vObj.xz * 9.0 + 7.0) - 0.5)); vec3 vd = normalize(vViewPosition); vec3 r = inverseTransformDirection(reflect(-vd, normal), viewMatrix);
 float fr = 0.04 + 0.96 * pow(1.0 - clamp(dot(normal, vd), 0.0, 1.0), 5.0);
 totalEmissiveRadiance += sky(r) * wk * (0.12 + 1.5 * fr);
 vec2 c = floor(vObj.xz * 70.0); float h = h2(c); totalEmissiveRadiance += vec3(1.0) * wk * step(0.94, h) * pow(max(0.0, sin(uT * 2.0 + h * 90.0)), 6.0) * 0.8; }`;

function skin(m, key, u, color) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'varying vec3 vObj;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = HEAD + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + SHINE);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

export function build(params, ctx) {
  const root = new THREE.Group(), geos = [], mats = [];
  const u = { uT: { value: 0 }, uShine: { value: 0 }, uGlaze: { value: 0 } };
  const mk = (g, mt, x, y, z, par = root) => { geos.push(g); const o = new THREE.Mesh(g, mt); o.position.set(x, y, z); par.add(o); return o; };
  const std = (c, o) => { const m = ctx.mat.solid(c, { main: false, rim: 0.12, ...o }); mats.push(m); return m; };
  const asphalt = skin(ctx.mat.solid(ctx.color(params.color), { rough: 0.9, rim: 0.05 }), 'road-asphalt', u, ASPH);
  const ice = skin(ctx.mat.solid(0xb4d4ee, { rough: 0.08, metal: 0.1, rim: 0.2, transparent: true, opacity: 1, main: false }), 'road-ice', u, ICEC);
  ice.depthWrite = false; mats.push(asphalt, ice);
  const kerb = std(0xb9b6ae, { rough: 0.8 }), paving = std(0x8f8d88, { rough: 0.85 }), joint = std(0x6f6d69, { rough: 0.9 });
  const paint = LINES[params.lines] ? std(LINES[params.lines], { rough: 0.7 }) : null;
  mk(new THREE.BoxGeometry(L, DECK, LANES), asphalt, 0, DECK / 2, 0);
  const icy = [mk(new THREE.BoxGeometry(L, ICE, LANES), ice, 0, DECK + ICE / 2 - 0.0005, 0)];
  for (const s of [-1, 1]) {
    const z = s * (LANES / 2 + SW / 2);
    mk(new THREE.BoxGeometry(L, CURB, SW), paving, 0, CURB / 2, z);
    mk(rbox(L, CURB, 0.07, 0.02), kerb, 0, CURB / 2, s * (LANES / 2 + 0.035));
    for (let i = 1; i < 10; i++) mk(new THREE.BoxGeometry(0.012, 0.003, SW - 0.07), joint, -L / 2 + i * L / 10, CURB + 0.0015, z + s * 0.035);
    icy.push(mk(new THREE.BoxGeometry(L, ICE, SW - 0.07), ice, 0, CURB + ICE / 2 - 0.0005, z + s * 0.035));
    if (paint) mk(new THREE.BoxGeometry(L, 0.006, 0.04), paint, 0, DECK + 0.003, s * (LANES / 2 - 0.1));
  }
  if (paint) for (let i = 0; i < 7; i++) mk(new THREE.BoxGeometry(0.34, 0.006, 0.04), paint, -L / 2 + 0.36 + i * 0.7, DECK + 0.003, 0);
  const bounds = new THREE.Box3().setFromObject(root);
  const base = params.look === 'icy' ? 1 : 0;
  const pose = (t, g) => {
    const glaze = Math.max(base, Math.min(1, Math.max(0, g)));
    u.uT.value = t; u.uGlaze.value = glaze;
    u.uShine.value = params.look === 'wet' ? 1 : 0;
    for (const m of icy) m.visible = glaze > 0.001;
    asphalt.roughness = params.look === 'wet' ? 0.3 : 0.9;
  };
  pose(0, 0);
  return {
    object: root, bounds,
    update(t, state) { pose(t, state?.params?.glaze ?? 0); },
    dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); },
  };
}
