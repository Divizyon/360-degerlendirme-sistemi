export const PARTICIPANTS_PATH = "/katilimcilar";
export const NEW_PARTICIPANT_PATH = "/katilimcilar/yeni";

/** A person's page (EK 3). */
export function personHref(userId: string): string {
  return `${PARTICIPANTS_PATH}/${userId}`;
}

export function editPersonHref(userId: string): string {
  return `${personHref(userId)}/duzenle`;
}

/** Shown on the list after a person was deleted (`?silindi=1`). */
export const DELETED_PARAM = "silindi";

/** Shown on a person's page after saving (`?kaydedildi=1`). */
export const SAVED_PARAM = "kaydedildi";

/** List on the new person's kind tab, so they are easy to see. */
export function participantsKindHref(kind: string): string {
  return `${PARTICIPANTS_PATH}?tur=${encodeURIComponent(kind)}`;
}

/** Today as "YYYY-MM-DD" in Turkey's time zone (default joining day). */
export function todayInIstanbul(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
