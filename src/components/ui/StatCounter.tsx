import { useStatCounter } from '../../hooks/useStatCounter'

interface StatCounterProps {
  value: number
  label: string
  prefix?: string
  suffix?: string
  className?: string
}

export default function StatCounter({ value, label, prefix, suffix, className = '' }: StatCounterProps) {
  const { value: current, ref } = useStatCounter(value, 1600)

  return (
    <div ref={ref} className={className}>
      <p className="font-headline text-4xl md:text-5xl font-bold text-on-surface tracking-tighter tabular-nums">
        <span aria-hidden="true">{prefix}{current}</span>
        <span className="sr-only">{prefix}{value}</span>
        {suffix && <span className="text-primary text-xl md:text-2xl ml-1">{suffix}</span>}
      </p>
      <p className="mt-2 text-xs font-bold uppercase tracking-widest text-on-surface-variant">
        {label}
      </p>
    </div>
  )
}
