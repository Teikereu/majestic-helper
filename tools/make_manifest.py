import os, json, hashlib, shutil, datetime

ROOT = r'E:\madj'
DIST = os.path.join(ROOT, 'data-dist')
APPDATA = os.path.join(ROOT, 'app', 'data')
os.makedirs(APPDATA, exist_ok=True)

version = 202701011900
manifest = {
    'version': version,
    'updatedAt': '2027-01-01T12:00:00.000Z',
}
for name in ('rules', 'laws'):
    p = os.path.join(DIST, name + '.json')
    b = open(p, 'rb').read()
    manifest[name] = {
        'file': name + '.json',
        'sha256': hashlib.sha256(b).hexdigest(),
        'size': len(b),
    }
    shutil.copyfile(p, os.path.join(APPDATA, name + '.json'))
open(os.path.join(DIST, 'manifest.json'), 'w', encoding='utf-8').write(json.dumps(manifest, ensure_ascii=False, indent=2))
shutil.copyfile(os.path.join(DIST, 'manifest.json'), os.path.join(APPDATA, 'manifest.json'))
print(json.dumps(manifest, ensure_ascii=False, indent=2))

