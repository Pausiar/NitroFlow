import { app, ipcMain, BrowserWindow } from 'electron'
import log from 'electron-log'
import { IPC_CHANNELS } from '../../shared/types'
import type { AppSettings, PerformanceMode, UndoPayload } from '../../shared/types'
import { sanitizeSettingsUpdate } from '../utils/settings-validation'
import { SystemMonitor } from '../services/system-monitor'
import { ProcessManager } from '../services/process-manager'
import { CleanupService } from '../services/cleanup'
import { RegistryService } from '../services/registry'
import { StartupManager } from '../services/startup-manager'
import { AIService } from '../services/ai-service'
import { HistoryService } from '../services/history'
import { SettingsService } from '../services/settings'
import { OptimizerService } from '../services/optimizer'
import { AuthService } from '../services/auth'
import { AutoOptimizerService } from '../services/auto-optimizer'
import { ProOptimizerService } from '../services/pro-optimizer'
import { UpdateService } from '../services/update-service'
import { rustCore } from '../services/rust-core'
import type { RustMethod } from '../services/rust-core'

export interface IpcDependencies {
  /** The single monitor instance owned by the main process (also pushes live metrics). */
  systemMonitor: SystemMonitor
  /** Called after settings were saved, so the main process can react (e.g. restart monitoring). */
  onSettingsSaved?: (settings: AppSettings) => void
}

export interface IpcServices {
  autoOptimizer: AutoOptimizerService
  updateService: UpdateService
}

const PERFORMANCE_MODES: readonly PerformanceMode[] = ['balanced', 'performance', 'gaming']
const SERVICE_ACTIONS = ['start', 'stop', 'disable'] as const
type ServiceAction = (typeof SERVICE_ACTIONS)[number]

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string')
/** network_probe payload: a non-empty list of {host, port} targets. */
const isHostList = (v: unknown): v is Array<{ host: string; port: number }> =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.every(
    (h) =>
      isRecord(h) &&
      typeof h.host === 'string' &&
      h.host.trim().length > 0 &&
      typeof h.port === 'number' &&
      Number.isInteger(h.port) &&
      h.port >= 1 &&
      h.port <= 65535
  )
/** Optional absolute/relative path argument (disk_benchmark, cleanup_scan). */
const isOptionalPath = (v: unknown): boolean =>
  v === undefined || (typeof v === 'string' && v.length > 0)

/** Sends an event to every open window, skipping ones that are already destroyed. */
function broadcast(channel: string, payload?: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed() && !w.webContents.isDestroyed()) {
      w.webContents.send(channel, payload)
    }
  }
}

const notify = (type: 'success' | 'error' | 'warning' | 'info', message: string): void => {
  // The "Notificaciones" setting controls system notifications from the app.
  if (!SettingsService.getInstance().get().notifications) return
  broadcast(IPC_CHANNELS.NOTIFICATION, { type, message })
}

export function setupIpcHandlers(deps: IpcDependencies): IpcServices {
  const { systemMonitor } = deps
  const processManager = new ProcessManager()
  const cleanupService = new CleanupService()
  const registryService = new RegistryService()
  const startupManager = new StartupManager()
  const aiService = new AIService()
  const historyService = HistoryService.getInstance()
  const settingsService = SettingsService.getInstance()
  const optimizerService = OptimizerService.getInstance()
  const authService = new AuthService()
  const proOptimizer = new ProOptimizerService()

  /** Records an action and tells the renderer to refresh its history list. */
  const recordAction = (opts: Parameters<HistoryService['record']>[0]): void => {
    historyService.record(opts)
    broadcast(IPC_CHANNELS.ACTION_COMPLETE, { type: opts.type })
  }

  const autoOptimizer = new AutoOptimizerService({ notify, recordAction })
  const updateService = new UpdateService((status) =>
    broadcast(IPC_CHANNELS.UPDATE_STATUS, status)
  )

  // Undo for actions that need other services (startup / service / optimizer).
  historyService.setUndoExecutor(async (payload: UndoPayload) => {
    switch (payload.kind) {
      case 'startup':
        return startupManager.toggleEntry(payload.id, payload.enabled)
      case 'service':
        return processManager.setServiceState(payload.name, payload.action)
      case 'optimizer':
        // Entries recorded before snapshots existed fall back to the old preset.
        return payload.snapshot
          ? optimizerService.restoreSnapshot(payload.snapshot)
          : optimizerService.applyMode(payload.mode)
      case 'proService':
      case 'proTweak':
        return proOptimizer.undo(payload)
    }
  })

  // ── App info ────────────────────────────────────
  ipcMain.handle(IPC_CHANNELS.GET_APP_VERSION, () => app.getVersion())

  // ── System Metrics ──────────────────────────────
  ipcMain.handle(IPC_CHANNELS.GET_METRICS, async () => {
    try {
      return await systemMonitor.getSnapshot()
    } catch (err) {
      log.error('GET_METRICS error:', err)
      return null
    }
  })

  // ── Processes ────────────────────────────────────
  ipcMain.handle(IPC_CHANNELS.GET_PROCESSES, async () => {
    try {
      return await processManager.listProcesses()
    } catch (err) {
      log.error('GET_PROCESSES error:', err)
      return []
    }
  })

  ipcMain.handle(IPC_CHANNELS.KILL_PROCESS, async (_event, pid: unknown) => {
    if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0) {
      return { success: false, error: 'PID inválido' }
    }
    try {
      const result = await processManager.killProcess(pid)
      if (result.success) {
        recordAction({
          type: 'process',
          description: `Terminado proceso PID ${pid}`,
          details: `Se terminó el proceso con PID ${pid}`,
          reversible: false
        })
      }
      return result
    } catch (err) {
      log.error('KILL_PROCESS error:', err)
      return { success: false, error: String(err) }
    }
  })

  // ── Services ─────────────────────────────────────
  ipcMain.handle(IPC_CHANNELS.GET_SERVICES, async () => {
    try {
      return await processManager.listServices()
    } catch (err) {
      log.error('GET_SERVICES error:', err)
      return []
    }
  })

  ipcMain.handle(IPC_CHANNELS.SET_SERVICE, async (_event, payload: unknown) => {
    if (
      !isRecord(payload) ||
      typeof payload.name !== 'string' ||
      !SERVICE_ACTIONS.includes(payload.action as ServiceAction)
    ) {
      return { success: false, error: 'Petición de servicio inválida' }
    }
    const name = payload.name
    const action = payload.action as ServiceAction
    try {
      // Snapshot before touching the service: undo must restore the previous
      // start type and running state, not guess them from the action.
      const previous = await processManager.getServiceState(name)
      const result = await processManager.setServiceState(name, action)
      if (result.success) {
        const undo: UndoPayload | undefined = previous
          ? { kind: 'proService', name, startMode: previous.startMode, running: previous.running }
          : action === 'disable'
            ? undefined
            : { kind: 'service', name, action: action === 'start' ? 'stop' : 'start' }
        recordAction({
          type: 'service',
          description: `Servicio "${name}": ${action}`,
          details: previous
            ? `Se ejecutó "${action}" en "${name}". Antes: inicio ${previous.startMode}, ${previous.running ? 'en ejecución' : 'detenido'}.`
            : `Se ejecutó la acción "${action}" en el servicio "${name}"`,
          reversible: Boolean(undo),
          undo
        })
      }
      return result
    } catch (err) {
      log.error('SET_SERVICE error:', err)
      return { success: false, error: String(err) }
    }
  })

  // ── Startup ──────────────────────────────────────
  ipcMain.handle(IPC_CHANNELS.GET_STARTUP, async () => {
    try {
      return await startupManager.listEntries()
    } catch (err) {
      log.error('GET_STARTUP error:', err)
      return []
    }
  })

  ipcMain.handle(IPC_CHANNELS.TOGGLE_STARTUP, async (_event, payload: unknown) => {
    if (!isRecord(payload) || typeof payload.id !== 'string' || typeof payload.enabled !== 'boolean') {
      return { success: false, error: 'Petición inválida' }
    }
    const { id, enabled } = payload as { id: string; enabled: boolean }
    try {
      const result = await startupManager.toggleEntry(id, enabled)
      if (result.success) {
        recordAction({
          type: 'startup',
          description: `Inicio automático ${enabled ? 'activado' : 'desactivado'}: ${id}`,
          details: `Entrada de inicio "${id}" ${enabled ? 'habilitada' : 'deshabilitada'}`,
          reversible: true,
          undo: { kind: 'startup', id, enabled: !enabled }
        })
      }
      return result
    } catch (err) {
      log.error('TOGGLE_STARTUP error:', err)
      return { success: false, error: String(err) }
    }
  })

  // ── Cleanup ──────────────────────────────────────
  ipcMain.handle(IPC_CHANNELS.SCAN_CLEANUP, async () => {
    try {
      return await cleanupService.scan()
    } catch (err) {
      log.error('SCAN_CLEANUP error:', err)
      return []
    }
  })

  ipcMain.handle(IPC_CHANNELS.RUN_CLEANUP, async (_event, categoryIds: unknown) => {
    if (!isStringArray(categoryIds)) return []
    try {
      const results = await cleanupService.clean(categoryIds)
      const totalFreed = results.reduce((sum, r) => sum + r.freedMB, 0)
      recordAction({
        type: 'cleanup',
        description: `Limpieza completada: ${totalFreed.toFixed(1)} MB liberados`,
        details: `Categorías limpiadas: ${categoryIds.join(', ')}`,
        reversible: false
      })
      notify('success', `Limpieza completada: ${totalFreed.toFixed(1)} MB liberados`)
      return results
    } catch (err) {
      log.error('RUN_CLEANUP error:', err)
      return []
    }
  })

  // ── Registry ─────────────────────────────────────
  ipcMain.handle(IPC_CHANNELS.SCAN_REGISTRY, async () => {
    try {
      return await registryService.scan()
    } catch (err) {
      log.error('SCAN_REGISTRY error:', err)
      return []
    }
  })

  ipcMain.handle(IPC_CHANNELS.CLEAN_REGISTRY, async (_event, entryIds: unknown) => {
    if (!isStringArray(entryIds)) {
      return { fixed: 0, backed_up: false, errors: ['Petición inválida'] }
    }
    try {
      const result = await registryService.clean(entryIds)
      // Nothing changed -> nothing to record (or to "undo").
      if (result.fixed > 0) {
        recordAction({
          type: 'registry',
          description: `Registro: ${result.fixed} entradas limpiadas`,
          details: `Entradas limpiadas: ${entryIds.join(', ')}`,
          reversible: result.backed_up,
          backupPath: result.backupPath
        })
      }
      return result
    } catch (err) {
      log.error('CLEAN_REGISTRY error:', err)
      return { fixed: 0, backed_up: false, errors: [String(err)] }
    }
  })

  // ── AI ───────────────────────────────────────────
  ipcMain.handle(IPC_CHANNELS.AI_CHAT, async (_event, payload: unknown) => {
    try {
      if (!isRecord(payload) || !Array.isArray(payload.messages) || !isRecord(payload.systemContext)) {
        return { error: 'Petición de IA inválida' }
      }
      const settings = settingsService.get()
      return await aiService.chat(
        payload.messages as Parameters<AIService['chat']>[0],
        payload.systemContext as unknown as Parameters<AIService['chat']>[1],
        settings.nvidiaApiKey,
        settings.aiModel
      )
    } catch (err) {
      log.error('AI_CHAT error:', err)
      return { error: String(err) }
    }
  })

  ipcMain.handle(IPC_CHANNELS.AI_ANALYZE, async (_event, systemContext: unknown) => {
    try {
      if (!isRecord(systemContext)) return { error: 'Petición de IA inválida' }
      const settings = settingsService.get()
      return await aiService.analyze(
        systemContext as unknown as Parameters<AIService['analyze']>[0],
        settings.nvidiaApiKey,
        settings.aiModel
      )
    } catch (err) {
      log.error('AI_ANALYZE error:', err)
      return { error: String(err) }
    }
  })

  ipcMain.handle(IPC_CHANNELS.ANALYZE_PROCESSES, async (_event, processes: unknown) => {
    try {
      if (!Array.isArray(processes)) return { verdicts: [], error: 'Petición de IA inválida' }
      const settings = settingsService.get()
      return await aiService.analyzeProcesses(
        processes as Parameters<AIService['analyzeProcesses']>[0],
        settings.nvidiaApiKey,
        settings.aiModel
      )
    } catch (err) {
      log.error('ANALYZE_PROCESSES error:', err)
      return { verdicts: [], error: String(err) }
    }
  })

  ipcMain.handle(IPC_CHANNELS.AI_LIST_MODELS, async () => {
    try {
      return await aiService.listModels(settingsService.get().nvidiaApiKey)
    } catch (err) {
      log.error('AI_LIST_MODELS error:', err)
      return { models: [], error: String(err) }
    }
  })

  // ── Optimizer ────────────────────────────────────
  ipcMain.handle(IPC_CHANNELS.OPTIMIZER_GET_STATUS, () => {
    return optimizerService.getStatus()
  })

  ipcMain.handle(IPC_CHANNELS.OPTIMIZER_SET_MODE, async (_event, mode: unknown) => {
    if (!PERFORMANCE_MODES.includes(mode as PerformanceMode)) {
      return { success: false, error: 'Modo de rendimiento inválido' }
    }
    const newMode = mode as PerformanceMode
    try {
      const previousMode = optimizerService.getStatus().currentMode
      const result = await optimizerService.applyMode(newMode)
      if (result.success) {
        recordAction({
          type: 'settings',
          description: `Modo de rendimiento: ${newMode}`,
          details: `Se activó el modo "${newMode}" en el optimizador de rendimiento`,
          reversible: previousMode !== newMode,
          undo:
            previousMode !== newMode
              ? { kind: 'optimizer', mode: previousMode, snapshot: result.snapshot }
              : undefined
        })
        notify('success', `Modo "${newMode}" activado correctamente`)
      }
      return result
    } catch (err) {
      log.error('OPTIMIZER_SET_MODE error:', err)
      return { success: false, error: String(err) }
    }
  })

  // ── Automatic optimization ───────────────────────
  ipcMain.handle(IPC_CHANNELS.AUTO_OPTIMIZE_GET_STATUS, () => autoOptimizer.getStatus())

  ipcMain.handle(IPC_CHANNELS.AUTO_OPTIMIZE_RUN_NOW, async () => {
    const before = autoOptimizer.getStatus()
    if (before.running) {
      return { success: false, error: 'Ya hay una optimización en curso', status: before }
    }
    const result = await autoOptimizer.runNow()
    return {
      success: Boolean(result),
      error: result ? undefined : 'No se pudo ejecutar la optimización automática',
      result,
      status: autoOptimizer.getStatus()
    }
  })

  // ── Professional optimization ────────────────────
  ipcMain.handle(IPC_CHANNELS.PRO_OPTIMIZE_SCAN, async () => {
    try {
      return await proOptimizer.scan()
    } catch (err) {
      log.error('PRO_OPTIMIZE_SCAN error:', err)
      return { items: [], processCount: null, supported: false }
    }
  })

  ipcMain.handle(IPC_CHANNELS.PRO_OPTIMIZE_APPLY, async (_event, ids: unknown) => {
    if (!isStringArray(ids)) {
      return { applied: [], errors: ['Petición inválida'], entries: [] }
    }
    try {
      const result = await proOptimizer.apply(ids)
      for (const entry of result.entries) {
        recordAction({
          type: entry.id.startsWith('svc-') ? 'service' : 'settings',
          description: `Optimización profesional: ${entry.description}`,
          details: 'Aplicado desde Optimización profesional. Se puede deshacer desde el historial.',
          reversible: true,
          undo: entry.undo
        })
      }
      if (result.applied.length > 0) {
        notify('success', `Optimización profesional: ${result.applied.length} cambios aplicados`)
      }
      return result
    } catch (err) {
      log.error('PRO_OPTIMIZE_APPLY error:', err)
      return { applied: [], errors: [String(err)], entries: [] }
    }
  })

  ipcMain.handle(IPC_CHANNELS.PRO_OPTIMIZE_REVERT, async (_event, ids: unknown) => {
    if (!isStringArray(ids)) {
      return { applied: [], errors: ['Petición inválida'], entries: [] }
    }
    try {
      const result = await proOptimizer.revert(ids)
      if (result.applied.length > 0) {
        notify('info', `Optimización profesional: ${result.applied.length} cambios revertidos`)
      }
      return result
    } catch (err) {
      log.error('PRO_OPTIMIZE_REVERT error:', err)
      return { applied: [], errors: [String(err)], entries: [] }
    }
  })

  // ── In-app updates ───────────────────────────────
  ipcMain.handle(IPC_CHANNELS.UPDATE_GET_STATUS, () => updateService.getStatus())
  ipcMain.handle(IPC_CHANNELS.UPDATE_CHECK, () => updateService.check())
  ipcMain.handle(IPC_CHANNELS.UPDATE_INSTALL, () => updateService.quitAndInstall())

  // ── History ──────────────────────────────────────
  ipcMain.handle(IPC_CHANNELS.GET_HISTORY, () => {
    return historyService.list()
  })

  ipcMain.handle(IPC_CHANNELS.UNDO_ACTION, async (_event, id: unknown) => {
    if (typeof id !== 'string') return { success: false, error: 'Identificador inválido' }
    try {
      const result = await historyService.undo(id)
      if (result.success) {
        broadcast(IPC_CHANNELS.ACTION_COMPLETE, { type: 'undo' })
        notify('success', 'Acción deshecha correctamente')
      }
      return result
    } catch (err) {
      log.error('UNDO_ACTION error:', err)
      return { success: false, error: String(err) }
    }
  })

  // ── Settings ─────────────────────────────────────
  ipcMain.handle(IPC_CHANNELS.GET_SETTINGS, () => {
    return settingsService.get()
  })

  ipcMain.handle(IPC_CHANNELS.SAVE_SETTINGS, (_event, settings: unknown) => {
    try {
      const updates = sanitizeSettingsUpdate(settings)
      settingsService.save(updates)

      // "Iniciar con Windows" used to be saved but never applied.
      if (typeof updates.startWithWindows === 'boolean' && app.isPackaged) {
        app.setLoginItemSettings({ openAtLogin: updates.startWithWindows })
      }
      deps.onSettingsSaved?.(settingsService.get())
      return { success: true }
    } catch (err) {
      log.error('SAVE_SETTINGS error:', err)
      return { success: false, error: String(err) }
    }
  })

  // ── Auth / licensing ──────────────────────────────
  ipcMain.handle(IPC_CHANNELS.VERIFY_LICENSE, async (_event, token: unknown) => {
    if (typeof token !== 'string') {
      return { success: false, licensed: false, plan: null, error: 'Token inválido' }
    }
    return authService.verifyLicense(token)
  })

  ipcMain.handle(IPC_CHANNELS.LOGOUT_LICENSE, () => {
    return authService.logout()
  })

  // ── Rust core sidecar ────────────────────────────
  // Progressive backend migration: these channels talk to nitroflow-core.
  // rustCore.request never throws for a missing binary (it resolves with
  // {available:false,error:"core_missing"}); any other failure is converted
  // into a safe envelope here so IPC never rejects.
  const rustCall = async (
    method: RustMethod,
    params: Record<string, unknown> = {}
  ): Promise<unknown> => {
    try {
      return await rustCore.request(method, params)
    } catch (err) {
      log.error(`RUST ${method} error:`, err)
      return { available: false, error: err instanceof Error ? err.message : String(err) }
    }
  }

  ipcMain.handle(IPC_CHANNELS.RUST_STATUS, () => rustCore.status())

  ipcMain.handle(IPC_CHANNELS.RUST_SYSTEM_INFO, () => rustCall('system_info'))

  ipcMain.handle(IPC_CHANNELS.RUST_MEMORY_INFO, () => rustCall('memory_info'))

  ipcMain.handle(IPC_CHANNELS.RUST_PURGE_STANDBY, (_event, payload: unknown) => {
    // No parameters: anything other than an absent/empty record is rejected.
    if (payload !== undefined && payload !== null && !isRecord(payload)) {
      return { success: false, error: 'Petición inválida' }
    }
    return rustCall('purge_standby')
  })

  ipcMain.handle(IPC_CHANNELS.RUST_NETWORK_PROBE, (_event, payload: unknown) => {
    if (!isRecord(payload) || !isHostList(payload.hosts)) {
      return { success: false, error: 'Petición inválida' }
    }
    return rustCall('network_probe', { hosts: payload.hosts })
  })

  ipcMain.handle(IPC_CHANNELS.RUST_DISK_BENCHMARK, (_event, payload: unknown) => {
    if (
      !isRecord(payload) ||
      typeof payload.sizeMb !== 'number' ||
      !Number.isInteger(payload.sizeMb) ||
      payload.sizeMb < 1 ||
      payload.sizeMb > 512 ||
      !isOptionalPath(payload.path)
    ) {
      return { success: false, error: 'Petición inválida' }
    }
    const params: Record<string, unknown> = { sizeMb: payload.sizeMb }
    if (typeof payload.path === 'string') params.path = payload.path
    return rustCall('disk_benchmark', params)
  })

  ipcMain.handle(IPC_CHANNELS.RUST_STARTUP_LIST, () => rustCall('startup_list'))

  ipcMain.handle(IPC_CHANNELS.RUST_CLEANUP_SCAN, (_event, payload: unknown) => {
    if (payload !== undefined && payload !== null && !isRecord(payload)) {
      return { success: false, error: 'Petición inválida' }
    }
    const target = isRecord(payload) ? payload.path : undefined
    if (!isOptionalPath(target)) {
      return { success: false, error: 'Petición inválida' }
    }
    return rustCall('cleanup_scan', typeof target === 'string' ? { path: target } : {})
  })

  return { autoOptimizer, updateService }
}
