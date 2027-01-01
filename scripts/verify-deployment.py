"""Verify deployed resources against the checked-out public files over HTTPS.
Usage: python3 scripts/verify-deployment.py [https://my-site.example] [--trace native.log]
Requires Python 3.10+ and curl. No credentials or headless browser.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urlsplit
import argparse, hashlib, subprocess, re, gzip, json
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('root',nargs='?',default='https://smartrace.xiaotianfanx.com')
parser.add_argument('--trace',type=Path,help='Native review log with TRACE_RESOURCES=1')
parser.add_argument('--dist',type=Path,help='Also match published scripts, workers, styles and fonts to this production build')
args=parser.parse_args()
root = args.root.rstrip('/')
assert urlsplit(root).scheme == 'https'
wire={}
def fetch(path, raw=False):
    args = ['curl', '-fsSL', '--retry', '2', '--max-time', '50', '--proto', '=https']
    args += ['-H','Accept-Encoding: gzip'] if raw else ['--compressed']
    # curl reports the HTTP body length before any automatic decompression.
    result=subprocess.check_output([*args,'--write-out','\n%{size_download}',root+path])
    data,_,size=result.rpartition(b'\n')
    wire[path]=int(size)
    return data
html=fetch('/').decode()
assert '<title>SmartRace · Circuit Lab</title>' in html
def verify_download(file):
    path='/'+file.relative_to('public').as_posix()
    payload=fetch(path)
    assert payload==file.read_bytes(),path+' differs from the published dataset'
    assert b'smart'+b'play' not in payload.lower(),path+' uses a retired format'
    if 'schema' in file.parts:assert json.loads(payload)['title'].startswith('SmartRace ')
downloads=[p for folder in ('schema','circuits','optimization')
           for p in Path('public',folder).glob('*') if p.suffix in ('.json','.csv','.pdf')]
downloads.append(Path('public/NOTICE.txt'))
with ThreadPoolExecutor(max_workers=4) as pool:
    list(pool.map(verify_download,downloads))
print(json.dumps({'matchedDownloads':len(downloads)}),flush=True)
for name in ('smartrace.svg', 'austin-cockpit.jpg'):
    assert '/'+name in html and fetch('/'+name)==Path('public', name).read_bytes(),name
entry=re.search(r'<script[^>]+src="(/assets/index-[^"]+\.js)"',html)[1]
code=fetch(entry).decode()
# Include every statically linked JS or CSS chunk. A stale entry can refer
# to the right models while still running the wrong application version.
imports = set(re.findall(r'href="(/assets/[^"]+\.(?:css|js))"', html))
assert imports, 'No startup assets linked'
runtime=next((path for path in imports if path.startswith('/assets/react-runtime-')),None)
assert runtime and runtime.split('/')[-1] in code, 'Missing cached UI runtime'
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
drive=fetch('/assets/'+chunk).decode()
assert len(drive)>100000
engine=set(re.findall(r'three-(?:core|webgl|assets)-[\w-]+\.js',drive))
assert len(engine)==3, 'Missing lazy Three.js modules'
for module in sorted(engine):
    assert module in code and module not in html, 'Engine must load along with the 3D viewport'
    data=fetch('/assets/'+module)
    assert len(data)>50000 and b'<!doctype' not in data[:256]
    assert b'DriveViewport-' not in data, 'A renderer module depends on the app'
    print('Checked renderer module',module,len(data),flush=True)
portable=re.search(r'portableRenderer-[\w-]+\.js',drive)[0]
assert portable not in html and portable not in code, 'Software rendering should be lazy'
software=fetch('/assets/'+portable).decode()
kernel=re.search(r'/assets/portable-[\w-]+\.wasm',software)[0]
thread=re.search(r'/assets/portable\.worker-[\w-]+\.js',software)[0]
assert fetch(kernel)==Path('src/three/portable.wasm').read_bytes()
program=fetch(thread)
assert b'onmessage' in program and b'postMessage' in program and b'WebAssembly' in program
print('Verified the on-demand renderer and worker',portable,kernel,thread,flush=True)
audio_entry=re.search(r'engine-[\w-]+\.js',code)[0]
assert audio_entry not in html, 'Audio must load on demand'
audio=fetch('/assets/'+audio_entry).decode()
processor=re.search(r'/assets/mix\.processor-[\w-]+\.js',audio)[0]
audio_kernel=re.search(r'/assets/engine-[\w-]+\.wasm',audio)[0]
assert processor not in html+code and audio_kernel not in html+code
assert fetch(audio_kernel)==Path('src/audio/engine.wasm').read_bytes()
worklet=fetch(processor)
assert all(token in worklet for token in (b'registerProcessor',b'WebAssembly',b'smartrace-mixer'))
assert 'createScriptProcessor' in audio and 'AudioWorkletNode' in audio
print('Verified the replay mixer and worklet',audio_entry,audio_kernel,processor,flush=True)
worker = re.search(r'solve\.worker-[\w-]+\.js',code)[0]
worker_body = fetch('/assets/'+worker)
assert len(worker_body)>10000 and b'onmessage' in worker_body and b'postMessage' in worker_body
print('Entry, WebGL and worker chunks:',entry,chunk,worker,len(urls),'drive resources',flush=True)
def verify(path):
    f,digest=required[path]
    body=fetch(path,raw=f.suffix=='.slp')
    if f.suffix=='.slp' and body.startswith((b'SLAP',b'SLD2',b'SLD3')):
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
# The measurement tool is an offline reference only. Check the server
# as well as the links so a direct bookmark cannot reopen the page.
assert '/studio/' not in html+code+drive and 'Compare body dimensions' not in drive
for path in ('/studio','/studio/','/studio/index.html','/studio/?car=aeroFormula'):
    status=subprocess.check_output(['curl','-sSL','--retry','2','--max-time','30',
        '--proto','=https','-o','/dev/null','-w','%{http_code}',root+path]).decode()
    assert status in {'404','410'},path+' returned '+status
print('Verified removal of the comparison page',flush=True)
if args.dist:
    # Content-hashed files are immutable on Vercel. Check that the active
    # HTML points at this version even if older URLs are still edge cached.
    assert entry in (args.dist/'index.html').read_text()
    assert not (args.dist/'studio').exists()
    for pattern in ('studio-*','old-*.jpg','new-*.jpg'):
        assert not list((args.dist/'assets').glob(pattern)),pattern+' should be excluded'
    # The circuit picker loads its SVG outlines only when opened. Verify that
    # sprite and all other top-level bundle assets, including new file types.
    outputs=[f for f in (args.dist/'assets').iterdir() if f.is_file()]
    outlines=[f for f in outputs if f.match('circuit-outlines-*.svg')]
    assert len(outlines)==1 and outlines[0].name in code, 'Missing circuit picker artwork'
    def match_output(f):
        assert fetch('/assets/'+f.name)==f.read_bytes(),f.name+' differs from dist'
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(match_output,outputs))
    print('Matched production scripts, styles, fonts, artwork and WebAssembly',len(outputs),flush=True)
if args.trace:
    records=[json.loads(line[9:]) for line in args.trace.read_text().splitlines() if line.startswith('Requests ')]
    assert records,'No renderer requests in log'
    sizes={'/'+file.relative_to('public').as_posix():wire[url] for url,(file,_) in required.items()}
    for record in records:
        files=set(record['files'])
        assert sum(f.endswith('.glb') for f in files)==2 and sum(f.endswith('.slp') for f in files)==1
        direction=next(f for f in files if f.endswith('.slp')).split('.')[-2]
        assert direction in ('forward','reverse')
        print(json.dumps({'layout':record['track'],'car':record['vehicle'],'direction':direction,'files':len(files),
            'sceneBodyBytes':sum(sizes[f] for f in files)}))
