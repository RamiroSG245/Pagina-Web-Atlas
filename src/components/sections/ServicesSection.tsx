import { motion } from 'framer-motion'
import SectionLabel from '../ui/SectionLabel'
import { fadeUp, staggerContainer } from '../../lib/animations'
import ProcessLine from '../services/ProcessLine'
import ComplementaryServices from '../services/ComplementaryServices'

export default function ServicesSection() {
  return (
    <section id="servicios" className="py-20 md:py-32 bg-surface">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Header */}
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-80px' }}
          className="flex flex-col md:flex-row md:items-end justify-between mb-12 md:mb-20 gap-6"
        >
          <motion.div variants={fadeUp}>
            <SectionLabel>nuestros</SectionLabel>
            <h2 className="font-headline text-4xl md:text-5xl font-bold text-on-surface tracking-tighter">
              Servicios Especializados
            </h2>
          </motion.div>
          <motion.p
            variants={fadeUp}
            className="text-on-surface-variant max-w-md border-l border-outline-variant/30 pl-6 py-2"
          >
           En ATLAS Tecnologías desarrollamos soluciones integrales 
           para la automatización y control de procesos industriales,
           abarcando todas las etapas del proyecto
          </motion.p>
        </motion.div>

        <ProcessLine />
        <ComplementaryServices />
      </div>
    </section>
  )
}
