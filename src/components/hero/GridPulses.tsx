import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useMotionValueEvent, type MotionValue } from 'framer-motion'
import { beamDuration } from '../../lib/gridBeam'
import { CABINET_CORE, CABINET_OUTLINE } from './cabinetSilhouette'
import { GRID_STEP, planRoutes, type Rect } from './gridRoutes'

/**
 * Telemetry pulses travelling along the hero's major grid lines (see .hero-blueprint).
 *
 * The pulse itself is the /historial "grid beam" (GridBeamBackground): a faint amber trace, a soft
 * trail with a bright head moving at a constant speed, and end nodes that light up on departure
 * and arrival. It reuses the same `.grid-beam-*` classes and timing (src/lib/gridBeam.ts).
 *
 * Routes are random walks on the grid, planned from the live layout:
 * - Text never has a pulse behind it: every `[data-hero-obstacle]` (eyebrow, headline, copy, CTAs)
 *   and the panel's HUD card are padded obstacles the planner routes around.
 * - The panel (`[data-hero-panel]`) is not an obstacle. Pulses run around and beside it and fade
 *   only where they touch the enclosure itself: the mask cuts the traced cabinet outline (see
 *   cabinetSilhouette.ts) with a short feather, not the video box or its backdrop. Without the
 *   video (HMI panel), the hole is the panel box.
 *
 * The plane moves with the hero parallax while the content does not, so the hole is shifted by
 * the opposite amount (a CSS variable written on scroll, no React render). The plan is recomputed
 * on resize, never per frame; motion is pure CSS and pauses while the hero is off-screen.
 * Below lg the columns stack and the text spans the full width, so the pulses are hidden.
 */

/** Clearance around text, in px. */
const PAD = 28
/** Max upward shift of the background plane (HeroSection parallax). */
const PARALLAX = 80
/** Leave the rows under the navbar alone. */
const MIN_Y = GRID_STEP
/** Calmer than /historial (BEAM_SPEED = 240 px/s): the hero is the first thing on screen. */
const SPEED = 140
const ROUTES = { maxRoutes: 14, turns: [0, 2], edges: [2, 7], maxLeg: 3 } as const
/** Feather of the cabinet hole, in px: pulses dissolve within a few px of the outline. */
const HOLE_FEATHER = 4
/** Fade toward the hero edges, wide enough to keep the column right of the panel. */
const EDGE_FADE = 'radial-gradient(ellipse 92% 82% at 50% 45%, #000 55%, rgba(0, 0, 0, 0.55) 80%, transparent 100%)'
const SEED = 20251217
/** Let the hero entry animations settle before measuring. */
const START_DELAY = 1400
/**
 * With the 3D panel, the HUD card mounts once the door opens (~2.5 s). Routes are planned once,
 * after it settles (its entry animation lasts 0.6 s), so they never jump; if it never shows up,
 * plan without it after HUD_TIMEOUT.
 */
const HUD_SETTLE = 700
const HUD_TIMEOUT = 5000
/** The 3D panel's video (or its static poster): it fills the 4:5 frame the outline is traced on. */
const PANEL_MEDIA = 'video, img[src*="hero-panel"]'
/** Golden-ratio phases: pulses stay spread over the cycle, so several are always on screen. */
const PHI = 0.6180339887

interface Trace {
  d: string
  start: [number, number]
  end: [number, number]
  timing: CSSProperties
}

interface Layout {
  width: number
  height: number
  traces: Trace[]
  mask?: CSSProperties
}

const offset = (r: DOMRect, origin: DOMRect): Rect => ({
  left: r.left - origin.left,
  top: r.top - origin.top,
  right: r.right - origin.left,
  bottom: r.bottom - origin.top,
})

/** Tight box around the rendered text of `el` (not its block box), in section pixels. */
function textRect(el: Element, origin: DOMRect): Rect | null {
  const range = document.createRange()
  range.selectNodeContents(el)
  let box: Rect | null = null
  for (const r of range.getClientRects()) {
    if (r.width === 0 || r.height === 0) continue
    const o = offset(r, origin)
    box = box
      ? { left: Math.min(box.left, o.left), top: Math.min(box.top, o.top), right: Math.max(box.right, o.right), bottom: Math.max(box.bottom, o.bottom) }
      : o
  }
  return box
}

/** Padded obstacle; the plane moves up to PARALLAX px over the fixed content, so the box
 *  reaches that much further down in plane pixels. */
const pad = (r: Rect): Rect => ({ left: r.left - PAD, top: r.top - PAD, right: r.right + PAD, bottom: r.bottom + PAD + PARALLAX })

/**
 * Mask: edge fade ∩ (everything but the hole). The hole is an SVG drawn PARALLAX px lower in an
 * image PARALLAX px taller than the plane, positioned at `--hero-shift − PARALLAX`, so it stays on
 * the content while the plane moves.
 */
function holeMask(width: number, height: number, hole: string): CSSProperties {
  const h = height + PARALLAX
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${h}'>` +
    `<defs><filter id='f' x='-20%' y='-20%' width='140%' height='140%'><feGaussianBlur stdDeviation='${HOLE_FEATHER}'/></filter>` +
    // CSS masks read alpha, so the hole must be transparent, not black: cut it with an SVG
    // (luminance) mask.
    `<mask id='m'><rect width='100%' height='100%' fill='white'/>` +
    `<g transform='translate(0 ${PARALLAX})' fill='black' stroke='black' stroke-width='${HOLE_FEATHER * 2}' stroke-linejoin='round' filter='url(#f)'>${hole}</g></mask></defs>` +
    `<rect width='100%' height='100%' fill='white' mask='url(#m)'/></svg>`
  const image = `${EDGE_FADE}, url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  const size = `100% 100%, ${width}px ${h}px`
  const position = `0 0, 0 calc(var(--hero-shift, 0px) - ${PARALLAX}px)`
  return {
    maskImage: image,
    WebkitMaskImage: image,
    maskComposite: 'intersect',
    WebkitMaskComposite: 'source-in',
    maskSize: size,
    WebkitMaskSize: size,
    maskPosition: position,
    WebkitMaskPosition: position,
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
  }
}

/** Hole shape and routing core for the panel: the cabinet outline over the video, else the box. */
function panelHole(panel: Element, origin: DOMRect): { hole: string; core: Rect } | null {
  const media = panel.querySelector(PANEL_MEDIA)
  if (media) {
    const m = offset(media.getBoundingClientRect(), origin)
    const w = m.right - m.left
    const h = m.bottom - m.top
    if (!w || !h) return null
    const at = (x: number, y: number): [number, number] => [m.left + x * w, m.top + y * h]
    const points = CABINET_OUTLINE.map(([x, y]) => at(x, y).map((v) => v.toFixed(1)).join(',')).join(' ')
    const [cl, ct] = at(CABINET_CORE.left, CABINET_CORE.top)
    const [cr, cb] = at(CABINET_CORE.right, CABINET_CORE.bottom)
    return { hole: `<polygon points='${points}'/>`, core: { left: cl, top: ct, right: cr, bottom: cb } }
  }
  const p = offset(panel.getBoundingClientRect(), origin)
  if (p.right <= p.left) return null
  return {
    hole: `<rect x='${p.left}' y='${p.top}' width='${p.right - p.left}' height='${p.bottom - p.top}' rx='8'/>`,
    core: { left: p.left + 24, top: p.top + 24, right: p.right - 24, bottom: p.bottom - 24 },
  }
}

function planTraces(width: number, height: number, obstacles: Rect[]): Trace[] {
  const routes = planRoutes({ width, height, obstacles, seed: SEED, minY: MIN_Y, ...ROUTES })
  return routes.map((route, k) => {
    // Half-pixel offset so the 1px trace lands exactly on the 1px CSS grid line.
    const pts = route.points.map(([x, y]) => [x + 0.5, y + 0.5] as [number, number])
    const duration = beamDuration(route.length, SPEED)
    const phase = (k * PHI) % 1
    return {
      d: pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(''),
      start: pts[0],
      end: pts[pts.length - 1],
      // Negative delay = already under way, so the hero opens with pulses in flight.
      timing: { animationDuration: `${duration.toFixed(2)}s`, animationDelay: `-${(phase * duration).toFixed(2)}s` },
    }
  })
}

interface Props {
  /** Parallax offset of the background plane (negative = up). */
  y: MotionValue<number>
}

export default function GridPulses({ y }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<Layout | null>(null)

  // Keep the cabinet hole on the content while the plane moves.
  useMotionValueEvent(y, 'change', (v) => wrapRef.current?.style.setProperty('--hero-shift', `${-v}px`))

  // Measure obstacles and plan routes: once the hero entry (and the HUD) settles, then again only
  // if the layout actually changes (resize, font swap).
  useEffect(() => {
    const wrap = wrapRef.current
    const section = wrap?.closest('section')
    if (!wrap || !section) return
    wrap.style.setProperty('--hero-shift', `${-y.get()}px`)

    let signature = ''
    let disposed = false
    let hudTimedOut = false
    const measure = () => {
      if (disposed) return
      const width = wrap.offsetWidth
      const height = wrap.offsetHeight
      if (!width || !height) {
        if (signature) {
          signature = ''
          setLayout(null)
        }
        return
      }
      const origin = section.getBoundingClientRect()
      const panel = section.querySelector('[data-hero-panel]')
      const hud = panel?.querySelector('[role="group"]')
      // Wait for the HUD rather than planning twice (the second plan would move every pulse).
      if (panel?.querySelector(PANEL_MEDIA) && !hud && !hudTimedOut) return
      const obstacles = [
        ...Array.from(section.querySelectorAll('[data-hero-obstacle]')).map((el) => textRect(el, origin)),
        hud ? offset(hud.getBoundingClientRect(), origin) : null,
      ]
        .filter((r): r is Rect => r !== null)
        .map(pad)
      const cut = panel ? panelHole(panel, origin) : null
      const next = JSON.stringify([width, height, obstacles, cut?.core].map((v) => JSON.stringify(v, (_, n) => (typeof n === 'number' ? Math.round(n / 4) : n))))
      if (next === signature) return
      signature = next
      setLayout({
        width,
        height,
        traces: planTraces(width, height, cut ? [...obstacles, cut.core] : obstacles),
        mask: cut ? holeMask(width, height, cut.hole) : undefined,
      })
    }

    let resizeTimer: ReturnType<typeof setTimeout> | undefined
    const schedule = (delay = 200) => {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(measure, delay)
    }
    const startTimer = setTimeout(() => {
      measure()
      document.fonts?.ready.then(measure)
    }, START_DELAY)
    const hudTimer = setTimeout(() => {
      hudTimedOut = true
      measure()
    }, HUD_TIMEOUT)
    const ro = new ResizeObserver(() => schedule())
    ro.observe(section)
    // The HUD mounts once the door is open: plan once its entry animation is over.
    const mo = new MutationObserver(() => schedule(HUD_SETTLE))
    const panel = section.querySelector('[data-hero-panel]')
    if (panel) mo.observe(panel, { childList: true, subtree: true })
    // Off-screen: pause the CSS animations (see .grid-pulses.is-paused in globals.css).
    const io = new IntersectionObserver(([entry]) => wrap.classList.toggle('is-paused', !entry.isIntersecting))
    io.observe(wrap)

    return () => {
      disposed = true
      clearTimeout(startTimer)
      clearTimeout(hudTimer)
      clearTimeout(resizeTimer)
      ro.disconnect()
      mo.disconnect()
      io.disconnect()
    }
  }, [y])

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="grid-pulses absolute inset-0 overflow-hidden pointer-events-none hero-pulse-mask hidden lg:block"
      style={layout?.mask}
    >
      {layout && (
        <svg
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="absolute inset-0 grid-pulses-in"
          fill="none"
        >
          {layout.traces.map((t) => (
            <g key={t.d}>
              <path d={t.d} stroke="rgba(255,170,1,0.16)" strokeWidth={1} />
              {/* Soft trail, then a bright head; their dash ends stay aligned. */}
              <path d={t.d} pathLength={1} className="grid-beam-trail" style={t.timing} />
              <path d={t.d} pathLength={1} className="grid-beam-head" style={t.timing} />
              <rect x={t.start[0] - 3} y={t.start[1] - 3} width={6} height={6} className="grid-beam-node grid-beam-node-start" style={t.timing} />
              <rect x={t.end[0] - 3} y={t.end[1] - 3} width={6} height={6} className="grid-beam-node grid-beam-node-end" style={t.timing} />
            </g>
          ))}
        </svg>
      )}
    </div>
  )
}
