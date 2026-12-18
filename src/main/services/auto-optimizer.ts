import log from 'electron-log'
import { runPowerShell, runPowerShellResult } from '../utils/powershell'
import { PROTECTED_PROCESSES } from '../utils/security'
import { CleanupService } from './cleanup'
import { SettingsService } from './settings'
import type {
  AppSettings,
  AutoOptimizeResult,
  AutoOptimizeStatus,
  AutoOptimizeTrigger
} from '../../shared/types'

const TICK_MS = 60_000
const LOW_DISK_CHECK_MS = 30 * 60_000
const LOW_DISK_COOLDOWN_MS = 6 * 60 * 60_000
const STARTUP_CHECK_DELAY_MS = 15_000
const RAM_PRESSURE_PERCENT = 85

type Notify = (type: 'success' | 'error' | 'warning' | 'info', message: string) => void
type RecordAction = (opts: {
  type: 'cleanup'
  description: string
  details: string
  reversible: boolean
}) => void

/** Injected in tests; production uses the real services. */
export interface AutoOptimizerDependencies {
  cleanup?: Pick<CleanupService, 'clean'>
  runPowerShell?: typeof runPowerShell
  runPowerShellResult?: typeof runPowerShellResult
  now?: () => number
  isWindows?: () => boolean
  notify?: Notify
  recordAction?: RecordAction
  getDiskFreePercent?: () => Promise<number | null>
  getSettings?: () => AppSettings
  saveSettings?: (updates: Partial<AppSettings>) => void
}

/**
 * Builds the PowerShell that trims the working set of heavy background
 * processes, but only while RAM usage is actually high. Critical Windows
 * processes are excluded by name, matching the app-wide protection list.
 */
function buildMemoryTrimScript(): string {
  const protectedNames = Array.from(PROTECTED_PROCESSES)
    .map((name) => name.replace(/\.exe$/i, '').toLowerCase())
    .concat('idle')
  const json = JSON.stringify(Array.from(new Set(protectedNames)))
  return `
    $protected = ConvertFrom-Json '${json}'
    $os = Get-CimInstance Win32_OperatingSystem
    $ram = 0
    if ($os -and $os.TotalVisibleMemorySize -gt 0) {
      $ram = [math]::Round((($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / $os.TotalVisibleMemorySize) * 100)
    }
    $trimmed = 0
    $freed = 0
    if ($ram -ge ${RAM_PRESSURE_PERCENT}) {
      Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class NitroFlowMemory { [DllImport("psapi.dll")] public static extern bool EmptyWorkingSet(IntPtr hProcess); }'
      Get-Process -ErrorAction SilentlyContinue |
        Where-Object { $_.WorkingSet64 -gt 314572800 -and $protected -notcontains $_.ProcessName.ToLower() -and $_.Id -ne $PID } |
        Select-Object -First 25 |
        ForEach-Object {
          $before = $_.WorkingSet64
          if ([NitroFlowMemory]::EmptyWorkingSet($_.Handle)) {
            $_.Refresh()
            $freed += ($before - $_.WorkingSet64)
            $trimmed++
          }
        }
    }
    [PSCustomObject]@{ RamPercent = $ram; Trimmed = $trimmed; FreedMB = [math]::Round($freed / 1MB, 1) } | ConvertTo-Json -Compress
  `
}

function parseJson<T>(raw: string): T | null {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return null
  try {
    return JSON.parse(trimmed) as T
  } catch {
    return null
  }
}

/**
 * Runs safe optimizations on a schedule while NitroFlow is open:
 *  - temp/thumbnail cleanup (never personal folders)
 *  - DNS resolver cache flush
 *  - working-set trim only when RAM pressure is high (opt-in)
 *  - an extra cleanup when the system drive is almost full
 *
 * Nothing destructive happens silently: every run is recorded in the history
 * and announced with a notification.
 */
export class AutoOptimizerService {
  private timer: NodeJS.Timeout | null = null
  private running = false
  private lastRun: AutoOptimizeResult | null = null
  private nextRunAt: number | null = null
  private lastLowDiskRunAt: number | null = null
  private lastLowDiskCheckAt = 0
  private lastDiskFreePercent: number | null = null
  private stopped = false

  private readonly cleanup: Pick<CleanupService, 'clean'>
  private readonly runPowerShell: typeof runPowerShell
  private readonly runPowerShellResult: typeof runPowerShellResult
  private readonly now: () => number
  private readonly isWindows: () => boolean
  private readonly notify: Notify
  private readonly recordAction: RecordAction
  private readonly getDiskFreePercent?: () => Promise<number | null>
  private readonly getSettings: () => AppSettings
  private readonly saveSettings: (updates: Partial<AppSettings>) => void

  constructor(deps: AutoOptimizerDependencies = {}) {
    this.cleanup = deps.cleanup ?? new CleanupService()
    this.runPowerShell = deps.runPowerShell ?? runPowerShell
    this.runPowerShellResult = deps.runPowerShellResult ?? runPowerShellResult
    this.now = deps.now ?? (() => Date.now())
    this.isWindows = deps.isWindows ?? (() => process.platform === 'win32')
    this.notify = deps.notify ?? (() => undefined)
    this.recordAction = deps.recordAction ?? (() => undefined)
    this.getDiskFreePercent = deps.getDiskFreePercent
    this.getSettings =
      deps.getSettings ?? (() => SettingsService.getInstance().get())
    this.saveSettings =
      deps.saveSettings ?? ((updates) => SettingsService.getInstance().save(updates))
  }

  /** Starts the scheduler. Safe to call more than once. */
  start(): void {
    if (this.timer) return
    this.stopped = false
    this.nextRunAt = this.computeNextRunAt()
    this.timer = setInterval(() => {
      void this.tick()
    }, TICK_MS)
    this.timer.unref?.()

    // Check the disk shortly after launch instead of waiting a full interval,
    // so a nearly full drive does not stay full until tomorrow.
    const startupTimer = setTimeout(() => {
      void this.tick(true)
    }, STARTUP_CHECK_DELAY_MS)
    startupTimer.unref?.()
  }

  stop(): void {
    this.stopped = true
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    this.nextRunAt = null
  }

  getStatus(): AutoOptimizeStatus {
    const settings = this.getSettings()
    return {
      enabled: settings.autoOptimizeEnabled,
      running: this.running,
      lastRun: this.lastRun,
      nextRunAt: settings.autoOptimizeEnabled ? this.nextRunAt : null,
      lastLowDiskRunAt: this.lastLowDiskRunAt
    }
  }

  /** Manual run from the UI. Works even if the schedule is disabled. */
  async runNow(): Promise<AutoOptimizeResult | null> {
    return this.run('manual')
  }

  /** One scheduler tick; exposed for tests. */
  async tick(forceCheck = false): Promise<void> {
    if (this.running || this.stopped) return
    const settings = this.getSettings()
    if (!settings.autoOptimizeEnabled) {
      this.nextRunAt = null
      return
    }
    if (this.nextRunAt === null) this.nextRunAt = this.computeNextRunAt()
    const now = this.now()

    if (now >= this.nextRunAt) {
      await this.run('schedule')
      return
    }

    if (
      settings.autoOptimizeTasks.tempFiles &&
      settings.autoOptimizeDiskThresholdPercent > 0 &&
      (forceCheck || now - this.lastLowDiskCheckAt >= LOW_DISK_CHECK_MS)
    ) {
      this.lastLowDiskCheckAt = now
      const freePercent = await this.probeDiskFreePercent()
      this.lastDiskFreePercent = freePercent
      if (
        freePercent !== null &&
        freePercent <= settings.autoOptimizeDiskThresholdPercent &&
        (this.lastLowDiskRunAt === null || now - this.lastLowDiskRunAt >= LOW_DISK_COOLDOWN_MS)
      ) {
        await this.run('low-disk')
      }
    }
  }

  /** Last measured free space on the system drive, for diagnostics/UI. */
  getLastDiskFreePercent(): number | null {
    return this.lastDiskFreePercent
  }

  private computeNextRunAt(): number {
    const settings = this.getSettings()
    const now = this.now()
    const interval = Math.max(1, settings.autoOptimizeIntervalHours) * 60 * 60 * 1000
    const last = this.lastRun?.timestamp ?? settings.lastAutoOptimizeAt ?? 0
    return (last > 0 && last <= now ? last : now) + interval
  }

  private async run(trigger: AutoOptimizeTrigger): Promise<AutoOptimizeResult | null> {
    if (this.running) return null
    const settings = this.getSettings()
    if (trigger !== 'manual' && !settings.autoOptimizeEnabled) return null

    if (!this.isWindows()) {
      if (trigger === 'manual') {
        this.notify('warning', 'La optimización automática solo está disponible en Windows')
      }
      return null
    }

    this.running = true
    const tasks = settings.autoOptimizeTasks
    const executed: string[] = []
    const errors: string[] = []
    let freedMB = 0
    let deletedFiles = 0
    let memoryFreedMB = 0

    try {
      if (tasks.tempFiles) {
        try {
          const results = await this.cleanup.clean(['temp_user', 'temp_windows', 'thumbnail_cache'])
          for (const result of results) {
            freedMB += Math.max(0, result.freedMB)
            deletedFiles += Math.max(0, result.deletedFiles)
            for (const error of result.errors) errors.push(error)
          }
          executed.push('Archivos temporales')
        } catch (err) {
          log.error('AutoOptimizer: temp cleanup failed:', err)
          errors.push('No se pudieron limpiar los archivos temporales')
        }
      }

      if (tasks.dnsCache) {
        try {
          const { ok, stderr } = await this.runPowerShellResult(
            'Clear-DnsClientCache -ErrorAction Stop',
            10000
          )
          if (!ok) {
            errors.push('No se pudo vaciar la caché DNS')
          } else {
            executed.push('Caché DNS')
          }
        } catch (err) {
          log.error('AutoOptimizer: DNS flush failed:', err)
          errors.push('No se pudo vaciar la caché DNS')
        }
      }

      if (tasks.memoryTrim) {
        try {
          const raw = await this.runPowerShell(buildMemoryTrimScript(), 45000)
          const data = parseJson<{ RamPercent?: number; Trimmed?: number; FreedMB?: number }>(raw)
          const trimmed = Number(data?.Trimmed ?? 0)
          memoryFreedMB = Math.max(0, Number(data?.FreedMB ?? 0))
          if (trimmed > 0) executed.push(`Memoria RAM (${trimmed} procesos)`)
        } catch (err) {
          log.error('AutoOptimizer: memory trim failed:', err)
          errors.push('No se pudo liberar memoria RAM')
        }
      }

      freedMB = Math.round(freedMB * 10) / 10
      memoryFreedMB = Math.round(memoryFreedMB * 10) / 10
      const result: AutoOptimizeResult = {
        timestamp: this.now(),
        trigger,
        freedMB,
        deletedFiles,
        tasks: executed,
        errors,
        memoryFreedMB
      }
      this.lastRun = result

      if (trigger === 'low-disk') {
        this.lastLowDiskRunAt = result.timestamp
      }
      this.saveSettings({ lastAutoOptimizeAt: result.timestamp })
      this.nextRunAt = this.computeNextRunAt()

      if (executed.length > 0 && (freedMB > 0 || memoryFreedMB > 0 || trigger === 'manual')) {
        const parts: string[] = []
        if (freedMB > 0) parts.push(`${freedMB.toFixed(1)} MB de disco`)
        if (memoryFreedMB > 0) parts.push(`${memoryFreedMB.toFixed(1)} MB de RAM`)
        this.recordAction({
          type: 'cleanup',
          description: `Optimización automática: ${parts.join(' y ') || 'sin cambios'}`,
          details: `Disparador: ${trigger}. Tareas: ${executed.join(', ') || 'ninguna'}.`,
          reversible: false
        })
      }

      if (settings.notifications) {
        if (executed.length === 0 && errors.length > 0) {
          this.notify('warning', `Optimización automática: ${errors[0]}`)
        } else if (freedMB > 0 || memoryFreedMB > 0) {
          const details: string[] = []
          if (freedMB > 0) details.push(`${freedMB.toFixed(1)} MB liberados`)
          if (memoryFreedMB > 0) details.push(`${memoryFreedMB.toFixed(1)} MB de RAM liberados`)
          this.notify('success', `Optimización automática: ${details.join(' · ')}`)
        } else if (trigger === 'manual') {
          this.notify('info', 'Optimización completada: no había nada que limpiar')
        }
      }

      log.info(
        `AutoOptimizer: ${trigger} run completed (${freedMB} MB disk, ${memoryFreedMB} MB RAM, ${deletedFiles} files)`
      )
      return result
    } catch (err) {
      log.error('AutoOptimizer: run failed:', err)
      if (settings.notifications) this.notify('error', 'La optimización automática falló')
      return null
    } finally {
      this.running = false
    }
  }

  private async probeDiskFreePercent(): Promise<number | null> {
    if (this.getDiskFreePercent) {
      try {
        return await this.getDiskFreePercent()
      } catch (err) {
        log.warn('AutoOptimizer: disk probe failed:', err)
        return null
      }
    }
    try {
      const systemDrive = process.env.SystemDrive ?? 'C:'
      const script = `
        $d = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='${systemDrive.replace(/'/g, "''")}'"
        if ($d -and $d.Size -gt 0) {
          [PSCustomObject]@{ FreePercent = [math]::Round(($d.FreeSpace / $d.Size) * 100) } | ConvertTo-Json -Compress
        }
      `
      const raw = await this.runPowerShell(script, 10000)
      const data = parseJson<{ FreePercent?: number }>(raw)
      const value = Number(data?.FreePercent)
      return Number.isFinite(value) ? value : null
    } catch (err) {
      log.warn('AutoOptimizer: disk probe failed:', err)
      return null
    }
  }
}
