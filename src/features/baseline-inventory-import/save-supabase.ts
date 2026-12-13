// Envanter kaydının Supabase'e bağlanan adımları: görev açma ve cevap yazma.
// Kullanıcının oturumuyla çalışan normal client; admin client yok.
// - Görevler: deg360.insert_assignments (yalnızca taslak dönemde açar).
// - Cevaplar: deg360.import_responses (responses:create, tek işlem).
import "server-only";

import type { ServerClient } from "@/lib/auth/guard";
import { withTeams } from "@/lib/import/participant-teams";
import { loadParticipantTeams } from "@/lib/import/participant-teams-supabase";

import { loadSelfAssignments } from "./load-context";
import {
  buildInventoryAssignments,
  type ImportResponseRow,
  type ImportResponsesResult,
  InventorySaveError,
} from "./save";

const NOT_DRAFT =
  "Envanter dönemi taslak durumda olmadığı için yeni katılımcılara görev açılamadı. Hiçbir cevap yazılmadı.";

export async function ensureInventoryAssignments(
  supabase: ServerClient,
  period: { id: string; status: string | null },
  participantIds: string[],
): Promise<Map<string, string>> {
  let assignments = await loadSelfAssignments(supabase, period.id);
  const missing = buildInventoryAssignments(participantIds, assignments);

  if (missing.length > 0) {
    if (period.status !== "draft") throw new InventorySaveError(NOT_DRAFT);
    // US 5.2.1: görev, katılımcının dönem açılışındaki ekibiyle açılır.
    const teamOf = await loadParticipantTeams(supabase, period.id, missing.map((row) => row.ratee_id));
    const { error } = await supabase
      .schema("deg360")
      .rpc("insert_assignments", { p_period_id: period.id, p_rows: withTeams(missing, teamOf) });
    if (error) throw new Error(`Could not create inventory assignments: ${error.message}`);
    assignments = await loadSelfAssignments(supabase, period.id);
  }

  const byParticipant = new Map(assignments.map((assignment) => [assignment.ratee_id, assignment.id]));
  for (const id of participantIds) {
    if (!byParticipant.has(id)) throw new Error(`Inventory assignment is missing for participant ${id}.`);
  }
  return byParticipant;
}

function toCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export async function importInventoryResponses(
  supabase: ServerClient,
  rows: ImportResponseRow[],
  overwrite: boolean,
): Promise<ImportResponsesResult> {
  if (rows.length === 0) return { inserted: 0, updated: 0, skipped: 0 };

  const { data, error } = await supabase
    .schema("deg360")
    .rpc("import_responses", { p_rows: rows, p_overwrite: overwrite });
  if (error) throw new Error(`Could not import responses: ${error.message}`);

  const result = (data ?? {}) as Record<string, unknown>;
  return { inserted: toCount(result.inserted), updated: toCount(result.updated), skipped: toCount(result.skipped) };
}
