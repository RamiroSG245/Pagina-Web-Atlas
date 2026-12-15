import { useLayoutEffect, useRef, useState } from 'react'
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion'
import { EASE_TECH } from '../../lib/animations'
import { processStages } from './stages'

/** Measured geometry of the signal line, in px relative to the list. */
interface LineGeometry {
  horizontal: boolean
  /** Center of the first node along the main axis. */
  start: number
  /** Distance between the first and last node centers. */
  length: number
  /** Node center on the cross axis. */
  cross: number
  /** Progress (0..1) at which the signal reaches each node. */
  stops: number[]
}

const DASHED_TRACK = {
  horizontal:
    'repeating-linear-gradient(to right, var(--color-outline-variant) 0 6px, transparent 6px 11px)',
  vertical:
    'repeating-linear-gradient(to bottom, var(--color-outline-variant) 0 6px, transparent 6px 11px)',
}

function measure(list: HTMLElement, nodes: (HTMLElement | null)[]): LineGeometry | null {
  const present = nodes.filter((n): n is HTMLElement => n !== null)
  if (present.length < 2) return null

  const box = list.getBoundingClientRect()
  const centers = present.map((n) => {
    const r = n.getBoundingClientRect()
    return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 }
  })
  const first = centers[0]
  const last = centers[centers.length - 1]
  const horizontal = Math.abs(last.x - first.x) > Math.abs(last.y - first.y)

  const axis = (c: { x: number; y: number }) => (horizontal ? c.x : c.y)
  const start = axis(first)
  const length = axis(last) - start
  if (length <= 0) return null

  return {
    horizontal,
    start,
    length,
    cross: horizontal ? first.y : first.x,
    stops: centers.map((c) => (axis(c) - start) / length),
  }
}

/**
 * Project lifecycle drawn as a signal line (P&ID style): a dashed track joins
 * the stage nodes, an amber signal travels along it with scroll and each node
 * energizes when the signal reaches it. Horizontal from md, vertical below.
 */
export default function ProcessLine() {
  const reduceMotion = useReducedMotion()
  const listRef = useRef<HTMLOListElement>(null)
  const nodeRefs = useRef<(HTMLSpanElement | null)[]>([])
  const [geo, setGeo] = useState<LineGeometry | null>(null)
  const [reached, setReached] = useState(0)

  // The signal must finish while the line is still in the reading zone.
  // Horizontal (md+): the track sits at the top of the list, so key the whole
  // run to the list's top edge travelling from 85% to 45% of the viewport.
  // Vertical (mobile): the track spans the list, so finish when its end
  // reaches 90% of the viewport (last node around mid-screen).
  const { scrollYProgress: rowProgress } = useScroll({ target: listRef, offset: ['start 85%', 'start 45%'] })
  const { scrollYProgress: columnProgress } = useScroll({ target: listRef, offset: ['start 70%', 'end 90%'] })
  const horizontalRef = useRef(true)
  horizontalRef.current = geo?.horizontal ?? true
  const layoutProgress = useTransform([rowProgress, columnProgress], ([row, column]: number[]) =>
    horizontalRef.current ? row : column,
  )
  const smooth = useSpring(layoutProgress, {
    stiffness: 320,
    damping: 40,
    restDelta: 0.001,
  })
  const full = useMotionValue(1)
  const progress = reduceMotion ? full : smooth
  const headPos = useTransform(progress, (v) => `${v * 100}%`)

  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const update = () => setGeo(measure(list, nodeRefs.current))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(list)
    return () => observer.disconnect()
  }, [])

  const countReached = (v: number) =>
    geo ? geo.stops.filter((stop) => v >= stop - 0.01).length : 0

  useMotionValueEvent(smooth, 'change', (v) => {
    if (reduceMotion) return
    const next = countReached(v)
    if (next !== reached) setReached(next)
  })

  // Re-sync when geometry changes (resize, breakpoint switch) without a scroll event.
  useLayoutEffect(() => {
    if (!reduceMotion) setReached(countReached(smooth.get()))
  }, [geo, reduceMotion])

  const litCount = reduceMotion ? processStages.length : reached

  return (
    <ol
      ref={listRef}
      aria-label="Etapas de un proyecto"
      className="relative grid grid-cols-1 md:grid-cols-4"
    >
      {/* Signal line: dashed track, energized fill and travelling signal head */}
      {geo && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={
            geo.horizontal
              ? { left: geo.start, top: geo.cross - 1, width: geo.length, height: 2 }
              : { top: geo.start, left: geo.cross - 1, height: geo.length, width: 2 }
          }
        >
          <div
            className="absolute inset-0"
            style={{ backgroundImage: geo.horizontal ? DASHED_TRACK.horizontal : DASHED_TRACK.vertical }}
          />
          <motion.div
            className={`absolute inset-0 bg-primary/60 ${geo.horizontal ? 'origin-left' : 'origin-top'}`}
            style={geo.horizontal ? { scaleX: progress } : { scaleY: progress }}
          />
          {!reduceMotion && (
            <motion.div
              className="absolute"
              style={
                geo.horizontal
                  ? { left: headPos, top: 0, height: 2, width: 32, x: '-100%' }
                  : { top: headPos, left: 0, width: 2, height: 32, y: '-100%' }
              }
            >
              <span className="absolute inset-0 bg-primary" />
              <span
                className={`absolute h-2 w-2 rotate-45 bg-primary ${
                  geo.horizontal
                    ? 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2'
                    : 'bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2'
                }`}
              />
            </motion.div>
          )}
        </div>
      )}

      {processStages.map(({ stage, service }, i) => {
        const lit = i < litCount
        return (
          <motion.li
            key={service.title}
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.5, ease: EASE_TECH, delay: i * 0.08 }}
            className="relative grid grid-cols-[2.75rem_1fr] gap-x-4 pb-12 last:pb-0 md:block md:pb-0 md:pr-8 lg:pr-10"
          >
            <div className="flex items-start md:items-center md:mb-8">
              <span
                ref={(el) => {
                  nodeRefs.current[i] = el
                }}
                aria-hidden="true"
                className={`relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 bg-surface transition-colors duration-300 ${
                  lit
                    ? 'border-primary text-primary'
                    : 'border-outline-variant text-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[22px]">{service.icon}</span>
                {lit && !reduceMotion && (
                  <motion.span
                    className="absolute inset-0 rounded-full border border-primary"
                    initial={{ scale: 1, opacity: 0.7 }}
                    animate={{ scale: 1.7, opacity: 0 }}
                    transition={{ duration: 0.7, ease: EASE_TECH }}
                  />
                )}
              </span>
              <span
                className={`relative z-10 hidden md:inline bg-surface px-3 font-mono text-xs font-bold uppercase tracking-[0.16em] transition-colors duration-300 ${
                  lit ? 'text-primary' : 'text-on-surface-variant'
                }`}
              >
                {stage}
              </span>
            </div>

            <div className="min-w-0">
              <span
                className={`md:hidden flex h-11 items-center font-mono text-xs font-bold uppercase tracking-[0.16em] transition-colors duration-300 ${
                  lit ? 'text-primary' : 'text-on-surface-variant'
                }`}
              >
                {stage}
              </span>
              <h3 className="font-headline text-xl font-bold text-on-surface text-balance mt-1 md:mt-0 mb-3">
                {service.title}
              </h3>
              <p className="text-on-surface-variant text-sm leading-relaxed max-w-[65ch]">
                {service.description}
              </p>
            </div>
          </motion.li>
        )
      })}
    </ol>
  )
}
