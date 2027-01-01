import re, subprocess, os, html, json, sys

CACHE = r'E:\madj\raw\mirror-rules'
os.makedirs(CACHE, exist_ok=True)
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
links = json.load(open(os.path.join(CACHE, 'topics.json'), encoding='utf-8'))
links = [l for l in links if l[0] not in ('/rules/ask',)]

def fetch(slug):
    path = os.path.join(CACHE, slug + '.html')
    if os.path.exists(path) and os.path.getsize(path) > 5000:
        return open(path, encoding='utf-8').read()
    subprocess.run(['curl.exe','-sS','-L','--compressed','--max-time','45','-A',UA,'-o',path,'https://majestic.wiki/rules/' + slug], check=True)
    return open(path, encoding='utf-8').read()

# inspect first actual topic
slug = 'osnovnye-pravila-proekta'
s = fetch(slug)
print('len', len(s), 'title', re.search(r'<title>(.*?)</title>', s).group(1) if re.search(r'<title>(.*?)</title>', s) else '?')
for pat in ['1.1', 'Первостепенная', 'Mute', 'rule-item', 'rule-card', 'data-rule']:
    i = s.find(pat)
    print('\nPAT', pat, 'at', i)
    if i >= 0:
        print(s[max(0,i-500):i+900].replace('\n',' ')[:1400])
print('\nclasses:', sorted(set(re.findall(r'class="([^"]+)"', s)))[:80])

# download all
ok = 0
for href, title, meta in links:
    slug = href.strip('/').split('/')[-1]
    try:
        t = fetch(slug)
        if len(t) > 5000: ok += 1
    except Exception as e:
        print('ERR', slug, e)
print('\ndownloaded', ok, 'of', len(links))
