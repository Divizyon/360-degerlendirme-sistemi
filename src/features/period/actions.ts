"use server";

// Server Actions for periods (create, update, delete). Kept thin: the rules
// live in pure modules, and this file only connects them to Supabase (server
// client, RLS applies).
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission, requireRole } from "@/lib/auth/guard";
import type { Json } from "@/types/database";

import {
  createPeriod,
  type CreatePeriodDeps,
  type CreatePeriodResult,
  type NewPeriodRow,
} from "./create-period";
import { deletePeriod, type DeletePeriodDeps } from "./delete-period";
import {
  updatePeriod,
  type UpdatePeriodDeps,
  type UpdatePeriodResult,
} from "./edit-period";
import {
  generatePeriodAssignments,
  type GenerateAssignmentsData,
  type GenerateAssignmentsDeps,
} from "./generate-assignments";
import { toPeriodAuthorization } from "./period-access";
import { PERIOD_LIST_PATH } from "./period-list-filters";
import { EDITABLE_DB_STATUS } from "./period-status";
import { createLazyClient, DatabaseError } from "./supabase-deps";

export async function createPeriodAction(
  input: unknown,
): Promise<CreatePeriodResult> {
  const result = await createPeriod(input, createSupabaseDeps());
  if (result.ok) {
    // The list must show the new draft without a manual reload (US 1.1.2 AC5,
    // ADR-0013 Server Action step 4). In a Server Action this also drops the
    // client router's copy of a /donemler visit made earlier in the session.
    revalidatePath(PERIOD_LIST_PATH);
  }
  return result;
}

function createSupabaseDeps(): CreatePeriodDeps {
  const supabase = createLazyClient();

  return {
    async authorize() {
      return toPeriodAuthorization(
        await requirePermission("periods", "create", {
          supabase: await supabase(),
        }),
      );
    },

    async findOpenPeriod(sprintId, teamId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("id")
        .eq("sprint_id", sprintId)
        .eq("team_id", teamId)
        .in("status", ["draft", "active"])
        .limit(1)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      return data === null ? null : { id: readId(data) };
    },

    async insertPeriod(row: NewPeriodRow) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .insert(row)
        .select("id")
        .single();
      if (error) throw new DatabaseError(error);
      return { id: readId(data) };
    },

    now: () => new Date(),

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[createPeriodAction]", error);
    },
  };
}

// Editing and deleting a draft period (US 1.1.3). Session and permission
// come from lib/auth. The database does not stop changes to non-draft
// periods, so each query carries `status = draft` itself (AC4): checking
// first and writing afterwards would leave a gap for a race.

export async function updatePeriodAction(
  periodId: unknown,
  input: unknown,
): Promise<UpdatePeriodResult> {
  const result = await updatePeriod(periodId, input, createUpdateDeps());
  if (result.ok) revalidatePath(PERIOD_LIST_PATH);
  return result;
}

export async function deletePeriodAction(periodId: unknown): Promise<ActionResult> {
  const result = await deletePeriod(periodId, createDeleteDeps());
  if (result.ok) revalidatePath(PERIOD_LIST_PATH);
  return result;
}

// Default assignment generation for a draft period (US 1.3.1).
export async function generatePeriodAssignmentsAction(
  periodId: unknown,
): Promise<ActionResult<GenerateAssignmentsData>> {
  const result = await generatePeriodAssignments(
    periodId,
    createGenerateAssignmentsDeps(),
  );
  if (result.ok && typeof periodId === "string") {
    revalidatePath(`${PERIOD_LIST_PATH}/${periodId}/atamalar`);
  }
  return result;
}

function createUpdateDeps(): UpdatePeriodDeps {
  const supabase = createLazyClient();

  return {
    async authorize() {
      return toPeriodAuthorization(
        await requirePermission("periods", "update", { supabase: await supabase() }),
      );
    },

    async findOpenPeriod(sprintId, teamId, excludePeriodId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("id")
        .eq("sprint_id", sprintId)
        .eq("team_id", teamId)
        .in("status", ["draft", "active"])
        .neq("id", excludePeriodId)
        .limit(1)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      return data === null ? null : { id: readId(data) };
    },

    async updateDraftPeriod(periodId, changes) {
      // One query: the row changes only if it is still a draft. No row back
      // means it does not exist, RLS hides it, or it is no longer a draft.
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .update(changes)
        .eq("id", periodId)
        .eq("status", EDITABLE_DB_STATUS)
        .select("id")
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      return data === null ? null : { id: readId(data) };
    },

    now: () => new Date(),

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[updatePeriodAction]", error);
    },
  };
}

function createDeleteDeps(): DeletePeriodDeps {
  const supabase = createLazyClient();

  return {
    async authorize() {
      return toPeriodAuthorization(
        await requirePermission("periods", "delete", { supabase: await supabase() }),
      );
    },

    async deleteDraftPeriod(periodId) {
      // One query, same reason as updateDraftPeriod. Questions, assignments
      // and results of the period go with it (on delete cascade).
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .delete()
        .eq("id", periodId)
        .eq("status", EDITABLE_DB_STATUS)
        .select("id");
      if (error) throw new DatabaseError(error);
      if (!Array.isArray(data)) throw new Error("Unexpected result: not a list");
      return data.length > 0;
    },

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[deletePeriodAction]", error);
    },
  };
}

function createGenerateAssignmentsDeps(): GenerateAssignmentsDeps {
  const supabase = createLazyClient();

  return {
    async authorize() {
      return toPeriodAuthorization(
        await requireRole(["program_ekibi"], { supabase: await supabase() }),
      );
    },

    async getPeriod(periodId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("id, status, team_id, peer_count, assignment_rater_types")
        .eq("id", periodId)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      if (!data) return null;

      return {
        id: data.id,
        status: data.status,
        teamId: data.team_id,
        peerCount: data.peer_count,
        assignmentRaterTypes: data.assignment_rater_types,
      };
    },

    async listSquadMembers(teamId) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("squad_members")
        .select("user_id, member_role, left_on")
        .eq("squad_id", teamId)
        .is("left_on", null);
      if (error) throw new DatabaseError(error);

      return data.map((row) => ({
        userId: row.user_id,
        memberRole: row.member_role,
        leftOn: row.left_on,
      }));
    },

    async insertAssignments(periodId, rows) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .rpc("insert_assignments", {
          p_period_id: periodId,
          p_rows: rows as unknown as Json,
        });
      if (error) throw new DatabaseError(error);
      if (typeof data !== "number") {
        throw new Error("Unexpected insert_assignments result: expected number");
      }
      return data;
    },

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[generatePeriodAssignmentsAction]", error);
    },
  };
}

/** Database types are not generated yet (src/types/database.ts), so check the shape here. */
function readId(row: unknown): string {
  if (
    typeof row === "object" &&
    row !== null &&
    "id" in row &&
    typeof row.id === "string"
  ) {
    return row.id;
  }
  throw new Error("Unexpected row shape: missing string id");
}
