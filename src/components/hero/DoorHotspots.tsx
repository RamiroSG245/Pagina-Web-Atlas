import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import clsx from 'clsx'
import { EASE_TECH } from '../../lib/animations'
import { isAvailable, type DoorId, type Doors, type PanelConfig } from './panels'

/** A press that travels this far sideways (px) is a swipe between panels, not a tap on a door. */
const TAP_SLOP = 10

const TIP_ALIGN = { start: 'left-0', center: 'left-0 -translate-x-1/2', end: 'right-0' } as const

interface DoorHotspotsProps {
  panel: PanelConfig
  doors: Doors
  onToggle: (id: DoorId) => void
}

/** Clickable door areas over the render (same viewBox as the clip), hint dots and hover tooltips. */
export default function DoorHotspots({ panel, doors, onToggle }: DoorHotspotsProps) {
  const pressX = useRef(0)
  const [hovered, setHovered] = useState<DoorId | null>(null)

  const onClick = (e: MouseEvent, id: DoorId) => {
    // detail 0 = synthesized by assistive tech, with no pointer position.
    if (e.detail !== 0 && Math.abs(e.clientX - pressX.current) >= TAP_SLOP) return
    onToggle(id)
  }
  const onKeyDown = (e: KeyboardEvent, id: DoorId) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    onToggle(id)
  }

  const targets = panel.doors
    .filter((door) => !door.onlyWhenClosed || doors[door.onlyWhenClosed] === 'closed')
    .map((door) => {
      const state = doors[door.id]
      const isOpen = state === 'open' || state === 'opening'
      return {
        door,
        shape: isOpen ? door.open : door.closed,
        label: isOpen ? door.closeLabel : door.openLabel,
        available: isAvailable(door, doors),
      }
    })

  return (
    <div className="absolute inset-0">
      <svg viewBox={`0 0 ${panel.width} ${panel.height}`} className="pointer-events-none absolute inset-0 h-full w-full">
        {targets.map(({ door, shape, label, available }) => (
          <polygon
            key={door.id}
            data-door={door.id}
            points={shape.points}
            role="button"
            tabIndex={0}
            aria-label={label}
            aria-disabled={!available}
            vectorEffect="non-scaling-stroke"
            strokeWidth={1}
            strokeLinejoin="round"
            className={clsx(
              'fill-transparent stroke-transparent outline-none transition-[stroke,fill] duration-300 focus-visible:stroke-[#ffaa01]',
              available && 'pointer-events-auto cursor-pointer hover:fill-[#ffaa01]/[0.03] hover:stroke-[#ffaa01]/40',
            )}
            onPointerDown={(e) => {
              pressX.current = e.clientX
            }}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setHovered(door.id)
            }}
            onPointerLeave={() => setHovered(null)}
            onFocus={(e) => {
              if (e.currentTarget.matches(':focus-visible')) setHovered(door.id)
            }}
            onBlur={() => setHovered(null)}
            onClick={(e) => onClick(e, door.id)}
            onKeyDown={(e) => onKeyDown(e, door.id)}
          />
        ))}
      </svg>

      <AnimatePresence>
        {targets
          .filter((t) => t.available)
          .map(({ door, shape, label }) => (
            <motion.div
              key={`${door.id}-${label}`}
              aria-hidden="true"
              className="pointer-events-none absolute"
              style={{ left: `${(shape.dot[0] / panel.width) * 100}%`, top: `${(shape.dot[1] / panel.height) * 100}%` }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              transition={{ duration: 0.5, ease: EASE_TECH }}
            >
              <span className="absolute -left-[3px] -top-[3px] h-1.5 w-1.5 animate-ping rounded-full bg-[#ffaa01]/70 [animation-duration:2.8s]" />
              <span className="absolute -left-[2.5px] -top-[2.5px] h-[5px] w-[5px] rounded-full bg-[#ffaa01] shadow-[0_0_6px_rgba(255,170,1,0.7)]" />
              <span
                className={clsx(
                  'absolute bottom-3 whitespace-nowrap rounded-sm border border-[#ffaa01]/30 bg-[#090e1b]/90 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-[#ffd47d] transition-opacity duration-200',
                  TIP_ALIGN[shape.tip],
                  hovered === door.id ? 'opacity-100' : 'opacity-0',
                )}
              >
                {label}
              </span>
            </motion.div>
          ))}
      </AnimatePresence>
    </div>
  )
}
