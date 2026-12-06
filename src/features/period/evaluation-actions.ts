"use server";

// Server Actions for the evaluation form (US 1.5.1): saving one answer and
// sending the form. Kept thin: the rules live in evaluation-answer-save.ts and
// evaluation-submit.ts; this file only connects them to Supabase (server
// client, RLS applies). The task table is never written directly; only the
// database functions submit_response and submit_assignment are called.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import type { Database } from "@/types/database";

import {
  saveEvaluationAnswer,
  type SaveEvaluationAnswerDeps,
  type SaveEvaluationAnswerInput,
  type SubmitResponseArgs,
} from "./evaluation-answer-save";
import { submitEvaluation, type SubmitEvaluationDeps } from "./evaluation-submit";
import { createEvaluationReadDeps } from "./get-evaluation-form";
import { createLazyClient, DatabaseError } from "./supabase-deps";

type SubmitResponseRpcArgs = Database["deg360"]["Functions"]["submit_response"]["Args"];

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

/**
 * The only type override for submit_response. The generated types show
 * p_option_id and p_text as `string`, because Supabase CLI does not mark
 * function arguments as nullable. The SQL function takes null for both: an
 * option answer has no text, an open ended answer has no option, and a cleared
 * open ended answer has neither. So null is sent on purpose here.
 */
function toSubmitResponseRpcArgs(args: SubmitResponseArgs): SubmitResponseRpcArgs {
  return {
    p_assignment_id: args.assignmentId,
    p_period_question_id: args.questionId,
    p_option_id: args.optionId,
    p_text: args.text,
    p_duration_ms: args.durationMs,
  } as unknown as SubmitResponseRpcArgs;
}
