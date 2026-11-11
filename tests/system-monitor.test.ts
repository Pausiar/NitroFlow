import { SystemMonitor } from '../src/main/services/system-monitor'
import { runPowerShellResult } from '../src/main/utils/powershell'

jest.mock('../src/main/utils/powershell', () => ({
  runPowerShellResult: jest.fn().mockResolvedValue({ stdout: '', stderr: '', ok: true })
}))

const mockPS = runPowerShellResult as jest.Mock

describe('SystemMonitor', () => {
  let monitor: SystemMonitor
  let originalPlatform: PropertyDescriptor | undefined

  beforeEach(() => {
    originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform')
    Object.defineProperty(process, 'platform', { value: 'linux', configurable: true })
    monitor = new SystemMonitor()
  })

  afterEach(() => {
    monitor.stop()
    if (originalPlatform) {
      Object.defineProperty(process, 'platform', originalPlatform)
    }
  })

  describe('getSnapshot', () => {
    it('returns a valid metrics snapshot', async () => {
      const snapshot = await monitor.getSnapshot()
      expect(snapshot).toBeDefined()
      expect(snapshot.timestamp).toBeGreaterThan(0)

      // CPU
      expect(typeof snapshot.cpu.usagePercent).toBe('number')
      expect(snapshot.cpu.usagePercent).toBeGreaterThanOrEqual(0)
      expect(snapshot.cpu.usagePercent).toBeLessThanOrEqual(100)
      expect(typeof snapshot.cpu.coreCount).toBe('number')
      expect(snapshot.cpu.coreCount).toBeGreaterThan(0)
      expect(typeof snapshot.cpu.model).toBe('string')

      // RAM
      expect(typeof snapshot.ram.totalMB).toBe('number')
      expect(snapshot.ram.totalMB).toBeGreaterThan(0)
      expect(snapshot.ram.usedMB).toBeGreaterThanOrEqual(0)
      expect(snapshot.ram.freeMB).toBeGreaterThanOrEqual(0)
      expect(snapshot.ram.usagePercent).toBeGreaterThanOrEqual(0)
      expect(snapshot.ram.usagePercent).toBeLessThanOrEqual(100)

      // Disk
      expect(Array.isArray(snapshot.disk)).toBe(true)
      if (snapshot.disk.length > 0) {
        const disk = snapshot.disk[0]
        expect(disk.drive).toBeTruthy()
        expect(disk.totalGB).toBeGreaterThan(0)
        expect(disk.usagePercent).toBeGreaterThanOrEqual(0)
        expect(disk.usagePercent).toBeLessThanOrEqual(100)
      }

      // Network
      expect(typeof snapshot.network.downloadKBs).toBe('number')
      expect(typeof snapshot.network.uploadKBs).toBe('number')

      // Arrays
      expect(Array.isArray(snapshot.temperatures)).toBe(true)
      expect(Array.isArray(snapshot.cpu.history)).toBe(true)
      expect(Array.isArray(snapshot.ram.history)).toBe(true)
    })

    it('accumulates history across multiple snapshots', async () => {
      await monitor.getSnapshot()
      await monitor.getSnapshot()
      const snapshot = await monitor.getSnapshot()
      expect(snapshot.cpu.history.length).toBeGreaterThanOrEqual(3)
      expect(snapshot.ram.history.length).toBeGreaterThanOrEqual(3)
    })

    it('limits history to 60 data points', async () => {
      for (let i = 0; i < 65; i++) {
        await monitor.getSnapshot()
      }
      const snapshot = await monitor.getSnapshot()
      expect(snapshot.cpu.history.length).toBeLessThanOrEqual(60)
      expect(snapshot.ram.history.length).toBeLessThanOrEqual(60)
    })
  })

  describe('network', () => {
    const interfaces = (rows: unknown[]) => {
      mockPS.mockImplementation(async (script: string) => ({
        stdout: script.includes('NetworkInterface') ? JSON.stringify(rows) : '',
        stderr: '',
        ok: true
      }))
    }

    it('reports unavailable instead of fake zeros outside Windows', async () => {
      const snapshot = await monitor.getSnapshot()
      expect(snapshot.network.available).toBe(false)
      expect(snapshot.network.downloadKBs).toBe(0)
    })

    it('reads the busiest physical adapter and ignores virtual ones', async () => {
      Object.defineProperty(process, 'platform', { value: 'win32', configurable: true })
      interfaces([
        { Name: 'WAN Miniport (IP)', BytesReceivedPersec: 999999, BytesSentPersec: 999999 },
        { Name: 'Realtek PCIe GbE', BytesReceivedPersec: 2048, BytesSentPersec: 1024 },
        { Name: 'Intel Wi-Fi 6', BytesReceivedPersec: 512, BytesSentPersec: 0 }
      ])
      const snapshot = await monitor.getSnapshot()
      expect(snapshot.network).toEqual({
        adapter: 'Realtek PCIe GbE',
        downloadKBs: 2,
        uploadKBs: 1,
        available: true
      })
    })

    it('stays unavailable when Windows exposes no interface counters', async () => {
      Object.defineProperty(process, 'platform', { value: 'win32', configurable: true })
      interfaces([])
      const snapshot = await monitor.getSnapshot()
      expect(snapshot.network.available).toBe(false)
    })
  })

  describe('start/stop', () => {
    it('calls callback with metrics when started', async () => {
      const callback = jest.fn()
      monitor.start(callback, 100) // fast interval for test

      await new Promise((resolve) => setTimeout(resolve, 250))
      monitor.stop()

      expect(callback).toHaveBeenCalled()
      const firstCall = callback.mock.calls[0][0]
      expect(firstCall.cpu).toBeDefined()
      expect(firstCall.ram).toBeDefined()
    })

    it('stop prevents further callbacks', async () => {
      const callback = jest.fn()
      monitor.start(callback, 100)
      await new Promise((resolve) => setTimeout(resolve, 150))
      monitor.stop()
      const callCount = callback.mock.calls.length

      await new Promise((resolve) => setTimeout(resolve, 250))
      expect(callback.mock.calls.length).toBe(callCount)
    })
  })
})
