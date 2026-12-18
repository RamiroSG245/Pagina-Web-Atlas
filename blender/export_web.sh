#!/usr/bin/env bash
# Encode the rendered PNG frames into the hero web assets.
# Usage: blender/export_web.sh [frames_dir] [out_dir] [width] [prefix]
#   defaults: blender/render/frames  →  public/media/hero, 720 px wide, hero-panel-*
#   Tablero 2 (modular clips) and Tablero 1's closing clip: blender/export_hotoil_clips.sh
set -euo pipefail

FRAMES="${1:-blender/render/frames}"
OUT="${2:-public/media/hero}"
WIDTH="${3:-720}"
PREFIX="${4:-hero-panel}"
mkdir -p "$OUT"

# Browsers decode as BT.709 limited range; without an explicit matrix ffmpeg uses BT.601
# and the #090e1b background drifts by a few levels. The transfer is tagged sRGB, which is what the PNGs
# are: with bt709, hardware decoders apply that curve (#040c1c on screen) and software ones do not.
VF="scale=${WIDTH}:-2:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709:range=tv"
TAGS=(-colorspace bt709 -color_primaries bt709 -color_trc iec61966-2-1 -color_range tv)
VP9=(-c:v libvpx-vp9 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -an)
X264=(-c:v libx264 -preset slow -profile:v high -movflags +faststart -an)

encode() { # name start count vp9_crf x264_crf
  local name=$1 start=$2 count=$3
  ffmpeg -v error -y -framerate 30 -start_number "$start" -i "$FRAMES/%04d.png" -frames:v "$count" \
    -vf "$VF" "${TAGS[@]}" "${VP9[@]}" -crf "$4" "$OUT/$name.webm"
  ffmpeg -v error -y -framerate 30 -start_number "$start" -i "$FRAMES/%04d.png" -frames:v "$count" \
    -vf "$VF" "${TAGS[@]}" "${X264[@]}" -crf "$5" "$OUT/$name.mp4"
}

encode "$PREFIX-intro" 1 75 36 25    # Frames 1–75: door opens.
encode "$PREFIX-loop" 76 120 38 26   # Frames 76–195: periodic LED loop.

# Poster: door open, LEDs on (frame 76). Uses libwebp if ffmpeg has it, else cwebp.
if ffmpeg -hide_banner -encoders 2>/dev/null | grep -q libwebp; then
  ffmpeg -v error -y -i "$FRAMES/0076.png" -vf "scale=${WIDTH}:-2:flags=lanczos" \
    -c:v libwebp -quality 82 -compression_level 6 "$OUT/$PREFIX-poster.webp"
else
  cwebp -quiet -q 82 -m 6 -resize "$WIDTH" 0 "$FRAMES/0076.png" -o "$OUT/$PREFIX-poster.webp"
fi

ls -l "$OUT"/"$PREFIX"-* | awk '{printf "%8.1f KB  %s\n", $5/1024, $9}'
