"""Copy a show folder the safe way: python -m pipeline.copy_show SRC_SLUG DST_SLUG

Leaves out llm/ (its reply files answer the SOURCE show's prompts), out/ (its renders) and review.md
(it describes the source's render) and upload.json (a copy would count as already uploaded and
skip its own upload), at the top level only. File times are kept (shutil.copytree does),
because run.fresh() compares them. Never overwrites."""
import re
import shutil
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
SKIP = {"llm", "out", "review.md", "upload.json"}
SLUG = r"[a-z0-9][a-z0-9-]{0,60}"


def copy_show(src, dst, shows_dir=None):
    """Returns an error message, or None when the copy was made."""
    for slug in (src, dst):
        if not re.fullmatch(SLUG, slug):       # the writer's rule (pipeline/writer.py main)
            return f'"{slug}" is not a show name: use a-z, 0-9 and dashes (e.g. moon-gone)'
    shows = Path(shows_dir or REPO / "shows")
    if not (shows / src).is_dir():
        return f"{src}: no such show in {shows}"
    if (shows / dst).exists():
        return f"{dst} already exists in {shows}: nothing was copied"
    top = shows / src
    shutil.copytree(top, shows / dst, ignore=lambda d, names: SKIP & set(names) if Path(d) == top else ())
    return None


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 2:
        print("usage: python -m pipeline.copy_show SRC_SLUG DST_SLUG")
        return 2
    error = copy_show(*args)
    print(error or f"copied shows/{args[0]} to shows/{args[1]} (without llm/, out/, review.md and upload.json)")
    return 1 if error else 0


if __name__ == "__main__":
    sys.exit(main())
