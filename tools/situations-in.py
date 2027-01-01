"""Puts the situations in tools/situations.txt into the game (tools/game.html, between the SITS marks), after checking them.
Run it after changing situations.txt, then tools/build.py:   python3 tools/situations-in.py"""
import json, pathlib, re
here = pathlib.Path(__file__).resolve().parent
out, seen = {k: [] for k in 'GMBSW'}, set()
for n, l in enumerate((here / 'situations.txt').read_text().splitlines(), 1):
    if not l.strip() or l[0] == '#': continue
    f = l.split('|'); ends = [x.split(';') for x in f[6:]]
    assert f[0] in out and len(ends) >= 2 and all(len(x) == 4 for x in ends), (n, f[2])
    assert sum(int(x[0]) for x in ends) == 100, ('chances', n, f[2])
    assert all(-2 <= int(x[2]) <= 3 for x in ends), ('prestige', n, f[2])
    assert f[2] not in seen, ('title twice', n, f[2]); seen.add(f[2])
    assert not re.search(r'[$—"<>]', l), ('characters', n, f[2])
    out[f[0]].append([f[2], f[3], float(f[4]), f[5], [[int(a), float(b), int(c), d] for a, b, c, d in ends]])
dump = lambda x: re.sub(r'(\d)\.0\b', r'\1', json.dumps(x, ensure_ascii=False, separators=(',', ':')))
body = '/*SITS*/const SITS = {\n' + '\n'.join(k + ':[\n' + ',\n'.join(dump(x) for x in v) + '],' for k, v in out.items()) + '\n};/*SITS-END*/'
p = here / 'game.html'; s = p.read_text()
a, b = s.index('/*SITS*/'), s.index('/*SITS-END*/') + len('/*SITS-END*/')
p.write_text(s[:a] + body + s[b:])
print({k: len(v) for k, v in out.items()}, sum(len(v) for v in out.values()))
