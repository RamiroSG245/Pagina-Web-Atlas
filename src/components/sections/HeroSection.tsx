import { lazy, Suspense, useState, useEffect } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import { fadeUp, slideFromRight, heroStagger } from '../../lib/animations'
import HmiPanel from '../hero/HmiPanel'
import HeroBackground from '../hero/HeroBackground'

/** Dev-only A/B: `/?hero=video` swaps the HMI panel for the pre-rendered 3D enclosure.
 *  Gated on DEV so production builds never emit or load the video component. */
const HeroPanelVideo =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('hero') === 'video'
    ? lazy(() => import('../hero/HeroPanelVideo'))
    : null

/** Dev-only background A/B, combinable with `?hero=video`: `?bg=nodes` swaps the grid + pulses
 *  for the node-and-particle network from `main`; `?bg=grid` (or no parameter) keeps the grid. */
const HeroBackgroundNodes =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('bg') === 'nodes'
    ? lazy(() => import('../hero/HeroBackgroundNodes'))
    : null

function scrollToSection(href: string) {
  const el = document.querySelector(href)
  if (!el) return
  const isMobile = window.innerWidth < 768
  const offsets: Record<string, number> = {
    '#contacto': isMobile ? 70 : 80,
    '#proyectos': isMobile ? 80 : -40,
  }
  const offset = offsets[href] ?? 80
  window.scrollTo({ top: (el as HTMLElement).offsetTop - offset, behavior: 'smooth' })
}

export default function HeroSection() {
  const { scrollY } = useScroll()

  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  const parallaxY = useTransform(scrollY, [0, 600], [0, isMobile ? 0 : -80])

  return (
    <section
      id="inicio"
      className="relative min-h-screen lg:min-h-svh flex items-start lg:items-center pt-50 lg:pt-20 overflow-hidden bg-surface-container-lowest"
    >
      {/* Engineering grid + telemetry pulses — parallax */}
      {HeroBackgroundNodes ? (
        <Suspense fallback={null}>
          <HeroBackgroundNodes y={parallaxY} />
        </Suspense>
      ) : (
        <HeroBackground y={parallaxY} />
      )}

      {/* data-hero-obstacle: text the grid pulses route around; data-hero-panel: where they fade (see GridPulses). */}
      <div className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-8 lg:py-8 grid lg:grid-cols-12 gap-12 items-center">
        {/* Left content — staggered entry */}
        <motion.div
          className="lg:col-span-7"
          variants={heroStagger}
          initial="hidden"
          animate="visible"
        >
          <motion.div variants={fadeUp} data-hero-obstacle className="flex items-center gap-4 mb-6 overflow-hidden">
            <span className="w-8 shrink-0 h-[1px] bg-secondary-container" />
            <span className="text-secondary-container text-xs font-black tracking-[0.3em] uppercase">
              TELEMETRÍA • CONTROL • AUTOMATIZACIÓN
            </span>
          </motion.div>

          <motion.h1
            variants={fadeUp}
            data-hero-obstacle
            className="font-headline text-5xl sm:text-4xl md:text-6xl lg:text-7xl xl:text-8xl font-black leading-[0.9] tracking-tighter mb-8 short-lg:mb-6 short-lg:text-7xl text-white"
          >
            Ingeniería y <br />
            <span className="text-primary" style={{ fontFamily: "'Zen Dots'", letterSpacing: '-0.001em', lineHeight: '1em', fontSize: '0.75em', fontWeight: 400 }}>Automatización <br />
            </span>que Transforma
          </motion.h1>

          <motion.p
            variants={fadeUp}
            data-hero-obstacle
            className="text-on-surface-variant text-base sm:text-lg md:text-xl max-w-2xl mb-12 short-lg:mb-8 leading-relaxed font-light"
          >
            Soluciones integrales para la {' '}
            <span className="text-on-surface font-medium">
              AUTOMATIZACIÓN
            </span>
            {' '}y{' '}
            <span className="text-on-surface font-medium">
              CONTROL
            </span> de procesos para la industria energética
          </motion.p>

          <motion.div variants={fadeUp} data-hero-obstacle className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch sm:items-start w-full max-w-xs sm:max-w-none">
            <a
              href="#contacto"
              onClick={(e) => { e.preventDefault(); scrollToSection('#contacto') }}
              className="text-center font-black uppercase tracking-widest rounded-sm btn-press px-6 py-3.5 sm:px-10 sm:py-5 text-sm sm:text-base leading-6 border border-primary-container bg-primary-container text-on-primary-container"
            >
              Comenzar Proyecto
            </a>
            <a
              href="#proyectos"
              onClick={(e) => { e.preventDefault(); scrollToSection('#proyectos') }}
              className="font-black uppercase tracking-widest rounded-sm btn-press px-6 py-3.5 sm:px-10 sm:py-5 text-sm sm:text-base leading-6 border border-outline-variant text-on-surface hover:bg-white/5 flex items-center justify-center gap-3"
            >
              Portafolio{' '}
              <span className="material-symbols-outlined btn-arrow text-xl leading-6">
                arrow_outward
              </span>
            </a>
          </motion.div>
        </motion.div>

        {/* Right panel — slide in from right */}
        <motion.div
          // The 3D panel also shows below lg, stacked under the CTAs; the default HMI panel keeps
          // its desktop-only layout.
          className={
            HeroPanelVideo
              ? // On lg+ the 4:5 panel never grows taller than the viewport minus navbar and padding.
                'lg:col-span-5 relative w-full max-w-[420px] mx-auto mt-8 lg:mt-0 lg:max-w-[min(100%,calc((100svh-9rem)*0.8))]'
              : 'lg:col-span-5 relative hidden lg:block'
          }
          data-hero-panel
          variants={slideFromRight}
          initial="hidden"
          animate="visible"
          transition={{ delay: 0.5, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        >
          {HeroPanelVideo ? (
            <Suspense fallback={null}>
              {/* Dev-only A/B for the HUD trend: /?hero=video&sparkline=0 hides it. */}
              <HeroPanelVideo showSparkline={new URLSearchParams(window.location.search).get('sparkline') !== '0'} />
            </Suspense>
          ) : (
            <HmiPanel />
          )}
        </motion.div>
      </div>
    </section>
  )
}
