import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

interface Props {
  icon: LucideIcon
  title: string
  description?: string
  action?: ReactNode
}

export function EmptyState({ icon: Icon, title, description, action }: Props) {
  return (
    <div className="card flex flex-col items-center justify-center gap-2 py-10 text-center">
      <Icon size={28} strokeWidth={1.5} className="text-fluent-textMuted" />
      <p className="text-sm font-medium text-fluent-text">{title}</p>
      {description && <p className="max-w-sm text-xs text-fluent-textMuted">{description}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}