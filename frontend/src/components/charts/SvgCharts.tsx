export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

/** SVG Donut Chart with center KPI, adapted cleanly from the Bolt reference. */
export function DonutChart({
  slices,
  centerLabel,
  centerValue,
  size = 168,
}: {
  slices: DonutSlice[];
  centerLabel: string;
  centerValue: string;
  size?: number;
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const r = size / 2 - 14;
  const c = size / 2;
  let acc = -Math.PI / 2;

  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <svg width={size} height={size} aria-label={`${centerLabel}: ${centerValue}`}>
        <circle cx={c} cy={c} r={r} fill="none" stroke="#E9EEEC" strokeWidth="18" />
        {total > 0 &&
          slices.map((s) => {
            if (s.value <= 0) return null;
            const frac = s.value / total;
            if (frac >= 0.999) {
              return (
                <circle
                  key={s.label}
                  cx={c}
                  cy={c}
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="18"
                />
              );
            }
            const end = acc + frac * Math.PI * 2;
            const large = frac > 0.5 ? 1 : 0;
            const x1 = c + r * Math.cos(acc);
            const y1 = c + r * Math.sin(acc);
            const x2 = c + r * Math.cos(end - 0.02);
            const y2 = c + r * Math.sin(end - 0.02);
            acc = end;
            return (
              <path
                key={s.label}
                d={`M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`}
                fill="none"
                stroke={s.color}
                strokeWidth="18"
                strokeLinecap="butt"
                className="transition-all duration-300"
              />
            );
          })}
        <text
          x={c}
          y={c - 4}
          textAnchor="middle"
          className="fill-[#174A73] font-display text-xl font-extrabold"
        >
          {centerValue}
        </text>
        <text x={c} y={c + 15} textAnchor="middle" className="fill-[#718078] text-[11px] font-medium">
          {centerLabel}
        </text>
      </svg>

      <div className="min-w-[165px] space-y-2">
        {slices.map((s) => {
          const pct = total > 0 ? ((s.value / total) * 100).toFixed(1) : '0.0';
          return (
            <div key={s.label} className="flex items-center gap-2 text-xs">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span className="text-[#263A36] font-medium">{s.label}</span>
              <span className="ml-auto pl-3 font-mono font-bold text-[#174A73]">
                {s.value} <span className="font-normal text-[#718078]">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
}

/** Horizontal animated bar list adapted from the Bolt reference. */
export function BarList({ data, unit = '' }: { data: BarDatum[]; unit?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-3">
      {data.map((d, i) => (
        <div key={d.label} className="group">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-medium text-[#263A36]">{d.label}</span>
            <span className="font-mono font-bold text-[#174A73]">
              {d.value.toLocaleString()}
              {unit}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[#E9EEEC]">
            <div
              className="h-full rounded-full transition-all duration-500 ease-out group-hover:brightness-105"
              style={{
                width: `${Math.min(100, Math.max(2, (d.value / max) * 100))}%`,
                backgroundColor: d.color ?? '#2563A6',
                transitionDelay: `${i * 45}ms`,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Minimal inline SVG sparkline — rendered only when >= 2 real data points exist. */
export function Sparkline({ points, color = '#2563A6' }: { points: number[]; color?: string }) {
  if (points.length < 2) return null;
  const w = 78;
  const h = 26;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const span = max - min || 1;
  const pts = points
    .map((v, i) => {
      const x = (i / (points.length - 1)) * w;
      const y = h - ((v - min) / span) * (h - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={w} height={h} className="overflow-visible" aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}
