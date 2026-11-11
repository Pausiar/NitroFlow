import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Gamepad2,
  History as HistoryIcon,
  Info,
  Loader2,
  Lock,
  MemoryStick,
  RefreshCw,
  Scale,
  SearchX,
  Trash2,
  Undo2,
  Zap
} from 'lucide-react'
import { useAppStore } from '../../../store/app.store'
import { isUnavailable } from '../../../lib/rust'
import { formatBytes } from '../../../lib/format'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { PageHeader } from '../../ui/PageHeader'
import { Switch } from '../../ui/Switch'
import { Tabs } from '../../ui/Tabs'
import type {
  ActionHistory,
  OptimizerStatus,
  PerformanceMode,
  RustSystemInfo,
  UndoPayload
} from '../../../../../shared/types'
import { canKillProcess, protectionReason } from '../ProcessesAdvanced/protection'
import { useProcessList } from '../ProcessesAdvanced/useProcessList'
import { groupMatches, matchGameProcesses } from './gameProcesses'
import { MODE_COMMON_NOTES, MODE_LABEL, MODE_SPEC_BY_ID, MODE_SPECS } from './modeDetails'

const MODE_TABS = MODE_SPECS.map((spec) => ({
  id: spec.id,
  label: spec.label,
  icon: spec.id === 'gaming' ? Gamepad2 : spec.id === 'performance' ? Zap : Scale
}))

const MODE_ICON: Record<PerformanceMode, typeof Gamepad2> = {
  balanced: Scale,
  performance: Zap,
  gaming: Gamepad2
}

type OptimizerEntry = ActionHistory & { undo: Extract<UndoPayload, { kind: 'optimizer' }> }

function isOptimizerEntry(entry: ActionHistory): entry is OptimizerEntry {
  return entry.undo?.kind === 'optimizer'
}

const MB = 1024 * 1024

export function GamingCenter() {
  const addNotification = useAppStore((state) => state.addNotification)
  const requestConfirm = useAppStore((state) => state.requestConfirm)
  const storeMode = useAppStore((state) => state.optimizerMode)
  const setStoreMode = useAppStore((state) => state.setOptimizerMode)

  const [status, setStatus] = useState<OptimizerStatus | null>(null)
  const [applying, setApplying] = useState<PerformanceMode | null>(null)
  const [tab, setTab] = useState<PerformanceMode>('gaming')
  const [history, setHistory] = useState<ActionHistory[]>([])
  const [undoing, setUndoing] = useState<string | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [rustInfo, setRustInfo] = useState<RustSystemInfo | null>(null)
  const [rustError, setRustError] = useState<string | null>(null)

  const { processes, loading, killing, refresh, kill } = useProcessList()

  const mode: PerformanceMode = status?.currentMode ?? storeMode

  const loadStatus = useCallback(async () => {
    const api = window.electronAPI
    if (!api?.getOptimizerStatus) return
    const result = (await api.getOptimizerStatus()) as OptimizerStatus | undefined
    if (result?.currentMode) {
      setStatus(result)
      setStoreMode(result.currentMode)
    }
  }, [setStoreMode])

  const loadHistory = useCallback(async () => {
    const api = window.electronAPI
    if (!api?.getHistory) return
    const result = await api.getHistory()
    if (Array.isArray(result)) setHistory(result as ActionHistory[])
  }, [])

  useEffect(() => {
    void loadStatus()
    void loadHistory()
    let cancelled = false
    const loadHardware = async () => {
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
    void loadHardware()
    return () => {
      cancelled = true
    }
  }, [loadStatus, loadHistory])

  const matches = useMemo(() => matchGameProcesses(processes), [processes])
  const groups = useMemo(() => groupMatches(matches), [matches])

  useEffect(() => {
    setSelected((prev) =>
      prev.filter((pid) => processes.some((p) => p.pid === pid && canKillProcess(p)))
    )
  }, [processes])

  const killableMatches = matches.filter((match) => canKillProcess(match.process))
  const selectedProcesses = processes.filter((p) => selected.includes(p.pid))
  const selectedBytes = selectedProcesses.reduce((sum, p) => sum + p.ramMB * MB, 0)
  const allSelected =
    killableMatches.length > 0 &&
    killableMatches.every((match) => selected.includes(match.process.pid))
  const optimizerEntries = history.filter(isOptimizerEntry).slice(0, 6)
  // Mode changes and process reads are independent: reading the process list
  // must not block the gaming switch.
  const modeBusy = applying !== null || undoing !== null
  const busy = modeBusy || killing || loading
  const spec = MODE_SPEC_BY_ID[tab]

  const applyMode = async (target: PerformanceMode) => {
    if (target === mode || modeBusy) return
    const api = window.electronAPI
    if (!api?.setOptimizerMode) {
      addNotification({ type: 'error', message: 'El optimizador no está disponible en esta ventana.' })
      return
    }
    const targetSpec = MODE_SPEC_BY_ID[target]
    const confirmed = await requestConfirm({
      title:
        target === 'gaming'
          ? '¿Activar el modo Gaming?'
          : `¿Cambiar al modo ${MODE_LABEL[target]}?`,
      description: `${targetSpec.tagline} Se escriben ${targetSpec.changes.length} cambios en el plan de energía y el registro. Antes de aplicar se captura el estado actual y queda registrado en el historial para poder deshacerlo.`,
      confirmLabel: 'Activar',
      variant: 'warning'
    })
    if (!confirmed) return

    setApplying(target)
    try {
      const result = (await api.setOptimizerMode(target)) as
        | { success?: boolean; error?: string }
        | undefined
      if (result?.success !== true) {
        addNotification({
          type: 'error',
          message: result?.error ?? `No se pudo aplicar el modo ${MODE_LABEL[target]}`
        })
        return
      }
      // Nothing is marked as active until the core confirms the new state.
      const verified = (await api.getOptimizerStatus()) as OptimizerStatus | undefined
      if (verified?.currentMode) {
        setStatus(verified)
        setStoreMode(verified.currentMode)
        setTab(verified.currentMode)
        if (verified.currentMode !== target) {
          addNotification({
            type: 'warning',
            message: `El núcleo devolvió el modo ${MODE_LABEL[verified.currentMode]} en lugar de ${MODE_LABEL[target]}`
          })
        }
      }
      await loadHistory()
    } finally {
      setApplying(null)
    }
  }

  const undoEntry = async (entry: OptimizerEntry) => {
    const api = window.electronAPI
    if (!api?.undoAction) return
    const previous = entry.undo.mode
    const confirmed = await requestConfirm({
      title: '¿Deshacer este cambio de modo?',
      description: entry.undo.snapshot
        ? `Se restaurará el modo ${MODE_LABEL[previous]} y la copia de estado capturada antes del cambio: plan de energía activo y valor exacto de cada clave modificada.`
        : `Este registro no guarda copia de estado: solo se volverá a aplicar el modo ${MODE_LABEL[previous]}, sin restaurar los valores anteriores del registro.`,
      confirmLabel: 'Deshacer',
      variant: 'warning'
    })
    if (!confirmed) return
    setUndoing(entry.id)
    try {
      const result = (await api.undoAction(entry.id)) as
        | { success?: boolean; error?: string }
        | undefined
      if (result?.success !== true) {
        addNotification({
          type: 'error',
          message: result?.error ?? 'No se pudo deshacer el cambio'
        })
        return
      }
      await loadStatus()
      await loadHistory()
    } finally {
      setUndoing(null)
    }
  }

  const toggleAll = (checked: boolean) =>
    setSelected((prev) =>
      checked
        ? [...new Set([...prev, ...killableMatches.map((match) => match.process.pid)])]
        : prev.filter((pid) => !killableMatches.some((match) => match.process.pid === pid))
    )

  const ModeIcon = MODE_ICON[mode]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Centro de gaming"
        description="Activa el modo Gaming, consulta exactamente qué escribe en Windows y cierra los procesos de fondo que compiten con la partida."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              void loadStatus()
              void loadHistory()
              void refresh()
            }}
            disabled={busy}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </Button>
        }
      />

      <div className="card space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-accent/10 text-fluent-accent">
              <ModeIcon size={15} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold tracking-tight text-fluent-text">
                  Modo actual: {MODE_LABEL[mode]}
                </h2>
                {mode === 'gaming' ? (
                  <Badge tone="success">
                    <CheckCircle2 size={11} />
                    Gaming activo
                  </Badge>
                ) : (
                  <Badge tone="neutral">Gaming inactivo</Badge>
                )}
                {applying && (
                  <Badge tone="accent">
                    <Loader2 size={11} className="animate-spin" />
                    Aplicando…
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-fluent-textMuted">
                {MODE_SPEC_BY_ID[mode].tagline}
              </p>
              {status?.appliedAt && (
                <p className="mt-1 text-[11px] text-fluent-textMuted">
                  Aplicado el{' '}
                  {new Date(status.appliedAt).toLocaleString('es-ES', {
                    dateStyle: 'short',
                    timeStyle: 'short'
                  })}
                </p>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-xs text-fluent-textMuted">
              {mode === 'gaming' ? 'Activado' : 'Desactivado'}
            </span>
            <Switch
              checked={mode === 'gaming'}
              disabled={modeBusy}
              onChange={(checked) => void applyMode(checked ? 'gaming' : 'balanced')}
              label="Activar o desactivar el modo Gaming"
            />
          </div>
        </div>

        {rustInfo ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-fluent-border pt-3 text-xs text-fluent-textMuted">
            <span className="inline-flex items-center gap-1.5">
              <Cpu size={13} />
              <span className="text-fluent-text">{rustInfo.cpu.model}</span>
              {rustInfo.cpu.cores} núcleos · {rustInfo.cpu.threads} hilos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MemoryStick size={13} />
              <span className="text-fluent-text">{formatBytes(rustInfo.memory.totalBytes)}</span>
              de RAM · {formatBytes(rustInfo.memory.availableBytes)} disponibles
            </span>
          </div>
        ) : (
          rustError && (
            <div className="flex items-start gap-2 border-t border-fluent-border pt-3 text-xs text-fluent-textMuted">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-fluent-warning" />
              <p className="leading-relaxed">
                El núcleo Rust no está disponible en este equipo, así que no se muestran el modelo de
                CPU ni la memoria total. El modo de rendimiento y la lista de procesos los gestiona
                Windows con normalidad.{' '}
                <span className="font-mono text-[11px]">{rustError}</span>
              </p>
            </div>
          )
        )}
      </div>

      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-fluent-text">
              Qué cambia exactamente
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-fluent-textMuted">
              Lista literal de las escrituras que ejecuta el optimizador en el plan de energía y el
              registro. No son ganancias medidas: son los cambios que se aplican.
            </p>
          </div>
          <Tabs tabs={MODE_TABS} active={tab} onChange={(id) => setTab(id as PerformanceMode)} />
        </div>

        <div className="rounded-fluent border border-fluent-border">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-fluent-border bg-fluent-surface px-3 py-2">
            <p className="text-xs leading-relaxed text-fluent-textMuted">{spec.tagline}</p>
            {mode === spec.id ? (
              <Badge tone="accent">
                <CheckCircle2 size={11} />
                Modo actual
              </Badge>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={() => void applyMode(spec.id)}
                disabled={modeBusy}
              >
                {applying === spec.id ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <ModeIconFor mode={spec.id} />
                )}
                Activar {spec.label}
              </Button>
            )}
          </div>
          <ul className="divide-y divide-fluent-border">
            {spec.changes.map((change) => (
              <li key={change.label} className="px-3 py-2">
                <p className="text-xs font-medium text-fluent-text">{change.label}</p>
                <p className="mt-1 break-words font-mono text-[11px] leading-relaxed text-fluent-textMuted">
                  {change.detail}
                </p>
              </li>
            ))}
          </ul>
          {spec.notes.length > 0 && (
            <div className="space-y-1.5 border-t border-fluent-border bg-fluent-surface px-3 py-2">
              {spec.notes.map((note) => (
                <p key={note} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-fluent-textMuted">
                  <Info size={12} className="mt-0.5 shrink-0 text-fluent-accent" />
                  {note}
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          {MODE_COMMON_NOTES.map((note) => (
            <p key={note} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-fluent-textMuted">
              <Info size={12} className="mt-0.5 shrink-0 text-fluent-textMuted" />
              {note}
            </p>
          ))}
        </div>
      </div>

      <div className="card space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-fluent-text">
              Procesos de fondo sugeridos para cerrar
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-fluent-textMuted">
              Solo se muestran programas del catálogo que están en ejecución ahora mismo, con su CPU
              y RAM reales. NitroFlow no sabe qué juego vas a abrir: si el juego depende de su
              launcher, no lo cierres. Los procesos protegidos por Windows nunca se pueden seleccionar.
            </p>
          </div>
          <Badge tone="neutral" className="shrink-0">
            {matches.length} {matches.length === 1 ? 'coincidencia' : 'coincidencias'}
          </Badge>
        </div>

        {loading && processes.length === 0 ? (
          <p className="flex items-center gap-2 text-xs text-fluent-textMuted">
            <Loader2 size={13} className="animate-spin" />
            Leyendo procesos de Windows…
          </p>
        ) : matches.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No hay procesos de fondo conocidos que cerrar"
            description="Ningún proceso en ejecución coincide con el catálogo de launchers, navegadores, chat, nube y utilidades. Puedes revisar la tabla completa en Procesos avanzados."
            action={
              <Button variant="secondary" onClick={() => void refresh()} disabled={busy}>
                <RefreshCw size={14} />
                Volver a leer
              </Button>
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-fluent border border-fluent-border bg-fluent-surface px-3 py-2">
              <label
                className={`flex items-center gap-2 text-sm ${
                  killableMatches.length === 0
                    ? 'cursor-not-allowed text-fluent-textMuted'
                    : 'cursor-pointer text-fluent-text'
                }`}
              >
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
                  checked={allSelected}
                  disabled={killableMatches.length === 0 || busy}
                  onChange={(e) => toggleAll(e.target.checked)}
                />
                Seleccionar todos los cerrables
              </label>
              <span className="text-xs text-fluent-textMuted">
                {selected.length} seleccionados · {formatBytes(selectedBytes)} de RAM ocupada ahora
              </span>
            </div>

            <div className="space-y-3">
              {groups.map((group) => (
                <div key={group.id} className="rounded-fluent border border-fluent-border">
                  <div className="border-b border-fluent-border bg-fluent-surface px-3 py-2">
                    <p className="text-xs font-semibold text-fluent-text">{group.label}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-fluent-textMuted">
                      {group.hint}
                    </p>
                  </div>
                  <ul className="divide-y divide-fluent-border">
                    {group.items.map(({ process, suggestion }) => {
                      const killable = canKillProcess(process)
                      return (
                        <li key={process.pid} className="flex items-start gap-3 px-3 py-2">
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar ${process.name}`}
                            className="mt-1 h-3.5 w-3.5 shrink-0 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 disabled:opacity-40"
                            checked={selected.includes(process.pid)}
                            disabled={!killable || busy}
                            onChange={() =>
                              setSelected((prev) =>
                                prev.includes(process.pid)
                                  ? prev.filter((pid) => pid !== process.pid)
                                  : [...prev, process.pid]
                              )
                            }
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-fluent-text">
                                {suggestion.label}
                              </span>
                              <span className="font-mono text-[11px] text-fluent-textMuted">
                                {process.name} · PID {process.pid}
                              </span>
                              {!killable && (
                                <span title={protectionReason(process)}>
                                  <Badge tone="neutral">
                                    <Lock size={11} />
                                    Protegido
                                  </Badge>
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs leading-relaxed text-fluent-textMuted">
                              {suggestion.reason}
                            </p>
                            {suggestion.caution && (
                              <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-relaxed text-fluent-warning">
                                <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                                {suggestion.caution}
                              </p>
                            )}
                          </div>
                          <div className="shrink-0 text-right">
                            <p
                              className={`font-mono text-xs tabular-nums ${
                                process.cpuPercent > 20 ? 'text-fluent-warning' : 'text-fluent-text'
                              }`}
                            >
                              {process.cpuPercent.toFixed(1)}%
                            </p>
                            <p className="font-mono text-[11px] tabular-nums text-fluent-textMuted">
                              {formatBytes(process.ramMB * MB)}
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="shrink-0"
                            onClick={() => void kill([process])}
                            disabled={!killable || busy}
                          >
                            <Trash2 size={13} />
                            Cerrar
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-fluent-border pt-3">
              <p className="text-xs text-fluent-textMuted">
                Cerrar un programa no guarda sus datos: guarda tu trabajo antes de continuar.
              </p>
              <div className="flex items-center gap-2">
                <Button variant="ghost" onClick={() => setSelected([])} disabled={busy || selected.length === 0}>
                  Quitar selección
                </Button>
                <Button
                  variant="danger"
                  onClick={() => void kill(selectedProcesses)}
                  disabled={busy || selected.length === 0}
                >
                  {killing ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  Cerrar seleccionados ({selected.length})
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="card space-y-3">
        <div className="flex items-start gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-card text-fluent-textMuted">
            <HistoryIcon size={15} />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-fluent-text">
              Cambios de modo recientes
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-fluent-textMuted">
              «Deshacer» restaura el modo anterior y, cuando existe, la copia de estado capturada
              antes del cambio (plan de energía y valores exactos del registro).
            </p>
          </div>
        </div>

        {optimizerEntries.length === 0 ? (
          <p className="text-xs text-fluent-textMuted">
            Todavía no hay cambios de modo registrados en el historial.
          </p>
        ) : (
          <ul className="divide-y divide-fluent-border rounded-fluent border border-fluent-border">
            {optimizerEntries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-fluent-text">{entry.description}</p>
                  <p className="mt-0.5 text-[11px] text-fluent-textMuted">
                    {new Date(entry.timestamp).toLocaleString('es-ES', {
                      dateStyle: 'short',
                      timeStyle: 'short'
                    })}
                    {' · '}
                    {entry.undo.snapshot
                      ? `Vuelve a ${MODE_LABEL[entry.undo.mode]} con copia de estado`
                      : `Vuelve a ${MODE_LABEL[entry.undo.mode]} sin copia de estado`}
                  </p>
                </div>
                {entry.undone ? (
                  <Badge tone="neutral">
                    <Undo2 size={11} />
                    Deshecho
                  </Badge>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void undoEntry(entry)}
                    disabled={modeBusy || !entry.reversible}
                  >
                    {undoing === entry.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Undo2 size={13} />
                    )}
                    Deshacer
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function ModeIconFor({ mode }: { mode: PerformanceMode }) {
  const Icon = MODE_ICON[mode]
  return <Icon size={13} />
}