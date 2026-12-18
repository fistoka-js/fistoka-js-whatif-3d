"""The pipeline runner: topic -> show -> video -> checks -> private upload.

    python -m pipeline.run [--topic "..."] [--slug s] [--from-step name] [--no-upload] [--llm api|files]
                           [--allow-fallback]

A writer result that is only the fallback show ("fallback: not good enough to publish") fails the topic,
unless --allow-fallback is given (local testing only: it is rendered, but never uploaded).

Steps (in order): writer, timeline, preview, render, mix, qa, critic, review, upload.
preview is the picture critic on stills drawn from the page before the long render (with its repairs); a show that
still fails there is never rendered. The critic step judges the finished video once more.
Each step is skipped when its output file exists and is newer than its inputs, so a failed run
resumes where it stopped. --from-step NAME forces NAME and every step after it to run again.

Exit codes:
  0  at least one video was finished and nothing needs attention
  1  every topic tried failed (see queue/failed/ and shows/<slug>/out/run.log)
  2  bad command line
  3  every topic tried needed props the catalogue does not have (queue/needs-props/)
  4  files mode: the writer, the preview or the critic waits for a reply file; run the same command again afterwards
  5  nothing to do: the queue is empty
  6  upload refused by the channel guard or the login, or the show's llm folder was copied from another show
     (topic put back in pending; fix settings or the folder, run again)
  7  the picture critic still fails a sentence or shot change after its repairs, on the stills before render
     (nothing rendered) or on the finished video (not finished, not uploaded); the message and review.md say which
     and why (topic in queue/failed/). Wins over 0, 1 and 3 when several topics ran
     (4 and 6 still stop the run at once).
"""
import argparse
import datetime
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

from . import critic as critic_mod
from . import llm
from . import music as music_mod
from . import queue as queue_mod
from .settings import ROOT, load_settings

STEPS = ["writer", "timeline", "preview", "render", "mix", "qa", "critic", "review", "upload"]
EXIT_OK, EXIT_FAILED, EXIT_USAGE, EXIT_NEEDS_PROPS, EXIT_WAITING, EXIT_EMPTY, EXIT_GUARD = 0, 1, 2, 3, 4, 5, 6
EXIT_PICTURE = 7
STILL_SIZE = "1080x1920"    # tools/render.mjs's default size (the pipeline renders without --size); scaled down after
REVIEW_MARK = ("<!-- pipeline-run:start -->", "<!-- pipeline-run:end -->")


class StepFailed(Exception):
    pass


class NeedsProps(Exception):
    pass


class WaitingForReply(Exception):
    pass


class Stop(Exception):
    """Upload refused for a reason that is not the topic's fault."""


class PictureFailed(Exception):
    """The picture critic still fails the kept show after its repairs (exit 7)."""


# ---------- small helpers ----------

class Log:
    """Prints one status line and also appends to shows/<slug>/out/run.log."""

    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)

    def say(self, msg, console=True):
        line = f"{datetime.datetime.now().strftime('%H:%M:%S')} {msg}"
        with open(self.path, "a", encoding="utf-8") as f:
            f.write(line + "\n")
        if console:
            print(msg, flush=True)

    def tail(self, n=20):
        try:
            return "\n".join(self.path.read_text(encoding="utf-8").splitlines()[-n:])
        except OSError:
            return ""


def run_cmd(cmd, log, cwd=ROOT):
    """Run a command, copy its output into the log file, return the exit code. Tests replace this."""
    log.say("$ " + " ".join(str(c) for c in cmd), console=False)
    p = subprocess.run([str(c) for c in cmd], cwd=str(cwd), capture_output=True, text=True, encoding="utf-8", errors="replace")
    for text in (p.stdout, p.stderr):
        if text.strip():
            log.say(text.rstrip(), console=False)
    return p.returncode


def fresh(output, inputs):
    """True when output exists and is not older than any existing input."""
    output = Path(output)
    if not output.exists():
        return False
    t = output.stat().st_mtime
    return all(Path(i).stat().st_mtime <= t for i in inputs if Path(i).exists())


def node():
    return shutil.which("node") or "node"


def read_json(p, default=None):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


# ---------- one show ----------

class Show:
    def __init__(self, slug, topic, args, settings, root=ROOT):
        self.slug, self.topic, self.args, self.settings, self.root = slug, topic, args, settings, Path(root)
        self.dir = self.root / "shows" / slug
        self.out = self.dir / "out"
        self.out.mkdir(parents=True, exist_ok=True)
        self.log = Log(self.out / "run.log")
        self.mp4 = self.out / f"{slug}.mp4"
        self.final = self.out / f"{slug}-final.mp4"
        self.timeline = self.out / "timeline.json"
        self.qa_json = self.out / "qa.json"
        self.critic_json = self.out / "critic" / "critic.json"
        self.preview_json = self.out / "preview" / "preview.json"
        self.review = self.dir / "review.md"
        self.uploaded = self.dir / "upload.json"
        self.forced = False  # becomes True at --from-step

    # each step returns "skipped" or "done"
    def step_writer(self):
        w = read_json(self.dir / "writer.json", {})
        if w.get("status") in ("ok", "fallback") and (self.dir / "show.json").exists() and not self.forced:
            self._refuse_fallback(w)
            return "skipped"
        mode = self.args.llm or self.settings["llm_mode"]
        code = run_cmd([sys.executable, "-m", "pipeline.writer", "--topic", self.topic, "--slug", self.slug, "--mode", mode], self.log, self.root)
        if code == 3:
            raise NeedsProps("the catalogue cannot show this topic (see NEEDS-PROPS.md)")
        if code == 4:
            raise WaitingForReply("the writer is waiting for a reply file in shows/%s/llm/" % self.slug)
        if code != 0:
            raise StepFailed(f"writer exited with code {code}")
        self._refuse_fallback(read_json(self.dir / "writer.json", {}) or {})
        return "done"

    def _refuse_fallback(self, w):
        """The fallback show is a slideshow that must never be published: the topic fails (queue/failed/,
        with the note) unless --allow-fallback was given for a local test. Upload refuses it either way."""
        if w.get("status") == "fallback" and not getattr(self.args, "allow_fallback", False):
            raise StepFailed(f"the writer made only a fallback show ({w.get('fallback_note') or 'fallback'}); "
                             "see review.md. --allow-fallback renders it for a local test only")

    def step_timeline(self):
        ins = [self.dir / "show.json", self.dir / "words.json"]
        if fresh(self.timeline, ins) and not self.forced:
            return "skipped"
        self._check(run_cmd([node(), "tools/validate.mjs", f"shows/{self.slug}"], self.log, self.root), "validate")
        self._check(run_cmd([node(), "tools/timeline.mjs", f"shows/{self.slug}"], self.log, self.root), "timeline")
        return "done"

    def step_render(self):
        ins = [self.dir / "show.json", self.dir / "words.json", self.dir / "voice.mp3"]
        if fresh(self.mp4, ins) and not self.forced:
            return "skipped"
        self._check(run_cmd([node(), "tools/render.mjs", self.slug], self.log, self.root), "render")
        return "done"

    def step_mix(self):
        ins = [self.mp4, self.timeline, self.dir / "voice.mp3", self.dir / "words.json"]
        if fresh(self.final, ins) and not self.forced:
            return "skipped"
        cmd = [sys.executable, "-m", "pipeline.mix", "--video", self.mp4, "--voice", self.dir / "voice.mp3",
               "--timeline", self.timeline, "--out", self.final, "--words", self.dir / "words.json"]
        # The show keeps its own track (a re-mix must not change it). The queue file remembers the last newly
        # used one; produce.yml commits it with the rest of queue/.
        record, last = self.dir / "music.json", self.root / "queue" / "music-last.json"
        kept = music_mod.read_track(record)
        mood = (read_json(self.dir / "writer.json", {}) or {}).get("music_mood")
        track = music_mod.pick_music(self.slug, self.root / "assets" / "music", mood=mood,
                                     last=music_mod.read_track(last), keep=kept)
        if track:
            cmd += ["--music", track["path"], "--music-start", track["start_at"]]
            self.log.say(f"music: {track['path'].name} from {track['start_at']:g} s (mood: {mood or 'none'})",
                         console=False)
        self._check(run_cmd(cmd, self.log, self.root), "mix")
        if track and track["path"].name != kept:
            music_mod.write_track(record, track["path"].name)
            music_mod.write_track(last, track["path"].name)
        return "done"

    def step_qa(self):
        if fresh(self.qa_json, [self.final]) and not self.forced:
            return "skipped"
        code = run_cmd([node(), "tools/qa.mjs", self.slug, "--video", self.final, "--json"], self.log, self.root)
        if code not in (0, 1):          # 1 = QA found a failure; the report is still written
            raise StepFailed(f"qa could not run (exit {code})")
        if not fresh(self.qa_json, [self.final]):
            raise StepFailed(f"qa wrote no new qa.json for this video (exit {code})")
        return "done"

    def qa_result(self):
        return (read_json(self.qa_json, {}) or {}).get("result", "unknown")

    def qa_checked_final(self):
        """True when qa.json says it measured this very final video (qa.mjs --video writes measured.video.file)."""
        f = (((read_json(self.qa_json, {}) or {}).get("measured") or {}).get("video") or {}).get("file")
        try:
            return bool(f) and Path(f).resolve() == self.final.resolve()
        except (OSError, ValueError):
            return False

    def step_preview(self):
        """The picture critic on stills drawn from the page (tools/still.mjs) before the long render: the same frame
        times, widths, judge, repairs and best-version pick as the critic step (pipeline/critic.py, name "preview");
        each repair is validated and timed again before new stills. A show that still fails stops the run here
        (PictureFailed, exit 7), so it is never rendered."""
        if not self.settings.get("critic", True):
            return "skipped (critic: false)"
        state = read_json(self.preview_json, {}) or {}
        ins = [self.dir / "show.json", self.dir / "words.json"]
        # The critic's own repairs (critic.json saved right after each write to show.json) do not call for a new
        # preview: on a files-mode resume it would judge, and could repair, the show the critic is still working on.
        # --from-step redoes a finished preview, but not once an unfinished critic has begun on this show: running the
        # same command again for the critic's reply would otherwise ask a new preview reply and could repair the show.
        critic_busy = fresh(self.critic_json, ins) and not (read_json(self.critic_json, {}) or {}).get("done")
        if (state.get("done") and (fresh(self.preview_json, ins) or fresh(self.critic_json, ins))
                and (not self.forced or critic_busy)):
            self._picture_gate(state, "the stills before render")
            return "skipped"
        # A show made before the preview step existed (no preview.json) that is already rendered, or already in the
        # critic (critic.json saved at its newest show.json): judging stills now would cost a call and could repair
        # a show the critic is still working on.
        if (not self.preview_json.exists() and not self.forced
                and (fresh(self.critic_json, ins) or fresh(self.mp4, ins))):
            return "skipped (made before the preview step)"

        def retime():
            self.step_timeline()    # validate + timeline (it reruns: the repair made show.json newer)
            self.forced = False
        state = self._critic("preview", retime, self._still_frames, qa_ok=None)
        self._picture_gate(state, "the stills before render")
        return "done"

    def _still_frames(self, _video, words, timeline, out_dir):
        """critic.grab_frames, but drawn from the page: ONE tools/still.mjs call for every time, then each picture
        scaled to the critic's width (s*.jpg 540, t*.jpg 280) with the same ffmpeg settings as a video frame."""
        # timeline.json's duration is the show's rounded to 0.01 (up to 0.005 s over it); still.mjs caps at the show's own
        # duration - 0.05 and names the file after the capped time, so stay 0.07 s short: still.mjs never moves a time.
        wanted, end = [], timeline.get("duration", 1e9) - 0.07
        frames = critic_mod.grab_frames(None, words, timeline, out_dir,
                                        grab=lambda _v, t, dest: wanted.append((f"{min(t, end):.2f}", Path(dest))))
        tmp = Path(out_dir) / "stills"
        shutil.rmtree(tmp, ignore_errors=True)
        if not wanted:
            return frames
        # shortcut: no render lock here (render.mjs is not run through one either); add it to both if runs overlap.
        self._check(run_cmd([node(), "tools/still.mjs", self.slug, "--at", ",".join(t for t, _ in wanted),
                             "--size", STILL_SIZE, "--out", tmp], self.log, self.root), "still")
        for t, dest in wanted:
            png = tmp / f"{self.slug}-{t}.png"
            if not png.is_file():
                raise StepFailed(f"still.mjs drew no picture for {t} s ({png.name} is missing)")
            width = critic_mod.FRAME_WIDTH if dest.name.startswith("s") else critic_mod.TRANSITION_WIDTH
            try:
                critic_mod._ffmpeg_frame(png, 0, dest, width)
            except RuntimeError as e:     # its own text says "at 0.00 s" (a png has one frame); keep only ffmpeg's part
                raise StepFailed(f"could not scale the still for {t} s ({png.name}): {str(e).partition(': ')[2] or e}")
        return frames

    def step_critic(self):
        """Judge a frame per sentence of the finished video, repair the show and render again if some fail, up to two
        rounds (see pipeline/critic.py). A video that still fails stops the run (PictureFailed, exit 7): it is not
        finished and never uploaded; review.md says what failed."""
        if not self.settings.get("critic", True):
            return "skipped (critic: false)"
        state = read_json(self.critic_json, {}) or {}
        if state.get("done") and fresh(self.critic_json, [self.final]) and not self.forced:
            self._picture_gate(state, "the finished video")
            return "skipped"

        def rebuild():
            for step in (self.step_timeline, self.step_render, self.step_mix, self.step_qa):
                step()
            self.forced = False     # --from-step forces the re-render once, not on every rebuild
        state = self._critic("critic", rebuild, None, qa_ok=lambda: self.qa_result() != "fail")
        self._picture_gate(state, "the finished video")
        return "done"

    def _critic(self, name, rebuild, grab, qa_ok):
        """critic_mod.critic_step for the step `name` ("preview" or "critic"); a wait or an unreadable reply stops the
        run with exit 4."""
        # no unlink when forced: critic_step restarts a finished state itself and resumes an unfinished one
        from . import writer
        ws = writer.load_settings(self.root / "settings.yaml")    # ws["model"]: what files-mode calls are priced as
        # A new call function per step: files mode numbers reply files per call object, so the critic's numbers must
        # not depend on whether the preview ran in the same process.
        complete = llm.make_complete(self.args.llm or self.settings["llm_mode"], self.dir,
                                     model=ws["model"], effort=ws["effort"])
        try:
            state = critic_mod.critic_step(self.dir, self.final, complete, writer.validate_show, rebuild,
                                           repairs=int(self.settings.get("critic_repairs", critic_mod.MAX_REPAIRS)),
                                           grab=grab, qa_ok=qa_ok, price_model=ws["model"], name=name,
                                           judge_tries=2 if (self.args.llm or self.settings["llm_mode"]) == "api" else 1)
        except llm.WaitingForReply as e:
            self._review_while_waiting()
            raise WaitingForReply(f"the {name} is waiting for a reply file: {e.reply_path}")
        if not state.get("done"):
            self._review_while_waiting()
            raise WaitingForReply(f"the {name} reply could not be read ({state.get('error')}); "
                                  "fix the reply file and run the same command again")
        return state

    def _picture_gate(self, state, what):
        """Fail closed: the kept show must pass every sentence and shot change. A critic skipped because qa failed
        first passes here unjudged: the upload gate refuses that video, but with --no-upload the run ends "finished"
        (and a queued topic is marked done) without a picture verdict."""
        verdict = critic_mod.final_verdict(state)
        if verdict is None and state.get("skipped"):
            return
        bad = critic_mod.fail_text(verdict) if verdict else "the critic left no verdict"
        if bad:
            self._review_while_waiting()
            raise PictureFailed(f"the picture critic still fails {what}{critic_mod.after_repairs(state)}: {bad}")

    def _review_while_waiting(self):
        """The run stops here, before step_review: refresh review.md now so it does not describe an older run."""
        try:
            self.step_review()
        except Exception as e:      # a review.md that cannot be written must not hide the wait (exit 4)
            self.log.say(f"review.md was not refreshed: {e}")

    def cost_total(self):
        """(writer $, critic $, total $, any part an estimate): the one per-video cost, from writer.json, critic.json
        and preview.json (the critic's figure includes its preview on stills)."""
        w = read_json(self.dir / "writer.json", {}) or {}
        c_usd, c_est = critic_mod.cost_total(read_json(self.critic_json))
        p_usd, p_est = critic_mod.cost_total(read_json(self.preview_json))
        c_usd, c_est = round(c_usd + p_usd, 6), c_est or p_est
        w_usd = w.get("cost_usd") or 0
        return w_usd, c_usd, round(w_usd + c_usd, 4), bool(w.get("cost_is_estimate")) or c_est

    def cost_line(self):
        w, c, total, est = self.cost_total()
        return f"${total:.4f}{' (estimate)' if est else ''} (writer ${w:.4f} + critic ${c:.4f})"

    def step_review(self):
        qa = read_json(self.qa_json, {}) or {}
        video = (qa.get("measured") or {}).get("video") or {}
        w = read_json(self.dir / "writer.json", {}) or {}
        up = read_json(self.uploaded)
        lines = [
            REVIEW_MARK[0], "## Pipeline run", "",
            f"- Topic: {self.topic}",
            f"- Final video: `{self.final.as_posix()}`",
            f"- Length: {video.get('videoSeconds', '?')} s, loudness: {video.get('lufs', '?')} LUFS",
            f"- Picture check: **{qa.get('result', 'not run')}** ({len(qa.get('findings') or [])} findings, see `out/qa.json` and `out/qa-sheet.jpg`)",
            f"- Writer status: {w.get('status', '?')}" + (" (its own picture check could not run)" if w.get("qa_not_run") else ""),
            *(critic_mod.preview_lines(read_json(self.preview_json)) if self.settings.get("critic", True) else []),
            *(critic_mod.review_lines(read_json(self.critic_json)) if self.settings.get("critic", True) else []),
            f"- Cost for this video: {self.cost_line()}",
            f"- Upload: {('private, https://youtu.be/' + up['id']) if up else 'not uploaded'}",
            REVIEW_MARK[1], "",
        ]
        block = "\n".join(lines)
        old = self.review.read_text(encoding="utf-8") if self.review.exists() else f"# Review: {self.slug}\n\n"
        if REVIEW_MARK[0] in old and REVIEW_MARK[1] in old:
            a, rest = old.split(REVIEW_MARK[0], 1)
            _, b = rest.split(REVIEW_MARK[1], 1)
            new = a + block + b.lstrip("\n")
        else:
            new = old.rstrip("\n") + "\n\n" + block
        self.review.write_text(new, encoding="utf-8")
        return "done"

    def step_upload(self):
        if self.uploaded.exists():
            return "skipped"
        if self.args.no_upload:
            return "skipped (--no-upload)"
        w = read_json(self.dir / "writer.json", {}) or {}
        if w.get("fallback_note"):
            raise StepFailed(f"the show is a fallback ({w['fallback_note']}), so it is never uploaded")
        if self.qa_result() == "fail":
            raise StepFailed("the picture check failed, so the video is not uploaded (see out/qa.json)")
        # Only a final picture check of this very video that ran and passed (pass or warn) lets it out, whatever the
        # writer's own check said: a crashed qa.mjs writes no qa.json (or leaves an old one), so the file must exist
        # and be newer than the video.
        if not (fresh(self.qa_json, [self.final]) and self.qa_result() in ("pass", "warn") and self.qa_checked_final()):
            raise StepFailed("there is no fresh passing final picture check of this video "
                             "(out/qa.json), so it is not uploaded")
        from . import upload
        try:
            vid = upload.upload_video(self.final, w.get("title") or self.topic, w.get("description", ""), w.get("tags", []),
                                      self.settings, say=lambda m: self.log.say(m))
        except (upload.ChannelGuardError, upload.LoginError) as e:
            raise Stop(str(e))
        self.uploaded.write_text(json.dumps({"id": vid, "url": f"https://youtu.be/{vid}", "privacy": "private"}, indent=2), encoding="utf-8")
        self.log.say(f"uploaded (private): https://youtu.be/{vid}")
        return "done"

    def _check(self, code, name):
        if code != 0:
            raise StepFailed(f"{name} exited with code {code}")

    def run(self, from_step=None):
        if (self.args.llm or self.settings["llm_mode"]) == "files":
            llm.FilesLlm(self.dir)     # raises ForeignLlmFolder before anything is deleted or any step runs; main() stops
        if from_step == "writer":       # a new show: drop any old critic and preview state and show.before.json
            shutil.rmtree(self.dir / "out" / "critic", ignore_errors=True)
            shutil.rmtree(self.dir / "out" / "preview", ignore_errors=True)
            (self.dir / "music.json").unlink(missing_ok=True)   # the new script's mood picks its own track
        for i, name in enumerate(STEPS, 1):
            if from_step and name == from_step:
                self.forced = True
            t0 = time.time()
            self.log.say(f"[{i}/{len(STEPS)}] {name} ...")
            result = getattr(self, "step_" + name)()
            self.log.say(f"[{i}/{len(STEPS)}] {name}: {result} ({time.time() - t0:.0f}s)")
        # the review is written before upload so it exists even if upload fails; refresh it once uploaded
        if self.uploaded.exists():
            self.step_review()


# ---------- the whole run ----------

def main(argv=None, root=ROOT):
    ap = argparse.ArgumentParser(prog="pipeline.run", description="Make a video from the next queued topic.")
    ap.add_argument("--topic")
    ap.add_argument("--slug")
    ap.add_argument("--from-step", choices=STEPS)
    ap.add_argument("--no-upload", action="store_true")
    ap.add_argument("--llm", choices=["api", "files"])
    # Local testing only (never in the GitHub workflow): render a fallback show instead of failing the topic.
    ap.add_argument("--allow-fallback", action="store_true")
    try:
        args = ap.parse_args(argv)
    except SystemExit as e:
        return EXIT_USAGE if e.code else 0
    root = Path(root)
    settings = load_settings(root / "settings.yaml")
    q = queue_mod.Queue(root / "queue")

    # Work list: topics already in progress (resume) first, then pending, oldest first.
    if args.topic:
        work = [(args.slug or queue_mod.slugify(args.topic), args.topic, False)]
    else:
        work = [(s, d["topic"], True) for s, d in q.in_progress()] + [(s, d["topic"], True) for s, d in q.pending()]
        if args.slug:
            work = [w for w in work if w[0] == args.slug]
    if not work:
        print("Nothing to do: the queue is empty (queue/pending/).")
        return EXIT_EMPTY

    limit = 1 if args.topic else int(settings["max_topics_per_run"])
    made = failed = props = pictures = 0
    for slug, topic, queued in work[:limit]:
        print(f"== {slug}: {topic}")
        if queued and q.path("pending", slug).exists():
            q.claim(slug)
        show = Show(slug, topic, args, settings, root)
        try:
            show.run(args.from_step)
            if queued:
                q.finish(slug, "done")
            made += 1
            print(f"finished: {show.final} (cost {show.cost_line()})")
        except WaitingForReply as e:
            print(f"WAITING: {e}. Add the reply file, then run the same command again.")
            return EXIT_WAITING
        except NeedsProps as e:
            props += 1
            print(f"needs props: {e}")
            if queued:
                q.finish(slug, "needs-props", str(e))
        except (Stop, llm.ForeignLlmFolder) as e:
            print(f"STOPPED: {e}")
            if queued:
                q.release(slug)
            return EXIT_GUARD
        except PictureFailed as e:
            pictures += 1
            show.log.say("PICTURE FAILED " + str(e))
            # never --from-step writer: that would write the show again over the hand-fixed show.json
            # carry this run's own safe flags, so a --no-upload run does not turn into one that uploads
            flags = "".join([" --no-upload" if args.no_upload else "", f" --llm {args.llm}" if args.llm else "",
                             " --allow-fallback" if args.allow_fallback else ""])
            if queued:    # --topic would leave the topic in queue/failed/ for good; pending/ + --slug re-runs this show and finishes it
                again = (f'This topic moved to queue/failed/. To run this show again: move queue/failed/{slug}.json back to '
                         f'queue/pending/, then run: python -m pipeline.run --slug {slug}{flags}')
            else:
                again = f'To run it again, without --from-step writer: python -m pipeline.run --topic "{topic}" --slug {slug}{flags}'
            print(f"PICTURE FAILED, not finished: {e}\n  Fix show.json (see {show.review}). {again}")
            if queued:
                q.finish(slug, "failed", f"PictureFailed: {e}", show.log.tail())
        except Exception as e:
            failed += 1
            reason = f"{type(e).__name__}: {e}"
            show.log.say("FAILED " + reason)
            print(f"failed: {reason}\n  details: {show.log.path}")
            if queued:
                q.finish(slug, "failed", reason, show.log.tail())
    print(f"summary: {made} made, {props} need props, {failed} failed, {pictures} failed the picture critic")
    if pictures:                    # a failing picture always needs the owner, even when another topic was made
        return EXIT_PICTURE
    if made:
        return EXIT_OK
    if failed:
        return EXIT_FAILED
    return EXIT_NEEDS_PROPS


if __name__ == "__main__":
    sys.exit(main())
