import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileText,
  FlaskConical,
  History as HistoryIcon,
  Info,
  Loader2,
  RefreshCw,
  Search,
  SearchX,
  ShieldCheck,
  SlidersHorizontal,
  Undo2,
  Wrench
} from 'lucide-react'
import { useAppStore } from '../../../store/app.store'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { PageHeader } from '../../ui/PageHeader'
import { Switch } from '../../ui/Switch'
import { Tabs } from '../../ui/Tabs'
import { TextField } from '../../ui/TextField'
import type {
  ActionHistory,
  ProOptimizeApplyResult,
  ProOptimizeItem,
  ProOptimizeRisk,
  ProOptimizeScanResult,
  UndoPayload
} from '../../../../../shared/types'
import {
  RISK_META,
  TweakCard,
  getApplyLabel,
  getRevertLabel,
  getTweakStatus
} from './TweakCard'

type CategoryId = 'all' | 'tweak' | 'service'
type RiskFilter = 'all' | ProOptimizeRisk

const CATEGORY_TABS = [
  { id: 'all', label: 'Catálogo completo', icon: SlidersHorizontal },
  { id: 'tweak', label: 'Ajustes de registro', icon: Wrench },
  { id: 'service', label: 'Servicios', icon: Cpu }
]

const RISK_ORDER: ProOptimizeRisk[] = ['safe', 'moderate', 'advanced', 'experimental']

type ProEntry = ActionHistory & {
  undo: Extract<UndoPayload, { kind: 'proTweak' | 'proService' }>
}

function isProEntry(entry: ActionHistory): entry is ProEntry {
  return entry.undo?.kind === 'proTweak' || entry.undo?.kind === 'proService'
}

interface LastResult {
  action: 'apply' | 'revert' | 'undo'
  applied: number
  errors: string[]
}

export function WindowsTweaksCenter() {
  const addNotification = useAppStore((state) => state.addNotification)
  const requestConfirm = useAppStore((state) => state.requestConfirm)

  const [scan, setScan] = useState<ProOptimizeScanResult | null>(null)
  const [busy, setBusy] = useState<'scan' | 'apply' | 'revert' | null>(null)
  const [actionId, setActionId] = useState<string | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [category, setCategory] = useState<CategoryId>('all')
  const [risk, setRisk] = useState<RiskFilter>('all')
  const [query, setQuery] = useState('')
  const [onlyPending, setOnlyPending] = useState(false)
  const [history, setHistory] = useState<ActionHistory[]>([])
  const [undoingId, setUndoingId] = useState<string | null>(null)
  const [lastResult, setLastResult] = useState<LastResult | null>(null)

  const loadHistory = useCallback(async () => {
    const api = window.electronAPI
    if (!api?.getHistory) return
    const result = await api.getHistory()
    if (Array.isArray(result)) setHistory(result as ActionHistory[])
  }, [])

  const refresh = useCallback(
    async (notify = false) => {
      const api = window.electronAPI
      if (!api?.scanProOptimizer) {
        addNotification({
          type: 'error',
          message: 'El catálogo de ajustes no está disponible en esta ventana.'
        })
        return
      }
      setBusy('scan')
      try {
        const result = (await api.scanProOptimizer()) as ProOptimizeScanResult | undefined
        if (result && Array.isArray(result.items)) {
          setScan(result)
          setSelected((prev) =>
            prev.filter((id) =>
              result.items.some((item) => item.id === id && item.state !== 'unsupported')
            )
          )
          if (notify) addNotification({ type: 'info', message: 'Estado del equipo actualizado' })
        } else if (notify) {
          addNotification({ type: 'warning', message: 'El análisis no devolvió el catálogo' })
        }
        await loadHistory()
      } finally {
        setBusy(null)
      }
    },
    [addNotification, loadHistory]
  )

  useEffect(() => {
    void refresh()
  }, [refresh])

  const items = scan?.items ?? []
  const supported = scan?.supported ?? false
  const isBusy = busy !== null || actionId !== null || undoingId !== null

  const inCategory = useMemo(
    () => items.filter((item) => category === 'all' || item.category === category),
    [items, category]
  )

  const riskCounts = useMemo(() => {
    const counts: Record<RiskFilter, number> = {
      all: inCategory.length,
      safe: 0,
      moderate: 0,
      advanced: 0,
      experimental: 0
    }
    for (const item of inCategory) counts[item.risk] += 1
    return counts
  }, [inCategory])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return inCategory.filter((item) => {
      if (risk !== 'all' && item.risk !== risk) return false
      if (onlyPending && item.state !== 'pending') return false
      if (!needle) return true
      return `${item.title} ${item.description} ${item.technical} ${item.compatibility} ${item.impact} ${item.currentValue} ${item.proposedValue}`
        .toLowerCase()
        .includes(needle)
    })
  }, [inCategory, risk, onlyPending, query])

  // Experimental entries have no documented benefit, so bulk selection skips them.
  const bulkSelectable = visible.filter(
    (item) => item.state !== 'unsupported' && item.risk !== 'experimental'
  )
  const experimentalVisible = visible.filter((item) => item.risk === 'experimental').length
  const allSelected =
    bulkSelectable.length > 0 && bulkSelectable.every((item) => selected.includes(item.id))

  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items])
  const pendingSelected = selected.filter((id) => byId.get(id)?.state === 'pending')
  const appliedSelected = selected.filter((id) => byId.get(id)?.state === 'applied')
  const appliedTotal = items.filter((item) => item.state === 'applied').length

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const toggleAll = (checked: boolean) =>
    setSelected((prev) =>
      checked
        ? [...new Set([...prev, ...bulkSelectable.map((item) => item.id)])]
        : prev.filter((id) => !bulkSelectable.some((item) => item.id === id))
    )

  /** Verifies the backend answer before reporting anything as done. */
  const report = (result: ProOptimizeApplyResult | undefined, action: 'apply' | 'revert') => {
    const applied = result?.applied?.length ?? 0
    const errors = result?.errors ?? []
    if (applied === 0 && errors.length === 0) {
      const message = 'El núcleo no confirmó ningún cambio: el estado del equipo no se ha modificado.'
      setLastResult({ action, applied, errors: [message] })
      addNotification({ type: 'warning', message })
      return
    }
    setLastResult({ action, applied, errors })
    if (errors.length > 0) {
      addNotification({
        type: applied > 0 ? 'warning' : 'error',
        message:
          applied > 0
            ? `${applied} cambios correctos y ${errors.length} con error: ${errors[0]}`
            : errors[0]
      })
    }
    // On full success the main process already broadcasts its own notification.
  }

  const runApply = async (ids: string[], singleItem?: ProOptimizeItem) => {
    if (ids.length === 0) return
    const api = window.electronAPI
    if (!api?.applyProOptimizer) return
    const confirmed = await requestConfirm({
      title: singleItem ? `¿${getApplyLabel(singleItem)} «${singleItem.title}»?` : `¿Aplicar ${ids.length} cambios?`,
      description: singleItem
        ? `Estado actual: ${getTweakStatus(singleItem).label} (${singleItem.currentValue}). Después del cambio: ${singleItem.proposedValue}. El valor actual queda guardado en el historial para poder deshacerlo.`
        : `Se modificarán ${ids.length} servicios o ajustes de Windows. Cada tarjeta indica si queda activado o desactivado, y cada cambio guarda su valor anterior en el historial.`,
      confirmLabel: singleItem ? getApplyLabel(singleItem) : 'Aplicar',
      variant: 'warning'
    })
    if (!confirmed) return

    if (singleItem) setActionId(singleItem.id)
    else setBusy('apply')
    try {
      const result = (await api.applyProOptimizer(ids)) as ProOptimizeApplyResult | undefined
      report(result, 'apply')
      setSelected((prev) => prev.filter((id) => !ids.includes(id)))
      await refresh()
    } finally {
      setActionId(null)
      setBusy(null)
    }
  }

  const runRevert = async (ids: string[], singleItem?: ProOptimizeItem) => {
    if (ids.length === 0) return
    const api = window.electronAPI
    if (!api?.revertProOptimizer) return
    const confirmed = await requestConfirm({
      title: singleItem ? `¿${getRevertLabel(singleItem)} «${singleItem.title}»?` : `¿Revertir ${ids.length} cambios?`,
      description: singleItem
        ? singleItem.category === 'service'
          ? 'El servicio quedará activado con inicio Manual y se iniciará. Para restaurar el tipo de inicio exacto que tenía antes, usa «Deshacer» en el historial.'
          : 'Se eliminará el valor escrito por NitroFlow, de modo que Windows vuelva a su comportamiento predeterminado. Para restaurar el valor exacto anterior, usa «Deshacer» en el historial.'
        : `Se restaurará el estado predeterminado de Windows en ${ids.length} elementos. Los servicios quedan activados en inicio Manual y los valores de registro escritos por NitroFlow se eliminan.`,
      confirmLabel: singleItem ? getRevertLabel(singleItem) : 'Revertir',
      variant: 'warning'
    })
    if (!confirmed) return

    if (singleItem) setActionId(singleItem.id)
    else setBusy('revert')
    try {
      const result = (await api.revertProOptimizer(ids)) as ProOptimizeApplyResult | undefined
      report(result, 'revert')
      setSelected((prev) => prev.filter((id) => !ids.includes(id)))
      await refresh()
    } finally {
      setActionId(null)
      setBusy(null)
    }
  }

  const undoEntry = async (entry: ProEntry) => {
    const api = window.electronAPI
    if (!api?.undoAction) return
    const confirmed = await requestConfirm({
      title: '¿Deshacer este cambio?',
      description:
        entry.undo.kind === 'proService'
          ? `Se restaurará el servicio "${entry.undo.name}" con su tipo de inicio anterior (${entry.undo.startMode}) y ${
              entry.undo.running ? 'se iniciará' : 'no se iniciará'
            }.`
          : `Se restaurará el valor exacto anterior de "${entry.undo.name}" en ${entry.undo.key}${
              entry.undo.existed ? '' : ' (el valor no existía: se eliminará)'
            }.`,
      confirmLabel: 'Deshacer',
      variant: 'warning'
    })
    if (!confirmed) return
    setUndoingId(entry.id)
    try {
      const result = (await api.undoAction(entry.id)) as
        | { success?: boolean; error?: string }
        | undefined
      if (result?.success !== true) {
        const message = result?.error ?? 'No se pudo deshacer el cambio'
        setLastResult({ action: 'undo', applied: 0, errors: [message] })
        addNotification({ type: 'error', message })
        return
      }
      setLastResult({ action: 'undo', applied: 1, errors: [] })
      await refresh()
    } finally {
      setUndoingId(null)
    }
  }

  const proEntries = history.filter(isProEntry).slice(0, 8)

  return (
    <div className="space-y-4">
      <PageHeader
        title="Ajustes de Windows"
        description="Cada tarjeta muestra en todo momento si el ajuste está activado o desactivado en tu PC, y el botón indica qué hará: desactivar, activar o restaurar. Incluye explicación técnica, efecto, riesgo y compatibilidad."
        actions={
          <Button variant="secondary" onClick={() => void refresh(true)} disabled={isBusy}>
            {busy === 'scan' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Analizar de nuevo
          </Button>
        }
      />

      {scan && !supported && (
        <div className="flex items-start gap-2 rounded-fluent border border-fluent-warning/30 bg-fluent-warning/10 p-3 text-sm text-fluent-text">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-fluent-warning" />
          <p className="leading-relaxed">
            Este catálogo modifica servicios y el registro de Windows, así que solo funciona en
            Windows. Aquí puedes leer cada ajuste, pero no aplicar ni revertir cambios.
          </p>
        </div>
      )}

      <div className="card grid grid-cols-1 divide-y divide-fluent-border p-0 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="flex items-center gap-3 p-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-accent/10 text-fluent-accent">
            <Cpu size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-fluent-textMuted">Procesos activos</p>
            <p className="text-base font-semibold tabular-nums text-fluent-text">
              {scan?.processCount ?? '—'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 p-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-success/10 text-fluent-success">
            <CheckCircle2 size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-fluent-textMuted">Cambios aplicados</p>
            <p className="text-base font-semibold tabular-nums text-fluent-text">
              {appliedTotal} de {items.length}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 p-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-card text-fluent-textMuted">
            <ShieldCheck size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-fluent-textMuted">Reversible</p>
            <p className="text-sm font-medium text-fluent-text">
              Valor anterior guardado en el historial
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={CATEGORY_TABS}
          active={category}
          onChange={(id) => setCategory(id as CategoryId)}
        />
        <div className="w-full sm:w-72">
          <TextField
            icon={Search}
            type="text"
            aria-label="Buscar ajustes por nombre, clave o descripción"
            placeholder="Buscar ajuste, clave o efecto…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-fluent border border-fluent-border bg-fluent-surface px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-fluent-textMuted">Riesgo</span>
          <button
            type="button"
            onClick={() => setRisk('all')}
            className={`h-7 rounded-fluent border px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 ${
              risk === 'all'
                ? 'border-fluent-accent bg-fluent-accent/10 text-fluent-accent'
                : 'border-fluent-border text-fluent-textMuted hover:text-fluent-text'
            }`}
          >
            Todos ({riskCounts.all})
          </button>
          {RISK_ORDER.map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setRisk(level)}
              title={RISK_META[level].hint}
              className={`inline-flex h-7 items-center gap-1 rounded-fluent border px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 ${
                risk === level
                  ? 'border-fluent-accent bg-fluent-accent/10 text-fluent-accent'
                  : 'border-fluent-border text-fluent-textMuted hover:text-fluent-text'
              }`}
            >
              {level === 'experimental' && <FlaskConical size={11} />}
              {RISK_META[level].label} ({riskCounts[level]})
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-fluent-textMuted">
          <Switch checked={onlyPending} onChange={setOnlyPending} label="Mostrar solo ajustes sin aplicar" />
          Solo sin aplicar
        </label>
      </div>

      {busy === 'scan' && items.length === 0 ? (
        <EmptyState
          icon={Loader2}
          title="Leyendo el estado de Windows…"
          description="Se consulta el tipo de inicio de cada servicio y el valor real de cada clave del registro."
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No se pudo leer el catálogo de ajustes"
          description="El análisis no devolvió ningún elemento. Vuelve a intentarlo; si el problema persiste, reinicia NitroFlow."
          action={
            <Button variant="secondary" onClick={() => void refresh(true)} disabled={isBusy}>
              <RefreshCw size={14} />
              Analizar de nuevo
            </Button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Ningún ajuste coincide con los filtros"
          description="Prueba con otro texto, otro nivel de riesgo o desactiva «Solo sin aplicar»."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQuery('')
                setRisk('all')
                setOnlyPending(false)
                setCategory('all')
              }}
            >
              Quitar filtros
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-fluent border border-fluent-border bg-fluent-surface px-3 py-2">
            <label
              className={`flex items-center gap-2 text-sm ${
                bulkSelectable.length === 0 || !supported
                  ? 'cursor-not-allowed text-fluent-textMuted'
                  : 'cursor-pointer text-fluent-text'
              }`}
            >
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
                checked={allSelected}
                disabled={!supported || isBusy || bulkSelectable.length === 0}
                onChange={(e) => toggleAll(e.target.checked)}
              />
              Seleccionar todo lo visible
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">
                {selected.length} de {items.length} seleccionados
              </Badge>
              {experimentalVisible > 0 && (
                <span className="text-xs text-fluent-textMuted">
                  {experimentalVisible}{' '}
                  {experimentalVisible === 1
                    ? 'experimental excluido del lote'
                    : 'experimentales excluidos del lote'}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            {visible.map((item) => (
              <TweakCard
                key={item.id}
                item={item}
                checked={selected.includes(item.id)}
                disabled={isBusy || !supported}
                supported={supported}
                actionId={actionId}
                onToggle={() => toggle(item.id)}
                onApply={() => void runApply([item.id], item)}
                onRevert={() => void runRevert([item.id], item)}
              />
            ))}
          </div>
        </>
      )}

      {lastResult && (
        <div
          className={`flex items-start gap-2 rounded-fluent border p-3 text-xs leading-relaxed ${
            lastResult.errors.length > 0
              ? 'border-fluent-warning/30 bg-fluent-warning/10 text-fluent-text'
              : 'border-fluent-border bg-fluent-surface text-fluent-textMuted'
          }`}
        >
          {lastResult.errors.length > 0 ? (
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-fluent-warning" />
          ) : (
            <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-fluent-success" />
          )}
          <div className="min-w-0 space-y-1">
            <p>
              {lastResult.action === 'undo'
                ? 'Deshacer confirmado por el núcleo.'
                : `${lastResult.applied} ${
                    lastResult.applied === 1 ? 'cambio confirmado' : 'cambios confirmados'
                  } por el núcleo (${lastResult.action === 'apply' ? 'aplicar' : 'revertir'}).`}
            </p>
            {lastResult.errors.slice(0, 3).map((error) => (
              <p key={error} className="break-words font-mono text-[11px] text-fluent-warning">
                {error}
              </p>
            ))}
            {lastResult.errors.length > 3 && (
              <p className="text-[11px]">y {lastResult.errors.length - 3} errores más.</p>
            )}
          </div>
        </div>
      )}

      {selected.length > 0 && (
        <div className="card sticky bottom-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-fluent-textMuted">
            {pendingSelected.length} sin aplicar · {appliedSelected.length} aplicados (se pueden revertir)
          </p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => setSelected([])} disabled={isBusy}>
              Quitar selección
            </Button>
            {appliedSelected.length > 0 && (
              <Button variant="secondary" onClick={() => void runRevert(appliedSelected)} disabled={isBusy}>
                {busy === 'revert' ? <Loader2 size={14} className="animate-spin" /> : <Undo2 size={14} />}
                Revertir cambios ({appliedSelected.length})
              </Button>
            )}
            <Button
              variant="primary"
              onClick={() => void runApply(pendingSelected)}
              disabled={isBusy || pendingSelected.length === 0}
            >
              {busy === 'apply' ? <Loader2 size={14} className="animate-spin" /> : <Wrench size={14} />}
              Aplicar cambios ({pendingSelected.length})
            </Button>
          </div>
        </div>
      )}

      <div className="card space-y-3">
        <div className="flex items-start gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-card text-fluent-textMuted">
            <HistoryIcon size={15} />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-fluent-text">
              Historial de ajustes
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-fluent-textMuted">
              «Deshacer» restaura el valor exacto anterior (o el tipo de inicio y estado del
              servicio). Los botones «Desactivar», «Activar», «Restaurar» o «Revertir» de cada
              tarjeta usan el comportamiento predeterminado de Windows: no son lo mismo.
            </p>
          </div>
        </div>

        {proEntries.length === 0 ? (
          <p className="text-xs text-fluent-textMuted">
            Todavía no hay ajustes de este catálogo registrados en el historial.
          </p>
        ) : (
          <ul className="divide-y divide-fluent-border rounded-fluent border border-fluent-border">
            {proEntries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-fluent-text">{entry.description}</p>
                  <p className="mt-0.5 break-words font-mono text-[11px] text-fluent-textMuted">
                    {entry.undo.kind === 'proTweak'
                      ? `${entry.undo.key} · ${entry.undo.name}`
                      : `Servicio ${entry.undo.name} · inicio ${entry.undo.startMode}`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-fluent-textMuted">
                    {new Date(entry.timestamp).toLocaleString('es-ES', {
                      dateStyle: 'short',
                      timeStyle: 'short'
                    })}
                    {entry.backupPath && (
                      <>
                        {' · Copia: '}
                        <span className="break-words font-mono">{entry.backupPath}</span>
                      </>
                    )}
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
                    disabled={isBusy || !entry.reversible}
                  >
                    {undoingId === entry.id ? (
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

      <div className="card space-y-2">
        <div className="flex items-start gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-accent/10 text-fluent-accent">
            <FileText size={15} />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-fluent-text">
              Copias de seguridad: qué se guarda y dónde
            </h2>
          </div>
        </div>
        <div className="space-y-1.5 text-xs leading-relaxed text-fluent-textMuted">
          <p className="flex items-start gap-1.5">
            <Info size={12} className="mt-0.5 shrink-0 text-fluent-accent" />
            Este catálogo no genera archivos .reg: antes de cada cambio lee el valor y el tipo
            exactos de la clave (o el tipo de inicio y el estado del servicio) y los guarda como
            datos de deshacer en el historial, en{' '}
            <span className="font-mono text-[11px]">%USERPROFILE%\NitroFlow\history.json</span>.
          </p>
          <p className="flex items-start gap-1.5">
            <Info size={12} className="mt-0.5 shrink-0 text-fluent-accent" />
            El limpiador de registro sí exporta copias .reg: una por clave modificada (
            <span className="font-mono text-[11px]">001.reg</span>,{' '}
            <span className="font-mono text-[11px]">002.reg</span>…) dentro de{' '}
            <span className="font-mono text-[11px]">
              %USERPROFILE%\NitroFlow\registry-backups\backup-&lt;fecha y hora&gt;
            </span>
            , creadas con <span className="font-mono text-[11px]">reg export … /y</span> y
            reimportadas con <span className="font-mono text-[11px]">reg import</span> al deshacer.
            Sin copia de seguridad correcta, ese módulo no aplica cambios.
          </p>
          <p className="flex items-start gap-1.5">
            <Info size={12} className="mt-0.5 shrink-0 text-fluent-accent" />
            Si un valor existente usa un tipo de registro no compatible (ni REG_DWORD ni REG_SZ),
            el ajuste se rechaza antes de escribir: no se modifica nada que no se pueda deshacer.
          </p>
        </div>
      </div>
    </div>
  )
}