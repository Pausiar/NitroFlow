import { Cpu, MemoryStick, HardDrive, Monitor, Thermometer, Clock } from 'lucide-react'
import type {
  RustSystemInfo,
  SystemMetrics,
  DiskMetrics,
  TemperatureMetrics
} from '../../../../../shared/types'
import { formatBytes } from '../../../lib/format'
import { Badge } from '../../ui/Badge'
import {
  Meter,
  Section,
  Sparkline,
  StatRow,
  UnavailableNote,
  num,
  percent,
  text,
  usageTone,
  formatUptime
} from './parts'

interface MiniStatProps {
  label: string
  value: string
  hint?: string
}

function MiniStat({ label, value, hint }: MiniStatProps) {
  return (
    <div className="rounded-fluent border border-fluent-border bg-fluent-card px-2.5 py-2">
      <p className="text-[11px] uppercase tracking-wide text-fluent-textMuted">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-fluent-text">{value}</p>
      {hint && <p className="text-[11px] text-fluent-textMuted">{hint}</p>}
    </div>
  )
}

interface SectionsProps {
  info: RustSystemInfo | null
  metrics: SystemMetrics | null
}

export function CpuSection({ info, metrics }: SectionsProps) {
  const model = text(info?.cpu.model) ?? text(metrics?.cpu.model)
  const cores = num(info?.cpu.cores) ?? num(metrics?.cpu.coreCount)
  const threads = num(info?.cpu.threads) ?? num(metrics?.cpu.logicalCount)
  const speed = num(metrics?.cpu.speed)
  const liveUsage = num(metrics?.cpu.usagePercent)
  const usage = liveUsage ?? num(info?.cpu.usagePercent)

  return (
    <Section
      title="Procesador"
      icon={Cpu}
      actions={
        usage !== null ? (
          <Badge tone={usageTone(usage) === 'accent' ? 'neutral' : usageTone(usage)}>
            {percent(usage)}
          </Badge>
        ) : undefined
      }
    >
      <p className="break-words text-sm font-medium text-fluent-text">
        {model ?? 'Modelo no disponible'}
      </p>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <MiniStat label="Núcleos" value={cores === null ? '—' : String(cores)} hint="físicos" />
        <MiniStat label="Hilos" value={threads === null ? '—' : String(threads)} hint="lógicos" />
        <MiniStat
          label="Frecuencia"
          value={speed === null ? '—' : `${speed.toFixed(2)} GHz`}
          hint={speed === null ? 'sin dato' : 'nominal'}
        />
      </div>

      <div className="mt-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs text-fluent-textMuted">
            {liveUsage !== null ? 'Uso en directo' : 'Uso (última lectura del núcleo)'}
          </span>
          <span className="text-lg font-semibold tabular-nums text-fluent-text">
            {percent(usage)}
          </span>
        </div>
        <div className="mt-1.5">
          <Meter value={usage} label="Uso de CPU" tone={usageTone(usage)} />
        </div>
        <div className="mt-2">
          <Sparkline data={metrics?.cpu.history ?? []} label="Historial de uso de CPU" />
        </div>
      </div>
    </Section>
  )
}

export function RamSection({ info, metrics }: SectionsProps) {
  // El núcleo trabaja en bytes; el monitor del sistema en MB. Se prioriza el
  // núcleo y solo se usa el monitor cuando aquel no está disponible.
  const total = num(info?.memory.totalBytes) ?? mbToBytes(metrics?.ram.totalMB)
  const used = num(info?.memory.usedBytes) ?? mbToBytes(metrics?.ram.usedMB)
  const available = num(info?.memory.availableBytes) ?? mbToBytes(metrics?.ram.freeMB)
  const usagePercent =
    num(metrics?.ram.usagePercent) ??
    (total !== null && used !== null && total > 0 ? (used / total) * 100 : null)

  return (
    <Section
      title="Memoria física"
      icon={MemoryStick}
      actions={
        usagePercent !== null ? (
          <Badge tone={usageTone(usagePercent) === 'accent' ? 'neutral' : usageTone(usagePercent)}>
            {percent(usagePercent)}
          </Badge>
        ) : undefined
      }
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-fluent-textMuted">En uso</span>
        <span className="text-lg font-semibold tabular-nums text-fluent-text">
          {formatBytes(used)}
          <span className="ml-1 text-xs font-normal text-fluent-textMuted">
            de {formatBytes(total)}
          </span>
        </span>
      </div>
      <div className="mt-1.5">
        <Meter value={usagePercent} label="Uso de memoria" tone={usageTone(usagePercent)} />
      </div>

      <div className="mt-3">
        <StatRow label="Total instalada" value={formatBytes(total)} />
        <StatRow label="Disponible" value={formatBytes(available)} />
        <StatRow
          label="Fuente"
          value={info ? 'Núcleo Rust' : metrics ? 'Monitor de sistema' : '—'}
          hint={info ? 'lectura bajo demanda' : metrics ? 'muestreo continuo' : undefined}
        />
      </div>

      <div className="mt-2">
        <Sparkline
          data={metrics?.ram.history ?? []}
          label="Historial de uso de memoria"
          className="text-fluent-success"
        />
      </div>
    </Section>
  )
}

function mbToBytes(value: number | undefined): number | null {
  const parsed = num(value)
  return parsed === null ? null : parsed * 1024 * 1024
}

export function SystemSection({
  info,
  coreVersion
}: {
  info: RustSystemInfo | null
  coreVersion: string | null
}) {
  return (
    <Section title="Sistema" icon={Monitor}>
      <StatRow label="Edición" value={text(info?.os.caption) ?? '—'} />
      <StatRow label="Versión" value={text(info?.os.version) ?? '—'} />
      <StatRow label="Compilación" value={text(info?.os.build) ?? '—'} />
      <StatRow
        label="Tiempo encendido"
        value={formatUptime(num(info?.uptimeSeconds))}
        hint="desde el último arranque"
      />
      <StatRow label="Núcleo Rust" value={coreVersion ?? 'no disponible'} />
      <p className="mt-2 flex items-start gap-1.5 text-[11px] text-fluent-textMuted">
        <Clock size={12} className="mt-0.5 flex-shrink-0" />
        El tiempo encendido lo informa Windows; si no lo expone, se muestra «—».
      </p>
    </Section>
  )
}

export function DisksSection({
  disks,
  className = ''
}: {
  disks: DiskMetrics[]
  className?: string
}) {
  return (
    <Section title="Unidades fijas" icon={HardDrive} className={className}>
      {disks.length === 0 ? (
        <UnavailableNote
          icon={HardDrive}
          title="Sin unidades que mostrar"
          description="El monitor de sistema no devolvió unidades fijas. En Windows se leen con Win32_LogicalDisk; si la consulta falla, no se inventan discos."
        />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-fluent-border text-xs text-fluent-textMuted">
                  <th scope="col" className="py-1.5 pr-3 text-left font-medium">
                    Unidad
                  </th>
                  <th scope="col" className="px-3 py-1.5 text-right font-medium">
                    Capacidad
                  </th>
                  <th scope="col" className="px-3 py-1.5 text-right font-medium">
                    Usado
                  </th>
                  <th scope="col" className="px-3 py-1.5 text-right font-medium">
                    Libre
                  </th>
                  <th scope="col" className="w-32 py-1.5 pl-3 text-left font-medium">
                    Ocupación
                  </th>
                </tr>
              </thead>
              <tbody>
                {disks.map((disk) => (
                  <tr key={disk.drive} className="border-b border-fluent-border/50 last:border-b-0">
                    <td className="py-2 pr-3">
                      <span className="font-medium text-fluent-text">{disk.drive}</span>
                      <span className="ml-2 text-xs text-fluent-textMuted">
                        {text(disk.label) ?? ''}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-fluent-text">
                      {disk.totalGB.toFixed(1)} GB
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-fluent-text">
                      {disk.usedGB.toFixed(1)} GB
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-fluent-textMuted">
                      {disk.freeGB.toFixed(1)} GB
                    </td>
                    <td className="py-2 pl-3">
                      <div className="flex items-center gap-2">
                        <Meter
                          value={num(disk.usagePercent)}
                          label={`Ocupación de ${disk.drive}`}
                          tone={usageTone(num(disk.usagePercent))}
                        />
                        <span className="w-9 flex-shrink-0 text-right text-xs tabular-nums text-fluent-textMuted">
                          {percent(num(disk.usagePercent))}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-fluent-textMuted">
            Capacidad y ocupación reales del monitor. No expone velocidad de lectura/escritura, así
            que no se muestra ninguna cifra de throughput.
          </p>
        </>
      )}
    </Section>
  )
}

export function GpusSection() {
  return (
    <Section title="Tarjetas gráficas" icon={Monitor}>
      <UnavailableNote
        icon={Monitor}
        title="No disponible en este equipo"
        description="NitroFlow no tiene una fuente real de inventario de GPU: el monitor de sistema no consulta los adaptadores gráficos y el núcleo Rust no expone ese método. Puedes verlo en el Administrador de dispositivos o con «dxdiag»."
      />
    </Section>
  )
}

export function TemperaturesSection({ sensors }: { sensors: TemperatureMetrics[] }) {
  const real = sensors.filter((sensor) => num(sensor.temperatureCelsius) !== null)
  return (
    <Section title="Temperaturas" icon={Thermometer}>
      {real.length === 0 ? (
        <UnavailableNote
          icon={Thermometer}
          title="No disponible en este equipo"
          description="El monitor de NitroFlow no lee sensores térmicos: Windows no los expone sin un controlador de terceros (por ejemplo, los del fabricante de la placa). No se muestran temperaturas estimadas."
        />
      ) : (
        <div>
          {real.map((sensor) => (
            <StatRow
              key={sensor.name}
              label={text(sensor.name) ?? 'Sensor'}
              value={`${(num(sensor.temperatureCelsius) ?? 0).toFixed(1)} °C`}
            />
          ))}
        </div>
      )}
    </Section>
  )
}
