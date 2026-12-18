import { useState } from 'react'
import { useAppStore } from '../../store/app.store'
import { Trash2, Search, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import type { CleanupCategory, CleanupResult } from '../../../../shared/types'

export function Cleanup() {
  const { cleanupCategories, setCleanupCategories, addNotification, setLoading, loading, requestConfirm } = useAppStore()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [results, setResults] = useState<CleanupResult[]>([])
  const [hasScanned, setHasScanned] = useState(false)

  const isScanLoading = loading['cleanup-scan']
  const isCleanLoading = loading['cleanup-run']

  const handleScan = async () => {
    setLoading('cleanup-scan', true)
    setResults([])
    try {
      const cats = await window.electronAPI?.scanCleanup() as CleanupCategory[]
      if (cats) {
        setCleanupCategories(cats)
        setHasScanned(true)
        // The optimization profile decides the default selection: "deep"
        // includes advanced categories, "quick" and "custom" start with the
        // safe ones (custom can then be adjusted by hand).
        const profile = useAppStore.getState().settings.optimizationProfile
        if (profile === 'deep') {
          setSelected(new Set(cats.map((c) => c.id)))
        } else {
          setSelected(new Set(cats.filter((c) => c.safe).map((c) => c.id)))
        }
      }
    } catch (err) {
      addNotification({ type: 'error', message: 'Error al escanear: ' + String(err) })
    } finally {
      setLoading('cleanup-scan', false)
    }
  }

  const handleClean = async () => {
    if (selected.size === 0) return
    const confirmed = await requestConfirm({
      title: 'Confirmar limpieza',
      description: `Se limpiarán ${selected.size} categorías seleccionadas. Esta acción no se puede deshacer.`,
      confirmLabel: 'Limpiar ahora',
      cancelLabel: 'Cancelar',
      variant: 'warning'
    })
    if (!confirmed) return

    setLoading('cleanup-run', true)
    try {
      const res = await window.electronAPI?.runCleanup([...selected]) as CleanupResult[]
      if (res) {
        setResults(res)
        const totalFreed = res.reduce((sum, r) => sum + r.freedMB, 0)
        const cleanedIds = new Set(res.filter((r) => r.success).map((r) => r.categoryId))

        setCleanupCategories(
          cleanupCategories.map((cat) =>
            cleanedIds.has(cat.id)
              ? { ...cat, sizeMB: 0, fileCount: 0 }
              : cat
          )
        )
        setSelected((prev) => new Set([...prev].filter((id) => !cleanedIds.has(id))))

        if (res.some((r) => r.requiresAdmin)) {
          addNotification({
            type: 'warning',
            message: 'Algunas categorías requieren ejecutar NitroFlow como administrador.'
          })
        }
        addNotification({
          type: 'success',
          message: `Limpieza completada: ${totalFreed.toFixed(1)} MB liberados`
        })
      }
    } catch (err) {
      addNotification({ type: 'error', message: 'Error en limpieza: ' + String(err) })
    } finally {
      setLoading('cleanup-run', false)
    }
  }

  const totalSelected = cleanupCategories
    .filter((c) => selected.has(c.id))
    .reduce((sum, c) => sum + c.sizeMB, 0)

  const toggleAll = (val: boolean) => {
    if (val) {
      setSelected(new Set(cleanupCategories.map((c) => c.id)))
    } else {
      setSelected(new Set())
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Limpieza del sistema"
        description="Elimina archivos temporales, caché y elementos obsoletos de forma segura"
        actions={
          <>
            <Button variant="secondary" onClick={handleScan} disabled={isScanLoading}>
              <Search size={14} />
              {isScanLoading ? 'Escaneando…' : 'Escanear'}
            </Button>
            {hasScanned && selected.size > 0 && (
              <Button variant="danger" onClick={handleClean} disabled={isCleanLoading}>
                <Trash2 size={14} />
                {isCleanLoading ? 'Limpiando…' : `Limpiar (${totalSelected.toFixed(0)} MB)`}
              </Button>
            )}
          </>
        }
      />

      {!hasScanned && (
        <EmptyState
          icon={Trash2}
          title="Haz clic en Escanear para detectar archivos a limpiar"
        />
      )}

      {hasScanned && cleanupCategories.length === 0 && (
        <EmptyState
          icon={CheckCircle2}
          title="No se encontraron archivos que limpiar"
          description="El análisis no detectó categorías con archivos eliminables. Vuelve a escanear más adelante."
        />
      )}

      {hasScanned && cleanupCategories.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-fluent border border-fluent-border bg-fluent-surface px-3 py-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-fluent-text">
              <input
                type="checkbox"
                checked={selected.size === cleanupCategories.length}
                onChange={(e) => toggleAll(e.target.checked)}
                className="h-3.5 w-3.5 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
              />
              Seleccionar todo
            </label>
            <div className="flex items-center gap-2">
              <Badge tone="accent">
                {selected.size} de {cleanupCategories.length} categorías
              </Badge>
              <span className="font-mono text-xs tabular-nums text-fluent-textMuted">
                {totalSelected.toFixed(1)} MB
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {cleanupCategories.map((cat) => {
              const result = results.find((r) => r.categoryId === cat.id)
              return (
                <CategoryCard
                  key={cat.id}
                  category={cat}
                  selected={selected.has(cat.id)}
                  result={result}
                  onToggle={(checked) => {
                    const next = new Set(selected)
                    if (checked) next.add(cat.id)
                    else next.delete(cat.id)
                    setSelected(next)
                  }}
                />
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

function CategoryCard({
  category,
  selected,
  result,
  onToggle
}: {
  category: CleanupCategory
  selected: boolean
  result?: CleanupResult
  onToggle: (v: boolean) => void
}) {
  return (
    <div
      className={`card flex cursor-pointer items-start gap-3 p-3 transition-colors ${
        selected ? 'border-fluent-accent bg-fluent-card' : 'hover:border-fluent-textMuted/50'
      }`}
      onClick={() => onToggle(!selected)}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={(e) => onToggle(e.target.checked)}
        className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
        onClick={(e) => e.stopPropagation()}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-medium text-fluent-text">{category.name}</span>
            {!category.safe && <Badge tone="warning">Avanzado</Badge>}
          </div>
          <span className="flex-shrink-0 font-mono text-xs font-medium tabular-nums text-fluent-text">
            {category.sizeMB.toFixed(1)} MB
          </span>
        </div>
        <p className="mt-0.5 text-xs text-fluent-textMuted">{category.description}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{category.fileCount} archivos</Badge>
          {result && <ResultBadge result={result} />}
        </div>
      </div>
    </div>
  )
}

function ResultBadge({ result }: { result: CleanupResult }) {
  if (result.requiresAdmin) {
    return (
      <Badge tone="warning">
        <AlertTriangle size={12} />
        Requiere admin
      </Badge>
    )
  }
  if (!result.success) {
    return (
      <Badge tone="error" className="max-w-full">
        <XCircle size={12} className="flex-shrink-0" />
        <span className="truncate">{result.errors[0] ?? 'Error'}</span>
      </Badge>
    )
  }
  if (result.empty) {
    return (
      <Badge tone="neutral">
        <CheckCircle2 size={12} />
        Sin archivos
      </Badge>
    )
  }
  return (
    <Badge tone="success">
      <CheckCircle2 size={12} />
      {`−${result.freedMB.toFixed(1)} MB`}
    </Badge>
  )
}
