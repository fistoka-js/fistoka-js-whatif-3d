Your step: build the 3D scene for the video about: {{TOPIC}}

Read `tools/custom/build-brief.md` first. It is your brief and everything in it holds, except these points, where this prompt wins:
- Do NOT render the full video, do NOT run `frames`, and do NOT mix sound. After you finish, a Python program does all of that. Your work ends with a clean `check`.
- You may run only these two commands, spelled exactly like this:
  `node shows/_scene-starter/render.mjs {{SLUG}} stills <t1,t2,...> [width] [name]`
  `node shows/_scene-starter/render.mjs {{SLUG}} check`
- You cannot wait with `sleep`. If a command stops because under 2 GB of memory is free (exit 3), run it again, up to five times. If it still stops, finish and say so.
- Write only inside `shows/{{SLUG}}/scene/`. Your main file is `shows/{{SLUG}}/scene/scene.js`. To reuse a ready-made piece, read it in `shows/_parts/` and write a copy in your scene folder.
- `direction.md` is fixed too.

The direction for this topic is `shows/{{SLUG}}/direction.md`. The words and their times are in `words.json` and `timing.txt` there; the facts are in `SOURCES.md`. If the direction and the script disagree, the script wins.

The video length is END + {{TAIL}} seconds. Give `run()` its `shots` list with every cut, because reviewers get pictures of each cut from it. Include the sound events.

{{EXISTING}}

Look at your stills at a large size (width 540 or more, few per sheet) for the opening, the key mechanism and the ending. Then run `check` and fix everything it reports. It must end with CHECK OK.

Finish with a report under 300 words: what each shot shows with times, the last lines of `check`, the number of look-and-fix rounds, and an honest list of the weakest shots.
