// Akran kaydının görev açma adımı. Kullanıcının oturumuyla çalışan normal client;
// admin client yok. Görevler deg360.insert_assignments ile açılır (yalnızca taslak
// dönemde). Cevaplar envanterle aynı yoldan yazılır (importInventoryResponses).
import "server-only";

import type { ServerClient } from "@/lib/auth/guard";
import { withTeams } from "@/lib/import/participant-teams";
import { loadParticipantTeams } from "@/lib/import/participant-teams-supabase";

import { matchPeerAssignments, missingPeerAssignments, type PeerPair } from "./assignments";
import { loadPeerAssignments } from "./load-context";
import { PERIOD_NOT_DRAFT } from "./process";
import { PeerSaveError } from "./save";

export async function ensurePeerAssignments(
  supabase: ServerClient,
  period: { id: string; status: string },
  pairs: PeerPair[],
): Promise<Map<number, string>> {
  let assignments = await loadPeerAssignments(supabase, period.id);
  const missing = missingPeerAssignments(pairs, assignments);

  if (missing.length > 0) {
    if (period.status !== "draft") throw new PeerSaveError(PERIOD_NOT_DRAFT);
    // US 5.2.1: görev, kişilerin dönem açılışındaki ekibiyle açılır.
    const userIds = missing.flatMap((row) => (row.rater_id === null ? [row.ratee_id] : [row.rater_id, row.ratee_id]));
    const teamOf = await loadParticipantTeams(supabase, period.id, userIds);
    const { error } = await supabase
      .schema("deg360")
      .rpc("insert_assignments", { p_period_id: period.id, p_rows: withTeams(missing, teamOf) });
    if (error) throw new Error(`Could not create peer assignments: ${error.message}`);
    assignments = await loadPeerAssignments(supabase, period.id);
  }

  return matchPeerAssignments(pairs, assignments);
}
