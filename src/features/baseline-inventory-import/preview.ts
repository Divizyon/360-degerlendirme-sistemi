// US 2.1.1 – yükleme formunu işleyen Server Action'ın kuralları.
// Supabase'e bağlanan kısımlar (yetki, listeler) dışarıdan verilir; böylece
// test edilebilir. Bağlantı actions.ts'de.
//
// Şimdilik yalnızca önizleme: hiçbir şey kaydedilmez. Kaydetme, dönem kaydı
// ve envanterin saklanacağı yer kararlaşınca eklenecek (karar bekliyor).
import "server-only";

import { type ImportIssueListData, toIssueListData } from "@/lib/import/issue-view";

import { type InventoryImportContext, processBaselineInventoryFile } from "./process";
import { inventoryUploadSchema } from "./schemas";
import type { InventoryImportSummary } from "./summary";

/**
 * Sorun listesi ortak biçimde (US 2.4.2, toIssueListData) sunucuda hazırlanır;
 * ekran onu <ImportIssueList> ile gösterir.
 */
export type InventoryPreviewState =
  | { status: "idle" }
  | { status: "error"; message: string; issueList: ImportIssueListData | null }
  | { status: "done"; summary: InventoryImportSummary; issueList: ImportIssueListData };

export type PreviewDeps = {
  /** Oturum ve rol kontrolü; ok değilse Türkçe mesaj döner. */
  authorize: () => Promise<{ ok: true } | { ok: false; message: string }>;
  loadContext: () => Promise<InventoryImportContext>;
  logError: (error: unknown) => void;
};

const GENERIC_ERROR = "Dosya işlenirken beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.";
const NO_ITEMS =
  "Başlangıç envanteri maddeleri bulunamadı. Önce envanter dönemi ve maddeleri tanımlanmalı.";

function fail(message: string): InventoryPreviewState {
  return { status: "error", message, issueList: null };
}

export async function previewInventoryUpload(
  formData: FormData,
  deps: PreviewDeps,
): Promise<InventoryPreviewState> {
  // 1. Yetki: Server Action dışarıdan da çağrılabilir.
  const auth = await deps.authorize();
  if (!auth.ok) return fail(auth.message);

  // 2. Form.
  const parsed = inventoryUploadSchema.safeParse({
    file: formData.get("file"),
    mode: formData.get("mode"),
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? GENERIC_ERROR);

  try {
    const context = await deps.loadContext();
    if (context.items.length === 0) return fail(NO_ITEMS);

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
        issueList: toIssueListData(preview.errors),
      };
    }

    return {
      status: "done",
      summary: preview.summary,
      issueList: toIssueListData([...preview.errors, ...preview.warnings, ...preview.notes]),
    };
  } catch (error) {
    deps.logError(error);
    return fail(GENERIC_ERROR);
  }
}
