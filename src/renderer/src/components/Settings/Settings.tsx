import { useState, useEffect } from 'react'
import { useAppStore } from '../../store/app.store'
import {
  Save,
  Eye,
  EyeOff,
  Info,
  RefreshCw,
  Loader2,
  ArrowUpCircle,
  CheckCircle2,
  AlertCircle
} from 'lucide-react'
import type { AppSettings, UpdateStatus } from '../../../../shared/types'

interface ModelOption {
  value: string
  label: string
}

// These IDs are served by https://integrate.api.nvidia.com/v1 today. The list
// can be refreshed from the API, so retired models never block the assistant.
const AI_MODELS: ModelOption[] = [
  {
    value: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    label: 'NVIDIA Nemotron 3.5 Lightning 30B · rápido (recomendado)'
  },
  { value: 'nvidia/nemotron-3-super-120b-a12b', label: 'NVIDIA Nemotron 3 Super 120B · razonamiento' },
  { value: 'nvidia/nemotron-nano-3-30b-a3b', label: 'NVIDIA Nemotron Nano 3 30B' },
  { value: 'openai/gpt-oss-20b', label: 'OpenAI GPT-OSS 20B' },
  { value: 'deepseek-ai/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash' },
  { value: 'z-ai/glm-5.3-flash', label: 'Z-AI GLM 5.3 Flash' },
  { value: 'mistralai/mistral-large-2-instruct', label: 'Mistral Large 2 Instruct' }
]

// Hide embeddings, rerankers, safety classifiers and code models: they cannot
// answer a support conversation.
const NON_CHAT_MODEL = /(embed|rerank|guard|safety|parse|reward|clip|vision|vila|neva|cosmos|detector|deplot|fuyu|kosmos|code)/i

export function Settings() {
  const { settings, setSettings, addNotification } = useAppStore()
  const [local, setLocal] = useState<AppSettings>(settings)
  const [showKey, setShowKey] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [models, setModels] = useState<ModelOption[]>(AI_MODELS)
  const [loadingModels, setLoadingModels] = useState(false)
  const [modelsNote, setModelsNote] = useState('')
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null)
  const [checkingUpdates, setCheckingUpdates] = useState(false)

  useEffect(() => {
    window.electronAPI?.getSettings().then((s) => {
      if (s) {
        const loaded = s as AppSettings
        setSettings(loaded)
        setLocal(loaded)
      }
    })
  }, [])

  useEffect(() => {
    let mounted = true
    window.electronAPI?.getUpdateStatus().then((status) => {
      if (mounted && status) setUpdateStatus(status as UpdateStatus)
    })
    const unsubscribe = window.electronAPI?.onUpdateStatus((status) => {
      if (mounted) setUpdateStatus(status as UpdateStatus)
    })
    return () => {
      mounted = false
      unsubscribe?.()
    }
  }, [])

  const refreshModels = async () => {
    setLoadingModels(true)
    try {
      const result = (await window.electronAPI?.listAIModels()) as
        | { models?: string[]; error?: string }
        | undefined
      const fetched = (result?.models ?? []).filter((id) => !NON_CHAT_MODEL.test(id))
      if (fetched.length > 0) {
        const known = new Set(AI_MODELS.map((m) => m.value))
        const extra = fetched
          .filter((id) => !known.has(id))
          .map((id) => ({ value: id, label: id }))
        setModels([...AI_MODELS, ...extra])
        setModelsNote(`${result?.models?.length ?? fetched.length} modelos disponibles en NVIDIA NIM`)
        addNotification({ type: 'success', message: 'Lista de modelos actualizada' })
      } else {
        addNotification({
          type: 'warning',
          message: result?.error ?? 'No se pudo obtener la lista de modelos'
        })
      }
    } finally {
      setLoadingModels(false)
    }
  }

  const handleCheckUpdates = async () => {
    setCheckingUpdates(true)
    try {
      const status = (await window.electronAPI?.checkForUpdates()) as UpdateStatus | undefined
      if (status) setUpdateStatus(status)
    } finally {
      setCheckingUpdates(false)
    }
  }

  const handleInstallUpdate = async () => {
    const result = (await window.electronAPI?.installUpdate()) as
      | { success: boolean; error?: string }
      | undefined
    if (result && !result.success) {
      addNotification({ type: 'error', message: result.error ?? 'No se pudo instalar la actualización' })
    }
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      await window.electronAPI?.saveSettings(local)
      setSettings(local)
      addNotification({ type: 'success', message: 'Configuración guardada correctamente' })
    } catch (err) {
      addNotification({ type: 'error', message: 'Error al guardar configuración' })
    } finally {
      setIsSaving(false)
    }
  }

  const update = (key: keyof AppSettings, value: unknown) => {
    setLocal((prev) => ({ ...prev, [key]: value }))
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-fluent-text">Configuración</h1>
        <p className="text-fluent-textMuted text-sm mt-1">Personaliza el comportamiento de NitroFlow</p>
      </div>

      {/* AI Settings */}
      <div className="card space-y-4">
        <h2 className="font-semibold text-fluent-text flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-fluent-accent" />
          Módulo de Inteligencia Artificial (NVIDIA NIM)
        </h2>

        <div className="space-y-1">
          <label className="text-sm text-fluent-textMuted">API Key de NVIDIA NIM</label>
          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              value={local.nvidiaApiKey}
              onChange={(e) => update('nvidiaApiKey', e.target.value)}
              placeholder="nvapi-…"
              className="w-full bg-fluent-surface border border-fluent-border rounded-fluent py-2 px-3 pr-10 text-sm text-fluent-text placeholder:text-fluent-textMuted focus:outline-none focus:border-fluent-accent"
            />
            <button
              onClick={() => setShowKey(!showKey)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-fluent-textMuted hover:text-fluent-text"
            >
              {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <p className="text-xs text-fluent-textMuted flex items-center gap-1">
            <Info size={11} />
            Obtén tu clave gratuita en{' '}
            <a
              href="https://build.nvidia.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-fluent-accent underline"
            >
              build.nvidia.com
            </a>
          </p>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-sm text-fluent-textMuted">Modelo de IA</label>
            <button
              type="button"
              onClick={refreshModels}
              disabled={loadingModels}
              className="inline-flex items-center gap-1 text-xs text-fluent-accent hover:underline disabled:opacity-60"
            >
              {loadingModels ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
              Actualizar lista
            </button>
          </div>
          <select
            value={local.aiModel}
            onChange={(e) => update('aiModel', e.target.value)}
            className="w-full bg-fluent-surface border border-fluent-border rounded-fluent py-2 px-3 text-sm text-fluent-text focus:outline-none focus:border-fluent-accent"
          >
            {!models.some((m) => m.value === local.aiModel) && (
              <option value={local.aiModel}>Personalizado: {local.aiModel}</option>
            )}
            {models.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
          {modelsNote && <p className="text-xs text-fluent-textMuted">{modelsNote}</p>}
          <p className="text-xs text-fluent-textMuted">
            NVIDIA retira modelos antiguos con frecuencia. Si el asistente deja de responder,
            pulsa «Actualizar lista» y elige otro modelo.
          </p>
        </div>
      </div>

      {/* Optimization Profile */}
      <div className="card space-y-4">
        <h2 className="font-semibold text-fluent-text flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-fluent-success" />
          Perfil de optimización
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {(['quick', 'deep', 'custom'] as const).map((profile) => {
            const labels = { quick: 'Rápido', deep: 'Profundo', custom: 'Personalizado' }
            const descs = {
              quick: 'Limpieza básica y rápida',
              deep: 'Análisis y limpieza exhaustiva',
              custom: 'Configura cada opción'
            }
            return (
              <button
                key={profile}
                onClick={() => update('optimizationProfile', profile)}
                className={`p-3 rounded-fluentLg border text-left transition-colors ${
                  local.optimizationProfile === profile
                    ? 'border-fluent-accent bg-fluent-accent/10'
                    : 'border-fluent-border hover:border-fluent-textMuted'
                }`}
              >
                <p className="text-sm font-medium text-fluent-text">{labels[profile]}</p>
                <p className="text-xs text-fluent-textMuted mt-0.5">{descs[profile]}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Monitoring */}
      <div className="card space-y-4">
        <h2 className="font-semibold text-fluent-text flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-fluent-info" />
          Monitorización
        </h2>

        <label className="flex items-center justify-between">
          <div>
            <p className="text-sm text-fluent-text">Monitorización automática</p>
            <p className="text-xs text-fluent-textMuted">Actualiza métricas en segundo plano</p>
          </div>
          <ToggleSwitch checked={local.autoMonitor} onChange={(v) => update('autoMonitor', v)} />
        </label>

        {local.autoMonitor && (
          <div className="space-y-1">
            <label className="text-sm text-fluent-textMuted">
              Intervalo de actualización: {local.monitorIntervalSeconds}s
            </label>
            <input
              type="range"
              min={1}
              max={30}
              value={local.monitorIntervalSeconds}
              onChange={(e) => update('monitorIntervalSeconds', Number(e.target.value))}
              className="w-full accent-fluent-accent"
            />
          </div>
        )}

        <label className="flex items-center justify-between">
          <div>
            <p className="text-sm text-fluent-text">Notificaciones</p>
            <p className="text-xs text-fluent-textMuted">Muestra alertas sobre el estado del sistema</p>
          </div>
          <ToggleSwitch checked={local.notifications} onChange={(v) => update('notifications', v)} />
        </label>
      </div>

      {/* Updates */}
      <div className="card space-y-4">
        <h2 className="font-semibold text-fluent-text flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-fluent-warning" />
          Actualizaciones
        </h2>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-fluent-text">Versión instalada</p>
            <p className="text-xs text-fluent-textMuted">
              {updateStatus?.currentVersion ?? '—'}
              {updateStatus?.availableVersion &&
                updateStatus.state !== 'not-available' &&
                ` · nueva: ${updateStatus.availableVersion}`}
            </p>
          </div>
          {updateStatus?.state === 'downloaded' ? (
            <span className="inline-flex items-center gap-1 text-xs text-fluent-success">
              <CheckCircle2 size={13} /> Lista para instalar
            </span>
          ) : updateStatus?.state === 'downloading' ? (
            <span className="inline-flex items-center gap-1 text-xs text-fluent-info">
              <Loader2 size={13} className="animate-spin" /> {updateStatus.progress ?? 0}%
            </span>
          ) : updateStatus?.error ? (
            <span className="inline-flex items-center gap-1 text-xs text-fluent-error">
              <AlertCircle size={13} /> Error
            </span>
          ) : null}
        </div>

        {updateStatus?.state === 'downloading' && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-fluent-surface">
            <div
              className="h-full rounded-full bg-fluent-accent transition-all"
              style={{ width: `${updateStatus.progress ?? 0}%` }}
            />
          </div>
        )}

        {updateStatus?.message && (
          <p className="text-xs text-fluent-textMuted">{updateStatus.message}</p>
        )}
        {updateStatus?.error && (
          <p className="text-xs text-fluent-error">{updateStatus.error}</p>
        )}
        {updateStatus?.state === 'not-available' && !updateStatus.error && (
          <p className="text-xs text-fluent-textMuted">
            NitroFlow se actualiza dentro de la app: no hace falta descargar el instalador de nuevo.
          </p>
        )}

        <label className="flex items-center justify-between">
          <div>
            <p className="text-sm text-fluent-text">Buscar actualizaciones automáticamente</p>
            <p className="text-xs text-fluent-textMuted">
              Se descargan solo los cambios y se instalan al reiniciar
            </p>
          </div>
          <ToggleSwitch
            checked={local.autoCheckUpdates}
            onChange={(v) => update('autoCheckUpdates', v)}
          />
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCheckUpdates}
            disabled={
              checkingUpdates ||
              updateStatus?.state === 'checking' ||
              updateStatus?.state === 'downloading'
            }
            className="btn-secondary inline-flex items-center gap-2 disabled:opacity-60"
          >
            {checkingUpdates || updateStatus?.state === 'checking' ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <RefreshCw size={14} />
            )}
            Buscar actualizaciones
          </button>
          {updateStatus?.state === 'downloaded' && (
            <button
              type="button"
              onClick={handleInstallUpdate}
              className="btn-primary inline-flex items-center gap-2"
            >
              <ArrowUpCircle size={14} />
              Reiniciar e instalar
            </button>
          )}
        </div>
      </div>

      {/* Save button */}
      <button onClick={handleSave} disabled={isSaving} className="btn-primary flex items-center gap-2">
        <Save size={15} />
        {isSaving ? 'Guardando…' : 'Guardar configuración'}
      </button>
    </div>
  )
}

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`relative w-10 h-6 rounded-full transition-colors duration-200 overflow-hidden ${
        checked ? 'bg-fluent-accent' : 'bg-fluent-border'
      }`}
    >
      <span
        className={`absolute top-1 left-0 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  )
}
