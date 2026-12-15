// Prop: bubble. A soap bubble: a nearly clear sphere whose thin skin shows swirling rainbow colours (brighter at the edge), with two white window-like highlights.
// Exports: meta, build(params, ctx). The colours drift and the bubble wobbles as pure functions of t.
// stretch / cube / lumps morph the same skin (deformed on the CPU, volume kept) into a sausage, a cube or a lumpy blob.

import * as THREE from 'three';

export const meta = {
  name: 'bubble',
  summary: 'A soap bubble: clear, thin, rainbow skin. Can be a cube, a long sausage or lumpy, and round off.',
  notes: 'One bubble (a thin transparent shell: things placed inside it stay visible). Shapes: "cube" 1 = a square see-through soap-film bubble with corners (thin rainbow edges; never draw one with a box), "stretch" 1 = a long thin sausage (lying left-right), "lumps" 1 = bumps and dents. Its volume stays the same, so a sausage is longer and thinner. To show a square or sausage bubble rounding off: give the starting shape on the prop ("cube": 1 or "stretch": 1) and add a set action, e.g. {"do": "set", "prop": "b", "param": "cube", "to": 0, "over": 3} (or "param": "stretch"); the corners pull in, flat sides bulge, it ends round. The frame is set by the starting shape, so the round end looks smaller than a plain bubble of the same size (after "stretch": 1 the round bubble is about 0.55 x size wide, after "cube": 1 about 0.9 x size; give it a bigger size if needed). Always start at the most extreme shape: a bubble that starts round and is set TO a cube or sausage grows past its frame. A lumpy bubble that keeps its bumps: just "lumps": 0.8, no set. On stage the cube edge is about 0.73 x size (about 1.0 x size wide when turned 45 degrees). shape "cube" is the same as "cube": 1 but cannot be set back to round; to round it off use the cube param.',
  tags: ['object', 'water'],
  floats: true,
  params: {
    shape: { type: 'enum', values: ['sphere', 'cube'], default: 'sphere', doc: 'sphere = the normal round bubble; cube = a square see-through soap-film bubble with thin iridescent edges (same as cube 1, fixed)' },
    color: { type: 'color', default: '#ffffff', doc: 'tint of the rainbow film (white = full rainbow)' },
  },
  animatable: {
    stretch: { min: 0, max: 1, default: 0, doc: '0 round, 1 long thin sausage (left-right)' },
    cube: { min: 0, max: 1, default: 0, doc: '0 round, 1 cube with corners; set to 0 to round it off' },
    lumps: { min: 0, max: 1, default: 0, doc: '0 smooth, 1 bumps and dents' },
  },
};

// Unit sphere directions from a welded cube grid, so the cube=1 shape is the grid itself (straight edges, no seam).
function cubeSphere(n) {
  // weld by hand (the page has no BufferGeometryUtils): faces of BoxGeometry repeat the points on shared edges
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, seen = new Map(), dirs = [], v = new THREE.Vector3();
  const remap = Array.from({ length: p.count }, (_, i) => {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map(x => Math.round(x * 4 * n)).join();
    if (!seen.has(k)) { seen.set(k, seen.size); v.fromBufferAttribute(p, i).normalize(); dirs.push(v.x, v.y, v.z); }
    return seen.get(k);
  });
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(dirs, 3));
  m.setIndex(Array.from(g.index.array, i => remap[i])); g.dispose();
  return { geo: m, dirs: new Float32Array(dirs) };
}
// Fixed bump pattern (no randomness), roughly -1..1.
const lump = (x, y, z) => (Math.sin(5 * x + 1.1) * Math.cos(4 * y - 0.7) + Math.sin(5 * z + 0.4) * Math.cos(4 * x + 2) + Math.sin(4 * y + 3 * z + 1.3)) / 2;
// The skin point for unit direction (x, y, z) before the volume is restored. s stretch, c cube, l lumps.
function shapeAt(x, y, z, s, c, l, out) {
  const n = 2 / (1 - 0.92 * c), m = Math.pow(Math.abs(x) ** n + Math.abs(y) ** n + Math.abs(z) ** n, 1 / n);   // superellipsoid: n 2 round, 25 cube
  const b = 0.5 * (1 + 0.2 * l * lump(x, y, z)) / m;
  out.set(x * b, y * b, z * b);
  out.x += Math.sign(out.x) * 0.9 * s;   // pull the two halves apart: a capsule (sausage), not an egg
  return out;
}

export function build(params, ctx) {
  const shapeCube = params.shape === 'cube';
  const mat = new THREE.ShaderMaterial({
    uniforms: { uCube: { value: 0 }, uHalf: { value: 0.5 }, uTime: { value: 0 }, uOpacity: { value: 1 }, uTint: { value: new THREE.Color(ctx.color(params.color)) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP;\n' +
      'void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uCube; uniform float uHalf; uniform float uTime; uniform float uOpacity; uniform vec3 uTint; varying vec3 vN; varying vec3 vV; varying vec3 vP;\n' +
      'void main() {\n' +
      '  float d = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);\n' +
      '  float f = 1.0 - d;\n' +
      '  float h = f * 1.6 + vP.y * 1.3 + 0.35 * sin(vP.x * 7.0 + uTime * 0.8) + 0.3 * sin(vP.z * 6.0 - uTime * 0.6) + uTime * 0.05;\n' +
      '  vec3 film = 0.55 + 0.45 * cos(6.2831 * (h + vec3(0.0, 0.33, 0.67)));\n' +
      '  float a = 0.07 + 0.8 * pow(f, 2.4) + 0.12 * (0.5 + 0.5 * sin(h * 6.0));\n' +
      '  vec3 ap = abs(vP); float e = smoothstep(0.88 * uHalf, uHalf, max(min(ap.x, ap.y), max(min(ap.y, ap.z), min(ap.x, ap.z))));\n' + // e = 1 on the cube's edges, 0 on the flat faces
      '  a = mix(a, 0.1 + 0.12 * (0.5 + 0.5 * sin(h * 6.0)) + 0.7 * e, uCube) * uOpacity;\n' +
      '  gl_FragColor = vec4(film * uTint, a);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const hiMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, toneMapped: false });
  // sg: the plain round skin (exactly as before); mg: the morphing skin, shown whenever any shape param is above 0
  const sg = new THREE.SphereGeometry(0.5, 48, 32), hg = new THREE.SphereGeometry(0.06, 12, 8), { geo: mg, dirs } = cubeSphere(24);
  const group = new THREE.Group(), shell = new THREE.Mesh(sg, mat);
  const hi = new THREE.Mesh(hg, hiMat); hi.position.set(-0.22, 0.27, 0.36); hi.lookAt(0, 0, 0); hi.rotateZ(0.6);
  const hi2 = new THREE.Mesh(hg, hiMat); hi2.position.set(0.25, -0.28, 0.34); hi2.lookAt(0, 0, 0);
  group.add(shell, hi, hi2);
  // Highlight poses: round (as before) and on the cube's front face (as the old cube); blended by the cube amount.
  // The cube pose is turned half a turn about x (same look: the flat ellipse is symmetric) so it faces the same way as
  // the round pose and the blend never stands the highlight on its edge.
  const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  const HI = [[hi, [-0.22, 0.27, 0.36], [-0.2, 0.25, 0.51], hi.quaternion.clone(), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.5)).multiply(flip), [2.2, 1.1, 0.25]],
    [hi2, [0.25, -0.28, 0.34], [0.25, -0.28, 0.51], hi2.quaternion.clone(), flip.clone(), [0.8, 0.5, 0.2]]];
  const pos = mg.attributes.position, v = new THREE.Vector3(), w = new THREE.Vector3();
  const volume = () => {
    let V = 0; const ix = mg.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(pos, ix[i]); b.fromBufferAttribute(pos, ix[i + 1]); c.fromBufferAttribute(pos, ix[i + 2]); V += a.dot(b.cross(c)); }
    return V / 6;
  };
  const fill = (s, c, l) => { for (let i = 0; i < pos.count; i++) { shapeAt(dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2], s, c, l, v); pos.setXYZ(i, v.x, v.y, v.z); } };
  fill(0, 0, 0); const V0 = volume();
  let key = '';
  function morph(s, c, l) {
    const k0 = s + ',' + c + ',' + l;
    if (k0 === key) return; key = k0;
    if (s < 1e-4 && c < 1e-4 && l < 1e-4) {   // round: the old sphere, untouched
      shell.geometry = sg; mat.uniforms.uCube.value = 0; mat.uniforms.uHalf.value = 0.5; hiMat.opacity = 0.85;
      for (const [m, p, , q, , sc] of HI) { m.position.set(...p); m.quaternion.copy(q); m.scale.set(...sc); }
      return;
    }
    fill(s, c, l);
    const k = Math.cbrt(V0 / volume());   // same volume as the round bubble
    let half = 0;
    for (let i = 0; i < pos.count; i++) { pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k); half = Math.max(half, Math.abs(pos.getY(i))); }
    pos.needsUpdate = true; mg.computeVertexNormals(); mg.computeBoundingBox(); mg.computeBoundingSphere();
    shell.geometry = mg; mat.uniforms.uCube.value = c; mat.uniforms.uHalf.value = half; hiMat.opacity = 0.85 - 0.4 * c;
    for (const [m, ps, pc, qs, qc, sc] of HI) {
      w.set(...ps).lerp(v.set(...pc), c).normalize();
      m.position.copy(shapeAt(w.x, w.y, w.z, s, c, l, v).multiplyScalar(k * 1.02));
      m.quaternion.slerpQuaternions(qs, qc, c); m.scale.set(sc[0], sc[1], sc[2] + (0.05 - sc[2]) * c);
    }
  }
  const startOf = p => [p.stretch ?? 0, shapeCube ? 1 : p.cube ?? 0, p.lumps ?? 0];
  const start = startOf(params);
  morph(...start);
  let bounds;
  if (shell.geometry === mg) {
    // The camera frames every prop as a ball as wide as its size box. The box is as wide as the shape turned any way
    // about the vertical (a cube turned 45 degrees is 1.41 x its edge wide), and never smaller than the round bubble,
    // so the shape it starts as and the round shape it may end as both stay in frame. Round start: no box (as before).
    let r = 0.5, y = 0.5;
    for (let i = 0; i < pos.count; i++) { r = Math.max(r, Math.hypot(pos.getX(i), pos.getZ(i))); y = Math.max(y, Math.abs(pos.getY(i))); }
    const S = 2 * Math.max(r, y);
    bounds = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(S, S, S));
  }
  let cur = ctx.color(params.color);
  return {
    object: group,
    ...(bounds ? { bounds } : {}),
    setColor(hex) { if (hex !== cur) { cur = hex; mat.uniforms.uTint.value.set(hex); } },
    update(t, state) {
      mat.uniforms.uTime.value = t;
      // bubble_dome and bubble_cluster swap in their own skin: then the shape stays theirs
      if (shell.geometry === sg || shell.geometry === mg) {
        const sp = state?.params || {};
        morph(...startOf({ stretch: sp.stretch ?? start[0], cube: sp.cube ?? start[1], lumps: sp.lumps ?? start[2] }));
      }
      shell.scale.set(1 + 0.025 * Math.sin(t * 2.3), 1 - 0.03 * Math.sin(t * 2.3), 1 + 0.025 * Math.cos(t * 1.9));
    },
    dispose() { sg.dispose(); mg.dispose(); hg.dispose(); mat.dispose(); hiMat.dispose(); },
  };
}
