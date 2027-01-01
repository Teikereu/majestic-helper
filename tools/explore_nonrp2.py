import re, html

p = r'C:\Users\admin\AppData\Local\Temp\gigatool\nonrp-memphis.html'
s = open(p, encoding='utf-8').read()
print('len', len(s))
t = re.search(r'<title>(.*?)</title>', s, re.S)
print('title', html.unescape(t.group(1)) if t else '?')
links = []
for u in re.findall(r'href="([^"]+)"', s):
    u = html.unescape(u)
    if re.match(r'^/wiki-majestic/zakony/memphis/\d+', u) and u not in links:
        links.append(u)
print('law links', len(links))
for u in links[:60]:
    i = s.find('href="' + u + '"')
    seg = re.sub(r'<[^>]+>', ' ', s[i:i+700])
    seg = html.unescape(re.sub(r'\s+', ' ', seg)).strip()
    print(u, '|', seg[:160])
for needle in ['Убийство', 'Умышленное', 'Статья 1', 'Мера пресечения', 'меры пресечения', 'наказание']:
    print(needle, s.count(needle))
# context around a law link
if links:
    i = s.find(links[0])
    print('\ncontext:\n', html.unescape(re.sub(r'\s+', ' ', s[i-300:i+700])))
print('\nscripts/meta:')
for m in re.findall(r'<script[^>]*src="([^"]+)"', s):
    if 'zakony' in m or 'page' in m:
        print(m[:200])
