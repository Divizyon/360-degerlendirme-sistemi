// Taslak değerlendirmeler: when and how a create flow's draft is saved (Efe, 21 Ara).
// No React here, so it can be tested with fake timers; use-draft-autosave.ts wires it.
//
// - Nothing is saved until the flow differs from where it started (the first real
//   choice creates the draft).
// - A step change saves at once; other changes after `delayMs` of quiet (debounce).
// - One save at a time; a change during a save is saved right after it.
// - flush() saves what is waiting now (leaving the page, best effort).
// - Someone else saved first (conflict) or the draft was deleted (notFound): saving
//   stops until the user picks "Son hâli yükle" or "Ayrı taslak olarak kaydet".
// - A save that throws (e.g. the connection dropped) counts as an error: the status says
//   so and the next change tries again.
// - complete(): the flow created its periods; saving stops and the draft is deleted.

import { DRAFT_MESSAGES, type DraftKind, type DraftSaveOutcome } from "./evaluation-drafts";

export const DRAFT_SAVE_DELAY_MS = 1500;

/** What a flow hands over on every change. */
export type DraftSnapshot = {
  step: number;
  title: string;
  iterationId: number | null;
  payload: unknown;
};

export type DraftSaveStatus =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "error" }
  | { kind: "conflict" }
  | { kind: "notFound" };

export type DraftSaverOptions = {
  kind: DraftKind;
  /** The draft the flow was opened from; null for a new flow. */
  draft: { id: string; version: number } | null;
  /** Where the flow starts; no draft is made until it changes. */
  baseline: DraftSnapshot;
  save: (input: DraftSnapshot & { kind: DraftKind; id?: string; version?: number }) => Promise<DraftSaveOutcome>;
  remove: (id: string) => Promise<unknown>;
  onStatus: (status: DraftSaveStatus) => void;
  /** The draft got its id (first save): the flow puts it in the URL. */
  onCreated?: (id: string) => void;
  delayMs?: number;
};

export type DraftSaver = {
  change: (snapshot: DraftSnapshot) => void;
  flush: () => Promise<void>;
  /** "Taslak kaydet": saves now, even an untouched flow. False when it could not be saved. */
  saveNow: () => Promise<boolean>;
  saveAsNew: () => Promise<void>;
  complete: () => Promise<void>;
  cancel: () => void;
  draftId: () => string | null;
};

const keyOf = (snapshot: DraftSnapshot) => JSON.stringify(snapshot);

export function createDraftSaver(options: DraftSaverOptions): DraftSaver {
  const delayMs = options.delayMs ?? DRAFT_SAVE_DELAY_MS;
  let id = options.draft?.id ?? null;
  let version = options.draft?.version;
  let savedKey = keyOf(options.baseline);
  let savedStep = options.baseline.step;
  let latest: DraftSnapshot = options.baseline;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> | null = null;
  let stopped = false;

  const dirty = () => keyOf(latest) !== savedKey;

  function clearTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  /** The save never rejects: a thrown error (network) is a plain save error. */
  async function save(input: Parameters<DraftSaverOptions["save"]>[0]): Promise<DraftSaveOutcome> {
    try {
      return await options.save(input);
    } catch {
      return { ok: false, reason: "error", message: DRAFT_MESSAGES.unexpected };
    }
  }

  async function run(): Promise<void> {
    while (!stopped && dirty()) {
      const snapshot = latest;
      const key = keyOf(snapshot);
      options.onStatus({ kind: "saving" });
      const result = await save({
        ...snapshot,
        kind: options.kind,
        ...(id === null ? {} : { id, version }),
      });
      if (!result.ok) {
        if (stopped) return;
        if (result.reason === "conflict" || result.reason === "notFound") {
          stopped = true;
          options.onStatus({ kind: result.reason });
        } else {
          options.onStatus({ kind: "error" });
        }
        return;
      }
      const created = id === null;
      id = result.data.id;
      version = result.data.version;
      savedKey = key;
      savedStep = snapshot.step;
      // complete() ran during this save: it deletes the draft by the id kept just above.
      if (stopped) return;
      if (created) options.onCreated?.(result.data.id);
      if (!dirty()) options.onStatus({ kind: "saved", at: result.data.updatedAt });
    }
  }

  function flush(): Promise<void> {
    clearTimer();
    if (running) return running;
    if (stopped || !dirty()) return Promise.resolve();
    running = run().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    change(snapshot) {
      latest = snapshot;
      if (stopped) return;
      if (!dirty()) {
        clearTimer();
        return;
      }
      if (snapshot.step !== savedStep) {
        // A step change is saved at once (a save in progress saves it right after).
        void flush();
        return;
      }
      clearTimer();
      timer = setTimeout(() => void flush(), delayMs);
    },
    flush,
    async saveNow() {
      if (stopped) return false;
      // An untouched new flow is not dirty; the user still asked for a draft.
      if (id === null && running === null) savedKey = "";
      await flush();
      return !stopped && id !== null && !dirty();
    },
    async saveAsNew() {
      // Keeps what is on screen as a new draft; the other draft stays as it is.
      id = null;
      version = undefined;
      savedKey = "";
      stopped = false;
      await flush();
    },
    async complete() {
      stopped = true;
      clearTimer();
      if (running) await running.catch(() => {});
      if (id !== null) await options.remove(id);
      id = null;
    },
    cancel() {
      clearTimer();
    },
    draftId: () => id,
  };
}
