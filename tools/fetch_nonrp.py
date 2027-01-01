import os, re, json, subprocess, time, sys
from concurrent.futures import ThreadPoolExecutor

ROOT = r'E:\madj'
RAW = os.path.join(ROOT, 'raw', 'nonrp')
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
BASE = 'https://non-rp.com/wiki-majestic/zakony'
SLUGS = ['san-diego', 'los-angeles', 'miami', 'las-vegas', 'washington', 'dallas', 'boston', 'houston', 'seattle', 'phoenix', 'denver', 'portland', 'orlando', 'memphis']

def curl(url, dest, max_time=45):
    tmp = dest + '.part'
    r = subprocess.run(['curl.exe', '-sS', '-L', '--compressed', '--connect-timeout', '8', '--max-time', str(max_time), '-A', UA, '-o', tmp, '-w', '%{http_code}', url], capture_output=True, text=True)
    code = (r.stdout or '').strip()
    if code == '200' and os.path.exists(tmp) and os.path.getsize(tmp) > 3000:
        os.replace(tmp, dest)
        return True, code
    return False, code or (r.stderr or '').strip()[:80]

def fetch_server(slug):
    d = os.path.join(RAW, slug)
    os.makedirs(d, exist_ok=True)
    path = os.path.join(d, '_server.html')
    if os.path.exists(path) and os.path.getsize(path) > 3000:
        html = open(path, encoding='utf-8').read()
    else:
        for attempt in range(4):
            ok, code = curl(f'{BASE}/{slug}', path)
            if ok:
                html = open(path, encoding='utf-8').read()
                break
            time.sleep(1.5 * (attempt + 1))
        else:
            return slug, []
    ids = []
    for m in re.finditer(r'/wiki-majestic/zakony/' + re.escape(slug) + r'/(\d+)(?![/\d])', html):
        if m.group(1) not in ids:
            ids.append(m.group(1))
    return slug, ids

def fetch_law(job):
    slug, lid = job
    d = os.path.join(RAW, slug)
    path = os.path.join(d, lid + '.html')
    if os.path.exists(path) and os.path.getsize(path) > 5000:
        return slug, lid, 'cached', os.path.getsize(path)
    for attempt in range(4):
        ok, code = curl(f'{BASE}/{slug}/{lid}', path, 50)
        if ok:
            s = open(path, encoding='utf-8', errors='ignore').read()
            if 'id="bodyR"' in s and 'articleR' in s:
                return slug, lid, 'ok', os.path.getsize(path)
        time.sleep(1.2 * (attempt + 1))
    return slug, lid, 'fail:' + str(code), 0

if __name__ == '__main__':
    print('fetching server pages...', flush=True)
    all_jobs = []
    counts = {}
    for slug in SLUGS:
        s, ids = fetch_server(slug)
        counts[s] = len(ids)
        for lid in ids:
            all_jobs.append((s, lid))
        print('server', s, 'laws', len(ids), flush=True)
    print('TOTAL docs to fetch:', len(all_jobs), flush=True)
    ok = 0; fail = []
    with ThreadPoolExecutor(max_workers=10) as ex:
        for i, res in enumerate(ex.map(fetch_law, all_jobs), 1):
            if res[2] in ('ok', 'cached'):
                ok += 1
            else:
                fail.append(res)
            if i % 25 == 0 or i == len(all_jobs):
                print(i, '/', len(all_jobs), 'ok', ok, 'fail', len(fail), flush=True)
    print('FAILED', fail[:30], flush=True)

