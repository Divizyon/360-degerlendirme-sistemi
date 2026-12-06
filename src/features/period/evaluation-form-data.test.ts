import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  buildInitialAnswers,
  buildQuestions,
  deriveReadOnlyReason,
  deriveTaskStatus,
  EVALUATION_FORM_MESSAGES,
  loadEvaluationForm,
  type FormAssignmentRow,
  type FormOptionRow,
  type FormPeriodRow,
  type FormQuestionRow,
  type FormResponseRow,
  type LoadEvaluationFormDeps,
} from "./evaluation-form-data";
import type { EvaluationQuestion } from "./evaluation-form-types";

const assignmentId = "00000000-0000-4000-8000-000000000001";
const periodId = "00000000-0000-4000-8000-000000000002";
const userId = "00000000-0000-4000-8000-000000000003";
const rateeId = "00000000-0000-4000-8000-000000000004";
const now = new Date("2026-12-06T12:00:00.000Z");

const assignment: FormAssignmentRow = {
  id: assignmentId,
  rater_id: userId,
  ratee_id: rateeId,
  rater_type: "teammate",
  status: "pending",
  period_id: periodId,
};

const period: FormPeriodRow = {
  title: "Sprint 12",
  status: "active",
  ends_at: "2026-12-20T15:00:00.000Z",
};

const questions: FormQuestionRow[] = [
  {
    id: "q-scale",
    body: "İletişimi açıktır.",
    position: 2,
    question_type: "scale",
  },
  {
    id: "q-choice",
    body: "Görevlerini zamanında tamamlar.",
    position: 1,
    question_type: "multiple_choice",
  },
  {
    id: "q-text",
    body: "Eklemek istediğiniz görüşler nelerdir?",
    position: 3,
    question_type: "open_ended",
  },
];

const options: FormOptionRow[] = [
  {
    id: "opt-late",
    period_question_id: "q-choice",
    label: "Bazen",
    position: 2,
    score: 3,
  },
  {
    id: "opt-early",
    period_question_id: "q-choice",
    label: "Her zaman",
    position: 1,
    score: 5,
  },
];

function makeDeps(overrides: Partial<LoadEvaluationFormDeps> = {}): LoadEvaluationFormDeps {
  return {
    getCurrentUser: async () => ({
      status: "ok",
      user: { id: userId, role: "katilimci" },
    }),
    fetchAssignment: async () => assignment,
    fetchPeriod: async () => period,
    fetchRateeName: async () => "Ayşe Yılmaz",
    fetchQuestions: async () => questions,
    fetchOptions: async () => options,
    fetchResponses: async () => [],
    ...overrides,
  };
}

describe("deriveTaskStatus", () => {
  it("maps completed tasks to submitted regardless of saved answers", () => {
    expect(deriveTaskStatus("completed", false)).toBe("submitted");
    expect(deriveTaskStatus("completed", true)).toBe("submitted");
  });

  it("maps pending tasks with answers to draft and without answers to assigned", () => {
    expect(deriveTaskStatus("pending", true)).toBe("draft");
    expect(deriveTaskStatus("pending", false)).toBe("assigned");
  });
});

describe("deriveReadOnlyReason", () => {
  it("makes a submitted task read-only even when the period is active", () => {
    expect(deriveReadOnlyReason("submitted", period, now)).toBe("submitted");
  });

  it.each(["draft", "closed"] as const)("closes a %s period", (status) => {
    expect(
      deriveReadOnlyReason("assigned", { ...period, status }, now),
    ).toBe("periodClosed");
  });

  it("makes an active period read-only after its deadline", () => {
    expect(
      deriveReadOnlyReason(
        "draft",
        { ...period, ends_at: "2026-12-06T11:59:59.999Z" },
        now,
      ),
    ).toBe("periodClosed");
  });

  it("keeps an active period editable through its exact deadline", () => {
    expect(
      deriveReadOnlyReason(
        "assigned",
        { ...period, ends_at: now.toISOString() },
        now,
      ),
    ).toBeNull();
  });
});

describe("buildQuestions", () => {
  it("sorts questions and each question's options by position", () => {
    const result = buildQuestions(questions, options);

    expect(result.map(({ id }) => id)).toEqual(["q-choice", "q-scale", "q-text"]);
    expect(result[0]?.options.map(({ id }) => id)).toEqual(["opt-early", "opt-late"]);
    expect(result[1]?.options).toEqual([]);
  });
});

describe("buildInitialAnswers", () => {
  const questionSet: EvaluationQuestion[] = [
    {
      id: "q-choice",
      body: "Seçim",
      position: 1,
      question_type: "multiple_choice",
      options: [{ id: "opt-1", label: "Evet", position: 1, score: 5 }],
    },
    {
      id: "q-text",
      body: "Metin",
      position: 2,
      question_type: "open_ended",
      options: [],
    },
    {
      id: "q-scale",
      body: "Ölçek",
      position: 3,
      question_type: "scale",
      options: [],
    },
  ];

  it("maps option, text, and scale responses to their matching form answers", () => {
    const responses: FormResponseRow[] = [
      { period_question_id: "q-choice", option_id: "opt-1", score: null, text_answer: null },
      { period_question_id: "q-text", option_id: null, score: null, text_answer: "İyi çalışır." },
      { period_question_id: "q-scale", option_id: null, score: 4, text_answer: null },
    ];

    expect(buildInitialAnswers(questionSet, responses)).toEqual({
      "q-choice": { kind: "option", optionId: "opt-1" },
      "q-text": { kind: "text", text: "İyi çalışır." },
      "q-scale": { kind: "score", value: 4 },
    });
  });

  it("ignores unknown questions, mismatched answer kinds, and invalid scale scores", () => {
    const responses: FormResponseRow[] = [
      { period_question_id: "missing", option_id: "opt-1", score: null, text_answer: null },
      { period_question_id: "q-choice", option_id: "other-option", score: null, text_answer: null },
      { period_question_id: "q-text", option_id: null, score: 4, text_answer: null },
      { period_question_id: "q-scale", option_id: null, score: 6, text_answer: null },
      { period_question_id: "q-scale", option_id: null, score: 2.5, text_answer: null },
    ];

    expect(buildInitialAnswers(questionSet, responses)).toEqual({});
  });
});

describe("loadEvaluationForm", () => {
  it("returns the shared signed-out message without fetching the assignment", async () => {
    const fetchAssignment = vi.fn(async () => assignment);
    const result = await loadEvaluationForm(
      assignmentId,
      makeDeps({ getCurrentUser: async () => ({ status: "signed-out" }), fetchAssignment }),
      now,
    );

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.notSignedIn });
    expect(fetchAssignment).not.toHaveBeenCalled();
  });

  it("returns the shared no-role message without fetching the assignment", async () => {
    const fetchAssignment = vi.fn(async () => assignment);
    const result = await loadEvaluationForm(
      assignmentId,
      makeDeps({ getCurrentUser: async () => ({ status: "no-role", id: userId }), fetchAssignment }),
      now,
    );

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.noRole });
    expect(fetchAssignment).not.toHaveBeenCalled();
  });

  it("does not query assignments for a malformed id", async () => {
    const fetchAssignment = vi.fn(async () => assignment);
    const result = await loadEvaluationForm("not-a-uuid", makeDeps({ fetchAssignment }), now);

    expect(result).toEqual({
      ok: false,
      message: EVALUATION_FORM_MESSAGES.notFound,
      notFound: true,
    });
    expect(fetchAssignment).not.toHaveBeenCalled();
  });

  it("uses the same not-found result for a missing, someone else's, and draft-period assignment", async () => {
    const missing = await loadEvaluationForm(
      assignmentId,
      makeDeps({ fetchAssignment: async () => null }),
      now,
    );
    const someoneElses = await loadEvaluationForm(
      assignmentId,
      makeDeps({ fetchAssignment: async () => ({ ...assignment, rater_id: "another-user" }) }),
      now,
    );
    const draftPeriod = await loadEvaluationForm(
      assignmentId,
      makeDeps({ fetchPeriod: async () => ({ ...period, status: "draft" }) }),
      now,
    );

    expect(missing).toEqual({
      ok: false,
      message: EVALUATION_FORM_MESSAGES.notFound,
      notFound: true,
    });
    expect(someoneElses).toEqual(missing);
    expect(draftPeriod).toEqual(missing);
  });

  it("returns sorted form data, initial answers, and editable state for an open task", async () => {
    const fetchOptions = vi.fn(async () => options);
    const fetchResponses = vi.fn(async () => [
      { period_question_id: "q-choice", option_id: "opt-early", score: null, text_answer: null },
    ] satisfies FormResponseRow[]);
    const result = await loadEvaluationForm(
      assignmentId,
      makeDeps({ fetchOptions, fetchResponses }),
      now,
    );

    expect(fetchOptions).toHaveBeenCalledWith(["q-scale", "q-choice", "q-text"]);
    expect(fetchResponses).toHaveBeenCalledWith(assignmentId);
    expect(result).toMatchObject({
      ok: true,
      data: {
        assignmentId,
        rateeName: "Ayşe Yılmaz",
        periodTitle: "Sprint 12",
        periodEndsAt: period.ends_at,
        taskStatus: "draft",
        readOnly: false,
        readOnlyReason: null,
        questions: [
          { id: "q-choice", options: [{ id: "opt-early" }, { id: "opt-late" }] },
          { id: "q-scale", options: [] },
          { id: "q-text", options: [] },
        ],
        initialAnswers: { "q-choice": { kind: "option", optionId: "opt-early" } },
      },
    });
  });

  it.each([
    { status: "completed" as const, periodStatus: "active" as const, expected: "submitted" },
    { status: "pending" as const, periodStatus: "closed" as const, expected: "periodClosed" },
    { status: "pending" as const, periodStatus: "active" as const, expected: null },
  ])("sets read-only reason for $status / $periodStatus", async ({ status, periodStatus, expected }) => {
    const result = await loadEvaluationForm(
      assignmentId,
      makeDeps({
        fetchAssignment: async () => ({ ...assignment, status }),
        fetchPeriod: async () => ({ ...period, status: periodStatus }),
      }),
      now,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.readOnlyReason).toBe(expected);
      expect(result.data.readOnly).toBe(expected !== null);
      expect(result.data.taskStatus).toBe(status === "completed" ? "submitted" : "assigned");
    }
  });

  it("uses safe fallback names and returns a generic error without technical details", async () => {
    const fallbackResult = await loadEvaluationForm(
      assignmentId,
      makeDeps({ fetchRateeName: async () => "  ", fetchPeriod: async () => ({ ...period, title: "  " }) }),
      now,
    );
    expect(fallbackResult).toMatchObject({
      ok: true,
      data: { rateeName: "Bilinmeyen katılımcı", periodTitle: "Değerlendirme dönemi" },
    });

    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failedResult = await loadEvaluationForm(
      assignmentId,
      makeDeps({ fetchQuestions: async () => { throw new Error("secret database details"); } }),
      now,
    );

    expect(failedResult).toEqual({
      ok: false,
      message: EVALUATION_FORM_MESSAGES.unexpected,
    });
    expect(JSON.stringify(failedResult)).not.toContain("secret database details");
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
