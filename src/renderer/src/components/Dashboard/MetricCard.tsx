import type { LucideIcon } from 'lucide-react'

type Tone = 'success' | 'warning' | 'error' | 'accent'

interface Props {
  title: string
  value: string
  subtitle: string
  icon: LucideIcon
  tone: Tone
  progress?: number
}

const TONES: Record<Tone, { chip: string; bar: string }> = {
  success: { chip: 'bg-fluent-success/10 text-fluent-success', bar: 'bg-fluent-success' },
  warning: { chip: 'bg-fluent-warning/10 text-fluent-warning', bar: 'bg-fluent-warning' },
  error: { chip: 'bg-fluent-error/10 text-fluent-error', bar: 'bg-fluent-error' },
  accent: { chip: 'bg-fluent-accent/10 text-fluent-accent', bar: 'bg-fluent-accent' }
}

export function MetricCard({ title, value, subtitle, icon: Icon, tone, progress }: Props) {
  const t = TONES[tone]

  return (
    <div className="flex flex-col rounded-fluentLg border border-fluent-border bg-fluent-surface p-4 shadow-fluent">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-fluent-textMuted">{title}</span>
        <span className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-fluent ${t.chip}`}>
          <Icon size={14} strokeWidth={1.75} />
        </span>
      </div>

      <p className="mt-3 text-xl font-semibold leading-none tracking-tight tabular-nums text-fluent-text">
        {value}
      </p>
      <p className="mt-1.5 truncate text-xs text-fluent-textMuted" title={subtitle}>
        {subtitle}
      </p>

      {progress !== undefined && (
        <div className="mt-auto pt-3">
          <div
            className="h-1 overflow-hidden rounded-full bg-fluent-border"
            role="progressbar"
            aria-label={title}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${t.bar}`}
              style={{ width: `${Math.min(100, progress)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  )
}