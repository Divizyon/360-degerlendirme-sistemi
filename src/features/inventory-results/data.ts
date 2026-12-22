// Sonuçlar → "Envanter sonuçları" Supabase bağlantısı. Yeni veritabanı nesnesi yok: get_inventory_section_progress
// (participant_results:read izni olan program ekibi ve direktör bütün kapalı envanter dönemlerini görür) ile ad
// katalogları, üst bardaki sprint seçici için yayımlanmış sprint dönemleri, kişi sayfası bağlantısı için de o
// dönemlerin katılımcıları okunur (RLS geçerli).
import "server-only";

import { connection } from "next/server";

import { check, lazyClient, logTo } from "@/features/results/supabase-deps";
import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import {
  loadInventoryResults,
  loadResultScope,
  type InventoryResultsData,
  type LoadInventoryResultsDeps,
  type ResultScope,
} from "./load-inventory-results";

function makeDeps(): LoadInventoryResultsDeps {
  const supabase = lazyClient();
  const db = async () => (await supabase()).schema("deg360");
  const ortak = async () => (await supabase()).schema("ortak");

  return {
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
    async listResultPeriods() {
      return check(
        await (await db())
          .from("periods")
          .select("id, sprint_id, team_id, starts_at")
          .eq("result_status", "published")
          .not("sprint_id", "is", null)
          .not("team_id", "is", null)
          .not("source", "in", "(baseline_inventory,end_inventory)"),
      );
    },
    async listSprints(ids) {
      return check(await (await ortak()).from("sprints").select("id, name, starts_on, iteration_id").in("id", ids));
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
    async listInventoryPeriods(ids) {
      return check(await (await db()).from("periods").select("id, sprint_id, starts_at").in("id", ids));
    },
    logError: logTo("inventory-results"),
  };
}

export async function getInventoryResults(input: {
  sprintId: number | null;
  iterationId: number | null;
  teamId: number | null;
}): Promise<ActionResult<InventoryResultsData>> {
  // Kişiye ve role özel veri: gerçek bir istek beklenir (cacheComponents).
  await connection();
  return loadInventoryResults(input, makeDeps());
}

/**
 * Üst barın dönem, sprint ve ekip listesi (sprint görünümü ve kişi ayrıntısı için). Okunamazsa boş; sayfanın kendi
 * verisi yetkisini ayrıca denetler (RLS geçerli).
 */
export async function getResultScope(): Promise<Omit<ResultScope, "periods">> {
  await connection();
  const deps = makeDeps();
  try {
    const { iterations, sprints, teams } = await loadResultScope(deps);
    return { iterations, sprints, teams };
  } catch (error) {
    deps.logError?.(error);
    return { iterations: [], sprints: [], teams: [] };
  }
}
