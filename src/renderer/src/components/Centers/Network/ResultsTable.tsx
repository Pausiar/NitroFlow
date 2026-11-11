import { useMemo, useState } from 'react'
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Loader2,
  Radar,
  RotateCcw,
  Search,
  SearchX
} from 'lucide-react'
import type { RustNetworkProbe } from '../../../../../shared/types'
import { formatMs } from '../../../lib/format'
import { Badge } from '../../ui/Badge'
import { IconButton } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { TextField } from '../../ui/TextField'
import { hostKey } from './hosts'
import { Panel, num } from './parts'

type SortKey = 'host' | 'dnsMs' | 'connectMs' | 'totalMs' | 'ok'
type Direction = 'asc' | 'desc'

interface Props {
  results: RustNetworkProbe[]
  probing: boolean
  busyKey: string | null
  onReprobe: (host: string, port: number) => void
}

function totalMs(row: RustNetworkProbe): number | null {
  const dns = num(row.dnsMs)
  const connect = num(row.connectMs)
  return dns !== null && connect !== null ? dns + connect : null
}

function sortValue(row: RustNetworkProbe, key: SortKey): number | null {
  if (key === 'dnsMs') return num(row.dnsMs)
  if (key === 'connectMs') return num(row.connectMs)
  if (key === 'totalMs') return totalMs(row)
  return row.ok ? 1 : 0
}

interface SortHeaderProps {
  label: string
  column: SortKey
  active: boolean
  direction: Direction
  onSort: (key: SortKey) => void
  align?: 'left' | 'right'
}

function SortHeader({ label, column, active, direction, onSort, align = 'left' }: SortHeaderProps) {
  return (
    <th
      scope="col"
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`px-3 py-1.5 font-medium ${align === 'right' ? 'text-right' : 'text-left'}`}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex items-center gap-1 hover:text-fluent-text ${
          align === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
        {label}
        {active ? (
          direction === 'asc' ? (
            <ChevronUp size={12} />
          ) : (
            <ChevronDown size={12} />
          )
        ) : (
          <ArrowUpDown size={12} className="opacity-40" />
        )}
      </button>
    </th>
  )
}

/** Tabla de resultados reales: lo que no se pudo medir se muestra como «—». */
export function ResultsTable({ results, probing, busyKey, onReprobe }: Props) {
  const [filter, setFilter] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('host')
  const [direction, setDirection] = useState<Direction>('asc')

  const onSort = (key: SortKey): void => {
    if (key === sortKey) {
      setDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
      return
    }
    setSortKey(key)
    setDirection(key === 'host' ? 'asc' : 'desc')
  }

  const rows = useMemo(() => {
    const needle = filter.trim().toLowerCase()
    const filtered = needle
      ? results.filter((row) => row.host.toLowerCase().includes(needle))
      : results.slice()
    const factor = direction === 'asc' ? 1 : -1
    return filtered.sort((a, b) => {
      if (sortKey === 'host') return a.host.localeCompare(b.host) * factor
      const left = sortValue(a, sortKey)
      const right = sortValue(b, sortKey)
      // Los valores no medidos van siempre al final, en ambos sentidos.
      if (left === null && right === null) return 0
      if (left === null) return 1
      if (right === null) return -1
      return (left - right) * factor
    })
  }, [results, filter, sortKey, direction])

  return (
    <Panel
      title="Resultados del sondeo"
      actions={
        results.length > 0 ? (
          <div className="w-full sm:w-64">
            <TextField
              icon={Search}
              type="text"
              value={filter}
              placeholder="Filtrar hosts…"
              aria-label="Filtrar resultados por host"
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>
        ) : undefined
      }
    >
      {results.length === 0 ? (
        <EmptyState
          icon={Radar}
          title="Sin sondeos todavía"
          description="Pulsa «Sondear» para medir la resolución DNS y la conexión TCP de tus hosts. Cada host tiene un presupuesto de 3 s."
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Ningún host coincide con el filtro"
          description="Borra el filtro para volver a ver todos los resultados."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-fluent-border text-xs text-fluent-textMuted">
                <SortHeader
                  label="Host"
                  column="host"
                  active={sortKey === 'host'}
                  direction={direction}
                  onSort={onSort}
                />
                <th scope="col" className="px-3 py-1.5 text-right font-medium">
                  Puerto
                </th>
                <SortHeader
                  label="DNS"
                  column="dnsMs"
                  active={sortKey === 'dnsMs'}
                  direction={direction}
                  onSort={onSort}
                  align="right"
                />
                <SortHeader
                  label="Conexión"
                  column="connectMs"
                  active={sortKey === 'connectMs'}
                  direction={direction}
                  onSort={onSort}
                  align="right"
                />
                <SortHeader
                  label="Total"
                  column="totalMs"
                  active={sortKey === 'totalMs'}
                  direction={direction}
                  onSort={onSort}
                  align="right"
                />
                <SortHeader
                  label="Estado"
                  column="ok"
                  active={sortKey === 'ok'}
                  direction={direction}
                  onSort={onSort}
                />
                <th scope="col" className="px-3 py-1.5 text-left font-medium">
                  Error
                </th>
                <th scope="col" className="py-1.5 pl-3 text-center font-medium">
                  <span className="sr-only">Volver a sondear</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const key = hostKey(row.host, row.port)
                const busy = busyKey === key
                return (
                  <tr
                    key={key}
                    className="border-b border-fluent-border/50 transition-colors last:border-b-0 hover:bg-fluent-card"
                  >
                    <td className="max-w-[16rem] truncate px-3 py-2 font-medium text-fluent-text" title={row.host}>
                      {row.host}
                    </td>
                    <td className="px-3 py-2 text-right text-xs tabular-nums text-fluent-textMuted">
                      {row.port}
                    </td>
                    <td className="px-3 py-2 text-right text-xs tabular-nums text-fluent-text">
                      {formatMs(num(row.dnsMs))}
                    </td>
                    <td className="px-3 py-2 text-right text-xs tabular-nums text-fluent-text">
                      {formatMs(num(row.connectMs))}
                    </td>
                    <td className="px-3 py-2 text-right text-xs tabular-nums text-fluent-textMuted">
                      {formatMs(totalMs(row))}
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={row.ok ? 'success' : 'error'}>
                        {row.ok ? 'Correcto' : 'Fallido'}
                      </Badge>
                    </td>
                    <td className="max-w-[20rem] px-3 py-2">
                      {row.error ? (
                        <span
                          className="block truncate text-xs text-fluent-error"
                          title={row.error}
                        >
                          {row.error}
                        </span>
                      ) : (
                        <span className="text-xs text-fluent-textMuted">—</span>
                      )}
                    </td>
                    <td className="py-2 pl-3 text-center">
                      <IconButton
                        label={`Volver a sondear ${row.host}:${row.port}`}
                        onClick={() => onReprobe(row.host, row.port)}
                        disabled={probing || busy}
                      >
                        {busy ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <RotateCcw size={14} />
                        )}
                      </IconButton>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
