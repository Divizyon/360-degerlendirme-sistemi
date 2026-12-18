import { describe, expect, it, vi } from "vitest";

import { roleHasPeerReviewLock } from "./nav-items";
import { createPeerReviewAccessPromise } from "./peer-review-lock";

describe("roleHasPeerReviewLock", () => {
  it("is true only for program ekibi (Akran değerlendirme kayıtları menüsü)", () => {
    expect(roleHasPeerReviewLock("program_ekibi")).toBe(true);
    expect(roleHasPeerReviewLock("mentor")).toBe(false);
    expect(roleHasPeerReviewLock("katilimci")).toBe(false);
    expect(roleHasPeerReviewLock("direktor")).toBe(false);
  });
});

describe("createPeerReviewAccessPromise", () => {
  it("does not check access for roles without a locked menu item", () => {
    const hasAccess = vi.fn(async () => false);
    expect(createPeerReviewAccessPromise("mentor", hasAccess)).toBeNull();
    expect(hasAccess).not.toHaveBeenCalled();
  });

  it("returns the access result for program ekibi", async () => {
    await expect(createPeerReviewAccessPromise("program_ekibi", async () => false)).resolves.toBe(false);
    await expect(createPeerReviewAccessPromise("program_ekibi", async () => true)).resolves.toBe(true);
  });

  it("shows no lock when the check fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const promise = createPeerReviewAccessPromise("program_ekibi", async () => {
      throw new Error("db down");
    });
    await expect(promise).resolves.toBe(true);
    spy.mockRestore();
  });
});
