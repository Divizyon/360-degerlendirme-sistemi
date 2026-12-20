import { describe, expect, it } from "vitest";

import {
  buildRosterEntries,
  countByKind,
  filterEntries,
  initials,
  mainSquads,
  rosterHref,
  buildPersonDetail,
  currentMainSquadId,
  visibleEntries,
  matchesQuery,
  parseRosterFilters,
  type Person,
  type RosterData,
} from "./roster";

function person(n: number, name: string, surname: string, extra: Partial<Person> = {}): Person {
  const id = String(n).padStart(2, "0");
  return {
    id: `u${id}`,
    name,
    surname,
    email: `tribe-${id}@example.com`,
    isActive: true,
    squadRole: null,
    ...extra,
  };
}

const data: RosterData = {
  squads: [
    { id: 1, key: "squad-01", name: "Divizyon Günlüğü" },
    { id: 2, key: "squad-02", name: "360° Değerlendirme" },
  ],
  people: [
    person(8, "Zeynep", "Sınamaoğlu", { squadRole: "engineering" }),
    person(1, "Şükran", "Deneme", { squadRole: "product_owner" }),
    person(0, "Ömer Faruk", "Testoğlu"),
    { ...person(90, "Demo", "Direktör"), email: "demo+direktor@example.com" },
    { ...person(91, "Ali", "Mentor"), email: "mentor@example.com", isActive: false },
    { ...person(92, "Kimse", "Değil"), email: "other@example.com" },
  ],
  memberships: [
    { squadId: 1, userId: "u08", memberRole: "uye" },
    { squadId: 2, userId: "u01", memberRole: "uye" },
    { squadId: 2, userId: "u91", memberRole: "mentor" },
  ],
  roles: [
    { userId: "u00", role: "program_ekibi" },
    { userId: "u90", role: "direktor" },
    { userId: "u91", role: "mentor" },
  ],
};

describe("buildRosterEntries", () => {
  const entries = buildRosterEntries(data);

  it("lists role holders and role-less squad members, sorted by name (Turkish)", () => {
    expect(entries.map((e) => `${e.person.name} ${e.person.surname}`)).toEqual([
      "Ali Mentor",
      "Demo Direktör",
      "Ömer Faruk Testoğlu",
      "Şükran Deneme",
      "Zeynep Sınamaoğlu",
    ]);
  });

  it("derives the kind: role first, otherwise an 'uye' squad member is a participant", () => {
    const byName = Object.fromEntries(entries.map((e) => [e.person.name, e]));
    expect(byName["Zeynep"].kind).toBe("katilimci");
    expect(byName["Ömer Faruk"].kind).toBe("program_ekibi");
    expect(byName["Demo"].kind).toBe("direktor");
    expect(byName["Ali"].kind).toBe("mentor");
  });

  it("shows squad for participants and squad mentors, role only for participants, titles for the program team", () => {
    const byName = Object.fromEntries(entries.map((e) => [e.person.name, e]));
    expect(byName["Şükran"]).toMatchObject({ squads: ["360° Değerlendirme"], squadRole: "product_owner" });
    expect(byName["Ali"]).toMatchObject({ squads: ["360° Değerlendirme"], squadRole: null });
    expect(byName["Demo"]).toMatchObject({ squads: [], squadRole: null, title: null });
    expect(byName["Ömer Faruk"].title).toBe("Tribe Lead · Teknik Liderlik");
  });

  it("counts per kind", () => {
    expect(countByKind(entries)).toEqual({ all: 5, katilimci: 2, program_ekibi: 1, direktor: 1, mentor: 1 });
  });
});

describe("filters", () => {
  it("reads tur and q; unknown kinds mean all", () => {
    expect(parseRosterFilters({ tur: "mentor", q: "  ali ", pasif: "1" })).toEqual({
      kind: "mentor",
      query: "ali",
      showInactive: true,
    });
    expect(parseRosterFilters({ tur: "boss", pasif: "evet" })).toEqual({ kind: null, query: "", showInactive: false });
  });

  it("filters by kind and by name (Turkish case-insensitive)", () => {
    const entries = buildRosterEntries(data);
    expect(filterEntries(entries, { kind: "katilimci", query: "", showInactive: false })).toHaveLength(2);
    expect(filterEntries(entries, { kind: null, query: "SINAMAOĞLU", showInactive: false }).map((e) => e.person.name)).toEqual(["Zeynep"]);
    expect(filterEntries(entries, { kind: "mentor", query: "zeynep", showInactive: false })).toEqual([]);
  });

  it("builds list links that keep the other filters", () => {
    expect(rosterHref("/katilimcilar", { kind: null, query: "", showInactive: false })).toBe("/katilimcilar");
    expect(rosterHref("/katilimcilar", { kind: "mentor", query: "ali", showInactive: true })).toBe(
      "/katilimcilar?tur=mentor&q=ali&pasif=1",
    );
  });

  it("hides passive people unless asked", () => {
    const entries = buildRosterEntries(data);
    expect(visibleEntries(entries, false).map((e) => e.person.name)).not.toContain("Ali");
    expect(visibleEntries(entries, true)).toHaveLength(entries.length);
  });
});

describe("helpers", () => {
  it("builds initials with Turkish upper case", () => {
    expect(initials({ name: "ömer faruk", surname: "işık" })).toBe("Öİ");
  });

  it("matches full name", () => {
    expect(matchesQuery(person(1, "Şükran", "Deneme"), "şükran den")).toBe(true);
    expect(matchesQuery(person(1, "Şükran", "Deneme"), "ali")).toBe(false);
  });
});

describe("sprint squads (key sprint-<id>)", () => {
  const withSprint: RosterData = {
    ...data,
    squads: [...data.squads, { id: 9, key: "sprint-7", name: "Sprint 3" }],
    memberships: [...data.memberships, { squadId: 9, userId: "u08", memberRole: "uye" }],
  };

  it("are not main squads and do not show in the Squad column", () => {
    expect(mainSquads(withSprint.squads).map((s) => s.id)).toEqual([1, 2]);
    const zeynep = buildRosterEntries(withSprint).find((e) => e.person.name === "Zeynep");
    expect(zeynep?.squads).toEqual(["Divizyon Günlüğü"]);
  });
});

describe("buildPersonDetail", () => {
  const main = { id: 1, key: "squad-01", name: "Divizyon Günlüğü" };
  const old = { id: 2, key: "squad-02", name: "360° Değerlendirme" };
  const sprint = { id: 9, key: "sprint-7", name: "Sprint 3" };
  const zeynep = person(8, "Zeynep", "Sınamaoğlu", { squadRole: "engineering" });

  it("shows a participant's active main squad, joining day, role and sprints", () => {
    const detail = buildPersonDetail({
      person: zeynep,
      role: null,
      memberships: [
        { squad: old, memberRole: "uye", joinedOn: "2026-09-01", leftOn: "2026-11-01" },
        { squad: main, memberRole: "uye", joinedOn: "2026-11-17", leftOn: null },
        { squad: sprint, memberRole: "uye", joinedOn: "2026-12-01", leftOn: null },
      ],
      assignmentCounts: { asRater: 3, asRatee: 5 },
    });
    expect(detail).toMatchObject({
      kind: "katilimci",
      squads: [{ name: "Divizyon Günlüğü", joinedOn: "2026-11-17" }],
      squadRole: "engineering",
      sprints: ["Sprint 3"],
      assignmentCounts: { asRater: 3, asRatee: 5 },
    });
  });

  it("uses the role for others and gives the program team's title", () => {
    const detail = buildPersonDetail({
      person: person(0, "Ömer Faruk", "Testoğlu", { squadRole: "qa" }),
      role: "program_ekibi",
      memberships: [],
      assignmentCounts: null,
    });
    expect(detail).toMatchObject({ kind: "program_ekibi", squads: [], squadRole: null, title: "Tribe Lead · Teknik Liderlik" });
  });

  it("finds the current main squad for the edit form", () => {
    expect(
      currentMainSquadId([
        { squad: sprint, memberRole: "uye", joinedOn: "2026-12-01", leftOn: null },
        { squad: main, memberRole: "uye", joinedOn: "2026-11-17", leftOn: null },
      ]),
    ).toBe(1);
    expect(currentMainSquadId([{ squad: main, memberRole: "uye", joinedOn: "2026-11-17", leftOn: "2026-12-01" }])).toBeNull();
  });
});

describe("passive people after Sil → pasif", () => {
  it("stay listed with the kind of their ended membership, without a squad", () => {
    const deactivated: RosterData = {
      ...data,
      people: [...data.people, person(30, "Arda", "Örnekçi", { isActive: false, squadRole: "engineering" })],
      memberships: [...data.memberships, { squadId: 1, userId: "u30", memberRole: "uye", leftOn: "2026-12-20" }],
    };
    const arda = buildRosterEntries(deactivated).find((e) => e.person.name === "Arda");
    expect(arda).toMatchObject({ kind: "katilimci", squads: [] });
    expect(visibleEntries(buildRosterEntries(deactivated), false).some((e) => e.person.name === "Arda")).toBe(false);
  });

  it("an active person with only ended memberships and no role is not listed", () => {
    const left: RosterData = {
      ...data,
      people: [...data.people, person(31, "Ali", "Denemeci")],
      memberships: [...data.memberships, { squadId: 1, userId: "u31", memberRole: "uye", leftOn: "2026-12-20" }],
    };
    expect(buildRosterEntries(left).some((e) => e.person.id === "u31")).toBe(false);
  });
});
