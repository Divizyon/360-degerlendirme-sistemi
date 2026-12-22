// Tek kişinin sonucu: dönem sonuç ekranı `?kisi=<katılımcı id>` ile yalnız o katılımcıyı gösterir. Saf kurallar.
import type { SearchParams } from "@/features/period/period-list-filters";

/** Sonuç ekranında tek kişiyi seçen adres parametresi. */
export const PARTICIPANT_FOCUS_PARAM = "kisi";
/** Tek kişi ekranından dönülecek sayfa (ör. değerlendirme türü sayfası). */
export const RETURN_PATH_PARAM = "geri";

// Only in-app period pages: "/donemler/..." without "//", "\", spaces or control characters (no open redirect).
const RETURN_PATH_PATTERN = /^\/donemler\/[A-Za-z0-9\-_/?=&%.]*$/;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `?kisi=` değeri geçerli bir kimlikse onu, değilse null döner. */
export function readFocusParticipantId(params: SearchParams): string | null {
  const raw = params[PARTICIPANT_FOCUS_PARAM];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return UUID_PATTERN.test(trimmed) ? trimmed.toLowerCase() : null;
}

/**
 * Seçili kişi listede varsa yalnız onu döner (`focused` dolu). Kişi yoksa ya da seçim yoksa
 * bütün liste döner, `focused` null olur: ekran boş kalmaz, bütün ekip görünür.
 */
export function focusParticipants<T extends { id: string }>(
  participants: readonly T[],
  focusId: string | null,
): { participants: readonly T[]; focused: T | null } {
  if (focusId === null) return { participants, focused: null };
  const focused = participants.find((participant) => participant.id.toLowerCase() === focusId) ?? null;
  return focused ? { participants: [focused], focused } : { participants, focused: null };
}

/** `?geri=` değeri uygulama içi bir dönem sayfasıysa onu, değilse null döner. */
export function readReturnPath(params: SearchParams): string | null {
  const raw = params[RETURN_PATH_PARAM];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return null;
  return RETURN_PATH_PATTERN.test(value) && !value.includes("//") ? value : null;
}

/**
 * Bir katılımcının sonuçları: `/donemler/<id>/sonuclar?kisi=<katılımcı id>`.
 * `returnPath` verilirse `&geri=` ile eklenir; tek kişi ekranındaki "Geri dön" oraya gider.
 */
export function participantResultsHref(periodPath: string, participantId: string, returnPath?: string): string {
  const query = new URLSearchParams({ [PARTICIPANT_FOCUS_PARAM]: participantId });
  if (returnPath) query.set(RETURN_PATH_PARAM, returnPath);
  return `${periodPath}/sonuclar?${query.toString()}`;
}

/** Seçimsiz sonuç ekranı: gelinen sayfa bilinmiyorsa "Geri dön" buraya gider. */
export function allResultsHref(periodId: string): string {
  return `/donemler/${encodeURIComponent(periodId)}/sonuclar`;
}
