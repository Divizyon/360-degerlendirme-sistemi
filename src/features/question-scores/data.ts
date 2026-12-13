// Reads the scoring page data from Supabase (US 1.2.3, T1.2.3-01). Rules are in load-scoring.ts.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { checkPermission, requirePermission } from "@/lib/auth/guard";

import { loadScoring, type ScoringPageData } from "./load-scoring";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";

export async function getScoringPageData(periodId: string): Promise<ActionResult<ScoringPageData>> {
  // Per-user data: wait for a real request.
  await connection();

  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return loadScoring(periodId, {
    getUserId: session.getUserId,
    canReadQuestions: async () =>
      (await requirePermission("period_questions", "read", { supabase: await supabase() })).ok,
    canEditScoring: async () => {
      const client = await supabase();
      const results = await Promise.all([
        checkPermission("period_questions", "update", { supabase: client }),
        checkPermission("question_options", "update", { supabase: client }),
      ]);
      return results.every(Boolean);
    },

    async getPeriod(id) {
      return check(await (await deg360()).from("periods").select("id, title, status").eq("id", id).maybeSingle());
    },

    async listQuestions(id) {
      return check(
        await (await deg360())
          .from("period_questions")
          .select("id, position, body, question_type, weight, question_options!question_options_period_question_id_fkey(id, label, position, score)")
          .eq("period_id", id)
          .order("position"),
      );
    },

    logError: logTo("getScoringPageData"),
  });
}
