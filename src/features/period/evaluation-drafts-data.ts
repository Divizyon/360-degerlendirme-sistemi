// Taslak değerlendirmeler: reads for the list page and for opening a draft in its
// flow. The user's session client is used (RLS: periods:create); no admin client.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import {
  DRAFT_MESSAGES,
  draftIdFromParams,
  toDraftSummary,
  toOpenedDraft,
  type DraftKind,
  type EvaluationDraftSummary,
  type OpenedDraft,
} from "./evaluation-drafts";
import { getDraft, listDrafts } from "./evaluation-drafts-store";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

async function userNames(supabase: SupabaseServerClient, ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  // Signed-in users read ortak.users ("oturum açan okur").
  const { data, error } = await supabase.schema("ortak").from("users").select("id, name, surname").in("id", [...ids]);
  if (error) throw new Error(error.message);
  return new Map(
    data.flatMap((row) => {
      const name = [row.name, row.surname].filter(Boolean).join(" ").trim();
      return name ? [[row.id, name] as const] : [];
    }),
  );
}

/** Every draft for the list page, last saved first. The caller sits in <Suspense>. */
export async function listEvaluationDrafts(): Promise<ActionResult<EvaluationDraftSummary[]>> {
  await connection();
  const supabase = await createClient();
  const auth = await requirePermission("periods", "create", { supabase });
  if (!auth.ok) return { ok: false, message: auth.message };
  try {
    const rows = await listDrafts(supabase);
    const updaters = [...new Set(rows.flatMap((row) => (row.updated_by ? [row.updated_by] : [])))];
    const names = await userNames(supabase, updaters);
    return { ok: true, data: rows.map((row) => toDraftSummary(row, names)) };
  } catch (error) {
    console.error("[listEvaluationDrafts]", error);
    return { ok: false, message: DRAFT_MESSAGES.listFailed };
  }
}

/**
 * The draft `?taslak=<id>` opens, for its flow. A missing draft, another kind or a
 * payload that no longer fits is an error message (the page offers the list).
 */
export async function getOpenedDraft<K extends DraftKind>(
  id: string,
  kind: K,
): Promise<ActionResult<OpenedDraft<K>>> {
  await connection();
  const supabase = await createClient();
  const auth = await requirePermission("periods", "create", { supabase });
  if (!auth.ok) return { ok: false, message: auth.message };
  try {
    const row = /^[0-9a-f-]{36}$/i.test(id) ? await getDraft(supabase, id) : null;
    const opened = row ? toOpenedDraft(row, kind) : null;
    return opened ? { ok: true, data: opened } : { ok: false, message: DRAFT_MESSAGES.openFailed };
  } catch (error) {
    console.error("[getOpenedDraft]", error);
    return { ok: false, message: DRAFT_MESSAGES.openFailed };
  }
}

/**
 * The draft of `?taslak=<id>` for a flow: null without the parameter, an error
 * message when it cannot be opened.
 */
export async function getDraftFromParams<K extends DraftKind>(
  params: Record<string, string | string[] | undefined>,
  kind: K,
): Promise<{ ok: true; draft: OpenedDraft<K> | null } | { ok: false; message: string }> {
  const id = draftIdFromParams(params);
  if (id === null) return { ok: true, draft: null };
  const result = await getOpenedDraft(id, kind);
  return result.ok ? { ok: true, draft: result.data } : { ok: false, message: result.message };
}
