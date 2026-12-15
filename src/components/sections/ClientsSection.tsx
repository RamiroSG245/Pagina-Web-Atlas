import { useRef, useState, type CSSProperties } from 'react'
import { motion, useMotionValue, useAnimationFrame } from 'framer-motion'
import { clients, type Client } from '../../data/clients'
import { fadeUp } from '../../lib/animations'

/**
 * Optical sizing: every logo gets roughly the same visual area, so wide
 * wordmarks render shorter and compact marks render taller, capped so no
 * logo dominates the row. Values are desktop pixels; mobile scales them down.
 */
const LOGO_AREA = 7600
const LOGO_MAX_HEIGHT = 60

function logoHeight({ width, height }: Client) {
  const ratio = width / height
  return Math.round(Math.min(LOGO_MAX_HEIGHT, Math.sqrt(LOGO_AREA / ratio)))
}

function ClientMarquee() {
  const trackRef = useRef<HTMLUListElement>(null)
  const x = useMotionValue(0)
  const isDragging = useRef(false)
  const [dragging, setDragging] = useState(false)
  const dragStartX = useRef(0)
  const dragStartXValue = useRef(0)

  const items = [...clients, ...clients]

  useAnimationFrame((_, delta) => {
    if (isDragging.current || !trackRef.current) return
    const halfWidth = trackRef.current.scrollWidth / 2
    if (halfWidth === 0) return
    const speed = halfWidth / 60000
    let next = x.get() - delta * speed
    if (next <= -halfWidth) next += halfWidth
    x.set(next)
  })

  function onPointerDown(e: React.PointerEvent) {
    isDragging.current = true
    setDragging(true)
    dragStartX.current = e.clientX
    dragStartXValue.current = x.get()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!isDragging.current) return
    x.set(dragStartXValue.current + (e.clientX - dragStartX.current))
  }

  function onPointerUp() {
    if (!isDragging.current) return
    isDragging.current = false
    setDragging(false)
    // Normalize x to [-halfWidth, 0) so auto-scroll resumes seamlessly
    if (trackRef.current) {
      const halfWidth = trackRef.current.scrollWidth / 2
      let cur = x.get() % halfWidth
      if (cur > 0) cur -= halfWidth
      x.set(cur)
    }
  }

  return (
    <div
      className={`overflow-hidden select-none touch-pan-y [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)] ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <motion.ul
        ref={trackRef}
        style={{ x }}
        className="flex gap-12 md:gap-20 items-center h-16 md:h-20 w-max"
      >
        {items.map((client, i) => (
          <li
            key={`${client.name}-${i}`}
            aria-hidden={i >= clients.length}
            className="flex-shrink-0 flex items-center"
          >
            <img
              src={client.logo}
              alt={client.name}
              width={client.width}
              height={client.height}
              style={{ '--logo-h': `${logoHeight(client)}px` } as CSSProperties}
              className="w-auto h-[calc(var(--logo-h)*0.75)] md:h-[var(--logo-h)] opacity-90 transition-opacity duration-300 hover:opacity-100"
              loading="lazy"
              draggable={false}
            />
          </li>
        ))}
      </motion.ul>
    </div>
  )
}

export default function ClientsSection() {
  return (
    <section
      aria-labelledby="clients-heading"
      className="pt-10 pb-12 md:pt-14 md:pb-16 overflow-hidden bg-surface-container-lowest"
    >
      <motion.p
        id="clients-heading"
        variants={fadeUp}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true }}
        className="px-5 mb-6 md:mb-8 text-center text-sm md:text-base text-on-surface-variant"
      >
        Empresas que confían en nosotros
      </motion.p>

      <ClientMarquee />
    </section>
  )
}
