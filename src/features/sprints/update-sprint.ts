// Editing a sprint (050 EK 1): name and dates of one ortak.sprints row. When the
// name changes, the squad named like the sprint (its participants, see
// sprint-squad.ts) is renamed too, so the sprint keeps its people. Business
// rules only; Supabase comes in through `deps` (supabase-deps.ts).
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { INSUFFICIENT_PRIVILEGE, UNIQUE_VIOLATION, type IterationRange, type SprintAuthorization } from "./create-sprint";
import { SPRINT_MESSAGES, sprintEditSchemaFor, sprintFormSchema, sprintIdSchema, type ExistingSprint } from "./schemas";
import { findSprintSquad, type SquadRow } from "./sprint-squad";

export type SprintRecord = { id: number; iterationId: number; name: string; startsOn: string; endsOn: string };

export interface UpdateSprintDeps {
  /** Session, 360 role and the 'program' app's sprints update permission. */
  authorize(): Promise<SprintAuthorization>;
  getSprint(id: number): Promise<SprintRecord | null>;
  getIteration(id: number): Promise<IterationRange | null>;
  listSprints(iterationId: number): Promise<ExistingSprint[]>;
  listSquads(): Promise<SquadRow[]>;
  /** Throws an error carrying `code` on failure. */
  updateSprint(id: number, row: { name: string; starts_on: string; ends_on: string }): Promise<void>;
  renameSquad(id: number, name: string): Promise<void>;
  logError?(error: unknown): void;
}

export async function updateSprint(
  sprintIdInput: unknown,
  input: unknown,
  deps: UpdateSprintDeps,
): Promise<ActionResult<{ id: number; iterationId: number }>> {
  try {
    // 1. Session, role and permission first (ADR-0005, ADR-0013).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Same schema as the form.
    const sprintId = sprintIdSchema.safeParse(sprintIdInput);
    if (!sprintId.success) return { ok: false, message: SPRINT_MESSAGES.sprintNotFound };
    const fields = sprintFormSchema.safeParse(input);
    if (!fields.success) return invalid(fields.error);

    const sprint = await deps.getSprint(sprintId.data);
    const iteration = sprint ? await deps.getIteration(sprint.iterationId) : null;
    if (!sprint || !iteration) return { ok: false, message: SPRINT_MESSAGES.sprintNotFound };

    const sprints = await deps.listSprints(iteration.id);
    const parsed = sprintEditSchemaFor({ iteration, sprints }, sprint.id).safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    const { name, startsOn, endsOn } = parsed.data;

    // 3. The sprint.
    try {
      await deps.updateSprint(sprint.id, { name, starts_on: startsOn, ends_on: endsOn });
    } catch (error) {
      if (errorCode(error) === UNIQUE_VIOLATION) {
        return {
          ok: false,
          message: SPRINT_MESSAGES.duplicateName,
          fieldErrors: { name: [SPRINT_MESSAGES.duplicateName] },
        };
      }
      if (errorCode(error) === INSUFFICIENT_PRIVILEGE) {
        deps.logError?.(error);
        return { ok: false, message: SPRINT_MESSAGES.forbidden };
      }
      throw error;
    }

    // 4. A new name: the sprint's squad follows, so its participants stay.
    if (name !== sprint.name) {
      const squad = findSprintSquad(await deps.listSquads(), sprint);
      if (squad) {
        try {
          await deps.renameSquad(squad.id, name);
        } catch (error) {
          deps.logError?.(error);
          return { ok: false, message: SPRINT_MESSAGES.squadRenameFailed };
        }
      }
    }

    return { ok: true, data: { id: sprint.id, iterationId: iteration.id } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SPRINT_MESSAGES.updateUnexpected };
  }
}

function invalid(error: z.ZodError): ActionResult<never> {
  return {
    ok: false,
    message: SPRINT_MESSAGES.invalidForm,
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const { code } = error as { code: unknown };
  return typeof code === "string" ? code : undefined;
}
