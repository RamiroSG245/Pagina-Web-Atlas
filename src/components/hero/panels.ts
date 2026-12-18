/* Hero 3D panels: clips, doors, frame geometry and the telemetry each one shows. */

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
  /** Last cell: companion device and its link. */
  aux: string
  /** Replaces `aux` on narrow screens. */
  auxShort?: string
  link: string
  /** Header badge, by state of the main door. */
  openBadge: string
  closedBadge: string
  /** Seed for the first-paint history (stable SSR-like first frame). */
  seed: number
}

/* ── Doors and clips ───────────────────────────────────────────────────── */

export type DoorId = 'main' | 'hmi' | 'ts1'
export type DoorState = 'open' | 'closed' | 'opening' | 'closing'
export type Doors = Partial<Record<DoorId, DoorState>>

export interface Clip {
  mp4: string
  webm: string
  loop?: boolean
}

/** Clickable area of a door in one resting state, in pixels of the encoded frame. */
export interface DoorShape {
  points: string
  /** Amber hint dot, on the latch or the free edge. */
  dot: readonly [number, number]
  /** Side of the dot the tooltip grows to. */
  tip: 'start' | 'center' | 'end'
}

export interface DoorConfig {
  id: DoorId
  /** Video layer that plays this door's clips. */
  layer: string
  openClip: string
  closeClip: string
  /** Idle clip once open; without it the last frame stays on screen. */
  loopClip?: string
  /** State before the intro runs. `opening` doors are the ones the intro animates. */
  initial: 'open' | 'opening'
  /** Only clickable while this other door is closed. */
  onlyWhenClosed?: DoorId
  /** Opening needs this other door open: it is opened first if it is not. */
  needsOpen?: DoorId
  openLabel: string
  closeLabel: string
  open: DoorShape
  closed: DoorShape
}

export interface LayerConfig {
  id: string
  clips: Readonly<Record<string, Clip>>
  /** Clip the intro plays. */
  intro: string
  /** Intro start, ms after the first painted frame of the base layer. */
  introDelay?: number
  /** Overlay crop inside the full frame; the base layer has none. The base shows this door closed, and the
   *  overlay is only visible while it is not. */
  crop?: {
    /** Pixels of the encoded full frame. */
    x: number
    y: number
    width: number
    height: number
    /** Soft left edge, same units. */
    feather: number
  }
}

export interface PanelConfig {
  id: string
  /** Selector label: "01 · Tablero PowerFlex". `shortName` is used on narrow screens. */
  name: string
  shortName: string
  ariaLabel: string
  /** Doors open: reduced motion, data saver or blocked autoplay. */
  poster: string
  /** Encoded frame size. Every clip is 900 px high, so all panels share the same vertical scale. */
  width: number
  height: number
  /** First layer = full frame; the rest are crops stacked over it, one per independent door. */
  layers: readonly LayerConfig[]
  doors: readonly DoorConfig[]
  hud: PanelHud
}

export const isMoving = (state: DoorState | undefined) => state === 'opening' || state === 'closing'

/** A door takes clicks when it is at rest and the door that hides it, if any, is closed. */
export const isAvailable = (door: DoorConfig, doors: Doors) =>
  !isMoving(doors[door.id]) && (!door.onlyWhenClosed || doors[door.onlyWhenClosed] === 'closed')

/** Shared frame box (4:5). Wider clips keep its height and bleed sideways over #090e1b. */
export const BOX_ASPECT = 4 / 5

const BASE = '/media/hero'
const clip = (name: string, loop = false): Clip => ({ mp4: `${BASE}/${name}.mp4`, webm: `${BASE}/${name}.webm`, loop })

export const PANELS: readonly PanelConfig[] = [
  {
    id: 'powerflex',
    name: 'Tablero PowerFlex',
    shortName: 'PowerFlex',
    ariaLabel:
      'Tablero eléctrico industrial de Atlas Tecnologías con la puerta abierta: variador de frecuencia, borneras y módulos de seguridad.',
    poster: `${BASE}/hero-panel-poster.webp`,
    width: 720,
    height: 900,
    layers: [
      {
        id: 'base',
        intro: 'open',
        clips: { open: clip('hero-panel-intro'), loop: clip('hero-panel-loop', true), close: clip('hero-panel-close') },
      },
    ],
    doors: [
      {
        id: 'main',
        layer: 'base',
        openClip: 'open',
        closeClip: 'close',
        loopClip: 'loop',
        initial: 'opening',
        openLabel: 'Abrir puerta principal',
        closeLabel: 'Cerrar puerta principal',
        open: { points: '28,127 252,148 252,602 33,629', dot: [38, 377], tip: 'start' },
        // Tablero 1 rests ajar (18°): the visible slit of the interior is part of the target.
        closed: { points: '243,147 428,127 472,138 477,617 428,630 243,602', dot: [420, 377], tip: 'center' },
      },
    ],
    hud: {
      device: 'PLC-01',
      status: 'Online',
      tags: [
        { id: 'PT-101', label: 'Presión de línea', unit: 'kg/cm²', base: 12.2, step: 0.12, digits: 1, band: 0.5 },
        { id: 'FT-102', label: 'Caudal', unit: 'm³/h', base: 36.9, step: 0.3, digits: 1, band: 1.2 },
        { id: 'TT-103', label: 'Temperatura', unit: '°C', base: 61.4, step: 0.06, digits: 1, band: 0.3 },
      ],
      aux: 'OPC-UA',
      link: '250 ms',
      openBadge: 'En servicio',
      closedBadge: 'Puerta cerrada · En servicio',
      seed: 20241,
    },
  },
  {
    id: 'hot-oil',
    name: 'Tablero Hot Oil',
    shortName: 'Hot Oil',
    ariaLabel:
      'Tablero de control de horno Hot Oil de Atlas Tecnologías con las puertas abiertas: PLC GuardLogix 5380, pantalla PanelView Plus 7, controlador de llama Honeywell y gabinete auxiliar TS1.',
    poster: `${BASE}/hero-hotoil-poster.webp`,
    width: 1080,
    height: 900,
    layers: [
      {
        id: 'base',
        intro: 'mainOpen',
        clips: {
          mainOpen: clip('hotoil_main_open'),
          mainLoop: clip('hotoil_main_loop', true),
          mainClose: clip('hotoil_main_close'),
          hmiOpen: clip('hotoil_hmi_open'),
          hmiClose: clip('hotoil_hmi_close'),
        },
      },
      {
        id: 'ts1',
        intro: 'ts1Open',
        introDelay: 200,
        clips: { ts1Open: clip('hotoil_ts1_open'), ts1Close: clip('hotoil_ts1_close') },
        // Same numbers as TS1_CROP in blender/export_hotoil_clips.sh. It starts on the corner of TS1: the
        // light on its left wall changes with the main door, so the wall has to stay in the base layer.
        crop: { x: 714, y: 234, width: 276, height: 272, feather: 9 },
      },
    ],
    doors: [
      {
        id: 'main',
        layer: 'base',
        openClip: 'mainOpen',
        closeClip: 'mainClose',
        loopClip: 'mainLoop',
        initial: 'opening',
        needsOpen: 'hmi', // Every main-door clip has the HMI lid raised.
        openLabel: 'Abrir puerta principal',
        closeLabel: 'Cerrar puerta principal',
        open: { points: '95,231 121,236 121,168 377,185 377,745 129,793', dot: [139, 480], tip: 'start' },
        closed: { points: '368,185 639,175 639,776 372,742', dot: [621, 293], tip: 'center' },
      },
      {
        id: 'hmi',
        layer: 'base',
        openClip: 'hmiOpen',
        closeClip: 'hmiClose',
        initial: 'open',
        onlyWhenClosed: 'main',
        openLabel: 'Abrir tapa HMI',
        closeLabel: 'Cerrar tapa HMI',
        open: { points: '345,228 505,223 573,284 573,403 409,398 409,287', dot: [425, 229], tip: 'center' },
        closed: { points: '408,282 573,282 573,404 408,400', dot: [482, 390], tip: 'center' },
      },
      {
        id: 'ts1',
        layer: 'ts1',
        openClip: 'ts1Open',
        closeClip: 'ts1Close',
        initial: 'opening',
        openLabel: 'Abrir tablero TS1',
        closeLabel: 'Cerrar tablero TS1',
        open: { points: '803,251 976,247 976,490 803,479', dot: [967, 367], tip: 'end' },
        closed: { points: '642,246 724,245 813,251 812,480 724,494 642,489', dot: [741, 287], tip: 'center' },
      },
    ],
    hud: {
      device: 'GuardLogix 5380',
      status: 'SIL3',
      // Same values as the PROCESOS screen on the HMI of the render.
      tags: [
        { id: 'TT-101', label: 'Temperatura de salida de aceite', unit: '°C', base: 151.0, step: 0.12, digits: 1, band: 0.6 },
        { id: 'PT-102', label: 'Presión de aceite', unit: 'bar', base: 3.4, step: 0.02, digits: 2, band: 0.08 },
        { id: 'FT-103', label: 'Caudal de aceite', unit: 'm³/h', base: 18.0, step: 0.15, digits: 1, band: 0.6 },
      ],
      aux: 'PanelView Plus 7',
      auxShort: 'PanelView 7',
      link: 'EC7800',
      openBadge: 'En servicio',
      closedBadge: 'Puerta cerrada · HMI activa',
      seed: 7800,
    },
  },
]
