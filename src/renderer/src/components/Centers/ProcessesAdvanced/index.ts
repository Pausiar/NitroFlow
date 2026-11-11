export { ProcessesAdvancedCenter } from './ProcessesAdvancedCenter'
export { useProcessList } from './useProcessList'
export type { KillOutcome, KillFailure } from './useProcessList'
export {
  canKillProcess,
  isProtectedProcessName,
  isCriticalServiceName,
  processBaseName,
  protectionReason,
  PROTECTED_PROCESS_NAMES,
  CRITICAL_SERVICE_NAMES
} from './protection'