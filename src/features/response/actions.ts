"use server";

// Server Action for saving an answer. Kept thin: the rules live in
// submit-response.ts. The answer screen must save through this action so the
// AC5 text rule always runs (US 1.2.1).
import "server-only";

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";

import { submitResponse } from "./submit-response";

const questionRowSchema = z.object({
  question_type: z.enum(["scale", "multiple_choice", "open_ended", "true_false"]),
  question_options: z.array(z.object({ id: z.string() })),
});

export async function submitResponseAction(input: unknown): Promise<ActionResult> {
  let supabase: ServerClient | undefined;

  return submitResponse(input, {
    async authorize() {
      // Every role can be a rater; the database checks the assignment itself.
      const auth = await requireRole(ROLES);
      if (auth.ok) supabase = auth.supabase;
      return auth.ok ? { ok: true } : { ok: false, message: auth.message };
    },

    async getQuestion(periodQuestionId) {
      if (!supabase) throw new Error("authorize must run first");
      const { data, error } = await supabase
        .schema("deg360")
        .from("period_questions")
        .select("question_type, question_options!question_options_period_question_id_fkey(id)")
        .eq("id", periodQuestionId)
        .maybeSingle();
      if (error) throw new Error(`Could not read question: ${error.message}`);
      if (data === null) return null;
      const row = questionRowSchema.parse(data);
      return {
        questionType: row.question_type,
        optionIds: row.question_options.map((option) => option.id),
      };
    },

    async submit(args) {
      if (!supabase) throw new Error("authorize must run first");
      const { error } = await supabase.schema("deg360").rpc("submit_response", args);
      // Keep the code: submit_response raises 42501 when the person may not answer.
      if (error) throw Object.assign(new Error(error.message), { code: error.code });
    },

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[submitResponseAction]", error);
    },
  });
}
