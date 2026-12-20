// "Sprint oluştur" form (050): one row of ortak.sprints inside a program period
// (ortak.iterations). The same schema checks the form and the server action
// (ADR-0007). Dates are calendar days ("YYYY-MM-DD"), as in the table.
//
// The base schema checks the fields alone. Rules that need the program period
// (dates inside it, no overlap with its other sprints, unique name) come from
// `sprintFormSchemaFor(context)`: the page passes the context it read, and the
// action builds it again from the database, so the browser cannot skip them.
import { z } from "zod";

import { isCalendarDay } from "@/features/iteration/schemas";

export const SPRINT_NAME_MAX_LENGTH = 100;

export const SPRINT_MESSAGES = {
  iterationRequired: "Önce bir program dönemi seçin.",
  nameRequired: "Sprint adını yazın.",
  nameTooLong: `Sprint adı en fazla ${SPRINT_NAME_MAX_LENGTH} karakter olabilir.`,
  startRequired: "Başlangıç tarihini seçin.",
  endRequired: "Bitiş tarihini seçin.",
  endBeforeStart: "Bitiş, başlangıçla aynı gün ya da sonrası olmalı.",
  outsideIteration: "Sprint tarihleri seçili program döneminin içinde olmalı.",
  overlap: "Bu tarihler başka bir sprintle çakışıyor.",
  duplicateName: "Bu dönemde aynı adda bir sprint var.",
  iterationNotFound: "Program dönemi bulunamadı. Sayfayı yenileyip tekrar deneyin.",
  invalidForm: "Formdaki hataları düzeltin.",
  forbidden: "Bu işlem için yetkiniz yok.",
  unexpected: "Sprint oluşturulamadı. Lütfen tekrar deneyin.",
  sprintNotFound: "Sprint bulunamadı. Sayfayı yenileyip tekrar deneyin.",
  updateUnexpected: "Sprint kaydedilemedi. Lütfen tekrar deneyin.",
  squadRenameFailed:
    "Sprint kaydedildi ama katılımcı grubunun adı güncellenemedi. Katılımcılar sayfasını kontrol edin.",
} as const;

export const PARTICIPANT_MESSAGES = {
  pickSomeone: "En az bir kişi seçin.",
  tooMany: "Tek seferde en fazla 200 kişi eklenebilir.",
  invalidPerson: "Seçilen kişi geçersiz. Sayfayı yenileyip tekrar deneyin.",
  notEligible:
    "Seçilenlerden bazıları eklenemez (pasif hesap ya da mentor, program ekibi veya direktör rolü). Sayfayı yenileyip tekrar seçin.",
  notMember: "Bu kişi zaten bu sprintin katılımcısı değil.",
  addUnexpected: "Katılımcılar eklenemedi. Lütfen tekrar deneyin.",
  removeUnexpected: "Katılımcı çıkarılamadı. Lütfen tekrar deneyin.",
} as const;

function dayField(message: string) {
  return z.string().trim().refine(isCalendarDay, message);
}

const baseShape = z.object({
  iterationId: z.number({ error: SPRINT_MESSAGES.iterationRequired }).int().positive(SPRINT_MESSAGES.iterationRequired),
  name: z
    .string()
    .trim()
    .min(1, SPRINT_MESSAGES.nameRequired)
    .max(SPRINT_NAME_MAX_LENGTH, SPRINT_MESSAGES.nameTooLong),
  startsOn: dayField(SPRINT_MESSAGES.startRequired),
  endsOn: dayField(SPRINT_MESSAGES.endRequired),
});

type SprintFields = z.output<typeof baseShape>;

/** Same rule as the table: check (ends_on >= starts_on); a one-day sprint is allowed. */
function checkOrder(values: SprintFields, ctx: z.RefinementCtx): boolean {
  if (!isCalendarDay(values.startsOn) || !isCalendarDay(values.endsOn)) return false;
  if (values.endsOn < values.startsOn) {
    ctx.addIssue({ code: "custom", path: ["endsOn"], message: SPRINT_MESSAGES.endBeforeStart });
    return false;
  }
  return true;
}

/** Field rules only (no program period): name, dates and their order. */
export const sprintFormSchema = baseShape.superRefine((values, ctx) => {
  checkOrder(values, ctx);
});

/** A sprint already in the program period, for the overlap and name checks. */
export type ExistingSprint = { id: number; name: string; startsOn: string; endsOn: string };

export type SprintFormContext = {
  iteration: { id: number; startsOn: string; endsOn: string };
  sprints: readonly ExistingSprint[];
};

/** Day ranges [a, b] and [c, d] share at least one day (both ends count). */
export function rangesOverlap(
  a: { startsOn: string; endsOn: string },
  b: { startsOn: string; endsOn: string },
): boolean {
  return a.startsOn <= b.endsOn && b.startsOn <= a.endsOn;
}

/** The form schema with the program period's rules (dates inside it, no overlap, unique name). */
export function sprintFormSchemaFor(context: SprintFormContext) {
  return baseShape.superRefine((values, ctx) => {
    if (values.iterationId !== context.iteration.id) {
      ctx.addIssue({ code: "custom", path: ["iterationId"], message: SPRINT_MESSAGES.iterationNotFound });
      return;
    }

    // The table has unique (iteration_id, name); compare without case like a person would.
    const key = values.name.toLocaleLowerCase("tr");
    if (key && context.sprints.some((sprint) => sprint.name.trim().toLocaleLowerCase("tr") === key)) {
      ctx.addIssue({ code: "custom", path: ["name"], message: SPRINT_MESSAGES.duplicateName });
    }

    if (!checkOrder(values, ctx)) return;

    const { iteration } = context;
    if (values.startsOn < iteration.startsOn || values.endsOn > iteration.endsOn) {
      ctx.addIssue({ code: "custom", path: ["startsOn"], message: SPRINT_MESSAGES.outsideIteration });
      return;
    }

    if (context.sprints.some((sprint) => rangesOverlap(values, sprint))) {
      ctx.addIssue({ code: "custom", path: ["startsOn"], message: SPRINT_MESSAGES.overlap });
    }
  });
}

export type SprintFormInput = z.input<typeof baseShape>;
export type SprintFormValues = z.output<typeof baseShape>;

export const sprintIdSchema = z
  .number({ error: SPRINT_MESSAGES.sprintNotFound })
  .int()
  .positive(SPRINT_MESSAGES.sprintNotFound);

/** Editing (050 EK 1): the same rules as creating; the sprint itself is left out of the overlap and name checks. */
export function sprintEditSchemaFor(context: SprintFormContext, sprintId: number) {
  return sprintFormSchemaFor({ ...context, sprints: context.sprints.filter((sprint) => sprint.id !== sprintId) });
}

// Lenient uuid (ortak.users.id); test data uses simple ids like 1111…-1111.
const personId = z.guid(PARTICIPANT_MESSAGES.invalidPerson);

export const addSprintParticipantsSchema = z.object({
  sprintId: sprintIdSchema,
  userIds: z
    .array(personId)
    .min(1, PARTICIPANT_MESSAGES.pickSomeone)
    .max(200, PARTICIPANT_MESSAGES.tooMany)
    .transform((ids) => [...new Set(ids)]),
});

export const removeSprintParticipantSchema = z.object({
  sprintId: sprintIdSchema,
  userId: personId,
});
