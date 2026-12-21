# Asking Claude to change something

For Jacob. You do not need to know code. You need to say clearly what you want, which files, and what "done" looks like. Every helper must obey `docs/HELPER-RULES.md`.

## Which model for what

| Job | Model |
|---|---|
| Build a new prop, a new environment, or any new visual group (needs taste and many look-and-fix rounds) | Opus |
| Fix a bug, change a number, edit docs, update tests | Sonnet |
| Review someone else's work (the "skeptic") | Sonnet, a fresh one each time |
| Play the paid model in files mode (read each prompt file, write each reply file) | Sonnet, reading every line of each prompt file |

## The habit: fixer, then skeptic

1. Give the task to one helper (the fixer). It changes files and reports real test output.
2. Start a new, separate helper (the skeptic). Give it only the original task and the list of changed files. It looks for problems and ends with `VERDICT: CLEAR` or `VERDICT: PROBLEMS`.
3. If PROBLEMS: paste the skeptic's report, word for word, to the fixer and ask it to fix every problem, nitpicks included. Then start another new skeptic.
4. Stop when two new skeptics in a row say CLEAR. Never reuse a skeptic. Never tell a skeptic what an earlier one found.

## Brief template (copy, then fill in the brackets)

```text
Read and obey docs/HELPER-RULES.md first. It is binding. Work only in E:\Youtube Project\whatif-3d. Do NOT commit. No paid calls, no uploads.

Task: [one or two plain sentences: what to change and why]

Files you may change: [list, for example kit/props/cat.js, kit/props/index.js]
Files you must not change: [list, or "everything else"]

Read first: [docs/AUTHORING.md, docs/PROP-BRIEF.md, the example file, ...]

Done means:
- [what Jacob will see, for example "a still sheet where the cat is recognisable"]
- .\.venv\Scripts\python.exe -m pytest tests/py -q passes
- npm test passes (never run node --test tests/)

Report (word limit in docs/HELPER-RULES.md): files changed with line counts, the real final test lines, the path of any picture you made, and anything you could not check. Paste the output; do not say "works" without running it.
```

## Prompt: build a missing prop from a NEEDS-PROPS file

Use this when the writer stopped with exit code 3 and wrote `shows/<slug>/NEEDS-PROPS.md`. An example of the format: `shows/black-hole-light/NEEDS-PROPS.md`. Use Opus.

```text
Read and obey docs/HELPER-RULES.md first. It is binding. Work only in E:\Youtube Project\whatif-3d. Do NOT commit. No paid calls, no uploads.

Task: build the prop described in shows/[slug]/NEEDS-PROPS.md. Read that file first. The section "The mechanism prop that is needed" is the design; the list under "Missing" is what must exist. Its named values (for example bend, mass) become animatable params with those names, 0 to 1 unless the file says otherwise.

Read, in this order: docs/AUTHORING.md (the add-a-prop steps), docs/PROP-BRIEF.md (what a good prop is), kit/props/ball.js and one prop close to the topic.

Do: follow "Add a prop" in docs/AUTHORING.md exactly. Make a scratch show shows/zz-[name]/ and look at stills of the prop at the low and the high value of every animatable param. Fix it until someone who has not seen the brief could name the object at phone size. Run node tools/catalog.mjs after the prop is registered.

Done means: the prop is registered in kit/props/index.js; docs/CATALOG.md and kit/catalog.json are regenerated; .\.venv\Scripts\python.exe -m pytest tests/py -q and npm test pass; node tools/validate.mjs zz-[name] passes; you looked at the sheet and say honestly how good it is (1 to 10).

Report (word limit in docs/HELPER-RULES.md): files changed with line counts, the real final test lines, the path of your sheet, your look score, and anything you dropped or could not check.
```

After the prop is built and reviewed, run the pipeline again (see `docs/HOW-IT-WORKS.md`, "The needs-props path"): in files mode (the default) first delete `shows/<slug>/llm/` (or at least the reply files from `01-script.reply.md` on), because earlier replies are replayed and the old "feasible: false" answer would stop the run again (api mode needs no deletion); for a one-off `--topic` run, then repeat the same command; for a queued topic, first move its file from `queue/needs-props/` back to `queue/pending/`. The writer reads `kit/catalog.json`, so it sees the new prop.

## Build every wanted prop at once (prop-factory swarm)

The writer notes missing props in two places: `shows/<slug>/NEEDS-PROPS.md` (a central gap, the run stops with exit code 3) and `shows/<slug>/writer.json` under `props_wanted` (a side gap, drawn with a stand-in). One tool gathers both. It reads files only, calls no model and builds nothing.

1. Run: `.\.venv\Scripts\python.exe tools\props_wanted.py` (every `shows/*/` folder), or name folders: `.\.venv\Scripts\python.exe tools\props_wanted.py shows\black-hole-light shows\hail-v2`.
2. It prints a JSON object with two lists. `"build"` is `[{"name": "snake_case", "what": "one-paragraph build brief"}]`. `"existing"` is `[{"name": "...", "existing": ["cat"], "what": "..."}]`: requests whose own wording names a prop the catalogue already has (for example "hair dryer pointing up" names `hair_dryer`; plurals count), so the reader should reuse or extend that prop, not build a new one. A catalogue name does not count when it is offered as an alternative ("a ray or wave"), or when the file's own look/params/change text says that prop cannot do it ("the existing beam only runs straight"); such a request stays under `"build"`. A name that is exactly a catalogue prop is left out. The same prop wanted by several shows is one entry that lists every show. When a NEEDS-PROPS.md with no build plan lists several missing parts under "The mechanism prop that is needed", they become one request that names all the parts. Names are the first three meaningful words of the missing text (small words like "a", "that", "can" are dropped), except a merged request, which takes the first clause of the mechanism paragraph as its name (for example the cat request is named "cartoon_cat"). Check the names and ask Claude to pick a better name when it builds. A folder that does not exist, or a `writer.json` that cannot be read, is named on the error line (stderr) and skipped; the list still prints but the exit code is 1, so the list may be incomplete.
3. Paste the `"build"` list to Claude and say: "Build these props with the prop-factory swarm, one per entry, using what as the brief. Use name as the prop name only if it is a clean short snake_case id; if it stops mid-phrase, shorten it to a clean short snake_case id first and tell me the final name." Do not paste `"existing"` into the swarm as new builds; look at each entry yourself and ask Claude to extend the named prop only if it truly cannot do the job. Each prop is built the way the prompt above says.
4. When the props are built and reviewed, rerun each video the way the last paragraph of the section above says (delete `shows/<slug>/llm/`, run the same command, or move the queued topic back to `queue/pending/`).

## Prompt: write the model's replies in files mode (free)

```text
Read and obey docs/HELPER-RULES.md first. Work only in E:\Youtube Project\whatif-3d. No paid calls, no uploads.

Run: .\.venv\Scripts\python.exe -m pipeline.run --topic "[topic]" --slug [slug] --llm files --no-upload
It stops with exit code 4 and says only that it waits for a reply file in shows/[slug]/llm/. Open that folder and find the .prompt.md file that has no matching .reply.md (the newest one; shows/[slug]/out/run.log also shows it). Read that whole prompt file in chunks of under 100 lines, including any worked example and the JSON shape the prompt asks for (not every prompt has a worked example). Write only the answer (for example the JSON) to the reply file with the same name but ending .reply.md. Run the same command again. Repeat until it finishes or exits 3 (needs props) or 1 (failed). Report the last output lines.
```

## Tips

- One task per brief. Small tasks come back better.
- Say which pictures to look at. Helpers must open the image files, not guess.
- If a helper says something works, ask for the pasted test output.
- Pushing to GitHub and uploading to YouTube are never part of a brief. You do those yourself.
