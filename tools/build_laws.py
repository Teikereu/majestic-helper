import os, re, json, html, sys
from html.parser import HTMLParser

ROOT = r'E:\madj'
RAW = os.path.join(ROOT, 'raw', 'wiki')
SERVER_NAMES = {
    'new-york': 'New York', 'detroit': 'Detroit', 'chicago': 'Chicago',
    'san-francisco': 'San Francisco', 'atlanta': 'Atlanta', 'san-diego': 'San Diego',
    'los-angeles': 'Los Angeles', 'miami': 'Miami', 'las-vegas': 'Las Vegas',
    'washington': 'Washington', 'dallas': 'Dallas', 'boston': 'Boston',
    'houston': 'Houston', 'seattle': 'Seattle', 'phoenix': 'Phoenix',
    'denver': 'Denver', 'portland': 'Portland', 'orlando': 'Orlando', 'memphis': 'Memphis',
}

def clean(s):
    s = html.unescape(str(s or ''))
    s = s.replace('\u200b', '').replace('\u200c', '').replace('\u200d', '').replace('\ufeff', '')
    s = s.replace('\r', '\n')
    s = re.sub(r'[ \t\f\v]+', ' ', s)
    s = re.sub(r'\n[ \t]+', '\n', s)
    s = re.sub(r'\n{3,}', '\n\n', s)
    return s.strip()

class ArticleParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocks = []
        self.in_article = False
        self.depth = 0
        self.cur = None
        self.buf = []
    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        a = dict(attrs)
        if tag == 'article':
            self.in_article = True
            self.article_attrs = a
            return
        if not self.in_article:
            return
        if tag in ('h1', 'h2', 'h3', 'p'):
            self.cur = {'tag': tag, 'attrs': a, 'parts': []}
        elif tag == 'br' and self.cur is not None:
            self.cur['parts'].append('\n')
    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag == 'article':
            self.in_article = False
            return
        if not self.in_article:
            return
        if tag in ('h1', 'h2', 'h3', 'p') and self.cur is not None and self.cur['tag'] == tag:
            text = clean(''.join(self.cur['parts']))
            if text:
                self.blocks.append({'tag': tag, 'attrs': self.cur['attrs'], 'text': text})
            self.cur = None
    def handle_data(self, data):
        if self.in_article and self.cur is not None:
            self.cur['parts'].append(data)

def doc_kind(title):
    t = title.lower().replace('ё', 'е')
    if 'уголовный кодекс' in t: return 'УК'
    if 'административных правонарушений' in t: return 'КоАП'
    if 'процессуальный кодекс' in t: return 'ПК'
    if 'гражданский кодекс' in t: return 'ГК'
    if 'дорожный кодекс' in t: return 'ДК'
    if 'налоговый кодекс' in t: return 'НК'
    if 'трудовой кодекс' in t: return 'ТК'
    if 'этический кодекс' in t: return 'ЭК'
    if 'конституционный' in t: return 'КЗ'
    if 'конституция' in t: return 'Конституция'
    if 'устав' in t: return 'Устав'
    if 'закон' in t: return 'Закон'
    if 'реестр' in t: return 'Реестр'
    if 'толкован' in t: return 'Толкование'
    return 'Документ'

def short_title(title, kind):
    t = clean(title)
    if len(t) <= 90: return t
    return t[:88].rstrip(' ,;:-') + '…'

def parse_doc(path, slug, did, url):
    raw = open(path, encoding='utf-8').read()
    p = ArticleParser()
    try:
        p.feed(raw)
    except Exception:
        pass
    blocks = p.blocks
    h1 = next((b['text'] for b in blocks if b['tag'] == 'h1'), '')
    title = clean(h1) or did
    # Ссылка на первоисточник
    forum_url = ''
    m = re.search(r'href="(https://forum\.majestic-rp\.ru/[^"#]+)"', raw)
    if m: forum_url = m.group(1)
    kind = doc_kind(title)
    server = SERVER_NAMES.get(slug, slug)
    sections = []
    items = []
    cur_section = None
    cur_article = None
    intro = []

    def ensure_section(name):
        nonlocal cur_section
        name = clean(name) or 'Документ'
        if cur_section is None or cur_section['title'] != name:
            found = next((s for s in sections if s['title'] == name), None)
            if found is None:
                found = {'title': name, 'items': []}
                sections.append(found)
            cur_section = found

    def close_article():
        nonlocal cur_article
        if not cur_article: return
        cur_article['text'] = clean('\n'.join(cur_article.pop('_text')))
        cur_article['penalty'] = clean(' '.join(cur_article.pop('_pen')))
        # если название пустое — берём первую строку текста
        if not cur_article['name']:
            first = cur_article['text'].split('\n')[0].strip()
            cur_article['name'] = short_title(first, kind) if first else 'Статья ' + cur_article['num']
        ensure_section(cur_article.pop('_section') or 'Документ')
        cur_section['items'].append(cur_article)
        items.append(cur_article)
        cur_article = None

    for b in blocks:
        tag = b['tag']; text = b['text']
        if tag == 'h1':
            continue
        if tag == 'h2':
            close_article()
            ensure_section(text)
            continue
        if tag == 'h3':
            close_article()
            attrs = b['attrs']
            aid = attrs.get('id', '')
            if not aid.startswith('st-'):
                # подзаголовок внутри статьи либо заголовок без номера
                if cur_article:
                    cur_article['_text'].append(text)
                else:
                    # заголовок раздела
                    ensure_section(text)
                continue
            m = re.match(r'^Статья\s+([0-9]+(?:\.[0-9]+)*)\.?\s*(.*)$', text, re.S | re.I)
            if m:
                num = m.group(1); name = clean(m.group(2))
            else:
                num = aid[3:]; name = text
            num = num.rstrip('.')
            # убираем звёзды рейтинга розыска из имени в отдельное поле
            stars = ''
            sm = re.search(r'★+', name)
            if sm:
                stars = sm.group(0)
                name = clean(name.replace(stars, ' ')).strip(' ,;:-')
            cur_article = {
                'doc': '', 'num': num, 'name': name, 'stars': stars,
                'text': '', 'penalty': '', 'section': cur_section['title'] if cur_section else 'Документ',
                'anchor': aid, '_text': [], '_pen': [], '_section': cur_section['title'] if cur_section else 'Документ',
            }
            continue
        if tag == 'p':
            if cur_article is None:
                intro.append(text)
                continue
            if re.match(r'^(Наказание|Ответственность)\s*:', text, re.I):
                cur_article['_pen'].append(re.sub(r'^(Наказание|Ответственность)\s*:\s*', '', text, flags=re.I))
            else:
                cur_article['_text'].append(text)
            continue
    close_article()

    doc_id = f'{slug}-{did}'
    for it in items:
        it['doc'] = doc_id
    sections = [s for s in sections if s['items']]
    intro_text = clean('\n'.join(intro))
    desc = intro_text[:220] if intro_text else f'Документ законодательной базы сервера {server}.'
    if len(intro_text) > 220:
        desc = intro_text[:217].rstrip() + '…'
    doc = {
        'id': doc_id, 'type': 'law', 'title': title, 'server': server, 'serverSlug': slug,
        'kind': kind, 'desc': desc or f'Документ законодательной базы сервера {server}.',
        'summary': [], 'tips': [], 'url': url, 'forumUrl': forum_url,
        'sections': sections, 'items': items,
    }
    return doc

def build(slugs=None, write=True):
    docs_meta = json.load(open(os.path.join(RAW, 'server-docs.json'), encoding='utf-8'))
    slugs = slugs or list(SERVER_NAMES.keys())
    laws = []
    stats = {}
    for slug in slugs:
        cnt = 0
        for d in docs_meta.get(slug, []):
            path = os.path.join(RAW, slug, d['id'] + '.html')
            if not os.path.exists(path):
                continue
            url = f'https://majestic-rp.wiki/gos-pamyatki/{slug}/{d["id"]}'
            try:
                doc = parse_doc(path, slug, d['id'], url)
            except Exception as e:
                print('ERR', slug, d['id'], e, file=sys.stderr)
                continue
            if not doc['items']:
                continue
            laws.append(doc)
            cnt += len(doc['items'])
        stats[slug] = cnt
    if write:
        dist = os.path.join(ROOT, 'data-dist')
        os.makedirs(dist, exist_ok=True)
        js = 'window.MH_LAWS=' + json.dumps(laws, ensure_ascii=False, separators=(',', ':')) + ';\n'
        open(os.path.join(dist, 'laws.json'), 'w', encoding='utf-8').write(json.dumps(laws, ensure_ascii=False))
        os.makedirs(os.path.join(ROOT, 'app', 'data'), exist_ok=True)
        open(os.path.join(ROOT, 'app', 'data', 'laws.js'), 'w', encoding='utf-8').write(js)
    return laws, stats

if __name__ == '__main__':
    args = sys.argv[1:]
    test = '--test' in args
    slugs = [a for a in args if a != '--test'] or list(SERVER_NAMES.keys())
    laws, stats = build(slugs, write=not test)
    print('docs', len(laws), 'items', sum(len(d['items']) for d in laws))
    print('per server items:', stats)
    titles = {}
    for d in laws:
        titles[d['title']] = titles.get(d['title'], 0) + 1
    print('unique titles', len(titles), 'repeated docs', sum(1 for v in titles.values() if v > 1))
    if laws:
        d = laws[0]
        print('sample doc', d['id'], d['title'], d['kind'], d['server'], 'items', len(d['items']))
        print(json.dumps(d['items'][:2], ensure_ascii=False, indent=1)[:1500])
