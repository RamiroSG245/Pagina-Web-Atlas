import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion'
import clsx from 'clsx'
import { EASE_TECH } from '../../lib/animations'
import { BOX_ASPECT, type PanelConfig, type PanelHud, type Tag } from './panels'

/* ── Media ─────────────────────────────────────────────────────────────── */

/**
 * Feathered edge so the clip melts into the hero grid. The video background is #090e1b,
 * the same as the page, so the fade only reveals the grid lines behind it.
 */
const EDGE_MASK = 'radial-gradient(ellipse 68% 70% at 50% 50%, #000 58%, transparent 100%)'

/** Content of the wide clips stays inside their central ~84 %, so on narrow screens the frame may
 *  shrink to 100vw / 0.84: only the empty #090e1b margins fall outside the viewport. */
const MOBILE_CONTENT_SHARE = 0.84

/**
 * Media frame for a panel: same height as the shared 4:5 box, centred, and as wide as the clip's
 * aspect needs. A 4:5 clip fills the box exactly; a wider one bleeds sideways over the background.
 */
function frameStyle(panel: PanelConfig): CSSProperties {
  const widthRatio = panel.width / panel.height / BOX_ASPECT
  return {
    width: widthRatio > 1 ? `min(${(widthRatio * 100).toFixed(2)}%, calc(100vw / ${MOBILE_CONTENT_SHARE}))` : '100%',
    aspectRatio: `${panel.width} / ${panel.height}`,
    maskImage: EDGE_MASK,
    WebkitMaskImage: EDGE_MASK,
  }
}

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

const SPARK_W = 100 // viewBox units; the SVG stretches to the card width.
const SPARK_H = 20
const SPARK_PAD_Y = 2.5
const SPARK_X_END = 97 // Leaves room for the end dot.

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
  const [lastX, lastY] = points[points.length - 1]

  return (
    <div className="relative h-5" aria-hidden="true">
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
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {/* End dot as HTML so it stays round while the SVG stretches horizontally. */}
      <span
        className="absolute h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ffaa01]"
        style={{ left: `${lastX}%`, top: `${(lastY / SPARK_H) * 100}%` }}
      />
    </div>
  )
}

/* ── HUD ───────────────────────────────────────────────────────────────── */

interface TelemetryHudProps {
  hud: PanelHud
  live: boolean
  reduce: boolean
  showSimBadge: boolean
  showSparkline: boolean
}

function TelemetryHud({ hud, live, reduce, showSimBadge, showSparkline }: TelemetryHudProps) {
  const TAGS = hud.tags
  const history = useTelemetry(hud, live)
  const [active, setActive] = useState(0)

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 10, filter: 'blur(4px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6, ease: EASE_TECH }}
      // Sits over the open door (left of frame), clear of the PowerFlex. Only bleeds left on lg,
      // where the column has room; on mobile it stays inside the frame (no horizontal overflow).
      className="absolute left-0 bottom-0 sm:bottom-[9%] lg:-left-6 w-[64%] sm:w-[min(18.5rem,70%)] lg:w-[min(18.5rem,74%)] rounded-lg border border-outline-variant bg-surface-container-lowest/85 backdrop-blur-sm shadow-[0_18px_40px_-14px_rgba(0,0,0,0.7)] font-mono text-on-surface-variant select-none"
      role="group"
      aria-label={`Telemetría simulada de ${hud.device}${showSparkline ? `: tendencia de ${TAGS[active].label}` : ''}`}
    >
      {/* Row paddings are tighter when the sparkline is on, so the card height barely changes. */}
      <div
        className={clsx(
          'flex items-center justify-between gap-3 px-3.5 sm:px-4 border-b border-outline-variant text-[11px] sm:text-xs uppercase tracking-wider',
          showSparkline ? 'py-2' : 'py-2.5',
        )}
      >
        <span className="flex items-center gap-1.5 text-on-surface">
          <motion.span
            aria-hidden="true"
            className="block w-2 h-2 rounded-full bg-green-400"
            animate={live ? { opacity: [1, 0.3, 1] } : { opacity: 1 }}
            transition={live ? { duration: 1.2, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
          />
          {hud.device} · <span className="text-green-400">{hud.status}</span>
        </span>
        {showSimBadge && <span className="text-outline">Sim</span>}
      </div>

      <div className="grid grid-cols-3 divide-x divide-outline-variant">
        {TAGS.map((tag, i) => {
          const series = history[i]
          const isActive = showSparkline && i === active
          const cell = (
            <>
              <span
                aria-hidden="true"
                className={clsx(
                  'absolute inset-x-0 top-0 h-px bg-[#ffaa01] transition-opacity duration-300',
                  isActive ? 'opacity-100' : 'opacity-0',
                )}
              />
              <span
                className={clsx(
                  'block text-[10px] sm:text-[11px] uppercase tracking-wider transition-colors duration-300',
                  isActive ? 'text-[#ffaa01]' : 'text-outline',
                )}
              >
                {tag.id}
              </span>
              <span
                className={clsx(
                  'block text-base sm:text-lg leading-tight text-on-surface tabular-nums',
                  !showSparkline && 'mt-0.5',
                )}
              >
                {series[series.length - 1].toFixed(tag.digits)}
              </span>
              <span className={clsx('block text-[10px] sm:text-[11px] text-outline truncate', !showSparkline && 'mt-0.5')}>
                {tag.unit}
              </span>
            </>
          )
          const cellClass = clsx(
            'relative px-2.5 sm:px-3.5 text-left',
            showSparkline ? 'py-1.5 sm:py-2' : 'py-2.5 sm:py-3',
          )
          return showSparkline ? (
            <button
              key={tag.id}
              type="button"
              aria-pressed={isActive}
              aria-label={`${tag.id} ${tag.label}: ${series[series.length - 1].toFixed(tag.digits)} ${tag.unit}`}
              onClick={() => setActive(i)}
              className={clsx(
                cellClass,
                'cursor-pointer transition-colors duration-300 hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-[#ffaa01]',
              )}
            >
              {cell}
            </button>
          ) : (
            <div key={tag.id} className={cellClass}>
              {cell}
            </div>
          )
        })}
      </div>

      {showSparkline && (
        <div className="px-3.5 sm:px-4 pb-1">
          <Sparkline series={history[active]} tag={TAGS[active]} />
        </div>
      )}

      <div
        className={clsx(
          'flex items-center justify-between px-3.5 sm:px-4 border-t border-outline-variant text-[10px] sm:text-[11px] tracking-wider text-outline',
          showSparkline ? 'py-1.5' : 'py-2',
        )}
      >
        {/* Protocol name stays uppercase; the scan time keeps its SI unit in lowercase. */}
        {/* Mixed case on purpose: SI units ("ms") and product names keep their own casing. */}
        <span className="truncate">
          {hud.footerShort ? (
            <>
              <span className="sm:hidden">{hud.footerShort}</span>
              <span className="hidden sm:inline">{hud.footer}</span>
            </>
          ) : (
            hud.footer
          )}
        </span>
        <span className="shrink-0 uppercase text-primary">● {hud.link}</span>
      </div>
    </motion.div>
  )
}

/* ── Component ─────────────────────────────────────────────────────────── */

type Phase = 'intro' | 'loop'

interface HeroPanelVideoProps {
  panel: PanelConfig
  className?: string
  /** Show a small "SIM" badge in the HUD header to flag simulated telemetry. Off by default. */
  showSimBadge?: boolean
  /** Trend sparkline under the tag row; the tags become buttons that pick the trended tag. */
  showSparkline?: boolean
}

/**
 * Pre-rendered 3D enclosure for the hero: plays the door-opening intro once, then swaps
 * to a seamless LED loop without a black frame, and reveals a compact telemetry HUD when
 * the door settles. Reduced motion, data saver or a blocked autoplay show the static poster.
 */
export default function HeroPanelVideo({ panel, className, showSimBadge = false, showSparkline = true }: HeroPanelVideoProps) {
  const { media } = panel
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

  // The error event of the last <source> means no candidate could be played (404, wrong
  // MIME such as an SPA fallback page, unsupported codec). play() may never reject then.
  const handleSourceError = useCallback(() => setFailed(true), [])

  const handleIntroProgress = useCallback(() => {
    const intro = introRef.current
    if (intro && intro.currentTime >= panel.doorOpenAt) setDoorOpen(true)
  }, [panel.doorOpenAt])

  // Safety net: with `loop` set, `ended` should never fire; if a browser stops at the end anyway,
  // restart from the first frame.
  const handleLoopEnded = useCallback(() => {
    const loop = loopRef.current
    if (!loop) return
    loop.currentTime = 0
    loop.play().catch(() => setFailed(true))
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
    // Fills the shared 4:5 box of the switcher; the media frame inside may be wider (see frameStyle).
    <div ref={rootRef} className={clsx('absolute inset-0', className)}>
      {/* Only the media is an image for assistive tech; the HUD below has interactive buttons. */}
      <div
        role="img"
        aria-label={panel.ariaLabel}
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        style={frameStyle(panel)}
      >
        {isStatic ? (
          <img
            src={media.poster}
            alt=""
            width={panel.width}
            height={panel.height}
            decoding="async"
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <>
            <video
              ref={loopRef}
              onEnded={handleLoopEnded}
              className="absolute inset-0 h-full w-full object-cover"
              muted
              loop
              playsInline
              preload="auto"
              disablePictureInPicture
              aria-hidden="true"
              tabIndex={-1}
            >
              {/* MP4 first: Safari also accepts the VP9 WebM, but its `loop` stalls on the last
                  frame after a few cycles (WebKit bug). Every target browser plays H.264. */}
              <source src={media.loop.mp4} type="video/mp4" />
              <source src={media.loop.webm} type='video/webm; codecs="vp9"' onError={handleSourceError} />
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
                <source src={media.intro.mp4} type="video/mp4" />
                <source src={media.intro.webm} type='video/webm; codecs="vp9"' onError={handleSourceError} />
              </video>
            )}
          </>
        )}
      </div>

      <AnimatePresence>{showHud && <TelemetryHud hud={panel.hud} live={live} reduce={reduce || isStatic} showSimBadge={showSimBadge} showSparkline={showSparkline} />}</AnimatePresence>
    </div>
  )
}
