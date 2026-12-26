"""The one-command engine with a stand-in for Claude and for the renderer. No network, no Chrome, no real Claude."""
import json
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest

from pipeline import engine as E
from pipeline import together
from pipeline.voice import AlignmentError, align_words

SLUG = "why-cats-custom"
RULES = ("Ending types: flip (\"a, b\"), question, summing up.\n\n"
         "| Show | Other | Table |\n|---|---|---|\n| x | y | z |\n\n"
         "| Show | Opening | Type | Ending | Type |\n|---|---|---|---|---|\n| a | x | question | y | question |\n"
         "| b | x | try this | y | flip |\n| c | x | try this | y | flip |\n| d | x | try this | y | flip |\n\nText\n")
GOOD_SCRIPT = {"mood": "quirky", "ending_type": "summing up"}
CLEAR = {"verdict": "CLEAR", "findings": []}


def finding(severity="moderate"):
    return {"time": "12.5", "seen": "The tail bends backwards.", "severity": severity, "fix": "turn it"}


PROBLEMS = {"verdict": "PROBLEMS", "findings": [finding()]}


def reply(structured=None, **more):
    return {"type": "result", "subtype": "success", "is_error": False, "result": "finished", "session_id": "s-1",
            "total_cost_usd": .5, "structured_output": structured, **more}


class World:
    """A small project folder plus fakes. `answers[step]` is a reply, a (code, out, err) or an exception;
    `extra[step]` runs inside that Claude step."""

    def __init__(self, repo):
        self.repo, self.show = repo, repo / "shows" / SLUG
        self.calls, self.commands, self.prompts, self.procs = [], [], [], []
        self.answers = {"script": reply(GOOD_SCRIPT), "review": reply(CLEAR), "lastcheck": reply(CLEAR), "finallook": reply(CLEAR)}
        self.extra, self.checks, self.word_ends = {}, [], []
        self.voices, self.length = [], 52.5
        self.count = 0      # never set back, so every new script and scene differs from the one before
        self.looked, self.mixed = {}, None      # the video each review saw; the video and timeline that were mixed
        self.shots = [{"id": "a", "start": 0}, {"id": "b", "start": 9.0}]
        self.blind = set()      # the Claude steps that never get to see a picture of the scene
        self.minutes = {}       # the time limit each renderer mode got
        self.siblings = []      # the shows made at the same time

    def step_of(self, prompt):
        for step, words in {"script": "write the script", "factcheck": "check the facts", "shorten": "make the script shorter",
                            "build": "build the 3D scene", "repair": "ran the check on your scene",
                            "lastcheck": "This is the last check", "review": "Your step: review",
                            "finallook": "the final look"}.items():
            if words in prompt:
                return step
        return "fix" if "4 to 6 look-and-fix" in prompt else "polish"

    def claude(self, cmd, stdin, timeout, cwd):
        step = self.step_of(stdin)
        self.calls.append(step)
        self.count += 1
        self.commands.append(cmd)
        self.prompts.append(stdin)
        if step == "script":
            for name in E.TEXTS:
                (self.show / name).write_text(f"Why {name} text {self.count}?", encoding="utf-8")
        if step in ("build", "fix", "polish", "repair"):
            (self.show / "scene").mkdir(exist_ok=True)
            (self.show / "scene/scene.js").write_text(f"// {self.count}", encoding="utf-8")
            if step not in self.blind:
                (self.show / "out/sheet-stills.jpg").write_bytes(b"always the same picture")
        if step in ("review", "lastcheck", "finallook"):
            self.looked[step] = (self.show / f"out/{SLUG}.mp4").read_text()
        self.extra.get(step, lambda: None)()
        answer = self.answers.get(step, reply())
        if isinstance(answer, Exception):
            raise answer
        return answer if isinstance(answer, tuple) else (0, json.dumps(answer), "")

    def proc(self, cmd, timeout, cwd):
        cmd = [str(c) for c in cmd]
        line = " ".join(cmd)
        out = self.show / "out"
        if "revoice.py" in line:
            self.procs.append("voice")
            if self.voices and self.voices.pop(0) == "silent":
                return 1, "", "NoAudioReceived: No audio was received."
            end = self.word_ends.pop(0) if self.word_ends else 50.0
            (self.show / "words.json").write_text(json.dumps([{"text": "hi", "start": 0, "end": end}]))
            (self.show / "timing.txt").write_text(f"0.10-{end:.2f} Hi.\n")
            (self.show / "voice.mp3").write_bytes(b"voice")
        elif cmd[-1] in ("check", "video", "frames") and "render.mjs" in line:
            self.procs.append(cmd[-1])
            self.minutes[cmd[-1]] = timeout / 60
            if cmd[-1] == "check" and self.checks:
                return self.checks.pop(0)
            if cmd[-1] == "video":
                (out / f"{SLUG}.mp4").write_text(self.video_of_scene())
                (out / "timeline.json").write_text(json.dumps({"shots": self.shots}))
            return 0, "1.0-2.0 s WARNING: label short\nCHECK OK\n", ""
        elif "flash.py" in line:
            self.procs.append("flash")
            return 0, f"{SLUG} no flashes\n", ""
        elif "review-cuts" in line:
            Path(cmd[-1].replace("%02d", "01")).write_bytes(b"jpg")
        elif "pipeline.mix" in line:
            self.procs.append("mix")
            self.mixed = [Path(cmd[cmd.index(option) + 1]).read_text() for option in ("--video", "--timeline")]
            Path(cmd[-1]).write_text(f"final {len(self.procs)}")
        elif cmd[-1].endswith("-phone.mp4"):
            Path(cmd[-1]).write_text(f"phone {len(self.procs)}")
        return 0, "", ""

    def video_of_scene(self):
        return "video of " + (self.show / "scene/scene.js").read_text(encoding="utf-8")

    def engine(self, topic="Why cats"):
        return E.Engine(SLUG, topic, repo=self.repo, claude=self.claude, proc=self.proc, duration=lambda *a: self.length,
                        sleep=lambda s: self.procs.append("wait"), siblings=self.siblings)

    def run(self, *args):
        self.engine().run(*args)

    def stops(self, code, *args):
        with pytest.raises(E.Stop) as e:
            self.run(*args)
        assert e.value.code == code, str(e.value)
        return str(e.value)

    @property
    def state(self):
        return json.loads((self.show / "out/engine.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def project(tmp_path_factory):
    """Made once and copied for every test: starting git three times per test took most of the time."""
    tmp_path = tmp_path_factory.mktemp("project")
    for folder in ("shows/_scene-starter", "shows/_parts", "tools/custom", "assets/music"):
        (tmp_path / folder).mkdir(parents=True)
    (tmp_path / "shows/_scene-starter/stage.js").write_text("stage")
    (tmp_path / "shows/_parts/eye.js").write_text("eye")
    (tmp_path / "notes.md").write_text("notes")
    (tmp_path / "tools/custom/script-rules.md").write_text(RULES, encoding="utf-8")
    (tmp_path / "assets/music/LEDGER.csv").write_text("file\na.mp3\nb.mp3\n")
    (tmp_path / "assets/music/tracks.yaml").write_text("a.mp3: {tags: [quirky], start_at: 3}\nb.mp3: {tags: [cosmic]}\n")
    for name in ("a.mp3", "b.mp3"):
        (tmp_path / "assets/music" / name).write_bytes(b"m")
    for cmd in (["init", "-q"], ["add", "."], ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"]):
        subprocess.run(["git", *cmd], cwd=tmp_path, check=True, capture_output=True)
    return tmp_path


@pytest.fixture
def world(tmp_path, project, monkeypatch):
    monkeypatch.setattr(E.shutil, "which", lambda name: name)       # searching the whole PATH for every command is slow
    return World(shutil.copytree(project, tmp_path / "project"))


RENDER = ["check", "video", "frames", "flash"]


def test_full_run_with_problems_goes_through_every_step(world):
    world.answers.update(review=reply(PROBLEMS), lastcheck=reply(PROBLEMS))
    world.run()
    assert world.calls == ["script", "factcheck", "build", "review", "fix", "lastcheck", "polish", "finallook"]
    assert world.procs == ["voice"] + RENDER * 3 + ["mix"]
    assert world.state["done"] == E.ORDER
    assert world.state["track"] == "a.mp3" and world.state["cost"]["build"] == .5
    fix = world.prompts[4]
    assert "The tail bends backwards." in fix and "[moderate] at 12.5" in fix
    review = world.prompts[3]
    assert "no flashes" in review and "WARNING: label short" in review and "review-cuts/cut-01.jpg" in review
    assert not any("{{" in p for p in world.prompts)
    assert (world.show / "v2/scene.js").read_text() == "// 3"      # the scene before the fix; v1 holds the fact-checked texts
    assert (world.show / "v3/scene.js").exists() and not (world.show / "v4").exists()


def test_clear_reviews_skip_fix_and_its_render(world):
    world.run()
    assert world.calls == ["script", "factcheck", "build", "review", "lastcheck", "finallook"]
    assert world.procs == ["voice"] + RENDER + ["mix"]


def test_same_command_goes_on_after_a_stop(world):
    world.answers["build"] = (1, json.dumps(reply(is_error=True, result="something odd")), "")
    world.stops(E.FAILED)
    assert world.state["done"] == ["script", "factcheck", "voice"] and world.state["stopped"]["step"] == "build"
    del world.answers["build"]
    world.calls.clear()
    world.run()
    assert world.calls[0] == "build" and "stopped" not in world.state


def test_from_step_does_that_step_and_all_after_it(world):
    world.run()
    world.calls.clear(), world.procs.clear()
    world.run("lastcheck")
    assert world.calls == ["lastcheck", "finallook"] and world.procs == ["mix"]
    world.calls.clear(), world.procs.clear()
    world.run("render-polish")      # asked for by name, so it runs although nothing had to be polished
    assert world.calls == ["finallook"] and world.procs == RENDER + ["mix"]


def test_from_step_refuses_when_a_step_before_it_never_finished(world):
    message = world.stops(E.USAGE, "build")
    assert "script, factcheck, voice" in message and "without --from-step" in message and not world.calls
    world.answers["review"] = reply(None)
    world.stops(E.FAILED)                       # and the advice works: it starts at the script
    before = world.state
    assert "not finished: review." in world.stops(E.USAGE, "fix")
    assert world.state == before


@pytest.mark.parametrize("answer", [
    reply(None), reply("CLEAR"), reply({"verdict": "CLEAR"}), reply({"verdict": "OK", "findings": []}),
    reply({"verdict": "CLEAR", "findings": [finding()]}), reply({"verdict": "PROBLEMS", "findings": []}),
    reply({"verdict": "PROBLEMS", "findings": [{"time": "1"}]}), reply({"verdict": "PROBLEMS", "findings": [finding("huge")]}),
    (0, "not json", ""), (0, "", ""), (0, "[]", "")])
def test_an_unclear_review_is_never_a_pass(world, answer):
    world.answers["review"] = answer
    world.stops(E.FAILED)
    assert "review" not in world.state["done"] and "review" not in world.state["findings"]


@pytest.mark.parametrize("answer", [None, {}, {**GOOD_SCRIPT, "mood": "sad"}, {**GOOD_SCRIPT, "ending_type": "flip"}])
def test_script_answer_is_checked(world, answer):
    world.answers["script"] = reply(answer)
    world.stops(E.FAILED)
    assert world.state["done"] == []


def test_types_of_the_last_three_videos_are_not_offered():
    assert E.free_types(RULES) == ["question", "summing up"]
    assert E.free_types((E.REPO / "tools/custom/script-rules.md").read_text(encoding="utf-8"))     # the real file
    with pytest.raises(E.Stop):
        E.free_types("nothing here")


@pytest.mark.parametrize("step", ["script", "factcheck"])
def test_the_first_sentence_must_be_a_question(world, step):
    text = "Cats purr. Why do they?"
    world.extra[step] = lambda: (world.show / "script.txt").write_text(text, encoding="utf-8")
    assert "question mark" in world.stops(E.FAILED) and "factcheck" not in world.state["done"]
    assert ("factcheck" in world.calls) == (step == "factcheck")


@pytest.mark.parametrize("step, from_step", [("script", None), ("script", "script"), ("factcheck", None)])
def test_a_hand_edit_of_the_question_is_kept(world, step, from_step):
    if from_step:
        world.run()
        world.calls.clear()
    world.extra[step] = lambda: (world.show / "script.txt").write_text("Cats purr.", encoding="utf-8")
    assert "without --from-step" in world.stops(E.FAILED, from_step)
    world.extra.clear()
    (world.show / "script.txt").write_text("Why do cats purr?", encoding="utf-8")
    world.calls.clear()
    world.run()
    assert "script" not in world.calls and (world.show / "script.txt").read_text(encoding="utf-8") == "Why do cats purr?"


@pytest.mark.parametrize("text, ok", [
    ("Is Mt. Everest still growing?", True), ("Why is Mt. St. Helens so quiet?", True), ("Why is No. 5 famous?", True),
    ("Cats purr. Why do they?", False), ("Mt. Everest grows. Why?", False), ("No. Why do cats purr?", False)])
def test_mt_and_no_do_not_end_the_first_sentence(world, text, ok):
    engine = world.engine()
    engine.show.mkdir(parents=True, exist_ok=True)
    engine.state = {}
    (engine.show / "script.txt").write_text(text, encoding="utf-8")
    if ok:
        engine.need_question()
    else:
        with pytest.raises(E.Stop):
            engine.need_question()


@pytest.mark.parametrize("text, ok", [
    ("Why do cats purr? It calms them. They hum. So why when hurt? It soothes. That is all.", True),
    # past halfway by words, not by sentence count
    ("Why do cats purr? It calms them down when they feel safe and warm at home. So why do they also purr when hurt? "
     "It soothes. It heals. It calms. It helps. That is all.", True),
    ("Why do cats purr? It calms them. They hum. It soothes. That is all.", False),
    ("Why do cats purr? Is it joy? They hum. It calms them. It soothes. That is all.", False),     # too early
    ("Why do cats purr? It calms them. They hum. It soothes. Is yours happy?", False)])            # never answered
def test_a_new_script_needs_a_second_question(world, text, ok):
    world.extra["script"] = lambda: (world.show / "script.txt").write_text(text, encoding="utf-8")
    if ok:
        world.run()
    else:
        assert "second question" in world.stops(E.FAILED) and "factcheck" not in world.calls
        engine = world.engine()
        engine.state = {"opening_type": "question"}     # a script from before this rule is left alone
        engine.need_question()


def test_shortening_must_keep_the_second_question(world):
    world.word_ends = [58.4]
    text = "Why do cats purr? It calms them. They hum. It soothes. That is all."
    world.extra["shorten"] = lambda: (world.show / "script.txt").write_text(text, encoding="utf-8")
    assert "second question" in world.stops(E.FAILED) and "build" not in world.calls


def test_a_run_with_an_older_opening_type_keeps_its_opening(world, capsys):
    path = world.show / "out/engine.json"

    def older():        # what an engine from before the rule had saved, with a script that opens with a statement
        state = json.loads(path.read_text(encoding="utf-8"))
        path.write_text(json.dumps({**state, "opening_type": "try this"}), encoding="utf-8")
        (world.show / "script.txt").write_text("Watch this cat.", encoding="utf-8")
    world.answers["factcheck"] = {"is_error": True, "result": "boom"}
    world.stops(E.FAILED)
    older()
    del world.answers["factcheck"]
    world.run()
    assert world.state["done"] == E.ORDER
    assert 'opening type "try this"' in capsys.readouterr().out


@pytest.mark.parametrize("result, code, words", [
    ("Failed to authenticate: OAuth session expired and could not be refreshed", E.SIGNED_OUT, "claude auth login"),
    ("Not logged in · Please run /login", E.SIGNED_OUT, "claude auth login"),
    ("You've hit your session limit · resets 3pm", E.LIMIT, "after the reset"),
    ("Server is temporarily limiting requests (not your usage limit)", E.FAILED, "failed"),
    ("API Error: 500", E.FAILED, "API Error: 500")])
def test_error_kinds(world, result, code, words):
    # "subtype" still says success when is_error is true
    world.answers["factcheck"] = (1, json.dumps(reply(is_error=True, result=result)), "")
    assert words in world.stops(code)
    assert world.state["done"] == ["script"]
    world.answers["factcheck"] = (0, json.dumps(reply(is_error=True, result=result)), "")
    world.stops(code)


def test_spending_cap_has_its_own_message(world):
    world.answers["build"] = (1, json.dumps({"subtype": "error_max_budget_usd", "is_error": True, "session_id": "s-9"}), "")
    assert "spending cap" in world.stops(E.FAILED)
    assert world.state["sessions"]["build"] == "s-9"


def test_timeout_is_a_stop(world):
    world.answers["build"] = subprocess.TimeoutExpired("claude", 1)
    assert "took longer" in world.stops(E.FAILED)


@pytest.mark.parametrize("step, name", [
    ("build", "script.txt"), ("build", "voice.mp3"), ("build", "words.json"), ("build", "timing.txt"), ("build", "SOURCES.md"),
    ("build", "direction.md"), ("build", "out/engine.json"), ("build", "stray.txt"), ("factcheck", "scene/scene.js"),
    ("review", "scene/scene.js"), ("review", "out/note.txt"), ("finallook", "script.txt")])
def test_a_step_may_change_only_its_own_files(world, step, name):
    def change():
        (world.show / name).parent.mkdir(exist_ok=True)
        (world.show / name).write_text("changed")
    world.extra[step] = change
    message = world.stops(E.CHANGED)
    assert f"shows/{SLUG}/{name}" in message and "Nothing was put back" in message
    assert step not in world.state["done"]
    if name != "out/engine.json":
        assert (world.show / name).read_text() == "changed"


@pytest.mark.parametrize("name", ["notes.md", "new.txt", "shows/_scene-starter/stage.js", "shows/_parts/eye.js"])
def test_a_change_outside_the_folder_stops_the_run(world, name):
    world.extra["build"] = lambda: (world.repo / name).write_text("changed")
    message = world.stops(E.CHANGED)
    assert name in message and "someone else edited" in message and "--accept-changes" in message and "--from-step" not in message
    assert world.stops(E.CHANGED) == message                    # it stays, on a plain rerun too
    world.stops(E.CHANGED, "render")                            # and skipping the step does not get round it
    calls = len(world.calls)
    world.run(None, True)
    assert world.calls[calls:] == ["review", "lastcheck", "finallook"]      # the finished build is not paid for twice
    assert not (world.show / "out/engine.before.json").exists()


def test_a_deleted_file_outside_the_folder_stops_the_run(world):
    world.extra["build"] = lambda: (world.repo / "notes.md").unlink()
    assert "notes.md" in world.stops(E.CHANGED)


def test_a_stop_after_from_step_says_to_leave_it_out(monkeypatch, capsys):
    started = True

    def stop(self, from_step, accept):
        self.went_back = started
        raise E.Stop("The plan limit is reached.", E.LIMIT)
    monkeypatch.setattr(E.Engine, "run", stop)
    assert E.main(["Cats", "--from-step", "build"]) == E.LIMIT
    assert "Leave out --from-step" in capsys.readouterr().err
    E.main(["Cats"])
    assert "Leave out" not in capsys.readouterr().err
    started = False
    E.main(["Cats", "--from-step", "build"])
    message = capsys.readouterr().err
    assert "Leave out" not in message and "keep --from-step build" in message


def test_a_redo_while_the_show_is_busy_says_to_keep_from_step(world, monkeypatch, capsys):
    world.run()
    first, engines = world.engine().lock(), [world.engine(), world.engine()]
    monkeypatch.setattr(E, "Engine", lambda slug, topic, siblings: engines.pop())
    assert E.main(["Why cats", "--slug", SLUG, "--from-step", "build"]) == E.BUSY
    message = capsys.readouterr().err
    assert "Leave out" not in message and "keep --from-step build" in message
    first.close()
    calls = len(world.calls)
    assert E.main(["Why cats", "--slug", SLUG, "--from-step", "build"]) == E.OK
    assert world.calls[calls] == "build"


def test_the_guard_also_runs_when_claude_failed(world):
    world.answers["build"] = (1, "", "crash")
    world.extra["build"] = lambda: (world.repo / "notes.md").write_text("changed")
    world.stops(E.CHANGED)


def test_a_plan_limit_and_a_changed_file_are_both_reported_and_the_step_is_done_after_all(world, monkeypatch, capsys):
    world.answers["lastcheck"] = reply(PROBLEMS)
    world.answers["polish"] = (1, json.dumps(reply(is_error=True, result="You've hit your session limit · resets 3pm")), "")
    world.extra["polish"] = lambda: (world.repo / "notes.md").write_text("changed")
    message = world.stops(E.CHANGED)
    assert message.index("plan limit is reached") < message.index("notes.md")
    assert "--from-step" not in message and "runs again" in message
    assert world.stops(E.CHANGED) == message        # the reason is still there on a rerun
    monkeypatch.setattr(E, "Engine", lambda slug, topic, siblings, make=E.Engine: make(slug, topic, repo=world.repo))
    assert E.main(["Why cats", "--slug", SLUG, "--from-step", "render-polish"]) == E.CHANGED
    assert "Leave out --from-step this time: the polish step comes before" in capsys.readouterr().err
    monkeypatch.undo()
    del world.answers["polish"], world.extra["polish"]
    world.calls.clear(), world.procs.clear()
    world.run(None, True)
    assert world.calls == ["polish", "finallook"] and world.procs == RENDER + ["mix"]


def test_a_changed_timing_file_is_not_the_new_baseline_after_a_stop(world):
    world.extra["build"] = lambda: (world.show / "timing.txt").write_text("0.10-9.00 Hi.\n")
    world.stops(E.CHANGED)
    del world.extra["build"]
    world.calls.clear(), world.procs.clear()
    assert "timing.txt" in world.stops(E.CHANGED) and not world.calls
    world.run(None, True)
    assert world.procs[0] == "voice" and world.calls[0] == "build"
    assert (world.show / "timing.txt").read_text() == "0.10-50.00 Hi.\n"


def test_redoing_the_step_settles_the_stop(world):
    world.extra["build"] = lambda: (world.repo / "notes.md").write_text("changed")
    world.stops(E.CHANGED)
    del world.extra["build"]
    world.calls.clear()
    world.run("build")
    assert world.calls[0] == "build"


@pytest.mark.parametrize("name", ["notes.md", None])
def test_a_run_cut_off_by_ctrl_c_is_compared_on_the_next_start(world, name):
    world.answers["review"] = reply(PROBLEMS)

    def cut_off():
        if name:
            (world.repo / name).write_text("changed")
        raise KeyboardInterrupt
    world.extra["fix"] = cut_off
    with pytest.raises(KeyboardInterrupt):
        world.run()
    del world.extra["fix"]
    world.calls.clear(), world.procs.clear()
    if name:
        assert name in world.stops(E.CHANGED) and not world.calls
        world.run(None, True)
    else:
        world.run()
    assert world.calls[0] == "fix" and world.procs[0] == "check"        # its own half-done scene is no change from outside


def test_changes_cannot_be_accepted_before_they_were_shown(world):
    def cut_off():
        (world.repo / "notes.md").write_text("changed")
        raise KeyboardInterrupt
    world.extra["build"] = cut_off
    with pytest.raises(KeyboardInterrupt):
        world.run()
    assert "notes.md" in world.stops(E.CHANGED, None, True)


LIMIT = (1, json.dumps(reply(is_error=True, result="You've hit your session limit")), "")


def test_a_half_done_fix_is_never_judged_on_the_old_video(world, capsys):
    world.answers.update(review=reply(PROBLEMS), fix=LIMIT)
    world.stops(E.LIMIT)                        # the scene is changed, the video is still the old one
    before = world.state
    assert "not finished: fix, render-fix." in world.stops(E.USAGE, "lastcheck") and world.state == before
    world.answers["review"] = reply(CLEAR)
    world.calls.clear(), world.procs.clear(), capsys.readouterr()
    world.run("review")
    assert world.calls == ["review", "lastcheck", "finallook"] and world.procs == RENDER + ["mix"]
    assert world.looked["review"] == world.mixed[0] == world.video_of_scene()
    assert "was not made from the scene and words as they are now. Doing render and" in capsys.readouterr().out


def test_a_half_done_polish_is_rendered_although_the_first_review_was_clear(world):
    world.answers.update(lastcheck=reply(PROBLEMS), polish=LIMIT)
    world.stops(E.LIMIT)
    world.answers["lastcheck"] = reply(CLEAR)
    world.calls.clear(), world.procs.clear()
    world.run("lastcheck")
    assert world.calls == ["lastcheck", "finallook"] and world.procs == RENDER + ["mix"]
    assert world.looked["lastcheck"] == world.mixed[0] == world.video_of_scene()


def test_the_mix_uses_the_timeline_of_the_render(world):
    world.answers["review"] = reply(PROBLEMS)
    world.run()
    timeline = world.show / "out/timeline.json"
    old = timeline.read_text()
    timeline.write_text('{"shots": [], "events": "of a later stills command"}')
    world.run("mix")
    assert world.mixed[1] == old


@pytest.mark.parametrize("names, procs", [(["-final"], ["mix"]), (["-final-phone"], ["mix"]), (["-final", "-final-phone"], ["mix"]),
                                          ([""], RENDER + ["mix"])])
def test_a_missing_video_is_made_again_before_done(world, capsys, names, procs):
    world.run()
    for name in names:
        (world.show / f"out/{SLUG}{name}.mp4").unlink()
    world.procs.clear(), capsys.readouterr()
    world.run()
    assert world.procs == procs and f"{SLUG}{names[0]}.mp4" in capsys.readouterr().out.splitlines()[0]
    assert all((world.show / f"out/{SLUG}{name}.mp4").exists() for name in ("", "-final", "-final-phone"))


def test_a_script_edited_after_a_kept_fact_check_is_checked_again(world):
    world.extra["factcheck"] = lambda: (world.repo / "notes.md").write_text("changed")
    world.stops(E.CHANGED)
    del world.extra["factcheck"]
    (world.show / "script.txt").write_text("Edited by hand?")
    world.calls.clear()
    world.run(None, True)
    assert world.calls[0] == "factcheck"


@pytest.mark.parametrize("step", ["factcheck", "shorten"])
def test_a_hand_edit_after_a_kept_answer_drops_the_question_is_fact_checked(world, step):
    def spoil():
        (world.show / "script.txt").write_text("Cats purr.", encoding="utf-8")
        (world.repo / "notes.md").write_text("changed")
    if step == "shorten":
        world.word_ends = [58.4]
    world.extra[step] = spoil
    world.stops(E.CHANGED)
    del world.extra[step]
    world.calls.clear()
    assert "question mark" in world.stops(E.FAILED, None, True) and step not in world.calls
    (world.show / "script.txt").write_text("Why do cats purr?", encoding="utf-8")
    world.calls.clear()
    world.run()
    assert world.calls[0] == "factcheck"


@pytest.mark.parametrize("name, step, calls, procs", [
    ("script.txt", "factcheck", ["factcheck", "build", "review", "lastcheck", "finallook"], ["voice"] + RENDER + ["mix"]),
    ("direction.md", "factcheck", ["factcheck", "build", "review", "lastcheck", "finallook"], ["voice"] + RENDER + ["mix"]),
    ("words.json", "voice", ["build", "review", "lastcheck", "finallook"], ["voice"] + RENDER + ["mix"]),
    ("scene/scene.js", "render", ["review", "lastcheck", "finallook"], RENDER + ["mix"])])
def test_a_changed_input_restarts_from_the_first_step_that_used_it(world, capsys, name, step, calls, procs):
    world.run()
    world.calls.clear(), world.procs.clear()
    world.run()
    assert not world.calls and not world.procs      # nothing changed, nothing done
    (world.show / name).write_text("edited by hand?")
    world.run()
    assert world.calls == calls and world.procs == procs
    assert f"Changed since the {step} step used it: {name}" in capsys.readouterr().out
    assert world.state["done"] == E.ORDER


def test_a_script_edited_during_the_build_gets_a_new_fact_check_and_voice(world):
    world.extra["build"] = lambda: (world.show / "script.txt").write_text("Edited by hand?")
    world.stops(E.CHANGED)
    del world.extra["build"]
    world.calls.clear(), world.procs.clear()
    world.run(None, True)
    assert world.calls[:2] == ["factcheck", "build"] and world.procs[0] == "voice"


def test_a_script_edited_while_python_renders_is_noticed_in_the_same_run(world):
    proc, edited = world.proc, []

    def edit(cmd, timeout, cwd):
        if cmd[-1] == "video" and not edited:
            edited.append((world.show / "script.txt").write_text("Edited by hand?"))
        return proc(cmd, timeout, cwd)
    world.proc = edit
    world.run()
    assert world.calls == ["script", "factcheck", "build", "factcheck", "build", "review", "lastcheck", "finallook"]
    assert world.procs.count("voice") == 2


@pytest.mark.parametrize("step, review", [("fix", "review"), ("polish", "lastcheck")])
def test_a_fix_that_changes_nothing_is_not_done(world, step, review):
    world.answers[review] = reply(PROBLEMS)
    world.answers[step] = reply(result="I could not edit", permission_denials=[{}] * 9)
    scene = world.show / "scene/scene.js"
    world.extra[step] = lambda: scene.write_text("// 3")         # as the build left it
    message = world.stops(E.FAILED)
    assert "changed nothing" in message and "I could not edit" in message
    assert "without --from-step if you used it" in message      # or the way out would be a whole new build
    assert step not in world.state["done"] and "mix" not in world.procs
    saved = (world.show / "out/engine.json").read_bytes()
    calls = len(world.calls)
    world.run(re.search(r"--from-step (\w+)", message)[1])      # the owner agrees: its first advice works and asks no fixer
    assert step not in world.calls[calls:] and world.state["done"] == E.ORDER
    (world.show / "out/engine.json").write_bytes(saved)
    del world.extra[step]
    world.run()
    assert world.calls.count(step) == 2


def test_a_fix_that_was_ready_when_the_limit_came_does_not_stop_for_ever(world):
    world.answers["review"] = reply(PROBLEMS)
    world.answers["fix"] = (1, json.dumps(reply(is_error=True, result="You've hit your session limit")), "")
    world.extra["fix"] = lambda: (world.show / "scene/scene.js").write_text("// repaired")
    world.stops(E.LIMIT)
    del world.answers["fix"]
    world.calls.clear()
    world.run()         # writes the same scene again
    assert world.calls == ["fix", "lastcheck", "finallook"]


def test_a_commit_by_someone_else_is_not_a_change(world):
    (world.repo / "notes.md").write_text("edited before the run")
    world.extra["build"] = lambda: subprocess.run(
        ["git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qam", "y"], cwd=world.repo, check=True)
    world.run()


def test_long_voice_is_shortened_once(world):
    world.word_ends, world.length = [58.4, 55.0], 57.5
    world.run()
    assert world.calls[:3] == ["script", "factcheck", "shorten"] and world.procs[:2] == ["voice", "voice"]
    assert "58.40 s" in world.prompts[2]


def test_shortening_must_keep_the_question(world):
    world.word_ends = [58.4]
    world.extra["shorten"] = lambda: (world.show / "script.txt").write_text("Cats purr.", encoding="utf-8")
    assert "question mark" in world.stops(E.FAILED)
    assert "question mark" in world.stops(E.FAILED)     # the same command again does not let it through
    assert "build" not in world.calls


def test_still_too_long_stops_and_does_not_shorten_again(world):
    world.word_ends = [58.4, 57.5, 57.5]        # 57.5 + 2.5 is exactly 60: not under it
    assert "by hand" in world.stops(E.FAILED)
    world.stops(E.FAILED)
    assert world.calls.count("shorten") == 1 and "build" not in world.calls


@pytest.mark.parametrize("end, calls", [(57.484, 1), (57.49, 1), (57.47, 0)])
def test_a_voice_that_would_round_up_to_60_seconds_is_shortened(world, end, calls):
    world.word_ends = [end, end - 1]
    world.length = round((end - calls + E.TAIL) * E.FPS) / E.FPS        # as the renderer does it
    world.run()
    assert world.calls.count("shorten") == calls and world.length < 60


def test_a_voice_that_does_not_match_the_script_gets_plain_advice(world):
    proc = world.proc
    world.proc = lambda cmd, timeout, cwd: (1, "", 'Traceback:\n  File "revoice.py", line 13\nAssertionError: words do not match '
                                            'the script at: It is 1,500 km.') if "revoice.py" in str(cmd) else proc(cmd, timeout, cwd)
    message = world.stops(E.FAILED)
    assert "It is 1,500 km." in message and "script.txt" in message and "AssertionError" not in message
    world.proc = proc
    (world.show / "script.txt").write_text("Rewritten?")
    world.run()
    assert world.calls.count("factcheck") == 2


def test_a_real_alignment_error_gets_the_same_advice(world):
    with pytest.raises(AlignmentError) as real:
        align_words("5 kg", [{"text": "five", "start": 0, "end": 1}, {"text": "kilograms", "start": 1, "end": 2}])
    out = f"Traceback (most recent call last):\n  File \"voice.py\"\npipeline.voice.AlignmentError: {real.value}\n"
    proc = world.proc
    world.proc = lambda cmd, timeout, cwd: (1, "", out) if "revoice.py" in str(cmd) else proc(cmd, timeout, cwd)
    message = world.stops(E.FAILED)
    assert "Rewrite that place" in message and "kilograms" in message and "Traceback" not in message


def test_a_redo_is_not_called_an_unfinished_run(world):
    world.run()
    world.calls, world.prompts = [], []
    world.run("script")
    for step in ("script", "build"):
        prompt = world.prompts[world.calls.index(step)]
        assert "a redo that the owner asked for" in prompt and "unfinished run" not in prompt


LIMIT = (1, json.dumps(reply(is_error=True, result="You've hit your session limit")), "")
MAIN_AND_OTHER = [("script", "script.txt", "SOURCES.md"), ("build", "scene/scene.js", "scene/cloud.js")]


def leaves_main_file(world, main, other=None):
    """What a Claude run does that does not touch the main file, and at most writes another one."""
    old = (world.show / main).read_text(encoding="utf-8")

    def extra():
        (world.show / main).write_text(old, encoding="utf-8")
        if other:
            (world.show / other).write_text("new", encoding="utf-8")
    return extra


@pytest.mark.parametrize("step, main, other", MAIN_AND_OTHER)
def test_a_redo_cut_off_before_the_main_file_is_still_a_redo(world, step, main, other):
    world.run()
    world.extra[step], world.answers[step] = leaves_main_file(world, main, other), LIMIT
    world.stops(E.LIMIT, step)
    world.extra.clear(), world.calls.clear(), world.prompts.clear()
    world.stops(E.LIMIT)            # this time the main file is new when the limit comes
    assert "a redo that the owner asked for" in world.prompts[0] and "unfinished run" not in world.prompts[0]
    world.answers[step] = reply(GOOD_SCRIPT)
    world.extra[step] = leaves_main_file(world, main)       # the new version was ready: that is not "nothing changed"
    world.calls.clear(), world.prompts.clear()
    world.run()
    assert "begun and cut off" in world.prompts[0] and "not the old one" in " ".join(world.prompts[0].split())
    assert "unfinished run" not in world.prompts[0] and world.state["done"] == E.ORDER and not world.state["again"]


@pytest.mark.parametrize("step, main, other", MAIN_AND_OTHER)
def test_a_redo_that_leaves_the_main_file_as_it_was_is_not_done(world, step, main, other):
    world.run()
    world.extra[step] = leaves_main_file(world, main, other)
    world.answers[step] = reply(GOOD_SCRIPT, result="I could not")
    message = world.stops(E.FAILED, step)
    assert main in message and "I could not" in message and "without --from-step if you used it" in message
    assert step not in world.state["done"]
    saved = (world.show / "out/engine.json").read_bytes()
    world.calls.clear()
    world.run(re.search(r"--from-step (\w+)", message)[1])      # the owner keeps the old one: the first advice works
    assert step not in world.calls and world.state["done"] == E.ORDER and step not in world.state["again"]
    (world.show / "out/engine.json").write_bytes(saved)
    world.extra.clear(), world.calls.clear()
    world.run()                                                 # and so does the second
    assert world.calls[0] == step and world.state["done"] == E.ORDER


def test_a_changed_script_keeps_what_still_fits_of_the_scene(world):
    world.run()
    (world.show / "script.txt").write_text("My own words?", encoding="utf-8")
    world.extra["build"], world.answers["build"] = leaves_main_file(world, "scene/scene.js", "scene/cloud.js"), LIMIT
    world.calls, world.prompts = [], []
    world.stops(E.LIMIT)
    world.stops(E.LIMIT)            # a new helper file does not take the notice away
    for prompt in world.prompts[world.calls.index("build"):]:
        assert "have changed since the last scene" in prompt and "keep what still fits" in prompt
    del world.answers["build"]
    world.run()                     # the old scene still fits: no reason to stop
    assert world.state["done"] == E.ORDER


def test_a_changed_script_is_still_told_when_the_scene_was_half_adapted(world):
    world.run()
    (world.show / "script.txt").write_text("My own words?", encoding="utf-8")
    world.answers["build"] = LIMIT
    world.stops(E.LIMIT)
    del world.answers["build"]
    world.calls, world.prompts = [], []
    world.run()
    assert "have changed since the last scene" in world.prompts[0] and "begun and cut off" in world.prompts[0]


def test_a_script_edited_after_a_cut_off_redo_of_the_scene_is_told_too(world):
    world.run()
    world.answers["build"] = LIMIT
    world.stops(E.LIMIT, "build")
    del world.answers["build"]
    (world.show / "script.txt").write_text("My own words?", encoding="utf-8")
    world.calls, world.prompts = [], []
    world.run()
    prompt = world.prompts[world.calls.index("build")]
    assert "asked for a new scene" in prompt and "words and times as they are now" in prompt


@pytest.mark.parametrize("step, edit", [("voice", False), ("factcheck", True)])
def test_a_redo_from_an_earlier_step_keeps_what_still_fits_of_the_scene(world, step, edit):
    world.run()
    if edit:
        (world.show / "script.txt").write_text("My own words?", encoding="utf-8")
    world.calls, world.prompts = [], []
    world.run(step)
    assert "keep what still fits" in world.prompts[world.calls.index("build")]


def test_a_dry_run_of_a_redo_shows_the_redo_prompt(world, capsys):
    world.run()
    capsys.readouterr()
    before = world.state
    world.engine().dry_run("script")
    out = capsys.readouterr().out
    assert "a redo that the owner asked for" in out and "unfinished run" not in out and world.state == before


def test_texts_are_kept_before_a_step_that_may_change_them(world):
    world.run()
    (world.show / "script.txt").write_text("My own words?", encoding="utf-8")
    world.extra["factcheck"] = lambda: (world.show / "script.txt").write_text("Changed?", encoding="utf-8")
    world.run()
    kept = [p.read_text(encoding="utf-8") for p in world.show.glob("v*/script.txt")]
    assert "My own words?" in kept and list(world.show.glob("v*/SOURCES.md")) and list(world.show.glob("v*/direction.md"))


def test_done_lists_what_the_final_look_left(world, capsys):
    world.answers["finallook"] = reply(PROBLEMS)
    world.run()
    assert PROBLEMS["findings"][0]["seen"] in capsys.readouterr().out.split("DONE.")[1]


@pytest.mark.parametrize("fails", ["video", "frames", "flash.py"])
def test_a_failed_render_tool_says_what_to_do(world, fails):
    proc = world.proc
    world.proc = lambda cmd, timeout, cwd: (1, "", "boom") if fails in str(cmd[-2:] if fails == "flash.py" else cmd[-1]) else proc(cmd, timeout, cwd)
    assert "run the same command again" in world.stops(E.FAILED)


def test_another_python_gets_advice_instead_of_a_traceback():
    r = subprocess.run([sys.executable, "-S", "-m", "pipeline.engine", "x", "--dry-run"], capture_output=True, text=True,
                       cwd=Path(__file__).resolve().parents[2])     # -S: no installed packages
    assert r.returncode and ".venv" in r.stderr and "Traceback" not in r.stderr


def test_the_usage_text_names_the_project_python(capsys):
    with pytest.raises(SystemExit):
        E.main(["--help"])
    assert ".venv" in capsys.readouterr().out


def test_a_missing_file_names_the_step_that_makes_it(world):
    world.run()
    (world.show / "script.txt").unlink()
    assert "--from-step script" in world.stops(E.FAILED)
    world.run("script")


def test_a_program_that_is_not_installed_is_named(world, monkeypatch):
    monkeypatch.setattr(E, "command", lambda *a: ["no-such-program-at-all"])
    world.claude = E.run_proc
    message = world.stops(E.FAILED)
    assert '"no-such-program-at-all" is not installed' in message and "unexpected" not in message
    assert not (world.show / "out/engine.before.json").exists()


def test_silent_voice_is_tried_eight_times_with_waits(world):
    world.voices = ["silent"] * 7 + ["ok"]
    world.run()
    assert world.procs[:15] == ["voice", "wait"] * 7 + ["voice"] and world.procs.count("wait") == 7
    world.voices, world.procs = ["silent"] * 8, []
    assert "No audio was received" in world.stops(E.FAILED, "voice")
    assert world.procs == ["voice", "wait"] * 7 + ["voice"]


def test_another_voice_fault_stops_at_once(world):
    proc, tries = world.proc, []
    world.proc = lambda cmd, timeout, cwd: (tries.append(1), (1, "", "PermissionError: voice.mp3"))[1] if "revoice.py" in str(cmd) \
        else proc(cmd, timeout, cwd)
    assert "PermissionError" in world.stops(E.FAILED)
    assert len(tries) == 1 and "wait" not in world.procs


BAD_CHECK = (1, "3.0 s label HEART overlaps\nCHECK FAILED: 1 problem(s)", "")


def test_a_build_that_saw_no_picture_is_not_done(world):
    world.blind = {"build"}
    for _ in range(2):          # still no memory the second time: it stops again and does not go on
        message = world.stops(E.MEMORY)
        assert "without seeing a single picture" in message and "same command again" in message and "finished" in message
        assert world.state["done"] == ["script", "factcheck", "voice"] and "check" not in world.procs
        assert "unfinished run: look at stills" in world.prompts[-1]
    built = (world.show / "scene/scene.js").read_text()
    assert "not finished: build" in world.stops(E.USAGE, "render")      # no way around the look
    world.blind = set()
    world.calls.clear(), world.prompts.clear()
    world.extra["build"] = lambda: (world.show / "scene/scene.js").write_text(built)       # it looks and is content
    world.run()
    assert world.calls == ["build", "review", "lastcheck", "finallook"] and world.state["done"] == E.ORDER
    assert "unfinished run: look at stills" in world.prompts[0] and "a redo" not in world.prompts[0]


def test_a_redo_that_saw_no_picture_goes_on_with_the_new_scene(world):
    world.run()
    world.blind = {"build"}     # the sheet of the first build is still there, and does not count
    world.stops(E.MEMORY, "build")
    world.blind = set()
    world.run()
    assert "Look at stills and go on with the new version" in world.prompts[-4] and world.state["done"] == E.ORDER


@pytest.mark.parametrize("step, review", [("fix", "review"), ("polish", "lastcheck")])
def test_a_fix_that_saw_no_picture_is_not_done(world, step, review):
    world.answers[review] = reply(PROBLEMS)
    world.blind = {step}
    world.stops(E.MEMORY)
    fixed = (world.show / "scene/scene.js").read_text()
    after = E.ORDER[E.ORDER.index(step) + 2]
    assert step not in world.state["done"] and f"not finished: {step}" in world.stops(E.USAGE, after)
    world.extra[step] = lambda: (world.show / "scene/scene.js").write_text(fixed)       # nothing more to change
    world.stops(E.MEMORY)       # the scene is still unseen, although this run changed nothing
    world.blind = set()
    world.calls.clear()
    world.run()
    prompt = world.prompts[-len(world.calls)]
    assert world.calls[0] == step and "The tail bends backwards." in prompt and "without a new picture" in prompt
    assert world.state["done"] == E.ORDER and world.mixed[0] == f"video of {fixed}"


def test_a_fix_that_changed_and_saw_nothing_gets_the_nothing_changed_advice(world):
    world.answers["review"], world.blind = reply(PROBLEMS), {"fix"}
    world.extra["fix"] = lambda: (world.show / "scene/scene.js").write_text("// 3")     # as the build left it
    assert "changed nothing" in world.stops(E.FAILED)
    world.run("lastcheck")
    assert world.state["done"] == E.ORDER


def test_a_repair_that_saw_no_picture_is_sent_again_before_any_check(world):
    world.checks, world.blind = [BAD_CHECK], {"repair"}
    for _ in range(2):
        world.stops(E.MEMORY)
        assert world.state["done"][-1] == "build" and world.procs.count("check") == 1
    world.blind = set()
    world.calls.clear(), world.procs.clear()
    world.run()                 # the check would pass now, but nobody has seen the repaired scene
    assert world.calls == ["repair", "review", "lastcheck", "finallook"] and world.procs == RENDER + ["mix"]
    assert "label HEART overlaps" in world.prompts[-4] and "unseen" not in world.state
    assert "without a new picture" in world.prompts[-4]         # or a run with nothing left to change would stop for ever


@pytest.mark.parametrize("review, checks", [(CLEAR, [BAD_CHECK]), (PROBLEMS, [(0, "CHECK OK", ""), BAD_CHECK])])
def test_a_scene_the_owner_edited_after_a_blind_repair_is_checked_first(world, review, checks):
    world.answers["review"], world.checks, world.blind = reply(review), list(checks), {"repair"}     # at render and at render-fix
    world.stops(E.MEMORY)
    (world.show / "scene/scene.js").write_text("// by hand")
    world.calls.clear(), world.procs.clear()
    world.answers["review"] = reply(CLEAR)
    world.run()
    assert "repair" not in world.calls and world.procs == RENDER + ["mix"] and "unseen" not in world.state
    assert world.mixed[0] == "video of // by hand"


def test_a_repair_that_saw_its_scene_is_not_sent_again_before_a_check(world):
    world.checks = [BAD_CHECK]
    world.extra["repair"] = lambda: (world.repo / "notes.md").write_text("changed")
    world.stops(E.CHANGED)
    world.calls.clear(), world.procs.clear()
    world.run("render")         # drops the kept answer
    assert world.calls == ["review", "lastcheck", "finallook"] and world.procs == RENDER + ["mix"]


def test_a_blind_repair_stays_unseen_when_the_next_one_is_cut_off(world):
    world.checks, world.blind = [BAD_CHECK], {"repair"}
    world.stops(E.MEMORY)
    world.answers["repair"] = subprocess.TimeoutExpired("claude", 1)
    world.stops(E.FAILED)       # it changed the scene again, but the owner did not
    del world.answers["repair"]
    world.blind = set()
    world.calls.clear(), world.procs.clear()
    world.run("render")
    assert world.calls[0] == "repair" and world.procs == RENDER + ["mix"]


def test_every_build_prompt_asks_for_a_new_picture(world):
    world.run()
    world.run("build")
    builds = [p for p in world.prompts if world.step_of(p) == "build"]
    assert len(builds) == 2 and all("without a new picture this step does not count" in p for p in builds)


@pytest.mark.parametrize("step, checks", [("build", []), ("repair", [BAD_CHECK])])
def test_accepting_changed_files_does_not_skip_the_look(world, step, checks):
    world.checks, world.blind = list(checks), {step}
    world.extra[step] = lambda: (world.repo / "notes.md").write_text("changed")
    world.stops(E.CHANGED)
    world.calls.clear(), world.extra.clear()
    world.stops(E.MEMORY, None, True)
    assert not world.calls and "video" not in world.procs       # judged by the kept answer, not paid for twice
    world.blind = set()
    world.run()
    assert world.calls[0] == step and world.state["done"] == E.ORDER


def test_failed_check_goes_back_to_the_same_session_once(world):
    world.checks = [BAD_CHECK]
    world.run()
    assert world.calls[2:4] == ["build", "repair"]
    assert "label HEART overlaps" in world.prompts[3]
    assert world.commands[3][-2:] == ["--resume", "s-1"]


def test_a_repair_whose_conversation_is_gone_starts_a_new_one(world):
    world.checks = [BAD_CHECK, BAD_CHECK]
    world.answers["repair"] = (1, "", "No conversation found with session ID: s-1")
    message = world.stops(E.FAILED)
    assert "No conversation found" in message and "Run the same command again" in message
    del world.answers["repair"]
    world.run()
    last = len(world.calls) - 1 - world.calls[::-1].index("repair")
    assert world.calls.count("repair") == 2 and "--resume" not in world.commands[last]
    assert "label HEART overlaps" in world.prompts[last] and "build-brief.md" in world.prompts[last]     # it gets the rules again


def test_the_whole_problem_list_reaches_the_builder(world):
    problems = "\n".join(f"{n}.0 s label L{n}x overlaps" for n in range(80))
    world.checks = [(1, f"GPU: x\n{problems}\nCHECK FAILED: 80 problem(s)\npage errors: 212\n",
                     "\n".join(["CON Computed radius is NaN"] * 212 + [f"CON other {n}" for n in range(212)]))]
    world.run()
    prompt = world.prompts[world.calls.index("repair")]
    assert "CHECK FAILED: 80" in prompt and all(f"L{n}x" in prompt for n in range(80)) and prompt.count("CON ") <= 20


def test_a_scene_that_does_not_load_goes_to_the_builder_but_chrome_not_starting_does_not(world):
    world.checks = [(1, "page errors: 1\n", "PAGE x is not defined\nFAILED: x is not defined\n")]
    world.run()
    assert "x is not defined" in world.prompts[world.calls.index("repair")]
    world.calls.clear()
    world.checks = [(1, "", "Error: Failed to launch the browser process!\n    at launch\nNode.js v22\n")]
    assert "Failed to launch" in world.stops(E.FAILED, "render")
    assert not world.calls


def test_check_failing_twice_stops(world):
    world.checks = [BAD_CHECK, BAD_CHECK]
    message = world.stops(E.FAILED)
    assert "after one repair" in message and "--from-step build" in message
    assert world.calls == ["script", "factcheck", "build", "repair"] and "video" not in world.procs


def test_video_of_60_seconds_or_one_that_cuts_the_voice_is_a_problem(world):
    for length in (60.0, 49.9, 50.0, 55.0):         # the last word ends at 50.0, so it must be 52.5
        world.length = length
        assert "s long" in world.stops(E.FAILED)
    world.length = 52.49        # real videos are up to .02 s off
    world.run()


def test_a_scene_without_a_shots_list_goes_back_and_one_shot_is_noted(world):
    world.shots, world.length = [], 50.0
    world.stops(E.FAILED)
    repair = world.prompts[world.calls.index("repair")]
    assert "`shots`" in repair and "50.0 s long" in repair          # both at once: there is only one repair
    world.shots, world.length = [{"id": "a", "start": 0}], 52.5
    world.run()
    assert "only one shot" in world.prompts[world.calls.index("review")]


def test_low_memory_waits_then_goes_on_or_stops(world):
    low = (3, "only 1.2 GB free, need 2", "")
    world.checks = [low, low]
    world.run()
    assert world.procs.count("wait") == 2
    assert world.minutes == {"check": 38, "video": 98, "frames": 10}    # 8 more where the renderer itself may wait for memory
    world.checks, world.procs = [low] * 20, []
    assert "Close some programs" in world.stops(E.MEMORY, "render")
    assert world.procs == ["check", "wait", "check", "wait", "check"]       # each check has waited 8 minutes already
    world.checks = [(1, "", "CRASH: the page crashed or was killed (often out of memory)")] * 20
    assert "Chrome crashed 3 times" in world.stops(E.FAILED, "render")


@pytest.mark.parametrize("enough_after", [None, 3])
def test_the_renderer_waits_for_memory_itself(tmp_path, enough_after):
    """The real render.mjs with a false clock and memory. It has no puppeteer here, so with enough memory it fails right there."""
    starter, show = tmp_path / "shows/_scene-starter", tmp_path / "shows/x"
    starter.mkdir(parents=True), (show / "scene").mkdir(parents=True)
    shutil.copy2(E.REPO / E.RENDERER, starter)
    (show / "scene/scene.js").write_text(""), (show / "words.json").write_text("[]")
    (tmp_path / "package.json").write_text("{}")
    (tmp_path / "stub.cjs").write_text(
        "const os = require('os'); let now = 0, waits = 0;\n"
        "Date.now = () => now; globalThis.setTimeout = (f, ms) => { now += ms; waits++; queueMicrotask(f); };\n"
        f"os.freemem = () => (waits >= {enough_after or 'Infinity'} ? 3 : 1.25) * 2 ** 30;\n"
        "process.on('exit', () => console.log('waited', now / 1000));\n")
    r = subprocess.run(["node", "-r", "./stub.cjs", str(starter / "render.mjs"), "x", "check"], cwd=tmp_path, capture_output=True,
                       encoding="utf-8", timeout=60)
    assert r.stderr.count("waiting up to 8 minutes for memory") == 1
    if enough_after:
        assert r.returncode == 1 and "puppeteer-core" in r.stderr and "waited 15" in r.stdout
    else:
        assert r.returncode == E.MEMORY and r.stderr.endswith("only 1.25 GB free, need 2\n") and "waited 480" in r.stdout


def test_serious_final_look_needs_a_person(world):
    world.answers["finallook"] = reply({"verdict": "PROBLEMS", "findings": [finding("serious")]})
    assert "NEEDS ATTENTION" in world.stops(E.ATTENTION)
    world.answers["finallook"] = reply(CLEAR)
    calls = len(world.calls)
    world.stops(E.ATTENTION)                    # the same command does not ask again and hope
    assert len(world.calls) == calls and "mix" not in world.procs
    world.run("mix")
    assert world.procs[-1] == "mix"


def test_one_more_round_polishes_what_the_final_look_found(world):
    world.answers["finallook"] = reply({"verdict": "PROBLEMS", "findings": [{**finding("serious"), "seen": "A black hole in the head."}]})
    world.stops(E.ATTENTION)
    world.answers["polish"] = (1, json.dumps(reply(is_error=True, result="You've hit your session limit")), "")
    world.stops(E.LIMIT, "lastcheck")
    world.stops(E.LIMIT, "lastcheck")           # asking twice does not lose it either
    del world.answers["polish"]
    world.answers["finallook"] = reply(CLEAR)
    world.calls.clear(), world.procs.clear()
    world.run()
    assert world.calls == ["polish", "finallook"] and world.procs == RENDER + ["mix"]
    assert "A black hole in the head." in world.prompts[-2]
    world.calls.clear()
    world.run("lastcheck")                      # settled by the clear look: not polished again
    assert world.calls == ["lastcheck", "finallook"]


@pytest.mark.parametrize("from_step", [None, "render"])
def test_a_scene_repaired_by_hand_after_the_final_look_is_not_polished_for_the_old_finding(world, from_step):
    world.answers["finallook"] = reply({"verdict": "PROBLEMS", "findings": [finding("serious")]})
    world.stops(E.ATTENTION)
    (world.show / "scene/scene.js").write_text("// repaired by hand")
    world.answers["finallook"] = reply(CLEAR)
    world.calls.clear(), world.procs.clear()
    world.run(from_step)
    assert world.calls == ["review", "lastcheck", "finallook"] and world.procs == RENDER + ["mix"]


def test_minor_final_findings_do_not_stop(world):
    world.answers["finallook"] = reply(PROBLEMS)
    world.run()


def test_a_redo_puts_the_old_finals_aside(world):
    out = world.show / "out"
    world.run()
    first = (out / f"{SLUG}-final.mp4").read_text()
    world.answers["build"] = (1, "", "crash")
    world.stops(E.FAILED, "build")
    assert not list(out.glob("*-final*.mp4"))
    assert (out / f"{SLUG}-old-1.mp4").read_text() == first and (out / f"{SLUG}-old-1-phone.mp4").exists()
    del world.answers["build"]
    world.run()
    world.run("mix")
    assert (out / f"{SLUG}-old-1.mp4").read_text() == first and (out / f"{SLUG}-old-2.mp4").exists()
    assert (out / f"{SLUG}-final.mp4").exists()


def test_an_old_final_that_is_playing_stops_the_redo_before_it_starts(world):
    world.run()
    calls = len(world.calls)
    with open(world.show / "out" / f"{SLUG}-final-phone.mp4"):
        assert "Close the program" in world.stops(E.FAILED, "build")
    assert len(world.calls) == calls
    world.run()                                 # the full-quality file was renamed already, so it is mixed again
    assert len(world.calls) == calls and (world.show / "out" / f"{SLUG}-final.mp4").exists()


def test_an_unexpected_error_is_kept_for_status(world, capsys):
    world.answers["build"] = OSError("the disk is gone")
    world.stops(E.FAILED)
    world.engine().status()
    assert "Stopped at build: Something unexpected went wrong at build: the disk is gone" in capsys.readouterr().out


def test_wrong_final_length_stops(world):
    e = world.engine()
    e.duration = lambda path, stream=None: 40.0 if stream == "a:0" else 52.5
    with pytest.raises(E.Stop, match="wrong length"):
        e.run()


def test_two_runs_of_one_show_are_refused_and_a_dead_lock_is_not(world):
    out = world.show / "out"
    out.mkdir(parents=True)
    (out / "engine.lock").write_text("999999")
    first = world.engine().lock()
    assert (out / "engine.lock").read_text() == str(E.os.getpid())
    assert str(E.os.getpid()) in world.stops(E.BUSY)
    first.close()
    world.run()


def test_other_peoples_shows_and_other_topics_are_refused(world):
    world.show.mkdir()
    (world.show / "script.txt").write_text("made by hand")
    world.stops(E.USAGE)
    assert not (world.show / "out").exists()
    (world.show / "script.txt").unlink()
    world.run()
    with pytest.raises(E.Stop, match="another topic"):
        world.engine("Dogs").run()


def test_child_environment_has_no_key_and_no_parent_session(monkeypatch):
    for name in ("ANTHROPIC_API_KEY", "anthropic_auth_token", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_USE_BEDROCK", "CLAUDECODE",
                 "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_OAUTH_TOKEN"):
        monkeypatch.setenv(name, "x")
    env = E.child_env()
    assert not [k for k in env if re.match("ANTHROPIC_|CLAUDE_CODE_USE_|CLAUDECODE|CLAUDE_CODE_(SESSION|ENTRY)", k, re.I)]
    assert "CLAUDE_CODE_OAUTH_TOKEN" in env and int(env["BASH_DEFAULT_TIMEOUT_MS"]) > (E.RENDERER_WAIT + 6) * 60_000


def test_every_claude_command_is_limited():
    for step in E.SETTINGS:
        cmd = E.command(step, SLUG, {"type": "object"}, "s-1")
        line = " ".join(cmd)
        assert "bypass" not in line.lower() and "--bare" not in cmd and "dangerously" not in line
        assert "--safe-mode" in cmd and cmd[cmd.index("--permission-mode") + 1] == "dontAsk"
        assert cmd[cmd.index("--model") + 1] == ("sonnet" if step in ("review", "lastcheck", "finallook") else "opus")
        tools = set(cmd[cmd.index("--tools") + 1].split(","))
        assert tools <= {"Bash", "Read", "Edit", "Write", "Glob", "Grep", "WebSearch", "WebFetch"}
        assert ("WebSearch" in tools) == (step in ("script", "factcheck", "build"))
        allowed = cmd[cmd.index("--allowedTools") + 1:cmd.index("--disallowedTools")]
        for rule in allowed:
            assert rule in ("Read(./**)", "WebSearch", "WebFetch") or rule.startswith(f"Edit(shows/{SLUG}/") \
                or rule.startswith(f"Bash(node shows/_scene-starter/render.mjs {SLUG} ")
        if step in ("review", "lastcheck", "finallook"):
            assert tools == {"Read", "Glob", "Grep"} and allowed == ["Read(./**)"]
        denied = cmd[cmd.index("--disallowedTools") + 1:cmd.index("--max-budget-usd")]
        assert {"Read(**/client_secret*)", "Read(**/*token*)", "Read(**/.env*)", "Read(**/*.key)"} <= set(denied)


def test_slugs():
    assert E.make_slug("Why do cats land on their feet?") == "why-do-cats-land-on-their-feet-custom"
    long = E.make_slug("What would happen if the whole Moon suddenly stopped moving")
    assert long.endswith("-custom") and len(long) <= 40 and "--" not in long
    for bad in ("../x-custom", "cats", "Cats-custom", "a b-custom"):
        with pytest.raises(SystemExit):
            E.main(["Cats", "--slug", bad])


def test_dry_run_and_status_write_nothing(world, capsys):
    world.engine().dry_run()
    text = capsys.readouterr().out
    assert not world.show.exists() and not world.calls and not world.procs
    assert all(f", {step}:" in text for step in E.ORDER) and "{{" not in text and text.count("--json-schema") == 4
    with pytest.raises(E.Stop):
        world.engine().status()
    world.run()
    capsys.readouterr()
    world.engine().status()
    assert "the video is finished" in capsys.readouterr().out


def test_run_proc_passes_utf8_and_ends_the_whole_tree_on_timeout(tmp_path):
    echo = "import sys; sys.stdout.write(sys.stdin.read())"
    assert E.run_proc([sys.executable, "-c", echo], "−5 °C é", 30) == (0, "−5 °C é", "")
    mark = tmp_path / "alive"
    child = f"import time; time.sleep(4); open(r'{mark}', 'w')"
    parent = f"import subprocess, sys; subprocess.run([sys.executable, '-c', {child!r}])"
    with pytest.raises(subprocess.TimeoutExpired):
        E.run_proc([sys.executable, "-c", parent], timeout=1.5)
    time.sleep(4)
    assert not mark.exists()        # the grandchild was ended too


def test_when_only_the_engine_process_is_killed_its_children_end_too(tmp_path):
    """Starts the real `python -m pipeline.engine`, with the reading of its options replaced by starting a child and grandchild.
    Once killed and once ending by itself, side by side, so the waiting is done once."""
    started = []
    for killed in (True, False):
        mark = tmp_path / f"alive {killed}"
        grandchild = f"import time; time.sleep(4); open(r'{mark}', 'w')"
        child = f"import subprocess, sys; subprocess.run([sys.executable, '-c', {grandchild!r}])"
        end = "time.sleep(60)" if killed else "sys.exit(5)"
        engine = ("import argparse, os, runpy, subprocess, sys, time\n"
                  "def start(*a):\n"
                  f"    subprocess.Popen([sys.executable, '-c', {child!r}], stdout=subprocess.DEVNULL)\n"
                  f"    time.sleep(1.5); print(os.getpid(), flush=True); {end}\n"
                  "argparse.ArgumentParser.parse_args = start\n"
                  "runpy.run_module('pipeline.engine', run_name='__main__')\n")
        started.append((killed, subprocess.Popen([sys.executable, "-c", engine], cwd=E.REPO, stdout=subprocess.PIPE, text=True)))
    for killed, p in started:
        pid = p.stdout.readline().strip()       # not p.pid: python.exe in a venv only starts the real one
        if killed:
            subprocess.run(["taskkill", "/F", "/PID", pid], check=True, capture_output=True)
        code = p.wait(20)
        assert killed or code == 5
    time.sleep(4)
    assert not list(tmp_path.glob("alive*"))


def test_an_engine_started_by_the_launcher_ties_its_children_into_the_launcher_too(tmp_path):
    """Nested Windows jobs: the launcher's job and each engine's own. Killing only the launcher ends the engine's children."""
    mark = tmp_path / "alive"
    tie = "from pipeline.engine import end_children_with_me; end_children_with_me()"
    grandchild = f"import time; time.sleep(4); open(r'{mark}', 'w')"
    engine = f"import subprocess, sys; {tie}; subprocess.run([sys.executable, '-c', {grandchild!r}])"
    launcher = (f"import os, subprocess, sys, time; {tie}\n"
                f"subprocess.Popen([sys.executable, '-c', {engine!r}])\n"
                "time.sleep(1.5); print(os.getpid(), flush=True); time.sleep(60)\n")
    p = subprocess.Popen([sys.executable, "-c", launcher], cwd=E.REPO, stdout=subprocess.PIPE, text=True)
    subprocess.run(["taskkill", "/F", "/PID", p.stdout.readline().strip()], check=True, capture_output=True)
    p.wait(20)
    time.sleep(4)
    assert not mark.exists()


SIBLING = "why-sky-custom"


def sibling_file(world, show, name="scene/scene.js"):
    path = world.repo / "shows" / show / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(f"changed {world.count}")


def test_a_sibling_may_change_its_own_folder_but_no_other_show(world):
    world.siblings = [SIBLING]
    world.extra["build"] = lambda: sibling_file(world, SIBLING)
    world.run()
    assert world.state["siblings"] == [SIBLING]
    world.extra["review"] = lambda: (sibling_file(world, SIBLING), sibling_file(world, "other-custom"))
    message = world.stops(E.CHANGED, "review")
    assert "shows/other-custom/scene/scene.js" in message and SIBLING not in message


@pytest.mark.parametrize("name", ["shows/_parts/eye.js", "shows/_scene-starter/stage.js", "notes.md"])
def test_the_shared_parts_stay_guarded_with_siblings(world, name):
    world.siblings = [SIBLING]
    world.extra["build"] = lambda: (world.repo / name).write_text("changed")
    message = world.stops(E.CHANGED)
    assert name in message and "Change no file here until the other videos" in message


def test_the_table_row_waits_for_the_siblings(world, capsys):
    row = 'add this video to the table in tools/custom/script-rules.md: opening type "'
    world.run()
    out = capsys.readouterr().out
    assert " A" + row[1:] in out and "Wait until" not in out     # " " is the end of the time stamp
    for siblings in ([SIBLING], []):        # the second run is started alone: it still remembers them
        world.siblings = siblings
        world.run()
        assert "Wait until the other videos made with this one have ended. Then " + row in capsys.readouterr().out


@pytest.mark.parametrize("show", [SIBLING, "other-custom"])
def test_after_a_cut_off_run_only_a_sibling_change_is_ignored(world, show):
    world.siblings = [SIBLING]

    def cut_off():
        sibling_file(world, show)
        raise KeyboardInterrupt
    world.extra["build"] = cut_off
    with pytest.raises(KeyboardInterrupt):
        world.run()
    del world.extra["build"]
    world.siblings = []         # started alone this time: the cut-off run is judged with the siblings it had
    if show == SIBLING:
        world.run()
        assert world.state["siblings"] == [SIBLING]     # and it still knows whose ending types are taken
    else:
        assert f"shows/{show}/scene/scene.js" in world.stops(E.CHANGED)


@pytest.mark.parametrize("before", [[], ["old-custom"]])
@pytest.mark.parametrize("show", [SIBLING, "other-custom"])
def test_after_a_cut_off_run_the_siblings_of_the_new_run_are_ignored_too(world, monkeypatch, before, show):
    changing = [show, *before]
    for name in changing:       # there already, so the first list holds them
        sibling_file(world, name)
    world.siblings = before

    def cut_off():
        for name in changing:
            sibling_file(world, name)
        raise KeyboardInterrupt
    world.extra["build"] = cut_off
    with pytest.raises(KeyboardInterrupt):
        world.run()
    del world.extra["build"]
    world.siblings = [SIBLING]
    if show == SIBLING:
        read, real = [], E.sha
        monkeypatch.setattr(E, "sha", lambda path: read.append(path.as_posix()) or real(path))
        world.run()
        assert world.state["siblings"] == [SIBLING]
        assert not [p for p in read if f"shows/{SIBLING}/" in p]        # an open file would stop the sibling from replacing it
    else:
        message = world.stops(E.CHANGED)
        assert "shows/other-custom/scene/scene.js" in message and "old-custom" not in message


def test_a_script_redo_that_was_cut_off_does_not_count_as_picked(world):
    world.run()
    assert together.picked(world.repo, SLUG)

    def cut_off():
        raise KeyboardInterrupt
    world.extra["script"] = cut_off
    with pytest.raises(KeyboardInterrupt):
        world.run("script")
    assert world.state["ending_type"] == "summing up"       # kept: the owner may still go on with the old script
    assert not together.picked(world.repo, SLUG)
    del world.extra["script"]
    world.run()
    assert together.picked(world.repo, SLUG)


def test_a_sibling_file_that_is_being_replaced_is_read_again(world, monkeypatch):
    world.siblings = [SIBLING]
    sibling_file(world, SIBLING, "out/engine.json")
    path = world.repo / "shows" / SIBLING / "out/engine.json"
    path.write_text(json.dumps({"ending_type": "summing up"}))
    engine, refusals, real = world.engine(), [1, 1], Path.read_text
    engine.state = {"siblings": [SIBLING]}

    def read_text(self, *args, **more):
        if self == path and refusals:
            refusals.pop()
            raise PermissionError(13, "Permission denied")
        return real(self, *args, **more)
    monkeypatch.setattr(Path, "read_text", read_text)
    assert engine.endings() == ["question"] and not refusals


def test_a_sibling_ending_type_is_not_offered(world):
    world.siblings = [SIBLING, "other-custom"]
    sibling_file(world, SIBLING, "out/engine.json")
    (world.repo / "shows" / SIBLING / "out/engine.json").write_text(json.dumps({"ending_type": "summing up"}))
    world.answers["script"] = reply({"mood": "quirky", "ending_type": "question"})      # other-custom has no engine.json yet
    world.run()
    assert "must be one of: question." in world.prompts[0] and "last three videos or by videos being made" in world.prompts[0]
    schema = json.loads(world.commands[0][world.commands[0].index("--json-schema") + 1])
    assert schema["properties"]["ending_type"]["enum"] == ["question"] and world.state["ending_type"] == "question"
    (world.repo / "shows/other-custom/out").mkdir(parents=True)
    (world.repo / "shows/other-custom/out/engine.json").write_text(json.dumps({"ending_type": "question"}))
    assert "No ending type is left" in world.stops(E.FAILED, "script")


def sibling_picks(world, ending):
    sibling_file(world, SIBLING, "out/engine.json")
    (world.repo / "shows" / SIBLING / "out/engine.json").write_text(json.dumps({"ending_type": ending}))


def test_a_redo_alone_is_not_offered_the_ending_of_a_sibling(world):
    world.siblings = [SIBLING]
    world.run()
    sibling_picks(world, "question")
    world.siblings = []         # its own command, as the launcher advises
    world.commands.clear()
    world.run("script")
    schema = json.loads(world.commands[0][world.commands[0].index("--json-schema") + 1])
    assert schema["properties"]["ending_type"]["enum"] == ["summing up"] and world.state["siblings"] == [SIBLING]


@pytest.mark.parametrize("first", [[SIBLING], []])      # []: it was stopped before it was ever started with a sibling
def test_a_kept_script_answer_with_the_ending_of_a_sibling_is_not_used(world, first):
    world.siblings = first
    world.extra["script"] = lambda: (world.repo / "notes.md").write_text("changed")
    world.stops(E.CHANGED)
    del world.extra["script"]
    world.siblings = [SIBLING]
    world.stops(E.CHANGED)      # the launcher once more: still stopped, and the sibling goes on
    sibling_picks(world, "summing up")
    world.siblings = []
    message = world.stops(E.FAILED, None, True)
    assert "\"summing up\"" in message and "Run the same command again" in message
    assert world.calls == ["script"] and world.state["done"] == []
    world.answers["script"] = reply({**GOOD_SCRIPT, "ending_type": "question"})
    world.run(None, True)       # the advice works: a new answer, not the kept one again
    assert world.calls[:2] == ["script", "script"] and world.state["ending_type"] == "question"


def test_an_ending_a_sibling_picks_while_the_script_is_written_is_not_used(world):
    world.siblings = [SIBLING]
    world.extra["script"] = lambda: sibling_picks(world, "summing up")
    assert "\"summing up\"" in world.stops(E.FAILED) and world.state["done"] == []


def test_a_wrong_sibling_is_refused(capsys):
    with pytest.raises(SystemExit):
        E.main(["Why cats", "--siblings", "why-cats-custom"])
    with pytest.raises(SystemExit):
        E.main(["Why cats", "--siblings", "shows/_parts"])
    assert "own sibling" in capsys.readouterr().err


def test_no_turn_at_chrome_waits_then_says_so_and_never_blames_memory(world):
    busy = (E.NO_TURN, "", "no turn at Chrome after 8 minutes: another render still has it")
    world.checks = [busy]
    world.run()
    assert world.procs.count("wait") == 1
    world.checks, world.procs = [busy] * 20, []
    message = world.stops(E.FAILED, "render")
    assert "kept the turn at Chrome" in message and "memory" not in message
    assert world.procs == ["check", "wait", "check", "wait", "check"]


def test_each_reason_to_wait_has_its_own_count(world):
    busy, low = (E.NO_TURN, "", "no turn at Chrome after 8 minutes"), (E.MEMORY, "", "only 1.2 GB free, need 2")
    crash = (1, "", "CRASH: the page crashed or was killed (often out of memory)")
    world.run()
    for checks in ([busy, busy, crash], [low, low, busy], [busy, busy, low]):
        world.checks, world.procs = checks[:], []
        world.run("render")
        assert world.procs[:7] == ["check", "wait"] * 3 + ["check"]
    for last, code, text in ((busy, E.FAILED, "kept the turn at Chrome"), (low, E.MEMORY, "too little free memory for"),
                             (crash, E.FAILED, "Chrome crashed 3 times")):
        world.checks, world.procs = [busy, busy, low, low, crash, crash, last], []
        assert text in world.stops(code, "render")
        assert world.procs == ["check", "wait"] * 6 + ["check"]       # never more than 7 tries


def test_a_save_waits_while_another_run_reads_the_file(tmp_path):
    path = tmp_path / "engine.json"
    E.write_json(path, {"a": 1})
    reader = open(path, encoding="utf-8")
    threading.Timer(.5, reader.close).start()
    E.write_json(path, {"a": 2})        # Windows refuses to replace a file that is open; without the retry this fails
    assert json.loads(path.read_text(encoding="utf-8")) == {"a": 2}


def test_the_renderer_waits_for_its_turn_at_chrome(tmp_path):
    """The real render.mjs with a false clock, while this test holds the turn."""
    starter, show = tmp_path / "shows/_scene-starter", tmp_path / "shows/x"
    starter.mkdir(parents=True), (show / "scene").mkdir(parents=True)
    shutil.copy2(E.REPO / E.RENDERER, starter)
    (show / "scene/scene.js").write_text(""), (show / "words.json").write_text("[]")
    (tmp_path / "package.json").write_text("{}")
    (tmp_path / "stub.cjs").write_text(
        "let now = 0; Date.now = () => now; globalThis.setTimeout = (f, ms) => { now += ms; queueMicrotask(f); };\n"
        "process.on('exit', () => console.log('waited', now / 1000));\n")
    with socket.socket() as held:
        held.bind(("127.0.0.1", 47391))
        held.listen()
        r = subprocess.run(["node", "-r", "./stub.cjs", str(starter / "render.mjs"), "x", "stills", "1"], cwd=tmp_path,
                           capture_output=True, encoding="utf-8", timeout=60)
    assert r.returncode == E.NO_TURN and "has the turn at Chrome: waiting up to 7 minutes" in r.stderr and "waited 420" in r.stdout
    assert "GB free" not in r.stderr and "Warning" not in r.stderr, r.stderr
    r = subprocess.run(["node", "-r", "./stub.cjs", str(starter / "render.mjs"), "x", "stills", "1"], cwd=tmp_path,
                       capture_output=True, encoding="utf-8", timeout=60)
    assert r.returncode == 1 and "puppeteer-core" in r.stderr and "waited 0" in r.stdout     # free again: no wait
