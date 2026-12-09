// Aktarım detay ekranındaki "Sorunlu satırlar" bölümünün verisi (US 2.4.4, T2.4.4-1).
// Normal client; RLS geçerli. Ekranı gizlemek yetki değildir: Server Action izinleri ayrıca kontrol eder.
import "server-only";

import { connection } from "next/server";

import type { FixColumn } from "@/components/import-fix-row-form";
import { checkPermission } from "@/lib/auth/guard";
import type { FixableRow } from "@/lib/import/fix-row";
import { listFixableRows } from "@/lib/import/fix-row-supabase";
import { createClient } from "@/lib/supabase/server";

import { rowFormColumns } from "./form-columns";
import { loadFixSpec } from "./fix-spec";
import { loadFixableImport } from "./load-import";

export type FixableRowsData = { rows: { row: FixableRow; columns: FixColumn[] }[] };

/** Bölüm gösterilmeyecekse null: izin yok, aktarım bu türden değil ya da tamamlanmamış. */
export async function getFixableRowsData(importId: string): Promise<FixableRowsData | null> {
  await connection();

  // Only decides whether the section is shown, so a "no" is not logged as a denial
  // (CU-z8r3feamuj). fixImportRowAction checks, and logs, on its own.
  const supabase = await createClient();
  if (!(await checkPermission("import_rows", "update", { supabase }))) return null;

  const importRecord = await loadFixableImport(supabase, importId);
  if (importRecord === null || importRecord.status !== "done") return null;

  const rows = await listFixableRows(supabase, importId);
  if (rows.length === 0) return { rows: [] };

  const spec = await loadFixSpec(supabase, importRecord);
  if (spec === null) return null;
  return { rows: rows.map((row) => ({ row, columns: rowFormColumns(row, spec.form) })) };
}
