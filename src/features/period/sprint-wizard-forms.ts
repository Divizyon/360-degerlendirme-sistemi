// Sprint wizard, step 4 "Formlar" (042 EK 2, task 044): the form choices of
// each evaluation type. Pure: the rows come from sprint-wizard-forms-data.ts.
//
// Only what the save copies is offered (PR #209 review K-1): the active question bank
// questions of the type (deg360.question_bank), "Soru havuzu · Akran", preview: those
// bank questions. Earlier sprint forms and "Varsayılan form" were listed before but the
// save never used them, so they are gone; a type without bank questions has no option.
//
// "Önizle" (Efe, 21 Ara) opens the participant's form in the wizard. Its questions
// are loaded only when clicked (loadSprintWizardFormPreview), so the page does not
// carry every period's question texts; the options keep only where to read them.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import type { EvaluationQuestion } from "./evaluation-form-types";
import { EVALUATION_TYPES, evaluationTypeOf, type EvaluationTypeKey } from "./evaluation-types";

export type SprintWizardFormSource = "bank" | "selected";

/** Where "Önizle" reads the option's questions; null when there is nothing to preview. */
export type SprintWizardFormPreview =
  | { source: "period"; periodId: string }
  | { source: "bank" }
  | { source: "selected"; questionIds: readonly string[] };

/**
 * One question of a form for the in-wizard preview: the shape the participant's
 * form (EvaluationForm) renders, plus the relations that answer it.
 */
export type SprintWizardPreviewQuestion = EvaluationQuestion & {
  raterTypes: readonly string[];
};

export type SprintWizardFormOption = {
  /** Stable key of the choice: "bank" or "selected" ("Soru seç"). */
  value: string;
  label: string;
  source: SprintWizardFormSource;
  preview: SprintWizardFormPreview | null;
};

export type SprintWizardFormOptions = Readonly<Record<EvaluationTypeKey, readonly SprintWizardFormOption[]>>;

/** The chosen option value per type. */
export type SprintWizardFormChoices = Partial<Record<EvaluationTypeKey, string>>;

export type SprintWizardFormSourceRows = {
  /** rater_types of every active (not archived) bank question. */
  bankQuestions: readonly { raterTypes: readonly string[] }[];
};

/** "Soru seç" (Efe, 21 Ara): the bank questions picked for a type are its form. */
export const SELECTED_FORM_OPTION_VALUE = "selected";
export const MAX_SELECTED_QUESTIONS = 500;

export function selectedFormLabel(count: number): string {
  return `Seçilen sorular (${count})`;
}

/** Bank question ids picked per type ("Soru seç"). */
export type SprintWizardSelectedQuestions = Partial<Record<EvaluationTypeKey, readonly string[]>>;

export function coversRaterTypes(rowTypes: readonly string[], typeRaterTypes: readonly string[]): boolean {
  return rowTypes.some((value) => typeRaterTypes.includes(value));
}

/**
 * Options of every type: only what the save copies (PR #209 review K-1), the type's
 * active bank questions ("Soru havuzu · Akran"). A type without one has no option;
 * the Kontrol step then blocks the save (K-7).
 */
export function buildSprintWizardFormOptions(rows: SprintWizardFormSourceRows): SprintWizardFormOptions {
  const entries = EVALUATION_TYPES.map((type) => {
    const raterTypes = type.raterTypes as readonly string[];
    const options: SprintWizardFormOption[] = rows.bankQuestions.some((question) =>
      coversRaterTypes(question.raterTypes, raterTypes),
    )
      ? [{ value: "bank", label: `Soru havuzu · ${type.label}`, source: "bank", preview: { source: "bank" } }]
      : [];
    return [type.key, options] as const;
  });

  return Object.fromEntries(entries) as Record<EvaluationTypeKey, SprintWizardFormOption[]>;
}

/** Kontrol blocker (K-7): "Soru havuzunda aktif sorusu olmayan tür: Teknik." */
export function noQuestionsBlocker(types: readonly EvaluationTypeKey[]): string | null {
  if (types.length === 0) return null;
  const names = types.map((key) => evaluationTypeOf(key).label).join(", ");
  return `Soru havuzunda aktif sorusu olmayan tür: ${names}. Bu türlerin sorusu olmadan değerlendirme oluşturulmaz.`;
}

/** Selected types that have no bank question to copy (K-7): the save is blocked for them. */
export function typesWithoutQuestions(
  options: SprintWizardFormOptions,
  types: readonly EvaluationTypeKey[],
): EvaluationTypeKey[] {
  return types.filter((key) => options[key].length === 0);
}

/** Options when the sources could not be read: none (the save stays blocked). */
export function defaultSprintWizardFormOptions(): SprintWizardFormOptions {
  return buildSprintWizardFormOptions({ bankQuestions: [] });
}

/** First option of each type: the wizard's starting choices (none for a type without options). */
export function initialSprintWizardFormChoices(options: SprintWizardFormOptions): SprintWizardFormChoices {
  return Object.fromEntries(
    EVALUATION_TYPES.flatMap((type) => {
      const first = options[type.key][0];
      return first ? [[type.key, first.value]] : [];
    }),
  );
}

/** The chosen option of a type; falls back to the first one for an unknown value. */
export function chosenFormOption(
  options: SprintWizardFormOptions,
  choices: SprintWizardFormChoices,
  key: EvaluationTypeKey,
): SprintWizardFormOption | null {
  const list = options[key];
  return list.find((option) => option.value === choices[key]) ?? list[0] ?? null;
}

/** One active bank question: id and the relations it is asked in (the bank's order: created_at, id). */
export type SprintWizardBankQuestion = { id: string; raterTypes: readonly string[] };

/**
 * Bank questions copied into every new period on save (PR #209 review 2): for each selected
 * type, in type order, its picked questions ("Seçilen sorular", pickedQuestionsFor) or else
 * its active bank questions in the bank's order; once each. Same rule as the later wizard
 * (#212 f14a631: a type without its own pick asks the bank's questions).
 */
export function bankQuestionIdsToCopy(
  bank: readonly SprintWizardBankQuestion[],
  types: readonly EvaluationTypeKey[],
  picked: SprintWizardSelectedQuestions = {},
): string[] {
  const ids: string[] = [];
  for (const type of EVALUATION_TYPES) {
    if (!types.includes(type.key)) continue;
    for (const id of typeQuestionIdsToCopy(bank, type.key, picked)) if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** One type's questions to copy: its picked ones, else its active bank questions. */
export function typeQuestionIdsToCopy(
  bank: readonly SprintWizardBankQuestion[],
  key: EvaluationTypeKey,
  picked: SprintWizardSelectedQuestions = {},
): string[] {
  const own = picked[key];
  if (own && own.length > 0) return [...own];
  const raterTypes = evaluationTypeOf(key).raterTypes as readonly string[];
  return bank.filter((question) => coversRaterTypes(question.raterTypes, raterTypes)).map((question) => question.id);
}

const COPY_TYPE_KEYS = EVALUATION_TYPES.map((type) => type.key) as [EvaluationTypeKey, ...EvaluationTypeKey[]];

/** What the save asks the server for: the selected types and the picked questions. */
export const sprintWizardCopyInputSchema = z.object({
  types: z.array(z.enum(COPY_TYPE_KEYS)).max(COPY_TYPE_KEYS.length),
  picked: z.partialRecord(z.enum(COPY_TYPE_KEYS), z.array(z.uuid()).max(MAX_SELECTED_QUESTIONS)).default({}),
});

export const SPRINT_WIZARD_FORMS_MESSAGES = {
  unexpected: "Form seçenekleri yüklenemedi. Sayfayı yenileyip tekrar deneyin.",
  questionsUnexpected: "Formların soruları okunamadı; hiçbir dönem oluşturulmadı. Lütfen tekrar deneyin.",
} as const;

export type LoadSprintWizardFormOptionsDeps = {
  /** Session and permission; same check as the wizard's other lists. */
  authorize: () => Promise<{ ok: true } | { ok: false; message: string }>;
  readSources: () => Promise<SprintWizardFormSourceRows>;
  logError?: (error: unknown) => void;
};

/** Permission first, then the sources; a read error is a Turkish message, never details. */
export async function loadSprintWizardFormOptions(
  deps: LoadSprintWizardFormOptionsDeps,
): Promise<{ ok: true; data: SprintWizardFormOptions } | { ok: false; message: string }> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };
    return { ok: true, data: buildSprintWizardFormOptions(await deps.readSources()) };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SPRINT_WIZARD_FORMS_MESSAGES.unexpected };
  }
}

/**
 * The options with "Seçilen sorular (N)" first for every type that has picked
 * questions. The page's options stay as they are.
 */
export function withSelectedQuestions(
  options: SprintWizardFormOptions,
  selected: SprintWizardSelectedQuestions,
): SprintWizardFormOptions {
  const entries = EVALUATION_TYPES.map((type) => {
    const ids = selected[type.key] ?? [];
    const own = options[type.key].filter((option) => option.value !== SELECTED_FORM_OPTION_VALUE);
    if (ids.length === 0) return [type.key, own] as const;
    const picked: SprintWizardFormOption = {
      value: SELECTED_FORM_OPTION_VALUE,
      label: selectedFormLabel(ids.length),
      source: "selected",
      preview: { source: "selected", questionIds: ids },
    };
    return [type.key, [picked, ...own]] as const;
  });
  return Object.fromEntries(entries) as Record<EvaluationTypeKey, SprintWizardFormOption[]>;
}

/**
 * The picked questions of the selected types whose form is "Seçilen sorular" (the
 * save sends them; the other types take the bank, bankQuestionIdsToCopy).
 */
export function pickedQuestionsFor(
  types: readonly EvaluationTypeKey[],
  choices: SprintWizardFormChoices,
  selected: SprintWizardSelectedQuestions,
): SprintWizardSelectedQuestions {
  const picked: Partial<Record<EvaluationTypeKey, readonly string[]>> = {};
  for (const type of EVALUATION_TYPES) {
    const ids = selected[type.key] ?? [];
    if (types.includes(type.key) && choices[type.key] === SELECTED_FORM_OPTION_VALUE && ids.length > 0) {
      picked[type.key] = ids;
    }
  }
  return picked;
}

/**
 * Relation the picker starts on for a type. Only these three have a bank relation;
 * İlerleme anketi, Lead and Teknik have none (null: every relation).
 */
export const TYPE_PICKER_RELATION: Readonly<Record<EvaluationTypeKey, "self" | "teammate" | "mentor" | null>> = {
  progress_survey: null,
  self: "self",
  teammate: "teammate",
  lead: null,
  technical: null,
  mentor: "mentor",
};

/**
 * Relations of a type the preview can show, in the type's order (forward first):
 * only those that have at least one question.
 */
export function previewRelations(
  key: EvaluationTypeKey,
  questions: readonly SprintWizardPreviewQuestion[],
): string[] {
  return (evaluationTypeOf(key).raterTypes as readonly string[]).filter((raterType) =>
    questions.some((question) => question.raterTypes.includes(raterType)),
  );
}

/** The questions one relation answers, as EvaluationForm takes them (numbered again in order). */
export function previewQuestionsFor(
  questions: readonly SprintWizardPreviewQuestion[],
  raterType: string,
): EvaluationQuestion[] {
  return questions
    .filter((question) => question.raterTypes.includes(raterType))
    .map((question, index) => ({
      id: question.id,
      body: question.body,
      question_type: question.question_type,
      competencyName: question.competencyName ?? null,
      options: question.options,
      position: index + 1,
    }));
}

const TYPE_KEYS = EVALUATION_TYPES.map((type) => type.key) as [EvaluationTypeKey, ...EvaluationTypeKey[]];

/** What "Önizle" asks the server for: the type and where its option's questions are. */
export const sprintWizardFormPreviewInputSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("period"), typeKey: z.enum(TYPE_KEYS), periodId: z.uuid() }),
  z.object({ source: z.literal("bank"), typeKey: z.enum(TYPE_KEYS) }),
  z.object({
    source: z.literal("selected"),
    typeKey: z.enum(TYPE_KEYS),
    questionIds: z.array(z.uuid()).min(1).max(MAX_SELECTED_QUESTIONS),
  }),
]);

export type SprintWizardFormPreviewInput = z.infer<typeof sprintWizardFormPreviewInputSchema>;

export const SPRINT_WIZARD_FORM_PREVIEW_MESSAGES = {
  invalid: "Bu formun önizlemesi açılamadı.",
  unexpected: "Önizleme yüklenemedi. Lütfen tekrar deneyin.",
} as const;

export type LoadSprintWizardFormPreviewDeps = {
  /** Session and permission (periods:create), before anything is read. */
  authorize: () => Promise<{ ok: true } | { ok: false; message: string }>;
  /** Questions of the period (sprint questions only) or the active bank questions of these relations. */
  readQuestions: (
    input: SprintWizardFormPreviewInput,
    raterTypes: readonly string[],
  ) => Promise<SprintWizardPreviewQuestion[]>;
  logError?: (error: unknown) => void;
};

/** Permission first, then the input, then the questions the type answers. */
export async function loadSprintWizardFormPreview(
  input: unknown,
  deps: LoadSprintWizardFormPreviewDeps,
): Promise<ActionResult<SprintWizardPreviewQuestion[]>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };
    const parsed = sprintWizardFormPreviewInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: SPRINT_WIZARD_FORM_PREVIEW_MESSAGES.invalid };
    const raterTypes = evaluationTypeOf(parsed.data.typeKey).raterTypes as readonly string[];
    const questions = await deps.readQuestions(parsed.data, raterTypes);
    // Only what the type answers: a copied question keeps its bank relations, so a
    // picked question outside the type is not asked in it (the preview shows the same).
    return { ok: true, data: questions.filter((question) => coversRaterTypes(question.raterTypes, raterTypes)) };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SPRINT_WIZARD_FORM_PREVIEW_MESSAGES.unexpected };
  }
}
