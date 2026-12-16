import { describe, expect, it, vi, type Mock } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";
import { RATER_TYPES } from "@/lib/rater-types";

import {
  loadPeriodForEdit,
  type LoadPeriodForEditDeps,
  type PeriodForEditRow,
} from "./load-period-for-edit";
import { EDIT_MESSAGES } from "./period-messages";
import { PERIOD_RELATION_GROUPS } from "./schemas";

const PERIOD_ID = "00000000-0000-4000-8000-000000000101";

const draftRow: PeriodForEditRow = {
  id: PERIOD_ID,
  source: "system",
  sprintId: 3,
  teamId: 11,
  startsAt: "2026-12-07T06:00:00+00:00",
  endsAt: "2026-12-10T20:59:00+00:00",
  status: "draft",
  assignmentRaterTypes: [...RATER_TYPES],
  peerCount: 4,
};

type Deps = Required<LoadPeriodForEditDeps>;
type FakeDeps = { [K in keyof Deps]: Mock<Deps[K]> };

/** Fake deps for an allowed user, a draft period and a few sample rows. */
function fakeDeps(overrides: Partial<FakeDeps> = {}): FakeDeps {
  return {
    authorize: vi.fn<Deps["authorize"]>(async () => ({ ok: true, userId: "user-1" })),
    getPeriod: vi.fn<Deps["getPeriod"]>(async () => draftRow),
    listSprints: vi.fn<Deps["listSprints"]>(async () => [
      { id: 1, name: "Sprint 1", startsOn: "2026-10-05" },
      { id: 3, name: "Sprint 3", startsOn: "2026-11-30" },
    ]),
    listTeams: vi.fn<Deps["listTeams"]>(async () => [
      { id: 20, name: "Zeta" },
      { id: 11, name: "Çınar" },
    ]),
    listTeamMemberCounts: vi.fn<Deps["listTeamMemberCounts"]>(async () => ({
      11: 3,
      20: 6,
    })),
    countActiveAssignments: vi.fn<Deps["countActiveAssignments"]>(async () => 0),
    logError: vi.fn<Deps["logError"]>(),
    ...overrides,
  };
}

describe("loadPeriodForEdit", () => {
  it.each([
    AUTH_MESSAGES.notSignedIn,
    AUTH_MESSAGES.noRole,
    AUTH_MESSAGES.forbidden,
  ])(
    "returns the authorization denial message as-is (%s) and reads nothing",
    async (message) => {
      const deps = fakeDeps({
        authorize: vi.fn<Deps["authorize"]>(async () => ({
          ok: false,
          message,
        })),
      });

      const result = await loadPeriodForEdit("not-a-uuid", deps);

      expect(result).toEqual({ ok: false, message });
      expect(deps.getPeriod).not.toHaveBeenCalled();
      expect(deps.listSprints).not.toHaveBeenCalled();
      expect(deps.listTeams).not.toHaveBeenCalled();
      expect(deps.logError).not.toHaveBeenCalled();
    },
  );

  it("answers 'not found' for an id that is not a uuid", async () => {
    const deps = fakeDeps();

    const result = await loadPeriodForEdit("123", deps);

    expect(result).toEqual({ ok: false, message: EDIT_MESSAGES.notFound });
    expect(deps.getPeriod).not.toHaveBeenCalled();
  });

  it("answers 'not found' when the period does not exist", async () => {
    const deps = fakeDeps({ getPeriod: vi.fn<Deps["getPeriod"]>(async () => null) });

    const result = await loadPeriodForEdit(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: EDIT_MESSAGES.notFound });
    expect(deps.listSprints).not.toHaveBeenCalled();
  });

  it.each([["active"], ["closed"]])(
    "answers 'only drafts' for a %s period and reads no list",
    async (status) => {
      const deps = fakeDeps({
        getPeriod: vi.fn<Deps["getPeriod"]>(async () => ({ ...draftRow, status })),
      });

      const result = await loadPeriodForEdit(PERIOD_ID, deps);

      expect(result).toEqual({ ok: false, message: EDIT_MESSAGES.notEditable });
      expect(deps.listSprints).not.toHaveBeenCalled();
      expect(deps.listTeams).not.toHaveBeenCalled();
    },
  );

  it("does not open an import period here (US 2.2.1)", async () => {
    const deps = fakeDeps({
      getPeriod: vi.fn<Deps["getPeriod"]>(async () => ({ ...draftRow, source: "peer_import", sprintId: null, teamId: null })),
    });

    expect(await loadPeriodForEdit(PERIOD_ID, deps)).toEqual({ ok: false, message: EDIT_MESSAGES.importPeriod });
  });

  it("opens a draft inventory period with its own source (CU-z8r3fece71)", async () => {
    const deps = fakeDeps({
      getPeriod: vi.fn<Deps["getPeriod"]>(async () => ({ ...draftRow, source: "end_inventory" })),
    });

    const result = await loadPeriodForEdit(PERIOD_ID, deps);

    expect(result.ok && result.data.period.values).toMatchObject({
      source: "end_inventory",
      sprintId: "3",
      teamId: "11",
    });
  });

  it("returns form values in Turkey time and the sorted lists", async () => {
    const deps = fakeDeps();

    const result = await loadPeriodForEdit(PERIOD_ID, deps);

    expect(result).toEqual({
      ok: true,
      data: {
        period: {
          id: PERIOD_ID,
          activeAssignmentCount: 0,
          values: {
            source: "system",
            title: "",
            sprintId: "3",
            teamId: "11",
            relationGroups: [...PERIOD_RELATION_GROUPS],
            peerCount: "4",
            startsAt: "2026-12-07T09:00",
            endsAt: "2026-12-10T23:59",
          },
        },
        sprints: [
          { id: "3", name: "Sprint 3" },
          { id: "1", name: "Sprint 1" },
        ],
        teams: [
          { id: "11", name: "Çınar", memberCount: 3 },
          { id: "20", name: "Zeta", memberCount: 6 },
        ],
      },
    });
    expect(deps.getPeriod).toHaveBeenCalledWith(PERIOD_ID);
  });

  it("treats single-direction legacy DB rater types as open groups and loads peerCount", async () => {
    const deps = fakeDeps({
      getPeriod: vi.fn<Deps["getPeriod"]>(async () => ({
        ...draftRow,
        assignmentRaterTypes: ["mentor", "member_to_program_team"],
        peerCount: 5,
      })),
    });

    const result = await loadPeriodForEdit(PERIOD_ID, deps);

    expect(result).toMatchObject({
      ok: true,
      data: {
        period: {
          values: {
            relationGroups: ["mentor", "program_team"],
            peerCount: "5",
          },
        },
      },
    });
  });

  it("includes activeAssignmentCount so the edit form can warn before changing settings", async () => {
    const deps = fakeDeps({
      countActiveAssignments: vi.fn<Deps["countActiveAssignments"]>(async () => 12),
    });

    const result = await loadPeriodForEdit(PERIOD_ID, deps);

    expect(result).toMatchObject({
      ok: true,
      data: {
        period: { activeAssignmentCount: 12 },
      },
    });
    expect(deps.countActiveAssignments).toHaveBeenCalledWith(PERIOD_ID);
  });

  it("leaves sprint and team empty when the period has none", async () => {
    const deps = fakeDeps({
      getPeriod: vi.fn<Deps["getPeriod"]>(async () => ({
        ...draftRow,
        sprintId: null,
        teamId: null,
      })),
    });

    const result = await loadPeriodForEdit(PERIOD_ID, deps);

    expect(result).toMatchObject({
      ok: true,
      data: { period: { values: { sprintId: "", teamId: "" } } },
    });
  });

  it("hides unexpected errors behind a generic message and logs them", async () => {
    const error = new Error("connection refused");
    const deps = fakeDeps({
      listTeams: vi.fn<Deps["listTeams"]>(async () => {
        throw error;
      }),
    });

    const result = await loadPeriodForEdit(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: EDIT_MESSAGES.loadFailed });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });

  it("hides an error thrown by the permission check", async () => {
    const error = new Error("Could not check permission: timeout");
    const deps = fakeDeps({
      authorize: vi.fn<Deps["authorize"]>(async () => {
        throw error;
      }),
    });

    const result = await loadPeriodForEdit(PERIOD_ID, deps);

    expect(result).toEqual({ ok: false, message: EDIT_MESSAGES.loadFailed });
    expect(deps.logError).toHaveBeenCalledWith(error);
  });
});
