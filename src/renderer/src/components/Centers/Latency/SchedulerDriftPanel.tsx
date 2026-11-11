import { useEffect, useRef, useState } from 'react'
import { Loader2, Play, Timer } from 'lucide-react'
import { Button } from '../../ui/Button'
import { MeasureNote } from './MeasureNote'
import { StatTile } from './StatTile'
import { formatPreciseMs, mean, percentile } from './stats'

const SAMPLES = 200
const DELAY_MS = 10

interface DriftStats {
  mean: number
  p95: number
  max: number
  samples: number
}

export function SchedulerDriftPanel() {
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(0)
  const [stats, setStats] = useState<DriftStats | null>(null)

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
    setDone(0)
    setStats(null)

    const drifts: number[] = []
    let expected = performance.now() + DELAY_MS

    const step = () => {
      if (cancelledRef.current) return
      const now = performance.now()
      // Drift = real elapsed - requested delay. Kept raw (no clamping) so a
      // systematically early/late clock is visible instead of hidden.
      drifts.push(now - expected)
      if (drifts.length % 10 === 0) setDone(drifts.length)
      if (drifts.length >= SAMPLES) {
        setStats({
          mean: mean(drifts),
          p95: percentile(drifts, 95),
          max: Math.max(...drifts),
          samples: drifts.length
        })
        setDone(SAMPLES)
        setRunning(false)
        return
      }
      expected = performance.now() + DELAY_MS
      timeoutRef.current = window.setTimeout(step, DELAY_MS)
    }
    timeoutRef.current = window.setTimeout(step, DELAY_MS)
  }

  return (
    <section className="card space-y-3">
      <header>
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-fluent-text">
          <Timer size={14} className="text-fluent-textMuted" />
          Deriva del planificador (setTimeout)
        </h2>
        <p className="mt-0.5 text-xs text-fluent-textMuted">
          200 temporizadores encadenados de 10 ms (~2 s de medición).
        </p>
      </header>

      <MeasureNote
        measures="cuánto se retrasa cada setTimeout de 10 ms respecto al tiempo pedido (deriva = tiempo real − tiempo pedido). Refleja la resolución del temporizador de Windows, la carga del sistema y las políticas de ahorro de energía del renderer."
        notMeasures="latencia de entrada, de pantalla ni de juegos. La deriva depende del sistema: con la resolución por defecto de Windows (~15,6 ms) un setTimeout de 10 ms puede dispararse tarde de forma sistemática; no hay un valor «correcto» universal."
      />

      <div className="flex items-center gap-3">
        <Button variant="primary" size="sm" onClick={start} disabled={running}>
          {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
          {running ? 'Midiendo…' : 'Medir deriva'}
        </Button>
        {running && (
          <span className="text-xs tabular-nums text-fluent-textMuted">
            {done}/{SAMPLES} muestras
          </span>
        )}
      </div>

      {stats && (
        <div className="grid grid-cols-3 gap-2">
          <StatTile label="Deriva media" value={formatPreciseMs(stats.mean)} />
          <StatTile label="Deriva p95" value={formatPreciseMs(stats.p95)} />
          <StatTile
            label="Deriva máxima"
            value={formatPreciseMs(stats.max)}
            hint={`${stats.samples} muestras × ${DELAY_MS} ms`}
          />
        </div>
      )}
    </section>
  )
}