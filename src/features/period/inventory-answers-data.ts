// Reads the imported answers of an inventory period from Supabase (CU-z8r3fece71 AC4).
// Kept thin: the rules live in inventory-answers.ts; this file only connects
// them to the server client (the user's session, so RLS applies).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import {
  type InventoryAnswersData,
  type InventoryAnswersDeps,
  loadInventoryAnswers,
} from "./inventory-answers";
import { toPeriodAuthorization } from "./period-access";
import { createLazyClient, DatabaseError } from "./supabase-deps";

export async function getInventoryAnswers(
  periodId: string,
): Promise<ActionResult<InventoryAnswersData>> {
  // Per-user data: wait for a real request (see period-form-options.ts).
  await connection();
  return loadInventoryAnswers(periodId, createSupabaseDeps());
}

function createSupabaseDeps(): InventoryAnswersDeps {
  const supabase = createLazyClient();

  return {
    async authorize() {
      return toPeriodAuthorization(
        await requireRole(["program_ekibi"], { supabase: await supabase() }),
      );
    },

    async getPeriod(periodId) {
      const client = await supabase();
      const { data, error } = await client
        .schema("deg360")
        .from("periods")
        .select("source, title, sprint_id, team_id, starts_at, status, result_status")
        .eq("id", periodId)
        .maybeSingle();
      if (error) throw new DatabaseError(error);
      if (!data) return null;

      const [sprintName, teamName] = await Promise.all([
        data.sprint_id === null ? null : readName("sprints", data.sprint_id),
        data.team_id === null ? null : readName("squads", data.team_id),
      ]);
      return {
        source: data.source,
        title: data.title,
        sprintName,
        teamId: data.team_id,
        teamName,
        startsAt: data.starts_at,
        status: data.status,
        resultStatus: data.result_status,
      };
    },

    async listSelfAssignments(periodId) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("assignments")
        .select("ratee_id, status, completed_at")
        .eq("period_id", periodId)
        .eq("rater_type", "self")
        .is("removed_at", null);
      if (error) throw new DatabaseError(error);
      return data.map((row) => ({
        userId: row.ratee_id,
        status: row.status,
        completedAt: row.completed_at,
      }));
    },

    async listTeamMemberships(teamId) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("squad_members")
        .select("user_id, squad_id, joined_on, left_on")
        .eq("squad_id", teamId)
        .eq("member_role", "uye");
      if (error) throw new DatabaseError(error);
      return data.map((row) => ({
        userId: row.user_id,
        squadId: row.squad_id,
        joinedOn: row.joined_on,
        leftOn: row.left_on,
      }));
    },

    async listUsersByIds(userIds) {
      if (userIds.length === 0) return [];
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("users")
        .select("id, name, surname")
        .in("id", [...userIds]);
      if (error) throw new DatabaseError(error);
      return data;
    },

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[getInventoryAnswers]", error);
    },
  };

  async function readName(table: "sprints" | "squads", id: number): Promise<string | null> {
    const { data, error } = await (await supabase())
      .schema("ortak")
      .from(table)
      .select("name")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new DatabaseError(error);
    return data?.name ?? null;
  }
}
