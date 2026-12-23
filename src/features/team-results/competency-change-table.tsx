// Ekip puan kartlarının altındaki yetkinlik değişimi tablosu (086, CU-z8r3febjb0). Tek kart, ızgara düzeni: solda
// yetkinlik sütunu, sonra kartlarla aynı sırada ekip (sprint + ekip) başına bir sütun.
// - Başlık: ekip adı, büyük puan, değişim hapı (yeşil ▲ / kırmızı ▼) ve taban yazısı ("Kasım'da 4,20",
//   "Üyelerin Kasım puanı 4,05", "Yeni ekip").
// - Satırlar: yetkinlik başına iki yönlü çubuk; ortada ince sıfır ekseni. Artış sağa yeşil çubuk (etiket solda),
//   azalış sola kırmızı çubuk (etiket sağda). Uzunluk tablodaki en büyük değişime göre (changeBarPercent).
// - Alt satır: "Özet" ve ekip başına "5 arttı, 1 azaldı".
// Puanı düşen ekibin sütunu baştan sona hafif kırmızı zeminlidir. Dar ekranda yatay kaydırılır.
// Server Component; değerler CompetencyChangeTable'dan hazır gelir.
import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";

import { changeBarPercent, type CompetencyChangeSprint, type CompetencyChangeTable } from "./competency-changes";
import { formatScore, formatSignedDelta } from "./results-overview";

const FALLING_TINT = "bg-[color-mix(in_srgb,var(--status-error-fg)_7%,transparent)]";

const columnKey = (column: CompetencyChangeSprint) => column.key ?? String(column.sprintId);

function gridStyle(sprintCount: number): CSSProperties {
  return { gridTemplateColumns: `minmax(11rem, 1.2fr) repeat(${sprintCount}, minmax(10rem, 1fr))` };
}

function Cell({
  role,
  falling = false,
  className,
  children,
}: {
  role: "columnheader" | "rowheader" | "cell";
  falling?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role={role} data-falling={falling ? "true" : undefined} className={cn("px-4", falling && FALLING_TINT, className)}>
      {children}
    </div>
  );
}

function DeltaPill({ delta }: { delta: number }) {
  const base = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums";
  if (delta > 0) {
    return (
      <span
        data-trend="up"
        className={cn(base, "bg-[color-mix(in_srgb,var(--status-success-fg)_14%,transparent)] text-[var(--status-success-fg)]")}
      >
        <span aria-hidden="true">▲ </span>
        {formatScore(delta)}
        <span className="sr-only"> arttı</span>
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span
        data-trend="down"
        className={cn(base, "bg-[color-mix(in_srgb,var(--status-error-fg)_14%,transparent)] text-[var(--status-error-fg)]")}
      >
        <span aria-hidden="true">▼ </span>
        {formatScore(-delta)}
        <span className="sr-only"> azaldı</span>
      </span>
    );
  }
  return (
    <span data-trend="flat" className={cn(base, "bg-[var(--bg-muted)] text-[var(--text-secondary)]")}>
      {formatScore(0)}
      <span className="sr-only"> değişmedi</span>
    </span>
  );
}

function SprintHeader({ sprint }: { sprint: CompetencyChangeSprint }) {
  return (
    <Cell role="columnheader" falling={sprint.falling} className="flex flex-col items-start gap-1.5 pt-5 pb-4 text-left">
      <span className="font-heading text-base font-semibold text-[var(--text-primary)]">{sprint.name}</span>
      <span className="font-heading text-[1.75rem] leading-none font-semibold text-[var(--text-primary)] tabular-nums">
        {sprint.score === null ? "—" : formatScore(sprint.score)}
      </span>
      {sprint.delta !== null && <DeltaPill delta={sprint.delta} />}
      {sprint.previousCaption !== null && (
        <span className="text-sm text-[var(--text-secondary)] tabular-nums">{sprint.previousCaption}</span>
      )}
    </Cell>
  );
}

/** İki yönlü çubuk: ortada sıfır ekseni; artış sağa (etiket solda), azalış sola (etiket sağda). */
function ChangeBar({ change, maxChange }: { change: number | null; maxChange: number }) {
  if (change === null) {
    return (
      <div className="flex h-7 items-center justify-center text-[var(--text-muted-soft)]" data-side="none">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Veri yok</span>
      </div>
    );
  }
  const side = change > 0 ? "right" : change < 0 ? "left" : "zero";
  const width = `${changeBarPercent(change, maxChange) / 2}%`;
  const color =
    side === "right"
      ? "text-[var(--status-success-fg)]"
      : side === "left"
        ? "text-[var(--status-error-fg)]"
        : "text-[var(--text-secondary)]";
  return (
    <div className="relative h-7" data-side={side}>
      <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-[var(--border-strong)]" />
      {side !== "zero" && (
        <span
          aria-hidden="true"
          data-bar={side}
          style={{ width }}
          className={cn(
            "absolute top-1/2 h-3 -translate-y-1/2 rounded-[4px]",
            side === "right"
              ? "left-1/2 bg-[var(--status-success-fg)]"
              : "right-1/2 bg-[var(--status-error-fg)]",
          )}
        />
      )}
      <span
        className={cn(
          "absolute top-1/2 -translate-y-1/2 text-sm font-semibold whitespace-nowrap tabular-nums",
          side === "left" ? "left-1/2 ml-2" : "right-1/2 mr-2",
          color,
        )}
      >
        {formatSignedDelta(change)}
      </span>
    </div>
  );
}

/** Yetkinlik değişimi tablosu; yetkinlik satırı yoksa hiçbir şey çizilmez. */
export function CompetencyChangeTableCard({ table }: { table: CompetencyChangeTable | null }) {
  if (table === null || table.rows.length === 0 || table.sprints.length === 0) return null;
  const style = gridStyle(table.sprints.length);
  const minWidth = { minWidth: `${11 + table.sprints.length * 10}rem` };
  return (
    <section
      aria-label="Yetkinlik değişimi"
      data-slot="card"
      className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
    >
      <div className="overflow-x-auto">
        <div role="table" aria-label="Ekip başına yetkinlik değişimi" style={minWidth}>
          <div role="rowgroup">
            <div role="row" className="grid" style={style}>
              <Cell role="columnheader" className="flex items-end pb-4 text-sm font-semibold text-[var(--text-secondary)]">
                Yetkinlik
              </Cell>
              {table.sprints.map((sprint) => (
                <SprintHeader key={columnKey(sprint)} sprint={sprint} />
              ))}
            </div>
          </div>
          <div role="rowgroup">
            {table.rows.map((row) => (
              <div key={row.competencyId} role="row" className="grid border-t border-[var(--border-default)]" style={style}>
                <Cell role="rowheader" className="flex items-center py-3 font-semibold text-[var(--text-primary)]">
                  {row.name}
                </Cell>
                {table.sprints.map((sprint, index) => (
                  <Cell key={columnKey(sprint)} role="cell" falling={sprint.falling} className="py-3">
                    <ChangeBar change={row.changes[index] ?? null} maxChange={table.maxChange} />
                  </Cell>
                ))}
              </div>
            ))}
          </div>
          <div role="rowgroup">
            <div role="row" className="grid border-t border-[var(--border-default)]" style={style}>
              <Cell role="rowheader" className="py-4 text-sm font-semibold text-[var(--text-secondary)]">
                Özet
              </Cell>
              {table.sprints.map((sprint) => (
                <Cell key={columnKey(sprint)} role="cell" falling={sprint.falling} className="py-4">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">{sprint.summary ?? "—"}</span>
                </Cell>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
