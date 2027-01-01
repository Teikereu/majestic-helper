import re, html

def clean(s):
    s = re.sub(r'<[^>]+>', ' ', s)
    return html.unescape(re.sub(r'\s+', ' ', s)).strip()

for name in ['nonrp-memphis-uk.html', 'nonrp-memphis-fib.html']:
    p = r'C:\Users\admin\AppData\Local\Temp\gigatool\\' + name
    s = open(p, encoding='utf-8').read()
    h1 = re.search(r'<h1[^>]*>([\s\S]*?)</h1>', s)
    pod = re.search(r'<span class="lw-h1pod">([\s\S]*?)</span>', s)
    print(name, '\n  h1:', clean(h1.group(1)) if h1 else '?', '\n  pod:', clean(pod.group(1)) if pod else '—')
    print('  forum links:', list(dict.fromkeys(re.findall(r'https://forum\.majestic-rp\.ru/[^"\s<]+', s)))[:3])

s = open(r'C:\Users\admin\AppData\Local\Temp\gigatool\nonrp-memphis.html', encoding='utf-8').read()
ids = []
for m in re.finditer(r'href="/wiki-majestic/zakony/memphis/(\d+)"', s):
    if m.group(1) not in ids:
        ids.append(m.group(1))
print('\nunique law ids', len(ids), ids)
# titles from title attributes or link text
for m in re.finditer(r'<a[^>]+href="/wiki-majestic/zakony/memphis/(\d+)"[^>]*>([\s\S]*?)</a>', s):
    t = clean(m.group(2))
    if t and len(t) > 4:
        print(m.group(1), '|', t[:110])
