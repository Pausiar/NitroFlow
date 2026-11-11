import type { InputHTMLAttributes } from 'react'
import type { LucideIcon } from 'lucide-react'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  icon?: LucideIcon
}

export function TextField({ icon: Icon, className = '', ...rest }: Props) {
  return (
    <div className="relative">
      {Icon && (
        <Icon
          size={14}
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fluent-textMuted"
        />
      )}
      <input
        className={`h-8 w-full rounded-fluent border border-fluent-border bg-fluent-surface pr-3 text-sm text-fluent-text transition-colors duration-150 placeholder:text-fluent-textMuted focus:border-fluent-accent focus:outline-none focus:ring-2 focus:ring-fluent-accent/25 disabled:opacity-50 ${
          Icon ? 'pl-8' : 'pl-3'
        } ${className}`}
        {...rest}
      />
    </div>
  )
}