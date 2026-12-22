"""python tools/custom/revoice.py <slug> : re-records voice.mp3 + words.json from script.txt and rewrites timing.txt (one line per sentence)."""
import json, re, subprocess, sys
from pathlib import Path
s = Path('shows') / sys.argv[1]
r = subprocess.run([sys.executable, '-m', 'pipeline.voice', str(s)], capture_output=True, text=True)
if r.returncode: sys.exit(r.stdout + r.stderr)
w = json.loads((s / 'words.json').read_text(encoding='utf8')); w = w if isinstance(w, list) else w['words']
norm = lambda x: re.sub(r'[^a-z0-9]', '', x.lower())
sents = re.split(r'(?<=[.?!])\s+', ' '.join((s / 'script.txt').read_text(encoding='utf8').split())); i = 0; out = []
for q in sents:
    want, a, got = norm(q), i, ''
    while got != want:
        assert i < len(w) and want.startswith(got), f'words do not match the script at: {q}'
        got += norm(w[i]['text']); i += 1
    out.append(f"{w[a]['start']:.2f}-{w[i-1]['end']:.2f} {q}")
assert i == len(w), 'spoken words left over'
(s / 'timing.txt').write_text('\n'.join(out) + '\n', encoding='utf8', newline='\n')
print(sys.argv[1], len(out), 'sentences,', len(w), 'words, last word ends', w[-1]['end'])
