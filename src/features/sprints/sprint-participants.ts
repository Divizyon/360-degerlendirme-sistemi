// Adding and removing sprint participants (050 EK 1). A sprint's participants
// are the active `uye` members of the squad named like the sprint
// (sprint-squad.ts). Adding creates that squad when it is missing; removing
// writes `left_on` (no delete). Business rules only; Supabase comes in through
// `deps` (supabase-deps.ts), so the rules are unit tested with fakes.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import type { SprintAuthorization } from "./create-sprint";
import { addSprintParticipantsSchema, PARTICIPANT_MESSAGES, removeSprintParticipantSchema, SPRINT_MESSAGES } from "./schemas";
import {
  activeRoleKeysByUser,
  findSprintSquad,
  isParticipantCandidate,
  sprintSquadKey,
  turkeyToday,
  type SquadRow,
  type UserRoleKeyRow,
} from "./sprint-squad";

/** ortak.squad_members.member_role of a participant. */
export const PARTICIPANT_MEMBER_ROLE = "uye";

export type MemberRow = { userId: string; joinedOn: string; leftOn: string | null };

export interface SprintParticipantDeps {
  /** Session, 360 role and the 'program' app's squad_members permission for the action. */
  authorize(action: "create" | "update"): Promise<SprintAuthorization>;
  /** The 'program' app's squads create permission (only when the squad is missing). */
  authorizeSquadCreate(): Promise<SprintAuthorization>;
  getSprint(id: number): Promise<{ id: number; iterationId: number; name: string } | null>;
  listSquads(): Promise<SquadRow[]>;
  /** Throws an error carrying `code` on failure. */
  insertSquad(row: { key: string; name: string; app_id: null }): Promise<{ id: number }>;
  listUsers(ids: readonly string[]): Promise<{ id: string; isActive: boolean }[]>;
  listUserRoles(ids: readonly string[]): Promise<UserRoleKeyRow[]>;
  /** The squad's `uye` rows of these people (active or not). */
  listMemberRows(squadId: number, userIds: readonly string[]): Promise<MemberRow[]>;
  insertMembers(rows: readonly { squad_id: number; user_id: string; member_role: string; joined_on: string }[]): Promise<void>;
  /** Sets `left_on = null, joined_on` on the given people's `uye` rows. */
  rejoinMembers(squadId: number, userIds: readonly string[], joinedOn: string): Promise<void>;
  /** Sets `left_on` on one active `uye` row. */
  markLeft(squadId: number, userId: string, leftOn: string): Promise<void>;
  logError?(error: unknown): void;
}

export async function addSprintParticipants(
  input: unknown,
  deps: SprintParticipantDeps,
  now: Date = new Date(),
): Promise<ActionResult<{ added: number; squadId: number }>> {
  try {
    // 1. Session, role and permission first.
    const auth = await deps.authorize("create");
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Zod.
    const parsed = addSprintParticipantsSchema.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    const { sprintId, userIds } = parsed.data;

    const sprint = await deps.getSprint(sprintId);
    if (!sprint) return { ok: false, message: SPRINT_MESSAGES.sprintNotFound };

    // Only active people without a mentor / program team / director role (one role per person).
    const [users, roleRows] = await Promise.all([deps.listUsers(userIds), deps.listUserRoles(userIds)]);
    const roles = activeRoleKeysByUser(roleRows, now);
    const usersById = new Map(users.map((user) => [user.id, user]));
    const eligible = userIds.every((id) => {
      const user = usersById.get(id);
      return user !== undefined && isParticipantCandidate(user, roles.get(id) ?? []);
    });
    if (!eligible) return { ok: false, message: PARTICIPANT_MESSAGES.notEligible };

    // 3. The sprint's squad; created when missing.
    let squad = findSprintSquad(await deps.listSquads(), sprint);
    if (!squad) {
      const squadAuth = await deps.authorizeSquadCreate();
      if (!squadAuth.ok) return { ok: false, message: squadAuth.message };
      const key = sprintSquadKey(sprint.id);
      const { id } = await deps.insertSquad({ key, name: sprint.name, app_id: null });
      squad = { id, key, name: sprint.name };
    }

    // 4. Rows: a former member comes back, a new one is inserted, an active one is left as is.
    const today = turkeyToday(now);
    const existing = new Map((await deps.listMemberRows(squad.id, userIds)).map((row) => [row.userId, row]));
    const rejoin = userIds.filter((id) => existing.has(id) && existing.get(id)!.leftOn !== null);
    const fresh = userIds.filter((id) => !existing.has(id));
    if (rejoin.length > 0) await deps.rejoinMembers(squad.id, rejoin, today);
    if (fresh.length > 0) {
      await deps.insertMembers(
        fresh.map((userId) => ({ squad_id: squad.id, user_id: userId, member_role: PARTICIPANT_MEMBER_ROLE, joined_on: today })),
      );
    }

    return { ok: true, data: { added: rejoin.length + fresh.length, squadId: squad.id } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: PARTICIPANT_MESSAGES.addUnexpected };
  }
}

export async function removeSprintParticipant(
  input: unknown,
  deps: SprintParticipantDeps,
  now: Date = new Date(),
): Promise<ActionResult> {
  try {
    const auth = await deps.authorize("update");
    if (!auth.ok) return { ok: false, message: auth.message };

    const parsed = removeSprintParticipantSchema.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    const { sprintId, userId } = parsed.data;

    const sprint = await deps.getSprint(sprintId);
    if (!sprint) return { ok: false, message: SPRINT_MESSAGES.sprintNotFound };
    const squad = findSprintSquad(await deps.listSquads(), sprint);
    if (!squad) return { ok: false, message: PARTICIPANT_MESSAGES.notMember };

    const row = (await deps.listMemberRows(squad.id, [userId])).find(
      (member) => member.userId === userId && member.leftOn === null,
    );
    if (!row) return { ok: false, message: PARTICIPANT_MESSAGES.notMember };

    // check (left_on >= joined_on): someone added today leaves today.
    const today = turkeyToday(now);
    await deps.markLeft(squad.id, userId, row.joinedOn > today ? row.joinedOn : today);
    return { ok: true, data: undefined };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: PARTICIPANT_MESSAGES.removeUnexpected };
  }
}

function invalid(error: z.ZodError): ActionResult<never> {
  const fieldErrors = z.flattenError(error).fieldErrors as Record<string, string[]>;
  const first = Object.values(fieldErrors).flat()[0];
  return { ok: false, message: first ?? SPRINT_MESSAGES.invalidForm, fieldErrors };
}
