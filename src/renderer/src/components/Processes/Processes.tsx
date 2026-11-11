import { useState, useEffect } from 'react'
import { useAppStore } from '../../store/app.store'
import {
  RefreshCw, X, Search, AlertTriangle, Bot, Loader2, Trash2,
  Cpu, Server, Play, Square, Ban, SearchX
} from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button, IconButton } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import { Tabs } from '../ui/Tabs'
import { TextField } from '../ui/TextField'
import type { ProcessInfo, ServiceInfo, ProcessAIVerdict } from '../../../../shared/types'

/** Returns `singular` when n === 1, otherwise `plural`. */
function pl(n: number, singular: string, plural: string): string {
  return n === 1 ? singular : plural
}

const TABS = [
  { id: 'processes', label: 'Procesos', icon: Cpu },
  { id: 'services', label: 'Servicios', icon: Server }
]

const STATUS_TONES: Record<ServiceInfo['status'], 'neutral' | 'accent' | 'success' | 'warning' | 'error'> = {
  Running: 'success',
  Stopped: 'error',
  Paused: 'warning',
  StartPending: 'accent',
  StopPending: 'warning'
}

export function Processes() {
  const {
    processes, services, setProcesses, setServices,
    processAIVerdicts, setProcessAIVerdicts,
    addNotification, setLoading, loading, requestConfirm
  } = useAppStore()
  const [tab, setTab] = useState<'processes' | 'services'>('processes')
  const [filter, setFilter] = useState('')
  const [analyzingAI, setAnalyzingAI] = useState(false)

  const isLoading = loading['processes']

  const refresh = async () => {
    setLoading('processes', true)
    try {
      if (tab === 'processes') {
        const ps = await window.electronAPI?.getProcesses() as ProcessInfo[]
        if (ps) setProcesses(ps)
      } else {
        const svcs = await window.electronAPI?.getServices() as ServiceInfo[]
        if (svcs) setServices(svcs)
      }
    } finally {
      setLoading('processes', false)
    }
  }

  useEffect(() => { refresh() }, [tab])

  const handleKill = async (pid: number, name: string) => {
    const confirmed = await requestConfirm({
      title: '¿Terminar proceso?',
      description: `Se terminará el proceso "${name}" (PID ${pid}). Los datos no guardados podrían perderse.`,
      confirmLabel: 'Terminar',
      variant: 'danger'
    })
    if (!confirmed) return
    const result = await window.electronAPI?.killProcess(pid) as { success: boolean; error?: string }
    if (result?.success) {
      addNotification({ type: 'success', message: `Proceso "${name}" terminado` })
      refresh()
    } else {
      addNotification({ type: 'error', message: result?.error ?? 'Error al terminar proceso' })
    }
  }

  const handleService = async (name: string, action: 'start' | 'stop' | 'disable') => {
    const labels = { start: 'iniciar', stop: 'detener', disable: 'deshabilitar' }
    const confirmed = await requestConfirm({
      title: `¿Deseas ${labels[action]} el servicio?`,
      description:
        action === 'disable'
          ? `Servicio: "${name}". Pasará a inicio Deshabilitado y no arrancará con Windows; si está en ejecución ahora, seguirá hasta que lo detengas o reinicies. El Historial guardará el tipo de inicio y el estado actuales para poder revertirlo.`
          : `Servicio: "${name}". La acción quedará registrada en el Historial y podrás deshacerla.`,
      confirmLabel: labels[action].charAt(0).toUpperCase() + labels[action].slice(1),
      variant: action === 'disable' ? 'warning' : 'info'
    })
    if (!confirmed) return
    const result = await window.electronAPI?.setService(name, action) as { success: boolean; error?: string }
    if (result?.success) {
      addNotification({ type: 'success', message: `Servicio "${name}": ${action}` })
      refresh()
    } else {
      addNotification({ type: 'error', message: result?.error ?? 'Error en servicio' })
    }
  }

  const handleAnalyzeAI = async () => {
    if (!processes.length) return
    setAnalyzingAI(true)
    try {
      const result = await window.electronAPI?.analyzeProcesses(processes) as {
        verdicts: ProcessAIVerdict[]
        error?: string
      }
      if (result?.verdicts?.length) {
        setProcessAIVerdicts(result.verdicts)
        const disposable = result.verdicts.filter((v) => v.verdict === 'disposable').length
        addNotification({
          type: disposable > 0 ? 'warning' : 'success',
          message: `Análisis IA: ${disposable} ${pl(disposable, 'proceso prescindible', 'procesos prescindibles')} detectado${pl(disposable, '', 's')}`
        })
      }
      if (result?.error) {
        addNotification({ type: 'warning', message: 'Análisis en modo offline (sin API key)' })
      }
    } finally {
      setAnalyzingAI(false)
    }
  }

  const handleKillAllDisposable = async () => {
    const disposable = processAIVerdicts.filter((v) => v.verdict === 'disposable')
    if (!disposable.length) return
    const confirmed = await requestConfirm({
      title: '¿Terminar procesos prescindibles?',
      description: `Se terminarán ${disposable.length} ${pl(disposable.length, 'proceso marcado', 'procesos marcados')} como ${pl(disposable.length, 'prescindible', 'prescindibles')}.`,
      confirmLabel: 'Terminar todos',
      variant: 'danger'
    })
    if (!confirmed) return

    let killed = 0
    for (const v of disposable) {
      const result = await window.electronAPI?.killProcess(v.pid) as { success: boolean }
      if (result?.success) killed++
    }

    addNotification({ type: 'success', message: `${killed} ${pl(killed, 'proceso terminado', 'procesos terminados')}` })
    setProcessAIVerdicts([])
    refresh()
  }

  const verdictMap = new Map(processAIVerdicts.map((v) => [v.pid, v]))
  const disposableCount = processAIVerdicts.filter((v) => v.verdict === 'disposable').length

  const filteredProcesses = processes.filter(
    (p) => p.name.toLowerCase().includes(filter.toLowerCase())
  )
  const filteredServices = services.filter(
    (s) => s.displayName.toLowerCase().includes(filter.toLowerCase())
  )

  return (
    <div className="space-y-4">
      <PageHeader
        title="Procesos y servicios"
        description="Gestiona los procesos en ejecución y los servicios del sistema"
        actions={
          <>
            {tab === 'processes' && disposableCount > 0 && (
              <Button variant="danger" onClick={handleKillAllDisposable}>
                <Trash2 size={14} />
                Terminar prescindibles ({disposableCount})
              </Button>
            )}
            {tab === 'processes' && (
              <Button variant="secondary" onClick={handleAnalyzeAI} disabled={analyzingAI || isLoading}>
                {analyzingAI ? <Loader2 size={14} className="animate-spin" /> : <Bot size={14} />}
                Analizar con IA
              </Button>
            )}
            <Button variant="secondary" onClick={refresh} disabled={isLoading}>
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
              Actualizar
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={TABS} active={tab} onChange={(id) => setTab(id as 'processes' | 'services')} />
        <div className="w-full sm:w-72">
          <TextField
            icon={Search}
            type="text"
            aria-label={tab === 'processes' ? 'Buscar procesos' : 'Buscar servicios'}
            placeholder={`Buscar ${tab === 'processes' ? 'procesos' : 'servicios'}…`}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
      </div>

      {tab === 'processes' && (
        filteredProcesses.length === 0 ? (
          <EmptyState
            icon={isLoading ? Loader2 : SearchX}
            title={isLoading ? 'Cargando…' : 'No se encontraron procesos'}
          />
        ) : (
          <div className="card overflow-hidden p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-fluent-border bg-fluent-surface text-xs text-fluent-textMuted">
                  <th className="px-4 py-2 text-left font-medium">Proceso</th>
                  <th className="w-24 px-4 py-2 text-right font-medium">CPU</th>
                  <th className="w-28 px-4 py-2 text-right font-medium">RAM</th>
                  {processAIVerdicts.length > 0 && (
                    <th className="w-32 px-4 py-2 text-center font-medium">IA</th>
                  )}
                  <th className="w-20 px-4 py-2 text-center font-medium">Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredProcesses.map((p) => {
                  const verdict = verdictMap.get(p.pid)
                  return (
                    <tr
                      key={p.pid}
                      className={`border-b border-fluent-border/50 transition-colors last:border-b-0 hover:bg-fluent-card ${
                        verdict?.verdict === 'disposable' ? 'bg-fluent-error/5' : ''
                      }`}
                    >
                      <td className="px-4 py-2">
                        <div className="font-medium text-fluent-text">{p.name}</div>
                        {verdict?.reason && (
                          <div className="mt-0.5 text-xs text-fluent-textMuted">{verdict.reason}</div>
                        )}
                        {!verdict?.reason && p.description && (
                          <div className="mt-0.5 text-xs text-fluent-textMuted">{p.description}</div>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <span className={`font-mono text-xs tabular-nums ${p.cpuPercent > 20 ? 'text-fluent-warning' : 'text-fluent-text'}`}>
                          {p.cpuPercent.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right">
                        <span className="font-mono text-xs tabular-nums text-fluent-text">{p.ramMB} MB</span>
                      </td>
                      {processAIVerdicts.length > 0 && (
                        <td className="px-4 py-2 text-center">
                          {verdict ? (
                            <VerdictBadge verdict={verdict.verdict} />
                          ) : (
                            <span className="text-xs text-fluent-textMuted">—</span>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-2 text-center">
                        {p.canTerminate ? (
                          <IconButton label={`Terminar ${p.name}`} onClick={() => handleKill(p.pid, p.name)}>
                            <X size={14} />
                          </IconButton>
                        ) : (
                          <Badge tone="neutral">
                            <AlertTriangle size={12} />
                            Sistema
                          </Badge>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === 'services' && (
        filteredServices.length === 0 ? (
          <EmptyState
            icon={isLoading ? Loader2 : SearchX}
            title={isLoading ? 'Cargando…' : 'No se encontraron servicios'}
          />
        ) : (
          <div className="card overflow-hidden p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-fluent-border bg-fluent-surface text-xs text-fluent-textMuted">
                  <th className="px-4 py-2 text-left font-medium">Servicio</th>
                  <th className="w-32 px-4 py-2 text-center font-medium">Estado</th>
                  <th className="w-28 px-4 py-2 text-center font-medium">Tipo inicio</th>
                  <th className="w-28 px-4 py-2 text-center font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredServices.map((s) => (
                  <tr
                    key={s.name}
                    className="border-b border-fluent-border/50 transition-colors last:border-b-0 hover:bg-fluent-card"
                  >
                    <td className="px-4 py-2">
                      <div className="font-medium text-fluent-text">{s.displayName}</div>
                      <div className="mt-0.5 font-mono text-xs text-fluent-textMuted">{s.name}</div>
                    </td>
                    <td className="px-4 py-2 text-center">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="px-4 py-2 text-center">
                      <span className="text-xs text-fluent-textMuted">{s.startType}</span>
                    </td>
                    <td className="px-4 py-2 text-center">
                      {s.canOptimize ? (
                        <div className="flex items-center justify-center gap-1">
                          {s.status === 'Stopped' && (
                            <IconButton label={`Iniciar ${s.displayName}`} onClick={() => handleService(s.name, 'start')}>
                              <Play size={14} />
                            </IconButton>
                          )}
                          {s.status === 'Running' && (
                            <IconButton label={`Detener ${s.displayName}`} onClick={() => handleService(s.name, 'stop')}>
                              <Square size={14} />
                            </IconButton>
                          )}
                          {s.startType !== 'Disabled' && (
                            <IconButton label={`Deshabilitar ${s.displayName}`} onClick={() => handleService(s.name, 'disable')}>
                              <Ban size={14} />
                            </IconButton>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-fluent-textMuted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  )
}

function VerdictBadge({ verdict }: { verdict: ProcessAIVerdict['verdict'] }) {
  if (verdict === 'disposable') return <Badge tone="error">Prescindible</Badge>
  if (verdict === 'useful') return <Badge tone="success">Útil</Badge>
  return <Badge tone="neutral">Desconocido</Badge>
}

function StatusBadge({ status }: { status: ServiceInfo['status'] }) {
  return <Badge tone={STATUS_TONES[status] ?? 'neutral'}>{status}</Badge>
}
