import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  EVALUATION_ACTION_MESSAGES,
  saveEvaluationAnswer,
  type SaveEvaluationAnswerDeps,
} from "./evaluation-answer-save";
import type {
  FormAssignmentRow,
  FormOptionRow,
  FormPeriodRow,
  FormQuestionRow,
} from "./evaluation-form-data";

const assignmentId = "00000000-0000-4000-8000-000000000001";
const periodId = "00000000-0000-4000-8000-000000000002";
const userId = "00000000-0000-4000-8000-000000000003";
const rateeId = "00000000-0000-4000-8000-000000000004";
const choiceId = "00000000-0000-4000-8000-000000000010";
const textId = "00000000-0000-4000-8000-000000000011";
const scaleId = "00000000-0000-4000-8000-000000000012";
const optionId = "00000000-0000-4000-8000-000000000101";
const otherOptionId = "00000000-0000-4000-8000-000000000102";
const now = new Date("2026-12-06T12:00:00.000Z");

const assignment: FormAssignmentRow = {
  id: assignmentId,
  rater_id: userId,
  ratee_id: rateeId,
  rater_type: "teammate",
  status: "pending",
  period_id: periodId,
  removed_at: null,
};

const period: FormPeriodRow = {
  title: "Sprint 12",
  status: "active",
  ends_at: "2026-12-20T15:00:00.000Z",
};

const questions: FormQuestionRow[] = [
  {
    id: choiceId,
    body: "Görevlerini zamanında tamamlar.",
    position: 1,
    question_type: "multiple_choice",
    rater_types: ["teammate"],
  },
  {
    id: textId,
    body: "Eklemek istediğiniz görüşler nelerdir?",
    position: 2,
    question_type: "open_ended",
    rater_types: ["teammate"],
  },
  {
    id: scaleId,
    body: "İletişimi açıktır.",
    position: 3,
    question_type: "scale",
    rater_types: ["teammate"],
  },
];

const options: FormOptionRow[] = [
  { id: optionId, period_question_id: choiceId, label: "Evet", position: 1, score: 5 },
  { id: otherOptionId, period_question_id: choiceId, label: "Bazen", position: 2, score: 3 },
];

function makeDeps(overrides: Partial<SaveEvaluationAnswerDeps> = {}): SaveEvaluationAnswerDeps {
  return {
    getCurrentUser: async () => ({ status: "ok", user: { id: userId, role: "katilimci" } }),
    fetchAssignment: async () => assignment,
    fetchPeriod: async () => period,
    fetchQuestions: async () => questions,
    fetchOptions: async () => options,
    submitResponse: async () => {},
    now: () => now,
    logError: () => {},
    ...overrides,
  };
}

const choiceInput = (answer: unknown) => ({ assignmentId, questionId: choiceId, answer });

describe("saveEvaluationAnswer", () => {
  it("returns the shared signed-out message before reading the assignment", async () => {
    const fetchAssignment = vi.fn(async () => assignment);
    const result = await saveEvaluationAnswer(
      choiceInput({ kind: "option", optionId }),
      makeDeps({ getCurrentUser: async () => ({ status: "signed-out" }), fetchAssignment }),
    );

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.notSignedIn });
    expect(fetchAssignment).not.toHaveBeenCalled();
  });

  it("returns the shared no-role message before reading the assignment", async () => {
    const fetchAssignment = vi.fn(async () => assignment);
    const result = await saveEvaluationAnswer(
      choiceInput({ kind: "option", optionId }),
      makeDeps({ getCurrentUser: async () => ({ status: "no-role", id: userId }), fetchAssignment }),
    );

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.noRole });
    expect(fetchAssignment).not.toHaveBeenCalled();
  });

  it.each([
    { assignmentId: "not-a-uuid", questionId: choiceId },
    { assignmentId, questionId: "not-a-uuid" },
  ])("rejects malformed assignment or question ids without database reads", async (ids) => {
    const fetchAssignment = vi.fn(async () => assignment);
    const result = await saveEvaluationAnswer(
      { ...ids, answer: { kind: "option", optionId } },
      makeDeps({ fetchAssignment }),
    );

    expect(result).toEqual({ ok: false, message: EVALUATION_ACTION_MESSAGES.notFound });
    expect(fetchAssignment).not.toHaveBeenCalled();
  });

  it("uses one not-found result for another user's, missing, and removed assignments", async () => {
    const other = await saveEvaluationAnswer(
      choiceInput({ kind: "option", optionId }),
      makeDeps({ fetchAssignment: async () => ({ ...assignment, rater_id: rateeId }) }),
    );
    const missing = await saveEvaluationAnswer(
      choiceInput({ kind: "option", optionId }),
      makeDeps({ fetchAssignment: async () => null }),
    );
    const removed = await saveEvaluationAnswer(
      choiceInput({ kind: "option", optionId }),
      makeDeps({ fetchAssignment: async () => ({ ...assignment, removed_at: "2026-12-01T00:00:00Z" }) }),
    );

    expect(missing).toEqual({ ok: false, message: EVALUATION_ACTION_MESSAGES.notFound });
    expect(other).toEqual(missing);
    expect(removed).toEqual(missing);
  });

  it.each([
    { status: "completed" as const, periodStatus: "active" as const, endsAt: period.ends_at },
    { status: "not_completed" as const, periodStatus: "active" as const, endsAt: period.ends_at },
    { status: "pending" as const, periodStatus: "closed" as const, endsAt: period.ends_at },
    { status: "pending" as const, periodStatus: "active" as const, endsAt: "2026-12-06T11:59:59.999Z" },
  ])("locks answers for $status / $periodStatus", async ({ status, periodStatus, endsAt }) => {
    const submitResponse = vi.fn(async () => {});
    const result = await saveEvaluationAnswer(
      choiceInput({ kind: "option", optionId }),
      makeDeps({
        fetchAssignment: async () => ({ ...assignment, status }),
        fetchPeriod: async () => ({ ...period, status: periodStatus, ends_at: endsAt }),
        submitResponse,
      }),
    );

    expect(result).toEqual({ ok: false, message: EVALUATION_ACTION_MESSAGES.locked });
    expect(submitResponse).not.toHaveBeenCalled();
  });

  it("returns not-found for a question outside the period or relation", async () => {
    const outsidePeriod = await saveEvaluationAnswer(
      choiceInput({ kind: "option", optionId }),
      makeDeps({ fetchQuestions: async () => [] }),
    );
    const outsideRelation = await saveEvaluationAnswer(
      choiceInput({ kind: "option", optionId }),
      makeDeps({ fetchQuestions: async () => [{ ...questions[0]!, rater_types: ["mentor"] }] }),
    );

    expect(outsidePeriod).toEqual({ ok: false, message: EVALUATION_ACTION_MESSAGES.notFound });
    expect(outsideRelation).toEqual(outsidePeriod);
  });

  it("rejects an option that belongs to another question with field errors", async () => {
    const result = await saveEvaluationAnswer(
      choiceInput({ kind: "option", optionId: "00000000-0000-4000-8000-000000000103" }),
      makeDeps(),
    );

    expect(result).toEqual({
      ok: false,
      message: EVALUATION_ACTION_MESSAGES.invalid,
      fieldErrors: { [choiceId]: [expect.any(String)] },
    });
  });

  it("saves a valid option with null text and zero duration", async () => {
    const submitResponse = vi.fn(async () => {});
    const result = await saveEvaluationAnswer(
      choiceInput({ kind: "option", optionId }),
      makeDeps({ submitResponse }),
    );

    expect(result).toEqual({ ok: true, data: undefined });
    expect(submitResponse).toHaveBeenCalledWith({
      assignmentId,
      questionId: choiceId,
      optionId,
      text: null,
      durationMs: 0,
    });
  });

  it("trims open-ended text and saves exactly 600 characters", async () => {
    const submitResponse = vi.fn(async () => {});
    const result = await saveEvaluationAnswer(
      { assignmentId, questionId: textId, answer: { kind: "text", text: `  ${"a".repeat(600)}  ` } },
      makeDeps({ submitResponse }),
    );

    expect(result).toEqual({ ok: true, data: undefined });
    expect(submitResponse).toHaveBeenCalledWith({
      assignmentId,
      questionId: textId,
      optionId: null,
      text: "a".repeat(600),
      durationMs: 0,
    });
  });

  it("clears an open-ended answer when the text is blank", async () => {
    const submitResponse = vi.fn(async () => {});
    const result = await saveEvaluationAnswer(
      { assignmentId, questionId: textId, answer: { kind: "text", text: "   " } },
      makeDeps({ submitResponse }),
    );

    expect(result).toEqual({ ok: true, data: undefined });
    expect(submitResponse).toHaveBeenCalledWith({
      assignmentId,
      questionId: textId,
      optionId: null,
      text: null,
      durationMs: 0,
    });
  });

  it("rejects 601 open-ended characters", async () => {
    const submitResponse = vi.fn(async () => {});
    const result = await saveEvaluationAnswer(
      { assignmentId, questionId: textId, answer: { kind: "text", text: "a".repeat(601) } },
      makeDeps({ submitResponse }),
    );

    expect(result).toMatchObject({
      ok: false,
      message: EVALUATION_ACTION_MESSAGES.invalid,
      fieldErrors: { [textId]: [expect.any(String)] },
    });
    expect(submitResponse).not.toHaveBeenCalled();
  });

  it("counts 600 emoji by code point when saving", async () => {
    const submitResponse = vi.fn(async () => {});
    const text = "😀".repeat(600);
    const result = await saveEvaluationAnswer(
      { assignmentId, questionId: textId, answer: { kind: "text", text } },
      makeDeps({ submitResponse }),
    );

    expect(result).toEqual({ ok: true, data: undefined });
    expect(submitResponse).toHaveBeenCalledWith({
      assignmentId,
      questionId: textId,
      optionId: null,
      text,
      durationMs: 0,
    });
  });

  it.each([
    { kind: "score", value: 4 },
    { kind: "cannotEvaluate" },
  ])("does not yet support saving $kind", async (answer) => {
    const submitResponse = vi.fn(async () => {});
    const result = await saveEvaluationAnswer(
      { assignmentId, questionId: scaleId, answer },
      makeDeps({ submitResponse }),
    );

    expect(result).toEqual({ ok: false, message: EVALUATION_ACTION_MESSAGES.notSupportedYet });
    expect(submitResponse).not.toHaveBeenCalled();
  });

  it("rejects an unanswered required question", async () => {
    const submitResponse = vi.fn(async () => {});
    const result = await saveEvaluationAnswer(
      choiceInput(undefined),
      makeDeps({ submitResponse }),
    );

    expect(result).toMatchObject({
      ok: false,
      message: EVALUATION_ACTION_MESSAGES.invalid,
      fieldErrors: { [choiceId]: [expect.any(String)] },
    });
    expect(submitResponse).not.toHaveBeenCalled();
  });

  it("logs submit_response failures and returns a generic save message", async () => {
    const logError = vi.fn();
    const result = await saveEvaluationAnswer(
      choiceInput({ kind: "option", optionId }),
      makeDeps({
        submitResponse: async () => { throw new Error("private database details"); },
        logError,
      }),
    );

    expect(result).toEqual({ ok: false, message: EVALUATION_ACTION_MESSAGES.saveFailed });
    expect(JSON.stringify(result)).not.toContain("private database details");
    expect(logError).toHaveBeenCalled();
  });
});
