// Sonuçlar sayfasının en üstündeki ortak bar (Efe, 22 Aralık 2026): solda "Sprint sonuçları" | "Envanter sonuçları",
// sağda iki görünümü de etkileyen sprint seçici. SegmentTabs kalıbı, yeni renk yok. Başlığın üstünde, "Sonuç türü"
// etiketi ve alt çizgiyle sayfanın geri kalanından ayrılır; sprint görünümünün kendi sekmeleri (Genel bakış / Kişiler)
// bunun altındadır. ?sprint= iki görünümde ortaktır ve görünüm değişince korunur.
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

export type TopBarSprint = { id: number; name: string; dateLabel?: string };

export function ResultsModeSwitch({
  current,
  sprints = [],
  sprintId = null,
  iterationId = null,
  sprintHref,
}: {
  current: ResultsMode;
  /** Sonucu yayımlanmış sprintler, yeniden eskiye. Boşsa seçici çizilmez. */
  sprints?: readonly TopBarSprint[];
  /** Seçili sprint; envanterde null "Tüm sprintler · program geneli". */
  sprintId?: number | null;
  /** Envanterde sprint yokken görünüm değişiminde taşınacak iterasyon. */
  iterationId?: number | null;
  /** Sprint görünümünde seçeneğin bağlantısı (sekmeyi korur); verilmezse envanter bağlantısı. */
  sprintHref?: (sprintId: number) => string;
}) {
  const inventory = current === "envanter";
  const options = [
    // Program geneli yalnız envanterde anlamlı: sprint görünümünün varsayılanı zaten en yeni sprint.
    ...(inventory ? [{ id: ALL_SPRINTS_ID, label: ALL_SPRINTS_LABEL, href: inventorySprintHref(null, iterationId) }] : []),
    ...sprints.map((sprint) => ({
      id: String(sprint.id),
      label: sprint.name,
      description: sprint.dateLabel ?? null,
      href: sprintHref && !inventory ? sprintHref(sprint.id) : inventorySprintHref(sprint.id),
    })),
  ];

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
        {sprints.length > 0 && (
          <PeriodSelect
            label="Sprint"
            options={options}
            selectedId={sprintId !== null ? String(sprintId) : inventory ? ALL_SPRINTS_ID : null}
          />
        )}
      </div>
    </div>
  );
}
