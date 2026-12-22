// BUBBLES: glassy gas bubbles that appear, rise and swell in glowing orange melt. The melt behind them is included.
// From: volcano-custom. A whole backdrop (melt) plus real round bubbles in front of it, round 0,0,0.
// Use:  const B = makeBubbles(); scene.add(B.obj);
//       each frame:  look(V(0, .1, 3.5), V(0, .1, 0)); B.update(t);
// update(t): seconds since the first bubble; call it after look(). A few tiny ones first, then 80 big ones. It also sets the exposure and the bloom.
// Weak points: good for about 3.5 s, then the bubbles have grown and risen out of the picture. They bend the orange melt only, never other objects behind them: for water, change ramp() (the colours).
import { THREE, V, ss, rng, cam, renderer, bloom } from '/starter/stage.js';


const COMMON = `precision highp float;
uniform float T;uniform mat4 IPV;uniform vec3 CP;
varying vec2 vUv;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
const mat2 M2=mat2(1.6,1.2,-1.2,1.6);
float fbm(vec2 p,int o){float a=.5,s=0.,w=0.;for(int i=0;i<8;i++){if(i>=o)break;s+=a*n2(p);w+=a;p=M2*p+7.3;a*=.5;}return s/w;}
vec3 ramp(float h){vec3 c=mix(vec3(.13,.008,.002),vec3(1.15,.135,.006),smoothstep(0.,.62,h));return mix(c,vec3(2.7,.98,.12),smoothstep(.55,1.12,h));}
float heat(vec2 p,float t){vec2 q=vec2(fbm(p+vec2(0.,-t*.16),4),fbm(p*1.1+vec2(5.2,t*.12),4));
 float f=fbm(p*1.2+2.6*q+vec2(0.,-t*.22),5),r=1.-abs(2.*fbm(p*1.7+3.2*q+9.,4)-1.);return smoothstep(.28,.78,f)*.72+pow(r,7.)*.42;}
vec3 ray(){vec4 q=IPV*vec4(vUv*2.-1.,1.,1.);return normalize(q.xyz/q.w-CP);}
vec2 plane(vec3 rd){return CP.xy-rd.xy*CP.z/rd.z;}
`;
const VERT = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

const MACRO_BG = 'vec3 bgM(vec2 p){float h=heat(p*.62,T*.8);float h2=heat(p*1.5+7.,T);vec3 c=ramp((.20+.62*h+.22*h2));return c;}\n';
const FRAG = COMMON + MACRO_BG + `
void main(){vec2 p=plane(ray());vec3 c=bgM(p-CP.xy*.0);float rays=fbm(vec2(p.x*2.2+.4*p.y,T*.12),4);c*=.80+.45*rays;float vg=length((vUv-vec2(.5,.6))*vec2(1.,1.15));c*=1.12-1.15*vg*vg;gl_FragColor=vec4(clamp(c,0.,30.),1.);}`;

export function makeBubbles() {
const U = { T: { value: 0 }, IPV: { value: new THREE.Matrix4() }, CP: { value: V(0, 0, 0) } };
const sync = () => { U.IPV.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U.CP.value.copy(cam.position); };
const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false })); m.frustumCulled = false; m.renderOrder = -10;

// instanced solids; instanceColor carries (heat or brightness, spare, spare)
const IV = 'varying vec3 vN,vP,vC;void main(){vec4 p=instanceMatrix*vec4(position,1.);vN=normalize(mat3(instanceMatrix)*normal);vP=p.xyz;vC=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*p;}';
function inst(geo, frag, n) { const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: IV, fragmentShader: frag }), n); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0; return m; }
const HEAD = COMMON.replace('varying vec2 vUv;', 'varying vec3 vN,vP,vC;const vec2 vUv=vec2(.5);');
const BUBF = HEAD + MACRO_BG + `void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vP);float nv=max(dot(n,v),0.),f=pow(1.-nv,2.6);
 vec3 c=bgM(vP.xy-n.xy*(.55+.4*vC.y))*(.62+.55*smoothstep(.6,-.8,n.y));                       // the melt seen through the bubble, bent
 c*=1.-.62*smoothstep(.62,.30,nv)*smoothstep(.10,.30,nv);c+=vec3(.80,.86,.95)*f*.85;
 vec3 h=normalize(vec3(-.5,.62,.6));c+=vec3(1.8,1.95,2.1)*smoothstep(.955,.985,dot(n,h))+vec3(.30,.36,.42)*smoothstep(.70,1.,dot(n,h))*.6;c+=vec3(1.3,.62,.16)*smoothstep(.80,.99,dot(n,normalize(vec3(.5,-.66,.55))))*.55;
 gl_FragColor=vec4(clamp(c*vC.x,0.,30.),1.);}`;
const bubGeo = new THREE.SphereGeometry(1, 40, 26);
const bubs = inst(bubGeo, BUBF, 80);
const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), EU = new THREE.Euler(), CO = new THREE.Color();
const put = (m, x, y, z, sx, sy = sx, a = 0, c = 1, d = 0, spin = null) => { if (sx <= 0) return; QT.setFromEuler(spin ? EU.set(...spin) : EU.set(0, 0, a)); m.setMatrixAt(m.count, M4.compose(V(x, y, z), QT, V(sx, sy, spin ? sx * .85 : sx))); m.setColorAt(m.count++, CO.setRGB(c, d, 0)); };
const done = m => { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; };

const R = (seed, n, f) => { const r = rng(seed); return Array.from({ length: n }, (_, i) => f(r, i)); };
const RISE = R(23, 80, (r, i) => ({ x: (r() - .5) * (i < 14 ? .95 : 1.75), y: i < 14 ? -.55 + .75 * r() : -1.9 + 2.9 * r(), z: -.7 + 1.1 * r(), b: i < 14 ? .4 * r() : .35 + 1.5 * r(), v: .30 + .22 * r(), s: .6 + .8 * r() }));
const riseAt = t => RISE.filter(b => t > b.b).map(b => { const a = t - b.b; return [b.x + .02 * Math.sin(a * 5 + b.x * 9), b.y + b.v * a + .16 * a * a, b.z, b.s * (.032 * ss(0, .2, a) + .036 * ss(1.05, 2.45, t) * a * a * .55 + .010 * a)]; });

const obj = new THREE.Group(); obj.add(m, bubs);
function update(t) { bubs.count = 0; for (const [x, y, z, r] of riseAt(t)) put(bubs, x, y, z, r); done(bubs); U.T.value = t; sync(); renderer.toneMappingExposure = .62; bloom.strength = .2; }
return { obj, update };
}
