r"""One command that makes one custom-scene video, from topic to finished file with sound.

    .\.venv\Scripts\python.exe -m pipeline.engine "<topic>" [--slug NAME-custom] [--from-step NAME] [--accept-changes] [--dry-run]
    .\.venv\Scripts\python.exe -m pipeline.engine --status NAME-custom

Run the same command again to go on after a stop. --from-step does NAME and everything after it again; every step before
NAME must have finished. The writing, building and reviewing steps are headless Claude runs on the owner's plan;
Python does the rest and checks after every Claude run that only the files of that step changed. If others changed, the
engine stops until --accept-changes. If a file that a finished step relied on changed, it goes back to that step. Before
every look at the video, the mix and DONE it checks that the video was made from the files as they are now.
--siblings names the shows being made at the same time (pipeline.together sets it): changes in their folders are theirs,
not strangers, and their ending types are not offered. Without it, those of this show's last run still count.

Exit codes: 0 done, 1 something failed, 2 wrong use of the command, 3 too little free memory (also when Claude worked on
the scene without seeing a picture: that is the usual reason), 4 Claude is not signed in, 5 plan limit reached, 6 a file
changed that should not have, 7 a person must look at the video, 8 already running.
"""
import argparse
import ctypes
import fnmatch
import hashlib
import importlib.util
import json
import msvcrt
import os
import re
import shutil
import subprocess
import sys
import time
import traceback
from itertools import accumulate
from pathlib import Path

# Checked before the imports below, so another Python gets advice and not a traceback.
missing = [m for m in ("yaml", "numpy", "edge_tts") if not importlib.util.find_spec(m)]
if missing:
    sys.exit(f"This Python ({sys.executable}) lacks: {', '.join(missing)}. In the project folder, run it with the project's own "
             "Python:\n  .\\.venv\\Scripts\\python.exe -m pipeline.engine \"<topic>\"")

from . import audio_util, music
from .queue import MAX_SLUG, slugify
from .voice import sentences as split_sentences

REPO = Path(__file__).resolve().parents[1]
PROMPTS = Path(__file__).resolve().parent / "prompts" / "engine"

# step: (model, most it may spend in estimated dollars, most minutes). Budgets: about twice the dearest run in
# docs/CUSTOM-SCENES.md. "shorten" runs only inside the voice step.
SETTINGS = {
    "script": ("opus", 4, 45),
    "factcheck": ("opus", 3, 45),
    "shorten": ("opus", 2, 20),
    "build": ("opus", 17, 240),
    "review": ("sonnet", 2, 40),
    "fix": ("opus", 16, 180),
    "lastcheck": ("sonnet", 2, 40),
    "polish": ("opus", 10, 150),
    "finallook": ("sonnet", 2, 30),
}
STEPS = {
    "script": "write the script",
    "factcheck": "check every fact",
    "voice": "record the voice",
    "build": "build the 3D scene",
    "render": "check and render the video",
    "review": "full review",
    "fix": "fix what the review found",
    "render-fix": "check and render again",
    "lastcheck": "last check",
    "polish": "final polish",
    "render-polish": "check and render again",
    "finallook": "final look at 24 pictures",
    "mix": "add voice, music and sounds",
}
ORDER = list(STEPS)
RENDERS = ("render", "render-fix", "render-polish")
SKIP_IF_CLEAR = {"fix": "review", "render-fix": "review", "polish": "lastcheck", "render-polish": "lastcheck"}
TEXTS = ("script.txt", "SOURCES.md", "direction.md")
# What a Claude step may change inside the show folder. A step not listed may change nothing.
OWNS = {**dict.fromkeys(("script", "factcheck", "shorten"), TEXTS),
        **dict.fromkeys(("build", "fix", "polish"), ("scene/*", "out/*"))}
# The first step that relies on these files. When one changes later, that step and all after it are done again.
INPUTS = {"factcheck": TEXTS, "voice": ("voice.mp3", "words.json", "timing.txt"),
          "render": ("scene/**/*", "words.json")}
MAIN = {"script": "script.txt", "build": "scene/scene.js"}      # the file that shows whether a redo has begun
# What their prompt says about files that are already there. "begun": a redo that was cut off after it changed the main file.
EXISTING = {
    "script": {
        "unfinished": "If these files already exist, they come from an earlier unfinished run. Check them, then complete or "
                      "replace them.",
        "redo": "This is a redo that the owner asked for: write a new script and a new direction. Older files may exist. Read "
                "them if useful, but write all three files anew.",
        "redo begun": "The owner asked for a new script and a new direction. That redo was begun and cut off: `script.txt` is "
                      "already the new version, the other two files may still be the old ones. Go on with the new version, not "
                      "the old one: check and complete it, and make the other two files fit it.",
    },
    "build": {
        "unfinished": "If `scene.js` already exists, it comes from an earlier unfinished run: look at stills of it and go on "
                      "from there.",
        "redo": "This is a redo that the owner asked for: build a new scene. An older `scene.js` may exist. Read it if useful, "
                "but do not just continue or keep it.",
        "redo begun": "The owner asked for a new scene. That redo was begun and cut off: `scene.js` is already the new version, "
                      "other files in the scene folder may still be old. Look at stills and go on with the new version, not the "
                      "old one. Check every shot against the words and times as they are now.",
        "changed": "The script or its timing may have changed since the last scene was built. Look at stills of the old "
                   "`scene.js`, keep what still fits the new words and times, and redo the rest.",
        "changed begun": "The script or its timing may have changed since the last scene was built. Making `scene.js` fit was "
                         "begun and cut off. Look at stills, go on from there, and check every shot against the words and times "
                         "as they are now.",
    },
}
NEED_VIDEO = ("review", "lastcheck", "finallook", "mix", None)      # None: all steps are done, only DONE is left to say
WEB = ("script", "factcheck", "build")
DENY = [f"Read(**/{p})" for p in ("client_secret*", "*token*", ".env*", ".verticals/**", "*.key")] + ["Read(~/.verticals/**)"]
RENDERER = "shows/_scene-starter/render.mjs"

TAIL = 2.5              # seconds of picture after the last word
MAX_SECONDS = 60
MAX_SENTENCES = 22      # the renderer's "frames" mode has room for no more
FPS = 30
# The last word must end before this (57.48): the renderer rounds to whole frames, and a later end gives exactly 60 s.
LAST_WORD = int((MAX_SECONDS - TAIL - .5 / FPS) * 100) / 100
MEMORY_TRIES, CRASH_TRIES, MEMORY_WAIT = 3, 3, 60
RENDERER_WAIT = 8       # minutes render.mjs itself waits for its turn at Chrome and for memory in every try, on top of its work
NO_TURN = 4             # render.mjs: another render of this project had Chrome all through that wait
VOICE_TRIES, VOICE_WAIT = 8, 60

OK, FAILED, USAGE, MEMORY, SIGNED_OUT, LIMIT, CHANGED, ATTENTION, BUSY = range(9)

TEXT = {"type": "string", "minLength": 1}
REVIEW_SCHEMA = {
    "type": "object", "required": ["verdict", "findings"], "additionalProperties": False,
    "properties": {
        "verdict": {"enum": ["CLEAR", "PROBLEMS"]},
        "findings": {"type": "array", "items": {
            "type": "object", "required": ["time", "seen", "severity", "fix"], "additionalProperties": False,
            "properties": {"time": TEXT, "seen": TEXT, "severity": {"enum": ["serious", "moderate", "minor"]},
                           "fix": TEXT}}}}}


class Stop(Exception):
    """The run cannot go on. The message is for the owner. `may_skip`: the steps that its advice about --from-step leaves out."""

    def __init__(self, message, code=FAILED, may_skip=()):
        super().__init__(message)
        self.code, self.may_skip = code, may_skip


def child_env():
    """This computer's settings without anything that could make Claude use a paid key or another session."""
    drop = re.compile(r"ANTHROPIC_|CLAUDE_CODE_USE_|CLAUDECODE$|CLAUDE_CODE_SESSION|CLAUDE_CODE_ENTRYPOINT", re.I)
    env = {k: v for k, v in os.environ.items() if not drop.match(k)}
    # A check takes up to 6 minutes, after up to 8 of waiting for memory (RENDERER_WAIT), and a command left in the
    # background would be cut off when the run ends.
    env.update(BASH_DEFAULT_TIMEOUT_MS="900000", BASH_MAX_TIMEOUT_MS="1200000",
               CLAUDE_CODE_DISABLE_BACKGROUND_TASKS="1", PYTHONUTF8="1")
    return env


def run_proc(cmd, stdin="", timeout=600, cwd=REPO):
    """(exit code, output, error output). If it takes too long or we are stopped, end it and everything it started."""
    try:
        p = subprocess.Popen([str(c) for c in cmd], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                             encoding="utf-8", errors="replace", env=child_env(), cwd=cwd)
    except FileNotFoundError:
        raise Stop(f"The program \"{cmd[0]}\" is not installed, or this window cannot find it. Install it, open a new window "
                   "and run the same command again.")
    try:
        out, err = p.communicate(stdin, timeout=timeout)
    except BaseException:
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True)
        raise
    return p.returncode, out, err


def end_children_with_me():
    """Put this process in a Windows job that ends all its members when this process dies, even from the Task Manager.
    Everything started later is born in the same job, so no second Claude can meet a leftover one."""
    k = ctypes.WinDLL("kernel32", use_last_error=True)
    k.CreateJobObjectW.restype = k.GetCurrentProcess.restype = ctypes.c_void_p
    job = ctypes.c_void_p(k.CreateJobObjectW(None, None))       # never closed: Windows closes it when we die
    limits = (ctypes.c_uint32 * 36)()       # JOBOBJECT_EXTENDED_LIMIT_INFORMATION on 64-bit Windows
    limits[4] = 0x2000                      # LimitFlags = KILL_ON_JOB_CLOSE
    if not (job and k.SetInformationJobObject(job, 9, limits, ctypes.sizeof(limits))
            and k.AssignProcessToJobObject(job, ctypes.c_void_p(k.GetCurrentProcess()))):
        sys.exit(f"Windows did not let the engine tie its helpers to itself (error {ctypes.get_last_error()}). Nothing was started.")


def when_free(action):
    """Windows refuses a file that another run is reading or replacing right now (last_track, a sibling, pipeline.together)."""
    for n in range(50):
        try:
            return action()
        except PermissionError:
            if n == 49:
                raise
            time.sleep(.1)


def write_json(path, data):
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
    when_free(lambda: os.replace(tmp, path))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None


def tail(text, lines=15):
    return "\n".join(text.strip().splitlines()[-lines:])


def fill(name, **values):
    """The common head plus prompt files `name` ("a+b" joins two), with {{NAME}} filled in once."""
    text = "\n\n".join((PROMPTS / f"{n}.md").read_text(encoding="utf-8").strip() for n in ["head", *name.split("+")])
    return re.sub(r"\{\{(\w+)\}\}", lambda m: str(values[m[1]]), text)


def make_slug(topic):
    base = slugify(topic).removesuffix("-custom")
    while len(base) > MAX_SLUG - len("-custom") and "-" in base:
        base = base.rsplit("-", 1)[0]
    return base[:MAX_SLUG - len("-custom")] + "-custom"


def free_types(rules):
    """Ending types that the last three rows of the table in script-rules.md do not use."""
    table = rules.partition("| Show | Opening |")[2].partition("\n\n")[0].splitlines()[2:]    # without the header and the line under it
    rows = [[c.strip() for c in l.strip().strip("|").split("|")] for l in table]
    found = re.search(r"^Ending types: (.+?)\.?$", rules, re.M)
    if not found or len(rows) < 3 or any(len(r) != 5 for r in rows):
        raise Stop("tools/custom/script-rules.md no longer has the list of types and the table the engine reads.")
    every = [t.strip() for t in re.sub(r"\([^)]*\)", "", found[1]).split(",")]
    return [t for t in every if t not in {r[4] for r in rows[-3:]}]


def script_schema(endings):
    return {"type": "object", "required": ["mood", "ending_type"], "additionalProperties": False,
            "properties": {"mood": {"enum": list(music.VIDEO_MOODS)}, "ending_type": {"enum": endings}}}


def check_script_answer(a, endings):
    if not (isinstance(a, dict) and a.get("mood") in music.VIDEO_MOODS and a.get("ending_type")):
        raise Stop("The script writer did not give a usable music mood and ending type.")
    if a["ending_type"] not in endings:
        raise Stop(f"The script has the ending type \"{a['ending_type']}\", but only these are free now: {', '.join(endings)}. "
                   "A video made at the same time may have picked it first. Run the same command again: Claude then goes over "
                   "the script once more and may use only the free ending types.")


def check_review_answer(a):
    """The findings list. Anything unclear is a failure, never a pass."""
    findings = a.get("findings") if isinstance(a, dict) else None
    keys = ("time", "seen", "severity", "fix")
    if (not isinstance(findings, list) or a.get("verdict") not in ("CLEAR", "PROBLEMS")
            or any(not isinstance(f, dict) or any(not isinstance(f.get(k), str) or not f[k] for k in keys)
                   or f["severity"] not in ("serious", "moderate", "minor") for f in findings)):
        raise Stop("The reviewer did not give a usable answer, so this does not count as a pass.")
    if (a["verdict"] == "CLEAR") != (not findings):
        raise Stop("The reviewer's verdict and its list of problems contradict each other, so this does not count as a pass.")
    return findings


def show_findings(findings):
    return "\n".join(f"{i}. [{f['severity']}] at {f['time']}: {f['seen']} Suggested fix: {f['fix']}"
                     for i, f in enumerate(findings, 1))


def claude_failure(reply, code, out, err, budget):
    """The Stop for a failed Claude run, or None when it worked."""
    if code == 0 and isinstance(reply, dict) and reply.get("is_error") is False and reply.get("subtype") == "success":
        return None
    text = f"{reply.get('result') or reply.get('errors') or ''}\n{err}" if isinstance(reply, dict) else f"{out}\n{err}"
    if re.search(r"failed to authenticate|not logged in|run /login|invalid api key", text, re.I):
        return Stop("Claude is not signed in. Open a terminal, run:  claude auth login  and then run the same command again.",
                    SIGNED_OUT)
    if re.search(r"(hit|reached) your [^.\n]*limit|usage limit reached|out of usage credits", text, re.I):
        return Stop(f"The Claude plan limit is reached. Run the same command again after the reset. Claude said: {tail(text, 3)}",
                    LIMIT)
    if isinstance(reply, dict) and reply.get("subtype") == "error_max_budget_usd":
        return Stop(f"This step used up its spending cap (about ${budget}, an estimate, not a bill). "
                    "Run the same command again to let it go on from the files it left.")
    return Stop(f"The Claude run failed. Its last words: {tail(text) or 'nothing'}")


def command(step, slug, schema=None, resume=None):
    """The exact claude command line of a step. The prompt goes in through stdin."""
    model, budget, _ = SETTINGS[step]
    writes = OWNS.get(step, ())
    builder = "scene/*" in writes
    tools = ["Read", "Glob", "Grep"] + ["Edit", "Write"] * bool(writes) + ["Bash"] * builder
    # Reading is allowed in the project folder only. An Edit rule covers the Write tool too.
    allowed = ["Read(./**)"] + [f"Edit(shows/{slug}/{'scene/**' if builder else name})"
                                for name in (writes[:1] if builder else writes)]
    if builder:
        allowed += [f"Bash(node {RENDERER} {slug} stills *)", f"Bash(node {RENDERER} {slug} check)"]
    if step in WEB:
        tools += ["WebSearch", "WebFetch"]
        allowed += ["WebSearch", "WebFetch"]
    cmd = [shutil.which("claude") or "claude", "-p", "--safe-mode", "--model", model, "--permission-mode", "dontAsk",
           "--tools", ",".join(tools), "--allowedTools", *allowed, "--disallowedTools", *DENY,
           "--max-budget-usd", str(budget), "--output-format", "json"]
    if schema:
        cmd += ["--json-schema", json.dumps(schema)]
    if resume:
        cmd += ["--resume", resume]
    return cmd


class Engine:
    def __init__(self, slug, topic="", repo=REPO, claude=run_proc, proc=run_proc, duration=audio_util.probe_duration,
                 sleep=time.sleep, siblings=()):
        self.slug, self.topic, self.repo, self.siblings = slug, topic, Path(repo), list(siblings)
        self.claude, self.proc, self.duration, self.sleep = claude, proc, duration, sleep
        self.show = self.repo / "shows" / slug
        self.out = self.show / "out"
        self.state_file = self.out / "engine.json"
        self.before_file = self.out / "engine.before.json"      # there while a Claude run is going on or not yet accepted
        self.video = self.out / f"{slug}.mp4"
        self.timeline = self.out / "engine.timeline.json"       # the render's own copy: a fixer's stills rewrite timeline.json
        self.finals = {self.out / f"{slug}-final{end}.mp4": end for end in ("", "-phone")}
        self.state = {}
        self.step = None
        self.went_back = False      # --from-step has been carried out

    # ---------------------------------------------------------------- saved progress
    def load(self):
        try:
            self.state = json.loads(self.state_file.read_text(encoding="utf-8"))
        except (OSError, ValueError) as e:
            raise Stop(f"Cannot read {self.state_file}: {e}")

    def save(self):
        write_json(self.state_file, self.state)

    def say(self, message):
        line = f"{time.strftime('%H:%M:%S')} {message}"
        print(line, flush=True)
        with open(self.out / "engine.log", "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d ") + line + "\n")

    def lock(self):
        """Windows drops this lock when its owner dies, so a leftover file with a dead PID never blocks a new run."""
        f = open(self.out / "engine.lock", "a+", encoding="ascii")
        f.seek(1 << 20)     # far past the PID, so others can still read it
        try:
            msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            f.seek(0)
            pid = f.read().strip()
            f.close()
            raise Stop(f"{self.slug} is already being made by another run (process {pid}). Wait for it to end.", BUSY)
        f.truncate(0)
        f.write(str(os.getpid()))
        f.flush()
        return f

    # ---------------------------------------------------------------- the run
    def run(self, from_step=None, accept=False):
        others = [p for p in self.show.rglob("*") if p.is_file() and not p.name.startswith("engine.")]
        if others and not self.state_file.exists():
            raise Stop(f"shows/{self.slug} already holds a show this engine did not make. Pick another name with --slug.", USAGE)
        self.out.mkdir(parents=True, exist_ok=True)
        lock = self.lock()
        try:
            if self.state_file.exists():
                self.load()
                if self.state["topic"] != self.topic:
                    raise Stop(f"shows/{self.slug} belongs to another topic: \"{self.state['topic']}\". "
                               "Use that topic, or pick another name with --slug.", USAGE)
            else:
                self.state = {"topic": self.topic, "done": [], "sessions": {}, "cost": {}, "findings": {}, "inputs": {}}
            try:
                self.settle(from_step, accept)      # first: it also needs the siblings of the run that was cut off
            finally:        # also after a stop: the owner then runs this show alone, and it must know whose endings are taken
                self.state["siblings"] = self.siblings or self.state.get("siblings", [])
            if any(p.startswith("scene/") for p in self.changed("render")):
                self.state.pop("unseen", None)      # the owner edited the scene, so the old check says nothing about it
            if from_step:
                settled = self.state["done"] + self.state.get("stopped", {}).get("may_skip", [])
                missing = [s for s in ORDER[:ORDER.index(from_step)] if s not in settled]
                if missing:
                    raise Stop(f"--from-step {from_step} is not possible yet. These steps come before it and have not finished: "
                               f"{', '.join(missing)}. Nothing was changed. Run the same command without --from-step: it goes "
                               f"on with {missing[0]}.", USAGE)
                self.go_back(from_step)
            self.state.pop("stopped", None)
            self.save()
            self.went_back = True
            self.before_file.unlink(missing_ok=True)
            while True:
                self.go_back_if_changed()
                step = self.step = next((s for s in ORDER if s not in self.state["done"]), None)
                if step in NEED_VIDEO and self.go_back_if_stale(step):
                    continue
                if not step:
                    break
                number = ORDER.index(step) + 1
                if self.todo(step) == [] and not (step in RENDERS and not self.video_is_current()):
                    self.say(f"Step {number} of {len(ORDER)}, {step}: skipped, the {SKIP_IF_CLEAR[step]} found nothing.")
                else:
                    limit = f" (at most {SETTINGS[step][2]} minutes)" if step in SETTINGS else ""
                    self.say(f"Step {number} of {len(ORDER)}, {step}: {STEPS[step]}{limit}")
                    if step in INPUTS:
                        self.remember(step)
                    self.save()
                    self.do(step)
                self.state["done"].append(step)
                self.state.get("again", {}).pop(step, None)
                self.state.pop("reply", None)
                self.save()
            self.finish()
        except Exception as error:
            e = error
            if not isinstance(e, Stop):
                with open(self.out / "engine.log", "a", encoding="utf-8") as f:
                    f.write(traceback.format_exc())
                e = Stop(f"Something unexpected went wrong at {self.step}: {e}. Details are in {self.out / 'engine.log'}")
            if self.state and e.code != USAGE:
                self.state["stopped"] = {"step": self.step, "why": str(e), "may_skip": list(e.may_skip)}
                self.save()
                self.say(f"STOPPED at {self.step}: {e}")
            raise e
        finally:
            lock.close()

    def mark_again(self, name):
        """Notes why `script` and `build` are done again from `name` on, and their main file as it is now. Kept until they finish."""
        again = self.state.setdefault("again", {})
        for step, main in MAIN.items():
            redo = name in ("script", step)         # the owner wants it new; from any other step on, what still fits stays
            if ORDER.index(step) < ORDER.index(name):
                again.pop(step, None)               # the owner keeps what is there
            elif redo or step in self.state["done"]:
                again[step] = {"why": "redo" if redo else "changed", "main": sha(self.show / main)}

    def go_back(self, name):
        self.step, earlier = name, ORDER[:ORDER.index(name)]
        self.put_old_finals_aside()
        self.mark_again(name)
        # The next polish gets what the final look found, unless the scene is built anew or the owner edited it: then the
        # new reviews judge it.
        old = self.state["findings"].get("finallook", []) if "finallook" not in earlier else []
        keep = "build" in earlier and not self.changed("render")
        self.state["carried"] = self.state.get("carried", []) + old if keep else []
        self.state["done"] = earlier
        if name in RENDERS:
            self.state.pop("seen", None)        # so it runs even when the review before it found nothing
        for part in ("sessions", "findings"):
            self.state[part] = {k: v for k, v in self.state[part].items() if k in earlier}
        reply = self.state.pop("reply", None)
        if reply and not reply.get("blind"):
            self.state.pop("unseen", None)      # that repair did see its scene, so the check comes first again
        if "voice" not in earlier:
            self.state.pop("shortened", None)

    def put_old_finals_aside(self):
        """An old video must not pass as the result of a redo. Nothing is deleted."""
        n = 1
        while any((self.out / f"{self.slug}-old-{n}{end}.mp4").exists() for end in self.finals.values()):
            n += 1
        for path, end in self.finals.items():
            if path.exists():
                try:
                    path.rename(self.out / f"{self.slug}-old-{n}{end}.mp4")
                except OSError as e:
                    raise Stop(f"Cannot rename the old video {path}: {e}. Close the program that plays it and run the same command again.")
                self.say(f"The old video {path.name} is now called {self.slug}-old-{n}{end}.mp4")

    # ---------------------------------------------------------------- files that finished steps relied on
    def hashes(self, step):
        return {p.relative_to(self.show).as_posix(): sha(p) for pattern in INPUTS[step] for p in self.show.glob(pattern)
                if p.is_file()}

    def remember(self, step):
        self.state.setdefault("inputs", {})[step] = self.hashes(step)

    def remember_own(self, step):
        """What a Claude step did to its own files is not a change from outside."""
        if step in OWNS:
            self.remember("render" if "scene/*" in OWNS[step] else "factcheck")

    def changed(self, step):
        old = self.state.get("inputs", {}).get(step)
        if old is None:
            return []
        new = self.hashes(step)
        return sorted(p for p in old.keys() | new.keys() if old.get(p) != new.get(p))

    def go_back_if_changed(self):
        for step in INPUTS:
            files = self.changed(step) if step in self.state["done"] else []
            if files:
                self.say(f"Changed since the {step} step used it: {', '.join(files)}. Doing {step} and everything after it again.")
                self.go_back(step)
                self.save()
                return

    def video_is_current(self):
        """Is the video on disk the one that was rendered from the scene and words as they are now?"""
        return (self.state.get("seen") == self.hashes("render") and self.timeline.is_file()
                and self.video.is_file() and sha(self.video) == self.state.get("video"))

    def go_back_if_stale(self, step):
        missing = [p.name for p in self.finals if not p.is_file()]
        if not self.video_is_current():
            back = [s for s in RENDERS if s in self.state["done"]][-1]
            why = f"{self.video.name} is missing or was not made from the scene and words as they are now"
        elif not step and missing:
            back, why = "mix", f"Missing: {', '.join(missing)}"
        else:
            return False
        self.say(f"{why}. Doing {back} and everything after it again.")
        self.go_back(back)
        self.save()
        return True

    def todo(self, step):
        """The findings a fix or polish works on, [] when there is nothing to do, None when the review is not finished."""
        review = SKIP_IF_CLEAR.get(step)
        found = self.state.get("findings", {}).get(review)
        return found + self.state.get("carried", []) if found is not None and review == "lastcheck" else found

    def do(self, step):
        if step in RENDERS:
            self.render(step)
        elif step in ("review", "lastcheck", "finallook"):
            self.review(step)
        elif step in ("fix", "polish"):
            self.ask(step, self.prompt(step))
        else:
            getattr(self, step)()

    def finish(self):
        s, (final, phone) = self.state, self.finals
        self.say(f"DONE. Watch it with the sound on: {phone}")
        self.say(f"Full quality: {final}. Music: {s.get('track')}. "
                 f"Estimated cost at API prices, not a bill: ${sum(s['cost'].values()):.2f}")
        left = s["findings"].get("finallook")
        if left:
            self.say(f"The final look still saw {len(left)} problem(s) that were not fixed:\n{show_findings(left)}")
        # The table is guarded: a change while a sibling is in a Claude step stops that sibling.
        add = ("Wait until the other videos made with this one have ended. Then add" if s.get("siblings") else "Add")
        self.say(f"{add} this video to the table in tools/custom/script-rules.md: opening type \"{s.get('opening_type')}\", "
                 f"ending type \"{s.get('ending_type')}\".")

    # ---------------------------------------------------------------- guard around every Claude run
    def snapshot(self):
        files = {}
        for folder in (self.show, self.repo / "shows/_scene-starter", self.repo / "shows/_parts"):
            files.update({p.relative_to(self.repo).as_posix(): sha(p) for p in folder.rglob("*") if p.is_file()})
        r = subprocess.run(["git", "--no-optional-locks", "status", "--porcelain", "-uall", "-z"], cwd=self.repo,
                           capture_output=True, encoding="utf-8", errors="replace")
        if r.returncode:
            raise Stop(f"git cannot list the changed files, so the engine cannot guard them: {tail(r.stderr)}")
        entries, theirs = iter(r.stdout.split("\0")), self.theirs()
        for entry in entries:
            names = [entry[3:]] + ([next(entries)] if entry[:1] in ("R", "C") else [])
            # Not even read: an open file would stop a sibling from replacing it.
            files.update({n: sha(self.repo / n) for n in names if n and n not in files and not n.startswith(theirs)})
        files.pop(self.before_file.relative_to(self.repo).as_posix(), None)
        return files

    def strangers(self, step, before, after):
        """The files that changed although this Claude step may not change them."""
        inside = f"shows/{self.slug}/"
        # A file missing from the second list may only have been committed by someone: compare what is on disk.
        changed = [p for p in sorted(before.keys() | after.keys()) if not p.startswith(self.theirs())
                   and before.get(p, "not on the first list") != (after[p] if p in after else sha(self.repo / p))]

        def owned(p):
            name = p.removeprefix(inside)
            return p.startswith(inside) and not name.startswith("out/engine.") and any(
                fnmatch.fnmatchcase(name, pattern) for pattern in OWNS.get(step, ()))
        return [p for p in changed if not owned(p)]

    def theirs(self):
        """The folders of the shows made at the same time. Each changes only its own folder, and its own engine guards that.
        In settle the saved siblings are still those of the run before; a run without --siblings keeps them."""
        return tuple(f"shows/{s}/" for s in self.state.get("siblings", []) + self.siblings)

    def guard_stop(self, run):
        listed = "\n  ".join(run["bad"])
        why = f"{run['failure']}\n\nBesides that, while" if run.get("failure") else "While"
        then = (f"The answer of the {run['step']} step is kept." if run.get("reply")
                else f"The {run['step']} step did not finish, so it runs again.")
        wait = ("Change no file here until the other videos made with this one have ended. " if self.theirs() else "")
        return Stop(f"{why} the {run['step']} step ran, these files changed, and that step may not change them:\n  {listed}\n"
                    f"Nothing was put back. Look at these files first. {wait}If they are right as they are now (you or someone else "
                    f"edited them, or you put them right), add --accept-changes to the command. {then} "
                    "Finished steps that relied on a changed file are done again.", CHANGED)

    def settle(self, from_step, accept):
        """Before anything else: did a Claude run that was stopped or cut off change files it may not change?"""
        if not self.before_file.exists():
            return
        run = json.loads(self.before_file.read_text(encoding="utf-8"))
        self.step = run["during"]
        shown = "bad" in run
        if not shown:       # cut off by Ctrl+C or a kill, so nobody has compared yet
            self.remember_own(run["step"])
            self.save()
            mine = f"shows/{self.slug}/out/engine."      # the engine itself wrote these since
            before, after = ({p: h for p, h in files.items() if not p.startswith(mine)} for files in (run["files"], self.snapshot()))
            run["bad"] = self.strangers(run["step"], before, after)
            write_json(self.before_file, run)
        redo = from_step and ORDER.index(from_step) <= ORDER.index(run["during"])
        if run["bad"] and not (shown and (accept or redo)):     # nobody can accept a list they have not seen
            raise self.guard_stop(run)
        if run.get("reply") and not self.changed(run["during"]):
            self.state["reply"] = run["reply"]

    def keep_old(self, step):
        """Copies what this Claude step may change to a new v<N> folder."""
        old = list((self.show / "scene").glob("*.js")) if "scene/*" in OWNS.get(step, ()) else []
        old += [self.show / n for n in TEXTS if n in OWNS.get(step, ()) and (self.show / n).is_file()]
        if old:
            n = 1
            while (self.show / f"v{n}").exists():
                n += 1
            (self.show / f"v{n}").mkdir()
            for p in old:
                shutil.copy2(p, self.show / f"v{n}")

    def endings(self):
        """The free ending types, without those the shows made at the same time have picked."""
        taken = {json.loads(when_free(lambda: p.read_text(encoding="utf-8"))).get("ending_type") for p in
                 (self.repo / "shows" / s / "out/engine.json" for s in self.state.get("siblings", [])) if p.is_file()}
        free = [t for t in free_types((self.repo / "tools/custom/script-rules.md").read_text(encoding="utf-8")) if t not in taken]
        if not free:
            raise Stop("No ending type is left: the last three videos and the videos made at the same time use them all.")
        return free

    def schema(self, step):
        if step == "script":
            return script_schema(self.endings())
        return REVIEW_SCHEMA if step in ("review", "lastcheck", "finallook") else None

    def ask(self, step, prompt, resume=None):
        """One Claude run. Returns its checked reply; raises Stop on any doubt."""
        # Finished earlier, but other files had changed and the owner has accepted that since: do not pay for it twice.
        reply = self.state.pop("reply", None) or self.run_claude(step, prompt, resume)
        refused = reply.get("permission_denials")
        self.say(f"  {step} answered{f', {len(refused)} requests refused' if refused else ''}: {tail(str(reply.get('result') or ''), 40)}")
        if self.schema(step) and not isinstance(reply.get("structured_output"), dict):
            raise Stop(f"The {step} step gave no answer in the agreed form, so this does not count as a pass. Run the same command again.")
        same, again = None, self.state.get("again", {}).get(step)
        if step in ("fix", "polish") and self.hashes("render") == self.state.get("seen"):
            same = "changed nothing in the scene, although there are findings to work on"    # so nothing in it is unseen either
        elif reply.get("blind"):
            raise Stop(f"The {step} step worked on the scene without seeing a single picture of it, so this does not count as "
                       "finished. The usual reason is too little free memory, or other videos of this project rendering for a long "
                       "time. Close some programs and run the same command again: "
                       f"Claude then looks at the scene and goes on from there. It said: {tail(str(reply.get('result') or 'nothing'))}",
                       MEMORY)
        elif again and again["why"] == "redo" and again["main"] and again["main"] == sha(self.show / MAIN[step]):
            same = f"left {MAIN[step]} exactly as it was, although you asked for a new one"
        if same:
            keep = {"script": "factcheck", "build": "render", "fix": "lastcheck", "polish": "finallook"}[step]
            raise Stop(f"The {step} step answered but {same}. "
                       f"It said: {tail(str(reply.get('result') or 'nothing'))}\nIf you agree that nothing needs to change, run the same "
                       f"command with --from-step {keep}, which does every step from there on again. If not, run it again, without "
                       "--from-step if you used it: Claude then tries once more, which uses your plan again.",
                       may_skip=(step, f"render-{step}"))
        if "scene/*" in OWNS.get(step, ()):
            self.state.pop("unseen", None)
        return reply

    def sheets(self):
        """The pictures the renderer's "stills" made, with their times: the same picture made again is a new look."""
        return {(p.name, p.stat().st_mtime_ns) for p in self.out.glob("sheet-*.jpg")}

    def run_claude(self, step, prompt, resume):
        _, budget, minutes = SETTINGS[step]
        schema = self.schema(step)
        self.keep_old(step)
        reply = late = None
        code, out, err = 1, "", ""
        before, sheets = self.snapshot(), self.sheets()
        run = {"step": step, "during": self.step, "files": before}
        write_json(self.before_file, run)       # so a run cut off by Ctrl+C or a kill is compared on the next start
        try:
            code, out, err = self.claude(command(step, self.slug, schema, resume), stdin=prompt, timeout=minutes * 60,
                                         cwd=self.repo)
        except subprocess.TimeoutExpired:
            late = Stop(f"The {step} step took longer than {minutes} minutes and was ended. Run the same command again to go on.")
        except Stop as e:       # Claude is not installed
            late = e
        after = self.snapshot()
        try:
            reply = json.loads(out)
        except ValueError:
            pass
        if isinstance(reply, list):     # "verbose" setups give every message; the result is the last
            reply = reply[-1] if reply else None
        if isinstance(reply, dict):
            if reply.get("session_id"):
                self.state["sessions"][step] = reply["session_id"]
            self.state["cost"][step] = round(self.state["cost"].get(step, 0) + (reply.get("total_cost_usd") or 0), 4)
            # Kept in the reply, so it still holds when the owner accepts changed files first.
            reply["blind"] = "scene/*" in OWNS.get(step, ()) and not self.sheets() - sheets
        self.remember_own(step)
        self.save()
        failure = late or claude_failure(reply, code, out, err, budget)
        if resume and failure and not late and failure.code == FAILED:
            self.state["sessions"][step] = None
            failure = Stop(f"{failure}\nThe saved conversation of the {step} step may be gone. Run the same command again: the "
                           "repair then starts in a new one.")
        run["bad"] = self.strangers(step, before, after)
        if run["bad"]:
            run.update({"failure": str(failure)} if failure else {"reply": reply})
            write_json(self.before_file, run)       # stays until the owner accepts it or redoes the step
            raise self.guard_stop(run)
        self.before_file.unlink()
        if failure:
            raise failure
        return reply

    # ---------------------------------------------------------------- Claude steps
    def prompt(self, step):
        """The prompt of a step. Works before the run too (--dry-run), with a note where a result is still missing."""
        s = self.state
        common = {"SLUG": self.slug, "TOPIC": self.topic, "TAIL": TAIL}
        if step in MAIN:
            again = s.get("again", {}).get(step)
            begun = again and again["main"] != sha(self.show / MAIN[step])
            common["EXISTING"] = EXISTING[step][again["why"] + (" begun" if begun else "") if again else "unfinished"]
        if step == "script":
            endings = self.endings()
            return fill("script", **common, MOODS=", ".join(music.VIDEO_MOODS), ENDINGS=", ".join(endings),
                        SENTENCES=MAX_SENTENCES)
        if step in ("fix", "polish"):
            findings = self.todo(step)
            return fill("fix", **common, ROUNDS="4 to 6" if step == "fix" else "3 to 5",
                        FINDINGS=show_findings(findings) if findings else "(the findings go here)")
        if step in ("review", "lastcheck", "finallook"):
            return fill("review+lastcheck" if step == "lastcheck" else step, **common,
                        LENGTH=s.get("length", "(length)"), NOTES=s.get("notes", "(flash scan and warnings go here)"),
                        PICTURES="\n".join(s.get("pictures", ["(the list of pictures goes here)"])))
        return fill(step, **common)

    def need(self, *names):
        for n in names:
            if not (self.show / n).is_file() or not (self.show / n).read_text(encoding="utf-8").strip():
                maker = "script" if n in TEXTS else "build" if n == "scene/scene.js" else "voice"
                raise Stop(f"shows/{self.slug}/{n} is missing or empty. Put it back and run the same command again, or have it "
                           f"made anew: add --from-step {maker}, which does every step after it again too.")

    def need_question(self):
        """The first sentence of script.txt must be a question, and in a script written under that rule so must a later one."""
        if self.state.get("opening_type", "question") != "question":     # a script from before the rule keeps its opening
            return
        text = (self.show / "script.txt").read_text(encoding="utf-8")
        # "Mt. Everest" and "No. 5" go on. Only here: voice.py's list also cuts the captions.
        joined = re.sub(r"\b(Mt|No(?=\.\s+\d))\.", "\\1\u2024", text)
        words = [{"text": w} for w in joined.split()]
        sentences = split_sentences(words)
        first = " ".join(w["text"] for w in sentences[0])
        if not re.search(r"\?[\"')\]}”’»]*$", first):
            said = first.replace("\u2024", ".")
            raise Stop(f"shows/{self.slug}/script.txt must start with a question, but its first sentence does not end with "
                       f"a question mark: \"{said}\" Make that first sentence a question by hand, then run the same command "
                       "again, without --from-step if you used it.")
        # Wide on purpose (the rule says about two thirds), so that a good script is not stopped. The last sentence does
        # not count: nothing after it could answer.
        later = [s for s, end in zip(sentences, accumulate(map(len, sentences))) if end > len(words) / 2][:-1]
        if self.state.get("second_question") and later and not any("?" in w["text"] for s in later for w in s):
            raise Stop(f"shows/{self.slug}/script.txt needs a second question about two thirds of the way through, answered "
                       "after it, but there is no question mark in its second half before the last sentence. Add that question "
                       "by hand, then run the same command again, without --from-step if you used it.")

    def script(self):
        answer = self.ask("script", self.prompt("script"))["structured_output"]
        check_script_answer(answer, self.endings())     # as they are now: a sibling may have picked since Claude was asked
        self.need(*TEXTS)
        self.state.update(mood=answer["mood"], opening_type="question", second_question=True, ending_type=answer["ending_type"])
        self.state.pop("track", None)       # a new script may have a new mood

    def factcheck(self):
        self.need(*TEXTS)
        # Here and not in script(), so that step is done and a hand edit is kept. A kept answer is used up first, or it
        # would stand in for the check of that edit.
        if not self.state.get("reply"):
            self.need_question()
        self.ask("factcheck", self.prompt("factcheck"))
        self.need(*TEXTS)
        self.need_question()

    def build(self):
        self.need(*TEXTS, "words.json", "timing.txt")
        self.ask("build", self.prompt("build"))
        self.need("scene/scene.js")

    def review(self, step):
        if step == "finallook" and any(f["severity"] == "serious" for f in self.state["findings"].get(step, [])):
            self.attention()    # already looked: the same command must not try its luck again
        self.state["findings"].pop(step, None)
        findings = check_review_answer(self.ask(step, self.prompt(step))["structured_output"])
        self.state["findings"][step] = findings
        if step == "finallook":
            self.state.pop("carried", None)     # looked at anew after the polish
        self.save()
        self.say(f"  {step}: {len(findings)} problem(s)\n{show_findings(findings)}".rstrip())
        if step == "finallook" and any(f["severity"] == "serious" for f in findings):
            self.attention()

    def attention(self):
        serious = [f for f in self.state["findings"]["finallook"] if f["severity"] == "serious"]
        raise Stop(f"NEEDS ATTENTION. The final look found something serious:\n{show_findings(serious)}\n"
                   f"Watch {self.video}. If it is fine, run the same command with --from-step mix added. "
                   "For one more round of checking and polishing, add --from-step lastcheck instead: the polish then gets "
                   "these findings too.", ATTENTION, may_skip=("finallook",))

    # ---------------------------------------------------------------- Python steps
    def tool(self, what, cmd, minutes=10, hint="C"):
        try:
            code, out, err = self.proc(cmd, timeout=minutes * 60, cwd=self.repo)
        except subprocess.TimeoutExpired:
            raise Stop(f"{what} took longer than {minutes} minutes and was ended. Close other programs and run the same "
                       "command again.")
        if code:
            raise Stop(f"{what} failed. {hint}lose any program that has this show's files open and run the same command "
                       f"again. It said:\n{tail(out + chr(10) + err)}")
        return out

    def voice(self):
        self.need("script.txt")
        while True:
            # Before every recording, so a shortening that dropped a question also stops the next run.
            self.need_question()
            for n in range(1, VOICE_TRIES + 1):
                try:
                    self.tool("The voice recording", [sys.executable, "tools/custom/revoice.py", self.slug],
                              hint="Check the internet connection, c")
                    break
                except Stop as e:
                    mismatch = re.search(r"(?:AssertionError|AlignmentError): (.*)", str(e), re.S)
                    if mismatch:
                        raise Stop(f"The recorded words and the script do not match ({mismatch[1].strip()}). Trying again gives the same. "
                                   f"Rewrite that place in {self.show / 'script.txt'} in plain words, with numbers and signs "
                                   "written out, and run the same command again, without --from-step if you used it.")
                    if n == VOICE_TRIES or "no audio" not in str(e).lower():
                        raise
                    self.say(f"  The voice service sent no sound (try {n} of {VOICE_TRIES}). Waiting {VOICE_WAIT} s, then trying again.")
                    self.sleep(VOICE_WAIT)
            self.remember("voice")
            end, sentences = self.last_word(), len(self.sentences())
            self.say(f"  The last word ends at {end:.2f} s, {sentences} sentences.")
            why = []
            if end >= LAST_WORD:
                why.append(f"The voice ends at {end:.2f} s. It must end before {LAST_WORD} s.")
            if sentences > MAX_SENTENCES:
                why.append(f"There are {sentences} sentences. There may be at most {MAX_SENTENCES}.")
            if not why:
                return
            if self.state.get("shortened"):
                raise Stop(f"The script was already shortened once and is still too long. {' '.join(why)} "
                           f"Shorten {self.show / 'script.txt'} by hand and run the same command again.")
            self.say("  Too long. Sending the script back to be shortened once.")
            self.ask("shorten", fill("shorten", SLUG=self.slug, WHY=" ".join(why)))
            self.need(*TEXTS)
            self.state["shortened"] = True
            self.save()

    def last_word(self):
        words = json.loads((self.show / "words.json").read_text(encoding="utf-8"))
        return (words if isinstance(words, list) else words["words"])[-1]["end"]

    def sentences(self):
        """[(start, end, text)] from timing.txt."""
        found = re.findall(r"^([\d.]+)-([\d.]+) (.*)$", (self.show / "timing.txt").read_text(encoding="utf-8"), re.M)
        return [(float(a), float(b), text) for a, b, text in found]

    def node(self, mode, minutes):
        """(exit code, output) of the renderer. Waits and tries again when the computer is short of memory."""
        tries = {"crash": 0, MEMORY: 0, NO_TURN: 0}     # each reason has its own count, so at most 7 tries in all
        while True:
            try:
                code, out, err = self.proc(["node", RENDERER, self.slug, mode], timeout=minutes * 60, cwd=self.repo)
            except subprocess.TimeoutExpired:
                raise Stop(f"The renderer's {mode} took longer than {minutes} minutes and was ended.")
            # A scene error can repeat hundreds of times in the error output: it comes first and short, so the list in the
            # normal output is whole and last.
            text = tail("\n".join(dict.fromkeys(err.splitlines())), 20) + "\n" + out
            crash = "CRASH:" in err
            if code not in (MEMORY, NO_TURN) and not crash:
                return code, text.strip()
            tries["crash" if crash else code] += 1
            if tries["crash"] >= CRASH_TRIES:
                raise Stop(f"Chrome crashed {CRASH_TRIES} times during the renderer's {mode}. That can be too little free memory or "
                           "something in the scene. Close some programs and run the same command again. "
                           f"The renderer said: {tail(text)}")
            if tries[NO_TURN] >= MEMORY_TRIES:
                raise Stop(f"Other renders in this project kept the turn at Chrome {MEMORY_TRIES} times while the renderer waited for it. "
                           f"Run the same command again when they have finished. The renderer said: {tail(text, 3)}")
            if tries[MEMORY] >= MEMORY_TRIES:
                raise Stop("The computer has too little free memory for the renderer. Close some programs and run the "
                           f"same command again. The renderer said: {tail(text, 3)}", MEMORY)
            why = "Chrome crashed" if crash else "Another render has the turn at Chrome" if code == NO_TURN else "Too little free memory"
            self.say(f"  {why}. Waiting {MEMORY_WAIT} s, then trying again.")
            self.sleep(MEMORY_WAIT)

    def render(self, step):
        self.need("words.json", "timing.txt", "scene/scene.js")
        # "unseen": the last repair was made without a look, so it is sent again even if the check would pass now
        problem = self.state.get("unseen") or self.render_once()
        if problem:
            writers = [w for w in ("polish", "fix", "build") if w in self.state["sessions"]
                       and ORDER.index(w) < ORDER.index(step)]
            if not writers:
                raise Stop(f"The check found problems and there is no builder to send them to. Add --from-step build to have "
                           f"the scene built anew. The problems:\n{problem}")
            session = self.state["sessions"][writers[0]]        # None: gone, so a new conversation gets the rules again
            self.say(f"  The check found problems. Sending them back to the {writers[0]} step once.\n{problem}")
            try:
                self.ask(writers[0], fill("repair" if session else "fix+repair", SLUG=self.slug, OUTPUT=problem, TAIL=TAIL, ROUNDS="3 to 5",
                                          FINDINGS="(None this time. Fix what the check at the end of this text found.)"), session)
            except Stop as e:
                if e.code in (MEMORY, CHANGED):     # not seen, or not known until the owner has accepted the changed files
                    self.state["unseen"] = problem
                raise
            problem = self.render_once()
            if problem:
                raise Stop("The check still finds problems after one repair. To have the scene built anew, run the same command "
                           f"with --from-step build added (this uses your plan again). The problems:\n{problem}")

    def render_once(self):
        """Check, video, frames, flash scan and review pictures. Returns the problem text, or None when all is well."""
        made_from = self.hashes("render")
        self.state.pop("seen", None)        # nothing is known about the video until all of this is finished
        self.save()
        code, checked = self.node("check", 30 + RENDERER_WAIT)
        if code == 1 and re.search(r"^(CHECK )?FAILED:", checked, re.M):
            return checked
        if code:        # also when Chrome did not start: that is no fault of the scene
            raise Stop(f"The renderer could not start the check:\n{tail(checked)}")
        self.say("  Check is clean. Rendering the video.")
        code, text = self.node("video", 90 + RENDERER_WAIT)
        if code:
            raise Stop("The video was not rendered properly. Close other programs and run the same command again. The renderer "
                       f"said:\n{tail(text)}")
        length = round(self.duration(self.video), 2)
        shutil.copyfile(self.out / "timeline.json", self.timeline)
        shots = json.loads(self.timeline.read_text(encoding="utf-8")).get("shots", [])
        problems = []       # all of them at once, because there is only one repair
        if abs(length - self.last_word() - TAIL) > .1 or length >= MAX_SECONDS:
            problems.append(f"The video is {length} s long. It must be END + {TAIL} s, under {MAX_SECONDS} s, "
                            f"and the last word ends at {self.last_word()} s.")
        if not shots:
            problems.append("run() got no `shots` list. Give it every shot with its start time, because the reviewers get "
                            "pictures of each cut from it.")
        if problems:
            return "\n".join(problems)
        code, text = self.node("frames", 10)
        if code:
            raise Stop("The 24 review pictures could not be made. Close other programs and run the same command again. The "
                       f"renderer said:\n{tail(text)}")
        flash = self.tool("The flash scan", [sys.executable, "tools/custom/flash.py", self.slug]).strip()
        warnings = [l.strip() for l in checked.splitlines() if "WARNING" in l]
        cuts = [s["start"] for s in shots if 0 < s["start"] < length]
        if not cuts:
            warnings.append("The scene lists only one shot, so there are no pictures of cuts.")
        self.state.update(length=length, notes="\n".join([f"Flash scan (time in seconds, score): {flash}", *warnings]),
                          pictures=self.cut_pictures(length, cuts), seen=made_from, video=sha(self.video))
        self.save()
        self.say(f"  Video ready, {length} s. {self.state['notes']}")

    def cut_pictures(self, length, cuts):
        """Stills at the middle and end of every sentence, and 12 frames across every cut. Returns one line per picture."""
        folder = self.out / "review-cuts"
        if folder.exists():
            shutil.rmtree(folder)
        folder.mkdir()
        ffmpeg, last = [audio_util.ffmpeg_bin(), "-v", "error", "-y"], round(length * FPS) - 1
        moments = {}
        for a, b, text in self.sentences():
            moments.setdefault(min(last, round((a + b) / 2 * FPS)), f"middle of \"{text}\"")
            moments.setdefault(min(last, round(b * FPS)), f"end of \"{text}\"")
        frames, listed, rel = sorted(moments), [], folder.relative_to(self.repo).as_posix()
        pick = "+".join(f"eq(n,{n})" for n in frames)
        self.tool("Cutting the review pictures", [*ffmpeg, "-i", self.video, "-vf", f"select='{pick}',scale=512:-2,tile=3x1",
                                                  "-fps_mode", "passthrough", folder / "still-%02d.jpg"])
        for i in range(0, len(frames), 3):
            shown = "; ".join(f"{n / FPS:.2f} s, {moments[n]}" for n in frames[i:i + 3])
            listed.append((f"still-{i // 3 + 1:02d}.jpg", f"left to right: {shown}"))
        for i, start in enumerate(cuts, 1):
            first = max(0, round(start * FPS) - 6)
            self.tool("Cutting the review pictures", [*ffmpeg, "-ss", f"{max(0, first - .5) / FPS:.4f}", "-i", self.video, "-vf",
                                                      "scale=256:-2,tile=6x2", "-frames:v", "1", folder / f"cut-{i:02d}.jpg"])
            listed.append((f"cut-{i:02d}.jpg", f"12 frames in a row from {first / FPS:.2f} s, across the cut at {start:.2f} s"))
        missing = [name for name, _ in listed if not (folder / name).is_file()]
        if missing:
            raise Stop(f"Some review pictures were not made: {', '.join(missing)}")
        return [f"{rel}/{name}: {what}" for name, what in listed]

    def last_track(self):
        """The track of the newest other show this engine made, so two videos in a row differ."""
        records = [p for p in self.repo.glob("shows/*-custom/out/engine.json") if p != self.state_file]
        return next(filter(None, map(music.read_track, sorted(records, key=lambda p: p.stat().st_mtime, reverse=True))), None)

    def mix(self):
        """Same as tools/custom/mix.sh, without needing bash (on Windows that name can start another system)."""
        track = music.pick_music(self.slug, self.repo / "assets/music", self.state.get("mood"), self.last_track(),
                                 self.state.get("track"))
        if not track:
            raise Stop("No usable music was found in assets/music (see tracks.yaml and LEDGER.csv there).")
        self.state["track"] = track["path"].name
        self.save()
        final, phone = self.finals
        self.tool("The sound mix", [sys.executable, "-m", "pipeline.mix", "--video", self.video, "--voice", self.show / "voice.mp3",
                                    "--timeline", self.timeline, "--words", self.show / "words.json",
                                    "--music", track["path"], "--music-start", track["start_at"], "--out", final])
        self.tool("The phone copy", [audio_util.ffmpeg_bin(), "-v", "error", "-y", "-i", final, "-c:v", "libx264", "-crf", "24",
                                     "-maxrate", "3500k", "-bufsize", "7000k", "-preset", "veryfast", "-c:a", "copy", phone], 20)
        want = self.duration(self.video)
        for path in (final, phone):
            for stream in ("v:0", "a:0"):
                got = self.duration(path, stream)
                if abs(got - want) > .2:
                    raise Stop(f"{path.name} has a wrong length: {got:.2f} s instead of {want:.2f} s ({stream}).")
        self.say(f"  Mixed with {self.state['track']}, {want:.2f} s.")

    # ---------------------------------------------------------------- looking without running
    def status(self):
        if not self.state_file.exists():
            raise Stop(f"The engine has not started a show called {self.slug}.", USAGE)
        self.load()
        s = self.state
        left = [n for n in ORDER if n not in s["done"]]
        print(f"{self.slug}: {s['topic']}\nDone: {', '.join(s['done']) or 'nothing yet'}\n"
              f"Next: {left[0] if left else 'nothing, the video is finished'}\n"
              f"Estimated cost so far at API prices, not a bill: ${sum(s['cost'].values()):.2f}")
        if s.get("stopped"):
            print(f"Stopped at {s['stopped']['step']}: {s['stopped']['why']}")

    def dry_run(self, from_step=None):
        if self.state_file.exists():
            self.load()
            if from_step:
                self.mark_again(from_step)          # in memory only, so the prompts are the ones a real run would send
        print(f"Show folder: shows/{self.slug}. Nothing is started or written.")
        for number, step in enumerate(ORDER, 1):
            if from_step and number <= ORDER.index(from_step):
                continue
            print(f"\n=== Step {number}, {step}: {STEPS[step]}" + ("" if step in SETTINGS else " (Python)"))
            if step in SETTINGS:
                print(subprocess.list2cmdline(command(step, self.slug, self.schema(step))) + f"\n\n{self.prompt(step)}")


def main(argv):
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    ap = argparse.ArgumentParser(prog=r".\.venv\Scripts\python.exe -m pipeline.engine", description="Make one custom-scene video from a topic.")
    ap.add_argument("topic", nargs="?", help="what the video is about, in quotes")
    ap.add_argument("--slug", help="name of the show folder, ending in -custom")
    ap.add_argument("--from-step", choices=ORDER, help="do this step and everything after it again")
    ap.add_argument("--accept-changes", action="store_true",
                    help="after a stop about changed files: you looked at them, they are right as they are")
    ap.add_argument("--status", metavar="SLUG", help="say how far a show is")
    ap.add_argument("--dry-run", action="store_true", help="print the steps and prompts, start nothing")
    ap.add_argument("--siblings", default="", metavar="SLUG,SLUG", help="the shows made at the same time (pipeline.together sets this; without it, those of the last run)")
    a = ap.parse_args(argv)
    topic = (a.topic or "").strip()
    if not topic and not a.status:
        ap.error("give a topic in quotes")
    slug = a.status or a.slug or make_slug(topic)
    siblings = [s for s in a.siblings.split(",") if s]
    if not all(re.fullmatch(r"[a-z0-9][a-z0-9-]*-custom", s) for s in [slug, *siblings]):
        ap.error("the show name may hold only small letters, digits and hyphens, and must end in -custom")
    if slug in siblings:
        ap.error("a show cannot be its own sibling")
    engine = Engine(slug, topic, siblings=siblings)

    def again():
        if not a.from_step:
            return ""
        if engine.went_back:
            return f"\nLeave out --from-step this time, or everything from {a.from_step} on is done again."
        if engine.step and ORDER.index(engine.step) < ORDER.index(a.from_step):     # stopped before it began: an earlier step is open
            return f"\nLeave out --from-step this time: the {engine.step} step comes before {a.from_step} and must be settled first."
        return f"\nNothing was done again yet, so keep --from-step {a.from_step} in the command."
    try:
        if a.status:
            engine.status()
        elif a.dry_run:
            engine.dry_run(a.from_step)
        else:
            engine.run(a.from_step, a.accept_changes)
    except Stop as e:
        print(f"\n{e}{'' if '--from-step' in str(e) else again()}", file=sys.stderr)
        return e.code
    except KeyboardInterrupt:
        print(f"\nStopped by you. Run the same command again to go on.{again()}", file=sys.stderr)
        return FAILED
    return OK


if __name__ == "__main__":
    end_children_with_me()
    sys.exit(main(sys.argv[1:]))
