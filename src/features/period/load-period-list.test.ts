import { describe, expect, it, vi, type Mock } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  countParticipation,
  LIST_MESSAGES,
  loadPeriodList,
  pickSelectedIteration,
  toIterationSprints,
  type IterationRow,
  type LoadPeriodListDeps,
  type PeriodRow,
} from "./load-period-list";

type Deps = Required<LoadPeriodListDeps>;
type FakeDeps = {
  [K in Exclude<keyof Deps, "listAssignmentStatuses">]-?: Mock<
    NonNullable<Deps[K]>
  >;
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function periodRow(overrides: Partial<PeriodRow> = {}): PeriodRow {
  return {
    id: "period-1",
    sprintId: 1,
    teamId: 10,
    title: null,
    startsAt: "2026-12-07T06:00:00+00:00",
    endsAt: "2026-12-10T20:59:00+00:00",
    originalEndsAt: "2026-12-10T20:59:00+00:00",
    source: "system",
    status: "draft",
    resultStatus: "pending",
    ...overrides,
  };
}

const ITERATIONS: IterationRow[] = [
  { id: 1, name: "Bahar 2026 Dönemi", startsOn: "2026-03-01", endsOn: "2026-06-30" },
  { id: 2, name: "Güz 2026 Dönemi", startsOn: "2026-09-01", endsOn: "2026-12-31" },
];

/** Fake deps for a signed-in user who may read periods. */
function fakeDeps(overrides: Partial<FakeDeps> = {}): FakeDeps {
  return {
    authorize: vi.fn<Deps["authorize"]>(async () => ({
      ok: true,
      userId: "sample-user",
    })),
    canUpdatePeriods: vi.fn<Deps["canUpdatePeriods"]>(async () => true),
    // No semesters: the list is not scoped to one (the iteration tests below add some).
    listIterations: vi.fn<Deps["listIterations"]>(async () => []),
    listPeriods: vi.fn<Deps["listPeriods"]>(async () => [
      periodRow({ id: "old", sprintId: 1, teamId: 10, startsAt: "2026-10-05T06:00:00+00:00", status: "closed", resultStatus: "published" }),
      periodRow({ id: "new", sprintId: 2, teamId: 11, startsAt: "2026-12-07T06:00:00+00:00", status: "active" }),
      periodRow({ id: "imported", sprintId: null, teamId: null, title: "2025 envanteri", startsAt: "2025-06-01T06:00:00+00:00", status: "closed", resultStatus: "approved" }),
      periodRow({ id: "unknown-ids", sprintId: 99, teamId: 98, startsAt: "2026-11-02T06:00:00+00:00", status: "closed" }),
    ]),
    listSprints: vi.fn<Deps["listSprints"]>(async () => [
      { id: 1, name: "Sprint 1", startsOn: "2026-10-05" },
      { id: 2, name: "Sprint 2", startsOn: "2026-12-07" },
    ]),
    listTeams: vi.fn<Deps["listTeams"]>(async () => [
      { id: 11, name: "Çınar" },
      { id: 10, name: "Ceviz" },
    ]),
    logError: vi.fn<Deps["logError"]>(),
    ...overrides,
  };
}

describe("loadPeriodList", () => {
  it.each([
    AUTH_MESSAGES.notSignedIn,
    AUTH_MESSAGES.noRole,
    AUTH_MESSAGES.forbidden,
  ])(
    "returns the authorization denial message as-is (%s) and reads nothing",
    async (message) => {
      const deps = fakeDeps({
        authorize: vi.fn<Deps["authorize"]>(async () => ({ ok: false, message })),
      });

      const result = await loadPeriodList({}, deps);

      expect(result).toEqual({ ok: false, message });
      expect(deps.canUpdatePeriods).not.toHaveBeenCalled();
      expect(deps.listPeriods).not.toHaveBeenCalled();
      expect(deps.listSprints).not.toHaveBeenCalled();
      expect(deps.listTeams).not.toHaveBeenCalled();
      expect(deps.logError).not.toHaveBeenCalled();
    },
  );

  it("hides unexpected errors thrown by authorize behind a generic message and logs them", async () => {
    const error = new Error("auth down");
    const deps = fakeDeps({
      authorize: vi.fn<Deps["authorize"]>(async () => {
        throw error;
      }),
    });

    const result = await loadPeriodList({}, deps);

    expect(result).toEqual({ ok: false, message: LIST_MESSAGES.unexpected });
    expect(deps.listPeriods).not.toHaveBeenCalled();
    expect(deps.listSprints).not.toHaveBeenCalled();
    expect(deps.listTeams).not.toHaveBeenCalled();
    expect(deps.logError).toHaveBeenCalledWith(error);
  });

  it("passes known team and status filters to the database; the sprint filter is kept for the view (026)", async () => {
    const deps = fakeDeps();
    const filters = { sprintId: 2, teamId: 11, status: "active" as const };

    const result = await loadPeriodList(filters, deps);

    // The cards need every sprint of the iteration, so the sprint is filtered in the view.
    expect(deps.listPeriods).toHaveBeenCalledWith({ teamId: 11, status: "active" });
    expect(result).toMatchObject({ ok: true, data: { appliedFilters: filters } });
  });

  it("ignores sprint and team filter ids that are not in the option lists", async () => {
    const deps = fakeDeps();

    const partial = await loadPeriodList(
      { sprintId: 999, teamId: 11, status: "active" },
      deps,
    );
    expect(deps.listPeriods).toHaveBeenLastCalledWith({
      teamId: 11,
      status: "active",
    });
    expect(partial).toMatchObject({
      ok: true,
      data: { appliedFilters: { teamId: 11, status: "active" } },
    });

    const none = await loadPeriodList({ sprintId: 999, teamId: 888 }, deps);
    expect(deps.listPeriods).toHaveBeenLastCalledWith({});
    expect(none).toMatchObject({
      ok: true,
      data: { appliedFilters: {} },
    });
  });

  it("reads iterations, sprints and teams in parallel, then the periods of the selected iteration", async () => {
    const iterations = deferred<IterationRow[]>();
    const listsStarted = deferred<void>();
    const deps = fakeDeps({
      listIterations: vi.fn<Deps["listIterations"]>(() => {
        listsStarted.resolve();
        return iterations.promise;
      }),
    });

    const pending = loadPeriodList({ status: "active" }, deps, new Date("2026-12-15T10:00:00Z"));
    await listsStarted.promise;

    // The three option lists are in flight together; periods wait for the iteration.
    expect(deps.listSprints).toHaveBeenCalledTimes(1);
    expect(deps.listTeams).toHaveBeenCalledTimes(1);
    expect(deps.listPeriods).not.toHaveBeenCalled();

    iterations.resolve(ITERATIONS);
    const result = await pending;
    expect(deps.listPeriods).toHaveBeenCalledWith({ status: "active", iterationId: 2 });
    expect(result.ok).toBe(true);
  });

  it.each([
    {
      filters: { sprintId: 999, status: "active" as const },
      expected: { status: "active" as const },
    },
    {
      filters: { teamId: 888 },
      expected: {},
    },
    {
      filters: { sprintId: 999, teamId: 11, status: "active" as const },
      expected: { teamId: 11, status: "active" as const },
    },
  ])(
    "waits for sprint/team lists and cleans filters before calling listPeriods: %j",
    async ({ filters, expected }) => {
      const sprints = deferred<Awaited<ReturnType<Deps["listSprints"]>>>();
      const teams = deferred<Awaited<ReturnType<Deps["listTeams"]>>>();
      const listsStarted = deferred<void>();
      const deps = fakeDeps({
        listSprints: vi.fn<Deps["listSprints"]>(() => {
          listsStarted.resolve();
          return sprints.promise;
        }),
        listTeams: vi.fn<Deps["listTeams"]>(() => teams.promise),
      });

      const pending = loadPeriodList(filters, deps);
      await listsStarted.promise;

      expect(deps.listPeriods).not.toHaveBeenCalled();

      sprints.resolve([{ id: 1, name: "Sprint 1", startsOn: "2026-10-05" }]);
      teams.resolve([{ id: 11, name: "Çınar" }]);

      const result = await pending;
      expect(deps.listPeriods).toHaveBeenCalledWith(expected);
      expect(result).toMatchObject({
        ok: true,
        data: { appliedFilters: expected },
      });
    },
  );

  it("returns periods newest first with names and screen statuses", async () => {
    const result = await loadPeriodList({}, fakeDeps());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.periods).toEqual([
      {
        id: "new",
        sprintId: 2,
        sprintName: "Sprint 2",
        teamName: "Çınar",
        teamId: 11,
        startsAt: "2026-12-07T06:00:00+00:00",
        endsAt: "2026-12-10T20:59:00+00:00",
        originalEndsAt: "2026-12-10T20:59:00+00:00",
        source: "system",
        status: "active",
        round: 1,
      },
      {
        id: "unknown-ids",
        sprintId: 99,
        sprintName: "—",
        teamName: "—",
        teamId: 98,
        startsAt: "2026-11-02T06:00:00+00:00",
        endsAt: "2026-12-10T20:59:00+00:00",
        originalEndsAt: "2026-12-10T20:59:00+00:00",
        source: "system",
        status: "closed",
        round: 1,
      },
      {
        id: "old",
        sprintId: 1,
        sprintName: "Sprint 1",
        teamName: "Ceviz",
        teamId: 10,
        startsAt: "2026-10-05T06:00:00+00:00",
        endsAt: "2026-12-10T20:59:00+00:00",
        originalEndsAt: "2026-12-10T20:59:00+00:00",
        source: "system",
        status: "published",
        round: 1,
      },
      {
        id: "imported",
        sprintId: null,
        sprintName: "2025 envanteri",
        teamName: "—",
        teamId: null,
        startsAt: "2025-06-01T06:00:00+00:00",
        endsAt: "2026-12-10T20:59:00+00:00",
        originalEndsAt: "2026-12-10T20:59:00+00:00",
        source: "system",
        status: "approved",
        round: 1,
      },
    ]);
  });

  it("shows title in the Sprint column only when sprintId is null and title is non-empty", async () => {
    const deps = fakeDeps({
      listPeriods: vi.fn<Deps["listPeriods"]>(async () => [
        periodRow({
          id: "imported-with-title",
          sprintId: null,
          teamId: null,
          title: "2025 envanteri",
          startsAt: "2026-04-01T06:00:00+00:00",
        }),
        periodRow({
          id: "imported-blank-title",
          sprintId: null,
          teamId: null,
          title: "   ",
          startsAt: "2026-03-01T06:00:00+00:00",
        }),
        periodRow({
          id: "imported-no-title",
          sprintId: null,
          teamId: null,
          title: null,
          startsAt: "2026-02-01T06:00:00+00:00",
        }),
        periodRow({
          id: "sprint-known-with-title",
          sprintId: 1,
          teamId: 10,
          title: "Eski başlık",
          startsAt: "2026-01-15T06:00:00+00:00",
        }),
        periodRow({
          id: "sprint-unknown-with-title",
          sprintId: 99,
          teamId: 10,
          title: "Eski başlık",
          startsAt: "2026-01-01T06:00:00+00:00",
        }),
      ]),
    });

    const result = await loadPeriodList({}, deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.data.periods.map(({ id, sprintName, teamName }) => ({
        id,
        sprintName,
        teamName,
      })),
    ).toEqual([
      { id: "imported-with-title", sprintName: "2025 envanteri", teamName: "—" },
      { id: "imported-blank-title", sprintName: "—", teamName: "—" },
      { id: "imported-no-title", sprintName: "—", teamName: "—" },
      { id: "sprint-known-with-title", sprintName: "Sprint 1", teamName: "Ceviz" },
      { id: "sprint-unknown-with-title", sprintName: "—", teamName: "Ceviz" },
    ]);
  });

  it("returns sorted sprint and team options for the filters", async () => {
    const result = await loadPeriodList({}, fakeDeps());

    expect(result).toMatchObject({
      ok: true,
      data: {
        sprints: [
          { id: "2", name: "Sprint 2" },
          { id: "1", name: "Sprint 1" },
        ],
        teams: [
          { id: "10", name: "Ceviz" },
          { id: "11", name: "Çınar" },
        ],
      },
    });
  });

  it("returns an empty list as it is (the page shows its own message)", async () => {
    const result = await loadPeriodList(
      {},
      fakeDeps({ listPeriods: vi.fn<Deps["listPeriods"]>(async () => []) }),
    );

    expect(result).toMatchObject({ ok: true, data: { periods: [] } });
  });

  it("hides unexpected errors behind a generic message and logs them", async () => {
    const error = new Error("relation does not exist");
    const deps = fakeDeps({
      listPeriods: vi.fn<Deps["listPeriods"]>(async () => {
        throw error;
      }),
    });

    const result = await loadPeriodList({}, deps);

    expect(result).toEqual({ ok: false, message: LIST_MESSAGES.unexpected });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });

  it("shows a bad status combination as unknown, logs it, and keeps the rest of the list", async () => {
    const deps = fakeDeps({
      listPeriods: vi.fn<Deps["listPeriods"]>(async () => [
        periodRow({ id: "ok", startsAt: "2026-12-07T06:00:00+00:00", status: "active" }),
        periodRow({
          id: "bad",
          startsAt: "2026-11-01T06:00:00+00:00",
          status: "draft",
          resultStatus: "published",
        }),
      ]),
    });

    const result = await loadPeriodList({}, deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.periods.map(({ id, status }) => ({ id, status }))).toEqual([
      { id: "ok", status: "active" },
      { id: "bad", status: "unknown" },
    ]);
    expect(deps.logError).toHaveBeenCalledTimes(1);
    const logged = (deps.logError as Mock).mock.calls[0][0] as Error;
    expect(logged.message).toContain("bad");
    expect(logged.message).toContain("status=draft");
    expect(logged.message).toContain("result_status=published");
  });

  it.each([
    { status: "active", resultStatus: "approved" },
    { status: "archived", resultStatus: "pending" },
    { status: "closed", resultStatus: "rejected" },
  ])(
    "shows $status + $resultStatus as unknown without failing the list",
    async ({ status, resultStatus }) => {
      const deps = fakeDeps({
        listPeriods: vi.fn<Deps["listPeriods"]>(async () => [
          periodRow({ status, resultStatus }),
        ]),
      });

      const result = await loadPeriodList({}, deps);

      expect(result).toMatchObject({ ok: true, data: { periods: [{ status: "unknown" }] } });
      expect(deps.logError).toHaveBeenCalledTimes(1);
    },
  );

  it("forwards canUpdatePeriods and distinct originalEndsAt values for extension rules", async () => {
    const deps = fakeDeps({
      canUpdatePeriods: vi.fn<Deps["canUpdatePeriods"]>(async () => false),
      listPeriods: vi.fn<Deps["listPeriods"]>(async () => [
        periodRow({
          id: "extended",
          status: "active",
          endsAt: "2026-12-14T20:59:00+00:00",
          originalEndsAt: "2026-12-11T20:59:00+00:00",
        }),
      ]),
    });

    const result = await loadPeriodList({}, deps);

    expect(result).toMatchObject({
      ok: true,
      data: {
        canUpdatePeriods: false,
        periods: [
          {
            id: "extended",
            endsAt: "2026-12-14T20:59:00+00:00",
            originalEndsAt: "2026-12-11T20:59:00+00:00",
          },
        ],
      },
    });
  });
});

describe("loadPeriodList close permission (US 1.4.3)", () => {
  it("tells the list whether the person may close active periods", async () => {
    // One periods:update check feeds both buttons: "Uzat" (US 1.4.2) and "Dönemi kapat" (US 1.4.3).
    expect(await loadPeriodList({}, fakeDeps())).toMatchObject({
      ok: true,
      data: { canUpdatePeriods: true, canClosePeriods: true },
    });

    const noUpdate = fakeDeps({ canUpdatePeriods: vi.fn<Deps["canUpdatePeriods"]>(async () => false) });
    expect(await loadPeriodList({}, noUpdate)).toMatchObject({
      ok: true,
      data: { canUpdatePeriods: false, canClosePeriods: false },
    });
    expect(noUpdate.canUpdatePeriods).toHaveBeenCalledTimes(1);
  });

  it("does not check the close permission when reading is denied", async () => {
    const deps = fakeDeps({
      authorize: vi.fn<Deps["authorize"]>(async () => ({ ok: false, message: AUTH_MESSAGES.forbidden })),
    });

    expect((await loadPeriodList({}, deps)).ok).toBe(false);
    expect(deps.canUpdatePeriods).not.toHaveBeenCalled();
  });

  it("shows the generic message when the permission check fails", async () => {
    const error = new Error("rpc down");
    const deps = fakeDeps({ canUpdatePeriods: vi.fn<Deps["canUpdatePeriods"]>(async () => Promise.reject(error)) });

    expect(await loadPeriodList({}, deps)).toEqual({ ok: false, message: LIST_MESSAGES.unexpected });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });
});

describe("countParticipation", () => {
  it("counts assigned and completed tasks per period", () => {
    expect(
      countParticipation([
        { periodId: "a", status: "completed" },
        { periodId: "a", status: "pending" },
        { periodId: "b", status: "draft" },
      ]),
    ).toEqual({ a: { assigned: 2, completed: 1 }, b: { assigned: 1, completed: 0 } });
  });

  it("counts per raterType and tracks distinct participant ids when loaded", () => {
    const result = countParticipation([
      { periodId: "a", status: "completed", raterType: "self", raterId: "u1", rateeId: "u1" },
      { periodId: "a", status: "pending", raterType: "teammate", raterId: "u2", rateeId: "u1" },
      { periodId: "a", status: "completed", raterType: "mentor", raterId: "m1", rateeId: "u2" },
      { periodId: "a", status: "pending", raterType: "member_to_mentor", raterId: "u3", rateeId: "m1" },
      { periodId: "a", status: "completed", raterType: "program_team", raterId: "pt1", rateeId: "u1" },
    ]);

    expect(result.a?.assigned).toBe(5);
    expect(result.a?.completed).toBe(3);
    expect(result.a?.byRaterType).toEqual({
      self: { assigned: 1, completed: 1 },
      teammate: { assigned: 1, completed: 0 },
      mentor: { assigned: 1, completed: 1 },
      member_to_mentor: { assigned: 1, completed: 0 },
      program_team: { assigned: 1, completed: 1 },
    });
    expect(result.a?.participantIds?.sort()).toEqual(["u1", "u2", "u3"]);
  });

  it("counts the prototype types too, and member_to_* raters as participants (026 EK 2)", () => {
    const result = countParticipation([
      { periodId: "a", status: "completed", raterType: "progress_survey", raterId: "u1", rateeId: "u1" },
      { periodId: "a", status: "pending", raterType: "lead", raterId: "l1", rateeId: "u2" },
      { periodId: "a", status: "completed", raterType: "member_to_lead", raterId: "u3", rateeId: "l1" },
      { periodId: "a", status: "pending", raterType: "member_to_technical_lead", raterId: "u4", rateeId: "t1" },
    ]);

    expect(result.a?.byRaterType).toEqual({
      progress_survey: { assigned: 1, completed: 1 },
      lead: { assigned: 1, completed: 0 },
      member_to_lead: { assigned: 1, completed: 1 },
      member_to_technical_lead: { assigned: 1, completed: 0 },
    });
    expect(result.a?.participantIds?.sort()).toEqual(["u1", "u2", "u3", "u4"]);
  });
});

describe("pickSelectedIteration & toIterationSprints (EK 2 & EK 3)", () => {
  it("picks requested iteration when valid, otherwise the iteration covering today, otherwise latest started", () => {
    const insideFall = new Date("2026-12-15T10:00:00Z");
    const afterAll = new Date("2027-02-01T10:00:00Z");

    expect(pickSelectedIteration(ITERATIONS, 1, insideFall)?.id).toBe(1);
    expect(pickSelectedIteration(ITERATIONS, 999, insideFall)?.id).toBe(2);
    expect(pickSelectedIteration(ITERATIONS, undefined, insideFall)?.id).toBe(2);
    expect(pickSelectedIteration(ITERATIONS, undefined, afterAll)?.id).toBe(2);
    expect(pickSelectedIteration([], undefined, insideFall)).toBeNull();
  });

  it("sorts iteration sprints oldest-first (sprint picker order)", () => {
    const sprints = toIterationSprints([
      { id: 30, name: "Sprint 3", startsOn: "2026-11-01", endsOn: "2026-11-14" },
      { id: 10, name: "Sprint 1", startsOn: "2026-09-01", endsOn: "2026-09-14" },
      { id: 20, name: "Sprint 2", startsOn: "2026-10-01", endsOn: "2026-10-14" },
    ]);

    expect(sprints.map((s) => s.name)).toEqual(["Sprint 1", "Sprint 2", "Sprint 3"]);
  });

  it("scopes sprints and listPeriods to the selected iteration", async () => {
    const listPeriods = vi.fn<Deps["listPeriods"]>(async () => []);
    const result = await loadPeriodList(
      {},
      fakeDeps({
        listPeriods,
        listSprints: vi.fn<Deps["listSprints"]>(async () => [
          { id: 1, name: "Bahar Sprint 1", startsOn: "2026-03-01", iterationId: 1 },
          { id: 2, name: "Güz Sprint 1", startsOn: "2026-09-01", iterationId: 2 },
          { id: 3, name: "Program İzleme", startsOn: "2026-10-01", iterationId: 2 },
        ]),
        listIterations: vi.fn<Deps["listIterations"]>(async () => ITERATIONS),
      }),
      new Date("2026-12-15T10:00:00Z"),
    );

    expect(listPeriods).toHaveBeenCalledWith({ iterationId: 2 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.selectedIterationId).toBe(2);
    expect(result.data.iterations?.map((i) => i.name)).toEqual([
      "Güz 2026 Dönemi",
      "Bahar 2026 Dönemi",
    ]);
    expect(result.data.iterationSprints.map((s) => s.name)).toEqual(["Güz Sprint 1", "Program İzleme"]);
  });
});
