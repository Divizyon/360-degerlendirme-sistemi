// Reads the inventory question page data (CU-z8r3fece71). Rules: question-set.ts.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth/guard";
import { istanbulDate } from "@/lib/import/participant-teams";
import { createClient } from "@/lib/supabase/server";

import { loadQuestionSet, type QuestionSetPageData } from "./question-set";
import { readSet } from "./question-set-supabase";

export async function getQuestionSetPageData(
  requestedId: unknown,
): Promise<ActionResult<QuestionSetPageData>> {
  // Per-user data: wait for a real request.
  await connection();
  let client: ReturnType<typeof createClient> | undefined;
  const supabase = () => (client ??= createClient());

  return loadQuestionSet(requestedId, {
    authorize: async () => requireRole(["program_ekibi"], { supabase: await supabase() }),

    async listIterations() {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("iterations")
        .select("id, name, starts_on, ends_on");
      if (error) throw new Error(`Could not read iterations: ${error.message}`);
      return data.map((row) => ({
        id: row.id,
        name: row.name,
        startsOn: row.starts_on,
        endsOn: row.ends_on,
      }));
    },

    getSet: async (iterationId) => readSet(await supabase(), iterationId),
    today: () => istanbulDate(new Date()),
    // Server log only (ADR-0013). Never sent to the browser.
    logError: (error) => console.error("[getQuestionSetPageData]", error),
  });
}
