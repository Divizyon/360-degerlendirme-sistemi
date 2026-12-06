"use server";

// Server Action'lar: başlangıç envanteri aktarımı. İnce tutuldu; kurallar
// preview.ts'de, bu dosya onları oturuma, izne ve ortak aktarım akışına bağlar.
// Oturum ve imports izni burada kontrol edilir; ortak akış bunu yapmaz.
import "server-only";

import { requirePermission, type ServerClient } from "@/lib/auth/guard";
import { prepareImportUpload, previewImport } from "@/lib/import/import-supabase";

import { loadInventoryContext } from "./load-context";
import {
  type InventoryPreviewState,
  prepareInventoryUpload,
  previewInventoryUpload,
  type UploadTarget,
} from "./preview";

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
