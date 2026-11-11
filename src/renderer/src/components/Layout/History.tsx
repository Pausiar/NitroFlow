import { useEffect } from 'react'
import { useAppStore } from '../../store/app.store'
import { RotateCcw, CheckCircle2, XCircle, History as HistoryIcon } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import type { ActionType } from '../../../../shared/types'

const TYPE_BADGE: Record<ActionType, { label: string; tone: 'neutral' | 'accent' | 'warning' }> = {
  cleanup: { label: 'Limpieza', tone: 'accent' },
  registry: { label: 'Registro', tone: 'warning' },
  startup: { label: 'Inicio', tone: 'accent' },
  process: { label: 'Proceso', tone: 'neutral' },
  service: { label: 'Servicio', tone: 'warning' },
  settings: { label: 'Ajustes', tone: 'neutral' }
}

export function History() {
  const { actionHistory, setActionHistory, addNotification, requestConfirm } = useAppStore()

  useEffect(() => {
    window.electronAPI?.getHistory().then((h) => {
      if (Array.isArray(h)) setActionHistory(h as never)
    })
  }, [])

  const handleUndo = async (id: string) => {
    const action = actionHistory.find((a) => a.id === id)
    const confirmed = await requestConfirm({
      title: '¿Deshacer esta acción?',
      description: action
        ? `Se restaurará el estado anterior del sistema: "${action.description}".`
        : 'Se restaurará el estado anterior del sistema.',
      confirmLabel: 'Deshacer',
      variant: 'danger'
    })
    if (!confirmed) return
    const result = await window.electronAPI?.undoAction(id) as { success: boolean; error?: string }
    if (result?.success) {
      addNotification({ type: 'success', message: 'Acción deshecha correctamente' })
      window.electronAPI?.getHistory().then((h) => {
        if (Array.isArray(h)) setActionHistory(h as never)
      })
    } else {
      addNotification({ type: 'error', message: result?.error ?? 'No se pudo deshacer' })
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Historial de acciones"
        description="Registro de todas las operaciones realizadas"
      />

      {actionHistory.length === 0 ? (
        <EmptyState
          icon={HistoryIcon}
          title="No hay acciones registradas todavía"
          description="Las limpiezas, optimizaciones y cambios de servicios aparecerán aquí, con la opción de deshacerlos."
        />
      ) : (
        <div className="card overflow-hidden p-0">
          <div className="flex items-center gap-3 border-b border-fluent-border bg-fluent-card px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-fluent-text">
            <span className="hidden w-[124px] shrink-0 sm:block">Fecha</span>
            <span className="w-[92px] shrink-0">Tipo</span>
            <span className="min-w-0 flex-1">Acción</span>
            <span className="w-[104px] shrink-0">Estado</span>
            <span className="w-[104px] shrink-0" />
          </div>
          <ul className="divide-y divide-fluent-border">
            {actionHistory.map((action) => {
              const type = TYPE_BADGE[action.type] ?? { label: action.type, tone: 'neutral' as const }
              return (
                <li
                  key={action.id}
                  className="flex items-center gap-3 px-4 py-2.5"
                >
                  <span className="hidden w-[124px] shrink-0 text-xs tabular-nums text-fluent-textMuted sm:block">
                    {new Date(action.timestamp).toLocaleString('es-ES', {
                      dateStyle: 'short',
                      timeStyle: 'short'
                    })}
                  </span>
                  <span className="w-[92px] shrink-0">
                    <Badge tone={type.tone}>{type.label}</Badge>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block truncate text-sm ${
                        action.undone ? 'text-fluent-textMuted line-through' : 'text-fluent-text'
                      }`}
                      title={action.description}
                    >
                      {action.description}
                    </span>
                    {action.details && (
                      <span className="block truncate text-xs text-fluent-textMuted" title={action.details}>
                        {action.details}
                      </span>
                    )}
                  </span>
                  <span className="w-[104px] shrink-0">
                    {action.undone ? (
                      <Badge tone="neutral">
                        <XCircle size={11} />
                        Deshecha
                      </Badge>
                    ) : (
                      <Badge tone="success">
                        <CheckCircle2 size={11} />
                        Completada
                      </Badge>
                    )}
                  </span>
                  <span className="flex w-[104px] shrink-0 justify-end">
                    {action.reversible && !action.undone && (
                      <Button size="sm" variant="secondary" onClick={() => handleUndo(action.id)}>
                        <RotateCcw size={12} />
                        Deshacer
                      </Button>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
