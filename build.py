from pathlib import Path as P
import re,hashlib,json,subprocess,base64
release='2.17'
web=P(__file__).resolve().parent;ed=web/'src'
read=lambda n:(ed/n).read_text()
old=(web/'index.html').read_text()
fields=dict(re.findall(r'<script id="([^"]+)" type="text/plain">(.*?)</script>',old,re.S))
names=['ort64','module64']+[name+suffix for name in ('prague','tokyo','moscow') for suffix in ('Img','Map')]
assert set(fields)==set(names)|{'brainCode'}
fields['brainCode']=read('net.js')+read('brain.js')
binary=''.join('<script id="'+key+'" type="text/plain">'+fields[key]+'</script>\n' for key in ['brainCode']+names)
M={f.name:[f.stat().st_size,hashlib.sha256(f.read_bytes()).hexdigest()] for f in sorted((web/'ai').glob('*.bin'))}
assert len(M)==5 and all(row[1] in old for row in M.values())
cache='tiltlab-models-'+hashlib.sha256(json.dumps(M).encode()).hexdigest()[:16]
worker='/* fzstd · 101arrowz/fzstd 0.1.1\n'+read('license')+'*/\n'+'\n'.join(read(v+'.js') for v in ['fz','codec','engine','geometry','scene','stereo','fusion','dense','repair','street','worker'])
app=read('net.js').split('function bilinear(')[0]+'\n'+'\n'.join(read(v+'.js') for v in ['engine','geometry','fusion','gpu','pivot','zones','mobile','viewport','app','city-ui','pivot-ui','zones-ui','workflow','gestures','history','experiments','course']).replace('@@GALLERY@@','[]').replace('@@MANIFEST@@',json.dumps(M)).replace('@@LOCAL@@','false').replace('@@MODEL_CACHE@@',cache)
code=read('template.html').replace('@@RELEASE@@',release).replace('<!--EXPERIMENTS-->',read('experiments.html')).replace('<!--COURSE-->',read('course.html')).replace('/*STYLE*/',read('app.css')+'\n'+read('workflow.css')+'\n'+read('touch.css')+'\n'+read('experiments.css')).replace('/*WORKER*/',worker).replace('/*APP*/',app).replace('<!--binary-->',binary).replace('<!--PWA-->','<link rel="manifest" href="./app.webmanifest"><link rel="icon" href="./mark.svg">')
assert 'const gallery=[];' in code and code.count('@@BUILD@@')==1 and not re.search(r'@@|data:image/jpeg;base64,|x-goog-api-key|/Users/|IMG202612|личные фото|AQ\.[\w-]{30}',code.replace('@@BUILD@@',''))
sw=read('sw.js').replace('@@RELEASE@@',release).replace('@@MODEL_CACHE@@',cache).replace('@@LENGTHS@@',json.dumps({k:v[0] for k,v in M.items()}))
stamp=hashlib.sha256((code+sw).encode()).hexdigest()[:12]
code=code.replace('@@BUILD@@',stamp)
integrity=base64.b64encode(hashlib.sha256(code.encode()).digest()).decode()
sw=sw.replace('@@VERSION@@',stamp).replace('@@INTEGRITY@@',integrity)
assert '@@' not in sw
for k,v in [('app',app),('worker',worker),('brain',fields['brainCode']),('sw',sw)]:
 subprocess.run(['node','--check'],input=v.encode(),check=True)
for k,v in [('index.html',code),('sw.js',sw)]: (web/k).write_text(v)
print(stamp,cache)
