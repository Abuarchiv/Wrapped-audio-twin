#!/usr/bin/env python3
"""Baut public/cities.txt aus GeoNames cities15000 (https://download.geonames.org/export/dump/, CC BY 4.0).

Aufruf: python3 tools/build-cities.py pfad/zu/cities15000.txt
Zeilenformat wie in places.js: Name;ASCII-Name|Land|Breite|Länge, größte Städte zuerst.
Städte, die schon handgepflegt in places.js stehen, bleiben draußen (dort haben sie deutsche und englische Namen).
"""
import re, sys, unicodedata
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src = (root / 'public' / 'places.js').read_text(encoding='utf-8')
raw = re.search(r'const RAW = `(.*?)`;', src, re.S).group(1)
countries = set(re.search(r"const COUNTRIES\s*=\s*'([^']+)'", src).group(1).split())

def fold(s):
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r'[^\w]+', ' ', s).strip()

have = set()
for line in raw.split('\n'):
    names, cc, _, _ = line.split('|')
    for n in names.split(';'):
        have.add((fold(n), cc))

# Gleicher Name zweimal im selben Land (Springfield): nur behalten, wenn eine Stadt klar die größte ist.
# Sonst bleibt der Name draußen und es zählt nur das Land. Lieber kein Ort als der falsche.
groups = {}
for line in open(sys.argv[1], encoding='utf-8'):
    c = line.rstrip('\n').split('\t')
    name, ascii_, lat, lon, cc, pop = c[1], c[2], float(c[4]), float(c[5]), c[8], int(c[14] or 0)
    if cc not in countries or '|' in name or ';' in name or (fold(name), cc) in have or (fold(ascii_), cc) in have:
        continue
    label = name if not ascii_ or fold(name) == fold(ascii_) and name.isascii() or ascii_ == name else f'{name};{ascii_}'
    groups.setdefault((fold(ascii_ or name), cc), []).append((pop, f'{label}|{cc}|{lat:.2f}|{lon:.2f}'))

rows = []
for g in groups.values():
    g.sort(key=lambda r: -r[0])
    if len(g) == 1 or g[0][0] >= 10 * max(g[1][0], 1):
        rows.append(g[0])

rows.sort(key=lambda r: -r[0])
out = root / 'public' / 'cities.txt'
out.write_text('\n'.join(r[1] for r in rows) + '\n', encoding='utf-8')
print(f'{len(rows)} Städte -> {out} ({out.stat().st_size // 1024} KB)')
