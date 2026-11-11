import { useEffect, useRef, useState } from 'react'
import { Gauge, Loader2, Play } from 'lucide-react'
import { Button } from '../../ui/Button'
import { MeasureNote } from './MeasureNote'
import { StatTile } from './StatTile'
import { formatPreciseMs, percentile } from './stats'

const MAX_READS = 100_000
const BUDGET_MS = 100
const MAX_STEPS = 5000

interface ResolutionStats {
  minStepMs: number
  medianStepMs: number
  reads: number
  changes: number
}

function formatMicroMs(ms: number): string {
  return `${(ms * 1000).toFixed(1)} µs`
}

export function TimerResolutionPanel() {
  const [running, setRunning] = useState(false)
  const [stats, setStats] = useState<ResolutionStats | null>(null)
  const [error, setError] = useState<string | null>(null)

  const timeoutRef = useRef<number | null>(null)
  const cancelledRef = useRef(false)

  useEffect(
    () => () => {
      cancelledRef.current = true
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    },
    []
  )

  const start = () => {
    if (running) return
    cancelledRef.current = false
    setRunning(true)
    setStats(null)
    setError(null)

    // Let the disabled button paint before the tight loop blocks the main
    // thread: the measurement itself is synchronous by design.
    timeoutRef.current = window.setTimeout(() => {
      if (cancelledRef.current) return
      const steps: number[] = []
      let prev = performance.now()
      const budgetEnd = prev + BUDGET_MS
      let reads = 0
      let now = prev
      while (reads < MAX_READS) {
        now = performance.now()
        reads += 1
        if (now > prev) {
          steps.push(now - prev)
          prev = now
        }
        if (now >= budgetEnd || steps.length >= MAX_STEPS) break
      }
      if (steps.length === 0) {
        setError(
          'No se observó ningún cambio en performance.now(); no se puede estimar la granularidad.'
        )
      } else {
        setStats({
          minStepMs: Math.min(...steps),
          medianStepMs: percentile(steps, 50),
          reads,
          changes: steps.length
        })
      }
      setRunning(false)
    }, 50)
  }

  return (
    <section className="card space-y-3">
      <header>
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-fluent-text">
          <Gauge size={14} className="text-fluent-textMuted" />
          Granularidad de performance.now()
        </h2>
        <p className="mt-0.5 text-xs text-fluent-textMuted">
          Salto mínimo entre lecturas consecutivas del reloj del renderer.
        </p>
      </header>

      <MeasureNote
        measures="la granularidad efectiva del reloj que ve el renderer: el menor salto observado entre lecturas consecutivas de performance.now() en un bucle ajustado (máx. 100 000 lecturas o 100 ms). La medición bloquea el hilo del renderer hasta 100 ms."
        notMeasures="la resolución del reloj hardware ni latencia alguna. Chromium puede limitar la precisión por privacidad (típicamente a 100 µs): un valor de ~100 µs puede ser un límite impuesto al navegador, no el reloj real del sistema."
      />

      <Button variant="primary" size="sm" onClick={start} disabled={running}>
        {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
        {running ? 'Midiendo…' : 'Medir granularidad'}
      </Button>

      {error && <p className="text-xs text-fluent-error">{error}</p>}

      {stats && (
        <div className="grid grid-cols-3 gap-2">
          <StatTile
            label="Resolución observada"
            value={formatMicroMs(stats.minStepMs)}
            hint={formatPreciseMs(stats.minStepMs)}
          />
          <StatTile
            label="Salto típico (mediana)"
            value={formatMicroMs(stats.medianStepMs)}
            hint={`${stats.changes} cambios observados`}
          />
          <StatTile
            label="Lecturas del reloj"
            value={stats.reads.toLocaleString('es-ES')}
            hint="bucle ajustado"
          />
        </div>
      )}
    </section>
  )
}