Your step: build the 3D scene for the video about: {{TOPIC}}

Read `tools/custom/build-brief.md` first. It is your brief and everything in it holds, except these points, where this prompt wins:
- Do NOT render the full video, do NOT run `frames`, and do NOT mix sound. After you finish, a Python program does all of that. Your work ends with a clean `check`.
- You may run only these two commands, spelled exactly like this:
  `node shows/_scene-starter/render.mjs {{SLUG}} stills <t1,t2,...> [width] [name]`
  `node shows/_scene-starter/render.mjs {{SLUG}} check`
- You cannot wait with `sleep`. The command itself waits up to 8 minutes in all for its turn at Chrome (other videos may be rendering) and until 2 GB of memory is free, so leave its time limit at the default (15 minutes here). If it still stops for one of these reasons (exit 3 or 4), run it once more. If it stops again, finish and say so.
- Write only inside `shows/{{SLUG}}/scene/`. Your main file is `shows/{{SLUG}}/scene/scene.js`. To reuse a ready-made piece, read it in `shows/_parts/` and write a copy in your scene folder.
- `direction.md` is fixed too.

The direction for this topic is `shows/{{SLUG}}/direction.md`. The words and their times are in `words.json` and `timing.txt` there; the facts are in `SOURCES.md`. If the direction and the script disagree, the script wins.

The video length is END + {{TAIL}} seconds. Give `run()` its `shots` list with every cut, because reviewers get pictures of each cut from it. Include the sound events.

Give the viewer something new to look at every 2 to 3 seconds, as the brief says. Plan this before you build, and look for gaps of 4 seconds or more: reviewers report those.

{{EXISTING}}

Look at your stills at a large size (width 540 or more, few per sheet) for the opening, the key mechanism and the ending. Make new stills even if an earlier run already finished the scene: without a new picture this step does not count as finished. Then run `check` and fix everything it reports. It must end with CHECK OK.

Finish with a report under 300 words: what each shot shows with times, the last lines of `check`, the number of look-and-fix rounds, and an honest list of the weakest shots.
