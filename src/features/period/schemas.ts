import { z } from "zod";

import { RATER_TYPES } from "@/lib/rater-types";
import type { Database } from "@/types/database";

import { parseIstanbulDateTime } from "./date-time";

// Period creation form (US 1.1.1 / US 1.1.5).
// The same schema runs in the form and on the server (ADR-0007).
// In create mode, selecting a sprint pre-fills endsAt to sprint ends_on + 3 calendar days at 23:59 (Turkey time);
// the program team can still adjust both dates manually.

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

/**
 * Where a period's answers come from (US 2.2.1). "system": evaluations filled in the app,
 * tied to a sprint and a team. "peer_import": past peer evaluations imported from a file;
 * no sprint or team, and its assignments are opened by the import, not by the app.
 * Values are the same as deg360.period_source.
 */
export const PERIOD_FORM_SOURCES = ["system", "peer_import"] as const satisfies readonly Database["deg360"]["Enums"]["period_source"][];
export type PeriodFormSource = (typeof PERIOD_FORM_SOURCES)[number];

export const PERIOD_SOURCE_LABELS: Record<PeriodFormSource, string> = {
  system: "Sistem dönemi",
  peer_import: "Geçmiş akran aktarımı",
};

export const PERIOD_TITLE_MAX_LENGTH = 120;

const sprintIdField = requiredId("Sprint seçimi zorunludur.", "Geçerli bir sprint seçin.");
const teamIdField = requiredId("Ekip seçimi zorunludur.", "Geçerli bir ekip seçin.");
const titleField = requiredText("Dönem adı zorunludur.").max(PERIOD_TITLE_MAX_LENGTH, {
  error: `Dönem adı en fazla ${PERIOD_TITLE_MAX_LENGTH} karakter olabilir.`,
});

/** Source-dependent fields, read as plain text so they can be checked even when a date is still empty. */
const sourceFields = z.object({
  source: z.enum(PERIOD_FORM_SOURCES),
  sprintId: z.string(),
  teamId: z.string(),
  title: z.string(),
});

/** Copies the first error of `schema` for `value` onto `path`. */
function checkField(ctx: z.RefinementCtx, schema: z.ZodType, value: unknown, path: string) {
  const result = schema.safeParse(value);
  if (!result.success) {
    ctx.addIssue({ code: "custom", path: [path], message: result.error.issues[0]?.message ?? "Geçersiz değer." });
  }
}

/** `now` is injectable so tests do not depend on the current date. */
export function createPeriodFormSchema(now: () => Date = () => new Date()) {
  return z
    .object({
      // Left out (older callers, edit form): a system period.
      source: z.enum(PERIOD_FORM_SOURCES, { error: "Dönem kaynağını seçin." }).default("system"),
      // A system period needs sprint and team; an import period needs a title instead.
      sprintId: z.string().trim().default(""),
      teamId: z.string().trim().default(""),
      title: z.string().trim().default(""),
      startsAt: dateFields.shape.startsAt,
      endsAt: dateFields.shape.endsAt,
    })
    .superRefine((values, ctx) => {
      if (values.source === "system") {
        checkField(ctx, sprintIdField, values.sprintId, "sprintId");
        checkField(ctx, teamIdField, values.teamId, "teamId");
      } else {
        checkField(ctx, titleField, values.title, "title");
      }
    }, {
      // Check these even when a date is still empty, so every field shows its error.
      when: (payload) => sourceFields.safeParse(payload.value).success,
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
      // Check the date range even when another field is still empty.
      when: (payload) => dateFields.safeParse(payload.value).success,
    });
}

export const periodFormSchema = createPeriodFormSchema();

/** What the form fields hold before the schema runs. */
export type PeriodFormInput = z.input<typeof periodFormSchema>;

/** What the form holds and sends (every field filled in, "" when empty). */
export type PeriodFormValues = z.output<typeof periodFormSchema>;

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
