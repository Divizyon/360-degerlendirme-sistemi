// Büyük karttaki bir ekip sütunu (086, CU-z8r3febjb0; kart birimi sprint + ekip, 23 Aralık): ekip adı ve kişi sayısı,
// büyük değişim ("+0,14 arttı") ya da önceki dönem tabanı yoksa puanın kendisi, hangi tabanla karşılaştırıldığı
// ("Kasım'da 4,08", "Üyelerin Kasım puanı 4,05", "Yeni ekip"), altında mini alan grafiği. Sütunun tamamı ekip detayına
// giden bağlantıdır. Düşen ekip vurgulu: üstte turuncu çizgi ve biraz açık zemin. Server Component; değerler
// TeamColumn'dan hazır gelir.
import Link from "next/link";

import { cn } from "@/lib/utils";

import { formatScore, formatSignedDelta } from "./results-overview";
import { SprintSparkline } from "./sprint-sparkline";
import type { TeamColumn } from "./team-summary";

const TREND_WORD: Record<"up" | "down" | "flat", string> = { up: "arttı", down: "azaldı", flat: "değişmedi" };

function trendClass(trend: TeamColumn["trend"]): string {
  if (trend === "up") return "text-[var(--status-success-fg)]";
  if (trend === "down") return "text-[var(--status-error-fg)]";
  return "text-[var(--text-primary)]";
}

export function TeamSparkColumn({ column }: { column: TeamColumn }) {
  const hasDelta = column.trend !== "none" && column.delta !== null;
  const falling = column.trend === "down";
  const bigValue = hasDelta
    ? formatSignedDelta(column.delta ?? 0)
    : column.score === null
      ? "—"
      : formatScore(column.score);
  const caption = hasDelta ? TREND_WORD[column.trend as "up" | "down" | "flat"] : "puan";

  return (
    <li className="flex border-t border-l border-[var(--border-default)]" data-trend={column.trend}>
      <Link
        href={column.href}
        className={cn(
          "relative flex w-full min-w-0 flex-col gap-3 px-5 pt-5 pb-3",
          falling && "bg-[var(--accent-subtle)]",
          "transition-colors hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-default)]",
        )}
        data-falling={falling || undefined}
      >
        {falling && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-[var(--accent-default)]" />}
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-heading text-base font-semibold text-[var(--text-primary)]">{column.name}</span>
          {column.people !== null && (
            <span className="shrink-0 text-sm text-[var(--text-secondary)] tabular-nums">{column.people} kişi</span>
          )}
        </span>
        <span className="flex flex-col gap-1">
          <span className={cn("font-heading text-[2.25rem] leading-none font-semibold tabular-nums", trendClass(column.trend))}>
            {bigValue}
          </span>
          <span className="text-sm text-[var(--text-secondary)]">{caption}</span>
          {column.baselineCaption !== null && (
            <span data-slot="baseline-caption" className="text-sm text-[var(--text-secondary)] tabular-nums">
              {column.baselineCaption}
            </span>
          )}
        </span>
        <SprintSparkline points={column.points} previousIndex={column.previousIndex} trend={column.trend} />
        <span className="sr-only">Ekip ayrıntısını aç</span>
      </Link>
    </li>
  );
}
