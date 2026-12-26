"""The launcher for two or three videos at once, with small stand-in engines. No Claude, no Chrome."""
import json
import sys
import time

from pipeline import together as T

# A stand-in engine: says hello, saves an ending type unless told not to, waits, leaves a mark, ends with the given code.
CHILD = ("import json, pathlib, sys, time\n"
         "out, seconds, code, ending = pathlib.Path(sys.argv[1]), float(sys.argv[2]), int(sys.argv[3]), sys.argv[4] == 'yes'\n"
         "out.mkdir(parents=True, exist_ok=True)\n"
         "print('hello \u00e9', flush=True)\n"
         "if ending: (out / 'engine.json').write_text(json.dumps({'done': ['script'], 'ending_type': 'question'}))\n"
         "time.sleep(seconds); (out / 'ended').write_text('')\n"
         "sys.exit(code)\n")


def launch(tmp_path, plan, capsys):
    """plan: slug part -> (seconds, exit code, saves an ending). Returns (exit code, output, starts)."""
    starts = []

    def start(cmd):
        slug = cmd[cmd.index("--slug") + 1]
        seconds, code, ending = plan[slug.removesuffix("-topic-custom")]
        ended = sorted(p.parent.parent.name for p in tmp_path.glob("shows/*/out/ended"))
        starts.append((slug, cmd[cmd.index("--siblings") + 1], ended, cmd[cmd.index("--slug") - 1]))
        return T.start_engine([sys.executable, "-c", CHILD, str(tmp_path / "shows" / slug / "out"), str(seconds), str(code),
                               "yes" if ending else "no"])
    code = T.main([f"{name} topic" for name in plan], start=start, repo=tmp_path, wait=lambda s: time.sleep(.05))
    return code, capsys.readouterr(), starts


def test_one_failure_does_not_stop_the_others(tmp_path, capsys):
    code, out, starts = launch(tmp_path, {"a": (1.5, 5, True), "b": (0, 1, False), "c": (0, 0, True)}, capsys)
    assert code == T.FAILED
    assert [s[:2] for s in starts] == [("a-topic-custom", "b-topic-custom,c-topic-custom"),
                                       ("b-topic-custom", "a-topic-custom,c-topic-custom"),
                                       ("c-topic-custom", "a-topic-custom,b-topic-custom")]
    assert starts[1][2] == [] and starts[2][2] == ["b-topic-custom"]     # b after a saved its ending; c after b stopped without one
    assert starts[0][3] == "a topic"
    lines = out.out.splitlines()
    assert "[a-topic-custom] hello \u00e9" in lines and "[c-topic-custom] hello \u00e9" in lines
    assert lines[-3:] == ["a-topic-custom: exit 5, plan limit reached", "b-topic-custom: exit 1, something failed",
                          "c-topic-custom: exit 0, done"]
    assert (tmp_path / "shows/c-topic-custom/out/ended").exists()


def test_all_done_is_exit_0(tmp_path, capsys):
    code, out, _ = launch(tmp_path, {"a": (0, 0, True), "b": (0, 0, True)}, capsys)
    assert code == T.OK and out.out.splitlines()[-2:] == ["a-topic-custom: exit 0, done", "b-topic-custom: exit 0, done"]


def test_the_same_show_name_twice_is_refused(capsys):
    started = []
    assert T.main(["Why cats?", "why cats", "Why bees"], start=started.append) == T.USAGE
    assert not started and "same show name" in capsys.readouterr().err


def test_two_or_three_topics_only(capsys):
    started = []
    for topics in (["one"], ["a", "b", "c", "d"], ["a", " "]):
        assert T.main(topics, start=started.append) == T.USAGE
    assert not started


def test_options_are_refused_with_advice(capsys):
    started = []
    assert T.main(["Why cats", "Why bees", "--accept-changes"], start=started.append) == T.USAGE
    assert not started and "pipeline.engine \"<topic>\"" in capsys.readouterr().err


def test_an_ending_saved_counts_only_from_engine_json(tmp_path):
    (tmp_path / "shows/a-custom/out").mkdir(parents=True)
    assert not T.picked(tmp_path, "a-custom")
    (tmp_path / "shows/a-custom/out/engine.json").write_text("{not json")
    assert not T.picked(tmp_path, "a-custom")
    (tmp_path / "shows/a-custom/out/engine.json").write_text(json.dumps({"done": ["script"], "ending_type": "flip"}))
    assert T.picked(tmp_path, "a-custom")


def test_exit_3_is_not_always_called_low_memory(tmp_path, capsys):
    _, out, _ = launch(tmp_path, {"a": (0, 3, True), "b": (0, 0, True)}, capsys)
    assert "a-topic-custom: exit 3, too little free memory, or Claude saw no picture of its scene (its message above says which)" \
        in out.out.splitlines()
