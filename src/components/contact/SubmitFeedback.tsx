import { motion, useReducedMotion } from 'framer-motion'
import { EASE_TECH } from '../../lib/animations'

export type SubmitStatus = 'idle' | 'sending' | 'sent'

const LABELS: Record<SubmitStatus, string> = {
  idle: 'Comenzar Proyecto',
  sending: 'Enviando…',
  sent: 'Mensaje enviado',
}

/** Submit button with three explicit states: idle, sending (progress bar), sent. */
export function SubmitButton({ status }: { status: SubmitStatus }) {
  const reduceMotion = useReducedMotion()
  const busy = status !== 'idle'

  return (
    <button
      type="submit"
      disabled={busy}
      aria-busy={status === 'sending'}
      className="btn-press relative w-full overflow-hidden py-4 bg-primary-container text-on-primary-container font-black uppercase tracking-widest rounded-sm hover:bg-primary-fixed-dim focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary disabled:cursor-not-allowed disabled:hover:bg-primary-container"
    >
      <span className="inline-flex items-center justify-center gap-3">
        {LABELS[status]}
        {status === 'idle' && (
          <span className="material-symbols-outlined text-xl btn-arrow btn-arrow-right" aria-hidden="true">
            arrow_forward
          </span>
        )}
        {status === 'sent' && (
          <span className="material-symbols-outlined text-xl" aria-hidden="true">
            check
          </span>
        )}
      </span>

      {status === 'sending' && (
        <span className="absolute inset-x-0 bottom-0 h-1 bg-on-primary-container/15" aria-hidden="true">
          {reduceMotion ? (
            <span className="block h-full w-1/2 bg-on-primary-container/70" />
          ) : (
            <motion.span
              className="block h-full w-1/3 bg-on-primary-container/70"
              initial={{ x: '-100%' }}
              animate={{ x: '300%' }}
              transition={{ duration: 1.1, ease: 'linear', repeat: Infinity }}
            />
          )}
        </span>
      )}
    </button>
  )
}

const CHECKLIST = ['Datos validados', 'Mensaje enviado', 'Te respondemos a la brevedad']
const STEP = 0.35

/**
 * Commissioning-style checklist shown only after the submission resolved OK:
 * each line appears in turn and its tick is drawn. Reduced motion: all lines
 * appear at once with the tick already drawn.
 */
export function CommissioningChecklist() {
  const reduceMotion = useReducedMotion()

  return (
    <ul className="space-y-3" aria-label="Estado del envío">
      {CHECKLIST.map((line, i) => (
        <motion.li
          key={line}
          className="flex items-center gap-3 text-sm text-on-surface"
          initial={reduceMotion ? false : { opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3, delay: i * STEP, ease: EASE_TECH }}
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-primary/40 text-primary">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <motion.path
                d="M2.5 7.5l3 3 6-7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={reduceMotion ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.3, delay: i * STEP + 0.15, ease: EASE_TECH }}
              />
            </svg>
          </span>
          {line}
        </motion.li>
      ))}
    </ul>
  )
}
