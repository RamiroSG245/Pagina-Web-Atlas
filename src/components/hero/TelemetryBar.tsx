import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion'
import { EASE_TECH } from '../../lib/animations'
import { usePageVisible } from './environment'
import type { PanelHud, Tag } from './panels'

const TICK_MS = 1000

/** Simulated readouts: a walk that always drifts back to each tag's base value; frozen when not live. */
function useTelemetry(hud: PanelHud, live: boolean) {
  const [values, setValues] = useState(() => hud.tags.map((tag) => tag.base))
  useEffect(() => {
    if (!live) return
    const next = (value: number, tag: Tag) => value + (tag.base - value) * 0.15 + (Math.random() * 2 - 1) * tag.step
    const id = window.setInterval(() => setValues((prev) => prev.map((v, i) => next(v, hud.tags[i]))), TICK_MS)
    return () => window.clearInterval(id)
  }, [live, hud])
  return values
}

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
  const values = useTelemetry(hud, live)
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
        {hud.tags.map((tag, i) => (
          <div key={tag.id} className="px-2 pt-1 sm:px-3" title={tag.label}>
            <dt className="text-[9px] uppercase leading-3 tracking-wider text-outline">
              <span aria-hidden="true">{tag.id}</span>
              <span className="sr-only">{`${tag.id}, ${tag.label}`}</span>
            </dt>
            <dd className="whitespace-nowrap text-[13px] leading-[18px] tabular-nums text-on-surface">
              {values[i].toFixed(tag.digits)}
              <span className="ml-1 text-[9px] text-outline">{tag.unit}</span>
            </dd>
          </div>
        ))}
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
