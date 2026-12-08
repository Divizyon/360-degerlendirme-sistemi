// Ağırlıkların ne zaman değiştirilebileceği (US 1.2.3, T1.2.3-02, AC6).
// Saf fonksiyon: veritabanına bağlanmaz. Beklenen kural ihlali hata olarak
// fırlatılmaz, Türkçe mesajla döner (ADR-0013).

export type RuleResult = { ok: true } | { ok: false; message: string };

export const WEIGHT_RULE_MESSAGES = {
  notDraft: "Ağırlıklar yalnızca taslak dönemde değiştirilebilir.",
} as const;

/**
 * Ağırlıklar yalnızca Taslak dönemde değiştirilebilir; dönem başlatıldıktan sonra sabittir.
 * Durum, deg360.periods.status değeridir. Yalnızca "draft" izin verir; bilinmeyen
 * bir durum da dahil diğer her değer değişikliği engeller.
 */
export function checkWeightsEditable(periodStatus: string): RuleResult {
  if (periodStatus === "draft") return { ok: true };
  return { ok: false, message: WEIGHT_RULE_MESSAGES.notDraft };
}
