import { isUnavailable } from '../../../lib/rust'
import type { RustResult } from '../../../../../shared/types'

/**
 * Extracts the payload of a RustResult. The IPC layer resolves (never rejects)
 * with {available:false,error} when the core is missing or fails, and with a
 * legacy {success:false,error} envelope when the payload itself is rejected.
 * Both become a thrown Error so callers have a single failure path.
 */
export function unwrapRustResult<T>(result: RustResult<T> | undefined | null): T {
  if (result === undefined || result === null) {
    throw new Error('La API de Electron no está disponible en este entorno.')
  }
  if (isUnavailable(result)) {
    throw new Error(result.error)
  }
  const envelope = result as { success?: boolean; error?: string }
  if (envelope.success === false) {
    throw new Error(envelope.error ?? 'Petición inválida')
  }
  return result as T
}