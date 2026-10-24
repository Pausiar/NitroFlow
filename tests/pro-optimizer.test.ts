import { ProOptimizerService, SERVICE_TARGETS, TWEAK_TARGETS } from '../src/main/services/pro-optimizer'

interface ScanPayload {
  processes: number
  services: Array<{ name: string; state: string; startMode: string }>
  tweaks: Array<{ id: string; exists: boolean; value: number | null }>
}

const scanPayload = (overrides: Partial<ScanPayload> = {}): string =>
  JSON.stringify({
    processes: 142,
    services: [
      { name: 'DiagTrack', state: 'Running', startMode: 'Auto' },
      { name: 'Fax', state: 'Stopped', startMode: 'Disabled' },
      { name: 'Spooler', state: 'Running', startMode: 'Auto' }
    ],
    tweaks: [
      { id: 'tweak-transparency', exists: true, value: 1 },
      { id: 'tweak-menu-delay', exists: true, value: 0 },
      { id: 'tweak-tips', exists: false, value: null }
    ],
    ...overrides
  })

describe('ProOptimizerService', () => {
  it('reports the state of the services and tweaks it knows about', async () => {
    const runPowerShell = jest.fn(async () => scanPayload())
    const service = new ProOptimizerService({ runPowerShell, isWindows: () => true })

    const result = await service.scan()

    expect(result.supported).toBe(true)
    expect(result.processCount).toBe(142)

    const diagTrack = result.items.find((item) => item.id === 'svc-diagtrack')
    expect(diagTrack?.state).toBe('pending')
    expect(diagTrack?.currentValue).toContain('Automático')
    expect(diagTrack?.currentValue).toContain('en ejecución')

    expect(result.items.find((item) => item.id === 'svc-fax')?.state).toBe('applied')
    // Services that are not installed are shown but cannot be applied.
    expect(result.items.find((item) => item.id === 'svc-sysmain')?.state).toBe('unsupported')

    expect(result.items.find((item) => item.id === 'tweak-menu-delay')?.state).toBe('applied')
    expect(result.items.find((item) => item.id === 'tweak-transparency')?.state).toBe('pending')
    expect(result.items.find((item) => item.id === 'tweak-tips')?.state).toBe('pending')
  })

  it('lists the whole catalog as unsupported outside Windows', async () => {
    const runPowerShell = jest.fn(async () => '')
    const service = new ProOptimizerService({ runPowerShell, isWindows: () => false })

    const result = await service.scan()

    expect(result.supported).toBe(false)
    expect(result.processCount).toBeNull()
    expect(result.items).toHaveLength(SERVICE_TARGETS.length + TWEAK_TARGETS.length)
    expect(result.items.every((item) => item.state === 'unsupported')).toBe(true)
    expect(runPowerShell).not.toHaveBeenCalled()
  })

  it('disables a service and keeps the previous state for the undo', async () => {
    const runPowerShell = jest
      .fn()
      .mockResolvedValueOnce(scanPayload())
      .mockResolvedValueOnce(JSON.stringify({ name: 'DiagTrack', state: 'Running', startMode: 'Auto' }))
    const runPowerShellResult = jest.fn(async (..._args: unknown[]) => ({ stdout: '', stderr: '', ok: true }))
    const service = new ProOptimizerService({
      runPowerShell,
      runPowerShellResult,
      isWindows: () => true
    })

    const result = await service.apply(['svc-diagtrack'])

    expect(result.applied).toEqual(['svc-diagtrack'])
    expect(result.errors).toEqual([])
    expect(result.entries[0].undo).toEqual({
      kind: 'proService',
      name: 'DiagTrack',
      startMode: 'Auto',
      running: true
    })

    const applyScript = runPowerShellResult.mock.calls[0][0] as string
    expect(applyScript).toContain("Set-Service -Name 'DiagTrack' -StartupType Disabled")
    expect(applyScript).toContain('Stop-Service')

    // The previous state is read before the change, never after.
    expect(runPowerShell.mock.invocationCallOrder[1]).toBeLessThan(
      runPowerShellResult.mock.invocationCallOrder[0]
    )
  })

  it('writes a tweak and remembers whether the value existed', async () => {
    const runPowerShell = jest
      .fn()
      .mockResolvedValueOnce(scanPayload())
      .mockResolvedValueOnce(JSON.stringify({ exists: false, value: null }))
    const runPowerShellResult = jest.fn(async (..._args: unknown[]) => ({ stdout: '', stderr: '', ok: true }))
    const service = new ProOptimizerService({
      runPowerShell,
      runPowerShellResult,
      isWindows: () => true
    })

    const result = await service.apply(['tweak-tips'])

    expect(result.applied).toEqual(['tweak-tips'])
    expect(result.entries[0].undo).toEqual({
      kind: 'proTweak',
      key: expect.stringContaining('ContentDeliveryManager'),
      name: 'SubscribedContent-338389Enabled',
      existed: false,
      previous: 0
    })
    expect(runPowerShellResult.mock.calls[0][0] as string).toContain('New-ItemProperty')
  })

  it('uses the previous start type when undoing a service change', async () => {
    const runPowerShellResult = jest.fn(async (..._args: unknown[]) => ({ stdout: '', stderr: '', ok: true }))
    const service = new ProOptimizerService({ runPowerShellResult, isWindows: () => true })

    const result = await service.undo({
      kind: 'proService',
      name: 'sysmain',
      startMode: 'Auto',
      running: true
    })

    expect(result.success).toBe(true)
    const script = runPowerShellResult.mock.calls[0][0] as string
    expect(script).toContain('-StartupType Automatic')
    expect(script).toContain('Start-Service')
  })

  it('removes a tweak that did not exist before', async () => {
    const runPowerShellResult = jest.fn(async (..._args: unknown[]) => ({ stdout: '', stderr: '', ok: true }))
    const service = new ProOptimizerService({ runPowerShellResult, isWindows: () => true })

    await service.undo({
      kind: 'proTweak',
      key: 'HKCU:\\Software\\Test',
      name: 'Value',
      existed: false,
      previous: 0
    })

    expect(runPowerShellResult.mock.calls[0][0] as string).toContain('Remove-ItemProperty')
  })

  it('surfaces the failing item without aborting the whole batch', async () => {
    const runPowerShell = jest
      .fn()
      .mockResolvedValueOnce(scanPayload())
      .mockResolvedValueOnce(JSON.stringify({ name: 'DiagTrack', state: 'Running', startMode: 'Auto' }))
      .mockResolvedValueOnce(JSON.stringify({ name: 'Spooler', state: 'Running', startMode: 'Auto' }))
    const runPowerShellResult = jest
      .fn()
      .mockResolvedValueOnce({ stdout: '', stderr: '', ok: true })
      .mockResolvedValueOnce({ stdout: '', stderr: 'Acceso denegado', ok: false })
    const service = new ProOptimizerService({
      runPowerShell,
      runPowerShellResult,
      isWindows: () => true
    })

    const result = await service.apply(['svc-diagtrack', 'svc-spooler'])

    expect(result.applied).toEqual(['svc-diagtrack'])
    expect(result.errors[0]).toContain('Acceso denegado')
  })
})
