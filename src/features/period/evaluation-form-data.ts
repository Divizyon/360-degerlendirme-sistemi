// US 1.5.1 – reading one evaluation form for the signed-in rater.
// Pure business logic: no database or Next.js imports. Everything that needs
// Supabase comes in through `deps`, so the rules can be unit tested with fakes.
// The real `deps` are built in get-evaluation-form.ts.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";
import type { Database } from "@/types/database";

import {
  SCALE_MAX,
  SCALE_MIN,
  type EvaluationQuestion,
  type FormAnswer,
  type FormAnswers,
} from "./evaluation-form-types";

type Enums = Database["deg360"]["Enums"];
type Tables = Database["deg360"]["Tables"];

export type EvaluationTaskStatus = "assigned" | "draft" | "submitted";

export type EvaluationFormView = {
  assignmentId: string;
  rateeName: string; // boşsa "Bilinmeyen katılımcı"
  raterType: Enums["rater_type"];
  periodTitle: string; // boşsa "Değerlendirme dönemi"
  periodEndsAt: string; // ISO
  taskStatus: EvaluationTaskStatus;
  readOnly: boolean; // gönderilmişse ya da dönem açık değilse true
  readOnlyReason: "submitted" | "periodClosed" | null;
  questions: EvaluationQuestion[]; // position sırasıyla, seçenekler de position sırasıyla
  initialAnswers: FormAnswers;
};

/**
 * Same shape as ActionResult, plus one failure that the page can tell apart:
 * `notFound: true` (show notFound()). Missing assignment, someone else's
 * assignment and a draft period all give this same result, so the answer
 * never tells whose assignment an id belongs to.
 */
export type EvaluationFormNotFound = { ok: false; message: string; notFound: true };

export type EvaluationFormResult = ActionResult<EvaluationFormView> | EvaluationFormNotFound;

export const EVALUATION_FORM_MESSAGES = {
  notFound: "Değerlendirme bulunamadı.",
  unexpected: "Değerlendirme formu yüklenemedi. Lütfen tekrar deneyin.",
} as const;

export const UNKNOWN_RATEE_NAME = "Bilinmeyen katılımcı";
export const DEFAULT_PERIOD_TITLE = "Değerlendirme dönemi";

// Rows as the adapter reads them. Field names are the database column names.
export type FormAssignmentRow = Pick<
  Tables["assignments"]["Row"],
  "id" | "rater_id" | "ratee_id" | "rater_type" | "status" | "period_id"
>;
export type FormPeriodRow = Pick<Tables["periods"]["Row"], "title" | "status" | "ends_at">;
export type FormQuestionRow = Pick<
  Tables["period_questions"]["Row"],
  "id" | "body" | "position" | "question_type"
>;
export type FormOptionRow = Pick<
  Tables["question_options"]["Row"],
  "id" | "period_question_id" | "label" | "position" | "score"
>;
export type FormResponseRow = Pick<
  Tables["responses"]["Row"],
  "period_question_id" | "option_id" | "score" | "text_answer"
>;

export type LoadEvaluationFormDeps = {
  getCurrentUser: () => Promise<
    | { status: "signed-out" }
    | { status: "no-role"; id: string }
    | { status: "ok"; user: { id: string; role: Role } }
  >;
  fetchAssignment: (assignmentId: string) => Promise<FormAssignmentRow | null>;
  fetchPeriod: (periodId: string) => Promise<FormPeriodRow | null>;
  /** Full name of the person being evaluated, or null if it cannot be read. */
  fetchRateeName: (rateeId: string) => Promise<string | null>;
  fetchQuestions: (periodId: string) => Promise<FormQuestionRow[]>;
  fetchOptions: (questionIds: string[]) => Promise<FormOptionRow[]>;
  fetchResponses: (assignmentId: string) => Promise<FormResponseRow[]>;
};

const NOT_FOUND: EvaluationFormNotFound = {
  ok: false,
  message: EVALUATION_FORM_MESSAGES.notFound,
  notFound: true,
};

const assignmentIdSchema = z.uuid();

/**
 * Maps the assignment status and the presence of saved answers to the task
 * status. Same rule as deriveEvaluationTaskStatus in features/evaluation
 * (US 1.3.2); written again here because epics do not import each other
 * (ADR-0013). Can move to lib/ later.
 */
export function deriveTaskStatus(
  status: Enums["assignment_status"],
  hasResponses: boolean,
): EvaluationTaskStatus {
  if (status === "completed") return "submitted";
  return hasResponses ? "draft" : "assigned";
}

/** Why the form can only be read: already sent, or the period is not open. */
export function deriveReadOnlyReason(
  taskStatus: EvaluationTaskStatus,
  period: Pick<FormPeriodRow, "status" | "ends_at">,
  now: Date,
): EvaluationFormView["readOnlyReason"] {
  if (taskStatus === "submitted") return "submitted";
  if (period.status !== "active") return "periodClosed";
  const endsAt = Date.parse(period.ends_at);
  if (Number.isNaN(endsAt) || now.getTime() > endsAt) return "periodClosed";
  return null;
}

/** Questions in `position` order, each with its options in `position` order. */
export function buildQuestions(
  questions: readonly FormQuestionRow[],
  options: readonly FormOptionRow[],
): EvaluationQuestion[] {
  const optionsByQuestion = new Map<string, FormOptionRow[]>();
  for (const option of options) {
    const list = optionsByQuestion.get(option.period_question_id) ?? [];
    list.push(option);
    optionsByQuestion.set(option.period_question_id, list);
  }

  return [...questions]
    .sort((a, b) => a.position - b.position)
    .map((question) => ({
      id: question.id,
      body: question.body,
      position: question.position,
      question_type: question.question_type,
      options: (optionsByQuestion.get(question.id) ?? [])
        .sort((a, b) => a.position - b.position)
        .map(({ id, label, position, score }) => ({ id, label, position, score })),
    }));
}

/**
 * Turns saved responses into form answers. A row is used only if it fits its
 * question: an option of that question, a text for an open ended question, a
 * 1–5 whole number for a scale question. Other rows are skipped.
 */
export function buildInitialAnswers(
  questions: readonly EvaluationQuestion[],
  responses: readonly FormResponseRow[],
): FormAnswers {
  const questionsById = new Map(questions.map((question) => [question.id, question]));
  const answers: FormAnswers = {};

  for (const response of responses) {
    const question = questionsById.get(response.period_question_id);
    if (!question) continue;

    const answer = toFormAnswer(question, response);
    if (answer) answers[question.id] = answer;
  }

  return answers;
}

function toFormAnswer(
  question: EvaluationQuestion,
  response: FormResponseRow,
): FormAnswer | undefined {
  const type = question.question_type;

  if (response.option_id !== null) {
    const isChoice = type === "multiple_choice" || type === "true_false";
    const belongs = question.options.some((option) => option.id === response.option_id);
    return isChoice && belongs ? { kind: "option", optionId: response.option_id } : undefined;
  }
  if (response.text_answer !== null) {
    return type === "open_ended" ? { kind: "text", text: response.text_answer } : undefined;
  }
  if (response.score !== null && type === "scale" && Number.isInteger(response.score)) {
    return response.score >= SCALE_MIN && response.score <= SCALE_MAX
      ? { kind: "score", value: response.score }
      : undefined;
  }
  // TODO(US-1.5.1): cannot_evaluate alanı gelince "Değerlendiremiyorum" cevabını
  // ({ kind: "cannotEvaluate" }) buradan oku. Şimdilik veritabanında alanı yok.
  return undefined;
}

/** Loads the evaluation form of one assignment for the signed-in rater. */
export async function loadEvaluationForm(
  assignmentId: string,
  deps: LoadEvaluationFormDeps,
  now: Date = new Date(),
): Promise<EvaluationFormResult> {
  try {
    const current = await deps.getCurrentUser();
    if (current.status === "signed-out") {
      return { ok: false, message: AUTH_MESSAGES.notSignedIn };
    }
    if (current.status === "no-role") {
      return { ok: false, message: AUTH_MESSAGES.noRole };
    }

    // A malformed id cannot be an assignment; do not send it to the database.
    if (!assignmentIdSchema.safeParse(assignmentId).success) return NOT_FOUND;

    const assignment = await deps.fetchAssignment(assignmentId);
    // Missing and someone else's assignment look the same (no leak).
    if (!assignment || assignment.rater_id !== current.user.id) return NOT_FOUND;

    const period = await deps.fetchPeriod(assignment.period_id);
    if (!period || period.status === "draft") return NOT_FOUND;

    // TODO(US-1.5.1): database.ts yenilenince rater_types ile süz (AC1)
    const [rateeName, questionRows, responses] = await Promise.all([
      deps.fetchRateeName(assignment.ratee_id),
      deps.fetchQuestions(assignment.period_id),
      deps.fetchResponses(assignment.id),
    ]);
    const optionRows =
      questionRows.length > 0 ? await deps.fetchOptions(questionRows.map((row) => row.id)) : [];

    const questions = buildQuestions(questionRows, optionRows);
    const taskStatus = deriveTaskStatus(assignment.status, responses.length > 0);
    const readOnlyReason = deriveReadOnlyReason(taskStatus, period, now);

    return {
      ok: true,
      data: {
        assignmentId: assignment.id,
        rateeName: rateeName?.trim() || UNKNOWN_RATEE_NAME,
        raterType: assignment.rater_type,
        periodTitle: period.title?.trim() || DEFAULT_PERIOD_TITLE,
        periodEndsAt: period.ends_at,
        taskStatus,
        readOnly: readOnlyReason !== null,
        readOnlyReason,
        questions,
        initialAnswers: buildInitialAnswers(questions, responses),
      },
    };
  } catch (error) {
    console.error("Failed to load evaluation form", error);
    return { ok: false, message: EVALUATION_FORM_MESSAGES.unexpected };
  }
}
