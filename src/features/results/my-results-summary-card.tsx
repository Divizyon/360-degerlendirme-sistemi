// "Sonuçlarım" ekranındaki puan özeti (koyu özet kartı, design-rules §2 --bg-inverse).
import { TrendingDown, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";

import { formatScore } from "./calculate-results";
import type { MyResultsSummary } from "./my-results-summary";

function Stat({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-[var(--text-on-inverse)]/70">{label}</dt>
      <dd className="flex flex-col gap-1">
        <span className="font-heading text-h2 font-semibold tabular-nums">{value}</span>
        {children}
      </dd>
    </div>
  );
}

function Change({ value }: { value: number }) {
  if (value === 0) return <span className="text-sm">Önceki dönemle aynı</span>;
  const Icon = value > 0 ? TrendingUp : TrendingDown;
  return (
    <span className="flex items-center gap-1 text-sm tabular-nums text-[var(--accent-on-inverse)]">
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {value > 0 ? `+${formatScore(value)} artış` : `−${formatScore(-value)} azalış`}
    </span>
  );
}

export function MyResultsSummaryCard({ summary, periodCount }: { summary: MyResultsSummary; periodCount: number }) {
  return (
    <section
      aria-label="Puan özeti"
      className="grid gap-5 rounded-[var(--radius-card)] bg-[var(--bg-inverse)] p-5 text-[var(--text-on-inverse)] lg:grid-cols-[1.3fr_2fr] lg:items-center"
    >
      <div className="flex flex-col gap-2">
        <p className="text-sm">Ortalamanız</p>
        <p className="flex items-baseline gap-2">
          <span className="font-heading text-display font-semibold tabular-nums">{formatScore(summary.average)}</span>
          <span>/ 5</span>
        </p>
        <p className="text-sm text-[var(--text-on-inverse)]/70">
          Puanı gösterilen {summary.scoredCount} dönemin ortalaması
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
        <Stat label="Son dönem" value={summary.latest === null ? "—" : formatScore(summary.latest)}>
          {summary.change !== null && <Change value={summary.change} />}
        </Stat>
        <Stat label="En yüksek puan" value={formatScore(summary.highest)} />
        <Stat label="Yayımlanan dönem" value={String(periodCount)} />
      </dl>
    </section>
  );
}
