"use client";

// /program-seviyesi (DIR-2; prototip PAGES.dir "Program seviyesi" kartı, CU-z8r3fedk9n).
// Sprint anahtarı + seçili sprintteki her dönem için seviye kartı. Veri ve kurallar load-program-levels.ts'den.
import { CalendarX } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/utils";

import type { ProgramLevelsPageData } from "./load-program-levels";
import { ProgramLevelCard } from "./program-level-card";
import { PERIOD_SOURCE_LABELS } from "./rules";

const MAX_SEGMENTS = 4;

/** Sprint names in load order (newest first), each once. */
export function sprintTabs(data: ProgramLevelsPageData): string[] {
  return [...new Set(data.periods.map((row) => row.sprintName))];
}

export function ProgramLevelsCardsView({
  data,
  onSave,
  onDelete,
}: {
  data: ProgramLevelsPageData;
  onSave: (input: unknown) => Promise<ActionResult<{ periodId: string; levelId: string }>>;
  onDelete: (input: unknown) => Promise<ActionResult<{ periodId: string }>>;
}) {
  const tabs = sprintTabs(data);
  const [sprint, setSprint] = useState<string | null>(tabs[0] ?? null);

  if (data.periods.length === 0 || sprint === null) {
    return (
      <EmptyState
        icon={<CalendarX />}
        title="Dönem bulunamadı"
        description="Program düzeyi seviye girişi için henüz değerlendirme dönemi yok."
      />
    );
  }

  const rows = data.periods.filter((row) => row.sprintName === sprint);
  const lockedCount = rows.filter((row) => row.locked).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-secondary)] tabular-nums">
          {rows.length} dönem · {lockedCount} kilitli · {rows.length - lockedCount} düzenlenebilir
        </p>
        {tabs.length <= MAX_SEGMENTS ? (
          <div role="group" aria-label="Sprint" className="inline-flex rounded-[var(--radius-button)] bg-[var(--bg-muted)] p-1">
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                aria-pressed={tab === sprint}
                onClick={() => setSprint(tab)}
                className={cn(
                  "rounded-[var(--radius-button)] px-3.5 py-1.5 text-sm font-semibold transition-colors",
                  tab === sprint ? "bg-[var(--bg-surface)] shadow-sm" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                {tab}
              </button>
            ))}
          </div>
        ) : (
          <label className="flex items-center gap-2 text-sm font-medium">
            Sprint
            <select
              value={sprint}
              onChange={(event) => setSprint(event.target.value)}
              className="min-h-9 rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm"
            >
              {tabs.map((tab) => (
                <option key={tab} value={tab}>
                  {tab}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((row) => (
          <li key={row.periodId} className="flex flex-col gap-1.5">
            <span className="text-xs text-[var(--text-secondary)]">
              {row.periodTitle ?? "—"} · {PERIOD_SOURCE_LABELS[row.periodSource]}
            </span>
            <ProgramLevelCard row={row} onSave={onSave} onDelete={onDelete} className="flex-1" />
          </li>
        ))}
      </ul>
    </div>
  );
}
