r"""Two or three videos at once in this project folder, each made by its own engine (pipeline/engine.py).

    .\.venv\Scripts\python.exe -m pipeline.together "<topic 1>" "<topic 2>" ["<topic 3>"]

Run the same command again to go on after a stop: each engine goes on where it stopped, a finished video only says DONE.
Each video starts once the one before it has saved its ending type, or has stopped, so no two pick the same ending.
If one stops, the others go on. Every line on screen starts with the name of its video, and at the end there is one
result line per video. Exit code 0 only when all of them are done. Ending this window or this process ends all of them.
"""
import json
import os
import subprocess
import sys
import threading
import time

from .engine import (ATTENTION, BUSY, CHANGED, FAILED, LIMIT, MEMORY, OK, REPO, SIGNED_OUT, USAGE, end_children_with_me,
                     make_slug)

MEANING = {OK: "done", FAILED: "something failed", USAGE: "wrong use of the command",
           MEMORY: "too little free memory, or Claude saw no picture of its scene (its message above says which)",
           SIGNED_OUT: "Claude is not signed in", LIMIT: "plan limit reached", CHANGED: "a file changed that should not have",
           ATTENTION: "a person must look at the video", BUSY: "already running"}


def start_engine(cmd):
    env = {**os.environ, "PYTHONIOENCODING": "utf-8"}
    return subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8", errors="replace",
                            env=env, cwd=REPO)


def picked(repo, slug):
    """Has this show saved its ending type? While the script is done again, the old type is still there but does not count."""
    try:
        return "script" in json.loads((repo / "shows" / slug / "out/engine.json").read_text(encoding="utf-8")).get("done", [])
    except (OSError, ValueError):
        return False


def relay(slug, stream):
    for line in stream:
        sys.stdout.write(f"[{slug}] {line.rstrip()}\n")     # one write per line, so lines of two videos never mix
        sys.stdout.flush()


def main(argv, start=start_engine, repo=REPO, wait=time.sleep):
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    topics = [t.strip() for t in argv]
    if any(t.startswith("-") for t in topics):
        print("This command takes only topics. Options such as --accept-changes or --from-step belong to the command of "
              "that one video:\n  .\\.venv\\Scripts\\python.exe -m pipeline.engine \"<topic>\" --from-step ...\n"
              "Run it once the other videos have ended: until then, one of them may still pick the same ending type.", file=sys.stderr)
        return USAGE
    if not 2 <= len(topics) <= 3 or not all(topics):
        print("Give two or three topics, each in quotes:\n  .\\.venv\\Scripts\\python.exe -m pipeline.together "
              "\"<topic 1>\" \"<topic 2>\" [\"<topic 3>\"]", file=sys.stderr)
        return USAGE
    slugs = [make_slug(t) for t in topics]
    if len(set(slugs)) < len(slugs):
        print(f"Two topics give the same show name ({', '.join(slugs)}). Word them differently. Nothing was started.",
              file=sys.stderr)
        return USAGE
    runs = {}
    try:
        for topic, slug in zip(topics, slugs):
            siblings = ",".join(s for s in slugs if s != slug)
            p = start([sys.executable, "-u", "-m", "pipeline.engine", topic, "--slug", slug, "--siblings", siblings])
            reader = threading.Thread(target=relay, args=(slug, p.stdout), daemon=True)
            reader.start()
            runs[slug] = p, reader
            while p.poll() is None and not picked(repo, slug):
                wait(5)
        for p, reader in runs.values():
            p.wait()
            reader.join()
    except KeyboardInterrupt:       # Ctrl+C reaches every engine too: let them stop by themselves
        print("\nStopped by you. The videos are stopping too. Run the same command again to go on.", file=sys.stderr)
        for p, reader in runs.values():
            p.wait()
            reader.join()
    codes = {slug: runs[slug][0].returncode if slug in runs else None for slug in slugs}
    print()
    for slug, code in codes.items():
        print(f"{slug}: " + ("not started" if code is None else f"exit {code}, {MEANING.get(code, 'unknown')}"))
    return OK if all(c == OK for c in codes.values()) else FAILED


if __name__ == "__main__":
    end_children_with_me()
    sys.exit(main(sys.argv[1:]))
