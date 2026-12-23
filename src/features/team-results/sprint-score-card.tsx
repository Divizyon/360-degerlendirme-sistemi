// Büyük kartın altındaki ekip puan kartı (086, CU-z8r3febjb0; kart birimi sprint + ekip, 23 Aralık). Yukarıdan aşağıya:
// ekip adı ve kişi sayısı; büyük puan "/ 5" ile, sağda önceki döneme göre değişim (yeşil ▲ / kırmızı ▼, mutlak değer);
// hangi tabanla karşılaştırıldığı ("Kasım'da 4,08", "Üyelerin Kasım puanı 4,05", "Yeni ekip"); puan çubuğu (turuncu,
// puan ÷ 5); katılım yüzdesi ve form sayısı; "Ekip detayı →" bağlantısı. Server Component; değerler TeamCard'dan
// hazır gelir.
import Link from "next/link";

import { MeterBar } from "@/components/ui-kit/meter-bar";
import { cn } from "@/lib/utils";

import { formatScore } from "./results-overview";
import type { TeamCard } from "./team-summary";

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

export function TeamScoreCard({ card }: { card: TeamCard }) {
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
      <div className="flex flex-col gap-1">
        <p className="flex items-baseline justify-between gap-2">
          <span className="tabular-nums">
            <span className="font-heading text-[2rem] leading-none font-semibold text-[var(--text-primary)]">
              {card.score === null ? "—" : formatScore(card.score)}
            </span>
            <span className="text-sm text-[var(--text-secondary)]"> / 5</span>
          </span>
          {card.delta !== null && <CardDelta delta={card.delta} />}
        </p>
        {card.baselineCaption !== null && (
          <p data-slot="baseline-caption" className="text-sm text-[var(--text-secondary)] tabular-nums">
            {card.baselineCaption}
          </p>
        )}
      </div>
      <MeterBar percent={scoreBarPercent(card.score)} size="sm" />
      <p className="flex items-baseline justify-between gap-2 text-sm text-[var(--text-secondary)] tabular-nums">
        <span>Katılım {participation.percent === null ? "—" : `%${participation.percent}`}</span>
        <span>
          {participation.submitted} / {participation.expected} form
        </span>
      </p>
      <Link
        href={card.href}
        aria-label={`${card.name} ekip detayı`}
        className={cn(
          "self-start text-sm font-semibold text-[var(--accent-text)] hover:underline",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
        )}
      >
        Ekip detayı →
      </Link>
    </article>
  );
}
