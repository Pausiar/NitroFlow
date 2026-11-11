import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, FolderOpen, HardDrive, Info, Loader2, Play, Trash2 } from 'lucide-react'
import type { RustDiskBenchmark } from '../../../../../shared/types'
import { useAppStore } from '../../../store/app.store'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { TextField } from '../../ui/TextField'
import { unwrapRustResult } from './core'
import { StatTile } from './StatTile'

const SIZES = [64, 128, 256, 512] as const
const MAX_HISTORY = 50

interface BenchRun extends RustDiskBenchmark {
  id: string
  at: number
}

interface Props {
  /** Non-null when the Rust sidecar could not be reached; disables the run. */
  coreError: string | null
}

function formatClock(at: number): string {
  return new Date(at).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

export function DiskBenchmarkPanel({ coreError }: Props) {
  const requestConfirm = useAppStore((s) => s.requestConfirm)
  const addNotification = useAppStore((s) => s.addNotification)

  const [sizeMb, setSizeMb] = useState<number>(128)
  const [path, setPath] = useState('')
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [history, setHistory] = useState<BenchRun[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [lastError, setLastError] = useState<string | null>(null)

  const intervalRef = useRef<number | null>(null)
  const cancelledRef = useRef(false)

  useEffect(
    () => () => {
      cancelledRef.current = true
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current)
    },
    []
  )

  const run = async () => {
    if (running) return
    const target = path.trim()
    const confirmed = await requestConfirm({
      title: '¿Ejecutar el benchmark de disco?',
      description: `Se escribirá y se borrará un archivo temporal real de ${sizeMb} MiB en ${
        target || 'la carpeta temporal del sistema (%TEMP%)'
      }. La escritura se fuerza al disco antes de medir la lectura, y el archivo se elimina al terminar (también si hay errores). No se modifica ningún archivo tuyo.`,
      confirmLabel: 'Ejecutar',
      cancelLabel: 'Cancelar',
      variant: 'warning'
    })
    if (!confirmed || cancelledRef.current) return

    setRunning(true)
    setLastError(null)
    setElapsed(0)
    const startedAt = Date.now()
    intervalRef.current = window.setInterval(() => {
      setElapsed(Math.round((Date.now() - startedAt) / 1000))
    }, 500)

    try {
      const result = unwrapRustResult(
        await window.electronAPI?.rust.diskBenchmark(sizeMb, target || undefined)
      )
      if (cancelledRef.current) return
      const entry: BenchRun = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        at: Date.now(),
        readMBs: result.readMBs,
        writeMBs: result.writeMBs,
        sizeMb: result.sizeMb,
        path: result.path
      }
      setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY))
      addNotification({
        type: 'success',
        message: `Benchmark completado: escritura ${entry.writeMBs.toFixed(1)} MiB/s · lectura ${entry.readMBs.toFixed(1)} MiB/s.`
      })
    } catch (err) {
      if (cancelledRef.current) return
      const message = err instanceof Error ? err.message : String(err)
      setLastError(message)
      addNotification({ type: 'error', message: `El benchmark falló: ${message}` })
    } finally {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current)
        intervalRef.current = null
      }
      if (!cancelledRef.current) setRunning(false)
    }
  }

  const toggleSelect = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(-2)
    )
  }

  const clearHistory = () => {
    setHistory([])
    setSelected([])
  }

  const latest = history[0] ?? null
  const pair = selected
    .map((id) => history.find((r) => r.id === id))
    .filter((r): r is BenchRun => Boolean(r))
    .sort((a, b) => a.at - b.at)

  return (
    <>
      <section className="card space-y-4">
        <header>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-fluent-text">
            <HardDrive size={14} className="text-fluent-textMuted" />
            Benchmark de disco secuencial
          </h2>
          <p className="mt-0.5 text-xs text-fluent-textMuted">
            Escritura y lectura reales de un archivo temporal a través del núcleo Rust.
          </p>
        </header>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className="mb-1 block text-xs font-medium text-fluent-textMuted">
              Tamaño del archivo
            </span>
            <div className="inline-flex gap-1 rounded-fluent border border-fluent-border bg-fluent-surface p-1">
              {SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={sizeMb === size}
                  disabled={running}
                  onClick={() => setSizeMb(size)}
                  className={`h-7 rounded px-2.5 text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 disabled:pointer-events-none disabled:opacity-50 ${
                    sizeMb === size
                      ? 'bg-fluent-accent text-fluent-onAccent'
                      : 'text-fluent-textMuted hover:bg-fluent-card hover:text-fluent-text'
                  }`}
                >
                  {size} MiB
                </button>
              ))}
            </div>
          </div>

          <div className="min-w-[220px] flex-1">
            <label
              htmlFor="bench-path"
              className="mb-1 block text-xs font-medium text-fluent-textMuted"
            >
              Carpeta de destino (opcional)
            </label>
            <TextField
              id="bench-path"
              icon={FolderOpen}
              value={path}
              onChange={(e) => setPath(e.target.value)}
              placeholder="Vacío = carpeta temporal del sistema"
              disabled={running}
              spellCheck={false}
            />
          </div>

          <Button
            variant="primary"
            onClick={() => void run()}
            disabled={running || coreError !== null}
            title={coreError ? `Núcleo Rust no disponible: ${coreError}` : undefined}
          >
            {running ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Play size={14} />
            )}
            {running ? 'Midiendo…' : 'Ejecutar benchmark'}
          </Button>
        </div>

        <p className="text-xs text-fluent-textMuted">
          La carpeta debe existir y ser escribible. Se escribe un archivo real de {sizeMb} MiB con
          un patrón variado, se fuerza a disco (flush) y se lee de vuelta; después se borra.
        </p>

        {running && (
          <div className="flex flex-wrap items-center gap-2 rounded-fluent border border-fluent-border bg-fluent-card p-3 text-xs text-fluent-textMuted">
            <Loader2 size={14} className="animate-spin text-fluent-accent" />
            <span className="font-medium text-fluent-text">Midiendo escritura y lectura…</span>
            <span className="tabular-nums">{elapsed} s transcurridos</span>
            <span>· puede tardar hasta 120 s según el disco y el tamaño. No cierres NitroFlow.</span>
          </div>
        )}

        {lastError && !running && (
          <div className="flex items-start gap-2 rounded-fluent border border-fluent-error/30 bg-fluent-error/10 p-3 text-xs text-fluent-error">
            <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
            <p>El benchmark falló: {lastError}</p>
          </div>
        )}

        {latest && !running && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <StatTile
                label="Escritura secuencial"
                value={latest.writeMBs.toFixed(1)}
                unit="MiB/s"
              />
              <StatTile
                label="Lectura secuencial"
                value={latest.readMBs.toFixed(1)}
                unit="MiB/s"
              />
            </div>
            <p className="text-xs text-fluent-textMuted">
              Última ejecución: {latest.sizeMb} MiB · <span title={latest.path}>{latest.path}</span>{' '}
              · {formatClock(latest.at)}
            </p>
            <p className="flex items-start gap-1.5 text-xs text-fluent-textMuted">
              <Info size={12} className="mt-0.5 flex-shrink-0" />
              La lectura puede servirse desde la caché de archivos de Windows: es una medida real
              de la E/S de este proceso, no una afirmación sobre la velocidad bruta del dispositivo.
            </p>
          </div>
        )}
      </section>

      <section className="card space-y-3">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-fluent-text">Historial de la sesión</h2>
            <p className="mt-0.5 text-xs text-fluent-textMuted">
              Solo vive mientras NitroFlow esté abierto; no se guarda en disco. Marca dos
              ejecuciones para compararlas (A = anterior, B = posterior).
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={clearHistory}
            disabled={history.length === 0}
          >
            <Trash2 size={13} />
            Limpiar
          </Button>
        </header>

        {history.length === 0 ? (
          <EmptyState
            icon={HardDrive}
            title="Sin ejecuciones todavía"
            description="Ejecuta tu primer benchmark para ver aquí los resultados y comparar ejecuciones entre sí."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-fluent-textMuted">
                    <th className="w-8 py-1.5 pr-2" aria-label="Selección" />
                    <th className="py-1.5 pr-3 font-medium">Hora</th>
                    <th className="py-1.5 pr-3 font-medium">Tamaño</th>
                    <th className="py-1.5 pr-3 font-medium">Ruta</th>
                    <th className="py-1.5 pr-3 font-medium">Escritura (MiB/s)</th>
                    <th className="py-1.5 font-medium">Lectura (MiB/s)</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((run) => (
                    <tr
                      key={run.id}
                      className={`border-t border-fluent-border ${
                        selected.includes(run.id) ? 'bg-fluent-accent/5' : ''
                      }`}
                    >
                      <td className="py-1.5 pr-2">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 accent-fluent-accent"
                          checked={selected.includes(run.id)}
                          onChange={() => toggleSelect(run.id)}
                          aria-label={`Comparar la ejecución de ${formatClock(run.at)}`}
                        />
                      </td>
                      <td className="py-1.5 pr-3 tabular-nums text-fluent-text">
                        {formatClock(run.at)}
                      </td>
                      <td className="py-1.5 pr-3 tabular-nums text-fluent-textMuted">
                        {run.sizeMb} MiB
                      </td>
                      <td
                        className="max-w-[180px] truncate py-1.5 pr-3 text-fluent-textMuted"
                        title={run.path}
                      >
                        {run.path}
                      </td>
                      <td className="py-1.5 pr-3 tabular-nums text-fluent-text">
                        {run.writeMBs.toFixed(1)}
                      </td>
                      <td className="py-1.5 tabular-nums text-fluent-text">
                        {run.readMBs.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pair.length === 2 && <Comparison a={pair[0]} b={pair[1]} />}
          </>
        )}
      </section>
    </>
  )
}

function Comparison({ a, b }: { a: BenchRun; b: BenchRun }) {
  const mismatch = a.sizeMb !== b.sizeMb || a.path !== b.path
  return (
    <div className="space-y-2 rounded-fluent border border-fluent-border bg-fluent-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs font-semibold text-fluent-text">Comparación (B − A)</p>
        <Badge tone="neutral">
          A: {formatClock(a.at)} · B: {formatClock(b.at)}
        </Badge>
      </div>
      {mismatch && (
        <p className="text-xs text-fluent-warning">
          Las ejecuciones usan tamaños o rutas distintos: la comparación es orientativa.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <DeltaTile label="Escritura" a={a.writeMBs} b={b.writeMBs} />
        <DeltaTile label="Lectura" a={a.readMBs} b={b.readMBs} />
      </div>
    </div>
  )
}

function DeltaTile({ label, a, b }: { label: string; a: number; b: number }) {
  const delta = b - a
  const pct = a > 0 ? (delta / a) * 100 : null
  const tone =
    delta > 0 ? 'text-fluent-success' : delta < 0 ? 'text-fluent-error' : 'text-fluent-textMuted'
  return (
    <div className="rounded-fluent bg-fluent-surface p-2.5">
      <p className="text-xs text-fluent-textMuted">{label}</p>
      <p className="mt-0.5 text-xs tabular-nums text-fluent-textMuted">
        {a.toFixed(1)} → {b.toFixed(1)} MiB/s
      </p>
      <p className={`mt-0.5 text-sm font-semibold tabular-nums ${tone}`}>
        {delta >= 0 ? '+' : ''}
        {delta.toFixed(1)} MiB/s
        {pct !== null && (
          <span className="ml-1 text-xs font-normal">
            ({pct >= 0 ? '+' : ''}
            {pct.toFixed(1)} %)
          </span>
        )}
      </p>
    </div>
  )
}