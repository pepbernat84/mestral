#!/bin/bash
# scripts/mac-mini/install-auto-deploy.sh
#
# Instal·la (o treu) la publicació automàtica de cada nit al Mac mini.
#
#   bash scripts/mac-mini/install-auto-deploy.sh            instal·la (cada nit a les 3:15)
#   bash scripts/mac-mini/install-auto-deploy.sh --ara      la fa córrer ara mateix (per provar-ho)
#   bash scripts/mac-mini/install-auto-deploy.sh --treure   la desinstal·la
#
# Vegeu DESPLEGAMENT.md, «Publicació automàtica».

set -euo pipefail
LABEL="online.mestral.autodeploy"
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/mestral-auto-deploy.log"
DOMAIN="gui/$(id -u)"

case "${1:-}" in
  --treure)
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "Publicació automàtica desinstal·lada. A partir d'ara, cal tornar a publicar a mà."
    exit 0 ;;
  --ara)
    launchctl kickstart -k "$DOMAIN/$LABEL"
    echo "En marxa. Mira què fa amb:  tail -f \"$LOG\""
    exit 0 ;;
  "") ;;
  *) echo "Opció desconeguda: $1"; exit 1 ;;
esac

mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$REPO/scripts/mac-mini/auto-deploy.sh</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>MESTRAL_REPO</key><string>$REPO</string>
  </dict>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>15</integer></dict>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST

launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
launchctl bootstrap "$DOMAIN" "$PLIST"
echo "Instal·lada. Cada nit a les 3:15 el Mac mini publicarà la darrera versió que hagi passat les proves."
echo "Per provar-ho ara:   bash scripts/mac-mini/install-auto-deploy.sh --ara"
echo "Registre:            $LOG"
