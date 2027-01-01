"""Builds the page Mike reads and tries the situations on, from tools/situations.txt.   python3 tools/situations-page.py out.html
Chips below are what a player usually holds at each level; they only set the example prices. The game isn't touched."""
import json, pathlib, sys
here = pathlib.Path(__file__).resolve().parent
LV = {'G': ('Guppy', 3000), 'M': ('Minnow', 3000), 'B': ('Barracuda', 6000), 'S': ('Swordfish and Shark', 40000), 'W': ('Whale and up', 600000)}
rows = []
for l in (here / 'situations.txt').read_text().splitlines():
    if not l.strip() or l[0] == '#': continue
    f = l.split('|'); ends = [x.split(';') for x in f[6:]]
    rows.append({'l': f[0], 'a': f[1], 't': f[2], 'v': f[3], 'c': float(f[4]), 's': f[5], 'e': [[int(a), float(b), int(c), d] for a, b, c, d in ends]})
html = (here / 'situations-page.html').read_text().replace('/*DATA*/', 'const LV=' + json.dumps(LV) + ',D=' + json.dumps(rows, ensure_ascii=False) + ';')
pathlib.Path(sys.argv[1]).write_text(html)
