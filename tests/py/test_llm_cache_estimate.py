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
