import { useState, useEffect } from 'react'
import { useAppStore } from '../../store/app.store'
import { Zap, Gamepad2, Scale, CheckCircle2, Loader2, Play, Timer, Check, Info } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { PageHeader } from '../ui/PageHeader'
import { Switch } from '../ui/Switch'
import type {
  AutoOptimizeStatus,
  AutoOptimizeTasks,
  PerformanceMode
} from '../../../../shared/types'

interface ModeConfig {
  id: PerformanceMode
  label: string
  description: string
  features: string[]
  icon: React.ElementType
  tone: 'accent' | 'warning' | 'success'
}

const MODE_TONE: Record<ModeConfig['tone'], string> = {
  accent: 'bg-fluent-accent/10 text-fluent-accent',
  warning: 'bg-fluent-warning/10 text-fluent-warning',
  success: 'bg-fluent-success/10 text-fluent-success'
}

const MODES: ModeConfig[] = [
  {
    id: 'balanced',
    label: 'Equilibrado',
    description: 'Configuración predeterminada de Windows. Equilibrio entre rendimiento y consumo energético.',
    features: [
      'Plan de energía equilibrado',
      'Efectos visuales normales',
      'Latencia de red estándar',
      'Aceleración de red activa',
    ],
    icon: Scale,
    tone: 'accent',
  },
  {
    id: 'performance',
    label: 'Rendimiento',
    description: 'Maximiza el uso de la CPU y elimina limitaciones de consumo para extraer el 100% del hardware.',
    features: [
      'Plan de energía de alto rendimiento',
      'CPU al 100% mínimo (sin throttling)',
      'Efectos visuales mínimos',
      'Prioridad del sistema optimizada',
    ],
    icon: Zap,
    tone: 'warning',
  },
  {
    id: 'gaming',
    label: 'Gaming',
    description: 'Todo lo anterior más optimizaciones de red para reducir el ping y la latencia en partidas online.',
    features: [
      'Algoritmo Nagle desactivado (menor ping)',
      'Aceleración de red deshabilitada',
      'Prioridad de scheduling alta para juegos',
      'Xbox Game DVR desactivado',
      'Windows Game Mode activado',
    ],
    icon: Gamepad2,
    tone: 'success',
  },
]

const AUTO_INTERVALS = [
  { value: 6, label: 'Cada 6 horas' },
  { value: 12, label: 'Cada 12 horas' },
  { value: 24, label: 'Cada 24 horas' },
  { value: 48, label: 'Cada 2 días' },
  { value: 72, label: 'Cada 3 días' },
  { value: 168, label: 'Cada semana' }
]

const AUTO_TASKS: { id: keyof AutoOptimizeTasks; label: string; description: string }[] = [
  {
    id: 'tempFiles',
    label: 'Limpiar archivos temporales',
    description: 'Temporales de Windows y del usuario, y caché de miniaturas'
  },
  {
    id: 'dnsCache',
    label: 'Vaciar caché DNS',
    description: 'Resuelve cambios de dominio y evita conexiones a IPs antiguas'
  },
  {
    id: 'memoryTrim',
    label: 'Liberar RAM bajo presión',
    description: 'Recorta la memoria de procesos de fondo solo si la RAM supera el 85%'
  }
]

const SELECT_CLASS =
  'h-8 w-full rounded-fluent border border-fluent-border bg-fluent-surface px-2.5 text-sm text-fluent-text transition-colors duration-150 focus:border-fluent-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50'

export function Optimizer() {
  const {
    optimizerMode,
    setOptimizerMode,
    addNotification,
    setLoading,
    loading,
    settings,
    setSettings
  } = useAppStore()
  const [applying, setApplying] = useState<PerformanceMode | null>(null)
  const [autoStatus, setAutoStatus] = useState<AutoOptimizeStatus | null>(null)
  const [runningAuto, setRunningAuto] = useState(false)

  const isLoading = loading['optimizer']

  useEffect(() => {
    window.electronAPI?.getOptimizerStatus().then((status: unknown) => {
      const s = status as { currentMode: PerformanceMode } | null
      if (s?.currentMode) setOptimizerMode(s.currentMode)
    })
    window.electronAPI?.getAutoOptimizeStatus().then((status) => {
      if (status) setAutoStatus(status as AutoOptimizeStatus)
    })
    // Keep the "last/next run" line fresh while the page stays open.
    const refresh = setInterval(() => {
      window.electronAPI?.getAutoOptimizeStatus().then((status) => {
        if (status) setAutoStatus(status as AutoOptimizeStatus)
      })
    }, 60_000)
    return () => clearInterval(refresh)
  }, [])

  const saveAutoSettings = async (patch: Record<string, unknown>) => {
    // Read the latest settings from the store: the render closure can be stale
    // when two toggles happen quickly.
    const current = useAppStore.getState().settings
    setSettings({ ...current, ...patch } as typeof current)
    await window.electronAPI?.saveSettings(patch)
  }

  const toggleAuto = () => {
    const current = useAppStore.getState().settings
    void saveAutoSettings({ autoOptimizeEnabled: !current.autoOptimizeEnabled })
  }

  const toggleTask = (id: keyof AutoOptimizeTasks) => {
    const current = useAppStore.getState().settings
    void saveAutoSettings({
      autoOptimizeTasks: { ...current.autoOptimizeTasks, [id]: !current.autoOptimizeTasks[id] }
    })
  }

  const runAutoNow = async () => {
    setRunningAuto(true)
    try {
      const result = (await window.electronAPI?.runAutoOptimize()) as
        | {
            success: boolean
            error?: string
            result?: { freedMB: number; memoryFreedMB: number } | null
            status?: AutoOptimizeStatus
          }
        | undefined
      if (result?.status) setAutoStatus(result.status)
      if (!result?.success) {
        addNotification({ type: 'error', message: result?.error ?? 'No se pudo ejecutar la optimización' })
      }
    } finally {
      setRunningAuto(false)
    }
  }

  const handleApply = async (mode: PerformanceMode) => {
    if (mode === optimizerMode) return
    setApplying(mode)
    setLoading('optimizer', true)
    try {
      const result = await window.electronAPI?.setOptimizerMode(mode) as { success: boolean; error?: string }
      if (result?.success) {
        setOptimizerMode(mode)
        addNotification({ type: 'success', message: `Modo "${mode}" activado` })
      } else {
        addNotification({ type: 'error', message: result?.error ?? 'Error al aplicar modo' })
      }
    } finally {
      setApplying(null)
      setLoading('optimizer', false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Optimizador de rendimiento"
        description="Selecciona el modo que mejor se adapte a lo que estás haciendo. Los cambios son reversibles."
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {MODES.map((mode) => {
          const Icon = mode.icon
          const isActive = optimizerMode === mode.id
          const isApplying = applying === mode.id

          return (
            <div
              key={mode.id}
              className={`flex flex-col rounded-fluent border p-4 transition-colors duration-150 ${
                isActive
                  ? 'border-fluent-accent bg-fluent-surface'
                  : 'border-fluent-border bg-fluent-surface hover:border-fluent-accent/40'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent ${MODE_TONE[mode.tone]}`}
                >
                  <Icon size={15} />
                </span>
                <h3 className="text-sm font-semibold tracking-tight text-fluent-text">{mode.label}</h3>
                {isActive && (
                  <Badge tone="accent" className="ml-auto">
                    <CheckCircle2 size={11} />
                    Activo
                  </Badge>
                )}
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-fluent-textMuted">{mode.description}</p>

              <ul className="mt-3 flex-1 space-y-1.5 border-t border-fluent-border pt-3">
                {mode.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs text-fluent-text">
                    <Check size={12} className="mt-0.5 shrink-0 text-fluent-textMuted" />
                    {f}
                  </li>
                ))}
              </ul>

              <Button
                variant={isActive ? 'secondary' : 'primary'}
                onClick={() => handleApply(mode.id)}
                disabled={isActive || isLoading}
                className="mt-4 w-full"
              >
                {isApplying ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Aplicando…
                  </>
                ) : isActive ? (
                  <>
                    <CheckCircle2 size={14} />
                    Modo actual
                  </>
                ) : (
                  'Activar'
                )}
              </Button>
            </div>
          )
        })}
      </div>

      <div className="card space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-fluent bg-fluent-accent/10 text-fluent-accent">
              <Timer size={15} />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold tracking-tight text-fluent-text">
                Optimización automática
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-fluent-textMuted">
                Mantén el sistema limpio sin intervenir: NitroFlow revisa el estado del equipo
                mientras la app está abierta y avisa de cada acción en el historial.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-xs text-fluent-textMuted">
              {settings.autoOptimizeEnabled ? 'Activa' : 'Desactivada'}
            </span>
            <Switch
              checked={settings.autoOptimizeEnabled}
              onChange={toggleAuto}
              label="Activar optimización automática"
            />
          </div>
        </div>

        {settings.autoOptimizeEnabled ? (
          <>
            <div className="divide-y divide-fluent-border rounded-fluent border border-fluent-border">
              {AUTO_TASKS.map((task) => (
                <div key={task.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm text-fluent-text">{task.label}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-fluent-textMuted">
                      {task.description}
                    </p>
                  </div>
                  <Switch
                    checked={settings.autoOptimizeTasks[task.id]}
                    onChange={() => toggleTask(task.id)}
                    label={task.label}
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="auto-optimize-interval"
                  className="block text-xs font-medium text-fluent-textMuted"
                >
                  Frecuencia
                </label>
                <select
                  id="auto-optimize-interval"
                  value={settings.autoOptimizeIntervalHours}
                  onChange={(e) =>
                    void saveAutoSettings({ autoOptimizeIntervalHours: Number(e.target.value) })
                  }
                  className={SELECT_CLASS}
                >
                  {!AUTO_INTERVALS.some((i) => i.value === settings.autoOptimizeIntervalHours) && (
                    <option value={settings.autoOptimizeIntervalHours}>
                      Cada {settings.autoOptimizeIntervalHours} horas
                    </option>
                  )}
                  {AUTO_INTERVALS.map((interval) => (
                    <option key={interval.value} value={interval.value}>
                      {interval.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="auto-optimize-disk-threshold"
                    className="text-xs font-medium text-fluent-textMuted"
                  >
                    Aviso de disco lleno
                  </label>
                  <span className="text-xs tabular-nums text-fluent-text">
                    {settings.autoOptimizeDiskThresholdPercent}% libre
                  </span>
                </div>
                <input
                  id="auto-optimize-disk-threshold"
                  type="range"
                  min={0}
                  max={30}
                  step={1}
                  value={settings.autoOptimizeDiskThresholdPercent}
                  onChange={(e) =>
                    void saveAutoSettings({
                      autoOptimizeDiskThresholdPercent: Number(e.target.value)
                    })
                  }
                  className="w-full rounded-fluent accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
                />
                <p className="text-xs leading-relaxed text-fluent-textMuted">
                  Si el disco baja de este porcentaje, se ejecuta una limpieza extra. 0 lo desactiva.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3 border-t border-fluent-border pt-3">
              <dl className="space-y-0.5 text-xs">
                <div className="flex flex-wrap items-baseline gap-x-1.5">
                  <dt className="text-fluent-textMuted">Última ejecución:</dt>
                  <dd className="text-fluent-text">
                    {autoStatus?.lastRun ? (
                      <>
                        {new Date(autoStatus.lastRun.timestamp).toLocaleString('es-ES', {
                          dateStyle: 'short',
                          timeStyle: 'short'
                        })}
                        {' · '}
                        {autoStatus.lastRun.freedMB.toFixed(1)} MB de disco,{' '}
                        {autoStatus.lastRun.memoryFreedMB.toFixed(1)} MB de RAM
                      </>
                    ) : (
                      'Todavía no se ha ejecutado ninguna optimización automática'
                    )}
                  </dd>
                </div>
                {autoStatus?.nextRunAt && (
                  <div className="flex flex-wrap items-baseline gap-x-1.5">
                    <dt className="text-fluent-textMuted">Próxima:</dt>
                    <dd className="text-fluent-text">
                      {new Date(autoStatus.nextRunAt).toLocaleString('es-ES', {
                        dateStyle: 'short',
                        timeStyle: 'short'
                      })}
                    </dd>
                  </div>
                )}
              </dl>
              <Button
                variant="secondary"
                size="sm"
                onClick={runAutoNow}
                disabled={runningAuto || autoStatus?.running}
              >
                {runningAuto ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                Ejecutar ahora
              </Button>
            </div>
          </>
        ) : (
          <p className="text-xs leading-relaxed text-fluent-textMuted">
            Actívala para que NitroFlow limpie temporales, vacíe la caché DNS y libere memoria
            automáticamente. Todas las acciones quedan registradas y son seguras.
          </p>
        )}
      </div>

      <div className="rounded-fluent border border-fluent-border bg-fluent-surface p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-fluent-text">
          <Info size={13} className="shrink-0 text-fluent-accent" />
          Información importante
        </p>
        <div className="mt-1.5 space-y-1 text-xs leading-relaxed text-fluent-textMuted">
          <p>
            Los modos <strong className="font-medium text-fluent-text">Rendimiento</strong> y{' '}
            <strong className="font-medium text-fluent-text">Gaming</strong> modifican el registro de Windows y el plan
            de energía. Puedes volver al modo Equilibrado en cualquier momento para revertir los cambios.
          </p>
          <p>
            El modo <strong className="font-medium text-fluent-text">Gaming</strong> desactiva el algoritmo de Nagle en las
            interfaces de red, lo que puede reducir el ping en juegos online. El efecto varía según tu hardware y
            proveedor de internet.
          </p>
        </div>
      </div>
    </div>
  )
}
