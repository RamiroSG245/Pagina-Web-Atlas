import { motion, type MotionValue } from 'framer-motion'
import { useParticleCanvas } from '../../hooks/useParticleCanvas'

interface Props {
  /** Parallax offset for the whole background plane. */
  y: MotionValue<number>
}

/**
 * Dev-only comparison (`?bg=nodes`): the node-and-particle network that ships on `main`,
 * with the same markup and parallax plane. Loaded lazily behind `import.meta.env.DEV`,
 * so production builds never include it.
 */
export default function HeroBackgroundNodes({ y }: Props) {
  const canvasRef = useParticleCanvas()
  return (
    <motion.div className="absolute inset-x-0 top-0 bottom-[-80px] z-0" style={{ y }}>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        width={1600}
        height={900}
        className="absolute top-0 left-0 w-full h-full pointer-events-none"
      />
      <div className="absolute inset-0 bg-surface-container-lowest/40 pointer-events-none" />
    </motion.div>
  )
}
