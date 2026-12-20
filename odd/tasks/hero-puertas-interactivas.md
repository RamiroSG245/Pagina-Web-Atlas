# Hero — puertas interactivas, clips modulares y HUD en barra

Objective: click-to-open/close doors on both 3D panels, modular clips, uncluttered Hero layout. Branch: `feat/hero-tablero-hot-oil` (merged in PR #11, deleted). Delivery: ask-on-risk.
Test runner: none in the repo → `npm run build` + scripted Google Chrome checks (Playwright, scratchpad only) + pixel comparison of renders.

## Specs

- S1 Tablero 1: "Sin re-renderizar en Blender". `close.mp4` = reverse of the intro, "acelerado a ~`1.25x`"; "frame 0 como estado cerrado".
- S2 Tablero 2 base layer, full frame: `hotoil_hmi_open.mp4` (~22 f, lid closed → raised, HMI lit, TS1 still), `hotoil_hmi_close.mp4` (reverse), `hotoil_main_open.mp4` (60–72 f, 0 → 102°, lid raised, LED bar and device LEDs power up, TS1 still), `hotoil_main_close.mp4` (reverse, ~1.25x), `hotoil_main_loop.mp4` ("loop sutil existente").
- S3 TS1 overlay: `hotoil_ts1_open.mp4` (~36 f, 0 → 78°, same camera and lights), cropped to its exact bounding box "sin invadir la visera ni la puerta principal", percentages for CSS; `hotoil_ts1_close.mp4` (reverse, ~1.25x). "Verificación obligatoria de costura" between main open/closed on the left edge of the crop; `mask-image` "~8–10 px solo en el borde izquierdo".
- S4 Intro of Hot Oil: "dispara `hotoil_main_open` y 200 ms después `hotoil_ts1_open` (sin duplicar archivos de video)".
- S5 States `'open' | 'closed' | 'opening' | 'closing'` per door. HMI lid starts open, "solo clicable cuando `mainDoor === 'closed'`"; TS1 "100% independiente". "Ignorar clics sobre una puerta mientras esa misma puerta está en transición".
- S6 "Cero parpadeo": no `src` swap; stacked preloaded `<video playsInline muted preload="auto">` swapped atomically on `onEnded`; Tablero 2 lazy.
- S7 Hitboxes: responsive SVG with the video's viewBox, `cursor-pointer` polygons per state. Amber (`#ffaa01`) micro-dots with a slow pulse after the intro, only on available doors. Hover tooltips: `Cerrar puerta principal` / `Abrir puerta principal`, `Cerrar tapa HMI` / `Abrir tapa HMI`, `Cerrar tablero TS1` / `Abrir tablero TS1`. Hint `Tocá las puertas para abrir o cerrar`, gone after the first click. Tap vs swipe: click only if horizontal travel `< 10px`.
- S8 Arrows leave the cabinet: `[<]  [01 · TABLERO POWERFLEX]  [02 · TABLERO HOT OIL]  [>]`.
- S9 HUD → "barra horizontal compacta estilo HUD SCADA" "debajo de la base del tablero", "el 100% del tablero abierto quede visible". Content synced per panel, subtle telemetry. Optional badge `PUERTA CERRADA · HMI ACTIVA` / `EN SERVICIO`.
- S10 `CLS = 0` when switching; 1440×900 and 1280×720 above the fold (panel + HUD + selector); no horizontal overflow on mobile.
- S11 `npm run build` + type check; report clip sizes in KB.

## Tasks

- T1 [S1–S4] Clip renders, encode script, media, seam check — inline — done
- T2 [S4–S7] Door engine, hotspots, tooltips, hint — inline — done (26/26 browser checks)
- T3 [S8–S10] Nav row + SCADA bar + layout — inline — done (CLS 0, overflow 0, switcher bottom 816/900 and 706/720)
- T4 [S10–S11] Browser verification, build, docs — inline — done on the production build

## Log

- L1 (2026-12-18) User request (verbatim fragments quoted in S1–S11): "Quiero esta mejora: […] llevarlo a nivel showcase puliendo el layout del Hero y haciendo que las puertas de ambos tableros sean **interactivas al hacer clic directo sobre ellas** (manteniendo la calidad de Cycles y el fondo `#090e1b`). Hacelo en 3 partes ordenadas".
- L2 Decision: lid angle stays at 115° (user wrote 112°): the existing loop, which must be reused, was rendered at 115°; 112° would jump on open → loop.
- L3 Seam check (S3) failed for an always-on overlay: the TS1 left wall is 14–20/255 brighter with the main door shut (main door shades the key light; mean 16 at x 768–865 of 1296, 0.7 from x 866 on) and so is the edge of the TS1 door when shut. Decision: crop starts on the TS1 corner (x 714/1080), the wall stays in the base layer; base clips have TS1 shut and the overlay is only visible while TS1 is not closed. The loop's static TS1 area is patched with ts1/0001.png (no re-render).
- L4 Decision: clicking the main door with the lid down raises the lid first, then opens (every main-door clip has the lid raised).
- L5 Tablero 1's frame 1 is 18° ajar, not shut. No re-render requested → "closed" = ajar.
- L6 Render done (130/130), encoded; `hero-hotoil-{intro,loop}.*` removed (replaced by the modular clips). MP4 totals: T1 163.9 KB, T2 377.6 KB.
- L7 Bugs found by measuring: (a) `reverse` read all 195 frames → `trim` first; (b) one-frame flash when the covered clip was rewound in the same task as the raise → rewind 200 ms later, 0 odd frames in ~4300 recorded; (c) visible box around the TS1 overlay: hardware vs software decoding of the bt709 transfer → clips tagged sRGB, background on screen now exactly #090e1b.
- L8 TS1 mask: 9 px of the 1080 px frame, weighted to the right (~6 px on screen), not 8–10 CSS px: a wider ramp would lie on the wall whose light changes. Checked in Chrome only; Safari not tested.
- L9 (2026-12-18) User: "colocar como Tablero principal y primero al "Tablero Hot Oil" y al segundo el de "Tablero Powerflex"", "Mover ligeramente la posicion de los tablero a la derecha", "Eliminar la grafica de tendendia en el HUD". Done: panel order swapped; on lg the column moves right with the viewport (36 px at 1440, max 80) and the box narrows below 1440 px so TS1 stays on screen (gap headline → lid at 1440: 0 → 33 px); sparkline removed.
- L10 (2026-12-18) User: "en iphone funciona bien, pushea, PR y mergea". Safari and iPhone tested by hand by the user, both OK (supersedes the "Safari not tested" note in L8). PR #11 merged to `main` (`2b2928f`); the 26 browser checks pass in Chrome against https://www.atlas-tec.com. Gentle AI review not run: its consent prompt was never answered. Feature closed.
