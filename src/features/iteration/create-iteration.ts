// Creating a semester ("Yeni dönem"): one ortak.iterations row and its sprints.
// Business rules only; Supabase comes in through `deps` (real ones in actions.ts),
// so the rules are unit tested with fakes. The database also guards the write:
// RLS needs ortak.has_permission('program', 'iterations' | 'sprints', 'create').
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { ITERATION_MESSAGES, iterationFormSchema } from "./schemas";

/** Postgres error codes the rules react to. */
export const UNIQUE_VIOLATION = "23505";
export const INSUFFICIENT_PRIVILEGE = "42501";

export type IterationAuthorization = { ok: true; userId: string } | { ok: false; message: string };

export type NewIterationRow = { name: string; starts_on: string; ends_on: string };
export type NewSprintRow = { iteration_id: number; name: string; starts_on: string; ends_on: string };

export interface CreateIterationDeps {
  /** Session, role and the 'program' app's iterations/sprints create permission. */
  authorize(): Promise<IterationAuthorization>;
  /** Saves the iteration. Throws an error carrying `code` (e.g. "23505") on failure. */
  insertIteration(row: NewIterationRow): Promise<{ id: number }>;
  /** Saves all sprints in one insert. Throws an error carrying `code` on failure. */
  insertSprints(rows: readonly NewSprintRow[]): Promise<void>;
  /**
   * Removes the just-created iteration when its sprints could not be saved, so a
   * half-made semester is not left behind (two inserts are not one transaction).
   */
  deleteIteration(id: number): Promise<void>;
  /** Writes technical details to the server log. Never shown to the user. */
  logError?(error: unknown): void;
}

export async function createIteration(
  input: unknown,
  deps: CreateIterationDeps,
): Promise<ActionResult<{ id: number }>> {
  try {
    // 1. Session, role and permission first (ADR-0005, ADR-0013).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Same schema as the form.
    const parsed = iterationFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: ITERATION_MESSAGES.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }
    const { name, startsOn, endsOn, sprints } = parsed.data;

    // 3. The iteration. A taken name is a field error, not a crash.
    let iterationId: number;
    try {
      ({ id: iterationId } = await deps.insertIteration({ name, starts_on: startsOn, ends_on: endsOn }));
    } catch (error) {
      if (errorCode(error) === UNIQUE_VIOLATION) {
        return {
          ok: false,
          message: ITERATION_MESSAGES.duplicateName,
          fieldErrors: { name: [ITERATION_MESSAGES.duplicateName] },
        };
      }
      if (errorCode(error) === INSUFFICIENT_PRIVILEGE) {
        deps.logError?.(error);
        return { ok: false, message: ITERATION_MESSAGES.forbidden };
      }
      throw error;
    }

    // 4. Its sprints, if any. On failure undo the iteration.
    if (sprints.length > 0) {
      try {
        await deps.insertSprints(
          sprints.map((sprint) => ({
            iteration_id: iterationId,
            name: sprint.name,
            starts_on: sprint.startsOn,
            ends_on: sprint.endsOn,
          })),
        );
      } catch (error) {
        deps.logError?.(error);
        try {
          await deps.deleteIteration(iterationId);
        } catch (cleanupError) {
          // The iteration stays without sprints; the log says which one.
          deps.logError?.(cleanupError);
        }
        return {
          ok: false,
          message:
            errorCode(error) === INSUFFICIENT_PRIVILEGE
              ? ITERATION_MESSAGES.forbidden
              : ITERATION_MESSAGES.sprintsFailed,
        };
      }
    }

    return { ok: true, data: { id: iterationId } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: ITERATION_MESSAGES.unexpected };
  }
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const { code } = error as { code: unknown };
  return typeof code === "string" ? code : undefined;
}
