// Akran aktarımı için listeleri Supabase'den okur. Kullanıcının oturumuyla
// çalışan normal client kullanılır; RLS geçerlidir. Kurallar process.ts'de.
import "server-only";

import { toInventoryItems, toQuestionRefs } from "@/features/baseline-inventory-import/context";
import { loadParticipants } from "@/features/baseline-inventory-import/load-context";
import { z } from "zod";

import type { ServerClient } from "@/lib/auth/guard";

import type { PeerAssignment } from "./assignments";
import { importedAnonymousKeys, type PeerImportContext } from "./process";
import { questionCode } from "./schemas";

const PEER_SOURCE = "peer_import";
const rawCellsSchema = z.record(z.string(), z.coerce.string());

function fail(what: string, message: string): never {
  throw new Error(`Could not read ${what}: ${message}`);
}

/** Ekrandaki dönem seçeneği. */
export type PeerPeriodOption = {
  id: string;
  title: string | null;
  teamName: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  resultsPublished: boolean;
};

/** Sağ sütundaki "Son aktarımlar" listesi satırı. */
export type RecentPeerImport = {
  id: string;
  fileName: string;
  createdAt: string;
  rowCount: number | null;
  status: "uploaded" | "processing" | "done" | "failed";
};

/** Son 5 akran aktarım kaydı (yalnız okuma, mevcut RLS altında). */
export async function loadRecentPeerImports(supabase: ServerClient): Promise<RecentPeerImport[]> {
  try {
    const { data, error } = await supabase
      .schema("deg360")
      .from("imports")
      .select("id, file_name, created_at, row_count, status")
      .eq("kind", PEER_SOURCE)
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

/** Kaynağı akran aktarımı olan dönemler, en yenisi önce. */
export async function loadPeerPeriods(supabase: ServerClient): Promise<PeerPeriodOption[]> {
  const [periodsRes, teamsRes] = await Promise.all([
    supabase
      .schema("deg360")
      .from("periods")
      .select("id, title, team_id, starts_at, ends_at, status, result_status")
      .eq("source", PEER_SOURCE)
      .order("starts_at", { ascending: false }),
    supabase.schema("ortak").from("teams").select("id, name"),
  ]);
  if (periodsRes.error) fail("peer import periods", periodsRes.error.message);
  const teamNames = new Map((teamsRes.data ?? []).map((t) => [t.id, t.name]));
  return periodsRes.data.map((period) => ({
    id: period.id,
    title: period.title,
    teamName: period.team_id !== null ? (teamNames.get(period.team_id) ?? null) : null,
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

/**
 * Bu döneme başarıyla aktarılmış (imports.status = done) akran dosyalarının, cevabı
 * yazılmış satırları (valid ya da düzeltilip yazılmış resolved). Ham hücreler döner;
 * anahtar process.ts'de bugünkü kurallarla çıkarılır. import_rows okuma izni RLS'dedir.
 */
async function loadImportedRows(supabase: ServerClient, periodId: string): Promise<Record<string, string>[]> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("import_rows")
    .select("raw, imports!inner(kind, period_id, status)")
    .eq("imports.kind", PEER_SOURCE)
    .eq("imports.period_id", periodId)
    .eq("imports.status", "done")
    .in("status", ["valid", "resolved"]);
  if (error) fail("imported peer rows", error.message);
  return data.map((row) => rawCellsSchema.parse(row.raw));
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

  const [questions, participants, assignments, importedRows] = await Promise.all([
    loadPeriodQuestions(supabase, periodId),
    loadParticipants(supabase),
    loadPeerAssignments(supabase, periodId),
    loadImportedRows(supabase, periodId),
  ]);
  const items = toInventoryItems(questions, questionCode);
  return {
    period: {
      id: period.data.id,
      status: period.data.status,
      resultsPublished: period.data.result_status === "published",
    },
    participants,
    items,
    questions: toQuestionRefs(questions, questionCode),
    assignments,
    importedAnonymousKeys: importedAnonymousKeys(importedRows, { participants, items }),
  };
}
