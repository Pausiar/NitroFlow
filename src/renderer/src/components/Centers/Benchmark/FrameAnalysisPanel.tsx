import { useEffect, useRef, useState } from 'react'
import { Activity, AlertTriangle, Info, Loader2, Play } from 'lucide-react'
import { useAppStore } from '../../../store/app.store'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { formatPreciseMs, percentile } from './stats'
import { StatTile } from './StatTile'

const DURATION_MS = 5000
/** Below this many frames the sample is too small to trust (e.g. hidden window). */
const MIN_FRAMES = 30

interface FrameStats {
  frames: number
  meanFps: number
  p50: number
  p95: number
  p99: number
  worst: number
  /** Frames whose delta exceeds twice the median frame time. */
  irregular: number
  baseHz: number
  durationMs: number
  hiddenDuringRun: boolean
}

export function FrameAnalysisPanel() {
  const addNotification = useAppStore((s) => s.addNotification)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [stats, setStats] = useState<FrameStats | null>(null)

  const rafRef = useRef<number | null>(null)
  const cancelledRef = useRef(false)
  const visibilityListenerRef = useRef<(() => void) | null>(null)

  useEffect(
    () => () => {
      cancelledRef.current = true
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      if (visibilityListenerRef.current) {
        document.removeEventListener('visibilitychange', visibilityListenerRef.current)
      }
    },
    []
  )

  const start = () => {
    if (running) return
    cancelledRef.current = false
    setRunning(true)
    setProgress(0)
    setStats(null)

    const deltas: number[] = []
    let hiddenDuringRun = document.hidden
    const onVisibility = () => {
      if (document.hidden) hiddenDuringRun = true
    }
    visibilityListenerRef.current = onVisibility
    document.addEventListener('visibilitychange', onVisibility)

    const startedAt = performance.now()
    let last: number | null = null
    let lastProgressAt = 0

    const finish = (endedAt: number) => {
      document.removeEventListener('visibilitychange', onVisibility)
      visibilityListenerRef.current = null
      const p50 = percentile(deltas, 50)
      const total = deltas.reduce((sum, d) => sum + d, 0)
      const result: FrameStats = {
        frames: deltas.length,
        meanFps: total > 0 ? (deltas.length / total) * 1000 : NaN,
        p50,
        p95: percentile(deltas, 95),
        p99: percentile(deltas, 99),
        worst: deltas.length > 0 ? Math.max(...deltas) : NaN,
        irregular: deltas.filter((d) => d > 2 * p50).length,
        baseHz: p50 > 0 ? 1000 / p50 : NaN,
        durationMs: endedAt - startedAt,
        hiddenDuringRun
      }
      setStats(result)
      setRunning(false)
      setProgress(1)
      addNotification({
        type: 'info',
        message: `Análisis de frames completado: ${
          Number.isFinite(result.meanFps) ? result.meanFps.toFixed(1) : '—'
        } fps medios en la interfaz de NitroFlow.`
      })
    }

    const tick = (now: number) => {
      if (cancelledRef.current) return
      // The first callback only anchors the clock: its partial interval since
      // start() is not a full frame and would skew the sample.
      if (last !== null) deltas.push(now - last)
      last = now
      const elapsed = now - startedAt
      // Throttle progress re-renders to ~10/s so the measurement itself does
      // not add meaningful load to the renderer.
      if (elapsed - lastProgressAt >= 100) {
        lastProgressAt = elapsed
        setProgress(Math.min(1, elapsed / DURATION_MS))
      }
      if (elapsed >= DURATION_MS) {
        finish(now)
        return
      }
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  return (
    <section className="card space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-fluent-text">
            <Activity size={14} className="text-fluent-textMuted" />
            Fluidez de la interfaz de NitroFlow
          </h2>
          <p className="mt-0.5 text-xs text-fluent-textMuted">
            Cadencia de frames del renderer de esta aplicación durante ~5 segundos.
          </p>
        </div>
        <Badge tone="accent">Interfaz, no juegos</Badge>
      </header>

      <div className="space-y-1 rounded-fluent bg-fluent-card p-2.5 text-xs text-fluent-textMuted">
        <p>
          <span className="font-medium text-fluent-text">Mide:</span> la cadencia real de
          requestAnimationFrame del renderer de NitroFlow (fps medios y percentiles del tiempo
          entre frames), con la carga actual de la interfaz.
        </p>
        <p>
          <span className="font-medium text-fluent-text">No mide:</span> FPS de juegos ni de otras
          aplicaciones, ni latencia de entrada o de pantalla. Si cambias de pestaña dentro de
          NitroFlow la medición sigue: refleja el renderer completo, no solo este panel.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={start} disabled={running}>
          {running ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
          {running ? 'Midiendo…' : 'Analizar 5 segundos'}
        </Button>
        {running && (
          <div className="flex min-w-[200px] flex-1 items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fluent-card">
              <div
                className="h-full rounded-full bg-fluent-accent transition-[width] duration-100"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
            <span className="text-xs tabular-nums text-fluent-textMuted">
              {(progress * (DURATION_MS / 1000)).toFixed(1)} s / 5 s
            </span>
          </div>
        )}
      </div>

      <p className="flex items-start gap-1.5 text-xs text-fluent-textMuted">
        <Info size={12} className="mt-0.5 flex-shrink-0" />
        Mantén la ventana visible y en primer plano: en segundo plano o minimizada, Windows puede
        limitar la cadencia de frames y el resultado reflejaría esa limitación, no un problema de
        la interfaz.
      </p>

      {stats && (
        <div className="space-y-2">
          {stats.hiddenDuringRun && (
            <p className="flex items-start gap-1.5 rounded-fluent border border-fluent-warning/30 bg-fluent-warning/10 p-2.5 text-xs text-fluent-warning">
              <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" />
              La ventana estuvo en segundo plano durante parte de la medición: el sistema pudo
              limitar la cadencia. Repite el análisis con la ventana visible.
            </p>
          )}
          {stats.frames < MIN_FRAMES && (
            <p className="flex items-start gap-1.5 rounded-fluent border border-fluent-warning/30 bg-fluent-warning/10 p-2.5 text-xs text-fluent-warning">
              <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" />
              Muestra insuficiente ({stats.frames} frames): los percentiles no son representativos.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatTile
              label="FPS medios"
              value={Number.isFinite(stats.meanFps) ? stats.meanFps.toFixed(1) : '—'}
              unit="fps"
            />
            <StatTile label="Frame time p50" value={formatPreciseMs(stats.p50)} />
            <StatTile label="Frame time p95" value={formatPreciseMs(stats.p95)} />
            <StatTile label="Frame time p99" value={formatPreciseMs(stats.p99)} />
            <StatTile label="Peor frame" value={formatPreciseMs(stats.worst)} />
            <StatTile
              label="Frames irregulares"
              value={`${stats.irregular}`}
              hint={`de ${stats.frames} · más del doble de la mediana`}
            />
            <StatTile
              label="Cadencia base estimada"
              value={Number.isFinite(stats.baseHz) ? `~${Math.round(stats.baseHz)}` : '—'}
              unit="Hz"
              hint="1000 / p50; depende de tu monitor"
            />
            <StatTile
              label="Duración real"
              value={(stats.durationMs / 1000).toFixed(1)}
              unit="s"
              hint={`${stats.frames} frames contados`}
            />
          </div>
          <p className="text-xs text-fluent-textMuted">
            Percentiles por rango más cercano sobre los intervalos entre frames consecutivos. Un
            frame «irregular» supera el doble de la mediana (p50); no es un estándar de la
            industria, es una heurística de esta herramienta.
          </p>
        </div>
      )}
    </section>
  )
}