import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion'
import { EASE_TECH } from '../../lib/animations'
import { usePageVisible } from './environment'
import type { PanelHud, Tag } from './panels'

/* ── Telemetry (simulated) ─────────────────────────────────────────────── */

const TICK_MS = 1000
/** Samples kept per tag (one per tick): ~28 s of history. */
const HISTORY = 28

function nextValue(value: number, tag: Tag, rand: () => number) {
  return value + (tag.base - value) * 0.15 + (rand() * 2 - 1) * tag.step
}

/** Small deterministic PRNG: the first frame (and the reduced-motion curve) is stable. */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Representative history so the sparkline is meaningful from the first paint. */
function seedHistory(tags: readonly Tag[], seed: number): number[][] {
  const rand = mulberry32(seed)
  return tags.map((tag) => {
    const series = [tag.base]
    for (let i = 1; i < HISTORY; i++) series.push(nextValue(series[i - 1], tag, rand))
    return series
  })
}

/** Mean-reverting walk for all tags at once, each with its own rolling history; frozen when not live. */
function useTelemetry(hud: PanelHud, live: boolean) {
  const [history, setHistory] = useState(() => seedHistory(hud.tags, hud.seed))
  useEffect(() => {
    if (!live) return
    const id = window.setInterval(() => {
      setHistory((prev) =>
        prev.map((series, i) => [...series.slice(1 - HISTORY), nextValue(series[series.length - 1], hud.tags[i], Math.random)]),
      )
    }, TICK_MS)
    return () => window.clearInterval(id)
  }, [live, hud])
  return history
}

/* ── Sparkline ─────────────────────────────────────────────────────────── */

const SPARK_W = 100 // viewBox units; the SVG stretches to the cell width.
const SPARK_H = 20
const SPARK_PAD_Y = 2.5
const SPARK_X_END = 100

/** Smooth path through the points (Catmull-Rom converted to cubic Béziers). */
function smoothPath(points: readonly [number, number][]) {
  let d = `M${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[Math.max(0, i - 1)]
    const [x1, y1] = points[i]
    const [x2, y2] = points[i + 1]
    const [x3, y3] = points[Math.min(points.length - 1, i + 2)]
    const c1x = x1 + (x2 - x0) / 6
    const c1y = y1 + (y2 - y0) / 6
    const c2x = x2 - (x3 - x1) / 6
    const c2y = y2 - (y3 - y1) / 6
    d += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}`
  }
  return d
}

function Sparkline({ series, tag }: { series: readonly number[]; tag: Tag }) {
  const gradientId = useId()
  // Auto-scale to the data, but never tighter than the tag's normal band (no noise zoom).
  const lo = Math.min(...series, tag.base - tag.band)
  const hi = Math.max(...series, tag.base + tag.band)
  const span = hi - lo || 1
  const points = series.map((v, i): [number, number] => [
    (i / (series.length - 1)) * SPARK_X_END,
    SPARK_PAD_Y + (1 - (v - lo) / span) * (SPARK_H - 2 * SPARK_PAD_Y),
  ])
  const line = smoothPath(points)
  const [lastX] = points[points.length - 1]

  return (
    <div className="absolute inset-x-0 bottom-0 h-[7px] opacity-50" aria-hidden="true">
      <svg viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffaa01" stopOpacity={0.16} />
            <stop offset="100%" stopColor="#ffaa01" stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={`${line} L${lastX.toFixed(2)} ${SPARK_H} L0 ${SPARK_H} Z`} fill={`url(#${gradientId})`} />
        <path
          d={line}
          fill="none"
          stroke="#ffaa01"
          strokeWidth={1}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}

/* ── Bar ───────────────────────────────────────────────────────────────── */

interface TelemetryBarProps {
  hud: PanelHud
  /** Main door shut: the badge changes and the live values dim a little. */
  doorClosed: boolean
}

/**
 * Compact SCADA strip under the enclosure: device + badge on top, tag readouts below. Fixed height,
 * so switching panels or door state never moves the layout.
 */
export default function TelemetryBar({ hud, doorClosed }: TelemetryBarProps) {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion() ?? false
  const inView = useInView(ref, { amount: 0.2 })
  const pageVisible = usePageVisible()
  const live = !reduce && inView && pageVisible
  const history = useTelemetry(hud, live)
  const badge = doorClosed ? hud.closedBadge : hud.openBadge

  return (
    <div
      ref={ref}
      role="group"
      aria-label={`Telemetría simulada de ${hud.device}`}
      className="h-16 select-none overflow-hidden rounded-sm border border-outline-variant bg-surface-container-lowest/85 font-mono text-on-surface-variant"
    >
      <div className="flex h-6 items-center justify-between gap-2 border-b border-outline-variant px-2.5 text-[9px] uppercase sm:px-3 sm:text-[10px] sm:tracking-wider">
        <span className="flex items-center gap-1.5 whitespace-nowrap text-on-surface">
          <motion.span
            aria-hidden="true"
            className="block h-1.5 w-1.5 rounded-full bg-green-400"
            animate={live ? { opacity: [1, 0.3, 1] } : { opacity: 1 }}
            transition={live ? { duration: 1.2, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
          />
          {hud.device} · <span className="text-green-400">{hud.status}</span>
        </span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={badge}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_TECH }}
            className={doorClosed ? 'truncate text-[#ffaa01]' : 'truncate text-outline'}
          >
            {badge}
          </motion.span>
        </AnimatePresence>
      </div>

      <dl
        className={`grid h-[38px] grid-cols-4 divide-x divide-outline-variant transition-opacity duration-500 ${doorClosed ? 'opacity-70' : ''}`}
      >
        {hud.tags.map((tag, i) => {
          const series = history[i]
          return (
            <div key={tag.id} className="relative overflow-hidden px-2 pt-1 sm:px-3" title={tag.label}>
              <Sparkline series={series} tag={tag} />
              <dt className="relative text-[9px] uppercase leading-3 tracking-wider text-outline">
                <span aria-hidden="true">{tag.id}</span>
                <span className="sr-only">{`${tag.id}, ${tag.label}`}</span>
              </dt>
              <dd className="relative whitespace-nowrap text-[13px] leading-[18px] tabular-nums text-on-surface">
                {series[series.length - 1].toFixed(tag.digits)}
                <span className="ml-1 text-[9px] text-outline">{tag.unit}</span>
              </dd>
            </div>
          )
        })}
        {/* Mixed case on purpose: product names and SI units keep their own casing. */}
        <div className="overflow-hidden px-2 pt-1 sm:px-3">
          <dt className="truncate text-[9px] leading-3 text-outline">
            <span className="sm:hidden">{hud.auxShort ?? hud.aux}</span>
            <span className="hidden sm:inline">{hud.aux}</span>
          </dt>
          <dd className="truncate text-[11px] leading-[18px] text-primary">● {hud.link}</dd>
        </div>
      </dl>
    </div>
  )
}
