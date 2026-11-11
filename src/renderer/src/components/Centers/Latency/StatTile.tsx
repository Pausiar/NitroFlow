interface Props {
  label: string
  value: string
  hint?: string
}

/** Compact stat tile: deliberately small, no hero numbers. */
export function StatTile({ label, value, hint }: Props) {
  return (
    <div className="rounded-fluent bg-fluent-card p-3">
      <p className="text-xs text-fluent-textMuted">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-fluent-text">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-fluent-textMuted">{hint}</p>}
    </div>
  )
}