#!/usr/bin/env python3
"""Builds public/cities.txt from GeoNames cities15000 (https://download.geonames.org/export/dump/, CC BY 4.0).

Usage: python3 scripts/build-cities.py path/to/cities15000.txt
Line format as in src/client/places-data.ts: Name;ASCII name|country|latitude|longitude, largest cities first.
Cities already kept by hand in places-data.ts are left out (there they carry German and English names).
"""
import re, sys, unicodedata
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src = (root / 'src' / 'client' / 'places-data.ts').read_text(encoding='utf-8')
raw = re.search(r'const BUILT_IN_CITIES = `(.*?)`;', src, re.S).group(1)
countries = set(re.search(r"const COUNTRIES[^=]*=\s*'([^']+)'", src).group(1).split())

def fold(s):
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r'[^\w]+', ' ', s).strip()

have = set()
for line in raw.split('\n'):
    names, cc, _, _ = line.split('|')
    for n in names.split(';'):
        have.add((fold(n), cc))

# The same name twice in one country (Springfield): keep it only if one city is clearly the largest.
# Otherwise the name stays out and only the country counts. Better no place than the wrong one.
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
print(f'{len(rows)} cities -> {out} ({out.stat().st_size // 1024} KB)')
