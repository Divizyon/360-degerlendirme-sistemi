// Ekip detayındaki istatistik kartları (088): ekipler arası sıra, katılım, puanı yükselen kişi ve yazılı yorum. Geniş ekranda tek
// satır; sütun sayısı görünen kart sayısına eşit (4 → 4, 3 → 3, 2 → 2), böylece alt satırda tek kart kalmaz. Orta ekranda
// 2, dar ekranda 1 sütun. Kartlar eşit boyda: etiket üstte, büyük değer altında, açıklama en altta hizalı. Verisi olmayan
// kart (model alanı null) çizilmez; hiçbiri yoksa bölüm de çizilmez. Server Component; değerler modelden hazır gelir.
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import type { TeamDetailModel } from "./model";

type Stats = TeamDetailModel["stats"];

/** `suffix`, büyük değerin hemen yanında küçük ve soluk yazılır (sıra kartında "1." + "/ 4"). */
type StatCard = {
  id: string;
  label: string;
  value: string;
  suffix?: string;
  caption: string | null;
  tone?: "success";
};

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
      label: "Ekipler arası sıra",
      value: `${stats.rank.position}.`,
      suffix: `/ ${stats.rank.total}`,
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

/** Izgara sütunları kart sayısına göre. Tailwind sınıfları derlemede bulunabilsin diye tam yazılır. */
export function statGridClass(count: number): string {
  if (count >= 4) return "sm:grid-cols-2 lg:grid-cols-4";
  if (count === 3) return "sm:grid-cols-2 lg:grid-cols-3";
  if (count === 2) return "sm:grid-cols-2";
  return "";
}

/** 3 kartta orta ekranda (2 sütun) son kart iki sütunu kaplar; alt satırda boşluk kalmaz. */
const STRETCH_LAST_CARD = "sm:col-span-2 lg:col-span-1";

function Card({ card, className }: { card: StatCard; className?: string }): ReactNode {
  return (
    <article
      aria-label={card.label}
      data-slot="card"
      data-stat={card.id}
      className={cn(
        "flex h-full min-w-0 flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]",
        className,
      )}
    >
      <p className="text-sm font-semibold text-[var(--text-secondary)]">{card.label}</p>
      <p
        className={cn(
          "flex items-baseline font-heading text-[2rem] leading-none font-semibold tabular-nums",
          card.tone === "success" ? "text-[var(--status-success-fg)]" : "text-[var(--text-primary)]",
        )}
      >
        <span>{card.value}</span>
        {card.suffix !== undefined && (
          <span data-slot="stat-suffix" className="ml-0.5 text-lg font-medium text-[var(--text-secondary)]">
            {card.suffix}
          </span>
        )}
      </p>
      {card.caption !== null && (
        <p className="mt-auto text-sm text-[var(--text-secondary)] tabular-nums">{card.caption}</p>
      )}
    </article>
  );
}

export function StatCards({ stats }: { stats: Stats }) {
  const cards = statCards(stats);
  if (cards.length === 0) return null;
  return (
    <section
      aria-label="Ekip istatistikleri"
      data-stat-count={cards.length}
      className={cn("grid grid-cols-1 items-stretch gap-4", statGridClass(cards.length))}
    >
      {cards.map((card, index) => (
        <Card
          key={card.id}
          card={card}
          className={cards.length === 3 && index === 2 ? STRETCH_LAST_CARD : undefined}
        />
      ))}
    </section>
  );
}
