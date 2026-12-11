// US 5.1.3 AC3 – yeniden hesaplamada değişmeyen sonucun güncellenme zamanı (computed_at) değişmez.
// Saf fonksiyon; veritabanına bağlanmaz. Kayıt (replaceResults) eski satırları silip yenilerini yazdığı
// için zaman burada açıkça verilir: içeriği eski bir satırla birebir aynı olan yeni satır o satırın
// zamanını alır, değişen ya da yeni satır şimdiki zamanı alır. Program İzleme bu zamanı
// source_updated_at olarak okur (pizle_360_v1 sözleşmesi §5.1).

/** Karşılaştırmaya girmeyen alanlar: veritabanının verdiği kimlik ve zamanın kendisi. */
const IGNORED_FIELDS = new Set(["id", "computed_at"]);

/** numeric kolonlar veritabanından sayı ya da metin dönebilir; ikisi de sayı olarak karşılaştırılır. */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return (a ?? null) === (b ?? null);
  if (a === null || b === null) return false;
  if (typeof a === "number" || typeof b === "number") {
    const x = Number(a);
    const y = Number(b);
    return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) < 1e-9;
  }
  return false;
}

/** Yeni satırın alanları eski satırda aynı mı (eski satırdaki fazla kolonlar yok sayılır). */
function sameContent(next: Record<string, unknown>, previous: Record<string, unknown>): boolean {
  for (const key of Object.keys(next)) {
    if (IGNORED_FIELDS.has(key)) continue;
    if (!sameValue(next[key], previous[key])) return false;
  }
  return true;
}

/**
 * Her yeni satıra computed_at verir. Aynı içerikli eski satır varsa onun zamanı (her eski satır en
 * fazla bir yeni satıra), yoksa `now`.
 */
export function keepComputedAt<T extends object>(
  rows: readonly T[],
  previous: readonly ({ computed_at: string } & object)[] | null,
  now: string,
): (T & { computed_at: string })[] {
  const unused = [...(previous ?? [])];
  return rows.map((row) => {
    const index = unused.findIndex((old) =>
      sameContent(row as Record<string, unknown>, old as Record<string, unknown>),
    );
    if (index === -1) return { ...row, computed_at: now };
    const [match] = unused.splice(index, 1);
    return { ...row, computed_at: match.computed_at };
  });
}
