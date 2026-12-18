#!/bin/bash
# box.sh: everything that builds, tests, serves or renders the game runs in the lab box
# "amir-kabir" on lab-01, never on claude-dev. This script is the only door to it.
#
#   tools/box.sh sync                 make /srv/game in the box match this folder (minus .git, out, node_modules)
#   tools/box.sh run 'CMD'            sync, then run CMD (a bash string) in /srv/game
#   tools/box.sh exec 'CMD'           run CMD in /srv/game without syncing first
#   tools/box.sh pull REMOTE LOCAL    copy /srv/game/REMOTE (file or folder) from the box into LOCAL (a folder here)
#
# The box serves /srv/game/www at http://127.0.0.1:8080 (see tools/box-setup.sh).
set -euo pipefail
BOX=amir-kabir
here=$(cd "$(dirname "$0")/.." && pwd)
LAB=(ssh -o BatchMode=yes -o ConnectTimeout=15 -o ServerAliveInterval=20 -o ProxyJump="$LAB_JUMP" "$LAB_HOST")

sync_code(){
  tar -C "$here" --exclude=./.git --exclude=./out --exclude=node_modules --exclude=./android/app/build \
      --exclude=./android/.gradle --exclude=./dist -czf - . |
    "${LAB[@]}" "sudo -n incus exec $BOX -- bash -c 'set -e; t=/srv/.sync-\$\$; rm -rf \$t; mkdir -p \$t /srv/game; tar -xzf - -C \$t; rsync -a --delete --exclude=/out --exclude=node_modules --exclude=/android/app/build --exclude=/android/.gradle --exclude=/dist \$t/ /srv/game/; rm -rf \$t'"
}
in_box(){ # bash string
  local b64; b64=$(printf '%s' "$1" | base64 -w0)
  "${LAB[@]}" "sudo -n incus exec $BOX --cwd /srv/game --env HOME=/root -- bash -lc 'echo $b64 | base64 -d | bash'" </dev/null
}
case "${1:-}" in
  sync) sync_code ;;
  run)  sync_code; in_box "$2" ;;
  exec) in_box "$2" ;;
  pull) mkdir -p "$3"
        "${LAB[@]}" "sudo -n incus exec $BOX --cwd /srv/game -- tar -czf - '$2'" </dev/null | tar -xzf - -C "$3" ;;
  *) sed -n 2,11p "$0"; exit 1 ;;
esac
