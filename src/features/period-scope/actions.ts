"use server";

// Dönem kapsamı Server Action'ları (CU-z8r3federh). İnce tutulur: kurallar manage-scope.ts'de.
// Yazma yalnızca veritabanı fonksiyonlarıyla yapılır (kullanıcının JWT'siyle); tabloya doğrudan yazma izni yoktur.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import { type AddParticipantData, addPeriodParticipant, type ManageScopeDeps, removePeriodParticipant } from "./manage-scope";
import { authorizeScope, check, lazyClient, logTo } from "./supabase-deps";

function scopePath(periodId: string): string {
  return `/donemler/${periodId}/kapsam`;
}

function buildDeps(label: string): ManageScopeDeps {
  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    authorize: async (action, input) =>
      authorizeScope(
        await supabase(),
        action,
        typeof input === "object" && input !== null ? (input as { periodId?: unknown }).periodId : undefined,
      ),

    async getPeriod(periodId) {
      const row = check(
        await (await deg360()).from("periods").select("source, team_id, status").eq("id", periodId).maybeSingle(),
      );
      return row ? { source: row.source, teamId: row.team_id, status: row.status } : null;
    },

    async getScopeRow(periodId, participantId) {
      const row = check(
        await (await deg360())
          .from("period_participants")
          .select("removed_at")
          .eq("period_id", periodId)
          .eq("participant_id", participantId)
          .maybeSingle(),
      );
      return row ? { removedAt: row.removed_at } : null;
    },

    async add(periodId, participantId) {
      check(
        await (await deg360()).rpc("add_period_participant", { p_period_id: periodId, p_participant_id: participantId }),
      );
    },

    async remove(periodId, participantId, reason) {
      check(
        await (await deg360()).rpc(
          "remove_period_participant",
          reason
            ? { p_period_id: periodId, p_participant_id: participantId, p_reason: reason }
            : { p_period_id: periodId, p_participant_id: participantId },
        ),
      );
    },

    logError: logTo(label),
  };
}

export async function addPeriodParticipantAction(input: unknown): Promise<ActionResult<AddParticipantData>> {
  const result = await addPeriodParticipant(input, buildDeps("addPeriodParticipantAction"));
  if (result.ok) revalidatePath(scopePath(result.data.periodId));
  return result;
}

export async function removePeriodParticipantAction(
  input: unknown,
): Promise<ActionResult<{ periodId: string; participantId: string }>> {
  const result = await removePeriodParticipant(input, buildDeps("removePeriodParticipantAction"));
  if (result.ok) revalidatePath(scopePath(result.data.periodId));
  return result;
}
