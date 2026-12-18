#!/usr/bin/env bash
# Generate the 2D textures used by setup_hotoil_panel.py (HMI screen, engraved plates, legends).
# Requires ImageMagick 7 (`magick`). Output: blender/textures/hotoil_*.png
# No customer names anywhere: only technical captions and the ATLAS label.
set -euo pipefail

OUT="$(cd "$(dirname "$0")" && pwd)/textures"
mkdir -p "$OUT"
F_BOLD="/System/Library/Fonts/Supplemental/Arial Bold.ttf"
F_NARROW="/System/Library/Fonts/Supplemental/Arial Narrow Bold.ttf"
F_REG="/System/Library/Fonts/Supplemental/Arial.ttf"

BG="#090e1b"; PANEL="#0f1628"; LINE="#2a3550"; AMBER="#ffaa01"; SAND="#ffd47d"
GREEN="#38ff6a"; RED="#ff4a3d"; GAS="#ffd400"; AIR="#3d8bff"; OIL="#56607a"; TXT="#c9d2e3"

# ── HMI: stylised PROCESOS screen (PanelView Plus 7 10.4", 4:3) ─────────────────
magick -size 1024x768 "xc:$BG" \
  -fill "$PANEL" -draw "rectangle 0,0 1024,54" \
  -fill "$AMBER" -draw "rectangle 0,54 1024,56" \
  -font "$F_BOLD" -pointsize 30 -fill "$AMBER" -annotate +24+38 "PROCESOS" \
  -font "$F_NARROW" -pointsize 22 -fill "$SAND" -annotate +210+36 "HORNO HOT OIL" \
  -fill "$TXT" -annotate +880+36 "14:32:08" \
  -fill "$GREEN" -draw "circle 846,28 853,28" \
  \
  -fill none -stroke "$LINE" -strokewidth 2 -draw "roundrectangle 18,74 300,388 6,6" \
  -stroke none -fill "$PANEL" -draw "rectangle 20,76 298,108" \
  -font "$F_NARROW" -pointsize 20 -fill "$AMBER" -annotate +30+100 "BURNER CONTROL STATUS" \
  -font "$F_REG" -pointsize 18 -fill "$TXT" \
  -annotate +34+142 "HONEYWELL EC7800" \
  -annotate +34+178 "ESTADO" -annotate +34+212 "PILOTO" -annotate +34+246 "LLAMA" \
  -annotate +34+280 "VALV. PRINCIPAL" -annotate +34+314 "SEÑAL LLAMA" -annotate +34+348 "AIRE COMB." \
  -font "$F_BOLD" -fill "$GREEN" -annotate +196+178 "MARCHA" -annotate +196+212 "OK" -annotate +196+246 "ON" \
  -annotate +196+280 "ABIERTA" -fill "$SAND" -annotate +196+314 "4.2 Vdc" -fill "$GREEN" -annotate +196+348 "OK" \
  -fill "$GREEN" -draw "circle 278,172 284,172" -draw "circle 278,206 284,206" -draw "circle 278,240 284,240" \
  \
  -fill none -stroke "$LINE" -strokewidth 2 -draw "roundrectangle 18,404 300,690 6,6" \
  -stroke none -fill "$PANEL" -draw "rectangle 20,406 298,438" \
  -font "$F_NARROW" -pointsize 20 -fill "$AMBER" -annotate +30+430 "TIC-001  ·  PID" \
  -fill "#3b2a05" -draw "roundrectangle 196,412 288,434 4,4" \
  -font "$F_BOLD" -pointsize 16 -fill "$AMBER" -annotate +218+429 "AUTO" \
  -font "$F_BOLD" -pointsize 64 -fill "$SAND" -annotate +34+520 "145" \
  -pointsize 30 -annotate +158+520 "°C" \
  -font "$F_REG" -pointsize 18 -fill "$TXT" -annotate +34+566 "SP" -annotate +34+600 "PV" -annotate +34+634 "OUT" \
  -font "$F_BOLD" -fill "$SAND" -annotate +120+566 "145.0 °C" -annotate +120+600 "144.8 °C" -annotate +120+634 "62 %" \
  -fill "$LINE" -draw "rectangle 34,654 284,664" -fill "$AMBER" -draw "rectangle 34,654 189,664" \
  \
  -fill none -stroke "$OIL" -strokewidth 10 -draw "polyline 330,150 470,150 470,250" \
  -draw "polyline 640,250 640,150 830,150" \
  -stroke "$GAS" -strokewidth 8 -draw "polyline 330,610 500,610 500,560" \
  -stroke "$AIR" -strokewidth 8 -draw "polyline 330,660 610,660 610,560" \
  -stroke none -font "$F_NARROW" -pointsize 18 \
  -fill "$OIL" -annotate +334+138 "ACEITE IN" -annotate +740+138 "ACEITE OUT" \
  -fill "$GAS" -annotate +334+598 "GAS" -fill "$AIR" -annotate +334+648 "AIRE" \
  \
  -fill "#121a2e" -stroke "$SAND" -strokewidth 3 -draw "roundrectangle 420,240 690,560 18,18" \
  -fill none -stroke "#7a6a45" -strokewidth 5 -draw "polyline 470,250 470,300 640,300 640,340 470,340 470,380 640,380 640,250" \
  -stroke none -fill "#ff6a00" -draw "polygon 500,555 520,470 545,505 555,430 580,500 600,455 610,555" \
  -fill "$AMBER" -draw "polygon 515,555 532,490 552,515 560,465 578,515 592,485 598,555" \
  -fill "#fff1c2" -draw "polygon 535,555 548,515 558,530 566,505 578,555" \
  -font "$F_BOLD" -pointsize 34 -fill "$SAND" -annotate +505+430 "62 %" \
  -font "$F_NARROW" -pointsize 18 -fill "$TXT" -annotate +482+272 "HORNO H-001" \
  -annotate +700+470 "TT-101  151 °C" -annotate +700+500 "PT-102  3.4 bar" -annotate +700+530 "FT-103  18 m³/h" \
  \
  -fill "#0f3b1f" -stroke "$GREEN" -strokewidth 3 -draw "roundrectangle 860,200 1004,280 8,8" \
  -fill "#3d0f0f" -stroke "$RED" -draw "roundrectangle 860,310 1004,390 8,8" \
  -fill "#3b2a05" -stroke "$AMBER" -draw "roundrectangle 860,420 1004,500 8,8" \
  -stroke none -font "$F_BOLD" -pointsize 26 \
  -fill "$GREEN" -annotate +880+250 "MARCHA" -fill "$RED" -annotate +900+360 "PARO" -fill "$AMBER" -annotate +890+470 "RESET" \
  \
  -fill "$PANEL" -draw "rectangle 0,712 1024,768" -fill "$AMBER" -draw "rectangle 0,710 1024,712" \
  -font "$F_NARROW" -pointsize 22 -fill "$AMBER" -annotate +40+748 "PROCESOS" \
  -fill "$TXT" -annotate +250+748 "ALARMAS" -annotate +450+748 "TENDENCIAS" -annotate +680+748 "PID" -annotate +840+748 "SISTEMA" \
  -fill "$AMBER" -draw "rectangle 32,758 152,762" \
  "$OUT/hotoil_hmi.png"

# ── Engraved plates: black lamicoid, white text ────────────────────────────
plate() { # file width height pointsize text
  magick -size "$2x$3" "xc:#0b0b0c" -fill none -stroke "#5c5c5c" -strokewidth 4 \
    -draw "roundrectangle 8,8 $(($2 - 9)),$(($3 - 9)) 10,10" -stroke none \
    -font "$F_BOLD" -pointsize "$4" -fill "#f2f2f2" -gravity center -annotate +0+2 "$5" "$OUT/$1"
}
plate hotoil_plate_main.png 1800 220 104 "TABLERO DE CONTROL · HOT OIL"
plate hotoil_plate_ts1.png 1400 220 100 "TABLERO ELÉCTRICO TS1"
for t in R S T; do
  magick -size 160x80 "xc:#0b0b0c" -font "$F_BOLD" -pointsize 58 -fill "#f2f2f2" -gravity center -annotate +0+2 "$t" "$OUT/hotoil_tag_$t.png"
done

# ── E-stop legend: yellow plate, black text ────────────────────────────────
magick -size 600x600 "xc:#f2c200" -fill none -stroke "#1a1a1a" -strokewidth 6 -draw "roundrectangle 12,12 588,588 30,30" \
  -stroke none -font "$F_BOLD" -fill "#111111" -gravity north -pointsize 54 -annotate +0+36 "PARADA" \
  -gravity south -annotate +0+36 "EMERGENCIA" "$OUT/hotoil_estop.png"

# ── Electrical hazard triangle ─────────────────────────────────────────────
magick -size 512x450 xc:none -fill "#111111" -draw "polygon 256,6 506,444 6,444" \
  -fill "#f2c200" -draw "polygon 256,52 466,420 46,420" \
  -fill "#111111" -draw "polygon 280,150 200,300 252,300 222,390 316,250 262,250 300,150" \
  "$OUT/hotoil_hazard.png"

# ── Small hazard sticker for the HMI cover lid (yellow square, black border) ─
magick -size 256x256 "xc:#f2c200" -fill none -stroke "#111111" -strokewidth 10 -draw "rectangle 8,8 247,247" \
  -stroke "#111111" -strokewidth 9 -draw "polygon 128,46 214,200 42,200" \
  -stroke none -fill "#111111" -draw "polygon 138,92 106,152 128,152 114,186 152,132 130,132 146,92" \
  "$OUT/hotoil_hazard_sticker.png"

ls -l "$OUT"/hotoil_* | awk '{printf "%8.1f KB  %s\n", $5/1024, $9}'
