"""The picture critic: after the final video exists, one frame per spoken sentence (and one just after each shot
start) is judged against the words. If a sentence fails, a repair call rewrites show.json, then the caller
renders again and the critic looks once more; up to two such rounds, then the best version stays. A kept version that
still fails stops the run (pipeline/run.py: exit 7, never "finished", never uploaded). Settings (settings.yaml):
critic (false = off, also turns off the preview), critic_repairs (default 2, the most; 0 = judge only).
The same loop runs before render on stills drawn from the page (run.py step "preview", name="preview": state in
shows/<slug>/out/preview/preview.json, purposes preview, preview-repair, preview-after).

State lives in shows/<slug>/out/critic/critic.json so a files-mode run can stop for a reply and resume:
  {"before": {...}, "calls": n, "costs": [one writer.call_entry dict per paid call], "done": bool, "waiting": the reply file it stopped for (files mode), and per round (keys without suffix for round 1, "2" for round 2):
   "repaired": bool, "repair_note": str, "rebuilt": bool, "rebuild_error": str, "qa_ok": bool, "qa_findings": [...],
   when that picture check failed, one layout-only repair (the writer's qa-repair prompt): "qa_fixed": bool (applied), "qa_fix_note": str (not applied),
   "qa_fix_rebuilt": bool, "qa_fix_rebuild_error": str (the fix could not be built: the repaired show is restored and the loop goes on), "qa_fix_done": bool (qa_ok and qa_findings then describe the fixed video),
   "after": {...}|null; only when an earlier version is restored: "kept" (0 = the original, else the round), "rollback_reason", "rolled_back"}
"""
import json
import os
import shutil
import subprocess
from pathlib import Path

from . import audio_util, catalog_text, writer

PROMPTS = writer.PROMPTS
CRITIC_MAX_TOKENS = 8000
FRAME_WIDTH = 540
TRANSITION_WIDTH = 280                  # shot-start frames: 180 tokens instead of 700, verdicts agreed with 540 px on 33/37 and 32/37 in a test
SHOT_OFFSET = 0.15                      # seconds after a shot starts (the cut itself may still blend)
MAX_REPAIRS = 2                         # repair rounds at most (the owner's limit); also the default


# ---------------------------------------------------------------- frames

def split_sentences(words):
    """[{n, text, start, end, mid}] one per spoken sentence (the writer's own split: words ending . ? !)."""
    out = []
    for n, sent in enumerate(writer.sentences(words), 1):
        start, end = sent[0]["start"], sent[-1]["end"]
        out.append({"n": n, "text": " ".join(w["text"] for w in sent), "start": round(start, 3),
                    "end": round(end, 3), "mid": round((start + end) / 2, 3)})
    return out


def _ffmpeg_frame(video, t, dest, width):
    """One frame at time t, `width` wide. Raises RuntimeError when ffmpeg makes no file."""
    dest = Path(dest)
    cmd = [audio_util.ffmpeg_bin(), "-hide_banner", "-loglevel", "error", "-y", "-ss", f"{t:.3f}", "-i", str(video),
           "-frames:v", "1", "-vf", f"scale={width}:-2", "-q:v", "3", str(dest)]
    p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if p.returncode != 0 or not dest.exists():
        raise RuntimeError(f"could not grab a frame at {t:.2f} s: {p.stderr.strip()[-200:]}")


def _grab(video, t, dest):
    """A sentence frame, 540 wide."""
    _ffmpeg_frame(video, t, dest, FRAME_WIDTH)


def _grab_transition(video, t, dest):
    """A shot-start frame, 280 wide."""
    _ffmpeg_frame(video, t, dest, TRANSITION_WIDTH)


def grab_frames(video, words, timeline, out_dir, grab=None):
    """Write s01.jpg ... (sentence middles, 540 wide) and t01.jpg ... (shot starts + 0.15 s, 280 wide) into out_dir.
    Returns {"sentences": [{n, text, start, end, mid, shot, image}], "transitions": [{n, shot, t, image}]}."""
    grab_t = grab or _grab_transition    # looked up now, so tests can replace _grab and _grab_transition
    grab = grab or _grab
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("*.jpg"):
        old.unlink()
    shots = timeline.get("shots", [])
    duration = timeline.get("duration", 1e9)
    shot_at = lambda t: next((s["id"] for s in shots if s["start"] <= t < s["end"]), "")
    sents = split_sentences(words)
    for s in sents:
        s["shot"], s["image"] = shot_at(s["mid"]), f"s{s['n']:02d}.jpg"
        grab(video, min(s["mid"], duration - 0.05), out_dir / s["image"])
    trans = []
    for n, shot in enumerate(shots, 1):
        t = shot["start"] + SHOT_OFFSET
        if t >= duration:
            continue
        trans.append({"n": n, "shot": shot["id"], "t": round(t, 3), "image": f"t{n:02d}.jpg"})
        grab_t(video, t, out_dir / trans[-1]["image"])
    return {"sentences": sents, "transitions": trans}


# ---------------------------------------------------------------- the call

def system_prompt():
    return writer.fill(writer.read_prompt("critic_system.md"), NOTES=writer.read_prompt("critic_rubric_notes.md").strip())


def user_prompt(frames, out_dir):
    """The text half of the call; the images follow it in the same order (IMAGE 1, 2, ...)."""
    out_dir, k = Path(out_dir), 0
    lines = ["SENTENCES (image k shows the picture in the middle of that sentence):", ""]
    for s in frames["sentences"]:
        k += 1
        lines.append(f"IMAGE {k} = sentence {s['n']} [{s['start']:.2f}-{s['end']:.2f} s, shot \"{s['shot']}\"]: {s['text']}")
    lines += ["", "TRANSITIONS (image k shows the picture 0.15 s after that shot starts; look for leftovers of the shot before):", ""]
    for t in frames["transitions"]:
        k += 1
        lines.append(f"IMAGE {k} = transition {t['n']}: shot \"{t['shot']}\" starts at {t['t'] - SHOT_OFFSET:.2f} s")
    lines += ["", "Judge every sentence and every transition. Reply with the JSON object only."]
    return "\n".join(lines)


def image_paths(frames, out_dir):
    out_dir = Path(out_dir)
    return [out_dir / f["image"] for f in frames["sentences"] + frames["transitions"]]


def parse_reply(text, frames):
    """{"sentences": [{n, verdict, problems}], "transitions": [...]}: every sentence and transition present, verdict
    pass or fail. A bad reply, or one that skips an asked number, raises writer.BadReply."""
    obj = writer.parse_loose_json(text)
    missing = []

    def rows(key, wanted):
        got = {}
        entries = obj.get(key) or []
        if not isinstance(entries, list):
            raise writer.BadReply(f'"{key}" is not a list')
        for r in entries:
            if isinstance(r, dict) and isinstance(r.get("n"), int):
                problems = writer.as_list(r.get("problems"))
                verdict = str(r.get("verdict", "")).strip().lower()
                if verdict not in ("pass", "fail"):       # never read an unclear verdict as a pass
                    raise writer.BadReply(f'{key} {r["n"]}: verdict must be "pass" or "fail"')
                if got.get(r["n"], {}).get("verdict") == "fail":
                    continue                              # a repeated number must not hide a fail
                fail = verdict == "fail"
                got[r["n"]] = {"n": r["n"], "verdict": verdict,
                               "problems": (problems or ["(no reason given)"]) if fail else problems}
        lost = [str(n) for n in wanted if n not in got]
        if lost:
            missing.append(f"{key} {', '.join(lost)}")
        return [got[n] for n in wanted if n in got]

    if not isinstance(obj.get("sentences"), list):
        raise writer.BadReply('the reply has no "sentences" list')
    result = {"sentences": rows("sentences", [s["n"] for s in frames["sentences"]]),
              "transitions": rows("transitions", [t["n"] for t in frames["transitions"]])}
    if missing:
        raise writer.BadReply("the reply is missing " + "; ".join(missing))
    return result


def failed(result):
    return [r for r in (result or {}).get("sentences", []) if r["verdict"] == "fail"]


def failed_transitions(result):
    return [r for r in (result or {}).get("transitions", []) if r["verdict"] == "fail"]


def score(result):
    return len(failed(result)) + len(failed_transitions(result))


def final_verdict(state):
    """The verdict of the show left in show.json after critic_step: the kept version after a rollback, else the last
    applied repair round, else the first look. None when nothing was judged."""
    state = state or {}
    if "kept" in state:
        return state.get("before") if not state["kept"] else state.get("after" + suffix(state["kept"]))
    applied = applied_rounds(state)
    return state.get("after" + suffix(applied[-1])) if applied else state.get("before")


def applied_rounds(state):
    """The repair rounds whose repaired show was written to show.json."""
    return [r for r in range(1, MAX_REPAIRS + 1) if (state or {}).get("repaired" + suffix(r))]


def after_repairs(state):
    """" after 2 repairs" / " after 1 repair" / "" (no repair applied): for the plain-words lines."""
    n = len(applied_rounds(state))
    return f" after {n} repair{'s' if n != 1 else ''}" if n else ""


def fail_text(result):
    """What still fails in a verdict, in plain words ("" when nothing does)."""
    said = {s["n"]: s["text"] for s in ((result or {}).get("frames") or {}).get("sentences", [])}
    parts = [f'sentence {r["n"]} ("{said.get(r["n"], "")}"): ' + " ".join(r["problems"]) for r in failed(result)]
    parts += [f'shot change {r["n"]}: ' + " ".join(r["problems"]) for r in failed_transitions(result)]
    return "; ".join(parts)


def suffix(r):
    """The suffix of round r's state keys and file names: "" for round 1, "2" for round 2."""
    return "" if r == 1 else str(r)


def why(state, r, best=0):
    """Why round r's repaired show was not kept (best: the round that was kept, 0 = the original)."""
    k = suffix(r)
    if "rebuild_error" + k in state:
        return f"the rebuild after the repair failed: {state['rebuild_error' + k]}"
    if not state.get("qa_ok" + k):
        if "qa_fix_rebuild_error" + k in state:
            return f"the picture check failed (a layout fix could not be rebuilt: {state['qa_fix_rebuild_error' + k]})"
        return "the picture check failed" + (" (a layout fix did not help)" if state.get("qa_fixed" + k) else "")
    return "more failing sentences and transitions than " + (f"the kept version (repair {best})" if best else "the original")


# ---------------------------------------------------------------- repair

def repair_show(folder, complete, validate_fn, before, frames, words, purpose="critic-repair", qa_findings=None,
                save_start=True, record=None, layout=False, cdir=None):
    """One repair call (the show prompt's catalogue, the show, the failing sentences and transitions, the frames of
    those failing sentences and transitions from the last judged video, and the picture check's findings when the
    last rebuild failed it). Writes the new show.json when it passes the validator and the story checks. Returns
    None when applied, else the reason it was not. record(reply) is called as soon as the call returns, before
    parsing (a reply that fails to parse was still paid for). layout=True: only the picture check's findings
    (qa_findings) are fixed, with the writer's qa-repair prompt and no frames. A LlmError from a transport failure has no reply and is not priced; a refused or cut-off reply rides on e.reply and is."""
    folder = Path(folder)
    old_text = (folder / "show.json").read_text(encoding="utf-8")
    sents = {s["n"]: s["text"] for s in frames["sentences"]}
    bad = "\n".join(f"- S{r['n']} \"{sents.get(r['n'], '')}\": " + " ".join(r["problems"])
                    for r in failed(before)) or "(none)"
    trans = "\n".join(f"- shot {r['n']}: " + " ".join(r["problems"]) for r in before.get("transitions", [])
                      if r["verdict"] == "fail") or "(none)"
    # The frames the judge saw for the failing items. `frames` belongs to `before`, the latest judged video, and
    # grab_frames only runs once per judged video, so out/critic/ (cdir) still holds exactly these files.
    cdir = Path(cdir) if cdir else folder / "out" / "critic"
    shots, notes = [], []
    for kind, rows, label in (() if layout else (("sentences", failed(before), "sentence"), ("transitions", failed_transitions(before), "transition"))):
        by_n = {f["n"]: f for f in frames[kind]}
        for r in rows:
            f = by_n.get(r["n"])
            if f and (cdir / f["image"]).is_file():
                shots.append((f"{label} {r['n']}", cdir / f["image"]))
            else:
                notes.append(f"(no frame available for {label} {r['n']})")
    pictures = "\n".join([f"IMAGE {i} = {name}" for i, (name, _) in enumerate(shots, 1)] + notes) or "(none)"
    if layout:       # the writer's own qa-repair prompt; ORIGINAL is the spoken words (the script and beats are not kept here)
        user = writer.fill(writer.read_prompt("qa_repair_user.md"), ORIGINAL="THE WORDS:\n" + writer.words_block(words),
                           PREVIOUS=writer.compact_json(json.loads(old_text)),
                           FINDINGS=writer._finding_lines(qa_findings or []), REPLY_FORMAT=writer.reply_format(True))
    else:
        user = writer.fill(writer.read_prompt("critic_repair_user.md"), WORDS=writer.words_block(words),
                           PREVIOUS=writer.compact_json(json.loads(old_text)), FAILED=bad, TRANSITIONS=trans,
                           PICTURES=pictures,
                           QA=writer._finding_lines(qa_findings or []) or "(none)")
    # The storyboard's props (and the show's own) get their full catalogue line; no usable storyboard, or one
    # that names no catalogue prop: the props the topic and script talk about (the same text the show step used).
    try:
        board = json.loads((folder / "storyboard.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):          # missing, unreadable or broken file
        board = None
    if not isinstance(board, dict):
        board = None
    cat = catalog_text.load_catalog()
    system = writer.show_system_prompt(cat, board, json.loads(old_text), writer.folder_topic_text(folder))
    try:
        reply = complete(system, user, purpose=purpose,
                         max_tokens=writer.SHOW_MAX_TOKENS, images=[p for _, p in shots])
        if record:
            record(reply)
        base = json.loads(old_text)
        # layout fix: the reply may be a patch of the show it was given; a content repair answers with the whole show
        show = writer.normalise_show(writer.apply_show_reply(reply.text, base if layout else None), base.get("title", ""), cat)
    except (writer.BadReply, writer.llm.LlmError) as e:
        if record and getattr(e, "reply", None) is not None:   # refused or cut off: billed all the same
            record(e.reply)
        return f"no usable repair answer ({str(e)[:100]})"
    cdir.mkdir(parents=True, exist_ok=True)
    keep = cdir / "show.before.json"                        # the owner's original: never overwritten
    if not keep.exists():
        keep.write_text(old_text, encoding="utf-8")
    if save_start:                      # no repair applied yet this run: this run's pre-repair show, for rollback
        (cdir / "show.prev.json").write_text(old_text, encoding="utf-8")
    st = (folder / "show.json").stat()
    (folder / "show.json").write_text(json.dumps(show, indent=1, ensure_ascii=False), encoding="utf-8")
    check = validate_fn(folder)
    if check.get("ok") and not writer.story_problems(show, check, None, words):
        return None
    (folder / "show.json").write_text(old_text, encoding="utf-8")     # keep the video the owner would have had
    os.utime(folder / "show.json", ns=(st.st_atime_ns, st.st_mtime_ns))   # same mtime: nothing turns stale
    if layout:
        return "the layout fix did not pass the checker and story checks, so it was rejected; the critic's repaired show was kept"
    return "the repaired show did not pass the checker and story checks; kept the earlier show"


# ---------------------------------------------------------------- the step

def _skip_calls(complete, n):
    """files mode names replies by call number: after a resume, step the counter over the calls already done."""
    owner = getattr(complete, "__self__", None)
    if n and hasattr(owner, "count"):
        owner.count += n


def critic_step(folder, final, complete, validate_fn, rebuild, repairs=MAX_REPAIRS, grab=None, qa_ok=None, judge_tries=1,
                price_model=None, name="critic"):
    """Judge; then up to `repairs` rounds (MAX_REPAIRS at most) of: repair, rebuild the video (rebuild() runs
    timeline, render, mix, qa), judge again. A rebuild that fails qa gets one layout-only fix first (rebuilt and
    checked again); a video that then passes qa is judged, one that still fails is not judged and its qa findings go
    to the next repair. At the end the best version stays: fewest failing sentences + transitions among the original and the
    repairs that passed qa (ties: the later one); any other choice is copied back and rebuilt.
    qa_ok() says whether the picture check passes now.
    Returns the state dict (also written to out/<name>/<name>.json: critic.json, or preview.json for the preview). WaitingForReply passes through.
    A reply that cannot be read leaves done False with state["error"]: fix the reply file, run again.
    price_model: the model files-mode replies are priced as (the caller's settings["model"]); every paid call is
    added to state["costs"].
    name: the state folder out/<name>/, its file <name>.json and the call purposes (<name>, <name>-repair, ...);
    "preview" for the check on stills before render, so its files and reply files never mix with the critic's."""
    grab = grab or grab_frames
    qa_ok = qa_ok or (lambda: True)
    folder = Path(folder)
    cdir = folder / "out" / name
    words = json.loads((folder / "words.json").read_text(encoding="utf-8"))
    path = cdir / f"{name}.json"
    try:
        state = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        state = {}
    cdir.mkdir(parents=True, exist_ok=True)
    save = lambda: path.write_text(json.dumps(state, indent=1, ensure_ascii=False), encoding="utf-8")
    if state.get("done"):
        # A stale finished run: start again, keep the money spent and the call count, so files mode asks new reply
        # files instead of replaying the old run's answers (an old repair would overwrite the show).
        state = {"costs": state.get("costs", []), "calls": state.get("calls", 0)}
        save()                                              # now: a stop before the next save must not show the old result
    state.pop("error", None)
    if state.pop("waiting", None):
        save()                                              # this run reads the reply: no stale "waiting" left on disk
    _skip_calls(complete, state.get("calls", 0))
    call = complete                                         # wrapped after _skip_calls, which needs the original object

    def complete(*a, **kw):
        """The state file (critic.json, or preview.json for the preview) says which reply file the critic waits for (files mode), every call: judge, repair, judge after."""
        try:
            return call(*a, **kw)
        except writer.llm.WaitingForReply as e:
            state["waiting"] = str(e.reply_path)
            save()
            raise

    def record(reply, purpose):
        state.setdefault("costs", []).append(writer.call_entry(reply, purpose, price_model))

    def judge(purpose):
        """The verdict, or None when the reply cannot be read (then state["error"] is set and saved)."""
        timeline = json.loads((folder / "out" / "timeline.json").read_text(encoding="utf-8"))
        frames = grab(final, words, timeline, cdir)
        # judge_tries is 2 in api mode (no person can fix a reply there); files mode waits for a fixed file.
        for attempt in range(1, judge_tries + 1):
            try:
                reply = complete(system_prompt(), user_prompt(frames, cdir), purpose=purpose,
                                 max_tokens=CRITIC_MAX_TOKENS, images=image_paths(frames, cdir))
            except writer.llm.LlmError as e:
                if e.reply is not None:  # refused or cut off: billed all the same
                    record(e.reply, purpose)
                    save()
                raise
            if reply.model != "files":
                record(reply, purpose)   # api: every try is paid, even when unreadable. files: recorded once read (a rerun replays the file)
                save()                   # so a failure on the next try (LlmError) still keeps this cost
            try:
                result = dict(parse_reply(reply.text, frames), frames=frames)
                if reply.model == "files":
                    record(reply, purpose)
                break
            except writer.BadReply as e:
                if attempt == judge_tries:
                    state["error"] = str(e)  # not counted: the rerun asks for the same call number again
                    save()
                    return None
        state["calls"] = state.get("calls", 0) + 1
        return result

    if "before" not in state:
        if not qa_ok():                  # no point judging a video the picture check already rejects
            state.update(skipped="the picture check failed before the critic ran", done=True)
            save()
            return state
        before = judge(name)
        if before is None:
            return state
        state.update(before=before, repaired=False, after=None)
        save()
    before = state["before"]
    from .run import StepFailed         # lazy: run imports this module
    # Round r keeps its state under "repaired", "after", ... + suffix(r) (round 1: no suffix, as before rounds existed).
    # Every sub-step is saved before the next one, so a resume skips what is done.
    last, findings, applied = before, None, []   # latest judged verdict; qa findings when the last rebuild failed qa
    for r in range(1, min(repairs, MAX_REPAIRS) + 1):
        k = suffix(r)
        if findings is None and not score(last):
            break
        if not state.get("repaired" + k) and "repair_note" + k not in state:
            note = repair_show(folder, complete, validate_fn, last, last["frames"], words,
                               purpose=name + "-repair" + k, qa_findings=findings, save_start=not applied,
                               record=lambda reply, k=k: record(reply, name + "-repair" + k), cdir=cdir)
            state["calls"] += 1
            if note:
                state["repair_note" + k] = note
            else:
                state["repaired" + k] = True
                shutil.copyfile(folder / "show.json", cdir / f"show.repair{r}.json")
            save()
        if not state.get("repaired" + k):
            continue                    # rejected: show.json is unchanged and the next round tries again
        applied.append(r)
        if "rebuild_error" + k in state:
            break
        if not state.get("rebuilt" + k):
            try:
                rebuild()
            except StepFailed as e:
                state["rebuild_error" + k] = str(e)
                save()
                break
            state["rebuilt" + k] = True
            save()
        if "qa_ok" + k not in state:    # recorded once: the next rebuild overwrites out/qa.json
            state["qa_ok" + k] = bool(qa_ok())
            if not state["qa_ok" + k]:
                try:
                    qa = json.loads((folder / "out" / "qa.json").read_text(encoding="utf-8"))
                except (OSError, ValueError):
                    qa = {}
                state["qa_findings" + k] = qa.get("findings") or []
            save()
        if not state["qa_ok" + k] and not state.get("qa_fix_done" + k):
            # One layout-only repair of this repaired show (not a critic round): rebuild and check again.
            if "qa_fixed" + k not in state and "qa_fix_note" + k not in state:
                note = repair_show(folder, complete, validate_fn, last, last["frames"], words,
                                   purpose=name + "-qafix" + k, qa_findings=state.get("qa_findings" + k), save_start=False,
                                   record=lambda reply, k=k: record(reply, name + "-qafix" + k), layout=True, cdir=cdir)
                state["calls"] += 1
                if note:
                    state["qa_fix_note" + k] = note
                else:
                    rep = cdir / f"show.repair{r}.json"
                    shutil.copyfile(rep, cdir / f"show.prefix{r}.json")   # the repaired show before the fix, to restore if the fix cannot be built
                    shutil.copyfile(folder / "show.json", rep)            # a rollback to round r keeps the fix
                    state["qa_fixed" + k] = True
                save()
            if state.get("qa_fixed" + k) and "qa_fix_rebuild_error" + k not in state:
                if not state.get("qa_fix_rebuilt" + k):
                    try:
                        rebuild()
                    except StepFailed as e:
                        # old behaviour: keep the critic's repaired show and its original qa findings for the next round
                        shutil.copyfile(cdir / f"show.prefix{r}.json", folder / "show.json")
                        shutil.copyfile(cdir / f"show.prefix{r}.json", cdir / f"show.repair{r}.json")
                        state["qa_fix_rebuild_error" + k] = str(e)
                    else:
                        state["qa_fix_rebuilt" + k] = True
                    save()
                if "qa_fix_rebuild_error" + k not in state:
                    state["qa_ok" + k] = bool(qa_ok())
                    if not state["qa_ok" + k]:      # the next round must fix what is wrong now
                        try:
                            qa = json.loads((folder / "out" / "qa.json").read_text(encoding="utf-8"))
                        except (OSError, ValueError):
                            qa = {}
                        state["qa_findings" + k] = qa.get("findings") or []
            state["qa_fix_done" + k] = True
            save()
        if not state["qa_ok" + k]:
            findings =state.get("qa_findings" + k) or []   # no judge call on a video qa rejected
            continue
        findings = None
        if state.get("after" + k) is None:
            after = judge(name + "-after" + k)
            if after is None:
                return state
            state["after" + k] = after
            save()
        last = state["after" + k]
        # Worse than the best so far: stop, no more repair calls (the pick below rolls back to the best).
        top = min([score(before)] + [score(state["after" + suffix(i)]) for i in applied[:-1]
                                     if state.get("qa_ok" + suffix(i)) and state.get("after" + suffix(i))])
        if score(last) > top and r < min(repairs, MAX_REPAIRS):
            state["stopped"] = f"repair {r} made it worse ({score(last)} failing vs {top})"
            save()
            break
    if applied:
        built = applied[-1]             # show.json holds the last applied repair
        kept = [(score(before), 0)] + [(score(state["after" + suffix(r)]), r) for r in applied
                                       if state.get("qa_ok" + suffix(r)) and state.get("after" + suffix(r))]
        best = min(kept, key=lambda c: (c[0], -c[1]))[1]
        if best != built:
            lost = [r for r in applied if r > best]
            reason = "; ".join((f"repair {r}: " if min(repairs, MAX_REPAIRS) > 1 else "") + why(state, r, best) for r in lost)
            src = cdir / ("show.prev.json" if best == 0 else f"show.repair{best}.json")
            shutil.copyfile(src, folder / "show.json")
            state.update(rollback_reason=reason, kept=best)
            save()
            rebuild()                   # if this fails too, StepFailed escapes and rolled_back stays unset
            state["rolled_back"] = reason
    state["done"] = True
    save()
    return state


# ---------------------------------------------------------------- for review.md

def cost_total(state):
    """Dollars paid for the critic's calls so far, and whether any figure is an estimate (files mode)."""
    t = writer.sum_calls((state or {}).get("costs") or [])
    return t["cost_usd"], t["estimated"]


def review_lines(state):
    """The "Picture critic" lines of review.md (plus a cost line when calls were paid)."""
    out = _review_lines(state)
    n = len((state or {}).get("costs") or [])
    if n:
        usd, est = cost_total(state)
        out.append(f"- Picture critic cost: ${usd:.4f}{' (estimate)' if est else ''} for {n} call{'s' if n != 1 else ''}")
    return out


def preview_lines(state):
    """The review.md lines of the critic's check on stills before render (plus a cost line when calls were paid)."""
    head = "- Picture preview (stills before render): "
    if not state:
        return [head + "not run"]
    if state.get("waiting"):
        out = [head + f"waiting for a reply file ({state['waiting']})"]
    elif state.get("error"):
        out = [head + f"the reply could not be read ({state['error']}); fix the reply file and run again"]
    elif not state.get("done"):
        out = [head + "not finished"]
    else:
        bad, rounds = fail_text(final_verdict(state)), after_repairs(state)
        out = [head + (f"still failing{rounds}, so nothing was rendered: {bad}" if bad else f"passed{rounds}")]
    n = len(state.get("costs") or [])
    if n:
        usd, est = cost_total(state)
        out.append(f"- Picture preview cost: ${usd:.4f}{' (estimate)' if est else ''} for {n} call{'s' if n != 1 else ''}")
    return out


def _review_lines(state):
    """The "Picture critic" lines of review.md: failed sentences before and after each repair, and what was kept."""
    if not state:
        return ["- Picture critic: not run"]

    def fails(r):
        return "; ".join(f"S{x['n']}: " + " ".join(x["problems"]) for x in failed(r)) or "none"

    if state.get("waiting"):
        b = state.get("before")
        nt = len(failed_transitions(b))
        shots = f" and {nt} shot change{'' if nt == 1 else 's'}" if nt else ""
        done = (f"The first look found {len(failed(b))} of {len(b.get('sentences', []))} sentences{shots} failing; the repair is not finished."
                if b else "The critic has not judged this video yet.")
        return [f"- Picture critic: waiting for a reply file ({state['waiting']}). {done}"]
    if state.get("skipped"):
        return [f"- Picture critic: skipped ({state['skipped']})"]
    if state.get("error"):
        return [f"- Picture critic: the reply could not be read ({state['error']}); fix the reply file and run again"]
    b = state.get("before") or {}
    out = [f"- Picture critic, before repair: {len(failed(b))} of {len(b.get('sentences', []))} sentences failed: {fails(b)}"]
    bt = [t for t in b.get("transitions", []) if t["verdict"] == "fail"]
    if bt:
        out.append("  - Transition problems: " + "; ".join(f"shot {t['n']}: " + " ".join(t["problems"]) for t in bt))
    tried = False
    for r in range(1, MAX_REPAIRS + 1):
        k = suffix(r)
        if state.get("repaired" + k):
            tried = True
            a = state.get("after" + k)
            if "rebuild_error" + k in state:
                out.append(f"- Picture critic, repair {r}: the rebuild failed ({state['rebuild_error' + k]})")
            elif state.get("qa_ok" + k) is False:
                fix = (f"; a layout fix was made but its rebuild failed ({state['qa_fix_rebuild_error' + k]}); the critic's repaired show was kept"
                       if "qa_fix_rebuild_error" + k in state else
                       " and a layout fix did not help" if state.get("qa_fixed" + k) else
                       f" and a layout fix was not applied ({state['qa_fix_note' + k]})" if state.get("qa_fix_note" + k) else "")
                out.append(f"- Picture critic, repair {r}: the picture check failed{fix}, so the critic did not look again")
            elif a:
                if state.get("qa_fixed" + k):
                    out.append(f"- Picture critic, repair {r}: the picture check failed; a layout fix made it pass")
                out.append(f"- Picture critic, after repair {r}: {len(failed(a))} of {len(a.get('sentences', []))} sentences failed: {fails(a)}")
                at = failed_transitions(a)
                if at:
                    out.append("  - Transition problems: " + "; ".join(f"shot {t['n']}: " + " ".join(t["problems"]) for t in at))
        elif state.get("repair_note" + k):
            tried = True
            out.append(f"- Picture critic, repair {r}: not applied ({state['repair_note' + k]})")
    if state.get("stopped"):
        out.append(f"- Picture critic: stopped: {state['stopped']}, so no more repairs were tried")
    if state.get("rolled_back"):
        if state.get("kept"):
            out.append(f"- Picture critic: kept the show from repair {state['kept']} and rebuilt the video from it ({state['rolled_back']})")
        else:
            out.append(f"- Picture critic: the repairs were rolled back and the video rebuilt from the original show ({state['rolled_back']})")
    elif not tried and failed(b):
        out.append("- Picture critic repair: off (critic_repairs is 0)")
    return out
