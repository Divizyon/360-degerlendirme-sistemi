// Mentorun ekip sonuçları ekranının verisini Supabase'den okur (US 6.1.1).
// get_mentor_team_periods ve get_mentor_team_scores (ekip toplamı), üye satırları için US 7.3.1
// okumaları (get_mentor_members, get_mentor_member_scores, get_mentor_member_results) ile genel katalog
// (sprints, squads, competencies) ve üye adları okunur. Ham yanıtlar ve participant_results doğrudan okunmaz;
// üye fonksiyonları akran eşiğini ve mentor kapsamını veritabanında uygular.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import { recordScopeDenied } from "@/lib/scope-denied";
import { createClient } from "@/lib/supabase/server";

import { loadMentorTeamResults, type MentorTeamResultsPageData } from "./load-mentor-team-results";
import { callPeriodWeightRpc } from "@/features/results/weight-rpc-types";

import { callMentorMemberRpc } from "./rpc-types";
import { readRoundSiblings } from "@/features/period/period-round-data";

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

    async listRoundSiblings(ids) {
      return readRoundSiblings(await supabase(), ids);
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

    async listMentorMembers() {
      return check(await callMentorMemberRpc(await supabase(), "get_mentor_members"));
    },

    async getMemberScores(participantId, periodId) {
      return check(
        await callMentorMemberRpc(await supabase(), "get_mentor_member_scores", {
          p_participant_id: participantId,
          p_period_id: periodId,
        }),
      );
    },

    async getMemberResults(participantId, periodId) {
      return check(
        await callMentorMemberRpc(await supabase(), "get_mentor_member_results", {
          p_participant_id: participantId,
          p_period_id: periodId,
        }),
      );
    },

    async getPeriodWeights(periodId) {
      return check(await callPeriodWeightRpc(await supabase(), "get_mentor_period_weights", { p_period_id: periodId }));
    },

    async listUsers(ids) {
      return check(await (await supabase()).schema("ortak").from("users").select("id, name, surname").in("id", ids));
    },

    logError,
  });
}
