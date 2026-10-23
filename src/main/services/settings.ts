import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'
import log from 'electron-log'
import type { AppSettings } from '../../shared/types'

export const DEFAULT_WEB_API_BASE_URL = 'https://web-tau-two-22.vercel.app'

// Model IDs NVIDIA no longer serves on integrate.api.nvidia.com. Existing
// installations kept them in settings.json, so the assistant failed until the
// user changed the model manually. Migrate them to the current default.
const RETIRED_AI_MODELS = new Set([
  'meta/llama-3.1-8b-instruct',
  'meta/llama-3.1-70b-instruct',
  'meta/llama3-8b-instruct',
  'mistral/mistral-7b-instruct-v0.3',
  'z-ai/glm-5.1',
  'zai-org/glm-5.1',
  'glm-5.1'
])

export const DEFAULT_SETTINGS: AppSettings = {
  nvidiaApiKey: '',
  aiModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
  optimizationProfile: 'quick',
  autoMonitor: true,
  monitorIntervalSeconds: 3,
  darkMode: true,
  language: 'es',
  notifications: true,
  startWithWindows: false,
  performanceMode: 'balanced',
  webApiBaseUrl: DEFAULT_WEB_API_BASE_URL,
  licenseToken: '',
  licenseEmail: '',
  licensePlan: null,
  autoOptimizeEnabled: true,
  autoOptimizeIntervalHours: 24,
  autoOptimizeTasks: {
    tempFiles: true,
    dnsCache: true,
    memoryTrim: false
  },
  autoOptimizeDiskThresholdPercent: 10,
  lastAutoOptimizeAt: 0,
  autoCheckUpdates: true
}

export class SettingsService {
  private static instance: SettingsService
  private settings: AppSettings
  private storePath: string

  private constructor() {
    const dir = path.join(os.homedir(), 'NitroFlow')
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    this.storePath = path.join(dir, 'settings.json')
    this.settings = this.load()
  }

  static getInstance(): SettingsService {
    if (!SettingsService.instance) {
      SettingsService.instance = new SettingsService()
    }
    return SettingsService.instance
  }

  get(): AppSettings {
    return { ...this.settings }
  }

  save(updates: Partial<AppSettings>): void {
    // Never store full API key in logs
    const loggable = {
      ...updates,
      nvidiaApiKey: updates.nvidiaApiKey ? '***' : '',
      licenseToken: updates.licenseToken ? '***' : ''
    }
    log.info('Saving settings:', loggable)
    this.settings = { ...this.settings, ...updates }
    try {
      fs.writeFileSync(this.storePath, JSON.stringify(this.settings, null, 2), 'utf-8')
    } catch (err) {
      log.error('Failed to save settings:', err)
    }
  }

  private load(): AppSettings {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf-8')
        const parsed = JSON.parse(raw) as Partial<AppSettings>
        const aiModel =
          typeof parsed.aiModel === 'string' &&
          parsed.aiModel.trim() &&
          !RETIRED_AI_MODELS.has(parsed.aiModel.trim())
            ? parsed.aiModel.trim()
            : DEFAULT_SETTINGS.aiModel
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          aiModel,
          // Settings saved by older versions have no auto-optimization block.
          autoOptimizeTasks: {
            ...DEFAULT_SETTINGS.autoOptimizeTasks,
            ...(parsed.autoOptimizeTasks ?? {})
          }
        }
      }
    } catch (err) {
      log.warn('Failed to load settings, using defaults:', err)
    }
    return { ...DEFAULT_SETTINGS }
  }
}
