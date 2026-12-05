// US 2.1.1 – yükleme formunu işleyen Server Action'ın kuralları.
// Supabase'e bağlanan kısımlar (yetki, listeler) dışarıdan verilir; böylece
// test edilebilir. Bağlantı actions.ts'de.
//
// Şimdilik yalnızca önizleme: hiçbir şey kaydedilmez. Kaydetme, dönem kaydı
// ve envanterin saklanacağı yer kararlaşınca eklenecek (karar bekliyor).
import "server-only";

import { issuesToCsv } from "@/lib/import/issues-csv";
import type { ImportIssue } from "@/lib/import/types";

import { type InventoryImportContext, processBaselineInventoryFile } from "./process";
import { inventoryUploadSchema } from "./schemas";
import type { InventoryImportSummary } from "./summary";

/** Ekranda listelenen en fazla sorun; tamamı CSV'de. */
export const MAX_ISSUES_ON_SCREEN = 100;

export type InventoryPreviewState =
  | { status: "idle" }
  | {
      status: "error";
      message: string;
      issues: ImportIssue[];
      issuesCsv: string | null;
    }
  | {
      status: "done";
      summary: InventoryImportSummary;
      issues: ImportIssue[];
      issueCount: number;
      issuesCsv: string | null;
    };

export type PreviewDeps = {
  /** Oturum ve rol kontrolü; ok değilse Türkçe mesaj döner. */
  authorize: () => Promise<{ ok: true } | { ok: false; message: string }>;
  loadContext: () => Promise<InventoryImportContext>;
  logError: (error: unknown) => void;
};

const GENERIC_ERROR = "Dosya işlenirken beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.";
const NO_ITEMS =
  "Başlangıç envanteri maddeleri bulunamadı. Önce envanter dönemi ve maddeleri tanımlanmalı.";

function sortIssues(issues: ImportIssue[]): ImportIssue[] {
  return [...issues].sort((a, b) => (a.rowNumber ?? 0) - (b.rowNumber ?? 0));
}

export async function previewInventoryUpload(
  formData: FormData,
  deps: PreviewDeps,
): Promise<InventoryPreviewState> {
  // 1. Yetki: Server Action dışarıdan da çağrılabilir.
  const auth = await deps.authorize();
  if (!auth.ok) return { status: "error", message: auth.message, issues: [], issuesCsv: null };

  // 2. Form.
  const parsed = inventoryUploadSchema.safeParse({
    file: formData.get("file"),
    mode: formData.get("mode"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? GENERIC_ERROR,
      issues: [],
      issuesCsv: null,
    };
  }

  try {
    const context = await deps.loadContext();
    if (context.items.length === 0) {
      return { status: "error", message: NO_ITEMS, issues: [], issuesCsv: null };
    }

    const { file, mode } = parsed.data;
    const preview = await processBaselineInventoryFile(
      { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
      context,
      mode,
    );

    if (!preview.ok) {
      return {
        status: "error",
        message: "Dosya aktarılamadı. Sorunları düzeltip tekrar yükleyin.",
        issues: preview.errors,
        issuesCsv: issuesToCsv(preview.errors),
      };
    }

    const issues = sortIssues([...preview.errors, ...preview.warnings]);
    return {
      status: "done",
      summary: preview.summary,
      issues: issues.slice(0, MAX_ISSUES_ON_SCREEN),
      issueCount: issues.length,
      issuesCsv: issues.length === 0 ? null : issuesToCsv(issues),
    };
  } catch (error) {
    deps.logError(error);
    return { status: "error", message: GENERIC_ERROR, issues: [], issuesCsv: null };
  }
}
