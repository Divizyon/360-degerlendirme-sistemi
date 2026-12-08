"use server";

// Server Action'lar: akran değerlendirmesi aktarımı (US 2.2.1). İnce tutuldu;
// kurallar preview.ts ve save.ts'de, bu dosya onları oturuma, izne ve ortak
// aktarım akışına bağlar. Oturum ve izin burada kontrol edilir.
import "server-only";

import { importInventoryResponses } from "@/features/baseline-inventory-import/save-supabase";
import { requirePermission, type ServerClient } from "@/lib/auth/guard";
import { finishImport, prepareImportUpload, previewImport, saveImport } from "@/lib/import/import-supabase";

import { loadPeerContext } from "./load-context";
import { type PeerPreviewState, preparePeerUpload, previewPeerUpload, type UploadTarget } from "./preview";
import type { PeerImportContext } from "./process";
import { type PeerSaveState, savePeerUpload } from "./save";
import { ensurePeerAssignments } from "./save-supabase";

const IMPORTS = "imports";

/** 1. adım: tarayıcının dosyayı yükleyeceği Storage yolu ve tek kullanımlık anahtar. */
export async function preparePeerUploadAction(input: { fileName: unknown; sizeBytes: unknown }): Promise<UploadTarget> {
  let supabase: ServerClient | undefined;

  return preparePeerUpload(input, {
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
      console.error("[preparePeerUploadAction]", error);
    },
  });
}

/** 2. adım: Storage'daki dosyayı seçilen döneme göre önizler; hiçbir şey yazmaz. */
export async function previewPeerImportAction(
  _previous: PeerPreviewState,
  formData: FormData,
): Promise<PeerPreviewState> {
  let supabase: ServerClient | undefined;
  const client = () => {
    if (supabase === undefined) throw new Error("authorize must run first");
    return supabase;
  };

  return previewPeerUpload(formData, {
    async authorize() {
      const auth = await requirePermission(IMPORTS, "read");
      if (!auth.ok) return auth;
      supabase = auth.supabase;
      return { ok: true };
    },
    loadContext(periodId) {
      return loadPeerContext(client(), periodId);
    },
    previewFile(path, spec, periodId) {
      return previewImport(client(), path, spec, { kind: "peer_import", periodId });
    },
    logError(error) {
      // Yalnızca sunucu günlüğü; tarayıcıya gönderilmez.
      console.error("[previewPeerImportAction]", error);
    },
  });
}

/**
 * 3. adım: dosyayı yeniden okuyup kaydeder (imports, import_rows), akran görevlerini
 * açar ve cevapları import_responses ile yazar. import_responses responses:create ister.
 */
export async function savePeerImportAction(_previous: PeerSaveState, formData: FormData): Promise<PeerSaveState> {
  let supabase: ServerClient | undefined;
  let context: PeerImportContext | null = null;
  const client = () => {
    if (supabase === undefined) throw new Error("authorize must run first");
    return supabase;
  };

  return savePeerUpload(formData, {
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
    async loadContext(periodId) {
      context = await loadPeerContext(client(), periodId);
      return context;
    },
    saveFile(path, spec, options) {
      return saveImport(client(), path, spec, { ...options, kind: "peer_import" });
    },
    ensureAssignments(periodId, pairs) {
      if (context === null) throw new Error("loadContext must run before ensureAssignments");
      return ensurePeerAssignments(client(), { id: periodId, status: context.period.status }, pairs);
    },
    importResponses(rows, overwrite) {
      return importInventoryResponses(client(), rows, overwrite);
    },
    finish(importId, status) {
      return finishImport(client(), importId, status);
    },
    logError(error) {
      console.error("[savePeerImportAction]", error);
    },
  });
}
