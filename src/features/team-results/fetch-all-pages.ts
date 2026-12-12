// Supabase (PostgREST) bir istekte en fazla `max_rows` satır döner (barındırılan projede varsayılan
// 1000) ve fazlasını hata vermeden keser. Bir sprintin bütün ekiplerinin sonuçları bu sınırı aşabilir;
// eksik satır ekip ortalamasını sessizce bozar. Bu yardımcı, boş sayfa gelene kadar okur.
// Sunucudaki sınır istenen sayfadan küçükse de satır atlanmaz: sonraki sayfa gelen satır sayısı
// kadar ileriden başlar. Sorgu sabit bir sıraya göre sıralanmış olmalıdır (ör. `.order("id")`).

export const PAGE_SIZE = 1000;

/** Güvenlik sınırı: sonsuz döngüye karşı. 1000 × 1000 satır bu ekranın ihtiyacının çok üstündedir. */
const MAX_PAGES = 1000;

export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => Promise<readonly T[]>,
  pageSize: number = PAGE_SIZE,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = rows.length;
    const batch = await fetchPage(from, from + pageSize - 1);
    if (batch.length === 0) return rows;
    rows.push(...batch);
  }
  throw new Error(`fetchAllPages: ${MAX_PAGES} sayfadan fazla veri var.`);
}
