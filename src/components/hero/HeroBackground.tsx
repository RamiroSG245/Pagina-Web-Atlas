import { motion, type MotionValue } from 'framer-motion'
import GridPulses from './GridPulses'

interface Props {
  /** Parallax offset for the whole background plane. */
  y: MotionValue<number>
}

/** Hero background: technical grid + telemetry pulses. The whole plane is pointer-events-none. */
export default function HeroBackground({ y }: Props) {
  return (
    <motion.div
      aria-hidden="true"
      className="absolute inset-x-0 top-0 bottom-[-80px] z-0 pointer-events-none"
      style={{ y }}
    >
      <div className="absolute inset-0 hero-blueprint hero-grid-mask" />
      <GridPulses y={y} />
    </motion.div>
  )
}
