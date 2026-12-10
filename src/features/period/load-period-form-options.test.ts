import { describe, expect, it, vi, type Mock } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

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
    authorize: vi.fn<Deps["authorize"]>(async () => ({
      ok: true,
      userId: "sample-user",
    })),
    listSprints: vi.fn<Deps["listSprints"]>(async () => [
      { id: 1, name: "Sprint 1", startsOn: "2026-10-05", endsOn: "2026-10-18" },
      { id: 3, name: "Sprint 3", startsOn: "2026-11-30", endsOn: "2026-12-13" },
      { id: 9, name: "Sprint taslak", startsOn: null, endsOn: null },
      { id: 2, name: "Sprint 2", startsOn: "2026-11-02", endsOn: "2026-11-15" },
    ]),
    listTeams: vi.fn<Deps["listTeams"]>(async () => [
      { id: 20, name: "Zeta" },
      { id: 11, name: "Çınar" },
      { id: 12, name: "Ceviz" },
      { id: 10, name: "Defne" },
    ]),
    listTeamMemberCounts: vi.fn<Deps["listTeamMemberCounts"]>(async () => ({
      12: 2,
      11: 5,
    })),
    logError: vi.fn<Deps["logError"]>(),
    ...overrides,
  };
}

describe("loadPeriodFormOptions", () => {
  it.each([
    AUTH_MESSAGES.notSignedIn,
    AUTH_MESSAGES.noRole,
    AUTH_MESSAGES.forbidden,
  ])(
    "returns the authorization denial message as-is (%s) and reads no list",
    async (message) => {
      const deps = fakeDeps({
        authorize: vi.fn<Deps["authorize"]>(async () => ({ ok: false, message })),
      });

      const result = await loadPeriodFormOptions(deps);

      expect(result).toEqual({ ok: false, message });
      expect(deps.listSprints).not.toHaveBeenCalled();
      expect(deps.listTeams).not.toHaveBeenCalled();
      expect(deps.logError).not.toHaveBeenCalled();
    },
  );

  it("returns both lists with ids as text, sorted", async () => {
    const result = await loadPeriodFormOptions(fakeDeps());

    expect(result).toEqual({
      ok: true,
      data: {
        // Newest start date first, no start date last, carrying endsOn for default end date.
        sprints: [
          { id: "3", name: "Sprint 3", endsOn: "2026-12-13" },
          { id: "2", name: "Sprint 2", endsOn: "2026-11-15" },
          { id: "1", name: "Sprint 1", endsOn: "2026-10-18" },
          { id: "9", name: "Sprint taslak", endsOn: null },
        ],
        // Turkish alphabet: C < Ç < D.
        teams: [
          { id: "12", name: "Ceviz", memberCount: 2 },
          { id: "11", name: "Çınar", memberCount: 5 },
          { id: "10", name: "Defne", memberCount: 0 },
          { id: "20", name: "Zeta", memberCount: 0 },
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

  it("hides unexpected errors thrown by authorize behind a generic message and logs them", async () => {
    const error = new Error("rpc failed");
    const deps = fakeDeps({
      authorize: vi.fn<Deps["authorize"]>(async () => {
        throw error;
      }),
    });

    const result = await loadPeriodFormOptions(deps);

    expect(result).toEqual({ ok: false, message: OPTIONS_MESSAGES.unexpected });
    expect(deps.listSprints).not.toHaveBeenCalled();
    expect(deps.listTeams).not.toHaveBeenCalled();
    expect(deps.logError).toHaveBeenCalledWith(error);
  });
});
