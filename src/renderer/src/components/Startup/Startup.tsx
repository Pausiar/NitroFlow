import { useState, useEffect } from 'react'
import { useAppStore } from '../../store/app.store'
import { RefreshCw, Rocket, AlertTriangle, CheckCircle, MinusCircle, Search } from 'lucide-react'
import type { StartupEntry } from '../../../../shared/types'
import { PageHeader } from '../ui/PageHeader'
import { Button } from '../ui/Button'
import { Switch } from '../ui/Switch'
import { TextField } from '../ui/TextField'
import { Badge } from '../ui/Badge'
import { EmptyState } from '../ui/EmptyState'

const IMPACT_TONE: Record<StartupEntry['impact'], 'error' | 'warning' | 'success' | 'neutral'> = {
  High: 'error',
  Medium: 'warning',
  Low: 'success',
  Unknown: 'neutral'
}

const IMPACT_LABEL: Record<StartupEntry['impact'], string> = {
  High: 'Alto impacto',
  Medium: 'Impacto medio',
  Low: 'Bajo impacto',
  Unknown: 'Desconocido'
}

export function Startup() {
  const { startupEntries, setStartupEntries, addNotification, setLoading, loading, requestConfirm } = useAppStore()
  const [filter, setFilter] = useState('')

  const isLoading = loading['startup']

  const loadEntries = async () => {
    setLoading('startup', true)
    try {
      const entries = await window.electronAPI?.getStartup() as StartupEntry[]
      if (entries) setStartupEntries(entries)
    } finally {
      setLoading('startup', false)
    }
  }

  useEffect(() => { loadEntries() }, [])

  const handleToggle = async (id: string, enabled: boolean) => {
    const entry = startupEntries.find((e) => e.id === id)
    if (!entry) return

    const action = enabled ? 'habilitar' : 'deshabilitar'
    const confirmed = await requestConfirm({
      title: `¿Deseas ${action} este programa?`,
      description: `Programa de inicio: "${entry.name}".`,
      confirmLabel: enabled ? 'Habilitar' : 'Deshabilitar',
      variant: 'info'
    })
    if (!confirmed) return

    const result = await window.electronAPI?.toggleStartup(id, enabled) as { success: boolean; error?: string }
    if (result?.success) {
      addNotification({ type: 'success', message: `"${entry.name}" ${enabled ? 'habilitado' : 'deshabilitado'} en el inicio` })
      setStartupEntries(
        startupEntries.map((e) => (e.id === id ? { ...e, enabled } : e))
      )
    } else {
      addNotification({ type: 'error', message: result?.error ?? 'Error al cambiar estado' })
    }
  }

  const filtered = startupEntries.filter(
    (e) =>
      e.name.toLowerCase().includes(filter.toLowerCase()) ||
      e.publisher.toLowerCase().includes(filter.toLowerCase())
  )

  const highImpactEnabled = filtered.filter((e) => e.enabled && e.impact === 'High').length

  return (
    <div className="space-y-4">
      <PageHeader
        title="Administrador de inicio"
        description="Controla qué programas se inician automáticamente con Windows"
        actions={
          <Button variant="secondary" onClick={loadEntries} disabled={isLoading}>
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            Actualizar
          </Button>
        }
      />

      {highImpactEnabled > 0 && (
        <div className="flex items-start gap-2.5 rounded-fluent border-l-2 border-fluent-warning bg-fluent-warning/10 px-3 py-2.5">
          <AlertTriangle size={15} className="mt-0.5 flex-shrink-0 text-fluent-warning" />
          <div className="space-y-0.5 text-xs text-fluent-warning">
            <p>
              Tienes <strong className="font-semibold">{highImpactEnabled} programa(s) de alto impacto</strong> habilitados en el inicio.
            </p>
            <p>Deshabilitarlos puede mejorar significativamente el tiempo de arranque.</p>
          </div>
        </div>
      )}

      <div className="max-w-sm">
        <TextField
          icon={Search}
          type="text"
          placeholder="Buscar programas…"
          aria-label="Buscar programas de inicio"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Rocket}
          title={
            isLoading
              ? 'Cargando…'
              : filter
                ? 'Ningún programa coincide con la búsqueda'
                : 'No hay entradas de inicio'
          }
          description={filter ? `No hay resultados para "${filter}".` : undefined}
        />
      ) : (
        <div className="divide-y divide-fluent-border overflow-hidden rounded-fluentLg border border-fluent-border bg-fluent-surface">
          {filtered.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center gap-4 px-3 py-2.5 transition-colors duration-150 hover:bg-fluent-card/60"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-fluent-text">{entry.name}</span>
                  <Badge tone={IMPACT_TONE[entry.impact]} className="flex-shrink-0">
                    {IMPACT_LABEL[entry.impact]}
                  </Badge>
                  <Badge tone="neutral" className="flex-shrink-0">
                    {entry.location}
                  </Badge>
                </div>
                {(entry.publisher || entry.command) && (
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-fluent-textMuted">
                    {entry.publisher && <span className="flex-shrink-0">{entry.publisher}</span>}
                    {entry.command && (
                      <span className="truncate font-mono" title={entry.command}>
                        {entry.command}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-shrink-0 items-center gap-3">
                <span
                  className={`flex items-center gap-1 text-xs ${
                    entry.enabled ? 'text-fluent-success' : 'text-fluent-textMuted'
                  }`}
                >
                  {entry.enabled ? <CheckCircle size={12} /> : <MinusCircle size={12} />}
                  {entry.enabled ? 'Habilitado' : 'Deshabilitado'}
                </span>
                <Switch
                  checked={entry.enabled}
                  onChange={(next) => handleToggle(entry.id, next)}
                  label={`Habilitar ${entry.name} en el inicio`}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
