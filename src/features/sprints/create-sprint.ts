// Creating a sprint (050): one ortak.sprints row inside a program period.
// Business rules only; Supabase comes in through `deps` (real ones in
// supabase-deps.ts), so the rules are unit tested with fakes. The database also
// guards the write: RLS needs ortak.has_permission('program', 'sprints', 'create').
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { SPRINT_MESSAGES, sprintFormSchema, sprintFormSchemaFor, type ExistingSprint } from "./schemas";

/** Postgres error codes the rules react to. */
export const UNIQUE_VIOLATION = "23505";
export const INSUFFICIENT_PRIVILEGE = "42501";

export type SprintAuthorization = { ok: true; userId: string } | { ok: false; message: string };

export type IterationRange = { id: number; startsOn: string; endsOn: string };

export type NewSprintRow = { iteration_id: number; name: string; starts_on: string; ends_on: string };

export interface CreateSprintDeps {
  /** Session, 360 role and the 'program' app's sprints create permission. */
  authorize(): Promise<SprintAuthorization>;
  /** The program period, or null when there is none with this id. */
  getIteration(id: number): Promise<IterationRange | null>;
  /** Sprints already in the program period. */
  listSprints(iterationId: number): Promise<ExistingSprint[]>;
  /** Saves the sprint. Throws an error carrying `code` (e.g. "23505") on failure. */
  insertSprint(row: NewSprintRow): Promise<{ id: number }>;
  /** Writes technical details to the server log. Never shown to the user. */
  logError?(error: unknown): void;
}

export async function createSprint(
  input: unknown,
  deps: CreateSprintDeps,
): Promise<ActionResult<{ id: number; iterationId: number }>> {
  try {
    // 1. Session, role and permission first (ADR-0005, ADR-0013).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Same schema as the form: fields first, then the program period's rules.
    const fields = sprintFormSchema.safeParse(input);
    if (!fields.success) return invalid(fields.error);

    const iteration = await deps.getIteration(fields.data.iterationId);
    if (!iteration) {
      return {
        ok: false,
        message: SPRINT_MESSAGES.iterationNotFound,
        fieldErrors: { iterationId: [SPRINT_MESSAGES.iterationNotFound] },
      };
    }
    const sprints = await deps.listSprints(iteration.id);
    const parsed = sprintFormSchemaFor({ iteration, sprints }).safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    const { name, startsOn, endsOn } = parsed.data;

    // 3. The sprint. A name taken meanwhile is a field error, not a crash.
    try {
      const { id } = await deps.insertSprint({
        iteration_id: iteration.id,
        name,
        starts_on: startsOn,
        ends_on: endsOn,
      });
      return { ok: true, data: { id, iterationId: iteration.id } };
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
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SPRINT_MESSAGES.unexpected };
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
