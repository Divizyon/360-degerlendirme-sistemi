// Tekil akran değerlendirme kayıtları sayfasının verisini Supabase'den okur (US 6.3.2, T6.3.2-01, CU-z8r3feba69).
// Normal sunucu client'ı kullanılır; yetkiyi RLS ve deg360.get_peer_review_records ayrıca denetler.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { recordAccessDenied, writeAccessDenied } from "@/lib/auth/access-denied";
import { requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { buildGrantors, type Grantor } from "./grantors";
import { loadPeerReviewRecords, type PeerReviewRecordsPageData } from "./load-peer-review-records";
import { PEER_REVIEW_RECORDS_RESOURCE } from "./rules";

class DatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "DatabaseError";
    this.code = error.code;
  }
}

function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new DatabaseError(error);
  return data;
}

const logError = (error: unknown) => console.error("[getPeerReviewRecordsPageData]", error);

export async function getPeerReviewRecordsPageData(
  periodParam: unknown,
): Promise<ActionResult<PeerReviewRecordsPageData>> {
  await connection();
  const supabase = await createClient();

  return loadPeerReviewRecords(
    {
      async authorize(periodId) {
        // Program ekibi dışındaki rollerin isteği guard içinde kayda geçer.
        const auth = await requireRole(["program_ekibi"], {
          supabase,
          audit: { resource: PEER_REVIEW_RECORDS_RESOURCE, periodId },
        });
        return auth.ok ? { ok: true, userId: auth.user.id } : { ok: false, message: auth.message };
      },

      async hasAccess() {
        return check(await supabase.schema("deg360").rpc("has_peer_review_access")) === true;
      },

      async logDenied(periodId) {
        await recordAccessDenied(
          { logAccessDenied: (entry) => writeAccessDenied(supabase, entry), logError },
          { resource: PEER_REVIEW_RECORDS_RESOURCE, reason: "forbidden", periodId },
        );
      },

      async listPeriods() {
        return check(await supabase.schema("deg360").from("periods").select("id, title, starts_at")) ?? [];
      },

      async getRecords(periodId) {
        return check(await supabase.schema("deg360").rpc("get_peer_review_records", { p_period_id: periodId }));
      },

      async listQuestions(questionIds) {
        const rows = check(
          await supabase
            .schema("deg360")
            .from("period_questions")
            .select("id, body, position, competencies(name)")
            .in("id", questionIds),
        );
        return (rows ?? []).map((row) => {
          const competency = Array.isArray(row.competencies) ? row.competencies[0] : row.competencies;
          return { id: row.id, body: row.body, position: row.position, competencyName: competency?.name ?? null };
        });
      },

      async listOptions(optionIds) {
        return check(await supabase.schema("deg360").from("question_options").select("id, label").in("id", optionIds)) ?? [];
      },

      async listUsers(userIds) {
        return check(await supabase.schema("ortak").from("users").select("id, name, surname").in("id", userIds)) ?? [];
      },

      logError,
    },
    periodParam,
  );
}

/**
 * Yetkisiz program ekibi üyesinin göreceği "yetki verebilecek kişiler" listesi.
 * Rol satırları degerlendirme user_roles:read izniyle (divizyon-veri #167), kişiler ortak.users'tan okunur.
 * Okunamazsa boş liste döner; ekran yalnız listeyi göstermez.
 */
export async function getPeerReviewGrantors(): Promise<Grantor[]> {
  try {
    const supabase = await createClient();
    const auth = await requireRole(["program_ekibi"], { supabase });
    if (!auth.ok) return [];

    const roles = check(
      await supabase
        .schema("ortak")
        .from("user_roles")
        .select("user_id, expires_at, roles!inner(app_id, key), users!user_roles_user_id_fkey(is_active)")
        .eq("roles.app_id", "degerlendirme")
        .eq("roles.key", "program_ekibi"),
    );
    const roleRows = (roles ?? []).map((row) => {
      const user = Array.isArray(row.users) ? (row.users[0] ?? null) : row.users;
      return { userId: row.user_id, expiresAt: row.expires_at, isActive: user?.is_active ?? null };
    });
    const ids = [...new Set(roleRows.map((row) => row.userId))];
    if (ids.length === 0) return [];

    const users = check(
      await supabase.schema("ortak").from("users").select("id, name, surname, email").in("id", ids),
    );
    return buildGrantors({ roleRows, users: users ?? [], viewerId: auth.user.id, now: new Date() });
  } catch (error) {
    logError(error);
    return [];
  }
}
