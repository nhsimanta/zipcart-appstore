#!/usr/bin/env bash
# এমুলেটরের ভেতরে চলে (android-emulator-runner): debug APK ইনস্টল → স্ক্রিনশট। কোনো ধাপ ব্যর্থ হলেও আগের ছবিগুলো থেকে যায়।
set -u
OUT="$PWD/client/out/screens"; mkdir -p "$OUT"; PKG=app.zipcart.store
shot() { adb exec-out screencap -p > "$OUT/$1.png"; echo "ছবি: $1 ($(stat -c %s "$OUT/$1.png") বাইট)"; }
tap_text() { # স্ক্রিনে যে বোতামের লেখা $1 (regex), সেটি চাপে
  adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb pull /sdcard/u.xml "$OUT/u.xml" >/dev/null 2>&1
  python3 - "$1" "$OUT/u.xml" <<'PY' | xargs -r adb shell input tap
import re,sys
x=open(sys.argv[2],encoding='utf-8').read()
for m in re.finditer(r'<node[^>]*?text="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',x):
    if re.fullmatch(sys.argv[1],m.group(1),re.I): print((int(m.group(2))+int(m.group(4)))//2,(int(m.group(3))+int(m.group(5)))//2); break
PY
}
adb install -r client/app/build/outputs/apk/debug/app-debug.apk || exit 1
adb shell settings put global window_animation_scale 0; adb shell settings put global transition_animation_scale 0; adb shell settings put global animator_duration_scale 0
adb shell appops set $PKG REQUEST_INSTALL_PACKAGES allow
adb logcat -c

adb shell am start -S -n $PKG/.MainActivity; sleep 10; shot 01-list
adb shell am start -S -n $PKG/.MainActivity --es open shop; sleep 8; shot 02-detail
adb shell am start -S -n $PKG/.MainActivity --es open pashu; sleep 8; shot 03-detail-other
# যাচাই-করে-ইনস্টল: স্বাক্ষর + SHA-256 মিলিয়ে সিস্টেমের নিশ্চিতকরণ-পর্দা পর্যন্ত
adb shell am start -S -n $PKG/.MainActivity --es open shop --es act install; sleep 14; shot 04-install-confirm
tap_text 'Install|ইনস্টল'; sleep 10; shot 05-after-install
adb shell am start -S -n $PKG/.MainActivity --es open shop; sleep 8; shot 06-installed
adb shell am start -S -n $PKG/.MainActivity; sleep 8; shot 07-list-after

# ---- নকল সাইনার: একই প্যাকেজ (pashu), অন্য কী-তে সাইন করা কপি ফোনে বসানো; স্টোরে পিন-করা সাইনার আলাদা ----
adb install -r client/out/pashu-fake.apk && echo "নকল pashu বসানো হলো"
adb shell am start -S -n $PKG/.MainActivity; sleep 12; shot 08-signer-mismatch-list
adb shell am start -S -n $PKG/.MainActivity --es open pashu; sleep 8; shot 09-signer-mismatch-detail

# ---- প্রত্যাহার: অ্যাডমিন শপ-এর রিলিজ প্রত্যাহার করে; ফোনে ইনস্টল-করা শপ ধরা পড়ে (ফাইলের SHA-256 দিয়ে) ----
TOK=$(curl -s -X POST http://127.0.0.1:8099/api/admin/login -d "{\"key\":\"$ADMIN_KEY\"}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')
curl -s -X POST http://127.0.0.1:8099/api/admin/apps/shop/revoke -H "authorization: Bearer $TOK" -H 'content-type: application/json' -d '{"reason":"CI পরীক্ষা: প্রত্যাহারের পর্দা দেখাতে"}' | head -c 80; echo
adb shell am start -S -n $PKG/.MainActivity; sleep 12; shot 10-revoked-list
adb shell am start -S -n $PKG/.MainActivity --es open shop; sleep 8; shot 11-revoked-detail

adb shell pm list packages app.zipcart.shop | tee "$OUT/pm-shop.txt"
adb logcat -d -s AndroidRuntime:E ZipStore:V > "$OUT/crash.txt" 2>&1 || true
