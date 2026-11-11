import { useState } from 'react'
import { useAppStore } from '../../store/app.store'
import { Search, Trash2, AlertTriangle, Database, CheckCircle2 } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import type { RegistryEntry } from '../../../../shared/types'

const SEVERITY_TONES: Record<RegistryEntry['severity'], 'neutral' | 'accent' | 'success' | 'warning' | 'error'> = {
  High: 'error',
  Medium: 'warning',
  Low: 'accent'
}

export function Registry() {
  const { registryEntries, setRegistryEntries, addNotification, setLoading, loading, requestConfirm } = useAppStore()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [hasScanned, setHasScanned] = useState(false)

  const isScanLoading = loading['registry-scan']
  const isCleanLoading = loading['registry-clean']

  const handleScan = async () => {
    setLoading('registry-scan', true)
    try {
      const entries = await window.electronAPI?.scanRegistry() as RegistryEntry[]
      if (entries) {
        setRegistryEntries(entries)
        setHasScanned(true)
        const safeIds = entries.filter((e) => e.safe).map((e) => e.id)
        setSelected(new Set(safeIds))
        addNotification({ type: 'info', message: `Se encontraron ${entries.length} entradas en el registro` })
      }
    } catch (err) {
      addNotification({ type: 'error', message: 'Error al escanear registro: ' + String(err) })
    } finally {
      setLoading('registry-scan', false)
    }
  }

  const toggleEntry = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  const handleClean = async () => {
    if (selected.size === 0) return
    const confirmed = await requestConfirm({
      title: 'Limpiar entradas del registro',
      description: `Se limpiarán ${selected.size} entradas del registro. Se creará una copia de seguridad automáticamente antes de proceder.`,
      confirmLabel: 'Limpiar registro',
      variant: 'warning'
    })
    if (!confirmed) return

    setLoading('registry-clean', true)
    try {
      const result = await window.electronAPI?.cleanRegistry([...selected]) as {
        fixed: number
        backed_up: boolean
        errors: string[]
      }
      if (result) {
        addNotification({
          type: 'success',
          message: `Registro limpiado: ${result.fixed} entradas corregidas${result.backed_up ? ' (copia de seguridad creada)' : ''}`
        })
        // Re-scan
        handleScan()
      }
    } catch (err) {
      addNotification({ type: 'error', message: 'Error al limpiar registro: ' + String(err) })
    } finally {
      setLoading('registry-clean', false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Optimización del Registro"
        description="Detecta y elimina entradas huérfanas e inválidas del registro de Windows"
        actions={
          <>
            <Button variant="secondary" onClick={handleScan} disabled={isScanLoading}>
              <Search size={14} />
              {isScanLoading ? 'Escaneando…' : 'Analizar'}
            </Button>
            {hasScanned && selected.size > 0 && (
              <Button variant="danger" onClick={handleClean} disabled={isCleanLoading}>
                <Trash2 size={14} />
                {isCleanLoading ? 'Limpiando…' : `Limpiar (${selected.size})`}
              </Button>
            )}
          </>
        }
      />

      <div className="flex items-start gap-2.5 rounded-fluent border border-fluent-warning/30 bg-fluent-warning/10 p-3">
        <AlertTriangle size={14} className="mt-0.5 flex-shrink-0 text-fluent-warning" />
        <p className="text-xs text-fluent-warning">
          <strong>Aviso de seguridad:</strong> Siempre se crea una copia de seguridad antes de modificar el registro.
          Las claves críticas del sistema están protegidas y no pueden modificarse.
        </p>
      </div>

      {!hasScanned ? (
        <EmptyState
          icon={Database}
          title="Haz clic en Analizar para buscar entradas problemáticas"
        />
      ) : registryEntries.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="El registro está limpio"
          description="No se encontraron entradas problemáticas"
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-fluent border border-fluent-border bg-fluent-surface px-3 py-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-fluent-text">
              <input
                type="checkbox"
                checked={selected.size === registryEntries.length}
                onChange={(e) => {
                  if (e.target.checked) setSelected(new Set(registryEntries.map((e) => e.id)))
                  else setSelected(new Set())
                }}
                className="h-3.5 w-3.5 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
              />
              Seleccionar todo
            </label>
            <Badge tone="accent">
              {selected.size} de {registryEntries.length} seleccionadas
            </Badge>
          </div>

          <div className="card overflow-hidden p-0">
            {registryEntries.map((entry) => (
              <div
                key={entry.id}
                className={`flex cursor-pointer items-start gap-3 border-l-2 border-t border-t-fluent-border/60 px-3 py-2.5 transition-colors first:border-t-0 hover:bg-fluent-card ${
                  selected.has(entry.id) ? 'border-l-fluent-accent bg-fluent-card' : 'border-l-transparent'
                }`}
                onClick={() => toggleEntry(entry.id)}
              >
                <input
                  type="checkbox"
                  checked={selected.has(entry.id)}
                  onChange={() => toggleEntry(entry.id)}
                  className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
                  onClick={(e) => e.stopPropagation()}
                />
                <div className="min-w-0 flex-1">
                  <div
                    className="truncate font-mono text-xs text-fluent-textMuted"
                    title={`${entry.key}\\${entry.value}`}
                  >
                    {entry.key}\\{entry.value}
                  </div>
                  <p className="mt-0.5 text-sm text-fluent-text">{entry.reason}</p>
                </div>
                <Badge tone={SEVERITY_TONES[entry.severity]} className="flex-shrink-0">
                  {entry.severity}
                </Badge>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
