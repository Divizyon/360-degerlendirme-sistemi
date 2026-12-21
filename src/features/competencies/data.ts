// Connects the competency rules (competencies.ts) to Supabase. Kept thin.
// Uses the server client with the user's session, so RLS applies (no admin client).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { checkPermission, requirePermission, requireRole, type ServerClient } from "@/lib/auth/guard";

import {
  countLinks,
  loadCompetencyDetail,
  loadCompetencyList,
  type Authorize,
  type CompetencyDetail,
  type CompetencyLink,
  type DeleteCompetencyDeps,
  type SetCompetencyActiveDeps,
  type CompetencyListPage,
  type CompetencyRow,
  type CompetencyWrite,
  type LinkedQuestionRow,
  type SaveCompetencyDeps,
} from "./competencies";
import type { CompetencyFilter } from "./schemas";

/** Permission resource in ortak.role_permissions (degerlendirme app). */
const RESOURCE = "competencies";
/** Deleting a competency with "Devam et" also deletes its bank questions. */
const QUESTION_RESOURCE = "question_bank";

type Action = "read" | "create" | "update" | "delete";

/**
 * Program team role first, then the competencies permission. The check keeps
 * the client it created, so every later query uses the same session.
 */
function createSession(action: Action) {
  let client: ServerClient | undefined;

  const authorize: Authorize = async () => {
    const role = await requireRole(["program_ekibi"], { audit: { resource: RESOURCE } });
    if (!role.ok) return { ok: false, message: role.message };
    const permission = await requirePermission(RESOURCE, action, { supabase: role.supabase });
    if (!permission.ok) return { ok: false, message: permission.message };
    client = permission.supabase;
    return { ok: true, userId: permission.user.id };
  };

  const deg360 = () => {
    if (!client) throw new Error("Competency query before the permission check");
    return client.schema("deg360");
  };

  // Display only (not logged): runs after authorize, on the same session.
  const can = async (other: "create" | "update" | "delete") => {
    if (!client) return false;
    return checkPermission(RESOURCE, other, { supabase: client });
  };
  const canDeleteQuestions = async () => {
    if (!client) return false;
    return checkPermission(QUESTION_RESOURCE, "delete", { supabase: client });
  };

  // Gate (logged), on the same session: bank questions are deleted with the competency.
  const authorizeQuestionDelete = async (): Promise<{ ok: true } | { ok: false; message: string }> => {
    if (!client) throw new Error("Question delete check before the permission check");
    const permission = await requirePermission(QUESTION_RESOURCE, "delete", { supabase: client });
    return permission.ok ? { ok: true } : { ok: false, message: permission.message };
  };

  return { authorize, deg360, can, canDeleteQuestions, authorizeQuestionDelete };
}

type Deg360 = ReturnType<ReturnType<typeof createSession>["deg360"]>;

/**
 * Bank questions (archived marked), period questions and results (team_results,
 * participant_results) with their competency, for "Bağlı soru" and the delete dialog.
 */
async function listLinks(deg360: Deg360, competencyId?: string): Promise<CompetencyLink[]> {
  let bank = deg360.from("question_bank").select("competency_id, archived_at");
  let period = deg360.from("period_questions").select("competency_id");
  let teamResults = deg360.from("team_results").select("competency_id");
  let participantResults = deg360.from("participant_results").select("competency_id");
  if (competencyId) {
    bank = bank.eq("competency_id", competencyId);
    period = period.eq("competency_id", competencyId);
    teamResults = teamResults.eq("competency_id", competencyId);
    participantResults = participantResults.eq("competency_id", competencyId);
  }
  const [bankRes, periodRes, teamRes, participantRes] = await Promise.all([
    bank,
    period,
    teamResults,
    participantResults,
  ]);
  if (bankRes.error) throw new Error(`Could not read question bank: ${bankRes.error.message}`);
  if (periodRes.error) throw new Error(`Could not read period questions: ${periodRes.error.message}`);
  if (teamRes.error) throw new Error(`Could not read team results: ${teamRes.error.message}`);
  if (participantRes.error) throw new Error(`Could not read participant results: ${participantRes.error.message}`);
  const results = [...teamRes.data, ...participantRes.data];
  return [
    ...bankRes.data.map((row): CompetencyLink => ({
      competencyId: row.competency_id,
      kind: row.archived_at === null ? "bank_question" : "archived_bank_question",
    })),
    ...periodRes.data.flatMap((row): CompetencyLink[] =>
      row.competency_id === null ? [] : [{ competencyId: row.competency_id, kind: "period_question" }],
    ),
    ...results.flatMap((row): CompetencyLink[] =>
      row.competency_id === null ? [] : [{ competencyId: row.competency_id, kind: "result" }],
    ),
  ];
}

async function listCompetencies(deg360: Deg360): Promise<CompetencyRow[]> {
  const { data, error } = await deg360
    .from("competencies")
    .select("id, name, type, description, is_active, created_at");
  if (error) throw new Error(`Could not read competencies: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    description: row.description,
    isActive: row.is_active,
    createdAt: row.created_at,
  }));
}

/** The list and its "Bağlı soru" counts. The caller sits in <Suspense>. */
export async function getCompetencyList(filter: CompetencyFilter): Promise<ActionResult<CompetencyListPage>> {
  await connection();
  const { authorize, deg360, can, canDeleteQuestions } = createSession("read");
  return loadCompetencyList(filter, {
    authorize,
    canCreate: () => can("create"),
    canEdit: () => can("update"),
    canDelete: () => can("delete"),
    canDeleteQuestions,
    listCompetencies: () => listCompetencies(deg360()),
    listLinks: () => listLinks(deg360()),
    logError: (error) => console.error("[getCompetencyList]", error),
  });
}

/** One competency and its bank questions. The caller sits in <Suspense>. */
export async function getCompetencyDetail(id: string): Promise<ActionResult<CompetencyDetail>> {
  await connection();
  const { authorize, deg360, can, canDeleteQuestions } = createSession("read");
  return loadCompetencyDetail(id, {
    authorize,
    canEdit: () => can("update"),
    canDelete: () => can("delete"),
    canDeleteQuestions,
    listCompetencies: () => listCompetencies(deg360()),
    listLinks: (competencyId) => listLinks(deg360(), competencyId),
    async listLinkedQuestions(competencyId): Promise<LinkedQuestionRow[]> {
      const { data, error } = await deg360()
        .from("question_bank")
        .select("id, body, question_type")
        .eq("competency_id", competencyId)
        .is("archived_at", null)
        .order("created_at", { ascending: false });
      if (error) throw new Error(`Could not read question bank: ${error.message}`);
      return data.map((row) => ({ id: row.id, body: row.body, questionType: row.question_type }));
    },
    logError: (error) => console.error("[getCompetencyDetail]", error),
  });
}

/** The edit page: the same detail, gated by competencies:update. The caller sits in <Suspense>. */
export async function getCompetencyForEdit(id: string): Promise<ActionResult<CompetencyDetail>> {
  await connection();
  const { authorize, deg360 } = createSession("update");
  return loadCompetencyDetail(id, {
    authorize,
    canEdit: async () => true,
    listCompetencies: () => listCompetencies(deg360()),
    // The form needs no questions.
    listLinkedQuestions: async () => [],
    logError: (error) => console.error("[getCompetencyForEdit]", error),
  });
}

/** Deps of the create/update Server Actions. */
export function saveCompetencyDeps(action: "create" | "update"): SaveCompetencyDeps {
  const { authorize, deg360 } = createSession(action);
  return {
    authorize,
    async insertCompetency(row: CompetencyWrite) {
      const { data, error } = await deg360().from("competencies").insert(row).select("id").single();
      if (error) throw error;
      return { id: data.id };
    },
    async updateCompetency(id: string, row: CompetencyWrite) {
      const { data, error } = await deg360().from("competencies").update(row).eq("id", id).select("id");
      if (error) throw error;
      return data.length > 0;
    },
    logError: (error) => console.error(`[${action}CompetencyAction]`, error),
  };
}

/** Deps of "Pasif yap / Aktif yap". */
export function setCompetencyActiveDeps(): SetCompetencyActiveDeps {
  const { authorize, deg360 } = createSession("update");
  return {
    authorize,
    async setActive(id, isActive) {
      const { data, error } = await deg360().from("competencies").update({ is_active: isActive }).eq("id", id).select("id");
      if (error) throw error;
      return data.length > 0;
    },
    logError: (error) => console.error("[setCompetencyActiveAction]", error),
  };
}

/** Deps of "Sil" and "Devam et" (with the bank questions). */
export function deleteCompetencyDeps(): DeleteCompetencyDeps {
  const { authorize, deg360, authorizeQuestionDelete } = createSession("delete");
  return {
    authorize,
    authorizeQuestionDelete,
    async countUsage(id) {
      const { bank, usage } = countLinks(await listLinks(deg360(), id));
      return { bankQuestions: bank.get(id) ?? 0, periodUsage: usage.get(id) ?? 0 };
    },
    async deleteBankQuestions(competencyId) {
      // One statement: all of the questions or none. period_questions keep their copy (SET NULL).
      const { data, error } = await deg360().from("question_bank").delete().eq("competency_id", competencyId).select("id");
      if (error) throw error;
      return data.length;
    },
    async competencyExists(id) {
      const { data, error } = await deg360().from("competencies").select("id").eq("id", id).maybeSingle();
      if (error) throw error;
      return data !== null;
    },
    async deleteCompetency(id) {
      const { data, error } = await deg360().from("competencies").delete().eq("id", id).select("id");
      if (error) throw error;
      return data.length > 0;
    },
    logError: (error) => console.error("[deleteCompetencyAction]", error),
  };
}
