// Ekip sonuçları ekranının verisini Supabase'den okur (US 6.3.1, T6.3.1-01). İnce tutulur: kurallar
// load-team-results.ts'de. Normal sunucu client'ı (kullanıcının oturumu) kullanılır; RLS geçerlidir.
import "server-only";

import { connection } from "next/server";

import { check, lazyClient, logTo } from "@/features/results/supabase-deps";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";

import { fetchAllPages } from "./fetch-all-pages";
import { loadTeamResults, type TeamResultsPageData } from "./load-team-results";

/** Sayfa kapsamı (Efe, 22 Ara): ?iterasyon= → ?sprint= (ortak.sprints.id) → ?ekip= (squad; yoksa Tüm ekipler). */
export type TeamResultsScope = { iterationId?: number | null; sprintId: number | null; teamId?: number | null };
import { callTeamResultsRpc } from "./rpc-types";

export async function getTeamResultsPageData(
  scope: TeamResultsScope | number | null,
): Promise<ActionResult<TeamResultsPageData>> {
  const { sprintId, iterationId = null, teamId = null } =
    typeof scope === "object" && scope !== null ? scope : { sprintId: scope };
  // Kişiye özel veri: gerçek bir istek beklenir.
  await connection();

  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");
  const ortak = async () => (await supabase()).schema("ortak");

  return loadTeamResults(sprintId, {
    async authorize() {
      // Program ekibi sonuç okuma izni; ret audit_log'a yazılır.
      const auth = await requirePermission("participant_results", "read", {
        supabase: await supabase(),
        audit: { resource: "team_results_page" },
      });
      return auth.ok ? { ok: true } : auth;
    },

    async listPublishedPeriods() {
      // Dönem sayısı zamanla 1000'i geçebilir; sayfa sayfa okunur (fetch-all-pages.ts).
      const db = await deg360();
      return fetchAllPages(async (from, to) =>
        check(
          await db
            .from("periods")
            .select("id, source, sprint_id, team_id, result_status, published_at, round")
            .eq("result_status", "published")
            .not("source", "in", "(baseline_inventory,end_inventory)")
            .not("sprint_id", "is", null)
            .not("team_id", "is", null)
            .order("id")
            .range(from, to),
        ) ?? [],
      );
    },

    async listSprints(ids) {
      return check(await (await ortak()).from("sprints").select("id, name, starts_on, iteration_id").in("id", ids));
    },

    async listIterationSprints(iterationId) {
      return check(await (await ortak()).from("sprints").select("id, name, starts_on, ends_on").eq("iteration_id", iterationId));
    },

    async listTeams(ids) {
      return check(await (await ortak()).from("squads").select("id, name").in("id", ids));
    },

    async listPeriodResults(periodIds) {
      return check(
        await (await deg360()).from("period_results").select("period_id, average_score").in("period_id", periodIds),
      );
    },

    async listParticipantResults(periodIds) {
      // Yalnızca birleşik yetkinlik sonuçları: değerlendirici bazındaki satırlar ekip puanına girmez.
      // Bir sprintin bütün ekipleri 1000 satırı kolayca geçer; kesilen satır ortalamayı bozacağı için
      // sayfa sayfa okunur (fetch-all-pages.ts).
      const db = await deg360();
      return fetchAllPages(async (from, to) =>
        check(
          await db
            .from("participant_results")
            .select(
              "id, period_id, participant_id, competency_id, rater_type, rater_id, avg_score, rater_count",
            )
            .in("period_id", periodIds)
            .not("rater_type", "is", null)
            .is("rater_id", null)
            .not("competency_id", "is", null)
            .order("id")
            .range(from, to),
        ) ?? [],
      );
    },

    async listCompetencies(ids) {
      return check(await (await deg360()).from("competencies").select("id, name").in("id", ids));
    },

    async listSprintPeriods(sprintId) {
      // Program Geneli: "5 ekipten 3'ü" için yayımlanmamış dönemler de sayılır.
      const db = await deg360();
      return fetchAllPages(async (from, to) =>
        check(
          await db
            .from("periods")
            .select("id, source, team_id, result_status, published_at")
            .eq("sprint_id", sprintId)
            .not("team_id", "is", null)
            .order("id")
            .range(from, to),
        ) ?? [],
      );
    },

    async listPeriodTotals(periodIds) {
      // Ekip kartıyla aynı kaynak: geçerli katılımcı genel puanlarının toplamı ve sayısı.
      return check(
        await (await deg360())
          .from("period_results")
          .select("period_id, total_score, scored_count")
          .in("period_id", periodIds),
      );
    },

    async listProgramParticipantResults(periodIds) {
      // Birleşik yetkinlik satırı: tür ağırlıklı katılımcı yetkinlik puanı (build-period-results.ts).
      const db = await deg360();
      return fetchAllPages(async (from, to) =>
        check(
          await db
            .from("participant_results")
            .select(
              "id, period_id, participant_id, competency_id, rater_type, rater_id, avg_score, rater_count",
            )
            .in("period_id", periodIds)
            .is("rater_type", null)
            .is("rater_id", null)
            .not("competency_id", "is", null)
            .order("id")
            .range(from, to),
        ) ?? [],
      );
    },

    async listPeriodAssignments(periodIds) {
      // Değerlendirme takibiyle aynı kaynak (results/get-overall-completion.ts); kaldırılan görev sayılmaz.
      if (periodIds.length === 0) return [];
      const db = await deg360();
      return fetchAllPages(async (from, to) =>
        check(
          await db
            .from("assignments")
            .select("period_id, rater_id, status, removed_at")
            .in("period_id", periodIds)
            .is("removed_at", null)
            .order("id")
            .range(from, to),
        ) ?? [],
      );
    },

    async listTeamParticipation() {
      // Direktörlükte deg360.assignments kapalıdır; toplu katılım oranını RPC'den okur (CU-z8r3fedk9n).
      return check(await callTeamResultsRpc(await supabase(), "get_team_participation"));
    },

    async listIterations(ids) {
      // Sonuçlar özeti (085): dönem adları ("Aralık 2026 dönemi").
      if (ids.length === 0) return [];
      return check(await (await ortak()).from("iterations").select("id, name").in("id", ids));
    },

    async listPeriodParticipants(periodIds) {
      // Sonuçlar özeti (085): dönemin farklı kişi sayısı. Yalnız birleşik yetkinlik satırlarının kimlikleri okunur,
      // puan okunmaz; ekranda yalnız sayı gösterilir (Direktörlük de yalnız toplu sayıyı görür).
      if (periodIds.length === 0) return [];
      const db = await deg360();
      return fetchAllPages(async (from, to) =>
        check(
          await db
            .from("participant_results")
            .select("period_id, participant_id")
            .in("period_id", periodIds)
            .is("rater_type", null)
            .is("rater_id", null)
            .not("competency_id", "is", null)
            .order("id")
            .range(from, to),
        ) ?? [],
      );
    },

    async listPeriodMembers(periodIds) {
      // Ekip kartının değerlendirilen kişileri (dönem kapsamı); önceki dönem tabanının (b) kişileri. Yalnız kimlikler
      // okunur, ekranda kişi gösterilmez.
      if (periodIds.length === 0) return [];
      const db = await deg360();
      return fetchAllPages(async (from, to) =>
        check(
          await db
            .from("period_participants")
            .select("period_id, participant_id")
            .in("period_id", periodIds)
            .is("removed_at", null)
            .order("id")
            .range(from, to),
        ) ?? [],
      );
    },

    async listParticipantOverallScores(periodIds) {
      // Önceki dönem tabanı (b): kişilerin genel puanı (tür boş satır). Yalnız kartın ortalamasına girer; Direktörlük
      // kişi puanı görmez (ADR-0005), ekranda yalnız ortalama gösterilir.
      if (periodIds.length === 0) return [];
      const db = await deg360();
      return fetchAllPages(async (from, to) =>
        check(
          await db
            .from("participant_type_scores")
            .select("period_id, participant_id, score")
            .in("period_id", periodIds)
            .is("evaluation_type", null)
            .order("id")
            .range(from, to),
        ) ?? [],
      );
    },

    logError: logTo("getTeamResultsPageData"),
  }, { iterationId, teamId });
}
