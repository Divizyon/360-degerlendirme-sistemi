// Sprint detayındaki yetkinlik değişim kartı (088). Yukarıdan aşağıya:
// - kalın başlık cümlesi ("6 yetkinliğin 5'i arttı. …"), modelden hazır gelir;
// - lejant: ortada kırmızı "← Azaldı" ve yeşil "Arttı →", sağda gri "Kasım → Aralık";
// - yetkinlik başına bir satır: solda ad; ortada dikey eksen, artış yeşil çubuk sağa (değer çubuğun sağında), azalış
//   kırmızı çubuk sola (değer çubuğun solunda, U+2212); sağda gri "3,97 →" ve kalın "4,19";
// - alt not.
// Çubuk uzunluğu karttaki en büyük değişime göredir. Kart yoksa (null) ya da satır yoksa hiçbir şey çizilmez.
// Server Component.
import { cn } from "@/lib/utils";
import { formatScore, formatSignedDelta } from "@/features/team-results/results-overview";

import type { SprintDetailModel } from "./model";

type CompetencyChange = NonNullable<SprintDetailModel["competencyChange"]>;

/** Çubuğun yarım alandaki payı (0–80, yüzde): en büyük değişim yarım alanın %80'i; değer yazısına yer kalır. */
export function changeBarShare(delta: number, maxChange: number): number {
  if (!Number.isFinite(delta) || !Number.isFinite(maxChange) || maxChange <= 0) return 0;
  return Math.min(80, (Math.abs(delta) / maxChange) * 80);
}

export function maxAbsChange(rows: readonly { delta: number | null }[]): number {
  return rows.reduce((max, row) => (row.delta === null ? max : Math.max(max, Math.abs(row.delta))), 0);
}

export function DivergingBar({ delta, maxChange }: { delta: number | null; maxChange: number }) {
  if (delta === null) {
    return (
      <div className="relative h-8" data-side="none">
        <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-[var(--border-strong)]" />
        <span className="absolute top-1/2 left-1/2 ml-2 -translate-y-1/2 text-sm text-[var(--text-muted-soft)]">
          <span aria-hidden="true">—</span>
          <span className="sr-only">Değişim yok</span>
        </span>
      </div>
    );
  }
  const side = delta > 0 ? "right" : delta < 0 ? "left" : "zero";
  // Yarım alanın payı → tüm genişliğin yüzdesi.
  const width = changeBarShare(delta, maxChange) / 2;
  const labelOffset = `calc(50% + ${width}% + 0.5rem)`;
  return (
    <div className="relative h-8" data-side={side}>
      <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-[var(--border-strong)]" />
      {side !== "zero" && (
        <span
          aria-hidden="true"
          data-bar={side}
          style={{ width: `${width}%` }}
          className={cn(
            "absolute top-1/2 h-4 -translate-y-1/2 rounded-[4px]",
            side === "right" ? "left-1/2 bg-[var(--status-success-fg)]" : "right-1/2 bg-[var(--status-error-fg)]",
          )}
        />
      )}
      <span
        data-label={side}
        style={side === "left" ? { right: labelOffset } : { left: labelOffset }}
        className={cn(
          "absolute top-1/2 -translate-y-1/2 text-sm font-semibold whitespace-nowrap tabular-nums",
          side === "right" && "text-[var(--status-success-fg)]",
          side === "left" && "text-[var(--status-error-fg)]",
          side === "zero" && "text-[var(--text-secondary)]",
        )}
      >
        {formatSignedDelta(delta)}
      </span>
    </div>
  );
}

export function CompetencyChangeBars({ change }: { change: SprintDetailModel["competencyChange"] }) {
  if (change === null || change.rows.length === 0) return null;
  const maxChange = maxAbsChange(change.rows);
  return <CompetencyChangeCard change={change} maxChange={maxChange} />;
}

function CompetencyChangeCard({ change, maxChange }: { change: CompetencyChange; maxChange: number }) {
  const gridClass = "grid grid-cols-[minmax(7rem,12rem)_minmax(9rem,1fr)_auto] items-center gap-x-4 sm:grid-cols-[minmax(9rem,14rem)_minmax(12rem,1fr)_7.5rem]";
  return (
    <section
      aria-labelledby="competency-change-title"
      data-slot="card"
      className="flex flex-col gap-5 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] sm:p-6"
    >
      <h2 id="competency-change-title" className="font-heading text-xl leading-snug font-semibold text-[var(--text-primary)]">
        {change.headline}
      </h2>
      <div className="overflow-x-auto">
        <div className="flex min-w-[34rem] flex-col">
          <div className={cn(gridClass, "pb-2 text-sm")}>
            <span aria-hidden="true" />
            <p className="flex items-center justify-center gap-6 font-semibold">
              <span className="text-[var(--status-error-fg)]">← Azaldı</span>
              <span className="text-[var(--status-success-fg)]">Arttı →</span>
            </p>
            <p className="text-right text-[var(--text-secondary)]">
              {change.previousLabel} → {change.currentLabel}
            </p>
          </div>
          <ul aria-label="Yetkinlik değişimleri">
            {change.rows.map((row) => (
              <li key={row.name} className={cn(gridClass, "border-t border-[var(--border-default)] py-2.5")}>
                <span className="font-semibold text-[var(--text-primary)]">{row.name}</span>
                <DivergingBar delta={row.delta} maxChange={maxChange} />
                <span className="text-right whitespace-nowrap tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    {row.previous === null ? "—" : formatScore(row.previous)} →{" "}
                  </span>
                  <b className="font-semibold text-[var(--text-primary)]">
                    {row.current === null ? "—" : formatScore(row.current)}
                  </b>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="text-sm text-[var(--text-secondary)]">{change.footnote}</p>
    </section>
  );
}
