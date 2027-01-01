import os, re, json, glob, datetime

ROOT = r'E:\madj'
RAW = os.path.join(ROOT, 'raw', 'alamantik')
SERVER_NAMES = {
    'new-york': 'New York', 'detroit': 'Detroit', 'chicago': 'Chicago', 'san-francisco': 'San Francisco',
    'atlanta': 'Atlanta', 'san-diego': 'San Diego', 'los-angeles': 'Los Angeles', 'miami': 'Miami',
    'las-vegas': 'Las Vegas', 'washington': 'Washington', 'dallas': 'Dallas', 'boston': 'Boston',
    'houston': 'Houston', 'seattle': 'Seattle', 'phoenix': 'Phoenix', 'denver': 'Denver',
    'portland': 'Portland', 'orlando': 'Orlando', 'memphis': 'Memphis',
}
DOCS = {
    'UK': ('Уголовный кодекс штата Сан-Андреас', 'УК'),
    'AK': ('Административный кодекс штата Сан-Андреас', 'АК'),
    'DK': ('Дорожный кодекс штата Сан-Андреас', 'ДК'),
    'PK': ('Процессуальный кодекс штата Сан-Андреас', 'ПК'),
}


def clean(s):
    s = str(s or '')
    s = s.replace('\u200b', '').replace('\u200c', '').replace('\u200d', '').replace('\ufeff', '').replace('\xa0', ' ')
    s = re.sub(r'[ \t\f\v]+', ' ', s)
    s = re.sub(r' *\n *', '\n', s)
    s = re.sub(r'\n{2,}', '\n', s)
    return s.strip()


def short_name(text):
    t = re.sub(r'\s+', ' ', str(text or '')).strip()
    cut = re.split(r'(?<=[.!?])\s', t)[0].strip()
    if len(cut) > 88:
        cut = cut[:86].rstrip(' ,;:-') + '…'
    return cut or 'Статья'


def build_alamantik(exclude_slugs=None):
    exclude = set(exclude_slugs or [])
    docs = []
    for p in sorted(glob.glob(os.path.join(RAW, '*.json'))):
        base = os.path.splitext(os.path.basename(p))[0]
        m = re.match(r'^(.*)-\d+$', base)
        name = m.group(1) if m else base
        slug = re.sub(r'\s+', '-', name.strip().lower())
        if slug in exclude:
            continue
        server = SERVER_NAMES.get(slug)
        if not server:
            print('skip unknown server', base, '->', slug)
            continue
        j = json.load(open(p, encoding='utf-8'))
        data = j.get('data') or {}
        upd = j.get('updatedAt')
        try:
            upd_date = datetime.datetime.fromtimestamp(upd / 1000).strftime('%d.%m.%Y') if upd else ''
        except Exception:
            upd_date = ''
        for code_key in ['UK', 'AK', 'DK', 'PK']:
            v = data.get(code_key)
            if not isinstance(v, dict): continue
            arts = v.get('articles') or []
            if not arts: continue
            title, kind = DOCS.get(code_key, (code_key, 'Кодекс'))
            doc_id = f'{slug}-{code_key.lower()}'
            items = []
            for a in arts:
                if not isinstance(a, dict): continue
                num = clean(str(a.get('code') or '').strip())
                if not num: num = str(len(items) + 1)
                nm = clean(a.get('title') or '')
                text = clean(a.get('text') or '')
                penalty = clean(a.get('penalty') or '')
                if not nm:
                    nm = short_name(text or penalty or ('Статья ' + num))
                stars_n = a.get('wanted_stars')
                try:
                    stars_n = int(stars_n) if stars_n else 0
                except Exception:
                    stars_n = 0
                stars = '★' * max(0, min(5, stars_n)) if stars_n else ''
                jur = clean(a.get('jurisdiction') or '')
                anchor = 'st-' + re.sub(r'[^0-9A-Za-zА-Яа-я]+', '-', num).strip('-')
                item = {
                    'doc': doc_id, 'num': num, 'name': nm, 'stars': stars,
                    'text': text, 'penalty': penalty, 'jurisdiction': jur,
                    'section': 'Кодекс', 'anchor': anchor,
                }
                items.append(item)
            if not items: continue
            desc = f'{title} — сервер {server}. Открытая база законов Majestic RP'
            if upd_date: desc += f', обновление {upd_date}'
            desc += '.'
            docs.append({
                'id': doc_id, 'type': 'law', 'title': title, 'server': server, 'serverSlug': slug,
                'kind': kind, 'desc': desc, 'summary': [], 'tips': [],
                'url': str(v.get('url') or ''), 'sections': [{'title': 'Кодекс', 'items': items}],
                'items': items,
            })
        print('built', slug, 'docs', sum(1 for d in docs if d['serverSlug'] == slug), flush=True)
    print('ALAMANTIK total docs', len(docs), 'items', sum(len(d['items']) for d in docs))
    return docs, {}


if __name__ == '__main__':
    laws, _ = build_alamantik()
    for d in laws[:2]:
        print(json.dumps({k: v for k, v in d.items() if k != 'items'}, ensure_ascii=False)[:500])
        print(json.dumps(d['items'][:2], ensure_ascii=False)[:700])
