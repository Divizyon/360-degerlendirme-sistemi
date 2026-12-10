import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  formatReminderDateTime,
  REMINDER_MESSAGES,
  sendManualReminder,
  type SendManualReminderDeps,
} from "./reminders";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

function makeDeps(
  overrides: Partial<SendManualReminderDeps> = {},
): SendManualReminderDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: "admin-1" })),
    getPeriod: vi.fn(async () => ({ id: PERIOD_ID, status: "active" as const })),
    listUserAssignments: vi.fn(async () => [
      { id: "a-1", status: "completed" as const, removedAt: null },
      { id: "a-2", status: "pending" as const, removedAt: null },
      { id: "a-3", status: "draft" as const, removedAt: null },
      {
        id: "a-removed",
        status: "pending" as const,
        removedAt: "2026-12-06T10:00:00.000Z",
      },
    ]),
    insertReminderNotification: vi.fn(async () => undefined),
    markAssignmentsReminded: vi.fn(async () => undefined),
    now: () => new Date("2026-12-07T12:00:00.000Z"),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("sendManualReminder (US 3.4.5 T3.4.5-1)", () => {
  it("rejects unauthorized users before touching the database", async () => {
    const deps = makeDeps({
      authorize: vi.fn(async () => ({
        ok: false as const,
        message: AUTH_MESSAGES.forbidden,
      })),
    });

    const result = await sendManualReminder(
      { periodId: PERIOD_ID, userId: USER_ID },
      deps,
    );

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.getPeriod).not.toHaveBeenCalled();
  });

  // US 3.2.3 AC3: lib/auth logs the denial once under "send_reminder"; the
  // rule only hands over the raw period id (tested in guard.test.ts).
  it("gives authorize the raw period id, even an invalid one", async () => {
    const denied = { ok: false as const, message: AUTH_MESSAGES.noRole };

    const valid = makeDeps({ authorize: vi.fn(async () => denied) });
    await sendManualReminder({ periodId: PERIOD_ID, userId: USER_ID }, valid);
    expect(valid.authorize).toHaveBeenCalledExactlyOnceWith(PERIOD_ID);

    const invalid = makeDeps({ authorize: vi.fn(async () => denied) });
    expect(await sendManualReminder({ periodId: "not-a-uuid", userId: USER_ID }, invalid)).toEqual(denied);
    expect(invalid.authorize).toHaveBeenCalledExactlyOnceWith("not-a-uuid");

    const noInput = makeDeps({ authorize: vi.fn(async () => denied) });
    await sendManualReminder(null, noInput);
    expect(noInput.authorize).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it("rejects non-active periods (draft or closed)", async () => {
    const deps = makeDeps({
      getPeriod: vi.fn(async () => ({ id: PERIOD_ID, status: "closed" as const })),
    });

    const result = await sendManualReminder(
      { periodId: PERIOD_ID, userId: USER_ID },
      deps,
    );

    expect(result).toEqual({
      ok: false,
      message: REMINDER_MESSAGES.onlyActiveAllowed,
    });
    expect(deps.insertReminderNotification).not.toHaveBeenCalled();
    expect(deps.markAssignmentsReminded).not.toHaveBeenCalled();
  });

  it("AC2: refuses to send a reminder when the participant has completed all active tasks", async () => {
    const deps = makeDeps({
      listUserAssignments: vi.fn(async () => [
        { id: "a-1", status: "completed" as const, removedAt: null },
        {
          id: "a-removed",
          status: "pending" as const,
          removedAt: "2026-12-06T10:00:00.000Z",
        },
      ]),
    });

    const result = await sendManualReminder(
      { periodId: PERIOD_ID, userId: USER_ID },
      deps,
    );

    expect(result).toEqual({
      ok: false,
      message: REMINDER_MESSAGES.alreadyCompleted,
    });
    expect(deps.insertReminderNotification).not.toHaveBeenCalled();
    expect(deps.markAssignmentsReminded).not.toHaveBeenCalled();
  });

  it("AC1 & AC4: inserts reminder notification with remaining count and stamps last_reminded_at", async () => {
    const deps = makeDeps();

    const result = await sendManualReminder(
      { periodId: PERIOD_ID, userId: USER_ID },
      deps,
    );

    expect(result).toEqual({
      ok: true,
      data: { remainingCount: 2, sentAt: "2026-12-07T12:00:00.000Z" },
    });
    expect(deps.insertReminderNotification).toHaveBeenCalledWith({
      userId: USER_ID,
      periodId: PERIOD_ID,
      remainingCount: 2,
    });
    expect(deps.markAssignmentsReminded).toHaveBeenCalledWith(
      ["a-2", "a-3"],
      "2026-12-07T12:00:00.000Z",
    );
  });

  it("logs unexpected failures and returns a generic Turkish error", async () => {
    const deps = makeDeps({
      insertReminderNotification: vi.fn(async () => {
        throw new Error("insert failed");
      }),
    });

    const result = await sendManualReminder(
      { periodId: PERIOD_ID, userId: USER_ID },
      deps,
    );

    expect(result).toEqual({
      ok: false,
      message: REMINDER_MESSAGES.sendFailed,
    });
    expect(deps.logError).toHaveBeenCalledTimes(1);
  });
});

describe("formatReminderDateTime", () => {
  it("returns em-dash for null and formats ISO timestamp in Turkey time", () => {
    expect(formatReminderDateTime(null)).toBe("—");
    expect(formatReminderDateTime("2026-12-07T12:15:00.000Z")).toBe(
      "07.12.2026 15:15",
    );
  });
});
