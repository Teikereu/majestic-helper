import os, json, sys
from build_laws import build as build_wiki, SERVER_NAMES
from build_nonrp import build_nonrp, SLUGS as NONRP_SLUGS
from build_alamantik import build_alamantik

ROOT = r'E:\madj'
WIKI_SLUGS = ['new-york', 'detroit', 'chicago', 'san-francisco', 'atlanta']
NONRP_READY = ['san-diego']
SERVER_ORDER = ['New York', 'Detroit', 'Chicago', 'San Francisco', 'Atlanta', 'San Diego', 'Los Angeles', 'Miami', 'Las Vegas', 'Washington', 'Dallas', 'Boston', 'Houston', 'Seattle', 'Phoenix', 'Denver', 'Portland', 'Orlando', 'Memphis']
KIND_ORDER = {'УК': 0, 'АК': 1, 'КоАП': 1, 'ПК': 2, 'ГК': 3, 'ДК': 4, 'НК': 5, 'ТК': 6, 'ЭК': 7, 'Конституция': 8, 'КЗ': 9}
SO = {s: i for i, s in enumerate(SERVER_ORDER)}

def main():
    wiki_laws, st1 = build_wiki(WIKI_SLUGS, write=False)
    nonrp_laws, st2 = build_nonrp(NONRP_READY, write=False)
    alap_laws, st3 = build_alamantik(WIKI_SLUGS + NONRP_READY)
    laws = wiki_laws + nonrp_laws + alap_laws
    laws.sort(key=lambda d: (SO.get(d.get('server'), 99), KIND_ORDER.get(d.get('kind'), 20), d.get('title', '')))
    total_items = sum(len(d['items']) for d in laws)
    dist = os.path.join(ROOT, 'data-dist'); appdata = os.path.join(ROOT, 'app', 'data')
    os.makedirs(dist, exist_ok=True); os.makedirs(appdata, exist_ok=True)
    txt = json.dumps(laws, ensure_ascii=False)
    open(os.path.join(dist, 'laws.json'), 'w', encoding='utf-8').write(txt)
    open(os.path.join(appdata, 'laws.json'), 'w', encoding='utf-8').write(txt)
    open(os.path.join(appdata, 'laws.js'), 'w', encoding='utf-8').write('window.MH_LAWS=' + json.dumps(laws, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('TOTAL docs', len(laws), 'items', total_items, 'size MB', round(len(txt.encode('utf-8')) / 1048576, 2))
    by = {}
    for d in laws:
        a = by.setdefault(d['server'], [0, 0]); a[0] += 1; a[1] += len(d['items'])
    for s in SERVER_ORDER:
        if s in by: print(f'{s}: {by[s][0]} docs, {by[s][1]} items')
    # sanity: servers represented
    print('servers', len(by))
    return laws

if __name__ == '__main__':
    main()
