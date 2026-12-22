"""tools/custom/revoice.py: timing.txt has one line per sentence, whatever line breaks script.txt has."""
import json
import runpy
import subprocess
import sys
from pathlib import Path

TOOL = Path(__file__).resolve().parents[2] / "tools" / "custom" / "revoice.py"


def test_a_line_break_inside_a_sentence_stays_out_of_timing(tmp_path, monkeypatch):
    show = tmp_path / "shows" / "x-custom"
    show.mkdir(parents=True)
    (show / "script.txt").write_text("Cats purr\nall day. They\r\nlike it.\n", encoding="utf-8", newline="")
    words = [{"text": w, "start": i, "end": i + .5} for i, w in enumerate("Cats purr all day. They like it.".split())]
    (show / "words.json").write_text(json.dumps(words), encoding="utf-8")
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(sys, "argv", ["revoice.py", "x-custom"])
    monkeypatch.setattr(subprocess, "run", lambda *a, **k: subprocess.CompletedProcess(a, 0, "", ""))   # no recording
    runpy.run_path(str(TOOL))
    assert (show / "timing.txt").read_text(encoding="utf-8").splitlines() == [
        "0.00-3.50 Cats purr all day.", "4.00-6.50 They like it."]
