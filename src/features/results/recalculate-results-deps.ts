// Düzeltme sonrası güncellemenin (T3.1.4-1) Supabase bağlantısı. İnce tutulur: kurallar recalculate-results.ts'de.
// Normal sunucu client'ı (kullanıcının oturumu) kullanılır; RLS geçerlidir (ADR-0005).
//
// Kullanım: bir değerlendirmeyi düzelten Server Action (ör. US 2.4.5, T2.4.5-2) düzeltme başarılı olduktan
// sonra düzeltilen katılımcılarla çağırır:
//   await recalculateResults({ periodId, participantIds: [rateeId] }, recalculateResultsDeps());
import "server-only";

import type { RecalculateResultsDeps } from "./recalculate-results";
import { check, lazyClient, logAccessDeniedWith, logTo, sessionDeps } from "./supabase-deps";

export function recalculateResultsDeps(): RecalculateResultsDeps {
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
      check(await db.from("participant_results").delete().eq("period_id", periodId).in("participant_id", ids));
      check(await db.from("participant_type_scores").delete().eq("period_id", periodId).in("participant_id", ids));
      if (rows.participantResults.length > 0) {
        check(await db.from("participant_results").insert(rows.participantResults.map((r) => ({ ...r, computed_at: updatedAt }))));
      }
      if (rows.typeScores.length > 0) {
        check(await db.from("participant_type_scores").insert(rows.typeScores.map((r) => ({ ...r, computed_at: updatedAt }))));
      }
      // Sprint toplamı herkesin puanına bağlıdır: dönem satırı güncellenir.
      check(await db.from("period_results").upsert({ ...rows.periodResult, computed_at: updatedAt }, { onConflict: "period_id" }));
      // AC4: ekranlarda gösterilen son güncellenme zamanı.
      check(await db.from("periods").update({ results_updated_at: updatedAt }).eq("id", periodId));
    },

    now: () => new Date(),
    logAccessDenied: logAccessDeniedWith(supabase),
    logError: logTo("recalculateResults"),
  };
}
