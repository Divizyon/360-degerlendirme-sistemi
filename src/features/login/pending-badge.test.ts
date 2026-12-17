import { describe, expect, it, vi } from "vitest";

import type { EvaluationTaskStatus } from "@/features/evaluation/assigned-evaluations";

import {
  computePendingEvaluationCount,
  createPendingEvaluationCountPromise,
  resolvePendingEvaluationCount,
} from "./pending-badge";

/** Builds a loader result with one task per given status. */
function loaded(...statuses: EvaluationTaskStatus[]) {
  return { ok: true as const, data: { items: statuses.map((status) => ({ status })) } };
}

describe("computePendingEvaluationCount", () => {
  it("counts assigned and draft tasks", () => {
    expect(
      computePendingEvaluationCount(loaded("assigned", "assigned", "draft", "submitted", "submitted")),
    ).toBe(3);
  });

  it("does not count not_completed (Süresi geçti) tasks", () => {
    expect(computePendingEvaluationCount(loaded("not_completed", "not_completed"))).toBe(0);
    expect(
      computePendingEvaluationCount(loaded("assigned", "not_completed", "not_completed", "submitted")),
    ).toBe(1);
  });

  it("returns 0 when all evaluations are completed or there are none", () => {
    expect(computePendingEvaluationCount(loaded("submitted", "submitted"))).toBe(0);
    expect(computePendingEvaluationCount(loaded())).toBe(0);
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
    const loader = vi
      .fn()
      .mockResolvedValue(loaded("assigned", "draft", "submitted", "submitted", "not_completed", "submitted"));

    await expect(resolvePendingEvaluationCount("katilimci", loader)).resolves.toBe(2);
    await expect(resolvePendingEvaluationCount("mentor", loader)).resolves.toBe(2);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("skips calling the loader for roles without a pending badge", async () => {
    const loader = vi.fn().mockResolvedValue(loaded("assigned", "assigned", "draft"));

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

describe("createPendingEvaluationCountPromise", () => {
  it("returns null without calling the loader for roles without a pending badge", () => {
    const loader = vi.fn().mockResolvedValue(loaded("assigned", "assigned", "submitted"));

    expect(createPendingEvaluationCountPromise("program_ekibi", loader)).toBeNull();
    expect(createPendingEvaluationCountPromise("direktor", loader)).toBeNull();
    expect(loader).not.toHaveBeenCalled();
  });

  it("returns a promise resolving to the open task count for participant and mentor", async () => {
    const loader = vi
      .fn()
      .mockResolvedValue(loaded("assigned", "assigned", "draft", "draft", "submitted", "not_completed", "not_completed"));

    const participantPromise = createPendingEvaluationCountPromise("katilimci", loader);
    const mentorPromise = createPendingEvaluationCountPromise("mentor", loader);

    expect(participantPromise).toBeInstanceOf(Promise);
    expect(mentorPromise).toBeInstanceOf(Promise);
    await expect(participantPromise).resolves.toBe(4);
    await expect(mentorPromise).resolves.toBe(4);
  });

  it("resolves to 0 instead of rejecting when the loader fails or throws", async () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const failedPromise = createPendingEvaluationCountPromise("katilimci", () =>
      Promise.resolve({ ok: false, message: "Hata" }),
    );
    const rejectedPromise = createPendingEvaluationCountPromise("mentor", () =>
      Promise.reject(new Error("Network down")),
    );

    await expect(failedPromise).resolves.toBe(0);
    await expect(rejectedPromise).resolves.toBe(0);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);

    consoleErrorSpy.mockRestore();
  });
});
