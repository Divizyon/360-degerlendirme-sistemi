import { describe, expect, it } from "vitest";

import { calculateFormDurationMs, formatFormDuration } from "./form-duration";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

describe("calculateFormDurationMs", () => {
  it("returns the difference between the first opening and sending in milliseconds", () => {
    expect(
      calculateFormDurationMs("2026-12-07T10:00:00.000Z", "2026-12-07T10:12:34.567Z"),
    ).toBe(12 * MINUTE_MS + 34_567);
  });

  it.each([
    [null, "2026-12-07T10:00:00.000Z"],
    ["2026-12-07T10:00:00.000Z", null],
    [null, null],
  ])("returns null when a timestamp is missing (%s, %s)", (openedAt, completedAt) => {
    expect(calculateFormDurationMs(openedAt, completedAt)).toBeNull();
  });

  it.each([
    ["not-a-date", "2026-12-07T10:00:00.000Z"],
    ["2026-12-07T10:00:00.000Z", "not-a-date"],
  ])("returns null when a timestamp cannot be parsed (%s, %s)", (openedAt, completedAt) => {
    expect(calculateFormDurationMs(openedAt, completedAt)).toBeNull();
  });

  it("returns null when sending happened before the first opening", () => {
    expect(
      calculateFormDurationMs("2026-12-07T10:00:01.000Z", "2026-12-07T10:00:00.999Z"),
    ).toBeNull();
  });

  it("returns zero when opening and sending happened at the same time", () => {
    expect(
      calculateFormDurationMs("2026-12-07T10:00:00.000Z", "2026-12-07T10:00:00.000Z"),
    ).toBe(0);
  });
});

describe("formatFormDuration", () => {
  it.each([null, Number.NaN, Number.POSITIVE_INFINITY, -1])(
    "uses an em dash for invalid duration %s",
    (duration) => {
      expect(formatFormDuration(duration)).toBe("—");
    },
  );

  it.each([0, MINUTE_MS - 1])("formats %s ms as less than a minute", (duration) => {
    expect(formatFormDuration(duration)).toBe("1 dk'dan az");
  });

  it("uses whole minutes below an hour", () => {
    expect(formatFormDuration(MINUTE_MS)).toBe("1 dk");
    expect(formatFormDuration(59 * MINUTE_MS + 59_999)).toBe("59 dk");
  });

  it("formats hours and remaining whole minutes", () => {
    expect(formatFormDuration(HOUR_MS)).toBe("1 sa");
    expect(formatFormDuration(HOUR_MS + 5 * MINUTE_MS + 59_999)).toBe("1 sa 5 dk");
    expect(formatFormDuration(23 * HOUR_MS + 59 * MINUTE_MS + 59_999)).toBe("23 sa 59 dk");
  });

  it("switches to days at 24 hours and drops remaining minutes", () => {
    expect(formatFormDuration(DAY_MS)).toBe("1 gün");
    expect(formatFormDuration(2 * DAY_MS + 3 * HOUR_MS + 59 * MINUTE_MS + 59_999)).toBe(
      "2 gün 3 sa",
    );
  });
});
