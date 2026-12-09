// Akran aktarımı için listeleri Supabase'den okur. Kullanıcının oturumuyla
// çalışan normal client kullanılır; RLS geçerlidir. Kurallar process.ts'de.
import "server-only";

import { toInventoryItems, toQuestionRefs } from "@/features/baseline-inventory-import/context";
import { loadParticipants } from "@/features/baseline-inventory-import/load-context";
import type { ServerClient } from "@/lib/auth/guard";

import type { PeerAssignment } from "./assignments";
import type { PeerImportContext } from "./process";
import { questionCode } from "./schemas";

const PEER_SOURCE = "peer_import";

function fail(what: string, message: string): never {
  throw new Error(`Could not read ${what}: ${message}`);
}

/** Ekrandaki dönem seçeneği. */
export type PeerPeriodOption = {
  id: string;
  title: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  resultsPublished: boolean;
};

/** Kaynağı akran aktarımı olan dönemler, en yenisi önce. */
export async function loadPeerPeriods(supabase: ServerClient): Promise<PeerPeriodOption[]> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("periods")
    .select("id, title, starts_at, ends_at, status, result_status")
    .eq("source", PEER_SOURCE)
    .order("starts_at", { ascending: false });
  if (error) fail("peer import periods", error.message);
  return data.map((period) => ({
    id: period.id,
    title: period.title,
    startsAt: period.starts_at,
    endsAt: period.ends_at,
    status: period.status,
    resultsPublished: period.result_status === "published",
  }));
}

async function loadPeriodQuestions(supabase: ServerClient, periodId: string) {
  const { data, error } = await supabase
    .schema("deg360")
    .from("period_questions")
    .select("id, body, position, competency_id, question_type, question_options!question_options_period_question_id_fkey(id, label, score, position)")
    .eq("period_id", periodId);
  if (error) fail("peer import questions", error.message);
  return data;
}

/** Dönemin soruları, şablon için (sütun adı soru metni). */
export async function loadPeerItems(supabase: ServerClient, periodId: string) {
  return toInventoryItems(await loadPeriodQuestions(supabase, periodId), questionCode);
}

export async function loadPeerAssignments(supabase: ServerClient, periodId: string): Promise<PeerAssignment[]> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("assignments")
    .select("id, rater_id, ratee_id, status")
    .eq("period_id", periodId)
    .eq("rater_type", "teammate")
    .is("removed_at", null);
  if (error) fail("peer assignments", error.message);
  return data;
}

/** Seçilen dönem akran aktarımı dönemi değilse null. */
export async function loadPeerContext(supabase: ServerClient, periodId: string): Promise<PeerImportContext | null> {
  const period = await supabase
    .schema("deg360")
    .from("periods")
    .select("id, status, result_status")
    .eq("id", periodId)
    .eq("source", PEER_SOURCE)
    .maybeSingle();
  if (period.error) fail("peer import period", period.error.message);
  if (period.data === null) return null;

  const [questions, participants, assignments] = await Promise.all([
    loadPeriodQuestions(supabase, periodId),
    loadParticipants(supabase),
    loadPeerAssignments(supabase, periodId),
  ]);
  return {
    period: {
      id: period.data.id,
      status: period.data.status,
      resultsPublished: period.data.result_status === "published",
    },
    participants,
    items: toInventoryItems(questions, questionCode),
    questions: toQuestionRefs(questions, questionCode),
    assignments,
  };
}
