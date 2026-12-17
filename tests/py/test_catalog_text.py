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
    # The full text grows with every prop, so the caps are per part (characters; tokens = characters / 4).
    # Each menu line stays short (296 measured at 138 props): the storyboard menu stays small at 200+ props.
    cat = CT.load_catalog()
    for name, p in cat["props"].items():
        assert len(CT.menu_line(name, p)) < 400, name
    # The show call with the 5 longest prop lines plus the shared part (17,885 measured at 138 props; the
    # names-only line grows about 9 characters per prop, so this leaves room for about 450 more props).
    longest = sorted(cat["props"], key=lambda n: len(CT.prop_line(n, cat["props"][n])))[-5:]
    assert len(CT.catalog_text(cat, longest)) < 22000


def test_menu_lists_every_prop_with_its_kinds_and_inside_tag():
    cat = CT.load_catalog()
    lines = {l.split(" ")[1]: l for l in CT.menu_text(cat).splitlines() if l.startswith("- ")}
    for name, p in cat["props"].items():
        line = lines[name]
        assert re.search(r"inside: (see-through|cutaway|solid|open)", line), name
        for k, v in p.get("params", {}).items():
            if v.get("type") in ("enum", "bool"):
                assert CT._param(k, v) in line, f"{name}.{k}: {line}"
        for k in p.get("animatable", {}):
            assert k in line, f"{name}.{k}"
        assert "notes:" not in line
    for name in cat["envs"]:
        assert f"- {name} (" in CT.menu_text(cat)
    # The switch a cutaway needs is on the line ("cutaway with cut true" needs the cut param).
    assert "cut:bool" in lines["kidney"] and "cutaway with cut true." in lines["kidney"]
    for name, p in cat["props"].items():
        for param in re.findall(r"cutaway with (\w+) \w+", p.get("inside", "").split(":")[0]):
            assert f" {param}" in lines[name] and param in p["params"], (name, param)


def test_every_prop_is_in_exactly_one_kit():
    cat = CT.load_catalog()
    listed = [n for names in CT.KITS.values() for n in names]
    missing = sorted(set(cat["props"]) - set(listed))
    assert not missing, f"props with no kit: {missing}. Add each new prop to KITS in pipeline/catalog_text.py"
    unknown = sorted(set(listed) - set(cat["props"]))
    assert not unknown, f"KITS names props not in the catalogue: {unknown}. Fix KITS in pipeline/catalog_text.py"
    dupes = sorted({n for n in listed if listed.count(n) > 1})
    assert not dupes, f"props in more than one kit: {dupes}. Fix KITS in pipeline/catalog_text.py"


def test_menu_groups_props_under_kit_headings_with_ranges_and_flags():
    cat = CT.load_catalog()
    menu = CT.menu_text(cat)
    for kit in CT.KITS:
        assert f"KIT {kit}:" in menu, kit
    assert "other (add to KITS)" not in menu
    # each prop's line sits under its own kit heading
    kit_of = {n: k for k, names in CT.KITS.items() for n in names}
    current = None
    for l in menu.splitlines():
        if l.startswith("KIT "):
            current = l[4:-1]
        elif l.startswith("ENVIRONMENTS"):
            current = None
        elif l.startswith("- ") and current in CT.KITS:
            assert kit_of[l.split(" ")[1]] == current, l
    lines = {l.split(" ")[1]: l for l in menu.splitlines() if l.startswith("- ")}
    for part in ("width 0.05..1", "height 0.05..1", "depth 0.05..1"):
        assert part in lines["box"]
    assert "[floats]" in lines["plane"] and "[STAGE-SPACE]" in lines["beam"] and "[" not in lines["car"].split("(")[0]
    assert "seed" not in lines["planet"].split("--")[0]


def test_menu_size_guard():
    # menu_text() is the storyboard call's input on every video, so its size is a running cost. It grows with
    # the library, so the cap is per prop (207 characters a prop measured at 175 props: 36,320 in all); each
    # line is also capped at 400 above. A fixed total cap would fail on every new prop.
    cat = CT.load_catalog()
    size, cap = len(CT.menu_text(cat)), 260 * len(cat["props"])
    assert size < cap, f"storyboard menu is {size} characters (cap {cap}, 260 a prop): trim the menu lines"


def test_show_prompt_with_a_storyboard_gives_full_lines_to_its_props_only():
    # The show call's prop list scales: a storyboard's props get the full line, every other prop its name only.
    from pipeline import writer
    cat = CT.load_catalog()
    board = {"sentences": [{"objects": [{"prop": "iceberg"}]}]}
    small, full = writer.show_system_prompt(cat, board), writer.show_system_prompt(cat)
    assert "\n- iceberg (" in small and "\n- car (" not in small
    others = next(l for l in small.splitlines() if l.startswith("OTHER PROPS")).split(": ", 1)[1]
    assert re.search(r"\bcar\b", others) and not re.search(r"\biceberg\b", others)
    assert len(small) < len(full) - 30000


def test_show_prompt_without_a_storyboard_follows_the_topic_words():
    # No board: the props the topic or script talks about get the full line, the rest their name only, so the
    # prompt does not grow with every new prop.
    from pipeline import writer
    cat = CT.load_catalog()
    topic = "What if the ocean disappeared? The whale and the shark would lose the sea."
    assert {"whale", "shark", "ocean_surface"} <= set(CT.props_for_text(cat, topic)) and "car" not in CT.props_for_text(cat, topic)
    small, full = writer.show_system_prompt(cat, topic=topic), writer.show_system_prompt(cat)
    others = next(l for l in small.splitlines() if l.startswith("OTHER PROPS")).split(": ", 1)[1]
    assert "\n- whale " in small and "\n- car " not in small and re.search(r"\bcar\b", others)
    assert not re.search(r"\bwhale\b", others) and len(small) < len(full) - 30000
    # a show's own props stay in full; a topic that matches nothing gives every prop in full, as before
    assert "\n- car (" in writer.show_system_prompt(cat, None, {"shots": [{"props": [{"type": "car"}]}]}, topic)
    assert writer.show_system_prompt(cat, topic="zzz qqq") == full
    # same text for the first call and a repair that adds no prop outside the pick (prompt cache); no match: full, with or without a show
    assert writer.show_system_prompt(cat, None, {"shots": [{"props": [{"type": "whale"}]}]}, topic) == small
    assert writer.show_system_prompt(cat, None, {"shots": [{"props": [{"type": "car"}]}]}, "zzz qqq") == full


def test_details_only_for_the_chosen_props():
    cat = CT.load_catalog()
    text = CT.catalog_text(cat, ["battery", "wire", "lightbulb"])
    full = {l.split(" ")[1] for l in text.splitlines() if l.startswith("- ") and l.split(" ")[1] in cat["props"]}
    assert full == {"battery", "wire", "lightbulb"}
    others = next(l for l in text.splitlines() if l.startswith("OTHER PROPS"))
    assert "car" in others and "battery" not in others.split(": ", 1)[1].split(", ")
    assert "ACTIONS" in text and "DIALS: " in text and "ENVIRONMENTS" in text
    assert CT.catalog_text(cat, None) == CT.catalog_text(cat)       # None: every prop, as before
    assert "OTHER PROPS" not in CT.catalog_text(cat)


def test_every_prop_line_carries_its_inside_tag():
    cat = CT.load_catalog()
    lines = {l.split(" ")[1]: l for l in CT.catalog_text(cat).splitlines() if l.startswith("- ")}
    for name in cat["props"]:
        assert re.search(r"inside: (see-through|cutaway|solid|open)", lines[name]), name
    assert "cutaway: cut face shows chamber" in lines["magma_chamber"]
    assert "see-through" in lines["lightbulb"] and "solid" in lines["car"]
