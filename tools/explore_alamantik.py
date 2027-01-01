import json, os, glob, datetime

root = r'C:\Users\admin\AppData\Local\Temp\gigatool\repos\majestic-laws-db-alamantik\laws'
for name in ['new york-1.json', 'memphis-19.json', 'san diego-6.json']:
    j = json.load(open(os.path.join(root, name), encoding='utf-8'))
    print('\n===', name, 'updatedAt', datetime.datetime.fromtimestamp(j.get('updatedAt', 0)/1000).isoformat(), 'keys', list(j.get('data', {}).keys()))
    for k, v in j['data'].items():
        arts = v.get('articles') or []
        print(f'  {k}: title={v.get("title")!r} url={bool(v.get("url"))} articles={len(arts)} keys={list(v.keys())}')
        if arts:
            a = arts[0]
            print('     ex:', json.dumps(a, ensure_ascii=False)[:280])
    break
# overall stats all servers
tot_docs = 0; tot_arts = 0
for p in sorted(glob.glob(os.path.join(root, '*.json'))):
    j = json.load(open(p, encoding='utf-8'))
    n_docs = len(j.get('data', {})); n_arts = sum(len(v.get('articles') or []) for v in j.get('data', {}).values())
    tot_docs += n_docs; tot_arts += n_arts
    print(os.path.basename(p), 'docs', n_docs, 'arts', n_arts, 'keys', ','.join(j.get('data', {}).keys()))
print('TOTAL docs', tot_docs, 'arts', tot_arts)
# all unique keys
keys = set()
for p in sorted(glob.glob(os.path.join(root, '*.json'))):
    j = json.load(open(p, encoding='utf-8'))
    keys.update(j.get('data', {}).keys())
print('ALL KEYS:', sorted(keys))
