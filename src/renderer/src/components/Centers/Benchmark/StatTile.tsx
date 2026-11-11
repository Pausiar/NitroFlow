interface Props {
  label: string
  value: string
  unit?: string
  hint?: string
}

/** Compact stat tile: deliberately small, no hero numbers. */
export function StatTile({ label, value, unit, hint }: Props) {
  return (
    <div className="rounded-fluent bg-fluent-card p-3">
      <p className="text-xs text-fluent-textMuted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-fluent-text">
        {value}
        {unit && <span className="ml-1 text-xs font-normal text-fluent-textMuted">{unit}</span>}
      </p>
      {hint && <p className="mt-0.5 text-xs text-fluent-textMuted">{hint}</p>}
    </div>
  )
}