import { z } from "zod";

// Question bank management (US 1.2.4, T1.2.4-01).
// The same schemas run in the form and on the server (ADR-0007).
// User-facing messages are Turkish; code names are English (ADR-0011).
//
// The option rules below match US 1.2.1 (src/features/period-question on its
// branch). When that branch is in dev, both should share one copy.

/** Every value of deg360.question_type, as the bank may hold any of them. */
export const BANK_QUESTION_TYPES = [
  "scale",
  "multiple_choice",
  "open_ended",
  "true_false",
] as const;

export type BankQuestionType = (typeof BANK_QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABELS: Record<BankQuestionType, string> = {
  scale: "Ölçek (1–5)",
  multiple_choice: "Çoktan seçmeli",
  open_ended: "Açık uçlu",
  true_false: "Doğru / yanlış",
};

/** Types offered in the edit form, the same three as US 1.2.1 AC1. */
export const EDITABLE_QUESTION_TYPES = ["scale", "multiple_choice", "open_ended"] as const;

export type EditableQuestionType = (typeof EDITABLE_QUESTION_TYPES)[number];

export function isEditableQuestionType(value: string): value is EditableQuestionType {
  return (EDITABLE_QUESTION_TYPES as readonly string[]).includes(value);
}

/** Shown with every scale and multiple choice question; never stored as an option. */
export const CANNOT_EVALUATE_LABEL = "Değerlendiremiyorum";

export const MIN_OPTIONS = 2;

/** Lower case, single spaces: "Her  Zaman" and "her zaman" are the same option. */
export function normalizeLabel(value: string): string {
  return value.toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").trim();
}

/** Cleans a label the same way the checks read it. */
function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export const BANK_MESSAGES = {
  bodyRequired: "Soru metni zorunludur.",
  typeRequired: "Soru türü seçilmelidir.",
  competencyRequired: "Yetkinlik seçilmelidir.",
  competencyInvalid: "Geçerli bir yetkinlik seçin.",
  optionEmpty: "Seçenek boş olamaz.",
  optionDuplicate: "Bu seçenek zaten var.",
  optionReserved: `"${CANNOT_EVALUATE_LABEL}" seçeneği sistem tarafından eklenir.`,
  optionsTooFew: `En az ${MIN_OPTIONS} farklı seçenek olmalıdır.`,
  questionInvalid: "Soru bulunamadı. Sayfayı yenileyip tekrar deneyin.",
} as const;

/** Address of the bank list page. */
export const QUESTION_BANK_PATH = "/soru-havuzu";

/** Address of the edit page of one bank question. */
export function bankQuestionEditPath(id: string): string {
  return `${QUESTION_BANK_PATH}/${id}/duzenle`;
}

// ---------------------------------------------------------------------------
// Filters (AC2). Read from the page URL, e.g. /soru-havuzu?yetkinlik=<id>&tur=scale

export type BankFilter = {
  competencyId: string | null;
  questionType: BankQuestionType | null;
};

export const EMPTY_BANK_FILTER: BankFilter = { competencyId: null, questionType: null };

/** URL parameter names. The URL is visible to users, so the names are Turkish. */
export const FILTER_PARAMS = { competency: "yetkinlik", questionType: "tur" } as const;

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Turns URL parameters into a filter. A value that is missing, repeated or
 * not valid is ignored, so a broken link shows the whole bank, not an error.
 */
export function parseBankFilter(params: SearchParams): BankFilter {
  const competency = z.guid().safeParse(params[FILTER_PARAMS.competency]);
  const questionType = z
    .enum(BANK_QUESTION_TYPES)
    .safeParse(params[FILTER_PARAMS.questionType]);

  return {
    competencyId: competency.success ? competency.data : null,
    questionType: questionType.success ? questionType.data : null,
  };
}

/** Builds the URL query for a filter: the reverse of parseBankFilter. */
export function bankFilterQuery(filter: BankFilter): string {
  const params = new URLSearchParams();
  if (filter.competencyId) params.set(FILTER_PARAMS.competency, filter.competencyId);
  if (filter.questionType) params.set(FILTER_PARAMS.questionType, filter.questionType);
  const query = params.toString();
  return query ? `?${query}` : "";
}

// ---------------------------------------------------------------------------
// Editing a bank question (AC4, edit part).

// Options are objects so react-hook-form's useFieldArray can track them.
const optionField = z.object({
  label: z.string({ error: BANK_MESSAGES.optionEmpty }),
});

type OptionValue = z.infer<typeof optionField>;

/**
 * At least two different, non-empty options. "Değerlendiremiyorum" may not
 * be typed in; the system shows it separately.
 */
function checkOptions(options: OptionValue[], ctx: z.RefinementCtx) {
  const seen = new Set<string>();
  let validCount = 0;

  options.forEach((option, index) => {
    const key = normalizeLabel(option.label);
    const path = ["options", index, "label"];

    if (key === "") {
      ctx.addIssue({ code: "custom", path, message: BANK_MESSAGES.optionEmpty });
    } else if (key === normalizeLabel(CANNOT_EVALUATE_LABEL)) {
      ctx.addIssue({ code: "custom", path, message: BANK_MESSAGES.optionReserved });
    } else if (seen.has(key)) {
      ctx.addIssue({ code: "custom", path, message: BANK_MESSAGES.optionDuplicate });
    } else {
      seen.add(key);
      validCount += 1;
    }
  });

  if (validCount < MIN_OPTIONS) {
    ctx.addIssue({ code: "custom", path: ["options"], message: BANK_MESSAGES.optionsTooFew });
  }
}

export const bankQuestionFormSchema = z
  .object({
    body: z
      .string({ error: BANK_MESSAGES.bodyRequired })
      .transform(cleanText)
      .pipe(z.string().min(1, { error: BANK_MESSAGES.bodyRequired })),

    // The form starts with "" when the saved type is not offered (true_false).
    questionType: z.enum(EDITABLE_QUESTION_TYPES, { error: BANK_MESSAGES.typeRequired }),

    competencyId: z
      .string({ error: BANK_MESSAGES.competencyRequired })
      .trim()
      .min(1, { error: BANK_MESSAGES.competencyRequired })
      .pipe(z.guid({ error: BANK_MESSAGES.competencyInvalid })),

    // Only read for multiple choice questions.
    options: z.array(optionField).default([]),
  })
  .superRefine((values, ctx) => {
    if (values.questionType === "multiple_choice") checkOptions(values.options, ctx);
  })
  .transform((values) => ({
    body: values.body,
    questionType: values.questionType,
    competencyId: values.competencyId,
    options:
      values.questionType === "multiple_choice"
        ? values.options.map((option) => cleanText(option.label))
        : [],
  }));

export type BankQuestionFormInput = z.input<typeof bankQuestionFormSchema>;
export type BankQuestionInput = z.output<typeof bankQuestionFormSchema>;

/** What the edit Server Action receives: the form values plus the question id. */
export const updateBankQuestionSchema = z
  .object({ id: z.guid({ error: BANK_MESSAGES.questionInvalid }) })
  .and(bankQuestionFormSchema);

// ---------------------------------------------------------------------------
// question_bank.options (jsonb). Saved as [{ label, score }]; score is null
// until scoring rules exist for multiple choice (T1.2.3).

export type StoredOption = { label: string; score: number | null };

const storedOptionSchema = z.object({
  label: z.string(),
  score: z.number().nullable().optional(),
});

/** Reads the options column. Entries in an unexpected shape are skipped. */
export function parseStoredOptions(value: unknown): StoredOption[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const parsed = storedOptionSchema.safeParse(entry);
    return parsed.success ? [{ label: parsed.data.label, score: parsed.data.score ?? null }] : [];
  });
}

/**
 * Options to save after an edit. An option whose label is kept (ignoring case
 * and spaces) keeps its score; a new option has none yet. Types other than
 * multiple choice save no options.
 */
export function buildStoredOptions(
  questionType: EditableQuestionType,
  labels: readonly string[],
  previous: readonly StoredOption[],
): StoredOption[] {
  if (questionType !== "multiple_choice") return [];

  const scores = new Map(previous.map((option) => [normalizeLabel(option.label), option.score]));
  return labels.map((label) => ({ label, score: scores.get(normalizeLabel(label)) ?? null }));
}
