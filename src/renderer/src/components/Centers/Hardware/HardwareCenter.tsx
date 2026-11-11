import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useAppStore } from '../../../store/app.store'
import { isUnavailable } from '../../../lib/rust'
import type { RustSystemInfo, SystemMetrics } from '../../../../../shared/types'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { PageHeader } from '../../ui/PageHeader'
import { CoreBanner, sinceLabel } from './parts'
import {
  CpuSection,
  RamSection,
  SystemSection,
  DisksSection,
  GpusSection,
  TemperaturesSection
} from './sections'

/**
 * Centro de Hardware.
 *
 * Dos fuentes reales y complementarias:
 *  - `rust.systemInfo()`: inventario bajo demanda (modelo, núcleos, OS, uptime).
 *  - `useAppStore().metrics`: muestreo continuo del monitor (uso, historial,
 *    discos, sensores). App.tsx ya lo alimenta vía onMetricsUpdate.
 *
 * Lo que ninguna fuente expone (GPU, temperaturas en la mayoría de equipos) se
 * declara «no disponible» en lugar de rellenarse con ceros o estimaciones.
 */
export function HardwareCenter() {
  const metrics = useAppStore((state) => state.metrics)
  const setMetrics = useAppStore((state) => state.setMetrics)

  const [info, setInfo] = useState<RustSystemInfo | null>(null)
  const [coreVersion, setCoreVersion] = useState<string | null>(null)
  const [coreError, setCoreError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [readAt, setReadAt] = useState<number | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const loadSystemInfo = useCallback(async () => {
    const api = window.electronAPI?.rust
    if (!api) {
      setCoreError('La API de Electron no está disponible en esta ventana.')
      return
    }
    setLoading(true)
    try {
      const [status, result] = await Promise.all([
        api.status().catch(() => null),
        api.systemInfo()
      ])
      if (!alive.current) return
      if (status?.available) setCoreVersion(status.version)
      if (isUnavailable(result)) {
        setInfo(null)
        setCoreError(result.error)
      } else {
        setInfo(result)
        setCoreError(null)
        setReadAt(Date.now())
      }
    } catch (err) {
      if (!alive.current) return
      setInfo(null)
      setCoreError(err instanceof Error ? err.message : String(err))
    } finally {
      if (alive.current) setLoading(false)
    }
  }, [])

  // Primera lectura del inventario + una lectura del monitor si el store aún
  // no tiene métricas (p. ej. al abrir el centro antes que el panel).
  useEffect(() => {
    void loadSystemInfo()
    if (!useAppStore.getState().metrics) {
      window.electronAPI
        ?.getMetrics()
        .then((raw) => {
          if (alive.current && raw) setMetrics(raw as SystemMetrics)
        })
        .catch(() => undefined)
    }
  }, [loadSystemInfo, setMetrics])

  const disks = metrics?.disk ?? []
  const sensors = metrics?.temperatures ?? []

  return (
    <div className="space-y-4">
      <PageHeader
        title="Hardware"
        description="Inventario y estado real del equipo"
        actions={
          <>
            {metrics && (
              <Badge tone="success">
                <span className="live-dot h-1.5 w-1.5 rounded-full bg-fluent-success" />
                Monitor en directo
              </Badge>
            )}
            <Button size="sm" onClick={() => void loadSystemInfo()} disabled={loading}>
              <RefreshCw size={13} className={loading ? 'animate-spin' : undefined} />
              Actualizar
            </Button>
          </>
        }
      />

      {coreError && (
        <CoreBanner error={coreError} onRetry={() => void loadSystemInfo()} retrying={loading} />
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <CpuSection info={info} metrics={metrics} />
        <RamSection info={info} metrics={metrics} />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <SystemSection info={info} coreVersion={coreVersion} />
        <DisksSection disks={disks} className="lg:col-span-2" />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <GpusSection />
        <TemperaturesSection sensors={sensors} />
      </div>

      <p className="text-[11px] text-fluent-textMuted">
        Inventario del núcleo: {sinceLabel(readAt)}. Monitor del sistema:{' '}
        {sinceLabel(metrics?.timestamp ?? null)}. Los campos que el equipo no expone se muestran como
        «—».
      </p>
    </div>
  )
}
