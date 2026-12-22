// Database and Storage access of the inventory question upload. Server only; the signed-in person's
// client, so RLS and the save function's own permission check apply (ADR-0005).
import "server-only";

import type { ImportRowInsert } from "@/features/question-import/records";
import type { ImportInsert } from "@/features/question-import/save";
import type { QuestionPayload } from "@/features/inventory-questions/schemas";
import type { ServerClient } from "@/lib/auth/guard";

import { IMPORT_BUCKET } from "./upload";

class InventoryImportDatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "InventoryImportDatabaseError";
    this.code = error.code;
  }
}

function throwIfError(result: { error: { message: string; code?: string } | null }): void {
  if (result.error) throw new InventoryImportDatabaseError(result.error);
}

/** The uploaded file, or null when it is not there (or the user may not read it). */
export async function downloadImportFile(supabase: ServerClient, path: string): Promise<ArrayBuffer | null> {
  const { data, error } = await supabase.storage.from(IMPORT_BUCKET).download(path);
  if (error) {
    console.error("[inventory-question-import] download", error);
    return null;
  }
  return data.arrayBuffer();
}

export async function insertImport(supabase: ServerClient, row: ImportInsert): Promise<void> {
  throwIfError(await supabase.schema("deg360").from("imports").insert(row));
}

export async function insertImportRows(supabase: ServerClient, rows: ImportRowInsert[]): Promise<void> {
  throwIfError(await supabase.schema("deg360").from("import_rows").insert(rows));
}

export async function setImportStatus(supabase: ServerClient, importId: string, status: "done" | "failed") {
  throwIfError(await supabase.schema("deg360").from("imports").update({ status }).eq("id", importId));
}

/** The iteration's inventory set with its questions (same select as the inventory question page). */
export async function readSet(supabase: ServerClient, iterationId: number): Promise<unknown> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("inventory_question_sets")
    .select(
      "locked_at, inventory_set_questions(position, section, body, question_type, allow_multiple, is_scored, options)",
    )
    .eq("iteration_id", iterationId)
    .maybeSingle();
  if (error) throw new InventoryImportDatabaseError(error);
  return data;
}

/** deg360.save_inventory_question_set: replaces the whole set and refreshes draft inventory periods. */
export async function writeSet(supabase: ServerClient, iterationId: number, questions: QuestionPayload[]): Promise<void> {
  throwIfError(
    await supabase.schema("deg360").rpc("save_inventory_question_set", { p_iteration_id: iterationId, p_questions: questions }),
  );
}
