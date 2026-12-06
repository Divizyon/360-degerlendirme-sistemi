// US 1.5.1 – autosave logic for the evaluation form. Pure: it does not know
// React or the database. The caller passes `save` (e.g. a Server Action later).
//
// - A changed answer is sent after a short wait (debounce): if the same
//   question changes again within the wait, only the last answer is sent.
// - An answer equal to the last one sent for that question is not sent again.
// - The status (idle | saving | saved | error) is reported through `onStatusChange`.

import type { FormAnswer } from "./evaluation-form-types";

export type AutosaveStatus = "idle" | "saving" | "saved" | "error";

export const AUTOSAVE_STATUS_LABELS: Record<AutosaveStatus, string> = {
  idle: "",
  saving: "Kaydediliyor…",
  saved: "Kaydedildi",
  error: "Kaydedilemedi",
};

export const AUTOSAVE_DELAY_MS = 800;

export type SaveAnswer = (questionId: string, answer: FormAnswer | undefined) => Promise<void> | void;

export type AutosaverOptions = {
  save: SaveAnswer;
  onStatusChange?: (status: AutosaveStatus) => void;
  delayMs?: number;
};

export type Autosaver = {
  /** Call when an answer changes. */
  change: (questionId: string, answer: FormAnswer | undefined) => void;
  /** Sends every waiting answer now (e.g. before submit). Resolves when all saves end. */
  flush: () => Promise<void>;
  /** Cancels waiting answers without sending them (e.g. on unmount). */
  cancel: () => void;
  getStatus: () => AutosaveStatus;
};

/** Stable text form of an answer, used to see if it changed. */
export function answerKey(answer: FormAnswer | undefined): string {
  return answer === undefined ? "" : JSON.stringify(answer);
}

export function createAutosaver({
  save,
  onStatusChange,
  delayMs = AUTOSAVE_DELAY_MS,
}: AutosaverOptions): Autosaver {
  let status: AutosaveStatus = "idle";
  /** Answers waiting for their timer. */
  const pending = new Map<string, { answer: FormAnswer | undefined; timer: ReturnType<typeof setTimeout> }>();
  /** Last answer sent per question (sent or being sent). */
  const lastSent = new Map<string, string>();
  const inFlight = new Set<Promise<void>>();
  let failed = false;

  function setStatus(next: AutosaveStatus) {
    if (next === status) return;
    status = next;
    onStatusChange?.(next);
  }

  function send(questionId: string, answer: FormAnswer | undefined): Promise<void> {
    const key = answerKey(answer);
    if (lastSent.get(questionId) === key) return Promise.resolve();
    lastSent.set(questionId, key);
    setStatus("saving");

    const run = (async () => {
      try {
        await save(questionId, answer);
      } catch {
        failed = true;
        // Forget it so the same answer can be sent again on the next change.
        if (lastSent.get(questionId) === key) lastSent.delete(questionId);
      }
    })();

    inFlight.add(run);
    return run.finally(() => {
      inFlight.delete(run);
      if (inFlight.size === 0 && pending.size === 0) {
        setStatus(failed ? "error" : "saved");
        failed = false;
      }
    });
  }

  function change(questionId: string, answer: FormAnswer | undefined) {
    const waiting = pending.get(questionId);
    if (waiting) clearTimeout(waiting.timer);
    const timer = setTimeout(() => {
      pending.delete(questionId);
      void send(questionId, answer);
    }, delayMs);
    pending.set(questionId, { answer, timer });
  }

  async function flush() {
    const entries = [...pending.entries()];
    for (const [, { timer }] of entries) clearTimeout(timer);
    pending.clear();
    await Promise.all([
      ...entries.map(([questionId, { answer }]) => send(questionId, answer)),
      ...inFlight,
    ]);
  }

  function cancel() {
    for (const { timer } of pending.values()) clearTimeout(timer);
    pending.clear();
  }

  return { change, flush, cancel, getStatus: () => status };
}
