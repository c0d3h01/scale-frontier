#!/usr/bin/env bash
# Builds the APK without Gradle: aapt -> javac -> dx -> zipalign -> apksigner.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SDK=/usr/lib/android-sdk
BT="$(ls -d $SDK/build-tools/* | tail -1)"
AJAR=$SDK/platforms/android-23/android.jar
OUT="$ROOT/build"
rm -rf "$OUT"; mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/assets"
cp -r "$ROOT/www" "$OUT/assets/www"
aapt package -f -m -J "$OUT/gen" -M "$ROOT/android/AndroidManifest.xml" -S "$ROOT/android/res" -I "$AJAR"
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$AJAR" -d "$OUT/classes" \
  $(find "$ROOT/android/src" "$OUT/gen" -name '*.java')
"$BT/dx" --dex --min-sdk-version=21 --output="$OUT/classes.dex" "$OUT/classes"
aapt package -f -M "$ROOT/android/AndroidManifest.xml" -S "$ROOT/android/res" -A "$OUT/assets" -I "$AJAR" -F "$OUT/unsigned.apk"
(cd "$OUT" && aapt add unsigned.apk classes.dex >/dev/null)
zipalign -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
KS="$ROOT/android/debug.keystore"
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass android -keypass android -alias androiddebugkey \
  -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
apksigner sign --ks "$KS" --ks-pass pass:android --key-pass pass:android --ks-key-alias androiddebugkey \
  --min-sdk-version 21 --out "$OUT/ScaleFrontier.apk" "$OUT/aligned.apk"
apksigner verify --verbose "$OUT/ScaleFrontier.apk" | head -5
ls -la "$OUT/ScaleFrontier.apk"
