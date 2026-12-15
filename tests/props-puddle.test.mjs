// Tests of the puddle prop's writer-facing text: the kind names in the summary and the kind doc match the enum.
import test from 'node:test';
import assert from 'node:assert/strict';
import { meta } from '../kit/props/puddle.js';

test('kind enum, summary and kind doc use the same names (no "mud" as a kind)', () => {
  const kind = meta.params.kind;
  assert.deepEqual(kind.values, ['asphalt', 'dirt', 'cobbles']);
  assert.ok(!kind.values.includes('mud'));
  assert.match(meta.summary, /asphalt, dirt or cobbles: sky reflection/);
  assert.doesNotMatch(meta.summary, /\bmud\b/);
  assert.match(kind.doc, /dirt \(brown mud\)/);
});
