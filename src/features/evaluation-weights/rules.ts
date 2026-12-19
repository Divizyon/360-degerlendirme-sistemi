// Ağırlıkların ne zaman değiştirilebileceği (US 1.2.3, T1.2.3-02).
// Saf fonksiyon: veritabanına bağlanmaz. Beklenen kural ihlali hata olarak
// fırlatılmaz, Türkçe mesajla döner (ADR-0013).

export type RuleResult = { ok: true } | { ok: false; message: string };

export const WEIGHT_RULE_MESSAGES = {
  locked: "Sonuçlar yayımlandı, ağırlıklar kilitli.",
  recalculates: "Kaydedince bu dönemin puanları yeniden hesaplanır.",
} as const;

/** deg360.periods.status "draft" mı? Soru puanları hâlâ yalnız taslakta değişir (question-scores). */
export function isDraftPeriod(periodStatus: string): boolean {
  return periodStatus === "draft";
}

/**
 * Karar #90 (Efe rev25): ağırlıklar dönemin sonuçları yayımlanana kadar değiştirilebilir;
 * değişince puanlar yeniden hesaplanır. `resultStatus` deg360.periods.result_status değeridir;
 * yalnız "published" kilitler (boş ya da bilinmeyen değer kilitlemez).
 */
export function checkWeightsEditable(resultStatus: string | null): RuleResult {
  if (resultStatus === "published") return { ok: false, message: WEIGHT_RULE_MESSAGES.locked };
  return { ok: true };
}

/** Taslak olmayan (açık/kapalı) dönemde kayıt, hesaplanmış puanları yeniden hesaplatır. */
export function weightsSaveRecalculates(periodStatus: string): boolean {
  return !isDraftPeriod(periodStatus);
}
