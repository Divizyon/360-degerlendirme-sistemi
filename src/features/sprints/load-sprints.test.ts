import { describe, expect, it, vi } from "vitest";

import { loadSprintsPage, sprintTimeStatus, SPRINTS_LOAD_ERROR, type LoadSprintsDeps } from "./load-sprints";

// 20 Aralık 2026, 12:00 in Turkey.
const NOW = new Date("2026-12-20T09:00:00Z");

const ITERATIONS = [
  { id: 1, name: "Bahar 2026", startsOn: "2026-02-01", endsOn: "2026-06-30" },
  { id: 2, name: "Güz 2026", startsOn: "2026-09-01", endsOn: "2027-01-31" },
];

function fakeDeps(overrides: Partial<LoadSprintsDeps> = {}): LoadSprintsDeps {
  return {
    authorize: async () => ({ ok: true, userId: "u1" }),
    canCreateSprints: async () => true,
    canEditSprints: async () => true,
    listSquads: async () => [
      { id: 5, key: "sprint-12", name: "İkinci" },
      { id: 6, key: "other", name: "Birinci " },
    ],
    listActiveParticipantSquadIds: async () => [5, 5, 5, 6],
    listIterations: async () => ITERATIONS,
    listSprints: vi.fn(async (iterationId: number) =>
      iterationId === 2
        ? [
            { id: 12, name: "İkinci", startsOn: "2026-12-14", endsOn: "2026-12-27" },
            { id: 11, name: "Birinci", startsOn: "2026-09-01", endsOn: "2026-09-14" },
            { id: 13, name: "Üçüncü", startsOn: "2027-01-04", endsOn: "2027-01-17" },
          ]
        : [],
    ),
    listEvaluationSprintIds: async () => [12, 12, 11],
    ...overrides,
  };
}

describe("sprintTimeStatus", () => {
  it("is upcoming, running or finished by the day", () => {
    const sprint = { startsOn: "2026-12-14", endsOn: "2026-12-27" };
    expect(sprintTimeStatus(sprint, "2026-12-13")).toBe("upcoming");
    expect(sprintTimeStatus(sprint, "2026-12-14")).toBe("running");
    expect(sprintTimeStatus(sprint, "2026-12-27")).toBe("running");
    expect(sprintTimeStatus(sprint, "2026-12-28")).toBe("finished");
  });
});

describe("loadSprintsPage", () => {
  it("picks the program period covering today and lists its sprints by number", async () => {
    const result = await loadSprintsPage(undefined, fakeDeps(), NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.selectedIteration?.id).toBe(2);
    expect(result.data.iterations.map((iteration) => iteration.id)).toEqual([2, 1]);
    expect(result.data.canEdit).toBe(true);
    expect(result.data.sprints).toEqual([
      expect.objectContaining({ id: 11, displayName: "Sprint 1 · Birinci", status: "finished", evaluationCount: 1, participantCount: 1 }),
      expect.objectContaining({ id: 12, displayName: "Sprint 2 · İkinci", status: "running", evaluationCount: 2, participantCount: 3 }),
      expect.objectContaining({ id: 13, displayName: "Sprint 3 · Üçüncü", status: "upcoming", evaluationCount: 0, participantCount: 0 }),
    ]);
  });

  it("uses the requested program period", async () => {
    const result = await loadSprintsPage(1, fakeDeps(), NOW);
    expect(result).toMatchObject({ ok: true, data: { selectedIteration: { id: 1 }, sprints: [] } });
  });

  it("refuses without the role and reports read errors without details", async () => {
    expect(await loadSprintsPage(undefined, fakeDeps({ authorize: async () => ({ ok: false, message: "Yetki yok" }) }), NOW)).toEqual({
      ok: false,
      message: "Yetki yok",
    });
    const logError = vi.fn();
    const broken = fakeDeps({ listIterations: async () => Promise.reject(new Error("db")), logError });
    expect(await loadSprintsPage(undefined, broken, NOW)).toEqual({ ok: false, message: SPRINTS_LOAD_ERROR });
    expect(logError).toHaveBeenCalled();
  });
});
