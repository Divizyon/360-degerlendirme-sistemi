"use server";

// Sonuç Server Action'ları (US 3.1.2, US 3.1.5, US 3.1.6, US 3.1.7). İnce tutulur: kurallar compute-results.ts,
// approve-results.ts, publish-results.ts ve unpublish-results.ts'de,
// bu dosya onları Supabase'e bağlar.
import "server-only";

import { revalidatePath } from "next/cache";

import { toPeriodAuthorization } from "@/features/period/period-access";
import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission, requireRole } from "@/lib/auth/guard";
import { PARTICIPANT_RATER_TYPES } from "@/lib/rater-types";

import { approveResults, type ApproveResultsDeps } from "./approve-results";
import { type ComputeResultsDeps, computeResults, type ComputeSummary } from "./compute-results";
import { hasInventoryAnswers } from "./inventory-results-supabase";
import { keepComputedAt } from "./keep-computed-at";
import { RESULT_MESSAGES } from "./messages";
import { publishResults, type PublishResultsDeps, type PublishSummary } from "./publish-results";
import {
  sendBulkReminders,
  sendManualReminder,
  type SendBulkRemindersDeps,
  type SendBulkRemindersResult,
  type SendManualReminderDeps,
  type SendReminderResult,
} from "./reminders";
import { externalScoreSourceDeps } from "./external-type-scores-supabase";
import { check, lazyClient, logTo, sessionDeps } from "./supabase-deps";
import { unpublishResults, type UnpublishResultsDeps } from "./unpublish-results";
import { replaceTeamResults } from "./write-team-results";

export async function computeResultsAction(periodId: string): Promise<ActionResult<ComputeSummary>> {
  const result = await computeResults(periodId, computeResultsDeps(periodId));
  if (result.ok) revalidatePath(`/donemler/${periodId}/sonuclar`);
  return result;
}

// İlk açılışta (kapalı + pending + sonuçsuz) otomatik hesaplama (US 1.4.4 AC3).
export async function autoComputeResultsAction(periodId: string): Promise<ActionResult<ComputeSummary>> {
  const result = await computeResults(periodId, computeResultsDeps(periodId), { onlyIfNotComputed: true });
  if (result.ok) revalidatePath(`/donemler/${periodId}/sonuclar`);
  return result;
}

export async function sendReminderAction(
  periodId: unknown,
  userId: unknown,
): Promise<ActionResult<SendReminderResult>> {
  const result = await sendManualReminder(
    { periodId, userId },
    sendManualReminderDeps(),
  );
  if (result.ok) {
    revalidatePath("/ilerleme");
    revalidatePath("/degerlendirmelerim");
  }
  return result;
}

export async function sendBulkRemindersAction(
  periodId: unknown,
): Promise<ActionResult<SendBulkRemindersResult>> {
  const result = await sendBulkReminders(periodId, sendBulkRemindersDeps());
  if (result.ok && result.data.sent > 0) {
    revalidatePath("/ilerleme");
    revalidatePath("/degerlendirmelerim");
  }
  return result;
}

// Program ekibi dönem sonuçlarını onaylar (US 3.1.5).
export async function approveResultsAction(periodId: unknown): Promise<ActionResult<{ id: string }>> {
  const result = await approveResults(periodId, approveResultsDeps());
  // Başarıda liste "Onaylandı" olur. Dönem başka biri tarafından değiştirildiği için reddedildiyse de
  // ekran yenilenir; yoksa eski buton kalır ve kullanıcı aynı hatayı tekrar alır.
  const periodChanged =
    !result.ok &&
    (result.message === RESULT_MESSAGES.approveNotAllowed || result.message === RESULT_MESSAGES.resultsNotComputed);
  if ((result.ok || periodChanged) && typeof periodId === "string") {
    revalidatePath(`/donemler/${periodId}/sonuclar`);
    revalidatePath("/donemler");
  }
  return result;
}

// Program ekibi onaylanmış dönem sonuçlarını yayımlar ve katılımcılara bildirir (US 3.1.6).
export async function publishResultsAction(periodId: unknown): Promise<ActionResult<PublishSummary>> {
  const result = await publishResults(periodId, publishResultsDeps());
  // Başarıda durum "Yayımlandı" olur; dönem başka biri tarafından değiştirildiyse de ekran yenilenir.
  const periodChanged = !result.ok && result.message === RESULT_MESSAGES.publishNotAllowed;
  if ((result.ok || periodChanged) && typeof periodId === "string") {
    revalidatePath(`/donemler/${periodId}/sonuclar`);
    revalidatePath("/donemler");
  }
  return result;
}

// Program ekibi yayımlanmış dönem sonuçlarını yayından kaldırır (US 3.1.7). Bildirim gönderilmez.
export async function unpublishResultsAction(periodId: unknown): Promise<ActionResult<{ id: string }>> {
  const result = await unpublishResults(periodId, unpublishResultsDeps());
  // Başarıda durum "Onaylandı"ya döner; dönem başka biri tarafından değiştirildiyse de ekran yenilenir.
  const periodChanged = !result.ok && result.message === RESULT_MESSAGES.unpublishNotAllowed;
  if ((result.ok || periodChanged) && typeof periodId === "string") {
    revalidatePath(`/donemler/${periodId}/sonuclar`);
    revalidatePath("/donemler");
  }
  return result;
}

function unpublishResultsDeps(): UnpublishResultsDeps {
  const supabase = lazyClient();

  return {
    async authorize(periodId) {
      // US 3.2.3 name kept; the guard logs the denial once.
      return toPeriodAuthorization(
        await requirePermission("periods", "update", {
          supabase: await supabase(),
          audit: { resource: "unpublish_results", periodId },
        }),
      );
    },

    async unpublishPeriodResults(periodId) {
      // Tek sorgu: koşul sağlanmıyorsa hiçbir satır değişmez ve null döner (AC1).
      // approved_by ve approved_at yazılmaz, böylece onay bilgisi korunur (AC4).
      return check(
        await (await supabase())
          .schema("deg360")
          .from("periods")
          .update({ result_status: "approved", published_at: null })
          .eq("id", periodId)
          .eq("status", "closed")
          .eq("result_status", "published")
          .select("id")
          .maybeSingle(),
      );
    },

    logError: logTo("unpublishResultsAction"),
  };
}

function publishResultsDeps(): PublishResultsDeps {
  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    async authorize(periodId) {
      // US 3.2.3 name kept; the guard logs the denial once.
      return toPeriodAuthorization(
        await requirePermission("periods", "update", {
          supabase: await supabase(),
          audit: { resource: "publish_results", periodId },
        }),
      );
    },

    async publishPeriodResults(periodId) {
      // Tek sorgu: koşul sağlanmıyorsa hiçbir satır değişmez ve null döner (AC1, AC3).
      return check(
        await (await deg360())
          .from("periods")
          .update({ result_status: "published", published_at: new Date().toISOString() })
          .eq("id", periodId)
          .eq("status", "closed")
          .eq("result_status", "approved")
          .select("id")
          .maybeSingle(),
      );
    },

    async listParticipantIds(periodId) {
      // Değerlendirilen katılımcılar: katılımcıyı değerlendiren ilişkiler (load-results ile aynı).
      // member_to_* ilişkilerinde değerlendirilen mentor ya da program ekibidir; onlar bildirim almaz.
      const rows = check(
        await (await deg360())
          .from("assignments")
          .select("ratee_id")
          .eq("period_id", periodId)
          .is("removed_at", null)
          .in("rater_type", ["self", "teammate", "mentor", "program_team"]),
      );
      return (rows ?? []).map((row) => row.ratee_id);
    },

    async insertResultsPublishedNotifications(periodId, userIds) {
      check(
        await (await deg360())
          .from("notifications")
          .insert(userIds.map((userId) => ({ user_id: userId, period_id: periodId, kind: "results_published" as const }))),
      );
    },

    logError: logTo("publishResultsAction"),
  };
}

type Deg360Client = ReturnType<Awaited<ReturnType<ReturnType<typeof lazyClient>>>["schema"]>;

// load-results.ts'deki computedAt ile aynı ölçüt: üç sonuç tablosundan birinde satır olması.
async function hasPeriodResults(db: Deg360Client, periodId: string): Promise<boolean> {
  for (const table of ["period_results", "participant_type_scores", "participant_results"] as const) {
    const rows = check(await db.from(table).select("period_id").eq("period_id", periodId).limit(1));
    if (rows && rows.length > 0) return true;
  }
  return false;
}

function approveResultsDeps(): ApproveResultsDeps {
  const supabase = lazyClient();

  return {
    async authorize(periodId) {
      // US 3.2.3 name kept; the guard logs the denial once.
      return toPeriodAuthorization(
        await requirePermission("periods", "update", {
          supabase: await supabase(),
          audit: { resource: "approve_results", periodId },
        }),
      );
    },

    async hasComputedResults(periodId) {
      const client = await supabase();
      return (await hasPeriodResults(client.schema("deg360"), periodId)) || hasInventoryAnswers(client, periodId);
    },

    async approvePeriodResults(periodId, userId) {
      // Tek sorgu: koşul sağlanmıyorsa hiçbir satır değişmez ve null döner (AC1, AC3).
      return check(
        await (await supabase())
          .schema("deg360")
          .from("periods")
          .update({ result_status: "approved", approved_by: userId, approved_at: new Date().toISOString() })
          .eq("id", periodId)
          .eq("status", "closed")
          .eq("result_status", "pending")
          .select("id")
          .maybeSingle(),
      );
    },

    logError: logTo("approveResultsAction"),
  };
}
function computeResultsDeps(periodId: unknown): ComputeResultsDeps {
  const supabase = lazyClient();
  const session = sessionDeps(supabase);
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    // rev25b: technical and inventory type scores, read only when those types have a weight.
    ...externalScoreSourceDeps(deg360),
    getUserId: session.getUserId,
    canWriteResults: async () =>
      (
        await requirePermission("participant_results", "create", {
          supabase: await supabase(),
          audit: { resource: "compute_results", periodId },
        })
      ).ok,

    async getPeriod(periodId) {
      return check(
        await (await deg360())
          .from("periods")
          .select("status, result_status, team_id")
          .eq("id", periodId)
          .maybeSingle(),
      );
    },

    async startComputation(periodId) {
      return Boolean(check(await (await deg360()).rpc("start_result_computation", { p_period_id: periodId })));
    },

    async finishComputation(periodId) {
      check(await (await deg360()).rpc("finish_result_computation", { p_period_id: periodId }));
    },

    async hasComputedResults(periodId) {
      return hasPeriodResults(await deg360(), periodId);
    },

    async listScores(periodId) {
      return check(await (await deg360()).rpc("get_period_scores", { p_period_id: periodId }));
    },

    async listQuestionWeights(periodId) {
      return check(await (await deg360()).from("period_questions").select("id, weight").eq("period_id", periodId));
    },

    async listScoreLevels(periodId) {
      return check(
        await (await deg360())
          .from("score_levels")
          .select("id, label, min_score, max_score, rater_type")
          .eq("period_id", periodId),
      );
    },

    async listTypeWeights(periodId) {
      return check(
        await (await deg360()).from("period_type_weights").select("evaluation_type, weight").eq("period_id", periodId),
      );
    },

    async listParticipantIds(periodId) {
      // Katılımcıyı değerlendiren ilişkiler; member_to_* mentoru ve program ekibini değerlendirir.
      return check(
        await (await deg360())
          .from("assignments")
          .select("ratee_id")
          .eq("period_id", periodId)
          .is("removed_at", null)
          .in("rater_type", ["self", "teammate", "mentor", "program_team"]),
      );
    },

    async replaceResults(periodId, rows) {
      // supabase-js tek işlem (transaction) açamaz: önce eskiler silinir, sonra yeniler yazılır.
      // Yazma yarıda kalırsa ekran eksik sonuç gösterir; buton tekrar çalıştırılınca düzelir.
      // US 5.1.3 AC3: içeriği değişmeyen satır eski computed_at'ini korur (keep-computed-at.ts).
      const db = await deg360();
      const now = new Date().toISOString();
      const [oldResults, oldTypeScores, oldPeriodResult] = await Promise.all([
        db.from("participant_results").select("*").eq("period_id", periodId),
        db.from("participant_type_scores").select("*").eq("period_id", periodId),
        db.from("period_results").select("*").eq("period_id", periodId),
      ]);
      const participantResults = keepComputedAt(rows.participantResults, check(oldResults), now);
      const typeScores = keepComputedAt(rows.typeScores, check(oldTypeScores), now);
      const [periodResult] = keepComputedAt([rows.periodResult], check(oldPeriodResult), now);

      check(await db.from("participant_results").delete().eq("period_id", periodId));
      check(await db.from("participant_type_scores").delete().eq("period_id", periodId));
      if (participantResults.length > 0) {
        check(await db.from("participant_results").insert(participantResults));
      }
      if (typeScores.length > 0) {
        check(await db.from("participant_type_scores").insert(typeScores));
      }
      // Dönem başına tek satır: yeniden hesaplamada güncellenir.
      check(await db.from("period_results").upsert(periodResult, { onConflict: "period_id" }));
      // Ekip ortalaması: dönemin bütün satırları yeniden yazılır (write-team-results.ts).
      await replaceTeamResults(db, periodId, rows.teamResults, now);
    },

    logError: logTo("computeResultsAction"),
  };
}

function sendManualReminderDeps(): SendManualReminderDeps {
  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    async authorize(periodId) {
      const auth = await requireRole(["program_ekibi"], {
        supabase: await supabase(),
        audit: { resource: "send_reminder", periodId },
      });
      if (!auth.ok) return { ok: false, message: auth.message };
      return { ok: true, userId: auth.user.id };
    },

    async getPeriod(periodId) {
      const row = check(
        await (await deg360())
          .from("periods")
          .select("id, status")
          .eq("id", periodId)
          .maybeSingle(),
      );
      return row ? { id: row.id, status: row.status } : null;
    },

    async listUserAssignments(periodId, userId) {
      const rows = check(
        await (await deg360())
          .from("assignments")
          .select("id, rater_type, status, removed_at")
          .eq("period_id", periodId)
          .eq("rater_id", userId)
          .is("removed_at", null),
      );
      return (rows ?? []).map((row) => ({
        id: row.id,
        raterType: row.rater_type,
        status: row.status,
        removedAt: row.removed_at,
      }));
    },

    async insertReminderNotification({ userId, periodId, remainingCount }) {
      check(
        await (await deg360()).from("notifications").insert({
          user_id: userId,
          period_id: periodId,
          kind: "reminder",
          remaining_count: remainingCount,
        }),
      );
    },

    async markAssignmentsReminded(assignmentIds, remindedAtIso) {
      if (assignmentIds.length === 0) return;
      check(
        await (await deg360())
          .from("assignments")
          .update({ last_reminded_at: remindedAtIso })
          .in("id", [...assignmentIds])
          .is("removed_at", null),
      );
    },

    now: () => new Date(),
    logError: logTo("sendReminderAction"),
  };
}

function sendBulkRemindersDeps(): SendBulkRemindersDeps {
  const supabase = lazyClient();
  const deg360 = async () => (await supabase()).schema("deg360");

  return {
    async authorize(periodId) {
      const auth = await requireRole(["program_ekibi"], {
        supabase: await supabase(),
        audit: { resource: "send_bulk_reminder", periodId },
      });
      if (!auth.ok) return { ok: false, message: auth.message };
      return { ok: true, userId: auth.user.id };
    },

    async getPeriod(periodId) {
      const row = check(
        await (await deg360())
          .from("periods")
          .select("id, status")
          .eq("id", periodId)
          .maybeSingle(),
      );
      return row ? { id: row.id, status: row.status } : null;
    },

    async listPeriodAssignments(periodId) {
      const db = await deg360();
      const rows = await fetchAllPages(async (from, to) => {
        const page = check(
          await db
            .from("assignments")
            .select("id, rater_id, rater_type, status, removed_at, last_reminded_at")
            .eq("period_id", periodId)
            .is("removed_at", null)
            .order("id")
            .range(from, to),
        );
        return page ?? [];
      });
      return rows.map((row) => ({
        id: row.id,
        raterId: row.rater_id,
        raterType: row.rater_type,
        status: row.status,
        removedAt: row.removed_at,
        lastRemindedAt: row.last_reminded_at,
      }));
    },

    async listPeriodReminderNotifications(periodId, sinceIso) {
      const db = await deg360();
      const rows = await fetchAllPages(async (from, to) => {
        const page = check(
          await db
            .from("notifications")
            .select("user_id, created_at")
            .eq("period_id", periodId)
            .eq("kind", "reminder")
            .gte("created_at", sinceIso)
            .order("id")
            .range(from, to),
        );
        return page ?? [];
      });
      return rows.map((row) => ({
        userId: row.user_id,
        createdAt: row.created_at,
      }));
    },

    async insertReminderNotifications(rows) {
      if (rows.length === 0) return;
      check(
        await (await deg360()).from("notifications").insert(
          rows.map((row) => ({
            user_id: row.userId,
            period_id: row.periodId,
            kind: "reminder" as const,
            remaining_count: row.remainingCount,
          })),
        ),
      );
    },

    async markParticipantTasksReminded({ periodId, raterIds, remindedAtIso }) {
      if (raterIds.length === 0) return;
      check(
        await (await deg360())
          .from("assignments")
          .update({ last_reminded_at: remindedAtIso })
          .eq("period_id", periodId)
          .in("rater_id", [...raterIds])
          .in("rater_type", [...PARTICIPANT_RATER_TYPES])
          .in("status", ["pending", "draft"])
          .is("removed_at", null),
      );
    },

    now: () => new Date(),
    logError: logTo("sendBulkRemindersAction"),
  };
}
