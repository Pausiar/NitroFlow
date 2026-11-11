import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Loader2, Radar } from 'lucide-react'
import { useAppStore } from '../../../store/app.store'
import { isUnavailable } from '../../../lib/rust'
import { formatMs } from '../../../lib/format'
import type {
  RustNetworkProbe,
  RustProbeHost,
  SystemMetrics
} from '../../../../../shared/types'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { PageHeader } from '../../ui/PageHeader'
import { HostEditor } from './HostEditor'
import { ResultsTable } from './ResultsTable'
import {
  DEFAULT_HOSTS,
  MAX_HOSTS,
  hostKey,
  loadHosts,
  newHostId,
  saveHosts
} from './hosts'
import type { ProbeHost } from './hosts'
import { CoreBanner, Panel, StatTile, TrafficCard, clockTime, describeCoreError, num, sinceLabel } from './parts'

function average(values: number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((total, value) => total + value, 0) / values.length
}

function errorFromUnknown(value: unknown): string | null {
  if (typeof value === 'object' && value !== null) {
    const error = (value as { error?: unknown }).error
    if (typeof error === 'string' && error.length > 0) return error
  }
  return null
}

/**
 * Centro de Red.
 *
 * Sondeo real de resolución DNS y conexión TCP contra los hosts que el usuario
 * elige, más el tráfico que expone el monitor del sistema. No aplica ningún
 * cambio en la configuración de red: medir, no «optimizar».
 */
export function NetworkCenter() {
  const addNotification = useAppStore((state) => state.addNotification)
  const requestConfirm = useAppStore((state) => state.requestConfirm)
  const metrics = useAppStore((state) => state.metrics)
  const setMetrics = useAppStore((state) => state.setMetrics)

  const [hosts, setHosts] = useState<ProbeHost[]>(loadHosts)
  const [results, setResults] = useState<RustNetworkProbe[]>([])
  const [probing, setProbing] = useState(false)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [coreError, setCoreError] = useState<string | null>(null)
  const [probeError, setProbeError] = useState<string | null>(null)
  const [probedAt, setProbedAt] = useState<number | null>(null)
  const [durationMs, setDurationMs] = useState<number | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    saveHosts(hosts)
  }, [hosts])

  useEffect(() => {
    if (!useAppStore.getState().metrics) {
      window.electronAPI
        ?.getMetrics()
        .then((raw) => {
          if (alive.current && raw) setMetrics(raw as SystemMetrics)
        })
        .catch(() => undefined)
    }
  }, [setMetrics])

  const runProbe = useCallback(
    async (targets: RustProbeHost[], singleKey: string | null): Promise<void> => {
      if (targets.length === 0) return
      const api = window.electronAPI?.rust
      if (!api) {
        setCoreError('La API de Electron no está disponible en esta ventana.')
        return
      }
      setProbing(true)
      setBusyKey(singleKey)
      setProbeError(null)
      const started = performance.now()
      try {
        const result = await api.networkProbe(targets)
        if (!alive.current) return
        const elapsed = performance.now() - started

        if (Array.isArray(result)) {
          setCoreError(null)
          setResults((prev) => {
            if (!singleKey) return result
            const incoming = new Map(result.map((row) => [hostKey(row.host, row.port), row]))
            const merged = prev.map((row) => incoming.get(hostKey(row.host, row.port)) ?? row)
            const known = new Set(merged.map((row) => hostKey(row.host, row.port)))
            for (const row of result) {
              if (!known.has(hostKey(row.host, row.port))) merged.push(row)
            }
            return merged
          })
          setProbedAt(Date.now())
          setDurationMs(elapsed)

          const failed = result.filter((row) => !row.ok).length
          if (singleKey) {
            const row = result[0]
            addNotification({
              type: row?.ok ? 'success' : 'warning',
              message: row?.ok
                ? `${row.host}:${row.port} · DNS ${formatMs(num(row.dnsMs))} · conexión ${formatMs(
                    num(row.connectMs)
                  )}`
                : `${row?.host ?? 'Host'}: ${row?.error ?? 'el sondeo falló'}`
            })
          } else if (failed === 0) {
            addNotification({
              type: 'success',
              message: `Sondeo completado: ${result.length} ${
                result.length === 1 ? 'host correcto' : 'hosts correctos'
              } en ${Math.round(elapsed)} ms.`
            })
          } else {
            addNotification({
              type: 'warning',
              message: `Sondeo completado: ${failed} de ${result.length} hosts fallaron. Revisa la columna de error.`
            })
          }
          return
        }

        if (isUnavailable(result)) {
          setCoreError(result.error)
          addNotification({
            type: 'error',
            message: `Sondeo no disponible: ${describeCoreError(result.error)}`
          })
          return
        }

        // Respuesta inesperada (p. ej. petición rechazada por la capa IPC).
        const message = errorFromUnknown(result) ?? 'El núcleo devolvió una respuesta inesperada.'
        setProbeError(message)
        addNotification({ type: 'error', message })
      } catch (err) {
        if (!alive.current) return
        const message = err instanceof Error ? err.message : String(err)
        setProbeError(message)
        addNotification({ type: 'error', message: `No se pudo sondear: ${message}` })
      } finally {
        if (alive.current) {
          setProbing(false)
          setBusyKey(null)
        }
      }
    },
    [addNotification]
  )

  const onProbeAll = (): void => {
    void runProbe(
      hosts.map(({ host, port }) => ({ host, port })),
      null
    )
  }

  const onReprobeOne = (host: string, port: number): void => {
    void runProbe([{ host, port }], hostKey(host, port))
  }

  const onAddHost = (host: string, port: number): string | null => {
    if (hosts.length >= MAX_HOSTS) {
      return `El núcleo acepta como máximo ${MAX_HOSTS} hosts por sondeo. Quita alguno antes de añadir otro.`
    }
    const key = hostKey(host, port)
    if (hosts.some((entry) => hostKey(entry.host, entry.port) === key)) {
      return `${host}:${port} ya está en la lista.`
    }
    setHosts((prev) => [...prev, { id: newHostId(), host, port }])
    return null
  }

  const onRemoveHost = (id: string): void => {
    setHosts((prev) => prev.filter((entry) => entry.id !== id))
  }

  const onResetHosts = async (): Promise<void> => {
    const confirmed = await requestConfirm({
      title: '¿Restaurar los hosts predeterminados?',
      description:
        'Se sustituye la lista actual por 1.1.1.1:443, one.one.one.one:443 y google.com:443. Los hosts que hayas añadido se pierden; los resultados ya medidos se conservan.',
      confirmLabel: 'Restaurar',
      variant: 'warning'
    })
    if (!confirmed) return
    setHosts(DEFAULT_HOSTS.map((entry) => ({ ...entry })))
  }

  const okRows = results.filter((row) => row.ok)
  const dnsValues = results.map((row) => num(row.dnsMs)).filter((value): value is number => value !== null)
  const connectValues = okRows
    .map((row) => num(row.connectMs))
    .filter((value): value is number => value !== null)
  const worst = okRows.reduce<RustNetworkProbe | null>((acc, row) => {
    const value = num(row.connectMs)
    if (value === null) return acc
    const accValue = acc ? num(acc.connectMs) : null
    return accValue === null || value > accValue ? row : acc
  }, null)

  return (
    <div className="space-y-4">
      <PageHeader
        title="Red"
        description="Sondeo DNS y TCP real de los hosts que elijas"
        actions={
          <>
            {probedAt !== null && (
              <Badge tone="neutral">Sondeado {sinceLabel(probedAt)}</Badge>
            )}
            <Button
              size="sm"
              variant="primary"
              onClick={onProbeAll}
              disabled={probing || hosts.length === 0}
              title={hosts.length === 0 ? 'Añade al menos un host para poder sondear' : undefined}
            >
              {probing && busyKey === null ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Radar size={13} />
              )}
              {probing && busyKey === null
                ? 'Sondeando…'
                : results.length > 0
                  ? 'Volver a sondear'
                  : 'Sondear'}
            </Button>
          </>
        }
      />

      {coreError && <CoreBanner error={coreError} onRetry={onProbeAll} retrying={probing} />}

      {probeError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-fluentLg border border-fluent-error/40 bg-fluent-error/5 p-3"
        >
          <AlertTriangle size={15} className="mt-0.5 flex-shrink-0 text-fluent-error" />
          <p className="min-w-0 break-words text-xs text-fluent-text">{probeError}</p>
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-3">
        <HostEditor
          hosts={hosts}
          disabled={probing}
          onAdd={onAddHost}
          onRemove={onRemoveHost}
          onReset={() => void onResetHosts()}
          className="xl:col-span-2"
        />
        <Panel title="Tráfico de la interfaz">
          <TrafficCard network={metrics?.network ?? null} timestamp={metrics?.timestamp ?? null} />
        </Panel>
      </div>

      {results.length > 0 && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatTile
            label="Hosts correctos"
            value={`${okRows.length}/${results.length}`}
            hint={okRows.length === results.length ? 'todos respondieron' : 'el resto falló'}
          />
          <StatTile
            label="DNS medio"
            value={formatMs(average(dnsValues))}
            hint={`${dnsValues.length} ${dnsValues.length === 1 ? 'lectura' : 'lecturas'} (incluye fallos)`}
          />
          <StatTile
            label="Conexión media"
            value={formatMs(average(connectValues))}
            hint={`${connectValues.length} ${
              connectValues.length === 1 ? 'host correcto' : 'hosts correctos'
            }`}
          />
          <StatTile
            label="Peor conexión"
            value={formatMs(worst ? num(worst.connectMs) : null)}
            hint={worst ? `${worst.host}:${worst.port}` : 'sin conexiones correctas'}
          />
        </div>
      )}

      <ResultsTable
        results={results}
        probing={probing}
        busyKey={busyKey}
        onReprobe={onReprobeOne}
      />

      <p className="text-[11px] text-fluent-textMuted">
        {probedAt !== null
          ? `Último sondeo a las ${clockTime(probedAt)} · duración ${formatMs(durationMs)}. `
          : ''}
        Cada host tiene 3 s de presupuesto: lo que no se pudo medir queda como «—» con su error.
        NitroFlow no modifica la configuración de red ni aplica «optimizaciones» de latencia.
      </p>
    </div>
  )
}
