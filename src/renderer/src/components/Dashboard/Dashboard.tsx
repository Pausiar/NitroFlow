import { useEffect } from 'react'
import { useAppStore } from '../../store/app.store'
import { MetricCard } from './MetricCard'
import { UsageChart } from './UsageChart'
import { DiskList } from './DiskList'
import { QuickActions } from './QuickActions'
import { PageHeader } from '../ui/PageHeader'
import { Badge } from '../ui/Badge'
import { Cpu, MemoryStick, HardDrive, Activity } from 'lucide-react'

export function Dashboard() {
  const { metrics, setMetrics } = useAppStore()

  useEffect(() => {
    // Fetch initial snapshot
    window.electronAPI?.getMetrics().then((m) => {
      if (m) setMetrics(m as never)
    })
  }, [])

  const cpu = metrics?.cpu
  const ram = metrics?.ram
  const network = metrics?.network
  const disks = metrics?.disk ?? []
  const primaryDisk = disks[0]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Panel de rendimiento"
        description="Estado del sistema en tiempo real"
        actions={
          <Badge tone="success">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-fluent-success" />
            En directo
          </Badge>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          title="CPU"
          value={`${cpu?.usagePercent ?? 0}%`}
          subtitle={cpu?.model ?? '—'}
          icon={Cpu}
          tone={toneFor(cpu?.usagePercent ?? 0)}
          progress={cpu?.usagePercent ?? 0}
        />
        <MetricCard
          title="RAM"
          value={`${ram?.usagePercent ?? 0}%`}
          subtitle={ram ? `${(ram.usedMB / 1024).toFixed(1)} / ${(ram.totalMB / 1024).toFixed(1)} GB` : '—'}
          icon={MemoryStick}
          tone={toneFor(ram?.usagePercent ?? 0)}
          progress={ram?.usagePercent ?? 0}
        />
        <MetricCard
          title={primaryDisk ? `Disco ${primaryDisk.drive}` : 'Disco'}
          value={`${primaryDisk?.usagePercent ?? 0}%`}
          subtitle={primaryDisk ? `${primaryDisk.freeGB} GB libres` : '—'}
          icon={HardDrive}
          tone={toneFor(primaryDisk?.usagePercent ?? 0)}
          progress={primaryDisk?.usagePercent ?? 0}
        />
        <MetricCard
          title="Red"
          value={network?.available ? `${network.downloadKBs} KB/s` : 'No disponible'}
          subtitle={network?.available ? network.adapter : 'Windows no expone contadores de red'}
          icon={Activity}
          tone="accent"
        />
      </div>

      <div className={`grid gap-3 ${disks.length > 0 ? 'xl:grid-cols-3' : ''}`}>
        <section className={`card ${disks.length > 0 ? 'xl:col-span-2' : ''}`}>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-fluent-textMuted">
            Historial
          </h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-fluent-accent" />
                <span className="text-xs font-medium text-fluent-text">CPU</span>
              </div>
              <UsageChart data={cpu?.history ?? []} tone="accent" label="CPU %" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-fluent-success" />
                <span className="text-xs font-medium text-fluent-text">RAM</span>
              </div>
              <UsageChart data={ram?.history ?? []} tone="success" label="RAM %" />
            </div>
          </div>
        </section>

        {disks.length > 0 && (
          <section className="card">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-fluent-textMuted">
              Discos
            </h2>
            <div className="mt-3">
              <DiskList disks={disks} />
            </div>
          </section>
        )}
      </div>

      <QuickActions />
    </div>
  )
}

function toneFor(pct: number): 'success' | 'warning' | 'error' {
  if (pct < 60) return 'success'
  if (pct < 80) return 'warning'
  return 'error'
}