#!/usr/bin/env bash
# Construit plume-android.apk sans Gradle, avec les outils Android SDK.
#
# Prerequis :
#   JAVA_HOME      JDK 17
#   ANDROID_SDK_ROOT  dossier SDK avec platforms/android-34 et build-tools/34.0.0
#
# Usage : bash android-app/build.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
JAVA_HOME="${JAVA_HOME:?definir JAVA_HOME (JDK 17)}"
SDK="${ANDROID_SDK_ROOT:-/tmp/androidbuild/sdk}"
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
OUT="$ROOT/build"
KEYSTORE="$ROOT/plume-debug.keystore"

export PATH="$JAVA_HOME/bin:$PATH"

if [ ! -f "$ANDROID_JAR" ] || [ ! -x "$BT/aapt2" ]; then
  echo "SDK Android introuvable dans $SDK" >&2
  exit 1
fi

rm -rf "$OUT"
mkdir -p "$OUT/classes" "$OUT/dex" "$OUT/res/flat" "$ROOT/assets/www"

# Le site embarque est une copie de docs/ (source unique).
cp "$ROOT/../docs/index.html" "$ROOT/../docs/style.css" "$ROOT/../docs/app.js" "$ROOT/assets/www/"

# 1. Ressources
while IFS= read -r f; do
  "$BT/aapt2" compile -o "$OUT/res/flat" "$f"
done < <(find "$ROOT/res" -name '*.xml' | sort)

"$BT/aapt2" link \
  -o "$OUT/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$ROOT/AndroidManifest.xml" \
  -A "$ROOT/assets" \
  --min-sdk-version 26 \
  --target-sdk-version 34 \
  --version-code 3 \
  --version-name 1.2 \
  "$OUT"/res/flat/*.flat

# 2. Code Java puis DEX
javac -source 8 -target 8 -Xlint:-options \
  -classpath "$ANDROID_JAR" \
  -d "$OUT/classes" \
  "$ROOT/java/com/plume/french/MainActivity.java" \
  "$ROOT/java/com/plume/french/InstallReceiver.java"

"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$OUT/dex" \
  "$OUT"/classes/com/plume/french/*.class

# 3. Assemblage de l'APK
cp "$OUT/base.apk" "$OUT/unsigned.apk"
(cd "$OUT/dex" && zip -q "$OUT/unsigned.apk" classes.dex)

# resources.arsc doit rester non compresse pour Android 11+
if unzip -lv "$OUT/unsigned.apk" | grep -q 'resources.arsc.*Defl'; then
  (cd "$OUT" && zip -q -d unsigned.apk resources.arsc && zip -q -0 unsigned.apk resources.arsc)
fi

"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

# 4. Signature (cle de developpement stable pour garder les mises a jour installables)
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -keystore "$KEYSTORE" -alias plume \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass plume1234 -keypass plume1234 \
    -dname "CN=Plume, O=Plume, C=FR"
fi

"$BT/apksigner" sign \
  --ks "$KEYSTORE" --ks-pass pass:plume1234 --key-pass pass:plume1234 \
  --out "$ROOT/../plume-android.apk" "$OUT/aligned.apk"

"$BT/apksigner" verify --print-certs "$ROOT/../plume-android.apk"
"$BT/aapt2" dump badging "$ROOT/../plume-android.apk" | head -5
echo "APK pret : $ROOT/../plume-android.apk"
