import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppStore } from '../../../store/app.store'
import type { ProcessInfo } from '../../../../../shared/types'
import { canKillProcess } from './protection'

export interface KillFailure {
  pid: number
  name: string
  error: string
}

export interface KillOutcome {
  /** True when the user dismissed the confirmation dialog: nothing was sent. */
  cancelled: boolean
  killed: number
  /** Processes refused by the protection gate before asking the backend. */
  blocked: number
  failures: KillFailure[]
}

const EMPTY_OUTCOME: KillOutcome = { cancelled: false, killed: 0, blocked: 0, failures: [] }

interface Options {
  /** Refresh interval in ms, or null to only refresh on demand. */
  autoRefreshMs?: number | null
}

/**
 * Live process list shared by ProcessesAdvancedCenter and GamingCenter.
 *
 * Reuses the existing `getProcesses` / `killProcess` IPC actions: no new
 * channels, no invented data. A kill is only reported as done when the backend
 * answers `{ success: true }`, and every batch goes through `requestConfirm`.
 */
export function useProcessList({ autoRefreshMs = null }: Options = {}) {
  const addNotification = useAppStore((state) => state.addNotification)
  const requestConfirm = useAppStore((state) => state.requestConfirm)

  const [processes, setProcesses] = useState<ProcessInfo[]>([])
  const [loading, setLoading] = useState(false)
  const [killing, setKilling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)

  const inFlight = useRef(false)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const refresh = useCallback(async () => {
    // `Get-Process` needs two samples to compute CPU%, so calls are slow:
    // never stack them on top of each other.
    if (inFlight.current) return
    const api = window.electronAPI
    if (!api) {
      setError('La API de Electron no está disponible en esta ventana.')
      return
    }
    inFlight.current = true
    setLoading(true)
    try {
      const result = await api.getProcesses()
      if (!alive.current) return
      if (Array.isArray(result)) {
        setProcesses(result as ProcessInfo[])
        setLastUpdated(Date.now())
        setError(null)
      } else {
        setError('Windows no devolvió una lista de procesos válida.')
      }
    } catch (err) {
      if (alive.current) setError(err instanceof Error ? err.message : String(err))
    } finally {
      inFlight.current = false
      if (alive.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!autoRefreshMs || autoRefreshMs <= 0) return
    const id = setInterval(() => {
      // A hidden window does not need a PowerShell sample every few seconds.
      if (!document.hidden) void refresh()
    }, autoRefreshMs)
    return () => clearInterval(id)
  }, [autoRefreshMs, refresh])

  const kill = useCallback(
    async (targets: ProcessInfo[]): Promise<KillOutcome> => {
      const allowed = targets.filter(canKillProcess)
      const blocked = targets.length - allowed.length
      if (allowed.length === 0) {
        if (targets.length > 0) {
          addNotification({
            type: 'warning',
            message:
              'Ninguno de los procesos seleccionados se puede terminar: Windows los protege.'
          })
        }
        return { ...EMPTY_OUTCOME, blocked }
      }

      const single = allowed.length === 1
      const names = allowed.map((p) => `${p.name} (PID ${p.pid})`).join(', ')
      const confirmed = await requestConfirm({
        title: single ? '¿Terminar proceso?' : `¿Terminar ${allowed.length} procesos?`,
        description: single
          ? `Se terminará "${allowed[0].name}" (PID ${allowed[0].pid}). Los datos no guardados de ese programa podrían perderse.`
          : `Se terminarán: ${names}. Los datos no guardados de esos programas podrían perderse.${
              blocked > 0
                ? ` ${blocked} ${blocked === 1 ? 'proceso protegido queda fuera' : 'procesos protegidos quedan fuera'}.`
                : ''
            }`,
        confirmLabel: single ? 'Terminar' : 'Terminar todos',
        variant: 'danger'
      })
      if (!confirmed) return { ...EMPTY_OUTCOME, cancelled: true, blocked }

      const api = window.electronAPI
      if (!api) {
        addNotification({ type: 'error', message: 'La API de Electron no está disponible.' })
        return { ...EMPTY_OUTCOME, blocked }
      }

      setKilling(true)
      const outcome: KillOutcome = { cancelled: false, killed: 0, blocked, failures: [] }
      try {
        for (const process of allowed) {
          try {
            const result = (await api.killProcess(process.pid)) as
              | { success?: boolean; error?: string }
              | undefined
            if (result?.success === true) {
              outcome.killed += 1
            } else {
              outcome.failures.push({
                pid: process.pid,
                name: process.name,
                error: result?.error ?? 'El sistema no confirmó el cierre'
              })
            }
          } catch (err) {
            outcome.failures.push({
              pid: process.pid,
              name: process.name,
              error: err instanceof Error ? err.message : String(err)
            })
          }
        }
      } finally {
        setKilling(false)
      }

      if (outcome.killed > 0 && outcome.failures.length === 0) {
        addNotification({
          type: 'success',
          message: single
            ? `Proceso "${allowed[0].name}" terminado`
            : `${outcome.killed} procesos terminados`
        })
      } else if (outcome.killed > 0) {
        addNotification({
          type: 'warning',
          message: `${outcome.killed} terminados, ${outcome.failures.length} con error: ${outcome.failures[0].error}`
        })
      } else {
        addNotification({
          type: 'error',
          message: outcome.failures[0]?.error ?? 'No se pudo terminar ningún proceso'
        })
      }

      await refresh()
      return outcome
    },
    [addNotification, requestConfirm, refresh]
  )

  return { processes, loading, killing, error, lastUpdated, refresh, kill }
}