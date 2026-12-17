// Mentorun ekip sonuçları ekranının verisini Supabase'den okur (US 6.1.1).
// Yalnızca get_mentor_team_periods ve get_mentor_team_scores RPC'leri ile genel katalog
// (sprints, squads, competencies) okunur; ham yanıtlar veya participant_results okunmaz.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import { recordScopeDenied } from "@/lib/scope-denied";
import { createClient } from "@/lib/supabase/server";

import { loadMentorTeamResults, type MentorTeamResultsPageData } from "./load-mentor-team-results";

const RESOURCE = "mentor_team_results_page";

/** Wraps Supabase errors so their `code` is preserved in the server log. */
export class MentorTeamDatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "MentorTeamDatabaseError";
    this.code = error.code;
  }
}

function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new MentorTeamDatabaseError(error);
  return data;
}

export async function getMentorTeamResultsPageData(
  periodParam: string | null,
): Promise<ActionResult<MentorTeamResultsPageData>> {
  // Kişiye özel veri: gerçek bir istek beklenir (cacheComponents).
  await connection();

  let clientPromise: Promise<ServerClient> | undefined;
  const supabase = () => (clientPromise ??= createClient());
  const logError = (error: unknown) => console.error("[getMentorTeamResultsPageData]", error);

  return loadMentorTeamResults(periodParam, {
    async authorize() {
      const auth = await requireRole(["mentor"], {
        supabase: await supabase(),
        audit: { resource: RESOURCE, periodId: periodParam },
      });
      return auth.ok ? { ok: true } : auth;
    },

    async recordScopeDenied(periodId) {
      await recordScopeDenied(await supabase(), RESOURCE, periodId, logError);
    },

    async listMentorTeamPeriods() {
      return check(await (await supabase()).schema("deg360").rpc("get_mentor_team_periods"));
    },

    async listSprints(ids) {
      return check(await (await supabase()).schema("ortak").from("sprints").select("id, name, starts_on").in("id", ids));
    },

    async listTeams(ids) {
      return check(await (await supabase()).schema("ortak").from("squads").select("id, name").in("id", ids));
    },

    async getMentorTeamScores(periodId) {
      return check(await (await supabase()).schema("deg360").rpc("get_mentor_team_scores", { p_period_id: periodId }));
    },

    async listCompetencies(ids) {
      return check(await (await supabase()).schema("deg360").from("competencies").select("id, name").in("id", ids));
    },

    logError,
  });
}
