// Kendi geri bildirimlerim ekranının verisini Supabase'den okur (US 6.2.1).
// Yalnızca oturumdaki kullanıcının kendi geri bildirim RPC'leri çağrılır; ham yanıt
// tabloları veya get_period_comments okunmaz.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import { recordScopeDenied } from "@/lib/scope-denied";
import { callCommentRpc } from "@/lib/comment-rpc";
import { createClient } from "@/lib/supabase/server";

import { loadMyFeedback, type MyFeedbackPageData } from "./load-my-feedback";
import { readRoundSiblings } from "@/features/period/period-round-data";

/** Wraps Supabase errors so their `code` is preserved in the server log. */
export class MyFeedbackDatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "MyFeedbackDatabaseError";
    this.code = error.code;
  }
}

function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new MyFeedbackDatabaseError(error);
  return data;
}

export async function getMyFeedbackPageData(periodParam: string | null): Promise<ActionResult<MyFeedbackPageData>> {
  // Kişiye özel veri: gerçek bir istek beklenir (cacheComponents).
  await connection();

  let clientPromise: Promise<ServerClient> | undefined;
  const supabase = () => (clientPromise ??= createClient());
  const logError = (error: unknown) => console.error("[getMyFeedbackPageData]", error);

  return loadMyFeedback(periodParam, {
    async authorize() {
      const auth = await requireRole(["mentor", "program_ekibi"], {
        supabase: await supabase(),
        audit: { resource: "my_feedback_page", periodId: periodParam },
      });
      return auth.ok ? { ok: true } : auth;
    },

    async recordScopeDenied(periodId) {
      await recordScopeDenied(await supabase(), "my_feedback_page", periodId, logError);
    },

    async listFeedbackPeriods() {
      return check(await (await supabase()).schema("deg360").rpc("get_my_feedback_periods"));
    },

    async listPeriodMeta(periodIds) {
      return check(
        await (await supabase())
          .schema("deg360")
          .from("periods")
          .select("id, sprint_id, team_id, published_at")
          .in("id", periodIds),
      );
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

    async getFeedbackSummary(periodId) {
      return check(await (await supabase()).schema("deg360").rpc("get_my_feedback_summary", { p_period_id: periodId }));
    },

    async getFeedbackScores(periodId) {
      return check(await (await supabase()).schema("deg360").rpc("get_my_feedback_scores", { p_period_id: periodId }));
    },

    async getFeedbackComments(periodId) {
      // _v3: yetkinlik adı ve yorum türüyle (CU-z8r3fedk9n); kimlik alanı yok, anonimlik eskisiyle aynı.
      return check(await callCommentRpc(await supabase(), "get_my_feedback_comments_v3", { p_period_id: periodId }));
    },

    async listCompetencies(ids) {
      return check(await (await supabase()).schema("deg360").from("competencies").select("id, name").in("id", ids));
    },

    logError,
  });
}
