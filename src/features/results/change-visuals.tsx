// Dönem arası değişim görünümleri: özet kartları ve fark çubukları (UI uyarlaması).
import { Sprout, Target, TrendingUp } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { KpiCard } from "@/features/mentor-team-results/score-visuals";

import { formatDifference } from "./compare-my-periods";
import { summarizeChanges, type ChangeItem } from "./change-summary";

/** Çubuğun tam dolduğu fark (1–5 ölçeğinde). */
const FULL_DIFFERENCE = 1.3;

function Signed({ value }: { value: number }) {
  const tone =
    value > 0
      ? "text-[var(--status-success-fg)]"
      : value < 0
        ? "text-[var(--status-error-fg)]"
        : "text-[var(--text-secondary)]";
  return <span className={`font-semibold tabular-nums ${tone}`}>{formatDifference(value)}</span>;
}

/** En çok gelişen, en yavaş ilerleyen ve ortalama değişim; en az iki farklı öğe yoksa çizilmez. */
export function ChangeKpis({ items }: { items: readonly ChangeItem[] }) {
  const summary = summarizeChanges(items);
  if (summary.best === null || summary.worst === null || summary.average === null) return null;
  return (
    <section className="grid gap-5 md:grid-cols-3" aria-label="Değişim özeti">
      <KpiCard icon={<TrendingUp />} label="En çok gelişen" note={<Signed value={summary.best.difference ?? 0} />}>
        <span className="text-h3">{summary.best.label}</span>
      </KpiCard>
      <KpiCard icon={<Sprout />} label="En yavaş ilerleyen" note={<Signed value={summary.worst.difference ?? 0} />}>
        <span className="text-h3">{summary.worst.label}</span>
      </KpiCard>
      <KpiCard icon={<Target />} label="Ortalama değişim" note="Karşılaştırılan yetkinlikler">
        <Signed value={summary.average} />
      </KpiCard>
    </section>
  );
}

/** Fark çubukları: yeşil artış, kırmızı azalış; değer işaretli yazılır (renk tek ayrım değil). */
export function ChangeBars({ title, description, items }: { title: string; description?: string; items: readonly ChangeItem[] }) {
  const { ranked } = summarizeChanges(items);
  if (ranked.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">{title}</CardTitle>
        {description ? <p className="text-sm text-[var(--text-secondary)]">{description}</p> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {ranked.map((item) => {
          const difference = item.difference ?? 0;
          return (
            <div key={item.label} className="flex items-center gap-3">
              <span className="w-36 shrink-0 text-sm font-semibold sm:w-48">{item.label}</span>
              <div className="h-3 min-w-0 flex-1 bg-[var(--bg-muted)]" aria-hidden="true">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.min(Math.abs(difference) / FULL_DIFFERENCE, 1) * 100}%`,
                    background: difference < 0 ? "var(--status-error-fg)" : "var(--status-success-fg)",
                  }}
                />
              </div>
              <span className="w-12 shrink-0 text-right text-sm">
                <Signed value={difference} />
              </span>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
