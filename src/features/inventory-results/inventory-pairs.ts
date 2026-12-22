// Sprint bazında envanter (veri #347, Efe kararı 22 Aralık 2026): get_inventory_section_progress artık katılımcı ×
// iterasyon × ekip için birden çok başlangıç–bitiş çifti döndürebilir (her sprintin kendi envanteri). Satırlar çifti
// baseline_period_id + end_period_id ile ayırır; sprint kolonu dönmez, dönemlerin sprint_id'si ayrıca okunur.
// Bu dosya her katılımcı × iterasyon × ekip için TEK çift seçer, böylece iki sprintin puanları ortalamaya karışmaz.
// Saf; Supabase'e dokunmaz.
//
// Eşleme kuralı:
// - Çiftin sprintleri = iki dönemin sprint_id'leri (boş olanlar hariç). Karşı türü aynı sprintte olmayan eski envanterler
//   farklı sprintli ya da sprintsiz dönemlerden oluşabilir; ikisi de doğru gösterilir.
// - Sprint seçiliyse: önce sprintlerinde seçili sprint olan çift; yoksa hiç sprinti olmayan (eski, iterasyon geneli)
//   çift. Hiçbiri yoksa `fallbackToLatest` ise en son çift, değilse kişi o sprintte yok sayılır.
// - Sprint seçili değilse en son çift. "En son" = çiftin dönemlerinden en geç başlayanı.

export type InventoryPairRow = {
  participant_id: string;
  iteration_id: number;
  team_id: number | null;
  baseline_period_id?: string | null;
  end_period_id?: string | null;
};

export type InventoryPeriodInfo = { sprintId: number | null; startsAt: string };

export const inventoryPairKey = (row: Pick<InventoryPairRow, "baseline_period_id" | "end_period_id">) =>
  `${row.baseline_period_id ?? ""}|${row.end_period_id ?? ""}`;

/** Satırlardaki envanter dönemleri (sprint_id ve başlangıç okunacak dönemler). */
export function inventoryPeriodIds(rows: readonly InventoryPairRow[]): string[] {
  return [
    ...new Set(rows.flatMap((row) => [row.baseline_period_id, row.end_period_id].filter((id): id is string => !!id))),
  ];
}

function pairSprints(row: InventoryPairRow, periods: ReadonlyMap<string, InventoryPeriodInfo>): number[] {
  const ids = [row.baseline_period_id, row.end_period_id].flatMap((id) => {
    const sprintId = id ? periods.get(id)?.sprintId : null;
    return sprintId === null || sprintId === undefined ? [] : [sprintId];
  });
  return [...new Set(ids)];
}

function pairStart(row: InventoryPairRow, periods: ReadonlyMap<string, InventoryPeriodInfo>): string {
  return [row.baseline_period_id, row.end_period_id]
    .map((id) => (id ? (periods.get(id)?.startsAt ?? "") : ""))
    .reduce((latest, value) => (value > latest ? value : latest), "");
}

/**
 * Her katılımcı × iterasyon × ekip için tek çiftin satırlarını döner (sıra korunur). Dönem bilgisi okunamamış
 * satırlar sprintsiz sayılır.
 */
export function selectInventoryPairs<T extends InventoryPairRow>(
  rows: readonly T[],
  periods: ReadonlyMap<string, InventoryPeriodInfo>,
  options: { sprintId: number | null; fallbackToLatest: boolean },
): T[] {
  const groups = new Map<string, Map<string, T>>();
  for (const row of rows) {
    const groupKey = `${row.participant_id}|${row.iteration_id}|${row.team_id ?? ""}`;
    const pairs = groups.get(groupKey) ?? new Map<string, T>();
    if (!pairs.has(inventoryPairKey(row))) pairs.set(inventoryPairKey(row), row);
    groups.set(groupKey, pairs);
  }

  const chosen = new Set<string>();
  for (const [groupKey, pairs] of groups) {
    const candidates = [...pairs.entries()];
    const latest = (list: typeof candidates) =>
      list.toSorted(
        ([keyA, a], [keyB, b]) => pairStart(b, periods).localeCompare(pairStart(a, periods)) || keyB.localeCompare(keyA),
      )[0];
    let pick: (typeof candidates)[number] | undefined;
    if (options.sprintId !== null) {
      const exact = candidates.filter(([, row]) => pairSprints(row, periods).includes(options.sprintId as number));
      const legacy = candidates.filter(([, row]) => pairSprints(row, periods).length === 0);
      pick = latest(exact) ?? latest(legacy) ?? (options.fallbackToLatest ? latest(candidates) : undefined);
    } else {
      pick = latest(candidates);
    }
    if (pick) chosen.add(`${groupKey}#${pick[0]}`);
  }
  return rows.filter((row) =>
    chosen.has(`${row.participant_id}|${row.iteration_id}|${row.team_id ?? ""}#${inventoryPairKey(row)}`),
  );
}
