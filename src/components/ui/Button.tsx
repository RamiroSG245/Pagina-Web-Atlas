interface ButtonProps {
  children: React.ReactNode
  variant?: 'primary' | 'outline'
  type?: 'button' | 'submit'
  className?: string
  onClick?: () => void
}

export default function Button({
  children,
  variant = 'primary',
  type = 'button',
  className = '',
  onClick,
}: ButtonProps) {
  const base =
    'btn-press font-black uppercase tracking-widest rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary'

  const variants = {
    primary:
      'px-10 py-5 bg-primary-container text-on-primary-container hover:bg-primary-fixed-dim',
    outline:
      'px-10 py-5 border border-outline-variant text-on-surface hover:border-primary hover:text-primary flex items-center gap-3',
  }

  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${className}`}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
