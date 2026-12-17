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
