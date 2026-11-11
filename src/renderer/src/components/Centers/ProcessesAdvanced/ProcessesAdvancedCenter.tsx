import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bot,
  Cpu,
  Loader2,
  Lock,
  MemoryStick,
  RefreshCw,
  Search,
  SearchX,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react'
import { useAppStore } from '../../../store/app.store'
import { isUnavailable } from '../../../lib/rust'
import { formatBytes, formatMs } from '../../../lib/format'
import { Badge } from '../../ui/Badge'
import { Button, IconButton } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { PageHeader } from '../../ui/PageHeader'
import { Switch } from '../../ui/Switch'
import { Tabs } from '../../ui/Tabs'
import { TextField } from '../../ui/TextField'
import type { ProcessAIVerdict, RustSystemInfo } from '../../../../../shared/types'
import { canKillProcess, CRITICAL_SERVICE_NAMES, PROTECTED_PROCESS_NAMES, protectionReason } from './protection'
import { useProcessList } from './useProcessList'

type SortKey = 'name' | 'pid' | 'cpu' | 'ram'
type SortDir = 'asc' | 'desc'
type FilterId = 'all' | 'killable' | 'protected' | 'disposable'

const FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'killable', label: 'Terminables' },
  { id: 'protected', label: 'Protegidos' },
  { id: 'disposable', label: 'Prescindibles (IA)' }
]

const INTERVALS = [
  { value: 3000, label: 'Cada 3 s' },
  { value: 5000, label: 'Cada 5 s' },
  { value: 10000, label: 'Cada 10 s' },
  { value: 30000, label: 'Cada 30 s' }
]

const SELECT_CLASS =
  'h-8 rounded-fluent border border-fluent-border bg-fluent-surface px-2.5 text-sm text-fluent-text transition-colors duration-150 focus:border-fluent-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50'

const MB = 1024 * 1024

function SortHeader({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
  align = 'left',
  className = ''
}: {
  label: string
  sortKey: SortKey
  activeKey: SortKey
  dir: SortDir
  onSort: (key: SortKey) => void
  align?: 'left' | 'right'
  className?: string
}) {
  const active = activeKey === sortKey
  return (
    <th
      scope="col"
      aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`px-3 py-2 font-medium ${align === 'right' ? 'text-right' : 'text-left'} ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium transition-colors duration-150 hover:text-fluent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 ${
          active ? 'text-fluent-text' : 'text-fluent-textMuted'
        }`}
      >
        {label}
        {active ? (
          dir === 'asc' ? (
            <ArrowUp size={11} />
          ) : (
            <ArrowDown size={11} />
          )
        ) : (
          <ArrowUpDown size={11} className="opacity-50" />
        )}
      </button>
    </th>
  )
}

function VerdictBadge({ verdict }: { verdict: ProcessAIVerdict['verdict'] }) {
  if (verdict === 'disposable') return <Badge tone="error">Prescindible</Badge>
  if (verdict === 'useful') return <Badge tone="success">Útil</Badge>
  return <Badge tone="neutral">Desconocido</Badge>
}

export function ProcessesAdvancedCenter() {
  const addNotification = useAppStore((state) => state.addNotification)
  const verdicts = useAppStore((state) => state.processAIVerdicts)
  const setVerdicts = useAppStore((state) => state.setProcessAIVerdicts)
  const hasAiKey = useAppStore((state) => Boolean(state.settings.nvidiaApiKey))

  const [autoRefresh, setAutoRefresh] = useState(true)
  const [intervalMs, setIntervalMs] = useState(5000)
  const { processes, loading, killing, error, lastUpdated, refresh, kill } = useProcessList({
    autoRefreshMs: autoRefresh ? intervalMs : null
  })

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<FilterId>('all')
  const [sortKey, setSortKey] = useState<SortKey>('cpu')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [selected, setSelected] = useState<number[]>([])
  const [analyzing, setAnalyzing] = useState(false)
  const [showProtected, setShowProtected] = useState(false)
  const [rustInfo, setRustInfo] = useState<RustSystemInfo | null>(null)
  const [rustError, setRustError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  // Hardware context comes from the Rust core; when it is missing we say so
  // instead of showing invented totals.
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const api = window.electronAPI
      if (!api?.rust?.systemInfo) {
        setRustError('El núcleo Rust no está disponible en este equipo.')
        return
      }
      try {
        const info = await api.rust.systemInfo()
        if (cancelled) return
        if (isUnavailable(info)) {
          setRustInfo(null)
          setRustError(info.error)
        } else {
          setRustInfo(info)
          setRustError(null)
        }
      } catch (err) {
        if (!cancelled) setRustError(err instanceof Error ? err.message : String(err))
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const verdictMap = useMemo(() => new Map(verdicts.map((v) => [v.pid, v])), [verdicts])
  const totalBytes = rustInfo?.memory.totalBytes ?? null

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = processes.filter((p) => {
      if (needle) {
        const haystack = `${p.name} ${p.description} ${p.path} ${p.pid}`.toLowerCase()
        if (!haystack.includes(needle)) return false
      }
      if (filter === 'killable') return canKillProcess(p)
      if (filter === 'protected') return !canKillProcess(p)
      if (filter === 'disposable') return verdictMap.get(p.pid)?.verdict === 'disposable'
      return true
    })

    const factor = sortDir === 'asc' ? 1 : -1
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'name':
          return factor * a.name.localeCompare(b.name, 'es')
        case 'pid':
          return factor * (a.pid - b.pid)
        case 'ram':
          return factor * (a.ramMB - b.ramMB)
        default:
          return factor * (a.cpuPercent - b.cpuPercent)
      }
    })
  }, [processes, query, filter, sortKey, sortDir, verdictMap])

  // Selections must never survive a refresh that removed the process.
  useEffect(() => {
    setSelected((prev) => prev.filter((pid) => processes.some((p) => p.pid === pid && canKillProcess(p))))
  }, [processes])

  const killableRows = rows.filter(canKillProcess)
  const selectedProcesses = processes.filter((p) => selected.includes(p.pid))
  const selectedBytes = selectedProcesses.reduce((sum, p) => sum + p.ramMB * MB, 0)
  const allVisibleSelected =
    killableRows.length > 0 && killableRows.every((p) => selected.includes(p.pid))
  const totalRamBytes = processes.reduce((sum, p) => sum + p.ramMB * MB, 0)
  const totalCpu = processes.reduce((sum, p) => sum + p.cpuPercent, 0)
  const disposable = processes.filter(
    (p) => verdictMap.get(p.pid)?.verdict === 'disposable' && canKillProcess(p)
  )
  // A background read must not lock the table: only real actions disable it.
  const busy = killing || analyzing

  const onSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir(key === 'name' ? 'asc' : 'desc')
    }
  }

  const toggleRow = (pid: number) =>
    setSelected((prev) => (prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]))

  const toggleAllVisible = (checked: boolean) =>
    setSelected((prev) =>
      checked
        ? [...new Set([...prev, ...killableRows.map((p) => p.pid)])]
        : prev.filter((pid) => !killableRows.some((p) => p.pid === pid))
    )

  const analyze = async () => {
    if (processes.length === 0) return
    const api = window.electronAPI
    if (!api?.analyzeProcesses) {
      addNotification({ type: 'error', message: 'El análisis de procesos no está disponible.' })
      return
    }
    setAnalyzing(true)
    try {
      const result = (await api.analyzeProcesses(processes)) as
        | { verdicts?: ProcessAIVerdict[]; error?: string }
        | undefined
      if (result?.verdicts?.length) {
        setVerdicts(result.verdicts)
        const count = result.verdicts.filter((v) => v.verdict === 'disposable').length
        addNotification({
          type: count > 0 ? 'warning' : 'success',
          message: `Análisis IA: ${count} ${count === 1 ? 'proceso prescindible' : 'procesos prescindibles'}`
        })
      } else {
        addNotification({ type: 'warning', message: 'El análisis no devolvió veredictos.' })
      }
      if (result?.error) {
        addNotification({ type: 'warning', message: `Análisis en modo local: ${result.error}` })
      }
    } finally {
      setAnalyzing(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Procesos avanzados"
        description="Tabla viva con CPU, memoria y ruta real de cada proceso. Los procesos y servicios críticos de Windows están protegidos: nunca se ofrecen para cerrar."
        actions={
          <>
            {disposable.length > 0 && (
              <Button variant="danger" onClick={() => void kill(disposable)} disabled={busy}>
                <Trash2 size={14} />
                Terminar prescindibles ({disposable.length})
              </Button>
            )}
            <Button variant="secondary" onClick={() => void analyze()} disabled={busy || processes.length === 0}>
              {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Bot size={14} />}
              Analizar con IA
            </Button>
            <Button variant="secondary" onClick={() => void refresh()} disabled={busy}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Actualizar
            </Button>
          </>
        }
      />

      {rustError && (
        <div className="flex items-start gap-2 rounded-fluent border border-fluent-warning/30 bg-fluent-warning/10 p-3 text-sm text-fluent-text">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-fluent-warning" />
          <div className="min-w-0 space-y-1">
            <p className="leading-relaxed">
              El núcleo Rust no está disponible en este equipo, así que no se muestran el modelo de
              CPU ni la memoria total. La tabla de procesos la sigue leyendo Windows y funciona igual.
            </p>
            <p className="break-words font-mono text-[11px] text-fluent-textMuted">{rustError}</p>
          </div>
        </div>
      )}

      <div className="card grid grid-cols-2 divide-fluent-border p-0 sm:grid-cols-4 sm:divide-x">
        <div className="flex items-center gap-2.5 border-b border-fluent-border p-3 sm:border-b-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-accent/10 text-fluent-accent">
            <Cpu size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-fluent-textMuted">Procesos</p>
            <p className="text-base font-semibold tabular-nums text-fluent-text">{processes.length}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 border-b border-fluent-border p-3 sm:border-b-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-success/10 text-fluent-success">
            <MemoryStick size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-fluent-textMuted">RAM sumada</p>
            <p className="text-base font-semibold tabular-nums text-fluent-text">
              {formatBytes(totalRamBytes)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 p-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-warning/10 text-fluent-warning">
            <ArrowUpDown size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-fluent-textMuted">CPU sumada</p>
            <p className="text-base font-semibold tabular-nums text-fluent-text">
              {totalCpu.toFixed(1)}%
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 p-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-card text-fluent-textMuted">
            <RefreshCw size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-fluent-textMuted">Última lectura</p>
            <p className="text-sm font-medium tabular-nums text-fluent-text">
              {lastUpdated ? `hace ${formatMs(Math.max(0, now - lastUpdated))}` : '—'}
            </p>
          </div>
        </div>
      </div>

      {rustInfo && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-fluent border border-fluent-border bg-fluent-surface px-3 py-2 text-xs text-fluent-textMuted">
          <span className="inline-flex items-center gap-1.5">
            <Cpu size={13} />
            <span className="text-fluent-text">{rustInfo.cpu.model}</span>
            {rustInfo.cpu.cores} núcleos · {rustInfo.cpu.threads} hilos
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MemoryStick size={13} />
            <span className="text-fluent-text">{formatBytes(rustInfo.memory.totalBytes)}</span>
            de RAM total · {formatBytes(rustInfo.memory.availableBytes)} disponibles
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={FILTERS} active={filter} onChange={(id) => setFilter(id as FilterId)} />
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-64">
            <TextField
              icon={Search}
              type="text"
              aria-label="Buscar procesos por nombre, ruta o PID"
              placeholder="Nombre, ruta o PID…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-fluent-textMuted">
            <Switch
              checked={autoRefresh}
              onChange={setAutoRefresh}
              label="Actualización automática de la tabla"
            />
            Tabla viva
          </label>
          {autoRefresh && (
            <select
              aria-label="Intervalo de actualización"
              className={SELECT_CLASS}
              value={intervalMs}
              onChange={(e) => setIntervalMs(Number(e.target.value))}
            >
              {INTERVALS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {verdicts.length > 0 && (
        <p className="text-xs leading-relaxed text-fluent-textMuted">
          {hasAiKey
            ? 'Veredictos del modelo de IA configurado. Cubre los 30 procesos terminables con más consumo; son una recomendación, no una orden.'
            : 'Sin API key de IA: los veredictos vienen de heurísticas locales sobre los 30 procesos terminables con más consumo.'}
        </p>
      )}

      {error ? (
        <EmptyState
          icon={AlertTriangle}
          title="No se pudo leer la lista de procesos"
          description={error}
          action={
            <Button variant="secondary" onClick={() => void refresh()} disabled={busy}>
              <RefreshCw size={14} />
              Reintentar
            </Button>
          }
        />
      ) : loading && processes.length === 0 ? (
        <EmptyState
          icon={Loader2}
          title="Leyendo procesos de Windows…"
          description="La primera lectura toma dos muestras de CPU para calcular el porcentaje real."
        />
      ) : processes.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Windows no devolvió ningún proceso"
          description="NitroFlow no inventa datos: si la lectura falla o PowerShell no responde, la tabla queda vacía. Vuelve a intentarlo."
          action={
            <Button variant="secondary" onClick={() => void refresh()} disabled={busy}>
              <RefreshCw size={14} />
              Reintentar
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Ningún proceso coincide con el filtro"
          description="Prueba con otro texto o vuelve a la pestaña «Todos»."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQuery('')
                setFilter('all')
              }}
            >
              Quitar filtros
            </Button>
          }
        />
      ) : (
        <div className="card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-fluent-border bg-fluent-surface text-xs text-fluent-textMuted">
                  <th scope="col" className="w-9 px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos los procesos terminables visibles"
                      className="h-3.5 w-3.5 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
                      checked={allVisibleSelected}
                      disabled={killableRows.length === 0 || busy}
                      onChange={(e) => toggleAllVisible(e.target.checked)}
                    />
                  </th>
                  <SortHeader label="Proceso" sortKey="name" activeKey={sortKey} dir={sortDir} onSort={onSort} />
                  <SortHeader
                    label="CPU"
                    sortKey="cpu"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={onSort}
                    align="right"
                    className="w-20"
                  />
                  <SortHeader
                    label="RAM"
                    sortKey="ram"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={onSort}
                    align="right"
                    className="w-28"
                  />
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Ruta
                  </th>
                  {verdicts.length > 0 && (
                    <th scope="col" className="w-28 px-3 py-2 text-center font-medium">
                      IA
                    </th>
                  )}
                  <SortHeader
                    label="PID"
                    sortKey="pid"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={onSort}
                    align="right"
                    className="w-20"
                  />
                  <th scope="col" className="w-24 px-3 py-2 text-center font-medium">
                    Acción
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const killable = canKillProcess(p)
                  const verdict = verdictMap.get(p.pid)
                  const ramBytes = p.ramMB * MB
                  const ramPercent =
                    totalBytes && totalBytes > 0 ? (ramBytes / totalBytes) * 100 : null
                  return (
                    <tr
                      key={p.pid}
                      className={`border-b border-fluent-border/50 transition-colors duration-150 last:border-b-0 hover:bg-fluent-card ${
                        verdict?.verdict === 'disposable' ? 'bg-fluent-error/5' : ''
                      }`}
                    >
                      <td className="px-3 py-2 align-top">
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${p.name}`}
                          className="mt-1 h-3.5 w-3.5 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 disabled:opacity-40"
                          checked={selected.includes(p.pid)}
                          disabled={!killable || busy}
                          onChange={() => toggleRow(p.pid)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-fluent-text">{p.name}</div>
                        {(verdict?.reason || p.description) && (
                          <div className="mt-0.5 max-w-md truncate text-xs text-fluent-textMuted">
                            {verdict?.reason || p.description}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            p.cpuPercent > 20 ? 'text-fluent-warning' : 'text-fluent-text'
                          }`}
                        >
                          {p.cpuPercent.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span className="font-mono text-xs tabular-nums text-fluent-text">
                          {formatBytes(ramBytes)}
                        </span>
                        {ramPercent !== null && (
                          <span className="block font-mono text-[11px] tabular-nums text-fluent-textMuted">
                            {ramPercent.toFixed(1)}%
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {p.path ? (
                          <span
                            title={p.path}
                            className="block max-w-[260px] truncate font-mono text-[11px] text-fluent-textMuted"
                          >
                            {p.path}
                          </span>
                        ) : (
                          <span className="text-[11px] text-fluent-textMuted">
                            Windows no expone la ruta
                          </span>
                        )}
                      </td>
                      {verdicts.length > 0 && (
                        <td className="px-3 py-2 text-center">
                          {verdict ? (
                            <VerdictBadge verdict={verdict.verdict} />
                          ) : (
                            <span className="text-xs text-fluent-textMuted">—</span>
                          )}
                        </td>
                      )}
                      <td className="px-3 py-2 text-right font-mono text-xs tabular-nums text-fluent-textMuted">
                        {p.pid}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {killable ? (
                          <IconButton
                            label={`Terminar ${p.name} (PID ${p.pid})`}
                            onClick={() => void kill([p])}
                            disabled={busy}
                          >
                            <X size={14} />
                          </IconButton>
                        ) : (
                          <span title={protectionReason(p)}>
                            <Badge tone="neutral">
                              <Lock size={11} />
                              Protegido
                            </Badge>
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selected.length > 0 && (
        <div className="card sticky bottom-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-fluent-textMuted">
            {selected.length} {selected.length === 1 ? 'proceso seleccionado' : 'procesos seleccionados'} ·{' '}
            {formatBytes(selectedBytes)} de RAM
          </p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => setSelected([])} disabled={busy}>
              Quitar selección
            </Button>
            <Button variant="danger" onClick={() => void kill(selectedProcesses)} disabled={busy}>
              {killing ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
              Cerrar seleccionados ({selected.length})
            </Button>
          </div>
        </div>
      )}

      <div className="card space-y-2">
        <div className="flex items-start gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-success/10 text-fluent-success">
            <ShieldCheck size={15} />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-fluent-text">
              Protección de procesos críticos
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-fluent-textMuted">
              El núcleo rechaza terminar estos procesos aunque se lo pida la interfaz, y NitroFlow
              tampoco puede terminarse a sí mismo. Los servicios críticos de Windows nunca se ofrecen
              para detener ni deshabilitar.
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-expanded={showProtected}
          onClick={() => setShowProtected((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-[11px] font-medium text-fluent-textMuted transition-colors duration-150 hover:text-fluent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
        >
          <ArrowDown
            size={12}
            className={`transition-transform duration-150 ${showProtected ? 'rotate-180' : ''}`}
          />
          {showProtected ? 'Ocultar listas' : 'Ver listas de procesos y servicios protegidos'}
        </button>
        {showProtected && (
          <div className="grid grid-cols-1 gap-3 border-t border-fluent-border pt-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-fluent-text">Procesos protegidos</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {PROTECTED_PROCESS_NAMES.map((name) => (
                  <span
                    key={name}
                    className="rounded border border-fluent-border bg-fluent-card px-1.5 py-0.5 font-mono text-[11px] text-fluent-textMuted"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-fluent-text">Servicios críticos</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {CRITICAL_SERVICE_NAMES.map((name) => (
                  <span
                    key={name}
                    className="rounded border border-fluent-border bg-fluent-card px-1.5 py-0.5 font-mono text-[11px] text-fluent-textMuted"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}