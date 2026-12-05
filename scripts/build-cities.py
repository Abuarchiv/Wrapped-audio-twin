#!/usr/bin/env python3
"""Builds the city files from GeoNames (https://www.geonames.org/, CC BY 4.0, see NOTICE).

Usage: python3 scripts/build-cities.py path/to/cities15000.txt path/to/alternateNamesV2.txt
Both files are public downloads from https://download.geonames.org/export/dump/ (cities15000.zip and
alternateNamesV2.zip). Nothing here runs when the site is built or served: the result is committed.

Writes public/cities.txt: every city of cities15000 that is not kept by hand, largest first. The cities kept by hand
(src/client/places-data.ts, which ships with the page) appear in it only when GeoNames knows them under more names,
with the same names and coordinates; the page adds those names to the city it already has, so that the code of every
page stays as small as it was.

Line format: names|country|latitude|longitude|aliases|shown
  names    Name;other names. The first is the German or local one, the second the international one (see places.ts).
  aliases  For a city of 100,000 people or more (or a capital): its names in the languages of the site, so that people
           find it under the name they know ("Viena", "Londres", "Moscou", "Nowy Jork").
  shown    Where the name shown in a language is not the one `cityName` would pick (the German name for German, else the
           international one): "es3,pl4" means the fourth name of names and aliases together for Spanish, the fifth for
           Polish. Names count from zero.

A language's name is the one GeoNames marks as preferred, else the first one entered. Historic names and
abbreviations never count (unless preferred: "Moscou" is a short name there). Names with a comma are left out, because a comma separates the city from its country.
"""
import re, sys, unicodedata
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src = (root / 'src' / 'client' / 'places-data.ts').read_text(encoding='utf-8')
raw = re.search(r'const BUILT_IN_CITIES = `(.*?)`;', src, re.S).group(1)
countries = set(re.search(r"const COUNTRIES[^=]*=\s*'([^']+)'", src).group(1).split())
locales = re.search(r"LOCALES = \[([^\]]+)\]", (root / 'src' / 'domain' / 'locales.ts').read_text(encoding='utf-8')).group(1)
locales = re.findall(r"'(\w+)'", locales)

BIG = 100_000  # people: below this GeoNames' names in other languages are too rarely what anyone types


def fold(s):
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r'[^\w]+', ' ', s).strip()


class Geo:
    def __init__(self, id_, name, ascii_, lat, lon, cc, pop, code):
        self.id, self.name, self.ascii, self.lat, self.lon, self.cc, self.pop, self.code = id_, name, ascii_, lat, lon, cc, pop, code


geo = {}
for line in open(sys.argv[1], encoding='utf-8'):
    c = line.rstrip('\n').split('\t')
    geo[c[0]] = Geo(c[0], c[1], c[2], float(c[4]), float(c[5]), c[8], int(c[14] or 0), c[7])

# GeoNames' names in the languages of the site: id -> language -> [(preferred, colloquial, name)] in the order they were entered.
alts = {}
for line in open(sys.argv[2], encoding='utf-8'):
    c = line.split('\t')
    if len(c) < 8 or c[1] not in geo or c[2] not in locales or c[7] == '1' or (c[5] == '1' and c[4] != '1'):  # historic names, abbreviations
        continue
    name = c[3].strip()
    if name and '|' not in name and ';' not in name and ',' not in name:
        alts.setdefault(c[1], {}).setdefault(c[2], []).append((c[4] == '1', c[6] == '1', name))


# Where GeoNames lacks what people write or has something clumsy, by GeoNames id.
MANUAL = {
    '5128581': {'aliases': ['Nova York'], 'shown': {'tr': 'New York'}},  # New York: Brazilians write Nova York; GeoNames' Turkish name is "New York kenti"
    '1861321': {'shown': {'en': 'Itabashi'}},  # Itabashi: GeoNames' English name lacks its first letter ("tabashi City")
}

# GeoNames' preferred name in a language is sometimes the name of the municipality as an office writes it ("Setagaya City",
# "Delegación Miguel Hidalgo", "District londonien d'Islington"). The name is stored on cards and read by other people, so
# it is never shown (it still finds the city, like any other alias). A suffix such as "City" is only dropped where what
# stays is a name the city already has: "Mexico City" and "Kansas City" are real names, "Iloilo City" is Iloilo.
OFFICE_PREFIX = re.compile(
    r'^(Delegación|Municipio|Distrito|District|Distretto|Borough|City of|London Borough|Arrondissement|Préfecture|Prefettura|'
    r'Provincia|Province|Condado|Comté|Contea|Communauté|Administração|Cidade do Santo Nome|Cidade Antiga|Nuestra Señora|'
    r'Mueang|Amphoe|Khett|Thanh phố|Thanh pho|Thành phố|Kabupaten|Vieille ville|Arcidiocesi)\b', re.I)
OFFICE_SUFFIX = re.compile(r'(\s+(city|district|shi|ku)|-(shi|ku))$', re.I)


def is_office_name(name, base):
    if OFFICE_PREFIX.match(name):
        return True
    m = OFFICE_SUFFIX.search(name)
    return bool(m) and fold(name[:m.start()]) in {fold(b) for b in base}


def is_big(g):
    return g.pop >= BIG or g.code == 'PPLC'


# The hand-kept cities: each one is matched to its GeoNames record (same country, a name in common, within 0.5 degrees).
built_in = []
for line in raw.split('\n'):
    names, cc, lat, lon = line.split('|')
    built_in.append((names.split(';'), cc, float(lat), float(lon)))
by_name = {}
for g in geo.values():
    for n in {fold(g.name), fold(g.ascii)}:
        by_name.setdefault((n, g.cc), []).append(g)
matched = {}  # index in built_in -> Geo
for i, (names, cc, lat, lon) in enumerate(built_in):
    near = [g for n in names for g in by_name.get((fold(n), cc), []) if abs(g.lat - lat) < 0.5 and abs(g.lon - lon) < 0.5]
    if near:
        matched[i] = max(near, key=lambda g: g.pop)
kept_by_hand = {g.id for g in matched.values()}

have = set()
for names, cc, _, _ in built_in:
    for n in names:
        have.add((fold(n), cc))

# The same name twice in one country (Springfield): keep it only if one city is clearly the largest.
# Otherwise the name stays out and only the country counts. Better no place than the wrong one.
groups = {}
for g in geo.values():
    if g.cc not in countries or '|' in g.name or ';' in g.name or g.id in kept_by_hand or (fold(g.name), g.cc) in have or (fold(g.ascii), g.cc) in have:
        continue
    groups.setdefault((fold(g.ascii or g.name), g.cc), []).append(g)
cities = []
for group in groups.values():
    group.sort(key=lambda g: -g.pop)
    if len(group) == 1 or group[0].pop >= 10 * max(group[1].pop, 1):
        cities.append(group[0])
cities.sort(key=lambda g: -g.pop)

# A name another city of the country already goes by must stay that city's: "Colonia" is not Cologne in Germany,
# if there were a Colonia there too. It would only turn a clear answer into a question.
taken = {}
for g in geo.values():
    for n in {fold(g.name), fold(g.ascii)}:
        taken.setdefault((n, g.cc), set()).add(g.id)
for i, (names, cc, _, _) in enumerate(built_in):
    for n in names:
        taken.setdefault((fold(n), cc), set()).add(f'hand{i}')


def with_names(base, g, me, hand):
    """base: the names the city already has. Returns (further names, 'es3,pl4' or '')."""
    if not is_big(g):
        return [], ''  # nothing added: every language shows what `cityName` picks
    names = list(base)
    seen = set(names)
    mine = alts.get(g.id, {})
    manual = MANUAL.get(g.id, {})
    # Hand-kept cities keep their German and English names; every other city gets GeoNames' for all languages.
    chosen = {}
    for lang in locales:
        # The one marked as preferred, else the first that is not slang ("Peterburg"); slang still finds the city.
        found = sorted((c for c in mine.get(lang, []) if not c[1] and not is_office_name(c[2], base)), key=lambda c: not c[0])
        if found and not (hand and lang in ('de', 'en')):
            chosen[lang] = found[0][2]
    chosen.update(manual.get('shown', {}))
    for n in [n for lang in locales for _, _, n in mine.get(lang, [])] + manual.get('aliases', []) + list(manual.get('shown', {}).values()):
        k = fold(n)
        # The same name written with another accent ("Pékin", "Pekín") is kept: each language shows its own.
        if len(k) < 3 or re.search(r'[/(\d]', n) or n in seen or (taken.get((k, g.cc), set()) - me):
            continue
        seen.add(n)
        names.append(n)
    index = {n: i for i, n in reversed(list(enumerate(names)))}
    shown = []
    for lang in locales:
        # What `cityName` picks without a hint: the German name for German, else the international one.
        default = 0 if lang == 'de' or len(base) < 2 else 1
        i = index.get(chosen[lang], default) if lang in chosen else default
        if i != default:
            shown.append(f'{lang}{i}')
    return names[len(base):], ','.join(shown)


rows = []
for g in cities:
    label = g.name if not g.ascii or fold(g.name) == fold(g.ascii) and g.name.isascii() or g.ascii == g.name else f'{g.name};{g.ascii}'
    base = label.split(';')
    more, shown = with_names(base, g, {g.id}, False)
    rows.append((g.pop, f'{";".join(base)}|{g.cc}|{g.lat:.2f}|{g.lon:.2f}' + (f'|{";".join(more)}|{shown}' if more or shown else '')))
hand = 0
for i, (names, cc, lat, lon) in enumerate(built_in):
    g = matched.get(i)
    if g:
        more, shown = with_names(names, g, {g.id, f'hand{i}'}, True)
        if more or shown:
            hand += 1
            rows.append((g.pop, f'{";".join(names)}|{cc}|{raw.split(chr(10))[i].split("|")[2]}|{raw.split(chr(10))[i].split("|")[3]}|{";".join(more)}|{shown}'))
rows.sort(key=lambda r: -r[0])
out = root / 'public' / 'cities.txt'
out.write_text('\n'.join(r[1] for r in rows) + '\n', encoding='utf-8')
print(f'{len(rows)} cities, {hand} of them kept by hand ({len(built_in) - len(matched)} of those have no GeoNames record: {", ".join(b[0][0] for i, b in enumerate(built_in) if i not in matched)}) -> {out} ({out.stat().st_size // 1024} KB)')
