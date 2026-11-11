import type { ProcessInfo } from '../../../../../shared/types'

/**
 * Mirror of the backend protection lists so the UI never offers to terminate a
 * process Windows depends on.
 *
 * Source of truth (main process, cannot be imported from the renderer because
 * those modules pull in node APIs):
 *  - `src/main/utils/security.ts` → PROTECTED_PROCESSES / isProcessProtected
 *  - `src/main/services/process-manager.ts` → CRITICAL_SERVICES
 *
 * Names are copied verbatim. `Get-Process` reports names without the `.exe`
 * suffix, so comparisons are extension-less and case-insensitive, exactly like
 * `isProcessProtected` does in the backend.
 */
export const PROTECTED_PROCESS_NAMES: readonly string[] = [
  'system',
  'smss.exe',
  'csrss.exe',
  'wininit.exe',
  'winlogon.exe',
  'lsass.exe',
  'lsm.exe',
  'services.exe',
  'explorer.exe',
  'svchost.exe',
  'dwm.exe',
  'conhost.exe',
  'spoolsv.exe',
  'taskhostw.exe',
  'fontdrvhost.exe',
  'memory compression',
  'registry',
  'secure system',
  'audiodg.exe',
  'sihost.exe',
  'ctfmon.exe',
  'wudfhost.exe',
  'msmpeng.exe',
  'nissrv.exe',
  'securityhealthservice.exe',
  'nitroflow.exe'
]

/** Services the backend refuses to stop or disable (CRITICAL_SERVICES). */
export const CRITICAL_SERVICE_NAMES: readonly string[] = [
  'windefend',
  'wuauserv',
  'bits',
  'cryptsvc',
  'eventlog',
  'lsa',
  'samss',
  'schedule',
  'spooler',
  'rpcss',
  'rpceptmapper',
  'dcomlaunch',
  'lsm',
  'plugplay',
  'power',
  'profsvc',
  'bfe',
  'mpssvc',
  'dhcp',
  'dnscache',
  'nsi',
  'lanmanworkstation',
  'keyiso',
  'trustedinstaller',
  'usermanager',
  'systemeventsbroker',
  'timebrokersvc',
  'gpsvc',
  'winmgmt',
  'wscsvc',
  'securityhealthservice',
  'sgrmbroker'
]

/** Lower-case name without the `.exe` suffix, as `Get-Process` reports it. */
export function processBaseName(name: string): string {
  return name.trim().toLowerCase().replace(/\.exe$/, '')
}

const PROTECTED_BASENAMES = new Set(PROTECTED_PROCESS_NAMES.map(processBaseName))
const CRITICAL_SERVICE_BASENAMES = new Set(CRITICAL_SERVICE_NAMES.map(processBaseName))

export function isProtectedProcessName(name: string): boolean {
  return PROTECTED_BASENAMES.has(processBaseName(name))
}

/**
 * A process named after a critical service is treated as critical too. This is
 * a defensive extra: the backend already rejects those services by name.
 */
export function isCriticalServiceName(name: string): boolean {
  return CRITICAL_SERVICE_BASENAMES.has(processBaseName(name))
}

/**
 * The only gate the UI uses before offering a kill. `canTerminate` comes from
 * the backend (protected names + NitroFlow's own PID); the local lists are a
 * second barrier in case a stale or mocked list reaches the renderer.
 */
export function canKillProcess(process: ProcessInfo): boolean {
  return (
    process.canTerminate &&
    !isProtectedProcessName(process.name) &&
    !isCriticalServiceName(process.name) &&
    Number.isInteger(process.pid) &&
    process.pid > 0
  )
}

/** Why a process cannot be terminated, in user-facing Spanish. */
export function protectionReason(process: ProcessInfo): string {
  if (isProtectedProcessName(process.name)) return 'Proceso esencial de Windows'
  if (isCriticalServiceName(process.name)) return 'Servicio crítico de Windows'
  if (!process.canTerminate) return 'Marcado como no terminable por el sistema'
  return 'Protegido'
}