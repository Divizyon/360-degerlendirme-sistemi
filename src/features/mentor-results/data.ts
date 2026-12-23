// Mentorun Sonuçlarım verisi (CU-z8r3fedk9n). Normal sunucu client'ı; get_my_feedback_* yalnız oturumdaki
// kişinin kendi yayımlanmış dönemlerini döndürür. Ham yanıt tablosu okunmaz.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { loadMentorResults, type MentorResultsData } from "./load-mentor-results";
import { callMentorResultsRpc } from "./rpc-types";

function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

export async function getMentorResultsData(periodParam: string | null): Promise<ActionResult<MentorResultsData>> {
  await connection();
  let clientPromise: Promise<ServerClient> | undefined;
  const supabase = () => (clientPromise ??= createClient());

  return loadMentorResults(periodParam, {
    async authorize() {
      const auth = await requireRole(["mentor"], {
        supabase: await supabase(),
        audit: { resource: "mentor_results_page", periodId: periodParam },
      });
      return auth.ok ? { ok: true } : auth;
    },
    async listFeedbackPeriods() {
      return check(await (await supabase()).schema("deg360").rpc("get_my_feedback_periods"));
    },
    async listPeriodMeta(periodIds) {
      return check(
        await (await supabase()).schema("deg360").from("periods").select("id, title, iteration_id, team_id, starts_at, ends_at, published_at").in("id", periodIds),
      );
    },
    async getScores(periodId) {
      return check(await (await supabase()).schema("deg360").rpc("get_my_feedback_scores", { p_period_id: periodId }));
    },
    async getEvaluatorCount(periodId) {
      return check(await callMentorResultsRpc(await supabase(), "get_my_mentor_evaluator_count", { p_period_id: periodId }));
    },
    async listCompetencies(ids) {
      return check(await (await supabase()).schema("deg360").from("competencies").select("id, name").in("id", ids));
    },
    async listIterations(ids) {
      return check(await (await supabase()).schema("ortak").from("iterations").select("id, name").in("id", ids));
    },
    logError: (error) => console.error("[getMentorResultsData]", error),
  });
}
