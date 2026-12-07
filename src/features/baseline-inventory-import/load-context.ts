// Envanter aktarımı için listeleri Supabase'den okur. Kullanıcının oturumuyla
// çalışan normal client kullanılır; RLS geçerlidir. Kurallar context.ts'de.
import "server-only";

import { APP_ID } from "@/lib/auth/roles";
import type { ServerClient } from "@/lib/auth/guard";

import { activeParticipantIds, toInventoryItems, toParticipants, toQuestionRefs } from "./context";
import type { InventorySaveContext } from "./save";

const PARTICIPANT_ROLE = "katilimci";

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
  return { ...period, participants, existingParticipantIds };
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
    .select("id, status")
    .eq("source", "baseline_inventory")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (period.error) fail("baseline inventory period", period.error.message);
  if (period.data === null) return { periodId: null, periodStatus: null, items: [], questions: {} };

  const questions = await supabase
    .schema("deg360")
    .from("period_questions")
    .select("id, position, competency_id, question_type, question_options(id, score)")
    .eq("period_id", period.data.id);
  if (questions.error) fail("baseline inventory items", questions.error.message);
  return {
    periodId: period.data.id,
    periodStatus: period.data.status,
    items: toInventoryItems(questions.data),
    questions: toQuestionRefs(questions.data),
  };
}

async function loadParticipants(supabase: ServerClient, now: Date) {
  const roles = await supabase
    .schema("ortak")
    .from("user_roles")
    .select("user_id, expires_at, roles!inner(key, app_id)")
    .eq("roles.key", PARTICIPANT_ROLE)
    .eq("roles.app_id", APP_ID);
  if (roles.error) fail("participant roles", roles.error.message);

  const ids = activeParticipantIds(roles.data, now);
  if (ids.length === 0) return [];

  const users = await supabase
    .schema("ortak")
    .from("users")
    .select("id, email, is_active")
    .in("id", ids);
  if (users.error) fail("participants", users.error.message);
  return toParticipants(users.data);
}
