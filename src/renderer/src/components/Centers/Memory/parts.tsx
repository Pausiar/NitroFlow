import type { ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { formatBytes } from '../../../lib/format'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import type { MemorySample, PurgeRecord } from './useMemoryMonitor'

export function num(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function clockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

export function sinceLabel(timestamp: number | null): string {
  if (timestamp === null) return 'sin lecturas'
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000))
  if (seconds < 60) return `hace ${seconds} s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `hace ${minutes} min`
  return `hace ${Math.floor(minutes / 60)} h`
}

interface CoreBannerProps {
  error: string
  onRetry?: () => void
  retrying?: boolean
}

/** Aviso honesto: sin núcleo no hay contadores, y no se estiman. */
export function CoreBanner({ error, onRetry, retrying = false }: CoreBannerProps) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-fluentLg border border-fluent-error/40 bg-fluent-error/5 p-3"
    >
      <AlertTriangle size={16} className="mt-0.5 flex-shrink-0 text-fluent-error" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fluent-text">Núcleo Rust no disponible</p>
        <p className="mt-0.5 break-words text-xs text-fluent-textMuted">{error}</p>
        <p className="mt-1 text-xs text-fluent-textMuted">
          Los contadores de memoria y el vaciado de standby dependen del núcleo. No se muestran
          valores estimados.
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

export function Panel({
  title,
  actions,
  children,
  className = ''
}: {
  title: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`card ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-fluent-textMuted">
          {title}
        </h2>
        {actions}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

interface MemoryStatProps {
  label: string
  value: number | null
  hint?: string
  emphasis?: boolean
}

/** Lectura de un contador. `null` se muestra como «—» con el motivo. */
export function MemoryStat({ label, value, hint, emphasis = false }: MemoryStatProps) {
  return (
    <div className="card p-3">
      <p className="text-[11px] uppercase tracking-wide text-fluent-textMuted">{label}</p>
      <p
        className={`mt-1 font-semibold tabular-nums text-fluent-text ${
          emphasis ? 'text-xl' : 'text-lg'
        }`}
      >
        {formatBytes(value)}
      </p>
      <p className="mt-0.5 text-[11px] text-fluent-textMuted">
        {value === null ? 'Windows no expone este contador' : (hint ?? '')}
      </p>
    </div>
  )
}

interface CompositionBarProps {
  totalBytes: number | null
  availableBytes: number | null
  standbyBytes: number | null
}

/**
 * Reparto de la memoria física: en uso + disponible. Cuando Windows informa del
 * standby, el disponible se desglosa en caché standby y libre. Las páginas
 * modificadas no forman parte de este reparto y se muestran aparte.
 */
export function CompositionBar({ totalBytes, availableBytes, standbyBytes }: CompositionBarProps) {
  if (totalBytes === null || totalBytes <= 0 || availableBytes === null) {
    return (
      <p className="text-xs text-fluent-textMuted">
        Sin lectura de memoria física: no se puede dibujar el reparto.
      </p>
    )
  }

  const used = Math.max(0, totalBytes - availableBytes)
  const standby =
    standbyBytes === null ? null : Math.max(0, Math.min(standbyBytes, availableBytes))
  const free = standby === null ? null : Math.max(0, availableBytes - standby)

  const segments: Array<{ key: string; label: string; bytes: number; className: string }> = [
    { key: 'used', label: 'En uso', bytes: used, className: 'bg-fluent-accent' }
  ]
  if (standby !== null && free !== null) {
    segments.push({
      key: 'standby',
      label: 'Standby (caché)',
      bytes: standby,
      className: 'bg-fluent-success'
    })
    segments.push({ key: 'free', label: 'Libre', bytes: free, className: 'bg-fluent-textMuted/40' })
  } else {
    segments.push({
      key: 'available',
      label: 'Disponible',
      bytes: availableBytes,
      className: 'bg-fluent-success/50'
    })
  }

  return (
    <div>
      <div
        className="flex h-2.5 overflow-hidden rounded-full bg-fluent-border"
        role="img"
        aria-label={segments
          .map((segment) => `${segment.label}: ${formatBytes(segment.bytes)}`)
          .join(', ')}
      >
        {segments.map((segment) => (
          <div
            key={segment.key}
            className={`h-full ${segment.className}`}
            style={{ width: `${(segment.bytes / totalBytes) * 100}%` }}
            title={`${segment.label}: ${formatBytes(segment.bytes)}`}
          />
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
        {segments.map((segment) => (
          <span key={segment.key} className="flex items-center gap-1.5 text-xs">
            <span className={`h-1.5 w-1.5 rounded-full ${segment.className}`} />
            <span className="text-fluent-textMuted">{segment.label}</span>
            <span className="font-medium tabular-nums text-fluent-text">
              {formatBytes(segment.bytes)}
            </span>
          </span>
        ))}
      </div>
      {standby === null && (
        <p className="mt-2 text-[11px] text-fluent-textMuted">
          Windows no expone el desglose standby/libre en este equipo, así que solo se separa «en
          uso» de «disponible».
        </p>
      )}
    </div>
  )
}

/**
 * Series con huecos: cada tramo continuo de valores no nulos es un trazo y los
 * valores aislados se pintan como puntos. Nunca se interpolan datos que Windows
 * no llegó a informar.
 */
function buildSeries(
  values: Array<number | null>,
  max: number
): { lines: string[]; dots: string[] } {
  const lines: string[] = []
  const dots: string[] = []
  let current: string[] = []
  let isolated: string | null = null
  const step = values.length > 1 ? 100 / (values.length - 1) : 0

  const flush = (): void => {
    if (current.length > 1) lines.push(current.join(' '))
    else if (isolated !== null) dots.push(isolated)
    current = []
    isolated = null
  }

  values.forEach((value, index) => {
    if (value === null) {
      flush()
      return
    }
    const x = (index * step).toFixed(2)
    const y = (100 - Math.min(100, Math.max(0, (value / max) * 100))).toFixed(2)
    if (current.length === 0) isolated = `M${x},${y} L${x},${y}`
    current.push(`${current.length === 0 ? 'M' : 'L'}${x},${y}`)
  })
  flush()
  return { lines, dots }
}

interface TrendChartProps {
  samples: MemorySample[]
  onClear: () => void
}

const EMPTY_SERIES = { lines: [] as string[], dots: [] as string[] }

function TrendSeries({
  series,
  className
}: {
  series: { lines: string[]; dots: string[] }
  className: string
}) {
  return (
    <g className={className}>
      {series.lines.map((path, index) => (
        <path
          key={`line-${index}`}
          d={path}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {series.dots.map((path, index) => (
        <path
          key={`dot-${index}`}
          d={path}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  )
}

/** Tendencia con muestras reales de esta sesión; sin datos no hay gráfico. */
export function TrendChart({ samples, onClear }: TrendChartProps) {
  const max = samples.reduce((acc, sample) => Math.max(acc, sample.totalBytes), 0)
  const available = max > 0 ? buildSeries(samples.map((s) => s.availableBytes), max) : EMPTY_SERIES
  const standby = max > 0 ? buildSeries(samples.map((s) => s.standbyBytes), max) : EMPTY_SERIES
  const first = samples[0]
  const last = samples[samples.length - 1]

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-fluent-accent" />
            <span className="text-fluent-textMuted">Disponible</span>
            <span className="font-medium tabular-nums text-fluent-text">
              {formatBytes(last?.availableBytes ?? null)}
            </span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-fluent-success" />
            <span className="text-fluent-textMuted">Standby</span>
            <span className="font-medium tabular-nums text-fluent-text">
              {formatBytes(last?.standbyBytes ?? null)}
            </span>
          </span>
        </div>
        <Button size="sm" variant="ghost" onClick={onClear} disabled={samples.length === 0}>
          Limpiar muestras
        </Button>
      </div>

      {samples.length < 2 || max <= 0 ? (
        <div className="mt-2 flex h-24 items-center justify-center rounded-fluent border border-fluent-border bg-fluent-card text-xs text-fluent-textMuted">
          Recopilando muestras de esta sesión…
        </div>
      ) : (
        <div className="mt-2 flex gap-2">
          <div className="flex h-24 flex-col justify-between py-0.5 text-[10px] tabular-nums text-fluent-textMuted">
            <span>{formatBytes(max)}</span>
            <span>0</span>
          </div>
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="h-24 min-w-0 flex-1 rounded-fluent border border-fluent-border bg-fluent-card"
            role="img"
            aria-label={`Tendencia de memoria disponible y standby en ${samples.length} muestras`}
          >
            <TrendSeries series={available} className="text-fluent-accent" />
            <TrendSeries series={standby} className="text-fluent-success" />
          </svg>
        </div>
      )}

      <p className="mt-1.5 text-[11px] tabular-nums text-fluent-textMuted">
        {samples.length === 0
          ? 'Sin muestras todavía.'
          : `${samples.length} ${samples.length === 1 ? 'muestra' : 'muestras'} · ${
              first ? clockTime(first.at) : '—'
            } – ${last ? clockTime(last.at) : '—'} · solo mientras esta vista está abierta`}
      </p>
    </div>
  )
}

export function PurgeLog({ log }: { log: PurgeRecord[] }) {
  if (log.length === 0) {
    return (
      <p className="text-xs text-fluent-textMuted">
        Sin vaciados en esta sesión. El registro se guarda solo en memoria y se pierde al cerrar la
        vista.
      </p>
    )
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-fluent-border text-xs text-fluent-textMuted">
            <th scope="col" className="py-1.5 pr-3 text-left font-medium">
              Hora
            </th>
            <th scope="col" className="px-3 py-1.5 text-left font-medium">
              Origen
            </th>
            <th scope="col" className="px-3 py-1.5 text-right font-medium">
              Antes
            </th>
            <th scope="col" className="px-3 py-1.5 text-right font-medium">
              Después
            </th>
            <th scope="col" className="px-3 py-1.5 text-right font-medium">
              Diferencia
            </th>
            <th scope="col" className="py-1.5 pl-3 text-left font-medium">
              Resultado
            </th>
          </tr>
        </thead>
        <tbody>
          {log.map((record) => (
            <tr key={record.id} className="border-b border-fluent-border/50 last:border-b-0">
              <td className="py-2 pr-3 text-xs tabular-nums text-fluent-textMuted">
                {clockTime(record.at)}
              </td>
              <td className="px-3 py-2">
                <Badge tone={record.automatic ? 'accent' : 'neutral'}>
                  {record.automatic ? 'Automático' : 'Manual'}
                </Badge>
              </td>
              <td className="px-3 py-2 text-right text-xs tabular-nums text-fluent-text">
                {formatBytes(record.beforeBytes)}
              </td>
              <td className="px-3 py-2 text-right text-xs tabular-nums text-fluent-text">
                {formatBytes(record.afterBytes)}
              </td>
              <td className="px-3 py-2 text-right text-xs tabular-nums text-fluent-text">
                {record.freedBytes === null ? '—' : formatBytes(record.freedBytes)}
              </td>
              <td className="py-2 pl-3">
                <span
                  className={`text-xs ${record.ok ? 'text-fluent-success' : 'text-fluent-error'}`}
                >
                  {record.ok ? 'Vaciado' : 'Fallido'}
                </span>
                <span className="block max-w-md truncate text-[11px] text-fluent-textMuted" title={record.message}>
                  {record.message}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
