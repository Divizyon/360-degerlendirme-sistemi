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
    logAccessDenied: vi.fn(async () => undefined),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("sendManualReminder (US 3.4.5 T3.4.5-1)", () => {
  it("rejects unauthorized users before touching the database and logs the denial", async () => {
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
    expect(deps.logAccessDenied).toHaveBeenCalledExactlyOnceWith({
      resource: "send_reminder",
      reason: "forbidden",
      periodId: PERIOD_ID,
    });
  });

  it("logs no_role denials (with null periodId on invalid input), skips signed-out, and preserves denial on log failure", async () => {
    const noRoleLog = vi.fn(async () => undefined);
    const noRoleResult = await sendManualReminder(
      { periodId: "not-a-uuid", userId: USER_ID },
      makeDeps({
        authorize: vi.fn(async () => ({
          ok: false as const,
          message: AUTH_MESSAGES.noRole,
        })),
        logAccessDenied: noRoleLog,
      }),
    );
    expect(noRoleResult).toEqual({ ok: false, message: AUTH_MESSAGES.noRole });
    expect(noRoleLog).toHaveBeenCalledExactlyOnceWith({
      resource: "send_reminder",
      reason: "no_role",
      periodId: null,
    });

    const signedOutLog = vi.fn(async () => undefined);
    const signedOutResult = await sendManualReminder(
      { periodId: PERIOD_ID, userId: USER_ID },
      makeDeps({
        authorize: vi.fn(async () => ({
          ok: false as const,
          message: AUTH_MESSAGES.notSignedIn,
        })),
        logAccessDenied: signedOutLog,
      }),
    );
    expect(signedOutResult).toEqual({
      ok: false,
      message: AUTH_MESSAGES.notSignedIn,
    });
    expect(signedOutLog).not.toHaveBeenCalled();

    const auditError = new Error("audit log down");
    const logError = vi.fn();
    const failedAuditResult = await sendManualReminder(
      { periodId: PERIOD_ID, userId: USER_ID },
      makeDeps({
        authorize: vi.fn(async () => ({
          ok: false as const,
          message: AUTH_MESSAGES.forbidden,
        })),
        logAccessDenied: vi.fn(async () => Promise.reject(auditError)),
        logError,
      }),
    );
    expect(failedAuditResult).toEqual({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });
    expect(logError).toHaveBeenCalledWith(auditError);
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
