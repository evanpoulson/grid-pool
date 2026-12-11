// plain SVG bar chart (design.md: no chart library). The last bar is highlighted.

export interface Bar {
  key: string;
  label: string;
  value: number;
  title: string;
}

interface BarChartProps {
  bars: Bar[];
  caption: string;
  height?: number;
}

export function BarChart({ bars, caption, height = 140 }: BarChartProps) {
  const width = 320;
  const top = 8;
  const bottom = 24;
  const plot = height - top - bottom;

  const max = Math.max(0, ...bars.map((b) => b.value));
  const min = Math.min(0, ...bars.map((b) => b.value));
  const range = max - min || 1;
  const zeroY = top + (max / range) * plot;

  const slot = width / Math.max(bars.length, 1);
  const barWidth = Math.min(40, slot * 0.5);

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto block h-auto max-h-56 w-full" role="img" aria-label={caption}>
        {bars.map((bar, i) => {
          const h = (Math.abs(bar.value) / range) * plot;
          const x = i * slot + (slot - barWidth) / 2;
          const y = bar.value >= 0 ? zeroY - h : zeroY;
          const last = i === bars.length - 1;
          return (
            <g key={bar.key}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={Math.max(h, 1)}
                rx={4}
                fill={last ? "var(--color-accent)" : "var(--color-bar-dim)"}
              >
                <title>{bar.title}</title>
              </rect>
              <text
                x={i * slot + slot / 2}
                y={height - 6}
                textAnchor="middle"
                fontSize={10}
                fill="var(--color-muted)"
              >
                {bar.label}
              </text>
            </g>
          );
        })}
        <line x1={0} x2={width} y1={zeroY} y2={zeroY} stroke="var(--color-border)" strokeWidth={1} />
      </svg>
      <figcaption className="sr-only">{caption}</figcaption>
    </figure>
  );
}
