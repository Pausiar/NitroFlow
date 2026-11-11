// ─────────────────────────────────────────────
// Shared Types for NitroFlow
// ─────────────────────────────────────────────

export interface SystemMetrics {
  cpu: CpuMetrics
  ram: RamMetrics
  disk: DiskMetrics[]
  network: NetworkMetrics
  temperatures: TemperatureMetrics[]
  timestamp: number
}

export interface CpuMetrics {
  usagePercent: number
  coreCount: number
  logicalCount: number
  speed: number
  model: string
  history: number[]
}

export interface RamMetrics {
  totalMB: number
  usedMB: number
  freeMB: number
  usagePercent: number
  history: number[]
}

export interface DiskMetrics {
  drive: string
  label: string
  totalGB: number
  usedGB: number
  freeGB: number
  usagePercent: number
  readSpeedMBs: number
  writeSpeedMBs: number
}

export interface NetworkMetrics {
  uploadKBs: number
  downloadKBs: number
  adapter: string
  /** False when Windows exposes no usable interface counters, so the UI must not render zeros as live traffic. */
  available: boolean
}

export interface TemperatureMetrics {
  name: string
  temperatureCelsius: number
}

// ─── Processes ──────────────────────────────
export interface ProcessInfo {
  pid: number
  name: string
  cpuPercent: number
  ramMB: number
  status: string
  path: string
  description: string
  canTerminate: boolean
}

// ─── Services ───────────────────────────────
export interface ServiceInfo {
  name: string
  displayName: string
  status: 'Running' | 'Stopped' | 'Paused' | 'StartPending' | 'StopPending'
  startType: 'Auto' | 'Manual' | 'Disabled' | 'AutoDelayed'
  description: string
  canOptimize: boolean
}

// ─── Startup ────────────────────────────────
export interface StartupEntry {
  id: string
  name: string
  command: string
  publisher: string
  location: 'HKCU' | 'HKLM' | 'TaskFolder' | 'Startup'
  enabled: boolean
  impact: 'High' | 'Medium' | 'Low' | 'Unknown'
  description: string
}

// ─── Cleanup ────────────────────────────────
export interface CleanupCategory {
  id: string
  name: string
  description: string
  paths: string[]
  sizeMB: number
  fileCount: number
  safe: boolean
}

export interface CleanupResult {
  categoryId: string
  freedMB: number
  deletedFiles: number
  errors: string[]
  success: boolean
  /** True when the category could not be fully cleaned due to missing admin rights. */
  requiresAdmin?: boolean
  /** True when the category had nothing to clean (not an error). */
  empty?: boolean
}

// ─── Registry ───────────────────────────────
export interface RegistryEntry {
  id: string
  key: string
  value: string
  type: string
  reason: string
  severity: 'High' | 'Medium' | 'Low'
  safe: boolean
}

export interface RegistryCleanResult {
  fixed: number
  backed_up: boolean
  errors: string[]
}

// ─── AI ─────────────────────────────────────
export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: number
}

export interface AIRequest {
  messages: ChatMessage[]
  systemContext: SystemContext
}

export interface SystemContext {
  metrics: SystemMetrics | null
  recentActions: ActionHistory[]
  topProcesses: ProcessInfo[]
  issues: string[]
}

// ─── Action History ──────────────────────────
export interface ActionHistory {
  id: string
  timestamp: number
  type: ActionType
  description: string
  details: string
  reversible: boolean
  undone: boolean
  /** Registry backups: a folder of .reg files (or a single legacy .reg file). */
  backupPath?: string
  /** What to execute to revert this action (startup / service / optimizer). */
  undo?: UndoPayload
}

/** A registry value as it was before an optimization, so undo restores it exactly. */
export interface RegistryValueSnapshot {
  key: string
  name: string
  existed: boolean
  value: number | string | null
  type: 'DWord' | 'String' | null
}

/** Pre-optimization state of everything the performance modes touch. */
export interface OptimizerSnapshot {
  powerPlan: string | null
  values: RegistryValueSnapshot[]
}

/** Data needed to revert an action, so "Deshacer" really does something. */
export type UndoPayload =
  | { kind: 'startup'; id: string; enabled: boolean }
  | { kind: 'service'; name: string; action: 'start' | 'stop' }
  | { kind: 'optimizer'; mode: PerformanceMode; snapshot?: OptimizerSnapshot }
  | { kind: 'proService'; name: string; startMode: string; running: boolean }
  | { kind: 'proTweak'; key: string; name: string; existed: boolean; previous: number | string; type?: 'DWord' | 'String' }

export type ActionType =
  | 'cleanup'
  | 'registry'
  | 'startup'
  | 'process'
  | 'service'
  | 'settings'

// ─── Professional optimization ──────────────
export type ProOptimizeCategory = 'service' | 'tweak'
export type ProOptimizeRisk = 'safe' | 'moderate' | 'advanced' | 'experimental'
export type ProOptimizeState = 'pending' | 'applied' | 'unsupported'

export interface ProOptimizeItem {
  id: string
  category: ProOptimizeCategory
  title: string
  description: string
  /** What the user gains, e.g. "1 proceso menos". */
  impact: string
  risk: ProOptimizeRisk
  technical: string
  compatibility: string
  proposedValue: string
  state: ProOptimizeState
  /** Human readable current value (start type, running state, registry value). */
  currentValue: string
}

export interface ProOptimizeScanResult {
  items: ProOptimizeItem[]
  /** Active process count on Windows, null when it could not be read. */
  processCount: number | null
  /** False outside Windows: the catalog is shown but cannot be applied. */
  supported: boolean
}

export interface ProOptimizeApplyResult {
  applied: string[]
  errors: string[]
  /** Undo data for the history entries recorded for this batch. */
  entries: Array<{ id: string; description: string; undo: UndoPayload }>
}

// ─── Optimizer ──────────────────────────────
export type PerformanceMode = 'balanced' | 'performance' | 'gaming'
export type LicensePlan = 'free' | 'pro'

export interface OptimizerStatus {
  currentMode: PerformanceMode
  appliedAt: number | null
}

export interface ProcessAIVerdict {
  pid: number
  name: string
  verdict: 'useful' | 'disposable' | 'unknown'
  reason: string
}

// ─── Settings ───────────────────────────────
export interface AutoOptimizeTasks {
  /** Safe temp/thumbnail cleanup (never personal folders). */
  tempFiles: boolean
  /** Flush the Windows DNS resolver cache. */
  dnsCache: boolean
  /** Trim the working set of idle heavy processes when RAM is under pressure. */
  memoryTrim: boolean
}

export interface AppSettings {
  nvidiaApiKey: string
  aiModel: string
  optimizationProfile: 'quick' | 'deep' | 'custom'
  autoMonitor: boolean
  monitorIntervalSeconds: number
  darkMode: boolean
  language: 'es' | 'en'
  notifications: boolean
  startWithWindows: boolean
  performanceMode: PerformanceMode
  webApiBaseUrl: string
  licenseToken: string
  licenseEmail: string
  licensePlan: LicensePlan | null
  // Automatic optimization
  autoOptimizeEnabled: boolean
  autoOptimizeIntervalHours: number
  autoOptimizeTasks: AutoOptimizeTasks
  /** Free-space percentage that triggers an extra cleanup; 0 disables it. */
  autoOptimizeDiskThresholdPercent: number
  /** Timestamp of the last automatic run, so restarts do not reset the schedule. */
  lastAutoOptimizeAt: number
  // Updates
  autoCheckUpdates: boolean
}

export type AutoOptimizeTrigger = 'schedule' | 'low-disk' | 'manual'

export interface AutoOptimizeResult {
  timestamp: number
  trigger: AutoOptimizeTrigger
  freedMB: number
  deletedFiles: number
  tasks: string[]
  errors: string[]
  memoryFreedMB: number
}

export interface AutoOptimizeStatus {
  enabled: boolean
  running: boolean
  lastRun: AutoOptimizeResult | null
  nextRunAt: number | null
  lastLowDiskRunAt: number | null
}

// ─── Updates ────────────────────────────────
export type UpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'not-available'
  | 'error'
  | 'disabled'

export interface UpdateStatus {
  state: UpdateState
  currentVersion: string
  availableVersion?: string
  /** 0-100 while downloading. */
  progress?: number
  bytesPerSecond?: number
  error?: string
  message?: string
}

export interface LicenseStatus {
  success: boolean
  licensed: boolean
  plan: LicensePlan | null
  email?: string
  error?: string
}

// ─── IPC Channel Names ───────────────────────
export const IPC_CHANNELS = {
  // System
  GET_METRICS: 'system:get-metrics',
  GET_APP_VERSION: 'app:get-version',
  SUBSCRIBE_METRICS: 'system:subscribe',
  UNSUBSCRIBE_METRICS: 'system:unsubscribe',

  // Processes
  GET_PROCESSES: 'processes:list',
  KILL_PROCESS: 'processes:kill',
  GET_SERVICES: 'services:list',
  SET_SERVICE: 'services:set',

  // Startup
  GET_STARTUP: 'startup:list',
  TOGGLE_STARTUP: 'startup:toggle',

  // Cleanup
  SCAN_CLEANUP: 'cleanup:scan',
  RUN_CLEANUP: 'cleanup:run',

  // Registry
  SCAN_REGISTRY: 'registry:scan',
  CLEAN_REGISTRY: 'registry:clean',

  // AI
  AI_CHAT: 'ai:chat',
  AI_ANALYZE: 'ai:analyze',
  AI_LIST_MODELS: 'ai:list-models',

  // History
  GET_HISTORY: 'history:list',
  UNDO_ACTION: 'history:undo',

  // Settings
  GET_SETTINGS: 'settings:get',
  SAVE_SETTINGS: 'settings:save',

  // Auth / licensing
  VERIFY_LICENSE: 'auth:verify-license',
  LOGOUT_LICENSE: 'auth:logout-license',

  // Optimizer
  OPTIMIZER_GET_STATUS: 'optimizer:get-status',
  OPTIMIZER_SET_MODE: 'optimizer:set-mode',

  // Automatic optimization
  AUTO_OPTIMIZE_GET_STATUS: 'auto-optimize:get-status',
  AUTO_OPTIMIZE_RUN_NOW: 'auto-optimize:run-now',

  // Professional optimization
  PRO_OPTIMIZE_SCAN: 'pro-optimize:scan',
  PRO_OPTIMIZE_APPLY: 'pro-optimize:apply',
  PRO_OPTIMIZE_REVERT: 'pro-optimize:revert',

  // In-app updates
  UPDATE_GET_STATUS: 'update:get-status',
  UPDATE_CHECK: 'update:check',
  UPDATE_INSTALL: 'update:install',

  // Process AI analysis
  ANALYZE_PROCESSES: 'processes:ai-analyze',

  // Rust core sidecar (progressive backend migration)
  RUST_STATUS: 'rust:status',
  RUST_SYSTEM_INFO: 'rust:system-info',
  RUST_MEMORY_INFO: 'rust:memory-info',
  RUST_PURGE_STANDBY: 'rust:purge-standby',
  RUST_NETWORK_PROBE: 'rust:network-probe',
  RUST_DISK_BENCHMARK: 'rust:disk-benchmark',
  RUST_STARTUP_LIST: 'rust:startup-list',
  RUST_CLEANUP_SCAN: 'rust:cleanup-scan',

  // Events (main → renderer)
  METRICS_UPDATE: 'event:metrics-update',
  ACTION_COMPLETE: 'event:action-complete',
  NOTIFICATION: 'event:notification',
  UPDATE_STATUS: 'event:update-status'
} as const

// ── Rust core sidecar results ─────────────────────
// Success resolves with the raw protocol result; a missing/failed core
// resolves with RustUnavailable instead of throwing.

export interface RustUnavailable {
  available: false
  error: string
}

export type RustResult<T> = T | RustUnavailable

export interface RustProbeHost {
  host: string
  port: number
}

export interface RustSystemInfo {
  cpu: { model: string; cores: number; threads: number; usagePercent: number }
  memory: { totalBytes: number; usedBytes: number; availableBytes: number }
  os: { caption: string; version: string; build: string }
  uptimeSeconds: number
}

export interface RustMemoryInfo {
  totalBytes: number
  availableBytes: number
  standbyBytes: number | null
  modifiedBytes: number | null
  commitBytes: number | null
}

export interface RustPurgeStandby {
  purged: boolean
  beforeBytes: number | null
  afterBytes: number | null
}

export interface RustNetworkProbe {
  host: string
  port: number
  dnsMs: number | null
  connectMs: number | null
  ok: boolean
  error?: string
}

export interface RustDiskBenchmark {
  readMBs: number
  writeMBs: number
  sizeMb: number
  path: string
}

export interface RustStartupEntry {
  id: string
  name: string
  command: string
  location: string
  enabled: boolean
}

export interface RustCleanupCategory {
  id: string
  label: string
  bytes: number
  paths: string[]
}
