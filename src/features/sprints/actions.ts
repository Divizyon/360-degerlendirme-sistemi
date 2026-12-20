"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import { createSprint } from "./create-sprint";
import { SPRINT_LIST_PATH } from "./paths";
import { SPRINT_MESSAGES } from "./schemas";
import { addSprintParticipants, removeSprintParticipant } from "./sprint-participants";
import { createSprintDeps, sprintParticipantDeps, updateSprintDeps } from "./supabase-deps";
import { updateSprint } from "./update-sprint";

/** The period list (/donemler, its timeline and sprint wizard) and the roster read sprints and squads per request. */
const PERIOD_LIST_PATH = "/donemler";
const ROSTER_PATH = "/katilimcilar";

function revalidateSprintPages(withRoster: boolean) {
  // "layout": the list and its sub-pages (/sprintler/<id>/duzenle, /katilimcilar).
  revalidatePath(SPRINT_LIST_PATH, "layout");
  revalidatePath(PERIOD_LIST_PATH, "layout");
  if (withRoster) revalidatePath(ROSTER_PATH);
}

/** "Sprint oluştur": saves one sprint in a program period (session and permission checked first). */
export async function createSprintAction(
  input: unknown,
): Promise<ActionResult<{ id: number; iterationId: number }>> {
  const result = await createSprint(input, createSprintDeps());
  if (result.ok) revalidateSprintPages(false);
  return result;
}

/** "Sprint düzenle" (050 EK 1): name and dates; a new name renames the sprint's squad too. */
export async function updateSprintAction(
  sprintId: unknown,
  input: unknown,
): Promise<ActionResult<{ id: number; iterationId: number }>> {
  const result = await updateSprint(sprintId, input, updateSprintDeps());
  // A failed squad rename still saved the sprint: refresh in both cases.
  if (result.ok || result.message === SPRINT_MESSAGES.squadRenameFailed) revalidateSprintPages(true);
  return result;
}

/** "Katılımcı ekle" (050 EK 1): active `uye` rows in the sprint's squad (created when missing). */
export async function addSprintParticipantsAction(
  sprintId: unknown,
  userIds: unknown,
): Promise<ActionResult<{ added: number; squadId: number }>> {
  const result = await addSprintParticipants({ sprintId, userIds }, sprintParticipantDeps());
  if (result.ok) revalidateSprintPages(true);
  return result;
}

/** "Çıkar" (050 EK 1): writes left_on (no delete). */
export async function removeSprintParticipantAction(sprintId: unknown, userId: unknown): Promise<ActionResult> {
  const result = await removeSprintParticipant({ sprintId, userId }, sprintParticipantDeps());
  if (result.ok) revalidateSprintPages(true);
  return result;
}
