// Envanter aktarımı için listeleri Supabase'den okur. Kullanıcının oturumuyla
// çalışan normal client kullanılır; RLS geçerlidir. Kurallar context.ts'de.
import "server-only";

import { z } from "zod";

import { APP_ID } from "@/lib/auth/roles";
import type { ServerClient } from "@/lib/auth/guard";

import { toInventoryItems, toParticipants, toQuestionRefs } from "./context";
import { type InventoryPeriodOption, toInventoryPeriodOptions } from "./inventory-periods";
import type { InventorySaveContext } from "./save";
import type { InventoryKind } from "./schemas";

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

const questionRowsSchema = z.array(
  z.object({
    id: z.string(),
    body: z.string(),
    position: z.number(),
    competency_id: z.string().nullable(),
    question_type: z.string(),
    allow_multiple: z.boolean(),
    question_options: z.array(
      z.object({ id: z.string(), label: z.string(), score: z.number().nullable(), position: z.number() }),
    ),
  }),
);

function fail(what: string, message: string): never {
  throw new Error(`Could not read ${what}: ${message}`);
}

export type RecentInventoryImport = {
  id: string;
  fileName: string;
  createdAt: string;
  rowCount: number | null;
  status: "uploaded" | "processing" | "done" | "failed";
};

/** Bu envanter türünün son 5 aktarımı (yalnız okuma, mevcut RLS altında). */
export async function loadRecentInventoryImports(
  supabase: ServerClient,
  kind: InventoryKind,
): Promise<RecentInventoryImport[]> {
  try {
    const { data, error } = await supabase
      .schema("deg360")
      .from("imports")
      .select("id, file_name, created_at, row_count, status")
      .eq("kind", kind)
      .order("created_at", { ascending: false })
      .limit(5);
    if (error || !data) return [];
    return data.map((row) => ({
      id: row.id,
      fileName: row.file_name,
      createdAt: row.created_at,
      rowCount: row.row_count,
      status: row.status,
    }));
  } catch {
    return [];
  }
}

/** Bu türün envanter dönemleri, en yenisi önce; adında sprint ve squad da yazar. */
export async function loadInventoryPeriods(
  supabase: ServerClient,
  kind: InventoryKind,
): Promise<InventoryPeriodOption[]> {
  const ortak = supabase.schema("ortak");
  const [periods, sprints, teams] = await Promise.all([
    supabase
      .schema("deg360")
      .from("periods")
      .select("id, title, sprint_id, team_id, starts_at, ends_at, status, result_status")
      .eq("source", kind)
      .order("starts_at", { ascending: false }),
    ortak.from("sprints").select("id, name"),
    ortak.from("squads").select("id, name"),
  ]);
  if (periods.error) fail(`${kind} periods`, periods.error.message);
  if (sprints.error) fail("sprints", sprints.error.message);
  if (teams.error) fail("squads", teams.error.message);
  return toInventoryPeriodOptions(periods.data, sprints.data, teams.data);
}

/** Seçilen dönem yoksa ya da bu envanter türünün dönemi değilse null. */
export async function loadInventoryContext(
  supabase: ServerClient,
  kind: InventoryKind,
  periodId: string,
  now: Date = new Date(),
): Promise<InventorySaveContext | null> {
  const period = await supabase
    .schema("deg360")
    .from("periods")
    .select("id, status, result_status")
    .eq("id", periodId)
    .eq("source", kind)
    .maybeSingle();
  if (period.error) fail(`${kind} period`, period.error.message);
  if (period.data === null) return null;

  const [questions, participants, assignments] = await Promise.all([
    loadPeriodQuestions(supabase, kind, periodId),
    loadParticipants(supabase, now),
    loadSelfAssignments(supabase, periodId),
  ]);
  return {
    periodId: period.data.id,
    periodStatus: period.data.status,
    resultsPublished: period.data.result_status === "published",
    items: toInventoryItems(questions),
    questions: toQuestionRefs(questions),
    participants,
    existingParticipantIds: assignments
      .filter((assignment) => assignment.status === "completed")
      .map((assignment) => assignment.ratee_id),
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

/** Dönemin maddeleri, şablon için. Dönem bu envanter türünün değilse boş döner. */
export async function loadInventoryItems(supabase: ServerClient, kind: InventoryKind, periodId: string) {
  return toInventoryItems(await loadPeriodQuestions(supabase, kind, periodId));
}

async function loadPeriodQuestions(supabase: ServerClient, kind: InventoryKind, periodId: string) {
  const { data, error } = await supabase
    .schema("deg360")
    .from("period_questions")
    .select("id, body, position, competency_id, question_type, allow_multiple, question_options!question_options_period_question_id_fkey(id, label, score, position), periods!inner(source)")
    .eq("period_id", periodId)
    .eq("periods.source", kind);
  if (error) fail(`${kind} items`, error.message);
  return questionRowsSchema.parse(data);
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
