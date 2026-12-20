// Data of the sprint edit page and the sprint participants page (050 EK 1).
// Business rules only; Supabase comes in through `deps` (supabase-deps.ts).
import type { ActionResult } from "@/lib/action-result";

import type { IterationRange, SprintAuthorization } from "./create-sprint";
import type { ExistingSprint } from "./schemas";
import {
  activeRoleKeysByUser,
  findSprintSquad,
  isParticipantCandidate,
  type SquadRow,
  type UserRoleKeyRow,
} from "./sprint-squad";
import type { SprintRecord } from "./update-sprint";

export const SPRINT_DETAIL_LOAD_ERROR = "Sprint bilgileri yüklenemedi. Lütfen sayfayı yenileyin.";

const ROLE_LABELS: Record<string, string> = {
  katilimci: "Katılımcı",
  mentor: "Mentor",
  program_ekibi: "Program ekibi",
  direktor: "Direktör",
};

/** "Katılımcı"; several roles joined; "Rol yok" without a 360 role. */
export function roleLabel(keys: readonly string[]): string {
  if (keys.length === 0) return "Rol yok";
  return keys.map((key) => ROLE_LABELS[key] ?? key).join(", ");
}

type UserRow = { id: string; name: string; surname: string; isActive: boolean };

function fullName(user: Pick<UserRow, "name" | "surname">): string {
  return `${user.name} ${user.surname}`.trim();
}

// ---------------------------------------------------------------- edit page

export type SprintEditData = {
  sprint: SprintRecord;
  iteration: IterationRange & { name: string };
  /** The program period's other sprints (overlap and name checks in the form). */
  otherSprints: ExistingSprint[];
};

export interface LoadSprintEditDeps {
  /** Session and program team role (the page gate). */
  authorize(): Promise<SprintAuthorization>;
  /** Display only: the 'program' app's sprints update permission. */
  canEditSprints(): Promise<boolean>;
  getSprint(id: number): Promise<SprintRecord | null>;
  getIteration(id: number): Promise<(IterationRange & { name: string }) | null>;
  listSprints(iterationId: number): Promise<ExistingSprint[]>;
  logError?(error: unknown): void;
}

/** `null` data: no such sprint (the page shows "not found"). */
export async function loadSprintEdit(
  sprintId: number,
  deps: LoadSprintEditDeps,
): Promise<ActionResult<SprintEditData | null>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };
    if (!(await deps.canEditSprints())) return { ok: false, message: "Bu işlem için yetkiniz yok." };

    const sprint = await deps.getSprint(sprintId);
    const iteration = sprint ? await deps.getIteration(sprint.iterationId) : null;
    if (!sprint || !iteration) return { ok: true, data: null };
    const sprints = await deps.listSprints(iteration.id);
    return {
      ok: true,
      data: { sprint, iteration, otherSprints: sprints.filter((other) => other.id !== sprint.id) },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SPRINT_DETAIL_LOAD_ERROR };
  }
}

// --------------------------------------------------------- participants page

export type SprintParticipant = { id: string; fullName: string; roleLabel: string };
export type ParticipantCandidate = { id: string; fullName: string };

export type SprintParticipantsData = {
  sprint: { id: number; name: string; iterationId: number };
  /** Active `uye` members of the sprint's squad, by name. */
  participants: SprintParticipant[];
  /** Active people not in the squad, without a mentor / program team / director role. */
  candidates: ParticipantCandidate[];
  canAdd: boolean;
  canRemove: boolean;
};

export interface LoadSprintParticipantsDeps {
  /** Session and program team role (the page gate). */
  authorize(): Promise<SprintAuthorization>;
  /** Display only: squad_members create / update in the 'program' app. */
  canAddParticipants(): Promise<boolean>;
  canRemoveParticipants(): Promise<boolean>;
  getSprint(id: number): Promise<SprintRecord | null>;
  listSquads(): Promise<SquadRow[]>;
  /** User ids of the squad's active `uye` rows. */
  listActiveParticipantIds(squadId: number): Promise<string[]>;
  /** Active users (ortak.users.is_active). */
  listActiveUsers(): Promise<UserRow[]>;
  /** Any users by id (members may be inactive now). */
  listUsers(ids: readonly string[]): Promise<UserRow[]>;
  /** Role rows of every user (with app and expiry). */
  listUserRoles(): Promise<UserRoleKeyRow[]>;
  logError?(error: unknown): void;
}

export async function loadSprintParticipants(
  sprintId: number,
  deps: LoadSprintParticipantsDeps,
  now: Date = new Date(),
): Promise<ActionResult<SprintParticipantsData | null>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const sprint = await deps.getSprint(sprintId);
    if (!sprint) return { ok: true, data: null };

    const [squads, activeUsers, roleRows, canAdd, canRemove] = await Promise.all([
      deps.listSquads(),
      deps.listActiveUsers(),
      deps.listUserRoles(),
      deps.canAddParticipants(),
      deps.canRemoveParticipants(),
    ]);
    const squad = findSprintSquad(squads, sprint);
    const memberIds = squad ? await deps.listActiveParticipantIds(squad.id) : [];
    const members = memberIds.length > 0 ? await deps.listUsers(memberIds) : [];
    const roles = activeRoleKeysByUser(roleRows, now);
    const memberSet = new Set(memberIds);
    const byName = (a: { fullName: string }, b: { fullName: string }) => a.fullName.localeCompare(b.fullName, "tr");

    return {
      ok: true,
      data: {
        sprint: { id: sprint.id, name: sprint.name, iterationId: sprint.iterationId },
        participants: members
          .map((user) => ({ id: user.id, fullName: fullName(user), roleLabel: roleLabel(roles.get(user.id) ?? []) }))
          .sort(byName),
        candidates: activeUsers
          .filter((user) => !memberSet.has(user.id) && isParticipantCandidate(user, roles.get(user.id) ?? []))
          .map((user) => ({ id: user.id, fullName: fullName(user) }))
          .sort(byName),
        canAdd,
        canRemove,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SPRINT_DETAIL_LOAD_ERROR };
  }
}
