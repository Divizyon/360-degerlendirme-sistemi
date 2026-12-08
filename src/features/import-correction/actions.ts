"use server";

// Aktarılmış cevabı düzeltme Server Action'ı (US 2.4.5, T2.4.5-1). İnce tutulur: kurallar correct-response.ts'de.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import type { Database } from "@/types/database";

import { correctImportedResponse } from "./correct-response";
import { lazyClient, logTo, sessionDeps } from "./supabase-deps";

type CorrectRpcArgs = Database["deg360"]["Functions"]["correct_imported_response"]["Args"];

export async function correctImportedResponseAction(importId: string, input: unknown): Promise<ActionResult> {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);

  const result = await correctImportedResponse(input, {
    getUserId: session.getUserId,
    canCorrect: () => session.hasImportsPermission("update"),

    async correct(correction) {
      // Üretilen tipler boş değer kabul etmiyor; fonksiyon p_option_id ve p_text için null alır.
      const args = {
        p_response_id: correction.responseId,
        p_option_id: correction.optionId,
        p_text: correction.text,
        p_reason: correction.reason,
      } as unknown as CorrectRpcArgs;
      const { error } = await (await supabase()).schema("deg360").rpc("correct_imported_response", args);
      return error ? { code: error.code, message: error.message } : null;
    },

    logError: logTo("correctImportedResponseAction"),
  });

  if (result.ok) revalidatePath(`/aktarim/${importId}`);
  return result;
}
