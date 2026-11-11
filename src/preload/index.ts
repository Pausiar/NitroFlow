import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '../shared/types'
import type { RustProbeHost } from '../shared/types'

// Expose a safe subset of electron APIs to the renderer via contextBridge
contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),

  // App info
  getAppVersion: () => ipcRenderer.invoke(IPC_CHANNELS.GET_APP_VERSION),

  // System metrics
  getMetrics: () => ipcRenderer.invoke(IPC_CHANNELS.GET_METRICS),
  onMetricsUpdate: (cb: (metrics: unknown) => void) => {
    const listener = (_: Electron.IpcRendererEvent, data: unknown) => cb(data)
    ipcRenderer.on(IPC_CHANNELS.METRICS_UPDATE, listener)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.METRICS_UPDATE, listener)
  },

  // Processes & services
  getProcesses: () => ipcRenderer.invoke(IPC_CHANNELS.GET_PROCESSES),
  killProcess: (pid: number) => ipcRenderer.invoke(IPC_CHANNELS.KILL_PROCESS, pid),
  getServices: () => ipcRenderer.invoke(IPC_CHANNELS.GET_SERVICES),
  setService: (name: string, action: 'start' | 'stop' | 'disable') =>
    ipcRenderer.invoke(IPC_CHANNELS.SET_SERVICE, { name, action }),

  // Startup
  getStartup: () => ipcRenderer.invoke(IPC_CHANNELS.GET_STARTUP),
  toggleStartup: (id: string, enabled: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.TOGGLE_STARTUP, { id, enabled }),

  // Cleanup
  scanCleanup: () => ipcRenderer.invoke(IPC_CHANNELS.SCAN_CLEANUP),
  runCleanup: (categoryIds: string[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.RUN_CLEANUP, categoryIds),

  // Registry
  scanRegistry: () => ipcRenderer.invoke(IPC_CHANNELS.SCAN_REGISTRY),
  cleanRegistry: (entryIds: string[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLEAN_REGISTRY, entryIds),

  // AI
  aiChat: (messages: unknown[], systemContext: unknown) =>
    ipcRenderer.invoke(IPC_CHANNELS.AI_CHAT, { messages, systemContext }),
  aiAnalyze: (systemContext: unknown) =>
    ipcRenderer.invoke(IPC_CHANNELS.AI_ANALYZE, systemContext),
  analyzeProcesses: (processes: unknown[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.ANALYZE_PROCESSES, processes),
  listAIModels: () => ipcRenderer.invoke(IPC_CHANNELS.AI_LIST_MODELS),

  // Optimizer
  getOptimizerStatus: () => ipcRenderer.invoke(IPC_CHANNELS.OPTIMIZER_GET_STATUS),
  setOptimizerMode: (mode: string) => ipcRenderer.invoke(IPC_CHANNELS.OPTIMIZER_SET_MODE, mode),

  // Automatic optimization
  getAutoOptimizeStatus: () => ipcRenderer.invoke(IPC_CHANNELS.AUTO_OPTIMIZE_GET_STATUS),
  runAutoOptimize: () => ipcRenderer.invoke(IPC_CHANNELS.AUTO_OPTIMIZE_RUN_NOW),

  // Professional optimization
  scanProOptimizer: () => ipcRenderer.invoke(IPC_CHANNELS.PRO_OPTIMIZE_SCAN),
  applyProOptimizer: (ids: string[]) => ipcRenderer.invoke(IPC_CHANNELS.PRO_OPTIMIZE_APPLY, ids),
  revertProOptimizer: (ids: string[]) => ipcRenderer.invoke(IPC_CHANNELS.PRO_OPTIMIZE_REVERT, ids),

  // In-app updates
  getUpdateStatus: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_GET_STATUS),
  checkForUpdates: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_CHECK),
  installUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_INSTALL),
  onUpdateStatus: (cb: (status: unknown) => void) => {
    const listener = (_: Electron.IpcRendererEvent, data: unknown) => cb(data)
    ipcRenderer.on(IPC_CHANNELS.UPDATE_STATUS, listener)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.UPDATE_STATUS, listener)
  },

  // History
  getHistory: () => ipcRenderer.invoke(IPC_CHANNELS.GET_HISTORY),
  undoAction: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.UNDO_ACTION, id),

  // Settings
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.GET_SETTINGS),
  saveSettings: (settings: unknown) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVE_SETTINGS, settings),

  // Auth / licensing
  verifyLicense: (token: string) => ipcRenderer.invoke(IPC_CHANNELS.VERIFY_LICENSE, token),
  logoutLicense: () => ipcRenderer.invoke(IPC_CHANNELS.LOGOUT_LICENSE),

  // Events
  onActionComplete: (cb: (action: unknown) => void) => {
    const listener = (_: Electron.IpcRendererEvent, data: unknown) => cb(data)
    ipcRenderer.on(IPC_CHANNELS.ACTION_COMPLETE, listener)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.ACTION_COMPLETE, listener)
  },

  onNotification: (cb: (notification: unknown) => void) => {
    const listener = (_: Electron.IpcRendererEvent, data: unknown) => cb(data)
    ipcRenderer.on(IPC_CHANNELS.NOTIFICATION, listener)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.NOTIFICATION, listener)
  },

  // Rust core sidecar (nitroflow-core): progressive backend migration.
  rust: {
    status: () => ipcRenderer.invoke(IPC_CHANNELS.RUST_STATUS),
    systemInfo: () => ipcRenderer.invoke(IPC_CHANNELS.RUST_SYSTEM_INFO),
    memoryInfo: () => ipcRenderer.invoke(IPC_CHANNELS.RUST_MEMORY_INFO),
    purgeStandby: () => ipcRenderer.invoke(IPC_CHANNELS.RUST_PURGE_STANDBY),
    networkProbe: (hosts: RustProbeHost[]) =>
      ipcRenderer.invoke(IPC_CHANNELS.RUST_NETWORK_PROBE, { hosts }),
    diskBenchmark: (sizeMb: number, path?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.RUST_DISK_BENCHMARK, { sizeMb, path }),
    startupList: () => ipcRenderer.invoke(IPC_CHANNELS.RUST_STARTUP_LIST),
    cleanupScan: (path?: string) => ipcRenderer.invoke(IPC_CHANNELS.RUST_CLEANUP_SCAN, { path })
  }
})
