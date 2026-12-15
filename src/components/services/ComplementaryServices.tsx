import { motion } from 'framer-motion'
import { fadeIn, staggerContainer } from '../../lib/animations'
import { complementaryServices } from './stages'

/** Services that run alongside the project lifecycle, listed compactly under the process line. */
export default function ComplementaryServices() {
  if (complementaryServices.length === 0) return null

  return (
    <div className="mt-16 md:mt-24 border-t border-outline-variant/40 pt-8 md:pt-10">
      <h3 className="font-headline text-sm font-bold uppercase tracking-[0.16em] text-on-surface-variant mb-6 md:mb-8">
        Además, a lo largo del proyecto
      </h3>
      <motion.ul
        variants={staggerContainer}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: '-60px' }}
        className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12"
      >
        {complementaryServices.map((service) => (
          <motion.li key={service.title} variants={fadeIn} className="flex gap-4">
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[22px] text-primary shrink-0 mt-0.5"
            >
              {service.icon}
            </span>
            <div className="min-w-0">
              <h4 className="font-headline text-lg font-bold text-on-surface mb-2">
                {service.title}
              </h4>
              <p className="text-on-surface-variant text-sm leading-relaxed max-w-[65ch]">
                {service.description}
              </p>
            </div>
          </motion.li>
        ))}
      </motion.ul>
    </div>
  )
}
