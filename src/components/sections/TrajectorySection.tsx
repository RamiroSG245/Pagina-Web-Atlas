import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import StatCounter from '../ui/StatCounter'
import { groupByYear, historyProjects } from '../../data/history'
import { companyStats } from '../../data/stats'
import { fadeUp, staggerContainer } from '../../lib/animations'

const years = groupByYear(historyProjects).reverse()
const maxCount = Math.max(...years.map((y) => y.projects.length))

export default function TrajectorySection() {
  return (
    <section id="trayectoria" className="py-20 md:py-32 relative overflow-hidden bg-surface">
      <div className="absolute inset-0 micro-grid opacity-40 pointer-events-none" aria-hidden="true" />

      <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8">
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-80px' }}
          className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-end mb-14 md:mb-20"
        >
          <div>
            <motion.span
              variants={fadeUp}
              className="inline-flex items-center gap-2 text-primary font-bold tracking-widest uppercase text-xs mb-4"
            >
              <span className="w-8 h-[1px] bg-primary" />
              Trayectoria 2019–2026
            </motion.span>
            <motion.h2
              variants={fadeUp}
              className="font-headline text-4xl md:text-5xl font-bold text-on-surface tracking-tighter"
            >
              Ocho años de proyectos en la Patagonia
            </motion.h2>
            <motion.p variants={fadeUp} className="mt-6 text-on-surface-variant text-base sm:text-lg max-w-xl">
              Ingeniería, tableros, programación y puesta en marcha para las principales
              operadoras y empresas de servicios de Oil &amp; Gas.
            </motion.p>
          </div>

          <motion.div variants={fadeUp} className="grid grid-cols-2 gap-6 sm:gap-8">
            <StatCounter value={companyStats.projects} prefix="+" label="Proyectos ejecutados" />
            <StatCounter value={companyStats.clients} prefix="+" label="Clientes" />
            <StatCounter value={companyStats.trajectoryYears} prefix="+" suffix="años" label="De trayectoria" />
            <StatCounter value={companyStats.provinces} label="Provincias" />
          </motion.div>
        </motion.div>

        {/* Projects per year */}
        <motion.ol
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-60px' }}
          aria-label="Proyectos por año"
          className="grid grid-cols-8 gap-x-1.5 sm:gap-x-3 border-b border-outline-variant/30"
        >
          {years.map(({ year, projects }) => {
            const highlight = projects[0]
            return (
              <motion.li key={year} variants={fadeUp} className="flex flex-col">
                <div className="h-28 sm:h-40 flex items-end">
                  <motion.div
                    initial={{ scaleY: 0 }}
                    whileInView={{ scaleY: 1 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                    style={{ height: `${(projects.length / maxCount) * 100}%` }}
                    className="w-full origin-bottom bg-gradient-to-t from-primary/5 to-primary/35 border-t-2 border-primary relative"
                  >
                    <span className="absolute -top-6 sm:-top-8 left-1/2 -translate-x-1/2 text-sm sm:text-base font-headline font-bold text-on-surface">
                      {projects.length}
                    </span>
                  </motion.div>
                </div>
                <span className="mt-2 sm:mt-3 mb-3 md:mb-0 text-xs sm:text-base font-headline font-bold text-secondary tabular-nums text-center sm:text-left">
                  {year}
                  <span className="sr-only">: {projects.length} proyectos</span>
                </span>
                <span className="hidden md:block mt-1 mb-6 text-xs text-on-surface-variant leading-snug">
                  {highlight.client} · {highlight.title}
                </span>
              </motion.li>
            )
          })}
        </motion.ol>

        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          className="mt-10 md:mt-14 flex justify-center"
        >
          <Link
            to="/historial"
            className="group w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 sm:px-10 py-4 sm:py-5 text-sm sm:text-base bg-primary-container text-on-primary-container font-black uppercase tracking-wider sm:tracking-widest rounded-sm btn-press focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          >
            Ver historial completo
            <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </motion.div>
      </div>
    </section>
  )
}
