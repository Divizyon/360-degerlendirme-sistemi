"use server";

// Aktarılmış cevabı düzeltme Server Action'ları (US 2.4.5, T2.4.5-1 ve T2.4.5-2). İnce tutulur:
// kurallar correct-response.ts ve update-results.ts'de.
import "server-only";

import { revalidatePath } from "next/cache";

import { recalculateResults } from "@/features/results/recalculate-results";
import { recalculateResultsDeps } from "@/features/results/recalculate-results-deps";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import type { Database } from "@/types/database";

import { correctImportedResponse, type CorrectionOutcome } from "./correct-response";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";
import { type ResultsUpdate, retryResultsUpdate, type UpdateResultsDeps } from "./update-results";

type CorrectRpcArgs = Database["deg360"]["Functions"]["correct_imported_response"]["Args"];
type ImportedResponseRow = Database["deg360"]["Functions"]["get_imported_responses"]["Returns"][number];

/** Sonuç güncellemenin Supabase parçaları. Normal client (kullanıcının oturumu); admin client yok. */
function updateResultsDeps(importId: string, supabase: ReturnType<typeof lazyClient>): UpdateResultsDeps {
  const deg360 = async () => (await supabase()).schema("deg360");
  return {
    async findTarget(responseId) {
      // Ham cevap tablosu kapalıdır (RLS): katılımcı, ekranın da okuduğu aktarım fonksiyonundan bulunur.
      // Cevap bu aktarıma ait değilse null döner, hiçbir sonuca dokunulmaz.
      const db = await deg360();
      const [importResult, responsesResult] = await Promise.all([
        db.from("imports").select("period_id").eq("id", importId).maybeSingle(),
        db.rpc("get_imported_responses", { p_import_id: importId }),
      ]);
      const importRow = check(importResult);
      const responses: ImportedResponseRow[] = check(responsesResult) ?? [];
      const response = responses.find((row) => row.response_id === responseId);
      if (!importRow?.period_id || !response?.ratee_id) return null;
      return { periodId: importRow.period_id, participantId: response.ratee_id };
    },
    recalculate: (input) => recalculateResults(input, recalculateResultsDeps()),
  };
}

export async function correctImportedResponseAction(
  importId: string,
  input: unknown,
): Promise<ActionResult<CorrectionOutcome>> {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);

  const result = await correctImportedResponse(input, {
    getUserId: session.getUserId,
    canCorrect: async () => (await requirePermission("imports", "update", { supabase: await supabase() })).ok,

    async correct(correction) {
      // Üretilen tipler boş değer kabul etmiyor; fonksiyon p_option_id ve p_text için null alır.
      const args = {
        p_response_id: correction.responseId,
        p_option_id: correction.optionId,
        p_text: correction.text,
        p_reason: correction.reason,
        // Tek seçimli soruda gönderilmez; fonksiyon orada birden çok seçeneği reddeder.
        ...(correction.optionIds === undefined ? {} : { p_option_ids: correction.optionIds }),
      } as unknown as CorrectRpcArgs;
      const { error } = await (await supabase()).schema("deg360").rpc("correct_imported_response", args);
      return error ? { code: error.code, message: error.message } : null;
    },

    ...updateResultsDeps(importId, supabase),
    logError: logTo("correctImportedResponseAction"),
  });

  if (result.ok) revalidatePath(`/aktarim/${importId}`);
  return result;
}

/** "Sonuçları yeniden hesapla": düzeltme kaydedilmiş ama sonuçlar güncellenememişse tekrar dener. */
export async function retryResultsUpdateAction(importId: string, input: unknown): Promise<ActionResult<ResultsUpdate>> {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);

  return retryResultsUpdate(input, {
    getUserId: session.getUserId,
    canCorrect: async () => (await requirePermission("imports", "update", { supabase: await supabase() })).ok,
    ...updateResultsDeps(importId, supabase),
    logError: logTo("retryResultsUpdateAction"),
  });
}
