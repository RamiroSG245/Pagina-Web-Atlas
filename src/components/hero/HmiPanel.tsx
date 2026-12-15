import { useEffect, useRef, useState } from 'react'
import { animate, motion, useInView, useMotionValue, useReducedMotion } from 'framer-motion'
import { EASE_TECH } from '../../lib/animations'

/* ── Simulated process tags ────────────────────────────────────────────── */

interface TagDef {
  id: string
  label: string
  unit: string
  base: number
  step: number
  min: number
  max: number
}

const TAGS: readonly TagDef[] = [
  { id: 'PT-101', label: 'Presión de línea', unit: 'kg/cm²', base: 12.4, step: 0.22, min: 11.4, max: 13.4 },
  { id: 'FT-102', label: 'Caudal', unit: 'm³/h', base: 38.2, step: 0.45, min: 35.5, max: 40.8 },
  { id: 'TT-103', label: 'Temperatura', unit: '°C', base: 61.5, step: 0.08, min: 60.6, max: 62.4 },
]

/** Trended tag (PT-101) and its chart scale. */
const TREND_TAG = 0
const Y_MIN = 10.5
const Y_MAX = 14.5
const LIMIT_H = 14.0
const LIMIT_L = 11.0
const GRID = [11, 12, 13, 14]

const SAMPLES = 40
const TICK_MS = 1000

/* Chart geometry, in viewBox units. */
const VB_W = 320
const VB_H = 120
const PLOT = { x: 26, y: 6, w: 288, h: 104 }
const DX = PLOT.w / (SAMPLES - 1)

/* ── Random walk ───────────────────────────────────────────────────────── */

/** Small deterministic PRNG so the first frame (and the reduced-motion snapshot) is stable. */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Mean-reverting bounded walk: drifts like a real transmitter around its operating point. */
function nextValue(value: number, tag: TagDef, rand: () => number) {
  const drift = (tag.base - value) * 0.08 + (rand() * 2 - 1) * tag.step
  return Math.min(tag.max, Math.max(tag.min, value + drift))
}

interface Snapshot {
  values: number[]
  trend: number[] // SAMPLES + 1 points: index 0 sits just left of the plot, clipped
  tick: number
  time: string
}

function clockTime() {
  return new Date().toLocaleTimeString('es-AR', { hour12: false })
}

function initialSnapshot(): Snapshot {
  const rand = mulberry32(101)
  const values = TAGS.map((t) => t.base)
  const trend: number[] = []
  for (let i = 0; i <= SAMPLES; i++) {
    for (let k = 0; k < TAGS.length; k++) values[k] = nextValue(values[k], TAGS[k], rand)
    trend.push(values[TREND_TAG])
  }
  return { values, trend, tick: 0, time: clockTime() }
}

function advance(s: Snapshot): Snapshot {
  const values = s.values.map((v, k) => nextValue(v, TAGS[k], Math.random))
  return {
    values,
    trend: [...s.trend.slice(1), values[TREND_TAG]],
    tick: s.tick + 1,
    time: clockTime(),
  }
}

/* ── Chart helpers ─────────────────────────────────────────────────────── */

const yOf = (v: number) => PLOT.y + ((Y_MAX - v) / (Y_MAX - Y_MIN)) * PLOT.h
const xOf = (i: number) => PLOT.x + (i - 1) * DX

function linePath(trend: number[]) {
  return trend.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(2)} ${yOf(v).toFixed(2)}`).join(' ')
}

function areaPath(trend: number[]) {
  const bottom = PLOT.y + PLOT.h
  return `${linePath(trend)} L${xOf(trend.length - 1).toFixed(2)} ${bottom} L${xOf(0).toFixed(2)} ${bottom} Z`
}

const fmt = (v: number) => v.toFixed(1)

/* ── Hooks ─────────────────────────────────────────────────────────────── */

function usePageVisible() {
  const [visible, setVisible] = useState(() => (typeof document === 'undefined' ? true : !document.hidden))
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  return visible
}

/* ── Component ─────────────────────────────────────────────────────────── */

/**
 * Operator-style HMI screen for the hero: three live tags, a scrolling trend and PLC state.
 * Values are simulated (bounded random walk). Updates pause when reduced motion is requested,
 * when the tab is hidden, or when the panel is off screen.
 */
export default function HmiPanel() {
  const rootRef = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion() ?? false
  const inView = useInView(rootRef, { amount: 0.25 })
  const pageVisible = usePageVisible()

  const [data, setData] = useState(initialSnapshot)
  const [drawComplete, setDrawComplete] = useState(false)
  const drawn = reduce || drawComplete
  const live = !reduce && drawComplete && inView && pageVisible

  // Sample clock: one scan per second while live.
  useEffect(() => {
    if (!live) return
    const id = window.setInterval(() => setData(advance), TICK_MS)
    return () => window.clearInterval(id)
  }, [live])

  // Scroll the trend by one sample per scan so new points slide in from the right.
  const shift = useMotionValue(0)
  useEffect(() => {
    if (data.tick === 0) return
    shift.set(shift.get() + DX)
    const controls = animate(shift, 0, { duration: TICK_MS / 1000, ease: 'linear' })
    return () => controls.stop()
  }, [data.tick, shift])

  const last = data.trend[data.trend.length - 1]

  return (
    <div
      ref={rootRef}
      role="img"
      aria-label="Pantalla de operación simulada: presión de línea, caudal y temperatura de un pozo, con tendencia de presión y estado del PLC."
      className="rounded-lg border border-outline-variant bg-surface-container-lowest overflow-hidden shadow-[0_24px_48px_-12px_rgba(0,0,0,0.6)] font-mono text-on-surface-variant select-none"
    >
      {/* Title bar */}
      <div className="flex items-center justify-between gap-4 px-4 py-2.5 bg-surface-container border-b border-outline-variant text-[11px] uppercase tracking-wider">
        <div className="flex items-center gap-2 text-on-surface">
          <motion.span
            aria-hidden="true"
            className="block w-2 h-2 rounded-full bg-green-400"
            animate={live ? { opacity: [1, 0.25, 1] } : { opacity: 1 }}
            transition={live ? { duration: 1.2, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
          />
          <span>PLC-01 · RUN</span>
        </div>
        <span className="hidden xl:inline">Pozo / Batería · Vista general</span>
        <span className="tabular-nums text-on-surface">{data.time}</span>
      </div>

      {/* Live tags */}
      <div className="grid grid-cols-3 divide-x divide-outline-variant border-b border-outline-variant">
        {TAGS.map((tag, k) => (
          <div
            key={tag.id}
            className={`px-4 pt-3 pb-3.5 ${k === TREND_TAG ? 'border-t-2 border-primary' : 'border-t-2 border-transparent'}`}
          >
            <div className="text-[11px] text-outline">{tag.id}</div>
            <div className="font-body text-xs text-on-surface-variant mt-0.5 truncate">{tag.label}</div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl leading-none tabular-nums text-on-surface">{fmt(data.values[k])}</span>
              <span className="text-[11px] text-on-surface-variant">{tag.unit}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Trend */}
      <div className="px-4 pt-3 pb-2">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-wider mb-1.5">
          <span>
            Tendencia <span className="text-primary">PT-101</span>
          </span>
          <span>Últimos {SAMPLES} s</span>
        </div>
        <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="w-full h-auto block" aria-hidden="true">
          <defs>
            <clipPath id="hmi-plot">
              <rect x={PLOT.x} y={PLOT.y - 2} width={PLOT.w} height={PLOT.h + 4} />
            </clipPath>
          </defs>

          {/* Grid + axis */}
          {GRID.map((g) => (
            <g key={g}>
              <line
                x1={PLOT.x}
                x2={PLOT.x + PLOT.w}
                y1={yOf(g)}
                y2={yOf(g)}
                stroke="var(--color-outline-variant)"
                strokeWidth={0.5}
                opacity={0.6}
              />
              <text x={PLOT.x - 5} y={yOf(g) + 2.5} textAnchor="end" fontSize={7.5} fill="var(--color-outline)">
                {g}
              </text>
            </g>
          ))}

          {/* Alarm limits */}
          {[
            { v: LIMIT_H, label: 'H' },
            { v: LIMIT_L, label: 'L' },
          ].map(({ v, label }) => (
            <g key={label}>
              <line
                x1={PLOT.x}
                x2={PLOT.x + PLOT.w}
                y1={yOf(v)}
                y2={yOf(v)}
                stroke="var(--color-error)"
                strokeWidth={0.6}
                strokeDasharray="3 3"
                opacity={0.55}
              />
              <text
                x={PLOT.x + PLOT.w - 2}
                y={label === 'H' ? yOf(v) - 2.5 : yOf(v) + 8}
                textAnchor="end"
                fontSize={7}
                fill="var(--color-error)"
                opacity={0.8}
              >
                {label} {fmt(v)}
              </text>
            </g>
          ))}

          {/* Signal */}
          <g clipPath="url(#hmi-plot)">
            <motion.g style={{ x: shift }}>
              <motion.path
                d={areaPath(data.trend)}
                fill="var(--color-primary)"
                stroke="none"
                initial={{ opacity: reduce ? 0.07 : 0 }}
                animate={{ opacity: drawn ? 0.07 : 0 }}
                transition={{ duration: 0.6, ease: EASE_TECH }}
              />
              <motion.path
                d={linePath(data.trend)}
                fill="none"
                stroke="var(--color-primary)"
                strokeWidth={1.4}
                strokeLinejoin="round"
                strokeLinecap="round"
                initial={reduce ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.6, delay: 0.9, ease: EASE_TECH }}
                onAnimationComplete={() => setDrawComplete(true)}
              />
              {drawn && <circle cx={xOf(SAMPLES)} cy={yOf(last)} r={2.2} fill="var(--color-primary)" />}
            </motion.g>
          </g>

          {/* Plot frame (left + bottom axis) */}
          <path
            d={`M${PLOT.x} ${PLOT.y} V${PLOT.y + PLOT.h} H${PLOT.x + PLOT.w}`}
            fill="none"
            stroke="var(--color-outline-variant)"
            strokeWidth={0.8}
          />
        </svg>
      </div>

      {/* State row */}
      <div className="grid grid-cols-4 divide-x divide-outline-variant border-t border-outline-variant text-[11px] uppercase tracking-wider">
        {[
          { k: 'Modo', v: 'Auto' },
          { k: 'Alarmas', v: '0 activas' },
          { k: 'Enlace', v: 'OK' },
          { k: 'Datos', v: 'Simulados' },
        ].map(({ k, v }) => (
          <div key={k} className="px-3 py-2.5">
            <div className="text-outline">{k}</div>
            <div className="text-on-surface mt-0.5 truncate">{v}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
