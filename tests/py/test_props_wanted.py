"""tools/props_wanted.py on small fixture show folders (no model, no network)."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
import props_wanted as pw  # noqa: E402

PLAN = """# Needs props: Why does a ship float?

The writer stopped.

## The mechanism prop that is needed

A hull that sinks.

## Missing

- a hull prop
- tail

## Build plan per missing prop

### a hull prop

- Must look like: A steel hull.
- Params it needs: depth
- Must be able to change: A steel hull.
- Stands for: (the planner did not say)
- Stand-in until it exists: none
- Sentences that need it:
  - S2: the ship sinks
"""


def show(root, slug, md=None, wanted=None):
    d = root / slug
    d.mkdir(parents=True)
    if md:
        (d / "NEEDS-PROPS.md").write_text(md, encoding="utf-8")
    if wanted is not None:
        (d / "writer.json").write_text(json.dumps({"topic": "T " + slug, "props_wanted": wanted}), encoding="utf-8")
    return d


def run(tmp_path, folders):
    cat = tmp_path / "catalog.json"
    cat.write_text(json.dumps({"props": {"tail": {}, "ball": {}}}), encoding="utf-8")
    return pw.collect(folders, cat)


def test_snake():
    assert pw.snake("A Hull-prop!") == "hull_prop"
    assert len(pw.snake("a very long name " * 6)) <= 40


def test_needs_props_plan_and_catalog_drop(tmp_path):
    a = show(tmp_path, "a", md=PLAN)
    out = run(tmp_path, [a])
    assert [o["name"] for o in out] == ["hull_prop"]  # "tail" is already in the catalogue
    what = out[0]["what"]
    assert "A steel hull." in what and "Params it needs: depth" in what and "S2: the ship sinks" in what
    assert what.count("A steel hull.") == 1  # change text equal to look text is not repeated
    assert "planner did not say" not in what


def test_old_file_without_plan_uses_mechanism(tmp_path):
    md = PLAN.split("## Build plan")[0]
    out = run(tmp_path, [show(tmp_path, "a", md=md)])
    assert "A hull that sinks." in out[0]["what"]


def test_old_file_parts_of_one_mechanism_become_one_request_and_skip_filler(tmp_path):
    md = ("# Needs props: T\n\n## The mechanism prop that is needed\n\nA two-halves lamp, seen from the side.\n\n"
          "## Missing\n\n- lamp body\n- lamp head\n")
    out = run(tmp_path, [show(tmp_path, "a", md=md)])
    assert [o["name"] for o in out] == ["two_halves_lamp"]
    assert "lamp body" in out[0]["what"] and "lamp head" in out[0]["what"] and "A two-halves lamp, seen" in out[0]["what"]
    md2 = ("# Needs props: T\n\n## The mechanism prop that is needed\n\n(the model did not describe it)\n\n## Missing\n\n- zz thing\n\n"
           "## Build plan per missing prop\n\n### zz thing\n\n- Must look like: x\n- Sentences that need it:\n"
           "  - S0: (the whole script: the stop came before the storyboard)\n")
    what = run(tmp_path, [show(tmp_path, "b", md=md2)])[0]["what"]
    assert "did not describe" not in what and "S0" not in what and "whole script" not in what


def test_writer_json_stand_in_none(tmp_path):
    a = show(tmp_path, "a", wanted=[{"missing": "zz gadget", "stand_in": "none", "sentence": 2}])
    what = run(tmp_path, [a])[0]["what"]
    assert "drawn as none" not in what and "S2: no stand-in yet" in what


def test_writer_json_sentence_words_come_from_beats(tmp_path):
    a = show(tmp_path, "a", wanted=[{"missing": "zz gadget", "stand_in": "box", "sentence": 2},
                                    {"missing": "zz other", "stand_in": "none", "sentence": 9}])
    j = json.loads((a / "writer.json").read_text(encoding="utf-8"))
    j["beats"] = [{"sentence": "First."}, {"sentence": "Second one.", "subject": "ice", "change": "falls"}]
    (a / "writer.json").write_text(json.dumps(j), encoding="utf-8")
    out = {r["name"]: r["what"] for r in run(tmp_path, [a])}
    assert 'S2: drawn as box for now The sentence says: "Second one." (subject: ice; change: falls)' in out["zz_gadget"]
    assert "The sentence says" not in out["zz_other"] and "S9: no stand-in yet" in out["zz_other"]


def test_writer_json_merge_across_shows_and_dedupe(tmp_path):
    w1 = [{"missing": "Hair dryer", "stand_in": "box", "sentence": 3}, {"missing": "ball", "stand_in": "x", "sentence": 1}]
    a = show(tmp_path, "a", md=PLAN, wanted=[{"missing": "a hull prop", "stand_in": "box", "sentence": 5}])
    b = show(tmp_path, "b", wanted=w1)
    c = show(tmp_path, "c", wanted=[{"missing": "hair dryer", "stand_in": "tree", "sentence": 9}])
    out = run(tmp_path, [a, b, c])
    assert [o["name"] for o in out] == ["hair_dryer", "hull_prop"]  # ball is in the catalogue
    dryer = out[0]["what"]
    assert "show b" in dryer and "show c" in dryer and "T b" in dryer and "S9: drawn as tree for now" in dryer
    assert out[1]["what"].count("Wanted by show a") == 1  # same show in both files: one entry


def test_empty_and_missing_files(tmp_path):
    d = show(tmp_path, "a", wanted=[])
    (tmp_path / "b").mkdir()
    assert run(tmp_path, [d, tmp_path / "b"]) == []


def test_bad_writer_json_and_missing_folder_are_named_not_fatal(tmp_path):
    good = show(tmp_path, "good", wanted=[{"missing": "zzqx widget", "stand_in": "box", "sentence": 1}])
    bad = show(tmp_path, "bad")
    (bad / "writer.json").write_text("{bad", encoding="utf-8")
    str_entry = show(tmp_path, "strentry", wanted=["just a string"])
    problems = []
    cat = tmp_path / "catalog.json"
    cat.write_text(json.dumps({"props": {}}), encoding="utf-8")
    out = pw.collect([good, bad, str_entry, tmp_path / "nope"], cat, problems)
    assert [o["name"] for o in out] == ["zzqx_widget"]
    text = "\n".join(problems)
    assert len(problems) == 3 and str(bad / "writer.json") in text and "strentry" in text and "no such folder" in text


def test_cli_exit_code_and_stderr_on_problems(tmp_path, capsys):
    assert pw.main([str(tmp_path / "nope")]) == 1
    cap = capsys.readouterr()
    assert json.loads(cap.out) == {"build": [], "existing": []} and "no such folder" in cap.err


def test_cli_prints_json_list(tmp_path, capsys):
    a = show(tmp_path, "a", wanted=[{"missing": "zzqx widget", "stand_in": "box", "sentence": 1}])
    assert pw.main([str(a)]) == 0
    data = json.loads(capsys.readouterr().out)
    assert data["existing"] == [] and data["build"][0]["name"] == "zzqx_widget" and set(data["build"][0]) == {"name", "what"}


def test_names_are_short_and_drop_filler():
    assert pw.snake("a body with two halves that can twist separately") == "body_two_halves"
    assert pw.snake("a hollow interior whose air volume can change") == "hollow_interior_air"


def test_request_naming_a_catalogue_prop_goes_under_existing(tmp_path, capsys):
    wanted = [{"missing": "hair dryer pointing up", "stand_in": "box", "sentence": 1},
              {"missing": "Toothpaste tubes that are squeezed", "stand_in": "box", "sentence": 2},
              {"missing": "a crater cut into the ground", "stand_in": "none", "sentence": 3},
              {"missing": "the catalog of scales", "stand_in": "none", "sentence": 4},  # 'cat' inside 'catalog' is not a word match
              {"missing": "zzqx widget", "stand_in": "box", "sentence": 5}]
    a = show(tmp_path, "a", wanted=wanted)
    cat = tmp_path / "c.json"
    cat.write_text(json.dumps({"props": {"hair_dryer": {}, "toothpaste_tube": {}, "crater": {}, "cat": {}}}), encoding="utf-8")
    out = {o["name"]: o for o in pw.collect([a], cat)}
    assert out["hair_dryer_pointing"]["existing"] == ["hair_dryer"]
    assert out["toothpaste_tubes_squeezed"]["existing"] == ["toothpaste_tube"]  # plural
    assert out["crater_cut_ground"]["existing"] == ["crater"]
    assert "existing" not in out["catalog_scales"] and "existing" not in out["zzqx_widget"]
    what = out["hair_dryer_pointing"]["what"]
    assert what.startswith("Do NOT build") and "already has: hair_dryer" in what
    assert out["zzqx_widget"]["what"].startswith("Build the prop")


def test_exact_catalogue_name_is_still_dropped_and_cli_splits_build_and_existing(tmp_path, capsys, monkeypatch):
    a = show(tmp_path, "a", wanted=[{"missing": "tail", "stand_in": "x", "sentence": 1},
                                    {"missing": "ball on a spring", "stand_in": "x", "sentence": 2},
                                    {"missing": "zzqx widget", "stand_in": "x", "sentence": 3}])
    cat = tmp_path / "c.json"
    cat.write_text(json.dumps({"props": {"tail": {}, "ball": {}}}), encoding="utf-8")
    monkeypatch.setattr(pw, "ROOT", tmp_path)
    (tmp_path / "kit").mkdir()
    (tmp_path / "kit" / "catalog.json").write_text(cat.read_text(encoding="utf-8"), encoding="utf-8")
    assert pw.main([str(a)]) == 0
    data = json.loads(capsys.readouterr().out)
    assert [o["name"] for o in data["build"]] == ["zzqx_widget"]
    assert [(o["name"], o["existing"]) for o in data["existing"]] == [("ball_on_spring", ["ball"])]


def test_parts_of_one_mechanism_keep_existing_prop_and_all_asks(tmp_path):
    md = ("# Needs props: T\n\n## The mechanism prop that is needed\n\nA cartoon cat, seen from the side.\n\n## Missing\n\n"
          "- a cat or other animal prop\n- a body with two halves\n- a tail that can swing\n")
    cat = tmp_path / "c.json"
    cat.write_text(json.dumps({"props": {"cat": {}}}), encoding="utf-8")
    out = pw.collect([show(tmp_path, "a", md=md)], cat)
    assert len(out) == 1 and out[0]["name"] == "cartoon_cat" and out[0]["existing"] == ["cat"]
    assert all(p in out[0]["what"] for p in ("a body with two halves", "a tail that can swing", "a cat or other animal prop"))


def test_short_common_name_is_not_a_false_existing(tmp_path):
    cat = tmp_path / "c.json"
    cat.write_text(json.dumps({"props": {"wave": {}, "light_wave": {}, "beam": {}, "ball": {}}}), encoding="utf-8")
    # 1) 'ray or wave': wave is offered as an alternative, not asked for
    md = ("# Needs props: T\n\n## Missing\n\n- a light ray or wave whose path curves around a mass\n")
    out = pw.collect([show(tmp_path, "a", md=md)], cat)
    assert len(out) == 1 and "existing" not in out[0] and out[0]["what"].startswith("Build the prop")
    # 2) the file itself says the existing prop cannot do it
    md = ("# Needs props: T\n\n## The mechanism prop that is needed\n\nA curved ball path. The existing ball only moves straight, so it cannot show a bend.\n\n"
          "## Missing\n\n- a ball whose path curves\n")
    out = pw.collect([show(tmp_path, "b", md=md)], cat)
    assert len(out) == 1 and "existing" not in out[0]
    assert pw.names_in("a light ray or wave", {"wave"}) == [] and pw.names_in("a ball on a spring", {"ball"}) == ["ball"]


def test_stands_for_and_unknown_fields_do_not_crash(tmp_path):
    md = ("# Needs props: Why are bubbles round?\n\n## Missing\n\n- morphing bubble\n\n## Build plan per missing prop\n\n"
          "### morphing bubble\n\n- Must look like: a cube-shaped bubble\n- Params it needs: stretch 0..1\n"
          "- Stands for: the square bubble; the sausage-shaped bubble\n- Stand-in until it exists: bubble\n"
          "- Brand new field: whatever\n- Sentences that need it:\n  - S15: The pull drags corners inward.\n")
    out = run(tmp_path, [show(tmp_path, "a", md=md)])
    what = out[0]["what"]
    assert "It stands for: the square bubble; the sausage-shaped bubble." in what
    assert "S15" in what and "whatever" not in what
