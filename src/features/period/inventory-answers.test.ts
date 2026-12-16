import { describe, expect, it, type Mock, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  INVENTORY_ANSWERS_MESSAGES,
  type InventoryAnswersDeps,
  type InventoryPeriodInfo,
  loadInventoryAnswers,
} from "./inventory-answers";

const PERIOD_ID = "00000000-0000-4000-8000-000000000101";

const period: InventoryPeriodInfo = {
  source: "baseline_inventory",
  title: null,
  sprintName: "Sprint 1",
  teamId: 11,
  teamName: "Takım A",
  // 1 December 00:30 in Turkey, still 30 November in UTC.
  startsAt: "2026-11-30T21:30:00+00:00",
  status: "draft",
  resultStatus: "pending",
};

type FakeDeps = { [K in keyof InventoryAnswersDeps]: Mock<InventoryAnswersDeps[K]> };

const member = (userId: string, joinedOn: string, leftOn: string | null = null) => ({
  userId,
  squadId: 11,
  joinedOn,
  leftOn,
});

function fakeDeps(overrides: Partial<FakeDeps> = {}): FakeDeps {
  return {
    authorize: vi.fn<InventoryAnswersDeps["authorize"]>(async () => ({ ok: true, userId: "pt" })),
    getPeriod: vi.fn<InventoryAnswersDeps["getPeriod"]>(async () => period),
    listSelfAssignments: vi.fn<InventoryAnswersDeps["listSelfAssignments"]>(async () => [
      { userId: "ada", status: "completed", completedAt: "2026-12-02T09:00:00+00:00" },
    ]),
    listTeamMemberships: vi.fn<InventoryAnswersDeps["listTeamMemberships"]>(async () => [
      member("ada", "2026-10-01"),
      member("cem", "2026-12-01"),
    ]),
    listUsersByIds: vi.fn<InventoryAnswersDeps["listUsersByIds"]>(async (ids) =>
      ids.map((id) => ({ id, name: id, surname: "Örnek" })),
    ),
    logError: vi.fn<InventoryAnswersDeps["logError"]>(),
    ...overrides,
  };
}

async function load(deps: FakeDeps) {
  const result = await loadInventoryAnswers(PERIOD_ID, deps);
  if (!result.ok) throw new Error(result.message);
  return result.data;
}

describe("loadInventoryAnswers", () => {
  it("lists the team of the first day (Turkey time), missing people first (AC4)", async () => {
    const data = await load(fakeDeps());

    expect(data).toMatchObject({
      name: "Sprint 1 – Takım A başlangıç envanteri",
      displayStatus: "draft",
      importedCount: 1,
      importHref: `/aktarim/baslangic-envanteri?donem=${PERIOD_ID}`,
      missingIsFinal: false,
    });
    expect(data.rows.map((row) => [row.userId, row.isImported])).toEqual([
      ["cem", false],
      ["ada", true],
    ]);
  });

  it("leaves out people not in the team that day, unless they have answers", async () => {
    const data = await load(
      fakeDeps({
        listTeamMemberships: vi.fn<InventoryAnswersDeps["listTeamMemberships"]>(async () => [
          member("left", "2026-10-01", "2026-11-15"),
          member("later", "2026-12-05"),
        ]),
      }),
    );

    expect(data.rows).toEqual([expect.objectContaining({ userId: "ada", isImported: true, isOutsideTeam: true })]);
  });

  it("does not count an assignment that is not completed", async () => {
    const data = await load(
      fakeDeps({
        listSelfAssignments: vi.fn<InventoryAnswersDeps["listSelfAssignments"]>(async () => [
          { userId: "ada", status: "pending", completedAt: null },
        ]),
      }),
    );
    expect(data.importedCount).toBe(0);
  });

  it("shows an older period without sprint and team by its title", async () => {
    const data = await load(
      fakeDeps({
        getPeriod: vi.fn<InventoryAnswersDeps["getPeriod"]>(async () => ({
          ...period,
          title: "Eski envanter",
          sprintName: null,
          teamId: null,
          teamName: null,
        })),
      }),
    );
    expect(data.name).toBe("Eski envanter");
    expect(data.rows).toEqual([expect.objectContaining({ userId: "ada", isOutsideTeam: false })]);
  });

  it("offers no import once the results are published", async () => {
    const data = await load(
      fakeDeps({
        getPeriod: vi.fn<InventoryAnswersDeps["getPeriod"]>(async () => ({
          ...period,
          status: "closed",
          resultStatus: "published",
        })),
      }),
    );
    expect(data).toMatchObject({ importHref: null, missingIsFinal: true });
  });

  it("answers 'not found' for a bad id, a missing period and a period that is not an inventory", async () => {
    const notFound = { ok: false, message: INVENTORY_ANSWERS_MESSAGES.notFound };
    const missing = fakeDeps({ getPeriod: vi.fn<InventoryAnswersDeps["getPeriod"]>(async () => null) });
    const system = fakeDeps({
      getPeriod: vi.fn<InventoryAnswersDeps["getPeriod"]>(async () => ({ ...period, source: "system" })),
    });

    expect(await loadInventoryAnswers("x", fakeDeps())).toEqual(notFound);
    expect(await loadInventoryAnswers(PERIOD_ID, missing)).toEqual(notFound);
    expect(await loadInventoryAnswers(PERIOD_ID, system)).toEqual(notFound);
    expect(system.listSelfAssignments).not.toHaveBeenCalled();
  });

  it("reads nothing when denied", async () => {
    const deps = fakeDeps({
      authorize: vi.fn<InventoryAnswersDeps["authorize"]>(async () => ({
        ok: false,
        message: AUTH_MESSAGES.forbidden,
      })),
    });
    expect(await loadInventoryAnswers(PERIOD_ID, deps)).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.getPeriod).not.toHaveBeenCalled();
  });

  it("logs a database error and shows a plain message", async () => {
    const error = new Error("db down");
    const deps = fakeDeps({
      listSelfAssignments: vi.fn<InventoryAnswersDeps["listSelfAssignments"]>(async () => Promise.reject(error)),
    });
    expect(await loadInventoryAnswers(PERIOD_ID, deps)).toEqual({
      ok: false,
      message: INVENTORY_ANSWERS_MESSAGES.systemError,
    });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });
});
