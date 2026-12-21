// Pure rules and loading logic for /katilimcilar directory. No Supabase/Next.js imports.

import {
  istanbulDay,
  resolveSelectedIteration,
  type RawIterationRow,
} from "@/features/results/iteration-completion";
import type { ActionResult } from "@/lib/action-result";

export type RawDirectoryPeriodRow = {
  id: string;
  iterationId: number | null;
  sprintId: number | null;
  teamId: number | null;
  status: string;
};

export type RawDirectorySprintRow = {
  id: number;
  name: string;
  startsOn: string | null;
};

export type RawDirectoryUserRow = {
  id: string;
  name: string;
  surname: string;
};

export type RawDirectoryTeamRow = {
  id: number;
  name: string;
};

export type RawPeriodParticipantLink = {
  periodId: string;
  participantId: string;
};

export type RawDirectorySquadMember = {
  userId: string;
  squadId: number;
  memberRole: string;
};

export type DirectorySearchParams = {
  donem?: string | string[];
  sprint?: string | string[];
  ara?: string | string[];
};

export type DirectoryFilters = {
  iterationId: string | null;
  sprintId: string | null;
  query: string;
};

export type SprintOption = {
  id: string;
  name: string;
};

export type ParticipantDirectoryItem = {
  id: string;
  fullName: string;
  initials: string;
  teamName: string | null;
};

export type ParticipantDirectoryData = {
  selectedIterationId: string | null;
  selectedIterationName: string | null;
  sprints: SprintOption[];
  selectedSprintId: string | null;
  searchQuery: string;
  participants: ParticipantDirectoryItem[];
  /** Number of eligible participants in the selected iteration/sprint before search. */
  totalInScope: number;
};

export type LoadParticipantDirectoryDeps = {
  authorize: () => Promise<
    | { ok: true; role: "program_ekibi" | "direktor" }
    | { ok: false; message: string }
  >;
  fetchIterations: () => Promise<RawIterationRow[]>;
  fetchPeriods: () => Promise<RawDirectoryPeriodRow[]>;
  fetchSprints: (sprintIds: readonly number[]) => Promise<RawDirectorySprintRow[]>;
  fetchParticipantLinks: (
    periodIds: readonly string[],
    role: "program_ekibi" | "direktor",
  ) => Promise<RawPeriodParticipantLink[]>;
  fetchUsers: (userIds: readonly string[]) => Promise<RawDirectoryUserRow[]>;
  fetchTeams: (teamIds: readonly number[]) => Promise<RawDirectoryTeamRow[]>;
  fetchSquadMembers: (userIds: readonly string[]) => Promise<RawDirectorySquadMember[]>;
  fetchExcludedRoleUserIds: (userIds: readonly string[]) => Promise<readonly string[]>;
  now?: () => Date;
};

export const EXCLUDED_DIRECTORY_ROLE_KEYS = new Set<string>([
  "mentor",
  "program_ekibi",
  "program_team",
  "direktor",
]);

function firstParam(raw?: string | string[]): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" ? value.trim() : "";
}

/** Reads `?donem=`, `?sprint=`, and `?ara=` from URL search params. */
export function parseDirectoryParams(params: DirectorySearchParams): DirectoryFilters {
  const iterationId = firstParam(params.donem) || null;
  const sprintRaw = firstParam(params.sprint);
  const sprintId = sprintRaw && sprintRaw !== "all" ? sprintRaw : null;
  const query = firstParam(params.ara);
  return { iterationId, sprintId, query };
}

/** Builds query string preserving active directory filters. */
function buildFilterQuery(filters: Partial<DirectoryFilters>): string {
  const qs = new URLSearchParams();
  if (filters.iterationId) qs.set("donem", filters.iterationId);
  if (filters.sprintId) qs.set("sprint", filters.sprintId);
  if (filters.query) qs.set("ara", filters.query);
  const serialized = qs.toString();
  return serialized ? `?${serialized}` : "";
}

export function buildDirectoryHref(filters: Partial<DirectoryFilters>): string {
  return `/katilimcilar${buildFilterQuery(filters)}`;
}

export function buildParticipantDetailHref(
  participantId: string,
  filters: Partial<DirectoryFilters>,
): string {
  return `/katilimcilar/${encodeURIComponent(participantId)}${buildFilterQuery(filters)}`;
}

/** Turkish-safe initials (first letters of first and last word). */
export function initialsOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return `${first}${last}`.toLocaleUpperCase("tr");
}

/**
 * Deduplicates participants, drops excluded roles (mentors/program team/director),
 * applies Turkish case-insensitive search, and sorts alphabetically by full name.
 */
export function filterAndSortParticipants(input: {
  participantIds: readonly string[];
  usersById: ReadonlyMap<string, RawDirectoryUserRow>;
  teamNameByUserId: ReadonlyMap<string, string>;
  excludedUserIds: ReadonlySet<string>;
  searchQuery: string;
}): { participants: ParticipantDirectoryItem[]; totalInScope: number } {
  const uniqueIds = new Set(input.participantIds);
  const eligible: ParticipantDirectoryItem[] = [];

  for (const id of uniqueIds) {
    if (input.excludedUserIds.has(id)) continue;
    const user = input.usersById.get(id);
    if (!user) continue;
    const fullName = `${user.name} ${user.surname}`.trim() || "Katılımcı";
    eligible.push({
      id,
      fullName,
      initials: initialsOf(fullName),
      teamName: input.teamNameByUserId.get(id) ?? null,
    });
  }

  eligible.sort((a, b) => a.fullName.localeCompare(b.fullName, "tr"));

  const normalizedQuery = input.searchQuery.trim().toLocaleLowerCase("tr");
  const filtered = normalizedQuery
    ? eligible.filter((item) =>
        item.fullName.toLocaleLowerCase("tr").includes(normalizedQuery),
      )
    : eligible;

  return {
    participants: filtered,
    totalInScope: eligible.length,
  };
}

/** Loads the /katilimcilar directory without any score queries. */
export async function loadParticipantDirectory(
  rawParams: DirectorySearchParams,
  deps: LoadParticipantDirectoryDeps,
): Promise<ActionResult<ParticipantDirectoryData>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const filters = parseDirectoryParams(rawParams);
    const now = deps.now?.() ?? new Date();
    const today = istanbulDay(now);

    const [iterations, allPeriods] = await Promise.all([
      deps.fetchIterations(),
      deps.fetchPeriods(),
    ]);

    const selectedIteration = resolveSelectedIteration(
      iterations,
      filters.iterationId,
      today,
    );
    const emptyBase: ParticipantDirectoryData = {
      selectedIterationId: selectedIteration ? String(selectedIteration.id) : null,
      selectedIterationName: selectedIteration?.name ?? null,
      sprints: [],
      selectedSprintId: null,
      searchQuery: filters.query,
      participants: [],
      totalInScope: 0,
    };

    const iterationPeriods = selectedIteration
      ? allPeriods.filter((row) => row.iterationId === selectedIteration.id)
      : allPeriods;

    const sprintIds = [
      ...new Set(
        iterationPeriods
          .map((row) => row.sprintId)
          .filter((id): id is number => id !== null),
      ),
    ];

    const rawSprints =
      sprintIds.length > 0 ? await deps.fetchSprints(sprintIds) : [];
    const sprints: SprintOption[] = [...rawSprints]
      .sort((a, b) => {
        if (a.startsOn && b.startsOn && a.startsOn !== b.startsOn) {
          return a.startsOn.localeCompare(b.startsOn);
        }
        return a.name.localeCompare(b.name, "tr");
      })
      .map((sprint) => ({ id: String(sprint.id), name: sprint.name }));

    const matchedSprint =
      filters.sprintId && sprints.some((sprint) => sprint.id === filters.sprintId)
        ? filters.sprintId
        : null;

    const scopedPeriods = matchedSprint
      ? iterationPeriods.filter((row) => String(row.sprintId) === matchedSprint)
      : iterationPeriods;

    if (scopedPeriods.length === 0) {
      return {
        ok: true,
        data: { ...emptyBase, sprints, selectedSprintId: matchedSprint },
      };
    }

    const periodIds = scopedPeriods.map((row) => row.id);
    const links = await deps.fetchParticipantLinks(periodIds, auth.role);
    const participantIds = [...new Set(links.map((link) => link.participantId))];

    if (participantIds.length === 0) {
      return {
        ok: true,
        data: { ...emptyBase, sprints, selectedSprintId: matchedSprint },
      };
    }

    const periodTeamById = new Map<string, number>();
    for (const period of scopedPeriods) {
      if (period.teamId !== null) periodTeamById.set(period.id, period.teamId);
    }

    const [users, squadMembers, excludedRoleIds] = await Promise.all([
      deps.fetchUsers(participantIds),
      deps.fetchSquadMembers(participantIds),
      deps.fetchExcludedRoleUserIds(participantIds),
    ]);

    const excludedUserIds = new Set<string>(excludedRoleIds);
    const squadTeamIdByUserId = new Map<string, number>();
    for (const member of squadMembers) {
      if (member.memberRole === "mentor") {
        excludedUserIds.add(member.userId);
      } else if (member.memberRole === "uye" && !squadTeamIdByUserId.has(member.userId)) {
        squadTeamIdByUserId.set(member.userId, member.squadId);
      }
    }

    const fallbackTeamIdByUserId = new Map<string, number>();
    for (const link of links) {
      if (fallbackTeamIdByUserId.has(link.participantId)) continue;
      const teamId = periodTeamById.get(link.periodId);
      if (teamId !== undefined) fallbackTeamIdByUserId.set(link.participantId, teamId);
    }

    const teamIds = [
      ...new Set([
        ...squadTeamIdByUserId.values(),
        ...fallbackTeamIdByUserId.values(),
      ]),
    ];
    const teams = teamIds.length > 0 ? await deps.fetchTeams(teamIds) : [];
    const teamNameById = new Map(teams.map((team) => [team.id, team.name]));

    const teamNameByUserId = new Map<string, string>();
    for (const id of participantIds) {
      const teamId = squadTeamIdByUserId.get(id) ?? fallbackTeamIdByUserId.get(id);
      if (teamId !== undefined) {
        const name = teamNameById.get(teamId);
        if (name) teamNameByUserId.set(id, name);
      }
    }

    const usersById = new Map(users.map((user) => [user.id, user]));
    const { participants, totalInScope } = filterAndSortParticipants({
      participantIds,
      usersById,
      teamNameByUserId,
      excludedUserIds,
      searchQuery: filters.query,
    });

    return {
      ok: true,
      data: {
        selectedIterationId: selectedIteration ? String(selectedIteration.id) : null,
        selectedIterationName: selectedIteration?.name ?? null,
        sprints,
        selectedSprintId: matchedSprint,
        searchQuery: filters.query,
        participants,
        totalInScope,
      },
    };
  } catch (error) {
    console.error("Failed to load participant directory", error);
    return {
      ok: false,
      message: "Katılımcı listesi yüklenemedi. Lütfen tekrar deneyin.",
    };
  }
}
