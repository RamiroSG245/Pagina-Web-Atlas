import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useInView, useReducedMotion } from 'framer-motion'
import clsx from 'clsx'
import ClipStack, { type ClipStackHandle } from './ClipStack'
import DoorHotspots from './DoorHotspots'
import { prefersReducedData, usePageVisible } from './environment'
import { BOX_ASPECT, type DoorId, type Doors, type LayerConfig, type PanelConfig } from './panels'
import { useDoors } from './useDoors'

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
  }
}

/**
 * Overlay crop as percentages of the frame, with a soft left edge that hides the seam. The ramp is
 * weighted to the right: its left part lies on a wall whose light belongs to the base layer.
 */
function cropStyle(panel: PanelConfig, crop: NonNullable<LayerConfig['crop']>): CSSProperties {
  const at = (share: number) => `${((crop.feather / crop.width) * share * 100).toFixed(3)}%`
  const mask = `linear-gradient(to right, transparent, rgb(0 0 0 / 0.12) ${at(0.6)}, #000 ${at(1)})`
  return {
    left: `${(crop.x / panel.width) * 100}%`,
    top: `${(crop.y / panel.height) * 100}%`,
    width: `${(crop.width / panel.width) * 100}%`,
    height: `${(crop.height / panel.height) * 100}%`,
    maskImage: mask,
    WebkitMaskImage: mask,
  }
}

interface HeroPanelVideoProps {
  panel: PanelConfig
  /** Door states, on every change. Never called when the static poster is shown. */
  onDoorsChange?: (doors: Doors) => void
  /** The visitor opened or closed a door. */
  onInteract?: () => void
}

/**
 * Pre-rendered 3D enclosure with clickable doors. Each layer is a stack of clips (see ClipStack); the
 * intro is just the opening clip of each layer. Reduced motion, data saver or a blocked autoplay show
 * the static poster, without hotspots.
 */
export default function HeroPanelVideo({ panel, onDoorsChange, onInteract }: HeroPanelVideoProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const stacks = useRef(new Map<string, ClipStackHandle>())

  const reduce = useReducedMotion() ?? false
  const [reducedData] = useState(prefersReducedData)
  const [failed, setFailed] = useState(false)
  const isStatic = reduce || reducedData || failed

  const inView = useInView(rootRef, { amount: 0.2 })
  const pageVisible = usePageVisible()
  const running = inView && pageVisible

  const play = useCallback((layer: string, clip: string) => stacks.current.get(layer)?.play(clip), [])
  const { doors, toggle, clipEnded } = useDoors(panel, play)
  const fail = useCallback(() => setFailed(true), [])

  const [basePainted, setBasePainted] = useState(false)
  const handleBasePaint = useCallback(() => setBasePainted(true), [])

  const [base, ...overlays] = panel.layers

  useEffect(() => {
    if (!isStatic) play(base.id, base.intro)
  }, [isStatic, base, play])

  useEffect(() => {
    if (isStatic || !basePainted) return
    const timers = panel.layers.slice(1).map((l) => window.setTimeout(() => play(l.id, l.intro), l.introDelay ?? 0))
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [isStatic, basePainted, panel, play])

  useEffect(() => {
    if (!isStatic) onDoorsChange?.(doors)
  }, [doors, isStatic, onDoorsChange])

  const handleToggle = (id: DoorId) => {
    if (toggle(id)) onInteract?.()
  }

  const stack = (layer: LayerConfig, onFirstPaint?: () => void) => (
    <ClipStack
      ref={(handle) => {
        if (handle) stacks.current.set(layer.id, handle)
        else stacks.current.delete(layer.id)
      }}
      clips={layer.clips}
      first={layer.intro}
      running={running}
      onFirstPaint={onFirstPaint}
      onEnded={clipEnded}
      onError={fail}
    />
  )

  return (
    // Fills the shared 4:5 box of the switcher; the media frame inside may be wider (see frameStyle).
    <div ref={rootRef} className="absolute inset-0">
      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={frameStyle(panel)}>
        <div
          role="img"
          aria-label={panel.ariaLabel}
          className="absolute inset-0"
          style={{ maskImage: EDGE_MASK, WebkitMaskImage: EDGE_MASK }}
        >
          {isStatic ? (
            <img
              src={panel.poster}
              alt=""
              width={panel.width}
              height={panel.height}
              decoding="async"
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <>
              <div className="absolute inset-0 isolate">{stack(base, handleBasePaint)}</div>
              {overlays.map((layer) => {
                // Closed doors are drawn by the base layer, with the light of the moment.
                const closed = panel.doors.some((d) => d.layer === layer.id && doors[d.id] === 'closed')
                return (
                  layer.crop && (
                    <div
                      key={layer.id}
                      className={clsx('absolute isolate transition-opacity duration-150', (closed || !basePainted) && 'opacity-0')}
                      style={cropStyle(panel, layer.crop)}
                    >
                      {stack(layer)}
                    </div>
                  )
                )
              })}
            </>
          )}
        </div>
        {!isStatic && <DoorHotspots panel={panel} doors={doors} onToggle={handleToggle} />}
      </div>
    </div>
  )
}
