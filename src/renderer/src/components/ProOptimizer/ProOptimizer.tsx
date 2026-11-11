import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Cpu,
  FlaskConical,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Undo2
} from 'lucide-react'
import { useAppStore } from '../../store/app.store'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import type {
  ProOptimizeApplyResult,
  ProOptimizeItem,
  ProOptimizeScanResult
} from '../../../../shared/types'

const RISK_BADGE: Record<
  ProOptimizeItem['risk'],
  { label: string; tone: 'success' | 'warning' | 'error' }
> = {
  safe: { label: 'Seguro', tone: 'success' },
  moderate: { label: 'Moderado', tone: 'warning' },
  advanced: { label: 'Avanzado', tone: 'error' },
  experimental: { label: 'Experimental', tone: 'error' }
}

function ItemRow({
  item,
  checked,
  disabled,
  supported,
  onToggle
}: {
  item: ProOptimizeItem
  checked: boolean
  disabled: boolean
  supported: boolean
  onToggle: () => void
}) {
  const [open, setOpen] = useState(false)
  const isApplied = item.state === 'applied'
  const isUnsupported = item.state === 'unsupported'
  const risk = RISK_BADGE[item.risk]
  const inputId = `pro-item-${item.id}`
  const detailsId = `pro-details-${item.id}`

  return (
    <div
      className={`rounded-fluent border transition-colors duration-150 ${
        isUnsupported
          ? 'border-fluent-border'
          : checked
            ? 'border-fluent-accent bg-fluent-surface'
            : 'border-fluent-border hover:border-fluent-accent/40'
      }`}
    >
      <div className="flex items-start gap-3 p-3">
        <input
          id={inputId}
          type="checkbox"
          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
          checked={checked}
          disabled={disabled || isUnsupported}
          onChange={onToggle}
        />
        <label
          htmlFor={inputId}
          className={`min-w-0 flex-1 ${isUnsupported ? 'cursor-not-allowed' : 'cursor-pointer'}`}
        >
          <span className="flex flex-wrap items-center gap-2">
            <span
              className={`text-sm font-medium ${
                isUnsupported ? 'text-fluent-textMuted' : 'text-fluent-text'
              }`}
            >
              {item.title}
            </span>
            <Badge tone={risk.tone}>
              {item.risk === 'experimental' && <FlaskConical size={11} />}
              {risk.label}
            </Badge>
            {isApplied && (
              <Badge tone="accent">
                <CheckCircle2 size={11} />
                Aplicado
              </Badge>
            )}
            {isUnsupported && <Badge tone="neutral">No disponible</Badge>}
          </span>
          <span className="mt-1 block text-xs leading-relaxed text-fluent-textMuted">
            {item.description}
          </span>
          <span className="mt-2 grid grid-cols-2 gap-3 border-t border-fluent-border pt-2 text-[11px]">
            <span className="block min-w-0">
              <span className="block text-fluent-textMuted">Valor actual</span>
              <span className="block break-words text-fluent-text">{item.currentValue}</span>
            </span>
            <span className="block min-w-0">
              <span className="block text-fluent-textMuted">Valor propuesto</span>
              <span
                className={`block break-words ${
                  isApplied || isUnsupported ? 'text-fluent-text' : 'text-fluent-accent'
                }`}
              >
                {item.proposedValue}
              </span>
            </span>
          </span>
          <span className="mt-1.5 block text-[11px] leading-relaxed">
            <span className="text-fluent-textMuted">Efecto esperado: </span>
            <span className="text-fluent-text">{item.impact}</span>
          </span>
        </label>
      </div>
      <div className="border-t border-fluent-border px-3 py-1.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-[11px] font-medium text-fluent-textMuted transition-colors duration-150 hover:text-fluent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
        >
          <ChevronDown
            size={12}
            className={`transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          />
          Detalles técnicos
        </button>
        <div
          id={detailsId}
          hidden={!open}
          className="space-y-2 pb-1.5 pt-1 text-[11px] leading-relaxed"
        >
          <p>
            <span className="block text-fluent-textMuted">Qué cambia exactamente</span>
            <span className="block break-words font-mono text-fluent-text">{item.technical}</span>
          </p>
          <p>
            <span className="block text-fluent-textMuted">Compatibilidad</span>
            <span className="block text-fluent-text">{item.compatibility}</span>
          </p>
          {!supported && (
            <p className="text-fluent-warning">
              Fuera de Windows el catálogo es solo informativo: no se puede aplicar ni revertir.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

export function ProOptimizer() {
  const { addNotification, requestConfirm } = useAppStore()
  const [scan, setScan] = useState<ProOptimizeScanResult | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState<'scan' | 'apply' | 'revert' | null>(null)

  const refresh = async (notify = false) => {
    setBusy('scan')
    try {
      const result = (await window.electronAPI?.scanProOptimizer()) as ProOptimizeScanResult | undefined
      if (result) {
        setScan(result)
        // Drop selections that no longer exist or cannot be applied.
        setSelected((prev) =>
          prev.filter((id) => result.items.some((item) => item.id === id && item.state !== 'unsupported'))
        )
      }
      if (notify) addNotification({ type: 'info', message: 'Estado del equipo actualizado' })
    } finally {
      setBusy(null)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  const items = scan?.items ?? []
  const services = items.filter((item) => item.category === 'service')
  const tweaks = items.filter((item) => item.category === 'tweak')
  const isBusy = busy !== null
  const supported = scan?.supported ?? false

  const isSelected = (id: string) => selected.includes(id)
  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  // Experimental entries have no documented benefit, so bulk selection skips them.
  const bulkSelectable = items.filter(
    (item) => item.state !== 'unsupported' && item.risk !== 'experimental'
  )
  const experimentalCount = items.filter((item) => item.risk === 'experimental').length
  const allSelected =
    bulkSelectable.length > 0 && bulkSelectable.every((item) => selected.includes(item.id))
  const canSelectAll = supported && !isBusy && bulkSelectable.length > 0
  const toggleAll = (checked: boolean) =>
    setSelected((prev) =>
      checked
        ? [...new Set([...prev, ...bulkSelectable.map((item) => item.id)])]
        : prev.filter((id) => !bulkSelectable.some((item) => item.id === id))
    )

  const pendingSelected = selected.filter(
    (id) => items.find((item) => item.id === id)?.state === 'pending'
  )
  const appliedSelected = selected.filter(
    (id) => items.find((item) => item.id === id)?.state === 'applied'
  )

  const handleResult = (result: ProOptimizeApplyResult | undefined, count: number) => {
    const errors = result?.errors ?? []
    if (errors.length > 0) {
      addNotification({ type: 'warning', message: errors[0] })
    } else if (count > 0) {
      addNotification({
        type: 'success',
        message: `${count} ${count === 1 ? 'cambio aplicado' : 'cambios aplicados'}`
      })
    }
  }

  const apply = async () => {
    if (pendingSelected.length === 0) return
    const confirmed = await requestConfirm({
      title: '¿Aplicar los cambios seleccionados?',
      description: `Se modificarán ${pendingSelected.length} ${
        pendingSelected.length === 1 ? 'servicio o ajuste' : 'servicios y ajustes'
      } de Windows. Cada cambio queda registrado en el historial y se puede revertir.`,
      confirmLabel: 'Aplicar',
      variant: 'warning'
    })
    if (!confirmed) return
    setBusy('apply')
    try {
      const result = (await window.electronAPI?.applyProOptimizer(
        pendingSelected
      )) as ProOptimizeApplyResult | undefined
      handleResult(result, result?.applied.length ?? 0)
      setSelected([])
      await refresh()
    } finally {
      setBusy(null)
    }
  }

  const revert = async () => {
    if (appliedSelected.length === 0) return
    const confirmed = await requestConfirm({
      title: '¿Revertir los cambios seleccionados?',
      description: `Se restaurará el estado anterior de ${appliedSelected.length} ${
        appliedSelected.length === 1 ? 'elemento' : 'elementos'
      } en los servicios y el registro de Windows.`,
      confirmLabel: 'Revertir',
      variant: 'warning'
    })
    if (!confirmed) return
    setBusy('revert')
    try {
      const result = (await window.electronAPI?.revertProOptimizer(
        appliedSelected
      )) as ProOptimizeApplyResult | undefined
      handleResult(result, result?.applied.length ?? 0)
      setSelected([])
      await refresh()
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Optimización profesional"
        description="Desactiva servicios de Windows que no necesitas y ajustes que consumen recursos, con el objetivo de dejar menos procesos trabajando en segundo plano."
        actions={
          <Button variant="secondary" onClick={() => void refresh(true)} disabled={isBusy}>
            {busy === 'scan' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Analizar de nuevo
          </Button>
        }
      />

      {scan && !scan.supported && (
        <div className="flex items-start gap-2 rounded-fluent border border-fluent-warning/30 bg-fluent-warning/10 p-3 text-sm text-fluent-text">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-fluent-warning" />
          <p className="leading-relaxed">
            Este módulo modifica servicios y el registro de Windows, así que solo funciona en Windows.
            Aquí puedes ver el catálogo, pero no aplicar cambios.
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
            <p className="text-xs text-fluent-textMuted">Ya optimizado</p>
            <p className="text-base font-semibold tabular-nums text-fluent-text">
              {items.filter((item) => item.state === 'applied').length} de {items.length}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 p-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-card text-fluent-textMuted">
            <ShieldCheck size={15} />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-fluent-textMuted">Reversible</p>
            <p className="text-sm font-medium text-fluent-text">Todo desde el historial</p>
          </div>
        </div>
      </div>

      {scan && items.length === 0 && (
        <EmptyState
          icon={AlertTriangle}
          title="No se pudo leer el catálogo de optimización"
          description="El análisis no devolvió ningún elemento. Vuelve a intentarlo; si el problema persiste, reinicia NitroFlow."
          action={
            <Button variant="secondary" onClick={() => void refresh(true)} disabled={isBusy}>
              <RefreshCw size={14} />
              Analizar de nuevo
            </Button>
          }
        />
      )}

      {items.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-fluent border border-fluent-border bg-fluent-surface px-3 py-2">
            <label
              className={`flex items-center gap-2 text-sm ${
                canSelectAll
                  ? 'cursor-pointer text-fluent-text'
                  : 'cursor-not-allowed text-fluent-textMuted'
              }`}
            >
              <input
                type="checkbox"
                checked={allSelected}
                disabled={!canSelectAll}
                onChange={(e) => toggleAll(e.target.checked)}
                className="h-3.5 w-3.5 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
              />
              Seleccionar todo
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">
                {selected.length} de {items.length} seleccionados
              </Badge>
              {experimentalCount > 0 && (
                <span className="text-xs text-fluent-textMuted">
                  {experimentalCount}{' '}
                  {experimentalCount === 1
                    ? 'elemento experimental excluido'
                    : 'elementos experimentales excluidos'}
                </span>
              )}
            </div>
          </div>

          <div className="card space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold tracking-tight text-fluent-text">
                  Servicios innecesarios
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-fluent-textMuted">
                  Cada servicio deshabilitado elimina su proceso.{' '}
                  <span className="text-fluent-warning">Moderado</span> desactiva funciones que algunos
                  usuarios necesitan (Xbox, mapas sin conexión, informes de errores, lápiz) y{' '}
                  <span className="text-fluent-error">Avanzado</span> cambia el comportamiento del
                  sistema (precarga, indexado, impresión).
                </p>
              </div>
              <Badge tone="neutral" className="shrink-0">
                {services.length} servicios
              </Badge>
            </div>
            {busy === 'scan' && services.length === 0 ? (
              <p className="flex items-center gap-2 text-xs text-fluent-textMuted">
                <Loader2 size={13} className="animate-spin" /> Analizando servicios…
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                {services.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    checked={isSelected(item.id)}
                    disabled={isBusy}
                    supported={supported}
                    onToggle={() => toggle(item.id)}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="card space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold tracking-tight text-fluent-text">
                  Ajustes de rendimiento
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-fluent-textMuted">
                  Cambios de configuración de Windows que reducen animaciones, actividad en segundo
                  plano y trabajo de la GPU. Solo afectan a tu usuario y se pueden revertir. Los
                  marcados como <span className="text-fluent-error">Experimental</span> no tienen un
                  beneficio documentado por Microsoft y quedan fuera de «Seleccionar todo».
                </p>
              </div>
              <Badge tone="neutral" className="shrink-0">
                {tweaks.length} ajustes
              </Badge>
            </div>
            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
              {tweaks.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  checked={isSelected(item.id)}
                  disabled={isBusy}
                  supported={supported}
                  onToggle={() => toggle(item.id)}
                />
              ))}
            </div>
          </div>
        </>
      )}

      <div className="card sticky bottom-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-fluent-textMuted">
          {selected.length === 0
            ? 'Selecciona los cambios que quieras aplicar. Todo queda registrado en el historial.'
            : `${pendingSelected.length} por aplicar · ${appliedSelected.length} ya aplicados seleccionados`}
        </p>
        <div className="flex items-center gap-2">
          {appliedSelected.length > 0 && (
            <Button variant="secondary" onClick={() => void revert()} disabled={isBusy}>
              {busy === 'revert' ? <Loader2 size={14} className="animate-spin" /> : <Undo2 size={14} />}
              Revertir ({appliedSelected.length})
            </Button>
          )}
          <Button
            variant="primary"
            onClick={() => void apply()}
            disabled={isBusy || pendingSelected.length === 0}
          >
            {busy === 'apply' ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Sparkles size={14} />
            )}
            Aplicar ({pendingSelected.length})
          </Button>
        </div>
      </div>
    </div>
  )
}
