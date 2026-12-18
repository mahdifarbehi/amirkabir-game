#!/bin/bash
# Runs INSIDE the lab box (tools/box.sh run 'bash tools/dist.sh'). Builds out/dist: the game with all
# JavaScript bundled and minified into one file by esbuild, dev pages and the vendor folder left out.
# The APK is built from out/dist:  WWW_DIR=/srv/game/out/dist bash tools/apk/build-apk.sh
set -euo pipefail
cd /srv/game
ES=/srv/tools/node_modules/.bin/esbuild
[ -x "$ES" ] || (cd /srv/tools && npm install --silent --no-fund --no-audit esbuild@0.24.2)
rm -rf out/dist; mkdir -p out/dist/src out/dist/licenses
rsync -a --exclude=/src --exclude=/dev --exclude=/vendor www/ out/dist/
"$ES" www/src/main.js --bundle --minify --format=esm --target=es2020 --legal-comments=none \
  --alias:three/addons=./www/vendor/three/addons --alias:three=./www/vendor/three/three.module.js \
  --outfile=out/dist/src/main.js --log-level=warning
python3 - <<'PY'
import re
p='out/dist/index.html'; s=open(p,encoding='utf-8').read()
s=re.sub(r'<script type="importmap">.*?</script>\n?','',s,flags=re.S)
open(p,'w',encoding='utf-8').write(s)
PY
cp www/vendor/three/LICENSE out/dist/licenses/three-LICENSE.txt
cp www/fonts/OFL.txt out/dist/licenses/Vazirmatn-OFL.txt 2>/dev/null || true
echo "dist: $(find out/dist -type f | wc -l) files, $(du -sh out/dist | cut -f1), main.js $(du -h out/dist/src/main.js | cut -f1)"
