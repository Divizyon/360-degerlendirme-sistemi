import { cn } from "@/lib/utils";

import { Radar, type RadarSeries } from "./radar";

/** A radar needs at least 3 axes; with 1–2 the polygon collapses into a line (KAT 4, N1). */
export const MIN_RADAR_AXES = 3;

export function canDrawRadar(axes: readonly string[]): boolean {
  return axes.length >= MIN_RADAR_AXES;
}

type RadarOrBarsProps = {
  axes: readonly string[];
  series: readonly RadarSeries[];
  min?: number;
  max?: number;
  size?: number;
  label: string;
  className?: string;
};

const scoreFormat = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Radar when there are at least 3 axes; otherwise one row of bars per axis (one bar per series, same colours).
 * An empty value is shown as "—", never as 0.
 */
export function RadarOrBars({ axes, series, min = 0, max = 5, size, label, className }: RadarOrBarsProps) {
  if (canDrawRadar(axes)) {
    return <Radar axes={axes} series={series} min={min} max={max} size={size} label={label} className={className} />;
  }
  const span = max - min || 1;
  return (
    <div role="group" aria-label={label} className={cn("flex flex-col gap-4", className)} data-slot="radar-fallback-bars">
      <p className="text-xs text-[var(--text-secondary)]">
        Radar için en az {MIN_RADAR_AXES} yetkinlik gerekir; puanlar çubuk olarak gösteriliyor.
      </p>
      {axes.map((axis, axisIndex) => (
        <div key={axis} className="flex flex-col gap-1.5">
          <p className="text-sm font-semibold">{axis}</p>
          <ul className="flex flex-col gap-1">
            {series.map((item) => {
              const value = item.values[axisIndex] ?? null;
              const percent = value === null ? 0 : Math.min(100, Math.max(0, ((value - min) / span) * 100));
              return (
                <li key={item.name} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-2 text-xs">
                  <span className="truncate text-[var(--text-secondary)]">{item.name}</span>
                  <span aria-hidden="true" className="relative h-2 overflow-hidden rounded-[var(--radius-button)] bg-[var(--bg-muted)]">
                    {value !== null && (
                      <span
                        className="absolute inset-y-0 left-0 rounded-[var(--radius-button)]"
                        style={{ width: `${percent}%`, background: item.color }}
                      />
                    )}
                  </span>
                  <span className="text-right tabular-nums">{value === null ? "—" : scoreFormat.format(value)}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
