// DNA: the twisted ladder. Cream side rails with beads, and rungs made of two coloured tiles that fit together, each with its letter (A green, T red, C blue, G yellow; A with T, C with G).
// From: dna-custom. Units: 1 = 1 nm. It stands upright on x = z = 0, from y -12 to 12, 10 rungs per turn, 73 rungs.
// Use:  const D = makeDNA(); scene.environment = envMap; scene.add(D.obj, D.lights, D.back);
//       each frame:  look(V(0, 1.9, 13), V(0, 1.7, 0)); D.update(t, .4 * t, V(0, 1.7, 0), 13);
// update(t, turn, at, dist): turn is the ladder's turn in radians; at and dist are the point you look at and the camera's distance, so the lights and shadows follow the camera.
// D.back is the soft blue fluid behind it; leave it out to use your own.
// Weak points: the closed ladder only: it does not unzip or copy itself (that is tied to the words of dna-custom). Both ends are plainly cut off: keep them outside the picture. The slow drift of D.back does not loop with the video.
import { THREE, V, rng, mk, tex, renderer, PI, TAU } from '/starter/stage.js';

export function makeDNA() {
const STEP = .34, PER_TURN = 10, D = TAU / PER_TURN, GROOVE = 25 * PI / 180, MID = 21.5;   // 1 unit = 1 nm; strands 130 deg apart round the axis: 1.2 nm and 2.2 nm grooves
const I0 = 7, IMIN = -16, IMAX = 56;                                        // rungs, counted from the top
const COL = { A: '#58c93a', T: '#f0463c', C: '#2f7df5', G: '#f7ac1c' }, OLD = '#f1dfb8';
const PAIR = { A: 'T', T: 'A', C: 'G', G: 'C' };
const seqA = (() => { const r = rng(41), o = {}; for (let i = IMIN; i <= IMAX; i++) o[i] = 'ATCG'[Math.floor(r() * 4)];
  return Object.assign(o, { 14: 'G', 15: 'A', 16: 'C', 17: 'T', 10: 'A', 11: 'T', 12: 'G', 13: 'C', 27: 'G', 28: 'T', 29: 'A' }); })();

// ---------- picture ----------
const obj = new THREE.Group(), lights = new THREE.Group();
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const sun = new THREE.DirectionalLight('#fff1dc', 2.6), rimL = new THREE.DirectionalLight('#69c8ff', 2.2), low = new THREE.DirectionalLight('#ff8fd0', .8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; sun.shadow.radius = 5;
lights.add(sun, sun.target, rimL, rimL.target, low, low.target, new THREE.HemisphereLight('#bfe0ff', '#4a2f66', .7));
const NOISE = `float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}`;
// soft glowing nucleus fluid behind everything
const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, fog: false, toneMapped: false, uniforms: { p: { value: V(0, 0, 0) }, t: { value: 0 }, c: { value: 0 } },
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
  fragmentShader: `varying vec2 v;uniform vec3 p;uniform float t,c;${NOISE}
  void main(){vec2 q=(v-.5)*vec2(1.,1.78);vec3 w=vec3(q*3.2+p.xy*.16,t*.05);float a=fb(w+fb(w*1.4+3.)*1.3),b=fb(w*2.3+9.);
  vec3 col=mix(vec3(.018,.07,.17),vec3(.05,.24,.38),smoothstep(.3,.75,a));col=mix(col,vec3(.24,.1,.36),smoothstep(.45,.8,b)*.7);
  col+=vec3(.12,.3,.42)*exp(-dot(q-vec3(0.,.16,0.).xy,q-vec2(0.,.16))*3.2)*(.65+.7*a);col+=vec3(.42,.3,.2)*exp(-length(q-vec2(-.45,.85))*2.4)*.8;
  vec3 cc=mix(vec3(.02,.06,.12),vec3(.08,.18,.26),a);for(int i=0;i<7;i++){float k=float(i);vec2 o=vec2(h3(vec3(k,1.,2.))-.5,h3(vec3(k,5.,3.))-.5)*vec2(1.5,2.1);float r=length((q-o)*vec2(1.,.7));cc+=mix(vec3(.06,.2,.24),vec3(.2,.12,.26),h3(vec3(k,9.,1.)))*(smoothstep(.34,.2,r)*.45+.5*smoothstep(.07,.0,abs(r-.27)));}col=mix(col*.8,cc,c);col*=1.-.4*dot(q,q)*.7;gl_FragColor=vec4(col,1.);}` })); back.frustumCulled = false; back.renderOrder = -20;

// tiles: A and T meet in two round knobs (two bonds), C and G in three teeth (three bonds); A and G are the long ones
const HT = .29, TH = .15, edge = { A: y => .1 * Math.abs(Math.sin(TAU * y)) ** .8, G: y => .11 * (1 - Math.abs(((y * 3) % 1) * 2 - 1)) }; edge.T = edge.A; edge.C = edge.G;
const tileGeo = L => { const big = L === 'A' || L === 'G', s = new THREE.Shape(), r = .05, x0 = .2, y0 = -HT / 2, n = 48; s.moveTo(x0 + r, y0);
  for (let k = 0; k <= n; k++) { const y = k / n, e = edge[L](y); s.lineTo(big ? 1.085 + e : .885 - e, y0 + y * HT); }
  s.lineTo(x0 + r, y0 + HT); s.quadraticCurveTo(x0, y0 + HT, x0, y0 + HT - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
  return new THREE.ExtrudeGeometry(s, { depth: TH - .03, bevelEnabled: true, bevelThickness: .015, bevelSize: .01, bevelOffset: -.01, bevelSegments: 3, curveSegments: 6 }).translate(0, 0, -(TH - .03) / 2); };
const letterGeo = L => { const g = new THREE.PlaneGeometry(.27, .27), h = g.clone().rotateY(PI), x = L === 'A' || L === 'G' ? .62 : .49, z = TH / 2 + .004; g.translate(x, 0, z); h.translate(x, 0, -z);   // a separate, correctly written letter on each face, so none is ever mirrored
  const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, new THREE.BufferAttribute(new Float32Array([...g.attributes[k].array, ...h.attributes[k].array]), k === 'uv' ? 2 : 3)); o.setIndex([...g.index.array, ...[...h.index.array].map(n => n + 4)]); return o; };
const letterTex = L => { const c = mk(256, 256), g = c.getContext('2d'); g.font = '900 236px "Segoe UI", Arial'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = '#101a3a'; g.fillStyle = '#fff'; g.strokeText(L, 128, 212); g.fillText(L, 128, 212); return tex(c); };
const inst = (geo, mat, n, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = m.receiveShadow = shadow; m.setColorAt(0, new THREE.Color(1, 1, 1)); obj.add(m); return m; };
const tiles = {}, glyphs = {}; for (const L of 'ATCG') { tiles[L] = inst(tileGeo(L), new THREE.MeshPhysicalMaterial({ color: COL[L], emissive: COL[L], emissiveIntensity: .14, roughness: .34, clearcoat: .7, clearcoatRoughness: .25 }), 260);
  glyphs[L] = inst(letterGeo(L), new THREE.MeshBasicMaterial({ map: letterTex(L), alphaTest: .45, color: '#e8e8e8' }), 260, false); }
const railMat = c => new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: .1, roughness: .38, clearcoat: .6, clearcoatRoughness: .3, sheen: .4 });
const penta = (() => { const s = new THREE.Shape(); [[0, .15], [.1, .03], [.075, -.1], [-.075, -.1], [-.1, .03]].forEach(([x, y], k) => k ? s.lineTo(x, y) : s.moveTo(x, y)); const g = new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .014, bevelThickness: .02, bevelSegments: 2 }).translate(0, 0, -.025); return g; })();   // the sugar, pointing the way its rail runs
const beads = inst(new THREE.SphereGeometry(.135, 20, 14), new THREE.MeshPhysicalMaterial({ roughness: .35, clearcoat: .7, clearcoatRoughness: .25 }), 700), sugars = inst(penta, new THREE.MeshPhysicalMaterial({ roughness: .45, clearcoat: .4, clearcoatRoughness: .4 }), 700);
// a tiny edge that mirrors the sun for one frame would flash through the bloom: cap the brightness
const cap = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(1.7));\n#include <opaque_fragment>'); }; }; [beads, sugars, ...Object.values(tiles)].forEach(m => cap(m.material));
class Path extends THREE.CatmullRomCurve3 { getPointAt(u, o) { return this.getPoint(u, o); } getTangentAt(u, o) { return this.getTangent(u, o); } }

// ---------- the ladder: built once; only the whole of it turns ----------
const yOf = i => (MID - i) * STEP, ZT = -.16, ZB = -Math.tan(GROOVE), M4 = () => new THREE.Matrix4(), ry = a => M4().makeRotationY(a), tr = (x, y, z) => M4().makeTranslation(x, y, z);
const flipY = ry(PI), flipZ = M4().makeRotationZ(PI);
const n = { A: 0, T: 0, C: 0, G: 0 }, rails = { '-1': [], 1: [] }, cream = new THREE.Color(OLD), dark = cream.clone().multiplyScalar(.8), letter = new THREE.Color(1, 1, 1); let b = 0;
for (let i = IMIN; i <= IMAX; i++) for (const s of [-1, 1]) {   // s: -1 = the left letter of the rung, 1 = the right one
  const L = s < 0 ? seqA[i] : PAIR[seqA[i]], M = tr(0, yOf(i), 0).multiply(ry(D * (I0 - i))), tile = M.clone().multiply(tr(s, 0, ZT)), sugar = M.clone().multiply(tr(s * .87, 0, ZB * .62)), bead = V(s, 0, ZB).applyMatrix4(M);
  if (s > 0) tile.multiply(flipY); else sugar.multiply(flipZ);
  for (const m of [tiles[L], glyphs[L]]) { m.setMatrixAt(n[L], tile); m.setColorAt(n[L], letter); } n[L]++; rails[s].push(bead);
  beads.setMatrixAt(b, tr(bead.x, bead.y, bead.z)); beads.setColorAt(b, cream); sugars.setMatrixAt(b, sugar); sugars.setColorAt(b++, dark); }
for (const L of 'ATCG') tiles[L].count = glyphs[L].count = n[L]; beads.count = sugars.count = b;
const matOld = railMat(OLD); cap(matOld);
for (const s of [-1, 1]) { const x = new THREE.Mesh(new THREE.TubeGeometry(new Path(rails[s]), rails[s].length * 6, .095, 9), matOld); x.castShadow = x.receiveShadow = true; x.frustumCulled = false; obj.add(x); }
function update(t, turn, at, dist) { obj.rotation.y = turn; const cx = at.x, cy = at.y;
  sun.position.set(cx - 5, cy + 8, 10); sun.target.position.set(cx, cy, 0); rimL.position.set(cx + 7, cy + 3, -7); rimL.target.position.copy(sun.target.position); low.position.set(cx - 6, cy - 7, -3); low.target.position.copy(sun.target.position);
  const sh = Math.min(14, dist * .32), c = sun.shadow.camera; c.left = -sh; c.right = sh; c.top = sh; c.bottom = -sh; c.near = .5; c.far = 32; c.updateProjectionMatrix();
  back.material.uniforms.p.value.set(cx, cy, 0); back.material.uniforms.t.value = 3 * Math.sin(t * .1); }
return { obj, lights, back, update };
}
