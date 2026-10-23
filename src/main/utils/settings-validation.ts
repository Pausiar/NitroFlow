import type { AppSettings } from '../../shared/types'

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Keeps only the settings the renderer is allowed to change, with validated
 * types and ranges. License fields and the API base URL are deliberately NOT
 * accepted here (they are managed by the auth service), and the performance
 * mode only changes through the optimizer. Previously the whole object the
 * renderer sent was merged verbatim into settings.json.
 */
export function sanitizeSettingsUpdate(input: unknown): Partial<AppSettings> {
  const out: Partial<AppSettings> = {}
  if (!isRecord(input)) return out

  if (typeof input.nvidiaApiKey === 'string') out.nvidiaApiKey = input.nvidiaApiKey.trim().slice(0, 256)
  if (typeof input.aiModel === 'string' && input.aiModel.trim()) out.aiModel = input.aiModel.trim().slice(0, 128)
  if (input.optimizationProfile === 'quick' || input.optimizationProfile === 'deep' || input.optimizationProfile === 'custom') {
    out.optimizationProfile = input.optimizationProfile
  }
  if (typeof input.autoMonitor === 'boolean') out.autoMonitor = input.autoMonitor
  if (typeof input.monitorIntervalSeconds === 'number' && Number.isFinite(input.monitorIntervalSeconds)) {
    out.monitorIntervalSeconds = Math.min(60, Math.max(1, Math.round(input.monitorIntervalSeconds)))
  }
  if (typeof input.darkMode === 'boolean') out.darkMode = input.darkMode
  if (input.language === 'es' || input.language === 'en') out.language = input.language
  if (typeof input.notifications === 'boolean') out.notifications = input.notifications
  if (typeof input.startWithWindows === 'boolean') out.startWithWindows = input.startWithWindows
  if (typeof input.autoOptimizeEnabled === 'boolean') out.autoOptimizeEnabled = input.autoOptimizeEnabled
  if (
    typeof input.autoOptimizeIntervalHours === 'number' &&
    Number.isFinite(input.autoOptimizeIntervalHours)
  ) {
    out.autoOptimizeIntervalHours = Math.min(168, Math.max(1, Math.round(input.autoOptimizeIntervalHours)))
  }
  if (isRecord(input.autoOptimizeTasks)) {
    const { tempFiles, dnsCache, memoryTrim } = input.autoOptimizeTasks
    // Require the full object: saving a partial one would replace the stored
    // tasks and silently turn the missing keys into `undefined`.
    if (
      typeof tempFiles === 'boolean' &&
      typeof dnsCache === 'boolean' &&
      typeof memoryTrim === 'boolean'
    ) {
      out.autoOptimizeTasks = { tempFiles, dnsCache, memoryTrim }
    }
  }
  if (
    typeof input.autoOptimizeDiskThresholdPercent === 'number' &&
    Number.isFinite(input.autoOptimizeDiskThresholdPercent)
  ) {
    out.autoOptimizeDiskThresholdPercent = Math.min(50, Math.max(0, Math.round(input.autoOptimizeDiskThresholdPercent)))
  }
  if (typeof input.autoCheckUpdates === 'boolean') out.autoCheckUpdates = input.autoCheckUpdates
  return out
}
