import { useState } from 'react'
import { CheckCircle2, ChevronDown, FlaskConical, Loader2, Play, Undo2, Wrench, XCircle } from 'lucide-react'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import type { ProOptimizeItem } from '../../../../../shared/types'

export const RISK_META: Record<
  ProOptimizeItem['risk'],
  { label: string; tone: 'success' | 'warning' | 'error'; hint: string }
> = {
  safe: {
    label: 'Seguro',
    tone: 'success',
    hint: 'Cambio reversible sin perder funciones que un PC de escritorio use a diario.'
  },
  moderate: {
    label: 'Moderado',
    tone: 'warning',
    hint: 'Desactiva funciones que algunos usuarios necesitan (Xbox, mapas, informes de errores, lápiz).'
  },
  advanced: {
    label: 'Avanzado',
    tone: 'error',
    hint: 'Cambia el comportamiento del sistema (precarga, indexado, impresión, composición visual).'
  },
  experimental: {
    label: 'Experimental',
    tone: 'error',
    hint: 'Sin beneficio documentado por Microsoft: puede no tener ningún efecto.'
  }
}

export interface TweakStatus {
  label: string
  tone: 'success' | 'neutral' | 'warning'
  hint: string
}

/** True when applying the item turns a Windows feature off (Disable/Desactivar). */
export function isDisableTweak(item: ProOptimizeItem): boolean {
  return /^desactivad/i.test(item.proposedValue.trim())
}

/** Clear label for what the item does to the current Windows state. */
export function getTweakStatus(item: ProOptimizeItem): TweakStatus {
  if (item.state === 'unsupported') {
    return { label: 'No disponible', tone: 'neutral', hint: 'Este elemento no existe en este equipo.' }
  }

  if (item.category === 'service') {
    const startMode = item.currentValue.split(',')[0]?.trim() ?? ''
    if (/deshabilitad/i.test(startMode)) {
      return { label: 'Desactivado', tone: 'neutral', hint: 'El servicio está deshabilitado.' }
    }
    if (/manual/i.test(startMode)) {
      return { label: 'Manual', tone: 'warning', hint: 'El servicio solo se inicia cuando se necesita.' }
    }
    return { label: 'Activado', tone: 'success', hint: 'El servicio está habilitado.' }
  }

  if (isDisableTweak(item)) {
    return item.state === 'applied'
      ? { label: 'Desactivado', tone: 'neutral', hint: 'La función está desactivada en Windows.' }
      : { label: 'Activado', tone: 'success', hint: 'La función está activada en Windows.' }
  }

  const current = item.currentValue.replace(/^Valor actual:\s*/i, '').trim()
  return {
    label: current || 'Sin datos',
    tone: item.state === 'applied' ? 'success' : 'neutral',
    hint: 'Valor actual de la configuración en Windows.'
  }
}

/** Label for the button that applies the NitroFlow change. */
export function getApplyLabel(item: ProOptimizeItem): string {
  if (item.category === 'service') {
    return item.proposedValue === 'Manual' ? 'Pasar a manual' : 'Desactivar'
  }
  return isDisableTweak(item) ? 'Desactivar' : 'Aplicar'
}

/** Label for the button that reverts the NitroFlow change. */
export function getRevertLabel(item: ProOptimizeItem): string {
  if (item.category === 'service') return 'Activar'
  return isDisableTweak(item) ? 'Activar' : 'Restaurar'
}

interface Props {
  item: ProOptimizeItem
  checked: boolean
  disabled: boolean
  supported: boolean
  /** Id of the item whose individual action is running, if any. */
  actionId: string | null
  onToggle: () => void
  onApply: () => void
  onRevert: () => void
}

export function TweakCard({
  item,
  checked,
  disabled,
  supported,
  actionId,
  onToggle,
  onApply,
  onRevert
}: Props) {
  const [open, setOpen] = useState(false)
  const isApplied = item.state === 'applied'
  const isUnsupported = item.state === 'unsupported'
  const risk = RISK_META[item.risk]
  const status = getTweakStatus(item)
  const running = actionId === item.id
  const inputId = `tweak-${item.id}`
  const detailsId = `tweak-details-${item.id}`
  const applyLabel = getApplyLabel(item)
  const revertLabel = getRevertLabel(item)
  const currentDisplay = item.currentValue.replace(/^Valor actual:\s*/i, '').trim() || item.currentValue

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
          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 disabled:opacity-40"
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
            <span title={status.hint}>
              <Badge tone={status.tone}>
                {status.label === 'Activado' ? (
                  <Play size={11} />
                ) : status.label === 'Desactivado' ? (
                  <XCircle size={11} />
                ) : null}
                Estado: {status.label}
              </Badge>
            </span>
            <Badge tone={risk.tone}>
              {item.risk === 'experimental' && <FlaskConical size={11} />}
              {risk.label}
            </Badge>
            <Badge tone="neutral">{item.category === 'service' ? 'Servicio' : 'Registro'}</Badge>
            {isApplied && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-fluent-success">
                <CheckCircle2 size={11} />
                Cambio aplicado por NitroFlow
              </span>
            )}
          </span>
          <span className="mt-1 block text-xs leading-relaxed text-fluent-textMuted">
            {item.description}
          </span>
          <span className="mt-2 grid grid-cols-2 gap-3 border-t border-fluent-border pt-2 text-[11px]">
            <span className="block min-w-0">
              <span className="block text-fluent-textMuted">Ahora en tu PC</span>
              <span className="block break-words text-fluent-text">{currentDisplay}</span>
            </span>
            <span className="block min-w-0">
              <span className="block text-fluent-textMuted">Con NitroFlow</span>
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

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-fluent-border px-3 py-1.5">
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
          Explicación técnica y compatibilidad
        </button>
        <div className="flex items-center gap-1.5">
          {isApplied ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={onRevert}
              disabled={disabled || isUnsupported || running}
              title={`${revertLabel}: volver al comportamiento predeterminado de Windows`}
            >
              {running ? <Loader2 size={13} className="animate-spin" /> : <Undo2 size={13} />}
              {revertLabel}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={onApply}
              disabled={disabled || isUnsupported || running}
              title={`${applyLabel}: ${item.proposedValue}`}
            >
              {running ? <Loader2 size={13} className="animate-spin" /> : <Wrench size={13} />}
              {applyLabel}
            </Button>
          )}
        </div>
      </div>

      <div id={detailsId} hidden={!open} className="space-y-2 border-t border-fluent-border px-3 py-2 text-[11px] leading-relaxed">
        <p>
          <span className="block text-fluent-textMuted">Qué cambia exactamente</span>
          <span className="block break-words font-mono text-fluent-text">{item.technical}</span>
        </p>
        <p>
          <span className="block text-fluent-textMuted">Compatibilidad</span>
          <span className="block text-fluent-text">{item.compatibility}</span>
        </p>
        <p>
          <span className="block text-fluent-textMuted">Nivel de riesgo</span>
          <span className="block text-fluent-text">{risk.hint}</span>
        </p>
        {!supported && (
          <p className="text-fluent-warning">
            Fuera de Windows el catálogo es solo informativo: no se puede aplicar ni revertir.
          </p>
        )}
      </div>
    </div>
  )
}
