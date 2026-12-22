// Akran inceleme yetkisi sayfasının verisini Supabase'den okur (US 6.3.2, T6.3.2-02, CU-z8r3feba6a).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";

import { loadPeerReviewGrants, type PeerReviewGrantsPageData } from "./load-peer-review-grants";
import { authorizePeerReview, check, lazyClient, logTo } from "./supabase-deps";

export async function getPeerReviewGrantsPageData(): Promise<ActionResult<PeerReviewGrantsPageData>> {
  await connection();

  const supabase = lazyClient();

  return loadPeerReviewGrants({
    authorize: async () => authorizePeerReview(await supabase(), "read"),

    async listProgramTeamRoleRows() {
      // Başkalarının rol satırları degerlendirme user_roles:read izniyle okunur (divizyon-veri #167).
      const rows = check(
        await (await supabase())
          .schema("ortak")
          .from("user_roles")
          .select("user_id, expires_at, roles!inner(app_id, key), users!user_roles_user_id_fkey(is_active)")
          .eq("roles.app_id", "degerlendirme")
          .eq("roles.key", "program_ekibi"),
      );
      return (rows ?? []).map((row) => {
        const user = Array.isArray(row.users) ? (row.users[0] ?? null) : row.users;
        return { userId: row.user_id, expiresAt: row.expires_at, isActive: user?.is_active ?? null };
      });
    },

    async listGrants() {
      return check(
        await (await supabase())
          .schema("deg360")
          .from("peer_review_grants")
          .select("id, user_id, granted_by, granted_at, revoked_by, revoked_at"),
      );
    },

    async listUsersByIds(userIds) {
      return check(
        await (await supabase())
          .schema("ortak")
          .from("users")
          // Yalnız ad soyad: iletişim adresi bu sayfaya hiç gelmez (084 G2).
          .select("id, name, surname")
          .in("id", userIds),
      );
    },

    logError: logTo("getPeerReviewGrantsPageData"),
  });
}
