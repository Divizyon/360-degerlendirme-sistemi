// Reads for the sprint pages (050). Per user and per request (cacheComponents).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";

import {
  loadSprintEdit,
  loadSprintParticipants,
  type SprintEditData,
  type SprintParticipantsData,
} from "./load-sprint-detail";
import { loadSprintsPage, type SprintsPageData } from "./load-sprints";
import { loadSprintEditDeps, loadSprintParticipantsDeps, loadSprintsDeps } from "./supabase-deps";

/** "Sprintler" list: program periods, the chosen one's sprints, and which buttons show. */
export async function getSprintsPage(requestedIterationId: number | undefined): Promise<ActionResult<SprintsPageData>> {
  await connection();
  return loadSprintsPage(requestedIterationId, loadSprintsDeps());
}

/** "Sprint düzenle": the sprint, its program period and the other sprints. Null data = not found. */
export async function getSprintEdit(sprintId: number): Promise<ActionResult<SprintEditData | null>> {
  await connection();
  return loadSprintEdit(sprintId, loadSprintEditDeps());
}

/** "Sprint katılımcıları": members and candidates. Null data = not found. */
export async function getSprintParticipants(sprintId: number): Promise<ActionResult<SprintParticipantsData | null>> {
  await connection();
  return loadSprintParticipants(sprintId, loadSprintParticipantsDeps());
}
