// US 7.2.1 + US 9.2.1 – server-only data for "/sonuclarim/envanter-gelisimi".
// Normal server client (the user's session, RLS applies). The two database
// functions get the participant id from the session only and return just the
// caller's own published inventory results.
import "server-only";

import { connection } from "next/server";
import { z } from "zod";

import {
  namedRowsSchema,
  sectionProgressRowsSchema,
} from "@/features/mentor-inventory-progress/schemas";
import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import type { Role } from "@/lib/auth/roles";

import { RESULT_MESSAGES } from "./messages";
import {
  buildMyInventoryProgress,
  listMyInventoryGroups,
  myAnswerChangeRowsSchema,
  selectMyInventoryGroup,
  type MyInventoryPageData,
} from "./my-inventory-progress";
import { check, lazyClient, logTo } from "./supabase-deps";

/** Same roles as the other "Sonuçlarım" pages (my-results-data.ts, my-period-scores-data.ts). */
const MY_RESULTS_ROLES: readonly Role[] = ["katilimci", "mentor", "program_ekibi"];

const logError = logTo("getMyInventoryProgressData");

export async function getMyInventoryProgressData(
  groupParam: unknown,
): Promise<ActionResult<MyInventoryPageData>> {
  // Per-request user data: wait for a real request outside try/catch under cacheComponents.
  await connection();
  const supabase = lazyClient();

  try {
    // Session and role first (ADR-0005); the participant id comes from the session only.
    const auth = await requireRole(MY_RESULTS_ROLES, { supabase: await supabase() });
    if (!auth.ok) return { ok: false, message: auth.message };
    return await loadInventoryProgressForParticipant(await supabase(), auth.user.id, groupParam);
  } catch (error) {
    // Technical details go to the server log only.
    logError(error);
    return { ok: false, message: RESULT_MESSAGES.loadFailed };
  }
}

const participantIdSchema = z.guid();

/**
 * Program team / director view of one participant's inventory progress on
 * /katilimcilar/[participantId]?gorunum=bagimsiz. Same RPCs and anonymity rules.
 */
export async function getParticipantInventoryProgressData(
  participantId: string,
  groupParam: unknown,
): Promise<ActionResult<MyInventoryPageData>> {
  await connection();
  const supabase = lazyClient();

  try {
    const auth = await requireRole(["program_ekibi", "direktor"], {
      supabase: await supabase(),
      audit: { resource: "participant_inventory_page" },
    });
    if (!auth.ok) return { ok: false, message: auth.message };
    if (!participantIdSchema.safeParse(participantId).success) {
      return { ok: true, data: { groups: [], progress: null } };
    }
    return await loadInventoryProgressForParticipant(await supabase(), participantId, groupParam);
  } catch (error) {
    logError(error);
    return { ok: false, message: RESULT_MESSAGES.loadFailed };
  }
}

async function loadInventoryProgressForParticipant(
  client: Client,
  participantId: string,
  groupParam: unknown,
): Promise<ActionResult<MyInventoryPageData>> {
  const args = { p_participant_id: participantId };
  const [sectionData, answerData] = await Promise.all([
    client.schema("deg360").rpc("get_inventory_section_progress", args).then(check),
    client.schema("deg360").rpc("get_inventory_answer_changes", args).then(check),
  ]);
  const sectionRows = sectionProgressRowsSchema.parse(sectionData ?? []);
  const answerRows = myAnswerChangeRowsSchema.parse(answerData ?? []);

  const groups = listMyInventoryGroups(
    sectionRows.filter((row) => row.participant_id === participantId),
    await loadGroupNames(client, sectionRows),
  );
  const selected = selectMyInventoryGroup(groups, groupParam);
  if (!selected) return { ok: true, data: { groups: [], progress: null } };

  return {
    ok: true,
    data: {
      groups,
      progress: buildMyInventoryProgress(participantId, selected, sectionRows, answerRows),
    },
  };
}

type Client = Awaited<ReturnType<ReturnType<typeof lazyClient>>>;

/**
 * Iteration and team names for the group labels. Only labels: if they cannot
 * be read, the page still shows (generic "İterasyon" label) and the error is logged.
 */
async function loadGroupNames(
  client: Client,
  rows: readonly z.infer<typeof sectionProgressRowsSchema>[number][],
) {
  const iterationIds = [...new Set(rows.map((row) => row.iteration_id))];
  const teamIds = [...new Set(rows.flatMap((row) => (row.team_id === null ? [] : [row.team_id])))];
  const empty = { iterations: new Map<number, string>(), teams: new Map<number, string>() };
  if (iterationIds.length === 0) return empty;
  try {
    const ortak = client.schema("ortak");
    const [iterations, teams] = await Promise.all([
      ortak.from("iterations").select("id, name").in("id", iterationIds).then(check),
      teamIds.length > 0
        ? ortak.from("squads").select("id, name").in("id", teamIds).then(check)
        : Promise.resolve([]),
    ]);
    return {
      iterations: new Map(namedRowsSchema.parse(iterations ?? []).map((row) => [row.id, row.name])),
      teams: new Map(namedRowsSchema.parse(teams ?? []).map((row) => [row.id, row.name])),
    };
  } catch (error) {
    logError(error);
    return empty;
  }
}
