import { describe, expect, it } from "vitest";

import { activeRoleKeysByUser, findSprintSquad, isParticipantCandidate, turkeyToday } from "./sprint-squad";

describe("findSprintSquad", () => {
  const sprint = { id: 21, name: "360 deneme" };

  it("finds the squad named like the sprint, ignoring case and spaces", () => {
    expect(findSprintSquad([{ id: 3, key: "a", name: " 360 DENEME " }], sprint)?.id).toBe(3);
    expect(findSprintSquad([{ id: 3, key: "a", name: "Başka" }], sprint)).toBeNull();
  });

  it("prefers the squad /sprintler created, then the lowest id", () => {
    const squads = [
      { id: 7, key: "b", name: "360 deneme" },
      { id: 5, key: "a", name: "360 deneme" },
    ];
    expect(findSprintSquad(squads, sprint)?.id).toBe(5);
    expect(findSprintSquad([...squads, { id: 9, key: "sprint-21", name: "360 deneme" }], sprint)?.id).toBe(9);
  });
});

describe("participant candidates", () => {
  it("allows active people without a mentor, program team or director role", () => {
    expect(isParticipantCandidate({ isActive: true }, [])).toBe(true);
    expect(isParticipantCandidate({ isActive: true }, ["katilimci"])).toBe(true);
    expect(isParticipantCandidate({ isActive: false }, [])).toBe(false);
    for (const key of ["mentor", "program_ekibi", "direktor"]) {
      expect(isParticipantCandidate({ isActive: true }, [key])).toBe(false);
    }
  });

  it("keeps only unexpired 360 roles", () => {
    const now = new Date("2026-12-20T09:00:00Z");
    const roles = activeRoleKeysByUser(
      [
        { userId: "a", key: "mentor", appId: "degerlendirme", expiresAt: null },
        { userId: "b", key: "mentor", appId: "marketplace", expiresAt: null },
        { userId: "c", key: "direktor", appId: "degerlendirme", expiresAt: "2026-12-01T00:00:00Z" },
      ],
      now,
    );
    expect(roles.get("a")).toEqual(["mentor"]);
    expect(roles.has("b")).toBe(false);
    expect(roles.has("c")).toBe(false);
  });

  it("uses the Turkey calendar day", () => {
    expect(turkeyToday(new Date("2026-12-19T22:30:00Z"))).toBe("2026-12-20");
  });
});
