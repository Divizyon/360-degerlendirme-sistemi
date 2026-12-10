// US 5.2.1 – aktarımla açılan görevlerin ekibini okur (kural participant-teams.ts'de).
// Kullanıcının oturumuyla çalışan normal client; admin client yok.
import "server-only";

import type { ServerClient } from "@/lib/auth/guard";

import { istanbulDate, type SquadMembership, teamLookup, type TeamLookup, teamsOnDate } from "./participant-teams";

function fail(action: string, error: { message: string }): never {
  throw new Error(`Import: could not ${action}: ${error.message}`);
}

/** Dönemin başlangıç günündeki ekipler; görev satırlarına withTeams ile yazılır. */
export async function loadParticipantTeams(
  supabase: ServerClient,
  periodId: string,
  userIds: readonly string[],
): Promise<TeamLookup> {
  const period = await supabase
    .schema("deg360")
    .from("periods")
    .select("starts_at, team_id")
    .eq("id", periodId)
    .single();
  if (period.error) fail("read period for teams", period.error);
  if (period.data.team_id !== null || userIds.length === 0) {
    return teamLookup(period.data.team_id, new Map());
  }

  const members = await supabase
    .schema("ortak")
    .from("squad_members")
    .select("user_id, squad_id, joined_on, left_on")
    .eq("member_role", "uye")
    .in("user_id", [...new Set(userIds)]);
  if (members.error) fail("read squad members", members.error);

  const memberships: SquadMembership[] = members.data.map((row) => ({
    userId: row.user_id,
    squadId: row.squad_id,
    joinedOn: row.joined_on,
    leftOn: row.left_on,
  }));
  return teamLookup(null, teamsOnDate(memberships, istanbulDate(period.data.starts_at)));
}
