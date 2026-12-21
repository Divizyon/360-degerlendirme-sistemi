import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  loadProgramLevels,
  type LoadProgramLevelsDeps,
  type ProgramLevelPeriodRow,
  selectProgramLevelRow,
} from "./load-program-levels";
import { PROGRAM_LEVEL_MESSAGES } from "./rules";

function makeDeps(overrides: Partial<LoadProgramLevelsDeps> = {}): LoadProgramLevelsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const })),
    listPeriods: vi.fn(async (): Promise<unknown> => [
      {
        id: "per-old-b",
        title: "Sprint 1 – Squad B",
        source: "baseline_inventory",
        sprint_id: 1,
        team_id: 20,
        status: "closed",
        result_status: "published",
        starts_at: "2026-11-01T00:00:00Z",
      },
      {
        id: "per-new-b",
        title: "Sprint 2 – Squad B",
        source: "peer_import",
        sprint_id: 2,
        team_id: 20,
        status: "closed",
        result_status: "approved",
        starts_at: "2026-11-15T00:00:00Z",
      },
      {
        id: "per-new-a",
        title: "Sprint 2 – Squad A",
        source: "system",
        sprint_id: 2,
        team_id: 10,
        status: "active",
        result_status: "pending",
        starts_at: "2026-11-15T00:00:00Z",
      },
    ]),
    listGeneralScoreLevels: vi.fn(async (): Promise<unknown> => [
      { id: "lvl-2", period_id: "per-new-a", label: "Güçlü", min_score: 4, max_score: 5, rater_type: null },
      { id: "lvl-1", period_id: "per-new-a", label: "Gelişmeli", min_score: 1, max_score: 2.99, rater_type: null },
      { id: "lvl-self", period_id: "per-new-a", label: "Öz Özel", min_score: 1, max_score: 5, rater_type: "self" },
      { id: "lvl-old", period_id: "per-old-b", label: "Yeterli", min_score: 3, max_score: 5, rater_type: null },
    ]),
    listProgramLevels: vi.fn(async (): Promise<unknown> => [
      { period_id: "per-old-b", level_id: "lvl-old" },
    ]),
    listSprints: vi.fn(async (): Promise<unknown> => [
      { id: 1, name: "Sprint 1", starts_on: "2026-11-02" },
      { id: 2, name: "Sprint 2", starts_on: "2026-11-16" },
    ]),
    listTeams: vi.fn(async (): Promise<unknown> => [
      { id: 10, name: "Squad Alpha" },
      { id: 20, name: "Squad Beta" },
    ]),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("loadProgramLevels", () => {
  it("checks authorization before reading the database", async () => {
    const deps = makeDeps({
      authorize: vi.fn(async () => ({ ok: false as const, message: AUTH_MESSAGES.forbidden })),
    });

    expect(await loadProgramLevels(deps)).toEqual({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });
    expect(deps.listPeriods).not.toHaveBeenCalled();
  });

  it("sorts by sprint newest->oldest then team name, orders general levels by min_score, and excludes typed levels", async () => {
    const result = await loadProgramLevels(makeDeps());

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.periods.map((p) => p.periodId)).toEqual(["per-new-a", "per-new-b", "per-old-b"]);

    const [newestAlpha, newestBeta, oldestBeta] = result.data.periods;
    expect(newestAlpha).toMatchObject({
      periodTitle: "Sprint 2 – Squad A",
      periodSource: "system",
      sprintName: "Sprint 2",
      teamName: "Squad Alpha",
      locked: false,
      selectedLevelId: null,
      levels: [
        { id: "lvl-1", label: "Gelişmeli", rank: 1 },
        { id: "lvl-2", label: "Güçlü", rank: 2 },
      ],
    });
    expect(newestBeta).toMatchObject({
      periodTitle: "Sprint 2 – Squad B",
      periodSource: "peer_import",
      sprintName: "Sprint 2",
      teamName: "Squad Beta",
      locked: false,
      levels: [],
      selectedLevelId: null,
    });
    expect(oldestBeta).toMatchObject({
      periodTitle: "Sprint 1 – Squad B",
      periodSource: "baseline_inventory",
      sprintName: "Sprint 1",
      teamName: "Squad Beta",
      locked: true,
      selectedLevelId: "lvl-old",
      selectedLevelLabel: "Yeterli",
    });
  });

  it("logs unexpected errors and returns loadFailed", async () => {
    const error = new Error("read failed");
    const deps = makeDeps({
      listPeriods: vi.fn(async () => Promise.reject(error)),
    });

    expect(await loadProgramLevels(deps)).toEqual({
      ok: false,
      message: PROGRAM_LEVEL_MESSAGES.loadFailed,
    });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });

  it("adds level ranges and who entered the level when (DIR-2)", async () => {
    const deps = makeDeps({
      listProgramLevels: vi.fn(async (): Promise<unknown> => [
        { period_id: "per-new-a", level_id: "lvl-2", entered_by: "u1", updated_at: "2026-12-17T09:00:00Z" },
        { period_id: "per-old-b", level_id: "lvl-old", entered_by: "u-unknown", updated_at: "2026-12-10T09:00:00Z" },
      ]),
      listUsersByIds: vi.fn(async (): Promise<unknown> => [{ id: "u1", name: "Elif", surname: "Kaya" }]),
    });
    const result = await loadProgramLevels(deps);
    if (!result.ok) throw new Error(result.message);
    const a = result.data.periods.find((row) => row.periodId === "per-new-a")!;
    expect(a.levels.map((level) => [level.label, level.minScore, level.maxScore])).toEqual([
      ["Gelişmeli", 1, 2.99],
      ["Güçlü", 4, 5],
    ]);
    expect(a.entry).toEqual({ byName: "Elif Kaya", at: "2026-12-17T09:00:00Z" });
    expect(result.data.periods.find((row) => row.periodId === "per-old-b")!.entry).toEqual({
      byName: null,
      at: "2026-12-10T09:00:00Z",
    });
    expect(result.data.periods.find((row) => row.periodId === "per-new-b")!.entry).toBeNull();
  });

  it("still loads when the names cannot be read", async () => {
    const deps = makeDeps({
      listProgramLevels: vi.fn(async (): Promise<unknown> => [
        { period_id: "per-new-a", level_id: "lvl-2", entered_by: "u1", updated_at: "2026-12-17T09:00:00Z" },
      ]),
      listUsersByIds: vi.fn(async () => Promise.reject(new Error("rls"))),
    });
    const result = await loadProgramLevels(deps);
    if (!result.ok) throw new Error(result.message);
    expect(result.data.periods.find((row) => row.periodId === "per-new-a")!.entry?.byName).toBeNull();
  });
});

function makePeriodRow(overrides: Partial<ProgramLevelPeriodRow>): ProgramLevelPeriodRow {
  return {
    periodId: "p1",
    periodTitle: "Demo",
    periodSource: "system",
    sprintName: "Sprint 1",
    teamName: "Ekip A",
    periodStatus: "closed",
    resultStatus: "published",
    displayStatus: "published",
    levels: [],
    selectedLevelId: null,
    selectedLevelLabel: null,
    entry: null,
    locked: true,
    ...overrides,
  };
}

describe("selectProgramLevelRow", () => {
  const rows: ProgramLevelPeriodRow[] = [
    makePeriodRow({ periodId: "p1" }),
    makePeriodRow({
      periodId: "p2",
      levels: [{ id: "l1", label: "Yetkin", rank: 1, minScore: 3, maxScore: 4 }],
    }),
    makePeriodRow({
      periodId: "p3",
      levels: [{ id: "l2", label: "İleri", rank: 2, minScore: 4, maxScore: 5 }],
      selectedLevelId: "l2",
      selectedLevelLabel: "İleri",
    }),
  ];

  it("prefers preferredPeriodId when present", () => {
    expect(selectProgramLevelRow(rows, ["p1", "p2", "p3"], "p1")?.periodId).toBe("p1");
  });

  it("picks a row with a selected level first, then one with defined levels, then first match", () => {
    expect(selectProgramLevelRow(rows, ["p1", "p2", "p3"])?.periodId).toBe("p3");
    expect(selectProgramLevelRow(rows, ["p1", "p2"])?.periodId).toBe("p2");
    expect(selectProgramLevelRow(rows, ["p1"])?.periodId).toBe("p1");
  });

  it("returns null when no period matches", () => {
    expect(selectProgramLevelRow(rows, ["p99"])).toBeNull();
    expect(selectProgramLevelRow(rows, [])).toBeNull();
  });
});

describe("several evaluations of one sprint and squad (Efe, 21 Ara)", () => {
  it("labels the rounds only where a sprint and squad has more than one evaluation", async () => {
    const base = { title: null, source: "system", team_id: 10, status: "closed", result_status: "published" };
    const deps = makeDeps({
      listPeriods: vi.fn(async (): Promise<unknown> => [
        { ...base, id: "r1", sprint_id: 2, starts_at: "2026-11-15T00:00:00Z", round: 1 },
        { ...base, id: "r2", sprint_id: 2, starts_at: "2026-11-20T00:00:00Z", round: 2 },
        { ...base, id: "solo", sprint_id: 1, starts_at: "2026-11-01T00:00:00Z", round: 1 },
      ]),
    });
    const result = await loadProgramLevels(deps);
    if (!result.ok) throw new Error(result.message);
    const labels = new Map(result.data.periods.map((row) => [row.periodId, row.roundLabel]));
    expect(labels.get("r1")).toBe("1. değerlendirme");
    expect(labels.get("r2")).toBe("2. değerlendirme");
    expect(labels.get("solo")).toBeNull();
  });
});
