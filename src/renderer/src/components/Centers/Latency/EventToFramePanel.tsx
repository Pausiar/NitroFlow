import { useEffect, useRef, useState } from 'react'
import { MousePointerClick, RotateCcw, Square } from 'lucide-react'
import { useAppStore } from '../../../store/app.store'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { MeasureNote } from './MeasureNote'
import { StatTile } from './StatTile'
import { formatPreciseMs, mean, percentile } from './stats'

const MAX_SAMPLES = 50
/** Deltas above this are stale frames (e.g. the window was hidden), not input latency. */
const MAX_DELTA_MS = 1000

export function EventToFramePanel() {
  const addNotification = useAppStore((s) => s.addNotification)
  const [armed, setArmed] = useState(false)
  const [samples, setSamples] = useState<number[]>([])

  const armedRef = useRef(false)
  const samplesRef = useRef<number[]>([])
  const cancelledRef = useRef(false)

  useEffect(
    () => () => {
      cancelledRef.current = true
      armedRef.current = false
    },
    []
  )

  const disarm = () => {
    armedRef.current = false
    setArmed(false)
  }

  const arm = () => {
    samplesRef.current = []
    setSamples([])
    armedRef.current = true
    setArmed(true)
  }

  const reset = () => {
    samplesRef.current = []
    setSamples([])
  }

  const capture = (eventTimeStamp: number) => {
    if (!armedRef.current || cancelledRef.current) return
    requestAnimationFrame((frameTimeStamp) => {
      if (!armedRef.current || cancelledRef.current) return
      const delta = frameTimeStamp - eventTimeStamp
      // A negative delta means the event was dispatched after this frame's
      // start timestamp: it is not a valid event→next-frame measurement.
      if (delta < 0 || delta > MAX_DELTA_MS) return
      const next = [...samplesRef.current, delta]
      samplesRef.current = next
      setSamples(next)
      if (next.length >= MAX_SAMPLES) {
        disarm()
        addNotification({
          type: 'info',
          message: `Captura evento→frame completada: ${MAX_SAMPLES} muestras.`
        })
      }
    })
  }

  const last = samples.length > 0 ? samples[samples.length - 1] : null

  return (
    <section className="card space-y-3">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-fluent-text">
            <MousePointerClick size={14} className="text-fluent-textMuted" />
            Latencia evento → frame
          </h2>
          <p className="mt-0.5 text-xs text-fluent-textMuted">
            Timestamp del evento de entrada frente al siguiente frame del renderer.
          </p>
        </div>
        {armed && <Badge tone="accent">Capturando</Badge>}
      </header>

      <MeasureNote
        measures="el tiempo entre el timestamp de un evento (clic o tecla, en el momento en que el sistema lo generó) y el timestamp del siguiente frame vía requestAnimationFrame. Incluye la cola de entrada y el paso por el bucle de frames del renderer."
        notMeasures="el pintado real en el panel ni el retardo del monitor: no es latencia mouse-to-photon. Se descartan deltas negativos o mayores de 1 s (frames obsoletos)."
      />

      <div className="flex flex-wrap items-center gap-2">
        {armed ? (
          <Button variant="secondary" size="sm" onClick={disarm}>
            <Square size={13} />
            Detener captura
          </Button>
        ) : (
          <Button variant="primary" size="sm" onClick={arm}>
            <MousePointerClick size={13} />
            Capturar eventos
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={reset}
          disabled={samples.length === 0}
        >
          <RotateCcw size={13} />
          Reiniciar muestras
        </Button>
        <span className="text-xs tabular-nums text-fluent-textMuted">
          {samples.length}/{MAX_SAMPLES} muestras
        </span>
      </div>

      <div
        tabIndex={0}
        aria-label="Zona de prueba: haz clic o pulsa una tecla para medir la latencia evento a frame"
        onPointerDown={(e) => capture(e.timeStamp)}
        onKeyDown={(e) => {
          // Let Tab move focus normally instead of consuming it as a sample.
          if (e.key === 'Tab') return
          capture(e.timeStamp)
        }}
        className={`flex h-20 cursor-pointer select-none items-center justify-center rounded-fluent border px-3 text-center text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 ${
          armed
            ? 'border-fluent-accent bg-fluent-accent/5 text-fluent-text'
            : 'border-fluent-border bg-fluent-card text-fluent-textMuted'
        }`}
      >
        {armed
          ? 'Haz clic aquí, o enfoca esta zona y pulsa una tecla…'
          : 'Pulsa «Capturar eventos» y después haz clic o pulsa una tecla en esta zona.'}
      </div>

      {samples.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatTile label="Media" value={formatPreciseMs(mean(samples))} />
          <StatTile label="p95" value={formatPreciseMs(percentile(samples, 95))} />
          <StatTile label="Máxima" value={formatPreciseMs(Math.max(...samples))} />
          <StatTile
            label="Última muestra"
            value={formatPreciseMs(last)}
            hint={`${samples.length} muestras válidas`}
          />
        </div>
      )}
    </section>
  )
}