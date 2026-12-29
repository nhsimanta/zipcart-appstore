#!/usr/bin/env bash
# Beacon.java-র টেস্ট — Android SDK লাগে না, শুধু JDK।
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mktemp -d)"
javac -d "$out" "$here/../app/src/main/java/app/zipcart/jatra/Beacon.java" "$here/BeaconTest.java"
java -Dstdout.encoding=UTF-8 -Dfile.encoding=UTF-8 -cp "$out" BeaconTest "$@"
