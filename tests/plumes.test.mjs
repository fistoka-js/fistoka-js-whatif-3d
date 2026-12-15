// The draw order of see-through parts around steam (engine/plumes.js), through the real stage with a stand-in renderer that lists and sorts like three.js 0.160.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildStage } from '../kit/engine/stage.js';
import { catalog } from '../kit/engine/registry.js';
import { resolveMini } from './helpers.mjs';

const usual = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || b.z - a.z || a.id - b.id;

// Opens a one-shot show; at(t) draws it and returns the see-through parts in drawing order as { prop, renderOrder, ... }, the sorts the stage asked for and the stage.
function open(props, camera, actions = [], more = [], env = 'studio') {
  const { errors, show } = resolveMini({ format: 1, title: 'x', voice: { audio: 'voice.mp3', words: 'words.json' }, shots: [{ id: 'a', env, props, camera, actions }, ...more] });
  assert.deepEqual(errors, []);
  let asked, sort = null, items = [];
  const stage = buildStage(show, catalog, {
    getSize: v => v.set(540, 960),
    setTransparentSort(f) { asked.push(f); sort = f; },
    render(scene, camera) {
      const m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      items = [];
      scene.traverseVisible(o => {
        if (!o.isMesh && !o.isPoints && !o.isSprite && !o.isLine || ![o.material].flat()[0].transparent) return;
        if (o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere();
        const c = o.isSprite ? new THREE.Vector3().setFromMatrixPosition(o.matrixWorld) : (o.boundingSphere || o.geometry.boundingSphere).center.clone().applyMatrix4(o.matrixWorld);
        let w = o; while (w.parent && w.parent !== scene) w = w.parent;
        items.push({ object: o, id: o.id, groupOrder: 0, renderOrder: o.renderOrder, z: c.applyMatrix4(m).z, prop: w.name });
      });
      items.sort(sort || usual);
      const n = items.length;   // a sort must be a consistent total order
      if (sort) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) assert.equal(Math.sign(sort(items[i], items[j])), Math.sign(i - j), 'total order');
    },
  });
  return t => { asked = []; stage.render(t); return { items, asked, stage }; };
}
const draw = (props, angle = 'front', t = 1) => open(props, { move: 'still', angle })(t);
const steam = (id, at, size = 2, kind = 'wisp') => ({ id, type: 'steam_plume', kind, at, size });
const ice = (at, size = 0.8) => ({ id: 'ice', type: 'ice_cube', at, size });
const order = r => r.items.map(i => i.prop).filter(p => ['s', 's2', 'ice', 'x', 'y'].includes(p)).filter((p, i, a) => p !== a[i - 1]).join(' ');

test('ice behind steam is drawn before it, ice in front after it, with its own layers in order, from every angle', () => {
  for (const angle of ['front', 'high', 'low', 'three-quarter']) {
    const back = draw([steam('s', [0, 0, 0]), ice([0, 0.1, -1.1])], angle), front = draw([steam('s', [0, 0, 0]), ice([0, 0.1, 1.1])], angle);
    assert.equal(order(back), 'ice s', angle); assert.equal(order(front), 's ice', angle);
    for (const r of [back, front]) {
      assert.deepEqual(r.items.filter(i => i.prop === 'ice').map(i => i.renderOrder), [1, 2, 3]);
      assert.equal(r.items.at(-1).renderOrder, 999, 'the vignette stays last');
      const neg = r.items.filter(i => i.renderOrder < 0).length; assert.ok(neg && r.items.slice(0, neg).every(i => i.renderOrder < 0), 'floor and shadows stay first');
      assert.deepEqual(r.asked.map(f => typeof f === 'function'), [true, false], 'the default sort is put back after the frame');
    }
  }
  // seen from the other side of the plume the two swap
  assert.equal(order(draw([steam('s', [0, 0, 0]), ice([-1.1, 0.1, 0])], 'side')), 'ice s');
  assert.equal(order(draw([steam('s', [0, 0, 0]), ice([1.1, 0.1, 0])], 'side')), 's ice');
});

test('every prop that uses renderOrder > 0 for its layers goes to the right side of the steam', () => {
  const all = [['lightbulb'], ['fire'], ['laptop'], ['cell'], ['egg', { view: 'fried' }], ['hailstone'], ['beaker'], ['thermometer'], ['lungs'], ['shield_dome'], ['iceberg', { tank: true }], ['computer_chip', { kind: 'transistor' }], ['layer_stack'], ['harbor_pier'], ['terrain', { style: 'ocean' }]];
  for (const [type, extra] of all) for (const [z, want] of [[-1.3, 'x s'], [1.3, 's x']])
    assert.equal(order(draw([steam('s', [0, 0, 0]), { id: 'x', type, at: [0, 0.1, z], size: 1, ...extra }])), want, `${type} at z ${z}`);
});

test('tall steam seen from above: a low prop in front is in front, a floating one behind is behind (distance between centres gets this wrong)', () => {
  assert.equal(order(draw([steam('s', [0, 0, 0], 4, 'tower'), ice([0, 0, 1.12], 0.6)], 'high')), 's ice');
  assert.equal(order(draw([steam('s', [0, 0, 0], 4, 'tower'), ice([0, 2.6, -1.5], 0.6)], 'high')), 'ice s');
});

test('ice right above the steam: in front seen from above, behind seen from below', () => {
  assert.equal(order(draw([steam('s', [0, 0, 0], 1), ice([0, 1, 0], 0.6)], 'high')), 's ice');
  assert.equal(order(draw([steam('s', [0, 0, 0], 1), ice([0, 1, 0], 0.6)], 'low')), 'ice s');
});

test('several plumes: far plume, ice between, near plume; ice behind and a beaker in front at once', () => {
  assert.equal(order(draw([steam('s', [0, 0, 1]), ice([0, 0.1, 0], 0.7), steam('s2', [0, 0, -1])])), 's2 ice s');
  assert.equal(order(draw([steam('s', [0, 0, 0]), { id: 'x', type: 'beaker', at: [0.1, 0.1, 1.1], size: 0.7 }, ice([0, 0.1, -1.1])])), 'ice s x');
  // side by side plumes do not pull the ice in front of the one it stands behind
  assert.equal(order(draw([steam('s', [0, 0, 0]), steam('s2', [2.2, 0, 0.3]), ice([0, 0.1, -1])])).replace(/ ?s2/, ''), 'ice s');
});

test('a prop inside the steam, or around it, is drawn as before', () => {
  for (const x of [ice([0, 0.5, 0.05], 0.3), { id: 'x', type: 'shield_dome', at: [0, 0, 0], size: 5 }]) {
    const { items } = draw([steam('s', [0, 0, 0]), x]);
    assert.deepEqual(items.map(i => i.id), [...items].sort(usual).map(i => i.id));
  }
});

test('a geyser half sunk in the sea, its middle just above the surface: the water stays over the sunken part', () => {
  assert.equal(order(draw([steam('s', [0, 0.5, -0.8], 1.6, 'geyser'), { id: 'x', type: 'terrain', style: 'ocean', at: [0, 0, 0], size: 3 }])), 's x');
});

// A near beaker x beside the steam, partly over a farther beaker y that stands in front of the steam.
const beaker = (id, at, size) => ({ id, type: 'beaker', at, size });
const still = { move: 'still', angle: 'front' }, frames = (a, b) => Array.from({ length: Math.round((b - a) * 30) }, (_, i) => a + i / 30);

test('a near prop beside the steam stays over a farther prop in front of the steam', () => {
  assert.equal(order(draw([steam('s', [0, 0, 0]), beaker('y', [0.6, 0, 0.9], 1.5), beaker('x', [0.9, 0, 2.2], 0.8)])), 's y x');
});

test('the same two props keep their order while the steam fades in', () => {
  const at = open([steam('s', [0, 0, 0]), beaker('y', [0.6, 0, 0.9], 1.5), beaker('x', [0.9, 0, 2.2], 0.8)], still, [{ at: { time: 2 }, do: 'appear', prop: 's', style: 'fade', over: 1 }]);
  const seen = new Set(frames(1.8, 3.2).map(t => order(at(t))));
  assert.deepEqual([...seen], ['y x', 's y x']);
});

test('a near prop sliding sideways past the steam stays over the farther one', () => {
  for (const z of [2.2, 1.3]) {
    const at = open([steam('s', [0, 0, 0]), beaker('y', [0.6, 0, 0.9], z > 2 ? 1.5 : 0.5), beaker('x', [1.8, 0, z], 0.5)], still, [{ at: { time: 1 }, do: 'move', prop: 'x', to: [-1.8, 0, z], over: 4 }]);
    for (const t of frames(0.5, 5.5)) assert.equal(order(at(t)), 's y x', `z ${z}, t ${t.toFixed(2)}`);
  }
});

test('ice behind steam stays behind it however it is turned', () => {
  for (const z of [-1.4, -1.3]) for (let a = 0; a < 360; a += 5)
    assert.equal(order(draw([steam('s', [0, 0, 0]), { ...ice([0, 0, z], 2), rotate: [0, a, 0] }])), 'ice s', `z ${z}, turned ${a}`);
});

test('ice spinning behind steam never flips, over a full turn at 30 fps', () => {
  const at = open([steam('s', [0, 0, 0]), ice([0, 0, -0.9], 1.5)], still, [{ at: { time: 0 }, do: 'spin', prop: 'ice', speed: 0.2 }]);
  for (const t of frames(0, 5)) assert.equal(order(at(t)), 'ice s', `t ${t.toFixed(2)}`);
});

test('steam turned or spinning about its own column: ice and a laptop stay behind it or in front of it', () => {
  for (const kind of ['wisp', 'jet', 'tower', 'geyser']) for (const [type, size] of [['ice_cube', 1.5], ['laptop', 1.2], ['laptop', 1.5]]) for (const [z, want] of [[-0.9, 'x s'], [0.9, 's x']]) {
    const x = { id: 'x', type, at: [0, 0, z], size }, name = `${kind}, ${type} ${size} at z ${z}`;
    // a laptop takes long to build: standing at every angle only with the geyser
    if (type === 'ice_cube' || kind === 'geyser' && size === 1.2) for (let a = 0; a < 360; a += 5) assert.equal(order(draw([{ ...steam('s', [0, 0, 0], 2, kind), rotate: [0, a, 0] }, x])), want, `${name}, turned ${a}`);
    for (const lean of [0, 0.6]) {
      const at = open([{ ...steam('s', [0, 0, 0], 2, kind), lean }, x], still, [{ at: { time: 0 }, do: 'spin', prop: 's', speed: 0.2 }]);
      for (const t of frames(0, 5)) assert.equal(order(at(t)), want, `${name}, lean ${lean}, t ${t.toFixed(2)}`);
    }
  }
});

test('steam lying down and rolling about its own column: a long prop behind it or in front of it', () => {
  for (const kind of ['wisp', 'geyser']) for (const [type, size] of [['ice_cube', 1.5], ['thermometer', 1.5]]) for (const [z, want] of [[-0.9, 'x s'], [0.9, 's x']]) for (let a = 0; a < 360; a += 5)
    assert.equal(order(draw([{ ...steam('s', [0, 0, 0], 2, kind), rotate: [a, 0, 90] }, { id: 'x', type, at: [0, 0, z], size }])), want, `${kind}, ${type}, z ${z}, rolled ${a}`);
});

test('ice straight above the steam and dipping into it still gets a side', () => {
  for (const [angle, want] of [['high', 's ice'], ['low', 'ice s']]) assert.equal(order(draw([steam('s', [0, 0, 0], 1), ice([0, 0.85, 0], 0.6)], angle)), want, angle);
});

test('camera going around: ice and steam change places only while they are apart on screen', () => {
  for (const z of [-1.4, 1.4]) for (const spin of [0, 0.2]) {
    const at = open([steam('s', [0, 0, 0]), ice([0, 0, z], 2)], { move: 'orbit', angle: 'side', amount: 1 }, [{ at: { time: 0 }, do: 'spin', prop: 'ice', speed: spin }]), seen = new Set();
    for (const t of frames(0, 7)) {
      const r = at(t), o = order(r), a = r.stage.propRect('ice'), b = r.stage.propRect('s'), eye = r.stage.camera.position.z * Math.sign(z);
      seen.add(o);
      // Measured: the steam's box ends 0.559 from the middle, the ice's nearest point over a full turn is 0.600 away, on both sides. A camera between the two sees a gap.
      if (a.x < b.x + b.w && b.x < a.x + a.w && (eye < 0.559 || eye > 0.6)) assert.equal(o, eye > 0.58 ? 's ice' : 'ice s', `z ${z}, spin ${spin}, t ${t.toFixed(2)}`);
    }
    assert.equal(seen.size, 2, 'both orders are seen');
  }
});

// A layered prop x behind the steam and a beaker y in front: their order never changes, whether the steam is there or not.
const layered = [['laptop', [0.1, 0.1, -0.9]], ['fire', [0.1, 0, -0.9]], ['ice_cube', [0.1, 0, -0.9]]];
const pair = ([type, at]) => [steam('s', [0, 0, 0]), { id: 'x', type, at, size: 1.2 }, beaker('y', [0.1, 0.1, 0.9], 0.9)];

test('the steam appears and disappears in every style: the props around it keep their order, and steam that stays in place is drawn between them', () => {
  for (const what of layered) for (const act of ['appear', 'disappear']) for (const style of catalog.actions[act].fields.style.values) for (const angle of ['front', 'high', 'low']) {
    const at = open(pair(what), { move: 'still', angle }, [{ at: { time: 2 }, do: act, prop: 's', style, over: 1 }]), name = `${what[0]}, ${act} ${style}, ${angle}`;
    const seen = [...new Set(frames(1.8, 3.2).map(t => order(at(t))))].sort();
    for (const o of seen) assert.equal(o.split(' ').filter(p => p !== 's').join(' '), 'x y', name);
    if (!['drop', 'fly_in', 'fly_out'].includes(style)) assert.deepEqual(seen, ['x s y', 'x y'], name);
  }
});

test('steam flying in from behind goes over a prop only once it has passed it', () => {
  const at = open(pair(layered[2]), still, [{ at: { time: 2 }, do: 'appear', prop: 's', style: 'fly_in', from: [0, 0, -4], over: 1 }]);
  assert.deepEqual([...new Set(frames(1.8, 3.2).map(t => order(at(t))))], ['x y', 's x y', 'x s y']);
});

test('a pulse, before or during its flight, does not change when steam flying past a beaker goes over it', () => {
  for (const env of ['studio', 'sky']) for (const strength of [0.25, 1, 2]) for (const when of [0.5, 2.9]) {
    const at = open([steam('s', [0, 0, -1.2]), beaker('x', [0.1, 0, 0.6], 1), { id: 'y', type: 'ice_cube', at: [0.1, 0, -3], size: 1 }], still, [
      { at: { time: when }, do: 'pulse', prop: 's', strength }, { at: { time: 2 }, do: 'disappear', prop: 's', style: 'fly_out', to: [0, 0, 3], over: 1.5 }], [], env);
    // at 3.1 s the steam is still behind the beaker, at 3.14 s it has passed it
    for (const t of frames(0.4, 3.49)) assert.equal(order(at(t)), t < 3.12 ? 'y s x' : 'y x s', `${env}, strength ${strength} at ${when}, t ${t.toFixed(2)}`);
  }
});

test('a prop that pulses keeps its side of the steam', () => {
  for (const env of ['studio', 'sky']) for (const [type, size, z] of [['laptop', 1.2, 0.6], ['ice_cube', 1.5, 0.9]]) for (const strength of [0.25, 0.5]) for (const [at, want] of [[-z, 'x s'], [z, 's x']]) {
    const f = open([steam('s', [0, 0, 0]), { id: 'x', type, at: [0, 0, at], size }], still, [{ at: { time: 1 }, do: 'pulse', prop: 'x', strength }], [], env);
    for (const t of frames(0.9, 1.6)) assert.equal(order(f(t)), want, `${env}, ${type} at z ${at}, strength ${strength}, t ${t.toFixed(2)}`);
  }
});

test('a prop that grows in or shrinks away keeps its side of the steam', () => {
  for (const kind of ['wisp', 'jet', 'tower']) for (const [act, style] of [['appear', 'pop'], ['appear', 'grow'], ['disappear', 'shrink'], ['disappear', 'pop']]) for (const [z, want] of [[-0.8, 'ice s'], [0.8, 's ice']]) {
    const at = open([steam('s', [0, 0, 0], 2, kind), ice([0, 0, z], 1.5)], still, [{ at: { time: 1 }, do: act, prop: 'ice', style }]);
    assert.deepEqual([...new Set(frames(0.8, 1.7).map(t => order(at(t))))].sort(), [want, 's'].sort(), `${kind}, ${act} ${style} at z ${z}`);
  }
});

test('a prop that shakes at the edge of the steam does not flicker over and under it', () => {
  for (const strength of [0.5, 2]) for (let z = 0.6; z < 0.95; z += 0.01) for (const at of [-z, z]) {
    const f = open([steam('s', [0, 0, 0]), ice([0, 0, at], 1.5)], still, [{ at: { time: 1 }, do: 'shake', prop: 'ice', strength }]);
    assert.equal(new Set(frames(0.9, 1.7).map(t => order(f(t)))).size, 1, `z ${at.toFixed(2)}, strength ${strength}`);
  }
});

test('a lasting change of size counts: ice that grows until the steam stands in it is drawn as three.js does it, and changes once', () => {
  const at = open([steam('s', [0, 0, 0]), ice([0, 0, -0.9], 1.5)], still, [{ at: { time: 1 }, do: 'scale', prop: 'ice', to: 3 }]);
  assert.deepEqual(frames(0.9, 2).map(t => order(at(t))).filter((o, i, a) => o !== a[i - 1]), ['ice s', order(draw([steam('s', [0, 0, 0]), ice([0, 0, -0.9], 4.5)]))]);
});

test('steam that a later shot of the scene adds: no change of order where the camera glides on, also when jumping back in time', () => {
  const [s, ...others] = pair(layered[0]);
  const at = open(others, still, [], [{ id: 'b', start: { time: 3 }, continue: true, props: [s], camera: { ...still, glide: 1 }, actions: [{ at: { time: 4 }, do: 'appear', prop: 's', style: 'grow', over: 1 }] }]);
  assert.deepEqual([...new Set(frames(2.5, 5.5).map(t => order(at(t))))], ['x y', 'x s y']);
  assert.equal(order(at(1)), 'x y');
});

test('hidden steam and steam at amount 0 keep the order of the props around them', () => {
  for (const off of [{ hidden: true }, { amount: 0 }]) {
    const [s, ...others] = pair(layered[0]);
    assert.equal(order(draw([{ ...s, ...off }, ...others])), 'x y', JSON.stringify(off));
  }
});

// Close behind the steam, inside its box but behind all that is visible of it (bound(), checked along lines of sight). The ice behind the tower
// touches the farthest reach of the sway on a few frames, still behind it on every line of sight.
const close = [['geyser', 'laptop', 1, -0.75], ['geyser', 'fire', 1, -0.75], ['geyser', 'lightbulb', 0.8, -0.75], ['wisp', 'laptop', 0.8, -0.5], ['tower', 'lightbulb', 0.6, -0.5], ['tower', 'ice_cube', 0.6, -0.5], ['tower', 'ice_cube', 0.8, -0.5]];

test('a layered prop sliding past close behind the steam stays behind it on every frame', () => {
  for (const [kind, type, size, z] of close) {
    const at = open([steam('s', [0, 0, 0], 2, kind), { id: 'x', type, at: [-1.5, 0, z], size }], still, [{ at: { time: 1 }, do: 'move', prop: 'x', to: [1.5, 0, z], over: 4, ease: 'linear' }]);
    for (const t of frames(0.5, 5.5)) assert.equal(order(at(t)), 'x s', `${kind}, ${type} ${size} at z ${z}, t ${t.toFixed(2)}`);
  }
});

test('a layered prop standing close behind the steam is behind it', () => {
  for (const [kind, type, size, z] of [['geyser', 'laptop', 1, -0.75], ['geyser', 'fire', 1, -0.75], ['wisp', 'laptop', 0.8, -0.5], ['wisp', 'lightbulb', 0.8, -0.5], ['wisp', 'ice_cube', 0.6, -0.5]])
    assert.equal(order(draw([steam('s', [0, 0, 0], 2, kind), { id: 'x', type, at: [0, 0, z], size }])), 'x s', `${kind}, ${type} ${size} at z ${z}`);
});

test('small steam inside a dome is drawn as before, from every angle', () => {
  for (const size of [0.6, 1]) for (const angle of ['front', 'high', 'low', 'side']) {
    const { items } = draw([steam('s', [0.5, 0, 0.3], size), { id: 'x', type: 'shield_dome', at: [0, 0, 0], size: 3 }], angle);
    assert.deepEqual(items.map(i => i.id), [...items].sort(usual).map(i => i.id), `${size}, ${angle}`);
  }
});

test('seen from above, a small plume in front of a tall one is drawn after it', () => {
  for (const [kind, size, kind2, size2, z] of [['wisp', 3.2, 'wisp', 0.8, 0.65], ['tower', 4.8, 'jet', 1, 0.83], ['wisp', 4.2, 'tower', 0.9, 0.87]])
    assert.equal(order(draw([steam('s', [0, 0, 0], size, kind), steam('s2', [0, 0, z], size2, kind2)], 'high')), 's s2', `${kind} ${size}, ${kind2} ${size2} at z ${z}`);
});

test('no steam in the scene: the renderer keeps the sort of three.js', () => {
  assert.deepEqual(draw([ice([0, 0, 0]), { id: 'x', type: 'beaker', at: [0, 0, 1] }]).asked, []);
});
