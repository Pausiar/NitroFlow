import { useState } from 'react'
import type { FormEvent } from 'react'
import { Globe, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Badge } from '../../ui/Badge'
import { Button, IconButton } from '../../ui/Button'
import { TextField } from '../../ui/TextField'
import { MAX_HOSTS, validateHost, validatePort } from './hosts'
import type { ProbeHost } from './hosts'
import { Panel } from './parts'

interface Props {
  hosts: ProbeHost[]
  disabled: boolean
  /** Devuelve un mensaje de error si no se pudo añadir (duplicado, límite…). */
  onAdd: (host: string, port: number) => string | null
  onRemove: (id: string) => void
  onReset: () => void
  className?: string
}

/** Alta y baja de hosts con validación previa: al núcleo solo llega lo válido. */
export function HostEditor({ hosts, disabled, onAdd, onRemove, onReset, className = '' }: Props) {
  const [hostText, setHostText] = useState('')
  const [portText, setPortText] = useState('443')
  const [error, setError] = useState<string | null>(null)

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const host = validateHost(hostText)
    if (!host.ok) {
      setError(host.error)
      return
    }
    const port = validatePort(portText)
    if (!port.ok) {
      setError(port.error)
      return
    }
    const addError = onAdd(host.host, port.port)
    if (addError) {
      setError(addError)
      return
    }
    setError(null)
    setHostText('')
  }

  return (
    <Panel
      title="Hosts del sondeo"
      className={className}
      actions={
        <div className="flex items-center gap-2">
          <Badge tone={hosts.length >= MAX_HOSTS ? 'warning' : 'neutral'}>
            {hosts.length}/{MAX_HOSTS}
          </Badge>
          <Button size="sm" variant="ghost" onClick={onReset} disabled={disabled}>
            <RotateCcw size={13} />
            Restaurar
          </Button>
        </div>
      }
    >
      <form onSubmit={submit} className="flex flex-wrap items-start gap-2">
        <div className="min-w-[12rem] flex-1">
          <TextField
            icon={Globe}
            type="text"
            value={hostText}
            placeholder="ejemplo.com o 1.1.1.1"
            aria-label="Host a sondear"
            aria-invalid={error !== null}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            onChange={(event) => {
              setHostText(event.target.value)
              if (error) setError(null)
            }}
          />
        </div>
        <div className="w-24">
          <TextField
            type="text"
            inputMode="numeric"
            value={portText}
            placeholder="443"
            aria-label="Puerto TCP"
            autoComplete="off"
            disabled={disabled}
            onChange={(event) => {
              setPortText(event.target.value)
              if (error) setError(null)
            }}
          />
        </div>
        <Button type="submit" variant="primary" disabled={disabled || hosts.length >= MAX_HOSTS}>
          <Plus size={14} />
          Añadir
        </Button>
      </form>

      {error ? (
        <p className="mt-1.5 text-[11px] text-fluent-error" role="alert">
          {error}
        </p>
      ) : (
        <p className="mt-1.5 text-[11px] text-fluent-textMuted">
          Nombre DNS o IPv4 y puerto TCP (1-65535). Se sondea la conexión real, no se aplica ningún
          cambio en la red.
        </p>
      )}

      <div className="mt-3 max-h-64 overflow-y-auto">
        {hosts.length === 0 ? (
          <p className="rounded-fluent border border-fluent-border bg-fluent-card p-3 text-xs text-fluent-textMuted">
            No hay hosts. Añade uno arriba o restaura los predeterminados para poder sondear.
          </p>
        ) : (
          <ul className="divide-y divide-fluent-border/50">
            {hosts.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-2 py-1.5">
                <span className="min-w-0 flex-1 truncate text-sm text-fluent-text" title={entry.host}>
                  {entry.host}
                </span>
                <Badge tone="neutral">:{entry.port}</Badge>
                <IconButton
                  label={`Quitar ${entry.host}:${entry.port}`}
                  onClick={() => onRemove(entry.id)}
                  disabled={disabled}
                >
                  <Trash2 size={14} />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}
