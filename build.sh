#!/bin/bash
# Cần: apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java, JDK 11+
set -e; cd "$(dirname "$0")"
AJ=/usr/lib/android-sdk/platforms/android-23/android.jar; rm -rf out; mkdir -p out/cls
javac -nowarn -source 8 -target 8 -bootclasspath $AJ -d out/cls $(find app/src -name '*.java') 2>&1 | grep -v -i "warning\|Picked up" || true
dalvik-exchange --dex --min-sdk-version=24 --output=out/classes.dex out/cls
aapt package -f -M app/AndroidManifest.xml -S app/res -A app/assets -I $AJ -F out/raw.apk
(cd out && aapt add raw.apk classes.dex >/dev/null)
zipalign -f 4 out/raw.apk out/aligned.apk
[ -f khoa-ky.p12 ] || { openssl rand -hex 16 > khoa-ky.txt; keytool -genkeypair -keystore khoa-ky.p12 -storetype PKCS12 -storepass:file khoa-ky.txt -alias chupseri -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=Chup Seri"; }
apksigner sign --ks khoa-ky.p12 --ks-pass file:khoa-ky.txt --ks-key-alias chupseri --min-sdk-version 24 --out ChupSeri.apk out/aligned.apk
apksigner verify --verbose --min-sdk-version 24 ChupSeri.apk | grep -i "^verif"
