// Sonuç ekranının verisini Supabase'den okur (US 3.1.2, T3.1.2-2). İnce tutulur: kurallar load-results.ts'de.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { checkPermission, requirePermission } from "@/lib/auth/guard";
import { callCommentRpc } from "@/lib/comment-rpc";

import { loadResults, type ResultsPageData } from "./load-results";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";

export async function getResultsPageData(periodId: string): Promise<ActionResult<ResultsPageData>> {
  // Kişiye özel veri: gerçek bir istek beklenir (bkz. period-form-options.ts).
  await connection();

  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return loadResults(periodId, {
    getUserId: session.getUserId,
    canReadResults: async () =>
      (
        await requirePermission("participant_results", "read", {
          supabase: await supabase(),
          audit: { resource: "results_page", periodId },
        })
      ).ok,
    canWriteResults: async () => checkPermission("participant_results", "create", { supabase: await supabase() }),
    canApproveResults: async () => checkPermission("periods", "update", { supabase: await supabase() }),
    canReadComments: async () => checkPermission("responses", "read", { supabase: await supabase() }),

    async getPeriod(id) {
      return check(
        await (await deg360())
          .from("periods")
          .select("id, title, status, result_status, approved_by, approved_at, published_at, results_updated_at")
          .eq("id", id)
          .maybeSingle(),
      );
    },

    async listParticipantResults(id) {
      return check(
        await (await deg360())
          .from("participant_results")
          .select("participant_id, competency_id, rater_type, rater_id, avg_score, rater_count, computed_at")
          .eq("period_id", id),
      );
    },

    async listTypeScores(id) {
      return check(
        await (await deg360())
          .from("participant_type_scores")
          .select("participant_id, evaluation_type, score, computed_at")
          .eq("period_id", id),
      );
    },

    async getPeriodResult(id) {
      return check(
        await (await deg360())
          .from("period_results")
          .select("total_score, average_score, scored_count, unscored_count, computed_at")
          .eq("period_id", id)
          .maybeSingle(),
      );
    },

    async listTypeWeights(id) {
      return check(
        await (await deg360()).from("period_type_weights").select("evaluation_type, weight").eq("period_id", id),
      );
    },

    async listParticipantIds(id) {
      return check(
        await (await deg360())
          .from("assignments")
          .select("ratee_id")
          .eq("period_id", id)
          .is("removed_at", null)
          .in("rater_type", ["self", "teammate", "mentor", "program_team"]),
      );
    },

    async listComments(id) {
      // _v3 (CU-z8r3fedk9n): yetkinlik adı ve yorum türüyle; anonim ilişkilerde rater_id null.
      return check(await callCommentRpc(await supabase(), "get_period_comments_v3", { p_period_id: id }));
    },

    async listCompetencies(ids) {
      return check(await (await deg360()).from("competencies").select("id, name").in("id", ids));
    },

    async listUsers(ids) {
      return check(await (await supabase()).schema("ortak").from("users").select("id, name, surname").in("id", ids));
    },

    logError: logTo("getResultsPageData"),
  });
}
