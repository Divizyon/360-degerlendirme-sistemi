// Sprint wizard, step 4 "Formlar" (042 EK 2, task 044): the form choices of
// each evaluation type. Pure: the rows come from sprint-wizard-forms-data.ts.
//
// Sources, in this order (nothing is made up):
// 1. Questions of earlier sprint periods of an iteration (deg360.period_questions
//    of `source = system` periods): one option per iteration, "Güz 2026 · Akran".
//    Preview: the "Form önizleme" of that iteration's newest such period
//    (/donemler/<id>/sorular).
// 2. Active question bank questions of the type (deg360.question_bank):
//    "Soru havuzu · Akran", preview: the bank filtered by the relation.
// 3. Nothing found: one option "Varsayılan form", without a preview.

import { RATER_TYPES } from "@/lib/rater-types";

import { EVALUATION_TYPES, type EvaluationTypeKey } from "./evaluation-types";
import { shortIterationName } from "./period-detail";
import { PERIOD_LIST_PATH } from "./period-list-filters";

export type SprintWizardFormSource = "iteration" | "bank" | "default";

/** One question of a form, as the in-wizard preview lists it (Efe, 21 Ara). */
export type SprintWizardPreviewQuestion = {
  id: string;
  body: string;
  questionType: string;
  competencyName: string | null;
};

export type SprintWizardFormOption = {
  /** Stable key of the choice: "iteration:<id>", "bank" or "default". */
  value: string;
  label: string;
  source: SprintWizardFormSource;
  /** The page of the form (period questions or the filtered bank); null when there is none. */
  previewHref: string | null;
  /**
   * Questions "Önizle" shows inside the wizard, without leaving the page (Efe, 21 Ara);
   * empty when there is nothing to preview ("Varsayılan form").
   */
  previewQuestions: readonly SprintWizardPreviewQuestion[];
};

export type SprintWizardFormOptions = Readonly<Record<EvaluationTypeKey, readonly SprintWizardFormOption[]>>;

/** The chosen option value per type. */
export type SprintWizardFormChoices = Partial<Record<EvaluationTypeKey, string>>;

/** One question of a sprint period (inventory questions are left out by the reader). */
export type SprintWizardPeriodQuestionRow = {
  periodId: string;
  iterationId: number | null;
  /** ISO time the period was created; the newest period is the preview. */
  periodCreatedAt: string;
  raterTypes: readonly string[];
  /** The question itself, for the preview. */
  question?: SprintWizardPreviewQuestion;
};

export type SprintWizardFormSourceRows = {
  /** Iterations in the order the options should appear (newest first). */
  iterations: readonly { id: number; name: string }[];
  periodQuestions: readonly SprintWizardPeriodQuestionRow[];
  /** rater_types of every active (not archived) bank question, and the question for the preview. */
  bankQuestions: readonly { raterTypes: readonly string[]; question?: SprintWizardPreviewQuestion }[];
};

export const DEFAULT_FORM_OPTION_VALUE = "default";
export const DEFAULT_FORM_LABEL = "Varsayılan form";
const BANK_PATH = "/soru-havuzu";

function covers(rowTypes: readonly string[], typeRaterTypes: readonly string[]): boolean {
  return rowTypes.some((value) => typeRaterTypes.includes(value));
}

function bankPreviewHref(typeRaterTypes: readonly string[]): string {
  const relation = typeRaterTypes.find((value) => (RATER_TYPES as readonly string[]).includes(value));
  return relation ? `${BANK_PATH}?iliski=${relation}` : BANK_PATH;
}

/** Options of every type (each has at least one). */
export function buildSprintWizardFormOptions(rows: SprintWizardFormSourceRows): SprintWizardFormOptions {
  const entries = EVALUATION_TYPES.map((type) => {
    const raterTypes = type.raterTypes as readonly string[];
    const options: SprintWizardFormOption[] = [];

    for (const iteration of rows.iterations) {
      let newest: SprintWizardPeriodQuestionRow | null = null;
      for (const row of rows.periodQuestions) {
        if (row.iterationId !== iteration.id || !covers(row.raterTypes, raterTypes)) continue;
        if (newest === null || row.periodCreatedAt > newest.periodCreatedAt) newest = row;
      }
      if (newest === null) continue;
      const newestPeriodId = newest.periodId;
      options.push({
        value: `iteration:${iteration.id}`,
        label: `${shortIterationName(iteration.name)} · ${type.label}`,
        source: "iteration",
        previewHref: `${PERIOD_LIST_PATH}/${newestPeriodId}/sorular`,
        previewQuestions: rows.periodQuestions.flatMap((row) =>
          row.periodId === newestPeriodId && row.question && covers(row.raterTypes, raterTypes) ? [row.question] : [],
        ),
      });
    }

    if (rows.bankQuestions.some((question) => covers(question.raterTypes, raterTypes))) {
      options.push({
        value: "bank",
        label: `Soru havuzu · ${type.label}`,
        source: "bank",
        previewHref: bankPreviewHref(raterTypes),
        previewQuestions: rows.bankQuestions.flatMap((row) =>
          row.question && covers(row.raterTypes, raterTypes) ? [row.question] : [],
        ),
      });
    }

    if (options.length === 0) {
      options.push({
        value: DEFAULT_FORM_OPTION_VALUE,
        label: DEFAULT_FORM_LABEL,
        source: "default",
        previewHref: null,
        previewQuestions: [],
      });
    }
    return [type.key, options] as const;
  });

  return Object.fromEntries(entries) as Record<EvaluationTypeKey, SprintWizardFormOption[]>;
}

/** Options when the sources could not be read: "Varsayılan form" for every type. */
export function defaultSprintWizardFormOptions(): SprintWizardFormOptions {
  return buildSprintWizardFormOptions({ iterations: [], periodQuestions: [], bankQuestions: [] });
}

/** First option of each type: the wizard's starting choices. */
export function initialSprintWizardFormChoices(options: SprintWizardFormOptions): SprintWizardFormChoices {
  return Object.fromEntries(
    EVALUATION_TYPES.map((type) => [type.key, options[type.key][0]?.value ?? DEFAULT_FORM_OPTION_VALUE]),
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

export const SPRINT_WIZARD_FORMS_MESSAGES = {
  unexpected: "Form seçenekleri yüklenemedi. Sayfayı yenileyip tekrar deneyin.",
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
