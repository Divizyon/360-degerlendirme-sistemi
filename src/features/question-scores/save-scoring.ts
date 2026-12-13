// Saving the scoring criteria of one question (US 1.2.3, T1.2.3-01).
// Business rules only: everything Supabase needs comes in through `deps`.
// The real `deps` are in actions.ts.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { checkScoringEditable } from "./rules";
import { type QuestionType, questionScoringSchema } from "./schemas";

export const SCORING_MESSAGES = {
  notSignedIn: "Bu işlem için giriş yapmalısınız.",
  forbidden: "Bu işlem için yetkiniz yok.",
  questionNotFound: "Soru bulunamadı.",
  periodNotFound: "Dönem bulunamadı.",
  invalidForm: "Formdaki hataları düzeltin.",
  notScored: "Açık uçlu sorular puanlanmaz.",
  typeChanged: "Sorunun türü değişmiş. Sayfayı yenileyip tekrar deneyin.",
  optionsStale: "Seçenekler değişmiş. Sayfayı yenileyip tekrar deneyin.",
  saveFailed: "Puanlama kaydedilemedi. Lütfen tekrar deneyin.",
  loadFailed: "Puanlama yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

export type ScoringQuestionState = {
  periodId: string;
  questionType: QuestionType;
  /** deg360.periods.status of the question's period. */
  periodStatus: string;
  /** Ids of the options saved now (question_options). */
  optionIds: string[];
};

export type OptionScoreRow = { id: string; score: number | null };

export interface SaveScoringDeps {
  getUserId(): Promise<string | null>;
  /** Update permission on both period_questions (weight) and question_options (score). */
  canEditScoring(): Promise<boolean>;
  /** Null when the question does not exist or the user cannot read it. */
  getQuestion(questionId: string): Promise<ScoringQuestionState | null>;
  /** Writes question_options.score of these options of the question; nothing else. */
  saveOptionScores(questionId: string, rows: OptionScoreRow[]): Promise<void>;
  /** Writes period_questions.weight; nothing else. */
  saveWeight(questionId: string, weight: number): Promise<void>;
  logError?(error: unknown): void;
}

const idSchema = z.guid();

export async function saveScoring(
  periodId: unknown,
  questionId: unknown,
  input: unknown,
  deps: SaveScoringDeps,
): Promise<ActionResult> {
  try {
    // 1. Session and permission, before the input and the database.
    if (!(await deps.getUserId())) return { ok: false, message: SCORING_MESSAGES.notSignedIn };
    if (!(await deps.canEditScoring())) return { ok: false, message: SCORING_MESSAGES.forbidden };

    const period = idSchema.safeParse(periodId);
    if (!period.success) return { ok: false, message: SCORING_MESSAGES.periodNotFound };
    const question = idSchema.safeParse(questionId);
    if (!question.success) return { ok: false, message: SCORING_MESSAGES.questionNotFound };

    // 2. The same schema as the form (ADR-0007): scores 1–5 or empty, weight > 0.
    const parsed = questionScoringSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: SCORING_MESSAGES.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }
    const scoring = parsed.data;
    // AC3: nothing to save for an open ended question.
    if (scoring.weight === null) return { ok: false, message: SCORING_MESSAGES.notScored };

    // 3. The question as it is saved now.
    const saved = await deps.getQuestion(question.data);
    if (!saved || saved.periodId !== period.data) {
      return { ok: false, message: SCORING_MESSAGES.questionNotFound };
    }
    if (saved.questionType !== scoring.questionType) {
      return { ok: false, message: SCORING_MESSAGES.typeChanged };
    }

    // 4. Only in a draft period (AC5, AC6).
    const editable = checkScoringEditable(saved.periodStatus);
    if (!editable.ok) return { ok: false, message: editable.message };

    // 5. Multiple choice: the form must score exactly the options saved now. An
    // option added or removed since the page loaded means the form is stale.
    if (scoring.questionType === "multiple_choice") {
      const sent = scoring.optionScores.map((option) => option.optionId);
      const current = new Set(saved.optionIds);
      if (sent.length !== current.size || sent.some((optionId) => !current.has(optionId))) {
        return { ok: false, message: SCORING_MESSAGES.optionsStale };
      }
      await deps.saveOptionScores(
        question.data,
        scoring.optionScores.map((option) => ({ id: option.optionId, score: option.score })),
      );
    }
    // Scale scores are always 1–5 (set when the question is added), so a scale
    // question only saves its weight. Level descriptions (AC1) have no column
    // yet and are not saved.

    await deps.saveWeight(question.data, scoring.weight);
    return { ok: true, data: undefined };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SCORING_MESSAGES.saveFailed };
  }
}
