// Düzeltme sonrası güncellemenin (T3.1.4-1) Supabase bağlantısı. İnce tutulur: kurallar recalculate-results.ts'de.
// Normal sunucu client'ı (kullanıcının oturumu) kullanılır; RLS geçerlidir (ADR-0005).
//
// Kullanım: bir değerlendirmeyi düzelten Server Action (ör. US 2.4.5, T2.4.5-2) düzeltme başarılı olduktan
// sonra düzeltilen katılımcılarla çağırır:
//   await recalculateResults({ periodId, participantIds: [rateeId] }, recalculateResultsDeps());
import "server-only";

import { requirePermission } from "@/lib/auth/guard";

import { keepComputedAt } from "./keep-computed-at";
import type { RecalculateResultsDeps } from "./recalculate-results";
import { competencyWeightDeps } from "./competency-weights-supabase";
import { externalScoreSourceDeps } from "./external-type-scores-supabase";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";
import { replaceTeamResults } from "./write-team-results";

export function recalculateResultsDeps(): RecalculateResultsDeps {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    // rev25b: technical and inventory type scores, read only when those types have a weight.
    ...externalScoreSourceDeps(deg360),
    ...competencyWeightDeps(deg360),
    getUserId: session.getUserId,
    canWriteResults: async (periodId) =>
      (
        await requirePermission("participant_results", "create", {
          supabase: await supabase(),
          audit: { resource: "recalculate_results", periodId },
        })
      ).ok,

    async getPeriod(periodId) {
      return check(
        await (await deg360()).from("periods")
          .select("status, result_status, team_id")
          .eq("id", periodId)
          .maybeSingle(),
      );
    },

    async hasComputedResults(periodId) {
      // approveResults ile aynı ölçüt: üç sonuç tablosundan birinde satır olması.
      const db = await deg360();
      for (const table of ["period_results", "participant_type_scores", "participant_results"] as const) {
        const rows = check(await db.from(table).select("period_id").eq("period_id", periodId).limit(1));
        if (rows && rows.length > 0) return true;
      }
      return false;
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

    async replaceParticipantResults(periodId, participantIds, rows, updatedAt) {
      // supabase-js tek işlem (transaction) açamaz: önce düzeltilen katılımcıların eski satırları silinir,
      // sonra yenileri yazılır. Diğer katılımcıların satırlarına dokunulmaz (AC3).
      // Yazma yarıda kalırsa düzeltme yeniden kaydedilince ya da bu fonksiyon tekrar çağrılınca düzelir.
      const db = await deg360();
      const ids = [...participantIds];
      // US 5.1.3 AC3: içeriği değişmeyen satır eski computed_at'ini korur (keep-computed-at.ts).
      const [oldResults, oldTypeScores, oldPeriodResult] = await Promise.all([
        db.from("participant_results").select("*").eq("period_id", periodId).in("participant_id", ids),
        db.from("participant_type_scores").select("*").eq("period_id", periodId).in("participant_id", ids),
        db.from("period_results").select("*").eq("period_id", periodId),
      ]);
      const participantResults = keepComputedAt(rows.participantResults, check(oldResults), updatedAt);
      const typeScores = keepComputedAt(rows.typeScores, check(oldTypeScores), updatedAt);
      const [periodResult] = keepComputedAt([rows.periodResult], check(oldPeriodResult), updatedAt);

      check(await db.from("participant_results").delete().eq("period_id", periodId).in("participant_id", ids));
      check(await db.from("participant_type_scores").delete().eq("period_id", periodId).in("participant_id", ids));
      if (participantResults.length > 0) {
        check(await db.from("participant_results").insert(participantResults));
      }
      if (typeScores.length > 0) {
        check(await db.from("participant_type_scores").insert(typeScores));
      }
      // Sprint toplamı herkesin puanına bağlıdır: dönem satırı değiştiyse güncellenir.
      check(await db.from("period_results").upsert(periodResult, { onConflict: "period_id" }));
      // Ekip ortalaması dönemin bütün katılımcılarından hesaplanmıştır: katılımcıyla sınırlanmadan,
      // dönemin bütün ekip satırları yeniden yazılır.
      await replaceTeamResults(db, periodId, rows.teamResults, updatedAt);
      // AC4: ekranlarda gösterilen son güncellenme zamanı.
      check(await db.from("periods").update({ results_updated_at: updatedAt }).eq("id", periodId));
    },

    now: () => new Date(),
    logError: logTo("recalculateResults"),
  };
}
