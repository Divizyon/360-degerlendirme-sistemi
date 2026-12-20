import { describe, expect, it, vi } from "vitest";

import { PARTICIPANT_MESSAGES, SPRINT_MESSAGES } from "./schemas";
import { addSprintParticipants, removeSprintParticipant, type SprintParticipantDeps } from "./sprint-participants";

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const C = "33333333-3333-3333-3333-333333333333";
// 20 Aralık 2026 in Turkey.
const NOW = new Date("2026-12-20T09:00:00Z");

function fakeDeps(overrides: Partial<SprintParticipantDeps> = {}) {
  return {
    authorize: vi.fn<SprintParticipantDeps["authorize"]>(async () => ({ ok: true, userId: "me" })),
    authorizeSquadCreate: vi.fn<SprintParticipantDeps["authorizeSquadCreate"]>(async () => ({ ok: true, userId: "me" })),
    getSprint: vi.fn<SprintParticipantDeps["getSprint"]>(async (id) => (id === 21 ? { id: 21, iterationId: 11, name: "360 deneme" } : null)),
    listSquads: vi.fn<SprintParticipantDeps["listSquads"]>(async () => [{ id: 9, key: "sprint-21", name: "360 Deneme" }]),
    insertSquad: vi.fn<SprintParticipantDeps["insertSquad"]>(async () => ({ id: 50 })),
    listUsers: vi.fn<SprintParticipantDeps["listUsers"]>(async (ids) => ids.map((id) => ({ id, isActive: true }))),
    listUserRoles: vi.fn<SprintParticipantDeps["listUserRoles"]>(async () => [
      { userId: A, key: "katilimci", appId: "degerlendirme", expiresAt: null },
      // A mentor role in another app does not count.
      { userId: B, key: "mentor", appId: "marketplace", expiresAt: null },
    ]),
    listMemberRows: vi.fn<SprintParticipantDeps["listMemberRows"]>(async () => [
      { userId: B, joinedOn: "2026-10-01", leftOn: "2026-11-01" },
      { userId: C, joinedOn: "2026-10-01", leftOn: null },
    ]),
    insertMembers: vi.fn<SprintParticipantDeps["insertMembers"]>(async () => undefined),
    rejoinMembers: vi.fn<SprintParticipantDeps["rejoinMembers"]>(async () => undefined),
    markLeft: vi.fn<SprintParticipantDeps["markLeft"]>(async () => undefined),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("addSprintParticipants", () => {
  it("inserts new people, brings back former ones and leaves active ones as they are", async () => {
    const deps = fakeDeps();
    expect(await addSprintParticipants({ sprintId: 21, userIds: [A, B, C, A] }, deps, NOW)).toEqual({
      ok: true,
      data: { added: 2, squadId: 9 },
    });
    expect(deps.authorize).toHaveBeenCalledWith("create");
    expect(deps.insertMembers).toHaveBeenCalledWith([{ squad_id: 9, user_id: A, member_role: "uye", joined_on: "2026-12-20" }]);
    expect(deps.rejoinMembers).toHaveBeenCalledWith(9, [B], "2026-12-20");
    expect(deps.insertSquad).not.toHaveBeenCalled();
  });

  it("creates the sprint's squad when there is none (with the squads permission)", async () => {
    const deps = fakeDeps({ listSquads: async () => [], listMemberRows: async () => [] });
    expect(await addSprintParticipants({ sprintId: 21, userIds: [A] }, deps, NOW)).toEqual({
      ok: true,
      data: { added: 1, squadId: 50 },
    });
    expect(deps.authorizeSquadCreate).toHaveBeenCalled();
    expect(deps.insertSquad).toHaveBeenCalledWith({ key: "sprint-21", name: "360 deneme", app_id: null });
    expect(deps.insertMembers).toHaveBeenCalledWith([{ squad_id: 50, user_id: A, member_role: "uye", joined_on: "2026-12-20" }]);
  });

  it("refuses without permission before reading or writing", async () => {
    const deps = fakeDeps({ authorize: async () => ({ ok: false, message: "Bu işlem için yetkiniz yok." }) });
    expect(await addSprintParticipants({ sprintId: 21, userIds: [A] }, deps, NOW)).toEqual({
      ok: false,
      message: "Bu işlem için yetkiniz yok.",
    });
    expect(deps.getSprint).not.toHaveBeenCalled();
    expect(deps.insertMembers).not.toHaveBeenCalled();

    const noSquadRight = fakeDeps({
      listSquads: async () => [],
      authorizeSquadCreate: async () => ({ ok: false, message: "Bu işlem için yetkiniz yok." }),
    });
    expect((await addSprintParticipants({ sprintId: 21, userIds: [A] }, noSquadRight, NOW)).ok).toBe(false);
    expect(noSquadRight.insertSquad).not.toHaveBeenCalled();
  });

  it("refuses mentors, program team, directors and inactive people (one role per person)", async () => {
    const mentor = fakeDeps({
      listUserRoles: async () => [{ userId: A, key: "mentor", appId: "degerlendirme", expiresAt: null }],
    });
    expect(await addSprintParticipants({ sprintId: 21, userIds: [A] }, mentor, NOW)).toEqual({
      ok: false,
      message: PARTICIPANT_MESSAGES.notEligible,
    });
    expect(mentor.insertMembers).not.toHaveBeenCalled();

    // An expired program team role no longer blocks.
    const expired = fakeDeps({
      listUserRoles: async () => [{ userId: A, key: "program_ekibi", appId: "degerlendirme", expiresAt: "2026-01-01T00:00:00Z" }],
      listMemberRows: async () => [],
    });
    expect((await addSprintParticipants({ sprintId: 21, userIds: [A] }, expired, NOW)).ok).toBe(true);

    const inactive = fakeDeps({ listUsers: async (ids) => ids.map((id) => ({ id, isActive: false })) });
    expect((await addSprintParticipants({ sprintId: 21, userIds: [A] }, inactive, NOW)).ok).toBe(false);

    const unknown = fakeDeps({ listUsers: async () => [] });
    expect((await addSprintParticipants({ sprintId: 21, userIds: [A] }, unknown, NOW)).ok).toBe(false);
  });

  it("checks the input with Zod", async () => {
    expect(await addSprintParticipants({ sprintId: 21, userIds: [] }, fakeDeps(), NOW)).toMatchObject({
      ok: false,
      message: PARTICIPANT_MESSAGES.pickSomeone,
    });
    expect(await addSprintParticipants({ sprintId: 21, userIds: ["nope"] }, fakeDeps(), NOW)).toMatchObject({
      ok: false,
      message: PARTICIPANT_MESSAGES.invalidPerson,
    });
    expect(await addSprintParticipants({ sprintId: 99, userIds: [A] }, fakeDeps(), NOW)).toEqual({
      ok: false,
      message: SPRINT_MESSAGES.sprintNotFound,
    });
  });
});

describe("removeSprintParticipant", () => {
  it("writes today's left_on on the active row (no delete)", async () => {
    const deps = fakeDeps();
    expect(await removeSprintParticipant({ sprintId: 21, userId: C }, deps, NOW)).toEqual({ ok: true, data: undefined });
    expect(deps.authorize).toHaveBeenCalledWith("update");
    expect(deps.markLeft).toHaveBeenCalledWith(9, C, "2026-12-20");
  });

  it("keeps left_on >= joined_on for someone whose start is later", async () => {
    const deps = fakeDeps({ listMemberRows: async () => [{ userId: C, joinedOn: "2026-12-22", leftOn: null }] });
    await removeSprintParticipant({ sprintId: 21, userId: C }, deps, NOW);
    expect(deps.markLeft).toHaveBeenCalledWith(9, C, "2026-12-22");
  });

  it("refuses without permission, and someone who is not an active participant", async () => {
    const denied = fakeDeps({ authorize: async () => ({ ok: false, message: "Bu işlem için yetkiniz yok." }) });
    expect((await removeSprintParticipant({ sprintId: 21, userId: C }, denied, NOW)).ok).toBe(false);
    expect(denied.markLeft).not.toHaveBeenCalled();

    const former = fakeDeps();
    expect(await removeSprintParticipant({ sprintId: 21, userId: B }, former, NOW)).toEqual({
      ok: false,
      message: PARTICIPANT_MESSAGES.notMember,
    });
    expect(former.markLeft).not.toHaveBeenCalled();
  });
});
