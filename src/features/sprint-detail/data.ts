// Ekip detayının (088; sprint + ekip) verisini Supabase'den okur. İnce tutulur: kurallar load-sprint-detail.ts'de.
// Normal sunucu client'ı (kullanıcının oturumu) kullanılır; RLS geçerlidir, admin client yok. Bütün okumalar yetki
// kontrolünden sonra; kişi adları yalnız program ekibinde okunur (ADR-0005, canSeeNames).
//
// Sonuçlar özetinin verisi sonuçlar sayfasının veri fonksiyonundan (team-results getTeamResultsPageData) gelir: ekibin
// puanı, tabanı, seyri, katılımı ve yetkinlik değişimleri iki ekranda aynı okuma ve aynı kurallarla hesaplanır. Bir feature başka
// feature'ın veri dosyasını içe aktarmaz (AGENTS.md); okuma fonksiyonunu sayfa verir (loadOverview), yetki kontrolünden
// sonra çağrılır.
import "server-only";

import { connection } from "next/server";

import { check, lazyClient, logTo } from "@/features/results/supabase-deps";
import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import { checkPermission, requirePermission } from "@/lib/auth/guard";
import { callCommentRpc } from "@/lib/comment-rpc";

import {
  loadTeamDetail,
  type LoadTeamDetailDeps,
  type TeamDetailResult,
  type TeamDetailTarget,
} from "./load-sprint-detail";

export async function getTeamDetail(
  target: TeamDetailTarget,
  loadOverview: LoadTeamDetailDeps["loadOverview"],
): Promise<TeamDetailResult> {
  // Kişiye özel veri: gerçek bir istek beklenir.
  await connection();

  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");
  const ortak = async () => (await supabase()).schema("ortak");

  return loadTeamDetail(target, {
    async authorize() {
      // Sonuçlar sayfasıyla aynı izin; ret audit_log'a yazılır.
      const auth = await requirePermission("participant_results", "read", {
        supabase: await supabase(),
        audit: { resource: "team_detail_page" },
      });
      // Rol, izin kontrolünün okuduğu oturumdan (getCurrentUser) gelir; ayrı bir rol okuması yapılmaz.
      return auth.ok ? { ok: true, role: auth.user.role } : { ok: false, message: auth.message };
    },

    loadOverview,

    async listIterationSprints(iterationIds) {
      return check(await (await ortak()).from("sprints").select("id, name, iteration_id").in("iteration_id", iterationIds));
    },

    async listPublishedPeriods(sprintIds) {
      const db = await deg360();
      return fetchAllPages(async (from, to) =>
        check(
          await db
            .from("periods")
            .select("id, sprint_id")
            .in("sprint_id", sprintIds)
            .eq("result_status", "published")
            .not("source", "in", "(baseline_inventory,end_inventory)")
            .not("team_id", "is", null)
            .order("id")
            .range(from, to),
        ) ?? [],
      );
    },

    async listRelationResults(periodIds) {
      // İlişki bazında yetkinlik puanı: öz, akran (ekip) ve mentor (yönetici); değerlendirici bazındaki satırlar
      // (rater_id dolu) okunmaz.
      const db = await deg360();
      return fetchAllPages(async (from, to) =>
        check(
          await db
            .from("participant_results")
            .select("id, period_id, participant_id, competency_id, rater_type, rater_id, avg_score")
            .in("period_id", periodIds)
            .in("rater_type", ["self", "teammate", "mentor"])
            .is("rater_id", null)
            .not("competency_id", "is", null)
            .order("id")
            .range(from, to),
        ) ?? [],
      );
    },

    async listOverallScores(periodIds, participantIds) {
      // Katılımcı genel puanı: tür ağırlıklı puan (evaluation_type boş; build-period-results.ts). Önceki dönemde yalnız
      // ekibin kişileri okunur.
      const db = await deg360();
      return fetchAllPages(async (from, to) => {
        let query = db
          .from("participant_type_scores")
          .select("id, period_id, participant_id, score")
          .in("period_id", periodIds)
          .is("evaluation_type", null);
        if (participantIds !== undefined) query = query.in("participant_id", participantIds);
        return check(await query.order("id").range(from, to)) ?? [];
      });
    },

    async listUsers(ids) {
      // Yalnız program ekibinde çağrılır (canSeeNames); direktörde kişi adı okunmaz.
      return check(await (await ortak()).from("users").select("id, name, surname").in("id", ids));
    },

    async canReadComments() {
      return checkPermission("responses", "read", { supabase: await supabase() });
    },

    async listComments(periodId) {
      // Yalnız sayı kullanılır; metin ve değerlendirici ekrana gitmez.
      return check(await callCommentRpc(await supabase(), "get_period_comments_v3", { p_period_id: periodId }));
    },

    logError: logTo("getTeamDetail"),
  });
}
