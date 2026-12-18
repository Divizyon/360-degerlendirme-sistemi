import { describe, expect, it } from "vitest";

import { getScopeAvailability, hasPeriodScope, isKnownScopeDbError, mapScopeDbError, PERIOD_SCOPE_MESSAGES } from "./rules";

const dbError = (code: string) => Object.assign(new Error("secret database text"), { code });

describe("hasPeriodScope", () => {
  it("is true only for system periods with a team", () => {
    expect(hasPeriodScope({ source: "system", teamId: 3 })).toBe(true);
    expect(hasPeriodScope({ source: "system", teamId: null })).toBe(false);
    expect(hasPeriodScope({ source: "baseline_inventory", teamId: 3 })).toBe(false);
    expect(hasPeriodScope({ source: "peer_import", teamId: null })).toBe(false);
  });
});

describe("getScopeAvailability", () => {
  it("allows editing only while the period is active", () => {
    expect(getScopeAvailability({ source: "system", teamId: 1, status: "active" })).toEqual({ kind: "editable" });
  });

  it("is read-only with a reason for draft and closed periods", () => {
    const draft = getScopeAvailability({ source: "system", teamId: 1, status: "draft" });
    const closed = getScopeAvailability({ source: "system", teamId: 1, status: "closed" });
    expect(draft.kind).toBe("read-only");
    expect(closed.kind).toBe("read-only");
    if (draft.kind === "read-only") expect(draft.reason).toContain("henüz açılmadı");
    if (closed.kind === "read-only") expect(closed.reason).toContain("kapandı");
  });

  it("is unsupported for periods without scope, whatever their status", () => {
    expect(getScopeAvailability({ source: "end_inventory", teamId: 1, status: "active" }).kind).toBe("unsupported");
  });
});

describe("mapScopeDbError", () => {
  it("maps expected codes to Turkish messages without the database text", () => {
    expect(mapScopeDbError(dbError("42501"), "x")).toBe(PERIOD_SCOPE_MESSAGES.forbidden);
    expect(mapScopeDbError(dbError("P0001"), "x")).toBe(PERIOD_SCOPE_MESSAGES.rejected);
    expect(mapScopeDbError(dbError("P0002"), "x")).toBe(PERIOD_SCOPE_MESSAGES.notFoundInDb);
  });

  it("uses the fallback for other errors", () => {
    expect(mapScopeDbError(new Error("network"), "fallback")).toBe("fallback");
    expect(mapScopeDbError(dbError("XX000"), "fallback")).toBe("fallback");
  });

  it("knows which codes are expected", () => {
    expect(isKnownScopeDbError(dbError("P0001"))).toBe(true);
    expect(isKnownScopeDbError(dbError("XX000"))).toBe(false);
    expect(isKnownScopeDbError("boom")).toBe(false);
  });
});
