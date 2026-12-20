import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  assignmentsOfTeam,
  formatBulkReminderResultMessage,
  formatReminderDateTime,
  REMINDER_MESSAGES,
  sendBulkReminders,
  sendManualReminder,
  sendTeamReminders,
  startOfIstanbulDayIso,
  teamReminderInputSchema,
  toIstanbulDateKey,
  type SendBulkRemindersDeps,
  type SendManualReminderDeps,
} from "./reminders";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const USER_TWO = "33333333-3333-4333-8333-333333333333";
const USER_THREE = "44444444-4444-4444-8444-444444444444";

function makeDeps(
  overrides: Partial<SendManualReminderDeps> = {},
): SendManualReminderDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: "admin-1" })),
    getPeriod: vi.fn(async () => ({ id: PERIOD_ID, status: "active" as const })),
    listUserAssignments: vi.fn(async () => [
      { id: "a-1", raterType: "self", status: "completed" as const, removedAt: null },
      { id: "a-2", raterType: "teammate", status: "pending" as const, removedAt: null },
      { id: "a-3", raterType: "member_to_mentor", status: "draft" as const, removedAt: null },
      {
        id: "a-removed",
        raterType: "self",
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

function makeBulkDeps(
  overrides: Partial<SendBulkRemindersDeps> = {},
): SendBulkRemindersDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: "admin-1" })),
    getPeriod: vi.fn(async () => ({ id: PERIOD_ID, status: "active" as const })),
    listPeriodAssignments: vi.fn(async () => []),
    listPeriodReminderNotifications: vi.fn(async () => []),
    insertReminderNotifications: vi.fn(async () => undefined),
    markParticipantTasksReminded: vi.fn(async () => undefined),
    now: () => new Date("2026-12-17T12:00:00.000Z"),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("sendManualReminder (US 3.4.5 T3.4.5-1, US 8.2.1)", () => {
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

  it("AC2: refuses to send a reminder when the participant has no pending participant tasks", async () => {
    const deps = makeDeps({
      listUserAssignments: vi.fn(async () => [
        { id: "a-1", raterType: "self", status: "completed" as const, removedAt: null },
        {
          id: "a-removed",
          raterType: "self",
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
      message: REMINDER_MESSAGES.noPendingParticipantTasks,
    });
    expect(deps.insertReminderNotification).not.toHaveBeenCalled();
    expect(deps.markAssignmentsReminded).not.toHaveBeenCalled();
  });

  it("excludes mentor, program_team, and not_completed tasks from manual reminders", async () => {
    const mentorOnlyDeps = makeDeps({
      listUserAssignments: vi.fn(async () => [
        { id: "m-1", raterType: "mentor", status: "pending" as const, removedAt: null },
        { id: "pt-1", raterType: "program_team", status: "draft" as const, removedAt: null },
        { id: "nc-1", raterType: "self", status: "not_completed" as const, removedAt: null },
      ]),
    });

    expect(
      await sendManualReminder({ periodId: PERIOD_ID, userId: USER_ID }, mentorOnlyDeps),
    ).toEqual({
      ok: false,
      message: REMINDER_MESSAGES.noPendingParticipantTasks,
    });
    expect(mentorOnlyDeps.insertReminderNotification).not.toHaveBeenCalled();

    const mixedDeps = makeDeps({
      listUserAssignments: vi.fn(async () => [
        { id: "m-1", raterType: "mentor", status: "pending" as const, removedAt: null },
        { id: "s-1", raterType: "self", status: "pending" as const, removedAt: null },
      ]),
    });

    expect(
      await sendManualReminder({ periodId: PERIOD_ID, userId: USER_ID }, mixedDeps),
    ).toEqual({
      ok: true,
      data: { remainingCount: 1, sentAt: "2026-12-07T12:00:00.000Z" },
    });
    expect(mixedDeps.markAssignmentsReminded).toHaveBeenCalledWith(
      ["s-1"],
      "2026-12-07T12:00:00.000Z",
    );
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

describe("sendBulkReminders (US 8.2.1 AC1)", () => {
  it("checks authorization before validation or DB reads", async () => {
    const deps = makeBulkDeps({
      authorize: vi.fn(async () => ({
        ok: false as const,
        message: AUTH_MESSAGES.forbidden,
      })),
    });

    const result = await sendBulkReminders("not-a-uuid", deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.authorize).toHaveBeenCalledWith("not-a-uuid");
    expect(deps.getPeriod).not.toHaveBeenCalled();
  });

  it("validates periodId and rejects missing or non-active periods", async () => {
    const badIdDeps = makeBulkDeps();
    expect(await sendBulkReminders("bad-id", badIdDeps)).toEqual({
      ok: false,
      message: REMINDER_MESSAGES.invalidInput,
    });
    expect(badIdDeps.getPeriod).not.toHaveBeenCalled();

    const missingDeps = makeBulkDeps({ getPeriod: vi.fn(async () => null) });
    expect(await sendBulkReminders(PERIOD_ID, missingDeps)).toEqual({
      ok: false,
      message: REMINDER_MESSAGES.periodNotFound,
    });

    const closedDeps = makeBulkDeps({
      getPeriod: vi.fn(async () => ({ id: PERIOD_ID, status: "closed" as const })),
    });
    expect(await sendBulkReminders(PERIOD_ID, closedDeps)).toEqual({
      ok: false,
      message: REMINDER_MESSAGES.onlyActiveAllowed,
    });
    expect(closedDeps.listPeriodAssignments).not.toHaveBeenCalled();
  });

  it("returns noOneToRemind when no participant has pending tasks (ignoring mentor/program_team/completed)", async () => {
    const deps = makeBulkDeps({
      listPeriodAssignments: vi.fn<SendBulkRemindersDeps["listPeriodAssignments"]>(async () => [
        {
          id: "m-1",
          raterId: USER_ID,
          raterType: "mentor",
          status: "pending",
          removedAt: null,
          lastRemindedAt: null,
        },
        {
          id: "pt-1",
          raterId: USER_TWO,
          raterType: "program_team",
          status: "draft",
          removedAt: null,
          lastRemindedAt: null,
        },
        {
          id: "c-1",
          raterId: USER_THREE,
          raterType: "self",
          status: "completed",
          removedAt: null,
          lastRemindedAt: null,
        },
      ]),
    });

    expect(await sendBulkReminders(PERIOD_ID, deps)).toEqual({
      ok: false,
      message: REMINDER_MESSAGES.noOneToRemind,
    });
    expect(deps.insertReminderNotifications).not.toHaveBeenCalled();
  });

  it("sends bulk notifications in one call, skips users reminded today across Istanbul boundary, and stamps only sent assignments", async () => {
    // 23 Aralık 10:00 Istanbul (2026-12-23T07:00:00Z)
    const now = new Date("2026-12-23T07:00:00.000Z");
    expect(toIstanbulDateKey(now)).toBe("2026-12-23");

    const deps = makeBulkDeps({
      now: () => now,
      listPeriodAssignments: vi.fn<SendBulkRemindersDeps["listPeriodAssignments"]>(async () => [
        // USER_ID: pending self + draft teammate; lastRemindedAt = 22 Aralık 23:30 IST (UTC 20:30) -> NOT today -> SEND
        {
          id: "u1-self",
          raterId: USER_ID,
          raterType: "self",
          status: "pending",
          removedAt: null,
          lastRemindedAt: "2026-12-22T20:30:00.000Z",
        },
        {
          id: "u1-peer",
          raterId: USER_ID,
          raterType: "teammate",
          status: "draft",
          removedAt: null,
          lastRemindedAt: null,
        },
        {
          id: "u1-mentor-ignored",
          raterId: USER_ID,
          raterType: "mentor",
          status: "pending",
          removedAt: null,
          lastRemindedAt: null,
        },
        // USER_TWO: pending self, lastRemindedAt = 23 Aralık 00:30 IST (UTC 21:30 Dec 22) -> TODAY -> SKIP
        {
          id: "u2-self",
          raterId: USER_TWO,
          raterType: "self",
          status: "pending",
          removedAt: null,
          lastRemindedAt: "2026-12-22T21:30:00.000Z",
        },
        // USER_THREE: pending member_to_mentor, notification created today -> SKIP
        {
          id: "u3-m2m",
          raterId: USER_THREE,
          raterType: "member_to_mentor",
          status: "pending",
          removedAt: null,
          lastRemindedAt: null,
        },
      ]),
      listPeriodReminderNotifications: vi.fn(async () => [
        { userId: USER_THREE, createdAt: "2026-12-23T05:00:00.000Z" },
      ]),
    });

    const result = await sendBulkReminders(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: true,
      data: { sent: 1, skipped: 2 },
    });
    expect(deps.listPeriodReminderNotifications).toHaveBeenCalledExactlyOnceWith(
      PERIOD_ID,
      "2026-12-22T21:00:00.000Z",
    );
    expect(deps.insertReminderNotifications).toHaveBeenCalledExactlyOnceWith([
      { userId: USER_ID, periodId: PERIOD_ID, remainingCount: 2 },
    ]);
    expect(deps.markParticipantTasksReminded).toHaveBeenCalledExactlyOnceWith({
      periodId: PERIOD_ID,
      raterIds: [USER_ID],
      remindedAtIso: now.toISOString(),
    });
  });

  it("ignores removed, null-rater, completed, and not_completed assignments", async () => {
    const now = new Date("2026-12-23T07:00:00.000Z");
    const deps = makeBulkDeps({
      now: () => now,
      listPeriodAssignments: vi.fn<SendBulkRemindersDeps["listPeriodAssignments"]>(async () => [
        {
          id: "removed-1",
          raterId: USER_ID,
          raterType: "self",
          status: "pending",
          removedAt: "2026-12-20T10:00:00.000Z",
          lastRemindedAt: null,
        },
        {
          id: "null-rater",
          raterId: null,
          raterType: "self",
          status: "pending",
          removedAt: null,
          lastRemindedAt: null,
        },
        {
          id: "not-completed-1",
          raterId: USER_TWO,
          raterType: "self",
          status: "not_completed",
          removedAt: null,
          lastRemindedAt: null,
        },
        {
          id: "completed-1",
          raterId: USER_TWO,
          raterType: "teammate",
          status: "completed",
          removedAt: null,
          lastRemindedAt: null,
        },
        {
          id: "valid-1",
          raterId: USER_THREE,
          raterType: "member_to_program_team",
          status: "draft",
          removedAt: null,
          lastRemindedAt: null,
        },
      ]),
    });

    expect(await sendBulkReminders(PERIOD_ID, deps)).toEqual({
      ok: true,
      data: { sent: 1, skipped: 0 },
    });
    expect(deps.insertReminderNotifications).toHaveBeenCalledExactlyOnceWith([
      { userId: USER_THREE, periodId: PERIOD_ID, remainingCount: 1 },
    ]);
    expect(deps.markParticipantTasksReminded).toHaveBeenCalledExactlyOnceWith({
      periodId: PERIOD_ID,
      raterIds: [USER_THREE],
      remindedAtIso: now.toISOString(),
    });
  });

  it("still returns ok: true and logs when markParticipantTasksReminded fails after insert", async () => {
    const stampError = new Error("update failed");
    const deps = makeBulkDeps({
      now: () => new Date("2026-12-23T07:00:00.000Z"),
      listPeriodAssignments: vi.fn<SendBulkRemindersDeps["listPeriodAssignments"]>(async () => [
        {
          id: "u1-self",
          raterId: USER_ID,
          raterType: "self",
          status: "pending",
          removedAt: null,
          lastRemindedAt: null,
        },
      ]),
      markParticipantTasksReminded: vi.fn(async () => {
        throw stampError;
      }),
    });

    expect(await sendBulkReminders(PERIOD_ID, deps)).toEqual({
      ok: true,
      data: { sent: 1, skipped: 0 },
    });
    expect(deps.insertReminderNotifications).toHaveBeenCalledTimes(1);
    expect(deps.logError).toHaveBeenCalledWith(stampError);
  });

  it("computes the start of the Europe/Istanbul day across midnight boundaries", () => {
    expect(startOfIstanbulDayIso(new Date("2026-12-23T10:00:00.000Z"))).toBe(
      "2026-12-22T21:00:00.000Z",
    );
    expect(startOfIstanbulDayIso(new Date("2026-12-22T21:30:00.000Z"))).toBe(
      "2026-12-22T21:00:00.000Z",
    );
    expect(startOfIstanbulDayIso(new Date("2026-12-22T20:59:59.000Z"))).toBe(
      "2026-12-21T21:00:00.000Z",
    );
  });

  it("does not insert when all pending participants were already reminded today", async () => {
    const deps = makeBulkDeps({
      now: () => new Date("2026-12-23T07:00:00.000Z"),
      listPeriodAssignments: vi.fn<SendBulkRemindersDeps["listPeriodAssignments"]>(async () => [
        {
          id: "u1-self",
          raterId: USER_ID,
          raterType: "self",
          status: "pending",
          removedAt: null,
          lastRemindedAt: "2026-12-23T06:00:00.000Z",
        },
      ]),
    });

    expect(await sendBulkReminders(PERIOD_ID, deps)).toEqual({
      ok: true,
      data: { sent: 0, skipped: 1 },
    });
    expect(deps.insertReminderNotifications).not.toHaveBeenCalled();
    expect(deps.markParticipantTasksReminded).not.toHaveBeenCalled();
  });

  it("formats bulk reminder result messages", () => {
    expect(formatBulkReminderResultMessage({ sent: 8, skipped: 2 })).toBe(
      "8 kişiye hatırlatma gönderildi. 2 kişi bugün zaten hatırlatılmıştı.",
    );
    expect(formatBulkReminderResultMessage({ sent: 5, skipped: 0 })).toBe(
      "5 kişiye hatırlatma gönderildi.",
    );
    expect(formatBulkReminderResultMessage({ sent: 0, skipped: 3 })).toBe(
      "Hatırlatma gönderilmedi. 3 kişi bugün zaten hatırlatılmıştı.",
    );
    expect(formatBulkReminderResultMessage({ sent: 0, skipped: 0 })).toBe(
      REMINDER_MESSAGES.noOneToRemind,
    );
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

describe("team reminders (Efe rev47)", () => {
  const TEAM_ROWS: Awaited<ReturnType<SendBulkRemindersDeps["listPeriodAssignments"]>> = [
    { id: "t7-a", raterId: USER_ID, raterTeamId: 7, raterType: "self", status: "pending", removedAt: null, lastRemindedAt: null },
    { id: "t7-b", raterId: USER_ID, raterTeamId: 7, raterType: "teammate", status: "draft", removedAt: null, lastRemindedAt: null },
    { id: "t7-c", raterId: USER_TWO, raterTeamId: 7, raterType: "teammate", status: "pending", removedAt: null, lastRemindedAt: null },
    { id: "t7-m", raterId: "mentor-1", raterTeamId: 7, raterType: "mentor", status: "pending", removedAt: null, lastRemindedAt: null },
    { id: "t8-a", raterId: USER_THREE, raterTeamId: 8, raterType: "self", status: "pending", removedAt: null, lastRemindedAt: null },
    { id: "no-team", raterId: "lonely", raterTeamId: null, raterType: "self", status: "pending", removedAt: null, lastRemindedAt: null },
  ];

  it("keeps the rows of one team; null = people without a team", () => {
    expect(assignmentsOfTeam(TEAM_ROWS, 7).map((row) => row.id)).toEqual(["t7-a", "t7-b", "t7-c", "t7-m"]);
    expect(assignmentsOfTeam(TEAM_ROWS, null).map((row) => row.id)).toEqual(["no-team"]);
    expect(assignmentsOfTeam(TEAM_ROWS, 99)).toEqual([]);
  });

  it("reads the team key: a team id (number or digits) or none", () => {
    expect(teamReminderInputSchema.parse({ periodId: PERIOD_ID, teamId: "7" })).toEqual({ periodId: PERIOD_ID, teamId: 7 });
    expect(teamReminderInputSchema.parse({ periodId: PERIOD_ID, teamId: 7 })).toEqual({ periodId: PERIOD_ID, teamId: 7 });
    expect(teamReminderInputSchema.parse({ periodId: PERIOD_ID, teamId: "none" })).toEqual({ periodId: PERIOD_ID, teamId: null });
    for (const teamId of ["0", "-1", "7a", "", 1.5, null, undefined]) {
      expect(teamReminderInputSchema.safeParse({ periodId: PERIOD_ID, teamId }).success).toBe(false);
    }
    expect(teamReminderInputSchema.safeParse({ periodId: "bad", teamId: "7" }).success).toBe(false);
  });

  it("checks authorization first and validates the input before any read", async () => {
    const denied = makeBulkDeps({
      authorize: vi.fn(async () => ({ ok: false as const, message: AUTH_MESSAGES.forbidden })),
    });
    expect(await sendTeamReminders({ periodId: "x", teamId: "7" }, denied)).toEqual({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });
    expect(denied.authorize).toHaveBeenCalledWith("x");
    expect(denied.getPeriod).not.toHaveBeenCalled();

    const invalid = makeBulkDeps();
    expect(await sendTeamReminders({ periodId: PERIOD_ID, teamId: "7; drop" }, invalid)).toEqual({
      ok: false,
      message: REMINDER_MESSAGES.invalidInput,
    });
    expect(await sendTeamReminders("nope", invalid)).toEqual({ ok: false, message: REMINDER_MESSAGES.invalidInput });
    expect(invalid.getPeriod).not.toHaveBeenCalled();
  });

  it("reminds only that team's participants with pending tasks, even those reminded today (Efe rev51)", async () => {
    // USER_TWO was reminded today twice over: a notification and a stamped task.
    const rows = TEAM_ROWS.map((row) =>
      row.id === "t7-c" ? { ...row, lastRemindedAt: "2026-12-17T09:00:00.000Z" } : row,
    );
    const deps = makeBulkDeps({
      listPeriodAssignments: vi.fn(async () => rows),
      listPeriodReminderNotifications: vi.fn(async () => [{ userId: USER_TWO, createdAt: "2026-12-17T08:00:00.000Z" }]),
    });

    expect(await sendTeamReminders({ periodId: PERIOD_ID, teamId: "7" }, deps)).toEqual({
      ok: true,
      data: { sent: 2, skipped: 0 },
    });
    expect(deps.insertReminderNotifications).toHaveBeenCalledWith([
      { userId: USER_ID, periodId: PERIOD_ID, remainingCount: 2 },
      { userId: USER_TWO, periodId: PERIOD_ID, remainingCount: 1 },
    ]);
    // last_reminded_at is still stamped for everyone reminded.
    expect(deps.markParticipantTasksReminded).toHaveBeenCalledWith({
      periodId: PERIOD_ID,
      raterIds: [USER_ID, USER_TWO],
      remindedAtIso: "2026-12-17T12:00:00.000Z",
    });
    // Today's reminders are not needed for the team reminder.
    expect(deps.listPeriodReminderNotifications).not.toHaveBeenCalled();
    expect(formatBulkReminderResultMessage({ sent: 2, skipped: 0 })).toBe("2 kişiye hatırlatma gönderildi.");
  });

  it("the period-wide reminder still skips people reminded today (Efe rev51)", async () => {
    const deps = makeBulkDeps({
      listPeriodAssignments: vi.fn(async () => TEAM_ROWS),
      listPeriodReminderNotifications: vi.fn(async () => [{ userId: USER_TWO, createdAt: "2026-12-17T08:00:00.000Z" }]),
    });

    const result = await sendBulkReminders(PERIOD_ID, deps);
    expect(result).toEqual({ ok: true, data: { sent: 3, skipped: 1 } });
    const inserted = vi.mocked(deps.insertReminderNotifications).mock.calls[0]?.[0] ?? [];
    expect(inserted.map((row) => row.userId)).not.toContain(USER_TWO);
  });

  it("says nobody to remind when the team has no pending participant task, and keeps the period rules", async () => {
    const empty = makeBulkDeps({ listPeriodAssignments: vi.fn(async () => TEAM_ROWS) });
    expect(await sendTeamReminders({ periodId: PERIOD_ID, teamId: 99 }, empty)).toEqual({
      ok: false,
      message: REMINDER_MESSAGES.noOneToRemind,
    });
    expect(empty.insertReminderNotifications).not.toHaveBeenCalled();

    const closed = makeBulkDeps({ getPeriod: vi.fn(async () => ({ id: PERIOD_ID, status: "closed" as const })) });
    expect(await sendTeamReminders({ periodId: PERIOD_ID, teamId: "7" }, closed)).toEqual({
      ok: false,
      message: REMINDER_MESSAGES.onlyActiveAllowed,
    });
  });
});
