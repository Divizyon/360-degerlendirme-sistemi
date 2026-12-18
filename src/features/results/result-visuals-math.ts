// Sonuç ekranlarının görsel parçaları için saf hesaplar (CU-z8r3fedk9n, UI uyarlama). Veritabanına bağlanmaz,
// puan kuralı değiştirmez: yalnız zaten hesaplanmış puanların çizimde nasıl yer kaplayacağını bulur.

export const SCORE_MAX = 5;
export const SCORE_MIN = 1;

/** Puanı 0–100 aralığında yüzdeye çevirir (çubuk genişliği, gösterge açısı). Geçersiz değerde 0. */
export function scorePercent(
  score: number | null,
  max: number = SCORE_MAX,
): number {
  if (score === null || !Number.isFinite(score) || max <= 0) return 0;
  return Math.min(100, Math.max(0, (score / max) * 100));
}

/**
 * Isı hücresinin vurgu rengi yoğunluğu (color-mix yüzdesi). 1 → 12, 5 → 80; aradaki puanlar doğrusal.
 * Hücre rengi her zaman token'dan gelir (`--accent-default`), burada yalnız oran hesaplanır.
 */
export function heatMixPercent(score: number | null): number {
  if (score === null || !Number.isFinite(score)) return 0;
  const clamped = Math.min(SCORE_MAX, Math.max(SCORE_MIN, score));
  return Math.round(
    12 + ((clamped - SCORE_MIN) / (SCORE_MAX - SCORE_MIN)) * 68,
  );
}

export type RankedItem = { id: string; name: string; score: number | null };

/**
 * Güçlü yönler (en yüksek) ve gelişim alanları (en düşük). Puanı olmayan yetkinlik sıralamaya girmez.
 * Az yetkinlik varsa iki liste çakışmaz: önce güçlü yönler doldurulur, kalan en düşükler gelişim alanı olur.
 */
export function rankStrengths(
  items: readonly RankedItem[],
  count = 2,
): { strengths: RankedItem[]; growth: RankedItem[] } {
  const scored = items
    .filter(
      (item): item is RankedItem & { score: number } =>
        item.score !== null && Number.isFinite(item.score),
    )
    .toSorted(
      (a, b) => b.score - a.score || a.name.localeCompare(b.name, "tr"),
    );
  const strengthCount = Math.min(count, Math.ceil(scored.length / 2));
  const strengths = scored.slice(0, strengthCount);
  const growth = scored.slice(strengthCount).toReversed().slice(0, count);
  return { strengths, growth };
}

/**
 * Öz değerlendirme ile diğer kaynakların ortalaması arasındaki fark (görsel kör nokta sütunu).
 * Öz puan ya da başka kaynak yoksa null. Gizli/hesaplanamayan kaynak (null) ortalamaya girmez.
 */
export function selfVsOthersGap(
  self: number | null,
  others: readonly (number | null)[],
): number | null {
  if (self === null) return null;
  const valid = others.filter(
    (value): value is number => value !== null && Number.isFinite(value),
  );
  if (valid.length === 0) return null;
  return self - valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

/** Ortadan iki yana açılan fark çubuğunun yarı genişliği (0–50). `cap` farkı tam yarıya denk gelir. */
export function gapHalfWidthPercent(gap: number | null, cap = 1.5): number {
  if (gap === null || !Number.isFinite(gap) || cap <= 0) return 0;
  return Math.min(Math.abs(gap) / cap, 1) * 50;
}
