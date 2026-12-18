import { useEffect } from 'react'
import { useAppStore } from '../store/app.store'
import type {
  UpdateStatus,
  RustResult,
  RustSystemInfo,
  RustMemoryInfo,
  RustPurgeStandby,
  RustNetworkProbe,
  RustDiskBenchmark,
  RustStartupEntry,
  RustCleanupCategory,
  RustProbeHost
} from '../../../shared/types'
import { Layout } from './Layout/Layout'
import { Dashboard } from './Dashboard/Dashboard'
import { CleanupSection } from './Cleanup/CleanupSection'
import { Processes } from './Processes/Processes'
import { Startup } from './Startup/Startup'
import { AIChat } from './AI/AIChat'
import { OptimizerSection } from './Optimizer/OptimizerSection'
import { Settings } from './Settings/Settings'
import { History } from './Layout/History'
import { GamingCenter } from './Centers/Gaming'
import { WindowsTweaksCenter } from './Centers/WindowsTweaks'
import { ProcessesAdvancedCenter } from './Centers/ProcessesAdvanced'
import { HardwareCenter } from './Centers/Hardware'
import { MemoryCenter } from './Centers/Memory'
import { NetworkCenter } from './Centers/Network'
import { BenchmarkCenter } from './Centers/Benchmark'
import { LatencyCenter } from './Centers/Latency'
import { NotificationStack } from './Layout/NotificationStack'
import { ConfirmDialog } from './Layout/ConfirmDialog'

declare global {
  interface Window {
    electronAPI: {
      minimize: () => void
      maximize: () => void
      close: () => void
      getAppVersion: () => Promise<unknown>
      getMetrics: () => Promise<unknown>
      onMetricsUpdate: (cb: (m: unknown) => void) => () => void
      getProcesses: () => Promise<unknown>
      killProcess: (pid: number) => Promise<unknown>
      getServices: () => Promise<unknown>
      setService: (name: string, action: string) => Promise<unknown>
      getStartup: () => Promise<unknown>
      toggleStartup: (id: string, enabled: boolean) => Promise<unknown>
      scanCleanup: () => Promise<unknown>
      runCleanup: (ids: string[]) => Promise<unknown>
      scanRegistry: () => Promise<unknown>
      cleanRegistry: (ids: string[]) => Promise<unknown>
      aiChat: (messages: unknown[], context: unknown) => Promise<unknown>
      aiAnalyze: (context: unknown) => Promise<unknown>
      analyzeProcesses: (processes: unknown[]) => Promise<unknown>
      listAIModels: () => Promise<unknown>
      getOptimizerStatus: () => Promise<unknown>
      setOptimizerMode: (mode: string) => Promise<unknown>
      getAutoOptimizeStatus: () => Promise<unknown>
      runAutoOptimize: () => Promise<unknown>
      scanProOptimizer: () => Promise<unknown>
      applyProOptimizer: (ids: string[]) => Promise<unknown>
      revertProOptimizer: (ids: string[]) => Promise<unknown>
      getUpdateStatus: () => Promise<unknown>
      checkForUpdates: () => Promise<unknown>
      installUpdate: () => Promise<unknown>
      onUpdateStatus: (cb: (s: unknown) => void) => () => void
      getHistory: () => Promise<unknown>
      undoAction: (id: string) => Promise<unknown>
      getSettings: () => Promise<unknown>
      saveSettings: (s: unknown) => Promise<unknown>
      verifyLicense: (token: string) => Promise<unknown>
      logoutLicense: () => Promise<unknown>
      onActionComplete: (cb: (a: unknown) => void) => () => void
      onNotification: (cb: (n: unknown) => void) => () => void
      rust: {
        status: () => Promise<{
          available: boolean
          version: string | null
          path: string
          error?: string
        }>
        systemInfo: () => Promise<RustResult<RustSystemInfo>>
        memoryInfo: () => Promise<RustResult<RustMemoryInfo>>
        purgeStandby: () => Promise<RustResult<RustPurgeStandby>>
        networkProbe: (hosts: RustProbeHost[]) => Promise<RustResult<RustNetworkProbe[]>>
        diskBenchmark: (sizeMb: number, path?: string) => Promise<RustResult<RustDiskBenchmark>>
        startupList: () => Promise<RustResult<RustStartupEntry[]>>
        cleanupScan: (path?: string) => Promise<RustResult<RustCleanupCategory[]>>
      }
    }
  }
}

export function App() {
  const { currentPage, setMetrics, setSettings, addNotification, setActionHistory } = useAppStore()

  useEffect(() => {
    // Load initial settings
    window.electronAPI?.getSettings().then((s) => {
      if (s) setSettings(s as never)
    })

    // Subscribe to live metrics
    const unsubMetrics = window.electronAPI?.onMetricsUpdate((m) => {
      setMetrics(m as never)
    })

    // Subscribe to notifications from main process
    const unsubNotify = window.electronAPI?.onNotification((n) => {
      if (useAppStore.getState().settings.notifications === false) return
      const notif = n as { type: 'success' | 'error' | 'warning' | 'info'; message: string }
      addNotification(notif)
    })

    // Subscribe to action complete events
    const unsubAction = window.electronAPI?.onActionComplete(() => {
      window.electronAPI?.getHistory().then((h) => {
        if (Array.isArray(h)) setActionHistory(h as never)
      })
    })

    // Announce a downloaded update even if the user is not on Ajustes.
    const unsubUpdate = window.electronAPI?.onUpdateStatus((s) => {
      const status = s as UpdateStatus
      if (status.state === 'downloaded' && useAppStore.getState().settings.notifications !== false) {
        addNotification({
          type: 'success',
          message: status.availableVersion
            ? `Actualización ${status.availableVersion} lista. Reinicia para instalarla.`
            : 'Actualización lista. Reinicia para instalarla.'
        })
      }
    })

    return () => {
      unsubMetrics?.()
      unsubNotify?.()
      unsubAction?.()
      unsubUpdate?.()
    }
  }, [])

  return (
    <Layout>
      <NotificationStack />
      <ConfirmDialog />
      {currentPage === 'dashboard' && <Dashboard />}
      {currentPage === 'cleanup' && <CleanupSection />}
      {currentPage === 'processes' && <Processes />}
      {currentPage === 'startup' && <Startup />}
      {currentPage === 'ai' && <AIChat />}
      {currentPage === 'optimizer' && <OptimizerSection />}
      {currentPage === 'settings' && <Settings />}
      {currentPage === 'history' && <History />}
      {currentPage === 'gaming' && <GamingCenter />}
      {currentPage === 'tweaks' && <WindowsTweaksCenter />}
      {currentPage === 'processes-pro' && <ProcessesAdvancedCenter />}
      {currentPage === 'hardware' && <HardwareCenter />}
      {currentPage === 'memory' && <MemoryCenter />}
      {currentPage === 'network' && <NetworkCenter />}
      {currentPage === 'benchmark' && <BenchmarkCenter />}
      {currentPage === 'latency' && <LatencyCenter />}
    </Layout>
  )
}
