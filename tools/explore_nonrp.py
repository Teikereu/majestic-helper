import re, html

p = r'C:\Users\admin\AppData\Local\Temp\gigatool\nonrp-zakony.html'
s = open(p, encoding='utf-8').read()
print('len', len(s))
for needle in ['Уголовный кодекс', 'Умышленное', 'Убийство', 'New York', 'Нью-Йорк', 'Detroit', 'Детройт', 'Memphis']:
    print(needle, s.count(needle))
links = re.findall(r'href="([^"]+)"', s)
uniq = []
for u in links:
    if u not in uniq:
        uniq.append(u)
print('\nlinks with zakon:')
for u in uniq:
    if 'zakon' in u or 'wiki-majestic' in u or 'server' in u:
        print(u[:220])
print('\nscripts:')
for m in re.findall(r'<script[^>]*src="([^"]+)"', s)[:20]:
    print(m[:200])
# find the area with server names and show a bit of text
i = s.find('Нью-Йорк')
print('\ncontext New York:', s[i-500:i+1500] if i > 0 else 'not found')
