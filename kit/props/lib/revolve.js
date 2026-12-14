// Shared by sound_wave_speaker and tuning_fork: a closed outline turned about the x axis (a driver's cone, ring, magnet), optionally only the half with z <= 0
// with flat cut faces, and a field of small shaded balls (air particles) that costs two triangles each.
// Exports: revolve(THREE, { nPhi, half }) -> { geo, set(loop) }  loop = [[a, r], ...] counter-clockwise in (a along x, r from the axis), closed by itself; call set
//            again any frame with the same number of points to move it (positions and normals are rewritten),
//          shell(pts, thick) -> closed counter-clockwise loop round a centre line, rect(a0, a1, r0, r1) -> a rectangle loop,
//          airDots(THREE, n) -> { mesh, material, put(i, x, y, z, radius, squeeze, mark) }  (squeeze > 0 = crowded, < 0 = thin; mark 1 = tracer ball).
// Corners sharper than 40 degrees stay hard; gentler ones are smooth.

const SMOOTH = Math.cos(0.7);

export function shell(pts, thick) {
  const h = thick / 2, A = [], B = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)], da = q[0] - p[0], dr = q[1] - p[1], l = Math.hypot(da, dr) || 1;
    A.push([pts[i][0] + h * dr / l, pts[i][1] - h * da / l]); B.push([pts[i][0] - h * dr / l, pts[i][1] + h * da / l]);
  }
  const loop = [...A, ...B.reverse()];
  return area(loop) < 0 ? loop.reverse() : loop;
}
export const rect = (a0, a1, r0, r1) => [[a0, r0], [a1, r0], [a1, r1], [a0, r1]];
export const ccw = L => (area(L) < 0 ? [...L].reverse() : L);
const area = L => L.reduce((s, p, i) => { const q = L[(i + 1) % L.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);

export function revolve(THREE, { nPhi = 48, half = false } = {}) {
  const phi0 = half ? Math.PI : 0, phi1 = 2 * Math.PI, geo = new THREE.BufferGeometry();
  let pos, nor, n = 0, built = false;
  function build(loop) {
    n = loop.length; const per = 2 * (nPhi + 1), nv = n * per + (half ? 2 * n : 0), idx = [];
    for (let s = 0; s < n; s++) for (let j = 0; j < nPhi; j++) {
      const A = s * per + j, B = A + nPhi + 1, C = A + 1, D = B + 1;
      idx.push(A, B, C, B, D, C);
    }
    if (half) {
      const tri = THREE.ShapeUtils.triangulateShape(loop.map(p => new THREE.Vector2(p[0], p[1])), []), c0 = n * per, c1 = c0 + n;
      for (const [a, b, c] of tri) { idx.push(c0 + a, c0 + c, c0 + b); idx.push(c1 + a, c1 + b, c1 + c); }
    }
    pos = new Float32Array(nv * 3); nor = new Float32Array(nv * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx);
    if (half) for (let k = 0; k < 2 * n; k++) nor[(n * per + k) * 3 + 2] = 1;
    built = true;
  }
  function set(loop) {
    if (!built) build(loop);
    const per = 2 * (nPhi + 1), N = loop.map((p, i) => { const q = loop[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
    for (let s = 0; s < n; s++) for (let e = 0; e < 2; e++) {
      const pt = loop[(s + e) % n], own = N[s], nb = N[e ? (s + 1) % n : (s + n - 1) % n], smooth = own[0] * nb[0] + own[1] * nb[1] > SMOOTH;
      let na = own[0], nr = own[1]; if (smooth) { na += nb[0]; nr += nb[1]; const l = Math.hypot(na, nr) || 1; na /= l; nr /= l; }
      for (let j = 0; j <= nPhi; j++) {
        const f = phi0 + (phi1 - phi0) * j / nPhi, c = Math.cos(f), sn = Math.sin(f), k = (s * per + e * (nPhi + 1) + j) * 3;
        pos[k] = pt[0]; pos[k + 1] = pt[1] * c; pos[k + 2] = pt[1] * sn; nor[k] = na; nor[k + 1] = nr * c; nor[k + 2] = nr * sn;
      }
    }
    if (half) for (let i = 0; i < n; i++) { const k0 = (n * per + i) * 3, k1 = (n * per + n + i) * 3; pos[k0] = pos[k1] = loop[i][0]; pos[k0 + 1] = -loop[i][1]; pos[k1 + 1] = loop[i][1]; pos[k0 + 2] = pos[k1 + 2] = 0; }
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere();
  }
  return { geo, set };
}

// Evenly scattered points in a box: one random point in every cell of a grid of about h (seeded, so the same every time); no rows show from any side.
export function scatter(seed, [x0, x1], [y0, y1], [z0, z1], h) {
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const nx = Math.max(1, Math.round((x1 - x0) / h)), ny = Math.max(1, Math.round((y1 - y0) / h)), nz = Math.max(1, Math.round((z1 - z0) / h)), out = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) out.push([x0 + (i + rnd()) * (x1 - x0) / nx, y0 + (j + rnd()) * (y1 - y0) / ny, z0 + (k + rnd()) * (z1 - z0) / nz]);
  return out;
}

// Camera-facing balls, shaded like spheres: size comes from the instance scale (a diameter), so the picture does not depend on the screen size.
export function airDots(THREE, n) {
  const geo = new THREE.PlaneGeometry(1, 1), info = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); geo.setAttribute('aInfo', info);
  const material = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 } }, transparent: true,
    vertexShader: `attribute vec2 aInfo; varying vec2 vQ; varying vec2 vI;
void main() { mat4 m = modelViewMatrix * instanceMatrix; float s = length(m[0].xyz); vec4 c = m * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * s; vQ = position.xy * 2.0; vI = aInfo; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform float uOpacity; varying vec2 vQ; varying vec2 vI;
void main() { float r2 = dot(vQ, vQ); if (r2 > 1.0) discard; vec3 n = vec3(vQ, sqrt(1.0 - r2)), L = normalize(vec3(-0.45, 0.6, 0.65));
  float hot = clamp(vI.x, 0.0, 1.0), cold = clamp(-vI.x, 0.0, 1.0);   // vI.x in -1..1: crowded = brighter and warmer, thin = dimmer and bluer
  vec3 base = mix(vec3(0.86, 0.93, 1.0), vec3(1.0, 0.6, 0.15), hot) * (1.0 + 0.4 * hot); base = mix(base, vec3(0.3, 0.5, 1.0), cold) * (1.0 - 0.45 * cold); base = mix(base, vec3(1.0, 0.2, 0.15), vI.y);
  vec3 col = base * (0.4 + 0.7 * max(dot(n, L), 0.0)) + vec3(0.4) * pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 22.0) + base * 0.2 * pow(1.0 - n.z, 2.0);
  gl_FragColor = vec4(col, uOpacity * smoothstep(1.0, 0.86, sqrt(r2)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.InstancedMesh(geo, material, n); mesh.frustumCulled = false; mesh.name = 'air'; mesh.userData.noBounds = true;
  const M = mesh.instanceMatrix.array; for (let i = 0; i < n; i++) { M[16 * i] = M[16 * i + 5] = M[16 * i + 10] = M[16 * i + 15] = 1; }
  function put(i, x, y, z, radius, squeeze = 0, mark = 0) {
    const o = 16 * i, d = 2 * radius; M[o] = M[o + 5] = M[o + 10] = d; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; info.array[2 * i] = squeeze; info.array[2 * i + 1] = mark;
  }
  return { mesh, material, put, done() { mesh.instanceMatrix.needsUpdate = true; info.needsUpdate = true; } };
}
