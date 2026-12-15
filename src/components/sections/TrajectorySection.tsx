import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion, type Variants } from 'framer-motion'
import { Link } from 'react-router-dom'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import RollingNumber from '../ui/RollingNumber'
import { groupByYear, historyProjects } from '../../data/history'
import { companyStats } from '../../data/stats'
import { fadeUp, staggerContainer } from '../../lib/animations'

/** Mechanical ease: fast attack, no overshoot. */
const EASE_MECH = [0.16, 1, 0.3, 1] as const

const years = groupByYear(historyProjects).reverse()
const firstYear = years[0].year
const lastYear = years[years.length - 1].year
const totalProjects = years.reduce((sum, y) => sum + y.projects.length, 0)
const maxCount = Math.max(...years.map((y) => y.projects.length))

/** Reference scale: steps of 5 up to the first multiple of 5 above the max. */
const SCALE_STEP = 5
const scaleMax = Math.ceil(maxCount / SCALE_STEP) * SCALE_STEP
const ticks = Array.from({ length: scaleMax / SCALE_STEP + 1 }, (_, i) => i * SCALE_STEP)

const pct = (value: number) => `${(value / scaleMax) * 100}%`

const chartVariants: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.04 } },
}

const barVariants: Variants = {
  hidden: { scaleY: 0 },
  visible: { scaleY: 1, transition: { duration: 0.7, ease: EASE_MECH } },
}

interface KpiProps {
  value: ReactNode
  srValue: string
  label: string
}

/** Same type scale as the site's StatCounter. */
function Kpi({ value, srValue, label }: KpiProps) {
  return (
    <div className="bg-surface p-5 sm:p-6 text-left">
      <p className="font-headline text-4xl md:text-5xl font-bold text-on-surface tracking-tighter tabular-nums leading-none">
        <span aria-hidden="true">{value}</span>
        <span className="sr-only">{srValue}</span>
      </p>
      <p className="mt-3 text-xs font-bold uppercase tracking-widest text-on-surface-variant">{label}</p>
    </div>
  )
}

export default function TrajectorySection() {
  const reduceMotion = useReducedMotion()
  const [activeYear, setActiveYear] = useState(lastYear)

  const activeIndex = years.findIndex((y) => y.year === activeYear)
  const active = years[activeIndex]
  const highlight = active.projects[0]

  const step = (delta: number) => {
    const next = (activeIndex + delta + years.length) % years.length
    setActiveYear(years[next].year)
  }

  return (
    <section id="trayectoria" className="py-20 md:py-32 relative overflow-hidden bg-surface">
      <div className="absolute inset-0 micro-grid opacity-40 pointer-events-none" aria-hidden="true" />

      <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8">
        {/* Header + KPIs */}
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.25 }}
          className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-end mb-12 md:mb-16"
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

          <motion.div
            variants={fadeUp}
            className="grid grid-cols-2 gap-px bg-outline-variant/50 border border-outline-variant/50"
          >
            <Kpi
              value={<RollingNumber value={totalProjects} />}
              srValue={String(totalProjects)}
              label="Proyectos ejecutados"
            />
            <Kpi
              value={<>+<RollingNumber value={companyStats.clients} /></>}
              srValue={`+${companyStats.clients}`}
              label="Clientes"
            />
            <Kpi
              value={<span className="text-3xl md:text-4xl">{firstYear}—{lastYear}</span>}
              srValue={`${firstYear} a ${lastYear}`}
              label="Operación continua"
            />
            <Kpi
              value={<RollingNumber value={companyStats.provinces} />}
              srValue={String(companyStats.provinces)}
              label="Provincias"
            />
          </motion.div>
        </motion.div>

        {/* Instrument panel: chart + detail strip share one frame */}
        <div className="border border-outline-variant/50 bg-surface">
          <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
            <defs>
              <pattern id="trajectory-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke="var(--color-primary)" strokeWidth="1.25" strokeOpacity="0.7" />
              </pattern>
            </defs>
          </svg>

          <div className="flex px-3 sm:px-6 pt-10 sm:pt-12 pb-3">
            {/* Y axis */}
            <div className="relative w-7 sm:w-9 shrink-0 h-52 sm:h-64" aria-hidden="true">
              {ticks.map((t) => (
                <span
                  key={t}
                  className="absolute right-2 translate-y-1/2 font-mono font-bold tabular-nums text-[10px] text-outline leading-none"
                  style={{ bottom: pct(t) }}
                >
                  {t}
                </span>
              ))}
            </div>

            <div className="flex-1 min-w-0">
              {/* Plot */}
              <div className="relative h-52 sm:h-64 border-l border-b border-outline-variant/70">
                {ticks.slice(1).map((t) => (
                  <div
                    key={t}
                    className="absolute inset-x-0 h-px bg-outline-variant/30"
                    style={{ bottom: pct(t) }}
                    aria-hidden="true"
                  />
                ))}

                <motion.div
                  role="group"
                  aria-label="Proyectos por año. Seleccioná un año para ver su hito."
                  variants={chartVariants}
                  initial={reduceMotion ? false : 'hidden'}
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.25 }}
                  className="absolute inset-0 grid grid-cols-8"
                >
                  {years.map(({ year, projects }) => {
                    const isActive = year === activeYear
                    const count = projects.length
                    return (
                      <button
                        key={year}
                        type="button"
                        aria-pressed={isActive}
                        aria-label={`${year}: ${count} proyectos`}
                        onMouseEnter={() => setActiveYear(year)}
                        onFocus={() => setActiveYear(year)}
                        onClick={() => setActiveYear(year)}
                        className="group relative h-full cursor-pointer focus-visible:outline-none"
                      >
                        {/* Vertical guide */}
                        <span
                          aria-hidden="true"
                          className={`absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-primary/40 transition-opacity duration-200 ${
                            isActive ? 'opacity-100' : 'opacity-0'
                          }`}
                        />
                        <span
                          aria-hidden="true"
                          className={`absolute inset-x-[18%] sm:inset-x-[24%] bottom-0 transition-opacity duration-200 ${
                            isActive ? 'opacity-100' : 'opacity-40 group-hover:opacity-70'
                          }`}
                          style={{ height: pct(count) }}
                        >
                          <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 font-headline font-bold tabular-nums text-sm sm:text-base text-on-surface leading-none">
                            {count}
                          </span>
                          <motion.span
                            variants={barVariants}
                            className={`absolute inset-0 origin-bottom rounded-[2px] border border-primary overflow-hidden ${
                              isActive ? 'bg-primary' : 'bg-surface'
                            }`}
                          >
                            {!isActive && (
                              <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
                                <rect width="100%" height="100%" fill="url(#trajectory-hatch)" />
                              </svg>
                            )}
                          </motion.span>
                        </span>
                        <span className="pointer-events-none absolute inset-0 group-focus-visible:outline-2 group-focus-visible:outline-primary group-focus-visible:-outline-offset-2" />
                      </button>
                    )
                  })}
                </motion.div>
              </div>

              {/* X axis */}
              <div className="grid grid-cols-8 pt-2 sm:pt-3" aria-hidden="true">
                {years.map(({ year }) => (
                  <span
                    key={year}
                    className={`text-center font-headline font-bold tabular-nums text-xs sm:text-base transition-colors duration-200 ${
                      year === activeYear ? 'text-primary' : 'text-secondary/60'
                    }`}
                  >
                    {year}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Active milestone strip */}
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] gap-px bg-outline-variant/50 border-t border-outline-variant/50">
            <div className="bg-surface p-4 sm:p-5 flex md:flex-col items-center md:items-start justify-between gap-4">
              <p className="font-mono font-bold tabular-nums text-xs uppercase tracking-[0.16em] text-on-surface-variant">
                <span className="text-primary">{activeYear}</span>
                <span className="text-outline"> // </span>
                {active.projects.length} proyectos
              </p>
              <div className="flex">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Año anterior"
                  className="size-10 grid place-items-center border border-outline-variant/60 text-on-surface-variant hover:text-primary hover:border-primary active:scale-[0.96] transition-colors focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Año siguiente"
                  className="size-10 -ml-px grid place-items-center border border-outline-variant/60 text-on-surface-variant hover:text-primary hover:border-primary active:scale-[0.96] transition-colors focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="bg-surface p-4 sm:p-5 min-h-[8.5rem] overflow-hidden" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeYear}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18, ease: EASE_MECH }}
                >
                  <p className="font-headline text-xl font-bold text-on-surface tracking-tight">
                    {highlight.client}
                  </p>
                  <p className="mt-1 font-headline text-sm sm:text-base font-bold text-secondary">{highlight.title}</p>
                  <p className="mt-2 text-sm text-on-surface-variant leading-relaxed line-clamp-3">
                    {highlight.summary}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            <Link
              to="/historial"
              className="group bg-primary-container text-on-primary-container flex items-center justify-center gap-3 px-6 py-5 md:px-8 rounded-none text-sm sm:text-base font-black uppercase tracking-wider sm:tracking-widest active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-on-primary-container"
            >
              Ver historial completo
              <ArrowRight
                className="size-5 transition-transform duration-200 ease-out group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
