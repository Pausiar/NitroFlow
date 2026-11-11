import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppStore } from '../../../store/app.store'
import { isUnavailable } from '../../../lib/rust'
import { formatBytes } from '../../../lib/format'
import type { RustMemoryInfo } from '../../../../../shared/types'

/** Muestra real de una lectura; null significa «Windows no lo expone». */
export interface MemorySample {
  at: number
  totalBytes: number
  availableBytes: number
  standbyBytes: number | null
}

export interface PurgeRecord {
  id: string
  at: number
  automatic: boolean
  ok: boolean
  beforeBytes: number | null
  afterBytes: number | null
  freedBytes: number | null
  verifiedStandbyBytes: number | null
  message: string
}

export interface MemoryConfig {
  polling: boolean
  intervalMs: number
  autoPurge: boolean
  thresholdMB: number
}

export const MEMORY_INTERVALS = [1000, 2000, 5000, 10000] as const
/** Mínimo entre dos vaciados automáticos, para no vaciar la caché en bucle. */
export const AUTO_COOLDOWN_MS = 60_000
export const MIN_THRESHOLD_MB = 64
export const MAX_THRESHOLD_MB = 1_048_576
/** Tras estos fallos seguidos el vaciado automático se desactiva solo. */
export const MAX_AUTO_FAILURES = 3
const MAX_SAMPLES = 90
const MAX_LOG = 12
const STORAGE_KEY = 'nitroflow.centers.memory.v1'

const DEFAULT_CONFIG: MemoryConfig = {
  polling: true,
  intervalMs: 2000,
  autoPurge: false,
  thresholdMB: 1024
}

function num(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function loadConfig(): MemoryConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_CONFIG
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_CONFIG
    const value = parsed as Partial<MemoryConfig>
    const interval = num(value.intervalMs)
    const threshold = num(value.thresholdMB)
    return {
      polling: typeof value.polling === 'boolean' ? value.polling : DEFAULT_CONFIG.polling,
      intervalMs:
        interval !== null && (MEMORY_INTERVALS as readonly number[]).includes(interval)
          ? interval
          : DEFAULT_CONFIG.intervalMs,
      autoPurge: typeof value.autoPurge === 'boolean' ? value.autoPurge : false,
      thresholdMB:
        threshold !== null && threshold >= MIN_THRESHOLD_MB && threshold <= MAX_THRESHOLD_MB
          ? Math.round(threshold)
          : DEFAULT_CONFIG.thresholdMB
    }
  } catch {
    return DEFAULT_CONFIG
  }
}

function saveConfig(config: MemoryConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
  } catch {
    // Sin almacenamiento disponible: la configuración sigue viva en memoria.
  }
}

export function describeCoreError(error: string): string {
  if (error === 'core_missing') {
    return 'No se encontró el binario del núcleo (nitroflow-core.exe). Compílalo con «npm run build:rust» o reinstala NitroFlow. [core_missing]'
  }
  return error
}

interface UseMemoryMonitor {
  info: RustMemoryInfo | null
  error: string | null
  loading: boolean
  readAt: number | null
  samples: MemorySample[]
  purging: boolean
  purgeError: string | null
  log: PurgeRecord[]
  lastPurgeAt: number | null
  autoError: string | null
  config: MemoryConfig
  refresh: () => Promise<RustMemoryInfo | null>
  purge: (automatic: boolean) => Promise<void>
  setPolling: (value: boolean) => void
  setIntervalMs: (value: number) => void
  setAutoPurge: (value: boolean) => void
  setThresholdMB: (value: number) => void
  clearSamples: () => void
}

/**
 * Lectura de memoria, sondeo local y vaciado de standby.
 *
 * Todo el estado vive en el renderer: el intervalo es un setInterval local que
 * se limpia al desactivarlo o al desmontar la vista. El vaciado automático usa
 * exactamente el mismo contrato (`rust.purgeStandby`) que el manual, con un
 * enfriamiento fijo y desactivación honesta tras errores repetidos.
 */
export function useMemoryMonitor(): UseMemoryMonitor {
  const addNotification = useAppStore((state) => state.addNotification)

  const [config, setConfig] = useState<MemoryConfig>(loadConfig)
  const [info, setInfo] = useState<RustMemoryInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [readAt, setReadAt] = useState<number | null>(null)
  const [samples, setSamples] = useState<MemorySample[]>([])
  const [purging, setPurging] = useState(false)
  const [purgeError, setPurgeError] = useState<string | null>(null)
  const [log, setLog] = useState<PurgeRecord[]>([])
  const [lastPurgeAt, setLastPurgeAt] = useState<number | null>(null)
  const [autoError, setAutoError] = useState<string | null>(null)

  const alive = useRef(true)
  const configRef = useRef(config)
  const readBusy = useRef(false)
  const purgeBusy = useRef(false)
  const failures = useRef(0)
  const lastAutoAt = useRef(0)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    configRef.current = config
    saveConfig(config)
  }, [config])

  const refresh = useCallback(async (): Promise<RustMemoryInfo | null> => {
    const api = window.electronAPI?.rust
    if (!api) {
      if (alive.current) {
        setInfo(null)
        setError('La API de Electron no está disponible en esta ventana.')
      }
      return null
    }
    // Una lectura en vuelo ya vale: no se apilan peticiones al sidecar.
    if (readBusy.current) return null
    readBusy.current = true
    if (alive.current) setLoading(true)
    try {
      const result = await api.memoryInfo()
      if (!alive.current) return null
      if (isUnavailable(result)) {
        setInfo(null)
        setError(result.error)
        return null
      }
      const at = Date.now()
      const snapshot: RustMemoryInfo = {
        totalBytes: result.totalBytes,
        availableBytes: result.availableBytes,
        standbyBytes: num(result.standbyBytes),
        modifiedBytes: num(result.modifiedBytes),
        commitBytes: num(result.commitBytes)
      }
      setInfo(snapshot)
      setError(null)
      setReadAt(at)
      setSamples((prev) =>
        [
          ...prev,
          {
            at,
            totalBytes: snapshot.totalBytes,
            availableBytes: snapshot.availableBytes,
            standbyBytes: snapshot.standbyBytes
          }
        ].slice(-MAX_SAMPLES)
      )
      return snapshot
    } catch (err) {
      if (alive.current) {
        setInfo(null)
        setError(err instanceof Error ? err.message : String(err))
      }
      return null
    } finally {
      readBusy.current = false
      if (alive.current) setLoading(false)
    }
  }, [])

  const pushLog = useCallback((record: PurgeRecord) => {
    setLog((prev) => [record, ...prev].slice(0, MAX_LOG))
    setLastPurgeAt(record.at)
  }, [])

  const purge = useCallback(
    async (automatic: boolean): Promise<void> => {
      if (purgeBusy.current) return
      const api = window.electronAPI?.rust
      purgeBusy.current = true
      if (alive.current) {
        setPurging(true)
        setPurgeError(null)
      }
      const at = Date.now()
      const id = `${at}-${Math.random().toString(36).slice(2, 8)}`

      const fail = (message: string): void => {
        pushLog({
          id,
          at,
          automatic,
          ok: false,
          beforeBytes: null,
          afterBytes: null,
          freedBytes: null,
          verifiedStandbyBytes: null,
          message
        })
        setPurgeError(message)
        addNotification({
          type: 'error',
          message: `No se pudo vaciar la caché standby: ${message}`
        })
        failures.current += 1
        if (automatic && failures.current >= MAX_AUTO_FAILURES) {
          setConfig((prev) => ({ ...prev, autoPurge: false }))
          setAutoError(message)
          addNotification({
            type: 'warning',
            message: `Vaciado automático desactivado tras ${MAX_AUTO_FAILURES} errores seguidos. Revisa los privilegios de administrador.`
          })
        }
      }

      try {
        if (!api) throw new Error('La API de Electron no está disponible en esta ventana.')
        const result = await api.purgeStandby()
        if (!alive.current) return
        if (isUnavailable(result)) {
          fail(describeCoreError(result.error))
          return
        }

        const before = num(result.beforeBytes)
        const after = num(result.afterBytes)
        const freed = before !== null && after !== null ? before - after : null
        // Verificación: una lectura nueva, no el número que devolvió el vaciado.
        const verified = await refresh()
        const verifiedStandby = verified ? num(verified.standbyBytes) : null
        const ok = result.purged === true
        const reduced = freed !== null && freed > 0
        const message = !ok
          ? 'El núcleo informó de que no se vació la lista standby.'
          : reduced
            ? `Caché standby vaciada: ${formatBytes(freed)} menos en la lista de espera.`
            : 'El núcleo confirmó el vaciado, pero Windows no reporta una reducción de standby.'

        pushLog({
          id,
          at,
          automatic,
          ok,
          beforeBytes: before,
          afterBytes: after,
          freedBytes: freed,
          verifiedStandbyBytes: verifiedStandby,
          message
        })
        setPurgeError(ok ? null : message)
        failures.current = 0
        setAutoError(null)
        addNotification({ type: ok ? (reduced ? 'success' : 'warning') : 'warning', message })
      } catch (err) {
        if (!alive.current) return
        fail(err instanceof Error ? err.message : String(err))
      } finally {
        purgeBusy.current = false
        lastAutoAt.current = Date.now()
        if (alive.current) setPurging(false)
      }
    },
    [addNotification, pushLog, refresh]
  )

  const tick = useCallback(async (): Promise<void> => {
    const snapshot = await refresh()
    const current = configRef.current
    if (!snapshot || !current.polling || !current.autoPurge) return
    if (purgeBusy.current) return
    if (Date.now() - lastAutoAt.current < AUTO_COOLDOWN_MS) return
    const available = num(snapshot.availableBytes)
    if (available === null) return
    if (available >= current.thresholdMB * 1024 * 1024) return
    await purge(true)
  }, [purge, refresh])

  // Sondeo local: se limpia al desactivarlo, al cambiar el intervalo y al salir.
  useEffect(() => {
    if (!config.polling) return
    const timer = setInterval(() => {
      void tick()
    }, config.intervalMs)
    return () => clearInterval(timer)
  }, [config.polling, config.intervalMs, tick])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const setPolling = useCallback((value: boolean) => {
    setConfig((prev) => ({ ...prev, polling: value }))
  }, [])

  const setIntervalMs = useCallback((value: number) => {
    if (!(MEMORY_INTERVALS as readonly number[]).includes(value)) return
    setConfig((prev) => ({ ...prev, intervalMs: value }))
  }, [])

  const setAutoPurge = useCallback((value: boolean) => {
    if (value) setAutoError(null)
    // El vaciado automático necesita lecturas periódicas: sin sondeo no hay umbral que comprobar.
    setConfig((prev) => ({ ...prev, autoPurge: value, polling: value ? true : prev.polling }))
  }, [])

  const setThresholdMB = useCallback((value: number) => {
    if (!Number.isFinite(value)) return
    const rounded = Math.round(value)
    if (rounded < MIN_THRESHOLD_MB || rounded > MAX_THRESHOLD_MB) return
    setConfig((prev) => ({ ...prev, thresholdMB: rounded }))
  }, [])

  const clearSamples = useCallback(() => setSamples([]), [])

  return {
    info,
    error,
    loading,
    readAt,
    samples,
    purging,
    purgeError,
    log,
    lastPurgeAt,
    autoError,
    config,
    refresh,
    purge,
    setPolling,
    setIntervalMs,
    setAutoPurge,
    setThresholdMB,
    clearSamples
  }
}
