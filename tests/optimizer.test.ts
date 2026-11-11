import { OptimizerService } from '../src/main/services/optimizer'
import { SettingsService } from '../src/main/services/settings'

// Mock runPowerShell so tests don't invoke PowerShell. The snapshot literal is
// inline because jest hoists the factory above any const declared in this file.
jest.mock('../src/main/utils/powershell', () => ({
  runPowerShell: jest.fn().mockResolvedValue(''),
  runPowerShellResult: jest.fn().mockResolvedValue({
    stdout: '{"powerPlan":"381b4222-f694-41f0-9685-ff5bb260df2e","values":[]}',
    stderr: '',
    ok: true
  })
}))

const mockSave = jest.fn()
const mockGet = jest.fn(() => ({ performanceMode: 'balanced' }))
const mockSettingsInstance = { get: mockGet, save: mockSave }

// Mock SettingsService – always returns the same singleton stub
jest.mock('../src/main/services/settings', () => ({
  SettingsService: {
    getInstance: jest.fn(() => mockSettingsInstance)
  }
}))

import { runPowerShell, runPowerShellResult } from '../src/main/utils/powershell'
const mockRunPowerShell = runPowerShell as jest.Mock
const mockRunPowerShellResult = runPowerShellResult as jest.Mock

const SNAPSHOT_STDOUT = '{"powerPlan":"381b4222-f694-41f0-9685-ff5bb260df2e","values":[]}'

describe('OptimizerService', () => {
  let service: OptimizerService

  beforeEach(() => {
    // Reset singleton between tests
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(OptimizerService as any).instance = undefined
    service = OptimizerService.getInstance()
    jest.clearAllMocks()
    mockRunPowerShell.mockResolvedValue('')
    mockRunPowerShellResult.mockResolvedValue({ stdout: SNAPSHOT_STDOUT, stderr: '', ok: true })
    mockGet.mockReturnValue({ performanceMode: 'balanced' })
  })

  it('is a singleton', () => {
    const a = OptimizerService.getInstance()
    const b = OptimizerService.getInstance()
    expect(a).toBe(b)
  })

  it('getStatus returns current mode from settings', () => {
    const status = service.getStatus()
    expect(status).toHaveProperty('currentMode')
    expect(['balanced', 'performance', 'gaming']).toContain(status.currentMode)
  })

  describe('applyMode (non-Windows)', () => {
    let originalPlatform: PropertyDescriptor | undefined

    beforeEach(() => {
      originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform')
      Object.defineProperty(process, 'platform', { value: 'linux', configurable: true })
    })

    afterEach(() => {
      if (originalPlatform) {
        Object.defineProperty(process, 'platform', originalPlatform)
      }
    })

    it('returns success for balanced without calling PowerShell', async () => {
      const result = await service.applyMode('balanced')
      expect(result.success).toBe(true)
      expect(mockRunPowerShell).not.toHaveBeenCalled()
    })

    it('returns success for performance without calling PowerShell', async () => {
      const result = await service.applyMode('performance')
      expect(result.success).toBe(true)
      expect(mockRunPowerShell).not.toHaveBeenCalled()
    })

    it('returns success for gaming without calling PowerShell', async () => {
      const result = await service.applyMode('gaming')
      expect(result.success).toBe(true)
      expect(mockRunPowerShell).not.toHaveBeenCalled()
    })

    it('persists the mode via SettingsService', async () => {
      await service.applyMode('gaming')
      expect(mockSave).toHaveBeenCalledWith({ performanceMode: 'gaming' })
    })
  })

  describe('applyMode error handling', () => {
    it('returns success: false when SettingsService.save throws', async () => {
      mockSave.mockImplementationOnce(() => { throw new Error('disk full') })
      const result = await service.applyMode('performance')
      expect(result.success).toBe(false)
      expect(result.error).toMatch(/disk full/)
    })
  })

  describe('applyMode (Windows)', () => {
    let originalPlatform: PropertyDescriptor | undefined

    beforeEach(() => {
      originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform')
      Object.defineProperty(process, 'platform', { value: 'win32', configurable: true })
    })

    afterEach(() => {
      if (originalPlatform) {
        Object.defineProperty(process, 'platform', originalPlatform)
      }
    })

    it('calls PowerShell when applying balanced on Windows', async () => {
      const result = await service.applyMode('balanced')
      expect(result.success).toBe(true)
      expect(mockRunPowerShell).toHaveBeenCalled()
    })

    it('calls PowerShell when applying performance on Windows', async () => {
      const result = await service.applyMode('performance')
      expect(result.success).toBe(true)
      expect(mockRunPowerShell).toHaveBeenCalled()
    })

    it('calls PowerShell when applying gaming on Windows', async () => {
      const result = await service.applyMode('gaming')
      expect(result.success).toBe(true)
      expect(mockRunPowerShell).toHaveBeenCalled()
    })

    it('calls more PowerShell commands for gaming than for performance', async () => {
      await service.applyMode('performance')
      const perfCalls = mockRunPowerShell.mock.calls.length
      mockRunPowerShell.mockClear()
      await service.applyMode('gaming')
      const gamingCalls = mockRunPowerShell.mock.calls.length
      expect(gamingCalls).toBeGreaterThan(perfCalls)
    })

    it('returns success: false and error when PowerShell rejects', async () => {
      mockRunPowerShell.mockRejectedValueOnce(new Error('powershell error'))
      const result = await service.applyMode('balanced')
      expect(result.success).toBe(false)
      expect(result.error).toMatch(/powershell error/)
    })
  })

  describe('snapshot and restore (Windows)', () => {
    let originalPlatform: PropertyDescriptor | undefined

    const GAMES_KEY =
      'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games'

    beforeEach(() => {
      originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform')
      Object.defineProperty(process, 'platform', { value: 'win32', configurable: true })
    })

    afterEach(() => {
      if (originalPlatform) {
        Object.defineProperty(process, 'platform', originalPlatform)
      }
    })

    it('captures the previous state before writing anything', async () => {
      const captured = {
        powerPlan: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c',
        values: [
          { key: GAMES_KEY, name: 'Priority', existed: true, value: 2, type: 'DWord' }
        ]
      }
      mockRunPowerShellResult.mockResolvedValue({
        stdout: JSON.stringify(captured),
        stderr: '',
        ok: true
      })

      const result = await service.applyMode('gaming')

      expect(result.success).toBe(true)
      expect(result.snapshot).toEqual(captured)
      expect(mockRunPowerShellResult.mock.invocationCallOrder[0]).toBeLessThan(
        mockRunPowerShell.mock.invocationCallOrder[0]
      )
    })

    it('refuses to apply a mode when the state cannot be captured', async () => {
      mockRunPowerShellResult.mockResolvedValue({ stdout: '', stderr: 'Acceso denegado', ok: false })

      const result = await service.applyMode('gaming')

      expect(result.success).toBe(false)
      expect(mockRunPowerShell).not.toHaveBeenCalled()
    })

    it('restores each value with its original type and removes absent ones', async () => {
      const result = await service.restoreSnapshot({
        powerPlan: null,
        values: [
          {
            key: 'HKCU:\\Software\\Microsoft\\GameBar',
            name: 'AutoGameModeEnabled',
            existed: true,
            value: 0,
            type: 'DWord'
          },
          {
            key: GAMES_KEY,
            name: 'Scheduling Category',
            existed: true,
            value: 'Medium',
            type: 'String'
          },
          {
            key: 'HKCU:\\System\\GameConfigStore',
            name: 'GameDVR_Enabled',
            existed: false,
            value: null,
            type: null
          }
        ]
      })

      expect(result.success).toBe(true)
      const script = mockRunPowerShellResult.mock.calls[0][0] as string
      expect(script).toContain('-Value 0 -PropertyType DWord')
      expect(script).toContain("-Value 'Medium' -PropertyType String")
      expect(script).toContain("Remove-ItemProperty -LiteralPath 'HKCU:\\System\\GameConfigStore' -Name 'GameDVR_Enabled'")
    })

    it('reactivates the captured power plan', async () => {
      await service.restoreSnapshot({
        powerPlan: '381b4222-f694-41f0-9685-ff5bb260df2e',
        values: [
          { key: GAMES_KEY, name: 'Priority', existed: true, value: 2, type: 'DWord' }
        ]
      })

      expect(mockRunPowerShellResult.mock.calls[0][0] as string).toContain(
        'powercfg /setactive 381b4222-f694-41f0-9685-ff5bb260df2e'
      )
    })

    it('ignores a power plan that is not a GUID', async () => {
      await service.restoreSnapshot({
        powerPlan: '381b4222; Start-Process calc',
        values: [
          { key: GAMES_KEY, name: 'Priority', existed: true, value: 2, type: 'DWord' }
        ]
      })

      expect(mockRunPowerShellResult.mock.calls[0][0] as string).not.toContain('powercfg')
    })

    it('refuses a snapshot pointing at a value the optimizer never writes', async () => {
      const result = await service.restoreSnapshot({
        powerPlan: null,
        values: [
          {
            key: 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon',
            name: 'Shell',
            existed: true,
            value: 'explorer.exe',
            type: 'String'
          }
        ]
      })

      expect(result.success).toBe(false)
      expect(mockRunPowerShellResult).not.toHaveBeenCalled()
    })

    it('refuses a non-numeric DWord value instead of interpolating it', async () => {
      const result = await service.restoreSnapshot({
        powerPlan: null,
        values: [
          {
            key: GAMES_KEY,
            name: 'Priority',
            existed: true,
            value: '2; Start-Process calc; #' as unknown as number,
            type: 'DWord'
          }
        ]
      })

      expect(result.success).toBe(false)
      expect(mockRunPowerShellResult).not.toHaveBeenCalled()
    })
  })
})

