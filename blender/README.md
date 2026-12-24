# Tablero 3D del Hero — pipeline Blender → web

Escena: `setup_atlas_panel.py` (probado en Blender 5.3.1; compatible con 4.x).
Componentes web en `src/components/hero/`: `HeroPanelSwitcher.tsx` (carrusel, barra de telemetría y selector), `HeroPanelVideo.tsx` (un tablero) y `panels.ts` (clips, puertas y hitboxes). Ver la Fase 3.

Toda la escena es **procedural**: no hacen falta archivos CAD para renderizar. Cada equipo cuelga de un Empty `CAD_*`; si más adelante conseguís el modelo real, `import_cad()` lo reemplaza.

```
Intro  frames   1–75   (0,0–2,5 s @ 30 fps)  puerta 18° → 105° (ease-out quart), enciende el LCD
Loop   frames  76–195  (2,5–6,5 s, 120 f)    puerta quieta; RUN, TX/RX y LCD con patrones periódicos de 120 f
```

---

## Fase 1 — Modelado híbrido

### 1. Componentes comerciales: descargar el CAD oficial

Antes de descargar, confirmá el código exacto en la placa de cada equipo del tablero real. Los modelos de abajo salen de la foto y algunos son una suposición (están marcados).

| Pieza (placeholder en la escena) | Modelo probable | Dónde bajar el STEP |
|---|---|---|
| `CAD_PowerFlex` | Allen-Bradley PowerFlex 753/755, el frame según la potencia | Rockwell Automation: página del producto → *CAD Drawings* / *Product Compatibility and Download Center*. También en TraceParts |
| `CAD_Breakers_Row1` | Portafusibles Allen-Bradley 1492-FB o interruptores 1489 | Rockwell (CAD por catálogo) o TraceParts |
| `CAD_Terminals_Row1/2` | Borneras en riel DIN de 35 mm (Phoenix Contact UT/PT, Weidmüller o Wago, según la marca real) | Web del fabricante: cada ficha de producto trae la descarga 3D en STEP |
| `CAD_Contactors` | Allen-Bradley 100-C | Rockwell o TraceParts |
| `CAD_Disconnect` | Seccionador rotativo (Allen-Bradley 194E u otro, *a confirmar*) | Rockwell o TraceParts |
| `CAD_Safety_Modules` | Módulos de seguridad amarillos (Pilz PNOZ o Phoenix PSR, *a confirmar con la etiqueta*) | Web de Pilz / Phoenix Contact, o TraceParts |
| `CAD_Aux_Drives` | Equipos negros inferiores (*identificar el modelo*) | Según el fabricante |
| — (lateral) | Ventilador con filtro (Rittal SK o Pfannenberg) | Rittal / Pfannenberg |
| `CAD_Comms_Module` | Switch o módulo de comunicaciones (aloja los LEDs TX/RX) | Según el fabricante |

GrabCAD sirve como último recurso: los modelos los sube la comunidad, así que la escala y el detalle no están garantizados.

### Conversión STEP → Blender (FreeCAD)

1. **FreeCAD 1.x**: `Archivo → Abrir` el `.step`. Borrá lo que no se ve desde el frente (tornillería interna, roscas, piezas ocultas por la carcasa).
2. **Malla controlada**: seleccioná los sólidos → *Mesh Design → Malla desde forma* → *Standard*, con desviación de superficie de **0,1 mm** y desviación angular de **15°**. Así evitás millones de triángulos en los radios chicos.
3. **Exportá** la malla a `.glb` (`Archivo → Exportar → glTF`) o a `.obj`.
4. **Escala**: FreeCAD trabaja en mm y la escena está en metros.
   - `.obj` → al importar en Blender, usá *Scale* = **0.001**.
   - `.glb` → `import_cad()` detecta la escala: si el modelo mide más de 5 m, asume que vino en mm y lo multiplica por 0,001. Verificá siempre con la regla (`N → Item → Dimensions`, con la unidad de la escena en mm).
5. **En Blender**, desde la consola de Python con la escena abierta:
   ```python
   from setup_atlas_panel import import_cad   # o pegá la función en la consola
   import_cad("CAD_PowerFlex", "/ruta/powerflex753.glb")
   ```
   La función emparenta el modelo al Empty, lo pone en el origen local, oculta la geometría procedural (`atlas_proxy`) y corre `polish_imported_materials()`. El origen del CAD tiene que ser **la cara trasera centrada**, la que apoya en la chapa de montaje.
6. **Limpieza**: aplicá `Merge by Distance` y *Shade Auto Smooth* (30°). Si una pieza pasa los ~150k triángulos, agregale un `Decimate` en modo *Collapse* con un ratio de 0,3 a 0,5. A la distancia de cámara no se nota.
7. **Materiales**: `polish_imported_materials(obj)` se aplica sola desde `import_cad()`. A los materiales planos del CAD les agrega rugosidad variable con ruido (0,34–0,46 en plásticos y 0,20–0,34 en metales), un *bump* suave y `Specular IOR Level` 0,45; además suaviza la malla por ángulo y le pone un bevel mínimo. Si querés que comparta el color exacto de la escena, asignale los `ATL_*` a mano.
8. **LEDs y LCD**: no son proxies y sobreviven al import. Movelos (G con snap a cara) sobre el HIM real del PowerFlex y sobre el módulo de comunicaciones.

### 2. Lo que modela el script

| Bloque | Empty / colección | Detalle procedural |
|---|---|---|
| Envolvente, visera y chapa galvanizada | `Enclosure/*` | Pintura epoxi texturada y bevel en todas las aristas |
| Puerta | `Door` | Origen en el eje de bisagras, burlete, marco perforado y portaplanos ranurado (booleano real) |
| Placa ATLAS | `ATLAS_Plate` + `ATLAS_Label` | Logo real (`textures/atlas_label.png`, generado desde `public/images/logo/AtlasNegroTransparente.png`) |
| Pulsadores y pilotos traseros | `PB_*` | Tuerca, adaptador, bloque de contactos y bornes |
| Mazo de la puerta | `Door_Harness`, `Door_Tie_*` | Precintos y bajadas de color a cada pulsador |
| Mazo puerta ↔ gabinete | `Door_Crossing_Harness` | Hook a la puerta: sigue la apertura |
| Variador estilo PowerFlex | `CAD_PowerFlex` | Cuerpo blanco, carcasa superior oscura en relieve, HIM con LCD y keypad, ranuras laterales y tapa inferior texturada |
| Fila 1 (riel DIN) | `CAD_Breakers_Row1`, `CAD_Relays_Row1`, `CAD_Terminals_Row1`, `CAD_FuseTerminals_Row1` | Térmicas con palanca, relés, borneras y portafusibles; riel visible con topes |
| Fila 2 | `CAD_Terminals_Row2*`, `CAD_Comms_Module` | Borneras grises, azules y PE; módulo de comunicaciones con LEDs TX/RX |
| Contactores y seccionador | `CAD_Contactors`, `CAD_Disconnect` | Bornes escalonados con tornillos; maneta giratoria con eje de acero hacia la puerta |
| Arrancadores inferiores | `CAD_Aux_Drives` | Cuerpo negro, bornes escalonados, dial y botón de test |
| Módulos de seguridad | `CAD_Safety_Modules` | Tres cuerpos amarillos, bornes, rejilla, visor y tres LEDs animados cada uno |
| Cablecanales | `Cable_Ducts/*` | Dedos reales (geometría con Array) y tapa |
| Cableado | `Wiring/*` | Bajadas a los canales, potencia del variador, seccionador → contactores y cables de campo desde los prensacables |

---

## Fase 2 — Render

### Correr la escena

```bash
# Interactivo: Blender → Scripting → abrir setup_atlas_panel.py → Run Script → guardar como atlas_panel.blend
# Headless:
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
  --python blender/setup_atlas_panel.py \
  --python-expr "import bpy; bpy.ops.wm.save_as_mainfile(filepath='blender/atlas_panel.blend')"
```

### Por qué el fondo coincide exacto con `#090e1b`

- `film_transparent = True`: el render sale con alfa y el piso es un *shadow catcher* de 80 m, así que su borde queda en el horizonte.
- El compositor apoya el render sobre una placa RGB plana `#090e1b`. El resultado es un PNG opaco, sin alfa.
- *View Transform* **Standard**, `dither_intensity = 0` y `exposure = -0.35`. La placa se precompensa (× 2^0,35) para que el exposure no corra el fondo.
- **Light linking**: las luces de estudio no iluminan el piso, así que no proyectan sombras largas sobre él. La luz de recorte (`Rim_Neutral`, blanco-fría, 22 W) tampoco ilumina el pedestal. Solo una luz cenital suave (`Contact_Overhead`) llega al piso y genera la sombra de contacto bajo el pedestal.
- **Umbral de alfa del catcher (`CATCHER_ALPHA_FLOOR = 0.26`)**: con light linking, el catcher deja un velo parejo de ~20 % de alfa en todo el piso. El umbral lo descarta y conserva la sombra de contacto, que es mucho más densa.
- El glare (*Fog Glow*, umbral 4,0) va **después** del Alpha Over. Así solo brillan los LEDs y nunca difumina el alfa hacia el fondo.
- Las luces de área no son visibles para la cámara: de espaldas se verían como rectángulos negros.
- Verificado en `f1` y `f120`: 8 puntos del borde (esquinas y puntos medios) dan `090e1b` exacto.

### Frame de prueba (antes del render completo)

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b blender/atlas_panel.blend --python-expr "
import bpy, os
s = bpy.context.scene
s.frame_set(120)
s.render.filepath = os.path.abspath('blender/render/test/atlas_panel_test_f120.png')
bpy.ops.render.render(write_still=True)"
open blender/render/test/atlas_panel_test_f120.png
```

En este Mac (Metal) tarda **≈ 14,5 s por frame** con la configuración de la escena: 864×1080, 64 samples adaptativos (umbral 0,025), OIDN, rebotes 6/3/3 y `use_persistent_data`.

### Renderizar los frames

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b blender/atlas_panel.blend -a
# → blender/render/frames/0001.png … 0195.png (864×1080, RGB de 8 bits)
```

Medido en un M4 Pro (Metal): los 195 frames tardan **12 min 58 s** (≈ 4 s por frame). Con `use_persistent_data` la escena y el BVH se cargan una sola vez, por eso cada frame sale más rápido que el frame de prueba suelto (≈ 14,5 s). Para iterar rápido, bajá a 16 samples y 50 % de resolución.

---

## Exportar con ffmpeg

```bash
blender/export_web.sh                      # blender/render/frames → public/media/hero
blender/export_web.sh <frames_dir> <out>   # rutas propias
```

Qué genera el script:
- `hero-panel-intro.{webm,mp4}`: frames 1–75.
- `hero-panel-loop.{webm,mp4}`: frames 76–195. Son 120 frames periódicos: el 196 sería igual al 76.
- `hero-panel-poster.webp`: el frame 76. Si el ffmpeg instalado no trae `libwebp` (el de Homebrew de esta máquina no lo trae), usa `cwebp`.

Escala a 720 px de ancho, codifica VP9 (CRF 36/38) y H.264 (CRF 25/26 con `faststart`), sin audio.

Los navegadores interpretan el video como BT.709 de rango limitado. Por eso el script fuerza `out_color_matrix=bt709` y etiqueta el stream con `setparams`: sin eso, la etiqueta sRGB del PNG pisa la del encoder. Está en un script bash porque zsh no separa variables con varios flags.

La **transferencia** va etiquetada como sRGB (`iec61966-2-1`), que es la de los PNG. Con `bt709`, el decodificador por hardware de macOS aplica esa curva y el fondo sale `#040c1c`; el de software, que Chrome usa en los videos chicos, no la aplica. Esa diferencia dejaba un recuadro visible alrededor del overlay del TS1.

Probado con el render de vista previa: el fondo codificado da Y'CbCr 28/134/125, que es exactamente `#090e1b` en BT.709 de rango limitado. Pesos medidos con el render final: intro 57 KB (WebM) / 74 KB (MP4), loop 25 KB / 30 KB y poster 17 KB. En total, 108 KB en WebM o 128 KB en MP4, poster incluido.

**Peso**: cada navegador baja *una* sola familia (WebM o MP4) más el poster, así que el presupuesto de 1,5 MB aplica a `intro + loop + poster` de un mismo formato. Si te pasás, subí el CRF de a 2 puntos (36 → 38 → 40). El fondo es plano y la mayoría del cuadro está quieto, así que comprime muy bien.

**Control de color**: abrí la web, sacá una captura y medí el borde del video con un cuentagotas. Si difiere 1 o 2 niveles de `#090e1b` (pasa con algunos decodificadores), la máscara radial del componente ya lo disimula.

---

## Fase 3 — Integración

| Archivo | Responsabilidad |
|---|---|
| `panels.ts` | Configuración de cada tablero: capas, clips, puertas, polígonos clicables y telemetría |
| `useDoors.ts` | Máquina de estados por puerta: `open → closing → closed → opening` |
| `ClipStack.tsx` | Pila de `<video>`, uno por clip. Nunca cambia un `src` |
| `DoorHotspots.tsx` | SVG con los polígonos clicables, puntos ámbar y tooltips |
| `TelemetryBar.tsx` | Barra SCADA debajo del tablero, de alto fijo |

- **Cambio de clip sin parpadeo**: cada clip empieza en el cuadro en que termina el anterior. El nuevo arranca debajo y sube recién cuando pintó su primer cuadro (`requestVideoFrameCallback`).
- **Clic o swipe**: un toque que se desplaza 10 px o más en horizontal no acciona la puerta.
- **Fallback**: con `prefers-reduced-motion`, Save-Data o el autoplay bloqueado se muestra el poster estático, sin puertas interactivas.
- El loop se pausa cuando sale de pantalla o la pestaña queda en segundo plano.
- Los polígonos y puntos de `panels.ts` están en píxeles del video codificado (720×900 y 1080×900). Si cambia la cámara o el ángulo de una puerta, hay que volver a medirlos.

---

## Tablero 2 — Hot Oil (`setup_hotoil_panel.py`)

Modelado según los planos topográficos `0001-TC-E-TOP-001` Rev B (hojas 1–3). **No lleva nombres de cliente**: el cobertor no lleva cartel y la única placa dice `TABLERO ELÉCTRICO TS1`.

- Importa los helpers de `setup_atlas_panel.py`, así que estudio, exposición, placa `#090e1b`, shadow catcher, glare, lente y azimut de cámara son los mismos que en el Tablero 1.
- Mismo ritmo: intro 1–75 (puerta principal 6→72, TS1 12→75 con 0,2 s de desfase, barra LED 16→40) y loop periódico 76–195.
- Cuadro **1296×1080** con `sensor_fit = VERTICAL`: los 36 mm cubren siempre los 1080 px de alto, como en el cuadro vertical del Tablero 1. Con `AUTO`, un cuadro apaisado pasaría a usar el ancho y acercaría la cámara sin aviso.
- La tapa del cobertor de la HMI queda levantada 115° desde el frame 1.

```bash
blender/make_hotoil_textures.sh                              # HMI, placas, leyendas (ImageMagick 7)
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/setup_hotoil_panel.py
/Applications/Blender.app/Contents/MacOS/Blender -b blender/hotoil_panel.blend \
  --python blender/render_hotoil_check.py -- 120 Camera /tmp/check.png [samples] [percent]   # frame suelto
/Applications/Blender.app/Contents/MacOS/Blender -b blender/hotoil_panel.blend -a           # → blender/render/hotoil/frames
```

`Camera_Detail` es solo para verificar las filas 1–3; el clip web usa `Camera`.

### Clips modulares (puertas interactivas)

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender
for c in main hmi ts1; do $B -b blender/hotoil_panel.blend --python blender/render_hotoil_clips.py -- $c; done
blender/export_hotoil_clips.sh     # también genera hero-panel-close del Tablero 1
```

130 cuadros a ~25 s cada uno (CPU, M4 Pro). El script saltea los cuadros que ya existen, así que se puede cortar y retomar. Necesita además los cuadros `76–195` de `render/hotoil/frames` para el loop.

| Clip | Cuadros | Qué se mueve |
|---|---|---|
| `hotoil_main_open` / `_close` | 72 | Puerta principal 0 → 102°, barra LED y LEDs de los equipos |
| `hotoil_main_loop` | 120 | LEDs de comunicaciones |
| `hotoil_hmi_open` / `_close` | 22 | Tapa de la HMI 0 → 115°, con la puerta principal cerrada |
| `hotoil_ts1_open` / `_close` | 36 | Puerta del TS1 0 → 78°, recortada y superpuesta |

Los `_close` son los mismos cuadros al revés. Los de las puertas van a 37,5 fps: 1,25× más rápido sin descartar cuadros.

**Costura del TS1.** La puerta principal le hace sombra a la luz principal, y por eso la pared izquierda del TS1 cambia unos 16 niveles (de 255) entre abierta y cerrada. De ahí salen dos reglas:

1. El recorte empieza en la esquina del TS1 (`x = 714` de 1080). La pared queda en la capa base.
2. La capa base tiene el TS1 cerrado, y el overlay solo se ve mientras esa puerta no está cerrada.

El recorte está definido en dos lugares que tienen que coincidir: `TS1_CROP` en `export_hotoil_clips.sh` y `crop` en `panels.ts`.

En la web, `HeroPanelSwitcher` mantiene la caja 4:5 del Tablero 1. El clip del Tablero 2 (6:5) se dibuja a la misma altura y desborda a los costados solo con fondo, así que cambiar de tablero no mueve el layout.
