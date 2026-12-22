// Round of a system period in its sprint and squad (Efe, 21 Ara: several
// evaluations per sprint). Server only; the user's own client (RLS applies).
//
// GEÇİCİ: periods.round and deg360.next_period_round are not in
// src/types/database.ts yet. After `npm run db:types` the casts below go away and
// the calls use the generated types.
import "server-only";

import { z } from "zod";

import type { createClient } from "@/lib/supabase/server";

import type { PeriodFormSource } from "./schemas";
import { DatabaseError } from "./supabase-deps";

type Client = Awaited<ReturnType<typeof createClient>>;

type UntypedRpc = {
  rpc(
    fn: "next_period_round",
    args: { p_sprint_id: number; p_team_id: number; p_source: PeriodFormSource },
  ): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
};

const roundSchema = z.number().int().min(1);

/** deg360.next_period_round: the highest round of the sprint, squad and source + 1. */
export async function readNextRound(
  client: Client,
  sprintId: number,
  teamId: number,
  source: PeriodFormSource,
): Promise<number> {
  const deg360 = client.schema("deg360") as unknown as UntypedRpc;
  const { data, error } = await deg360.rpc("next_period_round", {
    p_sprint_id: sprintId,
    p_team_id: teamId,
    p_source: source,
  });
  if (error) throw new DatabaseError(error);
  return roundSchema.parse(data);
}

/** Sprint and squad the period has now; null when it does not exist or is not visible. */
export async function readPeriodScope(
  client: Client,
  periodId: string,
): Promise<{ sprintId: number | null; teamId: number | null } | null> {
  const { data, error } = await client
    .schema("deg360")
    .from("periods")
    .select("sprint_id, team_id")
    .eq("id", periodId)
    .maybeSingle();
  if (error) throw new DatabaseError(error);
  return data === null ? null : { sprintId: data.sprint_id, teamId: data.team_id };
}

/**
 * Periods of these sprints the user can see (RLS), with their round: the siblings
 * withRound() counts. A participant or mentor sees only the periods they are in.
 */
export async function readRoundSiblings(client: Client, sprintIds: readonly number[]): Promise<unknown[]> {
  if (sprintIds.length === 0) return [];
  // GEÇİCİ: round is not in src/types/database.ts yet (see the note at the top).
  const { data, error } = await client
    .schema("deg360")
    .from("periods")
    .select("id, sprint_id, team_id, source, round" as "id, sprint_id, team_id, source")
    .in("sprint_id", [...sprintIds]);
  if (error) throw new DatabaseError(error);
  return data ?? [];
}
