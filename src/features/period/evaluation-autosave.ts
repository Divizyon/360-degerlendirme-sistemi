// US 1.5.1 – autosave logic for the evaluation form. Pure: it does not know
// React or the database. The caller passes `save` (e.g. a Server Action later).
//
// - A changed answer is sent after a short wait (debounce): if the same
//   question changes again within the wait, only the last answer is sent.
// - An answer equal to the last one sent for that question is not sent again.
// - An answer whose save failed is kept per question. `flush()` sends it again
//   (together with the waiting answers); a new `change` for that question
//   replaces it. There is no automatic retry timer.
// - The status (idle | saving | saved | error) is reported through `onStatusChange`.
//   When nothing is waiting or being sent, it is "error" if any failed answer
//   is still not saved, otherwise "saved".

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
  /**
   * Sends every waiting answer now, and sends again every answer whose save
   * failed (e.g. before submit). Resolves when all saves end; the status is
   * then "error" if some answer still could not be saved.
   */
  flush: () => Promise<void>;
  /** Cancels waiting answers without sending them and forgets failed ones (e.g. on unmount). */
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
  /**
   * Answers whose save failed and that are not saved yet, per question.
   * `seq` is the number of the send that failed (see `sendCount`).
   */
  const failedAnswers = new Map<string, { answer: FormAnswer | undefined; seq: number }>();
  /** Number of the latest send per question, so an old result cannot undo a newer one. */
  const sendCount = new Map<string, number>();
  const inFlight = new Set<Promise<void>>();

  function setStatus(next: AutosaveStatus) {
    if (next === status) return;
    status = next;
    onStatusChange?.(next);
  }

  /**
   * Sends one answer. `retry` skips the "same answer as last time" check, so a
   * failed answer is always sent again.
   */
  function send(questionId: string, answer: FormAnswer | undefined, retry = false): Promise<void> {
    const key = answerKey(answer);
    if (!retry && lastSent.get(questionId) === key) return Promise.resolve();
    lastSent.set(questionId, key);
    const seq = (sendCount.get(questionId) ?? 0) + 1;
    sendCount.set(questionId, seq);
    setStatus("saving");

    const run = (async () => {
      try {
        await save(questionId, answer);
        // Saved: an older failed answer of this question no longer matters.
        const failed = failedAnswers.get(questionId);
        if (failed && failed.seq < seq) failedAnswers.delete(questionId);
      } catch {
        // Forget it so the same answer can be sent again.
        if (lastSent.get(questionId) === key) lastSent.delete(questionId);
        // Keep it only if no newer answer for this question was sent or is waiting.
        if (sendCount.get(questionId) === seq && !pending.has(questionId)) {
          failedAnswers.set(questionId, { answer, seq });
        }
      }
    })();

    inFlight.add(run);
    return run.finally(() => {
      inFlight.delete(run);
      if (inFlight.size === 0 && pending.size === 0) {
        setStatus(failedAnswers.size > 0 ? "error" : "saved");
      }
    });
  }

  function change(questionId: string, answer: FormAnswer | undefined) {
    // The new answer replaces a failed one; it is sent after the wait.
    failedAnswers.delete(questionId);
    const waiting = pending.get(questionId);
    if (waiting) clearTimeout(waiting.timer);
    const timer = setTimeout(() => {
      pending.delete(questionId);
      void send(questionId, answer);
    }, delayMs);
    pending.set(questionId, { answer, timer });
  }

  async function flush() {
    const waiting = [...pending.entries()];
    for (const [, { timer }] of waiting) clearTimeout(timer);
    pending.clear();
    // A waiting answer is newer than a failed one (change removes it), so
    // failed answers here belong to questions with nothing waiting.
    const failed = [...failedAnswers.entries()];
    await Promise.all([
      ...waiting.map(([questionId, { answer }]) => send(questionId, answer)),
      ...failed.map(([questionId, { answer }]) => send(questionId, answer, true)),
      ...inFlight,
    ]);
  }

  function cancel() {
    for (const { timer } of pending.values()) clearTimeout(timer);
    pending.clear();
    failedAnswers.clear();
  }

  return { change, flush, cancel, getStatus: () => status };
}
