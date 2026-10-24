import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import log from 'electron-log'
import type { UpdateStatus } from '../../shared/types'
import { SettingsService } from './settings'

const STARTUP_CHECK_DELAY_MS = 30_000
const PERIODIC_CHECK_MS = 6 * 60 * 60 * 1000
const PROGRESS_THROTTLE_MS = 500

const MAX_ERROR_LENGTH = 190

/**
 * electron-updater puts the whole HTTP response (headers, cookies, redirect
 * chain) into the error message. The UI only has room for one readable line,
 * so keep the first one, cap its length and translate the common cases.
 */
export const describeError = (err: unknown): string => {
  const raw = err instanceof Error ? err.message : String(err)
  const firstLine = (raw.split(/\r?\n/, 1)[0] ?? '').trim()
  const message =
    firstLine.length > MAX_ERROR_LENGTH
      ? `${firstLine.slice(0, MAX_ERROR_LENGTH).trimEnd()}…`
      : firstLine

  if (/\b404\b/.test(message)) {
    return 'No se encontró el canal de actualizaciones (404). El repositorio de releases tiene que ser público para que la app pueda descargar versiones nuevas.'
  }
  if (/\b40[13]\b/.test(message)) {
    return 'El servidor de actualizaciones rechazó la petición. El repositorio de releases tiene que ser público (o el feed de actualizaciones accesible sin iniciar sesión).'
  }
  if (/net::|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network/i.test(message)) {
    return 'No se pudo conectar con el servidor de actualizaciones'
  }
  if (/signature|publisher/i.test(message)) {
    return 'La actualización no tiene una firma válida'
  }
  return message || 'No se pudo comprobar si hay actualizaciones'
}

/**
 * In-app updates powered by electron-updater. Installed builds download only
 * the blocks that changed (NSIS differential updates) from the published
 * GitHub release and install them without downloading the whole app again.
 */
export class UpdateService {
  private status: UpdateStatus
  private initialized = false
  private lastProgressAt = 0
  private startupTimer: NodeJS.Timeout | null = null
  private periodicTimer: NodeJS.Timeout | null = null

  constructor(private readonly onStatus: (status: UpdateStatus) => void) {
    this.status = {
      state: 'idle',
      currentVersion: app.getVersion()
    }
  }

  init(): void {
    if (this.initialized) return
    this.initialized = true

    autoUpdater.logger = log
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.allowPrerelease = false

    autoUpdater.on('checking-for-update', () => {
      this.setStatus({ state: 'checking', error: undefined, message: 'Buscando actualizaciones…' })
    })

    autoUpdater.on('update-available', (info) => {
      this.setStatus({
        state: 'available',
        availableVersion: info.version,
        message: `Nueva versión ${info.version} disponible. Descargando…`
      })
    })

    autoUpdater.on('update-not-available', () => {
      this.setStatus({
        state: 'not-available',
        availableVersion: undefined,
        message: 'Ya tienes la última versión'
      })
    })

    autoUpdater.on('download-progress', (progress) => {
      const now = Date.now()
      if (now - this.lastProgressAt < PROGRESS_THROTTLE_MS) return
      this.lastProgressAt = now
      this.setStatus({
        state: 'downloading',
        progress: Math.min(100, Math.max(0, Math.round(progress.percent))),
        bytesPerSecond: progress.bytesPerSecond,
        message: 'Descargando actualización…'
      })
    })

    autoUpdater.on('update-downloaded', (info) => {
      this.setStatus({
        state: 'downloaded',
        availableVersion: info.version,
        progress: 100,
        message: 'Actualización lista. Reinicia para instalarla.'
      })
    })

    autoUpdater.on('error', (err) => {
      log.error('UpdateService error:', err)
      this.setStatus({ state: 'error', error: describeError(err), message: undefined })
    })

    this.startupTimer = setTimeout(() => {
      if (SettingsService.getInstance().get().autoCheckUpdates) void this.check()
    }, STARTUP_CHECK_DELAY_MS)
    this.startupTimer.unref?.()

    this.periodicTimer = setInterval(() => {
      if (SettingsService.getInstance().get().autoCheckUpdates) void this.check()
    }, PERIODIC_CHECK_MS)
    this.periodicTimer.unref?.()
  }

  getStatus(): UpdateStatus {
    return { ...this.status }
  }

  /** Checks the configured release feed and downloads an update if there is one. */
  async check(): Promise<UpdateStatus> {
    if (!app.isPackaged) {
      this.setStatus({
        state: 'disabled',
        message: 'Las actualizaciones solo están disponibles en la versión instalada'
      })
      return this.getStatus()
    }
    if (this.status.state === 'downloading' || this.status.state === 'downloaded') {
      return this.getStatus()
    }

    try {
      await autoUpdater.checkForUpdates()
    } catch (err) {
      log.error('UpdateService.check error:', err)
      this.setStatus({
        state: 'error',
        error: describeError(err),
        message: undefined
      })
    }
    return this.getStatus()
  }

  /** Installs the downloaded update and restarts the app. */
  quitAndInstall(): { success: boolean; error?: string } {
    if (this.status.state !== 'downloaded') {
      return { success: false, error: 'Todavía no hay ninguna actualización descargada' }
    }
    try {
      // isSilent=false so the user sees the installer, isForceRunAfter=true so
      // NitroFlow reopens after the update.
      autoUpdater.quitAndInstall(false, true)
      return { success: true }
    } catch (err) {
      log.error('UpdateService.quitAndInstall error:', err)
      return { success: false, error: describeError(err) }
    }
  }

  dispose(): void {
    if (this.startupTimer) clearTimeout(this.startupTimer)
    if (this.periodicTimer) clearInterval(this.periodicTimer)
    this.startupTimer = null
    this.periodicTimer = null
  }

  private setStatus(patch: Partial<UpdateStatus>): void {
    this.status = {
      ...this.status,
      ...patch,
      currentVersion: app.getVersion()
    }
    this.onStatus(this.getStatus())
  }
}
