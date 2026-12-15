import { useRef } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { EASE_TECH } from '../../lib/animations'

interface RollingNumberProps {
  value: number
  /** Seconds the leftmost digit takes to settle. Lower digits spin longer. */
  duration?: number
  /** Seconds between each digit starting to roll, left to right. */
  stagger?: number
  className?: string
}

const STRIP = Array.from({ length: 10 }, (_, i) => i)

/**
 * Odometer-style number: each digit is a vertical 0–9 strip that rolls to its
 * final value once, the first time the number enters the viewport. Lower-order
 * digits make extra turns, like a mechanical counter.
 *
 * Purely visual (aria-hidden): callers must render the accessible value
 * themselves, e.g. in an sr-only span.
 *
 * No layout shift: an invisible copy of the final digit sizes each cell and
 * provides the text baseline; the strip is absolutely positioned and clipped.
 */
export default function RollingNumber({
  value,
  duration = 1.3,
  stagger = 0.12,
  className = '',
}: RollingNumberProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.5 })
  const reduceMotion = useReducedMotion()
  const digits = String(Math.max(0, Math.round(value))).split('').map(Number)

  return (
    <span ref={ref} aria-hidden="true" className={`inline-block tabular-nums ${className}`}>
      {digits.map((digit, i) => {
        // Least significant digit turns the most: units spin once per tens step.
        const turns = digits.length - 1 - i
        const target = turns * 10 + digit
        const cells = Array.from({ length: turns + 1 }, () => STRIP).flat()

        if (reduceMotion) {
          return (
            <span key={i} className="inline-block leading-none">
              {digit}
            </span>
          )
        }

        return (
          <span
            key={i}
            className="relative inline-block leading-none"
            style={{ clipPath: 'inset(0)' }}
          >
            <span className="invisible">{digit}</span>
            <motion.span
              className="absolute inset-x-0 top-0 flex flex-col"
              initial={{ y: '0em' }}
              animate={inView ? { y: `${-target}em` } : { y: '0em' }}
              transition={{
                duration: duration + turns * 0.25,
                delay: i * stagger,
                ease: EASE_TECH,
              }}
            >
              {cells.map((n, k) => (
                <span key={k} className="block h-[1em] leading-none">
                  {n}
                </span>
              ))}
            </motion.span>
          </span>
        )
      })}
    </span>
  )
}
