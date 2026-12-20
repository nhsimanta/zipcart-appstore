#!/usr/bin/env bash
# ক্লায়েন্টের স্বাক্ষর-যাচাই (Ed25519 + canon) সার্ভারের আসল স্বাক্ষরের বিরুদ্ধে JVM-এ পরীক্ষা। দরকার: JDK 17+, node।
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
jar="${JSON_JAR:-$tmp/json.jar}"
[ -f "$jar" ] || { for i in 1 2 3 4; do curl -sSfL -o "$jar" https://repo1.maven.org/maven2/org/json/json/20240303/json-20240303.jar && break || sleep 15; done; }
node "$here/gen-fixture.mjs" "$tmp/fx"
src="$here/../app/src/main/java/app/zipcart/store"
mkdir -p "$tmp/cls"; javac -nowarn -cp "$jar" -d "$tmp/cls" "$src/Ed25519.java" "$src/Canon.java" "$here/VerifyTest.java" 2>&1 | grep -v "Picked up" || true
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$tmp/cls:$jar" app.zipcart.store.VerifyTest "$tmp/fx" 2>&1 | grep -v "Picked up"; exit "${PIPESTATUS[0]}"
