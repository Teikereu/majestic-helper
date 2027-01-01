import os, sys, json, subprocess, time
from concurrent.futures import ThreadPoolExecutor

ROOT = r'E:\madj'
RAW = os.path.join(ROOT, 'raw', 'wiki')
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
SLUGS = ['new-york','detroit','chicago','san-francisco','atlanta','san-diego','los-angeles','miami','las-vegas','washington','dallas','boston','houston','seattle','phoenix','denver','portland','orlando','memphis']

def fetch_one(job):
    slug, did = job
    outdir = os.path.join(RAW, slug)
    path = os.path.join(outdir, did + '.html')
    if os.path.exists(path) and os.path.getsize(path) > 5000:
        return (slug, did, 'cached', os.path.getsize(path))
    os.makedirs(outdir, exist_ok=True)
    url = f'https://majestic-rp.wiki/gos-pamyatki/{slug}/{did}'
    tmp = path + '.part'
    for attempt in range(3):
        r = subprocess.run(['curl.exe', '-sS', '-L', '--compressed', '--connect-timeout', '7', '--max-time', '14', '-A', UA, '-o', tmp, '-w', '%{http_code}', url], capture_output=True, text=True)
        code = (r.stdout or '').strip()
        if code == '200' and os.path.exists(tmp) and os.path.getsize(tmp) > 5000:
            err = open(tmp, 'rb').read(400).decode('utf-8', 'ignore')
            if '<html' in err.lower() or '<!doctype' in err.lower():
                os.replace(tmp, path)
                return (slug, did, 'ok', os.path.getsize(path))
        time.sleep(0.5 * (attempt + 1))
    return (slug, did, 'fail', 0)

if __name__ == '__main__':
    slugs = sys.argv[1:] or ['new-york']
    docs = json.load(open(os.path.join(RAW, 'server-docs.json'), encoding='utf-8'))
    jobs = []
    for slug in slugs:
        for d in docs.get(slug, []):
            jobs.append((slug, d['id']))
    print('jobs', len(jobs), flush=True)
    ok = 0; fail = []
    with ThreadPoolExecutor(max_workers=12) as ex:
        for i, res in enumerate(ex.map(fetch_one, jobs), 1):
            if res[2] in ('ok', 'cached'):
                ok += 1
            else:
                fail.append(res)
            if i % 10 == 0 or i == len(jobs):
                print(i, '/', len(jobs), 'ok', ok, 'fail', len(fail), flush=True)
    print('FAILED', fail[:20])
