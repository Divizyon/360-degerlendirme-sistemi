// US 2.1.1 – yükleme ekranının Server Action kuralları.
// Akış (ADR-0012): tarayıcı yükleme yolunu ister → dosyayı Storage'a yükler →
// önizleme o yoldaki dosyayı okur. Supabase'e bağlanan kısımlar (yetki, listeler,
// ortak akış) dışarıdan verilir; böylece test edilebilir. Bağlantı actions.ts'de.
//
// Önizleme hiçbir şey yazmaz; kaydetme save.ts'de.
import "server-only";

import type { ImportSpec } from "@/lib/import/check-file";
import { DUPLICATE_IMPORT_MESSAGE } from "@/lib/import/duplicate";
import type { PreviewImportResult } from "@/lib/import/import-flow";
import { type ImportIssueListData, toIssueListData } from "@/lib/import/issue-view";
import type { ImportUploadInput } from "@/lib/import/schemas";

import { type InventoryImportContext, inventorySpec, periodBlockMessage, planInventoryImport } from "./process";
import { inventoryHeaderProblem, type InventoryRow, inventoryPreviewSchema } from "./schemas";
import type { InventoryImportSummary } from "./summary";

type AuthorizeResult = { ok: true } | { ok: false; message: string };

const GENERIC_ERROR = "Dosya işlenirken beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.";
const NO_ITEMS =
  "Başlangıç envanteri maddeleri bulunamadı. Önce envanter dönemi ve maddeleri tanımlanmalı.";

// ---------------------------------------------------------------------------
// 1. Yükleme yolu
// ---------------------------------------------------------------------------

export type UploadTarget =
  | { ok: true; path: string; token: string }
  | { ok: false; message: string };

export type PrepareDeps = {
  /** Oturum ve imports:create izni. */
  authorize: () => Promise<AuthorizeResult>;
  prepare: (
    input: ImportUploadInput,
  ) => Promise<{ ok: true; path: string; token: string } | { ok: false; fieldErrors: Record<string, string[]> }>;
  logError: (error: unknown) => void;
};

export async function prepareInventoryUpload(
  input: { fileName: unknown; sizeBytes: unknown },
  deps: PrepareDeps,
): Promise<UploadTarget> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;

  try {
    // Ad ve boyut ortak şemada (importUploadSchema) doğrulanır.
    const result = await deps.prepare({
      kind: "baseline_inventory",
      fileName: input.fileName as string,
      sizeBytes: input.sizeBytes as number,
    });
    if (!result.ok) {
      const message = Object.values(result.fieldErrors).flat()[0] ?? GENERIC_ERROR;
      return { ok: false, message };
    }
    return result;
  } catch (error) {
    deps.logError(error);
    return { ok: false, message: GENERIC_ERROR };
  }
}

// ---------------------------------------------------------------------------
// 2. Önizleme
// ---------------------------------------------------------------------------

/**
 * Sorun listesi ortak biçimde (US 2.4.2, toIssueListData) sunucuda hazırlanır;
 * ekran onu <ImportIssueList> ile gösterir.
 */
export type InventoryPreviewState =
  | { status: "idle" }
  | { status: "error"; message: string; issueList: ImportIssueListData | null }
  | {
      status: "done";
      summary: InventoryImportSummary;
      issueList: ImportIssueListData;
      /** Aynı dosya bu dönem için zaten aktarıldıysa (kaydetme durdurulur). */
      duplicateMessage: string | null;
    };

export type PreviewDeps = {
  /** Oturum ve imports:read izni. */
  authorize: () => Promise<AuthorizeResult>;
  loadContext: () => Promise<InventoryImportContext>;
  /** Ortak akışın previewImport adımı: Storage'daki dosyayı okur, hiçbir şey yazmaz. */
  previewFile: (
    path: string,
    spec: ImportSpec<string, InventoryRow>,
    periodId: string | null,
  ) => Promise<PreviewImportResult<InventoryRow>>;
  logError: (error: unknown) => void;
};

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
  const parsed = inventoryPreviewSchema.safeParse({
    path: formData.get("path"),
    mode: formData.get("mode"),
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? GENERIC_ERROR);

  try {
    const context = await deps.loadContext();
    if (context.items.length === 0) return fail(NO_ITEMS);
    const headerProblem = inventoryHeaderProblem(context.items);
    if (headerProblem !== null) return fail(headerProblem);

    const { path, mode } = parsed.data;
    const { check, alreadyImported } = await deps.previewFile(path, inventorySpec(context), context.periodId);
    const preview = planInventoryImport(check, context, mode);

    if (!preview.ok) {
      return {
        status: "error",
        message: "Dosya aktarılamadı. Sorunları düzeltip tekrar yükleyin.",
        issueList: toIssueListData(preview.errors),
      };
    }

    const issueList = toIssueListData([...preview.errors, ...preview.warnings, ...preview.notes]);
    // Dönem kaydı engelliyorsa (taslak değil, sonuç yayımlanmış) Kaydet hiç gösterilmez.
    const blocked = periodBlockMessage(
      context,
      preview.rows.map((row) => row.data.participantId),
    );
    if (blocked !== null) return { status: "error", message: blocked, issueList };

    return {
      status: "done",
      summary: preview.summary,
      issueList,
      duplicateMessage: alreadyImported ? DUPLICATE_IMPORT_MESSAGE : null,
    };
  } catch (error) {
    deps.logError(error);
    return fail(GENERIC_ERROR);
  }
}
