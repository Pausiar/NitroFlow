import { EventEmitter } from 'events'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'
import { spawn } from 'child_process'
import { app, ipcMain } from 'electron'
import log from 'electron-log'

// The services resolve their stores through os.homedir(). Jest hands tests a
// copy of process.env and Node's os exports are non-configurable, so neither an
// env override nor jest.spyOn redirects it: replace the module BEFORE importing
// any service (same pattern as settings/history tests).
let mockHome = ''
jest.mock('os', () => ({
  ...jest.requireActual('os'),
  homedir: () => mockHome
}))

// Only the sidecar binary existence is faked; every other fs call (settings,
// history, registry backups inside the temp home) hits the real filesystem.
let mockBinaryExists = true
jest.mock('fs', () => {
  const actual = jest.requireActual('fs')
  return {
    ...actual,
    existsSync: jest.fn((p: fs.PathLike) =>
      String(p).includes('nitroflow-core') ? mockBinaryExists : actual.existsSync(p)
    )
  }
})

jest.mock('child_process', () => {
  const actual = jest.requireActual('child_process')
  return { ...actual, spawn: jest.fn() }
})

let mockAppPath = ''
jest.mock('electron', () => ({
  app: {
    isPackaged: false,
    getAppPath: () => mockAppPath,
    getPath: (name: string) => `/mock/${name}`,
    getVersion: () => '1.4.0-test',
    on: jest.fn(),
    whenReady: jest.fn(() => Promise.resolve()),
    quit: jest.fn()
  },
  ipcMain: { handle: jest.fn(), on: jest.fn() },
  BrowserWindow: { getAllWindows: () => [] }
}))

import { RustCoreService, RustCoreError, rustCore } from '../src/main/services/rust-core'
import { setupIpcHandlers } from '../src/main/ipc'
import { IPC_CHANNELS } from '../src/shared/types'
import type { SystemMonitor } from '../src/main/services/system-monitor'

// ── Fakes ─────────────────────────────────────────

class FakeChild extends EventEmitter {
  stdin = { write: jest.fn(), end: jest.fn() }
  stdout = new EventEmitter()
  stderr = new EventEmitter()
  pid = 4242
  kill = jest.fn()
  unref = jest.fn()
}

interface SidecarRequest {
  id: number
  method: string
  params: Record<string, unknown>
}

const spawnMock = spawn as unknown as jest.Mock

/** Arms spawn with a fresh fake child that records every protocol line written. */
function armSpawn(): { child: FakeChild; requests: SidecarRequest[] } {
  const child = new FakeChild()
  const requests: SidecarRequest[] = []
  child.stdin.write.mockImplementation((line: string) => {
    requests.push(JSON.parse(line))
    return true
  })
  spawnMock.mockImplementation(() => child)
  return { child, requests }
}

function respond(child: FakeChild, id: number, body: Record<string, unknown>): void {
  child.stdout.emit('data', Buffer.from(JSON.stringify({ id, ...body }) + '\n'))
}

const enoentError = (): Error =>
  Object.assign(new Error('spawn nitroflow-core.exe ENOENT'), { code: 'ENOENT' })

// ── IPC handler capture ───────────────────────────

type Handler = (event: unknown, payload?: unknown) => unknown
const handlers = new Map<string, Handler>()
const invoke = (channel: string, payload?: unknown): unknown => {
  const handler = handlers.get(channel)
  if (!handler) throw new Error(`Handler not registered: ${channel}`)
  return handler({}, payload)
}

const INVALID = { success: false, error: 'Petición inválida' }

describe('RustCoreService', () => {
  let svc: RustCoreService

  beforeAll(() => {
    mockHome = fs.mkdtempSync(path.join(os.tmpdir(), 'nitroflow-rust-core-'))
    mockAppPath = mockHome
  })

  afterAll(() => {
    fs.rmSync(mockHome, { recursive: true, force: true })
  })

  beforeEach(() => {
    jest.clearAllMocks()
    spawnMock.mockReset()
    mockBinaryExists = true
    ;(app as unknown as { isPackaged: boolean }).isPackaged = false
    svc = new RustCoreService()
  })

  afterEach(() => {
    svc.dispose()
    jest.useRealTimers()
  })

  it('spawns lazily once and routes responses by id (out of order)', async () => {
    const { child, requests } = armSpawn()
    expect(spawnMock).not.toHaveBeenCalled()

    const p1 = svc.request('system_info')
    const p2 = svc.request('memory_info', { detail: true })
    expect(spawnMock).toHaveBeenCalledTimes(1)
    expect(spawnMock.mock.calls[0][0]).toBe(
      path.join(mockHome, 'rust', 'nitroflow-core', 'target', 'release', 'nitroflow-core.exe')
    )
    expect(requests).toHaveLength(2)
    expect(requests[0].method).toBe('system_info')
    expect(requests[0].params).toEqual({})
    expect(requests[1].method).toBe('memory_info')
    expect(requests[1].params).toEqual({ detail: true })
    expect(requests[0].id).not.toBe(requests[1].id)
    // Each line is a complete JSON-lines frame.
    expect(child.stdin.write.mock.calls[0][0].endsWith('\n')).toBe(true)

    // Answer the SECOND request first: routing must follow id, not arrival.
    respond(child, requests[1].id, { ok: true, result: { totalMB: 16384 } })
    respond(child, requests[0].id, { ok: true, result: { os: 'windows' } })
    await expect(p2).resolves.toEqual({ totalMB: 16384 })
    await expect(p1).resolves.toEqual({ os: 'windows' })
  })

  it('rejects ok:false with the protocol code/message and cleans the pending entry', async () => {
    const { child, requests } = armSpawn()
    const p1 = svc.request('kill_process', { pid: 999 })
    respond(child, requests[0].id, {
      ok: false,
      error: { code: 'not_found', message: 'Proceso inexistente' }
    })
    await expect(p1).rejects.toBeInstanceOf(RustCoreError)
    await expect(p1).rejects.toMatchObject({ code: 'not_found', message: 'Proceso inexistente' })

    // The map entry is gone: a late duplicate response is ignored and the next
    // request still works.
    respond(child, requests[0].id, { ok: true, result: 'stale' })
    const p2 = svc.request('ping')
    respond(child, requests[1].id, { ok: true, result: { version: '0.1.0' } })
    await expect(p2).resolves.toEqual({ version: '0.1.0' })
    expect(svc.status().version).toBe('0.1.0')
  })

  it('times out after 15s by default, rejecting and cleaning up', async () => {
    jest.useFakeTimers()
    const { child, requests } = armSpawn()
    const p = svc.request('ping')
    let settled = false
    // Both handlers attached so the derived promise never rejects unhandled.
    void p.then(
      () => {
        settled = true
      },
      () => {
        settled = true
      }
    )
    const caught = p.catch((e: unknown) => e)

    jest.advanceTimersByTime(14_999)
    expect(settled).toBe(false)
    jest.advanceTimersByTime(1)
    const err = (await caught) as RustCoreError
    expect(err).toBeInstanceOf(RustCoreError)
    expect(err.code).toBe('timeout')

    // Late response for the timed-out id must not throw or resolve anything.
    respond(child, requests[0].id, { ok: true, result: 'late' })
    const p2 = svc.request('ping')
    respond(child, requests[1].id, { ok: true, result: 'pong' })
    await expect(p2).resolves.toBe('pong')
  })

  it('gives disk_benchmark a 120s timeout instead of 15s', async () => {
    jest.useFakeTimers()
    armSpawn()
    const p = svc.request('disk_benchmark', { sizeMb: 8 })
    let settled = false
    const caught = p.catch((e: unknown) => {
      settled = true
      return e
    })

    jest.advanceTimersByTime(15_000)
    expect(settled).toBe(false)
    jest.advanceTimersByTime(105_000)
    expect(((await caught) as RustCoreError).code).toBe('timeout')
  })

  it('returns core_missing without spawning when the binary does not exist', async () => {
    mockBinaryExists = false
    const result = await svc.request('system_info')
    expect(result).toEqual({ available: false, error: 'core_missing' })
    expect(spawnMock).not.toHaveBeenCalled()
    const status = svc.status()
    expect(status.available).toBe(false)
    expect(status.error).toBe('core_missing')
    expect(status.path).toBe(
      path.join(mockHome, 'rust', 'nitroflow-core', 'target', 'release', 'nitroflow-core.exe')
    )
  })

  it('falls back to core_missing (no throw) when spawn fails with ENOENT', async () => {
    const { child } = armSpawn()
    const p = svc.request('ping')
    child.emit('error', enoentError())
    await expect(p).resolves.toEqual({ available: false, error: 'core_missing' })
    expect(svc.status().available).toBe(false)
    expect(svc.status().error).toBe('core_missing')
  })

  it('respawns after the child dies and rejects the in-flight request', async () => {
    const first = armSpawn()
    const p1 = svc.request('ping')
    first.child.emit('exit', 1, null)
    await expect(p1).rejects.toMatchObject({ code: 'core_exited' })

    const second = armSpawn()
    const p2 = svc.request('ping')
    expect(spawnMock).toHaveBeenCalledTimes(2)
    respond(second.child, second.requests[0].id, { ok: true, result: 'pong' })
    await expect(p2).resolves.toBe('pong')
  })

  it('logs stderr and never parses it (or garbage stdout) as protocol', async () => {
    const { child, requests } = armSpawn()
    const p = svc.request('ping')
    child.stderr.emit('data', Buffer.from('warn: something happened\n'))
    expect(log.warn).toHaveBeenCalled()
    child.stdout.emit('data', Buffer.from('this is not json\n'))
    // Still pending: neither stderr nor garbage resolved/rejected the request.
    let settled = false
    void p.then(
      () => {
        settled = true
      },
      () => {
        settled = true
      }
    )
    await Promise.resolve()
    expect(settled).toBe(false)
    respond(child, requests[0].id, { ok: true, result: 'pong' })
    await expect(p).resolves.toBe('pong')
  })

  it('resolves the packaged binary under resourcesPath/bin', () => {
    ;(app as unknown as { isPackaged: boolean }).isPackaged = true
    Object.defineProperty(process, 'resourcesPath', {
      value: path.join('C:', 'NitroFlow', 'resources'),
      configurable: true
    })
    const status = svc.status()
    expect(status.path).toBe(
      path.join('C:', 'NitroFlow', 'resources', 'bin', 'nitroflow-core.exe')
    )
  })
})

describe('Rust IPC channels', () => {
  beforeAll(() => {
    mockHome = fs.mkdtempSync(path.join(os.tmpdir(), 'nitroflow-rust-ipc-'))
    mockAppPath = mockHome
    setupIpcHandlers({
      systemMonitor: { getSnapshot: jest.fn() } as unknown as SystemMonitor
    })
    for (const call of (ipcMain.handle as jest.Mock).mock.calls) {
      handlers.set(call[0] as string, call[1] as Handler)
    }
  })

  afterAll(() => {
    rustCore.dispose()
    fs.rmSync(mockHome, { recursive: true, force: true })
  })

  beforeEach(() => {
    jest.clearAllMocks()
    spawnMock.mockReset()
    mockBinaryExists = true
    rustCore.dispose()
  })

  it('registers every rust channel', () => {
    for (const channel of [
      IPC_CHANNELS.RUST_STATUS,
      IPC_CHANNELS.RUST_SYSTEM_INFO,
      IPC_CHANNELS.RUST_MEMORY_INFO,
      IPC_CHANNELS.RUST_PURGE_STANDBY,
      IPC_CHANNELS.RUST_NETWORK_PROBE,
      IPC_CHANNELS.RUST_DISK_BENCHMARK,
      IPC_CHANNELS.RUST_STARTUP_LIST,
      IPC_CHANNELS.RUST_CLEANUP_SCAN
    ]) {
      expect(handlers.has(channel)).toBe(true)
    }
  })

  it('RUST_STATUS reports availability without spawning the sidecar', async () => {
    const status = (await invoke(IPC_CHANNELS.RUST_STATUS)) as { available: boolean; path: string }
    expect(status.available).toBe(true)
    expect(status.path).toContain('nitroflow-core.exe')
    expect(spawnMock).not.toHaveBeenCalled()
  })

  it('purge_standby rejects junk payloads and sends empty params otherwise', async () => {
    expect(await invoke(IPC_CHANNELS.RUST_PURGE_STANDBY, 'junk')).toEqual(INVALID)
    expect(await invoke(IPC_CHANNELS.RUST_PURGE_STANDBY, [1, 2])).toEqual(INVALID)
    expect(spawnMock).not.toHaveBeenCalled()

    const { child, requests } = armSpawn()
    const p = invoke(IPC_CHANNELS.RUST_PURGE_STANDBY) as Promise<unknown>
    expect(requests[0]).toMatchObject({ method: 'purge_standby', params: {} })
    respond(child, requests[0].id, { ok: true, result: { freedMB: 128 } })
    await expect(p).resolves.toEqual({ freedMB: 128 })
  })

  it('network_probe validates the hosts array before touching the sidecar', async () => {
    const badPayloads: unknown[] = [
      undefined,
      {},
      { hosts: '1.1.1.1' },
      { hosts: [] },
      { hosts: [{ host: '1.1.1.1', port: '443' }] },
      { hosts: [{ host: '', port: 443 }] },
      { hosts: [{ host: '1.1.1.1', port: 0 }] },
      { hosts: [{ host: '1.1.1.1', port: 70000 }] },
      { hosts: [{ host: '1.1.1.1', port: 443.5 }] },
      { hosts: ['1.1.1.1'] }
    ]
    for (const payload of badPayloads) {
      expect(await invoke(IPC_CHANNELS.RUST_NETWORK_PROBE, payload)).toEqual(INVALID)
    }
    expect(spawnMock).not.toHaveBeenCalled()

    const { child, requests } = armSpawn()
    const hosts = [{ host: '1.1.1.1', port: 443 }]
    const p = invoke(IPC_CHANNELS.RUST_NETWORK_PROBE, { hosts }) as Promise<unknown>
    expect(requests[0]).toMatchObject({ method: 'network_probe', params: { hosts } })
    respond(child, requests[0].id, { ok: true, result: [{ host: '1.1.1.1', reachable: true }] })
    await expect(p).resolves.toEqual([{ host: '1.1.1.1', reachable: true }])
  })

  it('disk_benchmark validates sizeMb (integer 1..512) and optional path', async () => {
    const badPayloads: unknown[] = [
      undefined,
      {},
      { sizeMb: 0 },
      { sizeMb: 513 },
      { sizeMb: 1.5 },
      { sizeMb: '8' },
      { sizeMb: 8, path: 42 },
      { sizeMb: 8, path: '' }
    ]
    for (const payload of badPayloads) {
      expect(await invoke(IPC_CHANNELS.RUST_DISK_BENCHMARK, payload)).toEqual(INVALID)
    }
    expect(spawnMock).not.toHaveBeenCalled()

    const { child, requests } = armSpawn()
    const p = invoke(IPC_CHANNELS.RUST_DISK_BENCHMARK, { sizeMb: 16 }) as Promise<unknown>
    expect(requests[0]).toMatchObject({ method: 'disk_benchmark', params: { sizeMb: 16 } })
    respond(child, requests[0].id, { ok: true, result: { readMBs: 500 } })
    await expect(p).resolves.toEqual({ readMBs: 500 })

    const p2 = invoke(IPC_CHANNELS.RUST_DISK_BENCHMARK, {
      sizeMb: 512,
      path: 'C:\\temp'
    }) as Promise<unknown>
    expect(requests[1].params).toEqual({ sizeMb: 512, path: 'C:\\temp' })
    respond(child, requests[1].id, { ok: true, result: { writeMBs: 400 } })
    await expect(p2).resolves.toEqual({ writeMBs: 400 })
  })

  it('cleanup_scan accepts an optional path and rejects malformed payloads', async () => {
    expect(await invoke(IPC_CHANNELS.RUST_CLEANUP_SCAN, 'junk')).toEqual(INVALID)
    expect(await invoke(IPC_CHANNELS.RUST_CLEANUP_SCAN, { path: 5 })).toEqual(INVALID)
    expect(spawnMock).not.toHaveBeenCalled()

    const { child, requests } = armSpawn()
    const p = invoke(IPC_CHANNELS.RUST_CLEANUP_SCAN) as Promise<unknown>
    expect(requests[0]).toMatchObject({ method: 'cleanup_scan', params: {} })
    respond(child, requests[0].id, { ok: true, result: { sizeMB: 10 } })
    await expect(p).resolves.toEqual({ sizeMB: 10 })

    const p2 = invoke(IPC_CHANNELS.RUST_CLEANUP_SCAN, { path: 'C:\\temp' }) as Promise<unknown>
    expect(requests[1].params).toEqual({ path: 'C:\\temp' })
    respond(child, requests[1].id, { ok: true, result: { sizeMB: 20 } })
    await expect(p2).resolves.toEqual({ sizeMB: 20 })
  })

  it('routes system_info / memory_info / startup_list and envelopes protocol errors', async () => {
    const { child, requests } = armSpawn()
    const cases: Array<[string, string]> = [
      [IPC_CHANNELS.RUST_SYSTEM_INFO, 'system_info'],
      [IPC_CHANNELS.RUST_MEMORY_INFO, 'memory_info'],
      [IPC_CHANNELS.RUST_STARTUP_LIST, 'startup_list']
    ]
    for (const [channel, method] of cases) {
      const p = invoke(channel) as Promise<unknown>
      const req = requests[requests.length - 1]
      expect(req.method).toBe(method)
      respond(child, req.id, { ok: true, result: { method } })
      await expect(p).resolves.toEqual({ method })
    }

    // ok:false must surface as a safe envelope, never as an IPC rejection.
    const p = invoke(IPC_CHANNELS.RUST_SYSTEM_INFO) as Promise<unknown>
    const req = requests[requests.length - 1]
    respond(child, req.id, { ok: false, error: { code: 'denied', message: 'Acceso denegado' } })
    await expect(p).resolves.toEqual({ available: false, error: 'Acceso denegado' })
  })

  it('passes the core_missing fallback through to the renderer', async () => {
    mockBinaryExists = false
    const result = await invoke(IPC_CHANNELS.RUST_MEMORY_INFO)
    expect(result).toEqual({ available: false, error: 'core_missing' })
    expect(spawnMock).not.toHaveBeenCalled()
  })
})