// Data for the "start period" button on the questions page (US 1.4.1, T1.4.1-01 AC2).
// Reads whether the person may start periods (periods:update) and, for a draft
// period, how many assignments are still active (not removed). The questions
// and the period status come from getQuestionPageData; this only adds what the
// start check needs on top. The start itself is checked again on the server
// (startPeriodAction); this only decides what the page shows.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";

import { createLazyClient, DatabaseError } from "./supabase-deps";

export type StartPeriodInfo = {
  /** periods:update: the button is shown only to people who may start a period. */
  canStart: boolean;
  /** Active (not removed) assignments; null when not read (no permission or not a draft). */
  activeAssignmentCount: number | null;
};

export const START_INFO_MESSAGES = {
  loadFailed: "Dönem başlatma bilgisi yüklenemedi. Lütfen sayfayı yenileyin.",
} as const;

export async function getStartPeriodInfo(
  periodId: string,
  status: "draft" | "active" | "closed",
): Promise<ActionResult<StartPeriodInfo>> {
  // Per-request data: wait for a real request (see period-form-options.ts).
  await connection();

  const supabase = createLazyClient();
  try {
    const auth = await requirePermission("periods", "update", { supabase: await supabase() });
    if (!auth.ok) return { ok: true, data: { canStart: false, activeAssignmentCount: null } };

    // Only a draft period can be started (AC1); no need to count otherwise.
    if (status !== "draft") return { ok: true, data: { canStart: true, activeAssignmentCount: null } };

    const { count, error } = await (await supabase())
      .schema("deg360")
      .from("assignments")
      .select("id", { count: "exact", head: true })
      .eq("period_id", periodId)
      .is("removed_at", null);
    if (error) throw new DatabaseError(error);

    return { ok: true, data: { canStart: true, activeAssignmentCount: count ?? 0 } };
  } catch (error) {
    // Server log only (Vercel, ADR-0013); the page shows a plain message.
    console.error("[getStartPeriodInfo]", error);
    return { ok: false, message: START_INFO_MESSAGES.loadFailed };
  }
}
