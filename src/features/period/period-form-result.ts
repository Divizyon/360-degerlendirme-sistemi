// Shared, pure pieces of the period forms: the single-page form (create/edit,
// period-form.tsx) and the step-by-step create wizard (period-create-wizard.tsx).
// No React and no database here, so both forms read the same rules and the
// rules can be unit tested.

import { inventoryImportHref } from "./inventory-answers";
import { PERIOD_LIST_PATH, periodListHref } from "./period-list-filters";
import { EDIT_MESSAGES, MESSAGES } from "./period-messages";
import {
  DEFAULT_PEER_COUNT,
  isInventorySource,
  PERIOD_RELATION_GROUPS,
  type PeriodFormSource,
  type PeriodFormValues,
} from "./schemas";

export type PeriodFormField = keyof PeriodFormValues;

/** Every field of the period form, in screen order. Server field errors are matched against it. */
export const PERIOD_FORM_FIELDS: readonly PeriodFormField[] = [
  "source",
  "title",
  "sprintId",
  "teamId",
  "relationGroups",
  "peerCount",
  "startsAt",
  "endsAt",
];

/** Starting values of a new period. */
export const EMPTY_PERIOD_FORM_VALUES: PeriodFormValues = {
  source: "system",
  title: "",
  sprintId: "",
  teamId: "",
  relationGroups: [...PERIOD_RELATION_GROUPS],
  peerCount: String(DEFAULT_PEER_COUNT),
  startsAt: "",
  endsAt: "",
};

const INVENTORY_HINT =
  "Ekibin envanter cevaplarının aktarılacağı dönem. Sorular iterasyonun envanter sorularından gelir; her sprint ve ekip için bir kez açılır.";

/** One line under the source picker, explaining each source. */
export const PERIOD_SOURCE_HINTS: Record<PeriodFormSource, string> = {
  system: "Sprint ve ekip için uygulamada doldurulacak değerlendirme dönemi.",
  baseline_inventory: INVENTORY_HINT,
  end_inventory: INVENTORY_HINT,
  peer_import:
    "Geçmiş akran değerlendirmesi dosyasının aktarılacağı dönem. Değerlendirme görevleri aktarımla açılır.",
};

export type FeedbackLink = { href: string; label: string };

export type FormFeedback =
  | { type: "success"; message: string; links: readonly FeedbackLink[] }
  | { type: "error"; message: string; links?: readonly FeedbackLink[] };

export const CREATED_MESSAGE = "Dönem taslak olarak oluşturuldu.";

/**
 * Message after a period is created, with its next steps: adding its questions
 * (US 1.2.1), then the period list (US 1.1.2). An inventory's questions come
 * from the iteration; its answers are imported.
 */
export function createdPeriodFeedback(
  source: PeriodFormSource,
  periodId: string,
): FormFeedback {
  return {
    type: "success",
    message: CREATED_MESSAGE,
    links: [
      isInventorySource(source)
        ? { href: inventoryImportHref(source, periodId), label: "Cevapları aktar" }
        : { href: `/donemler/${periodId}/sorular`, label: "Soruları ekle" },
      { href: PERIOD_LIST_PATH, label: "Dönemleri gör" },
    ],
  };
}

/** The server's field errors that belong to a form field, in screen order. */
export function serverFieldErrors(
  fieldErrors: Readonly<Record<string, readonly string[] | undefined>> | undefined,
): { field: PeriodFormField; message: string }[] {
  if (!fieldErrors) return [];
  const errors: { field: PeriodFormField; message: string }[] = [];
  for (const field of PERIOD_FORM_FIELDS) {
    const messages = fieldErrors[field];
    if (messages && messages.length > 0) {
      errors.push({ field, message: messages.join(" ") });
    }
  }
  return errors;
}

/**
 * Error message of a failed save, with a link when there is a way out:
 * a conflict links to the list filtered by the chosen sprint and team
 * (US 1.1.1 AC4, US 1.1.5 AC4); an edited period that was deleted or opened
 * meanwhile links back to the list.
 */
export function periodErrorFeedback(
  result: { message: string; existingPeriodId?: string },
  values: Pick<PeriodFormValues, "sprintId" | "teamId">,
  options: { isEdit: boolean },
): FormFeedback {
  const isConflict =
    result.existingPeriodId !== undefined ||
    result.message === MESSAGES.conflict ||
    result.message === MESSAGES.inventoryConflict;
  const isGone =
    options.isEdit &&
    (result.message === EDIT_MESSAGES.notFoundOrNotDraft ||
      result.message === EDIT_MESSAGES.notFound);

  return {
    type: "error",
    message: result.message,
    links: isConflict
      ? [
          {
            href: periodListHref({ sprintId: values.sprintId, teamId: values.teamId }),
            label: "Mevcut dönemi gör",
          },
        ]
      : isGone
        ? [{ href: PERIOD_LIST_PATH, label: "Dönemlere dön" }]
        : undefined,
  };
}
