import { cn } from "cn";

import { pointsAttr, radarPoint, radarPolygon, wrapAxisLabel } from "@/lib/ui-kit/radar-geometry";

export type RadarSeries = {
  name: string;
  /** CSS rengi (token), ör. "var(--chart-self)". */
  color: string;
  /** Eksen sırasıyla değerler; değer yoksa null. */
  values: readonly (number | null)[];
  dashed?: boolean;
};

type RadarProps = {
  axes: readonly string[];
  series: readonly RadarSeries[];
  min?: number;
  max?: number;
  size?: number;
  /** Ekran okuyucu adı; değerler yanındaki tabloda yazılı olmalı. */
  label: string;
  className?: string;
};

const RINGS = 5;

/** Yanlardaki etiketler için çizimin soluna ve sağına açılan boşluk (REV6: etiketler kesilmesin). */
const LABEL_MARGIN = 64;
const LABEL_LINE_HEIGHT = 14;

/** Örümcek ağı grafiği (prototip `radar`). Düz SVG; renkler token. */
export function Radar({ axes, series, min = 0, max = 5, size = 320, label, className }: RadarProps) {
  const pad = 56;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - pad;
  const count = axes.length;
  const width = size + LABEL_MARGIN * 2;

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${-LABEL_MARGIN} 0 ${width} ${size}`}
      className={cn("mx-auto block w-full overflow-visible", className)}
      style={{ maxWidth: width }}
    >
      {Array.from({ length: RINGS }, (_, ring) => {
        const fraction = (ring + 1) / RINGS;
        const points = axes.map((_, i) => radarPoint(i, count, fraction, cx, cy, r));
        return (
          <polygon key={ring} points={pointsAttr(points)} fill="none" stroke="var(--border-default)" strokeWidth={1} />
        );
      })}
      {axes.map((axis, i) => {
        const end = radarPoint(i, count, 1, cx, cy, r);
        const text = radarPoint(i, count, 1, cx, cy, r + 18);
        const lines = wrapAxisLabel(axis);
        // Satırları noktanın çevresinde dikeyde ortala.
        const firstDy = -((lines.length - 1) * LABEL_LINE_HEIGHT) / 2;
        return (
          <g key={axis}>
            <line x1={cx} y1={cy} x2={end.x} y2={end.y} stroke="var(--border-default)" strokeWidth={1} />
            <text
              x={text.x}
              y={text.y}
              textAnchor={Math.abs(text.x - cx) < 4 ? "middle" : text.x > cx ? "start" : "end"}
              dominantBaseline="middle"
              fontSize={12}
              fontWeight={600}
              fill="var(--ink-secondary)"
            >
              {lines.map((line, lineIndex) => (
                <tspan key={lineIndex} x={text.x} dy={lineIndex === 0 ? firstDy : LABEL_LINE_HEIGHT}>
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
      {series.map((s) => (
        <polygon
          key={s.name}
          points={pointsAttr(radarPolygon(s.values, min, max, cx, cy, r))}
          fill={s.color}
          fillOpacity={s.dashed ? 0 : 0.12}
          stroke={s.color}
          strokeWidth={2}
          strokeDasharray={s.dashed ? "5 4" : undefined}
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

/** Radar altında/yanında renk açıklaması. */
export function RadarLegend({ series, className }: { series: readonly Pick<RadarSeries, "name" | "color">[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]", className)}>
      {series.map((s) => (
        <li key={s.name} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: s.color }} />
          {s.name}
        </li>
      ))}
    </ul>
  );
}
