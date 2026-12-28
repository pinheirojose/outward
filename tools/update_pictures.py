#!/usr/bin/env python3
"""Fetch new NASA Astronomy Pictures of the Day into ../pod.

  update_pictures.py            fetch what is missing, print the files to publish as JSON
  update_pictures.py --done     remember the current files as published
  update_pictures.py --pt FILE  merge Portuguese texts, {date: {t, x, f: 1}}, into pod/pt.json
  update_pictures.py --since 2026-09-01   go back further
  update_pictures.py --archive  rebuild the list of every title since 1995 (slow, once)
"""
import base64, concurrent.futures as cf, datetime as dt, hashlib, html, json, pathlib, re, sys, time, urllib.error, urllib.parse, urllib.request
ROOT = pathlib.Path(__file__).resolve().parent.parent; POD = ROOT / 'pod'; IMG = POD / 'img'; SEEN = ROOT / 'tools' / 'published.json'
API = 'https://science.nasa.gov/wp-json/wp/v2/apod-basic'; PRE = 'https://science.nasa.gov/image-article/apod-'

def get(url, tries=4):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(urllib.parse.quote(url, safe=':/?&=%+,;@~'), headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            if i == tries - 1: raise
        except Exception:
            if i == tries - 1: raise
        time.sleep(2 * (i + 1))
code = lambda d: d.strftime('%y%m%d')
plain = lambda h: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', h or ''))).strip()
def sized(u, w): return u.replace('/content/dam/science/', '/dynamicimage/assets/science/') + f'?w={w}' if '/content/dam/science/' in u and not u.lower().endswith('.gif') else u
def picture(u, w):
    if not u or not re.match(r'https://([\w-]+\.)*nasa\.gov/', u): return None
    b = get(sized(u, w))
    if not b: return None
    import io
    from PIL import Image
    im = Image.open(io.BytesIO(b)); im = im.convert('RGB'); im.thumbnail((w, w)); o = io.BytesIO(); im.save(o, 'JPEG', quality=78 if w > 400 else 68); return o.getvalue()
def span(a, b):
    out, p = [], 1
    while True:
        r = json.loads(get(f'{API}?date_from={code(a)}&date_to={code(b)}&per_page=25&page={p}') or b'[]'); out += r
        if len(r) < 25: return out
        p += 1
def save(p, o): p.write_text(json.dumps(o, ensure_ascii=False, separators=(',', ':')))
load = lambda p, d: json.loads(p.read_text()) if p.exists() else d

def entry(x):
    d, big = x['date'], picture(x['hdurl'], 1280)
    text = re.sub(r"\s*Tomorrow.{0,3}s? ?(picture|image)?:[^.]*$", '', re.sub(r'^Explanation:\s*', '', plain(x['explanation'])))
    e = {'t': plain(x['title']), 'x': text, 'c': plain(x['credit']), 'a': plain(x['alt']), 'l': x['permalink']}
    if x['media_type'] == 'video': e['v'] = 1
    if big:
        (IMG / f'{d}.jpg').write_bytes(big); e['i'] = 1; e['s'] = base64.b64encode(picture(x['hdurl'], 200)).decode()
    return d, e

def main():
    IMG.mkdir(parents=True, exist_ok=True); today = dt.date.today(); arg = sys.argv[1:]
    files = lambda: {str(p.relative_to(ROOT)): hashlib.sha1(p.read_bytes()).hexdigest() for p in sorted(POD.rglob('*')) if p.is_file()}
    if '--done' in arg: save(SEEN, files()); print('remembered'); return
    if '--pt' in arg:
        new = json.loads(pathlib.Path(arg[arg.index('--pt') + 1]).read_text()); assert all(v['t'] and v['x'] for v in new.values())
        save(POD / 'pt.json', dict(sorted({**load(POD / 'pt.json', {}), **new}.items()))); print('merged', *new); return
    if '--archive' in arg:
        years = [(dt.date(y, 1, 1), min(dt.date(y, 12, 31), today)) for y in range(1995, today.year + 1)]
        with cf.ThreadPoolExecutor(5) as ex: allx = [x for r in ex.map(lambda s: span(*s), years) for x in r]
        save(POD / 'archive.json', sorted([x['date'], plain(x['title']), x['permalink'].replace(PRE, '')] for x in allx)); print(len(allx), 'titles')
    since = dt.date.fromisoformat(arg[arg.index('--since') + 1]) if '--since' in arg else today - dt.timedelta(days=10)
    # NASA may already be on tomorrow's or still on yesterday's date: ask for a day either side.
    found = [x for x in span(since, today + dt.timedelta(days=1))]; months, failed = {}, []
    for x in found: months.setdefault(x['date'][:7], []).append(x)
    for m, xs in months.items():
        p = POD / f'{m}.json'; have = load(p, {}); todo = [x for x in xs if x['date'] not in have or not have[x['date']].get('i')]
        def one(x):
            try: return entry(x)
            except Exception as e: failed.append(f"{x['date']}: {e}")
        with cf.ThreadPoolExecutor(6) as ex: have.update(dict(r for r in ex.map(one, todo) if r))
        if todo: save(p, dict(sorted(have.items(), reverse=True)))
    # The same calendar day in other years, for today and the days ahead (a cushion if a run is missed).
    p = POD / 'years.json'; old = load(p, {}); new = {}
    for k in range(-1, 5):
        d = today + dt.timedelta(days=k); key = d.strftime('%m-%d')
        if key in old: new[key] = old[key]; continue
        row = []
        for y in range(d.year - 1, 1994, -1):
            if len(row) == 8: break
            try:
                r = get(f'{API}/{str(y)[2:]}{d:%m%d}'); x = json.loads(r) if r else None; s = x and picture(x['hdurl'], 360)
                if s: row.append({'d': x['date'], 't': plain(x['title']), 'l': x['permalink'], 's': base64.b64encode(s).decode()})
            except Exception: pass
        new[key] = row
    if new != old: save(p, new)
    seen = load(SEEN, {}); ch = [f for f, h in files().items() if seen.get(f) != h]
    pt = load(POD / 'pt.json', {}); todo_pt = [{'date': d, 'title': e['t'], 'text': e['x']} for q in sorted(POD.glob('????-??.json'))[-2:] for d, e in load(q, {}).items() if d not in pt]
    print(json.dumps({'newest': max(x['date'] for x in found) if found else None, 'failed': failed, 'translate': todo_pt, 'publish': [{'as': f, 'path': '/mnt/project-files/universe-journey/' + f} for f in ch]}))
main()
