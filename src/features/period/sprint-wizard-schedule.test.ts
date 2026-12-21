import { describe, expect, it } from "vitest";

import {
  defaultScheduleForSprints,
  formatScheduleRange,
  isScheduleValid,
  SCHEDULE_MESSAGES,
  scheduleToPeriodDateTimes,
  validateSchedule,
} from "./sprint-wizard-schedule";

const NOW = new Date("2026-12-20T12:00:00+03:00");

describe("defaultScheduleForSprints", () => {
  it("opens on the sprint's last day and ends 3 days later (existing wizard rule), options on", () => {
    // Local Sprint 3 (Marketplace) ends on 2026-12-25.
    expect(defaultScheduleForSprints([{ endsOn: "2026-12-25" }], NOW)).toEqual({
      startsOn: "2026-12-25",
      endsOn: "2026-12-28",
      autoSend: true,
      sendReminders: true,
    });
  });

  it("uses the latest sprint end with several sprints, skipping bad dates", () => {
    const schedule = defaultScheduleForSprints([
      { endsOn: "2026-12-25" },
      { endsOn: "2027-01-08" },
      { endsOn: null },
      { endsOn: "2026-02-30" },
    ], NOW);
    expect(schedule.startsOn).toBe("2027-01-08");
    expect(schedule.endsOn).toBe("2027-01-11");
  });

  it("opens today when the sprint already ended, so the end is never in the past (test 21 Ara)", () => {
    const schedule = defaultScheduleForSprints([{ endsOn: "2026-12-17" }], NOW);
    expect(schedule).toMatchObject({ startsOn: "2026-12-20", endsOn: "2026-12-23" });
    expect(isScheduleValid(validateSchedule(schedule, NOW))).toBe(true);
    // Turkey time decides "today": 21:30 UTC is already 00:30 on the next day there.
    expect(defaultScheduleForSprints([{ endsOn: "2026-12-17" }], new Date("2026-12-20T21:30:00Z")).startsOn).toBe("2026-12-21");
  });

  it("leaves the dates empty without a sprint end", () => {
    expect(defaultScheduleForSprints([])).toMatchObject({ startsOn: "", endsOn: "" });
  });
});

describe("scheduleToPeriodDateTimes", () => {
  it("adds the fixed 09:00 / 18:00 times", () => {
    expect(scheduleToPeriodDateTimes({ startsOn: "2026-12-23", endsOn: "2026-12-25" })).toEqual({
      startsAt: "2026-12-23T09:00",
      endsAt: "2026-12-25T18:00",
    });
    expect(scheduleToPeriodDateTimes({ startsOn: "", endsOn: "" })).toEqual({ startsAt: "", endsAt: "" });
  });
});

describe("validateSchedule", () => {
  it("accepts a valid range, also on one day (09:00 → 18:00)", () => {
    expect(validateSchedule({ startsOn: "2026-12-23", endsOn: "2026-12-25" }, NOW)).toEqual({});
    expect(isScheduleValid(validateSchedule({ startsOn: "2026-12-23", endsOn: "2026-12-23" }, NOW))).toBe(true);
  });

  it("requires both dates", () => {
    expect(validateSchedule({ startsOn: "", endsOn: "" }, NOW)).toEqual({
      startsOn: SCHEDULE_MESSAGES.startsRequired,
      endsOn: SCHEDULE_MESSAGES.endsRequired,
    });
  });

  it("rejects a date that does not exist", () => {
    expect(validateSchedule({ startsOn: "2026-02-30", endsOn: "2026-12-25" }, NOW).startsOn).toBe(
      SCHEDULE_MESSAGES.invalidDate,
    );
  });

  it("rejects an end before the opening", () => {
    const errors = validateSchedule({ startsOn: "2026-12-25", endsOn: "2026-12-24" }, NOW);
    expect(errors).toEqual({ endsOn: SCHEDULE_MESSAGES.endsBeforeStart });
    expect(isScheduleValid(errors)).toBe(false);
  });

  it("rejects an end in the past", () => {
    expect(validateSchedule({ startsOn: "2026-12-01", endsOn: "2026-12-05" }, NOW)).toEqual({
      endsOn: SCHEDULE_MESSAGES.endsInPast,
    });
  });
});

describe("formatScheduleRange", () => {
  it("shows '23 Ara – 25 Ara'", () => {
    expect(formatScheduleRange({ startsOn: "2026-12-23", endsOn: "2026-12-25" })).toBe("23 Ara – 25 Ara");
    expect(formatScheduleRange({ startsOn: "", endsOn: "2026-12-25" })).toBe("");
  });
});
