The Python program ran the check on your scene and it did not pass. This is what came out:

---
{{OUTPUT}}
---

Fix every problem in the list, in `shows/{{SLUG}}/scene/` only. Fix the cause: do not remove a selfCheck, an `expect` or a `grows` line to make it pass, unless that line itself is wrong. Then look at stills of the places you changed. Make new stills even if an earlier run already fixed everything: without a new picture this step does not count as finished. Then run

`node shows/_scene-starter/render.mjs {{SLUG}} check`

until it ends with CHECK OK. Do not render the video. The rules from before still hold. This is the only repair chance.
