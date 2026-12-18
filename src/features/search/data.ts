// /arama sayfasının okuması. Rol kontrolü requireRole (bütün roller); süzme deg360.search_global içinde.
import "server-only";

import { connection } from "next/server";

import { requireRole } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import { loadSearch } from "./load-search";
import { callSearchRpc, check } from "./rpc-types";
import { PAGE_LIMIT } from "./search";

export async function getSearchPageData(raw: unknown) {
  await connection();
  const supabase = await createClient();
  return loadSearch(raw, PAGE_LIMIT, {
    async authorize() {
      const auth = await requireRole(ROLES, {
        supabase,
        audit: { resource: "search_page" },
      });
      return auth.ok
        ? { ok: true, role: auth.user.role }
        : { ok: false, message: auth.message };
    },
    search: async (query, limit) =>
      check(
        await callSearchRpc(supabase, "search_global", {
          p_query: query,
          p_limit: limit,
        }),
      ),
    logError: (error) => console.error("[getSearchPageData]", error),
  });
}
