#!/bin/bash
# Packs dist/ into a signed Android app: dist/Final-Rush.apk
# Needs (Debian/Ubuntu): aapt apksigner zipalign dalvik-exchange libandroid-23-java and a JDK.
# The signing key (tools/android/final-rush.keystore) is private and not in git. Keep it: only an app
# signed with the same key can update an installed one. Set KEY_PASS to its password.
set -e
cd "$(dirname "$0")/../.."
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}; KEY=tools/android/final-rush.keystore; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
CODE=$(node -p "const [a,b,c]=require('./package.json').version.split('.');a*10000+b*100+ +c"); NAME=$(node -p "require('./package.json').version")
[ -f dist/index.html ] || { echo "run 'npm run build' first"; exit 1; }
[ -f $KEY ] || { echo "no signing key at $KEY"; exit 1; }
mkdir -p "$W"/{classes,res/drawable-xxhdpi,assets/game}; cp -r dist/. "$W/assets/game/"; rm -f "$W"/assets/game/Final-Rush.*; cp public/icon.png "$W/res/drawable-xxhdpi/icon.png"
javac -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d "$W/classes" $(find tools/android/src -name '*.java') 2>&1 | grep -v warning || true
${DX:-dalvik-exchange} --dex --output="$W/classes.dex" "$W/classes"
aapt package -f -M tools/android/AndroidManifest.xml -S "$W/res" -A "$W/assets" -I "$JAR" --min-sdk-version 23 --target-sdk-version 34 --version-code "$CODE" --version-name "$NAME" -0 arsc -0 webp -0 mp3 -F "$W/a.apk"
(cd "$W" && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 "$W/a.apk" "$W/b.apk"
apksigner sign --ks $KEY --ks-pass "pass:$KEY_PASS" --min-sdk-version 23 --out dist/Final-Rush.apk "$W/b.apk"; rm -f dist/Final-Rush.apk.idsig
ls -la dist/Final-Rush.apk
