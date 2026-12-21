import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/katilimcilar",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  buildParticipantDetailHref,
  filterAndSortParticipants,
  groupParticipantsByTeam,
  initialsOf,
  loadParticipantDirectory,
  type LoadParticipantDirectoryDeps,
} from "./directory";
import { ParticipantDirectoryView } from "./directory-view";

const NOW = new Date("2026-12-21T10:00:00.000Z");

function makeDeps(
  overrides: Partial<LoadParticipantDirectoryDeps> = {},
): LoadParticipantDirectoryDeps {
  return {
    authorize: async () => ({ ok: true, role: "program_ekibi" }),
    fetchIterations: async () => [
      { id: 8, name: "Güz 2026", startsOn: "2026-09-01", endsOn: "2027-01-31" },
    ],
    fetchPeriods: async () => [
      { id: "p1", iterationId: 8, sprintId: 101, teamId: 1, status: "active" },
      { id: "p2", iterationId: 8, sprintId: 102, teamId: 2, status: "closed" },
    ],
    fetchSprints: async () => [
      { id: 101, name: "SPR-01", startsOn: "2026-12-01" },
      { id: 102, name: "SPR-02", startsOn: "2026-12-15" },
    ],
    fetchParticipantLinks: async (periodIds) => {
      const all = [
        { periodId: "p1", participantId: "u-zeynep" },
        { periodId: "p1", participantId: "u-can" },
        { periodId: "p1", participantId: "u-mentor" },
        { periodId: "p1", participantId: "u-program" },
        { periodId: "p2", participantId: "u-can" },
        { periodId: "p2", participantId: "u-irem" },
      ];
      return all.filter((row) => periodIds.includes(row.periodId));
    },
    fetchUsers: async () => [
      { id: "u-zeynep", name: "Zeynep", surname: "Kaya" },
      { id: "u-can", name: "Can", surname: "Demir" },
      { id: "u-irem", name: "İrem", surname: "Yılmaz" },
      { id: "u-mentor", name: "Mert", surname: "Mentor" },
      { id: "u-program", name: "Pelin", surname: "Program" },
    ],
    fetchTeams: async () => [
      { id: 1, name: "Divizyon Günlüğü" },
      { id: 2, name: "Marketplace" },
    ],
    fetchSquadMembers: async () => [
      { userId: "u-zeynep", squadId: 1, memberRole: "uye" },
      { userId: "u-can", squadId: 1, memberRole: "uye" },
      { userId: "u-irem", squadId: 2, memberRole: "uye" },
      { userId: "u-mentor", squadId: 1, memberRole: "mentor" },
    ],
    fetchExcludedRoleUserIds: async () => ["u-program"],
    now: () => NOW,
    ...overrides,
  };
}

describe("initialsOf", () => {
  it("uses Turkish uppercase for first and last initials", () => {
    expect(initialsOf("irem ışık")).toBe("İI");
    expect(initialsOf("Deniz Aydın")).toBe("DA");
    expect(initialsOf("")).toBe("?");
  });
});

describe("filterAndSortParticipants", () => {
  it("deduplicates, excludes mentors/program roles, searches Turkish case-insensitively, and sorts tr", () => {
    const users = new Map([
      ["u1", { id: "u1", name: "Zeynep", surname: "Kaya" }],
      ["u2", { id: "u2", name: "İrem", surname: "Yılmaz" }],
      ["u3", { id: "u3", name: "Can", surname: "Demir" }],
      ["u4", { id: "u4", name: "Mentor", surname: "Biri" }],
    ]);
    const result = filterAndSortParticipants({
      participantIds: ["u1", "u2", "u1", "u3", "u4"],
      usersById: users,
      teamByUserId: new Map([["u2", { id: "2", name: "Marketplace" }]]),
      excludedUserIds: new Set(["u4"]),
      searchQuery: "iReM",
    });

    expect(result.totalInScope).toBe(3);
    expect(result.participants).toEqual([
      {
        id: "u2",
        fullName: "İrem Yılmaz",
        initials: "İY",
        teamId: "2",
        teamName: "Marketplace",
      },
    ]);
  });

  it("groups participants alphabetically by team with unassigned last", () => {
    const groups = groupParticipantsByTeam([
      { id: "u3", fullName: "Veli", initials: "V", teamId: null, teamName: null },
      { id: "u2", fullName: "İrem", initials: "İ", teamId: "2", teamName: "Marketplace" },
      { id: "u1", fullName: "Can", initials: "C", teamId: "1", teamName: "Divizyon Günlüğü" },
      { id: "u4", fullName: "Zeynep", initials: "Z", teamId: "1", teamName: "Divizyon Günlüğü" },
    ]);

    expect(groups.map((g) => [g.teamName, g.participants.length])).toEqual([
      ["Divizyon Günlüğü", 2],
      ["Marketplace", 1],
      ["Ekipsiz", 1],
    ]);
  });
});

describe("loadParticipantDirectory", () => {
  it("rejects unauthorized roles before querying data", async () => {
    const fetchIterations = vi.fn();
    const result = await loadParticipantDirectory(
      {},
      makeDeps({
        authorize: async () => ({ ok: false, message: AUTH_MESSAGES.forbidden }),
        fetchIterations,
      }),
    );

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(fetchIterations).not.toHaveBeenCalled();
  });

  it("excludes mentors and program team, deduplicates, groups by team, and sorts alphabetically", async () => {
    const result = await loadParticipantDirectory({}, makeDeps());
    if (!result.ok) throw new Error(result.message);

    expect(result.data.selectedIterationName).toBe("Güz 2026");
    expect(result.data.participants.map((p) => p.fullName)).toEqual([
      "Can Demir",
      "İrem Yılmaz",
      "Zeynep Kaya",
    ]);
    expect(result.data.teams).toEqual([
      { id: "1", name: "Divizyon Günlüğü" },
      { id: "2", name: "Marketplace" },
    ]);
    expect(result.data.groups.map((g) => [g.teamName, g.participants.length])).toEqual([
      ["Divizyon Günlüğü", 2],
      ["Marketplace", 1],
    ]);
    expect(result.data.totalInScope).toBe(3);
  });

  it("filters by sprint, team, and search query together", async () => {
    const result = await loadParticipantDirectory(
      { sprint: "102", ekip: "1", ara: "can" },
      makeDeps(),
    );
    if (!result.ok) throw new Error(result.message);

    expect(result.data.selectedSprintId).toBe("102");
    expect(result.data.selectedTeamId).toBe("1");
    expect(result.data.participants.map((p) => p.id)).toEqual(["u-can"]);
    expect(result.data.groups).toEqual([]);
    expect(result.data.totalInScope).toBe(2);
  });

  it("builds detail href preserving active directory filters including ekip", () => {
    expect(
      buildParticipantDetailHref("u-can", {
        iterationId: "8",
        sprintId: "102",
        teamId: "1",
        query: "can",
      }),
    ).toBe("/katilimcilar/u-can?donem=8&sprint=102&ekip=1&ara=can");
  });
});

describe("ParticipantDirectoryView", () => {
  it("renders GET form, team grouping headings when all teams selected, and preserves filters on card links", () => {
    const html = renderToStaticMarkup(
      <ParticipantDirectoryView
        data={{
          selectedIterationId: "8",
          selectedIterationName: "Güz 2026",
          sprints: [{ id: "101", name: "SPR-01" }],
          selectedSprintId: "101",
          teams: [
            { id: "1", name: "Divizyon Günlüğü" },
            { id: "2", name: "Marketplace" },
          ],
          selectedTeamId: null,
          searchQuery: "",
          totalInScope: 2,
          participants: [
            {
              id: "u-can",
              fullName: "Can Demir",
              initials: "CD",
              teamId: "1",
              teamName: "Divizyon Günlüğü",
            },
            {
              id: "u-irem",
              fullName: "İrem Yılmaz",
              initials: "İY",
              teamId: "2",
              teamName: "Marketplace",
            },
          ],
          groups: [
            {
              teamId: "1",
              teamName: "Divizyon Günlüğü",
              participants: [
                {
                  id: "u-can",
                  fullName: "Can Demir",
                  initials: "CD",
                  teamId: "1",
                  teamName: "Divizyon Günlüğü",
                },
              ],
            },
            {
              teamId: "2",
              teamName: "Marketplace",
              participants: [
                {
                  id: "u-irem",
                  fullName: "İrem Yılmaz",
                  initials: "İY",
                  teamId: "2",
                  teamName: "Marketplace",
                },
              ],
            },
          ],
        }}
      />,
    );

    expect(html).toContain('method="get"');
    expect(html).toContain('action="/katilimcilar"');
    expect(html).toContain("İsim ara");
    expect(html).toContain("Bütün sprintler");
    expect(html).toContain("Bütün ekipler");
    expect(html).toContain("Divizyon Günlüğü · 1 kişi");
    expect(html).toContain("Marketplace · 1 kişi");
    expect(html).toContain("lg:grid-cols-3");
    expect(html).toContain("CD");
    expect(html).toContain("Can Demir");
    expect(html).toContain('href="/katilimcilar/u-can?donem=8&amp;sprint=101"');
    expect(html).not.toContain("güçlü");
    expect(html).not.toContain("sonuç bekleniyor");
  });

  it("omits team group heading when a single team is selected and preserves ekip param", () => {
    const html = renderToStaticMarkup(
      <ParticipantDirectoryView
        data={{
          selectedIterationId: "8",
          selectedIterationName: "Güz 2026",
          sprints: [{ id: "101", name: "SPR-01" }],
          selectedSprintId: "101",
          teams: [{ id: "1", name: "Divizyon Günlüğü" }],
          selectedTeamId: "1",
          searchQuery: "",
          totalInScope: 1,
          participants: [
            {
              id: "u-can",
              fullName: "Can Demir",
              initials: "CD",
              teamId: "1",
              teamName: "Divizyon Günlüğü",
            },
          ],
          groups: [],
        }}
      />,
    );

    expect(html).not.toContain("Divizyon Günlüğü · 1 kişi");
    expect(html).toContain('href="/katilimcilar/u-can?donem=8&amp;sprint=101&amp;ekip=1"');
  });

  it("renders empty states for empty period and no search matches", () => {
    const emptyPeriodHtml = renderToStaticMarkup(
      <ParticipantDirectoryView
        data={{
          selectedIterationId: "8",
          selectedIterationName: "Güz 2026",
          sprints: [],
          selectedSprintId: null,
          teams: [],
          selectedTeamId: null,
          searchQuery: "",
          totalInScope: 0,
          participants: [],
          groups: [],
        }}
      />,
    );
    expect(emptyPeriodHtml).toContain("Bu dönemde katılımcı yok");

    const noMatchHtml = renderToStaticMarkup(
      <ParticipantDirectoryView
        data={{
          selectedIterationId: "8",
          selectedIterationName: "Güz 2026",
          sprints: [],
          selectedSprintId: null,
          teams: [],
          selectedTeamId: null,
          searchQuery: "xyz",
          totalInScope: 5,
          participants: [],
          groups: [],
        }}
      />,
    );
    expect(noMatchHtml).toContain("Eşleşen katılımcı yok");
  });
});
