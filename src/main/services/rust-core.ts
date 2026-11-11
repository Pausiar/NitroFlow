import { spawn } from 'child_process'
import type { ChildProcess } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { app } from 'electron'
import log from 'electron-log'

// ─────────────────────────────────────────────
// Rust core sidecar client (nitroflow-core)
//
// Progressive backend migration: the Rust binary speaks JSON-lines over
// stdin/stdout. Request:  {"id":n,"method":m,"params":{}}
// Response: {"id":n,"ok":true,"result":...} or
//           {"id":n,"ok":false,"error":{"code","message"}}
// The child is spawned lazily on the first request and respawned if it dies.
// ─────────────────────────────────────────────

export const RUST_METHODS = [
  'ping',
  'system_info',
  'processes',
  'kill_process',
  'memory_info',
  'purge_standby',
  'network_probe',
  'disk_benchmark',
  'startup_list',
  'cleanup_scan'
] as const

export type RustMethod = (typeof RUST_METHODS)[number]

export interface RustCoreStatus {
  available: boolean
  version: string | null
  path: string
  error?: string
}

/** Returned (never thrown) when the sidecar binary is missing or cannot start. */
export interface RustCoreUnavailable {
  available: false
  error: string
}

/** Protocol / lifecycle failure. `code` is machine readable (e.g. "timeout"). */
export class RustCoreError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message)
    this.name = 'RustCoreError'
  }
}

const DEFAULT_TIMEOUT_MS = 15_000
/** The disk benchmark writes and reads a real file; it needs a much longer leash. */
const METHOD_TIMEOUT_MS: Partial<Record<RustMethod, number>> = {
  disk_benchmark: 120_000
}
/** A sidecar that never emits a newline must not grow the buffer forever. */
const MAX_STDOUT_BUFFER = 1_000_000

interface PendingRequest {
  method: RustMethod
  resolve: (value: unknown) => void
  reject: (err: RustCoreError) => void
  timer: ReturnType<typeof setTimeout>
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

export class RustCoreService {
  private child: ChildProcess | null = null
  private pending = new Map<number, PendingRequest>()
  private nextId = 1
  private stdoutBuffer = ''
  /** Cached from the first result that carries a `version` string (ping / system_info). */
  private version: string | null = null
  /** Last spawn failure, surfaced by status() until the next attempt. */
  private spawnError: string | null = null

  constructor() {
    // Never leave an orphan sidecar behind when the app quits.
    app.on('before-quit', () => this.dispose())
  }

  /** Where the sidecar lives: packaged next to the resources, dev in the cargo target dir. */
  private binaryPath(): string {
    return app.isPackaged
      ? path.join(process.resourcesPath, 'bin', 'nitroflow-core.exe')
      : path.join(app.getAppPath(), 'rust', 'nitroflow-core', 'target', 'release', 'nitroflow-core.exe')
  }

  private binaryExists(bin: string): boolean {
    try {
      return fs.existsSync(bin)
    } catch {
      return false
    }
  }

  /** Cheap, side-effect free availability report for the renderer. */
  status(): RustCoreStatus {
    const bin = this.binaryPath()
    if (!this.binaryExists(bin)) {
      return { available: false, version: null, path: bin, error: 'core_missing' }
    }
    if (this.spawnError) {
      return { available: false, version: null, path: bin, error: this.spawnError }
    }
    return { available: true, version: this.version, path: bin }
  }

  /**
   * Calls a sidecar method. Resolves with the protocol `result` on success.
   * When the core is missing / cannot start it resolves with
   * `{available:false,error:"core_missing"}` instead of throwing, so IPC never
   * sees an exception for the common "Rust not built yet" case.
   * Protocol errors (`ok:false`), timeouts and unexpected child death reject
   * with a {@link RustCoreError}.
   */
  async request(method: RustMethod, params: Record<string, unknown> = {}): Promise<unknown> {
    try {
      return await this.send(method, params)
    } catch (err) {
      if (err instanceof RustCoreError && err.code === 'core_missing') {
        const unavailable: RustCoreUnavailable = { available: false, error: 'core_missing' }
        return unavailable
      }
      throw err
    }
  }

  /** Kills the child and rejects everything in flight (app quit / tests). */
  dispose(): void {
    const child = this.child
    this.child = null
    this.stdoutBuffer = ''
    this.failAllPending(new RustCoreError('El núcleo Rust se cerró', 'core_disposed'))
    if (child) {
      try {
        child.kill()
      } catch {
        // Already dead.
      }
    }
  }

  // ── Internals ────────────────────────────────────

  private send(method: RustMethod, params: Record<string, unknown>): Promise<unknown> {
    const child = this.ensureChild()
    const stdin = child?.stdin
    if (!child || !stdin) {
      return Promise.reject(new RustCoreError('core_missing', 'core_missing'))
    }
    const id = this.nextId++
    return new Promise<unknown>((resolve, reject) => {
      const timeoutMs = METHOD_TIMEOUT_MS[method] ?? DEFAULT_TIMEOUT_MS
      const timer = setTimeout(() => {
        // Reject and clean up; a late response for this id is ignored.
        this.pending.delete(id)
        reject(new RustCoreError(`Timeout (${timeoutMs} ms) en ${method}`, 'timeout'))
      }, timeoutMs)
      this.pending.set(id, { method, resolve, reject, timer })
      try {
        stdin.write(JSON.stringify({ id, method, params }) + '\n')
      } catch (err) {
        clearTimeout(timer)
        this.pending.delete(id)
        log.error('[rust-core] stdin write failed:', err)
        reject(new RustCoreError('No se pudo escribir al núcleo Rust', 'core_write_failed'))
      }
    })
  }

  /** Lazy spawn: the binary is only started when something actually asks for it. */
  private ensureChild(): ChildProcess | null {
    if (this.child) return this.child
    const bin = this.binaryPath()
    if (!this.binaryExists(bin)) {
      this.spawnError = 'core_missing'
      return null
    }
    this.spawnError = null
    let child: ChildProcess
    try {
      child = spawn(bin, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    } catch (err) {
      this.spawnError = 'core_missing'
      log.error('[rust-core] spawn failed:', err)
      return null
    }
    this.child = child
    this.stdoutBuffer = ''

    child.stdout?.on('data', (chunk: Buffer | string) => this.onStdout(chunk))
    // stderr is diagnostics only: it must never be parsed as protocol output.
    child.stderr?.on('data', (chunk: Buffer | string) => {
      const text = chunk.toString().trim()
      if (text) log.warn('[rust-core] stderr:', text)
    })
    child.on('error', (err) => this.onChildFailure(child, err))
    child.on('exit', (code, signal) => this.onChildFailure(child, null, code, signal))
    // The sidecar must not keep the app alive on its own.
    child.unref()
    return child
  }

  private onStdout(chunk: Buffer | string): void {
    this.stdoutBuffer += chunk.toString()
    let newline: number
    while ((newline = this.stdoutBuffer.indexOf('\n')) >= 0) {
      const line = this.stdoutBuffer.slice(0, newline).trim()
      this.stdoutBuffer = this.stdoutBuffer.slice(newline + 1)
      if (line) this.handleLine(line)
    }
    if (this.stdoutBuffer.length > MAX_STDOUT_BUFFER) {
      log.warn('[rust-core] discarding oversized stdout buffer without newline')
      this.stdoutBuffer = ''
    }
  }

  private handleLine(line: string): void {
    let msg: unknown
    try {
      msg = JSON.parse(line)
    } catch {
      log.warn('[rust-core] ignoring non-JSON stdout line')
      return
    }
    if (!isRecord(msg) || typeof msg.id !== 'number') return
    const pending = this.pending.get(msg.id)
    if (!pending) return // unknown id or late response after a timeout
    this.pending.delete(msg.id)
    clearTimeout(pending.timer)

    if (msg.ok === true) {
      if (isRecord(msg.result) && typeof msg.result.version === 'string') {
        this.version = msg.result.version
      }
      pending.resolve(msg.result)
      return
    }
    const error = isRecord(msg.error) ? msg.error : {}
    const code = typeof error.code === 'string' ? error.code : 'core_error'
    const message = typeof error.message === 'string' ? error.message : 'Error del núcleo Rust'
    pending.reject(new RustCoreError(message, code))
  }

  /**
   * The child died (spawn ENOENT, crash, exit). Reject everything in flight and
   * drop the reference so the next request respawns. Stale events from a
   * previous child are ignored once a new one has been spawned.
   */
  private onChildFailure(
    child: ChildProcess,
    err: Error | null,
    code?: number | null,
    signal?: string | null
  ): void {
    if (this.child !== child) return
    this.child = null
    this.stdoutBuffer = ''
    const enoent = (err as NodeJS.ErrnoException | null)?.code === 'ENOENT'
    if (err) {
      this.spawnError = enoent ? 'core_missing' : err.message
      log.error('[rust-core] child error:', err)
    } else {
      log.warn(`[rust-core] child exited (code=${code}, signal=${signal})`)
    }
    this.failAllPending(
      enoent
        ? new RustCoreError('core_missing', 'core_missing')
        : new RustCoreError('El núcleo Rust se cerró inesperadamente', 'core_exited')
    )
    try {
      child.kill()
    } catch {
      // Already dead.
    }
  }

  private failAllPending(err: RustCoreError): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(err)
    }
    this.pending.clear()
  }
}

/** Singleton used by the IPC layer. */
export const rustCore = new RustCoreService()