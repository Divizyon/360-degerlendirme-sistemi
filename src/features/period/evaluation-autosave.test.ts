import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AUTOSAVE_DELAY_MS, createAutosaver, type AutosaveStatus } from "./evaluation-autosave";
import type { FormAnswer } from "./evaluation-form-types";

describe("createAutosaver", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces rapid changes for the same question into a single save call", async () => {
    const save = vi.fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>(
      async () => {},
    );
    const statuses: AutosaveStatus[] = [];
    const autosaver = createAutosaver({
      save,
      onStatusChange: (status) => statuses.push(status),
    });

    autosaver.change("q-1", { kind: "score", value: 2 });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS - 100);
    expect(save).not.toHaveBeenCalled();

    autosaver.change("q-1", { kind: "score", value: 4 });
    autosaver.change("q-1", { kind: "score", value: 5 });

    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS - 1);
    expect(save).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("q-1", { kind: "score", value: 5 });
    expect(statuses).toEqual(["saving", "saved"]);
    expect(autosaver.getStatus()).toBe("saved");
  });

  it("does not save a second time when the same answer is given again", async () => {
    const save = vi.fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>(
      async () => {},
    );
    const autosaver = createAutosaver({ save });

    autosaver.change("q-1", { kind: "score", value: 3 });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(1);

    autosaver.change("q-1", { kind: "score", value: 3 });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(1);

    autosaver.change("q-1", { kind: "score", value: 4 });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith("q-1", { kind: "score", value: 4 });
  });

  it("sets status to error when save fails and allows retrying the same answer", async () => {
    const save = vi
      .fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>()
      .mockRejectedValueOnce(new Error("Network failure"))
      .mockResolvedValueOnce();
    const statuses: AutosaveStatus[] = [];
    const autosaver = createAutosaver({
      save,
      onStatusChange: (status) => statuses.push(status),
    });

    autosaver.change("q-1", { kind: "cannotEvaluate" });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);

    expect(save).toHaveBeenCalledTimes(1);
    expect(autosaver.getStatus()).toBe("error");
    expect(statuses).toEqual(["saving", "error"]);

    autosaver.change("q-1", { kind: "cannotEvaluate" });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);

    expect(save).toHaveBeenCalledTimes(2);
    expect(autosaver.getStatus()).toBe("saved");
    expect(statuses).toEqual(["saving", "error", "saving", "saved"]);
  });

  it("flushes pending answers immediately without waiting for the debounce timer", async () => {
    const save = vi.fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>(
      async () => {},
    );
    const autosaver = createAutosaver({ save });

    autosaver.change("q-1", { kind: "score", value: 1 });
    autosaver.change("q-2", { kind: "text", text: "Not" });

    expect(save).not.toHaveBeenCalled();

    await autosaver.flush();

    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenCalledWith("q-1", { kind: "score", value: 1 });
    expect(save).toHaveBeenCalledWith("q-2", { kind: "text", text: "Not" });
    expect(autosaver.getStatus()).toBe("saved");

    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("cancels pending saves without calling save", async () => {
    const save = vi.fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>(
      async () => {},
    );
    const autosaver = createAutosaver({ save });

    autosaver.change("q-1", { kind: "score", value: 5 });
    autosaver.cancel();

    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).not.toHaveBeenCalled();
    expect(autosaver.getStatus()).toBe("idle");
  });
});
