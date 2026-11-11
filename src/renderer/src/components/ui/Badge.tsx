import type { ReactNode } from 'react'

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'error'

const TONES: Record<Tone, string> = {
  neutral: 'bg-fluent-card text-fluent-textMuted',
  accent: 'bg-fluent-accent/10 text-fluent-accent',
  success: 'bg-fluent-success/10 text-fluent-success',
  warning: 'bg-fluent-warning/10 text-fluent-warning',
  error: 'bg-fluent-error/10 text-fluent-error'
}

interface Props {
  tone?: Tone
  children: ReactNode
  className?: string
}

export function Badge({ tone = 'neutral', children, className = '' }: Props) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}