import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { beamDuration } from '../../lib/gridBeam'
import { GRID_STEP, mulberry32, planRoutes, type Rect } from './gridRoutes'

/**
 * Telemetry pulses travelling along the hero's major grid lines (see .hero-blueprint).
 *
 * The pulse itself is the /historial "grid beam" (GridBeamBackground): a faint amber trace, a soft
 * trail with a bright head moving at a constant speed, and end nodes that light up on departure
 * and arrival. It reuses the same `.grid-beam-*` classes and timing (src/lib/gridBeam.ts).
 *
 * Only the routes differ: they are planned from the live layout. Every element marked
 * `data-hero-obstacle` inside the hero section (eyebrow, headline, copy, CTAs, right-hand panel
 * with its HUD) is measured and padded, and the planner only uses grid edges that stay clear of
 * those boxes, including the parallax shift of the background plane. The plan is recomputed on
 * resize, never per frame; motion is pure CSS and pauses while the hero is off-screen.
 * Below lg the columns stack and the text spans the full width, so the pulses are hidden.
 */

/** Clearance around obstacles, in px. */
const PAD = 36
/** Max upward shift of the background plane (HeroSection parallax). */
const PARALLAX = 80
/** Leave the rows under the navbar alone. */
const MIN_Y = GRID_STEP
/** A touch calmer than /historial (BEAM_SPEED = 240 px/s) behind the headline. */
const SPEED = 200
/** Similar trace density to /historial. */
const MAX_ROUTES = 8
const SEED = 20251217
/** Let the hero entry animations settle before measuring. */
const START_DELAY = 1400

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
}

function contentRect(el: Element, origin: DOMRect): Rect | null {
  const range = document.createRange()
  range.selectNodeContents(el)
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const r of range.getClientRects()) {
    if (r.width === 0 || r.height === 0) continue
    left = Math.min(left, r.left)
    top = Math.min(top, r.top)
    right = Math.max(right, r.right)
    bottom = Math.max(bottom, r.bottom)
  }
  if (!Number.isFinite(left)) return null
  return {
    left: left - origin.left - PAD,
    top: top - origin.top - PAD,
    right: right - origin.left + PAD,
    // The plane moves up to PARALLAX px over fixed content, so a line below an obstacle
    // must clear it at full shift too.
    bottom: bottom - origin.top + PAD + PARALLAX,
  }
}

function planTraces(width: number, height: number, obstacles: Rect[]): Trace[] {
  const routes = planRoutes({ width, height, obstacles, seed: SEED, minY: MIN_Y, maxRoutes: MAX_ROUTES })
  const rand = mulberry32(SEED ^ 0x9e3779b9)
  return routes.map((route) => {
    // Half-pixel offset so the 1px trace lands exactly on the 1px CSS grid line.
    const pts = route.points.map(([x, y]) => [x + 0.5, y + 0.5] as [number, number])
    const duration = beamDuration(route.length, SPEED)
    return {
      d: pts.map(([x, y], k) => `${k ? 'L' : 'M'}${x} ${y}`).join(''),
      start: pts[0],
      end: pts[pts.length - 1],
      // Random phase so pulses don't fire in lockstep (negative delay = already under way).
      timing: { animationDuration: `${duration.toFixed(2)}s`, animationDelay: `-${(rand() * duration).toFixed(2)}s` },
    }
  })
}

export default function GridPulses() {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<Layout | null>(null)

  // Measure obstacles and plan routes: once the hero entry settles, then on resize / font swap.
  useEffect(() => {
    const wrap = wrapRef.current
    const section = wrap?.closest('section')
    if (!wrap || !section) return

    let signature = ''
    let disposed = false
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
      const obstacles = Array.from(section.querySelectorAll('[data-hero-obstacle]'))
        .map((el) => contentRect(el, origin))
        .filter((r): r is Rect => r !== null)
      const next = JSON.stringify([width, height, obstacles.map((o) => Object.values(o).map((v) => Math.round(v / 8)))])
      if (next === signature) return
      signature = next
      setLayout({ width, height, traces: planTraces(width, height, obstacles) })
    }

    let resizeTimer: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(measure, 200)
    }
    const startTimer = setTimeout(() => {
      measure()
      document.fonts?.ready.then(measure)
    }, START_DELAY)
    const ro = new ResizeObserver(schedule)
    ro.observe(section)
    // Off-screen: pause the CSS animations (see .grid-pulses.is-paused in globals.css).
    const io = new IntersectionObserver(([entry]) => wrap.classList.toggle('is-paused', !entry.isIntersecting))
    io.observe(wrap)

    return () => {
      disposed = true
      clearTimeout(startTimer)
      clearTimeout(resizeTimer)
      ro.disconnect()
      io.disconnect()
    }
  }, [])

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="grid-pulses absolute inset-0 overflow-hidden pointer-events-none hero-pulse-mask hidden lg:block"
    >
      {layout && (
        <svg
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="absolute inset-0"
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
