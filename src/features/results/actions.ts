"use server";

// Sonuç Server Action'ları (US 3.1.2). İnce tutulur: kurallar compute-results.ts'de,
// bu dosya onları Supabase'e bağlar.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import { type ComputeResultsDeps, computeResults, type ComputeSummary } from "./compute-results";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";

export async function computeResultsAction(periodId: string): Promise<ActionResult<ComputeSummary>> {
  const result = await computeResults(periodId, computeResultsDeps());
  if (result.ok) revalidatePath(`/donemler/${periodId}/sonuclar`);
  return result;
}

function computeResultsDeps(): ComputeResultsDeps {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    getUserId: session.getUserId,
    canWriteResults: () => session.hasPermission("participant_results", "create"),

    async getPeriod(periodId) {
      return check(
        await (await deg360()).from("periods").select("status, result_status").eq("id", periodId).maybeSingle(),
      );
    },

    async listScores(periodId) {
      return check(await (await deg360()).rpc("get_period_scores", { p_period_id: periodId }));
    },

    async listQuestionWeights(periodId) {
      return check(await (await deg360()).from("period_questions").select("id, weight").eq("period_id", periodId));
    },

    async listScoreLevels(periodId) {
      return check(
        await (await deg360()).from("score_levels").select("id, label, min_score, max_score").eq("period_id", periodId),
      );
    },

    async listTypeWeights(periodId) {
      return check(
        await (await deg360()).from("period_type_weights").select("evaluation_type, weight").eq("period_id", periodId),
      );
    },

    async listParticipantIds(periodId) {
      // Katılımcıyı değerlendiren ilişkiler; member_to_* mentoru ve program ekibini değerlendirir.
      return check(
        await (await deg360())
          .from("assignments")
          .select("ratee_id")
          .eq("period_id", periodId)
          .is("removed_at", null)
          .in("rater_type", ["self", "teammate", "mentor", "program_team"]),
      );
    },

    async replaceResults(periodId, rows) {
      // supabase-js tek işlem (transaction) açamaz: önce eskiler silinir, sonra yeniler yazılır.
      // Yazma yarıda kalırsa ekran eksik sonuç gösterir; buton tekrar çalıştırılınca düzelir.
      const db = await deg360();
      check(await db.from("participant_results").delete().eq("period_id", periodId));
      check(await db.from("participant_type_scores").delete().eq("period_id", periodId));
      if (rows.participantResults.length > 0) {
        check(await db.from("participant_results").insert(rows.participantResults));
      }
      if (rows.typeScores.length > 0) {
        check(await db.from("participant_type_scores").insert(rows.typeScores));
      }
      // Dönem başına tek satır: yeniden hesaplamada güncellenir.
      check(
        await db
          .from("period_results")
          .upsert({ ...rows.periodResult, computed_at: new Date().toISOString() }, { onConflict: "period_id" }),
      );
    },

    logError: logTo("computeResultsAction"),
  };
}
