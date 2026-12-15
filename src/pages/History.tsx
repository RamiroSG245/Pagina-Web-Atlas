import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Download, X } from 'lucide-react'
import Footer from '../components/layout/Footer'
import GridBeamBackground from '../components/history/GridBeamBackground'
import HistoryTimeline from '../components/history/HistoryTimeline'
import StatCounter from '../components/ui/StatCounter'
import { companyStats } from '../data/stats'
import {
  groupByYear,
  historyProjects,
  specialties,
  type HistoryProject,
  type Specialty,
} from '../data/history'
import { fadeUp, heroStagger, microTransition } from '../lib/animations'

type Filter =
  | { kind: 'all' }
  | { kind: 'specialty'; value: Specialty }
  | { kind: 'tech'; value: string }
  | { kind: 'client'; value: string }

const ALL: Filter = { kind: 'all' }

function matches(p: HistoryProject, f: Filter) {
  switch (f.kind) {
    case 'all':
      return true
    case 'specialty':
      return p.specialty === f.value
    case 'tech':
      return p.tech.includes(f.value)
    case 'client':
      return p.client === f.value
  }
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <motion.button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      whileTap={{ scale: 0.97 }}
      transition={microTransition}
      className={`relative shrink-0 whitespace-nowrap px-4 py-2.5 rounded-sm text-sm font-bold border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        active
          ? 'border-primary text-on-primary-container'
          : 'border-white/10 text-on-surface-variant hover:text-on-surface hover:border-white/25'
      }`}
    >
      {active && (
        <motion.span
          layoutId="history-filter-active"
          transition={microTransition}
          className="absolute inset-0 rounded-[1px] bg-primary"
          aria-hidden="true"
        />
      )}
      <span className="relative inline-flex items-center gap-1.5">{children}</span>
    </motion.button>
  )
}

export default function History() {
  const [filter, setFilter] = useState<Filter>(ALL)
  const filtersRef = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    window.scrollTo(0, 0)
    const previous = document.title
    document.title = 'Historial de proyectos · ATLAS Tecnologías'
    return () => {
      document.title = previous
    }
  }, [])

  const groups = useMemo(() => groupByYear(historyProjects.filter((p) => matches(p, filter))), [filter])
  const matchCount = useMemo(() => groups.reduce((n, g) => n + g.projects.length, 0), [groups])

  /** Filters from inside the timeline jump back to the filter bar so the result is visible. */
  const applyFromCard = (next: Filter) => {
    const same = filter.kind === next.kind && 'value' in filter && 'value' in next && filter.value === next.value
    setFilter(same ? ALL : next)
    filtersRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }

  const actions = {
    activeTech: filter.kind === 'tech' ? filter.value : undefined,
    onTechSelect: (tech: string) => applyFromCard({ kind: 'tech', value: tech }),
    onClientSelect: (client: string) => applyFromCard({ kind: 'client', value: client }),
  }

  const counts = useMemo(() => {
    const map = new Map<Specialty, number>()
    for (const p of historyProjects) map.set(p.specialty, (map.get(p.specialty) ?? 0) + 1)
    return map
  }, [])

  return (
    <>
      <header className="fixed top-0 w-full z-50 h-20 bg-surface/90 backdrop-blur-xl border-b border-outline-variant/10">
        <div className="max-w-7xl mx-auto px-6 h-full flex items-center justify-between gap-6">
          <Link to="/" aria-label="ATLAS Tecnologías, volver al inicio" className="hover:opacity-80 transition-opacity">
            <img src="/images/logo/AtlasNegroTransparente.png" alt="" className="h-40 w-auto" />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 py-3 text-sm font-bold uppercase tracking-widest text-on-surface-variant hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Volver al inicio</span>
            <span className="sm:hidden">Inicio</span>
          </Link>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative pt-32 md:pt-44 pb-16 md:pb-24 overflow-hidden">
          {/* Hero-only background: fades out before the filters and timeline. */}
          <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,black_55%,transparent_100%)]">
            <GridBeamBackground />
          </div>
          <div className="absolute -top-40 right-0 h-96 w-96 rounded-full bg-primary/10 blur-3xl pointer-events-none" aria-hidden="true" />

          <motion.div
            variants={heroStagger}
            initial="hidden"
            animate="visible"
            className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8"
          >
            <motion.span
              variants={fadeUp}
              className="inline-flex items-center gap-2 text-primary font-bold tracking-widest uppercase text-xs mb-6"
            >
              <span className="w-8 h-[1px] bg-primary" />
              Automatización · Telemetría · Control de procesos
            </motion.span>
            <motion.h1
              variants={fadeUp}
              className="font-headline text-5xl md:text-7xl font-bold text-on-surface tracking-tighter"
            >
              Historial de <span className="gradient-text">proyectos</span>
            </motion.h1>
            <motion.p variants={fadeUp} className="mt-6 text-lg text-on-surface-variant max-w-2xl">
              Soluciones tecnológicas para Oil &amp; Gas: ingeniería, tableros, programación, puesta en
              marcha y servicios de campo, ejecutados para las principales operadoras y empresas de
              servicios de la Patagonia.
            </motion.p>
            <motion.div variants={fadeUp} className="mt-8">
              <a
                href="/docs/atlas-tecnologias-historial-de-proyectos-2019-2026.pdf"
                download
                className="group w-full sm:w-auto justify-center inline-flex items-center gap-3 px-8 py-4 border border-primary text-primary font-black uppercase tracking-widest text-sm rounded-sm transition-colors hover:bg-primary hover:text-on-primary-container focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
              >
                <Download className="w-5 h-5 transition-transform group-hover:translate-y-0.5" aria-hidden="true" />
                Descargar historial completo
                <span className="font-bold opacity-70 normal-case tracking-normal">(PDF, 1,8 MB)</span>
              </a>
            </motion.div>

            <motion.div
              variants={fadeUp}
              className="mt-12 md:mt-16 pt-8 md:pt-10 border-t border-outline-variant/30 grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8"
            >
              <StatCounter value={companyStats.projects} prefix="+" label="Proyectos ejecutados" />
              <StatCounter value={companyStats.clients} prefix="+" label="Clientes" />
              <StatCounter value={companyStats.trajectoryYears} prefix="+" suffix="años" label="De trayectoria" />
              <StatCounter value={companyStats.provinces} label="Provincias" />
            </motion.div>
          </motion.div>
        </section>

        {/* Filters + timeline */}
        <section className="relative pb-20 md:pb-32" aria-label="Línea de tiempo de proyectos">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <div ref={filtersRef} className="scroll-mt-24 mb-12 md:mb-16">
              <div role="group" aria-label="Filtrar proyectos" className="-mx-5 px-5 flex gap-2 overflow-x-auto no-scrollbar pb-1 sm:mx-0 sm:px-0 sm:pb-0 sm:flex-wrap">
                <FilterChip active={filter.kind === 'all'} onClick={() => setFilter(ALL)}>
                  Todos <span className="opacity-70">{historyProjects.length}</span>
                </FilterChip>
                {(filter.kind === 'tech' || filter.kind === 'client') && (
                  <FilterChip active onClick={() => setFilter(ALL)}>
                    <span className="font-mono text-xs uppercase tracking-wider opacity-80">
                      {filter.kind === 'tech' ? 'Plataforma' : 'Cliente'}
                    </span>
                    {filter.value} <span className="opacity-70">{matchCount}</span>
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="sr-only">(quitar filtro)</span>
                  </FilterChip>
                )}
                {specialties.map((s) => (
                  <FilterChip
                    key={s}
                    active={filter.kind === 'specialty' && filter.value === s}
                    onClick={() => setFilter({ kind: 'specialty', value: s })}
                  >
                    {s} <span className="opacity-70">{counts.get(s) ?? 0}</span>
                  </FilterChip>
                ))}
              </div>
              <p className="mt-4 font-mono text-[11px] uppercase tracking-wider text-on-surface-variant/70" aria-live="polite">
                {matchCount} {matchCount === 1 ? 'proyecto' : 'proyectos'} · Tocá una tecnología o un cliente para filtrar
              </p>
            </div>

            <HistoryTimeline
              key={filter.kind === 'all' ? 'all' : `${filter.kind}:${filter.value}`}
              groups={groups} collapsible={filter.kind === 'all'} actions={actions} />
          </div>
        </section>

        {/* CTA */}
        <section className="pb-16 md:pb-24">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <div className="relative overflow-hidden rounded-xl border border-outline-variant/20 bg-surface-container-low p-6 sm:p-10 md:p-16">
              <div className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-primary/15 blur-3xl pointer-events-none" aria-hidden="true" />
              <p className="text-primary font-bold tracking-widest uppercase text-xs mb-4">
                Hablemos de su próximo proyecto
              </p>
              <h2 className="font-headline text-3xl md:text-5xl font-bold text-on-surface tracking-tighter max-w-3xl">
                Transformamos datos de campo en decisiones confiables.
              </h2>
              <p className="mt-6 text-on-surface-variant text-lg max-w-2xl">
                Desde la ingeniería conceptual hasta la puesta en marcha y el soporte en campo,
                acompañamos cada etapa con un equipo técnico propio.
              </p>
              <a
                href="/#contacto"
                className="group mt-8 md:mt-10 w-full sm:w-auto justify-center inline-flex items-center gap-3 px-8 sm:px-10 py-4 sm:py-5 bg-primary-container text-on-primary-container font-black uppercase tracking-widest rounded-sm transition-all hover:shadow-[0_0_30px_rgba(255,170,1,0.4)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
              >
                Contactar
                <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  )
}
