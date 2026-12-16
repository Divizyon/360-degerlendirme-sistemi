// Tekil akran değerlendirme kayıtları: kurallar ve mesajlar (US 6.3.2, T6.3.2-01, CU-z8r3feba69).
// Saf kurallar: veritabanına bağlanmaz.
//
// Kayıtları yalnız akran inceleme yetkisi olan program ekibi üyesi görür (AC1); sonuç görme izni yetmez.
// Yetki bütün programı kapsar (PO kararı, 15 Aralık). Yayın ve 3 kişi şartı aranmaz (AC3, AC4).
// Veritabanı aynı kuralı deg360.get_peer_review_records içinde uygular (divizyon-veri #274).

/** audit_log'da reddedilen isteğin kaynağı; başarılı okuma veritabanında aynı adla yazılır (AC6). */
export const PEER_REVIEW_RECORDS_RESOURCE = "peer_review_records";

export const PEER_REVIEW_RECORDS_PATH = "/akran-degerlendirme-kayitlari";

export const PEER_REVIEW_RECORDS_MESSAGES = {
  noAccess:
    "Akran değerlendirme kayıtlarını görme yetkiniz yok. Yetkiyi program ekibinden bir üye, Akran inceleme yetkisi sayfasından verebilir.",
  loadFailed: "Akran değerlendirme kayıtları yüklenemedi. Lütfen sayfayı yenileyin.",
  noPeriods: "Henüz dönem yok.",
  noRecords: "Bu dönemde tamamlanmış akran değerlendirmesi yok.",
  noAnswers: "Bu değerlendirmede kayıtlı yanıt yok.",
  cannotEvaluate: "Değerlendiremiyorum",
  emptyAnswer: "Yanıt yok",
  unknownPerson: "—",
  unknownQuestion: "Soru bulunamadı",
} as const;

function dbErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const { code } = error as { code?: unknown };
  return typeof code === "string" ? code : undefined;
}

/** get_peer_review_records: 42501 akran inceleme yetkisi yok. */
export function isAccessDeniedError(error: unknown): boolean {
  return dbErrorCode(error) === "42501";
}

/** get_peer_review_records: P0002 dönem yok. */
export function isPeriodNotFoundError(error: unknown): boolean {
  return dbErrorCode(error) === "P0002";
}
