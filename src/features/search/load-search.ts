// Arama okuması (saf iş akışı, bağımlılıklar dışarıdan). data.ts ve actions.ts bunu kullanır.
import type { ActionResult } from "@/lib/action-result";
import type { Role } from "@/lib/auth/roles";

import { searchRowsSchema } from "./schemas";
import {
  checkQuery,
  groupSearchRows,
  SEARCH_MESSAGES,
  type QueryCheck,
  type SearchGroup,
} from "./search";

export type SearchResults = { check: QueryCheck; groups: SearchGroup[] };

export type LoadSearchDeps = {
  authorize(): Promise<
    { ok: true; role: Role } | { ok: false; message: string }
  >;
  search(query: string, limit: number): Promise<unknown>;
  logError?(error: unknown): void;
};

/** Oturum ve rol → sorgu kuralı → RPC. Kısa/uzun sorguda veritabanına gidilmez. */
export async function loadSearch(
  raw: unknown,
  limit: number,
  deps: LoadSearchDeps,
): Promise<ActionResult<SearchResults>> {
  const auth = await deps.authorize();
  if (!auth.ok) return { ok: false, message: auth.message };

  const check = checkQuery(raw);
  if (check.status !== "ok") return { ok: true, data: { check, groups: [] } };

  try {
    const rows = searchRowsSchema.parse(await deps.search(check.query, limit));
    return {
      ok: true,
      data: { check, groups: groupSearchRows(rows, auth.role) },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: SEARCH_MESSAGES.failed };
  }
}
