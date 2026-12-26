// What if Earth stopped spinning? — custom three.js scene (earth-stops-custom)
// One world: Earth from space -> equator -> the ground at the halt -> back out (bulge, oceans, year-long day) -> Moon tides -> home.
// Facts: shows/earth-stops-custom/SOURCES.md. Shape: equatorial radius 6378 km, polar 6357 km (NASA NSSDC Earth Fact Sheet),
// so the true flattening is 1/298 and invisible; the cutaway alone exaggerates it. Post-stop map: equatorial megacontinent between
// two polar oceans (IFLScience quoting Witold Fraczek, Esri). Spin is prograde: from above the north pole Earth turns counter-clockwise,
// so with north up the near face moves right = east. Continent outlines below are coarse lat/lon traces of the real coastlines.
import { THREE, run, look, V, ss, mix, clamp, curve, rng, label, text, measure, arrow, circle, proj, at, end, atPhrase, END, grows, TAU, PI, mk, tex, glowSprite, renderer, cam } from '/starter/stage.js';

// ---------------- word times ----------------
const T = {
  this: at('this'), turning: at('turning'), you1: at('you'), equator: at('equator'), east: at('east'), seventeen: at('seventeen'),
  slammed: at('slammed'), halt: at('halt'), rock: at('rock'), you2: at('you', 2), surf: at('you', 3), loose: at('loose'), east2: at('east', 2),
  passengers: at('passengers'), crash: at('crash'), air: at('air'), rush: at('rush'), four: at('four'), strongest: at('strongest'), gust: at('gust'),
  measured: at('measured'), even: at('even'), slow: at('slow'), map: at('map'), spin2: at('spinning', 2), bulge: at('bulge'), eq2: at('equator', 2),
  k21: at('twenty-one'), poles1: at('poles'), without: at('without'), spinW: at('spin'), oceans: at('oceans'), slide: at('slide'), toward: at('toward'),
  poles2: at('poles', 2), giant: at('giant'), continent: at('continent'), rise1: at('rise'), eq3: at('equator', 3), polar: at('polar'),
  and2: atPhrase('and the sun'), sun1: at('sun'), six1: at('six'), day1: at('day'), six2: at('six', 2), night: at('night'), nightE: end('night'),
  but2: atPhrase('but could'), really: at('really'), stopQ: at('stop', 3), not2: at('not', 2), slowing: at('slowing'), moon: at('moon'),
  tides: at('tides'), rub: at('rub'), seafloor: at('seafloor'), brake: at('brake'), on: atPhrase('on average'), century: at('century'),
  day2: at('day', 2), one: at('one'), milli: at('milliseconds'), longer: at('longer'), aday: atPhrase('a day could'), thousand: at('thousand'),
  not3: at('not', 3), fifty: at('fifty'), years: at('years'), when: at('when'), sun2: at('sun', 2), comes: at('comes'), you4: at('you', 4),
  turning2: at('turning', 2), mapE: end('map'), rememberE: end('remember'), races: at('races'), remake: at('remake'), each: at('each'), then: at('then'), and1: at('and'),
};
// the ground shot starts on "and anything loose", so "You," is still said over the globe with its YOU label
T.surf = T.and1;
T.flyE = atPhrase('fly east');
const DUR = +(END + 2.5).toFixed(2);

// ---------------- keyed facts: on-screen text and the spoken words that back it ----------------
const FACT = {
  kmh: { s: '1,700 km/h', said: 'seventeen hundred kilometres', show: T.seventeen },
  air: { s: 'AIR 4×', said: 'four times', show: T.four },
  gust: { s: 'RECORD GUST', said: 'strongest cyclone gust', show: T.strongest },
  km: { s: '21 km', said: 'twenty-one kilometres', show: T.k21 },
  ms: { s: 'DAY +1.8 ms', said: 'one point eight milliseconds', show: T.one },
  cent: { s: 'EACH CENTURY', said: 'each century', show: T.century },
  hrs: { s: '1,000-HOUR DAY', said: 'a thousand hours', show: T.thousand },
  yrs: { s: 'IN ~50 BILLION YEARS', said: 'roughly fifty billion years', show: T.fifty },
};
// sizes: Earth radius 1. Moon radius 1737/6371 = 0.273, distance ~60 Earth radii (NASA NSSDC Moon Fact Sheet).
const MOON_R = 0.273, MOON_D = 60;
const BULGE_SHOWN = 0.14;    // cutaway only; the true value 21/6378 = 0.0033
const LAND_LAT = 38, FLOOD_LAT = 42, LAND0 = -6, FLOOD0 = 97;   // start values just outside the noisy shoreline range (±5°), so k = 0 is today's map   // post-stop shoreline, degrees (shape after the Esri map shown by IFLScience)
const SLOMO = 0.1;            // the ground shot runs at a tenth of real speed so the 465 m/s debris can be seen; all motions share it
const OPEN_D = 7.4;           // opening and closing camera distance: the whole globe fits the frame

// ---------------- spin (visual time-lapse rates, rad/s) ----------------
const W0 = 0.065, WSLOW = 0.25, TH0 = -0.646, THSTOP = -0.17, G4TURN = 1.4;
const G4len = DUR - T.when;
const g4base = u => W0 * (.15 + .85 * ss(0, .35, u));
// the extra turn happens in the first 70% of the ending, so the last 1.5 s settle on the opening Africa view at the opening rate
const G4K = .42, bump4 = u => Math.sin(PI * Math.min(1, u / G4K)) ** 2;
let A4 = 0; { let s = 0; const n = 400; for (let i = 0; i < n; i++) s += g4base((i + .5) / n) * G4len / n; A4 = (G4TURN - s) / (G4len * G4K / 2); }
function wRaw(t) {
  if (t < T.surf) return W0 * (1 - ss(T.halt, T.halt + .3, t));
  if (t < T.even) return 0;
  if (t < T.really) return WSLOW * (1 - ss(T.slow, T.mapE + .3, t));
  if (t < T.when) return W0 * ss(T.stopQ, T.stopQ + 1.2, t) * (1 + .9 * ss(T.moon, T.tides, t)) * (1 - .85 * ss(T.thousand, T.years, t));
  const u = (t - T.when) / G4len; return g4base(u) + A4 * bump4(u);
}
const DT = 1 / 600, NT = Math.ceil((DUR + 1) / DT) + 2, IW = new Float64Array(NT);
for (let k = 1; k < NT; k++) IW[k] = IW[k - 1] + (wRaw((k - 1) * DT) + wRaw(k * DT)) * DT / 2;
const Iat = t => { const x = clamp(t, 0, DUR + 1) / DT, k = Math.min(NT - 2, Math.floor(x)); return mix(IW[k], IW[k + 1], x - k); };
const theta = t => t < T.surf ? TH0 + Iat(t) : t < T.when ? THSTOP + Iat(t) - Iat(T.mapE + .3) : TH0 + Iat(t) - Iat(DUR);
// clouds relative to the ground: after the halt the air keeps going east, slowing over several seconds
function cloudRel(t) {
  if (t < T.surf) { if (t < T.halt) return 0; const tc = T.halt + 6 * (1 - Math.exp(-(t - T.halt) / 6)); return W0 * tc - (theta(t) - TH0) - W0 * 0; }
  if (t < T.when) return .006 * (t - T.even);
  return 0;
}
// G1 camera orbit follows the spin at half rate (so the ground still moves east on screen)
const alphaG1 = t => t < T.equator ? 0 : .5 * (theta(t) - theta(T.equator)) * ss(T.equator, T.equator + 1.5, t);
const PIN_LON = 0.30;   // 17° E on the equator: Republic of the Congo, well inland
const pinSlide = t => t < T.halt ? 0 : (W0 * 2.4 / 2) * (1 - (1 - clamp((t - T.halt) / 2.4)) ** 2);
// sun: world direction; it sweeps once around the stopped planet ("once a year") and returns
const SUN_AZ = 0.65, SUN_EL = 0.12;
const sunTurn = t => curve([[T.sun1, 0], [T.day1 + .2, .14], [T.night + .1, .5], [T.not2 - .1, 1]], t);
// ending: "the Sun comes up": the day-night line sweeps west across Africa (sun swings from behind the right limb back to the opening light)
const SUNRISE_OFF = .95;
const sunrise = t => t >= T.when ? SUNRISE_OFF * (1 - ss(T.comes, T.rememberE, t)) : 0;
// tide side view (from "rub", a cut): the sun sits 20° right of the camera so both water lobes and both friction bands are lit
const TIDE_SUN = t => t >= T.rub && t < T.each ? (BULGE_AZ - PI / 2 + .35) - SUN_AZ : 0;
const sunDir = t => { const a = SUN_AZ + (t >= T.even && t < T.when ? TAU * sunTurn(t) : 0) + sunrise(t) + TIDE_SUN(t); return V(Math.sin(a) * Math.cos(SUN_EL), Math.sin(SUN_EL), Math.cos(a) * Math.cos(SUN_EL)); };
// map: 0 = today, 1 = after the stop
// "remake the map": a brief preview of the new map on "remake", gone while the cutaway opens; the real drain starts on "slide"
// gone by "Spinning", so the bulge is shown on today's globe
// the preview grows from "remake", holds through "the map", then dissolves (mapA) while the cutaway opens: no snap back
const preview = t => t >= T.even && t < T.oceans ? .62 * ss(T.remake, T.mapE - .1, t) : 0;
const mapA = t => t >= T.spin2 && t < T.oceans ? 1 - ss(T.spin2 + .05, T.spin2 + .75, t) : 1;
// the drain starts on "oceans" (the word that names them) and keeps going through "slide ... toward the poles"
const drain = t => t < T.even || t >= T.when ? 0 : t < T.oceans ? preview(t) : curve([[T.oceans, 0], [T.poles2 + .5, .7], [T.eq3 + .4, 1], [T.really, 1], [T.not2 + .9, 0]], t);
const bulgeB = t => t >= T.spin2 && t < T.oceans ? BULGE_SHOWN * ss(T.bulge, T.bulge + 1.3, t) : 0;
const clipC = t => t >= T.spin2 && t < T.oceans ? 1.15 * (1 - ss(T.spin2 + .05, T.spin2 + .7, t)) : 50;
const tideH = t => t >= T.moon && t < T.aday ? .14 * ss(T.tides, T.tides + .8, t) * (1 - ss(T.each - .3, T.each, t)) : 0;
const tideGlow = t => t >= T.moon && t < T.each ? ss(T.rub, T.rub + .5, t) : 0;   // ends on the cut to the century shot
const ringP = t => t >= T.each && t < T.aday ? ss(T.day2, T.milli + .3, t) : 0;
const ringA = t => t >= T.each && t < T.aday ? ss(T.day2 - .1, T.day2 + .2, t) * (1 - ss(T.aday - .5, T.aday - .05, t)) : 0;
// Moon azimuth 1.2 rad: 32° from the sun's, so from behind the Moon both bodies are mostly sunlit (any phase is real)
const MDIR = V(Math.sin(1.2), 0, Math.cos(1.2)), MPOS = MDIR.clone().multiplyScalar(MOON_D);
const BULGE_AZ = Math.atan2(MDIR.x, MDIR.z) + .3;   // carried ahead of the Earth-Moon line by the turning Earth

// ---------------- shared GLSL ----------------
const NOISE = `
float hash3(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x), mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x), mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.03+vec3(1.7,9.2,3.1); a *= .5; } return s; }
vec3 lin(vec3 c){ return pow(max(c, vec3(0.)), vec3(2.2)); }
float sq(float x){ return x*x; }   // instead of pow(x, 2.), which is undefined for negative x (NaN blocks)
vec3 rotY(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
float cl(vec3 q){ vec3 w = q*2.3; w += .6*vec3(fbm(q*1.6), fbm(q*1.6+4.3), fbm(q*1.6+8.1)); float n = fbm(w*2.);
  float y = abs(q.y); float band = .16*exp(-sq(q.y/.1)) - .2*exp(-sq((y-.42)/.13)) + .1*exp(-sq((y-.75)/.15));
  return smoothstep(.55,.74, n + band); }
`;
const VS = `varying vec3 vL; varying vec3 vN; varying vec3 vW;
#include <clipping_planes_pars_vertex>
void main(){ vL = position; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal);
  vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;
#include <clipping_planes_vertex>
}`;

// ---------------- Earth map canvases (built once) ----------------
const MW = 2048, MH = 1024, px = (lon, lat) => [(lon + 180) / 360 * MW, (90 - lat) / 180 * MH];
const P = {
  africa: [-5.9,35.8,-9.8,31,-13,27.5,-17,21,-17.1,14.7,-15,11,-13,8.5,-11,6.5,-7.5,4.4,-2,4.8,2,6.3,5,5.8,6.5,4.3,8.7,4.5,9.7,2.5,9.3,-1,11.8,-4.5,13.2,-8.5,12.5,-13.5,11.8,-17,14.5,-22.5,16.5,-28.6,18.4,-34,20,-34.8,22.5,-34,25.6,-34,28,-32.6,30.9,-29.9,32.6,-26,35.5,-24,35.3,-21,36.8,-18,40.5,-15,40.4,-10.5,39.3,-6,40.6,-2.5,43.5,1.5,47,5,49.5,8.5,51.3,11.8,45,10.4,43.3,11.8,42.5,14.5,39,16,37.2,21,35.5,24,33.6,27.5,32.6,29.9,32.3,31.3,29.9,31.2,25,31.6,20,32,19,30.3,15.5,31.5,11,33.3,10.2,36.9,3,36.8,-2,35.1],
  sinai: [32.3,31.3,34.2,31.3,34.9,29.5,34.3,28,33.6,27.7,32.6,29.9],
  madagascar: [49.3,-12,50.5,-15.5,49.4,-18.5,47.1,-25,45,-25.4,43.6,-23,44.2,-19,44,-16.5,47,-15.5],
  eurasia: [-9,38.7,-9.5,43,-1.5,43.5,-1.2,46.3,-4.7,48.4,-1.6,49.6,1.8,50.9,4.5,52,8.5,53.5,8.2,56.7,10.6,57.7,10.2,56,10.9,54.4,14,54,18.5,54.6,21.2,55.5,21.5,57.3,23.5,59.3,28,59.7,30.3,60,25,60.2,21.5,61,21.5,63.2,25.2,65,22,65.8,19,63.5,17.2,61,18.8,59.5,16.5,57,14.3,55.5,12.9,55.6,11.8,58,10.6,59.3,8,58.1,5.6,58.9,5,61,5.2,62.5,8,63.4,10.6,64.6,13,66.5,15,68.3,18,69.6,21,70.2,25.8,71.1,28,71,31,70.2,33,69.2,40,67,41,66.5,44,68.5,55,68.3,60,69.7,68,68.5,73,72.5,80,73.3,87,75,100,77,105,77.5,113,74,130,71,140,72.5,150,71,160,69.6,170,70,180,69,180,65,177,62.5,170,60,163,59.8,162,56,156.7,51,156,57.8,150,59.5,142,59,137.5,54,141.3,53,140.5,48.5,135,43.5,131,42.6,129.5,40.5,129.4,36,126.5,34.5,126.2,37.7,124.8,39.6,121.5,40.8,118,39,119.2,37,122.5,37,120.3,36,120.9,32,121.9,30.9,121.5,28.5,119.6,26,117,23.5,113.5,22.2,110.4,21,108,21.5,106.5,20,105.8,18.7,108.8,15.5,109.2,11.5,105.2,8.6,104.8,10.4,102.5,12.2,100.3,13.4,99.2,10,100.5,7.2,103.4,4,103.9,1.4,101.3,2.8,98.3,8,98.6,13.5,97.7,16.5,94.3,16,94.2,19.8,91.8,22.4,89,21.8,86.9,21.4,85,19.6,82.2,16.6,80.2,13.3,79.8,10.3,77.5,8.1,76.3,9.9,74.8,12.9,73.4,16,72.8,19,72.6,21.4,70,22.5,68.4,23.7,66.6,25.4,61.6,25.2,57.3,25.8,56.4,27.1,54.6,26.6,51.4,27.9,50.1,30.2,48,30,48.5,28.5,50.2,26.4,51.6,24.2,54.5,24.3,56.1,26.1,56.4,24.9,58.8,23.5,59.8,22.4,57.8,19,55.4,17.5,52.2,15.6,48.7,14,45,12.8,43.3,12.7,42.7,16.4,39.2,21.5,38.5,24,35,28,34.9,29.5,34.2,31.3,35.1,32.9,35.9,35.4,36.2,36.6,34.5,36.8,32.5,36.1,30.5,36.3,28.2,36.7,26.3,38.3,26.2,40.1,23,40.4,23.5,38,22,36.5,21.1,37.8,20,39.6,19.4,41.8,16,43.5,13.6,45.6,12.3,44.5,14,42.3,16.2,41.3,18.5,40.1,16.5,38.4,15.7,38,15.6,40,13,41.2,11,42.4,10.3,43.8,8.8,44.4,7,43.6,4.6,43.5,3.1,43,3.2,41.9,0.9,41,-0.3,39.4,0.2,38.8,-0.7,37.6,-2.1,36.7,-4.4,36.7,-5.6,36,-6.3,36.8,-7.4,37.2,-8.9,37,-8.8,38.5],
  uk: [-5.7,50.1,1.4,51.2,1.7,52.7,0,53.5,-1.5,55.5,-2,57.5,-3.5,58.6,-5,58.6,-6.2,57,-5.6,55.3,-4.9,54.7,-3,53.9,-4.6,53.3,-4.2,52.3,-5.3,51.8,-3,51.4],
  ireland: [-6,52.2,-6.2,54,-5.5,54.6,-7.2,55.3,-8.5,54.5,-10,53.5,-10.3,51.8,-8,51.6],
  iceland: [-22,64,-24,65.5,-22,66.4,-16,66.5,-13.6,65,-15,64.3,-18.7,63.4],
  greenland: [-44,60,-50,62,-53.5,66.5,-54,70,-58,75.5,-68,77,-72,78.5,-62,81.5,-40,83.5,-20,82,-18,80,-19,77,-22,73.5,-22,70.5,-26,68.5,-32,68,-38,65.6,-41,63],
  namerica: [-77.5,8.3,-79.5,9.5,-81.5,8.8,-83.5,10.5,-83.3,15,-86,15.9,-88.2,15.8,-88.2,18.5,-87,21.5,-90.4,21,-91,19,-94.5,18.2,-97.3,21,-97.6,25.8,-97,27.8,-94,29.7,-90,29.2,-89,30.3,-85,29.7,-83,29,-82.6,27.5,-81.1,25.2,-80,26.8,-81.4,30.5,-80.9,32.1,-77.9,34,-75.5,35.3,-76.3,37,-75.9,38.5,-74,40.6,-71,41.5,-70,41.8,-70.6,43,-67,44.8,-64.5,45.4,-66,43.8,-63.5,44.6,-60,45.9,-64.5,48.9,-66.5,50.2,-60,50.2,-56,52,-56,53.7,-60,55.2,-61.8,56.3,-64.5,60.2,-69,62.5,-78,62.5,-82,66,-90,68.5,-95,68,-108,68,-115,68.8,-125,69.5,-135,69.5,-141,69.6,-156.5,71.3,-162,70,-166,68.5,-162,66,-168,65.5,-161,64,-165,62,-164,60,-158,58.7,-157,57,-162,55,-155,57.3,-152,59.5,-150,61,-146,60.6,-140,59.8,-136,58.3,-133,55,-130,54.5,-128,51,-124.5,48.4,-124,46,-124.5,42.5,-123.8,39.5,-122.4,37.5,-120.6,34.5,-117.2,32.6,-116,30.5,-114,27.5,-112,25,-109.9,22.9,-111.5,24.5,-112.5,28,-114.8,31.7,-112.5,29.5,-109,25.5,-105.5,21,-105.5,19.5,-101,17.3,-96,15.7,-94,16,-92.2,14.5,-89,13.4,-87.5,13,-85.7,11.1,-85.5,9.5,-83.7,8.6,-80.2,7.3,-78.2,8.3],
  arctic: [-120,72,-100,72,-85,70,-75,70,-62,67,-65,72,-75,78,-90,81,-110,78,-123,75],
  cuba: [-84.9,21.9,-80,23.1,-74.2,20.2,-77.7,19.9,-82,22.7],
  hispaniola: [-74.4,18.5,-68.4,18.6,-69.9,19.8,-72.8,19.9],
  samerica: [-77.5,8.3,-75.6,10.6,-72,12.3,-68,10.6,-63,10.7,-60.7,8.5,-57,6,-52,5,-50,1.8,-48.5,-1,-44,-2.5,-40,-2.8,-35.2,-5.5,-35,-9,-37,-12.5,-39,-17.5,-40,-20.5,-41.5,-22.5,-44.5,-23.2,-48.5,-26,-48.6,-28.5,-51,-31,-53.4,-33.7,-55,-35,-58,-34.5,-57,-36.5,-57.6,-38.2,-62,-39,-62.2,-41,-65,-41,-64,-43,-65.5,-45,-67.5,-46.4,-66,-48,-69,-50.5,-68.4,-52.3,-69.5,-55,-71,-54,-74.5,-52,-75.5,-48,-74,-44,-73.5,-41,-73.5,-37,-71.6,-33,-71.4,-28,-70.4,-23,-70.2,-18.5,-72.5,-16.5,-76.2,-13.7,-78.5,-9.5,-81.2,-6,-80.3,-3.3,-80.9,-1,-80,0.9,-78.8,1.8,-77.4,4,-77.4,6.5,-77.9,7.3],
  australia: [113.5,-22,114,-26.5,115,-30,115,-34,118,-35,123.5,-33.9,126,-32.3,131,-31.5,134,-32.8,137.6,-35.6,138,-34,138.5,-35.6,140,-38,143.5,-38.8,146.4,-39.1,150,-37.5,151.3,-33.8,153.6,-28.6,153,-25.2,150.8,-22.6,149,-20.5,146.3,-18.9,145.3,-15,143.5,-14,142.5,-10.7,141.6,-12.9,141.5,-16.5,140.7,-17.5,139.3,-17.3,136.7,-15.8,136,-12.2,132.6,-11.5,130.2,-12.6,129.4,-14.9,126.8,-13.8,124.5,-16.4,122.2,-18,121,-19.6,116.8,-20.6],
  sumatra: [95.3,5.5,98,4,104.2,-1.5,106,-3.2,105.8,-5.8,102,-4,97.5,1.5],
  borneo: [109,1.5,110,-2.9,114.5,-4,116.5,-2.5,119,1,117.9,4.2,117,7,113.5,4,111,1.8],
  java: [105.2,-6.8,114.6,-8.7,114.4,-7.7,106,-5.9],
  guinea: [131,-1.5,134,-0.8,141,-2.6,145.7,-5.4,147.6,-6.1,150.5,-10.5,147,-10.1,144,-7.8,141,-9.1,138,-8.3,137.5,-5,132,-4],
  sulawesi: [119,-5.5,120.5,-2,121,1,125,1.5,121.5,-1,123,-5.5],
  philippines: [120,18.5,122.5,18,124,12.5,126.5,7,125,5.8,122,7,121.7,13],
  japan: [130,31.2,131.5,33.5,135,33.6,140,35,141,38.3,142,40.5,141.4,41.5,140,40.5,139.8,38,136.8,37.2,133,35.5,130.8,34.3],
  hokkaido: [140,42,141.3,45.4,145.5,43.3,143,42],
  srilanka: [79.8,8,81.9,7.5,80.2,9.8], taiwan: [120.2,22.5,121.9,25,121,25,120,23.5],
  nz: [172.7,-34.4,178.5,-37.7,176.9,-39.6,174.8,-41.3,174.6,-39.8,172.8,-40.5,170.5,-43.8,166.5,-46,169,-46.6,171.2,-44.4,173.9,-42,174.3,-41.5],
  svalbard: [11,78,16,76.5,22,77.5,27,80,18,80.5], nzemlya: [52,71,58,70.5,60,73,69,77,62,76.5,55,74],
  antarctica: [-180,-77,-150,-76,-120,-73.5,-100,-73,-75,-72,-68,-70,-63,-66,-57.5,-63.3,-59,-64.5,-61,-68,-61,-72,-50,-77,-45,-78,-30,-77,-20,-73,-10,-71,0,-70,20,-70,40,-69,55,-67,70,-68,80,-67,100,-66,120,-66.5,140,-66.5,160,-69.5,170,-72,180,-77,180,-90,-180,-90],
};
const SEAS = { black: [28,41.2,29,41.2,33,42,36,41.7,41.5,41.5,41.6,42.5,39,44.5,37,45.2,35,45,33.5,44.5,33,45.8,30.6,46.5,29.7,45.3,28.6,43.5,28,42],
  caspian: [47,44.8,51.2,47,53.5,45.5,51,44.5,53,41.6,54,37.4,50.4,37.2,49.1,38.5,49.5,40.3,47.5,42.9],
  hudson: [-95,59,-93,57,-85,55.3,-80,51.5,-79,55,-77,58,-78,62.5,-84,63,-89,64,-94,61] };
const DRY = [[10,23,26,8],[-8,22,10,7],[30,22,8,7],[46,22,10,7],[20,-24,7,6],[56,31,8,4],[71,27,4,3],[95,41,18,5],[128,-25,15,8],[-112,34,7,5],[-69,-24,3,6],[-68,-44,4,5],[45,8,5,4],[60,46,14,5]];
const FOREST = [[20,0,10,5],[-62,-5,14,8],[105,5,12,10],[90,60,60,6],[-100,55,30,6],[15,50,15,6],[-48,-20,6,6]];
function layer(fn) { const c = mk(MW, MH), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, MW, MH); fn(g); return g.getImageData(0, 0, MW, MH).data; }
const poly = (g, a) => { g.beginPath(); for (let i = 0; i < a.length; i += 2) { const [x, y] = px(a[i], a[i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.fill(); };
const ell = (g, [lo, la, rx, ry]) => { const [x, y] = px(lo, la); g.beginPath(); g.ellipse(x, y, rx / 360 * MW, ry / 180 * MH, 0, 0, TAU); g.fill(); };
const landDraw = g => { g.fillStyle = '#fff'; Object.values(P).forEach(a => poly(g, a)); g.fillStyle = '#000'; Object.values(SEAS).forEach(a => poly(g, a)); };
const L1 = layer(g => { g.filter = 'blur(1.5px)'; landDraw(g); });
const L2 = layer(g => { g.filter = 'blur(14px)'; g.fillStyle = '#fff'; DRY.forEach(e => ell(g, e)); });
const L3 = layer(g => { g.filter = 'blur(7px)'; g.fillStyle = '#fff'; poly(g, P.greenland); poly(g, P.antarctica); poly(g, P.svalbard); });
const L4 = layer(g => { g.filter = 'blur(16px)'; landDraw(g); });
const L5 = layer(g => { g.filter = 'blur(14px)'; g.fillStyle = '#fff'; FOREST.forEach(e => ell(g, e)); });
function dataTex(r, gch, b) { const c = mk(MW, MH), g = c.getContext('2d'), im = g.createImageData(MW, MH);
  for (let i = 0; i < im.data.length; i += 4) { im.data[i] = r[i]; im.data[i + 1] = gch ? gch[i] : 0; im.data[i + 2] = b ? b[i] : 0; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); const t = tex(c, false); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; }
const texA = dataTex(L1, L2, L3), texB = dataTex(L4, L5, null);

// ---------------- globe scene ----------------
const GS = new THREE.Scene();
const earthG = new THREE.Group(); GS.add(earthG);
const clipPlane = new THREE.Plane(V(0, 0, -1), 50);
const U = { tA: { value: texA }, tB: { value: texB }, sunDir: { value: V(0, 0, 1) }, landL: { value: -10 }, floodH: { value: 100 }, cRel: { value: 0 }, tg: { value: 0 }, uT: { value: 0 }, tideAx: { value: V(1, 0, 0) }, mapA: { value: 1 } };
const earthMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, clipping: true, side: THREE.DoubleSide, fragmentShader: `
uniform sampler2D tA; uniform sampler2D tB; uniform vec3 sunDir; uniform float landL, floodH, cRel, tg, uT, mapA; uniform vec3 tideAx;
varying vec3 vL; varying vec3 vN; varying vec3 vW;
#include <clipping_planes_pars_fragment>
${NOISE}
void main(){
#include <clipping_planes_fragment>
  if(!gl_FrontFacing){ gl_FragColor = vec4(lin(vec3(.3,.07,.02)),1.); return; }
  vec3 p = normalize(vL);
  float lat = asin(clamp(p.y,-1.,1.)), lon = atan(p.x,p.z);
  vec2 uv = vec2(lon/6.2831853+.5, .5+lat/3.1415927);
  vec4 A = texture2D(tA, uv), B = texture2D(tB, uv);
  float n1 = fbm(p*5.), n2 = fbm(p*24.+3.), n3 = fbm(p*70.);
  float land0 = smoothstep(.44,.56, A.r + (n2-.5)*.28);
  float latD = abs(lat)*57.29578, e1 = (n1-.5)*16.;
  float newL = (1.-smoothstep(landL-1., landL+1., latD+e1))*mapA;
  float fl = smoothstep(floodH-1., floodH+1., latD+e1)*mapA;
  float keep = land0*(1.-fl), land = max(keep, newL), expo = clamp(land-keep,0.,1.);
  vec3 green = lin(vec3(.42,.47,.22)), forest = lin(vec3(.14,.27,.10)), dry = lin(vec3(.86,.70,.46)), tundra = lin(vec3(.44,.42,.33)), ice = lin(vec3(.94,.96,.98));
  vec3 lc = mix(green, forest, B.g);
  lc = mix(lc, dry, A.g);
  lc = mix(lc, tundra, smoothstep(52.,66.,latD)*(1.-A.g));
  lc *= .72 + .56*n3*(.6+.4*n2);
  // ice sheet: soft, noisy edge and faint crevasse shading, so the coarse Greenland outline never shows as a hard white shape
  float iceK = smoothstep(.3,.95, A.b + (n2-.5)*.7 + (n1-.5)*.35);
  vec3 iceC = mix(lin(vec3(.78,.82,.86)), ice, smoothstep(.3,.7,n1)) * (.82+.18*n3);
  lc = mix(lc, iceC, max(iceK*.8, smoothstep(74.,82.,latD+e1*.4)));
  vec3 fl1 = mix(lin(vec3(.50,.37,.24)), lin(vec3(.68,.55,.40)), n2);
  fl1 = mix(fl1, lin(vec3(.33,.25,.18)), smoothstep(.55,.75,n1)) * (.78+.44*n3);
  lc = mix(lc, fl1, expo);
  vec3 deep = lin(vec3(.02,.10,.26)), shal = lin(vec3(.05,.34,.48));
  float sh = B.r*(1.-fl)*.8 + (1.-smoothstep(landL, landL+8., latD))*step(0.,landL)*.6;
  vec3 wc = mix(deep, shal, clamp(sh,0.,1.)) * (.88+.24*n2);
  vec3 base = mix(wc, lc, land);
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  float d = dot(N, sunDir), lit = max(d,0.);
  float c = cl(rotY(p, -cRel));
  vec3 col = base * (lit*1.75*(1.-.45*c) + .006) + (1.-smoothstep(-.1,.1,d))*(lin(vec3(.05,.08,.16))*(.6+.8*c));
  vec3 Hh = normalize(sunDir+V);
  col += (1.-land)*pow(max(dot(N,Hh),0.),260.)*vec3(1.,.85,.65)*.3*smoothstep(0.,.2,d)*(1.-c);
  col += base*vec3(.9,.35,.1)*exp(-sq(d/.06))*.12;
  // night side: faint land under starlight and warm city lights on today's coasts, so the dark side still reads as Earth
  float night = 1.-smoothstep(-.12,.04,d);
  float town = smoothstep(.6,.76, fbm(p*110.+7.)) * smoothstep(.42,.64, fbm(p*7.+2.));
  col += night*(land*lin(vec3(.2,.18,.14))*.3 + lin(vec3(1.,.72,.38))*3.*keep*(1.-.85*A.g)*(1.-A.b)*(1.-smoothstep(58.,70.,latD))*town*(1.-.7*c));
  float fr = pow(clamp(1.-dot(N,V),0.,1.),2.5);
  col = mix(col, lin(vec3(.35,.6,1.))*smoothstep(-.2,.5,d)*1.1, fr*.55);
  vec3 Wd = normalize(vW);
  // tidal friction: on the seafloor under the flank of the tide bulge, strongest in shallow seas near coasts
  // masked by the blurred land layer (no island-shaped holes), kept off the poles, dimmed on the night side
  float sea = 1.-smoothstep(.35,.65,B.r*1.15);
  float band = exp(-sq((abs(dot(Wd,tideAx))-.74)/.075))*(1.-smoothstep(.62,.85,abs(p.y)));
  float m = sea*band*(.3+.7*smoothstep(-.15,.35,d));
  float streak = .45+.85*smoothstep(.35,.75,fbm(vec3(p.x*9., p.y*38., p.z*9.)+vec3(uT*.9,0.,uT*.4)));
  col = mix(col, col*.55, tg*m*.6) + lin(vec3(1.,.62,.22))*2.2*tg*m*streak;
  gl_FragColor = vec4(col,1.);
}` });
earthMat.clippingPlanes = [clipPlane];
const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 256, 128), earthMat); earthG.add(earth);
const cloudMat = new THREE.ShaderMaterial({ uniforms: { sunDir: U.sunDir }, vertexShader: VS, clipping: true, transparent: true, depthWrite: false, fragmentShader: `
uniform vec3 sunDir; varying vec3 vL; varying vec3 vN; varying vec3 vW;
#include <clipping_planes_pars_fragment>
${NOISE}
void main(){
#include <clipping_planes_fragment>
  float c = cl(normalize(vL)); float d = dot(normalize(vN), sunDir);
  vec3 col = vec3(1.)*(max(d,0.)*1.6 + .01) + vec3(.9,.4,.15)*exp(-sq(d/.08))*.25;
  gl_FragColor = vec4(col, c*.93);
}` });
cloudMat.clippingPlanes = [clipPlane];
const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.012, 192, 96), cloudMat); earthG.add(clouds);
const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.06, 128, 64), new THREE.ShaderMaterial({ uniforms: { sunDir: U.sunDir }, vertexShader: VS, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fragmentShader: `
uniform vec3 sunDir; varying vec3 vL; varying vec3 vN; varying vec3 vW;
void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float k = dot(N,V);
  float f = pow(smoothstep(0., -.34, k), 1.6); float day = smoothstep(-.35,.45, dot(N, sunDir));
  gl_FragColor = vec4(pow(vec3(.32,.6,1.),vec3(2.2))*1.7*f*(.08+day), 1.); }` }));
earthG.add(atmo);
const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe14d').multiplyScalar(1.6), transparent: true, opacity: 0, depthWrite: false });
ringMat.clippingPlanes = [clipPlane];
const eqRing = new THREE.Mesh(new THREE.TorusGeometry(1.004, .0035, 8, 360), ringMat); eqRing.rotation.x = PI / 2; earthG.add(eqRing);
// "you": a marker on the equator
const pinMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe14d').multiplyScalar(2), transparent: true, opacity: 0 });
const pin = new THREE.Mesh(new THREE.SphereGeometry(.011, 16, 8), pinMat); earthG.add(pin);
const pinGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ffd84a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); pinGlow.scale.set(.07, .07, 1); earthG.add(pinGlow);
// speed markers: three glowing points fixed to the ground on the equator, with short trails on their west side ("races east")
const dotMats = [];
for (const lon of [-.3, 0, .62]) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#fff2a0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.set(.13, .13, 1); s.position.copy(lonLat(lon, 0, 1.018));
  const arc = new (class extends THREE.Curve { getPoint(u, o = new THREE.Vector3()) { return o.copy(lonLat(lon - .17 * (1 - u), 0, 1.018)); } })();
  const tm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff9a2e').multiplyScalar(1.3), transparent: true, opacity: 0, depthWrite: false });
  earthG.add(s, new THREE.Mesh(new THREE.TubeGeometry(arc, 24, .013, 6, false), tm)); dotMats.push(s.material, tm); }
const DOT_LONS = [-.3, 0, .62];
// cut face of the cutaway: hot interior, no layer claims
const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 128), new THREE.ShaderMaterial({ uniforms: { uT: U.uT }, vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `
uniform float uT; varying vec2 vU; ${NOISE}
void main(){ float r = length(vU-.5)*2.; float n = fbm(vec3(vU*7., uT*.15)), n2 = fbm(vec3(vU*30., 2.));
  vec3 c = mix(vec3(2.,1.3,.5), pow(vec3(1.,.5,.1),vec3(2.2))*1.8, smoothstep(.0,.3,r));
  c = mix(c, pow(vec3(.62,.15,.04),vec3(2.2))*1.5, smoothstep(.42,.93,r));
  c *= .75 + .5*n; c = mix(c, pow(vec3(.38,.27,.2),vec3(2.2))*(.7+.6*n2), smoothstep(.972,.982,r));
  gl_FragColor = vec4(c,1.); }` }));
disc.visible = false; GS.add(disc);
// tide bulge: a broad water shell, stretched along an axis carried ahead of the Moon by the turning Earth (height exaggerated)
// seen nearly end-on from beside the Moon, so it reads by its lighter water cap and a bright rim where it meets the open sea
const tide = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), new THREE.ShaderMaterial({ uniforms: { sunDir: U.sunDir, a: { value: 0 }, rot: { value: 0 }, tA: U.tA }, vertexShader: VS, transparent: true, depthWrite: false, fragmentShader: `
uniform vec3 sunDir; uniform float a, rot; uniform sampler2D tA; varying vec3 vL; varying vec3 vN; varying vec3 vW; ${NOISE}
void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float x = abs(normalize(vL).x);
  // opacity follows the water's thickness (largest under and opposite the Moon); a bright edge where the shell stands past the limb
  float th = smoothstep(.2,.95,x*x), fr = clamp(1.-abs(dot(N,V)),0.,1.); fr = fr*fr;
  float d = max(dot(N,sunDir),0.), w = .25+.75*smoothstep(-.1,.4,dot(N,sunDir));
  vec3 col = lin(vec3(.32,.78,1.))*(d*1.7+.12) + vec3(1.,.95,.85)*pow(max(dot(N,normalize(sunDir+V)),0.),60.)*.6*th;
  col += lin(vec3(.8,.97,1.))*fr*th*(d*1.5+.2);
  gl_FragColor = vec4(col, a*w*clamp(.04 + .3*th + .8*fr*th, 0., .9)); }` }));
tide.visible = false; GS.add(tide);
// Moon
const moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 96, 48), new THREE.ShaderMaterial({ uniforms: { sunDir: U.sunDir, mb: { value: 1 } }, vertexShader: VS, fragmentShader: `
uniform vec3 sunDir; uniform float mb; varying vec3 vL; varying vec3 vN; varying vec3 vW; ${NOISE}
void main(){ vec3 p = normalize(vL); float m = smoothstep(.48,.62, fbm(p*2.2+1.)); float cr = fbm(p*16.), cr2 = fbm(p*48.);
  vec3 c = mix(lin(vec3(.66,.64,.6)), lin(vec3(.3,.29,.29)), m) * (.75+.35*cr+.2*cr2);
  float d = max(dot(normalize(vN), sunDir),0.); gl_FragColor = vec4(c*(d*2.+.01)*mb,1.); }` }));
moon.position.copy(MPOS); GS.add(moon);
// day ring: one full turn traced around the equator
const ringCurve = new (class extends THREE.Curve { getPoint(u, o = new THREE.Vector3()) { return o.set(Math.sin(u * TAU) * 1.075, 0, Math.cos(u * TAU) * 1.075); } })();
const dayRing = new THREE.Mesh(new THREE.TubeGeometry(ringCurve, 360, .014, 8, false), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe14d').multiplyScalar(1.8), transparent: true, opacity: 0, depthWrite: false }));
GS.add(dayRing);
const ringHead = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color: '#ffe680', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); ringHead.scale.set(.12, .12, 1); GS.add(ringHead);
// space: deep blue gradient, a faint Milky Way band and stars, all at "infinity"
const space = new THREE.Group(); GS.add(space);
space.add(new THREE.Mesh(new THREE.SphereGeometry(330, 64, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `
varying vec3 vD; ${NOISE}
void main(){ vec3 d = normalize(vD); vec3 ax = normalize(vec3(.35,.8,-.45)); float b = exp(-sq(dot(d,ax)/.22));
  float n = fbm(d*5.), n2 = fbm(d*14.+2.);
  vec3 c = lin(vec3(.035,.05,.11)) + lin(vec3(.10,.10,.16))*b*(.45+.9*n)*(.6+.6*n2) + lin(vec3(.12,.06,.14))*b*smoothstep(.55,.8,n2)*.6;
  gl_FragColor = vec4(c,1.); }` })));
{ const n = 2600, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), r = rng(5);
  for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u); pos.set([310 * s * Math.cos(a), 310 * u, 310 * s * Math.sin(a)], i * 3); const k = .25 + .75 * r() ** 3, w = r(); col.set([k * (w > .8 ? 1 : .85), k * .9, k * (w < .2 ? .75 : 1)], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  space.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, depthWrite: false }))); }

// ---------------- the ground at the equator (1 = 1 m; x = east, -z = north, y = up) ----------------
const SS = new THREE.Scene();
const SUN_S = V(-.62, .52, .3).normalize();   // lower, from the west: long shadows fall east across the ground
SS.fog = new THREE.Fog(0xcbd6dc, 150, 2600);
const sunL = new THREE.DirectionalLight('#ffe4bf', 3.4); sunL.castShadow = true; sunL.shadow.mapSize.set(2048, 2048);
Object.assign(sunL.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 420 }); sunL.shadow.bias = -.0006;
sunL.target.position.set(0, 0, -28); sunL.position.copy(sunL.target.position).addScaledVector(SUN_S, 180); SS.add(sunL, sunL.target);
SS.add(new THREE.HemisphereLight('#c4d8f2', '#6b5534', 1.15));
const skyU = { sunD: { value: SUN_S }, shift: { value: 0 }, dust: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 64, 32), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `
uniform vec3 sunD; uniform float shift, dust; varying vec3 vD; ${NOISE}
void main(){ vec3 d = normalize(vD); float h = max(d.y,0.);
  vec3 c = mix(lin(vec3(.82,.87,.9)), lin(vec3(.22,.45,.78)), pow(h,.5));
  float s = max(dot(d,sunD),0.); c += lin(vec3(1.,.9,.7))*(pow(s,800.)*30. + pow(s,10.)*.3);
  if(d.y > 0.){ vec2 uv = d.xz/(d.y+.05)*.9 + vec2(-shift*.9, 0.); float n = fbm(vec3(uv*.8, 1.3)), n2 = fbm(vec3(uv*2.4, 4.));
    float cov = smoothstep(.5,.7,n); vec3 cc = mix(lin(vec3(.66,.69,.74)), vec3(1.25), smoothstep(.4,.8,n2));
    c = mix(c, cc, cov*smoothstep(0.,.1,d.y)*.95); }
  c = mix(c, lin(vec3(.74,.6,.44)), dust*(1.-pow(h,.7))*.92);
  gl_FragColor = vec4(c,1.); }` }));
sky.scale.setScalar(2.4); sky.renderOrder = -1; SS.add(sky);
// value noise in JS for the terrain
const VN = (() => { const R = new Float32Array(256 * 256), r = rng(11); for (let i = 0; i < R.length; i++) R[i] = r();
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, h = (a, b) => R[(a & 255) * 256 + (b & 255)], u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return mix(mix(h(xi, yi), h(xi + 1, yi), u), mix(h(xi, yi + 1), h(xi + 1, yi + 1), u), v); }; })();
const fbm2 = (x, y) => { let s = 0, a = .5; for (let i = 0; i < 5; i++) { s += a * VN(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; a *= .5; } return s; };
// ground: the grid is packed near the camera (about 0.4 m spacing there, coarse far away), so soil patches, bare earth and
// small bumps can be shaped close up and catch the low sun
{ const g = new THREE.PlaneGeometry(2, 2, 320, 320); g.rotateX(-PI / 2); const p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const warp = u => Math.sign(u) * (2500 * Math.abs(u) ** 3 + 60 * Math.abs(u));
  const C0 = new THREE.Color('#b29a5e'), C1 = new THREE.Color('#75803b'), C2 = new THREE.Color('#9e6741'), C3 = new THREE.Color('#6e5236'), C4 = new THREE.Color('#d2bd8a');
  for (let i = 0; i < p.count; i++) { const x = warp(p.getX(i)), z = warp(p.getZ(i)), dd = Math.hypot(x, z - 6), n = fbm2(x / 90, z / 90), m = fbm2(x / 18 + 40, z / 18), q = fbm2(x / 4 + 7, z / 4 - 3), qq = fbm2(x / 1.3 + 3, z / 1.3 + 9);
    p.setXYZ(i, x, (n - .5) * 6 * ss(60, 400, dd) + (m - .5) * .6 + (q - .5) * .22 * (1 - ss(40, 140, dd)), z); uv.setXY(i, x / 5000 + .5, z / 5000 + .5);
    c.copy(C0).lerp(C1, ss(.45, .7, n) * .8).lerp(C2, ss(.55, .72, m) * .7).lerp(C3, ss(.58, .74, q) * .55).lerp(C4, ss(.6, .8, qq) * .35); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  // texture: straw blades of several tints, soil specks and pale pebbles (7 m tile)
  const tc = mk(1024, 1024), tg = tc.getContext('2d'), r = rng(3); tg.fillStyle = '#c4b896'; tg.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 2600; i++) { tg.fillStyle = r() < .5 ? 'rgba(110,80,50,.28)' : 'rgba(70,55,35,.3)'; tg.beginPath(); tg.ellipse(r() * 1024, r() * 1024, 2 + r() * 9, 1.5 + r() * 6, r() * 3, 0, TAU); tg.fill(); }
  for (let i = 0; i < 52000; i++) { const x = r() * 1024, y = r() * 1024, l = 5 + r() * 16, k = r(); tg.strokeStyle = k < .3 ? 'rgba(125,98,52,.4)' : k < .6 ? 'rgba(235,214,158,.4)' : k < .85 ? 'rgba(92,100,44,.38)' : 'rgba(60,46,30,.35)'; tg.lineWidth = 1 + r() * 1.8; tg.beginPath(); tg.moveTo(x, y); tg.lineTo(x + (r() - .5) * 6, y - l); tg.stroke(); }
  for (let i = 0; i < 900; i++) { const x = r() * 1024, y = r() * 1024, s = 1.5 + r() * 3.5; tg.fillStyle = 'rgba(60,50,40,.35)'; tg.beginPath(); tg.arc(x + 1.5, y + 1.5, s, 0, TAU); tg.fill(); tg.fillStyle = `rgba(${200 + r() * 40 | 0},${190 + r() * 30 | 0},${170 + r() * 30 | 0},.8)`; tg.beginPath(); tg.arc(x, y, s, 0, TAU); tg.fill(); }
  const gt = tex(tc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(700, 700); gt.anisotropy = 8;
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: gt, roughness: 1 })); ground.receiveShadow = true; SS.add(ground); }
// far hills
for (const [R, hMin, hMax, colr, seed] of [[1900, 40, 230, '#7d8ea0', 1], [1150, 15, 90, '#6f7a62', 2]]) {
  const g = new THREE.CylinderGeometry(R, R, 1, 720, 1, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); if (p.getY(i) > 0) p.setY(i, hMin + (hMax - hMin) * fbm2(a * 6 + seed * 10, seed)); else p.setY(i, -5); }
  g.computeVertexNormals(); SS.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: colr, roughness: 1, side: THREE.DoubleSide }))); }
// acacia trees (flat crowns on forked trunks), rooted: they bend east in the wind
const barkM = new THREE.MeshStandardMaterial({ color: '#4a3a2a', roughness: .95 }), leafM = new THREE.MeshStandardMaterial({ color: '#4f6c2b', roughness: .85 }), leafM2 = new THREE.MeshStandardMaterial({ color: '#6b7a34', roughness: .9 });
const crownGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, r = rng(9); for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)); v.multiplyScalar(.85 + .28 * VN(v.x * 1.6 + 5, v.z * 1.6 + v.y * 1.2) + .05 * VN(v.x * 7, v.z * 7 + v.y * 5)); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; })();
const trees = [];
{ const r = rng(21);
  // the ground camera looks north, so east is to the right of the frame
  const spots = [[-7, -24, 1.2], [9, -36, 1.3], [-17, -56, 1.1], [22, -70, 1.4], [3, -100, 1.2], [-34, -125, 1.3], [40, -140, 1.2], [-60, -190, 1.4], [70, -220, 1.3], [-5, -250, 1.2], [110, -300, 1.5], [-110, -320, 1.3], [30, -30, 1.2], [-28, -38, 1.1], [55, -95, 1.2], [150, -200, 1.3]];
  for (const [x, z, s] of spots) { const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.13, .24, 3.2, 7), barkM); trunk.position.y = 1.6; trunk.rotation.z = (r() - .5) * .15; t.add(trunk);
    for (const sgn of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.06, .11, 2.2, 6), barkM); b.position.set(sgn * .55, 3.6, (r() - .5) * .4); b.rotation.z = -sgn * .55; t.add(b); }
    for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(crownGeo, leafM); c.position.set((r() - .5) * 2.6, 4.5 + r() * .5, (r() - .5) * 2.2); c.scale.set(1.5 + r() * .8, .42 + r() * .15, 1.3 + r() * .7); c.castShadow = true; t.add(c); }
    trunk.castShadow = true; t.userData.ph = r() * 10; SS.add(t); trees.push(t); }
  // low bushes (rooted, they bend with the trees)
  for (let i = 0; i < 46; i++) { const b = new THREE.Group(), x = -45 + r() * 130, z = -16 - r() ** 1.2 * 150; b.position.set(x, 0, z); b.scale.setScalar(.35 + r() * .45);
    for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(crownGeo, k ? leafM2 : leafM); c.position.set((r() - .5) * 1.4, .45 + r() * .2, (r() - .5) * 1.2); c.scale.set(.8 + r() * .5, .5 + r() * .25, .7 + r() * .5); c.castShadow = true; b.add(c); }
    b.userData.ph = r() * 10; SS.add(b); trees.push(b); }
  // termite mounds: fixed earth towers of red-brown soil (they do not move)
  const moundM = new THREE.MeshStandardMaterial({ color: '#9a5d3c', roughness: 1 });
  for (const [x, z, s] of [[16, -26, 1], [-22, -64, 1.2], [38, -82, 1.1], [-12, -150, 1.3], [64, -48, .9], [-40, -30, .8]]) {
    const g = new THREE.ConeGeometry(1, 3.2, 12, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + .25 * (VN(p.getX(i) * 3 + x, y * 2 + z) - .5) + .35 * ss(.9, 1.6, -y); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    g.translate(0, 1.5, 0); g.computeVertexNormals(); const m = new THREE.Mesh(g, moundM); m.position.set(x, 0, z); m.scale.set(s, s * (1 + .3 * VN(x, z)), s); m.castShadow = m.receiveShadow = true; SS.add(m); } }
// grass tufts
const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(.026, .42, 3).translate(0, .21, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), 6500);
const grassD = []; { const r = rng(31), c = new THREE.Color(); for (let i = 0; i < grass.count; i++) { const cl = i % 5 ? grassD[i - (i % 5)] : null;   // clumps of five blades
    const x = cl ? cl[0] + (r() - .5) * .35 : -28 + r() * 70, z = cl ? cl[1] + (r() - .5) * .35 : 6 - r() ** 1.3 * 66; grassD.push([x, z, .6 + r() * .9, r() * 6]); c.set(r() < .5 ? '#b8a360' : '#8d9446').multiplyScalar(.8 + r() * .4); grass.setColorAt(i, c); } }
SS.add(grass);
// loose debris: stones streaming east from the west, low, skipping on the ground (they launched at the halt; speed below the old 465 m/s)
const rockGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)); v.multiplyScalar(.75 + .45 * VN(v.x * 2 + 9, v.y * 2 + v.z * 3)); p.setXYZ(i, v.x, v.y * .75, v.z); } g.computeVertexNormals(); return g; })();
// NR_NEAR stones fly close to the camera, 0.6-2.2 m up, launched evenly from the cut to "air": at a tenth of real speed they stay airborne
// for the whole crossing, so the stream east is seen in every frame from "anything loose" to "crash"; their shadows show the height
const NR = 330, NR_NEAR = 76, rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: '#7a6a5a', roughness: .95 }), NR); rocks.castShadow = true; SS.add(rocks);
// each enters at the left (west) edge at t0 and crosses to the right (east); speeds in m/s of real time, at most the ground's old 465 m/s
const xIn = (z, m = 0) => -(.5 * (14 - z) + 6 + m), xOut = (z, m = 0) => .5 * (14 - z) + 10 + m;
const rockD = []; { const r = rng(41); for (let i = 0; i < NR; i++) { const big = i === 0, near = i > 0 && i <= NR_NEAR;
  const t0 = big ? T.passengers - .55 : near ? T.surf - 1.4 + (i - 1) / NR_NEAR * (T.air - T.surf + 1.4) + r() * .1 : T.surf - 1.2 + r() * (T.even - T.surf + 1.2);
  const z0 = big ? -15 : near ? -3 - r() * 12 : -5 - r() ** 1.4 * 70;
  rockD.push({ t0, x0: xIn(z0), y0: big ? .9 : near ? .6 + r() * 1.6 : .12 + r() * .68, z0, vx: big ? 160 : near ? 150 + r() * 130 : 140 + r() * 325, vy: big ? .8 : near ? r() * 2.5 : -1 + r() * 3, vz: (r() - .5) * 4,
    s: big ? 1.1 : near ? .22 + r() * .38 : .06 + r() ** 2 * .42, ax: V(r() - .5, r() - .5, r() - .5).normalize(), w: 10 + r() * 30 }); } }
// loose branches and twigs, tumbling east with the stones (same skipping motion)
const NST = 60, sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.03, .045, 1, 5), barkM, NST); sticks.castShadow = true; SS.add(sticks);
const stickD = []; { const r = rng(43); for (let i = 0; i < NST; i++) { const z0 = -3 - r() * 30;
  stickD.push({ t0: T.surf - 1.4 + r() * (T.even - T.surf + 1.4), x0: xIn(z0), y0: .3 + r() * 1.6, z0, vx: 130 + r() * 180, vy: r() * 2, vz: (r() - .5) * 3, s: .12, len: .7 + r() * 1.4, ax: V(r() - .5, r() - .5, r() - .5).normalize(), w: 15 + r() * 30 }); } }
const rockP = Array.from({ length: NR }, () => V(-400, -50, 0));
function hop(d, tau) { // closed-form skipping: gravity 9.8 m/s², restitution 0.42, friction slows vx (pure function of time)
  let y = d.y0, vy = d.vy, tt = tau; const r = d.s * .6;
  for (let k = 0; k < 8; k++) { const tHit = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0, y - r))) / 9.8; if (tt < tHit) return y + vy * tt - 4.9 * tt * tt; tt -= tHit; vy = .42 * Math.sqrt(vy * vy + 19.6 * Math.max(0, y - r)); y = r; }
  return r; }
// dust: soft puffs with their own opacity
// each puff has a fixed noise seed (aS), so its shape never changes from frame to frame (the old seed was its opacity: flicker)
const NDU = 1100, dustGeo = new THREE.PlaneGeometry(1, 1), dAlpha = new Float32Array(NDU), dSeed = new Float32Array(NDU);
dustGeo.setAttribute('aA', new THREE.InstancedBufferAttribute(dAlpha, 1)); dustGeo.setAttribute('aS', new THREE.InstancedBufferAttribute(dSeed, 1));
const dust = new THREE.InstancedMesh(dustGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { col: { value: new THREE.Color('#b79d78') } }, vertexShader: `attribute float aA; attribute float aS; varying float vA; varying float vS; varying vec2 vU;
void main(){ vU = uv; vA = aA; vS = aS; gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`, fragmentShader: `uniform vec3 col; varying float vA; varying float vS; varying vec2 vU; ${NOISE}
void main(){ float r = length(vU-.5)*2.; float n = fbm(vec3(vU*4., vS)); float a = smoothstep(1.,.1,r + (n-.5)*.6); gl_FragColor = vec4(col*(.8+.4*n), a*a*vA); }` }), NDU);
dust.frustumCulled = false; SS.add(dust);
// kinds: 0 kicked-up dust (low), 1 the wall of air-borne dust, 2 wall puffs sweeping close past the lens (after "air" only), 3 a dust trail behind a larger stone
const TRAILS = rockD.map((d, j) => j).filter(j => rockD[j].s > .14).slice(0, 200);
const dustD = []; { const r = rng(51); for (let i = 0; i < NDU; i++) { const kind = i < 260 ? 0 : i < 840 ? 1 : i < 900 ? 2 : 3; dSeed[i] = r() * 40;
  if (kind === 3) { const j = TRAILS[i - 900]; dustD.push({ kind, j: j ?? -1, a: .45 + r() * .2 }); continue; }
  const z = kind === 1 ? -12 - r() ** 1.2 * 170 : kind === 2 ? 3 + r() * 5 : -6 - r() * 50, s0 = kind === 1 ? 3 + (14 - z) * .07 + r() * 5 : kind === 2 ? 2 + r() * 2 : 1 + r() * 2.5, v = kind ? 380 + r() * 85 : 120 + r() * 300;
  const x0 = xIn(z, s0 * 3), life = (xOut(z, s0 * 3) - x0) / (v * SLOMO);
  const t0 = kind === 1 ? T.air - .6 + r() * (T.even - T.air + .6) : kind === 2 ? T.air + r() * (T.even - T.air) : T.surf - 1.5 + r() * (T.even - T.surf + 1.5);
  dustD.push({ kind, t0, x0, y: kind === 1 ? .5 + r() ** 1.5 * 24 : kind === 2 ? 1 + r() * 4 : .2 + r() * 1.8, z, v, s0, life, a: kind === 1 ? .3 + r() * .25 : kind === 2 ? .12 + r() * .08 : .3 + r() * .35 }); } }
dustGeo.attributes.aS.needsUpdate = true;
// surface cameras: low, looking north (east = right); after "air" a higher, wider view of the streaming dust wall
const surfCam = t => t < T.air ? [V(.8 * ss(T.surf, T.air, t), 1.3, 6), V(6, 2.0, -40), 58] : [V(-3 + 2 * ss(T.air, T.even, t), 3.4, 13), V(14, 4.5, -60), 62];

// ---------------- helpers ----------------
const orbitPos = (d, e, a, tg = V(0, 0, 0)) => V(tg.x + d * Math.cos(e) * Math.sin(a), tg.y + d * Math.sin(e), tg.z + d * Math.cos(e) * Math.cos(a));
const shake = (t, t0, dur, amp) => { if (t < t0 || t > t0 + dur) return V(0, 0, 0); const k = amp * (1 - (t - t0) / dur) ** 2 * ss(t0, t0 + .04, t); return V(Math.sin(t * 71) * k, Math.sin(t * 53 + 1) * k, Math.sin(t * 61 + 2) * k * .5); };
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S3 = new THREE.Vector3(), M5 = new THREE.Matrix4();
const isSurface = t => t >= T.surf && t < T.even;
function lonLat(lon, lat, r = 1) { return V(r * Math.cos(lat) * Math.sin(lon), r * Math.sin(lat), r * Math.cos(lat) * Math.cos(lon)); }   // hoisted: used while building
const toWorld = v => v.clone().applyMatrix4(earthG.matrixWorld);
const slerpDir = (a, b, u) => { const an = Math.acos(clamp(a.dot(b), -1, 1)); if (an < 1e-5) return a.clone(); return a.clone().multiplyScalar(Math.sin((1 - u) * an) / Math.sin(an)).add(b.clone().multiplyScalar(Math.sin(u * an) / Math.sin(an))); };

// over the Moon's shoulder, telephoto: Moon (true size and distance) lower left, Earth upper right
// Built from the wanted screen layout: Earth centre MC_E (radius ~380 px), Moon centre MC_M fully in frame below-left.
// True sizes and distance, so the Moon/Earth size ratio on screen is 0.273(60+D2)/D2 (about 0.47 here).
const MC_F = 53770, MC_E = [560, 660], MC_M = [270, 1200], AXIS_Y = 960 - 175;   // focal length in px; the view offset puts the axis at y 785
const MC_FOV = 2 * Math.atan(960 / MC_F) * 180 / PI;
function moonCam(t) {
  const fwd = MDIR.clone().negate(), rt = V(-fwd.z, 0, fwd.x), up = V(0, 1, 0), D2 = curve([[T.moon, 84], [T.rub, 80]], t);
  const k = D2 * (60 + D2) / 60 / MC_F, sx = MC_E[0] - MC_M[0], sy = MC_M[1] - MC_E[1];   // Earth's offset from the Moon on screen (px, up positive)
  const C = MPOS.clone().addScaledVector(MDIR, D2).addScaledVector(rt, sx * k).addScaledVector(up, sy * k);
  const eDir = C.clone().negate().normalize(), dx = MC_E[0] - 540, dy = AXIS_Y - MC_E[1];
  const dir = eDir.addScaledVector(rt, -dx / MC_F).addScaledVector(up, -dy / MC_F).normalize();
  return [C, C.clone().addScaledVector(dir, 95), MC_FOV]; }
const MOON_CUT_D = moonCam(T.moon)[0].length();
// from "rub": side view across the bulge axis, so both water lobes stand out past the limbs; the Moon is off to the right
const TC_F = 960 / Math.tan(15 * PI / 180), TC_E = [490, 690];
function tideCam(t) {
  const d = curve([[T.rub, 9.7], [T.each, 9.1]], t), pos = orbitPos(d, .3, BULGE_AZ - PI / 2 + .1 * ss(T.rub, T.each, t));
  const fwd = pos.clone().negate().normalize(), rt = fwd.clone().cross(V(0, 1, 0)).normalize(), up = rt.clone().cross(fwd);
  const dx = TC_E[0] - 540, dy = AXIS_Y - TC_E[1];
  return [pos, rt.multiplyScalar(-dx * d / TC_F).add(up.multiplyScalar(-dy * d / TC_F))]; }
function globeCam(t) {
  if (t < T.surf) { // push in; a punch-in cut on "seventeen"
    const d = t < T.seventeen ? curve([[T.this, OPEN_D], [T.equator, 7.0], [T.seventeen, 5.6]], t) : curve([[T.seventeen, 4.7], [T.slammed - .1, 3.7], [T.surf, 3.25]], t), e = curve([[T.equator, .05], [T.slammed, .03]], t);
    return [orbitPos(d, e, alphaG1(t)).add(shake(t, T.halt, .8, .03)), V(0, 0, 0)]; }
  if (t < T.when) {
    // slow stop and cutaway are one continuous move: on "Spinning" the camera eases back and round (no jump)
    if (t < T.oceans) {
      const d = curve([[T.even, 7.6], [T.spin2, 7.25], [T.spin2 + .75, 9.35], [T.oceans, 9.1]], t), a = curve([[T.even, .02], [T.spin2, .03], [T.spin2 + .75, .42], [T.oceans, .5]], t), e = curve([[T.even, .1], [T.spin2, .1], [T.spin2 + .75, .12]], t);
      return [orbitPos(d, e, a), V(0, 0, 0)]; }
    if (t < T.giant) return [orbitPos(curve([[T.oceans, 6.8], [T.giant, 6.2]], t), .1, curve([[T.oceans, -.04], [T.giant, .04]], t)), V(0, 0, 0)];
    if (t < T.and2) return [orbitPos(curve([[T.giant, 7.9], [T.and2, 7.5]], t), curve([[T.giant, .1], [T.and2, .16]], t), curve([[T.giant, .04], [T.and2, .1]], t)), V(0, 0, 0)];
    if (t < T.not2) return [orbitPos(curve([[T.and2, 7.5], [T.not2, 8.1]], t), curve([[T.and2, .16], [T.not2, .22]], t), curve([[T.and2, .1], [T.not2, -.12]], t)), V(0, 0, 0)];
    if (t < T.moon) { // "slowing": pull back and swing round to the Moon side, so at the cut the Earth has the same size, place and face as in the Moon shot
      const k = ss(T.slowing - .3, T.moon, t), d0 = orbitPos(1, curve([[T.not2, .22], [T.slowing - .3, .3]], t), curve([[T.not2, -.12], [T.slowing - .3, -.06]], t));
      const dir = slerpDir(d0.normalize(), moonCam(T.moon)[0].normalize(), k).normalize(), fwd = dir.clone().negate();
      const rt = fwd.clone().cross(V(0, 1, 0)).normalize(), up = rt.clone().cross(fwd).normalize();
      // end distance and target shift computed from moonCam, so at the cut the Earth has moonCam's size and screen place
      const f30 = 960 / Math.tan(15 * PI / 180), rE = MC_F / MOON_CUT_D, dEnd = Math.sqrt((f30 / rE) ** 2 + 1);
      const sUp = (AXIS_Y - MC_E[1]) * dEnd / f30, sRt = (MC_E[0] - 540) * dEnd / f30;
      return [dir.multiplyScalar(curve([[T.not2, 8.1], [T.slowing - .3, 8.5], [T.moon, dEnd]], t)), up.multiplyScalar(-sUp * k).add(rt.multiplyScalar(-sRt * k))]; }
    if (t < T.rub) return moonCam(t);
    if (t < T.each) return tideCam(t);
    if (t < T.aday) return [orbitPos(curve([[T.each, 8.6], [T.aday, 8.2]], t), curve([[T.each, .5], [T.aday, .42]], t), curve([[T.each, .25], [T.aday, .4]], t)), V(0, .3, 0)];
    return [orbitPos(curve([[T.aday, 7.6], [T.when, 10]], t), curve([[T.aday, .05], [T.when, .08]], t), curve([[T.aday, -.12], [T.when, -.25]], t)), V(0, .25, 0)];
  }
  return [orbitPos(curve([[T.when, OPEN_D + .5], [DUR, OPEN_D]], t), .05, -.55 * (1 - ss(T.when, T.when + G4K * G4len, t))), V(0, 0, 0)];
}
// on-screen radius of the unit globe (pixels), for keeping labels clear of it
const globeR = () => { const d = Math.max(1.0001, cam.position.length()), x = 1 / d; return 960 * (x / Math.sqrt(1 - x * x)) / Math.tan(cam.fov * PI / 360); };

// ---------------- 3D per frame ----------------
function draw3D(t) {
  renderer.shadowMap.enabled = true;
  if (isSurface(t)) return drawSurface(t);
  // telephoto Moon shot: camera ~140 units out, so the near plane moves out too (with near 0.05 the depth buffer cannot part
  // the cloud shell from the ground at that range: dark specks)
  const [cp, ct, gfov] = globeCam(t); cam.far = 400; cam.near = t >= T.moon && t < T.rub ? 30 : .05; look(cp, ct, 175, gfov ?? 30);
  space.position.copy(cam.position);
  const th = theta(t), b = bulgeB(t), k = drain(t);
  earthG.rotation.y = th; earthG.scale.set(1 + b, 1, 1 + b); earthG.updateMatrixWorld(true);
  clouds.rotation.y = cloudRel(t);
  U.sunDir.value.copy(sunDir(t)); U.cRel.value = cloudRel(t); U.uT.value = t;
  U.landL.value = mix(LAND0, LAND_LAT, k); U.floodH.value = mix(FLOOD0, FLOOD_LAT, k); U.mapA.value = mapA(t);
  // cutaway
  const c = clipC(t), az = Math.atan2(cam.position.x, cam.position.z) + .2, nrm = V(-Math.sin(az), 0, -Math.cos(az));
  clipPlane.normal.copy(nrm); clipPlane.constant = c;
  disc.visible = c < 1.1 + b; if (disc.visible) { const a = 1 + b, s = Math.sqrt(Math.max(0, 1 - (c / a) ** 2)); disc.position.copy(nrm).multiplyScalar(-c); disc.rotation.set(0, az, 0); disc.scale.set(a * s, s, 1); }
  // equator ring
  ringMat.opacity = t < T.surf ? ss(T.equator, T.equator + .4, t) * (1 - ss(T.halt + .6, T.surf - .2, t)) * .9
    : t >= T.spin2 && t < T.oceans ? ss(T.eq2, T.eq2 + .4, t) * .9 : t >= T.giant && t < T.and2 ? ss(T.eq3, T.eq3 + .4, t) * (1 - ss(T.and2 - .6, T.and2, t)) * .8 : 0;
  // pin
  const pa = t < T.surf ? ss(T.you1, T.you1 + .4, t) : t >= T.when ? ss(T.you4, T.you4 + .4, t) * (1 - ss(DUR - 1.5, DUR - .8, t)) : 0;
  const pp = lonLat(t < T.surf ? PIN_LON + pinSlide(t) : .42, 0, 1.018);   // just above the cloud layer (1.012) so it is never hidden   // ending: central Africa, so it stays on screen
  pin.position.copy(pp); pinGlow.position.copy(pp); pinMat.opacity = pa; pinGlow.material.opacity = pa * .9;
  const da = t < T.surf ? ss(T.races, T.races + .4, t) * (1 - ss(T.halt, T.halt + .5, t)) : 0; dotMats.forEach((m, i) => { m.opacity = da * (i % 2 ? .85 : 1); });
  // tides, friction
  const h = tideH(t); tide.visible = h > 1e-4; tide.scale.set(1 + h, 1.004, 1.004); tide.rotation.y = BULGE_AZ - PI / 2; tide.material.uniforms.a.value = ss(0, .03, h); tide.material.uniforms.rot.value = th;
  U.tideAx.value.set(Math.sin(BULGE_AZ), 0, Math.cos(BULGE_AZ)); U.tg.value = tideGlow(t);
  // day ring
  const rp = ringP(t), ra = ringA(t); dayRing.material.opacity = ra; const cnt = Math.floor(rp * 360) * 8 * 6; dayRing.geometry.setDrawRange(0, cnt); dayRing.rotation.y = .25;
  dayRing.visible = ra > .01 && cnt > 0; ringHead.material.opacity = ra * (rp > .001 ? 1 : 0) * (1 + .8 * ss(T.longer, T.longer + .2, t) * (1 - ss(T.longer + .4, T.longer + .9, t)));
  ringHead.position.copy(ringCurve.getPoint(rp)).applyAxisAngle(V(0, 1, 0), .25);
  moon.material.uniforms.mb.value = t >= T.moon && t < T.each ? ss(T.moon, T.moon + .35, t) : 1;   // the Moon fades up at the cut instead of popping in
  renderer.toneMappingExposure = 1;
  return GS;
}
function drawSurface(t) {
  const tau = t - T.surf, wind = ss(T.air, T.rush + .7, t);
  const sh = shake(t, T.surf, .5, .05).add(shake(t, T.crash, .7, .09)).add(V(Math.sin(t * 37) * .012, Math.sin(t * 29) * .01, 0).multiplyScalar(.5 + 1.5 * wind));
  const [scp, sct, sfov] = surfCam(t); cam.far = 6000; cam.near = .05; look(scp.add(sh), sct, 60, sfov);
  sky.position.copy(cam.position);
  skyU.shift.value = -(tau * .02 + .25 * Math.max(0, t - T.halt) * 0) - .23 * Math.max(0, t - T.air) * wind; skyU.dust.value = .25 + .55 * wind;
  SS.fog.color.set('#cbd6dc').lerp(new THREE.Color('#b9a68a'), wind * .85); SS.fog.far = mix(2600, 700, wind); SS.fog.near = mix(150, 30, wind);
  for (const tr of trees) { const ph = tr.userData.ph; tr.rotation.z = -(.06 + .05 * Math.sin(t * 6 + ph)) * ss(T.surf - .2, T.surf + .3, t) - wind * (.42 + .07 * Math.sin(t * 9 + ph)); }
  for (let i = 0; i < grass.count; i++) { const [x, z, s, ph] = grassD[i]; Q.setFromAxisAngle(V(0, 0, 1), -(.35 + .15 * Math.sin(t * 4 + ph)) * (.6 + .4 * wind)); S3.set(1, s, 1); M4.compose(V(x, 0, z), Q, S3); grass.setMatrixAt(i, M4); }
  grass.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < NR; i++) { const d = rockD[i], tt = t - d.t0, tw = tt * SLOMO; let x = d.x0 + d.vx * tw, y, z;
    if (tt < 0 || x > xOut(d.z0)) { x = -400; y = -50; z = 0; } else { y = hop(d, tw); z = d.z0 + d.vz * tw; }
    rockP[i].set(x, y, z);
    Q.setFromAxisAngle(d.ax, d.w * Math.max(0, tw)); M4.makeRotationFromQuaternion(Q); M4.scale(S3.set(d.s, d.s, d.s));
    M5.makeScale(1 + Math.min(.7, d.vx * SLOMO / 40), 1, 1); M4.premultiply(M5); M4.setPosition(x, y, z); rocks.setMatrixAt(i, M4); }
  rocks.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < NST; i++) { const d = stickD[i], tt = t - d.t0, tw = tt * SLOMO; let x = d.x0 + d.vx * tw, y, z;
    if (tt < 0 || x > xOut(d.z0)) { x = -400; y = -50; z = 0; } else { y = hop(d, tw) + .05; z = d.z0 + d.vz * tw; }
    // lying along the flight (cylinder axis turned to x), then tumbling slowly about a random axis
    Q.setFromAxisAngle(d.ax, .4 * d.w * Math.max(0, tw) + .3 * d.len); M4.makeRotationFromQuaternion(Q); M4.multiply(M5.makeRotationZ(PI / 2 + .3 * (d.len - 1.4))); M4.scale(S3.set(1, d.len, 1)); M4.setPosition(x, y, z); sticks.setMatrixAt(i, M4); }
  sticks.instanceMatrix.needsUpdate = true;
  const camQ = cam.quaternion;
  for (let i = 0; i < NDU; i++) { const d = dustD[i]; let a = 0, x = -500, y = -50, z = 0, sx = 1, sy = 1;
    if (d.kind === 3) { if (d.j >= 0 && rockP[d.j].x > -399) { const rd = rockD[d.j], p = rockP[d.j], L = rd.s * (6 + rd.vx / 40);   // trail west of the stone, longer for faster stones
        x = p.x - L * .55; y = Math.max(.15, p.y); z = p.z; sx = L; sy = rd.s * 2.2; a = d.a * ss(rd.t0, rd.t0 + .3, t); } }
    else { const tt = t - d.t0; if (tt > 0 && tt < d.life) { const s = d.s0 * (1 + tt * .15); x = d.x0 + d.v * SLOMO * tt; y = d.y + s * .2; z = d.z; sx = s * (d.kind ? 4.5 : 1.8); sy = s;
        a = d.a * ss(0, .3, tt) * (1 - ss(d.life - .4, d.life, tt)); } }
    M4.compose(V(x, y, z), camQ, S3.set(sx, sy, 1)); dust.setMatrixAt(i, M4); dAlpha[i] = a; }
  dust.instanceMatrix.needsUpdate = true; dustGeo.attributes.aA.needsUpdate = true;
  renderer.toneMappingExposure = 1;
  return SS;
}

// ---------------- overlay ----------------
const fadeIO = (t, a, b, k = .3) => ss(a, a + k, t) * (1 - ss(b - k, b, t));
function overlay(t) {
  const P0 = proj(0, 0, 0);
  if (t < T.surf) {
    const eqY = P0[1];
    arrow(330, eqY - 70, 750, eqY - 70, '#ffe14d', fadeIO(t, T.turning, T.halt + .5));
    text('EAST', 540, eqY - 150, 72, '#ffe14d', 'center', fadeIO(t, T.east, T.halt + .6));
    text(FACT.kmh.s, 540, 270, 96, '#ffffff', 'center', fadeIO(t, T.seventeen, T.halt + .7));
    const pw = toWorld(pin.position), pp = proj(pw.x, pw.y, pw.z);
    // ring markers (readable over cloud): YOU on the ground, and the speed markers fixed to the equator
    circle(pp[0], pp[1], 17, '#ffe14d', pinMat.opacity, 7);
    for (const lon of DOT_LONS) { const w = toWorld(lonLat(lon, 0, 1.018)), facing = w.clone().normalize().dot(cam.position.clone().normalize()), q = proj(w.x, w.y, w.z);
      if (q[0] > 70 && q[0] < 1010) circle(q[0], q[1], 15, '#ff9a2e', dotMats[0].opacity * ss(.25, .45, facing), 7); }
    label('YOU', 300, 560, 'center', pp, '#ffe14d', fadeIO(t, T.you1, T.equator + 1));
    label('YOU', 800, 1100, 'center', pp, '#ffe14d', fadeIO(t, T.you2 - .05, T.surf - .02, .15));
    const rw = toWorld(lonLat(.3, .1)), rp = proj(rw.x, rw.y, rw.z);
    label('ROCK STOPS', 700, 420, 'center', rp, '#ffffff', fadeIO(t, T.rock, T.surf - .02, .2));
    // the halt: a marker ring clamps down on the ground as it freezes (the clouds and YOU slide on east)
    circle(rp[0], rp[1], mix(150, 55, ss(T.rock, T.rock + .35, t)), '#ffffff', ss(T.rock, T.rock + .12, t) * (1 - ss(T.rock + .9, T.rock + 1.4, t)) * .95, 6);
    return;
  }
  if (isSurface(t)) {
    if (t < T.air) { const a = proj(-1, .8, -22), b = proj(8, .8, -22), ae = fadeIO(t, T.flyE, T.air, .2);
      arrow(a[0], a[1], b[0], b[1], '#ffe14d', ae); text('EAST', (a[0] + b[0]) / 2, a[1] - 110, 72, '#ffe14d', 'center', ae); }
    measure(200, 880, 380, FACT.air.s, fadeIO(t, T.four, T.even - .05, .35));
    measure(455, 625, 600, FACT.gust.s, fadeIO(t, T.strongest, T.even - .05, .35));
    return;
  }
  if (t < T.spin2) return;
  if (t < T.oceans) {   // cutaway
    const top = proj(0, 1, 0), r = globeR(), caz = Math.atan2(cam.position.x, cam.position.z), right = V(Math.cos(caz), 0, -Math.sin(caz));
    const edge = proj(...right.clone().multiplyScalar(1 + bulgeB(t)).toArray()), aC = fadeIO(t, T.bulge, T.oceans - .05);
    circle(P0[0], P0[1], r, '#ffffff', aC * .9, 4, [16, 12]);   // dashed: the pole radius, so the equator's extra width shows as a gap
    const yA = P0[1] - r - 60, aS = fadeIO(t, T.spin2, T.spinW + .3, .25);
    arrow(P0[0] - 200, yA, P0[0] + 200, yA, '#ffe14d', aS); text('SPIN', P0[0] - 330, yA + 20, 60, '#ffe14d', 'center', aS);
    label(FACT.km.s, 860, P0[1] + r + 120, 'center', [(P0[0] + r + edge[0]) / 2, P0[1]], '#ffffff', fadeIO(t, T.k21, T.oceans - .05));
    const lw = proj(...right.clone().multiplyScalar(-(1 + bulgeB(t))).toArray());
    label('EQUATOR', 230, P0[1] + r + 120, 'center', lw, '#ffe14d', fadeIO(t, T.eq2, T.oceans - .05));
    label('POLE', P0[0] + 340, P0[1] - r + 60, 'center', top, '#ffffff', fadeIO(t, T.poles1, T.oceans - .05, .2));
    return;
  }
  if (t < T.giant) {   // oceans slide poleward: arrows drawn over open sea (Atlantic, Indian Ocean, Arabian Sea), growing as the water moves
    // short arrows on "oceans", growing from "slide" as the water moves
    text('TO THE POLES', 540, 240, 72, '#9fe3ff', 'center', fadeIO(t, T.oceans + .1, T.giant - .05, .2));
    const a = fadeIO(t, T.oceans, T.giant - .05, .25), up = curve([[T.slide, 0], [T.poles2 + .4, 1]], t), D = PI / 180;
    for (const [lon, la0, la1, la2] of [[-32, 6, 20, 40], [-20, -6, -20, -40], [58, -6, -20, -40], [56, 6, 11, 17]]) {
      const w0 = toWorld(lonLat(lon * D, la0 * D, 1.01)), w1 = toWorld(lonLat(lon * D, mix(la1, la2, up) * D, 1.01)), s0 = proj(w0.x, w0.y, w0.z), s1 = proj(w1.x, w1.y, w1.z);
      arrow(s0[0], s0[1], s1[0], s1[1], '#9fe3ff', a); }
    return;
  }
  if (t < T.and2) {
    label('GIANT CONTINENT', 540, P0[1] - 120, 'center', [P0[0], P0[1] + 10], '#ffe0a0', fadeIO(t, T.continent, T.and2 + .5));
    const n = proj(0, .93, .37), s = proj(0, -.93, .37);
    label('POLAR OCEAN', 540, 255, 'center', n, '#9fe3ff', fadeIO(t, T.polar, T.and2 + .5));
    label('POLAR OCEAN', 540, 1345, 'center', s, '#9fe3ff', fadeIO(t, T.polar, T.and2 + .5));
    return;
  }
  if (t < T.not2) {
    if (t < T.and2 + .5) { const n = proj(0, .93, .37), s = proj(0, -.93, .37);
      label('POLAR OCEAN', 540, 255, 'center', n, '#9fe3ff', fadeIO(t, T.polar, T.and2 + .5));
      label('POLAR OCEAN', 540, 1345, 'center', s, '#9fe3ff', fadeIO(t, T.polar, T.and2 + .5));
      label('GIANT CONTINENT', 540, P0[1] - 120, 'center', [P0[0], P0[1] + 10], '#ffe0a0', fadeIO(t, T.continent, T.and2 + .5)); }
    // DAY points at the sunlit face, NIGHT (from "then") at the dark face: visible points 55° from the view centre, toward and away from the sun
    const c = cam.position.clone().normalize(), sd = U.sunDir.value, side = sgn => { const v = sd.clone().multiplyScalar(sgn).addScaledVector(c, -sgn * c.dot(sd));
      const L = v.length(), w = L > 1e-4 ? v.multiplyScalar(1 / L) : V(sgn, 0, 0); return w.multiplyScalar(.82).addScaledVector(c, .57); };
    const dp = side(1), np = side(-1);
    label('6 MONTHS DAY', 540, 215, 'center', proj(dp.x, dp.y, dp.z), '#ffe14d', fadeIO(t, T.six1, T.but2 - .03, .12));
    label('6 MONTHS NIGHT', 540, 1345, 'center', proj(np.x, np.y, np.z), '#9fc8ff', fadeIO(t, T.then, T.but2 - .03, .1));
    return;
  }
  const aSlow = fadeIO(t, T.slowing, T.moon + .5, .2);   // held into the Moon shot so it is readable for 0.8 s or more
  if (t < T.moon) {   // the spin arrow under the globe shrinks: slowing
    const R = globeR(), L = mix(440, 240, ss(T.slowing, T.moon, t)), y = P0[1] + R + 80;
    const aA = fadeIO(t, T.not2 + .3, T.moon - .05);
    arrow(P0[0] - L / 2, y, P0[0] + L / 2, y, '#ffc65a', aA);
    text('SPIN', P0[0] - L / 2 - 100, y + 20, 60, '#ffc65a', 'center', aA);   // the arrow is Earth's spin, and it shrinks: slowing
    text('SLOWING', 540, 230, 84, '#ffb347', 'center', aSlow);
    return;
  }
  if (t < T.rub) { text('SLOWING', 540, 230, 84, '#ffb347', 'center', aSlow); return; }
  if (t < T.each) {   // side view: TIDE at the lobe that faces the Moon, BRAKE on the glowing seafloor band beside it, the Moon off to the right
    const ax = V(Math.sin(BULGE_AZ), 0, Math.cos(BULGE_AZ)), tipW = ax.clone().multiplyScalar(1 + tideH(t)), tp = proj(tipW.x, tipW.y, tipW.z);
    label('TIDE', 820, 300, 'center', tp, '#9fe3ff', fadeIO(t, T.rub, T.each - .02, .15));
    const c = cam.position.clone(), cp = c.addScaledVector(ax, -c.dot(ax)), cl = cp.length(), cn = cl > 1e-4 ? cp.multiplyScalar(1 / cl) : V(0, 0, 1);
    const gw = ax.clone().multiplyScalar(-.74).addScaledVector(cn, .6726 * Math.cos(-.2)).add(V(0, .6726 * Math.sin(-.2), 0)).normalize(), gp = proj(gw.x, gw.y, gw.z);   // on the friction band (cos = 0.74 from the bulge axis), over the open Atlantic
    label('BRAKE', 300, 1250, 'center', gp, '#ffb347', fadeIO(t, T.brake, T.each - .02, .12));
    const my = proj(tipW.x, tipW.y, tipW.z)[1], aM = fadeIO(t, T.rub, T.each - .02, .15);
    arrow(925, my, 1030, my, '#e8e8e8', aM); text('MOON', 1030, my - 75, 54, '#e8e8e8', 'right', aM);
    return;
  }
  if (t < T.aday) {
    text(FACT.cent.s, 540, 250, 70, '#ffffff', 'center', fadeIO(t, T.century, T.aday - .05));
    text(FACT.ms.s, 540, 370, 96, '#ffe14d', 'center', fadeIO(t, T.one, T.aday - .05));
    return;
  }
  if (t < T.when) {
    text(FACT.hrs.s, 540, 260, 84, '#ffe14d', 'center', fadeIO(t, T.thousand, T.when - .05));
    text(FACT.yrs.s, 540, 370, 66, '#ffffff', 'center', fadeIO(t, T.fifty, T.when - .05));
    return;
  }
  const pw = toWorld(pin.position), pq = proj(pw.x, pw.y, pw.z);
  circle(pq[0], pq[1], 17, '#ffe14d', pinMat.opacity, 7);
  label('YOU', 300, 560, 'center', pq, '#ffe14d', fadeIO(t, T.you4, DUR - .8, .4));
  // "you are the one turning": the opening's spin arrow returns over the equator, gone before the loop point
  arrow(330, pq[1] + 150, 750, pq[1] + 150, '#ffe14d', fadeIO(t, T.turning2, DUR - .35, .3));
}

// ---------------- checks ----------------
function selfCheck() {
  const out = [];
  for (const [k, f] of Object.entries(FACT)) { try { const w = atPhrase(f.said); if (f.show < w - .05) out.push(`${k} shown before it is said`); } catch (e) { out.push(`${k}: ${e.message}`); } }
  if (Math.abs(theta(0) - theta(DUR)) > 1e-6) out.push('spin angle does not loop');
  if (Math.abs(alphaG1(0)) > 1e-9 || cloudRel(0) !== 0 || cloudRel(DUR) !== 0) out.push('camera/cloud loop');
  if (wRaw(0) !== wRaw(DUR) && Math.abs(wRaw(0) - wRaw(DUR)) > 1e-6) out.push('spin rate does not loop');
  return [...out,
    ...grows('bulge', bulgeB, T.spin2, T.oceans - .01),
    ...grows('equatorial continent', t => mix(LAND0, LAND_LAT, drain(t)), T.oceans, T.really),
    ...grows('map preview', t => preview(t) * mapA(t) * (t < T.spin2 ? 1 : 0), T.even, T.spin2 - .01),
    ...grows('tide height', tideH, T.moon, T.on),
    ...grows('day ring', ringP, T.on, T.aday - .01),
    ...grows('pin slide', pinSlide, T.halt, T.surf - .01)];
}

run({
  duration: DUR,
  shots: [['open', 0], ['equator', T.equator], ['speed', T.seventeen], ['halt', T.slammed], ['ground', T.surf], ['wind', T.air], ['slow-stop', T.even], ['bulge-cutaway', T.spin2], ['oceans-drain', T.oceans],
    ['megacontinent', T.giant], ['year-day', T.and2], ['spin-again', T.but2], ['slowing', T.not2], ['moon-tides', T.moon], ['tide-side', T.rub], ['century', T.each], ['thousand-hours', T.aday], ['sunrise', T.when]],
  events: [[.1, 'whoosh', 'open on the turning Earth'], [T.equator, 'whoosh', 'push in to the equator'], [T.halt, 'thud', 'the ground slams to a halt'], [T.halt + .05, 'rumble', 'rock stops'],
    [T.surf, 'whoosh', 'cut to the ground, debris flies east'], [T.passengers, 'whoosh', 'boulder skims past'], [T.crash, 'thud', 'crash'], [T.air, 'rumble', 'air rushes on'],
    [T.four, 'tick', '4x bar'], [T.strongest, 'tick', 'record gust bar'], [T.even, 'whoosh', 'back to space'], [T.bulge, 'rise', 'bulge grows'], [T.k21, 'tick', '21 km'],
    [T.slide, 'shimmer', 'oceans drain'], [T.continent, 'rise', 'continent rises'], [T.sun1, 'shimmer', 'sun sweeps'], [T.really, 'whoosh', 'oceans return'],
    [T.slowing, 'tick', 'slowing'], [T.moon, 'whoosh', 'fly from the Moon'], [T.rub, 'rumble', 'tidal friction'], [T.one, 'tick', '+1.8 ms'], [T.thousand, 'tick', '1000 hours'],
    [T.when, 'whoosh', 'sunrise'], [T.turning2, 'chime', 'you are the one turning']],
  expect: [['YOU', T.you1 + .6], ['EAST', T.east + .5], [FACT.kmh.s, T.seventeen + .6], ['ROCK STOPS', T.rock + .5], ['YOU', T.you2 + .4], ['EAST', T.east2 + .5],
    [FACT.air.s, T.four + .6], [FACT.gust.s, T.strongest + .6], [FACT.km.s, T.k21 + .6], ['EQUATOR', T.eq2 + .6], ['SPIN', T.bulge + .3], ['POLE', T.poles1 + .4], ['GIANT CONTINENT', T.continent + .6],
    ['POLAR OCEAN', T.polar + .5], ['6 MONTHS DAY', T.six1 + .5], ['6 MONTHS NIGHT', T.six2 + .5], ['SLOWING', T.slowing + .4], ['TIDE', T.tides + .7], ['BRAKE', T.brake + .4], ['TO THE POLES', T.oceans + .6], ['SPIN', T.not2 + .8], ['MOON', T.rub + .5],
    [FACT.cent.s, T.century + .6], [FACT.ms.s, T.one + .6], [FACT.hrs.s, T.thousand + .6], [FACT.yrs.s, T.fifty + .6], ['YOU', T.you4 + .6]],
  draw3D, overlay, selfCheck,
});
