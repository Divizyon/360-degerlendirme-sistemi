// US 4.1.2 – remaining time until the period ends, shown in the task list.
// Pure: no React, DOM or database imports. The current time comes from
// outside, so every rule can be tested with a fixed clock.
//
// AC2: the time is measured against the server's clock, not the device's.
// The server sends its own "now" with the page; the browser keeps the
// difference to its own clock (`createServerClock`) and adds it on every tick.
// A device clock that is wrong by hours therefore does not change the result.

import type { DbPeriodStatus } from "./assigned-evaluations";

export const PERIOD_CLOSED_LABEL = "Dönem kapandı";

/** Below this the remaining time is shown as a warning ("süre dolmak üzere"). */
export const DEADLINE_WARNING_MS = 24 * 60 * 60 * 1000;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export type RemainingTime =
  | { kind: "open"; msLeft: number; label: string; isUrgent: boolean }
  | { kind: "closed"; label: typeof PERIOD_CLOSED_LABEL };

/**
 * Turns a positive duration into Turkish text. Units are rounded down so the
 * text never promises more time than there is.
 * - 1 day or more: "2 gün 5 saat kaldı" (hours left out when 0)
 * - 1 hour or more: "3 saat 20 dakika kaldı" (minutes left out when 0)
 * - less: "45 dakika kaldı", under a minute "1 dakikadan az kaldı"
 */
export function formatRemainingDuration(msLeft: number): string {
  const days = Math.floor(msLeft / DAY_MS);
  const hours = Math.floor((msLeft % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((msLeft % HOUR_MS) / MINUTE_MS);

  if (days > 0) {
    return hours > 0 ? `${days} gün ${hours} saat kaldı` : `${days} gün kaldı`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours} saat ${minutes} dakika kaldı` : `${hours} saat kaldı`;
  }
  if (minutes > 0) return `${minutes} dakika kaldı`;
  return "1 dakikadan az kaldı";
}

/**
 * Remaining time of a task's period at `nowMs` (server time).
 * AC4: once the end time has passed the text is "Dönem kapandı", even if the
 * period's status is still `active` (closing runs later). A period that is
 * already `closed` also shows it, whatever its end time says.
 * AC3: `endsAt` is the period's current end time, so an extension is used as
 * soon as the page has the new value.
 */
export function deriveRemainingTime(
  endsAt: string,
  periodStatus: DbPeriodStatus,
  nowMs: number,
): RemainingTime {
  const endsAtMs = Date.parse(endsAt);
  if (periodStatus === "closed" || Number.isNaN(endsAtMs) || endsAtMs <= nowMs) {
    return { kind: "closed", label: PERIOD_CLOSED_LABEL };
  }

  const msLeft = endsAtMs - nowMs;
  return {
    kind: "open",
    msLeft,
    label: formatRemainingDuration(msLeft),
    isUrgent: msLeft < DEADLINE_WARNING_MS,
  };
}

/**
 * A clock that follows the server's time. `serverNow` is the time the server
 * sent; `deviceNowAtReceive` is the device's time when it was received. The
 * difference is kept, so later readings are "device time + difference".
 * If `serverNow` cannot be read the device clock is used as is.
 */
export function createServerClock(
  serverNow: string,
  deviceNowAtReceive: number,
  deviceNow: () => number = Date.now,
): () => number {
  const serverNowMs = Date.parse(serverNow);
  const offset = Number.isNaN(serverNowMs) ? 0 : serverNowMs - deviceNowAtReceive;
  return () => deviceNow() + offset;
}
