// "Yeni dönem" (semester) form: an iteration in ortak.iterations and, optionally,
// its sprints in ortak.sprints. The same schema checks the form and the server
// action (ADR-0007). Dates are calendar days ("YYYY-MM-DD"), as in the tables.
import { z } from "zod";

export const ITERATION_NAME_MAX_LENGTH = 100;
export const SPRINT_NAME_MAX_LENGTH = 100;
/** Upper bound for sprint rows in one form (a semester has far fewer). */
export const MAX_SPRINTS = 30;

export const ITERATION_MESSAGES = {
  nameRequired: "Dönem adını yazın.",
  nameTooLong: `Dönem adı en fazla ${ITERATION_NAME_MAX_LENGTH} karakter olabilir.`,
  startRequired: "Başlangıç tarihini seçin.",
  endRequired: "Bitiş tarihini seçin.",
  endBeforeStart: "Bitiş, başlangıçtan sonra olmalı.",
  duplicateName: "Bu adda bir dönem var.",
  sprintNameRequired: "Sprint adını yazın.",
  sprintNameTooLong: `Sprint adı en fazla ${SPRINT_NAME_MAX_LENGTH} karakter olabilir.`,
  sprintOutsideIteration: "Sprint tarihleri dönemin içinde olmalı.",
  duplicateSprintName: "Bu dönemde aynı adda iki sprint olamaz.",
  tooManySprints: `En fazla ${MAX_SPRINTS} sprint eklenebilir.`,
  invalidForm: "Formdaki hataları düzeltin.",
  forbidden: "Bu işlem için yetkiniz yok.",
  sprintsFailed: "Sprintler kaydedilemediği için dönem oluşturulmadı. Lütfen tekrar deneyin.",
  unexpected: "Dönem oluşturulamadı. Lütfen tekrar deneyin.",
} as const;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar day in "YYYY-MM-DD" form (rejects 2026-02-30). */
export function isCalendarDay(value: string): boolean {
  if (!DAY_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function dayField(requiredMessage: string) {
  return z.string().trim().refine(isCalendarDay, requiredMessage);
}

export const sprintRowSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, ITERATION_MESSAGES.sprintNameRequired)
      .max(SPRINT_NAME_MAX_LENGTH, ITERATION_MESSAGES.sprintNameTooLong),
    startsOn: dayField(ITERATION_MESSAGES.startRequired),
    endsOn: dayField(ITERATION_MESSAGES.endRequired),
  })
  .superRefine((row, ctx) => {
    if (isCalendarDay(row.startsOn) && isCalendarDay(row.endsOn) && row.endsOn < row.startsOn) {
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: ITERATION_MESSAGES.endBeforeStart });
    }
  });

export const iterationFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, ITERATION_MESSAGES.nameRequired)
      .max(ITERATION_NAME_MAX_LENGTH, ITERATION_MESSAGES.nameTooLong),
    startsOn: dayField(ITERATION_MESSAGES.startRequired),
    endsOn: dayField(ITERATION_MESSAGES.endRequired),
    sprints: z.array(sprintRowSchema).max(MAX_SPRINTS, ITERATION_MESSAGES.tooManySprints),
  })
  .superRefine((values, ctx) => {
    const datesValid = isCalendarDay(values.startsOn) && isCalendarDay(values.endsOn);
    // Same rule as the table: check (ends_on >= starts_on); one-day periods are allowed.
    if (datesValid && values.endsOn < values.startsOn) {
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: ITERATION_MESSAGES.endBeforeStart });
    }

    const seen = new Set<string>();
    values.sprints.forEach((sprint, index) => {
      // The table has unique (iteration_id, name); compare without case like a person would.
      const key = sprint.name.trim().toLocaleLowerCase("tr");
      if (key && seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["sprints", index, "name"],
          message: ITERATION_MESSAGES.duplicateSprintName,
        });
      }
      seen.add(key);

      if (
        datesValid &&
        isCalendarDay(sprint.startsOn) &&
        isCalendarDay(sprint.endsOn) &&
        (sprint.startsOn < values.startsOn || sprint.endsOn > values.endsOn)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["sprints", index, "startsOn"],
          message: ITERATION_MESSAGES.sprintOutsideIteration,
        });
      }
    });
  });

export type IterationFormInput = z.input<typeof iterationFormSchema>;
export type IterationFormValues = z.output<typeof iterationFormSchema>;

export const EMPTY_SPRINT_ROW: IterationFormInput["sprints"][number] = { name: "", startsOn: "", endsOn: "" };
