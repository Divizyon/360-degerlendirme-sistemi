import type * as React from "react";
import { cn } from "cn";

import { donutArcs, ringRadius } from "@/lib/ui-kit/geometry";

export type DonutSegment = {
  label: string;
  value: number;
  /** CSS colour, preferably a token: "var(--chart-self)". */
  color: string;
};

type DonutProps = {
  segments: readonly DonutSegment[];
  size?: number;
  strokeWidth?: number;
  /** Accessible summary, e.g. "İlişki türüne göre tamamlanan görevler". */
  label: string;
  children?: React.ReactNode;
  className?: string;
};

/**
 * Segmented ring (prototype `donut`). The chart itself is decorative for screen
 * readers: the image name lists each segment, and pages show the same numbers
 * as text next to it.
 */
export function Donut({
  segments,
  size = 150,
  strokeWidth = 22,
  label,
  children,
  className,
}: DonutProps) {
  const radius = ringRadius(size, strokeWidth);
  const circumference = 2 * Math.PI * radius;
  const arcs = donutArcs(segments, radius);
  const center = size / 2;
  const summary = `${label}: ${segments.map((segment) => `${segment.label} ${segment.value}`).join(", ")}`;

  return (
    <div
      role="img"
      aria-label={summary}
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="var(--bg-muted)"
          strokeWidth={strokeWidth}
        />
        {segments.map((segment, index) => {
          const arc = arcs[index];
          if (!arc || arc.length <= 0) return null;
          return (
            <circle
              key={segment.label}
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke={segment.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${arc.length} ${circumference}`}
              strokeDashoffset={-arc.start}
            >
              <title>{`${segment.label}: ${segment.value}`}</title>
            </circle>
          );
        })}
      </svg>
      {children ? (
        <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
      ) : null}
    </div>
  );
}
