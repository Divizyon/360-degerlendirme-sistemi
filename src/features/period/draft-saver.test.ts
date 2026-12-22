import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDraftSaver, DRAFT_SAVE_DELAY_MS, type DraftSaverOptions, type DraftSnapshot } from "./draft-saver";
import type { DraftSaveOutcome } from "./evaluation-drafts";

const ID = "6b1d2f3a-4c5e-4f60-8a71-92b3c4d5e6f7";
const base: DraftSnapshot = { step: 0, title: "Sprint değerlendirmesi", iterationId: 8, payload: { sprintIds: [] } };
const at = (step: number, sprintIds: number[]): DraftSnapshot => ({ ...base, step, payload: { sprintIds } });

function setup(overrides: Partial<DraftSaverOptions> = {}) {
  let version = 0;
  const save = vi.fn<DraftSaverOptions["save"]>(
    async (): Promise<DraftSaveOutcome> => ({
      ok: true,
      data: { id: ID, version: ++version, updatedAt: "2026-12-21T11:32:00Z" },
    }),
  );
  const remove = vi.fn(async () => ({ ok: true }));
  const onStatus = vi.fn();
  const onCreated = vi.fn();
  const saver = createDraftSaver({ kind: "sprint", draft: null, baseline: base, save, remove, onStatus, onCreated, ...overrides });
  return { saver, save, remove, onStatus, onCreated };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createDraftSaver", () => {
  it("makes no draft until the flow differs from where it started", async () => {
    const { saver, save } = setup();
    saver.change(base);
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_DELAY_MS * 2);
    await saver.flush();
    expect(save).not.toHaveBeenCalled();
  });

  it("saveNow makes a draft even of an untouched flow and says whether it was saved", async () => {
    const { saver, save, onCreated } = setup();
    expect(await saver.saveNow()).toBe(true);
    expect(onCreated).toHaveBeenCalledWith(ID);
    // Nothing changed since: already saved, no second call.
    expect(await saver.saveNow()).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);

    const failing = setup({ save: vi.fn(async (): Promise<DraftSaveOutcome> => ({ ok: false, reason: "error", message: "x" })) });
    expect(await failing.saver.saveNow()).toBe(false);
  });

  it("debounces field changes and creates the draft once, then updates it with its version", async () => {
    const { saver, save, onCreated, onStatus } = setup();
    saver.change(at(0, [1]));
    saver.change(at(0, [1, 2]));
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_DELAY_MS - 1);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "sprint", payload: { sprintIds: [1, 2] } }));
    expect(save.mock.calls[0]?.[0]).not.toHaveProperty("id");
    expect(onCreated).toHaveBeenCalledWith(ID);
    expect(onStatus).toHaveBeenLastCalledWith({ kind: "saved", at: "2026-12-21T11:32:00Z" });

    saver.change(at(0, [3]));
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_DELAY_MS);
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ id: ID, version: 1 }));
    expect(onCreated).toHaveBeenCalledTimes(1);
  });

  it("saves a step change at once", async () => {
    const { saver, save } = setup();
    saver.change(at(1, [1]));
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ step: 1 }));
  });

  it("runs one save at a time and saves a change made meanwhile right after", async () => {
    let release: (value: DraftSaveOutcome) => void = () => {};
    const save = vi
      .fn<DraftSaverOptions["save"]>()
      .mockImplementationOnce(() => new Promise((resolve) => (release = resolve)))
      .mockResolvedValue({ ok: true, data: { id: ID, version: 2, updatedAt: "2026-12-21T11:33:00Z" } });
    const { saver } = setup({ save });
    saver.change(at(1, [1]));
    await vi.advanceTimersByTimeAsync(0);
    saver.change(at(2, [1]));
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(1);
    release({ ok: true, data: { id: ID, version: 1, updatedAt: "2026-12-21T11:32:00Z" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ step: 2, id: ID, version: 1 }));
  });

  it("flush saves what is waiting without waiting for the delay (leaving the page)", async () => {
    const { saver, save } = setup();
    saver.change(at(0, [5]));
    await saver.flush();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("stops after a conflict and can keep the screen as a new draft", async () => {
    const save = vi
      .fn<DraftSaverOptions["save"]>()
      .mockResolvedValueOnce({ ok: false, reason: "conflict", message: "x" })
      .mockResolvedValue({ ok: true, data: { id: "new-id", version: 1, updatedAt: "2026-12-21T11:40:00Z" } });
    const { saver, onStatus, onCreated } = setup({ save, draft: { id: ID, version: 4 } });
    saver.change(at(1, [1]));
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ id: ID, version: 4 }));
    expect(onStatus).toHaveBeenLastCalledWith({ kind: "conflict" });

    saver.change(at(2, [1]));
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(1);

    await saver.saveAsNew();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[0]).not.toHaveProperty("id");
    expect(onCreated).toHaveBeenCalledWith("new-id");
  });

  it("keeps trying after a plain error on the next change", async () => {
    const save = vi
      .fn<DraftSaverOptions["save"]>()
      .mockResolvedValueOnce({ ok: false, reason: "error", message: "x" })
      .mockResolvedValue({ ok: true, data: { id: ID, version: 1, updatedAt: "2026-12-21T11:32:00Z" } });
    const { saver, onStatus } = setup({ save });
    saver.change(at(1, [1]));
    await vi.advanceTimersByTimeAsync(0);
    expect(onStatus).toHaveBeenLastCalledWith({ kind: "error" });
    saver.change(at(1, [1, 2]));
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_DELAY_MS);
    expect(onStatus).toHaveBeenLastCalledWith({ kind: "saved", at: "2026-12-21T11:32:00Z" });
  });

  it("a save that throws shows an error, rejects nowhere and is tried again on the next change", async () => {
    const save = vi
      .fn<DraftSaverOptions["save"]>()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValue({ ok: true, data: { id: ID, version: 1, updatedAt: "2026-12-21T11:32:00Z" } });
    const { saver, onStatus } = setup({ save });
    saver.change(at(0, [1]));
    await expect(saver.flush()).resolves.toBeUndefined();
    expect(onStatus).toHaveBeenLastCalledWith({ kind: "error" });
    saver.change(at(0, [1, 2]));
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(2);
    expect(onStatus).toHaveBeenLastCalledWith({ kind: "saved", at: "2026-12-21T11:32:00Z" });
  });

  it("complete stops saving and deletes the draft", async () => {
    const { saver, save, remove } = setup();
    saver.change(at(1, [1]));
    await vi.advanceTimersByTimeAsync(0);
    saver.change(at(1, [1, 2]));
    await saver.complete();
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(ID);
  });

  it("complete during the first save deletes the draft that save made", async () => {
    let release: (value: DraftSaveOutcome) => void = () => {};
    const save = vi.fn<DraftSaverOptions["save"]>(() => new Promise((resolve) => (release = resolve)));
    const { saver, remove, onCreated } = setup({ save });
    saver.change(at(1, [1]));
    const completed = saver.complete();
    await vi.advanceTimersByTimeAsync(0);
    expect(remove).not.toHaveBeenCalled();
    release({ ok: true, data: { id: ID, version: 1, updatedAt: "2026-12-21T11:32:00Z" } });
    await completed;
    expect(remove).toHaveBeenCalledExactlyOnceWith(ID);
    // The deleted draft's id does not go into the address bar.
    expect(onCreated).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("complete without a draft deletes nothing", async () => {
    const { saver, remove } = setup();
    await saver.complete();
    expect(remove).not.toHaveBeenCalled();
  });
});
