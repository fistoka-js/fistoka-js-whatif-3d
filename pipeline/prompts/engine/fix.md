Your step: fix everything a reviewer found in the finished video. These are the reviewer's findings, word for word:

---
{{FINDINGS}}
---

Read `tools/custom/build-brief.md` for the rules and the known mistakes, `shows/_scene-starter/README.md` for the tools, and then `shows/{{SLUG}}/scene/scene.js`, `timing.txt`, `script.txt`, `direction.md` and `SOURCES.md` in the show folder.

- Fix every finding, minor ones too. If two findings conflict, settle it in favour of the science and the opening.
- If a finding is wrong, say which and why, with proof from a still or a file.
- Keep what works, the loop (last frame meets first) and the selfChecks. Take times from the words, never typed in.
- Guard against NaN pixels: no square root or power of a negative number, no division by zero, no normalising of a zero vector, in the code and in the shaders. They show up as black blocks or flashes.
- Work in {{ROUNDS}} look-and-fix rounds with large stills (width 540 or more, few per sheet). Look at each repaired shot again together with the cuts before and after it. Make new stills even if an earlier run already fixed everything: without a new picture this step does not count as finished.
- Never close or limit other programs.

You may run only these two commands, spelled exactly like this:
`node shows/_scene-starter/render.mjs {{SLUG}} stills <t1,t2,...> [width] [name]`
`node shows/_scene-starter/render.mjs {{SLUG}} check`
You cannot wait with `sleep`. The command itself waits up to 8 minutes in all for its turn at Chrome (other videos may be rendering) and until 2 GB of memory is free, so leave its time limit at the default (15 minutes here). If it still stops for one of these reasons (exit 3 or 4), run it once more. If it stops again, finish and say so.

Write only inside `shows/{{SLUG}}/scene/`. This wins over the brief: do NOT render the full video, do NOT run `frames`, do NOT mix sound. A Python program does that after you. The video length stays END + {{TAIL}} seconds. Your work ends when `check` says CHECK OK.

Finish with a report under 300 words: each finding and what you did about it, the last lines of `check`, and what is still weak.
