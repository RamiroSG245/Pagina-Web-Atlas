import type { CSSProperties } from 'react'

/**
 * Telemetry pulses travelling along the hero's major grid lines (see .hero-blueprint).
 *
 * The grid is centred horizontally and anchored to the top, so its 120px major lines sit at
 * x = centre − 60 + k·120 and y = k·120. This SVG is centred the same way (its x = 1200 is the
 * viewport centre), so lines fall on x ≡ 60 (mod 120) and y ≡ 0 (mod 120) in its own units.
 *
 * Routes avoid the headline/CTA column: they run along the top and bottom bands, below the
 * columns and around the HMI panel. No major line fits between text and panel. A feathered SVG mask
 * over the text block (TEXT_ZONE, measured for the lg+ layout whose container is capped at
 * 1280px) is the safety net, so no bright segment ever passes behind the letters. Below lg the
 * columns stack and the text spans the full width, so the pulses are hidden there.
 *
 * Motion is pure CSS (.grid-pulse / .grid-node in globals.css): no rAF, no React re-renders.
 */

type Dir = 'x+' | 'x-' | 'y+' | 'y-'

interface Pulse {
  dir: Dir
  /** Start point (tail of the pulse), on a major grid line. */
  x: number
  y: number
  /** Travel distance along the axis, always positive. */
  d: number
  dur: number
  delay: number
}

const SVG_W = 2400
const SVG_H = 1320
const LEN = 110
const THICK = 1

/** Left column (eyebrow → CTAs) in SVG units, padded for the parallax shift (up to 80px). */
const TEXT_ZONE = { x: 560, y: 190, width: 740, height: 680 }

const PULSES: readonly Pulse[] = [
  // Below the columns, rising toward the headline (fades out under the text mask)
  { dir: 'y-', x: 1260, y: 1320, d: 360, dur: 12, delay: 6.5 },
  // Top band, above the eyebrow
  { dir: 'x+', x: 600, y: 120, d: 720, dur: 15, delay: 3 },
  { dir: 'x-', x: 2040, y: 120, d: 600, dur: 14, delay: 9 },
  // Around the HMI panel
  { dir: 'y+', x: 1860, y: 120, d: 720, dur: 14, delay: 1.5 },
  { dir: 'x-', x: 1980, y: 840, d: 600, dur: 13, delay: 4.5 },
  // Bottom band, below the CTAs
  { dir: 'x+', x: 540, y: 960, d: 720, dur: 16, delay: 7.5 },
  { dir: 'x+', x: 1140, y: 1080, d: 600, dur: 15, delay: 11 },
  // Outer left edge (visible on wide screens only)
  { dir: 'y+', x: 420, y: 240, d: 600, dur: 16, delay: 5 },
]

const NODES: readonly { x: number; y: number; dur: number; delay: number }[] = [
  { x: 1260, y: 120, dur: 5.5, delay: 0.8 },
  { x: 1860, y: 360, dur: 6.5, delay: 2.6 },
  { x: 1260, y: 960, dur: 6, delay: 4.1 },
  { x: 1980, y: 840, dur: 7, delay: 1.7 },
]

const GRADIENTS: Record<Dir, { x1: number; y1: number; x2: number; y2: number }> = {
  'x+': { x1: 0, y1: 0, x2: 1, y2: 0 },
  'x-': { x1: 1, y1: 0, x2: 0, y2: 0 },
  'y+': { x1: 0, y1: 0, x2: 0, y2: 1 },
  'y-': { x1: 0, y1: 1, x2: 0, y2: 0 },
}

function pulseRect(p: Pulse) {
  const horizontal = p.dir[0] === 'x'
  const sign = p.dir[1] === '+' ? 1 : -1
  return {
    x: horizontal ? (sign > 0 ? p.x : p.x - LEN) : p.x - THICK / 2,
    y: horizontal ? p.y - THICK / 2 : sign > 0 ? p.y : p.y - LEN,
    width: horizontal ? LEN : THICK,
    height: horizontal ? THICK : LEN,
    travel: sign * (p.d - LEN),
  }
}

export default function GridPulses() {
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none hero-grid-mask hidden lg:block">
      <svg
        width={SVG_W}
        height={SVG_H}
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="absolute top-0 left-1/2 -translate-x-1/2 max-w-none"
      >
        <defs>
          {(Object.keys(GRADIENTS) as Dir[]).map((dir) => (
            <linearGradient key={dir} id={`grid-pulse-${dir}`} {...GRADIENTS[dir]}>
              <stop offset="0%" stopColor="#ffaa01" stopOpacity={0} />
              <stop offset="70%" stopColor="#ffaa01" stopOpacity={0.4} />
              <stop offset="100%" stopColor="#dbe7ff" stopOpacity={0.75} />
            </linearGradient>
          ))}
          <filter id="grid-pulse-feather" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation={18} />
          </filter>
          <mask id="grid-pulse-safe" maskUnits="userSpaceOnUse" x={0} y={0} width={SVG_W} height={SVG_H}>
            <rect width={SVG_W} height={SVG_H} fill="#fff" />
            <rect {...TEXT_ZONE} fill="#000" filter="url(#grid-pulse-feather)" />
          </mask>
        </defs>

        <g mask="url(#grid-pulse-safe)">
          {NODES.map((n, i) => (
            <rect
              key={`n${i}`}
              className="grid-node"
              x={n.x - 1.5}
              y={n.y - 1.5}
              width={3}
              height={3}
              fill="#ffaa01"
              style={{ animationDuration: `${n.dur}s`, animationDelay: `${n.delay}s` }}
            />
          ))}

          {PULSES.map((p, i) => {
            const r = pulseRect(p)
            return (
              <rect
                key={`p${i}`}
                className={`grid-pulse grid-pulse-${p.dir[0]}`}
                x={r.x}
                y={r.y}
                width={r.width}
                height={r.height}
                fill={`url(#grid-pulse-${p.dir})`}
                style={
                  {
                    '--d': `${r.travel}px`,
                    animationDuration: `${p.dur}s`,
                    animationDelay: `${p.delay}s`,
                  } as CSSProperties
                }
              />
            )
          })}
        </g>
      </svg>
    </div>
  )
}
