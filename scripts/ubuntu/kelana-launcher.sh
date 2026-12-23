#!/usr/bin/env bash
# Kelana Photobooth launcher for Ubuntu: a small window (zenity) to start the
# booth without a terminal. It builds the app when the code changed since the
# last build, then runs it in production mode (no `pnpm dev`).
#
# Installed by scripts/ubuntu/install-launcher.sh, which records the repo path
# and the PATH that finds node/corepack in ~/.config/kelana-booth/launcher.env.
#
# Usage: kelana-launcher.sh [menu|run|update]   (default: menu)

set -uo pipefail

CONFIG="${XDG_CONFIG_HOME:-$HOME/.config}/kelana-booth/launcher.env"
# shellcheck disable=SC1090
[ -f "$CONFIG" ] && . "$CONFIG"

REPO="${KELANA_REPO:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
BOOTH="$REPO/apps/booth"
STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/kelana-booth"
LOG="$STATE_DIR/launcher.log"
STAMP="$BOOTH/dist/.launcher-build-stamp"
TITLE="Kelana Photobooth"

mkdir -p "$STATE_DIR"
# zenity rejects non-ASCII text (…, ·) outside a UTF-8 locale.
case "${LC_ALL:-${LC_CTYPE:-${LANG:-}}}" in
  *UTF-8* | *utf8*) ;;
  *) export LC_ALL=C.UTF-8 ;;
esac
[ -n "${KELANA_PATH:-}" ] && export PATH="$KELANA_PATH:$PATH"

# Node is often installed with nvm, which a desktop launcher does not load.
if ! command -v node >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
fi

HAS_ZENITY=0
command -v zenity >/dev/null 2>&1 && [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ] && HAS_ZENITY=1

log() { printf '[%s] %s\n' "$(date '+%H:%M:%S')" "$*" >>"$LOG"; }

info() {
  if [ "$HAS_ZENITY" = 1 ]; then zenity --info --title="$TITLE" --text="$1" --width=420 2>/dev/null; else echo "$1"; fi
}

fail() {
  log "GAGAL: $1"
  if [ "$HAS_ZENITY" = 1 ]; then
    zenity --error --title="$TITLE" --width=520 \
      --text="$1\n\nDetail ada di log:\n$LOG\n\n$(tail -n 12 "$LOG" | sed 's/[<>&]/ /g')" 2>/dev/null
  else
    echo "GAGAL: $1 (lihat $LOG)" >&2
  fi
  exit 1
}

# Runs "$@" with output in the log, behind a pulsing progress window.
with_progress() {
  local text="$1"
  shift
  log "$text"
  if [ "$HAS_ZENITY" = 1 ]; then
    local status_file
    status_file="$(mktemp)"
    ( "$@" >>"$LOG" 2>&1; echo $? >"$status_file" ) |
      zenity --progress --pulsate --auto-close --no-cancel --title="$TITLE" --text="$text" --width=420 2>/dev/null
    local code
    code="$(cat "$status_file" 2>/dev/null || echo 1)"
    rm -f "$status_file"
    return "$code"
  fi
  echo "$text"
  "$@" >>"$LOG" 2>&1
}

check_tools() {
  [ -d "$BOOTH" ] || fail "Folder project tidak ditemukan:\n$REPO\n\nJalankan ulang install-launcher.sh dari folder project."
  command -v node >/dev/null 2>&1 || fail "Node.js tidak ditemukan.\nJalankan ulang install-launcher.sh dari terminal yang bisa menjalankan 'node'."
  command -v corepack >/dev/null 2>&1 || fail "corepack tidak ditemukan (ikut terpasang bersama Node.js)."
}

# What the build depends on: the checked-out commit, local edits and the .env values.
build_fingerprint() {
  {
    git -C "$REPO" rev-parse HEAD 2>/dev/null
    git -C "$REPO" status --porcelain --untracked-files=no -- apps/booth packages 2>/dev/null
    git -C "$REPO" diff HEAD -- apps/booth packages 2>/dev/null
    cat "$REPO"/.env* 2>/dev/null
  } | sha256sum | cut -d' ' -f1
}

do_build() {
  cd "$REPO" || fail "Tidak bisa masuk ke $REPO"
  if [ ! -d node_modules ] || [ ! -e "$BOOTH/node_modules/.bin/electron" ]; then
    with_progress "Memasang dependensi (sekali saja, bisa beberapa menit)…" corepack pnpm install ||
      fail "Gagal memasang dependensi."
  fi
  with_progress "Menyiapkan aplikasi booth (build)…" corepack pnpm --filter booth build ||
    fail "Build aplikasi booth gagal."
  build_fingerprint >"$STAMP"
  log "Build selesai."
}

ensure_built() {
  if [ -f "$BOOTH/dist/electron/main.js" ] && [ -f "$BOOTH/dist/renderer/index.html" ] &&
    [ "$(cat "$STAMP" 2>/dev/null)" = "$(build_fingerprint)" ]; then
    log "Build masih terbaru, langsung jalan."
    return 0
  fi
  do_build
}

do_update() {
  cd "$REPO" || fail "Tidak bisa masuk ke $REPO"
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    fail "Ada perubahan lokal di project, update dibatalkan supaya tidak hilang.\nMinta bantuan developer untuk merapikannya dulu."
  fi
  local branch
  branch="$(git rev-parse --abbrev-ref HEAD)"
  local before
  before="$(git rev-parse --short HEAD)"
  with_progress "Mengambil versi terbaru dari GitHub ($branch)…" git pull --ff-only origin "$branch" ||
    fail "Gagal mengambil update. Cek koneksi internet."
  local after
  after="$(git rev-parse --short HEAD)"
  with_progress "Memperbarui dependensi…" corepack pnpm install || fail "Gagal memperbarui dependensi."
  if [ "$before" = "$after" ]; then
    log "Sudah versi terbaru ($after)."
  else
    log "Update $before → $after."
  fi
}

do_run() {
  check_tools
  ensure_built
  cd "$BOOTH" || fail "Tidak bisa masuk ke $BOOTH"
  log "Menjalankan booth ($(git -C "$REPO" rev-parse --short HEAD 2>/dev/null))."
  local started
  started=$(date +%s)
  NODE_ENV=production BOOTH_OPEN_ADMIN="${BOOTH_OPEN_ADMIN:-1}" ./node_modules/.bin/electron . ${KELANA_ELECTRON_ARGS:-} >>"$LOG" 2>&1
  local code=$?
  log "Booth ditutup (kode $code)."
  # A crash right after start is almost always a setup problem worth showing.
  if [ "$code" -ne 0 ] && [ $(($(date +%s) - started)) -lt 20 ]; then
    fail "Booth berhenti tidak lama setelah dibuka (kode $code)."
  fi
}

# Shows a log file (default: the previous launch's, since this launch has only just started its own).
show_log() {
  local file="${1:-$LOG.1}"
  [ -f "$file" ] || file="$LOG"
  if [ "$HAS_ZENITY" = 1 ]; then
    zenity --text-info --title="$TITLE — log" --filename="$file" --width=900 --height=600 2>/dev/null
  else
    tail -n 80 "$file"
  fi
}

menu() {
  if [ "$HAS_ZENITY" != 1 ]; then
    do_run
    return
  fi
  local version
  version="$(git -C "$REPO" log -1 --format='%h · %cd' --date=format:'%d %b %Y %H:%M' 2>/dev/null)"
  local choice
  choice="$(zenity --list --title="$TITLE" --width=460 --height=400 --ok-label="Pilih" --cancel-label="Tutup" \
    --text="Versi: ${version:-?}\nPilih yang mau dilakukan:" \
    --column="Aksi" --hide-header \
    "Jalankan Booth" \
    "Update dari GitHub lalu jalankan" \
    "Build ulang lalu jalankan" \
    "Lihat log terakhir" 2>/dev/null)" || exit 0
  case "$choice" in
    "Jalankan Booth"*) do_run ;;
    "Update dari GitHub"*) check_tools; do_update; do_run ;;
    "Build ulang"*) check_tools; do_build; do_run ;;
    "Lihat log"*) show_log; menu ;;
    *) exit 0 ;;
  esac
}

# Fresh log per launch (the previous one is kept as launcher.log.1).
# "log": the last launch's log, without starting a new one.
if [ "${1:-}" = "log" ]; then
  show_log "$LOG"
  exit 0
fi
[ -f "$LOG" ] && mv -f "$LOG" "$LOG.1"
log "Kelana launcher di $REPO"

case "${1:-menu}" in
  run) do_run ;;
  update) check_tools; do_update; do_run ;;
  build) check_tools; do_build; do_run ;;
  *) menu ;;
esac
