"use server";

// Server Actions for the evaluation form (US 1.5.1): saving one answer and
// sending the form. Kept thin: the rules live in evaluation-answer-save.ts and
// evaluation-submit.ts; this file only connects them to Supabase (server
// client, RLS applies). The task table is never written directly; only the
// database functions submit_response and submit_assignment are called.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import {
  saveEvaluationAnswer,
  toSubmitResponseRpcArgs,
  type SaveEvaluationAnswerDeps,
  type SaveEvaluationAnswerInput,
} from "./evaluation-answer-save";
import { submitEvaluation, type SubmitEvaluationDeps } from "./evaluation-submit";
import { createEvaluationReadDeps } from "./get-evaluation-form";
import { createLazyClient, DatabaseError } from "./supabase-deps";

export async function saveEvaluationAnswerAction(
  input: SaveEvaluationAnswerInput,
): Promise<ActionResult> {
  // No revalidatePath: autosave runs often and the form keeps its own state.
  return saveEvaluationAnswer(input, createSaveDeps());
}

export async function submitEvaluationAction(input: {
  assignmentId: string;
}): Promise<ActionResult> {
  const result = await submitEvaluation(input, createSubmitDeps());
  if (result.ok) {
    revalidatePath("/degerlendirmelerim");
    revalidatePath(`/degerlendirmeler/${input.assignmentId}`);
  }
  return result;
}

function createSaveDeps(): SaveEvaluationAnswerDeps {
  const supabase = createLazyClient();

  return {
    ...createEvaluationReadDeps(supabase),

    async submitResponse(args) {
      const { error } = await (await supabase())
        .schema("deg360")
        .rpc("submit_response", toSubmitResponseRpcArgs(args));
      if (error) throw new DatabaseError(error);
    },

    now: () => new Date(),

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[saveEvaluationAnswerAction]", error);
    },
  };
}

function createSubmitDeps(): SubmitEvaluationDeps {
  const supabase = createLazyClient();

  return {
    ...createEvaluationReadDeps(supabase),

    async submitAssignment(assignmentId) {
      const { error } = await (await supabase())
        .schema("deg360")
        .rpc("submit_assignment", { p_assignment_id: assignmentId });
      if (error) throw new DatabaseError(error);
    },

    now: () => new Date(),

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[submitEvaluationAction]", error);
    },
  };
}
