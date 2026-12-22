// GEÇİCİ: db:types sonrası kaldırılacak. deg360.evaluation_drafts henüz üretilmiş
// tiplerde (src/types/database.ts) yok; bu dosya tabloya tipsiz erişimi tek yerde
// toplar. Satırlar Zod ile okunur (draftRowSchema). Tipler üretilince bu dosya
// silinir ve normal `.schema("deg360").from("evaluation_drafts")` kullanılır.
//
// Server only; the user's session client is passed in, so RLS applies
// (periods:create reads and writes every draft; no admin client).
import "server-only";

import { fetchAllPages } from "@/features/team-results/fetch-all-pages";

import { draftRowSchema, type DraftRow, type DraftWrite } from "./evaluation-drafts";

type DbError = { message: string; code?: string } | null;
type Result = PromiseLike<{ data: unknown; error: DbError }>;

/** The few builder calls this file uses (the real Supabase builder has them all). */
type Query = Result & {
  eq(column: string, value: string | number): Query;
  in(column: string, values: readonly string[]): Query;
  order(column: string, options?: { ascending: boolean }): Query;
  range(from: number, to: number): Query;
  select(columns: string): Query;
  maybeSingle(): Result;
};

type UntypedDrafts = {
  from(table: "evaluation_drafts"): {
    select(columns: string): Query;
    insert(row: object): { select(columns: string): { single(): Result } };
    update(patch: object): Query;
    delete(): Query;
  };
};

/** The part of a Supabase server client this file needs. */
export type DraftsClient = { schema(name: "deg360"): unknown };

const COLUMNS = "id, kind, iteration_id, step, payload, title, version, created_by, updated_by, created_at, updated_at";

function drafts(client: DraftsClient) {
  return (client.schema("deg360") as UntypedDrafts).from("evaluation_drafts");
}

function check<T>({ data, error }: { data: T; error: DbError }): T {
  if (error) throw new Error(error.message);
  return data;
}

const parseRow = (value: unknown): DraftRow => draftRowSchema.parse(value);

export async function insertDraft(client: DraftsClient, row: DraftWrite & { created_by: string }): Promise<DraftRow> {
  return parseRow(check(await drafts(client).insert(row).select(COLUMNS).single()));
}

/** Writes only if the row is still at `expectedVersion`; null when it is not (or is gone). */
export async function updateDraft(
  client: DraftsClient,
  id: string,
  expectedVersion: number,
  row: DraftWrite & { version: number },
): Promise<DraftRow | null> {
  const data = check(
    await drafts(client).update(row).eq("id", id).eq("version", expectedVersion).select(COLUMNS).maybeSingle(),
  );
  return data === null ? null : parseRow(data);
}

export async function draftExists(client: DraftsClient, id: string): Promise<boolean> {
  return check(await drafts(client).select("id").eq("id", id).maybeSingle()) !== null;
}

export async function getDraft(client: DraftsClient, id: string): Promise<DraftRow | null> {
  const data = check(await drafts(client).select(COLUMNS).eq("id", id).maybeSingle());
  return data === null ? null : parseRow(data);
}

/** Every draft, last saved first (page by page: PostgREST stops at 1000 rows silently). */
export async function listDrafts(client: DraftsClient): Promise<DraftRow[]> {
  const rows = await fetchAllPages(async (from, to) => {
    const data = check(
      await drafts(client)
        .select(COLUMNS)
        .order("updated_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
    return Array.isArray(data) ? data : [];
  });
  return rows.map(parseRow);
}

export async function deleteDraft(client: DraftsClient, id: string): Promise<void> {
  check(await drafts(client).delete().eq("id", id));
}
