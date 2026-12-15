"""List the props the writer wanted but the catalogue does not have, as build briefs for the prop-factory swarm.

Reads shows/<slug>/NEEDS-PROPS.md (central gaps) and shows/<slug>/writer.json "props_wanted" (non-central gaps),
drops names already in kit/catalog.json, merges the same prop across shows, prints a JSON object:
{"build": [{"name": "snake_case", "what": "one paragraph build brief"}],
 "existing": [{"name": ..., "existing": ["catalogue props the request names"], "what": "extend or reuse, do not build new"}]}.
A request whose wording names a catalogue prop goes under "existing". Never calls a model, never starts a build.

Run: .\\.venv\\Scripts\\python.exe tools\\props_wanted.py [show folder ...]   (no folders = every shows/*/)
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NONE = "(the planner did not say)"
NO_NAME = "(the model did not say)"
NO_MECH = "(the model did not describe it)"
S0_FILLER = "(the whole script: the stop came before the storyboard)"  # writer.py puts this in as sentence 0
FIELDS = {"must look like": "look", "params it needs": "params", "must be able to change": "change",
          "stands for": "stands_for"}


CANNOT = re.compile(r"\b(?:only|cannot|can't|can not|none of|not able|unable|no existing)\b", re.I)
FILLER = {"a", "an", "the", "that", "can", "with", "which", "whose", "is", "are", "be", "of", "to", "and", "or", "its", "into"}


def snake(text, limit=40, max_words=3):
    """'a hull that sinks' -> 'hull_sinks'. Filler words dropped, at most 3 words, within the catalogue's 40-char id limit."""
    words = re.sub(r"[^a-z0-9]+", " ", text.lower()).split()
    words = ([w for w in words if w not in FILLER] or words)[:max_words]
    out = ""
    for w in words:
        if len(out) + len(w) + (1 if out else 0) > limit:
            break
        out += ("_" if out else "") + w
    return out or "_".join(words)[:limit]


def sections(text):
    """Split markdown into {heading: body lines} for '## ' headings, keeping '### ' ones as their own keys."""
    out, key = {}, None
    for line in text.splitlines():
        m = re.match(r"(#{2,3}) (.*)", line)
        if m:
            key = (len(m.group(1)), m.group(2).strip())
            out[key] = []
        elif key:
            out[key].append(line)
    return out


def read_needs(path):
    """-> (topic, [{missing, look, params, change, sentences}]) from one NEEDS-PROPS.md."""
    text = path.read_text(encoding="utf-8")
    m = re.match(r"# Needs props: (.*)", text)
    topic = m.group(1).strip() if m else ""
    secs = sections(text)
    mech = " ".join(s.strip() for s in secs.get((2, "The mechanism prop that is needed"), []) if s.strip())
    missing = [l[2:].strip() for l in secs.get((2, "Missing"), []) if l.startswith("- ")]
    plans = {k[1].lower(): v for k, v in secs.items() if k[0] == 3}
    items = []
    for name in missing:
        if not name or name == NO_NAME:
            continue
        it = {"missing": name, "look": [], "params": [], "change": [], "stands_for": [], "sentences": []}
        for line in plans.get(name.lower(), []):
            sm = re.match(r"  - (S\d+: .*)", line)
            if sm:
                if sm.group(1) != "S0: " + S0_FILLER:
                    it["sentences"].append(sm.group(1))
                continue
            fm = re.match(r"- ([^:]+): (.*)", line)
            if fm and FIELDS.get(fm.group(1).lower()) and fm.group(2).strip() != NONE:
                it[FIELDS[fm.group(1).lower()]].append(fm.group(2).strip())
        items.append(it)
    # older file with no build plan: the mechanism text is the design, but it covers all the missing parts together
    if mech and mech != NO_MECH:
        bare = [it for it in items if not plans.get(it["missing"].lower())]
        if len(bare) > 1:  # the file lists these as parts of ONE mechanism prop: ask for it once, named after its first clause
            parts = [it["missing"] for it in bare]
            one = {"missing": re.split(r"[,.;:]", mech)[0], "parts": parts, "params": [], "change": [], "sentences": [],
                   "look": [f"{mech} (One prop must cover all of these parts: {'; '.join(parts)}.)"]}
            items = [it for it in items if plans.get(it["missing"].lower())] + [one]
        elif bare:
            bare[0]["look"].append(mech)
    return topic, items


def read_writer(path):
    d = json.loads(path.read_text(encoding="utf-8"))
    wanted = d.get("props_wanted") or [] if isinstance(d, dict) else None
    if not isinstance(wanted, list) or not all(isinstance(p, dict) for p in wanted):
        raise ValueError('expected an object whose "props_wanted" is a list of objects')
    beats = d.get("beats") if isinstance(d.get("beats"), list) else []
    items = []
    for p in wanted:
        miss = str(p.get("missing") or "").strip()
        if not miss:
            continue
        stand = str(p.get("stand_in") or "").strip()
        stand = "" if stand.lower() == "none" else stand
        n = p.get("sentence")
        s = (f"S{n}: " + (f"drawn as {stand} for now" if stand else "no stand-in yet")) if n else ""
        beat = beats[n - 1] if isinstance(n, int) and not isinstance(n, bool) and 0 < n <= len(beats) else None
        if isinstance(beat, dict) and beat.get("sentence"):  # beats are numbered from 1, like S<n>
            s += f' The sentence says: "{beat["sentence"]}"'
            extra = [f"{k}: {beat[k]}" for k in ("subject", "change") if beat.get(k)]
            s += f" ({'; '.join(extra)})" if extra else ""
        items.append({"missing": miss, "look": [], "params": [], "change": [], "sentences": [s] if s else []})
    return str(d.get("topic") or ""), items


def collect(folders, catalog_path=None, problems=None):
    """problems: optional list; gets one plain sentence per folder or file that could not be read (that one is skipped)."""
    problems = [] if problems is None else problems
    catalog_path = Path(catalog_path or ROOT / "kit" / "catalog.json")
    have = set(json.loads(catalog_path.read_text(encoding="utf-8"))["props"])
    merged = {}
    for folder in sorted(Path(f) for f in folders):
        if not folder.is_dir():
            problems.append(f"{folder}: no such folder")
            continue
        for fname, reader in (("NEEDS-PROPS.md", read_needs), ("writer.json", read_writer)):
            if (folder / fname).is_file():
                try:
                    topic, items = reader(folder / fname)
                except (OSError, ValueError) as e:
                    problems.append(f"{folder / fname}: could not read it ({type(e).__name__}: {e}); skipped")
                    continue
                for it in items:
                    name = snake(it["missing"])
                    if not name or name in have:
                        continue
                    m = merged.setdefault(name, {"asks": [], "shows": {}})
                    for ask in it.get("parts", [it["missing"]]):
                        if ask not in m["asks"]:
                            m["asks"].append(ask)
                    s = m["shows"].setdefault(folder.name, {"topic": topic, "look": [], "params": [], "change": [],
                                                            "stands_for": [], "sentences": []})
                    for k in ("look", "params", "change", "stands_for", "sentences"):
                        s[k] += [v for v in it.get(k, []) if v not in s[k]]
    out = []
    for n, m in sorted(merged.items()):
        old = names_in(" ".join(m["asks"]), have)
        # the file's own text says the prop cannot do it ("the existing beam only runs straight"): that is a real build
        say = [x for s in m["shows"].values() for k in ("look", "params", "change") for t in s[k] for x in re.split(r"(?<=[.;!?])\s", t)]
        no = [x for x in say if CANNOT.search(x)]
        old = [o for o in old if not any(names_in(x, [o]) for x in no)]
        out.append({"name": n, "existing": old, "what": brief(n, m, old)} if old else {"name": n, "what": brief(n, m)})
    return out


def names_in(text, have):
    """Catalogue props named in text: '_' read as a space, whole words, plural forms too ('hair dryers', 'bodies')."""
    t = " " + " ".join(re.sub(r"[^a-z0-9]+", " ", text.lower()).split()) + " "
    found = []
    for n in sorted(have):
        w = re.escape(n.replace("_", " "))
        alt = w + "(?:s|es)?" + (f"|{w[:-1]}ies" if w.endswith("y") else "")
        if re.search(f"(?<! or)(?<! and) (?:{alt}) ", t):  # 'ray or wave' offers wave as an alternative, it does not ask for it
            found.append(n)
    return found


def brief(name, m, existing=()):
    asked = " (asked for as: " + "; ".join(f'"{a}"' for a in m["asks"]) + ")."
    parts = [f"Build the prop '{name}' for the 3D prop kit" + asked] if not existing else [
        f"Do NOT build '{name}' as a new prop" + asked + f" The catalogue already has: {', '.join(existing)}. "
        "Reuse it as it is, or extend it (a new param or action) only if it cannot do what is asked."]
    for slug, s in m["shows"].items():
        t = f"Wanted by show {slug}" + (f' (topic: "{s["topic"]}")' if s["topic"] else "") + "."
        for label, key in (("It must look like", "look"), ("Params it needs", "params"), ("It must be able to change", "change"),
                           ("It stands for", "stands_for")):
            text = " ".join(s[key])
            if text and not (key == "change" and text == " ".join(s["look"])):  # the plan often repeats the look text
                t += f" {label}: {text}"
                t = t if t.endswith(".") else t + "."
        if s["sentences"]:
            t += " Script sentences that need it: " + "; ".join(s["sentences"]) + "."
        parts.append(t)
    return " ".join(parts)


def main(argv):
    folders = [Path(a) for a in argv] or sorted(p for p in (ROOT / "shows").glob("*") if p.is_dir())
    problems = []
    found = collect(folders, problems=problems)
    out = {"build": [e for e in found if "existing" not in e], "existing": [e for e in found if "existing" in e]}
    print(json.dumps(out, indent=2, ensure_ascii=False))
    for p in problems:
        print("props_wanted: " + p, file=sys.stderr)
    return 1 if problems else 0  # the list is still printed, but a non-zero exit says it may be incomplete


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
