#!/data/data/com.termux/files/usr/bin/bash
set -e

cd "$HOME/WolfspaX"

if [ "$#" -eq 0 ]; then
  echo "Verwendung: ./mirror-codex.sh 'Dein Codex-Auftrag'"
  exit 1
fi

mkdir -p codex-mirror/reports

STAMP=$(date +%Y%m%d-%H%M%S)
REPORT="codex-mirror/reports/$STAMP.md"

codex exec --output-last-message "$REPORT" "$*"

cp "$REPORT" codex-mirror/latest.md

git add codex-mirror
git commit -m "Update Codex report $STAMP"
git push origin main

echo "Mirror aktualisiert: $REPORT"
