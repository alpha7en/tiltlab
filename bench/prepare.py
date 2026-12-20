import zipfile,re,json,hashlib,collections,io
from pathlib import Path
from PIL import Image
D=Path('vis');D.mkdir(exist_ok=True)
import base64,shutil
runtime=Path('.runtime')
runtime.mkdir(exist_ok=True)
html=Path('../index.html').read_text()
for key,out in [('ort64','ort.wasm.min.mjs'),('module64','ort-wasm-simd-threaded.mjs')]:
 code=re.search(r'<script id="'+key+r'" type="text/plain">(.*?)</script>',html,re.S)[1]
 (runtime/out).write_bytes(base64.b64decode(code))
shutil.copyfile('../ai/runtime.bin',runtime/'ort-wasm-simd-threaded.wasm')
if hashlib.sha256(Path('val.zip').read_bytes()).hexdigest()!='abeea063037e5d20398837deb11084e652402a34ddf4f207bdf541a6f2a35ef9':
 raise ValueError('Unexpected VisDrone archive')
with zipfile.ZipFile('val.zip') as z:
 data=[]
 for file in sorted(z.namelist()):
  if not re.search(r'/images/\d+_.*\.jpg$',file):continue
  name=Path(file).stem
  raw=z.read(file)
  w,h=Image.open(io.BytesIO(raw)).size
  labels=[[int(float(x)) for x in row.split(',')[:8]] for row in z.read(file.replace('images/','annotations/').replace('.jpg','.txt')).decode().splitlines() if row.strip()]
  (D/(name+'.jpg')).write_bytes(raw)
  data.append(dict(name=name,w=w,h=h,group=name.split('_')[0],labels=labels))
print(len(data),len(set(d['group'] for d in data)),collections.Counter(i[5] for d in data for i in d['labels']))
Path('vis.json').write_text(json.dumps(data))
