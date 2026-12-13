// Fixing an import row on Supabase (US 2.4.4, T2.4.4-1). Uses the caller's normal client
// (the user's session), so RLS applies: reading needs import_rows:read and imports:read,
// fixing needs import_rows:update and audit_log:create. No admin client.
//
//   listFixableRows(supabase, importId)                    → rows to show on the fix screen
//   fixImportRow(supabase, input, options, actorId)        → FixRowResult
import "server-only";

import { z } from "zod";

import type { ServerClient } from "@/lib/auth/guard";
import type { Json } from "@/types/database";

import {
  FIXABLE_ROW_STATUSES,
  type FixableRow,
  fixImportRowWith,
  type FixRowOptions,
  type FixRowStore,
  type StoredImportRow,
} from "./fix-row";
import { IMPORT_KINDS } from "./schemas";

function fail(action: string, error: { message: string }): never {
  throw new Error(`Import fix: could not ${action}: ${error.message}`);
}

const IMPORT_ROW_STATUSES = ["valid", "invalid", "unmatched", "resolved", "skipped"] as const;
const cellsSchema = z.record(z.string(), z.coerce.string());

const storedRowSchema = z.object({
  id: z.string(),
  import_id: z.string(),
  row_number: z.number(),
  raw: cellsSchema,
  status: z.enum(IMPORT_ROW_STATUSES),
  issues: z.json(),
  correction_note: z.string().nullable(),
  corrected_by: z.string().nullable(),
  corrected_at: z.string().nullable(),
  imports: z.object({ kind: z.enum(IMPORT_KINDS), period_id: z.string().nullable(), status: z.string() }),
});

const ROW_COLUMNS =
  "id, import_id, row_number, raw, status, issues, correction_note, corrected_by, corrected_at, imports!inner(kind, period_id, status)";

export function supabaseFixRowStore(supabase: ServerClient): FixRowStore {
  const deg360 = supabase.schema("deg360");

  return {
    async getRow(importRowId) {
      const { data, error } = await deg360.from("import_rows").select(ROW_COLUMNS).eq("id", importRowId).maybeSingle();
      if (error) fail("read the row", error);
      if (data === null) return null;
      const row = storedRowSchema.parse(data);
      return {
        id: row.id,
        importId: row.import_id,
        rowNumber: row.row_number,
        raw: row.raw,
        status: row.status,
        issues: row.issues as Json,
        correctionNote: row.correction_note,
        correctedBy: row.corrected_by,
        correctedAt: row.corrected_at,
        import: { kind: row.imports.kind, periodId: row.imports.period_id, status: row.imports.status },
      } satisfies StoredImportRow;
    },

    async claimRow(importRowId, fromStatuses, update) {
      const { data, error } = await deg360
        .from("import_rows")
        .update(update)
        .eq("id", importRowId)
        .in("status", [...fromStatuses])
        .select("id");
      if (error) fail("mark the row as fixed", error);
      return data.length > 0;
    },

    async restoreRow(importRowId, update) {
      const { error } = await deg360.from("import_rows").update(update).eq("id", importRowId);
      if (error) fail("restore the row", error);
    },

    async logCorrection(entry) {
      const { error } = await deg360.from("audit_log").insert(entry);
      if (error) fail("write the audit log", error);
    },

    now: () => new Date(),
  };
}

export function fixImportRow<Key extends string, T>(
  supabase: ServerClient,
  input: unknown,
  options: FixRowOptions<Key, T>,
  actorId: string,
) {
  return fixImportRowWith(supabaseFixRowStore(supabase), input, options, actorId);
}

const storedIssuesSchema = z.array(
  z.object({ column: z.string().nullable(), message: z.string(), kind: z.string() }),
);
const fixableRowSchema = z.object({
  id: z.string(),
  row_number: z.number(),
  status: z.enum(FIXABLE_ROW_STATUSES),
  raw: cellsSchema,
  issues: storedIssuesSchema,
});

/** Rows of an import that still need fixing (AC4: unresolved rows stay in the list), by row number. */
export async function listFixableRows(supabase: ServerClient, importId: string): Promise<FixableRow[]> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("import_rows")
    .select("id, row_number, status, raw, issues")
    .eq("import_id", importId)
    .in("status", [...FIXABLE_ROW_STATUSES])
    .order("row_number");
  if (error) fail("list the rows to fix", error);
  return z
    .array(fixableRowSchema)
    .parse(data)
    .map((row) => ({ id: row.id, rowNumber: row.row_number, status: row.status, cells: row.raw, issues: row.issues }));
}
