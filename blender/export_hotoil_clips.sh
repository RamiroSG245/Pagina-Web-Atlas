#!/usr/bin/env bash
# Encode the modular clips of the interactive hero doors (see render_hotoil_clips.py).
# Usage: blender/export_hotoil_clips.sh [out_dir]      default: public/media/hero
#
# "close" clips are the reverse of the rendered frames, encoded from the PNGs (no second lossy pass).
# 1.25x faster = the same frames at 37.5 fps, so no frame is dropped and the motion stays even.
set -euo pipefail

OUT="${1:-public/media/hero}"
T1=blender/render/frames
T2=blender/render/hotoil
mkdir -p "$OUT"

# TS1 overlay crop inside the 1080×900 frame: w:h:x:y, all even. Mirrored in src/components/hero/panels.ts.
TS1_CROP="276:272:714:234"

# Same colour handling as export_web.sh: BT.709 matrix, limited range, sRGB transfer. The TS1 overlay is
# small enough for browsers to decode it in software, so a bt709 transfer would leave a visible box.
COLOR="format=yuv420p,setparams=color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709:range=tv"
SCALE="flags=lanczos:out_color_matrix=bt709:out_range=tv"
TAGS=(-colorspace bt709 -color_primaries bt709 -color_trc iec61966-2-1 -color_range tv)
VP9=(-c:v libvpx-vp9 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -an)
X264=(-c:v libx264 -profile:v high -movflags +faststart -an)

encode() { # name frames_dir start count fps width filters vp9_crf x264_crf [x264_preset, default slow]
  local name=$1 in=(-framerate "$5" -start_number "$3" -i "$2/%04d.png" -frames:v "$4") preset=${10:-slow}
  # trim first: `reverse` reads the whole image sequence, not just the -frames:v that are written.
  local vf="trim=end_frame=$4,scale=$6:-2:$SCALE,$7$COLOR"
  ffmpeg -v error -y "${in[@]}" -vf "$vf" "${TAGS[@]}" "${VP9[@]}" -crf "$8" "$OUT/$name.webm"
  ffmpeg -v error -y "${in[@]}" -vf "$vf" "${TAGS[@]}" "${X264[@]}" -preset "$preset" -crf "$9" "$OUT/$name.mp4"
}

# Tablero 1: only the closing clip is new (intro reversed).
encode hero-panel-close $T1 1 75 75/2 720 "reverse," 36 25

# Tablero 2, base layer.
# The first clip of the page: lighter H.264 (veryslow, CRF 28: -28 % bytes, SSIM 0.9911 vs 0.9932).
encode hotoil_main_open $T2/main 1 72 30 1080 "" 36 28 veryslow
encode hotoil_main_close $T2/main 1 72 75/2 1080 "reverse," 36 25

# The loop frames 76–195 have TS1 open; the base layer needs it shut. That area and the floor are static in
# the loop, so they come from ts1/0001.png: same scene frame, same light, TS1 shut.
LOOP=$T2/loop_ts1_closed
mkdir -p "$LOOP"
for f in $(seq 76 195); do
  n=$(printf '%04d' "$f")
  [ -f "$LOOP/$n.png" ] || magick "$T2/frames/$n.png" \
    \( "$T2/ts1/0001.png" -crop 430x328+866+280 +repage \) -geometry +866+280 -composite \
    \( "$T2/ts1/0001.png" -crop 1296x130+0+950 +repage \) -geometry +0+950 -composite \
    -define png:color-type=2 "$LOOP/$n.png"
done
encode hotoil_main_loop "$LOOP" 76 120 30 1080 "" 38 26
encode hotoil_hmi_open $T2/hmi 1 22 30 1080 "" 36 25
encode hotoil_hmi_close $T2/hmi 1 22 30 1080 "reverse," 36 25

# Tablero 2, TS1 overlay.
encode hotoil_ts1_open $T2/ts1 1 36 30 1080 "crop=$TS1_CROP," 32 22
encode hotoil_ts1_close $T2/ts1 1 36 75/2 1080 "crop=$TS1_CROP,reverse," 32 22

ls -l "$OUT" | awk 'NF > 8 {printf "%8.1f KB  %s\n", $5/1024, $9}'
