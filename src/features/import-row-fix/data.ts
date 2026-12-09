// Aktarım detay ekranındaki "Sorunlu satırlar" bölümünün verisi (US 2.4.4, T2.4.4-1).
// Normal client; RLS geçerli. Ekranı gizlemek yetki değildir: Server Action izinleri ayrıca kontrol eder.
import "server-only";

import { connection } from "next/server";

import type { FixColumn } from "@/components/import-fix-row-form";
import { requirePermission } from "@/lib/auth/guard";
import type { FixableRow } from "@/lib/import/fix-row";
import { listFixableRows } from "@/lib/import/fix-row-supabase";

import { rowFormColumns } from "./form-columns";
import { loadFixSpec } from "./fix-spec";
import { loadFixableImport } from "./load-import";

export type FixableRowsData = { rows: { row: FixableRow; columns: FixColumn[] }[] };

/** Bölüm gösterilmeyecekse null: izin yok, aktarım bu türden değil ya da tamamlanmamış. */
export async function getFixableRowsData(importId: string): Promise<FixableRowsData | null> {
  await connection();

  const auth = await requirePermission("import_rows", "update");
  if (!auth.ok) return null;
  const supabase = auth.supabase;

  const importRecord = await loadFixableImport(supabase, importId);
  if (importRecord === null || importRecord.status !== "done") return null;

  const rows = await listFixableRows(supabase, importId);
  if (rows.length === 0) return { rows: [] };

  const spec = await loadFixSpec(supabase, importRecord);
  if (spec === null) return null;
  return { rows: rows.map((row) => ({ row, columns: rowFormColumns(row, spec.form) })) };
}
