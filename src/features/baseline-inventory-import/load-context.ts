// Envanter aktarımı için listeleri Supabase'den okur. Kullanıcının oturumuyla
// çalışan normal client kullanılır; RLS geçerlidir. Kurallar context.ts'de.
import "server-only";

import { APP_ID } from "@/lib/auth/roles";
import type { ServerClient } from "@/lib/auth/guard";

import { activeParticipantIds, toInventoryItems, toParticipants } from "./context";
import type { InventoryImportContext } from "./process";

const PARTICIPANT_ROLE = "katilimci";

function fail(what: string, message: string): never {
  throw new Error(`Could not read ${what}: ${message}`);
}

export async function loadInventoryContext(
  supabase: ServerClient,
  now: Date = new Date(),
): Promise<InventoryImportContext> {
  const [period, participants] = await Promise.all([
    loadInventoryPeriod(supabase),
    loadParticipants(supabase, now),
  ]);
  return { ...period, participants, existingParticipantIds: [] };
}

export async function loadInventoryItems(supabase: ServerClient) {
  return (await loadInventoryPeriod(supabase)).items;
}

/** En son başlangıç envanteri dönemi ve maddeleri (varsayım, karar bekliyor). */
async function loadInventoryPeriod(supabase: ServerClient) {
  const period = await supabase
    .schema("deg360")
    .from("periods")
    .select("id")
    .eq("source", "baseline_inventory")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (period.error) fail("baseline inventory period", period.error.message);
  if (period.data === null) return { periodId: null, items: [] };

  const questions = await supabase
    .schema("deg360")
    .from("period_questions")
    .select("position, competency_id, question_type")
    .eq("period_id", period.data.id);
  if (questions.error) fail("baseline inventory items", questions.error.message);
  return { periodId: period.data.id, items: toInventoryItems(questions.data) };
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
