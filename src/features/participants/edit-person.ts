// Editing and deleting a person (EK 3). Business rules only; Supabase comes in
// through `deps` (real ones in supabase-deps.ts), so the rules are unit tested
// with fakes. The database functions check the permission again.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { INSUFFICIENT_PRIVILEGE, INVALID_PARAMETER, UNIQUE_VIOLATION } from "./add-participant";
import {
  PARTICIPANT_MESSAGES as M,
  PERSON_EDIT_MESSAGES as E,
  personEditSchema,
  personIdSchema,
} from "./schemas";

/** Postgres "no data found" (the person does not exist). */
export const NO_DATA_FOUND = "P0002";

export type PersonAuthorization = { ok: true; userId: string } | { ok: false; message: string };

/** Arguments of the local prototype RPC ortak.prototip_kisi_guncelle. */
export type UpdatePersonArgs = {
  p_user_id: string;
  p_name: string;
  p_surname: string;
  p_email: string;
  /** null = keep the current squad (only used for participants). */
  p_squad_id: number | null;
  /** null = keep the current role (only used for participants). */
  p_squad_role: string | null;
};

/** What ortak.prototip_kisi_sil did: removed, or made passive because records point to the person. */
export type DeleteOutcome = "silindi" | "pasif";

export interface UpdatePersonDeps {
  authorize(): Promise<PersonAuthorization>;
  /** Throws an error carrying `code` on failure. */
  updatePerson(args: UpdatePersonArgs): Promise<void>;
  logError?(error: unknown): void;
}

export interface DeletePersonDeps {
  authorize(): Promise<PersonAuthorization>;
  /** Returns the database's answer ("silindi" / "pasif"); throws an error carrying `code` on failure. */
  deletePerson(userId: string): Promise<string>;
  logError?(error: unknown): void;
}

export async function updatePerson(
  userId: unknown,
  input: unknown,
  deps: UpdatePersonDeps,
): Promise<ActionResult> {
  try {
    // 1. Session and role first (ADR-0005, ADR-0013).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Same schema as the form; the id comes from the address.
    const id = personIdSchema.safeParse(userId);
    if (!id.success) return { ok: false, message: E.notFound };
    const parsed = personEditSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: M.invalidForm, fieldErrors: z.flattenError(parsed.error).fieldErrors };
    }
    const values = parsed.data;

    // 3. Save. Expected database refusals become messages, not crashes.
    try {
      await deps.updatePerson({
        p_user_id: id.data,
        p_name: values.name,
        p_surname: values.surname,
        p_email: values.email,
        p_squad_id: values.squadId === "" ? null : Number(values.squadId),
        p_squad_role: values.squadRole === "" ? null : values.squadRole,
      });
      return { ok: true, data: undefined };
    } catch (error) {
      const code = errorCode(error);
      if (code === UNIQUE_VIOLATION) {
        return { ok: false, message: M.emailTaken, fieldErrors: { email: [M.emailTaken] } };
      }
      deps.logError?.(error);
      if (code === INSUFFICIENT_PRIVILEGE) return { ok: false, message: M.forbidden };
      if (code === NO_DATA_FOUND) return { ok: false, message: E.notFound };
      if (code === INVALID_PARAMETER) return { ok: false, message: E.invalidData };
      throw error;
    }
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: E.unexpected };
  }
}

export async function deletePerson(
  userId: unknown,
  deps: DeletePersonDeps,
): Promise<ActionResult<{ outcome: DeleteOutcome; message: string }>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    const id = personIdSchema.safeParse(userId);
    if (!id.success) return { ok: false, message: E.notFound };
    // The button is hidden on one's own page; the database refuses it too.
    if (id.data === auth.userId) return { ok: false, message: E.deleteSelf };

    try {
      const result = await deps.deletePerson(id.data);
      if (result === "silindi") return { ok: true, data: { outcome: "silindi", message: E.deleted } };
      if (result === "pasif") return { ok: true, data: { outcome: "pasif", message: E.deactivated } };
      throw new Error(`prototip_kisi_sil returned an unknown result: ${result}`);
    } catch (error) {
      const code = errorCode(error);
      deps.logError?.(error);
      if (code === INSUFFICIENT_PRIVILEGE) return { ok: false, message: M.forbidden };
      if (code === NO_DATA_FOUND) return { ok: false, message: E.notFound };
      if (code === INVALID_PARAMETER) return { ok: false, message: E.deleteSelf };
      throw error;
    }
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: E.deleteUnexpected };
  }
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const { code } = error as { code: unknown };
  return typeof code === "string" ? code : undefined;
}
