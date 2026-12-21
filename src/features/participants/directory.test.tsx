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
      teamNameByUserId: new Map([["u2", "Marketplace"]]),
      excludedUserIds: new Set(["u4"]),
      searchQuery: "iReM",
    });

    expect(result.totalInScope).toBe(3);
    expect(result.participants).toEqual([
      {
        id: "u2",
        fullName: "İrem Yılmaz",
        initials: "İY",
        teamName: "Marketplace",
      },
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

  it("excludes mentors and program team, deduplicates, and sorts alphabetically", async () => {
    const result = await loadParticipantDirectory({}, makeDeps());
    if (!result.ok) throw new Error(result.message);

    expect(result.data.selectedIterationName).toBe("Güz 2026");
    expect(result.data.participants.map((p) => p.fullName)).toEqual([
      "Can Demir",
      "İrem Yılmaz",
      "Zeynep Kaya",
    ]);
    expect(result.data.totalInScope).toBe(3);
  });

  it("filters by sprint and preserves search query", async () => {
    const result = await loadParticipantDirectory(
      { sprint: "102", ara: "can" },
      makeDeps(),
    );
    if (!result.ok) throw new Error(result.message);

    expect(result.data.selectedSprintId).toBe("102");
    expect(result.data.participants.map((p) => p.id)).toEqual(["u-can"]);
    expect(result.data.totalInScope).toBe(2);
  });

  it("builds detail href preserving active directory filters", () => {
    expect(
      buildParticipantDetailHref("u-can", {
        iterationId: "8",
        sprintId: "102",
        query: "can",
      }),
    ).toBe("/katilimcilar/u-can?donem=8&sprint=102&ara=can");
  });
});

describe("ParticipantDirectoryView", () => {
  it("renders GET form, 3-column grid, and cards with only avatar, name, and team", () => {
    const html = renderToStaticMarkup(
      <ParticipantDirectoryView
        data={{
          selectedIterationId: "8",
          selectedIterationName: "Güz 2026",
          sprints: [{ id: "101", name: "SPR-01" }],
          selectedSprintId: "101",
          searchQuery: "",
          totalInScope: 1,
          participants: [
            {
              id: "u-can",
              fullName: "Can Demir",
              initials: "CD",
              teamName: "Divizyon Günlüğü",
            },
          ],
        }}
      />,
    );

    expect(html).toContain('method="get"');
    expect(html).toContain('action="/katilimcilar"');
    expect(html).toContain("İsim ara");
    expect(html).toContain("Bütün sprintler");
    expect(html).toContain("lg:grid-cols-3");
    expect(html).toContain("CD");
    expect(html).toContain("Can Demir");
    expect(html).toContain("Divizyon Günlüğü");
    expect(html).toContain('href="/katilimcilar/u-can?donem=8&amp;sprint=101"');
    // Must not contain role/score/status badges on directory cards.
    expect(html).not.toContain("güçlü");
    expect(html).not.toContain("gelişim");
    expect(html).not.toContain("sonuç bekleniyor");
    expect(html).not.toContain("Katılımcı<");
  });

  it("renders empty states for empty period and no search matches", () => {
    const emptyPeriodHtml = renderToStaticMarkup(
      <ParticipantDirectoryView
        data={{
          selectedIterationId: "8",
          selectedIterationName: "Güz 2026",
          sprints: [],
          selectedSprintId: null,
          searchQuery: "",
          totalInScope: 0,
          participants: [],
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
          searchQuery: "xyz",
          totalInScope: 5,
          participants: [],
        }}
      />,
    );
    expect(noMatchHtml).toContain("Eşleşen katılımcı yok");
  });
});
