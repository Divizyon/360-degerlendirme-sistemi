import { describe, expect, it, vi } from "vitest";

import { loadInventoryResults, type LoadInventoryResultsDeps } from "./inventory-results";
import { RESULT_MESSAGES } from "./messages";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";

function period(overrides: Record<string, unknown> = {}) {
  return {
    id: PERIOD_ID,
    title: "Bitiş envanteri",
    source: "end_inventory",
    status: "closed",
    result_status: "pending",
    approved_by: null,
    approved_at: null,
    published_at: null,
    ...overrides,
  };
}

function section(overrides: Record<string, unknown> = {}) {
  return {
    participant_id: "p1",
    section: "Yazılım",
    section_position: 1,
    baseline_score: 2.5,
    end_score: 4,
    inventory_gap: 1.5,
    compared_question_count: 2,
    ...overrides,
  };
}

function makeDeps(overrides: Partial<LoadInventoryResultsDeps> = {}) {
  return {
    getUserId: vi.fn(async () => "user-1"),
    canReadResults: vi.fn(async () => true),
    canApproveResults: vi.fn(async () => true),
    getPeriod: vi.fn(async (): Promise<unknown> => period()),
    hasSetQuestions: vi.fn(async () => true),
    listAnsweredParticipantIds: vi.fn(async () => ["p2", "p1"]),
    listSectionProgress: vi.fn(async (): Promise<unknown> => [
      section({ section: "Ekip", section_position: 5, end_score: null, inventory_gap: null, compared_question_count: 0 }),
      section(),
    ]),
    listAnswerChanges: vi.fn(async (): Promise<unknown> => [
      {
        participant_id: "p1",
        position: 9,
        inventory_question_id: "q9",
        question_text: "Hangi alan?",
        baseline_answers: ["Ön yüz"],
        end_answers: null,
        is_changed: null,
      },
    ]),
    listUsers: vi.fn(async (): Promise<unknown> => [
      { id: "p1", name: "Ayşe", surname: "Kaya" },
      { id: "p2", name: "Çınar", surname: "Demir" },
      { id: "u9", name: "Ece", surname: "Ak" },
    ]),
    logError: vi.fn(),
    ...overrides,
  } satisfies LoadInventoryResultsDeps;
}

async function load(overrides: Partial<LoadInventoryResultsDeps> = {}) {
  const result = await loadInventoryResults(PERIOD_ID, makeDeps(overrides));
  if (!result.ok || !result.data) throw new Error("Expected inventory results");
  return result.data;
}

describe("loadInventoryResults", () => {
  it("lists participants by name with their sections in form order", async () => {
    const data = await load();

    expect(data.participants.map((p) => p.name)).toEqual(["Ayşe Kaya", "Çınar Demir"]);
    expect(data.participants[0].sections).toEqual([
      { section: "Yazılım", baselineScore: 2.5, endScore: 4, gap: 1.5, comparedQuestionCount: 2 },
      { section: "Ekip", baselineScore: 2.5, endScore: null, gap: null, comparedQuestionCount: 0 },
    ]);
    expect(data.participants[1].sections).toEqual([]);
  });

  it("keeps a missing answer and an unknown change empty", async () => {
    const data = await load();

    expect(data.participants[0].answers).toEqual([
      {
        questionId: "q9",
        questionText: "Hangi alan?",
        baselineAnswers: ["Ön yüz"],
        endAnswers: null,
        isChanged: null,
      },
    ]);
  });

  it.each([
    ["a period that is not an inventory", { getPeriod: vi.fn(async (): Promise<unknown> => period({ source: "system" })) }],
    ["an old inventory without the question set", { hasSetQuestions: vi.fn(async () => false) }],
  ])("returns null for %s, so the normal results page shows it", async (_name, overrides) => {
    const deps = makeDeps(overrides);

    expect(await loadInventoryResults(PERIOD_ID, deps)).toEqual({ ok: true, data: null });
    expect(deps.listSectionProgress).not.toHaveBeenCalled();
  });

  it.each([
    ["pending", { canApprove: true, canPublish: false, canUnpublish: false }],
    ["approved", { canApprove: false, canPublish: true, canUnpublish: false }],
    ["published", { canApprove: false, canPublish: false, canUnpublish: true }],
  ])("offers the right step for a closed, %s period", async (resultStatus, expected) => {
    const getPeriod = vi.fn(async (): Promise<unknown> => period({ result_status: resultStatus }));

    expect(await load({ getPeriod })).toMatchObject(expected);
    expect(await load({ getPeriod, canApproveResults: vi.fn(async () => false) })).toMatchObject({
      canApprove: false,
      canPublish: false,
      canUnpublish: false,
    });
  });

  it("does not offer approval without any completed answer", async () => {
    const data = await load({ listAnsweredParticipantIds: vi.fn(async () => []) });

    expect(data.canApprove).toBe(false);
    expect(data.participants).toEqual([]);
  });

  it("reads no answers and offers nothing before the period is closed", async () => {
    const deps = makeDeps({ getPeriod: vi.fn(async (): Promise<unknown> => period({ status: "active" })) });
    const result = await loadInventoryResults(PERIOD_ID, deps);

    expect(result).toMatchObject({ ok: true, data: { isClosed: false, canApprove: false, participants: [] } });
    expect(deps.listSectionProgress).not.toHaveBeenCalled();
    expect(deps.listAnswerChanges).not.toHaveBeenCalled();
  });

  it("shows who approved it and when it was published", async () => {
    const data = await load({
      getPeriod: vi.fn(async (): Promise<unknown> =>
        period({
          result_status: "published",
          approved_by: "u9",
          approved_at: "2026-12-16T10:00:00Z",
          published_at: "2026-12-16T11:00:00Z",
        }),
      ),
    });

    expect(data.approval).toEqual({ approvedAt: "2026-12-16T10:00:00Z", approverName: "Ece Ak" });
    expect(data.publishedAt).toBe("2026-12-16T11:00:00Z");
  });

  it("denies before reading the period", async () => {
    for (const [overrides, message] of [
      [{ getUserId: vi.fn(async () => null) }, RESULT_MESSAGES.notSignedIn],
      [{ canReadResults: vi.fn(async () => false) }, RESULT_MESSAGES.forbidden],
    ] as const) {
      const deps = makeDeps(overrides);
      expect(await loadInventoryResults(PERIOD_ID, deps)).toEqual({ ok: false, message });
      expect(deps.getPeriod).not.toHaveBeenCalled();
    }
  });

  it("answers 'not found' for a bad id and a missing period", async () => {
    const notFound = { ok: false, message: RESULT_MESSAGES.periodNotFound };

    expect(await loadInventoryResults("not-a-uuid", makeDeps())).toEqual(notFound);
    expect(await loadInventoryResults(PERIOD_ID, makeDeps({ getPeriod: vi.fn(async () => null) }))).toEqual(notFound);
  });

  it("hides the technical error and logs it", async () => {
    const error = new Error("db down");
    const deps = makeDeps({ listSectionProgress: vi.fn(async () => Promise.reject(error)) });

    expect(await loadInventoryResults(PERIOD_ID, deps)).toEqual({ ok: false, message: RESULT_MESSAGES.loadFailed });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });
});
