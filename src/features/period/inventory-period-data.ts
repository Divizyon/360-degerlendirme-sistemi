// Extra data of an inventory period's detail page (inventory-period-view.tsx):
// the participants of the iteration's squad periods (the "Kapsam" fallback,
// inventory-period.ts). Efe (23 Ara): the question set check went with the
// "Form sürümü" card.
// Read only (SELECT). Call it only after getPeriodDetailData has passed: that
// loader does the session, role and period checks.
import "server-only";

import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import type { ActionResult } from "@/lib/action-result";

import type { AssignmentStatusRow } from "./load-period-list";
import { PERIOD_DETAIL_MESSAGES } from "./period-detail";
import { createLazyClient, DatabaseError } from "./supabase-deps";

export type InventoryPeriodExtras = {
  /** Tasks of the iteration's squad periods (sprint periods); empty when not needed. */
  squadPeriodRows: Omit<AssignmentStatusRow, "periodId">[];
};

/** Ids per `.in(...)` request, so the URL stays short (same as the period list). */
const IDS_PER_REQUEST = 100;

export async function getInventoryPeriodExtras(
  iterationId: number | null,
  options: { needsSquadParticipants: boolean },
): Promise<ActionResult<InventoryPeriodExtras>> {
  try {
    return { ok: true, data: await readExtras(iterationId, options) };
  } catch (error) {
    // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
    console.error("[getInventoryPeriodExtras]", error);
    return { ok: false, message: PERIOD_DETAIL_MESSAGES.loadFailed };
  }
}

async function readExtras(
  iterationId: number | null,
  options: { needsSquadParticipants: boolean },
): Promise<InventoryPeriodExtras> {
  if (iterationId === null || !options.needsSquadParticipants) return { squadPeriodRows: [] };

  const client = await createLazyClient()();
  return { squadPeriodRows: await listSquadPeriodRows(client, iterationId) };
}

type Client = Awaited<ReturnType<ReturnType<typeof createLazyClient>>>;

async function listSquadPeriodRows(
  client: Client,
  iterationId: number,
): Promise<Omit<AssignmentStatusRow, "periodId">[]> {
  const { data: periods, error } = await client
    .schema("deg360")
    .from("periods")
    .select("id")
    .eq("iteration_id", iterationId)
    .not("sprint_id", "is", null);
  if (error) throw new DatabaseError(error);

  const periodIds = (periods ?? []).map((period) => period.id);
  const rows: Omit<AssignmentStatusRow, "periodId">[] = [];
  for (let index = 0; index < periodIds.length; index += IDS_PER_REQUEST) {
    const chunk = periodIds.slice(index, index + IDS_PER_REQUEST);
    const page = await fetchAllPages(async (from, to) => {
      const { data, error: pageError } = await client
        .schema("deg360")
        .from("assignments")
        .select("status, rater_type, rater_id, ratee_id")
        .in("period_id", chunk)
        .is("removed_at", null)
        .order("id")
        .range(from, to);
      if (pageError) throw new DatabaseError(pageError);
      return data ?? [];
    });
    for (const row of page) {
      rows.push({
        status: row.status,
        raterType: row.rater_type,
        raterId: row.rater_id,
        rateeId: row.ratee_id,
      });
    }
  }
  return rows;
}
