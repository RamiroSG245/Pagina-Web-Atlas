import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { motion, useScroll, useSpring } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { clientLogos, type HistoryProject, type YearGroup } from '../../data/history'
import { fadeUp, microTransition } from '../../lib/animations'

export interface CardActions {
  /** Currently active technology filter, if any. */
  activeTech?: string
  onTechSelect: (tech: string) => void
  onClientSelect: (client: string) => void
}

/** Last comma-separated segment of the location, e.g. "…, Comodoro Rivadavia, Chubut" → "Chubut". */
function provinceOf(location: string) {
  const parts = location.split(',')
  return parts[parts.length - 1].trim()
}

const projectKey = (p: HistoryProject) => `${p.client}-${p.title}-${p.year}`

function ClientLogo({ client, size }: { client: string; size: 'sm' | 'md' }) {
  const logo = clientLogos[client]
  const box = size === 'md' ? 'h-11 w-20 sm:h-12 sm:w-24' : 'h-8 w-14'
  return (
    <div className={`${box} shrink-0 rounded bg-surface-container-high flex items-center justify-center px-1.5 py-1`}>
      {logo ? (
        <img src={logo} alt="" loading="lazy" className="h-full w-full object-contain" />
      ) : (
        <span className="font-mono text-[10px] font-bold text-on-surface-variant">{client.slice(0, 3)}</span>
      )}
    </div>
  )
}

function ClientButton({ client, actions, className }: { client: string; actions: CardActions; className: string }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      transition={microTransition}
      onClick={() => actions.onClientSelect(client)}
      title={`Ver todos los proyectos de ${client}`}
      className={`text-left hover:text-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-sm ${className}`}
    >
      {client}
    </motion.button>
  )
}

function TechChips({ tech, actions }: { tech: string[]; actions: CardActions }) {
  if (tech.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Tecnologías (filtrar por plataforma)">
      {tech.map((t) => {
        const active = actions.activeTech === t
        return (
          <li key={t}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={microTransition}
              aria-pressed={active}
              onClick={() => actions.onTechSelect(t)}
              className={`font-mono text-[11px] px-2 py-1 rounded-sm border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                active
                  ? 'border-primary/60 bg-primary/10 text-on-surface'
                  : 'border-white/10 bg-white/[0.03] text-on-surface-variant hover:border-primary/35 hover:text-on-surface'
              }`}
            >
              {t}
            </motion.button>
          </li>
        )
      })}
    </ul>
  )
}

function MetaLine({ project, withSpecialty = true }: { project: HistoryProject; withSpecialty?: boolean }) {
  return (
    <p className="font-mono text-[11px] uppercase tracking-wider text-on-surface-variant/80 tabular-nums">
      {project.yearLabel ?? project.year} · {provinceOf(project.location)}
      {withSpecialty && <> · {project.specialty}</>}
    </p>
  )
}

function FeaturedMark() {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-primary/90">
      <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
      Destacado
    </span>
  )
}

function Location({ project }: { project: HistoryProject }) {
  return (
    <p className="text-sm text-on-surface-variant/80">
      {project.location}
      {project.endClient && <> · Cliente final: {project.endClient}</>}
    </p>
  )
}

/** Quiet card whose 1px border lights up under the cursor (spotlight). */
function SpotlightCard({ project, actions }: { project: HistoryProject; actions: CardActions }) {
  const ref = useRef<HTMLDivElement>(null)
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--x', `${e.clientX - r.left}px`)
    el.style.setProperty('--y', `${e.clientY - r.top}px`)
  }

  return (
    <div ref={ref} onPointerMove={onMove} className="group relative h-full rounded-lg p-px bg-white/[0.07]">
      {/* Border spotlight: only the 1px ring around the inner surface shows it. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-lg opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: 'radial-gradient(260px circle at var(--x, 50%) var(--y, 0%), rgba(255,170,1,0.45), transparent 60%)' }}
      />
      <article className="relative h-full rounded-[7px] bg-surface-container-low p-5 sm:p-6 flex flex-col gap-4 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: 'radial-gradient(360px circle at var(--x, 50%) var(--y, 0%), rgba(255,255,255,0.035), transparent 60%)' }}
        />
        <header className="relative flex items-center gap-4">
          <ClientLogo client={project.client} size="md" />
          <div className="min-w-0 flex-1">
            <ClientButton client={project.client} actions={actions} className="font-headline text-base font-bold text-on-surface" />
            <MetaLine project={project} withSpecialty={false} />
          </div>
          {project.featured && <FeaturedMark />}
        </header>
        <div className="relative">
          <h3 className="font-headline text-xl font-bold text-on-surface leading-snug tracking-tight">{project.title}</h3>
          <p className="mt-2 text-on-surface-variant line-clamp-3">{project.summary}</p>
        </div>
        <div className="relative mt-auto flex flex-col gap-3">
          <Location project={project} />
          <TechChips tech={project.tech} actions={actions} />
        </div>
      </article>
    </div>
  )
}

/** Projects shown per year before expanding, when the year has fewer featured ones. */
const MIN_VISIBLE = 2

function YearProjects({
  year,
  projects,
  collapsible,
  actions,
}: {
  year: number
  projects: HistoryProject[]
  collapsible: boolean
  actions: CardActions
}) {
  const [expanded, setExpanded] = useState(false)
  // Featured projects lead each year (see groupByYear).
  const featuredCount = projects.filter((p) => p.featured).length
  const visibleCount = collapsible
    ? Math.max(featuredCount, Math.min(MIN_VISIBLE, projects.length))
    : projects.length
  const hiddenCount = projects.length - visibleCount
  const shown = expanded ? projects : projects.slice(0, visibleCount)
  const listId = `year-${year}-projects`

  return (
    <div className="flex-1 min-w-0 pl-9 md:pl-0">
      <div id={listId} className="grid grid-cols-1 xl:grid-cols-2 gap-4 content-start">
        {shown.map((project) => (
          <motion.div
            key={projectKey(project)}
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: '-40px' }}
          >
            <SpotlightCard project={project} actions={actions} />
          </motion.div>
        ))}
      </div>
      {hiddenCount > 0 && (
        <motion.button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((v) => !v)}
          whileTap={{ scale: 0.99 }}
          transition={microTransition}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-sm border border-dashed border-white/15 text-sm font-bold text-on-surface-variant hover:text-primary hover:border-primary/40 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {expanded
            ? `Ocultar los proyectos adicionales de ${year}`
            : `Ver ${hiddenCount === 1 ? 'el proyecto adicional' : `los ${hiddenCount} proyectos adicionales`} de ${year}`}
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${expanded ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </motion.button>
      )}
    </div>
  )
}

/**
 * `collapsible`: show only each year's featured projects (at least two) behind a
 * "ver más" button. Pass false when a filter is active so every match is visible.
 */
export default function HistoryTimeline({
  groups,
  collapsible = true,
  actions,
  empty,
}: {
  groups: YearGroup[]
  collapsible?: boolean
  actions: CardActions
  empty?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 30%', 'end 70%'] })
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30, restDelta: 0.001 })

  return (
    <div ref={ref} className="relative">
      {/* Track + scroll progress beam */}
      <div
        aria-hidden="true"
        className="absolute left-[11px] md:left-[15px] top-2 bottom-0 w-[2px] bg-white/10 overflow-hidden"
      >
        <motion.div
          style={{ scaleY: progress }}
          className="h-full w-full origin-top bg-gradient-to-b from-primary via-primary to-secondary/40"
        />
      </div>

      {groups.length === 0 && empty}

      {groups.map(({ year, projects }) => (
        <section
          key={year}
          aria-labelledby={`year-${year}`}
          className="relative flex flex-col md:flex-row gap-6 md:gap-10 pb-20 last:pb-0"
        >
          <div className="md:w-56 shrink-0">
            <div className="md:sticky md:top-28 flex items-center gap-5">
              <span
                aria-hidden="true"
                className="relative z-10 h-6 w-6 md:h-8 md:w-8 shrink-0 rounded-full bg-surface border-2 border-primary flex items-center justify-center"
              >
                <span className="h-2 w-2 md:h-3 md:w-3 rounded-full bg-primary" />
              </span>
              <div>
                <h2 id={`year-${year}`} className="font-headline text-4xl md:text-5xl font-bold text-on-surface tracking-tighter tabular-nums">
                  {year}
                </h2>
                <p className="font-mono text-[11px] uppercase tracking-wider text-on-surface-variant">
                  {projects.length} {projects.length === 1 ? 'proyecto' : 'proyectos'}
                </p>
              </div>
            </div>
          </div>

          <YearProjects year={year} projects={projects} collapsible={collapsible} actions={actions} />
        </section>
      ))}
    </div>
  )
}
