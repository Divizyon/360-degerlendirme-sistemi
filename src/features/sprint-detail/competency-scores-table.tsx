// Sprint detayındaki "Yetkinlik puanları" tablo kartı (088): yetkinlik başına öz, ekip ve yönetici puanı, ortalama (kalın,
// büyük) ve önceki döneme göre değişim (yeşil ▲ / kırmızı ▼). En yüksek ortalamalı satırda yeşil "EN YÜKSEK", en düşükte
// kırmızı "EN DÜŞÜK" rozeti (rozet modelden gelir). Başlıklar büyük harfle yazılır (CSS uppercase Türkçe İ'yi bozar). Satır çizgili tablo; dar ekranda yatay kaydırılır, ilk sütun sabit.
// Kart yoksa (null) ya da satır yoksa hiçbir şey çizilmez. Server Component.
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { formatScore } from "@/features/team-results/results-overview";

import type { SprintDetailCompetencyScoreRow, SprintDetailModel } from "./model";

const BADGE: Record<"highest" | "lowest", { label: string; className: string }> = {
  highest: {
    label: "EN YÜKSEK",
    className:
      "bg-[color-mix(in_srgb,var(--status-success-fg)_14%,transparent)] text-[var(--status-success-fg)]",
  },
  lowest: {
    label: "EN DÜŞÜK",
    className: "bg-[color-mix(in_srgb,var(--status-error-fg)_14%,transparent)] text-[var(--status-error-fg)]",
  },
};

export function ScoreBadge({ kind }: { kind: "highest" | "lowest" }) {
  const badge = BADGE[kind];
  return (
    <span
      data-badge={kind}
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-[4px] px-2 text-xs font-semibold tracking-wide",
        badge.className,
      )}
    >
      {badge.label}
    </span>
  );
}

export function ScoreDelta({ delta }: { delta: number | null }) {
  if (delta === null) {
    return (
      <span className="text-[var(--text-muted-soft)]">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Veri yok</span>
      </span>
    );
  }
  const rounded = Math.round(delta * 100) / 100;
  if (rounded > 0) {
    return (
      <span data-trend="up" className="font-semibold text-[var(--status-success-fg)]">
        <span aria-hidden="true">▲ </span>
        {formatScore(rounded)}
        <span className="sr-only"> arttı</span>
      </span>
    );
  }
  if (rounded < 0) {
    return (
      <span data-trend="down" className="font-semibold text-[var(--status-error-fg)]">
        <span aria-hidden="true">▼ </span>
        {formatScore(-rounded)}
        <span className="sr-only"> azaldı</span>
      </span>
    );
  }
  return (
    <span data-trend="flat" className="font-semibold text-[var(--text-secondary)]">
      {formatScore(0)}
      <span className="sr-only"> değişmedi</span>
    </span>
  );
}

function score(value: number | null): string {
  return value === null ? "—" : formatScore(value);
}

function HeaderCell({ children, align = "right" }: { children: ReactNode; align?: "left" | "right" }) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-3 text-xs font-semibold tracking-wide whitespace-nowrap text-[var(--text-secondary)]",
        align === "left" ? "sticky left-0 bg-[var(--bg-surface)] text-left" : "text-right",
      )}
    >
      {children}
    </th>
  );
}

function Row({ row }: { row: SprintDetailCompetencyScoreRow }) {
  const number = "px-4 py-3.5 text-right whitespace-nowrap tabular-nums";
  return (
    <tr className="border-t border-[var(--border-default)] hover:bg-[var(--accent-subtle)]">
      <th scope="row" className="sticky left-0 bg-[var(--bg-surface)] px-4 py-3.5 text-left font-semibold text-[var(--text-primary)]">
        <span className="flex flex-wrap items-center gap-2">
          <span>{row.name}</span>
          {row.badge !== null && <ScoreBadge kind={row.badge} />}
        </span>
      </th>
      <td className={cn(number, "text-[var(--text-secondary)]")}>{score(row.self)}</td>
      <td className={cn(number, "text-[var(--text-secondary)]")}>{score(row.team)}</td>
      <td className={cn(number, "text-[var(--text-secondary)]")}>{score(row.manager)}</td>
      <td className={cn(number, "font-heading text-lg font-semibold text-[var(--text-primary)]")}>{score(row.average)}</td>
      <td className={number}>
        <ScoreDelta delta={row.delta} />
      </td>
    </tr>
  );
}

export function CompetencyScoresTable({ scores }: { scores: SprintDetailModel["competencyScores"] }) {
  if (scores === null || scores.rows.length === 0) return null;
  return (
    <section
      aria-labelledby="competency-scores-title"
      data-slot="card"
      className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] py-5 shadow-[var(--shadow-card)] sm:py-6"
    >
      <div className="flex flex-col gap-1 px-5 sm:px-6">
        <h2 id="competency-scores-title" className="text-h3">
          Yetkinlik puanları
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">{scores.subtitle}</p>
      </div>
      <div className="overflow-x-auto px-1 sm:px-2">
        <table className="w-full min-w-[40rem] border-collapse text-base">
          <thead>
            <tr>
              <HeaderCell align="left">YETKİNLİK</HeaderCell>
              <HeaderCell>ÖZ</HeaderCell>
              <HeaderCell>EKİP</HeaderCell>
              <HeaderCell>YÖNETİCİ</HeaderCell>
              <HeaderCell>ORTALAMA</HeaderCell>
              <HeaderCell>DEĞİŞİM</HeaderCell>
            </tr>
          </thead>
          <tbody>
            {scores.rows.map((row) => (
              <Row key={row.name} row={row} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
