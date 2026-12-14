"""The compact catalogue text for the show prompt (pipeline/catalog_text.py)."""
import re

from pipeline import catalog_text as CT


def test_every_prop_env_and_action_appears():
    cat = CT.load_catalog()
    text = CT.catalog_text(cat)
    for name in cat["props"]:
        assert re.search(rf"^- {re.escape(name)}[ (\[]", text, re.M), f"prop {name} missing"
    for name in cat["envs"]:
        assert re.search(rf"^- {re.escape(name)} \(", text, re.M), f"env {name} missing"
    for name in cat["actions"]:
        assert re.search(rf"^- {re.escape(name)} \[", text, re.M), f"action {name} missing"


def test_every_param_and_animatable_appears_on_its_line():
    cat = CT.load_catalog()
    lines = {l.split()[1]: l for l in CT.catalog_text(cat).splitlines() if l.startswith("- ")}
    for name, p in cat["props"].items():
        line = lines[name]
        for param in list(p["params"]) + list(p["animatable"]):
            assert param in line, f"{name}.{param} missing from: {line}"


def test_every_env_has_a_ground_entry():
    # catalog.json has no ground flag; a new environment must be added to ENV_GROUND by hand.
    cat = CT.load_catalog()
    assert set(cat["envs"]) == set(CT.ENV_GROUND), "update ENV_GROUND in pipeline/catalog_text.py"
    assert "UNKNOWN" not in CT.catalog_text(cat)


def test_floating_and_stage_space_props_are_marked():
    cat = CT.load_catalog()
    text = CT.catalog_text(cat)
    assert "- plane [floats]" in text
    assert "- beam [STAGE-SPACE]" in text
    assert "- car (" in text            # a ground prop has no flag
    assert "- lattice [cubic floats; hex stands on the ground]" in text


def test_dials_bindings_continue_fill_glide_until_are_taught():
    # The show prompt must teach these exactly as the kit defines them (texts from kit/catalog.json).
    cat = CT.load_catalog()
    text = CT.catalog_text(cat)
    assert "DIALS: " + cat["dials"] in text
    assert "BINDINGS: " + cat["bindings"] in text
    assert "CONTINUE (scenes): " + cat["continue"] in text
    for key in cat["dialKeyFields"]:
        assert re.search(rf"Dial key fields:.*\b{key}\b", text), key
    assert re.search(r"^- fill 0\.5\.\.1\.3", text, re.M) and re.search(r"^- glide 0\.2\.\.6", text, re.M)
    assert "until:anchor" in text
    assert "- studio (" in text and "[can follow a dial (dialParams): color]" in text


def test_writer_text_does_not_offer_time_anchor():
    text = CT.catalog_text(CT.load_catalog())
    anchors = [l for l in text.splitlines() if l.startswith("ANCHORS:")]
    assert anchors and "{time}" not in anchors[0] and "{phrase" in anchors[0] and "{shot}" in anchors[0]


def test_size_stays_compact():
    # Target from the brief: about 3,500 tokens for 70 props (estimate: characters / 4), plus about
    # 600 tokens for the dials, bindings and continuing-shots text (round 2).
    cat = CT.load_catalog()
    tokens = len(CT.catalog_text(cat)) / 4
    assert tokens < 3500 * len(cat["props"]) / 61 * 1.2 + 600 + 200 + 330 + 300 + 400 + 1050 + 450 + 200 + 100 + 250 + 100 + 330   # under 1% headroom (13,791 of 13,812 at 138 props); +330 tokens: sound_wave_speaker, tuning_fork, pipe_flow, steam_plume, computer_chip and laptop, with notes on how to show them; +100 tokens: flame_burner, mirror, pendulum, spring, lens and prism, with notes on what each kind uses; +250 tokens: apple, bread_loaf, egg, popcorn, beaker and test_tube, four of them with cutaway notes; +100 tokens: penguin, owl, flower, leaf, seed_sprout and mushroom, four of them with cutaway notes; +200 tokens: four body props (skin_layers, hand, ear, nose) with cutaway notes; +450 tokens: two water environments (ocean, riverside) with topic notes and the longer notes of the variant props (bubble_dome, octopus_swim, Roman set); +1050 tokens: seven place environments (desert, arctic, street, forest, beach, cave, mountains) with topic notes; +400 tokens: haze/debris/hail/sparks, from/to on lightning, hex lattice, tank; +200 tokens: writer-facing prop notes; +330: see-through/cutaway/solid tag on each prop


def test_every_prop_line_carries_its_inside_tag():
    cat = CT.load_catalog()
    lines = {l.split(" ")[1]: l for l in CT.catalog_text(cat).splitlines() if l.startswith("- ")}
    for name in cat["props"]:
        assert re.search(r"inside: (see-through|cutaway|solid|open)", lines[name]), name
    assert "cutaway: cut face shows chamber" in lines["magma_chamber"]
    assert "see-through" in lines["lightbulb"] and "solid" in lines["car"]
