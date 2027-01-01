import os, re, json, html, sys

ROOT = r'E:\madj'
RAW = os.path.join(ROOT, 'raw', 'nonrp')
SERVER_NAMES = {
    'new-york': 'New York', 'detroit': 'Detroit', 'chicago': 'Chicago', 'san-francisco': 'San Francisco',
    'atlanta': 'Atlanta', 'san-diego': 'San Diego', 'los-angeles': 'Los Angeles', 'miami': 'Miami',
    'las-vegas': 'Las Vegas', 'washington': 'Washington', 'dallas': 'Dallas', 'boston': 'Boston',
    'houston': 'Houston', 'seattle': 'Seattle', 'phoenix': 'Phoenix', 'denver': 'Denver',
    'portland': 'Portland', 'orlando': 'Orlando', 'memphis': 'Memphis',
}
SLUGS = ['san-diego', 'los-angeles', 'miami', 'las-vegas', 'washington', 'dallas', 'boston', 'houston', 'seattle', 'phoenix', 'denver', 'portland', 'orlando', 'memphis']


def clean(s):
    s = str(s or '')
    s = re.sub(r'<br\s*/?>', '\n', s, flags=re.I)
    s = re.sub(r'</(p|li|div|blockquote)>', '\n', s, flags=re.I)
    s = re.sub(r'<li[^>]*>', '• ', s, flags=re.I)
    s = re.sub(r'<[^>]+>', ' ', s)
    s = html.unescape(s)
    s = s.replace('\u200b', '').replace('\u200c', '').replace('\u200d', '').replace('\ufeff', '').replace('\xa0', ' ')
    s = s.replace('\r', '\n')
    s = re.sub(r'[ \t\f\v]+', ' ', s)
    s = re.sub(r' *\n *', '\n', s)
    s = re.sub(r'\n{2,}', '\n', s)
    return s.strip()


def inline(s):
    return re.sub(r'\s+', ' ', clean(s)).strip()


def doc_kind(title):
    t = title.lower().replace('ё', 'е')
    if 'уголовн' in t and 'кодекс' in t: return 'УК'
    if 'административн' in t and 'кодекс' in t: return 'АК'
    if 'процессуальн' in t and 'кодекс' in t: return 'ПК'
    if 'гражданск' in t and 'кодекс' in t: return 'ГК'
    if 'дорожн' in t and 'кодекс' in t: return 'ДК'
    if 'налогов' in t and 'кодекс' in t: return 'НК'
    if 'трудов' in t and 'кодекс' in t: return 'ТК'
    if 'этическ' in t and 'кодекс' in t: return 'ЭК'
    if 'конституционн' in t and 'закон' in t: return 'КЗ'
    if 'конституция' in t: return 'Конституция'
    if 'устав' in t: return 'Устав'
    if 'регламент' in t: return 'Регламент'
    if 'закон' in t: return 'Закон'
    if 'приложение' in t: return 'Приложение'
    if 'кодекс' in t: return 'Кодекс'
    return 'Документ'


def short_name(text):
    t = re.sub(r'[★]+', ' ', str(text or ''))
    t = re.sub(r'\[[^\]]{1,60}\]', ' ', t)
    t = re.sub(r'\([^)]{1,60}\)', ' ', t)
    t = re.sub(r'\s+', ' ', t).strip(' ,.;:-')
    # remove leading part marker
    t = re.sub(r'^(ч\.?\s*\d+[\d.]*|часть\s+\d+)\s+', '', t, flags=re.I)
    cut = re.split(r'(?<=[.!?])\s', t)[0].strip()
    if len(cut) > 88:
        cut = cut[:86].rstrip(' ,;:-') + '…'
    return cut or t[:88] or 'Статья'


def parse_law_html(raw, slug, lid, url):
    s = raw
    title = ''
    pod = re.search(r'<span class="lw-h1pod">([\s\S]*?)</span>', s)
    if pod:
        title = clean(pod.group(1))
    if not title:
        h1 = re.search(r'<h1[^>]*>([\s\S]*?)</h1>', s)
        title = clean(h1.group(1)) if h1 else lid
    # forum source link
    fm = re.search(r'https://forum\.majestic-rp\.ru/threads/[^"\s<\\]+', s)
    forum_url = fm.group(0) if fm else ''

    start = s.find('id="bodyR"')
    if start < 0:
        return None
    body = s[start:]
    fe = body.find('<footer')
    if fe > 0: body = body[:fe]
    # cut at first brand/promo block after the document if present
    promo = re.search(r'<div class="(?:rn-|bulk|site-)', body)
    if promo:
        # only cut if promo appears after at least one article
        if body.find('articleR') < promo.start():
            body = body[:promo.start()]

    token_re = re.compile(r'<div class="(chapterR[^"]*|articleR)"([^>]*)>')
    tokens = list(token_re.finditer(body))

    sections = []
    sec_map = {}
    items = []
    cur_section = 'Документ'
    intro = []

    def set_section(name):
        nonlocal cur_section
        name = clean(name).strip(' .')
        if not name:
            return
        cur_section = name
        if name not in sec_map:
            sec_map[name] = {'title': name, 'items': []}
            sections.append(sec_map[name])

    for idx, m in enumerate(tokens):
        kindcls = m.group(1)
        attrs = m.group(2)
        block = body[m.end(): tokens[idx + 1].start() if idx + 1 < len(tokens) else len(body)]
        aid = re.search(r'id="([^"]*)"', attrs)
        aid = aid.group(1) if aid else ''
        if kindcls.startswith('chapterR'):
            sp = re.search(r'<span[^>]*>([\s\S]*?)</span>', block)
            h2 = re.search(r'<h2[^>]*>([\s\S]*?)</h2>', block)
            sp_t = clean(sp.group(1)) if sp else ''
            h2_t = clean(h2.group(1)) if h2 else ''
            if h2_t or (sp_t and 'stub' not in kindcls):
                nm = (sp_t + '. ' + h2_t).strip(' .') if sp_t and h2_t else (h2_t or sp_t)
                set_section(nm)
            continue
        # articleR
        if aid == 'intro' or not aid:
            ps = re.findall(r'<p[^>]*>([\s\S]*?)</p>', block)
            intro = [inline(p) for p in ps if inline(p)]
            continue
        dm = re.search(r'data-n="([^"]*)"', attrs)
        num = (dm.group(1) if dm else aid[3:]).strip() or aid
        nm_m = re.search(r'<span class="lw-naz">([\s\S]*?)</span>', block)
        name = clean(nm_m.group(1)) if nm_m else ''
        stars_m = re.search(r'<span class="stars">([\s\S]*?)</span>', block)
        stars = clean(stars_m.group(1)) if stars_m else ''
        # prose paragraphs
        ps = re.findall(r'<p[^>]*>([\s\S]*?)</p>', block)
        texts = []
        pens = []
        for p in ps:
            # class may include mera
            pm = re.match(r'<p([^>]*)>', p)
            cls = ''
            if pm:
                cm = re.search(r'class="([^"]*)"', pm.group(1))
                cls = cm.group(1) if cm else ''
            txt = inline(re.sub(r'<span class="stars">[\s\S]*?</span>', ' ', p)) if 'class="stars"' in p and False else inline(p)
            # remove trailing/leading "Наказание:"
            if 'mera' in cls.split() or re.match(r'^(Наказание|Мера наказания|Ответственность)\s*:', txt, re.I):
                t = re.sub(r'^(Наказание|Мера наказания|Ответственность)\s*:\s*', '', txt, flags=re.I).strip()
                if t:
                    pens.append(t)
                continue
            if txt:
                texts.append(txt)
        # fallback if no <p>: take text of ukContent
        if not texts and not pens:
            uc = re.search(r'<div class="ukContent">([\s\S]*?)</div>\s*</div>\s*$', block)
            if uc:
                t = clean(uc.group(1))
                if t:
                    texts.append(t)
        # в некоторых документах первый абзац дублирует заголовок «Статья N. Название»
        if texts and re.match(r'^Статья\s+' + re.escape(str(num)) + r'(?![\d.])', texts[0]):
            t0 = texts[0]
            m2 = re.search(r'(?=(?:ч\.\s*\d+|Часть\s+\d+)\b)', t0)
            if m2 and m2.start() > 0:
                t0 = t0[m2.start():]
            else:
                t0 = re.sub(r'^Статья\s+[\d.]+\s*\.?\s*', '', t0)
                if name and t0.strip().lower().startswith(name.lower()):
                    t0 = t0.strip()[len(name):].strip(' .')
            texts[0] = t0
        text = clean('\n'.join(texts))
        if not text and not pens:
            continue
        if not name:
            name = short_name(text or ' '.join(pens))
        if not stars:
            sm = re.search(r'★+', block)
            if sm: stars = sm.group(0)
        item = {
            'doc': '', 'num': num, 'name': name, 'stars': stars, 'text': text,
            'penalty': clean(' '.join(pens)), 'section': cur_section, 'anchor': aid,
        }
        if cur_section not in sec_map:
            sec_map[cur_section] = {'title': cur_section, 'items': []}
            sections.append(sec_map[cur_section])
        sec_map[cur_section]['items'].append(item)
        items.append(item)

    if not items:
        return None
    doc_id = f'{slug}-{lid}'
    for it in items:
        it['doc'] = doc_id
    sections = [x for x in sections if x['items']]
    kind = doc_kind(title)
    server = SERVER_NAMES.get(slug, slug)
    intro_text = clean('\n'.join(intro))
    if intro_text:
        desc = intro_text[:220].rstrip()
        if len(intro_text) > 220: desc += '…'
    else:
        desc = f'Документ законодательной базы сервера {server}.'
    return {
        'id': doc_id, 'type': 'law', 'title': title, 'server': server, 'serverSlug': slug,
        'kind': kind, 'desc': desc, 'summary': [], 'tips': [], 'url': url, 'forumUrl': forum_url,
        'sections': sections, 'items': items,
    }


def parse_file(path, slug, lid):
    raw = open(path, encoding='utf-8', errors='ignore').read()
    url = f'https://non-rp.com/wiki-majestic/zakony/{slug}/{lid}'
    return parse_law_html(raw, slug, lid, url)


def build_nonrp(slugs=None, write=False):
    slugs = slugs or SLUGS
    laws = []
    stats = {}
    for slug in slugs:
        d = os.path.join(RAW, slug)
        if not os.path.isdir(d):
            continue
        cnt = 0; docs = 0
        for fn in sorted(os.listdir(d)):
            m = re.match(r'^(\d+)\.html$', fn)
            if not m: continue
            try:
                doc = parse_file(os.path.join(d, fn), slug, m.group(1))
            except Exception as e:
                print('ERR', slug, fn, e, file=sys.stderr)
                continue
            if not doc: continue
            laws.append(doc); docs += 1; cnt += len(doc['items'])
        stats[slug] = (docs, cnt)
        print('built', slug, 'docs', docs, 'items', cnt, flush=True)
    if write:
        write_combined(laws)
    return laws, stats


if __name__ == '__main__':
    if len(sys.argv) >= 4 and sys.argv[1] == '--test':
        slug, lid = sys.argv[2], sys.argv[3]
        doc = parse_file(os.path.join(RAW, slug, lid + '.html'), slug, lid)
        if not doc:
            print('NO DOC'); sys.exit(1)
        print('DOC', doc['id'], doc['title'], doc['kind'], 'items', len(doc['items']), 'forum', bool(doc['forumUrl']))
        print('sections', [x['title'] for x in doc['sections']][:8])
        for it in doc['items'][:3]:
            print(json.dumps(it, ensure_ascii=False)[:700])
    else:
        build_nonrp()
