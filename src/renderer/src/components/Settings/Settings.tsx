import { useState, useEffect } from 'react'
import type { ReactNode } from 'react'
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
  AlertCircle,
  Moon,
  Sun,
  Palette,
  Activity,
  Bell,
  Zap,
  Sparkles,
  KeyRound,
  Check,
  Search,
  SlidersHorizontal,
  Gauge
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AppSettings, UpdateStatus } from '../../../../shared/types'
import { Badge } from '../ui/Badge'
import { Button, IconButton } from '../ui/Button'
import { PageHeader } from '../ui/PageHeader'
import { Switch } from '../ui/Switch'
import { TextField } from '../ui/TextField'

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

const SECTIONS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'appearance', label: 'Apariencia', icon: Palette },
  { id: 'monitoring', label: 'Monitorización', icon: Activity },
  { id: 'notifications', label: 'Notificaciones', icon: Bell },
  { id: 'optimization', label: 'Optimización', icon: Zap },
  { id: 'ai', label: 'Asistente IA', icon: Sparkles },
  { id: 'updates', label: 'Actualizaciones', icon: ArrowUpCircle },
  { id: 'about', label: 'Acerca de', icon: Info }
]

const PROFILES = [
  { id: 'quick', label: 'Rápido', description: 'Limpieza básica y rápida', icon: Zap },
  { id: 'deep', label: 'Profundo', description: 'Análisis y limpieza exhaustiva', icon: Search },
  {
    id: 'custom',
    label: 'Personalizado',
    description: 'Configura cada opción',
    icon: SlidersHorizontal
  }
] as const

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
  const [activeSection, setActiveSection] = useState(SECTIONS[0].id)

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

  // Every section stays mounted, so the rail only mirrors the scroll position.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActiveSection(visible[0].target.id.replace('settings-', ''))
      },
      { rootMargin: '-8% 0px -65% 0px' }
    )
    SECTIONS.forEach((section) => {
      const el = document.getElementById(`settings-${section.id}`)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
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
      const result = (await window.electronAPI?.saveSettings(local)) as
        | { success?: boolean; error?: string }
        | undefined
      if (result?.success === false) {
        addNotification({
          type: 'error',
          message: result.error ?? 'Error al guardar configuración'
        })
        return
      }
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

  // The theme is saved on its own so toggling it never commits other unsaved edits.
  const handleDarkMode = async (value: boolean) => {
    setLocal((prev) => ({ ...prev, darkMode: value }))
    setSettings({ ...settings, darkMode: value })
    try {
      const result = (await window.electronAPI?.saveSettings({ darkMode: value })) as
        | { success?: boolean }
        | undefined
      if (result && !result.success) {
        addNotification({ type: 'error', message: 'No se pudo guardar el tema' })
      }
    } catch {
      addNotification({ type: 'error', message: 'No se pudo guardar el tema' })
    }
  }

  const goToSection = (id: string) => {
    setActiveSection(id)
    document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const dirty = JSON.stringify(local) !== JSON.stringify(settings)

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title="Configuración"
        description="Personaliza el comportamiento de NitroFlow"
        actions={
          <>
            {dirty && <Badge tone="warning">Cambios sin guardar</Badge>}
            <Button variant="primary" onClick={handleSave} disabled={isSaving}>
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {isSaving ? 'Guardando…' : 'Guardar configuración'}
            </Button>
          </>
        }
      />

      <div className="flex gap-6">
        <nav aria-label="Secciones de configuración" className="hidden w-44 flex-shrink-0 lg:block">
          <div className="sticky top-0 space-y-0.5">
            {SECTIONS.map((section) => {
              const active = activeSection === section.id
              return (
                <button
                  key={section.id}
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => goToSection(section.id)}
                  className={`flex h-8 w-full items-center gap-2 rounded-fluent px-2.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 ${
                    active
                      ? 'bg-fluent-card font-medium text-fluent-text'
                      : 'text-fluent-textMuted hover:bg-fluent-card/60 hover:text-fluent-text'
                  }`}
                >
                  <section.icon size={14} className={active ? 'text-fluent-accent' : undefined} />
                  {section.label}
                </button>
              )
            })}
          </div>
        </nav>

        <div className="min-w-0 flex-1 space-y-4">
          <Section
            id="appearance"
            icon={Palette}
            title="Apariencia"
            description="Cómo se ve NitroFlow en toda la aplicación"
          >
            <Row
              icon={
                local.darkMode ? (
                  <Moon size={16} className="mt-0.5 shrink-0 text-fluent-accent" />
                ) : (
                  <Sun size={16} className="mt-0.5 shrink-0 text-fluent-warning" />
                )
              }
              label="Tema oscuro"
              hint="Se aplica al instante y se guarda solo"
              control={
                <Switch checked={local.darkMode} onChange={handleDarkMode} label="Tema oscuro" />
              }
            />
          </Section>

          <Section
            id="monitoring"
            icon={Activity}
            title="Monitorización"
            description="Lectura de CPU, RAM, disco y red en segundo plano"
          >
            <Row
              label="Monitorización automática"
              hint="Actualiza métricas en segundo plano"
              control={
                <Switch
                  checked={local.autoMonitor}
                  onChange={(v) => update('autoMonitor', v)}
                  label="Monitorización automática"
                />
              }
            />

            {local.autoMonitor && (
              <div className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="monitor-interval" className="text-sm text-fluent-text">
                    Intervalo de actualización
                  </label>
                  <Badge tone="accent">{local.monitorIntervalSeconds}s</Badge>
                </div>
                <input
                  id="monitor-interval"
                  type="range"
                  min={1}
                  max={30}
                  value={local.monitorIntervalSeconds}
                  onChange={(e) => update('monitorIntervalSeconds', Number(e.target.value))}
                  className="mt-2 w-full rounded-fluent accent-fluent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
                />
                <div className="mt-1 flex justify-between text-xs text-fluent-textMuted">
                  <span>1 s · más detalle</span>
                  <span>30 s · menos consumo</span>
                </div>
              </div>
            )}
          </Section>

          <Section
            id="notifications"
            icon={Bell}
            title="Notificaciones"
            description="Avisos del sistema y de las tareas de NitroFlow"
          >
            <Row
              label="Notificaciones"
              hint="Muestra alertas sobre el estado del sistema"
              control={
                <Switch
                  checked={local.notifications}
                  onChange={(v) => update('notifications', v)}
                  label="Notificaciones"
                />
              }
            />
            <p className="px-4 py-3 text-xs text-fluent-textMuted">
              Las alertas aparecen en la esquina inferior derecha y se cierran solas a los 5 segundos.
            </p>
          </Section>

          <Section
            id="optimization"
            icon={Zap}
            title="Comportamiento de optimización"
            description="Nivel de detalle con el que NitroFlow prepara la optimización"
          >
            <div className="px-4 py-3">
              <div
                role="group"
                aria-label="Perfil de optimización"
                className="grid grid-cols-1 gap-2 sm:grid-cols-3"
              >
                {PROFILES.map((profile) => {
                  const selected = local.optimizationProfile === profile.id
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => update('optimizationProfile', profile.id)}
                      className={`rounded-fluent border p-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 ${
                        selected
                          ? 'border-fluent-accent bg-fluent-accent/10'
                          : 'border-fluent-border hover:bg-fluent-card'
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-sm font-medium text-fluent-text">
                          <profile.icon
                            size={14}
                            className={selected ? 'text-fluent-accent' : 'text-fluent-textMuted'}
                          />
                          {profile.label}
                        </span>
                        {selected && <Check size={14} className="text-fluent-accent" />}
                      </span>
                      <span className="mt-1 block text-xs text-fluent-textMuted">
                        {profile.description}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </Section>

          <Section
            id="ai"
            icon={Sparkles}
            title="Asistente IA · NVIDIA NIM"
            description="Credencial y modelo usados por el chat y el análisis del sistema"
            badge={
              local.nvidiaApiKey ? (
                <Badge tone="success">Clave configurada</Badge>
              ) : (
                <Badge tone="warning">Modo offline</Badge>
              )
            }
          >
            <div className="px-4 py-3">
              <label htmlFor="nvidia-api-key" className="text-sm text-fluent-text">
                API Key de NVIDIA NIM
              </label>
              <div className="relative mt-1.5">
                <TextField
                  id="nvidia-api-key"
                  icon={KeyRound}
                  type={showKey ? 'text' : 'password'}
                  value={local.nvidiaApiKey}
                  onChange={(e) => update('nvidiaApiKey', e.target.value)}
                  placeholder="nvapi-…"
                  autoComplete="off"
                  spellCheck={false}
                  className="pr-9"
                />
                <IconButton
                  label={showKey ? 'Ocultar clave' : 'Mostrar clave'}
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-1 top-1/2 -translate-y-1/2"
                >
                  {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </IconButton>
              </div>
              <p className="mt-1.5 flex items-center gap-1 text-xs text-fluent-textMuted">
                <Info size={11} />
                Obtén tu clave gratuita en{' '}
                <a
                  href="https://build.nvidia.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded text-fluent-accent underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
                >
                  build.nvidia.com
                </a>
              </p>
            </div>

            <div className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="ai-model" className="text-sm text-fluent-text">
                  Modelo de IA
                </label>
                <Button size="sm" variant="ghost" onClick={refreshModels} disabled={loadingModels}>
                  {loadingModels ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <RefreshCw size={12} />
                  )}
                  Actualizar lista
                </Button>
              </div>
              <select
                id="ai-model"
                value={local.aiModel}
                onChange={(e) => update('aiModel', e.target.value)}
                className="mt-1.5 h-8 w-full rounded-fluent border border-fluent-border bg-fluent-surface px-3 text-sm text-fluent-text transition-colors duration-150 focus:border-fluent-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
              >
                {!models.some((m) => m.value === local.aiModel) && (
                  <option value={local.aiModel}>Personalizado: {local.aiModel}</option>
                )}
                {models.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
              {modelsNote && <p className="mt-1.5 text-xs text-fluent-textMuted">{modelsNote}</p>}
              <p className="mt-1 text-xs text-fluent-textMuted">
                NVIDIA retira modelos antiguos con frecuencia. Si el asistente deja de responder,
                pulsa «Actualizar lista» y elige otro modelo.
              </p>
            </div>
          </Section>

          <Section
            id="updates"
            icon={ArrowUpCircle}
            title="Actualizaciones"
            description="Los cambios se descargan en segundo plano y se instalan al reiniciar"
          >
            <div className="space-y-3 px-4 py-3">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm text-fluent-text">Versión instalada</p>
                  <p className="mt-0.5 text-xs text-fluent-textMuted">
                    {updateStatus?.currentVersion ?? '—'}
                    {updateStatus?.availableVersion &&
                      updateStatus.state !== 'not-available' &&
                      ` · nueva: ${updateStatus.availableVersion}`}
                  </p>
                </div>
                {updateStatus?.state === 'downloaded' ? (
                  <Badge tone="success">
                    <CheckCircle2 size={12} /> Lista para instalar
                  </Badge>
                ) : updateStatus?.state === 'downloading' ? (
                  <Badge tone="accent">
                    <Loader2 size={12} className="animate-spin" /> {updateStatus.progress ?? 0}%
                  </Badge>
                ) : updateStatus?.error ? (
                  <Badge tone="error">
                    <AlertCircle size={12} /> Error
                  </Badge>
                ) : null}
              </div>

              {updateStatus?.state === 'downloading' && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-fluent-card">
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
            </div>

            <Row
              label="Buscar actualizaciones automáticamente"
              hint="Se descargan solo los cambios y se instalan al reiniciar"
              control={
                <Switch
                  checked={local.autoCheckUpdates}
                  onChange={(v) => update('autoCheckUpdates', v)}
                  label="Buscar actualizaciones automáticamente"
                />
              }
            />

            <div className="flex flex-wrap gap-2 px-4 py-3">
              <Button
                onClick={handleCheckUpdates}
                disabled={
                  checkingUpdates ||
                  updateStatus?.state === 'checking' ||
                  updateStatus?.state === 'downloading'
                }
              >
                {checkingUpdates || updateStatus?.state === 'checking' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <RefreshCw size={14} />
                )}
                Buscar actualizaciones
              </Button>
              {updateStatus?.state === 'downloaded' && (
                <Button variant="primary" onClick={handleInstallUpdate}>
                  <ArrowUpCircle size={14} />
                  Reiniciar e instalar
                </Button>
              )}
            </div>
          </Section>

          <Section
            id="about"
            icon={Info}
            title="Acerca de NitroFlow"
            description="Optimización, limpieza y diagnóstico para Windows"
            badge={<Badge tone="success">Gratis</Badge>}
          >
            <Row
              icon={<Gauge size={16} className="mt-0.5 shrink-0 text-fluent-accent" />}
              label="NitroFlow"
              hint={`Versión ${updateStatus?.currentVersion ?? '—'}`}
              control={<Badge tone="neutral">Sin licencia ni suscripción</Badge>}
            />
            <p className="px-4 py-3 text-xs text-fluent-textMuted">
              Todas las funciones están incluidas: monitorización, limpieza, optimización y
              asistente IA. No hay planes de pago ni activación.
            </p>
          </Section>
        </div>
      </div>
    </div>
  )
}

function Section({
  id,
  icon: Icon,
  title,
  description,
  badge,
  children
}: {
  id: string
  icon: LucideIcon
  title: string
  description?: string
  badge?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      id={`settings-${id}`}
      aria-labelledby={`settings-${id}-title`}
      className="scroll-mt-4 overflow-hidden rounded-fluentLg border border-fluent-border bg-fluent-surface shadow-fluent"
    >
      <div className="flex items-start gap-3 border-b border-fluent-border px-4 py-3">
        <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-fluent bg-fluent-accent/10 text-fluent-accent">
          <Icon size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`settings-${id}-title`} className="text-sm font-semibold text-fluent-text">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-xs text-fluent-textMuted">{description}</p>}
        </div>
        {badge && <div className="flex-shrink-0">{badge}</div>}
      </div>
      <div className="divide-y divide-fluent-border">{children}</div>
    </section>
  )
}

function Row({
  icon,
  label,
  hint,
  control
}: {
  icon?: ReactNode
  label: string
  hint?: string
  control: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="flex min-w-0 items-start gap-2">
        {icon}
        <div className="min-w-0">
          <p className="text-sm text-fluent-text">{label}</p>
          {hint && <p className="mt-0.5 text-xs text-fluent-textMuted">{hint}</p>}
        </div>
      </div>
      <div className="flex flex-shrink-0 items-center gap-2">{control}</div>
    </div>
  )
}
