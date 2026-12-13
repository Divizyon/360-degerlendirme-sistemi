// US 3.1.8 – measures how long the rater spends on each question.
// Pure: no React, DOM or database imports. The clock comes from outside
// (`now`), so the behaviour can be tested with a fake clock.
//
// All questions are on one page, so "viewing a question" means the question
// is *active* (the rater focused or clicked it). Only one question is active
// at a time. The time of the active question keeps adding up until another
// question becomes active, the timer is paused, or the time is taken.
//
// `submit_response` adds the sent duration to the stored one (it does not
// overwrite it), so `takeElapsed` returns only the time not sent yet and
// starts that question again from zero.

export type QuestionTimerOptions = {
  /** Current time in milliseconds. Default: `Date.now`. */
  now?: () => number;
};

export type QuestionTimer = {
  /**
   * Makes this question the active one. The time of the previously active
   * question is added to its total first. Activating the question that is
   * already active changes nothing: its time goes on, it is not reset.
   * While paused, the new question becomes active but its time starts only
   * on `resume()`.
   */
  activate(questionId: string): void;
  /**
   * Stops counting (e.g. the tab is hidden or the form is being sent). The
   * active question's time so far is kept; the question stays active.
   * Calling it again while paused does nothing.
   */
  pause(): void;
  /**
   * Starts counting again for the active question (the one active before
   * `pause()`, or the one activated while paused). Does nothing if not paused.
   */
  resume(): void;
  /**
   * Returns the time (whole ms, never negative) gathered for this question
   * and not taken yet, including the running time if it is active, then sets
   * it to zero. If the question is active and running, it keeps counting from
   * now on.
   */
  takeElapsed(questionId: string): number;
  /**
   * Puts time back for this question, e.g. time taken with `takeElapsed`
   * whose save failed, so it is sent with the next save. Adds `ms` to the
   * question's gathered time; a negative or not whole number is ignored.
   */
  giveBack(questionId: string, ms: number): void;
  /** Same number as `takeElapsed`, without setting it to zero. */
  peekElapsed(questionId: string): number;
  /** The active question, or null before the first `activate()`. */
  activeQuestionId(): string | null;
};

export function createQuestionTimer({ now = Date.now }: QuestionTimerOptions = {}): QuestionTimer {
  /** Time gathered per question and not taken yet (whole ms). */
  const gathered = new Map<string, number>();
  let active: string | null = null;
  let paused = false;
  /** When the active question started counting; null when not counting. */
  let startedAt: number | null = null;

  /** Time since `startedAt`, as whole ms; 0 if the clock went back. */
  function runningMs(at: number): number {
    if (startedAt === null) return 0;
    return Math.max(0, Math.round(at - startedAt));
  }

  /** Adds the running time to the active question and restarts from `at`. */
  function settle(at: number) {
    if (active === null || startedAt === null) return;
    const ms = runningMs(at);
    if (ms > 0) gathered.set(active, (gathered.get(active) ?? 0) + ms);
    startedAt = at;
  }

  return {
    activate(questionId) {
      if (questionId === active) return;
      const at = now();
      settle(at);
      active = questionId;
      startedAt = paused ? null : at;
    },

    pause() {
      if (paused) return;
      settle(now());
      paused = true;
      startedAt = null;
    },

    resume() {
      if (!paused) return;
      paused = false;
      startedAt = active === null ? null : now();
    },

    takeElapsed(questionId) {
      if (questionId === active) settle(now());
      const ms = gathered.get(questionId) ?? 0;
      gathered.delete(questionId);
      return ms;
    },

    giveBack(questionId, ms) {
      if (!Number.isInteger(ms) || ms <= 0) return;
      gathered.set(questionId, (gathered.get(questionId) ?? 0) + ms);
    },

    peekElapsed(questionId) {
      const ms = gathered.get(questionId) ?? 0;
      return questionId === active ? ms + runningMs(now()) : ms;
    },

    activeQuestionId() {
      return active;
    },
  };
}
