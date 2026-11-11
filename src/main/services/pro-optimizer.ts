import log from 'electron-log'
import { runPowerShell, runPowerShellResult } from '../utils/powershell'
import type {
  ProOptimizeApplyResult,
  ProOptimizeItem,
  ProOptimizeRisk,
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
  risk: ProOptimizeRisk
  technical: string
  compatibility: string
  proposedValue: string
  /** Start type to apply. Only `Disabled` or `Manual`. */
  target: 'Disabled' | 'Manual'
}

/** A HKCU/HKLM registry tweak that removes visual or background overhead. */
interface TweakTarget {
  id: string
  key: string
  name: string
  title: string
  description: string
  impact: string
  risk: ProOptimizeRisk
  technical: string
  compatibility: string
  proposedValue: string
  value: number
  /** Registry type Windows expects. MenuShowDelay is REG_SZ, not REG_DWORD. */
  valueType?: 'DWord' | 'String'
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
    technical:
      "Set-Service -Name DiagTrack -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\DiagTrack y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11, todas las ediciones. Deja de enviarse telemetría a Microsoft: el Hub de Opiniones no puede adjuntar datos de diagnóstico y los equipos inscritos en Windows Insider pierden parte del diagnóstico de compilación. No afecta a Windows Update, al antivirus ni a la red. En equipos de empresa una directiva puede volver a activarlo.',
    proposedValue: 'Deshabilitado',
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
    technical:
      "Set-Service -Name dmwappushservice -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\dmwappushservice y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11. Solo lo usan los equipos aprovisionados por un operador móvil mediante mensajes WAP (MDM heredado). En un PC de escritorio o portátil sin ese aprovisionamiento no deja de funcionar nada. En algunas compilaciones de Windows 11 el servicio ya no está instalado y el elemento aparece como no disponible.',
    proposedValue: 'Deshabilitado',
    target: 'Disabled'
  },
  {
    id: 'svc-fax',
    name: 'Fax',
    title: 'Fax',
    description: 'Gestiona el envío y la recepción de faxes. Prácticamente nadie lo usa hoy.',
    impact: '1 proceso menos',
    risk: 'safe',
    technical:
      "Set-Service -Name Fax -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\Fax y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11; en Windows 11 el servicio solo existe si se instaló la característica de fax. Sin módem ni software de fax no se pierde nada. Si usas la consola Fax de Windows o un multifunción con fax, dejarás de enviar y recibir faxes. La impresión normal no depende de este servicio.',
    proposedValue: 'Deshabilitado',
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
    technical:
      "Set-Service -Name RetailDemo -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\RetailDemo y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11, todas las ediciones. Solo actúa cuando el equipo está en modo de demostración de tienda. En un PC personal no desactiva ninguna función visible; si el equipo se usa como expositor, el modo demostración y su restablecimiento periódico dejan de aplicarse.',
    proposedValue: 'Deshabilitado',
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
    technical:
      "Set-Service -Name RemoteRegistry -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\RemoteRegistry y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11. Deja de funcionar el acceso remoto al registro (regedit → Archivo → Conectar al registro de red, scripts de administración remota e inventario corporativo). El registro local y regedit siguen funcionando igual. En Windows Home suele estar deshabilitado de fábrica; en Pro y Enterprise puede estar controlado por directiva de grupo.',
    proposedValue: 'Deshabilitado',
    target: 'Disabled'
  },
  {
    id: 'svc-wersvc',
    name: 'WerSvc',
    title: 'Informe de errores de Windows',
    description:
      'Envía informes de fallos a Microsoft. Desactivarlo evita que se abran procesos de recopilación cuando otra aplicación falla.',
    impact: 'Menos procesos tras cada fallo',
    risk: 'moderate',
    technical:
      "Set-Service -Name WerSvc -StartupType Manual escribe Start (REG_DWORD) = 3 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\WerSvc. No se fuerza la detención: queda bajo demanda y Windows todavía puede iniciarlo tras un fallo.",
    compatibility:
      'Windows 10 y 11, todas las ediciones. Los informes de errores (WerFault) dejan de recopilarse y enviarse a Microsoft, y el Historial de confiabilidad pierde los registros de fallos de aplicaciones. Los programas siguen funcionando y los avisos de cierre inesperado pueden seguir apareciendo. Si necesitas depurar cuelgues o abrir un soporte con Microsoft, vuelve a activarlo.',
    proposedValue: 'Manual',
    target: 'Manual'
  },
  {
    id: 'svc-mapsbroker',
    name: 'MapsBroker',
    title: 'Administrador de mapas descargados',
    description:
      'Descarga y actualiza mapas para la app Mapas. No hace falta si no usas mapas sin conexión.',
    impact: '1 proceso menos',
    risk: 'moderate',
    technical:
      "Set-Service -Name MapsBroker -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\MapsBroker y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11. La app Mapas deja de descargar y actualizar mapas sin conexión: la navegación con mapas guardados y el uso sin red fallan. Las búsquedas de direcciones en línea y el resto de servicios de ubicación no dependen de este servicio. En Windows 11 la app Mapas puede no estar instalada.',
    proposedValue: 'Deshabilitado',
    target: 'Disabled'
  },
  {
    id: 'svc-xblauth',
    name: 'XblAuthManager',
    title: 'Autenticación de Xbox Live',
    description:
      'Autentica la cuenta de Xbox Live. Se puede desactivar si no usas la app de Xbox ni juegos de la Microsoft Store con logros.',
    impact: 'Hasta 4 procesos de Xbox menos',
    risk: 'moderate',
    technical:
      "Set-Service -Name XblAuthManager -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\XblAuthManager y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11 con app Xbox, Game Bar o juegos de Microsoft Store. Los juegos de la Store con logros y multijugador Xbox dejan de autenticar (error de inicio de sesión de Xbox Live) y la app Xbox no puede iniciar sesión. Los juegos de Steam, Epic o GOG sin integración Xbox no se ven afectados.',
    proposedValue: 'Deshabilitado',
    target: 'Disabled'
  },
  {
    id: 'svc-xblgamesave',
    name: 'XblGameSave',
    title: 'Guardado de juegos de Xbox Live',
    description: 'Sincroniza partidas guardadas en la nube de Xbox Live.',
    impact: '1 proceso menos',
    risk: 'moderate',
    technical:
      "Set-Service -Name XblGameSave -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\XblGameSave y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11. Se pierde la sincronización de partidas con la nube de Xbox Live: los títulos de la Store que usan guardado en la nube pueden no recuperar la partida de otro equipo o generar conflictos de guardado. Los guardados locales se siguen escribiendo; los juegos de otras tiendas no dependen de este servicio.',
    proposedValue: 'Deshabilitado',
    target: 'Disabled'
  },
  {
    id: 'svc-xblgip',
    name: 'XboxGipSvc',
    title: 'Accesorios de Xbox',
    description: 'Gestiona mandos y accesorios de Xbox conectados al PC.',
    impact: '1 proceso menos',
    risk: 'moderate',
    technical:
      "Set-Service -Name XboxGipSvc -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\XboxGipSvc y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11 con mandos o accesorios Xbox. Los mandos Xbox por USB o Bluetooth pueden dejar de funcionar o perder vibración y el audio del auricular, y la app Accesorios de Xbox no puede actualizar su firmware. Mandos de otras marcas (XInput genéricos, DualShock) suelen seguir funcionando con su propio controlador.',
    proposedValue: 'Deshabilitado',
    target: 'Disabled'
  },
  {
    id: 'svc-xblnetapi',
    name: 'XboxNetApiSvc',
    title: 'Redes de Xbox Live',
    description: 'Soporte de red para juegos de Xbox Live en el PC.',
    impact: '1 proceso menos',
    risk: 'moderate',
    technical:
      "Set-Service -Name XboxNetApiSvc -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\XboxNetApiSvc y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11. Los juegos con redes de Xbox Live (multijugador, chat de grupo, conectividad Teredo) dejan de conectar y suelen mostrar errores de red. El resto de la red del equipo —navegador, actualizaciones y juegos de otras tiendas— no cambia.',
    proposedValue: 'Deshabilitado',
    target: 'Disabled'
  },
  {
    id: 'svc-tabletinput',
    name: 'TabletInputService',
    title: 'Lápiz y entrada de tablet',
    description:
      'Servicio de entrada táctil y lápiz. Desactívalo solo si usas el equipo con teclado y ratón.',
    impact: '2 procesos menos',
    risk: 'moderate',
    technical:
      "Set-Service -Name TabletInputService -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\TabletInputService y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11. En portátiles y tablets con pantalla táctil o lápiz desaparecen el teclado táctil, el panel de escritura a mano y la entrada de lápiz; el táctil puede seguir moviendo el cursor pero sin teclado en pantalla. Con teclado y ratón físicos no se pierde nada, y en un escritorio sin táctil el servicio apenas se usa.',
    proposedValue: 'Deshabilitado',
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
    technical:
      "Set-Service -Name SysMain -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\SysMain y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11 (antes Superfetch). Deja de precargar en RAM las apps habituales: en discos mecánicos el arranque de programas puede volverse más lento y en SSD el ahorro es pequeño, por lo que Microsoft no recomienda desactivarlo. No borra datos ni libera memoria de forma permanente. Una actualización de característica puede volver a activarlo.',
    proposedValue: 'Deshabilitado',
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
    technical:
      "Set-Service -Name WSearch -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\WSearch y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11, todas las ediciones. El índice deja de actualizarse: buscar en el menú Inicio y en el Explorador pasa a ser mucho más lento o deja de encontrar contenido, y Outlook pierde la búsqueda instantánea de correo. Las apps que consultan el índice directamente pueden devolver resultados vacíos.',
    proposedValue: 'Deshabilitado',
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
    technical:
      "Set-Service -Name Spooler -StartupType Disabled escribe Start (REG_DWORD) = 4 en HKLM\\SYSTEM\\CurrentControlSet\\Services\\Spooler y después Stop-Service -Force detiene el proceso.",
    compatibility:
      'Windows 10 y 11. Sin cola de impresión no se puede imprimir ni con impresoras físicas ni virtuales (Microsoft Print to PDF, OneNote, Fax): los trabajos fallan y la configuración de impresoras deja de responder. También se ven afectados los escáneres que dependen del spooler y las apps que generan PDF imprimiendo.',
    proposedValue: 'Deshabilitado',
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
    risk: 'moderate',
    technical: `New-ItemProperty -Path '${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications' -Name GlobalUserDisabled -Value 1 -PropertyType DWord (REG_DWORD); crea la clave si no existe. Equivale a Configuración → Privacidad → Aplicaciones en segundo plano = Desactivado.`,
    compatibility:
      'Windows 10 y 11; en Windows 11 el control por app está en Configuración → Aplicaciones → Aplicaciones instaladas → Opciones avanzadas. Las apps de la Store dejan de ejecutarse en segundo plano: sin notificaciones de Correo o Calendario, sin sincronización en segundo plano ni actualización de iconos dinámicos. Las apps de escritorio clásicas (Win32) no se ven afectadas. Solo afecta al usuario actual.',
    proposedValue: 'Desactivadas',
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
    risk: 'advanced',
    technical: `New-ItemProperty -Path '${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize' -Name EnableTransparency -Value 0 -PropertyType DWord (REG_DWORD). Equivale a Configuración → Personalización → Colores → Efectos de transparencia = Desactivado.`,
    compatibility:
      'Windows 10 y 11, todas las ediciones. El menú Inicio, la barra de tareas y el Centro de actividades pierden el efecto acrílico y pasan a fondo opaco; ninguna función deja de estar disponible. No depende del hardware, aunque con GPUs antiguas o controladores básicos el ahorro puede ser imperceptible. Solo usuario actual; se ve al instante o tras reiniciar el Explorador.',
    proposedValue: 'Desactivadas',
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
    risk: 'advanced',
    technical: `New-ItemProperty -Path '${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' -Name TaskbarAnimations -Value 0 -PropertyType DWord (REG_DWORD). Es el mismo valor que la casilla de animaciones de la barra de tareas en Opciones de rendimiento → Efectos visuales.`,
    compatibility:
      'Windows 10 y 11, todas las ediciones. Desaparecen las animaciones de la barra de tareas y de la vista de tareas (miniaturas y transiciones al abrir o cerrar ventanas); la interfaz responde de forma más seca pero no se pierde ninguna función. Requiere cerrar sesión o reiniciar el Explorador. Solo usuario actual.',
    proposedValue: 'Desactivadas',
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
    technical: `New-ItemProperty -Path '${HKCU}Control Panel\\Desktop' -Name MenuShowDelay -Value '0' -PropertyType String. Windows guarda MenuShowDelay como REG_SZ ("400"), así que el cambio conserva ese tipo en lugar de reescribirlo como REG_DWORD.`,
    compatibility:
      'Windows 10 y 11, todas las ediciones. Los menús desplegables del sistema y de las apps clásicas se abren sin el retardo de 400 ms; no afecta a los menús de las apps modernas ni a la barra de tareas. Requiere cerrar sesión o reiniciar el Explorador. Al revertir se restauran el valor y el tipo originales, o se elimina el valor si no existía. Solo usuario actual.',
    proposedValue: '0 ms',
    value: 0,
    valueType: 'String',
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
    risk: 'advanced',
    technical: `New-ItemProperty -Path '${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects' -Name VisualFXSetting -Value 2 -PropertyType DWord (REG_DWORD). Solo se escribe ese valor: no se modifican UserPreferencesMask ni los interruptores individuales de cada efecto.`,
    compatibility:
      'Windows 10 y 11, todas las ediciones. Selecciona el preset "Ajustar para obtener el mejor rendimiento" en Opciones de rendimiento. Como cada efecto se guarda en valores aparte (UserPreferencesMask, DragFullWindows, FontSmoothing, TaskbarAnimations…), el cambio visible puede ser parcial hasta que Windows reaplique el preset al iniciar sesión. Puede quitar el suavizado de fuentes y las animaciones. Solo usuario actual.',
    proposedValue: 'Mejor rendimiento',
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
      'Windows retrasa a propósito el arranque de las apps de inicio. Microsoft no documenta este valor, así que su efecto no está garantizado en todas las compilaciones.',
    impact: 'Beneficio no documentado por Microsoft',
    risk: 'experimental',
    technical: `New-ItemProperty -Path '${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Serialize' -Name StartupDelayInMSec -Value 0 -PropertyType DWord (REG_DWORD); crea la clave Serialize, que no existe de fábrica en Windows.`,
    compatibility:
      'Windows 10 y 11, pero Microsoft no documenta este valor ni su efecto y según la compilación puede ignorarse por completo. Si se respeta, las apps de inicio arrancan sin la espera posterior al inicio de sesión y pueden competir con el escritorio por disco y CPU. No afecta a los servicios ni al arranque del sistema. Solo usuario actual.',
    proposedValue: 'Sin retardo',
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
    technical: `New-ItemProperty -Path '${HKCU}Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager' -Name SubscribedContent-338389Enabled -Value 0 -PropertyType DWord (REG_DWORD). Es el interruptor de "Obtener consejos y sugerencias al usar Windows".`,
    compatibility:
      'Windows 10 y 11, todas las ediciones. Dejan de llegar las notificaciones de consejos y sugerencias de Windows y el contenido promocional que descargan en segundo plano. No afecta a las notificaciones normales de las apps ni a Windows Update. Solo usuario actual; en equipos de empresa una directiva puede imponer su propio valor.',
    proposedValue: 'Desactivadas',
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

/**
 * DWord values are interpolated unquoted, so anything non-numeric is code
 * injection. Undo payloads come from user-editable history.json and registry
 * reads can return strings (MenuShowDelay is REG_SZ), so both need this gate.
 */
const toDwordLiteral = (value: unknown): number => {
  const parsed = typeof value === 'string' ? Number(value.trim()) : value
  if (typeof parsed !== 'number' || !Number.isFinite(parsed)) {
    throw new Error('El valor de registro guardado no es numérico')
  }
  return Math.trunc(parsed)
}

/** REG_SZ settings like MenuShowDelay store digits as text; keep them as text. */
const toNumericString = (value: unknown): string => {
  const text = String(value ?? '').trim()
  if (!/^\d+$/.test(text)) {
    throw new Error('El valor de registro guardado no es numérico')
  }
  return text
}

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
          // Validate before writing: a change we cannot record an undo for must
          // never reach the registry.
          if (previous.existed && previous.type === 'unsupported') {
            throw new Error('El valor de registro existente usa un tipo no compatible')
          }
          const valueType = target.valueType ?? 'DWord'
          const previousType =
            previous.type === 'String' || previous.type === 'DWord'
              ? previous.type
              : typeof previous.value === 'string'
                ? 'String'
                : 'DWord'
          const previousValue =
            previousType === 'String'
              ? toNumericString(previous.value)
              : toDwordLiteral(previous.value ?? 0)
          const writeLiteral =
            valueType === 'String'
              ? `'${escapeForPowerShellLiteral(String(target.value))}'`
              : String(target.value)
          const script = `
            if (-not (Test-Path '${escapeForPowerShellLiteral(target.key)}')) {
              New-Item -Path '${escapeForPowerShellLiteral(target.key)}' -Force | Out-Null
            }
            New-ItemProperty -Path '${escapeForPowerShellLiteral(target.key)}' -Name '${escapeForPowerShellLiteral(
              target.name
            )}' -Value ${writeLiteral} -PropertyType ${valueType} -Force -ErrorAction Stop | Out-Null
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
              previous: previousValue,
              type: previous.existed ? previousType : valueType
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
      // Entries recorded before type tracking default to DWord, their old behavior.
      const type = payload.type ?? 'DWord'
      const literal =
        type === 'String'
          ? `'${escapeForPowerShellLiteral(toNumericString(payload.previous))}'`
          : String(toDwordLiteral(payload.previous))
      const script = payload.existed
        ? `New-ItemProperty -Path '${key}' -Name '${escapeForPowerShellLiteral(
            payload.name
          )}' -Value ${literal} -PropertyType ${type} -Force -ErrorAction Stop | Out-Null`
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
      risk: item.risk,
      technical: item.technical,
      compatibility: item.compatibility,
      proposedValue: item.proposedValue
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
  ): Promise<{
    existed: boolean
    value: number | string | null
    type: 'DWord' | 'String' | 'unsupported' | null
  }> {
    const script = `
      $out = @{ exists = $false; value = $null; type = $null }
      try {
        $k = Get-Item -LiteralPath '${escapeForPowerShellLiteral(key)}' -ErrorAction Stop
        $kind = $k.GetValueKind('${escapeForPowerShellLiteral(name)}')
        $out.exists = $true
        $out.value = $k.GetValue('${escapeForPowerShellLiteral(name)}')
        $out.type = "$kind"
      } catch { }
      $out | ConvertTo-Json -Compress
    `
    const row = parseJson<{ exists?: boolean; value?: number | string | null; type?: string }>(
      await this.runPowerShell(script, 15000)
    )
    return {
      existed: Boolean(row?.exists),
      value: row?.value ?? null,
      type:
        row?.type === 'String'
          ? 'String'
          : row?.type === 'DWord'
            ? 'DWord'
            : row?.type
              ? 'unsupported'
              : null
    }
  }
}
