import { describe, expect, it, vi, type Mock } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";
import { RATER_TYPES } from "@/lib/rater-types";

import { updatePeriod, type UpdatePeriodDeps } from "./edit-period";
import { EDIT_MESSAGES, MESSAGES } from "./period-messages";

// Fixed "now": 5 December 2026, 12:00 Turkey time.
const NOW = new Date("2026-12-05T09:00:00Z");
const PERIOD_ID = "00000000-0000-4000-8000-000000000101";
const OTHER_PERIOD_ID = "00000000-0000-4000-8000-000000000202";

const validInput = {
  sprintId: "12",
  teamId: "34",
  startsAt: "2026-12-07T09:00",
  endsAt: "2026-12-10T23:59",
};

function uniqueViolation() {
  return Object.assign(new Error("duplicate key value"), { code: "23505" });
}

type Deps = Required<UpdatePeriodDeps>;
type FakeDeps = {
  authorize: Mock<Deps["authorize"]>;
  findOpenPeriod: Mock<Deps["findOpenPeriod"]>;
  getPeriodScope: Mock<Deps["getPeriodScope"]>;
  nextRound: Mock<Deps["nextRound"]>;
  updateDraftPeriod: Mock<Deps["updateDraftPeriod"]>;
  now: Deps["now"];
  logError: Mock<Deps["logError"]>;
};

/** Fake deps for an allowed user, a draft period and no other open period. */
function fakeDeps(overrides: Partial<FakeDeps> = {}): FakeDeps {
  return {
    authorize: vi.fn<Deps["authorize"]>(async () => ({ ok: true, userId: "user-1" })),
    findOpenPeriod: vi.fn<Deps["findOpenPeriod"]>(async () => null),
    // The period is already in sprint 12, squad 34 (validInput): it keeps its round.
    getPeriodScope: vi.fn<Deps["getPeriodScope"]>(async () => ({ sprintId: 12, teamId: 34 })),
    nextRound: vi.fn<Deps["nextRound"]>(async () => 2),
    updateDraftPeriod: vi.fn<Deps["updateDraftPeriod"]>(async (id) => ({ id })),
    now: () => NOW,
    logError: vi.fn<Deps["logError"]>(),
    ...overrides,
  };
}

function denied(message: string) {
  return vi.fn<Deps["authorize"]>(async () => ({ ok: false, message }));
}

describe("updatePeriod", () => {
  it.each([
    AUTH_MESSAGES.notSignedIn,
    AUTH_MESSAGES.noRole,
    AUTH_MESSAGES.forbidden,
  ])(
    "returns the authorization denial message as-is (%s) and touches nothing else",
    async (message) => {
      const deps = fakeDeps({ authorize: denied(message) });

      const result = await updatePeriod(PERIOD_ID, validInput, deps);

      expect(result).toEqual({ ok: false, message });
      expect(deps.findOpenPeriod).not.toHaveBeenCalled();
      expect(deps.updateDraftPeriod).not.toHaveBeenCalled();
      expect(deps.logError).not.toHaveBeenCalled();
    },
  );

  it("rejects without permission, before validating id or input", async () => {
    const deps = fakeDeps({ authorize: denied(AUTH_MESSAGES.forbidden) });

    const result = await updatePeriod("not-a-uuid", {}, deps);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(deps.findOpenPeriod).not.toHaveBeenCalled();
    expect(deps.updateDraftPeriod).not.toHaveBeenCalled();
  });

  it.each([["not-a-uuid"], [""], [42], [undefined]])(
    "answers 'not found' for an id that is not a uuid: %s",
    async (periodId) => {
      const deps = fakeDeps();

      const result = await updatePeriod(periodId, validInput, deps);

      expect(result).toEqual({ ok: false, message: EDIT_MESSAGES.notFound });
      expect(deps.findOpenPeriod).not.toHaveBeenCalled();
      expect(deps.updateDraftPeriod).not.toHaveBeenCalled();
    },
  );

  it("returns field errors with the same rules as creating a period", async () => {
    const deps = fakeDeps();

    const result = await updatePeriod(
      PERIOD_ID,
      { ...validInput, sprintId: "", endsAt: "2026-12-06T09:00" },
      deps,
    );

    expect(result).toEqual({
      ok: false,
      message: MESSAGES.invalidForm,
      fieldErrors: {
        sprintId: ["Sprint seçimi zorunludur."],
        endsAt: ["Bitiş, başlangıçtan sonra olmalıdır."],
      },
    });
    expect(deps.findOpenPeriod).not.toHaveBeenCalled();
    expect(deps.updateDraftPeriod).not.toHaveBeenCalled();
  });

  it("uses the injected now for the past end date rule", async () => {
    const deps = fakeDeps();

    const result = await updatePeriod(
      PERIOD_ID,
      { ...validInput, startsAt: "2026-12-01T09:00", endsAt: "2026-12-05T11:59" },
      deps,
    );

    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { endsAt: ["Bitiş tarihi geçmişte olamaz."] },
    });
  });

  it("a system period has no open-period check (several evaluations per sprint, Efe 21 Ara)", async () => {
    const deps = fakeDeps({
      findOpenPeriod: vi.fn<Deps["findOpenPeriod"]>(async () => ({ id: OTHER_PERIOD_ID })),
    });

    const result = await updatePeriod(PERIOD_ID, validInput, deps);

    expect(result).toEqual({ ok: true, data: { id: PERIOD_ID } });
    expect(deps.findOpenPeriod).not.toHaveBeenCalled();
    // Same sprint and squad: the round stays, none is asked for.
    expect(deps.nextRound).not.toHaveBeenCalled();
    expect(deps.updateDraftPeriod.mock.calls[0][2]).not.toHaveProperty("round");
  });

  it("moved to another sprint or squad, it takes the next round there", async () => {
    const deps = fakeDeps({ getPeriodScope: vi.fn<Deps["getPeriodScope"]>(async () => ({ sprintId: 12, teamId: 99 })) });

    await updatePeriod(PERIOD_ID, validInput, deps);

    expect(deps.nextRound).toHaveBeenCalledWith(12, 34, "system");
    expect(deps.updateDraftPeriod.mock.calls[0][2]).toMatchObject({ team_id: 34, round: 2 });
  });

  it("moved, a parallel save with the same round gets one retry, then a try-again message", async () => {
    const moved = { getPeriodScope: vi.fn<Deps["getPeriodScope"]>(async () => ({ sprintId: 1, teamId: 2 })) };
    const once = fakeDeps({
      ...moved,
      nextRound: vi.fn<Deps["nextRound"]>().mockResolvedValueOnce(2).mockResolvedValueOnce(3),
      updateDraftPeriod: vi
        .fn<Deps["updateDraftPeriod"]>()
        .mockRejectedValueOnce(uniqueViolation())
        .mockResolvedValueOnce({ id: PERIOD_ID }),
    });
    expect(await updatePeriod(PERIOD_ID, validInput, once)).toEqual({ ok: true, data: { id: PERIOD_ID } });
    expect(once.updateDraftPeriod.mock.calls.map((call) => call[2].round)).toEqual([2, 3]);

    const always = fakeDeps({
      ...moved,
      updateDraftPeriod: vi.fn<Deps["updateDraftPeriod"]>(async () => {
        throw uniqueViolation();
      }),
    });
    expect(await updatePeriod(PERIOD_ID, validInput, always)).toEqual({ ok: false, message: MESSAGES.roundConflict });
    expect(always.updateDraftPeriod).toHaveBeenCalledTimes(2);
  });

  it("answers 'not found or no longer a draft' when the period is not visible", async () => {
    const deps = fakeDeps({ getPeriodScope: vi.fn<Deps["getPeriodScope"]>(async () => null) });
    expect(await updatePeriod(PERIOD_ID, validInput, deps)).toEqual({
      ok: false,
      message: EDIT_MESSAGES.notFoundOrNotDraft,
    });
    expect(deps.updateDraftPeriod).not.toHaveBeenCalled();
  });

  it("saves the changes and returns the id", async () => {
    const deps = fakeDeps();

    const result = await updatePeriod(PERIOD_ID, validInput, deps);

    expect(result).toEqual({ ok: true, data: { id: PERIOD_ID } });
    expect(deps.updateDraftPeriod).toHaveBeenCalledTimes(1);
    // Turkey time (UTC+3) is stored as UTC; ids are numbers; no status or created_by.
    expect(deps.updateDraftPeriod.mock.calls[0]).toStrictEqual([
      PERIOD_ID,
      "system",
      {
        sprint_id: 12,
        team_id: 34,
        starts_at: "2026-12-07T06:00:00.000Z",
        ends_at: "2026-12-10T20:59:00.000Z",
        assignment_rater_types: [...RATER_TYPES],
        peer_count: 4,
      },
    ]);
  });

  it("expands partial relation selection and custom peerCount on draft update", async () => {
    const deps = fakeDeps();

    const result = await updatePeriod(
      PERIOD_ID,
      {
        ...validInput,
        relationGroups: ["peer", "program_team"],
        peerCount: "6",
      },
      deps,
    );

    expect(result).toEqual({ ok: true, data: { id: PERIOD_ID } });
    expect(deps.updateDraftPeriod.mock.calls[0]?.[2]).toMatchObject({
      assignment_rater_types: [
        "teammate",
        "program_team",
        "member_to_program_team",
      ],
      peer_count: 6,
    });
  });

  it("answers 'not found or no longer a draft' when no draft row was updated", async () => {
    const deps = fakeDeps({
      updateDraftPeriod: vi.fn<Deps["updateDraftPeriod"]>(async () => null),
    });

    const result = await updatePeriod(PERIOD_ID, validInput, deps);

    expect(result).toEqual({
      ok: false,
      message: "Dönem bulunamadı ya da artık taslak değil.",
    });
    expect(deps.logError).not.toHaveBeenCalled();
  });

  it("inventory: returns the conflict message when a parallel change wins (23505)", async () => {
    const findOpenPeriod = vi
      .fn<Deps["findOpenPeriod"]>()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: OTHER_PERIOD_ID });
    const deps = fakeDeps({
      findOpenPeriod,
      updateDraftPeriod: vi.fn<Deps["updateDraftPeriod"]>(async () => {
        throw uniqueViolation();
      }),
    });

    const result = await updatePeriod(PERIOD_ID, { ...validInput, source: "end_inventory", relationGroups: [], peerCount: "" }, deps);

    expect(result).toEqual({
      ok: false,
      message: MESSAGES.inventoryConflict,
      existingPeriodId: OTHER_PERIOD_ID,
    });
    expect(findOpenPeriod).toHaveBeenNthCalledWith(2, 12, 34, "end_inventory", PERIOD_ID);
    expect(deps.logError).not.toHaveBeenCalled();
  });

  describe("inventory period (CU-z8r3fece71)", () => {
    const inventoryInput = { ...validInput, source: "end_inventory", relationGroups: [], peerCount: "" };

    it("updates only a period of that source and leaves the peer count alone", async () => {
      const deps = fakeDeps();

      expect(await updatePeriod(PERIOD_ID, inventoryInput, deps)).toEqual({ ok: true, data: { id: PERIOD_ID } });
      expect(deps.findOpenPeriod).toHaveBeenCalledWith(12, 34, "end_inventory", PERIOD_ID);
      expect(deps.updateDraftPeriod.mock.calls[0]).toStrictEqual([
        PERIOD_ID,
        "end_inventory",
        {
          sprint_id: 12,
          team_id: 34,
          starts_at: "2026-12-07T06:00:00.000Z",
          ends_at: "2026-12-10T20:59:00.000Z",
          assignment_rater_types: ["self"],
        },
      ]);
    });

    it("explains the database rule when an inventory with answers gets another iteration", async () => {
      const deps = fakeDeps({
        updateDraftPeriod: vi.fn<Deps["updateDraftPeriod"]>(async () => {
          throw Object.assign(new Error("rule"), { code: "P0001" });
        }),
      });

      expect(await updatePeriod(PERIOD_ID, inventoryInput, deps)).toEqual({
        ok: false,
        message: EDIT_MESSAGES.inventoryHasAnswers,
      });
    });
  });

  it("inventory: still returns the conflict message if the id cannot be looked up after 23505", async () => {
    const findOpenPeriod = vi
      .fn<Deps["findOpenPeriod"]>()
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error("connection lost"));
    const deps = fakeDeps({
      findOpenPeriod,
      updateDraftPeriod: vi.fn<Deps["updateDraftPeriod"]>(async () => {
        throw uniqueViolation();
      }),
    });

    const result = await updatePeriod(PERIOD_ID, { ...validInput, source: "end_inventory", relationGroups: [], peerCount: "" }, deps);

    expect(result).toEqual({ ok: false, message: MESSAGES.inventoryConflict });
  });

  it("hides unexpected update errors behind a generic message and logs them", async () => {
    const error = Object.assign(new Error("relation does not exist"), { code: "42P01" });
    const deps = fakeDeps({
      updateDraftPeriod: vi.fn<Deps["updateDraftPeriod"]>(async () => {
        throw error;
      }),
    });

    const result = await updatePeriod(PERIOD_ID, validInput, deps);

    expect(result).toEqual({ ok: false, message: EDIT_MESSAGES.unexpected });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });

  it("hides an error thrown by the permission check", async () => {
    const error = new Error("Could not check permission: timeout");
    const deps = fakeDeps({
      authorize: vi.fn<Deps["authorize"]>(async () => {
        throw error;
      }),
    });

    const result = await updatePeriod(PERIOD_ID, validInput, deps);

    expect(result).toEqual({ ok: false, message: EDIT_MESSAGES.unexpected });
    expect(deps.logError).toHaveBeenCalledWith(error);
    expect(deps.updateDraftPeriod).not.toHaveBeenCalled();
  });
});
