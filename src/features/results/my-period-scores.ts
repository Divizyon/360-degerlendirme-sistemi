// US 3.3.1 (T3.3.1-1) – the participant's overall period score (AC5) and the
// per question detail of each competency (AC1). Pure: no React or database
// imports. Rows come from deg360.get_my_scores and deg360.get_my_question_scores
// (Tech Lead, Slack 16:11), which return only the caller's own published rows.
//
// No rater-count threshold (the at-least-3-peers rule was removed, PO, 22 Aralık
// 2026): a row with a score is shown even if the database marks it `hidden`,
// and a hidden peer row no longer hides the overall score. "hidden" is kept
// only for a row the database returns as hidden without a score.

import { RATER_TYPES } from "@/lib/rater-types";
import type { Database } from "@/types/database";

import { RELATIONS, type Relation } from "./calculate-results";

type Functions = Database["deg360"]["Functions"];

/** A row of deg360.get_my_scores. `evaluation_type` empty = overall period score. */
export type MyScoreRpcRow = Functions["get_my_scores"]["Returns"][number];
/** A row of deg360.get_my_question_scores (question × relation average). */
export type MyQuestionScoreRpcRow = Functions["get_my_question_scores"]["Returns"][number];

export const MY_PERIOD_SCORE_MESSAGES = {
  overallNotComputed: "Genel dönem puanı hesaplanamadı.",
  overallHidden: "Genel dönem puanı şu an gösterilemiyor.",
} as const;

export type MyOverallScore =
  | { status: "scored"; score: number }
  | { status: "hidden" }
  | { status: "not_computed" };

/** Evaluation types in display order (US 3.3.2, task 042). */
export const MY_TYPE_SCORE_ORDER = [
  "self",
  "teammate",
  "mentor",
  "technical",
  "baseline_inventory",
  "end_inventory",
] as const;

export type MyScoreType = (typeof MY_TYPE_SCORE_ORDER)[number];

export type MyTypeScore =
  | { type: MyScoreType; status: "scored"; score: number }
  | { type: MyScoreType; status: "hidden" };

export type MyQuestionCell =
  | { relation: Relation; status: "scored"; score: number }
  | { relation: Relation; status: "hidden" }
  | { relation: Relation; status: "no_evaluation" };

export type MyQuestionDetail = {
  questionId: string;
  position: number;
  text: string;
  /** One cell per relation, in RELATIONS order. */
  cells: MyQuestionCell[];
};

export type MyCompetencyQuestionDetails = {
  competencyId: string;
  /** Questions in `position` order. */
  questions: MyQuestionDetail[];
};

/**
 * The overall period score (AC5): the row with an empty `evaluation_type`.
 * A number → "scored"; no number and marked hidden → "hidden"; no row or no
 * number → "not_computed" (never 0).
 */
export function buildMyOverallScore(rows: readonly MyScoreRpcRow[] | null | undefined): MyOverallScore {
  const overall = (rows ?? []).find((row) => row.evaluation_type == null);
  if (!overall) return { status: "not_computed" };
  if (isScore(overall.score)) return { status: "scored", score: overall.score };
  return overall.hidden ? { status: "hidden" } : { status: "not_computed" };
}

/**
 * One score per evaluation type (US 3.3.2): rows with a filled
 * `evaluation_type`, in MY_TYPE_SCORE_ORDER. A type with no row (or no number)
 * is left out; an unknown type is dropped. A score wins over a duplicate
 * row; a row marked hidden without a score is shown as "hidden".
 */
export function buildMyTypeScores(rows: readonly MyScoreRpcRow[] | null | undefined): MyTypeScore[] {
  const byType = new Map<MyScoreType, MyTypeScore>();

  for (const row of rows ?? []) {
    const type = row.evaluation_type;
    if (!isScoreType(type)) continue;
    if (isScore(row.score)) {
      if (byType.get(type)?.status !== "scored") byType.set(type, { type, status: "scored", score: row.score });
    } else if (row.hidden && !byType.has(type)) {
      byType.set(type, { type, status: "hidden" });
    }
  }

  return MY_TYPE_SCORE_ORDER.flatMap((type) => {
    const score = byType.get(type);
    return score ? [score] : [];
  });
}

/**
 * Question detail per competency (AC1): questions in `position` order, each
 * with a cell per relation. A row with an unknown or non-participant relation
 * is dropped. A score wins over a duplicate row; a row marked hidden without
 * a score is shown as "hidden".
 */
export function buildMyQuestionDetails(
  rows: readonly MyQuestionScoreRpcRow[] | null | undefined,
): MyCompetencyQuestionDetails[] {
  type Gathered = {
    position: number;
    text: string;
    cells: Map<Relation, MyQuestionCell>;
  };
  const competencies = new Map<string, Map<string, Gathered>>();

  for (const row of rows ?? []) {
    if (!isRelation(row.rater_type) || !row.competency_id || !row.period_question_id) continue;

    const questions = competencies.get(row.competency_id) ?? new Map<string, Gathered>();
    competencies.set(row.competency_id, questions);

    const question = questions.get(row.period_question_id) ?? {
      position: Number.isFinite(row.position) ? row.position : Number.MAX_SAFE_INTEGER,
      text: row.question_text ?? "",
      cells: new Map<Relation, MyQuestionCell>(),
    };
    questions.set(row.period_question_id, question);

    const relation = row.rater_type;
    if (isScore(row.avg_score)) {
      if (question.cells.get(relation)?.status !== "scored") {
        question.cells.set(relation, { relation, status: "scored", score: row.avg_score });
      }
    } else if (row.hidden && !question.cells.has(relation)) {
      question.cells.set(relation, { relation, status: "hidden" });
    }
  }

  return [...competencies.entries()].map(([competencyId, questions]) => ({
    competencyId,
    questions: [...questions.entries()]
      .map(([questionId, question]) => ({
        questionId,
        position: question.position,
        text: question.text,
        cells: RELATIONS.map(
          (relation): MyQuestionCell =>
            question.cells.get(relation) ?? { relation, status: "no_evaluation" },
        ),
      }))
      .sort((a, b) => a.position - b.position || a.questionId.localeCompare(b.questionId)),
  }));
}

function isScore(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isScoreType(value: unknown): value is MyScoreType {
  return typeof value === "string" && (MY_TYPE_SCORE_ORDER as readonly string[]).includes(value);
}

function isRelation(value: unknown): value is Relation {
  return (
    typeof value === "string" &&
    (RATER_TYPES as readonly string[]).includes(value) &&
    (RELATIONS as readonly string[]).includes(value)
  );
}
