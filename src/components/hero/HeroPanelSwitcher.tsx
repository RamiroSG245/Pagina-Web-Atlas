import { useCallback, useEffect, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'framer-motion'
import clsx from 'clsx'
import HeroPanelVideo from './HeroPanelVideo'
import TelemetryBar from './TelemetryBar'
import { prefersReducedData } from './environment'
import { isMoving, PANELS, type Doors, type PanelConfig } from './panels'
import { EASE_TECH } from '../../lib/animations'

/** Swipe commits past this distance (px) or this flick speed (px/s). */
const SWIPE_DISTANCE = 60
const SWIPE_VELOCITY = 400
/** Background prefetch of the other panels starts this long after mount, once the browser is idle. */
const PREFETCH_DELAY_MS = 4000
const LAZY_PANELS = PANELS.slice(1)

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

/**
 * Warm the HTTP cache with the intro clips (H.264 is the source every browser picks first) of panels
 * that are not on screen yet. Never runs before LCP: it waits for idle time.
 */
function usePrefetchPanels(panels: readonly PanelConfig[]) {
  useEffect(() => {
    if (prefersReducedData()) return
    const links: HTMLLinkElement[] = []
    const run = () => {
      for (const panel of panels) {
        for (const href of panel.layers.map((layer) => layer.clips[layer.intro].mp4)) {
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

const focusRing =
  'focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#ffaa01]'

const navButton = clsx(
  'grid h-8 w-8 shrink-0 place-items-center rounded-sm border border-outline-variant bg-[#090e1b]/60 text-outline transition-colors duration-300 hover:border-[#ffaa01] hover:text-[#ffaa01]',
  focusRing,
)

interface Slide {
  index: number
  /** Direction of the last move, for the slide transition. */
  dir: number
  /** Grows on every switch: a fresh player each time, even when going back during the exit animation. */
  visit: number
}

/**
 * Hero panel carousel: the first panel's media loads with the page; the others mount, and so
 * fetch their clips, only when selected. Every switch remounts the player, so the door-opening intro
 * always replays. The 4:5 box, the telemetry bar and the selector have fixed sizes: no layout shift.
 */
export default function HeroPanelSwitcher() {
  const reduce = useReducedMotion() ?? false
  const [{ index, dir, visit }, setSlide] = useState<Slide>({ index: 0, dir: 0, visit: 0 })
  const [doorReport, setDoorReport] = useState<{ panel: string; doors: Doors } | null>(null)
  const [interacted, setInteracted] = useState(false)
  const panel = PANELS[index]

  usePrefetchPanels(LAZY_PANELS)

  const go = useCallback((step: number) => {
    setDoorReport(null)
    setSlide((s) => ({ index: (s.index + step + PANELS.length) % PANELS.length, dir: step, visit: s.visit + 1 }))
  }, [])

  const select = (target: number) => {
    if (target !== index) go(target - index)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (e.key === 'ArrowRight') go(1)
    else if (e.key === 'ArrowLeft') go(-1)
    else return
    e.preventDefault()
  }

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -SWIPE_DISTANCE || info.velocity.x < -SWIPE_VELOCITY) go(1)
    else if (info.offset.x > SWIPE_DISTANCE || info.velocity.x > SWIPE_VELOCITY) go(-1)
  }

  // The exiting player may still report: only the panel on screen counts.
  const doors = doorReport?.panel === panel.id ? doorReport.doors : null
  const showHint = !interacted && doors !== null && !Object.values(doors).some(isMoving)

  return (
    <div
      className="relative mx-auto w-full max-w-[30rem]"
      role="region"
      aria-roledescription="carrusel"
      aria-label="Tableros 3D de Atlas Tecnologías"
      onKeyDown={onKeyDown}
    >
      {/* On lg+ the box is as tall as the viewport allows once navbar, paddings, bar and selector are
          placed (17rem, 15rem on short screens). Both renders have ~11 % of empty background above the
          canopy and ~8 % below the base: the negative margins hand that space back. Below 1440 px wide
          the box also narrows to 88 %, so the open TS1 door stays inside the viewport. */}
      <div className="mx-auto w-full max-w-[26rem] lg:max-w-[min(100%,calc(88%+max(0px,(100vw-1280px)*0.4)),calc((100svh-17rem)*0.917))] short-lg:max-w-[min(100%,calc(88%+max(0px,(100vw-1280px)*0.4)),calc((100svh-15rem)*0.917))]">
        <div className="relative -mb-[8%] -mt-[8%] aspect-[4/5]">
          <AnimatePresence initial={false} custom={dir}>
            <motion.div
              key={visit}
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
                <PanelSlide panel={panel} onReport={setDoorReport} onInteract={() => setInteracted(true)} />
              </motion.div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <motion.div
        key={panel.id}
        className="relative z-30"
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, ease: EASE_TECH }}
      >
        <TelemetryBar hud={panel.hud} doorClosed={doors?.main === 'closed'} />
      </motion.div>

      {/* Technical selector: always rendered, fixed height, so it never shifts the layout. */}
      <div className="relative z-30 mt-2.5 flex justify-center gap-2" role="group" aria-label="Elegir tablero">
        <button type="button" onClick={() => go(-1)} aria-label="Tablero anterior" className={navButton}>
          <Chevron dir="left" />
        </button>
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
                'relative h-8 overflow-hidden whitespace-nowrap rounded-sm border px-2.5 font-mono text-[10px] uppercase tracking-wider transition-colors duration-300 sm:px-3',
                focusRing,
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
        <button type="button" onClick={() => go(1)} aria-label="Tablero siguiente" className={navButton}>
          <Chevron dir="right" />
        </button>
      </div>

      <p
        className={clsx(
          'mt-2 h-4 text-center font-mono text-[10px] leading-4 tracking-wider text-outline transition-opacity duration-500',
          showHint ? 'opacity-100' : 'opacity-0',
        )}
        aria-hidden={!showHint}
      >
        Tocá las puertas para abrir o cerrar
      </p>

      <p className="sr-only" aria-live="polite">
        {`Tablero ${index + 1} de ${PANELS.length}: ${panel.name}`}
      </p>
    </div>
  )
}

interface PanelSlideProps {
  panel: PanelConfig
  onReport: (report: { panel: string; doors: Doors }) => void
  onInteract: () => void
}

/** Keeps the panel it was mounted with while it slides out. */
function PanelSlide({ panel, onReport, onInteract }: PanelSlideProps) {
  const onDoorsChange = useCallback((doors: Doors) => onReport({ panel: panel.id, doors }), [panel.id, onReport])
  return <HeroPanelVideo panel={panel} onDoorsChange={onDoorsChange} onInteract={onInteract} />
}
