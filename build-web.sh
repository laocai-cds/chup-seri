#!/bin/bash
# Tạo bản web vào docs/ (GitHub Pages) từ chính giao diện của ứng dụng Android
set -e; cd "$(dirname "$0")"; rm -rf docs; mkdir docs; cp -r app/assets/. web/. docs/; touch docs/.nojekyll; python3 tao-huong-dan.py
python3 - <<'P'
import re,os,json,hashlib
v=re.search(r'versionName="([\d.]+)"',open('app/AndroidManifest.xml').read())[1]
p='docs/index.html';s=open(p).read()
head='<meta name="description" content="Chụp số seri máy tính, ghi theo đơn vị và xuất Excel"><meta property="og:type" content="website"><meta property="og:locale" content="vi_VN"><meta property="og:site_name" content="Chụp Seri Lào Cai"><meta property="og:title" content="Chụp Seri Lào Cai"><meta property="og:description" content="Đưa camera vào tem, máy tự đọc số seri và xuất Excel theo từng đơn vị."><meta property="og:url" content="https://laocai-cds.github.io/chup-seri/"><meta property="og:image" content="https://laocai-cds.github.io/chup-seri/chia-se.jpg?v=4"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#6e1220"><link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icons/192.png"><link rel="apple-touch-icon" href="icons/apple.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Chụp Seri Lào Cai">\n'
assert s.count('<title>')==1 and s.count('<script src="app.js"></script>')==1
s=s.replace('<title>',head+'<title>').replace('<script src="app.js"></script>','<script src="app.js"></script><script src="web.js"></script>')
open(p,'w').write(s)
p='docs/web.js';s=open(p).read().replace('@SO@',v);open(p,'w').write(s)
F=sorted(os.path.relpath(os.path.join(d,f),'docs') for d,_,fs in os.walk('docs') for f in fs if f not in('.nojekyll','sw.js'))
h=hashlib.sha256()
for f in F+['../web/sw.js']: h.update(f.encode()+open('docs/'+f,'rb').read())
L=['./']+[f for f in F if f not in('index.html','chia-se.jpg','chia-se-huong-dan.jpg','lib/tesseract-core-lstm.wasm.js')] # lõi cho máy đời cũ chỉ tải khi cần
p='docs/sw.js';s=open(p).read().replace("'chupseri-@BAN@'","'chupseri-%s-%s'"%(v,h.hexdigest()[:8])).replace('FILES = @TEP@','FILES = '+json.dumps(L));open(p,'w').write(s)
print('Đã tạo bản web',v,h.hexdigest()[:8],len(L),'tệp')
P
