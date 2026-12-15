import { motion, useInView, useReducedMotion } from 'framer-motion'
import { useRef } from 'react'
import { presence } from '../../data/presence'
import { EASE_TECH } from '../../lib/animations'
import { ARGENTINA_VIEWBOX, PROVINCE_CENTERS, PROVINCE_SHAPES } from './argentinaProvinces'

// Literal colors: framer-motion can't interpolate CSS variables.
const LIT = '#ffaa01' // --color-primary-container
const IDLE = '#303443' // --color-surface-container-highest

const STEP = 0.35 // seconds between provinces lighting up
const START = 0.2

const maxProjects = Math.max(...presence.map((p) => p.projects))
const orderOf = new Map(presence.map((p, i) => [p.province, i]))
const countOf = new Map(presence.map((p) => [p.province, p.projects]))

/** Fill opacity scales with project count so Chubut reads as the core. */
function intensity(projects: number) {
  return 0.35 + 0.65 * Math.sqrt(projects / maxProjects)
}

export default function ArgentinaMap({ className = '' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.4 })
  const reduce = useReducedMotion()
  const lit = reduce || inView

  return (
    <figure className={className}>
      <svg
        ref={ref}
        viewBox={ARGENTINA_VIEWBOX}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full"
        role="img"
        aria-labelledby="presence-map-title"
      >
        <title id="presence-map-title">
          Mapa de Argentina con proyectos por provincia:{' '}
          {presence.map((p) => `${p.province} ${p.projects}`).join(', ')}
        </title>

        {PROVINCE_SHAPES.map((shape) => {
          const order = orderOf.get(shape.name)
          const count = countOf.get(shape.name)
          const active = order !== undefined && count !== undefined
          return (
            <motion.path
              key={shape.key}
              d={shape.d}
              transform={shape.transform}
              stroke="var(--color-surface)"
              strokeWidth={2}
              strokeLinejoin="round"
              initial={false}
              animate={{
                fill: active && lit ? LIT : IDLE,
                fillOpacity: active && lit ? intensity(count) : 1,
              }}
              transition={
                reduce
                  ? { duration: 0 }
                  : { duration: 0.5, ease: EASE_TECH, delay: active ? START + order * STEP : 0 }
              }
            />
          )
        })}

        {presence.map((p, i) => {
          const center = PROVINCE_CENTERS[p.province]
          if (!center) return null
          const [x, y] = center
          const delay = START + i * STEP + 0.25
          return (
            <motion.g
              key={p.province}
              initial={reduce ? false : { opacity: 0, scale: 0.6 }}
              animate={lit ? { opacity: 1, scale: 1 } : undefined}
              transition={{ duration: 0.4, ease: EASE_TECH, delay }}
              style={{ transformOrigin: `${x}px ${y}px`, transformBox: 'view-box' }}
            >
              {/* One-shot ping: the signal "arrives" at the province */}
              {!reduce && (
                <motion.circle
                  cx={x}
                  cy={y}
                  r={50}
                  fill="none"
                  stroke="var(--color-primary)"
                  strokeWidth={4}
                  initial={{ opacity: 0, scale: 1 }}
                  animate={lit ? { opacity: [0, 0.9, 0], scale: [1, 2.2] } : undefined}
                  transition={{ duration: 1.1, ease: 'easeOut', delay }}
                  style={{ transformOrigin: `${x}px ${y}px`, transformBox: 'view-box' }}
                />
              )}
              <circle cx={x} cy={y} r={50} fill="var(--color-surface-container-lowest)" stroke="var(--color-primary)" strokeWidth={4} />
              <text
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="var(--color-on-surface)"
                fontSize={p.projects >= 10 ? 44 : 50}
                fontWeight={700}
                className="font-headline tabular-nums"
              >
                {p.projects}
              </text>
            </motion.g>
          )
        })}
      </svg>
    </figure>
  )
}
