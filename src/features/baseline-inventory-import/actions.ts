"use server";

// Server Action'lar: başlangıç ve bitiş envanteri aktarımı. İnce tutuldu; kurallar
// preview.ts ve save.ts'de, bu dosya onları oturuma, izne ve ortak aktarım akışına bağlar.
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
import type { InventoryKind } from "./schemas";

const IMPORTS = "imports";

async function runPrepareInventoryUpload(
  kind: InventoryKind,
  input: { fileName: unknown; sizeBytes: unknown },
  logTag: string,
): Promise<UploadTarget> {
  let supabase: ServerClient | undefined;

  return prepareInventoryUpload(
    input,
    {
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
        console.error(`[${logTag}]`, error);
      },
    },
    kind,
  );
}

async function runPreviewInventory(
  kind: InventoryKind,
  formData: FormData,
  logTag: string,
): Promise<InventoryPreviewState> {
  let supabase: ServerClient | undefined;
  const client = () => {
    if (supabase === undefined) throw new Error("authorize must run first");
    return supabase;
  };

  return previewInventoryUpload(
    formData,
    {
      async authorize() {
        const auth = await requirePermission(IMPORTS, "read");
        if (!auth.ok) return auth;
        supabase = auth.supabase;
        return { ok: true };
      },
      loadContext(periodId) {
        return loadInventoryContext(client(), kind, periodId);
      },
      previewFile(path, spec, periodId) {
        return previewImport(client(), path, spec, { kind, periodId });
      },
      logError(error) {
        // Yalnızca sunucu günlüğü; tarayıcıya gönderilmez.
        console.error(`[${logTag}]`, error);
      },
    },
    kind,
  );
}

async function runSaveInventory(
  kind: InventoryKind,
  formData: FormData,
  logTag: string,
): Promise<InventorySaveState> {
  let supabase: ServerClient | undefined;
  let context: InventorySaveContext | null = null;
  const client = () => {
    if (supabase === undefined) throw new Error("authorize must run first");
    return supabase;
  };

  return saveInventoryUpload(
    formData,
    {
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
        context = await loadInventoryContext(client(), kind, periodId);
        return context;
      },
      saveFile(path, spec, options) {
        return saveImport(client(), path, spec, { ...options, kind });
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
        console.error(`[${logTag}]`, error);
      },
    },
    kind,
  );
}

/** 1. adım (başlangıç envanteri): Storage yolu ve tek kullanımlık anahtar. */
export async function prepareBaselineInventoryUploadAction(input: {
  fileName: unknown;
  sizeBytes: unknown;
}): Promise<UploadTarget> {
  return runPrepareInventoryUpload("baseline_inventory", input, "prepareBaselineInventoryUploadAction");
}

/** 2. adım (başlangıç envanteri): Storage'daki dosyayı okuyup önizler; hiçbir şey yazmaz. */
export async function previewBaselineInventoryAction(
  _previous: InventoryPreviewState,
  formData: FormData,
): Promise<InventoryPreviewState> {
  return runPreviewInventory("baseline_inventory", formData, "previewBaselineInventoryAction");
}

/** 3. adım (başlangıç envanteri): dosyayı kaydeder, görevleri açar ve cevapları yazar. */
export async function saveBaselineInventoryAction(
  _previous: InventorySaveState,
  formData: FormData,
): Promise<InventorySaveState> {
  return runSaveInventory("baseline_inventory", formData, "saveBaselineInventoryAction");
}

/** 1. adım (bitiş envanteri): Storage yolu ve tek kullanımlık anahtar. */
export async function prepareEndInventoryUploadAction(input: {
  fileName: unknown;
  sizeBytes: unknown;
}): Promise<UploadTarget> {
  return runPrepareInventoryUpload("end_inventory", input, "prepareEndInventoryUploadAction");
}

/** 2. adım (bitiş envanteri): Storage'daki dosyayı okuyup önizler; hiçbir şey yazmaz. */
export async function previewEndInventoryAction(
  _previous: InventoryPreviewState,
  formData: FormData,
): Promise<InventoryPreviewState> {
  return runPreviewInventory("end_inventory", formData, "previewEndInventoryAction");
}

/** 3. adım (bitiş envanteri): dosyayı kaydeder, görevleri açar ve cevapları yazar. */
export async function saveEndInventoryAction(
  _previous: InventorySaveState,
  formData: FormData,
): Promise<InventorySaveState> {
  return runSaveInventory("end_inventory", formData, "saveEndInventoryAction");
}
