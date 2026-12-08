"use server";

// Server Action'lar: başlangıç envanteri aktarımı. İnce tutuldu; kurallar
// preview.ts'de, bu dosya onları oturuma, izne ve ortak aktarım akışına bağlar.
// Oturum ve imports izni burada kontrol edilir; ortak akış bunu yapmaz.
import "server-only";

import { requirePermission, type ServerClient } from "@/lib/auth/guard";
import { finishImport, prepareImportUpload, previewImport, saveImport } from "@/lib/import/import-supabase";

import { loadInventoryContext } from "./load-context";
import {
  type InventoryPreviewState,
  prepareInventoryUpload,
  previewInventoryUpload,
  type UploadTarget,
} from "./preview";
import { type InventorySaveContext, type InventorySaveState, saveInventoryUpload } from "./save";
import { ensureInventoryAssignments, importInventoryResponses } from "./save-supabase";

const IMPORTS = "imports";

/** 1. adım: tarayıcının dosyayı yükleyeceği Storage yolu ve tek kullanımlık anahtar. */
export async function prepareBaselineInventoryUploadAction(input: {
  fileName: unknown;
  sizeBytes: unknown;
}): Promise<UploadTarget> {
  let supabase: ServerClient | undefined;

  return prepareInventoryUpload(input, {
    async authorize() {
      const auth = await requirePermission(IMPORTS, "create");
      if (!auth.ok) return auth;
      supabase = auth.supabase;
      return { ok: true };
    },
    prepare(upload) {
      if (supabase === undefined) throw new Error("authorize must run before prepare");
      return prepareImportUpload(supabase, upload);
    },
    logError(error) {
      console.error("[prepareBaselineInventoryUploadAction]", error);
    },
  });
}

/** 2. adım: Storage'daki dosyayı okuyup önizler; hiçbir şey yazmaz. */
export async function previewBaselineInventoryAction(
  _previous: InventoryPreviewState,
  formData: FormData,
): Promise<InventoryPreviewState> {
  let supabase: ServerClient | undefined;
  const client = () => {
    if (supabase === undefined) throw new Error("authorize must run first");
    return supabase;
  };

  return previewInventoryUpload(formData, {
    async authorize() {
      const auth = await requirePermission(IMPORTS, "read");
      if (!auth.ok) return auth;
      supabase = auth.supabase;
      return { ok: true };
    },
    loadContext() {
      return loadInventoryContext(client());
    },
    previewFile(path, spec, periodId) {
      return previewImport(client(), path, spec, { kind: "baseline_inventory", periodId });
    },
    logError(error) {
      // Yalnızca sunucu günlüğü; tarayıcıya gönderilmez.
      console.error("[previewBaselineInventoryAction]", error);
    },
  });
}

/**
 * 3. adım: dosyayı yeniden okuyup kaydeder (imports, import_rows), envanter görevlerini
 * açar ve cevapları import_responses ile yazar. import_responses responses:create ister.
 */
export async function saveBaselineInventoryAction(
  _previous: InventorySaveState,
  formData: FormData,
): Promise<InventorySaveState> {
  let supabase: ServerClient | undefined;
  let context: InventorySaveContext | undefined;
  const client = () => {
    if (supabase === undefined) throw new Error("authorize must run first");
    return supabase;
  };

  return saveInventoryUpload(formData, {
    async authorize() {
      // Kayıt üç şey yazar: aktarım kaydı (imports), görev (assignments), cevap (responses).
      const auth = await requirePermission("responses", "create");
      if (!auth.ok) return auth;
      for (const resource of [IMPORTS, "assignments"]) {
        const more = await requirePermission(resource, "create", { supabase: auth.supabase });
        if (!more.ok) return more;
      }
      supabase = auth.supabase;
      return { ok: true };
    },
    async loadContext() {
      context = await loadInventoryContext(client());
      return context;
    },
    saveFile(path, spec, options) {
      return saveImport(client(), path, spec, { ...options, kind: "baseline_inventory" });
    },
    ensureAssignments(periodId, participantIds) {
      return ensureInventoryAssignments(
        client(),
        { id: periodId, status: context?.periodStatus ?? null },
        participantIds,
      );
    },
    importResponses(rows, overwrite) {
      return importInventoryResponses(client(), rows, overwrite);
    },
    finish(importId, status) {
      return finishImport(client(), importId, status);
    },
    logError(error) {
      console.error("[saveBaselineInventoryAction]", error);
    },
  });
}
