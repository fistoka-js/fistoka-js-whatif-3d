# Parts: ready-made pieces to copy into the next video

Each file is one piece, taken from a finished video with its look unchanged. The comment at the top of each file has an example, the settings and the weak points.

## How to use one

1. Copy the file into your show's `scene/` folder (the renderer only serves that folder), for example `shows/_parts/eye.js` to `shows/<slug>/scene/eye.js`.
2. In `scene.js`: `import { makeEye } from './eye.js';`
3. Build it once, add it to your scene, and every frame call `look(...)` first and `update(...)` after it.
4. Change your copy as you like. Do not change the one in `_parts`.

`shows/zz-parts/scene/scene.js` shows every piece in use with a camera that works (that folder is on this computer only, not in git).

## The pieces

"Backdrop" = it fills the whole picture, sky or background included. You can put things in front of it, but you cannot place it in another scene. "Object" = you can place it in your own scene.

| Piece | File | Source show | Kind | Best camera distance | Cost |
|---|---|---|---|---|---|
| Eye, front view | `eye.js` | pupils | object | 42 to 60 (1 = 1 mm) | |
| Chameleon on a branch | `chameleon.js` | chameleon | object, with forest | 6 to 8.6 (head = 1) | |
| Volcano: whole, cut open, lava, blast | `volcano.js` | volcano | backdrop | 9 to 27 (mountain is 3.2 high) | first frame takes about 15 s |
| Rock that cracks and melts | `rock-lava.js` | volcano | backdrop | 5 to 8 | |
| Bubbles in glowing melt | `bubbles.js` | volcano | backdrop | 3 to 4.6 | |
| Storm cloud over fields | `cloud.js` | hail | backdrop | about 13 (1 = 1 km) | |
| Hailstone, whole or cut open | `hailstone.js` | hail | backdrop (mist) with a stone; your own background goes in `I.back` | 8 to 9 for a stone of radius 1 | |
| Light ray | `light-ray.js` | chameleon | object | 2 to 3 for a ray .05 wide | |
| DNA ladder | `dna.js` | dna | object, with fluid | about 13 (1 = 1 nm) | |
| Open sea, calm to rough | `sea.js` | roman | backdrop | camera 2 to 9 m above the water, under 5 m when stormy | |
| Forearm and hand | `arm.js` | tan | object | 18 to 31 (1 = 1 cm) | |

After the first frame, every piece takes about 0.1 s a frame or less on this computer.

## Settings that belong to a piece

- `volcano`, `rock-lava`, `bubbles`, `cloud`, `hailstone` and `sea` set the exposure and the bloom in `update()`; `eye` sets the exposure. If your next shot is something else, set them back there: `renderer.toneMappingExposure = 1; bloom.strength = .35;`
- `chameleon` and `dna` need `scene.environment = envMap`.
- `volcano`, `rock-lava`, `bubbles`, `cloud`, `hailstone` and `sea` also have slightly jagged edges. This smooths them; switch it off for the other shots with `fx.enabled = false`:

```js
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
const fx = new ShaderPass(FXAAShader); fx.uniforms.resolution.value.set(1 / W, 1 / H); composer.addPass(fx);
```

## Left in their shows

Too tied to one story to lift out: the harbour wall (roman), the lake and village (sun), the river valley and underwater view (ocean), the octopus, the DNA copying machines (dna), the watch and beach (tan), the eye muscles and the eye cut in half (pupils), the second chameleon that walks.
