import { cn } from "cn";

export type RadarSeries = {
  name: string;
  color: string;
  /** One value per axis; null points are drawn at the centre-free gap (skipped). */
  values: readonly (number | null)[];
  dashed?: boolean;
};

type RadarProps = {
  axes: readonly string[];
  series: readonly RadarSeries[];
  label: string;
  max?: number;
  size?: number;
  className?: string;
};

/** Spider chart (prototype `radar`). Server-safe SVG; a series with a null value draws only its valid points. */
export function Radar({ axes, series, label, max = 5, size = 340, className }: RadarProps) {
  const center = size / 2;
  const radius = size / 2 - 56;
  const angle = (index: number) => (Math.PI * 2 * index) / Math.max(axes.length, 1) - Math.PI / 2;
  const point = (index: number, value: number) => {
    const r = (Math.min(max, Math.max(0, value)) / max) * radius;
    return { x: center + r * Math.cos(angle(index)), y: center + r * Math.sin(angle(index)) };
  };
  const rings = Array.from({ length: max }, (_, index) => index + 1);

  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} className={cn("mx-auto w-full max-w-[340px]", className)}>
      {rings.map((ring) => (
        <polygon
          key={ring}
          fill="none"
          stroke="var(--border-default)"
          points={axes.map((_, index) => point(index, ring)).map((p) => `${p.x},${p.y}`).join(" ")}
        />
      ))}
      {axes.map((axis, index) => {
        const end = point(index, max);
        const text = point(index, max + 0.9);
        return (
          <g key={axis + index}>
            <line x1={center} y1={center} x2={end.x} y2={end.y} stroke="var(--border-default)" />
            <text x={text.x} y={text.y + 4} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
              {axis}
            </text>
          </g>
        );
      })}
      {series.map((line) => {
        const points = line.values.flatMap((value, index) =>
          value === null || !Number.isFinite(value) ? [] : [point(index, value)],
        );
        if (points.length === 0) return null;
        return (
          <polygon
            key={line.name}
            points={points.map((p) => `${p.x},${p.y}`).join(" ")}
            fill={`color-mix(in oklab, ${line.color} 18%, transparent)`}
            stroke={line.color}
            strokeWidth={2}
            strokeDasharray={line.dashed ? "5 4" : undefined}
          >
            <title>{line.name}</title>
          </polygon>
        );
      })}
    </svg>
  );
}
