import { z } from "zod";

import { parseIstanbulDateTime } from "./date-time";

// Period creation form (US 1.1.1 / US 1.1.5).
// The same schema runs in the form and on the server (ADR-0007).
// Both dates are chosen by the program team; no default end date is calculated.

function requiredText(message: string) {
  return z.string({ error: message }).trim().min(1, { error: message });
}

/** True for a positive whole number written as text, e.g. "12". */
export function isPositiveIntegerText(value: string): boolean {
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
}

// Sprint and team ids are bigint in the database, but <select> values are text,
// so the schema keeps them as text. They are turned into numbers when saving.
function requiredId(requiredMessage: string, invalidMessage: string) {
  return requiredText(requiredMessage).refine(
    // An empty value already has the "required" message; don't add a second one.
    (value) => value === "" || isPositiveIntegerText(value),
    { error: invalidMessage }
  );
}

function requiredDateTime(message: string) {
  return requiredText(message).refine(
    // An empty value already has the "required" message; don't add a second one.
    (value) => value === "" || parseIstanbulDateTime(value) !== null,
    { error: "Geçerli bir tarih ve saat girin." }
  );
}

const dateFields = z.object({
  startsAt: requiredDateTime("Başlangıç tarihi zorunludur."),
  endsAt: requiredDateTime("Bitiş tarihi zorunludur."),
});

/** `now` is injectable so tests do not depend on the current date. */
export function createPeriodFormSchema(now: () => Date = () => new Date()) {
  return z
    .object({
      sprintId: requiredId("Sprint seçimi zorunludur.", "Geçerli bir sprint seçin."),
      teamId: requiredId("Ekip seçimi zorunludur.", "Geçerli bir ekip seçin."),
      startsAt: dateFields.shape.startsAt,
      endsAt: dateFields.shape.endsAt,
    })
    .superRefine((values, ctx) => {
      const startsAt = parseIstanbulDateTime(values.startsAt);
      const endsAt = parseIstanbulDateTime(values.endsAt);
      if (!startsAt || !endsAt) return;

      if (endsAt.getTime() <= startsAt.getTime()) {
        ctx.addIssue({
          code: "custom",
          path: ["endsAt"],
          message: "Bitiş, başlangıçtan sonra olmalıdır.",
        });
        return;
      }

      if (endsAt.getTime() <= now().getTime()) {
        ctx.addIssue({
          code: "custom",
          path: ["endsAt"],
          message: "Bitiş tarihi geçmişte olamaz.",
        });
      }
    }, {
      // Check the date range even when sprint or team is still empty.
      when: (payload) => dateFields.safeParse(payload.value).success,
    });
}

export const periodFormSchema = createPeriodFormSchema();

export type PeriodFormValues = z.infer<typeof periodFormSchema>;
