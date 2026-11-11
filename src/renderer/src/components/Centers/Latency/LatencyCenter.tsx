import { useEffect, useState } from 'react'
import { AlertTriangle, Info, Monitor } from 'lucide-react'
import type { RustSystemInfo } from '../../../../../shared/types'
import { Badge } from '../../ui/Badge'
import { PageHeader } from '../../ui/PageHeader'
import { unwrapRustResult } from './core'
import { EventToFramePanel } from './EventToFramePanel'
import { NetworkProbePanel } from './NetworkProbePanel'
import { SchedulerDriftPanel } from './SchedulerDriftPanel'
import { TimerResolutionPanel } from './TimerResolutionPanel'

export function LatencyCenter() {
  const [system, setSystem] = useState<RustSystemInfo | null>(null)
  const [coreError, setCoreError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const info = unwrapRustResult(await window.electronAPI?.rust.systemInfo())
        if (!cancelled) setSystem(info)
      } catch (err) {
        if (!cancelled) setCoreError(err instanceof Error ? err.message : String(err))
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Latencia del sistema"
        description="Diagnóstico local real: planificador, reloj del renderer, eventos de entrada y red."
        actions={
          system ? (
            <Badge tone="neutral">
              <Monitor size={12} />
              {system.os.caption}
            </Badge>
          ) : undefined
        }
      />

      <section className="card">
        <div className="flex items-start gap-2.5">
          <Info size={14} className="mt-0.5 flex-shrink-0 text-fluent-accent" />
          <div className="space-y-1 text-xs text-fluent-textMuted">
            <p className="font-semibold text-fluent-text">Qué mide este centro — y qué no</p>
            <p>
              Cada cifra es una medida local real de software, etiquetada con su método y sus
              límites. Ninguna cifra representa latencia mouse-to-photon, retardo del monitor ni
              input lag de juegos: esas magnitudes requieren hardware de medición externo y no
              pueden obtenerse desde una aplicación.
            </p>
          </div>
        </div>
      </section>

      {coreError && (
        <div className="flex items-start gap-2 rounded-fluent border border-fluent-warning/30 bg-fluent-warning/10 p-3 text-xs text-fluent-warning">
          <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
          <p>
            El núcleo Rust no está disponible ({coreError}). El sondeo de red no puede ejecutarse;
            el resto de medidas son locales del renderer y siguen disponibles.
          </p>
        </div>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <SchedulerDriftPanel />
        <TimerResolutionPanel />
        <EventToFramePanel />
        <NetworkProbePanel coreError={coreError} />
      </div>
    </div>
  )
}