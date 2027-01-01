import re, os, json, html, sys

ROOT = r'E:\madj'
CACHE = os.path.join(ROOT, 'raw', 'mirror-rules')
FORUM = r'E:\madj\raw\forum-8036.json'

def clean(s):
    s = html.unescape(str(s or ''))
    s = s.replace('\u200b', '').replace('\u200c', '').replace('\u200d', '').replace('\ufeff', '')
    s = s.replace('\r', '\n')
    s = re.sub(r'<br\s*/?>', '\n', s, flags=re.I)
    s = re.sub(r'</(p|li|div|blockquote)>', '\n', s, flags=re.I)
    s = re.sub(r'<li[^>]*>', '• ', s, flags=re.I)
    s = re.sub(r'<[^>]+>', ' ', s)
    s = s.replace('\xa0', ' ')
    s = re.sub(r'[ \t\f\v]+', ' ', s)
    s = re.sub(r'\n[ \t]+', '\n', s)
    s = re.sub(r'\n{3,}', '\n\n', s)
    return s.strip()

def short_name(text):
    t = re.sub(r'\s+', ' ', text).strip()
    # DM / DB / NLR etc.
    m = re.match(r'^([A-Za-zА-Яа-я]{2,12})\s*\(', t)
    if m and re.match(r'^(DM|DB|MG|PG|NLR|SK|TK|RK|NonRP|Power|TK|RK|FearRP|Fear)', m.group(1), re.I):
        return m.group(1).upper() if m.group(1).lower() != 'nonrp' else 'NonRP'
    if re.match(r'^NonRP\b', t, re.I): return 'NonRP'
    if re.match(r'^NLR\b', t, re.I): return 'NLR'
    if re.match(r'^DM\b', t, re.I): return 'DM'
    if re.match(r'^DB\b', t, re.I): return 'DB'
    cut = re.split(r'[.:;]', t)[0].strip()
    if len(cut) > 84:
        cut = cut[:82].rstrip(' ,;:-') + '…'
    return cut or t[:84]

NOTE_RE = re.compile(r'(Исключение|Примечание|Пояснение|Пример|Дополнение|Уточнение|Важно|Внимание)\s*[:\-—]', re.I)
NUM_RE = re.compile(r'^\d{1,2}(?:\.\d{1,3}){1,3}$')

def split_penalty_notes(raw):
    """Return (text, penalty, notes[]) from a rule paragraph."""
    s = clean(raw)
    penalty = ''
    notes = []
    # отделяем всё после ' | '
    if ' | ' in s:
        text, rest = s.split(' | ', 1)
        text = text.strip()
        # ищем первую заметку в rest
        m = NOTE_RE.search(rest)
        if m:
            pen_part = rest[:m.start()].strip(' .;')
            penalty = pen_part
            note_src = rest[m.start():]
        else:
            penalty = rest.strip()
            note_src = ''
    else:
        text = s
        # заметка без наказания
        m = NOTE_RE.search(s)
        note_src = ''
        if m and m.start() > 10:
            # оставляем основной текст до заметки, только если маркер в конце/отдельной строке
            before = s[:m.start()].rstrip()
            text = before
            note_src = s[m.start():]
    if note_src:
        # режем на заметки по маркерам
        parts = re.split(r'(?=(?:Исключение|Примечание|Пояснение|Пример|Дополнение|Уточнение|Важно|Внимание)\s*[:\-—])', note_src, flags=re.I)
        for part in parts:
            part = part.strip(' .;\n')
            if not part: continue
            mm = re.match(r'(Исключение|Примечание|Пояснение|Пример|Дополнение|Уточнение|Важно|Внимание)\s*[:\-—]\s*(.*)', part, re.I | re.S)
            if mm:
                notes.append({'type': mm.group(1).capitalize(), 'text': clean(mm.group(2))})
            else:
                notes.append({'type': 'Примечание', 'text': clean(part)})
    return text.strip(), clean(penalty).strip(' .;'), notes

def parse_topic(slug, title, meta, group, order):
    path = os.path.join(CACHE, slug + '.html')
    raw = open(path, encoding='utf-8').read()
    m = re.search(r'<div class="rule-points">([\s\S]*?)</div></div>', raw)
    if not m:
        # try a broader container
        i = raw.find('<div class="rule-points">')
        j = raw.find('<footer', i)
        body = raw[i:j]
    else:
        body = m.group(1)
    # also get forum source link
    fm = re.search(r'https://forum\.majestic-rp\.ru/threads/[^"\s<]+', raw)
    forum_url = fm.group(0) if fm else ''
    # sections
    secs = re.findall(r'<section[^>]*id="([^"]*)"[^>]*>([\s\S]*?)</section>', body)
    items = []
    sections = []
    cur_section = 'Общие положения'
    sec_map = {}
    for sid, inner in secs:
        bm = re.search(r'<b[^>]*>([\s\S]*?)</b>', inner)
        btxt = clean(bm.group(1)) if bm else ''
        rest = inner[bm.end():] if bm else inner
        if NUM_RE.match(btxt):
            text, penalty, notes = split_penalty_notes(rest)
            item = {
                'doc': '', 'num': btxt, 'name': short_name(text), 'text': text,
                'penalty': penalty, 'notes': notes, 'bullets': [],
                'section': cur_section, 'anchor': sid or ('p' + btxt.replace('.', '-')),
            }
            if cur_section not in sec_map:
                sec_map[cur_section] = {'title': cur_section, 'items': []}
                sections.append(sec_map[cur_section])
            sec_map[cur_section]['items'].append(item)
            items.append(item)
        else:
            # heading / intro section
            txt = clean(rest)
            if not txt:
                # b itself is a heading
                if btxt and len(btxt) < 140:
                    cur_section = btxt
                continue
            # b is a subheading, txt may be a section title or intro text
            if not items and btxt:
                # intro subtitle like "Общее положение"
                if len(btxt) <= 40 and len(txt) <= 90 and not re.search(r'[.!?]$', txt):
                    cur_section = txt or btxt
                # else ignore intro paragraph
            elif btxt and len(btxt) < 120 and len(txt) < 140 and not re.search(r'[.!?]$', txt):
                cur_section = btxt
            elif len(txt) < 100 and not re.search(r'[.!?]$', txt):
                cur_section = txt
            else:
                # heading text in p? use btxt if reasonable
                if btxt and len(btxt) < 120 and not re.search(r'[.!?]$', btxt):
                    cur_section = btxt
    doc_id = 'r-' + slug
    for it in items:
        it['doc'] = doc_id
    doc = {
        'id': doc_id, 'type': 'rules', 'title': title, 'group': group, 'order': order,
        'tag': {'general': 'База', 'crim': 'Криминал', 'state': 'Госструктуры', 'server': 'Сервер'}.get(group, 'Правила'),
        'url': forum_url or ('https://majestic.wiki/rules/' + slug),
        'sections': [s for s in sections if s['items']],
        'items': items,
    }
    return doc

def main():
    topics = json.load(open(os.path.join(CACHE, 'topics.json'), encoding='utf-8'))
    topics = [t for t in topics if t[0] != '/rules/ask']
    groups = {
        'osnovnye-pravila-proekta': ('general', 1),
        'pravila-zakhvata-tsekhov-dilerov': ('general', 2),
        'pravila-ogrableniy-i-pokhishcheniy': ('general', 3),
        'pravila-ogrableniya-bankov': ('general', 4),
        'pravila-perekhvata-postavok': ('general', 5),
        'obshchie-pravila-semeynykh-organizatsiy': ('general', 6),
        'pravila-napadeniya-oborony-territorii-forta-zankudo': ('general', 7),
        'pravila-ogrableniya-biznesov': ('general', 8),
        'pravila-provedeniya-igrovykh-zakhvatov-teraktov': ('general', 9),
        'pravila-igrovykh-zon': ('general', 10),
        'pravila-dlya-liderov-fraktsiy': ('general', 11),
        'pravila-napadeniya-oborony-ostrova-kayo-periko': ('general', 12),
        'pravila-voennogo-polozheniya': ('general', 13),
        'pravila-foruma': ('general', 14),
        'pravila-proverki-na-storonnee-po': ('general', 15),
        'pravila-kriminalnykh-organizatsiy': ('crim', 16),
        'pravila-voyny-za-territoriyu': ('crim', 17),
        'pravila-voyny-za-materialy': ('crim', 18),
        'pravila-gosudarstvennykh-organizatsiy': ('state', 19),
    }
    docs = []
    for href, title, meta in topics:
        slug = href.strip('/').split('/')[-1]
        if slug not in groups:
            continue
        group, order = groups[slug]
        try:
            d = parse_topic(slug, title, meta, group, order)
        except Exception as e:
            print('ERR', slug, e)
            continue
        docs.append(d)
        print(order, slug, 'items', len(d['items']), 'sections', [s['title'] for s in d['sections']][:6])
    docs.sort(key=lambda d: d['order'])

    # Override main rules with the official forum text when it yields useful result,
    # otherwise keep mirror (both are the same official text).
    if os.path.exists(FORUM):
        try:
            fj = json.load(open(FORUM, encoding='utf-8'))
            print('forum main rules chars:', len(fj.get('text', '')))
        except Exception as e:
            print('forum file error', e)

    os.makedirs(os.path.join(ROOT, 'data-dist'), exist_ok=True)
    os.makedirs(os.path.join(ROOT, 'app', 'data'), exist_ok=True)
    open(os.path.join(ROOT, 'data-dist', 'rules.json'), 'w', encoding='utf-8').write(json.dumps(docs, ensure_ascii=False))
    open(os.path.join(ROOT, 'app', 'data', 'rules.js'), 'w', encoding='utf-8').write('window.MH_RULES=' + json.dumps(docs, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('TOTAL docs', len(docs), 'items', sum(len(d['items']) for d in docs))
    if docs:
        print(json.dumps(docs[0]['items'][:2], ensure_ascii=False, indent=1)[:1600])

if __name__ == '__main__':
    main()
