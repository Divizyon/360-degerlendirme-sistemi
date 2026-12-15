// Aktarım detay ekranının verisini Supabase'den okur (US 2.4.5, T2.4.5-1). Kurallar load-correction.ts'de.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { checkPermission, requirePermission } from "@/lib/auth/guard";

import { type ImportCorrectionData, loadImportCorrection } from "./load-correction";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";

export async function getImportCorrectionData(importId: string): Promise<ActionResult<ImportCorrectionData>> {
  // Kişiye özel veri: gerçek bir istek beklenir.
  await connection();

  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return loadImportCorrection(importId, {
    getUserId: session.getUserId,
    canReadImports: async () => (await requirePermission("imports", "read", { supabase: await supabase() })).ok,
    canCorrect: async () => checkPermission("imports", "update", { supabase: await supabase() }),

    async getImport(id) {
      return check(
        await (await deg360())
          .from("imports")
          .select("id, kind, file_name, created_at, period_id")
          .eq("id", id)
          .maybeSingle(),
      );
    },

    async getPeriod(periodId) {
      return check(
        await (await deg360()).from("periods").select("title, result_status").eq("id", periodId).maybeSingle(),
      );
    },

    async listResponses(id) {
      return check(await (await deg360()).rpc("get_imported_responses", { p_import_id: id }));
    },

    async listOptions(questionIds) {
      const rows = check(
        await (await deg360())
          .from("question_options")
          .select("id, period_question_id, label, score, position")
          .in("period_question_id", questionIds),
      );
      return rows ?? [];
    },

    async listMultipleChoiceIds(questionIds) {
      const rows = check(
        await (await deg360())
          .from("period_questions")
          .select("id")
          .eq("allow_multiple", true)
          .in("id", questionIds),
      );
      return (rows ?? []).map((row) => row.id);
    },

    logError: logTo("getImportCorrectionData"),
  });
}
