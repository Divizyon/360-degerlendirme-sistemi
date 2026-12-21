// Program düzeyi seviye sayfası verisini Supabase'den okur (US 5.1.1, CU-z8r3feb5ym).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";

import { loadProgramLevels, type ProgramLevelsPageData } from "./load-program-levels";
import { PROGRAM_LEVEL_EDITOR_ROLES } from "./rules";
import { check, lazyClient, logTo } from "./supabase-deps";

export async function getProgramLevelsPageData(): Promise<ActionResult<ProgramLevelsPageData>> {
  await connection();

  const supabase = lazyClient();

  return loadProgramLevels({
    authorize: async () =>
      requireRole(PROGRAM_LEVEL_EDITOR_ROLES, {
        supabase: await supabase(),
        audit: { resource: "program_levels_page" },
      }),

    async listPeriods() {
      return check(
        await (await supabase())
          .schema("deg360")
          .from("periods")
          // GEÇİCİ: round is not in src/types/database.ts yet; read with readRound.
          .select(
            "id, title, source, sprint_id, team_id, status, result_status, starts_at, round" as "id, title, source, sprint_id, team_id, status, result_status, starts_at",
          ),
      );
    },

    async listGeneralScoreLevels() {
      return check(
        await (await supabase())
          .schema("deg360")
          .from("score_levels")
          .select("id, period_id, label, min_score, max_score, rater_type")
          .is("rater_type", null),
      );
    },

    async listProgramLevels() {
      return check(
        await (await supabase())
          .schema("deg360")
          .from("program_levels")
          .select("period_id, level_id, entered_by, updated_at"),
      );
    },

    async listSprints() {
      return check(
        await (await supabase())
          .schema("ortak")
          .from("sprints")
          .select("id, name, starts_on"),
      );
    },

    async listTeams() {
      return check(
        await (await supabase())
          .schema("ortak")
          .from("squads")
          .select("id, name"),
      );
    },

    async listUsersByIds(ids) {
      return check(await (await supabase()).schema("ortak").from("users").select("id, name, surname").in("id", ids));
    },

    logError: logTo("getProgramLevelsPageData"),
  });
}
