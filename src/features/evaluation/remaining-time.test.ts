import { describe, expect, it } from "vitest";

import {
  createServerClock,
  deriveRemainingTime,
  formatRemainingDuration,
  PERIOD_CLOSED_LABEL,
} from "./remaining-time";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const ENDS_AT = "2026-12-20T15:00:00.000Z";
const ENDS_AT_MS = Date.parse(ENDS_AT);

describe("formatRemainingDuration", () => {
  it("shows days and hours (AC1)", () => {
    expect(formatRemainingDuration(2 * DAY + 5 * HOUR + 30 * MINUTE)).toBe("2 gün 5 saat kaldı");
  });

  it("leaves out zero hours", () => {
    expect(formatRemainingDuration(3 * DAY + 10 * MINUTE)).toBe("3 gün kaldı");
  });

  it("shows hours and minutes under a day", () => {
    expect(formatRemainingDuration(4 * HOUR + 20 * MINUTE + 59 * 1000)).toBe("4 saat 20 dakika kaldı");
    expect(formatRemainingDuration(1 * HOUR)).toBe("1 saat kaldı");
  });

  it("shows minutes under an hour", () => {
    expect(formatRemainingDuration(45 * MINUTE)).toBe("45 dakika kaldı");
  });

  it("says less than a minute at the end", () => {
    expect(formatRemainingDuration(59 * 1000)).toBe("1 dakikadan az kaldı");
    expect(formatRemainingDuration(1)).toBe("1 dakikadan az kaldı");
  });

  it("rounds down so it never promises more time", () => {
    expect(formatRemainingDuration(DAY - 1)).toBe("23 saat 59 dakika kaldı");
  });
});

describe("deriveRemainingTime", () => {
  it("returns the remaining time of an open period (AC1)", () => {
    const result = deriveRemainingTime(ENDS_AT, "active", ENDS_AT_MS - (2 * DAY + 5 * HOUR));
    expect(result).toEqual({
      kind: "open",
      msLeft: 2 * DAY + 5 * HOUR,
      label: "2 gün 5 saat kaldı",
      isUrgent: false,
    });
  });

  it("marks the last 24 hours as urgent", () => {
    expect(deriveRemainingTime(ENDS_AT, "active", ENDS_AT_MS - DAY)).toMatchObject({ isUrgent: false });
    expect(deriveRemainingTime(ENDS_AT, "active", ENDS_AT_MS - DAY + 1)).toMatchObject({ isUrgent: true });
  });

  it("changes as the time goes on (AC2)", () => {
    const before = deriveRemainingTime(ENDS_AT, "active", ENDS_AT_MS - 2 * HOUR);
    const after = deriveRemainingTime(ENDS_AT, "active", ENDS_AT_MS - 2 * HOUR + 30 * MINUTE);
    expect(before.label).toBe("2 saat kaldı");
    expect(after.label).toBe("1 saat 30 dakika kaldı");
  });

  it("uses the new end time after an extension (AC3)", () => {
    const now = ENDS_AT_MS + 10 * MINUTE;
    const extendedEndsAt = new Date(ENDS_AT_MS + 2 * DAY).toISOString();
    expect(deriveRemainingTime(ENDS_AT, "active", now).kind).toBe("closed");
    expect(deriveRemainingTime(extendedEndsAt, "active", now)).toMatchObject({
      kind: "open",
      label: "1 gün 23 saat kaldı",
    });
  });

  it('says "Dönem kapandı" at the end time even if the period is still active (AC4)', () => {
    expect(deriveRemainingTime(ENDS_AT, "active", ENDS_AT_MS)).toEqual({
      kind: "closed",
      label: PERIOD_CLOSED_LABEL,
    });
    expect(deriveRemainingTime(ENDS_AT, "active", ENDS_AT_MS + DAY).label).toBe("Dönem kapandı");
  });

  it('says "Dönem kapandı" for a closed period whatever its end time (AC4)', () => {
    expect(deriveRemainingTime(ENDS_AT, "closed", ENDS_AT_MS - DAY).label).toBe("Dönem kapandı");
  });

  it("treats an unreadable end time as closed", () => {
    expect(deriveRemainingTime("not-a-date", "active", ENDS_AT_MS).kind).toBe("closed");
  });
});

describe("createServerClock", () => {
  it("follows the server time when the device clock is ahead (AC2)", () => {
    let device = Date.parse("2026-12-20T18:00:00.000Z"); // device is 3 hours ahead
    const clock = createServerClock("2026-12-20T15:00:00.000Z", device, () => device);

    expect(new Date(clock()).toISOString()).toBe("2026-12-20T15:00:00.000Z");
    device += 5 * MINUTE;
    expect(new Date(clock()).toISOString()).toBe("2026-12-20T15:05:00.000Z");
  });

  it("follows the server time when the device clock is behind (AC2)", () => {
    const device = Date.parse("2026-12-18T15:00:00.000Z"); // device is 2 days behind
    const clock = createServerClock(ENDS_AT, device, () => device);
    expect(deriveRemainingTime(ENDS_AT, "active", clock()).label).toBe("Dönem kapandı");
  });

  it("falls back to the device clock when the server time cannot be read", () => {
    const device = 1_000;
    const clock = createServerClock("not-a-date", device, () => device);
    expect(clock()).toBe(1_000);
  });
});
