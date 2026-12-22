// Sonuçlar sayfasının en üstündeki seçim (Efe, 22 Aralık 2026): "Sprint sonuçları" | "Envanter sonuçları".
// SegmentTabs kalıbı (yeni renk yok). Üst seviye olduğu belli olsun diye başlığın üstünde, "Sonuç türü" etiketiyle ve
// alt çizgiyle sayfanın geri kalanından ayrılır; sprint görünümünün kendi sekmeleri (Genel bakış / Kişiler) bunun altındadır.
import { SegmentTabs } from "@/features/sprint-people/segment-tabs";

import { RESULTS_MODES, resultsModeHref, type ResultsMode } from "./results-mode";

export function ResultsModeSwitch({
  current,
  sprintId,
  iterationId,
}: {
  current: ResultsMode;
  /** Sprint görünümüne dönerken korunacak sprint. */
  sprintId?: number | null;
  /** Envanter görünümüne geçerken açılacak iterasyon. */
  iterationId?: number | null;
}) {
  return (
    <div className="flex flex-col gap-2 border-b border-[var(--border-default)] pb-4" data-print-hidden>
      <span className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">Sonuç türü</span>
      <SegmentTabs
        ariaLabel="Sonuç türü"
        current={current}
        items={RESULTS_MODES.map((mode) => ({
          ...mode,
          href: resultsModeHref(mode.id, { sprintId, iterationId }),
        }))}
      />
    </div>
  );
}
