import re, html

for name in ['nonrp-memphis-uk.html', 'nonrp-memphis-fib.html']:
    p = r'C:\Users\admin\AppData\Local\Temp\gigatool\\' + name
    s = open(p, encoding='utf-8').read()
    t = re.search(r'<title>(.*?)</title>', s, re.S)
    print('\n===', name, 'len', len(s), 'title', html.unescape(t.group(1)) if t else '?')
    for needle in ['Убийство', 'Умышленное', 'Статья 6.1', 'Статья 1', 'Наказание', 'наказание', 'Глава I', 'Раздел I', 'gta5', 'forum.majestic']:
        print(needle, s.count(needle))
    for needle in ['Убийство', 'Наказание', 'Раздел I']:
        i = s.find(needle)
        if i > 0:
            seg = s[max(0, i-700):i+1500]
            seg = re.sub(r'<[^>]+>', ' | ', seg)
            seg = html.unescape(re.sub(r'\s+', ' ', seg))
            print('\n--- around', needle, '---\n', seg[:1800])
            break
    print('classes with zakon/law/doc:')
    cls = sorted(set(re.findall(r'class="([^"]+)"', s)))
    print([c for c in cls if re.search(r'law|zakon|doc|article|content|text', c)][:50])
