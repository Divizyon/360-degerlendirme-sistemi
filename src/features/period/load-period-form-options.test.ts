import { describe, expect, it, vi, type Mock } from "vitest";

import {
  loadPeriodFormOptions,
  OPTIONS_MESSAGES,
  type LoadPeriodFormOptionsDeps,
} from "./load-period-form-options";

type Deps = Required<LoadPeriodFormOptionsDeps>;
type FakeDeps = { [K in keyof Deps]: Mock<Deps[K]> };

/** Fake deps for a signed-in user with permission and a few sample rows. */
function fakeDeps(overrides: Partial<FakeDeps> = {}): FakeDeps {
  return {
    getUserId: vi.fn<Deps["getUserId"]>(async () => "sample-user"),
    canCreatePeriod: vi.fn<Deps["canCreatePeriod"]>(async () => true),
    listSprints: vi.fn<Deps["listSprints"]>(async () => [
      { id: 1, name: "Sprint 1", startsOn: "2026-10-05" },
      { id: 3, name: "Sprint 3", startsOn: "2026-11-30" },
      { id: 9, name: "Sprint taslak", startsOn: null },
      { id: 2, name: "Sprint 2", startsOn: "2026-11-02" },
    ]),
    listTeams: vi.fn<Deps["listTeams"]>(async () => [
      { id: 20, name: "Zeta" },
      { id: 11, name: "Çınar" },
      { id: 12, name: "Ceviz" },
      { id: 10, name: "Defne" },
    ]),
    logError: vi.fn<Deps["logError"]>(),
    ...overrides,
  };
}

describe("loadPeriodFormOptions", () => {
  it("rejects when nobody is signed in and reads no list", async () => {
    const deps = fakeDeps({
      getUserId: vi.fn<Deps["getUserId"]>(async () => null),
    });

    const result = await loadPeriodFormOptions(deps);

    expect(result).toEqual({ ok: false, message: OPTIONS_MESSAGES.notSignedIn });
    expect(deps.canCreatePeriod).not.toHaveBeenCalled();
    expect(deps.listSprints).not.toHaveBeenCalled();
    expect(deps.listTeams).not.toHaveBeenCalled();
  });

  it("rejects without permission and reads no list", async () => {
    const deps = fakeDeps({
      canCreatePeriod: vi.fn<Deps["canCreatePeriod"]>(async () => false),
    });

    const result = await loadPeriodFormOptions(deps);

    expect(result).toEqual({ ok: false, message: OPTIONS_MESSAGES.forbidden });
    expect(deps.listSprints).not.toHaveBeenCalled();
    expect(deps.listTeams).not.toHaveBeenCalled();
  });

  it("returns both lists with ids as text, sorted", async () => {
    const result = await loadPeriodFormOptions(fakeDeps());

    expect(result).toEqual({
      ok: true,
      data: {
        // Newest start date first, no start date last.
        sprints: [
          { id: "3", name: "Sprint 3" },
          { id: "2", name: "Sprint 2" },
          { id: "1", name: "Sprint 1" },
          { id: "9", name: "Sprint taslak" },
        ],
        // Turkish alphabet: C < Ç < D.
        teams: [
          { id: "12", name: "Ceviz" },
          { id: "11", name: "Çınar" },
          { id: "10", name: "Defne" },
          { id: "20", name: "Zeta" },
        ],
      },
    });
  });

  it("returns empty lists as they are (the page shows its own message)", async () => {
    const result = await loadPeriodFormOptions(
      fakeDeps({
        listSprints: vi.fn<Deps["listSprints"]>(async () => []),
        listTeams: vi.fn<Deps["listTeams"]>(async () => []),
      }),
    );

    expect(result).toEqual({ ok: true, data: { sprints: [], teams: [] } });
  });

  it("hides unexpected errors behind a generic message and logs them", async () => {
    const error = new Error("relation does not exist");
    const deps = fakeDeps({
      listTeams: vi.fn<Deps["listTeams"]>(async () => {
        throw error;
      }),
    });

    const result = await loadPeriodFormOptions(deps);

    expect(result).toEqual({ ok: false, message: OPTIONS_MESSAGES.unexpected });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });

  it("hides errors from the session or permission check too", async () => {
    const deps = fakeDeps({
      canCreatePeriod: vi.fn<Deps["canCreatePeriod"]>(async () => {
        throw new Error("rpc failed");
      }),
    });

    const result = await loadPeriodFormOptions(deps);

    expect(result).toEqual({ ok: false, message: OPTIONS_MESSAGES.unexpected });
    expect(deps.listSprints).not.toHaveBeenCalled();
    expect(deps.logError).toHaveBeenCalledTimes(1);
  });
});
