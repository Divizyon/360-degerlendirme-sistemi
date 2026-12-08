// US 3.3.1 (T3.3.1-1) – the participant's overall period score (AC5) and the
// per question detail of each competency (AC1). Pure: no React or database
// imports. Rows come from deg360.get_my_scores and deg360.get_my_question_scores
// (Tech Lead, Slack 16:11), which return only the caller's own published rows.
//
// A hidden peer score must not be worked out from anything shown here: a
// hidden row never carries its score into the result, and when peer is hidden
// the overall score is hidden too (the function already returns it empty).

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
  overallHidden:
    "Akran değerlendirmesinde yeterli yanıt olmadığı için genel dönem puanı gösterilmiyor.",
} as const;

export type MyOverallScore =
  | { status: "scored"; score: number }
  | { status: "hidden" }
  | { status: "not_computed" };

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
 * Hidden (or peer hidden) → "hidden"; no row or no number → "not_computed"
 * (never 0). Type score rows (US 3.3.2) are read only to see if peer is hidden.
 */
export function buildMyOverallScore(rows: readonly MyScoreRpcRow[] | null | undefined): MyOverallScore {
  const list = rows ?? [];
  const overall = list.find((row) => row.evaluation_type == null);
  if (!overall) return { status: "not_computed" };
  // The function hides the overall score when peer is hidden. Checked here too
  // (defense in depth): a hidden peer score must not be worked out from it.
  const peerHidden = list.some((row) => row.evaluation_type === "teammate" && row.hidden);
  if (overall.hidden || peerHidden) return { status: "hidden" };
  return isScore(overall.score)
    ? { status: "scored", score: overall.score }
    : { status: "not_computed" };
}

/**
 * Question detail per competency (AC1): questions in `position` order, each
 * with a cell per relation. A row with an unknown or non-participant relation
 * is dropped. A hidden row never passes on its score.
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
    if (row.hidden) {
      // Hidden wins over a score from a duplicate row; the score is not kept.
      question.cells.set(relation, { relation, status: "hidden" });
    } else if (isScore(row.avg_score) && question.cells.get(relation)?.status !== "hidden") {
      question.cells.set(relation, { relation, status: "scored", score: row.avg_score });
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

function isRelation(value: unknown): value is Relation {
  return (
    typeof value === "string" &&
    (RATER_TYPES as readonly string[]).includes(value) &&
    (RELATIONS as readonly string[]).includes(value)
  );
}
