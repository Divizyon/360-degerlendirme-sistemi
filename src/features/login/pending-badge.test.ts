import { describe, expect, it, vi } from "vitest";

import {
  computePendingEvaluationCount,
  resolvePendingEvaluationCount,
} from "./pending-badge";

describe("computePendingEvaluationCount", () => {
  it("returns totalCount minus completedCount when positive", () => {
    expect(
      computePendingEvaluationCount({
        ok: true,
        data: { totalCount: 5, completedCount: 2 },
      }),
    ).toBe(3);
  });

  it("returns 0 when all evaluations are completed or difference is negative", () => {
    expect(
      computePendingEvaluationCount({
        ok: true,
        data: { totalCount: 4, completedCount: 4 },
      }),
    ).toBe(0);
    expect(
      computePendingEvaluationCount({
        ok: true,
        data: { totalCount: 1, completedCount: 3 },
      }),
    ).toBe(0);
  });

  it("returns 0 when the loader result is not ok", () => {
    expect(
      computePendingEvaluationCount({
        ok: false,
        message: "Yüklenemedi",
      }),
    ).toBe(0);
  });
});

describe("resolvePendingEvaluationCount", () => {
  it("loads pending count for participant and mentor", async () => {
    const loader = vi.fn().mockResolvedValue({
      ok: true,
      data: { totalCount: 6, completedCount: 4 },
    });

    await expect(resolvePendingEvaluationCount("katilimci", loader)).resolves.toBe(2);
    await expect(resolvePendingEvaluationCount("mentor", loader)).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("skips calling the loader for roles without a pending badge", async () => {
    const loader = vi.fn().mockResolvedValue({
      ok: true,
      data: { totalCount: 3, completedCount: 0 },
    });

    await expect(resolvePendingEvaluationCount("program_ekibi", loader)).resolves.toBe(0);
    await expect(resolvePendingEvaluationCount("direktor", loader)).resolves.toBe(0);
    expect(loader).not.toHaveBeenCalled();
  });

  it("returns 0 when the loader throws an error", async () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const loader = vi.fn().mockRejectedValue(new Error("DB error"));

    await expect(resolvePendingEvaluationCount("katilimci", loader)).resolves.toBe(0);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);

    consoleErrorSpy.mockRestore();
  });
});
