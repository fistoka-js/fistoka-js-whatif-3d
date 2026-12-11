"""pipeline/copy_show.py and the llm/.owner tag (pipeline/llm.py FilesLlm)."""
import pytest

from pipeline import copy_show, llm, run
from pipeline.queue import Queue


def make_show(shows, slug="old"):
    d = shows / slug
    (d / "llm").mkdir(parents=True)
    (d / "out").mkdir()
    (d / "sub" / "out").mkdir(parents=True)
    for rel in ("show.json", "review.md", "upload.json", "llm/01-script.reply.md", "out/a.mp4", "sub/out/keep.txt"):
        (d / rel).write_text(rel)
    return d


def test_copy_leaves_out_llm_out_review_at_top_level_only(tmp_path):
    src = make_show(tmp_path)
    assert copy_show.copy_show("old", "new", tmp_path) is None
    new = tmp_path / "new"
    assert (new / "show.json").read_text() == "show.json"
    assert not (new / "llm").exists() and not (new / "out").exists() and not (new / "review.md").exists()
    assert (src / "upload.json").exists() and not (new / "upload.json").exists()
    assert (new / "sub" / "out" / "keep.txt").exists()          # a nested "out" is copied: top level only
    assert (new / "show.json").stat().st_mtime == (src / "show.json").stat().st_mtime


def test_copy_refuses_existing_destination_and_missing_source(tmp_path):
    make_show(tmp_path)
    (tmp_path / "taken").mkdir()
    (tmp_path / "taken" / "mine.txt").write_text("x")
    assert "already exists" in copy_show.copy_show("old", "taken", tmp_path)
    assert [p.name for p in (tmp_path / "taken").iterdir()] == ["mine.txt"]
    assert "no such show" in copy_show.copy_show("nope", "new", tmp_path)
    assert not (tmp_path / "new").exists()


def reply_in(d, text="OLD"):
    (d / "llm").mkdir(parents=True, exist_ok=True)
    (d / "llm" / "01-script.reply.md").write_text(text)


def test_files_llm_refuses_a_folder_tagged_for_another_show(tmp_path):
    d = tmp_path / "hail-v4"
    reply_in(d)
    (d / "llm" / ".owner").write_text("hail-v2")
    with pytest.raises(llm.ForeignLlmFolder) as e:
        llm.FilesLlm(d).complete("s", "u", purpose="script")
    assert 'copied from show "hail-v2"' in str(e.value) and "copy_show" in str(e.value)


def test_files_llm_without_a_tag_replays_and_writes_the_tag(tmp_path):
    d = tmp_path / "old-show"
    reply_in(d)
    assert llm.FilesLlm(d).complete("s", "u", purpose="script").text == "OLD"
    assert (d / "llm" / ".owner").read_text() == "old-show"
    llm.FilesLlm(d)                                              # same name again: fine


def test_files_llm_treats_an_empty_tag_like_a_missing_one(tmp_path):
    d = tmp_path / "s1"
    reply_in(d)
    (d / "llm" / ".owner").write_text("  \n")                 # e.g. an interrupted write
    assert llm.FilesLlm(d).complete("s", "u", purpose="script").text == "OLD"
    assert (d / "llm" / ".owner").read_text() == "s1"


def test_run_stops_and_releases_the_topic_on_a_copied_llm_folder(tmp_path, monkeypatch, capsys):
    (tmp_path / "settings.yaml").write_text('channel_id: "UCgood"\nllm_mode: files\ncritic: false\n')
    monkeypatch.setattr(run, "run_cmd", lambda *a, **k: pytest.fail("the writer must not start"))
    q = Queue(tmp_path / "queue")
    q.add("Topic one")
    d = tmp_path / "shows" / "topic-one"
    reply_in(d)
    (d / "llm" / ".owner").write_text("other-show")
    assert run.main(["--no-upload"], root=tmp_path) == run.EXIT_GUARD
    assert 'copied from show "other-show"' in capsys.readouterr().out
    assert q.count("pending") == 1 and q.count("failed") == 0


@pytest.mark.parametrize("bad", [".", "", "../x", "A", "a/b"])
def test_copy_refuses_a_name_that_is_not_a_show_slug(tmp_path, bad):
    shows = tmp_path / "shows"
    shows.mkdir()
    make_show(shows, "a")
    assert "not a show name" in copy_show.copy_show(bad, "b", shows)
    assert "not a show name" in copy_show.copy_show("a", bad, shows)
    assert [p.name for p in shows.iterdir()] == ["a"] and not (tmp_path / "x").exists()
    assert copy_show.main([bad, "b"]) == 1


def test_writer_write_keeps_its_files_when_the_llm_folder_is_foreign(tmp_path):
    from pipeline import writer
    d = tmp_path / "shows" / "renamed"
    reply_in(d)
    (d / "llm" / ".owner").write_text("orig")
    (d / "writer.json").write_text("{}")
    (d / "review.md").write_text("r")
    with pytest.raises(llm.ForeignLlmFolder):
        writer.write("T", "renamed", mode="files", shows_dir=tmp_path / "shows", settings=writer.DEFAULTS)
    assert (d / "writer.json").exists() and (d / "review.md").exists()


def test_run_stops_before_any_step_when_the_writer_is_skipped_and_the_llm_folder_is_foreign(tmp_path, monkeypatch, capsys):
    (tmp_path / "settings.yaml").write_text('channel_id: "UCgood"\nllm_mode: files\n')   # critic on (the default)
    q = Queue(tmp_path / "queue")
    q.add("Topic one")
    d = tmp_path / "shows" / "topic-one"
    reply_in(d)
    (d / "llm" / ".owner").write_text("other-show")
    (d / "show.json").write_text('{"keep": 1}')
    (d / "writer.json").write_text('{"status": "ok", "title": "T", "description": "d", "tags": ["t"]}')
    monkeypatch.setattr(run, "run_cmd", lambda *a, **k: pytest.fail("a command ran"))
    for name in ("step_timeline", "step_render", "step_mix", "step_qa"):   # they overwrite out/ and music.json
        monkeypatch.setattr(run.Show, name, lambda self, name=name: pytest.fail(f"{name} ran before the stop"))
    monkeypatch.setattr(run.critic_mod, "critic_step", lambda *a, **k: pytest.fail("the stale reply was used"))
    assert run.main(["--no-upload"], root=tmp_path) == run.EXIT_GUARD
    assert 'copied from show "other-show"' in capsys.readouterr().out
    assert (d / "show.json").read_text() == '{"keep": 1}' and q.count("pending") == 1


def test_run_from_step_writer_stops_before_deleting_on_a_foreign_llm_folder(tmp_path, monkeypatch, capsys):
    (tmp_path / "settings.yaml").write_text('channel_id: "UCgood"\nllm_mode: files\n')
    monkeypatch.setattr(run, "run_cmd", lambda *a, **k: pytest.fail("a command ran"))
    d = tmp_path / "shows" / "t1"
    reply_in(d)
    (d / "llm" / ".owner").write_text("other")
    (d / "out" / "critic").mkdir(parents=True)
    (d / "out" / "critic" / "critic.json").write_text("{}")
    (d / "music.json").write_text("{}")
    args = ["--topic", "T", "--slug", "t1", "--from-step", "writer", "--no-upload"]
    assert run.main(args, root=tmp_path) == run.EXIT_GUARD
    assert 'copied from show "other"' in capsys.readouterr().out
    assert (d / "out" / "critic" / "critic.json").exists() and (d / "music.json").exists()


def test_writer_main_stops_with_exit_2_on_a_foreign_llm_folder(tmp_path, monkeypatch, capsys):
    from pipeline import writer
    monkeypatch.setattr(writer, "REPO", tmp_path)                # writer.main finds the shows folder from REPO
    d = tmp_path / "shows" / "w1"
    reply_in(d)
    (d / "llm" / ".owner").write_text("other")
    assert writer.main(["--topic", "T", "--slug", "w1", "--mode", "files"]) == writer.EXIT_USAGE == 2
    assert 'STOPPED: The llm folder of show "w1" was copied from show "other"' in capsys.readouterr().out
