import { z } from "zod";

import { RATER_TYPES } from "@/lib/rater-types";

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

/** A period id (`deg360.periods.id` is a uuid). It comes from the address bar or the browser. */
export const periodIdSchema = z.uuid();

// Default number of peers each member evaluates in a large team (DEG-1.12 AC3, AC4).
export const DEFAULT_PEER_COUNT = 4;

// Which relations are open in a period, and how many peers each member evaluates.
// Every relation is open by default (DEG-1.12 AC1). User-facing messages are Turkish (ADR-0007).
export const assignmentSettingsSchema = z.object({
  self: z.boolean({ error: "Öz değerlendirme ayarı geçersiz." }).default(true),
  peer: z.boolean({ error: "Akran değerlendirmesi ayarı geçersiz." }).default(true),
  mentorToMember: z
    .boolean({ error: "Mentor → üye ayarı geçersiz." })
    .default(true),
  memberToMentor: z
    .boolean({ error: "Üye → mentor ayarı geçersiz." })
    .default(true),
  peerCount: z
    .number({ error: "Akran sayısı bir sayı olmalıdır." })
    .int({ error: "Akran sayısı tam sayı olmalıdır." })
    .min(1, { error: "Akran sayısı en az 1 olmalıdır." })
    .default(DEFAULT_PEER_COUNT),
});

// Input may omit fields (defaults apply); output always has every field.
export type AssignmentSettingsInput = z.input<typeof assignmentSettingsSchema>;
export type AssignmentSettings = z.output<typeof assignmentSettingsSchema>;

// Period-level assignment configuration read from `deg360.periods`
// (`assignment_rater_types` and `peer_count`).
export const periodAssignmentConfigSchema = z.object({
  assignmentRaterTypes: z
    .array(z.enum(RATER_TYPES, { error: "Geçersiz değerlendirme ilişkisi." }))
    .default(["self", "teammate", "mentor", "member_to_mentor"]),
  peerCount: assignmentSettingsSchema.shape.peerCount,
});

export type PeriodAssignmentConfigInput = z.input<typeof periodAssignmentConfigSchema>;
export type PeriodAssignmentConfig = z.output<typeof periodAssignmentConfigSchema>;

// Manual assignment addition form & server validation (US 1.3.3 AC1–AC3).
export const addManualAssignmentSchema = z.object({
  raterId: z.uuid({ error: "Geçerli bir değerlendiren seçin." }),
  rateeId: z.uuid({ error: "Geçerli bir değerlendirilen seçin." }),
  raterType: z.enum(RATER_TYPES, { error: "Geçerli bir ilişki seçin." }),
});

export type AddManualAssignmentValues = z.infer<typeof addManualAssignmentSchema>;

/** An assignment id (`deg360.assignments.id` is a uuid). */
export const assignmentIdSchema = z.uuid();
