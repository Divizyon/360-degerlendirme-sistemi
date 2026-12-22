// US 9.2.2: mentorun ekip envanter gelişimi ekranlarının Supabase bağlantısı.
// Yalnızca get_inventory_section_progress ve get_inventory_answer_changes RPC'leri
// (mentor yalnızca kendi ekibinin yayımlanmış envanterlerini görür) ile ad katalogları okunur.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import { recordScopeDenied } from "@/lib/scope-denied";
import { createClient } from "@/lib/supabase/server";

import {
  loadInventoryProgress,
  loadMemberInventoryDetail,
  type InventoryProgressPageData,
  type LoadInventoryProgressDeps,
  type MemberDetailData,
} from "./load-inventory-progress";
import { readPeriodSprints } from "./period-sprints";

const RESOURCE = "mentor_inventory_progress_page";

/** Supabase hatasını `code` korunarak sunucu günlüğüne taşır. */
export class InventoryProgressDatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "InventoryProgressDatabaseError";
    this.code = error.code;
  }
}

function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new InventoryProgressDatabaseError(error);
  return data;
}

function makeDeps(name: string): LoadInventoryProgressDeps {
  let clientPromise: Promise<ServerClient> | undefined;
  const supabase = () => (clientPromise ??= createClient());
  const logError = (error: unknown) => console.error(`[${name}]`, error);

  return {
    async authorize() {
      const auth = await requireRole(["mentor"], { supabase: await supabase(), audit: { resource: RESOURCE } });
      return auth.ok ? { ok: true } : auth;
    },

    async recordScopeDenied() {
      await recordScopeDenied(await supabase(), RESOURCE, null, logError);
    },

    async listSectionProgress() {
      return check(await (await supabase()).schema("deg360").rpc("get_inventory_section_progress"));
    },

    async listAnswerChanges(participantId) {
      return check(
        await (await supabase())
          .schema("deg360")
          .rpc("get_inventory_answer_changes", { p_participant_id: participantId }),
      );
    },

    async listUsers(ids) {
      return check(await (await supabase()).schema("ortak").from("users").select("id, name, surname").in("id", ids));
    },

    async listIterations(ids) {
      return check(await (await supabase()).schema("ortak").from("iterations").select("id, name").in("id", ids));
    },

    async listTeams(ids) {
      return check(await (await supabase()).schema("ortak").from("squads").select("id, name").in("id", ids));
    },

    async listPeriodSprints(periodIds) {
      return readPeriodSprints(await supabase(), periodIds);
    },

    logError,
  };
}

export async function getInventoryProgressPageData(
  groupParam: string | null,
): Promise<ActionResult<InventoryProgressPageData>> {
  // Kişiye özel veri: gerçek bir istek beklenir (cacheComponents).
  await connection();
  return loadInventoryProgress(groupParam, makeDeps("getInventoryProgressPageData"));
}

export async function getMemberInventoryDetail(
  participantId: string,
  groupParam: string | null,
): Promise<ActionResult<MemberDetailData>> {
  await connection();
  return loadMemberInventoryDetail(participantId, groupParam, makeDeps("getMemberInventoryDetail"));
}
