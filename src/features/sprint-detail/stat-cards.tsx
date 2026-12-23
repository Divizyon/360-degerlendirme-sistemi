// Sprint detayındaki istatistik kartları (088): sıra, katılım, puanı yükselen kişi ve yazılı yorum. 3'lü ızgara, 4. kart
// alt satırda; orta ekranda 2, dar ekranda 1 sütun. Verisi olmayan kart (model alanı null) çizilmez; hiçbiri yoksa bölüm
// de çizilmez. Server Component; değerler modelden hazır gelir.
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import type { SprintDetailModel } from "./model";

type Stats = SprintDetailModel["stats"];

type StatCard = { id: string; label: string; value: string; caption: string | null; tone?: "success" };

/** Kişi başı yorum sayısı: tam sayıysa "7", değilse tek ondalık "6,8". */
export function formatPerPerson(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(".", ",");
}

/** Modeldeki dolu istatistiklerden kart listesi; sıra tasarımdaki gibi. */
export function statCards(stats: Stats): StatCard[] {
  const cards: StatCard[] = [];
  if (stats.rank !== null) {
    cards.push({
      id: "rank",
      label: "Sprintler arası sıra",
      value: `${stats.rank.position}. / ${stats.rank.total}`,
      caption: stats.rank.caption || null,
    });
  }
  if (stats.participation !== null) {
    const { percent, submitted, expected } = stats.participation;
    cards.push({
      id: "participation",
      label: "Katılım",
      value: percent === null ? "—" : `%${percent}`,
      caption: `${submitted} / ${expected} form tamamlandı`,
    });
  }
  if (stats.improvedPeople !== null) {
    cards.push({
      id: "improved",
      label: "Puanı yükselen kişi",
      value: `${stats.improvedPeople.improved} / ${stats.improvedPeople.total}`,
      caption: stats.improvedPeople.caption,
      tone: "success",
    });
  }
  if (stats.comments !== null) {
    cards.push({
      id: "comments",
      label: "Yazılı yorum",
      value: String(stats.comments.count),
      caption:
        stats.comments.perPerson === null ? null : `Kişi başı ortalama ${formatPerPerson(stats.comments.perPerson)} yorum`,
    });
  }
  return cards;
}

function Card({ card }: { card: StatCard }): ReactNode {
  return (
    <article
      aria-label={card.label}
      data-slot="card"
      data-stat={card.id}
      className="flex min-w-0 flex-col gap-2 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
    >
      <p className="text-sm font-semibold text-[var(--text-secondary)]">{card.label}</p>
      <p
        className={cn(
          "font-heading text-[2rem] leading-none font-semibold tabular-nums",
          card.tone === "success" ? "text-[var(--status-success-fg)]" : "text-[var(--text-primary)]",
        )}
      >
        {card.value}
      </p>
      {card.caption !== null && <p className="text-sm text-[var(--text-secondary)] tabular-nums">{card.caption}</p>}
    </article>
  );
}

export function StatCards({ stats }: { stats: Stats }) {
  const cards = statCards(stats);
  if (cards.length === 0) return null;
  return (
    <section aria-label="Sprint istatistikleri" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => (
        <Card key={card.id} card={card} />
      ))}
    </section>
  );
}
