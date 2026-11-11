import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Loader2, Network, Plus, X } from 'lucide-react'
import type { RustNetworkProbe, RustProbeHost } from '../../../../../shared/types'
import { formatMs } from '../../../lib/format'
import { useAppStore } from '../../../store/app.store'
import { Badge } from '../../ui/Badge'
import { Button, IconButton } from '../../ui/Button'
import { TextField } from '../../ui/TextField'
import { unwrapRustResult } from './core'
import { MeasureNote } from './MeasureNote'

interface HostRow {
  id: string
  host: string
  port: string
}

const MAX_HOSTS = 8

const DEFAULT_HOSTS: HostRow[] = [
  { id: 'cloudflare-ip', host: '1.1.1.1', port: '443' },
  { id: 'cloudflare-name', host: 'one.one.one.one', port: '443' }
]

interface Props {
  /** Non-null when the Rust sidecar could not be reached; disables probing. */
  coreError: string | null
}

export function NetworkProbePanel({ coreError }: Props) {
  const addNotification = useAppStore((s) => s.addNotification)
  const [hosts, setHosts] = useState<HostRow[]>(DEFAULT_HOSTS)
  const [running, setRunning] = useState(false)
  const [results, setResults] = useState<RustNetworkProbe[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cancelledRef = useRef(false)

  useEffect(
    () => () => {
      cancelledRef.current = true
    },
    []
  )

  const updateRow = (id: string, patch: Partial<Omit<HostRow, 'id'>>) => {
    setHosts((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  const addRow = () => {
    setHosts((prev) =>
      prev.length >= MAX_HOSTS
        ? prev
        : [
            ...prev,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              host: '',
              port: '443'
            }
          ]
    )
  }

  const removeRow = (id: string) => {
    setHosts((prev) => prev.filter((row) => row.id !== id))
  }

  const probe = async () => {
    if (running) return
    const parsed: RustProbeHost[] = []
    for (const row of hosts) {
      const host = row.host.trim()
      const port = Number(row.port)
      if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
        addNotification({
          type: 'warning',
          message: `Host o puerto inválido: «${host || '(vacío)'}:${row.port}». El puerto debe ser un entero entre 1 y 65535.`
        })
        return
      }
      parsed.push({ host, port })
    }
    if (parsed.length === 0) {
      addNotification({ type: 'warning', message: 'Añade al menos un host para sondear.' })
      return
    }

    setRunning(true)
    setError(null)
    try {
      const rows = unwrapRustResult(await window.electronAPI?.rust.networkProbe(parsed))
      if (cancelledRef.current) return
      setResults(rows)
      const failed = rows.filter((r) => !r.ok).length
      addNotification({
        type: failed > 0 ? 'warning' : 'success',
        message:
          failed > 0
            ? `Sondeo completado: ${failed} de ${rows.length} hosts fallaron.`
            : `Sondeo completado: ${rows.length} hosts respondieron.`
      })
    } catch (err) {
      if (cancelledRef.current) return
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      addNotification({ type: 'error', message: `El sondeo de red falló: ${message}` })
    } finally {
      if (!cancelledRef.current) setRunning(false)
    }
  }

  return (
    <section className="card space-y-3">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-fluent-text">
            <Network size={14} className="text-fluent-textMuted" />
            Sondeo de red (núcleo Rust)
          </h2>
          <p className="mt-0.5 text-xs text-fluent-textMuted">
            Resolución DNS y conexión TCP reales medidas por el sidecar, hasta 3 s por host.
          </p>
        </div>
        <Badge tone={coreError ? 'warning' : 'neutral'}>Núcleo Rust</Badge>
      </header>

      <MeasureNote
        measures="dnsMs: tiempo real de resolución de nombres (puede venir de la caché local). connectMs: tiempo real de establecimiento TCP (SYN → SYN-ACK), aproximadamente un viaje de ida y vuelta de red hasta el host."
        notMeasures="ping ICMP, latencia HTTP/TLS ni el tiempo de carga de una página. Un fallo de conexión no distingue entre red caída, firewall o puerto cerrado; el motivo exacto viene en el error del sidecar."
      />

      {coreError && (
        <p className="flex items-start gap-1.5 rounded-fluent border border-fluent-warning/30 bg-fluent-warning/10 p-2.5 text-xs text-fluent-warning">
          <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" />
          El núcleo Rust no está disponible ({coreError}); el sondeo de red no puede ejecutarse.
        </p>
      )}

      <div className="space-y-2">
        {hosts.map((row, index) => (
          <div key={row.id} className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <TextField
                value={row.host}
                onChange={(e) => updateRow(row.id, { host: e.target.value })}
                placeholder="host o IP"
                aria-label={`Host ${index + 1}`}
                disabled={running}
                spellCheck={false}
              />
            </div>
            <div className="w-20 flex-shrink-0">
              <TextField
                value={row.port}
                onChange={(e) => updateRow(row.id, { port: e.target.value })}
                placeholder="443"
                inputMode="numeric"
                aria-label={`Puerto ${index + 1}`}
                disabled={running}
              />
            </div>
            <IconButton
              label="Quitar host"
              onClick={() => removeRow(row.id)}
              disabled={running}
            >
              <X size={14} />
            </IconButton>
          </div>
        ))}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={addRow}
            disabled={running || hosts.length >= MAX_HOSTS}
          >
            <Plus size={13} />
            Añadir host
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void probe()}
            disabled={running || coreError !== null || hosts.length === 0}
            title={coreError ? `Núcleo Rust no disponible: ${coreError}` : undefined}
          >
            {running ? <Loader2 size={13} className="animate-spin" /> : <Network size={13} />}
            {running ? 'Sondeando…' : 'Sondear'}
          </Button>
        </div>
      </div>

      {error && (
        <p className="flex items-start gap-1.5 rounded-fluent border border-fluent-error/30 bg-fluent-error/10 p-2.5 text-xs text-fluent-error">
          <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" />
          {error}
        </p>
      )}

      {results && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-fluent-textMuted">
                <th className="py-1.5 pr-3 font-medium">Host</th>
                <th className="py-1.5 pr-3 font-medium">DNS</th>
                <th className="py-1.5 pr-3 font-medium">Conexión TCP</th>
                <th className="py-1.5 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody>
              {results.map((row, index) => (
                <tr
                  key={`${row.host}-${row.port}-${index}`}
                  className="border-t border-fluent-border align-top"
                >
                  <td className="py-1.5 pr-3">
                    <span className="text-fluent-text">
                      {row.host}:{row.port}
                    </span>
                    {row.error && (
                      <span
                        className="mt-0.5 block max-w-[220px] truncate text-fluent-error"
                        title={row.error}
                      >
                        {row.error}
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 pr-3 tabular-nums text-fluent-text">
                    {formatMs(row.dnsMs)}
                  </td>
                  <td className="py-1.5 pr-3 tabular-nums text-fluent-text">
                    {formatMs(row.connectMs)}
                  </td>
                  <td className="py-1.5">
                    {row.ok ? <Badge tone="success">OK</Badge> : <Badge tone="error">Fallo</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}