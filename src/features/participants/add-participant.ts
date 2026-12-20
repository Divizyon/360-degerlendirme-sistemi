// Adding a person ("Kişi ekle"): participant (squad, role, joining day), program
// team, director or mentor (optional squad), saved in one database call.
// Business rules only; Supabase comes in through `deps` (real ones in supabase-deps.ts), so the rules are
// unit tested with fakes. The database function checks the permission again.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { isPersonKind, type PersonKind } from "./roster";
import { fieldsForKind, PARTICIPANT_MESSAGES as M, participantFormSchema } from "./schemas";

/** Postgres error codes the database function raises. */
export const UNIQUE_VIOLATION = "23505";
export const INSUFFICIENT_PRIVILEGE = "42501";
export const INVALID_PARAMETER = "22023";

export type ParticipantAuthorization = { ok: true; userId: string } | { ok: false; message: string };

/**
 * Arguments of the local prototype RPC ortak.prototip_kisi_ekle. p_joined_on is
 * left out unless a participant is added, so the function's default (today) is used.
 */
export type AddParticipantArgs = {
  p_kind: PersonKind;
  p_name: string;
  p_surname: string;
  p_email: string;
  p_squad_id: number | null;
  p_squad_role: string | null;
  p_joined_on?: string;
};

export interface AddParticipantDeps {
  /** Session and role (program team) first. */
  authorize(): Promise<ParticipantAuthorization>;
  /** Saves the person. Returns the new user id; throws an error carrying `code` on failure. */
  addParticipant(args: AddParticipantArgs): Promise<{ id: string }>;
  /** Writes technical details to the server log. Never shown to the user. */
  logError?(error: unknown): void;
}

export async function addParticipant(
  input: unknown,
  deps: AddParticipantDeps,
): Promise<ActionResult<{ id: string; kind: PersonKind }>> {
  try {
    // 1. Session and role first (ADR-0005, ADR-0013).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Same schema as the form.
    const parsed = participantFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: M.invalidForm,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }
    const values = parsed.data;
    // The schema already refused an unknown kind; this narrows the type.
    if (!isPersonKind(values.kind)) return { ok: false, message: M.invalidForm };
    const kind = values.kind;
    const fields = fieldsForKind(kind);
    const squadId = fields.squad !== null && values.squadId !== "" ? Number(values.squadId) : null;

    // 3. Save. Expected database refusals become messages, not crashes.
    try {
      const { id } = await deps.addParticipant({
        p_kind: kind,
        p_name: values.name,
        p_surname: values.surname,
        p_email: values.email,
        p_squad_id: squadId,
        p_squad_role: fields.roleAndDate ? values.squadRole : null,
        ...(fields.roleAndDate ? { p_joined_on: values.joinedOn } : {}),
      });
      return { ok: true, data: { id, kind } };
    } catch (error) {
      const code = errorCode(error);
      if (code === UNIQUE_VIOLATION) {
        return { ok: false, message: M.emailTaken, fieldErrors: { email: [M.emailTaken] } };
      }
      if (code === INSUFFICIENT_PRIVILEGE) {
        deps.logError?.(error);
        return { ok: false, message: M.forbidden };
      }
      if (code === INVALID_PARAMETER) {
        deps.logError?.(error);
        return { ok: false, message: M.invalidData };
      }
      throw error;
    }
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: M.unexpected };
  }
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const { code } = error as { code: unknown };
  return typeof code === "string" ? code : undefined;
}
