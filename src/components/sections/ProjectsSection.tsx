import { useRef, type PointerEvent } from 'react'
import { motion } from 'framer-motion'
import { projects, type Project } from '../../data/projects'
import { usePrecisionGrid } from '../../hooks/usePrecisionGrid'
import { fadeUp, fadeIn, staggerContainer } from '../../lib/animations'

function ProjectImage({ project, className = '' }: { project: Project; className?: string }) {
  return (
    <div className={`aspect-[4/3.2] overflow-hidden ${className}`}>
      <div
        role="img"
        aria-label={project.alt}
        className="w-full h-full opacity-60 transition-[background-size,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] [background-size:100%] group-hover:[background-size:108%] group-hover:opacity-75"
        style={{
          backgroundImage: `url(${project.image})`,
          backgroundPosition: project.imagePosition ?? 'center',
        }}
      />
    </div>
  )
}

/** Quiet card whose 1px border lights up under the cursor (spotlight). */
function SpotlightProjectCard({ project }: { project: Project }) {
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
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-lg opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: 'radial-gradient(260px circle at var(--x, 50%) var(--y, 0%), rgba(255,170,1,0.45), transparent 60%)' }}
      />
      <article className="relative h-full rounded-[7px] bg-surface-container-low overflow-hidden">
        <ProjectImage project={project} />
        <div className="absolute inset-0 bg-gradient-to-t from-surface-container-low via-surface-container-low/40 to-transparent" />
        <div className="absolute bottom-0 left-0 p-5 sm:p-7 w-full">
          <p className="font-headline text-sm font-bold text-on-surface-variant">{project.client}</p>
          <h3 className="mt-1 font-headline text-xl font-bold text-on-surface leading-snug">{project.title}</h3>
        </div>
      </article>
    </div>
  )
}

export default function ProjectsSection() {
  const canvasRef = usePrecisionGrid()

  return (
    <section
      id="proyectos"
      className="py-20 md:py-32 relative overflow-hidden"
      style={{ backgroundColor: '#090f1c' }}
    >
      {/* Precision grid background */}
      <motion.div
        variants={fadeIn}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true }}
        className="absolute inset-0 z-0 pointer-events-none opacity-40"
      >
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute top-0 left-0 w-full h-full"
        />
      </motion.div>

      <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8">
        {/* Header */}
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-80px' }}
          className="mb-10 md:mb-20 text-center"
        >
          <motion.span
            variants={fadeUp}
            className="inline-flex items-center gap-2 text-primary font-bold tracking-widest uppercase text-xs mb-4"
          >
            <span className="w-8 h-[1px] bg-primary" />
            Casos de Éxito
            <span className="w-8 h-[1px] bg-primary" />
          </motion.span>
          <motion.h2
            variants={fadeUp}
            className="font-headline text-4xl md:text-5xl font-bold text-on-surface tracking-tighter"
          >
            Proyectos Destacados
          </motion.h2>
        </motion.div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-60px' }}
          className="-mx-5 px-5 flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-5 no-scrollbar pb-2 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:gap-6 lg:gap-8 sm:overflow-visible"
        >
          {projects.map((project) => (
            <motion.div key={project.title} variants={fadeUp} className="shrink-0 w-[82%] snap-start sm:w-auto">
              <SpotlightProjectCard project={project} />
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
