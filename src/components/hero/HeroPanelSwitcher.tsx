import { useCallback, useEffect, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'framer-motion'
import clsx from 'clsx'
import HeroPanelVideo from './HeroPanelVideo'
import { PANELS, type PanelConfig } from './panels'
import { EASE_TECH } from '../../lib/animations'

/** Swipe commits past this distance (px) or this flick speed (px/s). */
const SWIPE_DISTANCE = 60
const SWIPE_VELOCITY = 400
/** Background prefetch of the other panels starts this long after mount, once the browser is idle. */
const PREFETCH_DELAY_MS = 4000

const slide = {
  enter: (dir: number) => ({ x: `${dir * 24}%`, opacity: 0 }),
  center: { x: '0%', opacity: 1 },
  exit: (dir: number) => ({ x: `${dir * -24}%`, opacity: 0 }),
}

const fade = {
  enter: { opacity: 0 },
  center: { opacity: 1 },
  exit: { opacity: 0 },
}

function saveDataOn(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return Boolean(connection?.saveData) || (window.matchMedia?.('(prefers-reduced-data: reduce)').matches ?? false)
}

/**
 * Warm the HTTP cache with the intro (H.264 is the source every browser picks first) and the
 * poster of panels that are not on screen yet. Never runs before LCP: it waits for idle time.
 */
function usePrefetchPanels(panels: readonly PanelConfig[]) {
  useEffect(() => {
    if (saveDataOn()) return
    const links: HTMLLinkElement[] = []
    const run = () => {
      for (const panel of panels) {
        for (const href of [panel.media.intro.mp4, panel.media.poster]) {
          const link = document.createElement('link')
          link.rel = 'prefetch'
          link.href = href
          document.head.appendChild(link)
          links.push(link)
        }
      }
    }
    let idleId: number | undefined
    const timer = window.setTimeout(() => {
      if ('requestIdleCallback' in window) idleId = window.requestIdleCallback(run, { timeout: 3000 })
      else run()
    }, PREFETCH_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
      if (idleId !== undefined) window.cancelIdleCallback(idleId)
      links.forEach((link) => link.remove())
    }
  }, [panels])
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4">
      <path
        d={dir === 'left' ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5'}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="square"
      />
    </svg>
  )
}

const navButton =
  'absolute top-1/2 z-30 -translate-y-1/2 grid h-9 w-9 place-items-center rounded-sm border border-[#ffaa01]/30 bg-[#090e1b]/70 text-[#ffd47d] backdrop-blur-sm transition-colors duration-300 hover:border-[#ffaa01] hover:text-[#ffaa01] focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#ffaa01]'

/**
 * Hero panel carousel: Tablero 1 first (its media loads with the page); the others mount, and so
 * fetch their clips, only when selected. Every switch remounts the player, so the door-opening intro
 * and the LED power-up always replay. The 4:5 box never changes size: no layout shift.
 */
export default function HeroPanelSwitcher() {
  const reduce = useReducedMotion() ?? false
  const [[index, dir], setState] = useState<[number, number]>([0, 0])
  const panel = PANELS[index]

  usePrefetchPanels(PANELS.slice(1))

  const go = useCallback((step: number) => {
    setState(([i]) => [(i + step + PANELS.length) % PANELS.length, step])
  }, [])

  const select = useCallback((target: number) => {
    setState(([i]) => (target === i ? [i, 0] : [target, target > i ? 1 : -1]))
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') go(1)
    else if (e.key === 'ArrowLeft') go(-1)
    else return
    e.preventDefault()
  }

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -SWIPE_DISTANCE || info.velocity.x < -SWIPE_VELOCITY) go(1)
    else if (info.offset.x > SWIPE_DISTANCE || info.velocity.x > SWIPE_VELOCITY) go(-1)
  }

  return (
    <div
      className="relative mx-auto w-full max-w-[22rem] sm:max-w-[26rem] lg:max-w-[30rem]"
      role="region"
      aria-roledescription="carrusel"
      aria-label="Tableros 3D de Atlas Tecnologías"
      onKeyDown={onKeyDown}
    >
      <div className="relative aspect-[4/5]">
        <AnimatePresence initial={false} custom={dir}>
          <motion.div
            key={panel.id}
            custom={dir}
            variants={reduce ? fade : slide}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: reduce ? 0.2 : 0.55, ease: EASE_TECH }}
            className="absolute inset-0"
            role="group"
            aria-roledescription="diapositiva"
            aria-label={`${index + 1} de ${PANELS.length}: ${panel.name}`}
          >
            {/* Drag lives on its own layer (px) so it never fights the slide transition (%). */}
            <motion.div
              className="absolute inset-0"
              drag={reduce ? false : 'x'}
              dragSnapToOrigin
              dragElastic={0.18}
              dragMomentum={false}
              onDragEnd={onDragEnd}
              style={{ touchAction: 'pan-y' }}
            >
              <HeroPanelVideo panel={panel} />
            </motion.div>
          </motion.div>
        </AnimatePresence>

        <button type="button" onClick={() => go(-1)} aria-label="Tablero anterior" className={clsx(navButton, 'left-0 lg:-left-3')}>
          <Chevron dir="left" />
        </button>
        <button type="button" onClick={() => go(1)} aria-label="Tablero siguiente" className={clsx(navButton, 'right-0 lg:-right-3')}>
          <Chevron dir="right" />
        </button>
      </div>

      {/* Technical selector: always rendered, fixed height, so it never shifts the layout. */}
      <div className="relative z-30 mt-4 flex justify-center gap-2" role="group" aria-label="Elegir tablero">
        {PANELS.map((p, i) => {
          const active = i === index
          const number = String(i + 1).padStart(2, '0')
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => select(i)}
              className={clsx(
                'relative h-8 overflow-hidden rounded-sm border px-3 font-mono text-[10px] sm:text-[11px] uppercase tracking-wider transition-colors duration-300 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#ffaa01]',
                active
                  ? 'border-[#ffaa01]/70 bg-[#ffaa01]/[0.08] text-[#ffaa01]'
                  : 'border-outline-variant bg-[#090e1b]/60 text-outline hover:border-[#ffd47d]/50 hover:text-[#ffd47d]',
              )}
            >
              {active && (
                <motion.span
                  layoutId="hero-panel-pill"
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-px bg-[#ffaa01]"
                  transition={{ duration: reduce ? 0 : 0.4, ease: EASE_TECH }}
                />
              )}
              <span className="text-[#ffd47d]/80">{number}</span>
              <span aria-hidden="true"> · </span>
              <span className="sm:hidden">{p.shortName}</span>
              <span className="hidden sm:inline">{p.name}</span>
            </button>
          )
        })}
      </div>

      <p className="sr-only" aria-live="polite">
        {`Tablero ${index + 1} de ${PANELS.length}: ${panel.name}`}
      </p>
    </div>
  )
}
