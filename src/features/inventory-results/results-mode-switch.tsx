// Sonuçlar sayfasının en üstündeki ortak bar (Efe, 22 Aralık 2026): solda "Sprint sonuçları" | "Envanter sonuçları",
// sağda iki görünümü birlikte etkileyen Dönem → Sprint seçicileri (ortak PeriodSelect). SegmentTabs kalıbı, yeni renk
// yok. Başlığın üstünde, "Sonuç türü" etiketi ve alt çizgiyle sayfanın geri kalanından ayrılır; sprint görünümünün kendi
// sekmeleri (Genel bakış / Kişiler) bunun altındadır. ?iterasyon= ve ?sprint= iki görünümde ortaktır, görünüm değişince
// korunur. Sprint listesi seçili döneme göre süzülür.
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { SegmentTabs } from "@/features/sprint-people/segment-tabs";

import {
  ALL_SPRINTS_ID,
  ALL_SPRINTS_LABEL,
  inventorySprintHref,
  RESULTS_MODES,
  resultsModeHref,
  type ResultsMode,
} from "./results-mode";

export type TopBarSprint = { id: number; name: string; dateLabel?: string; iterationId: number | null };
export type TopBarIteration = { id: number; name: string };

export function ResultsModeSwitch({
  current,
  iterations = [],
  sprints = [],
  iterationId = null,
  sprintId = null,
  sprintHref,
  iterationHref,
}: {
  current: ResultsMode;
  /** Dönemler (iterasyon), yeniden eskiye. Boşsa dönem seçici çizilmez. */
  iterations?: readonly TopBarIteration[];
  /** Sonucu yayımlanmış sprintler, yeniden eskiye; seçili döneme göre süzülür. */
  sprints?: readonly TopBarSprint[];
  iterationId?: number | null;
  /** Seçili sprint; envanterde null "Tüm sprintler · program geneli". */
  sprintId?: number | null;
  /** Sprint görünümünde seçeneklerin bağlantısı (sekmeyi korur); verilmezse envanter bağlantısı. */
  sprintHref?: (sprintId: number, iterationId: number | null) => string;
  iterationHref?: (iterationId: number) => string;
}) {
  const inventory = current === "envanter";
  const visibleSprints = iterationId === null ? sprints : sprints.filter((sprint) => sprint.iterationId === iterationId);
  const sprintOptions = [
    // Program geneli yalnız envanterde anlamlı: sprint görünümünün varsayılanı dönemin en son sprinti.
    ...(inventory ? [{ id: ALL_SPRINTS_ID, label: ALL_SPRINTS_LABEL, href: inventorySprintHref(null, iterationId) }] : []),
    ...visibleSprints.map((sprint) => ({
      id: String(sprint.id),
      label: sprint.name,
      description: sprint.dateLabel ?? null,
      href:
        sprintHref && !inventory
          ? sprintHref(sprint.id, sprint.iterationId)
          : inventorySprintHref(sprint.id, sprint.iterationId),
    })),
  ];
  const iterationOptions = iterations.map((iteration) => ({
    id: String(iteration.id),
    label: iteration.name,
    href: iterationHref && !inventory ? iterationHref(iteration.id) : inventorySprintHref(null, iteration.id),
  }));

  return (
    <div className="flex flex-col gap-2 border-b border-[var(--border-default)] pb-4" data-print-hidden>
      <span className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">Sonuç türü</span>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentTabs
          ariaLabel="Sonuç türü"
          current={current}
          items={RESULTS_MODES.map((mode) => ({
            ...mode,
            href: resultsModeHref(mode.id, { sprintId, iterationId }),
          }))}
        />
        <div className="flex flex-wrap items-center gap-3">
          {iterationOptions.length > 0 && (
            <PeriodSelect
              label="Dönem"
              options={iterationOptions}
              selectedId={iterationId !== null ? String(iterationId) : null}
            />
          )}
          {sprintOptions.length > 0 && (
            <PeriodSelect
              label="Sprint"
              options={sprintOptions}
              selectedId={sprintId !== null ? String(sprintId) : inventory ? ALL_SPRINTS_ID : null}
            />
          )}
        </div>
      </div>
    </div>
  );
}
