// Pre-render rules (tools/lib/prerender-rules.mjs): a prop still fading out at the cut, and a ground patch on a background that has that ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { catalog } from '../kit/engine/registry.js';
import { prerenderRules } from '../tools/lib/prerender-rules.mjs';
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

test('ground-layer: road on a street and ocean_surface on an ocean are errors, once per scene', () => {
  for (const [env, type] of [['street', 'road'], ['ocean', 'ocean_surface']]) {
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
