import { describe, expect, it, vi, type Mock } from "vitest";

import {
  createPeriod,
  MESSAGES,
  type CreatePeriodDeps,
} from "./create-period";

// Fixed "now": 5 December 2026, 12:00 Turkey time.
const NOW = new Date("2026-12-05T09:00:00Z");
const USER_ID = "00000000-0000-4000-8000-000000000001";

const validInput = {
  sprintId: "12",
  teamId: "34",
  startsAt: "2026-12-07T09:00",
  endsAt: "2026-12-10T23:59",
};

function uniqueViolation() {
  return Object.assign(new Error("duplicate key value"), { code: "23505" });
}

type Deps = Required<CreatePeriodDeps>;
type FakeDeps = {
  getUserId: Mock<Deps["getUserId"]>;
  canCreatePeriod: Mock<Deps["canCreatePeriod"]>;
  findOpenPeriod: Mock<Deps["findOpenPeriod"]>;
  insertPeriod: Mock<Deps["insertPeriod"]>;
  now: Deps["now"];
  logError: Mock<Deps["logError"]>;
};

/** Fake deps for a signed-in user with permission and no open period. */
function fakeDeps(overrides: Partial<FakeDeps> = {}): FakeDeps {
  return {
    getUserId: vi.fn<Deps["getUserId"]>(async () => USER_ID),
    canCreatePeriod: vi.fn<Deps["canCreatePeriod"]>(async () => true),
    findOpenPeriod: vi.fn<Deps["findOpenPeriod"]>(async () => null),
    insertPeriod: vi.fn<Deps["insertPeriod"]>(async () => ({
      id: "new-period-id",
    })),
    now: () => NOW,
    logError: vi.fn<Deps["logError"]>(),
    ...overrides,
  };
}

describe("createPeriod", () => {
  it("rejects when nobody is signed in and touches nothing else", async () => {
    const deps = fakeDeps({ getUserId: vi.fn<Deps["getUserId"]>(async () => null) });

    const result = await createPeriod(validInput, deps);

    expect(result).toEqual({ ok: false, message: MESSAGES.notSignedIn });
    expect(deps.canCreatePeriod).not.toHaveBeenCalled();
    expect(deps.findOpenPeriod).not.toHaveBeenCalled();
    expect(deps.insertPeriod).not.toHaveBeenCalled();
  });

  it("rejects without permission and touches no period data", async () => {
    const deps = fakeDeps({ canCreatePeriod: vi.fn<Deps["canCreatePeriod"]>(async () => false) });

    const result = await createPeriod(validInput, deps);

    expect(result).toEqual({ ok: false, message: MESSAGES.forbidden });
    expect(deps.findOpenPeriod).not.toHaveBeenCalled();
    expect(deps.insertPeriod).not.toHaveBeenCalled();
  });

  it("checks session and permission before validating the input", async () => {
    const deps = fakeDeps({ canCreatePeriod: vi.fn<Deps["canCreatePeriod"]>(async () => false) });

    const result = await createPeriod({}, deps);

    expect(result).toEqual({ ok: false, message: MESSAGES.forbidden });
  });

  it("returns field errors for an invalid form", async () => {
    const deps = fakeDeps();

    const result = await createPeriod(
      { ...validInput, sprintId: "", endsAt: "2026-12-06T09:00" },
      deps,
    );

    expect(result).toEqual({
      ok: false,
      message: MESSAGES.invalidForm,
      fieldErrors: {
        sprintId: ["Sprint seçimi zorunludur."],
        endsAt: ["Bitiş, başlangıçtan sonra olmalıdır."],
      },
    });
    expect(deps.findOpenPeriod).not.toHaveBeenCalled();
    expect(deps.insertPeriod).not.toHaveBeenCalled();
  });

  it("rejects sprint and team ids that are not positive whole numbers", async () => {
    const deps = fakeDeps();

    const result = await createPeriod(
      { ...validInput, sprintId: "sample-sprint-1", teamId: "0" },
      deps,
    );

    expect(result).toEqual({
      ok: false,
      message: MESSAGES.invalidForm,
      fieldErrors: {
        sprintId: ["Geçerli bir sprint seçin."],
        teamId: ["Geçerli bir ekip seçin."],
      },
    });
    expect(deps.findOpenPeriod).not.toHaveBeenCalled();
    expect(deps.insertPeriod).not.toHaveBeenCalled();
  });

  it("uses the injected now for the past end date rule", async () => {
    const deps = fakeDeps();

    const result = await createPeriod(
      { ...validInput, startsAt: "2026-12-01T09:00", endsAt: "2026-12-05T11:59" },
      deps,
    );

    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { endsAt: ["Bitiş tarihi geçmişte olamaz."] },
    });
  });

  it("rejects when the sprint and team already have a draft or active period", async () => {
    const deps = fakeDeps({
      findOpenPeriod: vi.fn<Deps["findOpenPeriod"]>(async () => ({ id: "existing-period-id" })),
    });

    const result = await createPeriod(validInput, deps);

    expect(result).toEqual({
      ok: false,
      message: MESSAGES.conflict,
      existingPeriodId: "existing-period-id",
    });
    expect(deps.findOpenPeriod).toHaveBeenCalledWith(12, 34);
    expect(deps.insertPeriod).not.toHaveBeenCalled();
  });

  it("saves the period and returns its id", async () => {
    const deps = fakeDeps();

    const result = await createPeriod(validInput, deps);

    expect(result).toEqual({ ok: true, data: { id: "new-period-id" } });
    expect(deps.insertPeriod).toHaveBeenCalledTimes(1);
    // Turkey time (UTC+3) is stored as UTC; ids are numbers; no status.
    expect(deps.insertPeriod.mock.calls[0][0]).toStrictEqual({
      sprint_id: 12,
      team_id: 34,
      starts_at: "2026-12-07T06:00:00.000Z",
      ends_at: "2026-12-10T20:59:00.000Z",
      created_by: USER_ID,
    });
  });

  it("saves trimmed sprint and team ids as numbers", async () => {
    const deps = fakeDeps();

    await createPeriod({ ...validInput, sprintId: "  12 ", teamId: " 34" }, deps);

    expect(deps.findOpenPeriod).toHaveBeenCalledWith(12, 34);
    expect(deps.insertPeriod.mock.calls[0][0]).toMatchObject({ sprint_id: 12, team_id: 34 });
  });

  it("returns the conflict message when a parallel insert wins (23505)", async () => {
    const findOpenPeriod = vi
      .fn<Deps["findOpenPeriod"]>()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "parallel-period-id" });
    const deps = fakeDeps({
      findOpenPeriod,
      insertPeriod: vi.fn<Deps["insertPeriod"]>(async () => {
        throw uniqueViolation();
      }),
    });

    const result = await createPeriod(validInput, deps);

    expect(result).toEqual({
      ok: false,
      message: MESSAGES.conflict,
      existingPeriodId: "parallel-period-id",
    });
    expect(findOpenPeriod).toHaveBeenCalledTimes(2);
    expect(findOpenPeriod).toHaveBeenNthCalledWith(2, 12, 34);
    expect(deps.logError).not.toHaveBeenCalled();
  });

  it("still returns the conflict message if the id cannot be looked up after 23505", async () => {
    const findOpenPeriod = vi
      .fn<Deps["findOpenPeriod"]>()
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error("connection lost"));
    const deps = fakeDeps({
      findOpenPeriod,
      insertPeriod: vi.fn<Deps["insertPeriod"]>(async () => {
        throw uniqueViolation();
      }),
    });

    const result = await createPeriod(validInput, deps);

    expect(result).toEqual({ ok: false, message: MESSAGES.conflict });
  });

  it("hides unexpected insert errors behind a generic message and logs them", async () => {
    const error = Object.assign(new Error("relation does not exist"), {
      code: "42P01",
    });
    const deps = fakeDeps({
      insertPeriod: vi.fn<Deps["insertPeriod"]>(async () => {
        throw error;
      }),
    });

    const result = await createPeriod(validInput, deps);

    expect(result).toEqual({ ok: false, message: MESSAGES.unexpected });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });

  it("hides unexpected errors from the session or permission check", async () => {
    const sessionDeps = fakeDeps({
      getUserId: vi.fn<Deps["getUserId"]>(async () => {
        throw new Error("auth down");
      }),
    });
    const permissionDeps = fakeDeps({
      canCreatePeriod: vi.fn<Deps["canCreatePeriod"]>(async () => {
        throw new Error("rpc failed");
      }),
    });

    expect(await createPeriod(validInput, sessionDeps)).toEqual({
      ok: false,
      message: MESSAGES.unexpected,
    });
    expect(await createPeriod(validInput, permissionDeps)).toEqual({
      ok: false,
      message: MESSAGES.unexpected,
    });
    expect(permissionDeps.insertPeriod).not.toHaveBeenCalled();
  });
});
