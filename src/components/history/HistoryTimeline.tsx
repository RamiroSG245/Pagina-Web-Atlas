import { useRef, useState } from 'react'
import { motion, useScroll, useSpring } from 'framer-motion'
import { ChevronDown, MapPin } from 'lucide-react'
import { clientLogos, type HistoryProject, type YearGroup } from '../../data/history'
import { fadeUp } from '../../lib/animations'

function ProjectCard({ project }: { project: HistoryProject }) {
  const logo = clientLogos[project.client]

  return (
    <motion.article
      variants={fadeUp}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: '-40px' }}
      className={`relative bg-surface-container-low border border-outline-variant/20 rounded-lg p-4 sm:p-6 transition-colors hover:border-primary/40 ${
        project.featured ? 'border-t-2 border-t-primary' : ''
      }`}
    >
      <header className="flex items-center gap-3 sm:gap-4 mb-4">
        <div className="h-12 w-24 sm:h-14 sm:w-28 shrink-0 rounded-md bg-surface-container-high flex items-center justify-center px-2 py-1.5 sm:px-2.5 sm:py-2">
          {logo ? (
            <img src={logo} alt="" loading="lazy" className="h-full w-full object-contain" />
          ) : (
            <span className="text-xs font-black text-on-surface">{project.client.slice(0, 3)}</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-on-surface truncate">{project.client}</p>
          <p className="text-xs uppercase tracking-wider text-on-surface-variant truncate">
            {project.specialty}
          </p>
          {project.featured && (
            <span className="sm:hidden mt-1.5 inline-block text-xs font-bold uppercase tracking-widest text-on-primary-container bg-primary px-2 py-0.5 rounded-sm">
              Destacado
            </span>
          )}
        </div>
        {project.featured && (
          <span className="hidden sm:inline-block shrink-0 text-xs font-bold uppercase tracking-widest text-on-primary-container bg-primary px-2 py-1 rounded-sm">
            Destacado
          </span>
        )}
      </header>

      <h3 className="font-headline text-lg font-bold text-on-surface leading-snug">
        {project.title}
        {project.yearLabel && (
          <span className="ml-2 text-sm font-bold text-secondary tabular-nums">{project.yearLabel}</span>
        )}
      </h3>
      <p className="mt-2 text-on-surface-variant">{project.summary}</p>

      <p className="mt-4 flex items-start gap-1.5 text-sm text-on-surface-variant">
        <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-primary" aria-hidden="true" />
        <span>
          {project.location}
          {project.endClient && <> · Cliente final: {project.endClient}</>}
        </span>
      </p>

      {(project.scope.length > 0 || project.tech.length > 0) && (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Alcance y tecnologías">
          {project.scope.map((s) => (
            <li key={s} className="text-xs px-2.5 py-1 rounded-sm bg-primary/10 text-secondary">
              {s}
            </li>
          ))}
          {project.tech.map((t) => (
            <li
              key={t}
              className="text-xs px-2.5 py-1 rounded-sm bg-surface-container-high text-on-surface-variant"
            >
              {t}
            </li>
          ))}
        </ul>
      )}
    </motion.article>
  )
}

/** Projects shown per year before expanding, when the year has fewer featured ones. */
const MIN_VISIBLE = 2

function YearProjects({
  year,
  projects,
  collapsible,
}: {
  year: number
  projects: HistoryProject[]
  collapsible: boolean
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
      <div id={listId} className="grid grid-cols-1 xl:grid-cols-2 gap-5 content-start">
        {shown.map((project) => (
          <ProjectCard key={`${project.client}-${project.title}-${project.year}`} project={project} />
        ))}
      </div>
      {hiddenCount > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((v) => !v)}
          className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-sm border border-dashed border-outline-variant/50 text-sm font-bold text-on-surface-variant hover:text-primary hover:border-primary/50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {expanded
            ? `Ocultar los proyectos adicionales de ${year}`
            : `Ver ${hiddenCount === 1 ? 'el proyecto adicional' : `los ${hiddenCount} proyectos adicionales`} de ${year}`}
          <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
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
}: {
  groups: YearGroup[]
  collapsible?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 30%', 'end 70%'] })
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30, restDelta: 0.001 })

  return (
    <div ref={ref} className="relative">
      {/* Track + scroll progress beam */}
      <div
        aria-hidden="true"
        className="absolute left-[11px] md:left-[15px] top-2 bottom-0 w-[2px] bg-outline-variant/30 overflow-hidden"
      >
        <motion.div
          style={{ scaleY: progress }}
          className="h-full w-full origin-top bg-gradient-to-b from-primary via-primary to-secondary/40"
        />
      </div>

      {groups.map(({ year, projects }) => (
        <section key={year} aria-labelledby={`year-${year}`} className="relative flex flex-col md:flex-row gap-6 md:gap-10 pb-20 last:pb-0">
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
                <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
                  {projects.length} {projects.length === 1 ? 'proyecto' : 'proyectos'}
                </p>
              </div>
            </div>
          </div>

          <YearProjects year={year} projects={projects} collapsible={collapsible} />
        </section>
      ))}
    </div>
  )
}
