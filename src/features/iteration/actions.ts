"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import { createIteration } from "./create-iteration";
import { ITERATION_LIST_PATH } from "./paths";
import { createIterationDeps } from "./supabase-deps";

/** "Yeni dönem": saves the semester and its sprints (session and permission checked first). */
export async function createIterationAction(input: unknown): Promise<ActionResult<{ id: number }>> {
  const result = await createIteration(input, createIterationDeps());
  // The period list's semester and sprint choices must show the new rows.
  if (result.ok) revalidatePath(ITERATION_LIST_PATH);
  return result;
}
