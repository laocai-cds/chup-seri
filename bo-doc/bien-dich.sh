#!/bin/bash
# Biên dịch so.c ra WebAssembly SIMD rồi ghi vào app/assets/so.js (dòng const LOI = '...'). Cần clang và wasm-ld (lld)
set -e; cd "$(dirname "$0")"; T=$(mktemp -d)
clang --target=wasm32 -O3 -msimd128 -ffast-math -fno-builtin -nostdlib -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=16384 -Wl,--initial-memory=196608 -o "$T/so.wasm" so.c
python3 - "$T/so.wasm" <<'P'
import base64,re,sys
p='../app/assets/so.js';s=open(p,encoding='utf8').read();b=base64.b64encode(open(sys.argv[1],'rb').read()).decode();s,n=re.subn(r"const LOI = '[^']*';",lambda m:"const LOI = '"+b+"';",s);assert n==1;open(p,'w',encoding='utf8').write(s);print('Đã ghi lõi',len(b),'ký tự')
P
rm -r "$T"; node kiem.js
