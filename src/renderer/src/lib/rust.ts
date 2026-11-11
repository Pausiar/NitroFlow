import type { RustUnavailable } from '../../../shared/types'

export function isUnavailable(value: unknown): value is RustUnavailable {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { available?: unknown }).available === false
  )
}