import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '../../ui/Button'

/**
 * El núcleo Rust puede devolver `null` en campos que el tipo compartido declara
 * como `number`/`string` (p. ej. núcleos físicos o uptime). Estos helpers filtran
 * ese caso en tiempo de ejecución para mostrar «—» en vez de un dato inventado.
 */
export function num(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function text(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function percent(value: number | null, digits = 0): string {
  return value === null ? '—' : `${value.toFixed(digits)}%`
}

export function formatUptime(seconds: number | null): string {
  if (seconds === null || seconds < 0) return '—'
  const total = Math.floor(seconds)
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  if (days > 0) return `${days} d ${hours} h ${minutes} min`
  if (hours > 0) return `${hours} h ${minutes} min`
  if (minutes > 0) return `${minutes} min ${total % 60} s`
  return `${total} s`
}

/** Antigüedad de una lectura, para no presentar un dato viejo como «en directo». */
export function sinceLabel(timestamp: number | null): string {
  if (timestamp === null) return 'sin lecturas'
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000))
  if (seconds < 60) return `hace ${seconds} s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `hace ${minutes} min`
  return `hace ${Math.floor(minutes / 60)} h`
}

/** Traduce los códigos del sidecar sin ocultar el texto original. */
export function describeCoreError(error: string): string {
  if (error === 'core_missing') {
    return 'No se encontró el binario del núcleo (nitroflow-core.exe). Compílalo con «npm run build:rust» o reinstala NitroFlow. [core_missing]'
  }
  return error
}

export type MeterTone = 'accent' | 'success' | 'warning' | 'error'

const METER_TONES: Record<MeterTone, string> = {
  accent: 'bg-fluent-accent',
  success: 'bg-fluent-success',
  warning: 'bg-fluent-warning',
  error: 'bg-fluent-error'
}

export function usageTone(value: number | null): MeterTone {
  if (value === null) return 'accent'
  if (value >= 85) return 'error'
  if (value >= 60) return 'warning'
  return 'accent'
}

interface CoreBannerProps {
  error: string
  onRetry?: () => void
  retrying?: boolean
}

/** Aviso honesto de núcleo no disponible: nunca se sustituye por datos estimados. */
export function CoreBanner({ error, onRetry, retrying = false }: CoreBannerProps) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-fluentLg border border-fluent-error/40 bg-fluent-error/5 p-3"
    >
      <AlertTriangle size={16} className="mt-0.5 flex-shrink-0 text-fluent-error" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fluent-text">Núcleo Rust no disponible</p>
        <p className="mt-0.5 break-words text-xs text-fluent-textMuted">{describeCoreError(error)}</p>
        <p className="mt-1 text-xs text-fluent-textMuted">
          Las lecturas que dependen del núcleo no se pueden medir ahora y se muestran como «—».
        </p>
      </div>
      {onRetry && (
        <Button size="sm" onClick={onRetry} disabled={retrying}>
          <RefreshCw size={13} className={retrying ? 'animate-spin' : undefined} />
          Reintentar
        </Button>
      )}
    </div>
  )
}

interface SectionProps {
  title: string
  icon?: LucideIcon
  actions?: ReactNode
  children: ReactNode
  className?: string
}

export function Section({ title, icon: Icon, actions, children, className = '' }: SectionProps) {
  return (
    <section className={`card ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-fluent-textMuted">
          {Icon && <Icon size={13} />}
          {title}
        </h2>
        {actions}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

interface StatRowProps {
  label: string
  value: ReactNode
  hint?: string
}

export function StatRow({ label, value, hint }: StatRowProps) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-fluent-border/50 py-1.5 last:border-b-0">
      <span className="flex-shrink-0 text-xs text-fluent-textMuted">{label}</span>
      <span className="min-w-0 text-right">
        <span className="block break-words text-sm font-medium tabular-nums text-fluent-text">{value}</span>
        {hint && <span className="block text-[11px] text-fluent-textMuted">{hint}</span>}
      </span>
    </div>
  )
}

interface MeterProps {
  value: number | null
  label: string
  tone?: MeterTone
}

export function Meter({ value, label, tone = 'accent' }: MeterProps) {
  const pct = value === null ? null : Math.min(100, Math.max(0, value))
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-fluent-border"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct ?? undefined}
    >
      {pct !== null && (
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${METER_TONES[tone]}`}
          style={{ width: `${pct}%` }}
        />
      )}
    </div>
  )
}

interface SparklineProps {
  data: number[]
  label: string
  className?: string
}

/** Trazo simple de una serie 0-100 con datos reales del monitor; sin animación. */
export function Sparkline({ data, label, className = 'text-fluent-accent' }: SparklineProps) {
  const points = data.filter((value) => Number.isFinite(value))
  if (points.length < 2) {
    return (
      <div className="flex h-10 items-center text-xs text-fluent-textMuted">
        Recopilando muestras…
      </div>
    )
  }
  const step = 100 / (points.length - 1)
  const path = points
    .map((value, index) => {
      const y = 100 - Math.min(100, Math.max(0, value))
      return `${index === 0 ? 'M' : 'L'}${(index * step).toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={`h-10 w-full ${className}`}
      role="img"
      aria-label={label}
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

interface UnavailableNoteProps {
  icon: LucideIcon
  title: string
  description: string
}

/** Sección sin fuente de datos real: se explica el motivo, no se rellena con ceros. */
export function UnavailableNote({ icon: Icon, title, description }: UnavailableNoteProps) {
  return (
    <div className="flex flex-col items-center gap-1.5 py-6 text-center">
      <Icon size={22} strokeWidth={1.5} className="text-fluent-textMuted" />
      <p className="text-sm font-medium text-fluent-text">{title}</p>
      <p className="max-w-md text-xs text-fluent-textMuted">{description}</p>
    </div>
  )
}
