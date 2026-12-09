// Satırı düzeltilecek aktarımın kaydı (US 2.4.4, T2.4.4-1). Normal client; RLS geçerli.
import "server-only";

import type { ServerClient } from "@/lib/auth/guard";

import { type FixableImportKind, isFixableImportKind } from "./fix-spec";

export type FixableImport = { id: string; kind: FixableImportKind; periodId: string; status: string };

/** Aktarım yoksa, satırı düzeltilebilen bir tür değilse ya da dönemi yoksa null. */
export async function loadFixableImport(supabase: ServerClient, importId: string): Promise<FixableImport | null> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("imports")
    .select("id, kind, period_id, status")
    .eq("id", importId)
    .maybeSingle();
  if (error) throw new Error(`Import fix: could not read the import: ${error.message}`);
  if (data === null || data.period_id === null || !isFixableImportKind(data.kind)) return null;
  return { id: data.id, kind: data.kind, periodId: data.period_id, status: data.status };
}

/** Satır bu aktarıma ait mi? Başka bir aktarımın satırı bu ekrandan düzeltilmez. */
export async function rowBelongsToImport(supabase: ServerClient, importRowId: string, importId: string) {
  const { data, error } = await supabase
    .schema("deg360")
    .from("import_rows")
    .select("id")
    .eq("id", importRowId)
    .eq("import_id", importId)
    .maybeSingle();
  if (error) throw new Error(`Import fix: could not read the row: ${error.message}`);
  return data !== null;
}
