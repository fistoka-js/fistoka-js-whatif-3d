"""python tools/custom/reword.py <slug> "old=>new" ... : swaps exact sentences in script.txt; each old text must occur once."""
import sys
from pathlib import Path
p = Path('shows') / sys.argv[1] / 'script.txt'; t = p.read_bytes().decode('utf8')
for a in sys.argv[2:]:
    o, n = a.split('=>'); assert t.count(o) == 1, (t.count(o), o); t = t.replace(o, n)
p.write_bytes(t.encode('utf8'))
