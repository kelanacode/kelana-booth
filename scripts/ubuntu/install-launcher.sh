#!/usr/bin/env bash
# Installs the "Kelana Photobooth" app icon on Ubuntu (app menu + desktop).
# Run once from a terminal in which `node` and `corepack` work:
#
#   bash scripts/ubuntu/install-launcher.sh
#
# Run it again after moving the project folder or changing the Node install.
# Remove with: bash scripts/ubuntu/install-launcher.sh --uninstall

set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LAUNCHER="$REPO/scripts/ubuntu/kelana-launcher.sh"
ICON="$REPO/apps/booth/resources/icon.png"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/kelana-booth"
APPS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
DESKTOP_DIR="$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")"
ENTRIES=(kelana-photobooth.desktop kelana-photobooth-update.desktop)

if [ "${1:-}" = "--uninstall" ]; then
  for entry in "${ENTRIES[@]}"; do rm -f "$APPS_DIR/$entry" "$DESKTOP_DIR/$entry"; done
  rm -rf "$CONFIG_DIR"
  echo "Ikon Kelana Photobooth dihapus."
  exit 0
fi

command -v node >/dev/null || { echo "node tidak ditemukan di terminal ini. Pasang Node.js dulu."; exit 1; }
command -v corepack >/dev/null || { echo "corepack tidak ditemukan. Pasang Node.js versi 16.9 ke atas."; exit 1; }

if ! command -v zenity >/dev/null; then
  echo "Memasang zenity (jendela dialog launcher)…"
  sudo apt-get install -y zenity
fi

chmod +x "$LAUNCHER"
mkdir -p "$CONFIG_DIR" "$APPS_DIR"

# A launcher started from the desktop does not read ~/.bashrc (nvm etc.), so
# remember where node and corepack live right now.
NODE_DIR="$(dirname "$(command -v node)")"
COREPACK_DIR="$(dirname "$(command -v corepack)")"
cat >"$CONFIG_DIR/launcher.env" <<EOF
# Written by install-launcher.sh on $(date '+%Y-%m-%d %H:%M').
KELANA_REPO="$REPO"
KELANA_PATH="$NODE_DIR:$COREPACK_DIR"
EOF

write_entry() {
  local file="$1" name="$2" comment="$3" arg="$4"
  cat >"$file" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=$name
Comment=$comment
Exec=bash "$LAUNCHER" $arg
Icon=$ICON
Terminal=false
Categories=Graphics;Photography;
StartupNotify=true
EOF
  chmod +x "$file"
}

write_entry "$APPS_DIR/kelana-photobooth.desktop" "Kelana Photobooth" "Jalankan booth Kelana (tanpa terminal)" "menu"
write_entry "$APPS_DIR/kelana-photobooth-update.desktop" "Kelana Photobooth — Update" "Ambil versi terbaru dari GitHub lalu jalankan booth" "update"

# Desktop icon too (GNOME asks to "Allow Launching" unless it is marked trusted).
if [ -d "$DESKTOP_DIR" ]; then
  cp -f "$APPS_DIR/kelana-photobooth.desktop" "$DESKTOP_DIR/"
  gio set "$DESKTOP_DIR/kelana-photobooth.desktop" metadata::trusted true 2>/dev/null || true
fi
update-desktop-database "$APPS_DIR" 2>/dev/null || true

echo
echo "Selesai. Buka 'Kelana Photobooth' dari menu aplikasi atau ikon di desktop."
echo "Pertama kali dibuka, aplikasi akan build dulu (1-2 menit)."
echo "Project: $REPO"
echo "Node   : $(node -v) ($NODE_DIR)"
