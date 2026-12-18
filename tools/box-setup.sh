#!/bin/bash
# Runs INSIDE the lab box (as root), once: tools for testing and serving the game.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq rsync git curl unzip zip ca-certificates nodejs npm chromium python3 fonts-noto-core fonts-vazirmatn >/dev/null 2>&1 || \
apt-get install -y -qq rsync git curl unzip zip ca-certificates nodejs npm chromium python3 fonts-noto-core >/dev/null
mkdir -p /srv/game/www /srv/tools
cd /srv/tools
[ -d node_modules/playwright-core ] || npm install --silent --no-fund --no-audit playwright-core@1.49.1
# static server for the game, restarted on boot
cat > /etc/systemd/system/game-www.service <<'EOF'
[Unit]
Description=Static server for the Amir Kabir game (lab only)
[Service]
WorkingDirectory=/srv/game/www
ExecStart=/usr/bin/python3 -m http.server 8080 --bind 127.0.0.1
Restart=always
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable -q --now game-www.service
echo "node $(node -v) npm $(npm -v) chromium $(chromium --version 2>/dev/null | head -1)"
echo SETUP-OK
