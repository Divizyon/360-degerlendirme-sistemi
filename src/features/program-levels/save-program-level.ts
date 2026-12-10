// Program düzeyi seviye kaydetme ve kaldırma kuralları (US 5.1.1, CU-z8r3feb5ym).
// Saf kurallar: Supabase bağlantısı actions.ts'dedir.
import type { ActionResult } from "@/lib/action-result";

import type { AuthorizeProgramLevelResult } from "./load-program-levels";
import { isKnownProgramLevelDbError, mapProgramLevelDbError, PROGRAM_LEVEL_MESSAGES } from "./rules";
import { deleteProgramLevelSchema, saveProgramLevelSchema } from "./schemas";

export interface SaveProgramLevelDeps {
  authorize(periodId?: unknown): Promise<AuthorizeProgramLevelResult>;
  upsertProgramLevel(periodId: string, levelId: string): Promise<void>;
  logError?(error: unknown): void;
}

export interface DeleteProgramLevelDeps {
  authorize(periodId?: unknown): Promise<AuthorizeProgramLevelResult>;
  deleteProgramLevel(periodId: string): Promise<boolean>;
  logError?(error: unknown): void;
}

function rawPeriodIdOf(input: unknown): unknown {
  return typeof input === "object" && input !== null ? (input as { periodId?: unknown }).periodId : undefined;
}

export async function saveProgramLevel(
  input: unknown,
  deps: SaveProgramLevelDeps,
): Promise<ActionResult<{ periodId: string; levelId: string }>> {
  try {
    const auth = await deps.authorize(rawPeriodIdOf(input));
    if (!auth.ok) return auth;

    const parsed = saveProgramLevelSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? PROGRAM_LEVEL_MESSAGES.saveFailed,
      };
    }

    await deps.upsertProgramLevel(parsed.data.periodId, parsed.data.levelId);
    return { ok: true, data: parsed.data };
  } catch (error) {
    if (!isKnownProgramLevelDbError(error)) {
      deps.logError?.(error);
    }
    return {
      ok: false,
      message: mapProgramLevelDbError(error, PROGRAM_LEVEL_MESSAGES.saveFailed),
    };
  }
}

export async function deleteProgramLevel(
  input: unknown,
  deps: DeleteProgramLevelDeps,
): Promise<ActionResult<{ periodId: string }>> {
  try {
    const auth = await deps.authorize(rawPeriodIdOf(input));
    if (!auth.ok) return auth;

    const parsed = deleteProgramLevelSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.issues[0]?.message ?? PROGRAM_LEVEL_MESSAGES.deleteFailed,
      };
    }

    const deleted = await deps.deleteProgramLevel(parsed.data.periodId);
    if (!deleted) {
      return { ok: false, message: PROGRAM_LEVEL_MESSAGES.deleteNotFoundOrForbidden };
    }
    return { ok: true, data: parsed.data };
  } catch (error) {
    if (!isKnownProgramLevelDbError(error)) {
      deps.logError?.(error);
    }
    return {
      ok: false,
      message: mapProgramLevelDbError(error, PROGRAM_LEVEL_MESSAGES.deleteFailed),
    };
  }
}
