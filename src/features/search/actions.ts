"use server";

// Üst çubuktaki arama kutusunun öneri listesi (grup başına ilk 5). Önce oturum ve rol (requireRole,
// bütün roller), sonra sorgu kuralı; süzme deg360.search_global içinde. Yazma yok.
import "server-only";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import { loadSearch, type SearchResults } from "./load-search";
import { callSearchRpc, check } from "./rpc-types";
import { SUGGESTION_LIMIT } from "./search";

export async function searchSuggestionsAction(
  query: unknown,
): Promise<ActionResult<SearchResults>> {
  const supabase = await createClient();
  return loadSearch(query, SUGGESTION_LIMIT, {
    async authorize() {
      const auth = await requireRole(ROLES, { supabase });
      return auth.ok
        ? { ok: true, role: auth.user.role }
        : { ok: false, message: auth.message };
    },
    search: async (q, limit) =>
      check(
        await callSearchRpc(supabase, "search_global", {
          p_query: q,
          p_limit: limit,
        }),
      ),
    logError: (error) => console.error("[searchSuggestionsAction]", error),
  });
}
