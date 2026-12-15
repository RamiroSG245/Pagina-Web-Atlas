import { motion } from 'framer-motion'
import { projects } from '../../data/projects'
import { usePrecisionGrid } from '../../hooks/usePrecisionGrid'
import { fadeUp, fadeIn, staggerContainer } from '../../lib/animations'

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

        {/* Grid */}
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-60px' }}
          className="-mx-5 px-5 flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-5 no-scrollbar pb-2 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:gap-6 lg:gap-8 sm:overflow-visible"
        >
          {projects.map((project) => (
            <motion.div
              key={project.title}
              variants={fadeUp}
              className="group relative shrink-0 w-[82%] snap-start sm:w-auto bg-surface-container-low overflow-hidden rounded-lg border border-outline-variant/10"
            >
              <div className="aspect-[4/3.2] overflow-hidden">
                <div
                  role="img"
                  aria-label={project.alt}
                  className="w-full h-full transition-[background-size] duration-700 opacity-60 [background-size:100%] group-hover:[background-size:115%]"
                  style={{
                    backgroundImage: `url(${project.image})`,
                    backgroundPosition: project.imagePosition ?? 'center',
                  }}
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
              <div className="absolute bottom-0 left-0 p-5 sm:p-8 w-full">
                <span className="text-secondary font-bold text-xs tracking-widest uppercase mb-2 block">
                  {project.client}
                </span>
                <h3 className="font-headline text-xl font-bold text-on-surface group-hover:text-primary transition-colors">
                  {project.title}
                </h3>
              </div>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
