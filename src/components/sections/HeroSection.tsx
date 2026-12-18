import { useState, useEffect } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import { fadeUp, slideFromRight, heroStagger } from '../../lib/animations'
import HeroPanelSwitcher from '../hero/HeroPanelSwitcher'
import HeroBackground from '../hero/HeroBackground'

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
      {/* Engineering grid — parallax */}
      <HeroBackground y={parallaxY} />

      <div className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-8 lg:py-8 short-lg:py-4 grid lg:grid-cols-12 gap-12 items-center">
        {/* Left content — staggered entry */}
        <motion.div
          // Above the panel column: the wider Hot Oil clip bleeds sideways (background only) and must stay under the copy.
          className="relative z-10 lg:col-span-7"
          variants={heroStagger}
          initial="hidden"
          animate="visible"
        >
          <motion.div variants={fadeUp} className="flex items-center gap-4 mb-6 overflow-hidden">
            <span className="w-8 shrink-0 h-[1px] bg-secondary-container" />
            <span className="text-secondary-container text-xs font-black tracking-[0.3em] uppercase">
              TELEMETRÍA • CONTROL • AUTOMATIZACIÓN
            </span>
          </motion.div>

          <motion.h1
            variants={fadeUp}
            className="font-headline text-5xl sm:text-4xl md:text-6xl lg:text-7xl xl:text-8xl font-black leading-[0.9] tracking-tighter mb-8 short-lg:mb-6 short-lg:text-7xl text-white"
          >
            Ingeniería y <br />
            <span className="text-primary" style={{ fontFamily: "'Zen Dots'", letterSpacing: '-0.001em', lineHeight: '1em', fontSize: '0.75em', fontWeight: 400 }}>Automatización <br />
            </span>que Transforma
          </motion.h1>

          <motion.p
            variants={fadeUp}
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

          <motion.div variants={fadeUp} className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch sm:items-start w-full max-w-xs sm:max-w-none">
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

        {/* Right panel: switcher of pre-rendered 3D enclosures + telemetry bar. Below lg it stacks under
            the CTAs; on lg+ the switcher sizes the render so everything fits above the fold. Past 1280 px the column moves
            into the right margin (up to 80 px) to clear the headline. */}
        <motion.div
          className="lg:col-span-5 relative w-full mx-auto mt-8 lg:mt-0 lg:left-[clamp(0px,(100vw-1280px)*0.225,80px)]"
          variants={slideFromRight}
          initial="hidden"
          animate="visible"
          transition={{ delay: 0.5, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        >
          <HeroPanelSwitcher />
        </motion.div>
      </div>
    </section>
  )
}
