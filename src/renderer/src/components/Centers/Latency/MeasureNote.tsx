/**
 * Visible "what it measures / what it does not measure" note. Every latency
 * figure must carry one: the product spec forbids any mouse-to-photon or
 * display-latency claim.
 */
export function MeasureNote({ measures, notMeasures }: { measures: string; notMeasures: string }) {
  return (
    <div className="space-y-1 rounded-fluent bg-fluent-card p-2.5 text-xs text-fluent-textMuted">
      <p>
        <span className="font-medium text-fluent-text">Mide:</span> {measures}
      </p>
      <p>
        <span className="font-medium text-fluent-text">No mide:</span> {notMeasures}
      </p>
    </div>
  )
}