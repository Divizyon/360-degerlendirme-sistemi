import { describe, expect, it } from "vitest";

import {
  loadSprintEdit,
  loadSprintParticipants,
  roleLabel,
  type LoadSprintEditDeps,
  type LoadSprintParticipantsDeps,
} from "./load-sprint-detail";

const SPRINT = { id: 21, iterationId: 11, name: "360 deneme", startsOn: "2026-12-14", endsOn: "2026-12-27" };
const NOW = new Date("2026-12-20T09:00:00Z");

function participantDeps(overrides: Partial<LoadSprintParticipantsDeps> = {}): LoadSprintParticipantsDeps {
  return {
    authorize: async () => ({ ok: true, userId: "me" }),
    canAddParticipants: async () => true,
    canRemoveParticipants: async () => false,
    getSprint: async (id) => (id === 21 ? SPRINT : null),
    listSquads: async () => [{ id: 9, key: "sprint-21", name: "360 deneme" }],
    listActiveParticipantIds: async () => ["u2"],
    listActiveUsers: async () => [
      { id: "u1", name: "Zeynep", surname: "Ak", isActive: true },
      { id: "u2", name: "Ali", surname: "Can", isActive: true },
      { id: "u3", name: "Mert", surname: "Mentor", isActive: true },
      { id: "u4", name: "Ayşe", surname: "Bal", isActive: true },
    ],
    listUsers: async () => [{ id: "u2", name: "Ali", surname: "Can", isActive: true }],
    listUserRoles: async () => [
      { userId: "u2", key: "katilimci", appId: "degerlendirme", expiresAt: null },
      { userId: "u3", key: "mentor", appId: "degerlendirme", expiresAt: null },
    ],
    ...overrides,
  };
}

describe("loadSprintParticipants", () => {
  it("lists the squad's members and the eligible candidates by name", async () => {
    const result = await loadSprintParticipants(21, participantDeps(), NOW);
    expect(result).toEqual({
      ok: true,
      data: {
        sprint: { id: 21, name: "360 deneme", iterationId: 11 },
        participants: [{ id: "u2", fullName: "Ali Can", roleLabel: "Katılımcı" }],
        // u2 is already in, u3 is a mentor.
        candidates: [
          { id: "u4", fullName: "Ayşe Bal" },
          { id: "u1", fullName: "Zeynep Ak" },
        ],
        canAdd: true,
        canRemove: false,
      },
    });
  });

  it("has no participants when the sprint has no squad yet, and null for an unknown sprint", async () => {
    const noSquad = await loadSprintParticipants(21, participantDeps({ listSquads: async () => [] }), NOW);
    expect(noSquad.ok && noSquad.data?.participants).toEqual([]);
    expect(await loadSprintParticipants(5, participantDeps(), NOW)).toEqual({ ok: true, data: null });
  });

  it("refuses without the role", async () => {
    const deps = participantDeps({ authorize: async () => ({ ok: false, message: "Yetki yok" }) });
    expect(await loadSprintParticipants(21, deps, NOW)).toEqual({ ok: false, message: "Yetki yok" });
  });
});

describe("loadSprintEdit", () => {
  const deps: LoadSprintEditDeps = {
    authorize: async () => ({ ok: true, userId: "me" }),
    canEditSprints: async () => true,
    getSprint: async (id) => (id === 21 ? SPRINT : null),
    getIteration: async () => ({ id: 11, name: "DENEME", startsOn: "2026-09-01", endsOn: "2027-01-31" }),
    listSprints: async () => [
      { id: 21, name: "360 deneme", startsOn: "2026-12-14", endsOn: "2026-12-27" },
      { id: 22, name: "Sonraki", startsOn: "2027-01-04", endsOn: "2027-01-17" },
    ],
  };

  it("returns the sprint and the other sprints of its program period", async () => {
    const result = await loadSprintEdit(21, deps);
    expect(result.ok && result.data?.otherSprints.map((sprint) => sprint.id)).toEqual([22]);
    expect(await loadSprintEdit(5, deps)).toEqual({ ok: true, data: null });
  });

  it("refuses someone who may not edit", async () => {
    expect((await loadSprintEdit(21, { ...deps, canEditSprints: async () => false })).ok).toBe(false);
  });
});

describe("roleLabel", () => {
  it("names the 360 role", () => {
    expect(roleLabel([])).toBe("Rol yok");
    expect(roleLabel(["katilimci"])).toBe("Katılımcı");
  });
});
