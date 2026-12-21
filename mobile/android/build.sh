#!/usr/bin/env bash
# Builds zen.apk with the Android SDK tools alone (no Gradle). Signed with the standard local debug key.
set -euo pipefail
cd "$(dirname "$0")"
sdk=${ANDROID_HOME:-$HOME/Android/Sdk}; tools=$sdk/build-tools/36.0.0; jar=$sdk/platforms/android-36/android.jar
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
"$tools/aapt2" compile --dir res -o "$out/res.zip"
"$tools/aapt2" link -I "$jar" --manifest AndroidManifest.xml --java "$out/gen" -o "$out/base.apk" "$out/res.zip"
"${JAVA17:-/usr/lib/jvm/java-17-openjdk}/bin/javac" --release 17 -Xlint:-options -cp "$jar" -d "$out/classes" $(find src "$out/gen" -name '*.java')
"$tools/d8" --release --min-api 26 --lib "$jar" --output "$out" $(find "$out/classes" -name '*.class')
(cd "$out" && zip -q base.apk classes.dex)
"$tools/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
"$tools/apksigner" sign --ks "$HOME/.android/debug.keystore" --ks-pass pass:android --out "${1:-zen.apk}" "$out/aligned.apk"
"$tools/apksigner" verify "${1:-zen.apk}" && ls -l "${1:-zen.apk}"
