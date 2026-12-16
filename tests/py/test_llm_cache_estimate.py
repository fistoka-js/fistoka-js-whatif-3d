"""pipeline/llm.py files mode: the cost estimate counts a repeated system part as a cache read."""
from pipeline import llm


def _call(f, system, user, purpose):
    n = f.count + 1
    (f.folder / f"{n:02d}-{purpose}.reply.md").write_text("answer", encoding="utf-8")
    return f.complete(system, user, purpose=purpose)


def test_repeated_system_part_is_cache_read(tmp_path):
    f = llm.FilesLlm(tmp_path)
    big = "x" * (llm.CACHE_MIN_TOKENS * 4)          # exactly the minimum cacheable length
    other = "y" * (llm.CACHE_MIN_TOKENS * 4 + 400)
    sys_tok = llm.estimate_tokens(big)

    first = _call(f, big, "u1", "show")
    assert (first.cache_write_tokens, first.cache_read_tokens) == (sys_tok, 0)
    assert first.input_tokens == llm.estimate_tokens(llm.prompt_text(big, "u1")) - sys_tok

    second = _call(f, other, "u2", "review")         # a different system part: its own cache write
    assert (second.cache_write_tokens, second.cache_read_tokens) == (llm.estimate_tokens(other), 0)

    third = _call(f, big, "u3 longer", "repair1")    # same system part as the first: read from the cache
    assert (third.cache_write_tokens, third.cache_read_tokens) == (0, sys_tok)
    assert third.input_tokens == llm.estimate_tokens(llm.prompt_text(big, "u3 longer")) - sys_tok

    # Total tokens are unchanged; only the price of the system part changes, and a repeat is cheaper.
    plain = llm.cost_usd("claude-sonnet-5-5", llm.estimate_tokens(llm.prompt_text(big, "u3 longer")), 2)
    assert llm.reply_cost(third, "claude-sonnet-5-5") < plain


def test_one_hour_purpose_puts_the_write_in_the_1h_part(tmp_path):
    f = llm.FilesLlm(tmp_path)
    big = "x" * 4000
    tok = llm.estimate_tokens(big)
    first = _call(f, big, "u", "show")                       # 1-hour purpose
    assert (first.cache_write_tokens, first.cache_write_1h_tokens) == (tok, tok)
    again = _call(f, big, "u", "repair1")                    # a read: no write at all
    assert (again.cache_write_tokens, again.cache_write_1h_tokens, again.cache_read_tokens) == (0, 0, tok)
    other = _call(f, "y" * 4000, "u", "script")              # 5-minute purpose: write, no 1h part
    assert (other.cache_write_tokens, other.cache_write_1h_tokens) == (tok, 0)
    assert llm.reply_cost(first, "claude-sonnet-5-5") > llm.reply_cost(
        llm.LlmReply("a", first.input_tokens, first.output_tokens, "files", cache_write_tokens=tok), "claude-sonnet-5-5")


def test_short_system_part_is_not_cached(tmp_path):
    f = llm.FilesLlm(tmp_path)
    short = "s" * (llm.CACHE_MIN_TOKENS * 4 - 8)     # below the minimum: the API would not cache it
    for purpose in ("a", "b"):
        r = _call(f, short, "u", purpose)
        assert (r.cache_write_tokens, r.cache_read_tokens) == (0, 0)
        assert r.input_tokens == llm.estimate_tokens(llm.prompt_text(short, "u"))


def test_new_run_writes_again(tmp_path):
    big = "z" * 4000
    _call(llm.FilesLlm(tmp_path), big, "u", "show")
    f = llm.FilesLlm(tmp_path)                       # a new run starts with an empty cache
    r = _call(f, big, "u", "show")
    assert (r.cache_write_tokens, r.cache_read_tokens) == (llm.estimate_tokens(big), 0)


def _jpeg(path, w, h):
    # SOI, one APP0 segment to skip, then SOF0 (length 11, 8 bit, height, width, 1 component)
    path.write_bytes(b"\xff\xd8\xff\xe0\x00\x04\x00\x00\xff\xc0\x00\x0b\x08" + h.to_bytes(2, "big")
                     + w.to_bytes(2, "big") + b"\x01\x01\x11\x00\xff\xd9")
    return path


def test_image_tokens_540x960_is_700(tmp_path):
    assert llm.image_tokens(_jpeg(tmp_path / "a.jpg", 540, 960)) == 20 * 35


def test_image_tokens_big_picture_is_capped(tmp_path):
    assert llm.image_tokens(_jpeg(tmp_path / "b.jpg", 4000, 4000)) <= llm.IMAGE_MAX_TOKENS


def test_files_call_counts_picture_tokens(tmp_path):
    pic = _jpeg(tmp_path / "f.jpg", 540, 960)
    f = llm.FilesLlm(tmp_path)
    (f.folder / "01-a.reply.md").write_text("answer", encoding="utf-8")
    plain = f.complete("s", "u", purpose="a")
    with_pic = llm.FilesLlm(tmp_path).complete("s", "u", purpose="a", images=[pic])
    paths = llm.estimate_tokens(llm.prompt_text("s", "u", [pic])) - llm.estimate_tokens(llm.prompt_text("s", "u"))
    assert with_pic.input_tokens - plain.input_tokens == paths + 700   # the path lines, plus the picture itself


def test_missing_or_broken_picture_uses_default_size(tmp_path):
    bad = tmp_path / "bad.jpg"
    bad.write_bytes(b"not a jpeg")
    assert llm.image_tokens(tmp_path / "gone.jpg") == 700
    assert llm.image_tokens(bad) == 700
