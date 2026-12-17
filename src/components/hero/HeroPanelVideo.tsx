import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion'
import clsx from 'clsx'
import { EASE_TECH } from '../../lib/animations'

/* ── Media ─────────────────────────────────────────────────────────────── */

const MEDIA_BASE = '/media/hero'

const MEDIA = {
  intro: { webm: `${MEDIA_BASE}/hero-panel-intro.webm`, mp4: `${MEDIA_BASE}/hero-panel-intro.mp4` },
  loop: { webm: `${MEDIA_BASE}/hero-panel-loop.webm`, mp4: `${MEDIA_BASE}/hero-panel-loop.mp4` },
  poster: `${MEDIA_BASE}/hero-panel-poster.webp`,
} as const

/** Seconds into the intro when the door settles open (Blender frame 72 @ 30 fps ≈ 2.4 s). */
const DOOR_OPEN_AT = 2.3

/**
 * Feathered edge so the clip melts into the hero grid. The video background is #090e1b,
 * the same as the page, so the fade only reveals the grid lines behind it.
 */
const EDGE_MASK = 'radial-gradient(ellipse 68% 70% at 50% 50%, #000 58%, transparent 100%)'
const MASK_STYLE: CSSProperties = { maskImage: EDGE_MASK, WebkitMaskImage: EDGE_MASK }

/* ── Environment ───────────────────────────────────────────────────────── */

type NetworkInformationLike = { saveData?: boolean }

/** Data saver: Save-Data on the connection, or the prefers-reduced-data media query where supported. */
function prefersReducedData(): boolean {
  if (typeof window === 'undefined') return false
  const connection = (navigator as Navigator & { connection?: NetworkInformationLike }).connection
  if (connection?.saveData) return true
  return window.matchMedia?.('(prefers-reduced-data: reduce)').matches ?? false
}

function usePageVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden)
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  return visible
}

type FrameCallbackVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: () => void) => number
}

/** Runs `callback` once the video has actually painted a frame (no black flash on swap). */
function onFirstFrame(video: HTMLVideoElement, callback: () => void) {
  const v = video as FrameCallbackVideo
  if (typeof v.requestVideoFrameCallback === 'function') {
    v.requestVideoFrameCallback(() => callback())
  } else {
    video.addEventListener('playing', callback, { once: true })
  }
}

/* ── Telemetry (simulated) ─────────────────────────────────────────────── */

interface Tag {
  id: string
  unit: string
  base: number
  step: number
  digits: number
}

const TAGS: readonly Tag[] = [
  { id: 'PT-101', unit: 'kg/cm²', base: 12.2, step: 0.12, digits: 1 },
  { id: 'FT-102', unit: 'm³/h', base: 36.9, step: 0.3, digits: 1 },
  { id: 'TT-103', unit: '°C', base: 61.4, step: 0.06, digits: 1 },
]

const TICK_MS = 1000

/** Mean-reverting walk around each tag's operating point; frozen when not live. */
function useTelemetry(live: boolean) {
  const [values, setValues] = useState(() => TAGS.map((t) => t.base))
  useEffect(() => {
    if (!live) return
    const id = window.setInterval(() => {
      setValues((prev) =>
        prev.map((v, i) => {
          const t = TAGS[i]
          return v + (t.base - v) * 0.15 + (Math.random() * 2 - 1) * t.step
        }),
      )
    }, TICK_MS)
    return () => window.clearInterval(id)
  }, [live])
  return values
}

function TelemetryHud({ live, reduce }: { live: boolean; reduce: boolean }) {
  const values = useTelemetry(live)

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 10, filter: 'blur(4px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6, ease: EASE_TECH }}
      // Sits over the open door (left of frame), clear of the PowerFlex in the cabinet interior.
      className="absolute left-0 bottom-[9%] sm:-left-2 lg:-left-6 w-[min(15.5rem,64%)] rounded-md border border-outline-variant bg-surface-container-lowest/85 backdrop-blur-sm shadow-[0_18px_40px_-14px_rgba(0,0,0,0.7)] font-mono text-on-surface-variant select-none"
      aria-hidden="true"
    >
      <div className="flex items-center justify-between gap-3 px-3 py-2 border-b border-outline-variant text-[10px] sm:text-[11px] uppercase tracking-wider">
        <span className="flex items-center gap-1.5 text-on-surface">
          <motion.span
            className="block w-1.5 h-1.5 rounded-full bg-green-400"
            animate={live ? { opacity: [1, 0.3, 1] } : { opacity: 1 }}
            transition={live ? { duration: 1.2, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
          />
          PLC-01 · <span className="text-green-400">Online</span>
        </span>
        <span className="text-outline">Sim</span>
      </div>

      <div className="grid grid-cols-3 divide-x divide-outline-variant">
        {TAGS.map((tag, i) => (
          <div key={tag.id} className="px-2 sm:px-2.5 py-2">
            <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-outline">{tag.id}</div>
            <div className="text-sm sm:text-base leading-tight text-on-surface tabular-nums">
              {values[i].toFixed(tag.digits)}
            </div>
            <div className="text-[9px] sm:text-[10px] text-outline truncate">{tag.unit}</div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between px-3 py-1.5 border-t border-outline-variant text-[9px] sm:text-[10px] uppercase tracking-wider text-outline">
        <span>OPC-UA · 250 ms</span>
        <span className="text-primary">● Link</span>
      </div>
    </motion.div>
  )
}

/* ── Component ─────────────────────────────────────────────────────────── */

type Phase = 'intro' | 'loop'

/**
 * Pre-rendered 3D enclosure for the hero: plays the door-opening intro once, then swaps
 * to a seamless LED loop without a black frame, and reveals a compact telemetry HUD when
 * the door settles. Reduced motion, data saver or a blocked autoplay show the static poster.
 */
export default function HeroPanelVideo({ className }: { className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const introRef = useRef<HTMLVideoElement>(null)
  const loopRef = useRef<HTMLVideoElement>(null)

  const reduce = useReducedMotion() ?? false
  const [reducedData] = useState(prefersReducedData)
  const [failed, setFailed] = useState(false)
  const [phase, setPhase] = useState<Phase>('intro')
  const [doorOpen, setDoorOpen] = useState(false)

  const inView = useInView(rootRef, { amount: 0.2 })
  const pageVisible = usePageVisible()

  const isStatic = reduce || reducedData || failed
  const showHud = isStatic || doorOpen
  const live = !reduce && inView && pageVisible

  // Start the intro explicitly: `muted` must be set as a property for iOS autoplay,
  // and a rejected play() (Low Power Mode, unsupported codec, missing file) falls back to the poster.
  useEffect(() => {
    if (isStatic) return
    const intro = introRef.current
    if (!intro) return
    intro.muted = true
    if (loopRef.current) loopRef.current.muted = true
    intro.play().catch(() => setFailed(true))
  }, [isStatic])

  // Pause the loop off screen or in a background tab.
  useEffect(() => {
    if (isStatic || phase !== 'loop') return
    const loop = loopRef.current
    if (!loop) return
    if (inView && pageVisible) loop.play().catch(() => setFailed(true))
    else loop.pause()
  }, [inView, pageVisible, phase, isStatic])

  const handleIntroProgress = useCallback(() => {
    const intro = introRef.current
    if (intro && intro.currentTime >= DOOR_OPEN_AT) setDoorOpen(true)
  }, [])

  // The intro keeps its last frame on screen; the loop (stacked underneath) starts, and
  // the intro is removed only once the loop has painted its first frame.
  const handleIntroEnded = useCallback(() => {
    setDoorOpen(true)
    const loop = loopRef.current
    if (!loop) return
    loop.currentTime = 0
    onFirstFrame(loop, () => setPhase('loop'))
    loop.play().catch(() => setFailed(true))
  }, [])

  return (
    <div
      ref={rootRef}
      role="img"
      aria-label="Tablero eléctrico industrial de Atlas Tecnologías con la puerta abierta: variador de frecuencia, borneras y módulos de seguridad, con telemetría simulada de presión, caudal y temperatura."
      className={clsx('relative mx-auto w-full max-w-[22rem] sm:max-w-[26rem] lg:max-w-[30rem]', className)}
    >
      <div className="relative aspect-[4/5]" style={MASK_STYLE}>
        {isStatic ? (
          <img
            src={MEDIA.poster}
            alt=""
            width={720}
            height={900}
            decoding="async"
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <>
            <video
              ref={loopRef}
              className="absolute inset-0 h-full w-full object-cover"
              muted
              loop
              playsInline
              preload="auto"
              disablePictureInPicture
              aria-hidden="true"
              tabIndex={-1}
            >
              <source src={MEDIA.loop.webm} type='video/webm; codecs="vp9"' />
              <source src={MEDIA.loop.mp4} type="video/mp4" />
            </video>
            {phase === 'intro' && (
              <video
                ref={introRef}
                className="absolute inset-0 h-full w-full object-cover"
                autoPlay
                muted
                playsInline
                preload="auto"
                disablePictureInPicture
                aria-hidden="true"
                tabIndex={-1}
                onTimeUpdate={handleIntroProgress}
                onEnded={handleIntroEnded}
              >
                <source src={MEDIA.intro.webm} type='video/webm; codecs="vp9"' />
                <source src={MEDIA.intro.mp4} type="video/mp4" />
              </video>
            )}
          </>
        )}
      </div>

      <AnimatePresence>{showHud && <TelemetryHud live={live} reduce={reduce || isStatic} />}</AnimatePresence>
    </div>
  )
}
