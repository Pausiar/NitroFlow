import log from 'electron-log'
import { runPowerShell, runPowerShellResult } from '../utils/powershell'
import type {
  ProOptimizeApplyResult,
  ProOptimizeItem,
  ProOptimizeScanResult,
  UndoPayload
} from '../../shared/types'

/**
 * Curated Windows services that are safe (or at least well-known) to disable on
 * a normal desktop. Every entry documents *why* and how risky it is, and each
 * disabled service is one fewer background process in the Task Manager.
 */
interface ServiceTarget {
  id: string
  name: string
  title: string
  description: string
  impact: string
  risk: 'safe' | 'advanced'
  /** Start type to apply. Only `Disabled` or `Manual`. */
  target: 'Disabled' | 'Manual'
}

/** A HKCU/HKLM DWORD tweak that removes visual or background overhead. */
interface TweakTarget {
  id: string
  key: string
  name: string
  title: string
  description: string
  impact: string
  risk: 'safe' | 'advanced'
  value: number
  /** Human value shown when the tweak is in place. */
  appliedLabel: string
  /** Human value shown for the Windows default. */
  defaultLabel: string
}

export const SERVICE_TARGETS: ServiceTarget[] = [
  {
    id: 'svc-diagtrack',
    name: 'DiagTrack',
    title: 'Experiencias del usuario conectado y telemetría',
    description:
      'Recopila datos de diagnóstico y telemetría para Microsoft. Desactivarlo detiene el envío constante de datos y su proceso asociado.',
    impact: '1 proceso y tráfico de fondo menos',
    risk: 'safe',
    target: 'Disabled'
  },
  {
    id: 'svc-dmwappush',
    name: 'dmwappushservice',
    title: 'Enrutador de mensajes WAP',
    description:
      'Servicio heredado para mensajes WAP de operadores móviles. Windows no lo usa en equipos de escritorio.',
    impact: '1 proceso menos',
    risk: 'safe',
    target: 'Disabled'
  },
  {
    id: 'svc-fax',
    name: 'Fax',
    title: 'Fax',
    description: 'Gestiona el envío y la recepción de faxes. Prácticamente nadie lo usa hoy.',
    impact: '1 proceso menos',
    risk: 'safe',
    target: 'Disabled'
  },
  {
    id: 'svc-retaildemo',
    name: 'RetailDemo',
    title: 'Contenido de demostración minorista',
    description:
      'Modo demostración para equipos en tiendas. En un PC personal solo consume recursos.',
    impact: '1 proceso menos',
    risk: 'safe',
    target: 'Disabled'
  },
  {
    id: 'svc-remoteregistry',
    name: 'RemoteRegistry',
    title: 'Registro remoto',
    description:
      'Permite que otros equipos lean y modifiquen tu registro de Windows de forma remota. Desactivarlo también cierra una vía de ataque.',
    impact: '1 proceso menos y menos superficie de ataque',
    risk: 'safe',
    target: 'Disabled'
  },
  {
    id: 'svc-wersvc',
    name: 'WerSvc',
    title: 'Informe de errores de Windows',
    description:
      'Envía informes de fallos a Microsoft. Desactivarlo evita que se abran procesos de recopilación cuando otra aplicación falla.',
    impact: 'Menos procesos tras cada fallo',
    risk: 'safe',
    target: 'Manual'
  },
  {
    id: 'svc-mapsbroker',
    name: 'MapsBroker',
    title: 'Administrador de mapas descargados',
    description:
      'Descarga y actualiza mapas para la app Mapas. No hace falta si no usas mapas sin conexión.',
    impact: '1 proceso menos',
    risk: 'safe',
    target: 'Disabled'
  },
  {
    id: 'svc-xblauth',
    name: 'XblAuthManager',
    title: 'Autenticación de Xbox Live',
    description:
      'Autentica la cuenta de Xbox Live. Se puede desactivar si no usas la app de Xbox ni juegos de la Microsoft Store con logros.',
    impact: 'Hasta 4 procesos de Xbox menos',
    risk: 'safe',
    target: 'Disabled'
  },
  {
    id: 'svc-xblgamesave',
    name: 'XblGameSave',
    title: 'Guardado de juegos de Xbox Live',
    description: 'Sincroniza partidas guardadas en la nube de Xbox Live.',
    impact: '1 proceso menos',
    risk: 'safe',
    target: 'Disabled'
  },
  {
    id: 'svc-xblgip',
    name: 'XboxGipSvc',
    title: 'Accesorios de Xbox',
    description: 'Gestiona mandos y accesorios de Xbox conectados al PC.',
    impact: '1 proceso menos',
    risk: 'safe',
    target: 'Disabled'
  },
  {
    id: 'svc-xblnetapi',
    name: 'XboxNetApiSvc',
    title: 'Redes de Xbox Live',
    description: 'Soporte de red para juegos de Xbox Live en el PC.',
    impact: '1 proceso menos',
    risk: 'safe',
    target: 'Disabled'
  },
  {
    id: 'svc-tabletinput',
    name: 'TabletInputService',
    title: 'Lápiz y entrada de tablet',
    description:
      'Servicio de entrada táctil y lápiz. Desactívalo solo si usas el equipo con teclado y ratón.',
    impact: '2 procesos menos',
    risk: 'advanced',
    target: 'Disabled'
  },
  {
    id: 'svc-sysmain',
    name: 'SysMain',
    title: 'SysMain (Superfetch)',
    description:
      'Precarga en RAM las aplicaciones que usas a menudo. En equipos con SSD suele aportar poco y consume CPU, disco y memoria.',
    impact: '1 proceso y menos uso de disco',
    risk: 'advanced',
    target: 'Disabled'
  },
  {
    id: 'svc-wsearch',
    name: 'WSearch',
    title: 'Windows Search (indexado)',
    description:
      'Indexa archivos y correo para búsquedas instantáneas. Desactivarlo ahorra CPU y disco, pero la búsqueda del menú Inicio pasa a ser más lenta.',
    impact: '1 proceso y menos uso de disco',
    risk: 'advanced',
    target: 'Disabled'
  },
  {
    id: 'svc-spooler',
    name: 'Spooler',
    title: 'Cola de impresión',
    description:
      'Gestiona los trabajos de impresión. Desactívalo solo si no tienes ni usas impresora (física o PDF).',
    impact: '1 proceso menos',
    risk: 'advanced',
    target: 'Disabled'
  }
]

const HKCU = 'HKCU:\\'

export const TWEAK_TARGETS: TweakTarget[] = [
  {
    id: 'tweak-background-apps',
    key: `${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications`,
    name: 'GlobalUserDisabled',
    title: 'Aplicaciones en segundo plano',
    description:
      'Impide que las apps de la Store se ejecuten en segundo plano. Es una de las mayores fuentes de procesos invisibles.',
    impact: 'Menos procesos en segundo plano',
    risk: 'safe',
    value: 1,
    appliedLabel: 'Desactivadas',
    defaultLabel: 'Permitidas'
  },
  {
    id: 'tweak-transparency',
    key: `${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize`,
    name: 'EnableTransparency',
    title: 'Transparencias y desenfoques',
    description: 'Desactiva el efecto acrílico del menú Inicio y la barra de tareas, que usa GPU de forma constante.',
    impact: 'Menos carga de GPU',
    risk: 'safe',
    value: 0,
    appliedLabel: 'Desactivadas',
    defaultLabel: 'Activadas'
  },
  {
    id: 'tweak-taskbar-animations',
    key: `${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced`,
    name: 'TaskbarAnimations',
    title: 'Animaciones de la barra de tareas',
    description: 'Elimina las animaciones de la barra de tareas y de la vista de tareas.',
    impact: 'Interfaz más inmediata',
    risk: 'safe',
    value: 0,
    appliedLabel: 'Desactivadas',
    defaultLabel: 'Activadas'
  },
  {
    id: 'tweak-menu-delay',
    key: `${HKCU}Control Panel\\Desktop`,
    name: 'MenuShowDelay',
    title: 'Retardo de los menús',
    description: 'Los menús desplegables de Windows se abren al instante en lugar de esperar 400 ms.',
    impact: 'Respuesta inmediata',
    risk: 'safe',
    value: 0,
    appliedLabel: '0 ms',
    defaultLabel: '400 ms'
  },
  {
    id: 'tweak-visual-fx',
    key: `${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects`,
    name: 'VisualFXSetting',
    title: 'Efectos visuales: mejor rendimiento',
    description: 'Pone Windows en el ajuste "Ajustar para obtener el mejor rendimiento" de efectos visuales.',
    impact: 'Menos trabajo de composición',
    risk: 'safe',
    value: 2,
    appliedLabel: 'Mejor rendimiento',
    defaultLabel: 'Valor predeterminado'
  },
  {
    id: 'tweak-startup-delay',
    key: `${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Serialize`,
    name: 'StartupDelayInMSec',
    title: 'Retardo al iniciar el escritorio',
    description:
      'Windows retrasa a propósito el arranque de las apps de inicio. Con esto arrancan en cuanto el escritorio está listo.',
    impact: 'Arranque más rápido',
    risk: 'safe',
    value: 0,
    appliedLabel: 'Sin retardo',
    defaultLabel: 'Retardo predeterminado'
  },
  {
    id: 'tweak-tips',
    key: `${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager`,
    name: 'SubscribedContent-338389Enabled',
    title: 'Sugerencias y consejos de Windows',
    description: 'Desactiva las notificaciones de sugerencias, que descargan contenido en segundo plano.',
    impact: 'Menos actividad de red',
    risk: 'safe',
    value: 0,
    appliedLabel: 'Desactivadas',
    defaultLabel: 'Activadas'
  }
]

const ALL_ITEMS = [...SERVICE_TARGETS, ...TWEAK_TARGETS]

const START_MODE_LABEL: Record<string, string> = {
  Auto: 'Automático',
  AutoDelayed: 'Automático (retrasado)',
  Manual: 'Manual',
  Disabled: 'Deshabilitado'
}

const STATE_LABEL: Record<string, string> = {
  Running: 'en ejecución',
  Stopped: 'detenido',
  StartPending: 'iniciando',
  StopPending: 'deteniéndose',
  Paused: 'en pausa'
}

const parseJson = <T>(raw: string): T | null => {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return null
  try {
    return JSON.parse(trimmed) as T
  } catch {
    return null
  }
}

/** PowerShell returns a bare object for a single result; normalise to an array. */
const toArray = <T>(value: T[] | T | null | undefined): T[] => {
  if (value === null || value === undefined) return []
  return Array.isArray(value) ? value : [value]
}

const escapeForPowerShellLiteral = (value: string): string => value.replace(/'/g, "''")

export interface ProOptimizerDependencies {
  runPowerShell?: typeof runPowerShell
  runPowerShellResult?: typeof runPowerShellResult
  isWindows?: () => boolean
}

interface ServiceRow {
  name: string
  state: string
  startMode: string
}

interface TweakRow {
  id: string
  exists: boolean
  value: number | null
}

interface ScanPayload {
  processes?: number
  services?: ServiceRow[] | ServiceRow
  tweaks?: TweakRow[] | TweakRow
}

/**
 * Professional optimization: turns off well-known unnecessary Windows services
 * and applies performance registry tweaks, always keeping the previous values
 * so every change can be undone from the history.
 */
export class ProOptimizerService {
  private readonly runPowerShell: typeof runPowerShell
  private readonly runPowerShellResult: typeof runPowerShellResult
  private readonly isWindows: () => boolean

  constructor(deps: ProOptimizerDependencies = {}) {
    this.runPowerShell = deps.runPowerShell ?? runPowerShell
    this.runPowerShellResult = deps.runPowerShellResult ?? runPowerShellResult
    this.isWindows = deps.isWindows ?? (() => process.platform === 'win32')
  }

  getCatalog(): ProOptimizeItem[] {
    return ALL_ITEMS.map((item) => this.describePending(item))
  }

  async scan(): Promise<ProOptimizeScanResult> {
    const catalog = this.getCatalog()
    if (!this.isWindows()) {
      return {
        items: catalog.map((item) => ({ ...item, state: 'unsupported', currentValue: 'Solo Windows' })),
        processCount: null,
        supported: false
      }
    }

    const script = `
      $names = ConvertFrom-Json '${JSON.stringify(SERVICE_TARGETS.map((s) => s.name))}'
      $serviceRows = foreach ($n in $names) {
        $svc = Get-CimInstance Win32_Service -Filter "Name='$n'" -ErrorAction SilentlyContinue
        if ($svc) {
          [PSCustomObject]@{ name = $svc.Name; state = $svc.State; startMode = $svc.StartMode }
        }
      }
      $probes = ConvertFrom-Json '${JSON.stringify(
        TWEAK_TARGETS.map((t) => ({ id: t.id, key: t.key, name: t.name }))
      )}'
      $tweakRows = foreach ($p in $probes) {
        $entry = Get-ItemProperty -Path $p.key -Name $p.name -ErrorAction SilentlyContinue
        if ($null -ne $entry) {
          [PSCustomObject]@{ id = $p.id; exists = $true; value = $entry.($p.name) }
        } else {
          [PSCustomObject]@{ id = $p.id; exists = $false; value = $null }
        }
      }
      [PSCustomObject]@{
        processes = @(Get-Process -ErrorAction SilentlyContinue).Count
        services = @($serviceRows)
        tweaks = @($tweakRows)
      } | ConvertTo-Json -Depth 4 -Compress
    `

    const payload = parseJson<ScanPayload>(await this.runPowerShell(script, 30000))
    if (!payload) {
      log.warn('ProOptimizerService.scan: could not read the Windows state')
      return {
        items: catalog.map((item) => ({
          ...item,
          state: 'pending',
          currentValue: 'No se pudo leer'
        })),
        processCount: null,
        supported: true
      }
    }

    const services = new Map(toArray(payload.services).map((row) => [row.name.toLowerCase(), row]))
    const tweaks = new Map(toArray(payload.tweaks).map((row) => [row.id, row]))

    const items = ALL_ITEMS.map((item) => {
      if ('target' in item) {
        const row = services.get(item.name.toLowerCase())
        if (!row) {
          return {
            ...this.describe(item),
            state: 'unsupported' as const,
            currentValue: 'No instalado en este equipo'
          }
        }
        const isApplied = row.startMode === item.target
        return {
          ...this.describe(item),
          state: isApplied ? ('applied' as const) : ('pending' as const),
          currentValue: `${START_MODE_LABEL[row.startMode] ?? row.startMode}, ${
            STATE_LABEL[row.state] ?? row.state.toLowerCase()
          }`
        }
      }

      const row = tweaks.get(item.id)
      const isApplied = Boolean(row?.exists) && Number(row?.value) === item.value
      return {
        ...this.describe(item),
        state: isApplied ? ('applied' as const) : ('pending' as const),
        currentValue: isApplied
          ? item.appliedLabel
          : row?.exists
            ? `Valor actual: ${row.value}`
            : item.defaultLabel
      }
    })

    return {
      items,
      processCount: typeof payload.processes === 'number' ? payload.processes : null,
      supported: true
    }
  }

  /** Applies the selected items and returns the undo data for each one. */
  async apply(ids: string[]): Promise<ProOptimizeApplyResult> {
    const result: ProOptimizeApplyResult = { applied: [], errors: [], entries: [] }
    const scan = await this.scan()
    if (!scan.supported) {
      return { ...result, errors: ['La optimización profesional solo está disponible en Windows'] }
    }

    const byId = new Map(scan.items.map((item) => [item.id, item]))
    for (const id of ids) {
      const current = byId.get(id)
      if (!current) {
        result.errors.push(`Elemento desconocido: ${id}`)
        continue
      }
      if (current.state === 'unsupported') {
        result.errors.push(`${current.title}: no disponible en este equipo`)
        continue
      }

      const target = ALL_ITEMS.find((item) => item.id === id)
      if (!target) continue

      try {
        if ('target' in target) {
          // Read the previous state *before* touching the service, otherwise the
          // undo payload would describe the state we just applied.
          const previous = await this.readServiceState(target.name)
          const script = `
            Set-Service -Name '${escapeForPowerShellLiteral(target.name)}' -StartupType ${target.target} -ErrorAction Stop
            if ('${target.target}' -eq 'Disabled') {
              Stop-Service -Name '${escapeForPowerShellLiteral(target.name)}' -Force -ErrorAction SilentlyContinue
            }
          `
          const { ok, stderr } = await this.runPowerShellResult(script, 30000)
          if (!ok) throw new Error(stderr || 'Set-Service falló')

          result.applied.push(id)
          result.entries.push({
            id,
            description: `${target.title} → ${target.target === 'Disabled' ? 'deshabilitado' : 'manual'}`,
            undo: {
              kind: 'proService',
              name: target.name,
              startMode: previous?.startMode ?? 'Manual',
              running: previous?.state === 'Running'
            }
          })
        } else {
          const previous = await this.readTweakValue(target.key, target.name)
          const script = `
            if (-not (Test-Path '${escapeForPowerShellLiteral(target.key)}')) {
              New-Item -Path '${escapeForPowerShellLiteral(target.key)}' -Force | Out-Null
            }
            New-ItemProperty -Path '${escapeForPowerShellLiteral(target.key)}' -Name '${escapeForPowerShellLiteral(
              target.name
            )}' -Value ${target.value} -PropertyType DWord -Force -ErrorAction Stop | Out-Null
          `
          const { ok, stderr } = await this.runPowerShellResult(script, 15000)
          if (!ok) throw new Error(stderr || 'No se pudo escribir el registro')

          result.applied.push(id)
          result.entries.push({
            id,
            description: `${target.title} → ${target.appliedLabel}`,
            undo: {
              kind: 'proTweak',
              key: target.key,
              name: target.name,
              existed: previous.existed,
              previous: previous.value ?? 0
            }
          })
        }
      } catch (err) {
        log.error(`ProOptimizerService.apply ${id} error:`, err)
        result.errors.push(`${current.title}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    return result
  }

  /** Restores the Windows default of the selected items. */
  async revert(ids: string[]): Promise<ProOptimizeApplyResult> {
    const result: ProOptimizeApplyResult = { applied: [], errors: [], entries: [] }
    if (!this.isWindows()) {
      return { ...result, errors: ['La optimización profesional solo está disponible en Windows'] }
    }

    for (const id of ids) {
      const target = ALL_ITEMS.find((item) => item.id === id)
      if (!target) {
        result.errors.push(`Elemento desconocido: ${id}`)
        continue
      }
      try {
        if ('target' in target) {
          const script = `
            Set-Service -Name '${escapeForPowerShellLiteral(target.name)}' -StartupType Manual -ErrorAction Stop
            Start-Service -Name '${escapeForPowerShellLiteral(target.name)}' -ErrorAction SilentlyContinue
          `
          const { ok, stderr } = await this.runPowerShellResult(script, 30000)
          if (!ok) throw new Error(stderr || 'Set-Service falló')
        } else {
          const script = `
            Remove-ItemProperty -Path '${escapeForPowerShellLiteral(target.key)}' -Name '${escapeForPowerShellLiteral(
              target.name
            )}' -ErrorAction Stop
          `
          const { ok, stderr } = await this.runPowerShellResult(script, 15000)
          // Removing a value that never existed is a valid "already reverted".
          if (!ok && !/no property|no se encuentra|does not exist/i.test(stderr)) {
            throw new Error(stderr || 'No se pudo restaurar el registro')
          }
        }
        result.applied.push(id)
      } catch (err) {
        log.error(`ProOptimizerService.revert ${id} error:`, err)
        result.errors.push(`${target.title}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    return result
  }

  /** Executes an undo entry coming from the history. */
  async undo(payload: UndoPayload): Promise<{ success: boolean; error?: string }> {
    if (payload.kind !== 'proService' && payload.kind !== 'proTweak') {
      return { success: false, error: 'Acción no compatible' }
    }
    if (!this.isWindows()) {
      return { success: false, error: 'Solo disponible en Windows' }
    }

    try {
      if (payload.kind === 'proService') {
        const name = escapeForPowerShellLiteral(payload.name)
        const startType =
          payload.startMode === 'Auto'
            ? 'Automatic'
            : payload.startMode === 'Disabled'
              ? 'Disabled'
              : 'Manual'
        const script = `
          Set-Service -Name '${name}' -StartupType ${startType} -ErrorAction Stop
          ${payload.running ? `Start-Service -Name '${name}' -ErrorAction SilentlyContinue` : ''}
        `
        const { ok, stderr } = await this.runPowerShellResult(script, 30000)
        return ok ? { success: true } : { success: false, error: stderr || 'No se pudo restaurar el servicio' }
      }

      const key = escapeForPowerShellLiteral(payload.key)
      const script = payload.existed
        ? `New-ItemProperty -Path '${key}' -Name '${escapeForPowerShellLiteral(
            payload.name
          )}' -Value ${payload.previous} -PropertyType DWord -Force -ErrorAction Stop | Out-Null`
        : `Remove-ItemProperty -Path '${key}' -Name '${escapeForPowerShellLiteral(
            payload.name
          )}' -ErrorAction SilentlyContinue`
      const { ok, stderr } = await this.runPowerShellResult(script, 15000)
      return ok ? { success: true } : { success: false, error: stderr || 'No se pudo restaurar el registro' }
    } catch (err) {
      log.error('ProOptimizerService.undo error:', err)
      return { success: false, error: String(err) }
    }
  }

  private describe(
    item: ServiceTarget | TweakTarget
  ): Omit<ProOptimizeItem, 'state' | 'currentValue'> {
    return {
      id: item.id,
      category: 'target' in item ? 'service' : 'tweak',
      title: item.title,
      description: item.description,
      impact: item.impact,
      risk: item.risk
    }
  }

  private describePending(item: ServiceTarget | TweakTarget): ProOptimizeItem {
    return {
      ...this.describe(item),
      state: 'pending',
      currentValue: 'Sin analizar'
    }
  }

  private async readServiceState(name: string): Promise<ServiceRow | null> {
    const script = `
      $svc = Get-CimInstance Win32_Service -Filter "Name='${escapeForPowerShellLiteral(name)}'" -ErrorAction SilentlyContinue
      if ($svc) {
        [PSCustomObject]@{ name = $svc.Name; state = $svc.State; startMode = $svc.StartMode } | ConvertTo-Json -Compress
      }
    `
    const row = parseJson<ServiceRow>(await this.runPowerShell(script, 15000))
    return row && row.name ? row : null
  }

  private async readTweakValue(
    key: string,
    name: string
  ): Promise<{ existed: boolean; value: number | null }> {
    const script = `
      $entry = Get-ItemProperty -Path '${escapeForPowerShellLiteral(key)}' -Name '${escapeForPowerShellLiteral(
        name
      )}' -ErrorAction SilentlyContinue
      if ($null -ne $entry) {
        [PSCustomObject]@{ exists = $true; value = $entry.('${escapeForPowerShellLiteral(
          name
        )}') } | ConvertTo-Json -Compress
      } else {
        [PSCustomObject]@{ exists = $false; value = $null } | ConvertTo-Json -Compress
      }
    `
    const row = parseJson<{ exists?: boolean; value?: number | null }>(await this.runPowerShell(script, 15000))
    return { existed: Boolean(row?.exists), value: row?.value ?? null }
  }
}
