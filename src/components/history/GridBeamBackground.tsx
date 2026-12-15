import type { CSSProperties } from 'react'

/**
 * Grid with amber "signal" pulses travelling along circuit-like traces.
 * Adapted from 21st.dev "Background Grid Beam" (@minhxthanh):
 * https://21st.dev/@minhxthanh/components/background-grid-beam
 *
 * Animation is pure CSS (see `.grid-beam-*` in globals.css): no per-frame JS and no
 * SVG blur filter, so it stays smooth. Each pulse moves at the same speed in px/s,
 * and the end nodes light up in sync with departure and arrival.
 *
 * The SVG is anchored to the right edge with a 1440px-wide coordinate space
 * whose multiples of CELL line up with the CSS grid, so traces sit on grid lines.
 */
const CELL = 48
/** Pulse speed in px per second. */
const SPEED = 240
/**
 * One cycle in path-length units: the head travels 1 (the whole trace) plus an
 * off-path rest; must match the `--beam-*` offsets below and the node keyframes.
 */
const CYCLE = 1.7

interface Trace {
  d: string
  start: [number, number]
  end: [number, number]
  /** Trace length in px (sum of its segments). */
  length: number
  /** Phase offset in seconds so pulses don't fire in lockstep. */
  phase: number
}

const traces: Trace[] = [
  { d: 'M1440 96H1056V240H816', start: [1440, 96], end: [816, 240], length: 768, phase: 0 },
  { d: 'M1104 768V528H1296V336H1440', start: [1104, 768], end: [1440, 336], length: 768, phase: 2.1 },
  { d: 'M672 0V144H912V384H1200', start: [672, 0], end: [1200, 384], length: 912, phase: 4.3 },
  { d: 'M1440 624H1152V480H960', start: [1440, 624], end: [960, 480], length: 624, phase: 1.2 },
  { d: 'M528 768V624H768V528', start: [528, 768], end: [768, 528], length: 480, phase: 3.2 },
]

export default function GridBeamBackground() {
  return (
    <div
      className="absolute inset-0 overflow-hidden pointer-events-none [mask-image:radial-gradient(ellipse_80%_70%_at_75%_40%,black_35%,transparent_80%)]"
      aria-hidden="true"
    >
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,170,1,0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,170,1,0.07) 1px, transparent 1px)',
          backgroundSize: `${CELL}px ${CELL}px`,
          backgroundPosition: 'right -1px top 0',
        }}
      />
      <svg className="absolute top-0 right-0 h-[768px] w-[1440px]" viewBox="0 0 1440 768" fill="none">
        {traces.map((t) => {
          const timing = {
            animationDuration: `${((t.length * CYCLE) / SPEED).toFixed(2)}s`,
            animationDelay: `-${t.phase}s`,
          } as CSSProperties
          return (
            <g key={t.d}>
              <path d={t.d} stroke="rgba(255,170,1,0.16)" strokeWidth={1} />
              {/* Soft trail, then a bright head; their dash ends stay aligned. */}
              <path d={t.d} pathLength={1} className="grid-beam-trail" style={timing} />
              <path d={t.d} pathLength={1} className="grid-beam-head" style={timing} />
              <rect x={t.start[0] - 3} y={t.start[1] - 3} width={6} height={6} className="grid-beam-node grid-beam-node-start" style={timing} />
              <rect x={t.end[0] - 3} y={t.end[1] - 3} width={6} height={6} className="grid-beam-node grid-beam-node-end" style={timing} />
            </g>
          )
        })}
      </svg>
    </div>
  )
}
