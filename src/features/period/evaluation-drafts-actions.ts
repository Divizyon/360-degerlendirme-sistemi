"use server";

// Taslak değerlendirmeler: save (autosave from the three create flows) and delete
// (list page, and a flow that finished). Each action checks the session and
// permission first (requirePermission periods:create) inside the pure rule.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import {
  deleteEvaluationDraft,
  DRAFTS_PATH,
  saveEvaluationDraft,
  type DraftSaveOutcome,
} from "./evaluation-drafts";
import { deleteDraft, draftExists, insertDraft, updateDraft } from "./evaluation-drafts-store";
import { toPeriodAuthorization } from "./period-access";

export async function saveEvaluationDraftAction(input: unknown): Promise<DraftSaveOutcome> {
  const supabase = await createClient();
  // Not revalidated: the list page reads fresh data on every request (connection()).
  return saveEvaluationDraft(input, {
    authorize: async () => toPeriodAuthorization(await requirePermission("periods", "create", { supabase })),
    insert: (row) => insertDraft(supabase, row),
    update: (id, expectedVersion, row) => updateDraft(supabase, id, expectedVersion, row),
    exists: (id) => draftExists(supabase, id),
    logError: (error) => console.error("[saveEvaluationDraftAction]", error),
  });
}

export async function deleteEvaluationDraftAction(input: unknown): Promise<ActionResult> {
  const supabase = await createClient();
  const result = await deleteEvaluationDraft(input, {
    authorize: async () => toPeriodAuthorization(await requirePermission("periods", "create", { supabase })),
    remove: (id) => deleteDraft(supabase, id),
    logError: (error) => console.error("[deleteEvaluationDraftAction]", error),
  });
  if (result.ok) revalidatePath(DRAFTS_PATH);
  return result;
}
