// Büyük kartın altındaki sprint puan kartı (086, CU-z8r3febjb0). Yukarıdan aşağıya: sprint adı ve kişi sayısı; büyük
// puan "/ 5" ile, sağda önceki döneme göre değişim (yeşil ▲ / kırmızı ▼, mutlak değer); puan çubuğu (turuncu, puan ÷ 5);
// katılım yüzdesi ve form sayısı; "Sprint detayı →" bağlantısı. Örnek veride (href null) bağlantı düz yazıdır.
// Server Component; değerler SprintCard'dan hazır gelir.
import Link from "next/link";

import { MeterBar } from "@/components/ui-kit/meter-bar";
import { cn } from "@/lib/utils";

import { formatScore, type SprintCard } from "./results-overview";

const SCORE_MAX = 5;

/** Puan çubuğunun doluluğu, yüzde (0–100): 4,31 → 86,2. Puan yoksa 0. */
export function scoreBarPercent(score: number | null): number {
  if (score === null || !Number.isFinite(score)) return 0;
  return Math.min(100, Math.max(0, (score / SCORE_MAX) * 100));
}

function CardDelta({ delta }: { delta: number }) {
  if (delta > 0) {
    return (
      <span className="text-sm font-semibold text-[var(--status-success-fg)] tabular-nums">
        <span aria-hidden="true">▲ </span>
        {formatScore(delta)}
        <span className="sr-only"> arttı</span>
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="text-sm font-semibold text-[var(--status-error-fg)] tabular-nums">
        <span aria-hidden="true">▼ </span>
        {formatScore(-delta)}
        <span className="sr-only"> azaldı</span>
      </span>
    );
  }
  return (
    <span className="text-sm font-semibold text-[var(--text-secondary)] tabular-nums">
      {formatScore(0)}
      <span className="sr-only"> değişmedi</span>
    </span>
  );
}

export function SprintScoreCard({ card }: { card: SprintCard }) {
  const { participation } = card;
  return (
    <article
      aria-label={card.name}
      data-slot="card"
      className="flex min-w-0 flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
    >
      <p className="flex items-baseline justify-between gap-2">
        <span className="truncate font-heading text-base font-semibold text-[var(--text-primary)]">{card.name}</span>
        {card.people !== null && (
          <span className="shrink-0 text-sm text-[var(--text-secondary)] tabular-nums">{card.people} kişi</span>
        )}
      </p>
      <p className="flex items-baseline justify-between gap-2">
        <span className="tabular-nums">
          <span className="font-heading text-[2rem] leading-none font-semibold text-[var(--text-primary)]">
            {card.score === null ? "—" : formatScore(card.score)}
          </span>
          <span className="text-sm text-[var(--text-secondary)]"> / 5</span>
        </span>
        {card.delta !== null && <CardDelta delta={card.delta} />}
      </p>
      <MeterBar percent={scoreBarPercent(card.score)} size="sm" />
      <p className="flex items-baseline justify-between gap-2 text-sm text-[var(--text-secondary)] tabular-nums">
        <span>Katılım {participation.percent === null ? "—" : `%${participation.percent}`}</span>
        <span>
          {participation.submitted} / {participation.expected} form
        </span>
      </p>
      {card.href === null ? (
        <span className="text-sm font-semibold text-[var(--accent-text)]">Sprint detayı →</span>
      ) : (
        <Link
          href={card.href}
          aria-label={`${card.name} sprint detayı`}
          className={cn(
            "self-start text-sm font-semibold text-[var(--accent-text)] hover:underline",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
          )}
        >
          Sprint detayı →
        </Link>
      )}
    </article>
  );
}
