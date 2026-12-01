"""Background music choice. Mood list and scoring follow the Pexels repo's verticals/music.py."""
import csv
import hashlib
import json
import math
from pathlib import Path

import yaml

# The moods a script can ask for (the script reply's "music_mood").
VIDEO_MOODS = ("cosmic", "mysterious", "hopeful", "quirky")
VIDEO_MOOD_BONUS = 10


def clean_mood(value):
    """The mood in lowercase if it is one of VIDEO_MOODS, else None."""
    mood = value.strip().lower() if isinstance(value, str) else None
    return mood if mood in VIDEO_MOODS else None


def usable_tracks(music_dir):
    """{file name: {"path", "tags", "start_at"}} for tracks that have a LEDGER.csv row, a file on disk and a
    tracks.yaml entry that is not unusable. A missing or unreadable ledger or tracks.yaml gives {}."""
    music_dir = Path(music_dir)
    try:
        with open(music_dir / "LEDGER.csv", encoding="utf-8-sig", newline="") as f:
            listed = [(row.get("file") or "").strip() for row in csv.DictReader(f)]
        data = yaml.safe_load((music_dir / "tracks.yaml").read_text(encoding="utf-8"))
    except (OSError, ValueError, csv.Error, yaml.YAMLError):
        return {}
    out = {}
    for name in listed:
        entry = data.get(name) if isinstance(data, dict) else None
        path = music_dir / name
        if not isinstance(entry, dict) or entry.get("unusable") or not path.is_file():
            continue
        start = entry.get("start_at", 0)
        if not isinstance(start, (int, float)) or not math.isfinite(start) or start < 0:
            continue
        tags = entry.get("tags")
        out[name] = {"path": path, "start_at": float(start),
                     "tags": {str(t).strip().lower() for t in tags} if isinstance(tags, list) else set()}
    return out


def pick_music(slug, music_dir, mood=None, last=None, keep=None):
    """The chosen track (a usable_tracks value) or None. keep: this show's earlier track, reused while usable.
    Otherwise: not the last used track (unless it is the only one), mood match first, tie broken by the slug."""
    tracks = usable_tracks(music_dir)
    if keep in tracks:
        return tracks[keep]
    names = sorted(n for n in tracks if n != last) or sorted(tracks)
    if not names:
        return None
    mood = clean_mood(mood)
    scores = {n: VIDEO_MOOD_BONUS if mood in tracks[n]["tags"] else 0 for n in names}
    best = [n for n in names if scores[n] == max(scores.values())]
    return tracks[best[int(hashlib.sha1(slug.encode()).hexdigest(), 16) % len(best)]]


def read_track(record):
    """The "track" name saved in a small JSON file, or None."""
    try:
        name = json.loads(Path(record).read_text(encoding="utf-8")).get("track")
    except (OSError, ValueError, AttributeError):
        return None
    return name if isinstance(name, str) else None


def write_track(record, name):
    Path(record).parent.mkdir(parents=True, exist_ok=True)
    Path(record).write_text(json.dumps({"track": name}) + "\n", encoding="utf-8")
