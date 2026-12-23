// Profilim ekranının verisini Supabase'den okur (plan §1.1).
// Yalnızca oturumdaki kullanıcının kendi bilgileri okunur; düzenleme yoktur.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import { loadProfile, type ProfilePageData } from "./load-profile";

function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

export async function getProfilePageData(): Promise<ActionResult<ProfilePageData>> {
  // Kişiye özel veri: gerçek bir istek beklenir (cacheComponents).
  await connection();

  let clientPromise: Promise<ServerClient> | undefined;
  const supabase = () => (clientPromise ??= createClient());

  return loadProfile({
    async authorize() {
      const auth = await requireRole(ROLES, {
        supabase: await supabase(),
        audit: { resource: "profile_page" },
      });
      return auth.ok ? { ok: true, data: { userId: auth.user.id, role: auth.user.role } } : auth;
    },

    async getUser(userId) {
      const row = check(
        await (await supabase())
          .schema("ortak")
          .from("users")
          .select("name, surname, email, is_active")
          .eq("id", userId)
          .maybeSingle(),
      );
      if (!row) return null;
      return {
        name: row.name,
        surname: row.surname,
        email: row.email,
        isActive: row.is_active,
      };
    },

    async getTeamNames(userId) {
      // Ekip ortak şemadan okunur (AGENTS.md §6); deg360.profiles.team_id doldurulmadığı için "Atanmamış" görünüyordu.
      const ortak = (await supabase()).schema("ortak");
      const members = check(
        await ortak.from("squad_members").select("squad_id").eq("user_id", userId).is("left_on", null),
      );
      const ids = [...new Set((members ?? []).map((row) => row.squad_id))];
      if (ids.length === 0) return [];
      const squads = check(await ortak.from("squads").select("name").in("id", ids).order("name"));
      return (squads ?? []).map((row) => row.name);
    },

    async hasPeerReviewAccess() {
      return check(await (await supabase()).schema("deg360").rpc("has_peer_review_access")) === true;
    },

    logError(error) {
      console.error("[getProfilePageData]", error);
    },
  });
}
