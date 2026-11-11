import type { DiskMetrics } from '../../../../shared/types'

interface Props {
  disks: DiskMetrics[]
}

function barColor(usagePercent: number): string {
  if (usagePercent > 85) return 'bg-fluent-error'
  if (usagePercent > 70) return 'bg-fluent-warning'
  return 'bg-fluent-accent'
}

export function DiskList({ disks }: Props) {
  return (
    <div className="space-y-3.5">
      {disks.map((disk) => (
        <div key={disk.drive}>
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="flex-shrink-0 text-xs font-semibold tabular-nums text-fluent-text">
                {disk.drive}
              </span>
              <span className="truncate text-xs text-fluent-textMuted">{disk.label || disk.drive}</span>
            </div>
            <span className="flex-shrink-0 text-xs font-semibold tabular-nums text-fluent-text">
              {disk.usagePercent}%
            </span>
          </div>

          <div
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fluent-border"
            role="progressbar"
            aria-label={`Uso del disco ${disk.drive}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={disk.usagePercent}
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${barColor(disk.usagePercent)}`}
              style={{ width: `${disk.usagePercent}%` }}
            />
          </div>

          <p className="mt-1 truncate text-xs tabular-nums text-fluent-textMuted">
            {disk.usedGB.toFixed(1)} / {disk.totalGB.toFixed(1)} GB
            <span className="mx-1.5">·</span>
            {disk.freeGB.toFixed(1)} GB libres
          </p>
        </div>
      ))}
    </div>
  )
}