import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Undo2
} from 'lucide-react'
import { useAppStore } from '../../store/app.store'
import type {
  ProOptimizeApplyResult,
  ProOptimizeItem,
  ProOptimizeScanResult
} from '../../../../shared/types'

const RISK_BADGE: Record<ProOptimizeItem['risk'], { label: string; className: string }> = {
  safe: { label: 'Seguro', className: 'bg-green-500/15 text-green-400' },
  advanced: { label: 'Avanzado', className: 'bg-yellow-500/15 text-yellow-400' }
}

function ItemRow({
  item,
  checked,
  disabled,
  onToggle
}: {
  item: ProOptimizeItem
  checked: boolean
  disabled: boolean
  onToggle: () => void
}) {
  const isApplied = item.state === 'applied'
  const isUnsupported = item.state === 'unsupported'
  const risk = RISK_BADGE[item.risk]

  return (
    <label
      className={`flex items-start gap-3 rounded-fluent border p-3 transition-colors ${
        isUnsupported
          ? 'border-fluent-border opacity-50 cursor-not-allowed'
          : checked
            ? 'border-fluent-accent/60 bg-fluent-accent/5 cursor-pointer'
            : 'border-fluent-border hover:border-fluent-accent/40 cursor-pointer'
      }`}
    >
      <input
        type="checkbox"
        className="mt-1 accent-fluent-accent"
        checked={checked}
        disabled={disabled || isUnsupported}
        onChange={onToggle}
      />
      <span className="flex-1 min-w-0">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-fluent-text">{item.title}</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${risk.className}`}>
            {risk.label}
          </span>
          {isApplied && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-fluent-accent/20 text-fluent-accent font-medium flex items-center gap-1">
              <CheckCircle2 size={9} /> Aplicado
            </span>
          )}
        </span>
        <span className="block text-xs text-fluent-textMuted mt-1 leading-relaxed">{item.description}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          <span className="text-fluent-textMuted">
            Estado: <span className="text-fluent-text">{item.currentValue}</span>
          </span>
          <span className="text-fluent-accent/80">{item.impact}</span>
        </span>
      </span>
    </label>
  )
}

export function ProOptimizer() {
  const { addNotification } = useAppStore()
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

  const isSelected = (id: string) => selected.includes(id)
  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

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

  const isBusy = busy !== null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fluent-text flex items-center gap-2">
            <Sparkles size={20} className="text-fluent-accent" />
            Optimización profesional
          </h1>
          <p className="text-fluent-textMuted text-sm mt-1">
            Desactiva servicios de Windows que no necesitas y ajustes que consumen recursos, con el
            objetivo de dejar menos procesos trabajando en segundo plano.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh(true)}
          disabled={isBusy}
          className="btn-secondary inline-flex items-center gap-2 disabled:opacity-60"
        >
          {busy === 'scan' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          Analizar de nuevo
        </button>
      </div>

      {scan && !scan.supported && (
        <div className="card border border-yellow-500/30 bg-yellow-500/5 text-sm text-fluent-text flex items-start gap-2">
          <AlertTriangle size={16} className="text-yellow-400 mt-0.5 shrink-0" />
          <p>
            Este módulo modifica servicios y el registro de Windows, así que solo funciona en Windows.
            Aquí puedes ver el catálogo, pero no aplicar cambios.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card flex items-center gap-3">
          <div className="p-2 rounded-fluent bg-fluent-accent/15">
            <Cpu size={18} className="text-fluent-accent" />
          </div>
          <div>
            <p className="text-xs text-fluent-textMuted">Procesos activos</p>
            <p className="text-lg font-semibold text-fluent-text">
              {scan?.processCount ?? '—'}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-3">
          <div className="p-2 rounded-fluent bg-green-500/15">
            <CheckCircle2 size={18} className="text-green-400" />
          </div>
          <div>
            <p className="text-xs text-fluent-textMuted">Ya optimizado</p>
            <p className="text-lg font-semibold text-fluent-text">
              {items.filter((item) => item.state === 'applied').length} de {items.length}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-3">
          <div className="p-2 rounded-fluent bg-fluent-surface">
            <ShieldCheck size={18} className="text-fluent-textMuted" />
          </div>
          <div>
            <p className="text-xs text-fluent-textMuted">Reversible</p>
            <p className="text-sm font-medium text-fluent-text">Todo desde el historial</p>
          </div>
        </div>
      </div>

      <div className="card space-y-3">
        <div>
          <h2 className="font-semibold text-fluent-text">Servicios innecesarios</h2>
          <p className="text-xs text-fluent-textMuted mt-1">
            Cada servicio deshabilitado elimina su proceso. Los marcados como{' '}
            <span className="text-yellow-400">Avanzado</span> pueden afectar a funciones concretas
            (impresión, búsqueda, lápiz o precarga de apps).
          </p>
        </div>
        {busy === 'scan' && services.length === 0 ? (
          <p className="text-xs text-fluent-textMuted flex items-center gap-2">
            <Loader2 size={13} className="animate-spin" /> Analizando servicios…
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {services.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                checked={isSelected(item.id)}
                disabled={isBusy}
                onToggle={() => toggle(item.id)}
              />
            ))}
          </div>
        )}
      </div>

      <div className="card space-y-3">
        <div>
          <h2 className="font-semibold text-fluent-text">Ajustes de rendimiento</h2>
          <p className="text-xs text-fluent-textMuted mt-1">
            Cambios de configuración de Windows que reducen animaciones, actividad en segundo plano y
            trabajo de la GPU. Solo afectan a tu usuario y se pueden revertir.
          </p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {tweaks.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              checked={isSelected(item.id)}
              disabled={isBusy}
              onToggle={() => toggle(item.id)}
            />
          ))}
        </div>
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-3 sticky bottom-3">
        <p className="text-xs text-fluent-textMuted">
          {selected.length === 0
            ? 'Selecciona los cambios que quieras aplicar. Todo queda registrado en el historial.'
            : `${pendingSelected.length} por aplicar · ${appliedSelected.length} ya aplicados seleccionados`}
        </p>
        <div className="flex items-center gap-2">
          {appliedSelected.length > 0 && (
            <button
              type="button"
              onClick={() => void revert()}
              disabled={isBusy}
              className="btn-secondary inline-flex items-center gap-2 disabled:opacity-60"
            >
              {busy === 'revert' ? <Loader2 size={14} className="animate-spin" /> : <Undo2 size={14} />}
              Revertir ({appliedSelected.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void apply()}
            disabled={isBusy || pendingSelected.length === 0}
            className="btn-primary inline-flex items-center gap-2 disabled:opacity-60"
          >
            {busy === 'apply' ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Sparkles size={14} />
            )}
            Aplicar ({pendingSelected.length})
          </button>
        </div>
      </div>
    </div>
  )
}
