"""The picture critic: frame grabbing, prompt, judge/repair/re-judge flow, files-mode waiting. No network, no ffmpeg."""
import json
import math
import os
import re
from pathlib import Path
from types import SimpleNamespace

import pytest

from pipeline import critic, llm, run, writer

WORDS = [{"text": t, "start": 0.2 * i, "end": 0.2 * i + 0.15} for i, t in
         enumerate(["Why", "ice?", "It", "floats.", "Wow", "really!"])]       # three sentences
TIMELINE = {"duration": 1.4, "shots": [{"id": "a", "start": 0, "end": 0.7}, {"id": "b", "start": 0.7, "end": 1.2},
                                       {"id": "late", "start": 1.3, "end": 1.4}]}


def fake_grab(video, t, dest):
    dest.write_bytes(b"jpg")


REAL_GRAB, REAL_GRAB_TRANSITION = critic._grab, critic._grab_transition


@pytest.fixture(autouse=True)
def patched(monkeypatch):
    monkeypatch.setattr(critic, "_grab", fake_grab)
    monkeypatch.setattr(critic, "_grab_transition", fake_grab)
    monkeypatch.setattr(critic.writer, "story_problems", lambda *a, **k: [])


def make_show(tmp_path):
    d = tmp_path / "shows" / "zz-c"
    (d / "out").mkdir(parents=True)
    (d / "words.json").write_text(json.dumps(WORDS))
    (d / "out" / "timeline.json").write_text(json.dumps(TIMELINE))
    (d / "show.json").write_text(json.dumps({"format": 1, "title": "T", "shots": ["old"]}))
    (d / "out" / "zz-c-final.mp4").write_text("v")
    return d


def reply(*fails):
    """A critic reply: sentences 1..3, those in fails fail; transition 2 fails when any sentence fails."""
    sents = [{"n": n, "verdict": "fail" if n in fails else "pass", "problems": ["the iceberg is a sphere"] if n in fails else []}
             for n in (1, 2, 3)]
    return json.dumps({"sentences": sents, "transitions": [{"n": 1, "verdict": "pass", "problems": []},
                                                  {"n": 2, "verdict": "fail" if fails else "pass",
                                                             "problems": ["old label left over"] if fails else []}]})


class Fake:
    """complete(): answers from a queue by purpose and records every call."""

    def __init__(self, **answers):
        self.answers, self.calls = answers, []

    def __call__(self, system, user, *, purpose, max_tokens, images=()):
        self.calls.append(SimpleNamespace(system=system, user=user, purpose=purpose, images=list(images)))
        return llm.LlmReply(text=self.answers[purpose], input_tokens=1000, output_tokens=500,
                            model="claude-sonnet-5-5", purpose=purpose)


NEW_SHOW = json.dumps({"title": "T", "shots": ["new"]})
OK = lambda folder: {"ok": True, "errors": [], "warnings": []}


def test_sentences_split_on_end_marks_and_get_a_middle():
    s = critic.split_sentences(WORDS)
    assert [x["text"] for x in s] == ["Why ice?", "It floats.", "Wow really!"]
    assert s[0]["mid"] == round((0.0 + 0.35) / 2, 3) and s[1]["start"] == 0.4


def test_frames_one_per_sentence_and_one_per_shot_start(tmp_path):
    f = critic.grab_frames("v.mp4", WORDS, TIMELINE, tmp_path / "c")
    assert [x["image"] for x in f["sentences"]] == ["s01.jpg", "s02.jpg", "s03.jpg"]
    assert [(x["shot"], x["image"]) for x in f["sentences"]] == [("a", "s01.jpg"), ("a", "s02.jpg"), ("b", "s03.jpg")]
    # shot 3 starts at 1.3 s, +0.15 s is past the 1.4 s end of the video: no frame
    assert [(t["shot"], t["t"]) for t in f["transitions"]] == [("a", 0.15), ("b", 0.85)]
    assert sorted(p.name for p in (tmp_path / "c").glob("*.jpg")) == ["s01.jpg", "s02.jpg", "s03.jpg", "t01.jpg", "t02.jpg"]


def test_sentence_frames_are_540_wide_and_shot_start_frames_280(tmp_path, monkeypatch):
    monkeypatch.setattr(critic, "_grab", REAL_GRAB)
    monkeypatch.setattr(critic, "_grab_transition", REAL_GRAB_TRANSITION)
    monkeypatch.setattr(critic.audio_util, "ffmpeg_bin", lambda: "ffmpeg")
    seen = {}

    def run(cmd, **kw):
        Path(cmd[-1]).write_bytes(b"jpg")
        seen[Path(cmd[-1]).name] = cmd[cmd.index("-vf") + 1]
        return SimpleNamespace(returncode=0, stderr="")

    monkeypatch.setattr(critic.subprocess, "run", run)
    critic.grab_frames("v.mp4", WORDS, TIMELINE, tmp_path / "c")
    assert seen == {"s01.jpg": "scale=540:-2", "s02.jpg": "scale=540:-2", "s03.jpg": "scale=540:-2",
                    "t01.jpg": "scale=280:-2", "t02.jpg": "scale=280:-2"}


def test_prompt_has_the_six_rules_and_the_owner_notes():
    system = critic.system_prompt()
    for rule in ("1. MATCH", "2. REAL THING", "3. CHANGE", "4. PHYSICAL", "5. SIZE", "6. CLEAN", "TRANSITION"):
        assert rule in system
    assert "{{" not in system
    for note in writer.read_prompt("critic_rubric_notes.md").strip().splitlines():
        assert note in system
    assert "thermometer" in system and "orbiting camera" in system and "water box or cube" in system


def test_reply_parsing_is_strict_about_shape_and_coverage():
    f = {"sentences": [{"n": 1}, {"n": 2}], "transitions": [{"n": 1}]}
    full = {"sentences": [{"n": 1, "verdict": "pass"}, {"n": 2, "verdict": "FAIL", "problems": []}],
            "transitions": [{"n": 1, "verdict": "pass"}]}
    r = critic.parse_reply("```json\n" + json.dumps(full) + "\n```", f)
    assert [x["verdict"] for x in r["sentences"]] == ["pass", "fail"] and r["sentences"][1]["problems"] == ["(no reason given)"]
    assert r["transitions"] == [{"n": 1, "verdict": "pass", "problems": []}]
    with pytest.raises(writer.BadReply, match="missing sentences 1; transitions 1"):
        critic.parse_reply('{"sentences": [{"n": 2, "verdict": "pass"}]}', f)
    with pytest.raises(writer.BadReply, match="missing sentences 1, 2$"):
        critic.parse_reply(json.dumps(dict(full, sentences=[])), f)
    with pytest.raises(writer.BadReply):
        critic.parse_reply('{"x": 1}', f)


def test_pass_means_one_call_and_no_repair(tmp_path):
    d, fake, rebuilt = make_show(tmp_path), Fake(critic=reply()), []
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1))
    assert [c.purpose for c in fake.calls] == ["critic"] and rebuilt == []
    assert len(fake.calls[0].images) == 5 and fake.calls[0].images[0].name == "s01.jpg"
    assert "IMAGE 1 = sentence 1" in fake.calls[0].user and "IMAGE 4 = transition 1" in fake.calls[0].user
    saved = json.loads((d / "out" / "critic" / "critic.json").read_text())
    assert saved["done"] and not saved["repaired"] and state["before"]["sentences"][0]["verdict"] == "pass"
    assert json.loads((d / "show.json").read_text())["shots"] == ["old"]


def test_fail_means_one_repair_a_rebuild_and_a_second_look(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    fake = Fake(critic=reply(2), **{"critic-repair": NEW_SHOW, "critic-after": reply()})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1))
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair", "critic-after"] and rebuilt == [1]
    repair = fake.calls[1]
    assert "S2 \"It floats.\": the iceberg is a sphere" in repair.user and "old label left over" in repair.user
    notes = writer.read_prompt("critic_rubric_notes.md").strip()   # the owner's notes ride in the system prompt, once
    assert repair.system.count(notes) == 1 and notes not in repair.user and "PROPS" in repair.system
    assert json.loads((d / "show.json").read_text())["shots"] == ["new"]
    assert json.loads((d / "out" / "critic" / "show.before.json").read_text())["shots"] == ["old"]
    assert state["repaired"] and not critic.failed(state["after"])
    lines = "\n".join(critic.review_lines(state))
    assert "before repair: 1 of 3 sentences failed: S2: the iceberg is a sphere" in lines
    assert "after repair 1: 0 of 3 sentences failed: none" in lines and "repair 2" not in lines


def test_repair_gets_full_lines_for_the_storyboard_props_only(tmp_path):
    d = make_show(tmp_path)
    (d / "storyboard.json").write_text(json.dumps({"sentences": [{"objects": [{"prop": "iceberg"}]}],
                                                   "review": {"verdict": "pass"}}), encoding="utf-8")
    fake = Fake(critic=reply(2), **{"critic-repair": NEW_SHOW, "critic-after": reply()})
    critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: None)
    system = fake.calls[1].system
    assert "\n- iceberg (" in system and "\n- car (" not in system and "OTHER PROPS" in system


@pytest.mark.parametrize("text", ["{not json", "[1]", '{"review": {"verdict": "pass"}}'])
def test_repair_with_an_unusable_storyboard_gets_every_prop(tmp_path, text):
    d = make_show(tmp_path)
    (d / "storyboard.json").write_text(text, encoding="utf-8")
    fake = Fake(critic=reply(2), **{"critic-repair": NEW_SHOW, "critic-after": reply()})
    critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: None)
    system = fake.calls[1].system
    assert "\n- car (" in system and "OTHER PROPS" not in system


def test_a_repair_the_checker_rejects_is_undone_and_nothing_is_rebuilt(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, lambda f: {"ok": False, "errors": [{}]},
                               lambda: rebuilt.append(1), repairs=1)
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair"] and rebuilt == []
    assert json.loads((d / "show.json").read_text())["shots"] == ["old"] and "kept the earlier show" in state["repair_note"]
    assert "not applied" in "\n".join(critic.review_lines(state))


def test_repairs_zero_judges_only(tmp_path):
    d = make_show(tmp_path)
    fake = Fake(critic=reply(1))
    critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: 1 / 0, repairs=0)
    assert [c.purpose for c in fake.calls] == ["critic"]


# ---- files mode: the critic waits for its reply files like the other steps

def test_files_mode_waits_then_resumes_through_repair_and_rebuild(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    final = d / "out" / "zz-c-final.mp4"

    def go():                       # every run of the command makes a new FilesLlm, like a new process
        return critic.critic_step(d, final, llm.FilesLlm(d).complete, OK, lambda: rebuilt.append(1))

    def answer(name, text):
        (d / "llm" / f"{name}.reply.md").write_text(text, encoding="utf-8")

    with pytest.raises(llm.WaitingForReply):
        go()
    prompt = (d / "llm" / "01-critic.prompt.md").read_text(encoding="utf-8")
    assert "=== IMAGES" in prompt and "s01.jpg" in prompt and "t02.jpg" in prompt and "1. MATCH" in prompt
    answer("01-critic", reply(3))
    with pytest.raises(llm.WaitingForReply):
        go()
    assert (d / "llm" / "02-critic-repair.prompt.md").exists()
    answer("02-critic-repair", NEW_SHOW)
    with pytest.raises(llm.WaitingForReply):
        go()
    assert rebuilt == [1] and (d / "llm" / "03-critic-after.prompt.md").exists()
    answer("03-critic-after", reply())
    state = go()
    assert state["done"] and state["repaired"]       # rebuild() ran on each resume; the real steps skip when fresh


# ---- the run.py step

def settings(**kw):
    return dict({"llm_mode": "files", "critic": True, "critic_repairs": 1}, **kw)


def test_the_critic_step_sits_between_qa_and_review():
    assert run.STEPS[run.STEPS.index("qa") + 1: run.STEPS.index("review")] == ["critic"]


def test_critic_false_skips_the_step(tmp_path):
    s = run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(critic=False), root=tmp_path)
    assert s.step_critic() == "skipped (critic: false)"
    assert s.step_review() == "done" and "Picture critic" not in s.review.read_text(encoding="utf-8")


def test_run_step_waits_with_exit_4_then_fails_closed_and_writes_the_review_block(tmp_path, monkeypatch):
    d = make_show(tmp_path)
    monkeypatch.setattr(run.Show, "step_qa", lambda self: "done")
    monkeypatch.setattr(writer, "validate_show", OK)
    s = run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path)
    with pytest.raises(run.WaitingForReply):
        s.step_critic()
    (d / "llm" / "01-critic.reply.md").write_text(reply(1), encoding="utf-8")
    s2 = run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(critic_repairs=0), root=tmp_path)
    for _ in range(2):              # done, then the skip path of a rerun: a failing video never passes
        with pytest.raises(run.PictureFailed) as e:
            s2.step_critic()
        assert str(e.value) == ('the picture critic still fails the finished video: sentence 1 ("Why ice?"): '
                                'the iceberg is a sphere; shot change 2: old label left over')
    text = s2.review.read_text(encoding="utf-8")
    assert "Picture critic, before repair: 1 of 3 sentences failed: S1: the iceberg is a sphere" in text


def test_run_step_passes_when_the_critic_passes_and_skips_on_rerun(tmp_path, monkeypatch):
    d = make_show(tmp_path)
    (d / "llm").mkdir()
    (d / "llm" / "01-critic.reply.md").write_text(reply(), encoding="utf-8")
    s = run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path)
    assert s.step_critic() == "done" and s.step_critic() == "skipped"


def test_from_step_critic_rerun_resumes_instead_of_starting_over(tmp_path, monkeypatch):
    d = make_show(tmp_path)
    for name in ("step_timeline", "step_render", "step_mix", "step_qa"):
        monkeypatch.setattr(run.Show, name, lambda self: "done")
    monkeypatch.setattr(writer, "validate_show", OK)

    def go():                       # the same command each time, with --from-step critic
        s = run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path)
        s.forced = True
        return s.step_critic()

    def answer(name, text):
        (d / "llm" / f"{name}.reply.md").write_text(text, encoding="utf-8")

    for name, text in (("01-critic", reply(1)), ("02-critic-repair", NEW_SHOW)):
        with pytest.raises(run.WaitingForReply):
            go()
        answer(name, text)
    with pytest.raises(run.WaitingForReply):
        go()
    answer("03-critic-after", reply())
    assert go() == "done"
    cdir = d / "out" / "critic"
    assert json.loads((cdir / "show.before.json").read_text())["shots"] == ["old"]   # not the repaired show
    assert json.loads((d / "show.json").read_text())["shots"] == ["new"]
    assert json.loads((cdir / "critic.json").read_text())["calls"] == 3


def test_a_rejected_repair_keeps_the_show_mtime(tmp_path):
    d = make_show(tmp_path)
    before = (d / "show.json").stat().st_mtime_ns
    critic.critic_step(d, d / "out" / "zz-c-final.mp4", Fake(critic=reply(1), **{"critic-repair": NEW_SHOW}),
                       lambda f: {"ok": False, "errors": [{}]}, lambda: 1 / 0, repairs=1)
    assert (d / "show.json").stat().st_mtime_ns == before


def test_a_worse_repair_is_rolled_back_and_rebuilt_again(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-after": reply(1, 2)})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1), repairs=1)
    assert rebuilt == [1, 1] and json.loads((d / "show.json").read_text())["shots"] == ["old"]
    assert state["rolled_back"] == "more failing sentences and transitions than the original" and state["done"]
    assert "rolled back" in "\n".join(critic.review_lines(state))


def test_the_after_line_also_lists_failing_transitions():
    after = json.loads(reply(1))
    after["sentences"][0]["verdict"] = "pass"          # no failing sentence, one failing transition
    state = {"before": json.loads(reply(1)), "repaired": True, "after": after}
    lines = critic.review_lines(state)
    assert "after repair 1: 0 of 3 sentences failed: none" in "\n".join(lines)
    assert "  - Transition problems: shot 2: old label left over" in lines[-1]


def test_the_lost_round_is_labelled_only_when_more_than_one_round_was_allowed(tmp_path):
    for repairs, expect in ((1, "more failing sentences and transitions than the original"),
                            (2, "repair 1: more failing sentences and transitions than the original")):
        d = make_show(tmp_path / str(repairs))
        fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-after": reply(1, 2), "critic-repair2": NEW_SHOW2,
                                        "critic-after2": reply(1, 2, 3)})
        state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: None, repairs=repairs)
        assert expect in state["rolled_back"]
        assert ("repair 1:" in state["rolled_back"]) == (repairs == 2)


def test_a_failing_qa_after_the_repair_rolls_it_back(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-qafix": "not json"})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1),
                               qa_ok=lambda: len(rebuilt) == 0, repairs=1)
    assert rebuilt == [1, 1] and state["rolled_back"] == "the picture check failed"
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair", "critic-qafix"]    # no judge call on a qa-failed video
    assert json.loads((d / "show.json").read_text())["shots"] == ["old"]


def test_qa_fail_before_the_critic_skips_it_with_no_call(tmp_path):
    d = make_show(tmp_path)
    fake = Fake()
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: 1 / 0, qa_ok=lambda: False)
    assert fake.calls == [] and state["done"] and "skipped" in "\n".join(critic.review_lines(state))


def test_a_failed_transition_alone_triggers_a_repair(tmp_path):
    d = make_show(tmp_path)
    only_transition = json.dumps({"sentences": [{"n": n, "verdict": "pass", "problems": []} for n in (1, 2, 3)],
                                  "transitions": [{"n": 1, "verdict": "fail", "problems": ["jump"]},
                                                  {"n": 2, "verdict": "pass", "problems": []}]})
    fake = Fake(critic=only_transition, **{"critic-repair": NEW_SHOW, "critic-after": reply()})
    critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: None)
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair", "critic-after"]


def test_a_failed_rebuild_after_repair_rolls_back_and_a_failed_rollback_rebuild_raises(tmp_path):
    d, n = make_show(tmp_path), []

    def flaky(fail_calls):
        def rb():
            n.append(1)
            if len(n) in fail_calls:
                raise run.StepFailed("render broke")
        return rb
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, flaky({1}))
    assert len(n) == 2 and "render broke" in state["rolled_back"] and state["done"]
    assert json.loads((d / "show.json").read_text())["shots"] == ["old"]
    d2, n[:] = make_show(tmp_path / "b"), []
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW})
    with pytest.raises(run.StepFailed):
        critic.critic_step(d2, d2 / "out" / "zz-c-final.mp4", fake, OK, flaky({1, 2}))
    saved = json.loads((d2 / "out" / "critic" / "critic.json").read_text())
    assert "rolled_back" not in saved and "render broke" in saved["rollback_reason"]


def test_more_failed_transitions_count_as_worse(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    after = json.dumps({"sentences": [{"n": n, "verdict": "fail" if n == 1 else "pass", "problems": ["x"] if n == 1 else []}
                                      for n in (1, 2, 3)],
                        "transitions": [{"n": k, "verdict": "fail", "problems": ["jump"]} for k in (1, 2)]})
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-after": after})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1), repairs=1)
    assert "rolled_back" in state and json.loads((d / "show.json").read_text())["shots"] == ["old"]


# ---- two repair rounds

NEW_SHOW2 = json.dumps({"title": "T", "shots": ["new2"]})
QA_FAIL = {"result": "fail", "findings": [{"level": "fail", "shot": "a", "time": 0.5,
                                           "what": "The rock sinks into the floor.", "fix": "Raise it."}]}


def shots(d):
    return json.loads((d / "show.json").read_text())["shots"]


def test_defaults_allow_two_rounds_and_no_more():
    from pipeline.settings import DEFAULTS
    assert critic.MAX_REPAIRS == 2 and DEFAULTS["critic_repairs"] == 2


def test_two_rounds_when_the_first_repair_still_fails_a_sentence(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    fake = Fake(critic=reply(1, 2), **{"critic-repair": NEW_SHOW, "critic-after": reply(2),
                                       "critic-repair2": NEW_SHOW2, "critic-after2": reply()})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1))
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair", "critic-after", "critic-repair2", "critic-after2"]
    assert rebuilt == [1, 1] and shots(d) == ["new2"] and state["calls"] == 5 and "rolled_back" not in state
    repair2 = fake.calls[3].user
    assert "S2 \"It floats.\"" in repair2 and "S1 \"Why ice?\"" not in repair2     # round 1's verdict, not the first
    assert "\"new\"" in repair2 and "PICTURE CHECK FAILURES" in repair2 and "{{" not in repair2
    cdir = d / "out" / "critic"
    assert json.loads((cdir / "show.before.json").read_text())["shots"] == ["old"]
    assert json.loads((cdir / "show.repair1.json").read_text())["shots"] == ["new"]
    lines = "\n".join(critic.review_lines(state))
    assert "before repair: 2 of 3" in lines and "after repair 1: 1 of 3 sentences failed: S2" in lines
    assert "after repair 2: 0 of 3 sentences failed: none" in lines


def test_a_qa_failed_first_round_goes_to_the_second_repair_with_the_findings_and_no_judge_call(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    (d / "out" / "qa.json").write_text(json.dumps(QA_FAIL))
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-qafix": "not json", "critic-repair2": NEW_SHOW2,
                                    "critic-after2": reply()})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1),
                               qa_ok=lambda: len(rebuilt) != 1)
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair", "critic-qafix", "critic-repair2", "critic-after2"]
    repair2 = fake.calls[3].user
    assert "FAIL shot \"a\" at 0.5 s: The rock sinks into the floor. Fix: Raise it." in repair2
    assert "S1 \"Why ice?\"" in repair2 and "\"new\"" in repair2       # the first verdict, on the round-1 show
    assert "PICTURE CHECK FAILURES" in fake.calls[1].user and "Raise it." not in fake.calls[1].user
    assert shots(d) == ["new2"] and rebuilt == [1, 1] and not state["qa_ok"] and state["qa_ok2"]
    lines = "\n".join(critic.review_lines(state))
    assert "repair 1: the picture check failed and a layout fix was not applied (no usable repair answer" in lines
    assert "after repair 2: 0 of 3" in lines


def test_the_best_version_is_kept_and_rebuilt(tmp_path):
    # round 1 is better than the original, round 2 worse: round 1's show comes back
    d, rebuilt = make_show(tmp_path), []
    fake = Fake(critic=reply(1, 2), **{"critic-repair": NEW_SHOW, "critic-after": reply(2),
                                       "critic-repair2": NEW_SHOW2, "critic-after2": reply(1, 2, 3)})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1))
    assert shots(d) == ["new"] and rebuilt == [1, 1, 1] and state["kept"] == 1
    assert state["rolled_back"] == "repair 2: more failing sentences and transitions than the kept version (repair 1)"
    assert "kept the show from repair 1 and rebuilt the video from it" in "\n".join(critic.review_lines(state))
    # a tie goes to the later version: round 2 equal to round 1 stays, nothing rebuilt again
    d2, rebuilt[:] = make_show(tmp_path / "tie"), []
    fake = Fake(critic=reply(1, 2), **{"critic-repair": NEW_SHOW, "critic-after": reply(2),
                                       "critic-repair2": NEW_SHOW2, "critic-after2": reply(3)})
    state = critic.critic_step(d2, d2 / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1))
    assert shots(d2) == ["new2"] and rebuilt == [1, 1] and "kept" not in state


def test_a_repair_that_made_it_worse_stops_the_rounds_and_review_says_why(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-after": reply(1, 2)})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1))
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair", "critic-after"]      # no repair 2
    assert shots(d) == ["old"] and rebuilt == [1, 1] and state["kept"] == 0 and state["done"]
    assert state["stopped"] == "repair 1 made it worse (3 failing vs 2)"
    lines = "\n".join(critic.review_lines(state))
    assert "stopped: repair 1 made it worse (3 failing vs 2), so no more repairs were tried" in lines
    assert "rolled back and the video rebuilt from the original show" in lines


@pytest.mark.parametrize("after1", [reply(2), reply(1)])      # better (1 + transition), and tied (1 + transition = 2)
def test_a_better_or_tied_repair_still_gets_round_two(tmp_path, after1):
    d = make_show(tmp_path)
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-after": after1,
                                    "critic-repair2": NEW_SHOW2, "critic-after2": reply()})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: None)
    assert "critic-repair2" in [c.purpose for c in fake.calls] and "stopped" not in state


def test_a_worse_last_round_is_not_reported_as_a_stop(tmp_path):
    d = make_show(tmp_path)
    fake = Fake(critic=reply(1, 2), **{"critic-repair": NEW_SHOW, "critic-after": reply(2),
                                       "critic-repair2": NEW_SHOW2, "critic-after2": reply(1, 2, 3)})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: None)
    assert "stopped" not in state and state["kept"] == 1


def test_a_failed_round_1_rebuild_with_two_rounds_rolls_back_to_the_original_with_no_round_2(tmp_path):
    d, n = make_show(tmp_path), []

    def rb():
        n.append(1)
        if len(n) == 1:
            raise run.StepFailed("render broke")
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-repair2": NEW_SHOW2})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, rb, repairs=2)
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair"] and len(n) == 2
    assert shots(d) == ["old"] and state["kept"] == 0 and state["done"]
    assert state["rolled_back"] == "repair 1: the rebuild after the repair failed: render broke"


def test_a_crash_between_the_rollback_state_and_its_rebuild_is_finished_on_rerun(tmp_path):
    d, n = make_show(tmp_path), []

    def rb(fail):
        def f():
            n.append(1)
            if fail and len(n) == 2:
                raise run.StepFailed("crash")
        return f
    out = d / "out" / "zz-c-final.mp4"
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-after": reply(1, 2)})
    with pytest.raises(run.StepFailed):
        critic.critic_step(d, out, fake, OK, rb(True), repairs=1)
    saved = json.loads((d / "out" / "critic" / "critic.json").read_text())
    assert saved["kept"] == 0 and "rolled_back" not in saved and shots(d) == ["old"]
    calls = len(fake.calls)
    state = critic.critic_step(d, out, fake, OK, rb(False), repairs=1)
    assert len(fake.calls) == calls and len(n) == 3          # no new model calls, one more rebuild
    assert state["done"] and state["kept"] == 0 and state["rolled_back"] == state["rollback_reason"]
    assert shots(d) == ["old"]


def test_no_repair_passing_qa_rolls_back_to_the_original_and_rounds_stop_at_two(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-repair2": NEW_SHOW2, "critic-qafix": "not json",
                                    "critic-qafix2": "not json"})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1),
                               qa_ok=lambda: len(rebuilt) == 0, repairs=5)
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair", "critic-qafix", "critic-repair2", "critic-qafix2"]
    assert shots(d) == ["old"] and rebuilt == [1, 1, 1] and state["kept"] == 0
    assert state["rolled_back"] == "repair 1: the picture check failed; repair 2: the picture check failed"
    assert "the repairs were rolled back and the video rebuilt from the original show" in "\n".join(critic.review_lines(state))
    cdir = d / "out" / "critic"
    assert json.loads((cdir / "show.before.json").read_text())["shots"] == ["old"]


def test_a_rejected_first_repair_is_tried_again_in_round_two(tmp_path):
    d, rebuilt, checks = make_show(tmp_path), [], []

    def validate(folder):
        checks.append(1)
        return {"ok": len(checks) > 1, "errors": []}
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-repair2": NEW_SHOW2, "critic-after2": reply()})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, validate, lambda: rebuilt.append(1))
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair", "critic-repair2", "critic-after2"]
    assert shots(d) == ["new2"] and rebuilt == [1] and "kept the earlier show" in state["repair_note"]
    lines = "\n".join(critic.review_lines(state))
    assert "Picture critic, repair 1: not applied" in lines and "after repair 2: 0 of 3" in lines


def test_an_unusable_first_repair_still_leaves_this_runs_original_for_the_rollback(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    (d / "out" / "critic").mkdir()
    (d / "out" / "critic" / "show.prev.json").write_text(json.dumps({"shots": ["stale"]}))   # an earlier run's
    fake = Fake(critic=reply(1), **{"critic-repair": "not json", "critic-repair2": NEW_SHOW2, "critic-qafix2": "not json"})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1),
                               qa_ok=lambda: len(rebuilt) == 0)
    assert "no usable repair answer" in state["repair_note"] and state["kept"] == 0 and shots(d) == ["old"]
    assert json.loads((d / "out" / "critic" / "show.prev.json").read_text())["shots"] == ["old"]


def test_files_mode_resumes_through_a_qa_failed_round_into_round_two(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    final, qa = d / "out" / "zz-c-final.mp4", d / "out" / "qa.json"
    qa.write_text(json.dumps({"result": "pass", "findings": []}))

    def rebuild():                  # the first rebuild fails qa, the second passes (qa.json is overwritten)
        rebuilt.append(1)
        qa.write_text(json.dumps(QA_FAIL if len(rebuilt) == 1 else {"result": "pass", "findings": []}))

    def go():                       # every run of the command makes a new FilesLlm, like a new process
        return critic.critic_step(d, final, llm.FilesLlm(d).complete, OK, rebuild,
                                  qa_ok=lambda: json.loads(qa.read_text()).get("result") != "fail")

    def answer(name, text):
        (d / "llm" / f"{name}.reply.md").write_text(text, encoding="utf-8")

    for name, text in (("01-critic", reply(1)), ("02-critic-repair", NEW_SHOW), ("03-critic-qafix", "not json"),
                       ("04-critic-repair2", NEW_SHOW2)):
        with pytest.raises(llm.WaitingForReply):
            go()
        answer(name, text)
    assert "Raise it." in (d / "llm" / "04-critic-repair2.prompt.md").read_text(encoding="utf-8")
    with pytest.raises(llm.WaitingForReply):
        go()
    assert (d / "llm" / "05-critic-after2.prompt.md").exists() and not list((d / "llm").glob("*-critic-after.*"))
    answer("05-critic-after2", reply())
    state = go()
    assert state["done"] and rebuilt == [1, 1] and state["calls"] == 5 and shots(d) == ["new2"]
    assert state["qa_ok"] is False and state["qa_ok2"] is True       # round 1's qa result kept after qa.json changed
    assert json.loads((d / "out" / "critic" / "show.before.json").read_text())["shots"] == ["old"]


def test_files_mode_resumes_into_round_two_after_a_judged_passing_round_one(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    final, cdir = d / "out" / "zz-c-final.mp4", d / "out" / "critic"
    original = (d / "show.json").read_text(encoding="utf-8")

    def go():                       # every run of the command makes a new FilesLlm, like a new process
        return critic.critic_step(d, final, llm.FilesLlm(d).complete, OK, lambda: rebuilt.append(1))

    def answer(name, text):
        (d / "llm" / f"{name}.reply.md").write_text(text, encoding="utf-8")

    for name, text in (("01-critic", reply(1, 2)), ("02-critic-repair", NEW_SHOW), ("03-critic-after", reply(2))):
        with pytest.raises(llm.WaitingForReply):
            go()
        answer(name, text)
    with pytest.raises(llm.WaitingForReply):                # stopped waiting for the round 2 repair reply
        go()
    assert (d / "llm" / "04-critic-repair2.prompt.md").exists() and shots(d) == ["new"]
    assert (cdir / "show.prev.json").read_text(encoding="utf-8") == original
    answer("04-critic-repair2", NEW_SHOW2)
    with pytest.raises(llm.WaitingForReply):
        go()
    assert shots(d) == ["new2"]
    assert (cdir / "show.prev.json").read_text(encoding="utf-8") == original      # round 2 must not overwrite it
    assert (cdir / "show.before.json").read_text(encoding="utf-8") == original
    answer("05-critic-after2", reply())
    state = go()
    assert state["done"] and rebuilt == [1, 1] and state["calls"] == 5 and "rolled_back" not in state
    assert shots(d) == ["new2"] and (cdir / "show.prev.json").read_text(encoding="utf-8") == original


def test_from_step_writer_clears_the_old_critic_state(tmp_path, monkeypatch):
    d = make_show(tmp_path)
    (d / "out" / "critic").mkdir()
    (d / "out" / "critic" / "show.before.json").write_text("{}")
    for name in run.STEPS:
        monkeypatch.setattr(run.Show, "step_" + name, lambda self: "done")
    run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path).run("writer")
    assert not (d / "out" / "critic").exists()


def test_a_bad_critic_reply_is_not_done_and_the_fixed_reply_is_read_on_rerun(tmp_path):
    d = make_show(tmp_path)
    final = d / "out" / "zz-c-final.mp4"
    (d / "llm").mkdir()
    (d / "llm" / "01-critic.reply.md").write_text("not json", encoding="utf-8")
    state = critic.critic_step(d, final, llm.FilesLlm(d).complete, OK, lambda: 1 / 0)
    assert not state.get("done") and state["error"]
    assert "could not be read" in "\n".join(critic.review_lines(state))
    (d / "llm" / "01-critic.reply.md").write_text(reply(), encoding="utf-8")
    state = critic.critic_step(d, final, llm.FilesLlm(d).complete, OK, lambda: 1 / 0)
    assert state["done"] and "error" not in state and state["calls"] == 1


def test_a_partial_second_look_is_not_a_pass(tmp_path):
    d = make_show(tmp_path)
    partial = json.dumps({"sentences": [{"n": 1, "verdict": "pass"}], "transitions": []})
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-after": partial})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: None, repairs=1)
    assert not state.get("done") and "after" in state and state["after"] is None
    assert state["error"] == "the reply is missing sentences 2, 3; transitions 1, 2"
    assert "could not be read" in "\n".join(critic.review_lines(state))


# ---- image support in the api call (mocked), the storyboard's catalogue lines, the needs-props build plan

def test_api_call_sends_images_as_base64_blocks_before_the_text(tmp_path):
    (tmp_path / "a.jpg").write_bytes(b"\xff\xd8abc")
    seen = {}

    class Client:
        class messages:
            @staticmethod
            def create(**kw):
                seen.update(kw)
                u = SimpleNamespace(input_tokens=5, output_tokens=2)
                return SimpleNamespace(stop_reason="end_turn", content=[SimpleNamespace(type="text", text="{}")], usage=u)

    llm.ApiLlm(client=Client).complete("sys", "look", purpose="critic", max_tokens=10, images=[tmp_path / "a.jpg"])
    blocks = seen["messages"][0]["content"]
    assert blocks[0]["type"] == "image" and blocks[0]["source"]["media_type"] == "image/jpeg"
    assert blocks[0]["source"]["data"] == "/9hhYmM=" and blocks[-1] == {"type": "text", "text": "look"}
    llm.ApiLlm(client=Client).complete("sys", "plain", purpose="show", max_tokens=10)
    assert seen["messages"][0]["content"] == "plain"                   # no images: unchanged


def test_storyboard_prompt_carries_the_prop_menu():
    from pipeline import catalog_text
    cat = catalog_text.load_catalog()
    text = catalog_text.menu_text(cat)
    for name, p in cat["props"].items():
        line = next(l for l in text.splitlines() if l.startswith(f"- {name} "))
        assert "inside:" in line and (not p.get("animatable") or "anim:" in line), name
    assert not any("notes:" in l for l in text.splitlines() if l.split(" ")[1:2] and l.split(" ")[1] in cat["props"])
    system = writer.fill(writer.read_prompt("storyboard_system.md"), CATALOG=text, TEXT_SECONDS="2.5", TAIL="2.5")
    assert "{{" not in system and "inside:" in system and "ENVIRONMENTS" in system


def test_needs_props_has_a_build_plan_per_central_gap(tmp_path):
    gap = {"missing": "a tilting scale", "stand_in": "none", "central": True, "look": "brass pans on a beam",
           "stands_for": "the balance", "params": "tilt -30..30", "must_change": "the beam tilts as the left pan fills",
           "prop": "", "place": ""}
    gaps = [(2, gap), (4, dict(gap, look="")), (5, dict(gap, missing="side gadget", central=False))]
    words_ = [{"text": t, "start": float(i), "end": i + 0.5} for i, t in enumerate(["One.", "Two.", "Three.", "Four.", "Five."])]
    plans = writer.gap_plans(gaps, words_)
    assert len(plans) == 1 and plans[0]["sentences"] == [(2, "Two."), (4, "Four.")]
    r = writer.Run("topic", "zz", tmp_path, writer.DEFAULTS, "files")
    r.gap_plans = plans
    writer.write_needs_props(r)
    text = (tmp_path / "NEEDS-PROPS.md").read_text(encoding="utf-8")
    for need in ("### a tilting scale", "Must look like: brass pans on a beam", "Params it needs: tilt -30..30",
                 "Must be able to change: the beam tilts as the left pan fills", "S2: Two.", "S4: Four.", "owner approves"):
        assert need in text, need
    assert "side gadget" not in text


# ---- the repair call sees the failing frames

def tagging_grab(tags):
    """A grab that stamps every frame with the number of the judged video (1 = original, 2 = after repair 1)."""
    def grab(video, words, timeline, out_dir):
        tags.append(len(tags) + 1)
        frames = critic.grab_frames(video, words, timeline, out_dir)
        for f in frames["sentences"] + frames["transitions"]:
            (out_dir / f["image"]).write_text(f"video{tags[-1]}")
        return frames
    return grab


def test_repair_gets_only_the_failing_frames_labelled(tmp_path):
    d = make_show(tmp_path)
    fake = Fake(critic=reply(2), **{"critic-repair": NEW_SHOW, "critic-after": reply()})
    critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: None, repairs=1)
    c = d / "out" / "critic"
    repair = fake.calls[1]
    assert [p.name for p in repair.images] == ["s02.jpg", "t02.jpg"]          # sentence 2 and transition 2 only
    assert "IMAGE 1 = sentence 2" in repair.user and "IMAGE 2 = transition 2" in repair.user and "{{" not in repair.user
    assert repair.images[0].parent == c


def test_a_missing_frame_is_skipped_with_a_note_and_nothing_crashes(tmp_path):
    d = make_show(tmp_path)
    def grab(video, words, timeline, out_dir):
        frames = critic.grab_frames(video, words, timeline, out_dir)
        (out_dir / "s02.jpg").unlink()
        return frames
    fake = Fake(critic=reply(2), **{"critic-repair": NEW_SHOW, "critic-after": reply()})
    critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: None, repairs=1, grab=grab)
    repair = fake.calls[1]
    assert [p.name for p in repair.images] == ["t02.jpg"]
    assert "(no frame available for sentence 2)" in repair.user and "IMAGE 1 = transition 2" in repair.user


def test_round_two_repair_sees_the_frames_of_the_video_judged_after_round_one(tmp_path):
    d, tags, seen = make_show(tmp_path), [], []
    fake = Fake(critic=reply(1, 2), **{"critic-repair": NEW_SHOW, "critic-after": reply(2),
                                       "critic-repair2": NEW_SHOW2, "critic-after2": reply()})
    orig = fake.__call__
    def spy(system, user, *, purpose, max_tokens, images=()):
        if purpose.startswith("critic-repair"):
            seen.append((purpose, [p.read_text() for p in images], [p.name for p in images]))
        return orig(system, user, purpose=purpose, max_tokens=max_tokens, images=images)
    critic.critic_step(d, d / "out" / "zz-c-final.mp4", spy, OK, lambda: None, grab=tagging_grab(tags))
    assert seen[0][1] == ["video1"] * 3 and seen[0][2] == ["s01.jpg", "s02.jpg", "t02.jpg"]
    assert seen[1][1] == ["video2", "video2"] and seen[1][2] == ["s02.jpg", "t02.jpg"]


def test_a_qa_failed_round_one_leaves_round_two_with_the_last_judged_frames(tmp_path):
    d, tags, seen = make_show(tmp_path), [], []
    (d / "out" / "qa.json").write_text(json.dumps(QA_FAIL))
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-qafix": "not json", "critic-repair2": NEW_SHOW2,
                                    "critic-after2": reply()})
    def spy(system, user, *, purpose, max_tokens, images=()):
        if purpose == "critic-repair2":
            seen.extend(p.read_text() for p in images)
        return fake(system, user, purpose=purpose, max_tokens=max_tokens, images=images)
    rebuilt = []
    critic.critic_step(d, d / "out" / "zz-c-final.mp4", spy, OK, lambda: rebuilt.append(1),
                       qa_ok=lambda: len(rebuilt) != 1, grab=tagging_grab(tags))
    assert seen and set(seen) == {"video1"}


def test_files_mode_prompt_lists_the_failing_frame_paths(tmp_path):
    d = make_show(tmp_path)
    (d / "llm").mkdir()
    (d / "llm" / "01-critic.reply.md").write_text(reply(2))
    with pytest.raises(llm.WaitingForReply):
        critic.critic_step(d, d / "out" / "zz-c-final.mp4", llm.FilesLlm(d).complete, OK, lambda: None, repairs=1)
    text = (d / "llm" / "02-critic-repair.prompt.md").read_text(encoding="utf-8")
    assert "=== IMAGES (open each file and look at it) ===" in text
    c = d / "out" / "critic"
    assert str(c / "s02.jpg") in text and str(c / "t02.jpg") in text and str(c / "s01.jpg") not in text


def test_parse_reply_never_reads_an_unclear_or_repeated_verdict_as_pass():
    frames = {"sentences": [{"n": 1}], "transitions": []}
    for bad in ('{"sentences": [{"n": 1}]}', '{"sentences": [{"n": 1, "verdict": "failed"}]}',
                '{"sentences": true}', '{"sentences": [{"n": 1, "verdict": "pass"}], "transitions": true}'):
        with pytest.raises(writer.BadReply):
            critic.parse_reply(bad, frames)
    twice = '{"sentences": [{"n": 1, "verdict": "fail", "problems": ["x"]}, {"n": 1, "verdict": "pass"}]}'
    assert critic.parse_reply(twice, frames)["sentences"][0]["verdict"] == "fail"


@pytest.mark.parametrize("tries, calls, done", [(2, 2, True), (1, 1, False)])
def test_the_judge_asks_again_only_when_given_a_second_try(tmp_path, tries, calls, done):
    d, answers = make_show(tmp_path), ["not json", reply()]
    fake = Fake(critic=None)
    def complete(*a, **k):
        fake.answers["critic"] = answers[len(fake.calls)]
        return fake(*a, **k)
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", complete, OK, lambda: 1 / 0, judge_tries=tries)
    assert len(fake.calls) == calls and bool(state.get("done")) is done


def test_every_paid_call_is_priced_retry_repair_and_after_judge(tmp_path):
    d = make_show(tmp_path)
    fake = Fake(critic=None, **{"critic-repair": NEW_SHOW, "critic-after": reply()})
    def complete(*a, **k):
        fake.answers["critic"] = ["not json", reply(1)][len(fake.calls)] if len(fake.calls) < 2 else None
        return fake(*a, **k)
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", complete, OK, lambda: None, repairs=1, judge_tries=2)
    purposes = [c["purpose"] for c in state["costs"]]
    assert purposes == ["critic", "critic", "critic-repair", "critic-after"] and state["calls"] == 3
    assert [c["cost_usd"] for c in state["costs"]] == [0.007] * 4        # 1000 in x $2 + 500 out x $10, per million
    assert critic.cost_total(state) == (0.028, False)
    assert "Picture critic cost: $0.0280 for 4 calls" in "\n".join(critic.review_lines(state))
    # a finished run that starts again keeps the money already spent
    fake2 = Fake(critic=reply(), **{"critic-repair": NEW_SHOW})
    again = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake2, OK, lambda: None, repairs=1)
    assert len(again["costs"]) == 5


def test_a_paid_try_is_saved_even_when_the_next_try_raises(tmp_path):
    d, n = make_show(tmp_path), []
    def complete(*a, **k):
        n.append(1)
        if len(n) == 2:
            raise llm.LlmError("boom")
        return llm.LlmReply(text="not json", input_tokens=1000, output_tokens=500, model="claude-sonnet-5-5", purpose="critic")
    with pytest.raises(llm.LlmError):
        critic.critic_step(d, d / "out" / "zz-c-final.mp4", complete, OK, lambda: None, judge_tries=2)
    saved = json.loads((d / "out" / "critic" / "critic.json").read_text(encoding="utf-8"))
    assert [c["cost_usd"] for c in saved["costs"]] == [0.007]


def test_files_mode_calls_are_priced_as_the_given_model(tmp_path):
    d = make_show(tmp_path)
    r = llm.LlmReply(text=reply(), input_tokens=1000, output_tokens=500, model="files", estimated=True)
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", lambda *a, **k: r, OK, lambda: None,
                               price_model="claude-haiku-5-5")
    assert state["costs"][0]["cost_usd"] == 0.00035 and state["costs"][0]["purpose"] == "critic" and state["costs"][0]["estimated"]


def test_files_mode_unreadable_reply_is_priced_once_across_reruns(tmp_path):
    d = make_show(tmp_path)
    bad = llm.LlmReply(text="not json", input_tokens=1000, output_tokens=500, model="files", estimated=True)
    good = llm.LlmReply(text=reply(), input_tokens=1000, output_tokens=500, model="files", estimated=True)
    final = d / "out" / "zz-c-final.mp4"
    first = critic.critic_step(d, final, lambda *a, **k: bad, OK, lambda: None, price_model="claude-haiku-5-5")
    assert first["error"] and not first.get("costs")             # nothing counted while the reply cannot be read
    critic.critic_step(d, final, lambda *a, **k: bad, OK, lambda: None, price_model="claude-haiku-5-5")
    state = critic.critic_step(d, final, lambda *a, **k: good, OK, lambda: None, price_model="claude-haiku-5-5")
    assert state["done"] and len(state["costs"]) == 1


def cut_off(purpose):
    """What ApiLlm.complete raises for a reply cut off at max_tokens: billed, so the reply rides on the error."""
    return llm.LlmError("cut off", llm.LlmReply(text="", input_tokens=1000, output_tokens=500,
                                                 model="claude-sonnet-5-5", purpose=purpose))


def test_api_cutoff_error_carries_the_billed_usage():
    usage = SimpleNamespace(input_tokens=7, output_tokens=9)
    msg = SimpleNamespace(stop_reason="max_tokens", usage=usage, content=[])
    client = SimpleNamespace(messages=SimpleNamespace(create=lambda **kw: msg))
    with pytest.raises(llm.LlmError) as e:
        llm.ApiLlm(client=client).complete("s", "u", purpose="critic", max_tokens=10)
    assert (e.value.reply.input_tokens, e.value.reply.output_tokens, e.value.reply.purpose) == (7, 9, "critic")


def test_a_cut_off_judge_is_priced_and_saved_before_the_error_goes_up(tmp_path):
    d = make_show(tmp_path)
    def complete(*a, **k):
        raise cut_off("critic")
    with pytest.raises(llm.LlmError):
        critic.critic_step(d, d / "out" / "zz-c-final.mp4", complete, OK, lambda: None)
    saved = json.loads((d / "out" / "critic" / "critic.json").read_text(encoding="utf-8"))
    assert [(c["purpose"], c["cost_usd"]) for c in saved["costs"]] == [("critic", 0.007)]


def test_a_cut_off_repair_is_priced_and_the_old_show_is_kept(tmp_path):
    d = make_show(tmp_path)
    fake = Fake(critic=reply(2), **{"critic-after": reply()})
    def complete(*a, **k):
        if k["purpose"] == "critic-repair":
            raise cut_off("critic-repair")
        return fake(*a, **k)
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", complete, OK, lambda: None, repairs=1)
    assert [c["purpose"] for c in state["costs"]] == ["critic", "critic-repair"]
    assert state["costs"][1]["cost_usd"] == 0.007 and "no usable repair answer" in state["repair_note"]
    assert json.loads((d / "show.json").read_text())["shots"] == ["old"]


# ---- while files mode waits, critic.json and review.md describe this run, not an older one

OLD_COST = writer.call_entry(llm.LlmReply(text="", input_tokens=1000, output_tokens=500, model="claude-sonnet-5-5",
                                          purpose="critic"), "critic", None)


def old_skipped_state(d):
    cdir = d / "out" / "critic"
    cdir.mkdir(parents=True, exist_ok=True)
    (cdir / "critic.json").write_text(json.dumps({"skipped": "the picture check failed before the critic ran",
                                                  "done": True, "costs": [OLD_COST]}))
    return cdir / "critic.json"


def test_a_first_wait_over_an_old_finished_state_says_waiting_then_resumes(tmp_path):
    d = make_show(tmp_path)
    path, final = old_skipped_state(d), d / "out" / "zz-c-final.mp4"
    with pytest.raises(llm.WaitingForReply):
        critic.critic_step(d, final, llm.FilesLlm(d).complete, OK, lambda: None, repairs=0)
    saved = json.loads(path.read_text(encoding="utf-8"))
    assert "skipped" not in saved and "done" not in saved and saved["costs"] == [OLD_COST]
    assert saved["waiting"] == str(d / "llm" / "01-critic.reply.md")
    lines = critic.review_lines(saved)
    assert lines[0] == f"- Picture critic: waiting for a reply file ({saved['waiting']}). The critic has not judged this video yet."
    assert "skipped" not in "\n".join(lines) and "0 of 0" not in "\n".join(lines)
    (d / "llm" / "01-critic.reply.md").write_text(reply(1), encoding="utf-8")
    state = critic.critic_step(d, final, llm.FilesLlm(d).complete, OK, lambda: None, repairs=0)
    saved = json.loads(path.read_text(encoding="utf-8"))
    assert state["done"] and "waiting" not in saved and len(saved["costs"]) == 2
    assert critic.review_lines(saved)[0].startswith("- Picture critic, before repair: 1 of 3 sentences failed")


def test_a_wait_at_the_repair_keeps_the_judged_before_and_says_waiting(tmp_path):
    d = make_show(tmp_path)
    final = d / "out" / "zz-c-final.mp4"
    with pytest.raises(llm.WaitingForReply):
        critic.critic_step(d, final, llm.FilesLlm(d).complete, OK, lambda: None, repairs=1)
    (d / "llm" / "01-critic.reply.md").write_text(reply(3), encoding="utf-8")
    with pytest.raises(llm.WaitingForReply):
        critic.critic_step(d, final, llm.FilesLlm(d).complete, OK, lambda: None, repairs=1)
    saved = json.loads((d / "out" / "critic" / "critic.json").read_text(encoding="utf-8"))
    assert saved["waiting"] == str(d / "llm" / "02-critic-repair.reply.md") and len(critic.failed(saved["before"])) == 1
    text = "\n".join(critic.review_lines(saved))
    assert f"waiting for a reply file ({saved['waiting']}). The first look found 1 of 3 sentences and 1 shot change failing" in text
    assert "not judged" not in text and "repair: off" not in text


def test_the_waiting_line_also_counts_failing_shot_changes():
    def line(before):
        return critic.review_lines({"costs": [], "waiting": "x", "before": before})[0]
    s = [{"n": i, "verdict": "pass", "problems": []} for i in (1, 2, 3)]
    t = [{"n": 1, "verdict": "fail", "problems": ["p"]}, {"n": 2, "verdict": "pass", "problems": []}]
    assert line({"sentences": s, "transitions": t}).endswith("The first look found 0 of 3 sentences and 1 shot change failing; the repair is not finished.")
    two = [dict(x, verdict="fail") for x in t]
    assert "0 of 3 sentences and 2 shot changes failing" in line({"sentences": s, "transitions": two})
    sf = [dict(s[0], verdict="fail", problems=["p"])] + s[1:]
    assert line({"sentences": sf, "transitions": []}).endswith("The first look found 1 of 3 sentences failing; the repair is not finished.")


def test_run_step_waiting_rewrites_the_review_and_still_stops_as_waiting(tmp_path, monkeypatch):
    d = make_show(tmp_path)
    monkeypatch.setattr(writer, "validate_show", OK)
    s = run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path)
    path = old_skipped_state(d)
    s.step_review()
    assert "Picture critic: skipped (the picture check failed" in s.review.read_text(encoding="utf-8")
    old = (d / "out" / "zz-c-final.mp4").stat().st_mtime - 100
    os.utime(path, (old, old))                       # older than the video: the step runs again
    with pytest.raises(run.WaitingForReply) as e:    # main() turns this into EXIT_WAITING (4)
        s.step_critic()
    assert str(e.value).startswith("the critic is waiting for a reply file:")
    text = s.review.read_text(encoding="utf-8")
    assert "Picture critic: waiting for a reply file (" in text and "skipped" not in text
    assert f"critic ${OLD_COST['cost_usd']:.4f})" in text and OLD_COST["cost_usd"] > 0   # the old cost is kept
    (d / "llm" / "01-critic.reply.md").write_text("not json", encoding="utf-8")
    with pytest.raises(run.WaitingForReply, match="could not be read"):
        run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path).step_critic()
    text = s.review.read_text(encoding="utf-8")
    assert "Picture critic: the reply could not be read (" in text and "waiting for a reply file" not in text


# ---- the layout-only fix after a repair that failed the picture check

def test_a_repair_that_fails_qa_gets_one_layout_fix_and_is_then_judged(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    (d / "out" / "qa.json").write_text(json.dumps(QA_FAIL))
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-qafix": NEW_SHOW2, "critic-after": reply()})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1),
                               qa_ok=lambda: len(rebuilt) != 1, repairs=1, price_model="claude-sonnet-5-5")
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair", "critic-qafix", "critic-after"]
    fix = fake.calls[2]
    assert "Raise it." in fix.user and "\"new\"" in fix.user and "{{" not in fix.user and not fix.images
    assert shots(d) == ["new2"] and rebuilt == [1, 1] and "rolled_back" not in state
    assert state["qa_fixed"] and state["qa_ok"] and state["calls"] == 4 and len(state["costs"]) == 4
    assert json.loads((d / "out" / "critic" / "show.repair1.json").read_text())["shots"] == ["new2"]
    lines = "\n".join(critic.review_lines(state))
    assert "repair 1: the picture check failed; a layout fix made it pass" in lines and "after repair 1: 0 of 3" in lines


def test_a_layout_fix_that_still_fails_qa_behaves_as_before(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    (d / "out" / "qa.json").write_text(json.dumps(QA_FAIL))
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-qafix": NEW_SHOW2})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, lambda: rebuilt.append(1),
                               qa_ok=lambda: len(rebuilt) == 0, repairs=1)
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair", "critic-qafix"]   # no judge call, one fix only
    assert rebuilt == [1, 1, 1] and shots(d) == ["old"] and state["kept"] == 0
    assert state["rolled_back"] == "the picture check failed (a layout fix did not help)"
    assert "the picture check failed and a layout fix did not help, so the critic did not look again" in "\n".join(critic.review_lines(state))


def test_a_layout_fix_the_checker_rejects_keeps_the_repaired_show(tmp_path):
    d, rebuilt, checks = make_show(tmp_path), [], []

    def validate(folder):
        checks.append(1)
        return {"ok": len(checks) == 1, "errors": []}      # the repair passes, the layout fix does not
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-qafix": NEW_SHOW2})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, validate, lambda: rebuilt.append(1),
                               qa_ok=lambda: len(rebuilt) == 0, repairs=1)
    assert "the layout fix did not pass" in state["qa_fix_note"] and "the critic's repaired show was kept" in state["qa_fix_note"]
    assert "qa_fixed" not in state
    assert rebuilt == [1, 1] and shots(d) == ["old"]        # one rebuild for the repair, one for the rollback
    assert "a layout fix was not applied" in "\n".join(critic.review_lines(state))


def test_files_mode_resume_through_the_layout_fix_repeats_no_call_and_no_rebuild(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    final, qa = d / "out" / "zz-c-final.mp4", d / "out" / "qa.json"
    qa.write_text(json.dumps({"result": "pass", "findings": []}))

    def rebuild():                  # the repair's rebuild fails qa, the layout fix's rebuild passes
        rebuilt.append(1)
        qa.write_text(json.dumps(QA_FAIL if len(rebuilt) == 1 else {"result": "pass", "findings": []}))

    def go():
        return critic.critic_step(d, final, llm.FilesLlm(d).complete, OK, rebuild, repairs=1,
                                  qa_ok=lambda: json.loads(qa.read_text()).get("result") != "fail")

    for name, text in (("01-critic", reply(1)), ("02-critic-repair", NEW_SHOW), ("03-critic-qafix", NEW_SHOW2)):
        with pytest.raises(llm.WaitingForReply):
            go()
        assert rebuilt == ([] if name != "03-critic-qafix" else [1])
        (d / "llm" / f"{name}.reply.md").write_text(text, encoding="utf-8")
    with pytest.raises(llm.WaitingForReply):
        go()
    assert rebuilt == [1, 1] and json.loads((d / "out" / "critic" / "critic.json").read_text())["qa_fix_done"]
    (d / "llm" / "04-critic-after.reply.md").write_text(reply(), encoding="utf-8")
    state = go()
    assert state["done"] and rebuilt == [1, 1] and state["calls"] == 4 and shots(d) == ["new2"]
    assert state["qa_fixed"] and state["qa_ok"] and len(state["costs"]) == 4


def test_a_layout_fix_whose_rebuild_crashes_restores_the_repaired_show_and_round_2_goes_on(tmp_path):
    d, rebuilt = make_show(tmp_path), []
    qa = d / "out" / "qa.json"
    qa.write_text(json.dumps({"result": "pass", "findings": []}))

    def rebuild():
        rebuilt.append(1)
        if len(rebuilt) == 2:
            raise run.StepFailed("render broke")        # the layout fix's rebuild
        qa.write_text(json.dumps(QA_FAIL if len(rebuilt) == 1 else {"result": "pass", "findings": []}))
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-qafix": NEW_SHOW2, "critic-repair2": json.dumps({"title": "T", "shots": ["r2"]}),
                                    "critic-after2": reply()})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, rebuild,
                               qa_ok=lambda: json.loads(qa.read_text())["result"] != "fail", repairs=2)
    assert [c.purpose for c in fake.calls] == ["critic", "critic-repair", "critic-qafix", "critic-repair2", "critic-after2"]
    assert "The rock sinks into the floor." in fake.calls[3].user         # round 2 got the original qa findings
    assert state["qa_fix_rebuild_error"] == "render broke" and "rebuild_error" not in state and state["qa_fix_done"]
    assert json.loads((d / "out" / "critic" / "show.repair1.json").read_text())["shots"] == ["new"]   # the fix is gone
    assert rebuilt == [1, 1, 1] and shots(d) == ["r2"] and "rolled_back" not in state and state["qa_ok2"]
    assert "a layout fix was made but its rebuild failed (render broke); the critic's repaired show was kept" in "\n".join(critic.review_lines(state))


def test_a_layout_fix_whose_rebuild_crashes_in_the_last_round_rolls_back_and_rebuilds(tmp_path):
    d, rebuilt = make_show(tmp_path), []

    def rebuild():
        rebuilt.append(1)
        if len(rebuilt) == 2:
            raise run.StepFailed("render broke")
    fake = Fake(critic=reply(1), **{"critic-repair": NEW_SHOW, "critic-qafix": NEW_SHOW2})
    state = critic.critic_step(d, d / "out" / "zz-c-final.mp4", fake, OK, rebuild,
                               qa_ok=lambda: len(rebuilt) != 1, repairs=1)
    assert rebuilt == [1, 1, 1] and shots(d) == ["old"] and state["kept"] == 0       # the last rebuild is the rollback's
    assert "a layout fix could not be rebuilt: render broke" in state["rolled_back"]


# ---- the layout fix may answer with only the changed shots; the content repair still answers with the whole show

def _two_shot_show(d):
    show = {"format": 1, "title": "T", "shots": [{"id": "one", "camera": {"move": "drift"}}, {"id": "two", "camera": {"move": "drift"}}]}
    (d / "show.json").write_text(json.dumps(show))
    return show


def _repair(d, answer, layout):
    return critic.repair_show(d, Fake(**{"critic-qafix": answer, "critic-repair": answer}), OK, {}, {"sentences": [], "transitions": []}, WORDS,
                              purpose="critic-qafix" if layout else "critic-repair", qa_findings=[], layout=layout)


def test_a_layout_fix_patch_is_merged_by_shot_id(tmp_path):
    d = make_show(tmp_path)
    show = _two_shot_show(d)
    assert _repair(d, json.dumps({"changed_shots": [{"id": "two", "camera": {"move": "orbit"}}]}), True) is None
    new = json.loads((d / "show.json").read_text())
    assert [s["id"] for s in new["shots"]] == ["one", "two"] and new["shots"][1]["camera"] == {"move": "orbit"}
    assert new["shots"][0] == show["shots"][0] and new["title"] == "T"


def test_a_bad_layout_patch_is_no_usable_answer_and_keeps_the_show(tmp_path):
    d = make_show(tmp_path)
    _two_shot_show(d)
    before = (d / "show.json").read_text()
    why = _repair(d, json.dumps({"changed_shots": [{"id": "nope"}]}), True)
    assert why.startswith("no usable repair answer") and (d / "show.json").read_text() == before


def test_a_content_repair_is_still_the_whole_show_and_a_patch_there_is_not_merged(tmp_path):
    d = make_show(tmp_path)
    _two_shot_show(d)
    assert _repair(d, json.dumps({"title": "T", "shots": [{"id": "z"}]}), False) is None
    assert [s["id"] for s in json.loads((d / "show.json").read_text())["shots"]] == ["z"]
    _two_shot_show(d)
    # a patch is not a show: with no shots the checker (here a stand-in) would be handed a show without shots
    seen = []
    critic.repair_show(d, Fake(**{"critic-repair": json.dumps({"changed_shots": [{"id": "two"}]})}),
                       lambda f: seen.append(json.loads((f / "show.json").read_text())) or {"ok": True, "errors": []},
                       {}, {"sentences": [], "transitions": []}, WORDS, purpose="critic-repair", qa_findings=[], layout=False)
    assert "shots" not in seen[0]


def test_a_repair_passes_the_catalogue_to_normalise_show(tmp_path, monkeypatch):
    from pipeline import catalog_text
    d = make_show(tmp_path)
    real = critic.writer.normalise_show
    seen = []

    def record(show, title, cat=None):
        seen.append(cat)
        return real(show, title, cat)

    monkeypatch.setattr(critic.writer, "normalise_show", record)
    assert _repair(d, json.dumps({"title": "T", "shots": [{"id": "z"}]}), False) is None
    assert seen == [catalog_text.load_catalog()]


def test_the_critic_repair_system_text_is_the_show_steps_text(tmp_path):
    # Same system text as the show call (prompt cache) and the no-storyboard prop list follows the topic.
    from pipeline import catalog_text
    d = make_show(tmp_path)
    (d / "writer.json").write_text(json.dumps({"topic": "Ocean salt", "title": "Why salty"}))
    (d / "script.txt").write_text("The whale and the shark swim in the sea.\n")
    cat = catalog_text.load_catalog()
    topic = writer.topic_text("Ocean salt", "Why salty", "The whale and the shark swim in the sea.")
    assert writer.folder_topic_text(d) == topic
    first = writer.show_system_prompt(cat, None, topic=topic)
    assert first != writer.show_system_prompt(cat)         # the pick is on, so this test means something
    fake = Fake(**{"critic-repair": NEW_SHOW})
    assert critic.repair_show(d, fake, OK, {}, {"sentences": [], "transitions": []}, WORDS, qa_findings=[]) is None
    assert fake.calls[0].system == first


# ---- the preview step: the critic on stills before render

def still_env(tmp_path, monkeypatch, missing=()):
    """A show plus a fake run_cmd: validate passes, timeline writes TIMELINE, still.mjs writes one png per --at time
    (except `missing`); ffmpeg scaling is faked and records the width per file."""
    d = make_show(tmp_path)
    cmds, widths = [], {}

    def fake_cmd(cmd, log, cwd=None):
        cmd = [str(c) for c in cmd]
        cmds.append(cmd)
        joined = " ".join(cmd)
        if "timeline.mjs" in joined:
            (d / "out" / "timeline.json").write_text(json.dumps(TIMELINE))
        elif "still.mjs" in joined:
            out = Path(cmd[cmd.index("--out") + 1])
            out.mkdir(parents=True, exist_ok=True)
            for t in cmd[cmd.index("--at") + 1].split(","):
                if t not in missing:
                    (out / f"zz-c-{t}.png").write_bytes(b"png")
        return 0

    def fake_ffmpeg(src, t, dest, width):
        widths[Path(dest).name] = width
        Path(dest).write_bytes(Path(src).read_bytes())

    monkeypatch.setattr(run, "run_cmd", fake_cmd)
    monkeypatch.setattr(critic, "_ffmpeg_frame", fake_ffmpeg)
    monkeypatch.setattr(writer, "validate_show", OK)
    return d, cmds, widths


def tool(cmds):
    """The node tool of each command, in order: still, validate, timeline."""
    return [next(x.split("/")[-1][:-4] for x in c if x.endswith(".mjs")) for c in cmds]


def test_the_preview_step_sits_between_timeline_and_render():
    assert run.STEPS[run.STEPS.index("timeline") + 1: run.STEPS.index("render")] == ["preview"]


def test_preview_draws_every_critic_frame_in_one_still_call_at_the_critic_widths(tmp_path, monkeypatch):
    d, cmds, widths = still_env(tmp_path, monkeypatch)
    fake = Fake(preview=reply())
    monkeypatch.setattr(llm, "make_complete", lambda *a, **k: fake)
    s = run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path)
    assert s.step_preview() == "done"
    assert tool(cmds) == ["still"]
    at = cmds[0][cmds[0].index("--at") + 1].split(",")
    assert len(at) == 5 and cmds[0][cmds[0].index("--size") + 1] == "1080x1920"    # 3 sentences + 2 shot starts
    assert widths == {"s01.jpg": 540, "s02.jpg": 540, "s03.jpg": 540, "t01.jpg": 280, "t02.jpg": 280}
    assert [c.purpose for c in fake.calls] == ["preview"] and fake.calls[0].images[0] == d / "out" / "preview" / "s01.jpg"
    assert (d / "out" / "preview" / "preview.json").exists() and not (d / "out" / "critic").exists()
    assert s.step_preview() == "skipped" and tool(cmds) == ["still"]        # rerun: nothing drawn or asked again


def test_preview_never_sends_a_time_still_mjs_would_move(tmp_path, monkeypatch):
    d, cmds, widths = still_env(tmp_path, monkeypatch)
    raw = 1.015       # the show's own duration; timeline.mjs rounds it to 1.02, and the last sentence's middle (0.975) is capped
    (d / "out" / "timeline.json").write_text(json.dumps(dict(TIMELINE, duration=1.02)))
    fake_cmd = run.run_cmd

    def like_still_mjs(cmd, log, cwd=None):                           # still.mjs: Math.round(min(t, duration - 0.05) * 100) / 100
        if "tools/still.mjs" in cmd:
            i = cmd.index("--at") + 1
            cmd = list(cmd)
            cmd[i] = ",".join(f"{math.floor(min(float(t), raw - 0.05) * 100 + 0.5) / 100:.2f}" for t in cmd[i].split(","))
        return fake_cmd(cmd, log, cwd)

    monkeypatch.setattr(run, "run_cmd", like_still_mjs)
    monkeypatch.setattr(llm, "make_complete", lambda *a, **k: Fake(preview=reply()))
    s = run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path)
    assert s.step_preview() == "done"                                 # every still found under the name asked for
    assert max(map(float, cmds[0][cmds[0].index("--at") + 1].split(","))) <= raw - 0.05


def test_a_missing_still_stops_the_step_by_name(tmp_path, monkeypatch):
    d, cmds, widths = still_env(tmp_path, monkeypatch, missing=("0.15",))
    monkeypatch.setattr(llm, "make_complete", lambda *a, **k: Fake(preview=reply()))
    with pytest.raises(run.StepFailed, match=r"no picture for 0.15 s"):
        run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path).step_preview()


def test_a_failed_scale_names_the_still_and_its_real_time(tmp_path, monkeypatch):
    d, cmds, widths = still_env(tmp_path, monkeypatch)

    def bad_scale(src, t, dest, width):
        raise RuntimeError("could not grab a frame at 0.00 s: Invalid data")
    monkeypatch.setattr(critic, "_ffmpeg_frame", bad_scale)
    monkeypatch.setattr(llm, "make_complete", lambda *a, **k: Fake(preview=reply()))
    with pytest.raises(run.StepFailed) as e:
        run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path).step_preview()
    assert re.search(r"scale the still for \d+\.\d\d s \(zz-c-\d+\.\d\d\.png\): Invalid data", str(e.value))
    assert "0.00 s" not in str(e.value)


def test_a_preview_repair_is_validated_and_timed_before_new_stills_and_a_still_failing_show_stops(tmp_path, monkeypatch):
    d, cmds, widths = still_env(tmp_path, monkeypatch)
    fake = Fake(preview=reply(2), **{"preview-repair": NEW_SHOW, "preview-after": reply(3)})
    monkeypatch.setattr(llm, "make_complete", lambda *a, **k: fake)
    s = run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path)
    with pytest.raises(run.PictureFailed) as e:
        s.step_preview()
    assert tool(cmds) == ["still", "validate", "timeline", "still"]
    assert [c.purpose for c in fake.calls] == ["preview", "preview-repair", "preview-after"]
    assert str(e.value) == ('the picture critic still fails the stills before render after 1 repair: '
                            'sentence 3 ("Wow really!"): the iceberg is a sphere; shot change 2: old label left over')
    assert json.loads((d / "show.json").read_text())["shots"] == ["new"]      # the kept (repaired) show
    review = s.review.read_text(encoding="utf-8")
    assert "Picture preview (stills before render): still failing after 1 repair, so nothing was rendered" in review
    with pytest.raises(run.PictureFailed):     # a rerun with nothing changed still stops, with no new call
        s.step_preview()
    assert len(fake.calls) == 3


def test_a_failing_preview_ends_the_run_with_exit_7_and_nothing_rendered(tmp_path, monkeypatch, capsys):
    d, cmds, widths = still_env(tmp_path, monkeypatch)
    (tmp_path / "settings.yaml").write_text('channel_id: "UCgood"\nllm_mode: files\ncritic: true\ncritic_repairs: 0\n')
    (d / "writer.json").write_text(json.dumps({"status": "ok"}))
    (d / "voice.mp3").write_text("x")
    monkeypatch.setattr(llm, "make_complete", lambda *a, **k: Fake(preview=reply(1)))
    assert run.main(["--topic", "T", "--slug", "zz-c", "--no-upload"], root=tmp_path) == run.EXIT_PICTURE
    assert "render" not in tool(cmds) and not (d / "out" / "zz-c.mp4").exists()
    out = capsys.readouterr().out
    assert "PICTURE FAILED, not finished" in out and 'sentence 1 ("Why ice?")' in out
    assert not any(line.startswith("finished:") for line in out.splitlines())
    # a --topic run is not queued: an explicit command that never rewrites the hand-fixed show.json
    assert 'python -m pipeline.run --topic "T" --slug zz-c' in out and "same command" not in out
    assert "without --from-step writer" in out


def test_a_failing_preview_on_a_queued_topic_says_it_moved_and_gives_a_command_that_works(tmp_path, monkeypatch, capsys):
    from pipeline.queue import Queue
    d, cmds, widths = still_env(tmp_path, monkeypatch)
    (tmp_path / "settings.yaml").write_text('channel_id: "UCgood"\nllm_mode: files\ncritic: true\ncritic_repairs: 0\n')
    (d / "writer.json").write_text(json.dumps({"status": "ok"}))
    (d / "voice.mp3").write_text("x")
    q = Queue(tmp_path / "queue")
    q.add("zz c", today=__import__("datetime").date(2026, 1, 1))      # slug zz-c, the show folder make_show built
    monkeypatch.setattr(llm, "make_complete", lambda *a, **k: Fake(preview=reply(1)))
    assert run.main(["--no-upload"], root=tmp_path) == run.EXIT_PICTURE
    assert q.count("failed") == 1 and q.count("pending") == 0 and q.count("in-progress") == 0
    out = capsys.readouterr().out
    assert "moved to queue/failed/" in out and "same command" not in out and "--topic" not in out
    cmd = 'python -m pipeline.run --slug zz-c --no-upload'     # the run's own --no-upload is kept
    assert "move queue/failed/zz-c.json back to queue/pending/" in out and cmd in out and "--from-step" not in out
    # the printed steps really re-run this show and put the topic back in the queue's own folders
    (tmp_path / "queue" / "failed" / "zz-c.json").replace(tmp_path / "queue" / "pending" / "zz-c.json")
    assert run.main(["--slug", "zz-c", "--no-upload"], root=tmp_path) == run.EXIT_PICTURE
    assert q.count("failed") == 1 and q.count("pending") == 0 and q.count("in-progress") == 0
    assert cmd in capsys.readouterr().out


def test_files_mode_preview_waits_resumes_and_leaves_the_critic_its_own_numbers(tmp_path, monkeypatch):
    d, cmds, widths = still_env(tmp_path, monkeypatch)
    s = run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path)
    with pytest.raises(run.WaitingForReply):        # main() turns this into EXIT_WAITING (4)
        s.step_preview()
    prompt = (d / "llm" / "01-preview.prompt.md").read_text(encoding="utf-8")
    assert "preview" in prompt and "s01.jpg" in prompt
    (d / "llm" / "01-preview.reply.md").write_text(reply(), encoding="utf-8")
    assert s.step_preview() == "done"
    with pytest.raises(run.WaitingForReply):        # same process: the critic still asks for its own call 01
        s.step_critic()
    assert (d / "llm" / "01-critic.prompt.md").exists()
    assert "Picture preview (stills before render): passed" in s.review.read_text(encoding="utf-8")


def test_a_hand_fixed_show_gets_a_new_preview_prompt_and_no_old_reply_overwrites_it(tmp_path, monkeypatch):
    d, cmds, widths = still_env(tmp_path, monkeypatch)

    def go():                       # a new process each time
        return run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path).step_preview()

    for name, text in (("01-preview", reply(1)), ("02-preview-repair", NEW_SHOW), ("03-preview-after", reply(1))):
        with pytest.raises(run.WaitingForReply):
            go()
        (d / "llm" / f"{name}.reply.md").write_text(text, encoding="utf-8")
    with pytest.raises(run.PictureFailed):
        go()
    (d / "show.json").write_text(json.dumps({"format": 1, "title": "T", "shots": ["hand"]}))   # the owner's fix
    with pytest.raises(run.WaitingForReply):
        go()
    assert (d / "llm" / "04-preview.prompt.md").exists()                       # asked again, not replayed
    assert json.loads((d / "show.json").read_text())["shots"] == ["hand"]


def test_a_show_made_before_the_preview_step_gets_no_preview(tmp_path, monkeypatch):
    d, cmds, widths = still_env(tmp_path, monkeypatch)
    monkeypatch.setattr(llm, "make_complete", lambda *a, **k: pytest.fail("a judge call was made"))
    new = lambda: run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path)
    (d / "out" / "critic").mkdir(parents=True, exist_ok=True)
    (d / "out" / "critic" / "critic.json").write_text(json.dumps({"done": False}))   # part-way through the critic
    assert new().step_preview().startswith("skipped") and tool(cmds) == []
    (d / "out" / "critic" / "critic.json").unlink()
    (d / "out" / "zz-c.mp4").write_text("x")                                          # rendered, critic not started
    assert new().step_preview().startswith("skipped") and tool(cmds) == []
    s = new()
    s.forced = True                                                                   # --from-step still previews
    monkeypatch.setattr(llm, "make_complete", lambda *a, **k: Fake(preview=reply()))
    assert s.step_preview() == "done"


def test_a_forced_rerun_does_not_restart_a_finished_preview_once_the_critic_began(tmp_path, monkeypatch):
    d, cmds, widths = still_env(tmp_path, monkeypatch)

    def new(forced):                # a new process; forced = --from-step preview (or timeline)
        s = run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path)
        s.forced = forced
        return s

    with pytest.raises(run.WaitingForReply):
        new(True).step_preview()
    (d / "llm" / "01-preview.reply.md").write_text(reply(), encoding="utf-8")
    assert new(True).step_preview() == "done"
    with pytest.raises(run.WaitingForReply):
        new(True).step_critic()
    stills = tool(cmds).count("still")
    assert new(True).step_preview() == "skipped"                     # the same command again, for the critic's reply
    assert tool(cmds).count("still") == stills and not (d / "llm" / "02-preview.prompt.md").exists()


def test_the_critics_own_repair_does_not_start_the_preview_again_on_resume(tmp_path, monkeypatch):
    d, cmds, widths = still_env(tmp_path, monkeypatch)
    for name in ("step_render", "step_mix", "step_qa"):
        monkeypatch.setattr(run.Show, name, lambda self: "done")
    new = lambda: run.Show("zz-c", "T", SimpleNamespace(llm=None), settings(), root=tmp_path)   # a new process

    def answer(name, text):
        (d / "llm" / f"{name}.reply.md").write_text(text, encoding="utf-8")

    with pytest.raises(run.WaitingForReply):
        new().step_preview()
    answer("01-preview", reply())
    assert new().step_preview() == "done"
    for name, text in (("01-critic", reply(1)), ("02-critic-repair", NEW_SHOW)):
        with pytest.raises(run.WaitingForReply):
            new().step_critic()
        answer(name, text)
    with pytest.raises(run.WaitingForReply):        # repaired and rebuilt; waits for its second look
        new().step_critic()
    stills = tool(cmds).count("still")
    s = new()
    assert s.step_preview() == "skipped" and tool(cmds).count("still") == stills
    answer("03-critic-after", reply())
    assert s.step_critic() == "done"
    assert json.loads((d / "show.json").read_text())["shots"] == ["new"]
    assert (d / "show.json").read_text() == (d / "out" / "critic" / "show.repair1.json").read_text()


def test_final_verdict_is_the_kept_show():
    b, a1, a2 = {"x": 0}, {"x": 1}, {"x": 2}
    assert critic.final_verdict({"before": b}) is b
    assert critic.final_verdict({"before": b, "repaired": True, "after": a1}) is a1
    assert critic.final_verdict({"before": b, "repaired": True, "after": a1, "repaired2": True, "after2": a2}) is a2
    assert critic.final_verdict({"before": b, "repaired": True, "after": a1, "repaired2": True, "after2": a2, "kept": 1}) is a1
    assert critic.final_verdict({"before": b, "repaired": True, "after": a1, "kept": 0}) is b
    assert critic.final_verdict({"before": b, "repair_note": "rejected"}) is b
    assert critic.final_verdict({}) is None


def test_validator_crash_keeps_the_first_and_last_error_text(monkeypatch):
    err = "TypeError: the cause\n" + "x" * 1000 + "\nat the end"
    monkeypatch.setattr(writer, "node_json", lambda *a, **k: (1, None, err))
    msg = writer.validate_show("shows/zz")["errors"][0]["message"]
    assert "TypeError: the cause" in msg and msg.endswith("at the end") and len(msg) < 700
    monkeypatch.setattr(writer, "node_json", lambda *a, **k: (1, None, "short"))
    assert writer.validate_show("shows/zz")["errors"][0]["message"] == "validator did not run: short"
