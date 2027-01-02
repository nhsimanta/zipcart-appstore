#!/bin/sh
# Duty.java-র টেস্ট — শুধু JDK লাগে।
set -e
here=$(cd "$(dirname "$0")" && pwd)
out=$(mktemp -d)
javac -d "$out" "$here/../app/src/main/java/app/zipcart/rider/Duty.java" "$here/DutyTest.java"
java -cp "$out" app.zipcart.rider.DutyTest
rm -rf "$out"
