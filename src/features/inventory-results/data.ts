// Sonuçlar → "Envanter sonuçları" Supabase bağlantısı. Yeni veritabanı nesnesi yok: get_inventory_section_progress
// (participant_results:read izni olan program ekibi ve direktör bütün kapalı envanter dönemlerini görür) ile ad
// katalogları, kişi sayfası bağlantısı için de yayımlanmış sprint dönemleri ve katılımcıları okunur (RLS geçerli).
import "server-only";

import { connection } from "next/server";

import { check, lazyClient, logTo } from "@/features/results/supabase-deps";
import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import { loadInventoryResults, type InventoryResultsData } from "./load-inventory-results";

export async function getInventoryResults(iterationId: number | null): Promise<ActionResult<InventoryResultsData>> {
  // Kişiye ve role özel veri: gerçek bir istek beklenir (cacheComponents).
  await connection();
  const supabase = lazyClient();
  const db = async () => (await supabase()).schema("deg360");
  const ortak = async () => (await supabase()).schema("ortak");

  return loadInventoryResults(iterationId, {
    async authorize() {
      const auth = await requireRole(["program_ekibi", "direktor"], {
        supabase: await supabase(),
        audit: { resource: "inventory_results_page" },
      });
      return auth.ok ? { ok: true, role: auth.user.role } : auth;
    },
    async listSectionProgress() {
      return check(await (await db()).rpc("get_inventory_section_progress"));
    },
    async listIterations(ids) {
      return check(await (await ortak()).from("iterations").select("id, name").in("id", ids));
    },
    async listTeams(ids) {
      return check(await (await ortak()).from("squads").select("id, name").in("id", ids));
    },
    async listUsers(ids) {
      return check(await (await ortak()).from("users").select("id, name, surname").in("id", ids));
    },
    async listPublishedSprintPeriods(iterationId) {
      return check(
        await (await db())
          .from("periods")
          .select("id, sprint_id, starts_at")
          .eq("iteration_id", iterationId)
          .eq("result_status", "published")
          .not("sprint_id", "is", null)
          .not("source", "in", "(baseline_inventory,end_inventory)"),
      );
    },
    async listPeriodParticipants(periodIds, participantIds) {
      return check(
        await (await db())
          .from("period_participants")
          .select("period_id, participant_id")
          .is("removed_at", null)
          .in("period_id", periodIds)
          .in("participant_id", participantIds),
      );
    },
    logError: logTo("inventory-results"),
  });
}
