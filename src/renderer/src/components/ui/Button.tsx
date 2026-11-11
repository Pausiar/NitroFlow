import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

const VARIANTS: Record<Variant, string> = {
  primary: 'border-transparent bg-fluent-accent hover:bg-fluent-accentHover text-fluent-onAccent',
  secondary: 'border-fluent-border bg-fluent-card hover:bg-fluent-border text-fluent-text',
  danger: 'border-transparent bg-fluent-error hover:bg-fluent-error/85 text-fluent-onAccent',
  ghost: 'border-transparent hover:bg-fluent-card text-fluent-textMuted hover:text-fluent-text'
}

const SIZES = {
  sm: 'h-7 px-2.5 text-xs',
  md: 'h-8 px-3 text-sm'
} as const

const BASE =
  'inline-flex items-center justify-center gap-2 border rounded-fluent font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 disabled:opacity-50 disabled:pointer-events-none'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: keyof typeof SIZES
  children: ReactNode
}

export function Button({ variant = 'secondary', size = 'md', className = '', children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`${BASE} ${SIZES[size]} ${VARIANTS[variant]} ${className}`} {...rest}>
      {children}
    </button>
  )
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  children: ReactNode
}

export function IconButton({ label, className = '', children, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center h-7 w-7 rounded-fluent text-fluent-textMuted hover:text-fluent-text hover:bg-fluent-card transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 disabled:opacity-50 disabled:pointer-events-none ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}