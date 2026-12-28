#!/usr/bin/env python3
"""Fetch the source texts behind the Temple windows of Gates of Time (round 32).

    python scripts/fetch_temple_sources.py            # fetch every ref below, write data/time-quest-temple-sources.json
    python scripts/fetch_temple_sources.py --missing  # fetch only the refs not stored yet
    python scripts/fetch_temple_sources.py --only "Mishnah Tamid 3:9"   # refetch one and merge

Sefaria's v3 texts API, plain GET, version=hebrew; `he` is versions[0].text exactly
as returned, with HTML removed (an entry whose text held any says `cleaned: true`).
A Talmud page comes as a list of segments: each is stored as its own entry,
`<page>:<n>`, so a quote is always one continuous run of one entry.
Never hand-edit `he`: refetch. tests/timeQuestTempleCards.test.ts checks that every
quote the game shows is a substring of an entry, nikud and cantillation stripped.
"""
import json, re, sys, time, urllib.parse, urllib.request, datetime, pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'time-quest-temple-sources.json'

def rng(book, ch, a, b): return [f'{book} {ch}:{i}' for i in range(a, b + 1)]

REFS = (
    ['Exodus 25:23', 'Exodus 25:24', 'Exodus 25:30', 'Exodus 25:31', 'Exodus 25:32', 'Exodus 25:37', 'Exodus 25:40',
     'Exodus 26:31', 'Exodus 26:33', 'Exodus 26:35', 'Exodus 27:20', 'Exodus 30:1', 'Exodus 30:2', 'Exodus 30:3', 'Exodus 30:6',
     'Exodus 30:7', 'Exodus 30:18', 'Exodus 30:19', 'Exodus 28:40', 'Leviticus 6:2', 'Leviticus 6:3', 'Leviticus 6:5',
     'Leviticus 6:6', 'Leviticus 24:2', 'Leviticus 24:4', 'Leviticus 24:5', 'Leviticus 24:6', 'Numbers 28:4',
     'Numbers 6:23', 'Numbers 8:2']
    + rng('Mishnah Middot', 1, 1, 9) + rng('Mishnah Middot', 2, 1, 6) + rng('Mishnah Middot', 3, 1, 8)
    + rng('Mishnah Middot', 4, 1, 7) + rng('Mishnah Middot', 5, 1, 4)
    + rng('Mishnah Tamid', 1, 1, 4) + rng('Mishnah Tamid', 2, 1, 5) + rng('Mishnah Tamid', 3, 1, 9)
    + rng('Mishnah Tamid', 4, 1, 3) + rng('Mishnah Tamid', 5, 1, 6) + rng('Mishnah Tamid', 6, 1, 3)
    + rng('Mishnah Tamid', 7, 1, 4)
    + ['Mishnah Yoma 1:8', 'Mishnah Yoma 2:1', 'Mishnah Yoma 2:2', 'Mishnah Yoma 2:3', 'Mishnah Yoma 2:4',
       'Mishnah Yoma 3:1', 'Mishnah Yoma 5:1',
       'Mishnah Shekalim 5:1', 'Mishnah Shekalim 5:3', 'Mishnah Shekalim 5:4', 'Mishnah Shekalim 5:6',
       'Mishnah Shekalim 6:1', 'Mishnah Shekalim 6:5',
       'Mishnah Sanhedrin 1:6', 'Mishnah Sanhedrin 4:3', 'Mishnah Sanhedrin 4:4', 'Mishnah Sanhedrin 11:2',
       'Mishnah Menachot 3:7', 'Mishnah Menachot 11:5', 'Mishnah Menachot 11:6', 'Mishnah Menachot 11:7',
       'Mishnah Sukkah 5:2', 'Mishnah Sukkah 5:3', 'Mishnah Sukkah 5:4',
       'Pirkei Avot 5:5', 'Mishnah Kelim 1:8', 'Mishnah Kelim 1:9',
       'Yoma 33b', 'Yoma 25a', 'Menachot 28b', 'Menachot 98b']
    + rng('Mishneh Torah, The Chosen Temple', 3, 1, 18)
    + ['Mishneh Torah, The Chosen Temple 1:6', 'Mishneh Torah, The Chosen Temple 1:7',
       'Mishneh Torah, The Chosen Temple 2:1', 'Mishneh Torah, The Chosen Temple 5:17']
    + rng('Mishneh Torah, Daily Offerings and Additional Offerings', 3, 10, 13)
    + rng('Mishneh Torah, Daily Offerings and Additional Offerings', 6, 1, 11)
    + rng('Mishneh Torah, Vessels of the Sanctuary and Those who Serve Therein', 8, 1, 2)
    + ['Mishneh Torah, Vessels of the Sanctuary and Those who Serve Therein 10:1']
    # round 36: the High Priest, the parochet, the kaporet and the Holy of Holies
    + rng('Exodus', 25, 10, 22) + ['Exodus 26:32', 'Exodus 26:34', 'Exodus 28:2', 'Exodus 28:4', 'Exodus 28:6', 'Exodus 28:9', 'Exodus 28:12']
    + rng('Exodus', 28, 15, 21) + ['Exodus 28:29'] + rng('Exodus', 28, 31, 39)
    + ['Leviticus 24:8', 'Leviticus 16:2', 'Leviticus 16:4', 'Leviticus 16:12', 'Leviticus 16:13', 'Leviticus 16:17', 'Leviticus 16:23', 'Leviticus 16:24',
       'Leviticus 16:29', 'Leviticus 16:30', 'Leviticus 16:32', 'Leviticus 16:34',
       'I Kings 6:16', 'I Kings 6:19', 'I Kings 6:20', 'I Kings 8:6', 'I Kings 8:7', 'I Kings 8:9', 'II Chronicles 3:14']
    + rng('Mishnah Yoma', 1, 1, 7) + rng('Mishnah Yoma', 3, 2, 11) + rng('Mishnah Yoma', 4, 3, 6) + rng('Mishnah Yoma', 5, 2, 2)
    + rng('Mishnah Yoma', 7, 1, 5) + ['Mishnah Shekalim 6:2', 'Mishnah Shekalim 8:5']
    + ['Yoma 21b', 'Yoma 52a', 'Yoma 52b', 'Yoma 53a', 'Yoma 53b', 'Yoma 54a']
    + rng('Mishneh Torah, The Chosen Temple', 4, 1, 3) + ['Mishneh Torah, The Chosen Temple 7:22']
    + rng('Mishneh Torah, Vessels of the Sanctuary and Those who Serve Therein', 8, 3, 4)
    + rng('Mishneh Torah, Vessels of the Sanctuary and Those who Serve Therein', 9, 1, 10)
    + rng('Mishneh Torah, Service on the Day of Atonement', 1, 1, 2) + rng('Mishneh Torah, Service on the Day of Atonement', 2, 1, 3)
    + rng('Mishneh Torah, Service on the Day of Atonement', 4, 1, 2)
)

TAG = re.compile(r'<[^>]+>')

def get(ref):
    url = 'https://www.sefaria.org/api/v3/texts/' + urllib.parse.quote(ref.replace(' ', '_')) + '?version=hebrew'
    req = urllib.request.Request(url, headers={'User-Agent': 'fetch-temple-sources'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return url, json.load(r)
        except Exception as e:                                     # noqa: BLE001
            err = e; time.sleep(2 + 3 * attempt)
    raise err

def entry(ref, he_ref, v, url, text):
    clean = TAG.sub('', text).replace('&nbsp;', ' ').replace('&thinsp;', '')
    e = dict(ref=ref, sefaria_he_ref=he_ref, version=v.get('versionTitle'), version_source=v.get('versionSource'), url=url,
             he=clean.strip())
    if clean != text: e['cleaned'] = True
    return e

def fetch(ref):
    url, d = get(ref)
    vs = d.get('versions') or []
    if not vs or vs[0].get('text') in (None, '', []): raise RuntimeError(f'no Hebrew text for {ref}: {d.get("error") or d.get("warnings")}')
    v, t = vs[0], vs[0]['text']
    if isinstance(t, str): return [entry(d['ref'], d.get('heRef'), v, url, t)]
    return [entry(f'{d["ref"]}:{i + 1}', f'{d.get("heRef")}:{i + 1}', v, url, s) for i, s in enumerate(t) if isinstance(s, str) and s.strip()]

def main():
    only = sys.argv[sys.argv.index('--only') + 1:] if '--only' in sys.argv else None
    doc = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {'texts': []}
    have = {t['ref']: t for t in doc['texts']}
    failed = []
    if '--missing' in sys.argv:                                    # only the refs above that are not stored yet
        only = [r for r in REFS if r.lower() not in {k.lower() for k in have} and f'{r}:1'.lower() not in {k.lower() for k in have}]
    for ref in (only or REFS):
        try:
            for e in fetch(ref):
                e['fetched'] = datetime.date.today().isoformat(); have[e['ref']] = e
        except Exception as e:                                     # noqa: BLE001
            failed.append((ref, str(e)))
        time.sleep(.25)
    doc = {
        '_about': "The source texts behind the Temple windows of Gates of Time (round 32): the Heichal, the altar and the daily "
                  "service, and the chambers. Written by scripts/fetch_temple_sources.py from Sefaria's v3 texts API (plain GET, "
                  "version=hebrew); he is versions[0].text exactly as returned, with HTML removed ('cleaned'). A Talmud page is "
                  "stored one segment per entry. Never hand-edit he: refetch. tests/timeQuestTempleCards.test.ts checks every "
                  "quote the game shows is a substring of an entry, nikud and cantillation stripped.",
        'texts': list(have.values()),
    }
    OUT.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(len(doc['texts']), 'entries;', len(failed), 'failed')
    for f in failed: print('FAILED', f)

if __name__ == '__main__': main()
