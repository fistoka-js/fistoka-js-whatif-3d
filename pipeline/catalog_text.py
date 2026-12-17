"""Compact text version of kit/catalog.json for the LLM prompt that writes show.json.

kit/catalog.json is generated from the kit's code (tools/catalog.mjs) and is too long for a
prompt. catalog_text() turns it into short lines: one per prop, one per
environment, one per action, plus slots, camera options and colour names. Given a list of
props, it writes the full line only for those (the props the storyboard chose).
menu_text() is the menu for the storyboard call: the props grouped under kit headings (KITS),
one line per prop (kinds, number params with ranges, floats / STAGE-SPACE flag, summary), plus
the environments. Still ONE storyboard call; the kits only make the menu easier to scan.

Run `python -m pipeline.catalog_text` to print the full text and the menu sizes.
"""
import json
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
CATALOG_PATH = REPO / "kit" / "catalog.json"

# Which environments have a ground that non-floating props stand on. catalog.json does not
# carry this flag (it lives in each kit/envs/<name>.js meta as `ground`), so it is copied here.
# tests/py/test_catalog_text.py fails when an environment is added and is missing from this table.
ENV_GROUND = {
    "space": "no ground: everything floats",
    "studio": "ground (floor), unless floor: false",
    "sky": "ground (grass/ocean/desert/ice), unless ground: \"none\"",
    "underwater": "ground (seabed), unless seabed: false",
    "micro": "no ground: everything floats",
    "lab": "ground (grid floor)",
    "planet_surface": "ground (the planet's surface)",
    "desert": "ground (sand dunes)",
    "arctic": "ground (snow and ice)",
    "street": "ground (road and pavement)",
    "forest": "ground (leaf-litter forest floor)",
    "beach": "ground (sand; the sea is behind the props)",
    "cave": "ground (rock floor)",
    "mountains": "ground (rocky mountain slope)",
    "ocean": "ground (props sit on the sea surface; the water is opaque)",
    "riverside": "ground (grassy river bank with the river behind the props; spot: river = the water surface mid-river)",
}

# Prop kits: the storyboard menu prints the props grouped under these headings. catalog.json has no
# category, so it is kept here by hand. EVERY catalogue prop is in exactly one kit: when you add a prop,
# add it to the right kit below (tests/py/test_catalog_text.py fails otherwise).
KITS = {
    "space": "planet sun black_hole asteroid comet rocket satellite galaxy crater",
    "weather and earth": "cloud rain lightning tornado rainbow hail hailstone round_hail round_hailstone snowflake wind haze mountain "
                         "volcano magma_chamber rock terrain iceberg island",
    "water and ocean": "ocean_surface river river_mouth waterfall puddle water_drop glass_of_water ship submarine fish shark "
                       "whale coral octopus octopus_swim sea_cutaway",
    "plants and food": "tree flower leaf seed_sprout mushroom apple bread_loaf egg popcorn marshmallow crop_field cactus",
    "animals": "chameleon bird dinosaur cat dog bee ant spider butterfly snake frog elephant penguin owl mouse "
               "bat cow turtle",
    "human body": "person crowd brain heart eye skeleton_bone tooth lungs stomach kidney neuron muscle skin_layers "
                  "hand ear nose blood_cell",
    "micro and chemistry": "virus cell dna bacteria atom molecule lattice crystal salt_crystal ice_cube bubble "
                           "bubble_dome bubble_cluster beaker test_tube flame_burner",
    "physics and energy": "magnet wave light_wave mirror lens prism pendulum spring sound_wave_speaker tuning_fork "
                          "pipe_flow steam_plume fire sparks lightbulb battery wire tuner thermometer bullet",
    "tech and machines": "car plane gear phone laptop computer_chip bomb_blast hair_dryer telescope solar_panel wind_turbine microscope hot_air_balloon",
    "everyday objects": "clock coin_stack scale_balance toothpaste_tube candle hammer magnifying_glass",
    "kitchen and home": "stove cooking_pot frying_pan kettle refrigerator table chair",
    "buildings and places": "city house bridge roman_arch pantheon_dome harbor_pier concrete_cross_section road tent ice_glaze",
    "diagrams and effects": "ball box arrow beam ring particles bars gauge layer_stack shield_dome debris",
}
KITS = {k: v.split() for k, v in KITS.items()}


# Easing names, listed once in the text instead of on every action that has an "ease" field.
EASES = ["in_out", "out", "in", "linear", "back", "bounce", "elastic"]


def load_catalog(path=CATALOG_PATH):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def _num(v):
    """1.0 -> '1', 0.25 -> '0.25'."""
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v)


def _param(name, spec):
    """One prop/env param in short form, e.g. 'look=earth|moon', 'turn -1..1', 'color'."""
    t = spec.get("type")
    if t == "enum":
        return f"{name}=" + "|".join(spec["values"])
    if name == "seed":
        return "seed"                    # which random variant; the range does not matter
    if t in ("number", "int"):
        if "min" in spec and "max" in spec:
            return f"{name} {_num(spec['min'])}..{_num(spec['max'])}"
        return f"{name} (number)"
    if t == "bool":
        return f"{name}:bool"
    if t == "color":
        return name                      # colour fields are obvious from the name; see COLOURS
    if t == "point":
        return f"{name}=point"
    if t == "list":
        of = spec.get("of", {}).get("type", "value")
        return f"{name}=[{of}s, {spec.get('min', 1)}-{spec.get('max', '')}]"
    return f"{name} ({t})"


def _summary(p):
    """The prop summary without its 'Animate "x" ...' sentences, which repeat the anim list."""
    text = p["summary"]
    if p.get("animatable"):
        # A sentence ends at ". " before a capital letter, or at the very end ("0..1" is not an end).
        text = re.sub(r'\s*Animate .*?(?:\.(?=\s+[A-Z])|\.$)', "", text).strip()
    return text


def prop_line(name, p):
    flags = []
    if p.get("stageSpace"):
        flags.append("STAGE-SPACE")
    elif p.get("floats"):
        flags.append("floats" if not p.get("floatsNote") else p["floatsNote"])
    params = ", ".join(_param(k, v) for k, v in p.get("params", {}).items())
    anim = ", ".join(f"{k} {_num(a['min'])}..{_num(a['max'])} [starts {_num(a['default'])}]"
                     for k, a in p.get("animatable", {}).items())
    head = name + (" [" + ", ".join(flags) + "]" if flags else "")
    out = f"- {head} ({params})"
    if anim:
        out += f" anim: {anim}"
    out += f" -- {_summary(p)}"
    out += f" inside: {p['inside']}." if p.get("inside") else ""
    return out + (f" notes: {p['notes']}" if p.get("notes") else "")


def menu_line(name, p):
    """The menu line: name, floats / STAGE-SPACE flag, kinds and switches (enum and on/off params), number
    params with their range, what can change, what it is, and the inside tag without its placement detail
    (that stays in prop_line)."""
    flag = " [STAGE-SPACE]" if p.get("stageSpace") else (" [" + (p.get("floatsNote") or "floats") + "]" if p.get("floats") else "")
    kinds = ", ".join(_param(k, v) for k, v in p.get("params", {}).items()
                      if v.get("type") in ("enum", "bool", "number", "int") and k != "seed")
    anim = ", ".join(p.get("animatable", {}))
    out = f"- {name}{flag}" + (f" ({kinds})" if kinds else "") + (f" anim: {anim}" if anim else "")
    out += f" -- {_summary(p)}"
    return out + (f" inside: {p['inside'].split(':')[0]}." if p.get("inside") else "")


def env_line(name, e):
    params = ", ".join(_param(k, v) for k, v in e.get("params", {}).items())
    ground = ENV_GROUND.get(name, "UNKNOWN ground")
    dial = f" [can follow a dial (dialParams): {', '.join(e['dialParams'])}]" if e.get("dialParams") else ""
    notes = f" notes: {e['notes']}" if e.get("notes") else ""
    return f"- {name} ({params}) [{ground}]{dial} -- {e['summary']}{notes}"


def dial_key_line(name, spec):
    """One field of a dial key, with its doc (the dial fields are few, so the doc is worth its words)."""
    return f"{_field(name, spec)}: {spec.get('doc', '')}"


def _field(name, spec):
    """One action field: name, short type, (req) or default."""
    t = spec.get("type")
    if t == "enum" and spec["values"] == EASES:
        s = f"{name}=EASE"
    elif t == "enum":
        s = f"{name}=" + "|".join(spec["values"])
    elif t in ("number", "int") and "min" in spec and "max" in spec:
        s = f"{name} {_num(spec['min'])}..{_num(spec['max'])}"
    elif t == "list":
        s = f"{name}=[{spec.get('of', {}).get('type', 'value')}...]"
    else:
        s = f"{name}:{t}"
    if spec.get("required"):
        s += " (required)"
    elif "default" in spec and t != "enum":
        s += f" (default {json.dumps(spec['default'])})"
    elif t == "enum" and "default" in spec:
        s += f" (default {spec['default']})"
    return s


def action_line(name, a):
    prop = {"required": "prop", "optional": "prop optional", "none": "no prop"}[a["prop"]]
    over = f", over={_num(a['over'])}s" if "over" in a else ", no over"
    fields = "; ".join(_field(k, v) for k, v in a.get("fields", {}).items())
    return f"- {name} [{prop}{over}] {fields} -- {a['doc']}"


_STOP = {"about", "after", "their", "there", "which", "would", "could", "other", "these", "those", "where", "while", "being", "every", "under", "above", "inside", "around", "between", "through"}


def _stem(w):
    return w[:-1] if w.endswith("s") and len(w) > 4 else w


def props_for_text(cat, text):
    """Prop names (catalogue order) whose name parts or summary words appear in text (a topic and script).
    Summary words under 5 letters and common filler words are ignored, so a prop is not pulled in by "the" or
    "with". Plural 's' is dropped on both sides. Used when there is no storyboard, to bound the prop list."""
    have = {_stem(w) for w in re.findall(r"[a-z]+", (text or "").lower())}
    out = []
    for n, p in cat["props"].items():
        words = {_stem(w) for w in n.split("_") if len(w) > 2}
        words |= {_stem(w) for w in re.findall(r"[a-z]+", _summary(p).lower()) if len(w) >= 5 and w not in _STOP}
        if words & have:
            out.append(n)
    return out


def catalog_text(cat=None, props=None):
    """The whole compact catalogue as one string. props: the prop names to give in full (None = all); every
    other prop is then listed by name only, so the writer still knows it exists."""
    cat = cat or load_catalog()
    lines = ["PROPS (name [floats/STAGE-SPACE] (params) anim: animatable params for the \"set\" action -- what it is)"]
    lines += [prop_line(n, p) for n, p in cat["props"].items() if props is None or n in props]
    others = [n for n in cat["props"] if props is not None and n not in props]
    if others:
        lines += ["OTHER PROPS (names only; their full line comes when a show uses them): " + ", ".join(others)]
    lines += ["", "ENVIRONMENTS (name (params) [ground or not] -- what it is)"]
    lines += [env_line(n, e) for n, e in cat["envs"].items()]
    lines += ["", "ACTIONS [needs a prop or not, default \"over\" seconds] fields -- what it does. Every action has \"at\" (anchor) and \"do\". \"over\" (seconds) is allowed only where a default is listed."]
    lines += [action_line(n, a) for n, a in cat["actions"].items()]
    lines += ["EASE = " + "|".join(EASES)]
    slots = ", ".join(f"{k} [{', '.join(_num(x) for x in v)}]" for k, v in cat["slots"].items())
    lines += ["", f"SLOTS (for \"at\", \"to\", \"from\", \"place\"; or give [x, y, z]): {slots}"]
    cam = cat["camera"]
    lines += ["", "CAMERA fields:"]
    for k, spec in cam.items():
        if spec.get("options"):
            opts = "; ".join(f"{o} = {d}" for o, d in spec["options"].items())
            lines.append(f"- {k}: {opts} (default {spec.get('default')})")
        else:
            lines.append(f"- {_field(k, spec)} -- {spec.get('doc', '')}")
    lines += ["", "TRANSITIONS: " + "; ".join(f"{k} = {v}" for k, v in cat["transitions"].items())]
    # Dials, bindings and continuing shots: the texts come from kit/catalog.json (tools/catalog.mjs),
    # which follow docs/SPEC.md sections 12 and 13, so the prompt never paraphrases the contract.
    if cat.get("dials"):
        lines += ["", f"DIALS: {cat['dials']}"]
        lines += ["Dial key fields: " + "; ".join(dial_key_line(k, v) for k, v in cat.get("dialKeyFields", {}).items())]
    if cat.get("bindings"):
        lines += [f"BINDINGS: {cat['bindings']}"]
    if cat.get("continue"):
        lines += [f"CONTINUE (scenes): {cat['continue']}"]
    lines += ["", "COLOURS: any #rrggbb, or a name: " + ", ".join(cat["colors"])
              + " (accent = the channel's yellow)"]
    pf = ", ".join(_field(k, v) for k, v in cat["propFields"].items())
    lines += ["", f"EVERY PLACED PROP has: {pf}. {cat['stageSpaceNote']}"]
    # The writer must not use {time} (show_system.md says so); hand-made shows still may, so the kit text keeps it.
    lines += [f"ANCHORS: {cat['anchors'].replace(' | {time}', '')}"]
    return "\n".join(lines) + "\n"


def menu_text(cat=None):
    """The storyboard call's menu: props under kit headings, then the full environment lines. Colours and
    notes are left to the show call, which gets them for the chosen props only. A prop missing from KITS
    still shows, under 'other' (the test fails so it gets a kit)."""
    cat = cat or load_catalog()
    props = cat["props"]
    kits = dict(KITS)
    kits["other (add to KITS)"] = [n for n in props if all(n not in v for v in KITS.values())]
    lines = []
    for kit, names in kits.items():
        names = [n for n in names if n in props]
        if names:
            lines += [f"KIT {kit}:"] + [menu_line(n, props[n]) for n in names]
    lines += ["", "ENVIRONMENTS (name (params) [ground or not] -- what it is)"]
    lines += [env_line(n, e) for n, e in cat["envs"].items()]
    return "\n".join(lines) + "\n"


def main():
    text = catalog_text()
    sys.stdout.reconfigure(encoding="utf-8")
    print(text)
    cat = load_catalog()
    menu = menu_text(cat)
    per_prop = sum(len(menu_line(n, p)) + 1 for n, p in cat["props"].items()) // len(cat["props"])
    print(f"[{len(text)} characters, about {len(text) // 4} tokens; storyboard menu {len(menu)} characters, "
          f"about {len(menu) // 4} tokens, {per_prop} characters per prop line, {len(cat['props'])} props in "
          f"{len(KITS)} kits: " + ", ".join(f"{k} {len(v)}" for k, v in KITS.items()) + "]", file=sys.stderr)


if __name__ == "__main__":
    main()
