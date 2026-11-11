import type { ReactNode } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, RefreshCw, Wifi } from 'lucide-react'
import type { NetworkMetrics } from '../../../../../shared/types'
import { Button } from '../../ui/Button'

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
  if (timestamp === null) return 'sin sondeos'
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000))
  if (seconds < 60) return `hace ${seconds} s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `hace ${minutes} min`
  return `hace ${Math.floor(minutes / 60)} h`
}

export function describeCoreError(error: string): string {
  if (error === 'core_missing') {
    return 'No se encontró el binario del núcleo (nitroflow-core.exe). Compílalo con «npm run build:rust» o reinstala NitroFlow. [core_missing]'
  }
  return error
}

interface CoreBannerProps {
  error: string
  onRetry?: () => void
  retrying?: boolean
}

/** Sin núcleo no hay sondeo: se dice claramente y no se inventan latencias. */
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
          El sondeo DNS y TCP lo ejecuta el núcleo. Hasta que esté disponible no se puede medir
          nada, y no se muestran cifras de ejemplo.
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

export function StatTile({
  label,
  value,
  hint
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className="card p-3">
      <p className="text-[11px] uppercase tracking-wide text-fluent-textMuted">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-fluent-text">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-fluent-textMuted">{hint}</p>}
    </div>
  )
}

/**
 * Tráfico real de la interfaz que informa el monitor del sistema. Cuando Windows
 * no expone contadores utilizables (`available: false`) no se pintan ceros.
 */
export function TrafficCard({
  network,
  timestamp
}: {
  network: NetworkMetrics | null
  timestamp: number | null
}) {
  if (!network) {
    return (
      <p className="text-xs text-fluent-textMuted">
        Esperando la primera lectura del monitor de sistema…
      </p>
    )
  }
  if (!network.available) {
    return (
      <div className="flex items-start gap-2">
        <Wifi size={16} className="mt-0.5 flex-shrink-0 text-fluent-textMuted" />
        <p className="text-xs text-fluent-textMuted">
          Windows no expone contadores de interfaz utilizables en este equipo, así que no se muestra
          tráfico. Los ceros no serían una medición real.
        </p>
      </div>
    )
  }
  return (
    <div>
      <p className="truncate text-sm font-medium text-fluent-text" title={network.adapter}>
        {network.adapter || 'Interfaz sin nombre'}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="rounded-fluent border border-fluent-border bg-fluent-card px-2.5 py-2">
          <p className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-fluent-textMuted">
            <ArrowDown size={12} />
            Bajada
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-fluent-text">
            {network.downloadKBs.toFixed(1)} KB/s
          </p>
        </div>
        <div className="rounded-fluent border border-fluent-border bg-fluent-card px-2.5 py-2">
          <p className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-fluent-textMuted">
            <ArrowUp size={12} />
            Subida
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-fluent-text">
            {network.uploadKBs.toFixed(1)} KB/s
          </p>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-fluent-textMuted">
        Interfaz física más activa según el monitor; sus contadores se refrescan cada 5 s. Última
        lectura: {timestamp === null ? 'sin lecturas' : sinceLabel(timestamp)}.
      </p>
    </div>
  )
}
