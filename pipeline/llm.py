"""The one place the writer talks to a language model.

complete(system, user, *, purpose, max_tokens) -> LlmReply(text, input_tokens, output_tokens, model, ...)

Two modes (make_complete picks one):
  api    the Anthropic API. The key comes ONLY from the ANTHROPIC_API_KEY environment variable
         (never from a file, never printed). Costs money. The long fixed part of each prompt (the
         "system" text: rules, catalogue, examples) is marked for prompt caching, so repair rounds
         re-read it at a tenth of the price.
  files  free. Each call writes the exact prompt to shows/<slug>/llm/<n>-<purpose>.prompt.md and reads
         the answer from shows/<slug>/llm/<n>-<purpose>.reply.md. If the answer is not there yet it
         raises WaitingForReply (the writer then exits with code 4). A person or a Claude Code agent
         writes the reply file and runs the same command again; the writer replays earlier answers
         from disk and carries on. Token counts in this mode are estimates (characters / 4; each picture adds ceil(w/28) * ceil(h/28) tokens). A system
         part repeated within one run counts as a cache read, its first use as a cache write, as in api mode.

Tests pass their own fake `complete` to the writer, so nothing here runs in tests except the
files mode and the cost arithmetic.
"""
import math
import os
import re
import struct
import time
from dataclasses import dataclass, field
from pathlib import Path

# Model names and prices from the claude-api skill's model table (cached 2026-11-03).
# Dollars per million tokens: input, output, cache read, cache write (5-minute cache), cache write (1-hour cache).
# Cache write is 1.25 x input for the 5-minute cache and 2 x input for the 1-hour cache (Anthropic's standard
# rates; claude-api skill, shared/prompt-caching.md). Haiku's cache read is assumed to be
# 0.1 x input; check the pricing page before relying on it.
# Shortest prompt part the API caches: 512 tokens for all three models below (claude-api skill,
# shared/prompt-caching.md, minimum cacheable prefix table). Shorter system parts are not cached.
CACHE_MIN_TOKENS = 512
DEFAULT_MODEL = "claude-sonnet-5-5"
CHEAP_MODEL = "claude-haiku-5-5"
PRICES = {
    "claude-sonnet-5-5": {"input": 2.00, "output": 10.00, "cache_read": 0.10, "cache_write": 2.50, "cache_write_1h": 4.00},
    "claude-haiku-5-5": {"input": 0.10, "output": 0.50, "cache_read": 0.01, "cache_write": 0.125, "cache_write_1h": 0.20},
    "claude-opus-5-5": {"input": 4.00, "output": 20.00, "cache_read": 0.20, "cache_write": 5.00, "cache_write_1h": 8.00},
}

# Calls whose system part is kept in the cache for 1 hour (writes cost 2 x input instead of 1.25 x): the show system
# prompt (show, repairN, qa-repair; pipeline/writer.py) and the picture critic (critic, critic-afterN, critic-repairN,
# critic-qafixN; pipeline/critic.py; the same names with "preview" for its check on stills before render). Renders
# between critic calls take minutes, so a 5-minute cache often expires.
# Anchored on purpose: "storyboard-repair1" must stay on the 5-minute cache.
LONG_CACHE = re.compile(r"(show|qa-repair|repair\d+|(critic|preview)(-after|-repair|-qafix)?\d*)")


def cache_ttl(purpose):
    """"1h" for the purposes in LONG_CACHE, else "5m"."""
    return "1h" if LONG_CACHE.fullmatch(purpose or "") else "5m"
RETRIES = 4                 # extra tries on overload / rate limit, waiting 5, 10, 20, 40 s


class LlmError(RuntimeError):
    """The model gave no usable answer (refused, cut off, or the API failed after retries).
    .reply holds the LlmReply (with real usage) when the call finished and was billed but the answer was
    refused or cut off; None when no call finished (transport errors)."""

    def __init__(self, message="", reply=None):
        super().__init__(message)
        self.reply = reply


class WaitingForReply(BaseException):
    """files mode: the reply file for this call does not exist yet.

    A BaseException on purpose: fact_check.audit_script() turns every Exception from its LLM call
    into "audit unavailable", but waiting for a reply must stop the whole run (exit 4) instead."""

    def __init__(self, prompt_path, reply_path):
        super().__init__(f"waiting for {reply_path}")
        self.prompt_path = Path(prompt_path)
        self.reply_path = Path(reply_path)


class ForeignLlmFolder(Exception):
    """files mode: llm/.owner names another show, so the reply files in this llm folder answer that show's
    prompts. Not an LlmError or RuntimeError on purpose: the writer and critic treat those as a failed model
    round (retry, fallback show). FilesLlm raises it when it is built, before any call, so no
    `except Exception` around a call can swallow it; pipeline/run.py turns it into a stop."""


@dataclass
class LlmReply:
    text: str
    input_tokens: int
    output_tokens: int
    model: str
    purpose: str = ""
    cache_read_tokens: int = 0
    cache_write_tokens: int = 0      # the TOTAL written to the cache, whatever the TTL
    cache_write_1h_tokens: int = 0   # the part of cache_write_tokens written with the 1-hour TTL (billed at 2 x input)
    estimated: bool = False          # True when the token counts are characters / 4 for text, plus ceil(w/28) x ceil(h/28) per picture
    files: list = field(default_factory=list)


def estimate_tokens(text):
    """Rough token count: characters / 4 (good enough for cost estimates)."""
    return (len(text) + 3) // 4


IMAGE_DEFAULT_SIZE = (540, 960)      # the critic frame size: used when a file is missing or unreadable
IMAGE_MAX_EDGE, IMAGE_MAX_TOKENS = 2576, 4784   # high-resolution tier, Anthropic vision docs


def _image_size(path):
    """(width, height) from a JPEG (any SOF marker) or PNG header, stdlib only (Pillow is not installed)."""
    with open(path, "rb") as fh:
        head = fh.read(24)
        if head[:8] == b"\x89PNG\r\n\x1a\n":
            return struct.unpack(">II", head[16:24])
        if head[:2] != b"\xff\xd8":
            raise ValueError("not a jpeg or png")
        fh.seek(2)
        while True:
            b = fh.read(1)
            if not b:
                raise ValueError("no SOF marker")
            if b != b"\xff":
                continue
            m = fh.read(1)
            while m == b"\xff":
                m = fh.read(1)
            if not m:
                raise ValueError("no SOF marker")
            if m[0] in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                h, w = struct.unpack(">xxxHH", fh.read(7))
                return w, h
            if m[0] == 0x01 or 0xD0 <= m[0] <= 0xD9:   # markers without a length field
                continue
            fh.seek(struct.unpack(">H", fh.read(2))[0] - 2, 1)


def image_tokens(path):
    """Visual tokens of one picture: ceil(w/28) * ceil(h/28), after the API's downscale (vision docs)."""
    try:
        w, h = _image_size(path)
    except (OSError, ValueError, struct.error):   # old show folders get their frames overwritten or removed
        w, h = IMAGE_DEFAULT_SIZE
    if w <= 0 or h <= 0:
        w, h = IMAGE_DEFAULT_SIZE
    scale = min(1.0, IMAGE_MAX_EDGE / max(w, h))
    w, h = w * scale, h * scale
    # shortcut: the exact downscale rounding is not published; cap at the maximum, upgrade if a real run differs.
    return min(IMAGE_MAX_TOKENS, math.ceil(w / 28) * math.ceil(h / 28))


def cost_usd(model, input_tokens, output_tokens, cache_read_tokens=0, cache_write_tokens=0, cache_write_1h_tokens=0):
    """Dollars for one call. input_tokens means the uncached input only. cache_write_tokens is the total written;
    cache_write_1h_tokens of it were written with the 1-hour TTL and cost more."""
    p = PRICES.get(model, PRICES[DEFAULT_MODEL])
    return (input_tokens * p["input"] + output_tokens * p["output"] + cache_read_tokens * p["cache_read"]
            + (cache_write_tokens - cache_write_1h_tokens) * p["cache_write"]
            + cache_write_1h_tokens * p["cache_write_1h"]) / 1_000_000


def reply_cost(reply, price_model=None):
    """Cost of an LlmReply. In files mode there is no real model, so price_model says which to price as."""
    model = price_model or reply.model
    return cost_usd(model, reply.input_tokens, reply.output_tokens,
                    reply.cache_read_tokens, reply.cache_write_tokens, reply.cache_write_1h_tokens)


# ---------------------------------------------------------------- files mode

def prompt_text(system, user, images=()):
    """The exact text a person or agent reads in files mode: the system part, then the user part."""
    if images:                              # files mode cannot embed pictures: list them for the reader
        listing = "\n".join(str(i) for i in images)
        user = user.rstrip() + "\n\n=== IMAGES (open each file and look at it) ===\n\n" + listing
    return ("<!-- One LLM call. Read all of it as your instructions, then write ONLY your answer into the "
            "matching .reply.md file (same name, .reply.md instead of .prompt.md). -->\n\n"
            "=== SYSTEM ===\n\n" + system.rstrip() + "\n\n=== USER ===\n\n" + user.rstrip() + "\n")


class FilesLlm:
    """files mode. Call n writes llm/<nn>-<purpose>.prompt.md and reads llm/<nn>-<purpose>.reply.md."""

    def __init__(self, folder):
        self.folder = Path(folder) / "llm"
        self.count = 0
        self.cached = set()                 # system parts already "written to the cache" in this run
        owner = self.folder / ".owner"      # the show folder's NAME, so moving the project does not trip it
        name = Path(folder).name
        old = owner.read_text(encoding="utf-8").strip() if owner.exists() else ""
        if old:
            if old != name:
                raise ForeignLlmFolder(
                    f'The llm folder of show "{name}" was copied from show "{old}": its reply files answer '
                    f'that show\'s prompts, not this one\'s. Delete shows/{name}/llm and shows/{name}/out '
                    f'(or make the copy with python -m pipeline.copy_show) and run again.')
        else:                               # no tag yet (older show) or an empty one (interrupted write): tag now
            self.folder.mkdir(parents=True, exist_ok=True)
            owner.write_text(name, encoding="utf-8")

    def complete(self, system, user, *, purpose, max_tokens=16000, images=()):
        self.count += 1
        stem = f"{self.count:02d}-{purpose}"
        prompt_path = self.folder / f"{stem}.prompt.md"
        reply_path = self.folder / f"{stem}.reply.md"
        text = prompt_text(system, user, images)
        if reply_path.exists():
            # Replay an answer given earlier. The prompt file is left as it was answered.
            answer = reply_path.read_text(encoding="utf-8-sig")
        else:
            self.folder.mkdir(parents=True, exist_ok=True)
            prompt_path.write_text(text, encoding="utf-8")
            raise WaitingForReply(prompt_path, reply_path)
        # Price the system part the way api mode bills it (cache_control on the system block; 1-hour cache for the
        # purposes in LONG_CACHE, else 5-minute): the first call with this exact system part writes it to the cache,
        # later ones read it.
        # shortcut: assumes every repeat is a cache hit: true within the TTL (1 hour or 5 minutes), which a files run
        # does not check; a real api run can miss when the gap between two calls is longer than the TTL.
        sys_tokens = estimate_tokens(system) if system.strip() else 0
        read = write = 0
        if sys_tokens >= CACHE_MIN_TOKENS:
            if system in self.cached:
                read = sys_tokens
            else:
                write = sys_tokens
                self.cached.add(system)
        pictures = sum(image_tokens(i) for i in images)   # after the cached system part: never cache tokens
        return LlmReply(text=answer, input_tokens=max(0, estimate_tokens(text) - read - write) + pictures,
                        output_tokens=estimate_tokens(answer), model="files", purpose=purpose, estimated=True,
                        cache_read_tokens=read, cache_write_tokens=write,
                        cache_write_1h_tokens=write if cache_ttl(purpose) == "1h" else 0,
                        files=[str(prompt_path), str(reply_path)])


# ---------------------------------------------------------------- api mode

class ApiLlm:
    """api mode: the Anthropic Python SDK (pip install anthropic). Costs money on every call."""

    def __init__(self, model=DEFAULT_MODEL, effort="medium", client=None):
        self.model = model
        self.effort = effort
        self._client = client            # tests may pass a fake client

    def _get_client(self):
        if self._client is None:
            key = os.environ.get("ANTHROPIC_API_KEY", "").strip()
            if not key:
                raise LlmError("ANTHROPIC_API_KEY is not set. api mode needs it (or use --mode files).")
            import anthropic                 # imported here so files mode and tests need no SDK
            self._client = anthropic.Anthropic(api_key=key, max_retries=2)
        return self._client

    def _create(self, system, user, max_tokens, images=(), purpose=""):
        client = self._get_client()
        if images:                          # jpg paths -> image blocks, then the text
            import base64
            user = [{"type": "image", "source": {"type": "base64", "media_type": "image/jpeg",
                                                 "data": base64.b64encode(Path(i).read_bytes()).decode()}}
                    for i in images] + [{"type": "text", "text": user}]
        kwargs = dict(
            model=self.model,
            max_tokens=max_tokens,
            messages=[{"role": "user", "content": user}],
            output_config={"effort": self.effort},
        )
        if system.strip():
            # The long fixed part is cached: repair rounds (and the next video within the TTL: 1 hour for the
            # purposes in LONG_CACHE, else 5 minutes) pay about a tenth of the input price for it.
            cache = {"type": "ephemeral", "ttl": "1h"} if cache_ttl(purpose) == "1h" else {"type": "ephemeral"}
            kwargs["system"] = [{"type": "text", "text": system, "cache_control": cache}]
        return client.messages.create(**kwargs)

    def complete(self, system, user, *, purpose, max_tokens=16000, images=()):
        wait = 5
        for attempt in range(RETRIES + 1):
            try:
                msg = self._create(system, user, max_tokens, images, purpose)
                break
            except Exception as e:           # only overload / rate limit are retried
                name = type(e).__name__
                status = getattr(e, "status_code", None)
                retry = name in ("RateLimitError", "OverloadedError", "InternalServerError",
                                 "APIConnectionError", "APITimeoutError") or status in (429, 500, 502, 503, 529)
                if not retry or attempt == RETRIES:
                    raise LlmError(f"API call failed ({name}): {str(e)[:300]}") from e
                print(f"[llm] {purpose}: {name}, retrying in {wait} s")
                time.sleep(wait)
                wait *= 2
        text = "".join(b.text for b in msg.content if getattr(b, "type", "") == "text")
        u = msg.usage
        cc = getattr(u, "cache_creation", None)      # the SDK may not have it; object or dict, default 0
        w1h = (cc.get("ephemeral_1h_input_tokens") if isinstance(cc, dict)
               else getattr(cc, "ephemeral_1h_input_tokens", 0)) or 0
        reply = LlmReply(text=text, input_tokens=u.input_tokens or 0, output_tokens=u.output_tokens or 0,
                         model=self.model, purpose=purpose,
                         cache_read_tokens=getattr(u, "cache_read_input_tokens", 0) or 0,
                         cache_write_tokens=getattr(u, "cache_creation_input_tokens", 0) or 0,
                         cache_write_1h_tokens=w1h)
        if msg.stop_reason == "refusal":      # both were billed: the reply rides on the error so callers can price it
            raise LlmError(f"{purpose}: the model declined to answer", reply)
        if msg.stop_reason == "max_tokens":
            raise LlmError(f"{purpose}: the answer was cut off at max_tokens={max_tokens}", reply)
        return reply


def make_complete(mode, folder, model=DEFAULT_MODEL, effort="medium"):
    """The complete() function for a mode: 'files' (free) or 'api' (paid)."""
    if mode == "files":
        return FilesLlm(folder).complete
    if mode == "api":
        return ApiLlm(model=model, effort=effort).complete
    raise ValueError(f"unknown mode {mode!r} (use api or files)")
