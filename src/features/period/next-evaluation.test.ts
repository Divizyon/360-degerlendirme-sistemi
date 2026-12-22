import { describe, expect, it, vi } from "vitest";

import {
  findNextEvaluation,
  listNextEvaluations,
  type FindNextEvaluationDeps,
  type NextEvaluationCandidate,
} from "./next-evaluation";

const NOW = new Date("2026-12-15T10:00:00Z");
const CURRENT = "a0000000-0000-4000-8000-000000000000";

function candidate(overrides: Partial<NextEvaluationCandidate> = {}): NextEvaluationCandidate {
  return {
    id: "a1000000-0000-4000-8000-000000000000",
    status: "pending",
    removedAt: null,
    periodStatus: "active",
    periodEndsAt: "2026-12-20T20:59:00Z",
    ...overrides,
  };
}

/** Id of the first one, as the "Gönderildi" screen opens it. */
const pickNextEvaluation = (...args: Parameters<typeof listNextEvaluations>) =>
  listNextEvaluations(...args)[0]?.id ?? null;

describe("listNextEvaluations", () => {
  it("returns a waiting evaluation in an open period (AC2)", () => {
    expect(pickNextEvaluation([candidate()], CURRENT, NOW)).toBe(candidate().id);
  });

  it("also picks a started (draft) evaluation", () => {
    expect(pickNextEvaluation([candidate({ status: "draft" })], CURRENT, NOW)).toBe(candidate().id);
  });

  it("returns null when nothing is waiting (AC3)", () => {
    expect(pickNextEvaluation([], CURRENT, NOW)).toBeNull();
  });

  it("never returns the evaluation that was just sent", () => {
    expect(pickNextEvaluation([candidate({ id: CURRENT, status: "draft" })], CURRENT, NOW)).toBeNull();
  });

  it("skips sent, not completed and removed assignments", () => {
    const rows = [
      candidate({ id: "b1", status: "completed" }),
      candidate({ id: "b2", status: "not_completed" }),
      candidate({ id: "b3", removedAt: "2026-12-14T10:00:00Z" }),
    ];
    expect(pickNextEvaluation(rows, CURRENT, NOW)).toBeNull();
  });

  it("skips draft and closed periods, and periods whose end has passed", () => {
    const rows = [
      candidate({ id: "c1", periodStatus: "draft" }),
      candidate({ id: "c2", periodStatus: "closed" }),
      candidate({ id: "c3", periodEndsAt: "2026-12-15T09:59:59Z" }),
      candidate({ id: "c4", periodEndsAt: "not-a-date" }),
    ];
    expect(pickNextEvaluation(rows, CURRENT, NOW)).toBeNull();
  });

  it("picks the earliest deadline first, then the smaller id", () => {
    const rows = [
      candidate({ id: "d3", periodEndsAt: "2026-12-22T20:59:00Z" }),
      candidate({ id: "d2", periodEndsAt: "2026-12-18T20:59:00Z" }),
      candidate({ id: "d1", periodEndsAt: "2026-12-18T20:59:00Z" }),
    ];
    expect(pickNextEvaluation(rows, CURRENT, NOW)).toBe("d1");
  });

  it("skips prototype relations, which have no form", () => {
    const rows = [
      candidate({ id: "d1", raterType: "progress_survey", periodEndsAt: "2026-12-16T20:59:00Z" }),
      candidate({ id: "d2", raterType: "member_to_lead", periodEndsAt: "2026-12-16T20:59:00Z" }),
      candidate({ id: "d3", raterType: "teammate", periodEndsAt: "2026-12-22T20:59:00Z" }),
    ];
    expect(pickNextEvaluation(rows, CURRENT, NOW)).toBe("d3");
  });
});

describe("findNextEvaluation", () => {
  function makeDeps(overrides: Partial<FindNextEvaluationDeps> = {}): FindNextEvaluationDeps {
    return {
      currentUserId: async () => "user-1",
      fetchCandidates: async () => [candidate()],
      now: () => NOW,
      logError: vi.fn(),
      ...overrides,
    };
  }

  it("reads the rater's assignments and returns the next one", async () => {
    const fetchCandidates = vi.fn(async () => [candidate()]);
    const result = await findNextEvaluation(CURRENT, makeDeps({ fetchCandidates }));
    expect(fetchCandidates).toHaveBeenCalledWith("user-1");
    expect(result).toEqual({ nextAssignmentId: candidate().id, remainingCount: 1 });
  });

  it("returns null without reading when the user cannot be read", async () => {
    const fetchCandidates = vi.fn(async () => [candidate()]);
    const result = await findNextEvaluation(
      CURRENT,
      makeDeps({ currentUserId: async () => null, fetchCandidates }),
    );
    expect(result).toEqual({ nextAssignmentId: null, remainingCount: null });
    expect(fetchCandidates).not.toHaveBeenCalled();
  });

  it("logs a read failure and falls back to the task list", async () => {
    const logError = vi.fn();
    const failure = new Error("read failed");
    const result = await findNextEvaluation(
      CURRENT,
      makeDeps({
        fetchCandidates: async () => {
          throw failure;
        },
        logError,
      }),
    );
    expect(result).toEqual({ nextAssignmentId: null, remainingCount: null });
    expect(logError).toHaveBeenCalledWith(failure);
  });
});
