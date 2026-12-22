// Kişi sayfası 2. bölüm "Envanter testi sonuçları" (Efe, 22 Aralık 2026). Saf: satırları data.ts okur.
// Bölüm puanları deg360.get_inventory_section_progress'ten (veritabanı hesaplar; kişinin kendi ekranıyla aynı
// buildMyInventoryProgress kuralı). Genel değer, sprint dönemlerine kaydedilmiş envanter türü puanlarıdır
// (participant_type_scores: baseline_inventory / end_inventory); yeniden hesaplanmaz, yoksa boş kalır.
import type { MemberSectionCell, MemberStatus } from "@/features/mentor-inventory-progress/inventory-progress";
import type { SectionProgressRow } from "@/features/mentor-inventory-progress/schemas";
import { selectInventoryPairs, type InventoryPeriodInfo } from "@/features/inventory-results/inventory-pairs";
import { buildMyInventoryProgress, listMyInventoryGroups } from "@/features/results/my-inventory-progress";

import type { TypeScoreRow } from "./person-scores";

export type PersonInventoryGroup = { key: string; label: string; status: MemberStatus; sections: MemberSectionCell[] };
export type PersonInventory = {
  /** Kayıtlı envanter türü puanları (en son dönemden); yoksa null. */
  overall: { baseline: number | null; end: number | null };
  groups: PersonInventoryGroup[];
};

/** Sprintin iterasyonundaki envanter grupları (iterasyon × ekip). Satırı yoksa grup listesi boş. */
export function buildPersonInventory(input: {
  participantId: string;
  iterationId: number | null;
  sectionRows: readonly SectionProgressRow[];
  /** Kişinin sprint dönemlerindeki tür puanları, dönem sırasıyla (son dönem sonda). */
  typeRows: readonly TypeScoreRow[];
  periodOrder: readonly string[];
  names: { iterations: ReadonlyMap<number, string>; teams: ReadonlyMap<number, string> };
  /**
   * Sprint bazında envanter (veri #347): seçili sprintin çifti, yoksa en son çift. Verilmezse satırlar olduğu gibi
   * (her grupta tek çift varsayılır).
   */
  pairs?: { sprintId: number | null; periods: ReadonlyMap<string, InventoryPeriodInfo> };
}): PersonInventory {
  const own = input.sectionRows.filter(
    (row) => row.participant_id === input.participantId && row.iteration_id === input.iterationId,
  );
  const rows = input.pairs
    ? selectInventoryPairs(own, input.pairs.periods, { sprintId: input.pairs.sprintId, fallbackToLatest: true })
    : own;
  const groups = listMyInventoryGroups(rows, input.names).flatMap((group) => {
    const progress = buildMyInventoryProgress(input.participantId, group, rows, []);
    return progress ? [{ key: group.key, label: group.label, status: progress.status, sections: progress.sections }] : [];
  });

  const latest = (type: string): number | null => {
    for (const periodId of [...input.periodOrder].reverse()) {
      const row = input.typeRows.find((r) => r.period_id === periodId && r.evaluation_type === type);
      if (row && row.score !== null && Number.isFinite(Number(row.score))) return Number(row.score);
    }
    return null;
  };
  return { overall: { baseline: latest("baseline_inventory"), end: latest("end_inventory") }, groups };
}
