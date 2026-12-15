import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { presence } from '../../data/presence'
import { EASE_TECH } from '../../lib/animations'
import { ARGENTINA_VIEWBOX, PROVINCE_CENTERS, PROVINCE_SHAPES } from './argentinaProvinces'

// Literal colors: framer-motion can't interpolate CSS variables.
const LIT = '#ffaa01' // --color-primary-container
const LIT_EDGE = '#ffd47d' // --color-primary (light)
const IDLE = '#303443' // --color-surface-container-highest
const OUTLINE = '#0e1320' // --color-surface

const STEP = 0.35 // seconds between provinces lighting up
const START = 0.2

/**
 * The source outlines lean east as they go south compared with the usual
 * map of Argentina. A horizontal skew around the vertical centre straightens
 * the silhouette while keeping the parallel borders (e.g. Río Negro/Chubut)
 * horizontal, which a rotation would tilt.
 */
const SKEW_DEG = -8
const SKEW_ORIGIN_Y = 300
const SKEW = `translate(0 ${SKEW_ORIGIN_Y}) skewX(${SKEW_DEG}) translate(0 ${-SKEW_ORIGIN_Y})`
const skewX = (x: number, y: number) => x + Math.tan((SKEW_DEG * Math.PI) / 180) * (y - SKEW_ORIGIN_Y)

const maxProjects = Math.max(...presence.map((p) => p.projects))
const orderOf = new Map(presence.map((p, i) => [p.province, i]))
const countOf = new Map(presence.map((p) => [p.province, p.projects]))

/** Fill opacity scales with project count so Chubut reads as the core. */
function intensity(projects: number) {
  return 0.35 + 0.65 * Math.sqrt(projects / maxProjects)
}

/** Badge anchors in the skewed space; tooltips open toward open water/space. */
const markers = presence.flatMap((p, order) => {
  const center = PROVINCE_CENTERS[p.province]
  if (!center) return []
  const [cx, cy] = center
  const x = skewX(cx, cy)
  return [{ ...p, order, x, y: cy, side: x > 380 ? ('left' as const) : ('right' as const) }]
})

export default function ArgentinaMap({ className = '' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.4 })
  const reduce = useReducedMotion()
  const lit = reduce || inView
  const [hovered, setHovered] = useState<string | null>(null)
  // After the intro sequence, hover changes must not inherit its delays.
  const [introDone, setIntroDone] = useState(false)
  useEffect(() => {
    if (!lit || introDone) return
    const ms = reduce ? 0 : (START + presence.length * STEP + 1.2) * 1000
    const id = window.setTimeout(() => setIntroDone(true), ms)
    return () => window.clearTimeout(id)
  }, [lit, introDone, reduce])

  const interactive = (province: string) => ({
    onPointerEnter: () => setHovered(province),
    onPointerLeave: () => setHovered((h) => (h === province ? null : h)),
    onFocus: () => setHovered(province),
    onBlur: () => setHovered((h) => (h === province ? null : h)),
  })

  return (
    <figure className={className}>
      <svg
        ref={ref}
        viewBox={ARGENTINA_VIEWBOX}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full overflow-visible"
        role="group"
        aria-labelledby="presence-map-title"
      >
        <title id="presence-map-title">
          Mapa de Argentina con proyectos por provincia:{' '}
          {presence.map((p) => `${p.province} ${p.projects}`).join(', ')}
        </title>

        <g transform={SKEW}>
          {PROVINCE_SHAPES.map((shape) => {
            const order = orderOf.get(shape.name)
            const count = countOf.get(shape.name)
            const active = order !== undefined && count !== undefined
            const isHovered = active && hovered === shape.name
            const dimmed = active && hovered !== null && !isHovered
            return (
              <motion.path
                key={shape.key}
                d={shape.d}
                transform={shape.transform}
                strokeLinejoin="round"
                className={active ? 'cursor-pointer outline-none' : undefined}
                {...(active
                  ? {
                      ...interactive(shape.name),
                      tabIndex: 0,
                      role: 'img',
                      'aria-label': `${shape.name}: ${count} ${count === 1 ? 'proyecto' : 'proyectos'}`,
                    }
                  : { 'aria-hidden': true })}
                initial={false}
                animate={{
                  fill: active && lit ? LIT : IDLE,
                  fillOpacity: active && lit ? (isHovered ? 1 : dimmed ? intensity(count) * 0.6 : intensity(count)) : 1,
                  stroke: isHovered ? LIT_EDGE : OUTLINE,
                  strokeWidth: isHovered ? 6 : 2,
                }}
                transition={
                  reduce
                    ? { duration: 0 }
                    : introDone || !active
                      ? { duration: 0.2, ease: EASE_TECH }
                      : { duration: 0.5, ease: EASE_TECH, delay: START + order * STEP }
                }
              />
            )
          })}
        </g>

        {markers.map((m) => {
          const delay = START + m.order * STEP + 0.25
          const isHovered = hovered === m.province
          return (
            <motion.g
              key={m.province}
              {...interactive(m.province)}
              className="cursor-pointer"
              aria-hidden="true"
              initial={reduce ? false : { opacity: 0, scale: 0.6 }}
              animate={lit ? { opacity: 1, scale: isHovered ? 1.18 : 1 } : undefined}
              transition={introDone ? { duration: 0.2, ease: EASE_TECH } : { duration: 0.4, ease: EASE_TECH, delay }}
              style={{ transformOrigin: `${m.x}px ${m.y}px`, transformBox: 'view-box' }}
            >
              {/* One-shot ping when the signal "arrives" at the province */}
              {!reduce && (
                <motion.circle
                  cx={m.x}
                  cy={m.y}
                  r={50}
                  fill="none"
                  stroke={LIT_EDGE}
                  strokeWidth={4}
                  initial={{ opacity: 0, scale: 1 }}
                  animate={lit ? { opacity: [0, 0.9, 0], scale: [1, 2.2] } : undefined}
                  transition={{ duration: 1.1, ease: 'easeOut', delay }}
                  style={{ transformOrigin: `${m.x}px ${m.y}px`, transformBox: 'view-box' }}
                />
              )}
              <circle cx={m.x} cy={m.y} r={50} fill="#090e1b" stroke={LIT} strokeWidth={4} />
              <text
                x={m.x}
                y={m.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#dee1f6"
                fontSize={m.projects >= 10 ? 44 : 50}
                fontWeight={700}
                className="font-headline tabular-nums pointer-events-none"
              >
                {m.projects}
              </text>
            </motion.g>
          )
        })}

        {/* Hover/focus readout, drawn last so it sits above every province */}
        <AnimatePresence>
          {markers
            .filter((m) => m.province === hovered)
            .map((m) => {
              const w = 330
              const h = 124
              const x = m.side === 'right' ? m.x + 72 : m.x - 72 - w
              const y = m.y - h / 2
              return (
                <motion.g
                  key={m.province}
                  className="pointer-events-none"
                  aria-hidden="true"
                  initial={{ opacity: 0, x: m.side === 'right' ? -12 : 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduce ? 0 : 0.18, ease: EASE_TECH }}
                >
                  <rect x={x} y={y} width={w} height={h} rx={10} fill="#090e1b" stroke={LIT} strokeWidth={3} />
                  <text x={x + 24} y={y + 48} fill="#dee1f6" fontSize={44} fontWeight={700} className="font-headline">
                    {m.province}
                  </text>
                  <text x={x + 24} y={y + 96} fill={LIT_EDGE} fontSize={34} className="font-mono">
                    {m.projects} {m.projects === 1 ? 'proyecto' : 'proyectos'}
                  </text>
                </motion.g>
              )
            })}
        </AnimatePresence>
      </svg>
    </figure>
  )
}
