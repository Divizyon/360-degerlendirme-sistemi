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

  it("retries a failed answer on flush and clears the error when the retry succeeds", async () => {
    const save = vi
      .fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>()
      .mockRejectedValueOnce(new Error("temporary failure"))
      .mockResolvedValueOnce();
    const autosaver = createAutosaver({ save });
    const answer: FormAnswer = { kind: "text", text: "Yanıt" };

    autosaver.change("q-1", answer);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(autosaver.getStatus()).toBe("error");

    await autosaver.flush();

    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenNthCalledWith(2, "q-1", answer);
    expect(autosaver.getStatus()).toBe("saved");
  });

  it("keeps error status when one answer failed even if another answer saved", async () => {
    const save = vi.fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>(
      async (questionId) => {
        if (questionId === "q-a") throw new Error("q-a failed");
      },
    );
    const autosaver = createAutosaver({ save });

    autosaver.change("q-a", { kind: "text", text: "A" });
    autosaver.change("q-b", { kind: "text", text: "B" });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);

    expect(save).toHaveBeenCalledTimes(2);
    expect(autosaver.getStatus()).toBe("error");
  });

  it("replaces a failed answer when that question changes and saves the new value", async () => {
    const save = vi
      .fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>()
      .mockRejectedValueOnce(new Error("old answer failed"))
      .mockResolvedValueOnce();
    const autosaver = createAutosaver({ save });
    const newerAnswer: FormAnswer = { kind: "text", text: "Düzeltilmiş yanıt" };

    autosaver.change("q-1", { kind: "text", text: "Eski yanıt" });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(autosaver.getStatus()).toBe("error");

    autosaver.change("q-1", newerAnswer);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);

    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith("q-1", newerAnswer);
    expect(autosaver.getStatus()).toBe("saved");
  });

  it("flushes only the replacement answer when a failed answer changes before flush", async () => {
    const save = vi
      .fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>()
      .mockRejectedValueOnce(new Error("A1 failed"))
      .mockResolvedValueOnce();
    const autosaver = createAutosaver({ save });
    const firstAnswer: FormAnswer = { kind: "text", text: "A1" };
    const replacementAnswer: FormAnswer = { kind: "text", text: "A2" };

    autosaver.change("question-a", firstAnswer);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(autosaver.getStatus()).toBe("error");

    autosaver.change("question-a", replacementAnswer);
    // Do not let the debounce timer run; flush should send only A2 immediately.
    await autosaver.flush();

    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls.slice(1)).toEqual([["question-a", replacementAnswer]]);
    expect(autosaver.getStatus()).toBe("saved");
  });

  it("does not retry a failed answer automatically", async () => {
    const save = vi
      .fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>()
      .mockRejectedValue(new Error("still failing"));
    const autosaver = createAutosaver({ save });

    autosaver.change("q-1", { kind: "text", text: "Yanıt" });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS * 10);

    expect(save).toHaveBeenCalledTimes(1);
    expect(autosaver.getStatus()).toBe("error");
  });

  it("does not let an older failed send override a newer successful send", async () => {
    let rejectOlder!: (error: Error) => void;
    const olderSend = new Promise<void>((_resolve, reject) => {
      rejectOlder = reject;
    });
    const save = vi
      .fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>()
      .mockReturnValueOnce(olderSend)
      .mockResolvedValueOnce();
    const autosaver = createAutosaver({ save });

    autosaver.change("q-1", { kind: "text", text: "Eski" });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(autosaver.getStatus()).toBe("saving");

    autosaver.change("q-1", { kind: "text", text: "Yeni" });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(autosaver.getStatus()).toBe("saving");

    rejectOlder(new Error("late failure from old send"));
    await vi.runAllTimersAsync();

    expect(save).toHaveBeenCalledTimes(2);
    expect(autosaver.getStatus()).toBe("saved");
  });

  it("does not retry a failed answer after cancel and flush", async () => {
    const save = vi
      .fn<(questionId: string, answer: FormAnswer | undefined) => Promise<void>>()
      .mockRejectedValueOnce(new Error("failed before cancel"));
    const autosaver = createAutosaver({ save });

    autosaver.change("q-1", { kind: "text", text: "Yanıt" });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(autosaver.getStatus()).toBe("error");

    autosaver.cancel();
    await autosaver.flush();

    expect(save).toHaveBeenCalledTimes(1);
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
