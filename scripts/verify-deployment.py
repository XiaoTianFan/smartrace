"""Verify deployed resources against the checked-out public files over HTTPS.
Usage: python3 scripts/verify-deployment.py [https://my-site.example]
Requires Python 3.10+ and curl. No credentials or headless browser.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urlsplit
import hashlib, subprocess, sys, re, gzip, json
root = (sys.argv[1] if len(sys.argv)>1 else 'https://smartrace.xiaotianfanx.com').rstrip('/')
assert urlsplit(root).scheme == 'https'
def fetch(path, raw=False):
    args = ['curl', '-fsSL', '--retry', '2', '--max-time', '50', '--proto', '=https']
    args += ['-H','Accept-Encoding: gzip'] if raw else ['--compressed']
    return subprocess.check_output([*args,root+path])
html=fetch('/').decode()
assert 'Smartplay' in html
for name in ('smartplay.svg', 'austin-cockpit.jpg'):
    assert '/'+name in html and fetch('/'+name)==Path('public', name).read_bytes(),name
entry=re.search(r'<script[^>]+src="(/assets/index-[^"]+\.js)"',html)[1]
code=fetch(entry).decode()
# Include every statically linked JS or CSS chunk. A stale entry can refer
# to the right models while still running the wrong application version.
imports = set(re.findall(r'href="(/assets/[^"]+\.(?:css|js))"', html))
assert imports, 'No startup assets linked'
for path in sorted(imports):
    body=fetch(path)
    assert body and not body.startswith(b'<!doctype'),path
    print('Loaded',path,len(body),flush=True)
urls=set(re.findall(r'/assets/[0-9a-f]{16}/drive/[a-zA-Z0-9._/-]+',code))
required={}
for f in sorted(Path('public/drive').rglob('*')):
    if not f.is_file():continue
    h=hashlib.sha256(f.read_bytes()).hexdigest()
    path='/assets/'+h[:16]+'/'+f.relative_to('public').as_posix()
    required[path]=(f,h)
missing=set(required)-urls
if missing:
    raise SystemExit('Missing or stale assets in production entry:\n'+'\n'.join(sorted(missing)))
chunk=re.search(r'DriveViewport-[\w-]+\.js',code)[0]
assert len(fetch('/assets/'+chunk))>100000
worker = re.search(r'solve\.worker-[\w-]+\.js',code)[0]
worker_body = fetch('/assets/'+worker)
assert len(worker_body)>10000 and b'onmessage' in worker_body and b'postMessage' in worker_body
print('Entry, WebGL and worker chunks:',entry,chunk,worker,len(urls),'drive resources',flush=True)
def verify(path):
    f,digest=required[path]
    body=fetch(path,raw=f.suffix=='.slp')
    if f.suffix=='.slp' and body.startswith((b'SLAP',b'SLD2')):
        assert body==gzip.decompress(f.read_bytes())
    else:
        assert hashlib.sha256(body).hexdigest()==digest,'Digest mismatch '+path
    if f.suffix=='.glb':assert body[:4]==b'glTF'
    return len(body)
count=0
total=0
with ThreadPoolExecutor(max_workers=6) as pool:
    jobs={pool.submit(verify,k):k for k in required}
    for job in as_completed(jobs):
        total+=job.result()
        count+=1
        if count%25==0:print('Matched',count,flush=True)
print(json.dumps({'origin':root,'matched':count,'bytes':total,'entry':entry}))
