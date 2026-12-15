import { useState } from 'react'
import { motion, AnimatePresence, useScroll, useMotionValueEvent } from 'framer-motion'
import { Home, Users, Cpu, Briefcase, Mail } from 'lucide-react'
import { LimelightNav } from '../ui/LimelightNav'
import { fadeUp, staggerContainer } from '../../lib/animations'

const navLinks = [
  { label: 'Inicio', href: '#inicio' },
  { label: 'Nosotros', href: '#nosotros' },
  { label: 'Servicios', href: '#servicios' },
  { label: 'Proyectos', href: '#proyectos' },
  { label: 'Contacto', href: '#contacto' },
]

const desktopNavItems = [
  { id: 'inicio',    icon: <Home />,     label: 'Inicio',    href: '#inicio' },
  { id: 'nosotros',  icon: <Users />,    label: 'Nosotros',  href: '#nosotros' },
  { id: 'servicios', icon: <Cpu />,      label: 'Servicios', href: '#servicios' },
  { id: 'proyectos', icon: <Briefcase />, label: 'Proyectos', href: '#proyectos' },
  { id: 'contacto',  icon: <Mail />,     label: 'Contacto',  href: '#contacto' },
]

const desktopOffsets: Record<string, number> = {
  '#inicio': 80,
  '#nosotros': 140,
  '#servicios': -10,
  '#proyectos': -40,
  '#contacto': 80,
}

const mobileOffsets: Record<string, number> = {
  '#inicio': 80,
  '#nosotros': 60,
  '#servicios': 0,
  '#proyectos': 80,
  '#contacto': 70,
}

function scrollToSection(href: string, onClose?: () => void): void {
  const el = document.querySelector(href)
  if (!el) return
  const isMobile = window.innerWidth < 768
  const offsets = isMobile ? mobileOffsets : desktopOffsets
  const offset = offsets[href] ?? 80
  window.scrollTo({ top: (el as HTMLElement).offsetTop - offset, behavior: 'smooth' })
  onClose?.()
}

function handleNavClick(
  e: React.MouseEvent<HTMLAnchorElement>,
  href: string,
  onClose?: () => void,
): void {
  e.preventDefault()
  scrollToSection(href, onClose)
}

export default function NavBar() {
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const { scrollY } = useScroll()

  useMotionValueEvent(scrollY, 'change', (y) => {
    setScrolled(y > 30)

    // Scroll-spy: the active item is the nav section closest above 40% of the
    // viewport. Nav order differs from page order, so compare positions.
    // Sections outside the nav keep the previous item highlighted.
    const probe = y + window.innerHeight * 0.4
    let next = 0
    let bestTop = -Infinity
    desktopNavItems.forEach((item, index) => {
      const el = document.getElementById(item.id)
      if (el && el.offsetTop <= probe && el.offsetTop > bestTop) {
        bestTop = el.offsetTop
        next = index
      }
    })
    setActiveIndex(next)
  })

  return (
    <motion.nav
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className={`fixed top-0 w-full z-50 h-20 border-b transition-all duration-500 ${
        scrolled || menuOpen
          ? 'bg-surface/90 backdrop-blur-xl border-outline-variant/10'
          : 'bg-transparent backdrop-blur-none border-transparent'
      }`}
    >
       <div className="flex items-center gap-12 max-w-7xl mx-auto px-6 h-full w-full">
        <a
          href="#inicio"
          onClick={(e) => handleNavClick(e, '#inicio')}
          className="text-xl font-bold tracking-tighter text-on-surface font-headline hover:opacity-80 transition-opacity"
        >
          <img
            src="/images/logo/AtlasNegroTransparente.png"
            alt="ATLAS Tecnologías"
            className="h-40 w-auto"
          />
        </a>

        {/* Desktop nav — LimelightNav */}
        <div className="hidden md:flex flex-1 h-full ml-0">
          <LimelightNav
            activeIndex={activeIndex}
            items={desktopNavItems.map((item) => ({
              id: item.id,
              icon: item.icon,
              label: item.label,
              onClick: () => scrollToSection(item.href),
            }))}
          />
        </div>

        <div className="flex items-center gap-4 ml-auto">
          {/* Hamburger — mobile only */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="md:hidden flex flex-col justify-center items-center w-10 h-10 gap-[5px]"
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
          >
            <motion.span
              className="block w-6 h-0.5 bg-on-surface origin-center"
              animate={menuOpen ? { rotate: 45, y: 7 } : { rotate: 0, y: 0 }}
              transition={{ duration: 0.25 }}
            />
            <motion.span
              className="block w-6 h-0.5 bg-on-surface"
              animate={menuOpen ? { opacity: 0, scaleX: 0 } : { opacity: 1, scaleX: 1 }}
              transition={{ duration: 0.2 }}
            />
            <motion.span
              className="block w-6 h-0.5 bg-on-surface origin-center"
              animate={menuOpen ? { rotate: -45, y: -7 } : { rotate: 0, y: 0 }}
              transition={{ duration: 0.25 }}
            />
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="mobile-menu"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="absolute top-full left-0 w-full bg-surface/95 backdrop-blur-xl border-b border-outline-variant/10 overflow-hidden md:hidden"
          >
            <motion.div
              variants={staggerContainer}
              initial="hidden"
              animate="visible"
              className="flex flex-col py-4 px-6 gap-1"
            >
              {navLinks.map((link) => (
                <motion.a
                  key={link.href}
                  variants={fadeUp}
                  href={link.href}
                  onClick={(e) => {
                    e.preventDefault()
                    const target = link.href
                    setMenuOpen(false)
                    setTimeout(() => scrollToSection(target), 400)
                  }}
                  className="py-3 text-lg font-headline font-bold text-on-surface-variant hover:text-primary border-b border-outline-variant/10 last:border-0 transition-colors"
                >
                  {link.label}
                </motion.a>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.nav>
  )
}
