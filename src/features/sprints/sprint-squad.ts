// The sprint's participants (050 EK 1): the active `uye` members of the squad
// named like the sprint (the existing model, see `ownSquads` in the sprint
// wizard). Pure helpers shared by the list, the participant page and the actions.
import { toIstanbulDateTimeLocal } from "@/features/period/date-time";
import { APP_ID } from "@/lib/auth/roles";

export type SquadRow = { id: number; key: string; name: string };

/** The squad key a sprint's own squad gets when /sprintler creates it. */
export function sprintSquadKey(sprintId: number): string {
  return `sprint-${sprintId}`;
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase("tr") === b.trim().toLocaleLowerCase("tr");
}

/**
 * The squad named like the sprint (case and outer spaces ignored). When several
 * have that name, the one /sprintler created (`sprint-<id>`) wins, then the
 * lowest id. Null when none.
 */
export function findSprintSquad<T extends SquadRow>(
  squads: readonly T[],
  sprint: { id: number; name: string },
): T | null {
  const named = squads.filter((squad) => sameName(squad.name, sprint.name));
  if (named.length === 0) return null;
  return (
    named.find((squad) => squad.key === sprintSquadKey(sprint.id)) ??
    [...named].sort((a, b) => a.id - b.id)[0] ??
    null
  );
}

/** 360 roles that can never be a sprint participant (one role per person, ADR-0005). */
export const NON_PARTICIPANT_ROLES: readonly string[] = ["mentor", "program_ekibi", "direktor"];

/** An active user who holds none of the non-participant roles. */
export function isParticipantCandidate(user: { isActive: boolean }, roleKeys: readonly string[]): boolean {
  return user.isActive && !roleKeys.some((key) => NON_PARTICIPANT_ROLES.includes(key));
}

/** Today as "YYYY-MM-DD" in Turkey (joined_on / left_on). */
export function turkeyToday(now: Date): string {
  return toIstanbulDateTimeLocal(now).slice(0, 10);
}

export type UserRoleKeyRow = { userId: string; key: string; appId: string; expiresAt: string | null };

/** User id → keys of their unexpired 360 roles (other apps ignored). */
export function activeRoleKeysByUser(rows: readonly UserRoleKeyRow[], now: Date): Map<string, string[]> {
  const byUser = new Map<string, string[]>();
  for (const row of rows) {
    if (row.appId !== APP_ID) continue;
    if (row.expiresAt !== null && new Date(row.expiresAt) <= now) continue;
    byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), row.key]);
  }
  return byUser;
}
