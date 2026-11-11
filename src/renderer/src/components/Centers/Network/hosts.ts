import type { RustProbeHost } from '../../../../../shared/types'

export interface ProbeHost extends RustProbeHost {
  id: string
}

/** Límite real del núcleo: `network_probe` rechaza más de 64 hosts por petición. */
export const MAX_HOSTS = 64

const STORAGE_KEY = 'nitroflow.centers.network.hosts.v1'

export const DEFAULT_HOSTS: ProbeHost[] = [
  { id: 'default-cloudflare-ip', host: '1.1.1.1', port: 443 },
  { id: 'default-cloudflare-name', host: 'one.one.one.one', port: 443 },
  { id: 'default-google', host: 'google.com', port: 443 }
]

export type HostValidation = { ok: true; host: string } | { ok: false; error: string }
export type PortValidation = { ok: true; port: number } | { ok: false; error: string }

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/

/**
 * Valida y normaliza un host antes de enviarlo al núcleo. El sondeo construye
 * `host:puerto`, así que una IPv6 literal no es representable y se rechaza con
 * un motivo explícito en lugar de fallar de forma opaca.
 */
export function validateHost(raw: string): HostValidation {
  const value = raw.trim()
  if (value.length === 0) return { ok: false, error: 'Escribe un nombre DNS o una dirección IPv4.' }
  if (value.length > 253) return { ok: false, error: 'El host no puede superar 253 caracteres.' }
  if (/\s/.test(value)) return { ok: false, error: 'El host no puede contener espacios.' }
  if (value.includes('://')) {
    return { ok: false, error: 'Escribe solo el host, sin «http://» ni «https://».' }
  }
  if (/[/?#@]/.test(value)) {
    return { ok: false, error: 'Escribe solo el host, sin rutas, parámetros ni credenciales.' }
  }
  if (value.includes(':')) {
    return {
      ok: false,
      error: 'Las IPv6 literales no son compatibles con el sondeo; usa un nombre DNS o una IPv4.'
    }
  }
  if (value.includes('_')) {
    return { ok: false, error: 'El host no puede contener guiones bajos.' }
  }

  const lower = value.toLowerCase()
  if (IPV4.test(lower)) {
    const octets = lower.split('.').map((part) => Number(part))
    if (octets.some((octet) => octet < 0 || octet > 255)) {
      return { ok: false, error: 'IPv4 inválida: cada octeto debe estar entre 0 y 255.' }
    }
    return { ok: true, host: lower }
  }

  const labels = lower.replace(/\.$/, '').split('.')
  if (labels.every((label) => /^\d+$/.test(label))) {
    return { ok: false, error: 'Dirección IP incompleta o inválida.' }
  }
  if (labels.some((label) => !LABEL.test(label))) {
    return {
      ok: false,
      error: 'Nombre DNS inválido: letras, números y guiones, sin empezar ni acabar en guion.'
    }
  }
  return { ok: true, host: lower }
}

export function validatePort(raw: string): PortValidation {
  const value = raw.trim()
  if (value.length === 0) return { ok: false, error: 'Escribe un puerto.' }
  if (!/^\d+$/.test(value)) return { ok: false, error: 'El puerto debe ser un número entero.' }
  const port = Number(value)
  if (port < 1 || port > 65535) {
    return { ok: false, error: 'El puerto debe estar entre 1 y 65535.' }
  }
  return { ok: true, port }
}

export function hostKey(host: string, port: number): string {
  return `${host.toLowerCase()}:${port}`
}

export function newHostId(): string {
  return `host-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** Carga la lista guardada; si está corrupta o vacía, vuelve a los predeterminados. */
export function loadHosts(): ProbeHost[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_HOSTS
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return DEFAULT_HOSTS
    const seen = new Set<string>()
    const hosts: ProbeHost[] = []
    for (const entry of parsed) {
      if (typeof entry !== 'object' || entry === null) continue
      const item = entry as Partial<ProbeHost>
      if (typeof item.host !== 'string' || typeof item.port !== 'number') continue
      const host = validateHost(item.host)
      const port = validatePort(String(item.port))
      if (!host.ok || !port.ok) continue
      const key = hostKey(host.host, port.port)
      if (seen.has(key)) continue
      seen.add(key)
      hosts.push({ id: newHostId(), host: host.host, port: port.port })
      if (hosts.length >= MAX_HOSTS) break
    }
    return hosts.length > 0 ? hosts : DEFAULT_HOSTS
  } catch {
    return DEFAULT_HOSTS
  }
}

export function saveHosts(hosts: ProbeHost[]): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(hosts.map(({ host, port }) => ({ host, port })))
    )
  } catch {
    // Sin almacenamiento: la lista sigue viva en memoria durante la sesión.
  }
}
