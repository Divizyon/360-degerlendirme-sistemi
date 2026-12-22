// Soru havuzu seçicisi (Efe, 21 Ara): sprint sihirbazının Formlar adımında her
// değerlendirme türü için "Soru seç" penceresi. Bu dosya saf kuralları tutar:
// hangi sorular seçilebilir, filtre nasıl uygulanır. Veritabanı ya da Next.js yok;
// okuma question-bank-picker-actions.ts'te.

import type { ActionResult } from "@/lib/action-result";

import {
  QUESTION_BANK_MESSAGES,
  toBankQuestionView,
  type Authorize,
  type BankCompetency,
  type BankQuestionRow,
  type BankQuestionView,
} from "./question-bank";
import {
  EDITABLE_QUESTION_TYPES,
  readRelations,
  type EditableQuestionType,
  type Relation,
} from "./schemas";

/** A question the picker offers: the bank list view plus what the filters need. */
export type PickerQuestion = BankQuestionView & {
  competencyId: string;
  questionType: EditableQuestionType;
  /** rater_types read in the fixed order; values added to the enum later are skipped. */
  relations: Relation[];
};

export type QuestionPickerData = {
  /** Active competencies that have at least one offered question, by name. */
  competencies: BankCompetency[];
  /** Offered questions, newest first. */
  questions: PickerQuestion[];
};

export type PickerFilter = {
  /** "" = every competency. */
  competencyId: string;
  /** "" = every type. */
  questionType: EditableQuestionType | "";
  /** "" = every relation. */
  relation: Relation | "";
};

export const EMPTY_PICKER_FILTER: PickerFilter = { competencyId: "", questionType: "", relation: "" };

/** The filter a picker opens with: the evaluation type's first relation (Mentor: Mentor → Üye). */
export function initialPickerFilter(relations: readonly Relation[]): PickerFilter {
  return { ...EMPTY_PICKER_FILTER, relation: relations[0] ?? "" };
}

/** Only what an evaluation type can ask: questions with one of its relations, and their competencies. */
export function pickerDataFor(data: QuestionPickerData, relations: readonly Relation[]): QuestionPickerData {
  const questions = data.questions.filter((question) =>
    question.relations.some((relation) => relations.includes(relation)),
  );
  const used = new Set(questions.map((question) => question.competencyId));
  return { questions, competencies: data.competencies.filter((competency) => used.has(competency.id)) };
}

/** Questions that pass every chosen filter. */
export function filterPickerQuestions(
  questions: readonly PickerQuestion[],
  filter: PickerFilter,
): PickerQuestion[] {
  return questions.filter(
    (question) =>
      (filter.competencyId === "" || question.competencyId === filter.competencyId) &&
      (filter.questionType === "" || question.questionType === filter.questionType) &&
      (filter.relation === "" || question.relations.includes(filter.relation)),
  );
}

/** Adds or removes one id, keeping the order the questions were picked in. */
export function toggleSelection(selected: readonly string[], id: string, checked: boolean): string[] {
  if (checked) return selected.includes(id) ? [...selected] : [...selected, id];
  return selected.filter((item) => item !== id);
}

export interface LoadQuestionPickerDeps {
  /** Session and permission; runs before any read. */
  authorize: Authorize;
  /** Bank questions that are not archived, newest first. */
  listActiveBankQuestions(): Promise<BankQuestionRow[]>;
  listCompetencies(): Promise<BankCompetency[]>;
  logError?(error: unknown): void;
}

function isOfferedType(type: string): type is EditableQuestionType {
  return (EDITABLE_QUESTION_TYPES as readonly string[]).includes(type);
}

/**
 * The questions a picker may offer. Left out:
 * - archived questions (only active ones, Efe);
 * - types the forms do not offer (Doğru / yanlış was dropped);
 * - questions whose competency is no longer used: a period cannot take them;
 * - questions without any known relation: no evaluation type could ask them.
 */
export async function loadQuestionPicker(
  deps: LoadQuestionPickerDeps,
): Promise<ActionResult<QuestionPickerData>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const [rows, competencies] = await Promise.all([deps.listActiveBankQuestions(), deps.listCompetencies()]);
    const active = new Map(
      competencies.filter((competency) => competency.isActive).map((competency) => [competency.id, competency]),
    );

    const questions: PickerQuestion[] = [];
    for (const row of rows) {
      const competency = active.get(row.competencyId);
      const relations = readRelations(row.raterTypes);
      const questionType = row.questionType;
      if (row.archivedAt !== null || !competency || relations.length === 0 || !isOfferedType(questionType)) {
        continue;
      }
      questions.push({
        ...toBankQuestionView(row, competency.name),
        competencyId: row.competencyId,
        questionType,
        relations,
      });
    }

    const used = new Set(questions.map((question) => question.competencyId));
    return {
      ok: true,
      data: {
        competencies: [...active.values()]
          .filter((competency) => used.has(competency.id))
          .sort((a, b) => a.name.localeCompare(b.name, "tr")),
        questions,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: QUESTION_BANK_MESSAGES.loadFailed };
  }
}
