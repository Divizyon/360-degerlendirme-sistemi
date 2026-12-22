import { describe, expect, it, vi, type Mock } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import { deletePeriod, type DeletePeriodDeps } from "./delete-period";
import { DELETE_MESSAGES } from "./period-messages";

const PERIOD_ID = "00000000-0000-4000-8000-000000000101";

type Deps = Required<DeletePeriodDeps>;
type FakeDeps = { [K in keyof Deps]: Mock<Deps[K]> };

/** Fake deps for an allowed user and a period that exists. */
function fakeDeps(overrides: Partial<FakeDeps> = {}): FakeDeps {
  return {
    authorize: vi.fn<Deps["authorize"]>(async () => ({ ok: true, userId: "user-1" })),
    deleteDraftPeriod: vi.fn<Deps["deleteDraftPeriod"]>(async () => true),
    logError: vi.fn<Deps["logError"]>(),
    ...overrides,
  };
}

function denied(message: string) {
  return vi.fn<Deps["authorize"]>(async () => ({ ok: false, message }));
}

describe("deletePeriod", () => {
  it.each([
    AUTH_MESSAGES.notSignedIn,
    AUTH_MESSAGES.noRole,
    AUTH_MESSAGES.forbidden,
  ])(
    "returns the authorization denial message as-is (%s) and deletes nothing",
    async (message) => {
      const deps = fakeDeps({ authorize: denied(message) });

      const result = await deletePeriod(PERIOD_ID, deps);

      expect(result).toEqual({ ok: false, message });
      expect(deps.deleteDraftPeriod).not.toHaveBeenCalled();
      expect(deps.logError).not.toHaveBeenCalled();
    },
  );

  it("rejects without permission, before validating the id", async () => {
    const deps = fakeDeps({ authorize: denied(AUTH_MESSAGES.forbidden) });

    const result = await deletePeriod("not-a-uuid", deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.deleteDraftPeriod).not.toHaveBeenCalled();
  });

  it.each([["not-a-uuid"], [""], [42], [null]])(
    "answers 'not found' for an id that is not a uuid: %s",
    async (periodId) => {
      const deps = fakeDeps();

      const result = await deletePeriod(periodId, deps);

      expect(result).toEqual({ ok: false, message: DELETE_MESSAGES.notFound });
      expect(deps.deleteDraftPeriod).not.toHaveBeenCalled();
    },
  );

  // Only a draft is deleted (US 1.1.3 AC4, PR #209 review); the status check is in the delete query.
  it("deletes a draft period by id", async () => {
    const deps = fakeDeps();

    const result = await deletePeriod(PERIOD_ID, deps);

    expect(result).toEqual({ ok: true, data: undefined });
    expect(deps.deleteDraftPeriod).toHaveBeenCalledWith(PERIOD_ID);
  });

  it("refuses a period that is missing or no longer a draft (started, closed, published)", async () => {
    const deps = fakeDeps({
      deleteDraftPeriod: vi.fn<Deps["deleteDraftPeriod"]>(async () => false),
    });

    const result = await deletePeriod(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: DELETE_MESSAGES.notFoundOrNotDraft });
    expect(result.ok ? "" : result.message).toContain("Yalnız taslak dönem silinebilir");
    expect(deps.logError).not.toHaveBeenCalled();
  });

  it("hides unexpected delete errors behind a generic message and logs them", async () => {
    const error = new Error("connection refused");
    const deps = fakeDeps({
      deleteDraftPeriod: vi.fn<Deps["deleteDraftPeriod"]>(async () => {
        throw error;
      }),
    });

    const result = await deletePeriod(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: DELETE_MESSAGES.unexpected });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });

  it("hides an error thrown by the permission check", async () => {
    const error = new Error("Could not check permission: timeout");
    const deps = fakeDeps({
      authorize: vi.fn<Deps["authorize"]>(async () => {
        throw error;
      }),
    });

    const result = await deletePeriod(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: DELETE_MESSAGES.unexpected });
    expect(deps.logError).toHaveBeenCalledWith(error);
    expect(deps.deleteDraftPeriod).not.toHaveBeenCalled();
  });
});
