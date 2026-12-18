import { cn } from "cn";

export type RadarSeries = {
  name: string;
  color: string;
  /** One value per axis; null leaves a gap (point drawn at the centre is avoided). */
  values: readonly (number | null)[];
  dashed?: boolean;
};

/** Point of `value` on axis `index` of `count`, scale `min`–`max`, radius `r` around (cx, cy). Axis 0 points up. */
export function radarPoint(
  index: number,
  count: number,
  value: number,
  r: number,
  cx: number,
  cy: number,
  min = 0,
  max = 5,
): { x: number; y: number } {
  const share = Math.min(Math.max((value - min) / (max - min), 0), 1);
  const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
  return { x: cx + Math.cos(angle) * r * share, y: cy + Math.sin(angle) * r * share };
}

/** Spider chart (prototype `radar`). Needs at least 3 axes; the numbers must also be shown in text nearby. */
export function Radar({
  axes,
  series,
  size = 320,
  label,
  className,
}: {
  axes: readonly string[];
  series: readonly RadarSeries[];
  size?: number;
  label: string;
  className?: string;
}) {
  if (axes.length < 3) return null;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 54;
  const rings = [1, 2, 3, 4, 5];
  const polygon = (value: (i: number) => number) =>
    axes.map((_, i) => {
      const p = radarPoint(i, axes.length, value(i), r, cx, cy);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    });

  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} className={cn("mx-auto w-full", className)} style={{ maxWidth: size }}>
      {rings.map((ring) => (
        <polygon key={ring} points={polygon(() => ring).join(" ")} fill="none" stroke="var(--border-default)" />
      ))}
      {axes.map((axis, i) => {
        const end = radarPoint(i, axes.length, 5, r, cx, cy);
        const text = radarPoint(i, axes.length, 5, r + 26, cx, cy);
        return (
          <g key={axis}>
            <line x1={cx} y1={cy} x2={end.x} y2={end.y} stroke="var(--border-default)" />
            <text x={text.x} y={text.y + 4} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
              {axis}
            </text>
          </g>
        );
      })}
      {series.map((s) => (
        <polygon
          key={s.name}
          points={polygon((i) => s.values[i] ?? 0).join(" ")}
          fill={s.dashed ? "none" : `color-mix(in srgb, ${s.color} 18%, transparent)`}
          stroke={s.color}
          strokeWidth={2}
          strokeDasharray={s.dashed ? "5 4" : undefined}
        />
      ))}
    </svg>
  );
}

/** Colour key under a chart (prototype `.legend`). */
export function ChartLegend({ items, className }: { items: readonly { name: string; color: string }[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-[var(--text-secondary)]", className)}>
      {items.map((item) => (
        <li key={item.name} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: item.color }} />
          {item.name}
        </li>
      ))}
    </ul>
  );
}
