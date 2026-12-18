/* Hero 3D panels: media, frame geometry and the telemetry HUD each one shows. */

export interface Tag {
  id: string
  label: string
  unit: string
  base: number
  step: number
  digits: number
  /** Half-width of the normal operating band: the sparkline never zooms in tighter than this. */
  band: number
}

export interface PanelHud {
  /** Header device and status, e.g. "PLC-01 · Online". */
  device: string
  status: string
  tags: readonly Tag[]
  /** Footer left; `footerShort` replaces it on narrow cards. */
  footer: string
  footerShort?: string
  /** Footer right, after the dot. */
  link: string
  /** Seed for the first-paint history (stable SSR-like first frame). */
  seed: number
}

export interface PanelConfig {
  id: string
  /** Selector label: "01 · Tablero PowerFlex". `shortName` is used on narrow screens. */
  name: string
  shortName: string
  ariaLabel: string
  media: {
    intro: { webm: string; mp4: string }
    loop: { webm: string; mp4: string }
    poster: string
  }
  /** Encoded frame size. Every clip is 900 px high, so all panels share the same vertical scale. */
  width: number
  height: number
  /** Seconds into the intro when the doors settle (Blender frame 72 @ 30 fps ≈ 2.4 s). */
  doorOpenAt: number
  hud: PanelHud
}

/** Shared frame box (4:5). Wider clips keep its height and bleed sideways over #090e1b. */
export const BOX_ASPECT = 4 / 5

const BASE = '/media/hero'

export const PANELS: readonly PanelConfig[] = [
  {
    id: 'powerflex',
    name: 'Tablero PowerFlex',
    shortName: 'PowerFlex',
    ariaLabel:
      'Tablero eléctrico industrial de Atlas Tecnologías con la puerta abierta: variador de frecuencia, borneras y módulos de seguridad.',
    media: {
      intro: { webm: `${BASE}/hero-panel-intro.webm`, mp4: `${BASE}/hero-panel-intro.mp4` },
      loop: { webm: `${BASE}/hero-panel-loop.webm`, mp4: `${BASE}/hero-panel-loop.mp4` },
      poster: `${BASE}/hero-panel-poster.webp`,
    },
    width: 720,
    height: 900,
    doorOpenAt: 2.3,
    hud: {
      device: 'PLC-01',
      status: 'Online',
      tags: [
        { id: 'PT-101', label: 'Presión de línea', unit: 'kg/cm²', base: 12.2, step: 0.12, digits: 1, band: 0.5 },
        { id: 'FT-102', label: 'Caudal', unit: 'm³/h', base: 36.9, step: 0.3, digits: 1, band: 1.2 },
        { id: 'TT-103', label: 'Temperatura', unit: '°C', base: 61.4, step: 0.06, digits: 1, band: 0.3 },
      ],
      footer: 'OPC-UA · 250 ms',
      link: 'Link',
      seed: 20241,
    },
  },
  {
    id: 'hot-oil',
    name: 'Tablero Hot Oil',
    shortName: 'Hot Oil',
    ariaLabel:
      'Tablero de control de horno Hot Oil de Atlas Tecnologías con las puertas abiertas: PLC GuardLogix 5380, pantalla PanelView Plus 7, controlador de llama Honeywell y gabinete auxiliar TS1.',
    media: {
      intro: { webm: `${BASE}/hero-hotoil-intro.webm`, mp4: `${BASE}/hero-hotoil-intro.mp4` },
      loop: { webm: `${BASE}/hero-hotoil-loop.webm`, mp4: `${BASE}/hero-hotoil-loop.mp4` },
      poster: `${BASE}/hero-hotoil-poster.webp`,
    },
    width: 1080,
    height: 900,
    doorOpenAt: 2.3,
    hud: {
      device: 'GuardLogix 5380',
      status: 'SIL3',
      // Same values as the PROCESOS screen on the HMI of the render.
      tags: [
        { id: 'TT-101', label: 'Temperatura de salida de aceite', unit: '°C', base: 151.0, step: 0.12, digits: 1, band: 0.6 },
        { id: 'PT-102', label: 'Presión de aceite', unit: 'bar', base: 3.4, step: 0.02, digits: 2, band: 0.08 },
        { id: 'FT-103', label: 'Caudal de aceite', unit: 'm³/h', base: 18.0, step: 0.15, digits: 1, band: 0.6 },
      ],
      footer: 'PanelView Plus 7 · 10.4"',
      footerShort: 'PanelView 7 · 10.4"',
      link: 'EC7800',
      seed: 7800,
    },
  },
]
