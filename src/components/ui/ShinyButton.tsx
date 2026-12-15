import React from 'react'
import clsx from 'clsx'

type Variant = 'default' | 'green' | 'indigo' | 'red'

interface ShinyButtonProps {
  icon: React.ReactNode
  variant?: Variant
  href?: string
  ariaLabel?: string
  className?: string
}

/** Hover only tints the border toward the brand hue; no glow, no shine sweep. */
const variantClasses: Record<Variant, string> = {
  default: 'hover:border-on-surface-variant',
  green: 'hover:border-green-500/60',
  indigo: 'hover:border-indigo-400/60',
  red: 'hover:border-rose-400/60',
}

export default function ShinyButton({
  icon,
  variant = 'default',
  href,
  ariaLabel = 'Social link',
  className = '',
}: ShinyButtonProps) {
  const classes = clsx(
    'btn-press inline-flex items-center justify-center p-4 rounded-sm border border-outline-variant bg-surface-container cursor-pointer',
    'hover:bg-surface-container-high focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary',
    variantClasses[variant],
    className
  )

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={ariaLabel}
        className={classes}
      >
        {icon}
      </a>
    )
  }

  return (
    <button type="button" aria-label={ariaLabel} className={classes}>
      {icon}
    </button>
  )
}
