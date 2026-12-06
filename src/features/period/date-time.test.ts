import { describe, expect, it } from "vitest";

import {
  formatIstanbulDateTime,
  parseIstanbulDateTime,
  toIstanbulDateTimeLocal,
} from "./date-time";

describe("parseIstanbulDateTime", () => {
  it("reads the value as Turkey time (UTC+3)", () => {
    const date = parseIstanbulDateTime("2026-12-07T09:30");
    expect(date?.toISOString()).toBe("2026-12-07T06:30:00.000Z");
  });

  it("handles 23:59 at the end of a day", () => {
    const date = parseIstanbulDateTime("2026-12-10T23:59");
    expect(date?.toISOString()).toBe("2026-12-10T20:59:00.000Z");
  });

  it.each(["", "2026-12-07", "2026-12-07 09:30", "07.12.2026 09:30", "abc"])(
    "returns null for a wrong format: %s",
    (value) => {
      expect(parseIstanbulDateTime(value)).toBeNull();
    }
  );

  it.each(["2026-02-30T10:00", "2026-13-01T10:00", "2026-12-07T24:00"])(
    "returns null for a date that does not exist: %s",
    (value) => {
      expect(parseIstanbulDateTime(value)).toBeNull();
    }
  );
});

describe("toIstanbulDateTimeLocal", () => {
  it("shows a UTC moment as Turkey time", () => {
    expect(toIstanbulDateTimeLocal(new Date("2026-12-07T21:30:00Z"))).toBe(
      "2026-12-08T00:30"
    );
  });

  it("is the reverse of parseIstanbulDateTime", () => {
    const value = "2026-12-07T09:30";
    const date = parseIstanbulDateTime(value);
    expect(date && toIstanbulDateTimeLocal(date)).toBe(value);
  });
});

describe("formatIstanbulDateTime", () => {
  it("shows a database timestamp as Turkey time", () => {
    expect(formatIstanbulDateTime("2026-12-05T11:00:00+00:00")).toBe(
      "05.12.2026 14:00",
    );
  });

  it("formats a Postgres timestamp with microseconds as Turkey time", () => {
    expect(formatIstanbulDateTime("2026-12-05T11:00:00.123456+00:00")).toBe(
      "05.12.2026 14:00",
    );
  });

  it("moves to the next day when Turkey time passes midnight", () => {
    expect(formatIstanbulDateTime("2026-12-10T21:30:00.000Z")).toBe(
      "11.12.2026 00:30",
    );
  });

  it("accepts a Date", () => {
    expect(formatIstanbulDateTime(new Date("2026-01-02T06:05:00Z"))).toBe(
      "02.01.2026 09:05",
    );
  });

  it("returns a dash for an invalid value", () => {
    expect(formatIstanbulDateTime("not a date")).toBe("—");
  });
});
