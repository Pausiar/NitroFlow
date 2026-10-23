import { useState, useEffect } from 'react'
import { useAppStore } from '../../store/app.store'
import { Zap, Gamepad2, Scale, CheckCircle2, Loader2, Play, Timer } from 'lucide-react'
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
  accent: string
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
    accent: 'border-blue-500/40 hover:border-blue-500/70',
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
    accent: 'border-yellow-500/40 hover:border-yellow-500/70',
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
    accent: 'border-green-500/40 hover:border-green-500/70',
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-fluent-text">Optimizador de rendimiento</h1>
        <p className="text-fluent-textMuted text-sm mt-1">
          Selecciona el modo que mejor se adapte a lo que estás haciendo. Los cambios son reversibles.
        </p>
      </div>

      {/* Mode cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {MODES.map((mode) => {
          const Icon = mode.icon
          const isActive = optimizerMode === mode.id
          const isApplying = applying === mode.id

          return (
            <div
              key={mode.id}
              className={`card border-2 transition-all duration-200 flex flex-col gap-4 ${
                isActive
                  ? mode.accent.replace('hover:', '') + ' bg-fluent-card'
                  : `border-fluent-border ${mode.accent}`
              }`}
            >
              {/* Header */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2 rounded-fluent ${
                      isActive ? 'bg-fluent-accent/20' : 'bg-fluent-surface'
                    }`}
                  >
                    <Icon size={20} className={isActive ? 'text-fluent-accent' : 'text-fluent-textMuted'} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-fluent-text">{mode.label}</h3>
                    {isActive && (
                      <span className="text-xs text-fluent-accent font-medium flex items-center gap-1">
                        <CheckCircle2 size={11} />
                        Activo
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Description */}
              <p className="text-xs text-fluent-textMuted leading-relaxed">{mode.description}</p>

              {/* Feature list */}
              <ul className="space-y-1.5 flex-1">
                {mode.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs text-fluent-text">
                    <span className="mt-0.5 text-fluent-accent shrink-0">✓</span>
                    {f}
                  </li>
                ))}
              </ul>

              {/* Action button */}
              <button
                onClick={() => handleApply(mode.id)}
                disabled={isActive || isLoading}
                className={`w-full py-2 rounded-fluent text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                  isActive
                    ? 'bg-fluent-accent/20 text-fluent-accent cursor-default'
                    : 'btn-primary'
                }`}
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
              </button>
            </div>
          )
        })}
      </div>

      {/* Automatic optimization */}
      <div className="card space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold text-fluent-text flex items-center gap-2">
              <Timer size={16} className="text-fluent-accent" />
              Optimización automática
            </h2>
            <p className="text-xs text-fluent-textMuted mt-1">
              Mantén el sistema limpio sin intervenir: NitroFlow revisa el estado del equipo
              mientras la app está abierta y avisa de cada acción en el historial.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoOptimizeEnabled}
            aria-label="Activar optimización automática"
            onClick={toggleAuto}
            className={`relative w-10 h-6 flex-shrink-0 rounded-full transition-colors duration-200 overflow-hidden ${
              settings.autoOptimizeEnabled ? 'bg-fluent-accent' : 'bg-fluent-border'
            }`}
          >
            <span
              className={`absolute top-1 left-0 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 ${
                settings.autoOptimizeEnabled ? 'translate-x-5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {settings.autoOptimizeEnabled ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {AUTO_TASKS.map((task) => (
                <label
                  key={task.id}
                  className={`flex items-start gap-3 rounded-fluent border p-3 cursor-pointer transition-colors ${
                    settings.autoOptimizeTasks[task.id]
                      ? 'border-fluent-accent/50 bg-fluent-accent/5'
                      : 'border-fluent-border'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={settings.autoOptimizeTasks[task.id]}
                    onChange={() => toggleTask(task.id)}
                    className="mt-0.5 accent-fluent-accent"
                  />
                  <span>
                    <span className="block text-sm text-fluent-text">{task.label}</span>
                    <span className="block text-xs text-fluent-textMuted mt-0.5">
                      {task.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm text-fluent-textMuted">Frecuencia</label>
                <select
                  value={settings.autoOptimizeIntervalHours}
                  onChange={(e) =>
                    void saveAutoSettings({ autoOptimizeIntervalHours: Number(e.target.value) })
                  }
                  className="w-full bg-fluent-surface border border-fluent-border rounded-fluent py-2 px-3 text-sm text-fluent-text focus:outline-none focus:border-fluent-accent"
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

              <div className="space-y-1">
                <label className="text-sm text-fluent-textMuted">
                  Aviso de disco lleno: {settings.autoOptimizeDiskThresholdPercent}% libre
                </label>
                <input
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
                  className="w-full accent-fluent-accent"
                />
                <p className="text-xs text-fluent-textMuted">
                  Si el disco baja de este porcentaje, se ejecuta una limpieza extra. 0 lo desactiva.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-fluent-border pt-3">
              <div className="text-xs text-fluent-textMuted">
                {autoStatus?.lastRun ? (
                  <>
                    Última ejecución:{' '}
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
                {autoStatus?.nextRunAt && (
                  <>
                    {' · Próxima: '}
                    {new Date(autoStatus.nextRunAt).toLocaleString('es-ES', {
                      dateStyle: 'short',
                      timeStyle: 'short'
                    })}
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={runAutoNow}
                disabled={runningAuto || autoStatus?.running}
                className="btn-secondary inline-flex items-center gap-2 disabled:opacity-60"
              >
                {runningAuto ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                Ejecutar ahora
              </button>
            </div>
          </>
        ) : (
          <p className="text-xs text-fluent-textMuted">
            Actívala para que NitroFlow limpie temporales, vacíe la caché DNS y libere memoria
            automáticamente. Todas las acciones quedan registradas y son seguras.
          </p>
        )}
      </div>

      {/* Info note */}
      <div className="card bg-fluent-accent/5 border border-fluent-accent/20 text-xs text-fluent-textMuted space-y-1">
        <p className="font-medium text-fluent-text">ℹ️ Información importante</p>
        <p>
          Los modos <strong>Rendimiento</strong> y <strong>Gaming</strong> modifican el registro de Windows y el plan
          de energía. Puedes volver al modo Equilibrado en cualquier momento para revertir los cambios.
        </p>
        <p>
          El modo <strong>Gaming</strong> desactiva el algoritmo de Nagle en las interfaces de red, lo que puede
          reducir el ping en juegos online. El efecto varía según tu hardware y proveedor de internet.
        </p>
      </div>
    </div>
  )
}
