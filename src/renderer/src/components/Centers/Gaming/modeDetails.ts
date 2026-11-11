import type { PerformanceMode } from '../../../../../shared/types'

export interface ModeChange {
  label: string
  /** Exact command or registry write performed by src/main/services/optimizer.ts. */
  detail: string
}

export interface ModeSpec {
  id: PerformanceMode
  label: string
  tagline: string
  changes: ModeChange[]
  notes: string[]
}

const VISUAL_FX =
  'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects · VisualFXSetting'
const SYSTEM_PROFILE =
  'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile'
const TCP_INTERFACES = 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces'
const GAMES_TASK = `${SYSTEM_PROFILE}\\Tasks\\Games`

/**
 * Transcription of what `applyBalanced`, `applyPerformance` and `applyGaming`
 * really execute. Nothing here is a promise of measured gains: it is the list
 * of writes the service performs, so the user can judge the trade-off.
 */
export const MODE_SPECS: ModeSpec[] = [
  {
    id: 'balanced',
    label: 'Equilibrado',
    tagline: 'Vuelve a la configuración predeterminada de Windows en los puntos que tocan los otros modos.',
    changes: [
      {
        label: 'Plan de energía equilibrado',
        detail: 'powercfg /setactive 381b4222-f694-41f0-9685-ff5bb260df2e'
      },
      {
        label: 'Efectos visuales: que decida Windows',
        detail: `${VISUAL_FX} = 0 (REG_DWORD)`
      },
      {
        label: 'Limitación de red multimedia restaurada',
        detail: `${SYSTEM_PROFILE} · NetworkThrottlingIndex = 10`
      },
      {
        label: 'Nagle vuelve a su valor por defecto',
        detail: `Elimina TcpAckFrequency y TCPNoDelay en cada subclave de ${TCP_INTERFACES}`
      },
      {
        label: 'Prioridad de juegos normal',
        detail: `${GAMES_TASK} · Priority = 2, Scheduling Category = "Medium"`
      }
    ],
    notes: [
      'Equilibrado no reescribe el estado mínimo de CPU (PROCTHROTTLEMIN), SystemResponsiveness, Game Mode ni Game DVR: esos valores se quedan como los dejó el modo anterior.',
      'Para recuperar el estado exacto anterior a un cambio usa «Deshacer» en el historial: restaura la copia de estado capturada antes de aplicar el modo.'
    ]
  },
  {
    id: 'performance',
    label: 'Rendimiento',
    tagline: 'Quita los límites de consumo y la reserva de CPU para tareas de fondo.',
    changes: [
      {
        label: 'Plan de alto rendimiento (duplicado si no existe)',
        detail:
          'powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c · si el plan no está, powercfg /duplicatescheme crea una copia con GUID nuevo y se activa ese GUID'
      },
      {
        label: 'CPU mínima al 100 % en corriente alterna',
        detail:
          'powercfg /setacvalueindex SCHEME_CURRENT SUB_PROCESSOR PROCTHROTTLEMIN 100 · powercfg /setactive SCHEME_CURRENT'
      },
      {
        label: 'Efectos visuales mínimos',
        detail: `${VISUAL_FX} = 2 (REG_DWORD)`
      },
      {
        label: 'Sin reserva de CPU para tareas de fondo',
        detail: `${SYSTEM_PROFILE} · SystemResponsiveness = 0`
      }
    ],
    notes: [
      'El estado mínimo del procesador solo se cambia para corriente alterna (AC): con batería, Windows mantiene su valor.',
      'SystemResponsiveness = 0 elimina el porcentaje de CPU que Windows reservaba para tareas en segundo plano; el plan de energía y los efectos visuales se aplican al usuario y al equipo actuales.'
    ]
  },
  {
    id: 'gaming',
    label: 'Gaming',
    tagline: 'Todo lo del modo Rendimiento, más red sin Nagle, prioridad alta para juegos y Game DVR apagado.',
    changes: [
      {
        label: 'Primero aplica el modo Rendimiento completo',
        detail:
          'Plan de alto rendimiento (o duplicado), PROCTHROTTLEMIN = 100 en AC, VisualFXSetting = 2 y SystemResponsiveness = 0'
      },
      {
        label: 'Algoritmo de Nagle desactivado',
        detail: `En cada subclave de ${TCP_INTERFACES} · TcpAckFrequency = 1, TCPNoDelay = 1`
      },
      {
        label: 'Limitación de red multimedia desactivada',
        detail: `${SYSTEM_PROFILE} · NetworkThrottlingIndex = 4294967295 (0xFFFFFFFF)`
      },
      {
        label: 'Prioridad alta para la tarea «Games»',
        detail: `${GAMES_TASK} · Priority = 6, Scheduling Category = "High", SFIO Priority = "High"`
      },
      {
        label: 'Game Mode de Windows activado',
        detail:
          'HKCU\\Software\\Microsoft\\GameBar · AllowAutoGameMode = 1, AutoGameModeEnabled = 1'
      },
      {
        label: 'Grabación en segundo plano (Game DVR) desactivada',
        detail: 'HKCU\\System\\GameConfigStore · GameDVR_Enabled = 0, GameDVR_FSEBehaviorMode = 2'
      }
    ],
    notes: [
      'Desactivar Nagle reduce la latencia de paquetes pequeños en algunos juegos online; el efecto depende del juego, del servidor y del proveedor de internet, y no está garantizado.',
      'Con Game DVR desactivado dejas de poder grabar clips en segundo plano con la Game Bar hasta que lo reviertas.',
      'Los cambios de red y de SystemProfile afectan a todo el equipo (HKLM), no solo a tu usuario.'
    ]
  }
]

export const MODE_LABEL: Record<PerformanceMode, string> = {
  balanced: 'Equilibrado',
  performance: 'Rendimiento',
  gaming: 'Gaming'
}

export const MODE_SPEC_BY_ID: Record<PerformanceMode, ModeSpec> = {
  balanced: MODE_SPECS[0],
  performance: MODE_SPECS[1],
  gaming: MODE_SPECS[2]
}

/** What every mode has in common, told once instead of repeated per card. */
export const MODE_COMMON_NOTES: string[] = [
  'Antes de escribir nada, el servicio captura el plan de energía activo y el valor exacto de cada clave que va a tocar. Esa copia se guarda en el historial y «Deshacer» la restaura, eliminando los valores que no existían.',
  'Si el plan de alto rendimiento no existe en el equipo (habitual en portátiles modernos), se duplica el plan integrado y se activa la copia con su GUID nuevo.',
  'Fuera de Windows no se modifica nada: solo se guarda la preferencia de modo en los ajustes.'
]