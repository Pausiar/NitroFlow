import { AutoOptimizerService } from '../src/main/services/auto-optimizer'
import type { AutoOptimizerDependencies } from '../src/main/services/auto-optimizer'
import { DEFAULT_SETTINGS } from '../src/main/services/settings'
import type { AppSettings } from '../src/shared/types'

const NOW = 1_700_000_000_000

function makeService(overrides: Partial<AutoOptimizerDependencies> = {}) {
  let settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    autoOptimizeTasks: { ...DEFAULT_SETTINGS.autoOptimizeTasks }
  }
  const clean = jest.fn().mockResolvedValue([
    { categoryId: 'temp_user', freedMB: 100.4, deletedFiles: 20, errors: [], success: true },
    { categoryId: 'temp_windows', freedMB: 20.6, deletedFiles: 22, errors: [], success: true }
  ])
  const notify = jest.fn()
  const recordAction = jest.fn()
  const runPowerShellResult = jest.fn().mockResolvedValue({ stdout: '', stderr: '', ok: true })
  const runPowerShell = jest.fn().mockResolvedValue('')
  const service = new AutoOptimizerService({
    cleanup: { clean } as unknown as AutoOptimizerDependencies['cleanup'],
    runPowerShell,
    runPowerShellResult,
    isWindows: () => true,
    now: () => NOW,
    notify,
    recordAction,
    getSettings: () => settings,
    saveSettings: (updates) => {
      settings = { ...settings, ...updates }
    },
    ...overrides
  })
  const updateSettings = (updates: Partial<AppSettings>) => {
    settings = { ...settings, ...updates }
  }
  return {
    service,
    clean,
    notify,
    recordAction,
    runPowerShell,
    runPowerShellResult,
    updateSettings
  }
}

describe('AutoOptimizerService', () => {
  it('cleans temp files and flushes DNS on a manual run, and records the result', async () => {
    const { service, clean, notify, recordAction, runPowerShellResult } = makeService()

    const result = await service.runNow()

    expect(result).not.toBeNull()
    expect(result?.freedMB).toBe(121)
    expect(result?.deletedFiles).toBe(42)
    expect(result?.tasks).toEqual(['Archivos temporales', 'Caché DNS'])
    expect(clean).toHaveBeenCalledWith(['temp_user', 'temp_windows', 'thumbnail_cache'])
    expect(runPowerShellResult).toHaveBeenCalledWith(
      'Clear-DnsClientCache -ErrorAction Stop',
      expect.any(Number)
    )
    expect(recordAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'cleanup',
        description: expect.stringContaining('121.0 MB')
      })
    )
    expect(notify).toHaveBeenCalledWith('success', expect.stringContaining('121.0 MB'))
  })

  it('only runs the requested tasks', async () => {
    const { service, clean, updateSettings } = makeService()
    updateSettings({ autoOptimizeTasks: { tempFiles: false, dnsCache: true, memoryTrim: false } })

    const result = await service.runNow()

    expect(clean).not.toHaveBeenCalled()
    expect(result?.tasks).toEqual(['Caché DNS'])
  })

  it('frees RAM when the memory task is enabled and pressure is high', async () => {
    const { service, runPowerShell, updateSettings } = makeService()
    updateSettings({ autoOptimizeTasks: { tempFiles: false, dnsCache: false, memoryTrim: true } })
    runPowerShell.mockResolvedValue(
      JSON.stringify({ RamPercent: 92, Trimmed: 3, FreedMB: 256.5 })
    )

    const result = await service.runNow()

    expect(result?.memoryFreedMB).toBe(256.5)
    expect(result?.tasks[0]).toContain('Memoria RAM (3 procesos)')
  })

  it('triggers an extra cleanup when the system drive is nearly full', async () => {
    const getDiskFreePercent = jest.fn().mockResolvedValue(4)
    const { service, clean, recordAction, updateSettings } = makeService({ getDiskFreePercent })
    updateSettings({ lastAutoOptimizeAt: NOW, autoOptimizeIntervalHours: 24 })

    await service.tick(true)

    expect(getDiskFreePercent).toHaveBeenCalled()
    expect(clean).toHaveBeenCalled()
    expect(service.getStatus().lastRun?.trigger).toBe('low-disk')
    expect(service.getStatus().lastLowDiskRunAt).toBe(NOW)
    expect(recordAction).toHaveBeenCalled()
  })

  it('does not run the scheduled task before the interval has elapsed', async () => {
    const { service, clean, updateSettings } = makeService()
    updateSettings({ lastAutoOptimizeAt: NOW })

    await service.tick()

    expect(clean).not.toHaveBeenCalled()
  })

  it('can be triggered manually even when the schedule is disabled', async () => {
    const { service, clean, updateSettings } = makeService()
    updateSettings({ autoOptimizeEnabled: false })

    const result = await service.runNow()

    expect(clean).toHaveBeenCalled()
    expect(result).not.toBeNull()
  })

  it('shows a warning instead of touching the filesystem on other platforms', async () => {
    const { service, clean, notify } = makeService({ isWindows: () => false })

    const result = await service.runNow()

    expect(result).toBeNull()
    expect(clean).not.toHaveBeenCalled()
    expect(notify).toHaveBeenCalledWith('warning', expect.stringContaining('Windows'))
  })

  it('reports cleanup errors without throwing', async () => {
    const { service, updateSettings } = makeService({
      cleanup: {
        clean: jest.fn().mockResolvedValue([
          {
            categoryId: 'temp_user',
            freedMB: 0,
            deletedFiles: 0,
            errors: ['Acceso denegado'],
            success: false,
            requiresAdmin: true
          }
        ])
      } as unknown as AutoOptimizerDependencies['cleanup']
    })
    updateSettings({ autoOptimizeTasks: { tempFiles: true, dnsCache: false, memoryTrim: false } })

    const result = await service.runNow()

    expect(result?.errors).toContain('Acceso denegado')
  })
})
