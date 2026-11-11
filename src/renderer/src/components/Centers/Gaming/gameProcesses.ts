import type { ProcessInfo } from '../../../../../shared/types'
import { processBaseName } from '../ProcessesAdvanced/protection'

export type SuggestionGroup =
  | 'launchers'
  | 'browsers'
  | 'chat'
  | 'cloud'
  | 'peripherals'
  | 'background'

export const SUGGESTION_GROUPS: Array<{ id: SuggestionGroup; label: string; hint: string }> = [
  {
    id: 'launchers',
    label: 'Launchers y tiendas',
    hint: 'Solo cierra los que no necesites: muchos juegos no arrancan sin su launcher.'
  },
  {
    id: 'browsers',
    label: 'Navegadores',
    hint: 'Cada pestaña y extensión reserva memoria y tiempo de CPU.'
  },
  {
    id: 'chat',
    label: 'Chat, voz y overlays',
    hint: 'Los overlays se dibujan sobre el juego y usan GPU.'
  },
  {
    id: 'cloud',
    label: 'Sincronización en la nube',
    hint: 'Subir o bajar archivos compite con el disco y la red de la partida.'
  },
  {
    id: 'peripherals',
    label: 'Periféricos, RGB y utilidades',
    hint: 'Sondean sensores y aplican iluminación de forma continua.'
  },
  {
    id: 'background',
    label: 'Multimedia y actualizadores',
    hint: 'Trabajo de fondo que no aporta nada mientras juegas.'
  }
]

export interface GameProcessSuggestion {
  id: string
  group: SuggestionGroup
  label: string
  /** Names as `Get-Process` reports them: no `.exe`, compared case-insensitively. */
  names: string[]
  reason: string
  /** Shown when closing it can break something the user may actually want. */
  caution?: string
}

/**
 * Background software that commonly competes with a game for CPU, RAM, disk or
 * GPU. This is a lookup catalog, not a scan: only entries whose process is
 * really running are shown, with the CPU and RAM read from Windows.
 */
export const GAME_PROCESS_SUGGESTIONS: GameProcessSuggestion[] = [
  // ── Launchers ───────────────────────────────────────────────────────────────
  {
    id: 'steam',
    group: 'launchers',
    label: 'Steam',
    names: ['steam', 'steamwebhelper', 'steamservice'],
    reason: 'El cliente y su navegador interno mantienen RAM y CPU ocupadas.',
    caution: 'Si el juego se abre desde Steam, cerrarlo puede impedir que arranque o cerrar la partida.'
  },
  {
    id: 'epic',
    group: 'launchers',
    label: 'Epic Games Launcher',
    names: ['epicgameslauncher', 'epicwebhelper', 'epicgameslauncher_helper'],
    reason: 'Launcher con navegador embebido y comprobación de actualizaciones.',
    caution: 'Los juegos de Epic lo necesitan para arrancar y para su anticheat.'
  },
  {
    id: 'gog',
    group: 'launchers',
    label: 'GOG Galaxy',
    names: ['galaxyclient', 'galaxyclient helper', 'galaxyupdater', 'galaxycommunication'],
    reason: 'Sincroniza logros, amigos y actualizaciones en segundo plano.',
    caution: 'Algunos juegos usan Galaxy para logros y multijugador.'
  },
  {
    id: 'ea',
    group: 'launchers',
    label: 'EA app / Origin',
    names: ['eadesktop', 'ea background service', 'ealink', 'origin', 'originwebhelperservice'],
    reason: 'Servicio de fondo de EA que revisa entitlements y actualizaciones.',
    caution: 'Los juegos de EA no arrancan sin su cliente.'
  },
  {
    id: 'ubisoft',
    group: 'launchers',
    label: 'Ubisoft Connect',
    names: ['upc', 'ubisoftgamelauncher', 'ubisoftconnect', 'ubisoft game launcher'],
    reason: 'Cliente de Ubisoft con overlay y sincronización de guardados.',
    caution: 'Los juegos de Ubisoft lo necesitan para iniciarse.'
  },
  {
    id: 'riot',
    group: 'launchers',
    label: 'Riot Client',
    names: ['riotclientservices', 'riotclientcrashhandler', 'leagueclient', 'league of legends'],
    reason: 'Cliente de Riot que permanece abierto tras cerrar el juego.',
    caution: 'Obligatorio para Valorant y League of Legends: no lo cierres si vas a jugarlos.'
  },
  {
    id: 'battlenet',
    group: 'launchers',
    label: 'Battle.net',
    names: ['battle.net', 'battle.net helper', 'agent', 'blizzard battle.net'],
    reason: 'Launcher de Blizzard más su agente de actualizaciones.',
    caution: 'Battle.net y Agent son necesarios para los juegos de Blizzard.'
  },
  {
    id: 'rockstar',
    group: 'launchers',
    label: 'Rockstar / Social Club',
    names: ['rockstar launcher', 'rockstarservice', 'socialclubhelper'],
    reason: 'Launcher y servicio de Social Club en segundo plano.',
    caution: 'Los juegos de Rockstar lo usan para autenticar la partida.'
  },

  // ── Navegadores ─────────────────────────────────────────────────────────────
  {
    id: 'chrome',
    group: 'browsers',
    label: 'Google Chrome',
    names: ['chrome'],
    reason: 'Varias pestañas y extensiones pueden sumar cientos de MB de RAM.'
  },
  {
    id: 'edge',
    group: 'browsers',
    label: 'Microsoft Edge',
    names: ['msedge'],
    reason: 'Mismo motor que Chrome: cada pestaña es un proceso aparte.'
  },
  {
    id: 'webview2',
    group: 'browsers',
    label: 'WebView2 (Edge embebido)',
    names: ['msedgewebview2'],
    reason: 'Navegador embebido que otras apps mantienen abierto.',
    caution: 'Lo usan launchers, widgets y apps de escritorio: cerrarlo puede romperlas.'
  },
  {
    id: 'firefox',
    group: 'browsers',
    label: 'Mozilla Firefox',
    names: ['firefox'],
    reason: 'Pestañas y extensiones consumen RAM y CPU de fondo.'
  },
  {
    id: 'opera',
    group: 'browsers',
    label: 'Opera / Opera GX',
    names: ['opera', 'operagx'],
    reason: 'Navegador con procesos propios por pestaña.',
    caution: 'Opera GX incluye límites de RAM y CPU: puede que ya lo tengas ajustado.'
  },
  {
    id: 'brave',
    group: 'browsers',
    label: 'Brave',
    names: ['brave'],
    reason: 'Navegador basado en Chromium con procesos por pestaña.'
  },
  {
    id: 'vivaldi',
    group: 'browsers',
    label: 'Vivaldi',
    names: ['vivaldi'],
    reason: 'Navegador basado en Chromium con procesos por pestaña.'
  },

  // ── Chat y overlays ─────────────────────────────────────────────────────────
  {
    id: 'discord',
    group: 'chat',
    label: 'Discord',
    names: ['discord', 'discordptb', 'discordcanary'],
    reason: 'Interfaz propia acelerada por GPU, overlay y voz activa.',
    caution: 'Si hablas con tu equipo por Discord, déjalo abierto.'
  },
  {
    id: 'overwolf',
    group: 'chat',
    label: 'Overwolf',
    names: ['overwolf', 'overwolfbrowser'],
    reason: 'Ejecuta overlays de terceros dibujados sobre el juego.'
  },
  {
    id: 'gamebar',
    group: 'chat',
    label: 'Xbox Game Bar',
    names: ['gamebar', 'gamebarftserver', 'gamebarpresencewriter'],
    reason: 'Overlay y captura de Xbox que reservan GPU y memoria.',
    caution: 'Si grabas clips o usas el chat de la Game Bar, no la cierres.'
  },
  {
    id: 'teams',
    group: 'chat',
    label: 'Microsoft Teams',
    names: ['teams', 'ms-teams'],
    reason: 'Cliente de reuniones con sincronización y notificaciones continuas.'
  },
  {
    id: 'slack',
    group: 'chat',
    label: 'Slack',
    names: ['slack'],
    reason: 'Cliente de chat con varios procesos de renderizado.'
  },
  {
    id: 'telegram',
    group: 'chat',
    label: 'Telegram',
    names: ['telegram'],
    reason: 'Descarga mensajes y archivos mientras la app está abierta.'
  },
  {
    id: 'whatsapp',
    group: 'chat',
    label: 'WhatsApp',
    names: ['whatsapp'],
    reason: 'Cliente de mensajería con interfaz web embebida.'
  },
  {
    id: 'zoom',
    group: 'chat',
    label: 'Zoom',
    names: ['zoom'],
    reason: 'Mantiene servicios de audio y vídeo listos para reuniones.'
  },
  {
    id: 'skype',
    group: 'chat',
    label: 'Skype',
    names: ['skype'],
    reason: 'Cliente de llamadas con procesos en segundo plano.'
  },

  // ── Nube ────────────────────────────────────────────────────────────────────
  {
    id: 'onedrive',
    group: 'cloud',
    label: 'OneDrive',
    names: ['onedrive'],
    reason: 'Sincroniza archivos y puede saturar disco y red durante la partida.'
  },
  {
    id: 'dropbox',
    group: 'cloud',
    label: 'Dropbox',
    names: ['dropbox'],
    reason: 'Indexa y sube cambios de las carpetas sincronizadas.'
  },
  {
    id: 'googledrive',
    group: 'cloud',
    label: 'Google Drive',
    names: ['googledrivefs'],
    reason: 'Sincronización de archivos en segundo plano.'
  },
  {
    id: 'icloud',
    group: 'cloud',
    label: 'iCloud',
    names: ['iclouddrive', 'icloudservices', 'applephotostreams'],
    reason: 'Sincroniza fotos y archivos de Apple.'
  },
  {
    id: 'mega',
    group: 'cloud',
    label: 'MEGA',
    names: ['megasync'],
    reason: 'Cliente de sincronización con transferencia continua.'
  },
  {
    id: 'pcloud',
    group: 'cloud',
    label: 'pCloud',
    names: ['pcloud'],
    reason: 'Sincroniza carpetas y mantiene una unidad virtual.'
  },

  // ── Periféricos ─────────────────────────────────────────────────────────────
  {
    id: 'icue',
    group: 'peripherals',
    label: 'Corsair iCUE',
    names: ['icue', 'corsair.service', 'corsair.service.display'],
    reason: 'Sondea temperaturas y ventiladores, y anima el RGB de forma continua.',
    caution: 'Los perfiles de iluminación, macros y curvas de ventilador dependen de iCUE.'
  },
  {
    id: 'razer',
    group: 'peripherals',
    label: 'Razer Synapse',
    names: ['razer synapse', 'razer synapse service', 'razercentral service', 'razerapp'],
    reason: 'Gestiona perfiles, iluminación y actualizaciones de periféricos Razer.',
    caution: 'Sin Synapse se pierden macros y perfiles guardados en software.'
  },
  {
    id: 'lghub',
    group: 'peripherals',
    label: 'Logitech G HUB',
    names: ['lghub', 'lghub_agent', 'lghub_updater'],
    reason: 'Agente de perfiles y actualizaciones de Logitech G.',
    caution: 'Los perfiles de botones y DPI guardados en software dejan de aplicarse.'
  },
  {
    id: 'logioptions',
    group: 'peripherals',
    label: 'Logi Options+',
    names: ['logioptionsmgr', 'logioptionsplus_agent', 'logioptionsplus_updater'],
    reason: 'Gestiona botones y gestos de ratones y teclados Logitech.',
    caution: 'Se pierden los gestos y asignaciones personalizadas.'
  },
  {
    id: 'nzxt',
    group: 'peripherals',
    label: 'NZXT CAM',
    names: ['nzxt cam'],
    reason: 'Monitoriza sensores y controla iluminación y refrigeración.',
    caution: 'Las curvas de ventilador configuradas en CAM dejan de aplicarse.'
  },
  {
    id: 'armoury',
    group: 'peripherals',
    label: 'ASUS Armoury Crate',
    names: ['armourycrate', 'armoury crate', 'armouryswagent'],
    reason: 'Suite de ASUS con servicios de sensores, RGB y actualizaciones.',
    caution: 'Perfiles de rendimiento y iluminación de ASUS dependen de ella.'
  },
  {
    id: 'msi',
    group: 'peripherals',
    label: 'MSI Center / Dragon Center',
    names: ['msi center', 'msicenter', 'dragon center'],
    reason: 'Suite de MSI con monitorización y perfiles de rendimiento.',
    caution: 'Los perfiles de ventilador y modo extremo de MSI dejan de aplicarse.'
  },
  {
    id: 'steelseries',
    group: 'peripherals',
    label: 'SteelSeries GG / Engine',
    names: ['steelseriesgg', 'steelseriesengine3'],
    reason: 'Gestiona perfiles, iluminación y actualizaciones de SteelSeries.',
    caution: 'Se pierden perfiles y efectos configurados en software.'
  },

  // ── Fondo ───────────────────────────────────────────────────────────────────
  {
    id: 'spotify',
    group: 'background',
    label: 'Spotify',
    names: ['spotify', 'spotify web helper'],
    reason: 'Decodifica audio y mantiene un helper web con RAM propia.',
    caution: 'Si escuchas música mientras juegas, déjalo abierto.'
  },
  {
    id: 'itunes',
    group: 'background',
    label: 'iTunes / Apple',
    names: ['itunes', 'applemobiledeviceservice', 'ipodservice'],
    reason: 'Servicios de Apple que quedan residentes tras conectar un iPhone.'
  },
  {
    id: 'adobe',
    group: 'background',
    label: 'Adobe Creative Cloud',
    names: ['creative cloud', 'coresync', 'adobeupdateservice', 'adobearm'],
    reason: 'Sincroniza fuentes y archivos y comprueba actualizaciones.',
    caution: 'Cierra Creative Cloud antes que sus servicios para que no los reinicie.'
  },
  {
    id: 'googleupdate',
    group: 'background',
    label: 'Actualizador de Google',
    names: ['googleupdate', 'googlecrashhandler'],
    reason: 'Comprueba e instala actualizaciones en segundo plano.'
  },
  {
    id: 'edgeupdate',
    group: 'background',
    label: 'Actualizador de Edge',
    names: ['microsoftedgeupdate'],
    reason: 'Descarga actualizaciones del navegador mientras juegas.'
  },
  {
    id: 'java',
    group: 'background',
    label: 'Actualizador de Java',
    names: ['jusched', 'jucheck'],
    reason: 'Programador de actualizaciones de Java residente.'
  },
  {
    id: 'widgets',
    group: 'background',
    label: 'Widgets de Windows',
    names: ['widgets', 'widgetservice'],
    reason: 'Consulta noticias y contenido en segundo plano.'
  },
  {
    id: 'yourphone',
    group: 'background',
    label: 'Enlace móvil',
    names: ['yourphone', 'phoneexperiencehost'],
    reason: 'Sincroniza notificaciones y archivos del teléfono.'
  },
  {
    id: 'ccleaner',
    group: 'background',
    label: 'CCleaner',
    names: ['ccleaner', 'ccleaner64'],
    reason: 'Monitorización y limpieza programada en segundo plano.'
  }
]

const BY_NAME = new Map<string, GameProcessSuggestion>()
for (const suggestion of GAME_PROCESS_SUGGESTIONS) {
  for (const name of suggestion.names) {
    BY_NAME.set(processBaseName(name), suggestion)
  }
}

export interface SuggestedProcess {
  process: ProcessInfo
  suggestion: GameProcessSuggestion
}

/** Matches the live process list against the catalog; never invents processes. */
export function matchGameProcesses(processes: ProcessInfo[]): SuggestedProcess[] {
  const matches: SuggestedProcess[] = []
  for (const process of processes) {
    const suggestion = BY_NAME.get(processBaseName(process.name))
    if (suggestion) matches.push({ process, suggestion })
  }
  return matches
}

export function groupMatches(
  matches: SuggestedProcess[]
): Array<{ id: SuggestionGroup; label: string; hint: string; items: SuggestedProcess[] }> {
  return SUGGESTION_GROUPS.map((group) => ({
    ...group,
    items: matches.filter((match) => match.suggestion.group === group.id)
  })).filter((group) => group.items.length > 0)
}