"use server";

// Server Action of the inventory question set (CU-z8r3fece71). Rules: question-set.ts.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { addQuestionToSet, QUESTION_SET_PATH, saveQuestionSet } from "./question-set";
import { appendToSet, readSet, writeSet } from "./question-set-supabase";

export async function saveQuestionSetAction(
  iterationId: number,
  input: unknown,
): Promise<ActionResult> {
  let client: ReturnType<typeof createClient> | undefined;
  const supabase = () => (client ??= createClient());

  const result = await saveQuestionSet(iterationId, input, {
    authorize: async () =>
      requirePermission("period_questions", "update", { supabase: await supabase() }),
    saveSet: async (id, questions) => writeSet(await supabase(), id, questions),
    logError: (error) => console.error("[saveQuestionSetAction]", error),
  });
  if (result.ok) {
    revalidatePath(QUESTION_SET_PATH);
    // The same set is shown in the question bank's "Envanter soruları" tab.
    revalidatePath("/soru-havuzu");
    // The database copies the saved questions into the iteration's draft inventory periods.
    revalidatePath("/donemler/[periodId]/sorular", "page");
  }
  return result;
}

/** "Yeni soru" on the question bank's inventory tab: adds one question to the iteration's set. */
export async function addInventoryQuestionAction(iterationId: number, input: unknown): Promise<ActionResult> {
  let client: ReturnType<typeof createClient> | undefined;
  const supabase = () => (client ??= createClient());

  const result = await addQuestionToSet(iterationId, input, {
    authorize: async () =>
      requirePermission("period_questions", "update", { supabase: await supabase() }),
    getSet: async (id) => readSet(await supabase(), id),
    saveSet: async (id, questions) => writeSet(await supabase(), id, questions),
    appendQuestions: async (id, questions) => appendToSet(await supabase(), id, questions),
    logError: (error) => console.error("[addInventoryQuestionAction]", error),
  });
  if (result.ok) {
    revalidatePath(QUESTION_SET_PATH);
    revalidatePath("/soru-havuzu");
    revalidatePath("/donemler/[periodId]/sorular", "page");
  }
  return result;
}
