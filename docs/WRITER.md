# WRITER: topic -> script -> voice -> storyboard -> show.json

```
python -m pipeline.writer --topic "What if the Moon disappeared?" --slug moon-gone [--mode api|files]
```

The writer turns one topic into a finished show folder `shows/<slug>/`: `script.txt`, `voice.mp3`,
`words.json`, `storyboard.json` and `storyboard.md` (the picture plan; see step 4), `show.json`, plus `review.md`
(for a person) and `writer.json` (for the pipeline runner).
Code: `pipeline/writer.py` (the steps), `pipeline/llm.py` (talking to the model), `pipeline/prompts/`
(every word the model reads), `pipeline/catalog_text.py`, `pipeline/fact_check.py`, `pipeline/fallback.py`.
Tests: `tests/py/test_writer.py`, `test_storyboard.py`, `test_fact_check.py`, `test_fallback.py`, `test_catalog_text.py`
(fake model, fake voice, the real `node tools/validate.mjs`; no paid calls, no network).

## The steps

1. **Script and picture plan, together.** The model gets the topic, the script shape, the rules and the
   list of props (with what each can vary), and replies with `title`, `script`, `beats`, `description`,
   `tags`, `music_mood`, `feasible`, `mechanism_prop`, `missing`, `claims`.
   - Script shape: hook (ONE short question in the first sentence, at most 14 words, naming the subject; not answered) -> ONE mechanism
     followed through 2-3 zoom levels or stages, holding back the full answer -> a second, smaller question about a third of the way in -> one analogy shown as an object ->
     the payoff (answers the hook in plain words, naming its subject) -> ONE call to action, the required last line asking the viewer to comment their answer ("Comment your answer below."), never before the payoff. An optional loop-back (the comment line echoing the hook's words) is allowed only if it costs no words. One subject, one chain of cause and effect, 180-195 words counting that last line (the voice reads about
     3.3 words a second: voice stats of the sample shows ran 3.13 to 3.45 words a second, so 180 words is about 52 to 58 s and 195 words about 56 to 62 s; the aim is 186 words, which is about 54 to 59.5 s at those speeds, and a script over the 60 s limit is shortened).
   - `beats` has one entry per sentence: `subject` (the thing that stays on screen), `change` (what
     visibly changes while the sentence is spoken, as a verb; a camera move, a label, spin, bob, orbit, pulse or shake does not count) and `dial` (the number that drives it, if any).
     Two shape checks run with it (`hook_and_comment_problems`): the first sentence must end with a question mark and be at most 18 words (`HOOK_MAX_WORDS`, a number picked by the author, not from a source; the prompt asks for 14 or fewer, `HOOK_PROMPT_WORDS`, and the problem text sent to the rewrite quotes 14, so the model sees one limit), and no sentence before the last may ask for a comment. A payoff check (a late sentence naming the hook's subject) is NOT in code: the beat "subject" is often a stand-in prop and the payoff may use a pronoun or a synonym, so it would give false alarms; the storyboard reviewer judges it using `script_notes.md`.
     The beat check is tiny on purpose: it flags a change only when it is empty or exactly one of a short fixed list of phrases (`NO_VISIBLE_CHANGE` in `pipeline/writer.py`: "none", "nothing happens", "stays the same", "spins", "zoom in", "the camera pulls back", "a label appears", ...), ignoring case, apostrophes and end punctuation (any non-letter, non-digit at either end).
     Everything else passes, even when it is weak ("tilts up", "nothing moves except the lattice"); the show call and the story rules judge those.
     This is deliberate: a false alarm would use up the run's one rewrite, while a miss only gives a slightly weaker plan.
     If a sentence has no showable change, or the list
     does not match the sentences (a sentence ends at . ? or !, but not at "..." before a lowercase word, which the script prompt bans, and not after a common abbreviation or a dotted initialism such as "U.S.", "U.S.A.", "Dr.", "Mr.", "e.g." or "etc."; the script prompt asks for none, so a real sentence ending in one joins the next; a wrong count, or a beat whose copied `sentence` is clearly another sentence, judged on whole words, so "No dye." is not "No paint." and a sentence under 5 words must be copied almost exactly; case, quotes and apostrophes of any kind, spacing, punctuation ("U.S." is "US"), a thousands separator ("1,000" is "1000"), curly quotes after a full stop, a beat's own number and a cut-short copy of a longer sentence are fine; one changed word such as "black" for "white" is not, and a sentence that is only a number is matched as that text), the script is sent back (`script-rewrite`) before it is voiced. The
     same check runs on the fact-check redraft and on a shortened script, but there is ONE rewrite per
     run in total. If it is still wrong, review.md and `writer.json` (`beats_note`) say "script has
     sentences with no visible change" (or "the picture plan does not fit the script" for a wrong beat count or a missing subject), and the show call gets no plan (a wrong plan is worse than none). A script whose hook or comment line is still wrong after the rewrite is reported separately (review.md "STILL WRONG, the script shape", `writer.json` `shape_note` and `shape_problems`); the picture plan is fine then, and the show call still gets it.
   - If no prop can show the topic's central mechanism changing, the model answers `feasible: false` and
     one paragraph in `mechanism_prop` (what the needed prop looks like and what varies). Icons and bar
     charts are not allowed as a stand-in for the mechanism. The writer writes `NEEDS-PROPS.md` with that
     paragraph, the `missing` list and a build plan per missing prop (what it must look like, the params it needs, what it must change, the sentences that need it; the storyboard gap carries `params` and `must_change` for it; nothing is built until the owner approves), and stops with exit code 3; the runner then moves the topic to
     `queue/needs-props/`. This also applies when the beat rewrite (after the first script, the redraft or
     a shorten) answers `feasible: false`. Then `review.md` says which call stopped the run, that no show
     was made and no voice is used, and shows the last script the run accepted (never an unchecked redraft
     or rewrite) with its own claims and fact check (NEEDS FACT CHECK if that check flagged anything). If no script was accepted yet (the first call, or the beat rewrite of the first script, answered not feasible), `review.md` is headed with the slug and says "No script was accepted", and `writer.json` has no title, description, tags or beats;
     `writer.json` has `beats_note` and `shape_note` as null and `beat_problems` and `shape_problems` as empty lists for it (nothing is reported about a script that is not used). Voice files left from an earlier run
     (a reset in files mode) are voiced again to match that script, and an old `show.json` is not listed
     under Files.
   Square-bracket notes are removed from the script.
2. **Fact check.** A second call lists every claim in the script with a verdict. Any flagged claim
   (unsupported, contradicted, known misconception) causes ONE redraft (`script_redraft_user.md`: the
   current script and beats plus a corrections block); its beats are checked, then it is fact-checked
   again. A redraft that answers `feasible: false` stops the run like step 1 (exit 3). Anything still
   flagged goes into `review.md` under **NEEDS FACT CHECK**. "simplified" never flags. The fact check
   itself never stops the run.
3. **Voice.** Free Edge TTS by default, or free Kokoro on this computer if `tts_provider: kokoro` (`pipeline.voice.make_voice`; see `docs/AUDIO.md`; if Kokoro fails, Edge is used and `review.md` says so) makes `voice.mp3` and `words.json`. If the
   voice is longer than `max_seconds` (60 s), the model is asked once to shorten the script by the needed
   number of words (the prompt gives a word target; the target is never below 180 words (`WORD_FLOOR` in writer.py, also written in the shorten prompt as "never below N words") and wins over the usual 180-195 range at the top; with a new beat list, checked as in step 1; the shortened words always get their own fact check, `audit-shorten`, before they are voiced, so `final_audit`, the claims list and `review.md` describe the script that is voiced. The rewrite, redraft and shorten prompts each ask for a new `claims` list, because a reply with no `claims` does not keep the old list: the list is empty and `review.md` says so. If a redraft failed but the shortened script's audit is clean, nothing is marked NEEDS FACT CHECK; if the review cannot list a flagged claim it says so instead of printing an empty list), then it is voiced again. If that shortened script needs the one beat rewrite, the rewrite is told the same word target (it wins over the 180-195 word length). Two rules follow: a shortened script over the target is still used (it is shorter than the long one), and review.md's Voice line says it was over the target; a rewrite over the target is used only when it is no longer than the shortened script it replaces (review.md says so), otherwise it is not used: the shortened script is kept, voiced, and review.md says so. The finished video is the voice plus the 2.5 s ending tail (default `tail` in show.json; the music fades out after the last word), so about 57.5 to 62.5 s for a 55 to 60 s voice, 64.5 s at the very most (62 s voice plus the tail). The writer only re-voices when the script text changed, or when the voice setup changed (the provider, the Kokoro voice or speed, turning polish on or off, or, while polish is on, any `pause_*`, `eq_*`, `comp_*`, `room_*` or `polish_*` setting; with the defaults, old shows are not voiced again. In files mode the saved storyboard and show replies are replayed and will not match the new voice; in api mode they are made again, and paid for again)
   (`voice.stats.json` keeps a fingerprint, also of the long script a shorten replaced), so a resumed run
   never voices again and keeps the same word times. The voice files on disk always belong to the script
   in `script.txt` and `review.md`: if a resumed run ends up keeping the long script after all (for
   example the shorten reply was removed and answered badly), the long script is voiced again.
   Length limits: a script already at the 180-word floor is not shortened. If the voice is still over 60 s afterwards, up to 62 s is accepted (`voice_note` in `writer.json` and `review.md` says "ACCEPTED, a little over the limit"); more than 62 s fails the run (exit 1, `error` says the voice is too long). The limits are compared at the two decimals printed (62.004 s counts as 62.00 s). A shortened script, or a beat rewrite after a shorten, with fewer than 175 words (the 180-word floor minus a tolerance of 5, `WORD_FLOOR_TOLERANCE`, because the model counts approximately) is rejected in code: the earlier script is kept and `voice_note` (shorten) or the beat note (rewrite) says so; no extra model call is made.
4. **Storyboard** (setting `storyboard`, on by default; off = the old steps exactly). Strict scripting of
   the pictures before the show is built, because one blind show call used to decide everything.
   - `storyboard` call (`storyboard_system.md`, `storyboard_user.md`): gets the voiced sentences with their
     start and end times, the beat list and a short menu of the props (one line each) and the environments. It replies with JSON: the hook
     question, the one-sentence answer, the hero prop, a plain summary, the scenes, and for EVERY sentence its
     scene, the objects on screen (catalogue prop, look, place, what it stands for), the change (a visible event on a named object: it appears, moves, breaks, flips, fills), the camera,
     on-screen texts (`words`, the phrase that `starts` it, the sentence at whose start it `ends`: kept until the idea changes, at least
     2.5 s, the minimum always wins) and flows (`what`, `by` which prop, `from` and `to` prop names), plus the ending (the payoff
     sentence, comment line, what the picture does in the 2.5 s tail). An object the catalogue cannot draw well
     is a gap: `{"missing", "stand_in", "central"}`.
   - A code check (`storyboard_problems`): one entry per sentence; hook and answer not empty; hero is a prop
     the board uses (or a central gap's name); every ending field filled; objects on every sentence (at most 2
     in the first shot); a "change" on every sentence; catalogue prop names (and gap stand-ins); text 1 to 40
     characters, its phrases found in their sentence, on screen at least 2.5 s (`TEXT_MIN_SECONDS`); each
     flow has "from" and "to" (catalogue props or props on the board) and a catalogue prop in "by". Before
     this check the code fixes what is mechanical (`fix_text_ends`): a text on screen under 2.5 s gets the
     first later "ends" that keeps it up long enough ("end" at the latest), with no model call. Problems
     left here go straight to a repair, with no review call. These code-check repairs have their own budget
     (`CODE_CHECK_REPAIRS`, 2; then they use `storyboard_repairs`), so they never use up the repair the
     reviewer's problems need.
   - `storyboard-review` call (`storyboard_review_system.md`, `storyboard_review_user.md`): a separate,
     skeptical story editor checks (a) that each sentence's picture matches its words and the pictures alone
     tell the same story, (b) that the hook question is answered, (c) every named object is shown or a gap,
     (d) flow directions, (e) text kept long enough, (f) variety (S1 limit, no 3 sentences in a row with the same picture; no prop quota), (g) the ending, (h) central gaps, (i) the picture matches the words, sentence by sentence. It
     replies `{"verdict": "pass" | "problems", "problems": [{"sentence", "kind", "what", "fix", "blocking"}]}`.
     Its prop list (`{{CATALOG_NAMES}}`, `writer.review_system_prompt(cat, board, nums)`) is built again for
     every review round from the board being reviewed: each prop that board uses (`board_props`) gets the same
     menu line the storyboard writer saw (`catalog_text.menu_line`: kinds such as `shape=sphere|cube`, number
     ranges, what can change), so the reviewer does not call a real option a gap; every other prop stays one
     short "name: summary" line to keep this paid prompt small.
     `"blocking": true` means the picture would be wrong or confusing to a viewer (a named thing not shown, a
     wrong object, a broken flow); `false` is a polish note. Only blocking problems fail the review and go to
     repair; a missing `blocking` counts as blocking (old replies still parse). A "problems" verdict whose
     problems are all `false` is accepted as "pass". "pass" wins even when it lists points. Notes are
     kept only from the accepted review (review.md "Reviewer notes", storyboard.json and storyboard.md); in a
     round sent to repair only the blocking problems are used and the non-blocking points of that round are
     dropped (so if the run fails, "Problems left" lists blocking problems only). A problem with no
     "what" and no "fix" text is skipped; but if one of them was not marked `"blocking": false` and no readable
     blocking problem remains, the "problems" reply is unreadable (a failed round), so it never becomes a pass. The picture critic judges
     the finished pictures later anyway.
   - Review problems (or an unreadable reply): up to `storyboard_repairs` repairs (`storyboard-repair1`, a new review, and so on; default 1, which limits REVIEW repairs to one, because in the saved runs no show went from review problems to a pass on a second review repair (code-check repairs have their own budget, `CODE_CHECK_REPAIRS`); `storyboard_repair_user.md`); the repairs are numbered in order across both budgets. Each repair prompt also lists, briefly (last 5, each as the sentence number plus the problem text cut to 150 characters and its Fix cut to 120, each cut marked with "...", without the quoted sentence), the reviewer problems that earlier rounds already fixed (a problem an earlier review listed that the next review no longer does; problems are matched by sentence number such as "S17" (or "whole video") plus at least half the words of the shorter text (the quoted sentence `S17 "...":` is left out of the comparison), not by exact wording, because the reviewer rewords an open problem each time; a different problem on the same sentence is a new one, so the earlier fix is still listed) under "keep these fixed", so a repair does not undo them.
     Still problems after the last repair: if the board passed the code check and the last review was readable, the board is accepted with those REVIEWER problems as open notes: `writer.json` `storyboard.open_problems`, a line "ACCEPTED WITH OPEN PROBLEMS" plus "Problems left" in review.md, and an "OPEN STORYBOARD NOTES" part in the show prompt (only when there are any; `show_user_prompt(open_notes=...)`). The verdict stays `problems`. Code-check problems (shape, names, timing) or an unreadable reply or review after the last repair still fail the run (exit 1, status `failed`, `error` lists the problems left).
   - A gap with `"central": true` in the approved storyboard stops the run like a `feasible: false` script
     (NEEDS-PROPS.md, exit 3, the runner queues the topic in `queue/needs-props/`); so does a last
     storyboard that still has problems but also a central gap (it cannot be built anyway), but only when that
     last reply was readable: if the last repair reply was not, the older board is saved (storyboard.json says
     `last_reply_unusable`) and the run fails with exit 1 instead. Other gaps use their
     stand-in and are listed in `writer.json` `props_wanted` and in review.md's storyboard section.
   - `storyboard.json` (the plan plus the last review) and `storyboard.md` (a shot-by-shot plan to read) are
     written in the show folder, also when the run fails.
5. **Show.** The model gets the show rules, the compact catalogue (now including dials, bindings,
   continuing shots, `until` ramps and the camera's `fill` and `glide`; with a storyboard, full prop lines
   only for the props it chose, see "Changing the prompts" below), one worked example (the
   chameleon video), the script as numbered sentences with every word's start time, the beat list and, when
   the storyboard step ran, the approved storyboard as the source of truth.
   The rules ask for 2-4 main scenes (runs of `continue` shots) instead of a new room per sentence, a
   hero prop that stays, at least one dial bound to two or more things, cause and effect in the same
   frame, labels that only name parts, and nothing unchanged for more than 3.5 s. Pulse and shake are
   emphasis only (at most 3 pulses and 2 shakes in the video, a camera shake counts), particle clouds
   hold still between the words that need a change, and a second prop is added only when the sentence names it or something visibly happens to it (a single hero is fine).
   Its reply is written to `show.json` and checked with
   `node tools/validate.mjs --story-rules` (SPEC section 14: every sentence needs a change, no still
   stretch over 3.5 s). The writer accepts a show only with no errors, without the checker's
   `story.scenes` warning (more than 6 scenes; `story.subject`, the 30% rule, and `story.env`, ground life in a space environment, are only warnings now: the picture critic judges them)
   and at least one dial bound to two or more things in one scene (`story.dial`, checked in
   `writer.py`). With a storyboard it is also checked against it (`coverage_problems`, tolerant on
   purpose): every storyboard prop type (or a gap's stand-in) is in the show; every storyboard text is a
   label, text or count that shows it. The PROMPTS ask for a text kept until the idea changes (at least 2.5 s) for every
   spoken number with a unit, and a count only for a number without a unit. The CHECKER is more tolerant
   and also accepts a count. For example "2000 °C" is covered by the text "2000 °C" or "2000", or by a
   count to 2000 with unit "°C" or " degrees" (see `_overlay_tokens` and `text_covers` in `writer.py`).
   The checker rule: every number of the planned text must be in one overlay, and the number alone is
   enough; units like °, degrees, C, % and percent are one token; text without numbers needs 70 percent of its whole
   words in one overlay in order, so "0" never covers "2000 °C" and "hot" never covers "hotter"; a text in the last
   sentence may stay until the voice end plus the 2.5 s tail,
   starting within 1.5 s of its phrase and not gone more than 0.5 s before its `ends` sentence (the same words
   again in the next shot count as kept up, since a label, text or count ends with its shot; the times come from
   `validate.mjs --json`'s `overlays` list); and a wire, arrow or beam the storyboard gives a `from` and `to`
   does not run the other way (an end is tied to a prop by its id, or by an [x, y, z] point within 1 unit of
   the prop's x and z). A planned arrow, wire or beam that no end could be tied to still counts as there when,
   in a shot that runs during a sentence that plans it, one has its `from` within one prop size (its `size`, the
   larger end of a dial) of a `from` prop and its `to` within one prop size of a `to` prop, measured the same way
   (a prop's place is its `at` point or slot, the centre when it has none). The show is not changed: a bubble and
   its air both stand in the centre, so an arrow between their ids would have no length; the model's points stay.
   When two such props stand in one place, the direction is not checked. The repair message for a missing flow
   gives the exact form with the show's real prop ids, such as `{"type": "arrow", "from": "air", "to": "bubble"}`.
   These problems have paths starting with `storyboard.`. Otherwise the model gets its previous show plus those messages and must send a
   corrected file: up to `max_repairs` (3) repair rounds. The repair reply is only the shots that changed, `{"changed_shots": [complete shots]}` (plus `"dials"` for changed or new dials, `"remove_dials"`, and `"style"` or `"tail"` as whole new values; `format`, `voice` and `title` cannot be patched, `normalise_show` fills them; `kit/engine/show.js:26` lists the top-level fields, `:69-70` checks style and tail); code puts each into the previous show in place of the shot with the same `id` (`writer.apply_show_reply`), then runs the same normalise, checker and story checks as for a whole show. A reply that has a `"shots"` key is still taken as a whole show, which is how a fix that adds, removes, splits, merges or reorders shots is sent (the prompt says so, `pipeline/prompts/patch_reply.md`). A patch with an unknown top-level key, an unknown shot id, a repeated id, no changes or the wrong types fails like a reply that is not JSON. After a reply that was not JSON, or a bad patch, there is no previous show to patch (`show_step` sets `base = None`; the bad text is the `PREVIOUS` of the next repair), so that repair asks for the whole show. Before the checker runs, `normalise_show` (also on the picture-check repair) fixes three slips that always cost a round: capitals in a shot or prop id (the checker allows only a-z, 0-9 and dashes; `lower_ids` lower-cases the id and the fields that name it: a prop's `from` and `to`, an action's `prop`, `toward`, `around`, `onto` and `props`, and a camera's `focus`; an id whose lower-case form would equal another id, or is a place slot name, is left alone; icon ids are not touched), a number dial binding on a prop param or an environment `dialParams` param with no `"to"` gets `"to": [min, max]` from the catalogue (colour, place and bindings that have a `"to"` stay as they are), and an action's own `"offset"` beside a phrase `"at"` moves inside it (`"at": {"phrase": ..., "offset": ...}`). The number of errors of each attempt goes to `writer.json` (`first_errors`, `repair_errors`) and to the "How the show was made" list in `review.md`. The storyboard code check also reports more than 6 distinct `scene` values (the show checker's `story.scenes` limit). Other warnings of the accepted show are
   listed in `review.md`. A reply that is not valid JSON
   (after removing one code fence) counts as a failed round, and so does an API failure (refusal, answer
   cut off, outage after retries).
6. **Picture check.** `node tools/qa.mjs <slug> --no-video` draws the show. It skips the video checks because the writer runs before render and mix, so any video on disk is an old, unmixed one; the final check in `pipeline/run.py` measures the real video. If the result is `fail`, the model gets one
   repair round with the findings (the reply is the changed shots only, as for the repairs above; the critic's layout fix, `critic.repair_show(layout=True)`, works the same way, while its content repairs still return the whole show); the new show is validated and checked again, and the better of the
   two is kept. Still failing: the run is marked `qa: fail` (the runner decides what to do). If Chrome or
   2 GB of free memory is missing, QA is `not_run`. Lack of memory is tried again (`QA_TRIES` 3 tries,
   `QA_RETRY_WAIT` 60 s apart). A check that was tried and still did not run is never a pass: `writer.json`
   says `"qa_not_run": true`, and the runner's upload step then needs a final check of the video
   (`out/qa.json`, newer than the video) that ran and passed (`pass` or `warn`).
7. **Fallback.** If no reply validated, `pipeline/fallback.py` builds a plain show from the words alone
   (one shot per sentence or two, rotating environments and safe props, a prop the words name when the
   catalogue has it, 1-3 key words as text). It validates for any script (tested on 50 random scripts),
   but it is a slideshow, so it is checked WITHOUT the story rules and marked
   **"fallback: not good enough to publish"** at the top of `review.md` and in `writer.json`
   (`fallback_note`). The runner fails such a topic (`queue/failed/`) and never renders it for upload
   or uploads it; `python -m pipeline.run --allow-fallback` renders it for a local test only.
8. **Review files.** `review.md` and `writer.json` (below).

## The two modes

- **files** (the default; free). Every model call writes the exact prompt to
  `shows/<slug>/llm/<nn>-<purpose>.prompt.md` (system part, then user part) and waits for
  `shows/<slug>/llm/<nn>-<purpose>.reply.md`. When the reply file is missing the writer prints which file
  it is waiting for and exits with code 4. Write the reply (only the answer, e.g. the JSON) and run the
  same command again: earlier replies are replayed from disk and the run continues. This is how Jacob
  can make a video with his Claude subscription: a Claude Code agent reads each prompt file and writes the
  reply file. Purposes in order: `script`, (`script-rewrite`), `audit`, (`script-redraft`,
  (`script-rewrite`), `audit-redraft`), (`shorten`, (`script-rewrite`), `audit-shorten`), `storyboard`,
  `storyboard-review`, (`storyboard-repair1`, `storyboard-review`; `storyboard-repair2` and a review only when `storyboard_repairs` is 2 or more and the first repair is not enough),
  `show`, (`repair1`..`repair3`), (`qa-repair`); `script-rewrite` happens at most once; a storyboard repair
  whose code check fails is followed by the next repair, not a review; with `storyboard: false` the four
  storyboard purposes never appear. The file names start with a two-digit call
  number (`01-script`, `02-audit`, `03-storyboard`, `04-storyboard-review`, `05-show`); the number counts the
  calls actually made, so skipped optional steps leave no gap and a step that runs shifts every later number
  (`storyboard-review` appears once per review, each with its own number). Token counts in this mode are characters / 4 for text, plus ceil(w/28) x ceil(h/28) per picture.
  To start again from a step, delete that reply file and every later one.
  To reuse a show as a start, copy it with `python -m pipeline.copy_show SRC DST` (it leaves out `llm/`, `out/`, `review.md` and `upload.json`). `llm/.owner` holds the show's folder name; a hand-copied `llm/` whose tag names another show stops the run with an error, because its replies answer the other show's prompts.
  The agent playing the model must read every line of each prompt file, including the whole worked
  example and its OUTPUT JSON. A read tool in this setup replaced long reads with summaries, so read
  in chunks (for example under 100 lines). A re-test that skipped the example made a slideshow, while
  the same show step redone after the full read followed one subject.
- **api** (paid). The Anthropic API through the official Python SDK (`anthropic` is listed in
  `pipeline/requirements.txt`). The key is read only from the `ANTHROPIC_API_KEY` environment
  variable; it is never read from a file or printed. The long fixed part of each prompt (rules,
  catalogue, examples) is sent as a cached system block, so repair rounds pay about a twentieth for it.
  Overload and rate-limit errors are retried (the SDK's own 2 retries, then 4 more waiting 5, 10, 20, 40 s).
  A refusal or an answer cut off at `max_tokens` counts as a failed call. Each call's tokens and cost are
  in `review.md` and `writer.json`.

## Settings

Optional file `settings.yaml` at the repo root, section `writer:` (flat `key: value` lines; anything
missing uses the default). The writer reads these keys (the voice keys `tts_provider`, `kokoro_voice`, `kokoro_speed`, `kokoro_python`, `polish` and the polish settings are in the row after `fallback_seed`):

| key | default | meaning |
|---|---|---|
| `mode` | `files` | `files` or `api` (the `--mode` flag wins) |
| `model` | `claude-sonnet-5-5` | model for api mode, and the price used for files-mode estimates. Cheaper: `claude-haiku-5-5` |
| `effort` | `medium` | api only: how hard the model thinks (`low`, `medium`, `high`); thinking is billed as output |
| `max_repairs` | `3` | validator repair rounds for the show |
| `qa` | `true` | run the picture check |
| `qa_repair` | `true` | one repair round when the picture check fails |
| `max_seconds` | `60` | the voice should end before this; up to 2 s over is accepted with a note, more fails the run (the 2.5 s ending tail then makes the video 64.5 s at the very most) |
| `voice` | `en-US-AndrewNeural` | Edge voice |
| `rate` | `+12%` | Edge speaking rate |
| `fallback_seed` | `0` | which variant of the fallback show |
| `tts_provider`, `kokoro_voice`, `kokoro_speed`, `kokoro_python`, `polish`, `pause_*`, `eq_*`, `comp_*`, `room_*`, `polish_*` | `edge`, `bm_fable`, `1.0`, `.venv312/Scripts/python.exe`, `false`, and the polish defaults | the voice engine and the optional polish step; all are listed and explained in `docs/AUDIO.md` (defaults in `SETTINGS` in `pipeline/voice.py`). Changing the provider, the Kokoro voice or speed, turning polish on or off, or (while polish is on) any `pause_*`, `eq_*`, `comp_*`, `room_*` or `polish_*` setting voices a show again. In files mode the saved storyboard and show replies are replayed and will not match the new voice |
| `storyboard` | `true` | plan and review every sentence's picture before the show call (step 4); `false` gives the old steps exactly |
| `storyboard_repairs` | `1` | storyboard repair rounds after a failed review (or an unreadable reply); raise it in `settings.yaml` (`writer: storyboard_repairs: 2`) for more; code-check problems first use their own 2 (`CODE_CHECK_REPAIRS`); reviewer problems still left after the last repair go on to the show call as notes (`open_problems`); code-check problems or an unreadable reply or review still left end the run (exit 1); only a whole number counts (anything else gives 1), below 0 gives 0; `0` means no repair calls at all, so the code-check repairs are 0 too |

## Exit codes

| code | meaning | files written |
|---|---|---|
| 0 | a valid show was written (by the model, or the fallback) | everything |
| 1 | failed (script reply unusable, voice failed, API error, storyboard still failing the code check after the repairs (reviewer problems alone no longer fail: they are carried on as open notes); an unreadable, refused or cut-off storyboard or review reply counts as a failed round and uses one of the repairs, so it only fails the run when no repair is left) | review.md, writer.json (with `error`), storyboard.json and storyboard.md whenever the storyboard step ran and failed, even when no storyboard ever parsed (then storyboard.json holds only `{"review": ...}` and storyboard.md says "No usable storyboard was written.") |
| 2 | bad command line (missing `--topic`/`--slug`, bad slug), or the show's `llm/` folder was copied from another show (prints `STOPPED: ...`) | nothing |
| 3 | the topic needs props the catalogue lacks (a `feasible: false` script reply, or a central gap in the approved storyboard) | NEEDS-PROPS.md, review.md, writer.json (plus storyboard.json and storyboard.md for a storyboard stop) |
| 4 | files mode: waiting for a reply file | the prompt file for the step it waits at, plus whatever earlier steps already made (`script.txt`, `voice.mp3`, `words.json`, `voice.stats.json`); an old writer.json, NEEDS-PROPS.md, review.md, storyboard.json and storyboard.md are deleted when the run starts; if the run stops at a storyboard repair or review call, the storyboard.json and storyboard.md of the earlier failed round are on disk (the next run deletes them) |

## writer.json (for the runner)

```json
{"slug": "moon-gone", "topic": "...", "status": "ok | fallback | needs_props | failed",
 "title": "...", "description": "...", "tags": ["..."],
 "show": "llm | fallback | none", "repairs": 0, "qa": "pass | warn | fail | not_run",
 "first_errors": "checker errors + story problems of the first show attempt (null: no show attempt or no usable reply)",
 "repair_errors": "[the same count after each repair round; null for a round with no usable reply]",
 "music_mood": "cosmic | mysterious | hopeful | quirky (null when the script reply gave none of these; never an error)",
 "qa_not_run": false,
 "fallback_note": "fallback: not good enough to publish (only when show is fallback, else null)",
 "beats": [{"sentence": "...", "subject": "lattice", "change": "crystals spread apart", "dial": "gap"}],
 "beat_rewrite": false,
 "beats_note": "script has sentences with no visible change, or the picture plan does not fit the script (when still wrong, else null)",
 "beat_problems": [],
 "shape_note": "the script shape is still wrong (hook or comment line) (when still wrong, else null)",
 "shape_problems": [],
 "needs_fact_check": false, "voice_seconds": 41.5,
 "voice_note": "empty text normally; says if the voice was shortened or accepted a little over 60 s",
 "mode": "api", "model": "claude-sonnet-5-5",
 "tokens": {"input_tokens": 0, "output_tokens": 0, "cache_read_tokens": 0, "cache_write_tokens": 0},
 "cost_usd": 0.13, "cost_is_estimate": false,
 "storyboard": {"verdict": "pass | problems", "repairs": 0, "notes": ["S3 (text): ..."]},
 "props_wanted": [{"missing": "an ocean with a tide line", "stand_in": "water_drop", "sentence": 4}],
 "calls": [{"purpose": "script", "...": "..."}], "error": null}
```
`storyboard` is null when the step is off; `props_wanted` lists the non-central gaps (drawn with their stand-in)
for the prop-building backlog.
`writer.json` exists only after a finished run (exit 0, 1 or 3). `review.md` has the same facts in words,
the script, the picture plan (beat list), the storyboard's last review (verdict, repairs, notes or problems
left) with a "Props wanted" list, the claims as a tick list, the fact-check verdicts, how the
show was made, the checker's warnings on the accepted show, QA findings and a cost table per call.
When a not-feasible stop comes before any script was accepted, `writer.json` leaves out title, description, tags and beats, and `review.md` says "No script was accepted".
A run removes an old `writer.json`, `NEEDS-PROPS.md`, `review.md`, `storyboard.json` and `storyboard.md` when it starts.

## Changing the prompts

All model-facing text is in `pipeline/prompts/`. Edit it there; no code change is needed. The only sentences typed in `writer.py` are the short problem lines the code check adds to a repair prompt (for example "your last reply could not be read: ..." and the storyboard coverage misses).
- `script_system.md`, `script_user.md`: the script shape and rules (hook question, mechanism, second question, payoff, one call to action, length, facts),
  the beat list, the feasibility rule and the JSON shape. `{{CATALOG_NAMES}}` is filled with prop and
  environment names and what each prop can vary; `{{NOTES}}` is filled with `script_notes.md` (the owner's standing notes on writing, started from the research in PLAN.md; Jacob can add his own; a missing or empty file is fine; lines starting with `#` are ignored; `writer.script_notes()`). The storyboard review prompt (`storyboard_review_system.md`) gets the same notes. `script_rewrite_user.md`: the one send-back when a
  sentence has no showable change. `script_redraft_user.md`: the fact-check redraft (current script and
  beats plus the corrections).
- `show_system.md`: the heart. How the engine works, a "how to think" procedure (the chain and the hero ->
  2-4 scenes -> dials -> a change in every sentence -> emphasis only (pulse, shake) -> clouds hold still
  -> variety (a second prop only when the words name it) -> cause and effect together -> JSON), the checker's
  rules (story rules included), picture rules, a short "good to know" list (ring radius and tilt, flat
  particle rings, bars, the planet's own turn, circuit wires, particles inside a prop, a held text for
  every unit number), a checklist.
  `{{CATALOG}}` is filled from `kit/catalog.json` by `pipeline/catalog_text.py`; `{{EXAMPLES}}` with the
  examples; `{{TEXT_SECONDS}}` from `TEXT_MIN_SECONDS` in `writer.py`. With an approved storyboard only
  the props it chose get their full catalogue line (`writer.board_props`: its objects, gap stand-ins and
  the flows' `by`, `from` and `to`, plus any prop the show being repaired already uses); every other prop
  is listed by name only (one "OTHER PROPS" line). Actions, slots, camera, environments, colours and the
  rest are always given in full. With no storyboard (the step is off, or the board names no catalogue
  prop) the props that the topic, its title and the script name get their full line (`catalog_text.props_for_text`: a prop matches when one of its name parts over 2 letters, or one of its summary words of 5 letters or more that is not a common filler word, appears in that text), plus any prop the show already uses; every other prop is listed by name only; a topic that matches nothing gives every prop its full line. The text is built by `writer.topic_text` (for a finished show folder, `writer.folder_topic_text`), so the show call and its repairs see the same text. The show repairs, the QA repair and the critic's repair
  (which reads `storyboard.json` in the show folder) use the same rule.
- `storyboard_system.md`: its `{{CATALOG}}` is the short menu (`catalog_text.menu_text`): one line per prop
  with its kinds and on/off switches, what can change, what it is and its inside tag without the placement
  detail, then the full environment lines. Ranges, colours, the floats and stage-space flags and the
  prop notes are left to the show call.
- `show_user.md` (gets the beat list as `{{BEATS}}` and the approved storyboard as `{{STORYBOARD}}`, which is
  empty when the step is off, else `show_storyboard.md` with the board in `{{BOARD}}`), `repair_user.md`, `qa_repair_user.md`, `shorten_user.md`, `patch_reply.md` (the reply-format paragraph, loaded by `writer.reply_format`): the per-call parts.
- `storyboard_system.md`, `storyboard_user.md`, `storyboard_review_system.md`, `storyboard_review_user.md`,
  `storyboard_repair_user.md`: the storyboard step. `{{CATALOG_NAMES}}` is the list in the script
  prompt, except that the props the reviewed board uses get their full menu line (see the review call above); `{{TEXT_SECONDS}}` (also in `show_system.md`) and `{{TAIL}}` (the two storyboard files only) are
  filled from `TEXT_MIN_SECONDS` and `TAIL_SECONDS` in
  `writer.py`, so the seconds never drift (a test checks that no "2.5" is typed into these two files). The
  templating is plain `{{NAME}}` replacement with no includes, so the few planning facts (stage directions,
  wire direction, battery and bulb heights, the planet's own turn) are copied word for word from
  `show_system.md`'s "good to know" list; `test_planning_facts_are_the_same_in_the_storyboard_and_show_prompts`
  fails when one copy changes without the other.
- `examples/<name>/`: `show.json`, `words.json` (real Edge voice timings), `script.txt`, `plan.md` (the
  picture plan in the same `S1 subject: ... | change: ...` format a real call gets, one row per sentence, no icons as changes), `notes.md` (comments shown after the input). The order is `EXAMPLE_ORDER` in `writer.py`: only `chameleon` (the
  approved video rebuilt in this kit; its "emotions" shot is split in two so no shot is over 9 s, and its
  `script.txt` is the voiced words). `rings` and `ice` are kept on disk but left out: they are
  slideshows that fail the story rules (a test checks that). Examples are also regression fixtures:
  `test_prompt_examples_are_valid_shows` fails if a catalogue change breaks them or they fail
  `validate.mjs --story-rules`.
  To change one, copy it to `shows/zz-ex-<name>/` with a voice
  (`python -m pipeline.voice shows/zz-ex-<name>`), edit, run `node tools/validate.mjs --story-rules`,
  `node tools/qa.mjs` and `node tools/still.mjs <slug> --sheet`, LOOK at the sheet, then copy
  `show.json`, `words.json`, `script.txt` back, and keep `plan.md` at one row per sentence.
- New environment in the kit: add it to `ENV_GROUND` in `catalog_text.py` (a test reminds you).

## Prompt sizes and cost (ESTIMATE until a real api run)

Catalogue text, measured on 2026-12-14 at 138 props (`python -m pipeline.catalog_text`, tokens = characters / 4):
the full text (no storyboard) is about 13,791 tokens; the storyboard menu is 27,257
characters (about 6,814 tokens; 158 characters per prop line, the rest is the environments); the show
call's catalogue for a 3-prop board (battery, wire, lightbulb) is 15,000 characters (about 3,750 tokens).
`tests/py/test_catalog_text.py` caps each menu line at 400 characters and the show catalogue with the 5
longest prop lines at 22,000 characters, so adding props needs no raise. The table below is older.

Measured on 2026-11-13 (round 2), tokens = characters / 4:

| part | tokens |
|---|---|
| show system prompt (rules ~3,400 + catalogue ~4,700 + the chameleon example ~5,900); 56,521 characters | ~14,000 |
| show user part (words with times + beat list, 60 s script) | ~1,500 |
| script system prompt (rules + beat list + prop/env names); 14,064 characters, was 11,964 | ~3,500 |
| fact-check prompt | ~1,100 |
| a show reply (compact JSON, 3-4 scenes with dials; the chameleon example is ~4,300) | ~2,500 to 4,500 |

Assumed per call: thinking about as long as the visible answer (it is billed as output). Prices from the
claude-api skill (2026-11-03): Sonnet 5.5 $2 in / $10 out / $0.10 cache read / $2.50 cache write per
million tokens; Haiku 5.5 $0.10 / $0.50 (cache rates assumed 0.1x and 1.25x). The show system prompt and the
critic calls now use the 1-hour cache (`cache_ttl` in `pipeline/llm.py`), whose write is 2x input: Sonnet
$4.00, Haiku $0.20. The rows of this first table were computed before that and still price a show write at
$2.50: each fresh show write now costs about $0.030 more (19,740 x ($4.00 - $2.50) per million, with the repair system prompt measured on 2026-12-17); they were not
recomputed.

| per video | Sonnet 5.5 (default) | Haiku 5.5 |
|---|---|---|
| typical (show valid first time, no rewrite, no redraft): script with beats ~$0.035, audit ~$0.02, show ~$0.12; plus the storyboard step below (on by default) | **about $0.18**, about $0.28 with the storyboard | about $0.009, about $0.014 with the storyboard |
| the one script rewrite (a sentence with no showable change) | about +$0.03 | about +$0.002 |
| each extra repair round (system read from cache, previous show + errors resent) | about +$0.10 (figure not redone: the reply is now the changed shots only; on 27 saved repairs it was about 14% of the whole-show reply, measured as characters / 4) | about +$0.005 |
| worst case (rewrite + redraft + 2nd audit + shorten + audit-shorten + 3 repairs + QA repair) | about $0.70 without the storyboard step; about $0.87 with it (estimate: storyboard + review + 1 repair with 1 more review, 4 calls, about +$0.17) | about $0.035; about $0.04 with it |
| the storyboard step (2 calls when the first review passes, 4 with one repair (storyboard, review, repair1, review), 6 with two: storyboard ~$0.06, review ~$0.03, the storyboard in the show prompt ~$0.004) | about +$0.10 | about +$0.005 |
| each storyboard repair (repair + another review) | about +$0.08 | about +$0.004 |
| ESTIMATE: picture critic, one judge call (on by default; 31 images = 17 sentence frames + 14 shot-start frames; the typical case, nothing fails) | about +$0.057 | about +$0.0028 |
| ESTIMATE: picture critic, each repair call (every frame fails, 36 images = 18 sentence frames + 18 shot-start frames) | about +$0.23 | about +$0.012 |
| ESTIMATE: picture critic, each layout fix (only after a repaired video fails the picture check; no images; reply picked as a whole show, 4,498 tokens) | about +$0.18 | about +$0.009 |
| ESTIMATE: picture critic, worst case (3 judge calls with 36 images + 2 repair calls + 2 layout fixes) | about +$1.01 | about +$0.050 |
| ESTIMATE: **typical with critic** (typical + 1 judge call) | **about $0.24**, about $0.34 with the storyboard | about $0.012, about $0.017 with the storyboard |
| ESTIMATE: worst case with critic (worst case + the critic's worst case) | about $1.71 without the storyboard step; about $1.88 with it (0.70 + 1.0074; 0.87 + 1.0074) | about $0.085; about $0.090 with it (0.035 + 0.0504; 0.04 + 0.0504) |

Round 2 (2026-11-13), rows without "picture critic" or "critic" in them: these are ESTIMATES from the prompt sizes above (characters / 4) and longer show
replies with dials; no paid call was made to measure them. The files-mode self-test below priced its
calls at $0.058 with no cache and short replies; real replies with thinking will cost more, as in the
table.

### Picture critic (ESTIMATE; `pipeline/critic.py`)

The rows above without "critic" in them do not include it. No paid call was made. The critic uses the
writer's model (`pipeline/run.py` passes the writer settings' model; default Sonnet 5.5). Prices and
tokens = characters / 4 as above. Measured on 2026-12-01 (the judge system prompt row was re-measured on 2026-12-11, commit `023d09c`; the judge system prompt, repair system prompt and show prompt figures, and the costs derived from them, were re-measured on 2026-12-17, after commits `923da65` and `0a9ad90`) with the current prompt code on local
`shows/zz-crit-*` scratch runs (git-ignored, so not in a clone):

| part | tokens |
|---|---|
| judge system prompt (`critic_system.md` with `critic_rubric_notes.md` filled in); 8,273 characters | 2,069 |
| judge user text: `zz-crit-e2e` (17 sentences + 14 shot starts) / `zz-crit-test2` after repair 2 (18 + 18); 2,970 / 3,238 characters | 743 / 810 |
| repair system prompt (the show system prompt, catalogue included); 78,960 characters (measured 2026-12-17; 76,129 on 2026-12-01) | 19,740 |
| repair user text, `zz-crit-test2` with all 36 sentences and transitions marked failed; 27,488 to 27,947 characters (upper figure used; measured 2026-12-01, when the owner's notes were still in this user text, see the 923da65 note below) | 6,987 |
| one frame, 540x960 (width: `FRAME_WIDTH` in `critic.py`; height: read from the JPEG headers in `shows/zz-crit-*/out/critic/`): ceil(540/28) x ceil(960/28) = 20 x 35 (Anthropic vision docs, "Resolution and token cost"; all 372 frames under `shows/*/out/critic` measured as 540x960 on 2026-12-16); used for sentence frames | 700 |
| one shot-start frame, 280x498 (width: `TRANSITION_WIDTH` in `critic.py`; height 498 = 280 x 1920 / 1080 rounded to an even number by ffmpeg `scale=280:-2`; `image_tokens` run on a real 280 frame gave 180): ceil(280/28) x ceil(498/28) = 10 x 18 | 180 |

Files-mode estimates now count pictures (`image_tokens` in `pipeline/llm.py`): each picture adds
ceil(width/28) x ceil(height/28) tokens (700 for a 540x960 frame, 180 for a 280x498 shot-start frame), capped at 4,784, read from the JPEG/PNG
header; a missing or unreadable file counts as a 540x960 frame. Before this, a picture cost only its file path.

2026-12-16: shot-start frames (`tNN.jpg`) are now grabbed 280 px wide instead of 540 (sentence frames stay 540). Free test on 2 past shows
(`why-are-bubbles-round`, `hail-v2`; 37 transitions, stand-in judges): 280 px verdicts agreed with 540 px on 33/37 and 32/37; two 540 px runs agreed with each other on 30/37.
Clipping at the frame edge: of 3 cases seen, 280 px caught 1 and each 540 px run caught 2 (different ones); the sample is too small to rule out a small loss. Failing shot-start frames are also 280 px in the repair call.
Test: `tests/py/test_critic.py` 77 passed (the new width test included). The critic figures below were redone for the new split.

The repair system prompt (the show system prompt with its catalogue) is now about 19,740 tokens (78,960 characters, measured 2026-12-17 on `zz-crit-test2` with its own storyboard; it was 19,033 on 2026-12-01). With no storyboard and no topic every prop is given in full: 138,678 characters, about 34,670 tokens (measured 2026-12-17). Both are above the ~14,000 in the first table (measured
2026-11-13). The older rows were not re-measured, so their show and repair costs are probably low. From `923da65` (17 Dec) the owner's notes are no longer in the repair user text (`critic_repair_user.md`); that block was about 1,500 tokens with today's notes file (`critic_rubric_notes.md`, 5,980 characters / 4), so the 6,987 user tokens above are an upper figure, and the repair cost rows still use them.

A judge call sends one frame per spoken sentence and one per shot start. A repair call sends the show
prompt, the words, the show, the failures and only the failing frames. A layout fix (`repair_show(..., layout=True)`,
purposes `critic-qafix` / `critic-qafix2`) runs only when a repaired video fails the picture check, once per repair round, so at most 2 per video. It sends the
same show system prompt and `qa_repair_user.md` filled with the spoken words, the current show and the picture check's findings, and no images. It is not a judge call (judges stay at most 3).

Numbers **picked**, not measured:

- Judge reply 900 tokens, repair reply 5,500 tokens. The sample replies (644 to 898 judge, 2,443 to
  5,496 repair) were written in files mode, not by a paid model.
- Thinking is as long as the reply (the same rule as above), so billed output is 1,800 and 11,000.
  The code allows more (`CRITIC_MAX_TOKENS` 8,000; `SHOW_MAX_TOKENS` 16,000 in `writer.py`), so "worst
  case" means the most calls, not a cost ceiling.
- Every system prompt is billed at the 1-hour cache-write price, 2x input = $4.00/M Sonnet (a conservative pick: no
  cache hit assumed). The critic's and the show's system prompts use the 1-hour cache (`cache_ttl` in
  `pipeline/llm.py`) because renders sit between the calls and a 5-minute cache often expires. A hit on a repair
  would save about $0.077 (19,740 x ($4.00 - $0.10) per million; Sonnet).
- Typical images: 31 = 17 sentence frames + 14 shot-start frames (`zz-crit-e2e`). `volcano-erupt`, an older and shorter script, would give 28 (its split is not recorded, so it is not recomputed here).
- Worst case: 36 images (18 sentence frames + 18 shot-start frames, `zz-crit-test2` after repair 2) in all 5 calls (the most seen in the samples, not a limit in the code), every
  frame failing in both repairs, and both repaired videos failing the picture check so that 2 layout fixes run.
- Layout fix, measured user text and reply: the 2 saved layout-fix prompts, `shows/why-does-salt-melt-ice/llm/05-critic-qafix2.prompt.md` and `shows/salt-motion-test/llm/05-critic-qafix2.prompt.md`
  (files mode, so the replies were written in a session, not by a paid model), have a user part (everything after the `=== USER ===` line) of 21,647 and 18,745 characters = 5,412 and 4,687 tokens
  (characters / 4, rounded up). Used: 5,412 (the larger). Their replies, `05-critic-qafix2.reply.md` in the same folders, were whole shows: 14,833 and 17,990 characters = 3,709 and 4,498 tokens. Reply picked at 4,498 (the larger), so billed output with
  thinking is 8,996. If the model returns a patch (about 14% of a whole show, as for the repairs above), the reply is about 630 tokens and the call costs much less, so this is the high case.

Working, Sonnet 5.5 (system x $4.00 (1-hour cache write) + (user text + images) x $2 + output x $10, per million):

| call | arithmetic | cost |
|---|---|---|
| judge, typical | 2,069 x 4.00 + (743 + 17 x 700 + 14 x 180 = 15,163) x 2 + 1,800 x 10 = 8,276 + 30,326 + 18,000 = 56,602 millionths | $0.0566 |
| judge, worst | 2,069 x 4.00 + (810 + 18 x 700 + 18 x 180 = 16,650) x 2 + 1,800 x 10 = 8,276 + 33,300 + 18,000 = 59,576 millionths | $0.0596 |
| repair, worst | 19,740 x 4.00 + (6,987 + 18 x 700 + 18 x 180 = 22,827) x 2 + 11,000 x 10 = 78,960 + 45,654 + 110,000 = 234,614 millionths | $0.2346 |
| layout fix, worst (no images) | 19,740 x 4.00 + 5,412 x 2 + 8,996 x 10 = 78,960 + 10,824 + 89,960 = 179,744 millionths | $0.1797 |
| critic, worst | 3 x $0.059576 + 2 x $0.234614 + 2 x $0.179744 = 0.178728 + 0.469228 + 0.359488 | $1.0074 |

Images are about 84% of the typical judge call's input tokens (14,420 of 17,232: 17 x 700 + 14 x 180 = 14,420; 2,069 + 743 + 14,420 = 17,232), so the image
formula drives that call's input cost.

Haiku 5.5, same tokens at $0.20 / $0.10 / $0.50 (1-hour cache write / input / output):
judge $0.0028 typical (2,069 x 0.20 + 15,163 x 0.10 + 1,800 x 0.50 = 2,830 millionths of a dollar) and $0.0030 worst (414 + 16,650 x 0.10 + 900 = 2,979), repair
$0.0117 (19,740 x 0.20 + 22,827 x 0.10 + 11,000 x 0.50 = 3,948 + 2,283 + 5,500 = 11,731), layout fix $0.0090 (19,740 x 0.20 + 5,412 x 0.10 + 8,996 x 0.50 = 3,948 + 541 + 4,498 = 8,987), critic worst $0.0504 (3 x 2,979 + 2 x 11,731 + 2 x 8,987 = 8,937 + 23,462 + 17,974 = 50,373). The "with critic" totals add these to the rounded totals in the table.

A smaller repair (`zz-crit-test2`, the 11 frames that really failed, user text 5,578, reply picked at
3,000 so output 6,000) is about $0.13 (Sonnet; computed at 700 per frame before the 280 px change and its sentence/shot-start split is not recorded, so it is now a little high). "Typical" assumes the first judge call passes
everything; in both sample runs measured here it did not (`zz-crit-e2e` failed 14 sentences and 4
transitions, `zz-crit-test2` 7 and 4), so a repair may well be the normal case. Not counted: a call
repeated because its reply could not be read.

## Differences from the stock-footage pipeline

- **No research step.** The old `research.py` called Tavily with a key file; it is left out (no key files,
  no paid services). The fact check therefore runs without research text, and its prompt gets one added
  note telling the checker to judge claims by widely accepted knowledge (otherwise every number would be
  "unsupported" just for missing from the empty research block).
- No niche profiles, b-roll terms, thumbnails, variation history or `config.py`. The science niche's
  tone, hooks, structure, closing lines and forbidden phrases are written straight into `script_system.md`.
- Bracket removal is a short regex, not the old `script_clean.py` (the prompt forbids notes anyway).

## Self-test (files mode, one new topic)

Topic "How does a vaccine teach your body to fight a virus?" (slug `zz-selftest-vaccine`, git-ignored).
The helper that wrote the prompt acted as the model, using only the prompt files. Result: the show
validated on the first try (0 repair rounds), QA `warn` (the first shot's subject was small). Looking at
the stills: the story reads shot by shot; weak points were the small first shot and an antibody cloud
too small to see. Added to the prompt afterwards: minimum sizes for named things and particles, and a
"first shot is the thumbnail" rule. Caveat: the prompt's author is not a fair test; the lead will repeat
this with fresh agents. After the self-test the prompt also gained a short "good to know" list (ring
tilt and size, flat particle rings, bars; still in the prompt) and a relaxed environment rule, and the
examples of that time were corrected to obey every rule the prompt stated. The prompt was not
re-tested after these edits.
This self-test is from before round 2 (scenes, dials, beat list, story rules); it says nothing about
the current prompt.
