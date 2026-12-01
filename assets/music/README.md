# Music

Music MP3s are **never committed**: this repo is public, and `assets/music/*.mp3` is git-ignored.
`LEDGER.csv` and `tracks.yaml` are committed. GitHub runs therefore have no music yet (PLAN.md, Q7).

The mix works with no music at all: just leave out `--music` (or `music_path`).

## Ledger: `assets/music/LEDGER.csv`

One row per track, with this header:

```
file,title,artist,source URL,licence,date downloaded,proof file
```

- `file`: the MP3 name in this folder
- `source URL`: the page the track came from
- `licence`: the exact licence (for example "CC0", "YouTube Audio Library, no attribution")
- `date downloaded`: YYYY-MM-DD, optionally followed by a note in brackets when the real download date is unknown
- `proof file`: a screenshot or saved licence page kept in `assets/music/proof/`

No row, no use in a published video.

An empty field means unknown. All 15 rows are the files in the Pexels repo's `music/` folder (added in commit
`1c963bf`, 2026-10-29); every one has the ffprobe format tag `encoder=Google`. Their licence is inferred from that
tag and the owner has not confirmed it. Their date is the day they were added to the Pexels repo, not a download
date, so the real download date is unknown and the field says so.

## Tracks: `assets/music/tracks.yaml`

The pipeline picks a track only if it has a ledger row, the MP3 is in this folder and it has an entry here:

- `tags`: mood tags; the script's mood (cosmic, mysterious, hopeful, quirky) is matched against them
- `start_at`: seconds into the file where the music starts (0 if left out)
- `gain_db`: copied from the Pexels repo, not used (the mix measures the level itself)
- `unusable: true`: never picked
