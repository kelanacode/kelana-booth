#!/usr/bin/env bash
# Converts a vector EPS (e.g. a Freepik download) to a transparent PNG for the booth artwork slots.
# Usage: scripts/eps-to-png.sh <input.eps> <output.png> [width-px, default 1400]
# Needs Ghostscript (`gs`): apt install ghostscript / brew install ghostscript.
set -euo pipefail
in="${1:?input .eps}"
out="${2:?output .png}"
width="${3:-1400}"
# -dEPSCrop trims to the artwork's bounding box; pngalpha keeps the background transparent.
bbox_w=$(gs -q -dSAFER -dBATCH -dNOPAUSE -sDEVICE=bbox "$in" 2>&1 | sed -n 's/^%%BoundingBox: \([0-9-]*\) \([0-9-]*\) \([0-9-]*\) \([0-9-]*\).*/\3 \1/p' | awk '{print $1-$2}')
bbox_w="${bbox_w:-0}"
if [ "$bbox_w" -gt 0 ]; then
  res=$(awk -v w="$width" -v b="$bbox_w" 'BEGIN{printf "%d", (w/b)*72+0.5}')
else
  res=300
fi
gs -q -dSAFER -dBATCH -dNOPAUSE -dEPSCrop -sDEVICE=pngalpha -r"$res" -dTextAlphaBits=4 -dGraphicsAlphaBits=4 -sOutputFile="$out" "$in"
echo "wrote $out (about ${width}px wide)"
