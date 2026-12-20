// Connects the competency rules (competencies.ts) to Supabase. Kept thin.
// Uses the server client with the user's session, so RLS applies (no admin client).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { checkPermission, requirePermission, requireRole, type ServerClient } from "@/lib/auth/guard";

import {
  loadCompetencyDetail,
  loadCompetencyList,
  type Authorize,
  type CompetencyDetail,
  type CompetencyListPage,
  type CompetencyRow,
  type CompetencyWrite,
  type LinkedQuestionRow,
  type SaveCompetencyDeps,
} from "./competencies";
import type { CompetencyFilter } from "./schemas";

/** Permission resource in ortak.role_permissions (degerlendirme app). */
const RESOURCE = "competencies";

type Action = "read" | "create" | "update";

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
  const can = async (other: "create" | "update") => {
    if (!client) return false;
    return checkPermission(RESOURCE, other, { supabase: client });
  };

  return { authorize, deg360, can };
}

type Deg360 = ReturnType<ReturnType<typeof createSession>["deg360"]>;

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
  const { authorize, deg360, can } = createSession("read");
  return loadCompetencyList(filter, {
    authorize,
    canCreate: () => can("create"),
    listCompetencies: () => listCompetencies(deg360()),
    async listQuestionCompetencyIds() {
      const { data, error } = await deg360().from("question_bank").select("competency_id").is("archived_at", null);
      if (error) throw new Error(`Could not read question bank: ${error.message}`);
      return data.map((row) => row.competency_id);
    },
    logError: (error) => console.error("[getCompetencyList]", error),
  });
}

/** One competency and its bank questions. The caller sits in <Suspense>. */
export async function getCompetencyDetail(id: string): Promise<ActionResult<CompetencyDetail>> {
  await connection();
  const { authorize, deg360, can } = createSession("read");
  return loadCompetencyDetail(id, {
    authorize,
    canEdit: () => can("update"),
    listCompetencies: () => listCompetencies(deg360()),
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
