#!/bin/bash
# Build a debug-signed APK of www/ without Gradle or the Android SDK installer
# (Google hosts are unreachable from the box). Run INSIDE the box from /srv/game:
#   tools/box.sh run 'bash tools/apk/build-apk.sh'
# Toolchain: Debian JDK 21 + apksigner + zipalign; aapt2 and r8 (d8) from the Aliyun
# mirror of Google Maven; android.jar (API 36) from Maven Central (Robolectric android-all).
# Heavy state lives in /srv/android (not overwritten by sync). Idempotent.
set -euo pipefail
SRC=${SRC:-/srv/game}
A=/srv/android
DL=$A/dl
B=$A/build
OUT=$SRC/out/amir-kabir.apk
APP_ID=game.amirkabir.khorasan
AAPT2_V=8.13.2-14304508
R8_V=8.13.25
ANDROID_ALL_V=16-robolectric-13921718-2
GMAVEN=https://maven.aliyun.com/repository/google
CENTRAL=https://repo1.maven.org/maven2
T=$SRC/tools/apk
mkdir -p "$DL" "$B" "$SRC/out"

step(){ echo "== $*"; }

# ---- 1. system packages (Debian, official) ----
need=()
command -v javac     >/dev/null || need+=(openjdk-21-jdk-headless)
command -v apksigner >/dev/null || need+=(apksigner)
command -v zipalign  >/dev/null || need+=(zipalign)
command -v zip       >/dev/null || need+=(zip unzip)
command -v python3   >/dev/null || need+=(python3)
if [ -f "$T/icon.png" ] && ! command -v convert >/dev/null; then need+=(imagemagick); fi
if [ ${#need[@]} -gt 0 ]; then
  step "apt install ${need[*]}"
  DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=900 install -y -qq --no-install-recommends "${need[@]}"
fi

# ---- 2. toolchain downloads (verified against the repository's .sha1) ----
fetch(){ # url dest
  local url=$1 dest=$2
  if [ ! -s "$dest" ]; then
    step "download $(basename "$dest")"
    curl -fL --retry 4 --retry-delay 3 -m 900 -o "$dest.part" "$url"
    local want have
    want=$(curl -fsL -m 60 "$url.sha1" | tr -d ' \n' | cut -c1-40)
    have=$(sha1sum "$dest.part" | cut -d' ' -f1)
    [ "$want" = "$have" ] || { echo "SHA1 mismatch for $url ($want vs $have)"; rm -f "$dest.part"; exit 1; }
    mv "$dest.part" "$dest"
  fi
}
fetch "$GMAVEN/com/android/tools/build/aapt2/$AAPT2_V/aapt2-$AAPT2_V-linux.jar" "$DL/aapt2.jar"
fetch "$GMAVEN/com/android/tools/r8/$R8_V/r8-$R8_V.jar" "$DL/r8.jar"
fetch "$CENTRAL/org/robolectric/android-all/$ANDROID_ALL_V/android-all-$ANDROID_ALL_V.jar" "$DL/android.jar"
if [ ! -x "$A/aapt2" ]; then
  unzip -oq "$DL/aapt2.jar" aapt2 -d "$A"; chmod +x "$A/aapt2"
fi
AAPT2=$A/aapt2
ANDROID_JAR=$DL/android.jar

# ---- 3. debug keystore (kept, so updates install over older builds) ----
KS=$A/debug.keystore
if [ ! -f "$KS" ]; then
  step "create debug keystore"
  keytool -genkeypair -keystore "$KS" -storepass android -keypass android -alias androiddebugkey \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US" >/dev/null
fi

# ---- 4. assets: current www/ (placeholder only inside the box if index.html is missing) ----
step "assets"
rm -rf "$B/assets"; mkdir -p "$B/assets/www"
rsync -a --exclude=.git --exclude=node_modules "${WWW_DIR:-$SRC/www}/" "$B/assets/www/"
if [ ! -f "$B/assets/www/index.html" ]; then
  echo "WARNING: www/index.html missing, using a placeholder page"
  cat > "$B/assets/www/index.html" <<'HTML'
<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>html,body{margin:0;height:100%;background:#1b2a41;color:#f2d98d;font:6vmin sans-serif;display:flex;align-items:center;justify-content:center}</style></head>
<body><div>امیرکبیر - placeholder<br><small id=s></small></div>
<script>document.getElementById('s').textContent='WebGL2: '+!!document.createElement('canvas').getContext('webgl2')+' | storage: '+(function(){try{localStorage.setItem('t','1');return localStorage.getItem('t')==='1'}catch(e){return false}})()</script></body></html>
HTML
fi

# ---- 5. resources + launcher icon ----
step "resources"
rm -rf "$B/res"; cp -r "$T/res" "$B/res"
declare -A SZ=([mdpi]=48 [hdpi]=72 [xhdpi]=96 [xxhdpi]=144 [xxxhdpi]=192)
for d in "${!SZ[@]}"; do mkdir -p "$B/res/mipmap-$d"; done
if [ -f "$T/icon.png" ]; then
  for d in "${!SZ[@]}"; do convert "$T/icon.png" -resize "${SZ[$d]}x${SZ[$d]}" "$B/res/mipmap-$d/ic_launcher.png"; done
else
  python3 -I - "$B/res" <<'PY'
import sys, zlib, struct
res = sys.argv[1]
sizes = {'mdpi':48,'hdpi':72,'xhdpi':96,'xxhdpi':144,'xxxhdpi':192}
def png(n):
    rows = []
    for y in range(n):
        r = bytearray([0])
        for x in range(n):
            # dark blue square with a gold diamond
            d = abs(x-n/2)+abs(y-n/2)
            r += bytes((0xE2,0xB3,0x3C,255)) if d < n*0.32 else bytes((0x1B,0x2A,0x41,255))
        rows.append(bytes(r))
    raw = zlib.compress(b''.join(rows), 9)
    def ch(t, d):
        c = struct.pack('>I', len(d)) + t + d
        return c + struct.pack('>I', zlib.crc32(t+d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 6, 0, 0, 0)) + ch(b'IDAT', raw) + ch(b'IEND', b'')
for k, n in sizes.items():
    open(f'{res}/mipmap-{k}/ic_launcher.png', 'wb').write(png(n))
PY
fi
rm -rf "$B/compiled"; mkdir -p "$B/compiled"
"$AAPT2" compile --dir "$B/res" -o "$B/compiled/res.zip"

# ---- 6. Java -> dex ----
step "compile java"
rm -rf "$B/classes" "$B/dex"; mkdir -p "$B/classes" "$B/dex"
javac -nowarn -encoding UTF-8 -source 11 -target 11 -Xlint:-options -cp "$ANDROID_JAR" \
  -d "$B/classes" $(find "$T/java" -name '*.java')
java -cp "$DL/r8.jar" com.android.tools.r8.D8 --release --min-api 24 --lib "$ANDROID_JAR" \
  --output "$B/dex" $(find "$B/classes" -name '*.class')

# ---- 7. link, add dex, align, sign ----
step "link + sign"
VCODE=$(( $(date +%s) / 60 ))
VNAME=1.0.$(date +%Y%m%d.%H%M)
"$AAPT2" link -o "$B/unsigned.apk" -I "$ANDROID_JAR" --manifest "$T/AndroidManifest.xml" \
  --min-sdk-version 24 --target-sdk-version 36 --version-code "$VCODE" --version-name "$VNAME" \
  -A "$B/assets" "$B/compiled/res.zip" --auto-add-overlay
( cd "$B/dex" && zip -q -j "$B/unsigned.apk" classes.dex )
rm -f "$B/aligned.apk" "$OUT"
zipalign -f -p 4 "$B/unsigned.apk" "$B/aligned.apk"
apksigner sign --ks "$KS" --ks-pass pass:android --key-pass pass:android --min-sdk-version 24 \
  --out "$OUT" "$B/aligned.apk"
rm -f "$OUT.idsig"

# ---- 8. report ----
step "verify"
apksigner verify --verbose --min-sdk-version 24 "$OUT" | head -8
echo "www files in APK: $(unzip -Z1 "$OUT" | grep -c '^assets/www/.*[^/]$')  (in www/: $(find "$B/assets/www" -type f | wc -l))"
ls -l "$OUT" | awk '{print "size:", $5, "bytes"}'
"$AAPT2" dump badging "$OUT" | grep -E "^(package|minSdkVersion|sdkVersion|targetSdkVersion|application-label:|launchable-activity|uses-permission|supports-screens|uses-feature)" || true
echo "uses-permission count: $("$AAPT2" dump badging "$OUT" | grep -c '^uses-permission' || true)"
"$AAPT2" dump xmltree --file AndroidManifest.xml "$OUT" | grep -E "screenOrientation|hardwareAccelerated|enableOnBackInvokedCallback" || true
echo "OK $OUT"
