// Sonuç hesaplamanın (US 3.1.2) Supabase bağlantısı. İnce tutulur: kurallar compute-results.ts'de.
// Normal sunucu client'ı (kullanıcının oturumu); RLS geçerlidir (ADR-0005). actions.ts ve ağırlık kaydı
// (evaluation-weights, rev25b) kullanır.
import "server-only";

import { requirePermission } from "@/lib/auth/guard";

import type { ComputeResultsDeps } from "./compute-results";
import { competencyWeightDeps } from "./competency-weights-supabase";
import { externalScoreSourceDeps } from "./external-type-scores-supabase";
import { keepComputedAt } from "./keep-computed-at";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";
import { replaceTeamResults } from "./write-team-results";

export type Deg360Client = ReturnType<Awaited<ReturnType<ReturnType<typeof lazyClient>>>["schema"]>;

// load-results.ts'deki computedAt ile aynı ölçüt: üç sonuç tablosundan birinde satır olması.
export async function hasPeriodResults(db: Deg360Client, periodId: string): Promise<boolean> {
  for (const table of ["period_results", "participant_type_scores", "participant_results"] as const) {
    const rows = check(await db.from(table).select("period_id").eq("period_id", periodId).limit(1));
    if (rows && rows.length > 0) return true;
  }
  return false;
}

export function computeResultsDeps(periodId: unknown): ComputeResultsDeps {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    // rev25b: technical and inventory type scores, read only when those types have a weight.
    ...externalScoreSourceDeps(deg360),
    ...competencyWeightDeps(deg360),
    getUserId: session.getUserId,
    canWriteResults: async () =>
      (
        await requirePermission("participant_results", "create", {
          supabase: await supabase(),
          audit: { resource: "compute_results", periodId },
        })
      ).ok,

    async getPeriod(periodId) {
      return check(
        await (await deg360())
          .from("periods")
          .select("status, result_status, team_id")
          .eq("id", periodId)
          .maybeSingle(),
      );
    },

    async startComputation(periodId) {
      return Boolean(check(await (await deg360()).rpc("start_result_computation", { p_period_id: periodId })));
    },

    async finishComputation(periodId) {
      check(await (await deg360()).rpc("finish_result_computation", { p_period_id: periodId }));
    },

    async hasComputedResults(periodId) {
      return hasPeriodResults(await deg360(), periodId);
    },

    async listScores(periodId) {
      return check(await (await deg360()).rpc("get_period_scores", { p_period_id: periodId }));
    },

    async listQuestionWeights(periodId) {
      return check(await (await deg360()).from("period_questions").select("id, weight").eq("period_id", periodId));
    },

    async listScoreLevels(periodId) {
      return check(
        await (await deg360())
          .from("score_levels")
          .select("id, label, min_score, max_score, rater_type")
          .eq("period_id", periodId),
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
      // US 5.1.3 AC3: içeriği değişmeyen satır eski computed_at'ini korur (keep-computed-at.ts).
      const db = await deg360();
      const now = new Date().toISOString();
      const [oldResults, oldTypeScores, oldPeriodResult] = await Promise.all([
        db.from("participant_results").select("*").eq("period_id", periodId),
        db.from("participant_type_scores").select("*").eq("period_id", periodId),
        db.from("period_results").select("*").eq("period_id", periodId),
      ]);
      const participantResults = keepComputedAt(rows.participantResults, check(oldResults), now);
      const typeScores = keepComputedAt(rows.typeScores, check(oldTypeScores), now);
      const [periodResult] = keepComputedAt([rows.periodResult], check(oldPeriodResult), now);

      check(await db.from("participant_results").delete().eq("period_id", periodId));
      check(await db.from("participant_type_scores").delete().eq("period_id", periodId));
      if (participantResults.length > 0) {
        check(await db.from("participant_results").insert(participantResults));
      }
      if (typeScores.length > 0) {
        check(await db.from("participant_type_scores").insert(typeScores));
      }
      // Dönem başına tek satır: yeniden hesaplamada güncellenir.
      check(await db.from("period_results").upsert(periodResult, { onConflict: "period_id" }));
      // Ekip ortalaması: dönemin bütün satırları yeniden yazılır (write-team-results.ts).
      await replaceTeamResults(db, periodId, rows.teamResults, now);
    },

    logError: logTo("computeResultsAction"),
  };
}
