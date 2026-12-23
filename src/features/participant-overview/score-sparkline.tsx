// Son dönemlerin genel puan çizgisi. Eksen 0–5 (design-rules §7), her noktada puan yazar.
// Yazılar SVG dışında durur; böylece telefonda grafik daralınca küçülmez.
import { formatScore } from "@/features/results/calculate-results";
import { cn } from "@/lib/utils";

type Point = { id: string; title: string; label: string; score: number };

export function ScoreSparkline({ points, className }: { points: readonly Point[]; className?: string }) {
  const x = (index: number) => ((index + 0.5) / points.length) * 100;
  const y = (score: number) => 100 - (Math.min(5, Math.max(0, score)) / 5) * 100;
  return (
    <div
      role="img"
      aria-label={`Genel puanların: ${points.map((point) => `${point.title} ${formatScore(point.score)}`).join(", ")}`}
      className={cn("flex w-full flex-col pt-6 text-xs tabular-nums", className)}
    >
      {/* At least 7rem high; grows with the space it is given (Genel bakış: as tall as the card next to it). */}
      <div className="relative min-h-28 flex-1 border-b border-[var(--border-default)]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <polyline
            points={points.map((point, index) => `${x(index)},${y(point.score)}`).join(" ")}
            fill="none"
            stroke="var(--chart-single)"
            strokeWidth={2.5}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {points.map((point, index) => (
          <span
            key={point.id}
            className="absolute -translate-1/2"
            style={{ left: `${x(index)}%`, top: `${y(point.score)}%` }}
          >
            <span
              className={cn(
                "block rounded-full bg-[var(--chart-single)]",
                index === points.length - 1 ? "size-3.5" : "size-2",
              )}
            />
            <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 font-semibold">
              {formatScore(point.score)}
            </span>
          </span>
        ))}
      </div>
      <div className="mt-2 flex text-center text-[var(--text-secondary)]">
        {points.map((point) => (
          <span key={point.id} title={point.title} className="min-w-0 flex-1 truncate px-0.5">
            {/* Bölünmeyen tire: "SPR-02" iki satıra ayrılmasın. */}
            {point.label.replaceAll("-", "\u2011")}
          </span>
        ))}
      </div>
    </div>
  );
}
