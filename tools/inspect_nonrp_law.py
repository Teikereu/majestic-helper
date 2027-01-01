import re, html

p = r'C:\Users\admin\AppData\Local\Temp\gigatool\nonrp-memphis-uk.html'
s = open(p, encoding='utf-8').read()
print('len', len(s))
for m in list(re.finditer(r'<h[1-4][^>]*>', s))[:12]:
    seg = s[m.start():m.start()+600]
    print('\nH:', re.sub(r'\s+', ' ', seg)[:500])
i = s.find('articleR')
print('\n--- around articleR ---\n', s[max(0,i-1200):i+4000])
print('\n--- classes around content ---')
for c in sorted(set(re.findall(r'class="([^"]+)"', s))):
    if re.search(r'rn-|art|law|doc|chapter|part|penalt|nakaz|stat', c):
        print(c)
# specific element with Статья 6.2
j = s.find('Статья 6.2')
print('\n--- around Статья 6.2 ---\n', s[max(0,j-1500):j+3500])
