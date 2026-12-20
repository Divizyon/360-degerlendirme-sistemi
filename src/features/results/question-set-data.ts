// Reads the question set sizes of a program period's evaluations for Genel bakış
// (Efe, 21 Ara). User session (RLS applies), program team only, like the overview loader.
import "server-only";

import { connection } from "next/server";

import { fetchAllPages } from "@/features/team-results/fetch-all-pages";
import { requireRole } from "@/lib/auth/guard";

import { countQuestionsByPeriod, questionSetLabel } from "./question-set";

/**
 * "13 soru" / "13–15 soru" for the given (non-draft) periods; null when there are
 * none or the read fails (the card then shows no question count).
 */
export async function getQuestionSetLabel(periodIds: readonly string[]): Promise<string | null> {
  await connection();
  if (periodIds.length === 0) return null;

  try {
    const auth = await requireRole(["program_ekibi"]);
    if (!auth.ok) return null;

    const rows = await fetchAllPages(async (from, to) => {
      const { data, error } = await auth.supabase
        .schema("deg360")
        .from("period_questions")
        .select("period_id")
        .in("period_id", [...periodIds])
        .order("id")
        .range(from, to);
      if (error) throw new Error(`Could not read period questions: ${error.message}`);
      return data ?? [];
    });
    return questionSetLabel(countQuestionsByPeriod(periodIds, rows));
  } catch (error) {
    console.error("[getQuestionSetLabel]", error);
    return null;
  }
}
