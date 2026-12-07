import { describe, expect, it, vi } from "vitest";

import {
  getAutomaticReminderTrigger,
  runAutomaticReminders,
  selectAutomaticReminderTargets,
  type AutoReminderAssignmentRow,
  type PeriodScheduleRow,
  type RunAutomaticRemindersDeps,
} from "./auto-reminders";

const ACTIVE_PERIOD: PeriodScheduleRow = {
  id: "p-1",
  status: "active",
  // 10 Dec 2026 09:00 Istanbul (UTC+3) -> 15 Dec 2026 18:00 Istanbul
  startsAt: "2026-12-10T06:00:00.000Z",
  endsAt: "2026-12-15T15:00:00.000Z",
};

describe("getAutomaticReminderTrigger (US 3.4.5 AC3)", () => {
  it("triggers on day 2 and the last day in Europe/Istanbul time, and skips other days", () => {
    // Day 1 (10 Dec Istanbul) -> null
    expect(
      getAutomaticReminderTrigger(ACTIVE_PERIOD, new Date("2026-12-10T10:00:00.000Z")),
    ).toBeNull();

    // Day 2 (11 Dec 00:30 Istanbul = 10 Dec 21:30 UTC) -> second_day
    expect(
      getAutomaticReminderTrigger(ACTIVE_PERIOD, new Date("2026-12-10T21:30:00.000Z")),
    ).toBe("second_day");

    // Day 3 (12 Dec Istanbul) -> null
    expect(
      getAutomaticReminderTrigger(ACTIVE_PERIOD, new Date("2026-12-12T10:00:00.000Z")),
    ).toBeNull();

    // Last day (15 Dec Istanbul) -> last_day
    expect(
      getAutomaticReminderTrigger(ACTIVE_PERIOD, new Date("2026-12-15T07:00:00.000Z")),
    ).toBe("last_day");
  });

  it("ignores draft and closed periods", () => {
    expect(
      getAutomaticReminderTrigger(
        { ...ACTIVE_PERIOD, status: "draft" },
        new Date("2026-12-11T09:00:00.000Z"),
      ),
    ).toBeNull();
    expect(
      getAutomaticReminderTrigger(
        { ...ACTIVE_PERIOD, status: "closed" },
        new Date("2026-12-15T09:00:00.000Z"),
      ),
    ).toBeNull();
  });
});

describe("selectAutomaticReminderTargets", () => {
  it("selects only incomplete active participants and skips anyone already reminded today", () => {
    const result = selectAutomaticReminderTargets({
      periodId: "p-1",
      trigger: "second_day",
      now: new Date("2026-12-11T09:00:00.000Z"),
      lastReminderByUserId: new Map([
        ["u-already", "2026-12-11T06:00:00.000Z"],
        ["u-yesterday", "2026-12-10T15:00:00.000Z"],
      ]),
      assignments: [
        // u-done: all completed -> excluded (AC2)
        {
          id: "a-1",
          raterId: "u-done",
          status: "completed",
          removedAt: null,
          lastRemindedAt: null,
        },
        // u-done: removed pending task -> excluded
        {
          id: "a-removed",
          raterId: "u-done",
          status: "pending",
          removedAt: "2026-12-10T10:00:00.000Z",
          lastRemindedAt: null,
        },
        // u-already: reminded today -> skipped for idempotency
        {
          id: "a-2",
          raterId: "u-already",
          status: "pending",
          removedAt: null,
          lastRemindedAt: null,
        },
        // u-yesterday: reminded yesterday -> eligible today with 2 remaining
        {
          id: "a-3",
          raterId: "u-yesterday",
          status: "pending",
          removedAt: null,
          lastRemindedAt: null,
        },
        {
          id: "a-4",
          raterId: "u-yesterday",
          status: "draft",
          removedAt: null,
          lastRemindedAt: null,
        },
      ],
    });

    expect(result.skippedAlreadyRemindedToday).toBe(1);
    expect(result.targets).toEqual([
      {
        periodId: "p-1",
        userId: "u-yesterday",
        trigger: "second_day",
        remainingCount: 2,
        assignmentIds: ["a-3", "a-4"],
      },
    ]);
  });
});

describe("runAutomaticReminders", () => {
  it("sends notifications and stamps last_reminded_at for eligible periods only", async () => {
    const insertReminderNotification = vi.fn(async () => undefined);
    const markAssignmentsReminded = vi.fn(async () => undefined);

    const deps: RunAutomaticRemindersDeps = {
      listActivePeriods: vi.fn(async (): Promise<PeriodScheduleRow[]> => [
        ACTIVE_PERIOD,
        {
          id: "p-other-day",
          status: "active",
          startsAt: "2026-12-08T06:00:00.000Z",
          endsAt: "2026-12-20T15:00:00.000Z",
        },
      ]),
      listPeriodAssignments: vi.fn(
        async (): Promise<AutoReminderAssignmentRow[]> => [
          {
            id: "a-1",
            raterId: "u-1",
            status: "pending",
            removedAt: null,
            lastRemindedAt: null,
          },
          {
            id: "a-2",
            raterId: "u-1",
            status: "draft",
            removedAt: null,
            lastRemindedAt: null,
          },
        ],
      ),
      listLastReminderTimestamps: vi.fn(async () => new Map()),
      insertReminderNotification,
      markAssignmentsReminded,
      now: () => new Date("2026-12-11T09:00:00.000Z"),
    };

    const summary = await runAutomaticReminders(deps);

    expect(summary).toEqual({
      processedPeriods: 1,
      sentCount: 1,
      skippedAlreadyRemindedToday: 0,
    });
    expect(insertReminderNotification).toHaveBeenCalledWith({
      userId: "u-1",
      periodId: "p-1",
      remainingCount: 2,
    });
    expect(markAssignmentsReminded).toHaveBeenCalledWith(
      ["a-1", "a-2"],
      "2026-12-11T09:00:00.000Z",
    );
  });
});
