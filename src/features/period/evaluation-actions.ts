"use server";

// Server Actions for the evaluation form (US 1.5.1): saving one answer,
// sending the form and reopening a sent form (program team, T1.5.1-03).
// Kept thin: the rules live in evaluation-answer-save.ts, evaluation-submit.ts
// and reopen-assignment.ts; this file only connects them to Supabase (server
// client, RLS applies). The task table is never written directly; only the
// database functions submit_response, submit_assignment and reopen_assignment
// are called.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import {
  saveEvaluationAnswer,
  toSubmitResponseRpcArgs,
  type SaveEvaluationAnswerDeps,
  type SaveEvaluationAnswerInput,
} from "./evaluation-answer-save";
import { submitEvaluation, type SubmitEvaluationDeps } from "./evaluation-submit";
import { createEvaluationReadDeps } from "./get-evaluation-form";
import { toPeriodAuthorization } from "./period-access";
import { PERIOD_LIST_PATH } from "./period-list-filters";
import { reopenAssignment, type ReopenAssignmentDeps } from "./reopen-assignment";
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

/**
 * The program team reopens a sent form while the period is active (T1.5.1-03,
 * AC5). deg360.reopen_assignment writes the audit record in the same
 * transaction; the app does not write it.
 */
export async function reopenAssignmentAction(input: {
  assignmentId: string;
  reason: string;
}): Promise<ActionResult> {
  const result = await reopenAssignment(input, createReopenDeps());
  if (!result.ok) return result;
  revalidatePath(`${PERIOD_LIST_PATH}/${result.data.periodId}/atamalar`);
  revalidatePath("/degerlendirmelerim");
  revalidatePath(`/degerlendirmeler/${input.assignmentId}`);
  return { ok: true, data: undefined };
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

    async submitResponse(args) {
      const { error } = await (await supabase())
        .schema("deg360")
        .rpc("submit_response", toSubmitResponseRpcArgs(args));
      if (error) throw new DatabaseError(error);
    },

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

function createReopenDeps(): ReopenAssignmentDeps {
  const supabase = createLazyClient();

  return {
    async authorize() {
      return toPeriodAuthorization(
        await requireRole(["program_ekibi"], { supabase: await supabase() }),
      );
    },

    async fetchAssignment(assignmentId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("assignments")
        .select("id, period_id, rater_id, status, removed_at")
        .eq("id", assignmentId)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      return data;
    },

    async fetchPeriod(periodId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("status, ends_at")
        .eq("id", periodId)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      return data;
    },

    async reopenAssignment(assignmentId, reason) {
      const { error } = await (await supabase())
        .schema("deg360")
        .rpc("reopen_assignment", { p_assignment_id: assignmentId, p_reason: reason });
      if (error) throw new DatabaseError(error);
    },

    now: () => new Date(),

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[reopenAssignmentAction]", error);
    },
  };
}
