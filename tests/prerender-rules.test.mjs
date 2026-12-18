// Pre-render rules (tools/lib/prerender-rules.mjs): a prop still fading out at the cut, a ground patch on a background that has that ground,
// a standing prop on a ground prop's area, and a prop left over when a ground prop comes or goes at a continuing cut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { catalog } from '../kit/engine/registry.js';
import { prerenderRules } from '../tools/lib/prerender-rules.mjs';
import { resolveShow } from '../kit/engine/show.js';
import * as THREE from 'three';
import { buildProp } from '../kit/engine/stage.js';
import { makeShotState } from '../kit/engine/state.js';
import { REPO, miniShow, resolveMini, MINI_WORDS } from './helpers.mjs';

// miniShow: shot "one" (space; earth, moon) then shot "two" at "What if sunlight". edit(raw) changes the raw show.
const rules = edit => { const raw = miniShow(); edit(raw); const r = resolveMini(raw); assert.deepEqual(r.errors, []); return prerenderRules(r.show, catalog).errors; };
const cont = raw => { raw.shots[1] = { id: 'two', start: 'What if sunlight', continue: true }; };

test('leftover: a continuing shot that makes an old prop disappear at its first word is an error', () => {
  const e = rules(raw => { cont(raw); raw.shots[1].actions = [{ at: 'What if sunlight', do: 'disappear', prop: 'moon' }]; });
  assert.equal(e.length, 1);
  assert.equal(e[0].path, 'story.leftover');
  assert.match(e[0].message, /prop "moon" \(planet\).*shot "two"/);
  assert.match(e[0].hint, /"over"/);
});

test('leftover: no error when the disappear is in the shot before and ends before the cut', () => {
  assert.deepEqual(rules(raw => { cont(raw); raw.shots[0].actions.push({ at: 'ocean', do: 'disappear', prop: 'moon', over: 0.2 }); }), []);
});

test('leftover: a disappear in the shot before that runs past the cut is an error, with the real opacity in the message', () => {
  const e = rules(raw => { cont(raw); raw.shots[0].actions.push({ at: 'wrong.', do: 'disappear', prop: 'moon', over: 1.2 }); });
  assert.equal(e.length, 1);
  assert.equal(e[0].path, 'story.leftover');
  assert.match(e[0].message, /opacity 0\.\d\d/);
  assert.doesNotMatch(e[0].message, /half-faded/);
  assert.match(e[0].hint, /finished before the cut at 5\.00 s/);
});

test('leftover: a disappear that starts after the critic frame (cut + 0.15 s) is not an error', () => {
  assert.deepEqual(rules(raw => { cont(raw); raw.shots[1].actions = [{ at: 'if', do: 'disappear', prop: 'moon' }]; }), []);
});

test('leftover: a disappear followed by an appear at the cut (fade-in) is not an error', () => {
  assert.deepEqual(rules(raw => { cont(raw); raw.shots[0].actions.push({ at: 'wrong.', do: 'disappear', prop: 'moon', over: 0.4 }); raw.shots[1].actions = [{ at: 'What if sunlight', do: 'appear', prop: 'moon' }]; }), []);
});

test('leftover: no error in a shot that does not continue', () => {
  assert.deepEqual(rules(raw => { raw.shots[1].props = [{ id: 'ball', type: 'ball' }]; raw.shots[1].actions = [{ at: 'What if sunlight', do: 'disappear', prop: 'ball' }]; }), []);
});

test('ground-layer: road on a street, ocean_surface and sea_cutaway on an ocean are errors, once per scene', () => {
  for (const [env, type] of [['street', 'road'], ['ocean', 'ocean_surface'], ['ocean', 'sea_cutaway']]) {
    const e = rules(raw => { cont(raw); raw.shots[0].env = env; raw.shots[0].props.push({ id: 'patch', type }); });
    assert.equal(e.length, 1, `${type} on ${env}: ${JSON.stringify(e)}`);
    assert.equal(e[0].path, 'story.ground-layer');
    assert.match(e[0].message, new RegExp(`prop "patch" \\(${type}\\) is in shot "one"`));
  }
});

test('ground-layer: no error for road on sky, puddle on street, river on riverside', () => {
  for (const [env, type] of [['sky', 'road'], ['street', 'puddle'], ['riverside', 'river']]) {
    assert.deepEqual(rules(raw => { raw.shots[0].env = env; raw.shots[0].props.push({ id: 'patch', type }); }), [], `${type} on ${env}`);
  }
});

test('inside-ground: a glass standing on a river is an error; one beside it, a ship on the sea, a car on a road and rain are not', () => {
  const on = (ground, prop) => rules(raw => { raw.shots[0].env = { type: 'sky', ground: 'grass' }; raw.shots[0].props.push({ id: 'g', type: ground, at: [0, 0, 0], size: 2 }, prop); });
  const e = on('river', { id: 'cup', type: 'glass_of_water', at: [0.4, 0, 0.3], size: 0.5 });
  assert.equal(e.length, 1, JSON.stringify(e));
  assert.equal(e[0].path, 'story.inside-ground');
  assert.match(e[0].message, /prop "cup" \(glass_of_water\) stands on top of the river "g" in shot "one"/);
  const m = on('river_mouth', { id: 'cup', type: 'glass_of_water', at: [2.5, 0, -2], size: 0.5 });
  assert.equal(m.length, 1, 'a river_mouth is the whole floor');
  assert.match(m[0].hint, /whole floor of the shot/);
  assert.deepEqual(on('river', { id: 'cup', type: 'glass_of_water', at: [1.6, 0, 0], size: 0.5 }), []);
  assert.deepEqual(on('ocean_surface', { id: 'boat', type: 'ship', at: [0.2, 0, 0], size: 0.5 }), []);
  assert.deepEqual(on('road', { id: 'auto', type: 'car', at: [0.2, 0, 0], size: 0.4 }), []);
  assert.deepEqual(on('river', { id: 'wet', type: 'rain', at: [0, 1, 0], size: 1.5 }), []);
  assert.equal(on('road', { id: 'cup', type: 'glass_of_water', at: [0.2, 0, 0], size: 0.4 }).length, 1);
  assert.deepEqual(on('road', { id: 'cup', type: 'glass_of_water', at: [0.2, 0, 0.8], size: 0.4 }), [], 'a road is only 0.55 x size across');
});

test('background-leftover: a ground prop coming in at a continuing cut flags older props the new shot does nothing with', () => {
  const e = rules(raw => { cont(raw); raw.shots[1].props = [{ id: 'rv', type: 'river', size: 2 }]; raw.shots[1].actions = [{ at: 'What if sunlight', do: 'move', prop: 'moon', to: [1, 1, 0] }]; });
  assert.deepEqual(e.map(x => x.path), ['story.background-leftover']);
  assert.match(e[0].message, /prop "earth" \(planet\) is still on screen at the cut into shot "two" \(5\.00 s\).*the river "rv" comes in/);
  assert.match(e[0].hint, /"disappear" in the shot before/);
  assert.deepEqual(rules(raw => { cont(raw); raw.shots[0].actions.push({ at: 'ocean', do: 'disappear', prop: 'earth', over: 0.2 }); raw.shots[1].props = [{ id: 'rv', type: 'river', size: 2 }]; raw.shots[1].actions = [{ at: 'What if sunlight', do: 'move', prop: 'moon', to: [1, 1, 0] }]; }), []);
});

test('background-leftover: a ground prop leaving at a continuing cut flags an older prop left with nothing to do', () => {
  const e = rules(raw => { cont(raw); raw.shots[0].props.push({ id: 'rd', type: 'road' }); raw.shots[0].actions.push({ at: { phrase: 'wrong.', edge: 'end', offset: -0.3 }, do: 'disappear', prop: 'rd', over: 0.2 }); });
  assert.deepEqual(e.map(x => [x.path, /prop "(\w+)"/.exec(x.message)[1]]), [['story.background-leftover', 'earth'], ['story.background-leftover', 'moon']]);
  assert.match(e[0].message, /the road "rd" goes/);
});

test('CLI: validate.mjs --story-rules --json reports story.ground-layer as an error', () => {
  const raw = miniShow(); raw.shots[0].env = 'street'; raw.shots[0].props.push({ id: 'patch', type: 'road' });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prerender-'));
  fs.writeFileSync(path.join(tmp, 'show.json'), JSON.stringify(raw));
  fs.writeFileSync(path.join(tmp, 'words.json'), JSON.stringify(MINI_WORDS));
  fs.writeFileSync(path.join(tmp, 'voice.mp3'), '');
  try {
    let out, code = 0;
    try { out = execFileSync(process.execPath, [path.join(REPO, 'tools/validate.mjs'), tmp, '--json', '--story-rules'], { encoding: 'utf8' }); }
    catch (e) { code = e.status; out = e.stdout; }
    assert.equal(code, 1);
    const j = JSON.parse(out);
    assert.ok(j.errors.some(e => e.path === 'story.ground-layer'), out);
    assert.ok(!j.warnings.some(e => e.path === 'story.ground-layer'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('container-floating: a beaker in a floorless background is an error, even on a table (the table floats too); a studio floor fixes it', () => {
  const e = rules(raw => { raw.shots[0].props.push({ id: 'cup', type: 'beaker', at: 'left', size: 0.5 }); });
  assert.deepEqual(e.map(x => x.path), ['story.container-floating']);
  assert.match(e[0].message, /prop "cup" \(beaker\) in shot "one" has nothing under it/);
  assert.doesNotMatch(e[0].hint, /^Put a "table"/);
  assert.deepEqual(rules(raw => { raw.shots[0].props.push({ id: 'cup', type: 'beaker', at: 'left', size: 0.5 }, { id: 'tb', type: 'table', at: 'left' }); }).map(x => x.path), ['story.container-floating']);
  assert.deepEqual(rules(raw => { raw.shots[0].env = 'studio'; raw.shots[0].props.push({ id: 'cup', type: 'beaker', at: 'left', size: 0.5 }); }), []);
});

test('text-repeats-caption: a 4+ word label that is spoken word for word is an error; a different or one-word text is not', () => {
  const lab = text => rules(raw => { raw.shots[0].actions.push({ at: 'reflects', do: 'label', prop: 'earth', text }); });
  const e = lab('says the sky is');
  assert.deepEqual(e.map(x => x.path), ['story.text-repeats-caption']);
  assert.match(e[0].message, /label "says the sky is" in shot "one" repeats the caption/);
  assert.deepEqual(lab('BLUE SKY?'), []);
  assert.deepEqual(lab('the ocean'), []);
  assert.deepEqual(lab('OCEAN'), []);
});

test('text-repeats-caption: a text with a digits figure (the storyboard\'s number-with-unit rule) is exempt; the same words as a label, or a text of number words, are not', () => {
  // Words 1 to 5 ("says the sky is blue") become "hundreds of millions of years".
  const words = MINI_WORDS.map((w, i) => (i >= 1 && i <= 5 ? { ...w, text: ['hundreds', 'of', 'millions', 'of', 'years'][i - 1] } : w));
  const run = action => {
    const raw = miniShow();
    raw.shots[0].actions = [{ at: 'Everyone', do: 'appear', prop: 'moon' }, action];
    const r = resolveShow(raw, words, catalog);
    assert.deepEqual(r.errors, []);
    return prerenderRules(r.show, catalog).errors.map(x => x.path);
  };
  assert.deepEqual(run({ at: 'reflects', do: 'text', text: 'Hundreds of millions of years', style: 'title' }), ['story.text-repeats-caption']);
  assert.deepEqual(run({ at: 'reflects', do: 'text', text: '100s of millions of years', style: 'title' }), []);
  assert.deepEqual(run({ at: 'reflects', do: 'label', prop: 'earth', text: 'hundreds of millions of years' }), ['story.text-repeats-caption']);
});

test('text-repeats-caption: a contraction in the spoken words ("it\'s") still matches the label\'s split words', () => {
  const words = MINI_WORDS.map((w, i) => (i >= 1 && i <= 4 ? { ...w, text: ["it's", 'made', 'of', 'salt'][i - 1] } : w));
  const raw = miniShow();
  raw.shots[0].actions = [{ at: 'Everyone', do: 'appear', prop: 'moon' }, { at: 'reflects', do: 'label', prop: 'earth', text: "IT'S MADE OF SALT" }];
  const r = resolveShow(raw, words, catalog);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(prerenderRules(r.show, catalog).errors.map(x => x.path), ['story.text-repeats-caption']);
});

test('container-floating: a beaker on a dark studio floor seen from the front is an error; a table, a high angle or a lighter colour fixes it', () => {
  const dark = (env, extra = [], angle) => rules(raw => {
    raw.shots[0].env = env;
    if (angle) raw.shots[0].camera = { angle };
    raw.shots[0].props.push({ id: 'cup', type: 'beaker', at: 'left', size: 0.5 }, ...extra);
  });
  const e = dark({ type: 'studio', color: '#1a2f45', haze: 0 });
  assert.deepEqual(e.map(x => x.path), ['story.container-floating']);
  assert.match(e[0].message, /prop "cup" \(beaker\) in shot "one" seems to float in a black void: .*brightness 42 of 255.*"front" angle/);
  assert.match(e[0].hint, /brightness 55 or more/);
  assert.deepEqual(dark({ type: 'studio', color: '#1a2f45' }, [{ id: 'tb', type: 'table', at: 'left' }]), []);
  assert.deepEqual(dark({ type: 'studio', color: '#1a2f45' }, [], 'high'), []);
  assert.deepEqual(dark({ type: 'studio', color: '#4a6a8f' }), []);
  assert.deepEqual(dark({ type: 'lab', color: '#1d2733' }), []);
});

test('container-floating: a studio "color" of "accent" is measured as the show\'s accent colour', () => {
  const acc = accent => rules(raw => {
    raw.style = { accent };
    raw.shots[0].env = { type: 'studio', color: 'accent' };
    raw.shots[0].props.push({ id: 'cup', type: 'beaker', at: 'left', size: 0.5 });
  }).map(x => x.path);
  assert.deepEqual(acc('#101418'), ['story.container-floating']);
  assert.deepEqual(acc('#4a6a8f'), []);
});

test('container-floating: every colour of a colour dial counts (a list, or "spectrum")', () => {
  const dial = colors => rules(raw => {
    raw.dials = { d: { start: 0, keys: [{ at: 'sky is blue', to: 1 }] } };
    raw.shots[0].env = { type: 'studio', color: { dial: 'd', colors } };
    raw.shots[0].props.push({ id: 'cup', type: 'beaker', at: 'left', size: 0.5 });
  }).map(x => x.path);
  assert.deepEqual(dial(['#4a6a8f', '#1a2f45']), ['story.container-floating']);   // one dark colour in the list is enough
  assert.deepEqual(dial(['#4a6a8f', '#6a8aaf']), []);
  assert.deepEqual(dial('spectrum'), []);   // the blue-to-red ramp is light enough on every step
});

test('sun-low: a sun whose centre is less than 1 above a beaker\'s top is an error; 1 or more above is not', () => {
  const sun = y => rules(raw => {
    raw.shots[0].env = 'studio';
    raw.shots[0].props.push({ id: 'bk', type: 'beaker', at: [0, 0, 0], size: 1.7 }, { id: 'sun', type: 'sun', at: [0.95, y, -0.2], size: 0.6 });
  });
  const e = sun(2);
  assert.deepEqual(e.map(x => x.path), ['story.sun-low']);
  assert.match(e[0].message, /sun "sun" in shot "one" is at y 2\.00, only 0\.30 above the top of "bk" \(beaker, top at y 1\.70\)/);
  assert.match(e[0].hint, /to 2\.70 or more/);
  assert.deepEqual(sun(2.7), []);
  const sunset = rules(raw => {
    raw.shots[0].env = { type: 'beach', time: 'sunset' };
    raw.shots[0].props.push({ id: 'g', type: 'glass_of_water', at: [0, 0, 0], size: 1 }, { id: 'sun', type: 'sun', at: [0.95, 1.6, -0.2], size: 0.6 });
  });
  assert.deepEqual(sunset.filter(x => x.path === 'story.sun-low'), []);   // sunset: low sun is allowed
});

test('below-floor: a lattice or ion cloud dipping under y 0 on a floor is an error; lifted clear, with no floor, or a stream of dots is not', () => {
  const on = (env, props, actions = []) => rules(raw => { raw.shots[0].env = env; raw.shots[0].props.push(...props); raw.shots[0].actions.push(...actions); }).filter(x => x.path === 'story.below-floor');
  const grass = { type: 'sky', ground: 'grass' };
  const e = on(grass, [{ id: 'lat', type: 'lattice', at: [0, -0.1, 0], size: 1.7 }]);
  assert.equal(e.length, 1, JSON.stringify(e));
  assert.match(e[0].message, /prop "lat" \(lattice\) in shot "one" dips 0\.60 below the floor \(its lowest point is at y -0\.60,/);
  assert.match(e[0].hint, /at y 0\.50 or higher/);   // its drawn atoms reach 0.50 below the "at" point (measured vertex by vertex), so "at" 0.5 puts the lowest point at y 0
  assert.deepEqual(on(grass, [{ id: 'lat', type: 'lattice', at: [0, 1, 0], size: 1.7 }]), []);
  assert.deepEqual(on('space', [{ id: 'lat', type: 'lattice', at: [0, -0.1, 0], size: 1.7 }]), [], 'no floor in space');
  const hex = on(grass, [{ id: 'lat', type: 'lattice', arrangement: 'hex', at: [0, -0.1, 0], size: 1.7 }]);
  assert.equal(hex.length, 1, 'a standing block sunk into the floor');
  assert.match(hex[0].message, /dips 0\.10 below the floor \(its lowest point is at y -0\.10,/);   // a standing prop's "at" y is its base
  assert.match(hex[0].hint, /at y 0\.00 or higher/);
  assert.deepEqual(on(grass, [{ id: 'lat', type: 'lattice', arrangement: 'hex', at: [0, 0, 0], size: 1.7 }]), []);
  const mv = on(grass, [{ id: 'na', type: 'particles', shape: 'sphere', at: [0, 1, 0], size: 1 }], [{ at: 'reflects', do: 'move', prop: 'na', to: [0, 0.1, 0], over: 1 }]);
  assert.equal(mv.length, 1, 'a move target under the floor');
  assert.match(mv[0].message, /prop "na" \(particles\) in shot "one" dips 0\.37 below the floor \(its lowest point is at y -0\.37,/);
  assert.match(mv[0].hint, /at y 0\.47 or higher/);
  assert.deepEqual(on(grass, [{ id: 'st', type: 'particles', shape: 'stream', at: [0, 0.3, 0], size: 1 }]), []);
});

// With spread 0 every dot sits at the centre, so the reach is exact: (wobble 0.04 min(1, 3 speed) + dot / 2) / (1 + 2 dot) sizes (the normaliser).
test('below-floor: a particles cloud\'s lowest point counts the normaliser, the wobble and a "scale" target', () => {
  const on = (props, actions = []) => rules(raw => { raw.shots[0].env = { type: 'sky', ground: 'grass' }; raw.shots[0].props.push(...props); raw.shots[0].actions.push(...actions); }).filter(x => x.path === 'story.below-floor');
  // speed 1, dot 0.1: (0.04 + 0.05) / 1.2 = 0.075 of size 2 = 0.15 below its centre at y 0.05.
  const e = on([{ id: 'dots', type: 'particles', dot: 0.1, spread: 0, speed: 1, at: [0, 0.05, 0], size: 2 }]);
  assert.equal(e.length, 1, JSON.stringify(e));
  assert.match(e[0].message, /prop "dots" \(particles\) in shot "one" dips 0\.10 below the floor \(its lowest point is at y -0\.10,/);
  assert.match(e[0].hint, /Put "dots" at y 0\.15 or higher/);
  // speed 0 (no wobble): 0.1 / 1.4 of size 2 = 0.14 below y 0.3, clear; scaled to 3 it is 0.43 below, so it dips 0.13.
  const still = { id: 'dots', type: 'particles', dot: 0.2, spread: 0, speed: 0, at: [0, 0.3, 0], size: 2 };
  assert.deepEqual(on([still]), []);
  const sc = on([still], [{ at: 'reflects', do: 'scale', prop: 'dots', to: 3, over: 0.5 }]);
  assert.equal(sc.length, 1, JSON.stringify(sc));
  assert.match(sc[0].message, /dips 0\.13 below the floor \(its lowest point is at y -0\.13,/);
  assert.match(sc[0].hint, /at y 0\.43 or higher/);
});

test('below-floor: a glowing dot reaches only the visible part of its sprite (0.27 of 1.1 dot tan 20°, whatever the size); a solid ball reaches dot / 2, shrunk and sized', () => {
  const on = (look, y, dot = 0.1) => rules(raw => { raw.shots[0].env = { type: 'sky', ground: 'grass' }; raw.shots[0].props.push({ id: 'd', type: 'particles', look, dot, spread: 0, speed: 0, at: [0, y, 0], size: 2 }); }).filter(x => x.path === 'story.below-floor');
  // dot 0.1, size 2, at y 0.02: balls reach 0.05 / 1.2 * 2 = 0.083 below the centre (dip 0.06); dots reach 0.27 * 0.11 tan 20° = 0.011 (the glow texture's alpha is (1 - r)^2.2, half at r 0.27; clear).
  assert.deepEqual(on('dots', 0.02), []);
  const b = on('balls', 0.02);
  assert.equal(b.length, 1, JSON.stringify(b));
  assert.match(b[0].message, /dips 0\.06 below the floor \(its lowest point is at y -0\.06,/);
  // battery-bulb "elec" at 12.71 s: lowest dot centre y -0.036 (dot 0.1): the glow's faint rim must not count (it did, and blocked the show).
  assert.deepEqual(on('dots', -0.036), []);
  // dots at y -0.1: centre plus the 0.011 visible sprite half, so dip 0.11 and hint y 0.01.
  const d = on('dots', -0.1);
  assert.equal(d.length, 1, JSON.stringify(d));
  assert.match(d[0].message, /dips 0\.11 below the floor \(its lowest point is at y -0\.11,/);
  assert.match(d[0].hint, /at y 0\.01 or higher/);
  // dot 0.3 at y -0.03: the visible sprite half is 0.27 * 0.33 tan 20° = 0.032 (dip 0.06, hint 0.03); balls 0.15 / 1.6 * 2 = 0.19 (dip 0.22).
  const big = on('dots', -0.03, 0.3);
  assert.equal(big.length, 1, JSON.stringify(big));
  assert.match(big[0].message, /dips 0\.06 below the floor \(its lowest point is at y -0\.06,/);
  assert.match(big[0].hint, /at y 0\.03 or higher/);
  assert.match(on('balls', -0.03, 0.3)[0].message, /dips 0\.22 below the floor/);
  assert.deepEqual(on('dots', 0, 0.3), []);
});

// The spread of a cloud follows dial "d": 0.3, then 2.2 from "says" (0.36 s, over 0.3 s), then 0.3 again from "That's" (3.66 s). No action ends in between.
test('below-floor: a dip between action ends (a dial ramping a spread) is found, and the hint allows for the widest spread', () => {
  const on = (y, moveTo) => rules(raw => {
    raw.dials = { d: { start: 0, keys: [{ at: 'says', to: 1, over: 0.3 }, { at: "That's", to: 0, over: 0.3 }] } };
    raw.shots[0].env = { type: 'sky', ground: 'grass' };
    raw.shots[0].props.push({ id: 'na', type: 'particles', shape: 'sphere', look: 'balls', dot: 0.12, count: 10, at: [0, y, 0], size: 1, spread: { dial: 'd', to: [0.3, 2.2] } });
    if (moveTo !== undefined) raw.shots[0].actions.push({ at: "That's", do: 'move', prop: 'na', to: [0, moveTo, 0], over: 0.3 });
  }).filter(x => x.path === 'story.below-floor');
  // At y 0.3 the shot's start and end (spread 0.3) are clear; at spread 2.2 the cloud reaches 0.54 below its centre.
  const e = on(0.3);
  assert.equal(e.length, 1, JSON.stringify(e));
  assert.match(e[0].message, /dips 0\.24 below the floor \(its lowest point is at y -0\.24, at 0\.74 s\)/);
  assert.match(e[0].hint, /at y 0\.54 or higher/);
  // Worst dip at the move's end (y 0.05, spread 0.3), but the hint is the widest reach (spread 2.2), so following it is clean.
  const mv = on(1, 0.05);
  assert.equal(mv.length, 1, JSON.stringify(mv));
  assert.match(mv[0].message, /dips 0\.10 below the floor \(its lowest point is at y -0\.10, at 3\.91 s\)/);
  assert.match(mv[0].hint, /at y 0\.54 or higher/);
  assert.deepEqual(on(0.54, 0.54), []);
});

test('below-floor: an asteroid on a floor is checked (how-can-hail-form-on-a-warm-day "giant" hailstone); one high in the sky is not flagged', () => {
  const on = y => rules(raw => { raw.shots[0].env = { type: 'sky', ground: 'grass' }; raw.shots[0].props.push({ id: 'big', type: 'asteroid', at: [0, y, 0], size: 1.1 }); }).filter(x => x.path === 'story.below-floor');
  const e = on(0.3);
  assert.equal(e.length, 1, JSON.stringify(e));
  assert.match(e[0].message, /prop "big" \(asteroid\) in shot "one" dips 0\.05 below the floor \(its lowest point is at y -0\.05, at 4\.90 s\)/);
  assert.match(e[0].hint, /at y 0\.35 or higher/);
  assert.deepEqual(on(3), []);
});

test('below-floor: a tumbling asteroid is measured at the sample time, vertex by vertex (not by its build-time box)', () => {
  const raw = miniShow();
  raw.shots[0].env = { type: 'sky', ground: 'grass' };
  raw.shots[0].props.push({ id: 'big', type: 'asteroid', at: [0, 0.3, 0], size: 1.1 });
  const r = resolveMini(raw), e = prerenderRules(r.show, catalog).errors.filter(x => x.path === 'story.below-floor');
  assert.equal(e.length, 1, JSON.stringify(e));
  const t = e[0].time, low = Number(/lowest point is at y (-?[\d.]+)/.exec(e[0].message)[1]);
  // The same pose measured with three's own precise box at that time.
  const p = r.show.shots[0].props.find(q => q.id === 'big'), pr = buildProp(p, { id: 'one' }, catalog, r.show.accent, 1), st = makeShotState(r.show.shots[0], catalog), s = st.propAt('big', t, true);
  pr.inst.update(t, s);
  pr.wrapper.position.set(...s.position);
  pr.wrapper.rotation.set(...s.rotation.map(d => d * Math.PI / 180));
  pr.wrapper.scale.setScalar(p.size * s.scale);
  const real = new THREE.Box3().setFromObject(pr.wrapper, true).min.y;
  assert.ok(Math.abs(real - low) < 0.01, `rule ${low} vs measured ${real}`);
  assert.ok(Math.abs(0.3 - pr.halfHeight * 1.1 - low) > 0.005, 'differs from the build-time box bound');
});

test('below-floor: a bob, shake or pulse on a floating prop counts, a shake at its true peak (the asteroid rests at y 0.6 or 0.35, size 1, about 0.35 below its centre); on a standing prop a bob or shake is not checked', () => {
  const on = (props, actions) => rules(raw => { raw.shots[0].env = { type: 'sky', ground: 'grass' }; raw.shots[0].props.push(...props); raw.shots[0].actions.push(...actions); }).filter(x => x.path === 'story.below-floor');
  const ast = y => [{ id: 'b', type: 'asteroid', at: [0, y, 0], size: 1 }];
  const fx = (y, action, props = ast(y)) => on(props, [{ at: 'reflects', prop: 'b', ...action }]);
  assert.deepEqual(fx(0.6, { do: 'bob', height: 0.2 }), []);   // 0.6 - 0.2 - 0.35 = 0.05: clear
  const bob = fx(0.6, { do: 'bob', height: 0.4 });   // 0.6 - 0.4 - about 0.31 = -0.11 (the bob's trough is sampled exactly)
  assert.equal(bob.length, 1, JSON.stringify(bob));
  assert.match(bob[0].message, /dips 0\.11 below the floor \(its lowest point is at y -0\.11,/);
  assert.match(bob[0].hint, /at y 0\.71 or higher/);   // about 0.31 + 0.4
  const pulse = fx(0.35, { do: 'pulse', strength: 1 });   // size doubles: its lowest point drops from 0.35 below the centre to 0.70
  assert.equal(pulse.length, 1, JSON.stringify(pulse));
  assert.match(pulse[0].message, /dips 0\.25 below the floor \(its lowest point is at y -0\.25,/);
  assert.match(pulse[0].hint, /at y 0\.60 or higher/);
  assert.deepEqual(fx(0.6, { do: 'pulse', strength: 1 }), []);
  // A shake is judged at its true peak, strength x 0.12 down (0.24 at strength 2), the same figure the writer prompt gives: not at 0.1 s samples of its noise.
  const shake = fx(0.35, { do: 'shake', strength: 2 });
  assert.equal(shake.length, 1, JSON.stringify(shake));
  assert.match(shake[0].message, /dips 0\.19 below the floor \(its lowest point is at y -0\.19,/);
  assert.match(shake[0].hint, /at y 0\.54 or higher/);   // 0.30 + 0.24
  assert.deepEqual(fx(0.6, { do: 'shake', strength: 2 }), []);
  assert.deepEqual(fx(0.54, { do: 'shake', strength: 2 }), [], 'the hint\'s y is clean');
  // A standing block: the ground hides a base that dips for a moment, so its bob and shake are not checked (the hint would leave it hovering all shot); a pulse swells it upward.
  const hex = [{ id: 'b', type: 'lattice', arrangement: 'hex', at: [0, 0, 0], size: 1 }];
  assert.deepEqual(fx(0, { do: 'bob', height: 0.2 }, hex), []);
  assert.deepEqual(fx(0, { do: 'shake', strength: 2 }, hex), []);
  assert.deepEqual(fx(0, { do: 'pulse', strength: 1 }, hex), []);
});

test('below-floor: a prop may sink into a water ground (sea, sky over ocean, mid-river), not into a river bank', () => {
  const on = env => rules(raw => { raw.shots[0].env = env; raw.shots[0].props.push({ id: 'lat', type: 'lattice', arrangement: 'hex', at: [0, -0.4, 0], size: 1 }); }).filter(x => x.path === 'story.below-floor');
  assert.deepEqual(on({ type: 'sky', ground: 'ocean' }), []);   // zz-ch2-ice "hook" sinks to y -0.4 on purpose
  assert.deepEqual(on('ocean'), []);
  assert.deepEqual(on({ type: 'riverside', spot: 'river' }), []);
  assert.equal(on({ type: 'riverside', spot: 'bank' }).length, 1);
  assert.equal(on({ type: 'sky', ground: 'ice' }).length, 1);
});

// The same pose as stage.js (placeProp, then inst.update), measured with three's own precise box: an independent check of the rule's lowest point.
const posedLow = (show, shotIndex, id, t, edit = s => s) => {
  const shot = show.shots[shotIndex], p = shot.props.find(q => q.id === id), s = edit(makeShotState(shot, catalog).propAt(id, t, true));
  const pr = buildProp(p, { id: p.declaredIn || shot.id }, catalog, show.accent, 1), k = p.size * s.scale;
  if (pr.inst.update) pr.inst.update(t, s);
  pr.wrapper.position.set(s.position[0], s.position[1] - (p.floats ? 0 : (0.5 - pr.halfHeight) * k), s.position[2]);
  pr.wrapper.rotation.set(...s.rotation.map(d => d * Math.PI / 180));
  pr.wrapper.scale.setScalar(k);
  return new THREE.Box3().setFromObject(pr.wrapper, true).min.y;
};
const lowOf = e => Number(/lowest point is at y (-?[\d.]+)/.exec(e.message)[1]);

test('below-floor: a turned particles cloud counts its turned dots (a ring stood on edge by "rotate")', () => {
  const ring = (y, rotate) => { const raw = miniShow(); raw.shots[0].env = { type: 'sky', ground: 'grass' }; raw.shots[0].props.push({ id: 'r', type: 'particles', shape: 'ring', at: [0, y, 0], size: 2, rotate }); return resolveMini(raw).show; };
  const of = show => prerenderRules(show, catalog).errors.filter(x => x.path === 'story.below-floor');
  assert.deepEqual(of(ring(0.2, [0, 0, 0])), [], 'lying flat the ring is only 0.08 thick');
  const show = ring(0.2, [90, 0, 0]), e = of(show);
  assert.equal(e.length, 1, JSON.stringify(e));
  assert.match(e[0].message, /prop "r" \(particles\) in shot "one" dips 0\.74 below the floor \(its lowest point is at y -0\.74, at 0\.15 s\)/);
  assert.match(e[0].hint, /Put "r" at y 0\.94 or higher/);
  // The posed build without its wobble (speed 0) reaches less low by the wobble's worst case, which the rule adds: 0.04 x 0.9 (speed 0.3), shrunk by 1 / (1 + 2 x 0.06) and sized 2 = 0.064.
  const real = posedLow(show, 0, 'r', e[0].time, s => ({ ...s, params: { ...s.params, speed: 0 } }));
  assert.ok(Math.abs(real - lowOf(e[0]) - 0.064) < 0.01, `rule ${lowOf(e[0])} vs posed ${real}`);
  assert.deepEqual(of(ring(0.94, [90, 0, 0])), [], 'the hint\'s y is clean');
  // A stream turned on end: its dots flow along x over the whole box, so the whole x range counts.
  const st = rules(raw => { raw.shots[0].env = { type: 'sky', ground: 'grass' }; raw.shots[0].props.push({ id: 's', type: 'particles', shape: 'stream', at: [0, 0.3, 0], size: 1, rotate: [0, 0, 90] }); }).filter(x => x.path === 'story.below-floor');
  assert.equal(st.length, 1, JSON.stringify(st));
  assert.match(st[0].message, /dips 0\.21 below the floor/);
  assert.match(st[0].hint, /at y 0\.51 or higher/);
});

test('below-floor: a standing prop turned about x or z ("rotate" or "spin") is posed and measured; the hint lifts it while it is turned', () => {
  const box = (extra, y = 0, actions = []) => { const raw = miniShow(); raw.shots[0].env = { type: 'sky', ground: 'grass' }; raw.shots[0].props.push({ id: 'b', type: 'box', at: [0, y, 0], size: 1, ...extra }); raw.shots[0].actions.push(...actions); return resolveMini(raw).show; };
  const of = show => prerenderRules(show, catalog).errors.filter(x => x.path === 'story.below-floor');
  const show = box({ rotate: [0, 0, 45] }), e = of(show);
  assert.equal(e.length, 1, JSON.stringify(e));
  assert.match(e[0].message, /prop "b" \(box\) in shot "one" dips 0\.16 below the floor \(its lowest point is at y -0\.16, at 0\.15 s\)/);
  assert.match(e[0].hint, /^"b" stands on the floor but is turned \(its "rotate" or a "spin" about x or z\), so a corner reaches 0\.16 below its base: while it is turned, put it at y 0\.16 or higher/);
  assert.ok(Math.abs(posedLow(show, 0, 'b', e[0].time) - lowOf(e[0])) < 0.01, 'the same lowest point as three\'s precise box');
  assert.deepEqual(of(box({ rotate: [0, 0, 45] }, 0.16)), [], 'the hint\'s y is clean');
  assert.deepEqual(of(box({ rotate: [0, 45, 0] })), [], 'turned about y only, the base stays on the floor');
  // A flat slab (height 0.08) of size 2 stood on edge reaches 0.92 below its base (placeProp's drop for a flat prop included).
  const flat = box({ height: 0.08, size: 2, rotate: [90, 0, 0] }), f = of(flat);
  assert.equal(f.length, 1, JSON.stringify(f));
  assert.match(f[0].message, /dips 0\.92 below the floor \(its lowest point is at y -0\.92,/);
  assert.match(f[0].hint, /put it at y 0\.92 or higher/);
  assert.ok(Math.abs(posedLow(flat, 0, 'b', f[0].time) - lowOf(f[0])) < 0.01);
  assert.deepEqual(of(box({ height: 0.08, size: 2, rotate: [90, 0, 0] }, 0.92)), []);
  // A "spin" about z turns it on the way (zz-ch2-asteroid "dino" spins to 96° and lay cut by the floor); a spin about y does not dip.
  const sp = of(box({}, 0, [{ at: 'reflects', do: 'spin', prop: 'b', axis: 'z', speed: 0.125 }]));
  assert.equal(sp.length, 1, JSON.stringify(sp));
  assert.match(sp[0].message, /dips 0\.16 below the floor \(its lowest point is at y -0\.16, at 3\.40 s\)/);
  assert.deepEqual(of(box({}, 0, [{ at: 'reflects', do: 'spin', prop: 'b', axis: 'y', speed: 0.5 }])), []);
  // A fast spin (5 turns a second, 180° per 0.1 s sample) is sampled every 15° of its turn, so its 45° moments are seen.
  const fast = of(box({}, 0, [{ at: 'reflects', do: 'spin', prop: 'b', axis: 'z', speed: 5 }]));
  assert.equal(fast.length, 1, JSON.stringify(fast));
  assert.match(fast[0].message, /dips 0\.16 below the floor/);
  // A tilt only counts for the extra reach it adds over the same prop upright: debris and fire have meshes under their base even upright, so a few degrees must not flag them.
  const mesh = (type, rotate) => { const raw = miniShow(); raw.shots[0].env = { type: 'sky', ground: 'grass' }; raw.shots[0].props.push({ id: 'm', type, at: [0, 0, 0], size: 1, ...(rotate && { rotate }) }); return resolveMini(raw).show; };
  for (const [type, rotate] of [['debris', null], ['debris', [0, 0, 2]], ['debris', [3, 0, 0]], ['fire', [0, 0, 2]]]) assert.deepEqual(of(mesh(type, rotate)), [], `${type} ${rotate}`);
});

// notes-salt-orig: "water", "na", "cl" dipped in "ions" and "block"; a hint from "ions" alone left new dips in "block" and cost another repair round.
test('below-floor: one error per prop and scene, naming every shot it dips in, with a hint for its widest reach in all of them', () => {
  const on = (y, y2) => rules(raw => {
    raw.shots[0].env = { type: 'sky', ground: 'grass' };
    cont(raw);
    raw.shots[0].props.push({ id: 'na', type: 'particles', at: [0, y, 0], size: 1, speed: 0 });
    raw.shots[1].actions = [{ at: 'What if sunlight', do: 'scale', prop: 'na', to: 2, over: 0.3 }];
    if (y2 !== undefined) raw.shots[1].actions.push({ at: 'What if sunlight', do: 'move', prop: 'na', to: [0, y2, 0], over: 0.3 });
  }).filter(x => x.path === 'story.below-floor');
  const e = on(0.1);
  assert.equal(e.length, 1, JSON.stringify(e));
  assert.match(e[0].message, /prop "na" \(particles\) in shot "two" dips 0\.78 below the floor \(its lowest point is at y -0\.78, at 5\.35 s\), so it cuts into the floor\. It also dips in shot "one" \(0\.34 at 0\.15 s\)\.$/);
  assert.match(e[0].hint, /^Put "na" at y 0\.88 or higher \(the y of its "at" and of every "move" "to" in shots "one", "two";/);   // the scaled-up reach of "two", not 0.44 of "one"
  assert.deepEqual(on(0.88, 0.88), [], 'one repair with the hint\'s y clears both shots');
});
