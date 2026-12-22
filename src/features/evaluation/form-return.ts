// Where the evaluation form goes back to ("Taslak olarak kaydet", the back link, the "Gönderildi" screen).
// The form opens from two lists: "Değerlendirmelerim" and "Geri bildirimler → Verdiğim geri bildirimler".
// The second one adds `?geri=<its address>`, so its period and filters are kept. Pure, also used in the browser.
import type { Role } from "@/lib/auth/roles";

export const FORM_RETURN_PARAM = "geri";
export const TASKS_PATH = "/degerlendirmelerim";
const FEEDBACK_PATH = "/geri-bildirimler";
export const GIVEN_FEEDBACK_PATH = `${FEEDBACK_PATH}?gorunum=verilen`;

export const BACK_TO_TASKS_LABEL = "Değerlendirme görevlerime dön";
export const BACK_TO_GIVEN_LABEL = "Verdiğim geri bildirimlere dön";

export type FormReturn = { href: string; label: string };

/** The task list: the default way back. */
export const TASKS_RETURN: FormReturn = { href: TASKS_PATH, label: BACK_TO_TASKS_LABEL };

/** `?geri=` when it is the "Verdiğim geri bildirimler" tab, else null: no other address is followed (no open redirect). */
export function readFormReturnPath(raw: string | string[] | undefined): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string" || !value.startsWith(`${FEEDBACK_PATH}?`)) return null;
  const query = new URLSearchParams(value.slice(FEEDBACK_PATH.length + 1));
  return query.get("gorunum") === "verilen" ? `${FEEDBACK_PATH}?${query.toString()}` : null;
}

/** The program team has no "Değerlendirmelerim" page, so its default is the given-feedback tab. */
export function resolveFormReturn(returnPath: string | null, role: Role | null): FormReturn {
  if (returnPath) return { href: returnPath, label: BACK_TO_GIVEN_LABEL };
  if (role === "program_ekibi") return { href: GIVEN_FEEDBACK_PATH, label: BACK_TO_GIVEN_LABEL };
  return TASKS_RETURN;
}

export function evaluationFormHref(assignmentId: string, returnPath: string | null = null): string {
  const path = `/degerlendirmeler/${encodeURIComponent(assignmentId)}`;
  return returnPath ? `${path}?${new URLSearchParams({ [FORM_RETURN_PARAM]: returnPath }).toString()}` : path;
}
