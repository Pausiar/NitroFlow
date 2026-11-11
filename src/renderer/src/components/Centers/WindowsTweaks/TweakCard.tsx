import { useState } from 'react'
import { CheckCircle2, ChevronDown, FlaskConical, Loader2, Undo2, Wrench } from 'lucide-react'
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
  const running = actionId === item.id
  const inputId = `tweak-${item.id}`
  const detailsId = `tweak-details-${item.id}`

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
            <Badge tone={risk.tone}>
              {item.risk === 'experimental' && <FlaskConical size={11} />}
              {risk.label}
            </Badge>
            <Badge tone="neutral">{item.category === 'service' ? 'Servicio' : 'Registro'}</Badge>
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
            >
              {running ? <Loader2 size={13} className="animate-spin" /> : <Undo2 size={13} />}
              Revertir
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={onApply}
              disabled={disabled || isUnsupported || running}
            >
              {running ? <Loader2 size={13} className="animate-spin" /> : <Wrench size={13} />}
              Aplicar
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