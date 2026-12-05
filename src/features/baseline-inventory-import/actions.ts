"use server";

// Server Action'lar: başlangıç envanteri aktarımı. İnce tutuldu; kurallar
// preview.ts'de, bu dosya onları oturuma ve Supabase'e bağlar.
import "server-only";

import { requireRole, type ServerClient } from "@/lib/auth/guard";

import { loadInventoryContext } from "./load-context";
import { type InventoryPreviewState, previewInventoryUpload } from "./preview";

export async function previewBaselineInventoryAction(
  _previous: InventoryPreviewState,
  formData: FormData,
): Promise<InventoryPreviewState> {
  let supabase: ServerClient | undefined;

  return previewInventoryUpload(formData, {
    async authorize() {
      const auth = await requireRole(["program_ekibi"]);
      if (!auth.ok) return auth;
      supabase = auth.supabase;
      return { ok: true };
    },
    loadContext() {
      if (supabase === undefined) throw new Error("authorize must run before loadContext");
      return loadInventoryContext(supabase);
    },
    logError(error) {
      // Yalnızca sunucu günlüğü; tarayıcıya gönderilmez.
      console.error("[previewBaselineInventoryAction]", error);
    },
  });
}
