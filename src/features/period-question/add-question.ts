// Adding a question to a draft period (US 1.2.1).
// Business rules only. Everything that needs Supabase comes in through `deps`,
// so the rules can be unit tested with fakes. The real `deps` are in `actions.ts`.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { hasErrorCode, MESSAGES, UNIQUE_VIOLATION } from "./messages";
import { questionFormSchema, SCALE_OPTIONS, type QuestionType, type Relation } from "./schemas";

/** Row sent to deg360.period_questions. */
export type NewQuestionRow = {
  id: string;
  period_id: string;
  competency_id: string;
  body: string;
  question_type: QuestionType;
  position: number;
  rater_types: Relation[];
};

/**
 * Row sent to deg360.question_options. Scale options carry their 1–5 score;
 * multiple choice options get theirs later (T1.2.3), so `score` is left out.
 */
export type NewOptionRow = {
  period_question_id: string;
  label: string;
  position: number;
  score?: number;
};

export type PeriodState = { status: "draft" | "active" | "closed" };

export interface AddQuestionDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'period_questions', 'create'). */
  canAddQuestion(): Promise<boolean>;
  /** Null when the period does not exist or the user cannot read it. */
  getPeriod(periodId: string): Promise<PeriodState | null>;
  /** True when the competency exists and is active. */
  isActiveCompetency(competencyId: string): Promise<boolean>;
  /** Highest position in the period, or null when it has no questions. */
  getMaxPosition(periodId: string): Promise<number | null>;
  /** Must throw an error carrying `code` (e.g. "23505") on failure. */
  insertQuestion(row: NewQuestionRow): Promise<void>;
  insertOptions(rows: NewOptionRow[]): Promise<void>;
  /** Used to undo the question when its options could not be saved. */
  deleteQuestion(questionId: string): Promise<void>;
  newId(): string;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();

/** One retry is enough: a clash only happens when two people add at the same moment. */
const POSITION_ATTEMPTS = 2;

export async function addQuestion(
  periodId: unknown,
  input: unknown,
  deps: AddQuestionDeps,
): Promise<ActionResult<{ id: string }>> {
  try {
    // 1. Session and permission, before reading input or the database.
    if (!(await deps.getUserId())) return { ok: false, message: MESSAGES.notSignedIn };
    if (!(await deps.canAddQuestion())) return { ok: false, message: MESSAGES.forbidden };

    // 2. Same schema as the form (ADR-0007).
    const parsedPeriodId = periodIdSchema.safeParse(periodId);
    if (!parsedPeriodId.success) return { ok: false, message: MESSAGES.periodNotFound };

    const parsed = questionFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: MESSAGES.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }
    const question = parsed.data;

    // 3. Only a draft period takes new questions.
    const period = await deps.getPeriod(parsedPeriodId.data);
    if (!period) return { ok: false, message: MESSAGES.periodNotFound };
    if (period.status !== "draft") return { ok: false, message: MESSAGES.periodNotDraft };

    // 4. AC1: the competency must exist and be in use.
    if (!(await deps.isActiveCompetency(question.competencyId))) {
      return {
        ok: false,
        message: MESSAGES.invalidForm,
        fieldErrors: { competencyId: [MESSAGES.competencyNotFound] },
      };
    }

    // 5. Save the question at the end of the list.
    const id = deps.newId();
    await insertAtEnd(
      {
        id,
        period_id: parsedPeriodId.data,
        competency_id: question.competencyId,
        body: question.body,
        question_type: question.questionType,
        rater_types: question.relations,
      },
      deps,
    );

    // 6. Option rows. Multiple choice: the options typed in (AC4). Scale: 1–5
    // with their scores, so answers are scored. "Değerlendiremiyorum" is never
    // stored; the system shows it with every scale and multiple choice question (AC3).
    const options = optionRows(id, question.questionType, question.options);
    if (options.length > 0) {
      try {
        await deps.insertOptions(options);
      } catch (error) {
        // A scored question without its options must not stay behind.
        await undo(id, deps);
        throw error;
      }
    }

    return { ok: true, data: { id } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: MESSAGES.saveFailed };
  }
}

export function optionRows(questionId: string, type: QuestionType, labels: string[]): NewOptionRow[] {
  if (type === "scale") {
    return SCALE_OPTIONS.map((option, index) => ({
      period_question_id: questionId,
      label: option.label,
      score: option.score,
      position: index + 1,
    }));
  }
  return labels.map((label, index) => ({
    period_question_id: questionId,
    label,
    position: index + 1,
  }));
}

async function insertAtEnd(row: Omit<NewQuestionRow, "position">, deps: AddQuestionDeps) {
  for (let attempt = 1; ; attempt += 1) {
    const max = await deps.getMaxPosition(row.period_id);
    try {
      await deps.insertQuestion({ ...row, position: (max ?? 0) + 1 });
      return;
    } catch (error) {
      // Someone added a question at the same position in between.
      if (!hasErrorCode(error, UNIQUE_VIOLATION) || attempt >= POSITION_ATTEMPTS) throw error;
    }
  }
}

async function undo(questionId: string, deps: AddQuestionDeps) {
  try {
    await deps.deleteQuestion(questionId);
  } catch (error) {
    deps.logError?.(error);
  }
}
