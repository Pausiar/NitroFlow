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

const CATALOG = [...SERVICE_TARGETS, ...TWEAK_TARGETS]
const CATALOG_BY_ID = new Map(CATALOG.map((entry) => [entry.id, entry]))
const RISKS = ['safe', 'moderate', 'advanced', 'experimental']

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
      previous: 0,
      type: 'DWord'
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

  it('refuses an undo payload whose saved value is not numeric', async () => {
    const runPowerShellResult = jest.fn(async (..._args: unknown[]) => ({ stdout: '', stderr: '', ok: true }))
    const service = new ProOptimizerService({ runPowerShellResult, isWindows: () => true })

    const result = await service.undo({
      kind: 'proTweak',
      key: 'HKCU:\\Software\\Test',
      name: 'Value',
      existed: true,
      previous: '0; Start-Process calc; #' as unknown as number
    })

    expect(result.success).toBe(false)
    expect(runPowerShellResult).not.toHaveBeenCalled()
  })

  it('coerces a value read back as text into a numeric literal', async () => {
    const runPowerShellResult = jest.fn(async (..._args: unknown[]) => ({ stdout: '', stderr: '', ok: true }))
    const service = new ProOptimizerService({ runPowerShellResult, isWindows: () => true })

    const result = await service.undo({
      kind: 'proTweak',
      key: 'HKCU:\\Control Panel\\Desktop',
      name: 'MenuShowDelay',
      existed: true,
      previous: '400' as unknown as number
    })

    expect(result.success).toBe(true)
    expect(runPowerShellResult.mock.calls[0][0] as string).toContain('-Value 400 ')
  })

  it('writes MenuShowDelay as REG_SZ and records the original text value', async () => {
    const runPowerShell = jest
      .fn()
      .mockResolvedValueOnce(scanPayload())
      .mockResolvedValueOnce(JSON.stringify({ exists: true, value: '400', type: 'String' }))
    const runPowerShellResult = jest.fn(async (..._args: unknown[]) => ({ stdout: '', stderr: '', ok: true }))
    const service = new ProOptimizerService({ runPowerShell, runPowerShellResult, isWindows: () => true })

    const result = await service.apply(['tweak-menu-delay'])

    expect(result.applied).toEqual(['tweak-menu-delay'])
    const script = runPowerShellResult.mock.calls[0][0] as string
    expect(script).toContain("-Value '0' -PropertyType String")
    expect(result.entries[0].undo).toMatchObject({
      kind: 'proTweak',
      name: 'MenuShowDelay',
      existed: true,
      previous: '400',
      type: 'String'
    })
  })

  it('restores a REG_SZ tweak with its original type', async () => {
    const runPowerShellResult = jest.fn(async (..._args: unknown[]) => ({ stdout: '', stderr: '', ok: true }))
    const service = new ProOptimizerService({ runPowerShellResult, isWindows: () => true })

    const result = await service.undo({
      kind: 'proTweak',
      key: 'HKCU:\\Control Panel\\Desktop',
      name: 'MenuShowDelay',
      existed: true,
      previous: '400',
      type: 'String'
    })

    expect(result.success).toBe(true)
    expect(runPowerShellResult.mock.calls[0][0] as string).toContain("-Value '400' -PropertyType String")
  })

  it('refuses to overwrite a registry value whose type cannot be restored', async () => {
    const runPowerShell = jest
      .fn()
      .mockResolvedValueOnce(scanPayload())
      .mockResolvedValueOnce(JSON.stringify({ exists: true, value: 1, type: 'Binary' }))
    const runPowerShellResult = jest.fn(async (..._args: unknown[]) => ({ stdout: '', stderr: '', ok: true }))
    const service = new ProOptimizerService({ runPowerShell, runPowerShellResult, isWindows: () => true })

    const result = await service.apply(['tweak-menu-delay'])

    expect(result.applied).toEqual([])
    expect(result.errors[0]).toMatch(/tipo no compatible/)
    expect(runPowerShellResult).not.toHaveBeenCalled()
  })

  it('does not write a tweak when its previous value cannot be recorded', async () => {
    const runPowerShell = jest
      .fn()
      .mockResolvedValueOnce(scanPayload())
      .mockResolvedValueOnce(JSON.stringify({ exists: true, value: '0; Start-Process calc; #' }))
    const runPowerShellResult = jest.fn(async (..._args: unknown[]) => ({ stdout: '', stderr: '', ok: true }))
    const service = new ProOptimizerService({
      runPowerShell,
      runPowerShellResult,
      isWindows: () => true
    })

    const result = await service.apply(['tweak-menu-delay'])

    expect(result.applied).toEqual([])
    expect(result.errors[0]).toContain('no es numérico')
    expect(runPowerShellResult).not.toHaveBeenCalled()
  })
})

describe('ProOptimizer catalog metadata', () => {
  it('documents technical, compatibility and proposed value for every entry', () => {
    expect(CATALOG).toHaveLength(22)
    for (const entry of CATALOG) {
      expect(entry.technical.trim().length).toBeGreaterThan(0)
      expect(entry.compatibility.trim().length).toBeGreaterThan(0)
      expect(entry.proposedValue.trim().length).toBeGreaterThan(0)
      expect(entry.description.trim().length).toBeGreaterThan(0)
      expect(entry.impact.trim().length).toBeGreaterThan(0)
    }
  })

  it('states the Windows editions and hardware each entry applies to', () => {
    for (const entry of CATALOG) {
      expect(entry.compatibility).toMatch(/Windows 10 y 11/)
    }
  })

  it('classifies every entry inside the four-level risk taxonomy', () => {
    for (const entry of CATALOG) {
      expect(RISKS).toContain(entry.risk)
    }
  })

  it('keeps the fully reversible services without feature loss as safe', () => {
    const safe = [
      'svc-diagtrack',
      'svc-dmwappush',
      'svc-fax',
      'svc-retaildemo',
      'svc-remoteregistry',
      'tweak-menu-delay',
      'tweak-tips'
    ]
    for (const id of safe) {
      expect(CATALOG_BY_ID.get(id)?.risk).toBe('safe')
    }
  })

  it('marks the entries that disable features users need as moderate', () => {
    const moderate = [
      'svc-wersvc',
      'svc-mapsbroker',
      'svc-xblauth',
      'svc-xblgamesave',
      'svc-xblgip',
      'svc-xblnetapi',
      'svc-tabletinput',
      'tweak-background-apps'
    ]
    for (const id of moderate) {
      expect(CATALOG_BY_ID.get(id)?.risk).toBe('moderate')
    }
  })

  it('marks the system-wide behaviour changes as advanced', () => {
    const advanced = [
      'svc-sysmain',
      'svc-wsearch',
      'svc-spooler',
      'tweak-transparency',
      'tweak-taskbar-animations',
      'tweak-visual-fx'
    ]
    for (const id of advanced) {
      expect(CATALOG_BY_ID.get(id)?.risk).toBe('advanced')
    }
  })

  it('flags the undocumented startup delay as experimental instead of promising a gain', () => {
    const entry = CATALOG_BY_ID.get('tweak-startup-delay')
    expect(entry?.risk).toBe('experimental')
    expect(entry?.impact).not.toContain('Arranque más rápido')
    expect(entry?.compatibility).toContain('no documenta')
  })

  it('describes the real service write, including the registry value type', () => {
    for (const service of SERVICE_TARGETS) {
      expect(service.technical).toContain(`-StartupType ${service.target}`)
      expect(service.technical).toContain(`Services\\${service.name}`)
      expect(service.technical).toContain(
        service.target === 'Disabled' ? 'Start (REG_DWORD) = 4' : 'Start (REG_DWORD) = 3'
      )
      expect(service.proposedValue).toBe(service.target === 'Disabled' ? 'Deshabilitado' : 'Manual')
    }
  })

  it('describes the real registry write of every tweak', () => {
    for (const tweak of TWEAK_TARGETS) {
      const literal = tweak.valueType === 'String' ? `'${tweak.value}'` : String(tweak.value)
      expect(tweak.technical).toContain(tweak.key)
      expect(tweak.technical).toContain(`-Name ${tweak.name}`)
      expect(tweak.technical).toContain(`-Value ${literal}`)
      expect(tweak.technical).toContain(tweak.valueType === 'String' ? 'String' : 'DWord')
      expect(tweak.proposedValue).toBe(tweak.appliedLabel)
    }
  })
})

describe('ProOptimizer scan metadata', () => {
  const expectMetadata = (items: Array<{ id: string }>): void => {
    expect(items).toHaveLength(CATALOG.length)
    for (const item of items) {
      const entry = CATALOG_BY_ID.get(item.id)
      expect(entry).toBeDefined()
      expect(item).toMatchObject({
        title: entry?.title,
        description: entry?.description,
        impact: entry?.impact,
        risk: entry?.risk,
        technical: entry?.technical,
        compatibility: entry?.compatibility,
        proposedValue: entry?.proposedValue
      })
    }
  }

  it('carries the new fields through a successful scan', async () => {
    const runPowerShell = jest.fn(async () => scanPayload())
    const service = new ProOptimizerService({ runPowerShell, isWindows: () => true })

    const result = await service.scan()

    expectMetadata(result.items)
  })

  it('carries the new fields when the Windows state cannot be read', async () => {
    const runPowerShell = jest.fn(async () => '')
    const service = new ProOptimizerService({ runPowerShell, isWindows: () => true })

    const result = await service.scan()

    expect(result.supported).toBe(true)
    expectMetadata(result.items)
    expect(result.items.every((item) => item.currentValue === 'No se pudo leer')).toBe(true)
  })

  it('carries the new fields outside Windows', async () => {
    const runPowerShell = jest.fn(async () => '')
    const service = new ProOptimizerService({ runPowerShell, isWindows: () => false })

    const result = await service.scan()

    expect(result.supported).toBe(false)
    expectMetadata(result.items)
    expect(result.items.every((item) => item.currentValue === 'Solo Windows')).toBe(true)
  })

  it('exposes the same metadata from the catalog without scanning', () => {
    const service = new ProOptimizerService({ isWindows: () => false })

    const catalog = service.getCatalog()

    expectMetadata(catalog)
    expect(catalog.every((item) => item.currentValue === 'Sin analizar')).toBe(true)
  })

  it('keeps currentValue semantics next to the real proposed value', async () => {
    const runPowerShell = jest.fn(async () => scanPayload())
    const service = new ProOptimizerService({ runPowerShell, isWindows: () => true })

    const result = await service.scan()
    const byId = new Map(result.items.map((item) => [item.id, item]))

    expect(byId.get('svc-diagtrack')?.currentValue).toContain('Automático')
    expect(byId.get('svc-diagtrack')?.proposedValue).toBe('Deshabilitado')
    expect(byId.get('svc-sysmain')?.currentValue).toBe('No instalado en este equipo')
    expect(byId.get('svc-sysmain')?.proposedValue).toBe('Deshabilitado')
    expect(byId.get('tweak-menu-delay')?.currentValue).toBe('0 ms')
    expect(byId.get('tweak-menu-delay')?.proposedValue).toBe('0 ms')
    expect(byId.get('tweak-transparency')?.currentValue).toBe('Valor actual: 1')
    expect(byId.get('tweak-transparency')?.proposedValue).toBe('Desactivadas')
    expect(byId.get('tweak-tips')?.currentValue).toBe('Activadas')
    expect(byId.get('svc-wersvc')?.proposedValue).toBe('Manual')
  })

  it('lets the renderer identify experimental entries to exclude them from bulk apply', async () => {
    const runPowerShell = jest.fn(async () => scanPayload())
    const service = new ProOptimizerService({ runPowerShell, isWindows: () => true })

    const result = await service.scan()
    const experimental = result.items.filter((item) => item.risk === 'experimental')

    expect(experimental.map((item) => item.id)).toEqual(['tweak-startup-delay'])
    expect(experimental[0].state).toBe('pending')
  })
})
