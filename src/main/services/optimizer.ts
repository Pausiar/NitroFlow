import log from 'electron-log'
import { runPowerShell, runPowerShellResult } from '../utils/powershell'
import type {
  PerformanceMode,
  OptimizerStatus,
  OptimizerSnapshot,
  RegistryValueSnapshot
} from '../../shared/types'
import { SettingsService } from './settings'

// GUIDs for built-in Windows power plans
const POWER_PLAN_BALANCED = '381b4222-f694-41f0-9685-ff5bb260df2e'
const POWER_PLAN_HIGH_PERFORMANCE = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'

const SYSTEM_PROFILE = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile'
const TCP_INTERFACES = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces'
const POWER_SCHEMES = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\User\\PowerSchemes'
// Subgroup/setting GUIDs for the minimum processor state. Read from the registry
// because `powercfg /query` labels are localized and cannot be parsed reliably.
const SUB_PROCESSOR = '54533251-82be-4824-96c1-47b60b740d00'
const PROCTHROTTLEMIN = '893dee8e-2bef-41e0-89c6-b55d0929964c'
const GUID_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

const TCP_VALUE_NAMES = ['TcpAckFrequency', 'TCPNoDelay']

/** Every fixed registry value the modes write. Undo may only restore these. */
const TOUCHED_VALUES: Array<{ key: string; name: string }> = [
  {
    key: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects',
    name: 'VisualFXSetting'
  },
  { key: SYSTEM_PROFILE, name: 'NetworkThrottlingIndex' },
  { key: SYSTEM_PROFILE, name: 'SystemResponsiveness' },
  { key: `${SYSTEM_PROFILE}\\Tasks\\Games`, name: 'Priority' },
  { key: `${SYSTEM_PROFILE}\\Tasks\\Games`, name: 'Scheduling Category' },
  { key: `${SYSTEM_PROFILE}\\Tasks\\Games`, name: 'SFIO Priority' },
  { key: 'HKCU:\\Software\\Microsoft\\GameBar', name: 'AllowAutoGameMode' },
  { key: 'HKCU:\\Software\\Microsoft\\GameBar', name: 'AutoGameModeEnabled' },
  { key: 'HKCU:\\System\\GameConfigStore', name: 'GameDVR_Enabled' },
  { key: 'HKCU:\\System\\GameConfigStore', name: 'GameDVR_FSEBehaviorMode' }
]

const psLiteral = (value: string): string => `'${value.replace(/'/g, "''")}'`

/** DWord values are interpolated unquoted, so anything non-numeric is injection. */
const toDword = (value: unknown): number => {
  const parsed = typeof value === 'string' ? Number(value.trim()) : value
  if (typeof parsed !== 'number' || !Number.isFinite(parsed)) {
    throw new Error('El valor guardado no es numérico')
  }
  return Math.trunc(parsed)
}

// The value is interpolated unquoted into the script, so it must stay numeric.
const setRegistryDword = (path: string, name: string, value: number) => `
  if (-not (Test-Path '${path}')) { New-Item -Path '${path}' -Force | Out-Null }
  New-ItemProperty -Path '${path}' -Name '${name}' -Value ${value} -PropertyType DWord -Force -ErrorAction SilentlyContinue | Out-Null
`

/**
 * Undo payloads are read back from user-editable history.json, so a snapshot is
 * only restored when every entry points at a value the optimizer itself writes.
 */
const isAllowedTarget = (entry: RegistryValueSnapshot): boolean => {
  if (typeof entry.key !== 'string' || typeof entry.name !== 'string') return false
  if (typeof entry.existed !== 'boolean') return false
  if (entry.type !== null && entry.type !== 'DWord' && entry.type !== 'String') return false
  if (TOUCHED_VALUES.some((t) => t.key === entry.key && t.name === entry.name)) return true
  if (entry.key.startsWith(`${TCP_INTERFACES}\\`) && TCP_VALUE_NAMES.includes(entry.name)) return true
  return (
    entry.name === 'ACValueIndex' &&
    entry.key.startsWith(`${POWER_SCHEMES}\\`) &&
    entry.key.endsWith(`\\${SUB_PROCESSOR}\\${PROCTHROTTLEMIN}`)
  )
}

const captureScript = (): string => `
  function Read-RegValue($path, $name) {
    $existed = $false; $value = $null; $type = $null
    $item = Get-Item -LiteralPath $path -ErrorAction SilentlyContinue
    if ($item -and ($item.GetValueNames() -contains $name)) {
      $existed = $true
      $value = $item.GetValue($name)
      $type = $item.GetValueKind($name).ToString()
    }
    [PSCustomObject]@{ key = $path; name = $name; existed = $existed; value = $value; type = $type }
  }
  $targets = @(
${TOUCHED_VALUES.map((t) => `    @{ key = ${psLiteral(t.key)}; name = ${psLiteral(t.name)} }`).join('\n')}
  )
  $ifaceRoot = ${psLiteral(TCP_INTERFACES)}
  Get-ChildItem -LiteralPath $ifaceRoot -ErrorAction SilentlyContinue | ForEach-Object {
    $leaf = Split-Path $_.Name -Leaf
    foreach ($n in @('TcpAckFrequency', 'TCPNoDelay')) {
      $targets += ,@{ key = "$ifaceRoot\\$leaf"; name = $n }
    }
  }
  $schemeRoot = ${psLiteral(POWER_SCHEMES)}
  $active = (Get-ItemProperty -LiteralPath $schemeRoot -Name ActivePowerScheme -ErrorAction SilentlyContinue).ActivePowerScheme
  if ($active) {
    $targets += ,@{ key = "$schemeRoot\\$active\\${SUB_PROCESSOR}\\${PROCTHROTTLEMIN}"; name = 'ACValueIndex' }
  }
  $values = @(foreach ($t in $targets) { Read-RegValue $t.key $t.name })
  [PSCustomObject]@{ powerPlan = $active; values = $values } | ConvertTo-Json -Depth 4 -Compress
`

const restoreScript = (snapshot: OptimizerSnapshot): string => {
  const statements = snapshot.values.map((entry) => {
    const key = psLiteral(entry.key)
    const name = psLiteral(entry.name)
    if (!entry.existed) {
      return `Remove-ItemProperty -LiteralPath ${key} -Name ${name} -ErrorAction SilentlyContinue`
    }
    if (entry.type === 'DWord') {
      return `New-ItemProperty -LiteralPath ${key} -Name ${name} -Value ${toDword(entry.value)} -PropertyType DWord -Force -ErrorAction Stop | Out-Null`
    }
    return `New-ItemProperty -LiteralPath ${key} -Name ${name} -Value ${psLiteral(String(entry.value))} -PropertyType String -Force -ErrorAction Stop | Out-Null`
  })

  // Restore the plan last so it picks up the processor state just written back.
  if (snapshot.powerPlan && GUID_PATTERN.test(snapshot.powerPlan)) {
    statements.push(`powercfg /setactive ${snapshot.powerPlan}`)
  }

  return statements.join('\n')
}

export class OptimizerService {
  private static instance: OptimizerService

  static getInstance(): OptimizerService {
    if (!OptimizerService.instance) {
      OptimizerService.instance = new OptimizerService()
    }
    return OptimizerService.instance
  }

  getStatus(): OptimizerStatus {
    const settings = SettingsService.getInstance().get()
    return {
      currentMode: settings.performanceMode,
      appliedAt: null
    }
  }

  async applyMode(
    mode: PerformanceMode
  ): Promise<{ success: boolean; error?: string; snapshot?: OptimizerSnapshot }> {
    try {
      if (process.platform !== 'win32') {
        SettingsService.getInstance().save({ performanceMode: mode })
        return { success: true }
      }

      // No snapshot, no change: an optimization we cannot revert must not run.
      const snapshot = await this.captureSnapshot()

      switch (mode) {
        case 'balanced':
          await this.applyBalanced()
          break
        case 'performance':
          await this.applyPerformance()
          break
        case 'gaming':
          await this.applyGaming()
          break
      }

      SettingsService.getInstance().save({ performanceMode: mode })
      log.info(`OptimizerService: applied mode "${mode}"`)
      return { success: true, snapshot }
    } catch (err) {
      log.error('OptimizerService.applyMode error:', err)
      return { success: false, error: String(err) }
    }
  }

  /** Reads the current value of everything the modes are about to overwrite. */
  async captureSnapshot(): Promise<OptimizerSnapshot> {
    const { stdout, ok, stderr } = await runPowerShellResult(captureScript(), 20000)
    if (!ok) throw new Error(stderr || 'No se pudo leer el estado actual del sistema')

    let parsed: { powerPlan?: unknown; values?: unknown }
    try {
      parsed = JSON.parse(stdout)
    } catch {
      throw new Error('No se pudo interpretar el estado actual del sistema')
    }

    const values = Array.isArray(parsed.values) ? parsed.values : [parsed.values]
    return {
      powerPlan: typeof parsed.powerPlan === 'string' ? parsed.powerPlan : null,
      values: values.filter((entry): entry is RegistryValueSnapshot => Boolean(entry))
    }
  }

  /** Restores a captured snapshot exactly, removing values that did not exist. */
  async restoreSnapshot(
    snapshot: OptimizerSnapshot
  ): Promise<{ success: boolean; error?: string }> {
    if (process.platform !== 'win32') {
      return { success: false, error: 'Solo disponible en Windows' }
    }
    if (!snapshot || !Array.isArray(snapshot.values) || snapshot.values.length === 0) {
      return { success: false, error: 'Copia de estado vacía' }
    }
    const rejected = snapshot.values.filter((entry) => !isAllowedTarget(entry))
    if (rejected.length > 0) {
      log.error('OptimizerService.restoreSnapshot rejected targets:', rejected)
      return { success: false, error: 'La copia de estado contiene valores no permitidos' }
    }

    try {
      const { ok, stderr } = await runPowerShellResult(restoreScript(snapshot), 30000)
      if (!ok) return { success: false, error: stderr || 'No se pudo restaurar el estado' }
      return { success: true }
    } catch (err) {
      log.error('OptimizerService.restoreSnapshot error:', err)
      return { success: false, error: String(err) }
    }
  }

  // ── Balanced ────────────────────────────────────────────────────────────────

  private async applyBalanced(): Promise<void> {
    // Restore balanced power plan
    await runPowerShell(
      `powercfg /setactive ${POWER_PLAN_BALANCED}`,
      10000
    )

    // Restore visual effects to default (let Windows decide)
    await runPowerShell(
      setRegistryDword('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects', 'VisualFXSetting', 0),
      5000
    )

    // Re-enable network throttling
    await runPowerShell(
      setRegistryDword('HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile', 'NetworkThrottlingIndex', 10),
      5000
    )

    // Remove Nagle-disable tweaks on all TCP interfaces
    await runPowerShell(
      `$path = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces'
       Get-ChildItem -Path $path -ErrorAction SilentlyContinue | ForEach-Object {
         Remove-ItemProperty -Path $_.PSPath -Name TcpAckFrequency -ErrorAction SilentlyContinue
         Remove-ItemProperty -Path $_.PSPath -Name TCPNoDelay -ErrorAction SilentlyContinue
       }`,
      10000
    )

    // Restore game scheduling to normal priority
    await runPowerShell(
      `$gamesPath = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games'
       if (Test-Path $gamesPath) {
         New-ItemProperty -Path $gamesPath -Name Priority -Value 2 -PropertyType DWord -Force -ErrorAction SilentlyContinue | Out-Null
         New-ItemProperty -Path $gamesPath -Name 'Scheduling Category' -Value 'Medium' -PropertyType String -Force -ErrorAction SilentlyContinue | Out-Null
       }`,
      5000
    )
  }

  // ── Performance ─────────────────────────────────────────────────────────────

  private async applyPerformance(): Promise<void> {
    // Activate High Performance power plan. On systems where the built-in
    // plan is missing (common on modern laptops), `powercfg /duplicatescheme`
    // creates a copy with a BRAND NEW GUID — so we must capture and activate
    // that GUID instead of the original one (which would fail).
    await runPowerShell(
      `$hp = '${POWER_PLAN_HIGH_PERFORMANCE}'
       $existing = powercfg /list | Select-String $hp
       if ($existing) {
         powercfg /setactive $hp
       } else {
         $dup = powercfg /duplicatescheme $hp 2>$null
         $match = [regex]::Match(($dup -join ' '), '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')
         if ($match.Success) { powercfg /setactive $match.Value } else { powercfg /setactive $hp }
       }`,
      10000
    )

    // Minimize visual effects for best performance
    await runPowerShell(
      setRegistryDword('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects', 'VisualFXSetting', 2),
      5000
    )

    // Set CPU to 100% minimum processor state
    await runPowerShell(
      `powercfg /setacvalueindex SCHEME_CURRENT SUB_PROCESSOR PROCTHROTTLEMIN 100
       powercfg /setactive SCHEME_CURRENT`,
      10000
    )

    // Disable background app CPU time limit
    await runPowerShell(
      setRegistryDword('HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile', 'SystemResponsiveness', 0),
      5000
    )
  }

  // ── Gaming ──────────────────────────────────────────────────────────────────

  private async applyGaming(): Promise<void> {
    // Apply everything from performance mode first
    await this.applyPerformance()

    // Disable Nagle's algorithm on all TCP interfaces (reduces latency/ping)
    await runPowerShell(
      `$path = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces'
       Get-ChildItem -Path $path -ErrorAction SilentlyContinue | ForEach-Object {
         New-ItemProperty -Path $_.PSPath -Name TcpAckFrequency -Value 1 -PropertyType DWord -Force -ErrorAction SilentlyContinue | Out-Null
         New-ItemProperty -Path $_.PSPath -Name TCPNoDelay -Value 1 -PropertyType DWord -Force -ErrorAction SilentlyContinue | Out-Null
       }`,
      10000
    )

    // Disable network throttling (removes bandwidth cap on game traffic).
    // 4294967295 (0xffffffff) is the max 32-bit unsigned int, which disables
    // Windows' built-in network throttling index (default is 10 = ~10 Mbps cap).
    // It is passed as a decimal so Windows PowerShell parses it as a DWord
    // instead of mis-parsing the 0x literal as Int32 (-1).
    await runPowerShell(
      setRegistryDword('HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile', 'NetworkThrottlingIndex', 4294967295),
      5000
    )

    // Boost scheduling priority for games in the multimedia profile
    await runPowerShell(
      `$gamesPath = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games'
       if (-not (Test-Path $gamesPath)) { New-Item -Path $gamesPath -Force | Out-Null }
       New-ItemProperty -Path $gamesPath -Name Priority -Value 6 -PropertyType DWord -Force -ErrorAction SilentlyContinue | Out-Null
       New-ItemProperty -Path $gamesPath -Name 'Scheduling Category' -Value 'High' -PropertyType String -Force -ErrorAction SilentlyContinue | Out-Null
       New-ItemProperty -Path $gamesPath -Name 'SFIO Priority' -Value 'High' -PropertyType String -Force -ErrorAction SilentlyContinue | Out-Null`,
      5000
    )

    // Enable Windows Game Mode
    await runPowerShell(
      `${setRegistryDword('HKCU:\\Software\\Microsoft\\GameBar', 'AllowAutoGameMode', 1)}
       ${setRegistryDword('HKCU:\\Software\\Microsoft\\GameBar', 'AutoGameModeEnabled', 1)}`,
      5000
    )

    // Disable Xbox Game DVR background recording (frees GPU/RAM)
    await runPowerShell(
      `${setRegistryDword('HKCU:\\System\\GameConfigStore', 'GameDVR_Enabled', 0)}
       ${setRegistryDword('HKCU:\\System\\GameConfigStore', 'GameDVR_FSEBehaviorMode', 2)}`,
      5000
    )
  }
}