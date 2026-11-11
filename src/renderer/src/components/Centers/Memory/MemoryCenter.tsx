import { useState } from 'react'
import { Eraser, RefreshCw, ShieldAlert, Timer } from 'lucide-react'
import { useAppStore } from '../../../store/app.store'
import { formatBytes } from '../../../lib/format'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { PageHeader } from '../../ui/PageHeader'
import { Switch } from '../../ui/Switch'
import { TextField } from '../../ui/TextField'
import {
  AUTO_COOLDOWN_MS,
  MAX_AUTO_FAILURES,
  MAX_THRESHOLD_MB,
  MIN_THRESHOLD_MB,
  MEMORY_INTERVALS,
  useMemoryMonitor
} from './useMemoryMonitor'
import {
  CompositionBar,
  CoreBanner,
  MemoryStat,
  Panel,
  PurgeLog,
  TrendChart,
  num,
  sinceLabel
} from './parts'

/**
 * Centro de Memoria (estilo ISLC).
 *
 * Contadores reales del núcleo Rust, sondeo local opcional y vaciado de la
 * caché standby manual o automático. El automático usa el mismo contrato que el
 * manual, con umbral configurable, enfriamiento fijo y confirmación al activarlo.
 */
export function MemoryCenter() {
  const requestConfirm = useAppStore((state) => state.requestConfirm)
  const addNotification = useAppStore((state) => state.addNotification)
  const monitor = useMemoryMonitor()
  const { config, info, log } = monitor

  const [thresholdText, setThresholdText] = useState(String(config.thresholdMB))
  const thresholdNumber = Number(thresholdText)
  const thresholdValid =
    thresholdText.trim() !== '' &&
    Number.isInteger(thresholdNumber) &&
    thresholdNumber >= MIN_THRESHOLD_MB &&
    thresholdNumber <= MAX_THRESHOLD_MB

  const totalBytes = num(info?.totalBytes)
  const availableBytes = num(info?.availableBytes)
  const thresholdBytes = config.thresholdMB * 1024 * 1024
  const lastPurge = log[0] ?? null
  const cooldownLeft =
    monitor.lastPurgeAt === null
      ? 0
      : Math.max(0, AUTO_COOLDOWN_MS - (Date.now() - monitor.lastPurgeAt))

  const onThresholdChange = (value: string): void => {
    setThresholdText(value)
    const parsed = Number(value)
    if (
      value.trim() !== '' &&
      Number.isInteger(parsed) &&
      parsed >= MIN_THRESHOLD_MB &&
      parsed <= MAX_THRESHOLD_MB
    ) {
      monitor.setThresholdMB(parsed)
    }
  }

  const onManualPurge = async (): Promise<void> => {
    const confirmed = await requestConfirm({
      title: '¿Vaciar la caché standby?',
      description:
        'Se vacía la lista de páginas en espera (standby) que Windows usa como caché de archivos y programas. Es seguro y no cierra aplicaciones ni borra datos, pero el sistema tendrá que volver a leer desde disco: puede notar tirones momentáneos. Requiere privilegios de administrador; si el núcleo no los tiene, el error se mostrará tal cual.',
      confirmLabel: 'Vaciar standby',
      variant: 'warning'
    })
    if (!confirmed) return
    await monitor.purge(false)
  }

  const onAutoChange = async (next: boolean): Promise<void> => {
    if (!next) {
      monitor.setAutoPurge(false)
      return
    }
    const confirmed = await requestConfirm({
      title: '¿Activar el vaciado automático?',
      description: `Cuando la memoria disponible baje de ${config.thresholdMB} MB, NitroFlow vaciará la caché standby sin volver a preguntar, como máximo una vez cada ${
        AUTO_COOLDOWN_MS / 1000
      } s. Puede provocar tirones momentáneos. Solo funciona mientras esta vista esté abierta y el sondeo activo; si el núcleo falla ${MAX_AUTO_FAILURES} veces seguidas, se desactiva solo.`,
      confirmLabel: 'Activar',
      variant: 'warning'
    })
    if (!confirmed) return
    monitor.setAutoPurge(true)
  }

  const onPollingChange = (next: boolean): void => {
    monitor.setPolling(next)
    if (!next && config.autoPurge) {
      monitor.setAutoPurge(false)
      addNotification({
        type: 'info',
        message: 'Vaciado automático detenido: necesita el sondeo de memoria activo.'
      })
    }
  }

  const autoStatus = !config.autoPurge
    ? 'Desactivado'
    : monitor.purging
      ? 'Vaciando ahora…'
      : cooldownLeft > 0
        ? `Enfriamiento: ${Math.ceil(cooldownLeft / 1000)} s`
        : availableBytes !== null && availableBytes < thresholdBytes
          ? 'Umbral alcanzado: se vaciará en la próxima lectura'
          : 'Esperando a que la disponible baje del umbral'

  return (
    <div className="space-y-4">
      <PageHeader
        title="Memoria"
        description="Caché standby, páginas modificadas y commit, con vaciado manual o automático"
        actions={
          <>
            <Badge tone={config.polling ? 'success' : 'neutral'}>
              {config.polling ? (
                <>
                  <span className="live-dot h-1.5 w-1.5 rounded-full bg-fluent-success" />
                  Sondeo cada {config.intervalMs / 1000} s
                </>
              ) : (
                'Sondeo detenido'
              )}
            </Badge>
            <Button size="sm" onClick={() => void monitor.refresh()} disabled={monitor.loading}>
              <RefreshCw size={13} className={monitor.loading ? 'animate-spin' : undefined} />
              Actualizar
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => void onManualPurge()}
              disabled={monitor.purging || monitor.error !== null}
              title={
                monitor.error !== null
                  ? 'Sin núcleo Rust no se puede vaciar la caché standby'
                  : undefined
              }
            >
              <Eraser size={13} />
              {monitor.purging ? 'Vaciando…' : 'Vaciar standby'}
            </Button>
          </>
        }
      />

      {monitor.error && (
        <CoreBanner
          error={monitor.error}
          onRetry={() => void monitor.refresh()}
          retrying={monitor.loading}
        />
      )}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MemoryStat
          label="Disponible"
          value={availableBytes}
          emphasis
          hint={
            totalBytes !== null && availableBytes !== null && totalBytes > 0
              ? `${((availableBytes / totalBytes) * 100).toFixed(1)}% de ${formatBytes(totalBytes)}`
              : undefined
          }
        />
        <MemoryStat
          label="Standby (caché)"
          value={num(info?.standbyBytes)}
          hint="páginas en espera, se pueden liberar"
        />
        <MemoryStat
          label="Modificado"
          value={num(info?.modifiedBytes)}
          hint="pendiente de escribir en disco"
        />
        <MemoryStat
          label="Commit"
          value={num(info?.commitBytes)}
          hint="memoria comprometida por los procesos"
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Panel title="Reparto de la memoria física" className="xl:col-span-2">
          <CompositionBar
            totalBytes={totalBytes}
            availableBytes={availableBytes}
            standbyBytes={num(info?.standbyBytes)}
          />
          <p className="mt-3 text-[11px] text-fluent-textMuted">
            Total instalada: {formatBytes(totalBytes)}. Las páginas modificadas no forman parte de
            este reparto: están pendientes de escritura y Windows las gestiona por su cuenta.
          </p>
        </Panel>

        <Panel title="Sondeo y vaciado automático">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-fluent-text">Actualización automática</span>
            <Switch
              checked={config.polling}
              onChange={onPollingChange}
              label="Actualización automática de los contadores"
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <label htmlFor="memory-interval" className="text-xs text-fluent-textMuted">
              Intervalo
            </label>
            <select
              id="memory-interval"
              className="h-8 rounded-fluent border border-fluent-border bg-fluent-surface px-2 text-sm text-fluent-text focus:border-fluent-accent focus:outline-none focus:ring-2 focus:ring-fluent-accent/25 disabled:opacity-50"
              value={config.intervalMs}
              disabled={!config.polling}
              onChange={(event) => monitor.setIntervalMs(Number(event.target.value))}
            >
              {MEMORY_INTERVALS.map((interval) => (
                <option key={interval} value={interval}>
                  {interval / 1000} s
                </option>
              ))}
            </select>
          </div>

          <div className="mt-3 border-t border-fluent-border pt-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-fluent-text">Vaciado automático</span>
              <Switch
                checked={config.autoPurge}
                onChange={(next) => void onAutoChange(next)}
                label="Vaciado automático de la caché standby"
                disabled={monitor.error !== null}
              />
            </div>

            <div className="mt-2">
              <label htmlFor="memory-threshold" className="text-xs text-fluent-textMuted">
                Umbral de memoria disponible (MB)
              </label>
              <div className="mt-1">
                <TextField
                  id="memory-threshold"
                  type="number"
                  inputMode="numeric"
                  min={MIN_THRESHOLD_MB}
                  max={MAX_THRESHOLD_MB}
                  step={64}
                  value={thresholdText}
                  disabled={!config.autoPurge}
                  aria-invalid={!thresholdValid}
                  onChange={(event) => onThresholdChange(event.target.value)}
                />
              </div>
              {!thresholdValid ? (
                <p className="mt-1 text-[11px] text-fluent-error">
                  Escribe un entero entre {MIN_THRESHOLD_MB} y {MAX_THRESHOLD_MB} MB. Se mantiene el
                  último valor válido ({config.thresholdMB} MB).
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-fluent-textMuted">
                  {totalBytes !== null && totalBytes > 0
                    ? `Equivale al ${((thresholdBytes / totalBytes) * 100).toFixed(1)}% de la RAM instalada. `
                    : ''}
                  Enfriamiento mínimo de {AUTO_COOLDOWN_MS / 1000} s entre vaciados.
                </p>
              )}
            </div>

            <p className="mt-2 flex items-start gap-1.5 text-[11px] text-fluent-textMuted">
              <Timer size={12} className="mt-0.5 flex-shrink-0" />
              {autoStatus}. Solo se ejecuta con esta vista abierta; al cerrarla se detiene.
            </p>

            {monitor.autoError && (
              <p className="mt-2 flex items-start gap-1.5 text-[11px] text-fluent-warning">
                <ShieldAlert size={12} className="mt-0.5 flex-shrink-0" />
                Desactivado tras errores repetidos: {monitor.autoError}
              </p>
            )}
          </div>
        </Panel>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Tendencia de la sesión">
          <TrendChart samples={monitor.samples} onClear={monitor.clearSamples} />
        </Panel>

        <Panel title="Último vaciado">
          {lastPurge === null ? (
            <p className="text-xs text-fluent-textMuted">
              Todavía no has vaciado la caché standby en esta sesión. El resultado se verifica con
              una lectura nueva de los contadores, no con lo que declara el núcleo.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={lastPurge.ok ? 'success' : 'error'}>
                  {lastPurge.ok ? 'Vaciado confirmado' : 'Fallido'}
                </Badge>
                <Badge tone={lastPurge.automatic ? 'accent' : 'neutral'}>
                  {lastPurge.automatic ? 'Automático' : 'Manual'}
                </Badge>
                <span className="text-xs text-fluent-textMuted">
                  {sinceLabel(lastPurge.at)}
                </span>
              </div>
              <p className="text-xs text-fluent-text">{lastPurge.message}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Reading label="Antes" value={formatBytes(lastPurge.beforeBytes)} />
                <Reading label="Después" value={formatBytes(lastPurge.afterBytes)} />
                <Reading
                  label="Diferencia"
                  value={lastPurge.freedBytes === null ? '—' : formatBytes(lastPurge.freedBytes)}
                />
                <Reading
                  label="Standby verificado"
                  value={formatBytes(lastPurge.verifiedStandbyBytes)}
                />
              </div>
              {monitor.purgeError && (
                <p className="break-words rounded-fluent border border-fluent-error/40 bg-fluent-error/5 p-2 text-[11px] text-fluent-error">
                  {monitor.purgeError}
                </p>
              )}
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Registro de vaciados">
        <PurgeLog log={log} />
      </Panel>

      <p className="text-[11px] text-fluent-textMuted">
        Última lectura: {sinceLabel(monitor.readAt)}. Los contadores que Windows no expone se
        muestran como «—»; no se estiman ni se redondean al alza.
      </p>
    </div>
  )
}

function Reading({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-fluent border border-fluent-border bg-fluent-card px-2.5 py-1.5">
      <p className="text-[11px] uppercase tracking-wide text-fluent-textMuted">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-fluent-text">{value}</p>
    </div>
  )
}
