"""Code that prevents show-checker repair rounds: normalise_show fixes, the scene limit, error counts."""
import copy

from pipeline import catalog_text, writer
from test_storyboard import Board, fake_voice, words_of
from test_writer import SCRIPT, run_writer, result, script_reply, audit_reply, GOOD_CLAIM, good_show, pytestmark

assert pytestmark

CAT = catalog_text.load_catalog()


def show_with(props, actions=(), env=None):
    shot = {"id": "a", "props": props, "actions": list(actions)}
    if env:
        shot["env"] = env
    return {"shots": [shot]}


def test_missing_to_gets_the_full_range():
    # thrust: animatable 0..1 on the rocket; turn: a params entry -1..1 on the planet
    show = show_with([{"id": "r", "type": "rocket", "thrust": {"dial": "d"}},
                      {"id": "p", "type": "planet", "turn": {"dial": "d"}}])
    out = writer.normalise_show(show, "t", CAT)["shots"][0]["props"]
    assert out[0]["thrust"] == {"dial": "d", "to": [0, 1]}
    assert out[1]["turn"] == {"dial": "d", "to": [-1, 1]}


def test_existing_to_colour_and_place_bindings_are_left_alone():
    props = [{"id": "r", "type": "rocket", "thrust": {"dial": "d", "to": [0.2, 0.5]}, "color": {"dial": "d", "colors": "spectrum"},
              "at": {"dial": "d", "to": ["left", "right"]}, "size": {"dial": "d"}}]
    before = copy.deepcopy(props)
    out = writer.normalise_show(show_with(props), "t", CAT)["shots"][0]["props"]
    assert out == before


def test_env_dial_param_that_is_numeric_gets_the_full_range():
    cat = copy.deepcopy(CAT)
    cat["envs"]["studio"]["dialParams"] = ["haze"]   # studio.haze is a number 0..1 in the catalogue
    show = show_with([], env={"type": "studio", "haze": {"dial": "d"}, "color": {"dial": "d", "colors": "spectrum"}})
    env = writer.normalise_show(show, "t", cat)["shots"][0]["env"]
    assert env["haze"] == {"dial": "d", "to": [0, 1]} and env["color"] == {"dial": "d", "colors": "spectrum"}


def test_action_offset_moves_inside_at():
    show = show_with([], [{"at": "the tides", "do": "set", "offset": 0.3},
                          {"at": {"phrase": "x", "offset": 1}, "do": "set", "offset": 2},
                          {"at": 1.0, "do": "set", "offset": 2}])
    a = writer.normalise_show(show, "t", CAT)["shots"][0]["actions"]
    assert a[0] == {"at": {"phrase": "the tides", "offset": 0.3}, "do": "set"}
    assert a[1]["offset"] == 2 and a[2]["offset"] == 2   # not a phrase string: untouched


def test_normalise_survives_odd_shapes():
    writer.normalise_show({"shots": [3, {"props": ["x", {"type": "nope"}], "actions": [5], "env": "studio"}]}, "t", CAT)
    writer.normalise_show({}, "t", CAT)
    for odd in ({"shots": 5}, {"shots": [{"props": 5}]}, {"shots": [{"actions": True}]},
                {"shots": [{"props": [{"type": ["rocket"]}]}]}, {"shots": [{"env": {"type": ["sky"]}}]}):
        writer.normalise_show(odd, "t", CAT)


def test_more_than_six_scenes_is_a_storyboard_problem(tmp_path):
    fake_voice(" ".join(f"Sentence number {w} is here." for w in "one two three four five six seven".split()),
               tmp_path, None)
    words = words_of(tmp_path)
    assert len(writer.sentences(words)) == 7

    def scenes(k):
        def edit(b, w):
            for i, s in enumerate(b["sentences"]):
                s["scene"] = i % k + 1
        return edit
    for k, expect in ((6, False), (7, True)):
        board = writer.normalise_storyboard(Board(scenes(k))(tmp_path))
        probs = writer.storyboard_problems(board, words, CAT)
        assert any("7 separate scenes" in p for p in probs) == expect, probs


def test_error_counts_are_recorded_and_shown(tmp_path):
    def broken(folder):
        return {"format": 1, "shots": [{"id": "a", "props": [{"id": "x", "type": "nope"}], "actions": []}]}
    code, folder, fake = run_writer(tmp_path, {"script": [script_reply()], "audit": [audit_reply(GOOD_CLAIM)],
                                               "show": [broken], "repair": [good_show]})
    r = result(folder)
    assert r["first_errors"] > 0 and r["repair_errors"] == [0]
    review = (folder / "review.md").read_text(encoding="utf-8")
    assert f"checker errors + story problems per attempt (first, then after each repair): {r['first_errors']}, 0" in review
