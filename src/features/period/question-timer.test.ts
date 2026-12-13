import { describe, expect, it } from "vitest";

import { createQuestionTimer } from "./question-timer";

function makeClock(startAt = 0) {
  let time = startAt;
  return {
    now: () => time,
    set: (nextTime: number) => {
      time = nextTime;
    },
    advance: (milliseconds: number) => {
      time += milliseconds;
    },
  };
}

describe("createQuestionTimer", () => {
  it("starts counting an activated question and settles it when another activates", () => {
    const clock = makeClock(100);
    const timer = createQuestionTimer({ now: clock.now });

    expect(timer.activeQuestionId()).toBeNull();
    timer.activate("q1");
    clock.advance(40);

    expect(timer.activeQuestionId()).toBe("q1");
    expect(timer.peekElapsed("q1")).toBe(40);

    timer.activate("q2");
    expect(timer.peekElapsed("q1")).toBe(40);
    expect(timer.peekElapsed("q2")).toBe(0);
    clock.advance(25);
    expect(timer.peekElapsed("q2")).toBe(25);
    expect(timer.peekElapsed("q1")).toBe(40);
  });

  it("does not reset or split time when the active question is activated again", () => {
    const clock = makeClock(10);
    const timer = createQuestionTimer({ now: clock.now });
    timer.activate("q1");
    clock.advance(12);

    timer.activate("q1");
    clock.advance(8);

    expect(timer.peekElapsed("q1")).toBe(20);
  });

  it("takes only unsent time and keeps an active question counting after each take", () => {
    const clock = makeClock();
    const timer = createQuestionTimer({ now: clock.now });
    timer.activate("q1");
    clock.advance(30);

    expect(timer.takeElapsed("q1")).toBe(30);
    expect(timer.peekElapsed("q1")).toBe(0);
    clock.advance(17);
    expect(timer.takeElapsed("q1")).toBe(17);
    clock.advance(9);
    expect(timer.takeElapsed("q1")).toBe(9);
  });

  it("adds time from a revisit and sends only the extra time after a take", () => {
    const clock = makeClock();
    const timer = createQuestionTimer({ now: clock.now });
    timer.activate("q1");
    clock.advance(20);
    timer.activate("q2");
    clock.advance(5);

    timer.activate("q1");
    clock.advance(13);
    timer.activate("q2");
    clock.advance(4);

    expect(timer.takeElapsed("q1")).toBe(33);
    timer.activate("q1");
    clock.advance(7);
    expect(timer.takeElapsed("q1")).toBe(7);
    expect(timer.takeElapsed("q1")).toBe(0);
  });

  it("pauses time and resumes the question active at resume time", () => {
    const clock = makeClock(100);
    const timer = createQuestionTimer({ now: clock.now });
    timer.activate("q1");
    clock.advance(10);
    timer.pause();
    clock.advance(100);

    expect(timer.activeQuestionId()).toBe("q1");
    expect(timer.peekElapsed("q1")).toBe(10);

    timer.activate("q2");
    clock.advance(50);
    expect(timer.activeQuestionId()).toBe("q2");
    expect(timer.peekElapsed("q2")).toBe(0);

    timer.resume();
    clock.advance(20);
    expect(timer.peekElapsed("q2")).toBe(20);
    expect(timer.peekElapsed("q1")).toBe(10);
  });

  it("makes repeated pause and resume calls idempotent", () => {
    const clock = makeClock();
    const timer = createQuestionTimer({ now: clock.now });
    timer.activate("q1");
    clock.advance(10);

    timer.pause();
    timer.pause();
    clock.advance(30);
    expect(timer.peekElapsed("q1")).toBe(10);

    timer.resume();
    timer.resume();
    clock.advance(7);
    expect(timer.peekElapsed("q1")).toBe(17);
  });

  it("lets peek inspect elapsed time without consuming it", () => {
    const clock = makeClock();
    const timer = createQuestionTimer({ now: clock.now });
    timer.activate("q1");
    clock.advance(14);

    expect(timer.peekElapsed("q1")).toBe(14);
    expect(timer.peekElapsed("q1")).toBe(14);
    clock.advance(6);
    expect(timer.takeElapsed("q1")).toBe(20);
  });

  it("never returns negative time when the clock moves backwards and preserves gathered time", () => {
    const clock = makeClock(1_000);
    const timer = createQuestionTimer({ now: clock.now });
    timer.activate("q1");
    clock.set(1_050);
    timer.activate("q2");
    expect(timer.peekElapsed("q1")).toBe(50);

    clock.set(1_100);
    timer.activate("q1");
    clock.set(900);
    timer.activate("q2");
    expect(timer.peekElapsed("q1")).toBe(50);

    clock.set(950);
    timer.activate("q1");
    clock.set(975);
    expect(timer.takeElapsed("q1")).toBe(75);
    expect(timer.takeElapsed("q1")).toBe(0);
  });

  it("returns zero when the active question's clock moves behind its start time", () => {
    const clock = makeClock(1_000);
    const timer = createQuestionTimer({ now: clock.now });
    timer.activate("q1");
    clock.set(500);

    expect(timer.peekElapsed("q1")).toBe(0);
    expect(timer.takeElapsed("q1")).toBe(0);
  });

  it("rounds elapsed time to a whole millisecond", () => {
    const clock = makeClock(10);
    const timer = createQuestionTimer({ now: clock.now });
    timer.activate("q1");
    clock.set(11.6);

    expect(timer.takeElapsed("q1")).toBe(2);
  });

  it("returns zero for a question that has never been activated", () => {
    const timer = createQuestionTimer({ now: () => 1_000 });

    expect(timer.peekElapsed("q-never")).toBe(0);
    expect(timer.takeElapsed("q-never")).toBe(0);
    expect(timer.activeQuestionId()).toBeNull();
  });

  it("adds returned whole milliseconds to the question's unsent total", () => {
    const timer = createQuestionTimer();
    timer.giveBack("q1", 120);
    timer.giveBack("q1", 35);

    expect(timer.takeElapsed("q1")).toBe(155);
  });

  it.each([0, -1, 1.5, Number.NaN])("ignores invalid returned duration %s", (ms) => {
    const timer = createQuestionTimer();
    timer.giveBack("q1", ms);

    expect(timer.takeElapsed("q1")).toBe(0);
  });

  it("keeps returned time separate by question and adds it to a running question", () => {
    const clock = makeClock();
    const timer = createQuestionTimer({ now: clock.now });
    timer.activate("q1");
    clock.advance(5);

    timer.giveBack("q1", 7);
    timer.giveBack("q2", 11);
    clock.advance(3);

    expect(timer.takeElapsed("q2")).toBe(11);
    expect(timer.takeElapsed("q1")).toBe(15);
  });
});
