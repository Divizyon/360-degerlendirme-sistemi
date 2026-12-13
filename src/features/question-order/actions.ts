"use server";

// Server Action for the question order (US 1.2.8 AC1). Kept thin: the rules
// live in save-order.ts; this file connects them to Supabase.
import "server-only";

import { revalidatePath } from "next/cache";

import { check, lazyClient, logTo, sessionDeps } from "@/features/period-question/supabase-deps";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";

import { saveOrder, type SaveOrderDeps } from "./save-order";

export async function saveOrderAction(
  periodId: string,
  input: unknown,
): Promise<ActionResult<{ questionIds: string[] }>> {
  const result = await saveOrder(periodId, input, saveOrderDeps());
  if (result.ok) revalidatePath(`/donemler/${periodId}/sorular`);
  return result;
}

function saveOrderDeps(): SaveOrderDeps {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    getUserId: session.getUserId,
    canEditQuestions: async () =>
      (await requirePermission("period_questions", "update", { supabase: await supabase() })).ok,

    async getPeriodOrder(periodId) {
      const period = check(
        await (await deg360()).from("periods").select("status").eq("id", periodId).maybeSingle(),
      );
      if (period === null) return null;

      const rows =
        check(
          await (await deg360())
            .from("period_questions")
            .select("id, position")
            .eq("period_id", periodId),
        ) ?? [];
      return {
        status: period.status,
        questionIds: rows.map((row) => row.id),
        maxPosition: Math.max(0, ...rows.map((row) => Number(row.position))),
      };
    },

    async setPosition(periodId, questionId, position) {
      // Only position is written; the period filter keeps other periods safe.
      check(
        await (await deg360())
          .from("period_questions")
          .update({ position })
          .eq("id", questionId)
          .eq("period_id", periodId),
      );
    },

    logError: logTo("saveOrderAction"),
  };
}
