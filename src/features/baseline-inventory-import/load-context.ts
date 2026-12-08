// Envanter aktarımı için listeleri Supabase'den okur. Kullanıcının oturumuyla
// çalışan normal client kullanılır; RLS geçerlidir. Kurallar context.ts'de.
import "server-only";

import { z } from "zod";

import { APP_ID } from "@/lib/auth/roles";
import type { ServerClient } from "@/lib/auth/guard";

import { toInventoryItems, toParticipants, toQuestionRefs } from "./context";
import type { InventorySaveContext } from "./save";

const PARTICIPANT_ROLE = "katilimci";

// Üretilen tipler gömülü kişiyi dizi sanıyor; PostgREST tek kişiyi nesne olarak verir.
// Satırlar bu yüzden çalışma anında doğrulanır (guard.ts'deki rol sorgusu gibi).
const userSchema = z.object({ id: z.string(), email: z.string(), is_active: z.boolean() });
const participantRowsSchema = z.array(
  z.object({
    expires_at: z.string().nullable(),
    users: z
      .union([userSchema, z.array(userSchema).transform((users) => users[0] ?? null)])
      .nullable(),
  }),
);

function fail(what: string, message: string): never {
  throw new Error(`Could not read ${what}: ${message}`);
}

export async function loadInventoryContext(
  supabase: ServerClient,
  now: Date = new Date(),
): Promise<InventorySaveContext> {
  const [period, participants] = await Promise.all([
    loadInventoryPeriod(supabase),
    loadParticipants(supabase, now),
  ]);
  const assignments = period.periodId === null ? [] : await loadSelfAssignments(supabase, period.periodId);
  const existingParticipantIds = assignments
    .filter((assignment) => assignment.status === "completed")
    .map((assignment) => assignment.ratee_id);
  return {
    ...period,
    participants,
    existingParticipantIds,
    assignedParticipantIds: assignments.map((assignment) => assignment.ratee_id),
  };
}

/**
 * Envanter görevleri: katılımcının kendisine açılmış (self), kaldırılmamış görevler.
 * Envanter görevi rater = ratee = katılımcı, rater_type = self (360 Veritabanı Kararları).
 */
export async function loadSelfAssignments(supabase: ServerClient, periodId: string) {
  const { data, error } = await supabase
    .schema("deg360")
    .from("assignments")
    .select("id, ratee_id, status")
    .eq("period_id", periodId)
    .eq("rater_type", "self")
    .is("removed_at", null);
  if (error) fail("inventory assignments", error.message);
  return data;
}

export async function loadInventoryItems(supabase: ServerClient) {
  return (await loadInventoryPeriod(supabase)).items;
}

/** En son başlangıç envanteri dönemi ve maddeleri (varsayım, karar bekliyor). */
async function loadInventoryPeriod(supabase: ServerClient) {
  const period = await supabase
    .schema("deg360")
    .from("periods")
    .select("id, status, result_status")
    .eq("source", "baseline_inventory")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (period.error) fail("baseline inventory period", period.error.message);
  if (period.data === null) {
    return { periodId: null, periodStatus: null, resultsPublished: false, items: [], questions: {} };
  }

  const questions = await supabase
    .schema("deg360")
    .from("period_questions")
    // question_options'tan period_questions'a iki FK var (period_question_id,
    // next_question_id); hangisi olduğu yazılmazsa Supabase PGRST201 verir.
    .select(
      "id, position, competency_id, question_type, question_options!question_options_period_question_id_fkey(id, label, score, position)",
    )
    .eq("period_id", period.data.id);
  if (questions.error) fail("baseline inventory items", questions.error.message);
  return {
    periodId: period.data.id,
    periodStatus: period.data.status,
    resultsPublished: period.data.result_status === "published",
    items: toInventoryItems(questions.data),
    questions: toQuestionRefs(questions.data),
  };
}

/**
 * Katılımcılar tek sorguda: rol satırına kişi de eklenir. Kimlik listesini adrese
 * yazan ikinci bir sorgu (`in("id", …)`) kalabalık programda adres sınırını aşıyordu.
 */
export async function loadParticipants(supabase: ServerClient, now: Date = new Date()) {
  const { data, error } = await supabase
    .schema("ortak")
    .from("user_roles")
    .select("expires_at, roles!inner(key, app_id), users!user_id(id, email, is_active)")
    .eq("roles.key", PARTICIPANT_ROLE)
    .eq("roles.app_id", APP_ID);
  if (error) fail("participants", error.message);
  return toParticipants(participantRowsSchema.parse(data), now);
}
