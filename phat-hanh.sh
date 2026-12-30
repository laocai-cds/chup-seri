#!/bin/bash
# Đóng gói và đưa bản mới vào phien-ban/. Dùng: bash phat-hanh.sh "Nội dung ngắn cho người dùng"
set -e; cd "$(dirname "$0")"; [ -n "$1" ] || { echo "Thiếu nội dung bản mới"; exit 1; }
[ -f khoa-ky.p12 ] && [ -f khoa-ky.txt ] || { echo "Thiếu khóa ký khoa-ky.p12, khoa-ky.txt. Dừng để không ký bằng khóa khác."; exit 1; }
bash build.sh; bash build-web.sh; NOTE="$1" python3 - <<'P'
import re,json,os,hashlib,shutil,datetime,sys
m=open('app/AndroidManifest.xml').read();c=int(re.search(r'versionCode="(\d+)"',m)[1]);v=re.search(r'versionName="([\d.]+)"',m)[1]
J='phien-ban/moi-nhat.json'
if os.path.exists(J) and json.load(open(J))['versionCode']>=c: sys.exit('Chưa tăng versionCode trong AndroidManifest.xml')
os.makedirs('phien-ban/'+v,exist_ok=True);b=open('ChupSeri.apk','rb').read()
# <số>/ChupSeri.apk: ứng dụng đã cài tự tải từ đây, không đổi tên; ChupSeri-<số>.apk: để người dùng tải
for p in ('phien-ban/%s/ChupSeri.apk'%v,'phien-ban/ChupSeri-%s.apk'%v,'phien-ban/ChupSeri.apk'): open(p,'wb').write(b)
json.dump({'versionCode':c,'versionName':v,'path':v+'/ChupSeri.apk','sha256':hashlib.sha256(b).hexdigest(),'size':len(b),'notes':os.environ['NOTE']},open(J,'w'),ensure_ascii=False,indent=1)
r=open('README.md').read();h='|---|---|---|\n'
if '| %s |'%v not in r: open('README.md','w').write(r.replace(h,h+'| %s | %s | [ChupSeri-%s.apk](phien-ban/ChupSeri-%s.apk) |\n'%(v,datetime.date.today().strftime('%d/%m/%Y'),v,v),1))
print('Đã tạo bản',v)
P
