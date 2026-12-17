# Tablero 3D del Hero — pipeline Blender → web

Escena: `setup_atlas_panel.py` (probado en Blender 5.3.1; compatible con 4.x).
Componente web: `src/components/hero/HeroPanelVideo.tsx` (todavía no está montado en el Hero; el Mini-SCADA `HmiPanel` sigue activo).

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
   La función emparenta el modelo al Empty, lo pone en el origen local y oculta los proxies (`atlas_proxy`). El origen del CAD tiene que ser **la cara trasera centrada**, la que apoya en la chapa de montaje.
6. **Limpieza**: aplicá `Merge by Distance` y *Shade Auto Smooth* (30°). Si una pieza pasa los ~150k triángulos, agregale un `Decimate` en modo *Collapse* con un ratio de 0,3 a 0,5. A la distancia de cámara no se nota.
7. **Materiales**: reemplazá los colores de CAD por los de la escena (`ATL_Plastic_Light`, `ATL_Plastic_Dark`, `ATL_Safety_Yellow`…), así todo comparte el mismo look.
8. **LEDs y LCD**: no son proxies y sobreviven al import. Movelos (G con snap a cara) sobre el HIM real del PowerFlex y sobre el módulo de comunicaciones.

### 2. Lo que modela el script (ingeniería propia)

| Pieza | Objeto o colección | Detalle |
|---|---|---|
| Envolvente con pestaña frontal | `Enclosure/Body_*` | Bevel de 2 mm y pintura epoxi texturada |
| Visera con separadores (ventilación) | `Canopy`, `Canopy_Spacer_*` | — |
| Puerta | `Door` | El **origen está en el eje de bisagras**: se anima solo con `rotation_euler.z` |
| Burlete perimetral | `Door_Gasket` | Curva cerrada con perfil redondo de 6 mm |
| Marco rigidizador interno, bisagras | `Door_Frame_*`, `Hinge_*` | — |
| Placa **ATLAS** | `ATLAS_Plate` + `ATLAS_Logo` | Cara interna de la puerta, arriba a la izquierda |
| Pedestal negro | `Pedestal/*` | Faldón, patas en A, patines y travesaño |
| Chapa de montaje galvanizada | `Mounting_Plate` | Brillo tipo spangle |
| Cablecanales ranurados | `Cable_Ducts/*` | Las ranuras están en el shader y solo aparecen en las paredes laterales |
| Rieles DIN | `DIN_Rails/*` | — |
| Mazos de cables | `Wiring/*`, `Door_Harness` | Curvas Bézier con espesor |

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

- `film_transparent = True`: el render sale con alfa, y el piso es un *shadow catcher*, así que solo aporta la sombra de contacto.
- El compositor apoya ese render sobre una placa RGB plana `#090e1b`, convertida a lineal. Resultado: PNG opaco, sin canal alfa.
- Usa *View Transform* **Standard** (con AgX o Filmic el valor se corre) y `dither_intensity = 0`.
- Verificado en el render de prueba: las tres esquinas leen `090e1b` exacto.
- El glare del compositor (*Fog Glow*, umbral 1.0) solo afecta a los LEDs y al LCD.

### Renderizar los frames

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b blender/atlas_panel.blend -a
# → blender/render/frames/0001.png … 0195.png (1080×1350, RGB de 8 bits)
```

Valores finales: 128 samples adaptativos con OIDN. Para iterar rápido, bajá a 16 samples y 50 % de resolución.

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

Probado con el render de vista previa: el fondo codificado da Y'CbCr 28/134/125, que es exactamente `#090e1b` en BT.709 de rango limitado. Los pesos medidos fueron intro ≈ 90 KB, loop ≈ 22–27 KB y poster ≈ 15 KB.

**Peso**: cada navegador baja *una* sola familia (WebM o MP4) más el poster, así que el presupuesto de 1,5 MB aplica a `intro + loop + poster` de un mismo formato. Si te pasás, subí el CRF de a 2 puntos (36 → 38 → 40). El fondo es plano y la mayoría del cuadro está quieto, así que comprime muy bien.

**Control de color**: abrí la web, sacá una captura y medí el borde del video con un cuentagotas. Si difiere 1 o 2 niveles de `#090e1b` (pasa con algunos decodificadores), la máscara radial del componente ya lo disimula.

---

## Fase 3 — Integración

Cuando existan los cinco archivos en `public/media/hero/`, reemplazá en `src/components/sections/HeroSection.tsx`:

```tsx
import HeroPanelVideo from '../hero/HeroPanelVideo'
// …
<HeroPanelVideo />   // en lugar de <HmiPanel />
```

Qué hace el componente:
- Reproduce `intro` una vez. Al terminar arranca `loop`, que ya está cargado debajo, y retira el intro recién cuando el loop pintó su primer frame (`requestVideoFrameCallback`, o el evento `playing` como respaldo). No aparece ningún cuadro negro en el cambio.
- Con `prefers-reduced-motion`, Save-Data / `prefers-reduced-data` o un autoplay bloqueado (por ejemplo, el modo de bajo consumo de iOS), muestra el poster estático con el HUD.
- El HUD aparece en el segundo 2,3 del intro, cuando la puerta se asienta. Se ubica sobre la puerta abierta, a la izquierda, sin tapar el variador.
- El loop se pausa cuando sale de pantalla o la pestaña queda en segundo plano.
