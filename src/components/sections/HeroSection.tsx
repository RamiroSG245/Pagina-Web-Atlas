import { useState, useEffect } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import { useParticleCanvas } from '../../hooks/useParticleCanvas'
import { fadeUp, slideFromRight, heroStagger } from '../../lib/animations'
import HmiPanel from '../hero/HmiPanel'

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
  const canvasRef = useParticleCanvas()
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
      className="relative min-h-screen lg:min-h-[1024px] flex items-start pt-50 overflow-hidden bg-surface-container-lowest"
    >
      {/* Particle canvas — parallax */}
      <motion.div className="absolute inset-x-0 top-0 bottom-[-80px] z-0" style={{ y: parallaxY }}>
        <canvas ref={canvasRef} aria-hidden="true" width={1600} height={900} className="absolute top-0 left-0 w-full h-full pointer-events-none" />
        <div className="absolute inset-0 bg-surface-container-lowest/40 pointer-events-none" />
      </motion.div>

      <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 md:px-8 grid lg:grid-cols-12 gap-12 items-center">
        {/* Left content — staggered entry */}
        <motion.div
          className="lg:col-span-7"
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
            className="font-headline text-5xl sm:text-4xl md:text-6xl lg:text-7xl xl:text-8xl font-black leading-[0.9] tracking-tighter mb-8 text-white"
          >
            Ingeniería y <br />
            <span className="text-primary" style={{ fontFamily: "'Zen Dots'", letterSpacing: '-0.001em', lineHeight: '1em', fontSize: '0.75em', fontWeight: 400 }}>Automatización <br />
            </span>que Transforma
          </motion.h1>

          <motion.p
            variants={fadeUp}
            className="text-on-surface-variant text-base sm:text-lg md:text-xl max-w-2xl mb-12 leading-relaxed font-light"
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

        {/* Right panel — slide in from right */}
        <motion.div
          className="lg:col-span-5 relative hidden lg:block"
          variants={slideFromRight}
          initial="hidden"
          animate="visible"
          transition={{ delay: 0.5, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        >
          <HmiPanel />
        </motion.div>
      </div>
    </section>
  )
}
