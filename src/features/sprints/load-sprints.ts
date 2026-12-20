// "Sprintler" page (050): the program periods, the chosen one's sprints and how
// many evaluations each sprint has. Business rules only; Supabase comes in
// through `deps` (data.ts), so the rules are unit tested with fakes.
import { toIstanbulDateTimeLocal } from "@/features/period/date-time";
import { pickSelectedIteration, type IterationRow } from "@/features/period/load-period-list";
import { sprintDisplayName, sprintOrdinals } from "@/features/period/sprint-ordinal";
import type { ActionResult } from "@/lib/action-result";

import type { SprintAuthorization } from "./create-sprint";
import type { ExistingSprint } from "./schemas";
import { findSprintSquad, type SquadRow } from "./sprint-squad";

export type SprintTimeStatus = "upcoming" | "running" | "finished";

export const SPRINT_TIME_STATUS_LABELS: Record<SprintTimeStatus, string> = {
  upcoming: "Yaklaşan",
  running: "Sürüyor",
  finished: "Bitti",
};

export type SprintListItem = {
  id: number;
  /** The stored name ("Divizyon Günlüğü"). */
  name: string;
  /** "Sprint 2 · Divizyon Günlüğü". */
  displayName: string;
  startsOn: string;
  endsOn: string;
  status: SprintTimeStatus;
  /** Evaluations (deg360.periods) of this sprint. */
  evaluationCount: number;
  /** Active `uye` members of the squad named like the sprint (050 EK 1). */
  participantCount: number;
};

export type SprintsPageData = {
  /** Program periods, newest start first. */
  iterations: IterationRow[];
  /** Null when there is no program period at all. */
  selectedIteration: IterationRow | null;
  /** Sprints of the selected program period, oldest first. */
  sprints: SprintListItem[];
  /** Shows "Sprint oluştur" (the action checks again). */
  canCreate: boolean;
  /** Shows "Düzenle" on the sprint cards (the action checks again). Missing = false. */
  canEdit?: boolean;
};

export interface LoadSprintsDeps {
  /** Session and the program team role (the page gate). */
  authorize(): Promise<SprintAuthorization>;
  /** Only decides whether "Sprint oluştur" is shown; not a gate. */
  canCreateSprints(): Promise<boolean>;
  /** Only decides whether "Düzenle" is shown; not a gate. */
  canEditSprints(): Promise<boolean>;
  listSquads(): Promise<SquadRow[]>;
  /** The `squad_id` of every active `uye` row of these squads. */
  listActiveParticipantSquadIds(squadIds: readonly number[]): Promise<number[]>;
  listIterations(): Promise<IterationRow[]>;
  listSprints(iterationId: number): Promise<ExistingSprint[]>;
  /** The `sprint_id` of every evaluation (deg360.periods) of these sprints. */
  listEvaluationSprintIds(sprintIds: readonly number[]): Promise<number[]>;
  logError?(error: unknown): void;
}

export const SPRINTS_LOAD_ERROR = "Sprintler yüklenemedi. Lütfen sayfayı yenileyin.";

/** Today's status of a sprint by Turkey calendar day. */
export function sprintTimeStatus(sprint: { startsOn: string; endsOn: string }, today: string): SprintTimeStatus {
  if (today < sprint.startsOn) return "upcoming";
  if (today > sprint.endsOn) return "finished";
  return "running";
}

export async function loadSprintsPage(
  requestedIterationId: number | undefined,
  deps: LoadSprintsDeps,
  now: Date = new Date(),
): Promise<ActionResult<SprintsPageData>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const [iterationRows, canCreate, canEdit] = await Promise.all([
      deps.listIterations(),
      deps.canCreateSprints(),
      deps.canEditSprints(),
    ]);
    const iterations = [...iterationRows].sort((a, b) =>
      b.startsOn !== a.startsOn ? (b.startsOn < a.startsOn ? -1 : 1) : b.id - a.id,
    );
    // Same rule as /donemler: the requested one, else the one covering today, else the newest.
    const selectedIteration = pickSelectedIteration(iterations, requestedIterationId, now);
    if (!selectedIteration) {
      return { ok: true, data: { iterations, selectedIteration: null, sprints: [], canCreate, canEdit } };
    }

    const sprintRows = await deps.listSprints(selectedIteration.id);
    const [evaluationSprintIds, squads] =
      sprintRows.length > 0
        ? await Promise.all([deps.listEvaluationSprintIds(sprintRows.map((sprint) => sprint.id)), deps.listSquads()])
        : [[], []];
    const counts = countBy(evaluationSprintIds);
    const squadBySprint = new Map(sprintRows.map((sprint) => [sprint.id, findSprintSquad(squads, sprint)?.id ?? null]));
    const squadIds = [...new Set([...squadBySprint.values()].filter((id): id is number => id !== null))];
    const participants = countBy(squadIds.length > 0 ? await deps.listActiveParticipantSquadIds(squadIds) : []);

    const ordinals = sprintOrdinals(sprintRows);
    const today = toIstanbulDateTimeLocal(now).slice(0, 10);
    const sprints = [...sprintRows]
      .sort((a, b) => (ordinals.get(a.id) ?? 0) - (ordinals.get(b.id) ?? 0))
      .map((sprint) => ({
        id: sprint.id,
        name: sprint.name,
        displayName: sprintDisplayName(ordinals.get(sprint.id) ?? null, sprint.name),
        startsOn: sprint.startsOn,
        endsOn: sprint.endsOn,
        status: sprintTimeStatus(sprint, today),
        evaluationCount: counts.get(sprint.id) ?? 0,
        participantCount: participants.get(squadBySprint.get(sprint.id) ?? -1) ?? 0,
      }));

    return { ok: true, data: { iterations, selectedIteration, sprints, canCreate, canEdit } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SPRINTS_LOAD_ERROR };
  }
}

function countBy(ids: readonly number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}
