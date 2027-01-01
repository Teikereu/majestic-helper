import re, html

p = r'C:\Users\admin\AppData\Local\Temp\gigatool\nonrp-memphis-uk.html'
s = open(p, encoding='utf-8').read()
i = s.find('vd-nakaz')
print('--- vd-nakaz context ---')
print(s[max(0, i-900):i+1600])
print('\n--- article 6.2 ---')
j = s.find('id="st-6-2"', s.find('id="bodyR"'))
print(s[j:j+3500])
print('\n--- FIB body ---')
p2 = r'C:\Users\admin\AppData\Local\Temp\gigatool\nonrp-memphis-fib.html'
s2 = open(p2, encoding='utf-8').read()
print('bodyR at', s2.find('id="bodyR"'), 'articleR count', s2.count('articleR'), 'chapterR count', s2.count('chapterR'))
k = s2.find('id="bodyR"')
print(s2[k:k+3500])
