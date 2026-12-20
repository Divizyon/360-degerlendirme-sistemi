"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import { addParticipant } from "./add-participant";
import { deletePerson, type DeleteOutcome, updatePerson } from "./edit-person";
import { PARTICIPANTS_PATH, personHref } from "./paths";
import type { PersonKind } from "./roster";
import { addParticipantDeps, deletePersonDeps, updatePersonDeps } from "./supabase-deps";

/** "Kişi ekle": saves the person with their kind (session and role checked first). */
export async function addParticipantAction(
  input: unknown,
): Promise<ActionResult<{ id: string; kind: PersonKind }>> {
  const result = await addParticipant(input, addParticipantDeps());
  if (result.ok) revalidatePath(PARTICIPANTS_PATH);
  return result;
}

/** "Düzenle": name, surname, email; for participants squad and role (session and role first). */
export async function updatePersonAction(userId: unknown, input: unknown): Promise<ActionResult> {
  const result = await updatePerson(userId, input, updatePersonDeps());
  if (result.ok && typeof userId === "string") {
    revalidatePath(PARTICIPANTS_PATH);
    revalidatePath(personHref(userId));
  }
  return result;
}

/** "Sil": removes the person, or makes them passive when records point to them. */
export async function deletePersonAction(
  userId: unknown,
): Promise<ActionResult<{ outcome: DeleteOutcome; message: string }>> {
  const result = await deletePerson(userId, deletePersonDeps());
  if (result.ok && typeof userId === "string") {
    revalidatePath(PARTICIPANTS_PATH);
    revalidatePath(personHref(userId));
  }
  return result;
}
