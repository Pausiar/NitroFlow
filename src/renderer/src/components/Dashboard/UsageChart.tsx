import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts'

type Tone = 'accent' | 'success'

interface Props {
  data: number[]
  tone: Tone
  label: string
}

const TONES: Record<Tone, string> = {
  accent: 'text-fluent-accent',
  success: 'text-fluent-success'
}

export function UsageChart({ data, tone, label }: Props) {
  const chartData = data.map((value, index) => ({ index, value }))

  if (chartData.length < 2) {
    return (
      <div className="flex h-32 items-center justify-center text-xs text-fluent-textMuted">
        Recopilando datos…
      </div>
    )
  }

  // Recharts paints SVG attributes, not classes, so every stroke/fill resolves
  // through currentColor to inherit the fluent token class on the wrapper.
  return (
    <div className={`h-32 ${TONES[tone]}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
          <XAxis dataKey="index" hide />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 50, 100]}
            width={26}
            axisLine={false}
            tickLine={false}
            tick={{ fill: 'currentColor', fontSize: 10 }}
            className="text-fluent-textMuted"
          />
          <Tooltip
            cursor={{ stroke: 'currentColor', strokeOpacity: 0.3 }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <div className="rounded-fluent border border-fluent-border bg-fluent-card px-2 py-1 shadow-fluent">
                  <p className="text-xs font-medium tabular-nums text-fluent-text">
                    {String(payload[0].value)}%
                  </p>
                  <p className="text-[10px] text-fluent-textMuted">{label}</p>
                </div>
              ) : null
            }
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="currentColor"
            strokeWidth={1.5}
            fill="currentColor"
            fillOpacity={0.1}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}